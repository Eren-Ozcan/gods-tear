// Game data: world layout, soldiers, ants, god powers, difficulty and scaling.
// All distances are in world units (world is 720 x 1120), times in seconds.
(function (GT) {
  'use strict';

  const C = {};

  C.WORLD = { W: 720, H: 1120 };
  C.BREAD = { x: 360, y: 560, rx: 74, ry: 50, maxHp: 100 };
  C.FINAL_WAVE = 25;
  C.BREAK_TIME = 20;

  // Anthills. `unlock` = first wave that uses this nest.
  C.NESTS = [
    { x: 360, y: 62, unlock: 1 },
    { x: 640, y: 1052, unlock: 3 },
    { x: 84, y: 112, unlock: 5 },
    { x: 92, y: 1040, unlock: 7 },
    { x: 668, y: 440, unlock: 11 },
    { x: 52, y: 660, unlock: 14 },
    { x: 646, y: 96, unlock: 17 },
    { x: 380, y: 1084, unlock: 21 },
  ];

  C.UNIT_RADIUS = 18;
  C.UNIT_SPACING = 40;
  C.SELL_RATIO = 0.7;
  C.LEVEL_MULT = {
    dmg: [1, 1.7, 2.7],
    range: [1, 1.12, 1.25],
    rate: [1, 1.12, 1.25],
  };

  C.UNITS = {
    rifle: {
      key: 'rifle', name: 'Piyade', role: 'Hızlı atış · havayı vurur',
      info: 'Ucuz ve seri. Uçan karıncaları da vurur.',
      cost: 50, upgrades: [45, 90],
      kind: 'hitscan', dmg: 10, rate: 1.8, range: 135, air: true, turn: 10, barrel: 24,
    },
    flamer: {
      key: 'flamer', name: 'Alevci', role: 'Alev konisi · sürü avcısı',
      info: 'Kısa menzilde koni şeklinde yakar, yanık bırakır. Havayı vuramaz, zırha karşı zayıf.',
      cost: 85, upgrades: [70, 130],
      kind: 'flame', dps: 34, burn: 2.5, burnDps: 9, cone: 0.5, range: 92, air: false, turn: 7, barrel: 20,
    },
    sniper: {
      key: 'sniper', name: 'Nişancı', role: 'Uzak menzil · zırh deler',
      info: 'Çok uzağa ağır atış yapar, zırhı deler. Önce en güçlü karıncayı vurur.',
      cost: 110, upgrades: [85, 150],
      kind: 'hitscan', dmg: 55, rate: 0.55, range: 270, air: true, pierce: true, targeting: 'strong', turn: 6, barrel: 32,
    },
    mortar: {
      key: 'mortar', name: 'Havancı', role: 'Alan hasarı · uzun menzil',
      info: 'Kalabalığın ortasına mermi yağdırır. Çok yakını ve havayı vuramaz.',
      cost: 140, upgrades: [100, 180],
      kind: 'shell', dmg: 34, rate: 0.42, range: 300, minRange: 75, splash: 58, flight: 1.0, air: false, turn: 5, barrel: 14,
    },
  };
  C.UNIT_ORDER = ['rifle', 'flamer', 'sniper', 'mortar'];

  C.ANTS = {
    worker: {
      name: 'İşçi Karınca', info: 'Sıradan hırsız. Kalabalık gelir.',
      hp: 30, speed: 42, bite: 4, reward: 5, armor: 0, size: 1, radius: 10,
    },
    fire: {
      name: 'Ateş Karıncası', info: 'Çok hızlı ama dayanıksız. Piyade ve alevci iyi gelir.',
      hp: 18, speed: 80, bite: 3, reward: 4, armor: 0, size: 0.9, radius: 9,
    },
    soldier: {
      name: 'Asker Karınca', info: 'İri ve zırhlı. Nişancı zırhını deler, alev işlemez.',
      hp: 115, speed: 27, bite: 7, reward: 13, armor: 5, size: 1.35, radius: 13,
    },
    flyer: {
      name: 'Kanatlı Karınca', info: 'Uçar. Alevci ve havancı erişemez; piyade ve nişancı vurur.',
      hp: 36, speed: 58, bite: 4, reward: 8, armor: 0, size: 1.05, radius: 11, air: true,
    },
    queen: {
      name: 'Karınca Kraliçesi', info: 'Dev boss. Yürürken işçi doğurur, ekmeğe ulaşırsa oturup yer.',
      hp: 1300, speed: 15, bite: 12, reward: 160, armor: 4, size: 2.4, radius: 28, boss: true,
      spawn: { type: 'worker', every: 4, count: 2 },
    },
    empress: {
      name: 'Ana Kraliçe', info: 'Son boss. Kalın zırhlı; ateş ve asker karıncaları doğurur.',
      hp: 3200, speed: 13, bite: 18, reward: 500, armor: 7, size: 3, radius: 34, boss: true,
      spawn: { type: ['fire', 'soldier'], every: 3.5, count: 2 },
    },
  };
  C.ANT_ORDER = ['worker', 'fire', 'soldier', 'flyer', 'queen', 'empress'];

  C.POWERS = {
    tear: {
      name: 'Gözyaşı', info: 'Hedefe dokun: ilahi damla düşer, alandaki karıncaları ezer ve su birikintisi yavaşlatır.',
      cd: 16, unlock: 1, radius: 95, dmg: 85, fall: 0.85, puddle: 6, slow: 0.45, targeted: true,
    },
    bolt: {
      name: 'Şimşek', info: 'En güçlü karıncalara zincirleme yıldırım düşer ve onları sersemletir.',
      cd: 28, unlock: 4, chains: 7, dmg: 75, stun: 1.3,
    },
    shield: {
      name: 'Nur Kalkanı', info: 'Ekmek birkaç saniye dokunulmaz olur; yaklaşan karıncalar yanar ve geri itilir.',
      cd: 45, unlock: 8, dur: 7, radius: 130, dps: 30,
    },
  };
  C.POWER_ORDER = ['tear', 'bolt', 'shield'];

  C.DIFFICULTY = {
    easy: { name: 'Er', sub: 'Kolay', hp: 0.75, reward: 1.15, wheat: 200 },
    normal: { name: 'Çavuş', sub: 'Normal', hp: 1, reward: 1, wheat: 160 },
    hard: { name: 'Komutan', sub: 'Zor', hp: 1.2, reward: 0.92, wheat: 150 },
  };
  C.DIFF_ORDER = ['easy', 'normal', 'hard'];

  C.hpScale = (w) => 1 + 0.16 * (w - 1) + 0.009 * (w - 1) * (w - 1);
  C.rewardScale = (w) => 1 + 0.01 * (w - 1);
  C.waveBonus = (w) => 15 + 3 * w;

  C.unitStats = function (type, level) {
    const d = C.UNITS[type], L = level - 1, M = C.LEVEL_MULT;
    return {
      dmg: (d.dmg || 0) * M.dmg[L],
      dps: (d.dps || 0) * M.dmg[L],
      burnDps: (d.burnDps || 0) * M.dmg[L],
      range: d.range * M.range[L],
      rate: (d.rate || 0) * M.rate[L],
      splash: d.splash ? d.splash * (1 + 0.1 * L) : 0,
      cone: d.cone ? d.cone * (1 + 0.12 * L) : 0,
    };
  };

  GT.Config = C;
})(globalThis.GT = globalThis.GT || {});
