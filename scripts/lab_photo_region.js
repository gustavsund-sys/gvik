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

// Clip the visible surface without moving the shared orthophoto tile grid.
function labPayBounds(course,query,points,source){
  if(course!=='pay-and-play'||query.get('photo')==='full'||query.get('region')==='all')return null;
  const valid=points.filter(p=>Array.isArray(p)&&Number.isFinite(p[0])&&Number.isFinite(p[1])&&p[0]>=source[0]&&p[0]<=source[2]&&p[1]>=source[1]&&p[1]<=source[3]);
  if(valid.length<3)return null;
  const x=valid.map(p=>p[0]),y=valid.map(p=>p[1]);
  const dy=175/111320,dx=dy/Math.cos((Math.min(...y)+Math.max(...y))*Math.PI/360);
  return [Math.max(source[0],Math.min(...x)-dx),Math.max(source[1],Math.min(...y)-dy),
    Math.min(source[2],Math.max(...x)+dx),Math.min(source[3],Math.max(...y)+dy)];
}
let labPayCrop=null;
function frameLabPay(start){
  const [w,s,e,n]=labPayCrop,lon=(w+e)/2,lat=(s+n)/2;
  const heading=Number.isFinite(start?.heading)?start.heading:0;
  const cos=Math.abs(Math.cos(heading)),sin=Math.abs(Math.sin(heading));
  const width=(e-w)*111320*Math.cos(lat*Math.PI/180),height=(n-s)*111320;
  const f=viewer.camera.frustum;
  const range=1.09*Math.max((width*cos+height*sin)/f.aspectRatio,height*cos+width*sin)/(2*Math.tan(f.fovy/2));
  viewer.camera.lookAt(C.Cartesian3.fromDegrees(lon,lat,localTerrain?.sample(lon,lat)??50),
    new C.HeadingPitchRange(heading,-Math.PI/2,range));
  viewer.camera.lookAtTransform(C.Matrix4.IDENTITY);
  viewer.scene.requestRender();
}
