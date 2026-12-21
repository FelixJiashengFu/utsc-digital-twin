// Opt-in integration check against the deployed campus service. Four sockets
// across two fresh, private rooms. Never connects to the public campus lobby.
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';
import WebSocket from 'ws';
import { LIVE_COLORS } from '../src/live-protocol.js';

const host = 'utsc-campus-live.molastria.workers.dev';
const origin = 'https://felixjiashengfu.github.io';
const freshRoom = () => randomBytes(6).toString('hex');
const room = freshRoom(), otherRoom = freshRoom();
assert.notEqual(room,otherRoom);
const timeout = 15000;
const sockets = [];

async function join(id,name,index) {
  assert.match(id,/^[a-f0-9]{12}$/);
  const ws = new WebSocket('wss://'+host+'/v1/rooms/'+id,{origin,handshakeTimeout:timeout});
  sockets.push(ws);
  const inbox = [];
  let failure = null;
  ws.on('message',message=>inbox.push(message));
  ws.on('error',err=>{failure=err;});
  const send = data => ws.send(JSON.stringify(data));
  async function read(type) {
    if (failure) throw failure;
    if (!inbox.length) {
      assert.equal(ws.readyState,WebSocket.OPEN,'socket closed before '+type);
      await once(ws,'message',{signal:AbortSignal.timeout(timeout)});
    }
    const event = JSON.parse(inbox.shift().toString());
    assert.equal(event.type,type,'expected '+type+'; received '+event.type+' '+(event.code||''));
    return event;
  }
  async function ping() {
    send({type:'ping'});
    await read('pong');
  }
  await once(ws,'open',{signal:AbortSignal.timeout(timeout)});
  send({type:'join',name,avatar:['mei','marcus','olivia'][index],color:LIVE_COLORS[index]});
  const {self,players} = await read('welcome');
  assert.equal(self.name,name);
  assert.ok(self.id);
  return {ws,send,read,ping,self,players};
}

async function move(sender,receiver,dx) {
  const {x,y,id} = sender.self;
  const pose = {x:x+dx,y:y+.1,yaw:0,walking:true};
  sender.send({type:'move',...pose});
  assert.deepEqual(await receiver.read('move'),{type:'move',id,...pose});
  Object.assign(sender.self,pose);
}
async function chat(sender,receiver,text) {
  sender.send({type:'chat',text});
  const expected = {type:'chat',id:sender.self.id,text};
  assert.deepEqual(await sender.read('chat'),expected);
  if (receiver) assert.deepEqual(await receiver.read('chat'),expected);
}
async function disconnect(peer,observer) {
  const done=once(peer.ws,'close',{signal:AbortSignal.timeout(timeout)});
  peer.ws.close(1000);
  assert.deepEqual(await observer.read('leave'),{type:'leave',id:peer.self.id});
  await done;
}

try {
  const health = await fetch('https://'+host+'/health',{signal:AbortSignal.timeout(timeout)});
  assert.equal(health.status,200);
  const status = await health.json();
  assert.equal(status.service,'utsc-campus-live');
  assert.equal(status.version,1);
  console.log('PASS /health',status.service,status.version);

  const a=await join(room,'Sample Birch',0);
  const b=await join(room,'Sample Maple',1);
  assert.deepEqual(a.players,[]);
  assert.deepEqual(b.players,[a.self]);
  assert.deepEqual((await a.read('join')).player,b.self);
  const isolated=await join(otherRoom,'Sample Birch',2);
  assert.deepEqual(isolated.players,[]);
  console.log('PASS distinct rosters and same nickname in a separate room');

  await move(a,b,.35);
  await move(b,a,-.25);
  await chat(a,b,'Synthetic walk A');
  await chat(b,a,'测试步行 B');
  await chat(isolated,null,'Separate test room');
  console.log('PASS bidirectional movement and chat; waiting 12 seconds without traffic');

  await delay(12000);
  await Promise.all([a.ping(),b.ping(),isolated.ping()]);
  await chat(b,a,'After idle');
  console.log('PASS heartbeat and peer delivery after 12 seconds idle');

  await disconnect(b,a);
  const again=await join(room,b.self.name,1);
  assert.notEqual(again.self.id,b.self.id);
  assert.deepEqual(again.players,[a.self]);
  assert.deepEqual((await a.read('join')).player,again.self);
  await move(again,a,.15);
  await chat(again,a,'Reconnected');
  await disconnect(again,a);
  // Strict FIFO reads deliberately reject stray, duplicated or cross-room events.
  await Promise.all([a.ping(),isolated.ping()]);
  console.log('PASS same-name reconnect with fresh identity, preserved position, no stale peers or cross-room events');
} finally {
  for (const ws of sockets) {
    if (ws.readyState===WebSocket.OPEN) ws.close(1000);
    else if (ws.readyState===WebSocket.CONNECTING) ws.terminate();
  }
}
