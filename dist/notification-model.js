// Display-only projection of the signed-in member's own social document.
const values=x=>x&&typeof x==='object'?Object.values(x):[];
export function notificationModel(user,social,now=Date.now()){
 if(!user)return {count:0,friends:[],invites:[],outgoing:[],verify:false,nextExpiry:null};
 if(!user.emailVerified)return {count:1,friends:[],invites:[],outgoing:[],verify:true,nextExpiry:null};
 const friends=values(social?.incoming).filter(x=>x&&typeof x.alias==='string');
 const invites=values(social?.invites).filter(x=>x&&typeof x.alias==='string'&&Number.isFinite(x.expiresAt)&&x.expiresAt>now).sort((a,b)=>a.expiresAt-b.expiresAt);
 const outgoing=values(social?.outgoing).filter(x=>x&&typeof x.alias==='string');
 return {count:friends.length+invites.length,friends,invites,outgoing,verify:false,nextExpiry:invites[0]?.expiresAt??null};
}
export function timeRemaining(expiresAt,now=Date.now()){
 const minutes=Math.max(0,Math.ceil((expiresAt-now)/60000));
 if(minutes<60)return minutes+' min kvar';
 const hours=Math.floor(minutes/60),rest=minutes%60;
 return hours+' tim'+(rest?' '+rest+' min':'')+' kvar';
}
