// Fictional details attached to exterior walls in the campus snapshot.
// Coordinates identify a segment by its midpoint, not by an assumed door.
// Every entry and window offset is measured along that real segment in metres.
// Columns: code, midpoint E/N, entry offsets, planted windows, upper bays.
import * as THREE from 'three';

const walls=[
  ['SL', -27.60,-31.10, [-5.57], [], 4],
  ['SL', -14.35,-17.25, [7.54], [], 6],
  ['SL',  -2.20,  9.80, [11.6], [-13,-8.6,7.2,15.8], 10],
  ['SL', -30.65,  6.55, [-4.66], [-.62,8.25], 5],
  ['SL', -47.70, 17.85, [-1.9], [-6.18,2.37,6.48], 5],
  ['BV', -12.05,-48.70, [], [], 2],
  ['BV',  -5.60,-47.20, [], [], 2],
  ['BV',    .85,-45.70, [], [], 2],
  ['BV', -17.50,-48.75, [], [0], 1],
  ['BV', -23.35,-48.60, [.25], [], 2],
  ['BV', -31.50,-51.85, [], [], 4],
  ['BV', -52.00,-83.20, [0], [-9,-4.5,4.5,9], 10],
  ['HL',   4.50,-21.65, [7.5], [], 6],
  ['HL',  33.00,-58.70, [17.25], [12.81,21.7], 12],
  ['AC',  -8.60,-144.25, [21.42], [1], 14],
  ['AC',  14.35,-156.20, [], [0], 1],
  ['AC',  27.30,-139.75, [-13.8], [-9.56], 10],
  ['AC',  46.00,-111.55, [-7.3], [], 6],
  ['AC',  26.90,-85.95, [-21], [-25.3,-16.7,0,4.2], 12],
  ['HW', -32.20,-160.60, [-.24], [-8.6,-4.5,4.1,8.3], 6],
  ['SW', -78.35,-138.40, [7.05], [-5.9,-1.8,2.5], 6],
  ['SW', -94.20,-133.60, [], [-2.1], 2],
  ['SW', -77.60,-167.75, [], [], 9],
];

function facade(outer,x,y) {
  for(let i=0;i<outer.length;i++) {
    const [a,b]=outer[i], [c,d]=outer[(i+1)%outer.length];
    const px=(a+c)/2,py=(b+d)/2;
    if(Math.hypot(px-x,py-y)>.16) continue;
    const len=Math.hypot(c-a,d-b);
    if(len<3.2) continue;
    const u=(c-a)/len,v=(d-b)/len;
    // Exterior rings run anticlockwise in east/north space. Local +Z points
    // out through the door and local +X follows the edge in world space.
    return {len,yaw:Math.atan2(v,u),
      at:(t,normal=0)=>({x:px+t*u+normal*v,y:py+t*v-normal*u})};
  }
}

// Batches use a nearby building origin to keep instance translations small.
// All parts of a porch share the camera footprint, including its 3D lettering.
function cluster(code,rows,assets) {
  const group=new THREE.Group(), lod=new THREE.LOD();
  const origin=rows[0];
  lod.name=code+' frontage';
  lod.position.set(origin.x,origin.base,-origin.y);
  const batches=new Map();
  for(const item of rows) {
    const {x,y,yaw,base,name}=item;
    const matrix=new THREE.Matrix4().makeRotationY(yaw);
    matrix.setPosition(x-origin.x,base-origin.base,origin.y-y);
    if(!batches.has(name)) batches.set(name,[]);
    batches.get(name).push(matrix);
  }
  for(const [name,matrices] of batches) {
    const module=assets.getObjectByName(name);
    const batch=new THREE.InstancedMesh(module.geometry,module.material,matrices.length);
    batch.name=name;
    batch.castShadow=batch.receiveShadow=true;
    matrices.forEach((m,i)=>batch.setMatrixAt(i,m));
    batch.computeBoundingSphere();
    group.add(batch);
  }
  lod.addLevel(group,0);
  lod.addLevel(new THREE.Group(),118,.10);
  return lod;
}

export async function addCampusFronts({buildings,data,terrain,redraw}) {
  const {GLTFLoader}=await import('./vendor/GLTFLoader.js?v=775537e84d');
  const {scene:assets}=await new GLTFLoader().loadAsync('guides/campus-fronts.glb'+'?v=775537e84d');
  // Give the warm glass, white lettering and lit wall sconces a soft glow
  // after sunset without adding lights to the main scene.
  assets.getObjectByName('Portico').material.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <emissivemap_fragment>',
      '#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * (.12 + .42 * smoothstep(.64,.95,diffuseColor.r));');
  };
  const group=new THREE.Group(), colliders=[], occluders=[], byCode=new Map();
  group.name='Campus frontages';
  group.userData={colliders,occluders};
  const plaza=terrain.worldY(-14.7,30.7);
  for(const [code,x,y,doors,bays,count] of walls) {
    const record=buildings.recs.find(b=>!b.skip && data.info[b.info]?.code===code);
    if(!record) continue;
    const wall=facade(record.outer,x,y);
    if(!wall) continue; // Fail closed if the mapped footprint changes.
    if(!byCode.has(code)) byCode.set(code,[]);
    const entries=byCode.get(code);
    const floor=(t,depth=.23)=>{
      const p=wall.at(t,depth);
      return terrain.worldY(p.x,-p.y);
    };
    function add(name,t,base,r,h) {
      const pos=wall.at(t);
      entries.push({...pos,base,name,yaw:wall.yaw});
      occluders.push({name,...pos,r,h});
    }
    function fit(t,door) {
      const half=door?2.10:1.60;
      if(Math.abs(t)+half>wall.len/2) return;
      const levels=Array.from({length:9},(_,i)=>floor(t+half*(i/4-1)));
      const high=Math.max(...levels);
      if(high-Math.min(...levels)>.52 || high+4>record.zw) return;
      if(door) {
        add('Portico',t,high,2.11,3.87);
        add('Letters'+code,t,high,2.11,3.87);
      } else add('ReadingBay',t,high,1.61,2.98);
      // The projecting handles and flower boxes need clearance. Bound only
      // the low hardware, leaving the full walking width beneath the canopy.
      const n=door?9:7;
      for(let i=0;i<n;i++) {
        const u=(half-.24)*(2*i/(n-1)-1);
        colliders.push({...wall.at(t+u,.186),r:.244});
      }
    }
    for(const t of doors) fit(t,true);
    for(const t of bays) fit(t,false);
    // Set a level course above all adjacent details. The Student Centre
    // murals face a steep embankment and use the plaza's reference grade.
    const step=3.32;
    if(count*step>wall.len) continue;
    const centres=Array.from({length:count},(_,i)=>(i-(count-1)/2)*step);
    const grade=Math.max(...centres.map(t=>floor(t)),code==='SL'?plaza:-Infinity);
    const level=grade+4.32;
    if(level+1.80<record.zw) for(const t of centres) add('Sunshade',t,level,1.61,1.69);
  }
  for(const [code,entries] of byCode) if(entries.length) group.add(cluster(code,entries,assets));
  redraw();
  return group;
}
