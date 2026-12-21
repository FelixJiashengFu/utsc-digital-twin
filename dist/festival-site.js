// Shared room and viewer coordinates, in metres east/north of the campus origin.
// Heading 0 faces south; positive pi/2 faces east. The seat origin is halfway
// across the cushion, with the feet facing towards the table.
const benches=[
  {x:-28.50,y:28.40,yaw:Math.PI/2},
  {x:-24.60,y:28.40,yaw:-Math.PI/2},
  {x:-26.55,y:26.45,yaw:Math.PI},
];
const seats=benches.flatMap(({x,y,yaw})=>[-.46,.46].map(d=>({
  x:x+d*Math.cos(yaw), y:y+d*Math.sin(yaw), yaw,
})));

export const festivalSite={
  stage:{x:-35.6,y:33.55,yaw:0,lift:.64,artist:{x:-35.6,y:32.55,yaw:0}},
  dance:{x:-35.6,y:27.35,yaw:Math.PI},
  coffee:{
    x:-26.6,y:33.55,yaw:0,
    barista:{x:-26.6,y:33.83,yaw:0},
    customer:{x:-26.6,y:32.37,yaw:Math.PI},
  },
  benches,seats,seatHeight:.47,
  table:{x:-26.55,y:28.40,yaw:0},
  photo:{
    x:-46.2,y:30.15,yaw:0,halfWidth:3.48,
    rows:[{y:29,lift:0},{y:30.15,lift:.26},{y:31.3,lift:.52}],
    // 16:9 landscape portrait. Both camera elevations are relative to the
    // lowest step. Stagger rows by half a person's width to keep faces clear.
    camera:{x:-46.2,y:21.6,z:2.55,targetZ:1.91,fov:38},
  },
  // On the existing path from (-31.9, 14) to (-47.2, 23.8).
  arch:{x:-41.98614485202799,y:20.46040650652773,yaw:Math.atan2(-15.3,-9.8)},
};

// The paved apron bridges small grade changes. Ease back to the adjacent
// walkways over the outer metre, including the path to the race arch.
export const festivalApron={west:-41.5,east:-22.7,south:21.9,north:36.6};
// Chamfer the two southern corners to follow the diverging campus paths.
export function festivalEdges(y) {
  const {west,east,south}=festivalApron;
  return [Math.max(west,west+2.3-(y-south)),Math.min(east,-27.55+.675*(y-south))];
}

export function festivalPhotoBase(terrain) {
  const {x,y}=festivalSite.photo;
  return terrain.worldY(x,-y)+.525;
}

export function festivalPaving(terrain,x,y) {
  const {south,north}=festivalApron;
  const [west,east]=festivalEdges(y);
  const pavement=terrain.worldY(x,-y)+.4;
  if(x<festivalApron.west) {
    const t=Math.min(x+51.4,-41.5-x,y-27.85,34.9-y,.42)/.42;
    if(t<=0) return pavement;
    return pavement*(1-t)+(festivalPhotoBase(terrain)-.016)*t;
  }
  const t=Math.min(x-west,east-x,y-south,north-y,.8)/.8;
  if(t<=0) return pavement;
  const level=terrain.worldY(festivalSite.dance.x,-festivalSite.dance.y)+.58;
  return pavement*(1-t)+level*t;
}

export function festivalGround(terrain,x,y) {
  const p=festivalSite.photo;
  if(Math.abs(x-p.x)<=4.23 && y>=p.y-1.725 && y<=p.y+2.15) {
    const row=p.rows[y<p.y-.575 ? 0 : y<p.y+.575 ? 1 : 2];
    return festivalPhotoBase(terrain)+row.lift;
  }
  return festivalPaving(terrain,x,y);
}
