// Offline mesh, clearance and camera checks. Run with Node 22.15+.
import { registerHooks } from 'node:module';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import assert from 'node:assert/strict';
import { WalkNet } from '../src/routing.js';

// Mirror the viewer's import map and read the actual binary assets locally.
const file = path=>new URL('../'+path,import.meta.url);
registerHooks({
  resolve(spec,ctx,next) {
    return next(spec==='three' ? file('src/vendor/three.module.min.js').href : spec,ctx);
  },
});
const THREE=await import('three');
const { GLTFLoader }=await import('../src/vendor/GLTFLoader.js');
const { Terrain,buildTrees }=await import('../src/world.js');
const { addFestivalSet }=await import('../src/festival-set.js');
const { festivalSite:site,festivalGround,festivalPhotoBase }=await import('../src/festival-site.js');
const { capacity,activityPose,residentAt,loop }=await import('../src/festival-motion.js');
GLTFLoader.prototype.loadAsync=function(url) {
  const bytes=readFileSync(file('src/'+url.split('?')[0]));
  return this.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),'');
};

const data=JSON.parse(readFileSync(file('data/campus.json')));
const net=new WalkNet(data), spec=data.terrain;
const raw=readFileSync(file('data/'+spec.file));
const bytes=raw[0]===0x1f ? gunzipSync(raw) : raw;
const delta=new Int16Array(bytes.buffer,bytes.byteOffset,bytes.length/2);
const heights=new Float32Array(spec.nx*spec.ny);
for(let i=0,value=0;i<delta.length;i++){
  value=i%spec.nx===0 ? delta[i] : value+delta[i];
  heights[i]=spec.base+value*spec.unit;
}
const terrain=new Terrain(spec,heights,data.bounds);

const scene=new THREE.Scene();
const set=await addFestivalSet({scene,terrain,data,redraw(){}});
assert.equal(set.parent,null);
set.updateMatrixWorld(true);
const {colliders,cups}=set.userData;
const {coffee,stage,photo,arch,seats}=site;
const level=({x,y})=>festivalGround(terrain,x,y);
const clearance=p=>Math.min(...colliders.map(c=>Math.hypot(p.x-c.x,p.y-c.y)-c.r));
const close=(a,b)=>assert(Math.abs(a-b)<.003,[a,b].join(' vs '));

assert.deepEqual(cups.map(c=>c.name),['Latte','IcedCoffee','Cocoa']);
for(const cup of cups) {
  assert(cup.isMesh && cup.geometry.attributes.color);
  const box=cup.geometry.boundingBox;
  close(box.max.y,.0625);
  close(box.min.y,-.0625);
  close(box.max.x,.0425);
}
const geometryNames=new Set();
set.traverse(o=>{
  if(o.isInstancedMesh) {
    geometryNames.add(o.name);
    assert(o.geometry.attributes.color);
    assert(o.boundingSphere.radius>0);
  }
});
for(const id of ['ArtsStage','LightGarland','RaceArch','RacePennant','RaceCone',
  'PhotoTerrace','BrewBar','FestBench','LowTable','FestPlanter','ArtsLantern']) {
  assert(geometryNames.has(id),id);
}

const ray=new THREE.Raycaster();
function first(origin,direction) {
  ray.set(origin,direction.normalize());
  return ray.intersectObject(set)[0];
}
function floorAt(p,offset) {
  const origin=new THREE.Vector3(p.x,level(p)+offset+.6,-p.y);
  const hit=first(origin,new THREE.Vector3(0,-1,0));
  assert(hit,JSON.stringify(p));
  close(hit.point.y,level(p)+offset);
}
for(const seat of seats) floorAt(seat,site.seatHeight);
// The centre line itself is a joint between the floorboards.
for(const dx of [-.09,.09]) floorAt({...stage.artist,x:stage.artist.x+dx},stage.lift);
for(const p of [coffee.barista,coffee.customer]) {
  floorAt(p,-.004);
  assert(clearance(p)>.27);
}
floorAt({x:coffee.x,y:coffee.y-.45},1.035);
const eye=new THREE.Vector3(coffee.x,level(coffee)+1.615,-coffee.customer.y);
const obstruction=first(eye,new THREE.Vector3(0,0,-1));
assert(!obstruction || obstruction.distance>1.65,'The counter hides the server');

// Sample all room positions rather than assuming the visual grid matches
// the motion planner. A standing avatar uses a 19 cm movement radius.
function spot(kind,slot) {
  return activityPose({kind,slot,start:0},4100,0,[]);
}
for(let i=0;i<capacity.concert;i++) {
  const p=spot('concert',i);
  assert(clearance(p)>.35,'Blocked dance spot '+i);
  close(level(p),level(stage));
}
for(const id of ['june','sam']){
  for(let t=0;t<48000;t+=120) {
    const p=residentAt(id,0,t,[]);
    if(p.pose!=='sit') assert(clearance(p)>.18,id+' at '+t);
  }
}
const orders=Array.from({length:capacity.coffee},(_,slot)=>({
  slot,when:6500+slot*10750,who:String(slot),flavour:'maple',
}));
for(const order of orders){
  const a={kind:'coffee',slot:order.slot,pickup:order.when,id:order.who,start:0};
  for(let t=0;t<order.when+7500;t+=120){
    assert(clearance(activityPose(a,t,0,orders))>.24,'Queue hits a fixture at '+t);
  }
}
const road=net.snap(arch.x,arch.y);
assert(road.d<.001);
for(let d=0;d<loop.length;d+=.15) {
  const p=loop.at(d);
  assert(clearance(p)>.76,'Race obstructed at '+d);
}

// Check the framing of the UTSC name, front-row shoes and every face with
// the same perspective as the group photograph. No browser or GPU needed.
const base=festivalPhotoBase(terrain), view=photo.camera;
const camera=new THREE.PerspectiveCamera(view.fov,16/9,.01,100);
camera.position.set(view.x,base+view.z,-view.y);
camera.lookAt(photo.x,base+view.targetZ,-photo.y);
camera.updateMatrixWorld();
function frame(x,y,h) {
  const v=new THREE.Vector3(x,base+h,-y).project(camera);
  assert(Math.max(Math.abs(v.x),Math.abs(v.y))<.995,'Outside portrait frame');
  return v;
}
const bottom=frame(photo.x,photo.y+1.476,3.187).y;
const trees=buildTrees(data,terrain,1).group;
trees.updateMatrixWorld(true);
for(const q of [-1,1]) {
  frame(photo.x+q*4.22,photo.y+2.12,4.96);
  const tip=new THREE.Vector3(photo.x+q*4.115,base+4.783,-photo.y-1.582);
  const toLight=tip.sub(camera.position), length=toLight.length();
  ray.set(camera.position,toLight.normalize());
  const hit=ray.intersectObject(trees)[0];
  assert(!hit || hit.distance>length,'Tree obscures a portrait lamp');
}
for(let i=0;i<capacity.photo;i++) {
  const p=spot('photo',i), row=photo.rows.find(r=>r.y===p.y);
  assert(clearance(p)>.23,'Blocked portrait spot '+i);
  close(level(p),base+row.lift);
  floorAt(p,0);
  frame(p.x,p.y,row.lift);
  assert(frame(p.x,p.y,row.lift+1.95).y<bottom,'A head blocks the portrait title');
  const toHead=new THREE.Vector3(p.x,level(p)+1.62,-p.y).sub(camera.position);
  const length=toHead.length();
  const hit=first(camera.position,toHead);
  assert(!hit||hit.distance>length,'Obstructed portrait spot '+i);
}
console.log('Festival set passed:',geometryNames.size,'kits,',capacity.photo,'portrait spots,',
  capacity.concert,'dance spots,',seats.length,'seats and',cups.length,'cup models.');
