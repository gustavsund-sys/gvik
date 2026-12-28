// Run the real callable handler against an in-memory counter, then deliver
// each social update to the real client handler. No credentials or live data.
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import * as crypto from 'node:crypto';
import * as core from '../functions/zone-core.js';
import * as invites from '../functions/zone-invites.js';
const source=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8');
const server=source('functions/index.js'),client=source('dist/zone-page.js');
const store=new Map(),queue=[],users=['a','b','c','d'],phones={};
let reads=0,writes=0,signals=0,reloads=0,patches=0,time=100000;
const doc=path=>({path,async get(){reads++;return {exists:store.has(path),data:()=>structuredClone(store.get(path))}}});
const db={doc,collection:name=>({doc:id=>doc(name+'/'+id)}),runTransaction:async f=>{
 const changes=[];
 const set=(ref,v)=>changes.push([ref.path,structuredClone(v)]);
 const res=await f({get:ref=>ref.get(),set,create:set,delete:()=>assert.fail('unexpected delete')});
 for(const [path,v] of changes){writes++;store.set(path,v);if(path.startsWith('tee_social/'))queue.push([path.split('/')[1],v.zoneUpdate])}
 return res;
}};
const context=vm.createContext({...core,...invites,...crypto,Buffer,db,configRef:doc('zonegolf_config/current'),Date:{now:()=>time},socialService:()=>({ops:new Set()})});
vm.runInContext(server.slice(server.indexOf('const groups='),server.indexOf('export const zoneGolf=')),context);
const config=core.clone(core.DEFAULT_CONFIG);config.enabled=true;config.version=1;
config.competitions=[{id:'event',course:core.COURSE,name:'Demo',allowPair:false,active:true,mode:'competition',className:'Öppen',start:1,end:999999999}];
for(const h of config.courses[core.COURSE].holes){
 h.tee={lat:0,lon:0,radius:20};
 h.zones=[{id:'green',name:'Green',lat:150/111195,lon:0,radius:15,points:500,color:'#ae8de4',active:true,terminal:true,type:'green'}];
}
store.set('zonegolf_config/current',config);
let code;
const call=async(uid,op,extra={})=>context.operation({auth:{uid,token:{email_verified:true}},data:{op,code,hole:phones[uid].group?.hole,requestId:crypto.randomUUID(),...extra}});
for(const uid of users){
 const phone=phones[uid]=vm.createContext({group:null,busy:false,refreshing:false,api:{user:()=>({uid})},pushedUpdate:null,lastPushId:null,window:{addEventListener:(_,fn)=>phone.push=fn},refresh:()=>phone.fetch=true,render:()=>patches++});
 vm.runInContext(client.slice(client.indexOf('function drainPush()'),client.indexOf('async function refresh()')),phone);
 store.set('members/'+uid,{name:uid.toUpperCase()});
 await call(uid,'public');await call(uid,'resume');
 await doc('members/'+uid).get();await doc('tee_social/'+uid).get();
 phone.group=await call(uid,code?'join':'create',{mode:'competition',eventId:'event',tee:'senior'});
 code=phone.group.code;
}
for(const uid of users)phones[uid].group=await call(uid,'view');
const act=async(uid,op,extra={})=>{
 time+=3000;
 phones[uid].group=structuredClone(await call(uid,op,extra));
 while(queue.length){
  const [id,update]=queue.shift(),phone=phones[id];
  signals++;reads++; // delivery to one subscribed device
  assert.ok(!JSON.stringify(update).match(/"lat"|"lon"|"checks"|"positions"/));
  phone.push({detail:{uid:id,...update}});
  if(phone.fetch){phone.fetch=false;reloads++;phone.group=await call(id,'view')}
  assert.equal(phone.group.signalSeq,update.seq);
  const projected=core.projection(store.get('zonegolf_groups/'+code),id);
  assert.equal(phone.group.mine.total,projected.mine.total);
  assert.equal(phone.group.hole,projected.hole);
  assert.equal(phone.group.state,projected.state);
 }
};
await act('a','start');
for(const uid of users)await act(uid,'checkInRound',{position:{lat:0,lon:0,accuracy:3,capturedAt:time+3000}});
for(let h=1;h<=9;h++){
 for(const uid of users){
  for(let stroke=1;stroke<=3;stroke++)await act(uid,'registerPosition',{expectedStroke:stroke,zoneId:stroke===3?'green':null});
 }
 for(const uid of users){await act(uid,'saveGolfScore',{scoreHole:h,scores:[{playerId:uid,golfScore:4,golfGender:'m'}]});assert.equal(phones[uid].group.mine.results[h-1].golfScore,4);}
 for(const target of users){
  const marker=core.markerAccount(store.get('zonegolf_groups/'+code),target);
  assert.ok(phones[marker].group.marking.some(m=>m.reviewHole===h&&m.uid===target&&m.canApprove));
  await act(marker,'approve',{markerTarget:target,reviewHole:h,confirmPosition:true});
 }
}
console.log({reads,writes,signals,reloads,patches});
assert.deepEqual({reads,writes,signals,reloads,patches},{reads:333,writes:274,signals:70,reloads:34,patches:35});
assert.ok(users.every(id=>phones[id].group.state==='complete'));
assert.equal([...store.keys()].filter(k=>k.startsWith('zonegolf_leaderboard/')).length,4);
const finalizedBefore={reads,writes,signals:queue.length},boards=JSON.stringify([...store].filter(([k])=>k.startsWith('zonegolf_leaderboard/')));
await act('a','saveGolfScore',{scoreHole:9,scores:[{playerId:'a',golfScore:5,golfGender:'m'}]});
assert.equal(phones.a.group.mine.results[8].golfScore,5);
assert.deepEqual({reads:reads-finalizedBefore.reads,writes:writes-finalizedBefore.writes,signals:queue.length-finalizedBefore.signals},{reads:1,writes:1,signals:0});
assert.equal(JSON.stringify([...store].filter(([k])=>k.startsWith('zonegolf_leaderboard/'))),boards);
// Gaps, duplicates and role mismatches must not silently overwrite results.
const phone=phones.a,seq=phone.group.signalSeq;
const push=(n,slot=1)=>phone.push({detail:{uid:'a',code,id:'test'+n,seq:n,reason:'score-approved',approved:{slot,hole:1,current:9,score:999,bonus:50}}});
phone.group.state='active';push(seq);assert.equal(phone.fetch,false);
push(seq+1);assert.equal(phone.fetch,true);phone.fetch=false;
push(seq+3,0);assert.equal(phone.fetch,true);assert.equal(patches,35);
// A training correction is one transaction on the group. No leaderboard,
// social push or additional configuration reads, including after completion.
const tg=core.newGroup('ABC234','a','A','training',null,time);core.addPlayer(tg,{uid:'guest',alias:'B',guest:true,controller:'a',tee:'senior',hcp:560});core.startGroup(tg,config,null,[],time);let k=0;
for(let n=1;n<=9;n++)for(const uid of ['a','guest']){for(const [op,m] of [['tee',0],['check',150],['lockPlayer',null]]){time+=3000;core.apply(tg,'a',op,{playerId:uid,confirmGreen:true,...(m!==null?{position:{lat:m/111195,lon:0,accuracy:3,capturedAt:time}}:{})},time,'t'+ ++k)}}
assert.equal(tg.state,'complete');store.set('zonegolf_groups/'+tg.code,tg);
const edit=core.projection(tg,'a').mine.results[0].trainingEdit,editData={op:'editTraining',code:tg.code,hole:9,reviewHole:1,playerId:'a',rows:[],expectedRevision:edit.revision,requestId:crypto.randomUUID(),configVersion:1};const before={reads,writes,signals:queue.length};
const result=await context.operation({auth:{uid:'a',token:{email_verified:true}},data:editData});assert.equal(result.mine.results[0].score,0);assert.equal(result.controlled[1].results[0].score,tg.players.guest.holes[0].score);assert.deepEqual({reads:reads-before.reads,writes:writes-before.writes,signals:queue.length-before.signals},{reads:1,writes:1,signals:0});
const after={reads,writes};await context.operation({auth:{uid:'a',token:{email_verified:true}},data:editData});assert.deepEqual({reads:reads-after.reads,writes:writes-after.writes},{reads:1,writes:0});console.log('Completed training edit: 1 read, 1 write; retry: 1 read, 0 writes; no leaderboard/push.');
