import * as M from './member-data.js?v=2';
const key='gvik-rounds-v1';
window.TeeMember={uid:null,profile:null,link:async(code,uid)=>M.link(code,uid)};
M.watch(async u=>{
 window.TeeMember.uid=u?.emailVerified?u.uid:null;window.TeeMember.profile=null;
 if(!u?.emailVerified)return;
 try{const p=await M.profile();if(M.user()?.uid===u.uid)window.TeeMember.profile=p}catch{}
});
