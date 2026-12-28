import {showTrainingEditor} from './zone-training-editor.js?v=1';
// Standalone, in-memory simulation of the current shared-phone training flow.
// Never uses the live API, device geolocation, account data or Firebase.
export const pars=[3,3,3,3,3,3,4,4,3];
const multipliers=[0,100,75,50,30,20,10];
export const zones=[{id:'fairway',label:'Fairway',color:'#65a857'},{id:'foregreen',label:'Foregreen',color:'#f29a4a'},{id:'green',label:'Green',color:'#ae8de4'},{id:'outside',label:'Utanför zon',color:'#82948a'}];
const fresh=()=>({started:false,locked:false,checks:[],score:null});
export function shotScore(par,hcp,zone,stroke){
 if(zone==='fairway'){
  const base=stroke===1?(par===3?100:200):0,hcpBonus=hcp>=150&&hcp<=560?Math.round(base*hcp/1000):0;
  return {points:base+hcpBonus,fairwayPoints:base+hcpBonus,hcpBonus,bonus:0};
 }
 const base=zone==='green'?500:zone==='foregreen'?450:0,effective=Math.max(1,stroke-(par-3)),bonus=zone==='green'&&par>=4&&stroke<par-2?250:0;
 return {points:Math.round(base*multipliers[Math.min(effective,6)]/100)+bonus,fairwayPoints:0,hcpBonus:0,bonus};
}
export function subtotal(checks){return Math.max(0,...checks.map(c=>c.fairwayPoints))+Math.max(0,...checks.map(c=>c.points-c.fairwayPoints))}
export function createDemo(names=['Johan','Anna'],hcps=[120,560],start=1){
 if(!Number.isInteger(start)||start<1||start>9||hcps.some(h=>!Number.isInteger(h)||h< -40||h>560)||names.some(n=>!n.trim()||n.trim().length>24))throw Error('Kontrollera spelarnas namn och HCP.');
 return {hole:start,start,complete:false,nextId:0,players:names.map((name,i)=>({id:i,name:name.trim(),hcp:hcps[i],guest:i===1,holes:pars.map(fresh)}))};
}
export const total=p=>p.holes.reduce((n,h)=>n+(h.score??0),0);
export const current=(g,id)=>g.players[id].holes[g.hole-1];
export function move(g,id,op,zone){
 if(g.complete||!g.players[id])throw Error('Spelet är avslutat.');
 const p=g.players[id],h=current(g,id),pending=h.checks.at(-1)?.zone==='green';
 if(h.locked)throw Error('Hålet är redan klart för '+p.name+'.');
 if(op==='tee'){if(h.started)throw Error('Hålet är redan startat.');h.started=true;return;}
 if(!h.started)throw Error('Checka in vid tee först.');
 if(op==='check'||op==='remeasure'){
  if(!zones.some(z=>z.id===zone))throw Error('Välj en zon.');
  if(op==='remeasure'&&!pending||op==='check'&&pending)throw Error('Bekräfta greenträffen eller mät samma position igen.');
  if(op==='remeasure')h.checks.pop();else if(h.checks.length>=24)throw Error('Max 24 slag per hål.');
  const stroke=h.checks.length+1;h.checks.push({checkId:'check-'+(++g.nextId),zone,stroke,manual:false,...shotScore(pars[g.hole-1],p.hcp,zone,stroke)});return;
 }
 if(op!=='finish'&&op!=='confirmGreen')throw Error('Okänd åtgärd.');
 if(pending&&op!=='confirmGreen'||!pending&&op==='confirmGreen')throw Error('Bekräfta rätt bollposition.');
 h.locked=true;h.score=subtotal(h.checks);
 if(g.players.every(p=>p.holes[g.hole-1].locked)){if(g.hole===9)g.complete=true;else g.hole++;}
}

export function editDemoHole(g,id,number,rows){
 const p=g.players[id],h=p?.holes[number-1];if(!h?.started||number>g.hole||!Array.isArray(rows)||rows.length>24)throw Error('Hålet kan inte redigeras.');
 const old=new Map(h.checks.map(c=>[c.checkId,c])),seen=new Set();
 h.checks=rows.map((r,i)=>{if(!r||!zones.some(z=>z.id===(r.zoneId??'outside'))||r.checkId!==null&&(!old.has(r.checkId)||seen.has(r.checkId)))throw Error('Ogiltigt slag.');if(r.checkId!==null)seen.add(r.checkId);const previous=old.get(r.checkId),zone=r.zoneId??'outside',stroke=i+1;return {checkId:previous?.checkId??'manual-'+(++g.nextId),zone,stroke,manual:!previous||previous.manual||previous.zone!==zone,...shotScore(pars[number-1],p.hcp,zone,stroke)};});
 if(h.locked)h.score=subtotal(h.checks);
}
export function undoDemo(g,id){const h=current(g,id);if(g.complete||h.locked||!h.checks.length)throw Error('Inget slag att ångra.');editDemoHole(g,id,g.hole,h.checks.slice(0,-1).map(c=>({checkId:c.checkId,zoneId:c.zone==='outside'?null:c.zone})));}

function mount(){
 const $=id=>document.getElementById(id),el=(tag,text,cls)=>{const a=document.createElement(tag);if(text!=null)a.textContent=text;if(cls)a.className=cls;return a};
 const btn=(text,action,cls='primary')=>{const b=el('button',text,cls);b.type='button';b.onclick=action;return b};
 const fmt=h=>(h/10).toLocaleString('sv-SE',{maximumFractionDigits:1});
 let game=createDemo(),selected=0,gpsPending=null,mapOpen=false,draft=null,openCard=false,message='',timer=0,editor=null;
 const playerName=p=>p.name+(game.players.some(q=>q.id!==p.id&&q.name.toLocaleLowerCase('sv-SE')===p.name.toLocaleLowerCase('sv-SE'))?' · Spelare '+(p.id+1):'');
 const restart=()=>{clearTimeout(timer);timer=0;editor?.close();editor=null;if($('gps-dialog').open)$('gps-dialog').close();gpsPending=null;selected=0;message='';openCard=false;
  game=createDemo([$('name-a').value,$('name-b').value],[Math.round(Number($('hcp-a').value)*10),Math.round(Number($('hcp-b').value)*10)],Number($('start-hole').value));render();};
 $('setup').onsubmit=e=>{e.preventDefault();try{restart();$('settings').open=false}catch(e){alert(e.message)}};
 $('reset').onclick=()=>{if($('setup').reportValidity())restart()};
 const apply=(id,op,zone)=>{try{const old=game.hole;move(game,id,op,zone);message=game.hole!==old?'Båda klara! Hål '+game.hole+' väntar.':op==='tee'?'✓ '+playerName(game.players[id])+' incheckad vid tee':op==='check'||op==='remeasure'?'✓ GPS sparad för '+playerName(game.players[id]):'✓ Hålet sparat för '+playerName(game.players[id]);}catch(e){message=e.message;}render()};
 const openGPS=op=>{
  const p=game.players[selected],h=current(game,selected),stroke=h.checks.length+(op==='remeasure'?0:1);gpsPending={player:selected,hole:game.hole,op};
  $('gps-title').textContent=playerName(p)+' · slag '+stroke;
  $('gps-desc').textContent='Simulerad GPS: välj var bollen ligger.';
  $('gps-options').replaceChildren();
  for(const z of zones){const s=shotScore(pars[game.hole-1],p.hcp,z.id,stroke);const b=btn(null,()=>{const request=gpsPending;if(!request||request.hole!==game.hole)return;$('gps-dialog').close();gpsPending=null;message='GPS mäts för '+playerName(game.players[request.player])+'…';timer=setTimeout(()=>{timer=0;apply(request.player,request.op,z.id)},450);render()},'zone-choice');b.style.setProperty('--zone',z.color);b.append(el('strong',z.label),el('span',s.points+' p'));if(s.hcpBonus)b.append(el('small','+'+s.hcpBonus+' p HCP-bonus'));$('gps-options').append(b)}
  $('gps-dialog').showModal();
 };
 $('gps-cancel').onclick=()=>$('gps-dialog').close();$('gps-dialog').addEventListener('close',()=>gpsPending=null);
 const locked=p=>current(game,p.id).locked;
 function editHole(p,number){
  if(timer)return;openCard=true;const h=p.holes[number-1],rules={par:pars[number-1],hcp:p.hcp,multipliers,parScoring:true,fairwayScoring:true,par3Fairway:true,hcpFairwayBonus:true,zones:zones.filter(z=>z.id!=='outside').map(z=>({...z,name:z.label,type:z.id,points:z.id==='fairway'?(pars[number-1]===3?100:200):z.id==='foregreen'?450:500,active:true}))};
  editor?.close();editor=showTrainingEditor({name:playerName(p),hole:number,rules,rows:h.checks.map(c=>({checkId:c.checkId,zoneId:c.zone==='outside'?null:c.zone,manual:c.manual})),onSave:(rows,close)=>{editDemoHole(game,p.id,number,rows);message='✓ Hål '+number+' ändrat för '+playerName(p);close();render()},onClose:()=>editor=null});
 }
 function scorecard(){const d=el('details',null,'round-scorecard');d.open=openCard||game.complete;d.ontoggle=()=>{openCard=d.open};d.append(el('summary','Scorekort · båda spelarna'));
  const line=(values,cls='')=>{const row=el('div',null,'scorecard-line three '+cls);row.append(el('span',values[0]),el('strong',values[1]),el('strong',values[2]));return row};
  d.append(line(['Hål',...game.players.map(playerName)]));for(let i=0;i<9;i++){const row=el('div',null,'scorecard-line three');row.append(el('span',String(i+1)));for(const p of game.players){const h=p.holes[i],label=h.score!==null?h.score+' p':h.started?'Pågår':'–';if(h.started){const b=btn(label,()=>editHole(p,i+1),'outline sim-edit-score');b.setAttribute('aria-label','Redigera hål '+(i+1)+' för '+playerName(p));b.disabled=!!timer;row.append(b)}else row.append(el('strong',label));}d.append(row)}d.append(line(['Totalt',...game.players.map(p=>total(p)+' p')],'total'));return d;
 }
 function render(){
  const root=$('game'),p=game.players[selected],h=current(game,selected);root.replaceChildren();
  const head=el('div',null,'round-head');head.append(el('h2',game.complete?'Rundan avslutad':'Hål '+game.hole+' av 9 · Par '+pars[game.hole-1]),el('span',total(p)+' p','tag'));root.append(head);
  const progress=el('div',null,'progress');for(let i=0;i<9;i++)progress.append(el('span',null,p.holes[i].locked?'done':i===game.hole-1?'current':''));root.append(progress);
  const picker=el('div',null,'player-picker');picker.append(el('small','Du registrerar för'));const options=el('div',null,'player-options');for(const q of game.players){const b=btn(playerName(q)+(q.guest?' · Gäst':'')+(locked(q)?' ✓':''),()=>{if(timer)return;selected=q.id;message='';render()},q.id===selected?'selected':'outline');b.setAttribute('aria-pressed',String(q.id===selected));b.disabled=!!timer;options.append(b)}picker.append(options,el('strong',playerName(p),'current-player'),el('small','Seniortee · HCP '+fmt(p.hcp)+(p.guest?' · Gäst':'') ));root.append(picker);
  if(game.complete){const c=el('div',null,'sim-complete');c.append(el('h3','Bra spelat!'),el('p','Träningsresultat · ingen officiell placering'));root.append(c,scorecard(),btn('Spela igen',restart));$('map').hidden=true;return;}
  const latest=h.checks.at(-1),pc=el('div',null,'point-card');pc.append(el('small',h.locked?'Registrering låst':latest?zones.find(z=>z.id===latest.zone).label:'Sikta på målzonerna'),el('div',String(h.score??subtotal(h.checks)),'big-number'),el('small',h.locked?'Hålpoäng':'Träningspoäng'));const bonus=h.checks.find(c=>c.hcpBonus)?.hcpBonus;if(bonus)pc.append(el('small','+'+bonus+' p HCP-bonus','score-tree-best'));root.append(pc);
  if(timer){const bar=el('progress',null,'gps-progress');bar.removeAttribute('value');root.append(el('p',message,'gps-message'),bar)}
  else if(!h.started){root.append(btn('Checka in vid tee',()=>apply(selected,'tee'),'primary action-large'));}
  else if(h.locked){root.append(el('div','Hål klart · väntar på bollen','waiting'));const next=game.players.find(q=>!locked(q));if(next)root.append(btn('Byt till '+playerName(next),()=>{selected=next.id;message='';render()},'secondary summary-btn'));}
  else if(latest?.zone==='green'){root.append(el('h3','Greenträff!'),el('p','Är bollen på green?'),btn('Ja, på green',()=>apply(selected,'confirmGreen'),'primary action-large'),btn('Mät igen',()=>openGPS('remeasure'),'outline summary-btn'));}
  else{root.append(el('p','Slag '+(h.checks.length+1)));if(latest)root.append(el('p',(latest.manual?'Manuellt · ':'✓ GPS sparad · ')+latest.points+' p','tag'));root.append(btn('📍 Registrera bollposition',()=>openGPS('check'),'primary action-large'),btn('Avsluta hålet',()=>{if(confirm('Avsluta GPS-delen för '+playerName(p)+'?'))apply(selected,'finish')},'outline summary-btn'));}
  if(!timer&&!h.locked&&h.checks.length)root.append(btn('↶ Ångra senaste registreringen',()=>{if(confirm('Ångra slag '+h.checks.length+' för '+playerName(p)+'?')){undoDemo(game,p.id);message='✓ Senaste registreringen borttagen för '+playerName(p);render()}},'outline training-undo'));
  if(message&&!timer)root.append(el('p',message,'gps-message'));
  const mapBtn=btn(mapOpen?'Dölj kartan':'Visa målzoner på kartan',()=>{mapOpen=!mapOpen;render()},'outline summary-btn');root.append(mapBtn,scorecard());
  $('map').hidden=!mapOpen;if(mapOpen)void drawMap();
 }
 async function drawMap(){
  const canvas=$('map-canvas'),ctx=canvas.getContext('2d');
  try{if(!draft){const res=await fetch('zone-draft.json?v=5');if(!res.ok)throw Error('Kartan kunde inte hämtas');draft=await res.json()}
  if(!mapOpen||game.complete)return;
  const hole=draft.holes.find(h=>h.number===game.hole),green=hole.zones.find(z=>z.type==='green'),tee=hole.tee;
  const dx=(green.lon-tee.lon)*Math.cos(tee.lat*Math.PI/180),dy=green.lat-tee.lat,angle=Math.atan2(dy,dx);
  const project=p=>{const x=(p.lon-tee.lon)*111195*Math.cos(tee.lat*Math.PI/180),y=(p.lat-tee.lat)*111195;return [x*Math.sin(angle)-y*Math.cos(angle),-(x*Math.cos(angle)+y*Math.sin(angle))]};
  const points=[tee,...hole.zones.flatMap(z=>z.parts.flatMap(p=>p.points))].map(project),xs=points.map(p=>p[0]),ys=points.map(p=>p[1]),minX=Math.min(...xs),maxX=Math.max(...xs),minY=Math.min(...ys),maxY=Math.max(...ys),w=canvas.width,ht=canvas.height,scale=Math.min((w-85)/(maxX-minX||1),(ht-75)/(maxY-minY||1));
  const at=p=>{const [x,y]=project(p);return [w/2+(x-(minX+maxX)/2)*scale,ht/2+(y-(minY+maxY)/2)*scale]};
  ctx.fillStyle='#284d39';ctx.fillRect(0,0,w,ht);
  const ring=pts=>{pts.forEach((p,i)=>{const [x,y]=at(p);i?ctx.lineTo(x,y):ctx.moveTo(x,y)});ctx.closePath()};
  for(const z of hole.zones){ctx.beginPath();for(const part of z.parts){ring(part.points);for(const q of part.holes||[])ring(q.points)}ctx.fillStyle=z.color+'cf';ctx.fill('evenodd');ctx.strokeStyle='#ffffffad';ctx.lineWidth=1.5;ctx.stroke();}
  const label=(point,text)=>{const [x,y]=at(point);ctx.font='bold 13px system-ui';const width=ctx.measureText(text).width+14;const lx=Math.max(4,Math.min(w-width-4,x-width/2));const ly=Math.max(4,Math.min(ht-24,y-12));ctx.fillStyle='#103d31e8';ctx.fillRect(lx,ly,width,24);ctx.fillStyle='white';ctx.textAlign='center';ctx.fillText(text,lx+width/2,ly+16)};
  const [tx,ty]=at(tee);ctx.fillStyle='#e8ca76';ctx.beginPath();ctx.arc(tx,ty,5,0,Math.PI*2);ctx.fill();label(tee,'TEE');for(const z of hole.zones)label(z,z.name+' · '+z.points+' p');
  const last=current(game,selected).checks.at(-1),z=hole.zones.find(z=>z.type===last?.zone);if(z){const [x,y]=at(z);ctx.fillStyle='white';ctx.strokeStyle='#122e20';ctx.lineWidth=2;ctx.beginPath();ctx.arc(x,y+15,6,0,Math.PI*2);ctx.fill();ctx.stroke()}
  }catch{ctx.fillStyle='#284d39';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.fillStyle='white';ctx.font='14px system-ui';ctx.fillText('Kartan kunde inte hämtas.',20,40)}
 }
 render();
}
if(typeof document!=='undefined')mount();
