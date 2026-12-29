import {initializeApp} from 'firebase-admin/app';
import {getFirestore} from 'firebase-admin/firestore';
import {onCall,HttpsError} from 'firebase-functions/v2/https';
import {onDocumentWritten} from 'firebase-functions/v2/firestore';
import {syncPlayerSearch,backfillPlayerSearch} from './player-search.js';
import {onSchedule} from 'firebase-functions/v2/scheduler';
import {randomInt,createHash,randomUUID} from 'node:crypto';
import {DEFAULT_CONFIG,COURSE,ADMIN,clone,requireThat,ZoneError,cleanConfig,scoringConfig,profilePlayerName,profileHandicap,validZoneHcp,availableTees,eventTees,validateTee,newGroup,joinGroup,addPlayer,controller,markerAccount,startGroup,hasActiveRound,exitRound,apply,projection,reviewApproved,leaderboardRows,calendarPeriods,boardPartition} from './zone-core.js';

import {socialService} from './zone-social.js';
import {groupCode,validCode,nextJoinQuota} from './zone-invites.js';

initializeApp();const db=getFirestore(),configRef=db.doc('zonegolf_config/current');
const groups=db.collection('zonegolf_groups'),members=db.collection('zonegolf_members'),attempts=db.collection('zonegolf_attempts'),board=db.collection('zonegolf_leaderboard');
const venues={[COURSE]:{id:COURSE,club:'Örebro City Golf & Country Club',name:'Pay & Play'}};
const region='europe-west1';
const key=(...parts)=>createHash('sha256').update(parts.join('\x00')).digest('hex');
const validReq=x=>typeof x==='string'&&/^[0-9a-f-]{36}$/i.test(x);
function auth(req,admin=false){const uid=req.auth?.uid;requireThat(uid&&(admin?uid===ADMIN:req.auth.token.email_verified===true),admin?'Endast tävlingsledningen.':'Logga in med verifierad e-post.','permission-denied');return uid}
async function config(){return (await configRef.get()).data()||clone(DEFAULT_CONFIG)}
function openEvent(c,id,mode,now){return c.competitions.find(e=>e.id===id&&e.mode===mode&&e.active&&now>=e.start&&now<=e.end)}
function shuffle(values){const a=[...values];for(let i=a.length-1;i>0;i--){const j=randomInt(i+1);[a[i],a[j]]=[a[j],a[i]]}return a}
function writeBoard(tx,g,only=null){
 // Rows exist only for full approved/corrected rounds; edits replace/remove rows.
 const rows=leaderboardRows(g);for(const m of g.members.filter(m=>!m.guest&&(!only||m.uid===only))){const ref=board.doc(key(g.code,m.uid)),row=rows.find(x=>x.uid===m.uid);
  if(row)tx.set(ref,row);else tx.delete(ref)}
}
// Keep failed join attempts outside the membership transaction, so a failed
// lookup cannot roll back its quota. Only joins incur these extra operations.
async function chargeJoin(uid,now){
 const ref=db.collection('zonegolf_join_limits').doc(key(uid));
 await db.runTransaction(async tx=>{
  const snap=await tx.get(ref),next=nextJoinQuota(snap.data(),now);
  requireThat(next,'För många anslutningsförsök. Försök igen om några minuter.','resource-exhausted');
  tx.set(ref,next);
 });
}
// Reuse the private social-document subscription. One small update per
// affected account, never for ordinary GPS or stroke registrations.
function signalRound(tx,g,requestId,now,reason,only=null){
 // Per-recipient ordering survives concurrent requests, discarded deliveries
 // and clock ties. Only touch the group already being written by this action.
 const entry=reason==='score-approved'&&g.flowV2?g.audit.at(-1):null;
 const index=entry?g.members.findIndex(m=>m.uid===entry.target):-1;
 const result=index>=0?g.players[entry.target]?.holes[entry.resultHole-1]:null;
 for(const [slot,m] of g.members.entries()){
  const uid=m.uid;
  if(m.guest||(g.withdrawals?.[uid]&&g.withdrawals[uid].at!==now)||(only&&!only.has(uid)))continue;
  const zoneUpdate={code:g.code,id:requestId,at:now,reason};
  if(g.flowV2){
   g.signalSeq??={};zoneUpdate.seq=g.signalSeq[slot]=(g.signalSeq[slot]||0)+1;
   if(result?.status==='approved'&&[entry.target,controller(g.members[index])].includes(uid)){
    // Only the recipient's own confirmed score. No positions or other players' data.
    zoneUpdate.approved={slot:index,hole:entry.resultHole,current:g.hole,score:result.score,bonus:result.gpsBonus||0};
   }
  }
  tx.set(db.collection('tee_social').doc(uid),{zoneUpdate},{mergeFields:['zoneUpdate']});
 }
}
const social=socialService(db,{groups,members,configRef,openEvent,chargeJoin});
async function operation(req){
 const d=req.data||{},op=d.op,now=Date.now();
 if(op==='public'){
  const c=await config();return {ordinaryGolfScore:true,sharedPlayers:true,roundExit:true,competitionDiscard:true,markerScoreAdjustment:true,markerZoneReview:true,parScoring:true,fairwayScoring:true,manualStrokeReview:true,reopenReview:true,postHoleReview:true,unifiedFairway:true,hcpFairwayBonus:true,par3Fairway:true,trainingEditing:true,manualPositions:true,flowV2:true,compactSignals:true,gpsBonus:50,enabled:c.enabled,course:COURSE,courses:Object.keys(c.courses).map(id=>venues[id]&&({...venues[id],tees:availableTees(c)})).filter(Boolean),classes:c.classes,competitions:c.enabled?c.competitions.filter(e=>e.active&&now>=e.start&&now<=e.end).map(e=>({id:e.id,name:e.name,mode:e.mode,className:e.className,allowPair:e.allowPair,course:e.course||COURSE,allowedTees:eventTees(e)})):[]};
 }
 if(op==='leaderboard'){
  const uid=d.personal?auth(req):null;
  // One composite-index query, limited to 100 matching rows. No scan of
  // unrelated results and no leaderboard writes during the round.
  const dates=calendarPeriods(now),period=dates[d.period]||dates.all;
  const className=String(d.className||'').slice(0,32),event=String(d.competition||'').slice(0,48);
  if(d.course&&d.course!==COURSE)return {rows:[],limited:false};
  const partition=version=>boardPartition(period,className,event,uid||'',version);
  const query=d.legacy===true?board.where('partitions','array-contains-any',[partition(''),partition('gps-bonus-v1'),partition('hcp-fairway-v1'),partition('hcp-fairway-all-v2')]):board.where('partitions','array-contains',partition('manual-zones-v1'));
  const records=await query.orderBy('score','desc').limit(100).get();
  return {rows:records.docs.map(x=>{const {uid,partitions,...safe}=x.data();return safe}),limited:records.size===100};
 }
 if(op==='adminConfig'){auth(req,true);return scoringConfig(await config())}
 if(op==='adminSaveConfig'){
  const uid=auth(req,true);requireThat(validReq(d.requestId),'Ogiltigt anrops-ID.','invalid-argument');
  const log=db.collection('zonegolf_audit').doc(key(uid,d.requestId));
  return db.runTransaction(async tx=>{const [snapshot,seen]=await Promise.all([tx.get(configRef),tx.get(log)]);if(seen.exists)return snapshot.data();
   const old=snapshot.data()||DEFAULT_CONFIG;requireThat(d.config?.version===old.version,'Inställningarna har ändrats. Ladda om.');
   const next=scoringConfig(cleanConfig(d.config,old.version+1));tx.set(configRef,next);tx.set(log,{uid,at:now,action:'config',before:old,after:next});return next;});
 }
 if(op==='adminGroups'){
  auth(req,true);const snap=await groups.orderBy('createdAt','desc').limit(50).get();return snap.docs.map(x=>{const g=x.data();return {code:g.code,mode:g.mode,state:g.state,hole:g.hole,event:g.eventId,createdAt:g.createdAt,members:g.members.map(m=>m.alias)}});
 }
 if(op==='adminInspect'){
  auth(req,true);requireThat(validCode(d.code),'Ogiltig gruppkod.','invalid-argument');const g=(await groups.doc(d.code).get()).data();requireThat(g,'Gruppen finns inte.','not-found');return g;
 }
 const admin=op==='adminStart'||op==='adminResolve'||op==='adminApproveMarker';
 const uid=auth(req,admin);
 if(social.ops.has(op))return social.handle(uid,d,now);
 if(op==='resume'){
  const ptr=(await members.doc(uid).get()).data();if(!ptr)return null;const g=(await groups.doc(ptr.code).get()).data();return g?projection(g,uid):null;
 }
 if(op==='create'||op==='join'){
  const c=await config();requireThat(c.enabled,'ZoneGolf är ännu inte öppet.');
  if(d.course!==undefined)requireThat(d.course===COURSE&&c.courses[d.course],'Banan är inte öppen för ZoneGolf.','invalid-argument');
  const joinCode=String(d.code||'').trim().toUpperCase();
  if(op==='join')requireThat(validCode(joinCode),'Kontrollera gruppkoden.','invalid-argument');
  if(op==='join')await chargeJoin(uid,now);
  // Retry with fresh random candidates on collision; never overwrite a group.
  for(let candidate=0;candidate<5;candidate++){
   const code=op==='create'?groupCode():joinCode;
   try{return await db.runTransaction(async tx=>{
   const pointer=await tx.get(members.doc(uid));
   const previous=pointer.exists?(await tx.get(groups.doc(pointer.data().code))).data():null;
   if(hasActiveRound(previous,uid)) {
    if(op==='create'||previous.code===code)return projection(previous,uid);
    throw new ZoneError('failed-precondition','Du är redan i en aktiv spelgrupp.');
   }
   const ref=groups.doc(code),snap=await tx.get(ref);
   // Ignore any legacy client-supplied alias. The profile is authoritative.
   const profile=(await tx.get(db.collection('members').doc(uid))).data();
   const alias=profilePlayerName(profile);
   let g;
   if(op==='create'){
    if(snap.exists)throw new ZoneError('already-exists','Gruppkoden används redan.');
    const event=d.mode==='training'?null:openEvent(c,d.eventId,d.mode,now);
    if(d.mode!=='training')requireThat(event&&(event.course||COURSE)===(d.course??COURSE),'Välj en öppen tävling på den valda banan.');
    g=newGroup(code,uid,alias,d.mode,d.eventId,now,validateTee(c,event,d.tee),profileHandicap(profile));
   }else{requireThat(snap.exists,'Spelgruppen hittades inte.','not-found');g=snap.data();
    const event=g.mode==='training'?null:openEvent(c,g.eventId,g.mode,now);requireThat(g.mode==='training'||event,'Tävlingen är inte öppen.');
    joinGroup(g,uid,alias,validateTee(c,event,d.tee),profileHandicap(profile));}
   const joined=g.members.find(m=>m.uid===uid);if(['m','w'].includes(profile?.g))joined.golfGender=profile.g;
   g.retentionAt=now;tx.set(ref,g);tx.set(members.doc(uid),{code});return projection(g,uid,false,d.configVersion);
   });}catch(e){if(op!=='create'||!(e instanceof ZoneError)||e.code!=='already-exists')throw e}
  }
  throw new ZoneError('resource-exhausted','Kunde inte skapa en unik gruppkod. Försök igen.');
 }
 requireThat(validCode(d.code),'Ogiltig gruppkod.','invalid-argument');
 const ref=groups.doc(d.code);
 if(op==='reviewHole'){
  const g=(await ref.get()).data();requireThat(g,'Gruppen finns inte.','not-found');return reviewApproved(g,uid,d.markerTarget,d.reviewHole,now);
 }
 if(op==='receiptStatus'){
  requireThat(validReq(d.requestId),'Ogiltigt anrops-ID.','invalid-argument');
  const g=(await ref.get()).data();requireThat(g&&g.members.some(m=>m.uid===uid),'Du tillhör inte gruppen.','permission-denied');
  return {saved:!!g.receipts?.[key(uid,d.requestId)],group:projection(g,uid,false,d.configVersion)};
 }
 if(op==='view'){
  const g=(await ref.get()).data();requireThat(g,'Gruppen finns inte.','not-found');return projection(g,uid,false,d.configVersion);
 }
 requireThat(validReq(d.requestId),'Ogiltigt anrops-ID.','invalid-argument');
 const receiptKey=key(uid,d.requestId);
 return db.runTransaction(async tx=>{
  const snapshot=await tx.get(ref);
  requireThat(snapshot.exists,'Gruppen finns inte.','not-found');const g=snapshot.data();
  // Withdrawal is idempotent by player/account, not by a pending GPS receipt.
  // It is intentionally not tied to the currently displayed hole.
  if(op==='withdraw'){
   const wasActive=g.state==='active',exit=exitRound(g,uid,now);
   if(!exit.changed)return projection(g,uid,false,d.configVersion);
   // A previous group may be retried after a network interruption; never
   // delete an attempt that belongs to a newer group.
   const refs=exit.released.map(id=>attempts.doc(key(g.eventId,id)));
   const snaps=await Promise.all(refs.map(r=>tx.get(r)));
   snaps.forEach((s,i)=>{if(s.exists&&s.data().code===g.code)tx.delete(refs[i])});
   g.retentionAt=now;if(g.state==='complete')writeBoard(tx,g);
   if(wasActive)signalRound(tx,g,d.requestId,now,'withdraw');
   tx.set(ref,g);
   return projection(g,uid,false,d.configVersion);
  }
  const prior=g.receipts?.[receiptKey],receipt=JSON.stringify([op,d.playerId||null,d.markerTarget||null,d.target||null,...(['undoTraining','editTraining'].includes(op)?[d.reviewHole,d.expectedRevision]:op==='reviseScore'?[d.reviewHole,d.expectedVerifiedAt]:op==='registerPosition'?[d.hole,d.expectedStroke,d.zoneId]:op==='saveGolfScore'?[d.scoreHole,d.scores]:g.flowV2?[d.hole??null,d.reviewHole??null]:[])]);
  if(prior){requireThat(prior===op||prior===receipt,'Anrops-ID har redan använts.','invalid-argument');return op==='leave'?null:projection(g,uid,admin,d.configVersion)}
  g.receipts??={};
  requireThat(Object.keys(g.receipts).length<2500,'Rundan har nått gränsen för registreringar. Kontakta tävlingsledningen.');
  g.receipts[receiptKey]=receipt;
  const previousHole=g.hole,previousState=g.state;
  const playerId=d.playerId||uid,wasPlayerLocked=!!g.players?.[playerId]?.holes?.[g.hole-1]?.playerLocked;
  if(op==='addGuest'){
   requireThat(g.members.some(m=>m.uid===uid&&controller(m)===uid),'Du tillhör inte gruppen.','permission-denied');
   const c=(await tx.get(configRef)).data()||DEFAULT_CONFIG,event=g.mode==='training'?null:openEvent(c,g.eventId,g.mode,now);
   requireThat(g.mode==='training'||event,'Tävlingen är inte öppen.');
   const alias=typeof d.alias==='string'?d.alias.trim():'';
   const hcp=d.hcp??0;requireThat(validZoneHcp(hcp),'Ange HCP mellan +4,0 och 56,0.','invalid-argument');
   addPlayer(g,{uid:'guest-'+randomUUID(),alias,tee:validateTee(c,event,d.tee),guest:true,controller:uid,hcp,golfGender:['m','w'].includes(d.golfGender)?d.golfGender:null});
  }else if(op==='leave'){
   requireThat(g.members.some(m=>m.uid===uid),'Du tillhör inte gruppen.','permission-denied');
   requireThat(g.state==='lobby','Du kan inte lämna en påbörjad tävlingsrunda.');
   const removed=g.members.filter(m=>m.uid===uid||controller(m)===uid);g.members=g.members.filter(m=>!removed.includes(m));if(g.owner===uid)g.owner=g.members.map(controller)[0]||'';g.state=g.members.length?'lobby':'cancelled';g.updatedAt=now;
   g.retentionAt=now;tx.set(ref,g);for(const m of removed)if(!m.guest)tx.delete(members.doc(m.uid));return null;
  }else if(op==='start'||op==='adminStart'){
   requireThat(g.state==='lobby'&&(admin||g.owner===uid),'Endast gruppskaparen eller administratören kan starta.','permission-denied');
   requireThat(g.mode!=='championship'||admin,'Tävlingsledningen startar mästerskapet.');
   const c=(await tx.get(configRef)).data()||DEFAULT_CONFIG,event=openEvent(c,g.eventId,g.mode,now);
   // Only pre-existing lobbies need additional profile reads. New members
   // already have their handicap captured during membership entry.
   const missing=g.members.filter(m=>!m.guest&&!validZoneHcp(m.hcp));
   const profiles=await Promise.all(missing.map(m=>tx.get(db.collection('members').doc(m.uid))));
   missing.forEach((m,i)=>{m.hcp=profileHandicap(profiles[i].data())});
   if(g.mode!=='training'){
    const registered=g.members.filter(m=>!m.guest),refs=registered.map(m=>attempts.doc(key(g.eventId,m.uid))),snaps=await Promise.all(refs.map(r=>tx.get(r)));
    requireThat(snaps.every(s=>!s.exists),'En spelare har redan påbörjat den här tävlingen.');
    // One attempt per event/UID. Only a discarded ordinary competition releases it.
    refs.forEach((r,i)=>tx.create(r,{code:g.code,uid:registered[i].uid,eventId:g.eventId,at:now}));
   }
   const order=admin&&Array.isArray(d.order)?d.order:shuffle(g.members.map(m=>m.uid));startGroup(g,c,event,order,now,true);
  }else {
   // Stale double clicks from the last hole must never mutate the next one.
   if(!admin&&!['reviseScore','saveGolfScore'].includes(op)&&!(g.flowV2&&['approve','adjustScore','confirmHandover','dispute','propose'].includes(op)))requireThat(d.hole===g.hole,'Hålet har ändrats. Uppdatera sidan.');
   apply(g,uid,op,d,now,d.requestId,admin);
  }
  g.updatedAt=now;g.retentionAt=now;
  if(g.state==='complete'&&(!g.manualPositions||g.mode!=='training'||g.convertedFromCompetition)&&!['undoTraining','editTraining','saveGolfScore'].includes(op))writeBoard(tx,g,op==='reviseScore'?d.markerTarget:null);
  if(['start','adminStart','adminApproveMarker'].includes(op))signalRound(tx,g,d.requestId,now,op);
  else if(g.postHoleReview&&(g.mode!=='training'||g.manualPositions)&&(g.hole!==previousHole||g.state!==previousState))signalRound(tx,g,d.requestId,now,'hole-advanced',new Set(g.members.filter(m=>m.uid!==uid).map(m=>m.uid)));
  // The hand-off to the next tee already notifies the other phones.
  // Hole nine has no next tee, so notify its markers individually.
  else if(g.postHoleReview&&(!g.flowV2||previousHole===9)&&g.mode!=='training'&&['check','lockPlayer','remeasureGreen','registerPosition'].includes(op)&&!wasPlayerLocked&&g.players?.[playerId]?.holes?.[previousHole-1]?.playerLocked){
   const marker=markerAccount(g,playerId);
   if(marker)signalRound(tx,g,d.requestId,now,'review-ready',new Set([marker]));
  }else if(['adjustScore','reviseScore','adminResolve'].includes(op)||g.postHoleReview&&op==='approve'){
   const target=g.members.find(m=>m.uid===g.audit.at(-1)?.target);
   if(target)signalRound(tx,g,d.requestId,now,op==='approve'?'score-approved':'score-adjusted',new Set([target.uid,controller(target)]));
  }
  requireThat(Buffer.byteLength(JSON.stringify(g),'utf8')<700000,'Rundan har nått lagringsgränsen. Kontakta tävlingsledningen.');
  tx.set(ref,g);
  return projection(g,uid,admin,d.configVersion);
 });
}
export const zoneGolf=onCall({region,maxInstances:5,timeoutSeconds:60},async req=>{try{return await operation(req)}catch(e){if(e instanceof ZoneError)throw new HttpsError(e.code,e.message);console.error('ZoneGolf operation failed',e?.code||e?.name);throw new HttpsError('internal','Kunde inte slutföra åtgärden. Försök igen.')}});
// Private name index is updated only when a golf profile's name changes.
export const zoneGolfPlayerSearchIndex=onDocumentWritten({region,document:'members/{uid}',maxInstances:3,retry:true},async event=>{
 if(event.data?.before.data()?.name===event.data?.after.data()?.name)return;
 await syncPlayerSearch(db,event.params.uid);
});
// Remove raw positions and exact event timestamps after 30 days of inactivity.
// Receipts store no position data; old active groups are expired without rankings.
export const zoneGolfRetention=onSchedule({region,schedule:'every day 03:00',timeZone:'Europe/Stockholm'},async()=>{
 // Continue bounded one-time migration even if nobody is searching.
 try{await backfillPlayerSearch(db)}catch(e){console.error('Player directory migration failed',e?.code||e?.name)}
 const cutoff=Date.now()-30*86400000;
 const snap=await groups.where('retentionAt','<',cutoff).orderBy('retentionAt').limit(100).get();
 for(const doc of snap.docs)await db.runTransaction(async tx=>{
  const g=(await tx.get(doc.ref)).data();if(!g||g.updatedAt>=cutoff||g.purgedAt)return;
  for(const p of Object.values(g.players||{}))for(const h of p.holes){
   delete h.gpsRevisions;delete h.pendingGreen;h.checks=h.checks.map(({id,seq,stroke,zone,base,multiplier,points})=>({id,seq,stroke,zone,base,multiplier,points}));
   h.strokes=h.strokes.map(({id,seq,kind,voided})=>({id,seq,kind,voided}));
   h.startedAt=h.startedAt?1:null;
  }
  if(['lobby','active'].includes(g.state))g.state='expired';
  g.purgedAt=Date.now();delete g.retentionAt;g.updatedAt=Date.now();tx.set(doc.ref,g);
 });
});
