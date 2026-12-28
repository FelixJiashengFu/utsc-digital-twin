// Interaction checks against the exact static build or a published Pages URL.
// Use isolated contexts, a synthetic campus position, and real DOM controls.
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { browserOptions } from './browser.mjs';

const url = process.argv[2] || 'http://localhost:8642/';
const out = new URL('../qa/',import.meta.url);
mkdirSync(out,{recursive:true});
const browser = await chromium.launch(browserOptions);
let passed = 0;
const errors=[];
function check(condition, label) {
  assert.ok(condition,label);
  console.log('PASS',label);
  passed++;
}
async function open(width,height) {
  const page = await browser.newPage({
    viewport:{width,height}, reducedMotion:'reduce', isMobile:width<=600, hasTouch:width<=600,
    geolocation:{latitude:43.785,longitude:-79.1865}, permissions:['geolocation'],
  });
  page.setDefaultTimeout(10000);
  page.on('pageerror',e=>{ console.error(e); errors.push(String(e)); });
  page.on('console',m=>{ if (m.type()==='error') errors.push(m.text()); });
  page.on('response',r=>{
    if (r.url().startsWith(url) && r.status() >= 400) errors.push(r.url());
  });
  await page.goto(url);
  await ready(page);
  return page;
}
async function ready(page) {
  await page.waitForFunction(()=>window.twin?.frames && !twin.controls.anim, null, {timeout:45000});
  await page.locator('#loading').waitFor({state:'detached'});
}
async function search(p,q) {
  await p.fill('#search',q);
  await p.press('#search','Enter');
  await p.waitForFunction(()=>!twin.controls.anim);
}
async function shot(p,name) {
  await p.mouse.move(0,0);
  await p.waitForTimeout(250);
  await p.screenshot({path:fileURLToPath(new URL(name+'.png',out))});
}
async function pinsVisible(p) {
  return p.evaluate(()=>{
    const card = document.querySelector('#card').getBoundingClientRect();
    return ['#pinStart','.pe-bubble'].every(s=>{
      const el = document.querySelector(s), b = el.getBoundingClientRect();
      const x=b.left+b.width/2,y=b.top+b.height/2;
      return getComputedStyle(el).visibility!=='hidden' && b.width && b.left>=0 && b.right<=innerWidth &&
        b.top>=0 && b.bottom<=innerHeight && (x<card.left || y<card.top) &&
        !document.elementFromPoint(x,y)?.closest('.mapctl,.walkbar,#dock,.dir,#legend');
    });
  });
}
try {
  const p = await open(1440,900);
  const click = selector => p.locator(selector).click();
  const get = selector => p.textContent(selector);
  const walk = () => p.evaluate(()=> {
    const r = twin.state.walk.route;
    return r && {time:r.time, flags:r.flags};
  });
  check(await get('#dirCount')==='45','campus directory');
  await click('[data-scope=places]');
  check(await get('#dirCount')==='104','places include CoCo and consolidate two duplicate food-court pins');
  await search(p,'星巴克');
  check(await get('#card h2')==='Starbucks' && !!await walk(),'walk to a POI');
  await click('.save');
  await p.reload(); await ready(p);
  await click('[data-scope=saved]');
  check(await get('#dirCount')==='1' && (await get('.dir-item')).includes('Starbucks'),'saved place persists across reload');
  await click('.dir-item'); await click('.save');
  check(await get('#dirCount')==='0','saved place can be removed');
  await click('[data-scope=buildings]');
  await p.fill('#search','<img src=x>');
  check(await get('#dirCount')==='0' && !await p.locator('#dirList img').count(),'empty result escapes query');
  await click('#wbPick'); await search(p,'IC');
  check((await get('#wbFrom')).includes('Instructional Centre'),'pick a building as origin by exact code');
  await search(p,'化学');
  check(await get('#card h2')==='Environmental Science & Chemistry Building','Chinese search in English');
  await click('#walkOptions'); await click('#resetStart');
  const before = await walk();
  check(before.flags & 1,'EV route initially uses stairs');
  await click('#walkOptions'); await p.check('#avoid');
  const after = await walk();
  check(after && !(after.flags & 1) && after.time >= before.time,'avoidance recomputes the active route');
  await p.selectOption('#pace','3.5 km/h');
  check(Math.abs((await walk()).time * 3.5 - after.time * 5) < .001,'pace is applied exactly once');
  await click('#walkOptions');
  await click('#wbIso');
  await p.selectOption('#season','10-20');
  await click('[data-mode=relief]');
  check(!await p.isChecked('[data-layer=trees]') && await p.isDisabled('[data-layer=trees]'),'terrain reveals contours');
  await click('#langBtn');
  await click('#shareBtn');
  const link = await p.inputValue('#shareURL');
  check(link.startsWith(url+'#') && !link.includes('Starbucks'),'share is a fragment without saved places');
  await p.goto(link);
  await p.reload(); await ready(p);
  check(await p.evaluate(()=>{
    const s=twin.state;
    return s.lang==='zh' && s.mode==='relief' && s.minutes===840 && s.day.m===9 && s.walk.iso && s.walk.avoid &&
      s.walk.pace===3.5 && s.walk.route && twin.data.info[s.sel.info].code==='EV';
  }),'shared settings and destination survive reload');
  await click('#wbIso'); await click('[data-mode=real]');
  check(await p.isChecked('[data-layer=trees]'),'leaving relief restores tree choice');
  await search(p,'ML');
  check(!await walk() && (await get('.walk-block')).includes('没有连通') && !await p.isVisible('#pinEnd'),'unreachable route clears old line and pin');
  await click('.wk-options'); await p.uncheck('#avoid'); await p.selectOption('#pace','5 km/h');
  await click('#walkOptions'); await click('.wk-fit');
  await p.waitForFunction(()=>!twin.controls.anim);
  check(await pinsVisible(p),'desktop route framing keeps both endpoints exposed');
  await shot(p,'explore-zh');
  await click('#shareBtn');
  const fitLink = await p.inputValue('#shareURL');
  check(fitLink.includes('fit=1') && !fitLink.includes('view='),'route sharing adapts to the receiving screen');
  await click('#shareClose');
  await p.locator('.profile input').press('End');
  check(await p.isVisible('#profilePin') && (await get('.profile output')).includes('·'),'profile scrubber moves map marker');
  await click('#wbLoc');
  await p.waitForFunction(()=>twin.state.walk.start.name.key==='walkMyLoc');
  await click('#shareBtn');
  const privateLink = new URLSearchParams(new URL(await p.inputValue('#shareURL')).hash.slice(1));
  check(!privateLink.has('from') && !privateLink.has('view') && privateLink.has('to'),'GPS origin and camera omitted');
  await p.keyboard.press('Escape');
  check(await p.isVisible('#card'),'closing dialog leaves selection intact');
  await click('.card-close');
  await click('#focusBtn');
  check(!await p.isVisible('#dock') && !await p.isVisible('#labels'),'focus mode');
  await p.keyboard.press('Escape');
  await click('[data-preset=valley]');
  await p.waitForFunction(()=>!twin.controls.anim);
  check(await p.evaluate(()=>twin.controls.target.z>450),'ravine preset');
  await click('#miniMap');
  await p.waitForFunction(()=>!twin.controls.anim);
  check(await p.evaluate(()=>Math.abs(twin.controls.target.z)<180),'inset moves the camera');
  await click('#tourBtn'); await click('#tourNext');
  check(await p.evaluate(()=>twin.state.tour?.k===1),'guided tour advances');
  await click('#tourEnd');
  await p.goto(url+'#IC'); await p.waitForFunction(()=>twin.data.info[twin.state.sel?.info]?.code==='IC');
  check(await get('#card h2')==='教学中心','legacy building hash');
  await p.close();
  for (const [width,height] of [[320,568],[390,844],[768,1024],[1024,768],[844,390]]) {
    const phone=await open(width,height);
    if (width === 390) {
      await phone.goto(fitLink);
      await phone.waitForFunction(()=>twin.controls.viewName==='route' && !twin.controls.anim);
      check(await pinsVisible(phone),'desktop route link automatically fits on a phone');
      await phone.click('#langBtn');
    }
    await search(phone,'ML');
    await phone.locator('.wk-fit').click();
    await phone.waitForFunction(()=>!twin.controls.anim);
    await shot(phone,'explore-'+width);
    const fits = await phone.evaluate(()=> {
      const bounds = ['#walkbar','#dock','.topbar','#card'].map(s=>document.querySelector(s).getBoundingClientRect());
      return bounds.every(b=>b.left>=0 && b.right<=innerWidth+1 && b.bottom<=innerHeight+1 && b.height>0);
    });
    check(fits && await pinsVisible(phone),width+' × '+height+' panels and route fit');
    await phone.click('#langBtn');
    check((await phone.textContent('#card h2')).includes('米勒'),width+'px language switch');
    await phone.close();
  }
  check(!errors.length,'no uncaught errors or failed local assets '+errors.join(' '));
  console.log(passed+' browser checks passed');
} finally {
  await browser.close();
}
