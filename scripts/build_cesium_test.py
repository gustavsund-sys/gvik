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
html = re.sub(r'<!-- tee-notifications-start -->.*?<!-- tee-notifications-end -->','',html,flags=re.S)
html = re.sub(r'<!-- zone-admin-start -->.*?<!-- zone-admin-end -->','',html,flags=re.S)
html = re.sub(r'<script type="module">if\(!new URLSearchParams.*?member-bridge.*?</script>', '', html)
html = replace(html,"!url.searchParams.has('test')&&","")
html = replace(html,'<head>','<head>\n  <meta name="robots" content="noindex"><link rel="stylesheet" href="panel.css?v=2">')
html = replace(html,'<title>', '<title>TEST · ')
for name in ['map-gesture.css','map-gesture.js','style.css','score.css','tutorial.css','local-terrain.js','courses.js','building-sites.js','score-engine.js','assets/']:
    html = replace(html,'="'+name,'="../'+name)
html = replace(html,'</head>', '<script src="panel.js?v=6" defer></script></head>')
# Home navigation stays enabled in the lab, but never opens the builder.
# Keep both test versions pinned even if production is rolled back.
html = replace(html,'app.js?v=', 'app.js?v=lite8-')
versions = re.findall(r'cesium@(\d+\.\d+\.\d+)/',html)
if len(versions)!=2 or versions[0]!=versions[1]:
    raise ValueError('Expected matching Cesium JS and CSS versions')
for page,version in [('baseline.html','1.133.0'),('index.html','1.148.1')]:
    write(page,html.replace('cesium@'+versions[0]+'/', 'cesium@'+version+'/'))
chooser = replace(read('valj-bana.html'),'src="assets/','src="../assets/')
chooser = replace(chooser,'href="assets/','href="../assets/')
chooser = replace(chooser,'href="tee-brand.css','href="../tee-brand.css')
chooser = re.sub(r'<!-- tee-notifications-start -->.*?<!-- tee-notifications-end -->','',chooser,flags=re.S)
chooser = replace(chooser,'const labMode=false;', 'const labMode=true;')
chooser = replace(chooser,'src="score-engine.js','src="../score-engine.js')
chooser = replace(chooser,'<head>', '<head><meta name="robots" content="noindex">')
chooser = replace(chooser,'<h1>Välj bana</h1>', '''<h1>Välj bana</h1>
    <p style="text-align:center;color:#285642">TEST · Cesium 1.148.1</p>
    <p style="text-align:center">Testrundor sparas bara i den här webbläsaren. Du kan byta motor direkt på kartan.</p>''')
chooser = re.sub(r'<!-- builder-entry-start -->.*?<!-- builder-entry-end -->', '', chooser, flags=re.S)
chooser = re.sub(r'<!-- join-start -->.*?<!-- join-end -->|// join-start.*?// join-end', '', chooser, flags=re.S)
chooser = re.sub(r'<!-- member-start -->.*?<!-- member-end -->', '', chooser, flags=re.S)
chooser = re.sub(r'<!-- zone-promo-start -->.*?<!-- zone-promo-end -->', '', chooser, flags=re.S)
chooser = re.sub(r'<!-- zone-dot-start -->.*?<!-- zone-dot-end -->|<!-- home-zone-events-start -->.*?<!-- home-zone-events-end -->', '', chooser, flags=re.S)
write('valj-bana.html',chooser)

# Load only public course records. No Firebase Auth, round endpoints or write imports.
firebase = read('firebase-data.js').split('export async function signInBuilder')[0]
firebase = re.sub(r'^.*(?:firebase-auth|config-merge|getAuth|builderUid).*\n','',firebase,flags=re.M)
firebase = replace(firebase,', runTransaction, serverTimestamp','')
firebase = replace(firebase,'\n});',"\n}, 'cesium-test');")
write('courses-readonly.js',firebase)

app=read('app.js')
app=replace(app,'./gps-measure.js','../gps-measure.js')
app=replace(app,"const builderEntry = query.get('builder')==='1'&&!query.has('test');", 'const builderEntry = false;')
app=replace(app,"query.has('test') ? sessionStorage : localStorage", """{
  getItem: key => localStorage.getItem('gvik-lab:'+key),
  setItem: (key,value) => localStorage.setItem('gvik-lab:'+key,value)
}""")
app=replace(app,"localStorage.getItem('gvik-selected-course')","store.getItem('gvik-selected-course')")
app=replace(app,"localStorage.setItem('gvik-selected-course'","store.setItem('gvik-selected-course'")
app=replace(app,"next.searchParams.set('course',courseId)","next.searchParams.delete('compareHole');next.searchParams.set('course',courseId)")
app=replace(app,'./firebase-data.js?v=8','./courses-readonly.js?v=1')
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
app=section(app,'async function saveStartCamera(', "$('save-desktop-start-view').onclick=()=>saveStartCamera(true);", '')
app=replace(app,"$('save-desktop-start-view').onclick=()=>saveStartCamera(true);",'')
app=section(app,'async function flushCloudSave()', 'function persist()', 'function scheduleCloudSave(){}\n')
# Production defaults to course loading. Keep the two comparison controls in the lab.
app=replace(app,"const lite=!builderEntry &&", "const lite=query.get('photo')!=='full' &&")
app=replace(app,'payPlayCrop=lite?', "payPlayCrop=lite && query.get('region')!=='all'?")
app=replace(app,'if(!builderEntry && (lite || cropped) && matchesGrid', "if(!builderEntry && (lite || cropped) && query.get('region')!=='all' && matchesGrid")
for name in ['lite-turf.js','lite-detail.js']:
    write(name,read(name))
# Share the production Mosjö renderer. Only the lab can disable the grade or texture.
for name in ['mosjo-turf.js','mosjo-color.js']:
    write(name,read(name))
app=replace(app,'enabled:true,texture:true,grade:naturalGrass',
    "enabled:query.get('color')!=='current',texture:query.get('texture')!=='off',grade:naturalGrass")
app=replace(app,'      summerActive=true;',"""      summerActive=true;
      if(profile){
        const button=$('lab-color-toggle'),label=$('lab-color'),texture=$('lab-texture');
        if(button&&label){
          const update=()=>{
            texture.hidden=!profile.enabled;
            texture.textContent=profile.texture?'Visa utan genererat gräs':'Visa genererat gräs';
            label.textContent=profile.enabled?'Natur':'Ordinarie';
            button.textContent=profile.enabled?'Visa ordinarie färger':'Visa naturfärger';
          };
          update();
          button.disabled=false;
          button.onclick=()=>{profile.enabled=!profile.enabled;redraw()};
          texture.onclick=()=>{profile.texture=!profile.texture;redraw()};
          const redraw=()=>{
            const old=orthophotoLayer;
            orthophotoLayer=buildLayer();
            viewer.imageryLayers.remove(old);
            applyVisualSettings();
            viewer.scene.requestRender();
            update();
            const url=new URL(location.href);
            url.searchParams.set('color',profile.enabled?'natural':'current');
            url.searchParams.set('texture',profile.texture?'on':'off');
            history.replaceState(null,'',url.href);
          };
        }
      }""")
write('app.js',app)
write('object-builder.js',read('object-builder.js').replace("'models/","'../models/").replace("'assets/","'../assets/"))
write('buildings.js',replace(read('buildings.js'),"'models/","'../models/"))
write('tutorial.js',replace(read('tutorial.js'),'localStorage.', 'store.'))

score=replace(read('score-ui.js'),"const openKey=key+'-open'","const openKey='gvik-lab:'+key+'-open'")
score=section(score,'  const local=', '  let cache=', '  const local=store;\n')
score=section(score,'  const api=', '  function persist()', '')
score=section(score,'  const refreshButton=', '  function markDirty(', """  function syncLabel(){return storageOK?'Testrond · Sparad i den här webbläsaren':'Lokal lagring kunde inte sparas'}
  const refreshButton=()=>'';
  function sync(){}
  function refreshRound(){}
""")
score=section(score,"      body+='<form id=\"score-load", '      const rounds=',"      body+='<p>Testrundor sparas bara i den här webbläsaren.</p>';\n")
score=section(score,"    }else if(ev.target.id==='score-load')","  });\n  content.addEventListener('click'",'    }\n')
score=section(score,"      const confirmed=chosen", "    }else if(panel==='hole'", """      body='<h2>Testrond</h2><p>'+syncLabel(e)+'</p>'+action('resume','Till rundan');
""")
score=replace(score,"htmButton('code','Visa rundkod')","''")
score=replace(score,"  window.addEventListener('online',sync);window.addEventListener('focus',sync);setInterval(sync,30000);","")
write('score-ui.js',score)
