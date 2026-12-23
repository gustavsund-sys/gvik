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
const region=app.slice(app.indexOf('function limitLabPhotoRegion'),app.indexOf('async function loadOrthophoto'));
for(const course of ['gustavsvik','pay-and-play']){
 const calls=[];
 const provider={requestImage(x,y,z,req,topDown){
   if(req==='throttle')return undefined;
   calls.push([x,y,z]);if(z===2)assert.equal(topDown,true);
   return Promise.resolve({width:512,height:512,x,y,z});
 }};
 const document={createElement(){return {getContext(){return {drawImage:(img,sx,sy)=>{this.sample=[img.x*2+sx/256,img.y*2+sy/256]}}}}}};
 vm.runInNewContext(region+'limitLabPhotoRegion(provider,course,null,{url:"{z}/{x}/{y}"},true)',{provider,course,document});
 assert.equal(provider.requestImage(0,0,3,'throttle'),undefined);
 for(let y=0;y<8;y++)for(let x=0;x<16;x++){
   const img=await provider.requestImage(x,y,3);
   const detail=x>=1&&y>=1&&(course==='gustavsvik'?x<=12&&y<=6:x<=5&&y<=3);
   if(detail)assert.deepEqual([img.x,img.y,img.z],[x,y,3]);
   else assert.deepEqual(img.sample,[x,y]);
 }
 assert.equal(calls.filter(c=>c[2]===3).length,course==='gustavsvik'?72:15);
 assert.equal((await provider.requestImage(0,0,1)).z,1);
 console.log(course,'128 grid cells and throttling passed');
}
