// Exercise the shipped GLB skeletons and skinned vertices offline.
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import {readFileSync} from 'node:fs';
const file=path=>new URL('../src/'+path,import.meta.url);
registerHooks({
  resolve(spec,ctx,next) {
    return next(spec==='three' ? file('vendor/three.module.min.js').href : spec,ctx);
  },
});
const T=await import('three');
const {GLTFLoader}=await import('../src/vendor/GLTFLoader.js');
const {createSocialPose}=await import('../src/social-poses.js');
// Skip image decoding only. Parse the real skin weights, meshes, animations
// and inverse bind matrices with the same loader the viewer uses.
const loader=new GLTFLoader().register(()=>({
  name:'EXT_texture_webp',loadTexture:()=>Promise.resolve(new T.Texture()),
}));
const v=(...args)=>new T.Vector3(...args);
const pos=b=>b.getWorldPosition(v());
const rot=b=>b.getWorldQuaternion(new T.Quaternion());
const near=(a,b,tolerance)=>assert.ok(Math.abs(a-b)<tolerance,a+' ≠ '+b+' ± '+tolerance);
let poses=0;
const contacts=[{time:1.02,grade:.08},{time:1.1,grade:0},{time:1.18,grade:-.08}]
  .map(entry=>({...entry,sides:[[],[]]}));
const actors=['mei','marcus','olivia','nora','eli','iris','kai','lina','theo','june','sam'];
for(const id of actors) {
  const data=readFileSync(file('guides/'+id+'.glb'));
  const {scene:body,animations}=await loader.parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.length),'');
  const root=new T.Group(), mixer=new T.AnimationMixer(body);
  root.add(body);
  const meshes=[],bones=[];
  root.traverse(o=>{
    if(o.isSkinnedMesh) meshes.push(o);
    if(o.isBone) bones.push(o);
  });
  assert.equal(bones.length,80);
  const source=meshes.map(o=>o.geometry);
  // Several costume pieces share a source buffer and draw different
  // triangles. Vertices outside the index buffer never reach the viewer.
  const vertices=new Map(meshes.map(o=>[o,o.geometry.index
    ? [...new Set(o.geometry.index.array)]
    : Array.from({length:o.geometry.attributes.position.count},(_,i)=>i)]));
  const joint=name=>body.getObjectByName('mixamorig'+name) || body.getObjectByName(name);
  const at=name=>pos(joint(name));
  const snapshot=()=>bones.map(b=>[...b.quaternion.toArray(),...b.position.toArray()]);
  const action=name=>mixer.clipAction(animations.find(a=>a.name===name));
  const idle=action('Idle').play();
  mixer.update(0);
  body.updateMatrixWorld(true);
  body.position.y-=new T.Box3().setFromObject(body,true).min.y;
  const layer=createSocialPose(root), cup=new T.Object3D();
  function pose(state) {
    layer.reset();
    mixer.setTime(state.time??0);
    layer.apply(state);
    root.updateMatrixWorld(true);
    for(const b of bones) near(b.quaternion.length(),1,.0001);
    poses++;
  }
  function surface(filter,selection=meshes) {
    const p=v();
    let least=Infinity;
    for(const mesh of selection) {
      for(const i of vertices.get(mesh)) {
        mesh.getVertexPosition(i,p).applyMatrix4(mesh.matrixWorld);
        least=Math.min(least,filter(p,mesh,i));
      }
    }
    return least;
  }
  const shoes=meshes.filter(o=>['Shoes','Soles','Outfit_original'].includes(o.name));
  const hands=meshes.filter(o=>o.name.startsWith('Skin_'));
  assert.ok(shoes.length && hands.length);
  const sole=()=>surface(p=>p.y,shoes);
  const seat=()=>surface(p=>Math.abs(p.x)<.25 && Math.abs(p.z)<.23?p.y:Infinity);
  const back=()=>surface(p=>p.y>.47 && p.y<1.13?p.z:Infinity);
  for(const seatHeight of [.47,.448]) {
    let last;
    for(let i=0;i<=20;i++) {
      const weight=i/20;
      pose({pose:'sit',seatHeight,weight,look:1,time:weight*1.8,talking:true,cup});
      const hips=at('Hips');
      assert.ok(cup.visible && cup.parent===joint('RightHand'));
      near(v(0,1,0).applyQuaternion(rot(cup)).y,1,.0001);
      if(last) assert.ok(last.distanceTo(hips)<.07,'continuous sit');
      if(!i) near(hips.z,.40,.01);
      if(i>=6) {
        near(at('RightFoot').z,.359,.001);
        near(at('LeftFoot').z,.395,.001);
      }
      near(sole(),0,.013);
      assert.ok(seat()>seatHeight-.012 && back()>-.25,id+' clears seat and back');
      last=hips;
    }
    near(seat(),seatHeight,.01);
    for(const side of ['Left','Right']) {
      const knee=at(side+'Leg'), hip=at(side+'UpLeg'), ankle=at(side+'Foot');
      const bend=hip.sub(knee).angleTo(ankle.sub(knee))*180/Math.PI;
      assert.ok(bend>62 && bend<117,id+' knee '+bend);
    }
    const facing=rot(joint('Head')), chest=rot(joint('Spine2'));
    pose({pose:'sit',seatHeight,look:-1,talking:true});
    assert.ok(facing.angleTo(rot(joint('Head')))>1.4);
    assert.ok(chest.angleTo(rot(joint('Spine2')))>.4);
    assert.equal(cup.parent,null);
    assert.equal(cup.visible,false);
  }
  for(const mode of ['sit','stand','drink']) {
    let last;
    for(let i=0;i<=20;i++) {
      pose({pose:mode,cup,sip:i/20,time:i/15});
      if(last) assert.ok(last.distanceTo(pos(cup))<.045,'smooth sip');
      last=pos(cup);
    }
    const lip=cup.worldToLocal(at('Bip01_MBottomLip'));
    near(lip.y,.0625,.009);
    near(Math.hypot(lip.x,lip.z),.0425,.009);
    // At least one finger surface touches the tapered cup wall.
    const contact=surface((p,m,i)=>{
      if(!m.skeleton.bones[m.geometry.attributes.skinIndex.getX(i)].name.startsWith('mixamorigRightHand')) return Infinity;
      cup.worldToLocal(p);
      return Math.hypot(p.x,p.z);
    },hands);
    assert.ok(contact>.032 && contact<.045);
  }
  for(let i=0;i<=10;i++) {
    pose({pose:'serve',cup,sip:i/10,time:i/7});
    near(v(0,1,0).applyQuaternion(rot(cup)).y,1,.0001);
    assert.ok(surface(p=>p.z>.47 && p.z<.95?p.y:Infinity)>1.03,'hands above counter');
  }
  assert.ok(pos(cup).distanceTo(v(0,1.10,.73))<.002);
  const wrist=at('RightHand');
  pose({pose:'serve',sip:1,time:10/7});
  assert.ok(wrist.distanceTo(at('RightHand'))<.0001,'empty pickup');
  pose({pose:'clap',beat:0});
  const palm=surface((p,m,i)=>{
    const b=m.skeleton.bones[m.geometry.attributes.skinIndex.getX(i)];
    return b.name.startsWith('mixamorigRightHand')?-p.x:Infinity;
  },hands);
  assert.ok(palm>-.003 && palm<.006,id+' palms '+palm);
  pose({pose:'clap',beat:.5});
  assert.ok(at('LeftHand').distanceTo(at('RightHand'))>.35);
  for(const mode of ['dance','clap','cheer','jog']) {
    let previous,highest=0,lowest=Infinity;
    for(let i=0;i<=180;i++) {
      const time=i/60;
      pose({pose:mode,time,beat:time*2,distance:time*2.8});
      const hand=at('RightHand');
      highest=Math.max(highest,hand.y);
      lowest=Math.min(lowest,hand.y);
      if(previous) assert.ok(hand.distanceTo(previous)<.085,mode+' wrist jump');
      if(i%8===0) {
        const ground=sole();
        assert.ok(ground>-.008 && ground<(mode==='jog' ? .07 : .01),mode+' floor '+ground);
      }
      previous=hand;
    }
    assert.ok(highest-lowest>.035,mode+' movement');
  }
  pose({pose:'jog',distance:.05});
  const contact=at('RightFoot');
  pose({pose:'jog',distance:.35});
  near(contact.z-at('RightFoot').z,.30,.002);
  // Complete gestures at 60 Hz, including the blends back to the original
  // captured tracks. Compare local joint rotations to catch a wrist roll flip.
  const gestures=['highfive','heart','bow'];
  for(const mode of gestures) {
    let wrist, rotations;
    for(let i=0;i<=138;i++) {
      const elapsed=i/60;
      pose({pose:mode,elapsed,time:elapsed});
      if(rotations) for(const [j,b] of bones.entries()) {
        assert.ok(b.quaternion.angleTo(rotations[j])<.18,id+' '+mode+' jumps at '+b.name);
      }
      rotations=bones.map(b=>b.quaternion.clone());
      const p=at('RightHand');
      if(wrist) assert.ok(wrist.distanceTo(p)<.051,id+' '+mode+' wrist jump');
      wrist=p;
      if(i%6===0) near(sole(),0,.004);
      if(!i || i===138) {
        const endpoint=snapshot();
        layer.reset();
        assert.deepEqual(snapshot(),endpoint,id+' '+mode+' endpoint');
      }
    }
  }

  pose({pose:'stand'});
  const head=at('Head');
  pose({pose:'bow'});
  assert.ok(head.y-at('Head').y>.07 && at('Head').z-head.z>.15,id+' bows forward');
  assert.ok(at('RightHand').y<1.03 && at('LeftHand').y<1.03);
  pose({pose:'heart'});
  function closestSkin(bone,target) {
    let best=Infinity, point;
    surface((p,m,i)=>{
      const b=m.skeleton.bones[m.geometry.attributes.skinIndex.getX(i)];
      if(b===joint(bone)) {
        const d=target ? p.distanceTo(target) : Math.abs(p.x);
        if(d<best) {best=d;point=p.clone();}
      }
      return Infinity;
    },hands);
    assert.ok(point,id+' missing skin surface for '+bone);
    return point;
  }
  const tips=['Index','Thumb'].map(digit=>{
    const right=closestSkin('RightHand'+digit+'3');
    const left=closestSkin('LeftHand'+digit+'3');
    assert.ok(right.distanceTo(left)<.004,id+' joined '+digit+' tips');
    assert.ok(right.z>.28 && right.y>1.17,id+' heart in front of chest');
    return right;
  });
  assert.ok(tips[0].y-tips[1].y>.10,id+' space inside the heart');
  assert.ok(at('LeftHandIndex1').x-at('RightHandIndex1').x>.10,id+' heart width');
  pose({pose:'wave',time:.9});
  assert.ok(at('RightHand').y>at('RightArm').y+.18,id+' existing greeting stays raised');

  // Face two roots across a one-metre span. Run both roles with each rig
  // at unequal ground levels. Compare all pairings after the loop.
  for(const [i,{time,grade}] of contacts.entries()) for(const side of [0,1]) {
    const angle=.53+side*Math.PI;
    root.rotation.y=angle;
    root.position.set(19-.5*Math.sin(angle),37+(side ? -grade : grade),-11-.5*Math.cos(angle));
    const contactHeight=38.54-root.position.y;
    pose({pose:'highfive',time,elapsed:time,contactHeight,separation:1});
    const expected=v(19,38.54,-11);
    const palm=closestSkin('RightHand',expected);
    assert.ok(palm.distanceTo(expected)<.002,id+' right palm contact at '+time);
    assert.ok(at('RightHandMiddle3').y>expected.y+.08,id+' fingers point up');
    contacts[i].sides[side].push({id,palm,normal:v(0,1,0).applyQuaternion(rot(joint('RightHand')))});
  }
  // Floor corrections, yaw and terrain placement belong to the scene. A
  // rotated, translated parent must not affect arm geometry or grip.
  root.rotation.y=1.51;
  root.position.set(65,135,-432);
  pose({pose:'serve',cup,sip:1});
  assert.ok(root.worldToLocal(pos(cup)).distanceTo(v(0,1.1,.73))<.002);
  layer.reset();
  idle.stop();
  action('Walk').play();
  mixer.setTime(.37);
  const baseline=snapshot();
  for(let i=0;i<8;i++) {
    layer.apply({pose:'sit',cup,sip:.6,weight:.8});
    layer.reset();
    assert.deepEqual(snapshot(),baseline,'no accumulation over static tracks');
  }
  for(const mode of gestures) {
    layer.apply({pose:'drink',cup});
    layer.apply({pose:mode,cup,elapsed:1.1});
    assert.equal(cup.parent,null,'free both hands for '+mode);
    layer.reset();
    assert.deepEqual(snapshot(),baseline,id+' restores walk after '+mode);
  }
  layer.apply({pose:'drink',cup});
  layer.dispose();
  assert.equal(cup.parent,null);
  assert.deepEqual(snapshot(),baseline);
  for(const [i,m] of meshes.entries()) assert.equal(m.geometry,source[i]);
}
for(const {sides:[a,b]} of contacts) for(const left of a) for(const right of b) {
  const label=left.id+' × '+right.id;
  assert.ok(left.palm.distanceTo(right.palm)<.003,label+' high-five skin contact');
  assert.ok(left.normal.dot(right.normal)<-.85,label+' opposing palms');
}
console.log('PASS · '+poses+' social poses · '+actors.length+' skinned rigs · seat, feet, cup, counter, 121 high-five pairs, heart, bow, timing and reset');
