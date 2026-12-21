// Offline envelope sizes and state restoration at full room occupancy.
// Node V8 serialization approximates the Worker's binary attachment. JSON
// UTF-8 is reported separately for comparison, not sent as an attachment.
import assert from 'node:assert/strict';
import {serialize,deserialize} from 'node:v8';
import {createRoom,LIVE_LIMIT,LIVE_COLORS} from '../src/live-protocol.js';
import {liveBuildings,makeTrip} from '../src/live-paths.js';
import {castIds} from '../src/campus-people.js';
import {stampTour,fullBook} from '../src/trail-book.js';
import {offerLife} from '../src/room-reactions.js';

const epoch=1898000000123;
const byCode=code=>liveBuildings.find(b=>b.code===code).id;
const asJSON=v=>JSON.parse(JSON.stringify(v));
const attachmentLimit=2048;
const meet=id=>({type:'meet',id});
const offer=target=>({type:'highfive',op:'offer',target});
const answer=(target,at,op='accept')=>({type:'highfive',op,target,at});
const venue=(kind,mate,flavour)=>({type:'festival',op:'join',kind,mate,flavour});
const festival=(op,options={})=>({type:'festival',op,...options});
const tour=(guide,destination)=>({type:'tour',guide,destination});
const exit={type:'unboard'};
const manual=festival('leave',{manual:true});

function exercise(supplementary) {
  let now=epoch, serial=0, saves=0,wakes=0,checks=0;
  const clock=seconds=>{
    const next=epoch+Math.round(seconds*1000);
    assert.ok(next>=now,'monotone room clock');
    now=next;
  };
  const create=()=>createRoom({now:()=>now,id:()=>'201a5116-2013-4721-8433-'+String(++serial).padStart(12,'0')});
  let room=create();
  const peers=[], attachments=new Map();
  const peak={v8:0,json:0};
  let peakAt='';
  function save(p) {
    const data={session:room.snapshot(p),deadline:p.deadline};
    const raw=serialize(data);
    const bytes=Buffer.byteLength(JSON.stringify(data));
    if(raw.length>peak.v8) peakAt=((now-epoch)/1000)+'s';
    peak.v8=Math.max(peak.v8,raw.length);
    peak.json=Math.max(peak.json,bytes);
    attachments.set(p,raw);
    saves++;
  }
  function command(peer,msg,expected=true) {
    const revision=room.revision;
    const ok=room.message(peer,JSON.stringify(msg));
    assert.equal(ok,expected,'at '+(now-epoch)+'ms '+JSON.stringify(msg)+' → '+JSON.stringify(peer.last));
    // The adapter only rewrites everyone's record after a shared change.
    if(room.revision!==revision) peers.forEach(save);
    else save(peer);
    return peer.last;
  }
  function wake(label) {
    const previous=peers.map(p=>asJSON(room.snapshot(p)));
    for(const format of ['binary','json']) {
      const fresh=create();
      // Different restoration orders catch implicit dependencies on a
      // neighbour already being in the roster.
      const order=format==='binary'?[...peers].reverse():peers;
      for(const p of order) {
        const saved=deserialize(attachments.get(p));
        assert.equal(saved.deadline,p.deadline);
        const data=format==='binary'?saved.session:asJSON(saved.session);
        assert.ok(fresh.restore(p,data),label+' '+format+' failed to restore '+p.id);
      }
      assert.equal(fresh.size,LIVE_LIMIT);
      for(const [i,p] of peers.entries()) {
        assert.deepEqual(asJSON(fresh.snapshot(p)),previous[i],label+' '+format+' changed visitor '+i);
        checks++;
      }
      if(format==='binary') room=fresh;
    }
    wakes++;
  }

  // The web form counts UTF-16 units. The room protocol also accepts a full
  // 20/40 Unicode code points, including characters outside the BMP.
  for(let i=0;i<LIVE_LIMIT;i++) {
    const p={deadline:now+15000,send(raw){this.last=JSON.parse(raw);}};
    assert.ok(room.connect(p));
    peers.push(p); save(p);
    const name=(supplementary?'🌿':'校').repeat(19)+String.fromCodePoint((supplementary?0x1f600:0x4e00)+i);
    const major=(supplementary?'🎓':'化').repeat(40);
    const welcome=command(p,{type:'join',name,major,year:'2028',wear:'audio',
      avatar:'marcus',color:LIVE_COLORS[i%LIVE_COLORS.length]});
    assert.equal(welcome.type,'welcome');
    assert.equal(welcome.players.length,i);
    p.id=welcome.self.id;
  }
  assert.equal(room.connect({send(){},close(){}}),false);
  wake('full room');
  const [a,b]=peers;

  clock(1);
  for(const p of peers) {
    const {x,y,yaw}=room.snapshot(p).player;
    command(p,{type:'style',wear:'shades'});
    command(p,{type:'move',x:x+.08,y,yaw,walking:false});
    command(p,{type:'chat',text:'聊'.repeat(240)});
    command(p,{type:'wave'});
    command(p,{type:'emote',action:'heart'});
  }
  clock(4);
  command(b,meet(a.id));
  command(b,offer(a.id));
  const first=now;
  assert.deepEqual(room.snapshot(b).offer,{target:a.id,at:first});
  assert.ok(!room.snapshot(a).offer);
  wake('pending high five');
  clock(5);
  const accepted=command(a,answer(b.id,first));
  assert.equal(accepted.type,'highfive');
  assert.equal(peers.at(-1).last.type,'highfive');
  wake('accepted high five');
  assert.equal(command(a,answer(b.id,first),false).code,'offerGone');
  assert.equal(command(b,offer(a.id),false).code,'handsBusy');

  clock(12);
  command(a,venue('photo','marcus'));
  command(a,festival('pose',{action:'cheer'}));
  command(a,festival('shutter'));
  command(a,festival('invite'));
  wake('photo countdown');
  clock(17);
  command(a,manual);
  clock(24);
  const cup=command(a,venue('coffee',null,'maple')).entry;
  clock((cup.pickup-epoch)/1000+4);
  command(a,festival('sip'));
  command(a,manual);

  clock(40);
  const start=now;
  for(const p of peers) command(p,tour('iris',stampTour.id));
  const walk=makeTrip('iris',stampTour.id);
  for(const stop of walk.stops) {
    now=start+Math.round((stop.at+3)*1000);
    for(const p of peers) command(p,{type:'stamp',stop:stop.id});
    wake('checkpoint '+stop.id);
  }
  now=start+Math.ceil(walk.duration*1000)+1000;
  command(a,exit);
  for(const p of peers) {
    const session=room.snapshot(p);
    assert.equal(session.player.stamps,fullBook);
    assert.equal(session.player.wear,'shades');
    assert.equal(session.ride,null);
  }
  wake('four stamps and return');

  // Six independent guides travel on actual campus routes. Other peers
  // reserve concert, photo, running and bench positions at the same time.
  const activities=['concert','concert','photo','photo','run','run','run','run','bench','bench','bench','bench','concert','concert'];
  clock(400);
  for(const [i,p] of peers.entries()) {
    if(i<castIds.length) command(p,tour(castIds[i],byCode('IA')));
    else command(p,venue(activities[i-castIds.length]));
  }
  clock(414);
  command(peers[10],festival('boost'));
  command(peers[8],festival('shutter'));
  command(peers[6],festival('clap'));
  wake('mixed activities and six tours');
  clock(455.617);
  for(const [i,id] of castIds.entries()) {
    const p=peers[i];
    command(p,exit);
    command(p,{type:'near',guide:id});
  }
  assert.equal(room.snapshot(a).street.idle.length,6);
  assert.equal(room.snapshot(a).street.waves.length,6);
  command(a,{type:'crossing',a:'mei',b:'eli'},false);
  command(a,{type:'ask',guide:'marcus',text:'IA',lang:'en'});
  assert.equal(room.snapshot(a).context.destination,byCode('IA'));
  command(b,meet(a.id));
  clock(456);
  command(a,offer(b.id));
  const pending=now;
  clock(456.25);
  command(a,venue('coffee','marcus','maple'));
  const order=room.snapshot(a).activity;
  assert.ok(order.second>order.pickup);
  wake('offer during coffee queue');
  now=order.second+1600;
  assert.ok(now<pending+offerLife);
  const concert=command(a,venue('concert','marcus')).entry;
  assert.equal(concert.friendDrink,'maple');
  command(a,festival('invite'));
  command(a,festival('pose',{action:'cheer'}));
  // Align the button presses with the actual 120 BPM room clock.
  now=epoch+Math.ceil((now-epoch)/500)*500;
  for(let i=0;i<4;i++) {
    const beat=command(a,festival('clap',{at:now})).entry;
    assert.ok(beat.hit);
    assert.equal(beat.hits,i+1);
    assert.equal(beat.best,i+1);
    if(i<3) now+=500;
  }
  const busy=room.snapshot(a);
  assert.deepEqual(busy.offer,{target:b.id,at:pending});
  assert.equal(busy.street.idle.length,6);
  assert.equal(busy.street.waves.length,6);
  assert.equal(busy.player.stamps,fullBook);
  assert.equal(busy.activity.drink,'maple');
  assert.equal(busy.activity.friendDrink,'maple');
  wake('leaderboard, held drinks, six greetings and pending offer');
  const scoreboard={...busy.activity};
  command(a,festival('clap'),false);
  assert.deepEqual(room.snapshot(a).activity,scoreboard,'no duplicate clap after a wake');
  now=pending+offerLife+1;
  assert.equal(command(b,answer(a.id,pending),false).code,'offerGone');
  wake('expired invitation');
  assert.ok(!room.snapshot(a).offer);
  for(const p of peers) room.disconnect(p);
  assert.equal(room.size,0);
  console.log((supplementary?'Protocol Unicode':'Browser input')+' · '+saves+' writes · '+wakes+
    ' wakes · '+checks+' restored sessions · V8 '+peak.v8+' B (peak at '+peakAt+') · JSON '+peak.json+' B');
  assert.ok(peak.v8<attachmentLimit,'serialized socket attachment reaches '+attachmentLimit+' bytes');
}
exercise(false);
exercise(true);
