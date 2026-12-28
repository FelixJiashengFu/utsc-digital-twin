// Pure dataset and routing checks, no GPU or external services required.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { catalogue } from '../src/directory.js';
import { WalkNet, STEPS } from '../src/routing.js';
import { elevationProfile } from '../src/profile.js';
import { readLink } from '../src/share.js';

const data = JSON.parse(readFileSync(new URL('../data/campus.json', import.meta.url)));
const places = catalogue(data);
const buildings = data.info.filter(b => b.en && b.en !== 'Shelter');
assert.equal(places.size, buildings.length + data.pois.length + 1 + data.labels.filter(l => l.t !== 'road' && l.en).length);
for (const p of places.values()) {
  assert.ok(p.tag.en && p.tag.zh && p.en);
  const hash = '#' + new URLSearchParams({ to:p.id });
  assert.equal(readLink(hash, places, data.bounds).dest, p);
}
assert.equal(readLink('#ic', places, data.bounds).dest.code, 'IC');
assert.deepEqual(readLink('#%ff', places, data.bounds), {});
const invalid = readLink('#to=9999,0&from=NaN,0&view=0,0,0,NaN,0,0&date=2026-02-30&time=0', places, data.bounds);
for (const key of ['dest','start','view','date']) assert.equal(invalid[key], undefined);
assert.equal(elevationProfile([[0,0,1],[0,0,1]]), null);
assert.deepEqual(elevationProfile([[0,0,10],[4,0,18],[4,6,12]]).at(.7), {distance:7,point:[4,3,15]});

// A direct staircase, a detour and an isolated island. Tests partial edges,
// both shared endpoints and the case where no legal route exists.
const small = new WalkNet({walk:{
  nodes: [0,0,0, 100,0,10, 0,100,0, -100,0,-10, 100,100,0, 100,0,0],
  edges: [[0,1,STEPS], [1,2,0], [2,3,0], [3,0,0], [4,5,0]]
}});
const start = small.snap(0,0), end = small.snap(10,0), mid = small.snap(5,0);
assert.equal(small.path(small.tree(start),end).flags, STEPS);
const avoid = small.tree(start,0,STEPS);
assert.equal(small.path(avoid,end).dist,30);
assert.equal(small.path(avoid,end).flags,0);
assert.equal(small.path(avoid,mid),null);
assert.equal(small.path(small.tree(mid,0,STEPS),start),null);
assert.equal(small.path(avoid,small.snap(15,20)),null);
assert.equal(small.snap(500,500,1),null);

const net = new WalkNet(data);
const bus = net.snap(data.walkStart.x,data.walkStart.y);
const normal = net.tree(bus), restricted = net.tree(bus,0,STEPS);
let total = 0, blocked = 0, changed = 0;
for (const p of places.values()) {
  let target;
  if (p.kind === 'point') target = net.snap(p.x,p.y);
  else {
    const {o} = data.buildings.find(b=>b.i === p.info);
    const outer = [];
    let x=0, y=0;
    for (let i=0; i<o.length; i+=2) outer.push([(x+=o[i])/10,(y+=o[i+1])/10]);
    target = net.snapFootprint(outer);
  }
  assert.ok(target,p.en);
  const route = net.path(normal,target);
  assert.ok(route,p.en);
  const alt = net.path(restricted,target);
  if (!alt) blocked++;
  else {
    assert.equal(alt.flags & STEPS,0);
    assert.ok(alt.time >= route.time - 1e-6);
    if (route.flags & STEPS) changed++;
  }
  for (const r of [route,alt].filter(Boolean)) {
    const length = r.pts.reduce((sum,v,i,a)=> i ? sum + Math.hypot(v[0]-a[i-1][0],v[1]-a[i-1][1]) : 0,0);
    assert.ok(Math.abs(length - r.dist) < 1e-6,p.en);
    assert.ok(Math.abs(r.up - r.down - target.z + bus.z) < 1e-6,p.en);
    total++;
  }
}
assert.ok(changed > 0);
// Cross-check the actual overlay interpolation against point queries in both
// directions, including the start edge where the slope is asymmetric.
for (const tree of [normal,small.tree(mid)]) {
  const n = tree === normal ? net : small;
  for (const [k,e] of n.edges.entries()) {
    for (let i=0; i<e.m-1; i++) for (const t of [.1,.8]) {
      const overlay = n.edgeTime(tree,e,i,t), query = n.query(tree,{e:k,i,t}).time;
      if (!Number.isFinite(query)) assert.equal(overlay,Infinity);
      else assert.ok(Math.abs(overlay - query)<1e-6);
    }
  }
}
console.log(`PASS · ${places.size} destinations · ${total} paths checked · ${changed} detours · ${blocked} unreachable without mapped stairs · ${net.edges.length} edges`);
