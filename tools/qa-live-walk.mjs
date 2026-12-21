// node tools/qa-live-walk.mjs [http://localhost:8642/ or the published site]
// Use a fresh link-only group with two independent browser sessions. All room
// traffic uses the real service. Never open a connection to the public lobby.
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { browserOptions } from './browser.mjs';

const site = new URL(process.argv[2] || 'http://localhost:8642/');
site.hash = site.search = '';
if (!site.pathname.endsWith('/')) site.pathname += '/';
const daylight = '#lang=en&mode=real&year=2026&date=2026-10-20&time=840';
const out = join(dirname(fileURLToPath(import.meta.url)), '..', 'qa');
mkdirSync(out,{recursive:true});
const browser = await chromium.launch(browserOptions);
const errors = [], pages = [], rooms = [];
const iris = {name:'Iris',avatar:'mei',color:'#58dcc7'};
const rowan = {name:'Rowan',avatar:'marcus',color:'#ffbb62'};
let checks=0;
function check(ok,label) {
  assert.ok(ok,label);
  console.log('PASS',label);
  checks++;
}
async function shot(page,name) {
  await page.mouse.move(0,0);
  await page.screenshot({path:join(out,'live-'+name+'.png')});
}
async function open(url,profile,roomChoice) {
  const context = await browser.newContext({
    locale:'en-CA', viewport:profile===iris ? {width:1520,height:960} : {width:1280,height:800},
    deviceScaleFactor:1, reducedMotion:'no-preference',
  });
  const page = await context.newPage();
  pages.push(page);
  page.setDefaultTimeout(30000);
  page.on('pageerror',err=>errors.push(err.message));
  page.on('websocket',ws=>rooms.push(new URL(ws.url()).pathname.split('/').pop()));
  await page.addInitScript(()=>{
    Object.defineProperty(navigator,'clipboard',{configurable:true,value:{
      async writeText(link) { window.__qaCopiedRoom = link; },
    }});
    // Fail closed before a bad room selection can send a profile to campus.
    const Native = WebSocket;
    window.WebSocket = class extends Native {
      constructor(url,...rest) {
        const path = new URL(url,location.href).pathname;
        if (!/^\/v1\/rooms\/[a-f0-9]{12}$/.test(path)) throw new Error('Expected a fresh test group');
        if (window.__qaOffline) throw new Error('Simulated loss of connectivity');
        super(url,...rest);
        window.__qaSocket = this;
      }
    };
  });
  await page.route('https://api.open-meteo.com/**',route=>route.fulfill({
    json:{current:{temperature_2m:15,weather_code:0,cloud_cover:5}},
  }));
  await page.goto(url+daylight,{timeout:90000});
  await page.waitForFunction(()=>window.twin?.frames>0,null,{timeout:90000});
  await page.waitForSelector('#loading',{state:'detached'});
  await page.waitForSelector('#liveJoin');
  check(await page.inputValue('#liveRoom')===roomChoice,roomChoice+' group selected before joining');
  check(!await page.inputValue('#liveYear') && !await page.inputValue('#liveMajor'),'year and major are optional');
  for (const sel of ['#liveFaces button[data-id="'+profile.avatar+'"]','#liveColors button[data-color="'+profile.color+'"]']) {
    await page.click(sel);
    assert.equal(await page.getAttribute(sel,'aria-pressed'),'true');
  }
  return page;
}
async function enter(page,name) {
  await page.fill('#liveName',name);
  await page.click('#liveEnter');
}
async function ready(page) {
  await page.waitForSelector('#liveHUD',{timeout:60000});
  await page.waitForSelector('#liveJoin',{state:'hidden'});
}
async function send(page,text) {
  await page.bringToFront();
  if (!await page.isVisible('#liveChat')) await page.click('#liveChatBtn');
  await page.fill('#liveInput',text);
  await page.click('#liveSend');
  await Promise.all(pages.map(p=>p.waitForFunction(text=>{
    return [...document.querySelectorAll('.live-say')].some(el=>!el.hidden && el.textContent===text);
  },text,{timeout:10000})));
}
async function checkPair(page) {
  await page.bringToFront();
  await page.waitForFunction(()=>{
    const tags=[...document.querySelectorAll('#liveTags .live-tag')];
    return tags.length===2 && tags.every(tag=>{
      const rig=twin.scene.getObjectByName('visitor-'+tag.dataset.id);
      return !tag.hidden && rig?.visible && rig.getObjectByName('VisitorCap')?.visible;
    });
  },null,{timeout:60000});
  const pair = await page.evaluate(()=>[...document.querySelectorAll('#liveTags .live-tag')].map(tag=>{
    const rig=twin.scene.getObjectByName('visitor-'+tag.dataset.id);
    const cap=rig.getObjectByName('VisitorCap');
    const clip=cap.getWorldPosition(cap.position.clone()).project(twin.camera);
    const r=tag.querySelector('b').getBoundingClientRect();
    return {id:tag.dataset.id, name:tag.querySelector('b').textContent,
      tint:'#'+cap.material.color.getHexString(), x:(clip.x+1)/2, y:(1-clip.y)/2,
      label:(r.left+r.right)/(2*innerWidth), visible:r.width>0 && r.left>=0 &&
        r.right<=innerWidth && r.top>=0 && r.bottom<innerHeight && Math.abs(clip.z)<1};
  }));
  const rows=[iris,rowan].map(g=>pair.find(p=>p.name===g.name && p.tint===g.color));
  check(rows.every(p=>p?.visible && p.x>.05 && p.x<.95 && p.y>.05 && p.y<.95 &&
    Math.abs(p.x-p.label)<.1),'both visitors have matching coloured caps and visible name labels');
  const [a,b]=rows;
  check(Math.abs(a.x-b.x)>.24 && Math.abs(a.y-b.y)<.15 && Math.abs((a.x+b.x)/2-.5)<.1,
    'greeting camera frames the two visitors side by side');
  return rows.map(r=>r.id);
}
async function positions(page,ids) {
  return page.evaluate(ids=>ids.map(id=>{
    const rig=twin.scene.getObjectByName('visitor-'+id);
    if (!rig?.visible) return null;
    const p=rig.getWorldPosition(rig.position.clone());
    return {x:p.x,z:p.z};
  }),ids);
}
const gap = (a,b) => Math.hypot(a.x-b.x,a.z-b.z);
async function readBoth(ids) { return Promise.all(pages.map(p=>positions(p,ids))); }

try {
  const leader = await open(site.href+'?join=new',iris,'new');
  await enter(leader,iris.name);
  await ready(leader);
  await leader.click('#liveInvite');
  await leader.waitForFunction(()=>!!window.__qaCopiedRoom);
  const invitation = new URL(await leader.evaluate(()=>window.__qaCopiedRoom));
  const code = invitation.searchParams.get('join');
  check(invitation.origin===site.origin && invitation.pathname===site.pathname &&
    /^[a-f0-9]{12}$/.test(code) && !invitation.hash && rooms[0]===code,
    'new group invitation points to the actual random room');
  const follower = await open(invitation.href,rowan,'invite');
  await enter(follower,iris.name);
  await follower.waitForSelector('#liveError');
  check(/nickname.*in use/i.test(await follower.textContent('#liveError')) &&
    await follower.isEnabled('#liveName') && !await follower.isVisible('#liveHUD'),
    'duplicate nickname rejected without entering the room');
  await enter(follower,rowan.name);
  await ready(follower);
  check(leader.context()!==follower.context() && rooms.length>=3 && rooms.every(r=>r===code),
    'edited nickname joins the same invitation from another browser context');

  const ids=await checkPair(leader);
  assert.deepEqual(await checkPair(follower),ids);
  await send(leader,'Walk to IC together?');
  await send(follower,'Sure! I’ll follow you.');
  await follower.click('#liveWave');
  await leader.bringToFront();
  await leader.waitForSelector('.live-tag.waving[data-id="'+ids[1]+'"]');
  await leader.waitForTimeout(760);
  await shot(leader,'pair');
  await leader.click('#liveChatClose');
  await shot(leader,'pair-wide');
  const init = await readBoth(ids);
  await follower.bringToFront();
  await follower.click('#liveRosterBtn');
  const follow = follower.locator('#liveRoster .live-person[data-id="'+ids[0]+'"] .live-follow');
  await follow.click();
  check(await follow.getAttribute('aria-pressed')==='true','Rowan follows Iris');
  await follower.click('#liveRosterClose');
  await follower.waitForSelector('#liveRoster',{state:'hidden'});

  await leader.bringToFront();
  await leader.click('#liveDestBtn');
  const destination = leader.locator('#liveDest');
  await destination.waitFor();
  const ic = await destination.locator('option').evaluateAll(items=>
    items.find(o=>o.textContent.includes('Instructional Centre'))?.value);
  check(!!ic,'building picker lists the Instructional Centre');
  await destination.selectOption(ic);
  await shot(leader,'destination');
  await leader.click('#liveGo');

  // Both clients must see both rigs travel. Compare the four 3D positions,
  // allowing for the network tick and interpolation on the receiving client.
  let arrived=false, travelled;
  const deadline=Date.now()+30000;
  while (Date.now()<deadline) {
    await delay(150);
    const current=await readBoth(ids);
    if (current.flat().some(p=>!p)) continue;
    travelled=current.map((row,i)=>row.map((p,j)=>gap(p,init[i][j])));
    if (travelled.flat().every(d=>d>4) && ids.every((_,j)=>gap(current[0][j],current[1][j])<1.6) &&
        current.every(([a,b])=>gap(a,b)<6)) {
      arrived=true;
      break;
    }
  }
  check(arrived,'both visitors travel over 4 m and stay synchronized in both scenes · '+JSON.stringify(travelled));
  check(await follow.getAttribute('aria-pressed')==='true','follow stays active during the automatic walk');
  await shot(leader,'destination-walk');
  await follower.bringToFront();
  await shot(follower,'following');
  await follower.locator('#liveHUD').focus();
  const before=(await positions(follower,ids))[1];
  await follower.keyboard.down('KeyD');
  try {
    await follower.waitForFunction(({id,before})=>{
      const rig=twin.scene.getObjectByName('visitor-'+id);
      if (!rig?.visible || !document.getElementById('liveFollowing').hidden) return false;
      const p=rig.getWorldPosition(rig.position.clone());
      return Math.hypot(p.x-before.x,p.z-before.z)>.4;
    },{id:ids[1],before},{timeout:10000});
  } finally { await follower.keyboard.up('KeyD'); }
  check(await follow.getAttribute('aria-pressed')==='false','manual movement interrupts following');
  // Simulate the creator losing connectivity, including all automatic
  // retries. Manual retry must rejoin the original group, never the lobby.
  await leader.bringToFront();
  await leader.evaluate(()=>{window.__qaOffline=true; window.__qaSocket.close();});
  await leader.waitForSelector('#liveJoin',{timeout:35000});
  check(await leader.inputValue('#liveRoom')==='invite' && await leader.inputValue('#liveName')===iris.name,
    'failed reconnect keeps the creator’s original group and nickname');
  await leader.click('#liveEnter');
  await leader.waitForSelector('#liveError');
  await leader.evaluate(()=>{window.__qaOffline=false;});
  await leader.click('#liveEnter');
  await ready(leader);
  await leader.waitForFunction(()=>document.getElementById('liveCount').textContent.startsWith('2 /'));
  check(rooms.every(r=>r===code),'manual retry after a socket error rejoins the same group');
  for (const page of [follower,leader]) {
    await page.click('#liveExit');
    await page.waitForSelector('#liveHUD',{state:'hidden'});
  }
  check(!errors.length,'no browser exceptions '+errors.join(' '));
  console.log(checks+' paired walk checks passed');
} catch (e) {
  for (const [index,page] of pages.entries()) {
    await shot(page,'walk-failure-'+index).catch(()=>{});
  }
  throw e;
} finally { await browser.close(); }
