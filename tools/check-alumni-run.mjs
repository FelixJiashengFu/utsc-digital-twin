// Offline timing, lane clearance and overtaking checks for a packed fun run.
import assert from 'node:assert/strict';
import {activityPose,assignRunSlot,capacity,loop,raceSpeed,raceStats,residentAt,
  surgeDuration,surgeSpeed,surgeWait} from '../src/festival-motion.js';
import {festivalSite} from '../src/festival-site.js';

const epoch=1880000000000, batch=epoch+7000;
const {arch}=festivalSite;
const gap=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const close=(x,y,eps=.00001)=>assert.ok(Math.abs(x-y)<eps,x+' vs '+y);
const pose=(a,t,friend=false)=>activityPose(a,t,epoch,[],friend);
const side=p=>(p.x-arch.x)*Math.cos(arch.yaw)+(p.y-arch.y)*Math.sin(arch.yaw);
const forward=p=>(p.x-arch.x)*Math.sin(arch.yaw)-(p.y-arch.y)*Math.cos(arch.yaw);
const lapMs=1000*loop.length/raceSpeed;
const solo=slot=>({id:'visitor-'+slot,kind:'run',slot,start:epoch,batch});
function start(rows,slot,mate=null,stamp=epoch) {
  const waveSlot=assignRunSlot(rows,batch,mate,slot,stamp);
  assert.ok(Number.isInteger(waveSlot) && waveSlot>=0 && waveSlot<24);
  const entry={...solo(slot),waveSlot,start:stamp,late:stamp>batch+500};
  if(mate) Object.assign(entry,{mate,plus:slot+1});
  rows.push(entry);
  return entry;
}

const a=solo(0);
for(const slot of [0,1,2,5,12,21]) {
  const s=solo(slot);
  const {start:stamp}=raceStats(s,epoch);
  assert.equal(raceStats(s,stamp).distance,0);
  assert.equal(raceStats(s,stamp-1).finish,false);
  close(forward(pose(s,stamp)),0);
  assert.ok(forward(pose(s,stamp-100))<0);
  assert.ok(forward(pose(s,stamp+100))>0);
  const finish=stamp+lapMs;
  assert.equal(raceStats(s,finish-1).finish,false);
  assert.equal(raceStats(s,finish+1).finish,true);
  close(forward(pose(s,finish)),0,.00001);
  close(raceStats(s,finish+10000).seconds,loop.length/raceSpeed);
  assert.ok(forward(pose(s,finish+100))>0);
}

// Solve for a crossing in the middle of a burst. Later snapshots must
// retain exactly that time, even after the boost would normally run out.
for(const remaining of [.02,.25,.8,1.45,2.4,4.6]) {
  const boosted={...a,boost:batch+lapMs-remaining*1000};
  const gainTime=Math.min(surgeDuration,remaining*raceSpeed/(raceSpeed+surgeSpeed));
  const seconds=(loop.length-surgeSpeed*gainTime)/raceSpeed;
  const finish=batch+1000*seconds;
  assert.ok(!raceStats(boosted,finish-1).finish);
  assert.ok(raceStats(boosted,finish+1).finish);
  close(raceStats(boosted,finish+1).seconds,seconds);
  close(raceStats(boosted,finish+60000).seconds,seconds);
  close(forward(pose(boosted,finish)),0,.00001);
}

let closest=Infinity, frames=0;
const parked=Array.from({length:capacity.run},(_,slot)=>pose(solo(slot),batch+100000));
function checkRun(boost) {
  const rows=[];
  for(let slot=0;slot<capacity.run;slot++) start(rows,slot);
  const captain=rows.length;
  assert.equal(new Set(rows.map(a=>a.waveSlot)).size,capacity.run);
  const finishes=new Map();
  let last;
  for(let t=epoch;t<=epoch+98000;t+=50) {
    const crowd=rows.map(row=>{
      const state=raceStats(row,t);
      if(!state.finish && !state.countdown && !state.cooldown && boost(row.slot,t,state)) {
        row.extra=(row.extra||0)+(row.boost?surgeSpeed*surgeDuration:0);
        row.boost=t;
        close(raceStats(row,t).distance,state.distance);
        assert.equal(raceStats(row,t).cooldown,surgeWait/1000);
      }
      if(state.finish) {
        if(!finishes.has(row.id)) finishes.set(row.id,state.seconds);
        close(finishes.get(row.id),state.seconds);
      }
      return pose(row,t);
    });
    crowd.push(residentAt('kai',epoch,t,rows));
    for(const [i,p] of crowd.entries()) {
      assert.ok(Number.isFinite(p.x+p.y+p.yaw+p.distance));
      if(last) assert.ok(gap(p,last[i])<.245,'position jumped at '+(t-epoch));
      // RaceArch in campus-festival.glb has a 3.484 m opening and its
      // uprights extend 48 cm on either side of the timing line.
      if(Math.abs(forward(p))<.82 && Math.abs(side(p))<3.05) assert.ok(Math.abs(side(p))<1.39,'arch support clearance');
      for(let j=0;j<i;j++) {
        const d=gap(p,crowd[j]);
        closest=Math.min(closest,d);
        assert.ok(d>.72,'overlap at '+(t-epoch)+' ms between '+i+' and '+j);
      }
      if(i!==captain && p.distance>=loop.length) {
        // Exits must also work when previous finishers are still cheering.
        for(const [j,q] of parked.entries()) if(j!==i) assert.ok(gap(p,q)>.72,'blocked exit '+i+' next to '+j);
      }
    }
    last=crowd;
    frames++;
  }
  assert.equal(finishes.size,capacity.run);
  for(const p of last) assert.ok(!p.walking && p.pose==='cheer' && Math.abs(side(p))>1.5);
}
checkRun(()=>false);
checkRun(()=>true);
checkRun(i=>i%4>=2);
checkRun(i=>i%8>=4);
checkRun((i,t,s)=>((t-epoch)/50+i*13)%23===0 && s.distance>i);

// Late arrivals, paired tickets and a second round with spectators occupying
// the original front row. Slots determine finish areas, waves set clocks.
const entrants=[];
const first=start(entrants,0,'nora');
const second=start(entrants,2);
const late=start(entrants,3,null,batch+23000);
assert.ok(late.late);
close(raceStats(late,late.start).distance,raceStats(second,late.start).distance);
close(gap(pose(first,batch+8000),pose(first,batch+8000,true)),.81);
const repeat=start(entrants.slice(1),0,null,batch+lapMs+10);
assert.ok(repeat.late && !raceStats(repeat,repeat.start).finish);
assert.ok(raceStats(repeat,repeat.start).distance>0);
const next=batch+100000;
const waveSlot=assignRunSlot(entrants,next,'eli',18,next-7000);
const restarted={...solo(18),plus:19,mate:'eli',batch:next,waveSlot};
assert.equal(raceStats(restarted,next-7000).countdown,7);
assert.ok(raceStats(restarted,next+2500).distance>0);
assert.equal(residentAt('kai',epoch,next+2500,[...entrants,restarted]).pose,'jog');
console.log('PASS · '+frames+' race frames · '+capacity.run+' runners and Kai · '+closest.toFixed(2)+' m minimum separation · exact finish and re-entry');
