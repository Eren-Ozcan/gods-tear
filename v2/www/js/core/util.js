// Small math helpers and a seeded RNG shared by logic, renderer and tools.
(function (GT) {
  'use strict';

  const TAU = Math.PI * 2;

  const U = {
    TAU,
    clamp(v, a, b) { return v < a ? a : v > b ? b : v; },
    lerp(a, b, t) { return a + (b - a) * t; },
    dist(ax, ay, bx, by) { return Math.hypot(bx - ax, by - ay); },
    dist2(ax, ay, bx, by) { const dx = bx - ax, dy = by - ay; return dx * dx + dy * dy; },
    angleTo(ax, ay, bx, by) { return Math.atan2(by - ay, bx - ax); },
    angleDiff(a, b) {
      let d = (b - a) % TAU;
      if (d > Math.PI) d -= TAU;
      if (d < -Math.PI) d += TAU;
      return d;
    },
    rotateTowards(a, b, maxStep) {
      const d = U.angleDiff(a, b);
      return Math.abs(d) <= maxStep ? b : a + Math.sign(d) * maxStep;
    },
    easeOutCubic(t) { return 1 - Math.pow(1 - t, 3); },
    easeInQuad(t) { return t * t; },
  };

  // mulberry32: tiny deterministic RNG so waves are reproducible per run seed
  U.makeRng = function (seed) {
    let s = seed >>> 0;
    const r = function () {
      s = (s + 0x6D2B79F5) >>> 0;
      let t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    r.range = (a, b) => a + (b - a) * r();
    r.int = (a, b) => Math.floor(a + (b - a + 1) * r());
    r.pick = (arr) => arr[Math.floor(r() * arr.length)];
    return r;
  };

  GT.U = U;
})(globalThis.GT = globalThis.GT || {});
