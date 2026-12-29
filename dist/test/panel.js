(() => {
  const panel = document.createElement('div');
  panel.id = 'lab-panel';
  panel.setAttribute('role','region');
  panel.setAttribute('aria-label','Prestanda i testmiljön');
  panel.innerHTML = `
    <button id="lab-toggle" aria-expanded="false" aria-controls="lab-values">
      <strong>TEST</strong><span id="lab-rate">Laddar…</span><span id="lab-arrow" aria-hidden="true">+</span>
    </button>
    <div id="lab-values" hidden>
      <div>Cesium <b id="lab-version"></b></div>
      <div>Kartstart <b id="lab-start">…</b></div>
      <div id="lab-memory">JS-minne <b id="lab-heap"></b></div>
      <div id="lab-photo-row">Karta <b id="lab-photo"></b></div>
      <button id="lab-photo-toggle" style="border:1px solid #ffffff50;border-radius:9px;justify-content:center"></button>
      <button id="lab-region" style="margin-top:5px;border:1px solid #ffffff50;border-radius:9px;justify-content:center"></button>
      <div id="lab-color-row" hidden>Gräsfärg <b id="lab-color">Laddar…</b></div>
      <button id="lab-color-toggle" hidden disabled style="border:1px solid #ffffff50;border-radius:9px;justify-content:center">Jämför färger</button>
      <button id="lab-texture" hidden style="margin-top:5px;border:1px solid #ffffff50;border-radius:9px;justify-content:center"></button>
      <button id="lab-switch"></button>
    </div>`;
  document.body.append(panel);
  const el = key => panel.querySelector('#lab-'+key);
  const baseline = location.pathname.endsWith('/baseline.html');
  const current = new URL(location.href);
  const supported = ['gustavsvik','pay-and-play'].includes(current.searchParams.get('course') || (typeof courseMeta==='undefined'?'':courseMeta.id));
  const mosjo=(current.searchParams.get('course') || (typeof courseMeta==='undefined'?'':courseMeta.id))==='mosjobanan';
  el('color-row').hidden=el('color-toggle').hidden=!mosjo;
  const full = current.searchParams.get('photo')==='full';
  el('photo-row').hidden = el('photo-toggle').hidden = !supported;
  el('photo').textContent = full ? 'Full upplösning' : 'Halv upplösning';
  el('photo-toggle').textContent = full ? 'Testa halv upplösning' : 'Visa full upplösning';
  el('photo-toggle').onclick = () => {
    const next = new URL(location.href);
    next.searchParams.set('photo', full ? 'lite' : 'full');
    if (typeof state !== 'undefined' && Number(state.view)) next.searchParams.set('compareHole',state.view);
    else next.searchParams.delete('compareHole');
    location.assign(next.href);
  };
  const limited = current.searchParams.get('region')!=='all';
  el('region').hidden = !supported || full;
  el('region').textContent = limited ? 'Visa detaljer överallt' : 'Begränsa till banan';
  if(supported && !full) el('photo').textContent = limited ? 'Halv · banområde' : 'Halv · hela kartan';
  el('region').onclick = () => {
    const next = new URL(location.href);
    next.searchParams.set('region',limited?'all':'course');
    if (typeof state !== 'undefined' && Number(state.view)) next.searchParams.set('compareHole',state.view);
    else next.searchParams.delete('compareHole');
    location.assign(next.href);
  };
  const actual = window.Cesium?.VERSION;
  el('version').textContent = actual || 'Saknas';
  el('switch').textContent = 'Byt till '+(baseline ? '1.148.1' : '1.133.0');
  el('switch').onclick = () => {
    const next = new URL(baseline ? './' : 'baseline.html', location.href);
    next.search = location.search;
    if (typeof state !== 'undefined' && Number(state.view)) next.searchParams.set('compareHole',state.view);
    else next.searchParams.delete('compareHole');
    location.assign(next.href);
  };
  el('toggle').onclick = () => {
    const closed = el('values').hidden = !el('values').hidden;
    el('arrow').textContent = closed ? '+' : '−';
    el('toggle').setAttribute('aria-expanded',String(!closed));
  };
  const measureHeap = () => {
    const used = performance.memory?.usedJSHeapSize;
    el('memory').hidden = !Number.isFinite(used);
    if (!el('memory').hidden) el('heap').textContent = Math.round(used/1048576)+' MiB';
  };
  measureHeap();
  if (!actual) {
    el('rate').textContent = 'Motorfel';
    return;
  }
  function attach() {
    const scene = viewer.scene;
    const frames = [];
    let loaded = false;
    // Count only frames Cesium actually drew. Do not trigger renders to measure FPS.
    scene.postRender.addEventListener(() => {
      const now = performance.now();
      if (!loaded && state.imagery && scene.globe.tilesLoaded) {
        loaded = true;
        el('start').textContent = (now/1000).toFixed(2).replace('.',',')+' s';
      }
      if (now - frames.at(-1) > 500) frames.length = 0;
      frames.push(now);
      while (frames[0] < now-1000) frames.shift();
    });
    if (!state.imagery) el('start').textContent = 'Kartfel';
    scene.renderError.addEventListener(() => { el('start').textContent = 'Renderingsfel'; });
    setInterval(() => {
      if (document.hidden) return;
      const last = frames.at(-1);
      const duration = last-frames[0];
      const idle = !frames.length || performance.now()-last > 500;
      const rate = idle ? 'Vila' : duration >= 150
        ? Math.round((frames.length-1)*1000/duration)+' FPS' : 'Mäter…';
      if (el('rate').textContent !== rate) el('rate').textContent = rate;
      if (!el('values').hidden) measureHeap();
    }, 350);
  }
  if (typeof state !== 'undefined' && state.ready) attach();
  else {
    const slow=setTimeout(()=>{if(!state.ready&&el('rate').textContent==='Laddar…')el('rate').textContent='Väntar på kartan'},15000);
    window.addEventListener('lab-ready',()=>{clearTimeout(slow);attach()},{once:true});
  }
})();
