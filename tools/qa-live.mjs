// Two independent clients and real room transport. Run with a live-capable
// preview (default http://localhost:8642/) or pass the deployed site URL.
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { browserOptions } from './browser.mjs';

const site = new URL(process.argv[2] || 'http://localhost:8642/');
site.search = site.hash = '';
if (!site.pathname.endsWith('/')) site.pathname += '/';
const room = randomBytes(6).toString('hex');
const out = join(dirname(fileURLToPath(import.meta.url)), '..', 'qa');
mkdirSync(out,{recursive:true});
const profiles = [
  {lang:'en',name:'QA Maple',year:'2024',major:'Test Arts',width:1366,height:840},
  {lang:'zh',name:'QA Cedar',year:'2025',major:'测试化学',width:390,height:844},
];
const browser = await chromium.launch(browserOptions);
const pages = [], errors = [];
let checks = 0;
function check(ok, label) {
  assert.ok(ok,label);
  console.log('PASS',label);
  checks++;
}
async function until(label, predicate, timeout=15000) {
  const end = Date.now()+timeout;
  do {
    if (await predicate()) return;
    await delay(90);
  } while (Date.now()<end);
  throw new Error('Timeout waiting for '+label);
}
async function shot(page,name) {
  await page.screenshot({path:join(out,'live-'+name+'.png')});
}
async function visitor(profile) {
  const {lang,name,year,major,width,height} = profile, phone=width<600;
  const context = await browser.newContext({
    viewport:{width,height}, isMobile:phone, hasTouch:phone, deviceScaleFactor:1,
    locale:phone?'zh-CN':'en-CA', reducedMotion:'no-preference',
  });
  const page = await context.newPage();
  pages.push(page);
  page.setDefaultTimeout(30000);
  page.on('pageerror',e=>errors.push(e.message));
  // Capture the share payload without reading or replacing the OS clipboard.
  await page.addInitScript(()=>{
    Object.defineProperty(navigator,'clipboard',{configurable:true,value:{
      async writeText(text) { window.__qaInvite = text; },
    }});
  });
  await page.route('https://api.open-meteo.com/**',route=>route.fulfill({
    json:{current:{temperature_2m:12,weather_code:1,cloud_cover:10}},
  }));
  await page.goto(site.href+'?lang='+lang+'&join='+room,{timeout:90000});
  await page.waitForFunction(()=>window.twin?.frames>0,null,{timeout:90000});
  await page.waitForSelector('#loading',{state:'detached'});
  await page.waitForSelector('#liveJoin');
  check((await page.getAttribute('html','lang')).startsWith(lang),lang+' room link opens the join dialog');
  await page.fill('#liveName',name);
  await page.fill('#liveYear',year);
  await page.fill('#liveMajor',major);
  await page.click('#liveEnter');
  await page.waitForSelector('#liveHUD',{timeout:60000});
  return page;
}
async function count(page,n) {
  await page.waitForFunction(n=>document.querySelector('#liveCount')?.textContent.match(/\d+/g)?.includes(String(n)),n);
}
async function panel(page,id,show) {
  if ((await page.isVisible(id))!==show) await page.click(id+'Btn');
  await page.waitForSelector(id,{state:show?'visible':'hidden'});
}
async function inspect(page,other) {
  await panel(page,'#liveRoster',true);
  const row = page.locator('#liveRoster .live-person[data-id]').filter({hasText:other.name});
  await row.waitFor();
  const text = await row.textContent();
  check([other.name,other.year,other.major].every(s=>text.includes(s)),other.name+' profile visible to the other visitor');
  for (const action of ['follow','meet','mute']) await row.locator('.live-'+action).waitFor();
  const id = await row.getAttribute('data-id');
  assert.ok(id);
  return {id,row};
}
async function position(page,id) {
  return page.evaluate(id=>{
    const rig=twin.scene.getObjectByName('visitor-'+id);
    if (!rig) return null;
    const v=rig.getWorldPosition(rig.position.clone());
    return {x:v.x,z:v.z};
  },id);
}
const distance = (a,b) => a && b ? Math.hypot(a.x-b.x,a.z-b.z) : Infinity;
async function keyboard(page,id,key,metres) {
  await page.bringToFront();
  await page.evaluate(()=>document.activeElement?.blur());
  const before=await position(page,id);
  await page.keyboard.down(key);
  try {
    await until('keyboard movement',async()=>{
      const now=await position(page,id);
      return now && distance(before,now)>metres;
    });
  } finally { await page.keyboard.up(key); }
}
async function stick(page,id) {
  await page.bringToFront();
  const control=page.locator('#liveStick');
  await control.waitFor();
  const b=await control.boundingBox();
  const x=b.x+b.width/2, y=b.y+b.height/2;
  const before=await position(page,id);
  // Playwright's tap helper releases immediately. Keep a real touch active
  // through several animation frames so pointer capture and gait both run.
  const cdp=await page.context().newCDPSession(page);
  const touch=(type,dy=0)=>cdp.send('Input.dispatchTouchEvent',{
    type,touchPoints:type==='touchEnd'?[]:[{x,y:y+dy,id:1}],
  });
  try {
    await touch('touchStart');
    await touch('touchMove',-b.height*.4);
    await until('touch movement',async()=>{
      const now=await position(page,id);
      return now && distance(before,now)>1.1;
    });
  } finally { await touch('touchEnd'); await cdp.detach(); }
}
async function verifySync(source,remote,id,before) {
  await remote.bringToFront();
  await until('remote movement',async()=>{
    const here=await position(source,id), there=await position(remote,id);
    return here && there && distance(before,there)>.6 && distance(here,there)<.65;
  });
  check(true,(source===pages[0]?'desktop W':'phone stick')+' moves the same visitor on both clients');
}
async function chat(sender,recipient,text) {
  await sender.bringToFront();
  await sender.fill('#liveInput',text);
  await sender.click('#liveSend');
  for (const page of [sender,recipient]) {
    await page.waitForFunction(msg=>document.querySelector('#liveMessages')?.textContent.includes(msg),text);
    assert.equal(await page.locator('#liveMessages [data-live-markup]').count(),0);
  }
  check(true,'public text echoed and delivered without interpreting markup');
}

try {
  const desktop = await visitor(profiles[0]);
  await count(desktop,1);
  const phone = await visitor(profiles[1]);
  await Promise.all(pages.map(page=>count(page,2)));
  check(desktop.context()!==phone.context(),'two browser contexts share one room');
  const mobileGuest = await inspect(desktop,profiles[1]);
  const deskGuest = await inspect(phone,profiles[0]);
  check(deskGuest.id!==mobileGuest.id,'server assigns distinct IDs');
  const a=deskGuest.id, b=mobileGuest.id;
  for (const page of pages) {
    await page.bringToFront();
    await page.waitForFunction(ids=>ids.every(id=>twin.scene.getObjectByName('visitor-'+id)),[a,b],{timeout:60000});
  }
  await shot(desktop,'roster');
  await shot(phone,'phone-roster');
  await desktop.bringToFront();
  await desktop.click('#liveInvite');
  await until('room invitation',()=>desktop.evaluate(()=>!!(window.__qaInvite || document.querySelector('#liveLink')?.value)));
  const href=await desktop.evaluate(()=>window.__qaInvite || document.querySelector('#liveLink').value);
  const link=new URL(href);
  check(link.origin===site.origin && link.pathname===site.pathname && link.searchParams.get('join')===room &&
    [...link.searchParams].every(([k,v])=>(k==='join' && v===room) || (k==='lang' && ['en','zh'].includes(v))) &&
    !link.hash && !link.username && !link.password,
    'invitation contains only the room and optional language');
  await panel(desktop,'#liveRoster',true);
  const mute=mobileGuest.row.locator('.live-mute');
  await mute.click();
  check(await mute.getAttribute('aria-pressed')==='true','mute can be enabled for one peer');
  await mute.click();
  check(await mute.getAttribute('aria-pressed')==='false','mute can be reversed');
  for (const page of pages) {
    await panel(page,'#liveRoster',false);
    await panel(page,'#liveChat',false);
  }
  await desktop.click('#liveWave');
  await phone.bringToFront();
  await phone.waitForFunction(id=>[...document.querySelectorAll('.live-tag.waving')].some(el=>el.dataset.id===id),a,{timeout:10000});
  check(true,'wave reaches remote 3D label');
  const oldA=await position(phone,a);
  await keyboard(desktop,a,'KeyW',6);
  await verifySync(desktop,phone,a,oldA);
  const oldB=await position(desktop,b);
  await stick(phone,b);
  await verifySync(phone,desktop,b,oldB);
  await shot(phone,'stick');
  for (const page of pages) await panel(page,'#liveChat',true);
  await chat(desktop,phone,'Hello <b data-live-markup>campus</b>!');
  await chat(phone,desktop,'你好，校园见！');
  await shot(phone,'phone-chat');
  await shot(desktop,'desktop-chat');
  for (const page of pages) await panel(page,'#liveChat',false);

  await desktop.bringToFront();
  await panel(desktop,'#liveRoster',true);
  const follow=mobileGuest.row.locator('.live-follow');
  await follow.click();
  check(await follow.getAttribute('aria-pressed')==='true','follow engages for the selected visitor');
  await follow.click();
  check(await follow.getAttribute('aria-pressed')==='false','unfollow releases the camera');
  const beforeMeet=await position(desktop,a);
  await mobileGuest.row.locator('.live-meet').click();
  for (const page of pages) {
    await page.bringToFront();
    await until('rendezvous on both clients',async()=>{
      const one=await position(page,a), two=await position(page,b);
      const d=distance(one,two);
      return d>.8 && d<2.8 && distance(beforeMeet,one)>.5;
    });
  }
  check(true,'meet moves the requester near the selected visitor on both clients');
  await panel(desktop,'#liveRoster',false);
  await shot(desktop,'together');
  await phone.click('#liveExit');
  await phone.waitForSelector('#liveHUD',{state:'hidden'});
  await desktop.bringToFront();
  await count(desktop,1);
  await desktop.waitForFunction(id=>!twin.scene.getObjectByName('visitor-'+id),b);
  check(!!await position(desktop,a),'departure removes the remote rig and preserves the local one');
  await desktop.click('#liveExit');
  await desktop.waitForSelector('#liveHUD',{state:'hidden'});
  for (const page of pages) {
    await page.bringToFront();
    await page.fill('#search','EV');
    await page.press('#search','Enter');
    await page.waitForFunction(()=>twin.controls.enabled && twin.data.info[twin.state.sel?.info]?.code==='EV');
    check(await page.isVisible('#card'),'ordinary map search and building card restored after leaving');
  }
  check(errors.length===0,'no page exceptions '+errors.join(' '));
  console.log(checks+' multiplayer browser checks passed');
} catch (e) {
  for (const [i,page] of pages.entries()) await shot(page,'failure-'+i).catch(()=>{});
  throw e;
} finally {
  await browser.close();
}
