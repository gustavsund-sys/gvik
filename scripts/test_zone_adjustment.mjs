import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const read=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8');
const page=read('dist/zone-page.js'),server=read('functions/index.js'),html=read('dist/zonegolf.html');
assert.match(server,/if\(op==='adjustScore'\|\|op==='reviseScore'\)\{[\s\S]*?signalRound\(tx,g,d.requestId,now,'score-adjusted',new Set\(\[target.uid,controller\(target\)\]\)\)/);
assert.match(html,/id="score-adjustment-notice".*aria-live="polite"/);
const node=(tag,text,cls)=>({tag,textContent:text,cls,children:[],append(...nodes){this.children.push(...nodes)},replaceChildren(){this.children=[]},setAttribute(){},focus(){},hidden:false});
const actions=[];
const env=vm.createContext({h:node,button:(text,fn,cls)=>({...node('button',text,cls),fn}),group:{mode:'competition',hole:1,par:5},playerName:p=>p.alias,action:(op,data)=>actions.push({op,data}),confirm:()=>true,requestReason:()=>null});
vm.runInContext(page.slice(page.indexOf('function summary('),page.indexOf('let currentMap=')),env);
const row={uid:'a',alias:'Johan',status:'verify',canAdjust:true,canApprove:true,maxScore:750,summary:{strokes:2,checkins:3,best:{stroke:2,zone:'Green',points:750}},flags:[],history:[],scoreTree:[
 {stroke:1,checkId:'a1',zoneId:'short',zone:'Kort',points:100,choices:[{zoneId:'short',zone:'Kort',points:100},{zoneId:'green',zone:'Green',points:750,bonus:250}]},
 {stroke:2,checkId:'a2',zoneId:'green',zone:'Green',points:750,bonus:250,choices:[{zoneId:'green',zone:'Green',points:750,bonus:250},{zoneId:'short',zone:'Kort',points:75,distance:20}]}]};
const box=node('div');env.summary(box,row,'marker');
const flatten=n=>[n,...n.children.flatMap(flatten)];const nodes=()=>flatten(box);
assert.ok(nodes().some(n=>n.textContent==='Godkänn 750 poäng för Johan'));
assert.ok(nodes().some(n=>n.textContent==='+250 p greenbonus'));
nodes().filter(n=>n.textContent==='Ändra zon')[1].fn();
nodes().find(n=>n.tag==='button'&&n.children.some(c=>c.textContent==='75 p')).fn();
assert.ok(nodes().some(n=>n.textContent==='Godkänn 100 poäng för Johan'));
nodes().find(n=>n.textContent==='Godkänn 100 poäng för Johan').fn();
assert.equal(actions[0].op,'adjustScore');assert.equal(actions[0].data.changes[0].zoneId,'short');assert.equal(actions[0].data.changes[0].checkId,'a2');assert.equal(actions[0].data.score,undefined);
assert.ok(!nodes().some(n=>n.tag==='input'));
env.group.mode='championship';const champ=node('div');env.summary(champ,{...row,canAdjust:false},'marker');assert.ok(!flatten(champ).some(n=>n.textContent==='Ändra zon'));
console.log('Marker zone tree, bonus, dynamic total, role restriction and targeted push verified.');
