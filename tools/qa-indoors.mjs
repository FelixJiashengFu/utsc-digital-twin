// Run against the built site, e.g. npm run qa:indoors -- http://127.0.0.1:8642/
import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright-core';
import {browserOptions} from './browser.mjs';
import {venues,shops} from '../src/venues.js';

const root=process.argv[2] || 'http://localhost:8642/';
const dir=fileURLToPath(new URL('../qa/',import.meta.url));
mkdirSync(dir,{recursive:true});
const browser=await chromium.launch(browserOptions);
const errors=[];
async function create(mobile=false) {
  const p=await browser.newPage({viewport:mobile?{width:390,height:844}:{width:1366,height:820},
    isMobile:mobile, hasTouch:mobile, reducedMotion:'reduce'});
  p.on('pageerror',e=>errors.push(String(e)));
  p.on('console',m=>{if(m.type()==='error'||m.type()==='warning') errors.push(m.text());});
  p.on('response',r=>{if(r.url().startsWith(root)&&r.status()>=400) errors.push(r.url());});
  p.setDefaultTimeout(15000);
  await p.goto(root+(mobile?'?lang=zh&room=coco':'?lang=zh'));
  await p.waitForFunction(()=>window.twin && !document.querySelector('#loading'),null,{timeout:45000});
  return p;
}
async function snap(p,name) {
  await p.mouse.move(0,0);
  await p.waitForTimeout(160);
  await p.screenshot({path:dir+'indoor-'+name+'.png'});
}
async function verify(p,id) {
  await p.waitForSelector('#visit[open][data-room="'+id+'"]');
  await p.waitForFunction(()=>window.twin.visits.camera && twin.renderer.info.render.triangles>1000);
  assert.equal(await p.inputValue('#visitWhere'),id);
  const metrics=await p.evaluate(()=>({
    view:twin.visits.camera.position.toArray(), calls:twin.renderer.info.render.calls,
    textures:twin.renderer.info.memory.textures, triangles:twin.renderer.info.render.triangles,
    fits:[...document.querySelectorAll('#visit button,#visit select')].filter(e=>e.offsetWidth).every(e=>{
      const r=e.getBoundingClientRect();
      return r.left>=0 && r.top>=0 && r.right<=innerWidth+1 && r.bottom<=innerHeight+1;
    }),
  }));
  assert(metrics.fits,id+' controls must fit');
  assert(metrics.view.every(Number.isFinite) && metrics.view[1]>1);
  console.log(id,metrics.view,metrics.calls+' draws',metrics.textures+' textures');
  return metrics;
}
const visit=async(p,id)=>{
  await p.selectOption('#visitWhere',id);
  await p.waitForTimeout(150);
  return verify(p,id);
};
const find=async(p,term)=>{
  await p.fill('#search',term); await p.press('#search','Enter');
  await p.waitForFunction(()=>!!twin.state.walk.route && !twin.controls.anim);
};
const pos=p=>p.evaluate(()=>twin.visits.camera.position.toArray());
try {
  const p=await create();
  await p.click('[data-scope=indoors]');
  assert.equal(await p.locator('#dirList [data-visit]').count(),venues.length);
  await p.click('[data-visit=coco]');
  const first=await verify(p,'coco');
  await snap(p,'coco');
  await p.keyboard.down('w');
  await p.waitForFunction(()=>twin.visits.camera.position.z < -1.3);
  await p.waitForTimeout(350); await p.keyboard.up('w');
  const z=(await pos(p))[2];
  assert(z>=-1.63 && z < -1.3,'the counter must stop the visitor');
  await p.click('#visitReset');
  assert.deepEqual(await pos(p),first.view);
  await p.mouse.click(683,343);
  assert.match(await p.textContent('#visitNotice'),/百香果茶/);
  await p.click('#visitActions .lead');
  await p.click('#visitOptions button:last-child');
  for(const v of venues) {
    if(v.id==='coco') continue;
    await visit(p,v.id);
    await snap(p,v.id);
  }
  const again=await visit(p,'coco');
  assert(again.textures<=first.textures+8,'released room textures should not accumulate');
  await p.click('#visitActions .lead');
  await p.click('#visitOptions button:last-child');
  assert.match(await p.textContent('#visitNotice'),/芋香/);
  await snap(p,'tea');
  await p.click('#visitActions button:first-child');
  await verify(p,'plaza');
  await p.mouse.click(683,410);
  await verify(p,'coco');
  await p.click('#visitLang');
  assert.equal(await p.textContent('#visitExit'),'← Map');
  await p.keyboard.press('Escape');
  await p.waitForSelector('#visit',{state:'hidden'});
  await p.waitForFunction(()=>!twin.controls.anim);
  assert(await p.evaluate(()=>twin.controls.enabled && twin.state.sel.room==='coco' && !!twin.state.walk.route));
  await snap(p,'map');
  for (const shop of shops) {
    await find(p,shop.id==='coco'?'奶茶':shop.en);
    assert.equal(await p.evaluate(()=>twin.state.sel.room),shop.id);
    await p.click('[data-enter="'+shop.id+'"]');
    await verify(p,shop.id);
    await p.click('#visitExit');
  }
  await find(p,'Booster Juice');
  await p.click('[data-enter=atrium]');
  assert.deepEqual(await pos(p),[-7,1.59,.45]);
  await snap(p,'booster');
  await p.click('#visitExit');
  await find(p,'AQ');
  assert.equal(await p.locator('#card [data-enter]').count(),3);
  await p.click('[data-enter=pool]');
  await p.keyboard.down('w');
  await p.waitForFunction(()=>twin.visits.camera.position.z < 26.6);
  await p.waitForTimeout(1000); await p.keyboard.up('w');
  assert((await pos(p))[2]>=25.37,'pool edge');
  await p.close();

  const m=await create(true);
  await verify(m,'coco');
  await snap(m,'phone');
  const stick=await m.locator('#visitStick').boundingBox();
  const cdp=await m.context().newCDPSession(m);
  const touches=(x,y)=>[{x,y,id:1}];
  const x=stick.x+stick.width/2, y=stick.y+stick.height/2;
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:touches(x,y)});
  await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:touches(x,y-35)});
  await m.waitForFunction(()=>twin.visits.camera.position.z<3.8);
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await m.tap('#visitReset');
  await m.tap('#visitActions button:first-child');
  await verify(m,'plaza');
  await m.tap('#visitReset');
  await snap(m,'phone-plaza');
  await m.tap('#visitActions .lead');
  await m.tap('#visitOptions button:first-child');
  await verify(m,'coco');
  await visit(m,'atrium');
  await snap(m,'phone-food');
  await m.tap('#visitExit');
  await m.waitForFunction(()=>!twin.controls.anim);
  assert(!new URL(m.url()).searchParams.has('room'));
  await snap(m,'phone-card');
  await m.tap('#dirToggle');
  await m.tap('[data-scope=indoors]');
  await m.tap('[data-visit=library]');
  await verify(m,'library');
  await m.setViewportSize({width:844,height:390});
  await visit(m,'plaza');
  await snap(m,'landscape');
  assert.deepEqual(errors,[]);
  console.log('PASS · shops, court, food counters, campus, camera, collision, touch, route restoration and deep links');
} finally {
  if(errors.length) console.error(errors);
  await browser.close();
}
