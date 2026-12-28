// UTSC digital twin: loads the processed campus data, builds the scene and wires up the interface.
import * as THREE from 'three';
import { DATUM, Terrain, buildTerrainMeshes, paintGround, buildRoads, buildWater, buildBuildings, buildTrees, buildOutline, buildStreetLights } from './world.js?v=0410d35c98';
import { TwinControls } from './controls.js?v=0410d35c98';
import { SkySystem, sunPosition, sunTimes } from './sky.js?v=0410d35c98';
import { LabelLayer } from './labels.js?v=0410d35c98';
import { STR, fmt } from './i18n.js?v=0410d35c98';
import { WalkNet, walkSeconds, STEPS, INDOOR } from './routing.js?v=0410d35c98';
import { ribbon, buildIsoMesh, ISO_RAMP } from './walk.js?v=0410d35c98';
import { terrainMaterial, reliefRamp, overview, frameSubject, routeView } from './atlas.js?v=0410d35c98';
import { catalogue, createDirectory } from './directory.js?v=0410d35c98';
import { bindProfile } from './profile.js?v=0410d35c98';
import { readLink, shareLink } from './share.js?v=0410d35c98';
import { campusGuides } from './guides.js?v=0410d35c98';
import { liveCampus } from './live.js?v=0410d35c98';
import { addCampusFurniture, furnitureColliders } from './furniture.js?v=0410d35c98';
import { streetView } from './street-view.js?v=0410d35c98';
import { addCommons } from './commons.js?v=0410d35c98';
import { byId, frontage, isShop, placeFor, plazaFootprint, roomsFor, venuePois } from './venues.js?v=0410d35c98';
import { mapShopfronts } from './indoor-plaza.js?v=0410d35c98';
import { indoorVisits } from './indoors.js?v=0410d35c98';

const $ = (s, root = document) => root.querySelector(s);
const $$ = (s, root = document) => [...root.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const TZ = 'America/Toronto';
const LAT = 43.7845, LON = -79.187;

// ---------------------------------------------------------------- state
const params = new URLSearchParams(location.search);
const state = {
  lang: params.get('lang') === 'zh' ? 'zh' : 'en', // the page always opens in English
  mode: 'real',
  layers: { trees: true, labels: true, pois: true, context: true, shadows: true },
  live: true,
  day: null,        // {y, m, d} in Toronto
  minutes: 0,       // minutes after midnight, Toronto
  year: 2026,
  timeline: false,
  playing: false,
  sel: null,        // {kind: 'campus', info} | {kind: 'ctx', rec} | {kind: 'point', x, y}
  hoverKey: -1,
  weather: null,
  tour: null,
  // walking: start {x, y, name, leg}, shortest-time tree from it, destination and its route
  walk: { start: null, tree: null, dest: null, route: null, pick: false, iso: false, avoid: false, pace: 5 },
};
const touch = matchMedia('(pointer: coarse)').matches;
const small = Math.min(innerWidth, innerHeight) < 720;
const weak = (navigator.deviceMemory || 8) <= 4 || (touch && small);
// layout follows the same breakpoint as styles.css, so a phone turned sideways gets the wide layout
const narrow = () => matchMedia('(max-width: 1000px), (max-height: 580px)').matches;
const Q = weak ? { tex: 0.62, shadow: 2048, trees: 0.55, dpr: 1.5 } : { tex: 1.25, shadow: 4096, trees: 1, dpr: 2 };
const t = (k, vars) => fmt(STR[state.lang][k] ?? STR.en[k] ?? k, vars);
const S = () => STR[state.lang];

// ---------------------------------------------------------------- time helpers (Toronto local)
function torontoParts(ms) {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: TZ, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' }).formatToParts(new Date(ms));
  const g = (k) => +parts.find((p) => p.type === k).value;
  return { y: g('year'), m: g('month') - 1, d: g('day'), h: g('hour') % 24, mi: g('minute'), s: g('second') };
}
function torontoToUTC(y, m, d, minutes) {
  let guess = Date.UTC(y, m, d, 0, minutes);
  for (let i = 0; i < 2; i++) {
    const p = torontoParts(guess);
    const asUTC = Date.UTC(p.y, p.m, p.d, p.h, p.mi, p.s);
    guess += Date.UTC(y, m, d, 0, minutes) - asUTC;
  }
  return guess;
}
const dayOfYear = ({ y, m, d }) => Math.round((Date.UTC(y, m, d) - Date.UTC(y, 0, 1)) / 864e5) + 1;
const simMs = () => torontoToUTC(state.day.y, state.day.m, state.day.d, state.minutes);
const hhmm = (min) => `${String(Math.floor(min / 60) % 24).padStart(2, '0')}:${String(Math.round(min % 60)).padStart(2, '0')}`;
function syncNow() {
  const p = torontoParts(Date.now());
  state.day = { y: p.y, m: p.m, d: p.d };
  state.minutes = p.h * 60 + p.mi;
}

// ---------------------------------------------------------------- loading
const loadEl = $('#loading');
const loadMsg = (k, vars) => { $('#loadMsg').textContent = t(k, vars); };
async function fetchOk(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`);
  return r;
}
async function loadTerrain(spec) {
  let bytes = new Uint8Array(await (await fetchOk('data/' + spec.file + '?v=bbe84b01a0')).arrayBuffer());
  if (bytes[0] === 0x1f && bytes[1] === 0x8b) {
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
    bytes = new Uint8Array(await new Response(stream).arrayBuffer());
  }
  const d = new Int16Array(bytes.buffer, bytes.byteOffset, bytes.byteLength / 2);
  const h = new Float32Array(spec.nx * spec.ny);
  for (let j = 0; j < spec.ny; j++) {
    let v = 0;
    for (let i = 0; i < spec.nx; i++) {
      const k = j * spec.nx + i;
      v = i === 0 ? d[k] : v + d[k];
      h[k] = spec.base + v * spec.unit;
    }
  }
  return h;
}
const nextFrame = () => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));

// ---------------------------------------------------------------- main
let data, T, B, trees, roads, water, lamps, outline, controls, sky, labels, renderer, scene, camera, terrainMat, groundTex;
let relief, drawOverview, directory, places, profilePoint, guides, live;
let net, iso, routeGroup = null, routeWidth = 0;
let needsRender = true;
let streetFurniture, loadFurniture, clearView, storefronts, visits;
const canvas = $('#scene');
const tiltBtn = $('#tiltBtn');

async function main() {
  $('#retry').onclick = () => location.reload();
  applyLang();
  syncNow();
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  } catch {
    loadEl.classList.add('error');
    $('#loadMsg').textContent = t('noWebgl');
    return;
  }
  loadMsg('loading');
  data = await (await fetchOk('data/campus.json?v=bbe84b01a0')).json();
  loadMsg('loadTerrain');
  const heights = await loadTerrain(data.terrain);
  T = new Terrain(data.terrain, heights, data.bounds);

  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, Q.dpr));
  renderer.setSize(innerWidth, innerHeight, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0xc4dbef, 4000, 14000);
  camera = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, 1, 20000);

  loadMsg('loadGround');
  await nextFrame();
  const maxTex = renderer.capabilities.maxTextureSize;
  const [X0, Y0, X1, Y1] = data.bounds;
  const scale = Math.min(Q.tex, maxTex / (Y1 - Y0), maxTex / (X1 - X0));
  groundTex = new THREE.CanvasTexture(paintGround(data, scale, dayOfYear(state.day)));
  groundTex.colorSpace = THREE.SRGBColorSpace;
  groundTex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  relief = terrainMaterial(groundTex, T);
  terrainMat = relief.material;
  const sideMat = new THREE.MeshStandardMaterial({ map: strataTexture(), roughness: 1, metalness: 0 });
  scene.add(buildTerrainMeshes(T, terrainMat, sideMat));
  roads = buildRoads(data, T);
  water = buildWater(data, T);
  scene.add(roads, water);

  loadMsg('loadBuildings', { n: data.buildings.length.toLocaleString() });
  await nextFrame();
  B = buildBuildings(data, T);
  scene.add(B.group);

  loadMsg('loadTrees');
  await nextFrame();
  trees = buildTrees(data, T, Q.trees);
  lastDoy = dayOfYear(state.day);
  trees.setSeason(lastDoy);
  scene.add(trees.group);
  lamps = buildStreetLights(data, T);
  scene.add(lamps.group);
  net = new WalkNet(data, T);
  iso = buildIsoMesh(net, T);
  scene.add(iso.mesh);

  sky = new SkySystem(scene, renderer, Q);
  setupControls();
  drawOverview = overview($('#miniMap'), data, B, (x, y) => {
    stopTour(false);
    controls.flyTo(frameSubject({ target: new THREE.Vector3(x, T.worldY(x,-y), -y), dist: 760, yaw: controls.yaw, pitch: .91 }, camera, visibleBox()));
  });
  places = catalogue(data);
  directory = createDirectory({ data, state, places, esc, message: toast, expand: expandDirectory,
    choose, enter:id=>visits.open(id), duration: (p) => cachedWalk(p)?.time ?? Infinity });
  setupLabels();
  setupWalk();
  setupUI();
  let mapYear, selectionBeforeWalk;
  const activities = {
    state, data, places, labels, scene, camera, terrain:T,
    walkTo:cachedWalk, duration:fmtDur, distance:fmtDist, origin:() => nameText(walk.start.name),
    choose, controls, net, buildings:B, trees, sky, targetOf, toast, nearby:nearGuide,
    redraw:() => { needsRender = true; }, refreshLabels,
    isolate(active,place) {
      if (active) {
        mapYear = state.year;
        selectionBeforeWalk = B.uniforms.uSel.value;
        B.uniforms.uSel.value = place ? 100000+place.info : -1;
        if (state.timeline) setYear(2026);
        hideTip();
        setHover(-1);
        if (outline) outline.visible = false;
      } else {
        B.uniforms.uSel.value = selectionBeforeWalk;
        setYear(mapYear);
      }
      lamps.pedestrian(active);
      if (routeGroup) routeGroup.visible = !active;
      iso.mesh.visible = !active && walk.iso;
    },
    changeLang:() => $('#langBtn').click(),
    beforeOpen() {
      stopTour(false);
      if (state.playing) togglePlay();
      hideTip();
      showOptions(false);
      if (walk.pick) { walk.pick = false; renderWalkbar(); }
    },
  };
  guides = campusGuides({...activities,openEvent:(kind,friend)=>live?.openEvent(kind,friend)});
  live = liveCampus({...activities,canvas,renderer,map:guides.map,privateChat:guides.privateChat,
    closePrivate:guides.close,fixtures:furnitureColliders,updateSun,updateSeason,tick});
  visits=indoorVisits({state,renderer,weak,changeLang:activities.changeLang,
    beforeOpen() {
      activities.beforeOpen();
      controls.enabled=false;
    },
    afterClose(v) {
      controls.enabled=true;
      needsRender=true;
      if (!v) return;
      if (params.has('room')) {
        params.delete('room');
        const url=new URL(location.href);
        url.searchParams.delete('room');
        url.searchParams.set('lang',state.lang);
        history.replaceState(null,'',url);
      }
      if (roomsFor(state.sel,data).includes(v) && v.id!=='plaza' && state.sel?.kind!=='ctx') return;
      if (v.id==='plaza') {
        const rec=B.recs.find(plazaFootprint);
        if (rec) {choose({kind:'ctx',rec}); return;}
      }
      choose(placeFor(v,places));
    }
  });
  // Keep the initial aerial map light. Load the detailed street furniture
  // on the first close-up, including walks and multiplayer visits.
  loadFurniture=()=>{
    loadFurniture=null;
    addCampusFurniture(activities).then(group=>{
      clearView=streetView(group);
      streetFurniture=group;
      needsRender=true;
      addCommons(activities).then(commons=>{
        group.add(commons);
        furnitureColliders.push(...commons.userData.colliders);
        const original=clearView, extra=streetView(commons);
        clearView=(...args)=>{original(...args);extra(...args);};
        needsRender=true;
      }).catch(()=>console.warn('Campus commons are unavailable.'));
    }).catch(()=>console.warn('Detailed campus furnishings are unavailable.'));
  };
  applyLang();
  updateSun();
  fetchWeather();
  setInterval(tick, 20000);
  addEventListener('resize', onResize);
  onResize();

  // open on the whole campus, easing in from further out
  controls.target.set(-60, T.worldY(-60, 40), 40);
  controls.dist = 4300; controls.yaw = -0.62; controls.pitch = 0.95;
  controls.apply();
  controls.flyTo(homeView(), 1.8);
  requestAnimationFrame(frame);
  // handle for debugging from the console and for the automated browser checks in tools/qa.mjs
  window.twin = { state, controls, data, B, T, camera, renderer, scene, select, setYear, applyMode, castRay, net, setStart, walkTo, visits, frames: 0 };
  loadEl.classList.add('done');
  setTimeout(() => loadEl.remove(), 900);
  if (location.hash.length > 1) restoreLink();
  addEventListener('hashchange', restoreLink);
  if (params.has('join')) live.invitation(params.get('join'));
  else if (byId.has(params.get('room'))) {
    const v=byId.get(params.get('room'));
    choose(placeFor(v,places));
    visits.open(v.id);
  }
  else guides.launch(params);
}

function nearGuide(x,y) {
  let best, radius = 110;
  for (const b of data.info) {
    if (!b.code || !b.lp) continue;
    const d = Math.hypot(x-b.lp[0],y-b.lp[1]);
    if (d < radius) { best = b; radius = d; }
  }
  return best ? infoName(best) : placeName(x,y);
}

function visibleBox() {
  const rect = (sel) => $(sel).getBoundingClientRect();
  const card = rect('#card'), walkbar = rect('#walkbar');
  const left = !narrow() && !document.body.classList.contains('dir-closed') ? rect('#dir').right : 0;
  const right = !narrow() && card.width ? card.left : innerWidth;
  if (innerHeight <= 580 && innerWidth > innerHeight && card.width) return {left:0, right:card.left, top:142, bottom:rect('#dock').top};
  const top = Math.max(walkbar.bottom, rect('#tourBar').bottom, rect('.topbar').bottom,
    !left ? rect('#dir').bottom : 0,
    narrow() && card.height && innerHeight <= 760 ? rect('.mapctl').bottom : 0);
  const bottom = narrow() && card.height ? parseFloat(getComputedStyle($('#card')).bottom) + card.height : 0;
  const edge = bottom ? innerHeight - bottom : rect('#dock').top;
  return { left, right: right - 44, top, bottom: edge - (card.width || narrow() ? 0 : 48) };
}

function homeView() {
  return frameSubject({ target: new THREE.Vector3(-135, T.worldY(-135, 20), 20), dist: narrow() ? 1750 : 1480, yaw: -0.51, pitch: 0.68 }, camera, visibleBox());
}

function preset(name) {
  stopTour(false);
  select(null);
  const views = {
    core: [-60,-125,610,-.42,.48], north: [-346,320,790,-1.02,.49], valley: [95,-610,850,.46,.42],
  };
  if (!views[name]) { controls.flyTo(homeView()); return; }
  const [x,y,dist,yaw,pitch] = views[name];
  controls.flyTo(frameSubject({ target: new THREE.Vector3(x, T.worldY(x, -y), -y), dist, yaw, pitch }, camera, visibleBox()));
}

function strataTexture() {
  const c = document.createElement('canvas');
  c.width = 8; c.height = 256;
  const g = c.getContext('2d');
  const bands = [['#6f5a43', 0], ['#7d664b', 0.18], ['#6a5540', 0.3], ['#8a7457', 0.46], ['#5f4c3a', 0.62], ['#76644f', 0.8], ['#4f4033', 1]];
  const grad = g.createLinearGradient(0, 256, 0, 0);
  for (const [col, at] of bands) grad.addColorStop(at, col);
  g.fillStyle = grad;
  g.fillRect(0, 0, 8, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

// ---------------------------------------------------------------- picking: march along the ray
const _o = new THREE.Vector3(), _d = new THREE.Vector3();
function castRay(origin, dir, wantBuilding = true) {
  const o = _o.copy(origin), d = _d.copy(dir).normalize();
  const [X0, Y0, X1, Y1] = data.bounds;
  const top = Math.max(B.maxTop, T.max - DATUM) + 2, bottom = T.min - DATUM - 2;
  // clip the ray to the model's box
  let t0 = 0, t1 = 1e6;
  for (const [oc, dc, lo, hi] of [[o.x, d.x, X0, X1], [o.y, d.y, bottom, top], [o.z, d.z, -Y1, -Y0]]) {
    if (Math.abs(dc) < 1e-9) { if (oc < lo || oc > hi) return null; continue; }
    let a = (lo - oc) / dc, b = (hi - oc) / dc;
    if (a > b) [a, b] = [b, a];
    t0 = Math.max(t0, a); t1 = Math.min(t1, b);
  }
  if (t0 > t1) return null;
  const at = (s) => [o.x + d.x * s, o.y + d.y * s, o.z + d.z * s];
  const test = (s) => {
    const [x, y, z] = at(s);
    if (y <= T.worldY(x, z)) return { kind: 'ground' };
    if (wantBuilding) { const i = B.at(x, y, z); if (i >= 0) return { kind: 'building', i }; }
    return null;
  };
  let prev = t0, s = t0;
  while (s <= t1) {
    const hit = test(s);
    if (hit) {
      let a = prev, b = s;
      for (let k = 0; k < 14; k++) {
        const m = (a + b) / 2;
        const h2 = test(m);
        if (h2 && (h2.kind === hit.kind && (hit.kind === 'ground' || h2.i === hit.i))) b = m; else a = m;
      }
      const [x, y, z] = at(b);
      return { point: new THREE.Vector3(x, y, z), rec: hit.kind === 'building' ? B.recs[hit.i] : null };
    }
    prev = s;
    s += Math.max(0.3, s * 0.0028);
  }
  return null;
}
const ray = new THREE.Raycaster();
function pickAt(cx, cy) {
  const r = canvas.getBoundingClientRect();
  ray.setFromCamera(new THREE.Vector2(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1), camera);
  return castRay(ray.ray.origin, ray.ray.direction);
}

// ---------------------------------------------------------------- controls
function setupControls() {
  const [X0, Y0, X1, Y1] = data.bounds;
  controls = new TwinControls(camera, canvas, {
    cast: (o, d) => castRay(o, d),
    groundY: (x, z) => T.worldY(x, z),
    bounds: { minX: X0, maxX: X1, minZ: -Y1, maxZ: -Y0 },
  });
  controls.on('start', () => { stopTour(false); hideTip(); });
  controls.on('tap', (cx, cy) => {
    const hit = pickAt(cx, cy);
    if (state.walk.pick) {
      state.walk.pick = false;
      if (hit) startAt(hit.rec ? buildingSelection(hit.rec) : {kind: 'point', x: hit.point.x, y: -hit.point.z});
      renderWalkbar();
      return;
    }
    // any spot on the map: buildings open their card, open ground gets a route card; both show the walk there
    if (document.body.classList.contains('focus-map')) return;
    if (guides?.tap(ray.ray, hit?.point)) return;
    if (hit && hit.rec) select(hit.rec.info >= 0 ? { kind: 'campus', info: hit.rec.info } : { kind: 'ctx', rec: hit.rec });
    else if (hit) select({ kind: 'point', x: hit.point.x, y: -hit.point.z });
    else select(null);
  });
  let hoverXY = null;
  canvas.addEventListener('pointermove', (e) => {
    if (!controls.enabled || e.pointerType !== 'mouse' || controls.mode || document.body.classList.contains('focus-map')) { hideTip(); return; }
    hoverXY = [e.clientX, e.clientY];
    requestHover();
  });
  canvas.addEventListener('pointerleave', () => { hoverXY = null; setHover(-1); hideTip(); });
  let hoverQueued = false;
  function requestHover() {
    if (hoverQueued) return;
    hoverQueued = true;
    requestAnimationFrame(() => {
      hoverQueued = false;
      if (!hoverXY || controls.mode) return;
      const hit = pickAt(...hoverXY);
      const rec = hit && hit.rec;
      setHover(rec ? rec.key : -1);
      if (hit) showTip(rec, ...hoverXY, hoverWalk(hit), hit.point); else hideTip();
    });
  }
}
function setHover(key) {
  if (key === state.hoverKey) return;
  state.hoverKey = key;
  B.uniforms.uHover.value = key;
  canvas.style.cursor = key >= 0 ? 'pointer' : '';
  needsRender = true;
}

// ---------------------------------------------------------------- labels
function infoName(inf, lang = state.lang) { return (lang === 'zh' && inf.zh) || inf.en || ''; }
function setupLabels() {
  labels = new LabelLayer($('#labels'));
  // labels sit over the canvas; scrolling over one should still zoom the map
  $('#labels').addEventListener('wheel', (e) => controls._wheel(e), { passive: false });
  data.info.forEach((inf, i) => {
    const name = inf.en;
    if (!name || name === 'Shelter') return;
    const big = inf.area > 1500 || inf.isNew;
    const tiny = inf.area < 220;
    labels.add({
      kind: 'building', anchor: 'bottom',
      pos: new THREE.Vector3(inf.lp[0], inf.top - DATUM + 3, -inf.lp[1]),
      pri: 1000 + Math.sqrt(inf.area) + (inf.isNew ? 120 : 0) + (inf.code && inf.code.length === 2 ? 60 : 0),
      maxD: big ? 2900 : tiny ? 420 : 1100,
      visible: () => !(state.timeline && inf.year && inf.year > state.year + 0.2),
      onClick: () => choose(places.get(inf.id)),
      html: (lang) => {
        const c = data.categories[inf.cat] || { color: '#888' };
        const code = inf.code ? `<b class="code" style="--c:${c.color}">${esc(inf.code)}</b>` : `<i class="dot" style="--c:${c.color}"></i>`;
        return `${code}<span class="nm">${esc(infoName(inf, lang))}</span>${inf.isNew ? `<em class="new">${esc(STR[lang].newBadge)}</em>` : ''}`;
      },
    });
  });
  for (const L of data.labels) {
    const place = places.get([L.t,L.x,L.y].join('~'));
    const h = T.height(L.x, L.y) - DATUM + (L.t === 'road' ? 2 : 4);
    const big = L.s > 300, mid = L.s > 110;
    labels.add({
      onClick: place && (() => choose(place)),
      kind: L.t === 'road' ? 'road' : L.t === 'water' ? 'water' : 'area', anchor: 'center',
      pos: new THREE.Vector3(L.x, h, -L.y),
      pri: L.t === 'road' ? 300 + L.s / 20 : 200 + L.s / 3,
      maxD: L.t === 'road' ? (['motorway', 'primary', 'secondary'].includes(L.c) ? 2400 : L.c === 'service' ? 520 : 1200) : L.t === 'water' ? 2600 : big ? 3200 : mid ? 1500 : 650,
      minD: L.t === 'parking' ? 0 : 0,
      html: (lang) => esc((lang === 'zh' && L.zh) || L.en),
    });
  }
  for (const p of venuePois(data)) {
    if(p.duplicate) continue;
    const place = places.get(p.key || [p.t,p.x,p.y].join('~'));
    const height = isShop(p.room) ? T.height(p.x,p.y)+2.25 : p.h;
    labels.add({
      onClick: () => choose(place),
      kind: 'poi', anchor: 'bottom',
      pos: new THREE.Vector3(p.x, height - DATUM + 2.5, -p.y),
      pri: p.room==='coco' ? 920 : p.t === 'bus' ? 500 : p.room ? 330 : 80,
      maxD: p.room==='coco' ? 1120 : p.t === 'bus' ? 1300 : 480,
      html: (lang) => `<i class="pi pi-${p.t}"></i><span class="nm">${esc((lang==='zh'&&p.zh) || p.n || STR[lang].poi[p.t] || '')}</span>`,
    });
  }
  labels.setLang(state.lang);
}

// ---------------------------------------------------------------- selection and info card
function recsOf(infoIdx) { return B.recs.filter((r) => r.info === infoIdx); }
function viewFor(inf) {
  const g = inf.ground - DATUM;
  const h = inf.top - inf.ground;
  const box = visibleBox();
  const fit = Math.max(1, innerHeight * .75 / Math.max(220, Math.min(box.right - box.left, box.bottom - box.top)));
  return {
    target: new THREE.Vector3(inf.lp[0], g + h * 0.35, -inf.lp[1]),
    dist: clamp((Math.sqrt(inf.area) * 3.4 + h * 3.2) * fit, 155, 1250),
    pitch: 0.6,
    yaw: controls.yaw,
  };
}
function buildingSelection(rec) {
  return rec.info >= 0 ? {kind:'campus', info:rec.info, id:data.info[rec.info].id} : {kind:'ctx', rec};
}
function targetOf(sel) {
  if (sel.kind === 'point') return { x: sel.x, y: sel.y };
  return { outer: mainRec(sel.kind === 'campus' ? recsOf(sel.info)[0] : sel.rec).outer };
}
function startAt(sel) {
  const name = sel.kind === 'point' ? sel.id ? {en:sel.en,zh:sel.zh} : {key:'walkPinned'}
    : recName(sel.kind === 'campus' ? recsOf(sel.info)[0] : sel.rec);
  setStart(targetOf(sel), name, sel);
}
function choose(sel) {
  stopTour(false);
  if (narrow() || innerWidth < 1160) expandDirectory(false);
  if (narrow()) document.activeElement?.blur();
  if (walk.pick) {
    walk.pick = false;
    startAt(sel);
    return;
  }
  if (sel.kind === 'campus' && data.info[sel.info].year > state.year) {
    if (state.playing) togglePlay();
    setYear(2026);
  }
  select(sel, true);
}
function flyToSelection(sel) {
  if (sel.kind === 'campus') {
    controls.flyTo(frameSubject(viewFor(data.info[sel.info]), camera, visibleBox()));
  } else if (isShop(sel.room) || (sel.kind==='ctx' && plazaFootprint(sel.rec))) {
    const individual=isShop(sel.room);
    const {x,y,yaw}=individual?frontage(byId.get(sel.room)):{x:-730,y:572,yaw:.35};
    const target=new THREE.Vector3(x,T.worldY(x,-y)+2.2,-y);
    const dist=individual?(narrow()?40:30):92;
    controls.flyTo(frameSubject({target,dist,pitch:individual ? .29 : .58,yaw:-yaw},camera,visibleBox()));
  } else {
    const [x,y] = sel.kind === 'point' ? [sel.x,sel.y] : sel.rec.outer[0];
    controls.flyTo(frameSubject({target:new THREE.Vector3(x, T.worldY(x,-y), -y), dist: 330, pitch: .89, yaw:controls.yaw}, camera, visibleBox()));
  }
}
function select(sel, fly = false) {
  hideTip();
  if (sel?.kind === 'campus') sel = {...sel, id:data.info[sel.info].id};
  state.sel = sel;
  controls.viewName = null;
  if (sel) setDock('');
  if (!sel) showOptions(false);
  if (sel && narrow()) expandDirectory(false);
  if (sel && !narrow() && innerWidth < 1160) expandDirectory(false);
  if (!sel && state.tour) stopTour(false);
  B.uniforms.uSel.value = !sel || sel.kind === 'point' ? -1 : sel.kind === 'campus' ? 100000 + sel.info : sel.rec.key;
  if (outline) {
    scene.remove(outline);
    outline.children[0].geometry.dispose();
    outline.children.forEach(o => o.material.dispose());
    outline = null;
  }
  if (sel && sel.kind !== 'point') {
    outline = buildOutline(sel.kind === 'campus' ? recsOf(sel.info) : [sel.rec], T);
    scene.add(outline);
  }
  setDest(sel && targetOf(sel));
  renderCard();
  $('#card').scrollTop = 0;
  const code = sel?.kind === 'campus' && data.info[sel.info].code;
  history.replaceState(null, '', code ? '#' + encodeURIComponent(code) : location.pathname + location.search);
  $$('.dir-item').forEach(el => el.classList.toggle('active', el.dataset.id === sel?.id));
  if (fly && sel) flyToSelection(sel);
  needsRender = true;
}

function fitRoute(duration) {
  const {route, start} = walk;
  if (!route) return;
  stopTour(false);
  hideTip();
  const pts = [[start.x, start.y, T.height(start.x, start.y)], ...route.pts, [...route.end, T.height(...route.end)]];
  controls.flyTo({ ...routeView(pts, camera, visibleBox()), viewName: 'route' }, duration);
}

function renderCard() {
  profileMarker(null);
  const card = $('#card');
  const sel = state.sel;
  if (!sel) { card.hidden = true; card.replaceChildren(); document.body.classList.remove('has-card'); return; }
  card.hidden = false;
  document.body.classList.add('has-card');
  const s = S();
  let html;
  if (sel.kind === 'campus') {
    const inf = data.info[sel.info];
    const cat = data.categories[inf.cat] || { en: '', zh: '', color: '#888' };
    const other = state.lang === 'zh' ? inf.en : inf.zh;
    const facts = [];
    if (inf.when && inf.when[state.lang]) facts.push([s.opened, esc(inf.when[state.lang])]);
    if (inf.levels) facts.push([s.floors, String(inf.levels)]);
    facts.push([s.height, `${(inf.top - inf.ground).toFixed(inf.hs === 'official' ? 1 : 0)} m <span class="src src-${inf.hs}">${esc(s.hs[inf.hs] || '')}</span>`]);
    facts.push([s.footprint, fmt(s.area, { a: inf.area.toLocaleString() })]);
    facts.push([s.ground, fmt(s.asl, { m: inf.ground.toFixed(0) })]);
    if (inf.arch) facts.push([s.architects, esc(inf.arch)]);
    if (inf.group) facts.push([s.partOf, esc(inf.group[state.lang] || inf.group.en)]);
    if (inf.addr) facts.push([s.address, esc(inf.addr)]);
    const links = [];
    if (inf.wikipedia) {
      const [lang, title] = inf.wikipedia.split(':');
      links.push(`<a href="https://${lang}.wikipedia.org/wiki/${encodeURIComponent(title.replace(/ /g, '_'))}" target="_blank" rel="noopener">${s.links.wikipedia}</a>`);
    }
    if (inf.wikidata) links.push(`<a href="https://www.wikidata.org/wiki/${encodeURIComponent(inf.wikidata)}" target="_blank" rel="noopener">${s.links.wikidata}</a>`);
    links.push(`<a href="https://www.openstreetmap.org/${inf.osmType}/${inf.osmId}" target="_blank" rel="noopener">${s.links.osm}</a>`);
    html = `
      <div class="card-head">
        <div class="chips">
          ${inf.code ? `<span class="chip code" style="--c:${cat.color}">${esc(inf.code)}</span>` : ''}
          <span class="chip cat" style="--c:${cat.color}">${esc(cat[state.lang])}</span>
          ${inf.isNew ? `<span class="chip new">${esc(s.newBadge)}</span>` : ''}
        </div>
        <button class="icon-btn card-close" type="button" aria-label="${esc(s.close)}" title="${esc(s.close)}">×</button>
      </div>
      <h2>${esc(infoName(inf) || s.ctx.other)}</h2>
      ${other && other !== infoName(inf) ? `<p class="alt" lang="${state.lang === 'zh' ? 'en' : 'zh-CN'}">${esc(other)}</p>` : ''}
      <p class="status" id="historic" ${inf.year > state.year ? '' : 'hidden'}>${s.historical}</p>
      ${walkBlock()}
      ${inf.status ? `<p class="status">${esc(inf.status[state.lang])}</p>` : ''}
      <dl class="facts">${facts.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${v}</dd>`).join('')}</dl>
      ${inf.desc ? `<p class="desc">${esc(inf.desc[state.lang])}</p>` : ''}
      <div class="card-foot"><button class="btn primary card-fly" type="button">${esc(s.fly)}</button><span class="links">${links.join('')}</span></div>`;
  } else if (sel.kind === 'ctx') {
    const rec = sel.rec, b = data.buildings[rec.bi];
    const type = data.ctx[b.k] ? data.ctx[b.k].en : 'other';
    const facts = [];
    if (b.l) facts.push([s.floors, String(b.l)]);
    facts.push([s.height, fmt(s.approxHeight, { h: (rec.zt - rec.zb - 0.6).toFixed(0) })]);
    html = `
      <div class="card-head"><div class="chips"><span class="chip ctx">${esc(s.ctxTitle)}</span></div>
        <button class="icon-btn card-close" type="button" aria-label="${esc(s.close)}" title="${esc(s.close)}">×</button></div>
      <h2>${esc(plazaFootprint(rec) ? byId.get('plaza')[state.lang] : b.n || s.ctx[type] || s.ctx.other)}</h2>
      ${b.n ? `<p class="alt">${esc(s.ctx[type] || '')}</p>` : ''}
      ${walkBlock()}
      <dl class="facts">${facts.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${v}</dd>`).join('')}</dl>`;
  } else {
    const ground = T.height(sel.x, sel.y);
    html = `
      <div class="card-head"><div class="chips"><span class="chip walk">${esc(sel.tag?.[state.lang] || s.walkRoute)}</span></div>
        <button class="icon-btn card-close" type="button" aria-label="${esc(s.close)}" title="${esc(s.close)}">×</button></div>
      <h2>${esc(sel.id ? nameText(sel) : placeName(sel.x, sel.y))}</h2>
      <p class="alt">${esc(fmt(s.asl, { m: ground.toFixed(0) }))}</p>
      ${walkBlock()}`;
  }
  card.innerHTML = html;
  const rooms=roomsFor(sel,data);
  if (rooms.length) {
    const bar=document.createElement('div');
    bar.className='room-buttons';
    const zh=state.lang==='zh';
    for (const v of rooms) {
      const button=document.createElement('button');
      button.type='button';
      button.className='btn';
      button.dataset.enter=v.id;
      const title=v.id==='plaza' ? (zh?'逛商业广场':'Walk the plaza') :
        isShop(v.id) && sel.room ? (zh?'进入店内':'Enter shop') : v[state.lang];
      button.textContent=title+' ↗';
      button.onclick=()=>visits.open(v.id,null,sel.room==='atrium'?sel.en:null);
      bar.appendChild(button);
    }
    $('.walk-block',card).before(bar);
  }
  guides?.card($('.walk-block',card),sel);
  if (places.has(sel.id)) {
    const saved = directory.saved.has(sel.id);
    const btn = document.createElement('button');
    btn.className = 'icon-btn save';
    btn.title = saved ? s.unsave : s.save;
    btn.setAttribute('aria-label', btn.title);
    btn.setAttribute('aria-pressed', String(saved));
    btn.textContent = saved ? '★' : '☆';
    btn.onclick = () => { directory.toggle(sel.id); renderCard(); $('.save', card)?.focus({preventScroll:true}); };
    $('.card-close',card).before(btn);
  }
  const plot = $('.profile', card);
  if (plot) bindProfile(plot, walk.route.pts, s.profile, profileMarker);
  const fit = $('.wk-fit', card);
  if (fit) fit.onclick = () => fitRoute();
  const options = $('.wk-options', card);
  if (options) options.onclick = () => { stopTour(false); showOptions(true); };
  $('.card-close', card).addEventListener('click', () => select(null));
  const here = $('.wk-here', card);
  if (here) here.addEventListener('click', walkFromHere);
  const fly = $('.card-fly', card);
  if (fly) fly.addEventListener('click', () => flyToSelection(state.sel));
}

// ---------------------------------------------------------------- tooltip
const tip = () => $('#tip');
function showTip(rec, x, y, w, point) {
  const s = S();
  let html = '';
  if (rec && rec.info >= 0) {
    const inf = data.info[rec.info];
    const cat = data.categories[inf.cat];
    html = `${inf.code ? `<b style="--c:${cat ? cat.color : '#888'}">${esc(inf.code)}</b>` : ''}${esc(infoName(inf) || s.ctx.other)}`;
  } else if (rec) {
    const b = data.buildings[rec.bi];
    const type = data.ctx[b.k] ? data.ctx[b.k].en : 'other';
    html = esc(b.n || s.ctx[type] || s.ctx.other);
  }
  if (w) html += `<span class="tip-walk">🚶 ${esc(fmtDur(w.time))} · ${esc(fmtDist(w.dist))}</span>`;
  if (state.mode === 'relief') html += `<span>${s.elevation} ${T.height(point.x,-point.z).toFixed(1)} m</span>`;
  if (!html) { hideTip(); return; }
  const el = tip();
  el.innerHTML = html;
  el.hidden = false;
  const tx = clamp(x + 14, 6, innerWidth - el.offsetWidth - 8);
  const ty = clamp(y + 16, 6, innerHeight - el.offsetHeight - 8);
  el.style.transform = `translate(${tx}px, ${ty}px)`;
}
function hideTip() { const el = tip(); if (el) el.hidden = true; }

// ---------------------------------------------------------------- walking times
// One shortest-time tree from the start answers "how long to walk there?" for any spot instantly;
// the route itself is drawn only for the spot that was clicked.
const OFF_PATH = 1.2; // the stretch between a clicked spot and the nearest path is slower than a path
const walk = state.walk;
let walkVersion = 0;
const hoverCache = new Map();

function mainRec(rec) { return rec.info >= 0 ? recsOf(rec.info)[0] : rec; }
function recName(rec) {
  if (rec.info >= 0) { const inf = data.info[rec.info]; return { en: inf.en, zh: inf.zh || inf.en }; }
  const b = data.buildings[rec.bi], type = data.ctx[b.k] ? data.ctx[b.k].en : 'other';
  return { en: b.n || STR.en.ctx[type], zh: b.n || STR.zh.ctx[type] };
}
const nameText = (n) => (!n ? '' : n.key ? S()[n.key] : (state.lang === 'zh' && n.zh) || n.en);
function fmtDur(sec) {
  const s = S(), m = Math.round(sec / 60);
  if (sec < 40) return s.durLess;
  if (m < 60) return fmt(s.durMin, { m: Math.max(1, m) });
  return fmt(s.durHour, { h: Math.floor(m / 60), m: m % 60 });
}
const fmtDist = (d) => (d < 1000 ? `${d < 10 ? Math.round(d) : Math.round(d / 10) * 10} m` : `${(d / 1000).toFixed(1)} km`);
// a friendly name for a spot on open ground: the nearest named place within 150 m
function placeName(x, y) {
  let best = null, bd = 150;
  for (const L of data.labels) {
    if (L.t === 'road') continue;
    const d = Math.hypot(L.x - x, L.y - y);
    if (d < bd) { bd = d; best = L; }
  }
  return best ? fmt(S().walkNear, { p: (state.lang === 'zh' && best.zh) || best.en }) : S().walkPoint;
}
// snap a target ({x, y} or a building {outer}) onto the path network
function snapTarget(tg) {
  if (tg.outer) {
    const p = net.snapFootprint(tg.outer);
    return p && { p, x: p.fx, y: p.fy };
  }
  const p = net.snap(tg.x, tg.y);
  return p && { p, x: tg.x ?? p.x, y: tg.y ?? p.y };
}
function setStart(tg, name, sel = null) {
  const s = snapTarget(tg);
  if (!s) { renderWalkbar(); walkMessage(S().noRoute); return; }
  const leg = Math.hypot(s.x - s.p.x, s.y - s.p.y);
  walk.start = { x: s.x, y: s.y, name, leg, sel, target:tg };
  walk.tree = net.tree(s.p, walkSeconds(leg, s.p.z - T.height(s.x, s.y)) * OFF_PATH, walk.avoid ? STEPS : 0);
  walkVersion++;
  hoverCache.clear();
  if (walk.iso) iso.color(walk.tree, 5 / walk.pace);
  if (walk.dest) computeRoute();
  renderWalkbar();
  renderCard();
  if (!draggingStart) {
    directory.render();
    if (controls.viewName === 'route' && walk.route) fitRoute(.45);
  }
  placePins();
  needsRender = true;
}
// time and distance from the start to a target
function walkTo(tg) {
  if (!walk.tree) return null;
  const s = snapTarget(tg);
  if (!s) return null;
  const q = net.query(walk.tree, s.p);
  if (!Number.isFinite(q.time)) return null;
  const d = Math.hypot(s.x - s.p.x, s.y - s.p.y);
  const same = Math.hypot(s.x - walk.start.x, s.y - walk.start.y) < .01;
  const time = (q.time + walkSeconds(d, T.height(s.x, s.y) - s.p.z) * OFF_PATH) * 5 / walk.pace;
  return { ...s, q, end: same ? 0 : d, time: same ? 0 : time, dist: same ? 0 : walk.start.leg + q.dist + d };
}
function cachedWalk(sel) {
  if (!hoverCache.has(sel.id)) hoverCache.set(sel.id, walkTo(targetOf(sel)));
  return hoverCache.get(sel.id);
}
function hoverWalk(hit) {
  if (hit.rec) {
    const key = `${walkVersion}:${mainRec(hit.rec).bi}`;
    if (!hoverCache.has(key)) hoverCache.set(key, walkTo({ outer: mainRec(hit.rec).outer }));
    return hoverCache.get(key);
  }
  return walkTo({ x: hit.point.x, y: -hit.point.z });
}
function setDest(tg) {
  walk.dest = tg;
  if (tg) computeRoute(); else { walk.route = null; drawRoute(); }
}
function computeRoute() {
  const w = walkTo(walk.dest);
  if (!w) { walk.route = null; drawRoute(); return; }
  const path = net.path(walk.tree, w.p, w.q);
  walk.route = { ...path, time: w.time, dist: w.dist, end: [w.x, w.y], endLeg: w.end };
  drawRoute();
}
const routeWidthFor = (d) => clamp(d * 0.0065, 2.4, 16);
function drawRoute() {
  if (routeGroup) {
    scene.remove(routeGroup);
    routeGroup.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
    routeGroup = null;
  }
  const r = walk.route;
  if (r && r.dist > .1 && r.pts.length >= 2) {
    const w = (routeWidth = routeWidthFor(controls.dist));
    routeGroup = new THREE.Group();
    const add = (pts, width, color, opacity, depthTest, order) => {
      const m = new THREE.Mesh(ribbon(pts, width, T, 0.9), new THREE.MeshBasicMaterial({
        color, transparent: true, opacity, depthWrite: false, depthTest, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -40,
      }));
      m.renderOrder = order;
      routeGroup.add(m);
    };
    add(r.pts, w * 1.75, '#ffffff', 0.95, true, 46);
    add(r.pts, w, '#2f7bff', 1, true, 47);
    add(r.pts, w, '#2f7bff', 0.82, false, 48); // retain continuity under trees and roofs
    const legs = [[[walk.start.x, walk.start.y, T.height(walk.start.x, walk.start.y)], r.pts[0]], [r.pts[r.pts.length - 1], [r.end[0], r.end[1], T.height(r.end[0], r.end[1])]]];
    for (const leg of legs) if (Math.hypot(leg[1][0] - leg[0][0], leg[1][1] - leg[0][1]) > 2) add(leg, w * 0.75, '#a8c8ff', 0.95, true, 47);
    scene.add(routeGroup);
  }
  const end = $('#pinEnd');
  end.hidden = !r;
  if (r) $('#pinEndTime').textContent = `🚶 ${fmtDur(r.time)}`;
  placePins();
  needsRender = true;
}
const _pv = new THREE.Vector3();
function placePin(el, x, y) {
  _pv.set(x, T.height(x, y) - DATUM + 1.2, -y).project(camera);
  const vis = _pv.z < 1 && Math.abs(_pv.x) < 1.2 && Math.abs(_pv.y) < 1.2;
  el.style.visibility = vis ? '' : 'hidden';
  if (vis) el.style.transform = `translate3d(${(((_pv.x + 1) / 2) * W).toFixed(1)}px,${(((1 - _pv.y) / 2) * H).toFixed(1)}px,0)`;
}
function profileMarker(point) {
  profilePoint = point;
  $('#profilePin').hidden = !point;
  if (point) placePin($('#profilePin'), point[0], point[1]);
}
function placePins() {
  if (!camera) return;
  if (profilePoint) placePin($('#profilePin'), profilePoint[0], profilePoint[1]);
  if (walk.start) placePin($('#pinStart'), walk.start.x, walk.start.y);
  if (walk.route) placePin($('#pinEnd'), walk.route.end[0], walk.route.end[1]);
}
function walkBlock() {
  const r = walk.route;
  const s = S();
  const buttons = `<div class="wk-actions">
    ${r ? `<button class="btn small primary wk-fit" type="button">${s.viewAll}</button>` : ''}
    <button class="btn small wk-here" type="button">${s.walkFromHere}</button>
    <button class="btn small wk-options" type="button" title="${s.options}" aria-label="${s.options}">···</button>
  </div>`;
  if (!r) return `<div class="walk-block"><p>${s.noRoute}</p>${buttons}</div>`;
  const notes = [];
  if (r.flags & STEPS) notes.push(s.walkSteps);
  if (r.flags & INDOOR) notes.push(s.walkIndoor);
  if (walk.avoid) notes.push(s.stairFree);
  const climb = `↑ ${Math.round(r.up)} m &nbsp; ↓ ${Math.round(r.down)} m`;
  const off = r.dist > 0 ? r.endLeg + walk.start.leg : 0;
  return `<div class="walk-block">
    <div class="wk-main"><b>${esc(fmtDur(r.time))}</b><span class="wk-dist">${esc(fmtDist(r.dist))}</span><small>${climb}</small></div>
    <div class="wk-sub">${esc(fmt(s.walkFromName, { s: nameText(walk.start.name) }))}${notes.length ? ' · ' + esc(notes.join(' · ')) : ''}</div>
    <div class="profile"></div>
    ${buttons}
    ${off > 2 ? `<div class="wk-note">${fmt(s.connector, {d:fmtDist(off)})}</div>` : ''}
    ${walk.avoid ? `<div class="wk-note">${s.estimate}</div>` : ''}
  </div>`;
}
function walkFromHere() {
  const sel = state.sel;
  if (!sel) return;
  startAt(sel);
  select(null);
}
function renderWalkbar() {
  const s = S();
  $('#wbFrom').textContent = walk.start ? fmt(s.walkFrom, { s: nameText(walk.start.name) }) : '';
  const hint = $('#wbHint');
  if (!hint.classList.contains('msg')) hint.textContent = walk.pick ? s.walkPickHint : s.walkHint;
  const pick = $('#wbPick');
  pick.textContent = walk.pick ? s.walkCancel : s.walkSetStart;
  pick.setAttribute('aria-pressed', String(walk.pick));
  document.body.classList.toggle('picking-start', walk.pick);
  const isoBtn = $('#wbIso');
  $('#wbIsoLong').textContent = s.walkIso;
  isoBtn.title = s.walkIso;
  isoBtn.setAttribute('aria-pressed', String(walk.iso));
  $('#wbLegend').hidden = !walk.iso;
  $('#wbLegendLabel').textContent = s.walkIsoLegend;
  const loc = $('#wbLoc');
  loc.title = s.walkLoc;
  loc.setAttribute('aria-label', s.walkLoc);
  $('#pinStart').title = s.walkDrag;
  $('#pinStart').setAttribute('aria-label', s.walkDrag);
  isoBtn.setAttribute('aria-label',s.walkIso);
  $('#walkOptions').classList.toggle('custom', walk.avoid || walk.pace !== 5);
}
function walkMessage(text) {
  if (narrow()) toast(text);
  const hint = $('#wbHint');
  hint.textContent = text;
  hint.classList.add('msg');
  clearTimeout(walkMessage.timer);
  walkMessage.timer = setTimeout(() => { hint.classList.remove('msg'); renderWalkbar(); }, 5000);
}
// latitude / longitude to the model's local metres (same tangent plane as tools/process.mjs)
function toLocal(lat, lon) {
  const [lat0, lon0] = data.origin, phi = (lat0 * Math.PI) / 180;
  const mLat = 111132.954 - 559.822 * Math.cos(2 * phi) + 1.175 * Math.cos(4 * phi);
  const mLon = 111412.84 * Math.cos(phi) - 93.5 * Math.cos(3 * phi);
  return [(lon - lon0) * mLon, (lat - lat0) * mLat];
}
function locate() {
  if (!navigator.geolocation) { walkMessage(S().walkLocErr); return; }
  walkMessage(S().walkLocBusy);
  navigator.geolocation.getCurrentPosition((pos) => {
    const [x, y] = toLocal(pos.coords.latitude, pos.coords.longitude);
    const [X0, Y0, X1, Y1] = data.bounds;
    if (x < X0 || x > X1 || y < Y0 || y > Y1) {
      walkMessage(fmt(S().walkLocFar, { d: (Math.hypot(x, y) / 1000).toFixed(1) }));
      return;
    }
    $('#wbHint').classList.remove('msg');
    setStart({ x, y }, { key: 'walkMyLoc' });
    controls.flyTo({ target: new THREE.Vector3(x, T.height(x, y) - DATUM, -y), dist: Math.min(controls.dist, 700) });
  }, () => walkMessage(S().walkLocErr), { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 });
}
let draggingStart = false;
function resetStart() {
  walk.pick = false;
  setStart({ x: data.walkStart.x, y: data.walkStart.y }, { en: data.walkStart.en, zh: data.walkStart.zh });
}
function showOptions(open) {
  $('#preferences').hidden = !open;
  $('#walkOptions').setAttribute('aria-expanded',String(open));
  needsRender = true;
}
function setIso(on) {
  walk.iso = on;
  iso.mesh.visible = on;
  if (on) iso.color(walk.tree, 5 / walk.pace);
  renderWalkbar();
  needsRender = true;
}
function setupWalk() {
  resetStart();
  $('#wbPick').onclick = () => { walk.pick = !walk.pick; renderWalkbar(); };
  $('#wbLoc').onclick = () => { walk.pick = false; renderWalkbar(); locate(); };
  $('#wbIso').onclick = () => setIso(!walk.iso);
  $('#walkOptions').onclick = () => showOptions($('#preferences').hidden);
  $('#resetStart').onclick = () => { resetStart(); showOptions(false); };
  $('#pace').onchange = $('#avoid').onchange = () => {
    walk.pace = parseFloat($('#pace').value);
    walk.avoid = $('#avoid').checked;
    setStart(walk.start.target, walk.start.name, walk.start.sel);
  };
  document.addEventListener('pointerdown', e => {
    if (!e.target.closest('#preferences, #walkOptions, .wk-options')) showOptions(false);
  });
  $('#wbLegendBar').style.background = `linear-gradient(90deg, ${ISO_RAMP.join(',')})`;
  // drag the start pin anywhere; dropping it on a building starts from that building
  const pin = $('#pinStart');
  let drag = null;
  pin.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    e.stopPropagation();
    pin.setPointerCapture(e.pointerId);
    draggingStart = true;
    drag = { x: e.clientX, y: e.clientY, queued: false, moved: false };
    pin.classList.add('dragging');
  });
  pin.addEventListener('pointermove', (e) => {
    if (!drag) return;
    if (!drag.moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 4) return;
    drag.moved = true;
    drag.x = e.clientX; drag.y = e.clientY;
    if (drag.queued) return;
    drag.queued = true;
    requestAnimationFrame(() => {
      if (!drag) return;
      drag.queued = false;
      const hit = pickAt(drag.x, drag.y);
      if (hit) setStart({ x: hit.point.x, y: -hit.point.z }, { key: 'walkPinned' });
    });
  });
  const end = (e) => {
    if (!drag) return;
    const hit = drag.moved && pickAt(e.clientX, e.clientY);
    drag = null;
    pin.classList.remove('dragging');
    draggingStart = false;
    if (hit && e.type === 'pointerup') startAt(hit.rec ? buildingSelection(hit.rec) : {kind:'point',x:hit.point.x,y:-hit.point.z});
    else directory.render();
  };
  pin.onclick = e => { if (!e.detail) $('#wbPick').click(); };
  pin.addEventListener('pointerup', end);
  pin.addEventListener('pointercancel', end);
  pin.addEventListener('wheel', (e) => controls._wheel(e), { passive: false });
  $('#pinEnd').addEventListener('wheel', (e) => controls._wheel(e), { passive: false });
}

// ---------------------------------------------------------------- colour views and legend
const RAMP_H = ['#fde9a9', '#f8b45d', '#ea6f3c', '#c13b4a', '#7a2a6e'];
const RAMP_Y = ['#3a2f86', '#2b6f9e', '#2aa58f', '#7cc45a', '#f2dc3b'];
function ramp(stops, t) {
  t = clamp(t, 0, 1) * (stops.length - 1);
  const i = Math.min(stops.length - 2, Math.floor(t));
  return new THREE.Color(stops[i]).lerp(new THREE.Color(stops[i + 1]), t - i);
}
const NEUTRAL = new THREE.Color('#d6d9de');
function applyMode() {
  const m = state.mode;
  relief.active.value = m === 'relief';
  $('#layers [data-layer="trees"]').disabled = relief.active.value;
  $('#layers [data-layer="trees"]').checked = !relief.active.value && state.layers.trees;
  applyLayers();
  if (m === 'real' || m === 'relief') B.recolor(null);
  else {
    const catC = Object.fromEntries(Object.entries(data.categories).map(([k, v]) => [k, new THREE.Color(v.color)]));
    B.recolor((key, c) => {
      if (key >= 100000) {
        const inf = data.info[key - 100000];
        if (m === 'func') c.copy(catC[inf.cat] || NEUTRAL);
        else if (m === 'height') c.copy(ramp(RAMP_H, (inf.top - inf.ground) / 35));
        else c.copy(inf.year ? ramp(RAMP_Y, (inf.year - 1964) / 62) : NEUTRAL).multiplyScalar(inf.year ? 1 : 0.85);
      } else {
        const r = B.recs[key];
        if (m === 'height') c.copy(ramp(RAMP_H, (r.zt - r.zb - 0.6) / 35));
        else c.copy(NEUTRAL);
      }
    });
  }
  $$('#modes button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.mode === m)));
  renderLegend();
  needsRender = true;
}
function renderLegend() {
  const el = $('#legend');
  const s = S();
  const m = state.mode;
  if (m === 'real') { el.hidden = true; return; }
  el.hidden = false;
  if (m === 'relief') {
    el.innerHTML = `<div class="lg-title">${s.elevation} · ${s.contours}</div>
      <div class="lg-ramp" style="background:linear-gradient(90deg,${reliefRamp.join(',')})"></div>
      <div class="lg-ends"><span>${relief.lo} m</span><span>${relief.hi} m</span></div>`;
  } else if (m === 'func') {
    el.innerHTML = `<div class="lg-title">${esc(s.legendFunc)}</div><div class="lg-items">${Object.values(data.categories)
      .map((c) => `<span class="lg-item"><i style="background:${c.color}"></i>${esc(c[state.lang])}</span>`).join('')}<span class="lg-item"><i style="background:#d6d9de"></i>${esc(s.neighbourhood)}</span></div>`;
  } else {
    const stops = m === 'height' ? RAMP_H : RAMP_Y;
    const [a, b] = m === 'height' ? ['0 m', '35 m+'] : ['1964', '2026'];
    el.innerHTML = `<div class="lg-title">${esc(m === 'height' ? s.legendHeight : s.legendAge)}</div>
      <div class="lg-ramp" style="background:linear-gradient(90deg,${stops.join(',')})"></div>
      <div class="lg-ends"><span>${a}</span><span>${b}</span></div>
      ${m === 'age' ? `<div class="lg-items"><span class="lg-item"><i style="background:#b6b9bd"></i>${esc(s.unknown)}</span><span class="lg-item"><i style="background:#d6d9de"></i>${esc(s.neighbourhood)}</span></div>` : ''}`;
  }
}

// ---------------------------------------------------------------- sun, date and timeline
function updateSun() {
  const ms = simMs();
  const { alt, az } = sunPosition(new Date(ms), LAT, LON);
  sky.update(alt, az, state.weather);
  B.uniforms.uNight.value = sky.night;
  lamps.setNight(sky.night);
  const dayStart = torontoToUTC(state.day.y, state.day.m, state.day.d, 0);
  const st = sunTimes(new Date(ms), LAT, LON, dayStart);
  const toMin = (x) => {
    if (x == null) return null;
    const p = torontoParts(x + 30000);
    return p.h * 60 + p.mi;
  };
  const rise = toMin(st.rise), set = toMin(st.set);
  $('#sunInfo').textContent = rise != null && set != null ? `${t('sunrise', { t: hhmm(rise) })} · ${t('sunset', { t: hhmm(set) })}` : '';
  $('#timeVal').textContent = hhmm(state.minutes);
  $('#timeRange').setAttribute('aria-valuetext',hhmm(state.minutes));
  const track = $('.sun-track');
  track.style.setProperty('--rise', rise / 14.4 + '%');
  track.style.setProperty('--set', set / 14.4 + '%');
  $('#duskBtn').dataset.time = set;
  $('#timeRange').value = String(state.minutes);
  $('#dateInput').value = `${state.day.y}-${String(state.day.m + 1).padStart(2, '0')}-${String(state.day.d).padStart(2, '0')}`;
  $('#liveBtn').classList.toggle('on', state.live);
  $('#liveBtn').setAttribute('aria-pressed', String(state.live));
  renderClock();
  needsRender = true;
}
let lastDoy = null;
function updateSeason() {
  const doy = dayOfYear(state.day);
  if (doy === lastDoy) return;
  lastDoy = doy;
  trees.setSeason(doy);
  const [X0, , X1] = data.bounds;
  const cv = paintGround(data, groundTex.image.width / (X1 - X0), doy);
  groundTex.image = cv;
  groundTex.needsUpdate = true;
  needsRender = true;
}
function tick() {
  if (state.live) { syncNow(); updateSun(); updateSeason(); } else renderClock();
}
function renderClock() {
  const now = new Intl.DateTimeFormat(state.lang === 'zh' ? 'zh-CN' : 'en-CA', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date());
  const el = $('#clock');
  el.textContent = state.live ? now : `${hhmm(state.minutes)} · ${S().months[state.day.m]} ${state.day.d}`;
  el.title = state.live ? t('clockTitle') : t('simTime');
  el.classList.toggle('sim', !state.live);
}

function setYear(y, animate) {
  state.year = y;
  state.timeline = y < 2026;
  B.uniforms.uYear.value = y;
  B.uniforms.uTimeline.value = state.timeline ? 1 : 0;
  if (outline) outline.visible = state.sel.kind === 'ctx' ? state.layers.context : !(data.info[state.sel.info].year > y);
  if (state.sel?.kind === 'campus' && $('#historic')) $('#historic').hidden = !(data.info[state.sel.info].year > y);
  const yi = Math.round(y);
  $('#yearRange').style.setProperty('--progress', (y - 1962) * 100 / 64 + '%');
  $('#yearVal').textContent = String(yi);
  if (!animate) $('#yearRange').value = String(yi);
  const opened = data.info.filter((inf) => inf.year === yi && inf.en);
  const names = [...new Set(opened.map((inf) => infoName(inf)))];
  $('#yearList').textContent = state.timeline || yi === 2026 ? (names.length ? `${t('openedIn', { y: yi })} ${names.join(' · ')}` : t('nothingNew')) : '';
  $('#yearList').title = $('#yearList').textContent;
  needsRender = true;
}
let playStart = 0;
function togglePlay() {
  state.playing = !state.playing;
  const btn = $('#playBtn');
  btn.textContent = state.playing ? t('pause') : t('play');
  btn.setAttribute('aria-pressed', String(state.playing));
  if (state.playing) {
    if (state.year >= 2026) setYear(1962);
    playStart = performance.now() - ((state.year - 1962) / 64) * 16000;
  }
}

// ---------------------------------------------------------------- tour of the newest buildings
function startTour() {
  if (state.playing) togglePlay();
  setYear(2026);
  walk.pick = false;
  renderWalkbar();
  const ids = data.info.map((inf, i) => [inf, i]).filter(([inf]) => inf.isNew).sort((a, b) => a[0].year - b[0].year).map(([, i]) => i);
  state.tour = { ids, k: 0 };
  document.body.classList.add('touring');
  showTourStop();
}
function showTourStop() {
  const tr = state.tour;
  if (!tr) return;
  const i = tr.ids[tr.k];
  select({ kind: 'campus', info: i });
  const v = viewFor(data.info[i]);
  v.yaw = -0.62 + tr.k * 0.55;
  v.pitch = 0.52;
  controls.flyTo(frameSubject(v, camera, visibleBox()));
  $('#tourStep').textContent = t('tourOf', { i: tr.k + 1, n: tr.ids.length });
  $('#tourPrev').disabled = tr.k === 0;
  $('#tourNext').disabled = tr.k === tr.ids.length - 1;
  if (narrow()) expandDirectory(false);
}
function stopTour(reset) {
  if (!state.tour) return;
  state.tour = null;
  document.body.classList.remove('touring');
  if (reset) select(null);
}

// ---------------------------------------------------------------- weather (Open-Meteo, no key needed)
async function fetchWeather() {
  try {
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${LAT}&longitude=${LON}&current=temperature_2m,weather_code,cloud_cover,wind_speed_10m,is_day&timezone=America%2FToronto`;
    const r = await fetch(url);
    const j = await r.json();
    const c = j.current;
    state.weather = { temp: c.temperature_2m, code: c.weather_code, cloud: (c.cloud_cover ?? 30) / 100, wind: c.wind_speed_10m };
  } catch {
    state.weather = null;
  }
  renderWeather();
  updateSun();
  setTimeout(fetchWeather, 15 * 60e3);
}
function renderWeather() {
  const el = $('#weather');
  const w = state.weather;
  el.title = t('weatherTitle');
  if (!w) { el.textContent = t('weatherNA'); return; }
  const icon = w.code === 0 || w.code === 1 ? '☀' : w.code <= 3 ? '⛅' : w.code <= 48 ? '🌫' : w.code <= 67 || (w.code >= 80 && w.code <= 82) ? '🌧' : w.code <= 86 ? '❄' : '⛈';
  el.innerHTML = `<span class="wi" aria-hidden="true">${icon}</span>${Math.round(w.temp)}°C <span class="wd">${esc(S().wmo[w.code] || '')}</span>`;
}

// ---------------------------------------------------------------- interface wiring
function toast(text) {
  const el = $('#toast');
  el.hidden = false;
  el.textContent = text;
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => { el.hidden = true; }, 3800);
}
function expandDirectory(open) {
  document.body.classList.toggle('dir-open', narrow() && open);
  document.body.classList.toggle('dir-closed', !narrow() && !open);
  $('#dirToggle').setAttribute('aria-expanded', String(open));
  if (open && narrow()) setDock('');
  needsRender = true;
}
function setDock(tab) {
  document.body.dataset.dock = tab;
  $$('.dock-tabs button').forEach(b => b.setAttribute('aria-expanded',String(tab === b.dataset.tab)));
  needsRender = true;
}
function focusMap(on) {
  document.body.classList.toggle('focus-map', on);
  if (on) { stopTour(false); showOptions(false); walk.pick = false; renderWalkbar(); }
  const btn = $('#focusBtn');
  btn.setAttribute('aria-pressed',String(on));
  btn.title = t(on ? 'exitFocus' : 'focus');
  btn.setAttribute('aria-label',btn.title);
  needsRender = true;
}
function restoreLink() {
  visits?.close(false);
  live?.leave();
  guides?.close();
  const hash = location.hash;
  const link = readLink(hash, places, data.bounds, B);
  if (link.mode) {
    if (state.playing) togglePlay();
    stopTour(false);
    state.lang = link.zh ? 'zh' : 'en';
    if (link.year >= 1962 && link.year <= 2026) setYear(link.year);
    if ($$('#modes button').some(b => b.dataset.mode === link.mode)) state.mode = link.mode;
    if (link.layers) $$('#layers input').forEach((inp,i) => {
      inp.checked = state.layers[inp.dataset.layer] = link.layers[i] === '1';
    });
    applyMode();
    if (link.date) {
      const [y,m,d] = link.date.split('-').map(Number);
      state.day = { y, m:m-1, d };
      state.minutes = link.minutes;
      state.live = false;
    } else { state.live = true; syncNow(); }
    updateSeason();
    walk.avoid = $('#avoid').checked = link.avoid;
    walk.pace = [3.5,5,6].includes(link.pace) ? link.pace : 5;
    $('#pace').value = walk.pace + ' km/h';
    if (link.start) startAt(link.start); else resetStart();
    setIso(link.iso);
    applyLang();
  }
  select(link.dest || null, !link.view && !link.fit);
  if (link.mode) history.replaceState(null, '', hash);
  if (link.fit && walk.route) fitRoute();
  else if (link.fit && link.dest) flyToSelection(link.dest);
  else if (link.view) {
    const [x,y,z,dist,yaw,pitch] = link.view;
    controls.flyTo({ target:new THREE.Vector3(x,y,z),dist,yaw,pitch }, 1.2);
  }
}

function setupUI() {
  $('#langBtn').addEventListener('click', () => { state.lang = state.lang === 'en' ? 'zh' : 'en'; applyLang(); });
  expandDirectory(!narrow());
  $('#dirToggle').onclick = () => expandDirectory($('#dirToggle').getAttribute('aria-expanded') !== 'true');
  canvas.addEventListener('pointerdown', () => { if (controls.enabled && narrow()) expandDirectory(false); });
  matchMedia('(max-width: 1000px), (max-height: 580px)').onchange = () => {
    setDock('');
    expandDirectory(!narrow() && !(innerWidth < 1160 && state.sel));
  };
  $('#focusBtn').onclick = () => focusMap(!document.body.classList.contains('focus-map'));
  $('#miniBtn').onclick = () => {
    const hidden = $('#inset').hidden = !$('#inset').hidden;
    $('#miniBtn').setAttribute('aria-pressed',String(!hidden));
    needsRender = true;
  };
  $$('[data-preset]').forEach(b => b.onclick = () => preset(b.dataset.preset));
  $('#shareBtn').onclick = () => {
    $('#shareURL').value = shareLink(state, controls, $('#dateInput').value);
    $('#shareNote').textContent = t(walk.start.name.key === 'walkMyLoc' ? 'privateView' : 'shareText');
    $('#shareDialog').showModal();
    $('#shareURL').select();
  };
  $('#copyBtn').onclick = async () => {
    try {
      await navigator.clipboard.writeText($('#shareURL').value);
      $('#shareDialog').close();
      toast(t('copied'));
    } catch { $('#shareURL').select(); $('#shareNote').textContent = t('copyManually'); }
  };
  $('#shareClose').onclick = () => $('#shareDialog').close();
  $('#season').onchange = e => {
    if (!e.target.value) return;
    const [m,d] = e.target.value.split('-').map(Number);
    state.day = { y:state.day.y, m:m-1, d };
    state.live = false;
    state.minutes = 14 * 60;
    updateSeason();
    updateSun();
    e.target.value = '';
  };
  $('#noonBtn').dataset.time = 720;
  $('#nightBtn').dataset.time = 1320;
  $$('.sun-jump').forEach(b => b.onclick = () => {
    state.live = false;
    state.minutes = Number(b.dataset.time);
    updateSun();
  });
  const counts = new Map();
  for (const {year} of data.info) if (year >= 1962) counts.set(year, (counts.get(year) || 0) + 1);
  for (const [year,count] of counts) {
    const tick = document.createElement('i');
    tick.style.left = (year - 1962) * 100 / 64 + '%';
    tick.style.height = Math.min(18, 3 + 3 * count) + 'px';
    $('#eraTicks').append(tick);
  }
  // panels sit above the dock, whatever height it wraps to
  new ResizeObserver(() => document.documentElement.style.setProperty('--dock-h', `${$('#dock').offsetHeight}px`)).observe($('#dock'));
  $('#tourBtn').addEventListener('click', startTour);
  $('#tourPrev').addEventListener('click', () => { state.tour.k--; showTourStop(); });
  $('#tourNext').addEventListener('click', () => { state.tour.k++; showTourStop(); });
  $('#tourEnd').addEventListener('click', () => stopTour(true));
  $$('#modes button').forEach((b) => b.addEventListener('click', () => { state.mode = b.dataset.mode; applyMode(); }));
  $$('#layers input').forEach((inp) => inp.addEventListener('change', () => {
    state.layers[inp.dataset.layer] = inp.checked;
    applyLayers();
  }));
  $('#zoomIn').addEventListener('click', () => controls.zoomBy(-0.7));
  $('#zoomOut').addEventListener('click', () => controls.zoomBy(0.7));
  $('#northBtn').addEventListener('click', () => controls.flyTo({ yaw: 0 }, 0.8));
  $('#tiltBtn').addEventListener('click', () => controls.flyTo({ pitch: controls.pitch > 1.3 ? 0.66 : 1.55 }, 0.8));
  $('#homeBtn').addEventListener('click', () => { stopTour(false); controls.flyTo(homeView()); });
  $('#timeRange').addEventListener('input', (e) => { state.live = false; state.minutes = +e.target.value; updateSun(); });
  $('#dateInput').addEventListener('change', (e) => {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(e.target.value);
    if (!m || !e.target.validity.valid) { updateSun(); return; }
    state.live = false;
    state.day = { y: +m[1], m: +m[2] - 1, d: +m[3] };
    updateSun();
    updateSeason();
  });
  $('#liveBtn').addEventListener('click', () => { state.live = true; tick(); });
  $('#yearRange').addEventListener('input', (e) => { if (state.playing) togglePlay(); setYear(+e.target.value); });
  $('#playBtn').addEventListener('click', togglePlay);
  $('#todayBtn').addEventListener('click', () => { if (state.playing) togglePlay(); setYear(2026); });
  $('#aboutBtn').addEventListener('click', () => $('#about').showModal());
  $('#aboutClose').addEventListener('click', () => $('#about').close());
  $('#about').addEventListener('click', (e) => { if (e.target.id === 'about') $('#about').close(); });
  $$('.dock-tabs button').forEach((b) => b.addEventListener('click', () => {
    const open = document.body.dataset.dock === b.dataset.tab;
    expandDirectory(false);
    setDock(open ? '' : b.dataset.tab);
  }));
  addEventListener('keydown', (e) => {
    if (live.active() || guides.active() || $('dialog[open]') || e.metaKey || e.ctrlKey || e.altKey || e.target.closest('#search')) return;
    if (e.key !== 'Escape' && e.target.closest('input, textarea, select')) return;
    if (e.key.toLowerCase() === 'f') { focusMap(!document.body.classList.contains('focus-map')); return; }
    if (e.key === '/') { e.preventDefault(); focusMap(false); $('#search').focus(); }
    if (e.key === 'Escape') {
      if (document.body.classList.contains('focus-map')) { focusMap(false); return; }
      if (!$('#preferences').hidden) { showOptions(false); return; }
      if (document.body.dataset.dock) { setDock(''); return; }
      if (document.body.classList.contains('dir-open')) { expandDirectory(false); return; }
      if (state.walk.pick) { state.walk.pick = false; renderWalkbar(); } else if (state.tour) stopTour(true); else select(null);
    }
  });
  setDock('');
  $('#hint').textContent = touch ? t('hintTouch') : t('hint');
  setTimeout(() => $('#hint').classList.add('fade'), 6500);
  applyMode();
  setYear(2026);
  directory.render();
}
function applyLayers() {
  const L = state.layers;
  trees.group.visible = L.trees && !relief.active.value;
  if (outline && state.sel.kind === 'ctx') outline.visible = L.context;
  $('#labels').hidden = !L.labels;
  B.uniforms.uHideCtx.value = L.context ? 0 : 1;
  sky.sun.castShadow = L.shadows;
  needsRender = true;
}

function applyLang() {
  const s = STR[state.lang];
  document.documentElement.lang = state.lang === 'zh' ? 'zh-CN' : 'en';
  document.title = s.pageTitle;
  canvas.setAttribute('aria-label', s.canvasLabel);
  $$('[data-i18n]').forEach((el) => { el.textContent = s[el.dataset.i18n] ?? STR.en[el.dataset.i18n]; });
  $$('[data-i18n-title]').forEach((el) => { el.title = s[el.dataset.i18nTitle]; el.setAttribute('aria-label', s[el.dataset.i18nTitle]); });
  $$('[data-i18n-ph]').forEach((el) => { el.placeholder = s[el.dataset.i18nPh]; el.setAttribute('aria-label', el.placeholder); });
  const lb = $('#langBtn');
  lb.textContent = s.langBtn;
  lb.lang = state.lang === 'zh' ? 'en' : 'zh-CN';
  lb.title = s.langLabel;
  lb.setAttribute('aria-label', s.langLabel);
  $('#aboutText').innerHTML = s.aboutBody.map((p) => `<p>${p}</p>`).join('');
  $('#credits').textContent = s.credits;
  if (!data) return;
  $('#sources').innerHTML = data.sources.map(([name, url]) => `<li><a href="${esc(url)}" target="_blank" rel="noopener">${esc(name)}</a></li>`).join('')
    + '<li><a href="guides/LICENSE.txt" target="_blank" rel="noopener">Microsoft Rocketbox / Avatar Studio (MIT)</a></li>'
    + `<li>OpenStreetMap: ${esc(data.osm.slice(0, 10))}</li>`;
  $('#hint').textContent = touch ? s.hintTouch : s.hint;
  $('#playBtn').textContent = state.playing ? s.pause : s.play;
  renderWalkbar();
  if (walk.route) $('#pinEndTime').textContent = `🚶 ${fmtDur(walk.route.time)}`;
  labels.setLang(state.lang);
  guides?.updateText();
  live?.updateText();
  directory.render();
  renderCard();
  renderLegend();
  renderWeather();
  renderClock();
  setYear(state.year);
  updateSun();
  if (state.tour) $('#tourStep').textContent = t('tourOf', { i: state.tour.k + 1, n: state.tour.ids.length });
  needsRender = true;
}

// ---------------------------------------------------------------- frame loop
let W = innerWidth, H = innerHeight;
function onResize() {
  W = innerWidth; H = innerHeight;
  renderer.setSize(W, H, false);
  camera.aspect = W / H;
  camera.updateProjectionMatrix();
  if (controls.viewName === 'route') requestAnimationFrame(() => {
    if (controls.viewName === 'route' && !$('#card').hidden) fitRoute(.25);
  });
  needsRender = true;
}
let last = performance.now();
const kinds = { building: true, area: true, road: true, water: true, poi: true };
// panels the labels should not slide under
const BLOCKERS = ['.brand', '.top-right', '#dir', '#card', '#dock', '.mapctl', '#legend', '#tourBar', '#walkbar', '#preferences', '#presets', '#inset', '#pinStart', '.pe-bubble'];
function blockers() {
  const out = [];
  for (const sel of BLOCKERS) {
    const el = $(sel);
    if (!el || el.hidden) continue;
    const r = el.getBoundingClientRect();
    if (r.width && r.height) out.push([r.left, r.top, r.right, r.bottom]);
  }
  return out;
}
// Smooth motion matters more than pixel density: if rendering cannot keep up while the view is
// moving, step the resolution down (never back up in the same session, to avoid see-sawing).
const perf = { n: 0, sum: 0, prev: 0, ratio: 0 };
function adaptResolution(now, moving) {
  if (!moving) { perf.prev = 0; return; }
  if (perf.prev) {
    const ms = now - perf.prev;
    if (ms < 250) { perf.sum += ms; perf.n++; }
  }
  perf.prev = now;
  if (perf.n < 40) return;
  const avg = perf.sum / perf.n;
  perf.n = 0; perf.sum = 0;
  const pr = renderer.getPixelRatio();
  if (avg > 26 && pr > 0.76) {
    renderer.setPixelRatio(Math.max(0.75, pr - 0.25));
    renderer.setSize(W, H, false);
  }
}
function refreshLabels() {
  if (!state.layers.labels || document.body.classList.contains('focus-map') || guides?.active() || live?.active()) return;
  labels.update(camera, controls.dist, W, H, kinds, blockers());
}
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (visits.update(dt)) return;
  const online = live.active();
  const outing = online || guides.active();
  if (loadFurniture && (outing || controls.dist<155)) loadFurniture();
  if (streetFurniture) streetFurniture.visible=outing || (!state.timeline && controls.dist<260);
  let moved = outing ? false : controls.update(dt);
  if (state.playing) {
    const y = 1962 + ((now - playStart) / 16000) * 64;
    if (y >= 2026) { setYear(2026); togglePlay(); } else setYear(y, true);
    $('#yearRange').value = String(Math.round(state.year));
    moved = true;
  }
  const actorChanged = online ? live.update(now,dt) : guides.update(now, dt);
  if (moved || needsRender || outing) {
    const nearPlaza=state.layers.context && state.mode==='real' && !state.timeline &&
      Math.hypot(camera.position.x+730,camera.position.z+572)<320;
    if(nearPlaza && !storefronts) {
      storefronts=mapShopfronts(T);
      scene.add(storefronts);
    }
    if(storefronts) storefronts.visible=nearPlaza;
    if (streetFurniture?.visible) clearView(camera.position,controls.target,controls.dist<32);
    needsRender = false;
    kinds.poi = state.layers.pois;
    sky.follow(camera, controls.target, controls.dist);
    trees.updateLOD(camera.position);
    scene.fog.near = controls.dist * 1.6 + 2500;
    scene.fog.far = controls.dist * 5 + 9000;
    if (!outing) drawOverview(controls,state);
    $('#compass').style.transform = `rotate(${-controls.yaw}rad)`;
    // keep the route a readable width at any zoom
    if (!outing && walk.route?.dist > .1 && Math.abs(Math.log(routeWidthFor(controls.dist) / routeWidth)) > 0.3) drawRoute();
    if (walk.iso) iso.setWidth(controls.dist);
    placePins();
    refreshLabels();
    // the button names the view it switches to
    const tiltTo = controls.pitch > 1.3 ? '3D' : '2D';
    if (tiltBtn.textContent !== tiltTo) tiltBtn.textContent = tiltTo;
    renderer.render(scene, camera);
    if (window.twin) window.twin.frames++;
  } else if (actorChanged) renderer.render(scene, camera);
  adaptResolution(now, moved || outing);
}

main().catch((err) => {
  console.error(err);
  loadEl.classList.remove('done');
  loadEl.classList.add('error');
  $('#loadMsg').textContent = t('loadError', { m: err.message });
});
