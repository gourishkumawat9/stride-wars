const pic = (id, w) => `https://images.unsplash.com/photo-${id}?w=${w}&q=70&auto=format`;
const img = (id, alt, w, at = '50% 50%') =>
  `<img loading="lazy" decoding="async" src="${pic(id, w)}" srcset="${pic(id, 800)} 800w,${pic(id, 1600)} 1600w" sizes="${w > 1000 ? '100vw' : '(max-width:800px) 100vw,560px'}" style="object-position:${at}" alt="${alt}">`;
const $ = (i) => document.getElementById(i),
  lines = (a) => a.map((t, i) => `<span class="ln" style="--i:${i}"><span>${t}</span></span>`).join('');

$('city').innerHTML = [
  ['here', 'Near me'],
  ['delhi', 'Delhi'],
  ['mumbai', 'Mumbai'],
  ['bengaluru', 'Bengaluru'],
  ['hyderabad', 'Hyderabad'],
  ['chennai', 'Chennai'],
  ['kolkata', 'Kolkata'],
  ['pune', 'Pune'],
  ['jaipur', 'Jaipur'],
  ['ahmedabad', 'Ahmedabad'],
]
  .map((c) => `<option value="${c[0]}">${c[1]}</option>`)
  .join('');
$('pick').onsubmit = (e) => {
  e.preventDefault();
  location.href = '/play#' + $('city').value;
};

$('pin').innerHTML = [
  [
    '1560581666-ace93c0d81a9',
    'A runner in race kit on a tree-lined road in India',
    'Head out',
    'Press start and run any streets you like. Your trail draws itself on the map.',
    '50% 40%',
  ],
  [
    '1779621750262-ff55157e076b',
    'A man running on a lit road at night',
    'Close the loop',
    'Get back within 50 m of your start, or cross your own trail.',
    '50% 32%',
  ],
  [
    '1560581585-b41c47951d13',
    'A runner coming round a bend on a sunlit road',
    'Own the inside',
    'Everything you ran around turns your colour, on every player’s map.',
    '62% 70%',
  ],
]
  .map(
    (p) =>
      `<figure>${img(p[0], p[1], 1600, p[4])}<figcaption><div class="cap">${p[2]}</div><p>${p[3]}</p></figcaption></figure>`,
  )
  .join('');

$('band').innerHTML =
  '<span>Run it</span><span>—</span><span>Loop it</span><span>—</span><span>Own it</span><span>—</span>'.repeat(
    6,
  );

$('feats').innerHTML = [
  [
    '1753443278948-60d73706417c',
    'A man running along a wet city street',
    ['Steal it', 'street by street'],
    'Loop over a rival’s ground and the part you covered becomes yours. Cut a piece from the middle and you leave a hole in their map.',
  ],
  [
    '1767794640954-de3a95512394',
    'A woman running past a shop on a city pavement',
    ['Your land shows.', 'Your route doesn’t.'],
    'Other runners see your name, colour and ground. The path you ran is never saved on our server. Start a street or two from home so your land doesn’t point to your door.',
  ],
  [
    '1560338080-85a0f3f89bf5',
    'A smiling runner on a country road with hills behind',
    ['Any road', 'in India'],
    'City block, village lane or hill road, it all counts. Lose signal on the way and your run uploads when you are back online.',
  ],
]
  .map(
    (f) =>
      `<article class="feat"><div data-in><h2>${lines(f[2])}</h2><p class="up" style="--i:3">${f[3]}</p></div><div class="shot" data-in data-p>${img(f[0], f[1], 800, f[4])}</div></article>`,
  )
  .join('');

$('rules').innerHTML = [
  [50, 'm', 'How close to your start closes the loop'],
  [400, 'm²', 'The smallest loop that counts'],
  [23, 'km/h', 'Average faster than this and the run is refused'],
]
  .map((n) => `<div><b><span data-n="${n[0]}">${n[0]}</span><small>${n[1]}</small></b>${n[2]}</div>`)
  .join('');

$('qs').innerHTML = [
  ['Is it free?', 'Yes. Pick a name and a colour, and start.'],
  [
    'Do I have to keep my screen on?',
    'Yes. This runs in your browser, so GPS stops when the phone locks. The app tries to keep the screen awake while you run.',
  ],
  [
    'Can I walk?',
    'Yes. There is no minimum speed. Only going too fast is refused, so cars and bikes do not count.',
  ],
  [
    'What if my loop is not perfect?',
    'It does not have to be. Finish within 50 m of your start and the last gap closes by itself.',
  ],
  [
    'Can I try it without going outside?',
    'Yes. Open the map and press Practice. You tap streets to run them against pretend rivals, and nothing is added to the real map.',
  ],
]
  .map(
    (q) =>
      `<details name="faq"><summary>${q[0]}<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" aria-hidden="true"><path d="M12 3v18M3 12h18"/></svg></summary><p>${q[1]}</p></details>`,
  )
  .join('');
$('endbg').innerHTML = img(
  '1768271072401-13a17fbc07fe',
  'A person running through steam on a city street at night',
  1600,
  '50% 48%',
);
$('credits').innerHTML =
  'Photos on <a href="https://unsplash.com">Unsplash</a> by Markus Gjengaar, Sopan Shewale, nobleseed, Zoshua Colah, Haberdoedas and Aho';

/* ---------- motion ---------- */
if (document.documentElement.classList.contains('js')) {
  const count = (b) => {
    const to = +b.dataset.n,
      t0 = performance.now(),
      f = (t) => {
        const k = Math.min(1, (t - t0) / 1200);
        b.textContent = Math.round(to * (1 - (1 - k) ** 4));
        if (k < 1) requestAnimationFrame(f);
      };
    requestAnimationFrame(f);
  };
  const io = new IntersectionObserver(
    (es) =>
      es.forEach((e) => {
        if (!e.isIntersecting) return;
        io.unobserve(e.target);
        setTimeout(() => e.target.classList.add('in'), e.target.style.getPropertyValue('--d') ? 1100 : 0);
        e.target.querySelectorAll('[data-n]').forEach(count);
      }),
    { threshold: 0.15 },
  );
  document.querySelectorAll('[data-in]').forEach((e) => io.observe(e));
  const stack = document.querySelector('[data-stack]'),
    figs = [...stack.querySelectorAll('figure')],
    ps = [...document.querySelectorAll('[data-p]')],
    clamp = (x) => Math.max(0, Math.min(1, x)),
    ease = (x) => 1 - (1 - x) ** 3;
  let queued = false;
  const draw = () => {
    queued = false;
    const H = innerHeight,
      r = stack.getBoundingClientRect();
    // -1..0 while the first photo grows in, then one step per photo
    const enter = clamp(1 - r.top / H),
      step = clamp(-r.top / (r.height - H)) * (figs.length - 0.4);
    figs.forEach((f, i) => {
      const inn = i ? ease(clamp((step - i + 0.75) / 0.75)) : 1,
        gone = clamp(step - i);
      f.style.transform = i
        ? `translateY(${(1 - inn) * 110}%) rotate(${(1 - inn) * 5}deg) scale(${1 - gone * 0.06})`
        : `scale(${0.6 + 0.4 * ease(enter) - gone * 0.06})`;
    });
    ps.forEach((e) => {
      const b = e.getBoundingClientRect();
      if (b.bottom > -200 && b.top < H + 200)
        e.style.setProperty('--p', clamp((H - b.top) / (H + b.height)).toFixed(4));
    });
  };
  const ask = () => {
    if (!queued) {
      queued = true;
      requestAnimationFrame(draw);
    }
  };
  addEventListener('scroll', ask, { passive: true });
  addEventListener('resize', ask);
  draw();
}
