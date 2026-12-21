// Roaming uses campus metres and simulated seconds. Only the explicit group
// view stages an encounter; ordinary visits always follow outdoor network edges.
import { INDOOR, TUNNEL, ROAD, STEPS } from './routing.js?v=a6749fbde5';
import { sampleWalk } from './escort-path.js?v=a6749fbde5';

// Outdoor junctions at SL, Highland Hall, the library, Sakura Grove, SW,
// Arts & Administration, SY, the north link, IC and EV.
const stops = [
  [-14.7,-30.7], [29.2,-69.6], [43,-129.4], [3.3,-173.5], [-80.1,-174.5],
  [-43.3,-64.8], [-221.3,-67.8], [-132.3,140.7], [-240.6,165.7], [-286.5,257.5],
];

// These lines are local. Merely visiting the map never sends model requests.
const exchanges = {
  north: [
    ['Is that IC or EV up ahead?', '前面那栋是 IC 还是 EV？'],
    ['IC is the Instructional Centre. EV is farther northwest.', 'IC 是教学中心，EV 还要往西北走。'],
    ['Right, the chemistry building! Let’s stop there.', '想起来了，EV 是化学楼！去那边看看吧。'],
    ['Which building opened first, IC or EV?', 'IC 和 EV 哪栋楼先启用？'],
    ['IC opened in 2011. EV followed in 2015.', '先是 IC，2011 年启用。EV 是 2015 年。'],
    ['I’ll point them out on the north campus walk.', '好，带大家逛北校区时我会指给他们看。'],
  ],
  core: [
    ['Where should we meet after class?', '下课后在哪儿碰头？'],
    ['How about the library, in the Academic Resource Centre?', '去学术资源中心的图书馆怎么样？'],
    ['Perfect. I’ll bring my notes.', '正好，我把笔记也带来。'],
    ['Have time for coffee before class?', '上课前来得及喝杯咖啡吗？'],
    ['Let’s try the spot by the Science Wing.', '去科学翼楼附近看看吧。'],
    ['Good idea. I’ll check the walk first.', '好啊，我先看看要走多久。'],
  ],
  valley: [
    ['Heading to Miller Lash House?', '你也要去米勒·拉什宅邸吗？'],
    ['Yes. I love how the path drops into the valley.', '对，我很喜欢下到河谷的这段路。'],
    ['Let’s leave a little longer for the climb back.', '回去得爬坡，咱们多留点时间。'],
    ['See the creek down in the valley?', '看到河谷里的溪流了吗？'],
    ['Highland Creek! I’d like to sketch it.', '是高地溪！我想把它画下来。'],
    ['I’d love to see that drawing.', '画完让我也看看吧。'],
  ],
};

// Each row is one turn at the Student Centre. Indices follow the guide roster.
const groupLines = [
  [0, 'We’re all here. Where should we take the new students?', '人齐了！带新同学先去哪儿好？'],
  [1, 'North campus. I’d like to show them the chemistry building.', '我想先去北校区，给大家看看化学楼。'],
  [2, 'Could we finish with a walk down to Highland Creek?', '最后再去高地溪走走，怎么样？'],
  [0, 'Let’s take a break at the Student Centre between walks.', '好啊，中途回学生中心歇一歇。'],
  [2, 'One question. Which code should I look up for chemistry?', '对了，查化学楼要输入什么楼号？'],
  [1, 'Try EV. It’s short for Environmental Science & Chemistry.', '输入 EV 就行，全名是环境科学与化学楼。'],
  [0, 'And for the library, look for AC on the map.', '想去图书馆，就在地图上找 AC。'],
  [1, 'Can we check walking times from the bus loop?', '能从公交总站开始算步行时间吗？'],
  [0, 'Yes, that’s where the map starts by default.', '当然，地图默认就是从公交总站出发。'],
  [2, 'Let’s compare both directions for the valley walk.', '那咱们比比去河谷和回来的用时吧。'],
  [1, 'Because the return is uphill?', '因为回来是上坡，对吧？'],
  [2, 'Exactly. The slope makes a difference even on the same path.', '对，同一条路，上下坡的用时也会不同。'],
  [0, 'I’d like to show them Sakura Grove too.', '我还想带大家看看樱花林。'],
  [2, 'That’s a nice stop south of the library.', '图书馆南边那片林子，挺适合歇脚。'],
  [1, 'I’ll bring my camera next spring.', '明年春天我得带上相机。'],
];

const heading = (a,b) => Math.atan2(b.x-a.x, a.y-b.y);
const separation = (a,b) => Math.hypot(a.x-b.x, a.y-b.y);
const approachTime = 2.4;
const turnTime = 4.4;
const excluded = INDOOR | TUNNEL;

export function createRoam(guides, net, random = Math.random) {
  const people = guides.map(guide => ({
    guide, x:guide.xy[0], y:guide.xy[1], yaw:guide.yaw, distance:0,
    mode:'idle', line:null, partner:null,
  }));
  const plans = people.map(() => ({ rest:0, path:null, s:0, speed:1.34, cooldown:0, last:null }));
  const goals = stops.map(([x,y]) => net.snap(x,y));
  const rotations = {north:0, core:0, valley:0};
  let meeting = null, pair = null, escort = -1;

  function face(person, yaw, dt) {
    const delta = yaw - person.yaw;
    person.yaw += Math.atan2(Math.sin(delta), Math.cos(delta)) * (1 - Math.exp(-10*dt));
  }
  function position(person, {x,y}) {
    person.x = x;
    person.y = y;
  }
  function setPath(i, pts, speed) {
    const plan = plans[i], person = people[i];
    plan.path = sampleWalk(pts);
    plan.s = plan.rest = 0;
    plan.speed = speed;
    person.mode = 'walk';
  }
  function rest(i, seconds) {
    const person = people[i];
    person.mode = 'idle';
    person.line = person.partner = null;
    plans[i].path = null;
    plans[i].rest = seconds;
  }

  // Choose a new landmark each time, usually one or two blocks away.
  // The valley still needs a mapped road link to reach the main campus.
  function wander(i, away = null) {
    const person = people[i], plan = plans[i];
    const start = net.snap(person.x,person.y);
    const tree = net.tree(start, 0, excluded);
    const candidates = goals.map(goal => ({goal, trip:net.query(tree,goal)}))
      .filter(({goal,trip}) => (away || goal !== plan.last) && trip.dist > (away ? 1 : 30) && Number.isFinite(trip.time));
    if (!candidates.length) {
      // An escort can finish on an isolated path. Walk that component instead
      // of crossing a gap or waiting forever for an unreachable landmark.
      let far = -1;
      for (let j=0;j<net.N;j++) {
        if (Number.isFinite(tree.dist[j]) && tree.dist[j] > (far < 0 ? 1 : tree.dist[far])) far = j;
      }
      if (far < 0) { rest(i,5); return; }
      const goal = net.snap(net.nx[far],net.ny[far]);
      const path = net.path(tree,goal);
      if (!path) { rest(i,5); return; }
      setPath(i,path.pts,1.25);
      return;
    }
    for (const candidate of candidates) {
      const {goal, trip} = candidate;
      candidate.score = Math.abs(trip.dist - 205) + random()*310;
      if (away) {
        const path = net.path(tree,goal,trip);
        const ahead = sampleWalk(path.pts).at(.5);
        if (separation(ahead,away) <= separation(person,away)) candidate.score += 5000;
      }
    }
    candidates.sort((a,b) => a.score-b.score);
    const {goal,trip} = candidates[0];
    plan.last = goal;
    setPath(i,net.path(tree,goal,trip).pts,1.18 + random()*.29);
  }
  function advance(i, dt) {
    const plan = plans[i], person = people[i];
    plan.cooldown -= dt;
    if (!plan.path) {
      plan.rest -= dt;
      if (plan.rest <= 0) wander(i,people.find((p,j) => j!==escort && p !== person && separation(p,person)<2.2));
      return;
    }
    const s = Math.min(plan.s + plan.speed*dt, plan.path.length);
    const pose = plan.path.at(s);
    // The graph has no lane widths. Yield rather than letting two walkers
    // pass through one another, then look for a route away from the crowd.
    if (!meeting && people.some((other,j) => j!==escort && other!==person && separation(pose,other)<1.23 &&
        separation(pose,other)<separation(person,other))) {
      rest(i,1.1 + random());
      return;
    }
    position(person,pose);
    person.distance += s - plan.s;
    face(person,pose.yaw,dt);
    plan.s = s;
    if (s === plan.path.length) rest(i, 2+random()*3);
  }

  function lookAtSpeaker(indices, speaker, next, dt) {
    for (const i of indices) {
      const p = people[i], partner = people[i === speaker ? next : speaker];
      p.partner = partner.guide.id;
      face(p,heading(p,partner),dt);
    }
  }
  function faceSpeaker(id,dt) {
    const i = people.findIndex(p=>p.guide.id===id);
    if (meeting && i>=0) lookAtSpeaker(meeting.indices,i,(i+1)%people.length,dt);
  }
  function chat(indices, speaker, next, en, zh, dt) {
    lookAtSpeaker(indices,speaker,next,dt);
    for (const i of indices) {
      const p = people[i];
      p.mode = i===speaker ? 'talk' : 'listen';
      if (i!==speaker) p.line = null;
      else if (p.line?.en !== en) p.line = {en,zh};
    }
  }
  function checkEncounter() {
    for (let a=0; a<people.length; a++) for (let b=a+1; b<people.length; b++) {
      if (a===escort || b===escort) continue;
      const gap = separation(people[a],people[b]);
      if (gap>1.66 || gap<1.2 || plans[a].cooldown>0 || plans[b].cooldown>0) continue;
      const [from,to] = [a,b].map(i => net.snap(people[i].x,people[i].y));
      // Nearby in projection can mean two separated paths or levels. Never
      // start a conversation on stairs or a road, or across an obstacle.
      if (net.query(net.tree(from,0,excluded|ROAD|STEPS),to).dist > 2.6) continue;
      const place = from.y > 45 ? 'north' : from.y < -240 ? 'valley' : 'core';
      pair = { indices:[a,b], elapsed:0, lines:exchanges[place], start:3*(rotations[place]++ % 2) };
      return;
    }
  }
  function roam(dt) {
    for (let i=0;i<people.length;i++) if (i!==escort && !pair?.indices.includes(i)) advance(i,dt);
    if (!pair) checkEncounter();
    if (!pair) return;
    pair.elapsed += dt;
    const turn = Math.floor(pair.elapsed/turnTime), ids = pair.indices;
    if (turn < 3) chat(ids, ids[turn%2], ids[1-turn%2], ...pair.lines[pair.start+turn], dt);
    else {
      for (const i of ids) {
        rest(i,0);
        plans[i].cooldown = 30;
        wander(i,people[ids[0]===i ? ids[1] : ids[0]]);
      }
      pair = null;
    }
  }

  // Stage three short approaches on separate footpaths at the SL junction.
  // All three stay in the scene until the visitor ends the group conversation.
  function meet() {
    pair = null;
    escort = -1;
    meeting = {elapsed:0, indices:[0,1,2]};
    const junction = goals[0];
    const arms = [[-24.5,-26.1],[-7.5,-21.6],[-7.4,-35.6]];
    for (const i of meeting.indices) {
      const [x,y] = arms[i], p = people[i];
      const end = net.snap(x,y);
      const arm = sampleWalk(net.path(net.tree(junction,0,excluded),end).pts);
      const start = arm.at(4.1), stop = arm.at(i===1 ? 1.25 : .9);
      rest(i,0);
      position(p,start);
      p.yaw = heading(start,stop);
      setPath(i,[[p.x,p.y,start.z],[stop.x,stop.y,stop.z]],separation(start,stop)/approachTime);
    }
  }
  function gather(dt) {
    const remaining = Math.max(0, approachTime-meeting.elapsed);
    meeting.elapsed += dt;
    if (remaining>0) for (const i of meeting.indices) advance(i,Math.min(dt,remaining));
    if (meeting.elapsed + 1e-8 < approachTime) return;
    const index = Math.floor((meeting.elapsed - approachTime + 1e-8)/turnTime) % groupLines.length;
    const [speaker,en,zh] = groupLines[index];
    chat(meeting.indices,speaker,groupLines[(index+1) % groupLines.length][0],en,zh,dt);
  }

  function reset() {
    // Leave the junction via three distinct paths, towards Arts, Highland
    // Hall's north approach and the library respectively.
    const exits = meeting && [goals[5],net.snap(20,22.4),goals[2]];
    meeting = pair = null;
    escort = -1;
    for (const [i,p] of people.entries()) {
      rest(i,0);
      plans[i].cooldown = 16;
      const path = exits && net.path(net.tree(net.snap(p.x,p.y),0,excluded),exits[i]);
      if (path) setPath(i,path.pts,1.32);
      else wander(i);
    }
  }
  function leaveConversation(i) {
    if (meeting) reset();
    if (pair?.indices.includes(i)) {
      const other = pair.indices.find(j=>j!==i);
      rest(other,0);
      wander(other);
      pair = null;
    }
  }
  function resumeAt(id,x,y) {
    const i = people.findIndex(p=>p.guide.id===id);
    if (i<0 || !Number.isFinite(x) || !Number.isFinite(y)) return;
    const pivot = net.snap(x,y);
    if (!pivot) return;
    if (i===escort) escort = -1;
    position(people[i],pivot);
    leaveConversation(i);
    rest(i,0);
    plans[i].cooldown = 15;
    wander(i);
  }

  // Mei and Marcus initially approach one another on the north campus link.
  // Olivia heads up the valley trail. Subsequent routes depend on encounters.
  const first = net.path(net.tree(goals[0],0,excluded),goals[9]);
  setPath(0,first.pts,1.34);
  setPath(1,first.pts.slice().reverse(),1.34);
  wander(2);
  for (const [i,p] of people.entries()) p.yaw = plans[i].path?.at(0).yaw ?? p.yaw;

  return {people,meet,reset,resumeAt,faceSpeaker,
    get gathered() { return !!meeting && meeting.elapsed + 1e-8 >= approachTime; },
    step(dt,excludedId) {
      // The escort controller moves this guide separately until resumeAt().
      // Their last free-roaming position is neither a person nor an obstacle.
      if (excludedId && people[escort]?.guide.id !== excludedId) {
        const i = people.findIndex(p=>p.guide.id===excludedId);
        if (i>=0) {
          leaveConversation(i);
          rest(i,0);
          escort = i;
        }
      }
      if (!Number.isFinite(dt) || dt <= 0) return;
      // Small slices catch encounters even when the overview runs at high speed.
      while (dt>1e-9) {
        const h = Math.min(dt,.08);
        if (meeting) gather(h); else roam(h);
        dt -= h;
      }
    },
  };
}
