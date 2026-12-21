// One rendered WebGL session plus 19 simulated local peers in an isolated,
// in-process room. Never send artificial crowd traffic to the public Worker.
import {once} from 'node:events';
import {writeFileSync,mkdirSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {randomBytes} from 'node:crypto';
import assert from 'node:assert/strict';
import {WebSocketServer} from 'ws';
import {chromium} from 'playwright-core';
import {createRoom,LIVE_COLORS,LIVE_LIMIT} from '../src/live-protocol.js';
import {avatarIds} from '../src/campus-people.js';
import {browserOptions} from './browser.mjs';
const url=new URL(process.argv[2] || 'http://127.0.0.1:8642/');
if (!['localhost','127.0.0.1'].includes(url.hostname)) throw Error('Only a local preview is supported');
const code=randomBytes(6).toString('hex'),path='/v1/rooms/'+code;
const room=createRoom(),server=new WebSocketServer({host:'127.0.0.1',port:0,path});
const crowd=[],errors=[];
url.search='?lang=zh&join='+code+'&activity=photo';
url.hash='lang=zh&mode=real&year=2026&date=2026-10-20&time=840';
await once(server,'listening');
server.on('connection',socket=>{
  room.connect(socket);
  socket.on('message',data=>room.message(socket,data));
  socket.on('close',()=>room.disconnect(socket));
});
const browser=await chromium.launch(browserOptions);
const page=await browser.newPage({viewport:{width:1440,height:900},serviceWorkers:'block',locale:'zh-CN'});
const out=new URL('../qa/',import.meta.url);mkdirSync(out,{recursive:true});
const file=key=>fileURLToPath(new URL('crowd-'+key+'.png',out));
page.on('pageerror',e=>errors.push(e.message));
page.on('console',m=>{if(m.type()==='error') errors.push(m.text().slice(0,120));});
function send(peer,packet) {
  assert.ok(room.message(peer,JSON.stringify(packet)),JSON.stringify(peer.last));
}
function joinCrowd() {
  for(let i=1;i<LIVE_LIMIT;i++) {
    const peer={send(raw){this.last=JSON.parse(raw);},close(){}};
    crowd.push(peer);
    assert.ok(room.connect(peer));
    send(peer,{type:'join',name:'校友 '+String(i).padStart(2,'0'),avatar:avatarIds[i%11],color:LIVE_COLORS[(i+2)%6],
      wear:['','grad','shades','audio','maple','knit','','grad','audio',''][i%10]});
    send(peer,{type:'festival',op:'join',kind:'photo'});
    send(peer,{type:'festival',op:'pose',action:['heart','smile','wave','heart','cheer','smile'][i%6]});
  }
}
const visible=pose=>page.waitForFunction(({n,pose})=>twin.scene.children.filter(o=>
  o.name.startsWith('visitor-') && o.visible && o.userData.activityPose &&
  (pose==='photo'||o.userData.activityPose===pose)).length===n,{n:LIVE_LIMIT,pose},{timeout:75000});
async function stats(name) {
  const report=await page.evaluate(async()=>{
    const {renderer,scene}=twin;
    const start=performance.now(),frames=twin.frames;
    await new Promise(resolve=>setTimeout(resolve,1700));
    const n=scene.children.filter(o=>o.name.startsWith('visitor-') && o.visible);
    const separation=Math.min(...n.flatMap((o,i)=>n.slice(i+1).map(b=>b.position.distanceTo(o.position))));
    return {people:n.length,separation,frames:twin.frames-frames,ms:Math.round(performance.now()-start),
      triangles:renderer.info.render.triangles,calls:renderer.info.render.calls};
  });
  console.log(name,JSON.stringify(report));
  assert.equal(report.people,LIVE_LIMIT);
  assert.ok(report.separation>.74);
  assert.ok(report.frames>2);
}
try {
  await page.addInitScript(({path,ws})=>{
    const W=window.WebSocket;
    window.WebSocket=class extends W {
      constructor(url,...args) {
        if(new URL(url).pathname!==path) throw Error('Unexpected room');
        super(ws,...args);
      }
    };
  },{path,ws:'ws://127.0.0.1:'+server.address().port+path});
  await page.route('https://api.open-meteo.com/**',r=>r.fulfill({json:{current:{temperature_2m:13,cloud_cover:6,weather_code:0}}}));
  await page.goto(url.href);
  await page.waitForSelector('#liveJoin[open]');
  await page.click('#liveFaces [data-id="iris"]');
  await page.selectOption('#liveWear','grad');
  await page.fill('#liveName','北辰');await page.click('#liveEnter');
  await page.waitForSelector('#dayPanel[open]');await page.click('#dayJoin');
  await page.waitForSelector('#dayShutter');
  joinCrowd();
  await visible('photo');
  await page.waitForFunction(()=>document.querySelector('#liveCount').textContent.trim()==='20 / 20');
  await stats('Full photo');
  await page.screenshot({path:file('gather')});
  await page.click('#dayShutter');
  await page.waitForSelector('#dayAlbum[open]');
  const png=await page.locator('#dayAlbum canvas').evaluate(c=>c.toDataURL('image/png').split(',')[1]);
  writeFileSync(file('portrait'),Buffer.from(png,'base64'));
  await page.click('#dayAlbumClose');
  for(const peer of crowd) send(peer,{type:'festival',op:'join',kind:'concert'});
  await page.click('#dayOpen');await page.click('[data-event="concert"]');await page.click('#dayJoin');
  await visible('dance');
  await page.click('#daySeason');await page.click('[data-look="summer"]');
  await stats('Full concert');
  await page.screenshot({path:file('band')});
  await page.keyboard.press('h');
  await page.waitForSelector('#liveRestore');
  assert.ok(!await page.isVisible('#dayDock'));
  await page.waitForTimeout(910);
  await page.screenshot({path:file('immersive')});
  await page.keyboard.press('Escape');
  await page.waitForSelector('#dayDock');
  assert.equal(room.size,LIVE_LIMIT);
  await page.click('#dayMore');await page.waitForSelector('#dayRanks[open]');
  assert.equal(await page.locator('#dayRanks tbody tr').count(),20);
  for(const peer of crowd) room.disconnect(peer);
  await page.waitForFunction(()=>document.querySelectorAll('#dayRanks tbody tr').length===1);
  await page.click('#rankClose');await page.click('#liveExit');
  await page.waitForFunction(()=>!twin.scene.children.some(o=>o.name.startsWith('visitor-')));
  assert.deepEqual(errors,[]);
  console.log('PASS · 20 distinct rendered visitors, full-HD group photo, summer show, live scoreboard and cleanup');
} catch(e) {
  await page.screenshot({path:file('failure')}).catch(()=>{});
  console.error(errors);throw e;
} finally {await browser.close();server.close();}
