// Private directory. Clients never read the collection directly.
import {FieldPath} from 'firebase-admin/firestore';
import {requireThat,profilePlayerName} from './zone-core.js';

export const normalizeName=value=>String(value||'').normalize('NFKD').replace(/\p{M}/gu,'').toLocaleLowerCase('sv-SE').replace(/[^\p{L}\p{N}]+/gu,' ').trim().replace(/ +/g,' ');
export function nameTerms(name){
 const words=normalizeName(name).split(' ').filter(Boolean),terms=new Set();
 for(let i=0;i<words.length;i++){
  const chars=Array.from(words.slice(i).join(' '));
  for(let n=2;n<=chars.length;n++)if(chars[n-1]!==' ')terms.add(chars.slice(0,n).join(''));
 }
 return [...terms].sort();
}
export function searchTerm(value){
 const term=typeof value==='string'&&value.length<=80?normalizeName(value):'';
 requireThat(Array.from(term).length>=2&&Array.from(term).length<=48,'Skriv minst två tecken i spelnamnet.','invalid-argument');
 return term;
}
const index=db=>db.collection('tee_player_search');
const profileRef=(db,uid)=>db.collection('members').doc(uid);
function entry(profile){
 const alias=typeof profile?.name==='string'?profile.name.trim():'';
 return alias&&alias.length<=24?{alias,terms:nameTerms(alias)}:null;
}
function writeIndex(tx,db,uid,profile){
 const ref=index(db).doc(uid),value=entry(profile);
 if(value)tx.set(ref,value);else tx.delete(ref);
}
// Always read the current profile inside the transaction, even if a trigger fires late.
export async function syncPlayerSearch(db,uid){
 await db.runTransaction(async tx=>writeIndex(tx,db,uid,(await tx.get(profileRef(db,uid))).data()));
}
// One-time bounded migration of existing profiles. Repeated searches after migration
// cost one status read; no profile scan, and no work during game rounds.
export async function backfillPlayerSearch(db){
 const progress=db.doc('tee_search_state/player_names_v1'),batchSize=100;
 if((await progress.get()).data()?.done)return true;
 return db.runTransaction(async tx=>{
  const state=(await tx.get(progress)).data()||{};
  if(state.done)return true;
  let q=db.collection('members').orderBy(FieldPath.documentId()).limit(batchSize);
  if(state.cursor)q=q.startAfter(state.cursor);
  const rows=(await tx.get(q)).docs;
  for(const row of rows)writeIndex(tx,db,row.id,row.data());
  const done=rows.length<batchSize;
  tx.set(progress,{done,cursor:rows.at(-1)?.id||state.cursor||''});
  return done;
 });
}
export async function findPlayers(db,uid,term){
 const [profile,social]=await Promise.all([profileRef(db,uid).get(),db.collection('tee_social').doc(uid).get()]);
 profilePlayerName(profile.data());
 const complete=await backfillPlayerSearch(db);
 const snap=await index(db).where('terms','array-contains',term).limit(21).get(),s=social.data()||{};
 const matches=snap.docs.filter(row=>row.id!==uid).slice(0,20).map(row=>{
  const {alias}=row.data(),id=row.id;
  const status=s.friends?.[id]?'friend':s.outgoing?.[id]?'sent':s.incoming?.[id]?'incoming':'available';
  return {uid:id,alias,status};
 }).sort((a,b)=>a.alias.localeCompare(b.alias,'sv'));
 return {matches,limited:snap.size===21,indexing:!complete};
}
