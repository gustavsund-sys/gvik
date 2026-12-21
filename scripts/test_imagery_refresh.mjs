import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import vm from 'node:vm';

const read = file=>readFileSync(new URL('../dist/'+file,import.meta.url),'utf8');
const app=read('app.js');
const loader=app.slice(app.indexOf('function applyVisualSettings()'),app.indexOf('function boundaryDraw()'))
  .replace(/await import\('\.\/pay-play\.js\?v=\d+'\);/,'')
  .replace(/await import\('\.\/pay-play-detail\.js\?v=\d+'\)/,'({createDetail:makeDetail})');
const detailSource=read('pay-play-detail.js').replace('export async function createDetail','async function createDetail');
const noop=()=>{};
const metadata={tileSize:512,levelZeroTilesX:2,levelZeroTilesY:1,maximumLevel:4,date:'2026-05-02',bounds:[15.194,59.2415,15.24,59.2545]};
class MockPath {moveTo(){}lineTo(){}closePath(){}}
class MockImage {width=128;height=192;async decode(){}}
const clone=o=>JSON.parse(JSON.stringify(o));

for(const id of ['pay-and-play','gustavsvik','mosjobanan']) {
  const layers=[],tools={prepend:noop},info={append:noop};
  const axes={1:[[15.20,59.247],[15.201,59.247],[15.202,59.247],[15.203,59.247]]};
  const state={areas:[{type:'fairway',hole:1,points:[[15.20,59.247],[15.202,59.247],[15.202,59.248],[15.20,59.248]]}],axes:clone(axes),defaultAxes:clone(axes),imagery:false,visualSettings:{brightness:1,contrast:1,saturation:1,gamma:1,atmosphere:0}};
  let callback,baseKey;
  const node=()=>({setAttribute:noop,after:noop,getContext:()=>({drawImage:noop,getImageData:()=>({data:new Uint8ClampedArray(128*192*4)})})});
  const env={
    query:new URLSearchParams('detail=2'),
    validHole:()=>true,
    smoothClosedPolygon:p=>p,
    setTimeout:f=>callback=f,clearTimeout:noop,
    C:{Rectangle:{fromDegrees:(...s)=>s},GeographicTilingScheme:class{},UrlTemplateImageryProvider:class{constructor(){this.errorEvent={addEventListener:noop}}},Credit:class{},Color:{fromCssColorString:s=>s}},
    viewer:{imageryLayers:{remove(old){layers.splice(layers.indexOf(old),1)},addImageryProvider(provider){const layer={provider,show:true};layers.push(layer);return layer}},scene:{globe:{},sun:{},moon:{},requestRender:noop}},
    window:{PayPlayTurf:{async create(){return {install:noop}},createMarked(){return {install:noop,update(areas){const key=JSON.stringify(areas.map(a=>[a.type,a.points]));if(key===baseKey)return false;baseKey=key;return true}}}}},
    state,courseMeta:{id,imagery:'orthophoto'},
    fetch:async()=>({ok:true,json:async()=>metadata}),document:{createElement:node,querySelector:()=>tools},
    Image:MockImage,Path2D:MockPath,
    $:()=>info,imageryOriginalPreview:false,defaultVisualSettings:state.visualSettings,
    drawAreasAndAxis:noop,status:noop,console
  };
  vm.createContext(env);
  await vm.runInContext(detailSource+'\nconst makeDetail=createDetail;\n'+loader+'\nloadOrthophoto()',env);
  if(id==='mosjobanan'){assert.equal(layers.length,1);continue;}
  assert.equal(layers.length,3);
  const original=layers[0],summer=layers[1];
  let detailed=layers[2];
  const refresh=()=>{vm.runInContext('refreshDetail()',env);callback();assert.equal(layers.length,3);assert.equal(layers[0],original);assert.equal(layers.filter(l=>l.show).length,1);assert.equal(layers[2].show,true)};
  // Every movable measurement point, including tee and green endpoints.
  for(const p of state.axes[1]){p[0]+=.00003; p[1]+=.00002;refresh();assert.equal(layers[2],detailed);assert.equal(layers[1],summer)}
  // A saved intermediate point does not change the mowing angle.
  state.defaultAxes[1][1][1]+=.00001;
  refresh();assert.equal(layers[2],detailed);
  // A saved direction for an unmarked hole is irrelevant.
  state.defaultAxes[2]=clone(state.axes[1]);
  refresh();assert.equal(layers[2],detailed);
  // Explicitly changing the standard endpoints does update the imagery.
  state.defaultAxes[1][3][1]+=.0001;
  refresh();assert.notEqual(layers[2],detailed);detailed=layers[2];
  // Actual polygon changes still refresh the affected imagery layers.
  state.areas[0].points[0][1]+=.00005;
  refresh();assert.notEqual(layers[2],detailed);
  if(id==='gustavsvik')assert.notEqual(layers[1],summer);
  console.log(id+' measurement drags preserve imagery; saved geometry still refreshes');
}
