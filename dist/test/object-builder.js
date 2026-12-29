(function(){
  const MAX_RENDERED_OBJECTS=2500;
  const isMobileDevice=()=>{const nav=globalThis.navigator||{},touch=nav.maxTouchPoints>0||window.matchMedia?.('(pointer:coarse)').matches;return /iPhone|iPad|iPod|Android/i.test(nav.userAgent||'')||touch};
  const renderLimit=()=>MAX_RENDERED_OBJECTS;
  const registry={
    deciduous:{label:'Lövträd',models:['../models/tree_deciduous_01.glb','../models/tree_deciduous_02.glb','../models/tree_deciduous_03.glb'],sprite:'../assets/lod-preview/deciduous-3.png',baseHeight:9,heightRange:[7,12],far:2200,mobileFar:600,minPixels:2,defaultColor:'#2f7f24'},
    deciduousLod:{label:'LOD-lövträd (björk)',models:['../models/tree_deciduous_01.glb'],sprite:'../assets/lod-preview/deciduous-3.png',billboardOnly:true,baseHeight:9,heightRange:[7,12],far:900,mobileFar:600,minPixels:2,defaultColor:'#6f8739'},
    conifer:{label:'Barrträd',models:['../models/tree_conifer_flo_bit_01.glb'],modelScale:.1845,baseHeight:10,heightRange:[8,14],far:2400,mobileFar:420,minPixels:2,defaultColor:'#17582b'},
    sparse:{label:'Tunt grenverk',models:['../models/tree_sparse_01.glb'],modelScale:.1359,baseHeight:10,heightRange:[8,14],far:2400,mobileFar:420,minPixels:2,defaultColor:'#5b3a28'},
    shrub:{label:'Buske',models:['../models/shrub_01.glb','../models/shrub_02.glb'],sprite:'../assets/lod-preview/shrub-wide.png',billboardOnly:true,baseHeight:1.5,heightRange:[.8,2.4],far:650,mobileFar:300,minPixels:2,defaultColor:'#3f8427'}
  };
  window.GvikAssetRegistry=registry;

  const byId=id=>document.getElementById(id);
  const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
  const number=(id,fallback)=>Number.isFinite(+byId(id).value)?+byId(id).value:fallback;
  const seedValue=()=>Math.floor(Math.random()*2147483646)+1;
  function random(seed){let value=seed|0;return()=>{value+=0x6D2B79F5;let t=value;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return((t^t>>>14)>>>0)/4294967296}}
  function inside(point,polygon){let hit=false;for(let i=0,j=polygon.length-1;i<polygon.length;j=i++){const a=polygon[i],b=polygon[j],cross=((a[1]>point[1])!==(b[1]>point[1]))&&(point[0]<(b[0]-a[0])*(point[1]-a[1])/(b[1]-a[1])+a[0]);if(cross)hit=!hit}return hit}
  function meters(a,b){const lat=(a[1]+b[1])*.5*Math.PI/180,x=(a[0]-b[0])*111320*Math.cos(lat),y=(a[1]-b[1])*111320;return Math.hypot(x,y)}
  function generated(section){
    const rng=random(section.randomSeed),polygon=section.polygon,bounds=polygon.reduce((b,p)=>[Math.min(b[0],p[0]),Math.min(b[1],p[1]),Math.max(b[2],p[0]),Math.max(b[3],p[1])],[Infinity,Infinity,-Infinity,-Infinity]),items=[],target=clamp(Math.round(section.density),1,120),spacing=clamp(section.minimumSpacing,1,30),asset=registry[section.vegetationType]||registry.deciduous,variants=section.modelVariants?.length||asset.models.length,attempts=target*80;
    for(let i=0;i<attempts&&items.length<target;i++){
      const point=[bounds[0]+rng()*(bounds[2]-bounds[0]),bounds[1]+rng()*(bounds[3]-bounds[1])];if(!inside(point,polygon)||items.some(item=>meters(item.position,point)<spacing))continue;
      const ownSeed=Math.floor(rng()*2147483646)+1,variant=Math.floor(rng()*Math.max(1,variants));items.push({position:point,rotation:section.rotationRange[0]+rng()*(section.rotationRange[1]-section.rotationRange[0]),scale:section.scaleRange[0]+rng()*(section.scaleRange[1]-section.scaleRange[0]),height:section.heightRange[0]+rng()*(section.heightRange[1]-section.heightRange[0]),variant,seed:ownSeed,asset});
    }
    return items;
  }

  window.GvikObjectBuilder={create(options){
    const {viewer,C,state,persist,status,mapPoint,terrainPosition}=options;let mode=null,points=[],selected=null,entities=[],preview=[],mobileRenderAnchor=null,mobileVegetationActive=false;const shaders=new Map();
    const clear=list=>{list.forEach(entity=>viewer.entities.remove(entity));list.length=0};
    const getValue=(entity,key)=>{const value=entity?.[key];return value?.getValue?value.getValue(C.JulianDate.now()):value};
    const cameraPoint=()=>{const p=viewer.camera?.positionCartographic;return p?[C.Math.toDegrees(p.longitude),C.Math.toDegrees(p.latitude),p.height||0]:null};
    const viewCenterPoint=()=>{try{const canvas=viewer.canvas||viewer.scene?.canvas;if(canvas&&viewer.camera?.getPickRay&&viewer.scene?.globe?.pick&&C.Cartographic?.fromCartesian){const screen=new C.Cartesian2(canvas.clientWidth/2,canvas.clientHeight/2),ray=viewer.camera.getPickRay(screen),hit=ray&&viewer.scene.globe.pick(ray,viewer.scene);if(hit){const p=C.Cartographic.fromCartesian(hit);return[C.Math.toDegrees(p.longitude),C.Math.toDegrees(p.latitude),p.height||0]}}}catch(error){}return cameraPoint()};
    const nearCamera=(item,asset)=>{if(!isMobileDevice())return true;const camera=mobileRenderAnchor||cameraPoint();if(!camera)return true;return mobileVegetationActive&&meters(item.position,camera)<=asset.mobileFar+150};
    const orientation=(point,rotation)=>C.Transforms.headingPitchRollQuaternion(terrainPosition(point,0),new C.HeadingPitchRoll(C.Math.toRadians(rotation||0),0,0));
    function foliageShader(value){const css=/^#[0-9a-f]{6}$/i.test(value||'')?value:'#2f7f24';if(shaders.has(css))return shaders.get(css);const color=C.Color.fromCssColorString(css),shader=new C.CustomShader({uniforms:{u_foliageColor:{type:C.UniformType.VEC3,value:new C.Cartesian3(color.red,color.green,color.blue)}},fragmentShaderText:`void fragmentMain(FragmentInput fsInput, inout czm_modelMaterial material){float greenMask=smoothstep(0.015,0.12,material.diffuse.g-max(material.diffuse.r,material.diffuse.b));material.diffuse=mix(material.diffuse,u_foliageColor,greenMask);}`});shaders.set(css,shader);return shader}
    function addModel(item,meta){
      const asset=registry[item.assetType||meta.assetType]||registry.deciduous,variant=clamp(Math.floor(item.variant||0),0,asset.models.length-1),position=terrainPosition(item.position,0),far=isMobileDevice()&&asset.sprite?170:isMobileDevice()?asset.mobileFar:asset.far,entity=viewer.entities.add({position,orientation:orientation(item.position,item.rotation),model:{uri:new URL(`${asset.models[variant]}?v=4`,location.href).href,scale:Math.max(.1,item.height*item.scale*(asset.modelScale||1)),minimumPixelSize:asset.minPixels,maximumScale:30,runAnimations:false,shadows:C.ShadowMode.DISABLED,distanceDisplayCondition:new C.DistanceDisplayCondition(0,far),customShader:isMobileDevice()?undefined:foliageShader(item.foliageColor||meta.foliageColor||asset.defaultColor),color:meta.selected?C.Color.fromCssColorString('#d4ee88'):C.Color.WHITE,colorBlendAmount:meta.selected ? .35 : 0}});
      if(meta.objectId){entity.addProperty('object3dId');entity.object3dId=meta.objectId}if(meta.sectionId){entity.addProperty('section3dId');entity.section3dId=meta.sectionId}entities.push(entity);
    }
    function billboardTint(value,asset){if(!value||value.toLowerCase()===asset.defaultColor.toLowerCase())return C.Color.WHITE;const chosen=C.Color.fromCssColorString(value),mix=channel=>Math.round((channel*.38+.62)*255).toString(16).padStart(2,'0');return C.Color.fromCssColorString(`#${mix(chosen.red)}${mix(chosen.green)}${mix(chosen.blue)}`)}
    const labUrl=new URL(location.href);
    const shrubLab=state.courseId==='gustavsvik'&&!labUrl.pathname.endsWith('/baseline.html')&&!labUrl.searchParams.has('zone-map');
    let airy=shrubLab&&labUrl.searchParams.get('shrubs')!=='original';
    // Central crops exclude stray leaves from neighbouring cutouts. Cesium uses a bottom-left origin.
    const shrubCrops=[[2,140,111,196,265],[4,172,102,204,290],[3,136,106,232,138]];
    function airyShrub(item,meta,far){
      const [x,y]=item.position;
      const rng=random((Math.round(x*1e6)*73856093)^Math.imul(Math.round(y*1e6),19349663));
      const [id,left,bottom,w,h]=shrubCrops[Math.floor(rng()*shrubCrops.length)];
      const size=clamp(Math.pow((item.height||1.5)*(item.scale||1)/1.5,.65),.58,1.55)*(.92+.16*rng());
      const tint=billboardTint(item.foliageColor||meta.foliageColor,registry.shrub);
      const light=.9+.1*rng();
      return {
        image:new URL('../assets/lod-preview/shrub-'+id+'.png?v=3',location.href).href,
        imageSubRegion:new C.BoundingRectangle(left,bottom,w,h),
        width:(id===3?78:65)*size,height:(id===3?43:75)*size,
        color:new C.Color(tint.red*.78*light,tint.green*.87*light,tint.blue*.94*light,1),
        scaleByDistance:new C.NearFarScalar(25,1,Math.min(far,420),.125),
        verticalOrigin:C.VerticalOrigin.BOTTOM,
        distanceDisplayCondition:new C.DistanceDisplayCondition(0,far),
        disableDepthTestDistance:0
      };
    }
    function addBillboardVisual(item,meta,asset){const far=isMobileDevice()?asset.mobileFar:asset.far,scaleFar=Math.min(far,420),singleShrubOffset=meta.objectId&&asset===registry.shrub?new C.Cartesian2(0,8):C.Cartesian2.ZERO,billboard=viewer.entities.add({position:terrainPosition(item.position,0),billboard:airy&&asset===registry.shrub?airyShrub(item,meta,far):{image:new URL(`${asset.sprite}?v=3`,location.href).href,color:billboardTint(item.foliageColor||meta.foliageColor,asset),scale:clamp(item.height*(item.scale||1)/12,.3,1),scaleByDistance:new C.NearFarScalar(25,1,scaleFar,.22),pixelOffset:singleShrubOffset,verticalOrigin:C.VerticalOrigin.BOTTOM,distanceDisplayCondition:new C.DistanceDisplayCondition(0,far),disableDepthTestDistance:Number.POSITIVE_INFINITY}});if(meta.objectId){billboard.addProperty('object3dId');billboard.object3dId=meta.objectId}if(meta.sectionId){billboard.addProperty('section3dId');billboard.section3dId=meta.sectionId}entities.push(billboard)}
    function addVisual(item,meta){const asset=registry[item.assetType||meta.assetType]||registry.deciduous;if(asset.billboardOnly||asset===registry.deciduous)addBillboardVisual(item,meta,asset);else addModel(item,meta)}
    function drawObjectHandle(object,isSelected){const height=Math.max(1,object.height*(object.scale||1)+.75),handle=viewer.entities.add({position:terrainPosition(object.position,height),point:{pixelSize:isSelected?18:11,color:C.Color.fromCssColorString(isSelected?'#ffffff':'#d4ee88'),outlineColor:C.Color.fromCssColorString('#08251f'),outlineWidth:3,disableDepthTestDistance:Number.POSITIVE_INFINITY},label:isSelected?{text:'Markerat objekt',font:'700 13px Inter',pixelOffset:new C.Cartesian2(0,-25),fillColor:C.Color.WHITE,showBackground:true,backgroundColor:C.Color.fromCssColorString('#08251f'),disableDepthTestDistance:Number.POSITIVE_INFINITY}:undefined});handle.addProperty('object3dId');handle.object3dId=object.id;entities.push(handle);if(isSelected){const ring=viewer.entities.add({position:terrainPosition(object.position,.1),ellipse:{semiMajorAxis:3,semiMinorAxis:3,material:C.Color.fromCssColorString('#d4ee88').withAlpha(.28),outline:true,outlineColor:C.Color.WHITE,heightReference:C.HeightReference.CLAMP_TO_GROUND}});ring.addProperty('object3dId');ring.object3dId=object.id;entities.push(ring)}}
    function drawSelection(section){if(!section)return;const closed=[...section.polygon,section.polygon[0]];entities.push(viewer.entities.add({polyline:{positions:C.Cartesian3.fromDegreesArray(closed.flat()),width:4,material:C.Color.fromCssColorString('#d4ee88'),clampToGround:true}}))}
    function render(){
      clear(entities);if(isMobileDevice()){const camera=cameraPoint();mobileRenderAnchor=viewCenterPoint();mobileVegetationActive=!camera||camera[2]<=570}const limit=renderLimit(),singles=state.objects3d.filter(object=>nearCamera(object,registry[object.assetType]||registry.deciduous)).slice(0,limit),sectionItems=state.vegetationSections.map(section=>{const asset=registry[section.vegetationType]||registry.deciduous;return{section,items:generated(section).filter(item=>nearCamera(item,asset))}});let remaining=Math.max(0,limit-singles.length),remainingVegetation=sectionItems.reduce((sum,entry)=>sum+entry.items.length,0);
      for(const object of singles){const isSelected=selected?.kind==='object'&&selected.id===object.id;addVisual(object,{objectId:object.id,assetType:object.assetType,foliageColor:object.foliageColor,selected:isSelected});if(document.body.classList.contains('builder-mode'))drawObjectHandle(object,isSelected)}
      for(const entry of sectionItems){const {section,items}=entry,assetType=section.vegetationType,quota=Math.min(items.length,remaining,remainingVegetation<=remaining?items.length:Math.max(remaining?1:0,Math.round(remaining*items.length/remainingVegetation)));for(let i=0;i<quota;i++){const item=items[Math.min(items.length-1,Math.floor(i*items.length/quota))];addVisual({...item,assetType},{sectionId:section.id,assetType,foliageColor:section.foliageColor,selected:selected?.kind==='section'&&selected.id===section.id})}remaining-=quota;remainingVegetation-=items.length;if(selected?.kind==='section'&&selected.id===section.id)drawSelection(section)}
      viewer.scene.requestRender();updateCount();
    }
    function updateObjectList(){const list=byId('individual-object-list'),current=selected?.kind==='object'?selected.id:'';list.innerHTML='<option value="">Välj ett objekt att redigera…</option>'+state.objects3d.map((object,index)=>`<option value="${object.id}">${index+1}. ${(registry[object.assetType]||registry.deciduous).label}</option>`).join('');list.value=current}
    function updateCount(){const singles=state.objects3d.length,sections=state.vegetationSections.length,total=state.vegetationSections.reduce((sum,s)=>sum+generated(s).length,0)+singles,limit=renderLimit(),limited=total>limit?` · visar ${limit} på denna enhet`:'';byId('object-count').textContent=`${singles} enskilda · ${sections} sektioner · ${total} objekt${limited}`;updateObjectList()}
    function updatePreview(){clear(preview);points.forEach((p,i)=>preview.push(viewer.entities.add({position:terrainPosition(p,1),point:{pixelSize:12,color:C.Color.fromCssColorString('#d4ee88'),outlineColor:C.Color.fromCssColorString('#08251f'),outlineWidth:2,disableDepthTestDistance:Number.POSITIVE_INFINITY},label:{text:String(i+1),font:'600 11px Inter',pixelOffset:new C.Cartesian2(0,-20),fillColor:C.Color.WHITE,showBackground:true,backgroundColor:C.Color.fromCssColorString('#08251f'),disableDepthTestDistance:Number.POSITIVE_INFINITY}})));if(points.length>1){const outline=points.length>2?[...points,points[0]]:points;preview.push(viewer.entities.add({polyline:{positions:C.Cartesian3.fromDegreesArray(outline.flat()),width:3,material:C.Color.fromCssColorString('#d4ee88'),clampToGround:true}}))}if(points.length>2)preview.push(viewer.entities.add({polygon:{hierarchy:C.Cartesian3.fromDegreesArray(points.flat()),material:C.Color.fromCssColorString('#d4ee88').withAlpha(.18),heightReference:C.HeightReference.CLAMP_TO_GROUND}}));viewer.scene.requestRender();byId('finish-vegetation').disabled=points.length<3;byId('undo-vegetation').disabled=!points.length}
    function sectionSettings(existing){const type=byId('vegetation-type').value,asset=registry[type];return{id:existing?.id||`vegetation-${Date.now()}`,name:byId('vegetation-name').value.trim()||`${asset.label} ${state.vegetationSections.length+1}`,polygon:existing?.polygon||points.map(p=>p.slice()),vegetationType:type,foliageColor:byId('vegetation-color').value||asset.defaultColor,density:clamp(number('vegetation-density',30),1,120),minimumSpacing:clamp(number('vegetation-spacing',4),1,30),scaleRange:[Math.max(.2,1-number('vegetation-variation',30)/100),1+number('vegetation-variation',30)/100],heightRange:[Math.max(.2,number('vegetation-height-min',asset.heightRange[0])),Math.max(.3,number('vegetation-height-max',asset.heightRange[1]))],rotationRange:[0,360],modelVariants:asset.models.slice(),randomSeed:existing?.randomSeed||seedValue()}}
    function select(kind,id){selected={kind,id};const object=kind==='object'?state.objects3d.find(x=>x.id===id):null,section=kind==='section'?state.vegetationSections.find(x=>x.id===id):null;byId('object-selection').hidden=false;byId('selected-object-fields').hidden=!object;byId('selected-section-fields').hidden=!section;if(object){const asset=registry[object.assetType]||registry.deciduous;byId('selected-title').textContent=asset.label;byId('selected-rotation').value=object.rotation;byId('selected-scale').value=object.scale;byId('selected-height').value=object.height;byId('selected-foliage-color').value=object.foliageColor||asset.defaultColor}if(section){const asset=registry[section.vegetationType]||registry.deciduous;byId('selected-title').textContent=section.name;byId('vegetation-type').value=section.vegetationType;byId('vegetation-name').value=section.name;byId('vegetation-color').value=section.foliageColor||asset.defaultColor;byId('vegetation-density').value=section.density;byId('vegetation-spacing').value=section.minimumSpacing;byId('vegetation-variation').value=Math.round((section.scaleRange[1]-1)*100);byId('vegetation-height-min').value=section.heightRange[0];byId('vegetation-height-max').value=section.heightRange[1];updateRangeValues()}render()}
    function deselect(){selected=null;byId('object-selection').hidden=true;render()}
    function start(next,message){mode=next;points=[];updatePreview();status(message)}
    function finishSection(){if(points.length<3)return;const redraw=mode==='section-redraw'&&selected?.kind==='section',existing=redraw?state.vegetationSections.find(s=>s.id===selected.id):null;if(redraw){existing.polygon=points.map(p=>p.slice());persist();status(`${existing.name} fick en ny gräns. Fördelningen ändras först när du väljer Regenerera.`);mode=null;points=[];clear(preview);render();return}const section=sectionSettings();state.vegetationSections.push(section);mode=null;points=[];clear(preview);persist();select('section',section.id);status(`${section.name} skapades med ${generated(section).length} objekt.`)}
    function syncSingleDefaults(){const asset=registry[byId('object-type').value];byId('single-height').value=asset.baseHeight}
    function syncVegetationDefaults(){const asset=registry[byId('vegetation-type').value];byId('vegetation-height-min').value=asset.heightRange[0];byId('vegetation-height-max').value=asset.heightRange[1];byId('vegetation-color').value=asset.defaultColor}
    function updateRangeValues(){byId('vegetation-density-value').value=`${byId('vegetation-density').value} objekt`;byId('vegetation-spacing-value').value=`${byId('vegetation-spacing').value} m`;byId('vegetation-variation-value').value=`±${byId('vegetation-variation').value} %`}
    byId('object-type').onchange=syncSingleDefaults;byId('vegetation-type').onchange=syncVegetationDefaults;byId('individual-object-list').onchange=e=>e.target.value?select('object',e.target.value):deselect();
    for(const id of ['vegetation-density','vegetation-spacing','vegetation-variation'])byId(id).addEventListener('input',updateRangeValues);
    byId('place-single-object').onclick=()=>start('single','Klicka på kartan där objektet ska placeras.');
    byId('draw-vegetation').onclick=()=>start('section','Klicka runt vegetationsområdet och välj sedan Slutför område.');
    byId('finish-vegetation').onclick=finishSection;byId('undo-vegetation').onclick=()=>{points.pop();updatePreview()};
    byId('selected-rotation').oninput=e=>{const object=state.objects3d.find(x=>x.id===selected?.id);if(object){object.rotation=+e.target.value;render()}};
    byId('selected-scale').oninput=e=>{const object=state.objects3d.find(x=>x.id===selected?.id);if(object){object.scale=+e.target.value;render()}};
    byId('selected-height').oninput=e=>{const object=state.objects3d.find(x=>x.id===selected?.id);if(object){object.height=+e.target.value;render()}};
    byId('selected-foliage-color').oninput=e=>{const object=state.objects3d.find(x=>x.id===selected?.id);if(object){object.foliageColor=e.target.value;render()}};
    for(const id of ['selected-rotation','selected-scale','selected-height','selected-foliage-color'])byId(id).onchange=()=>persist();
    byId('move-selected-object').onclick=()=>{if(selected?.kind==='object')start('move-object','Klicka på objektets nya position.')};
    byId('save-section-settings').onclick=()=>{const index=state.vegetationSections.findIndex(s=>s.id===selected?.id);if(index<0)return;const old=state.vegetationSections[index],next=sectionSettings(old);next.polygon=old.polygon;next.randomSeed=old.randomSeed;state.vegetationSections[index]=next;persist();render();status('Sektionens inställningar sparades. Välj Regenerera för en ny fördelning.')};
    byId('regenerate-section').onclick=()=>{const index=state.vegetationSections.findIndex(s=>s.id===selected?.id);if(index<0)return;const old=state.vegetationSections[index],next=sectionSettings(old);next.polygon=old.polygon;next.randomSeed=seedValue();state.vegetationSections[index]=next;persist();render();status(`${next.name} regenererades med ${registry[next.vegetationType].label.toLowerCase()}.`)};
    byId('redraw-section').onclick=()=>{if(selected?.kind==='section')start('section-redraw','Rita sektionens nya gräns och välj Slutför område.')};
    byId('delete-selected-object').onclick=()=>{if(!selected)return;if(selected.kind==='object')state.objects3d=state.objects3d.filter(x=>x.id!==selected.id);else state.vegetationSections=state.vegetationSections.filter(x=>x.id!==selected.id);persist();deselect();status('3D-objektet togs bort.')};
    const comparison=byId('lab-values');
    if(shrubLab&&comparison){
      const toggle=document.createElement('button');
      toggle.type='button';toggle.id='lab-shrubs';
      toggle.style.cssText='margin-top:5px;border:1px solid #ffffff50;border-radius:9px;justify-content:center';
      const label=()=>{toggle.textContent=airy?'Visa originalbuskar':'Visa luftiga buskar'};
      toggle.onclick=()=>{
        airy=!airy;label();render();
        const url=new URL(location.href);
        url.searchParams.set('shrubs',airy?'airy':'original');
        history.replaceState(history.state,'',url);
      };
      label();comparison.append(toggle);
    }
    syncSingleDefaults();syncVegetationDefaults();updateRangeValues();render();if(isMobileDevice()&&viewer.camera?.moveEnd?.addEventListener)viewer.camera.moveEnd.addEventListener(()=>{const camera=cameraPoint(),current=viewCenterPoint(),active=!camera||camera[2]<=570;if(!current||!mobileRenderAnchor||active!==mobileVegetationActive||(active&&meters(current,mobileRenderAnchor)>=150))render()});byId('object-panel').dataset.ready='true';
    return{render,setBuilderMode(builder){if(!builder){mode=null;points=[];clear(preview);selected=null;byId('object-selection').hidden=true;render()}},handleMapClick(click){if(!document.body.classList.contains('builder-mode'))return false;const point=mapPoint(click.position);if(mode==='single'&&point){const type=byId('object-type').value,asset=registry[type],object={id:`object-${Date.now()}`,assetType:type,position:point,rotation:0,scale:1,height:number('single-height',asset.baseHeight),foliageColor:byId('vegetation-color').value||asset.defaultColor,variant:Math.floor(Math.random()*asset.models.length),seed:seedValue()};state.objects3d.push(object);mode=null;persist();select('object',object.id);status(`${asset.label} placerades.`);return true}if((mode==='section'||mode==='section-redraw')&&point){points.push(point);updatePreview();return true}if(mode==='move-object'&&point){const object=state.objects3d.find(x=>x.id===selected?.id);if(object){object.position=point;mode=null;persist();render();status('Objektets position uppdaterades.')}return true}if(mode)return true;const picked=viewer.scene.pick(click.position)?.id,objectId=getValue(picked,'object3dId'),sectionId=getValue(picked,'section3dId');if(objectId){select('object',objectId);return true}if(sectionId){select('section',sectionId);return true}return false}};
  }};
})();
