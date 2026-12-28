import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';
import {createHash,webcrypto} from 'node:crypto';
const source=fs.readFileSync(new URL('../dist/map-cache-sw.js',import.meta.url),'utf8');
const hash=s=>createHash('sha1').update('blob '+Buffer.byteLength(s)+'\0').update(s).digest('hex');
const makeVersion=s=>[hash(s),Buffer.byteLength(s)];
for(const base of ['https://gustavsund-sys.github.io/gvik/','https://teeclub.example/']){
 const listeners={},storage=new Map(),calls=[];let now=1000000,offline=false;
 const path='orthophoto/0/0/0.webp',tile=new URL(path,base).href;
 const meta=new URL('map-cache-manifest.json',base).href;
 let bytes='original image bytes',manifest={schema:1,cesium:'1.148.1',assets:{[path]:makeVersion(bytes)}};
 const key=x=>typeof x==='string'?x:x.url;
 const caches={async open(name){if(!storage.has(name))storage.set(name,new Map());const c=storage.get(name);return {async match(k){return c.get(key(k))?.clone()},async put(k,r){c.set(key(k),r.clone())},async keys(){return [...c.keys()].map(url=>({url}))},async delete(k){return c.delete(key(k))}}}};
 const fetch=async (r,opts)=>{const url=key(r);calls.push({url,cache:opts?.cache});if(offline)throw Error('offline');if(url===meta)return new Response(JSON.stringify(manifest));if(url.startsWith(tile))return new Response(bytes);return new Response('normal network')};
 const self={registration:{scope:base},addEventListener:(type,fn)=>listeners[type]=fn,skipWaiting:async()=>{},clients:{claim:async()=>{}}};
 vm.runInNewContext(source,{URL,Response,TextEncoder,Uint8Array,crypto:webcrypto,Date:{now:()=>now},self,caches,fetch});
 const request=(u,opts={})=>new Request(new URL(u,base).href,opts);
 const intercept=r=>{let response;listeners.fetch({request:r,respondWith:p=>response=p});return response};
 // No caching of live/private data, navigations, account pages or writes.
 for(const r of [request('zonegolf.html'),request('app.js'),request('map-cache-manifest.json'),request('orthophoto/0/0/0.webp?unexpected=1'),request('https://firestore.googleapis.com/v1/projects/x'),request('https://europe-west1-gvik-3d311.cloudfunctions.net/zoneGolf',{method:'POST',body:'{}'}),request(path,{headers:{Range:'bytes=0-5'}})])assert.equal(intercept(r),undefined);
 assert.equal(await (await intercept(request(path+'?v=native16'))).text(),bytes);
 assert.equal(calls.filter(c=>c.url.startsWith(tile)).length,1);
 // Same resource URL with a different browser query is shared by map and guide.
 assert.equal(await (await intercept(request(path+'?v=2'))).text(),bytes);
 assert.equal(calls.filter(c=>c.url.startsWith(tile)).length,1);
 assert.equal(calls.filter(c=>c.url===meta).length,1);
 // New round / worker reinitialization with cached manifest while offline.
 offline=true;now+=301000;
 assert.equal(await (await intercept(request(path))).text(),bytes);
 offline=false;now+=301000;
 bytes='updated image bytes';manifest={...manifest,assets:{[path]:makeVersion(bytes)}};
 assert.equal(await (await intercept(request(path))).text(),bytes);
 assert.equal(calls.filter(c=>c.url.startsWith(tile)).length,2);
 const mapCache=[...storage].find(([name])=>name.endsWith('assets-v1'))[1];
 assert.equal(mapCache.size,1);
 // A CDN propagation mismatch is served but never stored under the new hash.
 now+=301000;manifest={...manifest,assets:{[path]:makeVersion('expected next bytes')}};
 assert.equal(await (await intercept(request(path))).text(),bytes);assert.equal(mapCache.size,0);
 bytes='expected next bytes';assert.equal(await (await intercept(request(path))).text(),bytes);assert.equal(mapCache.size,1);
 // Cache persists across a new worker lifetime with no connection.
 offline=true;now+=301000;vm.runInNewContext(source,{URL,Response,TextEncoder,Uint8Array,crypto:webcrypto,Date:{now:()=>now},self,caches,fetch});
 assert.equal(await (await intercept(request(path))).text(),bytes);
}
const manifest=JSON.parse(fs.readFileSync(new URL('../dist/map-cache-manifest.json',import.meta.url)));
assert.ok(Object.keys(manifest.assets).some(p=>p.startsWith('orthophoto/mosjo-crop/')));
assert.ok(manifest.assets['terrain/heights.bin']);assert.ok(manifest.assets['terrain-mosjo-crop/heights.bin']);assert.ok(!manifest.assets['app.js']);
console.log('Map cache: shared across rounds, updated versions replace old data, offline persistence, mismatched data rejected, Firebase bypass, custom-domain roots tested.');
