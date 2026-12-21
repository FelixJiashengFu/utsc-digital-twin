// Test the room clock without a network, browser, timers or model API.
import assert from 'node:assert/strict';
import {createRoom,LIVE_COLORS} from '../src/live-protocol.js';
import {makeTrip,liveBuildings} from '../src/live-paths.js';
import {campusLife} from '../src/campus-life.js';
import {strollAt} from '../src/campus-stroll.js';
import {exchangeAt,passingHello} from '../src/campus-chat.js';
import {castIds} from '../src/campus-people.js';

const epoch=1800000000123;
const seed=epoch%65521;
let now=epoch, serial=0, largest=0;
const gap=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const clock=t=>{now=epoch+t*1000;};
const room=()=>createRoom({now:()=>now,id:()=>'00000000-0000-4000-8000-'+String(++serial).padStart(12,'0')});
const socket=()=>({events:[],send(raw){this.events.push(JSON.parse(raw));},last(){return this.events.at(-1);}});
const send=(r,p,m)=>r.message(p,JSON.stringify(m));
function join(r,index) {
  const peer=socket();
  assert.ok(r.connect(peer));
  assert.ok(send(r,peer,{type:'join',name:'🌱'.repeat(19)+index,major:'🎓'.repeat(40),
    year:'2029',avatar:castIds[index%castIds.length],color:LIVE_COLORS[0]}));
  assert.equal(peer.last().type,'welcome');
  peer.self=peer.last().self;
  return peer;
}
function copy(r,p) {
  const json=JSON.stringify(r.snapshot(p));
  largest=Math.max(largest,Buffer.byteLength(json));
  assert.ok(largest<2048,'WebSocket attachment is '+largest+' bytes');
  return JSON.parse(json);
}
function resume(r,peers) {
  const restored=room();
  for(const p of peers) {
    const attachment=copy(r,p);
    assert.ok(restored.restore(p,attachment));
    assert.deepEqual(copy(restored,p),attachment);
  }
  return restored;
}
function replay(snapshot) {
  const state=campusLife();
  state.restore(snapshot,now);
  assert.equal(state.epoch,epoch);
  return state;
}
const near=guide=>({type:'near',guide});
const meet=id=>({type:'meet',id});
const ev=liveBuildings.find(b=>b.code==='EV').id;
const board=guide=>({type:'tour',guide,destination:ev});

{
  const life=campusLife();
  life.start(epoch);
  const seen=new Set(), pairs=new Set();
  for(let t=0;t<90;t++) for(const id of castIds) {
    const {encounter:event}=life.at(id,epoch+1000*t);
    if(!event || seen.has(event.key)) continue;
    seen.add(event.key);
    pairs.add([id,event.partner].sort().join('-'));
    assert.equal(exchangeAt(id,event.partner,event,event.since-.01,'zh'),null);
    assert.equal(exchangeAt(id,event.partner,event,event.until,'en'),null);
    const speakers=new Set();
    for(let i=0;i<3;i++) {
      const seconds=event.since+i*4+1;
      const zh=exchangeAt(id,event.partner,event,seconds,'zh');
      const en=exchangeAt(event.partner,id,event,seconds,'en');
      assert.match(zh.text,/\p{Script=Han}/u);
      assert.doesNotMatch(en.text,/\p{Script=Han}/u);
      assert.equal(zh.key,en.key);
      assert.equal(zh.speaker,en.speaker);
      assert.equal(zh.turn,i);
      assert.ok(zh.until>seconds && zh.until<=event.until+1e-7);
      speakers.add(zh.speaker);
    }
    assert.deepEqual(speakers,new Set([id,event.partner]));
  }
  assert.equal(pairs.size,3);
  for(const id of castIds) {
    assert.match(passingHello(id,'Ava',now,'zh'),/Ava.*你好/u);
    assert.match(passingHello(id,'Ava',now,'en'),/Hi Ava/);
  }
  console.log('PASS · six speakers, bilingual exchanges and passing greetings');
}

{
  let r=room();
  const a=join(r,0),b=join(r,1),c=join(r,2);
  clock(3);
  assert.equal(send(r,a,near('olivia')),false,'opening welcome');
  clock(9);
  assert.equal(send(r,b,near('nora')),false,'already about to talk to Eli');
  const start=strollAt('olivia',9,seed);
  const revision=r.revision;
  assert.ok(send(r,a,{...near('olivia'),id:b.self.id,yaw:1,at:0}));
  const hello=c.last();
  assert.equal(hello.type,'hello');
  assert.equal(hello.id,a.self.id);
  assert.equal(hello.guide,'olivia');
  assert.equal(hello.at,now);
  assert.equal(hello.yaw,Math.atan2(a.self.x-start.x,start.y-a.self.y));
  assert.deepEqual(a.last(),hello);
  assert.ok(r.revision>revision);
  clock(12);
  r=resume(r,[a,b,c]);
  assert.equal(send(r,a,near('iris')),false,'player cooldown survives hibernation');
  assert.equal(send(r,b,near('olivia')),false,'guide cooldown is shared');
  assert.equal(send(r,c,near('eli')),false,'do not interrupt a conversation');
  const life=replay(copy(r,a).street), paused=life.at('olivia',now);
  assert.ok(paused.greeting && !paused.walking && gap(paused,start)<1e-7);
  assert.ok(Math.cos(paused.yaw-hello.yaw)>.999);
  assert.deepEqual(life.at('olivia',epoch+33000),strollAt('olivia',33,seed));
  clock(20);
  const far=strollAt('iris',20,seed);
  assert.ok(gap(far,b.self)>4.6);
  assert.equal(send(r,b,{...near('iris'),x:far.x+1,y:far.y}),false,'ignore client position');
  clock(22);
  assert.ok(send(r,b,meet('iris')));
  assert.ok(send(r,b,near('iris')));
  clock(37);
  assert.ok(send(r,c,meet('olivia')));
  assert.equal(send(r,c,near('olivia')),false,'within 30 second guide cooldown');
  clock(40);
  assert.ok(send(r,c,meet('olivia')));
  assert.ok(send(r,c,near('olivia')));
  console.log('PASS · authoritative proximity, conversation priority, cooldowns and wave restoration');
}

{
  clock(0);
  let r=room();
  const visitors=castIds.map((_,i)=>join(r,i));
  clock(10);
  for(const [i,p] of visitors.entries()) {
    const guide=castIds[i];
    assert.ok(send(r,p,{type:'ask',guide,text:'EV',lang:'en'}));
    assert.ok(send(r,p,{type:'wave'}));
    assert.ok(send(r,p,meet(guide)));
    const {x,y,yaw}=p.last();
    assert.ok(send(r,p,{type:'move',x,y,yaw,walking:false}));
    assert.ok(send(r,p,board(guide)));
    assert.equal(send(r,p,near(guide)),false,'riding');
  }
  assert.equal(visitors[0].last().walks.length,6);
  clock(32);
  r=resume(r,visitors);
  clock(90);
  const departure=now;
  for(const p of visitors) assert.ok(send(r,p,{type:'unboard'}));
  assert.deepEqual(visitors[0].last().walks,[]);
  const street=visitors[0].last().street;
  assert.equal(street.idle.length,6);
  const life=replay(street);
  for(const [i,p] of visitors.entries()) {
    const id=castIds[i], trip=makeTrip(id,ev);
    const leaving=trip.at(80);
    assert.ok(gap(life.at(id,now),leaving)<.001,'no jump on early departure');
    const returning=life.at(id,now+5000);
    assert.ok(returning.walking && returning.returning);
    assert.ok(gap(returning,trip.atDistance(leaving.distance-1.46*5))<.001);
    assert.ok(send(r,p,near(id)));
  }
  assert.equal(copy(r,visitors[0]).street.waves.length,6);
  clock(94);
  r=resume(r,visitors);
  const restored=replay(copy(r,visitors[0]).street);
  for(const id of castIds) {
    assert.ok(restored.at(id,now).greeting);
    for(const dt of [24,42,130,200,900]) {
      const t=departure+dt*1000;
      assert.deepEqual(restored.at(id,t),life.at(id,t));
    }
    assert.deepEqual(restored.at(id,departure+900000),strollAt(id,990,seed));
  }
  clock(98);
  assert.ok(send(r,visitors[0],board('mei')));
  const stage=visitors[0].last();
  assert.ok(!stage.street.idle.some(([id])=>id==='mei'));
  assert.ok(!stage.street.waves.some(([id])=>id==='mei'));
  assert.equal(stage.walks.length,1);
  clock(990);
  assert.ok(send(r,visitors[0],{type:'unboard'}));
  const settled=copy(r,visitors[0]);
  assert.equal(settled.ride,null);
  assert.deepEqual(settled.street.waves,[]);
  console.log('PASS · six tours, early return, hibernation, rejoining and '+largest+' B largest attachment');
}

{
  // Seed 3 brings Nora within sight of Marcus, outside either scheduled chat.
  now=3;
  const r=room(),a=join(r,0),b=join(r,1);
  const crossing={type:'crossing',a:'marcus',b:'nora',at:0,yaw:6};
  now=28003;
  assert.equal(send(r,a,crossing),false);
  now=57503;
  assert.ok(send(r,a,crossing));
  const event=a.last();
  assert.equal(event.at,now);
  assert.notEqual(event.yaw,6);
  assert.deepEqual(event,b.last());
  assert.equal(send(r,b,crossing),false);
  now+=1000;
  const restored=resume(r,[a,b]);
  const state=campusLife();
  state.restore(copy(restored,a).street,now);
  const first=state.at('marcus',now),second=state.at('nora',now);
  assert.equal(first.encounter.partner,'nora');
  assert.equal(first.encounter.key,second.encounter.key);
  assert.equal(first.walking||second.walking,false);
  assert.ok(Math.cos(first.yaw-second.yaw)<-.999);
  assert.deepEqual(state.at('nora',90003),strollAt('nora',90,3));
  console.log('PASS · unplanned cross-route encounter, facing, deduplication and recovery');
}
