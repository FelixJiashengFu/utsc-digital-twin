// Authoritative, ephemeral event reservations. The only durable copy is the
// participant's own hibernating socket attachment. No payment or AI endpoint.
import {activityPose, allOrders, coffeeSlot, capacity, drinks, kinds, poses, photoShift,
  residentAt, releasePoint, musicBeat, raceStats, surgeDuration, surgeSpeed,assignRunSlot} from './festival-motion.js?v=775537e84d';
import {castIds} from './campus-people.js?v=775537e84d';
import {hostById} from './festival-people.js?v=775537e84d';

export function festivalRoom({now,life,trips,players,broadcast}) {
  const roster=new Map();
  let lastInvite=-Infinity, revision=0;
  const list=()=>[...roster.values()];
  const playing=id=>roster.has(id) && roster.get(id).kind!=='free';
  const reserved=id=>list().some(a=>a.mate===id);
  const busy=(kind,t)=>list().filter(a=>a.kind===kind && (!a.end||t<a.end));
  const publish=(id,spot)=>broadcast({type:'festival',id,serverNow:now(),entry:roster.get(id)||null,spot});
  function position(id,t) {
    if (hostById.has(id)) return residentAt(id,life.epoch,t,list());
    const a=roster.get(id)||list().find(row=>row.mate===id);
    if (!a || a.kind==='free') return null;
    return activityPose(a,t,life.epoch,allOrders(list()),a.id!==id,a.kind==='photo'?photoShift(list()):0);
  }
  function drinkOf(a,t) {
    if (a?.kind==='coffee' && t>=a.pickup) return a.flavour;
    return a?.drink;
  }
  function release(id,t) {
    const a=roster.get(id),p=players.get(id);
    if(!p || !a || a.kind==='free') return;
    const others=[...players.values()].filter(q=>q.id!==id).map(q=>position(q.id,t)||trips.locate(q.id,t));
    const spot=releasePoint(a,position(id,t),others);
    Object.assign(p,spot,{walking:false});
    const drink=drinkOf(a,t);
    if(drink) roster.set(id,{id,kind:'free',drink});
    else roster.delete(id);
    revision++;
    publish(id,spot);
  }
  function expire(t) {
    for(const [id,a] of roster) if (a.end && t>=a.end) release(id,t);
  }
  function place(id,kind,mate,t) {
    const attending=busy(kind,t).filter(a=>a.id!==id);
    const occupied=new Set(attending.flatMap(a=>a.mate?[a.slot,a.plus]:[a.slot]));
    const available=Array.from({length:capacity[kind]},(_,i)=>i).filter(i=>!occupied.has(i));
    if(available.length<(mate?2:1)) return null;
    let slot=available[0], plus;
    if(mate) {
      // Prefer neighbours. Two people never share a chair or photo mark.
      if(kind==='bench' || kind==='run') {
        const pair=available.find(i=>i%2===0 && available.includes(i+1));
        if(kind==='run' && pair===undefined) return null;
        slot=pair??slot;
      }
      plus=available.find(i=>i!==slot);
      if(available.includes(slot+1)) plus=slot+1;
    }
    return {slot,plus};
  }
  function join(state,msg,t) {
    const {id}=state.player, {kind,mate,flavour}=msg;
    if (!kinds.includes(kind) || (mate!=null && !castIds.includes(mate)) ||
        (kind==='coffee' && !drinks.includes(flavour))) return 'invalid';
    const old=roster.get(id);
    if(mate && (trips.leading(mate) || (old?.mate!==mate && reserved(mate)))) return 'busy';
    if(old?.kind==='run' && kind==='run' && busy('run',t).some(p=>p.batch===old.batch && !raceStats(p,t).finish)) return 'already';
    if(old?.kind===kind && old.mate===(mate??undefined) &&
      !(kind==='coffee' && t>=old.pickup+1700) && !(kind==='run' && raceStats(old,t).finish)) return 'already';
    const allocation=place(id,kind,mate,t);
    if(!allocation) return 'occupied';
    const a={id,kind,start:t,...allocation};
    if(mate) a.mate=mate;
    const drink=drinkOf(old,t);
    if(drink && kind!=='coffee') {
      a.drink=drink;
      if(mate && mate===old.mate && (old.friendDrink || (old.second && t>=old.second))) a.friendDrink=drink;
    }
    if(kind==='coffee') {
      const last=allOrders(list().filter(r=>r.id!==id)).at(-1);
      a.flavour=flavour;
      a.pickup=coffeeSlot(t,life.epoch,last?.when??-Infinity);
      if(mate) a.second=coffeeSlot(t,life.epoch,a.pickup);
    } else if(kind==='run') {
      const others=busy('run',t).filter(r=>r.id!==id);
      const race=others.find(r=>!raceStats(r,t).finish);
      a.batch=race?.batch??(t+7000);
      a.waveSlot=assignRunSlot(others,a.batch,mate,a.slot,t);
      if(a.waveSlot==null) return 'occupied';
      a.late=t>a.batch+500;
    } else if(kind==='photo') {
      a.action='wave';
    }
    if (trips.riding(id)) trips.drop(id);
    state.until.distance=t;
    roster.set(id,a);
    publish(id);
    return null;
  }
  function action(state,msg,t,take) {
    const id=state.player.id;
    const current=roster.get(id);
    if (msg.op==='join') {
      if (!take(state,'dayJoin',t,1050,2100)) return 'rate';
      return join(state,msg,t);
    }
    if (msg.op==='leave') {
      if (!playing(id)) return null;
      if(current.kind==='bench' && !msg.manual && t-current.start>1900 && !current.end) {
        current.end=t+1150;
        publish(id);
      } else release(id,t);
      return null;
    }
    if (!current) return 'invalid';
    const a=current;
    if (msg.op==='invite' && playing(id)) {
      if (t-lastInvite<4000 || !take(state,'dayInvite',t,14000)) return 'rate';
      lastInvite=t;
      broadcast({type:'festivalInvite',id,kind:a.kind});
      return null;
    }
    if (msg.op==='sip' && drinkOf(a,t) && ['bench','coffee','free'].includes(a.kind)) {
      if(!take(state,'sip',t,2700)) return 'rate';
      a.sip=t;
    } else if (msg.op==='dropCup' && a.kind==='free') {
      roster.delete(id);
    } else if (msg.op==='boost' && a.kind==='run') {
      const pos=raceStats(a,t);
      if(pos.finish || pos.countdown>0 || pos.cooldown>0) return 'recover';
      a.extra=(a.extra||0)+(a.boost?surgeDuration*surgeSpeed:0);
      a.boost=t;
    } else if(msg.op==='pose' && ['concert','photo'].includes(a.kind) && poses.includes(msg.action)) {
      if(!take(state,'pose',t,550)) return 'rate';
      a.action=msg.action;
      a.changed=t;
    } else if(msg.op==='clap' && a.kind==='concert') {
      const beat=musicBeat(life.epoch,t);
      // Clients may compensate modest network latency but cannot pick their
      // result. The server validates the time and accepts each beat once.
      const sample=Number.isFinite(msg.at)?Math.min(t,Math.max(t-250,msg.at)):t;
      const press=musicBeat(life.epoch,sample);
      const index=Math.round(press);
      if(!take(state,'clap',t,335,500) || index<=(a.index??-1)) return 'repeat';
      const round=Math.floor(index/32);
      const hit=Math.abs(press-index)<.31 && Math.abs(beat-index)<.85;
      a.points=(a.round===round?a.points:0)+(hit?1:0);
      a.streak=hit && a.index===index-1?(a.streak||0)+1:hit?1:0;
      a.hits=(a.hits||0)+(hit?1:0);
      a.best=Math.max(a.best||0,a.streak);
      a.round=round; a.index=index; a.clap=t; a.hit=hit;
    } else if(msg.op==='shutter' && a.kind==='photo') {
      if(!take(state,'shutter',t,6000) || busy('photo',t).some(p=>p.shot && p.shot>t-1400)) return 'rate';
      a.shot=t+3500;
    } else return 'invalid';
    publish(id);
    return null;
  }
  function restore(id,s,t,until) {
    if(Number.isFinite(until?.dayInvite)) lastInvite=Math.max(lastInvite,until.dayInvite-14000);
    if(!s || typeof s!=='object') return;
    const kind=s.kind;
    if (kind==='free' && drinks.includes(s.drink)) {
      const free={id,kind,drink:s.drink};
      if(Number.isFinite(s.sip) && s.sip<=t) free.sip=s.sip;
      roster.set(id,free);
      return;
    }
    if (!kinds.includes(kind) || !Number.isFinite(s.start) || s.start<0 || s.start>t) return;
    const slots=new Set(busy(kind,t).flatMap(a=>[a.slot,a.plus]));
    const valid=i=>Number.isInteger(i) && i>=0 && i<capacity[kind] && !slots.has(i);
    if(!valid(s.slot)) return;
    const a={id,kind,start:s.start,slot:s.slot};
    if(drinks.includes(s.drink)) a.drink=s.drink;
    if(kind==='bench' && Number.isFinite(s.end) && s.end<=t) {
      Object.assign(players.get(id),releasePoint(a),{walking:false});
      if(a.drink) roster.set(id,{id,kind:'free',drink:a.drink});
      return;
    }
    if(s.mate) {
      if(!castIds.includes(s.mate) || reserved(s.mate) || !valid(s.plus) || s.plus===s.slot) return;
      a.mate=s.mate;a.plus=s.plus;
    }
    if(a.mate && drinks.includes(s.friendDrink)) a.friendDrink=s.friendDrink;
    if(kind==='coffee') {
      if(!drinks.includes(s.flavour) || !Number.isFinite(s.pickup) ||
          s.pickup<s.start || (s.mate && (!Number.isFinite(s.second) || s.second<=s.pickup))) return;
      a.flavour=s.flavour;a.pickup=s.pickup;
      if(s.mate) a.second=s.second;
    }
    if(kind==='run') {
      if(!Number.isFinite(s.batch)) return;
      a.batch=s.batch;a.late=!!s.late;
      a.waveSlot=Number.isInteger(s.waveSlot) && s.waveSlot>=0 && s.waveSlot<24 ? s.waveSlot : s.slot;
      if(Number.isFinite(s.extra) && s.extra>=0 && s.extra<45) a.extra=s.extra;
    }
    if(poses.includes(s.action)) a.action=s.action;
    for(const field of ['sip','clap','boost','changed','end','shot','index','round','points','streak','hits','best']) {
      if(Number.isFinite(s[field]) && s[field]>=0 && s[field]<=t+4000) a[field]=s[field];
    }
    if(typeof s.hit==='boolean') a.hit=s.hit;
    roster.set(id,a);
  }
  return {list,action,release,expire,playing,reserved,position,restore,
    get revision(){return revision;},
    get size(){return roster.size;},get:id=>roster.get(id)||null,disconnect:id=>roster.delete(id)};
}
