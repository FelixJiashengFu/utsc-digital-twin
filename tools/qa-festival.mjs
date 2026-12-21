// Two real desktop clients in a fresh room. Run with a local or published site
// root. The only non-site traffic is the isolated room socket. No inference.
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {mkdirSync, readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {setTimeout as delay} from 'node:timers/promises';
import {chromium} from 'playwright-core';
import {browserOptions} from './browser.mjs';
import {WebSocketServer} from 'ws';
import {createRoom} from '../src/live-protocol.js';
import {once} from 'node:events';

const base=new URL(process.argv[2]||'http://localhost:8642/');
if(!base.pathname.endsWith('/')) base.pathname+='/';
const code=randomBytes(6).toString('hex');
let server,loopback;
if(process.argv.includes('--loopback')) {
  if(!['127.0.0.1','localhost'].includes(base.hostname)) throw Error('Loopback tests require a local preview.');
  const room=createRoom();
  server=new WebSocketServer({port:0,host:'127.0.0.1',path:'/v1/rooms/'+code});
  await once(server,'listening');
  server.on('connection',peer=>{
    room.connect(peer);
    peer.on('message',data=>room.message(peer,data));
    peer.on('close',()=>room.disconnect(peer));
  });
  loopback='ws://127.0.0.1:'+server.address().port;
}
base.search='?lang=zh&join='+code;
base.hash='lang=zh&mode=real&year=2026&date=2026-10-20&time=840';
const out=new URL('../qa/',import.meta.url);
mkdirSync(out,{recursive:true});
const path=name=>fileURLToPath(new URL('fest-'+name+'.png',out));
const browser=await chromium.launch({...browserOptions,args:[...browserOptions.args,
  '--disable-background-timer-throttling','--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows']});
const clients=[],errors=[];
let checks=0;
function check(ok,what) {
  assert.ok(ok,what);
  console.log('PASS',what);
  checks++;
}
const both=fn=>Promise.all(clients.map(fn));
async function shot(c,name) {
  await c.page.mouse.move(0,0);
  await c.page.screenshot({path:path(name)});
}

async function prepare(name,avatar,width,height) {
  const ctx=await browser.newContext({viewport:{width,height},deviceScaleFactor:1,locale:'zh-CN',
    serviceWorkers:'block',reducedMotion:'no-preference',acceptDownloads:true});
  const page=await ctx.newPage();
  const c={page,avatar,messages:[]};
  clients.push(c);
  page.setDefaultTimeout(30000);
  page.on('pageerror',err=>errors.push(avatar+' · '+err.message));
  await page.addInitScript(({path,loopback})=>{
    const Native=window.WebSocket;
    window.WebSocket=class extends Native {
      constructor(url,...args) {
        const target=new URL(url,location.href);
        if(target.pathname!==path || target.search || target.hash) throw Error('Expected only the isolated festival room');
        super(loopback?loopback+path:url,...args);
      }
    };
  },{path:'/v1/rooms/'+code,loopback});
  page.on('websocket',ws=>ws.on('framereceived',({payload})=>{
    const m=JSON.parse(payload.toString());
    if(['welcome','festival','festivalInvite','expeditions','stamp','style','error','emote','highfive'].includes(m.type)) c.messages.push(m);
  }));
  await ctx.route('**/*',route=>{
    const request=route.request(),url=new URL(request.url());
    if(request.method()==='GET' && url.origin==='https://api.open-meteo.com')
      return route.fulfill({json:{current:{temperature_2m:16,weather_code:0,cloud_cover:5}}});
    if(url.origin===base.origin && url.pathname.startsWith(base.pathname) &&
       !url.pathname.includes('/api/') && request.method()==='GET' && !request.headers().authorization)
      return route.continue();
    errors.push('Unexpected '+request.method()+' '+url.origin);
    return route.abort();
  });
  await page.goto(base.href,{timeout:90000});
  await page.waitForSelector('#liveJoin[open]',{timeout:60000});
  await page.waitForSelector('#loading',{state:'detached'});
  check(await page.locator('#liveFaces [data-id]').count()===11,avatar+' can choose among 11 avatars');
  await page.click('#liveFaces [data-id="'+avatar+'"]');
  c.wear=avatar==='kai'?'grad':'maple';
  await page.selectOption('#liveWear',c.wear);
  await page.click('#liveColors button:nth-child('+(avatar==='kai'?4:5)+')');
  await page.fill('#liveName',name);
  await page.locator('#liveName').blur();
  return c;
}
async function enter(c) {
  const p=c.page;
  await p.click('#liveEnter');
  await p.waitForSelector('#liveHUD',{timeout:45000});
  const who=c.messages.find(m=>m.type==='welcome')?.self;
  check(who?.avatar===c.avatar,c.avatar+' confirmed by the room');
  check(who.wear===c.wear,c.avatar+' accessory confirmed by the room');
  c.id=who.id;
  c.rig='visitor-'+c.id;
  await p.waitForFunction(name=>twin.scene.getObjectByName(name)?.getObjectByName('CampusTop')?.visible,c.rig);
  if(await p.isVisible('#liveChatClose')) await p.click('#liveChatClose');
}

// Test actions through the UI. Require a fresh server acknowledgement in both
// sessions, even if an old entry for the same visitor is still on screen.
async function act(c,button,match,label,type='festival') {
  const starts=clients.map(other=>other.messages.length);
  await c.page.click(button);
  const end=Date.now()+15000;
  while(Date.now()<end) {
    const received=clients.map((other,i)=>other.messages.slice(starts[i]).find(
      m=>m.id===c.id && m.type===type && match(m.entry,m)));
    if(received.every(Boolean)) {
      assert.deepEqual(received[0],received[1],label+' agrees across clients');
      return received[0].entry;
    }
    const failure=c.messages.slice(starts[clients.indexOf(c)]).find(m=>m.type==='error');
    if(failure) throw Error(label+' rejected by room · '+failure.code);
    await delay(50);
  }
  throw Error('Both room clients did not receive '+label);
}
async function select(c,kind,mate='',ice=false) {
  const p=c.page;
  await p.click('#dayOpen');
  await p.waitForSelector('#dayPanel[open]');
  await p.click('#dayPanel [data-event="'+kind+'"]');
  if(ice) await p.click('#dayPanel [data-drink="ice"]');
  assert.equal(await p.inputValue('#dayMate'),'');
  if(mate) await p.selectOption('#dayMate',mate);
  await p.waitForSelector('#dayJoin:enabled');
}
async function join(c,kind) {
  const entry=await act(c,'#dayJoin',a=>a?.kind===kind,c.avatar+' joining '+kind);
  await c.page.waitForSelector('#dayPanel',{state:'hidden'});
  await c.page.waitForSelector('#dayNow');
  assert.ok((await c.page.innerText('#dayNow')).trim(),'Activity status is readable');
  return entry;
}
async function leave(c) {
  await act(c,'#dayLeave',a=>!a || a.kind==='free' || a.end,c.avatar+' leaving');
  await c.page.waitForSelector('#dayLeave',{state:'hidden'});
}

// Check the actual skinned avatars, including the cup's owner and bone, not
// just the HUD. World positions are independent of each visitor's camera.
async function poses(c,expect,timeout=30000) {
  const handle=await c.page.waitForFunction(expect=>{
    const result={};
    for(const [name,pose,cup] of expect) {
      const rig=twin.scene.getObjectByName(name);
      if(!rig?.visible || !pose.split('|').includes(rig.userData.activityPose)) return false;
      for(let parent=rig.parent;parent;parent=parent.parent) if(!parent.visible) return false;
      const point=obj=>obj.getWorldPosition(rig.position.clone());
      const hip=rig.getObjectByName('mixamorigHips');
      if(!hip) return false;
      const base=point(rig),height=point(hip).y-base.y;
      if(pose==='sit' && (height<.52 || height>.69)) return false;
      if(cup) {
        const held=rig.getObjectByName('Drink · ice');
        if(!held?.visible || held.parent!==rig.getObjectByName('mixamorigRightHand')) return false;
        if(cup==='raised' && point(held).y-base.y<1.44) return false;
      }
      result[name]=[base.x,base.z];
    }
    return result;
  },expect,{timeout});
  const result=await handle.jsonValue();
  await handle.dispose();
  return result;
}
function apart(points) {
  const p=Object.values(points);
  return p.every(([x,z],i)=>p.slice(i+1).every(([u,v])=>Math.hypot(x-u,z-v)>.6));
}

async function coffee(a,b) {
  await select(a,'coffee','mei',true);
  await shot(a,'order');
  const order=await join(a,'coffee');
  check(order.flavour==='ice' && order.mate==='mei' && order.second>order.pickup &&
    order.slot!==order.plus,'ice for Kai and Mei has two sequential pickups');
  await select(b,'coffee','',true);
  const friend=await join(b,'coffee');
  check(friend.flavour==='ice' && !friend.mate && friend.pickup>order.second &&
    ![order.slot,order.plus].includes(friend.slot),'friend joins the queue independently');

  // Multiple orders keep the counter busy even when a cold GPU takes time to
  // load the barista. Drink delivery can span a scheduled resident's order.
  await poses(b,[['guide-lina','serve']],45000);
  await shot(b,'counter');
  const cups=[[a.rig,'drink',true],[b.rig,'drink',true]];
  await both(c=>poses(c,cups,60000));
  check(true,'both players hold their own iced coffee on both clients');
  await shot(a,'coffee');
  await Promise.all([act(a,'#daySip',entry=>entry?.sip,'manual sip'),
    both(c=>poses(c,[[a.rig,'drink','raised']],9000))]);
  check(true,'Kai lifts the cup towards his mouth on both screens');
}

async function bench(a,b) {
  await select(a,'bench','mei');
  const seat=await join(a,'bench');
  check(seat.mate==='mei' && seat.drink==='ice','Mei and the cup travel to the coffee garden');
  await act(a,'#dayInvite',(_,m)=>m.kind==='bench','bench invitation','festivalInvite');
  await b.page.waitForSelector('#dayNudge');
  await b.page.click('#dayNudge');
  await b.page.waitForSelector('#dayPanel[open]');
  check(await b.page.inputValue('#dayMate')==='' &&
    await b.page.isVisible('#dayPanel [data-event="bench"][aria-pressed="true"]'),
    'the invitation opens the bench panel without reserving a guide');
  const friend=await join(b,'bench');
  check(friend.drink==='ice' && !friend.mate && new Set([seat.slot,seat.plus,friend.slot]).size===3,
    'the invitation seats both visitors and Mei separately');
  const occupants=[[a.rig,'sit',true],[b.rig,'sit',true],['guide-mei','sit']];
  const positions=await both(c=>poses(c,occupants));
  check(positions.every(apart),'three distinct seated poses with lowered hips in both clients');
  await shot(a,'bench');
  await both(leave);
  check(true,'both visitors stand up and leave the bench');
}

async function concert(a,b) {
  await both(c=>select(c,'concert'));
  await both(c=>join(c,'concert'));
  await both(c=>poses(c,[[a.rig,'dance'],[b.rig,'dance'],['guide-theo','dance|clap']]));
  await both(async c=>{
    await c.page.waitForFunction(()=>{
      const group=twin.scene.getObjectByName('Campus band');
      return group?.visible && ['DrumSet','ElectricPiano','PercRHand','SynthLHand']
        .every(n=>group.getObjectByName(n)?.isMesh);
    });
    const start=await c.page.evaluate(()=>['PercRHand','SynthLHand'].map(
      name=>twin.scene.getObjectByName(name).position.toArray()));
    await c.page.waitForFunction(initial=>['PercRHand','SynthLHand'].every((name,i)=>{
      const hand=twin.scene.getObjectByName(name);
      return hand.position.distanceTo(hand.position.clone().fromArray(initial[i]))>.015;
    }),start);
  });
  check(true,'both screens show Theo, two dancers and moving drum and piano hands');
  await shot(a,'concert');
  const [clap]=await Promise.all([act(a,'#dayClap',e=>Number.isFinite(e?.clap),'clap'),
    both(c=>poses(c,[[a.rig,'clap']],8000))]);
  check(Number.isInteger(clap.index) && typeof clap.hit==='boolean','server evaluates a clap against the shared beat');
  await a.page.click('#dayMore');
  await a.page.waitForSelector('#dayRanks[open] tbody tr.rank-self');
  assert.equal(await a.page.locator('#dayRanks tbody tr').count(),2);
  const hits=await a.page.locator('#dayRanks .rank-self td').nth(2).textContent();
  check(Number(hits)===Number(clap.hit),'live music score matches the room judgement');
  await shot(a,'scores');
  await a.page.click('#rankClose');
  await shot(a,'clap');
}

async function photo(a,b) {
  await both(c=>select(c,'photo'));
  const rows=await both(c=>join(c,'photo'));
  check(rows[0].slot!==rows[1].slot,'both clients have a spot on the photo steps');
  await both(c=>poses(c,[[a.rig,'wave'],[b.rig,'wave']]));
  await shot(a,'photo');
  const flash=await act(a,'#dayShutter',e=>Number.isFinite(e?.shot),'shutter');
  check(flash.shot>flash.start,'room schedules a shared shutter countdown');
  await both(c=>c.page.waitForSelector('#dayAlbum[open]'));
  await shot(a,'album');
  const [file]=await Promise.all([a.page.waitForEvent('download'),a.page.click('#daySave')]);
  await file.saveAs(path('postcard'));
  const image=readFileSync(path('postcard'));
  const png=Buffer.from([137,80,78,71,13,10,26,10]);
  check(image.subarray(0,8).equals(png) && image.toString('ascii',12,16)==='IHDR' &&
    image.readUInt32BE(16)===1920 && image.readUInt32BE(20)===1080 &&
    image.subarray(-8,-4).toString('ascii')==='IEND' && image.length>20000,
    'a complete 1920 × 1080 PNG postcard downloads to disk');
  await both(async c=>{
    if(await c.page.isVisible('#dayAlbum')) await c.page.click('#dayAlbumClose');
    await c.page.waitForSelector('#dayAlbum',{state:'hidden'});
  });
  check(true,'both visitors see and dismiss the local photo preview');
}

async function run(a,b) {
  // Have both entry forms ready before starting the seven-second clock.
  await both(c=>select(c,'run'));
  const slots=await both(c=>join(c,'run'));
  check(slots[0].batch===slots[1].batch && slots[0].slot!==slots[1].slot &&
    slots.every(s=>!s.late && s.start<s.batch),'same countdown with two different running lanes');
  await shot(a,'countdown');
  const runners=[[a.rig,'jog'],[b.rig,'jog'],['guide-kai','jog']];
  const from=await both(c=>poses(c,runners));
  const surge=await act(a,'#dayBoost',e=>e?.boost>=e?.batch,'running boost');
  check(surge.boost>=slots[0].batch,'the server accepts a boost after the start');
  await both((c,i)=>c.page.waitForFunction(start=>Object.entries(start).every(([id,[x,z]])=>{
    const r=twin.scene.getObjectByName(id);
    return r?.visible && r.userData.activityPose==='jog' && Math.hypot(r.position.x-x,r.position.z-z)>3;
  }),from[i]));
  check(true,'both clients see Kai and the two runners move at least three metres');
  await shot(a,'run');
  if(process.argv.includes('--full-lap')) {
    await a.page.waitForSelector('#dayBoost:enabled');
    await act(a,'#dayBoost',e=>e?.boost>surge.boost,'second boost');
    await a.page.waitForFunction(()=>/\b(6\d|[7-9]\d) \/ 158 m/.test(document.querySelector('#dayNow').textContent),null,{timeout:35000});
    await shot(a,'bend');
    await both(c=>c.page.waitForSelector('#dayAgain:visible:not(:disabled)',{timeout:60000}));
    const labels=await both(c=>c.page.innerText('#dayNow'));
    check(labels.every(v=>v.includes('158 / 158 m')) && /1 \/ 2/.test(labels[0]) && /2 \/ 2/.test(labels[1]),
      'both runners finish 158 m and the two boosts earn first place');
    await shot(a,'finish');
    await both(c=>c.page.click('#dayMore'));
    await both(c=>c.page.waitForSelector('#dayRanks[open] tbody tr.rank-self'));
    const names=await both(c=>c.page.locator('#dayRanks tbody tr:first-child td span').textContent());
    check(names.every(n=>n==='北辰'),'same visitor leads both scoreboards');
    await shot(b,'results');
    await both(c=>c.page.click('#rankClose'));
    await both(c=>poses(c,[[a.rig,'cheer'],[b.rig,'cheer'],['guide-kai','cheer']]));
    check(true,'finishers clear the race course and cheer');
  }
  await both(leave);
}

async function reactions(a,b) {
  const guests=[a,b];
  const invite=async()=>{
    await a.page.click('#reactionsBtn');
    await a.page.waitForSelector('#liveReactions[open]');
    await shot(a,'emotes');
    await a.page.click('#liveReactions [data-target="'+b.id+'"]');
    await b.page.waitForSelector('#fiveOffer:not([hidden])');
  };
  await invite();
  await shot(b,'offer');
  await b.page.click('#fiveOffer .decline-five');
  await a.page.waitForFunction(()=>document.querySelector('#liveToast').textContent.includes('没有击掌'));
  check(guests.every(c=>!c.messages.some(m=>m.type==='highfive')),'declining a private request leaves both avatars in place');
  await b.page.click('#reactionsBtn');
  await b.page.click('#liveReactions [data-action="heart"]');
  await both(c=>poses(c,[[b.rig,'heart']],5000));
  await delay(800);
  await shot(a,'heart');
  await delay(6700);
  await invite();
  await b.page.click('#fiveOffer .accept-five');
  await both(c=>poses(c,[[a.rig,'highfive'],[b.rig,'highfive']],7000));
  await both(c=>c.page.waitForFunction(ids=>{
    const rigs=ids.map(id=>twin.scene.getObjectByName(id));
    const point=o=>o.getWorldPosition(o.position.clone());
    const hands=rigs.map(r=>point(r.getObjectByName('mixamorigRightHandIndex1')));
    return hands[0].distanceTo(hands[1])<.24 && Math.abs(rigs[0].position.distanceTo(rigs[1].position)-1)<.04;
  },[a.rig,b.rig],{timeout:4500}));
  check(true,'both clients show a real high five at the same time');
  await both((c,i)=>shot(c,'five-'+i));
  await delay(2800);
  await both(c=>c.page.waitForFunction(names=>names.every(id=>
    !twin.scene.getObjectByName(id)?.userData.activityPose),[a.rig,b.rig]));
  check(true,'hand poses return to idle');
  await both(c=>select(c,'photo',c===a?'mei':'iris'));
  await both(c=>join(c,'photo'));
  await act(a,'#dayPose',e=>e?.action==='heart','new photo pose');
  await both(c=>poses(c,[[a.rig,'heart'],[b.rig,'wave'],['guide-mei','cheer'],['guide-iris','cheer']]));
  await act(b,'#dayShutter',e=>e?.shot,'group shot');
  await both(c=>c.page.waitForSelector('#dayAlbum[open]'));
  const [file]=await Promise.all([a.page.waitForEvent('download'),a.page.click('#daySave')]);
  await file.saveAs(path('four-friends'));
  check(true,'two alumni and two guides saved a shared photo using the new gestures');
  await both(async c=>{await c.page.click('#dayAlbumClose');await leave(c);});
  const positions=await both(c=>c.page.evaluate(ids=>ids.map(id=>twin.scene.getObjectByName(id)?.position.toArray()),
    [a.rig,b.rig]));
  check(positions.every(([u,v])=>u && v && Math.hypot(u[0]-v[0],u[2]-v[2])>.65),'both departing visitors have room on the apron');
  await a.page.click('#liveChatBtn');
  await a.page.fill('#liveInput','@Mei 一起去喝咖啡吧');
  await a.page.press('#liveInput','Enter');
  await a.page.waitForSelector('#liveMessages [data-trip="coffee"]');
  await shot(a,'coffee-invite');
  await a.page.locator('#liveMessages [data-trip="coffee"]').last().click();
  await a.page.waitForSelector('#dayPanel[open]');
  check(await a.page.inputValue('#dayMate')==='mei' && await a.page.isVisible('#dayDrinks'),
    'a natural-language coffee invitation opens the correct event with Mei');
  await a.page.click('#dayCancel');
  check(!clients.some(c=>c.messages.some(m=>m.type==='error')),'no rejected actions');
}

async function trail(a,b) {
  await both(c=>c.page.waitForFunction(()=>twin.scene.getObjectByName('Virtual campus stamp trail')?.visible));
  await a.page.click('#trailOpen');
  await a.page.waitForSelector('#trailBook[open]');
  await a.page.selectOption('#trailLeader','iris');
  await shot(a,'trail-start');
  await a.page.click('#trailStart');
  await both(c=>c.page.waitForSelector('#liveOnTour'));
  await b.page.click('#trailOpen');
  await b.page.waitForSelector('#trailLeader:disabled');
  assert.equal(await b.page.inputValue('#trailLeader'),'iris');
  await shot(b,'trail-join');
  await b.page.click('#trailStart');
  await both(c=>c.page.waitForFunction(()=>document.querySelector('#liveOnTour b').textContent.includes('2 ')));
  check(true,'desktop and mobile joined one guided stamp walk');
  const places=['cycle','books','maple','orbit'];
  for(const [i,stop] of places.entries()) {
    await both(c=>c.page.waitForFunction(n=>document.querySelector('#trailCount').textContent===n+'/4',i+1,{timeout:93000}));
    await delay(4300);
    for(const c of clients) {
      const ids=c.messages.filter(m=>m.type==='stamp' && m.stop===stop).map(m=>m.id).sort();
      assert.deepEqual(ids,[a.id,b.id].sort());
      const visible=await c.page.evaluate(id=>{
        const group=twin.scene.getObjectByName('Virtual campus stamp trail');
        const site=group.children.find(s=>s.userData.trail===id);
        return site?.visible && site.children[0].visible;
      },stop);
      assert.ok(visible,'visible exhibit '+stop);
    }
    await both((c,j)=>shot(c,'trail-'+stop+(j?'-phone':'')));
    check(true,stop+' station, both marks seen by both visitors');
  }
  await both(c=>c.page.click('#trailOpen'));
  await both(c=>c.page.waitForSelector('#trailSave:visible'));
  await shot(b,'trail-complete');
  const [file]=await Promise.all([a.page.waitForEvent('download'),a.page.click('#trailSave')]);
  await file.saveAs(path('stamps'));
  const image=readFileSync(path('stamps'));
  check(image.readUInt32BE(16)===1680 && image.readUInt32BE(20)===1040 && image.length>30000,
    'completed stamp book downloads a local souvenir');
  await both(c=>c.page.click('#trailClose'));
  await both(c=>c.page.waitForSelector('#liveOnTour',{state:'hidden',timeout:103000}));
  await delay(900);
  await both(c=>c.page.waitForFunction(id=>{
    const p=twin.scene.getObjectByName(id)?.position;
    return p && Math.hypot(p.x+14.7,p.z-30.7)<10;
  },c.rig));
  check(true,'both visitors return to the Student Centre and regain control');
  check(!clients.some(c=>c.messages.some(m=>m.type==='error')),'no server errors or rejected positions');
}

try {
  const walking=process.argv.includes('--trail');
  const a=await prepare('北辰','kai',1500,920);
  const mobile=walking || process.argv.includes('--social');
  const b=await prepare('小满','lina',mobile?390:1260,mobile?844:820);
  await a.page.bringToFront();
  await shot(a,'join');
  await enter(a);
  await enter(b);
  await both(c=>c.page.waitForFunction(()=>/^2\s*\//.test(document.querySelector('#liveCount').textContent)));
  check(a.id!==b.id,'two independent visitors join the same isolated room');
  await both(c=>c.page.waitForFunction(ids=>ids.every(([id,wear])=>
    twin.scene.getObjectByName(id)?.getObjectByName('Wearable-'+wear)?.visible),[[a.rig,a.wear],[b.rig,b.wear]]));
  check(true,'both clients see both accessories');
  await a.page.click('#liveRosterBtn');
  await a.page.selectOption('#liveChange','audio');
  await both(c=>c.page.waitForFunction(id=>{
    const model=twin.scene.getObjectByName(id);
    return model?.getObjectByName('Wearable-audio')?.visible && !model.getObjectByName('Wearable-grad');
  },a.rig));
  check(true,'accessory change appears on both screens');
  await shot(a,'roster');
  await a.page.click('#liveRosterClose');
  if(walking) await trail(a,b);
  else if(process.argv.includes('--social')) await reactions(a,b);
  else {
    await coffee(a,b);
    await bench(a,b);
    await concert(a,b);
    await photo(a,b);
    await run(a,b);
  }
  check(!errors.length,'no inference requests or browser exceptions '+errors.join(' '));
  console.log(checks+' festival checks passed');
} catch(error) {
  await both(c=>shot(c,'failure-'+c.avatar).catch(()=>{}));
  for(const c of clients) console.error(c.avatar,c.messages.slice(-8).map(m=>[
    m.type,m.entry?.kind,m.entry?.slot,m.code]));
  throw error;
} finally {
  await browser.close();
  server?.close();
}
