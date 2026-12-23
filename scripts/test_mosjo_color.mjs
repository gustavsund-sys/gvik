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
const app=read('app.js'),button={},label={},profile={enabled:true};
let url='https://example.org/test/?course=mosjobanan',draws=0;
const env={profile,$:id=>id==='lab-color'?label:button,URL,location:{href:url},history:{replaceState(a,b,u){url=u}},viewer:{imageryLayers:{remove(){}},scene:{requestRender(){draws++}}},applyVisualSettings(){},buildLayer(){return {}},orthophotoLayer:{}};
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
