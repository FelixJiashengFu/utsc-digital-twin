// All clients sample these places in campus metres and use the room clock.
// No per-frame pose packets, inferred identities or external game services.
import {sampleWalk} from './escort-path.js?v=775537e84d';
import {festivalSite as site} from './festival-site.js?v=775537e84d';

export const kinds=['bench','coffee','concert','run','photo'];
export const drinks=['maple','ice','cocoa'];
export const poses=['wave','cheer','dance','clap','smile','heart','bow'];
export const BPM=120;
export const clamp=n=>Math.max(0,Math.min(1,n));
export const ease=n=>clamp(n)**2*(3-2*clamp(n));
const pi=Math.PI;
const turn=(a,b,t)=>a+Math.atan2(Math.sin(b-a),Math.cos(b-a))*ease(t);
const {stage,coffee,photo,arch,seats}=site;
const ahead=(p,d)=>({x:p.x+Math.sin(p.yaw)*d,y:p.y-Math.cos(p.yaw)*d,yaw:p.yaw});
const points=list=>sampleWalk(list.map(([x,y])=>[x,y,0]));
const still=(p,pose='stand',extra={})=>({x:p.x,y:p.y,yaw:p.yaw,walking:false,distance:0,pose,...extra});
const pulse=(s,d=2.4)=>ease(s/.78)*ease((d-s)/.82);
const mod=(n,m)=>(n%m+m)%m;

// Positions are derived from the same outdoor walk graph as the regular
// campus. Start halfway along the approach under the real 3D arch.
export const loop=points([
  [arch.x,arch.y],[-47.2,23.8],[-56,28.3],[-49.2,70.2],[-46.4,71.1],
  [-42.9,70.2],[-38.8,68],[-32,62.5],[-22.4,53.4],[-9.1,41.8],[-13.8,36.5],
  [-19.9,29.5],[-29.9,14.7],[-31.9,14],[arch.x,arch.y],
]);
export const musicBeat=(epoch,t)=>(t-epoch)*BPM/60000;
export const raceSpeed=2.8, surgeSpeed=.8, surgeDuration=1.5, surgeWait=5500;
// Two neighbours start together. Alternate inner and outer lanes, leaving
// 5.3 s before reusing either lane. Even ten perfectly timed 1.2 m boosts
// save only 4.29 s, so overtakes always take place in separate lanes.
const waveMs=2650;
const heat=a=>Math.floor((a.waveSlot??a.slot??0)/2);
const outer=slot=>Math.floor(slot/2)%2;
export function assignRunSlot(rows,batch,mate,slot=0,t=batch) {
  // Finished runners retain their spot beside the arch. A new race gets
  // a fresh countdown, even if some earlier finishers are still watching.
  const entries=rows.filter(a=>a.kind==='run' && a.batch===batch);
  const first=entries[0];
  const parity=first ? (outer(first.slot)+heat(first)+outer(slot))%2 : 0;
  const taken=new Set(entries.flatMap(a=>{
    const n=a.waveSlot??a.slot;
    return a.mate ? [n,n+1] : [n];
  }));
  for(let n=parity*2+slot%2;n<24;n+=4) {
    // Late arrivals share an existing wave's progress. Do not put someone
    // straight onto a podium vacated by a finisher returning for another lap.
    if(t>=batch+Math.floor(n/2)*waveMs+1000*(loop.length/raceSpeed-1)) continue;
    if(!taken.has(n) && (!mate || !taken.has(n+1))) return n;
  }
  return null;
}
export function raceStats(a,t) {
  const start=a.batch+heat(a)*waveMs;
  const sec=Math.max(0,(t-start)/1000);
  const burst=a.boost!=null?clamp((t-a.boost)/1000/surgeDuration)*surgeDuration:0;
  const speedBonus=(a.extra||0)+burst*surgeSpeed;
  const dist=Math.min(loop.length,raceSpeed*sec+speedBonus);
  const finish=dist>=loop.length;
  let time=sec;
  if(finish) {
    time=(loop.length-speedBonus)/raceSpeed;
    // If a boost crosses the finish, solve for the first crossing, rather
    // than continuing to improve the result after the player has finished.
    if(a.boost!=null && time<(a.boost-start)/1000+surgeDuration)
      time=(loop.length-(a.extra||0)+surgeSpeed*(a.boost-start)/1000)/(raceSpeed+surgeSpeed);
  }
  return {distance:dist,seconds:time,finish,start,countdown:Math.max(0,(start-t)/1000),
    cooldown:a.boost==null?0:Math.max(0,(a.boost+surgeWait-t)/1000)};
}
// Round sharp junctions with a moving average so the inside lanes stay
// ordered through bends. Straight stretches, including the gate, are exact.
const along=d=>loop.at(mod(d,loop.length));
function lanePoint(metres,lane) {
  let x=0,y=0;
  for(let i=-3;i<=3;i++) {
    const p=along(metres+i);
    x+=p.x; y+=p.y;
  }
  const prev=along(metres-3.5),next=along(metres+3.5);
  const yaw=Math.atan2(next.x-prev.x,prev.y-next.y);
  return {x:x/7+Math.cos(yaw)*lane,y:y/7+Math.sin(yaw)*lane,yaw};
}
function finishLane(slot,lane,seconds) {
  // Outer lanes peel off first. Inner lanes continue before peeling away.
  // Every spectator spot has its own exit, with space for the next heat.
  const captain=slot<0, row=Math.floor(slot/4);
  const stop=captain ? 13.1 : (outer(slot)?5.58:11.5)-row*.96;
  const edge=captain ? 2.43 : Math.sign(lane)*2.43;
  const straight=stop-.89;
  const diagonal=Math.hypot(.89,edge-lane);
  const length=straight+diagonal;
  const covered=Math.min(length,seconds*2.6);
  const u=clamp((covered-straight)/diagonal);
  const p=lanePoint(Math.min(straight,covered)+.89*u,lane+(edge-lane)*u);
  const leaving=p.yaw+Math.atan2(edge-lane,.89);
  p.yaw=turn(turn(p.yaw,leaving,(covered-straight+.5)/.85),
    p.yaw+Math.PI,(covered-straight-diagonal+.45)/.45);
  return still(p,covered<length?'jog':'cheer',{distance:loop.length+covered,walking:covered<length});
}
function runner(a,t,slot,captain=false) {
  if(captain) {
    const seconds=(t-a.batch)/1000;
    const lead=2,pace=3.10,lap=(loop.length-lead)/pace;
    if(seconds>=lap) return finishLane(-1,0,seconds-lap);
    const d=lead+Math.max(0,seconds)*pace;
    return still(lanePoint(d,0),seconds<0?'stand':'jog',{walking:seconds>=0,distance:d});
  }
  const lane=(slot%2===0?-1:1)*(outer(slot)?1.215:.405);
  const {start,distance,finish,seconds,countdown}=raceStats(a,t);
  if(finish) return finishLane(slot,lane,Math.max(0,(t-start)/1000-seconds));
  if(countdown>0) {
    const row=heat(a), initial=1.04*(1+row);
    const behind=Math.min(initial,countdown*1040/waveMs);
    return still(lanePoint(-behind,lane),'stand',{walking:behind<initial,distance:initial-behind});
  }
  return still(lanePoint(distance,lane),'jog',{walking:true,distance});
}

const photos=photo.rows.flatMap((row,i)=>(i===1?[-.5,.5,-1.5,1.5,-2.5,2.5]:[0,-1,1,-2,2,-3,3])
  .map(col=>({x:photo.x+col*1.14,y:row.y,yaw:0})));
export function photoShift(entries) {
  const marks=entries.filter(a=>a.kind==='photo').flatMap(a=>a.mate?[a.slot,a.plus]:[a.slot]);
  if(!marks.length || marks.some(slot=>slot>6)) return 0;
  const xs=marks.map(i=>photos[i].x);
  return photo.x-(Math.min(...xs)+Math.max(...xs))*.5;
}
const danceSpots=[];
for (let row=0;row<4;row++) for(const col of [0,-1,1,-2,2])
  danceSpots.push({x:site.dance.x+col*1.84+(row%2 ? .22 : -.22),y:27.98-row*1.5,yaw:pi});
for (const col of [-2,-1,1,2]) danceSpots.push({x:site.dance.x+col*1.87,y:29.65,yaw:pi});
export const capacity={bench:4,coffee:5,concert:danceSpots.length,run:22,photo:photos.length};
export const benchSeat=n=>seats[n+2];
export const seatFront=(seat,d=.4)=>ahead(seat,d);
export const sipLevel=(s,t)=>s?.sip?pulse((t-s.sip)/1000):0;
export function coffeeSlot(t,epoch,after) {
  // Leave a clear gap around each of the two residents' coffee breaks.
  let at=Math.max(t+2500,after+5600);
  const phase=mod(at-epoch-18000,24000);
  if(phase<5800) at+=5800-phase;
  else if(phase>18200) at+=24000-phase+5800;
  return at;
}
function seatPosition(seat,time,leaving,flavour,sip,look) {
  const f=seatFront(seat,.4);
  if(time<1.05) {
    const u=ease(time/1.05);
    return still(ahead(f,(1-u)*.48),'stand',{yaw:seat.yaw,walking:u<1,distance:.48*u,flavour});
  }
  const weight=Math.min(clamp((time-1.05)/1.12),clamp(leaving/1.12));
  return still(seat,'sit',{weight,look,flavour,sip,seatHeight:site.seatHeight});
}
function service(t,at,flavour,server) {
  const s=(t-at)/1000;
  const pose=server?coffee.barista:coffee.customer;
  return still(pose,'serve',{flavour:(server?s<0:s>=0)?flavour:null,
    sip:ease((s+1.05)/.88)*ease((1.1-s)/.95),look:server ? .1 : 0,serving:true});
}
function go(path,time,duration,flavour,finalYaw) {
  const d=clamp(time/duration)*path.length;
  const p=path.at(d);
  if(finalYaw!=null) p.yaw=turn(p.yaw,finalYaw,(time-duration+.62)/.62);
  return still(p,'stand',{walking:true,distance:d,flavour});
}

export function scheduledOrder(epoch,t) {
  const sequence=Math.round((t-epoch-18000)/24000);
  const when=epoch+18000+sequence*24000;
  return {when,who:mod(sequence,2)?'sam':'june',flavour:drinks[mod(sequence,3)],sequence};
}
export function allOrders(rows) {
  return rows.filter(a=>a.kind==='coffee').flatMap(a=>{
    const orders=[{when:a.pickup,who:a.id,slot:a.slot,flavour:a.flavour}];
    if(a.mate) orders.push({when:a.second,who:a.mate,slot:a.plus,flavour:a.flavour});
    return orders;
  }).sort((a,b)=>a.when-b.when);
}
function queuePoint(order,orders,epoch,t) {
  const other=scheduledOrder(epoch,t);
  const rankAt=u=>orders.reduce((n,r)=>n+(r.when<order.when?1-ease((u-r.when-1550)/850):0),0)+
    (other.when<order.when?ease((u-other.when+8400)/1200)*(1-ease((u-other.when-1550)/850)):0);
  const s=(t-order.when)/1000;
  if(s>=-1.24 && s<1.16) return service(t,order.when,order.flavour,false);
  if(s>=1.16) {
    const x=coffee.customer.x+2.55*Math.cos(order.slot*.31);
    const y=coffee.customer.y-2.55*Math.sin(order.slot*.31);
    const d=Math.hypot(x-coffee.customer.x,y-coffee.customer.y);
    if (s<1.16+d/1.35) {
      return go(points([[coffee.customer.x,coffee.customer.y],[x,y]]),s-1.16,d/1.35,order.flavour,-.2);
    }
    return still({x,y,yaw:-.2},'drink',{flavour:order.flavour,sip:Math.max(pulse(s-3.4),sipLevel(order,t))});
  }
  const wait=rankAt(t);
  const dx=1.1*wait+(1-ease((s+3.25)/1.6))*.9;
  return still({x:coffee.customer.x-dx,y:coffee.customer.y-.32*Math.min(dx,1)-.68*clamp((dx-2.6)/1.15),yaw:turn(pi/2,pi,1-Math.min(dx,1))},
    'stand',{distance:10-dx,walking:(Math.abs(rankAt(t-40)-wait)>.0002 || (s>-3.25 && s<-1.65))});
}

const walkToCart=[0,1].map(i=>{
  const seat=seatFront(seats[i]),{x,y}=coffee.customer;
  return points([[seat.x,seat.y],...(i?[]:[[-27.54,28.84]]),[-27.9,29.76],[-27.15,30.48],[x,31.15],[x,y]]);
});
const walkBack=[0,1].map(i=>{
  const seat=seatFront(seats[i]),{x,y}=coffee.customer;
  return points([[x,y],[-26.15,31.35],[-26.72,30.39],[-27.92,29.58],...(i?[]:[[-27.54,28.84]]),[seat.x,seat.y]]);
});
export function residentAt(id,epoch,t,rows,orders=allOrders(rows)) {
  const s=(t-epoch)/1000, beat=musicBeat(epoch,t);
  if (id==='theo') return still(stage.artist,mod(beat,16)<4?'clap':'dance',{stage:true,beat});
  if (id==='kai') {
    const run=rows.reduce((r,a)=>a.kind==='run' && (!r || r.batch<a.batch)?a:r,null);
    if(run) return runner(run,t,-1,true);
    const cycle=mod(s,16);
    return still({x:site.dance.x+.06,y:29.54,yaw:.12},cycle<10?'dance':'cheer',{beat});
  }
  if(id==='lina') {
    const sale=[scheduledOrder(epoch,t),...orders].find(o=>t>=o.when-2800 && t<o.when+1200);
    if (sale) return service(t,sale.when,sale.flavour,true);
    return still(coffee.barista,'stand',{look:Math.sin(s*.6)*.38});
  }
  const seat=id==='june'?1:0;
  const first=seat?18:42;
  const offset=Math.floor((s-first+12)/48);
  const local=s-first-48*offset;
  const stamp=t-local*1000;
  const flavour=drinks[mod(Math.round((stamp-epoch-18000)/24000),3)];
  if(local>=-8 && local<-6.7)
    return still(seats[seat],'sit',{weight:clamp((-local-6.7)/1.3),seatHeight:site.seatHeight});
  if(local>=-6.7 && local<-1.35) return go(walkToCart[seat],local+6.7,5.35,null,pi);
  if(local>=-1.35 && local<1.15) return service(t,stamp,flavour,false);
  if(local>=1.15 && local<6.3) return go(walkBack[seat],local-1.15,5.15,flavour,seats[seat].yaw);
  const u=mod(local,48);
  return still(seats[seat],'sit',{weight:clamp((u-6.3)/1.2),seatHeight:site.seatHeight,
    look:(seat ? -.76 : .76)+.11*Math.sin(s*.6),flavour:u<30?flavour:null,sip:pulse(u-8)+pulse(u-20)});
}

export function activityPose(a,t,epoch,orders,friend=false,shift=0) {
  const slot=friend?a.plus:a.slot;
  const s=(t-a.start)/1000;
  const beat=musicBeat(epoch,t);
  if(a.kind==='bench') return seatPosition(benchSeat(slot),s,a.end?(a.end-t)/1000:20,friend?a.friendDrink:a.drink,
    friend?pulse(mod(s+6,13)-10):sipLevel(a,t),slot%2 ? -.44 : .44);
  if(a.kind==='coffee') return queuePoint({who:friend?a.mate:a.id,when:friend?a.second:a.pickup,slot,flavour:a.flavour,sip:a.sip},orders,epoch,t);
  if(a.kind==='run') return runner(a,t,slot);
  if(a.kind==='concert') {
    const p=danceSpots[slot];
    const gesture=t-a.clap<950?'clap':a.action||'dance';
    return still({...p,yaw:pi+(p.x-site.dance.x)*.08},gesture,{beat});
  }
  if(a.kind==='photo') {
    const pose=friend?'cheer':a.action||'wave';
    const x=photos[slot].x+shift;
    return still({...photos[slot],x},pose,{beat,look:(x-photo.x)*-.095});
  }
  return null;
}
// Leave a clear space for the next reservation. These are the aisles
// between rows, the apron below the photo steps and the cafe's east exit.
// Prefer the closest clear mark so a participant doesn't cross the square.
export function releasePoint(a,p,others=[]) {
  const choices=[];
  const add=(x,y,yaw)=>choices.push({x,y,yaw});
  if(a.kind==='bench') {
    const front=seatFront(benchSeat(a.slot),.82);
    if(!p) return front;
    choices.push(front);
    for(const seat of seats.slice(2)) choices.push(seatFront(seat,.82));
  }
  if(a.kind==='coffee' || a.kind==='bench') {
    for(let row=0;row<3;row++) for(let i=0;i<7;i++) add(-23.24+row,30.82+i*.93,-1.5);
    for(let i=0;i<4;i++) add(-28.98+i*.97,30.03,Math.PI);
  } else if(a.kind==='photo') {
    for(let row=0;row<3;row++) for(let i=-4;i<=4;i++) add(photo.x+i*.91,27.68-row*.85,0);
  } else if(a.kind==='concert') {
    for(let row=0;row<4;row++) for(let i=-4;i<=4;i++) add(site.dance.x+i*.93,28.74-row*1.5,Math.PI);
  } else if(a.kind==='run') {
    // Do not displace a runner who opts out mid-course. Step out of the
    // finish pens once the runners have stopped cheering by the arch.
    if(p.pose==='cheer') {
      const sign=a.slot%2===0?-1:1;
      for(let i=0;i<13;i++) for(const side of [sign,-sign])
        choices.push(lanePoint(5.65+i*.76,side*3.42));
    }
  }
  if(!choices.length) return {x:p.x,y:p.y,yaw:p.yaw};
  const gap=(u,v)=>Math.hypot(u.x-v.x,u.y-v.y);
  const ranked=choices.sort((u,v)=>gap(u,p)-gap(v,p));
  return ranked.find(q=>others.every(o=>gap(o,q)>.72)) || ranked[0];
}
