// Small visual sidesteps at crossings. Never move a socket's map position,
// feed a sidestep back into routing, or displace a booked seat or handoff.
const limit=.68,space=.69;
const clamp=(n,min,max)=>Math.min(max,Math.max(min,n));
const wrap=r=>Math.atan2(Math.sin(r),Math.cos(r));

export function spaceWalkers(people,focus,driver,venue,dt) {
  const list=[];
  for(const p of people) {
    p.sidestepped=null;
    if(Math.hypot(p.x-focus.x,p.y-focus.y)>55) {p.clearance=null;continue;}
    const locked=!!(p.social?.presentation || p.seat || p.encounter || venue(p.id));
    if(locked) p.clearance=null;
    const pos=p.social?.presentation || p;
    list.push({p,locked,x:pos.x,y:pos.y});
  }
  list.sort((a,b)=>a.p.id===b.p.id?0:a.p.id<b.p.id?-1:1);
  const offset=(a,x,y)=>{
    if(a.locked) return;
    const dx=a.x+x-a.p.x,dy=a.y+y-a.p.y;
    const scale=Math.min(1,limit/(Math.hypot(dx,dy)||1));
    a.x=a.p.x+dx*scale;a.y=a.p.y+dy*scale;
  };
  // Keep moving in the same passing lane throughout a near head-on crossing.
  // Use one stable side for people walking in identical directions too.
  for(let round=0;round<3;round++) {
    let touched=false;
    for(let i=0;i<list.length;i++) for(let j=i+1;j<list.length;j++) {
      const a=list[i],b=list[j];
      const x=a.x-b.x,y=a.y-b.y;
      if(a.locked && b.locked || x*x+y*y>1.75) continue;
      let nx=x,ny=y,dist=Math.hypot(x,y);
      const headOn=(a.p.walking||b.p.walking) && Math.abs(wrap(a.p.yaw-b.p.yaw))>2.38;
      if(headOn || dist<.001) {
        const heading=a.p.walking?a.p.yaw:b.p.yaw;
        nx=Math.cos(heading);ny=Math.sin(heading);
        const lateral=x*nx+y*ny;
        const f=clamp((1.28-dist)/.57,0,1);
        if(Math.abs(lateral)>=space*f) continue;
        const sign=a.p.clearance||b.p.clearance ?
          Math.sign(((a.p.clearance?.x||0)-(b.p.clearance?.x||0))*nx+
                    ((a.p.clearance?.y||0)-(b.p.clearance?.y||0))*ny) : Math.sign(lateral);
        nx*=sign||1;ny*=sign||1;
        dist=space*(1-f)+lateral*(sign||1);
      } else {
        if(dist>=space) continue;
        nx/=dist;ny/=dist;
      }
      const step=(space-dist)/(a.locked||b.locked?1:2);
      offset(a,nx*step,ny*step);offset(b,-nx*step,-ny*step);touched=true;
    }
    if(!touched) break;
  }
  for(const {p,locked,x,y} of list) {
    if(locked) continue;
    const previous=p.clearance;
    const f=1-Math.exp(-Math.max(0,dt)/.115);
    const target=Math.hypot(x-p.x,y-p.y);
    const approach=target>.03 ? .72 : f;
    const u=(previous?.x||0)*(1-approach)+(x-p.x)*approach;
    const v=(previous?.y||0)*(1-approach)+(y-p.y)*approach;
    if(Math.hypot(u,v)<.007) {p.clearance=null;continue;}
    const px=p.x+u,py=p.y+v;
    if(!driver.clear(px,py) || Math.abs(driver.ground(px,py)-driver.ground(p.x,p.y))>.38) {
      p.clearance=null;continue;
    }
    p.clearance={x:u,y:v};
    p.sidestepped={x:px,y:py,h:driver.ground(px,py),yaw:p.yaw};
  }
}
