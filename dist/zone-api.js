import {measureGps,renderGpsProgress} from './gps-measure.js?v=2';
import {memberApp,user,ready,watch,profile} from './member-data.js?v=2';
import {getFunctions,httpsCallable,connectFunctionsEmulator} from 'https://www.gstatic.com/firebasejs/12.3.0/firebase-functions.js';
const funcs=getFunctions(memberApp,'europe-west1');
const local=['localhost','127.0.0.1'].includes(location.hostname)&&new URLSearchParams(location.search).has('emulator');
if(local)connectFunctionsEmulator(funcs,'127.0.0.1',5001);
const invoke=httpsCallable(funcs,'zoneGolf',{timeout:15000});
export {user,ready,watch,profile};
export async function call(op,data={}){return (await invoke({op,...data})).data}
export const reqid=()=>crypto.randomUUID();
export {renderGpsProgress};
export async function gps({maxAccuracy=10,onProgress,signal,zones=[]}={}){
 const {lat,lon,accuracy,capturedAt}=await measureGps({maxAccuracy,onProgress,signal,zones});
 return {lat,lon,accuracy,capturedAt};
}
