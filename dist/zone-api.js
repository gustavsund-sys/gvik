import {memberApp,user,ready,watch} from './member-data.js?v=2';
import {getFunctions,httpsCallable,connectFunctionsEmulator} from 'https://www.gstatic.com/firebasejs/12.3.0/firebase-functions.js';
const funcs=getFunctions(memberApp,'europe-west1');
const local=['localhost','127.0.0.1'].includes(location.hostname)&&new URLSearchParams(location.search).has('emulator');
if(local)connectFunctionsEmulator(funcs,'127.0.0.1',5001);
const invoke=httpsCallable(funcs,'zoneGolf',{timeout:15000});
export {user,ready,watch};
export async function call(op,data={}){return (await invoke({op,...data})).data}
export const reqid=()=>crypto.randomUUID();
export async function gps(){
 if(!navigator.geolocation)throw Error('GPS stöds inte på den här enheten.');
 return new Promise((resolve,reject)=>navigator.geolocation.getCurrentPosition(p=>resolve({lat:p.coords.latitude,lon:p.coords.longitude,accuracy:p.coords.accuracy,capturedAt:p.timestamp}),e=>reject(Error(e.code===1?'Tillåt platsåtkomst för att checka in.':e.code===3?'GPS tog för lång tid. Försök igen.':'GPS-positionen kunde inte hämtas.')),{enableHighAccuracy:true,maximumAge:0,timeout:18000}));
}
