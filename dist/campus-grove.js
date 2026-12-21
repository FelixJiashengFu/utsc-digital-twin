import * as THREE from 'three';
import { decodeLine } from './world.js?v=775537e84d';

const noise=n=>{
  let h=Math.imul(n,374761393);
  h=Math.imul(h^(h>>>13),1274126177);
  return ((h^(h>>>16))>>>0)/4294967296;
};
const square=n=>n*n;

// Keep the viewer's sampled tree IDs and their exact placement. Both levels
// of a deciduous crown and its trunk are separate instances in buildTrees.
// Move only the selected slots below the far clip plane, including the shadow
// pass, retaining a copy of the original height for exact restoration.
function treeSource(trees) {
  const batches=trees.group.children.filter(m=>m.userData.trees);
  const hidden=new Map();
  function closest(x,y,radius,limit) {
    const candidates=new Map();
    for(const mesh of batches){
      const sphere=mesh.boundingSphere;
      if(square(sphere.center.x-x)+square(sphere.center.z+y)>square(sphere.radius+radius+6)) continue;
      const rows=mesh.userData.trees;
      for(let i=0;i<rows.length;i++){
        const t=rows[i],id=t[4];
        if(t[3]===2) continue; // Keep the survey's small shrubs unchanged.
        const d=square(t[0]-x)+square(t[1]-y);
        if(d>square(radius+6)) continue;
        let entry=candidates.get(id);
        if(!entry){
          const score=hidden.has(id)?d*.86:d;
          if(score>radius*radius) continue;
          entry={id,t,score,slots:[]};
          candidates.set(id,entry);
        }
        entry.slots.push({mesh,i});
        if(mesh.instanceColor) entry.crown={mesh,i};
      }
    }
    return [...candidates.values()].filter(a=>a.crown)
      .sort((a,b)=>a.score-b.score||a.id-b.id).slice(0,limit);
  }
  function swap(nearby) {
    const want=new Set(nearby.map(t=>t.id));
    const dirty=new Set();
    for(const [id,slots] of hidden){
      if(want.has(id)) continue;
      for(const {mesh,i,original} of slots){
        mesh.instanceMatrix.array[16*i+13]=original;
        dirty.add(mesh);
      }
      hidden.delete(id);
    }
    for(const {id,slots} of nearby){
      if(hidden.has(id)) continue;
      for(const slot of slots){
        const {mesh,i}=slot;
        slot.original=mesh.instanceMatrix.array[16*i+13];
        mesh.instanceMatrix.array[16*i+13]=-1e6;
        dirty.add(mesh);
      }
      hidden.set(id,slots);
    }
    for(const mesh of dirty) mesh.instanceMatrix.needsUpdate=true;
  }
  return {closest,swap};
}

// Index only paths and non-living surfaces. The terrain and building indices
// remain authoritative. A fixed world grid prevents the grass moving with us.
function meadowMask(data){
  const cell=12,grid=new Map();
  const key=(i,j)=>i*1024+j;
  function insert(left,bottom,right,top,test){
    for(let i=Math.floor(left/cell);i<=Math.floor(right/cell);i++){
      for(let j=Math.floor(bottom/cell);j<=Math.floor(top/cell);j++){
        const k=key(i,j);
        if(!grid.has(k)) grid.set(k,[]);
        grid.get(k).push(test);
      }
    }
  }
  function corridor(points,r){
    for(let i=1;i<points.length;i++){
      const [x,y]=points[i-1],[a,b]=points[i];
      const u=a-x,v=b-y,len=u*u+v*v||1;
      insert(Math.min(x,a)-r,Math.min(y,b)-r,Math.max(x,a)+r,Math.max(y,b)+r,(px,py)=>{
        const t=Math.max(0,Math.min(1,((px-x)*u+(py-y)*v)/len));
        return square(px-x-u*t)+square(py-y-v*t)<r*r;
      });
    }
  }
  for(const r of data.roads) corridor(decodeLine(r,3),r[1]/20+.36);
  for(const r of data.water) corridor(decodeLine(r,1),r[0]/20+.5);
  for(const kind of ['parking','plaza','playground','water','pool','track','pitch','construction']){
    for(const [outer] of data.areas[kind]||[]){
      const points=decodeLine(outer);
      const xs=points.map(p=>p[0]),ys=points.map(p=>p[1]);
      insert(Math.min(...xs),Math.min(...ys),Math.max(...xs),Math.max(...ys),(x,y)=>{
        let inside=false;
        for(let i=0,j=points.length-1;i<points.length;j=i++){
          const [a,b]=points[i],[c,d]=points[j];
          if((b>y)!==(d>y)&&x<a+(y-b)*(c-a)/(d-b)) inside=!inside;
        }
        return inside;
      });
    }
  }
  return (x,y)=>!grid.get(key(Math.floor(x/cell),Math.floor(y/cell)))?.some(test=>test(x,y));
}

function makeDetail(library,{trees,data,terrain,buildings,fixtures=[],camera,redraw}) {
  const source=treeSource(trees), onLawn=meadowMask(data);
  const compact=trees.keepFraction<.95;
  const limit=compact?34:66, distance=compact?64:84;
  const grove=new THREE.Group(), batches=new Map();
  grove.name='Campus grove';
  const bark=library.getObjectByName('MapleWood').material.clone();
  trees.bindCutaway(bark);
  for(const species of ['Maple','Linden','Pine']){
    for(const part of ['Wood','Leaves']){
      const name=species+part;
      const mesh=new THREE.InstancedMesh(library.getObjectByName(name).geometry,bark,limit);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.name=name;
      mesh.castShadow=mesh.receiveShadow=true;
      mesh.userData.treeIds=[];
      mesh.count=0;
      batches.set(name,mesh);
      grove.add(mesh);
    }
  }
  const meadow=library.getObjectByName('Meadow');
  const grass=new THREE.InstancedMesh(meadow.geometry,meadow.material,compact?170:370);
  grass.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  grass.name='Meadow';
  grass.receiveShadow=true;
  grass.count=0;
  grove.add(grass);
  const matrix=new THREE.Matrix4(), position=new THREE.Vector3(), scale=new THREE.Vector3();
  const rotation=new THREE.Quaternion(),spin=new THREE.Quaternion(), normal=new THREE.Vector3();
  const up=new THREE.Vector3(0,1,0), color=new THREE.Color(), hsl={};

  function finish(mesh){
    mesh.visible=mesh.count>0;
    if(!mesh.visible) return;
    mesh.instanceMatrix.needsUpdate=true;
    if(mesh.instanceColor) mesh.instanceColor.needsUpdate=true;
    mesh.computeBoundingSphere();
  }
  function write(name,id,tint){
    const mesh=batches.get(name);
    mesh.setMatrixAt(mesh.count,matrix);
    if(tint) mesh.setColorAt(mesh.count,tint);
    mesh.userData.treeIds.push(id);
    mesh.count++;
  }
  function timber(nearby){
    for(const mesh of batches.values()){
      mesh.count=0;
      mesh.userData.treeIds.length=0;
    }
    for(const {t:[x,y,height,kind,id],crown} of nearby){
      const species=kind===1?'Pine':noise(id*23+11)<.33?'Linden':'Maple';
      const radius=kind===1?2.17:species==='Linden'?2.43:3.08;
      // Reuse the actual yaw, scale and per-tree colour from the survey.
      crown.mesh.getMatrixAt(crown.i,matrix);
      matrix.decompose(position,rotation,scale);
      position.set(x,terrain.worldY(x,-y)-.026,-y);
      scale.set(scale.x/radius,height/10,scale.z/radius);
      matrix.compose(position,rotation,scale);
      write(species+'Wood',id);
      crown.mesh.getColorAt(crown.i,color);
      // treeColor supplies a low-chroma bark shade when this particular
      // tree has shed its leaves. Evergreens keep their needles.
      if(kind===1 || color.getHSL(hsl).s>=.30) write(species+'Leaves',id,color.multiplyScalar(1.24));
    }
    for(const mesh of batches.values()) finish(mesh);
  }
  function undergrowth(x,y){
    grass.count=0;
    const tint=trees.groundColor('grass');
    if(tint.b>tint.g*.83) return finish(grass); // snow on the ground
    const spacing=1.42,reach=compact?11:15;
    const ox=Math.floor(x/spacing),oy=Math.floor(y/spacing);
    const nearby=fixtures.filter(c=>square(c.x-x)+square(c.y-y)<square(reach*spacing+c.r+1));
    for(let i=ox-reach;i<=ox+reach;i++) for(let j=oy-reach;j<=oy+reach;j++){
      const seed=Math.imul(i,92821)+Math.imul(j,68917);
      if(noise(seed)>.42 || square(i-ox)+square(j-oy)>reach*reach) continue;
      const px=(i+noise(seed+1))*spacing, py=(j+noise(seed+2))*spacing;
      if(!onLawn(px,py)) continue;
      const ground=terrain.worldY(px,-py);
      if(buildings.at(px,ground+.68,-py)>=0 || nearby.some(c=>
        square(c.x-px)+square(c.y-py)<square(c.r+.36))) continue;
      terrain.normal(px,py,normal);
      if(normal.y<.887) continue;
      const angle=noise(seed+3)*Math.PI*2;
      rotation.setFromUnitVectors(up,normal).multiply(spin.setFromAxisAngle(up,angle));
      const size=.73+noise(seed+4)*.51;
      matrix.compose(position.set(px,ground,-py),rotation,scale.set(size,.54+noise(seed+5)*.62,size));
      grass.setMatrixAt(grass.count,matrix);
      grass.setColorAt(grass.count,color.copy(tint).multiplyScalar(.62+.54*noise(seed+6)));
      if(++grass.count>=grass.instanceMatrix.count) return finish(grass);
    }
    finish(grass);
  }

  let lastX,lastY,day,props;
  function clear(){
    if(!grove.parent) return;
    source.swap([]);
    grove.removeFromParent();
    redraw();
  }
  function update(self){
    if(!self || !trees.group.visible || !Number.isFinite(trees.season)) return clear();
    const {x,y}=self;
    const eye=camera.position;
    if(square(x-eye.x)+square(y+eye.z)+square(terrain.worldY(x,-y)-eye.y)>square(65)) return clear();
    if(grove.parent && day===trees.season && props===fixtures.length &&
        square(x-lastX)+square(y-lastY)<square(2.45)) return;
    const nearby=source.closest(x,y,distance,limit);
    timber(nearby);
    undergrowth(x,y);
    source.swap(nearby);
    if(!grove.parent) trees.group.add(grove);
    day=trees.season;lastX=x;lastY=y;props=fixtures.length;
    redraw();
  }
  return {update,clear};
}

// Load only after entering a live room. No independent animation loop, and
// leaving during a fetch cannot subsequently hide any of the map's trees.
export function createCampusGrove(options){
  let detail,pending,self,active=false;
  async function load(){
    const {GLTFLoader}=await import('./vendor/GLTFLoader.js?v=775537e84d');
    const {scene}=await new GLTFLoader().loadAsync('guides/campus-grove.glb'+'?v=775537e84d');
    detail=makeDetail(scene,options);
    if(active && self) detail.update(self);
  }
  return {
    enter(){
      active=true;
      if(!pending) pending=load().catch(()=>{
        pending=null;
        detail?.clear();
        detail=null;
        console.warn('Near trees are unavailable. Keeping the original canopy.');
      });
      return pending;
    },
    update(player){
      if(!active) return;
      self=player;
      detail?.update(player);
    },
    leave(){
      active=false;
      self=null;
      detail?.clear();
    },
    get loaded(){return !!detail;},
  };
}
