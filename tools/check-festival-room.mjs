// In-memory room and viewer clocks. No server, browser or GL renderer.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRoom,LIVE_COLORS} from '../src/live-protocol.js';
import {activityPose,allOrders,benchSeat,capacity,loop,musicBeat,raceStats,
  residentAt,scheduledOrder,sipLevel,surgeDuration,surgeSpeed} from '../src/festival-motion.js';
import {festivalSite as site} from '../src/festival-site.js';
import {WalkNet} from '../src/routing.js';
import {outdoorNet} from '../src/escort-path.js';
import {stampTour,stampStops,fullBook} from '../src/trail-book.js';
import {makeTrip} from '../src/live-paths.js';

const epoch=1893400000123;
let time,serial=0,maxBytes=0;
const clock=seconds=>time=epoch+Math.round(seconds*1000);
const gap=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const close=(x,y,epsilon=.00001)=>assert.ok(Math.abs(x-y)<epsilon,x+' vs '+y);
const create=()=>createRoom({now:()=>time,id:()=>'76000000-0000-4000-8000-'+String(++serial).padStart(12,'0')});
function peer() {
  return {received:[],send(raw){this.received.push(JSON.parse(raw));},last(){return this.received.at(-1);}};
}
const send=(room,p,msg)=>room.message(p,JSON.stringify(msg));
const request=(op,options={})=>({type:'festival',op,...options});
function act(r,p,op,options) {
  assert.ok(send(r,p,request(op,options)),op+' '+JSON.stringify(p.last()));
  return p.last();
}
const join=(r,p,kind,options)=>act(r,p,'join',{kind,...options}).entry;
const joining=(kind,options)=>request('join',{kind,...options});
function reject(r,p,msg,code) {
  assert.equal(send(r,p,msg),false);
  if(code) assert.deepEqual(p.last(),{type:'error',code});
}
function enter(r,name,avatar='mei') {
  const p=peer();
  assert.ok(r.connect(p));
  assert.ok(send(r,p,{type:'join',name,avatar,color:LIVE_COLORS[0],major:'校'.repeat(40),year:'2028'}));
  assert.equal(p.last().type,'welcome');
  p.welcome=p.last(); p.id=p.welcome.self.id;
  return p;
}
function snapshot(r,p) {
  const saved=r.snapshot(p);
  const data=JSON.stringify({session:saved,deadline:epoch+15000});
  maxBytes=Math.max(maxBytes,Buffer.byteLength(data));
  assert.ok(maxBytes<2048,'attachment '+maxBytes+' bytes');
  return JSON.parse(data).session;
}
function wake(r,peers) {
  const next=create();
  for(const p of peers) {
    const saved=snapshot(r,p);
    assert.ok(next.restore(p,saved));
    assert.deepEqual(snapshot(next,p),saved);
  }
  return next;
}
const pose=(a,rows=[a],mate=false,t=time)=>activityPose(a,t,epoch,allOrders(rows),mate);
const resident=(id,rows=[],t=time)=>residentAt(id,epoch,t,rows);

{
  clock(0);
  let r=create();
  const a=enter(r,'迎'.repeat(20),'lina'),b=enter(r,'雪','kai'),c=enter(r,'进','sam');
  const invalid=peer();
  r.connect(invalid);
  reject(r,invalid,{type:'join',name:'迎'.repeat(21),avatar:'sam',color:LIVE_COLORS[0]},'profile');
  reject(r,a,{type:'chat',text:'学'.repeat(241)},'chat');
  reject(r,a,{type:'ask',guide:'lina',text:'校'.repeat(1400)},'invalid');
  assert.ok(send(r,a,{type:'ask',guide:'lina',text:'咖啡',lang:'zh'}));
  assert.equal(c.last().venue,'coffee');
  assert.match(c.last().text,/咖啡/);
  assert.ok(send(r,b,{type:'ask',guide:'theo',text:'concert',lang:'en'}));
  assert.equal(a.last().venue,'concert');
  assert.match(a.last().text,/clap/i);
  clock(2);
  reject(r,a,joining('coffee',{flavour:'茶'.repeat(300)}),'invalid');
  reject(r,b,joining('bench',{mate:'lina'}),'invalid');
  clock(5);
  const duo=join(r,a,'bench',{mate:'mei',slot:3,plus:3,start:0});
  assert.deepEqual(a.last(),b.last());
  assert.equal(duo.start,time);
  assert.equal(duo.id,a.id);
  assert.equal(duo.plus,duo.slot+1);
  reject(r,b,joining('bench',{mate:'mei'}),'busy');
  reject(r,c,{type:'tour',guide:'mei',destination:'core'},'inActivity');
  reject(r,a,{type:'move',x:0,y:0,yaw:0,walking:true});
  const other=join(r,b,'bench',{mate:'olivia'});
  assert.equal(new Set([duo.slot,duo.plus,other.slot,other.plus]).size,capacity.bench);
  reject(r,c,joining('bench'),'occupied');
  clock(8);
  const late=enter(r,'迟到的同学','june');
  assert.deepEqual(late.welcome.activities,[duo,other]);
  const left=pose(duo),right=pose(duo,[duo],true);
  assert.equal(left.pose,'sit');
  assert.equal(left.weight,1);
  close(gap(left,benchSeat(duo.slot)),0);
  close(gap(left,right),.92);
  for(const [p,q] of [[left,right],[right,left]]) {
    const toward=(q.x-p.x)*Math.sin(p.yaw+p.look)-(q.y-p.y)*Math.cos(p.yaw+p.look);
    assert.ok(toward>.25,'look towards the other seat');
  }
  const invite=act(r,a,'invite');
  assert.deepEqual(invite,{type:'festivalInvite',id:a.id,kind:'bench'});
  assert.deepEqual(late.last(),invite);
  reject(r,b,request('invite'),'rate');
  r=wake(r,[a,b,c,late]);
  reject(r,a,request('invite'),'rate');
  assert.ok(r.disconnect(b));
  assert.deepEqual(a.last(),{type:'leave',id:b.id});
  const replacement=join(r,c,'bench',{mate:'olivia'});
  assert.equal(replacement.slot,other.slot);
  const ending=act(r,a,'leave').entry;
  assert.ok(ending.end>time);
  clock(8.6);
  const rising=pose(ending);
  assert.ok(rising.weight>0 && rising.weight<1);
  clock(9.5);
  assert.ok(send(r,c,{type:'wave'}));
  assert.equal(snapshot(r,a).activity,null);
  assert.ok(send(r,a,{type:'tour',guide:'mei',destination:'core'}));
  reject(r,late,joining('photo',{mate:'mei'}),'busy');
  clock(11);
  join(r,a,'concert');
  assert.equal(snapshot(r,a).ride,null,'switching activities leaves the tour');
  console.log('PASS · shared seats, invitations, late joins, guest limits and tour handoff');
}

{
  clock(0);
  let r=create();
  const a=enter(r,'咖啡一'),b=enter(r,'咖啡二'),c=enter(r,'咖啡三'),d=enter(r,'旁观者');
  const rows=[join(r,a,'coffee',{flavour:'maple',mate:'mei'}),
    join(r,b,'coffee',{flavour:'ice',mate:'iris'}),join(r,c,'coffee',{flavour:'cocoa'})];
  reject(r,d,joining('coffee',{flavour:'ice'}),'occupied');
  reject(r,a,request('sip'),'invalid');
  const orders=allOrders(rows);
  assert.deepEqual(orders.map(o=>o.who),[a.id,'mei',b.id,'iris',c.id]);
  // Check human and AI queue movement across an entire pair of scheduled
  // coffee breaks. A change in who is next must not teleport other visitors.
  let last;
  for(let t=epoch;t<=epoch+48000;t+=50) {
    const crowd=orders.map(o=>{
      const row=rows.find(a=>a.id===o.who || a.mate===o.who);
      return pose(row,rows,o.who!==row.id,t);
    });
    for(const id of ['june','sam']) {
      const p=resident(id,rows,t);
      if(p.pose==='sit') {
        p.x+=.4*(1-p.weight)*Math.sin(p.yaw);
        p.y-=.4*(1-p.weight)*Math.cos(p.yaw);
      }
      crowd.push(p);
    }
    for(const [i,p] of crowd.entries()) {
      assert.ok(Number.isFinite(p.x+p.y+p.yaw));
      if(last) assert.ok(gap(p,last[i])<.16,'coffee discontinuity '+i+' at '+(t-epoch));
    }
    last=crowd;
  }
  for(const [i,order] of orders.entries()) {
    if(i) assert.ok(order.when-orders[i-1].when>=5500);
    assert.ok(Math.abs(scheduledOrder(epoch,order.when).when-order.when)>=5700);
    const row=rows.find(a=>a.id===order.who || a.mate===order.who);
    for(const dt of [-100,100]) {
      const t=order.when+dt;
      const vendor=resident('lina',rows,t), customer=pose(row,rows,order.who!==row.id,t);
      assert.equal(vendor.pose,'serve');
      assert.equal(customer.pose,'serve');
      assert.ok(vendor.sip>.95 && customer.sip>.95);
      assert.equal(vendor.flavour,dt<0?order.flavour:null);
      assert.equal(customer.flavour,dt<0?null:order.flavour);
      close(gap(vendor,customer),1.46);
    }
  }
  for(const [id,s] of [['june',18],['sam',42]]) {
    const when=epoch+s*1000, order=scheduledOrder(epoch,when);
    assert.equal(order.who,id);
    assert.equal(resident(id,rows,when-10000).pose,'sit');
    assert.ok(resident(id,rows,when-3500).walking);
    assert.equal(resident('lina',rows,when-100).flavour,order.flavour);
    assert.equal(resident(id,rows,when-100).flavour,null);
    assert.equal(resident('lina',rows,when+100).flavour,null);
    assert.equal(resident(id,rows,when+100).flavour,order.flavour);
    assert.ok(resident(id,rows,when+2000).walking);
    assert.equal(resident(id,rows,when+9000).pose,'sit');
    assert.ok(resident(id,rows,when+9000).sip>.9);
  }
  clock(6);
  r=wake(r,[d,b,c,a]);
  assert.deepEqual(allOrders(enter(r,'排队观察').welcome.activities),orders);
  clock(11);
  const sit=join(r,a,'bench',{mate:'mei'});
  assert.equal(sit.drink,'maple');
  clock(14);
  assert.equal(pose(sit).flavour,'maple');
  const sip=act(r,a,'sip').entry;
  assert.equal(sip.sip,time);
  assert.deepEqual(d.last(),a.last());
  reject(r,a,request('sip'),'rate');
  clock(15);
  assert.ok(pose(sip).sip>.95);
  r=wake(r,[c,a,d,b]);
  clock(17);
  const free=act(r,a,'leave',{manual:true}).entry;
  assert.deepEqual(free,{kind:'free',id:a.id,drink:'maple'});
  const carry=act(r,a,'sip').entry;
  assert.ok(sipLevel(carry,time+1000)>.95);
  r=wake(r,[a,b,c,d]);
  close(sipLevel(snapshot(r,a).activity,time+1000),sipLevel(carry,time+1000));
  act(r,a,'dropCup');
  assert.equal(snapshot(r,a).activity,null);
  assert.ok(r.disconnect(b));
  const waiting=join(r,d,'coffee',{flavour:'maple'});
  assert.ok(waiting.pickup>rows[2].pickup,'keep the remaining order in front');
  console.log('PASS · five queued drinks, resident handoffs, seated sip and carrying a drink');
}

{
  clock(0);
  let r=create();
  const a=enter(r,'乐手','theo'),b=enter(r,'听众');
  const entry=join(r,a,'concert',{mate:'marcus'});
  const fan=join(r,b,'concert');
  assert.ok(gap(pose(entry),pose(fan))>1);
  assert.equal(resident('theo').stage,true);
  clock(3);
  close(musicBeat(epoch,time),6);
  close(pose(entry).beat,resident('theo').beat);
  assert.equal(pose(entry,[entry],true).pose,'dance');
  const hit=act(r,a,'clap',{at:time}).entry;
  assert.ok(hit.hit && hit.points===1 && hit.streak===1);
  assert.equal(pose(hit).pose,'clap');
  const count=b.received.length;
  reject(r,a,request('clap',{at:time}));
  assert.equal(b.received.length,count);
  clock(3.5);
  const combo=act(r,a,'clap').entry;
  assert.ok(combo.points===2 && combo.streak===2);
  clock(4.24);
  const miss=act(r,a,'clap',{at:epoch+100000}).entry;
  assert.equal(miss.hit,false);
  assert.equal(miss.points,2);
  assert.equal(miss.streak,0);
  r=wake(r,[b,a]);
  clock(6);
  const gesture=act(r,a,'pose',{action:'cheer'}).entry;
  assert.equal(pose(gesture).pose,'cheer');
  clock(16);
  const next=act(r,a,'clap').entry;
  assert.equal(next.round,1);
  assert.equal(next.points,1);
  assert.equal(next.hits,3);
  assert.equal(next.best,2);
  console.log('PASS · shared concert beat, duplicate claps, off-beat input, poses and new round');
}

{
  clock(0);
  let r=create();
  const a=enter(r,'快跑'),b=enter(r,'一起跑'),c=enter(r,'后到');
  const run=join(r,a,'run',{mate:'nora'});
  assert.equal(raceStats(run,time).countdown,7);
  assert.equal(pose(run).pose,'stand');
  reject(r,a,request('boost'),'recover');
  clock(5);
  const second=join(r,b,'run');
  assert.equal(second.batch,run.batch);
  assert.ok(raceStats(second,time).start>raceStats(run,time).start);
  clock(8);
  const late=join(r,c,'run');
  assert.equal(late.late,true);
  assert.equal(late.batch,run.batch);
  const boosted=act(r,a,'boost').entry;
  reject(r,a,request('boost'),'recover');
  clock(10);
  close(raceStats(boosted,time).distance-raceStats(run,time).distance,surgeSpeed*surgeDuration);
  assert.ok(pose(boosted).walking && resident('kai',[boosted,second]).walking);
  close(gap(pose(boosted),pose(boosted,[boosted],true)),.81);
  r=wake(r,[a,b,c]);
  clock(14);
  const again=act(r,a,'boost').entry;
  close(again.extra,surgeSpeed*surgeDuration);
  const data=JSON.parse(readFileSync(new URL('../data/campus.json',import.meta.url)));
  const decode=coords=>{
    let x=0,y=0;
    const path=[];
    for(let i=0;i<coords.length;i+=2) path.push([(x+=coords[i])/10,(y+=coords[i+1])/10]);
    return path;
  };
  const buildings=data.buildings.filter(b=>!b.skip).map(b=>({outer:decode(b.o),holes:(b.h||[]).map(decode)}));
  const net=outdoorNet(new WalkNet(data),buildings);
  assert.ok(loop.length>150);
  close(gap(loop.at(0),site.arch),0);
  close(gap(loop.at(loop.length),site.arch),0);
  for(let d=0;d<loop.length;d+=.25) {
    const p=loop.at(d);
    assert.ok(net.snap(p.x,p.y,.02),'race leaves the outdoor walk graph');
  }
  clock(75);
  const first=raceStats(again,time),normal=raceStats(second,time);
  assert.ok(first.finish && normal.finish && first.seconds<normal.seconds);
  close(raceStats(again,time+30000).seconds,first.seconds);
  assert.equal(pose(again).pose,'cheer');
  reject(r,a,request('boost'),'recover');
  const restart=join(r,a,'run');
  assert.ok(restart.batch>time);
  const captain=resident('kai',[second,late,restart],restart.batch+1000);
  assert.ok(captain.walking && gap(captain,site.arch)<6,'captain leads the newest batch');
  console.log('PASS · shared countdown, 157 m outdoor lap, AI partner, boost and finish time');
}

{
  clock(0);
  let r=create();
  const a=enter(r,'一排'),b=enter(r,'二排');
  const setup=join(r,a,'photo',{mate:'eli'});
  const other=join(r,b,'photo');
  assert.ok(gap(pose(setup),pose(other))>1);
  assert.equal(pose(setup,[setup],true).pose,'cheer');
  act(r,a,'pose',{action:'smile'});
  const photo=act(r,a,'shutter').entry;
  assert.equal(photo.shot,time+3500);
  assert.deepEqual(b.last(),a.last());
  reject(r,b,request('shutter'),'rate');
  clock(1.5);
  r=wake(r,[a,b]);
  const late=enter(r,'观众');
  assert.equal(late.welcome.activities.find(row=>row.id===a.id).shot-time,2000);
  assert.equal(pose(photo).pose,'smile');
  clock(8);
  assert.ok(act(r,b,'shutter').entry.shot>time);
  assert.ok(r.disconnect(a));
  assert.ok(join(r,late,'photo',{mate:'eli'}));
  console.log('PASS · shared shutter, countdown recovery and freed photo marks · '+maxBytes+' B largest attachment');
}

{
  clock(0);
  let r=create();
  const people=Array.from({length:20},(_,i)=>enter(r,'校友 '+(i+1),'june'));
  const a=people[0],b=people.at(-1);
  const stamp=stop=>({type:'stamp',stop});
  reject(r,a,stamp('cycle'),'tooFar');
  reject(r,b,{type:'style',wear:'other'},'invalid');
  assert.ok(send(r,a,{type:'style',wear:'grad'}));
  assert.deepEqual(b.last(),{type:'style',id:a.id,wear:'grad'});
  const coffee=join(r,a,'coffee',{flavour:'maple'});
  time=coffee.pickup+5000;
  act(r,a,'leave');
  const start=time;
  for(const client of people) assert.ok(send(r,client,{type:'tour',guide:'iris',destination:stampTour.id}));
  r=wake(r,people);
  assert.equal(snapshot(r,a).activity.drink,'maple');
  assert.equal(snapshot(r,a).player.wear,'grad');
  act(r,a,'sip');
  const route=makeTrip('iris',stampTour.id);
  assert.ok(route.length>420 && route.length<446 && route.stops.length===4);
  for(const [i,stop] of route.stops.entries()) {
    const site=stampStops[i];
    assert.equal(stop.id,site.id);
    assert.ok(gap(route.at(stop.at+3),site)<.02);
    time=start+Math.round((stop.at+3)*1000);
    for(const p of people) {
      assert.ok(send(r,p,stamp(site.id)));
      assert.equal(b.last().stamps,(1<<(i+1))-1);
    }
    r=wake(r,people);
  }
  time=start+Math.ceil((route.duration+1)*1000);
  assert.ok(send(r,b,{type:'style',wear:'audio'}));
  for (const p of people) assert.equal(snapshot(r,p).player.stamps,fullBook);
  r.disconnect(b);
  const late=enter(r,'归来');
  assert.equal(late.welcome.self.stamps,undefined);
  assert.equal(late.welcome.players.find(p=>p.id===a.id).stamps,fullBook);
  console.log('PASS · 20 stamp books, four outdoor stops, mid-tour drink, accessories, expiry and hibernation');
}
