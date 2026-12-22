import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const read=f=>readFileSync(new URL('../dist/'+f,import.meta.url),'utf8');
const app=read('index.html'),chooser=read('valj-bana.html'),css=read('score.css');
const redirect=app.match(/<script>([\s\S]*?)<\/script>/)[1];
const base='https://example.test/gvik/';
function destination(search){
  let replaced=null;
  vm.runInNewContext(redirect,{URL,location:{href:base+search,replace:url=>replaced=url}});
  return replaced;
}
assert.equal(destination(''),base+'valj-bana.html');
assert.equal(destination('?utm_source=chatgpt.com&detail=2'),base+'valj-bana.html?utm_source=chatgpt.com&detail=2');
assert.equal(destination('?course=invalid'),base+'valj-bana.html');
assert.equal(destination('?test'),null);
for(const course of ['gustavsvik','mosjobanan','pay-and-play'])assert.equal(destination('?course='+course),null);
const courses=[...chooser.matchAll(/data-course="([^"]+)" href="([^"]+)"/g)].map(([,course,href])=>({dataset:{course},href}));
assert.equal(courses.length,3);
vm.runInNewContext(chooser.match(/<script>([\s\S]*?)<\/script>/)[1],{URL,location:{href:base+'valj-bana.html?detail=2'},document:{querySelectorAll:()=>courses}});
for(const link of courses){const url=new URL(link.href);assert.equal(url.pathname,'/gvik/');assert.equal(url.searchParams.get('detail'),'2');assert.equal(url.searchParams.get('course'),link.dataset.course)}
assert.match(app,/id="next-hole"[^>]*>[^<]*<\/button><button id="round-menu"/);
assert.equal((app.match(/id="round-menu"/g)||[]).length,1);
assert.match(app,/id="round-menu"[^>]*>[^<]*<\/button><button id="round-new"[^>]*hidden>Starta ny rond/);
assert.match(css,/#round-new\[hidden\]/);
assert.match(app,/id="score-actions"[^>]*hidden><button id="score-counter"[\s\S]*?<button id="score-card-button"[^>]*>Scorekort<\/button><\/div>/);
assert.match(css,/\.controls-collapsed #score-actions:not\(\[hidden\]\)\{display:grid!important;grid-template-columns:auto auto;pointer-events:auto\}/);
assert.match(css,/\.user-mode \.map-heading-row \.hole-step\{display:none!important\}/);
assert.doesNotMatch(read('tutorial.js'),/Pilarna bredvid hålnumret/);
assert.match(css,/#previous-hole\[hidden\]\+#map-title\{display:none\}/);
assert.match(css,/\.user-mode \.app-header \.brand-copy\{display:none\}/);
assert.match(app,/id="header-menu-toggle"[^>]*aria-controls="header-actions"/);
assert.match(css,/\.user-mode\.header-collapsed main\{height:100%;height:100dvh\}/);
assert.match(css,/#course-picker\{flex:1 1 0;min-width:0;width:0;max-width:none/);
console.log('Course selection, direct links, preserved parameters, overview controls and mobile course picker passed');
