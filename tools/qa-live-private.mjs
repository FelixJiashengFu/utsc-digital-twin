// Phone-sized private guide chat against a real, disposable group only.
// node tools/qa-live-private.mjs [http://localhost:8642/ or a published site]
// The only model endpoint is a Playwright fixture. No real key is used.
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { browserOptions } from './browser.mjs';

const site=new URL(process.argv[2] || 'http://localhost:8642/');
site.search=site.hash='';
if (!site.pathname.endsWith('/')) site.pathname+='/';
const room=randomBytes(6).toString('hex');
const roomPath='/v1/rooms/'+room;
const endpoint='https://example.invalid/v1';
const profile={name:'Arden',year:'2035',major:'海洋地质'};
const model='campus-demo', token='test-only-'+randomBytes(10).toString('hex');
const question='我想参观 EV，它是哪年建成的？';
const reply='EV 是环境科学与化学楼，2015 年建成。你对北校区的建筑也感兴趣吗？';
const out=join(dirname(fileURLToPath(import.meta.url)),'..','qa');
mkdirSync(out,{recursive:true});
const browser=await chromium.launch(browserOptions);
const context=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,
  isMobile:true,hasTouch:true,locale:'zh-CN',reducedMotion:'no-preference',serviceWorkers:'block'});
const page=await context.newPage();
page.setDefaultTimeout(30000);
const sent=[], received=[], sockets=[], requests=[], blocked=[], errors=[];
let checks=0;

function check(ok,message) {
  assert.ok(ok,message);
  console.log('PASS',message);
  checks++;
}
const tap=selector=>page.locator(selector).tap();
async function shot(name) {
  await page.waitForTimeout(180);
  await page.screenshot({path:join(out,'guide-mobile-'+name+'.png')});
}
async function reachable(...selectors) {
  const bad=await page.evaluate(items=>items.filter(s=>{
    const el=document.querySelector(s);
    if (!el || el.disabled) return true;
    const r=el.getBoundingClientRect();
    return !r.width || !r.height || r.left < -1 || r.top < -1 ||
      r.right>innerWidth+1 || r.bottom>innerHeight+1 ||
      !el.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2));
  }),selectors);
  check(!bad.length,'mobile controls visible and tappable '+bad.join(' '));
}
const decode=payload=>JSON.parse(typeof payload==='string'?payload:payload.toString('utf8'));
const privateData=[question,reply,token,model,endpoint];
const noPrivate=text=>privateData.every(value=>!text.includes(value));
async function checkStorage() {
  const saved=await page.evaluate(()=>JSON.stringify([location.href,document.referrer,localStorage,sessionStorage]));
  check(noPrivate(saved),'private data absent from page URL and browser storage');
}
async function waitForMap() {
  await page.waitForFunction(()=>window.twin?.frames>0,null,{timeout:90000});
  await page.waitForSelector('#loading',{state:'detached'});
}
async function verifyRoom() {
  await page.waitForFunction(()=>{
    const id=document.querySelector('.live-tag.is-me')?.dataset.id;
    const rig=twin.scene.getObjectByName('visitor-'+id);
    const group=twin.scene.getObjectByName('Campus guides');
    const visible=object=>{
      if (!object?.visible) return false;
      const p=object.getWorldPosition(object.position.clone());
      p.y+=1.25;
      p.project(twin.camera);
      return Math.abs(p.x)<1 && Math.abs(p.y)<1 && Math.abs(p.z)<1;
    };
    return visible(rig) && rig.getObjectByName('VisitorCap') && group?.visible &&
      group.children.some(child=>child.name.startsWith('guide-') && visible(child) && child.getObjectByName('Body'));
  },null,{timeout:60000});
  check(/^1\s*\//.test(await page.textContent('#liveCount')),'one real visitor and a 3D guide in frame');
}

try {
  page.on('pageerror',error=>errors.push(error.message));
  // Fail closed before a nickname could be sent anywhere except the new room.
  await page.addInitScript(path=>{
    const Native=window.WebSocket;
    window.WebSocket=class extends Native {
      constructor(url,...rest) {
        const u=new URL(url,location.href);
        if (u.pathname!==path || u.search || u.hash) throw new Error('Expected only the random test room');
        super(url,...rest);
      }
    };
  },roomPath);
  page.on('websocket',ws=>{
    sockets.push(ws);
    ws.on('framesent',e=>sent.push(decode(e.payload)));
    ws.on('framereceived',e=>received.push(decode(e.payload)));
  });
  await context.route('**/*',async route=>{
    const req=route.request(), url=new URL(req.url());
    if (url.origin==='https://example.invalid') {
      const headers={'access-control-allow-origin':site.origin,
        'access-control-allow-headers':'authorization, content-type',
        'access-control-allow-methods':'POST, OPTIONS'};
      if (req.method()==='OPTIONS') return route.fulfill({status:204,headers});
      if (req.method()==='POST') {
        requests.push({url:req.url(),headers:await req.allHeaders(),body:req.postDataJSON()});
        return route.fulfill({headers,json:{choices:[{message:{role:'assistant',content:reply}}]}});
      }
    }
    if (url.origin==='https://api.open-meteo.com' && req.method()==='GET') {
      return route.fulfill({json:{current:{temperature_2m:12,weather_code:1,cloud_cover:12}}});
    }
    // Block every other endpoint and every non-static method, including the
    // optional local relay. Only site resources may reach the HTTP network.
    if (url.origin===site.origin && url.pathname.startsWith(site.pathname) &&
        ['GET','HEAD'].includes(req.method()) && !req.headers().authorization &&
        !req.url().includes(token)) return route.continue();
    blocked.push(req.method()+' '+url.origin);
    return route.abort();
  });

  await page.goto(site.href+'?lang=zh&join='+room+'#lang=zh&mode=real&year=2026&date=2026-10-20&time=840',
    {timeout:90000});
  await waitForMap();
  await page.waitForSelector('#liveJoin[open]');
  check(await page.inputValue('#liveRoom')==='invite' && sockets.length===0,'no room connection before explicit entry');
  await tap('#liveFaces button[data-id="olivia"]');
  await tap('#liveColors button[data-color="#a595f9"]');
  await page.fill('#liveName',profile.name);
  await page.fill('#liveYear',profile.year);
  await page.fill('#liveMajor',profile.major);
  await page.evaluate(()=>document.activeElement?.blur());
  await page.waitForFunction(()=>{
    const c=document.getElementById('livePreview');
    return c.clientWidth>0 && c.clientHeight>0 && c.width>100 && c.height>100 &&
      Math.abs(c.width/c.height-c.clientWidth/c.clientHeight)<.04;
  },null,{timeout:60000});
  await shot('join');
  await tap('#liveEnter');
  await page.waitForSelector('#liveHUD',{timeout:60000});
  await verifyRoom();
  await shot('entry');
  await reachable('#liveGuideBtn','#liveExit','#liveStick');
  check(sockets.length===1 && new URL(sockets[0].url()).pathname===roomPath &&
    sent.filter(m=>m.type==='join').length===1 && sent[0].name===profile.name,
    'the socket probe observed the real room handshake');
  const selfId=await page.getAttribute('.live-tag.is-me','data-id');
  await tap('#liveGuideBtn');
  await page.waitForSelector('#liveGuidePanel');
  await tap('#liveExperts button[data-guide="marcus"]');
  await shot('panel');
  await reachable('#livePrivate','#liveAsk','#liveGuideClose','#liveLead');
  check(await page.getAttribute('#liveGuideBtn','aria-expanded')==='true' &&
    (await page.textContent('#liveBiography')).includes('Marcus'),'guide panel shows selected guide');

  await tap('#livePrivate');
  await page.waitForSelector('#guideDialog[open]');
  await page.waitForFunction(()=>document.querySelector('#guideName').textContent==='Marcus' &&
    !document.querySelector('#guideLoad').textContent && !document.querySelector('#guidePortrait').hidden,
    null,{timeout:60000});
  check(await page.isVisible('#guidePortrait') && (await page.textContent('#guidePrivacy')).includes('仅你可见') &&
    (await page.textContent('#guideBack')).includes('返回房间'),'private guide portrait and scope are visible');
  await reachable('#guideBack','#guideSettingsBtn','#guideInput');
  await tap('#guideSettingsBtn');
  await page.selectOption('#guideProvider','chat');
  await page.fill('#guideUrl',endpoint);
  await page.fill('#guideModel',model);
  await page.fill('#guideToken',token);
  check(await page.getAttribute('#guideToken','type')==='password','token input uses password masking');
  await tap('#guideSave');
  check(await page.textContent('#guideMode')===model && requests.length===0,'choosing a model makes no automatic call');
  await page.fill('#guideInput',question);
  await tap('#guideSend');
  await page.waitForFunction(text=>document.getElementById('guideLog').textContent.includes(text),reply);
  await shot('private');
  check(requests.length===1 && requests[0].url===endpoint+'/chat/completions','one mocked POST to the configured API');
  const {body,headers}=requests[0];
  const outgoing=JSON.stringify(body);
  check(body.model===model && body.messages.length===2 && body.messages[0].role==='system' &&
    body.messages[0].content.includes('Marcus') && body.messages[1].content===question,
    'private API receives the chosen guide role and question');
  check(headers.authorization==='Bearer '+token && !headers.cookie && !headers.referer &&
    !outgoing.includes(token) && !(await page.textContent('#guideDialog')).includes(token),
    'test token appears only in the authorization header');
  const wire=JSON.stringify(requests);
  check([...Object.values(profile),selfId,room].every(value=>!wire.includes(value)),
    'API request excludes nickname, class year, major, visitor ID and room code');
  await checkStorage();

  await tap('#guideBack');
  await page.waitForSelector('#guideDialog',{state:'hidden'});
  await verifyRoom();
  check(await page.getAttribute('.live-tag.is-me','data-id')===selfId &&
    !await page.isVisible('#liveGuidePanel') && !sockets[0].isClosed(),'returns to the same room and visitor');
  await tap('#liveWave');
  await page.waitForSelector('.live-tag.is-me.waving',{state:'attached'});
  check(sent.some(m=>m.type==='wave') && received.some(m=>m.type==='wave' && m.id===selfId),
    'observed live room traffic after private chat');
  check(noPrivate(await page.textContent('#liveHUD')),'private exchange absent from room messages and overlays');
  const closed=sockets[0].waitForEvent('close',{timeout:40000});
  await tap('#liveExit');
  await page.waitForSelector('#liveHUD',{state:'hidden'});
  await page.waitForFunction(id=>!document.body.classList.contains('live-active') &&
    !twin.scene.getObjectByName('visitor-'+id) && twin.controls.enabled,selfId);
  check(await page.isVisible('#guideBtn') && !await page.isVisible('#guideDialog') &&
    !await page.inputValue('#liveName') && !await page.inputValue('#liveMajor') &&
    !await page.inputValue('#liveYear') && !await page.textContent('#liveMessages') &&
    !new URL(page.url()).searchParams.has('join'),'leaving restores the ordinary map and clears room state');
  await checkStorage();
  check(noPrivate(JSON.stringify([sent,received])) && !sent.some(m=>m.type==='chat'||m.type==='ask'),
    'private data stayed off the socket while the user was in the room');
  await closed;
  check(sockets[0].isClosed(),'room socket closed before reloading');
  await page.reload({timeout:90000});
  await waitForMap();
  await tap('#guideBtn');
  await tap('#guidePeople button[data-guide-id="marcus"]');
  check(noPrivate(await page.textContent('#guideLog')) && !await page.isVisible('#liveHUD') &&
    await page.textContent('#guideMode')!==model,'reload clears the private session without rejoining');
  await tap('#guideSettingsBtn');
  check(!await page.inputValue('#guideToken') && !(await page.inputValue('#guideUrl')).includes(endpoint),
    'reload does not retain a user-supplied endpoint or token');
  check(sockets.length===1 && sockets[0].isClosed() && noPrivate(JSON.stringify([sent,received])) &&
    !sent.some(m=>m.type==='chat'||m.type==='ask'),'no private question, response, token or model settings crossed the room socket');
  check(requests.length===1 && !blocked.length && !errors.length,
    'no unplanned requests or page exceptions '+blocked.join(' ')+errors.join(' '));
  console.log(checks+' live private chat checks passed');
} catch (error) {
  await shot('private-failure').catch(()=>{});
  throw error;
} finally { await browser.close(); }
