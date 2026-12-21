// Rebuild the shared multiplayer guide catalogue from the checked-in campus.
// Run before tools/build.mjs when updating map data. No network or WebGL.
import { readFileSync, writeFileSync } from 'node:fs';
import { WalkNet, INDOOR, TUNNEL } from '../src/routing.js';
import { escortPath } from '../src/escort-path.js';
import { trailSites } from '../src/trail-site.js';

const data = JSON.parse(readFileSync(new URL('../data/campus.json',import.meta.url)));
const net = new WalkNet(data);
function decode(line) {
  const pts = [];
  let x=0,y=0;
  for (let i=0;i<line.length;i+=2) pts.push([(x+=line[i])/10,(y+=line[i+1])/10]);
  return pts;
}
const recs = data.buildings.map(b=>({
  outer:decode(b.o), holes:(b.h||[]).map(decode), skip:!!b.skip, info:b.i,
}));
const places = data.info.flatMap((b,i)=>b.en && b.en!=='Shelter' ?
  [{...b,outer:recs.find(r=>r.info===i).outer}] : []);
const hub={x:-14.7,y:-30.7};

// Short bilingual readings of the facts in campus.json, suitable for the
// twelve-second stops. Use the map description unchanged for shorter records.
const notes={
  SL:['The Student Centre opened in 2004. Look here for the student union and food court.',
    '学生中心于 2004 年启用，学生会和美食广场都在这里。'],
  HL:['Highland Hall opened in stages in 2018 on the site of the old gym. It houses the registrar and admissions offices.',
    '这里原来是体育馆。高地楼于 2018 年分阶段启用，注册处和招生办都在楼内。'],
  AC:['The copper-clad Academic Resource Centre houses the campus library and the Doris McCarthy Gallery.',
    '这座铜皮外墙的学术资源中心里有校区图书馆和 Doris McCarthy 美术馆。'],
  IC:['The Instructional Centre opened in 2011 north of Ellesmere Road, with lecture halls, classrooms and study spaces.',
    '教学中心在 Ellesmere 路以北，2011 年建成，设有阶梯教室、普通教室和自习空间。'],
  EV:['The Environmental Science & Chemistry Building opened in 2015 for the Department of Physical & Environmental Sciences.',
    '环境科学与化学楼于 2015 年夏天建成，物理与环境科学系就在这里。'],
  IA:['Sam Ibrahim Building has 20 technology-enabled classrooms. It uses geothermal energy for heating and cooling.',
    '萨姆·易卜拉欣楼设有 20 间智能教室，供暖和制冷都用地热。'],
  BV:['Bladen Wing, completed in 1972, once housed the library. The underground Hall of Excellence links it to the Humanities Wing.',
    '布莱登翼楼于 1972 年建成，曾是图书馆所在地。地下通道 Hall of Excellence 把它与人文翼楼相连。'],
  SW:['The Science Wing is part of the original Andrews Building. Its indoor streets step down the edge of the ravine.',
    '科学翼楼属于早期的安德鲁斯楼。楼内的街道沿高地溪河谷边缘逐级下降。'],
  HW:['The Humanities Wing connects to the Science Wing at the Meeting Place, an atrium with a coffered concrete skylight.',
    '人文翼楼与科学翼楼在 Meeting Place 相连。中庭上方有混凝土格子天窗。'],
  ML:['Miller Lash House was built around 1913–14. This 17-room estate house later became the principal’s residence.',
    '米勒·拉什宅邸建于 1913 至 1914 年前后，共有 17 个房间，后来曾用作校长官邸。'],
  AQ:['Built for the 2015 Pan Am and Parapan Am Games, the centre features two 50-metre pools and a climbing wall.',
    '这里曾承办 2015 年泛美运动会及泛美残疾人运动会，设有两个 50 米泳池和攀岩墙。'],
  KW:['This building opened as the Management Wing in 2004. Its current Anishinaabemowin name dates to 2023.',
    '这里在 2004 年启用时叫管理翼楼，2023 年改用现在的阿尼什纳比语名称。'],
  N:['Harmony Commons opened in 2023. Its nine storeys house 746 beds and a dining hall.',
    '和谐苑学生宿舍于 2023 年启用，楼高九层，共有 746 个床位和一间餐厅。'],
  AM:['This six-storey health sciences complex houses the Scarborough Academy of Medicine and Integrated Health.',
    '这座六层的健康科学综合楼是士嘉堡医学与综合健康学院的所在地。'],
  IH:['Indigenous House is a place for ceremony, teaching and student support. A ramp leads to a viewing deck.',
    '原住民之家用于仪式、教学和学生支持，沿坡道可以走到观景平台。'],
  PC:['The Retail and Parking Commons combines ground-level shops, a campus bookstore and parking on the upper floors.',
    '零售与停车综合楼底层有商铺和校园书店，楼上是停车场。'],
};
const tours=[
  ['core','mei','Student life','校园生活',['SL','HL','AC']],
  ['north','marcus','North campus science','北校区理科楼',['IC','EV','IA']],
  ['heritage','olivia','Campus history','校园建筑往事',['BV','SW','HW']],
  ['outdoors','nora','Valley walk','河谷漫步',['SW','ML']],
  ['radio','eli','Student hangouts','校园聚会地',['SL','BV','HL']],
  ['sketch','iris','Architecture sketch walk','建筑速写',['AC','HW','BV']],
];

// Many walks follow the same streets. A point is stored once for a given
// prefix, then referred to by the index of the last point of each leg.
// Flat triples hold a parent index and absolute campus centimetres.
const vertices=[], prefixes=new Map();
function leg(a,b) {
  const route=escortPath(net,a,b,false,recs);
  if (!route || route.flags & (INDOOR|TUNNEL) || route.startGap>.01) throw Error('Invalid leg to '+b.id);
  let parent=-1, last;
  for (const [east,north] of route.pts) {
    const x=Math.round(east*100),y=Math.round(north*100);
    if (last && last.x===x && last.y===y) continue;
    const key=parent+','+x+','+y;
    if (!prefixes.has(key)) {
      prefixes.set(key,vertices.length/3);
      vertices.push(parent,x,y);
    }
    parent=prefixes.get(key);
    last={x,y};
  }
  const [x,y]=route.pts.at(-1);
  return {index:parent,end:{x,y}};
}

const rows=places.map(b=>{
  const title=b.zh || (b.en==='Geodesic Dome'?'测地穹顶':'穹顶建筑');
  const description=notes[b.code] || (b.desc?.en && b.desc?.zh ? [b.desc.en,b.desc.zh] :
    ['This dome is mapped south of Highland Creek. The walk ends on the nearest mapped path.',
      '这座穹顶在高地溪以南。我们停在地图上最靠近它的步道处。']);
  return [b.id,b.code||'',b.en,title,b.year??null,b.levels??null,b.addr||'',b.arch||'',...description,leg(hub,b).index];
});
const loops=tours.map(([id,guide,en,zh,codes])=>{
  const stops=codes.map(code=>places.find(p=>p.code===code));
  let from=hub;
  const paths=[...stops,hub].map(to=>{
    const route=leg(from,to);
    from=route.end;
    return route.index;
  });
  return [id,guide,en,zh,stops.map(s=>s.id),paths];
});
let current=hub;
const stampTrail=[...trailSites,hub].map(to=>{
  const route=leg(current,to);
  if(Math.hypot(route.end.x-to.x,route.end.y-to.y)>.01) throw Error('Unreachable stamp stop '+to.id);
  current=route.end;
  return route.index;
});
const js=[
  '// Generated by tools/make-live-trails.mjs from campus.json (OSM contributors, ODbL).',
  'export const vertices = '+JSON.stringify(vertices)+';',
  'export const rows = [\n  '+rows.map(row=>JSON.stringify(row)).join(',\n  ')+'\n];',
  'export const loops = '+JSON.stringify(loops)+';',
  'export const stampTrail = '+JSON.stringify(stampTrail)+';',
  '',
].join('\n');
const output=new URL('../src/live-trails.js',import.meta.url);
if (process.argv.includes('--check')) {
  if (readFileSync(output,'utf8').replaceAll('\r\n','\n')!==js) throw Error('Run node tools/make-live-trails.mjs');
} else writeFileSync(output,js);
console.log(rows.length+' buildings, '+loops.length+' tours, '+vertices.length/3+' shared points, '+Buffer.byteLength(js)+' bytes');
