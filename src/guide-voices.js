// Meeting audio is opt-in. Never hand the transcript to a remote or unspecified
// system voice, even when a matching on-device voice is unavailable.
const profiles = {
  mei:    { index:0, pitch:1.10, rate:1.06 },
  marcus: { index:1, pitch: .86, rate:1.00 },
  olivia: { index:2, pitch: .99, rate:1.03 },
};

function localVoices(voices, lang) {
  const tag = v => v.lang.toLowerCase().replaceAll('_','-');
  const matches = lang === 'zh' ? /^(zh|cmn)(-|$)/ : /^en(-|$)/;
  const preferred = lang === 'zh' ? /-(cn|hans)(-|$)/ : /^en-ca(-|$)/;
  const rank = v => preferred.test(tag(v)) ? 0 : v.default ? 1 : 2;
  return voices.filter(v => v.localService === true && v.lang && matches.test(tag(v)))
    .sort((a,b) => rank(a) - rank(b));
}

export function outingVoices(button, state, error) {
  const synth = globalThis.speechSynthesis;
  const Utterance = globalThis.SpeechSynthesisUtterance;
  let enabled = false, paused = false, finished = false;
  let id, text, lang = state.lang, current, waiting;

  function label() {
    button.title = lang === 'zh'
      ? (enabled ? '关闭互聊朗读' : '用本机语音朗读互聊')
      : (enabled ? 'Mute guide conversation' : 'Read conversation aloud on this device');
    button.setAttribute('aria-label', button.title);
    button.setAttribute('aria-pressed', String(enabled));
    const path = enabled ? 'M16 8q4 4 0 8m3-11q7 7 0 14' : 'M17 10l4 4m0-4-4 4';
    button.innerHTML = '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M4 9h4l5-5v16l-5-5H4Z"/><path d="' + path + '"/></svg>';
  }

  function stop() {
    if (waiting) {
      clearTimeout(waiting.timer);
      synth.removeEventListener('voiceschanged',waiting.ready);
      waiting = null;
    }
    if (!current) return;
    current.onend = current.onerror = null;
    current = null;
    synth.cancel();
  }

  function mute() {
    enabled = false;
    document.removeEventListener('visibilitychange', visibility);
    stop();
    label();
  }
  function unavailable() {
    mute();
    error(lang === 'zh' ? '无法朗读，请在设备的语音设置中检查本地中文语音。'
      : 'Unable to read aloud. Check for an installed English voice in your device settings.');
  }

  function play() {
    if (!enabled || paused || document.hidden || !id || !text || finished || current || waiting) return;
    try {
      const voices = synth.getVoices();
      if (!voices.length && synth.addEventListener) {
        // Chromium may populate the voice list asynchronously after first use.
        const request = waiting = {};
        request.ready = () => {
          if (waiting !== request) return;
          stop();
          play();
        };
        request.timer = setTimeout(() => {
          if (waiting === request) unavailable();
        }, 3000);
        synth.addEventListener('voiceschanged',request.ready);
        return;
      }
      const available = localVoices(voices,lang);
      if (!available.length) return unavailable();
      const profile = profiles[id] || profiles.mei;
      const line = current = new Utterance(text);
      line.voice = available[profile.index % available.length];
      line.lang = line.voice.lang;
      line.pitch = profile.pitch;
      line.rate = profile.rate;
      line.onend = () => {
        if (current !== line) return;
        current = null;
        finished = true;
      };
      line.onerror = () => { if (current === line) unavailable(); };
      synth.speak(line);
    } catch { unavailable(); }
  }
  function visibility() {
    if (document.hidden) stop();
    else play();
  }
  button.onclick = () => {
    if (enabled) return mute();
    lang = state.lang;
    if (!synth || !Utterance) return unavailable();
    enabled = true;
    finished = false;
    label();
    document.addEventListener('visibilitychange', visibility);
    play();
  };
  label();

  function update(speaker, line, isPaused) {
    const changed = speaker?.id !== id || line !== text || state.lang !== lang;
    if (!changed && paused === isPaused) return;
    stop();
    if (changed) finished = false;
    id = speaker?.id;
    text = line;
    paused = isPaused;
    if (lang !== state.lang) { lang = state.lang; label(); }
    play();
  }
  function close() {
    mute();
    id = text = undefined;
    paused = finished = false;
  }
  return { update, close };
}
