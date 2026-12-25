import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../dist/zone-edit-geometry.js',import.meta.url),'utf8');
const {moveZoneVertex}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
const draft=JSON.parse(readFileSync(new URL('../dist/zone-draft.json',import.meta.url),'utf8'));
const all=z=>z.parts.flatMap(p=>[p.points,...(p.holes||[]).map(h=>h.points)]).flat();
let shared=0;
for(const hole of draft.holes){
 for(const z of hole.zones){
  const found=z.parts.flatMap((part,pi)=>part.points.map((p,i)=>({p,part:pi,hole:-1,point:i}))).find(v=>hole.zones.some(other=>other!==z&&all(other).some(p=>Math.hypot((p.lon-v.p.lon)*Math.cos(v.p.lat*Math.PI/180),p.lat-v.p.lat)<.00000005)));
  if(!found)continue;
  const h=structuredClone(hole),point={lat:found.p.lat+.000001,lon:found.p.lon+.000001};
  const match=hole.zones.flatMap(other=>all(other)).filter(p=>Math.hypot((p.lon-found.p.lon)*Math.cos(found.p.lat*Math.PI/180),p.lat-found.p.lat)<.00000005).length;
  assert.equal(moveZoneVertex(h,z.id,found,point),true);
  assert.equal(h.zones.flatMap(all).filter(p=>p.lat===point.lat&&p.lon===point.lon).length,match);
  shared++;
 }
}
assert.ok(shared>0);
assert.equal(moveZoneVertex(draft.holes[0],'invalid',{part:0,hole:-1,point:0},{lat:0,lon:0}),false);
console.log('Shared vertex cases:',shared);
