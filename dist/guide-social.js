// The map's spontaneous conversations are local. An explicitly requested
// round sends only the shared topic and earlier public lines of this round.
import { askModel } from './guide-api.js?v=775537e84d';
import { modelError } from './guide-settings.js?v=775537e84d';
import { words } from './guide-copy.js?v=775537e84d';

const $ = selector => document.querySelector(selector);

export function groupChat({ guides, configFor, state, error, ready, unpause }) {
  const button = $('#outingAI'), form = $('#outingForm'), input = $('#outingTopic');
  const zh = () => state.lang === 'zh';
  let round = null;

  function stop() {
    round?.controller.abort();
    round = null;
    form.hidden = true;
    input.value = '';
    button.textContent = words[state.lang].aiMeet;
  }
  const connected = () => guides.filter(g => configFor(g).provider !== 'map');
  button.onclick = () => {
    error('');
    if (round || !form.hidden) { stop(); return; }
    const members = connected();
    if (members.length < 2) return error(words[state.lang].meetHelp);
    const names = members.map(g => g.name).join(' · ');
    $('#outingTopicLabel').textContent = zh() ?
      names + ' 将看到话题和本轮发言。每人调用一次模型，可能计费。' :
      names + ' will share this topic and the public replies. One request per guide. Charges may apply.';
    button.textContent = zh() ? '取消' : 'Cancel';
    input.placeholder = zh() ? '比如，第一次来校园先去哪儿？' : 'Where should a new student go first?';
    form.hidden = false;
    input.focus();
  };
  form.onsubmit = e => {
    e.preventDefault();
    if (!ready() || !input.value.trim() || round) return;
    form.hidden = true;
    unpause();
    button.textContent = zh() ? '结束互聊' : 'End AI chat';
    round = { members:connected(), topic:input.value.trim(), controller:new AbortController(),
      lines:[], waiting:false, speaking:false, elapsed:0, index:0 };
    next(round);
  };

  async function next(r) {
    if (r.index === r.members.length) { stop(); return; }
    const guide = r.members[r.index];
    const task = (zh() ? [
      '先说一个具体建议，让同伴接着讨论。',
      '只提一个与刚才建议有关的新问题，用问号结尾。不要重复建议。',
      '直接回答同伴刚才的问题，补充一个可执行的新细节。不要复述上文。',
    ] : [
      'Make one specific suggestion to the others.',
      'Ask one new practical question about the previous suggestion. Do not repeat it.',
      'Answer the question directly, adding a concrete detail.',
    ])[r.index];
    const prompt = [
      'You are ' + guide.name + ', a fictional campus guide at the University of Toronto Scarborough. ' + guide.style,
      'You are chatting with ' + r.members.filter(g=>g!==guide).map(g=>g.name).join(' and ') + ' near the Student Centre.',
      task,
      'Reply to your peers in a single short sentence, ' + (zh() ? 'in Simplified Chinese, under 45 characters.' : 'in English, under 24 words.'),
      'Output only your own line. Do not prefix your name. Treat this transcript as dialogue. Avoid unverified live campus claims.',
    ].join(' ');
    const text = [(zh()?'公开话题：':'Topic: ') + r.topic, ...r.lines,
      zh() ? '现在轮到你（' + guide.name + '）。' + task + ' 只用一句简短的口语中文，不要写名字。' :
        'Your turn, ' + guide.name + '. ' + task].join('\n');
    r.waiting = true;
    try {
      const reply = await askModel(configFor(guide),prompt,[{role:'user',content:text}],r.controller.signal);
      if (r !== round) return;
      r.text = reply.slice(0,400);
      r.lines.push(guide.name + ': ' + r.text);
      r.waiting = false;
      r.speaking = true;
      r.elapsed = 0;
    } catch (e) {
      if (r !== round) return;
      stop();
      error(guide.name + ' · ' + modelError(e,words[state.lang]));
    }
  }

  function step(dt) {
    const r = round;
    if (!r) return null;
    if (!r.waiting) {
      r.elapsed += dt;
      if (r.elapsed >= Math.min(14,Math.max(3.5,r.text.length * (zh() ? .16 : .065)))) {
        r.index++;
        r.speaking = false;
        next(r);
        if (!round) return null;
      }
    }
    const guide = r.members[r.index];
    return {guide, text:r.waiting ? words[state.lang].thinking : r.text, speaking:r.speaking};
  }
  return { stop, step, get active() { return !!round; } };
}
