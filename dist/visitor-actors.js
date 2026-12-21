// Visitors share immutable mesh data, never an actor with the guide or another player.
import * as THREE from 'three';

import {avatarIds} from './campus-people.js?v=775537e84d';
import {socialRig} from './social-rig.js?v=775537e84d';
import {createWearables} from './wearables.js?v=775537e84d';
const rigs = new Set(avatarIds);
const templates = new Map();
const fallback = '#187ea0';

// A dyed jacket keeps the source fabric folds. These two rigs use the same
// material for their hands and clothes, so only replace the outfit's material.
function dyeJacket(shader) {
  shader.vertexShader = 'varying float jacket;\n' + shader.vertexShader.replace('#include <begin_vertex>',
    '#include <begin_vertex>\njacket = smoothstep(.93,1.06,position.y);');
  shader.fragmentShader = 'varying float jacket;\n' + shader.fragmentShader.replace('#include <map_fragment>', `
    #include <map_fragment>
    #ifdef USE_MAP
      vec3 cloth = sampledDiffuseColor.rgb;
      float shade = clamp(3.35 * sqrt(dot(cloth, vec3(.30,.59,.11))), .05, 1.15);
      float collar = smoothstep(.035,.13,cloth.r - cloth.b);
      diffuseColor.rgb = mix(cloth, diffuse * shade, jacket * (1. - collar));
    #endif
  `);
}

// A single transparent stitch pattern for all six-panel caps. The crest is
// woven into the crown UVs, so it stays flush with the fabric at any angle.
let stitching;
function capPattern() {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 256;
  const pen = canvas.getContext('2d');
  pen.strokeStyle = 'rgba(10,27,48,.26)';
  pen.lineWidth = 3;
  for (let i=0;i<=6;i++) {
    const x = canvas.width*i/6;
    pen.fillStyle = 'rgba(4,21,39,.17)';
    pen.fillRect(x-2,0,4,256);
    pen.fillStyle = 'rgba(255,255,255,.35)';
    for (let y=0;y<239;y+=9) {
      pen.fillRect(x-6,y,1.8,5);
      pen.fillRect(x+4,y,1.8,5);
    }
    if (i<6) {
      pen.beginPath();
      pen.ellipse(x+canvas.width/12,116,5,4,0,0,Math.PI*2);
      pen.fillStyle = '#273a4f';
      pen.fill();
      pen.stroke();
    }
  }
  pen.fillStyle = 'rgba(10,27,48,.28)';
  pen.fillRect(0,241,1024,15);
  pen.fillStyle = 'rgba(255,255,255,.48)';
  for (let x=0;x<1024;x+=8) pen.fillRect(x,244,5,2);
  pen.translate(512,167);
  pen.lineJoin = 'round';
  pen.strokeStyle = '#132e49';
  pen.lineWidth = 8;
  for (const [fill,shape] of [
    ['#499aff','M-46 6 0 30 46 6V25L0 49 -46 25Z'],
    ['#65f1df','M-46 -16 0 8 46 -16V3L0 27 -46 3Z'],
    ['#f6ffff','M-46 -25 0 -51 46 -25 0 0Z'],
    ['#154769','M-20 -25 0 -36 20 -25 0 -14Z'],
  ]) {
    const path = new Path2D(shape);
    pen.stroke(path);
    pen.fillStyle = fill;
    pen.fill(path);
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

function embroider(shader) {
  shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', `
    vec4 stitch = texture2D(map,vMapUv);
    diffuseColor.rgb = mix(diffuseColor.rgb,stitch.rgb,stitch.a);
  `);
}

// Fit the crown in the bind pose. Its back edge sits lower than the forehead,
// and the visor bends down towards the temples while overlapping the crown.
function addCap(body,id) {
  const male = id === 'marcus';
  const crown = new THREE.SphereGeometry(1,48,14,-Math.PI/2,2*Math.PI,0,Math.PI/2);
  const p = crown.attributes.position;
  for (let i=0;i<p.count;i++) {
    const a = Math.atan2(p.getX(i),p.getZ(i)), y = p.getY(i);
    const seam = .008 * (.5+.5*Math.cos(6*a))**4;
    const radius = (1-y**2.4)**(1/2.4) * (1-seam);
    const height = y-.13*(1-Math.cos(a))*(1-y)**.72;
    p.setXYZ(i,radius*Math.sin(a),height,radius*Math.cos(a));
  }
  crown.computeVertexNormals();
  const cap = new THREE.Mesh(crown,
    new THREE.MeshStandardMaterial({roughness:.9,map:stitching ||= capPattern()}));
  cap.name = 'VisitorCap';
  cap.position.set(0,male ? 1.727 : 1.652,male ? .025 : -.055);
  cap.scale.set(...(male ? [.094,.091,.115] : [.105,.100,.124]));
  const brim = new THREE.BoxGeometry(2,.052,1,32,1,5);
  const v = brim.attributes.position;
  for (let i=0;i<v.count;i++) {
    const u = v.getX(i), x = u*.92, edge = Math.sqrt(1-x*x);
    const reach = -.08+(v.getZ(i)+.5)*(.13+.55*Math.sqrt(1-u*u));
    const height = .03-.13*(1-edge)-.11*Math.max(0,reach)*(1+4*u*u);
    v.setXYZ(i,x,height+v.getY(i),edge+reach);
  }
  brim.computeVertexNormals();
  const trim = new THREE.MeshStandardMaterial({color:'#182d46',roughness:.91});
  const button = new THREE.Mesh(new THREE.SphereGeometry(1,12,6),trim);
  button.position.y = 1;
  button.scale.set(.095,.052,.08);
  cap.add(new THREE.Mesh(brim,trim),button);
  body.getObjectByName('mixamorigHead').attach(cap);
}

async function loadTemplate(id) {
  const { GLTFLoader } = await import('./vendor/GLTFLoader.js?v=775537e84d');
  const { scene:body, animations } = await new GLTFLoader().loadAsync('guides/' + id + '.glb' + '?v=775537e84d');
  body.traverse(o => {
    if (!o.isMesh) return;
    o.frustumCulled = false;
    o.material.metalness = 0;
    if (o.name === 'Hair') {
      o.material.transparent = true;
      o.material.alphaTest = .045;
      o.material.roughness = .85;
    } else if (o.name === 'Trousers') o.material.color.set('#243550');
    else if (o.name === 'Body') o.material.normalScale.setScalar(.56);
  });
  if (!body.getObjectByName('CampusTop')) addCap(body,id);
  // Separate arm actions allow a visitor to wave without interrupting the gait.
  const clips = {};
  for (const clip of animations) {
    if (!['Idle','Walk','Wave'].includes(clip.name)) continue;
    const arm = t => /^mixamorigRight(Shoulder|Arm|ForeArm|Hand)/.test(t.name);
    const part = (name,tracks) => new THREE.AnimationClip(name, clip.duration, tracks);
    clips[clip.name+'Arm'] = part(clip.name+'Arm',clip.tracks.filter(arm));
    if (clip.name !== 'Wave') clips[clip.name] = part(clip.name,clip.tracks.filter(t=>!arm(t)));
  }
  return {body,clips,avatar:id};
}

function template(id) {
  if (!templates.has(id)) templates.set(id,loadTemplate(id).catch(e=>{
    templates.delete(id);
    throw e;
  }));
  return templates.get(id);
}

function instantiate(source, id, shadow, redraw) {
  const body = source.body.clone(true), root = new THREE.Group();
  root.name = 'visitor-' + id;
  root.add(body);
  if (shadow) root.add(shadow);
  const bones = new Map(), meshes = [];
  body.traverse(node => {
    if (node.isBone) bones.set(node.name,node);
    if (node.isSkinnedMesh) meshes.push(node);
  });
  // All submeshes in each of these GLBs share a single 80-joint skin.
  const src = meshes[0].skeleton;
  const skeleton = new THREE.Skeleton(src.bones.map(b=>bones.get(b.name)),src.boneInverses);
  for (const mesh of meshes) mesh.bind(skeleton,mesh.bindMatrix);
  const top = body.getObjectByName('CampusTop') || body.getObjectByName('Top_tee') || body.getObjectByName('Outfit_original');
  const cap = body.getObjectByName('VisitorCap') || body.getObjectByName('CampusAccent');
  top.material = top.material.clone();
  if (top.name === 'Outfit_original') top.material.onBeforeCompile = dyeJacket;
  if(cap) {
    cap.material = cap.material.clone();
    if(cap.name==='VisitorCap') cap.material.onBeforeCompile = embroider;
  }
  const face = body.getObjectByName('Body');
  const mixer = new THREE.AnimationMixer(body);
  const {Idle,Walk,IdleArm,WalkArm,WaveArm} = Object.fromEntries(
    Object.entries(source.clips).map(([key,clip])=>[key,mixer.clipAction(clip).play()]));
  Walk.weight = WalkArm.weight = WaveArm.weight = 0;
  mixer.update(0);
  if (source.floor === undefined) {
    body.updateMatrixWorld(true);
    source.floor = new THREE.Box3().setFromObject(body,true).min.y;
  }
  body.position.y -= source.floor;
  // Offset breathing and blinks so visitors using the same rig don't move in unison.
  let time = shadow ? Math.random()*Idle.getClip().duration : 0;
  let previousColor, wasWaving = false, waveTime = 0, wave = 0, walk;
  const gestures=socialRig(root);
  const gear=createWearables(root,source.avatar,redraw);
  let worn;
  function render(p,dt) {
    gestures.reset();
    if (worn!==p.wear) {
      worn=p.wear;
      gear.update(worn).catch(()=>{});
    }
    if (p.color !== previousColor || previousColor === undefined) {
      previousColor = p.color;
      top.material.color.set(/^#[\da-f]{6}$/i.test(p.color) ? p.color : fallback);
      if(cap) cap.material.color.copy(top.material.color);
    }
    time += dt;
    const target = p.walking && p.social?.pose!=='jog' ? 1 : 0;
    const blend = (v,to) => v + THREE.MathUtils.clamp(to-v,-dt*7,dt*7);
    walk = walk === undefined || !dt ? target : blend(walk,target);
    const phase = THREE.MathUtils.euclideanModulo(p.distance || 0,body.userData.walkStride) / body.userData.walkStride;
    Walk.time = WalkArm.time = phase * Walk.getClip().duration;
    Idle.time = IdleArm.time = time % Idle.getClip().duration;
    if (p.waving && !wasWaving) waveTime = 0;
    wasWaving = p.waving;
    waveTime += dt;
    WaveArm.time = Math.min(waveTime,WaveArm.getClip().duration);
    wave = blend(wave,p.waving ? 1 : 0);
    Walk.weight = walk;
    Idle.weight = 1-walk;
    WaveArm.weight = wave;
    WalkArm.weight = walk*(1-wave);
    IdleArm.weight = (1-walk)*(1-wave);
    mixer.update(0);
    const blink = Math.max(0,1-Math.abs(time%3.82-1.8)*10);
    const {morphTargetDictionary:keys,morphTargetInfluences:weights} = face;
    for (const side of ['Left','Right']) {
      weights[keys['eyeBlink'+side]] = blink;
      weights[keys['mouthSmile'+side]] = .38 + .45*wave;
    }
    if(keys.jawOpen!==undefined) weights[keys.jawOpen]=p.social?.talking ? .16+.13*Math.sin(time*16) : 0;
    gestures.apply(p.social);
    if(shadow) shadow.position.z=p.social?.pose==='sit' ? .32 : 0;
  }
  function dispose() {
    gear.dispose();
    gestures.dispose();
    root.removeFromParent();
    mixer.stopAllAction();
    mixer.uncacheRoot(body);
    skeleton.dispose();
    top.material.dispose();
    cap?.material.dispose();
  }
  return {root,render,dispose};
}

// Share the visitor templates but keep the join preview's poses and colours
// independent. A failed model load or missing extra WebGL context is optional.
export function createVisitorPreview(canvas) {
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(26,1,.05,12);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const choice = {color:fallback};
  const facing = new THREE.Quaternion(), captured = new THREE.Quaternion();
  const orientation = new THREE.Quaternion(), parent = new THREE.Quaternion();
  let renderer, actor, head, eyes, selection, request = 0, raf = 0, last = 0;
  scene.add(new THREE.HemisphereLight(0xfff8ef,0xb9cee9,1.6));
  function lamp(color,power,x,y,z) {
    const light = new THREE.DirectionalLight(color,power);
    light.position.set(x,y,z);
    scene.add(light);
  }
  lamp(0xffead6,2.2,-3,4,5);
  lamp(0xd5eaff,.85,4,1,2);
  lamp(0xffe5cc,3,1,3,-3);

  function paint(now) {
    if (!actor || document.hidden) return;
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    try {
      const ratio = Math.min(devicePixelRatio || 1,2,1024/Math.max(w,h));
      const width = Math.max(1,Math.round(w*ratio)), height = Math.max(1,Math.round(h*ratio));
      if (canvas.width !== width || canvas.height !== height) renderer.setSize(width,height,false);
      camera.aspect = w/h;
      const hat=choice.wear==='grad' || choice.wear==='maple';
      const span = Math.max(hat?1.02:.85,.52/camera.aspect);
      camera.position.set(0,eyes+.015,span/(2*Math.tan(camera.fov*Math.PI/360))+.08);
      camera.lookAt(0,eyes-span*(hat ? .105:.188),.04);
      camera.updateProjectionMatrix();
      const dt = !last || reduced.matches ? 0 : THREE.MathUtils.clamp((now-last)/1000,0,.1);
      last = now;
      // Retain subtle idle movement without turning away from the camera.
      head.quaternion.copy(captured);
      actor.render(choice,dt);
      captured.copy(head.quaternion);
      head.getWorldQuaternion(orientation).slerp(facing,.78);
      head.quaternion.copy(head.parent.getWorldQuaternion(parent).invert()).multiply(orientation);
      renderer.render(scene,camera);
    } catch { hide(); }
  }
  function tick(now) {
    if (!actor || reduced.matches || document.hidden) return;
    if (now-last >= 1000/25) paint(now);
    if (actor) raf = requestAnimationFrame(tick);
  }
  function restart() {
    cancelAnimationFrame(raf);
    last = 0;
    paint(performance.now());
    if (actor && !reduced.matches && !document.hidden) raf = requestAnimationFrame(tick);
  }
  const resize = new ResizeObserver(restart);
  function hide() {
    request++;
    selection = null;
    cancelAnimationFrame(raf);
    resize.disconnect();
    reduced.removeEventListener('change',restart);
    document.removeEventListener('visibilitychange',restart);
    actor?.dispose();
    actor = head = null;
    if (renderer) {
      // Retain a single reusable context, but release the large drawing buffer.
      renderer.renderLists.dispose();
      renderer.setSize(1,1,false);
      renderer.clear();
    }
  }
  async function show(avatar,color,wear) {
    choice.wear = wear;
    const id = rigs.has(avatar) ? avatar : 'mei';
    choice.color = color;
    if (id === selection) { paint(performance.now()); return; }
    hide();
    selection = id;
    const ticket = request;
    try {
      if (!renderer) {
        const context = canvas.getContext('webgl2',{alpha:true,antialias:true,powerPreference:'low-power'});
        if (!context) return;
        renderer = new THREE.WebGLRenderer({canvas,context,alpha:true,antialias:true});
        renderer.setClearColor(0,0);
        renderer.toneMapping = THREE.NeutralToneMapping;
        renderer.toneMappingExposure = 1.04;
      }
      const source = await template(id);
      if (ticket !== request) return;
      actor = instantiate(source,'preview',null,restart);
      actor.root.rotation.y = -.10;
      scene.add(actor.root);
      head = actor.root.getObjectByName('mixamorigHead');
      captured.copy(head.quaternion);
      source.body.getObjectByName('mixamorigHead').getWorldQuaternion(facing);
      eyes = actor.root.getObjectByName('mixamorigLeftEye').getWorldPosition(new THREE.Vector3()).y;
      reduced.addEventListener('change',restart);
      document.addEventListener('visibilitychange',restart);
      resize.observe(canvas);
      restart();
    } catch {
      if (ticket === request) hide();
    }
  }
  return {show,hide};
}

function contactShadow() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const pen = canvas.getContext('2d');
  const gradient = pen.createRadialGradient(32,32,0,32,32,32);
  gradient.addColorStop(0,'rgba(10,20,31,.55)');
  gradient.addColorStop(1,'rgba(10,20,31,0)');
  pen.fillStyle = gradient;
  pen.fillRect(0,0,64,64);
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1.04,.9), new THREE.MeshBasicMaterial({
    map:new THREE.CanvasTexture(canvas),transparent:true,depthWrite:false,toneMapped:false,
  }));
  shadow.rotation.x = -Math.PI/2;
  shadow.position.y = .018;
  shadow.renderOrder = 19;
  return shadow;
}

export function createVisitorActors({scene,terrain,redraw}) {
  const slots = new Map();
  let shadow, frame = 0;
  function request(slot) {
    slot.pending = true;
    template(slot.avatar).then(source=>{
      // A visitor may have disconnected or changed rigs during a fetch.
      if (slots.get(slot.id) !== slot) return;
      shadow ||= contactShadow();
      slot.actor = instantiate(source,slot.id,shadow.clone(),redraw);
      slot.actor.root.visible = false;
      scene.add(slot.actor.root);
      redraw();
    }).catch(()=>{
      slot.pending = false;
      slot.retry = performance.now()+30000;
    });
  }
  function update(players,dt) {
    frame++;
    let changed = false;
    for (const p of players) {
      const avatar = rigs.has(p.avatar) ? p.avatar : 'mei';
      let slot = slots.get(p.id);
      if (!slot || slot.avatar !== avatar) {
        slot?.actor?.dispose();
        slot = {id:p.id,avatar,retry:0,elapsed:0};
        slots.set(p.id,slot);
        changed = true;
      }
      slot.seen = frame;
      if (!slot.actor) {
        if (!slot.pending && performance.now()>=slot.retry) request(slot);
        continue;
      }
      const {root} = slot.actor;
      const reach=p.social?.presentation || p.sidestepped;
      const {x,y,yaw}=reach||p;
      const moved = x !== root.position.x || -y !== root.position.z || yaw !== root.rotation.y;
      if (moved || !root.visible || p.lift !== slot.lift || reach || slot.reaching) {
        root.position.set(x,reach?.h ?? terrain.worldY(x,-y)+.4+(p.lift || 0),-y);
        root.rotation.y = yaw;
        slot.reaching=!!reach;
        slot.lift = p.lift;
        changed = true;
      }
      slot.elapsed += dt;
      if (!root.visible || p.walking || p.waving || p.social || slot.elapsed >= .065) {
        slot.actor.render(p,Math.min(.1,slot.elapsed));
        slot.elapsed = 0;
        root.visible = true;
        changed = true;
      }
    }
    for (const [id,slot] of slots) if (slot.seen !== frame) {
      slot.actor?.dispose();
      slots.delete(id);
      changed = true;
    }
    return changed;
  }
  function clear() {
    for (const slot of slots.values()) slot.actor?.dispose();
    slots.clear();
    if (shadow) {
      shadow.geometry.dispose();
      shadow.material.map.dispose();
      shadow.material.dispose();
      shadow = null;
    }
    redraw();
  }
  return {update,clear};
}
