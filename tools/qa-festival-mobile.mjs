// node tools/qa-festival-mobile.mjs [http://localhost:8642/ or Pages URL]
// A single synthetic visitor in a new, isolated room. No real model traffic.
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { mkdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { browserOptions } from './browser.mjs';

const site=new URL(process.argv[2]||'http://localhost:8642/');
site.search=site.hash='';
if(!site.pathname.endsWith('/')) site.pathname+='/';
const room=randomBytes(6).toString('hex');
const path='/v1/rooms/'+room;
const dir=join(dirname(fileURLToPath(import.meta.url)),'..','qa');
mkdirSync(dir,{recursive:true});
const browser=await chromium.launch(browserOptions);
const context=await browser.newContext({
  viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true,
  locale:'zh-CN',acceptDownloads:true,serviceWorkers:'block',reducedMotion:'no-preference',
});
const page=await context.newPage();
page.setDefaultTimeout(30000);
const sockets=[], sent=[], blocked=[], errors=[];
let selfId,checks=0;
const frame=e=>JSON.parse(typeof e.payload==='string'?e.payload:e.payload.toString('utf8'));
const ensure=(ok,message)=>{assert.ok(ok,message);checks++;console.log('PASS',message);};
const shown=selector=>page.locator(selector).waitFor({state:'visible'});
const hidden=selector=>page.locator(selector).waitFor({state:'hidden'});
async function shot(name){
  await page.screenshot({path:join(dir,'phone-day-'+name+'.png')});
}
async function size(width,height){
  await page.setViewportSize({width,height});
  await page.waitForFunction(([w,h])=>innerWidth===w&&innerHeight===h,[width,height]);
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
}
// Horizontal carousels and the roster can scroll within their own frame.
// The containing dialog, HUD and document must not run off the phone.
async function fits(...selectors){
  const failures=await page.evaluate(items=>{
    const result=[];
    if(document.documentElement.scrollWidth>innerWidth+1) result.push('page');
    for(const selector of items){
      const n=document.querySelector(selector);
      if(!n){result.push(selector+' missing');continue;}
      const r=n.getBoundingClientRect();
      if(!r.width||!r.height||r.left < -1||r.right>innerWidth+1 ||r.top < -1||r.bottom>innerHeight+1||
         n.scrollWidth>n.clientWidth+2) result.push(selector+' '+JSON.stringify([r.x,r.y,r.width,r.height,n.scrollWidth]));
    }
    return result;
  },selectors);
  ensure(!failures.length,page.viewportSize().width+'px layout fits '+selectors.join(' ')+' '+failures.join(' '));
}
async function reachable(...selectors){
  const bad=await page.evaluate(items=>items.filter(selector=>{
    const el=document.querySelector(selector);
    if(!el||el.disabled) return true;
    const r=el.getBoundingClientRect();
    return !r.width||!r.height||r.left<-.5||r.top<-.5||r.right>innerWidth+.5||r.bottom>innerHeight+.5||
      !el.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2));
  }),selectors);
  assert.deepEqual(bad,[],'Controls obscured or unavailable: '+bad.join(', '));
}
async function tap(selector){
  const button=page.locator(selector);
  await button.waitFor({state:'visible'});
  await button.scrollIntoViewIfNeeded();
  await reachable(selector);
  await button.tap();
}
async function withAck(selector,accept){
  const [event]=await Promise.all([
    sockets[0].waitForEvent('framereceived',{predicate:e=>accept(frame(e))}),
    tap(selector),
  ]);
  return frame(event);
}
const eventAck=(selector,accept)=>withAck(selector,m=>m.type==='festival' && m.id===selfId && accept(m.entry));
async function openRadar(){
  await tap('#liveMapBtn');
  await shown('#liveRadar[open]');
  await fits('#liveRadar','.radar-main','.radar-side');
  await reachable('.radar-search input','.radar-fit','.radar-locate','.radar-plus','.radar-minus','.radar-close');
}
async function panel(kind){
  await shown('#dayPanel[open]');
  const item='#dayOptions [data-event="'+kind+'"]';
  await tap(item);
  assert.equal(await page.getAttribute(item,'aria-pressed'),'true');
  await page.waitForSelector('#dayJoin:enabled',{timeout:90000});
  await fits('#dayPanel');
}
async function joinEvent(kind){
  const message=await eventAck('#dayJoin',entry=>entry?.kind===kind);
  await hidden('#dayPanel');
  await shown('#liveHUD.in-event[data-activity="'+kind+'"] #dayDock');
  await fits('#dayNow','#dayDock','#campusLifeTools');
  ensure(sent.some(m=>m.type==='festival'&&m.op==='join'&&m.kind===kind),'Room confirmed '+kind);
  return message.entry;
}

try {
  page.on('pageerror',e=>errors.push(e.message));
  // Refuse any other socket before it opens, including the public campus.
  await page.addInitScript(expectedPath=>{
    const NativeSocket=WebSocket;
    window.WebSocket=class extends NativeSocket {
      constructor(url,...options){
        const endpoint=new URL(url,location.href);
        if(endpoint.pathname!==expectedPath||endpoint.search||endpoint.hash) throw new Error('Unexpected room');
        super(url,...options);
      }
    };
    // Observe real audio scheduling. Never replace audio samples or simulate
    // an unlocked context, so browser gesture restrictions are exercised.
    const NativeAudio=AudioContext;
    const audio=window.__festivalSound={contexts:[],notes:0};
    window.AudioContext=class extends NativeAudio {
      constructor(...args){super(...args);audio.contexts.push(this);}
      createOscillator(){audio.notes++;return super.createOscillator();}
      createBufferSource(){audio.notes++;return super.createBufferSource();}
    };
  },path);
  page.on('websocket',ws=>{
    sockets.push(ws);
    ws.on('framesent',e=>sent.push(frame(e)));
  });
  await context.route('**/*',route=>{
    const req=route.request(),url=new URL(req.url());
    if(url.origin==='https://api.open-meteo.com'&&req.method()==='GET'){
      return route.fulfill({json:{current:{temperature_2m:12,weather_code:1,cloud_cover:12}}});
    }
    if(url.origin===site.origin && url.pathname.startsWith(site.pathname) &&
        ['GET','HEAD'].includes(req.method()) && !req.headers().authorization &&
        !/\/(?:api|v1|ollama)\//i.test(url.pathname.slice(site.pathname.length-1))) return route.continue();
    blocked.push(req.method()+' '+url.origin+url.pathname);
    return route.abort();
  });
  await page.goto(site.href+'?lang=zh&join='+room+'#lang=zh&mode=real&year=2026&date=2026-10-20&time=840',{timeout:90000});
  await page.waitForFunction(()=>window.twin?.frames>0,null,{timeout:90000});
  await page.waitForSelector('#loading',{state:'detached'});
  await shown('#liveJoin[open]');
  ensure(await page.inputValue('#liveRoom')==='invite'&&!sockets.length,'No connection before consent');
  ensure(await page.locator('#liveFaces button').count()===11,'All eleven avatar choices are present');
  const avatar='#liveFaces button[data-id="june"]';
  await tap(avatar);
  await tap('#liveColors button[data-color="#58dcc7"]');
  assert.equal(await page.getAttribute(avatar,'aria-pressed'),'true');
  await page.fill('#liveName','夏禾');
  await page.evaluate(()=>document.activeElement?.blur());
  await page.waitForFunction(()=>document.querySelector('#livePreview').width>100);
  await fits('#liveJoin','#liveStyle');
  await shot('join');
  await size(320,568);
  await fits('#liveJoin','#liveStyle');
  await reachable(avatar,'#liveCancel');
  await shot('join-small');
  await size(390,844);
  await tap('#liveEnter');
  await shown('#liveHUD');
  await page.waitForFunction(()=>{
    const id=document.querySelector('.live-tag.is-me')?.dataset.id;
    return id && twin.scene.getObjectByName('visitor-'+id)?.visible;
  },null,{timeout:90000});
  selfId=await page.getAttribute('.live-tag.is-me','data-id');
  ensure(sockets.length===1 && new URL(sockets[0].url()).pathname===path &&
    /^1\s*\//.test(await page.textContent('#liveCount')) &&
    sent.some(m=>m.type==='join'&&m.avatar==='june'),'June entered one isolated group alone');
  await fits('.live-top','#campusLifeTools');
  await reachable('#liveExit','#liveMapBtn','#daySky','#dayOpen');
  await shot('entry');

  await openRadar();
  ensure(await page.locator('.radar-row[data-key^="ai:"]').count()===11 &&
    await page.locator('.radar-row[data-key^="event:"]').count()===9,'Live map shows people, five events and four stamp stops');
  await shot('radar');
  const scale=()=>page.locator('.radar-scale').evaluate(el=>el.textContent+' '+el.style.width);
  const previous=await scale();
  await tap('.radar-plus');
  ensure(previous!==await scale(),'Map scale changes on zoom');
  await page.fill('.radar-search input','@Mei');
  const mei='.radar-row[data-key="ai:mei"]';
  await tap(mei);
  ensure(await page.locator('.radar-row').count()===1 &&
    (await page.textContent('.radar-detail strong')).includes('Mei'),'Search finds Mei on the live map');
  await reachable('.radar-follow','.radar-meet');
  await shot('radar-mei');
  await withAck('.radar-meet',m=>m.type==='meet'&&m.id===selfId);
  await hidden('#liveRadar');
  ensure(sent.some(m=>m.type==='meet'&&m.id==='mei'),'Meeting the selected guide was acknowledged');

  await size(320,568);
  await fits('.live-top','#campusLifeTools');
  await openRadar();
  await shot('radar-small');
  await tap('.radar-row[data-key="event:bench"]');
  await tap('.radar-event');
  await shown('#dayPanel[open]');
  ensure(await page.getAttribute('[data-event="bench"]','aria-pressed')==='true' &&
    !await page.isVisible('#liveRadar'),'Map opens the chosen activity directly');
  await page.waitForSelector('#dayJoin:enabled',{timeout:90000});
  await fits('#dayPanel');
  await shot('panel-small');
  await joinEvent('bench');
  await page.waitForFunction(()=>document.querySelector('#dayNow span').textContent.includes('围桌闲聊'));
  await reachable('#daySky','#dayOpen','#dayLeave');
  await shot('bench-small');
  const sky=()=>page.evaluate(()=>({minutes:twin.state.minutes,live:twin.state.live}));
  const initial=await sky();
  assert.equal(initial.minutes,840);
  await tap('#daySky');
  await page.waitForFunction(()=>!twin.state.live&&twin.state.minutes===1320);
  await shot('bench-night');

  await size(390,844);
  await tap('#dayOpen');
  await panel('concert');
  await shot('concert-panel');
  await joinEvent('concert');
  await page.waitForFunction(()=>document.querySelector('#dayNow span').textContent.includes('120 BPM'));
  await reachable('#dayAudio','#dayClap','#dayDance','#dayLeave');
  const muted=await page.textContent('#dayAudio');
  await tap('#dayAudio');
  await page.waitForFunction(label=>__festivalSound.contexts.some(c=>c.state==='running')&&
    __festivalSound.notes>0 && document.querySelector('#dayAudio').textContent!==label,muted);
  const clap=await eventAck('#dayClap',entry=>entry?.kind==='concert'&&entry.clap>0);
  ensure(typeof clap.entry.hit==='boolean'&&sent.some(m=>m.type==='festival'&&m.op==='clap'),
    'Touch clap received an actual beat judgement');
  await eventAck('#dayDance',entry=>entry?.kind==='concert'&&entry.action==='cheer');
  await shot('concert-night');
  await tap('#dayAudio');
  await page.waitForFunction(label=>document.querySelector('#dayAudio').textContent===label,muted);
  const sound=await page.evaluate(()=>({notes:__festivalSound.notes,frames:twin.frames}));
  await page.waitForFunction(f=>twin.frames>=f+3,sound.frames);
  await page.waitForTimeout(650);
  ensure(await page.evaluate(()=>__festivalSound.notes)===sound.notes,'Web Audio stops scheduling when muted');
  await size(844,390);
  await fits('.live-top','#campusLifeTools','#dayNow','#dayDock');
  await reachable('#liveExit','#dayOpen','#daySky','#dayAudio','#dayDance','#dayClap','#dayLeave');
  await shot('concert-landscape');
  await size(320,568);
  await fits('.live-top','#campusLifeTools','#dayNow','#dayDock');
  await reachable('#dayAudio','#dayClap','#dayDance','#dayLeave','#liveExit');
  await shot('concert-small');

  await size(390,844);
  await tap('#daySky');
  assert.deepEqual(await sky(),initial);
  await tap('#dayOpen');
  await panel('photo');
  await reachable('#dayMate');
  await page.selectOption('#dayMate','mei');
  const picture=await joinEvent('photo');
  assert.equal(picture.mate,'mei');
  await page.waitForFunction(()=>twin.scene.getObjectByName('guide-mei')?.visible,null,{timeout:60000});
  await eventAck('#dayPose',entry=>entry?.kind==='photo'&&entry.action==='heart');
  await page.waitForTimeout(620);
  await eventAck('#dayPose',entry=>entry?.kind==='photo'&&entry.action==='smile');
  await eventAck('#dayShutter',entry=>entry?.kind==='photo'&&entry.shot>0);
  await shot('photo-countdown');
  await shown('#dayAlbum[open] .postcard canvas');
  await fits('#dayAlbum','.postcard','.day-download');
  await reachable('#dayAlbumClose','#daySave');
  const preview=await page.evaluate(()=>{
    const canvas=document.querySelector('#dayAlbum canvas'),link=document.querySelector('#daySave');
    const pixels=canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data;
    const shades=new Set();
    for(let i=0;i<pixels.length;i+=4*521) shades.add((pixels[i]<<16)|(pixels[i+1]<<8)|pixels[i+2]);
    return {w:canvas.width,h:canvas.height,shades:shades.size,local:link.href===canvas.toDataURL('image/png'),
      length:link.href.split(',')[1]?.length};
  });
  ensure(preview.local && preview.w===1920 && preview.h===1080 && preview.shades>30,'Nonblank local full-HD photograph');
  await shot('photo-preview');
  const [download]=await Promise.all([page.waitForEvent('download'),tap('#daySave')]);
  assert.equal(download.suggestedFilename(),'UTSC-Campus-Day.png');
  const saved=join(dir,'phone-day-photo.png');
  await download.saveAs(saved);
  const bytes=readFileSync(saved);
  ensure(bytes.subarray(0,8).equals(Buffer.from('89504e470d0a1a0a','hex')) &&
    bytes.readUInt32BE(16)===1920 && bytes.readUInt32BE(20)===1080 &&
    Math.ceil(bytes.length/3)*4===preview.length,'Saved PNG has the preview dimensions and length');
  await tap('#dayAlbumClose');
  await hidden('#dayAlbum');
  await eventAck('#dayLeave',entry=>!entry);
  await hidden('#dayDock');
  await reachable('#liveExit','#liveMapBtn','#liveStick');
  const closed=sockets[0].waitForEvent('close',{timeout:40000});
  await tap('#liveExit');
  await hidden('#liveHUD');
  await closed;
  await page.waitForFunction(id=>!document.body.classList.contains('live-active')&&twin.controls.enabled&&
    !twin.scene.getObjectByName('visitor-'+id)&&__festivalSound.contexts.every(c=>c.state==='closed'),selfId);
  ensure(await page.isVisible('#guideBtn')&&!await page.isVisible('#liveRadar')&&
    !await page.locator('#dayAlbum canvas').count()&&!new URL(page.url()).searchParams.has('join'),
    'Leaving restores the ordinary map, disposes audio and clears the photo');
  await shot('home');
  ensure(!sent.some(m=>m.type==='ask'||m.type==='chat') && sockets.length===1,'No model question or public chat');
  assert.deepEqual(blocked,[],'Unexpected HTTP request or inference attempt');
  assert.deepEqual(errors,[],'Uncaught page errors');
  console.log(checks+' phone festival checks passed');
} catch(error){
  await shot('failure').catch(()=>{});
  throw error;
} finally {
  await browser.close();
}
