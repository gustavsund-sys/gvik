/* Only public, versioned map assets are cached. Never intercept application
 * pages, authentication, Firestore, Cloud Functions or score writes. */
const root=new URL(self.registration.scope);
const prefix='tee-map:'+root.pathname+':';
const MAP=prefix+'assets-v1', ENGINE=prefix+'cesium-v1', META=prefix+'manifest-v1';
const manifestURL=new URL('map-cache-manifest.json',root).href;
const manifestTimeURL=new URL('map-cache-manifest-check',root).href;
const maxManifestAge=300_000;
let catalogue=null, checkedAt=0, loading=null;
const isMapPath=p=>p==='course.geojson'||p==='zone-draft.json'||
 /^orthophoto\/.+(?:\.webp|metadata\.json)$/.test(p)||
 /^terrain(?:-mosjo(?:-crop)?)?\/(?:metadata\.json|heights\.bin|context\.json|context\.bin)$/.test(p)||
 /^(?:assets|guides|models)\/.+\.(?:webp|png|jpe?g|glb|gltf|bin|ktx2)$/i.test(p);
const engineVersion=u=>u.origin==='https://cdn.jsdelivr.net'&&u.pathname.match(/^\/npm\/cesium@(\d+\.\d+\.\d+)\/Build\/Cesium\//)?.[1];
function mapPath(u){
 if(u.origin!==root.origin||!u.pathname.startsWith(root.pathname))return null;
 const p=u.pathname.slice(root.pathname.length);
 return isMapPath(p)&&[...u.searchParams.keys()].every(k=>k==='v')?p:null;
}
function assetKey(path,hash){const u=new URL(path,root);u.searchParams.set('__tee_map_hash',hash);return u.href}
function validManifest(data){
 return data?.schema===1&&data.assets&&typeof data.assets==='object'&&Object.entries(data.assets).every(([p,v])=>isMapPath(p)&&Array.isArray(v)&&/^[0-9a-f]{40}$/.test(v[0])&&Number.isSafeInteger(v[1])&&v[1]>=0);
}
async function prune(data){
 try{
  const c=await caches.open(MAP);
  for(const k of await c.keys()){
   const u=new URL(k.url),p=u.pathname.slice(root.pathname.length),version=u.searchParams.get('__tee_map_hash');
   if(!data.assets[p]||data.assets[p][0]!==version)await c.delete(k);
  }
  const engine=await caches.open(ENGINE);
  for(const k of await engine.keys())if(engineVersion(new URL(k.url))!==data.cesium)await engine.delete(k);
 }catch{/* Storage may be disabled or evicted. */}
}
async function getCatalogue(){
 if(loading)return loading;
 if(Date.now()-checkedAt<maxManifestAge)return catalogue;
 loading=(async()=>{
  // The worker can be suspended between holes. Reuse its last successful
  // check across worker lifetimes, rather than contacting Pages repeatedly.
  if(!catalogue)try{
   const c=await caches.open(META),stored=await c.match(manifestURL),stamp=await c.match(manifestTimeURL);
   const data=await stored?.json(),t=Number(await stamp?.text());
   if(validManifest(data)){catalogue=data;if(Number.isFinite(t)&&Date.now()-t>=0&&Date.now()-t<maxManifestAge){checkedAt=t;return catalogue}}
  }catch{}
  try{
   const r=await fetch(manifestURL,{cache:'no-cache',credentials:'same-origin'});
   if(!r.ok)throw Error('manifest');
   const data=await r.clone().json();if(!validManifest(data))throw Error('manifest');
   const changed=!catalogue||JSON.stringify(catalogue)!==JSON.stringify(data);catalogue=data;checkedAt=Date.now();
   try{const c=await caches.open(META);await c.put(manifestURL,r);await c.put(manifestTimeURL,new Response(String(checkedAt)));if(changed)await prune(data)}catch{}
  }catch{
   checkedAt=Date.now();
   if(!catalogue)try{const c=await caches.open(META),r=await c.match(manifestURL),data=await r?.json();if(validManifest(data))catalogue=data}catch{}
  }
  return catalogue;
 })();
 try{return await loading}finally{loading=null}
}
async function matchesBlob(response,[sha,size]){
 const bytes=new Uint8Array(await response.arrayBuffer());
 if(bytes.byteLength!==size)return false;
 const header=new TextEncoder().encode('blob '+size+'\0'),blob=new Uint8Array(header.length+bytes.length);
 blob.set(header);blob.set(bytes,header.length);
 const hash=await crypto.subtle.digest('SHA-1',blob);
 return Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('')===sha;
}
async function cachedMap(request,path){
 const data=await getCatalogue(),version=data?.assets[path];
 if(!version)return fetch(request);
 const key=assetKey(path,version[0]);
 let cache;
 try{cache=await caches.open(MAP);const hit=await cache.match(key);if(hit)return hit}catch{}
 // A changed file may still have the same normal URL. Bypass HTTP cache
 // on a version miss; only persist bytes matching the published Git blob.
 const response=await fetch(request,{cache:'no-cache'});
 if(response.ok&&response.status===200&&cache)try{
  if(await matchesBlob(response.clone(),version))await cache.put(key,response.clone());
 }catch{/* Never fail the map request just because storage is unavailable. */}
 return response;
}
async function cachedCesium(request,version){
 const data=await getCatalogue();
 if(!data||data.cesium!==version)return fetch(request);
 let cache;
 try{cache=await caches.open(ENGINE);const hit=await cache.match(request);if(hit)return hit}catch{}
 const response=await fetch(request);
 // Only verified successful CORS responses, never opaque CDN errors.
 if(response.ok&&response.status===200&&response.type==='cors'&&cache)try{await cache.put(request,response.clone())}catch{}
 return response;
}
self.addEventListener('install',event=>event.waitUntil(self.skipWaiting()));
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()));
self.addEventListener('fetch',event=>{
 const r=event.request;
 if(r.method!=='GET'||r.mode==='navigate'||r.headers.has('range'))return;
 const u=new URL(r.url),path=mapPath(u),version=engineVersion(u);
 if(path)event.respondWith(cachedMap(r,path));
 else if(version&&r.mode==='cors'&&!u.search)event.respondWith(cachedCesium(r,version));
});
