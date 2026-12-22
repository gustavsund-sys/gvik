import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';
const read=p=>fs.readFileSync(new URL('../dist/'+p,import.meta.url),'utf8');
function setup(){
  const listeners=new Map(),nodes=[];
  const map={addEventListener(type,fn,opts){assert(opts.capture&&opts.passive);listeners.set(type,fn)},removeEventListener(type,fn,capture){assert(capture);assert.equal(listeners.get(type),fn);listeners.delete(type)},parentElement:{append(node){nodes.push(node)}}};
  const window={};
  vm.runInNewContext(read('map-gesture.js'),{window,document:{getElementById:id=>id==='map'?map:null,createElement:()=>({setAttribute(){},remove(){nodes.splice(nodes.indexOf(this),1)}})}});
  return {listeners,nodes,show:window.GvikMapGesture.show};
}
for(const touch of [false,true]){
  for(const event of ['pointerdown','touchstart','mousedown','click','wheel','keydown']){
    const t=setup();t.show(touch);assert.equal(t.nodes.length,1);
    if(touch)assert(t.nodes[0].innerHTML.includes('Dra med fingret'));
    else for(const label of ['Flytta','Ändra vinkel','Zooma','Dra med vänsterknappen','Dra med högerknappen','Scrolla med mushjulet']) assert(t.nodes[0].innerHTML.includes(label));
    t.show(touch);assert.equal(t.nodes.length,1);
    t.listeners.get(event)();assert.equal(t.nodes.length,0);assert.equal(t.listeners.size,0);
    t.show(touch);assert.equal(t.nodes.length,0);
  }
  const t=setup();t.listeners.get('pointerdown')();t.show(touch);assert.equal(t.nodes.length,0);
}
assert.match(read('map-gesture.css'),/pointer-events:none/);
assert.match(read('map-gesture.css'),/prefers-reduced-motion:reduce/);
for(const page of ['index.html','test/index.html','test/baseline.html']){
  const html=read(page);
  assert.match(html,/map-gesture\.css\?v=2/);
  assert(html.indexOf('map-gesture.js?v=2')<html.indexOf('app.js?v=132'));
}
console.log('Gesture hints for mouse and touch, dismissal, early interaction and no repeat passed');
