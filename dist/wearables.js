// Small rigid attachments in rest space. Sample the inverse bind matrix once,
// so a hat fits identically whether selected during a walk, a wave or a pose.
import * as THREE from 'three';
import {wearableOptions} from './wearable-options.js?v=775537e84d';

const ids=new Set(wearableOptions.map(w=>w.id));
let pending;
function library() {
  if(!pending) pending=import('./vendor/GLTFLoader.js?v=775537e84d').then(({GLTFLoader})=>
    new GLTFLoader().loadAsync('guides/campus-wearables.glb'+'?v=775537e84d')
  ).then(({scene})=>scene).catch(err=>{pending=null;throw err;});
  return pending;
}

// Eye line and depth of the ear midpoint in mm. The last three entries
// account for hair volume at the temples, crown and nape respectively.
const fits={
  mei:    [1612,-56,1.07,1.05,1.08],
  nora:   [1612,-56,1.07,1.05,1.08],
  olivia: [1612,-55,1.10,1.05,1.09],
  iris:   [1612,-55,1.10,1.05,1.09],
  marcus: [1686, 22, .96, .96, .96],
  eli:    [1686, 22,1.07,1.07,1.06],
  kai:    [1686, 22,1.00,1.02,1.04],
  lina:   [1612,-56,1.09,1.14,1.11],
  theo:   [1686, 22,1.01,1.00,1.03],
  june:   [1612,-55,1.15,1.12,1.12],
  sam:    [1686, 22, .96, .96, .96],
};

function fit(item,avatar,id) {
  const [y,z,w,h,d]=fits[avatar];
  item.position.set(0,y*.001,z*.001);
  const high=y>1650;
  if(id==='shades') {
    item.position.z+=high ? .006 : -.003;
    item.scale.set(high?1.04:1,1,1);
  } else if(id==='audio' || id==='maple') {
    // Open bands keep the bun or quiff. Move forward of the bun on Lina.
    if(avatar==='lina') item.position.z+=.014;
    if(id==='maple') item.position.z+=.019;
    const crown={mei:.92,nora:.92,olivia:.92,iris:.92,lina:.99,june:.99,
      kai:.93,theo:1.10,eli:.94}[avatar]||.85;
    item.scale.set((id==='maple' ? .865 : 1.01)*w,crown,1);
  } else {
    if(avatar==='eli') item.scale.set(.97,.96,.97);
    else if(avatar==='june' && id==='grad') item.scale.set(1.24,h,1.20);
    else item.scale.set(w,h,d);
  }
}

// Legacy costumes bake hats, pins, glasses and clothing into a single draw.
// Group the rigid head islands by triangle connectivity. Select whole pieces,
// never individual triangles through a seam. Keep the original mesh untouched.
function partitions(g,headIndex) {
  const {position,skinIndex}=g.attributes;
  const index=g.index.array;
  const parent=Int32Array.from({length:position.count},(_,i)=>i);
  function root(i) {
    while(parent[i]!==i) {parent[i]=parent[parent[i]];i=parent[i];}
    return i;
  }
  for(let i=0;i<index.length;i+=3) {
    const a=index[i];
    if(skinIndex.getX(a)!==headIndex) continue;
    parent[root(index[i+1])]=parent[root(index[i+2])]=root(a);
  }
  const boxes=new Map();
  for(let i=0;i<parent.length;i++) {
    if(skinIndex.getX(i)!==headIndex) continue;
    const key=root(i);
    if(!boxes.has(key)) boxes.set(key,new THREE.Box3());
    boxes.get(key).expandByPoint(new THREE.Vector3().fromBufferAttribute(position,i));
  }
  return {boxes,root};
}

function conflict(avatar,layer,box,option) {
  const {min,max}=box;
  const glasses=(avatar==='nora' && max.y<1.64) || (avatar==='sam' && max.y<1.708);
  if(option==='shades') return glasses && layer==='CampusDetails';
  if(layer==='CampusAccent') return true;
  const closed=option==='grad'||option==='knit';
  switch(avatar) {
    case 'nora': case 'sam': return !glasses;
    case 'iris': return true;
    case 'eli': return closed || min.y<1.69 || min.x>.10 || max.x<-.10;
    case 'kai': return closed || max.y<1.762;
    case 'theo': return closed && max.y>1.65;
    case 'lina':
      if(min.y<1.57) return false; // swept hair, earrings
      if(min.y>1.65 && max.z<-.07) return closed; // bun
      return true;
    case 'june': return min.y>1.60 && (max.y>1.754 || (closed && min.z>0));
    default: return false;
  }
}

const masks=new WeakMap();
function mask(mesh,avatar,option,headIndex,undo) {
  if(!mesh) return;
  const g=mesh.geometry, previous=mesh.visible;
  if(option==='shades' && !['nora','sam'].includes(avatar)) return;
  const mode=option==='audio'?'maple':option==='knit'?'grad':option;
  let cache=masks.get(g);
  if(!cache) {cache=new Map();masks.set(g,cache);}
  const key=avatar+'/'+mode;
  let view=cache.get(key);
  if(!view) {
    const {boxes,root}=partitions(g,headIndex);
    const hide=new Set([...boxes].filter(([,box])=>conflict(avatar,mesh.name,box,mode)).map(([i])=>i));
    if(!hide.size) return;
    const index=g.index.array.filter(i=>!hide.has(root(i)));
    const geometry=index.length?g.clone().setIndex(new THREE.BufferAttribute(index,1)):null;
    cache.set(key,view={geometry,users:0});
  }
  view.users++;
  if(view.geometry) mesh.geometry=view.geometry;
  else mesh.visible=false;
  undo.push(()=>{
    mesh.geometry=g;
    mesh.visible=previous;
    if(!--view.users) {
      cache.delete(key);
      view.geometry?.dispose();
    }
  });
}

export function createWearables(root,avatar,redraw=()=>{}) {
  const head=root.getObjectByName('mixamorigHead');
  const skin=root.getObjectByName('Body')?.skeleton;
  const headIndex=skin?.bones.indexOf(head)??-1;
  const oldCap=root.getObjectByName('VisitorCap');
  const details=root.getObjectByName('CampusDetails');
  const accent=root.getObjectByName('CampusAccent');
  const undo=[];
  const no=Promise.resolve(false), yes=Promise.resolve(true);
  let worn,choice='',ticket=0,result=yes,disposed=false;
  function clear() {
    worn?.removeFromParent();
    worn=null;
    while(undo.length) undo.pop()();
  }
  function update(value) {
    if(disposed || headIndex<0 || !Object.hasOwn(fits,avatar)) return no;
    const id=ids.has(value)?value:'';
    if(choice===id) return result;
    const token=++ticket;
    choice=id;
    if(!id) {
      clear();
      result=yes;
      redraw();
      return result;
    }
    result=library().then(assets=>{
      if(token!==ticket) return false;
      const item=assets.getObjectByName(id).clone();
      item.name='Wearable-'+id;
      item.castShadow=true;
      item.frustumCulled=false;
      fit(item,avatar,id);
      item.applyMatrix4(skin.boneInverses[headIndex]);
      clear();
      if(oldCap && id!=='shades') {
        const visible=oldCap.visible;
        oldCap.visible=false;
        undo.push(()=>{oldCap.visible=visible;});
      }
      mask(details,avatar,id,headIndex,undo);
      mask(accent,avatar,id,headIndex,undo);
      worn=item;
      head.add(item);
      redraw();
      return true;
    }).catch(()=>{
      if(token===ticket) clear();
      return false;
    });
    return result;
  }
  function dispose() {
    disposed=true;
    ++ticket;
    clear();
  }
  return {update,dispose};
}
