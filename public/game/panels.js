for (const button of document.querySelectorAll('[data-close]')) {
  button.onclick = () => button.closest('dialog').close();
}

/* ---------- join ---------- */

let afterJoin;
function openJoin(next) {
  afterJoin = next;
  $('dJoin').showModal();
}

COLORS.forEach((value, i) => {
  const input = el('input', '');
  Object.assign(input, { type: 'radio', name: 'color', value, checked: i === 0, ariaLabel: COLOR_NAMES[i] });
  input.style.setProperty('--c', value);
  $('cols').append(input);
});

$('fJoin').onsubmit = async (e) => {
  e.preventDefault();
  e.submitter.disabled = true;
  $('joinError').textContent = '';
  try {
    me = await api('POST', 'join', Object.fromEntries(new FormData(e.target)));
    store.set('me', me);
    $('dJoin').close();
    refreshMe();
    afterJoin?.();
  } catch (error) {
    $('joinError').textContent = error.status ? error.message : 'No connection. Try again.';
  }
  e.submitter.disabled = false;
};

async function refreshMe() {
  if (!me) return;
  $('who').textContent = me.name;
  try {
    const { area } = await api('GET', 'me');
    $('total').textContent = fmtArea(area);
  } catch (e) {
    $('total').textContent = '–';
    if (e.status === 401) signOut();
  }
}

function signOut() {
  me = null;
  store.set('me', null);
  $('total').textContent = 'Join';
  $('who').textContent = 'to claim land';
}

$('mine').onclick = () => (me ? openBoard('near') : openJoin());

/* ---------- leaderboard ---------- */

function fill(list, rows, emptyText) {
  $(list).replaceChildren(...(rows.length ? rows : [el('li', 'soft', emptyText)]));
}

function playerRow(player, i) {
  const li = row(player.name, fmtArea(player.area), player.id === me?.id);
  const swatch = el('i', '');
  swatch.style.background = player.color;
  li.prepend(el('span', 'n', i + 1), swatch);
  return li;
}

function stealRow({ thief, victim, victimId, area }) {
  return row(`${thief} took land from ${victim}`, fmtArea(area), victimId === me?.id);
}

const scopes = document.querySelectorAll('[data-scope]');

async function openBoard(scope) {
  for (const tab of scopes) tab.ariaPressed = tab.dataset.scope === scope;
  if (!$('dBoard').open) $('dBoard').showModal();
  fill('lead', [], 'Loading…');
  try {
    const query = scope === 'near' ? { bbox: boxOf() } : {};
    const { players, steals } = await api('GET', 'board', null, query);
    fill('lead', players.map(playerRow), 'Nobody holds land here yet. The first loop takes it.');
    fill('steals', steals.map(stealRow), 'No takeovers yet.');
  } catch {
    fill('lead', [], 'Could not load the leaderboard. Check your connection.');
  }
}

$('bBoard').onclick = () => openBoard('near');
for (const tab of scopes) tab.onclick = () => openBoard(tab.dataset.scope);

/* ---------- my runs ---------- */

function runRow({ at, metres, secs, gain }) {
  const day = new Date(at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
  return row(`${day}, ${(metres / 1000).toFixed(2)} km in ${fmtTime(secs)}`, fmtArea(gain));
}

$('bRuns').onclick = () => {
  const waiting = store.get('queue', []).map(() => el('li', '', 'One run waiting to upload'));
  const saved = store.get('runs', []).map(runRow);
  fill('runs', [...waiting, ...saved], 'No runs yet.');
  $('dRuns').showModal();
};
