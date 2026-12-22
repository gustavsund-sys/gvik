import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const read=f=>readFileSync(new URL('../dist/'+f,import.meta.url),'utf8');
const app=read('app.js'),firebase=read('firebase-data.js');
const slice=(from,to)=>app.slice(app.indexOf(from),app.indexOf(to,app.indexOf(from)));
for(const course of ['gustavsvik','mosjobanan','pay-and-play']){
  const saved=new Map(),state={courseId:course,objects3d:[{id:'tree-old',position:[15,59]}],vegetationSections:[{id:'old-section'}],axes:{1:[[15,59],[15.1,59.1]]},score:'unchanged'};
  let persisted=0,rendered=0,watchCount=0,update,fail,source,mode=false;
  const env={state,cloudBuilderActive:false,document:{body:{classList:{contains:()=>mode}}},query:new URLSearchParams(),courseStorageKey:'gvik-'+course,
    store:{getItem:k=>saved.get(k),setItem:(k,v)=>saved.set(k,v)},writeLocalSnapshot(){persisted++},objectBuilder:{render(){rendered++}},getFirebaseModule:async()=>({watchCourseConfig(id,onUpdate,onError){assert.equal(id,course);watchCount++;update=onUpdate;fail=onError;return ()=>{}},loadCourseConfigSnapshot:async id=>{assert.equal(id,course);return source}})};
  vm.createContext(env);
  vm.runInContext(slice('let publishedVegetationRevision=','async function loadEditorDefaults(){'),env);
  const remote={revision:100,config:{objects3d:[{id:'tree-new',position:[15.2,59.2]}],vegetationSections:[]}};
  env.remote=remote;
  assert.equal(vm.runInContext('syncPublishedVegetation(remote,{backup:true})',env),true);
  assert.equal(state.objects3d[0].id,'tree-new');assert.equal(state.vegetationSections.length,0);
  assert.equal(JSON.parse(saved.get('gvik-'+course+'-vegetation-before-sync')).objects3d[0].id,'tree-old');
  await Promise.all([vm.runInContext('watchPublishedVegetation()',env),vm.runInContext('watchPublishedVegetation()',env)]);
  assert.equal(watchCount,1);
  update({revision:101,config:{objects3d:[{id:'tree-new',position:[15.3,59.3]}],vegetationSections:[{id:'section-new'}]}});
  assert.equal(state.objects3d[0].position[0],15.3);assert.equal(state.vegetationSections[0].id,'section-new');
  const before=rendered;
  update({revision:101,config:{objects3d:[{id:'tree-new',position:[15.3,59.3]}],vegetationSections:[{id:'section-new'}]}});
  assert.equal(rendered,before);
  update({revision:100,config:{objects3d:[{id:'old'}]}});assert.equal(state.objects3d[0].id,'tree-new');
  env.cloudBuilderActive=true;update({revision:102,config:{objects3d:[],vegetationSections:[]}});assert.equal(state.objects3d.length,1);
  env.cloudBuilderActive=false;mode=true;update({revision:102,config:{objects3d:[],vegetationSections:[]}});assert.equal(state.objects3d.length,1);mode=false;
  source={revision:102,config:{objects3d:[],vegetationSections:[]}};
  await vm.runInContext('refreshPublishedVegetation()',env);assert.equal(state.objects3d.length,0);assert.equal(state.vegetationSections.length,0);
  assert.equal(state.axes[1][0][0],15);assert.equal(state.score,'unchanged');assert.equal(persisted,3);assert.equal(rendered,3);
  fail();await vm.runInContext('watchPublishedVegetation()',env);assert.equal(watchCount,2);
}
// Exercise the actual Firestore listener adapter with mocked metadata and data.
let trigger,received=[];
const adapter=firebase.slice(firebase.indexOf('export function watchCourseConfig('),firebase.indexOf('export async function signInBuilder')).replace('export function','function');
const ctx={db:{},checkedCourseId:id=>id,doc:(_db,c,id)=>[c,id],onSnapshot(ref,options,callback){assert.deepEqual(ref,['courses','gustavsvik']);assert.equal(options.includeMetadataChanges,true);trigger=callback;return ()=>{}},console,received};
vm.createContext(ctx);vm.runInContext(adapter+"\nwatchCourseConfig('gustavsvik',s=>received.push(s),()=>{})",ctx);
for(const [cached,pending] of [[true,false],[false,true],[false,false]])trigger({metadata:{fromCache:cached,hasPendingWrites:pending},exists:()=>true,data:()=>({configJson:'{"objects3d":[]}',sourceRevision:123})});
assert.equal(received.length,1);assert.equal(received[0].revision,123);
assert.match(app,/syncPublishedVegetation\(snapshot,\{backup:true\}\);syncPublishedAreas\(defaults\)/);
console.log('Cloud vegetation: existing caches, live moves, additions, deletions, builder isolation and all courses passed');

// Closing the builder flushes pending edits; a slow save cannot erase newer local edits.
let config={objects3d:[{id:'one'}]},calls=[],release;
const saveEnv={cloudSaveTimer:1,cloudSavePending:true,cloudSaveInFlight:null,cloudBaseConfig:{objects3d:[]},cloudRevision:100,cloudBuilderActive:true,
  state:{courseId:'gustavsvik'},document:{body:{classList:{contains:()=>true}}},clearTimeout(){},setTimeout(){return 1},
  courseConfig:()=>config,adoptMergedConfig:next=>{config=next},status(){},conflictLabel:()=>'',getFirebaseModule:async()=>({saveCourseConfig:async(sent,base,revision)=>{calls.push({sent,base,revision});if(calls.length===1)await new Promise(resolve=>{release=resolve});return {config:sent,revision:101+calls.length}}})};
vm.createContext(saveEnv);vm.runInContext(slice('async function flushCloudSave(){','function persist(){'),saveEnv);
const first=vm.runInContext('flushCloudSave()',saveEnv);
await new Promise(resolve=>setImmediate(resolve));
config={objects3d:[{id:'two'}]};vm.runInContext('scheduleCloudSave()',saveEnv);release();assert.equal(await first,true);
assert.equal(config.objects3d[0].id,'two');assert.equal(saveEnv.cloudSavePending,true);
assert.equal(await vm.runInContext('flushCloudSave()',saveEnv),true);assert.equal(calls.length,2);
assert.equal(calls[1].sent.objects3d[0].id,'two');assert.equal(saveEnv.cloudSavePending,false);
console.log('Pending builder saves retain newer edits and flush before exit');
