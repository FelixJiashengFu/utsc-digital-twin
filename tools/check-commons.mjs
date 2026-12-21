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
const { Terrain }=await import('../src/world.js');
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
const options={scene:new THREE.Scene(),terrain,data,buildings:{recs:[]},redraw(){}};
const commons=await addCommons(options);
const fixtures=await addCampusFurniture(options);
assert.equal(commons.parent,null);
const {colliders,occluders}=commons.userData;
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
assert.equal(occluders.length,17);
for (const [i,a] of occluders.entries()) {
  assert(colliders.some(c=>distance(c,a)<.01),a.name+' needs a solid base');
  for (const b of occluders.slice(i+1)) assert(distance(a,b)>a.r+b.r);
}
for(const a of colliders){
  assert((net.snap(a.x,a.y,10)?.d??10)>a.r+1.5,'Walking route obstructed');
  for(const b of fixtures.userData.colliders) assert(distance(a,b)>a.r+b.r,'Overlapping furniture');
}

const update=streetView(commons);
const seen=new Set();
let lamps=0;
commons.traverse(mesh=>{
  if(!mesh.isInstancedMesh) return;
  const matrix=new THREE.Matrix4(), geometry=mesh.geometry;
  const v=geometry.attributes.position;
  assert(geometry.attributes.color);
  let radius=0;
  for(let j=0;j<v.count;j++) radius=Math.max(radius,Math.hypot(v.getX(j),v.getZ(j)));
  for(let i=0;i<mesh.count;i++){
    mesh.getMatrixAt(i,matrix);
    const pos=new THREE.Vector3().setFromMatrixPosition(matrix).applyMatrix4(mesh.matrixWorld);
    const match=occluders.find(a=>a.name===mesh.name && Math.hypot(a.x-pos.x,a.y+pos.z)<.001);
    assert(match,mesh.name);
    seen.add(match);
    assert(match.r>=radius && match.h>=geometry.boundingBox.max.y);
    if(mesh.material.emissive.getHex()) lamps++;
    else assert(pos.y+geometry.boundingBox.min.y<terrain.worldY(pos.x,pos.z));
    // A camera directly behind the item hides only that instance, then restores it.
    const eye=pos.clone().add(new THREE.Vector3(0,1,-2));
    const focus=pos.clone().add(new THREE.Vector3(0,1,2));
    const check=new THREE.Matrix4();
    update(eye,focus,true);
    mesh.getMatrixAt(i,check);
    assert.equal(check.determinant(),0);
    update(eye,focus,false);
    mesh.getMatrixAt(i,check);
    assert(check.equals(matrix));
  }
});
assert.equal(seen.size,occluders.length);
assert.equal(lamps,2);
console.log('Campus commons passed:',seen.size,'placements and',colliders.length,'colliders.');
