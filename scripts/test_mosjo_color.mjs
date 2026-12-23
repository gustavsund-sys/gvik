import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const read=f=>readFileSync(new URL('../dist/test/'+f,import.meta.url),'utf8');
const {naturalGrass}=await import('data:text/javascript;base64,'+Buffer.from(read('mosjo-color.js')).toString('base64'));
function grade(raw,mask,labels=null){
 const p=new Uint8ClampedArray([88,120,67,255]);
 naturalGrass(p,raw,mask,labels);
 return [...p];
}
const sun=[80,90,68,255],fairway=[74,255,0,255],original=[88,120,67,255];
assert.deepEqual(grade([40,53,35,255],fairway),original);
assert.deepEqual(grade(sun,[0,0,255,255]),original);
assert.deepEqual(grade(sun,fairway,[0,0,255,255]),original);
assert.deepEqual(grade([150,144,120,255],[59,0,0,255]),original);
assert.ok(grade(sun,fairway)[1]<120);
const app=read('app.js'),button={},label={},texture={},profile={enabled:true,texture:true};
let url='https://example.org/test/?course=mosjobanan',draws=0;
const env={profile,$:id=>id==='lab-color'?label:id==='lab-texture'?texture:button,URL,location:{href:url},history:{replaceState(a,b,u){url=u}},viewer:{imageryLayers:{remove(){}},scene:{requestRender(){draws++}}},applyVisualSettings(){},buildLayer(){return {}},orthophotoLayer:{}};
vm.runInNewContext(app.slice(app.indexOf('      if(profile){'),app.indexOf("      const note=document.createElement('p')")),env);
assert.equal(label.textContent,'Natur');
button.onclick();assert.equal(label.textContent,'Ordinarie');assert.equal(new URL(url).searchParams.get('color'),'current');
button.onclick();assert.equal(label.textContent,'Natur');assert.equal(draws,2);
console.log('Mosjö profile exclusions and in-place comparison passed');
const muted=grade(sun,fairway);
assert.ok(muted[1]<109 && muted[1]-muted[2]<39);
assert.deepEqual(grade(sun,[123,255,0,255]),[76,109,70,255]);
assert.deepEqual(grade(sun,[163,255,0,255]),[74,110,70,255]);
assert.deepEqual(grade(sun,[59,0,0,255]),[82,115,70,255]);
texture.onclick();assert.equal(new URL(url).searchParams.get('texture'),'off');
assert.equal(profile.enabled,true);
texture.onclick();assert.equal(profile.texture,true);
const p=new Uint8ClampedArray(512*512*4),raw=p.slice(),mask=p.slice(),labels=p.slice();
for(let y=190;y<265;y++)for(let x=215;x<260;x++){
 const i=4*(y*512+x),l=73+(x%12)+Math.floor(y/15)%4;
 p.set(original,i);raw.set([l-6,l+3,l-4,255],i);mask.set(fairway,i);labels.set([221,0,0,255],i);
}
const before=p.slice(),j=4*(223*512+233);
labels.set([0,255,0,255],j);mask.set([163,255,0,255],j);
naturalGrass(before,raw,mask,labels,2,false);naturalGrass(p,raw,mask,labels,2,true);
assert.notDeepEqual(p,before);
assert.deepEqual(p.slice(j,j+4),before.slice(j,j+4));
console.log('Fairway-only texture and in-place toggle passed');
function strip(rgb,x0){
 const repeat=value=>Uint8ClampedArray.from(Array(512).fill(value).flat());
 const out=repeat(original);
 naturalGrass(out,repeat(rgb),repeat(fairway),repeat([221,0,0,255]),2,true,x0,1024);
 return out;
}
const grass=strip(sun,512);
assert.deepEqual(grass,strip([135,122,93,255],512));
assert.deepEqual(grass,strip(sun,512));
assert.deepEqual(grass.slice(4),strip(sun,513).slice(0,-4));
assert.notDeepEqual(grass,strip(sun,1024));
assert.ok(new Set(grass.filter((_,i)=>i%4===1)).size>10);
assert.deepEqual(grade([40,53,35,255],fairway,[221,0,0,255]),original);
console.log('Stable global texture, winter suppression and shadow protection passed');
for(const file of ['mosjo-turf.js','mosjo-color.js'])assert.equal(read('../'+file),read(file));
const production=read('../app.js');
assert.ok(production.includes("await import(mosjo?'./mosjo-turf.js"));
assert.ok(production.includes('enabled:true,texture:true,grade:naturalGrass'));
assert.ok(production.includes('createMarked(renderBounds,smoothClosedPolygon,rasterSize,mosjo,profile)'));
assert.ok(!production.includes('lab-texture'));
console.log('Production Mosjö uses the approved lab rendering defaults');
