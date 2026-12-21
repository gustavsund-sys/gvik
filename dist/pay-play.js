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
  function grade(pixels, mask, tone) {
    for(let i=0;i<pixels.length;i+=4) {
      if(!mask[i+3] || !pixels[i+3]) continue;
      const r=pixels[i], g=pixels[i+1], b=pixels[i+2];
      // Retain original shadows (dark and cool pixels) and bright sand/gravel.
      const light=.25*r+.65*g+.10*b;
      const weight=(mask[i+3]/255)*ramp(light,60,78)*ramp(g-b,-4,3)*
        (1-ramp(light,139,180))*(1-ramp(r-g,9,21));
      if(weight<=0) continue;
      const t=tone[i]/255;
      const worn=1-ramp(g-r,1,13);
      const detail=(light-83)*(1.04-.67*worn);
      const green=85+49*t+detail;
      const mix=.90*weight;
      pixels[i]+=mix*(green-29+3*t+(r-g+10)*.24-r);
      pixels[i+1]+=mix*(green-g);
      pixels[i+2]+=mix*(green*.55+5+(b-g+10)*.30-b);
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
      grade(photo.data,coverage,colors);
      if(labels) detail.finish(photo.data,labels,scale,(left+672)*scale,(top+928)*scale);
      ctx.putImageData(photo,0,0);
      if(detail && scale===2) {
        try {return detail.render(ctx.canvas,photo.data,coverage,labels,(left+672)*scale,(top+928)*scale)}
        catch(error) {console.warn('Visar sommarvy i 1×',error)}
      }
      return ctx.canvas;
    }
    function install(provider,C,template,detail) {
      const original=provider.requestImage.bind(provider);
      provider.requestImage=(x,y,z,request)=>{
        const scale=2**(z-3), span=512/scale;
        const left=x*span-672,top=y*span-928;
        if(left>=width || top>=height || left+span<=0 || top+span<=0)
          return original(x,y,z,request);
        // Request a top-down HTMLImageElement. Cesium's ImageBitmap loader can
        // flip rows for WebGL. Preserve undefined for throttled requests.
        const url=template.replace('{z}',z).replace('{x}',x).replace('{y}',y);
        const pending=new C.Resource({url,request}).fetchImage({preferImageBitmap:false});
        return pending?.then(image=>{
          try {return draw(image,left,top,scale,z>=2?detail:undefined)}
          catch (error) {console.warn('Visar ursprunglig kartbild',error);return image}
        });
      };
    }
    return {draw,install};
  }
  window.PayPlayTurf={create};
})();
