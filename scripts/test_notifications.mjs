import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {notificationModel,timeRemaining} from '../dist/notification-model.js';
const now=1800000000000;
const user={uid:'a',emailVerified:true};
const raw={incoming:{b:{uid:'b',alias:'Bo'},c:{uid:'c',alias:'Cilla'}},outgoing:{d:{uid:'d',alias:'Dan'}},invites:{expired:{alias:'Expired',expiresAt:now},active:{alias:'Anna',expiresAt:now+3600000,tee:'knatte',shared:true},earlier:{alias:'Alva',expiresAt:now+5*60000}},friends:{e:{uid:'e',alias:'Eva'}}};
const n=notificationModel(user,raw,now);
assert.equal(n.count,4);
assert.equal(n.outgoing.length,1);
assert.deepEqual(n.invites.map(x=>x.alias),['Alva','Anna']);
assert.equal(n.nextExpiry,now+5*60000);
assert.equal(notificationModel(user,raw,now+5*60000).count,3);
assert.equal(notificationModel(user,{},now).count,0);
assert.deepEqual(notificationModel(null,raw,now).friends,[]);
assert.equal(notificationModel(null,raw,now).count,0);
assert.equal(notificationModel({uid:'a',emailVerified:false},raw,now).count,1);
assert.equal(notificationModel({uid:'a',emailVerified:false},raw,now).invites.length,0);
assert.equal(timeRemaining(now+60000,now),'1 min kvar');
assert.equal(timeRemaining(now+3660000,now),'1 tim 1 min kvar');
const read=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8');
for(const page of ['index.html','valj-bana.html','konto.html','zonegolf.html','zone-admin.html','zone-preview.html']){
 const html=read('dist/'+page);
 assert.equal((html.match(/data-tee-notifications hidden/g)||[]).length,1,page);
 assert.equal((html.match(/src="notifications.js\?v=[123]"/g)||[]).length,1,page);
 assert.ok(html.includes('notifications.css?v=1'),page);
}
for(const page of ['index.html','valj-bana.html','baseline.html'])assert.ok(!read('dist/test/'+page).includes('notifications.js'));
const module=read('dist/notifications.js');
assert.match(module,/onSnapshot\(doc\(getFirestore\(memberApp\),'tee_social',uid\)/);
assert.match(module,/visibilityState==='hidden'/);
assert.match(module,/epoch!==watchEpoch\|\|currentUser\?\.uid!==uid/);
assert.match(module,/window.top===window.self/);
const rules=read('firestore.rules');
assert.match(rules,/match \/tee_social\/\{uid\} \{\s*allow get: if request\.auth != null && request\.auth\.uid == uid\s*&& request\.auth\.token\.email_verified == true;\s*allow list, create, update, delete: if false;/);
assert.match(rules,/match \/tee_friend_codes\/\{code\} \{ allow read, write: if false; \}/);
const account=read('dist/member-page.js');
assert.ok(account.includes("requests.id='friend-requests'")&&account.includes("invites.id='round-invites'")&&account.includes('tee-notification-open'));
console.log('Notification counts, expiry, logout, verification, private listener, page coverage, deep links and lab isolation passed.');

// Exercise the actual controller with a mock auth session, document listener and DOM.
import vm from 'node:vm';
class FakeElement{
 constructor(tag){this.tagName=tag;this.children=[];this.attrs={};this.hidden=false;this.open=false;this.style={};this.events={};this._text='';this.classList={toggle(){}}}
 set textContent(s){this._text=s;this.children=[]}
 get textContent(){return this._text+this.children.map(c=>c.textContent||'').join(' ')}
 append(...nodes){this.children.push(...nodes)}
 replaceChildren(...nodes){this.children=nodes;this._text=''}
 setAttribute(k,v){this.attrs[k]=v}
 addEventListener(k,v){this.events[k]=v}
 showModal(){this.open=true}
 close(){this.open=false;this.events.close?.()}
 focus(){}
 getBoundingClientRect(){return {bottom:50,right:360}}
}
const host=new FakeElement('span');host.hidden=true;
const body=new FakeElement('body'),listeners={},windowEvents={};
const doc={body,visibilityState:'visible',querySelector:()=>host,createElement:tag=>new FakeElement(tag),addEventListener:(k,fn)=>listeners[k]=fn};
const win={innerWidth:390,innerHeight:840,addEventListener:(k,fn)=>windowEvents[k]=fn};win.top=win.self=win;
let authCallback,subs=[],stops=0;
const authModule={getAuth:()=>({}),onIdTokenChanged:(auth,fn)=>authCallback=fn};
const firestoreModule={getFirestore:()=>({}),doc:(db,collection,uid)=>({collection,uid}),onSnapshot:(ref,opts,fn,error)=>{const sub={ref,fn,error};subs.push(sub);return ()=>{stops++;sub.stopped=true}}};
const code=module.replace(/^import .*?;\n/,'')
 .replaceAll("import('./member-data.js?v=2')",'Promise.resolve(memberModule)')
 .replaceAll("import('https://www.gstatic.com/firebasejs/12.3.0/firebase-firestore.js')",'Promise.resolve(firestoreModule)')
 .replaceAll("import('https://www.gstatic.com/firebasejs/12.3.0/firebase-auth.js')",'Promise.resolve(authModule)');
const env=vm.createContext({document:doc,window:win,location:{search:'',pathname:'/gvik/valj-bana.html'},URLSearchParams,notificationModel,timeRemaining,memberModule:{memberApp:{}},firestoreModule,authModule,setTimeout:()=>1,clearTimeout(){},Date});
await vm.runInContext('(async()=>{'+code+'})()',env);
const settle=async()=>{for(let i=0;i<8;i++)await Promise.resolve()};
const snap=data=>({data:()=>data,metadata:{fromCache:false}});
authCallback(null);await settle();assert.equal(subs.length,0);assert.equal(host.hidden,true);
authCallback({uid:'a',emailVerified:true});await settle();assert.equal(subs.length,1);assert.equal(host.hidden,false);assert.equal(subs[0].ref.uid,'a');
subs[0].fn(snap({incoming:{x:{alias:'X'}},invites:{y:{alias:'Y',expiresAt:Date.now()+10000}}}));
const bell=host.children[0],counter=bell.children[0];assert.equal(counter.textContent,'2');assert.equal(counter.hidden,false);
bell.onclick();assert.equal(body.children[0].open,true);assert.match(body.children[0].textContent,/X/);assert.match(body.children[0].textContent,/Y bjuder in/);
subs[0].fn(snap({incoming:{},invites:{}}));assert.equal(counter.hidden,true);
authCallback({uid:'b',emailVerified:true});await settle();assert.equal(stops,1);assert.equal(subs[1].ref.uid,'b');assert.equal(body.children[0].open,false);
subs[0].fn(snap({incoming:{leak:{alias:'Old account'}}}));assert.equal(counter.hidden,true);
subs[1].fn(snap({incoming:{c:{alias:'Clara'}}}));assert.equal(counter.textContent,'1');
doc.visibilityState='hidden';listeners.visibilitychange();assert.equal(stops,2);
doc.visibilityState='visible';listeners.visibilitychange();await settle();assert.equal(subs.length,3);
authCallback(null);await settle();assert.equal(host.hidden,true);assert.equal(counter.hidden,true);
authCallback({uid:'c',emailVerified:false});await settle();assert.equal(counter.textContent,'1');assert.equal(subs.length,3);
console.log('Live controller: updates/replies, account switching, stale snapshot rejection, hidden tab unsubscribe, login and unverified account passed.');

// A brief screen lock should not force another initial snapshot. A longer
// absence still detaches the listener, and never forwards hidden snapshots.
let delay,timeout,delivered=[];
env.location.pathname='/gvik/zonegolf.html';body.classList.contains=name=>name==='zone-playing';
env.setTimeout=(fn,ms)=>{delay=ms;timeout=fn;return 5};
env.CustomEvent=class{constructor(type,options){this.type=type;this.detail=options.detail}};
win.dispatchEvent=e=>delivered.push(e.detail);
authCallback({uid:'d',emailVerified:true});await settle();
doc.visibilityState='hidden';listeners.visibilitychange();assert.equal(delay,120000);
subs[3].fn(snap({zoneUpdate:{code:'TEST',seq:7}}));assert.equal(delivered.length,0);
doc.visibilityState='visible';listeners.visibilitychange();await settle();
assert.equal(subs.length,4);assert.equal(delivered[0].seq,7);
doc.visibilityState='hidden';listeners.visibilitychange();timeout();assert.ok(subs[3].stopped);
doc.visibilityState='visible';listeners.visibilitychange();await settle();assert.equal(subs.length,5);
windowEvents.pagehide();assert.ok(subs[4].stopped);
console.log('Short lock, deferred updates, long lock and page exit passed.');
