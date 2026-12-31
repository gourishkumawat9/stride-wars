const COLORS = ['#fb343d', '#0a6cff', '#e25500', '#00875f', '#7a2bf0', '#b8860b', '#d6006c', '#007c9e'];
const COLOR_NAMES = ['Red', 'Blue', 'Orange', 'Green', 'Violet', 'Gold', 'Pink', 'Teal'];

const $ = (id) => document.getElementById(id);

// localStorage can be full, blocked or empty, so a failure just means "nothing saved".
const store = {
  get(key, fallback) {
    try {
      return JSON.parse(localStorage.getItem('sw:' + key)) ?? fallback;
    } catch {
      return fallback;
    }
  },
  set(key, value) {
    try {
      localStorage.setItem('sw:' + key, JSON.stringify(value));
    } catch {}
  },
};

// Shared by every file in this folder.
let me = store.get('me'); // { id, token, name, color }
let run = null;
let terrs = [];
let practice = null; // pretend land, only in practice mode
let here = null;
let follow = true;
let watch = null;
let lock = null;
let ready = false; // the map can be drawn on

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

function fmtArea(m2) {
  if (m2 >= 100000) return `${(m2 / 1e6).toFixed(2)} km²`;
  return `${Math.round(m2).toLocaleString('en-IN')} m²`;
}

function fmtTime(seconds) {
  const time = new Date(Math.max(0, seconds) * 1000).toISOString().slice(11, 19);
  return time.replace(/^00:/, '').replace(/^0/, '');
}

function el(tag, className, text) {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text ?? '';
  return node;
}

function row(label, value, isMe) {
  const li = el('li', isMe ? 'you' : '');
  li.append(el('span', 'g', label), el('b', '', value));
  return li;
}

let toastTimer;
function toast(text, ms = 4500) {
  $('toast').textContent = text;
  $('toast').hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => ($('toast').hidden = true), ms);
}

async function api(method, what, body, query) {
  const headers = { 'Content-Type': 'application/json' };
  if (me) headers.Authorization = `Bearer ${me.token}`;

  const params = new URLSearchParams({ do: what, ...query });
  const res = await fetch(`/api/game?${params}`, { method, headers, body: body && JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (res.ok) return data;

  const error = new Error(data.error || 'The server had a problem. Try again.');
  error.status = res.status;
  throw error;
}
