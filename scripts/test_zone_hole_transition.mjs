import assert from 'node:assert/strict';
import {holeTransition,shotButtonLabel} from '../dist/zone-hole-transition.js';
import {readFileSync} from 'node:fs';
// Solo or shared device: the next hole must not appear without explicit confirmation.
// Server can progress first, or mobile may finish before the other devices.
assert.equal(holeTransition(1,1,false),null);
assert.deepEqual(holeTransition(1,1,true),{completed:1,next:2,waiting:false});
assert.deepEqual(holeTransition(2,1,false),{completed:1,next:2,waiting:false});
assert.deepEqual(holeTransition(1,2,true),{completed:1,next:2,waiting:true});
assert.equal(holeTransition(2,2,false),null);
assert.deepEqual(holeTransition(2,2,true),{completed:2,next:3,waiting:false});
assert.deepEqual(holeTransition(9,8,false),{completed:8,next:9,waiting:false});
assert.equal(holeTransition(9,9,true),null);
assert.equal(shotButtonLabel(2,8,'Gustav'),'Registrera slag 2 (Hål 8) · Gustav');
const page=readFileSync(new URL('../dist/zone-page.js',import.meta.url),'utf8');
assert.match(page,/holeTransition\(group.hole,enteredHole\(\),ownList.every\(p=>p.locked\)\)/);
assert.match(page,/localStorage.setItem\('zonegolf-entered-hole-v1:'/);
assert.match(page,/shotButtonLabel\(stroke,group.hole,playerName\(mine\)\)/);
console.log('Solo/shared gate: early completion waits for group, automatic server advance waits for user, last hole no extra step, named button.');
