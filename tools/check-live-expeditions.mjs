// Exercise the real room entry points with a simulated clock and memory sockets.
// No browser, connection, provider key or model is involved.
import assert from 'node:assert/strict';
import { createRoom, LIVE_COLORS, LIVE_LIMIT } from '../src/live-protocol.js';
import { liveBuildings, liveTours, makeTrip, homePose } from '../src/live-paths.js';
import { elapsed, riderPose } from '../src/live-expeditions.js';
import { campusLife } from '../src/campus-life.js';

let now=1800000000000, serial=0;
const room = () => createRoom({now:()=>now,id:()=>String(++serial)});
const send = (r,p,m) => r.message(p,JSON.stringify(m));
const peer = () => ({
  ip:'192.0.2.44', events:[], send(s){this.events.push(JSON.parse(s));},
  close(code){this.code=code;}, last(){return this.events.at(-1);},
});
function visitor(r,name) {
  const p=peer();
  assert.ok(r.connect(p));
  assert.ok(send(r,p,{type:'join',name,avatar:'marcus',color:LIVE_COLORS[0],
    secret:'private-profile',token:'private-token',location:'private-location'}));
  assert.equal(p.last().type,'welcome');
  p.id=p.last().self.id;
  return p;
}
function rejected(r,p,msg,code) {
  assert.equal(send(r,p,msg),false);
  assert.equal(p.last().type,'error');
  assert.equal(p.last().code,code);
}
function board(r,p,guide,destination) {
  assert.ok(send(r,p,{type:'tour',guide,destination,id:'spoof',seat:18,
    start:0,from:{x:999,y:999},key:'private-key'}));
  const stage=p.last();
  assert.equal(stage.type,'expeditions');
  assert.equal(stage.serverNow,now);
  assert.ok(stage.riders.find(v=>v.id===p.id && v.guide===guide));
  const walk=stage.walks.find(w=>w.guide===guide);
  assert.equal(walk.destination,destination);
  return stage;
}
const ask = (guide,text,lang='en') => ({type:'ask',guide,text,lang});
const code = short => liveBuildings.find(b=>b.code===short).id;
const EV=code('EV'), IC=code('IC');
const copy = obj => JSON.parse(JSON.stringify(obj));
const gap=(p,q)=>Math.hypot(p.x-q.x,p.y-q.y);
const move = p => ({type:'move',x:p.x+.11,y:p.y,yaw:0,walking:true});
function pose(stage,id) {
  const rider=stage.riders.find(v=>v.id===id);
  const walk=stage.walks.find(w=>w.guide===rider.guide);
  const trip=makeTrip(walk.guide,walk.destination);
  return riderPose(trip,trip.at(elapsed(walk,now)),rider);
}

{
  const r=room(), p=peer();
  assert.ok(r.connect(p));
  rejected(r,p,ask('mei','Library?'),'join');
  rejected(r,p,{type:'tour',guide:'mei',destination:IC},'join');
  const a=visitor(r,'Maple'), b=visitor(r,'Lake');
  const q=ask('marcus','@Marcus, how about EV?');
  assert.ok(send(r,a,{...q,id:b.id,history:'private-message',model:'private-model',destination:IC}));
  for (const target of [a,b]) {
    const [question,answer]=target.events.slice(-2);
    assert.deepEqual(question,{type:'question',guide:q.guide,id:a.id,text:q.text});
    assert.equal(answer.type,'answer');
    assert.equal(answer.id,a.id);
    assert.equal(answer.guide,'marcus');
    assert.equal(answer.destination,EV);
    assert.match(answer.text,/Chemistry/);
    assert.doesNotMatch(JSON.stringify([question,answer]),/private-|system|192\.0\.2/);
  }
  assert.equal(p.events.length,2,'pending sockets cannot see public questions');
  assert.equal(r.snapshot(a).ride,null,'a question cannot start a trip');
  assert.ok(send(r,b,ask('marcus','Take us there')));
  assert.equal(a.last().destination,null,'another visitor cannot inherit the destination');
  const saved=copy(r.snapshot(a));
  assert.doesNotMatch(JSON.stringify(saved),/private-|192\.0\.2|how about|Chemistry/);
  const restored=room(), again=peer();
  assert.ok(restored.restore(again,saved));
  assert.equal(again.events.length,0);
  rejected(restored,again,ask('marcus','Where is it?'),'rate');
  now+=2500;
  assert.ok(send(restored,again,ask('marcus','它有几层？','zh')));
  assert.equal(again.last().destination,EV);
  assert.match(again.last().text,/5 层/);
  now+=2500;
  assert.ok(send(restored,again,ask('mei','Take us there')));
  assert.equal(again.last().destination,null,'personal follow-ups are scoped to one guide');
  now+=2500;
  assert.ok(send(restored,again,ask('mei','图书馆在哪儿？','zh')));
  assert.equal(again.last().destination,code('AC'));
  now+=120001;
  assert.ok(send(restored,again,ask('mei','带大家去那里','zh')));
  assert.equal(again.last().destination,null,'old context expires');
  for (const message of [ask('stranger','EV'),ask('mei',''),ask('mei','x'.repeat(241)),ask('mei',{}),
    ask('olivia','\u202e'),{type:'answer',text:'forged',guide:'mei'}]) rejected(r,a,message,'invalid');
  for (const message of [
    {type:'tour',guide:'other',destination:IC},
    {type:'tour',guide:'mei',destination:'north'},
    {type:'tour',guide:'mei',destination:{x:0,y:0}},
    {type:'tour',guide:'mei',destination:'-14.7,-30.7'},
    {type:'tour',guide:'mei',destination:'unknown'},
    {type:'tour',guide:'mei',x:3,y:5},
  ]) { now+=2200; rejected(r,a,message,'invalid'); }
  assert.equal(r.snapshot(a).ride,null);
  console.log('PASS · public answers, private prompt isolation, per-visitor follow-ups, restored limits and invalid inputs');
}

{
  const r=room(), a=visitor(r,'Iris'), b=visitor(r,'Rowan');
  const t0=now, start=board(r,a,'marcus',EV);
  assert.deepEqual(b.last(),start);
  assert.equal(start.walks[0].start,t0);
  assert.equal(start.riders[0].seat,0);
  assert.doesNotMatch(JSON.stringify(start),/private-|spoof|192\.0\.2/);
  rejected(r,a,{type:'tour',guide:'marcus',destination:EV},'rate');
  now+=3000;
  rejected(r,a,{type:'tour',guide:'marcus',destination:EV},'aboard');
  rejected(r,b,{type:'tour',guide:'marcus',destination:IC},'busy');
  now+=42000;
  const c=visitor(r,'Fir');
  const stage=c.last().stage;
  assert.equal(stage.serverNow,now);
  assert.deepEqual(stage.walks,start.walks);
  assert.deepEqual(stage.riders,start.riders);
  assert.ok(gap(pose(stage,a.id),homePose('marcus'))>20);
  const joined=board(r,c,'marcus',EV);
  assert.equal(joined.walks.length,1);
  assert.equal(joined.walks[0].start,t0,'late arrivals share the original clock');
  assert.ok(gap(pose(joined,a.id),pose(joined,c.id))>1);
  const fixed=copy(r.snapshot(a));
  assert.equal(send(r,a,move(fixed.player)),false,'stale client move ignored while riding');
  assert.deepEqual(r.snapshot(a).ride,fixed.ride);

  const restart=room(), a2=peer(), c2=peer();
  assert.ok(restart.restore(c2,copy(r.snapshot(c))));
  assert.ok(restart.restore(a2,fixed));
  now+=2000;
  const d=visitor(restart,'Ash');
  assert.equal(d.last().stage.walks.length,1);
  for (const guest of [a,c]) assert.ok(gap(pose(d.last().stage,guest.id),pose(joined,guest.id))<.001);
  const onPath=pose(joined,a.id);
  assert.ok(send(restart,a2,{type:'unboard'}));
  const released=restart.snapshot(a2);
  assert.equal(released.ride,null);
  assert.ok(gap(released.player,onPath)<.01);
  assert.equal(d.last().riders.length,1);
  assert.ok(send(restart,a2,move(released.player)));
  assert.equal(d.last().type,'move');
  assert.equal(d.last().id,a.id);
  assert.ok(restart.disconnect(c2));
  assert.equal(d.last().type,'leave');
  assert.deepEqual(d.events.at(-2).walks,[]);
  assert.deepEqual(d.events.at(-2).riders,[]);
  console.log('PASS · late boarding, deterministic clock, hibernation, cancellation, manual motion and disconnect');
}

{
  const r=room(), browsers=liveTours.map((_,i)=>visitor(r,'Loop '+i));
  for (let i=0; i<liveTours.length; i++) {
    const tour=liveTours[i], trip=makeTrip(tour.guide,tour.id);
    const state=board(r,browsers[i],tour.guide,tour.id);
    assert.equal(state.walks.length,i+1);
    assert.deepEqual(trip.stops.map(stop=>stop.id),tour.stops);
    for (const stop of trip.stops) {
      const p=trip.at((stop.at+stop.until)/2);
      assert.ok(!p.walking && Number.isFinite(p.x) && Number.isFinite(p.y));
    }
  }
  now+=30000;
  const late=visitor(r,'Visitor');
  const stage=late.last().stage;
  const movingGuide=makeTrip('mei','core').at(30);
  assert.ok(send(r,late,{type:'meet',id:'mei'}));
  assert.ok(gap(late.last(),movingGuide)<5);
  now+=3000;
  assert.ok(send(r,late,{type:'meet',id:browsers[1].id}));
  assert.ok(gap(late.last(),pose(stage,browsers[1].id))<5);
  console.log('PASS · independent themed tours, stops, meeting guides and riders at live positions');
}

for (const guide of liveTours.map(t=>t.guide)) {
  const r=room(), all=Array.from({length:LIVE_LIMIT},(_,i)=>visitor(r,'Guest '+i));
  const extra=peer();
  assert.equal(r.connect(extra),false);
  assert.equal(extra.last().code,'full');
  let stage;
  for (const guest of all) stage=board(r,guest,guide,EV);
  assert.equal(new Set(stage.riders.map(s=>s.seat)).size,LIVE_LIMIT);
  for (const rider of stage.riders) {
    assert.deepEqual(Object.keys(rider.from).sort(),['x','y'],'only coordinates in path origin');
    for (const other of stage.riders) if (rider!==other) {
      assert.ok(gap(rider.from,other.from)>1,'space between visitors at departure');
    }
  }
  assert.equal(stage.walks.length,1);
  assert.ok(r.disconnect(all[4]));
  const replacement=visitor(r,'Returned');
  assert.equal(board(r,replacement,guide,EV).riders.find(s=>s.id===replacement.id).seat,4);
}
console.log('PASS · all 6 guides in full rooms, distinct visitor positions and seat reuse');

{
  const r=room(), a=visitor(r,'Visitor');
  const stage=board(r,a,'mei',EV);
  const saved=copy(r.snapshot(a));
  for (const malformed of [
    {guide:'unknown'}, {seat:-1}, {seat:LIVE_LIMIT}, {destination:'1,2'}, {start:now+100000},
    {from:{x:12345,y:-12345,secret:'private-coordinate'}},
  ]) {
    const test=room(), peer2=peer();
    if (test.restore(peer2,{...saved,ride:{...saved.ride,...malformed}})) {
      const after=visitor(test,'Observer').last().stage;
      assert.equal(after.riders.length,0,'invalid socket attachment is never visible as a visitor');
      assert.deepEqual(after.walks,[]);
    }
  }
  now+=Math.ceil(makeTrip('mei',EV).duration*1000)+500;
  const end=pose(stage,a.id);
  assert.ok(send(r,a,move(end)),'an elapsed walk must not block manual motion');
  assert.equal(r.snapshot(a).ride,null);
  assert.ok(gap(r.snapshot(a).player,end)<.2);
  console.log('PASS · malformed attachment rejection and automatic completion without a client unboard');
}

{
  // A guide can finish while the room is asleep. The local prediction
  // and the next server message must reference the same end of the walk.
  const r=room(),p=visitor(r,'Late return');
  const stage=board(r,p,'mei',code('AC')), walk=stage.walks[0];
  const trip=makeTrip(walk.guide,walk.destination),end=walk.start+trip.duration*1000;
  const prediction=campusLife();
  prediction.restore(stage.street,now);
  prediction.released(walk,end,trip.at(trip.duration));
  const resumed=room(),other=peer();
  assert.ok(resumed.restore(other,copy(r.snapshot(p))));
  now=Math.ceil(end)+12300;
  assert.ok(send(resumed,other,{type:'unboard'}));
  assert.equal(resumed.snapshot(other).ride,null);
  const server=campusLife();
  server.restore(resumed.snapshot(other).street,now);
  for(const t of [now,now+2000,now+25000]) {
    assert.deepEqual(server.at('mei',t),prediction.at('mei',t));
  }
  console.log('PASS · delayed return matches the predicted dismount after hibernation');
}

{
  // Walk every overlapping stretch with a full group. Once in formation
  // each person must pass the oncoming guide and every other visitor.
  let turns=0, min=Infinity;
  for(const {guide,id} of liveTours) {
    const riders=Array.from({length:LIVE_LIMIT},(_,seat)=>({
      guide,seat,from:homePose(guide),
    }));
    for(const destination of [id,...liveBuildings.map(b=>b.id)]) {
      const trip=makeTrip(guide,destination);
      for(const stop of trip.stops) {
        if(!stop.turnaround) continue;
        turns++;
        let previous;
        for(let d=stop.distance+.7;d<stop.distance+3.25;d+=.06) {
          const {yaw}=riderPose(trip,trip.atDistance(d),riders[0]);
          if(previous!==undefined) assert.ok(Math.cos(yaw-previous)>.98,'smooth walking turn');
          previous=yaw;
        }
        const start=trip.approach && stop===trip.stops[0] ? 0 : stop.distance;
        const end=Math.min(trip.length,stop.distance+23.5);
        for(let d=start;d<=end;d+=.1) {
          const leader=trip.atDistance(d),group=[leader];
          for(const rider of riders) {
            const p=riderPose(trip,leader,rider);
            if(!trip.approach && p.distance<3.5) break;
            for(const q of group) min=Math.min(min,gap(p,q));
            group.push(p);
          }
        }
        assert.ok(min>.60,guide+' '+destination+' compressed at a turn');
      }
      if(trip.approach) {
        const head=trip.at(0),ready=trip.at(8);
        for(const rider of riders) {
          assert.ok(gap(riderPose(trip,head,rider),riderPose(trip,ready,rider))>2);
        }
      }
    }
  }
  console.log('PASS · '+turns+' turnarounds · '+LIVE_LIMIT+' visitors · '+min.toFixed(2)+' m minimum passing distance');
}
