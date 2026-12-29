import {test} from 'node:test';
import assert from 'node:assert/strict';
import {nameTerms,normalizeName,searchTerm,findPlayers,syncPlayerSearch,backfillPlayerSearch} from './player-search.js';
import {socialService} from './zone-social.js';
test('Swedish names support case-insensitive first name, last name and full name prefixes',()=>{
 const terms=nameTerms('  Äsa Östberg-Lind  ');
 for(const q of ['äS','ASA','öst','lind','Äsa Ös','ostberg lin'])assert.ok(terms.includes(searchTerm(q)),q);
 assert.equal(normalizeName('  ÅKE  Öst  '),'ake ost');
 assert.throws(()=>searchTerm('a'));assert.throws(()=>searchTerm('!!'));assert.throws(()=>searchTerm('a'.repeat(81)));
});
function fixture(data){
 const rows=new Map(Object.entries(data));
 const snapshot=(key)=>({id:key.split('/').at(-1),exists:rows.has(key),data:()=>structuredClone(rows.get(key))});
 const ref=key=>({key,get:async()=>snapshot(key)});
 const collection=name=>{
  const q=(opts={})=>({doc:id=>ref(name+'/'+id),orderBy:()=>q(opts),startAfter:cursor=>q({...opts,cursor}),where:(field,op,value)=>q({...opts,field,value}),limit:limit=>q({...opts,limit}),get:async()=>{
   let docs=[...rows.keys()].filter(k=>k.startsWith(name+'/')).sort().map(snapshot).filter(d=>!opts.cursor||d.id>opts.cursor).filter(d=>!opts.field||d.data()[opts.field]?.includes(opts.value)).slice(0,opts.limit);
   return {docs,size:docs.length};
  }});return q();
 };
 const db={doc:ref,collection,runTransaction:async cb=>{
  const batch=[];let wrote=false;
  const tx={get:async r=>{assert.equal(wrote,false);return r.get()},set:(r,v)=>{wrote=true;batch.push([r.key,v])},delete:r=>{wrote=true;batch.push([r.key,undefined])}};
  const out=await cb(tx);
  for(const [key,val] of batch){if(val===undefined)rows.delete(key);else rows.set(key,structuredClone(val))}
  return out;
 }};
 return {db,rows};
}
test('migration includes existing users; search exposes only alias, uid and request status; rename/delete sync',async()=>{
 const {db,rows}=fixture({'members/a':{name:'Anna Öst',h:55,g:'w'},'members/b':{name:'Bosse Östberg',h:20,homeClub:'Private'},'members/c':{name:'Cecilia Öst',h:70},'tee_social/a':{outgoing:{b:{uid:'b',alias:'Bosse Östberg'}}}});
 const result=await findPlayers(db,'a','ost');
 assert.deepEqual(result,{matches:[{uid:'b',alias:'Bosse Östberg',status:'sent'},{uid:'c',alias:'Cecilia Öst',status:'available'}],limited:false,indexing:false});
 assert.equal(rows.get('tee_search_state/player_names_v1').done,true);
 rows.set('members/b',{name:'Bosse Ny'});await syncPlayerSearch(db,'b');
 rows.delete('members/c');await syncPlayerSearch(db,'c');
 assert.deepEqual((await findPlayers(db,'a','ost')).matches,[]);
 assert.equal((await findPlayers(db,'a','ny')).matches[0].alias,'Bosse Ny');
});
test('migration is bounded and resumes without rewriting completed batches',async()=>{
 const input=Object.fromEntries(Array.from({length:105},(_,i)=>['members/u'+String(i).padStart(3,'0'),{name:'Anna '+i}]));
 const {db,rows}=fixture(input);assert.equal(await backfillPlayerSearch(db),false);
 assert.equal([...rows.keys()].filter(k=>k.startsWith('tee_player_search/')).length,100);
 assert.equal(await backfillPlayerSearch(db),true);assert.equal([...rows.keys()].filter(k=>k.startsWith('tee_player_search/')).length,105);
});
test('name search sends same friend request as code and rejects self, duplicates and missing profiles',async()=>{
 const {db,rows}=fixture({'members/a':{name:'Anna'},'members/b':{name:'Bosse'},'tee_social/a':{code:'ABC234'},'tee_social/b':{code:'BCD234'}});
 const charged=[];const svc=socialService(db,{chargeJoin:async key=>charged.push(key)});
 const found=await svc.handle('a',{op:'searchFriends',name:'bo'},0);
 assert.equal(found.matches[0].uid,'b');
 const sent=await svc.handle('a',{op:'sendFriend',targetUid:'b'},0);
 assert.deepEqual(sent.outgoing,[{uid:'b',alias:'Bosse'}]);
 assert.deepEqual(rows.get('tee_social/b').incoming.a,{uid:'a',alias:'Anna'});
 await assert.rejects(svc.handle('a',{op:'sendFriend',targetUid:'b'},0));
 await assert.rejects(svc.handle('a',{op:'sendFriend',targetUid:'a'},0));
 await assert.rejects(svc.handle('a',{op:'sendFriend',targetUid:'missing'},0));
 assert.ok(charged.includes('friend-search:a'));assert.ok(charged.includes('friend:a'));
 const accepted=await svc.handle('b',{op:'acceptFriend',uid:'a'},0);
 assert.equal(accepted.friends[0].uid,'a');
});
