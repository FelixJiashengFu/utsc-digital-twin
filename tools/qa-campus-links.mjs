// Check invitation handling without entering a public room or touching
// the system clipboard. Only the one newly created group can connect.
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {chromium} from 'playwright-core';
import {browserOptions} from './browser.mjs';
import {mkdirSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
const url=new URL(process.argv[2]||'http://localhost:8642/'),code=randomBytes(6).toString('hex');
const browser=await chromium.launch(browserOptions);
const out=new URL('../qa/',import.meta.url);mkdirSync(out,{recursive:true});
const screenshot=(page,key)=>page.screenshot({path:fileURLToPath(new URL('links-'+key+'.png',out))});
const failures=[],sent=[];
async function open(which,lang,activity,width,height,joining) {
  const page=await browser.newPage({viewport:{width,height},locale:lang==='en'?'en-CA':'zh-CN',serviceWorkers:'block'});
  page.on('pageerror',e=>failures.push(e.message));
  page.on('websocket',socket=>{
    socket.on('framesent',e=>sent.push(JSON.parse(e.payload.toString())));
  });
  await page.addInitScript(expected=>{
    const W=window.WebSocket;
    window.WebSocket=class extends W {
      constructor(url,...extra){
        if(!expected || new URL(url).pathname!==expected) throw Error('Unexpected room');
        super(url,...extra);
      }
    };
    Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async t=>{window.copiedLink=t;}}});
  },joining?'/v1/rooms/'+code:null);
  await page.route('**/*',r=>{
    const req=r.request(),u=new URL(req.url());
    if(u.origin==='https://api.open-meteo.com') return r.fulfill({json:{current:{cloud_cover:11,temperature_2m:16,weather_code:0}}});
    if(u.origin===url.origin && req.method()==='GET' && !u.pathname.includes('/api/')) return r.continue();
    failures.push('unexpected network request');return r.abort();
  });
  const link=new URL(url);
  link.search='?lang='+lang+'&join='+which+'&activity='+activity;
  await page.goto(link.href,{timeout:80000});
  await page.waitForSelector('#liveJoin[open]',{timeout:55000});
  await page.waitForSelector('#loading',{state:'detached'});
  assert.equal(await page.inputValue('#liveRoom'),which==='campus'||which==='new'?which:'invite');
  assert.equal(await page.innerText('#liveTitle'),lang==='en'?'Join live campus':'多人校园');
  assert.equal(await page.locator('#liveWear option').count(),6);
  const fit=await page.evaluate(()=>[...document.querySelectorAll('#liveJoin, #liveWear, #liveRoom')].every(el=>{
    const r=el.getBoundingClientRect();
    return r.left>=-.5 && r.right<=innerWidth+.5;
  }));
  assert.ok(fit);
  if(width===320) {
    assert.ok(await page.evaluate(()=>{
      const dialog=document.querySelector('#liveJoin').getBoundingClientRect();
      const enter=document.querySelector('#liveEnter').getBoundingClientRect();
      return enter.bottom<=dialog.bottom+1 && enter.right<=innerWidth;
    }),'all of the entry button is visible at 320 px');
  }
  await screenshot(page,which==='campus'?'public':which==='new'?'group':lang);
  if(!joining) await page.close();
  return page;
}
let page;
try {
  await open('campus','zh','concert',390,844,false);
  await open('new','en','trail',320,568,false);
  assert.equal(sent.length,0);
  console.log('PASS · public and new group URLs open the right form with zero socket traffic');
  for(const [lang,event] of [['en','coffee'],['zh','trail']]) {
    page=await open(code,lang,event,lang==='en'?1260:390,lang==='en'?806:844,true);
    const name=lang==='en'?'Willow':'海棠';
    await page.fill('#liveName',name);
    await page.selectOption('#liveWear','knit');
    await page.click('#liveEnter');
    const card=event==='trail'?'#trailBook':'#dayPanel';
    await page.waitForSelector(card+'[open]');
    await page.waitForFunction(()=>!!twin.scene.getObjectByName('Wearable-knit'));
    const joinedURL=new URL(page.url());
    assert.ok(!joinedURL.searchParams.has('join') && !joinedURL.searchParams.has('activity'));
    await screenshot(page,lang+'-activity');
    if(event==='coffee') {
      assert.equal(await page.innerText('#dayCategory'),'Coffee cart');
      assert.equal(await page.locator('[data-event]').count(),5);
      await page.click('#dayCancel');
    } else await page.click('#trailClose');
    await page.click('#liveInvite');
    await page.waitForFunction(()=>!!window.copiedLink);
    const invite=new URL(await page.evaluate(()=>window.copiedLink));
    assert.equal(invite.searchParams.get('join'),code);
    assert.deepEqual([...invite.searchParams.keys()].sort(),['join','lang']);
    assert.equal(invite.searchParams.get('lang'),lang);
    assert.equal(invite.hash,'');
    console.log('PASS · '+lang+' event deep link, intentional join and exact room-only invitation');
    if(lang==='en') {
      await page.click('#liveGuideBtn');
      await page.click('#liveExperts [data-guide="lina"]');
      await page.click('#livePrivate');
      await page.waitForSelector('#guideDialog[open]');
      await page.waitForFunction(()=>document.querySelector('#guideName').textContent==='Lina');
      await page.click('#guideSettingsBtn');
      await page.selectOption('#guideProvider','map');
      await page.click('#guideSave');
      await page.locator('#guideLog .guide-prompts button').first().click();
      await page.waitForSelector('#guideLog .guide-route[data-activity="coffee"]');
      await screenshot(page,'private');
      await page.click('#guideLog .guide-route[data-activity="coffee"]');
      await page.waitForSelector('#dayPanel[open]');
      assert.equal(await page.innerText('#dayCategory'),'Coffee cart');
      await page.click('#dayCancel');
      assert.ok(!sent.some(m=>['chat','ask','festival','tour'].includes(m.type)));
      console.log('PASS · private host opens preview without room chat, model calls or booking');
    }
    await page.click('#liveExit');
    await page.waitForSelector('#liveHUD',{state:'hidden'});
    await page.close();
  }
  assert.deepEqual(failures,[]);
  console.log('PASS · no unintended network calls or script errors');
} catch(e) {
  if(page && !page.isClosed()) await screenshot(page,'failure').catch(()=>{});
  console.error(failures);throw e;
} finally {await browser.close();}
