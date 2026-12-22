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
const croppedGrid=JSON.parse(read('orthophoto/mosjo-crop/metadata.json'));
class MockPath {moveTo(){}lineTo(){}closePath(){}}
class MockImage {width=128;height=192;async decode(){}}
const clone=o=>JSON.parse(JSON.stringify(o));

for(const [id,grid,scenario] of [
  ['pay-and-play',metadata],['gustavsvik',metadata],['mosjobanan',mosjoGrid],
  ['mosjobanan',metadata,'wrong-grid'],['mosjobanan',mosjoGrid,'legacy-link'],['mosjobanan',croppedGrid],
  ['gustavsvik',metadata,'missing-detail']
]) {
  const layers=[],info={append(note){this.note=note}};
  const axes={1:[[15.20,59.247],[15.201,59.247],[15.202,59.247],[15.203,59.247]]};
  const state={areas:[{type:'fairway',hole:1,points:[[15.20,59.247],[15.202,59.247],[15.202,59.248],[15.20,59.248]]}],axes:clone(axes),defaultAxes:clone(axes),imagery:false,visualSettings:{brightness:1,contrast:1,saturation:1,gamma:1,atmosphere:0}};
  if(grid===mosjoGrid || grid===croppedGrid){
    // Exercise the portrait grid and a hole without a saved direction.
    const originalBounds=(grid.sourceGrid||grid).bounds;
    const [lon,,,lat]=originalBounds;
    const square=(x,y)=>[[x,y],[x+10,y],[x+10,y+10],[x,y+10]].map(([u,v])=>
      [lon+u*(originalBounds[2]-lon)/8192,lat-v*(lat-originalBounds[1])/16384]);
    state.areas[0].points=square(3200,5500);
    state.areas.push({type:'tee',hole:3,points:square(2400,7300)},{type:'green',hole:3,points:square(2700,7400)});
    state.boundary=square(2500,7500);
  }
  let callback;
  const node=()=>({setAttribute:noop,after:noop,getContext:()=>({drawImage:noop,getImageData:()=>({data:new Uint8ClampedArray(128*192*4)})})});
  const env={
    query:new URLSearchParams(scenario==='legacy-link'?'detail=2':''),
    validHole:()=>true,
    smoothClosedPolygon:p=>p,
    setTimeout:f=>callback=f,clearTimeout:noop,
    C:{Rectangle:{fromDegrees:(...s)=>s},GeographicTilingScheme:class{},UrlTemplateImageryProvider:class{requestImage(){return "original"}constructor(){this.errorEvent={addEventListener:noop}}},Credit:class{},Color:{fromCssColorString:s=>s}},
    viewer:{imageryLayers:{remove(old){layers.splice(layers.indexOf(old),1)},addImageryProvider(provider){const layer={provider,show:true};layers.push(layer);return layer}},scene:{globe:{},sun:{},moon:{},requestRender:noop}},
    window:{},
    state,courseMeta:{id,imagery:'orthophoto'},
    fetch:async()=>({ok:true,json:async()=>grid}),document:{createElement(tag){assert.notEqual(tag,'button');return node()}},
    Image:scenario==='missing-detail'?class extends MockImage{async decode(){throw Error('Missing atlas')}}:MockImage,Path2D:MockPath,
    $:()=>info,previewDefaults:false,defaultVisualSettings:clone(state.visualSettings),orthophotoLayer:null,
    drawAreasAndAxis:noop,status:noop,console:{warn:scenario==='missing-detail'?noop:console.warn}
  };
  vm.createContext(env);
  vm.runInContext(read('pay-play.js'),env);
  env.window.PayPlayTurf.create=async()=>({install:noop});
  await vm.runInContext(detailSource+'\nconst makeDetail=createDetail;\n'+loader+'\nloadOrthophoto()',env);
  assert.equal(layers.length,1);
  assert.equal(layers[0],env.orthophotoLayer);
  if(scenario==='wrong-grid'){assert.equal(info.note,undefined);continue;}
  assert.match(info.note.textContent,/Sommarvy/);
  const refresh=()=>{
    vm.runInContext('refreshDetail()',env);
    callback();
    assert.equal(layers.length,1);
    assert.equal(layers[0],env.orthophotoLayer);
    assert.ok(layers[0].show);
  };
  let detailed=layers[0];
  if(scenario==='missing-detail'){
    assert.doesNotMatch(info.note.textContent,/AI-genererade/);
    state.areas[0].points[0][1]+=.00005;
    refresh();assert.notEqual(layers[0],detailed);
    continue;
  }
  assert.match(info.note.textContent,/AI-genererade/);
  // Comparing visual settings must never swap the summer layer.
  state.visualSettings.brightness=.9;
  for(const defaults of [true,false]){
    env.previewDefaults=defaults;
    vm.runInContext('applyVisualSettings()',env);
    assert.equal(env.orthophotoLayer,detailed);
    assert.equal(detailed.brightness,defaults?1:.9);
  }
  // Every movable measurement point, including tee and green endpoints.
  for(const p of state.axes[1]){p[0]+=.00003; p[1]+=.00002;refresh();assert.equal(layers[0],detailed)}
  // A saved intermediate point does not change the mowing angle.
  state.defaultAxes[1][1][1]+=.00001;
  refresh();assert.equal(layers[0],detailed);
  // A saved direction for an unmarked hole is irrelevant.
  state.defaultAxes[2]=clone(state.axes[1]);
  refresh();assert.equal(layers[0],detailed);
  // Explicitly changing the standard endpoints does update the imagery.
  state.defaultAxes[1][3][1]+=.0001;
  refresh();assert.notEqual(layers[0],detailed);detailed=layers[0];
  // Actual polygon changes still refresh the affected imagery layers.
  state.areas[0].points[0][1]+=.00005;
  refresh();assert.notEqual(layers[0],detailed);
  if(grid===mosjoGrid){
    const z=grid===croppedGrid?2:4,y=grid===croppedGrid?2:10;
    assert.equal(layers[0].provider.requestImage(5,y,z),'original');
    // A throttled request inside the projected fairway must reach the renderer.
    env.C.Resource=class {fetchImage(){return undefined}};
    assert.equal(layers[0].provider.requestImage(6,y,z),undefined);
    detailed=layers[0];
    state.axes[3]=clone(state.axes[1]);refresh();
    assert.equal(layers[0],detailed);
    state.boundary[0][0]+=.00002;refresh();
    assert.notEqual(layers[0],detailed);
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

// Preserve bright banks and vegetation. Ripples must stay fixed on redraw.
const shadeWater=vm.runInNewContext(read('pay-play.js')
  .replace('window.PayPlayTurf={create,createMarked};','return shadeWater;'));
function pond(rgb,x=1950) {
  const data=new Uint8ClampedArray([...rgb,255]);
  shadeWater(data,0,x,7420,2,.84);
  return Array.from(data.slice(0,3));
}
const grey=[92,92,85],deep=[22,32,45],reflection=pond(grey);
assert.deepEqual(pond([75,105,55]),[75,105,55]);
assert.deepEqual(pond([150,155,152]),[150,155,152]);
assert.deepEqual(pond(grey),reflection);
assert.ok(reflection[0]<reflection[1] && reflection[2]-reflection[0]<35);
assert.ok(pond(deep)[1]>deep[1] && pond(deep)[1]<reflection[1]);
assert.ok(new Set(Array.from({length:32},(_,x)=>pond(grey,x)[1])).size>3);
console.log('Mosjö water retains reflections and protects banks');

// Gustavsvik has lighter water than Mosjö, even away from the bank.
function gustavPond(rgb) {
  const data=new Uint8ClampedArray([...rgb,255]);
  shadeWater(data,0,3500,4100,2,.84,false);
  return Array.from(data.slice(0,3));
}
const pale=gustavPond([129,136,120]);
assert.ok(pale[2]>pale[1] && pale[1]>pale[0]);
assert.deepEqual(gustavPond([72,103,63]),[72,103,63]);
assert.deepEqual(gustavPond([180,182,174]),[180,182,174]);
console.log('Gustavsvik pale water, grass and bright banks passed');

const gradeTurf=vm.runInNewContext(read('pay-play.js')
  .replace('window.PayPlayTurf={create,createMarked};','return grade;'));
function turfPixel(rgb,pay,mask,labels){
  const pixels=new Uint8ClampedArray([...rgb,255]);
  gradeTurf(pixels,mask,pay?[74,0,0,255]:mask,labels);
  return [...pixels.slice(0,3)];
}
for(const pay of [true,false]){
  const mask=pay?[255,255,255,255]:[74,255,0,255];
  const fairway=[255,0,0,255];
  const dark=turfPixel(shadow,pay,mask,fairway);
  assert.ok(dark[1]>55 && dark[1]<turfPixel([65,75,67],pay,mask,fairway)[1]-10);
  assert.ok(dark[1]>dark[2] && dark[1]>dark[0]);
  assert.ok(turfPixel([28,45,53],pay,mask,fairway)[1]>dark[1]);
  assert.deepEqual(turfPixel(shadow,pay,[0,0,0,0],fairway),shadow);
  assert.ok(turfPixel(shadow,pay,[59,0,0,255],null)[1]>50);
  if(pay)for(const label of [[0,0,0,255],[0,0,255,255]])assert.deepEqual(turfPixel(shadow,pay,mask,label),shadow);
}
console.log('Gustavsvik and Pay & Play shadows retain detail and exclude protected surfaces');

function localShadow(pay,x,y,scale=2,rgb=shadow,alpha=255){
  const mask=pay?[255,255,255,alpha]:[74,255,0,alpha],p=new Uint8ClampedArray([...rgb,255]);
  gradeTurf(p,mask,pay?[74,0,0,255]:mask,[255,0,0,255],x*scale/2-.5,y*scale/2-.5,scale);
  return Array.from(p.slice(0,3));
}
for(const [pay,x,y] of [[false,2570,5160],[true,2060,2660],[true,2740,2850]]){
  const base=localShadow(pay,5000,3500),inside=localShadow(pay,x,y);
  assert.ok(inside[1]>base[1]+15);
  assert.deepEqual(localShadow(!pay,x,y),localShadow(!pay,5000,3500));
  for(const z of [.25,.5,1,2])assert.deepEqual(localShadow(pay,x,y,z),inside);
  assert.deepEqual(localShadow(pay,x,y,2,shadow,0),shadow);
  assert.deepEqual(localShadow(pay,x,y,2,[78,110,66]),localShadow(pay,5000,3500,2,[78,110,66]));
}
console.log('Local tree shade lift, zoom alignment and course isolation passed');
