import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const html=fs.readFileSync(new URL('../dist/valj-bana.html',import.meta.url),'utf8');
const read=p=>fs.readFileSync(new URL('../dist/'+p,import.meta.url),'utf8');
assert.equal((html.match(/aria-label="Visa ZoneGolf"/g)||[]).length,1);
assert.ok(!html.includes('PAY &amp; PLAY · NY SPELFORM'));
assert.ok(html.includes('class="zone-slide slide"'));
assert.ok(!read('test/valj-bana.html').includes('home-zone-events.js'));
assert.ok(!read('test/valj-bana.html').includes('class="zone-slide slide"'));
assert.ok(read('zone-page.js').includes("params.get('event')"));
class N{
 constructor(){this.children=[];this.textContent='';this.attrs={};this.hidden=false;this.classList={toggle(){}};this.style={}}
 append(...args){this.children.push(...args)}replaceChildren(...args){this.children=args}
 setAttribute(k,v){this.attrs[k]=v}addEventListener(){}contains(){return false}
}
const status=new N(),root=new N();
const context={document:{getElementById:id=>id==='home-zone-status'?status:root,createElement:()=>new N()},URLSearchParams,location:{search:''},AbortController,setTimeout,clearTimeout,fetch:async(url,settings)=>{
 assert.match(url,/zoneGolf$/);assert.equal(JSON.parse(settings.body).data.op,'public');assert.equal(settings.credentials,'omit');
 return {ok:true,json:async()=>({result:{enabled:true,courses:[{id:'abc',name:'Bana Test',club:'Klubb Test'}],competitions:[{course:'abc',id:'one',name:'Årsbästa',mode:'competition',className:'Öppen'},{id:'two',name:'Klubbmästerskap',mode:'championship',className:'Öppen'}]}})}
}};
await vm.runInNewContext(read('home-zone-events.js'),context);
assert.equal(status.textContent,'2 pågående tävlingar');assert.equal(root.children.length,2);
assert.equal(root.children[0].href,'zonegolf.html?event=one');assert.equal(root.children[0].children[0].children[0].textContent,'Årsbästa');
assert.match(root.children[1].children[0].children[2].textContent,/Mästerskap/);
assert.equal(root.children[0].children[0].children[1].textContent,'Bana Test · Klubb Test');
context.fetch=async()=>({ok:true,json:async()=>({result:{enabled:false,competitions:[]}})});
await vm.runInNewContext(read('home-zone-events.js'),context);assert.match(status.textContent,/Inga aktiva/);
context.fetch=async()=>{throw Error('offline')};await vm.runInNewContext(read('home-zone-events.js'),context);assert.match(status.textContent,/Kunde inte/);
const js=html.split('<script>').find(x=>x.startsWith('\n  (()=>{\n    const root=document.querySelector(\'.showcase\')')).split('</script>')[0];
const elements={};for(const id of ['.landscape','.demo','.zone-slide','.demo h2','.hint','.play','#zone-ball','#zone-landing','#zone-score','#zone-shot-text','#woods','#ground','#pin','#measure','#route','#origin','#drag-point','#measure text'])elements[id]=new N();
const dots=Array.from({length:4},()=>new N());const carousel=new N(),courses=new N();
carousel.nextElementSibling=courses;carousel.querySelector=s=>elements[s];carousel.querySelectorAll=()=>dots;
const reduced={matches:true};const env={document:{querySelector:()=>carousel,createElementNS:()=>new N(),hidden:false,addEventListener(){},activeElement:null},gear:null,matchMedia:()=>reduced,requestAnimationFrame:()=>1,cancelAnimationFrame(){},IntersectionObserver:class{observe(){}}};
vm.runInNewContext(js,env);dots[3].onclick();
assert.equal(elements['.zone-slide'].hidden,false);assert.equal(elements['.demo'].hidden,true);assert.equal(courses.inert,true);assert.equal(elements['#zone-score'].textContent,'375 p');
dots[0].onclick();assert.equal(elements['.zone-slide'].hidden,true);assert.equal(courses.inert,false);
console.log('Public competition list, direct event links, error states, ZoneGolf slide and isolated lab passed');
