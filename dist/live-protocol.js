// One ephemeral room for a Node WebSocket server or a hibernating Durable Object.
// Identity is a server-issued connection ID. Display profiles are self-reported.
import { expeditions, guidesOnline } from './live-expeditions.js?v=775537e84d';
import { guideAnswer } from './live-dialogue.js?v=775537e84d';
import { campusLife } from './campus-life.js?v=775537e84d';
import { festivalRoom } from './festival-room.js?v=775537e84d';
import { wearableOptions } from './wearable-options.js?v=775537e84d';
import { roomReactions,offerLife } from './room-reactions.js?v=775537e84d';
import { stampStops,fullBook,canStamp } from './trail-book.js?v=775537e84d';
import { avatarIds } from './campus-people.js?v=775537e84d';
import { hostById,hostReply } from './festival-people.js?v=775537e84d';
import { activityReply } from './campus-conversation.js?v=775537e84d';
export const LIVE_LIMIT = 20;
export const LIVE_COLORS = Object.freeze(['#58dcc7','#ffbb62','#a595f9','#62baff','#fa8094','#a8d46f']);
const avatars = avatarIds;
const maxBytes = 4096;
const encoder = new TextEncoder();
const decoder = new TextDecoder('utf-8',{fatal:true});

function parse(raw) {
  try {
    if (typeof raw === 'string') {
      if (raw.length > maxBytes || encoder.encode(raw).byteLength > maxBytes) return null;
    } else {
      if (!(raw instanceof ArrayBuffer || ArrayBuffer.isView(raw)) || raw.byteLength > maxBytes) return null;
      raw = decoder.decode(raw);
    }
    const msg = JSON.parse(raw);
    return msg && typeof msg.type === 'string' ? msg : null;
  } catch { return null; }
}

// Keep display text as plain text. Clients must render fields with textContent.
// Fold cosmetic variants only for nickname comparison, never as proof of identity.
const key = name => name.normalize('NFKC').replace(/[\s\p{Default_Ignorable_Code_Point}]/gu,'').toUpperCase().toLowerCase();
function clean(value,limit) {
  if (typeof value!=='string' || /[\p{Cc}\p{Cs}\p{Bidi_Control}]/u.test(value)) return null;
  const text = value.normalize('NFC').trim().replace(/\s+/gu,' ');
  return [...text].length <= limit ? text : null;
}
function profile(msg) {
  const name = clean(msg.name,20);
  const major = clean(msg.major === undefined ? '' : msg.major,40);
  const year = msg.year === undefined ? '' : msg.year;
  if (!name || !key(name) || major===null || typeof year!=='string' || (year!=='' && !/^\d{4}$/.test(year))) return null;
  if (!avatars.includes(msg.avatar) || !LIVE_COLORS.includes(msg.color)) return null;
  if (msg.wear!=null && msg.wear!=='' && !wearableOptions.some(v=>v.id===msg.wear)) return null;
  return {name,year,major,avatar:msg.avatar,color:msg.color,...(msg.wear?{wear:msg.wear}:{})};
}

const inside = (x,y) => Number.isFinite(x) && Number.isFinite(y) && x>=-1167 && x<=1165 && y>=-1388 && y<=1388;
function pose({x,y,yaw,walking}) {
  if (!inside(x,y) || !Number.isFinite(yaw) || typeof walking!=='boolean') return null;
  return {x,y,yaw:Math.abs(yaw)<=Math.PI?yaw:Math.atan2(Math.sin(yaw),Math.cos(yaw)),walking};
}
const distance = (a,b) => Math.hypot(a.x-b.x,a.y-b.y);

// Four outdoor paths radiating from the Student Centre junction. Use the
// nearest free position, including after a visitor leaves or walks away.
function* arrivals(target) {
  if (!target) {
    for (let i=0;i<5;i++) {
      for (const [dx,dy] of [[7.3,-4.9],[-11.1,-10],[7.2,9.1],[-9.8,4.6]]) {
        const scale = (1.8+i*1.5)/Math.hypot(dx,dy);
        yield {x:-14.7+dx*scale,y:-30.7+dy*scale,yaw:Math.atan2(-dx,dy),walking:false};
      }
    }
  } else {
    for (const radius of [1.6,3.2,4.8]) {
      for (let i=0;i<radius*4;i++) {
        const angle = target.yaw + 2*Math.PI*i/Math.ceil(radius*4);
        const dx = Math.sin(angle), dy = -Math.cos(angle);
        const x = target.x+radius*dx, y = target.y+radius*dy;
        if (inside(x,y)) yield {x,y,yaw:Math.atan2(-dx,dy),walking:false};
      }
    }
  }
}

// Token buckets represented by their next debt-free timestamp in milliseconds.
// This form survives hibernation and doesn't require a timer per connection.
function take(state,kind,t,cost,capacity=cost) {
  const next = Math.max(t,state.until[kind] ?? t) + cost;
  if (next > t+capacity+.001) return false;
  state.until[kind] = next;
  return true;
}

export function createRoom({now=Date.now,id=()=>crypto.randomUUID()}={}) {
  const peers = new Map();
  const players = new Map();
  const life=campusLife();
  const trips=expeditions({players,now,broadcast,spawn,life});
  const festival=festivalRoom({players,now,broadcast,life,trips});
  const reactions=roomReactions({peers,players,trips,festival,life,send,broadcast,take});
  const locate=(id,t)=>festival.position(id,t)||(guidesOnline.includes(id)?trips.resolve(id,t):trips.locate(id,t));
  function disconnect(peer) {
    const state = peers.get(peer);
    if (!state) return false;
    peers.delete(peer);
    if (state.player) {
      festival.disconnect(state.player.id);
      trips.drop(state.player.id);
      players.delete(state.player.id);
      broadcast({type:'leave',id:state.player.id});
    }
    return true;
  }
  function send(peer,msg) {
    try { peer.send(JSON.stringify(msg)); return true; }
    catch { disconnect(peer); return false; }
  }
  function broadcast(msg,except) {
    const text = JSON.stringify(msg), failed = [];
    for (const [peer,state] of peers) {
      if (!state.player || peer===except) continue;
      try { peer.send(text); } catch { failed.push(peer); }
    }
    // Deliver the current event to everyone before any resulting leave.
    for (const peer of failed) disconnect(peer);
  }
  function error(peer,code,extra) {
    send(peer,{type:'error',code,...extra});
    return false;
  }
  function close(peer,code,reason) {
    error(peer,reason);
    disconnect(peer);
    try { peer.close(code,reason); } catch { /* transport already closed */ }
    return false;
  }
  function connect(peer) {
    if (peers.has(peer)) return false;
    if (peers.size>=LIVE_LIMIT) return close(peer,4001,'full');
    peers.set(peer,{player:null,until:{}});
    return true;
  }
  function taken(name) {
    const folded = key(name);
    for (const p of players.values()) if (key(p.name)===folded) return true;
    return false;
  }
  function spawn(target,visitor) {
    let best, maxGap = -1;
    const t=now();
    const occupied=[...players.values()].filter(p=>p!==visitor).map(p=>locate(p.id,t));
    for (const g of avatars) occupied.push(locate(g,t));
    for (const place of arrivals(target)) {
      let gap = Infinity;
      for (const p of occupied) gap=Math.min(gap,distance(place,p));
      if (gap>=1.15) return place;
      if (gap>maxGap) { best=place; maxGap=gap; }
    }
    return best;
  }
  function join(peer,state,msg) {
    if (state.player) return error(peer,'joined');
    const info = profile(msg);
    if (!info) return error(peer,'profile');
    if (taken(info.name)) return error(peer,'duplicate');
    const uid = String(id());
    if (!uid || players.has(uid)) return error(peer,'invalid');
    if (!players.size) life.start(now());
    festival.expire(now());
    trips.expire();
    const player = {id:uid,...info,...spawn()};
    if (!send(peer,{type:'welcome',self:player,players:[...players.values()],stage:trips.summary(),activities:festival.list()})) return false;
    state.player = player;
    players.set(uid,player);
    broadcast({type:'join',player},peer);
    return true;
  }
  function ask(peer,state,p,msg,t) {
    const guide=msg.guide, text=clean(msg.text,240);
    if (!avatars.includes(guide) || !text || !key(text)) return error(peer,'invalid');
    if (!take(state,'ask',t,2400) || !take(state,'chat',t,1000)) return error(peer,'rate');
    const lang=msg.lang==='zh'?'zh':'en';
    const host=hostById.get(guide);
    const response=activityReply(guide,text,lang,festival.get(p.id));
    if(host || response) {
      state.context=null;
      broadcast({type:'question',id:p.id,guide,text});
      broadcast({type:'answer',id:p.id,guide,...(response||hostReply(host,text,lang))});
      return true;
    }
    const context=state.context;
    const previous=context?.guide===guide && t-context.at<120000 ? context.destination : null;
    const answer=guideAnswer(guide,text,lang,previous);
    state.context={guide,destination:answer.destination,at:t};
    broadcast({type:'question',id:p.id,guide,text});
    broadcast({type:'answer',id:p.id,guide,text:answer.text,destination:answer.destination});
    return true;
  }
  function message(peer,raw) {
    const state = peers.get(peer);
    if (!state) return false;
    const t = now();
    if (!take(state,'total',t,62.5,2000)) return close(peer,4008,'rate');
    const msg = parse(raw);
    if (!msg) return error(peer,'invalid');
    if (msg.type==='ping') return send(peer,{type:'pong'});
    if (msg.type==='join') return join(peer,state,msg);
    const p = state.player;
    if (!p) return error(peer,'join');
    if (trips.active) trips.expire();
    if (festival.size) festival.expire(t);
    if (msg.type==='emote' || msg.type==='highfive') {
      const reason=reactions.act(state,msg,t);
      return reason?error(peer,reason):true;
    }
    if (msg.type==='festival') {
      const reason=festival.action(state,msg,t,take);
      if(reason==='repeat') return false;
      return reason?error(peer,reason):true;
    }
    if (msg.type==='style') {
      if (!take(state,'style',t,600,1800)) return error(peer,'rate');
      if (msg.wear!=='' && !wearableOptions.some(v=>v.id===msg.wear)) return error(peer,'invalid');
      if ((p.wear||'')===msg.wear) return true;
      if(msg.wear) p.wear=msg.wear;
      else delete p.wear;
      broadcast({type:'style',id:p.id,wear:msg.wear});
      return true;
    }
    if (msg.type==='stamp') {
      if (!take(state,'stamp',t,800)) return error(peer,'rate');
      const site=stampStops.find(s=>s.id===msg.stop);
      if (!site || festival.playing(p.id)) return error(peer,'invalid');
      const guide=trips.save(p.id)?.guide;
      if (!canStamp(site,locate(p.id,t),guide && trips.resolve(guide,t))) return error(peer,'tooFar');
      if (p.stamps & site.bit) return true;
      p.stamps=(p.stamps||0)|site.bit;
      broadcast({type:'stamp',id:p.id,stop:site.id,stamps:p.stamps});
      return true;
    }
    if (msg.type==='ask') return ask(peer,state,p,msg,t);
    if (msg.type==='crossing') {
      if (!take(state,'crossing',t,3000) || trips.riding(p.id) ||
          trips.leading(msg.a) || trips.leading(msg.b) || festival.playing(p.id) ||
          festival.reserved(msg.a) || festival.reserved(msg.b)) return false;
      const event=life.crossing(msg.a,msg.b,t,p);
      if(!event) return false;
      life.applyCrossing(event);
      broadcast(event);
      return true;
    }
    if (msg.type==='near') {
      if (!take(state,'near',t,1500) || t<(state.until.greeting||0) ||
          trips.riding(p.id) || trips.leading(msg.guide) || festival.playing(p.id) || festival.reserved(msg.guide)) return false;
      const hello=life.greet(msg.guide,p,t);
      if (!hello) return false;
      state.until.greeting=t+23000;
      broadcast(hello);
      return true;
    }
    if (msg.type==='tour') {
      if(festival.reserved(msg.guide) || festival.playing(p.id)) return error(peer,'inActivity');
      if (!take(state,'tour',t,2000)) return error(peer,'rate');
      const reason=trips.board(p,msg.guide,msg.destination);
      if(reason) return error(peer,reason);
      state.until.distance=t;
      return true;
    }
    if (msg.type==='unboard') {
      trips.drop(p.id);
      return true;
    }
    if (msg.type==='move') {
      if (!take(state,'move',t,200,1200)) return error(peer,'rate');
      // Delayed packets sent before the boarding acknowledgement are stale.
      if (trips.riding(p.id) || festival.playing(p.id)) return false;
      const next = pose(msg);
      // 8 m/s with a 3.2 m burst for uneven frame delivery. An invalid
      // position gets a private correction and is never broadcast.
      if (!next || !take(state,'distance',t,distance(p,next)*125,400)) {
        const {id,x,y,yaw,walking} = p;
        return error(peer,'position',{id,x,y,yaw,walking});
      }
      Object.assign(p,next);
      broadcast({type:'move',id:p.id,...next},peer);
    } else if (msg.type==='chat') {
      const text = clean(msg.text,240);
      if (!text || !key(text)) return error(peer,'chat');
      if (!take(state,'chat',t,1000)) return error(peer,'rate');
      broadcast({type:'chat',id:p.id,text});
    } else if (msg.type==='wave') {
      if (!take(state,'wave',t,1000)) return error(peer,'rate');
      broadcast({type:'wave',id:p.id});
    } else if (msg.type==='meet') {
      const target = locate(msg.id,t);
      if (!target || msg.id===p.id) return error(peer,'target');
      if (!take(state,'meet',t,2000)) return error(peer,'rate');
      festival.release(p.id,t);
      trips.drop(p.id);
      const at = spawn(target,p);
      Object.assign(p,at);
      state.until.distance = t;
      broadcast({type:'meet',id:p.id,...at});
    } else return error(peer,'invalid');
    return true;
  }

  // Server-side socket attachments only. Reconstruct a fresh record with
  // named fields. Retain no chat text, private model settings or IP addresses.
  function snapshot(peer) {
    const s = peers.get(peer);
    if(!s) return null;
    const t=now();
    // Expired bucket debt is never needed after waking the room. Discard
    // it to leave space for longer Unicode names and the group itinerary.
    const until=Object.fromEntries(Object.entries(s.until).filter(([,v])=>v>t));
    return {player:s.player && {...s.player},until,
      ...(s.offer && t-s.offer.at<=offerLife?{offer:s.offer}:{}),
      ride:s.player && trips.save(s.player.id),context:s.context && t-s.context.at<120000?s.context:null,
      street:s.player && life.snapshot(t),activity:s.player && festival.get(s.player.id)};
  }
  function restore(peer,saved) {
    if (peers.has(peer) || peers.size>=LIVE_LIMIT || !saved?.until) return false;
    const until = {};
    for (const kind of ['total','move','distance','chat','wave','meet','ask','tour','near','greeting','crossing',
        'dayJoin','dayInvite','sip','clap','pose','shutter','stamp','style','emote','highfive','received','offer']) {
      const t = saved.until[kind];
      if (t===undefined) continue;
      if (!Number.isFinite(t)) return false;
      until[kind] = t;
    }
    let player = null;
    if (saved.player!==null) {
      const p = saved.player;
      if (!p || typeof p.id!=='string' || !p.id || players.has(p.id)) return false;
      const info = profile(p), at = pose(p);
      if (!info || !at || taken(info.name)) return false;
      player = {id:p.id,...info,...at};
      if(Number.isInteger(p.stamps) && p.stamps>0 && p.stamps<=fullBook) player.stamps=p.stamps;
      if(!players.size) {
        life.restore(saved.street,now());
        if(life.epoch===undefined) life.start(now());
      }
      players.set(p.id,player);
      trips.restore(p.id,saved.ride);
      if(!trips.riding(p.id) || saved.activity?.kind==='free') festival.restore(p.id,saved.activity,now(),until);
    }
    const c=saved.context;
    const context=c && guidesOnline.includes(c.guide) && typeof c.destination==='string' &&
      c.destination.length<=32 && Number.isFinite(c.at) && c.at<=now()
      ? {guide:c.guide,destination:c.destination,at:c.at} : null;
    const pending=saved.offer;
    const offer=player && typeof pending?.target==='string' && pending.target.length<=64 &&
      Number.isFinite(pending.at) && pending.at<=now() && now()-pending.at<=offerLife
      ? {target:pending.target,at:pending.at} : null;
    peers.set(peer,{player,until,context,offer});
    return true;
  }
  return {connect,message,disconnect,snapshot,restore,get revision(){return life.revision+festival.revision+reactions.revision;},get size(){return players.size;}};
}
