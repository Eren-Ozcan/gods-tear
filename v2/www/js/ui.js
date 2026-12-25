// DOM layer: HUD, dock (shop, powers, wave call, unit panel), screens, toasts, banners, hints.
(function (GT) {
  'use strict';

  const C = GT.Config;
  const S = GT.Sprites;
  const $ = (id) => document.getElementById(id);

  const SCREENS = ['scr-menu', 'scr-pause', 'scr-over', 'scr-win', 'scr-help'];

  const UI = {
    el: {},
    last: {},
    antIcons: {},
    game: null,
    toastT: 0,
    bannerT: 0,
    sellConfirmT: 0,
    confirmTimers: {},

    init(game) {
      this.game = game;
      const ids = [
        'app', 'hud', 'dock', 'hud-wave', 'hud-wave-max', 'hud-bread', 'bread-fill', 'hud-hp', 'hud-wheat', 'hud-wheat-n',
        'btn-speed', 'btn-pause', 'toast', 'banner', 'banner-kicker', 'banner-title', 'hint',
        'btn-wave', 'wc-kicker', 'wc-num', 'wc-intel', 'wc-timer', 'wave-status', 'ws-title', 'ws-left', 'ws-fill',
        'shop', 'unitpanel', 'up-icon', 'up-name', 'up-rank', 'up-stats', 'up-upgrade', 'up-upgrade-cost', 'up-sell', 'up-sell-value', 'up-close',
        'm-continue', 'm-continue-sub', 'm-new', 'm-help', 'm-sound', 'm-best',
        'pause-sub', 'p-resume', 'p-sfx', 'p-music', 'p-restart', 'p-menu',
        'over-stats', 'o-retry', 'o-new', 'o-menu', 'win-stats', 'w-endless', 'w-menu',
        'help-units', 'help-ants', 'help-powers', 'h-close', 'z-in', 'z-out', 'z-fit',
      ];
      for (const id of ids) this.el[id] = $(id);
      this.powerBtns = Array.from(document.querySelectorAll('.power'));
      this.diffBtns = Array.from(document.querySelectorAll('.diff-opt'));
      this.buildShop();
      this.buildHelp();
      this.bind();
    },

    antIcon(type, px) {
      const key = type + px;
      if (!this.antIcons[key]) this.antIcons[key] = S.antIcon(type, px);
      const src = this.antIcons[key];
      const cv = document.createElement('canvas');
      cv.width = src.width;
      cv.height = src.height;
      cv.getContext('2d').drawImage(src, 0, 0);
      return cv;
    },

    buildShop() {
      const shop = this.el.shop;
      shop.textContent = '';
      this.cards = {};
      C.UNIT_ORDER.forEach((type, i) => {
        const d = C.UNITS[type];
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'card';
        b.dataset.unit = type;
        b.setAttribute('aria-label', d.name + ', ' + d.cost + ' buğday. ' + d.role);
        b.title = d.name + ' (' + (i + 1) + ')';
        b.appendChild(S.unitIcon(type, 38));
        const n = document.createElement('span');
        n.className = 'card-name';
        n.textContent = d.name;
        const c = document.createElement('span');
        c.className = 'card-cost';
        c.innerHTML = '<svg class="ico"><use href="#i-wheat"/></svg>' + d.cost;
        b.append(n, c);
        b.addEventListener('click', () => this.game.selectShop(type));
        shop.appendChild(b);
        this.cards[type] = b;
      });
    },

    buildHelp() {
      const units = this.el['help-units'];
      C.UNIT_ORDER.forEach((type) => {
        const d = C.UNITS[type];
        const li = document.createElement('li');
        li.appendChild(S.unitIcon(type, 40));
        const t = document.createElement('span');
        t.innerHTML = '<b>' + d.name + '</b> · ' + d.cost + ' buğday. ' + d.info;
        li.appendChild(t);
        units.appendChild(li);
      });
      const ants = this.el['help-ants'];
      C.ANT_ORDER.forEach((type) => {
        const d = C.ANTS[type];
        const li = document.createElement('li');
        li.appendChild(this.antIcon(type, 40));
        const t = document.createElement('span');
        t.innerHTML = '<b>' + d.name + '</b> · ' + d.info;
        li.appendChild(t);
        ants.appendChild(li);
      });
      const pw = this.el['help-powers'];
      const icons = { tear: ['#i-tear', 'var(--tear)'], bolt: ['#i-bolt', '#d9a400'], shield: ['#i-shield', '#c7931c'] };
      C.POWER_ORDER.forEach((k) => {
        const d = C.POWERS[k];
        const li = document.createElement('li');
        li.innerHTML = '<span class="mi" style="color:' + icons[k][1] + '"><svg class="ico"><use href="' + icons[k][0] + '"/></svg></span>' +
          '<span><b>' + d.name + '</b> · ' + d.info + (d.unlock > 1 ? ' <i>(' + d.unlock + '. dalgada açılır)</i>' : '') + '</span>';
        pw.appendChild(li);
      });
    },

    bind() {
      const g = this.game;
      const E = this.el;
      const click = (el, fn) => el.addEventListener('click', (e) => { GT.Audio.unlock(); GT.Audio.sfx.click(); fn(e); });
      click(E['btn-wave'], () => g.startWave());
      click(E['btn-pause'], () => g.pause());
      click(E['btn-speed'], () => g.toggleSpeed());
      click(E['z-in'], () => g.renderer.zoomCenter(1.25));
      click(E['z-out'], () => g.renderer.zoomCenter(0.8));
      click(E['z-fit'], () => g.renderer.resetCamera());
      this.powerBtns.forEach((b) => click(b, () => g.pressPower(b.dataset.power)));
      click(E['up-close'], () => g.selectUnit(null));
      click(E['up-upgrade'], () => g.upgradeSelected());
      click(E['up-sell'], () => {
        if (this.sellConfirmT > 0) { this.sellConfirmT = 0; g.sellSelected(); return; }
        this.sellConfirmT = 2.5;
      });
      click(E['m-continue'], () => g.continueGame());
      click(E['m-new'], () => this.confirmThen(E['m-new'], 'KAYIT SİLİNECEK · TEKRAR BAS', () => !!GT.Store.loadRun(), () => g.newGame()));
      click(E['m-help'], () => g.showHelp(true));
      click(E['h-close'], () => g.showHelp(false));
      click(E['m-sound'], () => g.toggleSound());
      this.diffBtns.forEach((b) => click(b, () => g.setDifficulty(b.dataset.diff)));
      click(E['p-resume'], () => g.resume());
      click(E['p-sfx'], () => g.toggleSfx());
      click(E['p-music'], () => g.toggleMusic());
      click(E['p-restart'], () => this.confirmThen(E['p-restart'], 'EMİN MİSİN? TEKRAR BAS', () => true, () => g.retry()));
      click(E['p-menu'], () => g.toMenu());
      click(E['o-retry'], () => g.retry());
      click(E['o-new'], () => g.newGame(true));
      click(E['o-menu'], () => g.toMenu());
      click(E['w-endless'], () => g.continueEndless());
      click(E['w-menu'], () => g.toMenu());
    },

    // Two-tap confirm built into the button itself (no browser dialogs)
    confirmThen(btn, label, needed, action) {
      if (!needed() || btn.classList.contains('is-confirm')) {
        this.resetConfirm(btn);
        action();
        return;
      }
      btn.dataset.label = btn.textContent;
      btn.textContent = label;
      btn.classList.add('is-confirm');
      clearTimeout(this.confirmTimers[btn.id]);
      this.confirmTimers[btn.id] = setTimeout(() => this.resetConfirm(btn), 3000);
    },
    resetConfirm(btn) {
      clearTimeout(this.confirmTimers[btn.id]);
      if (btn.classList.contains('is-confirm')) {
        btn.textContent = btn.dataset.label;
        btn.classList.remove('is-confirm');
      }
    },

    // ---------------------------------------------------------------- screens
    showScreen(id) {
      for (const s of SCREENS) $(s).hidden = s !== id;
      this.el.app.classList.toggle('is-menu', id === 'scr-menu' || (id === 'scr-help' && this.game.state === 'menu'));
      if (id) {
        const first = $(id).querySelector('button:not([hidden])');
        if (first && !matchMedia('(pointer: coarse)').matches) first.focus({ preventScroll: true });
      }
    },

    updateMenu(save, best, settings) {
      const E = this.el;
      E['m-continue'].hidden = !save;
      if (save) {
        const d = C.DIFFICULTY[save.diff] || C.DIFFICULTY.normal;
        E['m-continue-sub'].textContent = 'Dalga ' + (save.wave + 1) + ' · ' + d.name;
      }
      E['m-new'].className = 'btn ' + (save ? 'btn-ghost' : 'btn-primary');
      this.resetConfirm(E['m-new']);
      this.diffBtns.forEach((b) => b.setAttribute('aria-checked', String(b.dataset.diff === settings.diff)));
      const parts = C.DIFF_ORDER.filter((k) => best[k]).map((k) => C.DIFFICULTY[k].name + ': ' + (best[k] >= C.FINAL_WAVE ? 'Dalga ' + best[k] + ' ✓' : 'Dalga ' + best[k]));
      E['m-best'].textContent = parts.length ? 'Rekor · ' + parts.join(' · ') : '';
      E['m-sound'].textContent = settings.sfx || settings.music ? 'SES AÇIK' : 'SES KAPALI';
    },

    updateSoundLabels(settings) {
      this.el['p-sfx'].textContent = settings.sfx ? 'EFEKT AÇIK' : 'EFEKT KAPALI';
      this.el['p-music'].textContent = settings.music ? 'MÜZİK AÇIK' : 'MÜZİK KAPALI';
      this.el['m-sound'].textContent = settings.sfx || settings.music ? 'SES AÇIK' : 'SES KAPALI';
    },

    fillStats(dl, w) {
      const rows = [
        ['DALGA', w.phase === 'won' ? w.wave : Math.max(0, w.wave)],
        ['EZİLEN KARINCA', w.stats.kills],
        ['KURTARILAN KIRINTI', w.stats.recovered],
        ['ÇALINAN KIRINTI', w.stats.stolen],
      ];
      dl.innerHTML = rows.map((r) => '<div><dt>' + r[0] + '</dt><dd>' + r[1] + '</dd></div>').join('');
    },

    // ---------------------------------------------------------------- messages
    toast(msg, bad) {
      const t = this.el.toast;
      t.textContent = msg;
      t.classList.toggle('is-bad', !!bad);
      t.hidden = false;
      t.style.animation = 'none';
      void t.offsetWidth;
      t.style.animation = '';
      this.toastT = 2.4;
    },

    banner(kicker, title, cls) {
      const b = this.el.banner;
      this.el['banner-kicker'].textContent = kicker;
      this.el['banner-kicker'].hidden = !kicker;
      this.el['banner-title'].textContent = title;
      b.className = 'banner' + (cls ? ' ' + cls : '');
      b.hidden = false;
      b.style.animation = 'none';
      void b.offsetWidth;
      b.style.animation = '';
      this.bannerT = 2.2;
    },

    setHint(html) {
      const h = this.el.hint;
      if (!html) { if (!h.hidden) h.hidden = true; this.last.hint = null; return; }
      if (this.last.hint !== html) { h.innerHTML = html; this.last.hint = html; }
      if (h.hidden) h.hidden = false;
    },

    tick(dt) {
      if (this.toastT > 0) { this.toastT -= dt; if (this.toastT <= 0) this.el.toast.hidden = true; }
      if (this.bannerT > 0) { this.bannerT -= dt; if (this.bannerT <= 0) this.el.banner.hidden = true; }
      if (this.sellConfirmT > 0) this.sellConfirmT -= dt;
    },

    breadHit() {
      const b = this.el['hud-bread'];
      b.classList.remove('is-hit');
      void b.offsetWidth;
      b.classList.add('is-hit');
    },

    // ---------------------------------------------------------------- per-frame HUD
    setText(key, el, value) {
      if (this.last[key] !== value) { this.last[key] = value; el.textContent = value; }
    },
    setClass(key, el, cls, on) {
      const k = key + cls;
      if (this.last[k] !== on) { this.last[k] = on; el.classList.toggle(cls, on); }
    },

    update(w, g) {
      const E = this.el;
      this.setText('wave', E['hud-wave'], String(Math.max(1, w.level)));
      this.setText('wmax', E['hud-wave-max'], w.endless ? '∞' : '/' + C.FINAL_WAVE);

      const hpF = w.bread.hp / w.bread.max;
      this.setText('hp', E['hud-hp'], String(Math.ceil(w.bread.hp)));
      const width = Math.round(hpF * 1000) / 10 + '%';
      if (this.last.hpw !== width) { this.last.hpw = width; E['bread-fill'].style.width = width; }
      this.setClass('bread', E['hud-bread'], 'is-low', hpF < 0.3);
      this.setClass('bread', E['hud-bread'], 'is-shield', w.bread.shield > 0);

      if (this.last.wheatN !== w.wheat) {
        if (this.last.wheatN != null && w.wheat > this.last.wheatN) {
          E['hud-wheat'].classList.remove('is-bump');
          void E['hud-wheat'].offsetWidth;
          E['hud-wheat'].classList.add('is-bump');
        }
        this.last.wheatN = w.wheat;
        E['hud-wheat-n'].textContent = w.wheat;
      }
      this.setText('speed', E['btn-speed'], g.speed + '×');
      const z = g.renderer.zoom;
      if (this.last.zoom !== z) {
        this.last.zoom = z;
        E['z-in'].disabled = z >= 2.999;
        E['z-out'].disabled = z <= 1.001;
        E['z-fit'].disabled = z <= 1.001;
      }
      this.setClass('speed', E['btn-speed'], 'is-on', g.speed > 1);

      for (const type of C.UNIT_ORDER) {
        const card = this.cards[type];
        this.setClass('card' + type, card, 'is-poor', w.wheat < C.UNITS[type].cost);
        this.setClass('card' + type, card, 'is-selected', g.sel.shop === type);
      }

      for (const b of this.powerBtns) {
        const k = b.dataset.power;
        const P = C.POWERS[k];
        const locked = !w.powerUnlocked(k);
        const cd = Math.max(0, w.powers[k].cd);
        const p = locked ? 0 : Math.round((cd / P.cd) * 100);
        if (this.last['pp' + k] !== p) { this.last['pp' + k] = p; b.style.setProperty('--p', p); }
        this.setClass('pw' + k, b, 'is-locked', locked);
        this.setClass('pw' + k, b, 'is-ready', !locked && cd <= 0 && w.phase === 'wave');
        this.setClass('pw' + k, b, 'is-armed', g.sel.power === k);
        if (locked) this.setText('pl' + k, b.querySelector('.power-lock b'), P.unlock + '. DALGA');
      }

      this.updateWaveCall(w, g);
      if (g.sel.unit) this.updateUnitPanel(w, g.sel.unit);
    },

    updateWaveCall(w, g) {
      const E = this.el;
      const brk = w.phase === 'break';
      if (this.last.wcBreak !== brk) {
        this.last.wcBreak = brk;
        E['btn-wave'].hidden = !brk;
        E['wave-status'].hidden = brk;
      }
      if (brk) {
        const spec = w.nextSpec();
        this.setText('wcnum', E['wc-num'], String(spec.wave));
        this.setText('wckick', E['wc-kicker'], spec.boss ? 'BOSS' : w.wave === 0 ? 'İLK SALDIRI' : 'SIRADAKİ');
        this.setText('wctimer', E['wc-timer'], w.breakTimer > 0 ? Math.ceil(w.breakTimer) + ' sn' : '');
        this.setClass('wc', E['btn-wave'], 'is-urgent', w.breakTimer < 0 && w.units.length > 0);
        if (this.last.intelWave !== spec.wave) {
          this.last.intelWave = spec.wave;
          const seen = g.seenTypes(spec.wave - 1);
          const box = E['wc-intel'];
          box.textContent = '';
          const types = C.ANT_ORDER.filter((t) => spec.counts[t]);
          const narrow = window.innerWidth < 400;
          types.slice(0, narrow ? 3 : 5).forEach((t) => {
            const chip = document.createElement('span');
            chip.className = 'chip' + (seen.has(t) || spec.wave === 1 ? '' : ' is-new');
            chip.appendChild(this.antIcon(t, 20));
            chip.appendChild(document.createTextNode(spec.counts[t]));
            box.appendChild(chip);
          });
        }
      } else {
        const left = w.spawnQueue.length + w.ants.length;
        const total = Math.max(g.waveTotal, left, 1);
        this.setText('wstitle', E['ws-title'], 'DALGA ' + w.wave);
        this.setText('wsleft', E['ws-left'], left + ' karınca');
        const pct = Math.round((1 - left / total) * 100) + '%';
        if (this.last.wsf !== pct) { this.last.wsf = pct; E['ws-fill'].style.width = pct; }
        this.setClass('ws', E['wave-status'], 'is-boss', w.ants.some((a) => a.boss));
      }
    },

    // ---------------------------------------------------------------- unit panel
    showUnitPanel(u) {
      const E = this.el;
      E.shop.hidden = !!u;
      E.unitpanel.hidden = !u;
      this.sellConfirmT = 0;
      this.last.upKey = null;
      if (u) {
        E['up-icon'].textContent = '';
        E['up-icon'].appendChild(S.unitIcon(u.type, 46));
        E['up-name'].textContent = C.UNITS[u.type].name;
      }
    },

    updateUnitPanel(w, u) {
      const E = this.el;
      const cost = w.upgradeCost(u);
      const key = u.id + ':' + u.level + ':' + (cost != null && w.wheat >= cost) + ':' + (this.sellConfirmT > 0);
      if (this.last.upKey === key) return;
      this.last.upKey = key;
      E['up-rank'].textContent = '★'.repeat(u.level) + '☆'.repeat(3 - u.level);
      const cur = C.unitStats(u.type, u.level);
      const nxt = u.level < 3 ? C.unitStats(u.type, u.level + 1) : null;
      const d = C.UNITS[u.type];
      const r = (v) => (v >= 10 ? Math.round(v) : Math.round(v * 10) / 10);
      const stat = (label, a, b) => label + ' ' + r(a) + (b != null ? ' → <b>' + r(b) + '</b>' : '');
      let s;
      if (d.kind === 'flame') s = stat('Alev', cur.dps, nxt && nxt.dps) + ' · ' + stat('Menzil', cur.range, nxt && nxt.range);
      else if (d.kind === 'shell') s = stat('Hasar', cur.dmg, nxt && nxt.dmg) + ' · ' + stat('Alan', cur.splash, nxt && nxt.splash);
      else s = stat('Hasar', cur.dmg, nxt && nxt.dmg) + ' · ' + stat('Menzil', cur.range, nxt && nxt.range);
      if (!nxt) s += ' · <b>MAKS.</b>';
      E['up-stats'].innerHTML = s;
      E['up-upgrade'].disabled = cost == null;
      E['up-upgrade'].style.opacity = cost != null && w.wheat < cost ? '0.6' : '';
      E['up-upgrade-cost'].textContent = cost == null ? '—' : cost;
      E['up-sell-value'].textContent = w.sellValue(u);
      E['up-sell'].classList.toggle('is-confirm', this.sellConfirmT > 0);
      E['up-sell'].firstElementChild.textContent = this.sellConfirmT > 0 ? 'EMİN?' : 'SAT';
    },
  };

  GT.UI = UI;
})(globalThis.GT = globalThis.GT || {});
