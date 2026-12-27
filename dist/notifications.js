import {notificationModel,timeRemaining} from './notification-model.js?v=1';
const host=document.querySelector('[data-tee-notifications]');
const params=new URLSearchParams(location.search);
// The production shell owns notifications, not the embedded ZoneGolf maps or test pages.
if(host&&window.top===window.self&&!params.has('test')&&!params.has('zone-map')&&!location.pathname.includes('/test/')){
 let stopTimer=null;
 let currentUser=null,social=null,unsubscribe=null,subUid=null,ready=false,fromCache=false,failed=false,expiryTimer=null,watchEpoch=0;
 const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n};
 const button=el('button',null,'tee-notify-button');button.type='button';button.title='Notiser';button.setAttribute('aria-haspopup','dialog');button.setAttribute('aria-expanded','false');button.setAttribute('aria-controls','tee-notification-panel');
 // This SVG is a static interface icon; notification content is always textContent.
 button.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9"/><path d="M10 21h4"/></svg>';
 const badge=el('span',null,'tee-notify-count');badge.hidden=true;badge.setAttribute('aria-hidden','true');button.append(badge);host.append(button);
 const panel=el('dialog',null,'tee-notifications-panel');panel.id='tee-notification-panel';panel.setAttribute('aria-labelledby','tee-notify-title');
 const heading=el('div',null,'tee-notify-head'),title=el('h2','Notiser');title.id='tee-notify-title';const close=el('button','×','tee-notify-close');close.type='button';close.setAttribute('aria-label','Stäng notiser');close.autofocus=true;heading.append(title,close);
 const contents=el('div',null,'tee-notify-content');panel.append(heading,contents);document.body.append(panel);
 const announcement=el('span',null,'tee-notify-sr');announcement.setAttribute('role','status');announcement.setAttribute('aria-live','polite');host.append(announcement);
 const link=(text,hash,cls)=>{const a=el('a',text,cls||'tee-notify-link');a.href='konto.html'+hash;a.addEventListener('click',e=>{if(panel.open)panel.close();if(location.pathname.endsWith('/konto.html')){e.preventDefault();history.replaceState(null,'',hash);window.dispatchEvent(new CustomEvent('tee-notification-open',{detail:hash}))}});return a};
 function row(name,detail){const r=el('div',null,'tee-notify-row');r.append(el('strong',name),el('small',detail));return r}
 function section(label,count,hash){const block=el('section',null,'tee-notify-section'),head=el('div',null,'tee-notify-section-head');head.append(el('h3',label),el('span',String(count),'tee-notify-pill'));block.append(head);return {block,action:link('Visa och svara →',hash)}}
 function positionPanel(){if(!panel.open)return;const rect=button.getBoundingClientRect(),width=Math.min(360,window.innerWidth-24),top=Math.max(8,Math.min(rect.bottom+10,window.innerHeight-180));panel.style.left=Math.max(12,Math.min(window.innerWidth-width-12,rect.right-width))+'px';panel.style.top=top+'px';panel.style.maxHeight=Math.max(120,window.innerHeight-top-12)+'px'}
 button.onclick=()=>{if(!currentUser)return;if(panel.open){panel.close();return}render();panel.showModal();button.setAttribute('aria-expanded','true');positionPanel()};
 close.onclick=()=>panel.close();panel.addEventListener('close',()=>{button.setAttribute('aria-expanded','false');if(!host.hidden)button.focus({preventScroll:true})});
 panel.addEventListener('click',e=>{if(e.target!==panel)return;const r=panel.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)panel.close()});
 window.addEventListener('resize',positionPanel);
 function render(){
  clearTimeout(expiryTimer);const model=notificationModel(currentUser,social);
  host.hidden=!currentUser;document.body.classList.toggle('tee-notifications-active',!!currentUser);
  if(!currentUser){if(panel.open)panel.close();contents.replaceChildren();badge.hidden=true;announcement.textContent='';return}
  badge.hidden=model.count===0;badge.textContent=model.count>99?'99+':String(model.count);
  const known=model.verify||ready;
  const label=known?(model.count?model.count+' obesvarade notiser':'Inga nya notiser'):'Notiser – status inte hämtad';
  button.setAttribute('aria-label',label);if(announcement.textContent!==label)announcement.textContent=label;
  contents.replaceChildren();
  if(model.verify){const block=el('section',null,'tee-notify-section');block.append(el('h3','Verifiera e-postadressen'),el('p','Verifiera ditt konto för att kunna lägga till vänner och spela ZoneGolf.'),link('Verifiera kontot →','#verify-box'));contents.append(block);return}
  if(failed||fromCache)contents.append(el('p',failed?'Notiser kunde inte uppdateras. Öppna Mitt konto för att kontrollera.':'Senast hämtade uppgifter · väntar på anslutning','tee-notify-status'));
  if(!ready&&!failed)contents.append(el('p','Hämtar notiser…','tee-notify-status'));
  if(model.friends.length){const {block,action}=section('Vänförfrågningar',model.friends.length,'#friend-requests');for(const f of model.friends)block.append(row(f.alias,'Vill lägga till dig som vän'));block.append(action);contents.append(block)}
  if(model.invites.length){const {block,action}=section('Spelinbjudningar',model.invites.length,'#round-invites');for(const i of model.invites)block.append(row(i.alias+' bjuder in till ZoneGolf',(i.tee==='knatte'?'Knattetee':'Seniortee')+(i.shared?' · Delad mobil':' · Egen mobil')+' · '+timeRemaining(i.expiresAt)));block.append(action);contents.append(block)}
  if(ready&&!model.count)contents.append(el('p','Du har inga obesvarade förfrågningar.','tee-notify-empty'));
  if(model.outgoing.length){const block=el('section',null,'tee-notify-section');block.append(el('h3','Väntar på svar'));for(const o of model.outgoing)block.append(row(o.alias,'Skickad vänförfrågan'));block.append(link('Visa förfrågningar →','#friend-requests'));contents.append(block)}
  contents.append(link('Vänner och inbjudningar','#friends-box','tee-notify-all'));
  // Expiry and countdown run locally. No reads, writes or polling for time changes.
  if(model.nextExpiry!==null){const next=Math.max(50,model.nextExpiry-Date.now()+10);expiryTimer=setTimeout(render,Math.min(next,panel.open?60000:2147483647))}
 }
 function stop(){clearTimeout(stopTimer);watchEpoch++;if(unsubscribe)unsubscribe();unsubscribe=null;subUid=null}
 async function subscribe(){
  if(!currentUser?.emailVerified||document.visibilityState==='hidden'){stop();return}
  const uid=currentUser.uid;if(subUid===uid)return;stop();subUid=uid;const epoch=watchEpoch;
  try{
   const [{memberApp},{getFirestore,doc,onSnapshot}]=await Promise.all([import('./member-data.js?v=2'),import('https://www.gstatic.com/firebasejs/12.3.0/firebase-firestore.js')]);
   if(epoch!==watchEpoch||currentUser?.uid!==uid||document.visibilityState==='hidden')return;
   unsubscribe=onSnapshot(doc(getFirestore(memberApp),'tee_social',uid),{includeMetadataChanges:true},snap=>{
    if(epoch!==watchEpoch||currentUser?.uid!==uid)return;
    social=snap.data()||{};ready=true;fromCache=snap.metadata.fromCache;failed=false;
    if(document.visibilityState==='hidden')return;
    render();
    if(!fromCache&&social.zoneUpdate&&location.pathname.endsWith('/zonegolf.html'))window.dispatchEvent(new CustomEvent('tee-zone-update',{detail:{uid,...social.zoneUpdate}}));
   },()=>{if(epoch!==watchEpoch)return;failed=true;fromCache=ready;subUid=null;render()});
  }catch{if(epoch===watchEpoch){failed=true;subUid=null;render()}}
 }
 function authChanged(user){
  const changed=currentUser?.uid!==user?.uid||currentUser?.emailVerified!==user?.emailVerified;
  currentUser=user;
  if(changed){stop();social=null;ready=false;fromCache=false;failed=false;if(panel.open)panel.close()}
  render();void subscribe();
 }
 document.addEventListener('visibilitychange',()=>{
  clearTimeout(stopTimer);
  if(document.visibilityState==='hidden'){
   clearTimeout(expiryTimer);
   // Keep the existing private listener through a short screen lock, but
   // never start a new one, render updates or fetch a group while hidden.
   if(unsubscribe&&location.pathname.endsWith('/zonegolf.html')&&document.body.classList.contains('zone-playing')){
    stopTimer=setTimeout(()=>{if(document.visibilityState==='hidden')stop()},120000);
   }else stop();
   return;
  }
  render();
  if(unsubscribe&&!fromCache&&social?.zoneUpdate&&location.pathname.endsWith('/zonegolf.html')){
   window.dispatchEvent(new CustomEvent('tee-zone-update',{detail:{uid:currentUser.uid,...social.zoneUpdate}}));
  }
  void subscribe();
 });
 window.addEventListener('pagehide',()=>{stop();clearTimeout(expiryTimer)});
 window.addEventListener('pageshow',()=>{render();void subscribe()});
 try{const [{memberApp},{getAuth,onIdTokenChanged}]=await Promise.all([import('./member-data.js?v=2'),import('https://www.gstatic.com/firebasejs/12.3.0/firebase-auth.js')]);onIdTokenChanged(getAuth(memberApp),authChanged)}catch{host.hidden=true}
}
