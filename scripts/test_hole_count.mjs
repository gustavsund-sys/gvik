import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const read = file => readFileSync(new URL('../dist/'+file,import.meta.url),'utf8');
const app = read('app.js'), courses = read('courses.js'), tutorial = read('tutorial.js');
const slice = (from,to)=>app.slice(app.indexOf(from),app.indexOf(to,app.indexOf(from)));

for(const [course,count] of [['pay-and-play',9],['gustavsvik',18],['mosjobanan',18]]) {
  const elements=new Map(), buttons=[], drawn=[], noop=()=>{};
  const node=()=>({dataset:{},classList:{toggle:noop,contains:()=>true},setAttribute:noop,appendChild(button){buttons.push(button)},append:noop,querySelector(selector){return get(selector)},showModal(){this.open=true}});
  const get=id=>{if(!elements.has(id))elements.set(id,node());return elements.get(id)};
  const document={getElementById:get,createElement:node,querySelector:get,querySelectorAll:()=>buttons,body:node()};
  let registered;
  const env={document,window:{},navigator:{modelContext:{registerTool:tool=>registered=tool}},URL,URLSearchParams,location:{search:'?course='+course,href:'https://example.test/'},localStorage:{getItem:()=>null},sessionStorage:{getItem:()=>null},requestAnimationFrame:noop,viewer:{scene:{requestRender:noop},entities:{add:e=>{drawn.push(e);return e}}},C:{Color:{fromCssColorString:()=>({withAlpha:()=>null})},Cartesian3:{fromDegreesArray:noop,fromDegrees:noop},Cartesian2:class{},DistanceDisplayCondition:class{},ShadowMode:{},ClassificationType:{}},trackedTerrainPosition:noop,overviewRoutingVisible:true,overviewRoutingSignature:'',overviewRoutingEntities:[],gpsAxis:null,selectedAreaId:null,draftEntities:[],routeEntities:[],distanceEntities:[]};
  for(const name of ['setHoleMenu','markPlayerView','stop','clearEntities','redrawGuides','updateBoundaryUi','updateFlight','reset','drawAreasAndAxis','updateGuideUi','status','applyHoleView'])env[name]=noop;
  vm.createContext(env);
  vm.runInContext(courses,env);
  vm.runInContext(app.slice(0,app.indexOf('let C, viewer')),env);
  vm.runInContext(slice('function selectView(id){','function applyFlight(t)'),env);
  vm.runInContext(slice('for(let i=1;i<=holeCount;i++){',"$('settings-toggle').onclick"),env);
  vm.runInContext(app.split('\n').find(line=>line.startsWith('if(navigator.modelContext?.registerTool)')),env);
  assert.deepEqual(buttons.map(b=>b.dataset.view),Array.from({length:count},(_,i)=>String(i+1)));
  assert.equal(registered.inputSchema.properties.view.enum.length,count+1);
  buttons[count-1].onclick();
  assert.equal(get('map-title').textContent,'Hål '+count);
  assert.equal(get('next-hole').disabled,true);
  get('next-hole').onclick();
  assert.equal(get('map-title').textContent,'Hål '+count);
  assert.throws(()=>vm.runInContext('selectView('+JSON.stringify(String(count+1))+')',env),/Ogiltig vy/);
  get('previous-hole').onclick();
  assert.equal(get('map-title').textContent,'Hål '+(count-1));
  buttons[0].onclick();
  assert.equal(get('previous-hole').disabled,true);
  // Even a stale configuration containing 18 axes cannot draw extra holes.
  vm.runInContext('state.view="overview";for(let i=1;i<=18;i++)state.axes[i]=[[15,59],[15.01,59.01]];',env);
  vm.runInContext(app.split('\n').find(line=>line.startsWith('function drawOverviewRouting()'))+'\ndrawOverviewRouting()',env);
  assert.deepEqual(drawn.filter(e=>e.label).map(e=>e.label.text),Array.from({length:count},(_,i)=>String(i+1)));
  vm.runInContext(tutorial,env);
  get('.tutorial-next').onclick();
  assert.equal(get('.tutorial-symbol').textContent,'1–'+count);
  assert.match(get('.tutorial-description').textContent,new RegExp('1–'+count));
  console.log(course+': '+count+' holes, navigation, overview, tool and tutorial passed');
}
