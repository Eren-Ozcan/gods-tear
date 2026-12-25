// Pure game simulation: no DOM, no canvas. Runs in the browser and in Node (tools/balance-sim.js).
// The renderer and audio read state directly and consume `events` each frame.
(function (GT) {
  'use strict';

  const U = GT.U;
  const C = GT.Config;
  const B = C.BREAD;

  // Normalized ellipse distance from bread centre; <= 1 means inside bread grown by `pad`.
  function breadNorm(x, y, pad) {
    const dx = (x - B.x) / (B.rx + pad), dy = (y - B.y) / (B.ry + pad);
    return dx * dx + dy * dy;
  }

  class World {
    constructor(opts) {
      opts = opts || {};
      this.demo = !!opts.demo;
      this.diffKey = C.DIFFICULTY[opts.difficulty] ? opts.difficulty : 'normal';
      this.diff = C.DIFFICULTY[this.diffKey];
      this.seed = opts.seed != null ? opts.seed >>> 0 : (Math.random() * 4294967295) >>> 0;
      this.rng = U.makeRng(this.seed ^ 0x9e3779b9);
      this.time = 0;
      this.wave = 0;
      this.phase = 'break'; // break | wave | over | won
      this.breakTimer = -1; // < 0: wait for the player to start the wave
      this.waveT = 0;
      this.wheat = this.diff.wheat;
      this.bread = { hp: B.maxHp, max: B.maxHp, shield: 0, hitT: 0 };
      this.ants = [];
      this.units = [];
      this.shells = [];
      this.drops = [];
      this.puddles = [];
      this.spawnQueue = [];
      this.powers = { tear: { cd: 0 }, bolt: { cd: 0 }, shield: { cd: 0 } };
      this.stats = { kills: 0, stolen: 0, recovered: 0, bosses: 0 };
      this.events = [];
      this.endless = false;
      this.hpMul = this.diff.hp;
      this.nextId = 1;
      this.demoSpawnT = 0.5;
      this._nextSpec = null;
    }

    emit(e) { this.events.push(e); }
    drainEvents() { const e = this.events; this.events = []; return e; }

    // The wave the player is fighting, or the one about to start.
    get level() { return this.phase === 'break' ? this.wave + 1 : this.wave; }

    powerUnlocked(key) { return !this.demo && C.POWERS[key].unlock <= this.level; }
    powerReady(key) {
      return this.powerUnlocked(key) && this.powers[key].cd <= 0 && (this.phase === 'wave' || this.phase === 'break');
    }
    nestActive(i) { return C.NESTS[i].unlock <= Math.max(1, this.level); }
    nextSpec() {
      if (!this._nextSpec || this._nextSpec.wave !== this.wave + 1) this._nextSpec = GT.Waves.build(this.wave + 1, this.seed);
      return this._nextSpec;
    }
    powerScale() { return C.hpScale(Math.max(1, this.wave)); }

    // ---------- soldiers ----------
    canPlace(type, x, y) {
      const d = C.UNITS[type];
      if (!d) return 'invalid';
      const m = C.UNIT_RADIUS + 4;
      if (x < m || y < m || x > C.WORLD.W - m || y > C.WORLD.H - m) return 'edge';
      if (breadNorm(x, y, C.UNIT_RADIUS + 12) < 1) return 'bread';
      for (const n of C.NESTS) if (U.dist2(x, y, n.x, n.y) < 55 * 55) return 'nest';
      const s2 = C.UNIT_SPACING * C.UNIT_SPACING;
      for (const u of this.units) if (U.dist2(x, y, u.x, u.y) < s2) return 'crowded';
      if (this.wheat < d.cost) return 'wheat';
      return null;
    }

    makeUnit(type, x, y, level, invested) {
      return {
        id: this.nextId++, type, x, y, level: level || 1, invested: invested || C.UNITS[type].cost,
        aim: U.angleTo(B.x, B.y, x, y), cd: 0.2, target: null, firing: false,
        recoil: 0, flash: 0, retarget: 0, placedT: this.time,
      };
    }

    placeUnit(type, x, y) {
      if (this.canPlace(type, x, y)) return null;
      const d = C.UNITS[type];
      this.wheat -= d.cost;
      const u = this.makeUnit(type, x, y);
      this.units.push(u);
      this.emit({ e: 'place', x, y, type });
      return u;
    }

    upgradeCost(u) { return u.level >= 3 ? null : C.UNITS[u.type].upgrades[u.level - 1]; }
    sellValue(u) { return Math.round(u.invested * C.SELL_RATIO); }

    upgradeUnit(u) {
      const cost = this.upgradeCost(u);
      if (cost == null || this.wheat < cost) return false;
      this.wheat -= cost;
      u.level++;
      u.invested += cost;
      this.emit({ e: 'upgrade', x: u.x, y: u.y, level: u.level });
      return true;
    }

    sellUnit(u) {
      const i = this.units.indexOf(u);
      if (i < 0) return 0;
      const v = this.sellValue(u);
      this.units.splice(i, 1);
      this.wheat += v;
      this.emit({ e: 'sell', x: u.x, y: u.y, value: v });
      return v;
    }

    // ---------- ants ----------
    spawnAnt(type, nestIdx, x, y) {
      const def = C.ANTS[type];
      const nest = C.NESTS[nestIdx];
      const r = this.rng;
      const sx = x != null ? x : nest.x + (r() - 0.5) * 30;
      const sy = y != null ? y : nest.y + (r() - 0.5) * 30;
      const hp = def.hp * this.hpMul;
      // each ant aims for its own spot on the bread rim, roughly facing where it came from
      const rimAng = Math.atan2(sy - B.y, sx - B.x) + (r() - 0.5) * 1.1;
      const a = {
        id: this.nextId++, type, def, nest: nestIdx, x: sx, y: sy,
        hp, maxHp: hp, armor: def.armor || 0,
        speed: def.speed * (0.92 + r() * 0.16),
        ang: Math.atan2(B.y - sy, B.x - sx), state: 'go',
        tx: B.x + Math.cos(rimAng) * (B.rx + def.radius * 0.4),
        ty: B.y + Math.sin(rimAng) * (B.ry + def.radius * 0.4),
        phase: r() * U.TAU, walk: r() * U.TAU, carry: 0, biteT: 0,
        stun: 0, burnT: 0, burnDps: 0, hitT: 0, age: 0,
        spawnT: def.spawn ? def.spawn.every * 0.6 : 0,
        alive: true, air: !!def.air, boss: !!def.boss, r: def.radius, vx: 0, vy: 0,
      };
      this.ants.push(a);
      if (a.boss) this.emit({ e: 'boss', type, x: sx, y: sy });
      return a;
    }

    damage(a, amount, pierce, cause) {
      if (!a.alive || amount <= 0) return;
      const dmg = pierce ? amount : Math.max(amount * 0.25, amount - a.armor);
      a.hp -= dmg;
      a.hitT = 0.1;
      if (a.hp <= 0) this.kill(a, cause);
    }

    kill(a, cause) {
      if (!a.alive) return;
      a.alive = false;
      const reward = this.demo ? 0 : Math.max(1, Math.round(a.def.reward * C.rewardScale(this.wave) * this.diff.reward));
      this.wheat += reward;
      this.stats.kills++;
      if (a.boss) this.stats.bosses++;
      if (a.carry > 0) {
        this.bread.hp = Math.min(this.bread.max, this.bread.hp + a.carry);
        this.stats.recovered += a.carry;
        this.emit({ e: 'recover', x: a.x, y: a.y, amount: a.carry });
      }
      this.emit({ e: 'kill', x: a.x, y: a.y, ang: a.ang, type: a.type, reward, cause, air: a.air, size: a.def.size, boss: a.boss });
    }

    startBite(a) {
      a.state = 'bite';
      a.biteT = a.boss ? 1.6 : 0.55;
      a.ang = Math.atan2(B.y - a.y, B.x - a.x);
    }

    finishBite(a) {
      const amt = a.def.bite;
      if (!this.demo) {
        this.bread.hp = Math.max(0, this.bread.hp - amt);
        this.bread.hitT = 0.25;
      }
      this.emit({ e: 'bite', x: a.x, y: a.y, amount: amt, boss: a.boss });
      if (a.boss) {
        a.biteT = 2.2; // bosses sit down and keep eating
      } else {
        a.carry = amt;
        a.state = 'flee';
        a.ang += Math.PI * 0.8;
      }
      if (!this.demo && this.bread.hp <= 0) this.lose();
    }

    escape(a) {
      a.alive = false;
      this.stats.stolen += a.carry;
      this.emit({ e: 'steal', x: a.x, y: a.y, amount: a.carry });
    }

    updateAnt(a, dt) {
      a.age += dt;
      if (a.hitT > 0) a.hitT -= dt;
      if (a.burnT > 0) {
        a.burnT -= dt;
        a.hp -= a.burnDps * dt;
        if (a.hp <= 0) { this.kill(a, 'burn'); return; }
      }
      if (a.stun > 0) { a.stun -= dt; a.vx = a.vy = 0; return; }

      const sp = a.def.spawn;
      if (sp && (this.phase === 'wave' || this.demo)) {
        a.spawnT -= dt;
        if (a.spawnT <= 0) {
          a.spawnT = sp.every;
          for (let i = 0; i < sp.count; i++) {
            const t = Array.isArray(sp.type) ? sp.type[i % sp.type.length] : sp.type;
            const side = (i % 2 ? 1 : -1) * a.r * 0.8;
            const bx = a.x - Math.cos(a.ang) * a.r + Math.cos(a.ang + Math.PI / 2) * side;
            const by = a.y - Math.sin(a.ang) * a.r + Math.sin(a.ang + Math.PI / 2) * side;
            this.spawnAnt(t, a.nest, bx, by);
          }
          this.emit({ e: 'brood', x: a.x, y: a.y });
        }
      }

      if (a.state === 'bite') {
        a.vx = a.vy = 0;
        a.walk += dt * 5;
        a.biteT -= dt;
        if (a.biteT <= 0) this.finishBite(a);
        return;
      }

      let speed = a.speed;
      if (!a.air) {
        for (const p of this.puddles) {
          if (U.dist2(a.x, a.y, p.x, p.y) < p.r * p.r) { speed *= 1 - p.slow; break; }
        }
      }
      let tx, ty;
      if (a.state === 'go') { tx = a.tx; ty = a.ty; } else {
        const n = C.NESTS[a.nest];
        tx = n.x; ty = n.y;
        speed *= 0.85;
      }
      const d = Math.hypot(tx - a.x, ty - a.y);
      let desired = Math.atan2(ty - a.y, tx - a.x);
      if (!a.boss) {
        const wob = a.air ? 0.25 : 0.4;
        desired += Math.sin(a.age * (a.air ? 2.2 : 3.1) + a.phase) * wob * U.clamp((d - 40) / 160, 0, 1);
      }
      const turn = (a.air ? 3 : 6) * (d < 70 ? 3 : 1);
      a.ang = U.rotateTowards(a.ang, desired, turn * dt);
      a.vx = Math.cos(a.ang) * speed;
      a.vy = Math.sin(a.ang) * speed;
      a.x += a.vx * dt;
      a.y += a.vy * dt;
      a.walk += speed * dt * 0.45;

      if (a.state === 'go') {
        if ((breadNorm(a.x, a.y, a.r * 0.5) <= 1 || d < 4) && this.bread.shield <= 0) this.startBite(a);
      } else if (d < 16) {
        this.escape(a);
      }
    }

    // ---------- combat ----------
    inRange(u, a, st, d) {
      if (!a.alive) return false;
      if (a.air && !d.air) return false;
      const d2 = U.dist2(u.x, u.y, a.x, a.y);
      const r = st.range + a.r;
      if (d2 > r * r) return false;
      if (d.minRange && d2 < d.minRange * d.minRange) return false;
      return true;
    }

    findTarget(u, st, d) {
      let best = null, bestScore = Infinity;
      for (const a of this.ants) {
        if (!this.inRange(u, a, st, d)) continue;
        let score;
        if (d.targeting === 'strong') {
          score = -(a.hp + (a.boss ? 1e6 : 0));
        } else if (a.state === 'flee') {
          const n = C.NESTS[a.nest];
          score = U.dist(a.x, a.y, n.x, n.y) * 0.8;
        } else {
          score = U.dist(a.x, a.y, B.x, B.y) - B.rx;
        }
        if (score < bestScore) { bestScore = score; best = a; }
      }
      return best;
    }

    updateUnit(u, dt) {
      const d = C.UNITS[u.type];
      const st = C.unitStats(u.type, u.level);
      if (u.recoil > 0) u.recoil = Math.max(0, u.recoil - dt * 8);
      if (u.flash > 0) u.flash -= dt;
      u.cd -= dt;
      u.retarget -= dt;
      u.firing = false;
      if (u.retarget <= 0 || !u.target || !this.inRange(u, u.target, st, d)) {
        u.target = this.findTarget(u, st, d);
        u.retarget = 0.2;
      }
      const t = u.target;
      if (!t) return;
      const want = Math.atan2(t.y - u.y, t.x - u.x);
      u.aim = U.rotateTowards(u.aim, want, d.turn * dt);
      const aligned = Math.abs(U.angleDiff(u.aim, want)) < 0.28;

      if (d.kind === 'flame') {
        if (aligned) { u.firing = true; this.flame(u, st, dt); }
        return;
      }
      if (u.cd > 0 || !aligned) return;
      u.cd = 1 / st.rate;
      u.recoil = 1;
      u.flash = 0.07;
      const bx = u.x + Math.cos(u.aim) * d.barrel, by = u.y + Math.sin(u.aim) * d.barrel;
      if (d.kind === 'hitscan') {
        this.emit({ e: 'shot', type: u.type, x1: bx, y1: by, x2: t.x, y2: t.y });
        this.damage(t, st.dmg, !!d.pierce, u.type);
      } else if (d.kind === 'shell') {
        // lead the target: aim where it will be when the shell lands
        const px = t.x + t.vx * d.flight, py = t.y + t.vy * d.flight;
        this.shells.push({ x0: bx, y0: by, x1: px, y1: py, t: 0, dur: d.flight, dmg: st.dmg, splash: st.splash, done: false });
        this.emit({ e: 'launch', x: bx, y: by });
      }
    }

    flame(u, st, dt) {
      const r = st.range;
      for (const a of this.ants) {
        if (!a.alive || a.air) continue;
        const dx = a.x - u.x, dy = a.y - u.y;
        const d2 = dx * dx + dy * dy;
        if (d2 > (r + a.r) * (r + a.r)) continue;
        const dist = Math.sqrt(d2);
        if (Math.abs(U.angleDiff(u.aim, Math.atan2(dy, dx))) > st.cone + a.r / Math.max(20, dist)) continue;
        const eff = Math.max(st.dps * 0.3, st.dps - a.armor * 3);
        this.damage(a, eff * dt, true, 'flamer');
        if (a.alive) { a.burnT = C.UNITS.flamer.burn; a.burnDps = st.burnDps; }
      }
    }

    explode(x, y, dmg, radius, cause) {
      for (const a of this.ants) {
        if (!a.alive || a.air) continue;
        const d = U.dist(x, y, a.x, a.y);
        if (d > radius + a.r) continue;
        const f = 1 - 0.5 * U.clamp(d / radius, 0, 1);
        this.damage(a, dmg * f, false, cause);
      }
      this.emit({ e: 'boom', x, y, r: radius });
    }

    // ---------- god powers ----------
    castTear(x, y) {
      if (!this.powerReady('tear')) return false;
      const P = C.POWERS.tear;
      this.powers.tear.cd = P.cd;
      this.drops.push({ x, y, t: 0, dur: P.fall });
      this.emit({ e: 'tearFall', x, y });
      return true;
    }

    tearImpact(dr) {
      const P = C.POWERS.tear;
      const dmg = P.dmg * this.powerScale();
      for (const a of this.ants) {
        if (!a.alive) continue;
        const d = U.dist(dr.x, dr.y, a.x, a.y);
        if (d > P.radius + a.r) continue;
        if (!a.boss && d > 1) {
          const push = (1 - d / (P.radius + a.r)) * 34;
          a.x += (a.x - dr.x) / d * push;
          a.y += (a.y - dr.y) / d * push;
        }
        this.damage(a, dmg * (1 - 0.4 * U.clamp(d / P.radius, 0, 1)), true, 'tear');
        if (a.alive) a.stun = Math.max(a.stun, 0.4);
      }
      this.puddles.push({ x: dr.x, y: dr.y, r: P.radius * 0.85, life: P.puddle, max: P.puddle, slow: P.slow });
      this.emit({ e: 'tearHit', x: dr.x, y: dr.y, r: P.radius });
    }

    castBolt() {
      if (!this.powerReady('bolt')) return false;
      const alive = this.ants.filter((a) => a.alive);
      if (!alive.length) return false;
      const P = C.POWERS.bolt;
      alive.sort((a, b) => (b.boss - a.boss) || (b.hp - a.hp));
      const picks = alive.slice(0, P.chains);
      const chain = [picks.shift()];
      while (picks.length) {
        const last = chain[chain.length - 1];
        let bi = 0, bd = Infinity;
        picks.forEach((p, i) => { const dd = U.dist2(last.x, last.y, p.x, p.y); if (dd < bd) { bd = dd; bi = i; } });
        chain.push(picks.splice(bi, 1)[0]);
      }
      const dmg = P.dmg * this.powerScale();
      const pts = chain.map((a) => ({ x: a.x, y: a.y }));
      chain.forEach((a) => {
        this.damage(a, dmg, true, 'bolt');
        if (a.alive) a.stun = Math.max(a.stun, P.stun);
      });
      this.powers.bolt.cd = P.cd;
      this.emit({ e: 'bolt', pts });
      return true;
    }

    castShield() {
      if (!this.powerReady('shield')) return false;
      const P = C.POWERS.shield;
      this.bread.shield = P.dur;
      this.powers.shield.cd = P.cd;
      this.emit({ e: 'shieldOn' });
      return true;
    }

    updateShield(dt) {
      if (this.bread.shield <= 0) return;
      this.bread.shield -= dt;
      const P = C.POWERS.shield;
      const dps = P.dps * this.powerScale();
      for (const a of this.ants) {
        if (!a.alive) continue;
        const d = U.dist(a.x, a.y, B.x, B.y);
        if (d > P.radius + a.r || d < 0.01) continue;
        if (a.state !== 'flee') {
          const push = (a.boss ? 22 : 95) * dt;
          a.x += (a.x - B.x) / d * push;
          a.y += (a.y - B.y) / d * push;
          if (a.state === 'bite') a.state = 'go';
        }
        this.damage(a, dps * dt, true, 'shield');
      }
    }

    // ---------- wave flow ----------
    startWave() {
      if (this.phase !== 'break') return;
      let bonus = 0;
      if (this.wave > 0 && this.breakTimer > 1) {
        bonus = Math.floor(this.breakTimer);
        this.wheat += bonus;
      }
      this.wave++;
      this.hpMul = C.hpScale(this.wave) * this.diff.hp;
      const spec = GT.Waves.build(this.wave, this.seed);
      this.spawnQueue = spec.list.slice();
      this.waveT = 0;
      this.phase = 'wave';
      this.breakTimer = 0;
      this.emit({ e: 'waveStart', wave: this.wave, boss: spec.boss, bonus });
    }

    clearWave() {
      const bonus = Math.round(C.waveBonus(this.wave) * this.diff.reward);
      this.wheat += bonus;
      this.emit({ e: 'waveClear', wave: this.wave, bonus });
      if (this.wave === C.FINAL_WAVE && !this.endless) {
        this.phase = 'won';
        this.emit({ e: 'win' });
        return;
      }
      this.enterBreak(C.BREAK_TIME);
    }

    enterBreak(timer) {
      this.phase = 'break';
      this.breakTimer = timer;
      const next = this.wave + 1;
      for (const k of C.POWER_ORDER) if (C.POWERS[k].unlock === next && next > 1) this.emit({ e: 'unlock', power: k });
      C.NESTS.forEach((n, i) => { if (n.unlock === next && next > 1) this.emit({ e: 'newNest', nest: i }); });
      this.emit({ e: 'checkpoint' });
    }

    continueEndless() {
      if (this.phase !== 'won') return;
      this.endless = true;
      this.enterBreak(-1);
    }

    lose() {
      if (this.phase === 'over') return;
      this.phase = 'over';
      this.emit({ e: 'lose' });
    }

    updateDemo(dt) {
      this.demoSpawnT -= dt;
      if (this.demoSpawnT <= 0 && this.ants.length < 24) {
        this.demoSpawnT = 0.6 + this.rng() * 0.9;
        const types = ['worker', 'worker', 'worker', 'fire', 'fire', 'flyer', 'soldier'];
        this.spawnAnt(this.rng.pick(types), this.rng.int(0, 3));
      }
    }

    update(dt) {
      this.time += dt;
      if (this.phase === 'over' || this.phase === 'won') return;
      for (const k in this.powers) if (this.powers[k].cd > 0) this.powers[k].cd -= dt;
      if (this.bread.hitT > 0) this.bread.hitT -= dt;

      if (this.demo) {
        this.updateDemo(dt);
      } else if (this.phase === 'break') {
        if (this.breakTimer > 0) {
          this.breakTimer -= dt;
          if (this.breakTimer <= 0) this.startWave();
        }
      } else if (this.phase === 'wave') {
        this.waveT += dt;
        while (this.spawnQueue.length && this.spawnQueue[0].t <= this.waveT) {
          const s = this.spawnQueue.shift();
          this.spawnAnt(s.type, s.nest);
        }
      }

      for (let i = 0; i < this.ants.length; i++) {
        const a = this.ants[i];
        if (a.alive) this.updateAnt(a, dt);
      }
      this.updateShield(dt);
      for (const u of this.units) this.updateUnit(u, dt);

      for (const s of this.shells) {
        s.t += dt;
        if (s.t >= s.dur && !s.done) { s.done = true; this.explode(s.x1, s.y1, s.dmg, s.splash, 'mortar'); }
      }
      if (this.shells.length) this.shells = this.shells.filter((s) => !s.done);

      for (const dr of this.drops) {
        dr.t += dt;
        if (dr.t >= dr.dur && !dr.done) { dr.done = true; this.tearImpact(dr); }
      }
      if (this.drops.length) this.drops = this.drops.filter((dr) => !dr.done);

      for (const p of this.puddles) p.life -= dt;
      if (this.puddles.length) this.puddles = this.puddles.filter((p) => p.life > 0);

      let j = 0;
      for (let i = 0; i < this.ants.length; i++) { const a = this.ants[i]; if (a.alive) this.ants[j++] = a; }
      this.ants.length = j;

      if (this.phase === 'wave' && !this.spawnQueue.length && !this.ants.length) this.clearWave();
    }

    // ---------- save / load (only between waves) ----------
    serialize() {
      return {
        v: 1, diff: this.diffKey, seed: this.seed, wave: this.wave, wheat: this.wheat,
        hp: this.bread.hp, endless: this.endless, stats: Object.assign({}, this.stats),
        units: this.units.map((u) => ({ t: u.type, x: Math.round(u.x), y: Math.round(u.y), l: u.level, i: u.invested })),
      };
    }

    static restore(data) {
      const w = new World({ difficulty: data.diff, seed: data.seed });
      w.wave = data.wave | 0;
      w.wheat = data.wheat | 0;
      w.bread.hp = U.clamp(+data.hp || B.maxHp, 1, B.maxHp);
      w.endless = !!data.endless;
      Object.assign(w.stats, data.stats || {});
      for (const s of data.units || []) {
        if (!C.UNITS[s.t]) continue;
        w.units.push(w.makeUnit(s.t, s.x, s.y, U.clamp(s.l | 0, 1, 3), s.i | 0));
      }
      w.hpMul = C.hpScale(Math.max(1, w.wave)) * w.diff.hp;
      w.phase = 'break';
      w.breakTimer = -1;
      return w;
    }
  }

  GT.World = World;
  GT.breadNorm = breadNorm;
})(globalThis.GT = globalThis.GT || {});
