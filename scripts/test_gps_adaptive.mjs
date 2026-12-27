import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../dist/gps-measure.js',import.meta.url),'utf8');
const lon=15.207,origin=59.249;
const point=meters=>({lat:origin+meters/111195,lon});
function harness(){
 let now=100000,idx=0,stops=0,requests=0,cb,oneShot;
 const timers=new Map(),add=(f,delay,loop=0)=>{timers.set(++idx,{at:now+delay,f,loop});return idx};
 const context=vm.createContext({Date:{now:()=>now},setTimeout:add,clearTimeout:i=>timers.delete(i),setInterval:(f,d)=>add(f,d,d),clearInterval:i=>timers.delete(i)});
 vm.runInContext(source.replaceAll('export function','function'),context);
 const tick=ms=>{const end=now+ms;while(true){const next=[...timers].sort((a,b)=>a[1].at-b[1].at)[0];if(!next||next[1].at>end)break;
 const [id,x]=next;now=x.at;if(x.loop)x.at+=x.loop;else timers.delete(id);x.f()}now=end};
 const geo={watchPosition(fn){cb=fn;return 0},clearWatch(id){assert.equal(id,0);stops++},getCurrentPosition(fn){oneShot=fn;requests++}};
 const send=(offset=0,accuracy=3,age=0,once=false)=>(once?oneShot:cb)({coords:{latitude:point(offset).lat,longitude:lon,accuracy},timestamp:now-age});
 return {context,run:(zones=[])=>context.measureGps({geo,zones}),tick,send,stats:()=>[stops,requests,timers.size]};
}
{
 const t=harness(),p=t.run();t.send();t.tick(1000);t.send(.25);t.tick(1000);t.send(-.25);
 assert.deepEqual(t.stats(),[1,0,0]);const result=await p;assert.equal(result.usedCount,3);assert.ok(result.accuracy>=3);
 t.tick(6000);assert.deepEqual(t.stats(),[1,0,0]);
}
for(const [kind,zones] of [['edge',[{...point(10),radius:10}]],['poor',[]],['drift',[]],['burst',[]]]){
 const t=harness(),p=t.run(zones);
 for(let i=0;i<5;i++){if(i)t.tick(kind==='burst'?100:1000);t.send(kind==='drift'?i:0,kind==='poor'?6:3)}
 assert.equal(t.stats()[0],0,kind);t.tick(5000);await p;assert.equal(t.stats()[0],1,kind);
}
{
 const t=harness(),p=t.run();t.send();t.tick(1450);assert.equal(t.stats()[1],1);t.send(0,3,0,true);t.tick(1450);t.send(0,3,0,true);
 assert.equal((await p).usedCount,3);assert.deepEqual(t.stats(),[1,2,0]);
}
{
 const t=harness(),p=t.run();t.send();t.tick(1000);t.send(.2);t.tick(1000);t.send(80,1);t.tick(1000);t.send(-.2);t.tick(2000);
 const fix=await p;assert.equal(fix.usedCount,3);assert.ok(Math.abs(fix.lat-origin)*111195<.3);
}
{
 const t=harness();const ring=r=>({points:[[-1,-1],[1,-1],[1,1],[-1,1]].map(([x,y])=>({...point(y*r),lon:lon+x*r/56000}))});
 const zone={shape:'polygon',parts:[{...ring(50),holes:[ring(10)]}]};
 assert.ok(t.context.nearBoundary({...point(10),accuracy:3},[zone]));
 assert.ok(!t.context.nearBoundary({...point(25),accuracy:3},[zone]));
 assert.ok(t.context.nearBoundary({...point(49),accuracy:3},[zone]));
 const fix=t.context.aggregateGps([{...point(0),accuracy:4,capturedAt:1},{...point(1),accuracy:4,capturedAt:2},{...point(5),accuracy:1,capturedAt:3}]);
 assert.ok((fix.lat-origin)*111195<4);assert.ok(fix.accuracy>=4);
}
console.log('GPS simulation: stable watch 2s, 0 extra requests; edge/noise 5s; sparse watch 2 fallback requests. Cleanup and uncertainty verified.');
