import vm from 'node:vm';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=name=>readFileSync(new URL('../dist/test/'+name,import.meta.url),'utf8');
const app=read('app.js');
const options=app.slice(app.indexOf('  const lite='),app.indexOf('  const addLayer='));
for(const id of ['gustavsvik','pay-and-play','mosjobanan'])for(const full of [false,true]){
 const mosjo=id==='mosjobanan',expected=mosjo?2:full?4:3;
 const url=new URL('https://example.org/gvik/test/?course='+id+(full?'&photo=full':''));
 const ctx={query:url.searchParams,courseMeta:{id,imagery:mosjo?'orthophoto/mosjo-crop':'orthophoto'},rectangle:{},m:{maximumLevel:mosjo?2:4,tileSize:512},C:{GeographicTilingScheme:class{},Credit:class{}}};
 const config=vm.runInNewContext(options+'options',ctx);
 assert.equal(config.maximumLevel,expected);
 const elements={},panel={setAttribute(){},querySelector(id){return elements[id]??={setAttribute(){}}}};
 let next;
 vm.runInNewContext(read('panel.js'),{window:{},URL,location:{href:url.href,pathname:url.pathname,assign:u=>next=new URL(u)},document:{createElement:()=>panel,body:{append(){}}},performance:{},state:{view:'6'}});
 assert.equal(elements['#lab-photo-toggle'].hidden,mosjo);
 if(!mosjo){
   elements['#lab-photo-toggle'].onclick();
   assert.equal(next.searchParams.get('photo'),full?'lite':'full');
   assert.equal(next.searchParams.get('compareHole'),'6');
   assert.equal(next.searchParams.get('course'),id);
 }
}
assert.equal(read('lite-turf.js').match(/detail && scale===1/g).length,2);
assert.match(read('lite-detail.js'),/rake\(tx\+\.5,ty\+\.5,2\)/);
console.log('Photo limits, surface detail hooks and same-hole switching passed');
