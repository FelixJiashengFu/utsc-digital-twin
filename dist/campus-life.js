// The same clock drives patrols in a room, including on a late join. The
// Worker wakes only for real socket events. A passer-by can request attention
// but cannot choose a guide's position, dialogue or the person being greeted.
import {strollAt, nextStrollHub} from './campus-stroll.js?v=775537e84d';
import {homePose, liveBuildings, makeTrip} from './live-paths.js?v=775537e84d';
import {castIds} from './campus-people.js?v=775537e84d';

const nearWalk=liveBuildings.find(b=>b.code==='SL').id;
const clamp=t=>Math.max(0,Math.min(1,t));
const ease=t=>clamp(t)**2*(3-2*clamp(t));
const lerp=(a,b,t)=>a+(b-a)*t;
const turn=(a,b,t)=>a+Math.atan2(Math.sin(b-a),Math.cos(b-a))*t;
const pause=6, resume=24, chat=10, catchup=32;

export function campusLife() {
  let epoch,seed,revision=0;
  const greetings=new Map(), returns=new Map();
  function start(t) {
    epoch=t; seed=Math.floor(t)%65521;
    greetings.clear(); returns.clear(); revision++;
  }
  const seconds=t=>Math.max(0,(t-epoch)/1000);
  // If a walk ends early, the guide takes the shorter mapped way back.
  // Near the plaza, use a short SL loop until the free walk passes the hub.
  function beginReturn(id,dest,at,distance) {
    const trip=makeTrip(id,dest);
    if (!trip || !Number.isFinite(distance) || distance<0 || distance>trip.length) return;
    const backwards=distance<trip.length/2;
    const left=backwards?distance:trip.length-distance;
    const home=at+left/1.46*1000;
    const sync=epoch+1000*nextStrollHub(id,seconds(home)+6,seed);
    const loop=makeTrip(id,nearWalk);
    const laps=Math.floor((sync-home-6000)/1000*1.36/loop.length);
    returns.set(id,{at,dest,distance,backwards,home,sync,loop,laps});
  }
  function released(info,t,point) {
    beginReturn(info.guide,info.destination,t,point.distance);
    greetings.delete(info.guide);
    revision++;
  }
  function walking(id,t) {
    const back=returns.get(id);
    if (!back || t>=back.sync) return strollAt(id,seconds(t),seed);
    if (t<back.home) {
      const trip=makeTrip(id,back.dest);
      const s=back.distance+(back.backwards?-1:1)*1.46*Math.max(0,t-back.at)/1000;
      const p=trip.atDistance(s);
      return {...p,yaw:p.yaw+(back.backwards?Math.PI:0),walking:true,area:null,encounter:null,returning:true};
    }
    const start=homePose(id), end=strollAt(id,seconds(back.sync),seed);
    const ready=back.sync-6000;
    if (back.laps && t<ready) {
      const d=back.laps*back.loop.length*clamp((t-back.home)/(ready-back.home));
      return {...back.loop.atDistance(d%back.loop.length),distance:d,area:'SL',encounter:null};
    }
    const u=clamp((t-ready)/6000);
    const yaw=Math.atan2(end.x-start.x,start.y-end.y);
    return {x:lerp(start.x,end.x,u),y:lerp(start.y,end.y,u),walking:u>0,
      distance:u*Math.hypot(end.x-start.x,end.y-start.y),area:'SL',encounter:null,
      yaw:u?turn(yaw,end.yaw,ease(5*u-4)):start.yaw};
  }
  function at(id,t) {
    const g=greetings.get(id);
    const still=g?.partner?chat:pause, reset=g?.partner?catchup:resume;
    if(!g || t<g.at || t>=g.at+reset*1000) return walking(id,t);
    const dt=(t-g.at)/1000;
    // Animate the turn, hold for a short exchange, then recover the original
    // timeline gradually without skipping a corner or jumping ahead.
    const p=walking(id,g.at+1000*Math.max(0,dt-still)*reset/(reset-still));
    const facing=ease(dt/.55)*(1-ease((dt-still+.45)/.75));
    let encounter=dt<still?null:p.encounter;
    if (g.partner && dt<still) {
      const since=seconds(g.at);
      encounter={partner:g.partner,since,until:since+chat,key:'cross-'+g.at+'-'+[id,g.partner].sort().join('-')};
    }
    return {...p,walking:dt>still && p.walking,yaw:turn(p.yaw,g.yaw,facing),
      greeting:!g.partner && dt<still,encounter};
  }
  function applyGreeting(id,t,yaw,partner) {
    if (!castIds.includes(id) || !Number.isFinite(t) || !Number.isFinite(yaw)) return;
    greetings.set(id,{at:t,yaw,partner:castIds.includes(partner)?partner:null}); revision++;
  }
  // Unplanned encounters use actual positions. Both walkers need a free
  // interval to finish the exchange and ease back onto their own route.
  function crossing(a,b,t,visitor) {
    if(a===b || !castIds.includes(a) || !castIds.includes(b) || seconds(t)<25) return null;
    if(['eli/nora','marcus/mei','iris/olivia'].includes([a,b].sort().join('/'))) return null;
    const p=at(a,t),q=at(b,t);
    const d=Math.hypot(p.x-q.x,p.y-q.y);
    if (d<1.18 || d>3.22 || (!p.walking && !q.walking) || p.area!==q.area ||
        Math.hypot(visitor.x-p.x,visitor.y-p.y)>18) return null;
    for(const id of [a,b]) {
      if(t-(greetings.get(id)?.at??-Infinity)<40000) return null;
      for(let s=-15;s<=catchup;s+=3) if(walking(id,t+s*1000).encounter) return null;
      if (walking(id,t+catchup*1000).encounter) return null;
    }
    const yaw=Math.atan2(q.x-p.x,p.y-q.y);
    return {type:'crossing',a,b,at:t,yaw};
  }
  function applyCrossing({a,b,at:t,yaw}) {
    applyGreeting(a,t,yaw,b);
    applyGreeting(b,t,yaw+Math.PI,a);
  }
  function greet(id,p,t) {
    const past=greetings.get(id);
    if (!castIds.includes(id) || t-epoch<8000 || (past && t-past.at<(past.partner?40000:30000))) return null;
    const pose=at(id,t);
    const metres=Math.hypot(p.x-pose.x,p.y-pose.y);
    if (metres>4.6 || metres<.6 || pose.encounter) return null;
    // Let an upcoming two-person conversation take precedence.
    for(let i=4;i<=24;i+=4) if(walking(id,t+i*1000).encounter) return null;
    const yaw=Math.atan2(p.x-pose.x,pose.y-p.y);
    applyGreeting(id,t,yaw);
    return {type:'hello',guide:id,id:p.id,at:t,yaw,area:pose.area};
  }
  function snapshot(t) {
    const idle=[],waves=[];
    for(const [id,w] of returns) if(t<w.sync) idle.push([id,w.dest,w.at,w.distance]);
    for(const [id,g] of greetings) if(t-g.at<(g.partner?40000:30000)) waves.push([id,g.at,g.yaw,g.partner]);
    return {epoch,idle,waves};
  }
  function restore(s,t) {
    if(!s || !Number.isFinite(s.epoch) || s.epoch<0 || s.epoch>t || !Array.isArray(s.idle) || !Array.isArray(s.waves)) return;
    start(s.epoch);
    for(const row of s.idle) if(Array.isArray(row) && castIds.includes(row[0]) &&
      Number.isFinite(row[2]) && row[2]<=t) beginReturn(...row);
    for(const row of s.waves) if(Array.isArray(row) && row[1]<=t) applyGreeting(...row);
  }
  function depart(id) { returns.delete(id); greetings.delete(id); revision++; }
  return {start,at,greet,crossing,applyCrossing,applyGreeting,snapshot,restore,released,depart,seconds,
    get revision(){return revision;},get epoch(){return epoch;}};
}
