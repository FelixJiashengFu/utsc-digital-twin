// One ephemeral room for a Node WebSocket server or a hibernating Durable Object.
// Identity is a server-issued connection ID. Display profiles are self-reported.
export const LIVE_LIMIT = 20;
export const LIVE_COLORS = Object.freeze(['#58dcc7','#ffbb62','#a595f9','#62baff','#fa8094','#a8d46f']);
const avatars = ['mei','marcus','olivia'];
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
  return {name,year,major,avatar:msg.avatar,color:msg.color};
}

const inside = (x,y) => Number.isFinite(x) && Number.isFinite(y) && x>=-1167 && x<=1165 && y>=-1388 && y<=1388;
function pose({x,y,yaw,walking}) {
  if (!inside(x,y) || !Number.isFinite(yaw) || typeof walking!=='boolean') return null;
  return {x,y,yaw:Math.atan2(Math.sin(yaw),Math.cos(yaw)),walking};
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
  function disconnect(peer) {
    const state = peers.get(peer);
    if (!state) return false;
    peers.delete(peer);
    if (state.player) {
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
    for (const place of arrivals(target)) {
      let gap = Infinity;
      for (const p of players.values()) if (p!==visitor) gap = Math.min(gap,distance(place,p));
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
    const player = {id:uid,...info,...spawn()};
    if (!send(peer,{type:'welcome',self:player,players:[...players.values()]})) return false;
    state.player = player;
    players.set(uid,player);
    broadcast({type:'join',player},peer);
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
    if (msg.type==='move') {
      if (!take(state,'move',t,200,1200)) return error(peer,'rate');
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
      const target = players.get(msg.id);
      if (!target || target===p) return error(peer,'target');
      if (!take(state,'meet',t,2000)) return error(peer,'rate');
      const at = spawn(target,p);
      Object.assign(p,at);
      state.until.distance = t;
      broadcast({type:'meet',id:p.id,...at});
    } else return error(peer,'invalid');
    return true;
  }

  // Server-side socket attachments only. Reconstruct a fresh record with
  // named fields. No greeting, transcript, IP address or foreign socket data.
  function snapshot(peer) {
    const s = peers.get(peer);
    return s ? {player:s.player && {...s.player},until:{...s.until}} : null;
  }
  function restore(peer,saved) {
    if (peers.has(peer) || peers.size>=LIVE_LIMIT || !saved?.until) return false;
    const until = {};
    for (const kind of ['total','move','distance','chat','wave','meet']) {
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
      players.set(p.id,player);
    }
    peers.set(peer,{player,until});
    return true;
  }
  return {connect,message,disconnect,snapshot,restore,get size(){return players.size;}};
}
