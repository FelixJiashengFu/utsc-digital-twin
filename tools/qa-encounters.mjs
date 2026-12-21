// Real rooms and real models. Keep all test profiles in a fresh group and
// forbid any inference request, including the optional localhost relay.
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { browserOptions } from './browser.mjs';

const base=new URL(process.argv[2] || 'http://localhost:8642/');
const code=randomBytes(6).toString('hex');
base.hash='lang=zh&mode=real&year=2026&date=2026-10-20&time=840';
base.search='?lang=zh&join='+code;
const folder=new URL('../qa/',import.meta.url);
mkdirSync(folder,{recursive:true});
const browser=await chromium.launch({...browserOptions,args:[...browserOptions.args,'--disable-background-timer-throttling',
  '--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows']});
const pages=[],errors=[],wires=[];
let checks=0;
function check(pass,label) {assert.ok(pass,label);console.log('PASS',label);checks++;}
const shot=async(p,file)=>{
  await p.mouse.move(0,0);
  await p.screenshot({path:fileURLToPath(new URL('street-'+file+'.png',folder))});
};
async function prepare(name,avatar,width,height) {
  const ctx=await browser.newContext({viewport:{width,height},locale:'zh-CN',deviceScaleFactor:1,serviceWorkers:'block'});
  const p=await ctx.newPage();
  pages.push(p);
  const log=[];wires.push(log);
  p.on('pageerror',e=>errors.push(e.message));
  p.on('websocket',ws=>ws.on('framereceived',e=>log.push(JSON.parse(e.payload))));
  await p.addInitScript(id=>{
    const Socket=window.WebSocket;
    window.WebSocket=class extends Socket {
      constructor(url,...args) {
        if (new URL(url).pathname!=='/v1/rooms/'+id) throw Error('Expected an isolated group');
        super(url,...args);
      }
    };
  },code);
  await ctx.route('**/*',r=>{
    const req=r.request(), url=new URL(req.url());
    if(url.origin==='https://api.open-meteo.com') return r.fulfill({json:{current:{temperature_2m:15,weather_code:0,cloud_cover:5}}});
    if(url.origin===base.origin && req.method()==='GET' && !url.pathname.includes('/api/')) return r.continue();
    errors.push('unexpected endpoint '+url.origin);
    return r.abort();
  });
  await p.goto(base.href,{timeout:90000});
  await p.waitForSelector('#liveJoin[open]',{timeout:60000});
  await p.waitForSelector('#loading',{state:'detached'});
  check(await p.locator('#liveFaces button').count()===11,'eleven playable characters');
  await p.click('#liveFaces [data-id='+avatar+']');
  await p.click('#liveColors button:nth-child('+(avatar==='iris'?5:4)+')');
  await p.fill('#liveName',name);await p.evaluate(()=>document.activeElement?.blur());
  await p.waitForTimeout(850);
  return p;
}
async function enter(p) {
  await p.click('#liveEnter');
  await p.waitForSelector('#liveHUD',{timeout:45000});
  await p.waitForFunction(()=>{
    const mine=document.querySelector('.live-tag.is-me').dataset.id;
    return twin.scene.getObjectByName('visitor-'+mine)?.getObjectByName('CampusTop')?.visible;
  });
  check(true,'custom player clothing renders in 3D');
}
const duo=p=>p.evaluate(()=>{
  const el=document.querySelector('#liveOverhear');
  return {turn:el.dataset.turn,speaker:el.dataset.speaker,key:el.dataset.encounter,
    text:el.innerText,hidden:el.hidden};
});
async function pick(p,id) {
  if (!await p.isVisible('#liveGuidePanel')) await p.click('#liveGuideBtn');
  await p.click('#liveExperts [data-guide='+id+']');
}
try {
  const a=await prepare('青禾','iris',1480,920);
  const b=await prepare('安然','nora',1200,790);
  await a.bringToFront();
  await shot(a,'join');
  await enter(a);
  await a.waitForFunction(()=>{
    const g=twin.scene.getObjectByName('Campus commons');
    return g?.userData.colliders.length>30 && ['CreekCoffee','ReadingCart','Patio','ScienceArt','ClubBoard'].every(n=>g.getObjectByName(n));
  });
  check(true,'Blender kiosks, seating, notice boards, sculpture and collisions loaded');
  await a.waitForTimeout(750);
  await shot(a,'welcome');
  await a.waitForSelector('#liveMessages .street-line',{timeout:24500});
  const first=wires[0].find(m=>m.type==='hello');
  check(first && first.id===wires[0][0].self.id && !wires[0].some(m=>m.type==='question'),
    'a nearby character stops to talk without being asked');
  check((await a.textContent('.street-line')).includes('青禾'),'greeting uses the visitor nickname');
  await shot(a,'hello');
  await a.waitForSelector('#liveOverhear',{timeout:14000});
  const intro=await duo(a);
  check(/Nora/.test(intro.text) && /Eli/.test(intro.text),'Nora and Eli meet at the plaza');
  await shot(a,'pair');
  await enter(b);
  await b.waitForSelector('#liveOverhear',{timeout:8000});
  await a.waitForFunction(()=>document.querySelector('#liveOverhear').dataset.turn==='1');
  await b.waitForFunction(()=>document.querySelector('#liveOverhear').dataset.turn==='1');
  const one=await duo(a),two=await duo(b);
  check(one.speaker!==intro.speaker && one.key===intro.key && one.text===two.text && one.speaker===two.speaker,
    'late arrival sees the same speaker and reply in the same conversation');
  check(wires[0][0].stage.street.epoch===wires[1][0].stage.street.epoch,'both clients use one room clock');
  await a.bringToFront();
  await a.click('#liveOverhear');
  await a.waitForFunction(()=>['eli','nora'].every(id=>twin.scene.getObjectByName('guide-'+id)?.visible),null,{timeout:6000});
  await a.waitForTimeout(560);
  await shot(a,'meeting');
  await a.waitForFunction(()=>document.querySelector('#liveOverhear').dataset.turn==='2');
  check((await duo(a)).speaker===intro.speaker,'the first speaker finishes the three-turn exchange');
  const start=await a.evaluate(()=>['eli','nora'].map(id=>twin.scene.getObjectByName('guide-'+id).position.toArray()));
  await pick(b,'nora');
  await b.uncheck('#liveSocial');
  await b.click('#liveGuideClose');
  check(!await b.isVisible('#liveOverhear'),'nearby chat can be silenced on one device');
  await a.waitForFunction(()=>document.querySelector('#liveOverhear').hidden,null,{timeout:8000});
  await a.waitForTimeout(1600);
  check(await a.evaluate(x=>['eli','nora'].some((id,i)=>{
    const r=twin.scene.getObjectByName('guide-'+id);
    return Math.hypot(r.position.x-x[i][0],r.position.z-x[i][2])>1;
  }),start),'characters walk on after chatting');
  await pick(a,'nora');
  check((await a.textContent('#liveBiography small')).includes(' m'),'guide menu reports the live walking distance');
  await shot(a,'roster');
  await a.click('#liveFind');
  await a.waitForTimeout(900);
  await shot(a,'find');
  await pick(a,'nora');
  await a.click('#liveStroll');
  await a.waitForSelector('#liveFollowing');
  check((await a.textContent('#liveFollowing')).includes('Nora'),'a visitor can walk along with an off-duty guide');
  await a.waitForTimeout(1800);
  await shot(a,'walking');
  await a.click('#liveFollowing');
  if(!await a.isVisible('#liveChat')) await a.click('#liveChatBtn');
  await a.fill('#liveInput','@Iris 在哪里画速写？');
  await a.click('#liveSend');
  await Promise.all(pages.map(p=>p.waitForFunction(()=>document.querySelector('#liveMessages').textContent.includes('铜色外墙'))));
  check(wires.every(list=>list.some(m=>m.type==='answer'&&m.guide==='iris')),'new character participates in public chat in both clients');
  await pick(a,'eli');
  check(await a.inputValue('#liveTrail')==='radio','new character can lead a themed tour');
  await a.click('#liveLead');
  await a.waitForSelector('#liveFollowing');
  await b.waitForFunction(()=>document.querySelector('#liveOnTour b').textContent.includes('Eli'));
  check(true,'both visitors see a new character switch from roaming to leading');
  await a.click('#liveFollowing');
  await b.waitForSelector('#liveOnTour',{state:'hidden'});
  await pick(a,'iris');
  await a.click('#livePrivate');
  await a.waitForFunction(()=>document.getElementById('guideDialog').open &&
    document.getElementById('guideName').textContent==='Iris' && !document.getElementById('guidePortrait').hidden);
  check((await a.textContent('#guidePrivacy')).includes('仅你可见'),'new guide offers a private conversation');
  await a.click('#guideBack');
  await a.waitForSelector('#guideDialog',{state:'hidden'});
  check((await a.textContent('#liveCount')).startsWith('2 /'),'private view returns to the same live group');
  check(!errors.length,'no inference requests or browser exceptions '+errors.join(' '));
  console.log(checks+' live encounter checks passed');
} catch(e) {
  for (const [idx,p] of pages.entries()) await shot(p,'failure-'+idx).catch(()=>{});
  console.error(wires.map(log=>log.map(m=>m.type).filter(n=>n!=='move')),errors);
  throw e;
} finally {await browser.close();}
