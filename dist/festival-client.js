import {hosts,hostById} from './festival-people.js?v=775537e84d';
import {festivalSite as site,festivalGround} from './festival-site.js?v=775537e84d';
import {activityPose,residentAt,allOrders,scheduledOrder,drinks,loop,musicBeat,raceStats,sipLevel,clamp,capacity,photoShift} from './festival-motion.js?v=775537e84d';
import {activityCamera,photograph} from './festival-camera.js?v=775537e84d';
import {festivalWorld} from './festival-world.js?v=775537e84d';
import {festivalAudio} from './festival-audio.js?v=775537e84d';
import {scoreBoard} from './festival-scores.js?v=775537e84d';
import {seasonScenes} from './campus-seasons.js?v=775537e84d';
import {events,festWords,symbol} from './festival-copy.js?v=775537e84d';
import {eventPanel} from './festival-panel.js?v=775537e84d';

const $=s=>document.querySelector(s);
const seconds=(n,lang)=>n.toFixed(1)+(lang==='zh'?' 秒':' s');
const at=(node,text)=>{if(node.textContent!==text) node.textContent=text;};
const timeOf=(a,t)=>(t-a.start)/1000;
const gestures=['wave','heart','smile','cheer','clap','dance','bow'];
const memories=[
  ['你毕业那天在哪儿拍的合影？','Where did you take your graduation photos?'],
  ['学生中心外面。大家挤成两排，最后一个人还在跑过来！','Outside the Student Centre. We made two rows, and one friend was still running over!'],
  ['我好像都能听见大家的笑声了。等会儿再拍一张吧。','I can almost hear the laughter. Let’s take another one today.'],
  ['要不要给老同学留个靠窗的位置？','Shall we save a seat for an old friend?'],
  ['我记得图书馆靠窗的那张桌子，总有人在那里复习。','I remember a library table by the window. Someone was always studying there.'],
  ['下午的阳光正好照到那儿，我们以前也常去。','It caught the afternoon light. We used to sit there too.'],
  ['今天在咖啡车点了什么？','What did you get at the cart today?'],
  ['试了枫糖拿铁。喝第一口，我就想起了开学第一周。','I tried the maple latte. One sip and I was back in my first week.'],
  ['下次我也试试。你还记得第一门课的教室吗？','I’ll try it next time. Do you remember the room for your first class?'],
];
export function createFestival(o) {
  const {state,driver,terrain,players,send,guides,resetView,notice,hidePanels,muted,addMessage}=o;
  const world=festivalWorld(o), audio=festivalAudio();
  const w=()=>festWords[state.lang], zh=()=>state.lang==='zh';
  const dock=$('#dayDock'),badge=$('#dayNow'), prompt=$('#dayNudge'), album=$('#dayAlbum'),hud=$('#liveHUD');
  const primary=badge.querySelector('strong'),sub=badge.querySelector('span'),foot=badge.querySelector('small'),bar=badge.querySelector('i');
  const records=new Map(), attendees=new Map(), spoken=new Map();
  let me,rows=[],orders=[],previous='',toastTimer, closing=0,lastShot=0,shutter,settled=false;
  let originalSky=null, energy=0,lastParty=-1,nightMode='live',invited=0;
  let framing=0;
  const now=()=>guides().clock(),epoch=()=>guides().epoch;
  const activeList=()=>rows;
  const current=()=>records.get(me?.id);
  const active=()=>!!current() && current().kind!=='free';
  const scores=scoreBoard(o,current,activeList);
  const venue=id=>attendees.get(id)?.kind || hostById.get(id)?.venue || null;
  const act=payload=>send({type:'festival',...payload});
  const panel=eventPanel({state,activeList,current,guides,hidePanels,world,join:act,controls:skyCaption});
  const scenery=seasonScenes(o,preset=>{
    if(preset) {
      saveSky();
      state.live=false;state.day={...state.day,m:preset.m,d:preset.d};state.minutes=preset.t;
      o.updateSeason();o.updateSun();
      nightMode='season';
    } else restoreSky();
    skyCaption();
  });
  function saveSky() {
    if(!originalSky) originalSky={live:state.live,day:{...state.day},minutes:state.minutes};
  }
  function restoreSky() {
    scenery.stop();
    if(originalSky) {
      Object.assign(state,originalSky);
      if(state.live) o.tick();
      else {o.updateSun();o.updateSeason();}
    }
    originalSky=null;nightMode='live';
  }
  function skyCaption() {
    const button=$('#daySky'), next=['live','season'].includes(nightMode)?(o.sky.night>.5?'sun':'night'):nightMode==='sun'?'night':'live';
    const icon=next==='sun'?'sun':next==='night'?'moon':'sun';
    button.innerHTML=symbol(icon)+'<span>'+w()[next]+'</span>';
    button.setAttribute('aria-label',w().sky+' · '+w()[next]);
    button.title=w().sky+' · '+w()[next];
    button.onclick=()=>{
      saveSky();
      if(next==='live') {
        restoreSky();
      } else {
        state.live=false;state.minutes=next==='sun'?840:1320;o.updateSun();
      }
      nightMode=next;
      skyCaption();
    };
  }
  function index() {
    rows=[...records.values()];
    orders=allOrders(rows);
    framing=photoShift(rows);
    attendees.clear();
    for(const a of rows) if(a.kind!=='free') {
      attendees.set(a.id,a);
      if(a.mate) attendees.set(a.mate,a);
    }
    panel.availability();
  }
  function enter(player,list) {
    me=player;
    for(const a of list||[]) records.set(a.id,a);
    index();
    skyCaption();
    world.warm().catch(()=>{if(me) notice(w().failed);});
    const url=new URL(location.href);
    const auto=url.searchParams.get('activity');
    if(auto && Object.hasOwn(events,auto)) {
      url.searchParams.delete('activity');
      history.replaceState(null,'',url);
      panel.open(auto);
    }
  }
  function milestone(id,label) {
    const row=addMessage(label);
    row.classList.add('event-line');
    if(id) row.dataset.id=id;
  }
  function nudge(p,kind) {
    if(!events[kind] || !p || muted.has(p.id)) return;
    const e=events[kind][state.lang][0];
    const text=p.name+' · '+e;
    const row=milestoneLink(p.id,text);
    row.onclick=()=>panel.open(kind);
    if(p===me) {notice(w().focus);return;}
    prompt.replaceChildren();
    const b=document.createElement('b');b.textContent=text;
    const c=document.createElement('span');c.textContent=w().join+' →';
    prompt.append(b,c);prompt.hidden=false;
    prompt.onclick=()=>{prompt.hidden=true;panel.open(kind);};
    clearTimeout(toastTimer);
    toastTimer=setTimeout(()=>{prompt.hidden=true;},13500);
  }
  function milestoneLink(id,text) {
    const row=addMessage('');row.dataset.id=id;
    const button=document.createElement('button');
    button.type='button';button.className='day-link';
    button.textContent=text+' · '+w().join+' →';row.replaceChildren(button);
    return button;
  }
  function receive(msg) {
    const p=players.get(msg.id);
    if(msg.type==='festivalInvite') {nudge(p,msg.kind);return;}
    if(msg.type==='leave') {
      records.delete(msg.id); index();
      return;
    }
    if(!p) return;
    const old=records.get(p.id), a=msg.entry;
    if(a) records.set(p.id,a);else records.delete(p.id);
    index();
    if (a?.kind!=='free' && a) p.goal=null;
    if(msg.spot) {
      Object.assign(p,msg.spot,{walking:false,goal:null,social:null});
      if(p===me) {
        driver.perform(null);
        driver.teleport(p,p.x,p.y);
        resetView();
      }
    }
    if(p===me && old?.kind!==a?.kind) {
      if(!active() || a.kind!=='concert') audio.off();
      if(active()) {
        hidePanels();resetView();prompt.hidden=true;settled=false;
      }
    }
    if(a?.kind && a.kind!=='free' && old?.start!==a.start && !muted.has(p.id)) {
      const place=events[a.kind][state.lang][0];
      const text=p.name+(a.mate?' + '+guides().person(a.mate).name:'');
      milestone(p.id,text+' · '+w().joined+' '+place);
      if(p===me) {
        const host=events[a.kind].host;
        const line=zh()?{
          bench:'，过来坐！我们刚好在聊毕业那天。',coffee:'，收到你的点单。请在窗口等我一下！',
          concert:'，欢迎上舞池！跟着我拍手吧。',run:'，看好拱门，一起出发！',photo:'，在枫叶前拍一张吧！',
        }:{
          bench:', take a seat! We’re talking about graduation.',coffee:', got your order. Meet me at the window!',
          concert:', welcome to the dance floor. Clap along!', run:', let’s meet at the arch!',photo:', let’s take a picture by the maple leaves!',
        };
        speak(host,p.name+line[a.kind],3900,true);
      }
    }
    if (a?.kind==='concert' && a.clap && a.clap!==old?.clap && p===me) {
      const hit=$('#dayClap');
      if(hit) { hit.classList.toggle('on-beat',a.hit); hit.textContent=a.hit?w().hit:w().miss; }
    }
    if(a?.shot && a.shot!==old?.shot && current()?.kind==='photo') shutter=a.shot;
    closing=0;
  }
  function speak(id,text,ms,force=false) {
    const p=guides().person(id);
    if(!p || (!force && (!guides().ambient || (!p.ambient && p.sayUntil>performance.now())))) return;
    guides().say(id,text,{quiet:true,ambient:true});
    p.sayUntil=performance.now()+ms;
  }
  function once(key,n,fn) {
    if(spoken.get(key)===n) return;
    spoken.set(key,n);fn();
  }
  function dialogue(t,beat) {
    const sec=(t-epoch())/1000;
    const near=(p,d)=>Math.hypot(me.x-p.x,me.y-p.y)<d;
    if(near(site.table,6.3)) {
      const order=scheduledOrder(epoch(),t);
      const s=(t-order.when)/1000;
      const pair=s<-8.5 || s>7.65;
      if(pair) {
        const seq=Math.floor((sec+6)/24);
        const elapsed=(sec+6)-seq*24;
        const i=Math.floor(elapsed/3);
        if(i<3) {
          const key=seq*3+i;
          once('memory',key,()=>speak(key%2?'sam':'june',memories[key%memories.length][zh()?0:1],2800));
        }
      }
    }
    if(near(site.coffee,6.4)) {
      for(const order of [scheduledOrder(epoch(),t),...orders]) {
        const s=(t-order.when)/1000;
        if(s<-3 || s>3.3) continue;
        const buyer=guides().person(order.who);
        const drink=w().flavours[drinks.indexOf(order.flavour)];
        if(s< -1.6 && buyer) once('order',order.when,()=>speak(buyer.id,
          zh()?'你好，来一杯'+drink+'！':'One '+drink.toLowerCase()+', please!',2100));
        if(s>=-1 && s<.9) once('serve',order.when,()=>speak('lina',
          zh()?drink+'好了，请慢用！':'Your '+drink.toLowerCase()+' is ready!',2200));
        if(s>=1.15 && buyer) once('thanks',order.when,()=>speak(buyer.id,
          zh()?'谢谢 Lina！我拿去长椅那边了。':'Thanks, Lina! I’ll take it to the benches.',2100));
      }
    }
    if(near(site.dance,7)) {
      const n=Math.floor(beat/32);
      once('stage',n,()=>speak('theo',zh()?['下一段，跟我一起拍手！','这一首送给回校的你们！','准备好了吗？一、二、三、四！'][n%3]:
        ['Clap with me on the next bar!','This one’s for everyone back on campus!','Ready? One, two, three, four!'][n%3],3600));
    }
    for(const a of rows) {
      if(a.kind!=='bench' || !a.mate || !near(site.table,6.4)) continue;
      const s=timeOf(a,t);
      if(s>4.3 && s<13) {
        once('seat-'+a.id,a.start,()=>{
          const title=guides().person(a.mate).name;
          const text=zh()?['你还记得第一次来校园时走的那条路吗？','要不要等会儿去听听草坪音乐会？','下次回学校，你最想带谁一起来？'][a.slot%3]:
            ['Do you remember your first walk here?','Shall we catch the concert after this?','Who would you bring next time?'][a.slot%3];
          speak(a.mate,text,5400,true);
          if(a.id===me.id) {
            const row=addMessage(text,{...guides().person(a.mate),name:'AI · '+title});
            const btn=document.createElement('button');btn.type='button';btn.className='day-link';
            btn.textContent=w().ask+' '+title;
            btn.onclick=()=>guides().ask(a.mate);row.append(btn);
          }
        });
      }
    }
  }
  function animate(p,pose,t) {
    const {x,y,yaw,walking,distance}=pose;
    Object.assign(p,{x,y,yaw,walking,distance,goal:null});
    p.lift=festivalGround(terrain,x,y)-terrain.worldY(x,-y)-.4+(pose.stage?site.stage.lift:0);
    p.social={...pose,photo:venue(p.id)==='photo',time:(t-epoch())/1000,talking:p.sayUntil>performance.now()};
    // Shift dancers by whole beats. They use different feet while their
    // claps and the room's music keep the exact same phase.
    const event=attendees.get(p.id);
    if(event?.kind==='concert') p.social.beat+=(event.id===p.id?event.slot:event.plus)*5%8;
    p.encounter=null;
    if(p.role) p.mode=walking?'walk':pose.pose==='wave'?'wave':p.social.talking?'talk':'idle';
    else if(pose.pose==='wave') p.waveUntil=Math.max(p.waveUntil,t<=current()?.shot?performance.now()+500:0);
  }
  function leave(manual=false) {
    if(closing && performance.now()-closing<500) return;
    closing=performance.now();
    act({op:'leave',manual});
  }
  function beforeMove(t,clock) {
    if(!me) return;
    const beat=musicBeat(epoch(),t);
    const a=current();
    for(const p of players.values()) p.social=null;
    const activeRound=Math.round(beat)/32|0;
    let total=0;
    for(const r of rows) {
      if(r.kind==='concert' && r.round===activeRound) total+=r.points||0;
      const p=players.get(r.id);
      if(!p) continue;
      if(r.kind==='free') {
        p.social={pose:'drink',flavour:r.drink,sip:sipLevel(r,t),time:(t-epoch())/1000};
        continue;
      }
      const pose=activityPose(r,t,epoch(),orders,false,framing);
      animate(p,pose,t);
      if(r.mate) animate(guides().person(r.mate),activityPose(r,t,epoch(),orders,true,framing),t);
      if(p===me) {
        if(r.end && t>=r.end) leave(true);
        driver.perform({key:r.kind+r.start,frame:activityCamera(r,p,t,terrain,o.camera.aspect),release:()=>leave(true)});
      }
    }
    energy=total;
    if(total>=8 && lastParty!==activeRound) {world.celebrate(site.dance);lastParty=activeRound;}
    if(!active()) driver.perform(null);
    for (const host of hosts) {
      const p=guides().person(host.id);
      animate(p,residentAt(host.id,epoch(),t,rows,orders),t);
    }
    dialogue(t,beat);
    if (a?.kind==='concert') audio.frame(beat);
    refresh(a,t,beat);
  }
  function render(t) {
    if(!me) return;
    scenery.update(t-epoch());
    world.update(musicBeat(epoch(),t),current()?.kind==='run',energy);
    if(shutter && t>=shutter && lastShot<shutter && current()?.kind==='photo') {
      const key=lastShot=shutter;
      queueMicrotask(()=>{ if(me && key===lastShot && current()?.kind==='photo') photo(); });
    }
  }

  function photo() {
    const ids=rows.filter(a=>a.kind==='photo').flatMap(a=>a.mate?[a.id,a.mate]:[a.id]);
    try {
      const canvas=photograph(o,ids);
      if(!canvas) return notice(w().photoWait);
      const words=w();
      album.innerHTML='<div class="day-head"><h2>'+words.shot+'</h2><button id="dayAlbumClose" aria-label="'+words.close+'">×</button></div>'+
        '<div class="postcard"></div><div class="day-download"><small>'+words.photoHint+'</small><a id="daySave" download="UTSC-Campus-Day.png">'+symbol('save')+words.save+'</a></div>';
      album.querySelector('.postcard').append(canvas);
      $('#dayAlbumClose').onclick=()=>album.close();
      const save=album.querySelector('a');
      save.href=canvas.toDataURL('image/png');
      if(!album.open) album.showModal();
    } catch {notice(w().photoFail);}
  }
  function button(id,title,fn,style='') {
    const b=document.createElement('button');b.id=id;b.type='button';b.className=style;
    b.textContent=title;b.onclick=fn;dock.append(b);return b;
  }
  function clap() {
    if(current()?.kind!=='concert') return;
    act({op:'clap',at:now()});audio.clap();
  }
  function invite() {
    if(performance.now()<invited) return;
    if(act({op:'invite'})) invited=performance.now()+14000;
  }
  function controls(a) {
    const s=w(), k=a?.kind;
    dock.replaceChildren();
    const more=$('#dayMore');
    more.hidden=true;
    if(!k) return;
    if(k==='concert' || k==='run') {
      more.hidden=false;more.textContent=scores.title+' ↗';more.onclick=scores.show;
    } else if(k==='coffee' || k==='bench') {
      const friend=a.mate || events[k].host;
      more.hidden=false;more.textContent='@'+guides().person(friend).name;
      more.onclick=()=>guides().ask(friend,k==='bench'?(zh()?'你最想念什么？':'What do you miss?'):'');
    }
    if(k==='coffee'||k==='bench'||k==='free') {
      button('daySip',s.sip,()=>act({op:'sip'}),'featured');
      if(k==='coffee') button('daySeat',s.joinSeat,()=>panel.open('bench',a.mate));
    }
    if(k==='concert') {
      button('dayClap',s.clap,clap,'featured');
      button('dayDance',s.dance,()=>act({op:'pose',action:current().action==='cheer'?'dance':'cheer'}));
      button('dayAudio',audio.enabled?s.mute:s.audio,async()=>{
        try {
          const on=await audio.toggle();
          if(current()?.kind!=='concert') audio.off();
          else at($('#dayAudio'),on?s.mute:s.audio);
        }catch{notice(s.noAudio);}
      });
    }
    if(k==='run') {
      button('dayBoost',s.boost,()=>act({op:'boost'}),'featured');
      button('dayAgain',s.again,()=>act({op:'join',kind:'run',mate:current()?.mate}),'featured');
    }
    if(k==='photo') {
      button('dayShutter',s.shoot,()=>act({op:'shutter'}),'featured');
      button('dayPose',s.pose,()=>{
        const i=gestures.indexOf(current()?.action);
        act({op:'pose',action:gestures[(i+1)%gestures.length]});
      });
    }
    if(k!=='free') button('dayInvite',s.signal,invite);
    button(k==='free'?'dayDrop':'dayLeave',({bench:s.rise,coffee:s.carry,free:s.finished})[k]||s.leave,()=>k==='free'?act({op:'dropCup'}):leave());
  }
  function refresh(a,t,beat) {
    scores.refresh(t);
    const s=w(),k=a?.kind;
    const key=(k||'')+(a?.start||0);
    if(previous!==key) {
      previous=key;controls(a);
      dock.hidden=!k;badge.hidden=!active();
      hud.classList.toggle('in-event',active());
      hud.dataset.activity=k||'';
      badge.dataset.activity=k||'';
    }
    if (!a) return;
    if (k==='free'||k==='bench'||k==='coffee') {
      const cup=k==='coffee'?t>=a.pickup+3100:!!a.drink;
      $('#daySip').hidden=!cup;
      $('#daySip').disabled=a.sip && t-a.sip<2700;
    }
    if(k==='free') return;
    const group=rows.filter(r=>r.kind===k);
    const count=group.reduce((n,p)=>n+1+Number(!!p.mate),0);
    const title=events[k][state.lang][0];
    let heading=title,detail='',note='',progress=0;
    const secondsIn=timeOf(a,t);
    $('#dayInvite').disabled=performance.now()<invited;
    if (k==='coffee') {
      heading=s.flavours[drinks.indexOf(a.flavour)];
      const waiting=orders.filter(r=>r.when<a.pickup && r.when>t).length;
      const left=Math.ceil((a.pickup-t)/1000);
      detail=left>0?(waiting?s.wait+' '+waiting+' '+s.cups:s.serving)+' · '+left+' '+s.seconds:s.enjoying;
      progress=(t-a.start)/(a.pickup-a.start);
      note=left>0?s.coffeeFree:title+' · '+s.drink;
      $('#daySeat').hidden=t<(a.second??a.pickup)+1800;
      at($('#dayLeave'),left>0?s.leave:s.carry);
      if(a.mate && t>=a.pickup && t<a.second) note=guides().person(a.mate).name+' · '+s.serving;
    } else if(k==='bench') {
      detail=a.end?s.rising:secondsIn<2?s.seating:s.sitting;
      progress=count/capacity.bench;note=(capacity.bench-count)+' '+s.seats+' · '+s.camera;
    } else if(k==='concert') {
      const step=(1+beat%1)%1, near=Math.min(step,1-step)<.16;
      const btn=$('#dayClap');
      if(!a.clap || t-a.clap>355) at(btn,s.clap);
      btn.classList.toggle('beat',near);
      at($('#dayDance'),a.action==='cheer'?s.dance:s.cheer);
      heading=s.beat+' · '+energy;
      detail=(a.streak||0)+' '+s.streak+' · 120 BPM';
      note=s.musicHelp;progress=(beat%32)/32;
    } else if(k==='run') {
      const race=raceStats(a,t);
      const cutoff=group.filter(b=>b.batch===a.batch && !b.late);
      const place=1+cutoff.filter(r=>{
        const other=raceStats(r,t);
        return other.finish?(!race.finish || other.seconds<race.seconds):other.distance>race.distance;
      }).length;
      heading=race.countdown>0?s.ready+' · '+Math.ceil(race.countdown):race.finish?s.finish:s.running;
      detail=(race.finish?Math.round(loop.length):Math.floor(race.distance))+' / '+Math.round(loop.length)+' m · '+seconds(race.seconds,state.lang);
      note=(a.late?s.late:s.place+' '+place+' / '+cutoff.length)+' · '+(race.finish?s.completed:s.runHelp);
      progress=race.distance/loop.length;
      const b=$('#dayBoost'),again=$('#dayAgain');
      b.hidden=race.finish;b.disabled=race.countdown>0||race.cooldown>0;
      at(b,race.cooldown>0?s.boost+' '+Math.ceil(race.cooldown):s.boost);
      again.hidden=!race.finish;
      const wait=group.some(p=>p.batch===a.batch && !raceStats(p,t).finish);
      again.disabled=wait;
      at(again,wait?s.joinNext:s.again);
      if(race.finish && !settled) {world.celebrate(me);settled=true;}
    } else if(k==='photo') {
      const taking=shutter && t<shutter;
      detail=taking?s.countdown+' '+Math.ceil((shutter-t)/1000):s[a.action||'wave']+' · '+count+' / '+capacity.photo;
      note=s.photoHint;progress=taking?1-(shutter-t)/3500:count/capacity.photo;
      $('#dayShutter').disabled=!!taking;
    }
    at(primary,heading);at(sub,detail);at(foot,note);
    bar.style.transform='scaleX('+clamp(progress)+')';
  }
  function clear() {
    scores.clear();
    if(panel.active) panel.close();
    if(album.open) album.close();
    scenery.clear();restoreSky();
    clearTimeout(toastTimer);audio.dispose();world.leave();
    me=null;previous='';shutter=lastShot=invited=energy=0;closing=0;lastParty=-1;settled=false;
    records.clear();index();spoken.clear();driver.perform(null);
    album.replaceChildren();dock.replaceChildren();
    dock.hidden=badge.hidden=prompt.hidden=true;
    hud.classList.remove('in-event');delete hud.dataset.activity;
  }
  addEventListener('keydown',e=>{
    if (!me || e.isComposing || e.altKey || e.metaKey || e.ctrlKey ||
        e.target.closest('input,textarea,select,dialog,[contenteditable]') || e.repeat) return;
    if(current()?.kind==='concert' && e.code==='Space') {
      e.preventDefault();e.stopImmediatePropagation();clap();
    }
  },true);
  return {enter,receive,clear,beforeMove,render,venue,open:panel.open,leave,
    get active(){return active();},get dialog(){return panel.active||album.open||scores.active||scenery.active;},
    get current(){return current();},updateText:panel.language};
}
