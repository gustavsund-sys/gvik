import vm from 'node:vm';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {webcrypto} from 'node:crypto';
const file=f=>readFileSync(new URL('../dist/'+f,import.meta.url),'utf8');
const storage=new Map();
function make(course="gustavsvik",shareOptions={}){
 const elements=new Map(), listeners={},downloads=[],shared=[];let updateView,updateHeader,confirmResult=false,confirmCount=0;
 const classes=new Set(["user-mode"]);
 const body={classList:{contains:c=>classes.has(c),toggle(c,force){const on=force??!classes.has(c);if(on)classes.add(c);else classes.delete(c);return on}}};
 const el=id=>{if(!elements.has(id))elements.set(id,{textContent:'',value:'',attrs:{},setAttribute(k,v){this.attrs[k]=v},hidden:false,classList:{toggle(){}},open:false,html:'',set innerHTML(x){this.html=x},get innerHTML(){return this.html},showModal(){this.open=true},close(){this.open=false},replaceChildren(...opts){this.value=opts[0]?.value},addEventListener(k,f){listeners[k]=f},querySelector(){return {textContent:'',disabled:false}}});return elements.get(id)};
 const state={view:'1'};
 const env=vm.createContext({confirm(){confirmCount++;return confirmResult},window:null,globalThis:null,courseMeta:{id:course},state,crypto:webcrypto,history:{replaceState(){}},location:{hash:shareOptions.fromHome?'#scorekort':'',pathname:'/',search:'?test',href:'http://localhost/?test'},sessionStorage:{removeItem:k=>storage.delete(k),getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)},localStorage:{},navigator:{onLine:false,...(shareOptions.enabled?{canShare(payload){return shareOptions.canShare!==false&&payload.files[0].type==='image/png'},async share(payload){shared.push(payload);if(shareOptions.cancel)throw Object.assign(new Error('cancel'),{name:'AbortError'});if(shareOptions.error)throw new Error('share failed')}}:{})},URLSearchParams,URL,Blob,File,atob,setTimeout(fn){fn()},Option:function(label,value){this.value=value},MutationObserver:class{constructor(cb){this.cb=cb}observe(target){if(target===body)updateHeader=this.cb;else updateView=this.cb}},setInterval(){},document:{body,createElement(tag){if(tag==='canvas')return {getContext(){return {fillRect(){},fillText(){}}},toDataURL(){return 'data:image/png;base64,iVBORw0KGgo='}};return {click(){downloads.push(this.download)}}},getElementById:id=>id==='score-many'&&!el('score-content').html.includes('id="score-many"')?null:el(id),querySelector(q){return {disabled:false,click(){state.view=q.match(/"(\d+)"/)?.[1]}}}},addEventListener(){},console});
 env.window=env;env.globalThis=env;
 vm.runInContext(file('score-engine.js'),env);if(shareOptions.server){
   env.location.search='';env.navigator.onLine=true;
   env.localStorage={getItem:k=>shareOptions.store.get(k),setItem:(k,v)=>shareOptions.store.set(k,v)};
   env.server=shareOptions.server;
 }
 vm.runInContext(shareOptions.server?file('score-ui.js').replace("import('./firebase-data.js?v=7')","server"):file('score-ui.js'),env);
 const click=action=>listeners.click({target:{closest:()=>({dataset:{action}})}});
 const submit=id=>listeners.submit({preventDefault(){},target:{id}});
 return {el,state,click,submit,classes,downloads,shared,confirm(v){confirmResult=v},confirmCount:()=>confirmCount,view(v){state.view=String(v);updateView()},builder(on){body.classList.toggle("builder-mode",on);body.classList.toggle("user-mode",!on);updateHeader()}};
}
let t=make();assert.equal(t.classes.has('header-collapsed'),false);t.el('header-menu-toggle').onclick();assert.equal(t.classes.has('header-collapsed'),true);t.el('header-menu-toggle').onclick();assert.equal(t.classes.has('header-collapsed'),false);assert.equal(t.el('round-menu').textContent,'Starta runda');assert.equal(t.el('score-counter').hidden,true);t.el('round-menu').onclick();await t.click('start');t.el('score-hcp').value='18,4';t.el('score-tee').value='54';await t.submit('score-start');
const saved=()=>JSON.parse(storage.get('gvik-rounds-v1'));
const code=saved().active.gustavsvik;assert.match(code,/^[0-9A-HJKMNP-TV-Z]{6}$/);
assert.match(t.el('score-content').html,/Din rundkod/);
assert.match(t.el('score-content').html,new RegExp('score-code">'+code+'<'));
assert.match(t.el('score-content').html,/preliminär/);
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
t=make();assert.equal(t.classes.has('header-collapsed'),false);
assert.equal(t.el('round-menu').textContent,'Pågående rond');assert.equal(t.el('round-new').hidden,false);assert.equal(t.el('score-counter').hidden,true);
t.el('round-menu').onclick();assert.equal(t.el('round-menu').textContent,'Scorekort');assert.equal(t.el('round-new').hidden,true);assert.equal(t.classes.has('header-collapsed'),true);
t.builder(true);assert.equal(t.el('header-menu-toggle').disabled,true);assert.equal(t.el('header-menu-toggle').attrs['aria-expanded'],'true');
t.builder(false);assert.equal(t.el('header-menu-toggle').disabled,false);assert.equal(t.el('header-menu-toggle').attrs['aria-expanded'],'false');
t.el('score-counter').onclick();assert.match(t.el('score-content').html,/class="selected" data-action="num-5"/);
await t.click('num-4');await t.click('save');assert.equal(saved().rounds[code].r.s[0],'4');assert.match(t.el('score-content').html,/3 poäng/);
t.view('overview');assert.equal(t.el('score-counter').hidden,true);assert.equal(t.el('score-actions').hidden,true);assert.equal(t.el('score-card-button').hidden,true);assert.equal(t.el('round-menu').hidden,false);assert.equal(t.el('round-menu').textContent,'Scorekort');
t.view(1);assert.equal(t.el('score-counter').hidden,false);assert.equal(t.el('round-menu').hidden,true);assert.equal(t.el('score-card-button').hidden,false);assert.equal(t.el('score-counter-hole').textContent,'Hål 1');assert.equal(t.el('score-counter-label').textContent,'4 slag · 3 p');
const done=saved();done.rounds[code].r.f=true;done.rounds[code].r.s='4'.repeat(18);storage.set('gvik-rounds-v1',JSON.stringify(done));t=make();
storage.set('gvik-rounds-v1-open',code);
const opened=make('gustavsvik',{fromHome:true});
assert.equal(opened.el('score-dialog').open,true);
assert.match(opened.el('score-content').html,/Avslutad rond/);
assert.equal(saved().rounds[code].r.f,true);
assert(!storage.has('gvik-rounds-v1-open'));
assert.equal(t.classes.has('header-collapsed'),false);assert.equal(t.el('round-menu').textContent,'Starta runda');assert.equal(t.el('score-counter').hidden,true);t.el('round-menu').onclick();assert.match(t.el('score-content').html,/Mina rundor/);
console.log('Score UI start, code, score, next, picked up, scorecard, reload and edit passed');

const expectedPars={
  gustavsvik:[5,3,4,3,4,4,4,3,4,5,4,5,4,3,4,4,3,4],
  mosjobanan:[4,4,3,5,3,4,4,4,4,4,4,4,3,5,4,3,4,4],
  'pay-and-play':[3,3,3,3,3,3,4,4,3]
};
for(const [course,pars] of Object.entries(expectedPars)){
  const ui=make(course);
  for(const [i,par] of pars.entries()){
    ui.view(i+1);
    assert.equal(ui.el('mobile-hole-info').hidden,false);
    assert.equal(ui.el('mobile-hole-number').textContent,String(i+1));
    assert.equal(ui.el('mobile-hole-par').textContent,String(par));
  }
  ui.view('overview');
  assert.equal(ui.el('mobile-hole-info').hidden,true);
  ui.view(pars.length+1);
  assert.equal(ui.el('mobile-hole-info').hidden,true);
}
console.log('Mobile hole and par indicators passed for all 45 holes and overview');

const pay=make('pay-and-play');
pay.el('round-menu').onclick();await pay.click('start');pay.el('score-hcp').value='18,0';pay.el('score-tee').value='senior';await pay.submit('score-start');
await pay.click('resume');pay.view(9);pay.el('score-counter').onclick();
assert.match(pay.el('score-content').html,/data-action="step-next"[^>]*disabled/);
await pay.click('step-next');assert.equal(pay.state.view,'9');
await pay.click('step-prev');assert.equal(pay.state.view,'8');
await pay.click('more');assert.match(pay.el('score-content').html,/class="selected" data-action="more"/);
pay.el('score-many').value='12';await pay.click('step-prev');assert.equal(pay.state.view,'8');
await pay.click('save');await pay.click('step-prev');assert.equal(pay.state.view,'7');
await pay.click('step-next');assert.equal(pay.state.view,'8');assert.match(pay.el('score-content').html,/id="score-many"[^>]*value="12"/);
console.log('Hole arrows, boundaries, unsaved score protection and 10+ selection passed');

// End a partial round, retaining both played and unplayed holes.
const payCode=saved().active['pay-and-play'];
assert.match(pay.el('score-content').html,/Visa hålvy/);
assert.doesNotMatch(pay.el('score-content').html,/Rensa score/);
await pay.click('view-hole');assert.equal(pay.el('score-dialog').open,false);assert.equal(pay.state.view,'8');
pay.el('score-card-button').onclick();
assert.match(pay.el('score-content').html,/Pågående rond/);
assert.match(pay.el('score-content').html,/Avsluta runda/);
assert.match(pay.el('score-content').html,/Starta ny runda/);
await pay.click('finish');assert.equal(saved().rounds[payCode].r.f,false);
pay.confirm(true);await pay.click('finish');
assert.equal(saved().rounds[payCode].r.f,true);assert.equal(saved().rounds[payCode].r.s,'-------C-');
assert.equal(pay.el('round-menu').textContent,'Starta runda');assert.equal(pay.el('score-counter').hidden,true);
assert.match(pay.el('score-content').html,/Avslutad rond/);
let fresh=make('pay-and-play');assert.equal(fresh.el('round-menu').textContent,'Starta runda');
fresh.el('round-menu').onclick();assert.match(fresh.el('score-content').html,/avslutad/);
await fresh.click('open-'+payCode);assert.match(fresh.el('score-content').html,/Avslutad rond/);
await fresh.click('reopen');assert.equal(saved().rounds[payCode].r.f,false);
assert.equal(fresh.el('round-menu').textContent,'Scorekort');
// The pending round has its own new-round action; cancel keeps the old round untouched.
let pending=make('pay-and-play');assert.equal(pending.el('round-menu').textContent,'Pågående rond');assert.equal(pending.el('round-new').hidden,false);
pending.el('round-new').onclick();assert.match(pending.el('score-content').html,/Starta runda/);
pending.el('score-hcp').value='18,0';pending.el('score-tee').value='senior';
await pending.submit('score-start');assert.equal(saved().rounds[payCode].r.f,false);assert.equal(saved().active['pay-and-play'],payCode);
pending.confirm(true);await pending.submit('score-start');
const replacement=saved().active['pay-and-play'];assert.notEqual(replacement,payCode);assert.equal(saved().rounds[payCode].r.f,true);assert.equal(saved().rounds[payCode].r.s,'-------C-');assert.equal(saved().rounds[replacement].r.f,false);
assert.equal(pending.el('round-menu').textContent,'Scorekort');assert.equal(pending.el('round-new').hidden,true);
let other=make('mosjobanan');assert.equal(other.el('round-menu').textContent,'Starta runda');assert.equal(other.el('round-new').hidden,true);assert.equal(other.el('score-counter').hidden,true);
other.el('round-menu').onclick();
await other.click('start');other.el('score-hcp').value='18,0';other.el('score-tee').value='54';await other.submit('score-start');
assert.equal(other.confirmCount(),0);assert.equal(saved().rounds[replacement].r.f,false);
assert.equal(Object.values(saved().rounds).filter(e=>!e.r.f).length,2);
assert.equal(other.el('round-menu').textContent,'Scorekort');
const back=make('pay-and-play');assert.equal(back.el('round-menu').textContent,'Pågående rond');back.el('round-menu').onclick();assert.equal(back.el('round-menu').textContent,'Scorekort');assert.match(back.el('score-content').html,/Pay & Play/);
console.log('Course-specific ongoing rounds, explicit resume, adjacent start-new, confirmation, and map return passed');

// Existing 20-character codes remain loadable in the cache and through the code input.
const legacy='0123456789ABCDEFGHJK', legacyCache=saved();
legacyCache.rounds[legacy]={r:{...legacyCache.rounds[payCode].r,n:1},base:1,dirty:false,stamp:0};
storage.set('gvik-rounds-v1',JSON.stringify(legacyCache));
let old=make('pay-and-play');
old.el('round-menu').onclick();await old.click('home');
old.el('score-code-input').value='0123-4567-89ab-cdef-ghjk';await old.submit('score-load');
assert.match(old.el('score-content').html,/Avslutad rond/);
await old.click('code');assert.match(old.el('score-content').html,/0123-4567-89AB-CDEF-GHJK/);
assert.match(old.el('score-content').html,/data-action="copy"/);
// A server collision cannot discard the recorded round when the user requests a new code.
const collisionCache=saved(), collided=collisionCache.active.mosjobanan;
collisionCache.rounds[collided].conflict=true;collisionCache.rounds[collided].error=true;
const recorded=collisionCache.rounds[collided].r.s;
storage.set('gvik-rounds-v1',JSON.stringify(collisionCache));
let collision=make('mosjobanan');collision.el('round-menu').onclick();await collision.click('code');
assert.match(collision.el('score-content').html,/Skapa ny rundkod/);
assert.doesNotMatch(collision.el('score-content').html,/data-action="copy"/);
await collision.click('recode');
const recoded=saved().active.mosjobanan;
assert.notEqual(recoded,collided);assert.match(recoded,/^[0-9A-HJKMNP-TV-Z]{6}$/);
assert.equal(saved().rounds[collided],undefined);assert.equal(saved().rounds[recoded].r.s,recorded);
assert.equal(saved().rounds[recoded].conflict,false);
// The newly reserved code may be shared once confirmed.
const synced=saved();Object.assign(synced.rounds[recoded],{base:1,dirty:false});synced.rounds[recoded].r.n=1;
storage.set('gvik-rounds-v1',JSON.stringify(synced));
let confirmed=make('mosjobanan');confirmed.el('round-menu').onclick();await confirmed.click('code');
assert.match(confirmed.el('score-content').html,/data-action="copy"/);
assert.match(confirmed.el('score-content').html,/data-action="image"/);
console.log('Legacy code retrieval, collision replacement, and server-confirmed sharing passed');

// Native share sends the generated PNG to the phone without downloading it.
// Cancel must not trigger a file download; unsupported file sharing falls back.
for(const config of [{enabled:true},{enabled:true,cancel:true},{enabled:true,canShare:false},{enabled:true,error:true},{}]){
  const phone=make('mosjobanan',config);phone.el('round-menu').onclick();await phone.click('code');await phone.click('image');
  const native=config.enabled&&config.canShare!==false;
  assert.equal(phone.shared.length,native?1:0);
  assert.equal(phone.downloads.length,!native||config.error?1:0);
  if(native){assert.equal(phone.shared[0].files[0].name,'rundkod-'+recoded+'.png');assert.equal(phone.shared[0].files[0].type,'image/png')}
}
console.log('Native image sharing, cancel and download fallbacks passed');

// Separate local caches share only the server and six-character code.
const db=new Map(),settle=()=>new Promise(resolve=>setImmediate(resolve));
const server={
 async loadRound(k){return structuredClone(db.get(k))},
 async saveRound(k,v,n){
   if((db.get(k)?.n||0)!==n)throw Error('round-conflict');
   db.set(k,structuredClone({...v,n:n+1}));return n+1;
 }
};
for(const [id,tee,otherTee] of [['gustavsvik','54','40'],['mosjobanan','65','42'],['pay-and-play','senior','knatte']]){
 const a=new Map(),b=new Map(),one=make(id,{store:a,server}),two=make(id,{store:b,server});
 const localRound=m=>Object.values(JSON.parse(m.get('gvik-rounds-v1')).rounds)[0];
 const html=t=>t.el('score-content').html;
 const fill=(i,name,g,h,t)=>{
   const field=k=>one.el('score-'+k+(i?'-'+i:''));
   field('name').value=name;field('hcp').value=h;field('gender').value=g;field('gender').onchange();field('tee').value=t;
 };
 one.el('round-menu').onclick();await one.click('start');
 fill(0,'Gustav','m','18,4',tee);
 await one.click('append');fill(1,'Maria','w','4,1',otherTee);
 await one.click('append');fill(2,'<Leo>','m','0',tee);
 await one.click('append');assert.doesNotMatch(html(one),/data-action="append"/);
 await one.click('remove-3');
 await one.submit('score-start');await settle();
 const k=JSON.parse(a.get('gvik-rounds-v1')).active[id];
 assert.equal(db.get(k).players.length,2);
 await one.click('card');await one.click('add');fill(0,'Nina','w','54',otherTee);
 await one.submit('score-start');await settle();
 assert.equal(db.get(k).players.length,3);assert.doesNotMatch(html(one),/data-action="add"|<Leo>/);
 assert.match(html(one),/&lt;Leo&gt;/);
 assert.equal(db.get(k).players[0].h,41);assert.equal(db.get(k).players[0].t,otherTee);
 two.el('round-menu').onclick();two.el('score-code-input').value=k;await two.submit('score-load');
 assert.match(html(two),/Uppdatera/);assert.match(html(two),/Nina/);
 await one.click('resume');await one.click('player-1');await one.click('num-3');await one.click('save');
 assert.match(html(one),/Spara för Gustav/);
 await one.click('num-5');await one.click('save');assert.match(html(one),/Spara för &lt;Leo&gt;/);
 await one.click('pick');await one.click('save');await one.click('num-6');await one.click('save');await settle();
 assert.equal(db.get(k).players.map(p=>p.s[0]).join(''),'3X6');
 await two.click('refresh');assert.equal(localRound(b).r.s[0],'5');
 await two.click('player-1');assert.match(html(two),/HCP 4,1/);
 await two.click('hole-1');await two.click('num-4');await two.click('save');await settle();
 await one.click('next');await one.click('num-3');await one.click('save');await settle();
 assert.equal(db.get(k).s.slice(0,2),'53');assert.equal(db.get(k).players[0].s[0],'4');
 await two.click('next');await two.click('player-0');await two.click('num-7');await two.click('save');await settle();
 assert.equal(localRound(b).conflict,true);
 await two.click('card');await two.click('refresh');assert.equal(localRound(b).r.s[1],'7');
 two.confirm(true);await two.click('refresh');assert.equal(localRound(b).r.s[1],'3');
 console.log(id,'four players, two clients, refresh, merge and conflict passed');
}
