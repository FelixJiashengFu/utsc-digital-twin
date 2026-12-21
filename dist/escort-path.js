// Outdoor walks use the same network and timing model as the walking tool.
// Campus paths sometimes run through opaque 3D footprints even without an
// indoor tag. Keep their two outside approaches, but never join them through a wall.
import { WalkNet, INDOOR, TUNNEL, STEPS, ROAD, BRIDGE } from './routing.js?v=2c6a2237b5';

const cache = new WeakMap();
const clearance = .8; // metres, for a life-size walking character
const clamp = (v, low, high) => Math.max(low, Math.min(high, v));

// Extra height above the ordinary terrain + 0.4 m footpath. Only bridge
// ribbons in world.js span depressions; interpolating WalkNet elevations
// across a long regular segment would leave the walker floating in the air.
export function walkSurface(data, terrain, styles, network) {
  const spans = [];
  for (const road of data.roads) {
    if (!road[2]) continue;
    const width = road[1] / 20; // half-width in metres
    const cls = data.roadClasses?.[road[0]];
    const lift = styles?.[cls]?.lift ?? ({link:.31, secondary:.33, tertiary:.34})[cls] ?? .4;
    const points = [];
    let x=0, y=0, total=0;
    for (let i=3; i<road.length; i+=2) {
      x+=road[i]; y+=road[i+1];
      if (points.length) total+=Math.hypot(road[i],road[i+1])/10;
      points.push([x/10,y/10,total]);
    }
    if (!total) continue;
    const lo = terrain.height(...points[0]), hi = terrain.height(...points.at(-1));
    const slope = (hi-lo)/total;
    for (let i=1; i<points.length; i++) {
      const [a,b,s] = points[i-1], [c,d,end] = points[i];
      if (end > s) spans.push({a,b,dx:c-a,dy:d-b,len:end-s,width,slope,
        base:lo + s*slope + .6 + lift - .4});
    }
  }
  const net = network || (data.walk && new WalkNet(data,terrain));
  return (x,y) => {
    let best = Infinity, deck;
    for (const {a,b,dx,dy,len,width,slope,base} of spans) {
      const along = ((x-a)*dx + (y-b)*dy)/len;
      if (along < -1e-6 || along > len+1e-6) continue;
      const lateral = Math.abs((x-a)*dy - (y-b)*dx)/len;
      if (lateral <= width && lateral < best) {
        best = lateral;
        deck = base + slope*along;
      }
    }
    if (deck === undefined) return 0;
    // A trail can pass under a different road's bridge.
    const path = net?.snap(x,y,.25);
    if (path && !(net.edges[path.e].flags & BRIDGE) && best > 1e-5) return 0;
    return Math.max(0,deck-terrain.height(x,y));
  };
}

function wallDistance2(x, y, ring) {
  let best = Infinity;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [ax, ay] = ring[j], dx = ring[i][0] - ax, dy = ring[i][1] - ay;
    const t = clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1), 0, 1);
    best = Math.min(best, (x - ax - t * dx) ** 2 + (y - ay - t * dy) ** 2);
  }
  return best;
}

function contains(x, y, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [ax, ay] = ring[j], [bx, by] = ring[i];
    if ((ay > y) !== (by > y) && x < ax + (bx - ax) * (y - ay) / (by - ay)) inside = !inside;
  }
  return inside;
}

function obstacles(recs) {
  const grid = new Map(), cell = v => Math.floor(v / 30);
  for (const {outer, holes = [], bbox, skip} of recs) {
    if (skip || !outer.length) continue;
    const [x0, y0, x1, y1] = bbox || [
      Math.min(...outer.map(p=>p[0])), Math.min(...outer.map(p=>p[1])),
      Math.max(...outer.map(p=>p[0])), Math.max(...outer.map(p=>p[1])),
    ];
    const box = { x0:x0-clearance, x1:x1+clearance, y0:y0-clearance, y1:y1+clearance, outer, holes };
    for (let i = cell(box.x0); i <= cell(box.x1); i++) for (let j = cell(box.y0); j <= cell(box.y1); j++) {
      const key = i * 100003 + j;
      if (!grid.has(key)) grid.set(key,[]);
      grid.get(key).push(box);
    }
  }
  return (x,y) => {
    const candidates = grid.get(cell(x) * 100003 + cell(y));
    if (!candidates) return false;
    for (const b of candidates) {
      if (x < b.x0 || x > b.x1 || y < b.y0 || y > b.y1) continue;
      if (wallDistance2(x,y,b.outer) < clearance ** 2) return true;
      if (contains(x,y,b.outer) && !b.holes.some(h => contains(x,y,h) && wallDistance2(x,y,h) >= clearance ** 2)) return true;
    }
    return false;
  };
}

// Re-encode trimmed outdoor edges in the decimetre format WalkNet consumes.
// Net and building records are immutable for the lifetime of the loaded map.
export function outdoorNet(net, recs) {
  const old = cache.get(net);
  if (old && old.recs === recs) return old.network;
  const blocked = obstacles(recs || []);
  const nodes = [], edges = [];
  let last = [0,0,0];
  const encode = (x,y,z) => [Math.round(x*10), Math.round(y*10), Math.round(z*10)];
  function node(v) {
    const index = nodes.length / 3;
    nodes.push(v[0]-last[0], v[1]-last[1], v[2]-last[2]);
    last = v;
    return index;
  }
  for (let i=0; i<net.N; i++) node(encode(net.nx[i], net.ny[i], net.nz[i]));

  function approach(e, direction) {
    const first = direction === 1 ? 0 : e.m - 1;
    if (blocked(e.xs[first], e.ys[first])) return false;
    const points = [encode(e.xs[first], e.ys[first], e.zs[first])];
    let full = true;
    for (let i=first, j=i+direction; j>=0 && j<e.m; i=j, j+=direction) {
      const x = e.xs[i], y = e.ys[i], z = e.zs[i];
      const dx = e.xs[j]-x, dy = e.ys[j]-y, dz = e.zs[j]-z;
      // Samples no more than 0.5 m apart leave >0.47 m clearance even
      // with worst-case 0.071 m rounding at a newly clipped endpoint.
      const n = Math.max(1, Math.ceil(Math.abs(e.len[i]-e.len[j]) / .5));
      let k = 1;
      while (k <= n && !blocked(x+dx*k/n, y+dy*k/n)) k++;
      const t = (k-1)/n;
      if (t > 0) points.push(encode(x+t*dx,y+t*dy,z+t*dz));
      if (k <= n) { full = false; break; }
    }
    if (points.length > 1) {
      const a = direction === 1 ? e.a : e.b;
      const edge = [a, full ? e.b : node(points.at(-1)), e.flags];
      for (let i=1; i<points.length-1; i++) {
        const p = points[i-1], q = points[i];
        edge.push(q[0]-p[0], q[1]-p[1], q[2]-p[2]);
      }
      edges.push(edge);
    }
    return full;
  }
  for (const e of net.edges) {
    if (e.flags & (INDOOR | TUNNEL)) continue;
    if (!approach(e,1)) approach(e,-1);
  }
  const network = new WalkNet({walk:{nodes, edges}}, net.T);
  cache.set(net,{recs,network});
  return network;
}

function approaches(net, place) {
  const outer = place.outer || place.target?.outer;
  if (!outer) {
    if (!Number.isFinite(place.x) || !Number.isFinite(place.y)) return [];
    const p = net.snap(place.x,place.y,60);
    // A pin has a single projection. Never snap it past blocked stairs.
    return p ? [p] : [];
  }
  // A footprint describes walls, not a door. Among similarly close approaches,
  // prefer a shorter walk and a footway over the road. No straight connectors.
  const candidates = [];
  let nearest = 60;
  for (let i=0, j=outer.length-1; i<outer.length; j=i++) {
    const [x,y] = outer[j], dx = outer[i][0]-x, dy = outer[i][1]-y;
    const n = Math.max(1, Math.ceil(Math.hypot(dx,dy) / 2));
    for (let k=0;k<n;k++) {
      const p = net.snap(x + dx*k/n, y + dy*k/n, nearest + 3);
      if (!p) continue;
      nearest = Math.min(nearest, p.d);
      candidates.push(p);
    }
  }
  return candidates.filter(p=>p.d <= nearest+3);
}

export function escortPath(net, start, destination, avoid, recs) {
  if (!start || !destination) return null;
  const outdoor = outdoorNet(net,recs);
  const starts = approaches(outdoor,start), ends = approaches(outdoor,destination);
  if (!starts.length || !ends.length) return null;
  // Compare outdoor approaches in seconds. One extra metre from the façade
  // costs 16 seconds, with a further 24 seconds for stopping on a road.
  const penalty = p => 16 * p.d + ((outdoor.edges[p.e].flags & ROAD) ? 24 : 0);
  const rank = p => penalty(p) + (Number.isFinite(start.x) && Number.isFinite(start.y)
    ? Math.hypot(p.x-start.x,p.y-start.y) : 0);
  starts.sort((a,b) => rank(a) - rank(b));
  const gap = (p, outer) => outer ? Math.sqrt(wallDistance2(p.x,p.y,outer)) : p.d;
  const startOuter = start.outer || start.target?.outer;
  const endOuter = destination.outer || destination.target?.outer;
  const failed = [];
  for (const from of starts) {
    // A different side of the same building may have a connected approach
    // when stairs are excluded. Only search each reachable component once.
    if (avoid && outdoor.edges[from.e].flags & STEPS && from.t > 0 && from.t < 1) continue;
    if (failed.some(tree => Number.isFinite(outdoor.query(tree,from).time))) continue;
    const tree = outdoor.tree(from,0,avoid ? STEPS : 0);
    let to = null, score = Infinity;
    for (const p of ends) {
      const cost = outdoor.query(tree,p).time + penalty(p);
      if (cost < score) { to = p; score = cost; }
    }
    if (!to) { failed.push(tree); continue; }
    if (startOuter && startOuter === endOuter) to = from;
    const route = outdoor.path(tree,to);
    return {...route, gap:gap(to,endOuter), startGap:gap(from,startOuter)};
  }
  return null;
}

// Arc length is horizontal, matching WalkNet.dist. Blend the heading across
// bends using a short chord but keep the feet strictly on the path polyline.
export function sampleWalk(pts) {
  if (!pts.length) throw new RangeError('An escort walk needs at least one point');
  const distances = new Float64Array(pts.length);
  for (let i=1; i<pts.length; i++) {
    const [x,y] = pts[i-1];
    distances[i] = distances[i-1] + Math.hypot(pts[i][0]-x, pts[i][1]-y);
  }
  const length = distances.at(-1);
  function point(s) {
    if (s <= 0) return pts[0];
    if (s >= length) return pts.at(-1);
    let i = 0, j = pts.length-1;
    while (j-i > 1) {
      const mid = (i+j) >> 1;
      if (distances[mid] <= s) i=mid;
      else j=mid;
    }
    const t = (s-distances[i])/(distances[j]-distances[i]);
    const a = pts[i], b = pts[j];
    return [a[0]+t*(b[0]-a[0]), a[1]+t*(b[1]-a[1]), a[2]+t*(b[2]-a[2])];
  }
  return {length, at(metres) {
    const s = clamp(metres,0,length);
    const [x,y,z] = point(s);
    const a = point(s-1.2), b = point(s+1.8);
    const yaw = length ? Math.atan2(b[0]-a[0], a[1]-b[1]) : 0;
    return {x,y,z,yaw};
  }};
}
