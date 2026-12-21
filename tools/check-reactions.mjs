import assert from 'node:assert/strict';
import {createRoom,LIVE_COLORS} from '../src/live-protocol.js';
import {duetFrame} from '../src/live-reactions.js';
import {activityPose,allOrders,capacity} from '../src/festival-motion.js';

let t=1920000000000,id=0,r;
const make=()=>createRoom({now:()=>t,id:()=>String(++id)});
const send=(p,msg)=>r.message(p,JSON.stringify(msg));
const member=name=>{
  const p={received:[],send(s){this.received.push(JSON.parse(s));},last(){return this.received.at(-1);}};
  assert.ok(r.connect(p));assert.ok(send(p,{type:'join',avatar:'june',name,color:LIVE_COLORS[0]}));
  p.id=p.last().self.id;
  return p;
};
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const ask=(p,friend)=>send(p,{type:'highfive',op:'offer',target:friend.id});
const respond=(p,friend,at,op='accept')=>send(p,{type:'highfive',op,target:friend.id,at});
const wake=people=>{
  const next=make();
  for(const p of people) {
    const record=r.snapshot(p);
    assert.ok(record && Buffer.byteLength(JSON.stringify(record))<1980);
    assert.ok(next.restore(p,JSON.parse(JSON.stringify(record))));
  }
  r=next;
};
{
  r=make();
  const a=member('Alix'),b=member('Yu'),c=member('Lou');
  assert.ok(send(a,{type:'emote',action:'heart'}));
  assert.equal(b.last().action,'heart');
  assert.ok(!send(c,{type:'emote',action:'not-an-action'}));
  const count=c.received.length;
  assert.ok(ask(a,b));
  assert.equal(b.last().type,'highfiveOffer');
  assert.equal(c.received.length,count,'no public invitation');
  assert.ok(!respond(c,a,t),'another visitor cannot accept');
  assert.ok(respond(b,a,t,'decline'));
  assert.ok(!respond(b,a,t),'a rejected offer cannot be reused');
  assert.equal(a.last().type,'highfiveClosed');
  t+=8000;
  assert.ok(ask(a,b));
  wake([b,c,a]);
  const initial=r.snapshot(a).player;
  assert.ok(respond(b,a,t));
  const event=b.last();
  assert.deepEqual(a.last(),c.last());
  assert.equal(event.type,'highfive');
  assert.equal(event.id,a.id);
  assert.equal(event.target,b.id);
  assert.ok(!respond(b,a,t),'no double acceptance');
  const sample=duetFrame(event,event.at+1960,x=>.02*x);
  const first=sample.first.presentation,second=sample.second.presentation;
  assert.ok(Math.abs(distance(first,second)-1)<1e-5);
  assert.ok(Math.abs(first.h+sample.first.contactHeight-second.h-sample.second.contactHeight)<1e-5);
  assert.deepEqual(r.snapshot(a).player,initial,'gesture cannot displace another visitor');
  t+=8000;
  assert.ok(ask(a,b));t+=12001;
  assert.ok(!respond(b,a,t-12001));assert.equal(b.last().code,'offerGone');
  assert.ok(send(b,{type:'festival',op:'join',kind:'bench'}));
  assert.ok(!ask(a,b));assert.ok(['handsBusy','getCloser'].includes(a.last().code));
  assert.ok(!send(b,{type:'emote',action:'heart'}));
  t+=41000;
  assert.ok(send(a,{type:'meet',id:'mei'}));
  assert.ok(ask(a,{id:'mei'}),JSON.stringify(a.last()));
  assert.equal(a.last().type,'highfive');
  assert.equal(a.last().target,'mei');
  console.log('PASS · consent, decline, replay, expiry, single-room greetings, motion and contact on a slope');
}
for(const kind of ['concert','photo','coffee','run']) {
  r=make();
  const people=Array.from({length:Math.min(capacity[kind],20)},(_,i)=>member('P'+i));
  const exits=[];
  for(const p of people) {
    t+=1600;
    assert.ok(send(p,{type:'festival',op:'join',kind,flavour:'maple'}));
    const a=p.last().entry;
    if(kind==='run') t+=75000;
    if(kind==='coffee') t=a.pickup+6500;
    const spot=activityPose(a,t,t-80000,allOrders([a]));
    assert.ok(exits.every(q=>distance(spot,q)>.66),kind+' has a clear reusable activity mark');
    assert.ok(send(p,{type:'festival',op:'leave'}));
    const exit=p.last().spot;
    assert.ok(exit && distance(spot,exit)>.66,kind+' frees the next slot');
    assert.ok(exits.every(q=>distance(exit,q)>.66),kind+' has clearance for a group of '+exits.length);
    exits.push(exit);
  }
}
console.log('PASS · sequential exits in four venues leave the next participant a clear spot');
