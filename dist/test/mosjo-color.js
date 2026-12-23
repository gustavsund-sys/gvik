// Final grass grade in photo space, before 2x synthesis. Preserve the source
// With synthesis enabled, replace sunlit fairway texture after the base grade.
export function naturalGrass(p,original,mask,labels,scale=2,texture=true,x0=0,y0=0){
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
  if(texture)fairwayStructure(p,original,mask,labels,scale,x0,y0);
}

// Seeded synthesis in global photo coordinates. The octave weights follow
// luminance RMS from six windowed 64px Gustavsvik fairway samples at z3.
// A different phase per band avoids copying any of the photographed geometry.
function sample(x,y,seed){
  let h=Math.imul(x,0x1f123bb5)^Math.imul(y,0x5f356495)^seed;
  h=Math.imul(h^(h>>>16),0x7feb352d);
  h=Math.imul(h^(h>>>15),0x846ca68b);
  return ((h^(h>>>16))|0)/2147483648;
}
function field(x,y,seed){
  const u=Math.floor(x),v=Math.floor(y);
  let a=x-u,b=y-v;
  a=a*a*(3-2*a);b=b*b*(3-2*b);
  return (1-b)*((1-a)*sample(u,v,seed)+a*sample(u+1,v,seed))+
    b*((1-a)*sample(u,v+1,seed)+a*sample(u+1,v+1,seed));
}
function fairwayStructure(p,raw,mask,labels,scale,x0,y0){
  if(!labels)return;
  for(let i=0;i<p.length;i+=4){
    if(labels[i]<128 || labels[i+1]>=128 || labels[i+2]>=128 || !labels[i+3] || !mask[i+1] || mask[i]>=100 ||
       mask[i+2] || !mask[i+3] || !raw[i+3])continue;
    // Keep tree shade, but do not use winter blemishes as texture.
    const l=.25*raw[i]+.65*raw[i+1]+.1*raw[i+2];
    if(l<=54)continue;
    const sun=Math.min(1,(l-54)/15);
    const mix=sun*sun*(3-2*sun)*labels[i+3]/255*mask[i+1]/255*mask[i+3]/255;
    const x=(x0+((i>>2)&511)+.5)*2/scale,y=(y0+(i>>11)+.5)*2/scale;
    const broad=field(x/79,y/79,417);
    const a=.8*x+.6*y+5*broad,b=.8*y-.6*x+4*field(x/33,y/33,991);
    const medium=field(a/13,b/10,227);
    const grain=1.09*field(a/24,b/22,901)+1.53*medium+
      1.12*field((a+b)/8,(b-a)/8,571)+.84*field(x/3,y/3,429)+
      .64*Math.min(1,scale)*field(a/1.5,b/1.5,817)+.18*sample(Math.floor(x),Math.floor(y),119);
    const stripe=(labels[i]-221)*.118*Math.min(1,scale*1.5)*(.82+.22*broad+.18*medium);
    const light=4.15*grain+5*broad+stripe;
    const warm=field(x/18,y/18,256)*3;
    p[i]+=mix*(76+light+warm-p[i]);
    p[i+1]+=mix*(107+light-p[i+1]);
    p[i+2]+=mix*(60+.76*light-warm*.5-p[i+2]);
  }
}
