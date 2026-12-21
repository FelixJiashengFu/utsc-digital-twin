// Usage: node tools/qa-walks.mjs [http://localhost:8642/ or a Pages URL]
// Exercise the actual Three.js rigs on one page. All model traffic is intercepted.
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { browserOptions } from './browser.mjs';

const site = new URL(process.argv[2] || 'http://localhost:8642/');
site.hash = site.search = '';
if (!site.pathname.endsWith('/')) site.pathname += '/';
const out = new URL('../qa/',import.meta.url);
mkdirSync(out,{recursive:true});
const browser = await chromium.launch(browserOptions);
const requests = [], errors = [];
let checks = 0;
function check(result, label) {
  assert.ok(result,label);
  console.log('PASS',label);
  checks++;
}

try {
  const page = await browser.newPage({viewport:{width:1366,height:840},reducedMotion:'no-preference'});
  page.setDefaultTimeout(30000);
  page.on('pageerror',e => errors.push(e.message));
  page.on('response',r => {
    if (r.url().startsWith(site.href) && r.status()>=400) errors.push(r.status()+' '+r.url());
  });
  await page.route('**/*',async route => {
    const req = route.request(), url = new URL(req.url());
    if (url.hostname === 'api.open-meteo.com') {
      return route.fulfill({json:{current:{temperature_2m:12,weather_code:1,cloud_cover:12}}});
    }
    if (url.hostname === 'guide.invalid') {
      const headers = {'access-control-allow-origin':'*','access-control-allow-headers':'*'};
      if (req.method()==='OPTIONS') return route.fulfill({status:204,headers});
      requests.push(req.postDataJSON());
      const content = requests.length===1 ? 'private-response' : 'public-reply-'+(requests.length-1);
      return route.fulfill({headers,json:{choices:[{message:{content}}]}});
    }
    if (req.method()==='GET' || req.method()==='HEAD') return route.continue();
    errors.push('Unexpected request '+req.method()+' '+url.origin);
    return route.abort();
  });
  const click = s => page.locator(s).click();
  const text = s => page.locator(s).textContent();
  const shot = async name => {
    await page.mouse.move(0,0);
    await page.screenshot({path:fileURLToPath(new URL('walk-'+name+'.png',out))});
  };
  async function open(query) {
    await page.goto(site.href+query,{timeout:90000});
    await page.waitForFunction(()=>window.twin?.frames>0,null,{timeout:90000});
    await page.waitForSelector('#loading',{state:'detached'});
  }
  async function begin(mode) {
    await page.waitForSelector('#outing[data-mode="'+mode+'"]');
    check(!await page.isVisible('#guideDialog') && !await page.isVisible('#dir'),mode+' occupies the map');
  }
  async function map() {
    await page.waitForSelector('#outing',{state:'hidden'});
    if (await page.isVisible('#guideDialog')) await click('#guideBack');
    await page.waitForSelector('#guideBtn');
    await page.waitForFunction(()=>twin.controls.enabled && !twin.controls.anim);
  }
  async function exit() { await click('#outingExit'); await map(); }
  async function waitForRigs(ids) {
    await page.waitForFunction(ids=>{
      const group = twin.scene.getObjectByName('Campus guides');
      return group?.visible && ids.every(id=>group.children.some(o=>o.visible && o.name==='guide-'+id));
    },ids,{timeout:60000});
  }
  async function moving(id) {
    await waitForRigs([id]);
    const initial = await page.evaluate(id=>{
      const actor=twin.scene.getObjectByName('Campus guides').getObjectByName('guide-'+id);
      return {id,x:actor.position.x,z:actor.position.z,
        leg:actor.getObjectByName('mixamorigLeftLeg').quaternion.toArray()};
    },id);
    await page.waitForFunction(({id,x,z,leg})=>{
      const actor=twin.scene.getObjectByName('Campus guides').getObjectByName('guide-'+id);
      return actor.visible && Math.hypot(actor.position.x-x,actor.position.z-z)>.5 &&
        actor.getObjectByName('mixamorigLeftLeg').quaternion.toArray().some((v,i)=>Math.abs(v-leg[i])>.02);
    },initial);
    check(await page.evaluate(()=>!twin.controls.enabled),id+' changes location and leg pose under camera follow');
  }
  async function finish(code, skip = true) {
    if (skip) await click('#outingSkip');
    await page.waitForSelector('#outing[data-arrived=true]');
    await page.waitForFunction(()=>document.querySelector('#outingSeek').value==='1000');
    check((await text('#outingTitle')).includes(code) && !await page.isVisible('#outingPause'),
      (skip?'skip':'natural arrival')+' completes progress for '+code);
    await click('#outingSkip');
    await map();
    await page.waitForSelector('#card h2');
    check(await page.evaluate(code=>twin.data.info[twin.state.sel?.info]?.code===code,code),
      'arrival opens the correct '+code+' building card');
  }
  async function send(question) {
    await page.fill('#guideInput',question);
    await page.press('#guideInput','Enter');
  }
  async function speaking(previous='') {
    await waitForRigs(['mei','marcus','olivia']);
    await page.waitForFunction(previous=>{
      const who = document.querySelector('#outingTitle').textContent.trim();
      const line = document.querySelector('#outingLine').textContent.trim();
      return !!line && who!==previous && /Mei|Marcus|Olivia/.test(who) &&
        !!document.querySelector('#outingSigns .speaking');
    },previous);
    return (await text('#outingTitle')).trim();
  }
  async function fits(selectors) {
    const bad = await page.evaluate(selectors=>selectors.filter(selector=>{
      const el = document.querySelector(selector), r = el.getBoundingClientRect();
      return !r.width || !r.height || r.left < -1 || r.top < -1 ||
        r.right > innerWidth+1 || r.bottom > innerHeight+1 ||
        !el.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2));
    }),selectors);
    check(!bad.length,'phone controls fit and are not covered '+bad.join(', '));
  }

  try {
    await open('?lang=zh#lang=zh&mode=real&year=2026&date=2026-10-20&time=840');
    await map();
    await click('#guideBtn');
    // The same test can run on a local preview configured with a real relay.
    // Explicitly use map mode before exercising free text and encounters.
    await click('#guideSettingsBtn');
    await page.selectOption('#guideProvider','map');
    await page.check('#guideApplyAll');
    await click('#guideSave');
    await click('#guideRoam');
    await begin('roam');
    await moving('mei');
    await shot('roam');
    await click('#outingSwitch [data-id=marcus]');
    await moving('marcus');
    await exit();

    await click('#meetMap');
    await begin('meet');
    const speaker = await speaking(), line = await text('#outingLine');
    await shot('meet');
    const next = await speaking(speaker);
    check(next!==speaker && (await text('#outingLine'))!==line,'three guides gather and different speakers take turns');
    check(requests.length===0,'spontaneous conversation sends no model request');
    await exit();

    await click('#guideBtn');
    await click('[data-guide-id=mei]');
    await click('#guideLang');
    await click('#guideTrip');
    await page.waitForSelector('#guideDestination');
    const picker = await page.locator('#guideDestination option').evaluateAll(opts=>opts.map(o=>[o.value,o.textContent]));
    const ic = picker.find(([,label])=>label.includes('Instructional Centre'));
    check(picker.length>=45 && ic?.[0],'English destination picker includes IC and campus buildings');
    await page.selectOption('#guideDestination',ic[0]);
    await click('#guideStart');
    await begin('escort');
    await page.selectOption('#outingSpeed','1');
    await moving('mei');
    await click('#outingPause');
    const frozen = await page.inputValue('#outingSeek');
    const position = () => page.evaluate(()=>twin.scene.getObjectByName('Campus guides').getObjectByName('guide-mei').position.toArray());
    const before = await position();
    await page.waitForTimeout(500);
    check(await page.inputValue('#outingSeek')===frozen && JSON.stringify(await position())===JSON.stringify(before),
      'pause freezes both progress and the guide');
    await page.locator('#outingSeek').fill('420');
    await page.waitForFunction(()=>Math.abs(+document.querySelector('#outingSeek').value-420)<2);
    await page.waitForFunction(before=>{
      const {x,z}=twin.scene.getObjectByName('Campus guides').getObjectByName('guide-mei').position;
      return Math.hypot(x-before[0],z-before[2])>50;
    },before);
    check(await page.isVisible('#routeSketch'),'seeking moves the rig along the route and shows the overview');
    await shot('follow');
    await click('#outingView');
    await page.waitForSelector('#outing[data-view=front]');
    await click('#outingView');
    await page.waitForFunction(()=>document.querySelector('#outing').dataset.view==='overhead' && twin.controls.dist>=29);
    check(Math.abs(+await page.inputValue('#outingSeek')-420)<2,'camera changes without losing the paused location');
    await page.selectOption('#outingSpeed','32');
    await click('#outingPause');
    await page.waitForFunction(()=>+document.querySelector('#outingSeek').value>475);
    check(await page.inputValue('#outingSpeed')==='32','resume advances the walk at the selected speed');
    await page.locator('#outingSeek').fill('975');
    await finish('IC',false);
    await click('.wk-lead');
    await begin('escort');
    await exit();

    await click('#guideBtn');
    if (await page.evaluate(()=>document.documentElement.lang==='en')) await click('#guideLang');
    await send('带我去 EV');
    await begin('escort');
    await finish('EV');
    check(requests.length===0,'Chinese navigation commands work offline');

    await click('#guideBtn');
    await click('#guideSettingsBtn');
    await page.selectOption('#guideProvider','chat');
    await page.fill('#guideUrl','https://guide.invalid/v1');
    await page.fill('#guideModel','walk-fixture');
    await page.check('#guideApplyAll');
    await click('#guideSave');
    await send('private-question');
    await page.waitForFunction(()=>document.querySelector('#guideLog').textContent.includes('private-response'));
    await click('#guideMeet');
    await begin('meet');
    await speaking();
    await click('#outingAI');
    await page.fill('#outingTopic','public-topic');
    check(requests.length===1,'no automatic API calls before the shared topic is submitted');
    await click('#outingGenerate');
    await page.waitForFunction(()=>document.querySelector('#outingLine').textContent.includes('public-reply-3'),null,{timeout:60000});
    const round=requests.slice(1);
    check(round.length===3 && ['Mei','Marcus','Olivia'].every((name,i)=>
      round[i].messages[0].content.startsWith('You are '+name+',')),'one explicit model turn per guide');
    check(round.every(({messages},i)=>messages.length===2 && messages[1].content.includes('public-topic') &&
      !JSON.stringify(messages).includes('private-') &&
      round.slice(0,i).every((_,k)=>messages[1].content.includes('public-reply-'+(k+1)))),
      'peer prompts carry earlier public turns and exclude private chat');
    await exit();

    await page.setViewportSize({width:390,height:844});
    await open('?lang=zh&scene=meet');
    await begin('meet');
    await speaking();
    await fits(['#outingExit','#outingPause','#outingView','#outingAI']);
    await shot('phone-meet');
    await open('?lang=zh&guide=marcus&walk=EV');
    await begin('escort');
    await moving('marcus');
    await fits(['#outingExit','#outingView','#outingSeek','#outingPause','#outingSpeed','#outingSkip']);
    await shot('phone-escort');
    await finish('EV');
    check(!errors.length,'no uncaught errors, failed site assets or unexpected API requests '+errors.join(' '));
    console.log(checks+' walk checks passed');
  } catch (e) {
    await shot('failure').catch(()=>{});
    console.error('State on failure:',await page.locator('#outing').innerText({timeout:1000}).catch(()=>''),errors);
    throw e;
  }
} finally { await browser.close(); }
