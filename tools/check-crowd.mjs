import assert from 'node:assert/strict';
import {spaceWalkers} from '../src/live-crowd.js';
import {activityReply} from '../src/campus-conversation.js';
import {castIds} from '../src/campus-people.js';
import {photoShift,activityPose} from '../src/festival-motion.js';
import {festivalSite} from '../src/festival-site.js';

const driver={clear:()=>true,ground:(x,y)=>x*.012+y*.014};
const actor=(id,yaw)=>({id,x:0,y:0,yaw,walking:true});
const a=actor('east',Math.PI/2),b=actor('west',-Math.PI/2);
const place=p=>p.sidestepped||p;
const gap=(u,v)=>Math.hypot(place(u).x-place(v).x,place(u).y-place(v).y);
let closest=Infinity;
for (let tick=-140;tick<140;tick++) {
  const x=tick*.015;a.x=x;b.x=-x;
  spaceWalkers([a,b],a,driver,()=>null,1/60);
  assert.equal(a.x,x);
  assert.equal(b.x,-x);
  closest=Math.min(closest,gap(a,b));
}
assert.ok(closest>.6);
const c=actor('concert',0),d=actor('visitor',Math.PI);
for(let i=0;i<6;i++) spaceWalkers([d,c],c,driver,id=>id==='concert'?'concert':null,.016);
assert.ok(gap(c,d)>.65);
assert.equal(c.sidestepped,null);
spaceWalkers([c,d],c,{...driver,clear:()=>false},()=>null,.016);
assert.ok(!d.sidestepped && !c.sidestepped,'no offset inside a wall');
console.log('PASS · approaching pairs, occupied places, walls and unchanged navigation · '+closest.toFixed(2)+' m');

for(const guide of castIds) {
  for(const [kind,zh,en] of [
    ['coffee','一起去喝咖啡','Grab coffee with me?'],['photo','一起合影吧','Group photo'],
    ['concert','去听音乐会','Live music'],['bench','坐下来聊天','Take a seat'],['run','去欢乐跑','Go for a run']]) {
    for(const [lang,q] of [['zh',zh],['en',en]]) {
      const answer=activityReply(guide,q,lang);
      assert.equal(answer.venue,kind);
      assert.ok(answer.text.length>10);
      assert.ok(activityReply(guide,q,lang,{mate:guide,kind}).text.length>10);
    }
  }
  assert.equal(activityReply(guide,'带我集章','zh').destination,'stamp-walk');
  assert.equal(activityReply(guide,'Where is IC?','en'),null);
  assert.equal(activityReply(guide,'I need coffee','en'),null);
  assert.equal(activityReply(guide,'图书馆在哪里？','zh'),null);
  assert.ok(activityReply(guide,'你最想念什么？','zh',{mate:guide,kind:'bench'}).text.length>10);
}
for(let n=1;n<=7;n++) {
  const marks=Array.from({length:n},(_,slot)=>({kind:'photo',slot,start:0}));
  const xs=marks.map(p=>activityPose(p,400,0,[],false,photoShift(marks)).x);
  assert.ok(Math.abs(Math.max(...xs)+Math.min(...xs)-festivalSite.photo.x*2)<.0001);
}
console.log('PASS · room activities, bilingual companion answers, building fallback and centered photo poses');
