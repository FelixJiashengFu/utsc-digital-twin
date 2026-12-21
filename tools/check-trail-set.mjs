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
const { Terrain,buildBuildings,buildTrees,decodeLine }=await import('../src/world.js');
const { trailSites }=await import('../src/trail-site.js');
const { addTrailSet }=await import('../src/trail-set.js');
const { outdoorNet }=await import('../src/escort-path.js');
const { addCommons }=await import('../src/commons.js');
const { addCampusFurniture }=await import('../src/furniture.js');
const { streetView }=await import('../src/street-view.js');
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

const buildings=buildBuildings(data,terrain);
const outdoor=outdoorNet(net,buildings.recs);
const options={terrain,buildings,data,scene:new THREE.Scene(),redraw(){}};
const trail=await addTrailSet(options);
const original=await addCampusFurniture(options);
const commons=await addCommons(options);
assert.equal(trail.parent,null);
assert.equal(trailSites.length,4);
assert.equal(new Set(trailSites.map(s=>s.id)).size,4);
const {colliders,occluders,update}=trail.userData;
const updateCamera=streetView(trail);
const gap=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
for(const a of colliders){
  assert((outdoor.snap(a.x,a.y,20)?.d??20)>a.r+1.5,'Blocked pedestrian route');
  for(const b of [...original.userData.colliders,...commons.userData.colliders]){
    assert(gap(a,b)>a.r+b.r,'Overlapping street furniture');
  }
}

// Verify the real, unmodified pedestrian graph contains the entire loop.
const start=outdoor.snap(-14.7,-30.7);
let previous=start,total=0;
for(const site of [...trailSites,start]){
  const stop=outdoor.snap(site.x,site.y,.1);
  assert(stop && stop.d<.001,'Stamp not on path');
  const walk=outdoor.path(outdoor.tree(previous),stop);
  assert(walk && walk.dist>1,'Disconnected station');
  total+=walk.dist;
  previous=stop;
}
assert(total>400 && total<450);

const roads=data.roads.map(road=>({points:decodeLine(road,3),radius:road[1]/20}));
const trunks=[];
for(let i=0,x=0,y=0;i<data.trees.length;i+=4){
  x+=data.trees[i];y+=data.trees[i+1];
  trunks.push({x:x*.1,y:y*.1});
}
function clearance(p,[x,y],[a,b]){
  const u=a-x,v=b-y;
  const t=Math.max(0,Math.min(1,((p.x-x)*u+(p.y-y)*v)/(u*u+v*v||1)));
  return Math.hypot(p.x-x-u*t,p.y-y-v*t);
}
const forest=buildTrees(data,terrain,1).group;
forest.updateMatrixWorld(true);
const ray=new THREE.Raycaster();
let minPath=Infinity;
for(const site of trailSites){
  assert(site.virtual && site.en && site.zh);
  const p=site.landmark;
  assert(Math.cos(site.yaw-Math.atan2(p.x-site.x,site.y-p.y))>.99999);
  const root=trail.children.find(o=>o.userData.trail===site.id);
  const bounds=occluders.find(o=>o.name===site.model);
  const nearby=trunks.filter(t=>gap(t,p)<10);
  const roadEdges=[];
  for(const {points,radius} of roads){
    for(let i=1;i<points.length;i++){
      const a=points[i-1],b=points[i];
      if(clearance(p,a,b)<radius+bounds.r+1) roadEdges.push({a,b,radius});
    }
  }
  root.traverse(mesh=>{
    if(!mesh.isInstancedMesh) return;
    assert(mesh.geometry.attributes.color);
    const v=mesh.geometry.attributes.position;
    for(let i=0;i<v.count;i++){
      const w=new THREE.Vector3().fromBufferAttribute(v,i).applyMatrix4(mesh.matrixWorld);
      const point={x:w.x,y:-w.z};
      assert(gap(point,p)<bounds.r && w.y-root.position.y<=bounds.h,site.id+' bounds');
      assert(buildings.at(w.x,w.y,w.z)<0,site.id+' intersects a wall');
      for(const tree of nearby) assert(gap(point,tree)>1.5,site.id+' near a trunk');
      for(const edge of roadEdges) minPath=Math.min(minPath,clearance(point,edge.a,edge.b)-edge.radius);
    }
  });
  const eye=new THREE.Vector3(site.x,terrain.worldY(site.x,-site.y)+2.03,-site.y);
  const focus=root.position.clone();focus.y+=1.38;
  const direction=focus.clone().sub(eye);
  const distance=direction.length();
  ray.set(eye,direction.normalize());
  const obstruction=ray.intersectObject(forest)[0];
  assert(!obstruction || obstruction.distance>distance,site.id+' viewpoint blocked by foliage');
  // The maple arch is a deliberate opening. Check the other sight lines hit
  // a rendered model when viewed from the in-game stamp station.
  if(site.id!=='maple') assert(ray.intersectObject(root).length,site.id+' missing');
}
assert(minPath>.45,'A model overhangs the campus pavement');

// Check the eight arms move at fixed radii, retain their shared pivot and
// disappear together with the pedestal when the orbit camera passes through.
const origin=trail.getObjectByName('PlanetGarden').parent.getWorldPosition(new THREE.Vector3());
origin.y+=1.969;
const worlds=['Mercury','Venus','Earth','Mars','Jupiter','Saturn','Uranus','Neptune'];
function positions(t){
  update(t);
  trail.updateMatrixWorld(true);
  return worlds.map(name=>{
    const arm=trail.getObjectByName(name);
    return arm.geometry.boundingSphere.center.clone().applyMatrix4(arm.matrixWorld);
  });
}
const before=positions(0),after=positions(2000);
for(const [i,a] of before.entries()){
  assert(a.distanceTo(after[i])>.05);
  assert(Math.abs(a.distanceTo(origin)-after[i].distanceTo(origin))<.0001);
}
for(const hide of [true,false]){
  updateCamera(origin.clone().addScalar(2),origin.clone().addScalar(-2),hide);
  for(const name of worlds) {
    const m=new THREE.Matrix4();
    trail.getObjectByName(name).getMatrixAt(0,m);
    assert.equal(m.determinant()===0,hide);
  }
}
console.log('Virtual stamp walk passed:',trailSites.length,'stops,',total.toFixed(1),'m loop,',
  minPath.toFixed(2),'m minimum pavement clearance.');
