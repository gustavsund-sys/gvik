import {moveZoneVertex} from './zone-edit-geometry.js?v=1';
import * as api from './zone-api.js?v=1';
import {saveZoneCamera} from './zone-camera-data.js?v=1';
const $=id=>document.getElementById(id),ADMIN='hJkbDc8jPkRD8xPmwQgzEJSlBwa2';
let config,number=1,selected='tee',map=null,geometry=null,inspected=null,busy=false,vertex=null,mode='select',undo=null;
const el=(tag,text,cls)=>{const a=document.createElement(tag);if(text!=null)a.textContent=text;if(cls)a.className=cls;return a};
const btn=(text,fn,cls='outline')=>{const b=el('button',text,cls);b.type='button';b.onclick=fn;return b};
const status=t=>{$('status').textContent=t};
function field(label,value,change,type='text',extra={}){const l=el('label',label);const i=el('input');i.type=type;if(type==='checkbox')i.checked=!!value;else i.value=value??'';Object.assign(i,extra);i.oninput=()=>change(type==='checkbox'?i.checked:type==='number'?i.value===''?null:Number(i.value):i.value);l.append(i);return l}
function select(label,values,value,change){const l=el('label',label),i=el('select');for(const [v,t] of values)i.add(new Option(t,v));i.value=value;i.onchange=()=>change(i.value);l.append(i);return l}
const coursePars=[3,3,3,3,3,3,4,4,3];
const hole=()=>config.courses['pay-and-play'].holes[number-1];
const shownZones=()=>hole().zones.filter(z=>(hole().par??coursePars[number-1])>=4||z.type==='green'||z.type==='foregreen'||/foregreen/i.test(z.name));
const isTee=id=>id==='tee'||id==='knatte-tee';
const teeField=id=>id==='knatte-tee'?'knatteTee':'tee';
const teeName=id=>id==='knatte-tee'?'Knattetee':'Seniortee';
function chosen(){return isTee(selected)?hole()[teeField(selected)]:hole().zones.find(z=>z.id===selected)}
let cameraMap=null,cameraReady=false,cameraPending=null;
const cameraStatus=t=>$('camera-status').textContent=t;
function postCamera(){if(cameraMap&&config&&cameraReady){cameraMap.contentWindow.postMessage({type:'zone-map-set',hole:number,tee:$('camera-tee').value==='knatte'?hole().knatteTee:hole().tee,teeLabel:$('camera-tee').value==='knatte'?'Knattetee':'Seniortee',zones:shownZones()},location.origin);$('camera-save').disabled=$('camera-reset').disabled=$('camera-preview').hidden||!!cameraPending}}
function post(){if(map&&config)map.contentWindow?.postMessage({type:'zone-map-set',hole:number,tee:hole().tee,knatteTee:hole().knatteTee,zones:shownZones(),edit:true,selected,vertex,mode},location.origin);postCamera()}
$('camera-toggle').onclick=()=>{
 const holder=$('camera-preview');
 if(!cameraMap){cameraMap=el('iframe',null,'map-frame');cameraMap.title='ZoneGolf kameraförhandsvisning';cameraMap.src='./?course=pay-and-play&zone-map=1&zone-play=1&zone-camera=1';holder.append(cameraMap);holder.hidden=false;cameraStatus('Laddar karta…')}
 else holder.hidden=!holder.hidden;
 $('camera-toggle').textContent=holder.hidden?'Visa kameraförhandsvisning':'Dölj kameraförhandsvisning';
 $('camera-save').disabled=$('camera-reset').disabled=holder.hidden||!cameraReady||!!cameraPending;
 if(!holder.hidden)postCamera();
};
function captureCamera(reset){
 if(!cameraMap||!cameraReady||cameraPending)return;
 const requestId=crypto.randomUUID(),requestedHole=number;
 cameraPending={requestId,hole:requestedHole,reset};
 $('camera-save').disabled=$('camera-reset').disabled=true;
 cameraStatus(reset?'Återställer vy…':'Sparar kameravy…');
 cameraMap.contentWindow.postMessage({type:'zone-camera-capture',hole:requestedHole,requestId},location.origin);
 setTimeout(()=>{if(cameraPending?.requestId===requestId&&!cameraPending.saving){cameraPending=null;cameraStatus('Kartan svarade inte. Försök igen.');postCamera()}},5000);
}
$('camera-tee').onchange=postCamera;
$('camera-save').onclick=()=>captureCamera(false);
$('camera-reset').onclick=()=>captureCamera(true);
window.addEventListener('message',async e=>{
 if(e.origin!==location.origin||e.source!==cameraMap?.contentWindow||!config)return;
 const d=e.data;
 if(d?.type==='zone-map-ready'){cameraReady=true;cameraStatus('Välj en vy och justera kartan.');postCamera();return}
 if(d?.type!=='zone-camera-captured'||!cameraPending||cameraPending.saving||d.requestId!==cameraPending.requestId||d.hole!==cameraPending.hole||!['hole','green'].includes(d.mode))return;
 const pending=cameraPending;pending.saving=true;
 try{
  if(!pending.reset&&!d.view)throw Error('Kameravyn är ogiltig. Zooma in på hålet och försök igen.');
  await saveZoneCamera('pay-and-play',d.hole,d.mode,pending.reset?null:d.view);
  cameraMap.contentWindow.postMessage({type:'zone-camera-updated',hole:d.hole,mode:d.mode,view:pending.reset?null:d.view},location.origin);
  cameraStatus('Hål '+d.hole+' · '+(d.mode==='hole'?'Hålvy':'Greenvy')+(pending.reset?' återställd.':' sparad och publicerad.'));
 }catch(error){cameraStatus(error.message||'Kunde inte spara kameravyn.')}
 finally{cameraPending=null;postCamera()}
});
function pick(id,keep=false){if(!keep||selected!==id){vertex=null;mode='select'}selected=id;const z=chosen();$('selection').textContent=mode==='vertex'?'Dra den gula hörnpunkten eller klicka på dess nya läge.':mode==='place'?'Klicka på kartan för att placera '+(isTee(id)?teeName(id):z?.name):z?.shape==='polygon'?'Vald: '+z.name+' · Dra en vit hörnpunkt för att ändra formen. Klicka på en annan zon för att välja den.':'Klicka på en zon för att välja den. Dragning av kartan fungerar som vanligt.'}
function selectZone(id){if(!isTee(id)&&!hole().zones.some(z=>z.id===id))return;pick(id);drawZones();post()}
function startPlace(id){pick(id);mode='place';drawZones();post()}
function remember(){undo=JSON.parse(JSON.stringify(hole()))}
function place(p){if(!p)return;if(chosen()?.shape==='polygon'){if(!vertex)return;remember();if(!moveZoneVertex(hole(),selected,vertex,p))return}else{remember();if(isTee(selected)&&!chosen())hole()[teeField(selected)]={radius:20,...p};else if(chosen())Object.assign(chosen(),p)}mode='select';drawZones();post()}
window.addEventListener('message',e=>{
 if(e.origin!==location.origin||e.source!==map?.contentWindow||!config)return;
 const d=e.data;if(d?.type==='zone-map-ready'){post();return}
 if(d?.hole!==number)return;
 if(d.type==='zone-map-geometry'){geometry=d;$('use-tee').disabled=!geometry.tee;$('use-knatte').disabled=!geometry.knatteTee;$('import-knatte').disabled=!geometry.knatteTees?.some(Boolean);$('use-green').disabled=!geometry.green}
 if(d.type==='zone-map-select')selectZone(d.zoneId);
 if(d.type==='zone-map-vertex-select'&&chosen()?.shape==='polygon'&&selected===d.zoneId){vertex=d.vertex;mode='vertex';drawZones();post()}
 if(d.type==='zone-map-vertex-move'&&selected===d.zoneId&&chosen()?.shape==='polygon'){vertex=d.vertex;place({lat:d.lat,lon:d.lon})}
 if(d.type==='zone-map-click'&&mode!=='select'&&Number.isFinite(d.lat)&&Number.isFinite(d.lon))place({lat:d.lat,lon:d.lon})
});
function ensureMap(){if(!map){map=el('iframe',null,'map-frame');map.title='Karta för zonredigering';map.src='./?course=pay-and-play&zone-map=1&zone-edit=1';map.onload=post;$('map').append(map);$('map-toggle').textContent='Dölj karta'}}
$('map-toggle').onclick=()=>{if(!map)ensureMap();else{$('map').hidden=!$('map').hidden;$('map-toggle').textContent=$('map').hidden?'Visa karta':'Dölj karta';post()}};
$('use-tee').onclick=()=>{pick('tee');place(geometry?.tee)};
$('use-knatte').onclick=()=>{pick('knatte-tee');place(geometry?.knatteTee)};
$('import-knatte').onclick=()=>{
 const tees=geometry?.knatteTees;if(!tees?.some(Boolean))return;
 const holes=config.courses['pay-and-play'].holes;
 const count=holes.filter((h,i)=>!h.knatteTee&&tees[i]).length;
 if(!count){status('Alla tillgängliga Knattetees är redan inlästa.');return}
 if(!confirm('Hämta '+count+' saknade Knattetees från dina banmarkeringar? Befintliga teeområden behålls.'))return;
 holes.forEach((h,i)=>{if(!h.knatteTee&&tees[i])h.knatteTee={...tees[i]}});
 drawZones();post();status(count+' Knattetees inlästa. Granska lägena och spara inställningarna.');
};
$('undo-point').onclick=()=>{if(!undo)return;config.courses['pay-and-play'].holes[number-1]=undo;undo=null;vertex=null;mode='select';drawZones();post()};
$('cancel-place').onclick=()=>{vertex=null;mode='select';drawZones();post()};
$('use-green').onclick=()=>{let z=hole().zones.find(z=>z.terminal);if(!z){z=newZone('Green',500,'#ae8de4',true);hole().zones.push(z)}pick(z.id);if(geometry?.greenPoints?.length>=3){Object.assign(z,geometry.green,{shape:'polygon',parts:[{points:geometry.greenPoints,holes:[]}]});delete z.radius;drawZones();post();status('Hela greenpolygonen inläst. Granska foregreen och angränsande zoner.') }else place(geometry?.green)};
function newZone(name='Ny målzon',points=100,color='#65a857',terminal=false){return {id:crypto.randomUUID(),name,lat:hole().tee?.lat??null,lon:hole().tee?.lon??null,radius:15,points,color,active:true,terminal,type:terminal?'green':'target'}}
function circleFields(root,obj){const g=el('div',null,'grid');for(const [label,k,step] of [['Latitud','lat','any'],['Longitud','lon','any'],['Radie (meter)','radius','any']])g.append(field(label,obj[k],v=>{obj[k]=v;post()},'number',{step}));root.append(g)}
function polygonFields(root,z){
 const details=el('details');details.append(el('summary','Polygon · '+z.parts.reduce((n,p)=>n+p.points.length+(p.holes||[]).reduce((s,h)=>s+h.points.length,0),0)+' hörnpunkter'));
 details.append(el('p','Dra en hörnpunkt direkt på kartan. Exakt gemensamma hörn flyttas tillsammans; kontrollera angränsande kanter efter ändringen.','muted'));
 const options=[],rings=[];for(const [part,p] of z.parts.entries()){rings.push({part,hole:-1,points:p.points});for(const [hole,h] of (p.holes||[]).entries())rings.push({part,hole,points:h.points})}
 for(const r of rings)for(let point=0;point<r.points.length;point++)options.push([JSON.stringify({part:r.part,hole:r.hole,point}),'Del '+(r.part+1)+(r.hole<0?' · ytterkant':' · innerkant '+(r.hole+1))+' · punkt '+(point+1)]);
 const active=selected===z.id&&vertex?JSON.stringify(vertex):'';
 details.append(select('Välj hörnpunkt för kartklick',[['','Välj punkt'],...options],active,v=>{pick(z.id);if(v){vertex=JSON.parse(v);mode='vertex'}drawZones();post()}));root.append(details);
}
function drawZones(){
 const root=$('zones');root.replaceChildren();
 root.append(select('Hålets par',[[3,'Par 3'],[4,'Par 4'],[5,'Par 5']],String(hole().par??coursePars[number-1]),v=>{hole().par=Number(v);drawZones();post()}));
 if(!isTee(selected)&&!shownZones().some(z=>z.id===selected)){selected='tee';vertex=null;mode='select'}
 const picker=el('div',null,'map-toolbar zone-picker');
 for(const [id,label,color] of [['tee','Senior','#f8e394'],['knatte-tee','Knatte','#75c9e6'],...shownZones().map(z=>[z.id,z.name+' · '+z.points+' p',z.color])]){
  const b=btn(label,()=>selectZone(id),selected===id?'secondary':'outline');b.setAttribute('aria-pressed',String(selected===id));b.style.borderBottom='3px solid '+color;picker.append(b)
 }root.append(picker);
 if(isTee(selected)){
 const tee=el('div',null,'review'),key=teeField(selected),obj=hole()[key];tee.append(el('h3','Start vid '+teeName(selected)),btn('Placera tee på kartan',()=>startPlace(selected),'secondary'));if(obj)circleFields(tee,obj);else tee.append(btn('Ange koordinater manuellt',()=>{hole()[key]={lat:null,lon:null,radius:20};drawZones()}));if(selected==='knatte-tee'&&obj)tee.append(btn('Ta bort Knattetee',()=>{remember();hole().knatteTee=null;drawZones();post()},'danger'));root.append(tee)
 }else{
 const z=chosen(),item=el('div',null,'panel');item.append(el('h3',z.name+' · '+z.points+' p'));
 if(z.shape!=='polygon')item.append(btn('Placera på kartan',()=>startPlace(z.id),'secondary'));
 item.append(field('Namn',z.name,v=>{z.name=v}),field('Grundpoäng',z.points,v=>{z.points=v;post()},'number',{min:0,max:5000,disabled:z.type==='fairway'}),field('Färg',z.color,v=>{z.color=v;post()},'color'),field('Zontyp',z.type,v=>z.type=v),field('Aktiv',z.active,v=>{z.active=v;post()},'checkbox'),field('Avslutar hålet',z.terminal,v=>z.terminal=v,'checkbox'));if(z.shape==='polygon')polygonFields(item,z);else circleFields(item,z);item.append(btn('Ta bort zon',()=>{if(confirm('Ta bort målzonen?')){hole().zones=hole().zones.filter(x=>x.id!==z.id);selected='tee';vertex=null;mode='select';undo=null;drawZones();post()}},'danger'));root.append(item)
 }
 $('tee-progress').textContent='Knattetee: '+config.courses['pay-and-play'].holes.filter(h=>h.knatteTee&&[h.knatteTee.lat,h.knatteTee.lon,h.knatteTee.radius].every(Number.isFinite)&&h.knatteTee.radius>=1&&h.knatteTee.radius<=100).length+'/9 hål markerade';
 $('undo-point').disabled=!undo;$('cancel-place').hidden=mode==='select';pick(selected,true)
}
$('import-draft').onclick=()=>run(async()=>{
 if(config.enabled){status('Stäng först ZoneGolf och spara innan ett nytt zonförslag läses in.');return}
 if(config.courses['pay-and-play'].holes.some(h=>h.zones.length)&&!confirm('Ersätt det osparade zonutkastet med förslaget från banans markeringar?'))return;
 const r=await fetch('./zone-draft.json?v=5');if(!r.ok)throw Error('Zonförslaget kunde inte hämtas.');
 const d=await r.json();config.courses['pay-and-play'].holes=d.holes.map(({number,tee,zones})=>({number,tee,zones,par:config.courses['pay-and-play'].holes[number-1]?.par??coursePars[number-1],knatteTee:config.courses['pay-and-play'].holes[number-1]?.knatteTee||null}));
 undo=null;vertex=null;mode='select';selected='tee';draw();status('Målzoner inlästa i utkastet, en fairwayzon på varje hål. Granska alla hål före publicering. Spara när du är nöjd.');
});
$('add-zone').onclick=()=>{if(hole().zones.length>=20)return status('Max 20 zoner per hål.');const z=newZone();hole().zones.push(z);pick(z.id);drawZones();post()};
function localDate(ms){const d=new Date(ms);return new Date(ms-d.getTimezoneOffset()*60000).toISOString().slice(0,16)}
function drawEvents(){const r=$('events');r.replaceChildren();for(const e of config.competitions){const item=el('div',null,'panel');item.append(field('Namn',e.name,v=>e.name=v),select('Spelläge',[['competition','Tävling'],['championship','Mästerskap · klubbadministrerat']],e.mode,v=>e.mode=v),select('Klass',config.classes.map(x=>[x,x]),e.className,v=>e.className=v),field('Start',localDate(e.start),v=>e.start=new Date(v).getTime(),'datetime-local'),field('Slut',localDate(e.end),v=>e.end=new Date(v).getTime(),'datetime-local'),field('Aktiv',e.active,v=>e.active=v,'checkbox'),field('Tillåt tvåboll (endast vanlig tävling)',e.allowPair,v=>e.allowPair=v,'checkbox'),select('Tillåtna tees',[['senior','Enbart Seniortee'],['knatte','Enbart Knattetee'],['senior,knatte','Båda tees']],(e.allowedTees||['senior']).join(','),v=>e.allowedTees=v.split(',')),btn('Ta bort tävling',()=>{if(confirm('Ta bort tävling från inställningarna?')){config.competitions=config.competitions.filter(x=>x.id!==e.id);drawEvents()}},'danger'));r.append(item)}}
$('add-event').onclick=()=>{config.competitions.push({id:crypto.randomUUID(),name:'Ny tävling',mode:'competition',className:config.classes[0],active:false,allowPair:false,start:Date.now(),end:Date.now()+86400000});drawEvents()};
function draw(){ $('enabled').checked=config.enabled;$('enabled').onchange=()=>config.enabled=$('enabled').checked;$('multipliers').value=config.multipliers.join(', ');$('multipliers').oninput=()=>config.multipliers=$('multipliers').value.split(',').map(x=>Number(x.trim()));$('classes').value=config.classes.join(', ');$('classes').onchange=()=>{config.classes=$('classes').value.split(',').map(x=>x.trim()).filter(Boolean);drawEvents()};$('settings').replaceChildren();for(const [k,l] of [['maxAccuracy','Max GPS-osäkerhet (m)'],['maxAge','GPS max ålder (ms)'],['maxShot','Äldre GPS-rundor: flagga slag över (m)'],['minInterval','Äldre GPS-rundor: min tidsintervall (ms)']])$('settings').append(field(l,config[k],v=>config[k]=v,'number'));$('hole').replaceChildren(...Array.from({length:9},(_,i)=>new Option('Hål '+(i+1),i+1)));$('hole').value=number;drawZones();drawEvents();ensureMap();post()}
$('hole').onchange=()=>{number=Number($('hole').value);selected='tee';vertex=null;mode='select';undo=null;geometry=null;$('use-tee').disabled=$('use-knatte').disabled=$('import-knatte').disabled=$('use-green').disabled=true;drawZones();post()};
async function run(fn){if(busy)return;busy=true;try{await fn()}catch(e){status(e.message||'Åtgärden misslyckades.')}finally{busy=false}}
$('save').onclick=()=>run(async()=>{if(!confirm('Spara ny regelversion? Pågående rundor påverkas inte.'))return;config=await api.call('adminSaveConfig',{config,requestId:api.reqid()});undo=null;mode='select';vertex=null;status('Sparat. Version '+config.version);draw()});
async function loadGroups(){const groups=await api.call('adminGroups'),r=$('group-list');r.replaceChildren();for(const g of groups){const row=el('div',null,'list-row');row.append(el('span',g.members.join(', ')+' · '+(g.state==='abandoned'?'Avbruten':g.state)+' · hål '+g.hole),btn('Granska',()=>run(()=>inspect(g.code))));r.append(row)}if(!groups.length)r.textContent='Inga grupper ännu.'}
$('groups').onclick=()=>run(loadGroups);
async function inspect(code){inspected=await api.call('adminInspect',{code});const g=inspected,r=$('inspect');r.replaceChildren(el('h3',g.code),el('p',g.mode+' · '+(g.state==='abandoned'?'Avbruten':g.state)));if(g.abandonedReason==='insufficient-markers')r.append(el('p','Avbruten: oberoende markör saknas.'));for(const [uid,w] of Object.entries(g.withdrawals||{}))r.append(el('p',(g.members.find(m=>m.uid===uid)?.alias||uid)+' avbröt på hål '+w.hole));for(const change of g.markerChanges||[])r.append(el('p','Markörbyte · hål '+change.hole+' · '+(g.members.find(m=>m.uid===change.target)?.alias||change.target)));if(g.state==='lobby'&&g.mode==='championship'){const order=g.members.map(m=>m.uid),fields=el('div');for(let i=0;i<order.length;i++)fields.append(select('Markörplats '+(i+1),g.members.map(m=>[m.uid,m.alias]),order[i],v=>order[i]=v));r.append(fields,btn('Starta med vald markörsordning',()=>run(async()=>{await api.call('adminStart',{code,order,requestId:api.reqid()});await inspect(code)}),'primary'))}
 for(const [target,marker] of Object.entries(g.pendingMarkers||{})){const row=el('div',null,'list-row');row.append(el('span','Markörbyte väntar: '+(g.members.find(m=>m.uid===target)?.alias||target)+' → '+(g.members.find(m=>m.uid===marker)?.alias||marker)));if(g.state==='active')row.append(btn('Godkänn markörbyte',()=>run(async()=>{const reason=prompt('Motivering (obligatorisk)');if(!reason)return;await api.call('adminApproveMarker',{code,target,reason,requestId:api.reqid()});await inspect(code)}),'primary'));r.append(row)}
 for(const m of g.members){const sec=el('details');sec.append(el('summary',m.alias+(g.withdrawals?.[m.uid]?.discardedAt?' · Strykt':'')+' · '+(g.members.find(x=>x.uid===(g.markerByTarget?.[m.uid]||Object.keys(g.markers||{}).find(k=>g.markers[k]===m.uid)))?.alias||'Ingen markör')));for(const [i,h] of (g.players?.[m.uid]?.holes||[]).entries()){if(!h.startedAt)continue;const item=el('div',null,'review');item.append(el('strong','Hål '+(i+1)+' · '+h.status+' · '+(h.score??'–')+' p'));if(h.manualAdjustment){item.append(el('p','Markörjustering: '+(h.manualAdjustment.previousScore??h.manualAdjustment.original)+' → '+h.manualAdjustment.score+' p · '+h.manualAdjustment.reason));for(const c of h.manualAdjustment.items||[])item.append(el('p','Slag '+c.stroke+': '+c.originalZone+' ('+c.originalPoints+' p) → '+c.zone+' ('+c.points+' p)'));}for(const s of h.strokes)item.append(el('p','Slag '+s.seq+' · '+s.kind+(s.voided?' · korrigerad':'')+(s.at?' · '+new Date(s.at).toLocaleTimeString('sv-SE'):'')));for(const c of h.checks){if(g.manualPositions&&c.stroke===0)continue;item.append(el('p',(g.manualPositions?'Slag '+c.stroke:'GPS '+c.seq)+' · '+(c.zone||'Utanför zon')+' · '+(c.points??'–')+' p'+(Number.isFinite(c.lat)?' · '+c.lat.toFixed(5)+', '+c.lon.toFixed(5)+' ±'+Math.round(c.accuracy)+'m':'')));}for(const flag of h.flags)item.append(el('p',flag));if(h.playerLocked&&h.markerLocked&&['active','complete'].includes(g.state)){const resolve=reject=>run(async()=>{const reason=prompt('Motivering (obligatorisk)');if(!reason)return;const s=reject?'0':prompt('Korrigerad poäng',String(h.score??h.summary?.best?.points??0));if(s===null||!/^\d+$/.test(s))return;await api.call('adminResolve',{code,target:m.uid,hole:i+1,score:Number(s),reject,reason,requestId:api.reqid()});await inspect(code)});item.append(btn('Korrigera',()=>resolve(false)),btn('Underkänn',()=>resolve(true),'danger'))}sec.append(item)}r.append(sec)}const hist=el('details');hist.append(el('summary','Ändringshistorik'));for(const a of g.audit||[])hist.append(el('p',a.action+' · hål '+a.hole+' · '+(a.action==='adjustScore'?a.previousScore+' → '+a.score+' p · ':'')+(a.reason||'')+' · '+new Date(a.at).toLocaleString('sv-SE')));r.append(hist)}
await api.ready();api.watch(u=>{const ok=u?.uid===ADMIN;$('admin').hidden=!ok;$('login').hidden=ok;if(!ok){status('Administratörsbehörighet krävs.');return}run(async()=>{config=await api.call('adminConfig');const existing=config.courses['pay-and-play'].holes.flatMap(h=>h.zones);if(!config.enabled&&existing.length===45&&existing.every(z=>z.shape!=='polygon'&&/^pp-[1-9]-(short|mid|long|near|green)$/.test(z.id))){const r=await fetch('./zone-draft.json?v=5');if(r.ok){const d=await r.json();config.courses['pay-and-play'].holes=d.holes.map(({number,tee,zones})=>({number,tee,zones,par:config.courses['pay-and-play'].holes[number-1]?.par??coursePars[number-1],knatteTee:config.courses['pay-and-play'].holes[number-1]?.knatteTee||null}));status('Nytt polygonutkast inläst. Granska och spara för att ersätta det tidigare cirkelförslaget.');draw();return}}status('Version '+config.version+' · '+(config.enabled?'Öppet':'Stängt'));draw()})});
