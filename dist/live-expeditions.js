// The room owns the clock and roster. Clients sample the same mapped trail
// between events, even if a browser was sleeping or joined after departure.
import { makeTrip } from './live-paths.js?v=775537e84d';
import { castIds } from './campus-people.js?v=775537e84d';

export const guidesOnline = castIds;
export const elapsed = (walk,now) => Math.max(0,(now-walk.start)/1000);

function queueGap(trip,guide,seat) {
  // Allow space at the last bend into the meeting point. The longer trips
  // have room for a normal walking stride between all twenty visitors.
  const reserve=guide==='mei' ? 2.4 : 1.05;
  const stride=trip.approach ? Math.min(1.12,(trip.length-reserve-1.85)/19) : 1.12;
  return 1.85+seat*stride;
}

// A follower traverses the stop continuously, unlike the guide who pauses
// and turns in place. Blend the travel heading across both legs of the bend.
function travelYaw(trip,d,yaw) {
  let near=trip.approach ? Math.abs(d) : Infinity;
  for(const s of trip.stops) if(s.turnaround) near=Math.min(near,Math.abs(d-s.distance));
  if(near>=1.75) return yaw;
  const at=s=>s<0 && trip.approach ? trip.approach.at(-s) : trip.atDistance(s);
  const a=at(d-.52),b=at(d+.52);
  const delta=Math.atan2(b.x-a.x,a.y-b.y)-yaw;
  return yaw+Math.atan2(Math.sin(delta),Math.cos(delta))*Math.min(1,1.75-near);
}

export function riderPose(trip, guide, rider) {
  const gap=queueGap(trip,rider.guide,rider.seat);
  const d = guide.distance - gap;
  if(trip.approach) {
    const {x,y,yaw}=d<0 ? trip.approach.at(-d) : trip.atDistance(d);
    const heading=guide.walking ? travelYaw(trip,d,yaw+(d<0?Math.PI:0)) : Math.atan2(guide.x-x,y-guide.y);
    return {x,y,yaw:heading,distance:guide.distance,walking:guide.walking};
  }
  const from = rider.from;
  if (d<=0) {
    return {...from, distance:0, walking:false, yaw:Math.atan2(guide.x-from.x,from.y-guide.y)};
  }
  const p = trip.atDistance(d);
  // The first few metres bring people in from their different meeting spots.
  const mix = Math.min(1,d/3.5);
  const x=from.x+(p.x-from.x)*mix, y=from.y+(p.y-from.y)*mix;
  const yaw = mix<1 || !guide.walking ? Math.atan2(guide.x-x,y-guide.y) : travelYaw(trip,d,p.yaw);
  return {x,y,yaw,distance:d,walking:guide.walking};
}

export function expeditions({now,players,broadcast,spawn,life}) {
  const walks = new Map(), riders = new Map();
  function summary() {
    const serverNow=now();
    return {serverNow, street:life.snapshot(serverNow), walks:[...walks.values()].map(w=>w.info), riders:[...riders.values()]};
  }
  function publish() {
    broadcast({type:'expeditions',...summary()});
  }
  function resolve(guide,time=now()) {
    const w=walks.get(guide);
    return w ? w.trip.at(elapsed(w.info,time)) : life.at(guide,time);
  }
  function locate(id,time=now()) {
    const rider=riders.get(id);
    if(!rider) return players.get(id);
    const w=walks.get(rider.guide);
    return riderPose(w.trip,resolve(rider.guide,time),rider);
  }
  function detach(id) {
    const rider=riders.get(id);
    if(!rider) return;
    const p=players.get(id);
    if(p) {
      const {x,y,yaw}=locate(id);
      Object.assign(p,{x,y,yaw,walking:false});
    }
    riders.delete(id);
    if (![...riders.values()].some(r=>r.guide===rider.guide)) {
      const {info,trip}=walks.get(rider.guide);
      // A sleeping room may only hear about the finish on the next event.
      // Anchor the return to the shared end time, just as each viewer does.
      const t=now(), end=info.start+trip.duration*1000;
      life.released(info,Math.min(t,end),t>=end?trip.at(trip.duration):resolve(rider.guide,t));
      walks.delete(rider.guide);
    }
  }
  function drop(id) {
    if (!riders.has(id)) return;
    detach(id);
    publish();
  }
  function expire() {
    const time=now();
    let changed=false;
    for (const [g,w] of walks) if (elapsed(w.info,time)>=w.trip.duration) {
      for (const r of riders.values()) if(r.guide===g) detach(r.id);
      walks.delete(g);
      changed=true;
    }
    if(changed) publish();
  }
  function board(player,guide,destination) {
    expire();
    if(!guidesOnline.includes(guide) || typeof destination!=='string') return 'invalid';
    let w=walks.get(guide);
    if (w && w.info.destination!==destination) return 'busy';
    if (riders.get(player.id)?.guide===guide) return 'aboard';
    if(!w) {
      const trip=makeTrip(guide,destination);
      if(!trip) return 'invalid';
      w={trip,info:{guide,destination,start:now()}};
      life.depart(guide);
      walks.set(guide,w);
    }
    detach(player.id);
    const leader=resolve(guide);
    const nearby = Math.hypot(leader.x-player.x,leader.y-player.y);
    const free=[...riders.values()].every(r=>Math.hypot(r.from.x-player.x,r.from.y-player.y)>1);
    const taken=new Set([...riders.values()].filter(r=>r.guide===guide).map(r=>r.seat));
    let seat=0;
    while(taken.has(seat)) seat++;
    const {x,y}=w.trip.approach ? w.trip.approach.at(queueGap(w.trip,guide,seat))
      : free && nearby<4.8 && nearby>1 ? player : spawn(leader,player);
    riders.set(player.id,{id:player.id,guide,seat,from:{x,y}});
    publish();
    return null;
  }
  function save(id) {
    const rider=riders.get(id);
    if (!rider) return null;
    return {...rider,...walks.get(rider.guide).info};
  }
  function restore(id,v) {
    if (!v || v.id!==id || !guidesOnline.includes(v.guide) || typeof v.destination!=='string' ||
        !Number.isFinite(v.start) || v.start>now() || !Number.isInteger(v.seat) || v.seat<0 || v.seat>=20 ||
        !Number.isFinite(v.from?.x) || !Number.isFinite(v.from?.y) || v.from.x< -1167 || v.from.x>1165 ||
        Math.abs(v.from.y)>1388 || [...riders.values()].some(r=>r.guide===v.guide && r.seat===v.seat)) return;
    const {guide,destination,start,seat,from}=v;
    let w=walks.get(guide);
    if(!w) {
      const trip=makeTrip(guide,destination);
      if(!trip) return;
      w={trip,info:{guide,destination,start}};
      walks.set(guide,w);
    }
    if(w.info.start===start && w.info.destination===destination) riders.set(id,{id,guide,seat,from:{x:from.x,y:from.y}});
  }
  return {summary, resolve, locate, board, drop, expire, save, restore,
    riding:id=>riders.has(id),leading:id=>walks.has(id), get active(){return walks.size>0;}};
}
