// Display-only 2x preview for the 2026 Pay & Play orthophoto.
// The atlas contains high-pass samples of generated fairway, green and sand.
// Only surface detail comes from it. All geometry is in the source grid.
export async function createDetail(url, bounds, smoothGreen) {
  const image = new Image();
  image.src = url;
  await image.decode();
  if (image.width !== 128 || image.height !== 192) throw Error('Fel format på detaljbilden');
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 192;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(image, 0, 0);
  const rgba = ctx.getImageData(0, 0, 128, 192).data;
  const texture = Float32Array.from({length:128*192}, (_,i) => (rgba[4*i]-128)/50);
  // Vary the sampling phase gently to avoid a visible repeating grid.
  const wave = Int8Array.from({length:1024}, (_,i) =>
    Math.round(4*Math.sin(i*Math.PI*14/1024)+3*Math.sin(i*Math.PI*6/1024)));

  const [west,south,east,north] = bounds;
  let paths = [], signature;
  function update(areas) {
    const key = JSON.stringify(areas.map(a=>[a.type,a.points]));
    if (key === signature) return false;
    const next = [];
    // Paint more specific surfaces last. Use the same green as the editor.
    for (const [type,color] of [['fairway','#f00'],['green','#0f0'],['bunker','#00f'],['water','#000']]) {
      for (const area of areas) {
        if (area.type !== type || !area.points || area.points.length < 3) continue;
        const path = new Path2D();
        const points = type === 'green' ? smoothGreen(area.points) : area.points;
        points.forEach(([lon,lat],i) => {
          const x = (lon-west)*16384/(east-west), y = (north-lat)*8192/(north-south);
          if (!i) path.moveTo(x,y);
          else path.lineTo(x,y);
        });
        path.closePath();
        next.push({path,color});
      }
    }

    paths = next;
    signature = key;
    return true;
  }
  const w = 512, stride = w*4;
  function label(coverage,x0,y0) {
    if (!paths.length) return;
    canvas.width = canvas.height = w;
    ctx.translate(-x0,-y0);
    for (const {path,color} of paths) {
      ctx.fillStyle = color;
      ctx.fill(path);
    }
    const labels = ctx.getImageData(0,0,w,w).data;
    // Sand and water are excluded from the grass colour correction.
    for (let i=0; i<labels.length; i+=4) {
      if (labels[i+3]>=128 && labels[i]<128 && labels[i+1]<128) coverage[i+3]=0;
    }
    return labels;
  }
  function render(source, p, coverage, labels, x0, y0) {
    if (source.width !== w || source.height !== w) return source;
    let result, out, photo;
    for (let y=1; y<w-1; y++) for (let x=1; x<w-1; x++) {
      const i = y*stride+x*4;
      const marked = labels && labels[i+3] >= 128;
      if (!marked && !coverage[i+3]) continue;
      const sand = marked && labels[i+2] >= 128;
      const green = marked && labels[i+1] >= 128;
      if (marked && !sand && !green && labels[i] < 128) continue;
      const r=p[i], g=p[i+1], b=p[i+2], light=.25*r+.65*g+.1*b;
      if (light<=60 || (!sand && (g-b<6 || g-r<2))) continue;
      const mix = (marked ? 1 : coverage[i+3]/255)*Math.min(1,(light-60)/22);
      if (!result) {
        result = document.createElement('canvas');
        result.width = result.height = 2*w;
        out = result.getContext('2d',{willReadFrequently:true});
        out.drawImage(source,0,0,2*w,2*w);
        photo = out.getImageData(0,0,2*w,2*w);
      }
      const pixels=photo.data, center=i+1;
      // Symmetric 3x3 regression fitted on the generated tile and a blurred
      // half-size copy. Predict four luminance offsets, limiting edge halos.
      for (let v=0; v<2; v++) for (let u=0; u<2; u++) {
        const a=u?4:-4, d=v?stride:-stride;
        const prediction=.097*(p[center+a]+p[center+d]-2*g)
          -.456*(p[center-a]+p[center-d]-2*g)
          +.003*(p[center+a+d]-g)+.205*(p[center-a-d]-g)
          +.007*(p[center+a-d]+p[center-a+d]-2*g);
        const j=((2*y+v)*2*w+2*x+u)*4;
        const edge=Math.max(-10,Math.min(10,g+prediction-pixels[j+1]));
        // Global pixel phase keeps the material stationary during camera moves.
        const tx=2*(x+x0)+u, ty=2*(y+y0)+v;
        const X=tx+wave[ty&1023], Y=ty+wave[tx&1023];
        const grain = sand ? (texture[16448+(X%40)+128*(Y%40)]*1.6
            +texture[16448+((ty>>1)%40)+128*((tx>>1)%40)]*1.1)
          : green ? texture[16384+(X&63)+128*(Y&63)]*2.2
          : (texture[(X&127)+128*(Y&127)] + .6*texture[((Y>>1)&127)+128*((X>>1)&127)])*(marked?3.5:3);
        const delta=mix*(edge+Math.max(-12,Math.min(12,grain)));
        pixels[j]+=delta;
        pixels[j+1]+=delta;
        pixels[j+2]+=delta;
      }
    }
    if (!result) return source;
    out.putImageData(photo,0,0);
    return result;
  }
  return {label,render,update};
}
