import {DRAFT_HOLES} from './zone-draft.js';
import polygonClipping from 'polygon-clipping';
// Server-only rules. No client-supplied scores or timestamps are trusted.
export class ZoneError extends Error {constructor(code,message){super(message);this.code=code}}
export function requireThat(condition,message,code='failed-precondition'){if(!condition)throw new ZoneError(code,message)}
export const COURSE='pay-and-play', ADMIN='hJkbDc8jPkRD8xPmwQgzEJSlBwa2';
export const COURSE_PARS=[3,3,3,3,3,3,4,4,3];
export const holePar=h=>h?.par??COURSE_PARS[h?.number-1]??3;
export const DEFAULT_CONFIG={enabled:false,version:0,multipliers:[0,100,75,50,30,20,10],maxAccuracy:25,maxAge:20000,maxShot:350,minInterval:1800,classes:['Öppen'],courses:{[COURSE]:{name:'Pay & Play',holes:DRAFT_HOLES.map(h=>({...h,par:holePar(h)}))}},competitions:[]};
export const clone=x=>JSON.parse(JSON.stringify(x));
export function distance(a,b){const r=Math.PI/180,df=(b.lat-a.lat)*r,dl=(b.lon-a.lon)*r;const h=Math.sin(df/2)**2+Math.cos(a.lat*r)*Math.cos(b.lat*r)*Math.sin(dl/2)**2;return 6371008.8*2*Math.asin(Math.sqrt(Math.min(1,h)))}
const finite=(x,min,max)=>typeof x==='number'&&Number.isFinite(x)&&x>=min&&x<=max;
const int=(x,min,max)=>Number.isInteger(x)&&x>=min&&x<=max;
const str=(x,n)=>typeof x==='string'&&x.trim().length>0&&x.length<=n;
const coord=p=>p&&finite(p.lat,-90,90)&&finite(p.lon,-180,180);
const circle=p=>coord(p)&&finite(p.radius,1,100);
export const TEE_NAMES={senior:'Seniortee',knatte:'Knattetee'};
const teeKey=tee=>tee===undefined?'senior':tee;
export function availableTees(config){
 const holes=config?.courses?.[COURSE]?.holes;
 return ['senior',...(Array.isArray(holes)&&holes.length===9&&holes.every(h=>circle(h.knatteTee))?['knatte']:[])];
}
export function eventTees(event){return event?.allowedTees??['senior']}
export function validateTee(config,event,tee){
 const key=teeKey(tee);
 requireThat(Object.hasOwn(TEE_NAMES,key)&&availableTees(config).includes(key),'Den valda teen är inte tillgänglig på alla hål.','invalid-argument');
 requireThat(!event||eventTees(event).includes(key),'Den valda teen är inte tillåten i tävlingen.','invalid-argument');
 return key;
}
const teeFor=(hole,tee)=>teeKey(tee)==='knatte'?hole.knatteTee:hole.tee;
// Use the same geographic polygon vertices as the map. A local metre
// projection avoids treating longitude degrees as equal to latitude degrees.
const xy=(v,p)=>[(v.lon-p.lon)*111195*Math.cos(p.lat*Math.PI/180),(v.lat-p.lat)*111195];
function ringInfo(points,p){
 let inside=false,min=Infinity;const q=points.map(v=>xy(v,p));
 for(let i=0,j=q.length-1;i<q.length;j=i++){
  const [ax,ay]=q[j],[bx,by]=q[i],dx=bx-ax,dy=by-ay,t=Math.max(0,Math.min(1,-(ax*dx+ay*dy)/(dx*dx+dy*dy||1)));
  min=Math.min(min,Math.hypot(ax+t*dx,ay+t*dy));
  if((ay>0)!==(by>0)&&0<ax+(bx-ax)*(-ay)/(by-ay))inside=!inside;
 }
 return {inside:inside||min<=.015,distance:min};
}
function cleanRing(points){
 requireThat(Array.isArray(points)&&points.length>=3&&points.length<=220&&points.every(coord),'Ogiltig polygonring.','invalid-argument');
 const ring=points.map(({lat,lon})=>({lat,lon})),q=ring.map(p=>xy(p,ring[0]));
 requireThat(new Set(ring.map(p=>p.lat+','+p.lon)).size===ring.length,'Polygonen har dubbla hörnpunkter.','invalid-argument');
 const area=Math.abs(q.reduce((sum,p,i)=>{const a=q[(i+1)%q.length];return sum+p[0]*a[1]-a[0]*p[1]},0))/2;
 requireThat(area>=1&&q.every(p=>Math.hypot(...p)<1000),'Polygonen är för liten eller för stor.','invalid-argument');
 const cross=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
 const box=(a,b,c)=>c[0]>=Math.min(a[0],b[0])-1e-8&&c[0]<=Math.max(a[0],b[0])+1e-8&&c[1]>=Math.min(a[1],b[1])-1e-8&&c[1]<=Math.max(a[1],b[1])+1e-8;
 function intersect(a,b,c,d){const u=cross(a,b,c),v=cross(a,b,d),w=cross(c,d,a),x=cross(c,d,b);return (u*v<0&&w*x<0)||([Math.abs(u)<1e-8&&box(a,b,c),Math.abs(v)<1e-8&&box(a,b,d),Math.abs(w)<1e-8&&box(c,d,a),Math.abs(x)<1e-8&&box(c,d,b)].some(Boolean))}
 for(let i=0;i<q.length;i++)for(let j=i+2;j<q.length;j++){if(i===0&&j===q.length-1)continue;requireThat(!intersect(q[i],q[(i+1)%q.length],q[j],q[(j+1)%q.length]),'Polygonen korsar sig själv.','invalid-argument')}
 return ring;
}
function cleanShape(z){
 if(z.shape!=='polygon'){requireThat((z.shape===undefined||z.shape==='circle')&&circle(z),'Ogiltig cirkel.','invalid-argument');return {radius:z.radius}}
 requireThat(coord(z)&&Array.isArray(z.parts)&&z.parts.length>=1&&z.parts.length<=12,'Ogiltig polygon.','invalid-argument');
 const parts=z.parts.map(part=>{
  const points=cleanRing(part.points),holes=part.holes||[];
  requireThat(Array.isArray(holes)&&holes.length<=8,'För många innergränser.','invalid-argument');
  return {points,holes:holes.map(h=>{const ring=cleanRing(h.points);requireThat(ring.every(p=>ringInfo(points,p).inside),'Innergränsen måste ligga inuti polygonen.','invalid-argument');return {points:ring}})};
 });
 requireThat(parts.reduce((n,p)=>n+p.points.length+p.holes.reduce((s,h)=>s+h.points.length,0),0)<=600,'För många polygonpunkter i en zon.','invalid-argument');
 return {shape:'polygon',parts};
}
export function zoneContains(z,p){
 if(z.shape!=='polygon')return distance(z,p)<=z.radius;
 return z.parts.some(part=>ringInfo(part.points,p).inside&&!(part.holes||[]).some(h=>ringInfo(h.points,p).inside));
}
export function zoneEdgeDistance(z,p){
 if(z.shape!=='polygon')return Math.abs(z.radius-distance(z,p));
 return Math.min(...z.parts.flatMap(part=>[ringInfo(part.points,p).distance,...(part.holes||[]).map(h=>ringInfo(h.points,p).distance)]));
}
const id=x=>typeof x==='string'&&/^[a-zA-Z0-9_-]{1,48}$/.test(x);
export function cleanConfig(raw,version){
 requireThat(raw&&typeof raw.enabled==='boolean'&&Array.isArray(raw.multipliers)&&raw.multipliers.length===7&&raw.multipliers[0]===0&&raw.multipliers[1]===100&&raw.multipliers.every((x,i,a)=>int(x,0,100)&&(i<2||x<=a[i-1])),'Kontrollera multiplikatorerna.','invalid-argument');
 requireThat(int(raw.maxAccuracy,5,50)&&int(raw.maxAge,5000,60000)&&int(raw.maxShot,100,600)&&int(raw.minInterval,500,15000),'Kontrollera GPS-inställningarna.','invalid-argument');
 requireThat(Array.isArray(raw.classes)&&raw.classes.length>=1&&raw.classes.length<=12&&raw.classes.every(x=>str(x,32))&&new Set(raw.classes).size===raw.classes.length,'Kontrollera spelklasserna.','invalid-argument');
 requireThat(raw.courses&&Object.keys(raw.courses).length===1&&raw.courses[COURSE],'Pay & Play är den konfigurerade banan.','invalid-argument');
 const holes=raw.courses[COURSE].holes;
 requireThat(Array.isArray(holes)&&holes.length===9,'Alla nio hål måste finnas.','invalid-argument');
 const cleanHoles=holes.map((h,i)=>{
  requireThat(h.number===i+1&&(h.tee===null||circle(h.tee))&&Array.isArray(h.zones)&&h.zones.length<=20,'Ogiltigt hål eller tee.','invalid-argument');
  requireThat(int(holePar(h),3,5),'Par måste vara 3, 4 eller 5.','invalid-argument');
  requireThat(h.knatteTee==null||circle(h.knatteTee),'Ogiltig Knattetee.','invalid-argument');
  const zones=h.zones.map(z=>{
   requireThat(id(z.id)&&str(z.name,48)&&coord(z)&&int(z.points,0,5000)&&/^#[0-9a-f]{6}$/i.test(z.color)&&typeof z.active==='boolean'&&typeof z.terminal==='boolean'&&str(z.type,24),'Ogiltig målzon.','invalid-argument');
   return {id:z.id,name:z.name,lat:z.lat,lon:z.lon,...cleanShape(z),points:z.points,color:z.color,active:z.active,terminal:z.terminal,type:z.type};
  });
  requireThat(new Set(zones.map(z=>z.id)).size===zones.length,'Zon-ID måste vara unika.','invalid-argument');
  if(raw.enabled)requireThat(h.tee&&zones.some(z=>z.active&&z.terminal&&z.points>0),'Alla hål behöver en tee och aktiv slutzon innan publicering.');
  return {number:i+1,par:holePar(h),tee:h.tee?{lat:h.tee.lat,lon:h.tee.lon,radius:h.tee.radius}:null,knatteTee:h.knatteTee?{lat:h.knatteTee.lat,lon:h.knatteTee.lon,radius:h.knatteTee.radius}:null,zones};
 });
 requireThat(Array.isArray(raw.competitions)&&raw.competitions.length<=40,'För många tävlingar.','invalid-argument');
 const competitions=raw.competitions.map(c=>{
  requireThat(id(c.id)&&str(c.name,64)&&['competition','championship'].includes(c.mode)&&raw.classes.includes(c.className)&&typeof c.active==='boolean'&&typeof c.allowPair==='boolean'&&int(c.start,0,8640000000000000)&&int(c.end,c.start+1,8640000000000000),'Ogiltig tävling.','invalid-argument');
  const allowedTees=eventTees(c);
  requireThat(Array.isArray(allowedTees)&&allowedTees.length>=1&&allowedTees.length<=2&&new Set(allowedTees).size===allowedTees.length&&allowedTees.every(t=>['senior','knatte'].includes(t)),'Välj vilka tees tävlingen tillåter.','invalid-argument');
  requireThat(!allowedTees.includes('knatte')||cleanHoles.every(h=>circle(h.knatteTee)),'Markera Knattetee på alla nio hål innan den tillåts i tävlingen.','invalid-argument');
  return {id:c.id,name:c.name,mode:c.mode,className:c.className,active:c.active,allowPair:c.allowPair,start:c.start,end:c.end,course:COURSE,allowedTees};
 });
 requireThat(new Set(competitions.map(c=>c.id)).size===competitions.length,'Tävlings-ID måste vara unika.','invalid-argument');
 requireThat(Buffer.byteLength(JSON.stringify(cleanHoles),'utf8')<160000,'Zonkonfigurationen är för stor.','invalid-argument');
 return {enabled:raw.enabled,version,multipliers:[...raw.multipliers],maxAccuracy:raw.maxAccuracy,maxAge:raw.maxAge,maxShot:raw.maxShot,minInterval:raw.minInterval,classes:[...raw.classes],courses:{[COURSE]:{name:'Pay & Play',holes:cleanHoles}},competitions};
}
// Keep the administrator's original polygon IDs and coordinates. Existing configured
// zones are translated to the new scoring system only when a new round starts.
const FAIRWAY_POINTS={4:50,3:100,2:200,1:300};
export function fairwayNumber(z){
 const named=/^fairway\s*zon\s*([1-4])$/i.exec(z.name||'');
 if(named)return Number(named[1]);
 const key=String(z.id||'').split('-').at(-1);
 const byKey={short:4,mid:3,long:2,near:1};
 if(byKey[key])return byKey[key];
 return ({'kort zon':4,'mellanzon':3,'lång zon':2,'nära green':1})[String(z.name||'').toLowerCase()]||null;
}
// True polygon union, not a convex hull or a bounding box. Shared internal
// borders disappear; disconnected patches and inner exclusions remain intact.
function unionFairway(h,fairways){
 const active=fairways.filter(z=>z.active),source=active.length?active:fairways,first=source[0];
 const common={id:fairways.length===1?first.id:'pp-'+h.number+'-fairway',name:'Fairway',points:holePar(h)===3?100:200,type:'fairway',terminal:false,active:active.length>0,color:'#65a857'};
 if(source.length===1)return {...first,...common};
 const ring=points=>points.map(p=>[p.lon,p.lat]);
 const polygons=source.flatMap(z=>z.shape==='polygon'?z.parts.map(part=>[ring(part.points),...(part.holes||[]).map(q=>ring(q.points))]):[
  [Array.from({length:64},(_,i)=>{const a=i*2*Math.PI/64;return [z.lon+z.radius*Math.cos(a)/(111195*Math.cos(z.lat*Math.PI/180)),z.lat+z.radius*Math.sin(a)/111195]})]
 ]);
 const merged=polygonClipping.union(...polygons),points=r=>r.slice(0,-1).map(([lon,lat])=>({lon,lat}));
 requireThat(merged.length>0,'Fairwaypolygonen kunde inte slås samman.','invalid-argument');
 const result={...common,lat:first.lat,lon:first.lon,shape:'polygon',parts:merged.map(([outer,...holes])=>({points:points(outer),holes:holes.map(q=>({points:points(q)}))}))};
 // An edited zone's old label point need not be within the new polygon.
 if(!zoneContains(result,result))Object.assign(result,result.parts[0].points[0]);
 return result;
}
export function normalizeScoringHole(h,playing=false,unified=true,par3Fairway=unified){
 const par=holePar(h);
 let zones=h.zones.map(z=>{
  if(z.type==='green')return {...z};
  if(z.type==='foregreen'||/foregreen/i.test(z.name)||/foregreen$/i.test(z.id))return {...z,type:'foregreen'};
  const n=fairwayNumber(z);
  return n?{...z, name:'Fairwayzon '+n,points:FAIRWAY_POINTS[n],type:'fairway',terminal:false}:z;
 });
 if(unified){
  const fairways=zones.filter(z=>z.type==='fairway');
  const rest=zones.filter(z=>z.type!=='fairway');
  zones=(par>=4||par3Fairway)&&fairways.length?[unionFairway(h,fairways),...rest]:rest;
 }
 return {...h,par,zones:playing?zones.filter(z=>z.type==='green'||z.type==='foregreen'||(par>=4||par3Fairway)&&z.type==='fairway'):zones};
}
export function scoringConfig(config,playing=false,unified=true,par3Fairway=unified){
 const copy=clone(config);
 copy.courses[COURSE].holes=copy.courses[COURSE].holes.map(h=>normalizeScoringHole(h,playing,unified,par3Fairway));return copy;
}
export function lookupZone(hole,p){return hole.zones.filter(z=>z.active&&zoneContains(z,p)).sort((a,b)=>b.points-a.points||Number(b.terminal)-Number(a.terminal)||a.id.localeCompare(b.id))[0]||null}
export function points(config,base,strokes){return Math.round(base*config.multipliers[Math.min(strokes,6)]/100)}
// Existing rounds retain their original rules; new rounds snapshot par scoring.
// Handicap is stored as integer tenths, read from the profile on entry.
// New rounds freeze their scoring policy and every player's handicap.
export const validZoneHcp=h=>int(h,-40,560);
export const profileHandicap=profile=>validZoneHcp(profile?.h)?profile.h:0;
export const fairwayBonusHcp=(config,hcp)=>config.hcpFairwayBonus===true&&validZoneHcp(hcp)&&hcp>=150?hcp:0;
const memberHcp=(g,uid)=>g.members.find(m=>m.uid===uid)?.hcp??0;
const holeHcp=(g,h)=>g.members.find(m=>g.players[m.uid]?.holes.includes(h))?.hcp??0;
export function zoneScore(config,hole,zone,strokes,isStroke=true,hcp=0){
 const green=config.parScoring===true&&zone?.type==='green',par=holePar(hole);
 if(config.fairwayScoring===true&&zone?.type==='fairway'){
  const base=(par>=4||config.par3Fairway===true)&&strokes===1&&isStroke?zone.points:0;
  const hcpBonus=Math.round(base*fairwayBonusHcp(config,hcp)/1000);
  const fairwayPoints=base+hcpBonus;
  return {points:fairwayPoints,multiplier:base?100:0,bonus:0,fairwayPoints,hcpBonus};
 }
 const approach=green||config.fairwayScoring===true&&zone?.type==='foregreen';
 const effective=strokes>0&&approach?Math.max(1,strokes-(par-3)):strokes;
 const multiplier=config.multipliers[Math.min(effective,6)];
 const bonus=green&&par>=4&&strokes>0&&strokes<par-2?250:0;
 return {points:points(config,zone?.points||0,effective)+bonus,multiplier,bonus};
}
function checkScore(config,hole,check,strokes,isStroke=true,hcp=0){
 const zone=hole.zones.find(z=>z.id===check.zoneId)||(check.zoneId===undefined?hole.zones.find(z=>z.name===check.zone):null);
 return zoneScore(config,hole,{type:zone?.type,points:check.base||0},strokes,isStroke,hcp);
}
export function scoreTotals(rows,config){
 const fairway=config.fairwayScoring===true?Math.max(0,...rows.map(r=>r.fairwayPoints||0)):0;
 const approach=Math.max(0,...rows.map(r=>config.fairwayScoring===true?(r.points||0)-(r.fairwayPoints||0):r.points||0));
 return {fairway,approach,total:fairway+approach};
}
export function maxHole(h,config={parScoring:true},hcp=0){
 const zones=h.zones.filter(z=>z.active);
 if(!config.fairwayScoring)return Math.max(0,...zones.map(z=>z.points+(config.parScoring&&z.type==='green'&&holePar(h)>=4?250:0)));
 const par=holePar(h),fairway=(par>=4||config.par3Fairway===true)?Math.max(0,...zones.filter(z=>z.type==='fairway').map(z=>zoneScore(config,h,z,1,true,hcp).points)):0;
 const approach=zones.filter(z=>z.type!=='fairway');
 const first=Math.max(0,...approach.map(z=>zoneScore(config,h,z,1).points));
 const after=Math.max(0,...approach.map(z=>zoneScore(config,h,z,2).points));
 return Math.max(first,fairway+after);
}
function playerMaximum(g,uid){
 if(!g.config.hcpFairwayBonus)return g.maximum;
 return g.config.courses[COURSE].holes.reduce((n,h)=>n+maxHole(h,g.config,memberHcp(g,uid))+(g.mode==='training'||g.manualPositions?0:50),0);
}
export function maximum(config){return config.courses[COURSE].holes.reduce((sum,h)=>sum+maxHole(h,{parScoring:false}),0)}
export function award(total,max){const ratio=max?total/max:0;return ratio>=1?'Perfect Round':ratio>=4000/4500?'Diamond':ratio>=3000/4500?'Gold':ratio>=2000/4500?'Silver':ratio>=1000/4500?'Bronze':'Rookie'}
export function position(raw,config,now){
 requireThat(coord(raw)&&finite(raw.accuracy,0,config.maxAccuracy),'GPS-noggrannheten är otillräcklig. Försök igen.','invalid-argument');
 requireThat(int(raw.capturedAt,now-config.maxAge,now+3000),'GPS-positionen är för gammal. Hämta en ny.','invalid-argument');
 return {lat:raw.lat,lon:raw.lon,accuracy:raw.accuracy,capturedAt:raw.capturedAt,at:now};
}
// A ZoneGolf name is captured from the verified member's saved golf profile.
export function profilePlayerName(profile){
 const name=typeof profile?.name==='string'?profile.name.trim():'';
 requireThat(str(name,24),'Spara ditt spelnamn i golfprofilen under Mitt konto innan du spelar ZoneGolf.');
 return name;
}
export function newGroup(code,uid,alias,mode,eventId,now,tee='senior',hcp=0){
 requireThat(['training','competition','championship'].includes(mode),'Ogiltigt spelläge.','invalid-argument');
 requireThat(str(alias,24),'Ange ett visningsnamn.','invalid-argument');
 return {code,owner:uid,mode,eventId:eventId||'',createdAt:now,updatedAt:now,state:'lobby',members:[{uid,alias:alias.trim(),tee,hcp}],markers:{},hole:1,players:{},audit:[]};
}
export function joinGroup(g,uid,alias,tee='senior',hcp=0){
 requireThat(g.state==='lobby','Gruppen är redan låst.');
 if(g.members.some(x=>x.uid===uid))return;
 requireThat(g.members.length<4&&str(alias,24),'Gruppen är full eller namnet är ogiltigt.');
 g.members.push({uid,alias:alias.trim(),tee,hcp});
}
export const controller=m=>m?.controller||m?.uid;
export const markerAccount=(g,target)=>g.pendingMarkers?.[target]?null:g.markerByTarget?g.markerByTarget[target]:Object.keys(g.markers||{}).find(k=>g.markers[k]===target);
export const withdrawn=(g,uid)=>Object.hasOwn(g.withdrawals||{},uid);
export const activeMembers=g=>g.members.filter(m=>!withdrawn(g,m.uid));
export const hasActiveRound=(g,uid)=>!!g&&['lobby','active'].includes(g.state)&&!withdrawn(g,uid);
export function addPlayer(g,m){requireThat(g.state==='lobby'&&g.members.length<4&&str(m.alias,24)&&!g.members.some(x=>x.uid===m.uid),'Gruppen är full, låst eller namnet är ogiltigt.');g.members.push(m)}
export function assignMarkers(members,order){
 requireThat(order.length===members.length&&new Set(order).size===members.length&&order.every(uid=>members.some(m=>m.uid===uid)),'Ogiltig markörtilldelning.');
 return Object.fromEntries(order.map((uid,i)=>[uid,order[(i+1)%order.length]]));
}
function freshHole(){return {checks:[],strokes:[],playerLocked:false,markerLocked:false,status:'not-started',score:null,flags:[],proposals:[],approvals:[],startedAt:null}}
export function startGroup(g,config,event,order,now,manualPositions=false){
 requireThat(g.state==='lobby'&&config.enabled,'ZoneGolf är inte öppet.');
 const n=g.members.length;
 for(const m of g.members){m.tee=validateTee(config,g.mode==='training'?null:event,m.tee);m.hcp=validZoneHcp(m.hcp)?m.hcp:0}
 if(g.mode==='training'){requireThat(n>=1&&n<=4,'Max fyra spelare.');g.markers={}}
 else{
  requireThat(event&&event.active&&event.mode===g.mode&&now>=event.start&&now<=event.end,'Tävlingen är inte öppen.');
  requireThat(n>=(g.mode==='championship'||!event.allowPair?3:2),'För få spelare.');
  g.markers=assignMarkers(g.members,order);
  if(g.members.some(m=>controller(m)!==m.uid)){
   const controllers=[...new Set(g.members.map(controller))];
   requireThat(controllers.length>=2,'Tävlingen kräver minst två oberoende konton/enheter för markörregistrering.');
   const load=Object.fromEntries(controllers.map(x=>[x,0]));
   g.markerByTarget={};g.markers={};
   for(const target of order){const self=controller(g.members.find(m=>m.uid===target));const marker=controllers.filter(x=>x!==self).sort((a,b)=>load[a]-load[b])[0];g.markerByTarget[target]=marker;load[marker]++}
  }
 }
 g.manualPositions=manualPositions;g.postHoleReview=true;g.flowV2=true;g.config=scoringConfig(config,true);g.config.parScoring=true;g.config.fairwayScoring=true;g.config.unifiedFairway=true;g.config.hcpFairwayBonus=true;g.config.par3Fairway=true;g.event=event?clone(event):null;g.maximum=Math.max(...g.members.map(m=>playerMaximum(g,m.uid)));g.state='active';g.startedAt=now;
 for(const m of g.members)g.players[m.uid]={holes:Array.from({length:9},freshHole)};
}
const finalStatus=s=>['approved','rejected','corrected'].includes(s);
const own=(g,uid,number=g.hole)=>{requireThat(g.state==='active'&&g.players[uid]&&!withdrawn(g,uid)&&int(number,1,g.hole),'Ingen aktiv runda eller ogiltigt hål.');return g.players[uid].holes[number-1]};
const owns=(g,uid,target)=>activeMembers(g).some(m=>m.uid===target&&controller(m)===uid);
const playerTarget=(g,uid,data)=>{const target=data.playerId||uid;requireThat(owns(g,uid,target),'Du får inte registrera för den spelaren.','permission-denied');return target};
const markerTarget=(g,uid,data={})=>{const candidates=activeMembers(g).filter(m=>markerAccount(g,m.uid)===uid&&controller(m)!==uid);const target=data.markerTarget||(candidates.length===1?candidates[0].uid:null);requireThat(candidates.some(m=>m.uid===target),'Välj en spelare som du är oberoende markör åt.','permission-denied');return target};
const reviewTarget=(g,uid,data)=>{const target=data.target||uid;if(owns(g,uid,target))return target;return markerTarget(g,uid,{markerTarget:target})};
// New rounds: GPS entries are the player's declared stroke sequence. The
// independently assigned marker attests to the entire sequence after the hole.
function reviewEvents(g,h){
 return g.postHoleReview?h.checks.slice(1).map(c=>({id:c.id,seq:c.seq,at:c.at,kind:'stroke',voided:false})):h.strokes.filter(x=>!x.voided).sort((a,b)=>a.at-b.at||a.seq-b.seq);
}
function hasReviewEvidence(g,h){return g.postHoleReview?!!h.startedAt:h.strokes.some(x=>x.kind==='stroke'&&!x.voided)}
function result(g,h){
 if(g.postHoleReview&&h.playerLocked){
  h.markerLocked=true; // No separate marker-lock request in this protocol.
  const hole=g.config.courses[COURSE].holes[g.hole-1];
  let best=null;
  h.checks.slice(1).forEach((check,i)=>{
   check.stroke=i+1;Object.assign(check,checkScore(g.config,hole,check,i+1,true,holeHcp(g,h)));
   const points=check.points-(check.fairwayPoints||0);
   if(!best||points>best.points)best={points,stroke:i+1,zone:check.zone,checkId:check.id};
  });
  h.summary={strokes:h.checks.length-1,checkins:h.checks.length,best,skipped:0,ambiguous:false,postHoleReview:true,gpsBonusEligible:!!g.flowV2&&!g.manualPositions&&h.checks.length>1,...scoreTotals(h.checks,g.config)};
  h.status=h.flags.length?'dispute':'verify';return;
 }
 if(!h.playerLocked||!h.markerLocked){h.status=h.playerLocked?'wait-marker':h.markerLocked?'wait-player':'active';return}
 const actual=h.strokes.filter(x=>!x.voided).sort((a,b)=>a.at-b.at||a.seq-b.seq);
 let unmatched=0,ambiguous=false,best=null,previous=0;
 const hole=g.config.courses[COURSE].holes[g.hole-1];
 for(const check of h.checks.slice(1)){
  check.stroke=null;check.multiplier=null;check.points=null;check.bonus=null;delete check.fairwayPoints;delete check.hcpBonus;
  // Match positions to the count of independent events recorded before the check.
  // Never infer an earlier shot from the number of check-ins. A late/unmatched
  // marker event or equal timestamp is an explicit dispute.
  const prior=actual.filter(x=>x.at<check.at).length;
  if(actual.some(x=>x.at===check.at)||prior===0||prior<=previous){ambiguous=true;continue}
  if(prior>previous+1)unmatched+=prior-previous-1;
  previous=prior;
  check.stroke=prior;Object.assign(check,checkScore(g.config,hole,check,prior,actual[prior-1].kind==='stroke',holeHcp(g,h)));
  const approachPoints=check.points-(check.fairwayPoints||0);
  if(!best||approachPoints>best.points)best={points:approachPoints,stroke:prior,zone:check.zone,checkId:check.id};
 }
 if(previous<actual.length)unmatched+=actual.length-previous;
 h.summary={strokes:actual.length,checkins:h.checks.length,best,skipped:unmatched,ambiguous,...scoreTotals(h.checks,g.config)};
 // Gaps are safe if order is unambiguous: still require marker confirmation.
 // Uncertain associations and suspect GPS/timing always require a dispute.
 h.status=ambiguous||h.flags.length||actual.length===0||previous!==actual.length?'dispute':'verify';
}
// A review is built exclusively from the independently matched events, not
// from client-provided stroke numbers or points. Missing positions are visible
// and may only be completed by an authorized marker as an explicitly manual event.
function scoreTree(g,h,withChoices=false,number=g.hole,raw=false){
 if(!raw&&h.manualAdjustment?.reviewRows)return clone(h.manualAdjustment.reviewRows);
 const hole=g.config.courses[COURSE].holes[number-1],zones=hole.zones.filter(z=>z.active);
 const actual=reviewEvents(g,h);
 const byStroke=new Map(h.checks.slice(1).filter(c=>Number.isInteger(c.stroke)&&c.stroke>0&&c.stroke<=actual.length).map(c=>[c.stroke,c]));
 const changes=new Map((raw?[]:h.manualAdjustment?.items||[]).map(c=>[c.checkId,c]));
 const rows=actual.map((event,i)=>{
  const stroke=i+1,c=byStroke.get(stroke);
  if(!c)return {stroke,kind:event.kind,checkId:null,zone:null,points:null};
  const adjustment=changes.get(c.id),zoneId=c.zoneId??null;
  const row={stroke,kind:event.kind,checkId:c.id,zoneId,base:c.base||0,zone:c.zone||'Utanför zon',points:c.points??checkScore(g.config,hole,c,stroke,event.kind==='stroke',holeHcp(g,h)).points,bonus:c.bonus??checkScore(g.config,hole,c,stroke,event.kind==='stroke',holeHcp(g,h)).bonus,fairwayPoints:c.fairwayPoints||0,hcpBonus:c.hcpBonus||0,adjustment:adjustment||null};
  if(withChoices){
   const available=zones.map(z=>({zoneId:z.id,zone:z.name,...zoneScore(g.config,hole,z,stroke,event.kind==='stroke',holeHcp(g,h)),distance:g.manualPositions?null:Math.round(zoneContains(z,c)?0:zoneEdgeDistance(z,c))})).sort((a,b)=>a.distance-b.distance||b.points-a.points||a.zoneId.localeCompare(b.zoneId));
   row.choices=[...available,{zoneId:null,zone:'Utanför zon',points:0,bonus:0,fairwayPoints:0,distance:null}];
  }
  return row;
 });
 for(const c of h.checks.slice(1))if(!Number.isInteger(c.stroke)||c.stroke<=0||byStroke.get(c.stroke)!==c)rows.push({stroke:null,kind:'unmatched',checkId:c.id,zone:c.zone||'Utanför zon',points:null});
 return rows;
}
const canReviewScore=(g,h)=>g.mode==='competition'&&h.playerLocked&&h.markerLocked&&['verify','dispute'].includes(h.status)&&!!h.summary&&!h.summary.ambiguous&&hasReviewEvidence(g,h)&&(!h.handover||h.handover.confirmed);
// Review additions are separate evidence, never synthetic GPS or changes to
// the independent log. The server validates the anchors and recalculates every stroke.
function manualReview(g,h,tree,data,number=g.hole){
 const hole=g.config.courses[COURSE].holes[number-1],raw=tree.filter(r=>Number.isInteger(r.stroke)),zones=new Map(hole.zones.filter(z=>z.active).map(z=>[z.id,z]));
 const additions=data.insertions??[],fills=data.fills??[],changes=data.changes??[];
 requireThat(Array.isArray(additions)&&Array.isArray(fills)&&Array.isArray(changes)&&additions.length+fills.length+changes.length<=24&&raw.length+additions.length<=40,'För många manuella korrigeringar.','invalid-argument');
 const validZone=z=>z===null||typeof z==='string'&&zones.has(z);
 const fillMap=new Map(),changeMap=new Map(),after=new Map();
 for(const x of fills){
  requireThat(x&&Number.isInteger(x.stroke)&&raw.some(r=>r.stroke===x.stroke&&!r.checkId&&r.kind==='stroke')&&!fillMap.has(x.stroke)&&validZone(x.zoneId),'Välj ett saknat slag och en aktiv zon.','invalid-argument');
  fillMap.set(x.stroke,x.zoneId);
 }
 for(const x of additions){
  requireThat(x&&Number.isInteger(x.afterStroke)&&x.afterStroke>=0&&x.afterStroke<=raw.length&&validZone(x.zoneId),'Välj en giltig plats och zon för det nya slaget.','invalid-argument');
  const list=after.get(x.afterStroke)||[];list.push(x.zoneId);after.set(x.afterStroke,list);
 }
 for(const x of changes){
  const row=x&&raw.find(r=>r.checkId&&r.checkId===x.checkId);
  requireThat(row&&!changeMap.has(x.checkId)&&validZone(x.zoneId)&&x.zoneId!==row.zoneId,'Välj en annan aktiv poängzon för detta slag.','invalid-argument');
  changeMap.set(x.checkId,x.zoneId);
 }
 const rows=[],items=[];
 function append(row,zoneId,source){
  const stroke=rows.length+1,zone=zones.get(zoneId),hasPosition=source!=='missing';
  const score=hasPosition?zoneScore(g.config,hole,zone,stroke,row.kind==='stroke',holeHcp(g,h)):{points:null,bonus:0,fairwayPoints:0};
  const corrected={stroke,originalStroke:row.stroke??null,kind:row.kind,checkId:row.checkId??null,zoneId:zoneId??null,zone:hasPosition?zone?.name||'Utanför zon':null,points:score.points,bonus:score.bonus||0,fairwayPoints:score.fairwayPoints||0,hcpBonus:score.hcpBonus||0,source};
  rows.push(corrected);
  if(source==='manual-added'||source==='manual-filled'||source==='manual-zone'||hasPosition&&row.points!==score.points){
   items.push({checkId:row.checkId??null,stroke,originalStroke:row.stroke??null,originalZone:row.zone||(g.manualPositions?'Ingen bollposition':'Ingen GPS-position'),originalPoints:row.points??0,zoneId:corrected.zoneId,zone:corrected.zone,points:score.points??0,bonus:corrected.bonus,fairwayPoints:corrected.fairwayPoints,hcpBonus:corrected.hcpBonus,source});
  }
 }
 const add=anchor=>{for(const zoneId of after.get(anchor)||[])append({kind:'stroke'},zoneId,'manual-added')};
 add(0);
 for(const row of raw){
  if(row.checkId){const edited=changeMap.has(row.checkId);append(row,edited?changeMap.get(row.checkId):row.zoneId,edited?'manual-zone':g.manualPositions?'player':'gps')}
  else if(fillMap.has(row.stroke))append(row,fillMap.get(row.stroke),'manual-filled');
  else append(row,null,'missing');
  add(row.stroke);
 }
 if(g.flowV2)requireThat(!rows.slice(0,-1).some(r=>zones.get(r.zoneId)?.terminal),'Green kan bara vara sista slaget. Korrigera slagföljden först.');
 return {rows,items,score:scoreTotals(rows,g.config).total};
}
// An approved result stays official while the marker edits a draft. The
// previous verifier can replace it atomically, never reopen the current hole.
const REVIEW_GRACE=15*60*1000;
function canRevise(g,uid,target,h,now){
 return g.mode==='competition'&&(g.state==='active'||g.state==='complete'&&Number.isFinite(g.completedAt)&&now<=g.completedAt+REVIEW_GRACE)&&
  !withdrawn(g,uid)&&!withdrawn(g,target)&&g.members.some(m=>m.uid===uid)&&g.members.some(m=>m.uid===target&&controller(m)!==uid)&&
  !!h&&['approved','corrected'].includes(h.status)&&h.verifiedBy===uid&&h.playerLocked&&h.markerLocked&&!!h.summary&&!h.summary.ambiguous&&
  hasReviewEvidence(g,h)&&(!h.handover||h.handover.confirmed);
}
function getReviewPlan(h){
 const a=h.manualAdjustment;
 if(!a)return {changes:[],insertions:[],fills:[]};
 if(a.plan)return clone(a.plan);
 return {changes:(a.items||[]).filter(x=>x.checkId&&(!x.source||x.source==='manual-zone')).map(({checkId,zoneId})=>({checkId,zoneId})),insertions:clone(a.insertions||[]),fills:clone(a.fills||[])};
}
function revisable(g,uid,now){
 if(!g.config)return [];
 return g.members.flatMap(m=>(g.players[m.uid]?.holes||[]).flatMap((h,i)=>canRevise(g,uid,m.uid,h,now)?[{uid:m.uid,alias:m.alias,hole:i+1,score:h.score,verifiedAt:h.verifiedAt}]:[]));
}
export function reviewApproved(g,uid,target,number,now){
 requireThat(int(number,1,9)&&number<=g.hole,'Ogiltigt hål.','invalid-argument');
 const h=g.players[target]?.holes[number-1];
 requireThat(canRevise(g,uid,target,h,now),'Endast den verifierande markören kan redigera detta godkända hål under korrigeringstiden.','permission-denied');
 const hole=g.config.courses[COURSE].holes[number-1],m=g.members.find(m=>m.uid===target);
 return {uid:target,alias:m.alias,gpsBonus:h.gpsBonus||0,tee:teeKey(m.tee),revision:true,reviewHole:number,reviewPar:holePar(hole),expectedVerifiedAt:h.verifiedAt,previousScore:h.score,status:'verify',canAdjust:true,canApprove:true,summary:clone(h.summary),scoreTree:scoreTree(g,h,true,number,true),reviewPlan:getReviewPlan(h),reviewRules:{multipliers:g.config.multipliers,fairwayBonusHcp:fairwayBonusHcp(g.config,m.hcp),zones:hole.zones.filter(z=>z.active).map(z=>({zoneId:z.id,zone:z.name,base:z.points,zoneType:z.type}))},flags:h.flags||[]};
}
function gpsBonus(g,h,plan={}){
 return !g.manualPositions&&g.flowV2&&g.mode!=='training'&&h.summary?.gpsBonusEligible&&!(plan.insertions?.length||plan.fills?.length)?50:0;
}
function maybeFinish(g,now){
 if(g.flowV2){
  const remaining=activeMembers(g);
  if(!remaining.length)return;
  while(g.hole<9&&remaining.every(m=>g.players[m.uid].holes[g.hole-1].playerLocked))g.hole++;
  if(g.hole===9&&remaining.every(m=>g.players[m.uid].holes.every(h=>finalStatus(h.status)))){g.state='complete';g.completedAt=now}
  return;
 }
 const remaining=activeMembers(g);if(!remaining.length||!remaining.every(m=>finalStatus(g.players[m.uid].holes[g.hole-1].status)))return;
 if(g.hole<9){g.hole++;return}
 g.state='complete';g.completedAt=now;
}
// A converted round never produces official rankings. Keep the remaining
// players' approved holes, and finish the open hole using training scoring.
function convertToTraining(g,now){
 g.convertedFromCompetition={eventId:g.eventId,at:now};
 g.mode='training';g.markers={};g.markerByTarget={};g.pendingMarkers={};
 for(const m of activeMembers(g)){
  const numbers=g.flowV2?Array.from({length:g.hole},(_,i)=>i+1):[g.hole];
  for(const n of numbers){const h=g.players[m.uid].holes[n-1];
  if(finalStatus(h.status))continue;
  h.checks.forEach((c,i)=>{c.stroke=i;Object.assign(c,checkScore(g.config,g.config.courses[COURSE].holes[n-1],c,i,true,m.hcp))});
  delete h.handover;delete h.summary;h.proposals=[];h.markerLocked=false;
  if(h.playerLocked){h.status='approved';h.score=scoreTotals(h.checks,g.config).total}
  else h.status=h.startedAt?'active':'not-started';
 }
 }
}
// Only the withdrawing controller's own players are struck. Other players'
// marker records (including those made by the departing account) are retained.
export function withdrawRound(g,uid,now){
 requireThat(g.members.some(m=>m.uid===uid),'Du tillhör inte gruppen.','permission-denied');
 if(g.state!=='active'||withdrawn(g,uid))return false;
 const leaving=activeMembers(g).filter(m=>m.uid===uid||controller(m)===uid);
 requireThat(leaving.length>0,'Du tillhör inte gruppen.','permission-denied');
 g.withdrawals??={};
 for(const m of leaving)g.withdrawals[m.uid]={by:uid,at:now,hole:g.hole};
 const remaining=activeMembers(g),accounts=[...new Set(remaining.map(controller))];
 if(!remaining.length||(g.mode==='championship'&&accounts.length<2)){
  g.state='abandoned';g.abandonedAt=now;g.abandonedReason=remaining.length?'insufficient-markers':'all-withdrawn';
 }else if(g.mode==='competition'&&accounts.length<2){
  convertToTraining(g,now);
 }else if(g.mode!=='training'){
  const assignments={},load=Object.fromEntries(accounts.map(a=>[a,0]));
  const pending=g.pendingMarkers||{},nextPending={};
  for(const m of remaining){
   const previous=pending[m.uid]||markerAccount(g,m.uid);
   if(accounts.includes(previous)&&previous!==controller(m)){assignments[m.uid]=previous;load[previous]++;if(pending[m.uid])nextPending[m.uid]=previous}
  }
  for(const m of remaining){
   if(assignments[m.uid])continue;
   const previous=pending[m.uid]||markerAccount(g,m.uid),next=accounts.filter(a=>a!==controller(m)).sort((a,b)=>load[a]-load[b])[0];
   assignments[m.uid]=next;load[next]++;
   const affected=g.flowV2?g.players[m.uid].holes.slice(0,g.hole):[g.players[m.uid].holes[g.hole-1]];
   for(const h of affected){
   if(g.mode==='championship'){
    nextPending[m.uid]=next;
    if(h.startedAt&&!finalStatus(h.status)){
     h.status='rejected';h.score=0;h.playerLocked=true;h.markerLocked=true;h.flags.push('Markören lämnade gruppen – hålet behöver granskas');
    }
   }else if(h.startedAt&&!finalStatus(h.status)){
    // No implicit approval on handover. New marker must attest to the whole
    // recorded hole, and cannot erase the departing marker's strokes.
    h.handover={from:previous||null,to:next,at:now,confirmed:false};
    for(const proposal of h.proposals)proposal.superseded=true;
   }
   }
   (g.markerChanges??=[]).push({target:m.uid,from:previous||null,to:next,at:now,hole:g.hole,by:uid});
  }
  g.markerByTarget=assignments;g.pendingMarkers=nextPending;
 }
 if(g.owner===uid&&remaining.length)g.owner=controller(remaining[0]);
 if(g.state==='active')maybeFinish(g,now);
 g.updatedAt=now;return true;
}
// Release only attempts tied to this group; callers check ownership in the
// same transaction. Old abandoned competition rounds can also be discarded.
export function exitRound(g,uid,now){
 requireThat(g.members.some(m=>m.uid===uid),'Du tillhör inte gruppen.','permission-denied');
 const discardable=g.mode==='competition'||!!g.convertedFromCompetition;
 const changed=withdrawRound(g,uid,now);
 if(!discardable)return {changed,released:[]};
 const canDiscard=withdrawn(g,uid)||g.state==='abandoned';
 if(!canDiscard)return {changed,released:[]};
 const targets=g.members.filter(m=>(m.uid===uid||controller(m)===uid)&&(withdrawn(g,m.uid)||g.state==='abandoned')&&!g.withdrawals?.[m.uid]?.discardedAt);
 if(!targets.length)return {changed,released:[]};
 g.withdrawals??={};
 const ids=new Set(targets.map(m=>m.uid));
 for(const m of targets){
  g.withdrawals[m.uid]={...g.withdrawals[m.uid],by:g.withdrawals[m.uid]?.by||uid,at:g.withdrawals[m.uid]?.at||now,hole:g.withdrawals[m.uid]?.hole||g.hole,discardedAt:now};
  delete g.players[m.uid];
 }
 g.audit=(g.audit||[]).filter(a=>!ids.has(a.target));
 g.updatedAt=now;
 const released=targets.filter(m=>!m.guest).map(m=>m.uid);
 if(g.convertedFromCompetition)for(const m of activeMembers(g))if(!m.guest&&!released.includes(m.uid))released.push(m.uid);
 return {changed:true,released};
}
function audit(g,uid,action,now,reason='',details={}){g.audit.push({uid,action,at:now,hole:details.resultHole??g.hole,reason,...details});requireThat(g.audit.length<=400,'För många administrativa ändringar.')}
// Only ordinary, unranked training rounds may edit their own effective strokes.
// A competition converted to training retains its original competition evidence.
const trainingEditable=g=>g.mode==='training'&&!g.convertedFromCompetition&&!g.purgedAt&&['active','complete'].includes(g.state)&&!!g.config;
const trainingRevision=h=>h.trainingRevision??0;
function touchTraining(g,h){if(trainingEditable(g))h.trainingRevision=trainingRevision(h)+1}
function trainingRows(h){return h.checks.slice(1).map(c=>({checkId:c.id,zoneId:c.zoneId??null,zone:c.zone??null,manual:!!c.manual}));}
function trainingEdit(g,uid,op,data,now,requestId){
 requireThat(trainingEditable(g),'Redigering är endast tillgänglig i vanlig träning.','permission-denied');
 const player=playerTarget(g,uid,data),number=data.reviewHole;
 requireThat(int(number,1,g.hole),'Ogiltigt hål.','invalid-argument');
 const h=g.players[player]?.holes[number-1],hole=g.config.courses[COURSE].holes[number-1];
 requireThat(h?.startedAt&&(!h.playerLocked||h.status==='approved'),'Hålet kan inte redigeras.');
 requireThat(data.expectedRevision===trainingRevision(h),'Hålet har ändrats. Uppdatera och öppna redigeringen igen.','aborted');
 const old=h.checks.slice(1),choices=new Map(hole.zones.filter(z=>z.active).map(z=>[z.id,z]));
 let rows;
 if(op==='undoTraining'){
  requireThat(g.state==='active'&&number===g.hole&&!h.playerLocked&&old.length>0&&data.checkId===old.at(-1).id,'Den senaste registreringen har ändrats.');
  rows=old.slice(0,-1).map(c=>({checkId:c.id,zoneId:c.zoneId??null}));
 }else rows=data.rows;
 requireThat(Array.isArray(rows)&&rows.length<=24,'Maximalt 24 slag per hål.','invalid-argument');
 const byId=new Map(old.map(c=>[c.id,c])),seen=new Set();
 const next=rows.map((r,i)=>{
  requireThat(r&&typeof r==='object'&&(r.zoneId===null||typeof r.zoneId==='string'&&choices.has(r.zoneId))&&(r.checkId===null||typeof r.checkId==='string'&&byId.has(r.checkId)&&!seen.has(r.checkId)),'Välj en registrerad bollposition eller en aktiv zon.','invalid-argument');
  if(r.checkId!==null)seen.add(r.checkId);
  const previous=byId.get(r.checkId),zone=choices.get(r.zoneId),stroke=i+1;
  // Retain genuine, unchanged GPS evidence. A manual entry never gains a fake coordinate.
  const c=previous&&(previous.zoneId??null)===r.zoneId?{...previous}:{id:previous?.id??requestId+':'+stroke,manual:true,at:now,zone:zone?.name??null,zoneId:r.zoneId,base:zone?.points??0};
  return {...c,seq:stroke+1,stroke,...zoneScore(g.config,hole,zone,stroke,true,memberHcp(g,player))};
 });
 if(g.manualPositions)requireThat(!next.slice(0,-1).some(c=>choices.get(c.zoneId)?.terminal),'Green kan bara vara sista slaget.');
 h.checks=[h.checks[0],...next];touchTraining(g,h);h.trainingEdited=true;
 delete h.pendingGreen;
 if(!h.playerLocked&&next.at(-1)?.zoneId&&choices.get(next.at(-1).zoneId)?.terminal&&g.flowV2){if(g.manualPositions){finishDeclaredHole(g,h,now);}else h.pendingGreen={checkId:next.at(-1).id,uncertain:false};}
 if(h.playerLocked){h.score=scoreTotals(h.checks,g.config).total;h.gpsBonus=0;}
}
function startDeclaredHole(g,h,now,requestId){
 h.startedAt=now;h.status='active';
 h.checks.push({id:requestId+':start',seq:1,stroke:0,zone:null,zoneId:null,base:0,multiplier:0,points:0,at:now,kind:'start'});
 touchTraining(g,h);
}
function finishDeclaredHole(g,h,now){
 h.playerLocked=true;delete h.pendingGreen;touchTraining(g,h);
 if(g.mode==='training'){h.status='approved';h.score=scoreTotals(h.checks,g.config).total;}else result(g,h);
 maybeFinish(g,now);
}
export function apply(g,uid,action,data,now,requestId,admin=false){
 requireThat(g.members.some(m=>m.uid===uid)||admin,'Du tillhör inte gruppen.','permission-denied');
 if(!admin)requireThat(!withdrawn(g,uid),'Du har avslutat spelet.','permission-denied');
 if(action==='saveGolfScore'){
  requireThat(['active','complete'].includes(g.state)&&int(data.scoreHole,1,9)&&Array.isArray(data.scores)&&data.scores.length>=1&&data.scores.length<=4,'Ogiltigt scorekort.','invalid-argument');
  const seen=new Set(),rows=data.scores.map(r=>{
   const m=g.members.find(m=>m.uid===r?.playerId),h=g.players[r?.playerId]?.holes[data.scoreHole-1];
   requireThat(m&&controller(m)===uid&&!withdrawn(g,m.uid)&&!seen.has(m.uid),'Du kan bara registrera för dina egna spelare.','permission-denied');
   requireThat(h?.playerLocked,'Avsluta ZoneGolf-hålet först.');
   requireThat(r.golfScore===null||r.golfScore==='X'||int(r.golfScore,1,33),'Ange 1–33 slag eller upptagen boll.','invalid-argument');
   const gender=m.golfGender??r.golfGender;
   requireThat(r.golfScore===null||['m','w'].includes(gender),'Välj slopetabell.','invalid-argument');
   seen.add(m.uid);return {m,h,gender,score:r.golfScore};
  });
  for(const {m,h,gender,score} of rows){h.golfScore=score;if(['m','w'].includes(gender))m.golfGender=gender;}
  return;
 }
 if(['undoTraining','editTraining'].includes(action)){trainingEdit(g,uid,action,data,now,requestId);return;}
 const number=g.flowV2&&['approve','adjustScore','confirmHandover','dispute','propose'].includes(action)?(data.reviewHole??g.hole):g.hole;
 requireThat(int(number,1,g.hole),'Ogiltigt granskningshål.');
 const config=g.config,hole=config?.courses[COURSE].holes[number-1];
 const mark=g.mode!=='training';
 if(g.postHoleReview&&['stroke','penalty','voidStroke','lockMarker'].includes(action))requireThat(false,'Markören granskar hela hålet efter spelarens avslut.');
 if(g.manualPositions&&['tee','check','remeasureGreen'].includes(action))requireThat(false,'Uppdatera appen. Bollpositioner registreras nu manuellt.');
 if(action==='checkInRound'){
  requireThat(g.manualPositions&&g.state==='active'&&g.hole===1,'Incheckning sker en gång vid tee 1.');
  const owned=activeMembers(g).filter(m=>controller(m)===uid);
  requireThat(owned.length>0,'Du registrerar inte för någon spelare i gruppen.','permission-denied');
  requireThat(!Object.hasOwn(g.teeCheckins||{},uid),'Du är redan incheckad.');
  const p=position(data.position,config,now);
  requireThat(owned.some(m=>{const t=teeFor(hole,m.tee);return t&&distance(p,t)<=t.radius;}),'Du är utanför teeområdet på hål 1.');
  g.teeCheckins??={};g.teeCheckins[uid]=true;
  for(const m of owned)startDeclaredHole(g,own(g,m.uid),now,requestId);
 }else if(action==='registerPosition'){
  requireThat(g.manualPositions&&Object.hasOwn(g.teeCheckins||{},uid),'Checka in vid tee 1 först.');
  const player=playerTarget(g,uid,data),h=own(g,player);
  requireThat(!h.playerLocked,'Hålet är redan klart.');
  const stroke=h.startedAt?h.checks.length:1;
  requireThat(data.expectedStroke===stroke,'Slagnumret har ändrats. Uppdatera sidan.','aborted');
  requireThat(stroke<=24,'Maximalt 24 slag per hål.');
  const zone=hole.zones.find(z=>z.active&&z.id===data.zoneId);
  requireThat(data.zoneId===null||!!zone,'Välj en aktiv zon.','invalid-argument');
  if(!h.startedAt)startDeclaredHole(g,h,now,requestId);
  h.checks.push({id:requestId,seq:stroke+1,stroke,zone:zone?.name??null,zoneId:zone?.id??null,base:zone?.points??0,at:now,declared:true,...zoneScore(config,hole,zone,stroke,true,memberHcp(g,player))});
  touchTraining(g,h);
  if(zone?.terminal)finishDeclaredHole(g,h,now);
 }else if(action==='adminApproveMarker'){
  requireThat(admin&&g.mode==='championship'&&g.state==='active','Endast tävlingsledningen.','permission-denied');
  const target=data.target,next=g.pendingMarkers?.[target];
  requireThat(next&&activeMembers(g).some(m=>m.uid===target&&controller(m)!==next)&&activeMembers(g).some(m=>controller(m)===next),'Inget giltigt markörbyte väntar.');
  requireThat(str(data.reason,200),'Ange en motivering.');
  delete g.pendingMarkers[target];audit(g,uid,action,now,data.reason,{target,marker:next});
 }else if(action==='tee'){
  const player=playerTarget(g,uid,data),h=own(g,player);requireThat(h.status==='not-started','Hålet är redan startat.');
  const p=position(data.position,config,now),tee=g.members.find(m=>m.uid===player)?.tee??'senior',start=teeFor(hole,tee);requireThat(start&&distance(p,start)<=start.radius,'Du är utanför '+TEE_NAMES[tee]+'området.');
  h.startedAt=now;h.status='active';h.checks.push({...p,id:requestId,seq:1,stroke:0,zone:null,base:0,multiplier:0,points:0});touchTraining(g,h);
 }else if(action==='check'||action==='remeasureGreen'){
  const player=playerTarget(g,uid,data),h=own(g,player);requireThat(h.startedAt&&!h.playerLocked,'Incheckningen är låst eller hålet är inte startat.');
  const retry=action==='remeasureGreen';
  requireThat(retry?g.flowV2&&h.pendingGreen&&!h.playerLocked:!h.pendingGreen,'Bekräfta greenträffen eller mät samma bollposition igen.');
  requireThat(!retry||((h.gpsRevisions||[]).length<12),'För många ommätningar. Kontakta tävlingsledningen.');
  requireThat(retry||h.checks.length<25,'Maximalt 24 slag per hål. Kontakta tävlingsledningen.');
  const p=position(data.position,config,now),last=h.checks.at(-1),lastGps=last.manual?h.checks.filter(c=>Number.isFinite(c.capturedAt)&&coord(c)).sort((a,b)=>b.capturedAt-a.capturedAt)[0]:last;
  requireThat(lastGps&&p.capturedAt>lastGps.capturedAt&&now>lastGps.at+750,'Vänta på en ny GPS-position.');
  if(now-lastGps.at<config.minInterval)h.flags.push('Kort tidsintervall');
  if(!last.manual&&distance(last,p)>config.maxShot)h.flags.push('Långt slag');
  const z=lookupZone(hole,p);
  // A low accuracy circle can cross a zone boundary; never auto-approve this.
  if(z&&zoneEdgeDistance(z,p)<p.accuracy)h.flags.push('GPS nära zonkant');
  if(retry){(h.gpsRevisions??=[]).push(h.checks.pop());delete h.pendingGreen;}
  const stroke=h.checks.length;
  h.checks.push({...p,id:requestId,seq:stroke+1,stroke:mark?null:stroke,zone:z?.name||null,zoneId:z?.id||null,base:z?.points||0,...(mark?{multiplier:null,points:null,bonus:null}:zoneScore(config,hole,z,stroke,true,memberHcp(g,player)))});
  if(z?.terminal){if(g.flowV2)h.pendingGreen={checkId:requestId,uncertain:zoneEdgeDistance(z,p)<p.accuracy};else{h.playerLocked=true;if(mark)result(g,h)}}
  touchTraining(g,h);
  if(!mark&&h.playerLocked){h.status='approved';h.score=scoreTotals(h.checks,g.config).total;maybeFinish(g,now)}
 }else if(action==='stroke'||action==='penalty'){
  const target=markerTarget(g,uid,data),h=own(g,target,number);
  requireThat(h.startedAt&&!h.markerLocked,'Markörens registrering är inte öppen.');
  requireThat(h.strokes.length<40,'För många slaghändelser.');
  requireThat(!h.strokes.length||now-h.strokes.at(-1).at>=750,'Registreringen kom för snabbt.');
  h.strokes.push({id:requestId,seq:h.strokes.length+1,at:now,marker:uid,kind:action,voided:false});
 }else if(action==='voidStroke'){
  const target=markerTarget(g,uid,data),h=own(g,target,number);
  requireThat(!h.markerLocked&&str(data.reason,200),'Ange en motivering före låsning.');
  const stroke=h.strokes.find(x=>x.id===data.strokeId);requireThat(stroke&&!stroke.voided,'Slaget finns inte.');
  requireThat(!h.handover||stroke.at>h.handover.at,'Tidigare markörs slag får inte ändras efter ett markörbyte.');
  stroke.voided=true;stroke.correction={id:requestId,at:now,by:uid,reason:data.reason};
  audit(g,uid,action,now,data.reason,{target,strokeId:stroke.id});
 }else if(action==='lockPlayer'){
  const player=playerTarget(g,uid,data),h=own(g,player);requireThat(h.startedAt&&!h.playerLocked,'Hålet är redan låst.');
  if(g.manualPositions)requireThat(Object.hasOwn(g.teeCheckins||{},uid)&&h.checks.length>1,'Registrera minst ett slag först.');
  if(g.flowV2&&h.pendingGreen)requireThat(data.confirmGreen===true,'Bekräfta att bollen ligger på green.');
  delete h.pendingGreen;h.playerLocked=true;touchTraining(g,h);
  if(mark){result(g,h);if(g.flowV2)maybeFinish(g,now)}else{h.status='approved';h.score=scoreTotals(h.checks,g.config).total;maybeFinish(g,now)}
 }else if(action==='lockMarker'){
  const target=markerTarget(g,uid,data),h=own(g,target,number);
  requireThat(h.startedAt&&!h.markerLocked,'Markörens registrering är redan låst.');
  h.markerLocked=true;result(g,h);
 }else if(action==='confirmHandover'){
  const target=markerTarget(g,uid,data),h=own(g,target,number);
  requireThat(h.handover?.to===uid&&!finalStatus(h.status)&&h.playerLocked&&h.markerLocked&&data.confirmHistory===true,'Bekräfta hela hålets tidigare registreringar efter att båda låst.');
  h.handover.confirmed=true;h.handover.confirmedAt=now;audit(g,uid,action,now,'',{target,resultHole:number});
 }else if(action==='approve'){
  const target=markerTarget(g,uid,data),h=own(g,target,number);requireThat(h.status==='verify'||canReviewScore(g,h),'Resultatet måste utredas först.');
  requireThat(!h.handover||h.handover.confirmed,'Den nya markören måste först bekräfta hela hålet.');
  requireThat(data.confirmPosition===true,'Bekräfta bollens poänggivande position.');
  h.gpsBonus=gpsBonus(g,h);h.score=(h.summary.total??h.summary.best?.points??0)+h.gpsBonus;h.status='approved';h.verifiedBy=uid;h.verifiedAt=now;audit(g,uid,action,now,'',{target,resultHole:number,score:h.score,gpsBonus:h.gpsBonus});maybeFinish(g,now);
 }else if(action==='reviseScore'){
  const target=data.markerTarget,number=data.reviewHole,view=reviewApproved(g,uid,target,number,now),h=g.players[target].holes[number-1];
  requireThat(data.expectedVerifiedAt===h.verifiedAt,'Hålet har ändrats. Öppna redigeringen på nytt.','aborted');
  requireThat(data.confirmPosition===true&&data.score===undefined&&Array.isArray(data.changes)&&Array.isArray(data.insertions)&&Array.isArray(data.fills),'Bekräfta zonerna för det korrigerade hålet.','invalid-argument');
  const review=manualReview(g,h,view.scoreTree,data,number),plan={changes:data.changes.map(({checkId,zoneId})=>({checkId,zoneId})),insertions:data.insertions.map(({afterStroke,zoneId})=>({afterStroke,zoneId})),fills:data.fills.map(({stroke,zoneId})=>({stroke,zoneId}))};
  const previousScore=h.score,oldPlan=getReviewPlan(h),reason=g.flowV2?String(data.reason||'').trim():'Godkänt hål korrigerat av markören';
  if(g.flowV2)requireThat(str(reason,200),'Ange anledning till korrigeringen.');
  h.gpsBonus=gpsBonus(g,h,plan);review.score+=h.gpsBonus;
  requireThat(JSON.stringify(plan)!==JSON.stringify(oldPlan),'Inga ändringar att spara.','failed-precondition');
  h.revisionHistory??=[];requireThat(h.revisionHistory.length<10,'För många korrigeringar. Kontakta tävlingsledningen.');
  h.revisionHistory.push({by:uid,at:now,previousVerifiedAt:h.verifiedAt,previousScore,plan:oldPlan});
  h.manualAdjustment={original:h.summary.total??h.summary.best?.points??0,previousScore,score:review.score,reason,by:uid,at:now,items:review.items,reviewRows:review.rows,plan};
  h.score=review.score;h.status='corrected';h.verifiedBy=uid;h.verifiedAt=Math.max(now,h.verifiedAt+1);
  audit(g,uid,action,now,reason,{target,resultHole:number,previousScore,score:h.score});
 }else if(action==='adjustScore'){
  requireThat(g.mode==='competition','Vid mästerskap beslutar tävlingsledningen om poängändringar.','permission-denied');
  const target=markerTarget(g,uid,data),h=own(g,target,number);
  requireThat(h.playerLocked&&h.markerLocked&&['verify','dispute'].includes(h.status)&&h.summary,'Båda måste låsa innan markören kan ändra poängen.');
  requireThat(!h.handover||h.handover.confirmed,'Den nya markören måste först bekräfta hela hålet.');
  requireThat(hasReviewEvidence(g,h),g.postHoleReview?'Spelaren måste ha checkat in vid tee.':'Minst ett oberoende registrerat slag krävs.');
  requireThat(canReviewScore(g,h),'Slag och bollpositioner måste kunna kopplas ihop innan zonerna ändras.');
  if(g.flowV2)requireThat(str(data.reason,200),'Ange anledning till korrigeringen.');
  const manual=g.flowV2||data.insertions!==undefined||data.fills!==undefined;
  requireThat(data.score===undefined&&Array.isArray(data.changes)&&data.changes.length<=24&&data.confirmPosition===true&&(data.changes.length>0||manual&&(data.insertions?.length>0||data.fills?.length>0)),'Välj poängzoner för registrerade bollpositioner.','invalid-argument');
  const originalScore=h.summary.total??h.summary.best?.points??0;
  if(manual){
   const review=manualReview(g,h,scoreTree(g,h,false,number),data,number),reason=g.flowV2?data.reason.trim():'Manuell komplettering efter hålet';
   h.gpsBonus=gpsBonus(g,h,data);review.score+=h.gpsBonus;
   h.manualAdjustment={original:originalScore,score:review.score,reason,by:uid,at:now,items:review.items,reviewRows:review.rows,insertions:clone(data.insertions??[]),fills:clone(data.fills??[])};
   h.score=review.score;h.status='corrected';h.verifiedBy=uid;h.verifiedAt=now;
   audit(g,uid,action,now,reason,{target,resultHole:number,previousScore:originalScore,score:review.score,gpsBonus:h.gpsBonus});
   maybeFinish(g,now);g.updatedAt=now;return;
  }
  const tree=scoreTree(g,h,true),seen=new Set(),items=[];
  for(const change of data.changes){
   requireThat(change&&typeof change.checkId==='string'&&!seen.has(change.checkId),'Bollpositionen är ogiltig eller förekommer flera gånger.','invalid-argument');
   seen.add(change.checkId);
   const row=tree.find(r=>r.checkId===change.checkId&&r.choices);
   const choice=row?.choices.find(z=>z.zoneId===change.zoneId);
   requireThat(row&&choice&&choice.zoneId!==row.zoneId,'Välj en annan aktiv poängzon för detta slag.','invalid-argument');
   items.push({checkId:row.checkId,stroke:row.stroke,originalZone:row.zone,originalPoints:row.points,zoneId:choice.zoneId,zone:choice.zone,points:choice.points,bonus:choice.bonus||0,fairwayPoints:choice.fairwayPoints||0,hcpBonus:choice.hcpBonus||0});
  }
  const replacements=new Map(items.map(item=>[item.checkId,item]));
  const original=h.summary.total??h.summary.best?.points??0,score=scoreTotals(tree.map(r=>replacements.get(r.checkId)??r),g.config).total;
  const reason='Zonjustering efter hålet';
  h.manualAdjustment={original,score,reason,by:uid,at:now,items};
  h.score=score;h.status='corrected';h.verifiedBy=uid;h.verifiedAt=now;
  audit(g,uid,action,now,reason,{target,previousScore:original,score});
  maybeFinish(g,now);
 }else if(action==='dispute'||action==='propose'){
  const target=reviewTarget(g,uid,data),h=own(g,target,number);
  requireThat(h.playerLocked&&h.markerLocked&&['verify','dispute'].includes(h.status)&&str(data.reason,200),'Båda måste låsa först och ange en motivering.');
  h.status='dispute';
  if(action==='propose'){
   requireThat(g.mode!=='championship','I mästerskap hanteras poängändringar av tävlingsledningen.','permission-denied');
   requireThat(false,'Markören måste välja en poängzon i stället för en fri poäng.','invalid-argument');
  }
  audit(g,uid,action,now,data.reason,{target,resultHole:number});
 }else if(action==='acceptProposal'){
  requireThat(g.mode!=='championship','I mästerskap hanteras poängändringar av tävlingsledningen.','permission-denied');
  requireThat(false,'Markören måste välja en poängzon i stället för en fri poäng.','invalid-argument');
 }else if(action==='adminResolve'){
  requireThat(admin,'Endast tävlingsledning.','permission-denied');
  requireThat(str(data.reason,200)&&g.config&&int(data.hole,1,9)&&g.players[data.target],'Motivering, spelare och hål krävs.');
  const h=g.players[data.target].holes[data.hole-1],prev=h.score;
  requireThat(h.playerLocked&&h.markerLocked&&(data.hole<=g.hole)&&int(data.score,0,maxHole(g.config.courses[COURSE].holes[data.hole-1],g.config,memberHcp(g,data.target))+(g.flowV2&&!g.manualPositions?50:0)),'Hålet måste vara låst och poängen giltig.');
  h.gpsBonus=0;h.status=data.reject===true?'rejected':'corrected';h.score=data.reject===true?0:data.score;h.verifiedBy=uid;h.verifiedAt=now;
  audit(g,uid,action,now,data.reason,{target:data.target,resultHole:data.hole,previousScore:prev,score:h.score});
  if(g.state==='active')maybeFinish(g,now);
 }else throw new ZoneError('invalid-argument','Okänd åtgärd.');
 g.updatedAt=now;
}
export function projection(g,uid,admin=false,configVersion=null){
 if(admin)return clone(g);
 requireThat(g.members.some(m=>m.uid===uid),'Du tillhör inte gruppen.','permission-denied');
 const {code,mode,state,hole,maximum,event,members,owner}=g;
 const viewerWithdrawn=withdrawn(g,uid);const out={signalSeq:g.signalSeq?.[members.findIndex(m=>m.uid===uid)]||0,manualPositions:!!g.manualPositions,teeCheckedIn:!!g.teeCheckins?.[uid],flowV2:!!g.flowV2,postHoleReview:!!g.postHoleReview,code,mode,updatedAt:g.updatedAt,discarded:!!g.withdrawals?.[uid]?.discardedAt,canDiscard:(mode==='competition'||!!g.convertedFromCompetition)&&(viewerWithdrawn||state==='abandoned')&&!g.withdrawals?.[uid]?.discardedAt,convertedFromCompetition:!!g.convertedFromCompetition,pendingMarkerTargets:Object.keys(g.pendingMarkers||{}),state:viewerWithdrawn?'abandoned':state,groupState:state,withdrawn:viewerWithdrawn,abandonedReason:g.abandonedReason||null,hole,maximum,courseId:event?.course||COURSE,event:event?.name||null,members:members.map(m=>({uid:m.uid,alias:m.alias,tee:teeKey(m.tee),hcp:m.hcp??0,guest:!!m.guest,controller:controller(m),withdrawn:withdrawn(g,m.uid),discarded:!!g.withdrawals?.[m.uid]?.discardedAt})),host:owner===uid};
 if(out.state==='active'){
  const changes=new Map();
  for(const c of g.markerChanges||[])if(c.to===uid)changes.set(c.target,c);
  out.newMarkerAssignments=[...changes.values()].filter(c=>markerAccount(g,c.target)===uid&&activeMembers(g).some(m=>m.uid===c.target)).map(c=>({id:c.target+':'+c.at,target:c.target,alias:members.find(m=>m.uid===c.target).alias,hole:c.hole}));
 }
 if(!g.config)return out;
 out.reviewable=revisable(g,uid,Date.now());out.par=holePar(g.config.courses[COURSE].holes[hole-1]);out.parScoring=!!g.config.parScoring;out.fairwayScoring=!!g.config.fairwayScoring;out.unifiedFairway=!!g.config.unifiedFairway;out.hcpFairwayBonus=!!g.config.hcpFairwayBonus;out.par3Fairway=!!g.config.par3Fairway;out.configVersion=g.config.version;if(configVersion!==g.config.version)out.courseConfig=g.config.courses[COURSE];out.maxAccuracy=g.config.maxAccuracy;if(g.manualPositions)out.positionMultipliers=g.config.multipliers;out.trainingEditing=trainingEditable(g)&&!viewerWithdrawn;if(out.trainingEditing)out.trainingMultipliers=g.config.multipliers;
 const publicAudit=t=>g.audit.filter(a=>a.target===t&&['dispute','propose','acceptProposal','adminResolve','adjustScore','reviseScore'].includes(a.action)).map(a=>({action:a.action,reason:a.reason,at:a.at,hole:a.resultHole||a.hole,previousScore:a.previousScore??null,score:a.score??null}));
 const ownView=member=>{const player=member.uid,h=g.players[player].holes[hole-1],locked=h.playerLocked&&h.markerLocked,estimate=(c,i)=>checkScore(g.config,g.config.courses[COURSE].holes[hole-1],c,i,true,member.hcp);return {uid:player,alias:member.alias,hcp:member.hcp??0,golfGender:member.golfGender??null,guest:!!member.guest,tee:teeKey(members.find(m=>m.uid===player)?.tee),preliminary:finalStatus(h.status)?h.score:locked&&h.summary?(h.summary.total??h.summary.best?.points??0):scoreTotals(h.checks.map(estimate),g.config).total,status:h.status,pendingGreen:h.pendingGreen||null,gpsBonus:h.gpsBonus||0,handover:h.handover||null,started:!!h.startedAt,locked:h.playerLocked,checks:h.checks.map((c,i)=>({seq:c.seq,zone:c.zone,base:c.base,...(out.trainingEditing?{manual:!!c.manual}:{}),stroke:locked||g.mode==='training'||g.manualPositions?c.stroke:null,points:locked||g.mode==='training'?c.points:g.flowV2?estimate(c,i).points:null,bonus:locked||g.mode==='training'?c.bonus||0:null,fairwayPoints:locked||g.mode==='training'?c.fairwayPoints||0:g.flowV2?estimate(c,i).fairwayPoints||0:null,hcpBonus:locked||g.mode==='training'?c.hcpBonus||0:g.flowV2?estimate(c,i).hcpBonus||0:null})),summary:locked?(h.summary??null):null,scoreTree:locked&&h.summary?scoreTree(g,h):[],finalScore:finalStatus(h.status)?h.score:null,flags:locked?h.flags:[],proposals:locked?h.proposals.filter(p=>!p.superseded):[],history:locked?publicAudit(player):[],total:g.players[player].holes.reduce((s,x)=>s+(finalStatus(x.status)?x.score||0:0),0),results:g.players[player].holes.map((x,i)=>({hole:i+1,golfScore:x.golfScore??null,golfLocked:!!x.playerLocked,status:x.status,gpsBonus:x.gpsBonus||0,score:finalStatus(x.status)?x.score:null,...(out.trainingEditing&&controller(member)===uid&&x.startedAt&&(!x.playerLocked||x.status==='approved')?{trainingEdit:{revision:trainingRevision(x),rows:trainingRows(x),locked:x.playerLocked,edited:!!x.trainingEdited}}:{}),adjustment:x.manualAdjustment?{original:x.manualAdjustment.original,previousScore:x.manualAdjustment.previousScore??x.manualAdjustment.original,score:x.manualAdjustment.score,reason:x.manualAdjustment.reason,at:x.manualAdjustment.at,items:x.manualAdjustment.items||[]}:null}))}};
 const markView=(member,number=hole)=>{const target=member.uid,marked=g.players[target].holes[number-1],both=marked.markerLocked&&marked.playerLocked;return {reviewHole:number,reviewPar:holePar(g.config.courses[COURSE].holes[number-1]),reviewKey:member.uid+':'+number,gpsBonus:marked.gpsBonus||0,guest:!!member.guest,uid:target,tee:teeKey(members.find(m=>m.uid===target)?.tee),alias:g.members.find(m=>m.uid===target).alias,started:!!marked.startedAt,locked:marked.markerLocked,status:both?marked.status:marked.startedAt?'active':'not-started',handover:marked.handover||null,maxScore:maxHole(g.config.courses[COURSE].holes[number-1],g.config,member.hcp),canAdjust:canReviewScore(g,marked),reviewRules:canReviewScore(g,marked)?{multipliers:g.config.multipliers,fairwayBonusHcp:fairwayBonusHcp(g.config,member.hcp),zones:g.config.courses[COURSE].holes[number-1].zones.filter(z=>z.active).map(z=>({zoneId:z.id,zone:z.name,base:z.points,zoneType:z.type}))}:null,canApprove:marked.status==='verify'&&both&&(!marked.handover||marked.handover.confirmed)||canReviewScore(g,marked),scoreTree:both&&marked.summary?scoreTree(g,marked,canReviewScore(g,marked),number):[],finalScore:finalStatus(marked.status)?marked.score:null,adjustment:both&&marked.manualAdjustment?{original:marked.manualAdjustment.original,previousScore:marked.manualAdjustment.previousScore??marked.manualAdjustment.original,score:marked.manualAdjustment.score,reason:marked.manualAdjustment.reason,at:marked.manualAdjustment.at,items:marked.manualAdjustment.items||[]}:null,strokes:marked.strokes.map(({id,seq,kind,voided,at})=>({id,seq,kind,voided,protected:!!marked.handover&&at<=marked.handover.at})),summary:both?(marked.summary??null):null,bestPosition:both&&marked.summary?.best?(()=>{const p=marked.checks.find(c=>c.id===marked.summary.best.checkId);return p&&Number.isFinite(p.lat)?{lat:p.lat,lon:p.lon,accuracy:p.accuracy}:null})():null,flags:both?marked.flags:[],proposals:both?marked.proposals.filter(p=>!p.superseded):[],history:both?publicAudit(target):[]}};
 out.controlled=members.filter(m=>g.players[m.uid]&&controller(m)===uid&&(out.state!=='active'||!withdrawn(g,m.uid))).map(ownView);
 out.marking=out.state==='active'?activeMembers(g).filter(m=>markerAccount(g,m.uid)===uid&&controller(m)!==uid).flatMap(m=>g.flowV2?[...g.players[m.uid].holes.slice(0,hole-1).flatMap((h,i)=>h.playerLocked&&!finalStatus(h.status)?[markView(m,i+1)]:[]),markView(m,hole)]:[markView(m)]):[];
 out.mine=out.controlled[0]||null;out.marker=out.marking[0]||null;
 if(!out.mine){const member=members.find(m=>m.uid===uid);out.spectator=member&&g.players[member.uid]?ownView(member):null;}
 return out;
}
export function calendarPeriods(now){
 const parts=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Stockholm',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date(now));
 const get=k=>Number(parts.find(p=>p.type===k).value),year=get('year'),month=get('month'),date=get('day');
 const day=Math.floor(Date.UTC(year,month-1,date)/86400000),weekday=(new Date(day*86400000).getUTCDay()+6)%7;
 return {all:'all',week:'w'+(day-weekday),month:'m'+year+'-'+month,season:'y'+year};
}
export function boardPartition(period,className='',event='',uid='',version=''){
 return JSON.stringify(version?[period,className,event,uid,version]:[period,className,event,uid]);
}
export const rulesVersion=g=>g.manualPositions?'manual-zones-v1':g.config?.par3Fairway&&g.config?.hcpFairwayBonus?'hcp-fairway-all-v2':g.config?.hcpFairwayBonus?'hcp-fairway-v1':g.flowV2?'gps-bonus-v1':'legacy';
function boardPartitions(g,uid){
 const dates=Object.values(calendarPeriods(g.completedAt)),keys=[];
 for(const p of dates)for(const c of ['',g.event.className])for(const event of ['',g.eventId])for(const u of ['',uid])keys.push(boardPartition(p,c,event,u,rulesVersion(g)==='legacy'?'':rulesVersion(g)));
 return keys;
}
export function leaderboardRows(g){
 if(g.state!=='complete'||g.mode==='training')return [];
 return g.members.flatMap(m=>{
  if(m.guest||withdrawn(g,m.uid))return [];const hs=g.players[m.uid].holes;if(!hs.every(h=>['approved','corrected'].includes(h.status)))return [];
  const score=hs.reduce((s,h)=>s+h.score,0);return [{uid:m.uid,alias:m.alias,tee:teeKey(m.tee),score,gpsComplete:hs.filter(h=>h.gpsBonus===50).length,rulesVersion:rulesVersion(g),max:playerMaximum(g,m.uid),award:award(score,playerMaximum(g,m.uid)),day:Math.floor(g.completedAt/86400000),mode:g.mode,competition:g.eventId,className:g.event.className,course:COURSE,partitions:boardPartitions(g,m.uid)}];
 });
}
