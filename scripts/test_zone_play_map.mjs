import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';
const read=name=>fs.readFileSync(new URL('../dist/'+name,import.meta.url),'utf8');
const app=read('app.js'), html=read('index.html'), css=read('style.css');
assert.match(read('zone-page.js'),/&zone-map=1&zone-play=1/);
assert.match(read('zone-admin.js'),/&zone-map=1&zone-edit=1/);
assert.doesNotMatch(read('zone-admin.js'),/zone-play=1/);
const mode=app.slice(app.indexOf('const zonePlayMapMode='),app.indexOf('let zoneMapEntities'));
for(const [search,embedded,expected] of [
 ['?course=pay-and-play&zone-map=1&zone-play=1',true,true],
 ['?course=mosjobanan&zone-map=1&zone-play=1',true,true],
 ['?zone-map=1&zone-edit=1',true,false],
 ['?zone-map=1&zone-play=1&zone-edit=1',true,false],
 ['?zone-map=1&zone-play=1',false,false],
 ['?zone-map=1',true,false],['?course=gustavsvik',false,false]
]){
 let shown=false;
 const window={};window.parent=embedded?{}:window;
 const env={query:new URLSearchParams(search),courseMeta:{id:search.includes('mosjo')?'mosjobanan':'pay-and-play'},window,document:{body:{classList:{add(c){assert.equal(c,'zone-play-map');shown=true}}}},$:()=>({hidden:true})};
 assert.equal(vm.runInNewContext(mode+'\nzonePlayMapMode',env),expected);
 assert.equal(shown,expected);
}
assert.match(css,/body\.zone-play-map \.map-shell > :not\(#map\):not\(#zone-play-tools\):not\(#error\)\{display:none!important\}/);
assert.match(html,/id="zone-play-tools" hidden/);
assert.match(app,/if\(zonePlayMapMode\)\{viewer\.scene\.requestRender\(\);return;\}/);
assert.match(app,/if\(zonePlayMapMode\)return;\s*if\(zoneMapMode\)/);
for(const script of ['score-ui.js','tutorial.js'])vm.runInNewContext(read(script),{zonePlayMapMode:true});
const buttons=['hole','top','green'].map(mode=>({dataset:{zoneView:mode},setAttribute(k,v){this[k]=v}}));
const cameraCalls=[];
const state={view:'2',ready:true,defaultAxes:{2:[[15.2,59.2],[15.201,59.201]]},axes:{},holeViews:{2:{heading:.2}}};
let fitPoints, greenCalls=0;
const env={zonePlayData:{hole:2,tee:{lon:15.2,lat:59.2,radius:5},zones:[{active:true,lon:15.201,lat:59.201,parts:[{points:[{lon:15.202,lat:59.2}]}]},{active:false,lon:0,lat:0}]},state,validPoint:p=>p?.length===2&&p.every(Number.isFinite),terrainPosition:p=>p,C:{BoundingSphere:{fromPoints(p){fitPoints=p;return {radius:20}}},HeadingPitchRange:class {constructor(...p){this.values=p}},Math:{toRadians:n=>n*Math.PI/180},Matrix4:{IDENTITY:{}}},viewer:{camera:{viewBoundingSphere(s,o){cameraCalls.push([s,o])},lookAtTransform(){}},scene:{requestRender(){}}},document:{querySelectorAll:()=>buttons},applyGreenView(id){assert.equal(id,'2');greenCalls++;return true}};
vm.createContext(env);
vm.runInContext(app.slice(app.indexOf('function zonePlayView('),app.indexOf('if(zonePlayMapMode)for(const b of document.querySelectorAll')),env);
vm.runInContext("zonePlayView('hole');zonePlayView('top');zonePlayView('green')",env);
assert.equal(cameraCalls.length,2);
assert.equal(cameraCalls[0][0].radius,32);
assert.equal(cameraCalls[1][1].values[1],-Math.PI/2);
assert.ok(fitPoints.some(p=>p[0]===15.202));
assert.ok(!fitPoints.some(p=>p[0]===0));
assert.equal(greenCalls,1);assert.equal(buttons[2]['aria-pressed'],'true');
assert.equal(state.view,'2');
console.log('Dedicated map isolation, view framing, fixed hole, and ordinary score/tutorial suppression passed');

const pageCss=read('zonegolf.css');
assert.match(pageCss,/#map-holder\s*\{[^}]*width:100%;max-width:480px;[^}]*\}/);
assert.match(pageCss,/#map-holder \.map-frame\s*\{[^}]*width:100%;height:auto;aspect-ratio:9 \/ 16;[^}]*\}/);
assert.match(read('zonegolf.html'),/zonegolf\.css\?v=4/);
console.log('Responsive 9:16 game map, scoped styling and cache version passed');
