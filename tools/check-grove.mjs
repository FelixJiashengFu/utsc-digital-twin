// Offline mesh, clearance and camera checks. Run with Node 22.15+.
import { registerHooks } from 'node:module';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import assert from 'node:assert/strict';

// Mirror the viewer's import map and read the actual binary assets locally.
const file = path=>new URL('../'+path,import.meta.url);
registerHooks({
  resolve(spec,ctx,next) {
    return next(spec==='three' ? file('src/vendor/three.module.min.js').href : spec,ctx);
  },
});
const THREE=await import('three');
const { GLTFLoader }=await import('../src/vendor/GLTFLoader.js');
const { Terrain,buildBuildings,buildTrees }=await import('../src/world.js');
const { createCampusGrove }=await import('../src/campus-grove.js');
let requests=0;
GLTFLoader.prototype.loadAsync=function(url) {
  requests++;
  const bytes=readFileSync(file('src/'+url.split('?')[0]));
  return this.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),'');
};

const data=JSON.parse(readFileSync(file('data/campus.json')));
const spec=data.terrain;
const raw=readFileSync(file('data/'+spec.file));
const bytes=raw[0]===0x1f ? gunzipSync(raw) : raw;
const delta=new Int16Array(bytes.buffer,bytes.byteOffset,bytes.length/2);
const heights=new Float32Array(spec.nx*spec.ny);
for(let i=0,value=0;i<delta.length;i++){
  value=i%spec.nx===0 ? delta[i] : value+delta[i];
  heights[i]=spec.base+value*spec.unit;
}
const terrain=new Terrain(spec,heights,data.bounds);

const buildings=buildBuildings(data,terrain),camera=new THREE.PerspectiveCamera(40,16/9,1,20000);
// The ravine retains both conifers and broadleaf trees even at the lower
// density. Include the festival lawn in the separate movement checks.
const point={x:108,y:-412};
const matrix=new THREE.Matrix4(), tint=new THREE.Color();
const close=(x,y)=>assert(Math.abs(x-y)<.0001,x+' vs '+y);
for(const quality of [1,.55]){
  const trees=buildTrees(data,terrain,quality);
  trees.setSeason(188);
  const original=[...trees.group.children];
  const saved=original.map(b=>b.instanceMatrix.array.slice());
  const originals=new Map();
  for(const mesh of original){
    if(!mesh.instanceColor) continue;
    mesh.userData.trees.forEach((row,i)=>originals.set(row[4],{mesh,row,i}));
  }
  const grove=createCampusGrove({data,terrain,trees,buildings,camera,fixtures:[],redraw(){}});
  const current=()=>trees.group.getObjectByName('Campus grove');
  function untouched(){
    assert(!current());
    assert.equal(trees.group.children.length,original.length);
    original.forEach((batch,i)=>assert.deepEqual(batch.instanceMatrix.array,saved[i]));
  }
  function move(p,h=4) {
    camera.position.set(p.x,terrain.worldY(p.x,-p.y)+h,-p.y+6);
    trees.updateLOD(camera.position);
    grove.update(p,performance.now());
  }
  function verify(){
    const root=current();
    assert(root?.visible);
    const ids=new Set();
    let triangles=0;
    for(const batch of root.children){
      triangles+=batch.count*batch.geometry.index.count/3;
      if(batch.name==='Meadow'){
        assert(batch.count<=370);
        for(let i=0;i<batch.count;i++){
          batch.getMatrixAt(i,matrix);
          const [x,y,z]=matrix.elements.slice(12,15);
          assert(buildings.at(x,y+.68,z)<0);
          close(y,terrain.worldY(x,z));
        }
        continue;
      }
      const shader={uniforms:{},vertexShader:'#include <project_vertex>'};
      batch.material.onBeforeCompile(shader);
      assert.equal(shader.uniforms.guideClearance,trees.cutaway);
      assert.equal(batch.count,batch.userData.treeIds.length);
      assert(batch.geometry.attributes.color);
      batch.userData.treeIds.forEach((id,i)=>{
        const src=originals.get(id);
        assert(src,'No extra trees beyond the sampled set');
        const [x,y,,kind]=src.row;
        assert.equal(batch.name.startsWith('Pine'),kind===1);
        batch.getMatrixAt(i,matrix);
        close(matrix.elements[12],x);
        close(matrix.elements[14],-y);
        if(batch.name.endsWith('Wood')){
          assert(!ids.has(id));
          ids.add(id);
        }else{
          batch.getColorAt(i,tint);
          const sample=new THREE.Color();
          src.mesh.getColorAt(src.i,sample);
          close(tint.r,1.24*sample.r);
          close(tint.g,1.24*sample.g);
          close(tint.b,1.24*sample.b);
        }
      });
    }
    const limit=quality===1?66:34;
    assert(ids.size>0 && ids.size<=limit);
    assert(triangles<(quality===1?210000:110000));
    // A tree can occur in three original batches: both LODs and a trunk.
    // The exact replacement set must be hidden in every one of them.
    for(const mesh of original){
      mesh.userData.trees.forEach((row,i)=>{
        assert.equal(mesh.instanceMatrix.array[i*16+13]<-10000,ids.has(row[4]));
      });
    }
  }

  move(point);
  untouched();
  const before=requests;
  const loading=grove.enter();
  move(point);
  grove.leave();
  await loading;
  assert(grove.loaded);
  untouched();
  await grove.enter();
  move(point);
  verify();
  const count=name=>current().getObjectByName(name).count;
  assert(count('MapleLeaves')>0 && count('LindenLeaves')>0 && count('PineLeaves')>0 && count('Meadow')>0);
  const needles=count('PineLeaves');
  for(const day of [105,274,306,326,1]){
    trees.setSeason(day);
    move(point);
    verify();
  }
  assert.equal(count('MapleLeaves')+count('LindenLeaves')+count('Meadow'),0);
  assert.equal(count('PineLeaves'),needles);
  assert(count('MapleWood')>0 && count('PineWood')>0);
  trees.setSeason(282);
  for(const p of [{x:-14.7,y:-30.7},{x:43,y:-129},{x:-50,y:48},point]){
    move(p);
    verify();
  }
  trees.group.visible=false;
  move(point);
  untouched();
  trees.group.visible=true;
  move(point);
  verify();
  move(point,245);
  untouched();
  move(point);
  verify();
  grove.leave();
  untouched();
  assert.equal(requests-before,1,'Reuse the grove asset on re-entry');
}
console.log('Campus grove passed both density settings, seasonal colours, cutaway, LOD switches and exact restoration.');
