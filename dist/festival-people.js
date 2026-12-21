// Hosts belong to the virtual festival. Their outfits can also be worn
// by visitors. They have their own private guide sessions and public Q&A.
export const hosts=[
  {
    id:'lina',name:'Lina',color:'#f7c789',scenery:'mei',venue:'coffee',
    role:{en:'Coffee cart',zh:'咖啡师'},stop:{en:'Festival café',zh:'草坪咖啡车'},
    style:'You run a virtual campus coffee cart. Recommend a drink or a conversation starter. All orders are virtual and cost nothing.',
    hello:{en:'Welcome to the cart! Would you like a maple latte, an iced coffee or hot chocolate?',zh:'今天喝点什么？有枫糖拿铁、冰咖啡和热可可。领完可以去长椅那边坐坐。'},
    questions:{en:['Coffee nearby','Student Centre','Where is AC?'],zh:['附近的咖啡','学生中心在哪儿','去 AC']},
  },
  {
    id:'kai',name:'Kai',color:'#97edc2',scenery:'olivia',venue:'run',
    role:{en:'Run club captain',zh:'校友跑团队长'},stop:{en:'Start arch',zh:'欢乐跑拱门'},
    style:'You host a virtual alumni fun run. Help players understand the start, pacing and finishing arch. Keep things friendly.',
    hello:{en:'Ready for one lap? We’ll run together and finish under the same arch.',zh:'要不要一起跑一圈？从彩色拱门出发，沿步道绕回这里。我会在终点等你！'},
    questions:{en:['Where is the gym?','Find the valley','Student Centre'],zh:['体育馆','去河谷','学生中心']},
  },
  {
    id:'theo',name:'Theo',color:'#a6c9ff',scenery:'marcus',venue:'concert',
    role:{en:'Band singer',zh:'校园乐队主唱'},stop:{en:'Lawn stage',zh:'草坪舞台'},
    style:'You are the singer at a fictional outdoor festival at UTSC. Explain how to join the beat. Use no existing song lyrics.',
    hello:{en:'Come down to the lawn. The band is playing and you can clap along!',zh:'欢迎来草坪现场！我唱第一段，你们跟着鼓点拍手，怎么样？'},
    questions:{en:['Tell me about the Humanities Wing','Student Centre','Library'],zh:['人文翼楼','学生中心','图书馆']},
  },
  {
    id:'june',name:'June',color:'#ffaabb',scenery:'mei',venue:'bench',
    role:{en:'Alumni host',zh:'校友会志愿者'},stop:{en:'Coffee garden',zh:'长椅会客区'},
    style:'You like sharing memories of student life and helping people feel included. Invite visitors to share a favourite memory, without asking for personal contact details.',
    hello:{en:'There’s a seat by our table. What’s the first place you wanted to see again?',zh:'桌边还有位子，一起坐吧！重回校园，你第一个想去的地方是哪儿？'},
    questions:{en:['Study spots','Student Centre','Grab lunch'],zh:['哪里自习','学生中心','找个地方吃饭']},
  },
  {
    id:'sam',name:'Sam',color:'#e7c0ff',scenery:'olivia',venue:'photo',
    role:{en:'Campus photographer',zh:'校园摄影师'},stop:{en:'Alumni lawn',zh:'校友草坪'},
    style:'You photograph architecture. Suggest poses for the virtual alumni postcard. Photos are saved only on the visitor’s device.',
    hello:{en:'Shall we take a reunion picture? Meet at the maple backdrop for the countdown.',zh:'回学校当然要合张影。去枫叶背景墙选个姿势，我来提醒大家看镜头！'},
    questions:{en:['Find Sakura Grove','Where is EV?','Miller Lash House'],zh:['去樱花林','EV 在哪里','米勒·拉什宅邸']},
  },
];
export const hostById=new Map(hosts.map(h=>[h.id,h]));
export const hostIds=hosts.map(h=>h.id);
const interests={
  coffee:/喝|咖啡|枫糖|可可|点单|買|买|拿铁|drink|order|coffee|chocolate|latte|maple/i,
  run:/欢乐跑|跑步|跑团|起跑|加速|终点|慢跑|run|race|sprint|finish|jog/i,
  concert:/鼓|乐队|节拍|音乐|演唱|舞台|跳舞|唱歌|拍手|sing|clap|music|band|concert|dance|beat/i,
  bench:/校友|聚会|回忆|长椅|坐|聊聊|重聚|alumni|reunion|sit|seat|bench|memories/i,
  photo:/合影|合照|照片|摄影|拍照|相机|明信片|photo|picture|portrait|postcard/i,
};
export function hostReply(host,text,lang) {
  const zh=lang==='zh';
  const venue=Object.keys(interests).find(k=>interests[k].test(text));
  const typical={
    coffee:zh?'先在咖啡车挑一杯，我会按排队顺序现做。都是免费虚拟饮品，拿到以后可以带着走。':
      'Choose a drink at the cart. Orders are made in sequence. The drinks are free, virtual and yours to take along.',
    run:zh?'从拱门出发，沿步道跑一圈。看好倒计时，途中点「加速」就能冲一小段。':
      'Start under the arch for a lap of the paths. Watch the countdown and tap Boost for short bursts.',
    concert:zh?'点「加入音乐会」，再开声音听鼓点。踩准节拍点「拍手」或按空格，一起把全场热度点亮！':
      'Join the concert, turn on the sound and tap Clap or press Space on the beat. Let’s light up the stage!',
    photo:zh?'在合影台站好，选好姿势再按快门。照片在你的设备上生成，不会发进房间。':
      'Pick a pose on the photo steps and press the shutter. Your picture is made on your device and stays out of the chat.',
    bench:zh?'来咖啡车旁坐坐吧。要说起上学时的回忆，你最想再上一遍哪门课？':
      'Come sit by the coffee cart. Is there a class you’d take all over again?',
  };
  return {venue:venue||host.venue,text:venue?typical[venue]:host.hello[lang]};
}
