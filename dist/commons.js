import * as THREE from 'three';

// Illustrative additions in local east/north metres. The heading rotates
// counterclockwise from a south-facing counter. Keep every path and door clear.
const courts = [
  ['Student Centre', [
    ['CreekCoffee', -26.22,-33.26,58],
    ['ReadingCart', -8.55,-43.65,-167],
    ['ClubBoard', -17.9,-37.4,-154],
    ['Patio', -21.6,-43,27], ['Patio', -14.4,-43.7,5], ['Patio', -5.5,-32.2,2],
  ]],
  ['Academic Resource Centre', [
    ['ReadingCart', 47.9,-127.4,-103], ['ClubBoard', 39.87,-124.2,20],
    ['Patio', 47.68,-133.6,0],
  ]],
  ['Environmental Science & Chemistry', [
    ['ScienceArt', -293.3,254.9,79], ['ClubBoard', -281.55,253.3,-70],
    ['Patio', -281.55,266,0],
  ]],
  ['Instructional Centre', [
    ['CreekCoffee', -235.2,163,-162], ['Patio', -246,160.74,5],
    ['ClubBoard', -239.64,159.7,-162],
  ]],
  ['Science Wing', [
    ['ScienceArt', -80.9,-182,-175], ['ClubBoard', -73.8,-174.8,-94],
  ]],
];

// Overall bounds for the camera, then a tighter capsule along each base for
// people. In particular, visitors can come right up to the service counter.
const shapes = {
  CreekCoffee: {r:1.85, h:2.63, half:1.07, radius:.63, count:5},
  ReadingCart: {r:1.43, h:2.39, half:.77, radius:.52, count:5},
  ClubBoard: {r:1.03, h:2.11, half:.82, radius:.21, count:7},
  Patio: {r:1.31, h:2.70, half:0, radius:1.14, count:1},
  ScienceArt: {r:1.07, h:2.83, half:0, radius:.86, count:1},
};

function place([name,x,y,degrees], terrain, {colliders,occluders}) {
  const {r,h,half,radius,count}=shapes[name];
  const yaw=THREE.MathUtils.degToRad(degrees), u=Math.cos(yaw), v=Math.sin(yaw);
  occluders.push({name,x,y,r,h});
  for(let i=0;i<count;i++){
    const t=count===1 ? 0 : half*(2*i/(count-1)-1);
    colliders.push({x:x+t*u,y:y+t*v,r:radius});
  }
  // Set a level plinth on gently sloping terrain. Its skirt extends below grade.
  let base=terrain.worldY(x,-y);
  for(const side of [-1,1]){
    for(const across of [-1,0,1]){
      const a=side*(half+radius), b=across*radius;
      base=Math.max(base,terrain.worldY(x+a*u-b*v,-y-a*v-b*u));
    }
  }
  return {name,x,y,yaw,base};
}

function court(name, items, library) {
  const lod=new THREE.LOD(), near=new THREE.Group(), anchor=items[0];
  lod.name=name+' commons';
  lod.position.set(anchor.x,anchor.base,-anchor.y);
  const batches=new Map();
  for(const item of items){
    const matrix=new THREE.Matrix4().makeRotationY(item.yaw);
    matrix.setPosition(item.x-anchor.x,item.base-anchor.base,anchor.y-item.y);
    if (!batches.has(item.name)) batches.set(item.name,[]);
    batches.get(item.name).push(matrix);
  }
  for(const [type,transforms] of batches){
    library.getObjectByName(type).traverse(o=>{
      if (!o.isMesh) return;
      const batch=new THREE.InstancedMesh(o.geometry,o.material,transforms.length);
      batch.name=type;
      batch.castShadow=batch.receiveShadow=true;
      const m=new THREE.Matrix4();
      transforms.forEach((t,i)=>batch.setMatrixAt(i,m.multiplyMatrices(t,o.matrixWorld)));
      batch.computeBoundingSphere();
      near.add(batch);
    });
  }
  lod.addLevel(near,0);
  lod.addLevel(new THREE.Group(),165,.1);
  return lod;
}

export async function addCommons({terrain,redraw}) {
  const {GLTFLoader}=await import('./vendor/GLTFLoader.js?v=551a6b60f8');
  const library=(await new GLTFLoader().loadAsync('guides/campus-commons.glb'+'?v=551a6b60f8')).scene;
  library.updateMatrixWorld(true);
  // Simulate weak ambient bounce on painted surfaces at dusk. Only the row of
  // warm bulbs uses a separate emissive material.
  library.traverse(o=>{
    if (!o.isMesh || o.material.emissive.getHex()) return;
    o.material.onBeforeCompile=shader=>{
      shader.fragmentShader=shader.fragmentShader.replace('#include <emissivemap_fragment>',
        '#include <emissivemap_fragment>\n totalEmissiveRadiance += .10 * diffuseColor.rgb;');
    };
  });
  const group=new THREE.Group();
  group.name='Campus commons';
  group.userData={colliders:[],occluders:[]};
  for(const [name,locations] of courts){
    group.add(court(name,locations.map(row=>place(row,terrain,group.userData)),library));
  }
  redraw();
  return group;
}
