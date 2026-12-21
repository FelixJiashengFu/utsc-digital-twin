import * as THREE from 'three';
import { DATUM } from './world.js?v=551a6b60f8';

// ---------------------------------------------------------------- drawing
// a flat ribbon along a polyline of [x, y, z] (local metres, z = elevation), kept just above the ground
export function ribbon(pts, width, T, lift = 0.7, sample, surface) {
  const dense = [];
  for (let i = 0; i < pts.length; i++) {
    if (i) {
      const [ax, ay, az] = pts[i - 1], [bx, by, bz] = pts[i];
      const L = Math.hypot(bx - ax, by - ay), n = Math.max(1, Math.ceil(L / (surface ? .55 : 3)));
      for (let s = 1; s < n; s++) {
        sample?.(i - 1, s / n);
        dense.push([ax + ((bx - ax) * s) / n, ay + ((by - ay) * s) / n, az + ((bz - az) * s) / n]);
      }
    }
    sample?.(Math.max(0, i - 1), i ? 1 : 0);
    dense.push(pts[i]);
  }
  const pos = [], idx = [];
  const hw = width / 2;
  for (let i = 0; i < dense.length; i++) {
    const a = dense[Math.max(0, i - 1)], b = dense[Math.min(dense.length - 1, i + 1)];
    let tx = b[0] - a[0], ty = b[1] - a[1];
    const tl = Math.hypot(tx, ty) || 1;
    tx /= tl; ty /= tl;
    const [x, y, z] = dense[i];
    // never below the terrain, but bridges keep their interpolated deck height
    const h = (surface ? T.height(x,y)+surface(x,y) : Math.max(z,T.height(x,y))) + lift - DATUM;
    pos.push(x + ty * hw, h, -(y - tx * hw), x - ty * hw, h, -(y + tx * hw));
    if (i < dense.length - 1) { const k = i * 2; idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  return g;
}

export const ISO_RAMP = ['#1a9850', '#91cf60', '#d9ef8b', '#fee08b', '#fc8d59', '#d73027', '#7b2a6e'];
export function isoColor(sec, out) {
  const t = Math.min(1, sec / (25 * 60)) * (ISO_RAMP.length - 1);
  const i = Math.min(ISO_RAMP.length - 2, Math.floor(t));
  return out.set(ISO_RAMP[i]).lerp(new THREE.Color(ISO_RAMP[i + 1]), t - i);
}

// every path as a ribbon whose colour is the walking time from the start
export function buildIsoMesh(net, T) {
  const pos = [], idx = [], refs = [];
  let base = 0;
  net.edges.forEach((e, k) => {
    const pts = [];
    for (let i = 0; i < e.m; i++) pts.push([e.xs[i], e.ys[i], e.zs[i]]);
    const g = ribbon(pts, 3.2, T, 1.2, (i, f) => refs.push(k, i, f));
    const p = g.attributes.position.array;
    for (let i = 0; i < p.length; i++) pos.push(p[i]);
    for (const j of g.index.array) idx.push(base + j);
    base += p.length / 3;
    g.dispose();
  });
  // keep each ribbon's centre line and lateral direction; the shader sets the width from the zoom,
  // so the map stays readable from far away without rebuilding anything while zooming
  const centre = new Float32Array(pos.length), sideDir = new Float32Array(pos.length);
  for (let v = 0; v < pos.length; v += 6) {
    const dx = pos[v] - pos[v + 3], dz = pos[v + 2] - pos[v + 5], l = Math.hypot(dx, dz) || 1;
    for (let c = 0; c < 3; c++) { const m = (pos[v + c] + pos[v + 3 + c]) / 2; centre[v + c] = m; centre[v + 3 + c] = m; }
    sideDir[v] = dx / l; sideDir[v + 2] = dz / l;
    sideDir[v + 3] = -dx / l; sideDir[v + 5] = -dz / l;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(centre, 3));
  geo.setAttribute('aSide', new THREE.BufferAttribute(sideDir, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 4), 4));
  geo.setIndex(base > 65535 ? new THREE.Uint32BufferAttribute(idx, 1) : new THREE.Uint16BufferAttribute(idx, 1));
  geo.computeBoundingSphere();
  geo.boundingSphere.radius += 20;
  const uHalf = { value: 2 };
  const mat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.92, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -20 });
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uHalf = uHalf;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 aSide;\nuniform float uHalf;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed += aSide * uHalf;');
  };
  mat.customProgramCacheKey = () => 'twin-iso-v1';
  const mesh = new THREE.Mesh(geo, mat);
  mesh.renderOrder = 18;
  mesh.visible = false;
  // half-width in metres for a camera `dist` metres away: about 3 px on screen, never under 1.6 m
  function setWidth(dist) { uHalf.value = Math.min(12, Math.max(1.6, dist * 0.0028)); }
  const c = new THREE.Color();
  function color(tr, factor = 1) {
    const arr = geo.attributes.color.array;
    for (let i = 0, j = 0; i < refs.length; i += 3) {
      const sec = net.edgeTime(tr, net.edges[refs[i]], refs[i + 1], refs[i + 2]) * factor;
      isoColor(sec, c);
      for (let side = 0; side < 2; side++) {
        arr[j++] = c.r; arr[j++] = c.g; arr[j++] = c.b;
        arr[j++] = Number.isFinite(sec) ? 1 : 0;
      }
    }
    geo.attributes.color.needsUpdate = true;
  }
  return { mesh, color, setWidth };
}
