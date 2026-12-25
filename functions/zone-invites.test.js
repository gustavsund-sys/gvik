import {test} from 'node:test';
import assert from 'node:assert/strict';
import {groupCode,validCode,CODE_ALPHABET,nextJoinQuota,JOIN_LIMIT,JOIN_WINDOW_MS} from './zone-invites.js';
test('six cryptographically random characters, legacy codes accepted',()=>{
 assert.equal(CODE_ALPHABET.length,32);
 assert.equal(new Set(CODE_ALPHABET).size,32);
 const codes=Array.from({length:100},()=>groupCode());
 assert.ok(codes.every(c=>c.length===6&&validCode(c)));
 assert.ok(new Set(codes).size>90);
 assert.ok(validCode('A1B2C3D4E5F60789'));
 for(const code of ['ABC','AAAAA0','AAAAAI','AAAAAO','AAAAA1','AAAAAAAA','aabbcc','<script>'])assert.equal(validCode(code),false);
});
test('join attempts limited per account and reset next window',()=>{
 let quota;for(let i=0;i<JOIN_LIMIT;i++){quota=nextJoinQuota(quota,0);assert.equal(quota.count,i+1)}
 assert.equal(nextJoinQuota(quota,JOIN_WINDOW_MS-1),null);
 assert.deepEqual(nextJoinQuota(quota,JOIN_WINDOW_MS),{window:1,count:1});
});
