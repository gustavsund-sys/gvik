import {memberApp,user} from './member-data.js?v=2';
import {getFirestore, doc, runTransaction, serverTimestamp} from 'https://www.gstatic.com/firebasejs/12.3.0/firebase-firestore.js';

export function cleanZoneCamera(view){
 const finite=(v,min,max)=>typeof v==='number'&&Number.isFinite(v)&&v>=min&&v<=max;
 if(!view||!finite(view.lon,-180,180)||!finite(view.lat,-90,90)||!finite(view.height,0,10000)||!finite(view.heading,0,Math.PI*2)||!finite(view.pitch,-Math.PI/2,Math.PI/2)||!finite(view.roll,-Math.PI*2,Math.PI*2))throw Error('Ogiltig kameravy.');
 return Object.fromEntries(['lon','lat','height','heading','pitch','roll'].map(k=>[k,view[k]]));
}
export function updateZoneCamera(config,hole,mode,view){
 if(!Number.isInteger(hole)||hole<1||hole>18||!['hole','green'].includes(mode))throw Error('Ogiltigt hål eller vy.');
 const views={...config.zoneCameraViews},pair={...views[hole]};
 if(view===null)delete pair[mode];else pair[mode]=cleanZoneCamera(view);
 if(Object.keys(pair).length)views[hole]=pair;else delete views[hole];
 return {...config,zoneCameraViews:views};
}
export async function saveZoneCamera(courseId,hole,mode,view){
 const u=user();
 if(u?.uid!=='hJkbDc8jPkRD8xPmwQgzEJSlBwa2')throw Error('Administratörsbehörighet krävs.');
 if(!['pay-and-play','gustavsvik','mosjobanan'].includes(courseId)||(courseId==='pay-and-play'&&hole>9))throw Error('Ogiltig bana eller hål.');
 const ref=doc(getFirestore(memberApp),'courses',courseId);
 await runTransaction(getFirestore(memberApp),async tx=>{
  const snapshot=await tx.get(ref);
  if(!snapshot.exists()||typeof snapshot.data().configJson!=='string')throw Error('Bankonfigurationen saknas. Spara den först i kartbyggaren.');
  const data=snapshot.data(),config=updateZoneCamera(JSON.parse(data.configJson),hole,mode,view);
  tx.update(ref,{configJson:JSON.stringify(config),sourceRevision:Math.max(Date.now(),(Number(data.sourceRevision)||0)+1),updatedAt:serverTimestamp(),updatedBy:u.uid});
 });
}
