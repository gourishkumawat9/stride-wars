// Postgres when DATABASE_URL is set; otherwise an in-memory database for local play.
const SCHEMA = `
create table if not exists players(id text primary key, token_hash text unique not null, name text not null, color text not null, created_at timestamptz default now());
create unique index if not exists players_name on players(lower(name));
create table if not exists territories(id bigserial primary key, owner text not null references players(id), poly jsonb not null, area float8 not null,
  x0 float8 not null, y0 float8 not null, x1 float8 not null, y1 float8 not null, at timestamptz default now());
create index if not exists terr_box on territories(x0,x1,y0,y1);
create index if not exists terr_owner on territories(owner);
create table if not exists runs(id text primary key, owner text not null references players(id), started timestamptz not null, ended timestamptz not null, metres float8 not null, result jsonb not null);
create index if not exists runs_owner on runs(owner, ended);
create table if not exists steals(id bigserial primary key, thief text not null references players(id), victim text not null references players(id), area float8 not null, at timestamptz default now());
create index if not exists steals_at on steals(at);`;
let ready;
async function open() {
  if (process.env.DATABASE_URL) {
    const { Pool } = require('pg');
    const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 4 });
    await pool.query('begin; select pg_advisory_xact_lock(7001);' + SCHEMA + 'commit;');
    return async (fn) => {
      const c = await pool.connect();
      try {
        await c.query('begin');
        const r = await fn(async (t, p) => (await c.query(t, p)).rows);
        await c.query('commit');
        return r;
      } catch (e) {
        await c.query('rollback').catch(() => {});
        throw e;
      } finally {
        c.release();
      }
    };
  }
  if (process.env.VERCEL) throw new Error('DATABASE_URL is not set');
  const { PGlite } = require('@electric-sql/pglite');
  const db = new PGlite();
  await db.exec(SCHEMA);
  return (fn) => db.transaction((t) => fn(async (q, p) => (await t.query(q, p)).rows));
}
exports.tx = async (fn) => {
  ready ??= open().catch((e) => {
    ready = null;
    throw e;
  });
  return (await ready)(fn);
};
