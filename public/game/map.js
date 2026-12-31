const STREETS = 'https://tiles.openfreemap.org/styles/liberty';
const EMPTY_STYLE = {
  version: 8,
  sources: {},
  layers: [{ id: 'bg', type: 'background', paint: { 'background-color': '#dfe0dc' } }],
};

function hasWebGL() {
  const canvas = document.createElement('canvas');
  return Boolean(canvas.getContext('webgl2') || canvas.getContext('webgl'));
}

if (!hasWebGL()) {
  const help =
    'This browser has graphics (WebGL) turned off. Open Stride Wars in an up-to-date Chrome or Safari on your phone.';
  $('home').replaceChildren(el('h2', '', 'The map cannot open here'), el('p', '', help));
  $('find').hidden = true;
  $('mine').hidden = true;
  throw new Error('WebGL is not available');
}

const lastView = store.get('view');
const map = new maplibregl.Map({
  container: 'map',
  style: EMPTY_STYLE,
  center: lastView?.c || [79.5, 22.8],
  zoom: lastView?.z || 3.9,
  maxBounds: [60, 2, 105, 40],
  attributionControl: { compact: true },
  dragRotate: false,
  pitchWithRotate: false,
});
map.touchZoomRotate.disableRotation();

async function loadStreets() {
  try {
    const res = await fetch(STREETS);
    if (!res.ok) throw new Error(res.status);
    map.setStyle(await res.json(), { diff: false });
  } catch {
    toast('Map streets could not load. Check your connection.');
  }
}
loadStreets();

/* ---------- drawing ---------- */

const color = () => me?.color || COLORS[0];
const collection = (features) => ({ type: 'FeatureCollection', features });
const shape = (type, coordinates, properties) => ({
  type: 'Feature',
  geometry: { type, coordinates },
  properties,
});

function addFill(source, opacity) {
  map.addLayer({
    id: source,
    type: 'fill',
    source,
    paint: { 'fill-color': ['get', 'color'], 'fill-opacity': opacity },
  });
}

function addLine(id, source, color, width) {
  map.addLayer({
    id,
    type: 'line',
    source,
    layout: { 'line-cap': 'round', 'line-join': 'round' },
    paint: { 'line-color': color, 'line-width': width },
  });
}

map.on('style.load', () => {
  ready = true;
  for (const id of ['land', 'loops', 'trail']) {
    map.addSource(id, { type: 'geojson', data: collection([]) });
  }
  addFill('land', 0.32);
  addLine('land-edge', 'land', ['get', 'color'], 2.5);
  addFill('loops', 0.5);
  addLine('trail-edge', 'trail', '#fff', 9);
  addLine('trail', 'trail', ['get', 'color'], 5);

  // The empty style has no fonts, so it cannot show names.
  if (map.getStyle().glyphs) {
    map.addLayer({
      id: 'names',
      type: 'symbol',
      source: 'land',
      minzoom: 13,
      layout: { 'text-field': ['get', 'name'], 'text-font': ['Noto Sans Bold'], 'text-size': 14 },
      paint: { 'text-color': '#031614', 'text-halo-color': '#fff', 'text-halo-width': 2 },
    });
  }
  drawLand();
  drawTrail();
});

function drawLand() {
  if (!ready) return;
  const lands = practice || terrs;
  const shapes = lands.map((t) => shape('Polygon', t.poly, { name: t.name, color: t.color, area: t.area }));
  map.getSource('land').setData(collection(shapes));
}

function drawTrail() {
  if (!ready) return;
  const points = run ? run.pts.map(([lng, lat]) => [lng, lat]) : [];
  const line = points.length > 1 ? [shape('LineString', points, { color: color() })] : [];
  const loops = run ? run.trail.rings.map((ring) => shape('Polygon', [ring], { color: color() })) : [];
  map.getSource('trail').setData(collection(line));
  map.getSource('loops').setData(collection(loops));
}

const dot = el('div', 'dot');
const marker = new maplibregl.Marker({ element: dot });

function showMe(point) {
  dot.style.background = color();
  marker.setLngLat(point).addTo(map);
}

/* ---------- everyone's land ---------- */

const boxOf = () => map.getBounds().toArray().flat().join();

let lastLoad = 0;
async function loadLand() {
  if (practice) return;
  const thisLoad = ++lastLoad;
  try {
    const { territories } = await api('GET', 'map', null, { bbox: boxOf() });
    if (thisLoad !== lastLoad) return; // the map has moved on since
    terrs = territories;
    drawLand();
  } catch {
    if (!run) toast('Could not load territories. You can still run; it will upload later.');
  }
}
setInterval(() => document.hidden || loadLand(), 30000);

let moveTimer;
map.on('moveend', () => {
  if (!practice) store.set('view', { c: map.getCenter().toArray(), z: map.getZoom() });
  clearTimeout(moveTimer);
  moveTimer = setTimeout(loadLand, 350);
});

map.on('dragstart', () => {
  follow = false;
});

map.on('click', (e) => {
  if (run?.fake) return steer(e.lngLat.toArray());
  if (!ready) return;
  const [land] = map.queryRenderedFeatures(e.point, { layers: ['land'] });
  if (!land) return;
  const { name, area } = land.properties;
  new maplibregl.Popup()
    .setLngLat(e.lngLat)
    .setText(`${name}: ${fmtArea(area)}`)
    .addTo(map);
});
