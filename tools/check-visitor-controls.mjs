// Test real controls, camera and Three.js geometry in Node without a browser,
// network or renderer. Resolve the viewer's vendored "three" import map.
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { WalkNet } from '../src/routing.js';
const three = new URL('../src/vendor/three.module.min.js',import.meta.url);
const hook = 'export function resolve(s,c,next){return s==="three"?{url:' + JSON.stringify(three.href) +
  ',shortCircuit:true}:next(s,c)}';
register('data:text/javascript,'+encodeURIComponent(hook),import.meta.url);
const THREE = await import('three');
const {TwinControls} = await import('../src/controls.js');
const {visitorControls} = await import('../src/visitor-controls.js');

class Surface extends EventTarget {
  style = {};
  capture = new Set();
  getBoundingClientRect() { return {left:0,top:0,width:116,height:116}; }
  setPointerCapture(id) { this.capture.add(id); }
  releasePointerCapture(id) { this.capture.delete(id); }
  hasPointerCapture(id) { return this.capture.has(id); }
}
globalThis.window = new EventTarget();
globalThis.document = new EventTarget();
globalThis.matchMedia = ()=>({matches:false});
globalThis.innerHeight = 800;
const canvas = new Surface(), stick = new Surface(), thumb = {style:{},offsetWidth:36};
stick.querySelector=()=>thumb;
const camera = new THREE.PerspectiveCamera(40,1.5,.3,9000);
const scene = new THREE.Scene();
const data = {bounds:[-50,-50,50,50], roads:[],walk:{
  nodes:[0,0,0,200,0,0,-200,100,0,200,0,0],edges:[[0,1,0],[0,2,0],[2,3,0],[3,1,0]],
}};
const terrain = {height:()=>100,worldY:()=>0};
const trees = {cutaway:{value:new THREE.Vector3()}};
const buildings = {
  recs:[{outer:[[8,-2],[12,-2],[12,2],[8,2]]}],
  at:(x,h,z)=>x>=8 && x<=12 && Math.abs(z)<=2 && h<6 ? 0 : -1,
};
let goal = new THREE.Vector3(20,0,0);
const controls = new TwinControls(camera,canvas,{
  cast:()=>({point:goal}),groundY:()=>0,bounds:{minX:-50,maxX:50,minZ:-50,maxZ:50},
});
const player={id:'test',x:0,y:0,yaw:Math.PI/2,distance:0};
const movement=visitorControls({camera,controls,scene,terrain,trees,buildings,sky:{night:0},
  net:new WalkNet(data),data,canvas,stick});
const fire=(el,type,props)=>el.dispatchEvent(Object.assign(new Event(type,{cancelable:true}),props));
const key=(code,down)=>fire(window,down?'keydown':'keyup',{code,key:code});
const point=(el,type,x,y)=>fire(el,type,{clientX:x,clientY:y,button:0,pointerId:1});
function tick(seconds) {
  for(let i=0; i<Math.round(seconds*30); i++) {
    const {x,y}=player;
    movement.update(player,1/30);
    assert.ok(Math.hypot(player.x-x,player.y-y)<=4.71/30,'no remote position jumps');
    assert.equal(buildings.at(player.x,1,-player.y),-1,'no wall crossing');
    assert.ok(camera.position.toArray().every(Number.isFinite),'camera remains finite');
  }
}
const original=controls.target.clone();
movement.enter(player);
assert.equal(controls.enabled,false);
const peer={id:'peer',x:1.6,y:0,yaw:-Math.PI/2};
function verifyPair() {
  const screenPoint=(p,h)=>new THREE.Vector3(p.x,h,-p.y).project(camera);
  assert.ok(Math.abs(controls.target.x-(player.x+peer.x)/2)<.001);
  assert.ok(Math.abs(controls.target.z+(player.y+peer.y)/2)<.001);
  assert.ok(Math.abs(screenPoint(peer,1.35).x-screenPoint(player,1.35).x)>.35);
  for (const p of [player,peer]) for (const h of [.4,2.42]) {
    const v=screenPoint(p,h);
    assert.ok(Math.abs(v.x)<.82 && Math.abs(v.y)<.88 && Math.abs(v.z)<1,'pair in frame');
  }
}
movement.greet(peer); tick(.25);
verifyPair();
camera.aspect=390/844; camera.updateProjectionMatrix();
tick(1); verifyPair();
movement.greet(null); tick(.8);
assert.equal(controls.target.x,player.x);
peer.x=5; movement.greet(peer); tick(.2);
verifyPair();
assert.ok(controls.dist<21);
peer.x+=.15; tick(1);
assert.equal(controls.target.x,player.x,'peer movement restores the regular camera');
movement.greet(peer); tick(.2);
assert.equal(controls.target.x,player.x,'distant peers do not reframe the camera');
camera.aspect=1.5; camera.updateProjectionMatrix();
peer.x=1.6; movement.greet(peer); movement.setView('front'); tick(.8);
assert.equal(controls.target.x,player.x,'explicit view cancels greeting');
movement.setView('behind');
movement.greet(peer);
movement.stop(); tick(.8);
assert.equal(controls.target.x,player.x,'stop clears greeting');
movement.teleport(player,6,0);
movement.greet({id:'near-wall',x:6,y:1.6,yaw:0});
tick(.2);
assert.ok(camera.position.x<player.x && controls.pitch<.6,'choose the open side of the pair');
movement.teleport(player,0,0);
movement.greet(peer);
peer.yaw+=.2; tick(.8);
assert.equal(controls.target.x,player.x,'peer heading changes cancel greeting');
movement.greet(peer);
point(canvas,'pointerdown',23,25);
point(canvas,'pointermove',51,32);
point(canvas,'pointerup',51,32);
tick(.8);
assert.equal(controls.target.x,player.x,'manual orbit clears greeting');
movement.setView('behind');
movement.greet(peer);
key('KeyW',true); tick(1);
assert.equal(controls.target.x,player.x,'walking cancels pair framing');
assert.ok(player.walking && player.x>1.3 && player.x<=1.75);
key('ShiftLeft',true); tick(3);
assert.ok(player.x>7.5 && player.x<=7.72);
fire(window,'blur');
const paused=player.distance;
tick(.3); assert.equal(player.distance,paused);
window.closest=()=>true;
key('KeyW',true); tick(.5); key('KeyW',false);
assert.equal(player.distance,paused,'editing a message must not move the visitor');
delete window.closest;
movement.teleport(player,0,0);
movement.greet(peer);
point(stick,'pointerdown',58,58);
point(stick,'pointermove',58,1);
tick(1);
assert.ok(player.x>1.3 && thumb.style.translate);
assert.equal(controls.target.x,player.x,'joystick cancels greeting');
point(stick,'pointerup',58,1);
tick(.6);
assert.equal(thumb.style.translate,'');
assert.equal(player.walking,false);
const angle=controls.yaw;
point(canvas,'pointerdown',15,30);
point(canvas,'pointermove',94,55);
point(canvas,'pointerup',94,55);
tick(.5);
assert.ok(Math.abs(controls.yaw-angle)>.2 && !player.walking,'drag rotates without a tap');
movement.setView('overhead'); tick(1);
assert.ok(controls.dist>24 && controls.pitch>1);
movement.setView('front'); tick(1);
assert.ok(controls.dist<7);
movement.setView('behind');

movement.teleport(player,0,0);
movement.greet(peer);
point(canvas,'pointerdown',50,50); point(canvas,'pointerup',50,50);
assert.ok(scene.getObjectByName('Visitor destination'));
tick(7);
assert.ok(player.y>9,'walk around the building');
tick(20);
assert.ok(Math.hypot(player.x-20,player.y)<.01 && !player.walking);
assert.ok(!scene.getObjectByName('Visitor destination'));

movement.teleport(player,0,0);
const buddy={id:'friend',x:20,y:0};
movement.greet(peer);
assert.ok(movement.follow(player,buddy));
tick(12);
assert.equal(movement.following,buddy.id);
assert.ok(Math.abs(Math.hypot(player.x-buddy.x,player.y-buddy.y)-1.5)<.16);
buddy.x+=4; tick(3);
assert.ok(player.x>22);
key('ArrowDown',true); tick(.4);
assert.equal(movement.following,null);
key('ArrowDown',false); tick(.6);
// Meeting points come from a server without building geometry.
movement.teleport(player,8.6,0);
assert.equal(player.x,8.6);
for (let i=0;i<45;i++) {
  const {x,y}=player;
  movement.update(player,1/30);
  assert.ok(Math.hypot(player.x-x,player.y-y)<=1.751/30);
}
assert.ok(player.x<7.72 && !player.walking,'a wall-adjacent meeting point can be left on foot');
movement.teleport(player,49,0);
player.yaw=Math.PI/2;
movement.setView('behind');
key('KeyW',true); tick(2); key('KeyW',false);
assert.ok(player.x<=49.61 && player.x>49.4,'stay inside the map');
movement.leave();
assert.ok(controls.enabled && controls.anim.to.target.equals(original));
assert.equal(scene.children.length,0);
assert.equal(trees.cutaway.value.z,0);
movement.enter(player);
tick(.5);
assert.equal(player.walking,false);
movement.leave();
assert.ok(controls.enabled);
console.log('PASS · two-person greeting, visitor keyboard, input focus, joystick, camera, collision, click-to-walk, moving target, speed and exit');
