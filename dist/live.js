import * as THREE from 'three';
import { guideAsset, mapActors } from './guide-actors.js?v=551a6b60f8';
import { companions,castIds as avatars } from './campus-people.js?v=551a6b60f8';
import { createVisitorActors, createVisitorPreview } from './visitor-actors.js?v=551a6b60f8';
import { visitorControls } from './visitor-controls.js?v=551a6b60f8';
import { walkSurface } from './escort-path.js?v=551a6b60f8';
import { ROAD_STYLE } from './world.js?v=551a6b60f8';
import { LIVE_COLORS, LIVE_LIMIT } from './live-protocol.js?v=551a6b60f8';
import { connectCampus, validRoom, newRoom } from './live-connection.js?v=551a6b60f8';
import { liveWords } from './live-copy.js?v=551a6b60f8';
import { roomGuides } from './live-guides.js?v=551a6b60f8';

const $ = selector => document.querySelector(selector);
const compact = () => innerWidth < 880 || innerHeight < 580;
const wrap = a => Math.atan2(Math.sin(a),Math.cos(a));
const profile = p => [p.year,p.major].filter(Boolean).join(' · ');
function node(type,classname='',text='') {
  const el = document.createElement(type);
  if (classname) el.className=classname;
  el.textContent=text;
  return el;
}
function button(cls,title,action) {
  const el = node('button',cls,title);
  el.type='button'; el.onclick=action;
  return el;
}
function label(el,text) {
  el.title=text; el.setAttribute('aria-label',text);
}

export function liveCampus(options) {
  const {state,scene,terrain,net,data,camera,redraw} = options;
  const strings = () => liveWords[state.lang];
  const join = $('#liveJoin'), hud = $('#liveHUD'), room = $('#liveRoom'), enter = $('#liveEnter');
  const nick = $('#liveName'), major = $('#liveMajor'), year = $('#liveYear');
  const roster = $('#liveRoster'), chat = $('#liveChat'), input = $('#liveInput');
  const planner=$('#livePlan'), destination=$('#liveDest'), trip=$('#liveTrip');
  let place=null;
  const log = $('#liveMessages'), unread = $('#liveUnread'), invite = $('#liveCopy');
  const surface = walkSurface(data,terrain,ROAD_STYLE,net);
  const driver = visitorControls({...options,surface,stick:$('#liveStick'),avoid:()=>state.walk.avoid});
  const actors = createVisitorActors({scene,terrain,redraw});
  const players = new Map(), muted = new Set();
  const projection = new THREE.Vector3();
  let avatar = avatars[Math.floor(Math.random()*avatars.length)];
  let color = LIVE_COLORS[Math.floor(Math.random()*LIVE_COLORS.length)];
  let preview, inviteRoom, roomId, self, connection, reconnecting=false;
  let lastPose, lastSent=0, lastFollow=null, hintTimer, toastTimer, view=0, nextRange=0, meetingId;
  const views = ['behind','front','overhead'];
  function meet(id) {
    if (connection?.send({type:'meet',id})) meetingId=id;
  }
  const friends=mapActors({...options,guides:companions,groupName:'Campus companions'});
  friends.group.visible=false;
  const spots=new Map([...options.map.spots,...friends.spots].map(s=>[s.guide.id,s]));
  const mentors=roomGuides({...options,friends,driver,players,strings,surface,muted,addMessage,showChat,notice,button,node,meet,
    send:msg=>connection?.send(msg),
    resetView(){view=0;$('#liveView span').textContent=strings().front;lastPose=null;},
    hidePanels(){showPlan(false);showChat(false);showRoster(false);invite.hidden=true;},
  });
  const localError = code=>strings().errors[code] || strings()[code] || strings().errors.invalid;
  function showError(code) {
    const el = $('#liveError');
    el.textContent=code ? localError(code) : '';
    el.hidden=!code;
  }
  function notice(text) {
    const el = $('#liveToast');
    el.textContent=text; el.hidden=false;
    clearTimeout(toastTimer);
    toastTimer=setTimeout(()=>{el.hidden=true;},3500);
  }
  function caption() {
    const s=strings();
    $('#liveDisclosure').textContent=(room.value==='campus'?s.public:s.shared)+' '+s.privacy;
  }
  function showPreview() {
    for (const b of $('#liveFaces').children) b.setAttribute('aria-pressed',String(b.dataset.id===avatar));
    for (const b of $('#liveColors').children) b.setAttribute('aria-pressed',String(b.dataset.color===color));
    join.style.setProperty('--outfit',color);
    if (join.open) {
      preview ||= createVisitorPreview($('#livePreview'));
      preview.show(avatar,color);
    }
  }
  for (const id of avatars) {
    const b=button('', '',()=>{avatar=id; showPreview();});
    b.dataset.id=id;
    const img=node('img'); img.src=guideAsset(id,'webp'); img.alt=id[0].toUpperCase()+id.slice(1);
    b.append(img);
    $('#liveFaces').append(b);
  }
  for (const tint of LIVE_COLORS) {
    const b=button('','',()=>{color=tint; showPreview();});
    b.dataset.color=tint;
    b.style.setProperty('--tint',tint);
    $('#liveColors').append(b);
  }
  function updateText() {
    const s=strings();
    for (const el of document.querySelectorAll('[data-live]')) el.textContent=s[el.dataset.live];
    for (const el of document.querySelectorAll('[data-live-title]')) label(el,s[el.dataset.liveTitle]);
    for (const el of document.querySelectorAll('[data-live-ph]')) el.placeholder=s[el.dataset.livePh];
    label($('#joinCampus'),s.launch); label($('#liveFaces'),s.faces); label($('#liveColors'),s.colors);
    Array.from($('#liveColors').children).forEach((b,i)=>label(b,s.palette[i]));
    label(hud,s.launch);
    mentors.updateText();
    caption();
  }
  function busy(on) {
    enter.disabled=room.disabled=nick.disabled=year.disabled=major.disabled=on;
    $('#liveStyle').inert=on;
    enter.textContent=on ? strings().connecting : strings().enter;
  }
  function showJoin(code) {
    if (join.open || self) return;
    showError(code);
    busy(false);
    caption();
    join.showModal();
    showPreview();
  }
  function selectRoom(value) {
    inviteRoom=validRoom(value) && value!=='campus'?value:null;
    room.querySelector('[value=invite]').hidden=!inviteRoom;
    room.value=inviteRoom?'invite':value==='new'?'new':'campus';
  }
  function clearRoomURL() {
    const url = new URL(location.href);
    if (url.searchParams.has('join')) {
      url.searchParams.delete('join');
      history.replaceState(null,'',url);
    }
  }
  function cancelJoin() {
    join.close(); preview?.hide(); connection?.close(); connection=null;
    busy(false); clearRoomURL();
  }
  join.oncancel=e=>{e.preventDefault();cancelJoin();};
  $('#liveCancel').onclick=cancelJoin;
  $('#joinCampus').onclick=()=>showJoin();
  room.onchange=caption;
  $('#liveProfile').onsubmit=e=>{
    e.preventDefault();
    if (connection || self) return;
    if (!nick.value.trim()) return showError('profile');
    roomId=room.value==='new' ? newRoom() : room.value==='invite' ? inviteRoom : 'campus';
    if (!validRoom(roomId)) return showError('invalid');
    const info={name:nick.value.trim(),major:major.value.trim(),year:year.value.trim(),avatar,color};
    showError(); busy(true);
    connection=connectCampus(roomId,info,receive,status);
  };

  function showChat(on) {
    chat.hidden=!on;
    $('#liveChatBtn').setAttribute('aria-expanded',String(on));
    if (on) {
      mentors.show(false);
      showPlan(false);
      showRoster(false);
      unread.hidden=true; unread.textContent='';
      log.scrollTop=log.scrollHeight;
    } else input.blur();
  }
  function showRoster(on) {
    if (on) { mentors.show(false);showPlan(false); showChat(false); nextRange=0; }
    roster.hidden=!on;
    $('#liveRosterBtn').setAttribute('aria-expanded',String(on));
  }
  function showPlan(on) {
    planner.hidden=!on;
    $('#liveDestBtn').setAttribute('aria-expanded',String(on));
    if (!on) return;
    mentors.show(false);
    showRoster(false);
    if (compact()) showChat(false);
    const previous=place?.id || state.sel?.id;
    destination.replaceChildren(new Option(strings().choose,''));
    const buildings=[...options.places.values()].filter(p=>p.kind==='campus').sort((a,b)=>
      Number(b.category==='teach')-Number(a.category==='teach') || (a.code||'zz').localeCompare(b.code||'zz'));
    for (const p of buildings) destination.add(new Option((p.code?p.code+' · ':'')+(p[state.lang]||p.en),p.id));
    destination.value=buildings.some(p=>p.id===previous)?previous:'';
    destination.focus({preventScroll:true});
  }
  function addMessage(text,player) {
    const row=node('div','live-message');
    if (player) {
      row.dataset.id=player.id;
      const name=node('b','',player.name);
      name.style.color=player.color;
      row.append(name,node('span','',text));
    } else row.append(node('small','',text));
    const atEnd=log.scrollHeight-log.scrollTop-log.clientHeight < 32;
    log.append(row);
    while (log.childElementCount>80) log.firstChild.remove();
    if (atEnd || player===self) log.scrollTop=log.scrollHeight;
    if (player && player!==self && chat.hidden) {
      unread.hidden=false;
      unread.textContent=String(Math.min(99,Number(unread.textContent)+1));
    }
    return row;
  }
  function followUI() {
    lastFollow=driver.following;
    const who=players.get(lastFollow) || mentors.followed(lastFollow), el=$('#liveFollowing'), s=strings();
    el.hidden=!who;
    el.textContent=who ? s.following+' · '+who.name+' ×' : '';
    for (const p of players.values()) if (p.follow) {
      p.follow.textContent=who===p?s.unfollow:s.follow;
      p.follow.setAttribute('aria-pressed',String(who===p));
    }
  }
  function mute(p) {
    const off=muted.has(p.id);
    if (off) muted.delete(p.id);
    else {
      muted.add(p.id);
      p.waveUntil=p.sayUntil=0;
      p.bubble.textContent='';
      for (const row of [...log.children]) if (row.dataset.id===p.id) row.remove();
    }
    p.mute.textContent=off?strings().mute:strings().unmute;
    p.mute.setAttribute('aria-pressed',String(!off));
  }
  function peopleChanged() {
    const s=strings(), list=$('#liveList');
    list.replaceChildren();
    $('#liveCount').textContent=players.size+' / '+LIVE_LIMIT;
    for (const p of players.values()) {
      const row=node('div','live-person');
      row.dataset.id=p.id;
      const photo=node('img'); photo.alt=''; photo.src=guideAsset(p.avatar,'webp'); photo.style.background=p.color;
      const info=node('div','live-bio');
      info.append(node('strong','',p.name+(p===self?' · '+s.you:'')),node('small','',profile(p)));
      row.append(photo,info);
      if (p!==self) {
        p.range=node('span','live-range');
        info.prepend(p.range);
        const controls=node('div','live-social');
        p.follow=button('live-follow',s.follow,()=>{
          if (driver.following===p.id) driver.stop();
          else if (!driver.follow(self,p)) notice(localError('blocked'));
          followUI();
        });
        p.mute=button('live-mute',muted.has(p.id)?s.unmute:s.mute,()=>mute(p));
        p.mute.setAttribute('aria-pressed',String(muted.has(p.id)));
        controls.append(p.follow,button('live-meet',s.meet,()=>meet(p.id)),p.mute);
        row.append(controls);
      }
      list.append(row);
    }
    if (players.size===1) list.append(node('p','live-empty',s.empty));
    nextRange=0;
    followUI();
  }

  function addPlayer(entry) {
    const p={...entry,distance:0,waveUntil:0,sayUntil:0,goal:null};
    const tag=p.tag=node('div','live-tag');
    tag.dataset.id=p.id;
    tag.style.setProperty('--person',p.color);
    p.bubble=node('span','live-say');
    p.bubble.hidden=true;
    tag.append(p.bubble,node('b','',p.name));
    $('#liveTags').append(tag);
    players.set(p.id,p);
    return p;
  }
  function resetPeople() {
    mentors.clear();
    driver.stop();
    players.clear();
    $('#liveTags').replaceChildren();
    $('#liveList').replaceChildren();
    lastSent=0; lastPose=null; meetingId=null;
  }
  function welcome(msg) {
    const first=!self, s=strings();
    if (first) {
      preview?.hide(); join.close();
      options.beforeOpen();
      options.isolate(true);
      document.body.classList.add('outing-active','live-active');
      hud.hidden=false;
      view=0;
      $('#liveRoomLabel').textContent=roomId==='campus'?s.lobby:s.group;
      $('#liveView span').textContent=s[views[1]];
      $('#liveHints').textContent=matchMedia('(pointer:coarse)').matches?s.touch:s.keys;
      $('#liveHints').hidden=false;
      hintTimer=setTimeout(()=>{$('#liveHints').hidden=true;},9000);
      showRoster(false);showChat(!compact());
      addMessage(s.greeting);
      hud.focus({preventScroll:true});
      clearRoomURL();
    } else {
      driver.leave();
      resetPeople();
      addMessage(s.restored);
    }
    reconnecting=false;
    hud.classList.remove('disconnected');
    self=addPlayer(msg.self);
    self.tag.classList.add('is-me');
    for (const p of msg.players) addPlayer(p);
    driver.enter(self);
    driver.setView(views[view]);
    mentors.enter(self,msg.stage);
    const nearest=[...players.values()].filter(p=>p!==self).sort((a,b)=>
      Math.hypot(a.x-self.x,a.y-self.y)-Math.hypot(b.x-self.x,b.y-self.y))[0];
    if (nearest) driver.greet(nearest);
    peopleChanged();
    redraw();
  }
  function status(code) {
    if (code==='reconnecting') {
      if (!reconnecting) {driver.stop();notice(strings().offline);}
      reconnecting=true;
      hud.classList.add('disconnected');
      return;
    }
    connection=null;
    if (!self) { busy(false);showError(code); return; }
    // A failed reconnect must not switch someone from an invited group to
    // the public campus, or generate a different group on the next try.
    const previous=self;
    leave();
    selectRoom(roomId);
    nick.value=previous.name;
    major.value=previous.major;
    year.value=previous.year;
    showJoin(code);
  }
  function receive(msg) {
    if (msg.type==='welcome') return welcome(msg);
    if (!self) return;
    const s=strings(), p=players.get(msg.id);
    if (['question','answer','expeditions','hello','crossing'].includes(msg.type)) return mentors.receive(msg);
    if (msg.type==='join') {
      const other=addPlayer(msg.player);
      if (players.size===2) driver.greet(other);
      addMessage(other.name+' '+s.arrived);
      mentors.welcome(other);
      peopleChanged();
    } else if (msg.type==='error') {
      if (msg.code==='position' && p===self) {
        driver.teleport(self,msg.x,msg.y);
        self.yaw=msg.yaw;
      }
      notice(localError(msg.code));
    } else if (p) {
      if (msg.type==='leave') {
        if (driver.following===p.id) driver.stop();
        driver.greet(null);
        players.delete(p.id);muted.delete(p.id);p.tag.remove();
        addMessage(p.name+' '+s.gone);
        peopleChanged();
      } else if (msg.type==='move' && p!==self) {
        p.goal=msg;
      } else if (msg.type==='meet') {
        p.goal=null;
        p.yaw=msg.yaw;
        if (p===self) {
          driver.teleport(p,msg.x,msg.y);
          driver.setView(views[view]);
          driver.greet(players.get(meetingId) || mentors.person(meetingId));
          if (mentors.person(meetingId)) mentors.arrived(meetingId);
          meetingId=null;
          lastPose=null;
        } else {
          p.x=msg.x;p.y=msg.y;p.walking=false;
          if (!muted.has(p.id) && Math.hypot(p.x-self.x,p.y-self.y)<2.8) driver.greet(p);
        }
      } else if (!muted.has(p.id)) {
        if (msg.type==='chat') {
          addMessage(msg.text,p);
          p.sayUntil=performance.now()+6000;
          p.bubble.textContent=msg.text;
        }
        if (msg.type==='wave') {
          p.waveUntil=performance.now()+3600;
          addMessage(p.name+' '+s.waved);
        }
      }
    }
  }
  function leave() {
    if (join.open) {cancelJoin();return;}
    if (!self) return;
    if ($('#guideDialog').open) options.closePrivate();
    connection?.close(); connection=null;
    driver.leave();actors.clear();resetPeople();
    muted.clear();self=null;
    clearTimeout(hintTimer);clearTimeout(toastTimer);
    $('#liveToast').hidden=true; invite.hidden=true;showPlan(false);
    trip.hidden=true;place=null;
    $('#liveLink').value=input.value=nick.value=major.value=year.value='';
    unread.hidden=true;unread.textContent='';
    log.replaceChildren();
    document.body.classList.remove('outing-active','live-active');
    hud.hidden=true;
    options.isolate(false);
    selectRoom('campus');
    $('#joinCampus').focus({preventScroll:true});
    redraw();
  }
  $('#liveExit').onclick=leave;
  $('#liveRosterBtn').onclick=()=>showRoster(roster.hidden);
  $('#liveRosterClose').onclick=()=>showRoster(false);
  $('#liveChatBtn').onclick=()=>showChat(chat.hidden);
  $('#liveChatClose').onclick=()=>showChat(false);
  $('#liveFollowing').onclick=()=>{driver.stop();followUI();};
  $('#liveDestBtn').onclick=()=>showPlan(planner.hidden);
  $('#livePlan .live-bar button').onclick=()=>showPlan(false);
  planner.onsubmit=e=>{
    e.preventDefault();
    const selected=options.places.get(destination.value);
    if (selected?.kind!=='campus') return;
    showPlan(false);
    if (driver.walkToBuilding(options.targetOf(selected))) {
      place=selected;
      $('#liveHints').hidden=true;
    } else notice(strings().noPath);
    hud.focus({preventScroll:true});
  };
  trip.onclick=()=>driver.stop();
  $('#liveWave').onclick=()=>connection?.send({type:'wave'});
  $('#liveView').onclick=()=>{
    view=(view+1)%views.length;
    driver.setView(views[view]);
    $('#liveView span').textContent=strings()[views[(view+1)%views.length]];
  };
  $('#liveComposer').onsubmit=e=>{
    e.preventDefault();
    const text=input.value.trim();
    if (text && connection?.send(mentors.outgoing(text))) input.value='';
    else if (text) notice(strings().offline);
  };
  $('#liveInvite').onclick=async()=>{
    const url=new URL(location.pathname,location.origin);
    url.searchParams.set('lang',state.lang);
    url.searchParams.set('join',roomId);
    $('#liveLink').value=url.href;
    try {await navigator.clipboard.writeText(url.href); if (self) notice(strings().copied);}
    catch {
      if (!self) return;
      invite.hidden=false;
      $('#liveLink').select();
    }
  };
  $('#liveCopy button').onclick=()=>{invite.hidden=true;};
  addEventListener('pagehide',leave);
  addEventListener('keydown',e=>{
    if (!self || $('#guideDialog').open || e.isComposing || e.altKey || e.metaKey || e.ctrlKey) return;
    if (e.key==='Escape') {
      if (!invite.hidden) invite.hidden=true;
      else if (!mentors.panel.hidden) mentors.show(false);
      else if (!planner.hidden) showPlan(false);
      else if (!roster.hidden) showRoster(false);
      else if (!chat.hidden) showChat(false);
      else leave();
      e.preventDefault();e.stopImmediatePropagation();
    } else if (e.key==='Enter' && !e.target.closest('input,button,select,textarea')) {
      e.preventDefault();showChat(true);input.focus();
    }
  },true);

  function update(now,dt) {
    if (!self) return;
    mentors.beforeMove(now);
    driver.update(self,reconnecting?0:dt);
    if (place) {
      const remaining=driver.remaining;
      trip.hidden=remaining==null;
      if (remaining==null) place=null;
      else {
        const text=(place.code||place[state.lang]||place.en)+' · '+Math.ceil(remaining)+' m  ×';
        if (trip.textContent!==text) trip.textContent=text;
      }
    }
    if (lastFollow!==driver.following) followUI();
    if (!mentors.onTour && !reconnecting && now-lastSent>=200 && (!lastPose ||
        Math.hypot(self.x-lastPose.x,self.y-lastPose.y)>.01 ||
        Math.abs(wrap(self.yaw-lastPose.yaw))>.015 || self.walking!==lastPose.walking)) {
      const pose={type:'move',x:self.x,y:self.y,yaw:self.yaw,walking:self.walking};
      if (connection.send(pose)) {lastPose=pose;lastSent=now;}
    }
    const nearby=[], labels=[];
    const ranges=!roster.hidden && now>=nextRange;
    mentors.render(now);
    for (const p of [...players.values(),...mentors.leaders]) {
      const ai=!!p.role;
      if (!ai && p!==self) {
        if (p.goal) {
          const factor=1-Math.exp(-dt/.085);
          const dx=(p.goal.x-p.x)*factor,dy=(p.goal.y-p.y)*factor;
          p.x+=dx;p.y+=dy;
          p.yaw+=wrap(p.goal.yaw-p.yaw)*factor;
          p.distance+=Math.hypot(dx,dy);
          p.walking=Math.hypot(dx,dy)>dt*.1;
        }
        p.lift=surface(p.x,p.y);
      }
      p.waving=now<p.waveUntil;
      const metres=Math.hypot(self.x-p.x,self.y-p.y);
      if (ranges && p.range) p.range.textContent=options.distance(metres);
      const near=metres<(ai?42:110);
      if (near && !ai) nearby.push(p);
      projection.set(p.x,terrain.worldY(p.x,-p.y)+p.lift+2.42,-p.y).project(camera);
      const tag=p.tag;
      tag.hidden=!near || Math.abs(projection.z)>1 || Math.abs(projection.x)>1 || Math.abs(projection.y)>1 ||
        (ai && (p.sayUntil<=now && metres>20 || !spots.get(p.id)?.actor?.root.visible));
      tag.classList.toggle('waving',p.waving);
      if (tag.hidden) continue;
      p.bubble.hidden=p.sayUntil<=now;
      labels.push({tag,x:(projection.x+1)*innerWidth/2,y:(1-projection.y)*innerHeight/2,
        priority:(p.sayUntil>now ? 10000+p.sayUntil-now : 0) + (p===self?500:ai?-100:0)-metres});
    }
    if (ranges) nextRange=now+500;
    // Lay out the newest bubbles first. Suppress distant names if a crowd
    // would otherwise overlap the speaker or the controls.
    const occupied=[];
    for (const {tag,x,y} of labels.sort((a,b)=>b.priority-a.priority)) {
      const w=tag.offsetWidth,h=tag.offsetHeight;
      const left=Math.max(5,Math.min(innerWidth-w-5,x-w/2));
      const bottom=Math.max(64+h,y);
      let top=bottom-h;
      for (const r of occupied) {
        if (left<r.right+4 && left+w+4>r.left && top+h+4>r.top && top<r.bottom+4) top=r.top-h-5;
      }
      if (top<57 || top+h>innerHeight-52 || bottom-top-h>130) { tag.hidden=true;continue; }
      occupied.push({top,left,right:left+w,bottom:top+h});
      occupied.sort((a,b)=>b.top-a.top);
      tag.style.transform='translate3d('+Math.round(left)+'px,'+Math.round(top)+'px,0)';
    }
    actors.update(nearby,dt);
    return true;
  }
  return { updateText, leave, update, active:()=>!!self, invitation(value) {
    selectRoom(value);
    showJoin();
  }};
}
