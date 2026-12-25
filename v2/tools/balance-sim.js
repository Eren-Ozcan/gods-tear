#!/usr/bin/env node
// Headless balance check: a scripted bot plays the real game logic at fixed timestep.
// Usage: node tools/balance-sim.js [runs=6] [maxWave=30]
'use strict';

const path = require('path');
globalThis.GT = {};
for (const f of ['util', 'config', 'waves', 'world']) require(path.join(__dirname, '..', 'www', 'js', 'core', f + '.js'));

const { World, Config: C, U } = globalThis.GT;
const B = C.BREAD;
const DT = 1 / 60;

const PLAN = ['rifle', 'rifle', 'rifle', 'flamer', 'sniper', 'rifle', 'mortar', 'flamer', 'sniper', 'mortar', 'rifle', 'flamer', 'sniper', 'mortar'];
const PREFERRED_RADIUS = { rifle: 165, flamer: 120, sniper: 210, mortar: 185 };

function nestAngles(w) {
  const out = [];
  C.NESTS.forEach((n, i) => { if (w.nestActive(i)) out.push(Math.atan2(n.y - B.y, n.x - B.x)); });
  return out;
}

function bestSpot(w, type) {
  const angles = nestAngles(w);
  let best = null, bestScore = Infinity;
  for (let r = 110; r <= 280; r += 20) {
    for (let deg = 0; deg < 360; deg += 8) {
      const ang = deg * Math.PI / 180;
      const x = B.x + Math.cos(ang) * r, y = B.y + Math.sin(ang) * r * 1.1;
      if (w.canPlace(type, x, y)) continue;
      let angScore = Infinity;
      for (const a of angles) angScore = Math.min(angScore, Math.abs(U.angleDiff(ang, a)));
      let crowd = 0;
      for (const u of w.units) if (U.dist2(u.x, u.y, x, y) < 110 * 110) crowd++;
      const score = angScore * 2 + Math.abs(r - PREFERRED_RADIUS[type]) / 60 + crowd * 0.35;
      if (score < bestScore) { bestScore = score; best = { x, y }; }
    }
  }
  return best;
}

function spend(w, st) {
  for (let guard = 0; guard < 20; guard++) {
    const next = PLAN[st.i % PLAN.length];
    const buyCost = C.UNITS[next].cost;
    let upg = null, upgCost = Infinity;
    for (const u of w.units) {
      const c = w.upgradeCost(u);
      if (c != null && c < upgCost) { upg = u; upgCost = c; }
    }
    if (w.units.length >= 6 && upg && upgCost <= buyCost * 1.1) {
      if (w.wheat >= upgCost) { w.upgradeUnit(upg); continue; }
      return;
    }
    if (w.wheat < buyCost) return;
    const spot = bestSpot(w, next);
    if (!spot) { if (upg && w.wheat >= upgCost) { w.upgradeUnit(upg); continue; } return; }
    w.placeUnit(next, spot.x, spot.y);
    st.i++;
  }
}

function usePowers(w) {
  if (!w.ants.length) return;
  if (w.powerReady('tear')) {
    let best = null, bestN = 0;
    for (const a of w.ants) {
      let n = 0;
      for (const b of w.ants) if (U.dist2(a.x, a.y, b.x, b.y) < 80 * 80) n += b.boss ? 6 : 1;
      if (n > bestN) { bestN = n; best = a; }
    }
    if (best && bestN >= 5) w.castTear(best.x, best.y);
  }
  if (w.powerReady('bolt') && (w.ants.length >= 7 || w.ants.some((a) => a.boss))) w.castBolt();
  if (w.powerReady('shield')) {
    const near = w.ants.filter((a) => a.state !== 'flee' && U.dist(a.x, a.y, B.x, B.y) < 150).length;
    if (near >= 4 || (near >= 1 && w.bread.hp < 45)) w.castShield();
  }
}

function run(diff, powers, maxWave, seed) {
  const w = new World({ difficulty: diff, seed });
  const st = { i: 0 };
  const log = [];
  let botT = 0;
  spend(w, st);
  w.startWave();
  let lastWave = 0;
  for (let step = 0; step < 60 * 60 * 90; step++) {
    w.update(DT);
    w.drainEvents();
    botT -= DT;
    if (botT <= 0) { botT = 0.5; spend(w, st); if (powers) usePowers(w); }
    if (w.phase === 'break' && w.wave !== lastWave) {
      lastWave = w.wave;
      log.push({ wave: w.wave, hp: Math.round(w.bread.hp), wheat: w.wheat, units: w.units.length, lv: w.units.reduce((s, u) => s + u.level, 0), stolen: w.stats.stolen });
      if (w.wave >= maxWave) break;
      spend(w, st);
      w.startWave();
    }
    if (w.phase === 'won') {
      log.push({ wave: w.wave, hp: Math.round(w.bread.hp), wheat: w.wheat, units: w.units.length, lv: w.units.reduce((s, u) => s + u.level, 0), stolen: w.stats.stolen, won: true });
      if (w.wave >= maxWave) break;
      w.continueEndless();
      lastWave = w.wave;
      spend(w, st);
      w.startWave();
    }
    if (w.phase === 'over') break;
  }
  return { reached: w.phase === 'over' ? w.wave : w.wave, lost: w.phase === 'over', log, stats: w.stats };
}

const runs = +process.argv[2] || 6;
const maxWave = +process.argv[3] || 30;
const verbose = process.argv.includes('-v');

for (const diff of C.DIFF_ORDER) {
  for (const powers of [true, false]) {
    const results = [];
    for (let r = 0; r < runs; r++) results.push(run(diff, powers, maxWave, 1000 + r * 7919));
    const reached = results.map((r) => (r.lost ? 'L' : 'W') + r.reached);
    const wins25 = results.filter((r) => r.reached > C.FINAL_WAVE || (!r.lost && r.reached >= C.FINAL_WAVE)).length;
    const hp25 = results.map((r) => { const e = r.log.find((l) => l.wave === C.FINAL_WAVE); return e ? e.hp : '-'; });
    console.log(`${diff.padEnd(6)} powers=${powers ? 'on ' : 'off'}  win25=${wins25}/${runs}  end=[${reached.join(' ')}]  hp@25=[${hp25.join(' ')}]`);
    if (verbose && powers) {
      for (const l of results[0].log) console.log(`   w${String(l.wave).padStart(2)} hp=${String(l.hp).padStart(3)} wheat=${String(l.wheat).padStart(4)} units=${l.units} lv=${l.lv} stolen=${l.stolen}`);
    }
  }
}
