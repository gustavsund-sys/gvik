import test from 'node:test';
import assert from 'node:assert/strict';
import {DEFAULT_CONFIG,COURSE,clone,cleanConfig,newGroup,joinGroup,startGroup,apply,withdrawRound,exitRound,hasActiveRound,markerAccount,projection,leaderboardRows,calendarPeriods,boardPartition,lookupZone,zoneContains,zoneEdgeDistance,zoneScore,maxHole,maximum,scoreTotals,normalizeScoringHole,scoringConfig,reviewApproved} from './zone-core.js';
const pos=(m,at)=>({lat:m/111195,lon:0,accuracy:2,capturedAt:at});
function fixture(legacy=false,par=null,postHoleReview=false,flowV2=false,hcps={}){
 const c=clone(DEFAULT_CONFIG);c.enabled=true;
 c.courses[COURSE].holes.forEach(h=>{h.tee={lat:0,lon:0,radius:20};h.zones=[{id:'short',name:'Kort',lat:40/111195,lon:0,radius:12,points:100,color:'#65a857',active:true,terminal:false,type:'target'},{id:'green',name:'Green',lat:150/111195,lon:0,radius:15,points:500,color:'#ae8de4',active:true,terminal:true,type:'green'}]});
 c.competitions=[{id:'event',name:'Event',mode:'competition',className:'Öppen',active:true,allowPair:false,start:1,end:9999999999}];
 if(par)c.courses[COURSE].holes[0].par=par;
 if(par)c.courses[COURSE].holes[0].zones.splice(1,0,{id:'foregreen',name:'Foregreen',lat:120/111195,lon:0,radius:8,points:450,color:'#f29a4a',active:true,terminal:false,type:'foregreen'},{id:'near',name:'Nära green',lat:90/111195,lon:0,radius:8,points:400,color:'#68afdb',active:true,terminal:false,type:'target'});
 const cfg=cleanConfig(c,1);const g=newGroup('TEST','a','A','competition','event',1000,'senior',hcps.a??0);for(const uid of ['b','c','d'])joinGroup(g,uid,uid.toUpperCase(),'senior',hcps[uid]??0);startGroup(g,cfg,cfg.competitions[0],['a','b','c','d'],1000);g.postHoleReview=postHoleReview;g.flowV2=flowV2;if(!flowV2)g.maximum=maximum(g.config);if(!postHoleReview){g.config=scoringConfig(cfg,true,false);g.config.parScoring=true;g.config.fairwayScoring=true;g.maximum=maximum(g.config)}if(legacy){g.config=clone(cfg);g.config.parScoring=true;g.maximum=maximum(g.config)}
 let t=1000,id=0;const step=(uid,op,position,data={})=>{t+=3000;return apply(g,uid,op,{...data,...(position!==undefined?{position:pos(position,t)}:{})},t,String(++id))};
 return {g,cfg,step};
}
test('all 36 holes in fourball: server verifies 3 strokes, caches rules, final leaderboard only',()=>{
 const {g,cfg,step}=fixture();let moves=0;const play=(...a)=>{step(...a);moves++};
 for(let hole=1;hole<=9;hole++){
  for(const uid of ['a','b','c','d']){
   const marker=Object.keys(g.markers).find(m=>g.markers[m]===uid);
   play(uid,'tee',0);
   for(const p of [40,90,150]){play(marker,'stroke');play(uid,'check',p)}
   play(marker,'lockMarker');assert.equal(g.players[uid].holes[hole-1].status,'verify');
   play(marker,'approve',undefined,{confirmPosition:true});
  }
  if(hole<9)assert.equal(leaderboardRows(g).length,0);
 }
 assert.equal(moves,324);assert.equal(g.state,'complete');assert.equal(leaderboardRows(g).length,4);assert.equal(leaderboardRows(g)[0].score,2600);assert.equal(new Set(leaderboardRows(g)[0].partitions).size,32);assert.ok(leaderboardRows(g)[0].partitions.includes(boardPartition(calendarPeriods(g.completedAt).week,'Öppen','event','a')));
 assert.equal(projection(g,'a',false,1).courseConfig,undefined);assert.equal(projection(g,'a').courseConfig.holes.length,9);assert.equal(cfg.version,1);
});
test('skipped GPS check does not increase official score; role data hidden before lock',()=>{
 const {g,step}=fixture();step('a','tee',0);step('d','stroke');step('a','check',40);step('d','stroke');step('d','stroke');step('a','check',150);
 const p=projection(g,'a'),m=projection(g,'d');assert.equal(p.mine.summary,null);assert.equal(m.marker.summary,null);assert.equal(m.marker.bestPosition,null);assert.equal(p.mine.preliminary,375);
 step('d','lockMarker');assert.equal(g.players.a.holes[0].summary.best.points,250);assert.equal(g.players.a.holes[0].summary.skipped,1);
 assert.throws(()=>step('a','approve',undefined,{confirmPosition:true}));step('d','approve',undefined,{confirmPosition:true});assert.equal(g.players.a.holes[0].score,250);
 assert.throws(()=>step('a','tee',0));assert.throws(()=>step('d','stroke'));
});
test('late mark creates dispute, corrections retain audit',()=>{
 const {g,step}=fixture();step('a','tee',0);step('a','check',150);step('d','stroke');step('d','lockMarker');assert.equal(g.players.a.holes[0].status,'dispute');assert.throws(()=>step('d','approve',undefined,{confirmPosition:true}));
 assert.throws(()=>step('a','adminResolve',undefined,{target:'a',score:500,hole:1,reason:'x'}));assert.equal(g.players.a.holes[0].score,null);
});
test('stroke correction is traceable, denied after lock, other player cannot see it',()=>{
 const {g,step}=fixture();step('a','tee',0);step('d','stroke');const id=g.players.a.holes[0].strokes[0].id;step('d','voidStroke',undefined,{strokeId:id,reason:'Feltryck'});assert.equal(g.players.a.holes[0].strokes[0].voided,true);assert.equal(g.audit.length,1);assert.equal(projection(g,'a').mine.history.length,0);step('d','stroke');step('a','check',150);step('d','lockMarker');assert.throws(()=>step('d','voidStroke',undefined,{strokeId:id,reason:'x'}));
});
test('GPS accuracy, stale location, and tee boundaries',()=>{
 const {g,step}=fixture();assert.throws(()=>step('a','tee',100));assert.throws(()=>apply(g,'a','tee',{position:{lat:0,lon:0,accuracy:100,capturedAt:4000}},4000,'x'));assert.throws(()=>apply(g,'a','tee',{position:pos(0,0)},50000,'x'));step('a','tee',0);assert.throws(()=>step('b','stroke'));assert.throws(()=>projection(g,'stranger'));
});
test('published course draft contains nine tees and 27 unified targets, remains disabled',()=>{
 const c=cleanConfig(clone(DEFAULT_CONFIG),0);
 assert.equal(c.enabled,false);
 const holes=c.courses[COURSE].holes;
 assert.equal(holes.length,9);
 assert.equal(holes.reduce((n,h)=>n+h.zones.length,0),27);
 assert.equal(new Set(holes.flatMap(h=>h.zones.map(z=>z.id))).size,27);
 for(const h of holes){assert.ok(h.tee);assert.deepEqual(h.zones.map(z=>z.points),(h.par>=4?[200,450,500]:[100,450,500]));assert.equal(h.zones.filter(z=>z.terminal).length,1);assert.equal(h.zones.at(-1).terminal,true)}
});

test('polygon scoring covers label points, foregreen hole excludes green, edge checks work',()=>{
 const c=cleanConfig(clone(DEFAULT_CONFIG),0);
 for(const h of c.courses[COURSE].holes){
  for(const z of h.zones){
   assert.equal(z.shape,'polygon');
   assert.ok(zoneContains(z,z),'label within '+h.number+' '+z.name);
   assert.equal(lookupZone(h,z).id,z.id);
   assert.ok(zoneEdgeDistance(z,z)>=0);
  }
  const green=h.zones.at(-1),foregreen=h.zones.at(-2);
  assert.equal(zoneContains(foregreen,green),false);
  assert.equal(lookupZone(h,green).points,500);
  assert.equal(lookupZone(h,foregreen).points,450);
  assert.equal(foregreen.terminal,false);
 }
});

test('ZoneGolf uses the saved golf profile name only',async()=>{
 const {profilePlayerName}=await import('./zone-core.js');
 assert.equal(profilePlayerName({name:' Gustav ',displayName:'Annat'}),'Gustav');
 for(const profile of [null,{}, {name:'  '},{name:123},{name:'x'.repeat(25)},{displayName:'Inte en golfprofil'}])assert.throws(()=>profilePlayerName(profile),/golfprofilen/);
});

test('individual tees: only configured and event-allowed tees, locked GPS start and marker projection',()=>{
 const raw=clone(DEFAULT_CONFIG);raw.enabled=true;
 raw.courses[COURSE].holes.forEach(h=>{h.tee={lat:0,lon:0,radius:8};h.knatteTee={lat:40/111195,lon:0,radius:8};h.zones=[{id:'green',name:'Green',lat:150/111195,lon:0,radius:15,points:500,color:'#ae8de4',active:true,terminal:true,type:'green'}]});
 raw.competitions=[{id:'event',name:'Event',mode:'competition',className:'Öppen',active:true,allowPair:true,start:1,end:9999999999,allowedTees:['senior','knatte']}];
 const cfg=cleanConfig(raw,1),event=cfg.competitions[0];
 assert.deepEqual(event.allowedTees,['senior','knatte']);
 const incomplete=clone(raw);delete incomplete.courses[COURSE].holes[0].knatteTee;
 assert.throws(()=>cleanConfig(incomplete,2),/alla nio hål/);
 const g=newGroup('TEST','a','A','competition','event',1000,'senior');joinGroup(g,'b','B','knatte');
 assert.throws(()=>startGroup(clone(g),cfg,{...event,allowedTees:['senior']},['a','b'],2000),/inte tillåten/);
 startGroup(g,cfg,event,['a','b'],2000);g.flowV2=false;g.maximum=maximum(g.config);
 assert.equal(projection(g,'a').mine.tee,'senior');assert.equal(projection(g,'a').marker.tee,'knatte');
 assert.equal(projection(g,'b').mine.tee,'knatte');
 assert.throws(()=>apply(g,'b','tee',{tee:'senior',position:pos(0,3000)},3000,'x'),/Knattetee/);
 assert.throws(()=>apply(g,'a','tee',{tee:'knatte',position:pos(40,3000)},3000,'x'),/Seniortee/);
 apply(g,'a','tee',{position:pos(0,3000)},3000,'a1');
 apply(g,'b','tee',{position:pos(40,3000)},3000,'b1');
 assert.equal(g.players.a.holes[0].startedAt,3000);assert.equal(g.players.b.holes[0].startedAt,3000);
 const old=clone(g);delete old.members[0].tee;assert.equal(projection(old,'a').mine.tee,'senior');
});

test('shared devices: separate authorized GPS targets, independent marker accounts, guests never ranked',()=>{
 const {cfg}=fixture(),g=newGroup('ABC234','a','Anna','competition','event',1000);
 g.members.push({uid:'child',alias:'Barn',tee:'senior',controller:'a'},{uid:'guest-x',alias:'Gäst',tee:'senior',guest:true,controller:'b'},{uid:'b',alias:'Bo',tee:'senior'});
 startGroup(g,cfg,cfg.competitions[0],['a','b','child','guest-x'],1000);g.flowV2=false;g.maximum=maximum(g.config);
 assert.deepEqual(g.markerByTarget,{a:'b',b:'a',child:'b','guest-x':'a'});
 let t=1000;const step=(uid,op,extra={})=>{t+=3000;apply(g,uid,op,extra,t,String(t))};
 assert.throws(()=>step('child','tee',{playerId:'child',position:pos(0,t+3000)}));
 assert.throws(()=>step('a','tee',{playerId:'b',position:pos(0,t+3000)}));
 assert.throws(()=>step('a','stroke',{markerTarget:'child'}));
 assert.throws(()=>step('b','stroke',{markerTarget:'guest-x'}));
 assert.throws(()=>step('a','stroke'));
 assert.equal(projection(g,'a').controlled.length,2);
 assert.equal(projection(g,'a').marking.length,2);
 assert.equal(projection(g,'child').mine,null);
 assert.equal(projection(g,'child').spectator.uid,'child');
 for(let hole=1;hole<=9;hole++){
  for(const m of g.members){const holder=m.controller||m.uid,marker=g.markerByTarget[m.uid];step(holder,'tee',{playerId:m.uid,position:pos(0,t+3000)});step(holder,'check',{playerId:m.uid,position:pos(150,t+3000)});assert.equal(g.players[m.uid].holes[hole-1].status,'verify');step(marker,'approve',{markerTarget:m.uid,confirmPosition:true})}
 }
 assert.equal(g.state,'complete');assert.equal(leaderboardRows(g).length,3);assert.ok(leaderboardRows(g).every(r=>r.uid!=='guest-x'));
});
test('all players on one account cannot start a competition, but may train',()=>{
 const {cfg}=fixture(),g=newGroup('ABC234','a','Anna','competition','event',1000);
 for(const uid of ['b','c'])g.members.push({uid,alias:uid,tee:'senior',guest:true,controller:'a'});
 assert.throws(()=>startGroup(g,cfg,cfg.competitions[0],['a','b','c'],1000),/oberoende/);
 g.mode='training';startGroup(g,cfg,null,[],1000);g.flowV2=false;g.maximum=maximum(g.config);assert.equal(projection(g,'a').controlled.length,3);assert.equal(projection(g,'a').marking.length,0);
});

test('solo training can exit before tee without requesting GPS; repeated exit is safe',()=>{
 const {cfg}=fixture(),g=newGroup('EXIT23','a','A','training','',1000);
 startGroup(g,cfg,null,[],1000);g.flowV2=false;g.maximum=maximum(g.config);
 assert.throws(()=>apply(g,'a','tee',{position:pos(100,3000)},3000,'outside'),/utanför/);
 assert.equal(g.players.a.holes[0].startedAt,null);
 assert.throws(()=>withdrawRound(g,'stranger',3100),/gruppen/);
 assert.equal(withdrawRound(g,'a',4000),true);
 assert.equal(g.state,'abandoned');assert.equal(projection(g,'a').state,'abandoned');
 assert.equal(hasActiveRound(g,'a'),false);assert.equal(withdrawRound(g,'a',5000),false);
 assert.throws(()=>apply(g,'a','tee',{position:pos(0,6000)},6000,'after'),/avslutat/);
 assert.deepEqual(leaderboardRows(g),[]);
});
test('ordinary competition discard deletes own records, preserves others, and requires an independent handover confirmation',()=>{
 const {g,step}=fixture();
 step('a','tee',0);step('d','stroke');step('a','check',150);step('d','lockMarker');step('d','approve',undefined,{confirmPosition:true});
 step('b','tee',0);step('a','stroke');
 const old=clone(g.players.b.holes[0].strokes);
 const exit=exitRound(g,'a',23500);
 assert.deepEqual(exit,{changed:true,released:['a']});
 assert.equal(g.players.a,undefined);assert.equal(g.audit.some(x=>x.target==='a'),false);
 assert.equal(g.state,'active');assert.equal(projection(g,'a').state,'abandoned');
 assert.equal(projection(g,'a').discarded,true);assert.equal(projection(g,'a').mine,null);
 assert.equal(hasActiveRound(g,'a'),false);assert.equal(hasActiveRound(g,'b'),true);
 const marker=markerAccount(g,'b');assert.notEqual(marker,'a');assert.notEqual(marker,'b');
 assert.deepEqual(projection(g,marker).newMarkerAssignments.map(x=>x.target),['b']);
 assert.deepEqual(projection(g,'a').newMarkerAssignments,undefined);
 const h=g.players.b.holes[0];assert.equal(h.status,'active');assert.deepEqual(h.strokes,old);
 assert.equal(h.handover.confirmed,false);
 assert.throws(()=>step('a','stroke'),/avslutat/);
 assert.throws(()=>step('b','confirmHandover',undefined,{markerTarget:'b',confirmHistory:true}));
 assert.throws(()=>step(marker,'voidStroke',undefined,{markerTarget:'b',strokeId:old[0].id,reason:'x'}),/Tidigare markör/);
 step('b','check',150);step(marker,'lockMarker',undefined,{markerTarget:'b'});
 assert.equal(h.status,'verify');
 assert.throws(()=>step(marker,'approve',undefined,{markerTarget:'b',confirmPosition:true}),/bekräfta hela hålet/);
 step(marker,'confirmHandover',undefined,{markerTarget:'b',confirmHistory:true});
 step(marker,'approve',undefined,{markerTarget:'b',confirmPosition:true});
 assert.equal(h.status,'approved');assert.equal(h.score,500);
 assert.deepEqual(exitRound(g,'a',50000),{changed:false,released:[]});
 assert.throws(()=>exitRound(g,'stranger',60000),/gruppen/);
});
test('shared controller discard releases all unrankable attempts and remaining controller continues as training',()=>{
 const {cfg}=fixture(),g=newGroup('EXIT23','a','A','competition','event',1000);
 g.members.push({uid:'child',alias:'Barn',tee:'senior',controller:'a'},{uid:'b',alias:'B',tee:'senior'});
 startGroup(g,cfg,cfg.competitions[0],['a','b','child'],1000);g.flowV2=false;g.maximum=maximum(g.config);
 apply(g,'b','tee',{position:pos(0,4000)},4000,'b1');
 const result=exitRound(g,'a',5000);
 assert.deepEqual(result.released.sort(),['a','b','child']);
 assert.equal(g.state,'active');assert.equal(g.mode,'training');assert.equal(projection(g,'b').convertedFromCompetition,true);
 assert.equal(g.players.a,undefined);assert.equal(g.players.child,undefined);
 assert.equal(hasActiveRound(g,'b'),true);assert.equal(hasActiveRound(g,'a'),false);
 assert.equal(projection(g,'child').discarded,true);
 assert.equal(projection(g,'b').marking.length,0);
 apply(g,'b','check',{position:pos(150,9000)},9000,'b2');assert.equal(g.players.b.holes[0].score,500);
 assert.equal(g.hole,2);assert.deepEqual(leaderboardRows(g),[]);
 assert.deepEqual(exitRound(g,'b',12000),{changed:true,released:['b']});
 assert.equal(g.players.b,undefined);
});
test('championship withdrawal retains records and attempts; only admin can activate new marker',()=>{
 const {g,step}=fixture();g.mode='championship';g.event.mode='championship';
 step('b','tee',0);step('a','stroke');
 assert.deepEqual(exitRound(g,'a',20000),{changed:true,released:[]});
 assert.ok(g.players.a);assert.equal(projection(g,'a').discarded,false);
 assert.equal(g.players.b.holes[0].status,'rejected');assert.equal(g.players.b.holes[0].strokes.length,1);
 const next=g.pendingMarkers.b;assert.ok(next);assert.equal(markerAccount(g,'b'),null);
 assert.throws(()=>step(next,'adminApproveMarker',undefined,{target:'b',reason:'OK'}));
 apply(g,'admin','adminApproveMarker',{target:'b',reason:'Kontrollerat'},21000,'admin1',true);
 assert.equal(markerAccount(g,'b'),next);
 assert.deepEqual(projection(g,next).newMarkerAssignments.map(x=>x.target),['b']);
 assert.equal(g.pendingMarkers.b,undefined);
});
test('old abandoned competition can be discarded without erasing others or a completed ranked round',()=>{
 const {g}=fixture();g.state='abandoned';g.abandonedReason='insufficient-markers';
 assert.equal(projection(g,'a').canDiscard,true);
 assert.deepEqual(exitRound(g,'a',10000),{changed:true,released:['a']});
 assert.equal(g.players.a,undefined);assert.ok(g.players.b);assert.equal(projection(g,'b').canDiscard,true);
 const complete=fixture().g;complete.state='complete';assert.deepEqual(exitRound(complete,'a',10000),{changed:false,released:[]});assert.ok(complete.players.a);
});
test('withdrawal on last hole does not erase finished scores of remaining players or rank a withdrawn player',()=>{
 const {g}=fixture();g.hole=9;
 for(const p of Object.values(g.players))for(const h of p.holes){h.status='approved';h.score=250;h.playerLocked=true;h.markerLocked=true}
 // A hasn't finished the last hole, other three already have official verified results.
 g.players.a.holes[8].status='not-started';g.players.a.holes[8].score=null;
 assert.deepEqual(exitRound(g,'a',10000),{changed:true,released:['a']});
 assert.equal(g.state,'complete');assert.equal(projection(g,'a').state,'abandoned');
 assert.equal(projection(g,'a').mine,null);
 assert.equal(projection(g,'b').state,'complete');
 assert.deepEqual(leaderboardRows(g).map(e=>e.uid).sort(),['b','c','d']);
 assert.equal(withdrawRound(g,'b',11000),false);
 assert.equal(leaderboardRows(g).length,3);
});

test('legacy marker reviews the complete tree and only chooses configured zones',()=>{
 const {g,step}=fixture(true);
 step('a','tee',0);step('d','stroke');step('a','check',40);
 step('d','stroke');step('a','check',150);step('d','lockMarker');
 const h=g.players.a.holes[0],tree=projection(g,'d').marker.scoreTree;
 assert.equal(h.summary.best.points,375);
 assert.deepEqual(tree.map(r=>r.points),[100,375]);
 assert.deepEqual(tree[1].choices.map(z=>z.zoneId),['green','short',null]);
 const payload={markerTarget:'a',changes:[{checkId:tree[1].checkId,zoneId:'short'}],confirmPosition:true};
 assert.equal(projection(g,'d').marker.canAdjust,true);
 assert.throws(()=>step('a','adjustScore',undefined,payload),/oberoende markör/);
 assert.throws(()=>step('b','adjustScore',undefined,payload),/oberoende markör/);
 assert.throws(()=>step('d','adjustScore',undefined,{...payload,score:501}),/poängzoner/);
 assert.throws(()=>step('d','adjustScore',undefined,{...payload,changes:[{checkId:'invented',zoneId:'short'}]}),/aktiv poängzon/);
 assert.throws(()=>step('d','adjustScore',undefined,{...payload,changes:[...payload.changes,...payload.changes]}),/flera gånger/);
 step('d','adjustScore',undefined,payload);
 assert.equal(h.score,100);assert.equal(h.status,'corrected');assert.equal(h.manualAdjustment.original,375);
 assert.equal(h.summary.best.points,375);assert.equal(h.checks.at(-1).points,375);
 assert.equal(g.audit.at(-1).previousScore,375);assert.equal(g.audit.at(-1).score,100);
 assert.equal(projection(g,'a').mine.results[0].adjustment.score,100);
 assert.equal(projection(g,'b').mine.results[0].adjustment,null);
 assert.throws(()=>step('d','adjustScore',undefined,payload),/låsa/);
 g.hole=2;assert.equal(projection(g,'a').mine.results[0].adjustment.original,375);
});
test('marker may raise the highest position, but cannot edit ambiguous or unlocked histories',()=>{
 const {g,step}=fixture();
 step('a','tee',0);step('a','check',150);
 assert.throws(()=>step('d','adjustScore',undefined,{changes:[],confirmPosition:true}),/låsa/);
 step('d','lockMarker');
 assert.throws(()=>step('d','adjustScore',undefined,{changes:[],confirmPosition:true}),/registrerat slag/);
 const second=fixture();second.step('a','tee',0);second.step('d','stroke');second.step('a','check',40);second.step('d','stroke');second.step('a','check',150);second.step('d','lockMarker');
 const h=second.g.players.a.holes[0];h.handover={to:'d',confirmed:false};
 const payload={changes:[{checkId:h.checks[1].id,zoneId:'green'}],confirmPosition:true};
 assert.throws(()=>second.step('d','adjustScore',undefined,payload),/bekräfta hela hålet/);
 second.step('d','confirmHandover',undefined,{markerTarget:'a',confirmHistory:true});
 second.step('d','adjustScore',undefined,payload);
 assert.equal(h.score,500);
});
test('par scoring: regulation green is full value, earlier par 4/5 green earns 250 extra, late greens step down',()=>{
 const {g}=fixture(true),cfg=g.config,h=cfg.courses[COURSE].holes[0],green=h.zones[1],short=h.zones[0];
 for(const [par,expected] of [[3,[500,375,250,150]],[4,[750,500,375,250]],[5,[750,750,500,375]]]){
  h.par=par;
  assert.deepEqual([1,2,3,4].map(n=>zoneScore(cfg,h,green,n).points),expected);
  assert.equal(zoneScore(cfg,h,short,2).points,75);
  assert.equal(maxHole(h,cfg),par===3?500:750);
 }
 assert.equal(maximum(cfg),4500);
 assert.equal(zoneScore({...cfg,parScoring:false},h,green,2).points,375);
 assert.deepEqual(cfg.courses[COURSE].holes.slice(6).map(h=>h.par),[4,4,3]);
});
test('par 5 early green is scored by independent stroke number and marker correction recalculates bonus',()=>{
 const {g,step}=fixture(true);g.config.courses[COURSE].holes[0].par=5;
 step('a','tee',0);step('d','stroke');step('a','check',40);step('d','stroke');step('a','check',150);step('d','lockMarker');
 const h=g.players.a.holes[0],tree=projection(g,'d').marker.scoreTree;
 assert.equal(h.summary.best.points,750);assert.equal(tree[1].bonus,250);
 assert.equal(tree[0].choices.find(z=>z.zoneId==='green').points,750);
 step('d','adjustScore',undefined,{changes:[{checkId:tree[1].checkId,zoneId:'short'}],confirmPosition:true});
 assert.equal(h.score,100);assert.equal(h.checks[2].bonus,250);
});
test('championship requires administrator for all manual score changes',()=>{
 const {g,step}=fixture();g.mode='championship';g.event.mode='championship';
 step('a','tee',0);step('d','stroke');step('a','check',150);step('d','lockMarker');
 assert.equal(projection(g,'d').marker.canAdjust,false);
 assert.throws(()=>step('d','adjustScore',undefined,{score:400,reason:'GPS',confirmPosition:true}),/mästerskap/);
 assert.throws(()=>step('d','propose',undefined,{target:'a',score:400,reason:'GPS'}),/mästerskap/);
 step('d','dispute',undefined,{target:'a',reason:'GPS'});
 apply(g,'admin','adminResolve',{target:'a',hole:1,score:400,reason:'Kontrollerat'},100000,'admin1',true);
 assert.equal(g.players.a.holes[0].score,400);
});

test('new zone scheme preserves geometry and restores fairway on par 3',()=>{
 const holes=DEFAULT_CONFIG.courses[COURSE].holes;
 const par3=normalizeScoringHole(holes[0],true),par4=normalizeScoringHole(holes[6],true);
 assert.deepEqual(par3.zones.map(z=>z.type),['fairway','foregreen','green']);
 assert.deepEqual(par3.zones.map(z=>z.points),[100,450,500]);
 assert.deepEqual(par3.zones[0].parts,holes[0].zones[0].parts);
 assert.deepEqual(normalizeScoringHole(holes[0],true,true,false).zones.map(z=>z.type),['foregreen','green']);
 assert.deepEqual(par4.zones.map(z=>z.points),[200,450,500]);
 assert.deepEqual(par4.zones.map(z=>z.name),['Fairway','Foregreen','Green']);
 assert.deepEqual(par4.zones[0].parts,holes[6].zones[0].parts);
 const cfg={...DEFAULT_CONFIG,parScoring:true,fairwayScoring:true};
 assert.equal(maxHole(par4,cfg),750);
 assert.equal(maxHole({...par4,par:5},cfg),950);
});
test('new fairway bonus only at first stroke; marker can change fairway and foregreen independently',()=>{
 const {g,step}=fixture(false,5);
 step('a','tee',0);step('d','stroke');step('a','check',90);step('d','stroke');step('a','check',150);step('d','lockMarker');
 const h=g.players.a.holes[0],tree=projection(g,'d').marker.scoreTree;
 assert.equal(h.summary.fairway,300);assert.equal(h.summary.approach,750);assert.equal(h.summary.total,1050);
 assert.equal(tree[1].choices.find(z=>z.zoneId==='near').points,0);
 assert.equal(tree[1].choices.find(z=>z.zoneId==='foregreen').points,450);
 assert.equal(projection(g,'a').mine.preliminary,1050);
 step('d','adjustScore',undefined,{changes:[{checkId:tree[0].checkId,zoneId:'short'},{checkId:tree[1].checkId,zoneId:'foregreen'}],confirmPosition:true});
 assert.equal(h.score,500);assert.equal(h.manualAdjustment.original,1050);
 assert.equal(h.checks[1].points,300);assert.equal(h.checks[2].points,750);
});
test('approving a par 4 adds the independent fairway bonus; subsequent fairway never adds points',()=>{
 const {g,step}=fixture(false,4);
 step('a','tee',0);step('d','stroke');step('a','check',40);step('d','stroke');step('a','check',90);step('d','stroke');step('a','check',150);step('d','lockMarker');
 const h=g.players.a.holes[0];
 assert.equal(h.summary.fairway,50);assert.equal(h.summary.approach,375);assert.equal(h.summary.total,425);
 assert.equal(h.checks[2].points,0);
 step('d','approve',undefined,{confirmPosition:true});assert.equal(h.score,425);
});
test('first shot fairway cannot be awarded after a penalty; par 3 has only approach scoring',()=>{
 const {g,step}=fixture(false,4);
 step('a','tee',0);step('d','penalty');step('d','stroke');step('a','check',90);step('d','stroke');step('a','check',150);step('d','lockMarker');
 assert.equal(g.players.a.holes[0].summary.fairway,0);
 const t=fixture(false,3);t.step('a','tee',0);t.step('d','stroke');t.step('a','check',90);t.step('d','stroke');t.step('a','check',150);t.step('d','lockMarker');
 assert.equal(t.g.players.a.holes[0].summary.total,375);
 assert.deepEqual(projection(t.g,'d').marker.scoreTree[0].choices.map(z=>z.zoneId).sort(),['foregreen','green',null].sort());
});
test('marker inserts a missing stroke between recorded strokes; moves green from early to regulation and preserves raw events',()=>{
 const {g,step}=fixture(false,5);
 step('a','tee',0);step('d','stroke');step('a','check',90);step('d','stroke');step('a','check',150);step('d','lockMarker');
 const h=g.players.a.holes[0],raw=JSON.stringify({checks:h.checks,strokes:h.strokes});
 assert.equal(h.summary.total,1050);
 const payload={markerTarget:'a',changes:[],insertions:[{afterStroke:1,zoneId:'near'}],confirmPosition:true};
 assert.throws(()=>step('a','adjustScore',undefined,payload),/oberoende markör/);
 assert.throws(()=>step('d','adjustScore',undefined,{...payload,insertions:[{afterStroke:99,zoneId:'near'}]}),/giltig plats/);
 assert.throws(()=>step('d','adjustScore',undefined,{...payload,insertions:[{afterStroke:1,zoneId:'fake'}]}),/giltig plats/);
 step('d','adjustScore',undefined,payload);
 assert.equal(h.score,800);assert.equal(JSON.stringify({checks:h.checks,strokes:h.strokes}),raw);
 assert.deepEqual(h.manualAdjustment.reviewRows.map(r=>[r.stroke,r.source,r.points]),[[1,'gps',300],[2,'manual-added',0],[3,'gps',500]]);
 assert.equal(projection(g,'a').mine.scoreTree[1].source,'manual-added');
 assert.equal(h.manualAdjustment.by,'d');
});
test('missing GPS for an independently registered stroke is filled without adding a stroke',()=>{
 const {g,step}=fixture(false,4);
 step('a','tee',0);step('d','stroke');step('d','stroke');step('a','check',150);step('d','lockMarker');
 const h=g.players.a.holes[0],raw=JSON.stringify({checks:h.checks,strokes:h.strokes});
 assert.equal(h.summary.total,500);
 assert.ok(projection(g,'d').marker.reviewRules);
 assert.equal(projection(g,'a').mine.reviewRules,undefined);
 assert.throws(()=>step('d','adjustScore',undefined,{changes:[],fills:[{stroke:2,zoneId:'near'}],confirmPosition:true}),/saknat slag/);
 step('d','adjustScore',undefined,{changes:[],fills:[{stroke:1,zoneId:'near'}],confirmPosition:true});
 assert.equal(h.score,800);assert.equal(h.manualAdjustment.reviewRows.length,2);
 assert.equal(h.manualAdjustment.reviewRows[0].source,'manual-filled');
 assert.equal(JSON.stringify({checks:h.checks,strokes:h.strokes}),raw);
});
test('championship cannot manually insert strokes even with both locks',()=>{
 const {g,step}=fixture(false,4);g.mode='championship';g.event.mode='championship';
 step('a','tee',0);step('d','stroke');step('a','check',150);step('d','lockMarker');
 assert.equal(projection(g,'d').marker.reviewRules,null);
 assert.throws(()=>step('d','adjustScore',undefined,{changes:[],insertions:[{afterStroke:0,zoneId:'near'}],confirmPosition:true}),/mästerskap/);
});
test('approved earlier hole can be revised atomically without rewinding the next hole; previous manual plan is restored',()=>{
 const {g,step}=fixture(false,5);
 step('a','tee',0);step('d','stroke');step('a','check',90);step('d','stroke');step('a','check',150);step('d','lockMarker');
 const h=g.players.a.holes[0];
 step('d','adjustScore',undefined,{changes:[],insertions:[{afterStroke:1,zoneId:'near'}],confirmPosition:true});
 assert.equal(h.score,800);
 for(const id of ['b','c','d']){g.players[id].holes[0].status='approved';g.players[id].holes[0].score=0}
 g.hole=2;step('a','tee',0);const next=JSON.stringify(g.players.a.holes[1]);
 assert.ok(projection(g,'d').reviewable.some(r=>r.uid==='a'&&r.hole===1));
 assert.equal(projection(g,'a').reviewable.some(r=>r.uid==='a'),false);
 const view=reviewApproved(g,'d','a',1,50000);
 assert.equal(view.reviewPar,5);assert.equal(view.previousScore,800);assert.equal(view.scoreTree.length,2);
 assert.deepEqual(view.reviewPlan.insertions,[{afterStroke:1,zoneId:'near'}]);
 const data={markerTarget:'a',reviewHole:1,expectedVerifiedAt:view.expectedVerifiedAt,changes:[],insertions:[],fills:[],confirmPosition:true};
 assert.throws(()=>step('a','reviseScore',undefined,data),/verifierande markören/);
 assert.throws(()=>step('d','reviseScore',undefined,{...data,expectedVerifiedAt:0}),/ändrats/);
 step('d','reviseScore',undefined,data);
 assert.equal(h.score,1050);assert.equal(h.revisionHistory[0].previousScore,800);
 assert.equal(h.manualAdjustment.previousScore,800);assert.equal(h.manualAdjustment.reviewRows.length,2);
 assert.equal(g.hole,2);assert.equal(JSON.stringify(g.players.a.holes[1]),next);
 assert.throws(()=>step('d','reviseScore',undefined,data),/ändrats/);
 assert.equal(projection(g,'a').mine.results[0].adjustment.previousScore,800);
 assert.equal(g.audit.at(-1).resultHole,1);
});
test('last-hole correction window allows only verifying marker and updates the completed round ranking',()=>{
 const {g,step}=fixture(false,4);
 step('a','tee',0);step('d','stroke');step('a','check',150);step('d','lockMarker');step('d','approve',undefined,{confirmPosition:true});
 const h=g.players.a.holes[0];for(const p of Object.values(g.players))for(const x of p.holes){x.status='approved';x.score=x.score??0;}
 g.state='complete';g.hole=9;g.completedAt=Date.now();
 const now=g.completedAt,view=reviewApproved(g,'d','a',1,now);
 assert.equal(view.previousScore,750);
 assert.throws(()=>reviewApproved(g,'b','a',1,now),/verifierande markören/);
 assert.throws(()=>reviewApproved(g,'d','a',1,now+15*60*1000+1),/korrigeringstiden/);
 apply(g,'d','reviseScore',{markerTarget:'a',reviewHole:1,expectedVerifiedAt:view.expectedVerifiedAt,changes:[{checkId:h.checks[1].id,zoneId:'foregreen'}],insertions:[],fills:[],confirmPosition:true},now+1000,'rev1');
 assert.equal(g.state,'complete');assert.equal(g.completedAt,now);assert.equal(leaderboardRows(g).find(r=>r.uid==='a').score,450);
 g.mode='championship';assert.throws(()=>reviewApproved(g,'d','a',1,now+1000),/verifierande markören/);
});

test('post-hole review: 36 holes, 180 actions, marker sees no position before player closes',()=>{
 const {g,step}=fixture(false,null,true);let moves=0;const play=(...a)=>{step(...a);moves++};
 for(let hole=1;hole<=9;hole++){
  for(const uid of ['a','b','c','d']){
   const marker=Object.keys(g.markers).find(m=>g.markers[m]===uid);
   play(uid,'tee',0);play(uid,'check',40);play(uid,'check',90);
   assert.equal(projection(g,marker).marker.summary,null);
   assert.equal(projection(g,marker).marker.scoreTree.length,0);
   assert.throws(()=>step(marker,'stroke'),/efter spelarens avslut/);
   assert.throws(()=>step(marker,'approve',undefined,{confirmPosition:true}));
   play(uid,'check',150);
   const p=projection(g,marker).marker;
   assert.equal(p.status,'verify');assert.equal(p.summary.strokes,3);
   assert.equal(p.scoreTree.length,3);assert.equal(p.canApprove,true);
   assert.equal(g.players[uid].holes[hole-1].strokes.length,0);
   assert.throws(()=>step(uid,'approve',undefined,{markerTarget:uid,confirmPosition:true}));
   play(marker,'approve',undefined,{confirmPosition:true});
  }
  if(hole<9)assert.equal(leaderboardRows(g).length,0);
 }
 assert.equal(moves,180);assert.equal(g.state,'complete');assert.equal(leaderboardRows(g).length,4);
});
test('post-hole review: missed GPS shot inserted by independent marker, original checks immutable and approval can be revised',()=>{
 const {g,step}=fixture(false,5,true);
 step('a','tee',0);step('a','check',40);step('a','check',150);
 const h=g.players.a.holes[0],original=clone(h.checks),p=projection(g,'d').marker;
 assert.equal(p.canAdjust,true);assert.equal(p.scoreTree.length,2);
 step('d','adjustScore',undefined,{changes:[],insertions:[{afterStroke:1,zoneId:null}],fills:[],confirmPosition:true});
 assert.equal(h.manualAdjustment.reviewRows.length,3);assert.equal(h.manualAdjustment.reviewRows[1].source,'manual-added');assert.deepEqual(h.checks,original);
 const view=reviewApproved(g,'d','a',1,20000);
 assert.equal(view.reviewPlan.insertions.length,1);
 step('d','reviseScore',undefined,{markerTarget:'a',reviewHole:1,expectedVerifiedAt:view.expectedVerifiedAt,changes:[],insertions:[],fills:[],confirmPosition:true});
 assert.equal(h.manualAdjustment.reviewRows.length,2);assert.deepEqual(h.checks,original);
});
test('post-hole review: manual finish opens marker review without a lock request',()=>{
 const {g,step}=fixture(false,null,true);step('a','tee',0);step('a','check',40);step('a','lockPlayer');
 assert.equal(projection(g,'d').marker.canApprove,true);
 step('d','approve',undefined,{confirmPosition:true});assert.equal(g.players.a.holes[0].status,'approved');
});

test('fairway union removes interior borders, preserves gaps and inner holes, and awards exactly 200 on shot 1',()=>{
 const q=(x,y)=>({lon:x/111195,lat:y/111195}),ring=(x1,y1,x2,y2)=>[q(x1,y1),q(x2,y1),q(x2,y2),q(x1,y2)];
 const z=(id,points,holes=[])=>({id,name:'Fairwayzon '+id.slice(-1),type:'fairway',active:true,terminal:false,points:50,color:'#65a857',...points[0],shape:'polygon',parts:[{points,holes:holes.map(points=>({points}))}]});
 const original={number:7,par:4,zones:[z('field1',ring(0,0,20,20),[ring(3,3,7,7)]),z('field2',ring(20,0,40,20)),z('field3',ring(50,0,60,20))]};
 const merged=normalizeScoringHole(original,true).zones[0];
 assert.equal(merged.name,'Fairway');assert.equal(merged.points,200);assert.equal(merged.parts.length,2);
 assert.ok(zoneContains(merged,q(10,10)));assert.ok(zoneContains(merged,q(30,10)));assert.ok(zoneContains(merged,q(55,10)));
 assert.equal(zoneContains(merged,q(5,5)),false);assert.equal(zoneContains(merged,q(45,10)),false);
 assert.ok(zoneEdgeDistance(merged,q(20,10))>9); // former seam is no longer an edge
 assert.equal(original.zones.length,3);
 const cfg={...DEFAULT_CONFIG,fairwayScoring:true,parScoring:true};assert.equal(zoneScore(cfg,original,merged,1).points,200);assert.equal(zoneScore(cfg,original,merged,2).points,0);
 assert.equal(normalizeScoringHole({...original,par:3},true).zones[0].points,100);
 assert.equal(normalizeScoringHole({...original,par:3},true,true,false).zones.length,0);
});
test('new post-hole marker review offers one fairway zone and computes the unified 200-point bonus',()=>{
 const {g,step}=fixture(false,5,true);step('a','tee',0);step('a','check',40);step('a','check',150);
 const p=projection(g,'d').marker;assert.equal(p.summary.fairway,200);assert.equal(p.summary.total,950);
 assert.equal(p.scoreTree[0].choices.filter(z=>z.zone==='Fairway').length,1);assert.ok(!p.scoreTree[0].choices.some(z=>z.zone.startsWith('Fairwayzon')));
 step('d','approve',undefined,{confirmPosition:true});assert.equal(g.players.a.holes[0].score,950);
});

test('GPS bonus, explicit green confirmation, same-ball retry and independent next hole',()=>{
 const {g,step}=fixture(false,4,true,true);
 for(const uid of ['a','b','c','d']){
  step(uid,'tee',0);step(uid,'check',40);step(uid,'check',150);
  const h=g.players[uid].holes[0];assert.ok(h.pendingGreen);assert.equal(h.playerLocked,false);
  assert.throws(()=>step(uid,'check',150),/Bekräfta/);
  if(uid==='a'){const id=h.checks.at(-1).id;step(uid,'remeasureGreen',150);assert.equal(h.checks.length,3);assert.equal(h.gpsRevisions[0].id,id)}
  assert.throws(()=>step(uid,'lockPlayer'),/Bekräfta/);
  step(uid,'lockPlayer',undefined,{confirmGreen:true});assert.equal(h.status,'verify');
 }
 assert.equal(g.hole,2);assert.equal(leaderboardRows(g).length,0);
 assert.ok(projection(g,'d').marking.some(m=>m.uid==='a'&&m.reviewHole===1&&m.status==='verify'));
 assert.throws(()=>step('a','approve',undefined,{markerTarget:'a',reviewHole:1,confirmPosition:true}));
 step('d','approve',undefined,{reviewHole:1,confirmPosition:true});
 assert.equal(g.players.a.holes[0].gpsBonus,50);assert.equal(g.players.a.holes[0].score,g.players.a.holes[0].summary.total+50);
 const target='b',marker=markerAccount(g,target),h=g.players[target].holes[0];
 const correction={markerTarget:target,reviewHole:1,changes:[],insertions:[{afterStroke:1,zoneId:null}],fills:[],confirmPosition:true};
 assert.throws(()=>step(marker,'adjustScore',undefined,correction),/anledning/);
 step(marker,'adjustScore',undefined,{...correction,reason:'Missat slag'});
 assert.equal(h.gpsBonus,0);assert.equal(h.manualAdjustment.reason,'Missat slag');
});

test('new fourball: all nine holes advance before marker review, final board only after final verified hole',()=>{
 const {g,step}=fixture(false,4,true,true);let operations=0;
 const play=(...args)=>{step(...args);operations++};
 for(let number=1;number<=9;number++){
  for(const uid of ['a','b','c','d']){
   play(uid,'tee',0);for(const position of [40,90,150])play(uid,'check',position);
   play(uid,'lockPlayer',undefined,{confirmGreen:true});
  }
  assert.equal(g.hole,Math.min(9,number+1));assert.equal(g.state,'active');
  for(const uid of ['a','b','c','d']){
   play(markerAccount(g,uid),'approve',undefined,{markerTarget:uid,reviewHole:number,confirmPosition:true});
  }
  if(number<9)assert.equal(leaderboardRows(g).length,0);
 }
 assert.equal(operations,216);assert.equal(g.state,'complete');assert.equal(leaderboardRows(g).length,4);
 assert.ok(leaderboardRows(g).every(r=>r.gpsComplete===9&&r.rulesVersion==='hcp-fairway-all-v2'));
});

test('handicap fairway bonus thresholds, decimals, and exceptions',()=>{
 const cfg={...DEFAULT_CONFIG,parScoring:true,fairwayScoring:true,hcpFairwayBonus:true};
 const hole={par:4},fairway={type:'fairway',points:200},green={type:'green',points:500},foregreen={type:'foregreen',points:450};
 for(const [hcp,expected] of [[-40,200],[0,200],[149,200],[150,230],[152,230],[153,231],[200,240],[368,274],[540,308],[560,312],[561,200],[NaN,200]]){
  assert.equal(zoneScore(cfg,hole,fairway,1,true,hcp).points,expected);
  assert.equal(zoneScore(cfg,{par:5},fairway,1,true,hcp).points,expected);
  assert.equal(zoneScore(cfg,{par:3},fairway,1,true,hcp).points,0);
  assert.equal(zoneScore(cfg,hole,fairway,2,true,hcp).points,0);
  assert.equal(zoneScore(cfg,hole,fairway,1,false,hcp).points,0);
  assert.equal(zoneScore(cfg,hole,green,1,true,hcp).points,750);
  assert.equal(zoneScore(cfg,hole,foregreen,2,true,hcp).points,450);
  assert.equal(zoneScore({...cfg,hcpFairwayBonus:false},hole,fairway,1,true,hcp).points,200);
 }
});
test('handicap-specific preliminary, marker review, insertion and post-approval revision use the same snapshotted HCP',()=>{
 const {g,step}=fixture(false,4,true,true,{a:560,b:149,c:150,d:368});
 step('a','tee',0);step('a','check',40);
 const own=projection(g,'a').mine;
 assert.equal(own.preliminary,312);assert.equal(own.checks[1].hcpBonus,112);
 step('a','check',90);assert.equal(projection(g,'a').mine.preliminary,312);
 step('a','check',150);step('a','lockPlayer',undefined,{confirmGreen:true});
 const marked=projection(g,'d').marker,h=g.players.a.holes[0];
 assert.equal(marked.reviewRules.fairwayBonusHcp,560);
 assert.equal(marked.scoreTree[0].fairwayPoints,312);
 assert.equal(marked.scoreTree[0].hcpBonus,112);
 assert.equal(marked.scoreTree[1].fairwayPoints,0);
 assert.equal(marked.summary.total,687); // 312 + 375, before GPS bonus
 step('d','approve',undefined,{reviewHole:1,confirmPosition:true});assert.equal(h.score,737);
 let view=reviewApproved(g,'d','a',1,25000);
 step('d','reviseScore',undefined,{markerTarget:'a',reviewHole:1,expectedVerifiedAt:view.expectedVerifiedAt,changes:[],insertions:[{afterStroke:0,zoneId:null}],fills:[],confirmPosition:true,reason:'Missat första slag'});
 assert.equal(h.score,250); // inserted missed shot removes both fairway and GPS bonus
 assert.equal(h.manualAdjustment.reviewRows[1].hcpBonus,0);
 view=reviewApproved(g,'d','a',1,30000);
 step('d','reviseScore',undefined,{markerTarget:'a',reviewHole:1,expectedVerifiedAt:view.expectedVerifiedAt,changes:[],insertions:[],fills:[],confirmPosition:true,reason:'Första registreringen stämde'});
 assert.equal(h.score,737);assert.equal(h.manualAdjustment.reviewRows[0].hcpBonus,112);
 step('b','tee',0);step('b','check',40);assert.equal(projection(g,'b').mine.preliminary,200);
 step('c','tee',0);step('c','check',40);assert.equal(projection(g,'c').mine.preliminary,230);
});
test('new maximum reflects each handicap and old rankings remain separate',()=>{
 const {g}=fixture(false,4,true,true,{a:560,b:149,c:150,d:368});
 const max=g.maximum;g.state='complete';g.completedAt=Date.now();
 for(const entry of Object.values(g.players))for(const h of entry.holes){h.status='approved';h.score=400}
 const rows=leaderboardRows(g),a=rows.find(r=>r.uid==='a'),b=rows.find(r=>r.uid==='b');
 assert.equal(a.max,max);assert.ok(a.max>b.max);
 assert.ok(a.partitions.includes(boardPartition('all','','','','hcp-fairway-all-v2')));
 delete g.config.par3Fairway;
 assert.ok(leaderboardRows(g).every(r=>r.rulesVersion==='hcp-fairway-v1'));
 delete g.config.hcpFairwayBonus;
 assert.ok(leaderboardRows(g).every(r=>r.rulesVersion==='gps-bonus-v1'));
});


test('par 3 restored fairway receives 100 plus handicap percentage only on first stroke',()=>{
 const cfg={...DEFAULT_CONFIG,parScoring:true,fairwayScoring:true,hcpFairwayBonus:true,par3Fairway:true};
 const hole={par:3,zones:[{type:'fairway',points:100,active:true},{type:'green',points:500,active:true}]},fairway=hole.zones[0];
 for(const [hcp,expected] of [[149,100],[150,115],[250,125],[560,156]]){
  assert.equal(zoneScore(cfg,hole,fairway,1,true,hcp).points,expected);
  assert.equal(zoneScore(cfg,hole,fairway,2,true,hcp).points,0);
  assert.equal(zoneScore(cfg,hole,fairway,1,false,hcp).points,0);
  assert.equal(zoneScore({...cfg,par3Fairway:false},hole,fairway,1,true,hcp).points,0);
 }
 assert.equal(maxHole(hole,cfg,560),531);
});
test('par 3 marker review and missed first stroke recalculate restored fairway bonus',()=>{
 const {g,step}=fixture(false,3,true,true,{a:560,b:149,c:150});
 step('a','tee',0);step('a','check',40);
 assert.equal(projection(g,'a').mine.preliminary,156);assert.equal(projection(g,'a').mine.checks[1].hcpBonus,56);
 step('a','check',150);step('a','lockPlayer',undefined,{confirmGreen:true});
 const review=projection(g,'d').marker,h=g.players.a.holes[0];
 assert.equal(review.summary.total,531);assert.equal(review.scoreTree[0].fairwayPoints,156);
 step('d','approve',undefined,{reviewHole:1,confirmPosition:true});assert.equal(h.score,581);
 const view=reviewApproved(g,'d','a',1,25000);
 step('d','reviseScore',undefined,{markerTarget:'a',reviewHole:1,expectedVerifiedAt:view.expectedVerifiedAt,changes:[],insertions:[{afterStroke:0,zoneId:null}],fills:[],confirmPosition:true,reason:'Missat första slag'});
 assert.equal(h.score,250);assert.equal(h.manualAdjustment.reviewRows[1].hcpBonus,0);
 step('b','tee',0);step('b','check',40);assert.equal(projection(g,'b').mine.preliminary,100);
 step('c','tee',0);step('c','check',40);assert.equal(projection(g,'c').mine.preliminary,115);
});

test('shared phone training: undo last shot, edit old and completed holes, preserve other player, reject stale revisions',()=>{
 const {cfg}=fixture(false,3,true,true);const g=newGroup('TRAIN','a','Johan','training',null,1000,'senior',120);g.members.push({uid:'guest',alias:'Anna',tee:'senior',guest:true,controller:'a',hcp:560});startGroup(g,cfg,null,[],1000);
 let t=1000,seq=0;const step=(op,playerId,position,data={})=>{t+=3000;apply(g,'a',op,{playerId,...data,...(position!==undefined?{position:pos(position,t)}:{})},t,'te'+ ++seq)};
 const edit=(uid,number)=>projection(g,'a').controlled.find(p=>p.uid===uid).results[number-1].trainingEdit;
 step('tee','a',0);step('tee','guest',0);step('check','a',40);step('check','guest',40);assert.equal(projection(g,'a').controlled[1].preliminary,156);
 let e=edit('a',1);const originalGuest=clone(g.players.guest.holes[0]);step('undoTraining','a',undefined,{reviewHole:1,expectedRevision:e.revision,checkId:e.rows.at(-1).checkId});assert.equal(projection(g,'a').mine.preliminary,0);assert.deepEqual(g.players.guest.holes[0],originalGuest);
 assert.throws(()=>step('undoTraining','a',undefined,{reviewHole:1,expectedRevision:e.revision,checkId:e.rows.at(-1).checkId}),/ändrats/);
 // Insert a manual fairway, then a genuine next GPS check. No invented position.
 e=edit('a',1);const fairway=g.config.courses[COURSE].holes[0].zones.find(z=>z.type==='fairway').id,green='green',fore='foregreen';
 step('editTraining','a',undefined,{reviewHole:1,expectedRevision:e.revision,rows:[{checkId:null,zoneId:fairway}]});assert.equal(g.players.a.holes[0].checks[1].manual,true);assert.equal(g.players.a.holes[0].checks[1].lat,undefined);
 step('check','a',150);assert.ok(g.players.a.holes[0].pendingGreen);let view=projection(g,'a').mine;assert.equal(view.preliminary,475);
 e=edit('a',1);step('undoTraining','a',undefined,{reviewHole:1,expectedRevision:e.revision,checkId:e.rows.at(-1).checkId});assert.equal(g.players.a.holes[0].pendingGreen,undefined);step('check','a',150);step('lockPlayer','a',undefined,{confirmGreen:true});
 step('check','guest',150);step('lockPlayer','guest',undefined,{confirmGreen:true});assert.equal(g.hole,2);assert.equal(projection(g,'a').controlled[1].total,531);
 // Remove an erroneous first shot and re-score the retained green as shot one.
 e=edit('a',1);const retained=clone(g.players.a.holes[0].checks.at(-1));step('editTraining','a',undefined,{reviewHole:1,expectedRevision:e.revision,rows:[{checkId:e.rows.at(-1).checkId,zoneId:green}]});assert.equal(g.hole,2);assert.equal(g.players.a.holes[0].score,500);assert.equal(g.players.a.holes[0].checks[1].lat,retained.lat);assert.equal(g.players.a.holes[0].playerLocked,true);assert.equal(g.players.a.holes[0].gpsBonus,0);
 e=edit('a',1);assert.throws(()=>step('editTraining','a',undefined,{reviewHole:1,expectedRevision:e.revision,rows:[{checkId:null,zoneId:'fake'}]}),/aktiv zon/);assert.throws(()=>step('editTraining','a',undefined,{reviewHole:1,expectedRevision:e.revision,rows:[{checkId:e.rows[0].checkId,zoneId:green},{checkId:e.rows[0].checkId,zoneId:green}]}),/aktiv zon/);
 // Reclassify without fabricating GPS; partial edit keeps completed status.
 step('editTraining','a',undefined,{reviewHole:1,expectedRevision:e.revision,rows:[{checkId:e.rows[0].checkId,zoneId:fore}]});assert.equal(g.players.a.holes[0].score,450);assert.equal(g.players.a.holes[0].checks[1].manual,true);assert.equal(g.players.a.holes[0].checks[1].lat,undefined);
 for(let n=2;n<=9;n++)for(const uid of ['a','guest']){step('tee',uid,0);step('check',uid,150);step('lockPlayer',uid,undefined,{confirmGreen:true})}
 assert.equal(g.state,'complete');e=edit('a',1);const before=projection(g,'a').mine.total;step('editTraining','a',undefined,{reviewHole:1,expectedRevision:e.revision,rows:[]});assert.equal(projection(g,'a').mine.total,before-450);assert.equal(g.state,'complete');assert.equal(leaderboardRows(g).length,0);
 assert.throws(()=>step('undoTraining','a',undefined,{reviewHole:1,expectedRevision:edit('a',1).revision,checkId:'nope'}),/ändrats/);
});
test('training edits are forbidden in competitions, championships, converted rounds, and for another controller',()=>{
 const {cfg,g,step}=fixture(false,4,true,true);step('a','tee',0);step('a','check',40);const payload={playerId:'a',reviewHole:1,expectedRevision:0,rows:[]};const original=clone(g.players.a.holes[0]);
 for(const mode of ['competition','championship','training']){g.mode=mode;if(mode==='training')g.convertedFromCompetition={eventId:'event'};assert.throws(()=>apply(g,'a','editTraining',payload,50000,'no'),/endast.*träning/);assert.deepEqual(g.players.a.holes[0],original);assert.equal(projection(g,'a').mine.results[0].trainingEdit,undefined)}
 const train=newGroup('TRAIN','a','A','training',null,1000);joinGroup(train,'b','B');startGroup(train,cfg,null,[],1000);apply(train,'a','tee',{position:pos(0,4000)},4000,'tee');assert.throws(()=>apply(train,'b','editTraining',payload,5000,'edit'),/inte registrera/);
 assert.equal(projection(train,'b').controlled.some(p=>p.uid==='a'),false);
});

test('manual training: one GPS gate covers all owned players, no GPS stored and all subsequent holes auto-start',()=>{
 const cfg=cleanConfig({...clone(DEFAULT_CONFIG),enabled:true},42);
 const g=newGroup('DEMO','a','A','training',null,1000,'senior',560);
 g.members.push({uid:'guest',alias:'B',guest:true,controller:'a',tee:'senior',hcp:149});
 startGroup(g,cfg,null,[],1000,true);
 let now=1000,seq=0;const act=(op,data={})=>apply(g,'a',op,data,now+=3000,'test'+ ++seq);
 const tee=g.config.courses[COURSE].holes[0].tee,location=()=>({lat:tee.lat,lon:tee.lon,accuracy:2,capturedAt:now+3000});
 assert.throws(()=>act('registerPosition',{expectedStroke:1,zoneId:null}),/tee 1/);
 assert.throws(()=>act('checkInRound',{position:{...location(),lat:tee.lat+0.01}}),/utanför/);
 assert.throws(()=>act('checkInRound',{position:{...location(),accuracy:100}}),/noggrannhet/);
 assert.throws(()=>act('checkInRound',{position:{...location(),capturedAt:-100000}}),/gammal/);
 act('checkInRound',{position:location()});
 assert.equal(projection(g,'a').teeCheckedIn,true);
 assert.ok(projection(g,'a').controlled.every(p=>p.started));
 assert.ok(g.members.every(m=>!('lat' in g.players[m.uid].holes[0].checks[0])));
 assert.throws(()=>act('checkInRound',{position:location()}),/redan/);
 const first=g.config.courses[COURSE].holes[0],fairway=first.zones.find(z=>z.type==='fairway').id,green=first.zones.find(z=>z.type==='green').id;
 assert.throws(()=>act('check',{position:location()}),/Uppdatera/);
 assert.throws(()=>act('registerPosition',{playerId:'stranger',expectedStroke:1,zoneId:null}),/inte registrera/);
 assert.throws(()=>act('registerPosition',{expectedStroke:1,zoneId:'invalid'}),/aktiv zon/);
 act('registerPosition',{expectedStroke:1,zoneId:fairway});
 assert.equal(projection(g,'a').mine.preliminary,156);
 assert.throws(()=>act('registerPosition',{expectedStroke:1,zoneId:fairway}),/Slagnumret/);
 act('registerPosition',{expectedStroke:2,zoneId:green});
 assert.equal(g.hole,1);assert.equal(g.players.a.holes[0].score,531);
 act('registerPosition',{playerId:'guest',expectedStroke:1,zoneId:green});
 assert.equal(g.hole,2);
 const second=g.config.courses[COURSE].holes[1];
 act('registerPosition',{expectedStroke:1,zoneId:second.zones.find(z=>z.type==='green').id});
 assert.equal(g.players.a.holes[1].score,500);assert.equal(g.hole,2);
 assert.equal(leaderboardRows(g).length,0);
});
test('manual competition: independent markers receive entire hole only after lock, corrections recalculate, GPS bonus removed',()=>{
 const cfg=cleanConfig({...clone(DEFAULT_CONFIG),enabled:true},43);
 const event={id:'manual',name:'Manual',className:'Öppen',active:true,allowPair:true,mode:'competition',start:1,end:999999999};
 const g=newGroup('DEMO','a','A','competition',event.id,1000,'senior',560);joinGroup(g,'b','B','senior',0);
 startGroup(g,cfg,event,['a','b'],1000,true);
 let now=1000,seq=0;const act=(uid,op,data={})=>apply(g,uid,op,data,now+=3000,'test'+ ++seq);
 const h=g.config.courses[COURSE].holes[0];
 for(const uid of ['a','b'])act(uid,'checkInRound',{position:{lat:h.tee.lat,lon:h.tee.lon,accuracy:2,capturedAt:now+3000}});
 let fairway=h.zones.find(z=>z.type==='fairway').id,green=h.zones.find(z=>z.type==='green').id;
 act('a','registerPosition',{expectedStroke:1,zoneId:fairway});
 assert.equal(projection(g,'b').marker.summary,null);
 assert.throws(()=>act('a','editTraining',{reviewHole:1,rows:[],expectedRevision:0}),/träning/);
 act('a','registerPosition',{expectedStroke:2,zoneId:green});
 const view=projection(g,'b').marker;assert.equal(view.summary.total,531);assert.equal(view.summary.gpsBonusEligible,false);assert.equal(view.bestPosition,null);assert.ok(view.scoreTree.every(r=>r.choices.every(c=>c.distance===null)));
 assert.throws(()=>act('a','approve',{markerTarget:'a',confirmPosition:true}));
 act('b','adjustScore',{markerTarget:'a',confirmPosition:true,reason:'Missat slag',changes:[],insertions:[{afterStroke:0,zoneId:null}],fills:[]});
 assert.equal(g.players.a.holes[0].score,250);assert.equal(g.players.a.holes[0].gpsBonus,0);
 assert.equal(g.players.a.holes[0].checks.length,3); // originals preserved
 act('b','registerPosition',{expectedStroke:1,zoneId:green});
 assert.equal(g.hole,2);act('a','approve',{markerTarget:'b',reviewHole:1,confirmPosition:true});
 assert.equal(g.players.b.holes[0].score,500);
});

test('ordinary score: own phone only, completed holes only, independent score and atomic shared save',()=>{
 const {g,step}=fixture(false,null,true,true);
 g.members.find(m=>m.uid==='b').controller='a';
 g.players.a.holes[0].playerLocked=true;g.players.b.holes[0].playerLocked=true;
 const before=clone(g.players.a.holes[0]);
 const rows=[{playerId:'a',golfScore:5,golfGender:'m'},{playerId:'b',golfScore:'X',golfGender:'w'}];
 assert.throws(()=>step('c','saveGolfScore',undefined,{scoreHole:1,scores:rows}),/egna spelare/);
 assert.throws(()=>step('a','saveGolfScore',undefined,{scoreHole:2,scores:rows}),/Avsluta/);
 assert.throws(()=>step('a','saveGolfScore',undefined,{scoreHole:1,scores:[rows[0],{...rows[1],golfScore:0}]}),/1–33/);
 assert.equal(g.players.a.holes[0].golfScore,undefined);
 step('a','saveGolfScore',undefined,{scoreHole:1,scores:rows});
 assert.deepEqual(g.players.a.holes[0],{...before,golfScore:5});
 assert.equal(projection(g,'a').controlled[1].results[0].golfScore,'X');
 assert.equal(projection(g,'b').spectator.golfGender,'w');
 assert.equal(projection(g,'a').controlled[0].golfGender,'m');
 step('a','saveGolfScore',undefined,{scoreHole:1,scores:[{...rows[0],golfScore:null}]});
 assert.equal(projection(g,'a').mine.results[0].golfScore,null);
 assert.equal(g.players.a.holes[0].score,before.score);
});
