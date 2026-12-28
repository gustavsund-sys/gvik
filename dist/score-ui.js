(function(){
  'use strict';
  if(typeof zonePlayMapMode!=='undefined'&&zonePlayMapMode)return;
  const E=window.GvikScore, C=E.courses, key='gvik-rounds-v1';
  const $=id=>document.getElementById(id);
  const local=new URLSearchParams(location.search).has('test')?sessionStorage:localStorage;
  let cache={rounds:{},active:{},prefs:{}};
  try{const parsed=JSON.parse(local.getItem(key));if(parsed?.rounds&&parsed.active&&parsed.prefs)cache=parsed}catch{}
  const course=typeof courseMeta!=='undefined'?courseMeta.id:'gustavsvik';
  const dialog=$('score-dialog'), content=$('score-content'), scoreBtn=$('score-counter'),roundBtn=$('round-menu'),newBtn=$('round-new'),scoreActions=$('score-actions'),cardBtn=$('score-card-button');
  for(const [code,e] of Object.entries(cache.rounds))if(!E.validCode(code)||!E.valid(e?.r))delete cache.rounds[code];
  const ongoingCodes=c=>Object.keys(cache.rounds).filter(code=>{const r=cache.rounds[code].r;return !r.f&&r.c===c});
  function activeCodeForCourse(c){
    const preferred=cache.active[c],r=cache.rounds[preferred]?.r;
    return r&&r.c===c&&!r.f?preferred:ongoingCodes(c).at(-1)||null;
  }
  let chosen=activeCodeForCourse(course)||(cache.rounds[cache.active[course]]?cache.active[course]:null), panel='home', hole=1,draft=null,message='',loading=false,storageOK=true,syncing=false;
  const entry=()=>cache.rounds[chosen], data=()=>entry()?.r;
  let syncAgain=false,player=0,setupCount=1,adding=false;
  const roster=r=>[r,...(r.players||[])];
  const playerName=(p,i)=>p.name||'Spelare '+(i+1);
  const esc=v=>String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
  const current=r=>({...roster(r)[player],c:r.c});
  const firstMissing=(r,i)=>roster(r).findIndex(p=>p.s[i]==='-');
  const completed=r=>C[r.c].par.filter((_,i)=>firstMissing(r,i)<0).length;
  function choices(r,card){
    const list=roster(r);
    if(list.length===1)return '';
    return '<div class="score-players" role="group" aria-label="Välj spelare">'+list.map((p,j)=>{
      const row={...p,c:r.c},stat=E.stats(row),hit=decodeStroke(p.s[hole-1]);
      const info=card?stat.played+'/'+stat.holes+' hål · '+stat.score+' p':hit===null?'Ej registrerat':hit+' · '+E.points(row,hole-1)+' p';
      return '<button type="button" data-action="player-'+j+'" aria-pressed="'+(j===player)+'"><b>'+esc(playerName(p,j))+'</b><small>'+info+'</small></button>';
    }).join('')+'</div>';
  }
  const headerToggle=$('header-menu-toggle');
  let previousActiveCode=null,engagedCode=null;
  function syncHeaderToggle(){
    if(!headerToggle)return;
    const builder=document.body.classList.contains('builder-mode');
    const collapsed=!builder&&document.body.classList.contains('header-collapsed');
    headerToggle.disabled=builder;
    headerToggle.setAttribute('aria-expanded',String(!collapsed));
    const label=builder?'Örebro City Golf & Country Club':collapsed?'Visa banval och inställningar':'Dölj banval och inställningar';
    headerToggle.setAttribute('aria-label',label);
    headerToggle.title=label;
  }
  function setHeaderCollapsed(collapsed){
    if(!headerToggle)return;
    document.body.classList.toggle('header-collapsed',collapsed);
    syncHeaderToggle();
    if(typeof viewer!=='undefined'&&viewer)requestAnimationFrame(()=>{
      if(viewer){viewer.resize();viewer.scene.requestRender();if(typeof layoutMapLabels==='function')layoutMapLabels()}
    });
  }
  if(headerToggle){
    headerToggle.onclick=()=>{if(!document.body.classList.contains('builder-mode'))setHeaderCollapsed(!document.body.classList.contains('header-collapsed'))};
    new MutationObserver(syncHeaderToggle).observe(document.body,{attributes:true,attributeFilter:['class']});
    syncHeaderToggle();
  }
  const currentHole=()=>typeof state!=='undefined'&&Number(state.view)||0;
  const pretty=code=>code.length===6?code:code.match(/.{1,4}/g).join('-');
  const date=d=>new Date(d*86400000).toLocaleDateString('sv-SE',{timeZone:'UTC'});
  const api=()=>import('./firebase-data.js?v=7');
  function persist(){try{local.setItem(key,JSON.stringify(cache));storageOK=true}catch{storageOK=false}updateButton()}
  function updateButton(){
    const activeCode=activeCodeForCourse(course),r=cache.rounds[activeCode]?.r,h=currentHole(),s=r?.s[h-1];
    const holeInfo=$('mobile-hole-info'),par=C[course]?.par[h-1];
    if(holeInfo){
      holeInfo.hidden=!Number.isInteger(par);
      if(!holeInfo.hidden){
        if($('mobile-hole-number').textContent!==String(h))$('mobile-hole-number').textContent=String(h);
        if($('mobile-hole-par').textContent!==String(par))$('mobile-hole-par').textContent=String(par);
      }
    }
    const active=!!activeCode,engaged=active&&engagedCode===activeCode,pending=active&&!engaged;
    if(!active)engagedCode=null;
    if(engaged&&engagedCode!==previousActiveCode)setHeaderCollapsed(true);
    if(typeof setRoundMapTee==='function'&&(engaged?engagedCode:null)!==previousActiveCode)setRoundMapTee(engaged?r.t:null,engaged);
    previousActiveCode=engaged?engagedCode:null;
    roundBtn.textContent=engaged?'Scorekort':pending?'Pågående rond':'Starta runda';
    roundBtn.title=engaged?'Öppna scorekort':pending?'Öppna pågående rond':'Starta runda eller hämta sparad runda';
    roundBtn.classList.toggle('round-active',active);
    if(newBtn)newBtn.hidden=!pending;
    document.body.classList.toggle('round-pending',pending);
    const showHoleScore=engaged&&Number.isInteger(par);
    scoreBtn.hidden=!showHoleScore;
    if(scoreActions)scoreActions.hidden=!showHoleScore;
    if(cardBtn)cardBtn.hidden=!showHoleScore;
    roundBtn.hidden=!!cardBtn&&!!scoreActions&&showHoleScore;
    const label=r?.players?.length&&h?roster(r).filter(p=>p.s[h-1]!=='-').length+'/'+roster(r).length+' spelare':s&&s!=='-'?(s==='X'?'X':parseInt(s,36)+' slag')+' · '+E.points(r,h-1)+' p':'Registrera score';
    const numberLabel=$('score-counter-hole'),scoreLabel=$('score-counter-label');
    if(numberLabel&&scoreLabel){numberLabel.textContent=h?'Hål '+h:'';scoreLabel.textContent=label}
    else scoreBtn.textContent=(h?'Hål '+h+' · ':'')+label;
    scoreBtn.title=h?'Registrera eller ändra score för hål '+h:'Registrera score';
  }
  const refreshButton=()=>htmButton('refresh',loading?'Hämtar…':'↻ Uppdatera','refresh-round');
  async function refreshRound(){
    const code=chosen,e=entry();
    if(loading||!e)return;
    const warn=s=>{const el=$('score-sync');if(el&&chosen===code)el.textContent=s};
    if(!e.base){e.retryAt=0;await sync();if(!e.base)return warn(syncLabel(e))}
    if(e.dirty&&!e.conflict){e.retryAt=0;await sync();if(e.dirty&&!e.conflict)return warn('Osparade ändringar kvar. Försök igen när du har kontakt med servern.')}
    if(e.conflict&&!window.confirm('Hämta serverns version och ersätta dina lokala ändringar? Du kan först spara en kopia med ny kod.'))return;
    if(chosen!==code||panel!=='card')return;
    const stamp=e.stamp,base=e.base;
    loading=true;render();
    let result='Uppdaterat från servern';
    try{
      const latest=await(await api()).loadRound(code);
      if(!E.valid(latest)||latest.c!==e.r.c||latest.n<base)throw Error();
      if(e.stamp!==stamp||e.base!==base||entry()!==e||panel!=='card'||!dialog.open)return;
      Object.assign(e,{r:latest,last:JSON.parse(JSON.stringify(latest)),base:latest.n,dirty:false,error:false,conflict:false,retryAt:0});
      if(!roster(latest)[player])player=0;
      persist();
    }catch{result='Kunde inte uppdatera. Visar sparad version.'}
    finally{loading=false;if(chosen===code&&panel==='card'&&dialog.open){render();warn(result)}}
  }
  function syncLabel(e){return !storageOK?'Lokal lagring kunde inte sparas':e.conflict&&!e.base?'Rundkoden är redan upptagen – skapa en ny kod':e.conflict?'Konflikt med servern – välj en kopia eller hämta om':e.base&&!e.dirty?'Sparad på servern':e.denied?'Endast sparad lokalt. Servern nekade synkning.':e.error?'Sparad lokalt – servern kunde inte nås':'Sparad lokalt – väntar på servern'}
  // Only reconcile edits to different score cells. Never guess on a changed roster.
  function mergeScores(base,local,remote){
    if(!base||!E.valid(remote))return null;
    const layout=r=>JSON.stringify([r.c,r.d,r.f,roster(r).map(p=>[p.name,p.g,p.h,p.t])]);
    if(layout(base)!==layout(local)||layout(base)!==layout(remote))return null;
    const merged=JSON.parse(JSON.stringify(remote));
    for(const [j,p] of roster(merged).entries()){
      const old=roster(base)[j].s,edited=roster(local)[j].s;
      const scores=p.s.split('');
      for(let i=0;i<old.length;i++){
        if(edited[i]===old[i])continue;
        if(scores[i]!==old[i]&&scores[i]!==edited[i])return null;
        scores[i]=edited[i];
      }
      p.s=scores.join('');
    }
    return merged;
  }
  async function sync(){
    if(syncing){syncAgain=true;return}
    if(!navigator.onLine||new URLSearchParams(location.search).has('test'))return;
    syncing=true;
    try{
      for(const [code,e] of Object.entries(cache.rounds)){
        if(e.memberUid&&e.base&&!e.conflict&&window.TeeMember?.uid===e.memberUid){
          try{await window.TeeMember.link(code,e.memberUid);delete e.memberUid;persist()}catch{}
        }
        if(!e.dirty||e.conflict||!E.valid(e.r)||Date.now()<(e.retryAt||0))continue;
        let copy=JSON.parse(JSON.stringify(e.r)),stamp=e.stamp,base=e.base;
        try{
          const db=await api();
          let n;
          try{n=await db.saveRound(code,copy,base)}
          catch(err){
            if(err.message!=='round-conflict')throw err;
            const latest=await db.loadRound(code);
            const merged=mergeScores(e.last,e.r,latest);
            if(!merged)throw err;
            base=e.base=latest.n;e.last=latest;e.r=merged;stamp=e.stamp;
            if(entry()===e&&dialog.open&&panel==='card')render();
            copy=JSON.parse(JSON.stringify(merged));
            n=await db.saveRound(code,copy,base);
          }
          e.last={...copy,n};
          e.base=n;e.r.n=n;
          if(e.memberUid&&window.TeeMember?.uid===e.memberUid){
            try{await window.TeeMember.link(code,e.memberUid);delete e.memberUid}catch{}
          }e.error=false;e.denied=false;e.retryAt=0;if(e.stamp===stamp)e.dirty=false;else syncAgain=true;
        }catch(error){
          if(String(error.message).includes('round-code-collision')||String(error.message).includes('round-conflict'))e.conflict=true;
          e.denied=error.code==='permission-denied';e.error=true;e.retryAt=Date.now()+(error.code==='permission-denied'?120000:30000);
        }
        persist();
      }
    }finally{syncing=false;if(syncAgain){syncAgain=false;setTimeout(sync,0)}if(dialog.open&&panel==='code')render();if(dialog.open&&panel==='card'&&entry()&&!loading&&entry().conflict)render();const el=$('score-sync');if(el&&entry())el.textContent=syncLabel(entry());}
  }
  function markDirty(e){e.stamp=(e.stamp||0)+1;e.dirty=true}
  function change(){markDirty(entry());persist();void sync()}
  function finishRound(code){const e=cache.rounds[code];if(e&&!e.r.f){e.r.f=true;markDirty(e)}}
  function confirmReplacement(codes){
    return !codes.length||window.confirm((codes.length===1?'Den pågående ronden avslutas':'De '+codes.length+' pågående ronderna avslutas')+' om du fortsätter. Registrerade slag sparas och ospelade hål lämnas tomma. Vill du fortsätta?');
  }
  function activate(code){
    if(chosen!==code)player=0;chosen=code;const r=data();cache.active[r.c]=code;if(r.c===course&&!r.f)engagedCode=code;persist();
    if(r.c!==course){const u=new URL(location.href);u.searchParams.set('course',r.c);location.href=u.href;return false}return true;
  }
  function navigate(i){
    const button=document.querySelector('.hole-button[data-view="'+i+'"]');
    if(button&&!button.disabled)button.click();
  }
  function open(p){
    if(p==='start'){adding=false;setupCount=1}
    if(p!==panel)dialog.scrollTop=0;
    panel=p;message='';if(!dialog.open)dialog.showModal();render()}
  function htmButton(action,label,cls=''){return '<button type="button" class="'+cls+'" data-action="'+action+'">'+label+'</button>'}
  const action=(a,l)=>htmButton(a,l,'score-primary');
  const field=(id,i)=>$('score-'+id+(i?'-'+i:''));
  function readRows(){
    return Array.from({length:setupCount},(_,i)=>({
      name:field('name',i).value.trim(),g:field('gender',i).value,
      t:field('tee',i).value,value:field('hcp',i).value
    }));
  }
  function setup(rows){
    setupCount=rows.length;
    const multi=adding||rows.length>1;
    const fields=rows.map((row,i)=>{
      const suffix=i?'-'+i:'';
      const n=adding?roster(data()).length+1:i+1;
      return '<fieldset><legend>Spelare '+n+'</legend><div class="score-row"><label>Namn'+(multi?'':' (valfritt)')+
        '<input id="score-name'+suffix+'" maxlength="24" autocomplete="off" placeholder="Förnamn" '+(multi?'required ':'')+'value="'+esc(row.name)+'"></label>'+
        (i?htmButton('remove-'+i,'Ta bort','remove-player'):'')+'</div>'+
        '<div class="player-details"><label>HCP<input id="score-hcp'+suffix+'" inputmode="decimal" required maxlength="6" value="'+esc(row.value??E.formatHcp(row.h))+'"></label>'+
        '<label>Slopetabell<select id="score-gender'+suffix+'"><option value="m">Herrar</option><option value="w">Damer</option></select></label>'+
        '<label>Tee<select id="score-tee'+suffix+'"></select></label></div><small id="score-handicap'+suffix+'"></small></fieldset>';
    }).join('');
    content.innerHTML='<h2>'+(adding?'Lägg till spelare':'Starta runda')+'</h2><p>'+C[course].name+' · '+C[course].par.length+' hål</p>'+
      '<form id="score-start">'+fields+(!adding&&rows.length<4?htmButton('append','+ Lägg till spelare'):'')+
      '<small>Den som har rundkoden kan se namn, HCP och resultat samt ändra ronden. Använd gärna smeknamn.</small>'+
      '<button class="score-primary" type="submit">'+(adding?'Spara spelare':'Starta runda')+'</button></form>'+
      htmButton(adding?'card':'home','Tillbaka')+'<p class="score-message" role="status"></p>';
    rows.forEach((row,i)=>{
      const gender=field('gender',i),tee=field('tee',i),hcp=field('hcp',i),out=field('handicap',i);
      gender.value=row.g;
      function preview(){
        const h=E.parseHcp(hcp.value);
        if(h===null){out.textContent='Ange HCP mellan +4,0 och 54,0';return}
        const ch=E.playingHcp(course,gender.value,tee.value,h);
        out.textContent='Spelhandicap för rundan · '+C[course].index.reduce((a,j)=>a+E.extra(ch,j),0)+' slag';
      }
      function tees(preferred){
        const opts=Object.keys(C[course][gender.value]).reverse();
        tee.replaceChildren(...opts.map(t=>new Option(E.teeLabel(t),t)));
        if(opts.includes(preferred))tee.value=preferred;
        preview();
      }
      gender.onchange=()=>tees(tee.value);tee.onchange=hcp.oninput=preview;tees(row.t);
    });
  }
  function render(){
    const r=data();if(r&&!E.valid(r)){chosen=null;panel='home'}
    const e=entry();
    let body='';
    if(panel==='start'||panel==='add'){
      let prefs=cache.prefs[course]||{g:'m',h:180,t:Object.keys(C[course].m).at(-1)};
      const profile=window.TeeMember?.profile;
      if(profile&&!adding) prefs={name:profile.name,h:Math.min(profile.h,540),g:profile.g,t:profile.tees[course]||prefs.t};
      return setup(adding?[{...prefs,name:''}]:[{...prefs,name:prefs.name||''}]);
    }
    if(panel==='home'){
      body='<h2>Scorekort</h2><p>'+C[course].name+'</p>'+action('start','Starta ny runda');
      const active=activeCodeForCourse(course);if(active){const ar=cache.rounds[active].r;body+=htmButton('open-'+active,'Pågående rond · '+completed(ar)+'/'+C[course].par.length+' hål');}
      body+='<form id="score-load"><label>Hämta med rundkod<input id="score-code-input" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="30" placeholder="K7M4X9" required></label><button type="submit" class="score-primary" '+(loading?'disabled':'')+'>'+(loading?'Hämtar…':'Hämta runda')+'</button></form>';
      const rounds=Object.entries(cache.rounds).filter(([code,x])=>E.validCode(code)&&E.valid(x.r)).reverse();
      if(rounds.length)body+='<h3>Mina rundor</h3><div class="score-history">'+rounds.map(([code,x])=>htmButton('open-'+code,C[x.r.c].name+' · '+date(x.r.d)+' · '+(x.r.players?.length?roster(x.r).length+' spelare':E.stats(x.r).score+' p')+(x.r.f?' (avslutad)':' (pågår)'))).join('')+'</div>';
    }else if(!r){panel='home';return render()}
    else if(panel==='code'){
      const confirmed=chosen.length!==6||!!e.base;
      body='<h2>Din rundkod</h2><p>Spara koden privat. Den som har den kan öppna och ändra rundan.</p><div class="score-code">'+pretty(chosen)+'</div><p id="score-sync" role="status">'+syncLabel(e)+'</p>'+
        (confirmed?htmButton('copy','Kopiera kod')+htmButton('image','Spara kod som bild'):'<p>Rundkoden är preliminär tills servern har bekräftat den. Du kan fortsätta spela under tiden.</p>')+
        (e.conflict&&!e.base?htmButton('recode','Skapa ny rundkod'):e.dirty&&!e.conflict?htmButton('retry','Försök synkronisera igen'):'')+action('resume','Till rundan');
    }else if(panel==='hole'||panel==='saved'){
      const who=current(r),c=C[r.c],i=hole-1,ch=E.playingHcp(r.c,who.g,who.t,who.h),x=E.extra(ch,c.index[i]);
      body='<div class="score-hole-heading"><h2>Hål '+hole+'</h2><nav class="score-hole-nav" aria-label="Byt hål"><button type="button" data-action="step-prev" aria-label="Föregående hål" title="Föregående hål" '+(hole===1?'disabled':'')+'>‹</button><button type="button" data-action="step-next" aria-label="Nästa hål" title="Nästa hål" '+(hole===c.par.length?'disabled':'')+'>›</button></nav></div><p class="score-hole-meta">Par '+c.par[i]+' · Index '+c.index[i]+' · '+x+' extraslag</p>';
      body+=choices(r,false);
      if(r.players?.length)body+='<small class="player-status" role="status">'+esc(message||('Registrera för '+playerName(who,player)+' · '+E.teeLabel(who.t)))+'</small>';
      body+='<div class="score-keys">'+Array.from({length:9},(_,j)=>htmButton('num-'+(j+1),j+1,draft===j+1?'selected':'')).join('')+'</div><div class="score-row">'+htmButton('more','10+ slag',typeof draft==='number'&&draft>=10?'selected':'')+htmButton('pick','Upptagen boll',draft==='X'?'selected':'')+'</div>';
      if(typeof draft==='number'&&draft>=10)body+='<label>Antal slag<input id="score-many" inputmode="numeric" type="number" min="10" max="32" value="'+draft+'"></label>';
      body+=htmButton('save',r.players?.length?'Spara för '+esc(playerName(who,player)):'Spara score','score-primary')+htmButton('view-hole','Visa hålvy');
      if(panel==='saved'){body+='<div class="score-result"><strong>'+E.points(who,i)+' poäng</strong><span>Score sparad</span></div>'+action(hole<c.par.length?'next':'card',hole<c.par.length?'Nästa hål':'Visa scorekort')}
      if(panel!=='saved'||hole<c.par.length)body+=htmButton('card','Visa scorekort');
    }else if(panel==='card'){
      const who=current(r),c=C[r.c],t=E.stats(who),ch=E.playingHcp(r.c,who.g,who.t,who.h);
      body='<div class="score-hole-heading"><h2>'+c.name+'</h2>'+refreshButton()+'</div>'+
        '<div class="round-status" id="score-sync" role="status">'+syncLabel(e)+'</div>'+choices(r,true)+
        '<p><strong>'+esc(playerName(who,player))+' · '+(r.f?'Avslutad rond':'Pågående rond')+'</strong> · '+date(r.d)+'<br>HCP '+E.formatHcp(who.h)+' · '+E.teeLabel(who.t)+' · '+(who.g==='m'?'Herrar':'Damer')+'</p><div class="score-summary"><div><small>Spelade hål</small><strong>'+t.played+'/'+t.holes+'</strong></div><div><small>Slag'+(t.picked?'*':'')+'</small><strong>'+t.strokes+'</strong></div><div><small>Poäng</small><strong>'+t.score+'</strong></div></div>';
      if(!r.f&&roster(r).length<4)body+=htmButton('add','+ Lägg till spelare');
      body+='<table class="score-table"><thead><tr><th>Hål</th><th>Par</th><th>Extra</th><th>Slag</th><th>Poäng</th></tr></thead><tbody>'+c.par.map((p,i)=>'<tr><td>'+htmButton('hole-'+(i+1),i+1)+'</td><td>'+p+'</td><td>'+E.extra(ch,c.index[i])+'</td><td>'+(who.s[i]==='-'?'–':who.s[i]==='X'?'X':parseInt(who.s[i],36))+'</td><td>'+(E.points(who,i)??'–')+'</td></tr>').join('')+'</tbody></table>';
      if(t.picked)body+='<p>* Summan omfattar hål med registrerat antal slag.</p>';
      body+=htmButton('code','Visa rundkod')+(e.conflict?(!e.base?htmButton('recode','Skapa ny rundkod'):htmButton('fork','Spara lokal kopia med ny kod')):'')+(r.f?htmButton('reopen','Återuppta avslutad rond'):completed(r)<t.holes?action('resume','Fortsätt rundan'):'')+htmButton('start','Starta ny runda')+htmButton('home','Mina rundor')+(!r.f?htmButton('finish','Avsluta runda'):'');
    }
    content.innerHTML=body+'<p class="score-message" role="status"></p>';
    content.querySelector('.score-message').textContent=panel==='hole'&&r?.players?.length?'':message;
  }
  const decodeStroke=s=>!s||s==='-'?null:s==='X'?'X':parseInt(s,36);
  const readDraft=()=>$('score-many')?Number($('score-many').value):draft;
  function openHole(i,preferred){
    hole=i;const r=data(),missing=firstMissing(r,i-1);
    player=preferred??(missing>=0?missing:player);
    draft=decodeStroke(current(r).s[i-1]);open('hole');
  }
  function stepHole(offset){
    const r=data(),next=hole+offset;
    if(!r||next<1||next>C[r.c].par.length)return;
    if(!canLeaveHole('byta hål'))return;
    navigate(next);openHole(next);
    content.querySelector('[data-action="step-'+(offset<0?'prev':'next')+'"]:not(:disabled)')?.focus?.({preventScroll:true});
  }
  function canLeaveHole(verb){return readDraft()===decodeStroke(current(data()).s[hole-1])||window.confirm('Du har osparade slag. Vill du '+verb+' utan att spara?')}
  function selectResume(){const r=data();if(!r)return open('home');if(r.f)return open('card');const i=C[r.c].par.findIndex((_,j)=>firstMissing(r,j)>=0)+1;if(!i)return open('card');navigate(i);openHole(i)}
  function setScore(s){const r=roster(data())[player];r.s=r.s.slice(0,hole-1)+s+r.s.slice(hole);change()}
  function showMessage(s){message=s;const el=content.querySelector('.score-message');if(el)el.textContent=s}
  function unusedCode(){let code;do{code=E.randomCode()}while(cache.rounds[code]);return code}
  function newRound(r,closeCodes=[]){const code=unusedCode();for(const old of closeCodes)finishRound(old);cache.rounds[code]={r,base:0,stamp:1,dirty:true,...(window.TeeMember?.uid?{memberUid:window.TeeMember.uid}:{})};activate(code);void sync();open('code')}
  async function image(){
    const r=data(),c=document.createElement('canvas');c.width=1000;c.height=640;const ctx=c.getContext('2d');ctx.fillStyle='#10352b';ctx.fillRect(0,0,1000,640);ctx.fillStyle='#d5ee89';ctx.font='bold 30px system-ui';ctx.fillText('ÖREBRO CITY GOLF & CC',60,85);ctx.fillStyle='#fff';ctx.font='bold 46px system-ui';ctx.fillText(C[r.c].name,60,155);ctx.font='28px system-ui';ctx.fillText('Din rundkod · '+date(r.d),60,225);ctx.font='bold 51px monospace';ctx.fillText(pretty(chosen),60,330,880);ctx.font='28px system-ui';ctx.fillText(r.players?.length?roster(r).length+' spelare · '+completed(r)+' hål spelade':'HCP '+E.formatHcp(r.h)+' · '+E.teeLabel(r.t)+' · '+E.stats(r).score+' poäng',60,415);ctx.font='24px system-ui';ctx.fillText('Spara koden privat. Den ger tillgång till rundan.',60,500);ctx.fillText(entry().base&&!entry().dirty?'Sparad på servern':'Sparad lokalt – synkning krävs',60,545);ctx.fillText('gustavsund-sys.github.io/gvik/',60,590);const filename='rundkod-'+chosen+'.png';
    // Encode synchronously so the native share sheet can open within the button's user gesture.
    const bytes=Uint8Array.from(atob(c.toDataURL('image/png').split(',')[1]),x=>x.charCodeAt(0));
    const blob=new Blob([bytes],{type:'image/png'});
    if(typeof File==='function'&&typeof navigator.share==='function'&&typeof navigator.canShare==='function'){
      const payload={files:[new File([blob],filename,{type:'image/png'})]};
      if(navigator.canShare(payload)){
        try{await navigator.share(payload);return}catch(error){
          if(error.name==='AbortError')return;
          showMessage('Delningsmenyn kunde inte öppnas. Bilden hämtas som fil i stället.');
        }
      }
    }
    const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  content.addEventListener('submit',async ev=>{
    ev.preventDefault();
    if(ev.target.id==='score-start'){
      const rows=readRows(),players=[];
      for(const {name,g,t,value} of rows){
        const h=E.parseHcp(value);
        if(h===null||!C[course][g]?.[t])return showMessage('Kontrollera HCP och tee för varje spelare.');
        if((!name&&(adding||rows.length>1))||name.length>24)return showMessage('Ange ett namn för varje spelare.');
        players.push({...(name?{name}:{}),g,t,h,s:'-'.repeat(C[course].par.length)});
      }
      if(adding){
        const r=data();if(!r||r.f||roster(r).length>=4)return;
        (r.players??=[]).push(players[0]);player=roster(r).length-1;change();return open('card');
      }
      const old=ongoingCodes(course);if(!confirmReplacement(old))return;
      const [first,...rest]=players,{h,g,t,name}=first;
      cache.prefs[course]={h,g,t,name};
      newRound({v:1,c:course,...first,...(rest.length?{players:rest}:{}),d:Math.floor(Date.now()/86400000),f:false,n:0},old);
    }else if(ev.target.id==='score-load'){
      const code=E.normalizeCode($('score-code-input').value);if(!E.validCode(code)){showMessage('Kontrollera rundkoden.');return}
      if(cache.rounds[code]&&E.valid(cache.rounds[code].r)){
        if(activate(code)){open('card');if(navigator.onLine&&!entry().dirty)await refreshRound()}return
      }
      loading=true;render();try{const r=await(await api()).loadRound(code);if(!E.valid(r))throw Error('not-found');loading=false;cache.rounds[code]={r,last:JSON.parse(JSON.stringify(r)),base:r.n,dirty:false,stamp:0};if(activate(code))open('card')}catch{showMessage('Kunde inte hämta rundan. Kontrollera koden och anslutningen.')}finally{loading=false;const b=content.querySelector('#score-load button');if(b){b.disabled=false;b.textContent='Hämta runda'}}
    }
  });
  content.addEventListener('click',async ev=>{
    const b=ev.target.closest('[data-action]');if(!b)return;const a=b.dataset.action,r=data();
    if(a==='refresh')return refreshRound();
    if(a==='add'&&r&&!r.f&&roster(r).length<4){adding=true;setupCount=1;return open('add')}
    if(a==='append'||a.startsWith('remove-')){
      const rows=readRows();
      if(a==='append'&&rows.length<4)rows.push({name:'',g:rows[0].g,t:rows[0].t,h:180});
      else if(a.startsWith('remove-'))rows.splice(Number(a.slice(7)),1);
      setup(rows);if(a==='append')$('score-name-'+(rows.length-1))?.focus?.();return;
    }
    if(a.startsWith('player-')){
      const index=Number(a.slice(7));if(!roster(r)[index]||index===player)return;
      if(panel==='card'){player=index;render()}else if(canLeaveHole('byta spelare'))openHole(hole,index);
      return;
    }
    if(a==='card'&&panel==='hole'&&!canLeaveHole('visa scorekortet'))return;
    if(a==='home'||a==='start'||a==='card'||a==='code')open(a);
    else if(a.startsWith('open-')){if(activate(a.slice(5)))open('card')}
    else if(a.startsWith('hole-')){const i=Number(a.slice(5));navigate(i);openHole(i,player)}
    else if(a==='resume')selectResume();
    else if(a.startsWith('num-')){message='';draft=Number(a.slice(4));panel='hole';render()}
    else if(a==='more'){draft=typeof draft==='number'&&draft>=10?Math.min(32,draft+1):10;panel='hole';render()}
    else if(a==='pick'){draft='X';panel='hole';render()}
    else if(a==='save'){if($('score-many'))draft=Number($('score-many').value);if(draft!=='X'&&(!Number.isInteger(draft)||draft<1||draft>32)){showMessage('Välj antal slag.');return}setScore(draft==='X'?'X':draft.toString(36).toUpperCase());const next=firstMissing(r,hole-1);
      if(next>=0){
        const result=playerName(current(r),player)+' · '+E.points(current(r),hole-1)+' poäng';
        openHole(hole,next);message=result+' · Nästa är '+playerName(current(r),player);render();
      }else{panel='saved';render()}}
    else if(a==='view-hole'){if(canLeaveHole('visa hålvyn')){if(currentHole()!==hole)navigate(hole);dialog.close()}}
    else if(a==='step-prev')stepHole(-1);
    else if(a==='step-next'||a==='next')stepHole(1);
    else if(a==='finish'){if(r&&!r.f&&window.confirm('Avsluta ronden? Registrerade slag sparas och ospelade hål lämnas tomma.')){finishRound(chosen);persist();void sync();open('card')}}
    else if(a==='reopen'){const others=ongoingCodes(r.c).filter(code=>code!==chosen);if(confirmReplacement(others)){for(const code of others)finishRound(code);r.f=false;cache.active[r.c]=chosen;if(r.c===course)engagedCode=chosen;change();open('card')}}
    else if(a==='recode'){
      const e=entry();if(e?.conflict&&!e.base){const old=chosen,code=unusedCode();cache.rounds[code]={...e,conflict:false,error:false,retryAt:0};delete cache.rounds[old];if(cache.active[r.c]===old)cache.active[r.c]=code;if(engagedCode===old)engagedCode=code;chosen=code;persist();open('code');void sync()}
    }
    else if(a==='fork'){
      const original=entry();
      newRound(JSON.parse(JSON.stringify({...r,n:0})));
      // Keep the original accessible for a later explicit refresh.
      original.conflict=true;persist();
    }
    else if(a==='copy'){try{await navigator.clipboard.writeText(pretty(chosen));showMessage('Koden kopierad.')}catch{showMessage('Markera och kopiera koden manuellt.')}}
    else if(a==='image')await image();
    else if(a==='retry'){entry().retryAt=0;void sync();showMessage('Försöker synkronisera…')}
  });
  roundBtn.onclick=()=>{const code=activeCodeForCourse(course);if(code){if(activate(code))open('card')}else open('home')};
  if(newBtn)newBtn.onclick=()=>open('start');
  if(cardBtn)cardBtn.onclick=()=>{const code=activeCodeForCourse(course);if(code&&code===engagedCode){if(chosen!==code)player=0;chosen=code;open('card')}};
  scoreBtn.onclick=()=>{const code=activeCodeForCourse(course);if(code&&code===engagedCode&&currentHole()){if(chosen!==code)player=0;chosen=code;openHole(currentHole())}};
  const allowClose=()=>panel!=='hole'||canLeaveHole('stänga');
  $('score-close').onclick=()=>{if(allowClose())dialog.close()};
  dialog.addEventListener('cancel',e=>{if(!allowClose())e.preventDefault()});
  new MutationObserver(updateButton).observe($('map-title'),{childList:true,subtree:true});
  window.addEventListener('online',sync);window.addEventListener('focus',sync);setInterval(sync,30000);
  if(location.hash==='#scorekort'){
    const openKey=key+'-open';
    let code;
    try{code=sessionStorage.getItem(openKey);sessionStorage.removeItem(openKey)}catch{}
    history.replaceState(null,'',location.pathname+location.search);
    if(cache.rounds[code]?.r.c===course){activate(code);open('card')}
    else open('home');
  }
  updateButton();void sync();
})();
