// Test a single local visitor and render optional season covers entirely in
// WebGL. The four views use the real outdoor campus and room lighting.
import {once} from 'node:events';
import {writeFileSync,mkdirSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {randomBytes} from 'node:crypto';
import assert from 'node:assert/strict';
import {WebSocketServer} from 'ws';
import {chromium} from 'playwright-core';
import {createRoom} from '../src/live-protocol.js';
import {browserOptions} from './browser.mjs';
const base=new URL(process.argv[2]||'http://localhost:8642/');
const covers=process.argv.includes('--covers');
const local=['localhost','127.0.0.1'].includes(base.hostname);
if(covers&&!local) throw Error('Covers require a local preview');
const code=randomBytes(6).toString('hex'),path='/v1/rooms/'+code;
const out=new URL('../qa/',import.meta.url);mkdirSync(out,{recursive:true});
const file=n=>fileURLToPath(new URL('looks-'+n+'.png',out));
base.search='?lang=zh&join='+code;
base.hash='lang=zh&mode=real&year=2026&date=2026-10-20&time=840';
const browser=await chromium.launch(browserOptions);
const page=await browser.newPage({viewport:{width:1420,height:890},locale:'zh-CN',serviceWorkers:'block'});
const errors=[];
let server,ws;
page.on('pageerror',e=>errors.push(e.message));
page.on('response',r=>{
  if(!covers && r.status()>=400 && r.url().startsWith(base.origin)) errors.push(r.status()+' '+r.url());
});
page.on('console',m=>{ if(m.type()==='warning' && /unavailable|failed to/i.test(m.text())) errors.push(m.text()); });
const shot=async n=>{await page.mouse.move(1,1);await page.screenshot({path:file(n)});};
try {
  if(local) {
    const room=createRoom();
    server=new WebSocketServer({host:'127.0.0.1',port:0,path});
    await once(server,'listening');
    server.on('connection',p=>{
      room.connect(p);p.on('message',data=>room.message(p,data));p.on('close',()=>room.disconnect(p));
    });
    ws='ws://127.0.0.1:'+server.address().port+path;
  }
  await page.addInitScript(({ws,path})=>{
    const W=window.WebSocket;
    window.WebSocket=class extends W {
      constructor(url,...rest) {
        if (new URL(url).pathname!==path) throw Error('Unexpected room');
        super(ws||url,...rest);
      }
    };
  },{ws,path});
  await page.route('**/*',r=>{
    const req=r.request(),u=new URL(req.url());
    if(u.origin==='https://api.open-meteo.com') return r.fulfill({json:{current:{cloud_cover:5,temperature_2m:18,weather_code:0}}});
    if(u.origin===base.origin && req.method()==='GET' && !u.pathname.includes('/api/')) return r.continue();
    errors.push('Unexpected network request');return r.abort();
  });
  await page.goto(base.href,{timeout:70000});
  await page.waitForSelector('#liveJoin[open]',{timeout:65000});
  await page.click('#liveFaces [data-id="june"]');
  await page.selectOption('#liveWear','grad');
  await page.fill('#liveName','晨星');
  await page.waitForTimeout(400);
  await shot('preview');
  await page.click('#liveEnter');await page.waitForSelector('#liveHUD');
  if(await page.isVisible('#liveChatClose')) await page.click('#liveChatClose');
  await page.waitForFunction(()=>['Campus grove','Campus frontages','Campus festival','Campus band',
    'Virtual campus stamp trail','Wearable-grad'].every(n=>twin.scene.getObjectByName(n)?.visible),null,{timeout:50000});
  const original=await page.evaluate(()=>[twin.state.day,twin.state.minutes,twin.state.live]);
  console.log('PASS · join, rig, grove, facades, festival, band and four landmarks');
  await shot('arrive');
  const enter=async name=>{
    await page.click('#dayOpen');await page.click('[data-event="'+name+'"]');
    await page.click('#dayJoin');
    await page.waitForSelector('#liveHUD[data-activity="'+name+'"]');
  };
  const select=async name=>{
    await page.click('#daySeason');
    await page.click('[data-look="'+name+'"]');
    await page.waitForFunction(k=>twin.scene.getObjectByName('Season · '+k)?.visible &&
      twin.scene.children.filter(o=>o.name.startsWith('Season · ')).length===1,name);
    await page.waitForTimeout(550);
  };
  const render=async name=>{
    await shot(name);
    if(!covers) return;
    const source=await page.evaluate(()=>{
      const {renderer,camera,scene}=twin;
      const cap=camera.clone();
      cap.aspect=1.66; cap.updateProjectionMatrix();
      const ratio=renderer.getPixelRatio();
      const w=renderer.domElement.width/ratio,h=renderer.domElement.height/ratio;
      renderer.setPixelRatio(1);renderer.setSize(780,470,false);renderer.render(scene,cap);
      const data=renderer.domElement.toDataURL('image/webp',.92);
      renderer.setSize(w,h,false);renderer.setPixelRatio(ratio);
      return data;
    });
    assert.ok(source.startsWith('data:image/webp;base64,'));
    const bytes=Buffer.from(source.split(',')[1],'base64');
    assert.ok(bytes.length>8192);
    writeFileSync(new URL('../src/guides/season-'+name+'.webp',import.meta.url),bytes);
  };
  await select('autumn');await enter('coffee');
  await page.waitForTimeout(1100);await render('autumn');
  await enter('bench');await select('spring');await page.waitForTimeout(1550);await render('spring');
  await enter('concert');await select('summer');await render('summer');
  await page.click('#dayMore');
  await page.waitForSelector('#dayRanks tbody tr');
  await shot('concert-rank');await page.click('#rankClose');
  await enter('photo');await select('winter');await render('winter');
  assert.equal(await page.locator('#dayShutter').isVisible(),true);
  await page.click('#daySeason');await shot('menu');await page.click('#seasonReset');
  await page.waitForFunction(()=>!twin.scene.children.some(o=>o.name.startsWith('Season · ')));
  assert.deepEqual(await page.evaluate(()=>[twin.state.day,twin.state.minutes,twin.state.live]),original);
  console.log('PASS · four presets, live scores, action preserved and original sunlight restored');
  await page.setViewportSize({width:320,height:568});
  await page.waitForTimeout(260);
  await shot('narrow');
  if(process.argv.includes('--diagnose')) {
    for(const [width,height] of [[320,568],[390,844],[360,800],[844,390]]) {
      await page.setViewportSize({width,height});await page.waitForTimeout(900);
      const report=await page.evaluate(async()=>{
        const T=await import('three'),{camera,scene,controls}=twin;
        const ray=new T.Raycaster();
        const result={w:innerWidth,d:controls.dist,position:camera.position.toArray()};
        for(const y of [-.1,-.32,-.5,-.71]) {
          ray.setFromCamera({x:0,y},camera);
          result[y]=ray.intersectObjects(scene.children,true).filter(h=>{
            for(let p=h.object;p;p=p.parent) if(!p.visible) return false;
            return true;
          }).slice(0,3).map(h=>[h.object.name||h.object.parent.name,h.object.material?.type,h.distance.toFixed(2)]);
        }
        return result;
      });
      console.log(JSON.stringify(report));
      await shot('portrait-'+width);
    }
    await page.setViewportSize({width:320,height:568});
  }
  assert.ok(await page.evaluate(()=>document.querySelector('#campusLifeTools').getBoundingClientRect().right<=innerWidth));
  await page.click('#daySeason');await shot('phone-menu');
  await page.click('#seasonClean');await page.waitForSelector('#liveRestore');
  assert.ok(!await page.isVisible('#liveTags'));
  await page.click('#liveRestore');await page.waitForSelector('#dayShutter');
  await page.click('#daySeason');
  await page.click('[data-look="autumn"]');
  await page.click('#liveExit');
  await page.waitForSelector('#liveHUD',{state:'hidden'});
  assert.deepEqual(await page.evaluate(()=>[twin.state.day,twin.state.minutes,twin.state.live]),original);
  assert.ok(await page.evaluate(()=>!twin.scene.getObjectByName('Campus grove') &&
    !twin.scene.getObjectByName('Campus frontages')?.visible &&
    !twin.scene.children.some(o=>o.name.startsWith('Season · '))));
  assert.deepEqual(errors,[]);
  console.log('PASS · mobile season controls, original map, no leftover foreground meshes or browser errors');
} catch(e) {
  console.error(errors);
  await shot('failure').catch(()=>{});throw e;
} finally {await browser.close();server?.close();}
