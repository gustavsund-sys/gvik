import assert from 'node:assert/strict';
import {golfPoints} from '../dist/zone-golf-score.js';
const E=globalThis.GvikScore,course='pay-and-play';
let cases=0;
for(const golfGender of ['m','w'])for(const tee of ['senior','knatte'])for(const hcp of [-40,0,120,150,360,540,560])for(let hole=1;hole<=9;hole++)for(const score of [1,3,4,5,9,10,33,'X',null]){
 const p={golfGender,tee,hcp},s=score==null?'-':score==='X'?'X':score.toString(36).toUpperCase(),r={c:course,g:golfGender,t:tee,h:Math.min(hcp,540),s:'-'.repeat(hole-1)+s+'-'.repeat(9-hole)};
 assert.equal(golfPoints(course,p,hole,score),E.points(r,hole-1));cases++;
}
assert.equal(golfPoints(course,{tee:'senior',hcp:180},1,4),null);
console.log(cases+' ordinary score calculations match the existing slope engine, including both tees and both tables.');
