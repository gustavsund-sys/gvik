const $=id=>document.getElementById(id);
const res=await fetch('./zone-draft.json?v=3');if(!res.ok)throw Error('Zonförslag saknas');
const draft=await res.json(),map=$('map');let number=Math.min(9,Math.max(1,Number(new URLSearchParams(location.search).get('hole'))||1));
const el=(tag,txt,cls)=>{const a=document.createElement(tag);if(txt!=null)a.textContent=txt;if(cls)a.className=cls;return a};
const distance=(a,b)=>{const rad=Math.PI/180,df=(b.lat-a.lat)*rad,dl=(b.lon-a.lon)*rad;return Math.round(6371008.8*2*Math.asin(Math.sqrt(Math.sin(df/2)**2+Math.cos(a.lat*rad)*Math.cos(b.lat*rad)*Math.sin(dl/2)**2)))};
function post(){const h=draft.holes[number-1];map.contentWindow?.postMessage({type:'zone-map-set',hole:number,tee:h.tee,zones:h.zones},location.origin)}
window.addEventListener('message',e=>{if(e.origin===location.origin&&e.source===map.contentWindow&&e.data?.type==='zone-map-ready')post()});map.onload=post;
function choose(n){number=Math.min(9,Math.max(1,n));const h=draft.holes[number-1];$('hole-title').textContent='Hål '+number;$('hole-distance').textContent='≈ '+h.sourceDistance+' m · Senior-tee';for(const b of $('holes').children){const yes=Number(b.dataset.hole)===number;b.classList.toggle('selected',yes);b.setAttribute('aria-pressed',String(yes))}const legend=$('legend');legend.replaceChildren();
 const tee=el('div',null,'zone-row');const tc=el('span',null,'swatch');tc.style.background='#f8e394';tee.append(tc,el('div','Tee · 20 m radie'),el('b','0 p'));legend.append(tee);
 for(const z of h.zones){const row=el('div',null,'zone-row'),dot=el('span',null,'swatch');dot.style.background=z.color;const labels=el('div');labels.append(el('strong',z.name),el('small',z.shape==='polygon'?((z.areaM2||0)+' m² · ca '+distance(h.tee,z)+' m från tee'):(distance(h.tee,z)+' m från tee · radie '+z.radius+' m')));row.append(dot,labels,el('b',z.points+' p'));legend.append(row)}
 const notes=$('notes');notes.hidden=!h.reviewNotes.length;notes.replaceChildren(el('strong','Att granska'));const ul=el('ul');for(const t of h.reviewNotes)ul.append(el('li',t));notes.append(ul);
 $('prev').disabled=number===1;$('next').disabled=number===9;const u=new URL(location.href);u.searchParams.set('hole',number);history.replaceState(null,'',u);post()
}
for(let n=1;n<=9;n++){const b=el('button',String(n));b.type='button';b.dataset.hole=n;b.setAttribute('aria-label','Hål '+n);b.onclick=()=>choose(n);$('holes').append(b)}
$('prev').onclick=()=>choose(number-1);$('next').onclick=()=>choose(number+1);choose(number);
