// Game rules, shared by the browser and the server. Points are [lng, lat, timeMs].
(function (root, make) {
  if (typeof module === 'object' && module.exports) module.exports = make(require('polygon-clipping'));
  else root.Core = make(root.polygonClipping);
})(typeof self !== 'undefined' ? self : this, function (pc) {
  const RULES = {
    closeWithin: 50, // finish this close to the start (m) and the loop closes itself
    minArea: 400, // smallest loop that counts (m2)
    minWidth: 12, // rejects out-and-back slivers (m)
    maxGap: 250, // GPS gap (m) after which a new trail begins
    maxAvgSpeed: 6.5, // m/s over the whole run, about 23 km/h
    maxSpeed: 12, // m/s between two points
    india: [68, 6, 97.5, 37.2], // rough box: west, south, east, north
  };
  const R = 6371008.8,
    rad = Math.PI / 180;
  const dist = (a, b) => {
    const x = (b[0] - a[0]) * rad * Math.cos(((a[1] + b[1]) / 2) * rad),
      y = (b[1] - a[1]) * rad;
    return Math.sqrt(x * x + y * y) * R;
  };
  const length = (p) => {
    let s = 0;
    for (let i = 1; i < p.length; i++) s += dist(p[i - 1], p[i]);
    return s;
  };
  const ringArea = (r) => {
    let s = 0;
    for (let i = 0; i < r.length; i++) {
      const a = r[i],
        b = r[(i + 1) % r.length];
      s += (b[0] - a[0]) * rad * (2 + Math.sin(a[1] * rad) + Math.sin(b[1] * rad));
    }
    return Math.abs((s * R * R) / 2);
  };
  const polyArea = (p) => p.reduce((s, r, i) => s + (i ? -1 : 1) * ringArea(r), 0);
  const area = (mp) => mp.reduce((s, p) => s + polyArea(p), 0);
  const bbox = (pts) =>
    pts.reduce(
      (b, p) => [Math.min(b[0], p[0]), Math.min(b[1], p[1]), Math.max(b[2], p[0]), Math.max(b[3], p[1])],
      [180, 90, -180, -90],
    );
  const inIndia = (p) =>
    p[0] >= RULES.india[0] && p[1] >= RULES.india[1] && p[0] <= RULES.india[2] && p[1] <= RULES.india[3];

  function cross(a, b, c, d) {
    // where along a->b does c->d cross it?
    const rx = b[0] - a[0],
      ry = b[1] - a[1],
      sx = d[0] - c[0],
      sy = d[1] - c[1],
      k = rx * sy - ry * sx;
    if (!k) return null;
    const t = ((c[0] - a[0]) * sy - (c[1] - a[1]) * sx) / k,
      u = ((c[0] - a[0]) * ry - (c[1] - a[1]) * rx) / k;
    return t > 1e-9 && t <= 1 && u >= 0 && u <= 1 ? { t, p: [a[0] + t * rx, a[1] + t * ry] } : null;
  }
  const goodRing = (r) => {
    if (r.length < 4) return false;
    const A = ringArea(r);
    return A >= RULES.minArea && (2 * A) / length(r) >= RULES.minWidth;
  };

  // Feed points in; closed loops collect in .rings. Crossing your own trail closes a loop.
  class Trail {
    constructor() {
      this.rings = [];
      this.stack = [];
    }
    push(pt) {
      const p = [pt[0], pt[1]],
        s = this.stack;
      if (s.length && dist(s[s.length - 1], p) > RULES.maxGap) {
        this.finish();
        this.stack = [p];
        return;
      }
      for (;;) {
        const last = s[s.length - 1];
        let best = null,
          at = -1;
        for (let i = 0; i + 1 <= s.length - 2; i++) {
          const h = cross(last, p, s[i], s[i + 1]);
          if (h && (!best || h.t < best.t)) {
            best = h;
            at = i;
          }
        }
        if (!best) break;
        const ring = [best.p, ...s.slice(at + 1), best.p];
        if (goodRing(ring)) this.rings.push(ring);
        s.length = at + 1;
        s.push(best.p);
      }
      s.push(p);
    }
    toStart() {
      const s = this.stack;
      return s.length > 3 ? dist(s[0], s[s.length - 1]) : Infinity;
    }
    finish() {
      const s = this.stack;
      if (this.toStart() <= RULES.closeWithin) {
        const r = [...s, s[0]];
        if (goodRing(r)) this.rings.push(r);
      }
      this.stack = [];
      return this.rings;
    }
  }
  const loops = (pts) => {
    const t = new Trail();
    pts.forEach((p) => t.push(p));
    return t.finish();
  };

  const snap = (mp, d) => mp.map((p) => p.map((r) => r.map((c) => [+c[0].toFixed(d), +c[1].toFixed(d)])));
  function op(name, first, ...rest) {
    // the clipper can choke on near-identical edges: retry on a coarser grid
    for (const d of [7, 6, 5])
      try {
        return pc[name](snap(first, d), ...rest.map((x) => snap(x, d)));
      } catch (e) {
        if (d === 5) throw e;
      }
  }

  // terrs: [{id, owner, poly}] near the run. Returns what to delete and what to insert.
  function capture(terrs, me, rings) {
    const out = { gain: 0, stolen: {}, remove: [], add: [] };
    if (!rings.length) return out;
    const claim = op('union', [[rings[0]]], ...rings.slice(1).map((r) => [[r]]));
    const mine = [];
    let before = 0;
    for (const t of terrs) {
      const was = polyArea(t.poly);
      if (t.owner === me) {
        if (area(op('intersection', [t.poly], claim)) > 0) {
          mine.push([t.poly]);
          before += was;
          out.remove.push(t.id);
        }
        continue;
      }
      const left = op('difference', [t.poly], claim),
        lost = was - area(left);
      if (lost < 1) continue;
      out.remove.push(t.id);
      out.stolen[t.owner] = (out.stolen[t.owner] || 0) + lost;
      for (const poly of left) if (polyArea(poly) >= 50) out.add.push({ owner: t.owner, poly });
    }
    const merged = op('union', claim, ...mine);
    for (const poly of merged) out.add.push({ owner: me, poly });
    out.gain = Math.max(0, area(merged) - before);
    return out;
  }

  // Returns a reason to refuse the run, or null.
  function check(pts, now) {
    if (!Array.isArray(pts) || pts.length < 4) return 'That run is too short to save.';
    if (pts.length > 25000) return 'That run is too long to save.';
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      if (!Array.isArray(p) || p.length !== 3 || !p.every(Number.isFinite)) return 'The run data is damaged.';
      if (!inIndia(p)) return 'Stride Wars only works in India for now.';
      if (i && p[2] <= pts[i - 1][2]) return 'The run data is damaged.';
      if (i && dist(pts[i - 1], p) / ((p[2] - pts[i - 1][2]) / 1000) > RULES.maxSpeed * 1.5)
        return 'Part of that run was too fast to be on foot.';
    }
    const secs = (pts[pts.length - 1][2] - pts[0][2]) / 1000;
    if (length(pts) / secs > RULES.maxAvgSpeed)
      return 'That was too fast to be on foot, so it does not count.';
    if (pts[pts.length - 1][2] > now + 120000 || pts[0][2] < now - 48 * 3600e3)
      return 'Runs must be uploaded within 48 hours.';
    return null;
  }
  return { RULES, dist, length, ringArea, polyArea, area, bbox, inIndia, Trail, loops, capture, check };
});
