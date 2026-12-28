// Three real outdoor junctions in the snapshot's pedestrian network (east, north in metres).
export const guides = [
  {
    id:'mei', name:'Mei', xy:[-14.7, -30.7], yaw:-.54, color:'#69e1d0',
    role:{ en:'Student life', zh:'校园生活向导' }, stop:{ en:'Student Centre', zh:'学生中心' },
    style:'Welcome new students. Give a practical first step and a landmark. Focus on food, study and getting around.',
    hello:{ en:'Hi, I’m Mei. Just arrived? I can help you find a study spot, grab coffee or get to your next class.',
      zh:'嗨，我是小梅。想找个地方自习、买杯咖啡，或者赶去下一节课？告诉我楼号或地点就行。' },
    questions:{en:['Where’s the library?', 'Coffee nearby', 'Walk to SL'], zh:['图书馆在哪儿？','附近的咖啡店','去学生中心']},
  },
  {
    id:'marcus', name:'Marcus', xy:[-286.5, 257.5], yaw:1.16, color:'#ffc36e',
    role:{ en:'Science & research', zh:'理科楼向导' }, stop:{ en:'North campus · EV', zh:'北校区 · EV' },
    style:'Explain the science buildings, their research and architecture. Distinguish building codes from room numbers.',
    hello:{ en:'I’m Marcus. Which building is your class in? Say “Take me to EV” to walk there together.',
      zh:'我是 Marcus。你在哪栋楼上课？直接说「带我去 EV」，我就陪你走到楼外。' },
    questions:{en:['How far is EV?', 'What’s in IA?', 'Find the Science Wing'], zh:['走到 EV 要多久？','介绍一下 IA','科学翼楼在哪里？']},
  },
  {
    id:'olivia', name:'Olivia', xy:[72.6, -580.8], yaw:.48, color:'#c2b9ff',
    role:{ en:'Valley walks', zh:'河谷步道向导' }, stop:{ en:'Highland Creek', zh:'高地溪' },
    style:'Guide walks around Highland Creek. Highlight hills, heritage and the return climb. Never promise safe or accessible routes.',
    hello:{ en:'I’m Olivia. The valley sits below the main campus. Pick a landmark and I’ll check the walk from your starting point.',
      zh:'我是 Olivia。河谷比主校区低，回程上坡通常更费时。选个地标，我帮你查从当前起点走过去要多久。' },
    questions:{en:['Miller Lash House', 'Find Sakura Grove', 'Walk to the valley'], zh:['米勒·拉什宅邸','去樱花林','去河谷要多久？']},
  },
];

const aliases = [
  [/\b(coco|bubble tea|milk tea|boba)\b|奶茶|都可/i, 'CoCo Fresh Tea & Juice'],
  [/\b(librar(y|ies)|study|studying)\b|图书馆|自习/i, 'library'],
  [/\b(bus loop|bus stop|transit)\b|公交总站|公交站/i, 'bus'],
  [/\bstudent cent(er|re)\b|学生中心/i, 'SL'],
  [/\bchemistry\b|化学楼|化学系|环境科学/i, 'EV'],
  [/\bscience wing\b|科学翼楼/i, 'SW'],
  [/\b(pan am|gym|sports centre)\b|体育馆|运动中心|健身/i, 'AQ'],
  [/\b(miller|lash house)\b|米勒|拉什宅邸/i, 'ML'],
  [/\bsam ibrahim\b|易卜拉欣/i, 'IA'],
  [/\bhighland creek\b|高地溪/i, 'Highland Creek'],
  [/\bvalley\b|河谷/i, 'The Valley'],
  [/\bsakura\b|樱花/i, 'Sakura Grove'],
  [/星巴克/i, 'Starbucks'],
  [/\btim(s| hortons)?\b/i, 'Tim Hortons'],
];

const norm = s => s.toLowerCase().replace(/[’']/g, '').replace(/\s+/g, ' ').trim();

// Only identifiers resolved against the local catalogue can become map actions.
export function findPlaces(places, text, walkTo, selected) {
  const q = norm(text);
  const keys = aliases.filter(([test]) => test.test(text)).map(([,key]) => key);
  const coffee = /\b(coffee|cafe|café)\b|咖啡/i.test(text);
  const food = /\b(eat|food|lunch|dinner)\b|吃饭|美食|午饭|餐厅/i.test(text);
  const candidates = [];
  for (const p of places.values()) {
    const code = p.code?.toLowerCase();
    let rank;
    if (code && (q === code || code.length >= 2 && new RegExp('\\b' + code + '\\d*\\b','i').test(q) &&
        (code !== 'am' || /\bAM\b/.test(text)))) rank = 0;
    else if ([p.en,p.zh].some(n => n && n.length >= 3 && q.includes(norm(n)))) rank = 1;
    else if ([p.en,p.kind === 'point' && p.category,p.code].some(k => keys.includes(k))) rank = 2;
    else if (coffee && /Starbucks|Tim Hortons/.test(p.en) || food && p.category === 'food') rank = 3;
    else if ((q.length >= 3 || /[\u3400-\u9fff]{2}/.test(q)) && p.search.includes(q)) rank = 4;
    else continue;
    candidates.push({p, rank, seconds:walkTo(p)?.time ?? Infinity});
  }
  if (candidates.length === 0 && selected && places.has(selected.id) &&
      /\b(here|there|this|selected|that building)\b|这里|这儿|这栋|那边|选中/i.test(q)) return [places.get(selected.id)];
  candidates.sort((a,b) => a.rank - b.rank || a.seconds - b.seconds);
  const unique = new Map();
  for (const {p,rank} of candidates) {
    if (rank === 4 && candidates[0].rank < 4) break;
    if (!unique.has(p.en)) unique.set(p.en,p);
  }
  return [...unique.values()].slice(0,3);
}

export function guideContext({guide, question, places, data, state, walkTo, duration, distance, origin}) {
  const { lang, walk, sel } = state, zh = lang === 'zh';
  const targets = findPlaces(places, question, walkTo, sel);
  const label = p => (p.code ? p.code + ' · ' : '') + placeLabel(p,lang);
  const manualOrGPS = !!walk.start.name.key || !!walk.start.sel && !places.has(walk.start.sel.id);
  function describe(p, remote) {
    const b = p.kind === 'campus' && data.info[p.info];
    const trip = walkTo(p);
    const parts = [label(p)];
    if(p.room) {
      parts.push(p.tag[lang]);
      parts.push(p.room==='atrium' ? (zh?'在体育馆南中庭。':'In the south atrium of the sports centre.') :
        (zh?'在体育馆西边的商业广场。':'In the plaza west of the sports centre.'));
    }
    if (!remote || !manualOrGPS) {
      if (trip) parts.push(zh ? '从' + origin + '步行约 ' + duration(trip.time) + '（' + distance(trip.dist) + '）'
        : 'About ' + duration(trip.time) + ' on foot from ' + origin + ' (' + distance(trip.dist) + ')');
      else parts.push(zh ? '当前设置下没有连通的路线' : 'No connected route with these settings');
    }
    if (b) {
      if (b.addr) parts.push(b.addr);
      if (b.desc?.[lang]) parts.push(b.desc[lang]);
      else if (b.year) parts.push(zh ? b.year + ' 年启用' : 'Opened in ' + b.year);
    }
    return parts.join('\n');
  }
  let text;
  if (targets.length) {
    text = targets.map(p => describe(p,false)).join('\n\n');
    if (walk.avoid) text += zh ? '\n已避开标注的楼梯，无法保证全程无障碍。' :
      '\nExcludes mapped stairs only. Accessibility is unverified.';
  } else if (/楼梯|无障碍|\bstairs?\b|accessib/i.test(question)) {
    text = zh ? '在地图上点「步行选项」，勾选「避开楼梯」。它只排除已标注的台阶，坡度和入口仍需现场确认。' :
      'Open Walking options and select Avoid stairs. This excludes mapped stairs only. Check slopes and entrances locally.';
  } else if (/^(你好|嗨|hello|hi|hey)\b/i.test(question) || /^(你好|嗨|你是谁)/.test(question)) text = guide.hello[lang];
  else text = zh ? '我现在用的是校园地图，可以查楼号、地点和步行时间。试试「去 EV 要多久」，或点「模型设置」接入 AI 自由对话。' :
    'I’m using the campus map. Try a place or building code like “Walk to EV”, or connect a model in Model settings for open-ended chat.';
  const refs = [...targets];
  if (sel?.id && places.has(sel.id) && !refs.some(p => p.id === sel.id)) refs.push(places.get(sel.id));
  const system = [
    'You are ' + guide.name + ', a fictional guide at UTSC (University of Toronto Scarborough). You are not university staff.',
    guide.style, 'Your home area: ' + guide.stop.en + '. Reply concisely in ' + (zh ? 'Simplified Chinese.' : 'English.'),
    'Use only the supplied October 2026 map facts for routes and campus claims. Do not invent directions, live hours or closures. Walking times are estimates. Never claim to have changed the map.',
    walk.avoid ? 'Mapped stairs excluded. Accessibility is unverified.' : '',
    sel?.id && places.has(sel.id) ? 'Selected place: ' + label(places.get(sel.id)) : '',
    ...refs.map(p => describe(p,true)),
  ].filter(Boolean).join('\n');
  return { system, text, targets };
}

export function placeLabel(place, lang) {
  if (lang === 'zh' && place.category === 'library' && place.kind === 'point') return 'UTSC 图书馆';
  return place[lang] || place.en;
}
