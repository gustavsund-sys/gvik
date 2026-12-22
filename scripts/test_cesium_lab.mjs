import vm from 'node:vm';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {webcrypto} from 'node:crypto';
const file=f=>readFileSync(new URL('../dist/'+f,import.meta.url),'utf8');
const storage=new Map([['gvik-rounds-v1','production']]);
function make(course="gustavsvik",shareOptions={}){
 const elements=new Map(), listeners={},downloads=[],shared=[];let updateView,updateHeader,confirmResult=false,confirmCount=0;
 const classes=new Set(["user-mode"]);
 const body={classList:{contains:c=>classes.has(c),toggle(c,force){const on=force??!classes.has(c);if(on)classes.add(c);else classes.delete(c);return on}}};
 const el=id=>{if(!elements.has(id))elements.set(id,{textContent:'',value:'',attrs:{},setAttribute(k,v){this.attrs[k]=v},hidden:false,classList:{toggle(){}},open:false,html:'',set innerHTML(x){this.html=x},get innerHTML(){return this.html},showModal(){this.open=true},close(){this.open=false},replaceChildren(...opts){this.value=opts[0]?.value},addEventListener(k,f){listeners[k]=f},querySelector(){return {textContent:'',disabled:false}}});return elements.get(id)};
 const state={view:'1'};
 const env=vm.createContext({confirm(){confirmCount++;return confirmResult},window:null,globalThis:null,courseMeta:{id:course},state,crypto:webcrypto,location:{search:'?test',href:'http://localhost/?test'},sessionStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)},localStorage:{},navigator:{onLine:false,...(shareOptions.enabled?{canShare(payload){return shareOptions.canShare!==false&&payload.files[0].type==='image/png'},async share(payload){shared.push(payload);if(shareOptions.cancel)throw Object.assign(new Error('cancel'),{name:'AbortError'});if(shareOptions.error)throw new Error('share failed')}}:{})},URLSearchParams,URL,Blob,File,atob,setTimeout(fn){fn()},Option:function(label,value){this.value=value},MutationObserver:class{constructor(cb){this.cb=cb}observe(target){if(target===body)updateHeader=this.cb;else updateView=this.cb}},setInterval(){},document:{body,createElement(tag){if(tag==='canvas')return {getContext(){return {fillRect(){},fillText(){}}},toDataURL(){return 'data:image/png;base64,iVBORw0KGgo='}};return {click(){downloads.push(this.download)}}},getElementById:id=>id==='score-many'&&!el('score-content').html.includes('id="score-many"')?null:el(id),querySelector(q){return {disabled:false,click(){state.view=q.match(/"(\d+)"/)?.[1]}}}},addEventListener(){},console});
 env.window=env;env.globalThis=env;
 vm.runInContext(file('score-engine.js'),env);env.localStorage=env.sessionStorage;env.navigator.onLine=true;
 const app=file('test/app.js');
 vm.runInContext(app.slice(app.indexOf('const store ='),app.indexOf('const courseRegistry')),env);
 vm.runInContext(file('test/score-ui.js'),env);
 const click=action=>listeners.click({target:{closest:()=>({dataset:{action}})}});
 const submit=id=>listeners.submit({preventDefault(){},target:{id}});
 return {el,state,click,submit,classes,downloads,shared,confirm(v){confirmResult=v},confirmCount:()=>confirmCount,view(v){state.view=String(v);updateView()},builder(on){body.classList.toggle("builder-mode",on);body.classList.toggle("user-mode",!on);updateHeader()}};
}
let t=make();assert.equal(t.classes.has('header-collapsed'),false);t.el('header-menu-toggle').onclick();assert.equal(t.classes.has('header-collapsed'),true);t.el('header-menu-toggle').onclick();assert.equal(t.classes.has('header-collapsed'),false);assert.equal(t.el('round-menu').textContent,'Starta runda');assert.equal(t.el('score-counter').hidden,true);t.el('round-menu').onclick();await t.click('start');t.el('score-hcp').value='18,4';t.el('score-tee').value='54';await t.submit('score-start');
const saved=()=>JSON.parse(storage.get('gvik-lab:gvik-rounds-v1'));
const code=saved().active.gustavsvik;assert.match(code,/^[0-9A-HJKMNP-TV-Z]{6}$/);
assert.match(t.el('score-content').html,/Testrond/);
assert.doesNotMatch(t.el('score-content').html,/data-action="copy"/);
assert.equal(t.classes.has('header-collapsed'),true);
assert.equal(t.el('header-menu-toggle').attrs['aria-expanded'],'false');
t.el('header-menu-toggle').onclick();
assert.equal(t.classes.has('header-collapsed'),false);
assert.equal(t.el('header-menu-toggle').attrs['aria-expanded'],'true');
assert.equal(t.el('round-menu').textContent,'Scorekort');assert.equal(t.el('score-counter').hidden,false);assert.equal(t.el('score-counter-label').textContent,'Registrera score');assert.equal(t.el('score-counter-hole').textContent,'Hål 1');assert.equal(t.el('round-menu').hidden,true);assert.equal(t.el('score-card-button').hidden,false);assert.equal(t.el('score-actions').hidden,false);
await t.click('resume');
assert.match(t.el('score-content').html,/data-action="step-prev"[^>]*disabled/);
assert.doesNotMatch(t.el('score-content').html,/score-number/);
await t.click('step-prev');assert.equal(t.state.view,'1');
await t.click('num-5');await t.click('step-next');
assert.equal(t.state.view,'1');assert.equal(t.confirmCount(),1);
assert.equal(saved().rounds[code].r.s[0],'-');
t.confirm(true);await t.click('step-next');assert.equal(t.state.view,'2');assert.equal(saved().rounds[code].r.s[0],'-');
await t.click('step-prev');assert.equal(t.state.view,'1');
await t.click('num-5');await t.click('save');
assert.equal(saved().rounds[code].r.s[0],'5');assert.equal(t.classes.has('header-collapsed'),false);assert.equal(t.el('score-counter-label').textContent,'5 slag · 2 p');assert.match(t.el('score-content').html,/2 poäng/);
await t.click('next');assert.equal(t.state.view,'2');await t.click('pick');await t.click('save');assert.equal(saved().rounds[code].r.s[1],'X');
await t.click('step-prev');assert.equal(t.state.view,'1');assert.match(t.el('score-content').html,/class="selected" data-action="num-5"/);
await t.click('step-next');assert.equal(t.state.view,'2');assert.match(t.el('score-content').html,/class="selected" data-action="pick"/);
t.view(18);t.el('score-counter').onclick();assert.match(t.el('score-content').html,/data-action="step-next"[^>]*disabled/);
await t.click('step-next');assert.equal(t.state.view,'18');assert.equal(t.el('score-counter-hole').textContent,'Hål 18');
t.el('score-card-button').onclick();assert.match(t.el('score-content').html,/2\/18/);
assert.equal(storage.get('gvik-rounds-v1'),'production');
assert(!file('test/courses-readonly.js').match(/runTransaction|setDoc|updateDoc|deleteDoc|signIn|saveRound/));
assert(!file('test/score-ui.js').includes('firebase-data'));
assert.equal(file('test/index.html').replaceAll('@1.148.1','@1.133.0'),file('test/baseline.html'));
console.log('Isolated rounds, score, engine comparison pages passed');
for (const baseline of [false,true]) {
  const elements={}, scene={globe:{tilesLoaded:true},postRender:{addEventListener(fn){scene.frame=fn}},renderError:{addEventListener(){}}};
  const panel={setAttribute(){},querySelector(q){return elements[q]??={setAttribute(){}}}};
  let tick,destination;
  const performance={now:()=>2350};
  const version=baseline?'1.133':'1.148.1';
  const env={window:{Cesium:{VERSION:version}},state:{ready:true,imagery:true,view:'7'},viewer:{scene},
    URL,performance,document:{createElement(tag){
      assert.equal(tag,'div','The hole menu hides aside elements in player mode');
      return panel;
    },body:{append(node){assert.equal(node.id,'lab-panel')}}},
    location:{href:'https://example.org/gvik/test/'+(baseline?'baseline.html':'')+'?course=mosjobanan',
      pathname:baseline?'/gvik/test/baseline.html':'/gvik/test/',search:'?course=mosjobanan',assign(url){destination=new URL(url)}},
    setInterval(fn){tick=fn}};
  vm.runInNewContext(file('test/panel.js'),env);
  assert.match(panel.innerHTML,/<div id="lab-values" hidden>/);
  elements['#lab-values']={hidden:true};
  elements['#lab-toggle'].onclick();
  assert.equal(elements['#lab-values'].hidden,false);
  assert.equal(elements['#lab-arrow'].textContent,'−');
  elements['#lab-toggle'].onclick();
  assert.equal(elements['#lab-values'].hidden,true);
  assert.equal(elements['#lab-arrow'].textContent,'+');
  assert.equal(elements['#lab-version'].textContent,version);
  assert.equal(elements['#lab-memory'].hidden,true);
  for(let i=0;i<=60;i++){performance.now=()=>2350+i*1000/60;scene.frame()}
  tick();
  assert.equal(elements['#lab-rate'].textContent,'60 FPS');
  assert.equal(elements['#lab-start'].textContent,'2,35 s');
  performance.now=()=>4100;tick();assert.equal(elements['#lab-rate'].textContent,'Vila');
  elements['#lab-switch'].onclick();
  assert.equal(destination.pathname,baseline?'/gvik/test/':'/gvik/test/baseline.html');
  assert.equal(destination.search,'?course=mosjobanan&compareHole=7');
}
console.log('Simulated postRender FPS, idle, load timing and switch on same hole passed');
