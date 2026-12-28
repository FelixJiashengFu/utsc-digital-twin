// Node 22.15+. Build real Three.js scenes offline; browser QA covers appearance.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {registerHooks} from 'node:module';
import {catalogue} from '../src/directory.js';
import {readLink} from '../src/share.js';
import {byId, campusRooms, frontage, placeFor, plaza, plazaFootprint, roomsFor, shops, venues} from '../src/venues.js';
import {buildCampusRoom, campusSizes} from '../src/indoor-campus.js';

const file=path=>new URL('../'+path,import.meta.url);
registerHooks({
  resolve(spec,ctx,next) {
    return next(spec==='three' ? file('src/vendor/three.module.min.js').href : spec,ctx);
  },
});
const THREE=await import('three');
const {modelingKit,disposeVisit}=await import('../src/indoor-kit.js');
const {buildPlaza,plazaSize,streetDoor,mapShopfronts}=await import('../src/indoor-plaza.js');
const {buildShop}=await import('../src/indoor-shops.js');
const {buildZaks}=await import('../src/indoor-zaks.js');

// Only the pixel drawing is stubbed. Materials, texture lifetimes and scene
// transforms use the same objects as the viewer.
globalThis.document={
  createElement(tag) {
    assert.equal(tag,'canvas');
    const noop=()=>{};
    const ctx=new Proxy({
      measureText:t=>({width:String(t).length*65}),
      createRadialGradient:()=>({addColorStop:noop}),
    },{get:(obj,key)=>obj[key]??noop});
    return {getContext:()=>ctx};
  },
};

const data=JSON.parse(readFileSync(file('data/campus.json')));
const originalPois=structuredClone(data.pois);
const places=catalogue(data);
assert.deepEqual(data.pois,originalPois,'directory must not mutate the map snapshot');
assert.equal(venues.length,15);
assert.equal(byId.size,venues.length,'duplicate venue IDs');
assert.deepEqual(shops.map(v=>v.id).sort(),['coco','osmows','popeyes','reginos','super-chicken','zaks']);
assert.deepEqual(campusRooms.map(v=>v.id).sort(),Object.keys(campusSizes).sort());
for(const v of venues) {
  const p=placeFor(v,places);
  assert(p && !p.duplicate && v.en && v.zh,v.id+' missing directory destination');
  assert(roomsFor(p,data).includes(v),v.id+' has no entrance from its map card');
  assert.equal(readLink('#'+new URLSearchParams({to:p.id}),places,data.bounds).dest,p);
  if(v.code) {
    assert.equal(p.code,v.code);
    assert(p.search.includes(v.zh.toLowerCase()),v.zh+' is not searchable');
  }
}
const points=[...places.values()].filter(p=>p.room);
const foodCourt=points.filter(p=>p.room==='atrium'&&!p.duplicate);
assert.deepEqual(foodCourt.map(p=>p.en).sort(),['Booster Juice','Pizza Pizza','Pool Sides Bar & Grille','Tim Hortons']);
for(const p of foodCourt) assert.deepEqual(roomsFor(p,data),[byId.get('atrium')]);
for(const p of originalPois.filter(p=>p.t==='food')) {
  const key=[p.t,p.x,p.y].join('~');
  assert(places.has(key),'saved POI lost: '+key);
}
for(const s of shops) {
  const [p,...extra]=points.filter(p=>p.room===s.id);
  assert(p && !extra.length && p.search.includes('790 military trail'),s.id+' missing or duplicated');
  assert.deepEqual(roomsFor(p,data),[s,plaza]);
  const {x,y,yaw}=frontage(s);
  assert(Math.hypot(p.x-x-1.3*Math.sin(yaw),p.y-y+1.3*Math.cos(yaw))<.08,s.id+' route pin off frontage');
}
const tea=placeFor(byId.get('coco'),places);
for(const term of ['coco','奶茶','bubble tea']) assert(tea.search.includes(term),term);
const footprints=data.buildings.map(({o})=>{
  const outer=[];
  let x=0,y=0;
  for(let i=0;i<o.length;i+=2) outer.push([(x+=o[i])/10,(y+=o[i+1])/10]);
  return {outer};
}).filter(plazaFootprint);
assert.equal(footprints.length,1,'expected exactly one plaza building');
assert.deepEqual(roomsFor({kind:'ctx',rec:footprints[0]},data),[plaza,...shops]);

// Flood-fill with a visitor's clearance and four neighbours only. A free
// starting point alone cannot detect a sealed aisle or an unreachable door.
function checkWalk(id,[w,d,,sx,sz],blocks) {
  const r=id==='plaza' ? .59 : .28, step=.2, stride=Math.ceil(d/step)+3;
  const key=(i,j)=>i*stride+j;
  for(const [a,b,c,e] of blocks)
    assert([a,b,c,e].every(Number.isFinite) && a<c && b<e,id+' has an invalid collision box');
  const free=(x,z)=>Math.abs(x)<=w/2-r && Math.abs(z)<=d/2-r &&
    !blocks.some(([a,b,c,e])=>x>a-r && x<c+r && z>b-r && z<e+r);
  assert(blocks.length && free(sx,sz),id+' spawn obstructed');
  const queue=[[0,0]], seen=new Set([key(0,0)]);
  for(const [i,j] of queue) {
    for(const [u,v] of [[i+1,j],[i-1,j],[i,j+1],[i,j-1]]) {
      const n=key(u,v);
      if(seen.has(n)) continue;
      seen.add(n);
      if(free(sx+step*u,sz+step*v)) queue.push([u,v]);
    }
  }
  assert(queue.length*step*step>12,id+' has less than 12 m² of connected floor');
  const reach=(x,z,name)=>{
    assert(queue.some(([i,j])=>Math.hypot(sx+step*i-x,sz+step*j-z)<.32),id+' cannot reach '+name);
  };
  if(id==='plaza') {
    for(const s of shops) {
      const [x,z]=streetDoor(s);
      reach(x+(s.side?1:0),z+(s.side?0:1),s.id);
    }
  } else if(id==='atrium') {
    for(const x of [-7,0,7]) reach(x,-3.6,'food counter '+x);
    reach(-7,3.6,'juice counter');
  } else if(id==='pool') {
    assert(!free(0,0),'pool must be solid');
    reach(0,-27,'opposite pool deck');
  } else if(id==='court') {
    reach(0,0,'centre circle');
    reach(0,-13,'far basket');
  } else if(id==='zaks') {
    assert(!free(2.55,1.1),'billiard table must be solid');
    reach(0,-3,'bar stools');
  } else if(id==='lab') {
    assert(!free(3.921,3.578),'lab benches must be solid');
    reach(0,-6.65,'far end of lab');
    for(const x of [-4,4]) reach(x,1.58,'workbench aisle');
  } else if(id==='dining') {
    assert(!free(-4.586,-4.679),'dining tables must be solid');
    for(const x of [-6.48,0,6.48]) reach(x,-7.22,'buffet counter');
    for(const x of [-9.95,9.95]) reach(x,2.21,'window seating');
  } else if(campusSizes[id]) reach(0,-5,'front of room');
  else {
    assert(!free(0,-2.4),id+' counter must be solid');
    reach(0,-1.2,'shop counter');
  }
}

// Watch disposal events on the actual resources, including shared geometry
// and materials. A cleared group alone would not prove GPU resources freed.
function checkScene(group,id) {
  const releases=new Map(), doors=[];
  let triangles=0;
  group.updateMatrixWorld(true);
  group.traverse(o=>{
    if(!o.isMesh) return;
    if(o.userData.door) doors.push(o.userData.door);
    assert(o.matrixWorld.elements.every(Number.isFinite) && o.matrixWorld.determinant()!==0,id+' invalid transform');
    const geo=o.geometry;
    assert(geo.attributes.position.array.every(Number.isFinite),id+' invalid vertices');
    triangles+=(geo.index?.count??geo.attributes.position.count)/3*(o.count??1);
    releases.set(geo,0);
    if(o.isInstancedMesh) {
      assert(o.count>0 && o.instanceMatrix.array.every(Number.isFinite),id+' invalid instances');
      assert(o.instanceColor.array.every(Number.isFinite),id+' invalid colours');
      releases.set(o,0);
    }
    for(const m of [o.material].flat()) {
      releases.set(m,0);
      for(const tex of Object.values(m).filter(t=>t?.isTexture)) {
        assert(tex.image.width>0 && tex.image.height>0,id+' empty texture');
        releases.set(tex,0);
      }
    }
  });
  assert(triangles>1000,id+' missing geometry');
  if(id==='plaza') assert.deepEqual(doors.sort(),shops.map(s=>s.id).sort());
  for(const o of releases.keys()) o.addEventListener('dispose',()=>releases.set(o,releases.get(o)+1));
  disposeVisit(group);
  assert.equal(group.children.length,0,id+' still has children');
  for(const [o,n] of releases) assert.equal(n,1,id+' '+o.type+' disposed incorrectly');
}

const fronts=mapShopfronts({worldY:()=>1});
assert.equal(fronts.children.length,shops.length);
for(const shop of shops) {
  const {x,y,yaw}=frontage(shop);
  assert(fronts.children.some(o=>Math.hypot(o.position.x-x,o.position.z+y,o.rotation.y-yaw)<.001),shop.id);
}
checkScene(fronts,'map');
for(const {id} of venues) {
  const size=campusSizes[id]??(id==='plaza'?plazaSize:id==='zaks'?[14,16,4.2,0,6,0,0]:[10,12,3.8,0,4,0,0]);
  assert(size.length===7 && size.every(Number.isFinite),id+' bad room dimensions');
  for(const lang of ['en','zh']) {
    const group=new THREE.Group(), k=modelingKit(group,lang,size);
    if(id==='plaza') buildPlaza(k);
    else if(id==='zaks') buildZaks(k);
    else if(campusSizes[id]) buildCampusRoom(k,id);
    else buildShop(k,id);
    k.batch();
    checkWalk(id,size,k.blocks);
    checkScene(group,id);
  }
}
console.log('Indoor visits passed: 14 rooms, 6 plaza entrances, bilingual directory, walkable routes and resource disposal.');
