import vm from 'node:vm';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {webcrypto} from 'node:crypto';
const file=f=>readFileSync(new URL('../dist/'+f,import.meta.url),'utf8');
const storage=new Map();
function make(){
 const elements=new Map(), listeners={};
 const el=id=>{if(!elements.has(id))elements.set(id,{textContent:'',value:'',open:false,html:'',set innerHTML(x){this.html=x},get innerHTML(){return this.html},showModal(){this.open=true},close(){this.open=false},replaceChildren(...opts){this.value=opts[0]?.value},addEventListener(k,f){listeners[k]=f},querySelector(){return {textContent:'',disabled:false}}});return elements.get(id)};
 const state={view:'1'};
 const env=vm.createContext({window:null,globalThis:null,courseMeta:{id:'gustavsvik'},state,crypto:webcrypto,location:{search:'?test',href:'http://localhost/?test'},sessionStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)},localStorage:{},navigator:{onLine:false},URLSearchParams,URL,Option:function(label,value){this.value=value},MutationObserver:class{observe(){}},setInterval(){},document:{getElementById:id=>id==='score-many'&&!el('score-content').html.includes('id="score-many"')?null:el(id),querySelector(q){return {disabled:false,click(){state.view=q.match(/"(\d+)"/)?.[1]}}}},addEventListener(){},console});
 env.window=env;env.globalThis=env;
 vm.runInContext(file('score-engine.js'),env);vm.runInContext(file('score-ui.js'),env);
 const click=action=>listeners.click({target:{closest:()=>({dataset:{action}})}});
 const submit=id=>listeners.submit({preventDefault(){},target:{id}});
 return {el,state,click,submit};
}
let t=make();t.el('score-counter').onclick();await t.click('start');t.el('score-hcp').value='18,4';t.el('score-tee').value='54';await t.submit('score-start');
const saved=()=>JSON.parse(storage.get('gvik-rounds-v1'));
const code=saved().active.gustavsvik;assert.match(code,/^[0-9A-HJKMNP-TV-Z]{20}$/);
assert.match(t.el('score-content').html,/Din rundkod/);
await t.click('resume');await t.click('num-5');await t.click('save');
assert.equal(saved().rounds[code].r.s[0],'5');assert.match(t.el('score-content').html,/2 poäng/);
await t.click('next');assert.equal(t.state.view,'2');await t.click('pick');await t.click('save');assert.equal(saved().rounds[code].r.s[1],'X');
await t.click('card');assert.match(t.el('score-content').html,/2\/18/);
t=make();t.el('score-counter').onclick();assert.match(t.el('score-content').html,/score-number">5/);
await t.click('num-4');await t.click('save');assert.equal(saved().rounds[code].r.s[0],'4');assert.match(t.el('score-content').html,/3 poäng/);
console.log('Score UI start, code, score, next, picked up, scorecard, reload and edit passed');
