const OUTSIDE_INDIA = 'Stride Wars only works in India for now.';
const MIN_ACCURACY = 35; // metres

function gpsError(e) {
  if (e.code === 1) return 'Location is blocked. Allow it for this site in your browser settings.';
  return 'No GPS signal yet. Step outside, away from tall buildings.';
}

function locate(quiet) {
  if (!navigator.geolocation) return toast('This browser cannot read your location.');
  const found = ({ coords }) => {
    here = [coords.longitude, coords.latitude];
    if (!Core.inIndia(here)) return toast(OUTSIDE_INDIA);
    showMe(here);
    map.easeTo({ center: here, zoom: Math.max(15.5, map.getZoom()) });
  };
  const failed = (e) => quiet || toast(gpsError(e));
  navigator.geolocation.getCurrentPosition(found, failed, { enableHighAccuracy: true, timeout: 15000 });
}

$('find').onclick = () => {
  follow = true;
  if (!run?.pts.length) return locate();
  const [lng, lat] = run.pts.at(-1);
  map.easeTo({ center: [lng, lat], zoom: 16 });
};

/* ---------- the run itself ---------- */

function begin(saved, fake) {
  run = {
    id: saved?.id || crypto.randomUUID(),
    pts: [], // [lng, lat, time]
    trail: new Core.Trail(),
    metres: 0,
    loopsSeen: 0,
    fake,
    targets: [],
  };
  saved?.pts.forEach(record);
  run.loopsSeen = run.trail.rings.length;
  follow = true;

  $('home').hidden = true;
  $('live').hidden = false;
  $('discard').textContent = fake ? 'Leave practice' : 'Discard';
  map.setPadding({ top: 60, bottom: $('live').offsetHeight, left: 0, right: 0 });
  if (!fake) startGps();
  showStats();
  drawTrail();
}

function startGps() {
  const failed = (e) => {
    if (e.code === 1 || !run?.pts.length) toast(gpsError(e));
  };
  watch = navigator.geolocation.watchPosition(onGps, failed, {
    enableHighAccuracy: true,
    maximumAge: 0,
    timeout: 30000,
  });
  keepAwake();
}

async function keepAwake() {
  try {
    lock = await navigator.wakeLock.request('screen');
  } catch {
    // Not every browser supports this.
  }
}
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && run && !run.fake) keepAwake();
});

function onGps({ coords, timestamp }) {
  if (!run) return;
  if (coords.accuracy > MIN_ACCURACY) {
    $('hint').textContent = `Waiting for a better GPS signal (now ±${Math.round(coords.accuracy)} m)`;
    return;
  }
  const point = [+coords.longitude.toFixed(7), +coords.latitude.toFixed(7), Math.round(timestamp)];
  if (!Core.inIndia(point)) {
    $('hint').textContent = OUTSIDE_INDIA;
    return;
  }
  showMe(point.slice(0, 2));
  add(point);
}

// Keeps a point unless the runner stood still or the GPS jumped.
function record(point) {
  const prev = run.pts.at(-1);
  if (prev) {
    const metres = Core.dist(prev, point);
    const seconds = (point[2] - prev[2]) / 1000;
    if (seconds <= 0 || metres < 4 || metres / seconds > Core.RULES.maxSpeed) return false;
    if (metres <= Core.RULES.maxGap) run.metres += metres;
  }
  run.pts.push(point);
  run.trail.push(point);
  return true;
}

function add(point) {
  if (!record(point)) return;
  if (!run.fake) store.set('active', { id: run.id, pts: run.pts });
  celebrateNewLoop();
  drawTrail();
  showStats();
  followRunner(point);
}

function celebrateNewLoop() {
  const { rings } = run.trail;
  if (rings.length === run.loopsSeen) return;
  run.loopsSeen = rings.length;
  navigator.vibrate?.([80, 60, 160]);
  toast(`Loop closed: ${fmtArea(Core.ringArea(rings.at(-1)))}`);
}

function followRunner([lng, lat]) {
  if (!follow) return;
  if (run.pts.length === 1) map.jumpTo({ center: [lng, lat], zoom: 16 });
  else if (!run.fake) map.easeTo({ center: [lng, lat], duration: 600 });
}

function secondsRun() {
  if (!run.pts.length) return 0;
  const end = run.fake ? run.pts.at(-1)[2] : Date.now();
  return (end - run.pts[0][2]) / 1000;
}

function hint() {
  if (!run.pts.length) return 'Finding you…';
  if (run.fake && run.pts.length === 1) return 'Tap streets on the map to run there. Make a loop.';

  const toStart = run.trail.toStart();
  if (run.metres > 120 && toStart <= Core.RULES.closeWithin) {
    return 'You are back at the start. Finish to claim this loop.';
  }
  const loops = run.trail.rings.length;
  const closed = loops ? `${plural(loops, 'loop')} closed. ` : '';
  if (toStart === Infinity || run.metres <= 60) return closed + 'Run a loop back to where you started.';
  return closed + `Start is ${Math.round(toStart)} m away. Reach it or cross your trail.`;
}

function showStats() {
  if (!run) return;
  const km = run.metres / 1000;
  $('km').textContent = km.toFixed(2);
  $('time').textContent = fmtTime(secondsRun());
  $('pace').textContent = km > 0.08 ? fmtTime(secondsRun() / km) : '–';
  $('hint').textContent = hint();
}
setInterval(showStats, 1000);

function stop() {
  if (watch != null) navigator.geolocation.clearWatch(watch);
  lock?.release();
  watch = lock = run = null;
  store.set('active', null);
  $('live').hidden = true;
  $('home').hidden = false;
  map.setPadding({ top: 0, bottom: 0, left: 0, right: 0 });
  drawTrail();
}

/* ---------- buttons ---------- */

function ask(title, text, yes, onYes) {
  $('askT').textContent = title;
  $('askP').textContent = text;
  $('askY').textContent = yes;
  $('askY').onclick = () => {
    $('dAsk').close();
    onYes();
  };
  $('dAsk').showModal();
}

$('start').onclick = () => {
  if (!me) return openJoin(() => $('start').click());
  if (!navigator.geolocation) return toast('This browser cannot read your location.');
  begin();
  toast('Keep this screen on while you run. GPS stops if the phone locks.', 7000);
};

$('discard').onclick = () => {
  if (run.fake) return leavePractice();
  ask('Discard this run?', 'You will not get any land from it.', 'Discard run', stop);
};

$('finish').onclick = () => {
  if (run.fake) return finishPractice();
  if (Core.loops(run.pts).length) return saveRun();
  const tip = 'Get back within 50 m of your start, or cross your own trail, to win land.';
  ask('No loop closed yet', tip, 'Finish anyway', saveRun);
};

function saveRun() {
  const { id, pts: points } = run;
  stop();
  if (points.length < 4) return toast('That run was too short to save.');
  store.set('queue', [...store.get('queue', []), { id, points }]);
  upload(true);
}
