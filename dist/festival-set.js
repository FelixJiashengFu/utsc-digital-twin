import * as THREE from 'three';
import { festivalSite as site, festivalGround, festivalPaving, festivalPhotoBase,
  festivalApron, festivalEdges } from './festival-site.js?v=775537e84d';

// Local X runs along the counter. Negative local Y faces the audience.
function offset(p, across, depth) {
  const {x,y,yaw}=p, u=Math.cos(yaw), v=Math.sin(yaw);
  return {x:x+across*u-depth*v,y:y+across*v+depth*u,yaw};
}

function paving(terrain,gate) {
  const positions=[],colors=[],indices=[],color=new THREE.Color();
  function tile(a,b,c,d,hex) {
    const i=positions.length/3;
    color.setHex(hex);
    for(const {x,y,z} of [a,b,c,d]) {
      positions.push(x,z,-y);
      colors.push(color.r,color.g,color.b);
    }
    indices.push(i,i+1,i+2,i+2,i+3,i);
  }
  const point=(x,y)=>({x,y,z:festivalPaving(terrain,x,y)-.004});
  const skirt=p=>({...p,z:terrain.worldY(p.x,-p.y)-.08});
  const blocks=[0xd8cfc0,0xe1d9c9,0xded4c4,0xdad3c6,0xd7cdbb];
  // Cut the outer rows to the footpaths. The narrow border and stone edges
  // follow the slope, the center of the square stays completely level.
  function section(south,north,edges,columns,rows) {
    const row=j=>{
      const y=south+(north-south)*j/rows;
      const [a,b]=edges(y);
      return Array.from({length:columns+1},(_,i)=>point(a+(b-a)*i/columns,y));
    };
    let low=row(0);
    for(let j=0;j<rows;j++) {
      const high=row(j+1);
      for(let i=0;i<columns;i++) {
        const a=low[i],b=low[i+1],c=high[i+1],d=high[i];
        const rim=Math.min(i,columns-i-1,j,rows-j-1);
        const body=blocks[(i*i+13*j+7*i*j)%blocks.length];
        tile(a,b,c,d,rim===0?0x718389:rim===1?0xbba587:body);
        if(i===0) tile(a,d,skirt(d),skirt(a),0x717980);
        if(i===columns-1) tile(c,b,skirt(b),skirt(c),0x717980);
        if(!j) tile(b,a,skirt(a),skirt(b),0x717980);
        if(j===rows-1) tile(d,c,skirt(c),skirt(d),0x717980);
      }
      low=high;
    }
  }
  section(festivalApron.south,festivalApron.north,festivalEdges,54,42);
  section(27.85,34.9,()=>[-51.4,festivalApron.west],28,20);

  // Short spurs link both terraces to the diagonal SL path. Anchor the
  // lower edge to the north side of its 2.2 m ribbon instead of covering it.
  function spur(x,north) {
    function p(i,j) {
      const east=x+(i-3)*.344;
      const foot=14+(-31.9-east)*9.8/15.3+1.272;
      const vertex=point(east,foot+(north-foot)*j/12);
      vertex.z-=.011*(1-j/12);
      return vertex;
    }
    for(let i=0;i<6;i++) for(let j=0;j<12;j++){
      const a=p(i,j),b=p(i+1,j),c=p(i+1,j+1),d=p(i,j+1);
      tile(a,b,c,d,i===0||i===5?0x718389:blocks[(i+j)%5]);
      if(i===0) tile(a,d,skirt(d),skirt(a),0x717980);
      if(i===5) tile(c,b,skirt(b),skirt(c),0x717980);
    }
  }
  spur(-35.55,festivalApron.south);
  spur(-46.1,27.85);

  // The original path is 2.2 m across. Add shoulders that support the
  // course markers while keeping room for runners to disperse on both sides.
  for(const q of [-1,1]){
    const edge=(x,i)=>{
      const p=offset(gate,q*x,(i-10)*.52);
      return point(p.x,p.y);
    };
    for(let i=0;i<20;i++){
      const a=edge(1.084,i),b=edge(2.06,i),c=edge(2.06,i+1),d=edge(1.084,i+1);
      const tone=i%2 ? 0xbda385 : 0x939e9c;
      if(q>0) tile(a,b,c,d,tone);
      else tile(b,a,d,c,tone);
      if(q>0) tile(c,b,skirt(b),skirt(c),0x717980);
      else tile(b,c,skirt(c),skirt(b),0x717980);
      if(!i || i===19){
        const left=i?c:a,right=i?d:b;
        if(q>0) tile(right,left,skirt(left),skirt(right),0x717980);
        else tile(left,right,skirt(right),skirt(left),0x717980);
      }
    }
  }

  // Brass and glazed stone rings inset into the dance floor.
  const dance=site.dance;
  const ring=(r,i)=>{
    const p=offset(dance,r*Math.cos(i*Math.PI/36),r*Math.sin(i*Math.PI/36));
    return {...p,z:festivalPaving(terrain,p.x,p.y)+.002};
  };
  for(let i=0;i<72;i++){
    for(const [r,s,tone] of [[3.63,3.67,0xd3a460],[3.69,3.83,i%3?0x769995:0x397a7d],
      [3.84,3.91,0xb08759],[2.09,2.14,0xb89a73],[.49,.57,0xb89a73]]){
      tile(ring(r,i),ring(s,i),ring(s,i+1),ring(r,i+1),tone);
    }
  }
  // A low race strip across the existing 2.2 m path, with a chequered start.
  const stripe=(i,j)=>{
    const p=offset(gate,(i-8)*.135,(j-2)*.135);
    return {...p,z:festivalGround(terrain,p.x,p.y)+.033};
  };
  for(let i=0;i<16;i++) for(let j=0;j<4;j++){
    tile(stripe(i,j),stripe(i+1,j),stripe(i+1,j+1),stripe(i,j+1),(i+j)%2?0x132b48:0xfff6dc);
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const floor=new THREE.Mesh(geo,new THREE.MeshStandardMaterial({vertexColors:true,roughness:.89}));
  floor.name='Festival paving';
  floor.receiveShadow=true;
  return floor;
}

export async function addFestivalSet({terrain,redraw}) {
  const { GLTFLoader }=await import('./vendor/GLTFLoader.js?v=775537e84d');
  const {scene:library}=await new GLTFLoader().loadAsync('guides/campus-festival.glb'+'?v=775537e84d');
  library.updateMatrixWorld(true);
  library.traverse(o=>{
    if(!o.isMesh || o.material.emissive.getHex()) return;
    o.material.onBeforeCompile=shader=>{
      shader.fragmentShader=shader.fragmentShader.replace('#include <emissivemap_fragment>',
        '#include <emissivemap_fragment>\n totalEmissiveRadiance += .14 * diffuseColor.rgb;');
    };
  });
  const group=new THREE.Group(), near=new THREE.Group(), lod=new THREE.LOD();
  const colliders=[],occluders=[],batches=new Map();
  const {stage,coffee,benches,table,photo,arch}=site;
  const gate={...arch,yaw:arch.yaw+Math.PI};
  group.name='Campus festival';
  group.userData={colliders,occluders,cups:['Latte','IcedCoffee','Cocoa'].map(name=>library.getObjectByName(name))};
  // Keep world-space poses; only the LOD needs to be centered on the lawn.
  lod.position.set(stage.x,festivalGround(terrain,stage.x,stage.y),-stage.y);
  near.position.copy(lod.position).negate();
  near.add(paving(terrain,gate));
  function place(name,p,z=festivalGround(terrain,p.x,p.y)) {
    const m=new THREE.Matrix4().makeRotationY(p.yaw||0);
    m.setPosition(p.x,z,-p.y);
    if(!batches.has(name)) batches.set(name,[]);
    batches.get(name).push(m);
    // The architectural backdrops should stay visible when looking at a
    // performer or ordering coffee. Only foreground furniture is cut away.
    const dims={RaceArch:[2.1,4.2],RacePennant:[.69,3.04],FestPlanter:[.54,1.32],ArtsLantern:[.2,1.06],
      LowTable:[.67,1.06],FestBench:[1.09,.98]}[name];
    if(dims) occluders.push({name,x:p.x,y:p.y,r:dims[0],h:dims[1]});
  }
  const solid=({x,y},r)=>colliders.push({x,y,r});
  function rail(p,depth,half,r,count) {
    for(let i=0;i<count;i++) solid(offset(p,half*(2*i/(count-1)-1),depth),r);
  }

  place('ArtsStage',stage);
  for(const d of [-1.06,0,1.06]) rail(stage,d,3.71,.697,8);
  for(const x of [-41.05,-29.92]){
    const cord={x,y:30.69,yaw:Math.PI/2};
    place('LightGarland',cord);
    for(const side of [-1,1]) solid(offset(cord,side*4.49,0),.15);
  }
  place('BrewBar',coffee);
  rail(coffee,-.434,1.561,.258,10);
  for(const sign of [-1,1]) for(const d of [-.17,.12,.41,.617]){
    solid(offset(coffee,1.723*sign,d),.135);
  }
  for(const bench of benches) {
    place('FestBench',bench);
    // The open space beneath the leading slat lets the seated animation
    // plant its feet at the 40 cm approach point before standing up.
    rail(bench,.085,.755,.28,5);
  }
  place('LowTable',table);
  solid(table,.626);

  place('PhotoTerrace',photo,festivalPhotoBase(terrain));
  rail(photo,2.083,3.943,.271,19);
  for(const q of [-1,1]){
    for(const d of [-.89,-.53,-.17,.19,.55,.91,1.27,1.63]) solid(offset(photo,q*3.99,d),.244);
  }
  for(const [x,y] of [[-40.59,31.45],[-30.63,33.59],[-29.12,34.04],[-24.13,34.04],
    [-28.51,26.46],[-24.58,26.52],[-50.59,28.63],[-41.83,28.63]]){
    const pot={x,y};
    place('FestPlanter',pot);
    solid(pot,.439);
  }
  for(const [x,y] of [[-40.83,29.32],[-40.32,24.24],[-39.41,22.73],[-30.07,22.62],
    [-29.81,29.42],[-23.48,29.91],[-50.85,30.08],[-41.79,32.45]]){
    const marker={x,y};
    place('ArtsLantern',marker);
    solid(marker,.163);
  }

  place('RaceArch',gate);
  for(const q of [-1,1]){
    solid(offset(gate,q*2.205,0),.5);
    for(const along of [-3.25,3.25]){
      const pole=offset(gate,q*1.96,along);
      if(q<0) pole.yaw+=Math.PI;
      place('RacePennant',pole);
      solid(pole,.193);
    }
    for(const along of [-4.55,-2.22,-1.109,1.109,2.22,4.55]){
      const cone=offset(gate,q*1.69,along);
      place('RaceCone',cone);
      solid(cone,.147);
    }
  }

  for(const [name,matrices] of batches){
    library.getObjectByName(name).traverse(o=>{
      if(!o.isMesh) return;
      const batch=new THREE.InstancedMesh(o.geometry,o.material,matrices.length);
      batch.name=name;
      batch.castShadow=batch.receiveShadow=true;
      const m=new THREE.Matrix4();
      matrices.forEach((a,i)=>batch.setMatrixAt(i,m.multiplyMatrices(a,o.matrixWorld)));
      batch.computeBoundingSphere();
      near.add(batch);
    });
  }
  lod.addLevel(near,0);
  lod.addLevel(new THREE.Group(),210,.1);
  group.add(lod);
  redraw();
  return group;
}
