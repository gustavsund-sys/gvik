"""Rebuild the standalone /test/ snapshot from dist. No production files are changed."""
from pathlib import Path
import re

root = Path(__file__).resolve().parents[1] / 'dist'
out = root / 'test'
out.mkdir(exist_ok=True)
def read(name):
    return (root/name).read_text()
def write(name, data):
    (out/name).write_text(data)
def replace(s,old,new):
    if old not in s:
        raise ValueError(f'Update test generator for {old!r}')
    return s.replace(old,new)
def section(s,start,end,new):
    i=s.index(start)
    return s[:i]+new+s[s.index(end,i):]

# Keep external assets shared. Scripts using location.href need explicit parent URLs.
html = read('index.html')
html = replace(html,"!url.searchParams.has('test')&&","")
html = replace(html,'<head>','<head>\n  <meta name="robots" content="noindex"><link rel="stylesheet" href="panel.css?v=2">')
html = replace(html,'<title>', '<title>TEST · ')
for name in ['map-gesture.css','map-gesture.js','style.css','score.css','tutorial.css','local-terrain.js','courses.js','building-sites.js','score-engine.js','assets/']:
    html = replace(html,'="'+name,'="../'+name)
html = replace(html,'</head>', '<script src="panel.js?v=4" defer></script></head>')
# Home navigation stays enabled in the lab, but never opens the builder.
# Keep both test versions pinned even if production is rolled back.
html = replace(html,'app.js?v=', 'app.js?v=lite3-')
versions = re.findall(r'cesium@(\d+\.\d+\.\d+)/',html)
if len(versions)!=2 or versions[0]!=versions[1]:
    raise ValueError('Expected matching Cesium JS and CSS versions')
for page,version in [('baseline.html','1.133.0'),('index.html','1.148.1')]:
    write(page,html.replace('cesium@'+versions[0]+'/', 'cesium@'+version+'/'))
chooser = replace(read('valj-bana.html'),'src="assets/','src="../assets/')
chooser = replace(chooser,'<head>', '<head><meta name="robots" content="noindex">')
chooser = replace(chooser,'<h1>Välj bana</h1>', '''<h1>Välj bana</h1>
    <p style="text-align:center;color:#dbef99">TEST · Cesium 1.148.1</p>
    <p style="text-align:center">Testrundor sparas bara i den här webbläsaren. Du kan byta motor direkt på kartan.</p>''')
chooser = re.sub(r'<!-- builder-entry-start -->.*?<!-- builder-entry-end -->', '', chooser, flags=re.S)
write('valj-bana.html',chooser)

# Load only public course records. No Firebase Auth, round endpoints or write imports.
firebase = read('firebase-data.js').split('export async function signInBuilder')[0]
firebase = re.sub(r'^.*(?:firebase-auth|config-merge|getAuth|builderUid).*\n','',firebase,flags=re.M)
firebase = replace(firebase,', runTransaction, serverTimestamp','')
firebase = replace(firebase,'\n});',"\n}, 'cesium-test');")
write('courses-readonly.js',firebase)

app=read('app.js')
app=replace(app,"const builderEntry = query.get('builder')==='1'&&!query.has('test');", 'const builderEntry = false;')
app=replace(app,"query.has('test') ? sessionStorage : localStorage", """{
  getItem: key => localStorage.getItem('gvik-lab:'+key),
  setItem: (key,value) => localStorage.setItem('gvik-lab:'+key,value)
}""")
app=replace(app,"localStorage.getItem('gvik-selected-course')","store.getItem('gvik-selected-course')")
app=replace(app,"localStorage.setItem('gvik-selected-course'","store.setItem('gvik-selected-course'")
app=replace(app,"next.searchParams.set('course',courseId)","next.searchParams.delete('compareHole');next.searchParams.set('course',courseId)")
app=replace(app,'./firebase-data.js?v=7','./courses-readonly.js?v=1')
app=replace(app,'${courseMeta.imagery}/','../${courseMeta.imagery}/')
for path in ['editor-defaults.json','models/','guides/','assets/','course.geojson','./pay-play']:
    app=replace(app,path,'../'+path.removeprefix('./'))
app=replace(app,"courseMeta.terrainPath||'terrain'","'../'+(courseMeta.terrainPath||'terrain')")
app=replace(app,'state.ready=true;',"""state.ready=true;
  const comparisonHole=query.get('compareHole');
  if(comparisonHole && validHole(comparisonHole))selectView(comparisonHole);
  window.dispatchEvent(new Event('lab-ready'));""")
app=section(app,'function openBuilderLogin()', "$('hole-menu-toggle').onclick=", "function openBuilderLogin(){}\nasync function leaveBuilder(){return true}\n$('settings-toggle').onclick=()=>{const url=new URL('valj-bana.html',location.href);url.search=location.search;for(const key of ['course','builder','compareHole'])url.searchParams.delete(key);location.href=url.href};\n")
app=section(app,"$('builder-lock-form').onsubmit=", "$('saved-view').onclick=", "$('builder-lock-form').onsubmit=e=>e.preventDefault();\n")
app=section(app,'async function flushCloudSave()', 'function persist()', 'function scheduleCloudSave(){}\n')
# Keep the world grid unchanged. Only cap the downloaded photo pyramid.
app=replace(app,'  const options={url:`../${courseMeta.imagery}', '''  const lite=['gustavsvik','pay-and-play'].includes(courseMeta.id) && query.get('photo')!=='full' && m.maximumLevel===4;
  const options={url:`../${courseMeta.imagery}''')
app=replace(app,'maximumLevel:m.maximumLevel,','maximumLevel:lite?3:m.maximumLevel,')
app=replace(app,"import('../pay-play.js?v=13')","import(lite?'./lite-turf.js?v=2':'../pay-play.js?v=13')")
app=replace(app,"import('../pay-play-detail.js?v=9')","import(lite?'./lite-detail.js?v=1':'../pay-play-detail.js?v=9')")
# In the lightweight test, run 2x surface synthesis on level 3.
turf=replace(read('pay-play.js'),'detail && scale===2','detail && scale===1')
# Parent tiles used by the region filter need top-down pixels even off the turf.
turf=replace(turf,'provider.requestImage=(x,y,z,request)=>','provider.requestImage=(x,y,z,request,topDown=false)=>')
turf=replace(turf,'if(!draw)return original','if(!draw && !topDown)return original')
turf=replace(turf,'try {return draw(image)}','try {return draw?draw(image):image}')
region=(Path(__file__).parent/'lab_photo_region.js').read_text()
app=replace(app,'async function loadOrthophoto(){',region+'\nasync function loadOrthophoto(){')
app=replace(app,'  const addLayer=provider=>{', '''  const addLayer=(provider,summer=false)=>{
    if(lite && matchesGrid && m.tileSize===512 && query.get('region')!=='all')
      limitLabPhotoRegion(provider,courseMeta.id,C,options,summer);''')
app=replace(app,'return addLayer(provider);','return addLayer(provider,true);')
app=replace(app,'  const addLayer=(provider,summer=false)=>{','''  labPayCrop=labPayBounds(courseMeta.id,query,state.boundary.length>=3?state.boundary:state.areas.flatMap(a=>a.points||[]),m.bounds);
  if(labPayCrop){
    orthophotoBounds=labPayCrop;
    options.rectangle=C.Rectangle.fromDegrees(...labPayCrop);
    viewer.scene.globe.cartographicLimitRectangle=options.rectangle;
    if(state.view==='overview')reset();
  }
  const addLayer=(provider,summer=false)=>{''')
app=replace(app,'cartographicLimitRectangle=rectangle;', 'cartographicLimitRectangle=options.rectangle;')
app=replace(app,"if(state.view==='overview'&&!top&&startView)", """if(state.view==='overview'&&labPayCrop){frameLabPay(top?null:startView);$('time').textContent='0:00 / 0:24';return}
  if(state.view==='overview'&&!top&&startView)""")
write('lite-turf.js',turf)
detail=read('pay-play-detail.js')
# Apply rake shading once, at output resolution in original map coordinates.
detail=replace(detail,'const relief=scale===1 ? rake(2*(x0+(i/4)%w+.5),2*(y0+Math.floor(i/stride)+.5),scale) : 0;', 'const relief=0;')
detail=replace(detail,'rake((tx+.5)/2,(ty+.5)/2,2)','rake(tx+.5,ty+.5,2)')
write('lite-detail.js',detail)
write('app.js',app)
write('object-builder.js',read('object-builder.js').replace("'models/","'../models/").replace("'assets/","'../assets/"))
write('buildings.js',replace(read('buildings.js'),"'models/","'../models/"))
write('tutorial.js',replace(read('tutorial.js'),'localStorage.', 'store.'))

score=read('score-ui.js')
score=section(score,'  const local=', '  let cache=', '  const local=store;\n')
score=section(score,'  const api=', '  function persist()', '')
score=section(score,'  function syncLabel(', '  function markDirty(', """  function syncLabel(){return storageOK?'Testrond · Sparad i den här webbläsaren':'Lokal lagring kunde inte sparas'}
  function sync(){}
""")
score=section(score,"      body+='<form id=\"score-load", '      const rounds=',"      body+='<p>Testrundor sparas bara i den här webbläsaren.</p>';\n")
score=section(score,"    }else if(ev.target.id==='score-load')","  });\n  content.addEventListener('click'",'    }\n')
score=section(score,"      const confirmed=chosen", "    }else if(panel==='hole'", """      body='<h2>Testrond</h2><p>'+syncLabel(e)+'</p>'+action('resume','Till rundan');
""")
score=replace(score,"htmButton('code','Visa rundkod')","''")
score=replace(score,"  window.addEventListener('online',sync);window.addEventListener('focus',sync);setInterval(sync,30000);","")
write('score-ui.js',score)
