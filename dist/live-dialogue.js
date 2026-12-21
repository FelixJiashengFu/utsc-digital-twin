// Room dialogue must also work without a model. Only catalogue records can
// supply a group destination. Never put visitor text in the system prompt.
import { liveCast as guides } from './campus-people.js?v=775537e84d';
import { liveBuildings } from './live-paths.js?v=775537e84d';

const guideFor = id => guides.find(g=>g.id===String(id).toLowerCase()) || guides[0];
const byId = new Map(liveBuildings.map(b=>[b.id,b]));
const byCode = code => liveBuildings.find(b=>b.code===code);
const fold = s => s.normalize('NFKC').toLowerCase().replace(/[’']/g,'')
  .replace(/&/g,' and ').replace(/\bcenter\b/g,'centre').replace(/[\s.·,，()（）—–-]+/g,' ').trim();
const names = liveBuildings.flatMap(b=>[b.en,b.zh,b.zh?.split('（')[0]]
  .filter(Boolean).map(name=>[fold(name),b])).sort((a,b)=>b[0].length-a[0].length);
const title = (b,zh) => (b.code ? b.code+' · ' : '') + (zh && b.zh || b.en);

export function greetVisitor(guideId,name,lang,touring=false) {
  const g=guideFor(guideId), zh=lang==='zh';
  const visitor=Array.from(String(name||'').replace(/[<>\p{Cc}\p{Bidi_Control}]/gu,'').trim()).slice(0,20).join('');
  const hello = zh ? (visitor ? visitor+'，' : '') : (visitor ? 'Hi '+visitor+'! ' : 'Hi! ');
  if (touring) {
    return hello+(zh ? '我是'+(g.id==='mei'?'小梅':g.name)+'，欢迎加入！路上看到哪栋楼想了解，随时问我。' :
      'I’m '+g.name+'. Glad you could join the walk! Ask me about a building as we go.');
  }
  if (g.id==='marcus') return hello+(zh ? '我是 Marcus。欢迎来 UTSC！想去北校区看新教室，还是回科学翼楼看看？' :
    'I’m Marcus. Welcome to UTSC! Shall we visit the north campus classrooms or revisit the Science Wing?');
  if (g.id==='olivia') return hello+(zh ? '我是 Olivia。想换个角度看校园吗？陪我去高地溪，看看河谷里的老宅吧。' :
    'I’m Olivia. Want a different view of campus? Let’s visit the old house by Highland Creek.');
  if (g.scenery) return hello+g.hello[lang];
  return hello+(zh ? '欢迎来 UTSC！我是小梅。你是第一次来，还是跟老同学一起回校看看？' :
    'Welcome to UTSC! I’m Mei. First visit, or are you back to meet old friends?');
}

// Multi-letter codes can precede a room number. Avoid treating the words
// “I”, “a” and “am”, or the “Am” in Pan Am, as unrelated building codes.
function resolve(q) {
  // In “from IC to EV” the second building is the one to visit.
  const end=q.split(/\bto\s+|到|去|前往/i).at(-1).trim();
  if (end && end!==q) {
    const result=resolveOne(end);
    if (result.b) return result;
  }
  return resolveOne(q);
}
function resolveOne(q) {
  const direct=byId.get(q);
  if (direct) return {b:direct};
  const text=fold(q);
  if (/\bev (charg|parking)|电动车充电|充电桩/i.test(text)) return {b:byCode('PC')};
  if (/\bic2\b|\binstructional centre 2\b|第二教学中心/.test(text)) return {b:byCode('IA')};
  if (/\bcentennial college|morningside campus|百年理工/.test(text)) return {b:liveBuildings.find(b=>b.en.startsWith('Centennial College'))};
  const named = names.find(([name])=>text.includes(name));
  if (named) return {b:named[1]};
  for (const m of q.matchAll(/\b([a-z]{1,3})(?:[ -]?(\d{1,4}[a-z]?))?\b/gi)) {
    const code=m[1].toUpperCase(), b=byCode(code);
    if (!b) continue;
    const before=q.slice(0,m.index), after=q.slice(m.index+m[0].length);
    const exact = !before.trim() && !after.replace(/[?？!！.。\s]/g,'');
    if (code.length===1 && !exact && !(m[1]===code &&
        (/^\s*(楼|宿舍|hall\b)/i.test(after) || /(?:\bhall|\bbuilding|\bresidence|找|在)\s*$/i.test(before)))) continue;
    if (code==='AM' && !exact && (m[1]!=='AM' || /(?:\bI|\bpan|\d)\s*$/i.test(before))) continue;
    return {b,room:!!m[2]};
  }
  const alias=aliases.find(([test])=>test.test(text));
  return alias ? {b:byCode(alias[1]),topic:alias[2]} : {};
}

const aliases = [
  [/旧图书馆|老图书馆|\b(old|former|original) library\b/,'BV','oldLibrary'],
  [/\bbladen\b|布莱登/,'BV'],
  [/\b(library|libraries|study space|study spot|study|studying|doris mccarthy|art gallery|arc)\b|图书馆|圖書館|自习|读书|美术馆|复习/,'AC','library'],
  [/\b(chemistry|chem|environmental science|physical sciences)\b|环境科学|化学|化學/,'EV'],
  [/\b(science research|research building|research labs?)\b|科研楼|科学研究/,'SY'],
  [/\b(science wing|science building|andrews building|brutalis[tm])\b|科学翼|科学楼|安德鲁斯楼|粗野主义/,'SW'],
  [/\b(humanities|meeting place)\b|人文翼|人文楼|中央中庭/,'HW'],
  [/\b(sam ibrahim|ibrahim|computer science|maths?|mathematics|cms|cs)\b|易卜拉欣|计算机|数学系|智能教室/,'IA'],
  [/\b(instructional|north campus|lecture hall)\b|教学楼|教學中心|北校区/,'IC'],
  [/\b(samih|garron|health sciences|medical school|medicine)\b|医学院|医学楼|健康科学|加伦/,'AM'],
  [/\b(pan am|tpasc|pool|gym|swim|swimming|sports? centre|fitness)\b|体育馆|健身|游泳|运动中心|泛美/,'AQ'],
  [/\b(registrar|registrars office|admissions|highland hall|old gym)\b|注册处|招生|高地楼/,'HL'],
  [/\b(joan foley|foley)\b|福利楼/,'JF'],
  [/\b(harmony|passive house|dining hall)\b|和谐苑|被动房/,'N'],
  [/\b(residence|residences|housing|dorms?|residence office)\b|住宿|宿舍/,'SRC'],
  [/\b(indigenous|learning garden)\b|原住民/,'IH'],
  [/\b(bookstore|book shop|parking|campus safety)\b|书店|停车|校园安全/,'PC'],
  [/\b(management wing|mw|social sciences|kina wiiya)\b|管理翼|社会科学/,'KW'],
  [/\b(arts and admin|principal|administration)\b|行政楼|校长室/,'AA'],
  [/\b(child care|childcare|daycare)\b|托儿/,'CC'],
  [/\b(bus|bus loop|bus stop|transit)\b|公交总站|公交站/,'HL','bus'],
  [/\b(sakura|cherry blossoms)\b|樱花|櫻花/,'HW','sakura'],
  [/\b(student union|scsu)\b|学生会/,'SL'],
  [/\b(coach house|carriage house)\b|马车房/,'CH'],
  [/\b(harbutt|tennis)\b|网球/,'HH'],
  [/\b(miller|lash house|valley|highland creek|ravine|trails?|nature|scenic)\b|米勒|拉什|老宅|高地溪|溪谷|河谷|峡谷|散步|风景/,'ML','valley'],
  [/\b(coffee|starbucks|caf[eé])\b|星巴克|咖啡/,'SW','coffee'],
  [/\b(tims|tim hortons)\b/,'BV','tims'],
  [/\b(food|eat|eating|hungry|lunch|dinner|breakfast|snacks?|food court|subway|pita lite)\b|吃点|吃饭|吃的|吃啥|吃什么|吃东西|吃午|吃晚|美食|午餐|晚餐|午饭|晚饭|食堂|餐厅|餐馆|饿|學生中心/,'SL','food'],
];

const reunion = /\b(alumn\w*|reunion|graduated|class of \d{4}|old friends|classmates|meet up|meet friends|back on campus|welcome back)\b|校友|毕业|老同学|聚会|重聚|重逢|碰头|集合|聚一聚|回母校|回校/;
const followUp = /\b(it|there|that one|that building|this building|take us|take me|tell me more|go ahead|how far|how long|how many (floors|storeys)|what year|when|architect|address|directions|opening hours|lets go|yes please)\b|那里|那儿|这儿|这个楼|这栋|这座|那边|过去|带路|它|几层|多少层|哪年|何时|什么时候|谁设计|建筑师|地址|怎么走|多远|多久|再讲|继续讲|还有呢|详细|开放时间|出发|走吧|好啊/;
const go = /\b(take|guide|lead|walk|bring|go|visit|directions|head to)\b|带我|带大家|领我|领大家|想去|前往|怎么走|过去|出发|带路|^去/;
const firstVisit = /\b(first (visit|time|year)|freshman|new (here|student)|orientation|recommend|start|show me around|tour)\b|新生|第一次|初次|初来|刚来|推荐|去哪|逛逛|游览|参观校园/;
const hello = /^(?:hi|hey|hello|good (?:morning|afternoon|evening)|who are you|introduce yourself)\b|你好|您好|嗨|哈喽|你是谁|自我介绍|大家好|在吗/;

function firstStop(g,zh) {
  if (g.id==='iris') return [byCode('AC'),zh?'我想先画 AC 的铜色外墙。你想从哪个角度看？':
    'I’d sketch the copper exterior of AC first. Which angle would you pick?'];
  if (g.id==='eli') return [byCode('SL'),zh?'想感受校园的热闹，我会先去学生中心（SL）。要一起去听听吗？':
    'For the sound of campus, start at the Student Centre (SL). Shall we go together?'];
  if (g.id==='marcus') return [byCode('EV'),zh ?
    '北校区我会先带大家看 EV，环境科学与化学楼。它在 2015 年建成，是那一带的第三栋楼。想顺路看看 IC 吗？' :
    'I’d start at EV, the Environmental Science & Chemistry Building. It was the third building on north campus. Want to see IC next?'];
  if (g.id==='olivia' || g.id==='nora') return [byCode('ML'),zh ?
    '想看看校园更早的样子？去高地溪旁的米勒·拉什宅邸（ML）吧。回程要爬坡，记得多留点时间。' :
    'Try Miller Lash House (ML) by Highland Creek for a glimpse of the old estate. Leave extra time for the climb back.'];
  return [byCode('SL'),zh ?
    '第一次来，先认学生中心（SL）吧。那里有学生会和美食广场，很适合约同学碰头。想一起过去吗？' :
    'I’d start at the Student Centre (SL). With the student union and food court there, it’s an easy place to meet friends. Want to go together?'];
}

function localFact(b,q,zh,room,topic) {
  const label=title(b,zh);
  if (/\b(open now|closed|hours|closing|what time|open today)\b|几点|开放时间|营业|开门|关门|开着/.test(q)) {
    return zh ? label+' 的实时开放情况我查不到。出发前请确认今天的开放时间。' :
      'I can locate '+label+', but I don’t have live hours. Check today’s schedule before heading over.';
  }
  if (/\b(accessible|accessibility|wheelchair|stairs|step free)\b|无障碍|轮椅|楼梯/.test(q)) {
    return zh ? '我能标出'+label+'。地图只记录部分台阶，不能保证全程无障碍，入口和坡度请现场确认。' :
      'I can point out '+label+'. Mapped stairs alone don’t establish accessibility. Please verify the entrance and slopes locally.';
  }
  if (room || /\b(room|classroom)\s*\d|教室号|几楼上课/.test(q)) {
    return zh ? '楼号对应的是 '+label+'。我能带大家到楼外，具体教室请看楼内指示牌。' :
      'The building code points to '+label+'. I can lead you outside it. Check the indoor signs for your room.';
  }
  if (/\b(how many (floors|storeys|stories)|floor count)\b|几层|多少层/.test(q)) {
    return zh ? label+(b.levels?' 在地图上标了 '+b.levels+' 层。':' 没有标注层数。') :
      label+(b.levels?' has '+b.levels+(b.levels===1?' storey':' storeys')+' on the map.':' has no floor count on this map.');
  }
  if (/\b(design(ed)?|architect)\b|谁设计|建筑师/.test(q)) {
    return zh ? label+(b.arch?' 的建筑师资料为 '+b.arch+'。':' 的建筑师资料暂缺。') :
      label+(b.arch?' lists '+b.arch+' in the architect credits.':' has no architect listed on the map.');
  }
  if (/\b(year|when|built|opened|old is)\b|哪年|何时|什么时候|多久历史|建于|建成/.test(q)) {
    return zh ? label+(b.year?' 的地图记录年份是 '+b.year+' 年。':' 的建成年份暂缺。') :
      label+(b.year?' dates to '+b.year+' in our campus snapshot.':' has no year listed on this map.');
  }
  if (/\b(how far|how long|how much time|minutes|distance)\b|多远|多久|几分钟|多少分钟|距离/.test(q)) {
    return zh ? '到'+label+'的用时取决于起点和坡度。想看具体分钟数，可以在地图设好起点后选这栋楼。' :
      'The walk to '+label+' depends on your start and the slope. Set a start on the map and pick the building for a time estimate.';
  }
  if (topic==='bus') return zh ? '公交总站附近可以约在高地楼（HL）碰面。带队会停在楼外，具体站台请看现场标识。' :
    'Highland Hall (HL) is a meeting point near the UTSC bus loop. We can walk to the building. Check signs for your stop.';
  if (topic==='sakura') return zh ? '樱花林在图书馆南边。我们可以一起去附近的人文翼楼（HW），再从那里找樱花林。' :
    'Sakura Grove is south of the library. We can meet at the nearby Humanities Wing (HW) and look for the grove from there.';
  if (topic==='oldLibrary') return zh ? '记得布莱登翼楼（BV）吗？以前图书馆就在这里，现在搬到了学术资源中心（AC）。' :
    'Remember Bladen Wing (BV)? It once housed the library. Today the library is in the Academic Resource Centre (AC).';
  if (topic==='library') return zh ? 'UTSC 图书馆在学术资源中心（AC）。认准铜色外墙，楼上还有 Doris McCarthy 美术馆。想带大家去看看吗？' :
    'The UTSC Library is in the Academic Resource Centre (AC). Look for the copper cladding. The Doris McCarthy Gallery is upstairs.';
  if (topic==='food') return zh ? '一起去学生中心（SL）吧！美食广场就在里面，地图还标了 Subway 和 Pita Lite。今天的营业时间需要现场确认。' :
    'Let’s try the Student Centre (SL). There’s a food court and the map shows Subway and Pita Lite nearby. Check today’s hours when you arrive.';
  if (topic==='coffee' || topic==='tims') {
    const cafe=topic==='coffee'?'Starbucks':'Tim Hortons';
    return zh ? '地图在'+label+'附近标了 '+cafe+'。要不要先到楼外集合？' :
      'The map shows a '+cafe+' near '+label+'. Shall we meet outside the building?';
  }
  if (topic==='valley') return zh ? '河谷里我最喜欢的是米勒·拉什宅邸（ML），就在高地溪旁。回程上坡，别把时间排得太紧。' :
    'My pick in the valley is Miller Lash House (ML), by Highland Creek. Give yourself time for the uphill walk back.';
  if (/\b(address|where|location)\b|位置|地址|在哪/.test(q) && b.addr) return zh ?
    label+' 的地址是 '+b.addr+'。想带大家到楼外看看吗？' :
    'You’ll find '+label+' at '+b.addr+'. Shall we go there together?';
  if (go.test(q) || /lets go|yes please|走吧|好啊/.test(q)) return zh ? '目的地是 '+label+'。点「带大家去」就能出发，我们在楼外碰头。' :
    'Let’s head to '+label+'. Select “Lead us to” to set off together. We’ll meet outside.';
  const note=b.note?.[zh?'zh':'en'] || '';
  if (!note) return zh ? '地图上有 '+label+'，暂时没有更多介绍。想去看看吗？' :
    'The map marks '+label+' without further details. Shall we visit?';
  const name=zh ? b.zh : b.en;
  if (name && note.includes(name)) {
    const code=b.code ? (zh ? '（'+b.code+'）' : ' ('+b.code+')') : '';
    return note.replace(name,name+code);
  }
  return label+(zh?'。':' — ')+note;
}

export function guideAnswer(guideId,question,lang,previousDestination=null) {
  const g=guideFor(guideId), zh=lang==='zh';
  const query=String(question||'').normalize('NFKC').slice(0,1200)
    .replace(/^\s*@(?:mei|marcus|olivia|nora|eli|iris|小梅|马库斯|奥利维亚|诺拉|伊莱|艾瑞丝)(?![a-z])[,，:：!！\s]*/i,'').trim();
  const q=fold(query);
  const previous=byId.get(previousDestination);
  const {b:match,room,topic}=resolve(query);
  let b=match, text;
  if (!b && previous && followUp.test(q)) b=previous;
  if (b) text=localFact(b,q,zh,room,topic);
  else if (g.id==='eli' && /声音|电台|音乐|脚步|车铃|\b(sounds?|music|radio|footsteps)\b/.test(q)) {
    text=zh?'那就从学生中心门口录起吧。门一开，人声和脚步声就叠在一起了。你的校园记忆里还有什么声音？':
      'Try the doors of the Student Centre. You can hear footsteps and voices at once. What sound would you add?';
    b=byCode('SL');
  } else if (g.id==='iris' && /画|艺术|色彩|设计|\b(sketch|draw|art|painting)\b/.test(q)) [b,text]=firstStop(g,zh);
  else if (g.id==='nora' && /徒步|步道|自然|树林|风景|\b(hike|hiking|woodland|trees)\b/.test(q)) [b,text]=firstStop(g,zh);
  else if (reunion.test(q)) {
    b=byCode('SL');
    text=zh ? '欢迎回来！和老同学在学生中心（SL）碰头怎么样？还记得你们当年最常去的那栋楼吗？' :
      'Welcome back! How about meeting your classmates at the Student Centre (SL)? Which building do you remember best?';
  } else if (firstVisit.test(q)) [b,text]=firstStop(g,zh);
  else if (/\butsc\b|士嘉堡/.test(q) && /what|where|介绍|什么/.test(q)) text=zh ?
    'UTSC 是多伦多大学士嘉堡校区。这里既有高地溪河谷，也有北校区的新教学楼。你想先看哪边？' :
    'UTSC is the University of Toronto Scarborough. Would you like to explore the Highland Creek valley or the north campus classrooms?';
  else if (!q || hello.test(q)) text=greetVisitor(g.id,'',lang);
  else if (/\b(thanks|thank you|cheers)\b|谢谢|多谢/.test(q)) text=zh ? '不客气！接下来还想去哪儿？' : 'You’re welcome! Where would you like to go next?';
  else if (go.test(q) || followUp.test(q)) text=zh ? '你们想去哪栋楼？告诉我楼名或楼号，比如 EV、IC 或 AC。' :
    'Which building should we head for? Send a name or a code like EV, IC or AC.';
  else text=zh ? '这件事我没有可靠资料。我可以帮你找校园地标，试试问「图书馆在哪儿？」' :
    'I don’t have a reliable answer for that. I can help with campus landmarks. Try “Where’s the library?”';

  const system=[
    'You are '+g.name+', a fictional guide in a public UTSC (University of Toronto Scarborough) room. '+g.style,
    'Reply in the visitor’s language (default '+(zh?'Simplified Chinese':'English')+'), in one or two short sentences.',
    'Use only these October 2026 campus facts. Do not invent hours, access, rooms, directions or travel times. Never claim to have moved anyone or started a walk.',
    b ? [b.code,b.en,b.zh,b.addr,b.year && 'Map year '+b.year,b.levels && 'Storeys '+b.levels,b.arch,
      b.note?.[zh?'zh':'en']].filter(Boolean).join(' · ') : 'No building identified. Ask for a campus name or code when needed.',
    b && topic ? text : '',
  ].filter(Boolean).join('\n');
  return { text, destination:b?.id || null, system };
}
