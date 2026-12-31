const $ = id => document.getElementById(id), COLORS = ['#fb343d', '#0a6cff', '#e25500', '#00875f', '#7a2bf0', '#b8860b', '#d6006c', '#007c9e'];
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('sw:' + k)) ?? d; } catch { return d; } }, set(k, v) { try { v == null ? localStorage.removeItem('sw:' + k) : localStorage.setItem('sw:' + k, JSON.stringify(v)); } catch { } } };
let me = store.get('me'), run = null, terrs = [], practice = null, here = null, follow = true, watch = null, lock = null, ready = false;

const fmtArea = a => a >= 1e5 ? (a / 1e6).toFixed(2) + ' km²' : Math.round(a).toLocaleString('en-IN') + ' m²';
const fmtTime = s => { s = Math.max(0, Math.floor(s)); const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, z = String(s % 60).padStart(2, '0'); return h ? `${h}:${String(m).padStart(2, '0')}:${z}` : `${m}:${z}`; };
function el(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
let toastT; function toast(t, ms = 4500) { $('toast').textContent = t; $('toast').hidden = false; clearTimeout(toastT); toastT = setTimeout(() => $('toast').hidden = true, ms); }
async function api(method, what, body, query = {}) {
  const r = await fetch('/api/game?' + new URLSearchParams({ do: what, ...query }), { method, headers: { 'Content-Type': 'application/json', ...(me ? { Authorization: 'Bearer ' + me.token } : {}) }, body: body && JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(j.error || 'The server had a problem. Try again.'), { status: r.status });
  return j;
}

/* ---------- map ---------- */
const last = store.get('view'), blank = { version: 8, sources: {}, layers: [{ id: 'bg', type: 'background', paint: { 'background-color': '#dfe0dc' } }] };
function noMap() {
  $('home').replaceChildren(el('h2', '', 'The map cannot open here'), el('p', '', 'This browser has graphics (WebGL) turned off. Open Stride Wars in an up-to-date Chrome or Safari on your phone.')); $('find').hidden = $('mine').hidden = true;
}
if (!document.createElement('canvas').getContext('webgl2') && !document.createElement('canvas').getContext('webgl')) { noMap(); throw new Error('WebGL is not available'); }
const map = new maplibregl.Map({ container: 'map', style: blank, center: last?.c || [79.5, 22.8], zoom: last?.z || 3.9, maxBounds: [[60, 2], [105, 40]], attributionControl: { compact: true }, dragRotate: false, pitchWithRotate: false });
map.touchZoomRotate.disableRotation();
fetch('https://tiles.openfreemap.org/styles/liberty').then(r => { if (!r.ok) throw 0; return r.json(); }).then(s => map.setStyle(s, { diff: false })).catch(() => toast('Map streets could not load. Check your connection.'));
map.on('style.load', () => {
  ready = true;
  const names = !!map.getStyle().glyphs, src = { type: 'geojson', data: fc([]) };
  map.addSource('land', src); map.addSource('loops', src); map.addSource('trail', src);
  map.addLayer({ id: 'land', type: 'fill', source: 'land', paint: { 'fill-color': ['get', 'color'], 'fill-opacity': .32 } });
  map.addLayer({ id: 'landline', type: 'line', source: 'land', paint: { 'line-color': ['get', 'color'], 'line-width': 2.5 } });
  map.addLayer({ id: 'loops', type: 'fill', source: 'loops', paint: { 'fill-color': ['get', 'color'], 'fill-opacity': .5 } });
  map.addLayer({ id: 'trailb', type: 'line', source: 'trail', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#fff', 'line-width': 9 } });
  map.addLayer({ id: 'trail', type: 'line', source: 'trail', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': ['get', 'color'], 'line-width': 5 } });
  if (names) map.addLayer({ id: 'names', type: 'symbol', source: 'land', minzoom: 13, layout: { 'text-field': ['get', 'name'], 'text-font': ['Noto Sans Bold'], 'text-size': 14 }, paint: { 'text-color': '#031614', 'text-halo-color': '#fff', 'text-halo-width': 2 } });
  drawLand(); drawTrail();
});
const fc = features => ({ type: 'FeatureCollection', features }), feat = (type, coordinates, properties) => ({ type: 'Feature', geometry: { type, coordinates }, properties });
const color = () => me?.color || COLORS[0];
function drawLand() { if (ready) map.getSource('land').setData(fc((practice || terrs).map(t => feat('Polygon', t.poly, { name: t.name, color: t.color, area: t.area })))); }
function drawTrail() {
  if (!ready) return;
  map.getSource('trail').setData(fc(run && run.pts.length > 1 ? [feat('LineString', run.pts.map(p => [p[0], p[1]]), { color: color() })] : []));
  map.getSource('loops').setData(fc(run ? run.trail.rings.map(r => feat('Polygon', [r], { color: color() })) : []));
}
const boxOf = () => { const b = map.getBounds(); return [b.getWest(), b.getSouth(), b.getEast(), b.getNorth()].map(n => n.toFixed(5)).join(); };
let loadN = 0;
async function loadLand() { if (practice) return; const n = ++loadN; try { const r = await api('GET', 'map', null, { bbox: boxOf() }); if (n === loadN) { terrs = r.territories; drawLand(); } } catch { if (n === loadN && !run) toast('Could not load territories. You can still run; it will upload later.'); } }
let moveT; map.on('moveend', () => { if (!practice) store.set('view', { c: map.getCenter().toArray(), z: map.getZoom() }); clearTimeout(moveT); moveT = setTimeout(loadLand, 350); });
setInterval(() => { if (!document.hidden) loadLand(); }, 30000);
map.on('dragstart', () => follow = false);
const dot = el('div'); dot.style.cssText = 'width:22px;height:22px;border-radius:50%;border:4px solid #fff;box-shadow:0 1px 6px #03161488';
const marker = new maplibregl.Marker({ element: dot });
function showMe(p) { dot.style.background = color(); marker.setLngLat(p).addTo(map); }
map.on('click', e => {
  if (run?.fake) { const p = e.lngLat.toArray(); if (Core.inIndia(p)) run.targets.push(p); return; }
  const f = ready && map.queryRenderedFeatures(e.point, { layers: ['land'] })[0];
  if (f) new maplibregl.Popup({ closeButton: true }).setLngLat(e.lngLat).setText(`${f.properties.name}: ${fmtArea(f.properties.area)}`).addTo(map);
});

/* ---------- location ---------- */
const geoError = e => e.code === 1 ? 'Location is blocked. Allow it for this site in your browser settings.' : 'No GPS signal yet. Step outside, away from tall buildings.';
function locate(quiet) {
  if (!navigator.geolocation) return toast('This browser cannot read your location.');
  navigator.geolocation.getCurrentPosition(g => { here = [g.coords.longitude, g.coords.latitude]; if (!Core.inIndia(here)) return toast('Stride Wars only works in India for now.'); showMe(here); map.easeTo({ center: here, zoom: Math.max(15.5, map.getZoom()) }); }, e => quiet || toast(geoError(e)), { enableHighAccuracy: true, timeout: 15000 });
}
$('find').onclick = () => { follow = true; const p = run?.pts.at(-1); p ? map.easeTo({ center: [p[0], p[1]], zoom: 16 }) : locate(); };

/* ---------- running ---------- */
const newId = () => crypto.randomUUID ? crypto.randomUUID() : Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join('');
function begin(saved, fake) {
  run = { id: saved?.id || newId(), pts: [], trail: new Core.Trail(), m: 0, fake, targets: [], t0: Date.now(), won: 0 };
  saved?.pts.forEach(p => add(p, true));
  follow = true; $('home').hidden = true; $('live').hidden = false; $('discard').textContent = fake ? 'Leave practice' : 'Discard';
  map.setPadding({ top: 60, bottom: $('live').offsetHeight, left: 0, right: 0 });
  if (!fake) {
    watch = navigator.geolocation.watchPosition(onGps, e => { if (e.code === 1 || !run?.pts.length) toast(geoError(e)); }, { enableHighAccuracy: true, maximumAge: 0, timeout: 30000 });
    keepAwake();
  }
  tick(); drawTrail();
}
async function keepAwake() { try { lock = await navigator.wakeLock.request('screen'); } catch { } }
document.addEventListener('visibilitychange', () => { if (!document.hidden && run && !run.fake) keepAwake(); });
function onGps(g) {
  const c = g.coords;
  if (!run) return;
  if (c.accuracy > 35) { $('hint').textContent = `Waiting for a better GPS signal (now ±${Math.round(c.accuracy)} m)`; return; }
  const p = [+c.longitude.toFixed(7), +c.latitude.toFixed(7), Math.round(g.timestamp)];
  if (!Core.inIndia(p)) { $('hint').textContent = 'Stride Wars only works in India for now.'; return; }
  showMe([p[0], p[1]]); add(p);
}
function add(p, quiet) {
  const q = run.pts.at(-1);
  if (q) {
    const d = Core.dist(q, p), dt = (p[2] - q[2]) / 1000;
    if (dt <= 0 || d < 4 || d / dt > Core.RULES.maxSpeed) return; // standing still, or a GPS jump
    if (d <= Core.RULES.maxGap) run.m += d;
  }
  run.pts.push(p); run.trail.push(p);
  if (quiet) return;
  if (!run.fake) store.set('active', { id: run.id, pts: run.pts });
  if (run.trail.rings.length > run.won) { run.won = run.trail.rings.length; navigator.vibrate?.([80, 60, 160]); toast(`Loop closed: ${fmtArea(Core.ringArea(run.trail.rings.at(-1)))}`); }
  drawTrail(); tick();
  if (follow) run.pts.length === 1 ? map.jumpTo({ center: [p[0], p[1]], zoom: 16 }) : run.fake || map.easeTo({ center: [p[0], p[1]], duration: 600 });
}
function tick() {
  if (!run) return;
  const f = run.pts[0], l = run.pts.at(-1), s = f ? ((run.fake ? l[2] : Date.now()) - f[2]) / 1000 : 0;
  $('km').textContent = (run.m / 1000).toFixed(2); $('time').textContent = fmtTime(s); $('pace').textContent = run.m > 80 ? fmtTime(s / (run.m / 1000)) : '–';
  if (!f) { $('hint').textContent = 'Finding you…'; return; }
  const d = run.trail.toStart(), n = run.trail.rings.length;
  $('hint').textContent = run.fake && run.pts.length < 2 ? 'Tap streets on the map to run there. Make a loop.'
    : run.m > 120 && d <= Core.RULES.closeWithin ? 'You are back at the start. Finish to claim this loop.'
    : (n ? `${n} loop${n > 1 ? 's' : ''} closed. ` : '') + (d < Infinity && run.m > 60 ? `Start is ${Math.round(d)} m away. Reach it or cross your trail.` : 'Run a loop back to where you started.');
}
setInterval(tick, 1000);
function stop() { if (watch != null) navigator.geolocation.clearWatch(watch); watch = null; lock?.release?.().catch(() => { }); lock = null; run = null; store.set('active', null); $('live').hidden = true; $('home').hidden = false; map.setPadding({ top: 0, bottom: 0, left: 0, right: 0 }); drawTrail(); }
function ask(t, p, yes, fn) { $('askT').textContent = t; $('askP').textContent = p; $('askY').textContent = yes; $('askY').onclick = () => { $('dAsk').close(); fn(); }; $('dAsk').showModal(); }

$('start').onclick = () => { if (!me) return openJoin(() => $('start').click()); if (!navigator.geolocation) return toast('This browser cannot read your location.'); begin(); toast('Keep this screen on while you run. GPS stops if the phone locks.', 7000); };
$('discard').onclick = () => run.fake ? leavePractice() : ask('Discard this run?', 'You will not get any land from it.', 'Discard run', stop);
$('finish').onclick = () => {
  if (run.fake) return finishPractice();
  const done = () => { const r = { id: run.id, points: run.pts, owner: me.id }; if (r.points.length < 4) { stop(); return toast('That run was too short to save.'); } store.set('queue', [...store.get('queue', []), r]); stop(); upload(true); };
  const t = new Core.Trail(); run.pts.forEach(p => t.push(p));
  t.finish().length ? done() : ask('No loop closed yet', 'Get back within 50 m of your start, or cross your own trail, to win land.', 'Finish anyway', done);
};
let sending = false;
async function upload(show) {
  if (sending || !me) return; sending = true;
  try {
    for (const r of store.get('queue', [])) {
      const drop = () => store.set('queue', store.get('queue', []).filter(x => x.id !== r.id));
      try {
        const out = await api('POST', 'run', { id: r.id, points: r.points }); drop();
        store.set('runs', [{ at: r.points[0][2], ...out }, ...store.get('runs', [])].slice(0, 200));
        if (show) done(out); else toast(`Saved run uploaded: ${fmtArea(out.gain)} won`);
      } catch (e) { if (e.status === 400) { drop(); toast(e.message, 8000); } else { toast(e.status === 401 ? e.message : 'No connection. Your run is saved and will upload later.', 7000); break; } }
    }
  } finally { sending = false; }
  refreshMe(); loadLand();
}
addEventListener('online', () => upload());
function done(o, isPractice) {
  $('doneT').textContent = o.gain ? 'New ground won' : 'Run saved, no new ground'; countUp(o.gain);
  $('doneP').textContent = `${(o.metres / 1000).toFixed(2)} km in ${fmtTime(o.secs)}` + (o.loops ? `, ${o.loops} loop${o.loops > 1 ? 's' : ''}.` : '. Close a loop to win land.') + (isPractice ? ' This was practice, so nothing was added to the real map.' : '');
  $('took').replaceChildren(...o.stolen.map(s => { const li = el('li'); li.append(el('span', 'g', 'Taken from ' + s.name), el('b', '', fmtArea(s.area))); return li; }));
  $('share').hidden = !!isPractice || !o.gain;
  $('share').onclick = async () => { const text = `I just won ${fmtArea(o.gain)} on Stride Wars with a ${(o.metres / 1000).toFixed(1)} km run. Come and take it.`; try { if (navigator.share) await navigator.share({ text, url: location.origin }); else { await navigator.clipboard.writeText(text + ' ' + location.origin); toast('Copied'); } } catch { } };
  $('dDone').showModal();
}

function countUp(a) {
  const w = $('won'); if (!a) { w.textContent = ''; return; }
  if (matchMedia('(prefers-reduced-motion:reduce)').matches) { w.textContent = fmtArea(a); return; }
  const t0 = performance.now(), f = t => { const k = Math.min(1, Math.max(0, (t - t0) / 1100)); w.textContent = fmtArea(a * (1 - (1 - k) ** 4)); if (k < 1) requestAnimationFrame(f); }; requestAnimationFrame(f);
}

/* ---------- practice: a simulated runner, kept off the real map ---------- */
$('bPractice').onclick = () => {
  const c = here || (map.getZoom() > 12 && Core.inIndia(map.getCenter().toArray()) ? map.getCenter().toArray() : [77.5946, 12.9763]);
  const k = Math.cos(c[1] * Math.PI / 180) * 111195, blob = (x, y, r, i) => { const o = Array.from({ length: 9 }, (_, j) => { const a = j / 9 * 6.283, q = r * (1 + .22 * Math.sin(j * 2.4 + i)); return [c[0] + (x + q * Math.cos(a)) / k, c[1] + (y + q * Math.sin(a)) / 111195]; }); return [[...o, o[0]]]; };
  practice = [[230, 120, 150, 1], [-240, 170, 130, 4], [-60, -290, 140, 7]].map((b, i) => { const poly = blob(...b); return { id: i, owner: 'bot' + i, name: 'Practice rival ' + 'ABC'[i], color: COLORS[(COLORS.indexOf(color()) + 1 + i * 2) % 8], poly, area: Core.polyArea(poly) }; });
  map.jumpTo({ center: c, zoom: 15.3 }); drawLand(); $('mark').textContent = 'Practice'; $('mine').hidden = $('find').hidden = true; startFake(c);
};
function startFake(c) { begin(null, true); add([...c, Date.now()]); showMe(c); map.jumpTo({ center: c, zoom: 15.3 }); }
setInterval(() => {
  if (!run?.fake || !run.targets.length) return;
  const p = run.pts.at(-1), g = run.targets[0], d = Core.dist(p, g), k = Math.min(1, 12 / d);
  if (d < 4.5) return run.targets.shift();
  const n = [p[0] + (g[0] - p[0]) * k, p[1] + (g[1] - p[1]) * k]; showMe(n); add([...n, p[2] + d * k / 3 * 1000]);
}, 60);
function finishPractice() {
  const r = run, rings = r.trail.finish(), c = Core.capture(practice, 'me', rings), by = Object.fromEntries(practice.map(t => [t.owner, t])), last = r.pts.at(-1);
  practice = [...practice.filter(t => !c.remove.includes(t.id)), ...c.add.map(a => ({ ...a, id: newId(), name: by[a.owner]?.name || 'You', color: by[a.owner]?.color || color(), area: Core.polyArea(a.poly) }))];
  const o = { loops: rings.length, gain: c.gain, stolen: Object.entries(c.stolen).map(([k, area]) => ({ name: by[k].name, area })), metres: r.m, secs: (last[2] - r.pts[0][2]) / 1000 };
  drawLand(); startFake([last[0], last[1]]); done(o, true);
}
function leavePractice() { stop(); practice = null; $('mark').textContent = 'Stride Wars'; $('mine').hidden = $('find').hidden = false; drawLand(); loadLand(); if (here) showMe(here); else marker.remove(); }

/* ---------- sheets ---------- */
document.querySelectorAll('[data-close]').forEach(b => b.onclick = () => b.closest('dialog').close());
let afterJoin; function openJoin(fn) { afterJoin = fn; $('dJoin').showModal(); }
$('cols').append(...COLORS.map((c, i) => { const e = el('input'); e.type = 'radio'; e.name = 'color'; e.value = c; e.checked = !i; e.style.setProperty('--c', c); e.setAttribute('aria-label', ['Red', 'Blue', 'Orange', 'Green', 'Violet', 'Gold', 'Pink', 'Teal'][i]); return e; }));
$('fJoin').onsubmit = async e => { e.preventDefault(); const b = e.submitter; b && (b.disabled = true); try { me = await api('POST', 'join', { name: $('name').value, color: new FormData(e.target).get('color') }); store.set('me', me); $('dJoin').close(); refreshMe(); afterJoin?.(); } catch (x) { $('dJoin').close(); toast(x.status ? x.message : 'No connection. Try again.'); if (x.status) setTimeout(() => $('dJoin').showModal(), 1800); } finally { b && (b.disabled = false); } };
$('mine').onclick = () => me ? openBoard('near') : openJoin();
async function refreshMe() { if (!me) return; $('who').textContent = me.name; try { const m = await api('GET', 'me'); $('total').textContent = fmtArea(m.area); } catch (e) { if (e.status === 401) { me = null; store.set('me', null); $('total').textContent = 'Join'; $('who').textContent = 'to claim land'; } else $('total').textContent = '–'; } }
async function openBoard(scope) {
  document.querySelectorAll('[data-scope]').forEach(b => b.setAttribute('aria-pressed', b.dataset.scope === scope));
  if (!$('dBoard').open) $('dBoard').showModal();
  $('lead').replaceChildren(el('li', 'soft', 'Loading…'));
  try {
    const b = await api('GET', 'board', null, scope === 'near' ? { bbox: boxOf() } : {});
    $('lead').replaceChildren(...(b.players.length ? b.players.map((p, i) => { const li = el('li', p.id === me?.id ? 'you' : ''), c = el('i'); c.style.background = p.color; li.append(el('span', 'n', i + 1), c, el('span', 'g', p.name), el('b', '', fmtArea(p.area))); return li; }) : [el('li', 'soft', 'Nobody holds land here yet. The first loop takes it.')]));
    $('steals').replaceChildren(...(b.steals.length ? b.steals.map(s => { const li = el('li', s.victimId === me?.id ? 'you' : ''); li.append(el('span', 'g', `${s.thief} took land from ${s.victim}`), el('b', '', fmtArea(s.area))); return li; }) : [el('li', 'soft', 'No takeovers yet.')]));
  } catch { $('lead').replaceChildren(el('li', 'soft', 'Could not load the leaderboard. Check your connection.')); }
}
$('bBoard').onclick = () => openBoard('near'); document.querySelectorAll('[data-scope]').forEach(b => b.onclick = () => openBoard(b.dataset.scope));
$('bRuns').onclick = () => {
  const rs = store.get('runs', []), q = store.get('queue', []);
  $('runs').replaceChildren(...q.map(() => el('li', '', 'One run waiting to upload')), ...(rs.length || q.length ? rs.map(r => { const li = el('li'); li.append(el('span', 'g', `${new Date(r.at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}, ${(r.metres / 1000).toFixed(2)} km in ${fmtTime(r.secs)}`), el('b', '', fmtArea(r.gain))); return li; }) : [el('li', 'soft', 'No runs yet.')]));
  $('dRuns').showModal();
};

/* ---------- start up ---------- */
const CITIES = { here: 1, delhi: [77.2295, 28.6129], mumbai: [72.8235, 18.9432], bengaluru: [77.5946, 12.9763], hyderabad: [78.4738, 17.4239], chennai: [80.2824, 13.0499], kolkata: [88.3426, 22.5553], pune: [73.8416, 18.5196], jaipur: [75.8069, 26.9124], ahmedabad: [72.5797, 23.0300] };
const cityHash = Object.hasOwn(CITIES, location.hash.slice(1)) && location.hash.slice(1); if (cityHash) history.replaceState(null, '', location.pathname);
refreshMe(); upload(); loadLand();
const active = store.get('active');
if (active?.pts?.length && me && Date.now() - active.pts.at(-1)[2] < 6 * 3600e3) { begin(active); toast('Picked up your run where it left off.'); }
else if (cityHash) { if (cityHash === 'here') locate(); else map.jumpTo({ center: CITIES[cityHash], zoom: 12.5 }); }
else navigator.permissions?.query({ name: 'geolocation' }).then(p => p.state === 'granted' && locate(true)).catch(() => { });
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('/sw.js');
