// Versioned source data. Slope values from the club's supplied PDF tables.
// Hole data: https://www.caddee.se/klubb/orebro-city-golf-country-club
// Mosjö hole 8 adjusted to par 4 according to the club development plan and 2026 par 70 table.
(function(root){
  const courses={
    gustavsvik:{name:'Gustavsvik',par:[5,3,4,3,4,4,4,3,4,5,4,5,4,3,4,4,3,4],index:[18,10,4,12,8,2,16,6,14,13,1,15,9,17,3,7,11,5],total:70,m:{54:[678,115],47:[642,106],40:[617,94]},w:{54:[733,126],47:[689,114],40:[641,106]}},
    mosjobanan:{name:'Mosjö',par:[4,4,3,5,3,4,4,4,4,4,4,4,3,5,4,3,4,4],index:[8,4,18,2,14,10,12,6,16,3,9,13,15,1,11,7,5,17],total:70,m:{65:[731,131],60:[689,125],54:[667,119],49:[632,109]},w:{60:[751,130],54:[724,128],49:[679,117],42:[647,108]}},
    'pay-and-play':{name:'Pay & Play',par:[3,3,3,3,3,3,4,4,3],index:[5,13,11,9,17,15,1,3,7],total:58,m:{senior:[550,77],knatte:[498,64]},w:{senior:[572,81],knatte:[524,70]}}
  };
  const alphabet='0123456789ABCDEFGHJKMNPQRSTVWXYZ';
  const teeLabel=t=>t==='senior'?'Seniortee':t==='knatte'?'Knattetee':t;
  function normalizeCode(s){return String(s).toUpperCase().replace(/[-\s]/g,'').replace(/O/g,'0').replace(/[IL]/g,'1')}
  const validCode=s=>/^(?:[0-9A-HJKMNP-TV-Z]{6}|[0-9A-HJKMNP-TV-Z]{20})$/.test(s);
  function randomCode(){return Array.from(crypto.getRandomValues(new Uint8Array(6)),b=>alphabet[b&31]).join('')}
  function parseHcp(s,max=540){const v=String(s).trim().replace(',','.'); if(!/^[+-]?\d{1,2}(\.\d)?$/.test(v))return null;const n=Math.round(Number(v.replace(/^\+/,'-'))*10);return n>=-40&&n<=max?n:null}
  const formatHcp=h=>(h<0?'+':'')+(Math.abs(h)/10).toFixed(1).replace('.',',');
  // Integer arithmetic preserves published interval boundaries; .5 rounds toward +infinity.
  function playingHcp(c,g,t,h){
    // Two published interval exceptions; preserve club table results.
    if(g==='w'&&c==='gustavsvik'&&t==='40'&&h===452)return 36;
    if(g==='w'&&c==='pay-and-play'&&t==='knatte'&&h===372)return 18;
    const [cr,slope]=courses[c][g][t];return Math.floor((h*slope+(cr-courses[c].total*10)*113+565)/1130)}
  function extra(ch,index){return ch>=0?Math.floor(ch/18)+(index<=ch%18?1:0):-(Math.floor(-ch/18)+(index>18-(-ch%18)?1:0))}
  function points(r,i){const s=r.s.charAt(i);if(s==='-'||!s)return null;if(s==='X')return 0;const c=courses[r.c],n=playingHcp(r.c,r.g,r.t,r.h);return Math.max(0,2+c.par[i]+extra(n,c.index[i])-parseInt(s,36))}
  function stats(r){const c=courses[r.c];let strokes=0,score=0,played=0,picked=false;for(let i=0;i<c.par.length;i++){const p=points(r,i);if(p===null)continue;played++;score+=p;if(r.s[i]==='X')picked=true;else strokes+=parseInt(r.s[i],36)}return{strokes,score,played,picked,holes:c.par.length}}
  function validBase(r){return !!r&&r.v===1&&Object.hasOwn(courses,r.c)&&['m','w'].includes(r.g)&&Object.hasOwn(courses[r.c][r.g],r.t)&&Number.isInteger(r.h)&&r.h>=-40&&r.h<=540&&Number.isInteger(r.d)&&r.d>=0&&typeof r.s==='string'&&r.s.length===courses[r.c].par.length&&/^[1-9A-X-]*$/.test(r.s)&&typeof r.f==='boolean'&&Number.isInteger(r.n)&&r.n>=0}
  function valid(r){
    const nameOk=n=>typeof n==='string'&&n.trim().length>0&&n.length<=24;
    if(!validBase(r)||typeof r.t!=='string'||(r.name!==undefined&&!nameOk(r.name)))return false;
    return r.players===undefined || (Array.isArray(r.players)&&r.players.length<=3&&r.players.every(p=>
      p&&nameOk(p.name)&&typeof p.t==='string'&&validBase({...r,g:p.g,h:p.h,t:p.t,s:p.s})));
  }
  root.GvikScore={courses,alphabet,teeLabel,normalizeCode,validCode,randomCode,parseHcp,formatHcp,playingHcp,extra,points,stats,valid};
})(globalThis);
