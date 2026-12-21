import {liveCast as guides,companions} from './campus-people.js?v=775537e84d';
import {hosts} from './festival-people.js?v=775537e84d';
import {campusLife} from './campus-life.js?v=775537e84d';
import {passingHello,exchangeAt} from './campus-chat.js?v=775537e84d';
import {guideAsset} from './guide-actors.js?v=775537e84d';
import {liveTours,liveBuildings,makeTrip,homePose} from './live-paths.js?v=775537e84d';
import {elapsed,riderPose} from './live-expeditions.js?v=775537e84d';
import {stampTour,stampStops} from './trail-book.js?v=775537e84d';
import {events} from './festival-copy.js?v=775537e84d';
import {greetVisitor} from './live-dialogue.js?v=775537e84d';

const $=s=>document.querySelector(s);
const building=id=>liveBuildings.find(b=>b.id===id);
const personalTour=id=>liveTours.find(t=>t.guide===id);
const label=(b,lang)=>(b.code ? b.code+' · ' : '')+(b[lang]||b.en);

export function roomGuides({state,map,friends,terrain,buildings,privateChat,surface,driver,players,strings,addMessage,send,
  showChat,hidePanels,meet,notice,button,node,resetView,muted,festival}) {
  const panel=$('#liveGuidePanel'), toggle=$('#liveGuideBtn'), picker=$('#liveTrail');
  const status=$('#liveOnTour'), to=$('#liveTo'), input=$('#liveInput');
  const faces=$('#liveExperts'), log=$('#liveMessages');
  const people=new Map(), walks=new Map(), riders=new Map();
  const street=campusLife(), social=$('#liveSocial'), listen=$('#liveOverhear'), stroll=$('#liveStroll');
  const proximity=new Map(), recent=new Map();
  let nextCheck=0,nextCaption=0,nextHello=0,nextCross=0,duoKey='',requested=null;
  let chosen='mei', local, offset=0, lastCaption='', boarding, leader, greeting, exiting;
  const clock=()=>performance.now()+offset;
  const me=()=>riders.get(local?.id);
  const count=id=>[...riders.values()].filter(r=>r.guide===id).length;
  const isFollowing=id=>me()?.guide===id;
  const zh=()=>state.lang==='zh';
  const leaders=[...guides,...hosts].map(g=>{
    const face=button('',g.name,()=>choose(g.id));
    face.dataset.guide=g.id;
    face.style.setProperty('--person',g.color);
    const pic=node('img'); pic.alt=''; pic.src=guideAsset(g.id,'webp');
    face.prepend(pic);
    faces.append(face);
    const tag=node('div','live-guide-tag');
    tag.dataset.guide=g.id; tag.style.setProperty('--person',g.color);
    const bubble=node('span','live-say');
    const name=button('live-guide-name','AI · '+g.name,()=>show(true,g.id));
    name.tabIndex=-1;
    name.title=g.name;
    tag.append(bubble,name);
    const person={...g,...homePose(g.id),tag,bubble,mode:'idle',waveUntil:0,sayUntil:0};
    people.set(g.id,person);
    return person;
  });
  const walkers=leaders.slice(0,guides.length);
  const regulars=leaders.slice(0,guides.length-companions.length), alumni=leaders.slice(regulars.length);
  const gap=p=>Math.hypot(p.x-local.x,p.y-local.y);
  function biography() {
    const p=people.get(chosen),s=strings(),w=walks.get(chosen);
    const action=festival.venue(p.id)||p.venue ? s.atEvent : w ? s.walking+' · '+count(chosen)+' '+s.persons :
      p.encounter ? s.meeting+' · '+people.get(p.encounter.partner).name :
        p.returning?s.returning:s.walkingFree;
    $('#liveBiography small').textContent=action+' · '+Math.round(gap(p))+' m';
    stroll.textContent=driver.following===chosen?s.unfollow:s.stroll;
    stroll.disabled=!!w || !!p.venue || !!festival.venue(p.id);
  }
  stroll.onclick=()=>{
    if(festival.active) return notice(strings().inActivity);
    if (driver.following===chosen) driver.stop();
    else if (!driver.follow(local,people.get(chosen))) return notice(strings().errors.blocked);
    show(false);
    $('#liveHUD').focus({preventScroll:true});
  };
  social.onchange=()=>{
    if (!social.checked) {
      listen.hidden=true;
      for(const p of leaders) if(p.ambient) p.sayUntil=p.waveUntil=0;
    }
  };
  const lead=$('#liveLead');
  function routeInfo() {
    const s=strings(), id=picker.value;
    if(!personalTour(chosen)) return;
    const trip=makeTrip(chosen,id);
    const remaining=walks.has(chosen)?trip.duration-elapsed(walks.get(chosen),clock()):trip.duration;
    const steps=$('#liveStops');
    steps.replaceChildren(...trip.stops.map(stop=>{
      const b=building(stop.id);
      return node('span','',b?.code||stop.name[state.lang]);
    }));
    if (trip.stops.length===1) steps.append(node('small','',trip.stops[0].note[state.lang]));
    const minutes=Math.max(1,Math.ceil(remaining/60));
    $('#liveTrailInfo').textContent=(zh()?'往返约 '+minutes+' 分钟。':'About '+minutes+' min round trip. ')+s.tourHint;
    lead.textContent=isFollowing(chosen)?s.drop:walks.has(chosen)?s.joinTrip:s.launchTrip;
  }
  function choose(id,preferred) {
    chosen=id;
    const s=strings(), expert=people.get(id), t=personalTour(id), w=walks.get(id);
    for(const el of faces.children) el.setAttribute('aria-pressed',String(el.dataset.guide===id));
    $('#liveBiography strong').textContent=expert.name+' · '+expert.role[state.lang];
    biography();
    for(const el of panel.querySelectorAll('label[for="liveTrail"],#liveTrail,#liveStops')) el.hidden=!t;
    if(!t) {
      $('#liveTrailInfo').textContent=expert.hello[state.lang];
      lead.textContent=s.inviteGuide;
      return;
    }
    picker.replaceChildren(new Option(t.name[state.lang],t.id));
    picker.add(new Option(stampTour.name[state.lang],stampTour.id));
    const sorted=[...liveBuildings].sort((a,b)=>(a.code||'ZZ').localeCompare(b.code||'ZZ'));
    for(const b of sorted) picker.add(new Option(label(b,state.lang),b.id));
    picker.value=w?.destination || preferred || t.id;
    picker.disabled=!!w;
    routeInfo();
  }
  function show(on,id,preferred) {
    if (on) {
      hidePanels();
      choose(id || me()?.guide || chosen,preferred);
    }
    panel.hidden=!on;
    toggle.setAttribute('aria-expanded',String(on));
  }
  toggle.onclick=()=>show(panel.hidden);
  $('#liveGuideClose').onclick=()=>show(false);
  $('#liveFind').onclick=()=>{show(false);meet(chosen);};
  $('#livePrivate').onclick=()=>{show(false);privateChat(chosen);};
  picker.onchange=routeInfo;
  status.onclick=()=>show(true,leader);
  lead.onclick=()=>{
    const venue=people.get(chosen).venue;
    if(venue){show(false);festival.open(venue);return;}
    if (isFollowing(chosen)) driver.stop();
    else if (!send({type:'tour',guide:chosen,destination:picker.value})) return notice(strings().offline);
    show(false);
    $('#liveHUD').focus({preventScroll:true});
  };
  function recipient() {
    const s=strings(), expert=people.get(to.value);
    $('#liveScope').textContent=expert?s.scope:s.help;
    input.placeholder=expert?s.askHint.replace('{name}',expert.name):s.say;
    input.setAttribute('aria-label',input.placeholder);
  }
  function updateText() {
    const s=strings();
    to.replaceChildren(new Option(s.all,''));
    for (const g of [...guides,...hosts]) to.add(new Option('@'+g.name,g.id));
    recipient();
  }
  function ask(id,draft='') {
    to.value=id;
    recipient();
    showChat(true);
    if(draft && !input.value) input.value=draft;
    input.focus({preventScroll:true});
  }
  $('#liveAsk').onclick=()=>ask(chosen);
  to.onchange=recipient;
  function outgoing(text) {
    const mention=text.match(/^[@＠](mei|marcus|olivia|nora|eli|iris|lina|kai|sam|theo|june|小梅|马库斯|奥利维亚|诺拉|伊莱|艾瑞丝)(?![a-z])[,，:：\s]*/i);
    const typed=mention?.[1].toLowerCase();
    const id=typed ? ({'小梅':'mei','马库斯':'marcus','奥利维亚':'olivia','诺拉':'nora','伊莱':'eli','艾瑞丝':'iris'}[typed]||typed) : to.value;
    if(!id) return {type:'chat',text};
    const q=mention ? text.slice(mention[0].length).trim() : text;
    return {type:'ask',guide:id,text:q || (zh()?'你好':'Hello'),lang:state.lang};
  }
  function say(id,text,{wave=false,action=null,reply=false,quiet=false,ambient=false}={}) {
    const p=people.get(id);
    const now=performance.now();
    p.ambient=ambient;
    p.bubble.textContent=text;
    p.sayUntil=now+Math.min(11000,Math.max(5400,text.length*(zh()?155:76)));
    p.waveUntil=wave ? now+2600 : 0;
    if(quiet) return;
    const row=addMessage(text,{...p,name:'AI · '+p.name});
    row.classList.add('guide-line');
    if(ambient) row.classList.add('street-line');
    const actions=node('div','live-responses');
    if (reply && wave && id==='mei' && !ambient) {
      for (const [name,draft] of zh() ? [['第一次来','第一次来，推荐先去哪儿？'],['校友回访','我是校友，想和老同学聚一聚。']] :
        [['First visit','It’s my first visit. Where should I start?'],['Alumni','I’m back on campus for a reunion.']]) {
        actions.append(button('',name,()=>ask(id,draft)));
      }
    } else if (reply) actions.append(button('',strings().guideChat+' '+p.name,()=>ask(id)));
    if (action) {
      const b=building(action);
      const title=b ? strings().take+' '+(b.code||b[state.lang]) : walks.has(id)?strings().followAlong:strings().startHint;
      const venue=Object.hasOwn(events,action);
      const next=action===stampTour.id ? stampTour.name[state.lang] : title;
      const btn=button('',venue?events[action][state.lang][0]:next,()=>{
        if(venue) festival.open(action,p.venue || walks.has(id) ? '' : id);
        else show(true,p.venue?'mei':id,action);
      });
      btn.dataset.trip=action;
      actions.append(btn);
    }
    if(actions.childElementCount) row.append(actions);
    if(log.scrollHeight-log.scrollTop-log.clientHeight<98) log.scrollTop=log.scrollHeight;
  }
  function welcome(visitor) {
    const free=walkers.filter(g=>!walks.has(g.id) && !g.encounter && !festival.venue(g.id));
    const id=free.find(g=>g.id==='mei' && gap(g)<5)?.id || free.sort((a,b)=>gap(a)-gap(b))[0]?.id || 'mei';
    const current=walks.get(id);
    const own=visitor===local;
    // A newcomer always gets a personal welcome. In a busy room nearby
    // greetings animate in the scene without burying the conversation.
    const quiet=!own && performance.now()-greeting<12000;
    if (quiet) {
      if(!current) people.get(id).waveUntil=performance.now()+2300;
      return;
    }
    greeting=performance.now();
    const line=current ? (zh()?visitor.name+'，欢迎来 UTSC！我们正在带队，点上方的队伍就能加入。':
      'Welcome to UTSC, '+visitor.name+'! We are out on walks. Tap a tour at the top to join.') :
      greetVisitor(id,visitor.name,state.lang);
    say(id,line,{
      wave:!current,reply:own,action:own?(current?.destination||personalTour(id).id):null});
  }

  function receive(msg) {
    const p=players.get(msg.id);
    if (msg.type==='expeditions') return sync(msg);
    if (msg.type==='crossing') return street.applyCrossing(msg);
    if (msg.type==='hello') {
      street.applyGreeting(msg.guide,msg.at,msg.yaw);
      if (!p || !social.checked || muted.has(p.id) || (p!==local && gap(p)>12)) return;
      const own=p===local, friend=people.get(msg.guide);
      if (own) nextHello=clock()+24000;
      if(!friend || (!own && !friend.ambient && friend.sayUntil>performance.now())) return;
      say(friend.id,passingHello(friend.id,p.name,msg.at,state.lang),{wave:true,ambient:true,reply:own});
      return;
    }
    if (!p || muted.has(msg.id)) return;
    const expert=people.get(msg.guide);
    if(!expert) return;
    if(msg.type==='question') {
      const text='@'+expert.name+' '+msg.text;
      addMessage(text,p);
      p.sayUntil=performance.now()+3900;
      p.bubble.textContent=text;
    } else if(msg.type==='answer') {
      say(msg.guide,msg.text,{action:msg.venue||msg.destination,reply:true});
    }
  }
  function sync(data) {
    offset=data.serverNow-performance.now();
    street.restore(data.street,data.serverNow);
    const previous=me();
    const retained=new Set(data.walks.map(w=>w.guide));
    for(const [id] of walks) if(!retained.has(id)) walks.delete(id);
    riders.clear();
    for(const r of data.riders) riders.set(r.id,r);
    // An older roster can still be in flight when two visitors step off at
    // once. Do not reboard this visitor or cancel their first manual step.
    if(exiting && me()?.guide===exiting) riders.delete(local.id);
    else exiting=null;
    for(const info of data.walks) {
      const id=info.guide;
      const trip=makeTrip(id,info.destination);
      if(!trip || walks.get(id)?.start===info.start) continue;
      walks.set(id,{...info,trip,stop:-1});
      const name=trip.name[state.lang];
      const underway=elapsed(info,clock())>6;
      say(id,zh()?'「'+name+'」'+(underway?'正在游览中。':'即将出发。')+'想一起走，点上方的队伍就能跟上。':
        'Our walk · '+name+' · '+(underway?'in progress.':'leaving soon.')+' Tap the tour at the top to join.',{action:info.destination});
    }
    const r=me();
    if (!r || r.guide!==previous?.guide) {
      if (boarding && driver.following===boarding.id) driver.stop();
      boarding=null;
      if (r) {
        const w=walks.get(r.guide);
        const lead=w.trip.at(elapsed(w,clock()));
        boarding={id:'ai-'+r.guide,onTour:true,leader:people.get(r.guide),...riderPose(w.trip,lead,r)};
        driver.joinTour(boarding);
        resetView();
      }
    }
    for(const p of players.values()) if(riders.has(p.id)) p.goal=null;
    if (!panel.hidden) choose(chosen,picker.value);
    lastCaption='';
  }
  function enter(player,data) {
    local=player;
    for(const p of leaders) {
      Object.assign(p,homePose(p.id),{mode:'idle',sayUntil:0,waveUntil:0,lastLine:null,ambient:false,encounter:null});
      p.bubble.hidden=true;
      $('#liveTags').append(p.tag);
    }
    updateText();
    if(data) sync(data);
    if(street.epoch===undefined) street.start(clock());
    for(const p of walkers) if(!walks.has(p.id)) Object.assign(p,street.at(p.id,clock()));
    nextHello=clock()+8500;
    welcome(player);
  }
  function clear() {
    local=boarding=leader=exiting=null;
    walks.clear(); riders.clear();
    friends.group.visible=false;
    proximity.clear();recent.clear();
    requested=null;duoKey='';nextCheck=nextCaption=nextCross=0;
    listen.hidden=true;
    show(false);
    status.hidden=true;
    chosen='mei';
    greeting=lastCaption='';
    for(const p of leaders) p.tag.remove();
  }
  function unobstructed(p) {
    const dx=p.x-local.x,dy=p.y-local.y;
    const a=terrain.worldY(local.x,-local.y)+(local.lift||0);
    const b=terrain.worldY(p.x,-p.y)+(p.lift||0);
    if (Math.abs(a-b)>2.4) return false;
    for(let i=1;i<8;i++) {
      const u=i/8;
      if (buildings.at(local.x+dx*u,a+(b-a)*u+1.75,-local.y-dy*u)>=0) return false;
    }
    return true;
  }
  function encounters(t,now) {
    if (now>nextCaption && !panel.hidden) {nextCaption=now+400;biography();}
    const active=social.checked && !me() && !festival.active && !$('#guideDialog').open;
    let conversation=null;
    // Both actors must actually be present and free. A guided tour or an
    // interrupted approach cannot leave somebody talking to an empty path.
    for (const p of walkers) {
      const e=p.encounter;
      if (!e || festival.venue(p.id) || festival.venue(e.partner)) continue;
      const other=people.get(e.partner);
      if (!other || other.encounter?.key!==e.key ||
          Math.hypot(other.x-p.x,other.y-p.y)>3.3) {
        p.encounter=null;
        if(p.ambient && !p.greeting) p.sayUntil=0;
        continue;
      }
      if(!active || p.id>other.id || Math.min(gap(p),gap(other))>17) continue;
      const line=exchangeAt(p.id,other.id,e,street.seconds(t),state.lang);
      if(!line) continue;
      const speaker=people.get(line.speaker);
      if(!speaker.ambient && speaker.sayUntil>now) continue;
      if(!conversation || gap(speaker)<gap(conversation.speaker)) conversation={speaker,p,other,line};
      if (speaker.lastLine!==line.key) {
        say(speaker.id,line.text,{ambient:true,quiet:true});
        speaker.sayUntil=now+Math.max(0,(line.until-street.seconds(t))*1000);
        speaker.lastLine=line.key;
      }
    }
    listen.hidden=!conversation || walks.size>0 || !panel.hidden;
    if(conversation && duoKey!==conversation.line.key) {
      const {p,other,speaker,line}=conversation;
      duoKey=line.key;
      const portraits=listen.querySelectorAll('img');
      [p,other].forEach((person,i)=>{
        portraits[i].src=guideAsset(person.id,'webp');
        portraits[i].style.background=person.color;
      });
      $('#liveConversation b').textContent=p.name+' & '+other.name+' · '+strings().overhear;
      $('#liveConversation span').textContent=speaker.name+' · '+line.text;
      listen.dataset.turn=line.turn;
      listen.dataset.speaker=speaker.id;
      listen.dataset.encounter=p.encounter.key;
      listen.onclick=()=>meet(speaker.id);
    }
    if (!active || now<nextCheck) return;
    nextCheck=now+420;
    const choices=[];
    for (const p of walkers) {
      if(festival.venue(p.id)) continue;
      const d=gap(p);
      if (d>6) { proximity.delete(p.id);continue; }
      if (d>4 || d<.72 || p.encounter || p.greeting || walks.has(p.id)) continue;
      if(!proximity.has(p.id)) proximity.set(p.id,t);
      const nearSince=proximity.get(p.id);
      if(t<nextHello || t<(recent.get(p.id)||0) || nearSince===Infinity ||
         (requested!==p.id && t-nearSince<500) || !unobstructed(p)) continue;
      choices.push(p);
    }
    const selected=choices.find(p=>p.id===requested)||choices.sort((a,b)=>gap(a)-gap(b))[0];
    if(selected && send({type:'near',guide:selected.id})) {
      proximity.set(selected.id,Infinity);
      recent.set(selected.id,t+45000);
      nextHello=t+2500;
      requested=null;
      return;
    }
    if(t>=nextCross && !conversation && street.seconds(t)>25) {
      const offDuty=walkers.filter(p=>!festival.venue(p.id) && !walks.has(p.id) && gap(p)<17 && !p.encounter && !p.greeting);
      for(const [i,a] of offDuty.entries()) for(const b of offDuty.slice(i+1)) {
        if(Math.hypot(a.x-b.x,a.y-b.y)>3.1 || !street.crossing(a.id,b.id,t,local)) continue;
        send({type:'crossing',a:a.id,b:b.id});
        nextCross=t+6000;
        return;
      }
    }
  }
  function beforeMove(now) {
    const t=clock();
    for (const p of walkers) {
      let w=walks.get(p.id);
      if (w && elapsed(w,t)>=w.trip.duration) {
        // Keep the guide at the finish while the room acknowledges the
        // dismount. A late acknowledgement uses this same return clock.
        street.released(w,w.start+w.trip.duration*1000,w.trip.at(w.trip.duration));
        if(isFollowing(p.id)) {
          say(p.id,strings().finish);
          driver.stop();
        }
        walks.delete(p.id);
        w=null;
        if(!panel.hidden) choose(chosen);
      }
      p.returning=p.greeting=false;
      p.encounter=p.social=p.pose=p.seat=null;
      Object.assign(p,w?w.trip.at(elapsed(w,t)):street.at(p.id,t));
      p.lift=surface(p.x,p.y);
      if (p.seat) {
        const {x,y,yaw,offset,seatHeight}=p.seat;
        const u=Math.cos(yaw),v=Math.sin(yaw);
        const bottom=terrain.worldY(x-.716*u,-y+.716*v),top=terrain.worldY(x+.716*u,-y-.716*v);
        const level=(bottom+top)/2+offset*(top-bottom)/1.432;
        if (p.pose==='sit') {
          p.x=x+offset*u;p.y=y+offset*v;
          p.social={pose:'sit',weight:p.weight,look:p.look,seatHeight,time:street.seconds(t)};
        }
        p.lift+=(level-terrain.worldY(p.x,-p.y)-.4-p.lift)*p.benchBlend;
      }
      if (w) {
        const seconds=elapsed(w,t);
        const i=w.trip.stops.findIndex(stop=>seconds>=stop.at && seconds<stop.until);
        if (i>=0 && w.stop!==i) {
          w.stop=i;
          const stop=w.trip.stops[i],lang=state.lang;
          say(p.id,stop.note[lang],{quiet:!isFollowing(p.id) && Math.hypot(p.x-local.x,p.y-local.y)>26});
        }
      }
    }
    encounters(t,now);
    for(const p of leaders) {
      p.mode=p.walking?'walk':p.waveUntil>now?'wave':p.sayUntil>now?'talk':'idle';
      if(p.social) p.social.talking=p.mode==='talk';
    }
    for (const r of riders.values()) {
      const p=players.get(r.id), w=walks.get(r.guide);
      if (!p || !w) continue;
      const pose=riderPose(w.trip,people.get(r.guide),r);
      if(p===local) {
        if(boarding) {
          const sec=elapsed(w,t);
          const pause=w.destination===stampTour.id && w.trip.stops.find(s=>sec>=s.at && sec<s.until);
          const sight=pause?stampStops.find(s=>s.id===pause.id):null;
          Object.assign(boarding,pose,{sight});
        }
      } else Object.assign(p,pose,{goal:null});
    }
    const own=me();
    if (own && (!boarding || !walks.has(own.guide) || driver.following!==boarding.id)) {
      if(send({type:'unboard'})) {
        exiting=own.guide;
        riders.delete(local.id);
        boarding=null;
      }
    }
    caption(t);
  }
  function caption(t) {
    leader=me()?.guide || walks.keys().next().value;
    const w=walks.get(leader);
    status.hidden=!w;
    if(!w) return;
    const s=strings(), p=people.get(leader), sec=elapsed(w,t);
    const stops=w.trip.stops, next=stops.find(stop=>sec<stop.until);
    const at=next && sec>=next.at;
    const name=next ? next.name[state.lang] : s.backTo;
    const title=p.name+' · '+count(p.id)+' '+s.persons+' · '+(me()?s.walking:s.followAlong);
    const detail=sec<6?s.gather+' '+Math.ceil(6-sec)+' s':(at?s.here:s.heading)+' · '+name+
      (at?'':' · '+Math.max(0,Math.ceil((next?.distance??w.trip.length)-p.distance))+' m');
    if (lastCaption!==title+detail) {
      status.querySelector('b').textContent=title;
      status.querySelector('span').textContent=detail;
      lastCaption=title+detail;
    }
    status.querySelector('i').style.transform='scaleX('+Math.min(1,sec/w.trip.duration)+')';
  }
  return {enter,clear,updateText,show,panel,welcome,receive,outgoing,beforeMove,leaders,people,say,ask,clock,
    get epoch(){return street.epoch;},get ambient(){return social.checked;},
    busy:id=>walks.has(id),
    get stampGuide(){return [...walks.values()].find(w=>w.destination===stampTour.id)?.guide;},
    get tourGuide(){return people.get(me()?.guide);},
    arrived(id) {requested=id; nextCheck=0;},
    render(now) {
      const privateMode=$('#guideDialog').open;
      map.update(now,privateMode,true,regulars,true,false);
      friends.update(now,privateMode,true,alumni,true,false);
    },
    get onTour(){return !!me();},
    person(id) {return people.get(id);},
    followed(id) {return people.get(id?.startsWith('ai-')?id.slice(3):id);}};
}
