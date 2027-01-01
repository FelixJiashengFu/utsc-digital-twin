import * as THREE from 'three';
import { modelingKit } from './indoor-kit.js?v=4e51c3abaf';
import { shops, frontage } from './venues.js?v=4e51c3abaf';

const ink=0x243b48, brass=0xc79757, concrete=0xe8d8ba;

// The street and aerial versions share the same bays, shop signs and doors.
// At map scale the existing terrain, roof and context building stay in place.
function buildFront(shop,street) {
  const group=new THREE.Group(), k=modelingKit(group), w=shop.width;
  const {box,sign,cyl}=k;
  const color=shop.tint, tea=shop.id==='coco';
  box(0,1.8,.025,w,4.1,.14,0x996042);
  box(0,3.49,.19,w-.13,1.22,.24,tea?0xfff1dc:color);
  sign(0,3.5,.318,w-.36,1.10,shop.sign,tea?0xfff1dc:color,tea?color:'#fffbf3');
  box(0,4.16,.29,w,.13,.67,ink);
  box(0,2.84,.39,w-.12,.13,.83,ink);
  box(0,2.75,.77,w-.12,.07,.045,brass);
  box(0,2.735,.36,w-.43,.038,.09,'#ffdf9d');
  box(0,1.34,.125,w-.59,2.68,.08,0x365569);
  for(const side of [-1,1]) {
    box(side*(w/2-.16),1.38,.16,.33,2.8,.38,concrete);
    box(side*(w/2-.16),.23,.19,.45,.53,.42,ink);
    box(side*(w/4+.32),.21,.19,w/2-1.03,.4,.15,ink);
    box(side*.476,1.12,.191,.91,2.21,.09,0x294456);
    for(const dx of [.025,.95,w/4+.34]) box(side*dx,1.35,.245,.07,2.7,.09,ink);
    box(side*.161,1.18,.33,.038,.54,.066,brass);
    box(side*1.68,1.56,.18,1.05,1.52,.025,'#fff0da');
    const x=side*1.68;
    box(x,1.57,.21,.96,1.44,.02,color);
    if (tea) {
      cyl(x,1.55,.261,.29,.21,.72,side>0?'#eec16c':'#fddfbc',16).scale.z=.04;
      box(x+.07,2,.26,.047,.3,.02,ink).rotation.z=-.15;
      box(x,1.912,.277,.62,.052,.02,0xfff6df);
      for(let i=-2;i<=2;i++) k.ball(x+i*.077,1.27+(i%2)*.02,.288,.038,.038,.014,ink);
    } else if (shop.id==='zaks') {
      k.ball(x,1.61,.315,.36,.36,.02,ink);
      k.ball(x,1.61,.34,.204,.204,.015,concrete);
      sign(x,1.61,.364,.24,.28,'8',concrete,ink);
    } else if (shop.id==='osmows') {
      box(x,1.56,.29,.35,.68,.02,concrete).rotation.z=.24;
      for(let i=-1;i<=1;i++) k.ball(x-.065+i*.09,1.84+i*.016,.308,.082,.097,.02,i===0?brass:'#7baf64');
    } else if (shop.id==='reginos') {
      k.ball(x,1.64,.26,.36,.36,.03,'#fff1cf');
      k.ball(x,1.64,.299,.302,.302,.02,'#eaa54c');
      for(let i=0;i<6;i++) k.ball(x+.18*Math.cos(i*2.4),1.64+.18*Math.sin(i*2.4),.32,.055,.054,.014,0xa64128);
    } else {
      k.ball(x,1.695,.29,.36,.24,.017,0xffd98e);
      box(x,1.53,.326,.78,.26,.024,color);
      for(let i=0;i<3;i++) box(x,1.564-i*.098,.361,.68,.081,.024,[0x6d9d3b,0x7a3b21,0xffbb34][i]);
      k.ball(x,1.30,.29,.344,.094,.02,0xffd98e);
    }
    box(x,1.02,.25,.72,.045,.02,concrete);
    if(street) {
      for(let i=0;i<12;i++) box(side*(w/2-.16),i*.21+.12,.355,.32,.012,.012,0xc6ad91);
      const tx=side*(w/2-1.15);
      box(tx,1.313,.177,1.24,1.79,.02,0x617987);
      for(let j=0;j<6;j++) box(tx,.66+j*.28,.199,1.25,.022,.025,0xa8b6b8);
      box(tx,1.85,.231,.033,.76,.02,ink);
      k.ball(tx,1.53,.24,.16,.12,.04,0xffcf7f);
      box(tx,1.586,.269,.42,.09,.04,brass);
      box(tx,1.53,.279,.47,.04,.04,ink);
      for(let j=0;j<3;j++) box(tx,.5+j*.11,.21,1.25,.083,.028,0x394856);
    }
  }
  box(0,2.24,.221,w-.61,.08,.115,ink);
  sign(0,2.475,.224,1.54,.33,'790   '+(shop.unit?' /   '+shop.unit:''),ink,'#fff4da');
  if(street) {
    const hit=new THREE.Mesh(new THREE.PlaneGeometry(w,4.2),new THREE.MeshBasicMaterial({visible:false}));
    hit.position.set(0,2.1,.4);
    hit.userData.door=shop.id;
    group.add(hit);
  }
  k.batch();
  return group;
}

export function mapShopfronts(terrain) {
  const group=new THREE.Group();
  for(const shop of shops) {
    const {x,y,yaw}=frontage(shop), item=buildFront(shop,false);
    item.position.set(x,terrain.worldY(x,-y),-y);
    item.rotation.y=yaw;
    group.add(item);
  }
  return group;
}

export const plazaSize=[40,24,12, -7.5,1.9,.52,.055];
export function streetDoor(shop) {
  return shop.side ? [-20,shop.along-12] : [shop.along-20,-12];
}
export function buildPlaza(k) {
  const {box,ball,cyl,block,plant,group,sign,shadow}=k;
  box(0,-.18,0,180,.27,180,0x787c81);
  box(0,-.06,-10,40,.12,4,0xcac6bc);
  box(-18,-.06,0,4,.12,24,0xcac6bc);
  for(let i=0;i<20;i++) box(i*2-19.95,.001,-10,.013,.002,4,0x80786e);
  for(let i=0;i<12;i++) box(-18,.001,i*2-12,4,.002,.013,0x80786e);
  for(let i=0;i<11;i++) {
    box(i*3.3-14,-.036,-4,.08,.014,6,'#fff7df');
    box(i*3.3-12.35,.036,-6.58,1.47,.16,.24,0xbcbab3);
    block(i*3.3-12.35,-6.58,1.47,.24);
  }
  box(0,2.42,-17,41,4.92,10,0xa3694c);
  box(-25,2.42,-3,10,4.92,30,0xa3694c);
  box(0,4.93,-16.6,41,.16,10,ink);
  box(-24.8,4.93,-3,10,.16,30,ink);
  // Parapet, a street number over the corner and striped fabric awnings.
  for (const [x,z,w,a] of [[0,-11.87,40,0],[-19.86,0,24,Math.PI/2]]) {
    for (const y of [4.36,4.76]) box(x,y,z,w,.08,.09,0x763f30,a);
    for (let j=-w/2+1;j<w/2;j+=2) {
      const dx=Math.cos(a)*j,dz=-Math.sin(a)*j;
      box(x+dx,4.58,z+dz,.056,.32,.09,0xcf906f,a);
    }
  }
  box(-19.13,2.48,-11.13,1.52,5.02,1.55,0xaa6241);
  block(-19.13,-11.13,1.52,1.55);
  box(-19.13,5.14,-11.13,1.94,.35,1.87,ink);
  sign(-19.13,4.41,-10.32,1.46,.78,'790',ink,'#fff3d4');
  for(let i=0;i<19;i++) {
    const z=-9.64+i*.513, fabric=i%2 ? '#b33024':'#f6e4c9';
    box(-19.05,2.99,z,.86,.074,.51,fabric).rotation.z=-.37;
    box(-18.658,2.75,z,.074,.23,.51,fabric);
  }
  for(const [x,z] of [[-10.3,-9.53],[.72,-9.38],[11,-9.38],[-17.54,2.02]]) {
    shadow(x,z,1.57,.82);
    block(x,z,.84,.57);
    for(const s of [-1,1]) box(x,.49,z+s*.14,.75,1.03,.055,brass).rotation.x=-s*.27;
    const label=x< -12 ? 'CRISPY' : x<0 ? 'BUBBLE\nTEA' : x<5 ? 'GRILL' : 'LUNCH';
    sign(x,.55,z+.177,.649,.776,label,ink,'#ffe8b9').rotation.x=-.27;
  }
  for (const shop of shops) {
    const item=buildFront(shop,true), [x,z]=streetDoor(shop);
    item.position.set(x,0,z);
    if(shop.side) item.rotation.y=Math.PI/2;
    group.add(item);
  }
  for(const [x,z] of [[-18.6,-10.45],[-18.84,-.2],[-18.84,10.74],[-9.2,-10.83],[1.54,-10.94],[10.2,-10.92],[19.26,-10.93]]) {
    plant(x,z,1.22);
    block(x,z,.61,.61);
  }
  for(const [x,z] of [[-15.44,6.6],[4.9,4.4],[17.78,1.64]]) {
    shadow(x,z,4,3.5);
    cyl(x,.35,z,.86,.73,.7,concrete,12);
    cyl(x,.72,z,.78,.78,.06,0x504838,12);
    cyl(x,2,z,.086,.19,3.18,0x70553e,9);
    block(x,z,1.7,1.7);
    for(let n=0;n<13;n++) {
      const a=n*2.4, dx=1.01*Math.cos(a),dz=1.1*Math.sin(a);
      ball(x+dx,3.66+n*.164,z+dz,1.15,1.27,1.23,[0xca6d2c,0xf09e35,0xb44224,0xe7b344][n%4]);
      ball(x+dx*.57,.8,z+dz*.58,.18,.21,.18,n%2?0x598541:0x376344);
    }
  }
  for(const [x,z] of [[-16.9,-4.8],[6.35,-9.13],[15.4,-9.13]]) {
    const angle=x<0?Math.PI/2:0;
    block(x,z,angle ? .76 : 2.24,angle ? 2.24 : .76);
    for(let i=-2;i<=2;i++) box(x+Math.sin(angle)*i*.119,.47,z+Math.cos(angle)*i*.119,2.2,.067,.107,0xac7245,angle);
    for(const j of [-.82,.82]) box(x+Math.cos(angle)*j,.2,z+Math.sin(angle)*j,.145,.47,.51,ink,angle);
  }
  // A streetscape beyond the pedestrian apron. The far-side sports hall is
  // deliberately simplified, the map remains the source of geographic scale.
  box(44,5,0,15,10,83,0xc6c5be);
  box(36.48,3.65,0,.12,6.65,74,0x617d8a);
  for(let j=-15;j<16;j++) box(36.34,3.67,2.4*j,.17,6.76,.13,ink);
  sign(36.25,7.95,0,25,1.4,'TORONTO PAN AM SPORTS CENTRE',ink,'#f3f5f6',-Math.PI/2);
  box(0,.015,17,130,.1,5,0x77944c);
  for(let j=-6;j<7;j++) {
    const x=j*6;
    box(x,2.8,36,5.95,5.8,12,0xb68168);
    box(x,3.85,29.95,4.8,1.86,.16,0x547185);
    cyl(x,2,17,.12,.24,4,0x614332,8);
    for(let i=0;i<8;i++) ball(x+Math.cos(i*2.4)*1.25,4+i*.33,17+Math.sin(i*2.4)*1.45,
      1.95,1.83,1.92,[0x778a40,0xce8237,0xb65223,0x8ba547,0xe5ad46][Math.abs(j+i)%5]);
  }
}
