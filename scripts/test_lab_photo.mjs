import vm from 'node:vm';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=name=>readFileSync(new URL('../dist/test/'+name,import.meta.url),'utf8');
const app=read('app.js');
const options=app.slice(app.indexOf('  const lite='),app.indexOf('  payPlayCrop=lite'));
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
const region=app.slice(app.indexOf('function limitPhotoRegion'),app.indexOf('async function loadOrthophoto'));
for(const z of [2,3]){
 const calls=[];
 const provider={requestImage:(x,y,z)=>({x,y,z})};
 const document={createElement(){return {getContext(){return {drawImage:(img,sx,sy)=>{this.sample=[img.url,sx,sy]}}}}}};
 const C={Resource:class{
   constructor({url,request}){this.url=url;this.request=request}
   fetchImage({preferImageBitmap}){assert.equal(preferImageBitmap,false);if(this.request==='throttle')return;
     calls.push(this.url);return Promise.resolve({width:512,height:512,url:this.url})}
 }};
 const limit=vm.runInNewContext(region+'limitPhotoRegion',{document});
 const m={bounds:[0,0,.08,.08],levelZeroTilesX:8/2**z,levelZeroTilesY:8/2**z};
 const options={maximumLevel:z,url:'{z}/{x}/{y}'};
 const square=[[.0202,.0202],[.0598,.0202],[.0598,.0598],[.0202,.0598]];
 limit(provider,C,options,m,square);
 assert.equal(provider.requestImage(0,0,z,'throttle'),undefined);
 for(let y=0;y<8;y++)for(let x=0;x<8;x++){
   const img=await provider.requestImage(x,y,z);
   if(x>=1&&y>=1&&x<=6&&y<=6)assert.deepEqual(img,{x,y,z});
   else{
     assert.equal(img.width,128);
     assert.deepEqual(img.sample,[(z-2)+'/'+(x>>2)+'/'+(y>>2),x%4*128,y%4*128]);
   }
 }
 assert.equal(calls.length,4);
 assert.equal(provider.requestImage(0,0,z-2).z,z-2);
 const narrow={requestImage:(x,y,z)=>({x,y,z})};
 limit(narrow,C,options,m,[[.001,.032],[.079,.032],[.079,.033],[.001,.033]]);
 assert.equal(narrow.requestImage(4,4,z).z,z);
 assert.equal((await narrow.requestImage(0,0,z-1)).width,256);
 console.log('Boundary, margin, parent cache and throttling passed at level',z);
}
const bounds=[15.194,59.2415,15.24,59.2545];
const points=[[15.199,59.249],[15.208,59.251],[15.201,59.252]];
const crop=vm.runInNewContext(region+'payPlayBounds');
const box=crop('pay-and-play',points,bounds);
for(const id of ['gustavsvik','mosjobanan'])assert.equal(crop(id,points,bounds),null);
assert.ok(Math.abs((points[0][0]-box[0])*111320*Math.cos(59.2505*Math.PI/180)-175)<.01);
assert.ok(Math.abs((box[3]-points[2][1])*111320-175)<.01);
for(const aspectRatio of [.45,1.8]){
 const camera={frustum:{aspectRatio,fovy:1},lookAt(target,view){this.target=target;this.view=view},lookAtTransform(){}};
 const C={Cartesian3:{fromDegrees:(...args)=>args},HeadingPitchRange:class{constructor(h,p,r){this.range=r}},Matrix4:{}};
 vm.runInNewContext(region+'payPlayCrop=box;framePayPlay({heading:1.2})',{box,C,viewer:{camera,scene:{requestRender(){}}},localTerrain:null});
 assert.ok(camera.view.range>0&&Number.isFinite(camera.view.range));
 assert.ok(Math.abs(camera.target[0]-15.2035)<1e-8);
}
console.log('Pay & Play 175 m crop, framing and comparison modes passed');

// Exercise the actual production and lab provider settings, including editor and comparison modes.
const production=readFileSync(new URL('../dist/app.js',import.meta.url),'utf8');
for(const source of [production,app]){
 const lab=source===app;
 const init=source.slice(source.indexOf('  const lite='),source.indexOf('  // Install just one layer'));
 for(const id of ['pay-and-play','gustavsvik','mosjobanan'])for(const builderEntry of lab?[false]:[false,true])for(const q of ['', 'region=all','photo=full']){
   const mosjo=id==='mosjobanan',query=new URLSearchParams(q);
   const lite=!mosjo&&!builderEntry&&!(lab&&q==='photo=full');
   const limited=lite&&!(lab&&q==='region=all');
   const ctx={builderEntry,query,courseMeta:{id,imagery:'orthophoto'},m:{maximumLevel:mosjo?2:4,tileSize:512,bounds},
     rectangle:{},state:{boundary:points,view:'overview'},viewer:{scene:{globe:{}},imageryLayers:{addImageryProvider:p=>p}},
     C:{Rectangle:{fromDegrees:(...coords)=>coords},GeographicTilingScheme:class{},Credit:class{}},
     cropped:mosjo,reset(){},payPlayBounds:crop,matchesGrid:true,provider:{errorEvent:{addEventListener(){}}}};
   const result=vm.runInNewContext('let filtered=false;function limitPhotoRegion(){filtered=true}'+init+'addLayer(provider);({options,filtered,payPlayCrop})',ctx);
   assert.equal(result.options.maximumLevel,mosjo?2:lite?3:4);
   assert.equal(result.filtered,limited || (mosjo&&!builderEntry&&!(lab&&q==='region=all')));
   assert.equal(Boolean(result.payPlayCrop),limited&&id==='pay-and-play');
   if(result.payPlayCrop)assert.deepEqual([...result.options.rectangle],[...box]);
   else assert.equal(result.options.rectangle,ctx.rectangle);
 }
}
console.log('Production, builder and lab imagery modes passed');
