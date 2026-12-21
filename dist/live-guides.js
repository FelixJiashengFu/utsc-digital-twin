import {guides} from './guidebook.js?v=a6749fbde5';
import {guideAsset} from './guide-actors.js?v=a6749fbde5';
import {liveTours,liveBuildings,makeTrip,homePose} from './live-paths.js?v=a6749fbde5';
import {elapsed,riderPose} from './live-expeditions.js?v=a6749fbde5';
import {greetVisitor} from './live-dialogue.js?v=a6749fbde5';

const $=s=>document.querySelector(s);
const building=id=>liveBuildings.find(b=>b.id===id);
const personalTour=id=>liveTours.find(t=>t.guide===id);
const label=(b,lang)=>(b.code ? b.code+' · ' : '')+(b[lang]||b.en);

export function roomGuides({state,map,privateChat,surface,driver,players,strings,addMessage,send,
  showChat,hidePanels,meet,notice,button,node,resetView,muted}) {
  const panel=$('#liveGuidePanel'), toggle=$('#liveGuideBtn'), picker=$('#liveTrail');
  const status=$('#liveOnTour'), to=$('#liveTo'), input=$('#liveInput');
  const faces=$('#liveExperts'), log=$('#liveMessages');
  const people=new Map(), walks=new Map(), riders=new Map();
  let chosen='mei', local, offset=0, lastCaption='', boarding, leader, greeting, exiting;
  const clock=()=>performance.now()+offset;
  const me=()=>riders.get(local?.id);
  const count=id=>[...riders.values()].filter(r=>r.guide===id).length;
  const isFollowing=id=>me()?.guide===id;
  const zh=()=>state.lang==='zh';
  const leaders=guides.map(g=>{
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
  const lead=$('#liveLead');
  function routeInfo() {
    const s=strings(), id=picker.value;
    const trip=makeTrip(chosen,id);
    const remaining=walks.has(chosen)?trip.duration-elapsed(walks.get(chosen),clock()):trip.duration;
    const steps=$('#liveStops');
    steps.replaceChildren(...trip.stops.map(stop=>{
      const b=building(stop.id);
      return node('span','',b.code||stop.name[state.lang]);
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
    $('#liveBiography small').textContent=w ? s.walking+' · '+count(id)+' '+s.persons : s.nearby;
    picker.replaceChildren(new Option(t.name[state.lang],t.id));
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
    for (const g of guides) to.add(new Option('@'+g.name,g.id));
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
    const mention=text.match(/^[@＠](mei|marcus|olivia|小梅|马库斯|奥利维亚)(?![a-z])[,，:：\s]*/i);
    const typed=mention?.[1].toLowerCase();
    const id=typed ? ({'小梅':'mei','马库斯':'marcus','奥利维亚':'olivia'}[typed]||typed) : to.value;
    if(!id) return {type:'chat',text};
    const q=mention ? text.slice(mention[0].length).trim() : text;
    return {type:'ask',guide:id,text:q || (zh()?'你好':'Hello'),lang:state.lang};
  }
  function say(id,text,{wave=false,action=null,reply=false,quiet=false}={}) {
    const p=people.get(id);
    const now=performance.now();
    p.bubble.textContent=text;
    p.sayUntil=now+Math.min(11000,Math.max(5400,text.length*(zh()?155:76)));
    p.waveUntil=wave ? now+2600 : 0;
    if(quiet) return;
    const row=addMessage(text,{...p,name:'AI · '+p.name});
    row.classList.add('guide-line');
    const actions=node('div','live-responses');
    if (reply && wave && id==='mei') {
      for (const [name,draft] of zh() ? [['第一次来','第一次来，推荐先去哪儿？'],['校友回访','我是校友，想和老同学聚一聚。']] :
        [['First visit','It’s my first visit. Where should I start?'],['Alumni','I’m back on campus for a reunion.']]) {
        actions.append(button('',name,()=>ask(id,draft)));
      }
    } else if (reply) actions.append(button('',strings().guideChat+' '+p.name,()=>ask(id)));
    if (action) {
      const b=building(action);
      const title=b ? strings().take+' '+(b.code||b[state.lang]) : walks.has(id)?strings().followAlong:strings().startHint;
      const btn=button('',title,()=>show(true,id,action));
      btn.dataset.trip=action;
      actions.append(btn);
    }
    if(actions.childElementCount) row.append(actions);
    if(log.scrollHeight-log.scrollTop-log.clientHeight<98) log.scrollTop=log.scrollHeight;
  }
  function welcome(visitor) {
    const id=leaders.find(g=>!walks.has(g.id))?.id || 'mei';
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
    if (!p || muted.has(msg.id)) return;
    const expert=people.get(msg.guide);
    if(!expert) return;
    if(msg.type==='question') {
      const text='@'+expert.name+' '+msg.text;
      addMessage(text,p);
      p.sayUntil=performance.now()+3900;
      p.bubble.textContent=text;
    } else if(msg.type==='answer') {
      say(msg.guide,msg.text,{action:msg.destination,reply:true});
    }
  }
  function sync(data) {
    offset=data.serverNow-performance.now();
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
      Object.assign(p,homePose(p.id),{mode:'idle',sayUntil:0,waveUntil:0});
      p.bubble.hidden=true;
      $('#liveTags').append(p.tag);
    }
    updateText();
    if(data) sync(data);
    welcome(player);
  }
  function clear() {
    local=boarding=leader=exiting=null;
    walks.clear(); riders.clear();
    show(false);
    status.hidden=true;
    chosen='mei';
    greeting=lastCaption='';
    for(const p of leaders) p.tag.remove();
  }
  function beforeMove(now) {
    const t=clock();
    for (const p of leaders) {
      let w=walks.get(p.id);
      if (w && elapsed(w,t)>=w.trip.duration) {
        if(isFollowing(p.id)) {
          say(p.id,strings().finish);
          driver.stop();
        }
        walks.delete(p.id);
        w=null;
        if(!panel.hidden) choose(chosen);
      }
      Object.assign(p,w?w.trip.at(elapsed(w,t)):homePose(p.id));
      p.lift=surface(p.x,p.y);
      if (w) {
        const seconds=elapsed(w,t);
        const i=w.trip.stops.findIndex(stop=>seconds>=stop.at && seconds<stop.until);
        if (i>=0 && w.stop!==i) {
          w.stop=i;
          const stop=w.trip.stops[i],lang=state.lang;
          say(p.id,stop.note[lang],{quiet:!isFollowing(p.id) && Math.hypot(p.x-local.x,p.y-local.y)>26});
        }
      }
      p.mode=p.walking?'walk':p.waveUntil>now?'wave':p.sayUntil>now?'talk':'idle';
    }
    for (const r of riders.values()) {
      const p=players.get(r.id), w=walks.get(r.guide);
      if (!p || !w) continue;
      const pose=riderPose(w.trip,people.get(r.guide),r);
      if(p===local) {
        if(boarding) Object.assign(boarding,pose);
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
  return {enter,clear,updateText,show,panel,welcome,receive,outgoing,beforeMove,leaders,
    render(now) { map.update(now,$('#guideDialog').open,true,leaders,true,false); },
    get onTour(){return !!me();},
    person(id) {return people.get(id);},
    followed(id) {return id?.startsWith('ai-') ? people.get(id.slice(3)) : null;}};
}
