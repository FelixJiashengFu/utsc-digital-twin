// Render all five activity covers from the same Blender models, terrain,
// skeletons and light rig as the game. A local preview never joins a room.
import {writeFileSync} from 'node:fs';
import {chromium} from 'playwright-core';
import {browserOptions} from './browser.mjs';
const base=new URL(process.argv[2]||'http://127.0.0.1:8642/');
if(!['localhost','127.0.0.1'].includes(base.hostname)) throw Error('Use a local preview');
const browser=await chromium.launch(browserOptions);
try {
  const page=await browser.newPage({viewport:{width:1120,height:560}});
  base.hash='lang=zh&mode=real&year=2026&date=2026-10-20&time=870';
  await page.goto(base.href);
  await page.waitForFunction(()=>window.twin?.frames>0);
  await page.evaluate(async()=>{
    const T=await import('three');
    const {scene,renderer,T:terrain}=twin;
    const {actorFor}=await import('./guide-actors.js');
    const {festivalWorld}=await import('./festival-world.js');
    const {festivalSite:site,festivalGround}=await import('./festival-site.js');
    const {residentAt,activityPose}=await import('./festival-motion.js');
    const camera=new T.PerspectiveCamera(29,2,.05,12000);
    const controls={target:new T.Vector3(),dist:9}, sky={night:0};
    const world=festivalWorld({scene,terrain,camera,controls,sky,fixtures:[],redraw(){}});
    await world.warm();
    const ids=['mei','kai','theo','lina','june','sam','iris','eli','marcus','olivia','nora'];
    const actors=Object.fromEntries(await Promise.all(ids.map(async id=>[id,await actorFor(id)])));
    for(const a of Object.values(actors)) {scene.add(a.root);a.root.visible=false;}
    const fill=new T.DirectionalLight(0xfff4e1,1.18);
    const rim=new T.DirectionalLight(0xffe5ca,1.32);
    scene.add(fill,rim);
    window.shoot=(kind)=>{
      const clock=document.getElementById('timeRange');
      clock.value=kind==='concert'?1260:865;
      clock.dispatchEvent(new Event('input'));
      fill.intensity=kind==='concert' ? .72 : 1.18;
      rim.intensity=kind==='concert' ? .46 : 1.32;
      renderer.toneMappingExposure=kind==='concert' ? .93 : .96;
      for(const a of Object.values(actors)) {a.gestures.reset();a.gestures.apply(null);a.root.visible=false;}
      const ground=(x,y)=>festivalGround(terrain,x,y);
      const place=(id,p)=>{
        const a=actors[id];
        a.root.position.set(p.x,ground(p.x,p.y)+(p.stage?site.stage.lift:0),-p.y);
        a.root.rotation.y=p.yaw;
        a.root.visible=true;
        a.pose('Idle',true);
        a.animate(.07,null,!!p.talking);
        a.gestures.apply({time:3.4,...p});
      };
      const view=(x,y,h,cx,cy,ch,fov)=>{
        const z=ground(x,y);
        camera.fov=fov;camera.updateProjectionMatrix();
        camera.position.set(cx,z+ch,-cy);
        controls.target.set(x,z+h,-y);camera.lookAt(controls.target);
        camera.updateMatrixWorld(true);
        fill.position.set(cx-x,3,y-cy);rim.position.set(x-cx,2,cy-y);
      };
      const pose=(kind,slot,action)=>activityPose({kind,start:0,slot,action},3470,0,[]);
      sky.night=0;
      if(kind==='coffee') {
        place('lina',{...site.coffee.barista,pose:'serve',sip:.74,flavour:'maple',talking:true});
        place('mei',{x:-27.35,y:32.16,yaw:1.54,pose:'drink',flavour:'ice',look:.41});
        place('sam',{x:-25.72,y:32.06,yaw:-1.38,pose:'drink',flavour:'cocoa',look:-.45});
        view(-26.6,33.08,1.34,-26.29,28.02,1.98,27.4);
      } else if(kind==='bench') {
        for(const [id,slot] of [['june',1],['sam',0]]) place(id,{...site.seats[slot],pose:'sit',
          flavour:slot?'ice':null,look:slot?-.4:.4,talking:!slot});
        place('iris',{...pose(kind,0),flavour:'cocoa',talking:true});
        place('marcus',{...pose(kind,1),flavour:'ice'});
        place('lina',site.coffee.barista);
        view(-26.56,28.47,.88,-26.62,23.29,2.32,30.8);
      } else if(kind==='concert') {
        place('theo',{...residentAt('theo',0,3470,[]),talking:true});
        place('kai',{...pose('concert',21),pose:'cheer'});
        place('iris',{...pose('concert',22),pose:'dance'});
        sky.night=.57;
        view(-35.6,33.05,1.8,-35.6,24.46,2.8,27.8);
      } else if(kind==='photo') {
        for(const [slot,id] of ['mei','nora','marcus','kai','iris','theo','june'].entries())
          place(id,pose(kind,slot,['wave','cheer','heart','dance'][slot%4]));
        view(-46.2,30.2,1.83,-46.2,20.12,2.33,27.4);
      } else {
        const a=site.arch, forward=[Math.sin(a.yaw),-Math.cos(a.yaw)];
        const off=(d,s=0)=>({x:a.x+forward[0]*d+s*Math.cos(a.yaw),y:a.y+forward[1]*d+s*Math.sin(a.yaw)});
        for(const [i,id] of ['mei','kai','iris','marcus'].entries()) place(id,{
          ...off([.63,1.4,.62,-.03][i],(i-1.5)*.76),yaw:a.yaw,pose:'jog',distance:i*.73+.34});
        const eye=off(8.7,.84);
        view(a.x,a.y,1.65,eye.x,eye.y,1.92,30);
      }
      world.update(6.94,kind==='run',8);
      renderer.setPixelRatio(1);renderer.setSize(1120,560,false);
      renderer.render(scene,camera);
      return renderer.domElement.toDataURL('image/webp',.93);
    };
  });
  await page.waitForFunction(()=>twin.scene.getObjectByName('Campus band')?.isGroup);
  for(const kind of ['coffee','bench','concert','photo','run']) {
    const data=await page.evaluate(k=>window.shoot(k),kind);
    const bytes=Buffer.from(data.split(',')[1],'base64');
    if(!data.startsWith('data:image/webp;base64,') || bytes.length<8000) throw Error('Blank cover '+kind);
    writeFileSync(new URL('../src/guides/day-'+kind+'.webp',import.meta.url),bytes);
    console.log(kind,bytes.length);
  }
} finally {await browser.close();}
