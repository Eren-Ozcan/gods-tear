// Synthesized sound effects and a small march loop. No audio files needed.
(function (GT) {
  'use strict';

  const A = {
    ctx: null,
    master: null,
    sfxBus: null,
    musicBus: null,
    noiseBuf: null,
    sfxOn: true,
    musicOn: true,
    intensity: 0,
    last: {},
    voices: 0,
    seq: null,
  };

  A.unlock = function () {
    try {
      if (!A.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        A.ctx = new AC();
        A.master = A.ctx.createGain();
        A.master.gain.value = 0.9;
        const comp = A.ctx.createDynamicsCompressor();
        comp.threshold.value = -14;
        comp.ratio.value = 6;
        A.master.connect(comp);
        comp.connect(A.ctx.destination);
        A.sfxBus = A.ctx.createGain();
        A.sfxBus.gain.value = A.sfxOn ? 0.8 : 0;
        A.sfxBus.connect(A.master);
        A.musicBus = A.ctx.createGain();
        A.musicBus.gain.value = A.musicOn ? 0.32 : 0;
        A.musicBus.connect(A.master);
        const len = A.ctx.sampleRate;
        A.noiseBuf = A.ctx.createBuffer(1, len, A.ctx.sampleRate);
        const d = A.noiseBuf.getChannelData(0);
        for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      }
      if (A.ctx.state === 'suspended') A.ctx.resume();
    } catch (e) { /* audio is optional */ }
  };

  A.setSfx = function (on) {
    A.sfxOn = on;
    if (A.sfxBus) A.sfxBus.gain.setTargetAtTime(on ? 0.8 : 0, A.ctx.currentTime, 0.05);
  };
  A.setMusic = function (on) {
    A.musicOn = on;
    if (A.musicBus) A.musicBus.gain.setTargetAtTime(on ? 0.32 : 0, A.ctx.currentTime, 0.1);
  };
  A.suspend = function () { try { if (A.ctx && A.ctx.state === 'running') A.ctx.suspend(); } catch (e) { /* ignore */ } };
  A.resume = function () { try { if (A.ctx && A.ctx.state === 'suspended') A.ctx.resume(); } catch (e) { /* ignore */ } };

  function ready(name, gap) {
    if (!A.ctx || !A.sfxOn || A.ctx.state !== 'running') return false;
    const now = A.ctx.currentTime;
    if (gap && A.last[name] && now - A.last[name] < gap) return false;
    if (A.voices > 28) return false;
    A.last[name] = now;
    return true;
  }

  function track(node, dur) {
    A.voices++;
    setTimeout(() => { A.voices--; }, (dur + 0.05) * 1000);
    return node;
  }

  function tone(o) {
    const c = A.ctx, t = c.currentTime + (o.delay || 0);
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = o.type || 'sine';
    osc.frequency.setValueAtTime(o.f0, t);
    if (o.f1) osc.frequency.exponentialRampToValueAtTime(Math.max(1, o.f1), t + o.dur);
    const at = o.attack || 0.005;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(o.gain, t + at);
    g.gain.exponentialRampToValueAtTime(0.0001, t + o.dur);
    let out = g;
    if (o.lp) {
      const f = c.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = o.lp;
      g.connect(f);
      out = f;
    }
    osc.connect(g);
    out.connect(o.bus || A.sfxBus);
    osc.start(t);
    osc.stop(t + o.dur + 0.02);
    track(osc, o.dur + (o.delay || 0));
  }

  function noise(o) {
    const c = A.ctx, t = c.currentTime + (o.delay || 0);
    const src = c.createBufferSource();
    src.buffer = A.noiseBuf;
    src.loop = true;
    const f = c.createBiquadFilter();
    f.type = o.filter || 'bandpass';
    f.frequency.setValueAtTime(o.freq || 1000, t);
    if (o.freqEnd) f.frequency.exponentialRampToValueAtTime(o.freqEnd, t + o.dur);
    f.Q.value = o.q || 1;
    const g = c.createGain();
    const at = o.attack || 0.003;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(o.gain, t + at);
    g.gain.exponentialRampToValueAtTime(0.0001, t + o.dur);
    src.connect(f);
    f.connect(g);
    g.connect(o.bus || A.sfxBus);
    src.start(t, Math.random() * 0.5);
    src.stop(t + o.dur + 0.02);
    track(src, o.dur + (o.delay || 0));
  }

  const SFX = {
    rifle() {
      if (!ready('rifle', 0.045)) return;
      noise({ filter: 'bandpass', freq: 1900, q: 0.8, dur: 0.07, gain: 0.22 });
      tone({ type: 'square', f0: 190, f1: 80, dur: 0.05, gain: 0.04 });
    },
    sniper() {
      if (!ready('sniper', 0.06)) return;
      noise({ filter: 'highpass', freq: 900, dur: 0.16, gain: 0.35 });
      tone({ type: 'sawtooth', f0: 420, f1: 55, dur: 0.18, gain: 0.08, lp: 1800 });
    },
    flame() {
      if (!ready('flame', 0.11)) return;
      noise({ filter: 'bandpass', freq: 650, freqEnd: 900, q: 0.6, dur: 0.16, gain: 0.1, attack: 0.03 });
    },
    launch() {
      if (!ready('launch', 0.05)) return;
      tone({ type: 'sine', f0: 140, f1: 45, dur: 0.2, gain: 0.45 });
      noise({ filter: 'lowpass', freq: 700, dur: 0.1, gain: 0.2 });
    },
    boom() {
      if (!ready('boom', 0.05)) return;
      noise({ filter: 'lowpass', freq: 1100, freqEnd: 120, dur: 0.5, gain: 0.5 });
      tone({ type: 'sine', f0: 85, f1: 35, dur: 0.4, gain: 0.45 });
    },
    squish(big) {
      if (!ready('squish', 0.03)) return;
      tone({ type: 'triangle', f0: big ? 380 : 620 + Math.random() * 200, f1: big ? 90 : 180, dur: big ? 0.2 : 0.07, gain: big ? 0.2 : 0.08 });
      noise({ filter: 'bandpass', freq: 3000, dur: 0.03, gain: 0.08 });
    },
    bite() {
      if (!ready('bite', 0.08)) return;
      noise({ filter: 'bandpass', freq: 2600, q: 2, dur: 0.05, gain: 0.25 });
      noise({ filter: 'bandpass', freq: 2100, q: 2, dur: 0.05, gain: 0.2, delay: 0.07 });
    },
    steal() {
      if (!ready('steal', 0.12)) return;
      tone({ type: 'square', f0: 330, f1: 150, dur: 0.24, gain: 0.05, lp: 1400 });
    },
    recover() {
      if (!ready('recover', 0.05)) return;
      tone({ type: 'sine', f0: 660, f1: 1320, dur: 0.14, gain: 0.1 });
      tone({ type: 'sine', f0: 990, dur: 0.12, gain: 0.06, delay: 0.08 });
    },
    tearFall() {
      if (!ready('tearFall')) return;
      tone({ type: 'sine', f0: 1500, f1: 500, dur: 0.85, gain: 0.07, attack: 0.1 });
      tone({ type: 'triangle', f0: 2200, f1: 900, dur: 0.8, gain: 0.03, attack: 0.1 });
    },
    tearHit() {
      if (!ready('tearHit')) return;
      noise({ filter: 'lowpass', freq: 1600, freqEnd: 250, dur: 0.7, gain: 0.55 });
      tone({ type: 'sine', f0: 180, f1: 60, dur: 0.35, gain: 0.4 });
      for (let i = 0; i < 4; i++) tone({ type: 'sine', f0: 700 + Math.random() * 600, f1: 250, dur: 0.1, gain: 0.08, delay: 0.1 + i * 0.07 });
    },
    thunder() {
      if (!ready('thunder')) return;
      noise({ filter: 'highpass', freq: 1500, dur: 0.1, gain: 0.5 });
      noise({ filter: 'lowpass', freq: 1800, freqEnd: 90, dur: 1.4, gain: 0.6, delay: 0.04 });
    },
    shield() {
      if (!ready('shield')) return;
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone({ type: 'sine', f0: f, dur: 1.6, gain: 0.07, attack: 0.25, delay: i * 0.05 }));
    },
    waveStart(boss) {
      if (!ready('waveStart')) return;
      const notes = boss ? [196, 196, 185, 146.8] : [392, 523.25, 659.25, 783.99];
      notes.forEach((f, i) => tone({ type: 'sawtooth', f0: f, dur: i === 3 ? 0.5 : 0.16, gain: 0.08, lp: 2200, delay: i * 0.14 }));
    },
    waveClear() {
      if (!ready('waveClear')) return;
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone({ type: 'triangle', f0: f, dur: 0.3, gain: 0.12, delay: i * 0.09 }));
    },
    boss() {
      if (!ready('boss', 1)) return;
      tone({ type: 'sawtooth', f0: 90, f1: 55, dur: 1.2, gain: 0.2, lp: 500, attack: 0.1 });
      noise({ filter: 'lowpass', freq: 400, dur: 1, gain: 0.25, attack: 0.2 });
    },
    lose() {
      if (!ready('lose')) return;
      [392, 349.2, 311.1, 261.6].forEach((f, i) => tone({ type: 'sawtooth', f0: f, dur: 0.5, gain: 0.08, lp: 1200, delay: i * 0.3 }));
    },
    win() {
      if (!ready('win')) return;
      [392, 523.25, 659.25, 783.99, 659.25, 1046.5].forEach((f, i) => tone({ type: 'triangle', f0: f, dur: i === 5 ? 0.9 : 0.2, gain: 0.13, delay: i * 0.15 }));
    },
    place() {
      if (!ready('place', 0.05)) return;
      tone({ type: 'sine', f0: 320, f1: 110, dur: 0.1, gain: 0.25 });
      noise({ filter: 'bandpass', freq: 1200, dur: 0.04, gain: 0.1 });
    },
    upgrade() {
      if (!ready('upgrade', 0.05)) return;
      [440, 660, 880].forEach((f, i) => tone({ type: 'square', f0: f, dur: 0.1, gain: 0.05, lp: 3000, delay: i * 0.06 }));
    },
    sell() {
      if (!ready('sell', 0.05)) return;
      tone({ type: 'triangle', f0: 880, f1: 440, dur: 0.18, gain: 0.1 });
    },
    coin() {
      if (!ready('coin', 0.05)) return;
      tone({ type: 'square', f0: 988, dur: 0.07, gain: 0.05, lp: 4000 });
      tone({ type: 'square', f0: 1319, dur: 0.14, gain: 0.05, lp: 4000, delay: 0.07 });
    },
    error() {
      if (!ready('error', 0.15)) return;
      tone({ type: 'square', f0: 150, dur: 0.09, gain: 0.07, lp: 900 });
      tone({ type: 'square', f0: 120, dur: 0.12, gain: 0.07, lp: 900, delay: 0.1 });
    },
    click() {
      if (!ready('click', 0.03)) return;
      tone({ type: 'sine', f0: 1300, f1: 900, dur: 0.03, gain: 0.06 });
    },
    unlock() {
      if (!ready('unlock')) return;
      [784, 988, 1175, 1568].forEach((f, i) => tone({ type: 'sine', f0: f, dur: 0.4, gain: 0.07, delay: i * 0.08 }));
    },
  };
  A.sfx = SFX;

  // Route world events to sounds
  A.handle = function (events) {
    if (!A.ctx) return;
    for (const ev of events) {
      switch (ev.e) {
        case 'shot': (ev.type === 'sniper' ? SFX.sniper : SFX.rifle)(); break;
        case 'launch': SFX.launch(); break;
        case 'boom': SFX.boom(); break;
        case 'kill': SFX.squish(ev.boss); break;
        case 'bite': SFX.bite(); break;
        case 'steal': SFX.steal(); break;
        case 'recover': SFX.recover(); break;
        case 'tearFall': SFX.tearFall(); break;
        case 'tearHit': SFX.tearHit(); break;
        case 'bolt': SFX.thunder(); break;
        case 'shieldOn': SFX.shield(); break;
        case 'waveStart': SFX.waveStart(ev.boss); break;
        case 'waveClear': SFX.waveClear(); break;
        case 'boss': SFX.boss(); break;
        case 'lose': SFX.lose(); break;
        case 'win': SFX.win(); break;
        case 'place': SFX.place(); break;
        case 'upgrade': SFX.upgrade(); break;
        case 'sell': SFX.sell(); break;
        case 'unlock': SFX.unlock(); break;
        default: break;
      }
    }
  };
  A.flameTick = function () { SFX.flame(); };

  // ---------------------------------------------------------------- music
  // D minor march: Dm - Bb - C - A, 16 steps per bar. Intensity 0 = calm break, 1 = battle.
  const BPM = 104;
  const PROG = [
    { root: 73.42, chord: [293.66, 349.23, 440] },
    { root: 58.27, chord: [233.08, 293.66, 349.23] },
    { root: 65.41, chord: [261.63, 329.63, 392] },
    { root: 55, chord: [277.18, 329.63, 440] },
  ];
  const LEAD = [
    [0, 587.33], [3, 698.46], [6, 659.25], [8, 587.33], [12, 440],
    [16, 466.16], [19, 587.33], [22, 523.25], [24, 466.16], [28, 440],
    [32, 523.25], [35, 659.25], [38, 587.33], [40, 523.25], [44, 392],
    [48, 554.37], [51, 659.25], [54, 587.33], [56, 554.37], [60, 440],
  ];

  function drum(kind, t) {
    const c = A.ctx;
    if (kind === 'kick') {
      const o = c.createOscillator(), g = c.createGain();
      o.frequency.setValueAtTime(120, t);
      o.frequency.exponentialRampToValueAtTime(40, t + 0.15);
      g.gain.setValueAtTime(0.5, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
      o.connect(g); g.connect(A.musicBus);
      o.start(t); o.stop(t + 0.22);
    } else {
      const src = c.createBufferSource();
      src.buffer = A.noiseBuf;
      const f = c.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.value = kind === 'ghost' ? 2600 : 1800;
      const g = c.createGain();
      const v = kind === 'ghost' ? 0.06 : 0.22;
      g.gain.setValueAtTime(v, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + (kind === 'ghost' ? 0.05 : 0.12));
      src.connect(f); f.connect(g); g.connect(A.musicBus);
      src.start(t, Math.random() * 0.5); src.stop(t + 0.14);
    }
  }

  function note(freq, t, dur, type, vol, lp) {
    const c = A.ctx;
    const o = c.createOscillator(), g = c.createGain();
    o.type = type;
    o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + Math.min(0.08, dur * 0.3));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    let out = g;
    if (lp) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = lp; g.connect(f); out = f; }
    o.connect(g); out.connect(A.musicBus);
    o.start(t); o.stop(t + dur + 0.02);
  }

  function scheduleStep(step, t) {
    const sd = 60 / BPM / 4;
    const bar = Math.floor(step / 16) % 4;
    const s = step % 16;
    const P = PROG[bar];
    const hot = A.intensity > 0.5;
    if (s === 0) P.chord.forEach((f) => note(f, t, sd * 16, 'sine', hot ? 0.035 : 0.05, 1600));
    if (s % 8 === 0 || (hot && (s === 4 || s === 12))) note(P.root * (s === 4 || s === 12 ? 1.5 : 1), t, sd * 3, 'triangle', 0.22, 900);
    if (s === 0 || s === 8 || (hot && s === 10)) drum('kick', t);
    if (s === 4 || s === 12) drum(hot ? 'snare' : 'ghost', t);
    if (hot && (s === 14 || s === 15 || s === 7)) drum('ghost', t);
    if (hot) {
      const pos = (step % 64);
      for (const [p, f] of LEAD) if (p === pos) note(f, t, sd * 2.6, 'square', 0.035, 2400);
    }
  }

  A.startMusic = function () {
    if (!A.ctx || A.seq) return;
    const sd = 60 / BPM / 4;
    let step = 0;
    let next = A.ctx.currentTime + 0.1;
    A.seq = setInterval(() => {
      if (!A.ctx || A.ctx.state !== 'running' || !A.musicOn) { next = A.ctx ? A.ctx.currentTime + 0.1 : 0; return; }
      while (next < A.ctx.currentTime + 0.15) {
        scheduleStep(step, next);
        step++;
        next += sd;
      }
    }, 30);
  };

  GT.Audio = A;
})(globalThis.GT = globalThis.GT || {});
