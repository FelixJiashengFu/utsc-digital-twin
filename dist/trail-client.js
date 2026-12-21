import {stampTour,stampStops,stamped,stampCount,fullBook,canStamp} from './trail-book.js?v=775537e84d';
import {stampIcon,souvenir} from './stamp-art.js?v=775537e84d';
import {castIds} from './campus-people.js?v=775537e84d';
import {streetView} from './street-view.js?v=775537e84d';
import {addTrailSet} from './trail-set.js?v=775537e84d';

const $=s=>document.querySelector(s);
const copy={
  zh:{title:'校园集章册',intro:'任选一站步行前往，或跟向导绕校园走一圈。抵达自动盖章，集齐四枚可下载纪念卡。',
    your:'我的进度',walk:'步行前往',start:'和向导出发',together:'跟上队伍',collected:'已盖章',wait:'已在队伍中',
    tour:'四站往返约 5 分钟',busy:'向导都在忙，请稍后再试。',save:'保存纪念卡',done:'四站集齐，打开集章册保存纪念卡！',
    team:'同房校友',group:'人集齐',note:'虚拟景点 · 印章随本次在线会话保留',with:'同行向导',metres:'米',near:'已抵达',here:'获得印章'},
  en:{title:'Stamp book',intro:'Walk to a stop or join the guided loop. Collect a stamp on arrival. All four unlock a souvenir card.',
    your:'My stamps',walk:'Walk here',start:'Start guided walk',together:'Join walk',collected:'Stamped',wait:'Walking now',
    tour:'Four stops · about 5 min',busy:'All guides are busy. Try again soon.',save:'Save souvenir',done:'All four! Open Stamps to save your souvenir.',
    team:'In this room',group:'complete',note:'Virtual exhibits · stamps last for this session',with:'Guide',metres:'m',near:'Here',here:'Stamp collected'},
};
export function campusPassport(o) {
  const {state,festival,mentors,scene,fixtures,redraw,camera,controls,send,players,notice,muted,peopleChanged}=o;
  const trigger=$('#trailOpen'),counter=$('#trailCount'),book=$('#trailBook'),lang=()=>state.lang;
  const words=()=>copy[lang()];
  let self,group,loading,cutaway,nextCheck=0,lastTry=0,selected,refreshAt=0,pulse;
  const gap=s=>Math.hypot(s.x-self.x,s.y-self.y);
  function warm(){
    if(!loading) loading=addTrailSet(o).then(set=>{
      group=set;scene.add(set);group.visible=!!self;
      cutaway=streetView(set);
      fixtures.push(...set.userData.colliders);
      redraw();
    }).catch(()=>{loading=null;console.warn('Stamp landmarks unavailable.');});
  }
  function tally() {
    counter.textContent=stampCount(self.stamps)+'/4';
    trigger.classList.toggle('complete',self.stamps===fullBook);
  }
  function enter(p) {
    self=p;
    tally();
    if(group) group.visible=true;
    else warm();
    const url=new URL(location.href);
    if(url.searchParams.get('activity')==='trail') {
      url.searchParams.delete('activity');history.replaceState(null,'',url);
      open();
    }
  }
  function finish() {
    book.close();
    $('#liveHUD').focus({preventScroll:true});
  }
  function collected(p,msg) {
    const site=stampStops.find(s=>s.id===msg.stop);
    if(!site) return;
    p.stamps=msg.stamps;
    if(p===self) {
      tally();
      const done=msg.stamps===fullBook;
      notice(done?words().done:words().here+' · '+site[lang()]+'  '+counter.textContent);
      clearTimeout(pulse);
      trigger.classList.add('collected');
      pulse=setTimeout(()=>trigger.classList.remove('collected'),1800);
    }
    if(p===self || (p.stamps===fullBook && !muted.has(p.id))) {
      const row=o.addMessage(p.name+'  ·  '+site[lang()]+'  ·  '+stampCount(msg.stamps)+'/4');
      row.dataset.id=p.id;row.classList.add('event-line');
    }
    if(book.open) refresh();
    peopleChanged();
  }
  function choose(s) {
    selected=s;
    for(const b of book.querySelectorAll('[data-station]')) b.setAttribute('aria-pressed',String(b.dataset.station===s.id));
    refresh();
  }
  function refresh() {
    const l=lang(),w=words(),count=stampCount(self.stamps);
    const rows=[...players.values()].filter(p=>!muted.has(p.id));
    const complete=rows.filter(p=>p.stamps===fullBook).length;
    $('#trailScore').textContent=w.your+'   '+count+' / 4';
    $('#trailTeam').textContent=w.team+'  ·  '+complete+'/'+rows.length+' '+w.group;
    for(const s of stampStops) {
      const btn=book.querySelector('[data-station="'+s.id+'"]'),ok=stamped(self,s);
      btn.classList.toggle('inked',ok);
      const friends=rows.filter(p=>stamped(p,s));
      btn.querySelector('small').textContent=ok?'✓ '+w.collected:Math.ceil(gap(s))+' '+w.metres;
      btn.title=friends.map(p=>p.name).join(' · ');
    }
    $('#trailTo').textContent=(gap(selected)<1.1?w.near:w.walk)+' · '+selected[l];
    $('#trailTo').disabled=gap(selected)<1.1 || festival.active;
    $('#trailSave').hidden=count!==4;
    const guide=mentors.stampGuide;
    const already=!!guide && guide===mentors.tourGuide?.id;
    const select=$('#trailLeader'),button=$('#trailStart');
    for (const option of select.options) {
      const id=option.value;
      option.disabled=id!==guide && (mentors.busy(id)||!!festival.venue(id));
    }
    if(guide) select.value=guide;
    else if(select.selectedOptions[0]?.disabled) select.value=[...select.options].find(opt=>!opt.disabled)?.value || '';
    select.disabled=!!guide || festival.active;
    button.disabled=festival.active || already || !select.value;
    button.textContent=already?w.wait:guide?w.together:w.start;
    $('#trailNote').textContent=festival.active?o.strings().inActivity:select.value?w.tour:w.busy;
  }
  function open(id) {
    if(!self) return;
    const s=words(),l=lang();
    o.hidePanels();
    book.innerHTML='<div class="trail-heading"><div><small>UTSC  /  CAMPUS WALK</small><h2 id="trailTitle">'+s.title+
      '</h2></div><button id="trailClose" aria-label="'+o.strings().close+'">×</button></div><p>'+s.intro+
      '</p><section class="stamp-paper"><header><b id="trailScore"></b><span id="trailTeam"></span></header>'+
      '<div class="stamp-grid">'+stampStops.map((stop,i)=>
        '<button data-station="'+stop.id+'" style="--seal:'+stop.color+'"><em>0'+(i+1)+'</em><i>'+stampIcon(stop)+
        '</i><b>'+stop[l]+'</b><small></small></button>').join('')+'</div><button id="trailTo"></button></section>'+
      '<div class="trail-guide"><label>'+s.with+'<select id="trailLeader"></select></label>'+
      '<button id="trailStart"></button></div><div class="trail-meta"><span id="trailNote"></span><span>'+s.note+
      '</span></div><button id="trailSave" hidden>'+s.save+'</button>';
    const picker=$('#trailLeader');
    for(const id of castIds) picker.add(new Option(mentors.person(id).name,id));
    for(const b of book.querySelectorAll('[data-station]')) b.onclick=()=>choose(stampStops.find(s=>s.id===b.dataset.station));
    $('#trailClose').onclick=finish;
    $('#trailSave').onclick=()=>souvenir(self,stampStops,l);
    $('#trailStart').onclick=()=>{
      if(!picker.value || festival.active) return;
      if(send({type:'tour',guide:picker.value,destination:stampTour.id})) finish();
      else notice(o.strings().offline);
    };
    $('#trailTo').onclick=()=>{finish();o.go(selected);};
    choose(stampStops.find(s=>s.id===id)||stampStops.find(s=>!stamped(self,s))||stampStops[0]);
    if(!book.open) book.showModal();
  }
  trigger.onclick=()=>open();
  function update(now) {
    if(!self) return;
    if(group) {
      group.userData.update?.(now);
      cutaway(camera.position,controls.target,controls.dist<27);
    }
    if(now<nextCheck) return;
    nextCheck=now+250;
    if(book.open && now>=refreshAt) {refreshAt=now+650;refresh();}
    if(festival.active || self.stamps===fullBook || now<lastTry+1400) return;
    const near=stampStops.find(site=>!stamped(self,site) && canStamp(site,self,mentors.tourGuide));
    if(near && (gap(near)<3.8 || !self.walking) && send({type:'stamp',stop:near.id})) lastTry=now;
  }
  function clear() {
    self=null;nextCheck=lastTry=0;
    if(group) group.visible=false;
    if(book.open) book.close();
    book.replaceChildren();
    clearTimeout(pulse);trigger.classList.remove('collected','complete');
  }
  return {enter,update,open,collected,clear,get active(){return book.open;}};
}
