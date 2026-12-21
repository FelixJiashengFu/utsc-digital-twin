import {castIds} from './campus-people.js?v=775537e84d';
import {reactions,radius,offerLife} from './room-reactions.js?v=775537e84d';
import {ease} from './festival-motion.js?v=775537e84d';

const $=s=>document.querySelector(s);
const copy={
  zh:{title:'打个招呼',heart:'比心',bow:'鞠躬',cheer:'欢呼',dance:'跳舞',clap:'鼓掌',five:'击掌',none:'走近一位校友或空闲的向导，就能邀请击掌。',
    together:'附近的人',waiting:'邀请已发给 ',asked:' 想和你击掌',close:'关闭',later:'先不了',agree:'好呀',gone:'这次没有击掌。',sent:'一起击掌',solo:'做了个动作'},
  en:{title:'Say hello',heart:'Heart',bow:'Bow',cheer:'Cheer',dance:'Dance',clap:'Clap',five:'High five',none:'Move close to a visitor or a free guide to high five.',
    together:'People nearby',waiting:'Invitation sent to ',asked:' offers a high five',close:'Close',later:'Later',agree:'Accept',gone:'Maybe next time.',sent:'High five',solo:'Reaction'},
};
const gap=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const turn=(x,y,t)=>x+Math.atan2(Math.sin(y-x),Math.cos(y-x))*t;
const paired=4.1;

// The temporary reach is visual. Positions in the walk network never
// change. All clients compute the palm contact from the same two endpoints.
export function duetFrame(msg,t,height) {
  const seconds=(t-msg.at)/1000;
  if(seconds<0 || seconds>paired) return null;
  const {a,b}=msg;
  const x=(a.x+b.x)/2, y=(a.y+b.y)/2, yaw=Math.atan2(b.x-a.x,a.y-b.y);
  const weight=ease(seconds/.85)*ease((paired-seconds)/.85);
  const point=(p,d,heading)=>{
    const u=x+d*.5*Math.sin(yaw),v=y-d*.5*Math.cos(yaw);
    return {x:p.x+(u-p.x)*weight,y:p.y+(v-p.y)*weight,yaw:turn(p.yaw,heading,weight)};
  };
  const p=point(a,-1,yaw),q=point(b,1,yaw+Math.PI);
  const groundA=height(p.x,p.y),groundB=height(q.x,q.y);
  const contact=1.54+(groundA+groundB)*.5;
  const pose=(v,h)=>({pose:'highfive',presentation:{...v,h},time:seconds,elapsed:seconds-.9,
    contactHeight:contact-h,separation:1});
  return {first:pose(p,groundA),second:pose(q,groundB),center:{x,y,h:contact-.32,yaw:Math.PI/2-yaw+.23}};
}

export function liveReactions(o) {
  const {players,mentors,festival,driver,send,strings,muted,notice,terrain,surface,camera}=o;
  const dialog=$('#liveReactions'),prompt=$('#fiveOffer'),openButton=$('#reactionsBtn');
  const txt=()=>copy[o.state.lang];
  const clock=mentors.clock, sessions=new Map(), guest=id=>players.get(id)||mentors.person(id);
  const height=(x,y)=>terrain.worldY(x,-y)+.4+surface(x,y);
  let self,timer,invitation;
  function close(){
    if(dialog.open) dialog.close();
    $('#liveHUD').focus({preventScroll:true});
  }
  function dismiss() {
    clearTimeout(timer);
    invitation=null;prompt.hidden=true;prompt.replaceChildren();
  }
  function offer(p) {
    if(!self || !p || muted.has(p.id)) return;
    if(gap(self,p)>radius) return notice(strings().getCloser);
    o.hidePanels();
    if(!send({type:'highfive',op:'offer',target:p.id})) notice(strings().offline);
  }
  function open() {
    if(!self) return;
    if(festival.active || mentors.onTour) return notice(strings().handsBusy);
    o.hidePanels();
    const s=txt();
    dialog.innerHTML='<header><b id="reactionsTitle">'+s.title+'</b><button type="button" aria-label="'+s.close+'">×</button></header>'+
      '<div class="solo-actions"></div><section><h3>'+s.together+'</h3><div class="nearby-friends"></div></section>';
    dialog.querySelector('header button').onclick=close;
    const pictures={heart:'♡',bow:'🙇',clap:'👏',cheer:'🙌',dance:'♫'};
    for(const action of reactions) {
      const btn=o.button('','',()=>{close();send({type:'emote',action});});
      btn.dataset.action=action;
      btn.innerHTML='<i aria-hidden="true">'+pictures[action]+'</i>'+s[action];
      dialog.querySelector('.solo-actions').append(btn);
    }
    const list=dialog.querySelector('.nearby-friends');
    const friends=[...players.values(),...castIds.map(guest)].filter(p=>p!==self && !muted.has(p.id) &&
      !festival.venue(p.id) && !mentors.busy(p.id) && !p.encounter && !p.seat && gap(p,self)<=radius);
    for(const p of friends.sort((a,b)=>Number(!!a.role)-Number(!!b.role)||gap(a,self)-gap(b,self))) {
      const btn=o.button('','',()=>{close();offer(p);});
      btn.dataset.target=p.id;
      const name=o.node('b','',(p.role?'AI · ':'')+p.name);
      name.style.color=p.color;
      btn.append(name,o.node('small','',gap(p,self).toFixed(1)+' m'),o.node('span','',s.five+'  →'));
      list.append(btn);
    }
    if(!friends.length) list.append(o.node('p','',s.none));
    dialog.showModal();
  }
  function receive(msg) {
    const p=guest(msg.id);
    if(!self || !p || muted.has(p.id)) return;
    const s=txt();
    if(msg.type==='highfiveOffer') {
      dismiss();
      if(festival.active || mentors.onTour) return;
      invitation=msg.id;
      const answer=op=>{dismiss();send({type:'highfive',op,target:msg.id,at:msg.at});};
      const yes=o.button('accept-five',s.agree,()=>answer('accept'));
      const no=o.button('decline-five',s.later,()=>answer('decline'));
      prompt.append(o.node('b','',p.name+s.asked),yes,no);prompt.hidden=false;
      timer=setTimeout(dismiss,Math.max(0,msg.at+offerLife-clock()));
      return;
    }
    if(msg.type==='highfivePending') return notice(s.waiting+p.name);
    if(msg.type==='highfiveClosed') return notice(s.gone);
    if(msg.type==='highfive') {
      const q=guest(msg.target);
      if(!q || muted.has(q.id)) return;
      if(msg.greeting) mentors.receive(msg.greeting);
      if(p===self || q===self) {
        dismiss();o.hidePanels();driver.greet(null);
        notice(s.sent+' · '+(p===self?q:p).name);
      }
      sessions.delete(q.id);
      sessions.set(p.id,msg);
    } else if(msg.type==='emote') {
      sessions.set(p.id,msg);
      if(gap(p,self)<12) {
        p.bubble.textContent=s[msg.action];
        p.sayUntil=performance.now()+2300;
      }
    }
  }
  function update(t) {
    if(!self) return;
    self.reactionFrame=null;
    if(invitation && (muted.has(invitation) || !players.has(invitation) || festival.active || mentors.onTour)) dismiss();
    for(const [id,msg] of sessions) {
      const person=guest(id),partner=msg.target?guest(msg.target):null;
      const age=(t-msg.at)/1000;
      const available=p=>p && !muted.has(p.id) && !festival.venue(p.id) && (!p.walking || p.role);
      if(age<0) continue;
      if(!available(person) || (msg.target && !available(partner)) || age>(msg.target?paired:2.3)) {
        sessions.delete(id);continue;
      }
      if(!partner) {
        const weight=ease(age/.32)*ease((2.3-age)/.32);
        person.social={pose:msg.action,time:age,elapsed:age,weight,beat:age*2};
        continue;
      }
      const frame=duetFrame(msg,t,height);
      if(!frame) continue;
      person.social=frame.first;
      partner.social=frame.second;
      if(person===self || partner===self) {
        self.reactionFrame={...frame.center,dist:camera.aspect<.8?6.6:4.05,tilt:.14};
      }
    }
  }
  function clear() {
    sessions.clear();dismiss();
    if(dialog.open) dialog.close();
    dialog.replaceChildren();
    self=null;
  }
  openButton.onclick=open;
  return {enter(p){self=p;},clear,update,receive,offer,get active(){return dialog.open;},get label(){return txt().five;}};
}
