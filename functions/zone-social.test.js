import {test} from 'node:test';
import assert from 'node:assert/strict';
import {socialService,isFriendCode,isShortFriendCode,reserveFriendCode} from './zone-social.js';
test('friends use six unambiguous characters, still accept old codes',()=>{
 assert.ok(isShortFriendCode('ABCD23'));
 assert.ok(isFriendCode('ABCDEF012345'));
 assert.ok(!isShortFriendCode('ABCDEF012345'));
 for(const code of ['ABC','AAAAA0','AAAAAI','AAAAAO','AAAAA1','AAAAAAAA','abcd23','1234567890123'])assert.equal(isFriendCode(code),false);
});
test('friend code reservation retries collisions and fails without overwriting',async()=>{
 const codes={doc:code=>code},tx={get:async code=>({exists:code==='AAAAAA'})};
 const candidates=['AAAAAA','BBBBBB'];
 assert.deepEqual(await reserveFriendCode(tx,codes,()=>candidates.shift()),{code:'BBBBBB',ref:'BBBBBB'});
 await assert.rejects(reserveFriendCode(tx,codes,()=> 'AAAAAA'));
});
test('existing friend code migrates once without losing friends or old lookup alias',async()=>{
 const store=new Map([['tee_social/a',{code:'ABCDEF012345',friends:{b:{uid:'b',alias:'B'}},incoming:{c:{uid:'c',alias:'C'}},outgoing:{},invites:{}}],['tee_friend_codes/ABCDEF012345',{uid:'a'}],['members/a',{name:'Anna'}],['members/b',{name:'Bo'}]]);
 const collection=name=>({doc:id=>name+'/'+id});
 const db={collection,runTransaction:async fn=>{const queued=[];let wrote=false;const tx={get:async ref=>{assert.equal(wrote,false);return {exists:store.has(ref),data:()=>structuredClone(store.get(ref))}},create:(ref,data)=>{wrote=true;assert.ok(!store.has(ref));queued.push([ref,data])},set:(ref,data)=>{wrote=true;queued.push([ref,data])}};const out=await fn(tx);queued.forEach(([k,v])=>store.set(k,structuredClone(v)));return out}};
 const svc=socialService(db,{chargeJoin:async()=>{},generateFriendCode:()=> 'ABC234'});
 const result=await svc.handle('a',{op:'socialList'},0);
 assert.equal(result.code,'ABC234');assert.equal(result.friends[0].uid,'b');assert.equal(result.incoming[0].uid,'c');
 assert.equal(store.get('tee_friend_codes/ABCDEF012345').uid,'a');assert.equal(store.get('tee_friend_codes/ABC234').uid,'a');
 assert.equal((await svc.handle('a',{op:'socialList'},1)).code,'ABC234');
});
