// Determinism, route membership, spawn clearance and timing for live guides.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { WalkNet } from '../src/routing.js';
import { outdoorNet } from '../src/escort-path.js';
import { homePose, liveBuildings, liveTours, makeTrip } from '../src/live-paths.js';
import { createRoom, LIVE_COLORS, LIVE_LIMIT } from '../src/live-protocol.js';
const data=JSON.parse(readFileSync(new URL('../data/campus.json',import.meta.url)));
function decode(line) {
  let x=0,y=0;
  const out=[];
  for (let i=0;i<line.length;i+=2) out.push([(x+=line[i])/10,(y+=line[i+1])/10]);
  return out;
}
const recs=data.buildings.map(b=>({outer:decode(b.o),holes:(b.h||[]).map(decode),skip:!!b.skip}));
const network=outdoorNet(new WalkNet(data),recs);
const hub={x:-14.7,y:-30.7};
const gap=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const guides=['mei','marcus','olivia','nora','eli','iris'];
const homes=guides.map(homePose);
assert.equal(liveBuildings.length,45);
assert.deepEqual(liveBuildings.map(b=>b.id),data.info.filter(b=>b.en && b.en!=='Shelter').map(b=>b.id));
assert.equal(liveTours.length,6);
assert.deepEqual(liveTours.map(t=>t.guide),guides);
for (const b of liveBuildings) {
  const source=data.info.find(p=>p.id===b.id);
  assert.equal(b.en,source.en);
  assert.equal(b.code,source.code || '');
  assert.ok(b.zh && b.note.en && b.note.zh);
}

// Get actual spawn positions from isolated in-memory protocol clients.
let serial=0;
const room=createRoom({id:()=>String(++serial)});
const arrivals=[];
for (let i=0;i<LIVE_LIMIT;i++) {
  const peer={send(raw){const m=JSON.parse(raw);if(m.type==='welcome') arrivals.push(m.self);}};
  room.connect(peer);
  room.message(peer,JSON.stringify({type:'join',name:'visitor '+i,avatar:'mei',color:LIVE_COLORS[0]}));
}
assert.equal(arrivals.length,LIVE_LIMIT);
const front=arrivals[0];
assert.ok(gap(homes[0],front)>2.8 && gap(homes[0],front)<3.3);
for (const h of homes) {
  assert.equal(h.walking,false);
  assert.equal(h.distance,0);
  const bearing=Math.atan2(front.x-h.x,h.y-front.y);
  assert.ok(Math.cos(bearing-h.yaw)>.999);
  for (const p of [...homes,...arrivals]) if (p!==h) assert.ok(gap(p,h)>1.3);
}

for (const value of [null,undefined,'constructor','__proto__','toString',{},['mei'],true,1,'','MEI','EV',' '.repeat(400)]) {
  assert.equal(homePose(value),null);
  assert.equal(makeTrip(value,'north'),null);
  assert.equal(makeTrip('mei',value),null);
}
for (const t of liveTours) for (const id of guides) if (id!==t.guide) assert.equal(makeTrip(id,t.id),null);

let tested=0,points=0;
function verify(id,destination,stops) {
  const trip=makeTrip(id,destination);
  assert.equal(trip,makeTrip(id,destination));
  assert.ok(trip.name.en && trip.name.zh);
  const home=homePose(id);
  assert.deepEqual(trip.at(0),home);
  assert.deepEqual(trip.at(5.99),home);
  assert.deepEqual(trip.at(trip.duration+1),{...home,distance:trip.length});
  assert.deepEqual(trip.atDistance(-10),home);
  assert.deepEqual(trip.atDistance(trip.length+1),{...home,distance:trip.length});
  assert.deepEqual(trip.stops.map(s=>s.id),stops);
  const speed=trip.length/(trip.duration-6-12*stops.length);
  assert.ok(speed>=1.65 && speed<=1.8);
  for (const stop of trip.stops) {
    assert.ok(stop.name.en && stop.name.zh && stop.note.en && stop.note.zh);
    assert.ok(Math.abs(stop.until-stop.at-12)<1e-8);
    const pose=trip.at(stop.at), later=trip.at(stop.until-.01);
    assert.ok(!pose.walking && !later.walking && trip.at(stop.until+.01).walking);
    assert.equal(pose.distance,stop.distance);
    assert.equal(later.distance,stop.distance);
    assert.ok(gap(pose,later)<1e-8);
    assert.ok(Math.cos(trip.at(stop.at+2).yaw-pose.yaw)<-.999,'turn toward followers');
    assert.ok(Math.cos(trip.at(stop.until).yaw-later.yaw)>.999,'face the next leg before departure');
    const b=liveBuildings.find(b=>b.id===stop.id);
    const record=data.info.findIndex(s=>s.id===b.id);
    const outer=recs[data.buildings.findIndex(r=>r.i===record)].outer;
    assert.ok(outer.some(([x,y])=>Math.hypot(x-pose.x,y-pose.y)<50),b.en);
  }
  let last=trip.at(0);
  const approach=gap(home,hub);
  for (let seconds=.25;seconds<trip.duration;seconds+=.25) {
    const p=trip.at(seconds), q=trip.atDistance(p.distance);
    assert.ok([p.x,p.y,p.yaw,p.distance,q.yaw].every(Number.isFinite));
    assert.ok(p.distance>=last.distance && p.distance-last.distance<=speed*.25+1e-8);
    assert.ok(gap(last,p)<=speed*.25+1e-7);
    assert.ok(gap(p,q)<1e-7);
    // The first and last few metres join the roadside waiting position
    // to the exact graph node. Every other sample must lie on a clear path.
    if (p.distance>=approach && trip.length-p.distance>=approach) {
      assert.ok(network.snap(p.x,p.y,.01),id+' '+destination+' off network at '+seconds);
    } else {
      assert.ok(gap(p,hub)<=approach+1e-7);
    }
    points++;
    last=p;
  }
  assert.deepEqual(trip.at(8),makeTrip(id,destination).at(8));
  tested++;
}
for (const {id,guide,stops} of liveTours) verify(guide,id,stops);
for (const g of guides) for (const b of liveBuildings) verify(g,b.id,[b.id]);
console.log('PASS · '+tested+' live walks, '+points+' timed poses, 45 buildings, '+LIVE_LIMIT+' arrival clearances');
