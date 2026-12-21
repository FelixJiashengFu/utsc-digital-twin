// No renderer or model credentials required. Verify all campus approaches.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { WalkNet, INDOOR, STEPS, TUNNEL, BRIDGE } from '../src/routing.js';
import { escortPath, outdoorNet, sampleWalk, walkSurface } from '../src/escort-path.js';

const data = JSON.parse(readFileSync(new URL('../data/campus.json', import.meta.url)));
function decode(line) {
  let x=0, y=0;
  const points = [];
  for (let i=0; i<line.length; i+=2) points.push([(x+=line[i])/10,(y+=line[i+1])/10]);
  return points;
}
const recs = data.buildings.map(b=>{
  const outer = decode(b.o), xs=outer.map(p=>p[0]), ys=outer.map(p=>p[1]);
  return {info:b.i, outer, holes:(b.h||[]).map(decode), skip:!!b.skip,
    bbox:[Math.min(...xs),Math.min(...ys),Math.max(...xs),Math.max(...ys)]};
});
const named = data.info.flatMap((b,i) => b.en && b.en !== 'Shelter' ? [{...b, ...recs.find(r=>r.info===i)}] : []);
assert.equal(named.length,45);
const net = new WalkNet(data);
// Independently decode the terrain heights and sample the same triangles as
// world.js, without importing WebGL or the browser's Three.js import map.
const spec = data.terrain;
const raw = gunzipSync(readFileSync(new URL('../data/'+spec.file, import.meta.url)));
const heights = new Float32Array(spec.nx * spec.ny);
for (let i=0,v=0; i<heights.length; i++) {
  const delta=raw.readInt16LE(i*2);
  v = i%spec.nx ? v+delta : delta;
  heights[i] = spec.base+v*spec.unit;
}
const terrain = {height(x,y) {
  const fx=(x-spec.x0)/spec.dx, fy=(y-spec.y0)/spec.dx;
  const i=Math.floor(fx), j=Math.floor(fy), u=fx-i, v=fy-j, k=j*spec.nx+i;
  const a=heights[k], b=heights[k+1], c=heights[k+spec.nx], d=heights[k+spec.nx+1];
  return u>=v ? a+(b-a)*u+(d-b)*v : a+(c-a)*v+(d-c)*u;
}};
const surface=walkSurface(data,terrain,undefined,net);
assert.equal(surface(9.94,-46.99),0,'long EV route segment must follow the ground');
assert.ok(Math.abs(surface(259.53,-524.30)-4.796)<.01,'valley footbridge deck');
assert.equal(surface(270,-542),0,'off the side of the bridge');
for (const edge of net.edges) {
  if (edge.flags & BRIDGE) continue;
  for (let i=1; i<edge.m; i++) {
    const n=Math.ceil((edge.len[i]-edge.len[i-1])/.5);
    for (let j=1; j<n; j++) {
      const x=edge.xs[i-1]+(edge.xs[i]-edge.xs[i-1])*j/n;
      const y=edge.ys[i-1]+(edge.ys[i]-edge.ys[i-1])*j/n;
      assert.equal(surface(x,y),0,'ordinary paths must pass under overbridges');
    }
  }
}
const curved = walkSurface({roads:[[0,20,1,0,0,100,0,0,200],[0,20,0,0,100,200,0]]},
  {height:(x,y)=>y*.3});
assert.ok(Math.abs(curved(5,0)-1.6)<1e-6,'deck uses total polyline distance');
assert.equal(curved(5,10),0,'unflagged road');
const outside = outdoorNet(net,recs);
assert.notEqual(outside,net);
assert.equal(outdoorNet(net,recs),outside);
assert.ok(net.edges.some(e=>e.flags & INDOOR));

// Independent geometric verification. Test the entire segment, not just its
// nodes. Two disjoint 2D segments are closest at an endpoint of one of them.
const side = ([a,b],[c,d],[x,y]) => (c-a)*(y-b)-(d-b)*(x-a);
function pointDistance([x,y],[a,b],[c,d]) {
  const t = Math.max(0,Math.min(1,((x-a)*(c-a)+(y-b)*(d-b))/((c-a)**2 + (d-b)**2 || 1)));
  return Math.hypot(x-a-t*(c-a), y-b-t*(d-b));
}
let minimum = Infinity;
for (const e of outside.edges) {
  assert.equal(e.flags & (INDOOR|TUNNEL),0);
  for (let i=1; i<e.m; i++) {
    const a=[e.xs[i-1],e.ys[i-1]], b=[e.xs[i],e.ys[i]];
    const left=Math.min(a[0],b[0])-1, right=Math.max(a[0],b[0])+1;
    const bottom=Math.min(a[1],b[1])-1, top=Math.max(a[1],b[1])+1;
    for (const rec of recs) {
      if (rec.skip) continue;
      const box=rec.bbox;
      if (box[0]>right || box[2]<left || box[1]>top || box[3]<bottom) continue;
      let winding=0;
      for (const ring of [rec.outer,...rec.holes]) {
        for (let j=0,k=ring.length-1; j<ring.length; k=j++) {
          const c=ring[j],d=ring[k];
          if ((a[1]>=c[1] && a[1]<d[1] && side(c,d,a)>0) ||
              (a[1]>=d[1] && a[1]<c[1] && side(c,d,a)<0)) winding++;
          assert.ok(side(c,d,a)*side(c,d,b)>=0 || side(a,b,c)*side(a,b,d)>=0, 'crosses a building');
          minimum = Math.min(minimum,pointDistance(a,c,d),pointDistance(b,c,d),pointDistance(c,a,b),pointDistance(d,a,b));
        }
      }
      assert.equal(winding%2,0,'inside a building');
    }
  }
}
assert.ok(minimum>.47, 'wall clearance '+minimum);

let tested = 0, maximum = 0;
const starts = [data.walkStart,...named.map(b=>{
  const p=net.snapFootprint(b.outer);
  return {x:p.fx,y:p.fy,target:{outer:b.outer}};
})];
for (const start of starts) for (const dest of named) for (const avoid of [false,true]) {
  const path = escortPath(net,start,dest,avoid,recs);
  assert.ok(path,dest.en);
  assert.equal(path.flags & (INDOOR|TUNNEL|(avoid?STEPS:0)),0);
  assert.ok(Number.isFinite(path.time) && path.time >= 0);
  assert.ok(path.startGap < 45 && path.gap < 45);
  maximum = Math.max(maximum,path.gap);
  if (dest.cat==='teach') assert.ok(path.gap < 5, dest.en+' stops too far away');
  if (start.target?.outer === dest.outer) assert.equal(path.dist,0);
  const walk = sampleWalk(path.pts);
  assert.ok(Math.abs(walk.length - path.dist) < 1e-6,dest.en);
  for (const metres of [-1,walk.length*.39,walk.length+1]) {
    const p=walk.at(metres);
    assert.ok([p.x,p.y,p.z,p.yaw].every(Number.isFinite));
    if (metres<0 || metres>walk.length) {
      const end=metres<0?path.pts[0]:path.pts.at(-1);
      assert.deepEqual([p.x,p.y,p.z],end);
    }
  }
  tested++;
}

// A direct blocked shortcut, an outdoor detour ending on a stairway, and
// an isolated path. No jumping between islands or past a blocked staircase.
const mini = new WalkNet({walk:{
  nodes:[0,0,0, 200,0,0, -200,100,0, 200,0,0, 0,200,0, 50,0,0],
  edges:[[0,1,0], [0,1,INDOOR], [0,1,TUNNEL], [0,2,0], [2,3,0], [3,1,STEPS], [4,5,0]],
}});
const walls = [{outer:[[9,-2],[12,-2],[12,2],[9,2]]}];
const start = {x:0,y:0}, end = {x:20,y:0};
assert.equal(escortPath(mini,start,end,false,walls).dist,40);
assert.equal(escortPath(mini,start,end,true,walls),null);
assert.equal(escortPath(mini,start,{x:20,y:30},false,walls),null);
assert.equal(escortPath(mini,start,{x:400,y:20},false,walls),null);
assert.equal(escortPath(mini,start,end,false,[]).dist,20);
const walk = sampleWalk([[0,0,3],[4,0,6],[4,0,6],[4,-6,3]]);
assert.equal(walk.length,10);
assert.deepEqual(walk.at(2),{x:2,y:0,z:4.5,yaw:Math.PI/2});
assert.equal(walk.at(4).y,0);
assert.ok(walk.at(4).yaw>0 && walk.at(4).yaw<Math.PI/2);
assert.deepEqual(walk.at(8),{x:4,y:-4,z:4,yaw:0});
assert.deepEqual(sampleWalk([[2,3,4]]).at(5),{x:2,y:3,z:4,yaw:0});
console.log('PASS · '+tested+' outdoor walks · '+outside.edges.length+' edges · minimum wall clearance '+
  minimum.toFixed(2)+' m · maximum destination gap '+maximum.toFixed(1)+' m · stair detour and disconnected paths');
