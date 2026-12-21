import { guides, guideContext, findPlaces, placeLabel } from './guidebook.js?v=775537e84d';
import { actorFor, guideAsset, mapActors, portraitStage } from './guide-actors.js?v=775537e84d';
import { defaultConnection, modelError, modelSettings } from './guide-settings.js?v=775537e84d';
import { askModel } from './guide-api.js?v=775537e84d';
import { words } from './guide-copy.js?v=775537e84d';
import { createOutings } from './guide-outing.js?v=775537e84d';
import { allPeople,personById } from './campus-people.js?v=775537e84d';
import { activityReply } from './campus-conversation.js?v=775537e84d';
import { events } from './festival-copy.js?v=775537e84d';

const $ = selector => document.querySelector(selector);
function element(tag, cls, text) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text) node.textContent = text;
  return node;
}
function title(button, text) {
  button.setAttribute('aria-label', text);
  button.title = text;
}

export function campusGuides(options) {
  const { state, data, places, labels, redraw, choose, walkTo, duration, distance, origin, changeLang } = options;
  const map = mapActors({ guides, ...options });
  const strings = () => words[state.lang];
  const dialog = $('#guideDialog'), launch = $('#guideBtn'), chat = $('#guideLog'), input = $('#guideInput');
  const notice = $('#guideNotice'), audio = $('#guideAudio'), poster = $('#guidePoster'), portrait = $('#guidePortrait');
  const sessions = new Map(allPeople.map(g => [g.id, {config:defaultConnection(), entries:[], draft:''}]));
  let guide = guides[0], stage, pending, voice, readAloud = false, gestureTimer, portraitTicket = 0;
  const session = () => sessions.get(guide.id);
  const inRoom = () => document.body.classList.contains('live-active');
  const planner = $('#guidePlanner'), destination = $('#guideDestination');
  const campuses = [...places.values()].filter(p=>p.kind==='campus').sort((a,b)=>
    Number(b.category==='teach') - Number(a.category==='teach') || (a.code||'zz').localeCompare(b.code||'zz'));
  let walkStart;
  const walks = createOutings({...options,guides,map,open,close,plan,configFor:g=>sessions.get(g.id).config});
  function plan(start, preset) {
    walkStart = start;
    const zh = state.lang==='zh';
    const from = start ? (zh?'当前位置':'Current position') : origin();
    $('#planOrigin').textContent = zh ? '从' + from + '附近的室外步道出发' : 'From the outdoor path near ' + from;
    destination.replaceChildren(new Option(strings().destination, ''));
    for (const p of campuses) destination.add(new Option((p.code?p.code+' · ':'') + placeLabel(p,state.lang),p.id));
    destination.value = preset || (state.sel?.kind==='campus' ? state.sel.id : '');
    planner.hidden = false;
    $('#guideTrip').setAttribute('aria-expanded','true');
    destination.focus({preventScroll:true});
  }
  function hidePlanner() {
    planner.hidden = true;
    walkStart = undefined;
    $('#guideTrip').setAttribute('aria-expanded','false');
  }
  function startTrip(person,place,start) {
    if (!walks.lead(person,place,start)) {
      if (dialog.open) message(strings().noPath);
      else options.toast(strings().noPath);
      return false;
    }
    return true;
  }
  planner.onsubmit = e => {
    e.preventDefault();
    startTrip(guide,places.get(destination.value),walkStart);
  };
  $('#guideTrip').onclick = () => planner.hidden ? plan() : hidePlanner();
  $('#guideMeet').onclick = $('#meetMap').onclick = () => walks.meet(guide);
  $('#guideRoam').onclick = () => walks.watch(guide);
  const settings = modelSettings({
    strings,
    apply(config, every) {
      for (const record of every ? sessions.values() : [session()]) {
        if (JSON.stringify(record.config) !== JSON.stringify(config)) {
          record.entries = [];
          record.config = {...config};
        }
      }
      updateText();
    },
  });
  const pinsEnabled = () => state.layers.pois && !state.timeline && !state.walk.pick && !state.tour;
  for (const spot of map.spots) {
    const {guide:g,marker} = spot;
    const icon = element('img');
    icon.alt = '';
    icon.src = guideAsset(g.id,'webp');
    icon.style.backgroundColor = g.color;
    $('#guideFaces').append(icon.cloneNode());
    const button = element('button');
    button.type = 'button';
    button.dataset.guideId = g.id;
    button.style.setProperty('--person',g.color);
    button.append(icon,element('span','',g.name));
    button.onclick = () => open(g);
    $('#guidePeople').append(button);
    const label = labels.add({
      kind:'guide', pri:1450, maxD:2350, visible:pinsEnabled,
      pos:marker, onClick:() => open(g),
      html:lang => '<img alt="" src="' + icon.getAttribute('src') + '"><span>' + g.name +
        '<span class="guide-sr"> · ' + g.role[lang] + '</span></span>',
    });
    label.el.dataset.person = g.id;
    spot.label = label;
    label.el.style.setProperty('--person',g.color);
    label.el.setAttribute('aria-haspopup','dialog');
  }
  for (const g of allPeople.slice(guides.length)) {
    const button=element('button','live-only-person');
    button.type='button';
    button.dataset.guideId=g.id;
    button.style.setProperty('--person',g.color);
    const icon=element('img');icon.alt='';icon.src=guideAsset(g.id,'webp');
    button.append(icon,element('span','',g.name));
    button.onclick=()=>open(g);
    $('#guidePeople').append(button);
  }
  function message(text = '') {
    notice.textContent = text;
    notice.hidden = !text;
  }
  function soundButton() {
    audio.hidden = !('speechSynthesis' in window && 'SpeechSynthesisUtterance' in window);
    audio.setAttribute('aria-pressed', String(readAloud));
    title(audio, readAloud ? strings().mute : strings().audio);
  }
  function stopSound() {
    clearTimeout(gestureTimer);
    if (voice) {
      voice.onend = voice.onerror = voice.onstart = null;
      voice = null;
      speechSynthesis.cancel();
    }
    stage?.pose('Idle');
  }
  function react(text) {
    stopSound();
    stage?.pose('Talk');
    gestureTimer = setTimeout(() => stage?.pose('Idle'), Math.max(1600,Math.min(5500, text.length * 56)));
    if (!readAloud || audio.hidden) return;
    const utterance = voice = new SpeechSynthesisUtterance(text.slice(0,1800));
    utterance.lang = state.lang === 'zh' ? 'zh-CN' : 'en-CA';
    utterance.pitch = guide.id === 'marcus' ? .86 : 1.03;
    utterance.onstart = () => {
      clearTimeout(gestureTimer);
      stage?.pose('Talk');
    };
    utterance.onend = () => { voice = null; stopSound(); };
    utterance.onerror = () => {
      voice = null;
      stopSound();
      readAloud = false;
      soundButton();
      message(strings().speechFail);
    };
    speechSynthesis.speak(utterance);
  }
  function resizeInput() {
    input.style.height = 'auto';
    input.style.height = Math.min(input.scrollHeight,105) + 'px';
    $('#guideSend').disabled = !input.value.trim();
  }
  function updateText() {
    const s = strings(), lang = state.lang;
    document.querySelectorAll('[data-guide]').forEach(el => {
      if (Object.hasOwn(s,el.dataset.guide)) el.textContent=s[el.dataset.guide];
    });
    document.querySelectorAll('[data-guide-title]').forEach(el => title(el,s[el.dataset.guideTitle]));
    $('#guidePeople').setAttribute('aria-label',s.people);
    title(launch, s.launch);
    for (const el of $('#guidePeople').children) {
      const g = personById.get(el.dataset.guideId);
      title(el, g.name + ' · ' + g.role[lang]);
      el.setAttribute('aria-pressed',String(g === guide));
    }
    $('#guideName').textContent = guide.name;
    $('#guideRole').textContent = guide.role[lang];
    $('#guideStop').textContent = s.location;
    if (!planner.hidden) plan(walkStart,destination.value);
    const {config} = session();
    $('#guideMode').textContent = config.provider === 'map' ? s.local : (config.model || s.custom);
    $('#guidePrivacy').textContent = config.provider === 'map' ? s.localPrivacy : s.remotePrivacy;
    if (inRoom()) {
      $('#guideBack span').textContent=lang==='zh'?'返回房间':'Back to room';
      $('#guidePrivacy').textContent=(lang==='zh'?'仅你可见。':'Only you see this chat. ')+$('#guidePrivacy').textContent;
    }
    input.placeholder = s.input.replace('{name}',guide.name);
    input.setAttribute('aria-label',input.placeholder);
    if (settings.visible()) settings.fields();
    soundButton();
    if (dialog.open) renderHistory();
  }
  function addEntry({ role, text, targets = [], error, activity }) {
    const row = element('div', 'guide-entry ' + role);
    row.append(element('div','guide-bubble',text));
    if(inRoom() && !error && activity && options.openEvent) {
      const label=events[activity]?.[state.lang][0] || (state.lang==='zh'?'校园集章':'Stamps');
      const link=element('button','guide-route');
      link.type='button';link.dataset.activity=activity;
      link.append(element('span','',label),element('b','','→'));
      link.onclick=()=>{
        const friend=guide.venue?'':guide.id;
        close();options.openEvent(activity,friend);
      };
      row.append(link);
    }
    for (const p of inRoom()?[]:targets) {
      const link = element('button','guide-route');
      link.type = 'button';
      const name = (p.code ? p.code + ' · ' : '') + placeLabel(p,state.lang);
      const trip = walkTo(p);
      link.append(element('span','',name),element('b','',trip ? duration(trip.time) : strings().walk));
      title(link, strings().walk + ' · ' + name);
      link.onclick = () => { close(); choose(p); };
      if (p.kind === 'campus') {
        const group = element('div','guide-target');
        const lead = element('button','guide-lead',strings().lead);
        lead.type = 'button';
        title(lead,strings().lead + ' · ' + name);
        lead.onclick = () => startTrip(guide,p,walkStart);
        group.append(link,lead);
        row.append(group);
      } else row.append(link);
    }
    if (error) {
      const retry = element('button','guide-retry',strings().retry);
      retry.type = 'button';
      retry.onclick = () => send(error);
      row.append(retry);
    }
    chat.append(row);
    chat.scrollTop = chat.scrollHeight;
    return row;
  }
  function renderHistory() {
    chat.replaceChildren();
    const {entries} = session();
    addEntry({role:'assistant intro',text:guide.hello[state.lang]});
    if (!entries.length && !pending) {
      const prompts = element('div','guide-prompts');
      const suggestions=guide.questions[state.lang].slice();
      if(inRoom() && guide.venue) {
        const activityPrompts={coffee:'Coffee cart',concert:'Join the concert',bench:'Take a seat on the bench',photo:'Group photo',run:'Join the fun run'};
        suggestions[0]=state.lang==='zh'?events[guide.venue].zh[0]:activityPrompts[guide.venue];
      }
      for (const prompt of suggestions) {
        const button = element('button','',prompt);
        button.type = 'button';
        button.onclick = () => send(prompt);
        prompts.append(button);
      }
      chat.append(prompts);
    }
    for (const entry of entries) addEntry(entry);
    if (pending) {
      addEntry({ role:'user', text:pending.question });
      addEntry({ role:'assistant waiting', text:strings().thinking });
    }
    chat.scrollTop = entries.length || pending ? chat.scrollHeight : 0;
    resizeInput();
  }
  function busy(on) {
    $('#guideSend').hidden = on;
    $('#guideCancel').hidden = !on;
    $('#guideSettingsBtn').disabled = on;
    chat.setAttribute('aria-busy',String(on));
  }
  function cancel() {
    if (!pending) return;
    const { controller, question } = pending;
    pending = null;
    controller.abort();
    if (!input.value) input.value = question;
    busy(false);
    stopSound();
    renderHistory();
    message(strings().stopped);
  }
  async function send(raw) {
    const question = raw.trim();
    if (!question || pending || !dialog.open || settings.visible()) return;
    const { entries, config } = session();
    message();
    stopSound();
    // A clear navigation request is handled locally, even in a model chat.
    if (!inRoom() && /(?:带我|领我|陪我)(?:一起|走|前往|走路|步行)?(?:去|到)|(?:take|guide|walk|lead) me (?:to|there)\b/i.test(question)) {
      let targets = findPlaces(places,question,walkTo,state.sel).filter(p=>p.kind==='campus');
      if (!targets.length && /那里|那儿|过去|there/i.test(question)) {
        targets = entries.findLast(m=>m.targets?.some(p=>p.kind==='campus'))?.targets.filter(p=>p.kind==='campus') || [];
      }
      if (targets.length===1) {
        input.value = '';
        if (!startTrip(guide,targets[0],walkStart)) {input.value=question;resizeInput();}
        return;
      }
      plan(walkStart,targets[0]?.id);
      return;
    }
    input.value = '';
    resizeInput();
    chat.querySelector('.guide-prompts')?.remove();
    const user = { role:'user', text:question };
    addEntry(user);
    const context = guideContext({guide, question, places, data, state, walkTo, duration, distance, origin:origin()});
    const answer = { role:'assistant', text:context.text, targets:context.targets };
    // Resolve fictional activities locally too. Never include the active
    // roster, profile, coordinates or any room transcript in a model call.
    const event=inRoom()?activityReply(guide.id,question,state.lang):null;
    if(event) {
      answer.activity=event.venue || (event.destination==='stamp-walk'?'trail':null);
      answer.text=event.text;answer.targets=[];
      context.system+='\nThe visitor is asking about a fictional event in the digital twin. '+event.text;
    }
    if (config.provider !== 'map') {
      const turns = entries.filter(m => !m.error && !m.failed).slice(-12).map(m => ({role:m.role, content:m.text.slice(0,2000)}));
      turns.push({role:'user', content:question});
      const controller = new AbortController();
      pending = { controller, question };
      addEntry({role:'assistant waiting',text:strings().thinking});
      busy(true);
      stage?.pose('Think');
      try {
        const reply = await askModel(config,context.system,turns,controller.signal);
        if (pending?.controller !== controller) return;
        answer.text = reply;
        if (!answer.targets.length) answer.targets = findPlaces(places,reply,walkTo);
      } catch (e) {
        if (pending?.controller !== controller) return;
        user.failed = true;
        answer.error = question;
        answer.text = modelError(e,strings());
        answer.targets = [];
      } finally {
        if (pending?.controller === controller) {
          pending = null;
          chat.querySelector('.waiting')?.remove();
          busy(false);
          stopSound();
        }
      }
    }
    entries.push(user,answer);
    if (entries.length > 80) entries.splice(0,2);
    addEntry(answer);
    if (!answer.error) react(answer.text);
  }

  async function open(person) {
    if (dialog.open && person === guide) return;
    if (dialog.open) {
      cancel();
      session().draft = input.value;
    } else {
      options.beforeOpen();
      dialog.showModal();
    }
    stopSound();
    settings.close();
    hidePlanner();
    guide = person;
    const ticket = ++portraitTicket;
    stage?.clear();
    portrait.hidden = true;
    poster.src = guideAsset(guide.id,'webp');
    poster.hidden = false;
    dialog.style.setProperty('--person', guide.color);
    dialog.style.setProperty('--scenery','url("' + new URL(guideAsset(guide.scenery||guide.id,'jpg'),document.baseURI).href + '")');
    $('#guideLoad').textContent = strings().loading;
    input.value = session().draft;
    message();
    updateText();
    redraw();
    try {
      const actor = await actorFor(guide.id);
      if (ticket !== portraitTicket) return;
      portrait.hidden = false;
      stage ||= portraitStage(portrait);
      stage.show(actor);
      if (pending) stage.pose('Think');
      poster.hidden = true;
      $('#guideLoad').textContent = '';
    } catch {
      if (ticket !== portraitTicket) return;
      portrait.hidden = true;
      $('#guideLoad').textContent = strings().fallback;
    }
  }
  function close() {
    if (!dialog.open) return;
    ++portraitTicket;
    cancel();
    session().draft = input.value;
    stopSound();
    stage?.clear();
    settings.close();
    hidePlanner();
    dialog.close();
    if (!guides.includes(guide)) guide=guides[0];
    if (new URLSearchParams(location.search).has('guide')) {
      const link = new URL(location.href);
      link.searchParams.delete('guide');
      history.replaceState(null,'',link);
    }
    redraw();
  }
  // Handle the settings subview at keydown. Native dialog cancel events are
  // not always cancelable (for example, after a series of Escape presses).
  dialog.onkeydown = e => {
    if (e.key !== 'Escape' || e.isComposing) return;
    e.preventDefault();
    e.stopPropagation();
    if (e.repeat) return;
    if (settings.visible()) settings.back();
    else if (!planner.hidden) hidePlanner();
    else close();
  };
  dialog.oncancel = e => {
    e.preventDefault();
    if (settings.visible() && e.cancelable) settings.back();
    else if (!planner.hidden && e.cancelable) hidePlanner();
    else close();
  };
  $('#guideBack').onclick = close;
  $('#guideLang').onclick = () => { message(); changeLang(); };
  $('#guideLocate').onclick = () => walks.watch(guide);
  launch.onclick = () => open(guide);
  $('#guideClear').onclick = () => {
    cancel();
    stopSound();
    session().entries = [];
    input.value = '';
    renderHistory();
    message(strings().reset);
    input.focus({preventScroll:true});
  };
  $('#guideSettingsBtn').onclick = () => {
    stopSound();
    settings.open(guide,session().config);
  };
  audio.onclick = () => {
    readAloud = !readAloud;
    soundButton();
    if (!readAloud) stopSound();
    else if (!pending) {
      const latest = session().entries.findLast(m => m.role === 'assistant' && !m.error);
      react(latest?.text || guide.hello[state.lang]);
    }
  };
  $('#guideComposer').onsubmit = e => { e.preventDefault(); send(input.value); };
  $('#guideCancel').onclick = cancel;
  input.oninput = resizeInput;
  input.onkeydown = e => {
    if (!e.isComposing && e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      send(input.value);
    }
  };
  return {
    map,
    privateChat(id) { open(personById.get(id) || guides[0]); },
    updateText, close() { walks.leave(); close(); },
    launch(params) {
      const person = guides.find(g => g.id === params.get('guide'));
      const scene = params.get('scene'), code = params.get('walk');
      if (scene==='meet' || scene==='roam' || code) {
        const url = new URL(location.href);
        for (const key of ['guide','scene','walk']) url.searchParams.delete(key);
        history.replaceState(null,'',url);
        guide = person || guide;
        if (scene==='meet') walks.meet(guide);
        else if (scene==='roam') walks.watch(guide);
        else startTrip(guide,campuses.find(p=>p.code && p.code===code?.toUpperCase()));
      } else if (person) open(person);
    },
    card(container,place) {
      if (place?.kind!=='campus' || !place.id) return;
      const row=element('div','wk-guide'), picker=element('select'), button=element('button','wk-lead',strings().lead);
      for (const g of guides) picker.add(new Option(g.name,g.id));
      picker.setAttribute('aria-label',strings().people);
      picker.value=guide.id;
      button.type='button';
      button.onclick=()=>{
        guide = guides.find(g=>g.id===picker.value);
        startTrip(guide,place);
      };
      row.append(picker,button);
      container.append(row);
    },
    active:walks.active,
    update: (now,dt) => walks.update(now,dt,dialog.open),
    tap(pointerRay, surface) {
      const person = map.hit(pointerRay,surface);
      if (person) open(person);
      return !!person;
    },
  };
}
