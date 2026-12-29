import {golfEntry,golfCard,showGolfEditor} from './zone-golf-score.js?v=2';
import {showTrainingEditor,showPositionPicker} from './zone-training-editor.js?v=2';
import {holeTransition,shotButtonLabel,transitionPanel,playerSwitchRow} from './zone-hole-transition.js?v=4';
const $=id=>document.getElementById(id);
let api,info=null,group=null,busy=false,tab='mine',pending=null,refreshing=false,page='play',generation=0,profileName=null;
let selectedPlayer=null,selectedMarker=null,gpsAbort=null,queuedExit=null,reopened=null;
let pushedUpdate=null,lastPushId=null;
const controlled=()=>group?.controlled??(group?.mine?[{uid:api.user().uid,alias:profileName,...group.mine}]:[]);
const marking=()=>[...(group?.marking??(group?.marker?[group.marker]:[]))].sort((a,b)=>Number(!!b.summary&&['verify','dispute'].includes(b.status))-Number(!!a.summary&&['verify','dispute'].includes(a.status))||(a.reviewHole||0)-(b.reviewHole||0));
const keyFor=p=>p?.reviewKey||p?.uid;
const selected=(list,id)=>list.find(p=>keyFor(p)===id)||list.find(p=>p.uid===id)||list[0];
const playerName=p=>{if(!p)return '';const same=group?.members?.filter(m=>m.alias.toLocaleLowerCase('sv-SE')===p.alias.toLocaleLowerCase('sv-SE'))||[];return p.alias+(same.length>1?' · Spelare '+(group.members.findIndex(m=>m.uid===p.uid)+1):'')};
function playerPicker(list,current,onSelect,role){
 const compact=group?.manualPositions&&role==='Du registrerar för';
 const box=h('div',null,'player-picker'+(compact?' compact-player-picker'+(list.length>1?' shared-player-picker':''):''));box.append(h('small',role));
 if(list.length>1&&!compact){const row=h('div',null,'player-options');for(const p of list){const b=button(playerName(p)+(p.reviewHole?' · Hål '+p.reviewHole:'')+(p.guest?' · Gäst':''),()=>{if(busy)return;onSelect(keyFor(p));render()},keyFor(p)===keyFor(current)?'selected':'outline');b.setAttribute('aria-pressed',String(keyFor(p)===keyFor(current)));row.append(b)}box.append(row)}
 if(current){box.append(h('strong',playerName(current),'current-player'),h('small',teeName(current.tee)+(current.guest?' · Gäst – ej officiell topplista':'')));}
 return box;
}
const statuses={'not-started':'Klar för tee',active:'Pågår','wait-marker':'Väntar på markör','wait-player':'Väntar på spelare',verify:'Väntar på verifiering',dispute:'Avvikelse',approved:'Godkänd',rejected:'Underkänd',corrected:'Justerad och godkänd'};
const h=(tag,text,cls)=>{const a=document.createElement(tag);if(text!=null)a.textContent=text;if(cls)a.className=cls;return a};
const button=(text,fn,cls='primary')=>{const b=h('button',text,cls);b.type='button';b.onclick=fn;return b};
function notice(text){$('notice').textContent=text||'';$('notice').hidden=!text}
function pageSelect(p){page=p;for(const x of document.querySelectorAll('.page'))x.hidden=x.id!==p;for(const b of document.querySelectorAll('[data-page]'))b.classList.toggle('selected',b.dataset.page===p);if(p==='board')void rankings()}
for(const b of document.querySelectorAll('[data-page]'))b.onclick=()=>pageSelect(b.dataset.page);
function error(e){return e.code==='functions/unavailable'||!navigator.onLine?'Ingen kontakt med servern. Inga officiella registreringar görs offline.':e.message||'Åtgärden misslyckades.'}
async function run(fn){if(busy)return;busy=true;const buttons=[...document.querySelectorAll('button:not(:disabled)')];buttons.forEach(b=>b.disabled=true);try{notice('');await fn()}catch(e){notice(error(e))}finally{busy=false;buttons.forEach(b=>b.disabled=false);syncEventSelection();const exit=queuedExit;queuedExit=null;if(exit&&api.user()?.uid===exit.uid&&group?.code===exit.code)void action(exit.op);else drainPush()}}
function options(sel,values){sel.replaceChildren(...values.map(([value,label])=>new Option(label,value)))}
let selectedCourse='';
function accountReturnLink(event=null){
 const target=new URL(location.href),chosen=event||( $('mode').value!=='training'?courseEvents().find(e=>e.id===$('event').value):null);
 if(selectedCourse)target.searchParams.set('course',selectedCourse);else if(info)target.searchParams.delete('course');
 if(chosen){target.searchParams.set('event',chosen.id);target.searchParams.set('course',chosen.course);target.searchParams.delete('view')}else if(info)target.searchParams.delete('event');
 const url=new URL('konto.html',target);
 url.searchParams.set('returnTo',target.pathname+target.search+target.hash);
 return url.href;
}
// Keep existing members in ZoneGolf. The account page is only needed for
// registration, verification, password recovery or completing a profile.
function openZoneLogin(event=null){
 if(event){$('mode').value=event.mode;switchMode(event.id)}
 if(api?.user()){
  if(!api.user().emailVerified)location.href=accountReturnLink();
  return;
 }
 const dialog=$('zone-sign-in');
 $('zone-sign-in-account').href=accountReturnLink();
 $('zone-sign-in-status').textContent='';
 if(!dialog.open)dialog.showModal();
}
function bindZoneLogin(){
 const dialog=$('zone-sign-in'),form=$('zone-sign-in-form'),submit=$('zone-sign-in-submit'),status=$('zone-sign-in-status');
 $('zone-sign-in-close').onclick=()=>dialog.close();
 dialog.addEventListener('close',()=>{$('zone-sign-in-password').value=''});
 $('zone-account').onclick=e=>{
  if(!api?.user()){e.preventDefault();openZoneLogin()}
 };
 let signingIn=false;
 form.onsubmit=async e=>{
  e.preventDefault();if(signingIn)return;
  signingIn=true;submit.disabled=true;status.textContent='Loggar in…';
  try{
   const member=await import('./member-data.js?v=2');
   await member.login($('zone-sign-in-email').value.trim(),$('zone-sign-in-password').value);
   $('zone-sign-in-password').value='';
   if(dialog.open)dialog.close();
   status.textContent='';
  }catch(err){
   status.textContent=err.code==='auth/too-many-requests'?'För många försök. Vänta en stund.':err.code==='auth/network-request-failed'?'Kontrollera internetanslutningen.':'Kontrollera e-post och lösenord.';
  }finally{signingIn=false;submit.disabled=false}
 };
}
function venueFor(id){return info?.courses?.find(c=>c.id===id)}
function courseEvents(id=selectedCourse){return (info?.competitions||[]).filter(e=>id&&e.course===id)}
function showVenue(){
 const venue=venueFor(group?.courseId||selectedCourse);
 $('venue-picker').hidden=!info?.enabled||!!venue||!!group;
 $('venue-current').hidden=!venue;
 $('venue-change').hidden=!!group;
 $('venue-name').textContent=venue?.name||'';
 $('venue-club').textContent=venue?.club||'';
}
function boardEvents(){
 options($('board-event'),[['','Alla tävlingar'],...courseEvents($('board-course').value).map(e=>[e.id,e.name])]);
 $('rankings').replaceChildren();
}
function chooseCourse(id,eventId){
 selectedCourse=venueFor(id)?.id||'';
 const events=courseEvents(),chosen=events.find(e=>e.id===eventId)||events.find(e=>e.mode==='competition')||events[0];
 $('mode').value=chosen?.mode||'training';
 $('board-course').value=selectedCourse;boardEvents();
 switchMode(chosen?.id);render();renderEvents();
}
function initCourses(){
 const list=$('venue-list');list.replaceChildren();
 for(const c of info.courses){
  const b=button('',()=>chooseCourse(c.id),'event-option'),label=h('span',null,'event-label');
  label.append(h('strong',c.name),h('small',c.club));
  b.append(label,h('span','Välj','event-action'));list.append(b);
 }
 if(!info.courses.length)list.append(h('p','Inga banor är öppna för ZoneGolf just nu.'));
 $('venue-change').onclick=()=>chooseCourse('');
 options($('board-course'),[['','Välj bana'],...info.courses.map(c=>[c.id,c.name+' · '+c.club])]);
 $('board-course').onchange=boardEvents;
 const params=new URL(location.href).searchParams,requested=params.get('event'),event=info.competitions.find(e=>e.id===requested);
 chooseCourse(event?.course||params.get('course'),event?.id);
 if(requested&&!event)notice('Tävlingen är inte längre öppen. Välj en annan aktiv tävling.');
}
const teeName=tee=>tee==='knatte'?'Knattetee':'Seniortee';
let preferredTee='senior';
function syncTeeOptions(event){
 const tees=venueFor(selectedCourse)?.tees||['senior'];
 const restricted=$('mode').value==='training'?tees:tees.filter(t=>(event?.allowedTees||['senior']).includes(t));
 for(const [id,allowed] of [['create-tee',restricted],['join-tee',tees]]){
  const sel=$(id);if(!sel)continue;
  const previous=sel.value;
  options(sel,allowed.map(t=>[t,teeName(t)]));
  sel.value=allowed.includes(previous)?previous:allowed.includes(preferredTee)?preferredTee:allowed[0]||'';
  sel.disabled=allowed.length===0;
 }
}
function syncEventSelection(){
 const mode=$('mode').value,event=courseEvents().find(e=>e.id===$('event').value);
 syncTeeOptions(event);
 const account=$('zone-account'),login=$('zone-login');
 if(account){account.href=api?.user()?.emailVerified?'konto.html':accountReturnLink();account.textContent=api?.user()?'Mitt konto':'Logga in'}
 if(login)login.href=accountReturnLink();
 $('create').disabled=!selectedCourse||!profileName||(mode!=='training'&&!event)||!$('create-tee')?.value;$('join').disabled=!selectedCourse||!profileName;
 $('chosen-event').hidden=mode==='training'||!event;
 $('chosen-event').textContent=event?'Vald '+(mode==='championship'?'mästerskapstävling: ':'tävling: ')+event.name:'';
 for(const b of document.querySelectorAll('[data-event-choice]')){
  const selected=mode!=='training'&&b.dataset.eventChoice===event?.id;
  b.setAttribute('aria-pressed',String(selected));b.classList.toggle('event-selected',selected);
 }
}
function switchMode(eventId){
 const mode=$('mode').value;$('event-row').hidden=mode==='training';
 options($('event'),courseEvents().filter(e=>e.mode===mode).map(e=>[e.id,e.name+' · '+e.className]));
 if(typeof eventId==='string')$('event').value=eventId;
 syncEventSelection();
}
$('mode').onchange=()=>switchMode();
$('event').onchange=syncEventSelection;
function renderEvents(){
 $('active-events').hidden=!selectedCourse||!info?.enabled||!!group;
 if(!info?.enabled)return;
 for(const mode of ['competition','championship']){
  const events=courseEvents().filter(e=>e.mode===mode),root=$(mode+'-events');
  $(mode+'-count').textContent=events.length?events.length+' pågående':'Inga pågående';
  root.replaceChildren();
  if(!events.length){root.append(h('p',mode==='competition'?'Ingen aktiv tävling just nu.':'Inget aktivt mästerskap just nu.','muted event-empty'));continue}
  for(const event of events){
   const b=h('button',null,'event-option');b.type='button';b.dataset.eventChoice=event.id;
   const label=h('div',null,'event-label');label.append(h('strong',event.name),h('small',event.className+' · '+(mode==='championship'?'3–4 spelare · klubbadministrerat':event.allowPair?'2–4 spelare':'3–4 spelare')));
   b.append(label,h('span',api?.user()?.emailVerified?(profileName?'Välj':'Golfprofil krävs'):'Logga in','event-action'));
   b.onclick=()=>{
    if(!api?.user()){openZoneLogin(event);return}
    if(!api.user().emailVerified){location.href=accountReturnLink(event);return}
    if(!profileName){$('availability').scrollIntoView({behavior:'smooth',block:'start'});return}
    $('mode').value=event.mode;switchMode(event.id);
    $('lobby').scrollIntoView({behavior:'smooth',block:'start'});$('create').focus({preventScroll:true});
   };
   root.append(b);
  }
 }
 syncEventSelection();
}
const storedPending=()=>{try{return JSON.parse(sessionStorage.getItem('zonegolf-pending'))}catch{return null}};
pending=storedPending();
let courseCache=null,holePulseUntil=0,enteredRound=null,lastGateShown='';
function enteredHole(){
 const uid=api.user()?.uid,key='zonegolf-entered-hole-v1:'+uid;
 if(enteredRound?.code!==group.code||enteredRound?.uid!==uid){
  let stored;try{stored=JSON.parse(localStorage.getItem(key))}catch{}
  enteredRound={code:group.code,uid,hole:stored?.code===group.code&&Number.isInteger(stored.hole)&&stored.hole>=1&&stored.hole<=9?stored.hole:group.hole};
  try{localStorage.setItem(key,JSON.stringify(enteredRound))}catch{}
 }
 return enteredRound.hole;
}
function enterHole(next){
 if(busy||!group?.manualPositions||group.state!=='active')return;
 const view=controlled(),gate=holeTransition(group.hole,enteredHole(),view.length>0&&view.every(p=>p.locked));
 if(!gate||gate.waiting||gate.next!==next)return;
 enteredRound.hole=next;
 try{localStorage.setItem('zonegolf-entered-hole-v1:'+enteredRound.uid,JSON.stringify(enteredRound))}catch{}
 holePulseUntil=Date.now()+2100;renderKey='';render();
 document.querySelector('.round-head')?.scrollIntoView?.({block:'start'});
}

function useGroup(g){if(g?.manualPositions&&g.code===group?.code&&g.hole>group.hole)holePulseUntil=Date.now()+2100;if(!g){courseCache=null;enteredRound=null;lastGateShown='';return null}if(g.courseId&&venueFor(g.courseId)&&selectedCourse!==g.courseId){selectedCourse=g.courseId;$('board-course').value=selectedCourse;boardEvents();switchMode();renderEvents()}if(g.courseConfig)courseCache={code:g.code,version:g.configVersion,data:g.courseConfig};if(courseCache?.code===g.code&&courseCache.version===g.configVersion)g.course=courseCache.data.holes[g.hole-1];delete g.courseConfig;return g}
function cachedVersion(){return courseCache?.code===group?.code?courseCache?.version:null}
function persistPending(p){pending=p;try{if(p)sessionStorage.setItem('zonegolf-pending',JSON.stringify(p));else sessionStorage.removeItem('zonegolf-pending')}catch{}}
async function measureRoundGps(name,player,op){
 notice('Hämtar GPS för '+name+'… Stå stilla.');
 const controller=new AbortController();gpsAbort=controller;
 $('round-exit-button').disabled=false;
 try{
  const course=group?.course;
  const zones=op==='checkInRound'?controlled().map(p=>p.tee==='knatte'?courseCache?.data?.holes[0]?.knatteTee:courseCache?.data?.holes[0]?.tee).filter(Boolean):op==='tee'?[player?.tee==='knatte'?course?.knatteTee:course?.tee]:course?.zones;
  const result=await api.gps({zones,maxAccuracy:Math.min(10,group?.maxAccuracy??10),signal:controller.signal,onProgress:p=>{api.renderGpsProgress($('notice'),p);$('notice').prepend(document.createTextNode('GPS för '+name+' · '))}});
  notice('Sparar GPS för '+name+'…');return result;
 }finally{gpsAbort=null;$('round-exit-button').disabled=true}
}
async function action(op,data={},needsGps=false){
 return run(async()=>{
  const uid=api.user()?.uid,code=group?.code,hole=group?.hole;
  const mine=selected(controlled(),selectedPlayer),marked=selected(marking(),selectedMarker);
  if(['tee','check','remeasureGreen','lockPlayer','registerPosition'].includes(op))data.playerId??=mine?.uid;
  if(['stroke','penalty','voidStroke','lockMarker','approve','confirmHandover','adjustScore'].includes(op))data.markerTarget=marked?.uid;
  if(group.flowV2&&['approve','adjustScore','confirmHandover','dispute'].includes(op))data.reviewHole??=marked?.reviewHole||hole;
  const target=data.playerId||data.markerTarget||data.target||null,name=op==='checkInRound'?controlled().map(playerName).join(' och '):playerName(mine)||profileName;
  if(needsGps&&op!=='checkInRound'&&controlled().length>1&&!confirm('Registrera GPS-position för '+name+' på hål '+hole+'?'))return;
  if(pending&&(pending.uid!==uid||pending.code!==code))persistPending(null);
  if(pending&&group.flowV2){
   const receipt=await api.call('receiptStatus',{code,requestId:pending.requestId,configVersion:cachedVersion()});
   if(receipt.saved){if(['approve','adjustScore'].includes(pending.op))holeReviewDrafts.delete(code+':'+pending.target+':'+(pending.reviewHole??pending.hole));if(pending.op==='reviseScore')reopened=null;if(pending.op==='editTraining')closeTrainingEditor();if(pending.op==='saveGolfScore')closeGolfEditor();persistPending(null);group=useGroup(receipt.group);renderKey='';render();notice('Den väntande registreringen var redan sparad på servern.');return}
   if(pending.hole!==hole||pending.op!==op||pending.target!==target||pending.reviewHole!==(data.reviewHole??null)||op==='registerPosition'&&(pending.expectedStroke!==data.expectedStroke||pending.zoneId!==data.zoneId)||op==='saveGolfScore'&&(pending.scoreHole!==data.scoreHole||pending.scoreKey!==JSON.stringify(data.scores))){
    if(!confirm('Den tidigare registreringen finns inte på servern. Lämna den och gå vidare? En missad bollposition kan kompletteras av markören.'))return;
    persistPending(null);
   }else if(needsGps&&!confirm('Registreringen saknas på servern. Mät igen endast om du fortfarande står vid samma bollposition.'))return;
  }else if(pending&&pending.hole!==hole)persistPending(null);
  if(pending&&['withdraw','leave'].includes(op)&&pending.op!==op)persistPending(null);
  if(pending&&(pending.op!==op||(pending.target||null)!==target))throw Error('Ett anrop väntar på bekräftelse. Försök igen med samma spelare och knapp först.');
  if(!pending){
   if(needsGps){data.position=await measureRoundGps(name,mine,op);if(queuedExit)throw Error('GPS-mätningen avbröts.');if(api.user()?.uid!==uid||group?.code!==code||group?.hole!==hole)throw Error('Rundan ändrades under GPS-mätningen. Försök igen.');}
   // Do not store coordinates in browser storage. Only an opaque receipt ID.
   persistPending({op,uid,code:group.code,hole:group.hole,requestId:api.reqid(),target,reviewHole:data.reviewHole??null,...(op==='registerPosition'?{expectedStroke:data.expectedStroke,zoneId:data.zoneId}:op==='saveGolfScore'?{scoreHole:data.scoreHole,scoreKey:JSON.stringify(data.scores)}:{})});
  }else if(needsGps){data.position=await measureRoundGps(name,mine,op);if(queuedExit)throw Error('GPS-mätningen avbröts.');if(api.user()?.uid!==uid||group?.code!==code||group?.hole!==hole)throw Error('Rundan ändrades under GPS-mätningen. Försök igen.');}
  try{const response=await api.call(op,{...data,code:group.code,hole:group.hole,requestId:pending.requestId,configVersion:cachedVersion()});persistPending(null);if(['approve','adjustScore'].includes(op)){holeReviewDrafts.delete(code+':'+target+':'+(data.reviewHole??hole));selectedMarker=null;}group=useGroup(response);if(op==='reviseScore'){reopened=null;renderKey=''}if(op==='editTraining')closeTrainingEditor();if(op==='saveGolfScore')closeGolfEditor();if(['editTraining','undoTraining','saveGolfScore'].includes(op))renderKey='';render();if(needsGps){try{navigator.vibrate?.(35)}catch{}}notice(needsGps?(op==='checkInRound'?'✓ Incheckad vid tee 1':'✓ GPS sparad för '+name):op==='withdraw'?(group?.discarded?'Tävlingsrundan är struken. Du kan starta ett nytt försök.':group?.state==='complete'?'Rundan har redan avslutats.':'Spelet är avslutat.'):['adjustScore','reviseScore','editTraining'].includes(op)?'Poängjusteringen har sparats.':op==='undoTraining'?'Senaste registreringen har tagits bort.':op==='saveGolfScore'?'Score sparad.':'')}
  catch(e){if(!['functions/unavailable','functions/deadline-exceeded','functions/internal','functions/unknown'].includes(e.code))persistPending(null);
   if(op==='leave'&&e.code==='functions/failed-precondition'&&api.user()?.uid===uid&&group?.code===code){
    const updated=await api.call('view',{code,configVersion:cachedVersion()});group=useGroup(updated);render();
    if(group?.state==='active'){notice('Spelgruppen har hunnit starta. Välj Avsluta spel om du vill avbryta.');return}
   }if(op==='editTraining')editorError(e);if(op==='saveGolfScore')golfEditor?.fail(error(e));renderKey='';render();throw e}
 });
}
function requestExit(){
 if(!group||(!['active','lobby'].includes(group.state)&&!group.canDiscard)||busy&&!gpsAbort)return;
 const uid=api.user()?.uid,code=group.code,op=group.state==='lobby'?'leave':'withdraw';
 const leaving=group.members.filter(m=>!m.discarded&&(!m.withdrawn||group.canDiscard)&&(m.uid===uid||(m.controller||m.uid)===uid));
 const others=group.members.filter(m=>!m.withdrawn&&!leaving.includes(m));
 const names=leaving.map(playerName).join(', ');
 let message;
 if(op==='leave')message='Lämna spelgruppen'+(names?' för '+names:'')+'? Du kan gå med igen innan gruppen startar.';
 else if(group.mode==='competition'||group.convertedFromCompetition){
  message='Avsluta spelet för '+(names||profileName||'dig')+' och radera rundans poäng, slag och GPS-registreringar? Du kan starta ett nytt tävlingsförsök. ';
  if(group.state==='active'&&others.length&&group.mode==='competition'){
   if(new Set(others.map(m=>m.controller||m.uid)).size<2)message+='Kvarvarande spelare fortsätter som träning utan officiell placering.';
   else message+='Övriga spelare fortsätter. Nya markörer måste bekräfta hela det påbörjade hålet.';
  }
 }else{
  const whole=!others.length||(group.mode!=='training'&&new Set(others.map(m=>m.controller||m.uid)).size<2);
  message='Avsluta spelet för '+(names||profileName||'dig')+'? Registrerade slag och redan godkända poäng sparas. ';
  if(whole&&others.length)message+='Hela spelgruppen måste avslutas eftersom den oberoende markörregistreringen inte längre kan fungera. ';
  else if(others.length)message+='Övriga spelare fortsätter. Tävlingsledningen måste godkänna nya markörer. Ett påbörjat hål som förlorar sin markör underkänns i väntan på granskning. ';
  if(group.mode!=='training')message+='Avbrutet tävlingsspel ger ingen officiell placering och tävlingsförsöket kan inte startas om.';
 }
 if(!confirm(message))return;
 if(busy&&gpsAbort){queuedExit={uid,code,op};gpsAbort.abort();return}
 void action(op);
}
$('round-exit-button').onclick=requestExit;
function requestReason(promptText='Beskriv vad som hände'){const reason=prompt(promptText);return reason?.trim().slice(0,200)||null}
const holeReviewDrafts=new Map();
function summary(box,r,target){
 if(!r?.summary)return;
 const s=r.summary,review=h('div',null,'review'),isMarker=target!=='mine',original=s.total??s.best?.points??0,canReview=['verify','dispute'].includes(r.status);
 const holeNumber=r.reviewHole??group.hole,par=r.reviewPar??group.par;
 const tree=r.scoreTree||[],key=group.code+':'+r.uid+':'+holeNumber;
 const keep=isMarker&&canReview&&!r.revision,stored=keep?holeReviewDrafts.get(key):null;
 const draft=stored?.draft||new Map((r.reviewPlan?.changes||[]).map(x=>[x.checkId,x])),fills=stored?.fills||new Map((r.reviewPlan?.fills||[]).map(x=>[x.stroke,x.zoneId])),insertions=stored?.insertions||(r.reviewPlan?.insertions||[]).map((x,i)=>({...x,id:'manual'+(i+1)}));
 if(keep)holeReviewDrafts.set(key,{draft,fills,insertions});
 const rules=r.reviewRules,mayEdit=isMarker&&canReview&&group.mode==='competition'&&r.canAdjust&&(!r.handover||r.handover.confirmed);
 const mayManual=mayEdit&&!!rules;
 const mayApprove=isMarker&&canReview&&(r.canApprove??r.status==='verify')&&(!r.handover||r.handover.confirmed);
 if(isMarker)review.append(h('small',r.revision?'Redigera hål':'Granska vid nästa tee'),h('h3',playerName(r)+' · Hål '+holeNumber+(par?' · Par '+par:'')));
 else review.append(h('h3','Hålets poäng'));
 const scoreCard=h('div',null,'point-card'),total=h('div',String(r.finalScore??r.adjustment?.score??original)+' p','big-number'),scoreLabel=h('small',r.revision?'Ny hålpoäng':r.finalScore!=null?'Godkänd hålpoäng':group.fairwayScoring?'Hålets totalpoäng':'Hålets högsta slagpoäng');
 const scoreDetail=h('small',r.adjustment?(group.manualPositions?'Spelarens hålpoäng: ':'GPS-beräknad hålpoäng: ')+r.adjustment.original+' p':'');
 const breakdown=h('small','','score-breakdown');scoreCard.append(scoreLabel,total,breakdown,scoreDetail);review.append(scoreCard);
 const treeBox=h('div',null,'score-tree');review.append(treeBox);
 let expanded=null,addPicker=null,approveButton=null,nextId=Math.max(0,...insertions.map(x=>Number(x.id.replace('manual',''))||0));
 const changed=()=>draft.size||fills.size||insertions.length;
 const noZone={zoneId:null,zone:'Utanför zon',base:0,zoneType:null};
 const zoneById=id=>rules?.zones.find(z=>z.zoneId===id)||noZone;
 const allZones=()=>[...(rules?.zones||[]),noZone];
 function score(z,stroke,kind){
  if(!rules)return z;
  const p=par||3,green=group.parScoring!==false&&z.zoneType==='green',fairway=group.fairwayScoring&&z.zoneType==='fairway';
  const fairwayBase=fairway&&(p>=4||group.par3Fairway)&&stroke===1&&kind==='stroke'?z.base:0;
  const hcpBonus=Math.round(fairwayBase*(rules.fairwayBonusHcp||0)/1000),fairwayPoints=fairwayBase+hcpBonus;
  if(fairway)return {...z,points:fairwayPoints,bonus:0,fairwayPoints,hcpBonus};
  const approach=green||group.fairwayScoring&&z.zoneType==='foregreen';
  const effective=approach?Math.max(1,stroke-(p-3)):stroke,bonus=green&&p>=4&&stroke<p-2?250:0;
  return {...z,points:Math.round((z.base||0)*rules.multipliers[Math.min(effective,6)]/100)+bonus,bonus,fairwayPoints:0};
 }
 function displayRows(){
  if(!mayManual)return tree.map((row,i)=>({...row,key:'old'+i,value:draft.get(row.checkId)||row.adjustment||row}));
  const rows=[];
  const appendAdded=anchor=>{for(const entry of insertions.filter(x=>x.afterStroke===anchor)){
   const stroke=rows.length+1;rows.push({key:entry.id,stroke,kind:'stroke',entry,source:'manual-added',value:score(zoneById(entry.zoneId),stroke,'stroke')});
  }};
  appendAdded(0);
  for(const row of tree){
   if(row.stroke==null){rows.push({...row,key:'unmatched'+row.checkId,value:row});continue}
   const stroke=rows.filter(x=>x.stroke!=null).length+1,source= row.checkId?'gps':fills.has(row.stroke)?'manual-filled':'missing';
   let value=row;
   if(row.checkId||fills.has(row.stroke)){
    const selected=row.checkId?(draft.has(row.checkId)?draft.get(row.checkId).zoneId:row.zoneId):fills.get(row.stroke);
    value=score(zoneById(selected),stroke,row.kind);
   }
   rows.push({...row,key:'stroke'+row.stroke,originalStroke:row.stroke,stroke,source,value});
   appendAdded(row.stroke);
  }
  return rows;
 }
 function totals(rows=displayRows()){
  const values=rows.map(row=>row.value),fairway=group.fairwayScoring?Math.max(0,...values.map(v=>v.fairwayPoints||0)):0;
  const approach=rows.length?Math.max(0,...values.map(v=>(v.points||0)-(group.fairwayScoring?v.fairwayPoints||0:0))):original;
  const gpsBonus=group.flowV2&&group.mode!=='training'&&s.gpsBonusEligible&&!insertions.length&&!fills.size?50:0;
  return {fairway,approach,gpsBonus,total:fairway+approach+gpsBonus};
 }
 const computed=()=>totals().total;
 function pickOptions(container,options,current,choose,question,captionFor=()=>null){
  container.append(h('p',question,'score-zone-question'));
  const choices=h('div',null,'score-zone-options');
  for(const z of options){
   const b=button('',()=>{choose(z);expanded=null;addPicker=null;renderTree()},current===z.zoneId?'zone-choice selected':'zone-choice outline');
   b.setAttribute('aria-pressed',String(current===z.zoneId));
   b.append(h('strong',z.zone),h('span',z.points+' p'+(z.bonus?' (inkl. bonus)':z.hcpBonus?' (+'+z.hcpBonus+' HCP)':z.fairwayPoints?' bonus':'')));
   const caption=captionFor(z);if(caption)b.append(h('small',caption));
   choices.append(b);
  }
  container.append(choices);
 }
 function gap(anchor,afterId,next,stroke){
  if(!mayManual)return;
  const key='gap'+anchor+':'+(afterId||'');
  const wrap=h('div',null,'score-insert-gap'),isOpen=addPicker?.key===key;
  const plus=button(isOpen?'×':'＋',()=>{
   expanded=null;
   if(isOpen)addPicker=null;
   else if(next?.source==='missing'&&next.kind==='stroke'){addPicker=null;expanded=next.key}
   else addPicker={key,anchor,afterId,stroke};
   renderTree();
  },'score-insert-button');
  plus.setAttribute('aria-label','Lägg till slag '+stroke);plus.setAttribute('aria-expanded',String(isOpen));wrap.append(plus);treeBox.append(wrap);
  if(isOpen){
   const panel=h('div',null,'score-insert-panel');
   pickOptions(panel,allZones().map(z=>score(z,stroke,'stroke')),undefined,z=>{
    const entry={id:'manual'+(++nextId),afterStroke:anchor,zoneId:z.zoneId};
    if(afterId){const i=insertions.findIndex(x=>x.id===afterId);insertions.splice(i+1,0,entry)}
    else {const i=insertions.findIndex(x=>x.afterStroke===anchor);if(i<0)insertions.push(entry);else insertions.splice(i,0,entry)}
   },'Lägg till slag '+stroke+' · välj bollens zon');
   panel.append(h('small',group.manualPositions?'Lagt till av markören.':'Registreras manuellt av markören, utan GPS-position.','muted'));
   treeBox.append(panel);
  }
 }
 function renderTree(){
  treeBox.replaceChildren();const rows=displayRows(),split=totals(rows);
  breakdown.textContent=(group.fairwayScoring&&(par>=4||group.par3Fairway)?'Fairway '+split.fairway+' p + green/foregreen '+split.approach+' p':'')+(group.flowV2&&!group.manualPositions?' · GPS-bonus '+(r.finalScore!=null?(r.gpsBonus||0):split.gpsBonus)+' p':'');
  total.textContent=String(r.finalScore??(r.revision||changed()?split.total:r.adjustment?.score??(original+split.gpsBonus)))+' p';
  scoreDetail.textContent=r.revision?'Tidigare godkänt: '+r.previousScore+' p':changed()?(group.manualPositions?'Spelarens hålpoäng: ':'GPS-beräknad hålpoäng: ')+original+' p':r.adjustment?(group.manualPositions?'Spelarens hålpoäng: ':'GPS-beräknad hålpoäng: ')+r.adjustment.original+' p':'';
  if(approveButton)approveButton.textContent=(r.revision?'Spara ':'Godkänn ')+split.total+' poäng för '+playerName(r);
  gap(0,null,rows[0],1);
  for(const [index,row] of rows.entries()){
   const value=row.value,manual=row.source==='manual-added'||row.source==='manual-filled',missing=row.source==='missing'||(!row.checkId&&!manual),editable=mayEdit&&(row.choices?.length||mayManual&&(manual||missing&&row.kind==='stroke'));
   const item=h('div',null,'score-tree-item'+(manual?' score-tree-manual':'')),header=h('div',null,'score-tree-row'),left=h('div',null,'score-tree-label');
   left.append(h('strong',row.stroke==null?'Ej kopplad position':'Slag '+row.stroke+(row.kind==='penalty'?' · Pliktslag':'')),h('small',missing?'Ingen position registrerad':value.zone));
   if(manual)left.append(h('small',row.source==='manual-added'?'Manuellt tillagt slag':'Manuellt kompletterad zon','score-tree-original'));
   else if(draft.has(row.checkId)||row.adjustment)left.append(h('small',(group.manualPositions?'Spelare: ':'GPS: ')+row.zone+' · '+row.points+' p','score-tree-original'));
   const right=h('div',null,'score-tree-value');right.append(h('strong',value.points==null?'–':value.points+' p'));
   if(value.bonus)right.append(h('small','+'+value.bonus+' p greenbonus','score-tree-best'));
   if(value.fairwayPoints>0)right.append(h('small',value.hcpBonus?'+'+value.hcpBonus+' p HCP-bonus':'Utslagsbonus','score-tree-best'));
   else if(value.points>0&&value.points===split.approach)right.append(h('small','Räknas','score-tree-best'));
   if(editable)right.append(button(expanded===row.key?'Stäng':missing?'Välj zon':'Ändra zon',()=>{addPicker=null;expanded=expanded===row.key?null:row.key;renderTree()},'outline'));
   if(mayManual&&manual)right.append(button('Ta bort',()=>{if(row.entry)insertions.splice(insertions.indexOf(row.entry),1);else fills.delete(row.originalStroke);expanded=null;addPicker=null;renderTree()},'outline score-remove-manual'));
   header.append(left,right);item.append(header);
   if(editable&&expanded===row.key){
    const choices=mayManual?(row.choices?.length?row.choices.map(z=>({...score(zoneById(z.zoneId),row.stroke,row.kind),distance:z.distance})):allZones().map(z=>score(z,row.stroke,row.kind))):row.choices;
    const nearest=choices.find(z=>z.zoneId!==row.zoneId&&z.distance!=null);
    pickOptions(item,choices,missing?undefined:value.zoneId,z=>{
     if(row.entry)row.entry.zoneId=z.zoneId;
     else if(mayManual&&!row.checkId)fills.set(row.originalStroke,z.zoneId);
     else if(z.zoneId===row.zoneId)draft.delete(row.checkId);
     else draft.set(row.checkId,z);
    },'Vilken zon låg bollen i?',z=>row.checkId&&z.zoneId===row.zoneId?(group.manualPositions?'Spelarens val':'GPS-val'):!group.manualPositions&&z===nearest?'Närmast alternativ':z.distance!=null?z.distance+' m från GPS':'');
   }
   treeBox.append(item);
   if(row.stroke!=null)gap(row.entry?.afterStroke??row.originalStroke??row.stroke,row.entry?.id,rows[index+1],row.stroke+1);
  }
  if(!rows.length)treeBox.append(h('p','Inga kopplade bollpositioner.','muted'));
 }
 renderTree();
 review.append(h('p',s.strokes+(s.postHoleReview?' registrerade bollpositioner':' markörslag · '+s.checkins+' incheckningar')+(r.adjustment&&tree.some(x=>x.source==='manual-added')?' · '+tree.filter(x=>x.stroke!=null).length+' slag efter korrigering':'')),h('p',s.postHoleReview?'Kontrollera slagen. Lägg till missade slag med +.':s.skipped?'Saknade incheckningar: '+s.skipped:'Alla registreringar jämförda'));
 if(s.ambiguous)review.append(h('p','Osäker koppling mellan slag och position. Tävlingsledning behöver granska.'));
 for(const flag of [...new Set(r.flags||[])])review.append(h('p',flag,'muted'));
 for(const item of (r.history||[]).filter(item=>item.hole==null||item.hole===holeNumber))review.append(h('small',['adjustScore','reviseScore'].includes(item.action)?'Markören justerade '+item.previousScore+' → '+item.score+' p'+(item.reason?' · '+item.reason:''):item.reason||item.action));
 if(r.handover&&!r.handover.confirmed){
  review.append(h('p','Markörbyte: hela hålet, inklusive tidigare slag, måste kunna bekräftas. Om det inte går kan spelaren stryka rundan.','muted'));
  if(isMarker)review.append(button('Bekräfta hela hålet',()=>{if(confirm('Har du kunnat verifiera samtliga tidigare slag och bollpositioner på hålet, även före markörbytet?'))action('confirmHandover',{confirmHistory:true})},'secondary'));
  box.append(review);return;
 }
 if(mayApprove){
  approveButton=button((r.revision?'Spara ':'Godkänn ')+computed()+' poäng för '+playerName(r),()=>{
   const value=computed(),changes=[...draft].map(([checkId,z])=>({checkId,zoneId:z.zoneId}));
   const manual=insertions.length||fills.size;
   if(confirm((r.revision?'Spara korrigerat hål ':'Godkänn hål ')+holeNumber+' för '+playerName(r)+' ('+value+' p)?'+(s.postHoleReview?' Du intygar hela slagföljden och bollpositionerna.':manual?' Du intygar de manuellt registrerade slagen.':''))){
    const reason=group.flowV2&&(r.revision||manual||changes.length)?requestReason('Varför korrigeras slagföljden eller bollzonen?'):null;
    if(group.flowV2&&(r.revision||manual||changes.length)&&!reason)return;
    if(r.revision)action('reviseScore',{markerTarget:r.uid,reviewHole:holeNumber,expectedVerifiedAt:r.expectedVerifiedAt,reason,changes,insertions:insertions.map(({afterStroke,zoneId})=>({afterStroke,zoneId})),fills:[...fills].map(([stroke,zoneId])=>({stroke,zoneId})),confirmPosition:true});
    else if(manual)action('adjustScore',{reason,changes,insertions:insertions.map(({afterStroke,zoneId})=>({afterStroke,zoneId})),fills:[...fills].map(([stroke,zoneId])=>({stroke,zoneId})),confirmPosition:true});
    else if(changes.length)action('adjustScore',{reason,changes,confirmPosition:true});else action('approve',{confirmPosition:true});
   }
  },'primary');
  review.append(approveButton);
 }
 if(canReview&&!mayApprove){
  review.append(button('Rapportera avvikelse',()=>{const reason=requestReason();if(reason)action('dispute',{target:r.uid,reviewHole:holeNumber,reason})},'outline'));
  if(group.mode==='championship')review.append(h('p','Poängändringar i mästerskap beslutas av tävlingsledningen.','muted'));
  else if(!isMarker)review.append(h('p','Markören verifierar hela hålet vid nästa tee.','muted'));
 }else if(canReview&&group.mode==='championship')review.append(button('Rapportera avvikelse',()=>{const reason=requestReason();if(reason)action('dispute',{target:r.uid,reviewHole:holeNumber,reason})},'outline'));
 box.append(review);
}
let trainingEditor=null;
function closeTrainingEditor(){const editor=trainingEditor;trainingEditor=null;editor?.close();}
function editorError(e){const dlg=trainingEditor?.dialog;if(!dlg)return;let text=dlg.querySelector('.training-editor-error');if(!text){text=h('p',null,'training-editor-error');text.setAttribute('role','alert');dlg.querySelector('.training-editor-content').prepend(text)}text.textContent=error(e);}
function editTrainingHole(player,r){
 if(busy||!group.trainingEditing||!r.trainingEdit)return;
 const course=courseCache?.data?.holes[r.hole-1]||(r.hole===group.hole?group.course:null);if(!course){notice('Hämta kartan igen innan du redigerar.');return}
 closeTrainingEditor();const code=group.code,uid=api.user()?.uid;
 const rules={par:course.par??group.par,hcp:player.hcp??0,zones:course.zones.filter(z=>z.active),multipliers:group.trainingMultipliers,parScoring:group.parScoring,fairwayScoring:group.fairwayScoring,hcpFairwayBonus:group.hcpFairwayBonus,par3Fairway:group.par3Fairway};
 const editor=showTrainingEditor({name:playerName(player),hole:r.hole,rows:r.trainingEdit.rows,rules,onSave:rows=>{if(group?.code!==code||api.user()?.uid!==uid){closeTrainingEditor();return;}void action('editTraining',{playerId:player.uid,reviewHole:r.hole,expectedRevision:r.trainingEdit.revision,rows});},onClose:()=>{if(trainingEditor?.dialog===editor.dialog)trainingEditor=null;}});
 trainingEditor={...editor,code,uid};
}
function trainingEditButton(player,r){if(!group.trainingEditing||!r.trainingEdit)return null;const b=button('Redigera',()=>editTrainingHole(player,r),'outline training-edit-link');b.setAttribute('aria-label','Redigera hål '+r.hole+' för '+playerName(player));return b;}
function undoTrainingButton(player){
 const r=player.results?.[group.hole-1],last=r?.trainingEdit?.rows.at(-1);
 if(!group.trainingEditing||!last||player.locked)return null;
 return button('↶ Ångra senaste registreringen',()=>{if(confirm('Ångra slag '+r.trainingEdit.rows.length+' ('+(last.zone||'Utanför zon')+') för '+playerName(player)+' på hål '+r.hole+'?'))action('undoTraining',{playerId:player.uid,reviewHole:r.hole,expectedRevision:r.trainingEdit.revision,checkId:last.checkId});},'outline training-undo');
}
let currentMap=null,mapContainer=null,mapData=null;
function postMap(){if(currentMap&&mapData)currentMap.contentWindow.postMessage({type:'zone-map-set',...mapData},location.origin)}
window.addEventListener('message',e=>{if(e.origin===location.origin&&e.source===currentMap?.contentWindow&&e.data?.type==='zone-map-ready')postMap()});
function mapCard(box,course,point=null,tee='senior'){
 if(!course)return;
 const holder=$('map-holder');mapData={hole:course.number,zones:course.zones,tee:tee==='knatte'?course.knatteTee:course.tee,teeLabel:teeName(tee),point};
 const toggle=button(currentMap&&!holder.hidden?'Dölj kartan':'Visa målzoner på kartan',()=>{
   if(!currentMap){currentMap=h('iframe',null,'map-frame');currentMap.title='ZoneGolf karta';currentMap.src='./?course='+encodeURIComponent(group.courseId||selectedCourse)+'&zone-map=1&zone-play=1';currentMap.onload=postMap;holder.append(currentMap);holder.hidden=false}
   else holder.hidden=!holder.hidden;
   toggle.textContent=holder.hidden?'Visa målzoner på kartan':'Dölj kartan';if(!holder.hidden)postMap()
 },'outline');
 box.append(toggle);if(currentMap&&!holder.hidden)postMap();
}
function addCompanions(card){
 const panel=h('details',null,'companions');panel.append(h('summary','+ Lägg till spelare'));
 const available=group.mode==='training'?(venueFor(group.courseId)?.tees||['senior']):(info.competitions.find(e=>e.name===group.event&&e.mode===group.mode)?.allowedTees||venueFor(group.courseId)?.tees||['senior']);
 const tee=()=>{const sel=h('select');sel.setAttribute('aria-label','Tee');options(sel,available.map(t=>[t,teeName(t)]));return sel};
 const guest=h('input');guest.placeholder='Gästens spelnamn';guest.maxLength=24;guest.setAttribute('aria-label','Gästens spelnamn');const gt=tee();
 const guestHcp=h('input');guestHcp.placeholder='HCP (valfritt)';guestHcp.inputMode='decimal';guestHcp.maxLength=6;guestHcp.setAttribute('aria-label','Gästens HCP');
 panel.append(h('h3','Gäst utan konto'),h('p','Spelar på din mobil. Gästens poäng syns i rundan, aldrig på den officiella topplistan.','muted'),guest,...(info?.hcpFairwayBonus?[guestHcp]:[]),gt,button('Lägg till gäst',()=>{if(!guest.value.trim()){notice('Ange gästens spelnamn.');return}const hcp=guestHcp.value.trim()?window.GvikScore.parseHcp(guestHcp.value,560):0;if(hcp===null){notice('Kontrollera gästens HCP.');return}action('addGuest',{alias:guest.value.trim(),tee:gt.value,hcp})},'secondary'));
 const friendBox=h('div',null,'friend-add');panel.append(h('h3','Bjud in en vän'),friendBox);
 friendBox.append(button('Visa mina vänner',()=>run(async()=>{
  const friends=(await api.call('socialList')).friends;friendBox.replaceChildren();
  if(!friends.length){const a=h('a','Lägg till vänner i Mitt konto');a.href='konto.html#friends-box';friendBox.append(a);return}
  const sel=h('select');sel.setAttribute('aria-label','Välj vän');options(sel,friends.filter(f=>!group.members.some(m=>m.uid===f.uid)).map(f=>[f.uid,f.alias]));
  if(!sel.options.length){friendBox.append(h('p','Alla dina vänner är redan med.'));return}
  const ft=tee(),shared=h('input');shared.type='checkbox';const label=h('label');label.append(shared,document.createTextNode(' Vännen spelar på min mobil'));
  friendBox.append(sel,ft,label,h('small','Vännen godkänner inbjudan och eventuell delad mobil i Mitt konto.'),button('Skicka inbjudan',()=>run(async()=>{await api.call('inviteFriend',{code:group.code,uid:sel.value,shared:shared.checked,tee:ft.value});notice('Inbjudan skickad. Vännen behöver godkänna den.') }),'secondary'));
 }),'outline'));
 card.append(panel);
}
let renderKey='';
function renderMarkerNotice(){
 const root=$('marker-notice'),uid=api?.user()?.uid;
 const unread=(group?.newMarkerAssignments||[]).filter(c=>{try{return !localStorage.getItem('zone-marker-seen:'+uid+':'+group.code+':'+c.id)}catch{return !seenMarkers.has(c.id)}});
 root.hidden=group?.state!=='active'||!unread.length;root.replaceChildren();
 if(root.hidden)return;
 const copy=h('div');copy.append(h('strong','Ny markörtilldelning'),h('p','Du är nu markör åt '+unread.map(c=>c.alias).join(', ')+'.'));
 const actions=h('div',null,'marker-notice-actions');
 const acknowledge=items=>{for(const c of items){seenMarkers.add(c.id);try{localStorage.setItem('zone-marker-seen:'+uid+':'+group.code+':'+c.id,'1')}catch{}}};
 actions.append(button('Öppna markör',()=>{if(busy)return;acknowledge([unread[0]]);selectedMarker=unread[0].target;tab='marker';pageSelect('play');render()},'secondary'),button('OK',()=>{acknowledge(unread);renderMarkerNotice()},'outline'));
 root.append(copy,actions);
}
const seenAdjustments=new Set();
function renderScoreNotice(){
 const root=$('score-adjustment-notice'),uid=api?.user()?.uid;
 const players=[...controlled(),...(group?.spectator?[group.spectator]:[])];
 const rows=players.flatMap(p=>(p.results||[]).filter(r=>r.adjustment).map(r=>({name:p.alias,hole:r.hole,...r.adjustment,id:p.uid+':'+r.hole+':'+r.adjustment.at})));
 const unread=rows.filter(r=>{const key='zone-score-seen:'+uid+':'+group.code+':'+r.id;try{return !localStorage.getItem(key)}catch{return !seenAdjustments.has(key)}});
 root.hidden=!unread.length;root.replaceChildren();if(root.hidden)return;
 const copy=h('div');copy.append(h('strong','Markören har justerat poängen'));
 for(const r of unread){copy.append(h('p',r.name+' · Hål '+r.hole+' · '+(r.previousScore??r.original)+' → '+r.score+' p'));for(const item of r.items||[])copy.append(h('small',(item.source==='manual-added'?'Tillagt slag ':item.source==='manual-filled'?'Kompletterat slag ':'Slag ')+item.stroke+': '+item.originalZone+' ('+item.originalPoints+' p) → '+item.zone+' ('+item.points+' p)'));}
 root.append(copy,button('OK',()=>{for(const r of unread){const key='zone-score-seen:'+uid+':'+group.code+':'+r.id;seenAdjustments.add(key);try{localStorage.setItem(key,'1')}catch{}}renderScoreNotice()},'outline'));
}
const seenMarkers=new Set();
function openApprovedReview(entry){
 return run(async()=>{
  const code=group.code,uid=api.user()?.uid;
  const review=await api.call('reviewHole',{code,markerTarget:entry.uid,reviewHole:entry.hole});
  if(group?.code!==code||api.user()?.uid!==uid)return;
  reopened={...review,code};renderKey='';render();
 });
}
function approvedReviewButtons(card,marked=null){
 const entries=(group.reviewable||[]).filter(r=>!marked||r.uid===marked.uid).sort((a,b)=>b.hole-a.hole||a.alias.localeCompare(b.alias));
 if(!entries.length)return;
 const latest=entries[0];card.append(button('Redigera godkänt hål '+latest.hole+(marked?'':' · '+latest.alias),()=>openApprovedReview(latest),'outline'));
 if(entries.length===1)return;
 const details=h('details',null,'approved-reviews'),label=h('summary','Redigera godkända hål');details.append(label);
 for(const entry of entries){const line=h('div',null,'list-row');line.append(h('span',(marked?'':entry.alias+' · ')+'Hål '+entry.hole+' · '+entry.score+' p'),button('Redigera',()=>openApprovedReview(entry),'outline'));details.append(line)}
 card.append(details);
}
let golfEditor=null;
function closeGolfEditor(){golfEditor?.close();golfEditor=null;}
const golfCourse=()=>group?.courseId||selectedCourse;
const golfPlayers=players=>players.map(p=>({...p,name:playerName(p)}));
function openGolfEditor(hole){
 if(busy||!info?.ordinaryGolfScore)return;
 closeGolfEditor();const code=group.code,uid=api.user()?.uid;
 golfEditor={code,uid,...showGolfEditor({course:golfCourse(),hole,players:golfPlayers(controlled()),onSave:scores=>{
  if(group?.code===code&&api.user()?.uid===uid)void action('saveGolfScore',{scoreHole:hole,scores});
 }})};
}
function ordinaryEntry(hole){return info?.ordinaryGolfScore?golfEntry(golfCourse(),golfPlayers(controlled()),hole,openGolfEditor):null;}
function appendGolfCard(card,players,editable=true){if(info?.ordinaryGolfScore){const d=golfCard(golfCourse(),golfPlayers(players),editable?openGolfEditor:null);if(d)card.append(d);}}
function render(){
 if(golfEditor&&(golfEditor.code!==group?.code||golfEditor.uid!==api?.user()?.uid||!['active','complete'].includes(group?.state)))closeGolfEditor();
 if(trainingEditor&&(trainingEditor.code!==group?.code||trainingEditor.uid!==api?.user()?.uid||!group.trainingEditing))closeTrainingEditor();
 document.body.classList.toggle('zone-playing',group?.state==='active');
 if(group?.state==='active'&&page!=='play')pageSelect('play');
 renderMarkerNotice();renderScoreNotice();showVenue();const box=$('group');
 const canExit=!!group&&(['active','lobby'].includes(group.state)||group.canDiscard);
 $('round-exit').hidden=!canExit;
 if(canExit){$('round-exit-button').textContent=group.state==='lobby'?'Lämna spelgruppen':group.canDiscard?'Stryk tävlingsrundan':'Avsluta spel';$('round-exit-label').textContent=group.state==='lobby'?'Spelgrupp':group.canDiscard?'Avbruten tävling':'Pågående spel';}
$('active-events').hidden=!selectedCourse||!info?.enabled||!!group;$('lobby').hidden=!!group&&['active','lobby','complete','expired','abandoned'].includes(group.state)||!selectedCourse||!info?.enabled||!api?.user()?.emailVerified||!profileName;
 $('availability').hidden=!!group||!$('lobby').hidden||(info?.enabled&&!selectedCourse);
 if(!group){reopened=null;enteredRound=null;lastGateShown='';box.hidden=true;$('map-holder').hidden=true;if(currentMap){currentMap.remove();currentMap=null}return}
 box.hidden=false;
 if(reopened&&(reopened.code!==group.code||!['active','complete'].includes(group.state)))reopened=null;
 const stateKey=reopened?'review:'+reopened.code+':'+reopened.uid+':'+reopened.reviewHole+':'+reopened.expectedVerifiedAt:JSON.stringify(group)+tab+selectedPlayer+selectedMarker+(pending?.requestId||'');
 if(stateKey===renderKey)return;renderKey=stateKey;
 // Preserve map iframe across polling; remove it only when leaving the active view.
 if(group.state!=='active'&&currentMap){currentMap.remove();currentMap=null;$('map-holder').hidden=true}
 const card=h('article',null,'panel');box.replaceChildren(card);
 if(reopened){
  $('map-holder').hidden=true;
  card.append(button('← Tillbaka utan att spara',()=>{reopened=null;renderKey='';render()},'outline'),h('p','Tidigare godkänt resultat gäller tills du sparar ändringen.','muted'));
  summary(card,reopened,'marker');return;
 }
 if(group.state==='lobby'){
  card.append(h('h2','Spelgrupp'),h('p','Dela gruppkoden med medspelarna.','muted'),h('p',group.code,'group-code'),button('Kopiera inbjudningslänk',async()=>{const u=new URL(location.href);u.searchParams.delete('event');u.searchParams.set('course',group.courseId||selectedCourse);u.searchParams.set('join',group.code);try{await navigator.clipboard.writeText(u.href);notice('Inbjudningslänk kopierad.')}catch{notice('Gruppkod: '+group.code)}},'secondary'));
  const qr=button('Visa QR-kod',async()=>{try{const {default:toDataURL}=await import('./zone-qr.js?v=1');const u=new URL(location.href);u.searchParams.delete('event');u.searchParams.set('course',group.courseId||selectedCourse);u.searchParams.set('join',group.code);const img=h('img',null,'qr');img.alt='QR-kod för spelgruppen';img.src=await toDataURL(u.href);qr.replaceWith(img)}catch{notice('QR-koden kunde inte visas. Använd gruppkoden.')}},'outline');card.append(qr);
  for(const p of group.members){const host=group.members.find(x=>x.uid===p.controller);card.append(h('div',playerName(p)+' · '+teeName(p.tee)+(info?.hcpFairwayBonus&&Number.isInteger(p.hcp)?' · HCP '+window.GvikScore.formatHcp(p.hcp):'')+(p.guest?' · Gäst (ej topplista)':'')+(host&&p.controller!==p.uid?' · Mobil: '+host.alias:''),'list-row'))}
  if(info?.sharedPlayers&&group.members.length<4&&group.members.some(m=>m.uid===api.user().uid&&(!m.controller||m.controller===m.uid)))addCompanions(card);
  const invites=h('a','Vänförfrågningar och inbjudningar');invites.href='konto.html#friends-box';card.append(invites);
  if(group.host&&group.mode!=='championship')card.append(button('Starta rundan',()=>action('start')));
  if(group.mode==='championship')card.append(h('p','Mästerskapet skapas och administreras av golfklubben. Klubben tilldelar markörerna och startar spelet.'));
  card.append(button('Uppdatera spelgruppen',()=>refresh(),'outline'));card.append(button('Lämna spelgruppen',requestExit,'outline'));return
 }
 if(group.discarded){
  card.append(h('h2','Tävlingsrundan är struken'),h('p','Dina resultat har tagits bort och du kan göra ett nytt tävlingsförsök. Ingen placering på topplistan.'),button('Till spelval',()=>{group=null;renderKey='';render()},'primary'));return;
 }
 if(['complete','expired','abandoned'].includes(group.state)){
  const results=controlled().length?controlled():[group.spectator].filter(Boolean),result=selected(results,selectedPlayer);
  card.append(h('h2',group.state==='complete'?'Rundan avslutad':group.state==='abandoned'?'Spelet avbrutet':'Rundan har löpt ut'),playerPicker(results,result,id=>selectedPlayer=id,'Resultat för'),h('div',String(result?.total||0),'big-number'),h('p','poäng · '+(group.mode==='training'?'Träningsresultat':'Verifierade hål')));
  if(group.canDiscard)card.append(h('p','Stryk tävlingsrundan för att ta bort dina resultat och kunna starta om.'),button('Stryk tävlingsrundan',requestExit,'primary'));
  else if(group.state==='abandoned')card.append(h('p',group.mode==='training'?'Dina godkända hål finns kvar. Du kan starta ny träning.':group.abandonedReason==='insufficient-markers'?'Spelet har avbrutits eftersom en oberoende markör saknas. Ingen officiell placering.':'Spelet har avbrutits. Ingen officiell placering. Tävlingsförsöket är förbrukat.','muted'));
  if(group.flowV2&&!group.manualPositions&&group.mode!=='training'){const count=(result?.results||[]).filter(r=>r.gpsBonus===50).length;card.append(h('p','GPS-bonus: '+count*50+' p · '+count+'/9 hål', 'tag'));if(count===9)card.append(h('strong','🏅 GPS Master · alla nio hål GPS-verifierade'));}
  if(group.state==='complete'){const entry=ordinaryEntry(9);if(entry)card.append(entry);}
  const zoneCard=h('details',null,'round-scorecard');zoneCard.append(h('summary','ZoneGolf-scorekort · '+(result?.total||0)+' p'));
  for(const r of result?.results||[]){const line=h('div',null,'list-row training-score-row');line.append(h('span','Hål '+r.hole+' · '+(group.state==='abandoned'&&r.score==null?'Ej färdigspelat':statuses[r.status]||r.status)+' · '+(r.score??'–')+' p'+(r.adjustment?(group.manualPositions?' · Spelare ':' · GPS ')+r.adjustment.original+' p, markör '+r.adjustment.score+' p':'')));const edit=trainingEditButton(result,r);if(edit)line.append(edit);zoneCard.append(line)}
  card.append(zoneCard);appendGolfCard(card,results,group.state==='complete'&&controlled().length>0);
  if(group.state==='complete')approvedReviewButtons(card);
  card.append(button(group.state==='abandoned'?'Till spelval':'Spela igen',()=>{group=null;renderKey='';render()},'outline'));return
 }
 if(group.state!=='active')return;
 if(pending&&group.flowV2&&pending.code===group.code&&pending.uid===api?.user()?.uid)card.append(button('Kontrollera väntande registrering',()=>run(async()=>{const r=await api.call('receiptStatus',{code:group.code,requestId:pending.requestId,configVersion:cachedVersion()});group=useGroup(r.group);if(r.saved)persistPending(null);else if(confirm('Registreringen saknas på servern. Kasta det väntande anropet? Markören kan komplettera ett missat slag.'))persistPending(null);renderKey='';render();notice(r.saved?'Registreringen är redan sparad.':'Kontrollen är klar.')}),'outline'));
 const ownList=controlled(),markList=marking(),mine=selected(ownList,selectedPlayer),marked=selected(markList,selectedMarker);
 if(!mine){const host=group.members.find(m=>m.uid===group.members.find(m=>m.uid===api.user().uid)?.controller);card.append(h('h2','Hål '+group.hole+' av 9'+(group.par?' · Par '+group.par:'')),h('p',(group.manualPositions?'Dina slag registreras på ':'Din GPS-position registreras på ')+(host?.alias||'din medspelares')+' mobil.'),h('strong',group.spectator?.alias||profileName),h('p',(group.spectator?.total||0)+' p'),button('Uppdatera',()=>refresh(),'outline'),button('Avsluta spel',requestExit,'outline'));appendGolfCard(card,[group.spectator].filter(Boolean),false);return}
 if(!marked)tab='mine';
 if(group.convertedFromCompetition)card.append(h('p','Tävlingen fortsätter som träning eftersom en oberoende markör saknas. Ingen officiell placering.','tag'));
 if(group.pendingMarkerTargets?.length)card.append(h('p','Mästerskap: tävlingsledningen behöver godkänna markörbyte för '+group.members.filter(m=>group.pendingMarkerTargets.includes(m.uid)).map(playerName).join(', ')+'.','muted'));
 const gate=group.manualPositions&&group.teeCheckedIn?holeTransition(group.hole,enteredHole(),ownList.every(p=>p.locked)):null;
 const showingGate=!!gate&&tab!=='marker',displayHole=showingGate?gate.completed:group.hole,displayPar=displayHole===group.hole?group.par:courseCache?.data?.holes[displayHole-1]?.par;
 const head=h('div',null,'round-head'+(group.manualPositions&&!showingGate&&Date.now()<holePulseUntil?' new-hole-pulse':''));head.append(h('h2','Hål '+displayHole+' av 9'+(displayPar?' · Par '+displayPar:'')),h('span',mine.total+' p','tag'));card.append(head);
 const progress=h('div',null,'progress');for(const r of mine.results)progress.append(h('span',null,r.status==='rejected'?'bad':['approved','corrected'].includes(r.status)?'done':['verify','dispute'].includes(r.status)?'pending':r.hole===group.hole?'current':''));card.append(progress);
 if(marked){const tabs=h('div',null,'game-tabs');tabs.append(button(ownList.length>1?(group.manualPositions?'Spelare':'GPS / spelare'):'Mitt spel',()=>{tab='mine';render()},tab==='mine'?'selected':''),button(group.postHoleReview?('Granska'+(markList.some(m=>m.summary&&['verify','dispute'].includes(m.status))?' · '+markList.filter(m=>m.summary&&['verify','dispute'].includes(m.status)).length:'')):'Markör',()=>{tab='marker';selectedMarker=null;render()},tab==='marker'?'selected':''));card.append(tabs)}
 if(tab==='marker'&&marked){
  card.append(playerPicker(markList,marked,id=>selectedMarker=id,'Du granskar för'));
  if(marked.handover&&!marked.handover.confirmed)card.append(h('p','Du har tagit över som markör. Tidigare slag finns kvar och måste verifieras när hålet är klart.','muted'));
  if(group.postHoleReview){
   if(!marked.summary)card.append(h('p','Inget att granska ännu.','muted'));
  }else{
  const count=marked.strokes.filter(x=>!x.voided).length;card.append(h('div',count+' slag','big-number'));
  if(!marked.locked){
   if(!marked.started)card.append(h('p','Registrera första slaget efter att spelaren checkat in vid tee. Servern kontrollerar detta.','muted'));
   card.append(button('Bekräfta utfört slag för '+playerName(marked),()=>action('stroke'),'primary action-large'),button('Registrera pliktslag',()=>action('penalty'),'secondary'));
   for(const s of marked.strokes.filter(x=>!x.voided).slice(-5).reverse()){const row=h('div',null,'list-row');row.append(h('span','Slag '+s.seq+(s.kind==='penalty'?' · plikt':'')));if(!s.protected)row.append(button('Korrigera',()=>{const reason=requestReason('Varför korrigeras slaget?');if(reason)action('voidStroke',{strokeId:s.id,reason})},'outline'));card.append(row)}
   card.append(button('Granska hålet vid nästa tee',()=>{if(confirm('Är hålet färdigspelat? Lås slagräkningen för '+playerName(marked)+' och granska hela hålet.'))action('lockMarker')},'outline'));
  }else card.append(h('p',marked.started?'Slagräkning låst. Verifiera poängen vid nästa tee.':'Väntar på spelarens tee-incheckning.'));
  }
  summary(card,marked,'marker');approvedReviewButtons(card);if(!marked.summary)for(const flag of marked.flags||[])card.append(h('p',flag,'muted'));
  if(marked.bestPosition)mapCard(card,courseCache?.data?.holes[(marked.reviewHole||group.hole)-1]||group.course,marked.bestPosition,marked.tee);else $('map-holder').hidden=true;
 }else{
  if(showingGate){
   const rows=ownList.map(p=>{const r=p.results.find(x=>x.hole===gate.completed);return {name:playerName(p),score:r?.score??(gate.completed===group.hole&&p.locked?p.preliminary:null),pending:['verify','dispute'].includes(r?.status)}});
   const panel=transitionPanel(gate,rows,enterHole,ordinaryEntry(gate.completed));
   card.append(panel);$('map-holder').hidden=true;
   const gateKey=group.code+':'+gate.completed+':'+gate.waiting;
   if(lastGateShown!==gateKey){lastGateShown=gateKey;panel.scrollIntoView?.({block:'start'});}
  }else{
  lastGateShown='';
  card.append(playerPicker(ownList,mine,id=>selectedPlayer=id,'Du registrerar för'));
  if(mine.handover&&!mine.handover.confirmed)card.append(h('p','Du har fått en ny markör. Tidigare slag är kvar. Den nya markören måste kunna bekräfta hela hålet.','muted'));
  const latest=mine.checks.at(-1),pc=h('div',null,'point-card');pc.append(h('small',mine.locked?'Registrering låst':latest?.zone||'Sikta på målzonerna'),h('div',String(mine.preliminary||0),'big-number'),h('small',group.mode==='training'?'Träningspoäng':'Preliminära poäng'));const earnedHcp=mine.checks.find(c=>c.hcpBonus>0)?.hcpBonus;if(earnedHcp&&!mine.locked)pc.append(h('small','+'+earnedHcp+' p HCP-bonus','score-tree-best'));card.append(pc);
  if(group.manualPositions){
   if(!group.teeCheckedIn)card.append(button(ownList.length>1?'Checka in alla vid tee 1':'Checka in vid tee 1',()=>action('checkInRound',{},true),'primary action-large'));
   else if(mine.locked){card.append(h('p','Hål klart · väntar på bollen','waiting'));}
   else{
    const stroke=Math.max(1,mine.checks.length);
    card.append(button(shotButtonLabel(stroke,group.hole,playerName(mine)),()=>{
      if(busy)return;
      const code=group.code,hole=group.hole,uid=api.user()?.uid,playerId=mine.uid;
      const rules={par:group.par,hcp:mine.hcp,multipliers:group.positionMultipliers,parScoring:group.parScoring,fairwayScoring:group.fairwayScoring,par3Fairway:group.par3Fairway,hcpFairwayBonus:group.hcpFairwayBonus,zones:group.course?.zones||[]};
      showPositionPicker({name:playerName(mine),hole,stroke,rules,onPick:zoneId=>{
       if(group?.code!==code||group?.hole!==hole||api.user()?.uid!==uid||selected(controlled(),selectedPlayer)?.uid!==playerId){notice('Spelaren eller hålet har ändrats. Välj slag igen.');return;}
       void action('registerPosition',{playerId,expectedStroke:stroke,zoneId});
      }});
    },'primary action-large shot-player-button'));
   }
   if(ownList.length>1){
    const row=playerSwitchRow(ownList.map(p=>({id:p.uid,name:playerName(p),locked:p.locked})),mine.uid,id=>{if(busy)return;selectedPlayer=id;render()});
    if(row)card.append(row);
   }
   if(group.teeCheckedIn&&!mine.locked&&mine.checks.length>1)card.append(button('Avsluta hålet',()=>{if(confirm('Avsluta hål '+group.hole+' för '+playerName(mine)+'?'))action('lockPlayer')},'outline'));
   if(mine.checks.length>1){
    const tree=h('div',null,'score-tree manual-shot-tree');for(const [i,c] of mine.checks.slice(1).entries()){const line=h('div',null,'scorecard-line');line.append(h('span','Slag '+(i+1)+' · '+(c.zone||'Utanför zon')),h('strong',(c.points??0)+' p'));tree.append(line)}card.append(tree);
   }
  }else if(!mine.started)card.append(button('Checka in vid tee',()=>action('tee',{},true),'primary action-large'));
  else if(mine.pendingGreen&&!mine.locked){card.append(h('h3','Greenträff!'),h('p',mine.pendingGreen.uncertain?'Nära greenkanten? Mät igen.':'Är bollen på green?'),button('Ja, på green',()=>action('lockPlayer',{confirmGreen:true}),'primary action-large'),button('Mät igen',()=>action('remeasureGreen',{},true),'outline'))}
  else if(!mine.locked){card.append(h('p','Slag '+mine.checks.length),...(group.flowV2&&latest&&mine.checks.length>1?[h('p',(latest.manual?'Manuellt · ':'✓ GPS sparad · ')+(latest.points??0)+' p','tag')]:[]),...(group.flowV2&&group.mode!=='training'?[h('small','+50 p för alla GPS-registrerade slag')]:[]),button('📍 Registrera bollposition',()=>action('check',{},true),'primary action-large'),button('Avsluta hålet',()=>{if(confirm('Avsluta GPS-delen för '+playerName(mine)+'?'))action('lockPlayer')},'outline'))}
  else card.append(h('p',group.flowV2?'Hål klart · väntar på bollen':statuses[mine.status]||mine.status));
  const undo=undoTrainingButton(mine);if(undo)card.append(undo);
  if(!group.flowV2)summary(card,mine,'mine');if(!mine.summary)for(const flag of mine.flags||[])card.append(h('p',flag,'muted'));
  mapCard(card,group.course,null,mine.tee);
  }
  if(!showingGate&&ownList.every(p=>p.locked)){const entry=ordinaryEntry(group.hole);if(entry)card.append(entry);}
  const scorecard=h('details',null,'round-scorecard');scorecard.append(h('summary','ZoneGolf-scorekort · '+mine.total+' p'));
  for(const r of mine.results||[]){const resultLabel=r.score!=null?r.score+' p'+(r.gpsBonus?' · +50 GPS':''):['verify','dispute'].includes(r.status)?'Granskas':r.hole===group.hole?'Pågår':'–';const line=h('div',null,'scorecard-line training-score-row');line.append(h('span','Hål '+r.hole),h('strong',resultLabel));const edit=trainingEditButton(mine,r);if(edit)line.append(edit);scorecard.append(line)}
  card.append(scorecard);appendGolfCard(card,ownList);
 }
 const toolsRow=h('div',null,'game-tools');toolsRow.append(button('↻ Uppdatera',()=>refresh(),'outline'));const guide=h('details',null,'game-help');guide.append(h('summary','Hjälp'),h('p',group.manualPositions?'Checka in vid tee 1. Välj bollens zon efter varje slag. Green avslutar hålet. Tryck Gå vidare till nästa hål när alla på mobilen är klara. I tävling granskar markören vid nästa tee.':'Checka in vid tee. Registrera bollens läge efter varje slag. Bekräfta green eller avsluta hålet. Granska kompisen vid nästa tee.'));toolsRow.append(guide);card.append(toolsRow);
}
function drainPush(){
 if(!pushedUpdate||busy||refreshing||!api?.user())return;
 const update=pushedUpdate;pushedUpdate=null;
 if(group?.code!==update.code||update.uid!==api.user().uid)return;
 if(Number.isSafeInteger(update.seq)&&Number.isSafeInteger(group.signalSeq)){
  if(update.seq<=group.signalSeq)return;
  if(update.seq===group.signalSeq+1&&applyApproval(update))return;
  // A missed change, handover, correction or new hole needs the full role view.
  void refresh();return;
 }
 if(group.flowV2?group.updatedAt<=update.at:group.updatedAt<update.at)void refresh();
}
function applyApproval(update){
 const a=update.approved;
 if(!a||update.reason!=='score-approved'||group.state!=='active'||!group.flowV2||group.hole!==a.current||
    !Number.isInteger(a.slot)||!Number.isInteger(a.hole)||a.hole<1||a.hole>group.hole||
    !Number.isInteger(a.score)||a.score<0||![0,50].includes(a.bonus)||a.score<a.bonus)return false;
 const uid=group.members[a.slot]?.uid;
 const player=group.controlled?.find(p=>p.uid===uid)??(group.spectator?.uid===uid?group.spectator:null);
 const hole=player?.results?.[a.hole-1];
 if(!hole||hole.hole!==a.hole||!['verify','dispute'].includes(hole.status))return false;
 const row={...hole,status:'approved',score:a.score,gpsBonus:a.bonus};
 player.results[a.hole-1]=row;
 player.total=player.results.reduce((n,x)=>n+(x.score??0),0);
 if(a.hole===group.hole)Object.assign(player,{status:'approved',preliminary:a.score,finalScore:a.score,gpsBonus:a.bonus});
 if(group.mine?.uid===uid)group.mine=player;
 group.signalSeq=update.seq;
 group.updatedAt=Math.max(group.updatedAt,update.at);
 render();return true;
}
window.addEventListener('tee-zone-update',e=>{
 const update=e.detail;
 if(!update||update.uid!==api?.user()?.uid||update.id===lastPushId||(group&&group.code!==update.code))return;
 if(pushedUpdate?.code===update.code&&pushedUpdate.seq>=update.seq)return;
 lastPushId=update.id;pushedUpdate=update;drainPush()
});
async function refresh(){if(refreshing||busy||!api?.user())return;refreshing=true;const old=group?.code,epoch=generation;try{const updated=old?await api.call('view',{code:old,configVersion:cachedVersion()}):await api.call('resume');if(epoch!==generation||busy||old!==group?.code)return;group=useGroup(updated);if(pending&&(!group||pending.code!==group.code||(!group.flowV2&&(pending.hole!==group.hole||!['active','lobby'].includes(group.state)))))persistPending(null);render()}catch(e){notice(error(e))}finally{refreshing=false;drainPush()}}
async function rankings(){if(!api)return;if(!$('board-course').value){$('rankings').textContent='Välj bana för att visa topplistan.';return}try{const data=await api.call('leaderboard',{period:$('period').value,className:$('class').value,competition:$('board-event').value,course:$('board-course').value,personal:$('personal').checked,legacy:$('legacy-board')?.checked===true});const rows=$('rankings');rows.replaceChildren();data.rows.forEach((r,i)=>{const row=h('div',null,'list-row');row.append(h('span',(i+1)+'. '+r.alias+' · '+teeName(r.tee)+' · '+r.award+(r.gpsComplete===9?' · GPS Master':'')),h('b',r.score+' p'));rows.append(row)});if(!data.rows.length)rows.textContent='Inga verifierade resultat än.';if(data.limited)rows.append(h('small','Visar de 100 bästa matchande resultaten.'))}catch(e){$('rankings').textContent='Topplistan är inte tillgänglig ännu.'}}
$('load-board').onclick=rankings;
$('create').onclick=()=>run(async()=>{group=useGroup(await api.call('create',{course:selectedCourse,mode:$('mode').value,eventId:$('event').value,tee:$('create-tee').value}));render()});
$('join').onclick=()=>run(async()=>{group=useGroup(await api.call('join',{course:selectedCourse,code:$('join-code').value,tee:$('join-tee').value}));render()});
$('join-code').value=new URL(location.href).searchParams.get('join')||'';
bindZoneLogin();
try{
 api=await import('./zone-api.js?v=5');await api.ready();info=await api.call('public');$('rules-version-notice').hidden=info.fairwayScoring===true&&info.postHoleReview===true&&info.unifiedFairway===true;if(!info.unifiedFairway)$('rules-version-notice').textContent='200-poängszonen för fairway aktiveras efter serveruppdateringen. Befintliga regler gäller tills dess.';else if(!info.hcpFairwayBonus||!info.par3Fairway){$('rules-version-notice').hidden=false;$('rules-version-notice').textContent='De nya fairwayreglerna aktiveras efter serveruppdateringen.';}
 options($('class'),[['','Alla klasser'],...info.classes.map(x=>[x,x])]);initCourses();
 api.watch(async u=>{
  const epoch=++generation;pushedUpdate=null;lastPushId=null;seenMarkers.clear();seenAdjustments.clear();group=null;reopened=null;renderKey='';selectedPlayer=null;selectedMarker=null;profileName=null;$('alias').textContent='';
  const availability=$('availability');
  if(u&&$('zone-sign-in').open)$('zone-sign-in').close();
  $('admin-link').hidden=u?.uid!=='hJkbDc8jPkRD8xPmwQgzEJSlBwa2';
  if(!u?.emailVerified){
   availability.replaceChildren(h('h2',info.enabled?'Logga in för att spela':'Kommer snart'),h('p',info.enabled?'Verifiera ditt konto innan du spelar ZoneGolf.':'Målzonerna behöver konfigureras och godkännas innan spelet öppnar.'));
   const a=h('a',u?'Verifiera e-post':'Logga in');a.id='zone-login';a.href=accountReturnLink();
   if(!u)a.onclick=e=>{e.preventDefault();openZoneLogin()};
   availability.append(a);render();renderEvents();return
  }
  availability.textContent=info.enabled?'Hämtar golfprofil…':'Kommer snart – målzonerna är ännu inte publicerade.';render();renderEvents();
  let profileFailed=false;
  try{
   const p=await api.profile();
   if(epoch!==generation||api.user()?.uid!==u.uid)return;
   const name=typeof p?.name==='string'?p.name.trim():'';
   if(name&&name.length<=24)profileName=name;
   preferredTee=p?.tees?.['pay-and-play']==='knatte'?'knatte':'senior';for(const id of ['create-tee','join-tee'])if([...$(id).options].some(o=>o.value===preferredTee))$(id).value=preferredTee;
  }catch(e){if(epoch!==generation)return;profileFailed=true}
  if(epoch!==generation||api.user()?.uid!==u.uid)return;
  $('alias').textContent=profileName||'';
  if(info.enabled&&!profileName){
   availability.replaceChildren(h('h2',profileFailed?'Golfprofilen kunde inte hämtas':'Spara ditt spelnamn'),h('p',profileFailed?'Ladda om sidan för ett nytt försök.':'Spara en golfprofil under Mitt konto för att starta eller ansluta till ZoneGolf.'));
   const a=h('a',profileFailed?'Mitt konto':'Öppna golfprofilen');a.id='zone-login';a.href=accountReturnLink();availability.append(a);
  }else if(info.enabled)availability.textContent='Välj spelläge';
  await refresh();if(epoch!==generation)return;render();renderEvents();
 });

}catch(e){$('availability').textContent='Kommer snart – servern eller målzonerna är ännu inte tillgängliga.'}
// Gameplay state is pushed only on structural changes using the existing
// social-notification subscription. No scoring poll or background GPS.
window.addEventListener('online',()=>refresh());
let hiddenAt=0;
document.addEventListener('visibilitychange',()=>{
 if(document.hidden){hiddenAt=Date.now();return}
 if(!group||!hiddenAt)return;
 const elapsed=Date.now()-hiddenAt;hiddenAt=0;
 const activeSync=group.state==='active'&&group.mode!=='training'&&group.signalSeq>0;
 if(elapsed>(activeSync?300000:30000))void refresh();
});
if(new URL(location.href).searchParams.get('view')==='help')pageSelect('help');if(new URL(location.href).searchParams.get('view')==='board')pageSelect('board');
