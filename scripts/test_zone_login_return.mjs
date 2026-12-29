import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';
const source=fs.readFileSync(new URL('../dist/member-page.js',import.meta.url),'utf8').replace("await import('./member-data.js?v=2')",'member');
class N {
 constructor(){this.hidden=false;this.value='';this.children=[];this.dataset={};this.style={}}
 append(...args){this.children.push(...args)}
 replaceChildren(...args){this.children=args}
 add(x){this.children.push(x)}
 addEventListener(){}
}
const account='https://example.com/gvik/konto.html';
const target='/gvik/zonegolf.html?event=one&course=pay-and-play&join=ABCDEF';
const login=account+'?'+new URLSearchParams({returnTo:target});
async function boot(href,p){
 const nodes=new Map(),$=id=>{if(!nodes.has(id))nodes.set(id,new N());return nodes.get(id)};
 let redirect=null,watch,profileReads=0,listReads=0,saved=null,u=null;
 const member={watch:cb=>watch=cb,user:()=>u,profile:async()=>{profileReads++;if(p instanceof Error)throw p;return p},codes:async()=>{listReads++;return []},saveProfile:async x=>{saved=x},check:async()=>u};
 const location={href,hash:new URL(href).hash,replace:to=>{redirect=to}};
 const E={courses:{},formatHcp:h=>String(h/10),parseHcp:s=>Number(s)*10,validCode:()=>false};
 const ctx=vm.createContext({member,URL,location,localStorage:{getItem:()=>null},window:{GvikScore:E,addEventListener(){}},document:{getElementById:$,createElement:()=>new N(),querySelectorAll:()=>[]}});
 await vm.runInContext('(async()=>{'+source+'; globalThis.testRender=render;globalThis.testReturn=zoneReturn})()',ctx);
 return {$,location,resolve:ctx.testReturn,render:async user=>{u=user;await ctx.testRender(u)},get redirect(){return redirect},get reads(){return [profileReads,listReads]},get saved(){return saved},setUser:user=>{u=user}};
}
const user={uid:'u',email:'player@example.com',emailVerified:true};
let b=await boot(login,{name:'Spelare',h:150,g:'m'});
await b.render(null);assert.equal(b.$('auth-box').hidden,false);assert.equal(b.redirect,null);
await b.render({...user,emailVerified:false});assert.equal(b.$('verify-box').hidden,false);assert.equal(b.redirect,null);assert.deepEqual(b.reads,[0,0]);
await b.render(user);assert.equal(b.redirect,new URL(target,account).href);assert.deepEqual(b.reads,[1,0]);
assert.equal(b.$('account-back').textContent,'← ZoneGolf');
b=await boot(login,null);await b.render(user);assert.equal(b.redirect,null);assert.equal(b.$('profile-box').hidden,false);
b.$('profile-name').value='Knatte';b.$('hcp').value='30';b.$('home-club').value='none';b.$('gender').value='m';
b.$('profile-form').onsubmit({preventDefault(){}});
await new Promise(r=>setImmediate(r));assert.equal(b.saved.name,'Knatte');assert.equal(b.redirect,new URL(target,account).href);
b=await boot(account,{name:'Spelare',h:150,g:'m'});await b.render(user);assert.equal(b.redirect,null);assert.deepEqual(b.reads,[1,1]);
b=await boot(login,Error('offline'));await b.render(user);assert.equal(b.redirect,null);
for(const bad of ['https://evil.example/zonegolf.html','//evil.example/gvik/zonegolf.html','/other/zonegolf.html','javascript:alert(1)','/gvik/konto.html','https://user:pass@example.com/gvik/zonegolf.html']){
 assert.equal(b.resolve(account+'?'+new URLSearchParams({returnTo:bad})),null,bad);
}
assert.equal(b.resolve('https://example.com/konto.html?returnTo=zonegolf.html%3Fevent%3Dtest'),'https://example.com/zonegolf.html?event=test');
console.log('ZoneGolf login return, verification, new profile, direct account, failed profile and safe redirect passed');
