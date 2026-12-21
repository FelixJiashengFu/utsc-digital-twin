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

// Short spurs to known outdoor benches leave the path centreline. Test
// their walls and neighbouring planters, lamps and cycle racks explicitly.
const benches=[
  {x:-21.56,y:-31.15,yaw:62,people:['nora','eli'],radius:1.8},
  {x:-17.02,y:-39.99,yaw:165,people:['marcus','mei'],radius:2.8},
  {x:46.39,y:-130.73,yaw:-116,people:['iris','olivia'],radius:3.7},
];
const fixtures=[
  [-19.94,-30.89,43,.47,.40],[-23.42,-32.72,54,.61,.34],
  [-14.93,-40.2,-162,.47,.40],[-18.62,-39.22,0,0,.23],[45,-132.37,0,0,.23],
].map(([x,y,yaw,half,r])=>{
  const u=Math.cos(yaw*Math.PI/180),v=Math.sin(yaw*Math.PI/180);
  return p=>{
    const s=Math.max(-half,Math.min(half,(p.x-x)*u+(p.y-y)*v));
    return Math.hypot(x+s*u-p.x,y+s*v-p.y)-r;
  };
});
const walls=recs.map(b=>b.outer).filter(r=>r.some(([x,y])=>gap({x,y},hub)<35 || gap({x,y},benches[2])<35));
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
const conversations=new Map(), sites=new Set(), speakers=new Set(), seated=new Set();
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
      const bench=benches.find(b=>b.people.includes(id) && gap(p,b)<b.radius);
      if(bench) {
        assert.ok(plazaClear(p),id+' bench near wall at '+t);
        assert.ok(fixtures.every(clear=>clear(p)>.3),id+' furniture collision at '+t);
      }
      if(p.seat) {
        const {x,y,offset,yaw,seatHeight}=p.seat;
        const location=benches.find(b=>b.x===x && b.y===y && b.people.includes(id));
        assert.ok(location && seatHeight===.448 && Math.abs(offset)===.45);
        assert.ok(Math.abs(yaw-location.yaw*Math.PI/180)<1e-8);
        assert.ok(p.benchBlend>0 && p.benchBlend<=1);
        if(p.pose==='sit') {
          assert.ok(p.benchBlend===1 && !p.walking && p.weight>=0 && p.weight<=1);
          const u=Math.cos(yaw),v=Math.sin(yaw);
          assert.ok(gap(p,{x:x+offset*u+.4*v,y:y+offset*v-.4*u})<1e-7);
          assert.ok(Math.abs(p.yaw-yaw)<1e-7);
        }
      }
      if(previous) {
        assert.ok(Math.abs((p.benchBlend||0)-(previous[i].benchBlend||0))<.26);
        assert.ok(Math.abs((p.weight||0)-(previous[i].weight||0))<.17);
      }
      if(gap(p,hub)<=14) {
        assert.ok(plazaClear(p),id+' near wall at '+t);
        for(const guest of guests) assert.ok(gap(p,guest)>.70,id+' guest overlap at '+t);
        assert.ok(bench || network.snap(p.x,p.y,2.7));
      } else assert.ok(bench || network.snap(p.x,p.y,.02),id+' off path '+t+' '+p.x+' '+p.y);
      for(let j=0;j<i;j++) assert.ok(gap(poses[j],p)>.75,id+' overlap with '+ids[j]+' at '+t);
      samples++;
      if(!p.encounter) continue;
      const {partner,key,since,until}=p.encounter;
      const q=poses[ids.indexOf(partner)];
      assert.ok(q.encounter?.key===key && q.encounter.partner===id && p.area===q.area);
      assert.ok(!p.walking && t>=since && t<until && Math.abs(until-since-12)<1e-8,id+' timing at '+t);
      if(p.pose==='sit') {
        assert.ok(bench && q.pose==='sit' && p.weight===1 && q.weight===1);
        assert.ok(p.look*p.seat.offset<-.32 && Math.abs(p.look+q.look)<1e-7);
        assert.ok(Math.abs(gap(p,q)-.90)<1e-7);
        if(!seated.has(id)) {
          const lowering=Array.from({length:80},(_,j)=>strollAt(id,since-(j+1)/4,seed));
          assert.ok(lowering.some(s=>s.weight>0 && s.weight<1));
          assert.ok(lowering.some(s=>s.walking && s.benchBlend>0));
          assert.ok(!strollAt(id,until+8,seed).seat);
          const reconnect=nextStrollHub(id,since,seed);
          assert.ok(reconnect>until && gap(strollAt(id,reconnect,seed),hub)<3.51);
        }
        seated.add(id);
      } else {
        assert.ok(gap(p,q)>1.3 && gap(p,q)<2.6);
        assert.ok(Math.cos(p.yaw-Math.atan2(q.x-p.x,p.y-q.y))>.99999);
      }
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
assert.equal(seated.size,6);

for(const id of ids) for(const t of [0,16.1,110.3,251.7,3*86400+137,601.15]) {
  const saved=strollAt(id,t,734);
  const next=nextStrollHub(id,t,734);
  assert.ok(next>=t && next<t+900);
  assert.ok(gap(strollAt(id,next,734),hub)<3.51);
  for(let s=t;s<next-.001;s+=.5) assert.ok(gap(strollAt(id,s,734),hub)>3.49);
  assert.deepEqual(strollAt(id,t,734),saved);
}
console.log('PASS · '+samples+' idle poses · '+conversations.size+' encounters at '+sites.size+' places · '+seated.size+' walkers on 3 benches · '+guests.length+' arrival slots');
