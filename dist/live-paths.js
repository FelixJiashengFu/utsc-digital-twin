// Pure, deterministic trip clock shared by the room server and the browser.
// No map downloads, mutable cursors or wall-clock reads are needed to replay it.
import { vertices, rows, loops } from './live-trails.js?v=551a6b60f8';
import { sampleWalk } from './escort-path.js?v=551a6b60f8';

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

function schedule(home,name,buildings,paths) {
  const origin=[home.x,home.y,0];
  paths[0].unshift(origin);
  paths.at(-1).push(origin);
  const stops=[];
  let duration=gather, length=0;
  const legs=paths.map((points,i)=>{
    const path=sampleWalk(points), start=duration, from=length;
    duration+=path.length/speed;
    length+=path.length;
    const at=duration;
    if (buildings[i]) {
      const {id,en,zh,note}=buildings[i];
      duration+=dwell;
      stops.push({id,at,until:duration,distance:length,name:{en,zh},note});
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

// Resolve only known IDs before caching, bounding the cache to 3 tours and
// 3 × 45 individual trips. Building trips retrace the outward path on return.
export function makeTrip(guideId,destinationId) {
  const home=homePose(guideId);
  if (!home || typeof destinationId!=='string' || destinationId.length>32) return null;
  const key=guideId+'/'+destinationId;
  if (cache.has(key)) return cache.get(key);
  const index=buildingIndex.get(destinationId);
  let trip;
  if (index!==undefined) {
    const b=liveBuildings[index], path=trace(rows[index].at(-1));
    trip=schedule(home,{en:b.en,zh:b.zh},[b],[path,path.slice().reverse()]);
  } else {
    const i=liveTours.findIndex(t=>t.id===destinationId && t.guide===guideId);
    if (i===-1) return null;
    const tour=liveTours[i];
    trip=schedule(home,tour.name,tour.stops.map(id=>liveBuildings[buildingIndex.get(id)]),loops[i][5].map(trace));
  }
  cache.set(key,trip);
  return trip;
}
