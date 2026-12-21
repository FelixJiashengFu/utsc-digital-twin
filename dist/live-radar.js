import { decodeLine } from './world.js?v=775537e84d';
import { escortPath } from './escort-path.js?v=775537e84d';
import { festivalSite, festivalApron, festivalEdges } from './festival-site.js?v=775537e84d';
import { guideAsset } from './guide-actors.js?v=775537e84d';
import { stampStops } from './trail-book.js?v=775537e84d';
import { stamps } from './stamp-art.js?v=775537e84d';

const symbols={
  map:'m2 5 7-2 6 2 7-2v16l-7 2-6-2-7 2zM9 3v16M15 5v16',
  close:'M6 6l12 12M18 6 6 18', minus:'M5 12h14', plus:'M5 12h14M12 5v14',
  fit:'M4 9V4h5m6 0h5v5M4 15v5h5m6 0h5v-5',
  locate:'M4 12a8 8 0 1 1 16 0 8 8 0 0 1-16 0M12 2v4m0 12v4M2 12h4m12 0h4M10 12a2 2 0 1 0 4 0 2 2 0 0 0-4 0',
  search:'M3 10a7 7 0 1 1 14 0 7 7 0 0 1-14 0m12 5 6 6',
  concert:'M8 17V5l12-2v12M8 9l12-2M8 17a3 3 0 1 1-6 0 3 3 0 0 1 6 0m12-2a3 3 0 1 1-6 0 3 3 0 0 1 6 0',
  photo:'M3 7h4l2-3h6l2 3h4v13H3zM8 13a4 4 0 1 1 8 0 4 4 0 0 1-8 0',
  coffee:'M3 8h13v6a5 5 0 0 1-5 5H8a5 5 0 0 1-5-5zM16 9h2a3 3 0 0 1 0 6h-2M6 3v2m4-2v2m4-2v2M3 22h15',
  run:'M4 22V3m0 1c6-5 10 4 16-1v11c-6 5-10-4-16 1',
  bench:'M5 12V5h14v7M3 12h18v4H3zM6 16v4m12-4v4M5 9h14',
  arrow:'m9 5 7 7-7 7',
  ...stamps,
};
const activities=[
  ['concert',festivalSite.stage,'Lawn concert','草坪音乐会'],
  ['coffee',festivalSite.coffee,'Ravine Coffee','草坪咖啡吧'],
  ['bench',festivalSite.table,'Bench chat','长椅会客区'],
  ['run',festivalSite.arch,'Alumni run','校友欢乐跑'],
  ['photo',festivalSite.photo,'Group photo','枫叶合影台'],
  ...stampStops.map(s=>[s.id,{x:s.x,y:s.y,virtual:true},s.en,s.zh]),
];
const words={
  en:{title:'Live campus map',you:'You',all:'All',guest:'Visitors',ai:'AI',event:'Activities',
    fit:'Show everyone',locate:'Find me',plus:'Zoom in',minus:'Zoom out',close:'Close map',
    map:'Campus map. Arrow keys to pan, plus and minus to zoom. Home shows everyone.',
    search:'Find people or activities',meet:'Meet up',follow:'Follow',stop:'Unfollow',
    view:'View activity',near:'Nearby',straight:'straight line',walk:'walk',min:'min',
    guestOne:'Visitor',festival:'Festival lawn',group:'At this spot',reset:'Show all',
    empty:'No matching people or activities.',hint:'Select a marker or a name'},
  zh:{title:'校园实时地图',you:'我',all:'全部',guest:'访客',ai:'AI',event:'活动',
    fit:'查看全员',locate:'回到我的位置',plus:'放大',minus:'缩小',close:'关闭地图',
    map:'校园地图。方向键平移，加减键缩放，Home 键查看全员。',
    search:'搜索名字或活动',meet:'去会合',follow:'跟随',stop:'停止跟随',
    view:'查看活动',near:'附近',straight:'直线',walk:'步行约',min:'分钟',
    guestOne:'访客',festival:'艺术节草坪',group:'此处的人和活动',reset:'查看全部',
    empty:'未找到匹配的人或活动。',hint:'选择地图标记或列表中的名字'},
};
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const distance=(p,q)=>Math.hypot(p.x-q.x,p.y-q.y);
const metres=d=>d<1000 ? Math.round(d)+' m' : (d/1000).toFixed(1)+' km';
function el(tag,cls='',text=''){
  const node=document.createElement(tag);
  if(cls) node.className='radar-'+cls;
  node.textContent=text;
  return node;
}
function icon(type){
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
  const path=document.createElementNS(svg.namespaceURI,'path');
  svg.setAttribute('viewBox','0 0 24 24');
  svg.setAttribute('aria-hidden','true');
  path.setAttribute('d',symbols[type]);
  svg.append(path);
  return svg;
}
function button(cls,fn,symbol){
  const b=el('button',cls);
  b.type='button';
  b.onclick=fn;
  if(symbol) b.append(icon(symbol));
  return b;
}
function nameButton(b,name){
  b.title=name;
  b.setAttribute('aria-label',name);
}

// The map is drawn in campus metres. Decode the viewer's local survey once,
// then paint only visible outlines when the viewport moves or changes scale.
function campusMap(data,buildings) {
  const layers=[],names=new Map();
  function shape(rings,style,outline,width=0,label=null) {
    const path=new Path2D();
    let left=Infinity,right=-Infinity,top=-Infinity,bottom=Infinity;
    for(const points of rings){
      for(const [i,[x,y]] of points.entries()){
        if(!i) path.moveTo(x,y); else path.lineTo(x,y);
        left=Math.min(left,x);right=Math.max(right,x);
        top=Math.max(top,y);bottom=Math.min(bottom,y);
      }
      if(!width) path.closePath();
    }
    const item={path,style,outline,width,left,right,top,bottom};
    layers.push(item);
    if(label?.code){
      const area=(right-left)*(top-bottom);
      if(!(names.get(label.code)?.area>=area)){
        names.set(label.code,{...label,x:(left+right)/2,y:(bottom+top)/2,area});
      }
    }
  }
  for(const [type,fill] of Object.entries({park:'#154040',grass:'#194747',wood:'#153e3e',
    garden:'#21524b',pitch:'#24544e',plaza:'#284858',parking:'#24394a',water:'#184f77'})){
    for(const rings of data.areas[type]||[]) shape(rings.map(r=>decodeLine(r)),fill);
  }
  for(const line of data.water) shape([decodeLine(line,1)],null,'#1b567b',line[0]/10);
  for(const road of data.roads){
    const type=data.roadClasses[road[0]];
    const foot=type==='path'||type==='steps'||type==='trail';
    shape([decodeLine(road,3)],null,foot?'#557881':'#355162',road[1]/10);
  }
  for(const rec of buildings.recs){
    if(rec.skip) continue;
    const info=data.info[rec.info];
    shape([rec.outer,...rec.holes],info?'#314f6a':'#253e53',info?'#5b7d98':'#304f62',0,info);
  }
  const {south,north}=festivalApron;
  const apron=[south,south+2.3,south+7.2,north];
  const rim=side=>apron.map(y=>[festivalEdges(y)[side],y]);
  shape([[...rim(0),...rim(1).reverse()]],'#415453','#9b926a');
  shape([[[-51.4,27.85],[-41.5,27.85],[-41.5,34.9],[-51.4,34.9]]],'#415453','#9b926a');
  for(const [p,w,d] of [[festivalSite.stage,8.8,3.44],[festivalSite.coffee,3.72,1.55],[festivalSite.photo,8.46,3.88]]){
    const {x,y}=p;
    shape([[[x-w/2,y-d/2],[x+w/2,y-d/2],[x+w/2,y+d/2],[x-w/2,y+d/2]]],'#826337','#ffcd80');
  }
  const labels=[...names.values()].sort((a,b)=>b.area-a.area);
  const roads=data.labels.filter(p=>p.t==='road');
  return function draw(ctx,camera,project,w,h,lang){
    const k=camera.scale, dx=w/2/k,dy=h/2/k;
    ctx.fillStyle='#142f40';
    ctx.fillRect(0,0,w,h);
    ctx.save();
    ctx.translate(w/2,h/2);
    ctx.scale(k,-k);
    ctx.translate(-camera.x,-camera.y);
    ctx.lineCap=ctx.lineJoin='round';
    for(const p of layers){
      if(p.left>camera.x+dx+p.width || p.right<camera.x-dx-p.width ||
         p.bottom>camera.y+dy+p.width || p.top<camera.y-dy-p.width) continue;
      if(p.style){
        ctx.fillStyle=p.style;
        ctx.fill(p.path,'evenodd');
      }
      if(p.outline){
        ctx.strokeStyle=p.outline;
        ctx.lineWidth=Math.max(p.width,(p.style?1:.78)/k);
        ctx.stroke(p.path);
      }
    }
    ctx.restore();
    ctx.textAlign='center';
    ctx.textBaseline='middle';
    ctx.lineWidth=3;
    ctx.strokeStyle='#152f45cc';
    const blocks=[];
    for(const item of labels){
      const {x,y}=project(item);
      if(x<13||x>w-13||y<10||y>h-10) continue;
      const size=Math.sqrt(item.area)*k;
      if(size<12) continue;
      const detail=size>94 && y<h-36;
      const label=item[lang]||item.en;
      const half=detail?Math.min(87,label.length*(lang==='zh'?6:3.4)):15;
      if(blocks.some(b=>Math.abs(b.x-x)<b.half+half+8&&Math.abs(b.y-y)<32)) continue;
      blocks.push({x,y,half});
      ctx.font='700 13px system-ui';
      ctx.fillStyle='#e4f2ff';
      ctx.strokeText(item.code,x,y);
      ctx.fillText(item.code,x,y);
      if(detail) {
        ctx.font='500 11px system-ui';
        ctx.fillStyle='#bfd8e8';
        ctx.strokeText(label,x,y+16,172);
        ctx.fillText(label,x,y+16,172);
      }
    }
    ctx.font='500 11px system-ui';
    ctx.fillStyle='#a1b9ca';
    for(const item of roads){
      const {x,y}=project(item);
      if(item.s*k<170 || x<32||x>w-32||y<24||y>h-24) continue;
      if(blocks.some(b=>Math.abs(x-b.x)<b.half+65&&Math.abs(y-b.y)<48)) continue;
      const text=item[lang]||item.en;
      ctx.save();
      ctx.translate(x,y);
      ctx.rotate(Math.atan(Math.tan(-item.a)));
      ctx.strokeText(text,0,0,132);
      ctx.fillText(text,0,0,132);
      ctx.restore();
      blocks.push({x,y,half:65});
    }
  };
}

export function createLiveRadar({state,data,buildings,net,players,people,meet,activity,closePanels,
  follow,following=()=>null,activityFor=()=>null}) {
  const dialog=el('dialog');
  dialog.id='liveRadar';
  const header=el('header','head'), title=el('h2'),stats=el('span','stats');
  title.id='liveRadarTitle';
  dialog.setAttribute('aria-labelledby',title.id);
  const closeBtn=button('close',close,'close');
  header.append(icon('map'),title,stats,closeBtn);
  const main=el('section','main'), map=el('div','map');
  map.tabIndex=0;
  map.setAttribute('role','group');
  const base=el('canvas'), overlay=el('canvas'), markers=el('div','pins');
  const bar=el('div','scale'), north=el('div','north','N');
  north.setAttribute('aria-hidden','true');
  const controls=el('div','controls'), tools={};
  for(const [name,action] of Object.entries({plus:()=>zoom(1.5),minus:()=>zoom(1/1.5),
    locate:()=>{camera.x=self.x;camera.y=self.y;camera.scale=Math.max(4,camera.scale);paint(true);},
    fit:()=>fit([self,...items])})){
    tools[name]=button(name,action,name);
    controls.append(tools[name]);
  }
  const mine=el('div','self'), heading=el('i');
  mine.append(heading,el('span'));
  map.append(base,overlay,markers,mine,bar,north,controls);
  const detail=el('div','detail'), detailText=el('div','text');
  const selectedName=el('strong'), routeInfo=el('small');
  detailText.append(selectedName,routeInfo);
  const actions=el('div','actions');
  const followBtn=button('follow',()=>dispatch('follow')), meetBtn=button('meet',()=>dispatch('meet'));
  const eventBtn=button('event',()=>dispatch('event'));
  actions.append(followBtn,meetBtn,eventBtn);
  detail.append(detailText,actions);
  main.append(map,detail);

  const side=el('aside','side'), field=el('div','search'), search=el('input');
  search.type='search';
  search.autocomplete='off';
  search.spellcheck=false;
  field.append(icon('search'),search);
  const filters=el('div','filters'), categories={};
  for(const k of ['all','guest','ai','event']){
    categories[k]=button('tab',()=>filter(k));
    filters.append(categories[k]);
  }
  const grouped=el('div','grouped'), back=button('back',()=>filter('all'));
  grouped.append(el('strong'),back);
  const list=el('div','list');
  side.append(field,filters,grouped,list);
  dialog.append(header,main,side);
  document.body.append(dialog);

  const camera={x:0,y:0,scale:1};
  const [x0,y0,x1,y1]=data.bounds;
  const rows=new Map(), pins=new Map(), pointers=new Map();
  let drawBase,width=0,height=0,self,items=[],shown=[],selected,scope='all',cluster,wordsNow;
  let lastUpdate=0,nextRoute=0,route,lang,detailKey,gesture,firstGuest;
  const project=p=>({x:width/2+(p.x-camera.x)*camera.scale,y:height/2+(camera.y-p.y)*camera.scale});
  const normalize=s=>s.normalize('NFKC').trim().toLowerCase();
  function translate(){
    lang=state.lang;
    wordsNow=words[lang]||words.en;
    const t=wordsNow;
    nameButton(closeBtn,t.close);
    for(const k in tools) nameButton(tools[k],t[k]);
    for(const k in categories) categories[k].textContent=t[k];
    mine.lastChild.textContent=t.you;
    map.setAttribute('aria-label',t.map);
    title.textContent=t.title;
    back.textContent=t.reset;
    grouped.firstChild.textContent=t.group;
    search.placeholder=t.search;
    search.setAttribute('aria-label',t.search);
    meetBtn.textContent=t.meet;
    eventBtn.textContent=t.view;
    detailKey=null;
    rows.clear();pins.clear();list.replaceChildren();markers.replaceChildren();
  }
  function collect(){
    const t=wordsNow;
    const venues=new Map(activities.map(([kind,p,en,zh])=>[kind,{
      key:'event:'+kind,kind,type:'event',name:lang==='zh'?zh:en,alias:en+' '+zh,
      caption:p.virtual?(lang==='zh'?'校园集章':'Stamp walk'):t.festival,...p,
    }]));
    const guests=[],cast=[];
    for(const [type,source,out] of [['guest',players,guests],['ai',people,cast]]){
      for(const p of source.values()){
        if(p.id===self.id || !Number.isFinite(p.x) || !Number.isFinite(p.y)) continue;
        const current=activityFor(p.id);
        const caption=venues.get(current)?.name || p.role?.[lang] || p.role?.en || t.guestOne;
        out.push({key:type+':'+p.id,id:p.id,type,name:p.name,avatar:p.avatar||p.id,color:p.color,
          caption,kind:venues.has(current)?current:null,x:p.x,y:p.y});
      }
    }
    // Start with the nearest visitor, then keep the list still as they move.
    if(!firstGuest && guests.length) firstGuest=guests.reduce((a,b)=>distance(self,a)<=distance(self,b)?a:b).id;
    const first=guests.findIndex(p=>p.id===firstGuest);
    if(first>0) guests.unshift(...guests.splice(first,1));
    const summary=guests.length+1+' '+(guests.length?t.guest:t.guestOne)+'  ·  '+cast.length+' AI';
    if(stats.textContent!==summary) stats.textContent=summary;
    items=[...guests,...venues.values(),...cast];
    const query=normalize(search.value).replace(/^@/,'');
    shown=items.filter(p=>(scope==='all'||p.type===scope)&&(!cluster||cluster.has(p.key))&&
      normalize(p.name+' '+p.caption+' '+(p.alias||'')).includes(query));
    if(!shown.some(p=>p.key===selected)){
      selected=shown[0]?.key;
      route=null;
      nextRoute=0;
    }
  }
  function badge(item){
    const b=el('span','badge');
    b.dataset.type=item.type;
    if(item.type==='event') b.append(icon(item.kind));
    else {
      if(/^#[a-f0-9]{6}$/i.test(item.color)) b.style.setProperty('--tint',item.color);
      if(/^[a-z0-9_-]+$/i.test(item.avatar)){
        const img=el('img');
        img.alt='';
        img.src=guideAsset(item.avatar,'webp');
        b.append(img);
      }
    }
    return b;
  }
  function renderList(){
    const keys=new Set(shown.map(p=>p.key));
    for(const [key,b] of rows) if(!keys.has(key)){
      rows.delete(key);b.remove();
    }
    if(!shown.length){
      list.replaceChildren(el('p','empty',wordsNow.empty));
      return;
    }
    list.querySelector('.radar-empty')?.remove();
    shown.forEach((item,i)=>{
      let b=rows.get(item.key);
      if(!b){
        b=button('row',e=>choose(item.key,true,e?.detail===0));
        b.dataset.key=item.key;
        const text=el('span','text');
        text.append(el('strong','',item.name),el('small'));
        b.append(badge(item),text,el('span','distance'),icon('arrow'));
        rows.set(item.key,b);
      }
      if(list.children[i]!==b) list.insertBefore(b,list.children[i]||null);
      const caption=(item.type==='ai'?'AI · ':'')+item.caption;
      if(b.children[1].lastChild.textContent!==caption) b.children[1].lastChild.textContent=caption;
      const gap=metres(distance(item,self));
      if(b.children[2].textContent!==gap) b.children[2].textContent=gap;
      b.setAttribute('aria-pressed',String(item.key===selected));
    });
  }
  function filter(kind,ids){
    scope=kind;cluster=ids;
    for(const k in categories) categories[k].setAttribute('aria-pressed',String(k===kind));
    filters.hidden=!!cluster;grouped.hidden=!cluster;
    list.scrollTop=0;
    collect();
    renderList();
    fit(cluster||kind==='event' ? shown : [self,...shown]);
  }
  search.oninput=()=>filter(scope);
  search.onkeydown=e=>{
    if(e.isComposing || !shown.length) return;
    if(e.key==='ArrowDown') {
      e.preventDefault();
      rows.get(shown[0].key).focus();
    } else if(e.key==='Enter') {
      e.preventDefault();
      choose(selected,true,true);
    }
  };
  list.onkeydown=e=>{
    const row=e.target.closest('.radar-row');
    if(!row || !['Home','End','ArrowUp','ArrowDown'].includes(e.key)) return;
    const index=shown.findIndex(p=>p.key===row.dataset.key);
    const next=e.key==='Home'?0:e.key==='End'?shown.length-1:index+(e.key==='ArrowUp'?-1:1);
    e.preventDefault();
    rows.get(shown[clamp(next,0,shown.length-1)].key).focus();
  };
  const target=()=>shown.find(p=>p.key===selected);
  function choose(key,reframe=true,focusAction=false){
    selected=key;route=null;nextRoute=0;
    renderList();
    const row=rows.get(key);
    if(row) {
      const delta=row.getBoundingClientRect().top-list.getBoundingClientRect().top;
      if(delta<0 || delta+row.offsetHeight>list.clientHeight) list.scrollTop+=delta-(list.clientHeight-row.offsetHeight)/2;
    }
    if(reframe) fit([self,target()]);
    else paint();
    if(focusAction) (meetBtn.hidden?eventBtn:meetBtn).focus({preventScroll:true});
  }
  function dispatch(type){
    const p=target();
    if(!p) return;
    close();
    if(type==='follow') follow(p.id);
    else if(type==='meet') meet(p.id);
    else activity(p.kind);
  }
  function selection(p,now){
    const t=wordsNow;
    if(detailKey!==p?.key){
      detailKey=p?.key;
      detail.querySelector('.radar-badge')?.remove();
      if(p) detail.prepend(badge(p));
      selectedName.textContent=p?.name||t.hint;
      if(!p) routeInfo.textContent='';
    }
    actions.hidden=!p;
    actions.classList.toggle('radar-venue',!!p?.kind && p.type!=='event');
    if(!p) return;
    const event=p.type==='event', current=following();
    followBtn.hidden=event || !follow;
    meetBtn.hidden=event;
    eventBtn.hidden=!p.kind;
    const locked=current===p.id||current==='ai-'+p.id;
    followBtn.textContent=locked?t.stop:t.follow;
    followBtn.setAttribute('aria-pressed',String(locked));
    const d=distance(self,p);
    if(now>=nextRoute || route?.key!==p.key){
      // A route is a visual estimate. Dashed ends link off-path avatars to
      // their nearest outdoor path; short distances only need a bearing.
      const path=d>22 ? escortPath(net,self,p,!!state.walk?.avoid,buildings.recs) : null;
      route={key:p.key,path};
      nextRoute=now+1100;
    }
    const path=route.path;
    let info=metres(d)+' · '+(d<12?t.near:t.straight);
    if(path){
      const gaps=path.startGap+path.gap;
      const minutes=Math.max(1,Math.ceil((path.time+gaps/1.3)/60));
      info=metres(path.dist+gaps)+' · '+(lang==='zh'?t.walk+' '+minutes+' '+t.min:minutes+' '+t.min+' '+t.walk);
    }
    routeInfo.textContent=info;
  }

  function drawPins(ctx){
    const origin=project(self);
    const onscreen=q=>q.x>=0&&q.x<=width&&q.y>=0&&q.y<=height;
    mine.hidden=!onscreen(origin);
    mine.style.left=origin.x+'px';
    mine.style.top=origin.y+'px';
    heading.style.transform='rotate('+(-(self.yaw||0))+'rad)';
    const occupied=mine.hidden?[]:[origin];
    // City-scale crowds collapse to one marker. The selected pin and the
    // viewer stay distinct even when two people have exactly the same pose.
    const groups=[];
    for(const item of shown){
      const p=project(item);
      if(!onscreen(p)) continue;
      const active=item.key===selected;
      const pile=!active && groups.find(g=>!g.active&&distance(g,p)<45);
      if(!pile) groups.push({...p,active,members:[item]});
      else {
        pile.members.push(item);
        pile.x+=(p.x-pile.x)/pile.members.length;
        pile.y+=(p.y-pile.y)/pile.members.length;
      }
    }
    groups.sort((a,b)=>Number(b.active)-Number(a.active));
    const live=new Set();
    for(const g of groups){
      const many=g.members.length>1, first=g.members[0];
      const ids=g.members.map(p=>p.key);
      const key=ids.join('|');
      live.add(key);
      let pin=pins.get(key);
      if(!pin){
        pin=button('pin',e=>{
          if(!many) choose(first.key,false,e?.detail===0);
          else {
            search.value='';
            filter('all',new Set(ids));
            rows.get(first.key)?.focus({preventScroll:true});
          }
        });
        pin.dataset.key=key;
        const label=g.members.map(p=>p.name).join(' · ');
        nameButton(pin,label);
        if(many){
          pin.classList.add('radar-stack');
          pin.textContent=ids.length;
        }else{
          pin.append(badge(first),el('span','callout',first.name));
        }
        pins.set(key,pin);
        markers.append(pin);
      }
      pin.setAttribute('aria-pressed',String(g.active));
      let p;
      for(let k=0;k<25;k++){
        const angle=(k-1)*Math.PI/4, r=k?46*Math.ceil(k/8):0;
        p={x:clamp(g.x+r*Math.cos(angle),22,width-22),y:clamp(g.y+r*Math.sin(angle),22,height-22)};
        if(p.x>width-62 && p.y>height-206) continue;
        if(occupied.every(pt=>distance(pt,p)>41)) break;
      }
      if(distance(p,g)>4){
        ctx.beginPath();ctx.moveTo(g.x,g.y);ctx.lineTo(p.x,p.y);
        ctx.lineWidth=1.6;ctx.strokeStyle='#b2deee';ctx.stroke();
      }
      occupied.push(p);
      pin.style.left=p.x+'px';pin.style.top=p.y+'px';
      pin.classList.toggle('radar-low',p.y<58);
      pin.style.setProperty('--shift',clamp(p.x,75,width-75)-p.x+'px');
    }
    for(const [key,pin] of pins) if(!live.has(key)){
      pins.delete(key);pin.remove();
    }
  }
  function paint(changed=false){
    if(!dialog.open || !width || !height) return;
    camera.x=clamp(camera.x,x0,x1);camera.y=clamp(camera.y,y0,y1);
    const now=performance.now(),p=target();
    selection(p,now);
    if(changed) {
      drawBase(base.getContext('2d'),camera,project,width,height,lang);
      const step=[.5,1,2,5,10,20,50,100,200,500,1000].filter(n=>n*camera.scale<=95).pop()||.5;
      bar.textContent=metres(step);
      bar.style.width=Math.round(step*camera.scale)+'px';
    }
    const ctx=overlay.getContext('2d');
    ctx.clearRect(0,0,width,height);
    if(p){
      const draw=(points,dashed)=>{
        ctx.beginPath();
        for(const v of points){
          const {x,y}=project(v);
          ctx.lineTo(x,y);
        }
        ctx.setLineDash(dashed?[3,6]:[]);
        ctx.lineWidth=dashed?2.4:4;
        ctx.strokeStyle='#83efdb';
        ctx.stroke();
        ctx.setLineDash([]);
      };
      ctx.lineJoin=ctx.lineCap='round';
      const line=route.path?.pts.map(([x,y])=>({x,y}));
      if(line?.length){
        draw([self,line[0]],true);
        draw(line,false);
        draw([line.at(-1),p],true);
      } else draw([self,p],true);
    }
    drawPins(ctx);
  }
  function setZoom(next,x=width/2,y=height/2){
    const k=clamp(next,Math.min(width/(x1-x0),height/(y1-y0)),28);
    const delta=1/camera.scale-1/k;
    camera.x+=(x-width/2)*delta;
    camera.y-=(y-height/2)*delta;
    camera.scale=k;
  }
  function zoom(by,x,y){
    setZoom(camera.scale*by,x,y);paint(true);
  }
  function fit(entries){
    const xs=entries.map(p=>p.x), ys=entries.map(p=>p.y);
    if(!entries.length) return paint(true);
    const dx=Math.max(...xs)-Math.min(...xs), dy=Math.max(...ys)-Math.min(...ys);
    camera.x=Math.min(...xs)+dx/2;camera.y=Math.min(...ys)+dy/2;
    camera.scale=clamp(Math.min(Math.max(width-154,80)/(dx+4),Math.max(height-128,70)/(dy+4)),.04,24);
    camera.x+=18/camera.scale;
    paint(true);
  }
  function resize(){
    if(!dialog.open) return;
    width=map.clientWidth;height=map.clientHeight;
    const dpr=Math.min(devicePixelRatio||1,2);
    for(const canvas of [base,overlay]){
      canvas.width=Math.round(width*dpr);canvas.height=Math.round(height*dpr);
      canvas.getContext('2d').setTransform(dpr,0,0,dpr,0,0);
    }
    paint(true);
  }
  new ResizeObserver(resize).observe(map);
  map.addEventListener('wheel',e=>{
    if(e.ctrlKey||e.metaKey) return;
    e.preventDefault();
    const box=map.getBoundingClientRect();
    zoom(Math.exp(-clamp(e.deltaY,-200,200)*.003),e.clientX-box.left,e.clientY-box.top);
  },{passive:false});
  function touch(){
    const [a,b=a]=pointers.values(),box=map.getBoundingClientRect();
    return a?{x:(a.x+b.x)/2-box.left,y:(a.y+b.y)/2-box.top,d:distance(a,b)}:null;
  }
  map.onpointerdown=e=>{
    if(e.button!==0 || e.target.closest('button')) return;
    map.focus({preventScroll:true});
    map.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
    gesture=touch();
    map.classList.add('radar-moving');
  };
  map.onpointermove=e=>{
    if(!pointers.has(e.pointerId)) return;
    pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
    const next=touch();
    camera.x-=(next.x-gesture.x)/camera.scale;
    camera.y+=(next.y-gesture.y)/camera.scale;
    if(gesture.d>0 && next.d>0) setZoom(camera.scale*next.d/gesture.d,next.x,next.y);
    gesture=next;
    paint(true);
  };
  map.onlostpointercapture=e=>{
    pointers.delete(e.pointerId);
    gesture=touch();
    map.classList.toggle('radar-moving',pointers.size>0);
  };
  map.onkeydown=e=>{
    if(e.altKey||e.ctrlKey||e.metaKey) return;
    const step=60/camera.scale;
    switch(e.key){
      case 'ArrowLeft': camera.x-=step;break;
      case 'ArrowRight': camera.x+=step;break;
      case 'ArrowDown': camera.y-=step;break;
      case 'ArrowUp': camera.y+=step;break;
      case '+': case '=': zoom(1.5);break;
      case '-': zoom(1/1.5);break;
      case 'Home': fit([self,...items]);break;
      default:return;
    }
    e.preventDefault();paint(true);
  };

  function open(player){
    if(!player || dialog.open) return;
    closePanels();
    self=player;
    translate();
    drawBase ||= campusMap(data,buildings);
    search.value='';
    scope='all';cluster=null;
    collect();
    for(const k in categories) categories[k].setAttribute('aria-pressed',String(k===scope));
    filters.hidden=false;grouped.hidden=true;
    renderList();
    dialog.showModal();
    resize();
    fit([self,...items.filter(p=>p.type==='event'||p.key===selected)]);
    map.focus({preventScroll:true});
  }
  function update(player,now=performance.now()){
    if(!dialog.open) return;
    if(!player) return close();
    if(now-lastUpdate<125) return;
    lastUpdate=now;self=player;
    const changed=lang!==state.lang;
    if(changed) translate();
    collect();
    renderList();
    paint(changed);
  }
  function close(){
    if(dialog.open) dialog.close();
    pointers.clear();rows.clear();pins.clear();
    if(width) overlay.getContext('2d').clearRect(0,0,width,height);
    list.replaceChildren();markers.replaceChildren();
    map.classList.remove('radar-moving');
    detail.querySelector('.radar-badge')?.remove();
    selectedName.textContent=routeInfo.textContent=stats.textContent=search.value='';
    items=[];shown=[];self=null;cluster=null;selected=null;route=null;detailKey=null;firstGuest=null;
    nextRoute=lastUpdate=0;
  }
  dialog.oncancel=e=>{e.preventDefault();close();};
  dialog.onclick=e=>{
    if(e.target!==dialog) return;
    const r=dialog.getBoundingClientRect();
    if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom) close();
  };
  return {open,update,close,get active(){return dialog.open;}};
}
