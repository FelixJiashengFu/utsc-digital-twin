import * as THREE from 'three';
import { byId, venues, shops, isShop, address } from './venues.js?v=4e51c3abaf';
import { modelingKit, disposeVisit } from './indoor-kit.js?v=4e51c3abaf';
import { buildPlaza, plazaSize, streetDoor } from './indoor-plaza.js?v=4e51c3abaf';
import { buildShop, milkTea, teas } from './indoor-shops.js?v=4e51c3abaf';
import { buildCampusRoom, campusSizes } from './indoor-campus.js?v=4e51c3abaf';
import { buildZaks } from './indoor-zaks.js?v=4e51c3abaf';

const clamp = THREE.MathUtils.clamp;
const foodStops = [
  ['Tim Hortons', -7,-.45,0,.1], ['Pizza Pizza',0,-.45,0,.1],
  ['Pool Sides',7,-.45,0,.1], ['Booster Juice',-7,.45,Math.PI,.1],
];
const shortcut = new Set(['KeyW','KeyS','KeyA','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','KeyR','KeyE']);
const sizeOf = id => id==='plaza' ? plazaSize : campusSizes[id] ||
  (id==='zaks' ? [14,16,4.2,0,6,0,0] : [10,12,3.8,0,4,0,0]);

function createStage(v,lang,weak) {
  const scene=new THREE.Scene();
  const outside=v.id==='plaza';
  scene.background=new THREE.Color(0xadd9f5);
  scene.fog=new THREE.Fog(0xe2ecf9,38,110);
  const size=sizeOf(v.id), k=modelingKit(scene,lang,size);
  if (outside) buildPlaza(k);
  else if (v.id==='zaks') buildZaks(k);
  else if (v.code) buildCampusRoom(k,v.id);
  else buildShop(k,v.id);
  k.batch();
  const light=new THREE.DirectionalLight(0xffedcd,outside ? 2.15 : 1.68);
  const span=Math.max(size[0],size[1])*.68;
  light.position.set(.52*span,2*span,span*.8);
  light.castShadow=true;
  Object.assign(light.shadow.camera,{left:-span,right:span,top:span,bottom:-span,near:.1,far:span*4});
  light.shadow.camera.updateProjectionMatrix();
  light.shadow.mapSize.setScalar(weak?1024:2048);
  light.shadow.normalBias=.014;
  light.shadow.bias=-.00017;
  light.shadow.autoUpdate=false;
  light.shadow.needsUpdate=true;
  const fill=new THREE.DirectionalLight(0xcfe6ff,.68);
  fill.position.set(-1,.6,-.7);
  scene.add(light,fill,new THREE.HemisphereLight(0xfffbf3,0xf0dbcf,outside?1.72:2.05));
  const camera=new THREE.PerspectiveCamera(66,1,.045,150);
  scene.add(camera);
  const targets=[];
  scene.traverse(o=>{if(o.userData.door || o.userData.teaMenu) targets.push(o);});
  return {scene,camera,size,blocks:k.blocks,targets};
}

// A single modal owns the pointer and keyboard. Reuse the campus renderer
// with a separate camera, leaving map state, route and daylight untouched.
export function indoorVisits({state,renderer,weak,beforeOpen,afterClose,changeLang}) {
  const dialog=document.createElement('dialog');
  dialog.id='visit';
  dialog.innerHTML=`
    <div class="visit-look" tabindex="0"></div>
    <header class="visit-header">
      <button type="button" id="visitExit" class="btn"></button>
      <div class="visit-place">
        <select id="visitWhere"></select>
        <small></small>
      </div>
      <div class="visit-tools">
        <button type="button" id="visitReset" class="icon-btn"><svg viewBox="0 0 24 24"><path d="M4 10a8.4 8.4 0 1 1 1.6 7M4 4v6h6"/></svg></button>
        <button type="button" id="visitCopy" class="icon-btn"><svg viewBox="0 0 24 24"><path d="M10 14l4-4m-5-1 4-4a4.3 4.3 0 0 1 6 6l-4 4m0 0-4 4a4.3 4.3 0 1 1-6-6l4-4"/></svg></button>
        <button type="button" id="visitLang" class="btn"></button>
      </div>
    </header>
    <div id="visitStick"><i></i></div>
    <div class="visit-bottom">
      <div id="visitNotice" role="status" hidden></div>
      <div id="visitOptions" hidden></div>
      <div id="visitActions"></div>
      <p id="visitTip"></p>
    </div>`;
  document.body.appendChild(dialog);
  const $=s=>dialog.querySelector(s);
  const where=$('#visitWhere'), look=$('.visit-look'), stick=$('#visitStick');
  const actions=$('#visitActions'), options=$('#visitOptions'), note=$('#visitNotice');
  const keys=new Set(), joy=new THREE.Vector2(), ray=new THREE.Raycaster();
  let stage,current,dirty=false,yaw,pitch,drag,stickId,cup,flavour,noticeTimer;
  const L=(en,zh)=>state.lang==='zh'?zh:en;
  const speak=text=>{
    note.hidden=false;
    note.textContent=text;
    clearTimeout(noticeTimer);
    noticeTimer=setTimeout(()=>note.hidden=true,2600);
  };
  function clearInput() {
    drag=null; stickId=null;
    keys.clear(); joy.set(0,0);
    stick.firstChild.style.transform='';
    look.classList.remove('dragging');
  }
  function position(x,z,a,p=0) {
    if (!free(x,z)) return;
    stage.camera.position.set(x,1.59,z);
    yaw=a; pitch=p; dirty=true;
  }
  function reset() {
    clearInput();
    position(...stage.size.slice(3));
  }
  function addButton(parent,label,click,primary=false) {
    const button=document.createElement('button');
    button.className='btn'+(primary?' lead':'');
    button.textContent=label;
    button.onclick=click;
    parent.appendChild(button);
    return button;
  }
  function picker(items) {
    options.replaceChildren();
    for(const [label,action] of items) addButton(options,label,()=>{
      options.hidden=true; action(); look.focus();
    });
    options.hidden=!options.hidden;
  }
  function tea(index) {
    if (cup) {
      stage.camera.remove(cup);
      disposeVisit(cup);
      cup=null;
    }
    flavour=index;
    if(index==null) {dirty=true; return;}
    cup=new THREE.Group();
    const k=modelingKit(cup,state.lang);
    milkTea(k,0,0,0,index);
    k.batch();
    cup.traverse(o=>o.castShadow=false);
    stage.camera.add(cup);
    if (current.id==='coco') speak(L(...teas[index]));
    dirty=true;
  }
  function drawUI() {
    const id=current.id;
    dialog.dataset.room=id;
    dialog.setAttribute('aria-label',current[state.lang]);
    const hint=L('WASD to walk · Drag to look','WASD 移动 · 拖动环视');
    const mobile=matchMedia('(pointer:coarse)').matches;
    const tip=mobile ? L('Joystick to walk · Swipe to look','摇杆移动 · 滑动环视') : hint;
    look.setAttribute('aria-label',tip);
    $('#visitTip').textContent=tip;
    $('#visitExit').textContent='← '+L('Map','地图');
    where.setAttribute('aria-label',L('Choose a place','切换场景'));
    where.replaceChildren(...venues.map(v=>new Option((v.code?v.code+' · ':'')+v[state.lang],v.id)));
    where.value=id;
    const subtitle=current.code && current.code!=='AQ' ? L('UTSC','校园室内') : address(current);
    $('.visit-place small').textContent=subtitle+' · '+L('Illustration','示意场景');
    $('#visitLang').textContent=L('中文','EN');
    for(const [btn,title] of [[$('#visitReset'),L('Return to entrance (R)','回到入口 (R)')],[$('#visitCopy'),L('Copy room link','复制场景链接')]]) {
      btn.title=title; btn.setAttribute('aria-label',title);
    }
    actions.replaceChildren();
    options.hidden=true;
    if(id==='plaza') {
      addButton(actions,L('Choose a shop','选择店铺'),()=>picker(shops.map(s=>[s[state.lang],()=>open(s.id)])),true);
      addButton(actions,L('Sports Centre','体育馆'),()=>open('atrium'));
      $('#visitTip').textContent=L('Tap a storefront · ','点店面进入 · ')+tip;
    } else if(isShop(id)) {
      addButton(actions,L('Step outside','走出店门'),()=>open('plaza',id));
      if(id==='coco') {
        $('#visitTip').textContent=L('Tap the menu · ','点菜单选饮品 · ')+tip;
        addButton(actions,L('Virtual tea','虚拟饮品'),()=>{
          const items=teas.map(([en,zh],i)=>[L(en,zh),()=>tea(i)]);
          if(cup) items.push([L('Put away','收起饮品'),()=>tea(null)]);
          picker(items);
        },true);
      } else addButton(actions,L('Visit CoCo','去 CoCo'),()=>open('coco'),true);
    } else if(current.code==='AQ') {
      if(id==='atrium') addButton(actions,L('Counters','看档口'),()=>picker(foodStops.map(([name,...coords])=>[name,()=>position(...coords)])),true);
      for(const v of venues.filter(v=>v.code==='AQ' && v!==current))
        addButton(actions,v.id==='atrium'?L('Food court','美食区'):v.id==='court'?L('Court','篮球馆'):L('Pool','泳池'),()=>open(v.id));
      addButton(actions,L('Shops','沿街店铺'),()=>open('plaza'));
    } else {
      addButton(actions,L('Sports Centre','体育馆'),()=>open('atrium'));
      addButton(actions,L('Visit CoCo','去 CoCo'),()=>open('coco'),true);
    }
  }
  function open(id,from,stop) {
    const v=byId.get(id);
    if (!v) return;
    const next=createStage(v,state.lang,weak);
    if(!dialog.open) {
      beforeOpen();
      document.body.classList.add('indoors-active');
      dialog.showModal();
    }
    if(stage) disposeVisit(stage.scene);
    stage=next; current=v;
    cup=null;
    if(flavour!=null) tea(flavour);
    note.hidden=true;
    reset();
    if (id==='plaza' && isShop(from)) {
      const shop=byId.get(from), [x,z]=streetDoor(shop);
      position(x+(shop.side?3:0),z+(shop.side?0:3),shop.side?Math.PI/2:0,.17);
    }
    if (id==='atrium' && stop) {
      const kiosk=foodStops.find(([name])=>stop.startsWith(name));
      if(kiosk) position(...kiosk.slice(1));
    }
    const url=new URL(location.href);
    if(url.searchParams.has('room')) {
      url.searchParams.set('room',id);
      url.searchParams.set('lang',state.lang);
      history.replaceState(null,'',url);
    }
    drawUI();
    look.focus();
  }
  function close(restore=true) {
    if(!dialog.open) return;
    clearInput();
    dialog.close();
    document.body.classList.remove('indoors-active');
    disposeVisit(stage.scene);
    stage=null; cup=null; flavour=null;
    afterClose(restore?current:null);
    current=null;
  }
  where.onchange=()=>open(where.value);
  $('#visitExit').onclick=()=>close();
  $('#visitReset').onclick=()=>{options.hidden=true; reset(); look.focus();};
  $('#visitLang').onclick=()=>{
    const {x,z}=stage.camera.position, a=yaw,p=pitch;
    changeLang();
    open(current.id); position(x,z,a,p);
  };
  $('#visitCopy').onclick=async()=>{
    const link=location.origin+location.pathname+'?lang='+state.lang+'&room='+current.id;
    try {await navigator.clipboard.writeText(link); speak(L('Room link copied','已复制场景链接'));}
    catch {window.prompt(L('Copy this link','复制此链接'),link);}
  };
  dialog.oncancel=e=>{
    e.preventDefault();
    if(!options.hidden) options.hidden=true; else close();
  };
  dialog.onkeydown=e=>{
    if(e.metaKey || e.ctrlKey || e.altKey || e.target===where || !shortcut.has(e.code)) return;
    e.preventDefault();
    if(e.code==='KeyR') reset();
    else if(e.code==='KeyE' && !e.repeat) {
      if(current.id==='plaza') tap(innerWidth/2,innerHeight/2);
      else if(current.id==='coco') actions.lastChild.click();
    } else keys.add(e.code);
  };
  dialog.onkeyup=e=>keys.delete(e.code);
  addEventListener('blur',clearInput);
  addEventListener('resize',()=>dirty=true);
  look.onpointerdown=e=>{
    if(drag || e.button!==0) return;
    if(!options.hidden) { options.hidden=true;return; }
    look.setPointerCapture(e.pointerId);
    look.classList.add('dragging');
    drag={id:e.pointerId,x:e.clientX,y:e.clientY,yaw,pitch,moved:false};
    look.focus();
  };
  look.onpointermove=e=>{
    if(!drag || drag.id!==e.pointerId) return;
    const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
    if(Math.hypot(dx,dy)>5) drag.moved=true;
    yaw=drag.yaw-dx*.005;
    pitch=clamp(drag.pitch-dy*.005,-1.25,1.25);
    dirty=true;
  };
  look.onlostpointercapture=()=>{drag=null;look.classList.remove('dragging');};
  look.onpointerup=e=>{
    if(drag?.id===e.pointerId && !drag.moved && stage.targets.length) tap(e.clientX,e.clientY);
  };
  function tap(x,y) {
    // A tap can follow a reset or room change before the next animation frame.
    if(dirty) update(0);
    ray.setFromCamera({x:2*x/innerWidth-1,y:1-2*y/innerHeight},stage.camera);
    const hit=ray.intersectObjects(stage.targets,false)[0];
    if(hit?.object.userData.teaMenu) tea(Math.min(teas.length-1,Math.floor(hit.uv.x*teas.length)));
    else if(hit) open(hit.object.userData.door);
  }
  stick.onpointerdown=e=>{
    if(stickId!=null) return;
    stick.setPointerCapture(stickId=e.pointerId);
    stick.onpointermove(e);
  };
  stick.onpointermove=e=>{
    if(e.pointerId!==stickId) return;
    const r=stick.getBoundingClientRect(),range=r.width*.31;
    joy.set(e.clientX-r.x-r.width/2,e.clientY-r.y-r.height/2).divideScalar(range).clampLength(0,1);
    stick.firstChild.style.transform='translate('+joy.x*range+'px,'+joy.y*range+'px)';
  };
  stick.onlostpointercapture=()=>{joy.set(0,0);stickId=null;stick.firstChild.style.transform='';};

  function free(x,z) {
    const [w,d]=stage.size, r=current.id==='plaza' ? .59 : .28;
    return Math.abs(x)<w/2-r && Math.abs(z)<d/2-r &&
      !stage.blocks.some(([l,b,h,t])=>x>l-r && x<h+r && z>b-r && z<t+r);
  }
  function update(dt) {
    if(!stage) return false;
    const {camera,scene}=stage, p=camera.position;
    const dx=joy.x+Number(keys.has('KeyD'))-Number(keys.has('KeyA'));
    const dz=joy.y+Number(keys.has('KeyS')||keys.has('ArrowDown'))-Number(keys.has('KeyW')||keys.has('ArrowUp'));
    const turn=Number(keys.has('ArrowLeft'))-Number(keys.has('ArrowRight'));
    yaw+=turn*dt*1.75;
    if(dx || dz || turn) {
      const speed=current.id==='plaza'||stage.size[0]>20?3.75:2.3;
      const step=dt*speed/Math.max(1,Math.hypot(dx,dz));
      const x=p.x+(dx*Math.cos(yaw)+dz*Math.sin(yaw))*step;
      const z=p.z+(dz*Math.cos(yaw)-dx*Math.sin(yaw))*step;
      if(free(x,p.z)) p.x=x;
      if(free(p.x,z)) p.z=z;
      dirty=true;
    }
    if(!dirty) return true;
    camera.aspect=innerWidth/innerHeight;
    camera.fov=camera.aspect<1?83:66;
    camera.updateProjectionMatrix();
    camera.rotation.set(pitch,yaw,0,'YXZ');
    if(cup) {
      const half=Math.tan(camera.fov*Math.PI/360)*.54;
      cup.scale.setScalar(Math.min(.7,camera.aspect*.73));
      cup.position.set(half*camera.aspect*.69,-half*.93,-.54);
      cup.rotation.set(.07,-.14,-.11);
    }
    const tone=renderer.toneMapping;
    renderer.toneMapping=THREE.NoToneMapping;
    renderer.render(scene,camera);
    renderer.toneMapping=tone;
    dirty=false;
    return true;
  }
  return {open,close,update,get camera(){return stage?.camera;},get id(){return current?.id;}};
}
