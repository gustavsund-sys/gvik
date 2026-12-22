// Display-only colour treatment. Coordinates are level-3 pixels relative to
// (672,928) in the May 2026 ortho. No changes to the underlying map or terrain.
(() => {
  const width = 2048, height = 896;
  const outline = 'M210 296 L343 110 L552 84 L597 105 L676 106 L770 92 L888 86 L1034 98 L1202 139 L1376 128 L1406 165 L1520 176 L1646 108 L1526 474 L1820 594 L1966 728 L1968 770 L1732 773 L1510 763 L1420 809 L1300 792 L1116 738 L1060 711 L975 727 L825 683 L639 633 L573 587 L503 557 L429 555 L303 581 L250 550 L194 442 Z';
  const keep = [
    // Bunkers, range fencing, clubhouse and paths, from the original photo.
    'M605 291 Q630 281 650 302 Q669 330 649 332 Q638 334 627 305 L605 303 Z',
    'M290 556 Q282 539 310 531 L350 515 Q372 516 361 534 L318 545 Z',
    'M713 534 Q729 530 732 551 L740 578 Q728 594 717 580 Z',
    'M1218 632 Q1234 615 1252 636 Q1267 655 1254 678 L1236 677 L1232 654 Z',
    'M1753 697 Q1766 690 1782 710 L1813 724 Q1822 744 1802 744 L1762 725 Z',
    'M1097 410 L1108 351 L1155 355 L1141 417 Z',
  ];
  const paths = [
    'M293 413 L331 465 Q412 443 488 481 L541 499 L593 475',
    'M442 459 L477 472 L527 455 L582 469',
    'M482 605 L536 531 L550 501',
    'M710 473 Q810 396 1000 400 Q1086 400 1132 421',
    'M1108 415 L1120 460 L1146 489',
    'M970 719 L1059 717'
  ];
  function context(w,h) {
    const canvas = document.createElement('canvas');
    canvas.width=w; canvas.height=h;
    return canvas.getContext('2d',{willReadFrequently:true});
  }
  function mask() {
    const ctx=context(width,height);
    ctx.fillStyle='white';
    ctx.fill(new Path2D(outline));
    ctx.globalCompositeOperation='destination-out';
    for (const shape of keep) ctx.fill(new Path2D(shape));
    ctx.lineWidth=7;
    ctx.lineCap='round';
    for (const path of paths) ctx.stroke(new Path2D(path));
    // Feather the same mask across the entire course, including tile edges.
    const soft=context(width,height);
    soft.filter='blur(5px)';
    soft.drawImage(ctx.canvas,0,0);
    ctx.globalCompositeOperation='destination-in';
    ctx.drawImage(soft.canvas,0,0);
    return ctx.canvas;
  }
  const ramp=(v,lo,hi)=>Math.max(0,Math.min(1,(v-lo)/(hi-lo)));
  // Feather the two dense tree belts in the May ortho's level-4 grid.
  // Distances are independent of zoom, tile boundaries and player tee choice.
  function belt(x,y,ax,ay,bx,by,inner,outer) {
    const dx=bx-ax,dy=by-ay;
    const u=ramp(((x-ax)*dx+(y-ay)*dy)/(dx*dx+dy*dy),0,1);
    const d=ramp(Math.hypot(x-ax-u*dx,y-ay-u*dy),inner,outer);
    return 1-d*d*(3-2*d);
  }
  function treeShadeLift(x,y,gustav) {
    if(gustav) {
      if(x<2220 || x>2960 || y<4560 || y>5870)return 0;
      return belt(x,y,2490,4830,2690,5600,126,270);
    }
    if(x<1550 || x>3040 || y<2290 || y>3270)return 0;
    return Math.max(belt(x,y,1780,2760,2450,2520,116,230),
                    belt(x,y,2450,2520,2810,2820,128,230),
                    belt(x,y,2810,2820,2630,3060,90,210));
  }
  function grade(pixels, mask, tone, labels, x0=0, y0=0, scale=2, width=512) {
    for(let i=0;i<pixels.length;i+=4) {
      if(!mask[i+3] || !pixels[i+3]) continue;
      const r=pixels[i], g=pixels[i+1], b=pixels[i+2];
      // Blend cool turf shadows continuously, preserving the original canopy detail.
      const light=.25*r+.65*g+.10*b;
      const weight=(mask[i+3]/255)*ramp(light,60,78)*ramp(g-b,-4,3)*
        (1-ramp(light,139,180))*(1-ramp(r-g,9,21));
      const t=tone[i]/255;
      if(light<86) {
        const mapped=mask===tone;
        const marked=mapped ? mask[i+1]/255 : labels ? Math.max(labels[i],labels[i+1])/255 : 0;
        const turf=mapped ? mask[i+3]/255 : mask[i+3]/255*(1-(labels?labels[i+3]/255:0)*(1-marked));
        const cool=ramp(g-r,0,9)*ramp(g-b,-20,-7);
        const rough=Math.max(cool,ramp(g-b,-1,7)*(1-ramp(r-g,14,26)));
        const sun=ramp(light,40,86);
        const shade=1-sun*sun*(3-2*sun);
        const amount=turf*shade*(rough+(1-rough)*marked);
        if(amount>0) {
          const x=(x0+(i/4)%width+.5)*2/scale,y=(y0+Math.floor(i/4/width)+.5)*2/scale;
          const lift=treeShadeLift(x,y,mapped)*(17+5*marked);
          const value=30+.74*light+marked*(3+12*t)+lift;
          pixels[i]+=amount*(value-21+.22*(r-g+12)-r);
          pixels[i+1]+=amount*(value-g);
          pixels[i+2]+=amount*(.54*value+12+.22*(b-g-6)-b);
        }
      }
      if(weight<=0) continue;
      const worn=1-ramp(g-r,1,13);
      const detail=(light-83)*(1.04-.67*worn);
      const green=85+49*t+detail;
      const mix=.90*weight;
      pixels[i]+=mix*(green-29+3*t+(r-g+10)*.24-pixels[i]);
      pixels[i+1]+=mix*(green-pixels[i+1]);
      pixels[i+2]+=mix*(green*.55+5+(b-g+10)*.30-pixels[i+2]);
    }
  }
  async function create(toneURL) {
    const tone=new Image();
    tone.src=toneURL;
    await tone.decode();
    const area=mask();
    function draw(source,left,top,scale,detail) {
      const w=source.width,h=source.height;
      const ctx=context(w,h);
      const sample=map=>{
        ctx.clearRect(0,0,w,h);
        ctx.drawImage(map,-left*scale,-top*scale,width*scale,height*scale);
        return ctx.getImageData(0,0,w,h).data;
      };
      const coverage=sample(area), colors=sample(tone);
      ctx.clearRect(0,0,w,h);
      ctx.drawImage(source,0,0);
      const photo=ctx.getImageData(0,0,w,h);
      const labels=detail?.label(coverage,(left+672)*scale,(top+928)*scale,scale,photo.data);
      grade(photo.data,coverage,colors,labels,(left+672)*scale,(top+928)*scale,scale,w);
      if(labels) detail.finish(photo.data,labels,scale,(left+672)*scale,(top+928)*scale);
      ctx.putImageData(photo,0,0);
      if(detail && scale===2) {
        try {return detail.render(ctx.canvas,photo.data,coverage,labels,(left+672)*scale,(top+928)*scale)}
        catch(error) {console.warn('Visar sommarvy i 1×',error)}
      }
      return ctx.canvas;
    }
    function install(provider,C,template,detail) {
      installTiles(provider,C,template,(x,y,scale)=>{
        const span=512/scale;
        const left=x*span-672,top=y*span-928;
        if(left>=width || top>=height || left+span<=0 || top+span<=0)return;
        return image=>draw(image,left,top,scale,scale>=.5?detail:undefined);
      });
    }
    return {draw,install};
  }
  // On Mosjö, even sunlit fairway pixels can have nearly equal green and
  // blue channels. WebP stores colour at reduced resolution. Derive shade
  // from luminance and the mapped surface, never a chroma cutoff on turf.
  function summerMosjo(pixels,mask) {
    for(let i=0;i<pixels.length;i+=4) {
      if(!mask[i+3] || !pixels[i+3])continue;
      const r=pixels[i],g=pixels[i+1],b=pixels[i+2];
      const light=.25*r+.65*g+.10*b;
      const marked=mask[i+1]/255;
      const sun=ramp(light,30,65);
      const shade=1-sun*sun*(3-2*sun);
      // Protect neutral paths and cool water in unmapped areas.
      const rough=Math.max(ramp(g-b,-1,7)*(1-ramp(r-g,14,26)),
          ramp(g-r,0,9)*ramp(g-b,-20,-7)*(1-ramp(light,75,105)));
      // Red fades from zero over pond water to 59 on the adjacent bank.
      const shore=Math.max(ramp(mask[i],0,59),ramp(light,52,63));
      const mix=shore*mask[i+3]/255*(rough+(1-rough)*marked)*(1-ramp(light,150,185));
      mask[i+3]=255*mix;
      if(!mix)continue;
      const dry=ramp(r-g,-9,4)*ramp(light,76,108);
      // Restore some straw colour in the bright, warm patches of long grass.
      // Keep dark rough and shadows cool, and fade out before the cut line.
      const straw=dry*ramp(light,85,145)*ramp(g-b,0,4)*(1-ramp(marked,0,.5));
      const tone=91+marked*(4+mask[i]*.19);
      const value=tone+(light-75)*(.56-.23*dry)-dry*10-shade*(8+marked*14);
      pixels[i]+=mix*(value-(26+3*marked)+dry*6+straw*26+.08*(r-g+10)-r);
      pixels[i+1]+=mix*(value+straw*13-g);
      pixels[i+2]+=mix*(.53*value+4+shade*8+straw*6+.08*(b-g+10)-b);
    }
  }
  // Fade only the fairway mask. Five level-4 pixels on each side of
  // Mosjö's cut line are about 3 m in total. The padded mask includes
  // neighbouring geometry, so the transition continues across tile seams.
  const fairwayRadius=scale=>Math.round(5*scale/2);
  function featherFairway(raw,out,radius) {
    const size=512+2*radius, side=2*radius+1;
    // Running column sums give a constant-cost local coverage estimate.
    const columns=new Uint16Array(size);
    for(let y=0;y<size;y++) {
      let sum=0;
      for(let x=0;x<size;x++) {
        const i=4*(y*size+x)+3;
        columns[x]+=raw[i]-(y>=side ? raw[i-4*side*size] : 0);
        sum+=columns[x]-(x>=side ? columns[x-side] : 0);
        if(!sum || x<2*radius || y<2*radius)continue;
        const t=sum/(255*side*side),j=4*((y-2*radius)*512+x-2*radius);
        out[j]=74;
        out[j+1]=255;
        out[j+3]=255*t*t*(3-2*t);
      }
    }
  }
  function paintFairways(ctx,visible,x0,y0,scale) {
    const radius=fairwayRadius(scale),size=512+2*radius;
    const mask=context(size,size);
    mask.translate(radius-x0,radius-y0);
    mask.scale(scale/2,scale/2);
    for(const area of visible)if(area.type==='fairway')mask.fill(area.path);
    const raw=mask.getImageData(0,0,size,size).data;
    const image=mask.createImageData(512,512);
    featherFairway(raw,image.data,radius);
    mask.resetTransform();
    mask.putImageData(image,0,0);
    ctx.save();
    ctx.resetTransform();
    ctx.drawImage(mask.canvas,0,0,512,512,0,0,512,512);
    ctx.restore();
  }
  // Interpolate in photo coordinates so the wind pattern survives tile cuts.
  function waterNoise(x,y) {
    const u=Math.floor(x),v=Math.floor(y),a=x-u,b=y-v;
    function value(i,j) {
      let n=Math.imul(i,374761393)+Math.imul(j,668265263);
      n=Math.imul(n^(n>>>13),1274126177);
      return n/2147483648;
    }
    return (1-b)*((1-a)*value(u,v)+a*value(u+1,v))+
      b*((1-a)*value(u,v+1)+a*value(u+1,v+1));
  }
  function shadeWater(data,i,x,y,scale,opacity,mosjo=true) {
    const r=data[i],g=data[i+1],b=data[i+2],light=.25*r+.6*g+.15*b;
    // Keep vegetation, bright banks and reflected light from the ortho.
    // Gustavsvik has pale, silty water with a stronger green cast.
    const mix=opacity*(mosjo ? (1-ramp(g-b,8,19))*(1-ramp(light,103,135)) :
      (1-ramp(g-b,19,30))*(1-ramp(light,140,170))*(1-ramp(g-r,12,22)));
    if(!mix)return;
    const wind=waterNoise(x/37,y/26);
    const ripple=scale>0.5 ? waterNoise(x/6,(y+.19*x+wind*3)/1.45) : 0;
    const sky=57+.64*(light-35)+wind*6+(ripple*5.5+7*Math.max(0,ripple-.48))*scale/2;
    data[i]+=mix*(sky-23-r);
    data[i+1]+=mix*(sky-g);
    data[i+2]+=mix*(sky+6+wind*3-b);
  }

  // Live polygons are projected onto the level-4 grid of each orthophoto.
  function createMarked(bounds,smoothGreen,[width,height]=[16384,8192],mosjo=false) {
    const [west,south,east,north]=bounds;
    // Dark ponds outside the saved water polygons look like tree shadows.
    // These guards belong to the May photo only and precede all editor areas.
    const ponds=mosjo ? new Path2D([
      'M1990 5630 L1994 5540 L2050 5470 L2140 5470 L2140 5585 L2080 5600 L2065 5665 L2005 5665 Z',
      'M2373 5758 L2374 5686 L2425 5626 L2425 5555 L2464 5520 L2525 5520 L2525 5620 L2485 5710 L2435 5758 Z',
      'M2074 5760 L2130 5716 L2257 5746 L2257 5840 L2184 5928 L2120 5920 L2087 5860 Z',
      'M1816 6740 L1880 6710 L1910 6620 L1982 6600 L2030 6554 L2080 6554 L2075 6622 L2006 6680 L2028 6776 L1990 6792 L1940 6754 L1870 6820 L1820 6810 Z',
      'M2870 6868 L2890 6830 L2950 6830 L2995 6920 L3080 6920 L3100 6975 L3095 7055 L2980 7040 L2930 7155 L2880 7140 L2876 7080 L2920 6986 L2870 6910 Z',
      'M1898 7830 L1990 7830 L2034 7900 L2028 7990 L1918 8160 L1946 8250 L1910 8270 L1790 8240 L1790 8140 L1878 8000 Z'
    ].join(' ')) : null;
    let shapes=[],signature;
    function update(areas,boundary=[]) {
      if(mosjo && boundary.length>=3)areas=[{type:'rough',points:boundary},...areas];
      const key=JSON.stringify(areas.map(a=>[a.type,a.points]));
      if(key===signature)return false;
      const next=[];
      for(const type of ['rough','fairway','tee','green','bunker','water']) {
        for(const area of areas) {
          if(area.type!==type || !Array.isArray(area.points) || area.points.length<3)continue;
          const path=new Path2D();
          const points=type==='green'?smoothGreen(area.points):area.points;
          let left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity;
          points.forEach(([lon,lat],i)=>{
            const x=(lon-west)*width/(east-west),y=(north-lat)*height/(north-south);
            if(i)path.lineTo(x,y);else path.moveTo(x,y);
            left=Math.min(left,x);right=Math.max(right,x);
            top=Math.min(top,y);bottom=Math.max(bottom,y);
          });
          path.closePath();
          const turf=type!=='bunker'&&type!=='water';
          const pad=!turf ? 2 : mosjo ? 0 : (type==='tee' ? 84 : 168);
          next.push({path,type,turf,pad,left:left-pad,right:right+pad,top:top-pad,bottom:bottom+pad});
        }
      }
      shapes=next;
      signature=key;
      return true;
    }
    function intersect(x,y,scale) {
      const span=1024/scale;
      return shapes.filter(a=>{
        const extra=mosjo && a.type==='fairway' ? fairwayRadius(scale)*2/scale : 0;
        return a.left<(x+1)*span+extra && a.right>x*span-extra &&
          a.top<(y+1)*span+extra && a.bottom>y*span-extra;
      });
    }
    function draw(source,x,y,scale,detail,visible=intersect(x,y,scale)) {
      if(!visible.length)return source;
      const ctx=context(512,512),x0=x*512,y0=y*512;
      ctx.save();
      ctx.translate(-x0,-y0);
      ctx.scale(scale/2,scale/2);
      ctx.lineJoin='round';
      // Red encodes target grass tone. Fade the rough outside playing
      // surfaces, then clip out water and sand before colouring the turf.
      ctx.strokeStyle='#3b0000';
      for(const {path,turf,pad} of visible)if(turf && pad) {
        for(let band=12;band>=1;band--) {
          ctx.globalAlpha=(13-band)*.025;
          ctx.lineWidth=2*pad*band/12;
          ctx.stroke(path);
        }
      }
      ctx.globalAlpha=1;
      let painted=false;
      for(const {path,type,turf} of visible) {
        if(type==='rough') {
          ctx.fillStyle='#3b0000';
          ctx.fill(path);
          if(ponds) {
            ctx.save();
            ctx.clip(path);
            ctx.strokeStyle=ctx.fillStyle='#000';
            for(let band=8;band>=1;band--) {
              ctx.globalAlpha=1/(band+1);
              ctx.lineWidth=band*6;
              ctx.stroke(ponds);
            }
            ctx.globalAlpha=1;
            ctx.fill(ponds);
            ctx.restore();
          }
        } else if(mosjo && type==='fairway' && fairwayRadius(scale)) {
          if(!painted)paintFairways(ctx,visible,x0,y0,scale);
          painted=true;
        } else if(turf) {
          ctx.fillStyle=type==='green'?'#a3ff00':type==='tee'?'#7bff00':'#4aff00';
          ctx.fill(path);
        } else {
          // Use an explicit exclusion channel, also for anti-aliased edges.
          ctx.fillStyle=ctx.strokeStyle='#0000ff';
          ctx.fill(path);
          ctx.lineWidth=3;
          ctx.stroke(path);
        }
      }
      // In the blue exclusion mask, red now distinguishes pond interiors
      // from sand and the protective shoreline stroke. Shade overlaps once.
      ctx.fillStyle='#ff00ff';
      for(const a of visible)if(a.type==='water')ctx.fill(a.path);
      ctx.restore();
      const coverage=ctx.getImageData(0,0,512,512).data;
      ctx.clearRect(0,0,512,512);
      ctx.drawImage(source,0,0);
      const photo=ctx.getImageData(0,0,512,512);
      // Keep neutral paths and gravel in the unmarked margins.
      for(let i=0;i<coverage.length;i+=4) {
        if(coverage[i+3]) {
          const marked=coverage[i+2]===255 && coverage[i]>0;
          // Only grade dark, cool water in the extra photo-specific pond guards.
          const guarded=mosjo && !coverage[i+2] && !coverage[i] && !coverage[i+1];
          if(marked || guarded) {
            const g=photo.data[i+1];
            const strength=marked ? .84*coverage[i]/255 :
              .68*(1-ramp(g,45,58))*(1-ramp(g-photo.data[i+2],0,6));
            if(strength) {
              shadeWater(photo.data,i,(x0+(i/4%512)+.5)*2/scale,
                (y0+(i>>>11)+.5)*2/scale,scale,strength,mosjo);
              coverage[i+3]=0;
            }
          }
        }
        if(coverage[i+2])coverage[i+3]=0;
        else if(!mosjo && coverage[i+3] && coverage[i+1]<128) {
          const g=photo.data[i+1],b=photo.data[i+2],r=photo.data[i];
          coverage[i+3]*=Math.max(ramp(g-b,0,7),ramp(g-r,0,9)*ramp(g-b,-20,-7)*(1-ramp(.25*r+.65*g+.10*b,58,80)));
        }
      }
      const labels=detail?.label(coverage,x0,y0,scale,photo.data);
      if(mosjo)summerMosjo(photo.data,coverage);
      else grade(photo.data,coverage,coverage,labels,x0,y0,scale);
      if(labels)detail.finish(photo.data,labels,scale,x0,y0);
      ctx.putImageData(photo,0,0);
      if(detail && scale===2)return detail.render(ctx.canvas,photo.data,coverage,labels,x0,y0);
      return ctx.canvas;
    }
    function install(provider,C,template,detail,sourceGrid) {
      installTiles(provider,C,template,(x,y,scale)=>{
        const visible=intersect(x,y,scale);
        if(!visible.some(a=>a.type==='water' || a.turf || detail))return;
        return image=>draw(image,x,y,scale,scale>=.5?detail:undefined,visible);
      },sourceGrid);
    }
    return {update,draw,install};
  }

  function installTiles(provider,C,template,renderer,sourceGrid) {
    const original=provider.requestImage.bind(provider);
    provider.requestImage=(x,y,z,request)=>{
      const offset=sourceGrid?.tileOffset||[0,0],factor=2**z;
      const draw=renderer(x+offset[0]*factor,y+offset[1]*factor,2**(z+(sourceGrid?.levelOffset||0)-3));
      if(!draw)return original(x,y,z,request);
      // Cesium may flip ImageBitmap rows. Request top-down pixels and
      // preserve undefined when Cesium throttles a request.
      const url=template.replace('{z}',z).replace('{x}',x).replace('{y}',y);
      const pending=new C.Resource({url,request}).fetchImage({preferImageBitmap:false});
      return pending?.then(image=>{
        try {return draw(image)}
        catch(error) {console.warn('Visar ursprunglig kartbild',error);return image}
      });
    };
  }
  window.PayPlayTurf={create,createMarked};
})();
