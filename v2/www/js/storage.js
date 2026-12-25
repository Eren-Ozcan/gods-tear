// localStorage wrapper. Every access is guarded: private mode / blocked storage must not break the game.
(function (GT) {
  'use strict';

  const KEY = { settings: 'gt.settings.v1', save: 'gt.save.v1', best: 'gt.best.v1' };

  function read(k, fallback) {
    try {
      const v = localStorage.getItem(k);
      return v ? JSON.parse(v) : fallback;
    } catch (e) { return fallback; }
  }
  function write(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* ignore */ } }
  function remove(k) { try { localStorage.removeItem(k); } catch (e) { /* ignore */ } }

  GT.Store = {
    settings() {
      return Object.assign({ sfx: true, music: true, diff: 'normal', tutorialDone: false }, read(KEY.settings, {}));
    },
    saveSettings(s) { write(KEY.settings, s); },
    loadRun() {
      const r = read(KEY.save, null);
      return r && r.v === 1 && Array.isArray(r.units) ? r : null;
    },
    saveRun(data) { write(KEY.save, data); },
    clearRun() { remove(KEY.save); },
    best() { return read(KEY.best, {}) || {}; },
    recordBest(diff, wave) {
      const b = read(KEY.best, {}) || {};
      if (!b[diff] || wave > b[diff]) { b[diff] = wave; write(KEY.best, b); return true; }
      return false;
    },
  };
})(globalThis.GT = globalThis.GT || {});
