import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';
const source=fs.readFileSync(new URL('../dist/zone-page.js',import.meta.url),'utf8');
class Node{
 constructor(tag,text=''){this.tag=tag;this.textContent=text;this.children=[];this.dataset={};this.hidden=false;this.value='';this.classList={toggle(){}}}
 append(...nodes){this.children.push(...nodes)}
 replaceChildren(...nodes){this.children=nodes;if(this.tag==='select')this.value=nodes[0]?.value||''}
 setAttribute(k,v){this[k]=v}
 showModal(){this.open=true}
 scrollIntoView(){this.scrolled=true}
 focus(){this.focused=true}
}
const ids={};for(const id of ['mode','event','create','create-tee','join-tee','chosen-event','event-row','active-events','competition-count','championship-count','competition-events','championship-events','lobby','alias','join','availability','venue-list','venue-picker','venue-current','venue-name','venue-club','venue-change','board-course','board-event','rankings','zone-sign-in','zone-sign-in-account','zone-sign-in-status'])ids[id]=new Node(['mode','event','create-tee','join-tee'].includes(id)?'select':'div');
const $=id=>ids[id];
const options=(sel,values)=>sel.replaceChildren(...values.map(([value,text])=>({value,text})));
const h=(tag,text,cls)=>Object.assign(new Node(tag,text),{className:cls});
const info={enabled:true,courses:[{id:'a',name:'Bana A',club:'Klubb A',tees:['senior','knatte']},{id:'b',name:'Bana B',club:'Klubb B'}],competitions:[{id:'other',name:'Annan tävling',mode:'competition',course:'b'},{id:'one',course:'a',name:'Årsbästa',mode:'competition',className:'Öppen',allowPair:false},{id:'two',course:'a',name:'Klubbmästerskap',mode:'championship',className:'Öppen',allowPair:false,allowedTees:['knatte']}]};
const api={user:()=>({emailVerified:true})};
const document={querySelectorAll:()=>[...ids['competition-events'].children,...ids['championship-events'].children].filter(x=>x.dataset?.eventChoice)};
const ctx=vm.createContext({$,options,h,info,api,document,group:null,location:{href:'https://example.com/zonegolf.html'},URL,render:()=>vm.runInContext('showVenue()',ctx),button:(text,fn)=>Object.assign(new Node('button',text),{onclick:fn}),profileName:'Gustav'});
vm.runInContext(source.slice(source.indexOf('let selectedCourse='),source.indexOf('const storedPending')),ctx);
vm.runInContext('initCourses()',ctx);
assert.equal(ids['venue-picker'].hidden,false);assert.equal(ids.create.disabled,true);assert.equal(ids['active-events'].hidden,true);
ids['venue-list'].children[1].onclick();assert.equal(ids['venue-name'].textContent,'Bana B');assert.equal(ids.event.value,'other');
ids['venue-change'].onclick();assert.equal(ids.create.disabled,true);
ctx.location.href+='?event=one';vm.runInContext('initCourses()',ctx);
assert.equal(ids['venue-club'].textContent,'Klubb A');assert.equal(ids.event.value,'one');
ids.mode.value='competition';
vm.runInContext('switchMode();renderEvents()',ctx);
assert.equal(ids['active-events'].hidden,false);
assert.equal(ids['competition-count'].textContent,'1 pågående');
assert.equal(ids['competition-events'].children[0].children[0].children[0].textContent,'Årsbästa');
assert.equal(ids['championship-count'].textContent,'1 pågående');
ids['championship-events'].children[0].onclick();
assert.equal(ids.mode.value,'championship');assert.equal(ids.event.value,'two');assert.equal(ids.create.disabled,false);assert.equal(ids['create-tee'].value,'knatte');assert.deepEqual(ids['join-tee'].children.map(o=>o.value),['senior','knatte']);
assert.equal(ids['championship-events'].children[0]['aria-pressed'],'true');assert.equal(ids.create.focused,true);
ctx.profileName=null;vm.runInContext('renderEvents()',ctx);assert.equal(ids.create.disabled,true);assert.equal(ids.join.disabled,true);ids['competition-events'].children[0].onclick();assert.equal(ids.availability.scrolled,true);
// Logging in from a particular event must preserve that event, even when a
// different competition was previously selected.
api.user=()=>null;vm.runInContext('renderEvents()',ctx);
ids['competition-events'].children[0].onclick();
assert.equal(ids['zone-sign-in'].open,true);
assert.equal(ids.event.value,'one');
assert.equal(ctx.location.href,'https://example.com/zonegolf.html?event=one');
let destination=new URL(ids['zone-sign-in-account'].href),returnTo=new URL(destination.searchParams.get('returnTo'),destination);
assert.equal(destination.pathname,'/konto.html');
assert.equal(returnTo.pathname,'/zonegolf.html');
assert.equal(returnTo.searchParams.get('event'),'one');
assert.equal(returnTo.searchParams.get('course'),'a');
ctx.location.href='https://example.com/gvik/zonegolf.html?course=a&join=X7Y3Z9';
destination=new URL(vm.runInContext('accountReturnLink()',ctx));
returnTo=new URL(destination.searchParams.get('returnTo'),destination);
assert.equal(returnTo.searchParams.get('join'),'X7Y3Z9');
assert.equal(returnTo.pathname,'/gvik/zonegolf.html');
ctx.group={code:'ABCDEF'};vm.runInContext('renderEvents()',ctx);assert.equal(ids['active-events'].hidden,true);
console.log('Active event categories, direct selection and group visibility verified');
