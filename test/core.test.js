const test = require('node:test'),
  assert = require('node:assert'),
  C = require('../public/core.js'),
  game = require('../api/game.js');
const O = [77.5946, 12.9763],
  M = 1 / 111195,
  K = Math.cos((O[1] * Math.PI) / 180);
const at = (x, y) => [O[0] + (x * M) / K, O[1] + y * M];
// Walk through metre coordinates, a point every ~10 m at 3 m/s
function run(path, t0 = Date.now() - 36e5) {
  const out = [];
  let t = t0;
  for (let i = 1; i < path.length; i++) {
    const [a, b] = [path[i - 1], path[i]],
      n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 10);
    for (let k = i > 1 ? 1 : 0; k <= n; k++) {
      out.push([...at(a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n), t]);
      t += 3400;
    }
  }
  return out;
}
const sq = (x, y, s) => [
  [x, y],
  [x + s, y],
  [x + s, y + s],
  [x, y + s],
  [x, y + 5],
];
const near = (a, b, tol = 0.03) => assert.ok(Math.abs(a - b) <= b * tol, `${a} vs ${b}`);
const A = (rings) => rings.reduce((s, r) => s + C.ringArea(r), 0);

test('square loop has the right area', () => near(A(C.loops(run(sq(0, 0, 200)))), 40000));
test('straight line and out-and-back win nothing', () => {
  assert.equal(
    C.loops(
      run([
        [0, 0],
        [900, 0],
      ]),
    ).length,
    0,
  );
  assert.equal(
    C.loops(
      run([
        [0, 0],
        [900, 0],
        [900, 6],
        [0, 6],
      ]),
    ).length,
    0,
  );
});
test('an open loop wins nothing', () =>
  assert.equal(
    C.loops(
      run([
        [0, 0],
        [300, 0],
        [300, 300],
        [0, 300],
      ]),
    ).length,
    0,
  ));
test('figure of eight wins both halves', () => {
  const r = C.loops(
    run([
      [0, 0],
      [200, 200],
      [200, 0],
      [0, 200],
      [0, 5],
    ]),
  );
  assert.equal(r.length, 2);
  near(A(r), 20000);
});
test('lollipop: stem crossing closes the loop', () => {
  const r = C.loops(
    run([
      [0, 0],
      [300, 0],
      [300, 200],
      [150, 200],
      [150, -80],
    ]),
  );
  assert.equal(r.length, 1);
  near(A(r), 30000);
});
test('stealing cuts out the overlap, and a middle bite leaves a hole', () => {
  const ring = C.loops(run(sq(0, 0, 200)))[0],
    bite = C.loops(run(sq(50, 50, 100)));
  const c = C.capture([{ id: 1, owner: 'b', poly: [ring] }], 'a', bite);
  near(c.stolen.b, 10000);
  near(c.gain, 10000);
  assert.equal(c.add.find((x) => x.owner === 'b').poly.length, 2);
});
test('driving is refused', () =>
  assert.match(
    C.check(
      run(sq(0, 0, 200)).map((p, i) => [p[0], p[1], 1e12 + i * 1000]),
      1e12 + 1e6,
    ),
    /too fast/,
  ));

async function call(method, what, body, token, query = {}) {
  let code, out;
  const res = {
    setHeader() {},
    status(c) {
      code = c;
      return res;
    },
    json(o) {
      out = o;
    },
  };
  await game(
    {
      method,
      query: { do: what, ...query },
      headers: token ? { authorization: 'Bearer ' + token } : {},
      body,
    },
    res,
  );
  return { code, ...out };
}
test('two players fight over land through the API', async () => {
  const a = await call('POST', 'join', { name: 'Asha', color: '#d6006c' }),
    b = await call('POST', 'join', { name: 'Ravi', color: '#0a6cff' });
  assert.equal((await call('POST', 'join', { name: 'asha', color: '#d6006c' })).code, 409);
  assert.equal((await call('POST', 'join', { name: '<img>', color: '#d6006c' })).code, 400);
  const r1 = { id: 'run-aaaaaaaaaaaaaaaa', points: run(sq(0, 0, 200)) };
  near((await call('POST', 'run', r1, a.token)).gain, 40000);
  near((await call('POST', 'run', r1, a.token)).gain, 40000); // re-upload is harmless
  assert.equal((await call('POST', 'run', { ...r1, id: 'run-cccccccccccccccc' }, a.token)).code, 400);
  assert.equal((await call('POST', 'run', r1)).code, 401);
  const r2 = await call('POST', 'run', { id: 'run-bbbbbbbbbbbbbbbb', points: run(sq(100, 0, 200)) }, b.token);
  near(r2.gain, 40000);
  near(r2.stolen[0].area, 20000);
  assert.equal(r2.stolen[0].name, 'Asha');
  near((await call('GET', 'me', null, a.token)).area, 20000);
  const board = await call('GET', 'board');
  assert.deepEqual(
    board.players.map((p) => p.name),
    ['Ravi', 'Asha'],
  );
  assert.equal(board.steals.length, 1);
  assert.equal((await call('GET', 'map', null, null, { bbox: '77,12,78,13' })).territories.length, 2);
  assert.equal((await call('GET', 'map', null, null, { bbox: '72,18,73,19' })).territories.length, 0);
  // extending own land merges into one piece
  near(
    (
      await call(
        'POST',
        'run',
        { id: 'run-dddddddddddddddd', points: run(sq(-100, 0, 150), Date.now() - 18e5) },
        a.token,
      )
    ).gain,
    100 * 150,
  );
});
