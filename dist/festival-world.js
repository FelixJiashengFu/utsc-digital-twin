import * as THREE from 'three';
import {addFestivalSet} from './festival-set.js?v=775537e84d';
import {festivalGround,festivalPhotoBase,festivalSite as site} from './festival-site.js?v=775537e84d';
import {streetView} from './street-view.js?v=775537e84d';
import {provideDrinkModels} from './social-rig.js?v=775537e84d';
import {addCampusBand} from './campus-band.js?v=775537e84d';
import {loop,clamp} from './festival-motion.js?v=775537e84d';

const palette=[0xff858c,0x54efdd,0xffd369,0x91acff,0xfba0e4];
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const up=new THREE.Vector3(0,1,0), dir=new THREE.Vector3();
const pulse=beat=>.5+.5*Math.cos(beat*Math.PI*2);

function poolTexture() {
  const el=document.createElement('canvas');
  el.width=el.height=128;
  const c=el.getContext('2d'), g=c.createRadialGradient(64,64,0,64,64,64);
  for(const [r,a] of [[0,1],[.35,.74],[.65,.45],[.82,.21],[1,0]]) g.addColorStop(r,'rgba(255,255,255,'+a+')');
  c.fillStyle=g;c.fillRect(0,0,128,128);
  return new THREE.CanvasTexture(el);
}

// The lamp direction, floor wash and the music all use the same clock.
// The cones are translucent geometry so low-power GPUs need no volume pass.
function houseLights(group,terrain) {
  const base=festivalGround(terrain,site.stage.x,site.stage.y);
  const set=new THREE.Group(); set.name='Lawn stage lighting';
  group.add(set);
  const pools=[], beams=[],lights=[], spots=[];
  const texture=poolTexture();
  function pool(x,y,z,r,tint) {
    const material=new THREE.MeshBasicMaterial({map:texture,color:tint,transparent:true,depthWrite:false,
      blending:THREE.AdditiveBlending,toneMapped:false});
    const m=new THREE.Mesh(new THREE.PlaneGeometry(r*2,r*2),material);
    m.position.set(x,base+z,-y);m.rotation.x=-Math.PI/2;m.renderOrder=20;set.add(m);
    return m;
  }
  function bulb(x,y,h,tint,reach) {
    const light=new THREE.PointLight(tint,0,reach,1.6);
    light.position.set(x,festivalGround(terrain,x,y)+h,-y);
    set.add(light);lights.push(light);
  }
  bulb(site.coffee.x,site.coffee.y-1,2.62,0xffc983,8.8);
  bulb(site.table.x,site.table.y,3.9,0xffd2ae,10.5);
  bulb(site.stage.x-2.25,31,3.15,0xff9ca9,9);
  bulb(site.stage.x+2.25,31,3.15,0x83ddff,9);
  bulb(site.photo.x,site.photo.y-1.6,4.3,0xffecdf,11);
  for(let i=0;i<8;i++) {
    const shade=palette[(i+2)%palette.length];
    const cone=new THREE.CylinderGeometry(.085,1.23,1,20,1,true);
    const colors=[];
    const tint=new THREE.Color(shade);
    for(let k=0;k<cone.attributes.position.count;k++) {
      const weight=cone.attributes.position.getY(k)>.1?1:.16;
      colors.push(tint.r*weight,tint.g*weight,tint.b*weight);
    }
    cone.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
    const beam=new THREE.Mesh(cone,new THREE.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false,
      side:THREE.DoubleSide,blending:THREE.AdditiveBlending,toneMapped:false}));
    const p=new THREE.Vector3(site.stage.x-3.584+i*1.024,base+3.98,-site.stage.y-.24);
    spots.push(p);beams.push(beam);set.add(beam);
    pools.push(pool(p.x,29,.026,1.5,shade));
  }
  return (beat,night,near,energy)=>{
    const t=reduced.matches?2:beat;
    const soft=near?1:0;
    lights[0].intensity=soft*(1.4+night*11);
    lights[1].intensity=soft*(2+night*14);
    lights[2].intensity=soft*(1.3+night*6)*(1+.28*pulse(t/2));
    lights[3].intensity=soft*(1.3+night*6)*(1+.28*pulse(t/2+.5));
    lights[4].intensity=soft*(1.5+night*17);
    for(let i=0;i<8;i++) {
      const from=spots[i],beam=beams[i],pool=pools[i];
      pool.position.x=from.x+Math.sin(t*.21+i*.73)*1.38;
      pool.position.z=-29.55+Math.cos(t*.35+i*.68)*.84;
      const q=pool.position;
      const glow=(.72+.17*pulse(t/4+i*.13)+.34*clamp(energy/12))*soft;
      beam.material.opacity=(.036+.13*night)*glow;
      pool.material.opacity=(.13+.28*night)*glow;
      beam.position.copy(from).lerp(q,.5);
      dir.copy(from).sub(q);
      beam.scale.y=dir.length();
      beam.quaternion.setFromUnitVectors(up,dir.normalize());
    }
  };
}

function raceWay(group,terrain) {
  const markers=new THREE.Group();
  markers.name='Alumni run markers';
  const shape=new THREE.Shape();
  shape.moveTo(0,.37);shape.lineTo(.315,-.08);shape.lineTo(.315,-.32);
  shape.lineTo(0,.08);shape.lineTo(-.315,-.32);shape.lineTo(-.315,-.08);shape.closePath();
  const geometry=new THREE.ShapeGeometry(shape), mat=new THREE.MeshBasicMaterial({color:0xffbb55,
    transparent:true,opacity:.93,depthWrite:false,side:THREE.DoubleSide,toneMapped:false});
  for(let d=2;d<loop.length-1;d+=3.5) {
    const p=loop.at(d),mark=new THREE.Mesh(geometry,mat);
    mark.position.set(p.x,festivalGround(terrain,p.x,p.y)+.065,-p.y);
    mark.rotation.order='YXZ';mark.rotation.x=-Math.PI/2;mark.rotation.y=Math.PI+p.yaw;
    mark.renderOrder=32;markers.add(mark);
  }
  markers.visible=false;
  group.add(markers);
  return markers;
}

function confetti(group,terrain) {
  const count=145;
  const mesh=new THREE.InstancedMesh(new THREE.PlaneGeometry(.081,.145),
    new THREE.MeshBasicMaterial({side:THREE.DoubleSide,toneMapped:false}),count);
  mesh.name='Festival confetti';
  mesh.visible=false;mesh.frustumCulled=false;group.add(mesh);
  const dummy=new THREE.Object3D();
  for(let i=0;i<count;i++) mesh.setColorAt(i,new THREE.Color(palette[i%palette.length]));
  return (pos,t)=>{
    mesh.visible=!!pos && !reduced.matches && t>=0 && t<4;
    if(!mesh.visible) return;
    const base=festivalGround(terrain,pos.x,pos.y);
    for(let i=0;i<count;i++) {
      const phase=t*.78-(i%27)/22;
      const x=Math.sin(i*52.91)*3.8+Math.sin(t*3+i*87)*.23;
      const d=Math.cos(i*.723)*1.6;
      const z=5.1-phase*1.7+Math.cos(i*6+t)*.35;
      dummy.position.set(pos.x+x,base+z,-pos.y+d);
      dummy.rotation.set(phase*6+i,phase*5+i*.7,phase*4-i);
      dummy.scale.setScalar(phase<0?0:clamp(z*2));
      dummy.updateMatrix();
      mesh.setMatrixAt(i,dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate=true;
  };
}

export function festivalWorld(options) {
  const {scene,terrain,sky,controls,camera,fixtures,redraw}=options;
  let group,loading,light,course,release,band,clear,at=0,spot=null;
  const warm=async()=>{
    if(group) return group;
    if(!loading) loading=addFestivalSet(options).then(set=>{
      provideDrinkModels(set.userData.cups);
      clear=streetView(set); light=houseLights(set,terrain);
      course=raceWay(set,terrain);release=confetti(set,terrain);
      fixtures.push(...set.userData.colliders);
      group=set;group.visible=false;scene.add(set);
      addCampusBand(options).then(result=>{
        band=result;
        group.add(band.group);
        redraw();
      }).catch(()=>console.warn('The band is unavailable.'));
      redraw();
      return set;
    }).catch(e=>{loading=null;throw e;});
    return loading;
  };
  function update(beat,running,energy) {
    if (!group) return;
    group.visible=true;
    const range=Math.hypot(camera.position.x-site.stage.x,camera.position.z+site.stage.y);
    course.visible=running;
    light(beat,sky.night,range<42,energy);
    clear(camera.position,controls.target,range<48 && controls.dist<25);
    release(spot,(performance.now()-at)/1000);
    if(band) {
      band.group.visible=range<75;
      if (band.group.visible) band.update(reduced.matches?0:beat);
    }
  }
  function leave() {if(group) group.visible=false;spot=null;}
  function celebrate(point) {spot=point;at=performance.now();}
  return {warm,update,leave,celebrate,get loaded(){return !!group;}};
}

// Held independently of the user's camera and canvas size so all the
// participants and the backdrop fit, including when shooting from a phone.
export function photoCamera(terrain,aspect=16/9,people=0) {
  const p=site.photo.camera, ground=festivalPhotoBase(terrain);
  const cam=new THREE.PerspectiveCamera(p.fov,aspect,.05,11000);
  cam.position.set(p.x,ground+p.z+(people>13 ? .88:people>7 ? .46:0),-p.y);
  cam.lookAt(site.photo.x,ground+p.targetZ,-site.photo.y);
  cam.updateMatrixWorld(true);
  return cam;
}
