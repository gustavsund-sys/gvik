export function moveZoneVertex(hole,zoneId,vertex,point){
 const zone=hole.zones.find(z=>z.id===zoneId&&z.shape==='polygon');
 const part=zone?.parts[vertex?.part],ring=vertex?.hole===-1?part?.points:part?.holes?.[vertex?.hole]?.points;
 const old=ring?.[vertex?.point];
 if(!old||!Number.isFinite(point.lat)||!Number.isFinite(point.lon)||Math.abs(point.lat)>90||Math.abs(point.lon)>180)return false;
 const {lat,lon}=old;
 // Coincident vertices, including inner-ring boundaries, move together.
 for(const z of hole.zones){
  if(z.shape!=='polygon')continue;
  for(const p of z.parts)for(const r of [p.points,...(p.holes||[]).map(h=>h.points)])for(const v of r){
   if(Math.hypot((v.lon-lon)*Math.cos(lat*Math.PI/180),v.lat-lat)<.00000005)Object.assign(v,point);
  }
 }
 return true;
}
