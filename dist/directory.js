import { STR, fmt } from './i18n.js?v=0410d35c98';
import { address, byId, campusRooms, placeFor, venuePois, venues } from './venues.js?v=0410d35c98';

const categories = ['teach', 'library', 'student', 'health', 'res', 'sport', 'heritage', 'ops', 'partner'];
const fold = s => s.normalize('NFKD').toLowerCase().replace(/[\p{M}'’]/gu, '').trim();
const storageKey = 'utsc.saved.v1';

export function catalogue(data) {
  const places = new Map();
  for (const [info, b] of data.info.entries()) {
    if (!b.en || b.en === 'Shelter') continue;
    const cat = data.categories[b.cat];
    const indoor = campusRooms.filter(r=>r.code===b.code).map(r=>[r.en,r.zh,r.aliases].join(' '));
    const search = fold([b.code, b.en, b.zh, b.addr, cat.en, cat.zh, b.year, ...indoor, indoor.length?'室内 indoors':'', b.code==='AQ'?'tpasc 体育馆':''].join(' '));
    places.set(b.id, { id: b.id, kind: 'campus', info, category: b.cat, tag: cat, code: b.code, en: b.en, zh: b.zh, search });
  }
  function add(p, type, en, zh, tag) {
    const id = p.key || [type, p.x, p.y].join('~');
    const alias = {'Starbucks':'星巴克', 'Tim Hortons':'Tims', 'Subway':'赛百味', 'KFC Express':'肯德基'}[en];
    const venue = byId.get(p.room);
    const extra = venue ? [address(venue),venue.aliases,'室内 indoors',venue.code?'TPASC 体育馆':'广场 plaza'].join(' ') : '';
    const search = fold([en, zh, tag.en, tag.zh, p.n, alias, extra, STR.en.poi[type], STR.zh.poi[type]].join(' '));
    places.set(id, { id, kind: 'point', x: p.x, y: p.y, category: type, tag, en, zh, search, room:p.room, duplicate:p.duplicate });
  }
  for (const p of venuePois(data)) {
    const tag = { en: STR.en.poi[p.t], zh: STR.zh.poi[p.t] };
    const name = p.t === 'bus' ? '' : p.n;
    if (p.room) Object.assign(tag,{en:address(byId.get(p.room)),zh:address(byId.get(p.room))});
    add(p, p.t, name || tag.en, p.zh || name || tag.zh, tag);
  }
  for (const p of data.labels) {
    if (p.t === 'road' || !p.en) continue;
    const tag = { en: STR.en.areaTypes[p.t], zh: STR.zh.areaTypes[p.t] };
    add(p, p.t, p.en, p.zh || p.en, tag);
  }
  return places;
}

export function createDirectory({ data, state, places, duration, choose, enter, esc, message, expand }) {
  const $ = s => document.querySelector(s);
  const input = $('#search'), list = $('#dirList');
  let tab = 'buildings', nearest = false;
  let saved = new Set();
  try { saved = new Set(JSON.parse(localStorage.getItem(storageKey) || '[]')); } catch { /* session only */ }
  function toggle(id) {
    if (saved.has(id)) saved.delete(id); else saved.add(id);
    try { localStorage.setItem(storageKey, JSON.stringify([...saved])); }
    catch { message(STR[state.lang].sessionOnly); }
    render();
  }
  function render() {
    const lang = state.lang, s = STR[lang];
    const q = fold(input.value);
    const terms = q.split(/\s+/);
    const entries = [];
    const indoors = !q && tab==='indoors';
    if (indoors) for (const [rank,v] of venues.entries()) {
      const p=placeFor(v,places);
      entries.push({p,time:duration(p),rank,v});
    }
    for (const p of places.values()) {
      if (indoors || (p.duplicate && tab!=='saved')) continue;
      const building = p.kind === 'campus';
      if (tab === 'saved' && !saved.has(p.id)) continue;
      if (!q && tab !== 'saved' && building !== (tab === 'buildings')) continue;
      if (q && !terms.every(word => p.search.includes(word))) continue;
      const time = duration(p);
      const rank = q && (p.code?.toLowerCase() === q || (p.code==='AQ' && ['体育馆','tpasc','gym'].includes(q))) ? 0 :
        q && [p.en,p.zh].some(n => fold(n || '').startsWith(q)) ? 1 : 2;
      entries.push({ p, time, rank });
    }
    const group = !nearest && !q && tab === 'buildings';
    entries.sort((a, b) => {
      if (group) return categories.indexOf(a.p.category) - categories.indexOf(b.p.category)
        || (a.p.code || 'zz').localeCompare(b.p.code || 'zz') || a.p.en.localeCompare(b.p.en);
      return a.rank - b.rank || a.time - b.time || a.p.en.localeCompare(b.p.en);
    });
    let html = '', prev;
    for (const {p,time,v} of entries) {
      if (v) {
        const section = !v.code ? s.plaza : v.code==='AQ' ? s.panAm : s.campusRooms;
        if (section!==prev) {
          html += `<li class="dir-group"><h2>${esc(section)}</h2></li>`;
          prev=section;
        }
        html += `<li><button type="button" class="dir-item indoor-item" data-visit="${v.id}" data-id="${p.id}">
          <span class="code" style="--c:${v.tint || '#19737e'}">${v.code || (v.unit ? '#'+v.unit : '3D')}</span>
          <span class="nm">${esc(v[lang])}</span><span class="enter-mark">${s.enter} ↗</span></button></li>`;
        continue;
      }
      const b = p.kind === 'campus' ? data.info[p.info] : null;
      const cat = p.tag[lang];
      if (group && p.category !== prev) {
        html += `<li class="dir-group"><h2><i style="background:${p.tag.color}"></i>${esc(cat)}</h2></li>`;
        prev = p.category;
      }
      const mins = !Number.isFinite(time) ? '—' : time < 40 ? '&lt;1' : Math.max(1, Math.round(time / 60));
      const title = p[lang] || p.en;
      const badge = b ? `<span class="code" style="--c:${p.tag.color}">${esc(p.code || '·')}</span>` : `<i class="pi pi-${p.category}" aria-hidden="true"></i>`;
      html += `<li><button type="button" class="dir-item${state.sel?.id === p.id ? ' active' : ''}" data-id="${esc(p.id)}" title="${esc(title)}">
        ${badge}<span class="nm">${esc(title)}${!group && cat !== title ? `<small>${esc(cat)}</small>` : ''}</span>
        ${saved.has(p.id) ? '<span class="saved-mark" aria-hidden="true">★</span>' : b?.isNew ? `<em class="new">${s.newBadge}</em>` : ''}
        <span class="yr">${mins} ${s.min}</span></button></li>`;
    }
    list.innerHTML = html || `<li class="empty">${esc(q ? fmt(s.noMatch, {q: input.value.trim()}) : s.noSaved)}</li>`;
    $('#dirCount').textContent = String(entries.length);
    $('#dirTitle').textContent = q ? s.results : s[tab];
    $('#nearBtn').hidden = tab !== 'buildings' || !!q;
    $('#nearBtn').setAttribute('aria-pressed', String(nearest));
    document.querySelectorAll('[data-scope]').forEach(el => el.setAttribute('aria-pressed', String(el.dataset.scope === tab)));
  }
  list.addEventListener('click', e => {
    const item = e.target.closest('[data-id]');
    if (!item) return;
    const pick = state.walk.pick;
    choose(places.get(item.dataset.id));
    if (item.dataset.visit && !pick) enter(item.dataset.visit);
  });
  function refresh() { render(); list.scrollTop = 0; }
  document.querySelectorAll('[data-scope]').forEach(el => el.addEventListener('click', () => {
    tab = el.dataset.scope;
    input.value = '';
    refresh();
  }));
  $('#nearBtn').onclick = () => { nearest = !nearest; refresh(); };
  input.oninput = refresh;
  input.onfocus = () => expand(true);
  input.onkeydown = e => {
    if (e.isComposing) return;
    const first = list.querySelector('button');
    if (e.key === 'Enter') first?.click();
    if (e.key === 'ArrowDown') { e.preventDefault(); first?.focus(); }
    if (e.key === 'Escape') { e.preventDefault(); input.value = ''; refresh(); input.blur(); expand(false); }
  };
  list.onkeydown = e => {
    if (!['ArrowDown', 'ArrowUp'].includes(e.key)) return;
    e.preventDefault();
    e.stopPropagation();
    const items = [...list.querySelectorAll('button')];
    (items[items.indexOf(e.target) + (e.key === 'ArrowDown' ? 1 : -1)] || input).focus();
  };
  return { render, toggle, saved };
}
