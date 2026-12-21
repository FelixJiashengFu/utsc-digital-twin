// Run against dist or a Pages URL. Model traffic stays inside Playwright.
// With --live-ollama, also send a public campus question to a configured local relay.
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { browserOptions } from './browser.mjs';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const base = process.argv[2] || 'http://localhost:8642/';
const out = new URL('../qa/',import.meta.url);
mkdirSync(out,{recursive:true});
const browser = await chromium.launch(browserOptions);
const errors = [], requests = [], files = [];
let count = 0;
function check(ok, name) { assert.ok(ok,name); console.log('PASS',name); count++; }
const local = ['127.0.0.1','localhost'].includes(new URL(base).hostname);
const live = process.argv.includes('--live-ollama');
if (live && !local) throw new Error('Only use --live-ollama with a local preview.');
try {
  const page = await browser.newPage({viewport:{width:1366,height:840},reducedMotion:'reduce'});
  page.setDefaultTimeout(30000);
  const click = selector => page.locator(selector).click();
  const read = selector => page.locator(selector).textContent();
  const mode = provider => page.selectOption('#guideProvider',provider);
  const shot = async name => {
    await page.mouse.move(0,0);
    await page.waitForTimeout(180);
    await page.screenshot({path:fileURLToPath(new URL('guide-'+name+'.png',out))});
  };
  const ready = async () => {
    await page.waitForFunction(()=>window.twin?.frames && !twin.controls.anim,null,{timeout:90000});
    await page.waitForSelector('#loading',{state:'detached'});
  };
  const portrait = async name => {
    await page.waitForFunction(n=>document.querySelector('#guideDialog').open &&
      document.querySelector('#guideName').textContent===n && !document.querySelector('#guideLoad').textContent,name);
    check(await page.isVisible('#guidePortrait'),name+' GLB rendered');
  };
  const toMap = async () => {
    await click('#guideSettingsBtn');
    await mode('map');
    await page.check('#guideApplyAll');
    await click('#guideSave');
  };
  const send = async text => {
    await page.fill('#guideInput',text);
    await page.press('#guideInput','Enter');
  };
  const completed = () => page.waitForSelector('#guideCancel',{state:'hidden',timeout:95000});
  page.on('pageerror', e=>errors.push(e.message));
  page.on('response',r=>{
    if (r.url().startsWith(base)) {
      files.push(r.url());
      if (r.status()>=400) errors.push(r.url());
    }
  });
  await page.route('https://api.open-meteo.com/**',r=>r.fulfill({json:{current:{temperature_2m:12,weather_code:1,cloud_cover:12}}}));
  const reply = '<img src=x onerror=alert(1)> See EV.';
  let unblock;
  const pending = new Promise(r=>{unblock=r;});
  await page.route('https://guide.invalid/**',async route=>{
    const req = route.request();
    const headers = {'access-control-allow-origin':'*','access-control-allow-headers':'*'};
    if (req.method() === 'OPTIONS') return route.fulfill({status:204,headers});
    const body = req.postDataJSON();
    requests.push({body,headers:req.headers(),url:req.url()});
    if (body.messages?.at(-1).content==='wait') await pending;
    if (body.messages?.at(-1).content==='fail') return route.fulfill({status:401,headers,body:'internal details'});
    const json = body.payload ? {result:[{value:'Custom reply'}]} : {choices:[{message:{content:reply}}]};
    await route.fulfill({headers,json}).catch(()=>{});
  });
  await page.goto(base+'?lang=zh#lang=zh&mode=real&year=2026&date=2026-10-20&time=840');
  await ready();
  check(!files.some(f=>f.includes('.glb')),'no human geometry on initial campus load');
  check(await page.locator('.lbl-guide.on').count()>=1,'guide portrait pins visible');
  await shot('campus');
  await click('.lbl-guide.on[data-person=mei]');
  await portrait('Mei');
  if (live) {
    await send('用一句话回答，EV 是哪栋楼？');
    await completed();
    const answer = page.locator('.guide-entry.assistant:not(.intro) .guide-bubble').last();
    console.log('Local model reply:', (await answer.textContent()).slice(0,160));
    await shot('local');
    check((await answer.textContent()).length>2 && !!await page.locator('.guide-route').count() &&
      !await page.locator('.guide-retry').count(),'real reply through local model relay');
    const localModel = await read('#guideMode');
    for (const provider of ['ollama','chat']) {
      await click('#guideSettingsBtn');
      await mode(provider);
      if (provider === 'chat') await page.fill('#guideUrl','http://127.0.0.1:11434/v1');
      await page.fill('#guideModel',localModel);
      await click('#guideSave');
      await send('Say hello in one short sentence. /no_think');
      await completed();
      check((await answer.textContent()).trim().length && !await page.locator('.guide-retry').count(),
        'direct '+provider+' request to the installed local model');
    }
  }
  await toMap();
  await shot('mei');
  await send('图书馆在哪儿？');
  check((await read('#guideLog')).includes('图书馆') && (await read('.guide-route')).includes('分钟'),'offline Chinese route from active origin');
  await page.fill('#guideInput','keep my draft');
  await click('[data-guide-id=marcus]');
  await portrait('Marcus');
  check(await page.inputValue('#guideInput')==='' && !await page.locator('.guide-route').count(),'separate conversations and drafts');
  await send('去EV要多久？');
  check((await read('.guide-route')).includes('8 分钟'),'grounded walking time to EV');
  await shot('science');
  await click('.guide-route');
  await ready();
  check((await read('#card h2')).includes('环境科学') && await page.isVisible('#pinEnd .pe-bubble') &&
    await page.evaluate(()=>twin.state.walk.route?.dist>0),'answer opens real building and walking route');
  await click('#guideBtn');
  await click('[data-guide-id=mei]');
  check(await page.inputValue('#guideInput')==='keep my draft','draft restored');
  await click('[data-guide-id=olivia]');
  await portrait('Olivia');
  await click('#guideLocate');
  await ready();
  await page.waitForFunction(()=>twin.scene.getObjectByName('Campus guides').children.some(o=>o.visible && o.name==='guide-olivia'));
  const point = await page.evaluate(()=>{
    const model = twin.scene.getObjectByName('Campus guides').getObjectByName('guide-olivia');
    const v = model.localToWorld(model.position.clone().set(0,1.1,0)).project(twin.camera);
    return [(v.x+1)*innerWidth/2,(1-v.y)*innerHeight/2];
  });
  await shot('valley');
  await page.mouse.click(...point);
  await portrait('Olivia');
  await click('#guideLang');
  check((await read('#guideRole')).includes('Valley'),'dialog and map switch language together');
  await click('#guideSettingsBtn');
  await mode('chat');
  await page.fill('#guideUrl','http://guide.invalid/v1');
  await page.fill('#guideModel','test-model');
  await click('#guideSave');
  check((await read('#guideTestResult')).includes('HTTPS') && requests.length===0,'blocks insecure remote HTTP');
  await page.fill('#guideUrl','https://guide.invalid/v1');
  await page.fill('#guideToken','temporary-test-value');
  await click('#guideTest');
  await page.waitForFunction(()=>document.querySelector('#guideTestResult').textContent.includes('Connected'));
  check(requests[0].headers.authorization==='Bearer temporary-test-value' &&
    requests[0].body.messages.length===2,'connection test uses a dedicated prompt');
  await click('#guideSave');
  await send('question from Olivia');
  await completed();
  check((await read('#guideLog')).includes(reply) && !await page.locator('#guideLog img').count(),'untrusted model output is plain text');
  check(requests.at(-1).body.messages[0].content.includes('Olivia') &&
    requests.at(-1).url.endsWith('/v1/chat/completions'),'role and endpoint forwarded');
  await send('follow-up');
  await completed();
  check(requests.at(-1).body.messages.length===4 && requests.at(-1).body.messages[2].content===reply,'conversation memory');
  check(await page.evaluate(()=>![location.href,JSON.stringify(localStorage),JSON.stringify(sessionStorage)].join('').includes('temporary-test-value')),'token excluded from URL and storage');
  await send('fail');
  await completed();
  check((await read('#guideLog')).includes('Access denied') && !(await read('#guideLog')).includes('internal details'),'provider errors are actionable and redact body');
  await send('wait');
  await page.waitForSelector('#guideCancel',{state:'visible'});
  await click('[data-guide-id=mei]');
  unblock();
  await portrait('Mei');
  check((await read('#guideMode')).includes('map') && !(await read('#guideLog')).includes(reply),'switch aborts stale reply and preserves guide-specific connection');
  await click('[data-guide-id=olivia]');
  check(await page.inputValue('#guideInput')==='wait','aborted question remains editable');
  await click('#guideSettingsBtn');
  await page.fill('#guideUrl','https://guide.invalid/changed');
  check(!await page.inputValue('#guideToken'),'changing endpoint removes previous token');
  await mode('custom');
  await page.fill('#guideUrl','https://guide.invalid/prompt');
  await page.fill('#guideTemplate','{"payload":"{{prompt}}","context":"{{system}}"}');
  await page.fill('#guidePath','result[0].value');
  await page.check('#guideApplyAll');
  await click('#guideSave');
  check(!await page.locator('.guide-entry.user').count(),'changing providers discards old history');
  await click('[data-guide-id=marcus]');
  await send('custom "input"');
  await completed();
  check((await read('#guideLog')).includes('Custom reply') && requests.at(-1).body.payload==='custom "input"' &&
    requests.at(-1).body.context.includes('Marcus'),'custom JSON and apply to all guides');
  await page.keyboard.press('Escape');
  check(!await page.isVisible('#guideDialog'),'escape returns to map');
  await page.setViewportSize({width:390,height:844});
  await page.goto(base+'?lang=zh&guide=marcus');
  await ready(); await portrait('Marcus');
  check(!(await read('#guideMode')).includes('Custom') && !await page.locator('.guide-entry.user').count(),'direct link and clean session after reload');
  await toMap();
  await shot('phone');
  for (const [width,height] of [[320,568],[390,844],[768,1024],[844,390],[1366,768]]) {
    await page.setViewportSize({width,height});
    await page.waitForTimeout(120);
    const fits = async selectors => {
      const bad = await page.evaluate(selectors=>selectors.map(s=>{
        const r=document.querySelector(s).getBoundingClientRect();
        return r.width>0 && r.height>0 && r.left>=-1 && r.top>=-1 && r.right<=innerWidth+1 && r.bottom<=innerHeight+1 ?
          null : [s,r.toJSON()];
      }).filter(Boolean),selectors);
      if (bad.length) { console.error(bad); await shot('layout-'+width); }
      return bad.length===0;
    };
    check(await fits(['#guideBack','#guidePeople','#guidePortrait','#guideSettingsBtn','#guideInput','#guideSend']),width+'px chat layout');
    await click('#guideSettingsBtn');
    await mode('custom');
    check(await fits(['#guideProvider','#guideSave','#guideTest']),width+'px settings layout');
    await page.keyboard.press('Escape');
    await page.waitForSelector('#guideSettings',{state:'hidden'});
    check(await page.isVisible('#guideDialog'),width+'px Escape leaves chat open');
  }
  await click('#guideBack');
  check(!new URL(page.url()).searchParams.has('guide'),'deep link consumed on close');
  await page.route('**/guides/olivia.glb*',r=>r.abort());
  await page.goto(base+'?guide=olivia');
  await ready();
  await page.waitForFunction(()=>document.querySelector('#guideLoad').textContent.includes('unavailable'));
  await toMap();
  await send('ML');
  check(await page.isVisible('#guidePoster') && (await read('.guide-route')).includes('Miller Lash House'),
    'portrait and map answers work if a 3D asset fails to load');
  check(!errors.length,'no app exceptions or failed assets '+errors.join(' '));
  console.log(count+' guide checks passed');
} finally { await browser.close(); }
