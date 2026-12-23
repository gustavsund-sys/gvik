// Final grass grade in photo space, before 2x synthesis. Preserve the source
// luminance variation without carrying the winter photo's chroma into fairways.
export function naturalGrass(p,original,mask,labels){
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
  }
}
