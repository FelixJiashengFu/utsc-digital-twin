import {events,festWords,symbol} from './festival-copy.js?v=775537e84d';
import {capacity,drinks} from './festival-motion.js?v=775537e84d';
import {liveCast} from './campus-people.js?v=775537e84d';
import {guideAsset} from './guide-actors.js?v=775537e84d';

const $=s=>document.querySelector(s);
const rows=['concert','coffee','bench','run','photo'];

export function eventPanel({state,activeList,current,guides,hidePanels,world,join,controls}) {
  const dialog=$('#dayPanel'),openBtn=$('#dayOpen');
  const words=()=>festWords[state.lang];
  let choice='concert',drink='maple',mate='',stamp='';
  const config=()=>events[choice][state.lang];
  function occupancy(kind) {
    return activeList().filter(a=>a.kind===kind).reduce((n,a)=>n+(a.mate?2:1),0);
  }
  function availability() {
    if(!dialog.open) return;
    const w=words(), own=current();
    const others=activeList().filter(a=>a.id!==own?.id);
    const roster=$('#dayMate');
    let m=0;
    for (const opt of roster.options) {
      if(!opt.value) continue;
      const g=liveCast.find(p=>p.id===opt.value);
      opt.disabled=guides().busy(g.id) || others.some(a=>a.mate===g.id);
      opt.textContent=g.name+(opt.disabled?' · '+w.occupied:'');
      if (opt.value===mate && opt.disabled) {mate='';roster.value='';}
    }
    for (const el of dialog.querySelectorAll('[data-event]')) {
      const k=el.dataset.event;
      const count=occupancy(k);
      el.querySelector('small').textContent=own?.kind===k?w.here:count?count+' / '+capacity[k]:events[k][state.lang][2];
      if (k===choice) m=count;
    }
    const space=capacity[choice]-m+(own?.kind===choice?(own.mate?2:1):0);
    const action=$('#dayJoin');
    const busy=space<(mate?2:1);
    action.disabled=busy || !world.loaded;
    action.textContent=busy?w.busy:!world.loaded?w.loading:config()[1];
  }
  function setChoice(kind) {
    choice=kind;
    const w=words(),info=config();
    for(const el of dialog.querySelectorAll('[data-event]')) el.setAttribute('aria-pressed',String(el.dataset.event===kind));
    const hero=$('#eventPhoto');
    hero.className='scene-'+kind;
    const shot=guideAsset('day-'+kind,'webp');
    hero.style.backgroundImage='linear-gradient(0deg,rgba(5,20,35,.96),rgba(5,20,35,0) 58%),url("'+shot+'")';
    $('#dayStory').textContent=info[3];
    $('#dayCategory').textContent=info[0];
    $('#daySub').textContent=info[2];
    $('#dayDrinks').hidden=kind!=='coffee';
    $('#dayDrinks').setAttribute('aria-label',w.choose);
    $('#dayStatus').textContent='';
    for(const el of dialog.querySelectorAll('[data-drink]'))el.setAttribute('aria-pressed',String(el.dataset.drink===drink));
    availability();
  }
  function draw() {
    const w=words(),lang=state.lang;
    // This template contains only internal event copy. No message, nickname
    // or other untrusted profile field is interpolated.
    dialog.innerHTML='<div class="day-head"><div><small>UTSC　/　'+w.intro+'</small><h2 id="dayTitle">'+w.festival+
      '</h2></div><button type="button" id="dayCancel" aria-label="'+w.close+'">×</button></div>'+
      '<div class="day-body"><div id="dayOptions">'+rows.map(k=>{
        const e=events[k];
        return '<button type="button" data-event="'+k+'"><i>'+symbol(k)+'</i><span>'+e[lang][0]+'<small></small></span>'+symbol('arrow')+'</button>';
      }).join('')+'</div><div id="dayDetail"><section id="eventPhoto"><small id="daySub"></small><h3 id="dayCategory"></h3></section>'+
      '<p id="dayStory"></p><div id="dayDrinks">'+drinks.map((d,i)=>'<button type="button" data-drink="'+d+'"><i></i>'+w.flavours[i]+'</button>').join('')+
      '</div><label class="day-peer">'+w.mate+'<select id="dayMate"><option value="">'+w.solo+'</option>'+
      liveCast.map(g=>'<option value="'+g.id+'">'+g.name+'</option>').join('')+'</select></label>'+
      '<div id="dayStatus" role="status"></div><button type="button" id="dayJoin"></button></div></div>';
    $('#dayCancel').onclick=close;
    for(const el of dialog.querySelectorAll('[data-event]'))el.onclick=()=>setChoice(el.dataset.event);
    for(const el of dialog.querySelectorAll('[data-drink]')) el.onclick=()=>{drink=el.dataset.drink;setChoice(choice);};
    $('#dayMate').onchange=e=>{mate=e.target.value;availability();};
    $('#dayJoin').onclick=()=>{
      if (join({op:'join',kind:choice,flavour:choice==='coffee'?drink:undefined,mate:mate||undefined})) close();
    };
  }
  function close() {
    dialog.close();
    document.getElementById('liveHUD').focus({preventScroll:true});
  }
  function open(kind,friend) {
    hidePanels();
    if(!dialog.open) {
      stamp=state.lang;
      draw();
      dialog.showModal();
    }
    mate=liveCast.some(g=>g.id===friend)?friend:'';
    $('#dayMate').value=mate;
    setChoice(Object.hasOwn(events,kind)?kind:current()?.kind && current().kind!=='free'?current().kind:choice);
    const button=dialog.querySelector('[data-event="'+choice+'"]');
    button.focus({preventScroll:true});
    const scroller=$('#dayOptions');
    scroller.scrollLeft=button.offsetLeft-scroller.offsetLeft-10;
    world.warm().then(availability).catch(()=>{ if(dialog.open) $('#dayStatus').textContent=words().failed; });
  }
  openBtn.onclick=()=>open();
  dialog.oncancel=e=>{e.preventDefault();close();};
  dialog.onclick=e=>{
    if(e.target!==dialog) return;
    const r=dialog.getBoundingClientRect();
    if(e.clientX<r.left || e.clientX>r.right || e.clientY<r.top || e.clientY>r.bottom) close();
  };
  function language() {
    if(dialog.open && stamp!==state.lang) {draw();stamp=state.lang;setChoice(choice);}
    controls();
  }
  return {open,close,availability,language,get active(){return dialog.open;}};
}
