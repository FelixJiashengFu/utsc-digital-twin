import * as THREE from 'three';
import { guideAsset, mapActors } from './guide-actors.js?v=775537e84d';
import { companions,avatarIds as avatars } from './campus-people.js?v=775537e84d';
import { createVisitorActors, createVisitorPreview } from './visitor-actors.js?v=775537e84d';
import { visitorControls } from './visitor-controls.js?v=775537e84d';
import { walkSurface } from './escort-path.js?v=775537e84d';
import { ROAD_STYLE } from './world.js?v=775537e84d';
import { LIVE_COLORS, LIVE_LIMIT } from './live-protocol.js?v=775537e84d';
import { connectCampus, validRoom, newRoom } from './live-connection.js?v=775537e84d';
import { liveWords } from './live-copy.js?v=775537e84d';
import { roomGuides } from './live-guides.js?v=775537e84d';
import { hosts } from './festival-people.js?v=775537e84d';
import { festivalGround } from './festival-site.js?v=775537e84d';
import { createFestival } from './festival-client.js?v=775537e84d';
import { createLiveRadar } from './live-radar.js?v=775537e84d';
import { wearableOptions } from './wearable-options.js?v=775537e84d';
import { stampCount,stampStops } from './trail-book.js?v=775537e84d';
import { campusPassport } from './trail-client.js?v=775537e84d';
import { liveReactions } from './live-reactions.js?v=775537e84d';
import { createCampusGrove } from './campus-grove.js?v=775537e84d';
import { spaceWalkers } from './live-crowd.js?v=775537e84d';
import { addCampusFronts } from './campus-fronts.js?v=775537e84d';
import { streetView } from './street-view.js?v=775537e84d';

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
  const wear=$('#liveWear'), change=$('#liveChange');
  const roster = $('#liveRoster'), chat = $('#liveChat'), input = $('#liveInput');
  const planner=$('#livePlan'), destination=$('#liveDest'), trip=$('#liveTrip');
  let place=null;
  const log = $('#liveMessages'), unread = $('#liveUnread'), invite = $('#liveCopy');
  const paths = walkSurface(data,terrain,ROAD_STYLE,net);
  const surface=(x,y)=>x>=-52 && x<=-22 && y>=21 && y<=37
    ? festivalGround(terrain,x,y)-terrain.worldY(x,-y)-.4 : paths(x,y);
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
  function immersion(on) {
    if(on) common.hidePanels();
    hud.classList.toggle('immersed',on);
    $('#liveRestore').hidden=!on;
    if(self) hud.focus({preventScroll:true});
  }
  $('#liveRestore').onclick=()=>immersion(false);
  const friends=mapActors({...options,guides:[...companions,...hosts],groupName:'Campus companions'});
  friends.group.visible=false;
  const spots=new Map([...options.map.spots,...friends.spots].map(s=>[s.guide.id,s]));
  const common={...options,friends,driver,players,strings,surface,muted,addMessage,showChat,notice,button,node,meet,immersion,
    send:msg=>connection?.send(msg),
    resetView(){view=0;$('#liveView span').textContent=strings().front;lastPose=null;},
    hidePanels(){showPlan(false);showChat(false);showRoster(false);mentors.show(false);invite.hidden=true;},
  };
  const festival=createFestival({...common,guides:()=>mentors});
  const mentors=roomGuides({...common,festival});
  const reacts=liveReactions({...common,festival,mentors});
  const grove=createCampusGrove(options);
  let fronts,loadingFronts,viewFronts;
  function loadFronts() {
    if(fronts) {fronts.visible=true;return;}
    loadingFronts ||= addCampusFronts(options).then(group=>{
      fronts=group;
      group.visible=!!self;
      scene.add(group);
      options.fixtures.push(...group.userData.colliders);
      viewFronts=streetView(group);
      redraw();
    }).catch(()=>{loadingFronts=null;console.warn('Building entrances unavailable.');});
  }
  const passport=campusPassport({...common,festival,mentors,peopleChanged,
    go(site) {
      if (festival.active) return notice(strings().inActivity);
      if (driver.walkToBuilding(site)) {
        place=site;
        $('#liveHints').hidden=true;
      } else notice(strings().noPath);
    },
  });
  function follow(id) {
    if(festival.active) return notice(strings().inActivity);
    const p=players.get(id)||mentors.person(id);
    if(driver.following===id) driver.stop();
    else if(!p || !driver.follow(self,p)) notice(localError('blocked'));
    followUI();
  }
  const radar=createLiveRadar({...options,players,people:mentors.people,meet,follow,following:()=>driver.following,
    activity:kind=>stampStops.some(s=>s.id===kind)?passport.open(kind):festival.open(kind),
    activityFor:id=>festival.venue(id),closePanels:common.hidePanels,
  });
  $('#liveMapBtn').onclick=()=>radar.open(self);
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
      preview.show(avatar,color,wear.value);
    }
  }
  wear.onchange=showPreview;
  const smallForm=matchMedia('(max-width: 410px)');
  function compactProfile() {
    const cn=state.lang==='zh',s=strings();
    const labels={grad:'Grad cap',knit:'Beanie',audio:'Headphones',shades:'Sunglasses',maple:'Maple band'};
    const rooms={new:cn?'新建小组':'New group',campus:cn?s.lobby:'Public',invite:cn?s.invited:'Invited group'};
    major.placeholder=smallForm.matches&&!cn?'e.g. Math':s.majorHint;
    for(const opt of room.options) opt.textContent=smallForm.matches?rooms[opt.value]:s[opt.dataset.live];
    for(const opt of wear.options) {
      const name=wearableOptions.find(v=>v.id===opt.value)?.[state.lang]||s.original;
      opt.textContent=smallForm.matches&&!cn?labels[opt.value]||'Original':name;
      opt.title=name;
    }
  }
  smallForm.addEventListener('change',compactProfile);
  change.onchange=()=>{
    if(!self || !connection?.send({type:'style',wear:change.value})) notice(strings().offline);
    if(self) change.value=self.wear||'';
  };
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
    for(const el of [wear,change]) {
      const picked=el.value;
      el.replaceChildren(new Option(s.original,''),...wearableOptions.map(v=>new Option(v[state.lang],v.id)));
      el.value=picked;
    }
    for (const el of document.querySelectorAll('[data-live]')) el.textContent=s[el.dataset.live];
    for (const el of document.querySelectorAll('[data-live-title]')) label(el,s[el.dataset.liveTitle]);
    for (const el of document.querySelectorAll('[data-live-ph]')) el.placeholder=s[el.dataset.livePh];
    compactProfile();
    label($('#joinCampus'),s.launch); label($('#liveFaces'),s.faces); label($('#liveColors'),s.colors);
    Array.from($('#liveColors').children).forEach((b,i)=>label(b,s.palette[i]));
    label(hud,s.launch);
    mentors.updateText();
    festival.updateText();
    caption();
  }
  function busy(on) {
    enter.disabled=room.disabled=nick.disabled=year.disabled=major.disabled=wear.disabled=on;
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
    if (wear.value) info.wear=wear.value;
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
      const bio=[profile(p),wearableOptions.find(a=>a.id===p.wear)?.[state.lang],
        p.stamps?s.passport+' '+stampCount(p.stamps)+'/4':null].filter(Boolean).join(' · ');
      info.append(node('strong','',p.name+(p===self?' · '+s.you:'')),node('small','',bio));
      row.append(photo,info);
      if (p!==self) {
        p.range=node('span','live-range');
        info.prepend(p.range);
        const controls=node('div','live-social');
        p.follow=button('live-follow',s.follow,()=>follow(p.id));
        p.mute=button('live-mute',muted.has(p.id)?s.unmute:s.mute,()=>mute(p));
        p.mute.setAttribute('aria-pressed',String(muted.has(p.id)));
        controls.append(p.follow,button('live-meet',s.meet,()=>meet(p.id)),
          button('live-five',reacts.label,()=>reacts.offer(p)),p.mute);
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
    immersion(false);
    radar.close();
    passport.clear();
    reacts.clear();
    grove.leave();
    if(fronts) fronts.visible=false;
    hud.classList.remove('pairing');
    festival.clear();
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
    change.value=wear.value=self.wear||'';
    self.tag.classList.add('is-me');
    for (const p of msg.players) addPlayer(p);
    driver.enter(self);
    driver.setView(views[view]);
    mentors.enter(self,msg.stage);
    festival.enter(self,msg.activities);
    passport.enter(self);
    reacts.enter(self);
    grove.enter();
    loadFronts();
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
    if (msg.type==='festival' || msg.type==='festivalInvite') return festival.receive(msg);
    if (msg.type==='stamp' && p) return passport.collected(p,msg);
    if (msg.type==='emote' || msg.type?.startsWith('highfive')) return reacts.receive(msg);
    if (msg.type==='style' && p) {
      p.wear=msg.wear;
      if (p===self) change.value=wear.value=p.wear;
      peopleChanged();
      return;
    }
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
        festival.receive(msg);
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
    if(festival.active) return notice(strings().inActivity);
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
    if (!self || $('#guideDialog').open || radar.active || festival.dialog || passport.active || reacts.active ||
        e.isComposing || e.altKey || e.metaKey || e.ctrlKey) return;
    if ((e.code==='KeyH' && !e.repeat && !e.target.closest('input,select,textarea,[contenteditable]')) ||
        (e.key==='Escape' && hud.classList.contains('immersed'))) {
      immersion(!hud.classList.contains('immersed'));
      e.preventDefault();e.stopImmediatePropagation();return;
    }
    if (e.key==='Escape') {
      if (!invite.hidden) invite.hidden=true;
      else if (!mentors.panel.hidden) mentors.show(false);
      else if (!planner.hidden) showPlan(false);
      else if (!roster.hidden) showRoster(false);
      else if (!chat.hidden) showChat(false);
      else if (festival.active) festival.leave();
      else leave();
      e.preventDefault();e.stopImmediatePropagation();
    } else if (e.key==='Enter' && !e.target.closest('input,button,select,textarea')) {
      e.preventDefault();immersion(false);showChat(true);input.focus();
    }
  },true);

  function update(now,dt) {
    if (!self) return;
    mentors.beforeMove(now);
    const t=mentors.clock();
    festival.beforeMove(t,now);
    reacts.update(t);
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
    if (!festival.active && !mentors.onTour && !reconnecting && now-lastSent>=200 && (!lastPose ||
        Math.hypot(self.x-lastPose.x,self.y-lastPose.y)>.01 ||
        Math.abs(wrap(self.yaw-lastPose.yaw))>.015 || self.walking!==lastPose.walking)) {
      const pose={type:'move',x:self.x,y:self.y,yaw:self.yaw,walking:self.walking};
      if (connection.send(pose)) {lastPose=pose;lastSent=now;}
    }
    const nearby=[], labels=[];
    const pairing=!!self.reactionFrame;
    hud.classList.toggle('pairing',pairing);
    const ranges=!roster.hidden && now>=nextRange;
    for (const p of players.values()) {
      if (p!==self) {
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
    }
    const everyone=[...players.values(),...mentors.leaders];
    spaceWalkers(everyone,self,driver,festival.venue,dt);
    mentors.render(now);
    festival.render(t);
    passport.update(now);
    grove.update(self,now);
    viewFronts?.(camera.position,options.controls.target,options.controls.dist<25);
    if(radar.active) radar.update(self,now);
    for (const p of everyone) {
      const ai=!!p.role;
      p.waving=now<p.waveUntil || p.social?.pose==='wave';
      const metres=Math.hypot(self.x-p.x,self.y-p.y);
      if (ranges && p.range) p.range.textContent=options.distance(metres);
      const near=metres<(ai?42:110);
      if (near && !ai) nearby.push(p);
      const height=(pairing?2.06:2.38)-(p.social?.pose==='sit' ? .48*(p.social.weight??1) : 0);
      const reached=p.social?.presentation || p.sidestepped;
      if(reached) projection.set(reached.x,reached.h+height,-reached.y).project(camera);
      else projection.set(p.x,terrain.worldY(p.x,-p.y)+p.lift+height,-p.y).project(camera);
      const tag=p.tag;
      tag.hidden=!near || (pairing && !p.social?.presentation) || Math.abs(projection.z)>1 || Math.abs(projection.x)>1 || Math.abs(projection.y)>1 ||
        (festival.active && metres>11 && p.sayUntil<=now) ||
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
    // A passerby can come directly between the lens and the two hands.
    // Only cut away a foreground rig on this viewer's short close-up.
    if(pairing) {
      const f=self.reactionFrame;
      const sight=new THREE.Vector3(f.x,f.h,-f.y).sub(camera.position);
      const offset=new THREE.Vector3();
      for(const p of [...players.values(),...mentors.leaders]) {
        if(p.social?.presentation) continue;
        const spot=spots.get(p.id);
        const root=spot?.actor?.root||(!p.role&&scene.getObjectByName('visitor-'+p.id));
        if(!root?.visible) continue;
        offset.copy(root.position);offset.y+=1.36;
        offset.sub(camera.position);
        const u=offset.dot(sight)/Math.max(.001,sight.lengthSq());
        if(u>0 && u<1.04 && offset.addScaledVector(sight,-u).length()<1.15) {
          root.visible=false;
          if(spot?.shadow) spot.shadow.visible=false;
        }
      }
    }
    return true;
  }
  return { updateText, leave, update, active:()=>!!self, openEvent(kind,friend) {
    if(!self) return;
    if(kind==='trail') passport.open();
    else festival.open(kind,friend);
  },invitation(value) {
    selectRoom(value);
    showJoin();
  }};
}
