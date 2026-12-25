import {initializeApp} from 'https://www.gstatic.com/firebasejs/12.3.0/firebase-app.js';
import {getAuth,createUserWithEmailAndPassword,signInWithEmailAndPassword,sendEmailVerification,sendPasswordResetEmail,signOut,onAuthStateChanged,reload,updateProfile} from 'https://www.gstatic.com/firebasejs/12.3.0/firebase-auth.js';
import {getFirestore,doc,collection,getDocFromServer,getDocsFromServer,setDoc,deleteDoc} from 'https://www.gstatic.com/firebasejs/12.3.0/firebase-firestore.js';
// Separate session from the map builder.
const app=initializeApp({
 apiKey:'AIzaSyAalBmZPF_E8fyTNWrhGqPDZ4qPm666G7o',authDomain:'gvik-3d311.firebaseapp.com',projectId:'gvik-3d311',appId:'1:800310802643:web:b861f68f285bdf108b7c26'
},'tee-club-members');
const auth=getAuth(app),db=getFirestore(app);auth.languageCode='sv';
const E=window.GvikScore;
export const user=()=>auth.currentUser;
export const ready=()=>auth.authStateReady();
export const watch=fn=>onAuthStateChanged(auth,fn);
export const login=(email,password)=>signInWithEmailAndPassword(auth,email,password);
export async function register(email,password,name){
 const {user}=await createUserWithEmailAndPassword(auth,email,password);
 await updateProfile(user,{displayName:name});
 await sendEmailVerification(user);
}
export const verify=()=>sendEmailVerification(user());
export const reset=email=>sendPasswordResetEmail(auth,email);
export const logout=()=>signOut(auth);
export async function check(){if(user()){await reload(user());await user().getIdToken(true)}return user()}
function owner(){const u=user();if(!u?.emailVerified)throw Error('verify');return u.uid}
const member=uid=>doc(db,'members',uid);
export async function profile(){return (await getDocFromServer(member(owner()))).data()||null}
export const saveProfile=p=>setDoc(member(owner()),p);
export async function link(code,uid=owner()){
 if(uid!==owner()||!E.validCode(code))throw Error('invalid-round');
 await setDoc(doc(db,'members',uid,'savedRounds',code),{saved:true});
}
export const unlink=code=>deleteDoc(doc(db,'members',owner(),'savedRounds',code));
export async function codes(){return (await getDocsFromServer(collection(db,'members',owner(),'savedRounds'))).docs.map(x=>x.id).filter(E.validCode)}
export async function load(code){
 if(!E.validCode(code))return null;
 const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(code));
 const id=Array.from(new Uint8Array(hash),x=>x.toString(16).padStart(2,'0')).join('');
 const r=(await getDocFromServer(doc(db,'rounds',id))).data();return E.valid(r)?r:null;
}
export {app as memberApp};
