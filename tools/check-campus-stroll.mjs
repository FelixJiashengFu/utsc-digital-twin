// Offline regression of the room and browser's shared free-walk clock.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {strollAt,nextStrollHub} from '../src/campus-stroll.js';
import {WalkNet} from '../src/routing.js';
import {outdoorNet} from '../src/escort-path.js';
import {homePose,liveBuildings} from '../src/live-paths.js';
import {createRoom,LIVE_COLORS,LIVE_LIMIT} from '../src/live-protocol.js';

const ids=['mei','marcus','olivia','nora','eli','iris'];
const data=JSON.parse(readFileSync(new URL('../data/campus.json',import.meta.url)));
function decode(coords) {
  let x=0,y=0;
  const points=[];
  for(let i=0;i<coords.length;i+=2) points.push([(x+=coords[i])/10,(y+=coords[i+1])/10]);
  return points;
}
const recs=data.buildings.filter(b=>!b.skip).map(b=>({outer:decode(b.o),holes:(b.h||[]).map(decode)}));
const network=outdoorNet(new WalkNet(data),recs);
const codes=new Set(liveBuildings.map(b=>b.code).filter(Boolean));
const hub={x:-14.7,y:-30.7};
const gap=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);

// Check the walking lanes beside the graph centreline against the actual
// walls in the plaza. All other positions must be on the outdoor graph.
const walls=recs.map(b=>b.outer).filter(r=>r.some(([x,y])=>gap({x,y},hub)<35));
function plazaClear({x,y}) {
  for(const wall of walls) {
    let inside=false;
    for(let i=0,j=wall.length-1;i<wall.length;j=i++) {
      const [a,b]=wall[j],[u,v]=wall[i], dx=u-a,dy=v-b;
      if((b>y)!==(v>y) && x<a+(y-b)*dx/dy) inside=!inside;
      const f=Math.min(1,Math.max(0,((x-a)*dx+(y-b)*dy)/(dx*dx+dy*dy||1)));
      if((x-a-f*dx)**2+(y-b-f*dy)**2<.8**2) return false;
    }
    if(inside) return false;
  }
  return true;
}

const guests=[];
let serial=0;
const room=createRoom({id:()=>String(++serial)});
for(let i=0;i<LIVE_LIMIT;i++) {
  const peer={send(raw){const m=JSON.parse(raw);if(m.type==='welcome') guests.push(m.self);}};
  room.connect(peer);
  room.message(peer,JSON.stringify({type:'join',name:'Visitor '+i,avatar:'mei',color:LIVE_COLORS[0]}));
}
assert.equal(guests.length,LIVE_LIMIT);
assert.equal(strollAt('__proto__',20),null);
assert.equal(nextStrollHub('constructor',0),null);
for(const id of ids.slice(0,3)) {
  for(const t of [-1,0,8]) assert.deepEqual(strollAt(id,t),{...homePose(id),area:'SL',encounter:null});
  assert.ok(strollAt(id,18).walking);
}
assert.notDeepEqual(strollAt('mei',120,0),strollAt('mei',120,1));
const first=strollAt('nora',12).encounter;
assert.ok(first.partner==='eli' && first.since===12 && first.until===24);
assert.ok(gap(strollAt('nora',9),strollAt('eli',9))>5);

let samples=0;
const conversations=new Map(), sites=new Set(), speakers=new Set();
function check(start,duration,seed) {
  let previous;
  for(let t=start;t<start+duration;t+=.25) {
    const poses=ids.map(id=>strollAt(id,t,seed));
    assert.ok(poses.some(p=>gap(p,hub)<10),'Student Centre empty at '+t);
    for(const [i,p] of poses.entries()) {
      const id=ids[i];
      assert.ok(Number.isFinite(p.x+p.y+p.yaw+p.distance) && codes.has(p.area));
      if(previous) {
        const step=p.distance-previous[i].distance;
        assert.ok(step>=-1e-7 && step<=.45 && gap(previous[i],p)<=step+1e-7,id+' discontinuity '+t);
      }
      if(gap(p,hub)<=14) {
        assert.ok(plazaClear(p),id+' near wall at '+t);
        for(const guest of guests) assert.ok(gap(p,guest)>.70,id+' guest overlap at '+t);
        assert.ok(network.snap(p.x,p.y,2.7));
      } else assert.ok(network.snap(p.x,p.y,.02),id+' off path '+t+' '+p.x+' '+p.y);
      for(let j=0;j<i;j++) assert.ok(gap(poses[j],p)>.75,id+' overlap with '+ids[j]+' at '+t);
      samples++;
      if(!p.encounter) continue;
      const {partner,key,since,until}=p.encounter;
      const q=poses[ids.indexOf(partner)];
      assert.ok(q.encounter?.key===key && q.encounter.partner===id && p.area===q.area);
      assert.ok(!p.walking && t>=since && t<until && Math.abs(until-since-12)<1e-8,id+' timing at '+t);
      assert.ok(gap(p,q)>1.3 && gap(p,q)<2.6);
      assert.ok(Math.cos(p.yaw-Math.atan2(q.x-p.x,p.y-q.y))>.99999);
      if(!conversations.has(key)) {
        const first=strollAt(id,since,seed), last=strollAt(id,until-.001,seed);
        assert.ok(first.encounter?.key===key && !first.walking && gap(first,last)<1e-7);
        assert.equal(strollAt(id,until,seed).encounter,null);
        conversations.set(key,since);
      }
      assert.equal(conversations.get(key),since);
      sites.add(p.area); speakers.add(id);
    }
    previous=poses;
  }
}
check(0,3600,0);
check(5*86400,240,'another-room');
for(const code of ['AC','BV','IC','EV','SL','SW','HL']) assert.ok(sites.has(code),code);
assert.equal(speakers.size,6);

for(const id of ids) for(const t of [0,16.1,110.3,251.7,3*86400+137,601.15]) {
  const saved=strollAt(id,t,734);
  const next=nextStrollHub(id,t,734);
  assert.ok(next>=t && next<t+900);
  assert.ok(gap(strollAt(id,next,734),hub)<3.51);
  for(let s=t;s<next-.001;s+=.5) assert.ok(gap(strollAt(id,s,734),hub)>3.49);
  assert.deepEqual(strollAt(id,t,734),saved);
}
console.log('PASS · '+samples+' idle poses · '+conversations.size+' encounters at '+sites.size+' places · '+guests.length+' arrival slots');
