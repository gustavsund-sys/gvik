// Final grass grade in photo space, before 2x synthesis. Preserve the source
// luminance variation without carrying the winter photo's chroma into fairways.
export function naturalGrass(p,original,mask,labels,scale=2,texture=true){
  const ramp=(v,a,b)=>Math.max(0,Math.min(1,(v-a)/(b-a)));
  for(let i=0;i<p.length;i+=4){
    if(!mask[i+3] || mask[i+2] || !original[i+3] || (labels && labels[i+2]>=128))continue;
    const r=original[i],g=original[i+1],b=original[i+2];
    const l=.25*r+.65*g+.10*b;
    const sun=ramp(l,65,84);
    if(!sun)continue;
    const marked=mask[i+1]/255;
    const putting=marked*ramp(mask[i],125,160);
    const straw=(1-marked)*ramp(r-g,-9,4)*ramp(l,85,130)*ramp(g-b,0,4);
    const weight=mask[i+3]/255*sun*sun*(3-2*sun)*(1-straw);
    const variation=Math.max(-7,Math.min(8,(l-80-4*putting)*(.17+.22*marked)));
    const shift=variation-6-7*marked+2*putting;
    p[i]+=weight*(shift-1-3*putting);
    p[i+1]+=weight*shift;
    p[i+2]+=weight*(.5*shift+6+2*marked);

    // Follow the feathered fairway mask (74), below tee (123) and green (163).
    // Blend toward local luminance so mowing stripes retain their contrast.
    if(marked && mask[i]<100 && !(labels && labels[i+1]>=128)){
      const fade=ramp(l,65,77);
      const blend=marked*mask[i+3]/255*fade*fade*(3-2*fade);
      const light=.25*p[i]+.65*p[i+1]+.10*p[i+2];
      for(let j=i;j<i+3;j++)p[j]+=blend*(.24*(light-p[j])-4);
    }
  }
  if(texture)fairwayStructure(p,original,mask,labels,scale);
}

// Recover local grass contrast from the actual orthophoto at two scales.
// Exclude winter colour, paths and adjacent surfaces from the local averages.
function fairwayStructure(p,raw,mask,labels,scale){
  const w=512, stride=w+1;
  if(raw.length!==w*w*4 || !labels)return;
  let start=0;
  while(start<raw.length && labels[start]<128)start+=4;
  if(start>=raw.length)return;
  const sum=new Float64Array(stride*stride),count=new Uint32Array(stride*stride);
  const fair=i=>labels[i]>=128 && labels[i+3]>0 && mask[i+1]>0 && mask[i]<100 && !mask[i+2] && mask[i+3] && raw[i+3];
  const luminance=i=>.25*raw[i]+.65*raw[i+1]+.10*raw[i+2];
  for(let y=0;y<w;y++){
    let row=0,n=0;
    for(let x=0;x<w;x++){
      const i=4*(y*w+x),k=(y+1)*stride+x+1;
      if(fair(i)){
        const l=luminance(i);
        if(l>65 && l<140){row+=l;n++}
      }
      sum[k]=sum[k-stride]+row;
      count[k]=count[k-stride]+n;
    }
  }
  const mean=(k,d,fallback)=>{
    const a=k-d*stride-d,b=a+2*d+1,c=a+(2*d+1)*stride,e=c+2*d+1;
    const n=count[e]-count[b]-count[c]+count[a];
    return n ? (sum[e]-sum[b]-sum[c]+sum[a])/n : fallback;
  };
  const small=Math.max(1,Math.round(1.5*scale)),large=Math.max(4,Math.round(9*scale));
  for(let i=start;i<p.length;i+=4){
    if(!fair(i))continue;
    const l=luminance(i);
    if(l<=65 || l>=140)continue;
    const x=(i>>2)%w,y=i>>11,k=y*stride+x;
    const edge=Math.min(x,y,w-1-x,w-1-y);
    const near=mean(k,Math.min(edge,small),l),far=mean(k,Math.min(edge,large),near);
    const amount=Math.min(1,(l-65)/9,(140-l)/20)*labels[i+3]/255*mask[i+3]/255;
    const fine=Math.max(-4,Math.min(4,(l-near)*.48));
    const patch=Math.max(-6,Math.min(6,(near-far)*.72));
    const field=Math.max(-4,Math.min(4,(far-78)*.19));
    const stripe=(labels[i]-221)*.118*Math.min(1,scale*1.5);
    const delta=amount*((fine+patch+field)*Math.min(1,edge/large)-stripe*(.12+Math.min(.3,Math.abs(patch)*.06)));
    p[i]+=delta;p[i+1]+=delta;p[i+2]+=.84*delta;
  }
}
