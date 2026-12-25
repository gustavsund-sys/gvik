/* One public, non-authenticated request; no listeners and no polling. */
(async()=>{
 const root=document.getElementById('home-zone-events'),status=document.getElementById('home-zone-status');
 if(!root||!status||new URLSearchParams(location.search).has('test'))return;
 const create=(tag,text,cls)=>{const a=document.createElement(tag);if(text)a.textContent=text;if(cls)a.className=cls;return a};
 const fallback=text=>{status.textContent=text;root.replaceChildren();const a=create('a','Visa ZoneGolf ›','home-event-more');a.href='zonegolf.html';root.append(a)};
 status.textContent='Hämtar tävlingar…';
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),10000);
 try{
  const response=await fetch('https://europe-west1-gvik-3d311.cloudfunctions.net/zoneGolf',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({data:{op:'public'}}),credentials:'omit',cache:'no-store',signal:controller.signal});
  if(!response.ok)throw Error('response');
  const {result}=await response.json();
  if(!result||!Array.isArray(result.competitions))throw Error('result');
  const events=result.enabled?result.competitions.filter(e=>typeof e.id==='string'&&typeof e.name==='string'&&['competition','championship'].includes(e.mode)):[];
  if(!events.length){fallback('Inga aktiva tävlingar just nu');return}
  status.textContent=events.length===1?'1 pågående tävling':events.length+' pågående tävlingar';
  root.replaceChildren();
  for(const event of events){
   const a=create('a',null,'home-event-link'),label=create('span',null,'home-event-label');
   a.href='zonegolf.html?event='+encodeURIComponent(event.id);
   const venue=result.courses?.find(c=>c.id===(event.course||result.course));
   label.append(create('strong',event.name),create('small',venue?venue.name+' · '+venue.club:'Bana ej angiven'),create('small','ZoneGolf · '+(event.mode==='championship'?'Mästerskap · ': '')+(event.className||'Öppen')));
   a.append(label,create('span','›','home-event-arrow'));root.append(a);
  }
 }catch{fallback('Kunde inte hämta tävlingar just nu')}finally{clearTimeout(timer)}
})();
