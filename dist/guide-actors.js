// One rig per person. The map and the conversation stage take turns displaying it.
import * as THREE from 'three';
import {socialRig} from './social-rig.js?v=775537e84d';

export const guideAsset = (id, type) => 'guides/' + id + '.' + type + '?v=775537e84d';
const actors = new Map();
const up = new THREE.Vector3(0, 1, 0);
const motion = matchMedia('(prefers-reduced-motion: reduce)');

// Print the twin's stacked-map mark on the welcome guide's T-shirt. UVs are
// assigned in the bind pose so the print deforms with the fabric during a wave.
function campusTee(tee) {
  tee.material.color.set('#18506b');
  const sign = document.createElement('canvas');
  sign.width = 512;
  sign.height = 256;
  const ctx = sign.getContext('2d');
  ctx.fillStyle = '#73ddda';
  ctx.fill(new Path2D('M40 118 94 148 148 118 148 138 94 168 40 138Z'));
  ctx.fillStyle = '#fff';
  ctx.fill(new Path2D('M40 100 94 70 148 100 94 130Z M66 100 94 116 122 100 94 84Z'), 'evenodd');
  ctx.font = 'bold 102px Arial, sans-serif';
  ctx.fillText('UTSC', 173, 156);
  const logo = new THREE.CanvasTexture(sign);
  logo.colorSpace = THREE.SRGBColorSpace;
  const geometry = tee.geometry.clone();
  const { position, uv } = geometry.attributes;
  for (let i = 0; i < position.count; i++) {
    const u = position.getZ(i) > 0 ? position.getX(i) / .205 + .5 : 0;
    uv.setXY(i, u, (position.getY(i) - 1.269) / .1025 + .5);
  }
  const ink = new THREE.SkinnedMesh(geometry, new THREE.MeshStandardMaterial({
    map: logo, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
  }));
  ink.bind(tee.skeleton, tee.bindMatrix);
  ink.frustumCulled = false;
  tee.parent.add(ink);
}

async function loadActor(id) {
  const { GLTFLoader } = await import('./vendor/GLTFLoader.js?v=775537e84d');
  const { scene: body, animations } = await new GLTFLoader().loadAsync(guideAsset(id, 'glb'));
  body.name = 'guide-' + id;
  const face = body.getObjectByName('Body');
  const head = body.getObjectByName('mixamorigHead');
  const eyes = ['Left', 'Right'].map(side => body.getObjectByName('mixamorig' + side + 'Eye'));
  body.updateMatrixWorld(true);
  const gazeBones = [head,...eyes].map(bone => ({bone, rotation:bone.quaternion.clone()}));
  const basis = head.getWorldQuaternion(new THREE.Quaternion()).invert();
  const forward = new THREE.Vector3(0, 0, 1).applyQuaternion(basis);
  const mixer = new THREE.AnimationMixer(body);
  const clips = Object.fromEntries(animations.map(a => [a.name, mixer.clipAction(a)]));
  // Each rig's in-place cycle is fitted to its own shoe contact points. Advance
  // the legs by path length, independent of render cadence and playback speed.
  const stride = body.userData.walkStride;
  clips.Walk.setEffectiveTimeScale(0);
  let action = clips.Idle.play(), elapsed = 0;
  mixer.update(0);
  body.updateMatrixWorld(true);
  body.traverse(o => {
    if (!o.isMesh) return;
    o.frustumCulled = false;
    o.castShadow = true;
    const m = o.material;
    m.metalness = 0;
    if (o === face) {
      m.normalScale.setScalar(.56);
      m.roughness = .91;
    } else if (o.name === 'Hair') {
      m.transparent = true;
      m.roughness = .85;
      m.alphaTest = .045;
      m.forceSinglePass = false;
    } else if (o.name === 'Trousers') m.color.set('#243550');
  });
  const tee = body.getObjectByName('Top_tee');
  if (tee && id==='mei') campusTee(tee);
  const bounds = new THREE.Box3().setFromObject(body, true);
  const eyeLevel = eyes[0].getWorldPosition(new THREE.Vector3()).y - bounds.min.y;
  const root = new THREE.Group();
  body.position.y -= bounds.min.y;
  root.add(body);
  root.name = 'guide-' + id;
  const point = new THREE.Vector3(), orientation = new THREE.Quaternion();
  const turn = new THREE.Quaternion(), parent = new THREE.Quaternion();
  const dir = new THREE.Vector3(), look = new THREE.Vector3();
  const morph = (name, value) => { face.morphTargetInfluences[face.morphTargetDictionary[name]] = value; };
  function pose(name, instant = false, forceMotion = false) {
    const next = clips[motion.matches && !forceMotion ? 'Idle' : name];
    if (next === action && !instant) return;
    if (motion.matches) instant = true;
    for (const clip of Object.values(clips)) if (clip !== action || instant) clip.stop();
    next.reset().setLoop(next === clips.Wave ? THREE.LoopOnce : THREE.LoopRepeat, Infinity);
    next.clampWhenFinished = true;
    next.setEffectiveWeight(1).play();
    if (!instant && next !== action) {
      const walking = action === clips.Walk || next === clips.Walk;
      action.crossFadeTo(next, walking ? .16 : .42, false);
    }
    action = next;
    if (instant) {
      mixer.update(0);
      for (const {bone, rotation} of gazeBones) rotation.copy(bone.quaternion);
    }
  }
  function animate(dt, camera = null, speaking = false) {
    const step = motion.matches ? 0 : Math.min(.1, dt);
    elapsed += step;
    if (action === clips.Wave && action.time > action.getClip().duration - .45) pose('Idle');
    // Restore the unmodified bones first. Static keyframes may not be rewritten
    // by AnimationMixer, so otherwise small gaze offsets accumulate over time.
    for (const {bone, rotation} of gazeBones) bone.quaternion.copy(rotation);
    mixer.update(step);
    for (const {bone, rotation} of gazeBones) rotation.copy(bone.quaternion);
    // Align the resting head with the viewer while retaining some capture motion.
    if (camera) {
      head.getWorldPosition(point);
      head.getWorldQuaternion(orientation);
      dir.copy(forward).applyQuaternion(orientation);
      look.copy(camera.position).sub(point).normalize();
      if (dir.dot(look) > .25) {
        turn.setFromUnitVectors(dir, look);
        orientation.premultiply(parent.identity().slerp(turn, action === clips.Think ? .32 : .82));
        head.quaternion.copy(head.parent.getWorldQuaternion(parent).invert()).multiply(orientation);
      }
      // A small, slow shift of gaze is independent of the mouth motion.
      const dart = Math.sin(elapsed * 1.6) * .017;
      for (const eye of eyes) eye.rotateOnWorldAxis(up, dart);
    }
    const blink = motion.matches ? 0 : Math.max(0, 1 - Math.abs((elapsed + .9) % 3.83 - 2.2) * 10);
    const talk = speaking && !motion.matches;
    const vowel = talk ? (.52 + .29 * Math.sin(elapsed * 21) + .19 * Math.sin(elapsed * 32)) : 0;
    for (const side of ['Left', 'Right']) {
      morph('eyeBlink' + side, blink);
      morph('mouthSmile' + side, talk ? .31 : action === clips.Think ? .18 : 1);
      morph('cheekSquint' + side, .28);
      morph('eyeSquint' + side, .1);
      morph('mouthUpperUp' + side, vowel * .09);
    }
    morph('browInnerUp', action === clips.Think ? .28 : .07);
    morph('jawOpen', vowel * .42);
    morph('mouthFunnel', vowel * (.13 + .11 * Math.sin(elapsed * 13)));
    morph('mouthPucker', vowel * .1);
  }
  function walk(metres, dt, forceMotion = false) {
    pose('Walk', false, forceMotion);
    if (action === clips.Walk) {
      action.time = THREE.MathUtils.euclideanModulo(metres, stride) / stride * action.getClip().duration;
    }
    animate(dt);
  }
  return { root, pose, animate, walk, eyeLevel, gestures:socialRig(root), waveDuration:clips.Wave.getClip().duration };
}

export function actorFor(id) {
  if (!actors.has(id)) actors.set(id, loadActor(id).catch(error => {
    actors.delete(id);
    throw error;
  }));
  return actors.get(id);
}

// A separate, transparent portrait surface keeps the campus camera and route intact.
// It only runs while the dialog is visible. No video or third-party viewer is needed.
export function portraitStage(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias:true, alpha:true, powerPreference:'low-power' });
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(27, 1, .05, 12);
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.04;
  scene.add(new THREE.HemisphereLight(0xfffaf5, 0xc4d4e6, 1.47));
  function light(color, power, x, y, z) {
    const lamp = new THREE.DirectionalLight(color, power);
    lamp.position.set(x, y, z);
    scene.add(lamp);
  }
  light(0xffecd9, 2.24, -3, 4, 5);
  light(0xd7ebff, .82, 4, 1, 2);
  light(0xffe0b8, 3.3, 2, 3, -3);
  let actor = null, last = 0, raf = 0, speaking = false, crop = .86, greeting = 0;
  function render(now) {
    if (!actor || !canvas.clientWidth || !canvas.clientHeight) return;
    const w = canvas.clientWidth, h = canvas.clientHeight;
    const ratio = Math.min(devicePixelRatio || 1, 2, 1600 / Math.max(w, h));
    if (canvas.width !== Math.floor(w * ratio) || canvas.height !== Math.floor(h * ratio)) {
      renderer.setPixelRatio(ratio);
      renderer.setSize(w, h, false);
    }
    camera.aspect = w / h;
    const dt = last ? Math.min(.1, (now - last) / 1000) : 0;
    // Leave space for an outstretched hand. Ease in once the greeting finishes.
    greeting = motion.matches ? 0 : Math.max(0, greeting - dt);
    const wide = THREE.MathUtils.smoothstep(greeting,0,1.35);
    const span = Math.max(crop, .48 / camera.aspect) + wide * Math.max(.48, 1.32 / camera.aspect - crop);
    const targetY = actor.eyeLevel - span * (.22 - wide * .09);
    const distance = span / (2 * Math.tan(camera.fov * Math.PI / 360));
    camera.position.set(-.14 * wide, actor.eyeLevel + .025, distance + .08);
    camera.lookAt(-.14 * wide, targetY, .04);
    camera.updateProjectionMatrix();
    actor.animate(dt, camera, speaking);
    last = now;
    renderer.render(scene, camera);
  }
  function frame(now) {
    if (!actor || motion.matches) return;
    if (!document.hidden && now - last >= 1000 / 34) render(now);
    raf = requestAnimationFrame(frame);
  }
  function refresh() { if (actor) render(performance.now()); }
  const observer = new ResizeObserver(refresh);
  observer.observe(canvas);
  motion.addEventListener('change', () => {
    cancelAnimationFrame(raf);
    if (!actor) return;
    actor.pose('Idle', true);
    refresh();
    raf = requestAnimationFrame(frame);
  });
  function clear() {
    cancelAnimationFrame(raf);
    if (actor) {
      scene.remove(actor.root);
      actor.pose('Idle', true);
    }
    actor = null;
    last = 0;
    speaking = false;
    renderer.clear();
  }
  return {
    clear,
    show(next, span = .86) {
      clear();
      actor = next;
      actor.gestures.reset();
      actor.gestures.apply(null);
      crop = span;
      greeting = Math.min(3.8,actor.waveDuration + .25);
      actor.root.visible = true;
      actor.root.position.set(0, 0, 0);
      actor.root.rotation.set(0, 0, 0);
      scene.add(actor.root);
      actor.pose('Idle', true);
      refresh();
      if (!motion.matches) {
        actor.pose('Wave');
        raf = requestAnimationFrame(frame);
      }
    },
    pose(name) {
      speaking = name === 'Talk';
      greeting = Math.min(greeting,1.35);
      actor?.pose(name);
    },
  };
}

// Full geometry is only fetched within walking distance or when the guide is opened.
export function mapActors({ guides, scene, camera, terrain, redraw, groupName='Campus guides' }) {
  const group = new THREE.Group();
  group.name = groupName;
  scene.add(group);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 96;
  const pen = canvas.getContext('2d');
  const gradient = pen.createRadialGradient(48,48,0,48,48,48);
  gradient.addColorStop(0, 'rgba(11,21,35,.58)');
  gradient.addColorStop(.45, 'rgba(11,21,35,.34)');
  gradient.addColorStop(1, 'rgba(11,21,35,0)');
  pen.fillStyle = gradient;
  pen.fillRect(0,0,96,96);
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1.15,.75), new THREE.MeshBasicMaterial({
    map:new THREE.CanvasTexture(canvas), transparent:true, depthWrite:false, toneMapped:false,
  }));
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = .018;
  shadow.renderOrder = 19;
  const spots = guides.map(guide => ({
    guide, point:new THREE.Vector3(), marker:new THREE.Vector3(), actor:null, loading:null, retry:0,
  }));
  function prepare(spot) {
    if (spot.actor) return Promise.resolve(spot.actor);
    if (spot.loading) return spot.loading;
    spot.loading = actorFor(spot.guide.id).then(model => {
      spot.actor = model;
      spot.shadow = shadow.clone();
      spot.shadow.rotation.order = 'YXZ';
      group.add(spot.shadow);
      redraw();
      return model;
    }).catch(() => {
      spot.retry = performance.now() + 30000;
      return null;
    }).finally(() => { spot.loading = null; });
    return spot.loading;
  }
  const ray = new THREE.Raycaster(), screen = new THREE.Vector3();
  let last = 0;
  function update(now, open, enabled, people, active, paused) {
    group.visible = enabled && !open;
    if (!group.visible) return false;
    const dt = Math.min(.1, Math.max(0,now-last)/1000);
    const tick = active || (!motion.matches && now - last >= 33);
    let animated = false;
    for (const [index,spot] of spots.entries()) {
      const { point, actor } = spot, person = people[index];
      const {mode}=person, reach=person.social?.presentation || person.sidestepped;
      const {x,y,yaw}=reach || person;
      const ground = terrain.worldY(x,-y);
      point.set(x, reach?.h ?? ground + .4 + (person.lift || 0), -y);
      spot.marker.copy(point).addScaledVector(up, 1.95);
      const close = camera.position.distanceToSquared(point) < 95 * 95;
      if (close) screen.copy(point).addScaledVector(up, 1).project(camera);
      const inRange=!person.venue || camera.position.distanceToSquared(point)<52*52;
      // The group photo has its own camera. An orbiting visitor can be
      // looking away when it fires and must still see every invited guide.
      const near = close && (person.social?.photo || (inRange &&
        Math.abs(screen.x) < 1.45 && Math.abs(screen.y) < 1.55 && Math.abs(screen.z) <= 1));
      if (near && !actor && !spot.loading && now >= spot.retry) prepare(spot);
      if (!actor) continue;
      const root = actor.root;
      if (root.parent !== group) {
        group.add(root);
        spot.mode = null;
      }
      spot.shadow.visible = root.visible = near;
      if (near && (tick || mode !== spot.mode)) {
        actor.gestures.reset();
        root.position.copy(point);
        root.rotation.y = yaw;
        spot.shadow.position.copy(point);
        spot.shadow.position.y += .018;
        spot.shadow.rotation.y = yaw;
        const frameTime = paused ? 0 : dt;
        if (paused && spot.mode !== mode) {
          actor.pose(mode === 'walk' ? 'Walk' : mode === 'talk' ? 'Talk' : 'Idle', true, active);
        }
        if (mode === 'walk' && person.social?.pose!=='jog') actor.walk(person.distance,frameTime,active);
        else {
          if (mode==='wave') {
            if (spot.mode!=='wave' || spot.wave!==person.waveUntil) actor.pose('Wave',true);
            spot.wave=person.waveUntil;
          } else actor.pose(mode === 'talk' ? 'Talk' : 'Idle');
          actor.animate(frameTime,null,mode === 'talk' || person.social?.talking);
        }
        actor.gestures.apply(person.social);
        if (person.social?.pose==='sit') {
          spot.shadow.position.x+=.36*Math.sin(yaw);
          spot.shadow.position.z+=.36*Math.cos(yaw);
        }
        spot.mode = mode;
        animated = true;
      }
    }
    if (tick) last = now;
    return animated;
  }
  function hit(pointerRay, surface) {
    if (!group.visible) return;
    ray.ray.copy(pointerRay);
    ray.far = surface ? surface.distanceTo(pointerRay.origin) + .2 : 100;
    return spots.find(s => s.actor?.root.visible && ray.intersectObject(s.actor.root, true).length)?.guide;
  }
  return { update, spots, hit, prepare, group };
}
