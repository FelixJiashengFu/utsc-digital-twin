// Optional, local scenery. The room clock and every other visitor's lighting
// stay independent. Never report these decorative presets as observed weather.
import * as T from 'three';
import {guideAsset} from './guide-actors.js?v=775537e84d';
const presets=[
  {key:'spring',m:4,d:7,t:825,cn:'春日花瓣',en:'Spring petals',tint:0xffbad1},
  {key:'summer',m:6,d:14,t:1302,cn:'夏夜萤火',en:'Summer fireflies',tint:0xc9ff78},
  {key:'autumn',m:9,d:24,t:962,cn:'金秋枫叶',en:'Autumn maples',tint:0xff8735},
  {key:'winter',m:11,d:21,t:990,cn:'冬日飘雪',en:'Winter flurries',tint:0xd6efff},
];
const TAU=2*Math.PI;
const $=s=>document.querySelector(s);
const wrap=(x,width)=>x-width*Math.floor(x/width+.5);
const frac=x=>x-Math.floor(x);
const seed=n=>frac(Math.sin(n*143.316+1.3726)*8124.13);
function leafGeometry(spring) {
  const shape=new T.Shape();
  if(spring) {
    shape.moveTo(0,-.53);shape.quadraticCurveTo(-.6,-.27,-.36,.29);
    shape.quadraticCurveTo(-.27,.56,-.03,.36);shape.quadraticCurveTo(.14,.52,.3,.33);
    shape.quadraticCurveTo(.55,-.24,0,-.53);
  } else {
    const points=[[0,.54],[-.1,.31],[-.24,.38],[-.17,.04],[-.4,.21],[-.39,.07],[-.54,.04],[-.32,-.19],
      [-.35,-.3],[-.026,-.248],[-.018,-.55],[.018,-.55],[.026,-.248],[.35,-.3],[.32,-.19],[.54,.04],
      [.39,.07],[.4,.21],[.17,.04],[.24,.38],[.1,.31],[0,.54]];
    points.forEach(([x,y],i)=>i?shape.lineTo(x,y):shape.moveTo(x,y));
  }
  const geo=new T.ShapeGeometry(shape,5);
  const p=geo.getAttribute('position'),colors=[];
  for(let i=0;i<p.count;i++) {
    const x=p.getX(i),y=p.getY(i);
    p.setZ(i,Math.abs(x)*.31+y*y*.25);
    const f=.72+.27*(x>0?1:.3)+.19*y;
    colors.push(f,f,f);
  }
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geo.computeVertexNormals();
  return geo;
}
function spriteTexture(light) {
  const canvas=document.createElement('canvas');canvas.width=canvas.height=64;
  const c=canvas.getContext('2d'),color=c.createRadialGradient(32,32,0,32,32,32);
  for(const [k,v] of light?[[0,1],[.07,1],[.15,.68],[.23,.25],[.42,.1],[1,0]]:
    [[0,1],[.36,.96],[.57,.75],[.8,.18],[1,0]]) color.addColorStop(k,'rgba(255,255,255,'+v+')');
  c.fillStyle=color;c.fillRect(0,0,64,64);
  return new T.CanvasTexture(canvas);
}
function weather(config) {
  const snow=config.key==='winter',flies=config.key==='summer',petals=config.key==='spring';
  const sprite=flies || snow, count=snow?790:flies?164:petals?435:296;
  const map=sprite?spriteTexture(flies):null;
  const material=new T.MeshBasicMaterial({transparent:true,opacity:snow ? .84:.94,depthWrite:false,
    map,side:T.DoubleSide,toneMapped:false,vertexColors:!sprite,blending:flies?T.AdditiveBlending:T.NormalBlending});
  material.forceSinglePass=true;
  const geo=sprite?new T.PlaneGeometry():leafGeometry(petals);
  const cloud=new T.InstancedMesh(geo,material,count);
  cloud.name='Season · '+config.key;cloud.frustumCulled=false;cloud.renderOrder=5;
  cloud.instanceMatrix.setUsage(T.DynamicDrawUsage);
  const carrier=new T.Object3D(),col=new T.Color();
  const particles=Array.from({length:count},(_,i)=>{
    const u=i*8;
    const shade=config.key==='autumn'?[0xffbc45,0xf15320,0xd92d20,0xff9038][i%4]:
      petals?[0xffe1ec,0xfda8c8,0xffc8d8][i%3]:flies?[0xc2ff7a,0xfff480,0x65ffdf][i%3]:config.tint;
    cloud.setColorAt(i,col.setHex(shade));
    return {a:seed(u)*TAU,x:seed(u+1)*25,z:seed(u+2)*25,y:seed(u+3),w:.6+.8*seed(u+4),
      scale:(.52+seed(u+5))*(flies ? .17:snow ? .044:petals ? .095:.148),drift:.21+.25*seed(u+6)};
  });
  return {cloud,update(o,t) {
    const {camera,controls}=o;
    const center=controls.target;
    for(let i=0;i<count;i++) {
      const a=particles[i],s=a.a+t*a.w;
      const x=wrap(a.x+t*a.drift*(flies ? .12:1)+Math.sin(s*.86)*.47-center.x,25);
      const z=wrap(a.z+Math.cos(s*.65)*.73-center.z,25);
      const y=flies ? .5+a.y*2+.48*Math.sin(s*.96) : frac(a.y-t*a.w*(snow ? .094:petals ? .063:.087))*9;
      const distance=Math.hypot(x,z);
      const fade=T.MathUtils.clamp((12-distance)/2,0,1)*Math.min(1,y*2.5,(9-y)*2);
      carrier.position.set(center.x+x,center.y+y-1.09,center.z+z);
      const clear=T.MathUtils.clamp((camera.position.distanceTo(carrier.position)-1.15)/1.8,0,1);
      if(sprite) carrier.quaternion.copy(camera.quaternion);
      else carrier.rotation.set(s*.59,2.17*Math.sin(s*.65),s*.94);
      carrier.scale.setScalar(a.scale*fade*clear*(flies ? .58+.42*Math.sin(s*2.6):1));
      carrier.updateMatrix();cloud.setMatrixAt(i,carrier.matrix);
    }
    cloud.instanceMatrix.needsUpdate=true;
  },dispose(){cloud.removeFromParent();cloud.dispose();geo.dispose();material.dispose();map?.dispose();}};
}

export function seasonScenes(o,change) {
  const button=$('#daySeason'),modal=$('#seasonPanel');
  const calm=matchMedia('(prefers-reduced-motion: reduce)');
  let current,layer;
  function stop() {
    layer?.dispose();layer=null;
    current=null;button.classList.remove('is-season');
  }
  function pick(p) {
    stop();
    current=p;
    if(p) {
      button.classList.add('is-season');
      layer=weather(p);o.scene.add(layer.cloud);
    }
    change(p);
    modal.close();$('#liveHUD').focus({preventScroll:true});
  }
  function open(){
    const zh=o.state.lang==='zh';
    o.hidePanels();
    modal.innerHTML='<div class="day-head"><div><small>UTSC  /  '+(zh?'个人视角':'MY VIEW')+'</small>'+
      '<h2 id="seasonTitle">'+(zh?'校园四季':'Campus seasons')+'</h2></div>'+
      '<button id="seasonClose" aria-label="'+o.strings().close+'">×</button></div><div class="season-grid"></div>'+
      '<p>'+(zh?'四季特效只改变你眼前的校园，房间里的活动照常进行。':'These scenes change only your view. The whole room stays on the same activity clock.')+'</p>'+
      '<footer><button id="seasonReset">'+(zh?'恢复原来的光照和季节':'Restore original scene')+'</button>'+
      '<button id="seasonClean">'+o.strings().cleanView+'</button></footer>';
    $('#seasonClose').onclick=()=>modal.close();
    $('#seasonReset').onclick=()=>pick(null);
    $('#seasonClean').onclick=()=>{modal.close();o.immersion(true);};
    for(const p of presets) {
      const b=document.createElement('button');
      b.dataset.look=p.key;
      b.style.setProperty('--photo','url("'+guideAsset('season-'+p.key,'webp')+'")');
      b.setAttribute('aria-pressed',String(current===p));
      b.innerHTML='<span>'+(zh?p.cn:p.en)+'</span><small>'+String(p.m+1).padStart(2,'0')+' / '+
        String(p.d).padStart(2,'0')+'　'+Math.floor(p.t/60)+':'+String(p.t%60).padStart(2,'0')+'</small>';
      b.onclick=()=>pick(p);
      modal.querySelector('.season-grid').append(b);
    }
    modal.showModal();
  }
  button.onclick=open;
  return {stop,update(t) {
    if(!layer) return;
    layer.cloud.visible=!calm.matches;
    if(!calm.matches) layer.update(o,t/1000);
  },clear(){stop();if(modal.open) modal.close();},get active(){return modal.open;}};
}
