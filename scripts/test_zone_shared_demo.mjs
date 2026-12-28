import assert from 'node:assert/strict';
import {createDemo,move,subtotal,total,shotScore,pars,current,zones,editDemoHole,undoDemo} from '../dist/zone-shared-demo.js';
import {trainingPreview} from '../dist/zone-training-editor.js';
import {DEFAULT_CONFIG,COURSE,clone,cleanConfig,newGroup,addPlayer,startGroup,apply,projection,leaderboardRows,zoneScore,lookupZone} from '../functions/zone-core.js';
const config=cleanConfig({...clone(DEFAULT_CONFIG),enabled:true},12);
const rules={...config,parScoring:true,fairwayScoring:true,par3Fairway:true,hcpFairwayBonus:true};
// Compare each possible shot and HCP with authoritative rules.
for(let hole=1;hole<=9;hole++)for(const hcp of [-40,0,149,150,368,560])for(const zone of zones)for(let stroke=1;stroke<=24;stroke++){
 const serverHole=config.courses[COURSE].holes[hole-1];assert.equal(serverHole.par,pars[hole-1]);
 const z=serverHole.zones.find(z=>z.type===zone.id)||null;
 const expected=zoneScore(rules,serverHole,z,stroke,true,hcp),actual=shotScore(serverHole.par,hcp,zone.id,stroke);const preview=trainingPreview(Array.from({length:stroke},(_,i)=>({checkId:null,zoneId:i===stroke-1?z?.id??null:null})),{...rules,par:serverHole.par,hcp,zones:serverHole.zones}).rows.at(-1);assert.equal(preview.points,expected.points);assert.equal(preview.hcpBonus,expected.hcpBonus||0);
 for(const field of ['points','fairwayPoints','hcpBonus','bonus'])assert.equal(actual[field]||0,expected[field]||0,`${hole} ${hcp} ${zone.id} ${stroke} ${field}`);
}
const demo=createDemo(['Johan','Anna'],[120,560]);const live=newGroup('DEMO','a','Johan','training',null,1000,'senior',120);addPlayer(live,{uid:'guest-b',alias:'Anna',guest:true,controller:'a',tee:'senior',hcp:560});startGroup(live,config,null,['a','guest-b'],1000);
const ids=['a','guest-b'];let now=1000,req=0;
function act(id,op,zone){
 const hole=live.config.courses[COURSE].holes[live.hole-1],loc=op==='tee'?hole.tee:zone==='outside'?{lat:hole.tee.lat+0.002,lon:hole.tee.lon}:hole.zones.find(z=>z.type===zone),data={playerId:ids[id]};now+=3000;
 if(op==='tee'||op==='check'||op==='remeasure'){if(op!=='tee')assert.equal(lookupZone(hole,loc)?.type??'outside',zone);data.position={lat:loc.lat,lon:loc.lon,accuracy:2,capturedAt:now}}
 if(op==='confirmGreen')data.confirmGreen=true;
 apply(live,'a',{remeasure:'remeasureGreen',confirmGreen:'lockPlayer',finish:'lockPlayer'}[op]||op,data,now,String(++req));move(demo,id,op,zone);
 assert.equal(live.hole,demo.hole);assert.equal(live.state==='complete',demo.complete);
 const view=projection(live,'a');assert.equal(view.marking.length,0);
 for(let i=0;i<2;i++){const server=view.controlled.find(p=>p.uid===ids[i]);assert.equal(server.total,total(demo.players[i]));assert.equal(server.preliminary,subtotal(current(demo,i).checks));assert.deepEqual(server.results.map(r=>r.score),demo.players[i].holes.map(h=>h.score));}
}
assert.throws(()=>move(demo,1,'check','green'));
for(let i=1;i<=9;i++){
 act(0,'tee');act(1,'tee');act(0,'check','fairway');act(1,'check','fairway');
 assert.equal(subtotal(current(demo,0).checks),i===7||i===8?200:100);assert.equal(subtotal(current(demo,1).checks),i===7||i===8?312:156);
 act(1,'check','green');act(1,'remeasure','foregreen');act(0,'check','green');act(0,'confirmGreen');assert.equal(demo.hole,i);
 assert.throws(()=>move(demo,0,'check','fairway'));
 act(1,'check','green');act(1,'confirmGreen');assert.equal(demo.hole,Math.min(9,i+1));
}
assert.equal(demo.complete,true);assert.equal(leaderboardRows(live).length,0);
const event={id:'event',name:'Event',mode:'competition',className:'Öppen',active:true,allowPair:true,start:1,end:9999999999};
const competition=newGroup('DEMO','a','Johan','competition',event.id,1000,'senior',120);addPlayer(competition,{uid:'guest-b',alias:'Anna',guest:true,controller:'a',tee:'senior',hcp:560});assert.throws(()=>startGroup(competition,config,event,['a','guest-b'],1000),/oberoende/);
console.log('Shared-phone training simulation matches server points for all nine holes, 5,184 stroke/HCP/zone combinations, independent player switching, remeasurement, both-hole completion and no ranking.');

// Exercise the actual browser-side controls without a browser or external API.
const fakeElement=tag=>({tag,children:[],get firstChild(){return this.children[0]},textContent:'',open:false,hidden:false,style:{setProperty(){}},classList:{add(){}},listeners:{},attributes:{},append(...nodes){this.children.push(...nodes)},replaceChildren(...nodes){this.children=nodes},setAttribute(k,v){this.attributes[k]=v},removeAttribute(){},addEventListener(k,fn){this.listeners[k]=fn},showModal(){this.open=true},close(){this.open=false;this.listeners.close?.()},remove(){this.removed=true},reportValidity(){return true}});
const dom=Object.fromEntries(['game','gps-dialog','gps-options','gps-title','gps-desc','gps-cancel','settings','setup','reset','name-a','name-b','hcp-a','hcp-b','start-hole','map'].map(k=>[k,fakeElement(k)]));
Object.assign(dom['name-a'],{value:'Johan'});Object.assign(dom['name-b'],{value:'Anna'});Object.assign(dom['hcp-a'],{value:'12'});Object.assign(dom['hcp-b'],{value:'56'});Object.assign(dom['start-hole'],{value:'1'});
globalThis.document={getElementById:id=>dom[id],createElement:fakeElement,body:fakeElement('body')};globalThis.confirm=()=>true;
const oldSetTimeout=globalThis.setTimeout,oldClearTimeout=globalThis.clearTimeout;let nextTimer=0,timers=new Map();globalThis.setTimeout=fn=>{timers.set(++nextTimer,fn);return nextTimer};globalThis.clearTimeout=id=>timers.delete(id);
await import('../dist/zone-shared-demo.js?dom-test');
const flat=n=>[n,...n.children.flatMap(flat)],gameNodes=()=>flat(dom.game),findButton=text=>gameNodes().find(n=>n.tag==='button'&&n.textContent===text),click=text=>{const b=findButton(text);assert.ok(b,'Missing '+text);assert.equal(!!b.disabled,false);b.onclick()};
const shown=cls=>gameNodes().find(n=>n.className===cls)?.textContent;
function gps(z){click('📍 Registrera bollposition');assert.ok(dom['gps-dialog'].open);const b=dom['gps-options'].children.find(n=>n.children[0].textContent===z);assert.ok(b);b.onclick();assert.ok(gameNodes().some(n=>n.tag==='progress'));assert.ok(gameNodes().find(n=>n.className==='player-options').children.every(b=>b.disabled));const fn=[...timers.values()][0];timers.clear();fn();}
assert.equal(shown('current-player'),'Johan');click('Checka in vid tee');gps('Fairway');assert.equal(shown('big-number'),'100');click('Anna · Gäst');assert.equal(shown('big-number'),'0');click('Checka in vid tee');gps('Fairway');assert.equal(shown('big-number'),'156');gps('Green');click('Ja, på green');assert.equal(shown('waiting'),'Hål klart · väntar på bollen');click('Byt till Johan');assert.equal(shown('big-number'),'100');gps('Green');click('Ja, på green');assert.ok(gameNodes().some(n=>n.textContent==='Hål 2 av 9 · Par 3'));assert.ok(gameNodes().some(n=>n.textContent==='531 p'));assert.ok(gameNodes().some(n=>n.textContent==='475 p'));
// Edit Anna's saved hole without changing Johan's current player or score.
const editAnna=gameNodes().find(n=>n.attributes['aria-label']==='Redigera hål 1 för Anna');assert.ok(editAnna);editAnna.onclick();const dlg=document.body.children.at(-1);assert.ok(dlg.open);const inDialog=()=>flat(dlg),dialogBtn=text=>inDialog().find(n=>n.tag==='button'&&n.textContent===text);
assert.ok(dialogBtn('Spara 531 poäng'));dialogBtn('Ta bort').onclick();assert.ok(dialogBtn('Spara 500 poäng'));dialogBtn('Spara 500 poäng').onclick();assert.equal(dlg.open,false);assert.equal(shown('current-player'),'Johan');assert.ok(gameNodes().some(n=>n.textContent==='500 p'));assert.ok(gameNodes().some(n=>n.textContent==='475 p'));
click('Checka in vid tee');gps('Fairway');click('↶ Ångra senaste registreringen');assert.equal(shown('big-number'),'0');
click('📍 Registrera bollposition');dom['gps-options'].children[0].onclick();assert.equal(timers.size,1);dom.reset.onclick();assert.equal(timers.size,0);assert.equal(shown('big-number'),'0');assert.ok(findButton('Checka in vid tee'));assert.ok(!findButton('Anna · Gäst').disabled);
globalThis.setTimeout=oldSetTimeout;globalThis.clearTimeout=oldClearTimeout;delete globalThis.document;delete globalThis.confirm;
console.log('Demo controls: player identity, separate check-ins, simulated GPS dialog, locked player, both-holes advance, scorecard, editing previous hole, undo, cancellation of pending GPS.');
