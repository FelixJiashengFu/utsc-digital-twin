import * as THREE from 'three';
import { trailSites } from './trail-site.js?v=775537e84d';

// Collision capsules are measured along local X, except the two flanking
// beds of the maple arbour. The opening stays clear for group portraits.
const fixtures={
  cycle:{r:2.08,h:2.67,base:.20},
  books:{r:2.21,h:3.28,base:.20},
  maple:{r:2.35,h:3.39,base:.36},
  orbit:{r:1.85,h:2.97,base:.20},
};

function footprint({id,landmark:p},colliders) {
  const u=Math.cos(p.yaw),v=Math.sin(p.yaw);
  function solid(x,y,r) {
    colliders.push({x:p.x+x*u-y*v,y:p.y+x*v+y*u,r});
  }
  if(id==='orbit') solid(0,0,1.759);
  if(id==='cycle'){
    for(let i=-3;i<=3;i++) solid(i*.422,.469,.36);
    for(let i=-3;i<=3;i++) solid(i*.342,-.317,.266);
    solid(-1.476,-.537,.232);
    solid(1.254,-.316,.171);
  }
  if(id==='books'){
    for(let i=-2;i<=2;i++) solid(i*.537,.201,.658);
    solid(-1.452,-.803,.284);
    solid(1.464,-.727,.229);
  }
  if(id==='maple'){
    for(const side of [-1,1]){
      for(const y of [-.421,.018,.464]) solid(1.616*side,y,.473);
    }
  }
}

// Each arm was authored in the tilted plane of the brass rails, centred on
// the sun. A shared instance matrix hides all arms when the camera cuts away
// the pedestal. Use compressed periods for the illustrative garden exhibit.
function orrery(library,near,anchor) {
  const rings=['Mercury','Venus','Earth','Mars','Jupiter','Saturn','Uranus','Neptune'];
  const tilt=.537;
  const plane=new THREE.Group();
  plane.position.y=1.969;
  plane.rotation.x=tilt;
  near.add(plane);
  const arms=rings.map(name=>{
    const pivot=new THREE.Group(),part=library.getObjectByName(name);
    pivot.name=name+' orbit';
    const mesh=new THREE.InstancedMesh(part.geometry,part.material,1);
    mesh.name=name;
    mesh.instanceMatrix=anchor.instanceMatrix;
    mesh.rotation.x=-tilt;
    mesh.castShadow=mesh.receiveShadow=true;
    pivot.add(mesh);plane.add(pivot);
    return pivot;
  });
  const reduced=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
  const rates=[.59,.42,.33,.27,.19,.15,.109,.08];
  return now=>{
    if(reduced?.matches || !near.visible || !Number.isFinite(now)) return;
    for(let i=0;i<arms.length;i++) arms[i].rotation.y=now*.001*rates[i];
  };
}

export async function addTrailSet({terrain,redraw}) {
  const {GLTFLoader}=await import('./vendor/GLTFLoader.js?v=775537e84d');
  const library=(await new GLTFLoader().loadAsync('guides/campus-trail.glb'+'?v=775537e84d')).scene;
  const group=new THREE.Group(), colliders=[], occluders=[];
  group.name='Virtual campus stamp trail';
  group.userData={colliders,occluders};
  library.traverse(o=>{
    if(!o.isMesh || o.material.emissive.getHex()) return;
    o.material.onBeforeCompile=shader=>{
      shader.fragmentShader=shader.fragmentShader.replace('#include <emissivemap_fragment>',
        '#include <emissivemap_fragment>\n totalEmissiveRadiance += .15 * diffuseColor.rgb;');
    };
  });
  for(const site of trailSites){
    const {id,model,landmark}=site;
    const {x,y,yaw}=landmark;
    const {r,h,base}=fixtures[id];
    const lod=new THREE.LOD(), near=new THREE.Group();
    lod.name='Trail · '+site.en;
    lod.position.set(x,terrain.worldY(x,-y)+base,-y);
    lod.rotation.y=yaw;
    lod.userData.trail=id;
    footprint(site,colliders);
    occluders.push({name:model,x,y,r,h});
    let anchor;
    library.getObjectByName(model).traverse(o=>{
      if(!o.isMesh) return;
      const batch=new THREE.InstancedMesh(o.geometry,o.material,1);
      batch.name=model;
      batch.castShadow=batch.receiveShadow=true;
      near.add(batch);
      anchor ||= batch;
    });
    if(id==='orbit') group.userData.update=orrery(library,near,anchor);
    lod.addLevel(near,0);
    lod.addLevel(new THREE.Group(),146,.09);
    group.add(lod);
  }
  redraw();
  return group;
}
