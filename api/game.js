const { createHash, randomBytes, randomUUID } = require('crypto');
const Core = require('../public/core.js');
const { tx } = require('../lib/db.js');
const COLORS = ['#fb343d', '#0a6cff', '#e25500', '#00875f', '#7a2bf0', '#b8860b', '#d6006c', '#007c9e'];
const hash = (t) => createHash('sha256').update(t).digest('hex');
class Refuse extends Error {
  constructor(msg, code = 400) {
    super(msg);
    this.code = code;
  }
}

async function player(q, req) {
  const m = /^Bearer (\S{20,100})$/.exec(req.headers.authorization || '');
  const [p] = m ? await q('select id,name,color from players where token_hash=$1', [hash(m[1])]) : [];
  if (!p) throw new Refuse('Please join again.', 401);
  return p;
}
function box(query) {
  const b = String(query.bbox || '')
    .split(',')
    .map(Number);
  if (b.length !== 4 || !b.every(Number.isFinite)) throw new Refuse('Bad map area.');
  return b;
}
const HIT = 'x1>=$1 and y1>=$2 and x0<=$3 and y0<=$4';

const routes = {
  'POST join': async (q, req, body) => {
    const name = String(body.name || '')
      .normalize('NFC')
      .replace(/\s+/g, ' ')
      .trim();
    if (!/^[\p{L}\p{M}\p{N} ._-]{2,18}$/u.test(name))
      throw new Refuse('Use 2 to 18 letters or numbers for your name.');
    if (!COLORS.includes(body.color)) throw new Refuse('Pick a colour.');
    const id = randomUUID(),
      token = randomBytes(24).toString('base64url');
    const made = await q(
      'insert into players(id,token_hash,name,color) values($1,$2,$3,$4) on conflict do nothing returning id',
      [id, hash(token), name, body.color],
    );
    if (!made.length) throw new Refuse('That name is taken. Try another.', 409);
    return { id, token, name, color: body.color };
  },
  'GET map': async (q, req) => ({
    territories: await q(
      `select t.id::text, t.owner, t.poly, t.area, p.name, p.color from territories t join players p on p.id=t.owner where ${HIT} order by t.area desc limit 1500`,
      box(req.query),
    ),
  }),
  'GET board': async (q, req) => {
    const near = req.query.bbox ? box(req.query) : null;
    return {
      players: await q(
        `select p.id,p.name,p.color,sum(t.area) area,count(*)::int pieces from territories t join players p on p.id=t.owner ${near ? 'where ' + HIT : ''} group by p.id order by 4 desc limit 50`,
        near || [],
      ),
      steals: await q(
        `select a.name thief,a.color,b.name victim,b.id "victimId",s.area,s.at from steals s join players a on a.id=s.thief join players b on b.id=s.victim order by s.id desc limit 20`,
        [],
      ),
    };
  },
  'GET me': async (q, req) => {
    const p = await player(q, req);
    const [t] = await q('select coalesce(sum(area),0) area from territories where owner=$1', [p.id]);
    return { ...p, area: t.area };
  },
  'POST run': async (q, req, body) => {
    const p = await player(q, req);
    if (!/^[\w-]{16,64}$/.test(body.id || '')) throw new Refuse('The run data is damaged.');
    await q('select pg_advisory_xact_lock(7002)::text', []); // one capture at a time, so land is never owned twice
    const [old] = await q('select owner,result from runs where id=$1', [body.id]);
    if (old) {
      if (old.owner !== p.id) throw new Refuse('The run data is damaged.');
      return old.result;
    }
    const pts = body.points,
      why = Core.check(pts, Date.now());
    if (why) throw new Refuse(why);
    const t0 = new Date(pts[0][2]).toISOString(),
      t1 = new Date(pts.at(-1)[2]).toISOString();
    if ((await q('select 1 from runs where owner=$1 and started<$3 and ended>$2', [p.id, t0, t1])).length)
      throw new Refuse('You already saved a run from that time.');
    const rings = Core.loops(pts);
    let c = { gain: 0, stolen: {}, remove: [], add: [] };
    if (rings.length) {
      const near = await q(
        `select id::text,owner,poly from territories where ${HIT}`,
        Core.bbox(rings.flat()),
      );
      c = Core.capture(near, p.id, rings);
    }
    if (c.remove.length) await q('delete from territories where id=any($1::bigint[])', [c.remove]);
    for (const a of c.add)
      await q('insert into territories(owner,poly,area,x0,y0,x1,y1) values($1,$2::jsonb,$3,$4,$5,$6,$7)', [
        a.owner,
        JSON.stringify(a.poly),
        Core.polyArea(a.poly),
        ...Core.bbox(a.poly[0]),
      ]);
    const stolen = [];
    for (const [victim, area] of Object.entries(c.stolen)) {
      await q('insert into steals(thief,victim,area) values($1,$2,$3)', [p.id, victim, area]);
      const [v] = await q('select name from players where id=$1', [victim]);
      stolen.push({ name: v.name, area });
    }
    const result = {
      loops: rings.length,
      gain: c.gain,
      stolen,
      metres: Core.length(pts),
      secs: (pts.at(-1)[2] - pts[0][2]) / 1000,
    };
    // The route itself is never stored, only the totals.
    await q('insert into runs(id,owner,started,ended,metres,result) values($1,$2,$3,$4,$5,$6::jsonb)', [
      body.id,
      p.id,
      t0,
      t1,
      result.metres,
      JSON.stringify(result),
    ]);
    return result;
  },
};
module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  try {
    const f = routes[req.method + ' ' + req.query.do];
    if (!f) throw new Refuse('Not found', 404);
    res.status(200).json(await tx((q) => f(q, req, req.body || {})));
  } catch (e) {
    if (!(e instanceof Refuse)) console.error(e);
    res
      .status(e.code >= 400 && e instanceof Refuse ? e.code : 500)
      .json({ error: e instanceof Refuse ? e.message : 'The server had a problem. Try again.' });
  }
};
