import {castIds} from './campus-people.js?v=775537e84d';

export const reactions=['heart','bow','cheer','dance','clap'];
export const radius=4.5;
export const offerLife=12000;
const pose=p=>({x:p.x,y:p.y,yaw:p.yaw});

// Invitations are private and short-lived. Only a matching answer from
// the invited socket starts the shared animation. Everyone keeps their
// own navigation position, no client can move another player.
export function roomReactions({peers,players,trips,festival,life,send,broadcast,take}) {
  let revision=0;
  const find=id=>[...peers.entries()].find(([,s])=>s.player?.id===id);
  const available=(s,t)=>s && !(s.until.highfive>t) && !s.player.walking &&
    !trips.riding(s.player.id) && !festival.playing(s.player.id);
  const near=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)<=radius;
  function play(sender,recipient,t) {
    const a=sender.player, human=!!recipient.player;
    const b=human?recipient.player:recipient;
    if(!available(sender,t) || human && !available(recipient,t)) return 'handsBusy';
    if(!near(a,b)) return 'getCloser';
    sender.until.highfive=t+5200;
    if(human) recipient.until.highfive=t+5200;
    let greeting;
    if(!human && !b.greeting) {
      const yaw=Math.atan2(a.x-b.x,b.y-a.y);
      life.applyGreeting(b.id,t,yaw);
      greeting={type:'hello',id:a.id,guide:b.id,at:t,yaw};
    }
    revision++;
    broadcast({type:'highfive',id:a.id,target:b.id,at:t+380,a:pose(a),b:pose(b),greeting});
    return null;
  }
  function act(sender,msg,t) {
    const p=sender.player;
    if(msg.type==='emote') {
      if(!reactions.includes(msg.action)) return 'invalid';
      if(!take(sender,'emote',t,2350)) return 'rate';
      if(!available(sender,t)) return 'handsBusy';
      broadcast({type:'emote',id:p.id,action:msg.action,at:t+180});
      return null;
    }
    const {target,op}=msg;
    if(typeof target!=='string' || target===p.id) return 'invalid';
    if(op==='offer') {
      if(!available(sender,t)) return 'handsBusy';
      if(castIds.includes(target)) {
        const b=life.at(target,t);
        if(trips.leading(target)||festival.reserved(target)||b.encounter||b.pose==='sit') return 'handsBusy';
        if(!near(p,b)) return 'getCloser';
        if(!take(sender,'offer',t,6000)) return 'rate';
        return play(sender,{...b,id:target},t);
      }
      if(!players.has(target)) return 'target';
      const [socket,friend]=find(target);
      if(!near(p,friend.player)) return 'getCloser';
      if(!available(friend,t) || (friend.until.received||0)>t) return 'handsBusy';
      if(!take(sender,'offer',t,7500)) return 'rate';
      friend.until.received=t+3500;
      sender.offer={target,at:t};revision++;
      send(socket,{type:'highfiveOffer',id:p.id,at:t});
      send(find(p.id)[0],{type:'highfivePending',id:target,at:t});
      return null;
    }
    if(op!=='accept' && op!=='decline') return 'invalid';
    const other=find(target);
    if(!other || other[1].offer?.target!==p.id || other[1].offer.at!==msg.at ||
      t>msg.at+offerLife) return 'offerGone';
    const [socket,friend]=other;
    friend.offer=null;revision++;
    if(op==='accept') {
      const code=play(friend,sender,t);
      if(code) send(socket,{type:'error',code});
      return code;
    }
    send(socket,{type:'highfiveClosed',id:p.id});
    return null;
  }
  return {act,get revision(){return revision;}};
}
