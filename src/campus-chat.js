// Bilingual, local-only exchanges. A room shares a short encounter key,
// never a visitor's model connection, conversation history or API token.
const prompts={
  mei:[
    ['刚才在学生中心闻到咖啡香了。要一起去坐坐吗？','I could smell coffee by the Student Centre. Want to stop for a cup?'],
    ['今天想找个安静地方看书。你有喜欢的角落吗？','I need a quiet spot to read. Do you have a favourite corner?'],
    ['如果带老同学回校园，你会先去哪里？','If your classmates came back, where would you take them first?'],
  ],
  marcus:[
    ['你注意过 EV 外墙那些竖线吗？','Have you noticed the vertical lines on EV?'],
    ['要不要走去北校区，看看 IC 和 IA？','Fancy a walk north to compare IC and IA?'],
    ['我想给新生介绍科学翼楼。你会从哪儿讲起？','I’m showing the Science Wing to new students. Where would you start?'],
  ],
  olivia:[
    ['想去河谷看看吗？回程可得留点时间。','Shall we head down to the valley? We’ll need time for the climb back.'],
    ['我在找一个能听见溪水的地方。','I’m looking for a spot where we can hear the creek.'],
    ['你见过春天的樱花林吗？','Have you seen Sakura Grove in the spring?'],
  ],
  nora:[
    ['沿溪散步时，我最爱听树叶沙沙响。你呢？','My favourite sound by the creek is rustling leaves. What’s yours?'],
    ['走去河谷前，要不要先去学生中心接点水？','Shall we fill our bottles at the Student Centre before heading downhill?'],
    ['我想画一张学校的步道图。你觉得哪里最该标出来？','I’m drawing a trail map. What should I mark first?'],
  ],
  eli:[
    ['我想做一期校园声音地图。你觉得第一站去哪儿录？','I’m making a campus sound map. Where should I record first?'],
    ['今天电台的话题是第一次上课。你还记得那栋楼吗？','Today’s radio theme is first lectures. Do you remember the building?'],
    ['听见远处的脚步声了吗？像不像一段鼓点？','Hear those footsteps? Sounds like the start of a drum track.'],
  ],
  iris:[
    ['我想把这片校园画成一张明信片。选什么角度好？','I’m drawing a campus postcard. What should I put in the foreground?'],
    ['你看那道光影，等我画两笔好吗？','Look at those shadows. Can we stop for a quick sketch?'],
    ['想不想去 AC 看看？我喜欢它外墙的颜色。','Want to stop by AC? I love the colour of its exterior.'],
  ],
};

const replies={
  mei:[
    ['好啊，我想坐在窗边。','Yes, let’s find a seat by the window.'],
    ['我喜欢 AC 的图书馆。读累了还可以看看楼里的艺术展。','The library in AC. When I need a break there’s art in the same building.'],
    ['学生中心吧。以前一下课，大家就去那儿找座位。','The Student Centre. After class we’d race there for a table.'],
  ],
  marcus:[
    ['看到了！站在不同角度，线条的疏密看起来都不一样。','Yes! The spacing looks different as you walk past.'],
    ['好呀。先看 IC，再找一找两栋楼有哪些不同。','Sure. Let’s start at IC and see how the two differ.'],
    ['从 Meeting Place 开始吧。那片天窗特别好认。','The Meeting Place. You can’t miss that skylight.'],
  ],
  olivia:[
    ['好，路上还能找找米勒·拉什宅邸。','Let’s do it. We can look for Miller Lash House on the way.'],
    ['那就往高地溪走吧。离开车道以后，周围就安静多了。','Let’s head towards Highland Creek. It gets quieter away from the road.'],
    ['见过。花瓣落在步道上，远看像下了场雪。','I have. The petals on the path looked like snow.'],
  ],
  nora:[
    ['我喜欢鞋踩过碎石的声音，还有桥下的流水声。','Gravel under my shoes, and water under the bridge.'],
    ['好主意！趁休息的时候还能看看回来的上坡路。','Good idea. We can look at the uphill route back while we stop.'],
    ['标出河谷和返程的上坡吧。第一次来的人容易低估那段路。','The valley and the climb back. It’s easy to underestimate on a first visit.'],
  ],
  eli:[
    ['从学生中心开始吧。开门声、脚步声和笑声都在一起。','Start at the Student Centre. Doors opening, footsteps and laughter.'],
    ['记得！我到得太早，在教学楼外面绕了两圈。','I do! I was so early I walked twice around the building.'],
    ['还真像。等有人骑车经过，车铃就能接上了。','It does. All we need now is a passing bike bell.'],
  ],
  iris:[
    ['把步道画进来吧，让它一直延伸到楼门口。','Try the footpath. Let it lead your eye right up to the doors.'],
    ['好，我站到旁边去，免得挡住你的光。','Sure. I’ll step aside so I don’t block the light.'],
    ['走吧。我们可以站到远一点的地方，看整面墙。','Let’s go. We can stand back a little to see the whole wall.'],
  ],
};
const closers=[
  ['说定了！下次我们再换一条路。','It’s a plan! Next time let’s try a different path.'],
  ['好，我把这个记下来。回头见！','I’ll make a note of that. See you around!'],
  ['谢谢你的主意，咱们下次接着聊。','Thanks for the idea. Let’s pick this up next time.'],
];
const variant=s=>Array.from(String(s)).reduce((v,c)=>(31*v+c.codePointAt(0))>>>0,7);
const pick=(pair,lang)=>pair[lang==='zh'?0:1];

export function exchangeAt(a,b,event,seconds,lang) {
  if (!event || !(seconds>=event.since && seconds<event.until) || !prompts[a] || !prompts[b]) return null;
  const hash=variant(event.key);
  const [first,second]=[a,b].sort();
  const speaker=hash%2?first:second, other=speaker===first?second:first;
  const duration=event.until-event.since;
  const i=Math.floor((seconds-event.since)*3/duration);
  if(i<0 || i>2 || !prompts[speaker]) return null;
  const topic=(hash>>>3)%3;
  const line=[prompts[speaker][topic],replies[speaker][topic],closers[(hash>>>6)%3]][i];
  return {speaker:i===1?other:speaker,text:pick(line,lang),turn:i,
    until:event.since+duration*(i+1)/3,key:event.key+'-'+i};
}

const opening={
  mei:[['刚下课吗？我正想去学生中心坐坐。','Just out of class? I’m thinking of a break at the Student Centre.'],['今天想找个地方自习，还是去买杯咖啡？','Looking for a study spot or a coffee today?']],
  marcus:[['想聊聊以前上实验课的地方吗？我可以带你去 EV。','Remember your labs? We could walk over to EV.'],['我们去北校区看看吧。还记得 IC 吗？','Fancy a walk up north? Do you remember IC?']],
  olivia:[['散步呢？我最喜欢往高地溪走。你喜欢哪段路？','Out for a stroll? I love the route to Highland Creek. What’s your favourite?'],['要听听校园老建筑的故事吗？','Would you like to hear about the older buildings?']],
  nora:[['也来走步道吗？要不要一起去河谷？','Here for the trails too? Want to see the valley?'],['去过米勒·拉什宅邸吗？我可以带路。','Have you been to Miller Lash House? I can show you the way.']],
  eli:[['好巧！校园里哪种声音最能勾起你的回忆？','Good to see you! What sound brings you right back to campus?'],['我在收集校园故事。你以前在哪儿和同学碰头？','I’m collecting campus stories. Where did you meet up with friends?']],
  iris:[['我在画校园速写。你最想把哪栋楼画下来？','I’m sketching the campus. Which building would you draw?'],['要去 AC 看看吗？那里的铜色外墙很适合入画。','Shall we see AC? Its copper exterior is lovely to sketch.']],
};
export function passingHello(id,name,time,lang) {
  return (lang==='zh'?name+'，你好！':'Hi '+name+'! ')+pick(opening[id][Math.floor(time/30000)%2],lang);
}
