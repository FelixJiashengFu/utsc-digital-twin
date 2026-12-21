// Shared outdoor choreography. A room's seed changes the order of excursions.
// Resolve the current outing directly, even after a tab or room slept for days.
import { homePose } from './live-paths.js?v=775537e84d';
import { rows, vertices } from './live-trails.js?v=775537e84d';
import { sampleWalk } from './escort-path.js?v=775537e84d';

const hub=[-14.7,-30.7], chat=12;
const face=(a,b)=>Math.atan2(b.x-a.x,a.y-b.y);
const gap=p=>Math.hypot(p.x-hub[0],p.y-hub[1]);
const coord=({x,y})=>[x,y];
const path=points=>sampleWalk(points.map(([x,y])=>[x,y,0]));
const turn=(a,b,t)=>a+Math.atan2(Math.sin(b-a),Math.cos(b-a))*t*t*(3-2*t);

// Reuse the outdoor routes traced from the campus footpath graph. At the
// junction use the sides of the four paths to leave the visitor spawns open.
const trails=new Map(rows.map(([,code,...row])=>{
  const points=[];
  for(let k=row.at(-1)*3;k>=0;k=vertices[k]*3) points.push([vertices[k+1]/100,vertices[k+2]/100]);
  return [code,points.reverse()];
}));
function area(x,y) {
  let nearest='SL', min=(x-hub[0])**2+(y-hub[1])**2;
  for(const [code,points] of trails) {
    const [a,b]=points.at(-1), d=(a-x)**2+(b-y)**2;
    if(d<min) { nearest=code; min=d; }
  }
  return nearest;
}
function lane([x,y],s,offset=0) {
  const dx=x-hub[0], dy=y-hub[1], n=Math.hypot(dx,dy);
  return [hub[0]+(dx*s+dy*offset)/n,hub[1]+(dy*s-dx*offset)/n];
}

function track(id,start) {
  const legs=[];
  let {x,y,yaw}=start, time=0, distance=0;
  function wait(until,look=yaw) {
    if(until>time) legs.push({time,until,distance,x,y,yaw:look});
    time=until; yaw=look;
  }
  function walk(route,from,to,until) {
    const p=route.at(to);
    const leg={time,until,distance,route,from,to,yaw};
    legs.push(leg);
    time=until; distance+=Math.abs(to-from); x=p.x; y=p.y;
    yaw=p.yaw+(from>to?Math.PI:0);
  }
  function sample(t) {
    const i=legs.findIndex(l=>l.until>t);
    const l=legs[i<0?legs.length-1:i];
    if(!l.route) return {x:l.x,y:l.y,yaw:l.yaw,distance:l.distance,walking:false};
    const p=l.route.at(l.from+(l.to-l.from)*(t-l.time)/(l.until-l.time));
    const next=legs[i+1];
    const ease=Math.min(.52,(l.until-l.time)/2);
    let heading=p.yaw+(l.from>l.to?Math.PI:0);
    if(t<l.time+ease) heading=turn(l.yaw,heading,(t-l.time)/ease);
    if(next && !next.route && t>l.until-ease) heading=turn(next.yaw,heading,(l.until-t)/ease);
    return {x:p.x,y:p.y,yaw:heading,walking:true,distance:l.distance+Math.abs(l.to-l.from)*(t-l.time)/(l.until-l.time)};
  }
  return {id,homeYaw:start.yaw,walk,wait,sample,get time(){return time;},get distance(){return distance;},get point(){return {x,y};}};
}

function encounter(a,b,since,code) {
  a.wait(since+chat,face(a.point,b.point));
  b.wait(since+chat,face(b.point,a.point));
  return {a,b,since,code,get duration(){return a.time;}};
}

// The Worker uses the same bench centres and rotations as furniture.js,
// without pulling Three.js into a room. Offset is measured along local X.
function bench(x,y,degrees) {
  const yaw=degrees*Math.PI/180, u=Math.cos(yaw), v=Math.sin(yaw);
  return {
    at:(along,forward)=>[x+along*u+forward*v,y+along*v-forward*u],
    seat:offset=>({x,y,yaw,offset,seatHeight:.448}),
  };
}
const westBench=bench(-21.56,-31.15,62);
const southBench=bench(-17.02,-39.99,165);
const libraryBench=bench(46.39,-130.73,-116);

// Approach in single file, then turn in place and sit. Remain at the shoe
// position for proximity tests. Rendering uses the seat centre as its pivot.
function benchVisit(a,b,place,first,second,code) {
  const visitors=[a,b].map((actor,i)=>{
    const offset=i ? -.45 : .45, seat=place.seat(offset);
    const points=i ? second : first;
    const leg=path([...points,place.at(offset,.40)]);
    actor.walk(leg,0,leg.length,actor.time+leg.length/(i?1.35:1.4));
    const arrival=actor.time;
    actor.wait(arrival+.85);
    return {actor,seat,leg,arrival};
  });
  const since=Math.max(a.time,b.time)+1.75;
  for(const [i,{actor,seat,leg,arrival}] of visitors.entries()) {
    const leaves=since+chat+(i ? 1.9 : 5.3);
    actor.wait(leaves,seat.yaw);
    actor.walk(leg,leg.length,0,leaves+leg.length/1.35);
    const sample=actor.sample;
    actor.sample=t=>{
      const p=sample(t), d=Math.abs(p.distance-leg.length);
      if(d>=1.5) return p;
      p.seat={...seat};
      p.benchBlend=1-d/1.5;
      if(t<arrival || t>=leaves) return p;
      if(t<arrival+.85) {
        p.yaw=turn(p.yaw,seat.yaw,(t-arrival)/.85);
        return p;
      }
      p.pose='sit'; p.yaw=seat.yaw;
      p.weight=Math.min(1,(t-arrival-.85)/1.55,(leaves-t)/1.55);
      p.look=(i ? 1 : -1)*p.weight*(.85+.08*Math.cos(1.7*(t-since)));
      return p;
    };
  }
  const end=Math.max(a.time,b.time)+3;
  a.wait(end,a.homeYaw); b.wait(end,b.homeYaw);
  return {a,b,since,code,duration:end};
}

function plazaBreak() {
  const a=track('nora',nora), b=track('eli',eli), at=westBench.at;
  b.wait(2.4);
  // Pass the planter on the open side. The first walker sidesteps to the
  // far end of the slats before the second walker reaches the near end.
  const shared=[coord(nora),at(1.1,2.29),at(0,2.18)];
  return benchVisit(a,b,westBench,
    [...shared,at(-.26,1.48),at(-.25,.8),at(.05,.464)],
    [coord(eli),[-18.16,-28.53],[-18.58,-29.42],...shared,at(-.43,1.86)],'SL');
}

function southBreak() {
  const front=homePose('marcus'), rear=homePose('mei'), at=southBench.at;
  const a=track('marcus',front), b=track('mei',rear);
  const axis=trails.get('BV')[1];
  b.wait(3.5);
  const cut=[lane(axis,9.5),[-19.28,-37.76]];
  return benchVisit(a,b,southBench,
    [coord(front),lane(axis,8.3,.88),...cut,at(.45,1.52)],
    [coord(rear),hub,lane(axis,1.5,-.88),lane(axis,8.3,-.88),...cut,at(-.45,1.52)],'SL');
}

// The first walker explores a little farther and doubles back. The second
// meets them coming the other way, and is the first to leave after a chat.
const irisBase={x:-11.95,y:-31.35,yaw:2.1};
function excursion(west,code,back,intro=false) {
  const [leader,follower]=west?['marcus','mei']:['iris','olivia'];
  const front=west?homePose(leader):irisBase, rear=homePose(follower);
  const a=track(leader,!west && intro?{x:-5.5,y:-35.7,yaw:-2.16}:front);
  const b=track(follower,rear);
  const points=trails.get(code), axis=points[1];
  const shared=[lane(axis,9.5),...points.slice(west?1:2,code==='AC'?-1:undefined)];
  const lead=[coord(front),lane(axis,8.3,west ? .88 : -.88),...shared];
  const follow=[coord(rear),...(west?[hub,lane(axis,1.5,-.88)]:[[-13.118,-28.70],[-12.45,-29.3],coord(front)]),
    lane(axis,8.3,-.88),...shared];
  if(!west && intro) {
    const arrival=path([coord(a.point),lane(axis,8.3,-.88),coord(front)]);
    a.walk(arrival,0,arrival.length,5.8);
  }
  a.wait(intro?(west?8.5:10.5):2,front.yaw);
  b.wait(intro?(west?12.5:16.5):7);
  if(code==='AC') return benchVisit(a,b,libraryBench,
    [...lead,libraryBench.at(.45,1.42)],[...follow,libraryBench.at(-.45,1.42)],code);
  const first=path(lead), second=path(follow);
  a.walk(first,0,first.length,a.time+first.length/1.4);
  a.wait(a.time+2.4);
  a.walk(first,first.length,first.length-back,a.time+back/1.3);
  const stop=second.length-back-1.85;
  b.walk(second,0,stop,a.time);
  const scene=encounter(a,b,a.time,code);
  b.walk(second,stop,0,b.time+stop/1.35);
  a.wait(a.time+3);
  a.walk(first,first.length-back,0,a.time+(first.length-back)/1.35);
  const end=Math.max(a.time,b.time)+4;
  a.wait(end,front.yaw); b.wait(end,rear.yaw);
  return scene;
}

// One pair stays close to the Student Centre as the others head south or
// north. The two meeting spots are on opposite sides of its approach.
const nora={x:-18.45,y:-30.15}, eli={x:-17.5,y:-28.15};
nora.yaw=face(nora,eli); eli.yaw=face(eli,nora);
const westEnd=[-22.6,-28.25], eastEnd=[-12.85,-26.45];
function opening() {
  const a=track('nora',{x:westEnd[0],y:westEnd[1],yaw:1.14});
  const b=track('eli',{x:eastEnd[0],y:eastEnd[1],yaw:-1.22});
  const west=path([westEnd,coord(nora)]), east=path([eastEnd,coord(eli)]);
  a.wait(8.6); b.wait(8);
  a.walk(west,0,west.length,12); b.walk(east,0,east.length,12);
  return encounter(a,b,12,'SL');
}
function plaza(fraction,reverse,swap=false) {
  const left=track('nora',nora), right=track('eli',eli);
  const [a,b]=swap?[right,left]:[left,right];
  // Trade places by passing on different sides of the arrival slots.
  const start=swap?[coord(nora),[-17.26,-30.16],[-16.7,-28.99]]:[coord(eli)];
  const west=swap?[coord(eli),[-18.16,-28.53],[-18.58,-29.42],coord(nora)]:[coord(nora)];
  const east=path([...start,[-15.5,-27.6],eastEnd,[-8.4,-21.02],[-6.95,-20.72],
    [-7.5+27.5*fraction,-21.6+44*fraction]]);
  b.walk(east,0,east.length,east.length/1.39);
  b.wait(b.time+4);
  b.walk(east,east.length,0,b.time+east.length/1.29);
  const stops=[westEnd,[-16.2,-31.07]];
  if(reverse) stops.reverse();
  const laps=Math.max(1,Math.round(b.time/19));
  const visits=Array.from({length:2*laps},(_,i)=>stops[i%2]);
  const legs=visits.map((p,i)=>path(i?[visits[i-1],p]:[...west,p]));
  legs.push(path([visits.at(-1),...west.reverse()]));
  const rest=(b.time-legs.reduce((s,l)=>s+l.length/1.27,0))/visits.length;
  for(const leg of legs) {
    if(leg===legs.at(-1)) a.walk(leg,0,leg.length,b.time);
    else {
      a.walk(leg,0,leg.length,a.time+leg.length/1.27);
      a.wait(a.time+rest);
    }
  }
  return encounter(left,right,b.time,'SL');
}

const pairs=new Map();
function schedule(open,visits,rest) {
  // Insert the break only after the first outing. This keeps the initial
  // welcome and early crossings unchanged in every room.
  const all=rest ? [...visits,rest] : visits;
  const period=all.reduce((n,v)=>n+v.duration,0);
  for(const key of ['a','b']) {
    const other=key==='a'?'b':'a';
    pairs.set(open[key].id,{open,visits,rest,period,key,partner:open[other].id,
      metres:all.reduce((n,v)=>n+v[key].distance,0)});
  }
}
schedule(opening(),[plaza(.03,false),plaza(.33,true,true),plaza(.13,false,true),plaza(.6,true)],plazaBreak());
schedule(excursion(true,'BV',1.65,true),[['IC',4],['HW',6],['BV',1.65],['EV',5],['SW',8],['AA',7]].map(([code,m])=>excursion(true,code,m)),southBreak());
schedule(excursion(false,'HL',5,true),[['AC',5],['KW',7],['HL',5],['SRC',6],['JF',6]].map(([code,m])=>excursion(false,code,m)));

function offset(seed,epoch,n) {
  let k=epoch;
  for(const c of String(seed)) k=Math.imul(k,31)+c.charCodeAt(0);
  return (k>>>0)%n;
}
export function strollAt(id,seconds,seed=0) {
  const pair=pairs.get(id);
  if(!pair) return null;
  const {open,visits,rest,period,key,partner,metres}=pair;
  const t=Number.isFinite(seconds)?Math.max(0,seconds):0;
  let start=0, distance=0, scene=open;
  if(t>=open.duration) {
    const epoch=Math.floor((t-open.duration)/period);
    start=open.duration+epoch*period;
    distance=open[key].distance+epoch*metres;
    const n=visits.length, first=offset(seed,epoch,n);
    const count=rest ? n+1 : n;
    for(let i=0,j=0;i<count;i++) {
      scene=rest && i===1 ? rest : visits[(first+j++)%n];
      if(start+scene.duration>t || i===count-1) break;
      start+=scene.duration; distance+=scene[key].distance;
    }
  }
  const since=start+scene.since, until=since+chat;
  const p=scene[key].sample(t===since?scene.since:t-start);
  p.distance+=distance;
  p.encounter=t>=since && t<until?{partner,key:scene.a.id+'-'+Math.round(since*1000),since,until}:null;
  p.area=p.encounter?scene.code:area(p.x,p.y);
  return p;
}

// After leading a group, rejoin at the first pass through the plaza.
// Skip ahead conservatively by the distance to the plaza at a brisk pace.
export function nextStrollHub(id,seconds,seed=0) {
  if(!pairs.has(id)) return null;
  let t=Math.max(0,Number.isFinite(seconds)?seconds:0);
  const away=s=>gap(strollAt(id,s,seed))-3.5;
  let d=away(t);
  while(d>0) {
    const prev=t;
    t+=Math.max(.2,d/2);
    if(t===prev) return null;
    d=away(t);
    if(d<=0) {
      let low=prev;
      for(let i=0;i<16;i++) {
        const mid=(low+t)/2;
        if(away(mid)>0) low=mid; else t=mid;
      }
    }
  }
  return t;
}
