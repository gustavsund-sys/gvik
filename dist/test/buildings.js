window.GvikBuildings = {
  create({viewer, C, state, persist, terrainPosition}) {
    const sites = window.GvikSites.filter(s => s.course === state.courseId);
    if (!sites.length) return;
    const models = new Map();
    const select = document.getElementById('house-select');
    const inputs = Array.from(document.querySelectorAll('#house-settings input'));
    const settings = site => state.buildings.find(b => b.id === site.id) || {};
    const current = () => sites.find(s => s.id === select.value);
    const limit = (value, min, max, fallback = 0) =>
      Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;

    function transform(site) {
      const {east, north, angle, height, lift} = settings(site);
      const point = [site.lon + limit(east,-100,100)/(111600*Math.cos(C.Math.toRadians(site.lat))),
                     site.lat + limit(north,-100,100)/111400];
      const position = terrainPosition(point, limit(lift,-5,5));
      const frame = C.Transforms.headingPitchRollToFixedFrame(position,
        new C.HeadingPitchRoll(C.Math.toRadians(limit(angle,-180,180)),0,0));
      return C.Matrix4.multiplyByScale(frame, new C.Cartesian3(1,1,limit(height,50,200,100)/100), frame);
    }

    function fill() {
      const values = settings(current());
      for (const input of inputs) input.value = values[input.name] ?? (input.name === 'height' ? 100 : 0);
    }
    function render() {
      for (const site of sites) {
        const model = models.get(site.id);
        if (model) model.modelMatrix = transform(site);
      }
      fill();
      viewer.scene.requestRender();
    }
    function update(reset) {
      const id = current().id;
      state.buildings = state.buildings.filter(b => b.id !== id);
      if (!reset) state.buildings.push({id,...Object.fromEntries(inputs.map(i => [i.name,i.valueAsNumber]))});
      render();
      persist();
    }
    for (const site of sites) {
      select.add(new Option(site.title,site.id));
      C.Model.fromGltfAsync({
        url: '../models/'+site.id+'.glb?v='+(site.id === 'gvik-club' || site.id === 'mosjo-club' ? 2 : 1), modelMatrix: transform(site),
        upAxis: C.Axis.Y, forwardAxis: C.Axis.X, allowPicking: false,
        distanceDisplayCondition: new C.DistanceDisplayCondition(0,1200)
      }).then(model => {
        model.modelMatrix = transform(site);
        viewer.scene.primitives.add(model);
        models.set(site.id,model);
        viewer.scene.requestRender();
      }).catch(error => console.warn('Kunde inte läsa byggnaden',site.id,error));
    }
    select.onchange = fill;
    for (const input of inputs) input.onchange = () => {
      if (inputs.every(i => i.value !== '' && i.reportValidity())) update(false);
      else fill();
    };
    document.getElementById('house-reset').onclick = () => update(true);
    document.getElementById('house-show').onclick = () => {
      const center = C.Matrix4.getTranslation(transform(current()),new C.Cartesian3());
      viewer.camera.flyToBoundingSphere(new C.BoundingSphere(center,42), {
        offset: new C.HeadingPitchRange(0,-.72,130), duration:1
      });
    };
    fill();
    return {render};
  }
};
