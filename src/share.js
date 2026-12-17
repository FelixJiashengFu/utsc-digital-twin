// Fragment-only links: no location, route or view is sent to the host.
// Named places are stable within the source snapshot. Legacy #IC links still work.
export function readLink(hash, places, bounds, buildings) {
  const raw = hash.slice(1);
  if (!raw.includes('=')) {
    let code;
    try { code = decodeURIComponent(raw).toUpperCase(); } catch { return {}; }
    return { dest: code && [...places.values()].find(p => p.code === code) };
  }
  const p = new URLSearchParams(raw);
  const [x0,y0,x1,y1] = bounds;
  const inside = (x,y) => x >= x0 && x <= x1 && y >= y0 && y <= y1;
  const decode = key => {
    const id = p.get(key);
    if (!id) return;
    if (places.has(id)) return places.get(id);
    if (/^b\d+$/.test(id)) {
      const rec = buildings.recs[Number(id.slice(1))];
      if (rec && !rec.skip) return { kind: 'ctx', rec };
    }
    const xy = id.split(',').map(Number);
    if (xy.length === 2 && inside(...xy)) return { kind:'point', x:xy[0], y:xy[1] };
  };
  const out = { fit:p.get('fit') === '1', dest:decode('to'), start:decode('from'), iso:p.get('iso') === '1', avoid:p.get('avoid') === '1',
    zh:p.get('lang') === 'zh', mode:p.get('mode'), pace:Number(p.get('pace')), year:Number(p.get('year')) };
  const view = (p.get('view') || '').split(',').map(Number);
  const [x,y,z,d,a,r] = view;
  if (view.length === 6 && view.every(Number.isFinite) && inside(x,-z) && Math.abs(y) <= 500 &&
      d >= 22 && d <= 5600 && Math.abs(a) <= Math.PI + .001 && r >= .09 && r <= 1.554) out.view = view;
  const date = p.get('date');
  if (/^\d{4}-\d\d-\d\d$/.test(date) && Number.isFinite(Date.parse(date)) &&
      new Date(date).toISOString().startsWith(date) && /^\d{1,4}$/.test(p.get('time')) && +p.get('time') < 1440) {
    out.date = date;
    out.minutes = +p.get('time');
  }
  if (/^[01]{5}$/.test(p.get('layers'))) out.layers = p.get('layers');
  return out;
}

function placeKey(sel) {
  return sel.id || (sel.kind === 'ctx' ? 'b' + sel.rec.bi : [sel.x, sel.y].map(v => v.toFixed(1)).join(','));
}

export function shareLink(state, controls, date) {
  const {walk, sel, layers, year, mode, lang} = state;
  const p = new URLSearchParams({ lang, mode, year:Math.round(year) });
  if (sel) p.set('to', placeKey(sel));
  if (walk.start.name.key !== 'walkMyLoc') {
    if (walk.start.sel) p.set('from', placeKey(walk.start.sel));
    else if (walk.start.name.key === 'walkPinned') p.set('from', placeKey(walk.start));
    // Preserve the intent of Show route across different screen sizes.
    if (walk.route && controls.viewName === 'route') p.set('fit','1');
    else {
      const {target,dist,yaw,pitch} = controls.anim?.to || controls;
      p.set('view', [...target.toArray(), dist, yaw, pitch].map((v,i) => +v.toFixed(i<4 ? 2 : 4)).join(','));
    }
  }
  if (walk.iso) p.set('iso','1');
  if (walk.avoid) p.set('avoid','1');
  if (walk.pace !== 5) p.set('pace',walk.pace);
  if (!state.live) { p.set('date',date); p.set('time',state.minutes); }
  p.set('layers',Object.values(layers).map(Number).join(''));
  return location.origin + location.pathname + '#' + p;
}
