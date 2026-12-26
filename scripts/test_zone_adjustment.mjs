import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const read=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8');
const page=read('dist/zone-page.js'),server=read('functions/index.js'),html=read('dist/zonegolf.html');
assert.match(server,/signalRound\(tx,g,d.requestId,now,op==='approve'\?'score-approved':'score-adjusted',new Set\(\[target.uid,controller\(target\)\]\)\)/);
assert.match(html,/id="score-adjustment-notice".*aria-live="polite"/);
const node=(tag,text,cls)=>({tag,textContent:text,cls,children:[],append(...nodes){this.children.push(...nodes)},replaceChildren(){this.children=[]},setAttribute(){},focus(){},hidden:false});
const actions=[];
const env=vm.createContext({h:node,button:(text,fn,cls)=>({...node('button',text,cls),fn}),group:{code:'TEST',mode:'competition',hole:1,par:5,parScoring:true,fairwayScoring:true,unifiedFairway:true},playerName:p=>p.alias,action:(op,data)=>actions.push({op,data}),confirm:()=>true,requestReason:()=>null});
vm.runInContext(page.slice(page.indexOf('const holeReviewDrafts='),page.indexOf('let currentMap=')),env);
const zones=[{zoneId:'fairway',zone:'Fairway',base:200,zoneType:'fairway'},{zoneId:'foregreen',zone:'Foregreen',base:450,zoneType:'foregreen'},{zoneId:'green',zone:'Green',base:500,zoneType:'green'}];
const row={uid:'a',alias:'Johan',status:'verify',canAdjust:true,canApprove:true,maxScore:950,reviewRules:{zones,multipliers:[0,100,75,50,30,20,10]},summary:{postHoleReview:true,strokes:2,checkins:3,total:950,best:{stroke:2,zone:'Green',points:750}},flags:[],history:[],scoreTree:[
 {stroke:1,kind:'stroke',checkId:'a1',zoneId:'fairway',zone:'Fairway',points:200,fairwayPoints:200,choices:[{...zones[0],points:200},{...zones[2],points:750,bonus:250}]},
 {stroke:2,kind:'stroke',checkId:'a2',zoneId:'green',zone:'Green',points:750,bonus:250,choices:[{...zones[2],points:750,bonus:250},{...zones[1],points:450,distance:20}]}]};
const box=node('div');env.summary(box,row,'marker');
const flatten=n=>[n,...n.children.flatMap(flatten)];const nodes=()=>flatten(box);
assert.ok(nodes().some(n=>n.textContent==='Godkänn 950 poäng för Johan'));
assert.ok(nodes().some(n=>n.textContent==='+250 p greenbonus'));
nodes().filter(n=>n.textContent==='Ändra zon')[1].fn();
nodes().find(n=>n.tag==='button'&&n.children.some(c=>c.textContent==='450 p')).fn();
assert.ok(nodes().some(n=>n.textContent==='Godkänn 650 poäng för Johan'));
nodes().find(n=>n.textContent==='Godkänn 650 poäng för Johan').fn();
assert.equal(actions[0].op,'adjustScore');assert.equal(actions[0].data.changes[0].zoneId,'foregreen');assert.equal(actions[0].data.changes[0].checkId,'a2');assert.equal(actions[0].data.score,undefined);
assert.ok(!nodes().some(n=>n.tag==='input'));
env.group.mode='championship';const champ=node('div');env.summary(champ,{...row,canAdjust:false},'marker');assert.ok(!flatten(champ).some(n=>n.textContent==='Ändra zon'));
console.log('Marker zone tree, bonus, dynamic total, role restriction and targeted push verified.');
