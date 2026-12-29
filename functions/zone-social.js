import {requireThat,profilePlayerName,profileHandicap,addPlayer,controller,projection,validateTee,DEFAULT_CONFIG,hasActiveRound} from './zone-core.js';
import {findPlayers,searchTerm} from './player-search.js';
import {validCode,groupCode} from './zone-invites.js';
const day=86400000;
const clean=(s={})=>({code:s.code||'',friends:s.friends||{},incoming:s.incoming||{},outgoing:s.outgoing||{},invites:s.invites||{},...(s.zoneUpdate?{zoneUpdate:s.zoneUpdate}:{})});
const count=x=>Object.keys(x).length;
const safeId=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x)&&!['__proto__','constructor','prototype'].includes(x);
const publicSocial=(s,now)=>({nameSearch:true,code:s.code,friends:Object.values(s.friends),incoming:Object.values(s.incoming),outgoing:Object.values(s.outgoing),invites:Object.values(s.invites).filter(i=>i.expiresAt>now)});
export const isShortFriendCode=code=>typeof code==='string'&&/^[A-HJ-NP-Z2-9]{6}$/.test(code);
export const isFriendCode=code=>isShortFriendCode(code)||(typeof code==='string'&&/^[0-9A-F]{12}$/.test(code));
export async function reserveFriendCode(tx,codes,generate=groupCode){
 for(let attempt=0;attempt<12;attempt++){
  const code=generate(),ref=codes.doc(code);
  if(!(await tx.get(ref)).exists)return {code,ref};
 }
 requireThat(false,'Kunde inte skapa en unik vänkod. Försök igen.');
}
export function socialService(db,{groups,members,configRef,openEvent,chargeJoin,generateFriendCode=groupCode}){
 const social=db.collection('tee_social'),codes=db.collection('tee_friend_codes'),profiles=db.collection('members');
 const ops=new Set(['socialList','searchFriends','sendFriend','acceptFriend','declineFriend','removeFriend','inviteFriend','acceptRoundInvite','declineRoundInvite']);
 async function handle(uid,d,now){
  const op=d.op;
  if(op==='searchFriends'){const term=searchTerm(d.name);await chargeJoin('friend-search:'+uid,now);return findPlayers(db,uid,term)}
  if(op==='sendFriend')await chargeJoin('friend:'+uid,now);
  return db.runTransaction(async tx=>{
   const selfRef=social.doc(uid),self=clean((await tx.get(selfRef)).data());
   const profile=(await tx.get(profiles.doc(uid))).data(),alias=profilePlayerName(profile);
   if(op==='socialList'){
    // Existing 12-character codes remain lookup aliases. Migrate on the
    // next account load without modifying friendships, requests or invites.
    if(!isShortFriendCode(self.code)){const {code,ref}=await reserveFriendCode(tx,codes,generateFriendCode);self.code=code;tx.create(ref,{uid});tx.set(selfRef,self)}
    return publicSocial(self,now);
   }
   if(op==='declineRoundInvite'){requireThat(validCode(d.code),'Ogiltig kod.');delete self.invites[d.code];tx.set(selfRef,self);return publicSocial(self,now)}
   if(op==='acceptRoundInvite'){
    requireThat(validCode(d.code),'Ogiltig gruppkod.');const invite=self.invites[d.code];requireThat(invite&&invite.expiresAt>now,'Inbjudan har upphört.');
    requireThat(!invite.shared||d.consent===true,'Godkänn uttryckligen vem som får registrera åt dig.');
    const ref=groups.doc(d.code),g=(await tx.get(ref)).data(),ptr=(await tx.get(members.doc(uid))).data(),c=(await tx.get(configRef)).data()||DEFAULT_CONFIG;
    const previous=ptr&&ptr.code!==d.code?(await tx.get(groups.doc(ptr.code))).data():null;
    requireThat(!hasActiveRound(previous,uid),'Du är redan i en aktiv spelgrupp.');
    requireThat(g?.state==='lobby'&&g.members.some(m=>m.uid===invite.from&&controller(m)===invite.from)&&self.friends[invite.from],'Spelgruppen eller vänskapen är inte längre tillgänglig.');
    const event=g.mode==='training'?null:openEvent(c,g.eventId,g.mode,now);requireThat(g.mode==='training'||event,'Tävlingen är inte öppen.');
    if(!g.members.some(m=>m.uid===uid))addPlayer(g,{uid,alias,tee:validateTee(c,event,invite.tee),controller:invite.shared?invite.from:uid,hcp:profileHandicap(profile),golfGender:['m','w'].includes(profile?.g)?profile.g:null});
    delete self.invites[d.code];g.updatedAt=now;g.retentionAt=now;tx.set(ref,g);tx.set(members.doc(uid),{code:g.code});tx.set(selfRef,self);return publicSocial(self,now);
   }
   let other=d.uid;
   if(op==='sendFriend'){
    if(d.targetUid!==undefined){
     requireThat(safeId(d.targetUid)&&d.targetUid!==uid,'Ogiltig spelare.');
     other=d.targetUid;
    }else{
     const code=String(d.friendCode||'').trim().toUpperCase().replace(/[- ]/g,'');requireThat(isFriendCode(code),'Ange en giltig vänkod (6 tecken).');
     other=(await tx.get(codes.doc(code))).data()?.uid;requireThat(other&&other!==uid,'Vänkoden hittades inte eller är din egen.');
    }
   }
   requireThat(safeId(other)&&other!==uid,'Ogiltig vän.');
   const otherRef=social.doc(other),peer=clean((await tx.get(otherRef)).data());
   if(op==='sendFriend'){
    requireThat(count(self.outgoing)<20&&count(peer.incoming)<20&&count(self.friends)<100,'För många väntande förfrågningar eller vänner.');
    requireThat(!self.friends[other]&&!self.incoming[other]&&!self.outgoing[other],'Ni är redan vänner eller har en väntande förfrågan.');
    const name=profilePlayerName((await tx.get(profiles.doc(other))).data());
    self.outgoing[other]={uid:other,alias:name};peer.incoming[uid]={uid,alias};
   }else if(op==='acceptFriend'||op==='declineFriend'){
    requireThat(self.incoming[other]&&peer.outgoing[uid],'Förfrågan finns inte längre.');
    if(op==='acceptFriend'){requireThat(count(self.friends)<100&&count(peer.friends)<100,'Vänlistan är full.');const name=profilePlayerName((await tx.get(profiles.doc(other))).data());self.friends[other]={uid:other,alias:name};peer.friends[uid]={uid,alias}}
    delete self.incoming[other];delete peer.outgoing[uid];
   }else if(op==='removeFriend'){
    delete self.friends[other];delete peer.friends[uid];
   }else if(op==='inviteFriend'){
    requireThat(self.friends[other]&&peer.friends[uid],'Ni måste vara vänner först.');
    requireThat(validCode(d.code),'Ogiltig gruppkod.');
    const g=(await tx.get(groups.doc(d.code))).data(),c=(await tx.get(configRef)).data()||DEFAULT_CONFIG;
    requireThat(g?.state==='lobby'&&g.members.some(m=>m.uid===uid&&controller(m)===uid)&&g.members.length<4&&!g.members.some(m=>m.uid===other),'Spelgruppen är full eller låst.');
    const event=g.mode==='training'?null:openEvent(c,g.eventId,g.mode,now);requireThat(g.mode==='training'||event,'Tävlingen är inte öppen.');
    for(const k of Object.keys(peer.invites))if(peer.invites[k].expiresAt<=now)delete peer.invites[k];
    requireThat(count(peer.invites)<20||peer.invites[g.code],'Vännen har för många väntande inbjudningar.');
    peer.invites[g.code]={code:g.code,from:uid,alias,shared:d.shared===true,tee:validateTee(c,event,d.tee),expiresAt:now+day};
    tx.set(otherRef,peer);return publicSocial(self,now);
   }else requireThat(false,'Okänd åtgärd.');
   tx.set(selfRef,self);tx.set(otherRef,peer);return publicSocial(self,now);
  });
 }
 return {ops,handle};
}
