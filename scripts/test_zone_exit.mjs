import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const read=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8');
const page=read('dist/zone-page.js'),html=read('dist/zonegolf.html'),server=read('functions/index.js'),apiSource=read('dist/zone-api.js');
assert.ok(html.indexOf('id="round-exit"')<html.indexOf('id="play"'),'exit available on all tabs');
assert.ok(html.includes('id="round-exit-button"'));
assert.match(page,/\['complete','expired','abandoned'\]\.includes\(group.state\)/);
assert.match(server,/if\(op==='withdraw'\)\{\s*const wasActive=.*exit=exitRound/);
assert.ok(server.indexOf("if(op==='withdraw')")<server.indexOf("d.hole===g.hole"));
assert.match(apiSource,/measureGps\(\{maxAccuracy,onProgress,signal,zones\}\)/);
const notices=[],calls=[],confirmations=[],requests=[];
const button={disabled:false},elements={'round-exit-button':button,notice:{prepend(){}}};
const initial={code:'ABC234',state:'active',mode:'training',hole:1,members:[{uid:'a',alias:'Anna',controller:'a'}]};
const api={user:()=>({uid:'a'}),reqid:()=>String(requests.push('id')),call:async(op,data)=>{calls.push({op,data});return {...initial,state:'abandoned'}},gps:({signal})=>new Promise((resolve,reject)=>signal.addEventListener('abort',()=>reject(Error('GPS avbruten')),{once:true})),renderGpsProgress(){}};
const env=vm.createContext({api,group:structuredClone(initial),busy:false,gpsAbort:null,queuedExit:null,pending:{op:'check',uid:'a',code:'ABC234',hole:1,target:'a',requestId:'old'},selectedPlayer:null,selectedMarker:null,profileName:'Anna',controlled:()=>[{uid:'a',alias:'Anna'}],marking:()=>[],selected:list=>list[0],playerName:p=>p?.alias||'',persistPending:p=>env.pending=p,notice:t=>notices.push(t),error:e=>e.message,syncEventSelection(){},drainPush(){},render(){},useGroup:g=>g,cachedVersion:()=>1,confirm:t=>{confirmations.push(t);return true},$:id=>elements[id],document:{querySelectorAll:()=>[button],createTextNode:t=>t},AbortController,Math,Date});
const run=page.slice(page.indexOf('async function run('),page.indexOf('function options('));
const exitCode=page.slice(page.indexOf('async function measureRoundGps('),page.indexOf('function requestReason('));
vm.runInContext(run+exitCode,env);
const settle=async()=>{for(let i=0;i<20;i++)await Promise.resolve()};
vm.runInContext('requestExit()',env);await settle();
assert.equal(calls.length,1);assert.equal(calls[0].op,'withdraw');assert.notEqual(calls[0].data.requestId,'old');assert.equal(env.group.state,'abandoned');
assert.equal(env.pending,null);assert.ok(confirmations[0].includes('Avsluta spelet för Anna'));
// The GPS acquisition can be cancelled by the sticky exit action; the server
// receives withdrawal, not the aborted GPS event.
env.group=structuredClone(initial);
vm.runInContext("void action('tee',{},true)",env);await settle();
assert.equal(env.busy,true);assert.ok(env.gpsAbort);assert.equal(button.disabled,false);
vm.runInContext('requestExit()',env);await settle();
assert.equal(calls.length,2);assert.equal(calls[1].op,'withdraw');assert.equal(env.group.state,'abandoned');assert.equal(env.gpsAbort,null);
assert.equal(env.queuedExit,null);assert.equal(env.busy,false);
// Lobby exits are confirmed, but do not consume a competition attempt.
env.group={...initial,state:'lobby'};vm.runInContext('requestExit()',env);await settle();
assert.equal(calls[2].op,'leave');assert.match(confirmations.at(-1),/Lämna spelgruppen/);
console.log('Exit in all tabs, pending GPS recovery, cancelling ongoing GPS, and lobby confirmation passed.');
