(() => {
  const map = document.getElementById('map');
  if (!map) return;
  let dismissed = false, hint = null;
  const events = ['pointerdown','touchstart','mousedown','click','wheel','keydown'];
  function dismiss() {
    dismissed = true;
    hint?.remove();
    hint = null;
    for (const type of events) map.removeEventListener(type,dismiss,true);
  }
  for (const type of events) map.addEventListener(type,dismiss,{capture:true,passive:true});
  window.GvikMapGesture = {
    show(touch) {
      if (dismissed || hint) return;
      hint = document.createElement('div');
      hint.className = 'map-gesture';
      hint.setAttribute('role','note');
      const horizontal = '<path d="M24 13H7m5-5-5 5 5 5M70 13h17m-5-5 5 5-5 5" stroke="#d8ed9c" stroke-width="2"/>';
      const vertical = '<path d="M78 20V6m-5 5 5-5 5 5M78 32v14m-5-5 5 5 5-5" stroke="#d8ed9c" stroke-width="2"/>';
      const svg = content => `<svg viewBox="0 0 94 53" aria-hidden="true" fill="none" stroke-linecap="round" stroke-linejoin="round">${content}</svg>`;
      function mouse(mode){
        const selected = mode==='move'
          ? '<path d="M35 21v-3c0-7 5-12 11-12v15Z" fill="#d8ed9c" stroke="none"/>'
          : mode==='angle'
            ? '<path d="M59 21v-3c0-7-5-12-11-12v15Z" fill="#d8ed9c" stroke="none"/>'
            : '';
        return `<g class="gesture-${mode}" stroke="#eff5ed" stroke-width="1.8">
          <rect x="34" y="5" width="26" height="42" rx="13" fill="#1e4a3e"/>
          ${selected}
          <path d="M47 6v16M35 22h24"/>
          ${mode==='zoom' ? '<rect x="44" y="9" width="6" height="10" rx="3" fill="#d8ed9c" stroke="#123b31"/><path class="gesture-wheel" d="M47 11v3" stroke="#123b31" stroke-width="1.7"/>' : '<path d="M47 10v5" stroke="#123b31" stroke-width="2.6"/>'}
        </g>`;
      }
      if(touch){
        hint.innerHTML = svg(horizontal+`<g class="gesture-device" stroke="#eff5ed" stroke-width="1.8">
          <circle cx="45" cy="12" r="10" stroke="#d8ed9c" opacity=".55"/>
          <path d="M41 25V12a4 4 0 0 1 8 0v12l2-2a3.5 3.5 0 0 1 5 1l2-1a3.5 3.5 0 0 1 5 3v1a3.5 3.5 0 0 1 6 3v7c0 8-5 13-13 13h-4c-6 0-11-3-15-9l-6-8a4 4 0 0 1 6-5l4 4" fill="#1e4a3e"/>
        </g>`)+ '<span>Dra med fingret</span>';
      }else{
        hint.className += ' map-gesture-desktop';
        const actions = [
          [svg(horizontal+mouse('move')), 'Flytta', 'Dra med vänsterknappen'],
          [svg(vertical+mouse('angle')), 'Ändra vinkel', 'Dra med högerknappen'],
          [svg(vertical+mouse('zoom')), 'Zooma', 'Scrolla med mushjulet']
        ];
        hint.innerHTML = actions.map(([graphic,label,description])=>
          `<div class="gesture-action">${graphic}<strong>${label}</strong><small>${description}</small></div>`).join('');
      }
      map.parentElement.append(hint);
    }
  };
})();
