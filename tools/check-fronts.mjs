// Place the actual Blender modules on the checked-in terrain. No HTTP, browser
// or WebGL renderer: the production loader receives the local GLB bytes.
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {WalkNet} from '../src/routing.js';
import {trailSites} from '../src/trail-site.js';

const file=path=>new URL('../'+path,import.meta.url);
registerHooks({resolve(spec,ctx,next) {
  return next(spec==='three'?file('src/vendor/three.module.min.js').href:spec,ctx);
}});
const T=await import('three');
const {Terrain,buildBuildings,decodeLine}=await import('../src/world.js');
const {streetView}=await import('../src/street-view.js');
const {addCampusFronts}=await import('../src/campus-fronts.js');
const {addCampusFurniture}=await import('../src/furniture.js');
const {addCommons}=await import('../src/commons.js');
const {addFestivalSet}=await import('../src/festival-set.js');
const {addTrailSet}=await import('../src/trail-set.js');

const data=JSON.parse(readFileSync(file('data/campus.json')));
const raw=readFileSync(file('data/terrain.bin'));
const bytes=raw[0]===31?gunzipSync(raw):raw;
const spec=data.terrain,h=new Float32Array(spec.nx*spec.ny);
const delta=new Int16Array(bytes.buffer,bytes.byteOffset,bytes.length/2);
for(let i=0,v=0;i<h.length;i++) {
  v=i%spec.nx?v+delta[i]:delta[i];
  h[i]=spec.base+v*spec.unit;
}
const terrain=new Terrain(spec,h,data.bounds);
const buildings=buildBuildings(data,terrain);
const net=new WalkNet(data,terrain);
const scene=new T.Scene();
const options={scene,data,terrain,buildings,redraw(){}};
globalThis.Request=class extends Request {
  constructor(url,opts) {super(new URL(url,'https://local.invalid/'),opts);}
};
globalThis.ProgressEvent=class {
  constructor(type,init){Object.assign(this,{type},init);}
};
globalThis.fetch=async request=>{
  const url=new URL(request.url);
  assert.equal(url.origin,'https://local.invalid');
  assert.match(url.pathname,/^\/guides\/campus-[a-z]+\.glb$/);
  return new Response(readFileSync(file('src'+url.pathname)));
};

const fronts=await addCampusFronts(options);
assert.equal(fronts.parent,null,'mounted by the live campus only');
assert.equal(fronts.children.length,6);
const previous=[await addCampusFurniture(options),await addCommons(options),
                await addFestivalSet(options),await addTrailSet(options)];
const other=previous.flatMap(g=>g.userData.colliders);
const {occluders,colliders}=fronts.userData;
const panels=[];
previous[0].updateMatrixWorld(true);
previous[0].traverse(m=>{
  if(!m.isInstancedMesh || !['WallSL','WallBV','Mural','Bay','CampusArt'].includes(m.name)) return;
  m.geometry.computeBoundingBox();
  for(let i=0;i<m.count;i++) {
    const transform=new T.Matrix4();
    m.getMatrixAt(i,transform);
    panels.push({name:m.name,box:m.geometry.boundingBox,transform:transform.premultiply(m.matrixWorld)});
  }
});
assert.ok(panels.length>=7);
const roads=data.roads.flatMap(line=>{
  const pts=decodeLine(line,3);
  return pts.slice(1).map(([x,y],i)=>{
    const [a,b]=pts[i],dx=x-a,dy=y-b;
    return {a,b,dx,dy,len:dx*dx+dy*dy||1,half:line[1]/20};
  });
});
let roadEdge=Infinity;
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
let paths=Infinity,fixtures=Infinity,landmarks=Infinity;
for(const p of colliders) {
  assert.ok(Number.isFinite(p.x+p.y+p.r) && p.r>0);
  paths=Math.min(paths,net.snap(p.x,p.y,50).d-p.r);
  for(const {a,b,dx,dy,len,half} of roads) {
    const t=Math.min(1,Math.max(0,((p.x-a)*dx+(p.y-b)*dy)/len));
    roadEdge=Math.min(roadEdge,Math.hypot(p.x-a-t*dx,p.y-b-t*dy)-half-p.r);
  }
  for(const q of other) fixtures=Math.min(fixtures,distance(p,q)-p.r-q.r);
  for(const s of trailSites) landmarks=Math.min(landmarks,distance(p,s.landmark)-p.r);
}
console.log('Clearances (m)',{paths,roadEdge,fixtures,landmarks});
assert.ok(paths>1 && roadEdge>.2 && fixtures>.18 && landmarks>2.75);

fronts.updateMatrixWorld(true);
const center=new T.Vector3(), matrix=new T.Matrix4();
const parts=new Map();
for(const lod of fronts.children) {
  assert.ok(lod.isLOD && lod.levels.length===2 && !lod.levels[1].object.children.length);
  const code=lod.name.split(' ')[0];
  const rec=buildings.recs.find(b=>!b.skip&&data.info[b.info]?.code===code);
  const doors=lod.getObjectByName('Portico');
  const signs=lod.getObjectByName('Letters'+code);
  assert.ok(doors?.count && doors.count===signs?.count,code+' has labelled entrances');
  assert.deepEqual(doors.instanceMatrix.array,signs.instanceMatrix.array);
  lod.traverse(m=>{
    if(!m.isInstancedMesh) return;
    parts.set(m.name,(parts.get(m.name)||0)+m.count);
    assert.ok(m.geometry.attributes.color && !m.material.map);
    m.geometry.computeBoundingBox();
    const box=m.geometry.boundingBox;
    for(let i=0;i<m.count;i++) {
      m.getMatrixAt(i,matrix);
      matrix.premultiply(m.matrixWorld);
      center.setFromMatrixPosition(matrix);
      for(const panel of panels) {
        const local=matrix.clone().invert().multiply(panel.transform);
        assert.ok(!panel.box.clone().applyMatrix4(local).intersectsBox(box),
          code+' '+m.name+' clear of existing '+panel.name);
      }
      assert.ok(center.y+box.max.y<rec.zw,code+' below roof');
      assert.ok(occluders.some(o=>o.name===m.name && distance(o,{x:center.x,y:-center.z})<.001));
      // Both ends and the midpoint lie on this exact edge. +Z must point
      // towards the exterior, otherwise the door would face into the wall.
      for(const x of [box.min.x,0,box.max.x]) {
        const p=new T.Vector3(x,0,0).applyMatrix4(matrix);
        assert.ok(rec.outer.some(([a,b],j)=>{
          const [c,d]=rec.outer[(j+1)%rec.outer.length];
          const dx=c-a,dy=d-b,len=Math.hypot(dx,dy);
          const t=((p.x-a)*dx+(-p.z-b)*dy)/len;
          return t>=0 && t<=len && Math.abs((p.x-a)*dy-(-p.z-b)*dx)<.001*len &&
            Math.abs(matrix.elements[8]-dy/len)<.001 && Math.abs(matrix.elements[10]-dx/len)<.001;
        }),code+' '+m.name+' flush against the facade');
        if(m.name==='Portico') {
          const floor=terrain.worldY(p.x,p.z);
          assert.ok(center.y+box.min.y<floor && center.y+.22>floor,code+' grounded sill');
        }
      }
    }
  });
}

const clear=streetView(fronts);
const door=fronts.getObjectByName('Portico');
door.getMatrixAt(0,matrix);
const original=matrix.clone();
matrix.premultiply(door.matrixWorld);
const eye=new T.Vector3(0,1,-1).applyMatrix4(matrix);
const focus=new T.Vector3(0,1,3).applyMatrix4(matrix);
clear(eye,focus,true);
door.getMatrixAt(0,matrix);
assert.equal(matrix.elements[0],0,'occluding entry hides');
clear(eye,focus,false);
door.getMatrixAt(0,matrix);
assert.ok(original.equals(matrix),'entry restores');
console.log('PASS · six fictional frontages, labels, terrain, paths and camera clearance',Object.fromEntries(parts));
