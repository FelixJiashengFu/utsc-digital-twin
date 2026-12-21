// A small stone landing between the Student Centre bay and the junction.
// Local s follows the SL path. Positive t is the northeast side of the path.
import * as THREE from 'three';

const startX=-14.7, startY=-30.7;
const length=Math.hypot(9.8,4.6), west=9.8/length, north=4.6/length;
// Each row gives the two ends of a cross-section (s,t) in metres. Chamfer the
// corners around the planter and meet the oblique SL wall at the far end.
const sections = [
  [-3.66,-2.03, -3.66,2.62],
  [-2.45,-3.22, -2.52,3.76],
  [ 1.33,-3.61,   .83,3.76],
  [ 2.10,-3.15,  1.45,3.31],
  [ 3.94,-1.39,  3.47,1.78],
  [ 6.85,-1.39,  7.11,1.76],
  [11.11,-1.39, 10.52,2.16],
];

// Four courses of warm, staggered limestone with narrow recessed joints.
// A tiny repeating mipmapped texture keeps the joints quiet in aerial views.
function limestone() {
  const w=512, h=256, pixels=new Uint8Array(w*h*4);
  const tones=[0,3,-3,1, -2,2,0,-4, 2,-2,1,3, 0,-3,3,-1];
  for (let y=0;y<h;y++) for (let x=0;x<w;x++) {
    const row=y>>6, col=(x+(row%2)*64)%w;
    const u=col%128, v=y%64;
    const shade = u<2 || v<2 ? -35 : u===2 || v===2 ? 9 : 0;
    const tone=tones[row*4+(col>>7)]+shade;
    const i=(y*w+x)*4;
    pixels[i]=213+tone; pixels[i+1]=208+tone; pixels[i+2]=198+tone; pixels[i+3]=255;
  }
  const texture = new THREE.DataTexture(pixels,w,h);
  texture.colorSpace=THREE.SRGBColorSpace;
  texture.wrapS=texture.wrapT=THREE.RepeatWrapping;
  texture.magFilter=THREE.LinearFilter;
  texture.minFilter=THREE.LinearMipmapLinearFilter;
  texture.anisotropy=4;
  texture.generateMipmaps=texture.needsUpdate=true;
  return texture;
}

// Split a convex piece on a grid line. Only points on the original perimeter
// carry a common edge bit, so internal cuts never produce a vertical wall.
function split(poly,axis,cut) {
  const left=[], right=[];
  let a=poly.at(-1), da=axis(a)-cut;
  for (const b of poly) {
    const db=axis(b)-cut;
    if (da*db<0) {
      const t=da/(da-db);
      const p={x:a.x+(b.x-a.x)*t, y:a.y+(b.y-a.y)*t, edge:a.edge&b.edge};
      left.push(p);
      right.push(p);
    }
    if (db<=0) left.push(b);
    if (db>=0) right.push(b);
    a=b;
    da=db;
  }
  return [left,right].filter(part=>part.length>=3);
}

export function studentPlaza(terrain) {
  // Terrain.height uses the same split at each grid cell's southwest–northeast
  // diagonal. Clipping here matches its slope changes exactly between vertices.
  const gx=p=>(p.x-terrain.x0)/terrain.dx, gy=p=>(p.y-terrain.y0)/terrain.dx;
  const axes=[gx,gy,p=>gx(p)-gy(p)];
  const position=[], colors=[], uv=[], indices=[];
  const stone = new THREE.Color('#ffffff');
  const trim = new THREE.Color('#bac4d0'), edge = new THREE.Color('#8996a3');
  const elevation=terrain.worldY(startX,-startY);
  function vertex(p,color,lower=false) {
    const dx=p.x-startX, dy=p.y-startY;
    const s=-west*dx+north*dy, t=north*dx+west*dy;
    const lift=lower ? -.055 : .397;
    position.push(dx,terrain.worldY(p.x,-p.y)-elevation+lift,-dy);
    colors.push(color.r,color.g,color.b);
    if (color===edge) uv.push((s+t)/3.2,(lift+.055)/1.6);
    else uv.push(s/3.2,t/1.6);
  }
  function piece(poly,color) {
    const first=position.length/3;
    for (const p of poly) vertex(p,color);
    for (let i=2;i<poly.length;i++) indices.push(first,first+i-1,first+i);
    for (let i=0;i<poly.length;i++) {
      const a=poly[i], b=poly[(i+1)%poly.length];
      if (!(a.edge&b.edge)) continue;
      const k=position.length/3;
      vertex(a,edge);
      vertex(a,edge,true);
      vertex(b,edge,true);
      vertex(b,edge);
      indices.push(k,k+1,k+2,k,k+2,k+3);
    }
  }
  function drape(quad,color) {
    let parts=[quad];
    for (const axis of axes) {
      const coords=quad.map(axis);
      for (let k=Math.floor(Math.min(...coords))+1;k<Math.max(...coords);k++) {
        parts=parts.flatMap(part=>split(part,axis,k));
      }
    }
    for (const part of parts) piece(part,color);
  }

  let previous;
  sections.forEach(([s0,t0,s1,t1],i)=>{
    const end=i===0 ? 4 : i===sections.length-1 ? 8 : 0;
    const band=.155/(t1-t0);
    const row=[0,band,1-band,1].map((f,j)=>{
      const s=s0+(s1-s0)*f, t=t0+(t1-t0)*f;
      return {x:startX-west*s+north*t, y:startY+north*s+west*t,
        edge:end | (j===0 ? 1 : j===3 ? 2 : 0)};
    });
    if (previous) for (let j=0;j<3;j++) {
      drape([previous[j],previous[j+1],row[j+1],row[j]],j===1?stone:trim);
    }
    previous=row;
  });
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(position,3));
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const mesh=new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({
    map:limestone(), vertexColors:true, roughness:.94, side:THREE.DoubleSide,
  }));
  mesh.name='Student Centre forecourt';
  mesh.position.set(startX,elevation,-startY);
  mesh.receiveShadow=true;
  // Existing road ribbons are drawn without depth writes at orders 2–13.
  mesh.renderOrder=16;
  return mesh;
}
