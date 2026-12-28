// Device-local presentation only; the server remains authoritative for the
// current playable hole, completed scores, and the marker workflow.
export function holeTransition(serverHole,enteredHole,allMineLocked,lastHole=9){
 if(!Number.isInteger(serverHole)||serverHole<1||serverHole>lastHole)return null;
 if(enteredHole<serverHole)return {completed:serverHole-1,next:serverHole,waiting:false};
 if(serverHole<lastHole&&allMineLocked)return {completed:serverHole,next:serverHole+1,waiting:enteredHole>serverHole};
 return null;
}
export function shotButtonLabel(stroke,hole,name){
 return 'Registrera slag '+stroke+' (Hål '+hole+') · '+name;
}
// Quick switch without moving away from the shot controls.
export function playerSwitchRow(players,activeId,onSelect){
 const others=players.filter(p=>p.id!==activeId);
 if(!others.length)return null;
 const row=document.createElement('div');row.className='shot-player-switch';
 row.setAttribute('role','group');row.setAttribute('aria-label','Byt spelare');
 const label=document.createElement('span');label.textContent='Byt till:';row.append(label);
 for(const p of others){
  const b=document.createElement('button');b.type='button';b.className='shot-switch-button';
  b.textContent=p.name+(p.locked?' ✓':'');b.title=p.name;
  b.setAttribute('aria-label','Byt till '+p.name+(p.locked?' (hål klart)':''));
  b.onclick=()=>onSelect(p.id);row.append(b);
 }
 return row;
}
export function transitionPanel(gate,players,onNext,extra=null){
 const el=(tag,text,cls)=>{const a=document.createElement(tag);if(text!=null)a.textContent=text;if(cls)a.className=cls;return a};
 const panel=el('section',null,'hole-transition');
 panel.setAttribute('aria-label','Hål '+gate.completed+' klart');
 const heading=el('h2','✓ Hål '+gate.completed+' klart','hole-transition-done');
 panel.append(heading);
 if(players.length){
  const results=el('div',null,'hole-transition-results');
  for(const p of players){const line=el('div',null,'hole-transition-result');line.append(el('span',p.name),el('strong',p.score!=null?p.score+' p':p.pending?'Granskas':'Klart'));results.append(line)}
  panel.append(results);
 }
 if(extra)panel.append(extra);
 const next=el('div',null,'hole-transition-next');
 next.append(el('span','Nästa hål'),el('strong',String(gate.next)));
 panel.append(next);
 if(gate.waiting){
  panel.append(el('p','Du är redo för hål '+gate.next+'. Väntar på övriga spelare.','hole-transition-wait'));
 }else{
  const b=el('button','Gå vidare till hål '+gate.next+' →','primary action-large hole-next-button');
  b.type='button';b.onclick=()=>onNext(gate.next);panel.append(b);
 }
 return panel;
}
