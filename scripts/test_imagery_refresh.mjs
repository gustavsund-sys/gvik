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
const mosjoGrid={...metadata,levelZeroTilesX:1,levelZeroTilesY:2,bounds:[15.131139163328385,59.15657459185935,15.175081433505058,59.20152792577875]};
class MockPath {moveTo(){}lineTo(){}closePath(){}}
class MockImage {width=128;height=192;async decode(){}}
const clone=o=>JSON.parse(JSON.stringify(o));

for(const [id,grid] of [['pay-and-play',metadata],['gustavsvik',metadata],['mosjobanan',metadata],['mosjobanan',mosjoGrid]]) {
  const layers=[],tools={prepend:noop},info={append:noop};
  const axes={1:[[15.20,59.247],[15.201,59.247],[15.202,59.247],[15.203,59.247]]};
  const state={areas:[{type:'fairway',hole:1,points:[[15.20,59.247],[15.202,59.247],[15.202,59.248],[15.20,59.248]]}],axes:clone(axes),defaultAxes:clone(axes),imagery:false,visualSettings:{brightness:1,contrast:1,saturation:1,gamma:1,atmosphere:0}};
  if(grid===mosjoGrid){
    // Exercise the portrait grid and a hole without a saved direction.
    const [lon,,,lat]=grid.bounds;
    const square=(x,y)=>[[x,y],[x+10,y],[x+10,y+10],[x,y+10]].map(([u,v])=>
      [lon+u*(grid.bounds[2]-lon)/8192,lat-v*(lat-grid.bounds[1])/16384]);
    state.areas[0].points=square(3200,5500);
    state.areas.push({type:'tee',hole:3,points:square(2400,7300)},{type:'green',hole:3,points:square(2700,7400)});
    state.boundary=square(2500,7500);
  }
  let callback;
  const node=()=>({setAttribute:noop,after:noop,getContext:()=>({drawImage:noop,getImageData:()=>({data:new Uint8ClampedArray(128*192*4)})})});
  const env={
    query:new URLSearchParams('detail=2'),
    validHole:()=>true,
    smoothClosedPolygon:p=>p,
    setTimeout:f=>callback=f,clearTimeout:noop,
    C:{Rectangle:{fromDegrees:(...s)=>s},GeographicTilingScheme:class{},UrlTemplateImageryProvider:class{requestImage(){return "original"}constructor(){this.errorEvent={addEventListener:noop}}},Credit:class{},Color:{fromCssColorString:s=>s}},
    viewer:{imageryLayers:{remove(old){layers.splice(layers.indexOf(old),1)},addImageryProvider(provider){const layer={provider,show:true};layers.push(layer);return layer}},scene:{globe:{},sun:{},moon:{},requestRender:noop}},
    window:{},
    state,courseMeta:{id,imagery:'orthophoto'},
    fetch:async()=>({ok:true,json:async()=>grid}),document:{createElement:node,querySelector:()=>tools},
    Image:MockImage,Path2D:MockPath,
    $:()=>info,imageryOriginalPreview:false,defaultVisualSettings:state.visualSettings,
    drawAreasAndAxis:noop,status:noop,console
  };
  vm.createContext(env);
  vm.runInContext(read('pay-play.js'),env);
  env.window.PayPlayTurf.create=async()=>({install:noop});
  await vm.runInContext(detailSource+'\nconst makeDetail=createDetail;\n'+loader+'\nloadOrthophoto()',env);
  if(id==='mosjobanan' && grid===metadata){assert.equal(layers.length,1);continue;}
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
  if(id!=='pay-and-play')assert.notEqual(layers[1],summer);
  if(grid===mosjoGrid){
    assert.equal(summer.provider.requestImage(5,10,4),'original');
    // A throttled request inside the projected fairway must reach the renderer.
    env.C.Resource=class {fetchImage(){return undefined}};
    assert.equal(summer.provider.requestImage(6,10,4),undefined);
    detailed=layers[2];
    state.axes[3]=clone(state.axes[1]);refresh();
    assert.equal(layers[2],detailed);
    state.boundary[0][0]+=.00002;refresh();
    assert.notEqual(layers[2],detailed);
  }
  console.log(id+' measurement drags preserve imagery; saved geometry still refreshes');
}

// Small blue-channel shifts across adjacent WebP blocks on hole 8 used
// to switch whole patches of fairway between summer and winter colour.
const gradeMosjo=vm.runInNewContext(read('pay-play.js')
  .replace('window.PayPlayTurf={create,createMarked};','return summerMosjo;'));
function sample(rgb,mask=[74,255,0,255]){
  const pixel=new Uint8ClampedArray([...rgb,255]);
  gradeMosjo(pixel,new Uint8ClampedArray(mask));
  return [...pixel.slice(0,3)];
}
const blocks=[54,57,60,63].map(b=>sample([47,58,b]));
for(let i=0;i<3;i++){
  const values=blocks.map(rgb=>rgb[i]);
  assert.ok(Math.max(...values)-Math.min(...values)<=2);
}
const shadow=[23,40,48];
const shaded=sample(shadow),lit=sample([65,75,67]);
assert.ok(shaded[1]>shadow[1]+15 && shaded[1]<lit[1]-20);
assert.ok(sample(shadow,[59,0,0,255])[1]>shadow[1]+10);
assert.deepEqual(sample(shadow,[0,0,0,255]),shadow);
assert.deepEqual(sample(shadow,[0,0,255,0]),shadow);
console.log('Mosjö fairway continuity, shade contrast and water protection passed');

// A straight cut on a tile seam must produce the same ramp as one in
// the middle of a tile. Sample the full transition at three zoom levels.
const {featherFairway,fairwayRadius}=vm.runInNewContext(read('pay-play.js')
  .replace('window.PayPlayTurf={create,createMarked};','return {featherFairway,fairwayRadius};'));
for(const scale of [.5,1,2]){
  const r=fairwayRadius(scale),size=512+2*r;
  const row=cut=>{
    const raw=new Uint8ClampedArray(4*size*size),out=new Uint8ClampedArray(4*512*512);
    for(let y=0;y<size;y++)raw.fill(255,4*(size*y+cut+r),4*size*(y+1));
    featherFairway(raw,out,r);
    return Array.from({length:512},(_,x)=>out[4*(128*512+x)+3]);
  };
  const seam=row(512).slice(-r-1).concat(row(0).slice(0,r+1));
  assert.deepEqual(seam,row(256).slice(255-r,257+r));
  assert.equal(seam[0],0);
  assert.equal(seam.at(-1),255);
  assert.ok(seam.every((v,i)=>!i || v>seam[i-1]));
  assert.equal(seam[r]+seam[r+1],255);
}
console.log('Mosjö fairway edges fade continuously across tile seams');

// Sun-dried rough should look warmer than the cut turf, yet retain green.
const dryGrass=[140,132,120], longGrass=sample(dryGrass,[59,0,0,255]);
assert.ok(longGrass[1]>longGrass[0] && longGrass[1]-longGrass[0]<12);
assert.ok(sample(dryGrass)[1]-sample(dryGrass)[0]>15);
assert.deepEqual(sample([67,80,68],[59,0,0,255]),[65,91,52]);
