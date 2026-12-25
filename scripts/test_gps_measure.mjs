import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../dist/gps-measure.js',import.meta.url),'utf8');
const {aggregateGps,measureGps,gpsProgressText}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
const origin={lat:59.249,lon:15.207},fix=(meters,accuracy,capturedAt)=>({...origin,lat:origin.lat+meters/111195,accuracy,capturedAt});
const samples=[fix(0,4,1),fix(1,3,2),fix(-1,4,3),fix(80,4,4)];
const result=aggregateGps(samples);
assert.equal(result.usedCount,3);assert.equal(result.sampleCount,4);assert.ok(Math.abs(result.lat-origin.lat)*111195<1);assert.ok(result.accuracy>=3);
assert.equal(result.capturedAt,3); // rejected jump must not supply timestamp
assert.throws(()=>aggregateGps([fix(0,12,1),fix(1,15,2)]),/otillräcklig/);
assert.throws(()=>aggregateGps([fix(0,8,1),fix(1,8,2)]),/osäker/);
assert.throws(()=>aggregateGps([fix(0,2,1),fix(40,2,2)]),/varierar/);
assert.equal(aggregateGps([fix(0,4,1),fix(0,4,1)]).sampleCount,1);
assert.ok(aggregateGps([fix(0,4,1)]).accuracy>=4); // no fake improvement
let cancelled=false,received=[],t=Date.now();
const geo={watchPosition(cb){setTimeout(()=>cb({coords:{latitude:origin.lat,longitude:origin.lon,accuracy:4},timestamp:t}),2);setTimeout(()=>cb({coords:{latitude:origin.lat,longitude:origin.lon,accuracy:3},timestamp:t+5}),7);setTimeout(()=>cb({coords:{latitude:origin.lat,longitude:origin.lon,accuracy:4},timestamp:t+8}),10);return 123},clearWatch(id){assert.equal(id,123);cancelled=true},getCurrentPosition(cb){cb({coords:{latitude:origin.lat,longitude:origin.lon,accuracy:4},timestamp:t})}};
const measured=await measureGps({geo,durationMs:35,acquireMs:100,onProgress:p=>received.push(p)});
assert.equal(measured.usedCount,3);assert.equal(cancelled,true);assert.ok(received.some(p=>p.phase==='sampling'));assert.equal(received[0].phase,'acquiring');assert.match(gpsProgressText(received.at(-1)),/mätningar/);
let stopped=false;await assert.rejects(measureGps({geo:{watchPosition(){return 9},clearWatch(){stopped=true}},acquireMs:20,durationMs:10}),/i tid/);assert.ok(stopped);
await assert.rejects(measureGps({geo:{watchPosition(cb,err){err({code:1});return 1},clearWatch(){}},durationMs:10}),/Tillåt/);
const controller=new AbortController();let aborted=false;const pending=measureGps({geo:{watchPosition(){return 77},clearWatch(){aborted=true}},signal:controller.signal,acquireMs:100});controller.abort();await assert.rejects(pending,/avbröts/);assert.ok(aborted);
console.log('GPS fresh fix, filtering, conservative uncertainty, sparse samples, countdown, timeout, permission and cleanup passed');
