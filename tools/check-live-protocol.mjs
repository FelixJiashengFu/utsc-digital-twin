// In-memory protocol checks. No sockets, external requests or real profiles.
import assert from 'node:assert/strict';
import { createRoom, LIVE_COLORS, LIVE_LIMIT } from '../src/live-protocol.js';

let time=10000, next=0;
const create = () => createRoom({now:()=>time,id:()=>'guest-'+(++next)});
function socket() {
  return {
    ip:'192.0.2.1', received:[], closed:null,
    send(text) { this.received.push(JSON.parse(text)); },
    close(code,reason) { this.closed={code,reason}; },
    last() { return this.received.at(-1); },
  };
}
const profile = name => ({type:'join',name,avatar:'mei',color:LIVE_COLORS[0]});
const send = (room,peer,msg) => room.message(peer,JSON.stringify(msg));
function enter(room,name) {
  const peer = socket();
  assert.ok(room.connect(peer));
  assert.ok(send(room,peer,profile(name)));
  assert.equal(peer.last().type,'welcome');
  return peer;
}
function reject(room,peer,msg,code) {
  assert.equal(send(room,peer,msg),false);
  assert.equal(peer.last().type,'error');
  assert.equal(peer.last().code,code);
}
const distance = (a,b) => Math.hypot(a.x-b.x,a.y-b.y);
const move = (p,dx=0) => ({type:'move',x:p.x+dx,y:p.y,yaw:0,walking:true});
const chat = text => ({type:'chat',text});

const room=create(), a=socket(), b=socket(), pending=socket();
assert.ok(room.connect(a));
assert.ok(room.connect(b));
assert.ok(room.connect(pending));
assert.equal(room.size,0);
reject(room,a,chat('hi'),'join');
assert.ok(send(room,a,{type:'ping'}));
assert.deepEqual(a.last(),{type:'pong'});
for (const raw of [null,{},'null','{','[]','42',new Uint8Array([255]),'x'.repeat(4097),'🌱'.repeat(1025)]) {
  assert.equal(room.message(a,raw),false);
  assert.equal(a.last().code,'invalid');
}
for (const invalid of [
  {name:''},{name:'\u200B'},{name:'x'.repeat(21)},{name:'bad\u202Ename'},{name:'x\u0000'},
  {year:2028},{year:'290'},{year:'20x0'},{major:10},{major:'x'.repeat(41)},
  {avatar:'unknown'},{color:'#abc'},{color:'url(x)'},
]) reject(room,a,{...profile('A'),...invalid},'profile');
time+=2000;
const first = {...profile('  Li   Wei  '),major:'化学',year:'2028',id:'spoof',secret:true,x:10,y:12,walking:true};
assert.ok(room.message(a,Buffer.from(JSON.stringify(first))));
const alice=a.last().self;
assert.deepEqual(Object.keys(alice).sort(),['id','name','year','major','avatar','color','x','y','yaw','walking'].sort());
assert.equal(alice.name,'Li Wei');
assert.equal(alice.major,'化学');
assert.equal(alice.year,'2028');
assert.notEqual(alice.id,first.id);
assert.equal(alice.walking,false);
assert.ok(distance(alice,{x:-14.7,y:-30.7})<8);
assert.deepEqual(a.last().players,[]);
assert.equal(b.received.length,0);
reject(room,a,profile('Another identity'),'joined');
for (const name of ['LI wei','liwei','ＬＩ　ＷＥＩ','l I    W e I','Li\u200BWei']) {
  reject(room,b,profile(name),'duplicate');
}
assert.ok(room.message(b,new TextEncoder().encode(JSON.stringify(profile('小林'))).buffer));
const bob=b.last().self;
assert.deepEqual([bob.year,bob.major],['','']);
assert.ok(distance(alice,bob)>1.1);
assert.deepEqual(a.last(),{type:'join',player:bob});
assert.deepEqual(b.last().players,[alice]);
assert.equal(room.size,2);
assert.equal(create().size,0);
console.log('PASS · profile validation, Unicode name equivalence, room isolation and authoritative joins');

time+=1000;
assert.ok(send(room,a,{...move(alice,1),id:bob.id,name:'impersonation',yaw:2*Math.PI+.4}));
assert.equal(b.last().type,'move');
assert.equal(b.last().id,alice.id);
assert.ok(Math.abs(b.last().yaw-.4)<1e-9);
assert.ok(!('name' in b.last()));
assert.notEqual(a.last().type,'move');
const moved=b.last(), previousCount=b.received.length;
for (const bad of [{x:1166},{y:-1389},{yaw:'north'},{walking:1},{x:alice.x+4}]) {
  reject(room,a,{...move(alice,1),...bad},'position');
  assert.deepEqual(a.last(),{...moved,type:'error',code:'position'});
}
assert.equal(b.received.length,previousCount);
time+=2000;
for (let i=0;i<6;i++) assert.ok(send(room,a,move(moved)));
reject(room,a,move(moved),'rate');
for (let i=1;i<=30;i++) {
  time+=200;
  assert.ok(send(room,a,move(moved,i*1.6)));
}
time+=2000;
assert.ok(send(room,a,move(moved,50)));
reject(room,a,move(moved,52),'position');
time+=1000;
for (const text of ['',null,'x'.repeat(241),'\u2060']) reject(room,a,chat(text),'chat');
const text='🌱'.repeat(240);
assert.ok(send(room,a,{...chat(text),id:bob.id}));
assert.deepEqual(a.last(),{type:'chat',id:alice.id,text});
assert.deepEqual(a.last(),b.last());
reject(room,a,chat('too soon'),'rate');
assert.ok(send(room,a,{type:'wave',id:bob.id}));
assert.deepEqual(b.last(),{type:'wave',id:alice.id});
assert.deepEqual(a.last(),b.last());
reject(room,a,{type:'wave'},'rate');
for (const id of [alice.id,'missing']) reject(room,a,{type:'meet',id},'target');
assert.ok(send(room,a,{type:'meet',id:bob.id,x:500,y:300}));
const meeting=a.last();
assert.deepEqual(meeting,b.last());
assert.equal(meeting.type,'meet');
assert.equal(meeting.id,alice.id);
assert.equal(meeting.walking,false);
assert.ok(distance(bob,meeting)>1.1 && distance(bob,meeting)<2);
assert.equal(pending.received.length,0);
console.log('PASS · speed and movement rate, corrections, chat, wave and rendezvous broadcasts');

const restored = create(), left=socket(), right=socket();
const take = p => JSON.parse(JSON.stringify(room.snapshot(p)));
const saved = take(a);
assert.doesNotMatch(JSON.stringify(saved),/192\.0\.2\.1|spoof|🌱/u);
assert.ok(restored.restore(left,saved));
saved.player.name='edited after restore';
assert.equal(restored.snapshot(left).player.name,alice.name);
assert.ok(!restored.restore(socket(),take(a)));
assert.ok(!restored.restore(socket(),{...take(b),player:{...bob,name:'liwei'}}));
assert.ok(!restored.restore(socket(),{...take(b),player:{...bob,x:6000}}));
assert.ok(restored.restore(right,take(b)));
const late=socket();
assert.ok(restored.restore(late,take(pending)));
assert.equal(restored.size,2);
assert.deepEqual([left.received.length,right.received.length,late.received.length],[0,0,0]);
reject(restored,left,chat('spam'),'rate');
reject(restored,left,{type:'wave'},'rate');
reject(restored,left,{type:'meet',id:bob.id},'rate');
time+=1000;
assert.ok(send(restored,left,chat('Hello')));
assert.ok(send(restored,left,{type:'wave'}));
assert.ok(send(restored,late,profile('New arrival')));
assert.equal(late.last().players.length,2);
assert.equal(late.last().players[0].x,meeting.x);
assert.ok(restored.disconnect(left));
assert.equal(restored.snapshot(left),null);
assert.deepEqual(right.last(),{type:'leave',id:alice.id});
assert.equal(restored.disconnect(left),false);
assert.equal(send(restored,left,chat('gone')),false);
assert.ok(enter(restored,'Li Wei'));
console.log('PASS · hibernation restores pending and joined sockets, identity, location and limits');

const busy=create(), occupants=[];
for (let i=0;i<LIVE_LIMIT;i++) {
  const p=enter(busy,'visitor '+i);
  const {self,players}=p.last();
  assert.equal(players.length,i);
  assert.ok(players.every(other=>distance(self,other)>1.1));
  occupants.push(p);
}
assert.equal(busy.size,20);
const overflow=socket();
assert.equal(busy.connect(overflow),false);
assert.deepEqual(overflow.closed,{code:4001,reason:'full'});
assert.equal(overflow.last().code,'full');
const flood=occupants[0];
time+=2500;
for (let i=0;i<32;i++) assert.ok(send(busy,flood,{type:'ping'}));
reject(busy,flood,{type:'ping'},'rate');
assert.deepEqual(flood.closed,{code:4008,reason:'rate'});
assert.equal(busy.size,19);
assert.ok(enter(busy,'replacement'));
occupants[1].send=()=>{throw new Error('transport failure');};
assert.ok(send(busy,occupants[2],chat('still here')));
assert.equal(busy.size,19);
assert.equal(occupants[3].received.at(-2).text,'still here');
assert.equal(occupants[3].last().type,'leave');
console.log('PASS · 20 distinct spawns, total input cap, failed transport cleanup and reconnect');
