import vm from 'node:vm';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=f=>readFileSync(new URL('../dist/'+f,import.meta.url),'utf8');
for(const file of ['app.js','test/app.js']){
 const app=read(file);
 const part=(a,b)=>app.slice(app.indexOf(a),app.indexOf(b,app.indexOf(a)));
 const fields={},state={view:'overview',routes:{},startView:{lon:15,lat:59,height:280,heading:1,pitch:-1.3,roll:0},desktopStartView:{height:700}};
 const desktop={lon:15.2,lat:59.25,height:404,heading:2,pitch:-.72,roll:.05};
 let result,auto=0,local=0;
 const env=vm.createContext({state,center:[],stop(){},$:id=>fields[id]??={},cloudBuilderActive:false,document:{body:{classList:{contains:()=>env.cloudBuilderActive}}},writeLocalSnapshot(){local++},viewer:{camera:{setView:v=>result=v},scene:{requestRender(){}}},C:{Cartesian3:{fromDegrees:(...p)=>p},Math:{toDegrees:n=>n}},payPlayCrop:[1,2,3,4],matchMedia:()=>({matches:true}),isTouchDevice:()=>true,framePayPlay(){auto++}});
 vm.runInContext(part('let publishedVegetationRevision','async function watchPublishedVegetation')+part('function reset(top','const teeViewMarginMetres'),env);
 env.syncPublishedVegetation({config:{desktopStartView:desktop},revision:10});
 assert.equal(local,1);
 env.reset();assert.equal(auto,0);
 assert.deepEqual(result.destination,[15.2,59.25,404]);
 assert.equal(result.orientation.pitch,-.72);assert.equal(result.orientation.heading,2);assert.equal(result.orientation.roll,.05);
 env.matchMedia=()=>({matches:false});env.reset();assert.equal(result.orientation.pitch,-1.3);
 env.reset(true);assert.equal(auto,1);
 state.startView=null;env.reset();assert.equal(auto,2);
 if(file==='app.js'){
   env.cloudBuilderActive=true;env.persist=()=>{};
   Object.assign(env.viewer.camera,{positionCartographic:{longitude:15.2,latitude:59.25,height:350},pitch:-.65,heading:.4,roll:0});
   vm.runInContext(part('async function saveStartCamera(', "$('save-start-view').onclick="),env);
   for(const ok of [false,true]){
    let finish;env.flushCloudSave=()=>new Promise(resolve=>finish=resolve);
    const saving=env.saveStartCamera(true);
    assert.equal(fields['desktop-start-view-status'].textContent,'Sparar i Firebase…');
    finish(ok);await saving;
    assert.equal(fields['desktop-start-view-status'].textContent.includes('✓'),ok);
    assert.equal(state.desktopStartView.pitch,-.65);
   }
 }
}
console.log('Start camera, cache precedence, desktop with touch, mobile and save status passed');
