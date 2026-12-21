import {hostById,hostReply} from './festival-people.js?v=775537e84d';
import {stampTour,stampStops} from './trail-book.js?v=775537e84d';

// Local answers describe activities in this digital campus only. An action
// opens a preview. No invitation, booking or room change happens in chat.
const invite=[
  ['photo',/合影|合照|一起拍|拍照|拍张|全家福|毕业照|明信片|\b(group photo|photos?|selfie|pictures?|postcards?)\b/i],
  ['concert',/音乐会|看演出|听歌|听音乐|乐队|跳舞|打拍子|拍手|草坪舞台|\b(concert|live music|dance|dancing|clap|the band|lawn stage)\b/i],
  ['run',/欢乐跑|一起跑|跑一圈|跑团|接力跑|冲刺|起跑|\b(fun run|run together|run a lap|race|boost|go for a run)\b/i],
  ['bench',/长椅|坐下来|坐一会|坐坐|一起坐|歇一会|想坐|坐下聊|\b(benches|bench|take a seat|sit (?:with|by|down|together)|have a seat)\b/i],
  ['coffee',/咖啡车|一起喝|喝一杯|来一杯|点一杯|买杯|买咖啡|来杯|枫糖拿铁|冰咖啡|热可可|一起.{0,8}咖啡|\b(coffee cart|coffee together|iced coffee|latte|hot chocolate|grab (?:a |some )?coffee|coffee with (?:me|you))\b/i],
];
const memories={
  mei:['我喜欢下课后坐在学生中心外，等不同教学楼的朋友一个个走过来。你们以前约在哪儿见？',
    'My favourite part is watching friends arrive from different buildings after class. Where did your group meet?'],
  marcus:['实验课结束后，大家还在争论最后那一个数据点。你有没有一门课，让你下课了还不想走？',
    'I’d stay after lab and argue about that last data point. Which class kept you talking after it ended?'],
  olivia:['我最想留住河谷刚下过雨的气味。你想把哪一处校园风景带回家？',
    'I’d bottle the smell of the valley right after rain. What piece of campus would you take home?'],
  nora:['我最想念秋天踩过一地枫叶的声音。下次走步道，你更喜欢清晨还是黄昏？',
    'I miss the crunch of maple leaves on an autumn walk. Are you a morning walker or a sunset walker?'],
  eli:['我会把开学那天的脚步声剪成一段电台片头。你最想加进去的是哪种声音？',
    'I’d start a radio show with first-day footsteps. Which sound would you mix in next?'],
  iris:['我还留着一张画到一半的教学楼速写。你会先画窗边的人，还是墙上的树影？',
    'I still have an unfinished sketch of a lecture hall. Would you draw the people at the windows or the shadows on the walls first?'],
  june:['毕业那天，我们拍了好几次才让每个人都睁着眼睛。你有没有一张每次看了都会笑的照片？',
    'It took us several tries to get everyone’s eyes open at graduation. What photo still makes you laugh?'],
  sam:['最喜欢的往往是按完快门后，大家终于放松下来的那一刻。下次试试一起挥手？',
    'My favourite moment is just after the shutter, when everyone relaxes. Shall we wave for the next one?'],
};
export function activityReply(id,text,lang,entry) {
  const zh=lang==='zh',host=hostById.get(id);
  const q=text.normalize('NFKC').trim();
  const stamp=stampStops.find(s=>q.includes(s.zh)||q.toLowerCase().includes(s.en.toLowerCase()));
  if(stamp || /集章|盖章|打卡点|行星花园|单车工坊|书亭|枫影花廊|\b(stamp walk|stamp book|collect stamps|passport|four corners)\b/i.test(q)) {
    return {destination:stampTour.id,text:zh?'来走四站集章路线吧！从学生中心出发，逛过单车工坊、木屋书亭和枫影花廊，最后去看会转的行星仪。':
      'Try the stamp walk from the Student Centre. Visit Bike Works, the book nook and the maple arbour before the spinning planets.'};
  }
  if(/击掌|比心|鞠躬|\b(high[ -]?five|heart pose|bow)\b/i.test(q)) {
    return {text:zh?'走近一点，停下后点「互动」。想和校友击掌，记得等对方点「好呀」！':
      'Stand near a friend and open Emotes. For a high five, give them a moment to accept.'};
  }
  const memory=memories[id];
  if(memory && /最想念|最怀念|讲个故事|你的回忆|印象最深|难忘的|最喜欢的回忆|\b(what do you miss|favo[u]?rite memory|tell me a story|your memories)\b/i.test(q))
    return {text:memory[zh?0:1]};
  const venue=invite.find(([,exp])=>exp.test(q))?.[0];
  const here=entry?.kind;
  if(here==='bench' && (entry.mate===id || ['sam','june'].includes(id)) && !venue) {
    if(/想听|还记得|第一[次门天]|你呢|回忆|我记得|\b(first day|first class|i remember|how about you|what about you)\b/i.test(q))
      return {text:(memory||memories.june)[zh?0:1]};
    if(/老同学|室友|朋友|好久不见|同桌|舍友|\b(friends?|classmates?|roommates?)\b/i.test(q))
      return {text:zh?'等他们到了，我们在枫叶前留张合影吧。你想站在中间，还是站在旁边比心？':
        'Once they’re here we could take a reunion photo. Will you take the middle spot or make a heart at the side?',venue:'photo'};
    if(/好呀|好啊|好主意|走吧|\b(sounds good|why not|sure|yes please)\b/i.test(q))
      return {text:zh?'好呀，去听一段现场演出吧。想一起跳就选我同行。':
        'Let’s head to the live set. Pick me as your companion if you feel like dancing together.',venue:'concert'};
  }
  if(!venue) return null;
  if(host) {
    const prompt={coffee:'latte',concert:'concert',bench:'bench',photo:'photo',run:'race'};
    return hostReply(host,prompt[venue],lang);
  }
  if(venue===here && entry?.mate===id) {
    const answer={
      coffee:['轮到我们时，Lina 会递过来。等两杯都到了，我们去长椅上慢慢喝。','Lina will pass our drinks over. Once we have both cups we can take them to the benches.'],
      bench:memory,photo:['等大家选好姿势再按快门吧！我来举手欢呼。','Give everyone a moment to pose. I’ll put my hands up for the photo!'],
      concert:['听鼓点，亮起来的时候跟我一起拍手！','Follow the drums and clap with me when the button lights up!'],
      run:['我就在旁边。想冲刺时点一下加速，过弯我跟着你。','I’m right with you. Tap Boost to sprint and I’ll stay beside you around the bend.'],
    }[venue];
    return {text:answer[zh?0:1]};
  }
  const answer={
    coffee:['走，去找 Lina。她的枫糖拿铁很适合带去长椅边慢慢喝。','Let’s visit Lina. We could take a pair of maple lattes over to the benches.'],
    concert:['好呀，我听见草坪上传来的鼓声了。想跟着我跳，还是一起给乐队打拍子？','I can hear drums from the lawn. Shall we dance or clap along with the band?'],
    bench:['那边有张朝着花盆的长椅，正好可以坐下聊一会儿。','There’s a bench by the flowers. Let’s sit down and catch up.'],
    photo:['走，去枫叶背景墙拍一张！大家选好姿势后再开始倒计时。','Meet me by the maple leaves for a group shot. Start the countdown once everyone has a pose.'],
    run:['想跟 Kai 跑一圈？选我同行，我们一起过终点。','A lap with Kai? I can run with you all the way to the finish.'],
  }[venue];
  return {text:answer[zh?0:1],venue};
}
