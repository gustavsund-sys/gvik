import { initializeApp } from 'https://www.gstatic.com/firebasejs/12.3.0/firebase-app.js';
import { getAuth, signInWithEmailAndPassword, signOut } from 'https://www.gstatic.com/firebasejs/12.3.0/firebase-auth.js';
import { doc, getDocFromServer, getFirestore, onSnapshot, runTransaction, serverTimestamp } from 'https://www.gstatic.com/firebasejs/12.3.0/firebase-firestore.js';
import { mergeCourseConfigs } from './config-merge.js?v=1';

const app = initializeApp({
  apiKey: 'AIzaSyAalBmZPF_E8fyTNWrhGqPDZ4qPm666G7o',
  authDomain: 'gvik-3d311.firebaseapp.com',
  projectId: 'gvik-3d311',
  storageBucket: 'gvik-3d311.firebasestorage.app',
  messagingSenderId: '800310802643',
  appId: '1:800310802643:web:b861f68f285bdf108b7c26'
});

const db = getFirestore(app);
const auth = getAuth(app);
const builderUid = 'hJkbDc8jPkRD8xPmwQgzEJSlBwa2';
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
export async function signInBuilder(email, password) {
  const credential = await signInWithEmailAndPassword(auth, email, password);
  if (credential.user.uid !== builderUid) {
    await signOut(auth);
    throw new Error('not-authorized');
  }
  return credential.user;
}

export async function signOutBuilder() {
  await signOut(auth);
}

export async function saveCourseConfig(config, baseConfig, baseRevision, courseId = 'gustavsvik') {
  if (auth.currentUser?.uid !== builderUid) throw new Error('not-authorized');
  const ref = doc(db, 'courses', checkedCourseId(courseId));
  return runTransaction(db, async transaction => {
    const snapshot = await transaction.get(ref);
    const data = snapshot.exists() ? snapshot.data() : null;
    const remoteConfig = data?.configJson ? JSON.parse(data.configJson) : {};
    const remoteRevision = Number(data?.sourceRevision) || 0;
    const withoutZoneViews = ({zoneCameraViews, ...rest}) => rest;
    const result = remoteRevision === Number(baseRevision)
      ? { config: withoutZoneViews(config), conflicts: [] }
      : mergeCourseConfigs(withoutZoneViews(baseConfig || {}), withoutZoneViews(config), withoutZoneViews(remoteConfig));
    if (result.conflicts.length) {
      const error = new Error(`conflict:${result.conflicts.join(',')}`);
      error.code = 'course-conflict';
      error.conflicts = result.conflicts;
      throw error;
    }
    if (remoteConfig.zoneCameraViews !== undefined) result.config.zoneCameraViews = remoteConfig.zoneCameraViews;
    const revision = Date.now();
    transaction.set(ref, {
      configJson: JSON.stringify(result.config),
      schemaVersion: 1,
      sourceRevision: revision,
      updatedAt: serverTimestamp(),
      updatedBy: auth.currentUser.uid
    });
    return { config: result.config, revision };
  });
}

// A round code is a bearer credential. Hash before using it as a document ID.
async function roundRef(code) {
  if (!/^(?:[0-9A-HJKMNP-TV-Z]{6}|[0-9A-HJKMNP-TV-Z]{20})$/.test(code)) throw new Error('invalid-code');
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(code));
  return doc(db, 'rounds', Array.from(new Uint8Array(hash), x=>x.toString(16).padStart(2,'0')).join(''));
}
export async function loadRound(code) {
  const snapshot = await getDocFromServer(await roundRef(code));
  return snapshot.exists() ? snapshot.data() : null;
}
export async function saveRound(code, data, base) {
  const ref = await roundRef(code);
  return runTransaction(db, async tx => {
    const snapshot = await tx.get(ref);
    if (base === 0 && snapshot.exists()) throw new Error('round-code-collision');
    if (base !== 0 && (!snapshot.exists() || snapshot.data().n !== base)) throw new Error('round-conflict');
    const next = {...data, n:base+1};
    tx.set(ref,next);
    return next.n;
  });
}
