// Multiplayer locomotion. Network coordinates are east/north in metres.
// A character faces +Z at yaw 0; the camera looks along -Z at yaw 0.
import * as THREE from 'three';
import { escortPath, sampleWalk, walkSurface } from './escort-path.js?v=775537e84d';
import { ROAD_STYLE } from './world.js?v=775537e84d';
import { ribbon } from './walk.js?v=775537e84d';

const clamp = THREE.MathUtils.clamp;
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const ease = (dt,s) => 1 - Math.exp(-dt/s);
const movement = new Set(['KeyW','KeyS','KeyA','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight']);
const typing = el => el?.closest?.('input,textarea,select,[contenteditable],[role="textbox"],dialog');
const separation = (a,b) => Math.hypot(a.x-b.x,a.y-b.y);
const valid = p => Number.isFinite(p?.x) && Number.isFinite(p?.y);

export function visitorControls({camera,controls,scene,terrain,trees,buildings,sky,net,data,canvas,stick,fixtures=[],
  surface = walkSurface(data,terrain,ROAD_STYLE,net), avoid = () => false}) {
  const [west,south,east,north] = data.bounds;
  const keys = new Set(), thumb = stick.querySelector('i');
  const light = new THREE.PointLight(0xfff2df,16,14,1.5);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const ground = (x,y) => terrain.worldY(x,-y) + .4 + surface(x,y);
  let saved, session, self, target, route, routeMark, drag, touch, recovery, greeting;
  let activity=null, cut=false, orbit=0, pitchDelta=0;
  let view='behind', heading=0, pitch=.31, zoom=1, lookTime=0, refresh=0;
  let sx=0, sy=0, vx=0, vy=0;

  // Probe the torso as well as the feet: a tall façade can be slightly
  // above the terrain mesh. A small radius keeps shoulders out of walls.
  function clear(x,y) {
    if (x<west+.4 || y<south+.4 || x>east-.4 || y>north-.4) return false;
    if (fixtures.some(p=>(x-p.x)**2+(y-p.y)**2 < (p.r+.19)**2)) return false;
    const h = ground(x,y);
    const solid = (a,b) => buildings.at(a,h+.45,-b)>=0 || buildings.at(a,h+1.45,-b)>=0;
    return !solid(x,y) && !solid(x+.29,y) && !solid(x-.29,y) && !solid(x,y+.29) && !solid(x,y-.29);
  }
  function canStep(x,y,a,b) {
    return clear(a,b) && Math.abs(ground(a,b)-ground(x,y)) < .9;
  }
  // A server-issued meeting offset may land across a wall from a visitor.
  // Only at spawn/meet, find the closest clear side, then walk back out at
  // normal speed. A blocked spawn must never trap someone inside the mesh.
  function escapePoint(player) {
    if (clear(player.x,player.y)) return null;
    for (let radius=.25;radius<=7;radius+=.25) {
      for (let i=0;i<24;i++) {
        const angle=player.yaw+Math.PI*i/12;
        const x=player.x+Math.sin(angle)*radius, y=player.y-Math.cos(angle)*radius;
        if (clear(x,y)) return {x,y};
      }
    }
    return null;
  }
  function clearLink(a,b) {
    const n = Math.max(1,Math.ceil(separation(a,b)/.18));
    let x=a.x, y=a.y;
    for (let i=1;i<=n;i++) {
      const u=a.x+(b.x-a.x)*i/n, v=a.y+(b.y-a.y)*i/n;
      if (!canStep(x,y,u,v)) return false;
      x=u; y=v;
    }
    return true;
  }

  function clearRoute() {
    route=null;
    if (!routeMark) return;
    scene.remove(routeMark);
    for (const mesh of routeMark.children) {
      mesh.material.dispose();
      mesh.geometry.dispose();
    }
    routeMark=null;
  }
  function cancelNavigation() {
    greeting=null;
    clearRoute();
    target=null;
    refresh=0;
  }
  function release() {
    keys.clear();
    for (const [el,pointer] of [[stick,touch],[canvas,drag?.id]]) {
      if (pointer!=null && el.hasPointerCapture(pointer)) el.releasePointerCapture(pointer);
    }
    touch=null; drag=null;
    sx=sy=vx=vy=0;
    thumb.style.translate='';
  }
  function stop() {
    cancelNavigation();
    release();
    if (self) self.walking=false;
  }

  function mark(points) {
    routeMark = new THREE.Group();
    routeMark.name = 'Visitor destination';
    const material = new THREE.MeshBasicMaterial({
      color:0x47f6e0, depthWrite:false, transparent:true, opacity:.86,
      side:THREE.DoubleSide, toneMapped:false, polygonOffset:true, polygonOffsetFactor:-1, polygonOffsetUnits:-1,
    });
    const trail = new THREE.Mesh(ribbon(points,.2,terrain,.44,null,surface),material);
    trail.renderOrder=42;
    const [x,y]=points.at(-1);
    const ring = new THREE.Mesh(new THREE.RingGeometry(.29,.42,32),material.clone());
    ring.rotation.x=-Math.PI/2;
    ring.position.set(x,ground(x,y)+.055,-y);
    ring.renderOrder=43;
    routeMark.add(trail,ring);
    scene.add(routeMark);
  }

  // Never snap the visitor to a remote point. Short off-path connectors
  // have to be traversable on foot, at the same capped speed as the route.
  function plan(player,goal,following) {
    const start=[player.x,player.y,terrain.height(player.x,player.y)];
    const pts=[start];
    const skipStairs=typeof avoid==='function'?avoid():avoid;
    const bypass = !skipStairs && valid(goal) && separation(player,goal)<9 && clearLink(player,goal);
    if (!bypass) {
      const path = escortPath(net,player,goal,skipStairs,buildings.recs);
      if (!path) return false;
      const [x,y]=path.pts[0];
      if (!clearLink(player,{x,y})) return false;
      pts.push(...path.pts);
    }
    if (valid(goal)) {
      const [x,y]=pts.at(-1);
      if (!bypass && !clearLink({x,y},goal)) return false;
      pts.push([goal.x,goal.y,terrain.height(goal.x,goal.y)]);
    }
    const sample=sampleWalk(pts);
    clearRoute();
    route={sample,at:0,x:goal.x,y:goal.y};
    if (!following && sample.length>.12) mark(pts);
    return true;
  }
  function follow(player,other) {
    stop();
    if (!saved || recovery || !valid(other) || !other.id || other.id===player.id) return false;
    if (separation(player,other)>1.7 && !plan(player,other,true)) return false;
    target=other;
    lookTime=0;
    return true;
  }
  function joinTour(person) {
    stop();
    recovery=null;
    target=person;
    lookTime=0;
    view='behind'; pitch=.34; zoom=1.28;
    self.x=person.x; self.y=person.y;
    self.yaw=person.yaw; self.lift=surface(self.x,self.y);
    heading=wrap(Math.PI-self.yaw);
    cameraFrame(self,0,true);
  }
  function tap(e) {
    if (recovery) return;
    const ray=controls.rayAt(e.clientX,e.clientY);
    const hit=controls.cast(ray.origin,ray.direction);
    if (!hit) return;
    stop();
    const goal=hit.rec ? {outer:hit.rec.outer} : {x:hit.point.x,y:-hit.point.z};
    if (plan(self,goal,false)) lookTime=0;
  }
  function walkToBuilding(goal) {
    if (!saved || recovery || (!goal?.outer && !valid(goal))) return false;
    stop();
    if (!plan(self,goal,false)) return false;
    lookTime=0;
    route.building=true;
    return true;
  }
  function joystick(e) {
    if (touch!==e.pointerId) return;
    const box=stick.getBoundingClientRect();
    const x=e.clientX-box.left-box.width/2, y=e.clientY-box.top-box.height/2;
    const radius=Math.max(1,(box.width-thumb.offsetWidth)/2);
    const d=Math.hypot(x,y), fraction=clamp(d/radius,0,1);
    const amount=clamp((fraction-.12)/.88,0,1)/(d||1);
    sx=x*amount; sy=-y*amount;
    const scale=radius*fraction/(d||1);
    thumb.style.translate=(x*scale)+'px '+(y*scale)+'px';
    if (amount>0) cancelNavigation();
  }
  function events() {
    const on=(el,name,fn,extra={})=>el.addEventListener(name,fn,{signal:session.signal,...extra});
    on(window,'keydown',e=>{
      if (e.isComposing || e.ctrlKey || e.metaKey || e.altKey || typing(e.target)) return;
      if (movement.has(e.code)) {
        if (activity) activity.release();
        cancelNavigation();
        e.preventDefault();
      } else if (!['ShiftLeft','ShiftRight','KeyQ','KeyE'].includes(e.code)) return;
      greeting=null;
      keys.add(e.code);
    });
    on(window,'keyup',e=>keys.delete(e.code));
    on(window,'blur',release);
    on(document,'visibilitychange',()=>{ if (document.hidden) release(); });
    on(document,'focusin',e=>{ if (typing(e.target)) release(); });
    on(stick,'pointerdown',e=>{
      if (touch!=null || e.button!==0) return;
      if (activity) activity.release();
      greeting=null;
      e.preventDefault();
      touch=e.pointerId;
      stick.setPointerCapture(touch);
      joystick(e);
    });
    on(stick,'pointermove',joystick);
    const endStick=e=>{
      if (e.pointerId!==touch) return;
      touch=null;
      sx=sy=0;
      thumb.style.translate='';
    };
    for (const event of ['pointerup','pointercancel','lostpointercapture']) on(stick,event,endStick);

    on(canvas,'pointerdown',e=>{
      if (drag || (e.button!==0 && e.button!==2)) return;
      greeting=null;
      drag={id:e.pointerId,x:e.clientX,y:e.clientY,start:performance.now(),moved:false};
      canvas.setPointerCapture(e.pointerId);
    });
    on(canvas,'pointermove',e=>{
      if (e.pointerId!==drag?.id) return;
      const dx=e.clientX-drag.x, dy=e.clientY-drag.y;
      if (!drag.moved && Math.hypot(dx,dy)<5) return;
      drag.moved=true;
      drag.x=e.clientX; drag.y=e.clientY;
      if(activity) {
        orbit=wrap(orbit+dx*.0055);
        pitchDelta=clamp(pitchDelta+dy*.004,-.3,1.05);
        return;
      }
      heading=wrap(heading+dx*.0055);
      pitch=clamp(pitch+dy*.004,.11,1.42);
      lookTime=2.2;
    });
    on(canvas,'pointerup',e=>{
      if (e.pointerId!==drag?.id) return;
      if (!activity && !drag.moved && e.button===0 && performance.now()-drag.start<500 &&
          Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<6 && touch==null) tap(e);
      drag=null;
    });
    for (const event of ['pointercancel','lostpointercapture']) {
      on(canvas,event,e=>{if (e.pointerId===drag?.id) drag=null;});
    }
    on(canvas,'wheel',e=>{
      if (e.ctrlKey || e.metaKey) return;
      greeting=null;
      e.preventDefault();
      zoom=clamp(zoom*Math.exp(e.deltaY*(e.deltaMode ? .03 : .001)),.78,1.9);
    },{passive:false});
  }

  // Follow moving visitors with a short gap. Replan only after the target
  // has moved, and approach their real location rather than their graph snap.
  function navigate(player,dt) {
    if (target) {
      if (!valid(target)) { cancelNavigation(); return; }
      const gap=separation(player,target);
      refresh-=dt;
      if (gap<=1.55 || (!route && gap<=1.85)) {
        clearRoute();
        if (gap>.1) face(player,target.x-player.x,target.y-player.y,dt);
        return;
      }
      if (!route || (refresh<=0 && separation(route,target)>.58)) {
        if (!plan(player,target,true)) { cancelNavigation(); return; }
        refresh=.42;
      }
    }
    if (!route) return;
    const remaining=route.sample.length-route.at;
    const speed=target ? clamp((remaining-1.25)*1.45,1.2,4.7) : 1.82;
    const stopAt=target ? 1.5 : 0;
    let step=Math.min(dt*speed,Math.max(0,remaining-stopAt));
    while (step>1e-6) {
      const s=Math.min(.16,step);
      const p=route.sample.at(route.at+s);
      if (!canStep(player.x,player.y,p.x,p.y)) { cancelNavigation(); return; }
      player.x=p.x; player.y=p.y;
      route.at+=s;
      step-=s;
    }
    if (route.sample.length-route.at<=stopAt+.001) clearRoute();
  }
  function face(player,dx,dy,dt) {
    player.yaw=wrap(player.yaw+wrap(Math.atan2(dx,-dy)-player.yaw)*ease(dt,.085));
  }
  function move(player,dt) {
    const axis=(a,b)=>Number(keys.has(a)||keys.has(b));
    const forward=sy+axis('KeyW','ArrowUp')-axis('KeyS','ArrowDown');
    const right=sx+axis('KeyD','ArrowRight')-axis('KeyA','ArrowLeft');
    const turning=Number(keys.has('KeyE'))-Number(keys.has('KeyQ'));
    if (turning) { heading=wrap(heading+turning*2.35*dt); lookTime=2.2; }
    lookTime=Math.max(0,lookTime-dt);
    const x=player.x, y=player.y;
    const auto=!!(route || target);
    if (target?.onTour) {
      player.x=target.x; player.y=target.y;
      player.yaw=wrap(player.yaw+wrap(target.yaw-player.yaw)*ease(dt,.16));
    } else if (recovery) {
      const fraction=Math.min(1,1.75*dt/(separation(player,recovery)||1));
      player.x+=(recovery.x-player.x)*fraction;
      player.y+=(recovery.y-player.y)*fraction;
      if (fraction===1) recovery=null;
    } else if (auto) {
      vx=vy=0;
      navigate(player,dt);
    } else {
      const speed=(keys.has('ShiftLeft')||keys.has('ShiftRight') ? 4.55 : 1.75)/Math.max(1,Math.hypot(forward,right));
      const s=Math.sin(heading), c=Math.cos(heading), k=ease(dt,.085);
      vx+=((s*forward+c*right)*speed-vx)*k;
      vy+=((c*forward-s*right)*speed-vy)*k;
      const n=Math.max(1,Math.ceil(Math.hypot(vx,vy)*dt/.16));
      for (let i=0;i<n;i++) {
        const a=player.x+vx*dt/n, b=player.y+vy*dt/n;
        if (canStep(player.x,player.y,a,b)) { player.x=a; player.y=b; }
        else if (canStep(player.x,player.y,a,player.y)) player.x=a;
        else if (canStep(player.x,player.y,player.x,b)) player.y=b;
      }
    }
    const length=Math.hypot(player.x-x,player.y-y);
    player.distance+=length;
    player.walking=length>dt*.035;
    if (player.walking && !target?.onTour) face(player,player.x-x,player.y-y,dt);
    if (auto && !drag && !lookTime) heading=wrap(Math.PI-player.yaw);
    player.lift=surface(player.x,player.y);
  }

  function setView(next) {
    if (!['behind','front','overhead'].includes(next)) return;
    greeting=null;
    view=next;
    orbit=pitchDelta=0;
    pitch=next==='overhead' ? 1.17 : next==='front' ? .2 : .31;
    if (self) heading=wrap(Math.PI-self.yaw);
    zoom=1;
    lookTime=0;
  }

  // Frame both visitors across the screen. Prefer the side with a clear
  // sightline to both bodies and a deeper background behind their heads.
  // Evaluate possible angles only when a greeting begins or the viewport changes.
  function pairFrame(a,b) {
    const x=(a.x+b.x)/2, y=(a.y+b.y)/2, gap=separation(a,b);
    const ha=ground(a.x,a.y)+1.02, hb=ground(b.x,b.y)+1.02, h=(ha+hb)/2;
    const span=2*Math.tan(camera.fov*Math.PI/360);
    const occupancy=camera.aspect<.9 ? .72 : camera.aspect<1.3 ? .59 : .46;
    const dist=Math.max(innerHeight<480?8.4:5.85, (gap+1.18)/(span*camera.aspect),
      gap/(span*camera.aspect*occupancy), (3.5+Math.abs(ha-hb))/span);
    const side=Math.atan2(a.y-b.y,b.x-a.x);
    let best = Infinity, framing;
    for (const offset of [0,Math.PI,-.24,.24,Math.PI-.24,Math.PI+.24]) {
      const yaw=wrap(side+offset), dx=Math.sin(yaw), dy=Math.cos(yaw);
      let depth=0;
      while (depth<22 && buildings.at(x+dx*depth,h+.65,-y-dy*depth)<0) depth+=1;
      let tilt=.29;
      for (;tilt<1.48;tilt+=.095) {
        const run=dist*Math.cos(tilt), cx=x-dx*run, cy=y-dy*run, ch=h+dist*Math.sin(tilt);
        const visible=(p,eye)=>{
          for (let t=.24/dist;t<1+.22/dist;t+=.24/dist) {
            const u=p.x+(cx-p.x)*t, v=p.y+(cy-p.y)*t, w=eye+(ch-eye)*t;
            if (buildings.at(u,w,-v)>=0 || terrain.worldY(u,-v)+.45>w) return false;
          }
          return true;
        };
        if (visible(a,ha) && visible(b,hb)) break;
      }
      const score=tilt*34-depth*.34+Math.abs(Math.sin(offset))*7+.12*Math.abs(wrap(yaw-controls.yaw));
      if (score<best) { best=score; framing={x,y,h,yaw,dist,tilt,aspect:camera.aspect}; }
    }
    return framing;
  }
  function greet(other) {
    if (!other) { greeting=null; return; }
    if (activity) return;
    if (!saved || !self || !valid(other) || other===self || other.id===self.id || separation(self,other)>5 ||
        self.walking || other.walking || keys.size || touch!=null || drag || route || target || recovery) return;
    const pose=p=>({x:p.x,y:p.y,yaw:p.yaw});
    greeting={other,local:pose(self),remote:pose(other),frame:pairFrame(self,other)};
    cameraFrame(self,0,true);
  }
  function cameraFrame(player,dt,immediate=false) {
    if (greeting) {
      const {other,local,remote,frame}=greeting;
      const moved=(p,start)=>!valid(p) || p.walking || separation(p,start)>.01 || Math.abs(wrap(p.yaw-start.yaw))>.01;
      if (moved(player,local) || moved(other,remote)) greeting=null;
      else if (frame.aspect!==camera.aspect) greeting.frame=pairFrame(player,other);
    }
    // Frame a stamp exhibit and the front of the group during its stop.
    // A manual drag immediately hands the lens back to the visitor.
    const stop=target?.sight;
    const exhibit=stop && !drag && !lookTime && view==='behind' ? {
      x:stop.x*.53+stop.landmark.x*.47,y:stop.y*.53+stop.landmark.y*.47,
      h:ground(stop.x,stop.y)+1.27,yaw:Math.PI-stop.yaw+(camera.aspect<.8 ? .27 : .39),tilt:.32,
      dist:Math.max(8.9,7.38/camera.aspect),
    }:null;
    const frame=activity?.frame || exhibit || (!drag && player.reactionFrame);
    const pair=frame ? {...frame, yaw:wrap(frame.yaw+orbit+(view==='front'?Math.PI:0)),
      tilt:view==='overhead'?1.12:clamp(frame.tilt+pitchDelta,.08,1.45),
      dist:frame.dist*zoom*(view==='overhead'?1.55:1)} : greeting?.frame;
    const c=controls, high=!pair && view==='overhead', snap=immediate||reduced.matches;
    const dist=pair?.dist ?? (high ? 25 : innerHeight<480 ? 8.6 : camera.aspect<.8 ? 7 : 5.95)*zoom;
    // See across the file of walkers instead of lining up every head on
    // the same screen pixel. The manual orbit always takes precedence.
    const group=!exhibit && (target?.onTour || target?.role) && !high && !lookTime && !drag;
    const oblique=group ? (camera.aspect<.8 ? .61 : .98) : 0;
    const direction=pair?.yaw ?? wrap(heading+oblique+(view==='front' ? Math.PI : 0));
    const h=pair?.h ?? terrain.worldY(player.x,-player.y)+player.lift+(high ? .75 : 1.31);
    c.target.set(pair?.x ?? player.x,snap ? h : c.target.y+(h-c.target.y)*ease(dt,.085),-(pair?.y ?? player.y));
    if (group) {
      const leader=target.leader || target;
      const weight=Math.min(.4,1.1/Math.max(.01,separation(leader,player)));
      c.target.x+=(leader.x-player.x)*weight;
      c.target.z-=(leader.y-player.y)*weight;
    }
    c.yaw=wrap(c.yaw+wrap(direction-c.yaw)*(snap?1:ease(dt,group||frame ? .23 : .095)));
    c.dist+=(dist-c.dist)*(snap?1:ease(dt,.16));
    // Lift the camera boom over walls and hills; ease back down after the turn.
    const dx=-Math.sin(c.yaw), dz=Math.cos(c.yaw);
    let angle=pair?.tilt ?? pitch;
    for (;angle<1.52;angle+=.095) {
      const run=Math.cos(angle), rise=Math.sin(angle);
      let blocked=false;
      for (let d=.34;d<c.dist+.34;d+=.34) {
        const x=c.target.x+dx*run*d,z=c.target.z+dz*run*d,y=c.target.y+rise*d;
        if (terrain.worldY(x,z)+.45>y || buildings.at(x,y,z)>=0) { blocked=true; break; }
      }
      if (!blocked) break;
    }
    c.pitch=clamp(Math.max(angle,c.pitch+(angle-c.pitch)*(snap?1:ease(dt,.21))),.11,1.53);
    c.apply();
    trees.cutaway.value.set(c.target.x,c.target.z,high?5:Math.min(22,c.dist+3));
    light.position.copy(camera.position).lerp(c.target,.6);
    light.position.y+=1.5;
    light.intensity=8+24*sky.night;
  }
  function perform(next) {
    if (next && next.key!==activity?.key) {
      stop();
      recovery=null;
      setView('behind');
      cut=true;
    }
    if (!next && activity) {
      if (self) heading=wrap(Math.PI-self.yaw);
      orbit=pitchDelta=0;
      view='behind'; pitch=.31;zoom=1;cut=true;
    }
    activity=next;
  }
  function teleport(player,x,y) {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    stop();
    player.x=clamp(x,west,east);
    player.y=clamp(y,south,north);
    player.lift=surface(player.x,player.y);
    player.walking=false;
    recovery=escapePoint(player);
    heading=wrap(Math.PI-player.yaw);
    if (saved) cameraFrame(player,0,true);
  }
  function enter(player) {
    if (saved) return;
    const old=controls.anim?.to || controls;
    saved={target:old.target.clone(),yaw:old.yaw,pitch:old.pitch,dist:old.dist,
      viewName:controls.viewName,enabled:controls.enabled,touch:stick.style.touchAction};
    self=player;
    self.distance ??= 0;
    self.yaw ??= Math.PI;
    self.lift=surface(self.x,self.y);
    recovery=escapePoint(self);
    setView('behind');
    controls.enabled=false;
    controls.anim=null;
    controls.mode=controls.viewName=null;
    controls.pointers.clear();
    controls.zoomPending=0;
    for (const v of [controls.rotPending,controls.panVel,controls.rotVel]) v.set(0,0);
    stick.style.touchAction='none';
    session=new AbortController();
    events();
    scene.add(light);
    cameraFrame(player,0,true);
  }
  function leave() {
    if (!saved) return;
    perform(null);
    stop();
    session.abort();
    stick.style.touchAction=saved.touch;
    scene.remove(light);
    trees.cutaway.value.set(0,0,0);
    controls.enabled=saved.enabled;
    controls.flyTo(saved,.55);
    self=saved=session=recovery=null;
  }
  function update(player,dt) {
    if (!saved || !valid(player)) return;
    self=player;
    dt=Number.isFinite(dt)?clamp(dt,0,.1):0;
    if(activity){
      orbit=wrap(orbit+(Number(keys.has('KeyE'))-Number(keys.has('KeyQ')))*2.35*dt);
    } else move(player,dt);
    cameraFrame(player,dt,cut);
    cut=false;
  }
  return {enter,update,leave,teleport,setView,follow,greet,stop,walkToBuilding,joinTour,perform,clear,ground,
    get remaining() { return route?.building ? route.sample.length-route.at : null; },
    get following() { return target?.id ?? null; }};
}
