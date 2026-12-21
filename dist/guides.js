import { guides, guideContext, findPlaces, placeLabel } from './guidebook.js?v=6bff201466';
import { actorFor, guideAsset, mapActors, portraitStage } from './guide-actors.js?v=6bff201466';
import { defaultConnection, modelError, modelSettings } from './guide-settings.js?v=6bff201466';
import { askModel } from './guide-api.js?v=6bff201466';
import { words } from './guide-copy.js?v=6bff201466';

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
  const { state, data, places, labels, redraw, visit, choose, walkTo, duration, distance, origin, changeLang } = options;
  const map = mapActors({ guides, ...options });
  const strings = () => words[state.lang];
  const dialog = $('#guideDialog'), launch = $('#guideBtn'), chat = $('#guideLog'), input = $('#guideInput');
  const notice = $('#guideNotice'), audio = $('#guideAudio'), poster = $('#guidePoster'), portrait = $('#guidePortrait');
  const sessions = new Map(guides.map(g => [g.id, {config:defaultConnection(), entries:[], draft:''}]));
  let guide = guides[0], stage, pending, voice, readAloud = false, gestureTimer, portraitTicket = 0;
  const session = () => sessions.get(guide.id);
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
  for (const {guide:g, point} of map.spots) {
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
      pos:point.clone().setY(point.y + 1.96), onClick:() => open(g),
      html:lang => '<img alt="" src="' + icon.getAttribute('src') + '"><span>' + g.name +
        '<span class="guide-sr"> · ' + g.role[lang] + '</span></span>',
    });
    label.el.dataset.person = g.id;
    label.el.style.setProperty('--person',g.color);
    label.el.setAttribute('aria-haspopup','dialog');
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
    document.querySelectorAll('[data-guide]').forEach(el => el.textContent = s[el.dataset.guide]);
    document.querySelectorAll('[data-guide-title]').forEach(el => title(el,s[el.dataset.guideTitle]));
    $('#guidePeople').setAttribute('aria-label',s.people);
    title(launch, s.launch);
    for (const el of $('#guidePeople').children) {
      const g = guides.find(g => g.id === el.dataset.guideId);
      title(el, g.name + ' · ' + g.role[lang]);
      el.setAttribute('aria-pressed',String(g === guide));
    }
    $('#guideName').textContent = guide.name;
    $('#guideRole').textContent = guide.role[lang];
    $('#guideStop').textContent = guide.stop[lang];
    const {config} = session();
    $('#guideMode').textContent = config.provider === 'map' ? s.local : (config.model || s.custom);
    $('#guidePrivacy').textContent = config.provider === 'map' ? s.localPrivacy : s.remotePrivacy;
    input.placeholder = s.input.replace('{name}',guide.name);
    input.setAttribute('aria-label',input.placeholder);
    if (settings.visible()) settings.fields();
    soundButton();
    if (dialog.open) renderHistory();
  }
  function addEntry({ role, text, targets = [], error }) {
    const row = element('div', 'guide-entry ' + role);
    row.append(element('div','guide-bubble',text));
    for (const p of targets) {
      const link = element('button','guide-route');
      link.type = 'button';
      const name = (p.code ? p.code + ' · ' : '') + placeLabel(p,state.lang);
      const trip = walkTo(p);
      link.append(element('span','',name),element('b','',trip ? duration(trip.time) : strings().walk));
      title(link, strings().walk + ' · ' + name);
      link.onclick = () => { close(); choose(p); };
      row.append(link);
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
      for (const prompt of guide.questions[state.lang]) {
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
    input.value = '';
    resizeInput();
    chat.querySelector('.guide-prompts')?.remove();
    const user = { role:'user', text:question };
    addEntry(user);
    const context = guideContext({guide, question, places, data, state, walkTo, duration, distance, origin:origin()});
    const answer = { role:'assistant', text:context.text, targets:context.targets };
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
    guide = person;
    const ticket = ++portraitTicket;
    stage?.clear();
    portrait.hidden = true;
    poster.src = guideAsset(guide.id,'webp');
    poster.hidden = false;
    dialog.style.setProperty('--person', guide.color);
    dialog.style.setProperty('--scenery','url("' + new URL(guideAsset(guide.id,'jpg'),document.baseURI).href + '")');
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
    dialog.close();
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
    else close();
  };
  dialog.oncancel = e => {
    e.preventDefault();
    if (settings.visible() && e.cancelable) settings.back();
    else close();
  };
  $('#guideBack').onclick = close;
  $('#guideLang').onclick = () => { message(); changeLang(); };
  $('#guideLocate').onclick = () => { close(); visit(guide); };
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
    updateText, close,
    openById(id) {
      const person = guides.find(g => g.id === id);
      if (person) open(person);
    },
    update: now => map.update(now, dialog.open, !state.timeline),
    tap(pointerRay, surface) {
      const person = map.hit(pointerRay,surface);
      if (person) open(person);
      return !!person;
    },
  };
}
