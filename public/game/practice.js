// A pretend runner you steer by tapping the map. Nothing here reaches the server.
const BENGALURU = [77.5946, 12.9763];
const STEP = 12; // metres per frame
const PACE = 3; // metres per second on the clock

$('bPractice').onclick = () => {
  const start = practiceStart();
  practice = [
    rival('A', start, 230, 120, 150),
    rival('B', start, -240, 170, 130),
    rival('C', start, -60, -290, 140),
  ];
  showPractice(true);
  drawLand();
  startFake(start);
};

function practiceStart() {
  if (here) return here;
  const center = map.getCenter().toArray();
  return map.getZoom() > 12 && Core.inIndia(center) ? center : BENGALURU;
}

// A lumpy circle, x metres east and y metres north of the start.
function rival(letter, [lng, lat], x, y, radius) {
  const metresPerLat = 111195;
  const metresPerLng = metresPerLat * Math.cos((lat * Math.PI) / 180);
  const ring = [];
  for (let i = 0; i < 9; i++) {
    const angle = (i / 9) * 2 * Math.PI;
    const r = radius * (1 + 0.22 * Math.sin(i * 2.4 + radius));
    ring.push([
      lng + (x + r * Math.cos(angle)) / metresPerLng,
      lat + (y + r * Math.sin(angle)) / metresPerLat,
    ]);
  }
  ring.push(ring[0]);

  const others = COLORS.filter((c) => c !== color());
  return {
    id: letter,
    owner: letter,
    name: `Practice rival ${letter}`,
    color: others['ABC'.indexOf(letter)],
    poly: [ring],
    area: Core.polyArea([ring]),
  };
}

function showPractice(on) {
  $('mark').textContent = on ? 'Practice' : 'Stride Wars';
  $('mine').hidden = on;
  $('find').hidden = on;
}

function startFake(start) {
  begin(null, true);
  showMe(start);
  map.jumpTo({ center: start, zoom: 15.3 });
  add([...start, Date.now()]);
}

function steer(point) {
  if (Core.inIndia(point)) run.targets.push(point);
}

setInterval(() => {
  if (!run?.fake || !run.targets.length) return;
  const [lng, lat, time] = run.pts.at(-1);
  const target = run.targets[0];
  const left = Core.dist([lng, lat], target);
  if (left < 4.5) return run.targets.shift();

  const part = Math.min(1, STEP / left);
  const next = [lng + (target[0] - lng) * part, lat + (target[1] - lat) * part];
  showMe(next);
  add([...next, time + ((left * part) / PACE) * 1000]);
}, 60);

function finishPractice() {
  const rings = run.trail.finish();
  const { gain, stolen, remove, add: won } = Core.capture(practice, 'me', rings);
  const players = { me: { name: 'You', color: color() } };
  for (const t of practice) players[t.owner] = { name: t.name, color: t.color };

  const kept = practice.filter((t) => !remove.includes(t.id));
  const changed = won.map(({ owner, poly }) => ({
    id: crypto.randomUUID(),
    owner,
    poly,
    area: Core.polyArea(poly),
    ...players[owner],
  }));
  practice = [...kept, ...changed];

  const result = {
    gain,
    stolen: Object.entries(stolen).map(([owner, area]) => ({ name: players[owner].name, area })),
    loops: rings.length,
    metres: run.metres,
    secs: secondsRun(),
  };
  const [lng, lat] = run.pts.at(-1);
  drawLand();
  startFake([lng, lat]);
  showDone(result, true);
}

function leavePractice() {
  stop();
  practice = null;
  showPractice(false);
  drawLand();
  loadLand();
  if (here) showMe(here);
  else marker.remove();
}
