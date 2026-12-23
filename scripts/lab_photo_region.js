// The shared 16 × 8 grid is numbered west to east, north to south.
// Keep the original rectangle, so the terrain and all overlays stay aligned.
function limitLabPhotoRegion(provider,course,C,options,summer){
  const [west,east,north,south]=course==='pay-and-play'?[1,6,1,4]:[1,13,1,7];
  const direct=provider.requestImage.bind(provider);
  const parents=new Map();
  function parent(x,y,request){
    const key=x+','+y;
    if(parents.has(key))return Promise.resolve(parents.get(key));
    // Keep requests independently cancellable. Reuse only completed responses.
    const url=options.url.replace('{z}',2).replace('{x}',x).replace('{y}',y);
    const pending=summer?direct(x,y,2,request,true):
      new C.Resource({url,request}).fetchImage({preferImageBitmap:false});
    return pending?.then(image=>{
      if(!image)return image;
      parents.set(key,image);
      if(parents.size>12)parents.delete(parents.keys().next().value);
      return image;
    });
  }
  provider.requestImage=(x,y,z,request)=>{
    if(z===2)return parent(x,y,request);
    if(z!==3 || (x>=west && x<east && y>=north && y<south))return direct(x,y,z,request);
    const pending=parent(x>>1,y>>1,request);
    return pending?.then(image=>{
      if(!image)return image;
      const canvas=document.createElement('canvas');
      const w=canvas.width=image.width/2,h=canvas.height=image.height/2;
      canvas.getContext('2d').drawImage(image,(x&1)*w,(y&1)*h,w,h,0,0,w,h);
      return canvas;
    });
  };
}
