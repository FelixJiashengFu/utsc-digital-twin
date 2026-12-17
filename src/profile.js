// Arc length is measured in the same local horizontal metres as WalkNet.
// Elevations come from the actual routed vertices, including bridge decks.
export function elevationProfile(pts) {
  const samples = [];
  let length = 0, low = Infinity, high = -Infinity;
  for (const point of pts) {
    const prev = samples.at(-1)?.point;
    if (prev) length += Math.hypot(point[0] - prev[0], point[1] - prev[1]);
    samples.push({ point, length });
    low = Math.min(low, point[2]);
    high = Math.max(high, point[2]);
  }
  if (length < 1) return null;
  const y = (z) => 38 - 32 * (z - low) / Math.max(2, high - low);
  const line = samples.map(s => `${(s.length / length * 300).toFixed(2)},${y(s.point[2]).toFixed(2)}`).join(' ');
  const at = (fraction) => {
    const d = Math.min(1, Math.max(0, fraction)) * length;
    const i = samples.findIndex(s => s.length >= d);
    const a = samples[Math.max(0, i-1)], b = samples[i];
    const t = (d - a.length) / (b.length - a.length || 1);
    return { distance: d, point: a.point.map((v, k) => v + t * (b.point[k] - v)) };
  };
  return { low, high, line, at };
}

export function bindProfile(root, pts, title, onHover) {
  const chart = elevationProfile(pts);
  if (!chart) { root.hidden = true; return; }
  const range = `${chart.low.toFixed(1)} – ${chart.high.toFixed(1)} m`;
  root.innerHTML = `
    <div><span></span><output>${range}</output></div>
    <svg viewBox="0 0 300 44" preserveAspectRatio="none" aria-hidden="true">
      <path d="M0 44 L${chart.line} L300 44 Z" fill="#69cfff29"/>
      <polyline points="${chart.line}" stroke="#7bd6ff" stroke-width="2" fill="none"/>
    </svg><i hidden></i>
    <input type="range" min="0" max="1000" step="1" value="0">`;
  root.querySelector('span').textContent = title;
  const cursor = root.querySelector('i'), output = root.querySelector('output'), input = root.querySelector('input');
  input.setAttribute('aria-label', title);
  function show(f) {
    const { point, distance } = chart.at(f);
    cursor.hidden = false;
    cursor.style.left = `${f * 100}%`;
    output.textContent = `${Math.round(distance)} m · ${point[2].toFixed(1)} m`;
    input.setAttribute('aria-valuetext', output.textContent);
    onHover(point);
  }
  function hide() {
    cursor.hidden = true;
    output.textContent = range;
    onHover(null);
  }
  input.oninput = input.onfocus = () => show(+input.value / 1000);
  input.onpointermove = (e) => {
    if (e.pointerType === 'mouse' && !e.buttons) show(Math.min(1, Math.max(0, e.offsetX / input.clientWidth)));
  };
  input.onpointerleave = input.onblur = hide;
}
