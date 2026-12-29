import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';
const source=fs.readFileSync(new URL('../dist/zone-page.js',import.meta.url),'utf8');
const html=fs.readFileSync(new URL('../dist/zonegolf.html',import.meta.url),'utf8');
class Node{
 constructor(){this.value='';this.open=false;this.disabled=false;this.events={}}
 addEventListener(type,fn){this.events[type]=fn}
 showModal(){this.open=true}
 close(){this.open=false;this.events.close?.()}
}
const nodes=new Map(),$=id=>{assert.ok(html.includes('id="'+id+'"'),id);if(!nodes.has(id))nodes.set(id,new Node());return nodes.get(id)};
const original='https://example.com/gvik/zonegolf.html?event=one&course=pay-and-play&join=ABCDEF';
const location={href:original};
let currentUser=null,loginError=null,calls=[],chosen=null;
const api={user:()=>currentUser};
const member={login:async(email,password)=>{calls.push([email,password]);if(loginError)throw loginError;currentUser={uid:'a',emailVerified:true};}};
const ctx=vm.createContext({$,api,location,URL,mockMember:member,info:{},courseEvents:()=>[{id:'one',course:'pay-and-play'}],switchMode:id=>{chosen=id;$('event').value=id}});
vm.runInContext(source.slice(source.indexOf('let selectedCourse='),source.indexOf('function venueFor')).replace("await import('./member-data.js?v=2')",'mockMember'),ctx);
vm.runInContext("selectedCourse='pay-and-play';bindZoneLogin()",ctx);
const click=()=>{let prevented=false;$('zone-account').onclick({preventDefault(){prevented=true}});return prevented};
assert.equal(click(),true);
assert.equal($('zone-sign-in').open,true);
assert.equal(location.href,original);
$('zone-sign-in-close').onclick();
assert.equal($('zone-sign-in').open,false);
ctx.event={id:'one',mode:'competition',course:'pay-and-play'};
vm.runInContext('openZoneLogin(event)',ctx);
assert.equal(chosen,'one');
assert.equal(new URL(new URL($('zone-sign-in-account').href).searchParams.get('returnTo'),original).searchParams.get('event'),'one');
assert.equal($('zone-sign-in').open,true);
$('zone-sign-in-email').value=' player@example.com ';
$('zone-sign-in-password').value='test1234';
const submit=()=>$('zone-sign-in-form').onsubmit({preventDefault(){}});
loginError={code:'auth/invalid-credential'};
await submit();
assert.match($('zone-sign-in-status').textContent,/Kontrollera e-post/);
assert.equal($('zone-sign-in').open,true);
assert.equal($('zone-sign-in-submit').disabled,false);
loginError=null;
await submit();
assert.equal($('zone-sign-in').open,false);
assert.equal($('zone-sign-in-password').value,'');
assert.equal(location.href,original);
assert.equal(chosen,'one');
assert.deepEqual(calls,[['player@example.com','test1234'],['player@example.com','test1234']]);
assert.equal(click(),false,'signed-in account link remains normal');
console.log('ZoneGolf inline login, failure recovery, selected competition, no navigation and normal account link passed.');
