// Wave scripts. Waves 1..FINAL are hand-tuned; later waves are generated.
// Group entry: [antType, count, gapSeconds, startSeconds?]
(function (GT) {
  'use strict';

  const C = GT.Config;

  const TABLE = {
    1: [['worker', 8, 1.3]],
    2: [['worker', 12, 0.95]],
    3: [['worker', 10, 0.9], ['fire', 6, 0.6, 6]],
    4: [['worker', 14, 0.7], ['fire', 9, 0.5, 5]],
    5: [['soldier', 3, 2.5], ['worker', 14, 0.7, 3]],
    6: [['fire', 18, 0.35], ['worker', 12, 0.6, 4]],
    7: [['flyer', 8, 1.0], ['worker', 16, 0.6, 3]],
    8: [['soldier', 6, 2.0], ['fire', 14, 0.4, 3], ['worker', 12, 0.6, 8]],
    9: [['flyer', 14, 0.7], ['fire', 16, 0.35, 4], ['soldier', 4, 2, 8]],
    10: [['queen', 1, 0], ['worker', 18, 0.8, 2], ['soldier', 4, 3, 10]],
    11: [['worker', 30, 0.35], ['fire', 20, 0.3, 5]],
    12: [['soldier', 10, 1.4], ['flyer', 12, 0.8, 4]],
    13: [['fire', 36, 0.22], ['flyer', 10, 0.7, 5]],
    14: [['soldier', 12, 1.2], ['worker', 26, 0.4, 3], ['fire', 16, 0.3, 9]],
    15: [['flyer', 24, 0.45], ['soldier', 8, 1.5, 4], ['worker', 20, 0.4, 8]],
    16: [['worker', 40, 0.25], ['fire', 30, 0.2, 5], ['soldier', 8, 1.4, 9]],
    17: [['soldier', 18, 0.9], ['flyer', 16, 0.6, 5]],
    18: [['fire', 50, 0.15], ['flyer', 20, 0.5, 4], ['soldier', 10, 1.2, 8]],
    19: [['worker', 40, 0.25], ['soldier', 16, 0.9, 4], ['flyer', 20, 0.5, 9]],
    20: [['queen', 2, 12], ['soldier', 12, 1.2, 3], ['fire', 30, 0.25, 8]],
    21: [['soldier', 22, 0.7], ['fire', 40, 0.18, 4], ['flyer', 16, 0.5, 9]],
    22: [['flyer', 40, 0.3], ['worker', 40, 0.25, 4]],
    23: [['soldier', 26, 0.6], ['worker', 50, 0.2, 4], ['fire', 30, 0.2, 10]],
    24: [['fire', 60, 0.12], ['flyer', 30, 0.35, 4], ['soldier', 20, 0.8, 8]],
    25: [['empress', 1, 0], ['queen', 2, 22, 8], ['soldier', 16, 1.2, 4], ['flyer', 24, 0.5, 12], ['fire', 40, 0.2, 18]],
  };

  const THREAT = { worker: 1, fire: 0.7, soldier: 3.2, flyer: 1.3 };
  const THEMES = [
    ['worker', 'fire'],
    ['soldier', 'flyer'],
    ['fire', 'flyer', 'worker'],
    ['soldier', 'worker'],
    ['worker', 'soldier', 'flyer', 'fire'],
  ];

  function endlessGroups(w) {
    const k = w - C.FINAL_WAVE;
    const groups = [];
    if (w % 5 === 0) {
      const type = w % 10 === 0 ? 'empress' : 'queen';
      groups.push({ type, count: 1 + Math.floor(k / 15), gap: 14, start: 0 });
    }
    const theme = THEMES[w % THEMES.length];
    const budget = 110 + k * 9;
    theme.forEach((type, i) => {
      const count = Math.max(4, Math.round(budget / theme.length / THREAT[type]));
      const gap = Math.max(0.1, 16 / count);
      groups.push({ type, count, gap, start: 2 + i * 4 });
    });
    return groups;
  }

  function groupsFor(w) {
    const row = TABLE[w];
    if (!row) return endlessGroups(w);
    return row.map((g, i) => ({ type: g[0], count: g[1], gap: g[2], start: g[3] != null ? g[3] : i * 4 }));
  }

  function activeNests(wave) {
    const out = [];
    C.NESTS.forEach((n, i) => { if (n.unlock <= wave) out.push(i); });
    return out;
  }

  function build(wave, seed) {
    const rng = GT.U.makeRng((seed ^ Math.imul(wave, 2654435761)) >>> 0);
    const nests = activeNests(wave);
    const groups = groupsFor(wave);
    const list = [];
    const counts = {};
    let boss = false;
    groups.forEach((g) => {
      const nestA = rng.pick(nests);
      const nestB = rng.pick(nests);
      for (let k = 0; k < g.count; k++) {
        // big groups split across two nests so the player must cover more than one side
        const nest = g.count > 12 && k % 2 ? nestB : nestA;
        list.push({ t: g.start + k * g.gap + rng() * g.gap * 0.3, type: g.type, nest });
      }
      counts[g.type] = (counts[g.type] || 0) + g.count;
      if (C.ANTS[g.type].boss) boss = true;
    });
    list.sort((a, b) => a.t - b.t);
    return { wave, list, counts, boss };
  }

  GT.Waves = { build, activeNests };
})(globalThis.GT = globalThis.GT || {});
