// Shared by the real training view and the offline shared-phone simulation.
// Client-side calculations are a preview only; the live score is recomputed by the server.
export function trainingPreview(rows,rules){
 const evaluated=rows.map((r,i)=>{
  const stroke=i+1,z=rules.zones.find(z=>z.id===r.zoneId),par=rules.par,base=z?.points||0;
  if(rules.fairwayScoring&&z?.type==='fairway'){
   const fairwayBase=(par>=4||rules.par3Fairway)&&stroke===1?base:0,hcpBonus=rules.hcpFairwayBonus&&Number.isInteger(rules.hcp)&&rules.hcp>=150&&rules.hcp<=560?Math.round(fairwayBase*rules.hcp/1000):0;
   return {...r,stroke,name:z.name,points:fairwayBase+hcpBonus,fairwayPoints:fairwayBase+hcpBonus,hcpBonus};
  }
  const green=rules.parScoring&&z?.type==='green',approach=green||rules.fairwayScoring&&z?.type==='foregreen',effective=approach?Math.max(1,stroke-(par-3)):stroke,bonus=green&&par>=4&&stroke<par-2?250:0;
  return {...r,stroke,name:z?.name||'Utanför zon',points:Math.round(base*rules.multipliers[Math.min(effective,6)]/100)+bonus,fairwayPoints:0,hcpBonus:0};
 });
 const fairway=Math.max(0,...evaluated.map(r=>r.fairwayPoints)),approach=Math.max(0,...evaluated.map(r=>r.points-r.fairwayPoints));return {rows:evaluated,total:fairway+approach};
}
export function showTrainingEditor({name,hole,rows,rules,onSave,onClose=()=>{}}){
 const el=(tag,text,cls)=>{const a=document.createElement(tag);if(text!=null)a.textContent=text;if(cls)a.className=cls;return a};
 const btn=(text,action,cls='outline')=>{const b=el('button',text,cls);b.type='button';b.onclick=action;return b};
 const dialog=el('dialog',null,'training-editor');dialog.setAttribute('aria-label','Redigera hål '+hole+' för '+name);
 const content=el('div',null,'training-editor-content');dialog.append(content);
 let draft=rows.map(r=>({...r})),pick=null;const original=new Map(rows.map(r=>[r.checkId,r]));
 const choices=[...rules.zones.filter(z=>z.active!==false),{id:null,name:'Utanför zon',points:0,color:'#82948a'}];
 const close=()=>{if(dialog.open)dialog.close();else dialog.remove()};
 dialog.addEventListener('close',()=>{dialog.remove();onClose()});
 function render(){
  const result=trainingPreview(draft,rules);content.replaceChildren();
  const head=el('div',null,'training-editor-head');head.append(el('div',null,'training-editor-name'));head.firstChild.append(el('small','Redigera hål '+hole+' · Par '+rules.par),el('h2',name));const cross=btn('×',close,'outline');cross.setAttribute('aria-label','Stäng redigeringen');head.append(cross);content.append(head);
  const score=el('div',null,'point-card');score.append(el('small','Hålpoäng'),el('div',result.total+' p','big-number'));content.append(score);
  const tree=el('div',null,'score-tree');
  const picker=(idx,insert)=>{
   const box=el('div',null,'score-insert-panel');box.append(el('strong',(insert?'Lägg till':'Ändra')+' slag '+(idx+1)));const grid=el('div',null,'score-zone-options');
   for(const z of choices){const row={checkId:insert?null:draft[idx].checkId,zoneId:z.id,manual:true};const preview=draft.slice();if(insert)preview.splice(idx,0,row);else preview[idx]=row;const p=trainingPreview(preview,rules).rows[idx];const b=btn(null,()=>{if(insert)draft.splice(idx,0,row);else draft[idx]=row;pick=null;render()},'zone-choice');b.append(el('strong',z.name),el('span',p.points+' p'));if(p.hcpBonus)b.append(el('small','+'+p.hcpBonus+' p HCP-bonus'));if(!insert&&z.id===draft[idx].zoneId)b.classList.add('selected');grid.append(b)}box.append(grid,btn('Avbryt',()=>{pick=null;render()}));return box;
  };
  function gap(idx){if(draft.length>=24)return;const g=el('div',null,'score-insert-gap'),b=btn('＋',()=>{pick=pick?.index===idx&&pick.insert?null:{index:idx,insert:true};render()},'score-insert-button');b.setAttribute('aria-label','Lägg till slag '+(idx+1));g.append(b);tree.append(g);if(pick?.insert&&pick.index===idx)tree.append(picker(idx,true));}
  gap(0);result.rows.forEach((row,i)=>{const item=el('div',null,'score-tree-item');const line=el('div',null,'score-tree-row'),left=el('div',null,'score-tree-label'),right=el('div',null,'score-tree-value');left.append(el('small','Slag '+row.stroke),el('strong',row.name));if(row.manual||row.checkId===null||original.get(row.checkId)?.zoneId!==row.zoneId)left.append(el('small','Manuellt','muted'));right.append(el('strong',row.points+' p'));if(row.hcpBonus)right.append(el('small','+'+row.hcpBonus+' p HCP-bonus','score-tree-best'));line.append(left,right);item.append(line);const actions=el('div',null,'training-row-actions');actions.append(btn('Ändra zon',()=>{pick=pick?.index===i&&!pick.insert?null:{index:i,insert:false};render()}),btn('Ta bort',()=>{draft.splice(i,1);pick=null;render()},'outline danger'));item.append(actions);if(pick&&!pick.insert&&pick.index===i)item.append(picker(i,false));tree.append(item);gap(i+1)});if(!draft.length)tree.append(el('p','Inga slag registrerade.','muted'));content.append(tree);
  const foot=el('div',null,'training-editor-foot');const save=btn('Spara '+result.total+' poäng',()=>onSave(draft.map(({checkId,zoneId})=>({checkId,zoneId})),close),'primary');foot.append(save,btn('Avbryt',close));content.append(foot);
 }
 render();document.body.append(dialog);dialog.showModal();return {close,dialog};
}

// A single tap declares the next ball position. The server independently
// computes the real score; these values are only a preview.
export function showPositionPicker({name,hole,stroke,rules,onPick}){
 const el=(tag,text,cls)=>{const a=document.createElement(tag);if(text!=null)a.textContent=text;if(cls)a.className=cls;return a};
 const dialog=el('dialog',null,'training-editor position-picker');
 dialog.setAttribute('aria-label','Registrera slag '+stroke+' för '+name);
 const head=el('div',null,'training-editor-head'),title=el('div',null,'training-editor-name');
 title.append(el('small','Slag '+stroke+' · Hål '+hole),el('h2',name));head.append(title);
 const cross=el('button','×','outline');cross.type='button';cross.setAttribute('aria-label','Avbryt');cross.onclick=()=>dialog.close();head.append(cross);
 const grid=el('div',null,'score-zone-options');
 const choices=[...rules.zones.filter(z=>z.active!==false),{id:null,name:'Utanför zon',points:0,color:'#82948a'}].sort((a,b)=>['fairway','foregreen','green',undefined].indexOf(a.type)-['fairway','foregreen','green',undefined].indexOf(b.type));
 for(const z of choices){
  const preview=trainingPreview([...Array.from({length:stroke-1},()=>({zoneId:null})),{zoneId:z.id}],rules).rows.at(-1);
  const b=el('button',null,'zone-choice');b.type='button';b.style.setProperty('--zone',z.color||'#82948a');
  b.append(el('strong',z.name),el('span',preview.points+' p'));
  if(preview.hcpBonus)b.append(el('small','+'+preview.hcpBonus+' p HCP-bonus'));
  if(z.type==='green')b.append(el('small','Avslutar hålet'));
  b.onclick=()=>{dialog.close();onPick(z.id)};grid.append(b);
 }
 dialog.append(head,el('p','Var ligger bollen?'),grid);
 dialog.addEventListener('close',()=>dialog.remove(),{once:true});document.body.append(dialog);dialog.showModal();return dialog;
}
