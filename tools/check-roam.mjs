// Accelerated, deterministic simulation on the same outdoor paths as the viewer.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { WalkNet } from '../src/routing.js';
import { guides } from '../src/guidebook.js';
import { outdoorNet, escortPath, sampleWalk } from '../src/escort-path.js';
import { createRoam } from '../src/guide-roam.js';

const data = JSON.parse(readFileSync(new URL('../data/campus.json',import.meta.url)));
function decode(line) {
  let x=0,y=0;
  const points=[];
  for (let k=0;k<line.length;k+=2) points.push([(x+=line[k])/10,(y+=line[k+1])/10]);
  return points;
}
const buildings = data.buildings.map(b => ({
  info:b.i, outer:decode(b.o), holes:(b.h||[]).map(decode), skip:!!b.skip,
}));
const raw = new WalkNet(data);
const net = outdoorNet(raw,buildings);
let seed = 3;
const sim = createRoam(guides,net,()=> (seed = seed*16807%2147483647)/2147483647);
const {people} = sim;
const xy = () => people.map(p=>[p.x,p.y]);
const gap = (a,b) => Math.hypot(a.x-b.x,a.y-b.y);
const speakers = () => people.filter(p=>p.mode==='talk');

assert.deepEqual(xy(),guides.map(g=>g.xy));
const baseline = structuredClone(people);
for (const dt of [0,-1,Infinity,NaN]) sim.step(dt);
assert.deepEqual(people,baseline);

let firstTime = null;
const pairs = new Set();
for (let t=1;t<=7200;t++) {
  const previous = people.map(({x,y,distance})=>({x,y,distance}));
  sim.step(1);
  assert.equal(sim.gathered,false);
  for (const [i,p] of people.entries()) {
    assert.ok(Number.isFinite(p.yaw));
    assert.ok(net.snap(p.x,p.y,.001),'remains on an outdoor path');
    assert.ok(gap(p,previous[i]) <= p.distance - previous[i].distance + 1e-5);
    assert.ok(p.distance-previous[i].distance <= 1.5);
    assert.ok(gap(p,people[(i+1)%people.length])>1.2,'no overlap');
  }
  assert.ok(speakers().length<=1);
  for (const speaker of speakers()) {
    firstTime ??= t;
    const listener = people.find(p=>p.guide.id===speaker.partner);
    assert.equal(listener.mode,'listen');
    assert.equal(listener.partner,speaker.guide.id);
    assert.equal(listener.line,null);
    assert.ok(speaker.line.zh && speaker.line.en && gap(speaker,listener)<1.7);
    pairs.add([speaker.partner,speaker.guide.id].sort().join('/'));
  }
}
assert.ok(firstTime>=160 && firstTime<=170);
assert.equal(pairs.size,3);
assert.ok(people.every(p=>p.distance>7000));
console.log('PASS · 2 simulated hours on outdoor paths, no overlaps, all three pairs exchanged lines');

sim.meet();
const outskirts = xy();
assert.ok(people.every(p=>p.mode==='walk' && !p.line));
sim.step(2.39);
assert.equal(sim.gathered,false);
sim.step(.01);
assert.ok(sim.gathered);
const seats = xy();
const heard = new Set();
for (let turn=0;turn<24;turn++) {
  sim.step(.8);
  assert.equal(speakers().length,1);
  assert.equal(people.filter(p=>p.mode==='listen').length,2);
  const [speaker] = speakers();
  heard.add(speaker.guide.id);
  for (const [i,p] of people.entries()) {
    assert.ok(net.snap(p.x,p.y,.001));
    assert.ok(Math.hypot(p.x-outskirts[i][0],p.y-outskirts[i][1])>2.8);
    const partner = people.find(t=>t.guide.id===p.partner);
    assert.ok(gap(p,partner)>1.4 && gap(p,partner)<1.9);
    assert.ok(Math.cos(p.yaw-Math.atan2(partner.x-p.x,p.y-partner.y))>.99);
  }
  sim.step(3.6);
}
assert.equal(heard.size,3);
sim.faceSpeaker('olivia',.8);
assert.equal(people[0].partner,'olivia');
assert.equal(people[1].partner,'olivia');
assert.deepEqual(xy(),seats);
sim.reset();
assert.equal(sim.gathered,false);
assert.deepEqual(xy(),seats);
sim.step(3);
assert.ok(people.every(p=>p.mode==='walk' && !p.line && !p.partner));
console.log('PASS · three-path approach, sustained bilingual group chat, live gaze and departure');

const chemistry = buildings.find(b=>data.info[b.info]?.code==='EV');
const route = sampleWalk(escortPath(raw,data.walkStart,chemistry,false,buildings).pts);
for (const progress of [.33,1]) {
  const point = route.at(route.length*progress);
  const previous = xy();
  sim.resumeAt('mei',point.x,point.y);
  assert.ok(gap(people[0],point)<.001);
  assert.deepEqual(xy().slice(1),previous.slice(1));
  sim.step(.3);
  assert.ok(gap(people[0],point)>.1 && gap(people[0],point)<.5,'resume walking at the escort position');
}
console.log('PASS · mid-route and arrival handoff without teleporting to a home location');

// The escort is rendered by the outing controller. On their old path the
// other walker should pass straight through, without speaking or yielding.
const pass = createRoam(guides,net,()=>.5);
pass.step(160);
const [mei,marcus,olivia] = pass.people;
const held = {...mei}, before = [marcus.distance,olivia.distance];
let closest = Infinity;
for (let n=0;n<140;n++) {
  pass.step(.1,n<70 ? 'mei' : undefined);
  closest = Math.min(closest,gap(mei,marcus));
  assert.equal(mei.distance,held.distance);
  assert.equal(gap(mei,held),0);
  assert.ok(pass.people.every(p=>p.partner!=='mei' && !p.line));
}
assert.ok(closest<.1);
assert.ok(marcus.distance-before[0]>18 && olivia.distance-before[1]>15);
const arrival = route.at(route.length);
pass.resumeAt('mei',arrival.x,arrival.y);
assert.ok(gap(mei,arrival)<.001);
pass.step(.25);
assert.ok(mei.distance>held.distance && gap(mei,arrival)<.4);

const interrupt = createRoam(guides,net,()=>.5);
interrupt.step(165,'olivia');
assert.equal(interrupt.people[2].distance,0);
assert.equal(interrupt.people[0].partner,'marcus');
interrupt.step(0,'mei');
assert.ok(interrupt.people.every(p=>!p.partner && !p.line));
assert.equal(interrupt.people[1].mode,'walk');
console.log('PASS · escort handoff suppresses ghost encounters without freezing the other walkers');
