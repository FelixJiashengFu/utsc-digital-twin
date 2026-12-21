// Pure, deterministic trip clock shared by the room server and the browser.
// No map downloads, mutable cursors or wall-clock reads are needed to replay it.
import { vertices, rows, loops, stampTrail } from './live-trails.js?v=775537e84d';
import { stampTour,stampStops } from './trail-book.js?v=775537e84d';
import { sampleWalk } from './escort-path.js?v=775537e84d';

const speed=1.72, gather=6, dwell=12;
const homes = new Map([
  ['mei',[-15.1,-29.3]],
  ['marcus',[-17.3,-31.5]],
  ['olivia',[-14,-28]],
  ['nora',[-14.6,-32.4]],
  ['eli',[-11.6,-30.2]],
  ['iris',[-16.4,-27.8]],
]);
const startX=-13.205466623679278, startY=-31.703179937530347;
export function homePose(guideId) {
  const home=homes.get(guideId);
  if (!home) return null;
  const [x,y]=home;
  return {x,y,yaw:Math.atan2(startX-x,y-startY),distance:0,walking:false};
}

export const liveBuildings = rows.map(([id,code,en,zh,year,levels,addr,arch,english,chinese])=>
  ({id,code,en,zh,year,levels,addr,arch,note:{en:english,zh:chinese}}));
export const liveTours = loops.map(([id,guide,en,zh,stops])=>({id,guide,name:{en,zh},stops}));
const buildingIndex = new Map(liveBuildings.map((b,i)=>[b.id,i]));
const cache = new Map();

// The generated index links each vertex to the previous vertex in the path.
function trace(index) {
  const points=[];
  for (let k=index*3;k>=0;k=vertices[k]*3) points.push([vertices[k+1]/100,vertices[k+2]/100,0]);
  return points.reverse();
}

// A twenty-person queue is just over 23 metres long. At a turnaround the
// opposing files can meet up to half that distance from the stop. Keep
// to separate sides, leaving room for bends and a gentle merge.
const laneWidth=.435, passingZone=17;
function passingPath(points,centre,fromStop,toStop) {
  if(!fromStop && !toStop) return centre;
  const {length,at}=centre;
  const proximity=d=>Math.min(fromStop?d:Infinity,toStop?length-d:Infinity);
  const lane=[];
  function add(d) {
    const p=at(d);
    const fade=Math.min(1,Math.max(0,(passingZone-proximity(d))/1.5));
    // A quarter-circle on each side of the stop lets the guide pivot
    // exactly on the marked point without cutting through the next rider.
    const r=Math.max(0,1-Math.min(d,length-d)/laneWidth);
    const amount=fade*fade*(3-2*fade)*Math.sqrt(Math.max(0,1-r*r));
    if(!amount) { lane.push([p.x,p.y,0]); return; }
    // Use a chord for the lane normal and round sharp inside corners.
    // Several mapped approaches end with a very short perpendicular stub.
    const radius=2.05, width=Math.min(radius,d,length-d);
    const a=at(d-radius), b=at(d+radius);
    // At a fork, exit on the side of the new branch. When two stops
    // share a short connecting leg, swap sides between the queues.
    let side=fromStop || toStop;
    if(fromStop && toStop && fromStop!==toStop) {
      const t=Math.max(0,Math.min(1,(d-length/2)/3+.5));
      side=fromStop+(toStop-fromStop)*t*t*(3-2*t);
    }
    const dx=b.x-a.x, dy=b.y-a.y, offset=side*laneWidth/(Math.hypot(dx,dy)||1);
    let x=-dy*offset, y=dx*offset;
    for(const k of [-1,-.5,.5,1]) {
      const s=at(d+k*width);
      x+=.21*(s.x-p.x); y+=.21*(s.y-p.y);
    }
    lane.push([p.x+amount*x,p.y+amount*y,0]);
  }
  add(0);
  let d=0;
  for(let i=1;i<points.length;i++) {
    const a=points[i-1],b=points[i], span=Math.hypot(b[0]-a[0],b[1]-a[1]);
    if(proximity(d)<passingZone || proximity(d+span)<passingZone) {
      const count=Math.ceil(span/.14);
      for(let j=1;j<count;j++) {
        const s=d+span*j/count;
        if(proximity(s)<passingZone+.2) add(s);
      }
    }
    d+=span; add(d);
  }
  return sampleWalk(lane);
}

// Some gathering points already sit partway along the outgoing footpath.
// Join a little farther ahead to avoid a hairpin at the central crossroads.
// Use the same connector on the way home.
function joinAtPlaza(points,index,step,home) {
  const [x,y]=points[index],next=points[index+step];
  if(!next) return;
  const dx=next[0]-x,dy=next[1]-y,len=Math.hypot(dx,dy);
  const ahead=((home.x-x)*dx+(home.y-y)*dy)/len;
  if(ahead>.9 && ahead+1<len) {
    const t=(ahead+.9)/len;
    points[index]=[x+dx*t,y+dy*t,0];
  }
}

// SL is close enough that a full queue can be longer than the whole walk.
// Form up on one of the two adjoining paths so the tail can start moving
// with the guide and keep clear of the returning group.
function shortApproach(id,home,theme=false) {
  const joins={
    mei:theme ? [[-13,-28.25],[-11,-25.93]] : [[-15.27,-27.56],[-13.03,-26.15]],
    marcus:[[-15.85,-32.48]], olivia:[[-11,-24.5]], nora:[[-12.7,-33.5]],
    eli:[[-10.35,theme ? -28.85 : -27.7]],
    iris:[[-16.1,-27.31],[-14.26,-27.32],[-12.7,-25.15]],
  };
  const east=id==='marcus' || id==='nora'
    ? [[-7.4,-35.6],[20.6,-54]] : [[-7.5,-21.6],[20,22.4]];
  return sampleWalk([[home.x,home.y],...joins[id],...east].map(([x,y])=>[x,y,0]));
}

function schedule(home,name,buildings,paths) {
  const origin=[home.x,home.y,0];
  joinAtPlaza(paths[0],0,1,home);
  const last=paths.at(-1);
  joinAtPlaza(last,last.length-1,-1,home);
  paths[0].unshift(origin);
  paths.at(-1).push(origin);
  const stops=[];
  const centres=paths.map(sampleWalk);
  const reverse=centres.map((route,i)=>{
    const next=centres[i+1];
    if(!next) return 0;
    for(let s=1.25;s<Math.min(route.length,next.length,passingZone);s+=.2) {
      const a=route.at(route.length-s),b=next.at(s);
      if(Math.hypot(a.x-b.x,a.y-b.y)<.05) continue;
      if(s===1.25) return 0;
      const p=route.at(route.length-s+1);
      return Math.sign((a.x-p.x)*(b.y-a.y)-(a.y-p.y)*(b.x-a.x))||1;
    }
    return 1;
  });
  let duration=gather, length=0;
  const legs=paths.map((points,i)=>{
    const path=passingPath(points,centres[i],reverse[i-1],reverse[i]), start=duration, from=length;
    duration+=path.length/speed;
    length+=path.length;
    const at=duration;
    if (buildings[i]) {
      const {id,en,zh,note}=buildings[i];
      duration+=dwell;
      stops.push({id,at,until:duration,distance:length,name:{en,zh},note,turnaround:!!reverse[i]});
    }
    return {path,start,from,at,until:duration,end:length};
  });
  function pose(leg,distance,walking) {
    const {x,y,yaw}=leg.path.at(distance-leg.from);
    return {x,y,yaw,distance,walking};
  }
  function atDistance(metres) {
    if (!(metres>0)) return {...home};
    if (metres>=length) return {...home,distance:length};
    const leg=legs.find(l=>metres<=l.end);
    return pose(leg,metres,metres!==leg.end);
  }
  function at(seconds) {
    if (!(seconds>=gather)) return {...home};
    if (seconds>=duration) return {...home,distance:length};
    const leg=legs.find(l=>seconds<l.until);
    if (seconds>=leg.at) {
      // Turn back to address the visitors, then face the outgoing path.
      // The queue's separate distance sampler always keeps its travel heading.
      const p=pose(leg,leg.end,false), turn=.84;
      const blend=t=>t*t*(3-2*t);
      const audience=p.yaw+Math.PI;
      if (seconds<leg.at+turn) p.yaw+=Math.PI*blend((seconds-leg.at)/turn);
      else if (seconds>leg.until-turn) {
        const next=legs[legs.indexOf(leg)+1].path.at(0).yaw;
        const delta=Math.atan2(Math.sin(next-audience),Math.cos(next-audience));
        p.yaw=audience+delta*blend(1-(leg.until-seconds)/turn);
      } else p.yaw=audience;
      p.yaw=Math.atan2(Math.sin(p.yaw),Math.cos(p.yaw));
      return p;
    }
    return pose(leg,leg.from+(seconds-leg.start)*speed,true);
  }
  return {duration,length,name,stops,at,atDistance};
}

// Only known guide and destination combinations enter this bounded cache.
// Building trips retrace the outward path on return.
export function makeTrip(guideId,destinationId) {
  const home=homePose(guideId);
  if (!home || typeof destinationId!=='string' || destinationId.length>32) return null;
  const key=guideId+'/'+destinationId;
  if (cache.has(key)) return cache.get(key);
  const index=buildingIndex.get(destinationId);
  let trip;
  if (destinationId===stampTour.id) {
    trip=schedule(home,stampTour.name,stampStops,stampTrail.map(trace));
  } else if (index!==undefined) {
    const b=liveBuildings[index], path=trace(rows[index].at(-1));
    trip=schedule(home,{en:b.en,zh:b.zh},[b],[path,path.slice().reverse()]);
    if(b.code==='SL') trip.approach=shortApproach(guideId,home);
  } else {
    const i=liveTours.findIndex(t=>t.id===destinationId && t.guide===guideId);
    if (i===-1) return null;
    const tour=liveTours[i];
    trip=schedule(home,tour.name,tour.stops.map(id=>liveBuildings[buildingIndex.get(id)]),loops[i][5].map(trace));
    if(trip.stops[0].distance<15) trip.approach=shortApproach(guideId,home,true);
  }
  cache.set(key,trip);
  return trip;
}
