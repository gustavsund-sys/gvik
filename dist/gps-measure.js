// One short, foreground-only acquisition. No database or browser storage.
const METERS_PER_DEGREE=111195;
const median=values=>{const a=[...values].sort((a,b)=>a-b),i=Math.floor(a.length/2);return a.length%2?a[i]:(a[i-1]+a[i])/2};
const hypot=(a,b)=>Math.hypot((a.lon-b.lon)*METERS_PER_DEGREE*Math.cos((a.lat+b.lat)*Math.PI/360),(a.lat-b.lat)*METERS_PER_DEGREE);
const valid=p=>Number.isFinite(p?.lat)&&Math.abs(p.lat)<=90&&Number.isFinite(p.lon)&&Math.abs(p.lon)<=180&&Number.isFinite(p.accuracy)&&p.accuracy>0&&Number.isFinite(p.capturedAt);
const gpsError=(message,code=0)=>Object.assign(new Error(message),{code});

// Filter isolated jumps; never divide reported uncertainty by sqrt(n).
// Consecutive phone locations can share the same systematic error.
export function aggregateGps(samples,{maxAccuracy=10,minSamples=3}={}){
 const unique=[...new Map(samples.filter(valid).map(p=>[p.capturedAt,p])).values()];
 if(!unique.length)throw gpsError('Ingen färsk GPS-position. Försök igen.');
 const usable=unique.filter(p=>p.accuracy<=maxAccuracy);
 if(!usable.length)throw gpsError('GPS-noggrannheten är otillräcklig. Försök igen på en mer öppen plats.');
 const middle={lat:median(usable.map(p=>p.lat)),lon:median(usable.map(p=>p.lon))};
 const radius=Math.max(4,median(usable.map(p=>p.accuracy))*1.5);
 const kept=usable.filter(p=>hypot(p,middle)<=radius);
 if(!kept.length||kept.length*2<=usable.length&&usable.length>1)throw gpsError('GPS-positionen varierar för mycket. Stå stilla och försök igen.');
 // One optimistic outlier must not dominate a tight cluster of fixes.
 const typical=median(kept.map(p=>p.accuracy));
 const weight=p=>1/Math.max(1,typical/2,p.accuracy)**2;
 const total=kept.reduce((n,p)=>n+weight(p),0);
 const estimate={lat:kept.reduce((n,p)=>n+p.lat*weight(p),0)/total,lon:kept.reduce((n,p)=>n+p.lon*weight(p),0)/total};
 const best=kept.reduce((a,b)=>a.accuracy<=b.accuracy?a:b);
 // Allow sparse fixes only if they already report good accuracy and are stable.
 // Never infer extra precision from the sample count.
 const uncertainty=Math.max(typical,kept.reduce((n,p)=>n+p.accuracy*weight(p),0)/total,best.accuracy+hypot(best,estimate),...kept.map(p=>hypot(p,estimate)));
 const accuracy=Math.ceil(uncertainty*10)/10;
 if(accuracy>maxAccuracy||(kept.length<minSamples&&accuracy>Math.min(5,maxAccuracy)))throw gpsError('GPS-mätningen är för osäker. Stå stilla och försök igen.');
 return {...estimate,accuracy,capturedAt:Math.round(Math.max(...kept.map(p=>p.capturedAt))),sampleCount:unique.length,usedCount:kept.length};
}

// The cached zone geometry only controls how long to sample. No snapping.
export function nearBoundary(p,zones=[]){
 const margin=p.accuracy+1,scale=METERS_PER_DEGREE*Math.cos(p.lat*Math.PI/180);
 function close(points){
  if(!points?.length)return true;
  let a=points.at(-1),ax=(a.lon-p.lon)*scale,ay=(a.lat-p.lat)*METERS_PER_DEGREE;
  for(const b of points){
   const bx=(b.lon-p.lon)*scale,by=(b.lat-p.lat)*METERS_PER_DEGREE,dx=bx-ax,dy=by-ay;
   const t=Math.max(0,Math.min(1,-(ax*dx+ay*dy)/(dx*dx+dy*dy||1)));
   if(Math.hypot(ax+t*dx,ay+t*dy)<=margin)return true;
   ax=bx;ay=by;
  }
  return false;
 }
 return zones.some(z=>z&&z.active!==false&&(z.shape==='polygon'
   ?z.parts.some(part=>close(part.points)||(part.holes||[]).some(h=>close(h.points)))
   :Math.abs(hypot(p,z)-z.radius)<=margin));
}
function stableFix(samples,maxAccuracy,minSamples,zones){
 if(samples.length<Math.max(3,minSamples))return null;
 const last=samples.at(-1);
 if(hypot(last,samples[0])>1.5||last.capturedAt-samples[0].capturedAt<1800||samples.some(p=>p.accuracy>4))return null;
 // Require fixes separated in time, not three callbacks from a single burst.
 if(!samples.some(p=>p.capturedAt-samples[0].capturedAt>=600&&last.capturedAt-p.capturedAt>=600))return null;
 try{
  const result=aggregateGps(samples,{maxAccuracy,minSamples});
  if(result.usedCount!==samples.length||result.accuracy>4||samples.some(p=>hypot(p,result)>1.5)||nearBoundary(result,zones))return null;
  return result;
 }catch{return null}
}

export function gpsProgressText(p){
 if(p.phase==='acquiring')return 'Hämtar GPS-signal… Stå stilla.';
 const quality=p.bestAccuracy!=null?' · bäst ±'+Math.ceil(p.bestAccuracy)+' m':'';
 return 'Mäter GPS · '+Math.ceil(p.remainingMs/1000)+' s · '+p.count+' '+(p.count===1?'mätning':'mätningar')+quality;
}
export function renderGpsProgress(container,p){
 if(!container)return;
 container.textContent=gpsProgressText(p);
 if(p.phase==='sampling'){
  const bar=container.ownerDocument.createElement('progress');bar.className='gps-measure-progress';bar.max=p.durationMs;bar.value=p.durationMs-p.remainingMs;bar.setAttribute('aria-label','GPS-mätningens förlopp');container.append(bar);
 }
}

export function measureGps({durationMs=5000,acquireMs=15000,maxAccuracy=10,minSamples=3,zones=[],onProgress=()=>{},geo=globalThis.navigator?.geolocation,signal}={}){
 if(!geo)return Promise.reject(gpsError('GPS stöds inte på den här enheten.'));
 return new Promise((resolve,reject)=>{
  const began=Date.now(),samples=new Map(),options={enableHighAccuracy:true,maximumAge:0,timeout:acquireMs};
  let done=false,watchId=null,firstAt=null,progressTimer=null,deadline=null,acquireTimer=null,pollTimer=null,pollPending=false,lastFixAt=null,extraRequests=0;
  const doc=globalThis.document;
  const abort=()=>finish(gpsError('GPS-mätningen avbröts. Försök igen.'));
  const visibility=()=>{if(doc?.hidden)abort()};
  const cleanup=()=>{
   clearTimeout(deadline);clearTimeout(acquireTimer);clearInterval(progressTimer);clearTimeout(pollTimer);
   if(watchId!==null)geo.clearWatch?.(watchId);
   signal?.removeEventListener('abort',abort);doc?.removeEventListener('visibilitychange',visibility);
   globalThis.removeEventListener?.('pagehide',abort);
  };
  function finish(error,early){
   if(done)return;done=true;cleanup();
   if(error){reject(error);return}
   try{resolve(early??aggregateGps([...samples.values()],{maxAccuracy,minSamples}))}catch(e){reject(e)}
  }
  function report(){
   if(done)return;
   const values=[...samples.values()];
   onProgress({phase:firstAt===null?'acquiring':'sampling',durationMs,remainingMs:firstAt===null?durationMs:Math.max(0,durationMs-(Date.now()-firstAt)),count:values.length,bestAccuracy:values.length?Math.min(...values.map(p=>p.accuracy)):null});
  }
  function receive(raw){
   if(done)return;
   const c=raw?.coords,p={lat:c?.latitude,lon:c?.longitude,accuracy:c?.accuracy,capturedAt:raw?.timestamp},now=Date.now();
   if(!valid(p)||p.capturedAt<began-1000||now-p.capturedAt>2500||p.capturedAt>now+1000)return;
   if(samples.has(p.capturedAt)||p.capturedAt<(lastFixAt??-Infinity))return;
   lastFixAt=p.capturedAt;samples.set(p.capturedAt,p);
   scheduleFallback();
   if(firstAt===null){firstAt=now;clearTimeout(acquireTimer);deadline=setTimeout(()=>{report();finish()},durationMs)}
   if(now-firstAt>=1800&&now-p.capturedAt<=1000){
    const fix=stableFix([...samples.values()],maxAccuracy,minSamples,zones);
    if(fix){finish(null,fix);return}
   }
   report();
  }
  function failed(e){
   if(done)return;
   if(e?.code===1)finish(gpsError('Tillåt platsåtkomst för att använda GPS.',1));
   // Temporary no-fix errors can recover during the acquisition.
  }
  function scheduleFallback(){
   clearTimeout(pollTimer);
   if(done||pollPending||!geo.getCurrentPosition)return;
   // A healthy watch is sufficient. On devices that stay silent while
   // stationary, allow at most two supplementary attempts after first fix.
   const watching=watchId!=null;
   if(watching&&extraRequests>=2)return;
   const wait=watching?1450:1000;
   if(firstAt!==null&&Date.now()+wait+250>=firstAt+durationMs)return;
   pollTimer=setTimeout(poll,wait);
  }
  function poll(){
   if(done||pollPending||!geo.getCurrentPosition)return;
   const remaining=firstAt===null?began+acquireMs-Date.now():firstAt+durationMs-Date.now();
   if(remaining<200)return;
   if(watchId!=null)extraRequests++;
   pollPending=true;
   const supply=fn=>value=>{if(done)return;pollPending=false;fn(value);scheduleFallback()};
   try{geo.getCurrentPosition(supply(receive),supply(failed),{...options,timeout:Math.min(remaining,watchId!=null?1450:acquireMs)})}
   catch(e){pollPending=false;failed(e);scheduleFallback()}
  }
  if(signal?.aborted||doc?.hidden){abort();return}
  signal?.addEventListener('abort',abort,{once:true});doc?.addEventListener('visibilitychange',visibility);
  globalThis.addEventListener?.('pagehide',abort,{once:true});
  report();
  acquireTimer=setTimeout(()=>finish(gpsError('GPS-signalen kunde inte hämtas i tid. Försök igen.',3)),acquireMs);
  progressTimer=setInterval(report,1000);
  if(geo.watchPosition){try{watchId=geo.watchPosition(receive,failed,options);if(done&&watchId!==null)geo.clearWatch?.(watchId)}catch(e){failed(e)}}
  if(!done){
   if(watchId==null)poll();
   else if(firstAt!==null)scheduleFallback();
   else if(geo.getCurrentPosition)pollTimer=setTimeout(poll,Math.min(4500,acquireMs));
  }
 });
}
