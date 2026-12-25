// Game controller: state machine, main loop, selection, saving, tutorial and event reactions.
(function (GT) {
  'use strict';

  const C = GT.Config;
  const U = GT.U;
  const A = GT.Audio;
  const Store = GT.Store;
  const UI = GT.UI;
  const STEP = 1 / 60;

  const PLACE_ERR = {
    edge: 'Saha dışına asker konmaz.',
    bread: 'Ekmeğin dibine asker konmaz.',
    nest: 'Yuvanın dibine asker konmaz.',
    crowded: 'Başka askere çok yakın.',
    wheat: 'Yeterli buğday yok.',
  };

  const Game = {
    state: 'menu', // menu | play | paused | over | won
    world: null,
    demo: null,
    renderer: null,
    speed: 1,
    sel: { shop: null, unit: null, power: null },
    ghost: null,
    pointer: null,
    settings: null,
    waveTotal: 0,
    tut: { tearUsed: false, stealT: 0, stealShown: false },
    seenCache: {},
    nextNests: null,
    nextNestsWave: -1,
    wakeLock: null,
    reducedMotion: false,

    init() {
      this.settings = Store.settings();
      A.sfxOn = this.settings.sfx;
      A.musicOn = this.settings.music;
      this.reducedMotion = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
      const canvas = document.getElementById('view');
      this.renderer = new GT.Renderer(canvas);
      this.demo = this.makeDemo();
      UI.init(this);
      GT.Input.init(this, canvas);

      window.addEventListener('resize', () => this.layout());
      if (window.visualViewport) window.visualViewport.addEventListener('resize', () => this.layout());
      if (window.ResizeObserver) {
        const ro = new ResizeObserver(() => this.layout());
        ro.observe(document.getElementById('hud'));
        ro.observe(document.getElementById('dock'));
      }
      document.addEventListener('visibilitychange', () => {
        if (document.hidden) {
          if (this.state === 'play') this.pause();
          A.suspend();
        } else {
          if (this.state !== 'paused') A.resume();
          if (this.state === 'play') this.requestWakeLock();
        }
      });
      // first touch anywhere unlocks audio (mobile autoplay rules)
      const unlock = () => { A.unlock(); A.startMusic(); };
      window.addEventListener('pointerdown', unlock, { passive: true });
      window.addEventListener('keydown', unlock);

      this.toMenu();
      this.last = performance.now();
      this.acc = 0;
      requestAnimationFrame((t) => this.frame(t));
    },

    makeDemo() {
      const d = new GT.World({ demo: true, seed: 7 });
      d.wave = 6;
      [['rifle', 250, 400], ['flamer', 455, 640], ['sniper', 360, 850], ['mortar', 560, 250], ['rifle', 205, 690], ['rifle', 500, 470]].forEach((u) => {
        d.units.push(d.makeUnit(u[0], u[1], u[2], 2));
      });
      return d;
    },

    // ---------------------------------------------------------------- layout
    layout() {
      const app = document.getElementById('app');
      const W = app.clientWidth, H = app.clientHeight;
      let top = 0, bottom = 0;
      if (this.state !== 'menu') {
        top = document.getElementById('hud').getBoundingClientRect().height;
        bottom = document.getElementById('dock').getBoundingClientRect().height;
      }
      document.documentElement.style.setProperty('--hud-h', top + 'px');
      document.documentElement.style.setProperty('--dock-h', bottom + 'px');
      const key = W + 'x' + H + ':' + top + ':' + bottom;
      if (key === this.layoutKey) return;
      this.layoutKey = key;
      this.renderer.resize(W, H, top, bottom);
    },

    // ---------------------------------------------------------------- state changes
    toMenu() {
      this.state = 'menu';
      this.world = null;
      this.renderer.resetCamera();
      this.clearSelection();
      this.releaseWakeLock();
      UI.updateMenu(Store.loadRun(), Store.best(), this.settings);
      UI.showScreen('scr-menu');
      UI.setHint(null);
      this.layout();
    },

    beginRun(world) {
      this.world = world;
      this.state = 'play';
      this.speed = 1;
      this.acc = 0;
      this.seenCache = {};
      this.nextNestsWave = -1;
      this.clearSelection();
      UI.last = {};
      UI.showScreen(null);
      UI.showUnitPanel(null);
      this.renderer.resetCamera();
      this.layout();
      A.unlock();
      A.startMusic();
      this.requestWakeLock();
      const next = world.wave + 1;
      UI.banner(C.DIFFICULTY[world.diffKey].name.toUpperCase() + ' · ' + C.DIFFICULTY[world.diffKey].sub.toUpperCase(), world.wave ? 'DALGA ' + next : 'HAZIRLAN');
    },

    newGame(fromOver) {
      Store.clearRun();
      const w = new GT.World({ difficulty: this.settings.diff });
      Store.saveRun(w.serialize());
      if (fromOver) UI.showScreen(null);
      this.beginRun(w);
    },

    continueGame() {
      const data = Store.loadRun();
      if (!data) { this.newGame(); return; }
      this.beginRun(GT.World.restore(data));
    },

    retry() {
      const data = Store.loadRun();
      if (!data) { this.newGame(true); return; }
      this.beginRun(GT.World.restore(data));
    },

    continueEndless() {
      if (!this.world) return;
      this.world.continueEndless();
      this.state = 'play';
      UI.showScreen(null);
      UI.banner('SONSUZ SAVAŞ', 'DALGA ' + (this.world.wave + 1));
    },

    pause() {
      if (this.state !== 'play') return;
      this.state = 'paused';
      this.clearSelection();
      const w = this.world;
      UI.el['pause-sub'].textContent = 'Dalga ' + Math.max(1, w.level) + ' · ' + C.DIFFICULTY[w.diffKey].name + ' · Ekmek ' + Math.ceil(w.bread.hp) + '/' + w.bread.max;
      UI.updateSoundLabels(this.settings);
      UI.showScreen('scr-pause');
    },

    resume() {
      if (this.state !== 'paused') return;
      this.state = 'play';
      this.last = performance.now();
      UI.showScreen(null);
      A.resume();
    },

    showHelp(on) {
      if (on) UI.showScreen('scr-help');
      else if (this.state === 'menu') UI.showScreen('scr-menu');
      else if (this.state === 'paused') UI.showScreen('scr-pause');
      else UI.showScreen(null);
    },

    setDifficulty(k) {
      if (!C.DIFFICULTY[k]) return;
      this.settings.diff = k;
      Store.saveSettings(this.settings);
      UI.updateMenu(Store.loadRun(), Store.best(), this.settings);
    },

    toggleSound() {
      const on = !(this.settings.sfx || this.settings.music);
      this.settings.sfx = on;
      this.settings.music = on;
      this.applySound();
    },
    toggleSfx() { this.settings.sfx = !this.settings.sfx; this.applySound(); },
    toggleMusic() { this.settings.music = !this.settings.music; this.applySound(); },
    applySound() {
      A.unlock();
      A.setSfx(this.settings.sfx);
      A.setMusic(this.settings.music);
      if (this.settings.music) A.startMusic();
      Store.saveSettings(this.settings);
      UI.updateSoundLabels(this.settings);
    },

    toggleSpeed() {
      this.speed = this.speed === 1 ? 2 : 1;
    },

    // ---------------------------------------------------------------- selection & actions
    clearSelection() {
      this.sel.shop = null;
      this.sel.power = null;
      this.ghost = null;
      this.pointer = null;
      if (this.sel.unit) { this.sel.unit = null; UI.showUnitPanel(null); }
    },

    selectShop(type) {
      if (this.state !== 'play') return;
      A.unlock();
      const was = this.sel.shop === type;
      this.clearSelection();
      if (!was) {
        this.sel.shop = type;
        if (this.world.wheat < C.UNITS[type].cost) UI.toast(C.UNITS[type].name + ' için ' + C.UNITS[type].cost + ' buğday gerekli.', true);
      }
    },

    selectUnit(u) {
      this.sel.shop = null;
      this.sel.power = null;
      this.ghost = null;
      this.sel.unit = u;
      UI.showUnitPanel(u);
    },

    updateGhost(p) {
      const type = this.sel.shop;
      this.ghost = { type, x: p.x, y: p.y, err: this.world.canPlace(type, p.x, p.y) };
    },

    tryPlace(p) {
      const type = this.sel.shop;
      const w = this.world;
      const err = w.canPlace(type, p.x, p.y);
      if (err === 'crowded') {
        // tapping right on a soldier while shopping opens that soldier instead
        const hit = w.units.find((u) => U.dist2(p.x, p.y, u.x, u.y) < 24 * 24);
        if (hit) { this.selectUnit(hit); return; }
      }
      if (err) {
        A.sfx.error();
        UI.toast(PLACE_ERR[err] || 'Buraya konamaz.', true);
        return;
      }
      w.placeUnit(type, p.x, p.y);
      this.vibrate(12);
      if (w.wheat < C.UNITS[type].cost) { this.sel.shop = null; this.ghost = null; }
    },

    tapAt(p) {
      const w = this.world;
      let best = null, bd = 36 * 36;
      for (const u of w.units) {
        const d = U.dist2(p.x, p.y, u.x, u.y);
        if (d < bd) { bd = d; best = u; }
      }
      if (best) { A.sfx.click(); this.selectUnit(best === this.sel.unit ? null : best); } else if (this.sel.unit) this.selectUnit(null);
    },

    upgradeSelected() {
      const u = this.sel.unit;
      if (!u) return;
      const cost = this.world.upgradeCost(u);
      if (cost == null) return;
      if (!this.world.upgradeUnit(u)) { A.sfx.error(); UI.toast('Geliştirmek için ' + cost + ' buğday gerekli.', true); return; }
      this.vibrate(15);
    },

    sellSelected() {
      const u = this.sel.unit;
      if (!u) return;
      this.world.sellUnit(u);
      this.selectUnit(null);
    },

    startWave() {
      if (this.state !== 'play' || this.world.phase !== 'break') return;
      A.unlock();
      this.world.startWave();
    },

    pressPower(k) {
      if (this.state !== 'play') return;
      A.unlock();
      const w = this.world;
      const P = C.POWERS[k];
      if (!w.powerUnlocked(k)) { A.sfx.error(); UI.toast(P.name + ' ' + P.unlock + '. dalgada açılır.', true); return; }
      if (w.phase !== 'wave') { A.sfx.error(); UI.toast('İlahi güçler saldırı sırasında kullanılır.', true); return; }
      if (w.powers[k].cd > 0) { A.sfx.error(); UI.toast(P.name + ' ' + Math.ceil(w.powers[k].cd) + ' sn sonra hazır.', true); return; }
      if (P.targeted) {
        const armed = this.sel.power === k;
        this.clearSelection();
        if (!armed) this.sel.power = k;
        return;
      }
      const ok = k === 'bolt' ? w.castBolt() : w.castShield();
      if (!ok) { A.sfx.error(); UI.toast('Vuracak karınca yok.', true); return; }
      this.vibrate(k === 'bolt' ? [20, 40, 30] : 25);
    },

    castTearAt(p) {
      if (this.world.castTear(p.x, p.y)) {
        this.tut.tearUsed = true;
        this.sel.power = null;
        this.pointer = null;
        setTimeout(() => this.vibrate(35), C.POWERS.tear.fall * 1000 / this.speed);
      } else {
        A.sfx.error();
        this.sel.power = null;
      }
    },

    vibrate(p) {
      if (!this.settings.sfx) return;
      try { if (navigator.vibrate) navigator.vibrate(p); } catch (e) { /* ignore */ }
    },

    async requestWakeLock() {
      try {
        if ('wakeLock' in navigator && !this.wakeLock) {
          this.wakeLock = await navigator.wakeLock.request('screen');
          this.wakeLock.addEventListener('release', () => { this.wakeLock = null; });
        }
      } catch (e) { this.wakeLock = null; }
    },
    releaseWakeLock() {
      try { if (this.wakeLock) this.wakeLock.release(); } catch (e) { /* ignore */ }
      this.wakeLock = null;
    },

    // Ant types that appeared in waves 1..upTo of this run
    seenTypes(upTo) {
      if (this.seenCache[upTo]) return this.seenCache[upTo];
      const s = new Set();
      for (let w = 1; w <= upTo; w++) {
        const spec = GT.Waves.build(w, this.world.seed);
        for (const t in spec.counts) s.add(t);
        for (const t in spec.counts) if (C.ANTS[t].spawn) [].concat(C.ANTS[t].spawn.type).forEach((x) => s.add(x));
      }
      this.seenCache[upTo] = s;
      return s;
    },

    // ---------------------------------------------------------------- world events
    onEvents(events) {
      const w = this.world;
      for (const ev of events) {
        switch (ev.e) {
          case 'waveStart': {
            const spec = GT.Waves.build(ev.wave, w.seed);
            this.waveTotal = spec.list.length;
            const seen = this.seenTypes(ev.wave - 1);
            const fresh = ev.wave > 1 ? C.ANT_ORDER.filter((t) => spec.counts[t] && !seen.has(t)) : [];
            const kicker = spec.boss ? 'BOSS GELİYOR' : fresh.length ? 'YENİ: ' + C.ANTS[fresh[0]].name.toUpperCase() : 'SALDIRI';
            UI.banner(kicker, 'DALGA ' + ev.wave, spec.boss ? 'is-boss' : '');
            if (ev.bonus > 0) UI.toast('Erken başlama: +' + ev.bonus + ' buğday');
            if (this.sel.power) this.sel.power = null;
            break;
          }
          case 'waveClear':
            UI.banner('+' + ev.bonus + ' BUĞDAY', 'TEMİZ!', 'is-good');
            GT.Audio.sfx.coin();
            Store.recordBest(w.diffKey, ev.wave);
            if (ev.wave >= 3 && !this.settings.tutorialDone) { this.settings.tutorialDone = true; Store.saveSettings(this.settings); }
            break;
          case 'checkpoint':
            Store.saveRun(w.serialize());
            break;
          case 'unlock':
            UI.toast('Yeni ilahi güç: ' + C.POWERS[ev.power].name + ' — ' + C.POWERS[ev.power].info);
            break;
          case 'newNest':
            if (ev.nest > 0) setTimeout(() => { if (this.state === 'play') UI.toast('Yeni karınca yuvası açıldı. Kırmızı halkaya dikkat!'); }, 2600);
            break;
          case 'boss':
            this.vibrate([40, 60, 40]);
            break;
          case 'bite':
            UI.breadHit();
            this.vibrate(ev.boss ? 40 : 12);
            break;
          case 'steal':
            if (!this.tut.stealShown && !this.settings.tutorialDone) { this.tut.stealShown = true; this.tut.stealT = 5; }
            break;
          case 'lose':
            this.state = 'over';
            this.clearSelection();
            this.vibrate([80, 60, 160]);
            setTimeout(() => {
              if (this.state !== 'over') return;
              UI.fillStats(UI.el['over-stats'], w);
              UI.el['o-retry'].innerHTML = 'TEKRAR DENE<small>Dalga ' + w.wave + ' başından</small>';
              UI.showScreen('scr-over');
            }, 1500);
            break;
          case 'win':
            this.state = 'won';
            this.clearSelection();
            Store.recordBest(w.diffKey, w.wave);
            Store.saveRun(Object.assign(w.serialize(), { endless: true }));
            setTimeout(() => {
              if (this.state !== 'won') return;
              UI.fillStats(UI.el['win-stats'], w);
              UI.showScreen('scr-win');
            }, 1800);
            break;
          default: break;
        }
      }
    },

    // ---------------------------------------------------------------- hints
    hint(w) {
      if (this.sel.power === 'tear') return '<b>Hedefe dokun.</b> İlahi damla oraya düşer.';
      if (this.sel.shop) {
        const d = C.UNITS[this.sel.shop];
        return '<b>' + d.name + '</b> · ' + d.role + '. Sahaya dokun.';
      }
      if (this.sel.unit) return null;
      if (!this.settings.tutorialDone) {
        if (w.phase === 'break' && w.wave === 0) {
          if (!w.units.length) return 'Alttan bir <b>asker</b> seç, sonra sahada kırmızı halkalı yuvanın yoluna koy.';
          if (w.wheat >= C.UNITS.rifle.cost) return 'Buğdayın yettikçe <b>asker ekle</b>. Hazır olunca kırmızı <b>DALGA</b> düğmesine bas.';
          return 'Hazır olunca kırmızı <b>DALGA</b> düğmesine bas.';
        }
        if (this.tut.stealT > 0) return 'Karınca kırıntı çaldı! <b>Yuvasına varmadan vur</b>, kırıntı ekmeğe geri döner.';
        if (w.phase === 'wave' && !this.tut.tearUsed && w.powers.tear.cd <= 0 && w.ants.length >= 4) return '<b>Gözyaşı</b> hazır: damlaya bas, sonra karıncaların üstüne dokun.';
      }
      if (w.phase === 'break' && w.wave > 0) {
        const spec = w.nextSpec();
        const seen = this.seenTypes(spec.wave - 1);
        const fresh = C.ANT_ORDER.find((t) => spec.counts[t] && !seen.has(t));
        if (fresh) return '<b>Yeni düşman: ' + C.ANTS[fresh].name + '.</b> ' + C.ANTS[fresh].info;
      }
      return null;
    },

    // ---------------------------------------------------------------- loop
    frame(now) {
      requestAnimationFrame((t) => this.frame(t));
      let dt = (now - this.last) / 1000;
      this.last = now;
      if (!(dt > 0)) dt = 0;
      if (dt > 0.1) dt = 0.1;

      const menu = this.state === 'menu';
      const w = menu ? this.demo : this.world;
      if (!w) return;
      const running = menu || this.state === 'play';
      if (running) {
        this.acc += dt * (menu ? 1 : this.speed);
        let n = 0;
        while (this.acc >= STEP && n < 10) { w.update(STEP); this.acc -= STEP; n++; }
        if (n >= 10) this.acc = 0;
      }

      const events = w.drainEvents();
      if (events.length) {
        this.renderer.handle(events, w);
        if (!menu) { A.handle(events); this.onEvents(events); }
      }
      if (!menu) {
        if (this.tut.stealT > 0) this.tut.stealT -= dt;
        if (this.state === 'play' && w.units.some((u) => u.firing)) A.flameTick();
        if (this.sel.unit && w.units.indexOf(this.sel.unit) < 0) this.selectUnit(null);
      }
      A.intensity = !menu && this.state === 'play' && w.phase === 'wave' ? 1 : 0;

      if (!menu && w.phase === 'break') {
        if (this.nextNestsWave !== w.wave) {
          this.nextNestsWave = w.wave;
          this.nextNests = new Set(w.nextSpec().list.map((s) => s.nest));
        }
      }
      const frozen = this.state === 'paused';
      this.renderer.render(w, frozen ? 0 : dt, {
        ghost: this.ghost,
        selected: this.sel.unit,
        targeting: this.sel.power === 'tear',
        pointer: this.pointer,
        nextNests: !menu && w.phase === 'break' ? this.nextNests : null,
        reducedMotion: this.reducedMotion,
      });

      UI.tick(dt);
      if (!menu) {
        UI.update(w, this);
        UI.setHint(this.state === 'play' ? this.hint(w) : null);
      }
    },
  };

  GT.Game = Game;

  // Boot. Inside a Claude artifact viewer, keep the run across live republishes.
  function start(data) {
    Game.init();
    if (data && data.save && data.save.v === 1) {
      try {
        Game.beginRun(GT.World.restore(data.save));
        Game.pause();
      } catch (e) { Game.toMenu(); }
    }
  }

  function registerServiceWorker() {
    const hasManifest = document.querySelector('link[rel="manifest"]');
    if (!hasManifest || !('serviceWorker' in navigator) || !/^https?:$/.test(location.protocol)) return;
    if (window.top !== window.self) return;
    navigator.serviceWorker.register('sw.js').catch(() => { /* offline support is optional */ });
  }

  const hot = window.claude && window.claude.hot;
  try {
    if (hot && typeof hot.snapshot === 'function') {
      hot.snapshot(() => ({ save: Game.world && Game.state !== 'menu' && Game.state !== 'over' ? Game.world.serialize() : null }));
    }
  } catch (e) { /* ignore */ }
  const boot = () => {
    if (hot && typeof hot.ready === 'function') hot.ready(start);
    else start((hot && hot.data) || {});
    registerServiceWorker();
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})(globalThis.GT = globalThis.GT || {});
