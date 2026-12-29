const $=id=>document.getElementById(id), E=window.GvikScore, key='gvik-rounds-v1';
const say=t=>$('status').textContent=t;
// Only return to this installation's ZoneGolf page. Never redirect to an arbitrary URL.
function zoneReturn(href){
 const current=new URL(href),raw=current.searchParams.get('returnTo');
 if(!raw)return null;
 try{
  const target=new URL(raw,current),allowed=new URL('zonegolf.html',current);
  return target.origin===allowed.origin&&target.pathname===allowed.pathname&&!target.username&&!target.password?target.href:null;
 }catch{return null}
}
const returnTo=zoneReturn(location.href);
function returnToZone(){if(!returnTo)return false;location.replace(returnTo);return true}
if(returnTo){$('account-back').href=returnTo;$('account-back').textContent='← ZoneGolf'}
const OREBRO='Örebro City Golf & Country Club',NO_CLUB='Ingen hemmaklubb';
let savedTees={};
let socialApi;
let searchState={uid:null,name:'',result:null,error:''};
let M,mode='login',busy=false,viewId=0,linked=new Set();
const cache=()=>{try{return JSON.parse(localStorage.getItem(key))||{rounds:{},active:{},prefs:{}}}catch{return {rounds:{},active:{},prefs:{}}}};
function error(e){return ({
 'auth/invalid-credential':'Kontrollera e-post och lösenord.',
 'auth/email-already-in-use':'Adressen är redan registrerad. Prova att logga in eller återställa lösenordet.',
 'auth/weak-password':'Välj ett starkare lösenord.',
 'auth/too-many-requests':'För många försök. Vänta en stund.',
 'auth/invalid-email':'Kontrollera e-postadressen.',
 'permission-denied':'Kunde inte läsa eller spara kontodata. Kontrollera e-postverifieringen.',
 'auth/network-request-failed':'Kontrollera internetanslutningen.'
})[e.code]||'Något gick fel. Försök igen.'}
async function run(fn){if(busy)return;busy=true;const buttons=[...document.querySelectorAll('button:not(:disabled)')];buttons.forEach(b=>b.disabled=true);try{await fn()}catch(e){say(error(e))}finally{busy=false;buttons.forEach(b=>b.disabled=false)}}
function changeMode(m){mode=m;const register=m==='register',reset=m==='reset';$('auth-title').textContent=register?'Skapa konto':reset?'Återställ lösenord':'Logga in';$('name-row').hidden=!register;$('name').required=register;$('password-row').hidden=reset;$('password').required=!reset;$('password').value='';$('password').autocomplete=register?'new-password':'current-password';$('submit-auth').textContent=$('auth-title').textContent;$('switch').textContent=m==='login'?'Skapa konto':'Tillbaka till inloggning';$('forgot').hidden=reset}
function tees(p={}){$('tees').replaceChildren();if($('home-club').value!=='orebro')return;for(const [id,c] of Object.entries(E.courses)){const label=document.createElement('label'),select=document.createElement('select');label.textContent='Tee · '+c.name;select.id='tee-'+id;select.add(new Option('Välj vid rondstart',''));for(const t of Object.keys(c[$('gender').value]))select.add(new Option(E.teeLabel(t),t));select.value=c[$('gender').value][p[id]]?p[id]:'';label.append(select);$('tees').append(label)}}
function roundRow(code,r,action,label){const row=document.createElement('div');row.className='round';const text=document.createElement('div'),line=document.createElement('strong'),sub=document.createElement('small');text.className='round-wrap';line.textContent=E.courses[r.c].name;sub.textContent=new Date(r.d*86400000).toLocaleDateString('sv-SE',{timeZone:'UTC'})+' · '+(r.f?'Avslutad':'Pågår')+' · '+E.stats(r).score+' p';text.append(line,document.createElement('br'),sub);const btn=document.createElement('button');btn.className='secondary';btn.textContent=label;btn.onclick=()=>run(action);row.append(text,btn);return row;}
function openRound(code,r){const c=cache();const existing=c.rounds[code];if(!existing?.dirty&&(!existing||existing.r.n<=r.n)){c.rounds[code]={r,last:r,base:r.n,dirty:false,stamp:0};localStorage.setItem(key,JSON.stringify(c))}sessionStorage.setItem(key+'-open',code);location.href='./?course='+encodeURIComponent(r.c)+'#scorekort'}
async function list(){const uid=M.user()?.uid;if(!uid)return;const codes=await M.codes();if(M.user()?.uid!==uid)return;linked=new Set(codes);const rows=await Promise.allSettled(codes.map(async code=>({code,r:await M.load(code)})));if(M.user()?.uid!==uid)return;
 const list=$('cloud-rounds');list.replaceChildren();let failed=0;for(const res of rows.sort((a,b)=>(b.value?.r?.d||0)-(a.value?.r?.d||0))){if(res.status==='rejected'||!res.value.r){failed++;continue}const {code,r}=res.value;const row=roundRow(code,r,()=>openRound(code,r),'Öppna');const remove=document.createElement('button');remove.textContent='Ta bort';remove.setAttribute('aria-label','Ta bort från kontot');remove.className='secondary';remove.onclick=()=>run(async()=>{if(confirm('Ta bort ronden från kontot? Scorekortet finns kvar med sin rondkod.')){await M.unlink(code);await listRounds()}});row.append(remove);list.append(row)}if(!list.children.length)list.textContent='Inga kopplade ronder ännu.';if(failed)say('Några ronder kunde inte hämtas. Prova Uppdatera.');
 const local=$('local-rounds');local.replaceChildren();for(const [code,e] of Object.entries(cache().rounds)){if(!E.validCode(code)||!E.valid(e.r)||linked.has(code))continue;local.append(roundRow(code,e.r,async()=>{if(!e.base||e.dirty){say('Synka ronden i scorekortet först.');return}if(!await M.load(code)){say('Ronden finns inte på servern ännu.');return}await M.link(code,uid);await listRounds();say('Ronden är kopplad till ditt konto.')},'Koppla'))}if(!local.children.length)local.textContent='Inga fler ronder att koppla.';
}
const listRounds=list;
function clubFields(){const other=$('home-club').value==='other';$('other-club-row').hidden=!other;$('other-club').required=other;tees(savedTees)}
function setClub(p){savedTees=p?.tees||{};const club=p?.homeClub||'';$('home-club').value=!club?'':club===OREBRO?'orebro':club===NO_CLUB?'none':'other';$('other-club').value=$('home-club').value==='other'?club:'';clubFields()}
async function render(u){const id=++viewId;if(searchState.uid!==u?.uid)searchState={uid:u?.uid,name:'',result:null,error:''};for(const name of ['auth','verify','profile','cloud','session','friends'])$(name+'-box').hidden=true;say('');if(!u){$('auth-box').hidden=false;changeMode('login');return}$('session-box').hidden=false;$('email-label').textContent=u.email||'';if(!u.emailVerified){$('verify-box').hidden=false;return}
 $('profile-box').hidden=false;$('cloud-box').hidden=false;$('friends-box').hidden=false;$('friend-content').replaceChildren(friendButton('Sök spelare och visa vänner',socialLoad));let p;try{p=await M.profile()}catch(e){say(error(e));return}if(id!==viewId)return;if(returnTo&&typeof p?.name==='string'&&p.name.trim()&&p.name.trim().length<=24){returnToZone();return}if(returnTo)say('Spara golfprofilen för att fortsätta till ZoneGolf.');$('profile-name').value=p?.name||u.displayName||'';$('hcp').value=p?E.formatHcp(p.h):'';$('gender').value=p?.g||'m';setClub(p);if(p?.name&&isSocialHash())void socialLoad(true);else if(isSocialHash())say('Spara golfprofilen först för att använda vänner och spelinbjudningar.');try{await list()}catch(e){say(error(e))}}
try{M=await import('./member-data.js?v=2');M.watch(u=>render(u).catch(e=>say(error(e))))}catch{say('Kontot kunde inte ansluta till Firebase. Försök igen senare.')}
$('switch').onclick=()=>changeMode(mode==='login'?'register':'login');$('forgot').onclick=()=>changeMode('reset');$('auth-form').onsubmit=e=>{e.preventDefault();run(async()=>{const email=$('email').value.trim(),password=$('password').value;if(mode==='reset'){try{await M.reset(email)}catch(err){if(err.code!=='auth/user-not-found')throw err}say('Om adressen är registrerad skickas ett återställningsmejl.');return}if(mode==='register'){await M.register(email,password,$('name').value.trim());say('Verifieringsmejl skickat.')}else await M.login(email,password);$('password').value=''})};
$('checked').onclick=()=>run(async()=>{const u=await M.check();await render(u);if(!u?.emailVerified)say('E-postadressen är ännu inte verifierad.')});$('resend').onclick=()=>run(async()=>{await M.verify();say('Verifieringsmejl skickat.')});$('logout').onclick=()=>run(async()=>{await M.logout();say('Du är utloggad. Gästronder finns kvar på enheten.')});
$('home-club').onchange=clubFields;$('gender').onchange=()=>tees(savedTees);$('profile-form').onsubmit=e=>{e.preventDefault();run(async()=>{const h=E.parseHcp($('hcp').value,560),name=$('profile-name').value.trim();if(h===null||!name){say('Kontrollera namn och HCP.');return}const selection=$('home-club').value,homeClub=selection==='orebro'?OREBRO:selection==='none'?NO_CLUB:selection==='other'?$('other-club').value.trim():'';
if(!homeClub||homeClub.length>80){say('Välj din hemmaklubb eller ange klubbnamnet.');return}
const tees=selection==='orebro'?Object.fromEntries(Object.keys(E.courses).map(c=>[c,$('tee-'+c).value])):{};
await M.saveProfile({name,h,g:$('gender').value,homeClub,tees});savedTees=tees;if(!returnToZone())say('Profilen sparad.')})};
$('refresh').onclick=()=>run(listRounds);$('code-form').onsubmit=e=>{e.preventDefault();run(async()=>{const code=E.normalizeCode($('code').value),r=await M.load(code);if(!r){say('Ingen rond hittades. Kontrollera rondkoden.');return}await M.link(code);$('code').value='';await listRounds();say('Ronden är kopplad till ditt konto.')})};

function node(tag,text){const n=document.createElement(tag);if(text)n.textContent=text;return n}
function friendButton(label,fn){const b=node('button',label);b.type='button';b.className='secondary';b.onclick=fn;return b}
function isSocialHash(){return ['#friends-box','#friend-requests','#round-invites'].includes(location.hash)}
function scrollSocial(){if(isSocialHash())document.getElementById(location.hash.slice(1))?.scrollIntoView({block:'start',behavior:'smooth'})}
async function socialLoad(scroll=false){await socialRun('socialList',{},scroll===true)}
window.addEventListener('hashchange',()=>{if(isSocialHash()&&M?.user()?.emailVerified){if(!$('friend-requests'))void socialLoad(true);else scrollSocial()}});
window.addEventListener('tee-notification-open',()=>{if(isSocialHash()&&M?.user()?.emailVerified)void socialLoad(true);else if(location.hash==='#verify-box')$('verify-box').scrollIntoView({block:'start',behavior:'smooth'})});

async function socialRun(op,data={},scroll=false){
 const uid=M.user()?.uid,root=$('friend-content');if(!uid)return;
 if(root.dataset.busy==='1')return;root.dataset.busy='1';const bs=[...root.querySelectorAll('button')];bs.forEach(b=>b.disabled=true);
 try{socialApi??=await import('./zone-api.js?v=3');const result=await socialApi.call(op,data);if(M.user()?.uid!==uid)return;if(op==='searchFriends'){
  searchState={uid,name:data.name,result,error:''};renderNameSearch();
 }else{socialRender(result);if(op==='sendFriend')say('Vänförfrågan skickad.')}
 if(scroll)scrollSocial();if(op==='acceptRoundInvite')say('Inbjudan godkänd. Öppna ZoneGolf för att fortsätta rundan.')}
 catch(e){if(M.user()?.uid===uid&&op==='searchFriends'){searchState={uid,name:data.name,result:null,error:e.message||'Kunde inte söka efter spelare. Försök igen.'};renderNameSearch()}else say(e.message||'Kunde inte hämta vänner. Försök igen.')}finally{delete root.dataset.busy;bs.forEach(b=>b.disabled=false);root.querySelector('[data-name-search-submit]')?.removeAttribute('disabled')}
}
function socialRender(s){
 const root=$('friend-content');root.replaceChildren();
 if(s.nameSearch===true){const search=node('div');search.id='name-search';root.append(search);renderNameSearch(s);}
 const code=node('strong',s.code||'Uppdatera för att få vänkod');code.style.letterSpacing='.11em';
 root.append(node('small','Din vänkod'),code,friendButton('Kopiera vänkod',async()=>{try{await navigator.clipboard.writeText(s.code);say('Vänkoden kopierad.')}catch{say('Din vänkod: '+s.code)}}));
 const form=node('form'),label=node('label','Lägg till vän med vänkod'),input=node('input');input.placeholder='Vänkod (6 tecken)';input.maxLength=15;input.required=true;input.autocomplete='off';label.append(input);const send=node('button','Skicka vänförfrågan');form.append(label,send);form.onsubmit=e=>{e.preventDefault();socialRun('sendFriend',{friendCode:input.value})};root.append(form);
 const requests=node('h3','Förfrågningar');requests.id='friend-requests';root.append(requests);
 if(!s.incoming.length&&!s.outgoing.length)root.append(node('p','Inga väntande förfrågningar.'));
 for(const f of s.incoming){const row=node('div');row.className='round';row.append(node('strong',f.alias),friendButton('Godkänn',()=>socialRun('acceptFriend',{uid:f.uid})),friendButton('Avböj',()=>socialRun('declineFriend',{uid:f.uid})));root.append(row)}
 for(const f of s.outgoing)root.append(node('p',f.alias+' · Väntar på svar'));
 root.append(node('h3','Mina vänner'));
 if(!s.friends.length)root.append(node('p','Inga vänner ännu.'));
 for(const f of s.friends){const row=node('div');row.className='round';row.append(node('strong',f.alias),friendButton('Ta bort',()=>{if(confirm('Ta bort '+f.alias+' som vän?'))socialRun('removeFriend',{uid:f.uid})}));root.append(row)}
 const invites=node('h3','Spelinbjudningar');invites.id='round-invites';root.append(invites);
 if(!s.invites.length)root.append(node('p','Inga väntande spelinbjudningar.'));
 for(const i of s.invites){const row=node('div');row.style.cssText='border:1px solid #6c907c;border-radius:12px;padding:12px;margin:10px 0';row.append(node('strong',i.alias+' bjuder in dig till ZoneGolf'),node('p',(i.tee==='knatte'?'Knattetee':'Seniortee')+' · '+i.code),node('p',i.shared?'Delad mobil: '+i.alias+' kommer att registrera din GPS-position. Du godkänner detta för just den här rundan.':'Du registrerar din egen GPS-position.'));
 row.append(friendButton(i.shared?'Godkänn delad mobil':'Gå med',()=>{if(!i.shared||confirm('Ge '+i.alias+' rätt att registrera dina GPS-positioner i denna runda?'))socialRun('acceptRoundInvite',{code:i.code,consent:i.shared})}),friendButton('Avböj',()=>socialRun('declineRoundInvite',{code:i.code})));root.append(row)}
 const a=node('a','Öppna ZoneGolf →');a.href='zonegolf.html';root.append(a,friendButton('Uppdatera vänner och inbjudningar',socialLoad));
}

function renderNameSearch(s){
 const root=$('name-search');if(!root)return;
 if(s&&searchState.result){
  const friends=new Set(s.friends.map(f=>f.uid)),incoming=new Set(s.incoming.map(f=>f.uid)),outgoing=new Set(s.outgoing.map(f=>f.uid));
  searchState.result.matches=searchState.result.matches.map(f=>({...f,status:friends.has(f.uid)?'friend':outgoing.has(f.uid)?'sent':incoming.has(f.uid)?'incoming':'available'}));
 }
 root.replaceChildren();
 const form=node('form'),label=node('label','Sök spelare på namn'),input=node('input');input.type='search';input.placeholder='Spelnamn';input.minLength=2;input.maxLength=80;input.required=true;input.autocomplete='off';input.value=searchState.name;label.append(input);
 const send=node('button','Sök');send.dataset.nameSearchSubmit='1';form.append(label,send);
 form.onsubmit=e=>{e.preventDefault();const name=input.value.trim();if(name.length<2){input.setCustomValidity('Skriv minst två tecken.');input.reportValidity();return}input.setCustomValidity('');socialRun('searchFriends',{name})};input.oninput=()=>input.setCustomValidity('');
 root.append(form);
 const results=node('div');results.setAttribute('aria-live','polite');root.append(results);
 if(searchState.error){results.append(node('p',searchState.error));return}
 const res=searchState.result;if(!res)return;
 if(!res.matches.length)results.append(node('p','Inga spelare hittades.'));
 for(const f of res.matches){
  const row=node('div');row.className='round';const name=node('strong',f.alias);name.style.overflowWrap='anywhere';row.append(name);
  if(f.status==='available')row.append(friendButton('Lägg till',()=>socialRun('sendFriend',{targetUid:f.uid})));
  else if(f.status==='incoming')row.append(friendButton('Godkänn',()=>socialRun('acceptFriend',{uid:f.uid})));
  else row.append(node('small',f.status==='friend'?'Redan vän':'Förfrågan skickad'));
  results.append(row);
 }
 if(res.limited)results.append(node('small','Fler träffar finns. Skriv ett längre namn.'));
 if(res.indexing)results.append(node('small','Spelarregistret uppdateras. Sök igen om du saknar någon.'));
}
