import {festivalGround,festivalPhotoBase,festivalSite as site} from './festival-site.js?v=775537e84d';
import {photoCamera} from './festival-world.js?v=775537e84d';
import {raceStats} from './festival-motion.js?v=775537e84d';

// The controls still own the camera. These are the initial views to orbit,
// not fixed cut-scenes. Follow a runner with a short look-ahead into turns.
export function activityCamera(a,p,t,terrain,aspect) {
  const narrow=aspect<.8, wide=aspect>1.28;
  const patio=festivalGround(terrain,site.table.x,site.table.y);
  if (a.kind==='bench') {
    const x=a.slot<2?site.table.x+.12:site.table.x;
    return {x,y:site.table.y,h:patio+.96,yaw:a.slot<2?-.07:.84,
      tilt:a.slot<2 ? .305 : .46,dist:narrow?12.8:wide?6.8:8};
  }
  if (a.kind==='concert') {
    const focus=(p.x-site.dance.x)*(narrow ? .58 : .28);
    const back=Math.max(0,27.98-p.y);
    return {x:site.stage.x+focus,y:29.46-back*.25,h:patio+1.8,yaw:-focus*.13,
      tilt:.237+back*.018,dist:(narrow?14.8:wide?9.96:11.8)+back*.82};
  }
  if(a.kind==='coffee') {
    const shift=p.x-site.coffee.x;
    return {x:site.coffee.x+shift*(narrow ? .77 : .56),y:32.89,h:patio+1.26,
      yaw:shift>.42?-.26:.43,tilt:.185,dist:narrow?8.05:wide?5.45:6.1};
  }
  if(a.kind==='photo') {
    const {photo}=site;
    // Hold the phone preview in front of the building opposite the photo
    // steps. Frame the wearer's pose even at the outer seat of a full row.
    const x=photo.x+(p.x-photo.x)*(narrow ? .56 : 0);
    return {x,y:photo.y,h:festivalPhotoBase(terrain)+photo.camera.targetZ,yaw:0,tilt:.14,
      dist:Math.min(12.6,9.6*Math.max(1,1.01/aspect))};
  }
  const stats=raceStats(a,t);
  const angle=stats.finish?Math.PI-p.yaw+2.6:Math.PI-p.yaw+(stats.countdown>0 ? .42 : .26);
  return {x:p.x,y:p.y,h:festivalGround(terrain,p.x,p.y)+1.25,yaw:angle,
    tilt:stats.countdown>0 ? .23 : .32,dist:narrow?8.6:7.3};
}

export function photograph({renderer,scene,terrain},participants) {
  const cam=photoCamera(terrain,16/9,participants.length);
  // Render only visitors who actually opted into this photo group. No
  // room messages, profile names, map positions or HUD are in this canvas.
  const roots=participants.map(id=>scene.getObjectByName('visitor-'+id)||scene.getObjectByName('guide-'+id));
  if(roots.some(root=>!root || !root.visible)) return null;
  const include=new Set(roots);
  const hidden=[];
  const hide=obj=>{ if(obj.visible){hidden.push(obj);obj.visible=false;} };
  for(const o of scene.children) {
    if(o.name.startsWith('visitor-') && !include.has(o)) hide(o);
    if(o.name==='Campus guides' || o.name==='Campus companions') {
      for(const model of o.children) if(!include.has(model)) hide(model);
    }
    if(o.name==='Visitor destination') hide(o);
  }
  const canvas=document.createElement('canvas');
  canvas.width=1920;canvas.height=1080;
  const ratio=renderer.getPixelRatio(), w=renderer.domElement.width/ratio, h=renderer.domElement.height/ratio;
  try {
    renderer.setPixelRatio(1);
    renderer.setSize(canvas.width,canvas.height,false);
    renderer.render(scene,cam);
    canvas.getContext('2d').drawImage(renderer.domElement,0,0);
  } finally {
    renderer.setSize(w,h,false);
    renderer.setPixelRatio(ratio);
    for(const obj of hidden) obj.visible=true;
  }
  return canvas;
}
