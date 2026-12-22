import assert from 'node:assert/strict';
import '../dist/score-engine.js';
const E=globalThis.GvikScore;
assert.equal(E.parseHcp('+1,4'),-14);
assert.equal(E.parseHcp('54,0'),540);
assert.equal(E.parseHcp('55'),null);
assert.equal(E.parseHcp(''),null);
assert.equal(E.playingHcp('gustavsvik','m','54',184),17);
assert.equal(E.playingHcp('gustavsvik','m','54',540),53);
assert.equal(E.playingHcp('mosjobanan','w','60',-40),0);
assert.equal(E.playingHcp('pay-and-play','m','senior',540),34);
for(const [id,c] of Object.entries(E.courses)){
  assert.equal(c.par.reduce((a,b)=>a+b),id==='pay-and-play'?29:70);
  assert.equal(new Set(c.index).size,c.par.length);
  for(const [g,tees] of [['m',c.m],['w',c.w]])for(const t of Object.keys(tees))for(let h=-40;h<=540;h++){
    const ch=E.playingHcp(id,g,t,h);
    const extras=c.index.map(i=>E.extra(ch,i));
    if(c.par.length===18)assert.equal(extras.reduce((a,b)=>a+b),ch);
    const r={v:1,c:id,g,t,h,d:20000,s:c.par.map((p,i)=>(Math.max(1,p+extras[i])).toString(36).toUpperCase()).join(''),f:false,n:0};
    assert.ok(E.valid(r));
    for(let i=0;i<c.par.length;i++)assert.equal(E.points(r,i),Math.max(0,2+c.par[i]+extras[i]-Math.max(1,c.par[i]+extras[i])));
  }
}
let r={v:1,c:'gustavsvik',g:'m',t:'54',h:184,d:20000,s:'5X'+'-'.repeat(16),f:false,n:0};
assert.equal(E.points(r,0),2);
assert.equal(E.points(r,1),0);
assert.equal(E.points(r,2),null);
assert.deepEqual(E.stats(r),{strokes:5,score:2,played:2,picked:true,holes:18});
assert.equal(E.valid({...r,f:true}),true);
assert.deepEqual(E.stats({...r,f:true}),E.stats(r));
assert.ok(E.valid({...r,s:'-'.repeat(18),f:true}));
const codes=Array.from({length:1000},()=>E.randomCode());
for(const c of codes){assert.match(c,/^[0-9A-HJKMNP-TV-Z]{6}$/);assert.ok(E.validCode(c))}
assert.ok(E.validCode('0123456789ABCDEFGHJK'));
assert.ok(E.validCode(E.normalizeCode('o1-i2-3a')));
for(const c of ['A1234','A123456','A1234O','abcdefghijklmnopqrst',''])assert.equal(E.validCode(c),false);
console.log('All 18 tee/rating combinations, every handicap tenth, 9-hole allocation, scoring and codes passed');
assert.equal(E.playingHcp('gustavsvik','w','40',452),36);
assert.equal(E.playingHcp('pay-and-play','w','knatte',372),18);
