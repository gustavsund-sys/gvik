import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';
const read=p=>fs.readFileSync(new URL('../dist/'+p,import.meta.url),'utf8');
for(const test of [false,true]){
  const html=read((test?'test/':'')+'valj-bana.html');
  const js=html.match(/<script>([\s\S]*?)<\/script>/)[1];
  const links=['gustavsvik','mosjobanan','pay-and-play'].map(course=>({dataset:{course}}));
  const gear={setAttribute(k,v){this[k]=v}};
  const title={textContent:'Välj bana'};
  const location={href:'https://example.com/gvik/'+(test?'test/':'')+'valj-bana.html?detail=2&builder=1'};
  vm.runInNewContext(js,{URL,location,document:{getElementById:()=>test?null:gear,querySelectorAll:()=>links,querySelector:()=>title}});
  for(const l of links){const url=new URL(l.href);assert.equal(url.searchParams.get('course'),l.dataset.course);assert.equal(url.searchParams.has('builder'),false)}
  if(!test){
    gear.onclick();assert.equal(title.textContent,'Välj bana att redigera');assert.equal(gear['aria-pressed'],'true');
    for(const l of links)assert.equal(new URL(l.href).searchParams.get('builder'),'1');
    gear.onclick();for(const l of links)assert(!new URL(l.href).searchParams.has('builder'));
  }else assert(!html.includes('id="builder-entry"'));
}
const app=read('app.js'),begin=app.indexOf('function openBuilderLogin()'),end=app.indexOf("$('hole-menu-toggle').onclick=",begin);
let flushed=0,signouts=0,success=false;
const button={},location={get search(){return new URL(this.href).search},href:'https://example.com/gvik/?course=mosjobanan&detail=2&builder=1'};
const lock={hidden:true}, password={},error={},email={focus(){}};
const context=vm.createContext({URL,location,builderEntry:false,cloudBuilderActive:false,cloudSavePending:false,
  $:id=>({'settings-toggle':button,'builder-lock':lock,'builder-password':password,'builder-lock-error':error,'builder-email':email}[id]),
  requestAnimationFrame:cb=>cb(),flushCloudSave:async()=>{flushed++;return success},getFirebaseModule:async()=>({signOutBuilder:async()=>{signouts++}})});
vm.runInContext(app.slice(begin,end),context);
vm.runInContext('openBuilderLogin()',context);assert(lock.hidden);
await button.onclick();assert.equal(location.href,'https://example.com/gvik/valj-bana.html?detail=2');
location.href='https://example.com/gvik/?course=mosjobanan';context.cloudBuilderActive=true;
await button.onclick();assert.equal(location.href,'https://example.com/gvik/?course=mosjobanan');assert.equal(signouts,0);
success=true;await button.onclick();assert.equal(signouts,1);assert.equal(context.cloudBuilderActive,false);assert.equal(location.href,'https://example.com/gvik/valj-bana.html');
assert.equal(flushed,2);assert(read('test/app.js').includes('const builderEntry = false;'));
console.log('Home, course-selection entry, lab isolation and pending saves passed');
