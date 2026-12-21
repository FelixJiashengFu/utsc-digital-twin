// node tools/qa-live-guides.mjs [http://localhost:8642/ or deployed site]
// The two browser contexts join one randomly generated link-only room.
// No public lobby traffic, real visitor details, credentials or clipboard reads.
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import { chromium } from 'playwright-core';
import { browserOptions } from './browser.mjs';

const site=new URL(process.argv[2] || 'http://localhost:8642/');
site.search=site.hash='';
if (!site.pathname.endsWith('/')) site.pathname+='/';
const room=randomBytes(6).toString('hex');
const link=site.href+'?lang=zh&join='+room+'#lang=zh&mode=real&year=2026&date=2026-10-20&time=840';
const out=new URL('../qa/',import.meta.url);
mkdirSync(out,{recursive:true});
const browser=await chromium.launch({...browserOptions,args:[...browserOptions.args,'--disable-background-timer-throttling',
  '--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows']});
const pages=[], errors=[], rooms=[];
let checks=0;
function check(ok,label) {
  assert.ok(ok,label);
  console.log('PASS',label);
  checks++;
}
async function shot(page,name) {
  await page.mouse.move(0,0);
  await page.screenshot({path:fileURLToPath(new URL('guide-live-'+name+'.png',out))});
}
async function until(label,test,timeout=30000) {
  const deadline=Date.now()+timeout;
  do {
    if (await test()) return;
    await delay(110);
  } while (Date.now()<deadline);
  throw new Error('Timed out waiting for '+label);
}
async function visitor(name,avatar,color,viewport) {
  const ctx=await browser.newContext({viewport,locale:'zh-CN',deviceScaleFactor:1,reducedMotion:'no-preference'});
  const page=await ctx.newPage();
  pages.push(page);
  page.setDefaultTimeout(30000);
  page.on('pageerror',e=>errors.push(e.message));
  page.on('websocket',ws=>rooms.push(new URL(ws.url()).pathname));
  await page.addInitScript(code=>{
    const Native=WebSocket;
    window.WebSocket=class extends Native {
      constructor(url,...args) {
        if (new URL(url,location.href).pathname!=='/v1/rooms/'+code) throw new Error('Unexpected room');
        super(url,...args);
      }
    };
  },room);
  await page.route('https://api.open-meteo.com/**',r=>r.fulfill({
    json:{current:{temperature_2m:15,weather_code:0,cloud_cover:5}},
  }));
  await page.goto(link,{timeout:90000});
  await page.waitForFunction(()=>window.twin?.frames>0,null,{timeout:90000});
  await page.waitForSelector('#loading',{state:'detached'});
  await page.waitForSelector('#liveJoin');
  assert.equal(await page.inputValue('#liveRoom'),'invite');
  await page.click('#liveFaces [data-id="'+avatar+'"]');
  await page.click('#liveColors [data-color="'+color+'"]');
  await page.fill('#liveName',name);
  await page.click('#liveEnter');
  await page.waitForSelector('#liveHUD',{timeout:60000});
  await page.waitForFunction(name=>[...document.querySelectorAll('#liveMessages .guide-line')].some(el=>
    el.textContent.includes(name)),name);
  await page.waitForFunction(()=>{
    const tag=document.querySelector('.live-guide-tag[data-guide=mei]');
    const me=document.querySelector('#liveTags .is-me')?.dataset.id;
    const guide=twin.scene.getObjectByName('guide-mei');
    return tag && me && guide?.visible && twin.scene.getObjectByName('visitor-'+me)?.visible;
  },null,{timeout:60000});
  check(true,name+' received a named greeting and loaded both visitor and Mei rigs');
  return page;
}
const id=page=>page.locator('#liveTags .is-me').getAttribute('data-id');
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
function positions(page,ids) {
  return page.evaluate(ids=>['guide-mei',...ids.map(id=>'visitor-'+id)].map(name=>{
    const actor=twin.scene.getObjectByName(name);
    if (!actor?.visible) return null;
    const {x,z}=actor.getWorldPosition(actor.position.clone());
    return {x,z};
  }),ids);
}
const both=ids=>Promise.all(pages.map(page=>positions(page,ids)));
async function closePanel(page) {
  if (await page.isVisible('#liveGuidePanel')) await page.click('#liveGuideClose');
}
async function board(page) {
  await page.click('#liveLead');
  await page.waitForSelector('#liveOnTour');
  await page.waitForSelector('#liveFollowing');
  await closePanel(page);
}

try {
  const first=await visitor('阿枫','olivia','#a595f9',{width:1520,height:960});
  await first.waitForSelector('.live-guide-tag[data-guide=mei]');
  await first.waitForFunction(()=>{
    const set=twin.scene.getObjectByName('Campus furniture');
    return set?.visible && set.userData.colliders.length>20 &&
      ['Bench','Welcome','Maple','Planter','Lamp','Cycle','Bay','CampusArt','Mural','WallSL','WallBV']
        .every(name=>set.getObjectByName(name)?.isInstancedMesh);
  });
  check(true,'all 11 Blender models loaded with campus locations and collision data');
  await first.waitForTimeout(1280);
  await shot(first,'entry');
  const second=await visitor('小北','marcus','#ffbb62',{width:1280,height:800});
  const ids=await Promise.all(pages.map(id));
  check(ids.every(Boolean) && ids[0]!==ids[1] && first.context()!==second.context(),'two independent visitors');
  await until('both rosters and rigs',async()=> (await both(ids)).flat().every(Boolean),60000);
  await first.bringToFront();
  if (!await first.isVisible('#liveChat')) await first.click('#liveChatBtn');
  await first.selectOption('#liveTo','mei');
  await first.fill('#liveInput','小梅，图书馆在哪里？');
  await first.click('#liveSend');
  await Promise.all(pages.map(page=>page.waitForFunction(()=>{
    const building=twin.data.info.find(b=>b.code==='AC');
    return [...document.querySelectorAll('#liveMessages .guide-line [data-trip]')].some(b=>
      b.dataset.trip===building.id && b.closest('.guide-line').textContent.includes('AC'));
  })));
  check(true,'both visitors see Mei’s library answer with a working AC destination');
  await shot(first,'chat');

  await first.click('#liveGuideBtn');
  await first.waitForSelector('#liveGuidePanel');
  const mei=first.locator('#liveExperts button[data-guide=mei]');
  check(await mei.locator('img').isVisible() && (await mei.textContent()).includes('Mei'),'guide picker includes portrait and name');
  await mei.click();
  await first.selectOption('#liveTrail','core');
  check(await first.inputValue('#liveTrail')==='core' && /学生中心|SL/.test(await first.textContent('#liveStops')),
    'Mei’s core tour lists the Student Centre');
  await shot(first,'panel');
  const initial=await both(ids);
  const start=Date.now();
  await board(first);
  await second.bringToFront();
  await second.click('#liveOnTour');
  await second.waitForSelector('#liveGuidePanel');
  await board(second);
  await first.bringToFront();
  check(true,'a second visitor joins the same guided walk from the active tour banner');

  let travelled;
  await until('both clients showing the same moving group',async()=>{
    const current=await both(ids);
    if (!current.flat().every(Boolean)) return false;
    travelled=current.map((row,i)=>row.map((p,j)=>distance(p,initial[i][j])));
    return travelled.every(([guide,a,b])=>guide>5 && a>1.2 && b>1.2) &&
      current[0].every((p,i)=>distance(p,current[1][i])<1.5);
  },23000);
  check(true,'Mei and both visitors move in sync in both 3D scenes');
  const walking=await both(ids);
  await delay(360);
  const later=await both(ids);
  check(walking.every((row,i)=>row.every((p,j)=>p && later[i][j] && distance(p,later[i][j])>.08)),
    'each local and remote rig continues along the route');
  await shot(first,'walk');
  await Promise.all(pages.map(page=>page.waitForFunction(()=>{
    const label=document.querySelector('#liveOnTour').textContent;
    return /已到|\bAt\b/i.test(label) && /学生中心|\bSL\b|Student Centre/i.test(label);
  },null,{timeout:22000})));
  const arrived=(Date.now()-start)/1000;
  check(arrived>=10 && arrived<25,'both clients reach SL after '+arrived.toFixed(1)+' seconds');
  await first.waitForTimeout(950);
  await shot(first,'first-stop');
  const parked=await both(ids);
  await delay(480);
  const still=await both(ids);
  check(parked.every((row,i)=>row.every((p,j)=>p && still[i][j] && distance(p,still[i][j])<.2)),
    'both visitor queues pause with Mei at the stop');

  await second.bringToFront();
  await second.click('#liveFollowing');
  await second.waitForSelector('#liveFollowing',{state:'hidden'});
  check(await first.isVisible('#liveFollowing'),'a visitor can leave the group without removing the other rider');
  await first.bringToFront();
  await first.focus('#liveHUD');
  const before=(await positions(first,ids))[1];
  await first.keyboard.down('KeyD');
  try {
    await until('manual control after stepping out',async()=>{
      const p=(await positions(first,ids))[1];
      return p && distance(before,p)>.25 && !await first.isVisible('#liveFollowing');
    },10000);
  } finally { await first.keyboard.up('KeyD'); }
  check(true,'WASD leaves the tour and restores manual movement');
  // A fresh trip to a single landmark returns to the meeting point. A
  // second visitor can catch up after the tour has reached the first stop.
  await first.waitForSelector('#liveOnTour',{state:'hidden'});
  await first.click('#liveGuideBtn');
  const single=await first.evaluate(()=>twin.data.info.find(b=>b.code==='SL').id);
  await first.selectOption('#liveTrail',single);
  await board(first);
  await second.bringToFront();
  await second.waitForFunction(()=>document.querySelector('#liveOnTour span').textContent.includes('已到'));
  await second.click('#liveOnTour');
  check(await second.inputValue('#liveTrail')===single && await second.isDisabled('#liveTrail'),
    'late visitor sees the active building walk without being able to change it');
  await board(second);
  await until('late join sync',async()=>{
    const now=await both(ids);
    return now.flat().every(Boolean) && now.every(([guide,a,b])=>distance(guide,a)<2.5 && distance(guide,b)<3.6);
  });
  check(true,'late visitor joins the existing queue at the stop');
  for(const page of pages) {
    await page.waitForSelector('#liveFollowing',{state:'hidden',timeout:35000});
    await page.waitForSelector('#liveOnTour',{state:'hidden'});
    check(await page.evaluate(()=>document.querySelector('#liveMessages').textContent.includes('回到学生中心')),
      'tour finishes and releases the controls after the return walk');
  }
  for (const page of [second,first]) {
    await page.click('#liveExit');
    await page.waitForSelector('#liveHUD',{state:'hidden'});
    await page.waitForSelector('#joinCampus');
  }
  check(rooms.length>=2 && rooms.every(path=>path==='/v1/rooms/'+room),'only the isolated test room was used');
  check(!errors.length,'no browser exceptions '+errors.join(' '));
  console.log(checks+' live guide checks passed');
} catch (err) {
  for (const [i,page] of pages.entries()) {
    await shot(page,'failure-'+i).catch(()=>{});
    console.error(await page.locator('#liveOnTour').textContent({timeout:1000}).catch(()=>''),errors);
  }
  throw err;
} finally { await browser.close(); }
