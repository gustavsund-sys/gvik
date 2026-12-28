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
const demo=createDemo(['Johan','Anna'],[120,560]);const live=newGroup('DEMO','a','Johan','training',null,1000,'senior',120);addPlayer(live,{uid:'guest-b',alias:'Anna',guest:true,controller:'a',tee:'senior',hcp:560});startGroup(live,config,null,['a','guest-b'],1000,true);
const ids=['a','guest-b'];let now=1000,req=0;
function act(id,op,zone){
 const hole=live.config.courses[COURSE].holes[live.hole-1],data={playerId:ids[id]};now+=3000;
 if(op==='checkInRound')data.position={lat:hole.tee.lat,lon:hole.tee.lon,accuracy:2,capturedAt:now};
 if(op==='registerPosition'){data.expectedStroke=current(demo,id).checks.length+1;data.zoneId=hole.zones.find(z=>z.type===zone)?.id??null;}
 apply(live,'a',op==='finish'?'lockPlayer':op,data,now,String(++req));move(demo,id,op,zone);
 assert.equal(live.hole,demo.hole);assert.equal(live.state==='complete',demo.complete);
 const view=projection(live,'a');assert.equal(view.marking.length,0);
 for(let i=0;i<2;i++){const server=view.controlled.find(p=>p.uid===ids[i]);assert.equal(server.total,total(demo.players[i]));assert.equal(server.preliminary,subtotal(current(demo,i).checks));assert.deepEqual(server.results.map(r=>r.score),demo.players[i].holes.map(h=>h.score));}
}
assert.throws(()=>move(demo,1,'registerPosition','green'));
act(0,'checkInRound');assert.ok(demo.players.every(p=>current(demo,p.id).started));
assert.throws(()=>move(demo,1,'checkInRound'));
for(let i=1;i<=9;i++){
 act(0,'registerPosition','fairway');act(1,'registerPosition','fairway');
 assert.equal(subtotal(current(demo,0).checks),i===7||i===8?200:100);assert.equal(subtotal(current(demo,1).checks),i===7||i===8?312:156);
 act(1,'registerPosition','foregreen');act(0,'registerPosition','green');assert.equal(demo.hole,i);
 assert.throws(()=>move(demo,0,'registerPosition','fairway'));
 act(1,'registerPosition','green');assert.equal(demo.hole,Math.min(9,i+1));
}
assert.equal(demo.complete,true);assert.equal(leaderboardRows(live).length,0);
const event={id:'event',name:'Event',mode:'competition',className:'Öppen',active:true,allowPair:true,start:1,end:9999999999};
const competition=newGroup('DEMO','a','Johan','competition',event.id,1000,'senior',120);addPlayer(competition,{uid:'guest-b',alias:'Anna',guest:true,controller:'a',tee:'senior',hcp:560});assert.throws(()=>startGroup(competition,config,event,['a','guest-b'],1000),/oberoende/);
console.log('Shared-phone training simulation matches server points for all nine holes, 5,184 stroke/HCP/zone combinations, independent player switching, one GPS check-in, both-hole completion and no ranking.');

// Exercise the actual browser-side controls without a browser or external API.
const fakeElement=tag=>({tag,children:[],get firstChild(){return this.children[0]},textContent:'',open:false,hidden:false,style:{setProperty(){}},classList:{add(){},toggle(){}},listeners:{},attributes:{},append(...nodes){this.children.push(...nodes)},replaceChildren(...nodes){this.children=nodes},setAttribute(k,v){this.attributes[k]=v},removeAttribute(){},addEventListener(k,fn){this.listeners[k]=fn},showModal(){this.open=true},close(){this.open=false;this.listeners.close?.()},remove(){this.removed=true},reportValidity(){return true}});
const dom=Object.fromEntries(['game','gps-dialog','gps-options','gps-title','gps-desc','gps-cancel','settings','setup','reset','name-a','name-b','hcp-a','hcp-b','start-hole','map','map-status'].map(k=>[k,fakeElement(k)]));
Object.assign(dom['name-a'],{value:'Johan'});Object.assign(dom['name-b'],{value:'Anna'});Object.assign(dom['hcp-a'],{value:'12'});Object.assign(dom['hcp-b'],{value:'56'});Object.assign(dom['start-hole'],{value:'1'});
const mapMessages=[],mapListeners={},mapWindow={postMessage(data,origin){mapMessages.push({data,origin})}};
let draftReads=0;const oldFetch=globalThis.fetch;
globalThis.fetch=async url=>{assert.equal(url,'zone-draft.json?v=5');draftReads++;return {ok:true,json:async()=>({holes:[1,2].map(number=>({number,tee:{lon:15.2,lat:59.2},zones:[{id:'zone-'+number}]}))})}};
globalThis.window={addEventListener(type,listener){mapListeners[type]=listener}};
globalThis.location={origin:'https://demo.test'};
globalThis.document={getElementById:id=>dom[id],createElement:tag=>Object.assign(fakeElement(tag),tag==='iframe'?{contentWindow:mapWindow}:{}),body:fakeElement('body')};globalThis.confirm=()=>true;

const {playerSwitchRow}=await import('../dist/zone-hole-transition.js');
const four=['A','B','C','D'].map((name,id)=>({name,id,locked:id===3}));let switched=null;
assert.equal(playerSwitchRow([four[0]],0,()=>{}),null);
const quickRow=playerSwitchRow(four,0,id=>switched=id);
assert.deepEqual(quickRow.children.map(n=>n.textContent),['Byt till:','B','C','D ✓']);
quickRow.children[2].onclick();assert.equal(switched,2);
assert.equal(quickRow.children[3].attributes['aria-label'],'Byt till D (hål klart)');

const oldSetTimeout=globalThis.setTimeout,oldClearTimeout=globalThis.clearTimeout;let nextTimer=0,timers=new Map();globalThis.setTimeout=fn=>{timers.set(++nextTimer,fn);return nextTimer};globalThis.clearTimeout=id=>timers.delete(id);
await import('../dist/zone-shared-demo.js?dom-test');
const flat=n=>[n,...n.children.flatMap(flat)],gameNodes=()=>flat(dom.game),findButton=text=>gameNodes().find(n=>n.tag==='button'&&n.textContent===text),click=text=>{const b=findButton(text);assert.ok(b,'Missing '+text);assert.equal(!!b.disabled,false);b.onclick()};
const shown=cls=>gameNodes().find(n=>n.className===cls)?.textContent;
function pick(z){const b=gameNodes().find(n=>n.tag==='button'&&n.textContent.startsWith('Registrera slag '));assert.ok(b);b.onclick();const dlg=document.body.children.at(-1);assert.ok(dlg.open);const zone=flat(dlg).find(n=>n.tag==='button'&&n.children[0]?.textContent===z);assert.ok(zone);zone.onclick();assert.equal(dlg.open,false);}
assert.equal(draftReads,0);assert.equal(dom.map.children.length,0);
click('Visa målzoner på kartan');await new Promise(resolve=>setImmediate(resolve));
const frame=dom.map.children.find(n=>n.tag==='iframe');assert.ok(frame);assert.equal(frame.src,'./?course=pay-and-play&zone-map=1&zone-play=1');assert.equal(draftReads,1);
mapListeners.message({origin:'https://untrusted.test',source:mapWindow,data:{type:'zone-map-ready'}});const beforeReady=mapMessages.length;
mapListeners.message({origin:location.origin,source:mapWindow,data:{type:'zone-map-ready'}});assert.equal(mapMessages.length,beforeReady+1);assert.equal(mapMessages.at(-1).data.hole,1);assert.equal(mapMessages.at(-1).data.teeLabel,'Seniortee');
assert.equal(shown('current-player'),'Johan');assert.ok(!gameNodes().some(n=>n.className==='player-options'));click('Anna');assert.equal(shown('current-player'),'Anna');click('Checka in alla vid tee 1');assert.ok(findButton('Registrera slag 1 (Hål 1) · Anna'));click('Johan');assert.ok(findButton('Registrera slag 1 (Hål 1) · Johan'));pick('Fairway');assert.equal(shown('big-number'),'100');assert.ok(gameNodes().some(n=>n.className==='shot-player-switch'));click('Anna');assert.equal(shown('big-number'),'0');assert.ok(findButton('Registrera slag 1 (Hål 1) · Anna'));pick('Fairway');assert.equal(shown('big-number'),'156');pick('Green');assert.equal(shown('waiting'),'Hål klart · väntar på bollen');click('Johan');assert.equal(shown('big-number'),'100');pick('Green');assert.ok(findButton('Gå vidare till hål 2 →'));assert.ok(!gameNodes().some(n=>n.tag==='button'&&n.textContent.startsWith('Registrera slag ')));assert.ok(gameNodes().some(n=>n.textContent==='✓ Hål 1 klart'));assert.ok(gameNodes().some(n=>n.textContent==='531 p'));assert.ok(gameNodes().some(n=>n.textContent==='475 p'));click('Registrera score');
const golfDialog=document.body.children.at(-1),cards=golfDialog.children.filter(n=>n.className==='golf-editor-player');
assert.equal(cards.length,2);
for(const [card,score] of [[cards[0],'4'],[cards[1],'5']]){const k=flat(card).find(n=>n.tag==='button'&&n.textContent===score);assert.ok(k);k.onclick();}
flat(golfDialog).find(n=>n.tag==='button'&&n.textContent==='Spara score').onclick();
assert.equal(golfDialog.open,false);assert.ok(findButton('Ändra score'));assert.ok(gameNodes().some(n=>n.textContent==='Scorekort · Poängbogey'));assert.ok(gameNodes().some(n=>n.textContent.startsWith('4 slag · ')));assert.ok(gameNodes().some(n=>n.textContent.startsWith('5 slag · ')));
assert.equal(dom.map.hidden,true);click('Gå vidare till hål 2 →');assert.ok(findButton('Registrera slag 1 (Hål 2) · Johan'));
assert.equal(dom.map.hidden,false);assert.equal(mapMessages.at(-1).data.hole,2);assert.equal(mapMessages.at(-1).data.zones[0].id,'zone-2');assert.equal(draftReads,1);assert.equal(dom.map.children.filter(n=>n.tag==='iframe').length,1);
click('Dölj kartan');assert.equal(dom.map.hidden,true);click('Visa målzoner på kartan');assert.equal(dom.map.hidden,false);assert.equal(draftReads,1);
// Edit Anna's saved hole without changing Johan's current player or score.
const editAnna=gameNodes().find(n=>n.attributes['aria-label']==='Redigera hål 1 för Anna');assert.ok(editAnna);editAnna.onclick();const dlg=document.body.children.at(-1);assert.ok(dlg.open);const inDialog=()=>flat(dlg),dialogBtn=text=>inDialog().find(n=>n.tag==='button'&&n.textContent===text);
assert.ok(dialogBtn('Spara 531 poäng'));dialogBtn('Ta bort').onclick();assert.ok(dialogBtn('Spara 500 poäng'));dialogBtn('Spara 500 poäng').onclick();assert.equal(dlg.open,false);assert.equal(shown('current-player'),'Johan');assert.ok(gameNodes().some(n=>n.textContent==='500 p'));assert.ok(gameNodes().some(n=>n.textContent==='475 p'));
pick('Fairway');click('↶ Ångra senaste registreringen');assert.equal(shown('big-number'),'0');
assert.ok(findButton('Anna'));click('Anna');assert.ok(findButton('Registrera slag 1 (Hål 2) · Anna'));click('Johan');click('Registrera slag 1 (Hål 2) · Johan');const cancel=document.body.children.at(-1);assert.ok(cancel.open);cancel.close();assert.equal(shown('big-number'),'0');dom.reset.onclick();assert.ok(findButton('Checka in alla vid tee 1'));assert.ok(!findButton('Anna').disabled);assert.ok(!gameNodes().some(n=>n.className==='player-options'));
globalThis.setTimeout=oldSetTimeout;globalThis.clearTimeout=oldClearTimeout;delete globalThis.document;delete globalThis.confirm;delete globalThis.window;delete globalThis.location;globalThis.fetch=oldFetch;
console.log('Demo controls: player identity, one shared tee check-in, manual zone picker, locked player, explicit next-hole acknowledgement, scorecard, editing previous hole, undo, cancel without recording.');
