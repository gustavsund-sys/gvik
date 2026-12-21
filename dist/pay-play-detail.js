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
  // Draw alternating mower passes in map coordinates so adjacent tiles agree.
  function passes(area,points,axis) {
    const green=area.type==='green';
    const line=axis?.length>=2 ? axis : points;
    const [lon,lat]=line[0], [endLon,endLat]=line[line.length-1];
    const heading=Math.atan2((lat-endLat)*8192/(north-south),(endLon-lon)*16384/(east-west));
    const angle=heading+(green ? .42 : .67)*(area.hole%2 ? 1 : -1);
    const c=Math.cos(angle),s=Math.sin(angle), step=green ? 6 : 21;
    const xs=points.map(p=>(p[0]-west)*16384/(east-west));
    const ys=points.map(p=>(north-p[1])*8192/(north-south));
    const x=(Math.min(...xs)+Math.max(...xs))/2, y=(Math.min(...ys)+Math.max(...ys))/2;
    const radius=Math.hypot(Math.max(...xs)-x,Math.max(...ys)-y)+step;
    const bands=new Path2D();
    for(let d=-Math.ceil(radius/(2*step))*2*step;d<radius;d+=2*step) {
      bands.moveTo(x-c*radius-s*d,y-s*radius+c*d);
      bands.lineTo(x+c*radius-s*d,y+s*radius+c*d);
      bands.lineTo(x+c*radius-s*(d+step),y+s*radius+c*(d+step));
      bands.lineTo(x-c*radius-s*(d+step),y-s*radius+c*(d+step));
      bands.closePath();
    }
    return bands;
  }
  function update(areas,axes={}) {
    const key = JSON.stringify([areas.map(a=>[a.type,a.hole,a.points]),axes]);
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
        const bands=type==='fairway'||type==='green' ? passes(area,points,axes[area.hole]) : null;
        next.push({path,color,type,bands});
      }
    }

    paths = next;
    signature = key;
    return true;
  }
  const w = 512, stride = w*4;
  const ramp=(x,lo,hi)=>Math.max(0,Math.min(1,(x-lo)/(hi-lo)));
  function besideShadow(p,i) {
    // Bilinear upsampling also reads diagonals. Leave a pixel of clearance.
    const x=(i/4)%w;
    for(let row=i-stride;row<=i+stride;row+=stride) {
      if(row<0 || row>=p.length)continue;
      for(let j=x?row-4:row;j<=(x===w-1?row:row+4);j+=4) {
        if(.25*p[j]+.65*p[j+1]+.1*p[j+2]<=60)return true;
      }
    }
    return false;
  }
  // Channel specifies the surface. Intensity distinguishes the two mowing
  // directions and the narrow inside edge. Keep photographic light variation.
  function finish(p,labels,scale) {
    for(let i=0;i<p.length;i+=4) {
      if(!labels[i+3])continue;
      const r=p[i],g=p[i+1],b=p[i+2], light=.25*r+.65*g+.10*b;
      const daylight=ramp(light,65,99)*labels[i+3]/255;
      if(!daylight || besideShadow(p,i))continue;
      const grass=labels[i],green=labels[i+1],sand=labels[i+2];
      if(sand>=128) {
        const mix=daylight*ramp(light,72,103)*(1-ramp(g-r,1,16));
        const tone=180+.28*(light-150)+.12*(sand-255);
        p[i]+=mix*(tone+13-r);
        p[i+1]+=mix*(tone+4-g);
        p[i+2]+=mix*(tone-16-b);
      } else if(grass>=128 || green>=128) {
        const mix=daylight*ramp(g-b,4,22)*ramp(g-r,0,12);
        const putting=green>=128,level=putting?green:grass;
        const band=(level-221)*Math.min(1,scale*1.5)*(putting ? .075 : .118);
        const border=1-ramp(level,144,188);
        const shift=(putting?16:9)+band+(putting?-9:4)*border;
        const tone=g+shift+(putting ? .32*(141-g) : .18*(118-g));
        p[i]+=mix*(tone-(putting?26:36)+.18*(r-g+30)-r);
        p[i+1]+=mix*(tone-g);
        p[i+2]+=mix*(.56*tone+(putting?1:-3)+.2*(b-g+50)-b);
      }
    }
  }
  function label(coverage,x0,y0,scale=2,original) {
    if (!paths.length) return;
    canvas.width = canvas.height = w;
    ctx.translate(-x0,-y0);
    ctx.scale(scale/2,scale/2);
    ctx.lineJoin='round';
    for (const {path,color,type,bands} of paths) {
      ctx.fillStyle = color;
      ctx.fill(path);
      if(type==='water') continue;
      ctx.save();
      ctx.clip(path);
      if(bands) {
        ctx.fillStyle=type==='green'?'#00bd00':'#bc0000';
        ctx.fill(bands);
      }
      ctx.lineWidth=type==='green'?10:type==='fairway'?6:4;
      ctx.strokeStyle=type==='green'?'#009000':type==='fairway'?'#900000':'#000090';
      ctx.stroke(path);
      ctx.restore();
    }
    const labels = ctx.getImageData(0,0,w,w).data;
    // Sand and water are excluded from the grass colour correction.
    for (let i=0; i<labels.length; i+=4) {
      if (labels[i+3]>=128 && labels[i]<128 && labels[i+1]<128 &&
          !besideShadow(original,i)) coverage[i+3]=0;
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
  return {label,render,update,finish};
}
