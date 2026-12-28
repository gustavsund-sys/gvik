/* Gustavsvik map workshop. No credentials are embedded or persisted. */
const $ = id => document.getElementById(id);
const query = new URLSearchParams(location.search);
const builderEntry = query.get('builder')==='1'&&!query.has('test');
const store = query.has('test') ? sessionStorage : localStorage;
const courseRegistry = window.GVIK_COURSES || [{id:'gustavsvik',name:'Gustavsviksbanan',holes:18,imagery:'orthophoto',terrain:'local-terrain',ready:true}];
const selectedCourseId = query.get('course') || localStorage.getItem('gvik-selected-course') || window.GVIK_DEFAULT_COURSE || 'gustavsvik';
const courseMeta = courseRegistry.find(course => course.id === selectedCourseId) || courseRegistry[0];
const holeCount = courseMeta.holes || 18;
const zonePlayMapMode=query.has('zone-map')&&query.get('zone-play')==='1'&&!query.has('zone-edit')&&!query.has('test')&&window.parent!==window;
const zoneMapMode=query.has('zone-map')&&!query.has('test')&&(zonePlayMapMode||courseMeta.id==='pay-and-play')&&window.parent!==window;
if(zonePlayMapMode){document.body.classList.add('zone-play-map');$('zone-play-tools').hidden=false;}
let zonePlayData=null,zonePublishedViews={},zoneActiveView="hole";
const zoneCameraPreview=zonePlayMapMode&&query.get("zone-camera")==="1";
let zoneMapEntities=[],zoneEditState=null,zoneDrag=null,zoneSuppressUntil=0;
const validHole = id => Number.isInteger(Number(id)) && Number(id)>=1 && Number(id)<=holeCount;
const courseStorageKey = `gvik-${courseMeta.id}-editor-v2${courseMeta.dataRevision?`-r${courseMeta.dataRevision}`:''}`;
const center = courseMeta.id === 'mosjobanan' ? [15.1455,59.1833] : [15.2105, 59.2478];
const isTouchDevice = () => navigator.maxTouchPoints>0||matchMedia('(pointer:coarse)').matches;
const defaultVisualSettings={brightness:1,contrast:1,saturation:1,gamma:1,atmosphere:.12,fairwayOpacity:.10,bunkerOpacity:.14,waterOpacity:.12};
const validPoint = p => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite) && p[0] > 10 && p[0] < 25 && p[1] > 55 && p[1] < 70;
const state = {courseId:courseMeta.id,view:'overview',playing:false,progress:0,ready:false,mode:null,points:[],routes:{},boundary:[],guides:{},areas:[],axes:{},defaultAxes:{},axisTees:{},par3:{},holeViews:{},startView:null,desktopStartView:null,flagPositions:{},visualSettings:{...defaultVisualSettings},buildings:[],objects3d:[],vegetationSections:[],defaultsRevision:0,axesRevision:0,terrain:false,localTerrain:false,imagery:false};
const getFirebaseModule = () => import('./firebase-data.js?v=8');
let hasLocalVisualSettings=false;

try {
  const saved = JSON.parse(store.getItem(courseStorageKey) || (courseMeta.id==='gustavsvik' ? store.getItem('gustavsvik-editor-v2') : '{}') || '{}');
  if (Array.isArray(saved.boundary) && saved.boundary.every(validPoint)) state.boundary = saved.boundary;
  if (saved.guides && typeof saved.guides === 'object') {
    for (const [id, g] of Object.entries(saved.guides)) if (validHole(id) && (validPoint([g.lon,g.lat]) || (Array.isArray(g.corners) && g.corners.length===4 && g.corners.every(validPoint)))) state.guides[id] = {lon:+g.lon||0,lat:+g.lat||0,size:Math.min(700,Math.max(100,+g.size||320)),rotation:Math.min(180,Math.max(-180,+g.rotation||0)),corners:Array.isArray(g.corners)&&g.corners.length===4?g.corners.map(p=>[+p[0],+p[1]]):null};
  }
  if (saved.routes && typeof saved.routes === 'object') state.routes = saved.routes;
  if (Array.isArray(saved.areas)) state.areas = saved.areas.filter(a=>a&&validHole(a.hole)&&Array.isArray(a.points)&&a.points.length>=3&&a.points.every(validPoint));
  if (saved.axes && typeof saved.axes === 'object') for(const [id,axis] of Object.entries(saved.axes))if(Array.isArray(axis)&&axis.length>=2&&axis.length<=4&&axis.every(validPoint))state.axes[id]=axis;
  if (saved.defaultAxes && typeof saved.defaultAxes === 'object') for(const [id,axis] of Object.entries(saved.defaultAxes))if(Array.isArray(axis)&&axis.length>=2&&axis.length<=4&&axis.every(validPoint))state.defaultAxes[id]=axis;
  if (saved.axisTees && typeof saved.axisTees === 'object') state.axisTees=saved.axisTees;
  if (saved.par3 && typeof saved.par3 === 'object') state.par3=saved.par3;
  if (saved.holeViews && typeof saved.holeViews === 'object') state.holeViews=saved.holeViews;
  if (saved.startView && Number.isFinite(saved.startView.lon) && Number.isFinite(saved.startView.lat) && Number.isFinite(saved.startView.height)) state.startView=saved.startView;
  if (saved.desktopStartView && Number.isFinite(saved.desktopStartView.lon) && Number.isFinite(saved.desktopStartView.lat) && Number.isFinite(saved.desktopStartView.height)) state.desktopStartView=saved.desktopStartView;
  if (saved.flagPositions && typeof saved.flagPositions==='object') for(const [id,p] of Object.entries(saved.flagPositions))if(validHole(id)&&validPoint(p))state.flagPositions[id]=p;
  if (saved.visualSettings && typeof saved.visualSettings==='object'){state.visualSettings={...defaultVisualSettings,...saved.visualSettings};hasLocalVisualSettings=true}
  if (Array.isArray(saved.buildings)) state.buildings=saved.buildings;
  if (Array.isArray(saved.objects3d)) state.objects3d=saved.objects3d;
  if (Array.isArray(saved.vegetationSections)) state.vegetationSections=saved.vegetationSections;
  state.defaultsRevision=Number.isFinite(+saved.defaultsRevision)?+saved.defaultsRevision:0;
  state.axesRevision=Number.isFinite(+saved.axesRevision)?+saved.axesRevision:0;
  for(const [id,isPar3] of Object.entries(state.par3))if(isPar3){for(const collection of [state.axes,state.defaultAxes]){const axis=collection[id];if(axis?.length===2){const [start,end]=axis;collection[id]=[start,[(start[0]+end[0])/2,(start[1]+end[1])/2],end]}}}
} catch {}
try {
  const legacy = JSON.parse(store.getItem('gustavsvik-routes-v1') || '{}');
  for (const [id, route] of Object.entries(legacy)) if (!state.routes[id] && Array.isArray(route) && route.length === 3 && route.every(validPoint)) state.routes[id] = route;
} catch {}

let C, viewer, localTerrain, outlineSource, orthophotoLayer, orthophotoBounds, courseMaskEntity, objectBuilder, houseLayer, previewDefaults=false;
let routeEntities=[], distanceEntities=[], draftEntities=[], boundaryEntities=[], courseFeatherEntities=[], guidePrimitives=[], guideHandles=[], areaEntities=[], axisEntities=[], gpsAxisEntities=[];
let draggingAxisPoint=null, draggingAreaVertex=null, draggingBoundaryIndex=null, axisDragEntity=null, selectedAreaId=null, suppressMapClick=false;
let overviewRoutingVisible=false,overviewRoutingEntities=[],overviewRoutingSignature='';
let mapLabelLayout=[];
let last=0;
let cloudBuilderActive=false,cloudSaveTimer=null,cloudSavePending=false,cloudSaveInFlight=null;
let cloudBaseConfig=null,cloudRevision=0;
let gpsAxis=null,gpsRequestPending=false,gpsStatusTimer=null;

function status(message){ $('status').textContent=message; }
function setHoleMenu(open){document.body.classList.toggle('hole-menu-open',open);$('hole-menu-toggle').setAttribute('aria-expanded',String(open));$('hole-menu-toggle').setAttribute('aria-label',open?'Stäng hålväljaren':'Öppna hålväljaren');requestAnimationFrame(()=>{if(viewer){viewer.resize();viewer.scene.requestRender();layoutMapLabels()}})}
function relocatePlayerTools(builder){const gps=$('gps-axis-toggle'),panel=$('user-hole-controls'),green=$('green-view'),tools=document.querySelector('.map-tools');if(!gps||!panel||!green||!tools)return;if(builder)tools.append(gps);else panel.insertBefore(gps,green.nextSibling)}
function relocateHeaderActions(){const actions=document.querySelector('.header-actions'),info=$('map-info-toggle'),settings=$('settings-toggle');if(!actions||!info||!settings)return;actions.append(info,settings)}
function applyUiMode(mode){const builder=mode==='builder';document.body.classList.toggle('builder-mode',builder);document.body.classList.toggle('user-mode',!builder);$('mode-title').textContent=builder?'Märk upp banan.':'Utforska banan.';$('mode-intro').textContent=builder?'Välj ett hål och justera banans områden, axlar, kameravyer och 3D-objekt.':'Välj ett hål, utforska längderna och växla mellan överblick och greenvy.';$('settings-toggle').innerHTML=builder?'×':'<svg class="ui-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="m3 10 9-7 9 7v10H3z"/><path d="M9 20v-7h6v7"/></svg>';$('settings-toggle').title=builder?'Stäng kartbyggaren':'Till startsidan';$('settings-toggle').setAttribute('aria-label',builder?'Stäng kartbyggaren':'Till startsidan');objectBuilder?.setBuilderMode(builder);relocatePlayerTools(builder);relocateHeaderActions();updateGuideUi();syncRoundCameraNavigation()}
function courseConfig(){return{boundary:state.boundary,guides:state.guides,routes:state.routes,areas:state.areas,axes:state.axes,defaultAxes:state.defaultAxes,axisTees:state.axisTees,par3:state.par3,holeViews:state.holeViews,startView:state.startView,desktopStartView:state.desktopStartView,flagPositions:state.flagPositions,visualSettings:state.visualSettings,buildings:state.buildings,objects3d:state.objects3d,vegetationSections:state.vegetationSections,axesRevision:state.axesRevision}}
function localSnapshot(){return{boundary:state.boundary,guides:state.guides,routes:state.routes,areas:state.areas,axes:state.axes,defaultAxes:state.defaultAxes,axisTees:state.axisTees,par3:state.par3,holeViews:state.holeViews,startView:state.startView,desktopStartView:state.desktopStartView,flagPositions:state.flagPositions,visualSettings:state.visualSettings,buildings:state.buildings,objects3d:state.objects3d,vegetationSections:state.vegetationSections,defaultsRevision:state.defaultsRevision,axesRevision:state.axesRevision}}
function writeLocalSnapshot(){try{store.setItem(courseStorageKey,JSON.stringify(localSnapshot()))}catch{status('Justeringen fungerar, men kunde inte sparas i webbläsaren.')}}
function persistLocal(){refreshDetail?.();writeLocalSnapshot()}
function adoptMergedConfig(config){for(const key of ['boundary','guides','routes','areas','axes','defaultAxes','axisTees','par3','holeViews','startView','desktopStartView','flagPositions','visualSettings','buildings','objects3d','vegetationSections','axesRevision'])if(config[key]!==undefined)state[key]=JSON.parse(JSON.stringify(config[key]));persistLocal();if(viewer){drawCourseMask();drawAreasAndAxis();redrawGuides();objectBuilder?.render();houseLayer?.render();syncVisualControls();applyVisualSettings();updateGuideUi()}}
function conflictLabel(fields){const names={areas:'kartområden',buildings:'byggnader',objects3d:'3D-objekt',vegetationSections:'vegetation',axes:'längdaxlar',defaultAxes:'standardaxlar',holeViews:'hålvyer',boundary:'yttergränsen',visualSettings:'bildinställningar'};return[...new Set(fields.map(field=>names[field.split(':')[0]]||field.split(':')[0]))].join(', ')}
async function flushCloudSave(){
  clearTimeout(cloudSaveTimer);cloudSaveTimer=null;
  while(cloudSaveInFlight){if(!await cloudSaveInFlight)return false}
  if(!cloudSavePending)return true;
  cloudSavePending=false;
  const sent=JSON.parse(JSON.stringify(courseConfig()));
  cloudSaveInFlight=(async()=>{try{
    const module=await getFirebaseModule(),result=await module.saveCourseConfig(sent,cloudBaseConfig,cloudRevision,state.courseId);
    // If newer edits arrived during the save, merge the next version against the sent snapshot.
    if(cloudSavePending||JSON.stringify(courseConfig())!==JSON.stringify(sent)){
      cloudBaseConfig=sent;cloudRevision=-1;cloudSavePending=true;
    }else{
      cloudBaseConfig=JSON.parse(JSON.stringify(result.config));cloudRevision=result.revision;adoptMergedConfig(result.config);
    }
    status('Sparat och synkat med Firebase ✓');return true;
  }catch(error){cloudSavePending=true;if(error?.code==='course-conflict')status(`Sparningen stoppades: ${conflictLabel(error.conflicts)} ändrades även i en annan flik. Dina lokala ändringar finns kvar.`);else status('Kunde inte spara i Firebase. Logga in igen och försök.');return false}finally{cloudSaveInFlight=null}})();
  return await cloudSaveInFlight;
}
function scheduleCloudSave(){
  if(!cloudBuilderActive||!document.body.classList.contains('builder-mode'))return;
  cloudSavePending=true;clearTimeout(cloudSaveTimer);cloudSaveTimer=setTimeout(()=>{void flushCloudSave()},700);
}
function persist(){persistLocal();scheduleCloudSave()}
function syncPublishedAreas(defaults){
  if(!Array.isArray(defaults.areas))return;
  const revision=Number(defaults.axesRevision)||0;
  if(state.areas.length&&revision<state.axesRevision)return;
  const areas=defaults.areas;
  if(!areas.every(a=>a&&validHole(a.hole)&&Array.isArray(a.points)&&a.points.length>=3&&a.points.every(validPoint)))return;
  if(JSON.stringify(areas)===JSON.stringify(state.areas))return;
  // Preserve the previous local polygons before accepting published changes.
  try{store.setItem(`gvik-${state.courseId}-areas-before-sync`,JSON.stringify({courseId:state.courseId,savedAt:new Date().toISOString(),areas:state.areas}))}catch{return}
  state.areas=JSON.parse(JSON.stringify(areas));
  persistLocal();
}
// Published vegetation is authoritative for players, including empty arrays after deletions.
let publishedVegetationRevision=-1,stopVegetationWatch=null,vegetationWatchStarting=false;
function syncPublishedVegetation(snapshot,{backup=false}={}){
  if(!snapshot?.config||cloudBuilderActive||document.body.classList.contains('builder-mode'))return false;
  const revision=Number(snapshot.revision)||0;
  if(revision<publishedVegetationRevision)return false;
  publishedVegetationRevision=revision;
  // A published camera takes priority over an older browser snapshot.
  // Leave the active camera alone while the player is moving around.
  let cameraChanged=false;
  for(const [key,id,label] of [['desktopStartView','desktop-start-view-status','Datorns'],['startView','start-view-status','Mobilens']]){
    const view=snapshot.config[key];
    if(!view||![view.lon,view.lat,view.height,view.heading,view.pitch].every(Number.isFinite))continue;
    if(JSON.stringify(state[key])!==JSON.stringify(view)){state[key]={...view};cameraChanged=true}
    $(id).textContent=label+' startvy är sparad ✓';
  }
  if(cameraChanged)writeLocalSnapshot();
  const keys=['buildings','objects3d','vegetationSections'].filter(key=>Array.isArray(snapshot.config[key])&&JSON.stringify(state[key])!==JSON.stringify(snapshot.config[key]));
  if(!keys.length)return false;
  if(backup){try{const key=courseStorageKey+'-vegetation-before-sync';if(!store.getItem(key))store.setItem(key,JSON.stringify({buildings:state.buildings,objects3d:state.objects3d,vegetationSections:state.vegetationSections}))}catch{}}
  for(const key of keys)state[key]=JSON.parse(JSON.stringify(snapshot.config[key]));
  writeLocalSnapshot();
  if(keys.includes('buildings'))houseLayer?.render();
  if(keys.some(key=>key!=='buildings'))objectBuilder?.render();
  return true;
}
async function watchPublishedVegetation(){
  if(stopVegetationWatch||vegetationWatchStarting||query.has('test')||zoneMapMode)return;
  vegetationWatchStarting=true;
  try{const module=await getFirebaseModule();stopVegetationWatch=module.watchCourseConfig(state.courseId,snapshot=>syncPublishedVegetation(snapshot),()=>{stopVegetationWatch=null})}catch{}finally{vegetationWatchStarting=false}
}
async function refreshPublishedVegetation(){
  if(cloudBuilderActive||zoneMapMode)return;
  try{const snapshot=await(await getFirebaseModule()).loadCourseConfigSnapshot(state.courseId);syncPublishedVegetation(snapshot)}catch{}
}
async function loadEditorDefaults(){
  try{let defaults=null;try{const snapshot=await(await getFirebaseModule()).loadCourseConfigSnapshot(state.courseId);defaults=snapshot?.config||null;if(defaults){if(zonePlayMapMode)zonePublishedViews=defaults.zoneCameraViews||{};cloudBaseConfig=JSON.parse(JSON.stringify(defaults));cloudRevision=snapshot.revision;syncPublishedVegetation(snapshot,{backup:true});syncPublishedAreas(defaults)}}catch{}if(!defaults&&state.courseId==='gustavsvik')defaults=await fetch('editor-defaults.json?v=50').then(r=>{if(!r.ok)throw Error();return r.json()});if(!state.boundary.length&&Array.isArray(defaults.boundary))state.boundary=defaults.boundary;if(defaults.guides)for(const [id,g] of Object.entries(defaults.guides))if(!state.guides[id])state.guides[id]=g;if(defaults.routes)for(const [id,r] of Object.entries(defaults.routes))if(!state.routes[id])state.routes[id]=r;if(!state.areas.length&&Array.isArray(defaults.areas))state.areas=defaults.areas;const remoteAxesRevision=Number.isFinite(+defaults.axesRevision)?+defaults.axesRevision:51,remoteDefaultAxes=defaults.defaultAxes||defaults.axes;if(defaults.axes&&remoteAxesRevision>state.axesRevision){state.axes=Object.fromEntries(Object.entries(defaults.axes).map(([id,axis])=>[id,axis.map(p=>p.slice())]));state.defaultAxes=Object.fromEntries(Object.entries(remoteDefaultAxes||{}).map(([id,axis])=>[id,axis.map(p=>p.slice())]));state.axisTees={...(defaults.axisTees||{})};state.par3={...(defaults.par3||{})};state.axesRevision=remoteAxesRevision;persistLocal()}else if(defaults.axes)for(const [id,axis] of Object.entries(defaults.axes)){if(!state.axes[id])state.axes[id]=axis.map(p=>p.slice());if(!state.defaultAxes[id])state.defaultAxes[id]=(remoteDefaultAxes?.[id]||axis).map(p=>p.slice())}if(defaults.axisTees)for(const [id,areaId] of Object.entries(defaults.axisTees))if(!state.axisTees[id])state.axisTees[id]=areaId;if(defaults.par3)for(const [id,value] of Object.entries(defaults.par3))if(!state.par3[id])state.par3[id]=!!value;if(defaults.holeViews)for(const [id,view] of Object.entries(defaults.holeViews))if(!state.holeViews[id])state.holeViews[id]=view;if(!state.startView&&defaults.startView)state.startView=defaults.startView;if(!state.desktopStartView&&defaults.desktopStartView)state.desktopStartView=defaults.desktopStartView;if(defaults.flagPositions&&typeof defaults.flagPositions==='object'&&!Object.keys(state.flagPositions).length)state.flagPositions={...defaults.flagPositions};if(defaults.visualSettings&&typeof defaults.visualSettings==='object'&&!hasLocalVisualSettings)state.visualSettings={...defaultVisualSettings,...defaults.visualSettings};if(!state.objects3d.length&&Array.isArray(defaults.objects3d))state.objects3d=defaults.objects3d;if(!state.vegetationSections.length&&Array.isArray(defaults.vegetationSections))state.vegetationSections=defaults.vegetationSections;if(state.defaultsRevision<50){state.holeViews=Object.fromEntries(Object.entries(defaults.holeViews||{}).map(([id,view])=>[id,{...view}]));if(defaults.startView)state.startView={...defaults.startView};if(defaults.desktopStartView)state.desktopStartView={...defaults.desktopStartView};if(defaults.flagPositions)state.flagPositions={...defaults.flagPositions};if(defaults.visualSettings)state.visualSettings={...defaultVisualSettings,...defaults.visualSettings};state.defaultsRevision=50;persist()}}catch{}
}
function clearEntities(list){ list.forEach(e=>viewer.entities.remove(e)); list.length=0; }
function addMarker(point,label,color='#fff'){
  return viewer.entities.add({position:C.Cartesian3.fromDegrees(...point),point:{pixelSize:10,color:C.Color.fromCssColorString(color),outlineColor:C.Color.WHITE,outlineWidth:2,heightReference:C.HeightReference.CLAMP_TO_GROUND,disableDepthTestDistance:Number.POSITIVE_INFINITY},label:{text:label,font:'600 13px Inter, system-ui, sans-serif',fillColor:C.Color.WHITE,showBackground:true,backgroundColor:C.Color.fromCssColorString('#102c25'),pixelOffset:new C.Cartesian2(0,-24),heightReference:C.HeightReference.CLAMP_TO_GROUND,disableDepthTestDistance:Number.POSITIVE_INFINITY}});
}

function updateVisualOutputs(){for(const key of ['brightness','contrast','saturation','gamma','atmosphere','fairway','bunker','water']){const input=$(`visual-${key}`),output=$(`visual-${key}-value`);if(input&&output)output.value=`${input.value} %`}}
function syncVisualControls(){const values={brightness:state.visualSettings.brightness*100,contrast:state.visualSettings.contrast*100,saturation:state.visualSettings.saturation*100,gamma:state.visualSettings.gamma*100,atmosphere:state.visualSettings.atmosphere*100,fairway:state.visualSettings.fairwayOpacity*100,bunker:state.visualSettings.bunkerOpacity*100,water:state.visualSettings.waterOpacity*100};for(const [key,value] of Object.entries(values))if($(`visual-${key}`))$(`visual-${key}`).value=Math.round(value);updateVisualOutputs()}
function applyVisualSettings(){
  const settings=previewDefaults?defaultVisualSettings:state.visualSettings;
  if(orthophotoLayer){
    for(const key of ['brightness','contrast','saturation','gamma'])orthophotoLayer[key]=settings[key];
  }
  if(viewer?.scene?.fog){
    const depth=settings.atmosphere;
    viewer.scene.fog.enabled=depth>.001;
    viewer.scene.fog.renderable=depth>.001;
    viewer.scene.fog.density=.00015+depth*.00135;
    viewer.scene.fog.visualDensityScalar=.15+depth*.85;
    viewer.scene.fog.minimumBrightness=.78;
  }
  if(viewer){drawAreasAndAxis();viewer.scene.requestRender()}
}

let refreshDetail, summerActive=false;
// Use the original tile grid, even when the visible rectangle is cropped.
// Keep the full tile if its 50 m expanded rectangle touches the course.
function limitPhotoRegion(provider,C,options,m,boundary){
  if(!boundary || boundary.length<3 || !boundary.every(p=>Array.isArray(p)&&Number.isFinite(p[0])&&Number.isFinite(p[1])))return;
  const [west,south,east,north]=m.bounds;
  const dy=50/111000,dx=dy/Math.cos(north*Math.PI/180);
  const base=options.maximumLevel-2;
  const direct=provider.requestImage.bind(provider),parents=new Map();
  function near(x,y,z){
    const w=(east-west)/(m.levelZeroTilesX*2**z),h=(north-south)/(m.levelZeroTilesY*2**z);
    const l=west+x*w-dx,r=west+(x+1)*w+dx,b=north-(y+1)*h-dy,t=north-y*h+dy;
    const cx=(l+r)/2,cy=(b+t)/2;
    let inside=false;
    for(let i=0,j=boundary.length-1;i<boundary.length;j=i++){
      const [u,v]=boundary[j],[a,d]=boundary[i];
      if((v>cy)!==(d>cy) && cx<u+(cy-v)*(a-u)/(d-v))inside=!inside;
      if(Math.max(u,a)<l || Math.min(u,a)>r || Math.max(v,d)<b || Math.min(v,d)>t)continue;
      // Clip the segment to the horizontal extent, then test its latitude range.
      if(a===u)return true;
      const start=Math.max(0,((a>u?l:r)-u)/(a-u));
      const end=Math.min(1,((a>u?r:l)-u)/(a-u));
      const p=v+start*(d-v),q=v+end*(d-v);
      if(Math.max(p,q)>=b && Math.min(p,q)<=t)return true;
    }
    return inside;
  }
  provider.requestImage=(x,y,z,request)=>{
    if(z<=base || near(x,y,z))return direct(x,y,z,request);
    const factor=2**(z-base),px=Math.floor(x/factor),py=Math.floor(y/factor);
    const url=options.url.replace('{z}',base).replace('{x}',px).replace('{y}',py);
    // Cache completed, top-down images only. Keep Cesium cancellation per request.
    const pending=parents.has(url)?Promise.resolve(parents.get(url)):
      new C.Resource({url,request}).fetchImage({preferImageBitmap:false});
    return pending?.then(image=>{
      if(!image)return image;
      parents.set(url,image);
      const canvas=document.createElement('canvas');
      const w=canvas.width=image.width/factor,h=canvas.height=image.height/factor;
      canvas.getContext('2d').drawImage(image,(x%factor)*w,(y%factor)*h,w,h,0,0,w,h);
      return canvas;
    });
  };
}

// Clip the visible surface without moving the shared orthophoto tile grid.
function payPlayBounds(course,points,source){
  if(course!=='pay-and-play')return null;
  const valid=points.filter(p=>Array.isArray(p)&&Number.isFinite(p[0])&&Number.isFinite(p[1])&&p[0]>=source[0]&&p[0]<=source[2]&&p[1]>=source[1]&&p[1]<=source[3]);
  if(valid.length<3)return null;
  const x=valid.map(p=>p[0]),y=valid.map(p=>p[1]);
  const dy=175/111320,dx=dy/Math.cos((Math.min(...y)+Math.max(...y))*Math.PI/360);
  return [Math.max(source[0],Math.min(...x)-dx),Math.max(source[1],Math.min(...y)-dy),
    Math.min(source[2],Math.max(...x)+dx),Math.min(source[3],Math.max(...y)+dy)];
}
let payPlayCrop=null;
function framePayPlay(start){
  const [w,s,e,n]=payPlayCrop,lon=(w+e)/2,lat=(s+n)/2;
  const heading=Number.isFinite(start?.heading)?start.heading:0;
  const cos=Math.abs(Math.cos(heading)),sin=Math.abs(Math.sin(heading));
  const width=(e-w)*111320*Math.cos(lat*Math.PI/180),height=(n-s)*111320;
  const f=viewer.camera.frustum;
  const range=1.09*Math.max((width*cos+height*sin)/f.aspectRatio,height*cos+width*sin)/(2*Math.tan(f.fovy/2));
  viewer.camera.lookAt(C.Cartesian3.fromDegrees(lon,lat,localTerrain?.sample(lon,lat)??50),
    new C.HeadingPitchRange(heading,-Math.PI/2,range));
  viewer.camera.lookAtTransform(C.Matrix4.IDENTITY);
  viewer.scene.requestRender();
}

async function loadOrthophoto(){
  const response=await fetch(`${courseMeta.imagery}/metadata.json`); if(!response.ok) throw Error('Ortofotots metadata saknas');
  const m=await response.json(), rectangle=C.Rectangle.fromDegrees(...m.bounds);orthophotoBounds=m.bounds;
  const lite=!builderEntry && ['gustavsvik','pay-and-play'].includes(courseMeta.id) && m.maximumLevel===4;
  const options={url:`${courseMeta.imagery}/{z}/{x}/{y}.webp?v=${m.cacheVersion||'native16'}`,rectangle,tilingScheme:new C.GeographicTilingScheme({rectangle,numberOfLevelZeroTilesX:m.levelZeroTilesX,numberOfLevelZeroTilesY:m.levelZeroTilesY}),tileWidth:m.tileSize,tileHeight:m.tileSize,minimumLevel:0,maximumLevel:lite?3:m.maximumLevel,hasAlphaChannel:true,credit:new C.Credit(`Ortofoto © Lantmäteriet · CC BY 4.0 · ${m.date||'2026'}`,true)};
  payPlayCrop=lite?payPlayBounds(courseMeta.id,state.boundary.length>=3?state.boundary:state.areas.flatMap(a=>a.points||[]),m.bounds):null;
  if(payPlayCrop){
    orthophotoBounds=payPlayCrop;
    options.rectangle=C.Rectangle.fromDegrees(...payPlayCrop);
    viewer.scene.globe.cartographicLimitRectangle=options.rectangle;
    if(state.view==='overview')reset();
  }
  const addLayer=(provider)=>{
    if(!builderEntry && (lite || cropped) && matchesGrid && m.tileSize===512)
      limitPhotoRegion(provider,C,options,m,state.boundary);
    provider.errorEvent.addEventListener(()=>status('En ortofotoruta kunde inte laddas. Ladda om för att försöka igen.'));
    return viewer.imageryLayers.addImageryProvider(provider);
  };
  // Install just one layer, after the best available summer view is ready.
  const mosjo=courseMeta.id==='mosjobanan';
  const markedCourse=courseMeta.id==='gustavsvik'||mosjo;
  // The crop reuses the original aligned tiles and their pixel coordinates.
  const source=m.sourceGrid;
  const cropped=mosjo && m.maximumLevel===2 && m.levelZeroTilesX===2 && m.levelZeroTilesY===3 &&
    m.bounds.join(',')==='15.131139163328385,59.173432092079125,15.15311029841672,59.190289592298896' &&
    source?.bounds?.join(',')==='15.131139163328385,59.15657459185935,15.175081433505058,59.20152792577875' &&
    source.rasterSize?.join(',')==='8192,16384' && source.levelOffset===2 &&
    source.tileOffset?.join(',')==='0,2';
  const matchesGrid=mosjo
    ? cropped || (m.levelZeroTilesX===1 && m.levelZeroTilesY===2 &&
      m.bounds.join(',')==='15.131139163328385,59.15657459185935,15.175081433505058,59.20152792577875')
    : m.levelZeroTilesX===2 && m.levelZeroTilesY===1 &&
      m.bounds.join(',')==='15.194,59.2415,15.24,59.2545';
  if((markedCourse || courseMeta.id==='pay-and-play') && m.tileSize===512 &&
     m.date==='2026-05-02' && matchesGrid) {
    const span=m.tileSize*2**4; // Masks and mower passes use level-4 pixels.
    const rasterSize=cropped?source.rasterSize:[m.levelZeroTilesX*span,m.levelZeroTilesY*span];
    const renderBounds=cropped?source.bounds:m.bounds;
    try {
      await import(mosjo?'./mosjo-turf.js?v=3':lite?'./lite-turf.js?v=2':'./pay-play.js?v=13');
      let profile=null;
      if(mosjo){
        try{
          const {naturalGrass}=await import('./mosjo-color.js?v=5');
          profile={enabled:true,texture:true,grade:naturalGrass};
        }catch(error){console.warn('Visar ordinarie färger',error)}
      }
      const turf=markedCourse
        ? window.PayPlayTurf.createMarked(renderBounds,smoothClosedPolygon,rasterSize,mosjo,profile)
        : await window.PayPlayTurf.create('assets/pay-play-tone.webp?v=1');
      const surfaces=()=>state.areas.filter(area=>validHole(area.hole));
      turf.update?.(surfaces(),state.boundary);
      let detail;
      if(m.maximumLevel===4 || cropped) {
        try {
          const {createDetail}=await import(lite?'./lite-detail.js?v=1':'./pay-play-detail.js?v=9');
          const renderer=await createDetail('assets/pay-play-detail.webp?v=1',renderBounds,smoothClosedPolygon,rasterSize,mosjo);
          // Mowing follows the saved course layout, never the player's
          // movable distance-measuring points or selected tee.
          renderer.update(surfaces(),state.defaultAxes);
          detail=renderer;
        } catch(error) {console.warn('Visar sommarvy i 1×',error)}
      }
      const buildLayer=()=>{
        const provider=new C.UrlTemplateImageryProvider(options);
        turf.install(provider,C,options.url,detail,cropped?source:undefined);
        return addLayer(provider);
      };
      orthophotoLayer=buildLayer();
      summerActive=true;
      const note=document.createElement('p');
      note.textContent='Sommarvy med digitalt förbättrat gräs. Bilden visar inte banans aktuella skick.'+
        (detail?' Klippränder och sand följer markerade ytor. Vid hög zoom visas AI-genererade ytstrukturer.':'');
      $('map-info-panel').append(note);
      if(turf.update || detail) {
        let timer;
        refreshDetail=()=>{
          clearTimeout(timer);
          timer=setTimeout(()=>{
            try {
              const areas=surfaces();
              const baseChanged=turf.update?.(areas,state.boundary);
              const detailChanged=detail?.update(areas,state.defaultAxes);
              if(!baseChanged && !detailChanged)return;
              const old=orthophotoLayer;
              orthophotoLayer=buildLayer();
              viewer.imageryLayers.remove(old);
              applyVisualSettings();
            } catch(error) {console.warn('Kunde inte uppdatera kartbilden',error)}
          },250);
        };
      }
    } catch (error) {console.warn('Sommarvyn kunde inte laddas.',error)}
  }
  if(!orthophotoLayer)orthophotoLayer=addLayer(new C.UrlTemplateImageryProvider(options));
  state.imagery=true;applyVisualSettings();
  viewer.scene.globe.cartographicLimitRectangle=options.rectangle; viewer.scene.backgroundColor=C.Color.fromCssColorString('#0b211d');
  if(viewer.scene.skyBox)viewer.scene.skyBox.show=false; viewer.scene.sun.show=false; viewer.scene.moon.show=false;
}

function boundaryDraw(){
  clearEntities(boundaryEntities); const pts=state.boundary;
  updateBoundaryUi();if(state.mode!=='boundary'){viewer.scene.requestRender();return;}
  pts.forEach((p,i)=>{const marker=addMarker(p,String(i+1),'#ffcf66');marker.addProperty('boundaryHandle');marker.boundaryHandle=i;boundaryEntities.push(marker)});
  if(pts.length>=2) boundaryEntities.push(viewer.entities.add({polyline:{positions:C.Cartesian3.fromDegreesArray((pts.length>=3?[...pts,pts[0]]:pts).flat()),width:4,material:C.Color.fromCssColorString('#ffcf66'),clampToGround:true}}));
  if(pts.length>=3) boundaryEntities.push(viewer.entities.add({polygon:{hierarchy:C.Cartesian3.fromDegreesArray(pts.flat()),material:C.Color.fromCssColorString('#ffcf66').withAlpha(.12),outline:true,outlineColor:C.Color.fromCssColorString('#ffcf66'),heightReference:C.HeightReference.CLAMP_TO_GROUND,classificationType:C.ClassificationType.TERRAIN}}));
  viewer.scene.requestRender();
}
function drawCourseMask(){
  if(courseMaskEntity){viewer.entities.remove(courseMaskEntity);courseMaskEntity=null}clearEntities(courseFeatherEntities);if(!orthophotoBounds||state.boundary.length<3)return;
  const [west,south,east,north]=orthophotoBounds,outer=C.Cartesian3.fromDegreesArray([west,south,east,south,east,north,west,north]),inner=C.Cartesian3.fromDegreesArray(state.boundary.flat());
  courseMaskEntity=viewer.entities.add({polygon:{hierarchy:new C.PolygonHierarchy(outer,[new C.PolygonHierarchy(inner)]),material:C.Color.fromCssColorString('#061d18').withAlpha(.68),heightReference:C.HeightReference.CLAMP_TO_GROUND,classificationType:C.ClassificationType.TERRAIN,zIndex:3}});
  const closed=[...state.boundary,state.boundary[0]],positions=C.Cartesian3.fromDegreesArray(closed.flat());[[38,.06],[26,.08],[16,.1],[8,.13]].forEach(([width,alpha])=>courseFeatherEntities.push(viewer.entities.add({polyline:{positions,width,material:C.Color.fromCssColorString('#061d18').withAlpha(alpha),clampToGround:true}})));viewer.scene.requestRender();
}
function updateBoundaryUi(){
  const n=state.boundary.length; $('boundary-count').textContent=n ? `${n} punkter${n>=3?' · redo att exportera':''}` : 'Ingen gräns markerad';
  $('undo-boundary').disabled=!n; $('clear-boundary').disabled=!n; $('draw-boundary').textContent=state.mode==='boundary'?'Avsluta ritning':n?'Fortsätt rita':'Rita gräns';
}

function guideCenter(g){
  const corners=ensureGuideCorners(g); return [corners.reduce((s,p)=>s+p[0],0)/4,corners.reduce((s,p)=>s+p[1],0)/4];
}
function ensureGuideCorners(g){
  if(Array.isArray(g.corners)&&g.corners.length===4)return g.corners;
  const h=g.size||320,w=h*(1100/1553),lat=g.lat,lon=g.lon,angle=(g.rotation||0)*Math.PI/180,cos=Math.cos(angle),sin=Math.sin(angle);
  g.corners=[[-w/2,h/2],[w/2,h/2],[w/2,-h/2],[-w/2,-h/2]].map(([x,y])=>{const east=x*cos+y*sin,north=-x*sin+y*cos;return [lon+east/(111320*Math.cos(lat*Math.PI/180)),lat+north/111320]});
  return g.corners;
}
function guidePrimitive(id,g){
  const corners=ensureGuideCorners(g), positions=[];
  for(const p of corners){const z=(localTerrain?.sample(...p)??0)+1.2,cart=C.Cartesian3.fromDegrees(p[0],p[1],z);positions.push(cart.x,cart.y,cart.z)}
  const geometry=new C.Geometry({attributes:{position:new C.GeometryAttribute({componentDatatype:C.ComponentDatatype.DOUBLE,componentsPerAttribute:3,values:new Float64Array(positions)}),st:new C.GeometryAttribute({componentDatatype:C.ComponentDatatype.FLOAT,componentsPerAttribute:2,values:new Float32Array([0,1,1,1,1,0,0,0])})},indices:new Uint16Array([0,1,2,0,2,3]),primitiveType:C.PrimitiveType.TRIANGLES,boundingSphere:C.BoundingSphere.fromVertices(positions)});
  const material=new C.Material({fabric:{type:'Image',uniforms:{image:`guides/hole-${id}.png`,color:C.Color.WHITE.withAlpha(.7)}}});
  return viewer.scene.primitives.add(new C.Primitive({geometryInstances:new C.GeometryInstance({geometry}),appearance:new C.EllipsoidSurfaceAppearance({material,aboveGround:true,translucent:true,faceForward:true,flat:true}),asynchronous:false,allowPicking:false}));
}
function redrawGuides(){
  guidePrimitives.forEach(p=>viewer.scene.primitives.remove(p));guidePrimitives=[];clearEntities(guideHandles);
  document.querySelectorAll('.hole-button').forEach(b=>b.classList.toggle('placed',state.areas.some(a=>String(a.hole)===b.dataset.view)||!!state.axes[b.dataset.view]));
  viewer.scene.requestRender(); updateExport();
}
function updateGuideUi(){
  const id=state.view, isHole=id!=='overview';
  $('guide-editor').hidden=true; $('route-panel').hidden=true;$('markup-panel').hidden=!isHole;$('axis-panel').hidden=!isHole;
  $('user-hole-controls').hidden=!isHole;
  if(!isHole)return;
  const hasAxis=!!state.axes[id],axisSaved=hasAxis&&JSON.stringify(state.axes[id])===JSON.stringify(state.defaultAxes[id]);
  const hasGreen=!!greenForHole(id),hasCustomFlag=validPoint(state.flagPositions[id]),hasFlagAxis=Array.isArray(state.axes[id])&&state.axes[id].length>1;$('place-flag').disabled=!hasGreen;$('reset-flag').disabled=!hasCustomFlag;$('flag-status').textContent=hasFlagAxis?'Följer längdaxelns greenpunkt ✓':hasCustomFlag?'Egen hålposition sparad ✓':hasGreen?'Greenens mitt används':'Markera först ett greenområde';
  const selected=state.areas.find(a=>a.id===selectedAreaId&&String(a.hole)===id);
  $('markup-title').textContent=selected?`Redigera ${selected.name}`:`Märk upp hål ${id}`;$('axis-title').textContent=`Längdaxel · hål ${id}`;$('finish-area').disabled=!(state.mode==='area'&&state.points.length>=3);$('undo-area').disabled=!(state.mode==='area'&&state.points.length);$('save-area').disabled=!selected;$('remove-area').disabled=!selected;$('create-axis').textContent=hasAxis?'Återställ fyra punkter':'Skapa fyra punkter';$('save-axis').disabled=!hasAxis||axisSaved;$('save-axis').textContent=axisSaved?'Standardaxel sparad ✓':'Spara standardaxel';
  $('axis-kind').value=state.par3[id]?'par3':'standard';$('create-axis').textContent=hasAxis?(state.par3[id]?'Återställ tre punkter':'Återställ fyra punkter'):(state.par3[id]?'Skapa tre punkter':'Skapa fyra punkter');
  const teeAreas=state.areas.filter(a=>String(a.hole)===id&&a.type==='tee'),teeSelect=$('axis-tee');teeSelect.replaceChildren();if(!teeAreas.length){teeSelect.add(new Option('Markera ett teeområde först',''));teeSelect.disabled=true}else{teeAreas.forEach(a=>teeSelect.add(new Option(a.name||'Teeområde',a.id)));teeSelect.disabled=false;if(!teeAreas.some(a=>a.id===state.axisTees[id])){const start=state.axes[id]?.[0];state.axisTees[id]=(start?teeAreas.reduce((best,a)=>distanceBetween(start,areaCenter(a.points))<distanceBetween(start,areaCenter(best.points))?a:best,teeAreas[0]):teeAreas[0]).id}teeSelect.value=state.axisTees[id];const savedNow=!!state.axes[id]&&JSON.stringify(state.axes[id])===JSON.stringify(state.defaultAxes[id]);$('save-axis').disabled=!state.axes[id]||savedNow;$('save-axis').textContent=savedNow?'Standardaxel sparad ✓':'Spara standardaxel'}renderPlayerTeeButtons(teeAreas);
  $('area-label').placeholder=$('area-type').value==='tee'?'Exempel: Tee 40':$('area-type').value==='green'?`Exempel: Greenområde (Hål ${id})`:`Exempel: ${$('area-type').selectedOptions[0].text} hål ${id}`;
}
function updateExport(){ $('export').disabled=!(state.areas.length || Object.keys(state.axes).length); }

const areaStyle={tee:['#f4d35e','Tee'],green:['#8ee072','Green'],bunker:['#f3e5b5','Bunker'],water:['#69b9e9','Vatten'],fairway:['#b8dc86','Fairway'],other:['#d4a7f2','Övrigt']};
const roundedLabelCache=new Map();
function roundedTeeLabel(text,color){const key=`${text}|${color}`,cached=roundedLabelCache.get(key);if(cached)return cached;const scale=3,canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');ctx.font='600 13px system-ui, sans-serif';const width=Math.ceil(ctx.measureText(text).width)+32,height=32;canvas.width=width*scale;canvas.height=height*scale;ctx.scale(scale,scale);ctx.fillStyle='#102f28f5';ctx.beginPath();ctx.roundRect(0,0,width,height,10);ctx.fill();ctx.fillStyle=color;ctx.beginPath();ctx.arc(11,16,3,0,Math.PI*2);ctx.fill();ctx.font='600 13px system-ui, sans-serif';ctx.textAlign='left';ctx.textBaseline='middle';ctx.fillStyle='#f5f7f2';ctx.fillText(text,21,16);roundedLabelCache.set(key,canvas);return canvas}

function areaVisualStyle(area){if(area.type!=='tee')return areaStyle[area.type]||areaStyle.other;const name=(area.name||'').toLowerCase();if(name.includes('tee 47'))return['#4aa3ff','Tee 47'];if(name.includes('tee 40'))return['#ef6262','Tee 40'];return['#f4d35e','Tee 54'];}
function areaCenter(points){return[points.reduce((s,p)=>s+p[0],0)/points.length,points.reduce((s,p)=>s+p[1],0)/points.length]}
function terrainPosition(point,offset=2){return C.Cartesian3.fromDegrees(point[0],point[1],(localTerrain?.sample(...point)??0)+offset)}
function trackedTerrainPosition(point,offset=0){const cartographic=C.Cartographic.fromDegrees(point[0],point[1]);return new C.CallbackProperty(()=>{const renderedHeight=viewer?.scene?.globe?.getHeight(cartographic),height=Number.isFinite(renderedHeight)?renderedHeight:(localTerrain?.sample(...point)??0);return C.Cartesian3.fromRadians(cartographic.longitude,cartographic.latitude,height+offset)},false)}
function distanceBetween(a,b){return new C.EllipsoidGeodesic(C.Cartographic.fromDegrees(...a),C.Cartographic.fromDegrees(...b)).surfaceDistance}
function lockAxisToSelectedTee(hole){const axis=state.axes[hole],tee=state.areas.find(a=>a.id===state.axisTees[hole]&&a.type==='tee'&&String(a.hole)===String(hole));if(axis&&tee)axis[0]=areaCenter(tee.points)}
function pointInPolygon(point,polygon){let inside=false;for(let i=0,j=polygon.length-1;i<polygon.length;j=i++){const xi=polygon[i][0],yi=polygon[i][1],xj=polygon[j][0],yj=polygon[j][1],cross=((yi>point[1])!==(yj>point[1]))&&(point[0]<(xj-xi)*(point[1]-yi)/(yj-yi)+xi);if(cross)inside=!inside}return inside}
function areaLabelPosition(area){
  const north=area.points.reduce((best,p)=>p[1]>best[1]?p:best,area.points[0]);
  return{position:north,pixelOffset:new C.Cartesian2(0,area.type==='green'?-58:-12),verticalOrigin:C.VerticalOrigin.BOTTOM};
}
function labelsOverlap(a,b){return a.left<b.right+6&&a.right+6>b.left&&a.top<b.bottom+6&&a.bottom+6>b.top}
function smoothClosedPolygon(points,passes=2){let result=points.map(p=>p.slice());for(let pass=0;pass<passes;pass++){const next=[];for(let i=0;i<result.length;i++){const a=result[i],b=result[(i+1)%result.length];next.push([a[0]*.75+b[0]*.25,a[1]*.75+b[1]*.25],[a[0]*.25+b[0]*.75,a[1]*.25+b[1]*.75])}result=next}return result}
const surfaceTextureCache=new Map();
function surfaceTexture(type){if(surfaceTextureCache.has(type))return surfaceTextureCache.get(type);const content=type==='bunker'?`<rect width="96" height="96" fill="#f1dfae"/><g fill="#fff7d9" opacity=".72"><circle cx="8" cy="15" r="1.1"/><circle cx="31" cy="8" r=".8"/><circle cx="55" cy="21" r="1.2"/><circle cx="82" cy="12" r=".9"/><circle cx="18" cy="43" r=".8"/><circle cx="43" cy="55" r="1.1"/><circle cx="73" cy="47" r=".7"/><circle cx="91" cy="68" r="1.1"/><circle cx="12" cy="81" r="1"/><circle cx="58" cy="87" r=".8"/></g><g fill="none" stroke="#bca36d" stroke-width=".65" opacity=".3"><path d="M-8 31 Q14 25 38 31 T86 31 T134 31"/><path d="M-8 72 Q14 66 38 72 T86 72 T134 72"/></g>`:type==='fairway'?`<rect width="96" height="96" fill="#72a955"/><g fill="none" stroke="#d7efb7" stroke-width=".7" opacity=".34"><path d="M4 96 18 0M24 96 38 0M44 96 58 0M64 96 78 0M84 96 98 0"/></g><g fill="none" stroke="#315f35" stroke-width=".45" opacity=".22"><path d="M14 96 28 0M54 96 68 0M94 96 108 0"/></g>`:`<rect width="96" height="96" fill="#5f9dac"/><g fill="none" stroke="#b8e0e5" stroke-width="1" opacity=".28"><path d="M-8 24 Q16 17 40 24 T88 24 T136 24"/><path d="M-8 57 Q16 50 40 57 T88 57 T136 57"/><path d="M-8 82 Q16 75 40 82 T88 82 T136 82"/></g>`;const uri=`data:image/svg+xml;charset=utf-8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96">${content}</svg>`)}`;surfaceTextureCache.set(type,uri);return uri}
function usePhotoWater(area,selected) {
  return summerActive && !selected && area.type==='water' &&
    (courseMeta.id==='gustavsvik' || courseMeta.id==='mosjobanan');
}
function areaMaterial(area,color,emphasis){
  if(usePhotoWater(area,emphasis)) {
    const settings=previewDefaults?defaultVisualSettings:state.visualSettings;
    return C.Color.fromCssColorString('#43646a').withAlpha(settings.waterOpacity);
  }
  if(['bunker','water','fairway'].includes(area.type)){const settings=previewDefaults?defaultVisualSettings:state.visualSettings,base=area.type==='bunker'?settings.bunkerOpacity:area.type==='water'?settings.waterOpacity:settings.fairwayOpacity,mobile=document.body.classList.contains('user-mode')&&window.matchMedia('(max-width:900px)').matches,alpha=emphasis?Math.max(base,.38):(area.type==='fairway'?base:mobile?Math.max(base,.24):base),repeat=area.type==='bunker'?new C.Cartesian2(6,6):area.type==='fairway'?new C.Cartesian2(10,10):new C.Cartesian2(4,4);return new C.ImageMaterialProperty({image:surfaceTexture(area.type),repeat,color:C.Color.WHITE.withAlpha(alpha),transparent:true})}const base=area.type==='green' ? .18 : .16;return C.Color.fromCssColorString(color).withAlpha(emphasis?Math.max(.42,base):base)}
function nearestPointOnPolygon(origin,points){const latCos=Math.cos(origin[1]*Math.PI/180),toLocal=point=>[(point[0]-origin[0])*111320*latCos,(point[1]-origin[1])*111320],toGeo=point=>[origin[0]+point[0]/(111320*latCos),origin[1]+point[1]/111320];let nearest=null,best=Infinity;for(let i=0;i<points.length;i++){const a=toLocal(points[i]),b=toLocal(points[(i+1)%points.length]),dx=b[0]-a[0],dy=b[1]-a[1],length2=dx*dx+dy*dy,t=length2?Math.max(0,Math.min(1,-(a[0]*dx+a[1]*dy)/length2)):0,candidate=[a[0]+dx*t,a[1]+dy*t],distance=Math.hypot(...candidate);if(distance<best){best=distance;nearest=toGeo(candidate)}}return{point:nearest,distance:best}}
function bunkerDistanceFromSelectedTee(area){const tee=state.areas.find(candidate=>candidate.id===state.axisTees[state.view]&&candidate.type==='tee'&&String(candidate.hole)===state.view);return tee?nearestPointOnPolygon(areaCenter(tee.points),area.points):null}
function greenForHole(hole){return state.areas.find(area=>String(area.hole)===String(hole)&&area.type==='green')}
function flagPointForHole(hole){const axis=state.axes[hole],axisEnd=Array.isArray(axis)?axis[axis.length-1]:null;if(validPoint(axisEnd))return axisEnd;const saved=state.flagPositions[hole];if(validPoint(saved))return saved;const green=greenForHole(hole);return green?areaCenter(green.points):null}
function drawFlagForHole(){const point=flagPointForHole(state.view);if(!point)return;const position=terrainPosition(point,.12),model=viewer.entities.add({position,model:{uri:new URL('models/golf_flag_01.glb?v=2',location.href).href,scale:3,minimumPixelSize:22,maximumScale:6,runAnimations:false,shadows:C.ShadowMode.DISABLED,distanceDisplayCondition:new C.DistanceDisplayCondition(0,340)}});model.addProperty('golfFlag');model.golfFlag=true;areaEntities.push(model)}
function layoutMapLabels(){if(!viewer||!mapLabelLayout.length)return;const placed=[];for(const item of [...mapLabelLayout].sort((a,b)=>a.priority-b.priority)){if(item.kind==='axis'){item.entity.label.pixelOffset=new C.Cartesian2(0,item.baseY);continue}const position=item.entity.position?.getValue?.(C.JulianDate.now())||item.entity.position,screen=position&&C.SceneTransforms.worldToWindowCoordinates(viewer.scene,position);if(!screen)continue;let chosen=0;for(const dx of [0,item.width*.62,-item.width*.62,item.width*1.24,-item.width*1.24,item.width*1.86,-item.width*1.86]){const box={left:screen.x+dx-item.width/2,right:screen.x+dx+item.width/2,top:screen.y+item.baseY-item.height,bottom:screen.y+item.baseY};if(!placed.some(other=>labelsOverlap(box,other))){chosen=dx;placed.push(box);break}}const offset=new C.Cartesian2(chosen,item.baseY);if(item.entity.billboard)item.entity.billboard.pixelOffset=offset;else if(item.entity.label)item.entity.label.pixelOffset=offset}viewer.scene.requestRender()}
function drawOverviewRouting(){const axes=Array.from({length:holeCount},(_,index)=>state.defaultAxes[String(index+1)]||state.axes[String(index+1)]||null),signature=JSON.stringify(axes);if(signature!==overviewRoutingSignature){clearEntities(overviewRoutingEntities);overviewRoutingSignature=signature;const dark=C.Color.fromCssColorString('#08251f').withAlpha(.78),yellow=C.Color.fromCssColorString('#ffef00');for(let hole=1;hole<=holeCount;hole++){const axis=axes[hole-1];if(!Array.isArray(axis)||axis.length<2)continue;const positions=C.Cartesian3.fromDegreesArray(axis.flat());overviewRoutingEntities.push(viewer.entities.add({show:overviewRoutingVisible,polyline:{positions,width:9,material:dark,clampToGround:true}}));overviewRoutingEntities.push(viewer.entities.add({show:overviewRoutingVisible,polyline:{positions,width:5,material:yellow,clampToGround:true}}));for(const [point,fill,radius] of [[axis[0],'#f1d477',4],[axis[axis.length-1],'#68b96b',4.7]]){const position=C.Cartesian3.fromDegrees(point[0],point[1]);overviewRoutingEntities.push(viewer.entities.add({show:overviewRoutingVisible,position,ellipse:{semiMajorAxis:radius,semiMinorAxis:radius,material:C.Color.fromCssColorString('#031713'),classificationType:C.ClassificationType.TERRAIN,zIndex:20}}));overviewRoutingEntities.push(viewer.entities.add({show:overviewRoutingVisible,position,ellipse:{semiMajorAxis:radius-1.15,semiMinorAxis:radius-1.15,material:C.Color.fromCssColorString(fill),classificationType:C.ClassificationType.TERRAIN,zIndex:21}}))}const greenPoint=axis[axis.length-1];overviewRoutingEntities.push(viewer.entities.add({show:overviewRoutingVisible,position:trackedTerrainPosition(greenPoint,.05),model:{uri:new URL('models/golf_flag_01.glb?v=2',location.href).href,scale:3,minimumPixelSize:26,maximumScale:16,runAnimations:false,shadows:C.ShadowMode.DISABLED,distanceDisplayCondition:new C.DistanceDisplayCondition(0,2200)}}));const labelPoint=axis[Math.min(1,axis.length-1)];overviewRoutingEntities.push(viewer.entities.add({show:overviewRoutingVisible,position:trackedTerrainPosition(labelPoint,.05),label:{text:String(hole),font:'700 13px Inter, system-ui, sans-serif',fillColor:C.Color.fromCssColorString('#10271f'),showBackground:true,backgroundColor:C.Color.fromCssColorString('#e2f39f').withAlpha(.94),backgroundPadding:new C.Cartesian2(6,4),pixelOffset:new C.Cartesian2(0,-10),disableDepthTestDistance:Number.POSITIVE_INFINITY}}))}}for(const entity of overviewRoutingEntities)entity.show=overviewRoutingVisible&&state.view==='overview'}
function drawAreasAndAxis(){
  clearEntities(areaEntities);clearEntities(axisEntities);mapLabelLayout=[];if(axisDragEntity){viewer.entities.remove(axisDragEntity);axisDragEntity=null}if(state.view==='overview'){drawOverviewRouting();drawGpsAxis();viewer.scene.requestRender();return}for(const entity of overviewRoutingEntities)entity.show=false;
  if(zonePlayMapMode){viewer.scene.requestRender();return;}
  for(const area of state.areas.filter(a=>String(a.hole)===state.view)){
    const [color,label]=areaVisualStyle(area),labelPlacement=areaLabelPosition(area),displayName=(area.name||`${label} (Hål ${area.hole})`).trim(),selected=area.id===selectedAreaId,activeTee=document.body.classList.contains('user-mode')&&area.type==='tee'&&state.axisTees[state.view]===area.id,rounded=area.type==='green',feathered=area.type==='tee'||area.type==='green',renderPoints=rounded?smoothClosedPolygon(area.points):area.points,emphasis=selected||activeTee;
    const softEdge=usePhotoWater(area,selected) ||
      (courseMeta.id==='mosjobanan' && area.type==='fairway' && !selected && summerActive);
    const polygon=viewer.entities.add({polygon:{hierarchy:C.Cartesian3.fromDegreesArray(renderPoints.flat()),material:areaMaterial(area,color,emphasis),outline:!softEdge,outlineColor:C.Color.fromCssColorString(color).withAlpha(emphasis?1:.42),heightReference:C.HeightReference.CLAMP_TO_GROUND,classificationType:C.ClassificationType.TERRAIN,zIndex:selected?12:8}});polygon.addProperty('areaId');polygon.areaId=area.id;areaEntities.push(polygon);if(feathered){const feather=[...renderPoints,renderPoints[0]];areaEntities.push(viewer.entities.add({polyline:{positions:C.Cartesian3.fromDegreesArray(feather.flat()),width:activeTee?12:7,material:C.Color.fromCssColorString(color).withAlpha(activeTee?.3:.12),clampToGround:true,zIndex:selected?11:7}}))}
    const showAreaLabel=!['fairway','water','bunker','green'].includes(area.type)&&(!document.body.classList.contains('user-mode')||activeTee);
    if(showAreaLabel){const areaLabel=viewer.entities.add({position:C.Cartesian3.fromDegrees(...labelPlacement.position),billboard:{image:roundedTeeLabel(displayName,color),scale:1/3,pixelOffset:labelPlacement.pixelOffset,verticalOrigin:C.VerticalOrigin.BOTTOM,heightReference:C.HeightReference.CLAMP_TO_GROUND,disableDepthTestDistance:Number.POSITIVE_INFINITY}});areaLabel.addProperty('areaId');areaLabel.areaId=area.id;areaEntities.push(areaLabel);mapLabelLayout.push({entity:areaLabel,width:Math.max(72,displayName.length*7.5+22),height:30,baseY:area.type==='green'?-58:-12,priority:area.type==='green'?0:1})}
    if(area.type==='bunker'){const approach=bunkerDistanceFromSelectedTee(area);if(approach?.point){const text=`${Math.round(approach.distance)} m`,fixedPosition=terrainPosition(approach.point,.4),distanceLabel=viewer.entities.add({position:fixedPosition,label:{text,font:'700 14px Inter, system-ui, sans-serif',fillColor:C.Color.WHITE,outlineColor:C.Color.fromCssColorString('#102f28').withAlpha(.9),outlineWidth:3,style:C.LabelStyle.FILL_AND_OUTLINE,showBackground:false,pixelOffset:C.Cartesian2.ZERO,verticalOrigin:C.VerticalOrigin.CENTER,heightReference:C.HeightReference.NONE,disableDepthTestDistance:Number.POSITIVE_INFINITY}});areaEntities.push(distanceLabel)}}
    if(selected){const closed=[...area.points,area.points[0]];areaEntities.push(viewer.entities.add({polyline:{positions:C.Cartesian3.fromDegreesArray(closed.flat()),width:5,material:C.Color.WHITE,clampToGround:true}}));area.points.forEach((p,index)=>{const vertex=viewer.entities.add({position:C.Cartesian3.fromDegrees(...p),point:{pixelSize:15,color:C.Color.fromCssColorString('#d4ee88').withAlpha(.75),outlineColor:C.Color.fromCssColorString('#08251f'),outlineWidth:3,heightReference:C.HeightReference.CLAMP_TO_GROUND,disableDepthTestDistance:Number.POSITIVE_INFINITY}});vertex.addProperty('areaVertex');vertex.areaVertex={areaId:area.id,index};areaEntities.push(vertex)})}
  }
  const axis=state.axes[state.view];if(axis){axisEntities.push(viewer.entities.add({polyline:{positions:C.Cartesian3.fromDegreesArray(axis.flat()),width:3,material:new C.PolylineDashMaterialProperty({color:C.Color.fromCssColorString('#ffffff').withAlpha(.72),dashLength:24}),clampToGround:true}}));
  axis.forEach((p,index)=>{const direct=index?new C.EllipsoidGeodesic(C.Cartographic.fromDegrees(...axis[0]),C.Cartographic.fromDegrees(...p)).surfaceDistance:0,text=index===0?'':index===axis.length-1?`${Math.round(direct)} m · GREEN`:`${Math.round(direct)} m`,entity=viewer.entities.add({position:terrainPosition(p),point:{pixelSize:index===0?22:18,color:C.Color.fromCssColorString('#102f28').withAlpha(.18),outlineColor:C.Color.fromCssColorString(index===0?'#f4d35e':'#f5f7f2').withAlpha(.95),outlineWidth:3,heightReference:C.HeightReference.NONE,disableDepthTestDistance:Number.POSITIVE_INFINITY},label:{text,show:index!==0,font:'600 13px Inter, system-ui, sans-serif',fillColor:C.Color.fromCssColorString('#f5f7f2'),showBackground:true,backgroundColor:C.Color.fromCssColorString('#102f28').withAlpha(.96),backgroundPadding:new C.Cartesian2(10,7),pixelOffset:new C.Cartesian2(0,-18),verticalOrigin:C.VerticalOrigin.BOTTOM,heightReference:C.HeightReference.NONE,disableDepthTestDistance:Number.POSITIVE_INFINITY}});entity.addProperty('axisHandle');entity.axisHandle={hole:state.view,index};axisEntities.push(entity);mapLabelLayout.push({entity,width:Math.max(54,text.length*7.5+18),height:28,baseY:-18,priority:2,kind:'axis'})})}drawFlagForHole();drawGpsAxis();requestAnimationFrame(layoutMapLabels);viewer.scene.requestRender();
}
function drawGpsAxis(){
  if(!viewer)return;clearEntities(gpsAxisEntities);if(!gpsAxis||gpsAxis.hole!==state.view)return;const [position,green]=gpsAxis.points,distance=new C.EllipsoidGeodesic(C.Cartographic.fromDegrees(...position),C.Cartographic.fromDegrees(...green)).surfaceDistance,line=viewer.entities.add({polyline:{positions:C.Cartesian3.fromDegreesArray(gpsAxis.points.flat()),width:5,material:new C.PolylineDashMaterialProperty({color:C.Color.fromCssColorString('#5ee7ff'),dashLength:14}),clampToGround:true}});gpsAxisEntities.push(line);for(const [index,point] of gpsAxis.points.entries()){const text=index===0?'DIN POSITION':`${Math.round(distance)} m · GREEN`,entity=viewer.entities.add({position:terrainPosition(point),point:{pixelSize:index===0?20:17,color:C.Color.fromCssColorString(index===0?'#5ee7ff':'#ffffff').withAlpha(.88),outlineColor:C.Color.fromCssColorString('#08251f'),outlineWidth:4,disableDepthTestDistance:Number.POSITIVE_INFINITY},label:{text,font:'700 13px Inter, system-ui, sans-serif',fillColor:C.Color.fromCssColorString('#08251f'),showBackground:true,backgroundColor:C.Color.fromCssColorString(index===0?'#5ee7ff':'#ffffff').withAlpha(.9),pixelOffset:new C.Cartesian2(0,-18),verticalOrigin:C.VerticalOrigin.BOTTOM,disableDepthTestDistance:Number.POSITIVE_INFINITY}});gpsAxisEntities.push(entity)}viewer.scene.requestRender()
}
function gpsStatus(message){status(message);document.body.classList.add('gps-status');clearTimeout(gpsStatusTimer);gpsStatusTimer=setTimeout(()=>document.body.classList.remove('gps-status'),5000)}
function clearGpsAxis(message){gpsAxis=null;clearEntities(gpsAxisEntities);$('gps-axis-toggle').setAttribute('aria-pressed','false');$('gps-axis-toggle').setAttribute('aria-label','Visa GPS-avstånd till green');$('gps-axis-toggle').classList.remove('active');viewer?.scene.requestRender();if(message)gpsStatus(message)}
async function toggleGpsAxis(){
 if(gpsAxis){clearGpsAxis('GPS-axeln togs bort.');return}
 if(gpsRequestPending)return;
 if(state.view==='overview'){gpsStatus('Välj ett hål innan du använder GPS-avstånd.');return}
 const requestedHole=state.view,greenArea=state.areas.find(area=>String(area.hole)===requestedHole&&area.type==='green');
 if(!greenArea){gpsStatus(`Greenområde saknas för hål ${requestedHole}.`);return}
 if(!navigator.geolocation){gpsStatus('GPS-position stöds inte av den här webbläsaren.');return}
 gpsRequestPending=true;$('gps-axis-toggle').classList.add('loading');gpsStatus('Hämtar GPS-signal… Stå stilla.');
 try{
  const {measureGps,renderGpsProgress}=await import('./gps-measure.js?v=2');
  const result=await measureGps({maxAccuracy:10,onProgress:p=>{gpsStatus('');renderGpsProgress($('status'),p)}});
  if(state.view!==requestedHole){gpsStatus('Hålet ändrades under GPS-mätningen. Tryck på GPS-knappen igen.');return}
  const point=[result.lon,result.lat];gpsAxis={hole:requestedHole,points:[point,areaCenter(greenArea.points)],accuracy:result.accuracy};
  $('gps-axis-toggle').setAttribute('aria-pressed','true');$('gps-axis-toggle').setAttribute('aria-label','Ta bort GPS-avstånd till green');$('gps-axis-toggle').classList.add('active');drawGpsAxis();
  const distance=new C.EllipsoidGeodesic(C.Cartographic.fromDegrees(...gpsAxis.points[0]),C.Cartographic.fromDegrees(...gpsAxis.points[1])).surfaceDistance;
  gpsStatus(`GPS-avstånd till green: ${Math.round(distance)} m · uppskattad noggrannhet ±${Math.ceil(result.accuracy)} m · ${result.usedCount} mätningar.`);
 }catch(error){gpsStatus(error.message||'GPS-positionen kunde inte hämtas.')}finally{gpsRequestPending=false;$('gps-axis-toggle').classList.remove('loading')}
}
function updateAxisWhileDragging(){
  const axis=state.axes[state.view];if(!axis)return;
  for(const entity of axisEntities.filter(entity=>entity.axisHandle).sort((a,b)=>a.axisHandle.index-b.axisHandle.index)){const index=entity.axisHandle.index,direct=index?new C.EllipsoidGeodesic(C.Cartographic.fromDegrees(...axis[0]),C.Cartographic.fromDegrees(...axis[index])).surfaceDistance:0;entity.position=terrainPosition(axis[index]);entity.label.text=index===0?'':index===axis.length-1?`${Math.round(direct)} m · GREEN`:`${Math.round(direct)} m`;}
  const flagPosition=terrainPosition(axis[axis.length-1],.12);for(const entity of areaEntities.filter(entity=>entity.golfFlag))entity.position=flagPosition;
  viewer.scene.requestRender();
}
function setAxisDragStyle(active){
  const line=axisEntities.find(entity=>entity.polyline);if(!line)return;
  line.show=!active;if(axisDragEntity){viewer.entities.remove(axisDragEntity);axisDragEntity=null}
  viewer.scene.requestRender();
}
function defaultAxis(){
  const guide=state.guides[state.view];let start,end;if(guide&&ensureGuideCorners(guide).length===4){const c=ensureGuideCorners(guide);start=[(c[2][0]+c[3][0])/2,(c[2][1]+c[3][1])/2];end=[(c[0][0]+c[1][0])/2,(c[0][1]+c[1][1])/2];}else{const offset=(+state.view-9)*.00012;start=[center[0]+offset,center[1]-.0012];end=[center[0]+offset,center[1]+.0012];}
  return Array.from({length:4},(_,i)=>[start[0]+(end[0]-start[0])*i/3,start[1]+(end[1]-start[1])*i/3]);
}
function axisForHole(hole){const axis=defaultAxis();return state.par3[hole]?[axis[0],axis[2],axis[3]]:axis;}
function nearestTeeSnap(point,hole){let best=null,bestDistance=Infinity;for(const area of state.areas.filter(a=>String(a.hole)===String(hole)&&a.type==='tee')){const c=areaCenter(area.points),d=new C.EllipsoidGeodesic(C.Cartographic.fromDegrees(...point),C.Cartographic.fromDegrees(...c)).surfaceDistance;if(d<bestDistance){bestDistance=d;best=c}}return bestDistance<=30?best:null;}

function routeDraw(){
  clearEntities(routeEntities); clearEntities(distanceEntities); const pts=state.routes[state.view]; if(!pts || !pts.every(validPoint))return;
  pts.forEach((p,i)=>routeEntities.push(addMarker(p,['Tee','Flygpunkt','Green'][i],'#d4ee88')));
  routeEntities.push(viewer.entities.add({polyline:{positions:C.Cartesian3.fromDegreesArray(pts.flat()),width:3,material:C.Color.fromCssColorString('#d4ee88'),clampToGround:true}}));
  drawDistancePosts(pts);
}
function drawDistancePosts(route){
  const reversed=[...route].reverse(),segments=[];let total=0;
  for(let i=0;i<reversed.length-1;i++){const geodesic=new C.EllipsoidGeodesic(C.Cartographic.fromDegrees(...reversed[i]),C.Cartographic.fromDegrees(...reversed[i+1]));segments.push({geodesic,length:geodesic.surfaceDistance});total+=geodesic.surfaceDistance;}
  for(let metres=50;metres<=total+2;metres+=50){let remaining=metres,point=null;for(const segment of segments){if(remaining<=segment.length){const c=segment.geodesic.interpolateUsingSurfaceDistance(remaining);point=[C.Math.toDegrees(c.longitude),C.Math.toDegrees(c.latitude)];break}remaining-=segment.length}if(!point)continue;const ground=localTerrain?.sample(...point)??0,base=C.Cartesian3.fromDegrees(point[0],point[1],ground+5),top=C.Cartesian3.fromDegrees(point[0],point[1],ground+11);distanceEntities.push(viewer.entities.add({position:base,cylinder:{length:10,topRadius:.16,bottomRadius:.28,material:C.Color.fromCssColorString('#173b31'),outline:true,outlineColor:C.Color.WHITE},label:{text:`${metres} m`,font:'600 22px Inter, system-ui, sans-serif',fillColor:C.Color.fromCssColorString('#10251f'),outlineColor:C.Color.WHITE,outlineWidth:5,style:C.LabelStyle.FILL_AND_OUTLINE,showBackground:true,backgroundColor:C.Color.fromCssColorString('#d4ee88').withAlpha(.94),backgroundPadding:new C.Cartesian2(9,6),pixelOffset:new C.Cartesian2(0,-32),heightReference:C.HeightReference.NONE,disableDepthTestDistance:Number.POSITIVE_INFINITY}}));distanceEntities.push(viewer.entities.add({polyline:{positions:[base,top],width:2,material:C.Color.WHITE}}));}
}
function stop(){ state.playing=false; $('play').textContent=state.view==='overview'?'▶ Flyg över banan':'▶ Flyg längs hålet'; }
function updateFlight(){ $('play').disabled=!state.ready||(state.view!=='overview'&&!state.routes[state.view]); $('progress').disabled=$('play').disabled; }
function reset(top=false){
  stop(); state.progress=0; $('progress').value=0; const pts=state.routes[state.view]; let target=center,range=1400;
  const desktop=matchMedia('(pointer:fine)').matches||!isTouchDevice();
  const startView=desktop&&state.desktopStartView?state.desktopStartView:state.startView;
  if(state.view==='overview'&&payPlayCrop&&(top||!startView)){framePayPlay(null);$('time').textContent='0:00 / 0:24';return}
  if(state.view==='overview'&&!top&&startView){viewer.camera.setView({destination:C.Cartesian3.fromDegrees(startView.lon,startView.lat,startView.height),orientation:{heading:startView.heading,pitch:startView.pitch,roll:startView.roll||0}});viewer.scene.requestRender();$('time').textContent='0:00 / 0:24';return}
  if(pts){target=pts[1];range=650} viewer.camera.lookAt(C.Cartesian3.fromDegrees(...target,localTerrain?.sample(...target)??50),new C.HeadingPitchRange(C.Math.toRadians(10),C.Math.toRadians(top?-90:-48),range));
  viewer.camera.lookAtTransform(C.Matrix4.IDENTITY); viewer.scene.requestRender(); $('time').textContent='0:00 / 0:24';
}
const teeViewMarginMetres=8;
function tee54ForHole(id){return state.areas.find(area=>String(area.hole)===String(id)&&area.type==='tee'&&/tee\s*54\b/i.test(area.name||''))}
function expandedAreaPoints(points,marginMetres){
  const c=areaCenter(points),latCos=Math.cos(c[1]*Math.PI/180);
  return points.map(point=>{const east=(point[0]-c[0])*111320*latCos,north=(point[1]-c[1])*111320,length=Math.hypot(east,north)||1,scale=(length+marginMetres)/length;return[c[0]+east*scale/(111320*latCos),c[1]+north*scale/111320]});
}
function frameTee54AtBottom(id,attempt=0){
  if(state.view!==String(id)||attempt>2)return;
  const tee=tee54ForHole(id);if(!tee)return;
  const canvas=viewer.canvas,width=canvas.clientWidth,height=canvas.clientHeight;if(!width||!height)return;
  const screens=expandedAreaPoints(tee.points,teeViewMarginMetres).map(point=>C.SceneTransforms.worldToWindowCoordinates(viewer.scene,terrainPosition(point,0))).filter(Boolean);if(screens.length!==tee.points.length)return;
  const top=Math.min(...screens.map(p=>p.y)),bottom=Math.max(...screens.map(p=>p.y)),screenX=screens.reduce((sum,p)=>sum+p.x,0)/screens.length;
  const safeBottom=Math.max(76,Math.min(124,height*.14)),targetBottom=height-safeBottom,desiredCenterY=targetBottom-(bottom-top)/2,currentCenterY=(top+bottom)/2;
  if(Math.abs(currentCenterY-desiredCenterY)<2){layoutMapLabels();return}
  const ray=viewer.camera.getPickRay(new C.Cartesian2(Math.max(1,Math.min(width-1,screenX)),Math.max(1,Math.min(height-1,desiredCenterY)))),desiredGround=ray&&viewer.scene.globe.pick(ray,viewer.scene);if(!desiredGround)return;
  const teeCenter=areaCenter(tee.points),teeGround=terrainPosition(teeCenter,0),delta=C.Cartesian3.subtract(teeGround,desiredGround,new C.Cartesian3()),distance=C.Cartesian3.magnitude(delta);if(!Number.isFinite(distance)||distance>.75*viewer.camera.positionCartographic.height)return;
  viewer.camera.move(C.Cartesian3.normalize(delta,new C.Cartesian3()),distance);viewer.scene.requestRender();requestAnimationFrame(()=>frameTee54AtBottom(id,attempt+1));
}
function applyHoleView(id){const view=state.holeViews[id];if(!view||!Number.isFinite(view.lon)||!Number.isFinite(view.lat)||!Number.isFinite(view.height))return false;viewer.camera.setView({destination:C.Cartesian3.fromDegrees(view.lon,view.lat,view.height),orientation:{heading:view.heading,pitch:view.pitch,roll:view.roll||0}});viewer.scene.requestRender();requestAnimationFrame(()=>requestAnimationFrame(()=>frameTee54AtBottom(id)));return true}
function applyGreenView(id){const green=state.areas.find(area=>String(area.hole)===String(id)&&area.type==='green');if(!green){status(`Greenområde saknas för hål ${id}.`);return false}const target=areaCenter(green.points),saved=state.holeViews[id],heading=Number.isFinite(saved?.heading)?saved.heading:viewer.camera.heading,height=localTerrain?.sample(...target)??0;viewer.camera.lookAt(C.Cartesian3.fromDegrees(target[0],target[1],height),new C.HeadingPitchRange(heading,C.Math.toRadians(-78),98));viewer.camera.lookAtTransform(C.Matrix4.IDENTITY);viewer.scene.requestRender();requestAnimationFrame(layoutMapLabels);return true}
function markPlayerView(green){const button=$('green-view');button.classList.toggle('primary',green);button.setAttribute('aria-pressed',String(green));const label=green?'Tillbaka till hålets överblick':'Visa greenvy';button.setAttribute('aria-label',label);button.title=label}
let roundMapTee=null,roundMapEngaged=false,roundCameraNavigation=null;
// Only constrain interactive navigation, never alter the saved camera presets.
function shouldLockRoundCamera(){
  return state.view!=='overview'&&!document.body.classList.contains('builder-mode')&&
    ((zonePlayMapMode&&!zoneCameraPreview)||roundMapEngaged);
}
function syncRoundCameraNavigation(){roundCameraNavigation?.setLocked(shouldLockRoundCamera())}
function createRoundCameraNavigation(){
  const canvas=viewer.canvas,camera=viewer.camera,controls=viewer.scene.screenSpaceCameraController;
  const keys=['enableRotate','enableTranslate','enableZoom','enableTilt','enableLook'];
  const minClearance=10,maxClearance=2500;
  let locked=false,previous={},points=new Map(),ignored=new Set(),pinchBase=null,pinchFrame=0;
  const surface=(lon,lat)=>localTerrain?.sample(lon,lat)??viewer.scene.globe.getHeight(C.Cartographic.fromDegrees(lon,lat))??0;
  function groundMove(east,north,heightDelta=0){
    const p=camera.positionCartographic,lon=C.Math.toDegrees(p.longitude),lat=C.Math.toDegrees(p.latitude);
    const heading=camera.heading,pitch=camera.pitch,roll=camera.roll;
    const nextLon=lon+east/(111320*Math.max(.1,Math.cos(p.latitude))),nextLat=lat+north/111320;
    if(!validPoint([nextLon,nextLat]))return;
    const height=surface(nextLon,nextLat)+Math.max(minClearance,p.height-surface(lon,lat)+heightDelta);
    camera.setView({destination:C.Cartesian3.fromDegrees(nextLon,nextLat,height),orientation:{heading,pitch,roll}});
    viewer.scene.requestRender();
  }
  function pan(dx,dy){
    if(!dx&&!dy)return;
    const p=camera.positionCartographic,h=camera.heading;
    const height=Math.max(minClearance,p.height-surface(C.Math.toDegrees(p.longitude),C.Math.toDegrees(p.latitude)));
    const scale=height*1.6/(Math.max(100,canvas.clientHeight)*Math.max(.35,Math.abs(Math.sin(camera.pitch))));
    // Follow screen axes in both directions. Heading, pitch and roll stay fixed.
    const forward=dy*scale,side=-dx*scale;
    groundMove(Math.sin(h)*forward+Math.cos(h)*side,Math.cos(h)*forward-Math.sin(h)*side);
  }
  function pickGround(point){
    if(!point)return null;
    const p=camera.positionCartographic,height=p.height-surface(C.Math.toDegrees(p.longitude),C.Math.toDegrees(p.latitude));
    const ray=camera.getPickRay(point),world=ray&&viewer.scene.globe.pick(ray,viewer.scene);
    // Avoid pulling the camera towards extremely distant terrain near the horizon.
    return world&&C.Cartesian3.distance(camera.positionWC,world)<=Math.max(100,height*12)?world:null;
  }
  function panPinch(from,to){
    const dx=to.x-from.x,dy=to.y-from.y;
    if(Math.hypot(dx,dy)<.01)return;
    const a=pickGround(from),b=pickGround(to);
    if(a&&b){
      const p=camera.positionCartographic,old=C.Cartographic.fromCartesian(a),next=C.Cartographic.fromCartesian(b);
      groundMove(C.Math.toDegrees(old.longitude-next.longitude)*111320*Math.cos(p.latitude),C.Math.toDegrees(old.latitude-next.latitude)*111320);
    }else pan(dx,dy);
  }
  function zoom(factor,screen){
    if(!Number.isFinite(factor)||factor<=0||Math.abs(factor-1)<1e-6)return;
    const p=camera.positionCartographic,heading=camera.heading,pitch=camera.pitch,roll=camera.roll;
    const height=p.height-surface(C.Math.toDegrees(p.longitude),C.Math.toDegrees(p.latitude));
    const maxHeight=Math.max(maxClearance,height);
    if((factor<1&&height<=minClearance+.01)||(factor>1&&height>=maxHeight-.01))return;
    const center=new C.Cartesian2(canvas.clientWidth/2,canvas.clientHeight/2);
    const anchor=pickGround(screen)||pickGround(center);
    if(!anchor){
      const target=Math.min(maxHeight,Math.max(minClearance,height*factor));
      if(Math.abs(target-height)>.01)groundMove(0,0,target-height);
      return;
    }
    const position=camera.positionWC;
    const candidate=t=>{
      const world=C.Cartesian3.lerp(position,anchor,t,new C.Cartesian3());
      const c=C.Cartographic.fromCartesian(world);
      const lon=C.Math.toDegrees(c.longitude),lat=C.Math.toDegrees(c.latitude);
      const clearance=c.height-surface(lon,lat);
      return {world,valid:validPoint([lon,lat])&&Number.isFinite(clearance)&&clearance>=minClearance&&clearance<=maxHeight};
    };
    // Move on the actual ray through the cursor/pinch centre, not an estimated
    // horizontal distance. The geographical target stays in the same screen spot.
    let t=1-factor,result=candidate(t);
    if(!result.valid){
      let lo=0,hi=1;
      for(let i=0;i<16;i++){const mid=(lo+hi)/2;if(candidate(t*mid).valid)lo=mid;else hi=mid}
      if(lo<.0001)return;
      result=candidate(t*lo);
    }
    if(!result.valid)return;
    camera.setView({destination:result.world,orientation:{heading,pitch,roll}});
    viewer.scene.requestRender();
  }
  function screenPoint(x,y){
    const rect=canvas.getBoundingClientRect();
    return Number.isFinite(x)&&Number.isFinite(y)?new C.Cartesian2(x-rect.left,y-rect.top):null;
  }
  function pinchSnapshot(){
    if(points.size!==2)return null;
    const [a,b]=points.values();
    return {center:screenPoint((a.x+b.x)/2,(a.y+b.y)/2),distance:Math.hypot(a.x-b.x,a.y-b.y)};
  }
  function clearPinch(){
    if(pinchFrame)cancelAnimationFrame(pinchFrame);
    pinchFrame=0;pinchBase=null;
  }
  function applyPinch(){
    pinchFrame=0;
    const before=pinchBase,after=pinchSnapshot();
    pinchBase=after;
    if(!locked||!controls.enableInputs||ignored.size||!before||!after)return;
    // Keep the previous ground target under the moving midpoint. A two-finger
    // slide moves the map even at the zoom limit; twisting never rotates it.
    if(before.distance>5&&after.distance>5)zoom(before.distance/after.distance,before.center);
    panPinch(before.center,after.center);
  }
  function flushPinch(){
    if(!pinchFrame)return;
    cancelAnimationFrame(pinchFrame);applyPinch();
  }
  function down(e){
    if(!locked||e.button!==0)return;
    if(!zonePlayMapMode){
      const rect=canvas.getBoundingClientRect(),picked=viewer.scene.pick(new C.Cartesian2(e.clientX-rect.left,e.clientY-rect.top));
      if(picked?.id?.axisHandle||picked?.id?.areaVertex||picked?.id?.boundaryHandle!==undefined){ignored.add(e.pointerId);return}
    }
    if(ignored.size)return;
    flushPinch();
    points.set(e.pointerId,{x:e.clientX,y:e.clientY});
    pinchBase=pinchSnapshot();
    try{canvas.setPointerCapture(e.pointerId)}catch{}
  }
  function move(e){
    if(!locked||!points.has(e.pointerId)||ignored.size||!controls.enableInputs)return;
    const old=points.get(e.pointerId);
    points.set(e.pointerId,{x:e.clientX,y:e.clientY});
    if(points.size===1)pan(e.clientX-old.x,e.clientY-old.y);
    else if(points.size===2&&!pinchFrame)pinchFrame=requestAnimationFrame(applyPinch);
  }
  function up(e){flushPinch();points.delete(e.pointerId);ignored.delete(e.pointerId);pinchBase=pinchSnapshot()}
  function wheel(e){
    if(!locked||!controls.enableInputs)return;
    e.preventDefault();
    const d=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?canvas.clientHeight:1);
    zoom(Math.exp(Math.max(-.55,Math.min(.55,d*.0015))),screenPoint(e.clientX,e.clientY));
  }
  canvas.addEventListener('pointerdown',down);
  canvas.addEventListener('pointermove',move);
  for(const name of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(name,up);
  window.addEventListener('blur',()=>{clearPinch();points.clear();ignored.clear()});
  canvas.addEventListener('wheel',wheel,{passive:false});
  return {setLocked(on){
    clearPinch();points.clear();ignored.clear();
    if(locked===on)return;
    locked=on;
    if(on){previous=Object.fromEntries([...keys,'minimumZoomDistance'].map(k=>[k,controls[k]]));for(const key of keys)controls[key]=false;controls.minimumZoomDistance=minClearance}
    else for(const key of [...keys,'minimumZoomDistance'])controls[key]=previous[key];
    $('hint').textContent=on?(isTouchDevice()?'Dra: flytta · Nyp: zooma':'Dra: flytta · Scrolla: zooma'):(isTouchDevice()?'Dra: flytta · Nyp: zooma och luta':'Dra: flytta · Höger musknapp: ändra vinkel · Scrolla: zooma');
  }};
}
function applyRoundMapTee(hole){
  if(!roundMapTee||!validHole(hole)||document.body.classList.contains('builder-mode'))return false;
  const normalize=name=>String(name||'').toLowerCase().replace(/\([^)]*\)/g,'').replace(/[^a-z0-9]/g,'');
  const matches=name=>{const n=normalize(name);if(roundMapTee==='knatte')return /knatte|junior/.test(n);if(roundMapTee==='senior')return n.includes('senior');return n==='tee'+roundMapTee||n===roundMapTee};
  const tee=state.areas.find(a=>a.type==='tee'&&String(a.hole)===String(hole)&&matches(a.name));
  if(!tee||state.axisTees[hole]===tee.id)return false;
  state.axisTees[hole]=tee.id;lockAxisToSelectedTee(hole);return true;
}
function setRoundMapTee(tee,engaged=!!tee){
  roundMapTee=tee||null;roundMapEngaged=engaged;syncRoundCameraNavigation();
  if(viewer&&state.ready&&applyRoundMapTee(state.view)){drawAreasAndAxis();updateGuideUi()}
}
function selectView(id){
  if(id!=='overview' && !validHole(id)) throw Error('Ogiltig vy');
  if(id!=='overview'&&document.body.classList.contains('user-mode'))setHoleMenu(false);
  if(gpsAxis&&gpsAxis.hole!==String(id))clearGpsAxis();
  markPlayerView(false); stop(); state.view=String(id); syncRoundCameraNavigation(); applyRoundMapTee(state.view); state.mode=null; state.points=[]; selectedAreaId=null; clearEntities(draftEntities);
  $('course-logo').hidden=state.view!=='overview';
  document.querySelectorAll('.hole-button').forEach(b=>{const on=b.dataset.view===state.view;b.classList.toggle('active',on);b.setAttribute('aria-pressed',String(on));});
  $('map-title').textContent=state.view==='overview'?'Hela banan':`Hål ${state.view}`;const holeNumber=Number(state.view),showHoleSteps=Number.isInteger(holeNumber);$('previous-hole').hidden=!showHoleSteps;$('next-hole').hidden=!showHoleSteps;if(showHoleSteps){$('previous-hole').disabled=holeNumber===1;$('next-hole').disabled=holeNumber===holeCount}$('course-routing-toggle').hidden=state.view!=='overview';clearEntities(routeEntities);clearEntities(distanceEntities);redrawGuides();updateBoundaryUi();updateFlight();if(!zonePlayMapMode&&(state.view==='overview'||!applyHoleView(state.view)))reset();drawAreasAndAxis();updateGuideUi();requestAnimationFrame(()=>{drawAreasAndAxis();viewer.scene.requestRender()});
  const builder=document.body.classList.contains('builder-mode');status(state.view==='overview'?(builder?'Välj ett hål för att märka upp banans delar.':'Välj ett hål för att visa överblick och längder.'):(builder?`Märk upp områden och justera längdaxeln för hål ${state.view}.`:`Hål ${state.view} visas. Dra i längdaxelns punkter för att undersöka avstånden.`));
  return {view:state.view,areas:state.areas.filter(a=>String(a.hole)===state.view).length,hasAxis:!!state.axes[state.view]};
}

function applyFlight(t){
  if(state.view==='overview') viewer.camera.lookAt(C.Cartesian3.fromDegrees(...center,localTerrain?.sample(...center)??50),new C.HeadingPitchRange(C.Math.toRadians(10+t*150),C.Math.toRadians(-42),1250));
  else { const p=state.routes[state.view]; if(!p)return; const seg=Math.min(1,Math.floor(t*2)),u=Math.min(1,t*2-seg),a=p[seg],b=p[seg+1],target=[a[0]+(b[0]-a[0])*u,a[1]+(b[1]-a[1])*u]; const heading=Math.atan2((p[2][0]-p[0][0])*Math.cos(C.Math.toRadians(target[1])),p[2][1]-p[0][1]); const height=localTerrain?.sample(...target)??viewer.scene.globe.getHeight(C.Cartographic.fromDegrees(...target))??50; viewer.camera.lookAt(C.Cartesian3.fromDegrees(...target,height+8),new C.HeadingPitchRange(heading,C.Math.toRadians(-38),190)); }
  viewer.camera.lookAtTransform(C.Matrix4.IDENTITY); viewer.scene.requestRender(); $('progress').value=Math.round(t*1000); $('time').textContent='0:'+String(Math.floor(t*24)).padStart(2,'0')+' / 0:24';
}
function frame(now){ if(state.playing){state.progress=Math.min(1,state.progress+(now-last)/24000);applyFlight(state.progress);if(state.progress===1)stop()} last=now; requestAnimationFrame(frame); }

function startMode(mode,message){ stop(); state.mode=mode; state.points=[]; clearEntities(draftEntities); updateBoundaryUi(); status(message); }
function mapPoint(position){ const ray=viewer.camera.getPickRay(position),pos=viewer.scene.globe.pick(ray,viewer.scene); if(!pos)return null; const c=C.Cartographic.fromCartesian(pos),p=[C.Math.toDegrees(c.longitude),C.Math.toDegrees(c.latitude)]; return validPoint(p)?p:null; }
function selectArea(id){const area=state.areas.find(a=>a.id===id&&String(a.hole)===state.view);if(!area)return;selectedAreaId=id;state.mode=null;$('area-type').value=area.type;$('area-label').value=area.name||'';clearEntities(draftEntities);drawAreasAndAxis();updateGuideUi();status(`${area.name||'Området'} är markerat. Dra de gula hörnpunkterna eller ändra typ och namn i menyn.`)}
function selectPlayerTee(id){const area=state.areas.find(a=>a.id===id&&a.type==='tee'&&String(a.hole)===state.view),axis=state.axes[state.view];if(!area)return;state.axisTees[state.view]=area.id;if(axis)axis[0]=areaCenter(area.points);selectedAreaId=null;persist();drawAreasAndAxis();updateGuideUi();status(`${area.name||'Teeområdet'} är valt. Alla längder mäts nu från denna tee.`)}
function renderPlayerTeeButtons(tees){const container=$('player-tee-buttons');container.replaceChildren();for(const tee of tees){const button=document.createElement('button');button.type='button';button.textContent=(tee.name||'Tee').replace(/\s*\([^)]*\)\s*$/,'');button.classList.toggle('active',tee.id===state.axisTees[state.view]);button.setAttribute('aria-pressed',String(tee.id===state.axisTees[state.view]));button.onclick=()=>selectPlayerTee(tee.id);container.append(button)}}
function entityProperty(entity,key){const value=entity?.[key];return value?.getValue?value.getValue(C.JulianDate.now()):value}
// The round, not the map, determines the hole. Camera controls never change it.
function validZoneCamera(view){
  return view&&validPoint([view.lon,view.lat])&&Number.isFinite(view.height)&&view.height>=0&&view.height<=10000&&Number.isFinite(view.heading)&&view.heading>=0&&view.heading<=Math.PI*2&&Number.isFinite(view.pitch)&&Math.abs(view.pitch)<=Math.PI/2&&Number.isFinite(view.roll)&&Math.abs(view.roll)<=Math.PI*2;
}
function zonePlayView(mode){
  if(!zonePlayData||!state.ready||!['hole','green'].includes(mode))return;
  const custom=zonePublishedViews[state.view]?.[mode];
  if(validZoneCamera(custom)){
    viewer.camera.setView({destination:C.Cartesian3.fromDegrees(custom.lon,custom.lat,custom.height),orientation:{heading:custom.heading,pitch:custom.pitch,roll:custom.roll}});
  }else if(mode==='green'){
    if(!applyGreenView(state.view))return;
  }else{
    const points=[];
    const d=zonePlayData;
    for(const z of [d.tee,...(d.zones||[]).filter(z=>z.active)]){
      if(!z)continue;
      if(validPoint([z.lon,z.lat]))points.push([z.lon,z.lat]);
      for(const part of z.parts||[])for(const p of part.points||[])if(validPoint([p.lon,p.lat]))points.push([p.lon,p.lat]);
      if(Number.isFinite(z.radius)&&z.radius>0&&z.radius<=100&&validPoint([z.lon,z.lat])){
        const latOffset=z.radius/111320,lonOffset=latOffset/Math.cos(z.lat*Math.PI/180);
        points.push([z.lon-lonOffset,z.lat-latOffset],[z.lon+lonOffset,z.lat+latOffset]);
      }
    }
    const axis=state.defaultAxes[state.view]||state.axes[state.view]||[];
    for(const p of axis)if(validPoint(p))points.push(p);
    if(points.length){
      const sphere=C.BoundingSphere.fromPoints(points.map(p=>terrainPosition(p,0)));
      sphere.radius=Math.max(32,sphere.radius*1.25);
      const heading=Number.isFinite(state.holeViews[state.view]?.heading)?state.holeViews[state.view].heading:viewer.camera.heading;
      viewer.camera.viewBoundingSphere(sphere,new C.HeadingPitchRange(heading,C.Math.toRadians(-62),0));
      viewer.camera.lookAtTransform(C.Matrix4.IDENTITY);
    }else if(!applyHoleView(state.view))reset();
  }
  zoneActiveView=mode;
  for(const b of document.querySelectorAll('[data-zone-view]'))b.setAttribute('aria-pressed',String(b.dataset.zoneView===mode));
  viewer.scene.requestRender();
}
if(zonePlayMapMode)for(const b of document.querySelectorAll('[data-zone-view]'))b.onclick=()=>zonePlayView(b.dataset.zoneView);
if(zoneCameraPreview)window.addEventListener('message',e=>{
  if(e.origin!==location.origin||e.source!==window.parent||!state.ready||!zonePlayData||!validHole(e.data?.hole))return;
  const d=e.data;
  if(d.type==='zone-camera-capture'&&String(d.hole)===state.view){
    const c=viewer.camera,p=c.positionCartographic,view={lon:C.Math.toDegrees(p.longitude),lat:C.Math.toDegrees(p.latitude),height:p.height,heading:c.heading,pitch:c.pitch,roll:c.roll};
    window.parent.postMessage({type:'zone-camera-captured',hole:Number(state.view),mode:zoneActiveView,requestId:d.requestId,view:validZoneCamera(view)?view:null},location.origin);
  }
  if(d.type==='zone-camera-updated'&&['hole','green'].includes(d.mode)){
    const id=String(d.hole);zonePublishedViews[id]??={};
    if(validZoneCamera(d.view))zonePublishedViews[id][d.mode]=d.view;else delete zonePublishedViews[id][d.mode];
    if(id===state.view)zonePlayView(d.mode);
  }
});
if(zoneMapMode)window.addEventListener('message',e=>{
  if(e.origin!==location.origin||e.source!==window.parent||e.data?.type!=='zone-map-set'||!state.ready||!validHole(e.data.hole))return;
  const d=e.data,id=String(d.hole),newHole=!zonePlayData||String(zonePlayData.hole)!==id;if(state.view!==id)selectView(id);
  if(zonePlayMapMode){
    zonePlayData=d;$('zone-play-hole').textContent='Hål '+id;
    for(const b of document.querySelectorAll('[data-zone-view]'))b.disabled=b.dataset.zoneView==='green'&&!greenForHole(id)&&!validZoneCamera(zonePublishedViews[id]?.green);
    if(newHole)zonePlayView('hole');
  }
  zoneEditState=d.edit===true&&new URLSearchParams(location.search).get('zone-edit')==='1'?{hole:d.hole,selected:d.selected,vertex:d.vertex,mode:d.mode,zones:d.zones,tee:d.tee,knatteTee:d.knatteTee}:null;
  const addZoneEntity=(props,zoneId,vertex=null)=>{const entity=viewer.entities.add(props);if(zoneId){entity.addProperty('zoneSelectId');entity.zoneSelectId=zoneId}if(vertex){entity.zoneVertex=vertex}zoneMapEntities.push(entity);return entity};
  clearEntities(zoneMapEntities);
  const circle=(z,color,label)=>{if(!z||!validPoint([z.lon,z.lat])||!Number.isFinite(z.radius)||z.radius<1||z.radius>100)return;
    const c=C.Color.fromCssColorString(color);if(!c)return;
    addZoneEntity({position:C.Cartesian3.fromDegrees(z.lon,z.lat),ellipse:{semiMajorAxis:z.radius,semiMinorAxis:z.radius,material:c.withAlpha(.46),classificationType:C.ClassificationType.TERRAIN,zIndex:75}},z.id|| (label==='TEE'?'tee':null));
    addZoneEntity({position:trackedTerrainPosition([z.lon,z.lat],.1),label:{text:label,font:'700 14px sans-serif',fillColor:C.Color.WHITE,showBackground:true,backgroundColor:C.Color.BLACK.withAlpha(.65),disableDepthTestDistance:Number.POSITIVE_INFINITY}},z.id||(label==='TEE'?'tee':null));
  };
  const polygon=(z)=>{
    if(!Array.isArray(z.parts)||!validPoint([z.lon,z.lat]))return;
    const chosen=zoneEditState?.selected===z.id,c=C.Color.fromCssColorString(z.color),ring=points=>Array.isArray(points)&&points.length>=3&&points.length<=220&&points.every(p=>validPoint([p.lon,p.lat]))?C.Cartesian3.fromDegreesArray(points.flatMap(p=>[p.lon,p.lat])):null;
    for(const [partIndex,part] of z.parts.slice(0,12).entries()){
      const outer=ring(part.points);if(!outer)continue;
      const holes=(part.holes||[]).map(h=>ring(h.points)).filter(Boolean);
      addZoneEntity({polygon:{hierarchy:new C.PolygonHierarchy(outer,holes.map(h=>new C.PolygonHierarchy(h))),material:c.withAlpha(chosen?.62:.48),classificationType:C.ClassificationType.TERRAIN,zIndex:75}},z.id);
      for(const path of [outer,...holes])addZoneEntity({polyline:{positions:[...path,path[0]],width:chosen?4:2,material:chosen?C.Color.WHITE:c.withAlpha(.97),clampToGround:true,zIndex:chosen?78:76}},z.id);
      if(chosen){
        const anchors=(points,hole)=>{for(const [point,p] of points.entries()){if(!validPoint([p.lon,p.lat]))continue;const v={part:partIndex,hole,point},sel=zoneEditState.vertex,a=sel&&sel.part===v.part&&sel.hole===v.hole&&sel.point===v.point;
          addZoneEntity({position:trackedTerrainPosition([p.lon,p.lat],.5),point:{pixelSize:a?13:9,color:a?C.Color.YELLOW:C.Color.WHITE,outlineColor:C.Color.fromCssColorString('#163a2e'),outlineWidth:2,disableDepthTestDistance:Number.POSITIVE_INFINITY}},z.id,v);
        }};
        anchors(part.points,-1);for(const [hole,h] of (part.holes||[]).entries())anchors(h.points,hole);
      }
    }
    addZoneEntity({position:trackedTerrainPosition([z.lon,z.lat],.1),label:{text:String(z.points)+' p',font:'700 14px sans-serif',fillColor:C.Color.WHITE,showBackground:true,backgroundColor:C.Color.BLACK.withAlpha(.65),disableDepthTestDistance:Number.POSITIVE_INFINITY}},z.id);
  };
  if(d.tee){
    if(zonePlayMapMode&&validPoint([d.tee.lon,d.tee.lat])){
      addZoneEntity({position:trackedTerrainPosition([d.tee.lon,d.tee.lat],.2),point:{pixelSize:9,color:C.Color.fromCssColorString('#f8e394'),outlineColor:C.Color.BLACK,outlineWidth:2,disableDepthTestDistance:Number.POSITIVE_INFINITY},label:{text:d.teeLabel?d.teeLabel.toUpperCase():'TEE',font:'700 13px sans-serif',fillColor:C.Color.WHITE,showBackground:true,backgroundColor:C.Color.BLACK.withAlpha(.65),pixelOffset:new C.Cartesian2(0,-17),disableDepthTestDistance:Number.POSITIVE_INFINITY}},'tee');
    }else circle({...d.tee,id:'tee'},'#f8e394',zoneEditState?'SENIORTEE':'TEE');
  }
  if(zoneEditState&&d.knatteTee)circle({...d.knatteTee,id:'knatte-tee'},'#75c9e6','KNATTETEE');
  for(const z of (Array.isArray(d.zones)?d.zones.slice(0,20):[]))if((z.active||zoneEditState)&&/^#[a-f0-9]{6}$/i.test(z.color)){if(z.shape==='polygon')polygon(z);else circle(z,z.color,String(z.points)+' p');}
  if(d.point)circle({...d.point,radius:Math.min(100,Math.max(1,d.point.accuracy||2))},'#ffffff','BOLL');
  const axis=state.defaultAxes[id]||state.axes[id],green=greenForHole(id);
  const asCoord=p=>p&&validPoint(p)?{lon:p[0],lat:p[1]}:null;
  const markedTee=(hole,pattern)=>{const a=state.areas.find(a=>String(a.hole)===String(hole)&&a.type==='tee'&&pattern.test(a.name||''));if(!a||!a.points?.length)return null;const p=areaCenter(a.points);if(!validPoint(p))return null;return {...asCoord(p),radius:Math.round(Math.max(5,Math.min(30,Math.max(...a.points.map(v=>distanceBetween(p,v)))+3)))}};
  const seniorTee=markedTee(id,/senior/i),knatteTee=markedTee(id,/knatte|junior/i);
  const knatteTees=zoneEditState?Array.from({length:holeCount},(_,i)=>markedTee(i+1,/knatte|junior/i)):null;
  window.parent.postMessage({type:'zone-map-geometry',hole:d.hole,tee:seniorTee||asCoord(axis?.[0]),knatteTee,knatteTees,green:asCoord(state.flagPositions[id]||(green?.points?.length?areaCenter(green.points):axis?.at(-1))),greenPoints:green?.points?.map(asCoord)||[]},location.origin);
  viewer.scene.requestRender();
});
function zoneHit(position,verticesOnly=false){
 if(!zoneEditState)return null;
 const hits=viewer.scene.drillPick(position,20);
 const anchor=hits.find(x=>x.id?.zoneVertex);
 if(anchor)return anchor.id;
 return verticesOnly?null:hits.find(x=>entityProperty(x.id,'zoneSelectId'))?.id||null;
}
function zoneSend(type,data={}){window.parent.postMessage({type,hole:zoneEditState?.hole,...data},location.origin)}
function zoneDragStart(event){
 if(!zoneEditState)return false;
 const e=zoneHit(event.position,true);if(!e)return true;
 zoneDrag={entity:e,zoneId:entityProperty(e,'zoneSelectId'),vertex:e.zoneVertex,start:C.Cartesian2.clone(event.position),point:null,moved:false};
 viewer.scene.screenSpaceCameraController.enableInputs=false;return true;
}
function zoneDragMove(event){
 if(!zoneEditState)return false;if(!zoneDrag)return true;
 const p=mapPoint(event.endPosition);if(!p)return true;
 if(C.Cartesian2.distance(event.endPosition,zoneDrag.start)>3||zoneDrag.moved){zoneDrag.moved=true;zoneDrag.point=p;zoneDrag.entity.position=trackedTerrainPosition(p,.5);viewer.scene.requestRender()}
 return true;
}
function zoneDragEnd(){
 if(!zoneEditState)return false;if(!zoneDrag)return true;
 const d=zoneDrag;zoneDrag=null;viewer.scene.screenSpaceCameraController.enableInputs=true;
 if(d.moved&&d.point){zoneSuppressUntil=performance.now()+250;zoneSend('zone-map-vertex-move',{zoneId:d.zoneId,vertex:d.vertex,lon:d.point[0],lat:d.point[1]})}
 return true;
}
function handleMapClick(click){
  if(zonePlayMapMode)return;
  if(zoneMapMode){
    if(zoneEditState&&performance.now()<zoneSuppressUntil)return;
    const p=mapPoint(click.position);
    if(zoneEditState){
      const hit=zoneHit(click.position),zoneId=hit&&entityProperty(hit,'zoneSelectId');
      if(hit?.zoneVertex){zoneSend('zone-map-vertex-select',{zoneId,vertex:hit.zoneVertex});return}
      if(zoneEditState.mode==='vertex'||zoneEditState.mode==='place'){if(p)zoneSend('zone-map-click',{lon:p[0],lat:p[1]});return}
      if(zoneId){zoneSend('zone-map-select',{zoneId});return}
      // Terrain picking is a fallback when a ground classification primitive
      // does not expose an entity through drillPick.
      if(p){const contains=z=>z.shape==='polygon'?z.parts.some(a=>pointInPolygon(p,a.points.map(v=>[v.lon,v.lat]))&&!(a.holes||[]).some(h=>pointInPolygon(p,h.points.map(v=>[v.lon,v.lat])))):distanceBetween(p,[z.lon,z.lat])<=z.radius;const z=(zoneEditState.zones||[]).filter(contains).sort((a,b)=>b.points-a.points)[0];if(z)zoneSend('zone-map-select',{zoneId:z.id});else if(zoneEditState.knatteTee&&contains(zoneEditState.knatteTee))zoneSend('zone-map-select',{zoneId:'knatte-tee'});else if(zoneEditState.tee&&contains(zoneEditState.tee))zoneSend('zone-map-select',{zoneId:'tee'});return}
    }else if(p)window.parent.postMessage({type:'zone-map-click',lon:p[0],lat:p[1]},location.origin);return
  }

  if(suppressMapClick){suppressMapClick=false;return}
  if(objectBuilder?.handleMapClick(click))return;
  if(!state.mode){if(document.body.classList.contains('user-mode'))return;const picked=viewer.scene.drillPick(click.position).find(hit=>entityProperty(hit?.id,'areaId')),areaId=entityProperty(picked?.id,'areaId');if(areaId)selectArea(areaId);return} const p=mapPoint(click.position); if(!p){status('Markera inom Gustavsviksbanans område.');return}
  if(state.mode==='area'){state.points.push(p);clearEntities(draftEntities);state.points.forEach((q,i)=>draftEntities.push(addMarker(q,String(i+1),'#f4d35e')));if(state.points.length>1)draftEntities.push(viewer.entities.add({polyline:{positions:C.Cartesian3.fromDegreesArray(state.points.flat()),width:3,material:C.Color.fromCssColorString('#f4d35e'),clampToGround:true}}));updateGuideUi();status(state.points.length<3?'Klicka minst tre punkter runt området.':`${state.points.length} punkter · tryck Slutför polygon när området är klart.`);return;}
  if(state.mode==='flag'){const green=greenForHole(state.view);if(!green){status('Markera först ett greenområde.');return}state.flagPositions[state.view]=p;state.mode=null;persist();drawAreasAndAxis();updateGuideUi();status(pointInPolygon(p,green.points)?`Flaggans hålposition sparades för hål ${state.view}.`:'Flaggan sparades utanför greenområdet. Placera om den om detta inte var avsikten.');return}
  if(state.mode==='guide'){
    state.guides[state.view]={lon:p[0],lat:p[1],size:320,rotation:0,corners:null}; ensureGuideCorners(state.guides[state.view]); state.mode=null; persist(); redrawGuides(); updateGuideUi(); status(`Banguiden för hål ${state.view} är placerad. Dra i de fyra gula hörnpunkterna för att passa in den.`); return;
  }
  if(state.mode==='boundary'){
    state.boundary.push(p); persist(); boundaryDraw();drawCourseMask(); status(state.boundary.length<3?'Fortsätt runt banan. Minst tre punkter behövs.':`${state.boundary.length} gränspunkter sparade. Fortsätt eller tryck Avsluta ritning.`); return;
  }
  if(state.mode==='route'){
    state.points.push(p);draftEntities.push(addMarker(p,['Tee','Flygpunkt','Green'][state.points.length-1]));
    status(['','Klicka en punkt längs hålet.','Klicka på green.'][state.points.length]||'Flygvägen är markerad.');
    if(state.points.length===3){state.routes[state.view]=state.points.slice();persist();state.mode=null;clearEntities(draftEntities);routeDraw();updateGuideUi();updateFlight();updateExport();status('Flygvägen sparades i den här webbläsaren.');}
  }
}

function moveGuide(direction){
  const g=state.guides[state.view]; if(!g)return; const center=guideCenter(g),step=5, latStep=step/111320, lonStep=step/(111320*Math.cos(center[1]*Math.PI/180));
  const dx=direction==='east'?lonStep:direction==='west'?-lonStep:0,dy=direction==='north'?latStep:direction==='south'?-latStep:0;g.corners=ensureGuideCorners(g).map(p=>[p[0]+dx,p[1]+dy]);g.lon=center[0]+dx;g.lat=center[1]+dy;
  persist(); redrawGuides(); status(`Hål ${state.view} flyttades 5 meter.`);
}
function resizeGuide(g,newSize){const old=g.size||320,c=guideCenter(g),scale=newSize/old;g.corners=ensureGuideCorners(g).map(p=>[c[0]+(p[0]-c[0])*scale,c[1]+(p[1]-c[1])*scale]);g.size=newSize;g.lon=c[0];g.lat=c[1];}
function rotateGuide(g,newRotation){const old=g.rotation||0,delta=(newRotation-old)*Math.PI/180,c=guideCenter(g),cos=Math.cos(delta),sin=Math.sin(delta),latCos=Math.cos(c[1]*Math.PI/180);g.corners=ensureGuideCorners(g).map(p=>{const x=(p[0]-c[0])*111320*latCos,y=(p[1]-c[1])*111320;return[c[0]+(x*cos+y*sin)/(111320*latCos),c[1]+(-x*sin+y*cos)/111320]});g.rotation=newRotation;g.lon=c[0];g.lat=c[1];}
function exportWork(){
  const payload={format:'gvik-course-markup',version:8,courseId:state.courseId,courseName:courseMeta.name,exportedAt:new Date().toISOString(),crs:'EPSG:4326',boundary:state.boundary,areas:state.areas,axes:state.axes,defaultAxes:state.defaultAxes,axisTees:state.axisTees,par3:state.par3,holeViews:state.holeViews,startView:state.startView,desktopStartView:state.desktopStartView,flagPositions:state.flagPositions,visualSettings:state.visualSettings,buildings:state.buildings,objects3d:state.objects3d,vegetationSections:state.vegetationSections,source:'https://gustavsund-sys.github.io/gvik/'};
  const a=document.createElement('a'); a.href=URL.createObjectURL(new Blob([JSON.stringify(payload,null,2)],{type:'application/json'})); a.download=`${state.courseId}-justeringar-${new Date().toISOString().slice(0,10)}.json`; a.click(); setTimeout(()=>URL.revokeObjectURL(a.href),1000); status(`Exportfilen för ${courseMeta.name} är hämtad.`);
}

async function boot(){
  if(window.teeMapCacheReady)await window.teeMapCacheReady;
  const changeCourse=async courseId=>{const editing=cloudBuilderActive;if(!await leaveBuilder()){for(const id of ['course-picker','builder-course-picker'])$(id).value=state.courseId;return}localStorage.setItem('gvik-selected-course',courseId);const next=new URL(location.href);next.searchParams.delete('builder');if(editing)next.searchParams.set('builder','1');next.searchParams.set('course',courseId);location.href=next.toString()};for(const id of ['course-picker','builder-course-picker']){const picker=$(id);if(!picker)continue;picker.innerHTML=courseRegistry.map(course=>`<option value="${course.id}">${course.name}</option>`).join('');picker.value=state.courseId;picker.onchange=()=>changeCourse(picker.value)}$('course-name').textContent=courseMeta.name;document.title=`${courseMeta.name} · The Tee Club`;
  if(!window.Cesium)throw Error('3D-motorn kunde inte laddas. Kontrollera internetanslutningen och ladda om.'); C=window.Cesium; C.Ion.defaultAccessToken='';
  await loadEditorDefaults();syncVisualControls(); viewer=new C.Viewer('map',{baseLayer:false,baseLayerPicker:false,geocoder:false,homeButton:false,sceneModePicker:false,navigationHelpButton:false,timeline:false,animation:false,fullscreenButton:false,infoBox:false,selectionIndicator:false,creditContainer:$('map-credits'),requestRenderMode:true,maximumRenderTimeChange:Infinity,useBrowserRecommendedResolution:false});
  const touchNavigation=isTouchDevice(),pixelRatio=Math.max(1,window.devicePixelRatio||1),renderCap=touchNavigation?2:1.5;viewer.resolutionScale=Math.min(pixelRatio,renderCap)/pixelRatio;viewer.scene.postProcessStages.fxaa.enabled=true;viewer.scene.globe.maximumScreenSpaceError=1.5;viewer.scene.globe.baseColor=C.Color.fromCssColorString('#254739'); viewer.scene.skyAtmosphere.show=false;viewer.scene.globe.enableLighting=false;const cameraControls=viewer.scene.screenSpaceCameraController;cameraControls.minimumZoomDistance=70;cameraControls.rotateEventTypes=[C.CameraEventType.LEFT_DRAG];cameraControls.translateEventTypes=[];cameraControls.zoomEventTypes=touchNavigation?[C.CameraEventType.PINCH]:[C.CameraEventType.WHEEL];cameraControls.tiltEventTypes=touchNavigation?[C.CameraEventType.PINCH]:[C.CameraEventType.RIGHT_DRAG];cameraControls.lookEventTypes=[];roundCameraNavigation=createRoundCameraNavigation();syncRoundCameraNavigation();viewer.camera.moveEnd.addEventListener(layoutMapLabels);if(touchNavigation)$('hint').textContent='Dra: flytta · Nyp: zooma och luta';reset(); try{await loadOrthophoto()}catch(error){console.warn(error);status(`${courseMeta.name}: baseplate saknas ännu. Lägg till tiles från ortofotot för att aktivera kartan.`)}
  try { if(courseMeta.terrain&&window.GustavsvikTerrain){localTerrain=await GustavsvikTerrain.create(C,courseMeta.terrainPath||'terrain'); viewer.terrainProvider=localTerrain.provider; state.terrain=true;state.localTerrain=true;$('terrain-source').textContent='Lantmäteriet · 1 m källdata';viewer.terrainProvider.errorEvent.addEventListener(e=>{console.error('Terrain:',e.message);status('Höjddata kunde inte laddas fullt ut.');});reset();}else{$('terrain-source').textContent='Höjdmodell saknas för vald bana';} }
  catch(e){console.error(e);$('terrain-source').textContent='Höjdmodellen kunde inte laddas';status('Din höjdmodell saknas i vyn. Plan mark visas.');}
  if(window.GvikSites)houseLayer=window.GvikBuildings?.create({viewer,C,state,persist,terrainPosition});
  if(window.GvikObjectBuilder)objectBuilder=window.GvikObjectBuilder.create({viewer,C,state,persist,status,mapPoint,terrainPosition});
  try {const data=await fetch('course.geojson').then(r=>{if(!r.ok)throw Error();return r.json()});outlineSource=await C.GeoJsonDataSource.load(data,{clampToGround:true,fill:C.Color.fromCssColorString('#d4ee88').withAlpha(.12),stroke:C.Color.fromCssColorString('#d4ee88'),strokeWidth:1});await viewer.dataSources.add(outlineSource);outlineSource.show=false;} catch {$('outlines').disabled=true;}
  state.ready=true;void watchPublishedVegetation();if(zoneMapMode)window.parent.postMessage({type:'zone-map-ready'},location.origin);document.querySelectorAll('.hole-button').forEach(b=>b.disabled=false); boundaryDraw(); drawCourseMask(); redrawGuides(); drawAreasAndAxis(); updateGuideUi(); updateFlight(); status('Välj ett hål för att visa överblick och längder.'); requestAnimationFrame(frame);
  viewer.screenSpaceEventHandler.setInputAction(handleMapClick,C.ScreenSpaceEventType.LEFT_CLICK);
  viewer.canvas.addEventListener('click',event=>{if(zonePlayMapMode||zoneEditState)return;const rect=viewer.canvas.getBoundingClientRect();selectTeeAtScreenPosition(new C.Cartesian2(event.clientX-rect.left,event.clientY-rect.top))},true);
  let touchStart=null;viewer.canvas.addEventListener('pointerdown',event=>{if(event.pointerType==='touch')touchStart={x:event.clientX,y:event.clientY}},true);viewer.canvas.addEventListener('pointerup',event=>{if(zonePlayMapMode||zoneEditState||event.pointerType!=='touch'||!touchStart)return;const moved=Math.hypot(event.clientX-touchStart.x,event.clientY-touchStart.y),rect=viewer.canvas.getBoundingClientRect();touchStart=null;if(moved<=12)selectTeeAtScreenPosition(new C.Cartesian2(event.clientX-rect.left,event.clientY-rect.top))},true);
  viewer.screenSpaceEventHandler.setInputAction(event=>{if(zonePlayMapMode)return;if(zoneEditState&&zoneDragStart(event))return;const picked=viewer.scene.pick(event.position),boundaryIndex=picked?.id?.boundaryHandle;if(state.mode==='boundary'&&boundaryIndex!==undefined){draggingBoundaryIndex=boundaryIndex;suppressMapClick=true;viewer.scene.screenSpaceCameraController.enableInputs=false;status(`Dra gränspunkt ${boundaryIndex+1} till rätt plats.`);return}const vertex=picked?.id?.areaVertex;if(vertex){draggingAreaVertex={...vertex};viewer.scene.screenSpaceCameraController.enableInputs=false;status(`Dra hörnpunkt ${vertex.index+1} till rätt plats.`);return}const handle=picked?.id?.axisHandle;if(!handle)return;draggingAxisPoint={...handle};viewer.scene.screenSpaceCameraController.enableInputs=false;setAxisDragStyle(true);status(handle.index===0?'Dra teeaxeln inom vald tee-box.':`Dra axelpunkt ${handle.index+1} till rätt plats.`);},C.ScreenSpaceEventType.LEFT_DOWN);
  viewer.screenSpaceEventHandler.setInputAction(event=>{if(zoneEditState&&zoneDragMove(event))return;const p=mapPoint(event.endPosition);if(!p)return;if(draggingBoundaryIndex!==null){state.boundary[draggingBoundaryIndex]=p;boundaryDraw();return}if(draggingAreaVertex){const area=state.areas.find(a=>a.id===draggingAreaVertex.areaId);if(area){area.points[draggingAreaVertex.index]=p;drawAreasAndAxis()}return}if(!draggingAxisPoint)return;state.axes[draggingAxisPoint.hole][draggingAxisPoint.index]=p;updateAxisWhileDragging();},C.ScreenSpaceEventType.MOUSE_MOVE);
  viewer.screenSpaceEventHandler.setInputAction(()=>{if(zoneEditState&&zoneDragEnd())return;if(draggingBoundaryIndex!==null){draggingBoundaryIndex=null;viewer.scene.screenSpaceCameraController.enableInputs=true;persist();boundaryDraw();drawCourseMask();status('Gränspunkten uppdaterades.');return}if(draggingAreaVertex){const area=state.areas.find(a=>a.id===draggingAreaVertex.areaId);draggingAreaVertex=null;viewer.scene.screenSpaceCameraController.enableInputs=true;updateGuideUi();persist();drawAreasAndAxis();status(`${area?.name||'Området'} uppdaterades.`);return}if(!draggingAxisPoint)return;const drag=draggingAxisPoint,axis=state.axes[drag.hole];if(drag.index===0){const tee=state.areas.find(a=>a.id===state.axisTees[drag.hole]&&a.type==='tee');status(tee&&!pointInPolygon(axis[0],tee.points)?'Teeaxeln ligger utanför vald tee-box men behåller din valda position.':'Teeaxelns placering uppdaterades.')}else status(`Axelpunkt ${drag.index+1} flyttades.`);persist();draggingAxisPoint=null;viewer.scene.screenSpaceCameraController.enableInputs=true;drawAreasAndAxis();updateGuideUi();},C.ScreenSpaceEventType.LEFT_UP);
}

for(let i=1;i<=holeCount;i++){ const b=document.createElement('button');b.className='hole-button';b.disabled=true;b.dataset.view=String(i);b.innerHTML=`<span>${i}</span><small>Hål ${i}</small>`;b.onclick=()=>selectView(String(i));$('hole-grid').appendChild(b); }
$('previous-hole').onclick=()=>{const hole=Number(state.view);if(hole>1)selectView(String(hole-1))};
$('next-hole').onclick=()=>{const hole=Number(state.view);if(hole<holeCount)selectView(String(hole+1))};
function openBuilderLogin(){
  if(!builderEntry)return;
  $('builder-lock').hidden=false;$('builder-password').value='';$('builder-lock-error').hidden=true;
  requestAnimationFrame(()=>$('builder-email').focus());
}
function homeUrl(){
  const url=new URL('valj-bana.html',location.href);
  url.search=location.search;
  for(const key of ['course','builder','compareHole'])url.searchParams.delete(key);
  return url.href;
}
async function leaveBuilder(){
  if(!cloudBuilderActive)return true;
  do{if(!await flushCloudSave())return false}while(cloudSavePending);
  cloudBuilderActive=false;
  await getFirebaseModule().then(module=>module.signOutBuilder()).catch(()=>{});
  return true;
}
$('settings-toggle').onclick=async()=>{
  const button=$('settings-toggle');button.disabled=true;
  try{if(await leaveBuilder())location.href=homeUrl()}
  finally{button.disabled=false}
};
$('hole-menu-toggle').onclick=()=>setHoleMenu(!document.body.classList.contains('hole-menu-open'));
$('map-info-toggle').onclick=()=>{const panel=$('map-info-panel'),open=panel.hidden;panel.hidden=!open;$('map-info-toggle').setAttribute('aria-expanded',String(open));$('map-info-toggle').setAttribute('aria-label',open?'Dölj kartinformation':'Visa kartinformation')};
$('builder-lock-cancel').onclick=()=>{$('builder-lock').hidden=true};
$('builder-lock-form').onsubmit=async e=>{e.preventDefault();if(!builderEntry)return;const submit=e.submitter||e.currentTarget.querySelector('[type=submit]');submit.disabled=true;$('builder-lock-error').hidden=true;try{const module=await getFirebaseModule();await module.signInBuilder($('builder-email').value.trim(),$('builder-password').value);const snapshot=await module.loadCourseConfigSnapshot(state.courseId);if(snapshot){syncPublishedVegetation(snapshot,{backup:true});cloudBaseConfig=JSON.parse(JSON.stringify(snapshot.config));cloudRevision=snapshot.revision}cloudBuilderActive=true;$('builder-lock').hidden=true;applyUiMode('builder');status('Kartbyggaren är inloggad. Ändringar slås ihop säkert med Firebase.')}catch{$('builder-lock-error').hidden=false;$('builder-password').select()}finally{submit.disabled=false}};
$('saved-view').onclick=()=>{markPlayerView(false);if(!applyHoleView(state.view))reset();drawAreasAndAxis();layoutMapLabels();status(`Överblick visas för hål ${state.view}.`);};
$('green-view').onclick=()=>{if($('green-view').getAttribute('aria-pressed')==='true'){ $('saved-view').onclick();return}if(applyGreenView(state.view)){markPlayerView(true);drawAreasAndAxis();layoutMapLabels();status(`Greenvy visas för hål ${state.view}.`)}};
$('gps-axis-toggle').onclick=toggleGpsAxis;
$('course-routing-toggle').onclick=()=>{overviewRoutingVisible=!overviewRoutingVisible;$('course-routing-toggle').setAttribute('aria-pressed',String(overviewRoutingVisible));$('course-routing-toggle').textContent=overviewRoutingVisible?'Dölj hål':'Visa hål';drawAreasAndAxis();status(overviewRoutingVisible?'Förenklad bandragning visas.':'Bandragningen är dold.')};
const visualBindings={brightness:'brightness',contrast:'contrast',saturation:'saturation',gamma:'gamma',atmosphere:'atmosphere',fairway:'fairwayOpacity',bunker:'bunkerOpacity',water:'waterOpacity'};for(const [control,key] of Object.entries(visualBindings)){const input=$(`visual-${control}`);input.oninput=()=>{state.visualSettings[key]=+input.value/100;previewDefaults=false;$('preview-original').classList.remove('active');$('preview-original').textContent='Jämför med grundvy';updateVisualOutputs();applyVisualSettings()};input.onchange=()=>persist()}
$('preview-original').onclick=()=>{previewDefaults=!previewDefaults;$('preview-original').classList.toggle('active',previewDefaults);$('preview-original').textContent=previewDefaults?'Visa justerad bild':'Jämför med grundvy';applyVisualSettings();status(previewDefaults?'Grundinställningarna visas tillfälligt.':'Dina visuella inställningar visas igen.')};
$('reset-visual').onclick=()=>{state.visualSettings={...defaultVisualSettings};previewDefaults=false;syncVisualControls();applyVisualSettings();persist();$('preview-original').classList.remove('active');$('preview-original').textContent='Jämför med grundvy';status('Bildvärden och visuella förstärkningar återställdes.')};
$('overview').onclick=()=>selectView('overview'); $('reset').onclick=()=>reset(); $('top').onclick=()=>reset(true);
$('draw-area').onclick=()=>{selectedAreaId=null;drawAreasAndAxis();updateGuideUi();startMode('area',`Klicka runt ${($('area-label').value.trim()||$('area-type').selectedOptions[0].text).toLowerCase()} för hål ${state.view}.`)};
$('place-flag').onclick=()=>startMode('flag',`Klicka på hålpositionen på greenen för hål ${state.view}.`);
$('reset-flag').onclick=()=>{delete state.flagPositions[state.view];persist();drawAreasAndAxis();updateGuideUi();status('Flaggan använder åter greenområdets mittpunkt.')};
$('finish-area').onclick=()=>{if(state.mode!=='area'||state.points.length<3)return;const fallback=`${$('area-type').selectedOptions[0].text} (Hål ${state.view})`,name=$('area-label').value.trim()||fallback,area={id:`${state.view}-${Date.now()}`,hole:+state.view,type:$('area-type').value,name,points:state.points.map(p=>p.slice())};state.areas.push(area);selectedAreaId=area.id;state.mode=null;state.points=[];clearEntities(draftEntities);persist();drawAreasAndAxis();redrawGuides();updateGuideUi();status(`${name} sparades och är markerat för redigering.`);};
$('area-type').onchange=()=>{$('area-label').placeholder=$('area-type').value==='tee'?'Exempel: Tee 40':$('area-type').value==='green'?`Exempel: Greenområde (Hål ${state.view})`:`Exempel: ${$('area-type').selectedOptions[0].text} hål ${state.view}`;};
$('undo-area').onclick=()=>{if(state.mode!=='area'||!state.points.length)return;state.points.pop();clearEntities(draftEntities);state.points.forEach((q,i)=>draftEntities.push(addMarker(q,String(i+1),'#f4d35e')));if(state.points.length>1)draftEntities.push(viewer.entities.add({polyline:{positions:C.Cartesian3.fromDegreesArray(state.points.flat()),width:3,material:C.Color.fromCssColorString('#f4d35e'),clampToGround:true}}));updateGuideUi();status('Senaste polygonpunkten togs bort.');};
$('save-area').onclick=()=>{const area=state.areas.find(a=>a.id===selectedAreaId);if(!area)return;area.type=$('area-type').value;area.name=$('area-label').value.trim()||`${$('area-type').selectedOptions[0].text} (Hål ${state.view})`;persist();drawAreasAndAxis();redrawGuides();updateGuideUi();status(`${area.name} sparades.`);};
$('remove-area').onclick=()=>{const index=state.areas.findIndex(a=>a.id===selectedAreaId);if(index<0)return;const [removed]=state.areas.splice(index,1);if(state.axisTees[state.view]===removed.id)delete state.axisTees[state.view];selectedAreaId=null;$('area-label').value='';persist();drawAreasAndAxis();redrawGuides();updateGuideUi();status(`${removed.name||'Området'} togs bort från hål ${state.view}.`);};
$('create-axis').onclick=()=>{state.axes[state.view]=axisForHole(state.view);delete state.defaultAxes[state.view];updateGuideUi();lockAxisToSelectedTee(state.view);persist();drawAreasAndAxis();redrawGuides();updateGuideUi();status(`${state.par3[state.view]?'Tre':'Fyra'} axelpunkter skapades för hål ${state.view}. Teepunkten är kopplad till vald tee-box.`);};
$('axis-kind').onchange=e=>{const hole=state.view;if(hole==='overview')return;state.par3[hole]=e.target.value==='par3';const old=state.axes[hole]||defaultAxis(),start=old[0],end=old[old.length-1],count=state.par3[hole]?3:4;state.axes[hole]=Array.from({length:count},(_,i)=>[start[0]+(end[0]-start[0])*i/(count-1),start[1]+(end[1]-start[1])*i/(count-1)]);delete state.defaultAxes[hole];lockAxisToSelectedTee(hole);persist();drawAreasAndAxis();updateGuideUi();status(state.par3[hole]?`Hål ${hole} är markerat som Par 3 med tre axelpunkter.`:`Hål ${hole} använder fyrpunkts längdaxel.`);};
$('axis-tee').onchange=e=>{state.axisTees[state.view]=e.target.value;lockAxisToSelectedTee(state.view);persist();drawAreasAndAxis();updateGuideUi();status(`Längdaxeln är nu kopplad till ${e.target.selectedOptions[0].text}.`);};
$('save-axis').onclick=()=>{const axis=state.axes[state.view];if(!axis)return;const snapshot=axis.map(p=>[Number(p[0]),Number(p[1])]);state.axes[state.view]=snapshot.map(p=>p.slice());state.defaultAxes[state.view]=snapshot.map(p=>p.slice());persist();drawAreasAndAxis();updateGuideUi();status(`Standardaxeln för hål ${state.view} sparades vid tee ${snapshot[0][0].toFixed(6)}, ${snapshot[0][1].toFixed(6)}.`);};
$('save-view').onclick=()=>{if(state.view==='overview')return;const p=viewer.camera.positionCartographic;state.holeViews[state.view]={lon:C.Math.toDegrees(p.longitude),lat:C.Math.toDegrees(p.latitude),height:p.height,heading:viewer.camera.heading,pitch:viewer.camera.pitch,roll:viewer.camera.roll};persist();status(`Aktuell kartvy sparades som standard för hål ${state.view}.`);};
async function saveStartCamera(desktop){
  if(!cloudBuilderActive||!document.body.classList.contains('builder-mode'))return;
  const key=desktop?'desktopStartView':'startView',label=desktop?'Datorns':'Mobilens';
  const output=$(desktop?'desktop-start-view-status':'start-view-status');
  const button=$(desktop?'save-desktop-start-view':'save-start-view');
  const camera=viewer.camera,p=camera.positionCartographic;
  const view={lon:C.Math.toDegrees(p.longitude),lat:C.Math.toDegrees(p.latitude),height:p.height,heading:camera.heading,pitch:camera.pitch,roll:camera.roll};
  state[key]=view;
  button.disabled=true;
  output.textContent='Sparar i Firebase…';
  try{
    persist();
    const saved=await flushCloudSave();
    output.textContent=saved?label+' startvy är sparad ✓':'Inte sparad i Firebase. Försök igen.';
  }finally{button.disabled=false}
}
$('save-start-view').onclick=()=>saveStartCamera(false);
$('save-desktop-start-view').onclick=()=>saveStartCamera(true);
$('draw-boundary').onclick=()=>{if(state.mode==='boundary'){state.mode=null;updateBoundaryUi();drawCourseMask();status(state.boundary.length>=3?'Gränsen är sparad. Du kan fortsätta senare.':'Gränsen behöver minst tre punkter.');}else startMode('boundary','Dra befintliga gula punkter eller klicka på kartan för att lägga till fler.');};
$('undo-boundary').onclick=()=>{state.boundary.pop();persist();boundaryDraw();drawCourseMask();status('Senaste gränspunkten togs bort.');};
$('clear-boundary').onclick=()=>{state.boundary=[];state.mode=null;persist();boundaryDraw();drawCourseMask();status('Banans yttergräns är rensad.');};
$('place-guide').onclick=()=>startMode('guide',`Klicka mitt på hål ${state.view} för att placera banguiden.`);
$('reposition-guide').onclick=()=>startMode('guide',`Klicka på en ny mittpunkt för hål ${state.view}.`);
$('remove-guide').onclick=()=>{delete state.guides[state.view];persist();redrawGuides();updateGuideUi();status(`Banguiden för hål ${state.view} togs bort.`);};
$('guide-size').oninput=e=>{const g=state.guides[state.view];if(!g)return;resizeGuide(g,+e.target.value);$('size-value').value=`${g.size} m`;persist();redrawGuides();};
$('guide-rotation').oninput=e=>{const g=state.guides[state.view];if(!g)return;rotateGuide(g,+e.target.value);$('rotation-value').value=`${g.rotation}°`;persist();redrawGuides();};
document.querySelectorAll('[data-move]').forEach(b=>b.onclick=()=>moveGuide(b.dataset.move));
$('edit-route').onclick=()=>startMode('route','Klicka först på tee, sedan en flygpunkt och sist på green. Avståndsstolpar skapas automatiskt.'); $('export').onclick=exportWork;
$('outlines').onchange=e=>{if(outlineSource){outlineSource.show=e.target.checked;viewer.scene.requestRender();}};
$('relief').onclick=()=>{const show=$('relief').getAttribute('aria-pressed')!=='true';$('relief').setAttribute('aria-pressed',String(show));$('relief').textContent=show?'Visa flygbild':'Visa terräng';for(let i=0;i<viewer.imageryLayers.length;i++)viewer.imageryLayers.get(i).alpha=show?0:1;viewer.scene.globe.material=show?C.Material.fromType('ElevationContour',{color:C.Color.fromCssColorString('#183e32'),spacing:2,width:1.5}):undefined;viewer.scene.globe.baseColor=C.Color.fromCssColorString('#91b399');viewer.scene.requestRender();};
$('play').onclick=()=>{if(state.playing)stop();else{state.mode=null;state.points=[];clearEntities(draftEntities);if(state.progress>=1)state.progress=0;state.playing=true;$('play').textContent='❚❚ Pausa';}};
$('progress').oninput=e=>{stop();state.progress=e.target.value/1000;applyFlight(state.progress);};
window.addEventListener('keydown',e=>{if(e.key==='Escape'&&state.mode){state.mode=null;state.points=[];clearEntities(draftEntities);updateBoundaryUi();updateGuideUi();status('Verktyget avbröts.');}});
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&state.ready&&!cloudBuilderActive){if(!stopVegetationWatch)void watchPublishedVegetation();void refreshPublishedVegetation()}});
window.addEventListener('resize',()=>{if(!viewer)return;viewer.resize();requestAnimationFrame(layoutMapLabels)});

if(navigator.modelContext?.registerTool) navigator.modelContext.registerTool({name:'select_gustavsvik_view',description:`Välj översikten eller ett av hål 1 till ${holeCount} i kartverkstaden.`,inputSchema:{type:'object',properties:{view:{type:'string',enum:['overview',...Array.from({length:holeCount},(_,i)=>String(i+1))]}},required:['view'],additionalProperties:false},execute:({view})=>({content:[{type:'text',text:JSON.stringify(selectView(view))}]} )});

applyUiMode('user');
$('start-view-status').textContent=state.startView?'Mobilvy finns lokalt':'Ingen mobilvy sparad';
$('desktop-start-view-status').textContent=state.desktopStartView?'Datorvy finns lokalt':'Ingen datorvy sparad';
boot().then(()=>{if(zonePlayMapMode)return;if(builderEntry){const url=new URL(location.href);url.searchParams.delete('builder');history.replaceState(null,'',url.href);openBuilderLogin()}else if(state.imagery)window.GvikMapGesture?.show(isTouchDevice())}).catch(e=>{console.error(e);$('error').hidden=false;$('error').textContent=e.message||'Kartan kunde inte starta.';$('status').textContent='Kunde inte starta kartan';});

$('player-controls-toggle').onclick=()=>{const panel=$('user-hole-controls'),collapsed=panel.classList.toggle('controls-collapsed'),button=$('player-controls-toggle');button.setAttribute('aria-expanded',String(!collapsed));button.setAttribute('aria-label',collapsed?'Visa tee-val':'Dölj tee-val');button.title=collapsed?'Visa tee-val':'Dölj tee-val'};
