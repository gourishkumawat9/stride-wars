// Finished runs wait in a queue on the phone until the server has them.
let sending = false;

async function upload(showResult) {
  if (sending || !me) return;
  sending = true;
  for (const run of store.get('queue', [])) {
    if (!(await send(run, showResult))) break;
  }
  sending = false;
  refreshMe();
  loadLand();
}
addEventListener('online', () => upload());

// Returns false when it is worth trying again later.
async function send({ id, points }, showResult) {
  try {
    const result = await api('POST', 'run', { id, points });
    unqueue(id);
    store.set('runs', [{ at: points[0][2], ...result }, ...store.get('runs', [])].slice(0, 200));
    if (showResult) showDone(result);
    else toast(`Saved run uploaded: ${fmtArea(result.gain)} won`);
    return true;
  } catch (e) {
    if (e.status === 400) {
      unqueue(id);
      toast(e.message, 8000);
      return true;
    }
    toast(e.status === 401 ? e.message : 'No connection. Your run is saved and will upload later.', 7000);
    return false;
  }
}

function unqueue(id) {
  const left = store.get('queue', []).filter((run) => run.id !== id);
  store.set('queue', left);
}

function showDone({ gain, stolen, loops, metres, secs }, isPractice) {
  const km = metres / 1000;
  const loopText = loops ? `, ${plural(loops, 'loop')}.` : '. Close a loop to win land.';
  const practiceText = isPractice ? ' This was practice, so nothing was added to the real map.' : '';

  $('doneT').textContent = gain ? 'New ground won' : 'Run saved, no new ground';
  $('doneP').textContent = `${km.toFixed(2)} km in ${fmtTime(secs)}${loopText}${practiceText}`;
  $('took').replaceChildren(...stolen.map((s) => row(`Taken from ${s.name}`, fmtArea(s.area))));
  $('share').hidden = isPractice || !gain;
  $('share').onclick = () =>
    share(`I just won ${fmtArea(gain)} on Stride Wars with a ${km.toFixed(1)} km run.`);
  $('dDone').showModal();
  countUp(gain);
}

async function share(text) {
  try {
    if (navigator.share) return await navigator.share({ text, url: location.origin });
    await navigator.clipboard.writeText(`${text} ${location.origin}`);
    toast('Copied');
  } catch {
    // The person closed the share sheet.
  }
}

function countUp(total) {
  const start = performance.now();
  const still = matchMedia('(prefers-reduced-motion:reduce)').matches;
  function frame(now) {
    const progress = still ? 1 : Math.min(1, Math.max(0, (now - start) / 1100));
    $('won').textContent = total ? fmtArea(total * (1 - (1 - progress) ** 4)) : '';
    if (total && progress < 1) requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
