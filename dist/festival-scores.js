import {loop,raceStats} from './festival-motion.js?v=775537e84d';
import {guideAsset} from './guide-actors.js?v=775537e84d';
const $=s=>document.querySelector(s);
const scoreCopy={
  zh:{run:'本场欢乐跑',concert:'草坪节拍榜',place:'名次',name:'校友',hits:'合拍',best:'最高连击',
    distance:'进度',time:'用时',seconds:'秒',you:'你',late:'跟跑',title:'看榜单',close:'关闭榜单',
    runFoot:'按抵达终点的用时排名。跟跑者和 AI 伙伴不计名次。',concertFoot:'本次入场以来的合拍次数，同分时看最高连击。',private:'仅显示仍在本场的访客。'},
  en:{run:'Alumni fun run',concert:'Lawn rhythm board',place:'Rank',name:'Visitor',hits:'On beat',best:'Best streak',
    distance:'Progress',time:'Time',seconds:'s',you:'You',late:'Late',title:'Scores',close:'Close scores',
    runFoot:'Finish times decide the result. Late runners and AI companions are unranked.',concertFoot:'Total hits since joining the show. The best streak breaks a tie.',private:'Only current visitors are shown.'},
};

export function standings(a,rows,t) {
  const run=a.kind==='run';
  const list=rows.filter(v=>v.kind===a.kind && (!run || v.batch===a.batch)).map(v=>{
    const r=run?raceStats(v,t):null;
    return {entry:v,stats:r,first:run?r.finish?loop.length:r.distance:v.hits||0,
      second:run?r.finish?-r.seconds:0:v.best||0};
  }).sort((l,r)=>Number(!!l.entry.late)-Number(!!r.entry.late)||r.first-l.first||r.second-l.second||
    l.entry.start-r.entry.start||l.entry.id.localeCompare(r.entry.id));
  let rank=1,previous;
  for(const [i,line] of list.entries()) {
    if(previous && (previous.first!==line.first || previous.second!==line.second)) rank=i+1;
    line.rank=line.entry.late?null:rank;
    previous=line;
  }
  return list;
}

export function scoreBoard({players,state},current,entries) {
  const modal=$('#dayRanks');
  let refreshAt=0,last='',key='';
  const w=()=>scoreCopy[state.lang];
  function show() {
    const a=current(), s=w();
    if(a?.kind!=='run' && a?.kind!=='concert') return;
    const run=a.kind==='run';
    key=a.kind+a.start;last='';refreshAt=0;
    modal.innerHTML='<div class="day-head"><div><small>UTSC  /  LIVE</small><h2 id="rankingTitle">'+s[a.kind]+
      '</h2></div><button id="rankClose" aria-label="'+s.close+'">×</button></div><div class="rank-table">'+
      '<table><thead><tr>'+[s.place,s.name,run?s.distance:s.hits,run?s.time:s.best].map(h=>'<th scope="col">'+h+'</th>').join('')+
      '</tr></thead><tbody></tbody></table></div><p>'+(run?s.runFoot:s.concertFoot)+' '+s.private+'</p>';
    $('#rankClose').onclick=()=>modal.close();
    modal.showModal();
  }
  function refresh(t) {
    if(!modal.open) return;
    const a=current();
    if(!a || key!==a.kind+a.start) return clear();
    if(t<refreshAt) return;
    refreshAt=t+220;
    const lines=standings(a,entries(),t),s=w(),run=a.kind==='run';
    const stamp=lines.map(({entry,rank})=>entry.id+':'+rank).join(',');
    const body=modal.querySelector('tbody');
    if(last!==stamp) {
      last=stamp;
      body.replaceChildren();
      for(const {entry,rank} of lines) {
        const person=players.get(entry.id);
        const row=body.insertRow();
        if(entry.id===a.id) row.className='rank-self';
        row.insertCell().textContent=rank??s.late;
        const name=row.insertCell(),pic=document.createElement('img');
        pic.src=guideAsset(person?.avatar||'mei','webp');pic.alt='';
        pic.style.background=person?.color||'#baa';
        const label=document.createElement('span');label.textContent=person?.name||'…';
        name.append(pic,label);
        if(entry.id===a.id) {
          const you=document.createElement('em');you.textContent=s.you;name.append(you);
        }
        row.insertCell();row.insertCell();
      }
    }
    lines.forEach(({entry,stats},i)=>{
      const cells=body.rows[i].cells;
      cells[2].textContent=run?(stats.finish?'✓ '+Math.round(loop.length):Math.floor(stats.distance))+' m':String(entry.hits||0);
      cells[3].textContent=run?(stats.countdown?'−'+Math.ceil(stats.countdown):stats.seconds.toFixed(2))+' '+s.seconds:String(entry.best||0);
    });
  }
  function clear() {if(modal.open) modal.close();modal.replaceChildren();last=key='';}
  return {clear,show,refresh,get title(){return w().title;},get active(){return modal.open;}};
}
