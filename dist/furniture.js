import * as THREE from 'three';
import { studentPlaza } from './plaza.js?v=775537e84d';

// Curated in metres east, north, yaw (degrees). The furnishings are artistic
// additions to the digital twin, not a survey of real-world fixtures.
const sites = [
  ['Student Centre plaza', [
    ['Welcome', -12.15,-39.30,-162],
    ['Planter', -9.37,-38.39,-162], ['Planter', -14.93,-40.20,-162],
    ['Cycle', -7.32,-39.17,-138], ['Bench', -17.02,-39.99,165],
    ['Lamp', -5.89,-39.54], ['Lamp', -18.62,-39.22],
    ['Maple', -5.52,-41.53], ['Maple', -18.08,-43.03],
    ['Bench', -21.56,-31.15,62], ['Cycle', -23.42,-32.72,54],
    ['Planter', -19.94,-30.89,43], ['Lamp', -24.72,-33.79], ['Maple', -23.90,-35.50],
    ['Bench', -7.05,-26.42,-54], ['Planter', -6.15,-28.25,-54],
    ['Maple', -4.30,-25.31], ['Lamp', -7.77,-28.02],
  ]],
  ['Library and bus loop', [
    ['Bench', 46.39,-130.73,-116], ['Lamp', 45.00,-132.37],
    ['Planter', 41.46,-125.68,23], ['Cycle', 68.03,-74.25,180],
    ['Lamp', 70.77,-69.83], ['Maple', 32.91,-68.03],
  ]],
  ['North campus', [
    ['Bench', -282.57,256.17,-105], ['Planter', -283.94,254.54,-133],
    ['Lamp', -285.34,253.39], ['Cycle', -286.65,261.70,-6],
    ['Maple', -290.50,257.49], ['Bench', -240.71,161.96,174],
    ['Lamp', -237.55,162.96], ['Planter', -242.87,161.01,161],
  ]],
  ['Science and ravine', [
    ['Bench', -79.86,-178.61,-147], ['Lamp', -76.23,-173.35],
    ['Cycle', -225.46,-67.77,92], ['Lamp', -218.45,-65.23],
    ['Bench', 2.66,-177.23,151], ['Lamp', 7.21,-172.41],
  ]],
];

// Code, approximate segment midpoint, width, along-wall offset and optional
// elevation relative to the central path across the steep side of the quad.
// The panels follow the actual footprint segments.
const facades = [
  ['WallSL','SL',-27.6,-31.1,8.22,.95],
  ['Bay','SL',-27.6,-31.1,2.74,6.55,-.39],
  ['CampusArt','SL',-14.35,-17.25,7.74,-6.66,-2.55],
  ['WallBV','BV',-12.05,-48.7,7.66],
  ['Mural','BV',-5.60,-47.20,6.85],
  ['Mural','SL',-14.35,-17.25,6.85,1.06,-.48],
  ['Mural','HL',4.50,-21.65,6.85],
];

// Chains of small circles keep the ends of a bench solid without blocking
// the walkway in front of it. Radii exclude the visitor's own clearance.
const footprints = {
  Welcome:[1.56,.48,7], Planter:[.47,.40,3], Cycle:[.61,.34,4],
  Bench:[.66,.40,4], Lamp:[0,.23,1], Maple:[0,.79,1],
};

export const furnitureColliders = [];

function attachFacade([name,code,px,py,width,offset=0,level], data, buildings, terrain) {
  const record = buildings.recs.find(r=>!r.skip && data.info[r.info]?.code === code);
  if (!record) return;
  const wall = record.outer;
  for (let i=0;i<wall.length;i++) {
    const [x,y]=wall[i], [a,b]=wall[(i+1)%wall.length];
    const dx=a-x, dy=b-y;
    if (Math.hypot((a+x)/2-px,(b+y)/2-py)>.35 || Math.hypot(dx,dy)<width+2*Math.abs(offset)) continue;
    const yaw=Math.atan2(dy,dx);
    px+=offset*Math.cos(yaw);
    py+=offset*Math.sin(yaw);
    let ground=-Infinity;
    for (let j=-4;j<=4;j++) {
      const t=width*j/8;
      ground=Math.max(ground,terrain.worldY(px+t*Math.cos(yaw),-py-t*Math.sin(yaw)));
    }
    const base = level == null ? ground+.32 : terrain.worldY(-14.7,30.7)+level;
    return {name,x:px,y:py,yaw,base};
  }
}

function freeStanding([name,x,y,angle=0], terrain, colliders) {
  const yaw=THREE.MathUtils.degToRad(angle), u=Math.cos(yaw), v=Math.sin(yaw);
  const [half,r,count] = footprints[name];
  for (let i=0;i<count;i++) {
    const t = count===1 ? 0 : half*(2*i/(count-1)-1);
    colliders.push({x:x+t*u,y:y+t*v,r});
  }
  // Seat supports and bicycle wheels sit on opposite sides of a gentle grade.
  const height = t => terrain.worldY(x+t*u,-y-t*v);
  const width = name==='Cycle' ? .546 : name==='Bench' ? .716 : 0;
  const roll = width ? Math.atan2(height(width)-height(-width),2*width) : 0;
  const base = width ? (height(width)+height(-width))/2 : height(0);
  return {name,x,y,yaw,base,roll};
}

function cluster(name, items, library) {
  const lod = new THREE.LOD(), group = new THREE.Group();
  lod.name=name;
  const first=items[0];
  lod.position.set(first.x,first.base,-first.y);
  const batches = new Map();
  for (const {name,x,y,base,yaw,roll=0} of items) {
    const matrix = new THREE.Matrix4().makeRotationY(yaw);
    if (roll) matrix.multiply(new THREE.Matrix4().makeRotationZ(roll));
    matrix.setPosition(x-first.x, base-first.base, first.y-y);
    if (!batches.has(name)) batches.set(name,[]);
    batches.get(name).push(matrix);
  }
  // Draw repeated furnishings in a single batch per material and neighbourhood.
  for (const [type,matrices] of batches) {
    library.getObjectByName(type).traverse(o=>{
      if (!o.isMesh) return;
      const batch = new THREE.InstancedMesh(o.geometry,o.material,matrices.length);
      batch.name=type;
      batch.castShadow = batch.receiveShadow = true;
      const placement = new THREE.Matrix4();
      matrices.forEach((m,i)=>batch.setMatrixAt(i,placement.multiplyMatrices(m,o.matrixWorld)));
      batch.computeBoundingSphere();
      group.add(batch);
    });
  }
  lod.addLevel(group,0);
  lod.addLevel(new THREE.Group(),220,.1);
  return lod;
}

export async function addCampusFurniture({scene,terrain,data,buildings,redraw}) {
  const {GLTFLoader} = await import('./vendor/GLTFLoader.js?v=775537e84d');
  const library = (await new GLTFLoader().loadAsync('guides/campus-furniture.glb'+'?v=775537e84d')).scene;
  library.updateMatrixWorld(true);
  const materials = new Set();
  library.traverse(o=>{
    if (!o.isMesh || materials.has(o.material)) return;
    const mat=o.material;
    materials.add(mat);
    // A small amount of bounced light keeps the coloured panels legible after
    // sunset without adding dynamic point lights for every lamp in the model.
    if (!mat.emissive.getHex()) mat.onBeforeCompile = shader => {
      shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>',
        '#include <emissivemap_fragment>\n totalEmissiveRadiance += .12 * diffuseColor.rgb;');
    };
  });
  const group = new THREE.Group(), colliders = [];
  group.name='Campus furniture';
  group.add(studentPlaza(terrain));
  for (const [name,locations] of sites) {
    const items=locations.map(row=>freeStanding(row,terrain,colliders));
    if (name==='Student Centre plaza') {
      for (const row of facades) {
        const panel=attachFacade(row,data,buildings,terrain);
        if (panel) items.push(panel);
      }
    }
    group.add(cluster(name,items,library));
  }
  // The festival and stamp trail can finish their parallel loads first.
  // Keep those collision circles when the original furniture is ready.
  furnitureColliders.push(...colliders);
  group.userData.colliders=colliders;
  scene.add(group);
  redraw();
  return group;
}
