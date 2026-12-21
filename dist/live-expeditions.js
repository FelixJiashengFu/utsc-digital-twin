// The room owns the clock and roster. Clients sample the same mapped trail
// between events, even if a browser was sleeping or joined after departure.
import { makeTrip } from './live-paths.js?v=551a6b60f8';
import { castIds } from './campus-people.js?v=551a6b60f8';

export const guidesOnline = castIds;
export const elapsed = (walk,now) => Math.max(0,(now-walk.start)/1000);

export function riderPose(trip, guide, rider) {
  const gap = 1.85 + rider.seat * 1.12;
  const d = guide.distance - gap;
  const from = rider.from;
  if (d<=0) {
    return {...from, distance:0, walking:false, yaw:Math.atan2(guide.x-from.x,from.y-guide.y)};
  }
  const p = trip.atDistance(d);
  // The first few metres bring people in from their different meeting spots.
  const mix = Math.min(1,d/3.5);
  const x=from.x+(p.x-from.x)*mix, y=from.y+(p.y-from.y)*mix;
  const yaw = mix<1 || !guide.walking ? Math.atan2(guide.x-x,y-guide.y) : p.yaw;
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
      const t=now();
      life.released(walks.get(rider.guide).info,t,resolve(rider.guide,t));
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
    const {x,y} = free && nearby<4.8 && nearby>1 ? player : spawn(leader,player);
    const taken=new Set([...riders.values()].filter(r=>r.guide===guide).map(r=>r.seat));
    let seat=0;
    while(taken.has(seat)) seat++;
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
