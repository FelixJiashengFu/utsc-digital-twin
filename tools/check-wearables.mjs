// Offline fit checks on the real avatars, their animation clips and the five
// original Blender meshes. No browser, HTTP server or room connection needed.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {registerHooks} from 'node:module';
import {avatarIds} from '../src/campus-people.js';
import {wearableOptions} from '../src/wearable-options.js';

const src=path=>new URL('../src/'+path,import.meta.url);
registerHooks({resolve(spec,ctx,next){
  return next(spec==='three'?src('vendor/three.module.min.js').href:spec,ctx);
}});
const T=await import('three');
const {GLTFLoader}=await import('../src/vendor/GLTFLoader.js');
const {createWearables}=await import('../src/wearables.js');
const {createSocialPose}=await import('../src/social-poses.js');
const loader=new GLTFLoader().register(()=>({
  name:'EXT_texture_webp',loadTexture:()=>Promise.resolve(new T.Texture()),
}));

globalThis.Request=class extends Request {
  constructor(url,opts) {super(new URL(url,'https://local.invalid/'),opts);}
};
globalThis.ProgressEvent=class {
  constructor(type,init) {Object.assign(this,{type},init);}
};
let loads=0;
globalThis.fetch=async request=>{
  const {origin,pathname}=new URL(request.url);
  assert.equal(origin,'https://local.invalid');
  assert.equal(pathname,'/guides/campus-wearables.glb');
  loads++;
  return new Response(readFileSync(src(pathname.slice(1))));
};

const names=wearableOptions.map(w=>w.id);
assert.equal(new Set(names).size,names.length);
assert.ok(names.length>=4 && !names.includes('none'));
assert.ok(wearableOptions.every(w=>w.en && w.zh));
let checks=0;
for(const avatar of avatarIds) {
  const bytes=readFileSync(src('guides/'+avatar+'.glb'));
  const {scene:body,animations}=await loader.parseAsync(
    bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'');
  const root=new T.Group();
  root.add(body);
  const face=root.getObjectByName('Body');
  const head=root.getObjectByName('mixamorigHead');
  const caps=['mei','marcus','olivia'].includes(avatar);
  if(caps) {
    const original=new T.Group();
    original.name='VisitorCap';
    head.add(original);
  }
  const layers=['CampusDetails','CampusAccent','VisitorCap'].map(s=>body.getObjectByName(s)).filter(Boolean);
  const originals=layers.map(m=>({visible:m.visible,geometry:m.geometry,
    indices:m.geometry?.index.array.slice()}));
  const snapshot=()=>{
    assert.ok(!head.children.some(o=>o.name.startsWith('Wearable-')));
    layers.forEach((m,i)=>{
      assert.equal(m.visible,originals[i].visible);
      assert.equal(m.geometry,originals[i].geometry);
      assert.deepEqual(m.geometry?.index.array,originals[i].indices);
    });
  };
  const mixer=new T.AnimationMixer(body);
  const walk=mixer.clipAction(animations.find(c=>c.name==='Walk'));
  const social=createSocialPose(root);
  const options=createWearables(root,avatar);
  const stale=options.update('grad');
  await options.update('none');
  assert.equal(await stale,false);
  snapshot();
  root.position.set(13,4,-23);
  root.rotation.y=.9;
  walk.play();
  for(const [index,option] of names.entries()) {
    mixer.setTime(.1+index*.14);
    assert.ok(await options.update(option));
    const active=head.children.filter(m=>m.name.startsWith('Wearable-'));
    assert.equal(active.length,1);
    const item=active[0];
    assert.equal(item.name,'Wearable-'+option);
    assert.ok(item.isMesh && item.visible && item.geometry.attributes.color);
    if(caps) assert.equal(body.getObjectByName('VisitorCap').visible,option==='shades');
    for(const mesh of layers) {
      if(!mesh.geometry) continue;
      const {index,attributes}=mesh.geometry;
      assert.ok(!mesh.visible || (index.count>0 && index.count%3===0));
      assert.ok(index.array.every(i=>i<attributes.position.count));
    }
    // Inverse-bind positions keep the new piece over the eyes or on the
    // crown, independent of world position, gait phase or a social gesture.
    root.updateMatrixWorld(true);
    const rest=head.matrixWorld.clone();
    const old=item.matrix.clone();
    const eye=root.getObjectByName('mixamorigLeftEye');
    const box=new T.Box3(), point=new T.Vector3();
    for(const pose of ['walk','sit','drink','dance','jog']) {
      social.reset();
      mixer.setTime(checks*.12);
      if(pose!=='walk') social.apply({pose,time:1.35,sip:1,beat:2.1});
      root.updateMatrixWorld(true);
      assert.ok(item.matrix.equals(old));
      const centre=eye.getWorldPosition(point);
      box.setFromObject(item,true);
      assert.ok(box.distanceToPoint(centre)<.16,avatar+' '+option+' '+pose);
      assert.ok(item.matrixWorld.elements.every(Number.isFinite));
      assert.ok(box.getSize(new T.Vector3()).length()<.83);
      assert.ok(face.morphTargetDictionary.jawOpen!==undefined);
      checks++;
    }
    assert.ok(!rest.equals(head.matrixWorld));
    social.reset();
    assert.ok(await options.update(option));
    assert.equal(root.getObjectByName(item.name),item);
    await options.update('');
    snapshot();
  }
  if(avatar==='nora') {
    // Visitors cloned from the same template can choose independent gear.
    // Keep a live mask until the last user of the shared geometry departs.
    const twin=root.clone(true);
    const bones=new Map();
    twin.traverse(o=>{if(o.isBone) bones.set(o.name,o);});
    const source=face.skeleton;
    const own=new T.Skeleton(source.bones.map(b=>bones.get(b.name)),source.boneInverses);
    twin.traverse(o=>{if(o.isSkinnedMesh) o.bind(own,o.bindMatrix);});
    const other=createWearables(twin,avatar);
    await Promise.all([options.update('grad'),other.update('knit')]);
    const masked=root.getObjectByName('CampusDetails').geometry;
    assert.equal(masked,twin.getObjectByName('CampusDetails').geometry);
    let count=0;
    masked.addEventListener('dispose',()=>count++);
    await options.update('');
    assert.equal(count,0);
    assert.ok(twin.getObjectByName('Wearable-knit'));
    other.dispose();
    assert.equal(count,1);
    own.dispose();
    snapshot();
  }
  await options.update('shades');
  const cancelled=options.update('audio');
  options.dispose();
  assert.equal(await cancelled,false);
  snapshot();
  assert.equal(await options.update('knit'),false);
  social.dispose();
  mixer.stopAllAction();
  mixer.uncacheRoot(body);
}
assert.equal(loads,1);
console.log('PASS',avatarIds.length,'actors,',names.length,'accessories,',checks,
  'animated fits, stale loads, restoration and one shared library');
