import { createRoam } from './guide-roam.js?v=a6749fbde5';
import { outdoorNet, escortPath, sampleWalk, walkSurface } from './escort-path.js?v=a6749fbde5';
import { guideView, makeSigns } from './guide-view.js?v=a6749fbde5';
import { groupChat } from './guide-social.js?v=a6749fbde5';
import { guideAsset } from './guide-actors.js?v=a6749fbde5';
import { words } from './guide-copy.js?v=a6749fbde5';
import { ROAD_STYLE } from './world.js?v=a6749fbde5';
import { outingVoices } from './guide-voices.js?v=a6749fbde5';

const $ = selector => document.querySelector(selector);
function setText(el, value) {
  if (el.textContent !== value) el.textContent = value;
}
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const wrap = a => Math.atan2(Math.sin(a),Math.cos(a));
const icon = path => '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="' + path + '"/></svg>';

export function createOutings(options) {
  const { net, buildings, terrain, state, camera, controls, map, guides, open, close, configFor, plan,
    redraw, origin, distance, duration, targetOf, choose, beforeOpen } = options;
  const roam = createRoam(guides,outdoorNet(net,buildings.recs));
  const surface = walkSurface(options.data,terrain,ROAD_STYLE,net);
  const view = guideView({...options,surface});
  const signs = makeSigns($('#outingSigns'),guides);
  const panel = $('#outing'), pause = $('#outingPause'), speed = $('#outingSpeed'), seek = $('#outingSeek');
  const line = $('#outingLine'), title = $('#outingTitle'), face = $('#outingFace');
  const zh = () => state.lang === 'zh';
  const copy = () => words[state.lang];
  let run = null, lastLabels = 0, background = 0;
  function error(text) {
    $('#outingError').textContent = text;
    $('#outingError').hidden = !text;
  }
  const ai = groupChat({guides, configFor, state, error, ready:()=>run?.mode==='meet' && roam.gathered,
    unpause:()=>setPause(false)});
  const voices = outingVoices($('#outingVoice'),state,error);

  function setPause(value) {
    run.paused = value;
    pause.setAttribute('aria-label', value ? (zh()?'继续':'Resume') : (zh()?'暂停':'Pause'));
    pause.title = pause.getAttribute('aria-label');
    pause.innerHTML = icon(value ? 'M7 4v16l13-8Z' : 'M8 5v14M16 5v14');
    panel.dataset.paused = String(value);
  }
  function setView(type) {
    run.view = type;
    run.snap = true;
    panel.dataset.view = type;
    $('#outingView span').textContent = type === 'overhead' ? (zh()?'跟随':'Follow') :
      type === 'behind' ? (zh()?'看正面':'Front') : (zh()?'俯瞰':'Overhead');
  }
  function nameOf(g) {
    if (face.dataset.id === g.id) return;
    face.dataset.id = g.id;
    panel.style.setProperty('--person',g.color);
    face.src = guideAsset(g.id,'webp');
  }
  function changeLead(g) {
    run.guide = g;
    run.snap = true;
    for (const b of $('#outingSwitch').children) b.setAttribute('aria-pressed',String(b.dataset.id===g.id));
    nameOf(g);
  }
  for (const g of guides) {
    const button = document.createElement('button');
    button.type='button';
    button.dataset.id = g.id;
    button.title = g.name;
    button.style.setProperty('--person',g.color);
    const portrait = document.createElement('img');
    portrait.alt = g.name;
    portrait.src = guideAsset(g.id,'webp');
    button.append(portrait);
    button.onclick = () => { changeLead(g); prepare(run); };
    $('#outingSwitch').append(button);
  }

  async function prepare(trip) {
    const ticket = ++trip.ticket;
    const chosen = map.spots.filter(s=>trip.mode==='meet' || s.guide===trip.guide);
    trip.loading = true;
    const loaded = await Promise.all(chosen.map(s=>map.prepare(s)));
    if (run!==trip || ticket!==trip.ticket) return;
    trip.loading = false;
    if (loaded.some(model=>!model)) error(copy().fallback);
    redraw();
  }
  function enter(mode, guide, detail={}) {
    const launching = !run;
    if (!launching) leave(false);
    close();
    beforeOpen();
    if (launching) options.isolate(true,detail.place);
    if (mode === 'meet') roam.meet();
    const escort = mode === 'escort';
    run = { mode, guide, ticket:0, snap:true, paused:false, metres:0, arrived:false, ...detail };
    document.body.classList.add('outing-active');
    panel.hidden = false;
    panel.dataset.mode = mode;
    panel.dataset.arrived = 'false';
    panel.setAttribute('aria-label', zh()?'校园漫步':'Campus walk');
    error('');
    $('#outingProgress').hidden = !escort;
    $('#outingActions').hidden = escort;
    $('#outingMeet').hidden = $('#outingSwitch').hidden = mode==='meet';
    $('#outingAI').hidden = mode!=='meet';
    $('#outingVoice').hidden = mode!=='meet';
    $('#outingAI').disabled = true;
    $('#outingLead').hidden = mode==='meet';
    $('#outingTalk').textContent = mode==='meet' ? copy().roam : copy().chat;
    speed.value='1';
    speed.hidden = mode==='meet';
    seek.value = 0;
    pause.hidden = false;
    changeLead(guide);
    setPause(false);
    setView(escort?'behind':'front');
    view.enter(detail.route);
    prepare(run);
    panel.focus({preventScroll:true});
    redraw();
  }
  function leave(restore = true) {
    if (!run) return;
    const trip = run;
    ai.stop();
    voices.close();
    if (trip.mode === 'meet') roam.reset();
    if (trip.mode === 'escort') {
      const {x,y} = trip.sampler.at(trip.metres);
      roam.resumeAt(trip.guide.id,x,y);
    }
    run = null;
    if (!restore) return;
    view.leave();
    options.isolate(false);
    document.body.classList.remove('outing-active');
    panel.hidden = true;
    $('#guideBtn').focus({preventScroll:true});
    redraw();
  }
  function lead(guide, place, start = state.walk.start) {
    if (!place || place.kind !== 'campus') return false;
    const route = escortPath(net,start,targetOf(place),state.walk.avoid,buildings.recs);
    if (!route) return false;
    const sampler = sampleWalk(route.pts);
    const from = start===state.walk.start ? origin() : (zh()?'当前位置':'Current position');
    const total = route.time * 5/state.walk.pace;
    enter('escort',guide,{place, route, sampler, from, total});
    return true;
  }
  function onArrival(arrived) {
    run.arrived = arrived;
    panel.dataset.arrived = String(arrived);
    pause.hidden = speed.hidden = arrived;
    $('#outingSkip').textContent = arrived ? (zh()?'查看教学楼':'View building') : (zh()?'跳到终点':'Skip to end');
    if (arrived && !run.wasHere) {
      run.wasHere = true;
      setPause(false);
      setView('front');
    }
  }
  function seekTo(fraction) {
    run.metres = fraction * run.sampler.length;
    run.snap = true;
    if (run.arrived && fraction < 1) {
      run.wasHere = false;
      setPause(true);
      setView('behind');
    }
    onArrival(fraction >= 1);
  }
  pause.onclick = () => setPause(!run.paused);
  seek.oninput = () => seekTo(Number(seek.value)/1000);
  speed.onchange = () => {
    if (+speed.value >= 8) setView('overhead');
    else if (run.view==='overhead') setView(run.mode==='escort'?'behind':'front');
  };
  $('#outingView').onclick = () => setView(run.view==='overhead' ?
    (run.mode==='meet'?'front':'behind') : run.view==='behind'?'front':'overhead');
  $('#outingExit').onclick = () => leave();
  $('#outingSkip').onclick = () => {
    if (!run.arrived) { seekTo(1); return; }
    const {place} = run;
    leave();
    choose(place);
  };
  $('#outingMeet').onclick = () => enter('meet',run.guide);
  $('#outingTalk').onclick = () => {
    const {guide,mode} = run;
    if (mode==='meet') return enter('roam',guide);
    leave();
    open(guide);
  };
  $('#outingLead').onclick = () => {
    const g = run.guide;
    const {x,y} = roam.people.find(p=>p.guide.id===g.id);
    leave();
    open(g);
    plan({x,y});
  };
  addEventListener('keydown', e => {
    if (!run || e.isComposing || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key==='Escape') {
      e.preventDefault(); e.stopImmediatePropagation();
      if (!$('#outingForm').hidden || ai.active) ai.stop();
      else leave();
    } else if (e.code==='Space' && !e.target.closest('input,select,button')) {
      e.preventDefault(); setPause(!run.paused);
    } else if (e.key==='/' || e.key.toLowerCase()==='f') e.stopPropagation();
  },true);
  $('#scene').addEventListener('click', e => {
    if (!run) return;
    const person = map.hit(controls.rayAt(e.clientX,e.clientY));
    if (person) { leave(); open(person); }
  });

  function direction(trip,position) {
    if (trip.metres < 6) {
      const gap = trip.route.startGap;
      const prefix = zh() ? '从' + trip.from + '出发' : 'Starting at ' + trip.from;
      return gap > 4 ? (zh() ? '从' + trip.from + '附近的步道出发，距起点 ' : prefix + ' · path offset ') + distance(gap) :
        prefix + (state.walk.avoid ? (zh()?' · 避开已标注的楼梯':' · Mapped stairs excluded') : '');
    }
    const remaining = trip.sampler.length - trip.metres;
    if (remaining < 20) return zh()?'快到了，终点在楼外步道上。':'Almost there. We’ll stop on the path outside.';
    for (let d=3; d<Math.min(30,remaining); d+=2) {
      const next = trip.sampler.at(trip.metres+d);
      const turn = wrap(position.yaw-next.yaw);
      if (Math.abs(turn) > .68) {
        if (zh()) return '前方约 ' + d + ' 米' + (turn>0?'右转':'左转');
        return 'Turn ' + (turn>0?'right':'left') + ' in about ' + d + ' m';
      }
    }
    return zh()?'沿着青色路线继续走':'Continue along the turquoise path';
  }
  function escortFrame(trip,dt) {
    const { sampler, route, total, guide, place } = trip;
    roam.step(dt,guide.id);
    const length = sampler.length;
    trip.metres = total <= 0 ? length : Math.min(length,trip.metres + dt * length / total);
    const done = trip.metres >= length-.001;
    if (done !== trip.arrived || !trip.initialized) onArrival(done);
    trip.initialized = true;
    const p = sampler.at(trip.metres);
    if (done) {
      // Face the visitor with the requested building behind the guide.
      const [x,y] = options.data.info[place.info].lp;
      p.yaw = Math.atan2(p.x-x,y-p.y);
    }
    const person = { ...p, guide, mode:done?'idle':'walk', distance:trip.metres };
    const index = guides.indexOf(guide);
    const people = roam.people.slice();
    people[index] = person;
    const destination = (place.code ? place.code + ' · ' : '') + (place[state.lang] || place.en);
    const fraction = length ? trip.metres / length : 1;
    seek.value = Math.round(fraction*1000);
    const gap = Math.max(1,Math.round(route.gap));
    const remaining = Math.max(0,Math.ceil(length-trip.metres));
    const text = done ? (zh()?'已到达 · ':'Arrived · ') : guide.name + '  ›  ';
    setText(title,text + destination);
    title.title = title.textContent;
    setText(line,trip.loading ? copy().loading : done ? (zh() ?
      '楼外步道，距建筑约 ' + gap + ' 米。请现场确认入口。' :
      'About ' + gap + ' m from the building. Check the entrance on site.') : direction(trip,p));
    setText($('#outingRemaining'),done ? (zh()?'室外路线 ':'Outdoor walk ') + distance(length) :
      (zh()?'剩余 ':'Remaining ') + remaining + ' m · ' + duration(total*(1-fraction)));
    seek.setAttribute('aria-valuetext',$('#outingRemaining').textContent);
    return {people, person};
  }
  function socialFrame(trip,dt) {
    const meet = trip.mode==='meet';
    if (!ai.active) roam.step(dt);
    const turn = ai.step(dt);
    if (turn) roam.faceSpeaker(turn.guide.id,dt);
    const people = turn ? roam.people.map(p=>({...p,line:null,mode:p.guide===turn.guide && turn.speaking?'talk':'listen'})) : roam.people;
    const speaker = people.find(p=>p.mode==='talk');
    const person = people.find(p=>p.guide===(turn?.guide || (meet && speaker?.guide) || trip.guide));
    if (meet) {
      $('#outingAI').disabled = !roam.gathered;
      if (roam.gathered) trip.guide = person.guide;
    }
    nameOf(person.guide);
    setText(title,person.guide.name + ' · ' + (meet ? (turn ? copy().aiMeet : copy().meet) : copy().roam));
    const chat = speaker && (meet || person===speaker || person.guide.id===speaker.partner);
    setText(line,trip.loading ? copy().loading : turn?.text ||
      (chat && speaker.line ? (meet?'':speaker.guide.name + ' · ') + speaker.line[state.lang] :
        meet ? (zh()?'大家正在学生中心附近碰面…':'Meeting near the Student Centre…') :
        (zh()?'正在漫步 · ':'Walking · ') + options.nearby(person.x,person.y)));
    if (meet) voices.update(speaker?.guide ?? null,line.textContent,trip.paused || trip.loading);
    return {people,person};
  }
  function update(now, dt, openDialog) {
    if (run) {
      const trip = run;
      const elapsed = trip.paused || trip.loading || document.hidden ? 0 : dt * Number(speed.value);
      const group = trip.mode === 'meet';
      const {people,person} = trip.mode==='escort' ? escortFrame(trip,elapsed) : socialFrame(trip,elapsed);
      for (const p of people) p.lift = surface(p.x,p.y);
      view.follow(person,group?people:null,trip.view,dt,trip.snap || reduced.matches);
      map.update(now,false,true,people,true,trip.paused);
      signs(camera,people,map.spots,person,group);
      trip.snap=false;
      return true;
    }
    const enabled = !state.timeline && !state.tour;
    if (enabled && !openDialog && !document.hidden && !reduced.matches) {
      background += dt;
      if (background >= (controls.dist > 120 ? .15 : .03)) {
        roam.step(background * (controls.dist > 120 ? 6 : 1));
        background = 0;
      }
    }
    for (const p of roam.people) p.lift = surface(p.x,p.y);
    const changed = map.update(now,openDialog,enabled,roam.people,false,false);
    if (enabled && !openDialog && now-lastLabels > (controls.dist>120 ? 180 : 48)) {
      lastLabels = now;
      map.spots.forEach((spot,i)=>{
        const p = roam.people[i], el = spot.label.el;
        const text = p.mode==='talk' && controls.dist<95 && p.line?.[state.lang];
        let tip = el.querySelector('.talk-tip');
        if (!text) tip?.remove();
        else {
          if (!tip) { tip=document.createElement('span'); tip.className='talk-tip'; el.append(tip); }
          if (tip.textContent!==text) tip.textContent=text;
        }
        el.classList.toggle('speaking',p.mode==='talk');
      });
      options.refreshLabels();
    }
    return changed;
  }
  return { lead, update, leave, active:()=>!!run,
    watch:g=>enter('roam',g), meet:g=>enter('meet',g) };
}
