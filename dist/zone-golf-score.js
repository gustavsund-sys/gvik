import './score-engine.js?v=5';
const E=globalThis.GvikScore;
const el=(tag,text,cls)=>{const a=document.createElement(tag);if(text!=null)a.textContent=text;if(cls)a.className=cls;return a};
const btn=(text,fn,cls='outline')=>{const b=el('button',text,cls);b.type='button';b.onclick=fn;return b};
const result=(p,hole)=>p.results?.find(r=>r.hole===hole);
const name=p=>p.name||p.alias;
export function golfPoints(course,p,hole,score,gender=p.golfGender){
 const c=E.courses[course];if(score==null||!c?.[gender]?.[p.tee]||!Number.isInteger(p.hcp)||!c.par[hole-1])return null;
 if(score==='X')return 0;
 return Math.max(0,2+c.par[hole-1]+E.extra(E.playingHcp(course,gender,p.tee,Math.min(p.hcp,540)),c.index[hole-1])-score);
}
const scoreText=(course,p,hole)=>{const s=result(p,hole)?.golfScore;if(s==null)return '–';const points=golfPoints(course,p,hole,s);return (s==='X'?'X':s+' slag')+(points==null?'':' · '+points+' p')};
export function golfEntry(course,players,hole,onEdit){
 const list=players.filter(p=>result(p,hole)?.golfLocked);if(!list.length||!E.courses[course])return null;
 const box=el('div',null,'golf-score-entry');box.append(el('strong','Vanlig score · hål '+hole));
 for(const p of list){const row=el('div',null,'golf-score-line');row.append(el('span',name(p)),el('b',scoreText(course,p,hole)));box.append(row)}
 box.append(btn(list.every(p=>result(p,hole).golfScore!=null)?'Ändra score':'Registrera score',()=>onEdit(hole),'secondary golf-entry-button'));
 return box;
}
export function golfCard(course,players,onEdit){
 if(!E.courses[course]||!players.length)return null;
 const d=el('details',null,'round-scorecard golf-scorecard');d.append(el('summary','Scorekort · Stableford'));
 for(const p of players){
  const section=el('section',null,'golf-card-player'),rs=p.results||[];
  const played=rs.filter(r=>r.golfScore!=null),strokes=played.reduce((n,r)=>n+(typeof r.golfScore==='number'?r.golfScore:0),0),points=played.reduce((n,r)=>n+(golfPoints(course,p,r.hole,r.golfScore)??0),0),picked=played.some(r=>r.golfScore==='X');
  section.append(el('strong',name(p)),el('small','HCP '+E.formatHcp(Math.min(p.hcp,540))+' · '+E.teeLabel(p.tee)+(p.golfGender?' · '+(p.golfGender==='m'?'Herr':'Dam'):'')));
  const head=el('div',null,'golf-table-row golf-table-head');for(const t of ['Hål','Par','Slag','Poäng'])head.append(el('span',t));section.append(head);
  for(const r of rs){const row=el('div',null,'golf-table-row'),v=r.golfScore,pts=golfPoints(course,p,r.hole,v);row.append(el('span',String(r.hole)),el('span',String(E.courses[course].par[r.hole-1]??'–')));
   const cell=onEdit&&r.golfLocked?btn(v==null?'＋':String(v),()=>onEdit(r.hole),'outline golf-card-edit'):el('span',v==null?'–':String(v));if(onEdit&&r.golfLocked)cell.setAttribute('aria-label','Ändra score för '+name(p)+' hål '+r.hole);row.append(cell,el('b',pts==null?'–':String(pts)));section.append(row)}
  const total=el('div',null,'golf-table-row golf-table-total');total.append(el('strong','Totalt'),el('span',played.length+'/'+rs.length),el('strong',played.length?String(strokes)+(picked?'*':''):'–'),el('strong',played.length?points+' p':'–'));section.append(total);if(picked)section.append(el('small','* Upptagen boll ingår inte i slagtotalt.'));d.append(section);
 }
 return d;
}
export function showGolfEditor({course,hole,players,onSave}){
 const dialog=el('dialog',null,'training-editor golf-score-editor'), close=()=>{if(dialog.open)dialog.close();dialog.remove()}, error=el('p',null,'golf-error');error.hidden=true;
 const heading=el('div',null,'golf-editor-heading');heading.append(el('h2','Score · hål '+hole),btn('×',close,'outline golf-close'));dialog.append(heading);
 const drafts=[];
 for(const p of players.filter(p=>result(p,hole)?.golfLocked)){
  const r=result(p,hole),state={p,score:r.golfScore??null,gender:p.golfGender??null,original:r.golfScore??null};drafts.push(state);
  const card=el('section',null,'golf-editor-player'),caption=el('div',null,'golf-editor-caption'),points=el('strong');caption.append(el('strong',name(p)),points);card.append(caption);
  if(!state.gender){const label=el('label','Slopetabell'),sel=el('select');for(const [v,t] of [['','Välj dam/herr'],['m','Herr'],['w','Dam']]){const opt=el('option',t);opt.value=v;sel.append(opt)}sel.value='';sel.onchange=()=>{state.gender=sel.value||null;update()};label.append(sel);card.append(label)}
  const keys=el('div',null,'golf-number-grid'),buttons=[];
  const set=v=>{state.score=v;more.hidden=!(typeof v==='number'&&v>=10);more.value=more.hidden?'':String(v);update()};
  for(let n=1;n<=9;n++){const b=btn(String(n),()=>set(n));buttons.push([n,b]);keys.append(b)}card.append(keys);
  const actions=el('div',null,'golf-editor-actions'),plus=btn('10+ slag',()=>{set(typeof state.score==='number'&&state.score>=10?state.score:10);more.focus?.()}),pickup=btn('Upptagen boll',()=>set('X')),clear=btn('Rensa',()=>set(null));actions.append(plus,pickup,clear);card.append(actions);
  const more=el('input');more.type='number';more.min='10';more.max='33';more.step='1';more.inputMode='numeric';more.setAttribute('aria-label','Antal slag 10–33');more.oninput=()=>{state.score=more.value===''?NaN:Number(more.value);update()};card.append(more);
  function update(){for(const [n,b] of buttons){b.classList.toggle('selected',state.score===n);b.setAttribute('aria-pressed',String(state.score===n))}pickup.classList.toggle('selected',state.score==='X');plus.classList.toggle('selected',!more.hidden);const valid=state.score==='X'||Number.isInteger(state.score)&&state.score>=1&&state.score<=33;const pts=valid?golfPoints(course,p,hole,state.score,state.gender):null;points.textContent=pts==null?'–':pts+' p';}
  set(state.score);dialog.append(card);
 }
 dialog.append(error,btn('Spara score',()=>{const scores=[];for(const x of drafts){if(x.score===x.original)continue;if(x.score!==null&&(!(x.score==='X'||Number.isInteger(x.score)&&x.score>=1&&x.score<=33)||!['m','w'].includes(x.gender))){fail('Ange slag och slopetabell för '+name(x.p)+'.');return}scores.push({playerId:x.p.uid,golfScore:x.score,golfGender:x.gender})}if(!scores.length){close();return}onSave(scores,close,fail)},'primary action-large'));
 function fail(message){error.textContent=message;error.hidden=false}
 dialog.addEventListener('close',()=>dialog.remove());document.body.append(dialog);dialog.showModal();return {close,fail};
}
