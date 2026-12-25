import {randomInt} from 'node:crypto';
export const CODE_ALPHABET='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const JOIN_LIMIT=10,JOIN_WINDOW_MS=10*60*1000;
export function groupCode(){return Array.from({length:6},()=>CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join('')}
export function validCode(x){return typeof x==='string'&&(/^[A-HJ-NP-Z2-9]{6}$/.test(x)||/^[0-9A-F]{16}$/.test(x))}
export function nextJoinQuota(previous,now){
 const window=Math.floor(now/JOIN_WINDOW_MS);
 const count=previous?.window===window?previous.count:0;
 if(count>=JOIN_LIMIT)return null;
 return {window,count:count+1};
}
