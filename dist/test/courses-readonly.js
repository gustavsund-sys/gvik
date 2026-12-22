import { initializeApp } from 'https://www.gstatic.com/firebasejs/12.3.0/firebase-app.js';
import { doc, getDocFromServer, getFirestore, onSnapshot } from 'https://www.gstatic.com/firebasejs/12.3.0/firebase-firestore.js';

const app = initializeApp({
  apiKey: 'AIzaSyAalBmZPF_E8fyTNWrhGqPDZ4qPm666G7o',
  authDomain: 'gvik-3d311.firebaseapp.com',
  projectId: 'gvik-3d311',
  storageBucket: 'gvik-3d311.firebasestorage.app',
  messagingSenderId: '800310802643',
  appId: '1:800310802643:web:b861f68f285bdf108b7c26'
}, 'cesium-test');

const db = getFirestore(app);
const courseIds = new Set(['gustavsvik', 'mosjobanan', 'pay-and-play']);

function checkedCourseId(courseId) {
  if (!courseIds.has(courseId)) throw new Error('invalid-course');
  return courseId;
}

export async function loadCourseConfig() {
  return (await loadCourseConfigSnapshot())?.config || null;
}

export async function loadCourseConfigSnapshot(courseId = 'gustavsvik') {
  const snapshot = await getDocFromServer(doc(db, 'courses', checkedCourseId(courseId)));
  if (!snapshot.exists()) return null;
  const data = snapshot.data();
  return typeof data.configJson === 'string' ? { config: JSON.parse(data.configJson), revision: Number(data.sourceRevision) || 0 } : null;
}

// Deliver only server-confirmed snapshots, not stale SDK cache or optimistic writes.
export function watchCourseConfig(courseId,onUpdate,onError) {
  return onSnapshot(doc(db,'courses',checkedCourseId(courseId)),{includeMetadataChanges:true}, snapshot=>{
    if(snapshot.metadata.fromCache||snapshot.metadata.hasPendingWrites||!snapshot.exists())return;
    const data=snapshot.data();
    if(typeof data.configJson!=='string')return;
    try{onUpdate({config:JSON.parse(data.configJson),revision:Number(data.sourceRevision)||0})}catch(error){console.warn('Course update:',error)}
  },onError);
}
