// A second, north-up view of the same dataset. Paint the expensive parts once,
// then composite only the route, camera heading and view centre on each frame.
import * as THREE from 'three';
import { DATUM, decodeLine } from './world.js?v=0cf91e999b';

export const reliefRamp = ['#18537c', '#218f9b', '#74c4a3', '#eee3a3', '#d89558', '#9e5540'];
export function terrainMaterial(map, T) {
  const material = new THREE.MeshStandardMaterial({ map, roughness: 0.97 });
  const active = { value: false };
  const lo = Math.floor(T.min / 5) * 5, hi = Math.ceil(T.max / 5) * 5;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uRelief = active;
    shader.uniforms.uRamp = { value: reliefRamp.map((c) => new THREE.Color(c)) };
    shader.vertexShader = 'varying float elevation;\n' + shader.vertexShader
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        elevation = position.y + ${DATUM.toFixed(1)};`);
    shader.fragmentShader = `
      varying float elevation;
      uniform bool uRelief;
      uniform vec3 uRamp[6];
    ` + shader.fragmentShader.replace('#include <opaque_fragment>', `
      if (uRelief) {
        float t = clamp((elevation - ${lo.toFixed(1)}) / ${(hi - lo).toFixed(1)}, 0., 1.) * 5.;
        int i = min(4, int(t));
        vec3 hue = mix(uRamp[i], uRamp[i + 1], t - float(i));
        float lineDist = abs(fract(elevation / 5. + .5) - .5) * 5.;
        float pixel = max(.001, fwidth(elevation));
        float line = 1. - smoothstep(.15, .95, lineDist / pixel);
        float light = dot(inverseTransformDirection(normal, viewMatrix), normalize(vec3(-.5,.8,-.4)));
        outgoingLight = hue * (.72 + .36 * light) * (1. - .45 * line);
      }
      #include <opaque_fragment>`);
  };
  return { material, active, lo, hi };
}

export function overview(canvas, data, buildings, fly) {
  const [west, south, east, north] = data.bounds;
  const width = east - west, height = north - south;
  const base = document.createElement('canvas');
  const scale = 0.3;
  base.width = canvas.width = Math.round(width * scale);
  base.height = canvas.height = Math.round(height * scale);
  const b = base.getContext('2d'), g = canvas.getContext('2d');
  for (const ctx of [b, g]) ctx.setTransform(scale, 0, 0, -scale, -west * scale, north * scale);
  function path(ctx, pts, stroke, size) {
    ctx.beginPath();
    pts.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
    if (stroke) { ctx.lineWidth = size; ctx.strokeStyle = stroke; ctx.stroke(); }
    else ctx.fill();
  }
  b.fillStyle = '#263851';
  b.fillRect(west, south, width, height);
  b.fillStyle = '#23544f';
  for (const kind of ['park','grass','wood']) for (const p of data.areas[kind] || []) path(b, decodeLine(p[0]));
  for (const line of data.water) path(b, decodeLine(line, 1), '#6ec2ed', 26);
  for (const r of data.roads) {
    if (r[0] <= 5) path(b, decodeLine(r, 3), r[0] < 5 ? '#879cb1' : '#465d76', r[0] < 5 ? 16 : 8);
  }
  const campus = buildings.recs.filter(r => r.info >= 0 && !r.skip);
  const local = (e) => {
    const rect = canvas.getBoundingClientRect();
    return [west + (e.clientX - rect.left) * width / rect.width, north - (e.clientY - rect.top) * height / rect.height];
  };
  canvas.addEventListener('click', (e) => fly(...local(e)));
  canvas.addEventListener('keydown', (e) => {
    const dir = {ArrowUp:[0,1], ArrowDown:[0,-1], ArrowLeft:[-1,0], ArrowRight:[1,0]}[e.key];
    if (!dir) return;
    e.preventDefault();
    e.stopPropagation();
    const [x,y] = canvas.centre;
    fly(Math.min(east, Math.max(west, x + dir[0]*150)), Math.min(north, Math.max(south, y + dir[1]*150)));
  });
  return function draw(controls, state) {
    if (!canvas.offsetWidth) return;
    g.save();
    g.resetTransform();
    g.drawImage(base, 0, 0);
    g.restore();
    g.fillStyle = '#d4e3ea';
    for (const r of campus) if (!r.year || r.year <= state.year) path(g, r.outer);
    if (state.walk.route) path(g, state.walk.route.pts, '#ffce62', 46);
    const x = controls.target.x, y = -controls.target.z;
    canvas.centre = [x, y];
    g.save();
    g.translate(x, y);
    g.rotate(-controls.yaw);
    const half = Math.max(120, controls.dist * .36);
    g.fillStyle = '#68afff32';
    g.strokeStyle = '#91d3ff';
    g.lineWidth = 14;
    g.fillRect(-half, -half, half*2, half*2);
    g.strokeRect(-half, -half, half*2, half*2);
    g.fillStyle = '#63ffe0';
    path(g, [[0,150],[-100,-98],[0,-57],[100,-98]]);
    g.restore();
  };
}

// Position the subject at the centre of the unobstructed map, keeping the
// camera projection unchanged so cursor-anchored zoom still works.
export function frameSubject(view, camera, box) {
  const { target, dist, pitch, yaw } = view;
  const mpp = 2 * dist * Math.tan(camera.fov * Math.PI / 360) / innerHeight;
  const right = (innerWidth - box.left - box.right) / 2 * mpp;
  const forward = (box.top + box.bottom - innerHeight) / 2 * mpp;
  target.add(new THREE.Vector3(right, forward, 0).applyEuler(new THREE.Euler(-pitch, -yaw, 0, 'YXZ')));
  return view;
}

export function routeView(points, camera, box) {
  const bounds = new THREE.Box3();
  for (const [x, y, z] of points) bounds.expandByPoint(new THREE.Vector3(x, z - DATUM, -y));
  const size = bounds.getSize(new THREE.Vector3());
  const w = Math.max(90, box.right - box.left - 110), h = Math.max(80, box.bottom - box.top - 100);
  const mpp = Math.max(size.x / w, size.z / h);
  const dist = Math.max(175, mpp * innerHeight / (2 * Math.tan(camera.fov * Math.PI / 360)) + size.y + 40);
  return frameSubject({ target: bounds.getCenter(new THREE.Vector3()), dist, yaw: 0, pitch: 1.55 }, camera, box);
}
