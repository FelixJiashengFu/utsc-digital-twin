// Dedicated pedestrian camera and a north-up plan of the guided outdoor walk.
import * as THREE from 'three';
import { ribbon } from './walk.js?v=88fcda9588';

const wrap = angle => Math.atan2(Math.sin(angle), Math.cos(angle));
const clamp = THREE.MathUtils.clamp;

// A path can go close to an opaque facade. Raise the boom until the whole
// sightline from the target to the camera clears the surrounding geometry.
function clearPitch(target, yaw, distance, pitch, buildings, terrain) {
  const dx = -Math.sin(yaw), dz = Math.cos(yaw);
  for (let angle = pitch; angle < 1.52; angle += .09) {
    const run = Math.cos(angle), rise = Math.sin(angle);
    let clear = true;
    for (let s=0.3; s<=distance+.3; s+=.3) {
      const x = target.x + dx*run*s, y = target.y + rise*s, z = target.z + dz*run*s;
      if (buildings.at(x,y,z) >= 0 || terrain.worldY(x,z) + .48 > y) { clear = false; break; }
    }
    if (clear) return angle;
  }
  return 1.53;
}

function sketch(canvas, path, buildings) {
  const xs = path.map(p=>p[0]), ys = path.map(p=>p[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const scale = Math.min(310 / Math.max(80,x1-x0),206 / Math.max(60,y1-y0));
  const px = x => 180 + scale*(x-(x0+x1)/2);
  const py = y => 130 - scale*(y-(y0+y1)/2);
  const base = document.createElement('canvas');
  base.width = 360; base.height = 260;
  const pen = base.getContext('2d'), ctx = canvas.getContext('2d');
  function trace(pts) {
    pen.beginPath();
    for (const [x,y] of pts) pen.lineTo(px(x),py(y));
  }
  pen.fillStyle='#425972';
  for (const rec of buildings.recs) {
    const [w,s,e,n] = rec.bbox;
    if (rec.skip || px(w)>360 || py(s)<0 || px(e)<0 || py(n)>260) continue;
    trace(rec.outer);
    pen.fill();
  }
  pen.lineCap = pen.lineJoin = 'round';
  trace(path);
  pen.lineWidth=12;
  pen.strokeStyle='#071b2b';
  pen.stroke();
  pen.lineWidth=6;
  pen.strokeStyle='#80f4e4';
  pen.stroke();
  for (const [p,color] of [[path[0],'#76ffb6'],[path.at(-1),'#ffc36e']]) {
    pen.beginPath(); pen.arc(px(p[0]),py(p[1]),9,0,Math.PI*2);
    pen.fillStyle=color; pen.fill(); pen.strokeStyle='#08182d'; pen.lineWidth=3; pen.stroke();
  }
  pen.font='600 19px system-ui'; pen.fillStyle='#fff'; pen.fillText('N',14,29);
  return person => {
    ctx.clearRect(0,0,360,260);
    ctx.drawImage(base,0,0);
    ctx.save(); ctx.translate(px(person.x),py(person.y)); ctx.rotate(Math.PI-person.yaw);
    ctx.beginPath(); ctx.moveTo(0,-18);ctx.lineTo(13,13);ctx.lineTo(0,8);ctx.lineTo(-13,13);ctx.closePath();
    ctx.lineJoin='round'; ctx.strokeStyle='#102136'; ctx.lineWidth=7; ctx.stroke();
    ctx.fillStyle='#fff'; ctx.fill();
    ctx.restore();
  };
}

export function guideView({ scene, controls, camera, buildings, terrain, trees, sky, surface }) {
  const marker = document.querySelector('#routeSketch');
  const fill = new THREE.PointLight(0xfff2df, 16, 14, 1.5);
  const target = new THREE.Vector3();
  let plan, strip, saved, reset = true;
  function clearPath() {
    if (strip) {
      scene.remove(strip);
      strip.geometry.dispose();
      strip.material.dispose();
      strip = null;
    }
    plan = null;
    marker.hidden = true;
  }
  function enter(route) {
    if (!saved) {
      const old = controls.anim?.to || controls;
      saved = { target:old.target.clone(), yaw:old.yaw, pitch:old.pitch, dist:old.dist, viewName:controls.viewName };
      controls.enabled = false;
      controls.anim = null;
      controls.pointers.clear();
      controls.mode = null;
      controls.zoomPending = 0;
      controls.panVel.set(0,0); controls.rotVel.set(0,0); controls.rotPending.set(0,0);
      controls.viewName = null;
      scene.add(fill);
    }
    reset = true;
    clearPath();
    if (!route) return;
    plan = sketch(marker, route.pts, buildings);
    marker.hidden = false;
    if (route.dist < .1) return;
    strip = new THREE.Mesh(ribbon(route.pts,.40,terrain,.425,null,surface),new THREE.MeshBasicMaterial({
      color:0x28e8cc,transparent:true,opacity:.84,depthWrite:false,side:THREE.DoubleSide,
      polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1,toneMapped:false,
    }));
    strip.renderOrder=41;
    scene.add(strip);
  }
  function leave() {
    clearPath();
    scene.remove(fill);
    trees.cutaway.value.set(0,0,0);
    controls.enabled = true;
    controls.flyTo(saved,.55);
    saved = null;
  }
  function follow(person, group, view, dt, force) {
    const overview = view === 'overhead';
    const aspect = camera.aspect;
    let x = person.x, y = person.y;
    let dist = innerHeight < 480 ? 8.8 : 5.85;
    let yaw = (view === 'front' ? 0 : Math.PI) - person.yaw;
    if (group) {
      x = group.reduce((sum,p)=>sum+p.x,0)/group.length;
      y = group.reduce((sum,p)=>sum+p.y,0)/group.length;
      yaw = .64;
      const spread = Math.max(...group.map(p=>Math.hypot(x-p.x,y-p.y)));
      dist = Math.max(dist, 6.8, (2*spread + 1.25)/(.64*aspect));
    }
    if (overview) { yaw = 0; dist = Math.max(30,dist); }
    target.set(x,terrain.worldY(x,-y) + (person.lift || 0) + (overview ? .6 : 1.23),-y);
    const instant = force || reset;
    const ease = tau => instant ? 1 : 1 - Math.exp(-dt/tau);
    const c = controls;
    c.target.copy(target);
    c.dist += (dist - c.dist) * ease(.26);
    c.yaw = wrap(c.yaw + wrap(yaw-c.yaw) * ease(.22));
    const preferred = overview ? 1.23 : group ? .18 : view === 'front' ? .21 : .28;
    const pitch = clearPitch(target,c.yaw,c.dist,preferred,buildings,terrain);
    c.pitch = Math.max(pitch,c.pitch+(pitch-c.pitch)*ease(.28));
    c.apply();
    reset = false;
    // Keep the near sightline clear without dropping the entire forest layer.
    trees.cutaway.value.set(x,-y,overview ? 5 : Math.min(20,c.dist+3));
    fill.position.copy(camera.position).lerp(target,.52);
    fill.position.y += 1.8;
    fill.intensity = 8 + 26*sky.night;
    if (plan) plan(person);
  }
  return { enter, leave, follow };
}

export function makeSigns(container, guides) {
  const pt = new THREE.Vector3();
  const labels = guides.map(g => {
    const tag = document.createElement('span');
    tag.textContent = g.name;
    tag.style.setProperty('--person',g.color);
    container.append(tag);
    return tag;
  });
  return (camera, people, spots, lead, meet) => {
    const used = [];
    const order = people.map((p,i)=>({p,i})).sort((a,b)=>Number(b.p===lead)-Number(a.p===lead));
    for (const {p,i} of order) {
      const label = labels[i];
      if (!meet && p!==lead) { label.hidden=true; continue; }
      pt.copy(spots[i].marker).project(camera);
      label.hidden = false;
      const w=label.offsetWidth;
      const x=clamp((1+pt.x)*innerWidth/2-w/2,6,innerWidth-w-6);
      let y=(1-pt.y)*innerHeight/2-38;
      while (used.some(([sx,sy,sw])=>Math.abs(y-sy)<33 && x<sx+sw+4 && x+w+4>sx)) y-=34;
      if (y<6 || Math.abs(pt.x)>1 || Math.abs(pt.z)>1) {label.hidden=true;continue;}
      used.push([x,y,w]);
      label.style.transform='translate3d('+Math.round(x)+'px,'+Math.round(y)+'px,0)';
      label.classList.toggle('speaking',p.mode==='talk');
    }
  };
}
