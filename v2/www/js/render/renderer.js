// Scene renderer: cached background + bread, per-frame actors, particles and divine effects.
(function (GT) {
  'use strict';

  const U = GT.U;
  const C = GT.Config;
  const S = GT.Sprites;
  const B = C.BREAD;
  const TAU = U.TAU;
  const MAX_PARTS = 700;
  const TEXT_FONT = '"Barlow Condensed", "Arial Narrow", "Roboto Condensed", sans-serif';
  const FIRE_COLORS = ['#fff4b8', '#ffd35a', '#ffa134', '#f0662a', '#c8401f'];

  class Renderer {
    constructor(canvas) {
      this.cv = canvas;
      this.ctx = canvas.getContext('2d');
      this.bg = document.createElement('canvas');
      this.bgKey = '';
      this.breadCv = document.createElement('canvas');
      this.breadKey = '';
      this.breadDims = { w: 1, h: 1 };
      this.view = { s: 1, ox: 0, oy: 0, w: 1, h: 1, dpr: 1 };
      this.parts = [];
      this.decals = [];
      this.texts = [];
      this.tracers = [];
      this.bolts = [];
      this.rings = [];
      this.crumbs = [];
      this.shake = 0;
      this.flashA = 0;
      this.flashColor = '255,255,255';
      this.divine = 0;
      this.nestPulse = C.NESTS.map(() => 0);
      this.breadJiggle = 0;
      this.time = 0;
    }

    resize(cssW, cssH, top, bottom) {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      this.cv.width = Math.max(1, Math.round(cssW * dpr));
      this.cv.height = Math.max(1, Math.round(cssH * dpr));
      const availH = Math.max(120, cssH - top - bottom);
      const s = Math.min(cssW / C.WORLD.W, availH / C.WORLD.H);
      this.base = { s, dpr, w: cssW, h: cssH, top, availH };
      if (!this.cam) this.cam = { z: 1, cx: C.WORLD.W / 2, cy: C.WORLD.H / 2 };
      this.applyCamera();
      this.bgKey = '';
      this.breadKey = '';
    }

    // ---------------------------------------------------------------- camera (zoom + pan)
    applyCamera() {
      const b = this.base, c = this.cam;
      const sc = b.s * c.z;
      const visW = b.w / sc, visH = b.availH / sc;
      const m = 60;
      const clampAxis = (v, vis, size) => (vis >= size + m * 2 ? size / 2 : U.clamp(v, vis / 2 - m, size - vis / 2 + m));
      c.cx = clampAxis(c.cx, visW, C.WORLD.W);
      c.cy = clampAxis(c.cy, visH, C.WORLD.H);
      this.view = {
        s: sc, dpr: b.dpr, w: b.w, h: b.h,
        ox: b.w / 2 - c.cx * sc,
        oy: b.top + b.availH / 2 - c.cy * sc,
      };
      this.camMoveT = performance.now();
    }

    get zoom() { return this.cam ? this.cam.z : 1; }

    zoomAt(sx, sy, factor) {
      const c = this.cam;
      const z = U.clamp(c.z * factor, 1, 3);
      if (z === c.z) return;
      const p = this.toWorld(sx, sy);
      c.z = z;
      const sc = this.base.s * z;
      c.cx = p.x - (sx - this.base.w / 2) / sc;
      c.cy = p.y - (sy - (this.base.top + this.base.availH / 2)) / sc;
      this.applyCamera();
    }

    zoomCenter(factor) {
      this.zoomAt(this.base.w / 2, this.base.top + this.base.availH / 2, factor);
    }

    panBy(dx, dy) {
      if (this.cam.z <= 1) return;
      this.cam.cx -= dx / this.view.s;
      this.cam.cy -= dy / this.view.s;
      this.applyCamera();
    }

    resetCamera() {
      this.cam = { z: 1, cx: C.WORLD.W / 2, cy: C.WORLD.H / 2 };
      if (this.base) this.applyCamera();
    }

    toWorld(cx, cy) {
      const v = this.view;
      return { x: (cx - v.ox) / v.s, y: (cy - v.oy) / v.s };
    }

    // ---------------------------------------------------------------- caches
    // While the camera moves, the old background is stretched; it is redrawn crisp once motion settles.
    ensureBackground(world) {
      let active = '';
      for (let i = 0; i < C.NESTS.length; i++) active += world.nestActive(i) ? '1' : '0';
      const hard = active + '|' + this.cv.width + 'x' + this.cv.height;
      const v = this.view;
      const camKey = v.s.toFixed(4) + ':' + v.ox.toFixed(1) + ':' + v.oy.toFixed(1);
      if (hard === this.bgKey && camKey === this.bgCamKey) return;
      if (hard === this.bgKey && performance.now() - this.camMoveT < 140) return;
      this.bgKey = hard;
      this.bgCamKey = camKey;
      this.bgView = { s: v.s, ox: v.ox, oy: v.oy };
      this.bg.width = this.cv.width;
      this.bg.height = this.cv.height;
      const ctx = this.bg.getContext('2d');
      ctx.setTransform(v.dpr * v.s, 0, 0, v.dpr * v.s, v.dpr * v.ox, v.dpr * v.oy);
      const x0 = -v.ox / v.s - 20, y0 = -v.oy / v.s - 20;
      const x1 = (v.w - v.ox) / v.s + 20, y1 = (v.h - v.oy) / v.s + 20;
      S.drawGrass(ctx, x0, y0, x1, y1);
      S.drawBlanket(ctx);
      S.drawPicnicProps(ctx);
      S.drawBoard(ctx);
      C.NESTS.forEach((n, i) => S.drawNest(ctx, n, world.nestActive(i)));
    }

    ensureBread(world) {
      const bites = Math.round((1 - world.bread.hp / world.bread.max) * S.BITES.length);
      const scale = this.view.s * this.view.dpr * 1.25;
      const key = bites + '|' + scale.toFixed(3);
      if (key === this.breadKey) return;
      if (bites === this.breadBites && performance.now() - this.camMoveT < 140) return;
      this.breadKey = key;
      this.breadBites = bites;
      this.breadDims = S.renderBread(this.breadCv, bites, scale);
    }

    // ---------------------------------------------------------------- fx spawners
    part(p) {
      if (this.parts.length >= MAX_PARTS) this.parts.shift();
      p.max = p.life;
      this.parts.push(p);
      return p;
    }

    text(x, y, str, color, size) {
      if (this.texts.length > 40) this.texts.shift();
      this.texts.push({ x, y, str, color, size: size || 20, life: 0.9, max: 0.9 });
    }

    ring(x, y, r0, r1, life, color, w) {
      this.rings.push({ x, y, r0, r1, life, max: life, color, w: w || 3 });
    }

    decal(x, y, r, color, kind) {
      if (this.decals.length > 90) this.decals.shift();
      const blobs = [];
      const n = kind === 'scorch' ? 1 : 4;
      for (let i = 0; i < n; i++) blobs.push([(Math.random() - 0.5) * r, (Math.random() - 0.5) * r, r * (0.35 + Math.random() * 0.45)]);
      this.decals.push({ x, y, r, color, kind, blobs, life: 22, max: 22 });
    }

    burst(x, y, n, opts) {
      for (let i = 0; i < n; i++) {
        const an = Math.random() * TAU;
        const sp = opts.speed * (0.4 + Math.random() * 0.8);
        this.part({
          kind: opts.kind || 'dot', x, y, vx: Math.cos(an) * sp, vy: Math.sin(an) * sp,
          z: opts.z || 0, vz: opts.vz ? opts.vz * (0.6 + Math.random() * 0.8) : 0,
          life: opts.life * (0.6 + Math.random() * 0.6), size: opts.size * (0.6 + Math.random() * 0.8),
          grow: opts.grow || 0, color: opts.color, drag: opts.drag || 0, add: !!opts.add, rot: an,
        });
      }
    }

    handle(events, world) {
      for (const ev of events) {
        switch (ev.e) {
          case 'shot': {
            const sn = ev.type === 'sniper';
            this.tracers.push({ x1: ev.x1, y1: ev.y1, x2: ev.x2, y2: ev.y2, life: sn ? 0.14 : 0.06, max: sn ? 0.14 : 0.06, color: sn ? '220,245,255' : '255,232,150', w: sn ? 2.6 : 1.6 });
            this.burst(ev.x2, ev.y2, sn ? 5 : 2, { kind: 'spark', speed: 120, life: 0.15, size: 1.5, color: '#fff2c0', add: true });
            break;
          }
          case 'kill': {
            const big = ev.size > 1.3;
            const col = ev.type === 'fire' ? 'rgba(120,25,10,0.5)' : ev.type === 'empress' ? 'rgba(70,20,80,0.5)' : 'rgba(35,22,14,0.5)';
            this.decal(ev.x, ev.y, 9 * ev.size, col, 'splat');
            this.burst(ev.x, ev.y, big ? 10 : 5, { kind: 'leg', speed: 70, life: 0.5, size: 4 * Math.min(ev.size, 1.6), color: '#1d140f', z: ev.air ? 12 : 1, vz: 90 });
            if (ev.cause === 'tear') this.burst(ev.x, ev.y, 4, { kind: 'drop', speed: 80, life: 0.4, size: 2.4, color: '#9fe0ff', vz: 80 });
            if (ev.reward) this.text(ev.x, ev.y - 10, '+' + ev.reward, '#ffd766', ev.boss ? 30 : 17);
            if (ev.boss) { this.shake = Math.max(this.shake, 5); this.flash('255,240,200', 0.4); this.burst(ev.x, ev.y, 30, { kind: 'star', speed: 160, life: 1, size: 5, color: '#ffd766', add: true }); }
            break;
          }
          case 'bite': {
            this.burst(ev.x, ev.y, ev.boss ? 10 : 5, { kind: 'crumb', speed: 50, life: 0.6, size: 2.6, color: '#e9b86a', vz: 110 });
            this.breadJiggle = 0.25;
            break;
          }
          case 'recover': {
            this.crumbs.push({ x0: ev.x, y0: ev.y, t: 0, dur: 0.55 + Math.random() * 0.2, amount: ev.amount });
            break;
          }
          case 'steal': {
            this.text(ev.x, ev.y - 14, '-' + ev.amount, '#ff6a50', 22);
            this.ring(ev.x, ev.y, 10, 40, 0.5, '255,90,70', 2);
            break;
          }
          case 'launch': {
            this.burst(ev.x, ev.y, 4, { kind: 'smoke', speed: 25, life: 0.7, size: 6, grow: 12, color: '200,200,200' });
            break;
          }
          case 'boom': {
            this.burst(ev.x, ev.y, 12, { kind: 'fire', speed: 90, life: 0.4, size: 9, grow: 10, add: true, drag: 3 });
            this.burst(ev.x, ev.y, 8, { kind: 'smoke', speed: 40, life: 1.1, size: 10, grow: 18, color: '90,85,80', drag: 2 });
            this.burst(ev.x, ev.y, 8, { kind: 'crumb', speed: 90, life: 0.7, size: 2.4, color: '#6d4a2a', vz: 160 });
            this.ring(ev.x, ev.y, 8, ev.r, 0.3, '255,210,140', 4);
            this.decal(ev.x, ev.y, ev.r * 0.7, 'rgba(30,20,10,0.35)', 'scorch');
            this.shake = Math.max(this.shake, 1.5);
            break;
          }
          case 'tearHit': {
            this.burst(ev.x, ev.y, 34, { kind: 'drop', speed: 260, life: 0.7, size: 3.2, color: '#a9e6ff', vz: 220, drag: 1.5 });
            this.ring(ev.x, ev.y, 10, ev.r * 1.1, 0.5, '190,235,255', 6);
            this.ring(ev.x, ev.y, 5, ev.r * 0.7, 0.7, '255,255,255', 2);
            this.shake = Math.max(this.shake, 4);
            this.flash('200,240,255', 0.3);
            this.divine = 1;
            break;
          }
          case 'bolt': {
            this.bolts.push({ pts: ev.pts, life: 0.45, max: 0.45, sx: ev.pts[0].x + (Math.random() - 0.5) * 120 });
            for (const p of ev.pts) {
              this.burst(p.x, p.y, 8, { kind: 'spark', speed: 180, life: 0.3, size: 2, color: '#d8f0ff', add: true });
              this.decal(p.x, p.y, 10, 'rgba(20,20,30,0.3)', 'scorch');
            }
            this.shake = Math.max(this.shake, 3.5);
            this.flash('220,235,255', 0.55);
            this.divine = 1;
            break;
          }
          case 'shieldOn': {
            this.ring(B.x, B.y, 30, C.POWERS.shield.radius, 0.6, '255,225,130', 6);
            this.flash('255,236,170', 0.35);
            this.divine = 1;
            break;
          }
          case 'place': {
            this.ring(ev.x, ev.y, 6, 30, 0.35, '255,255,255', 2);
            this.burst(ev.x, ev.y, 8, { kind: 'smoke', speed: 50, life: 0.5, size: 4, grow: 8, color: '230,220,200', drag: 3 });
            break;
          }
          case 'upgrade': {
            this.burst(ev.x, ev.y, 16, { kind: 'star', speed: 70, life: 0.8, size: 3.5, color: '#ffd766', add: true, vz: 60 });
            this.ring(ev.x, ev.y, 10, 36, 0.4, '255,215,100', 3);
            break;
          }
          case 'sell': {
            this.text(ev.x, ev.y - 16, '+' + ev.value, '#ffd766', 22);
            this.burst(ev.x, ev.y, 10, { kind: 'smoke', speed: 50, life: 0.5, size: 5, grow: 8, color: '230,220,200', drag: 3 });
            break;
          }
          case 'waveStart': {
            const spec = GT.Waves.build(ev.wave, world.seed);
            const used = new Set(spec.list.map((s) => s.nest));
            used.forEach((i) => { this.nestPulse[i] = 3; });
            this.divine = Math.max(this.divine, 0.4);
            break;
          }
          case 'newNest': this.nestPulse[ev.nest] = 6; break;
          case 'boss': this.shake = Math.max(this.shake, 2.5); this.nestPulse[this.nearestNest(ev.x, ev.y)] = 4; break;
          case 'brood': this.burst(ev.x, ev.y, 6, { kind: 'smoke', speed: 30, life: 0.6, size: 5, grow: 8, color: '160,120,80', drag: 2 }); break;
          case 'lose': this.shake = 6; this.flash('200,40,20', 0.5); break;
          case 'win': this.divine = 1; this.flash('255,240,190', 0.6); break;
          default: break;
        }
      }
    }

    nearestNest(x, y) {
      let bi = 0, bd = Infinity;
      C.NESTS.forEach((n, i) => { const d = U.dist2(x, y, n.x, n.y); if (d < bd) { bd = d; bi = i; } });
      return bi;
    }

    flash(color, a) {
      this.flashColor = color;
      this.flashA = Math.max(this.flashA, a);
    }

    // ---------------------------------------------------------------- frame
    render(world, dt, ui) {
      this.time += dt;
      const ctx = this.ctx, v = this.view, dpr = v.dpr;
      this.ensureBackground(world);
      this.ensureBread(world);

      let sx = 0, sy = 0;
      if (this.shake > 0.2 && !ui.reducedMotion) {
        sx = (Math.random() * 2 - 1) * this.shake;
        sy = (Math.random() * 2 - 1) * this.shake;
      }
      this.shake = this.shake > 0.2 ? this.shake * Math.pow(0.002, dt) : 0;

      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = '#5d8c36';
      ctx.fillRect(0, 0, this.cv.width, this.cv.height);
      const bv = this.bgView || v;
      const r = v.s / bv.s;
      ctx.drawImage(this.bg, (v.ox - bv.ox * r + sx) * dpr, (v.oy - bv.oy * r + sy) * dpr, this.bg.width * r, this.bg.height * r);
      const k = v.s * dpr;
      ctx.setTransform(k, 0, 0, k, (v.ox + sx) * dpr, (v.oy + sy) * dpr);

      this.drawNestMarkers(ctx, world, ui, dt);
      this.drawPuddles(ctx, world);
      this.drawDecals(ctx, dt);
      this.drawHalo(ctx, world);
      this.drawBread(ctx, world, dt);

      S.drawAntShadows(ctx, world.ants, false);
      for (const a of world.ants) if (!a.air) S.drawAnt(ctx, a, this.time);

      if (ui.selected) this.drawRange(ctx, ui.selected.x, ui.selected.y, ui.selected.type, ui.selected.level, true, true);
      for (const u of world.units) S.drawUnit(ctx, u, this.time);
      this.drawShells(ctx, world);

      S.drawAntShadows(ctx, world.ants, true);
      for (const a of world.ants) if (a.air) S.drawAnt(ctx, a, this.time);
      for (const a of world.ants) if (a.boss || a.hp < a.maxHp) S.drawAntHealth(ctx, a);

      this.drawShield(ctx, world);
      this.emitContinuous(world, dt);
      this.drawDrops(ctx, world);
      this.updateDrawParts(ctx, dt);
      this.drawTracers(ctx, dt);
      this.drawBolts(ctx, dt);
      this.drawRings(ctx, dt);
      this.drawCrumbs(ctx, dt);
      this.drawTexts(ctx, dt);
      this.drawGodRays(ctx, world, dt);

      if (ui.ghost) this.drawGhost(ctx, world, ui.ghost);
      if (ui.targeting && ui.pointer) this.drawTarget(ctx, ui.pointer);

      ctx.setTransform(1, 0, 0, 1, 0, 0);
      if (world.bread.hp / world.bread.max < 0.3 && world.phase === 'wave') {
        const pulse = 0.5 + 0.5 * Math.sin(this.time * 6);
        const W = this.cv.width, H = this.cv.height;
        const g = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.max(W, H) * 0.75);
        g.addColorStop(0, 'rgba(200,30,20,0)');
        g.addColorStop(1, 'rgba(200,30,20,' + (0.18 + pulse * 0.18).toFixed(3) + ')');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, W, H);
      }
      if (this.flashA > 0.01) {
        ctx.fillStyle = 'rgba(' + this.flashColor + ',' + this.flashA.toFixed(3) + ')';
        ctx.fillRect(0, 0, this.cv.width, this.cv.height);
        this.flashA *= Math.pow(0.002, dt);
      } else this.flashA = 0;
    }

    drawNestMarkers(ctx, world, ui, dt) {
      C.NESTS.forEach((n, i) => {
        let a = 0;
        if (this.nestPulse[i] > 0) { this.nestPulse[i] -= dt; a = Math.min(1, this.nestPulse[i]); }
        if (ui.nextNests && ui.nextNests.has(i)) a = Math.max(a, 0.55);
        if (a <= 0) return;
        const p = (this.time * 1.4) % 1;
        ctx.strokeStyle = 'rgba(235,70,45,' + (a * (1 - p) * 0.9).toFixed(3) + ')';
        ctx.lineWidth = 4;
        S.ellipse(ctx, n.x, n.y, 30 + p * 34, (30 + p * 34) * 0.86);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(235,70,45,' + (a * 0.7).toFixed(3) + ')';
        ctx.lineWidth = 2.5;
        S.ellipse(ctx, n.x, n.y, 44, 38);
        ctx.stroke();
      });
    }

    drawPuddles(ctx, world) {
      for (const p of world.puddles) {
        const f = U.clamp(p.life / p.max, 0, 1);
        const a = Math.min(1, f * 2.5);
        const g = ctx.createRadialGradient(p.x, p.y, p.r * 0.1, p.x, p.y, p.r);
        g.addColorStop(0, 'rgba(120,205,255,' + (0.42 * a).toFixed(3) + ')');
        g.addColorStop(0.75, 'rgba(90,175,240,' + (0.3 * a).toFixed(3) + ')');
        g.addColorStop(1, 'rgba(90,175,240,0)');
        ctx.fillStyle = g;
        S.ellipse(ctx, p.x, p.y, p.r, p.r * 0.9);
        ctx.fill();
        ctx.strokeStyle = 'rgba(230,248,255,' + (0.35 * a).toFixed(3) + ')';
        ctx.lineWidth = 1.5;
        for (let k = 0; k < 2; k++) {
          const t = (this.time * 0.6 + k * 0.5) % 1;
          S.ellipse(ctx, p.x, p.y, p.r * t, p.r * t * 0.9);
          ctx.stroke();
        }
      }
    }

    drawDecals(ctx, dt) {
      for (const d of this.decals) {
        d.life -= dt;
        const a = U.clamp(d.life / 5, 0, 1);
        if (a <= 0) continue;
        ctx.globalAlpha = a;
        if (d.kind === 'scorch') {
          const g = ctx.createRadialGradient(d.x, d.y, 0, d.x, d.y, d.r);
          g.addColorStop(0, d.color);
          g.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = g;
          S.ellipse(ctx, d.x, d.y, d.r, d.r * 0.9);
          ctx.fill();
        } else {
          ctx.fillStyle = d.color;
          ctx.beginPath();
          for (const b of d.blobs) { ctx.moveTo(d.x + b[0] + b[2], d.y + b[1]); ctx.arc(d.x + b[0], d.y + b[1], b[2], 0, TAU); }
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
      if (this.decals.length && this.decals[0].life <= 0) this.decals = this.decals.filter((d) => d.life > 0);
    }

    drawHalo(ctx, world) {
      const hpF = world.bread.hp / world.bread.max;
      const pulse = 0.75 + 0.25 * Math.sin(this.time * (hpF < 0.3 ? 7 : 2));
      const r = Math.round(U.lerp(255, 255, hpF)), gC = Math.round(U.lerp(90, 222, hpF)), bC = Math.round(U.lerp(60, 130, hpF));
      const a = (0.1 + this.divine * 0.22) * pulse;
      const g = ctx.createRadialGradient(B.x, B.y, 30, B.x, B.y, 165);
      g.addColorStop(0, 'rgba(' + r + ',' + gC + ',' + bC + ',' + a.toFixed(3) + ')');
      g.addColorStop(1, 'rgba(' + r + ',' + gC + ',' + bC + ',0)');
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = g;
      S.ellipse(ctx, B.x, B.y, 165, 140);
      ctx.fill();
      ctx.globalCompositeOperation = 'source-over';
    }

    drawBread(ctx, world, dt) {
      if (this.breadJiggle > 0) this.breadJiggle -= dt;
      const j = this.breadJiggle > 0 ? Math.sin(this.breadJiggle * 60) * this.breadJiggle * 0.05 : 0;
      ctx.fillStyle = 'rgba(50,25,5,0.35)';
      S.ellipse(ctx, B.x + 5, B.y + 9, B.rx + 4, B.ry + 3);
      ctx.fill();
      const d = this.breadDims;
      ctx.save();
      ctx.translate(B.x, B.y);
      ctx.scale(1 + j, 1 - j);
      ctx.drawImage(this.breadCv, -d.w / 2, -d.h / 2, d.w, d.h);
      if (world.bread.hitT > 0) {
        ctx.globalAlpha = Math.min(0.35, world.bread.hitT * 1.4);
        ctx.fillStyle = '#ff5a3c';
        S.ellipse(ctx, 0, 0, B.rx, B.ry);
        ctx.fill();
      }
      ctx.restore();
    }

    drawShield(ctx, world) {
      const t = world.bread.shield;
      if (t <= 0) return;
      const R = C.POWERS.shield.radius;
      const blink = t < 1.5 ? (Math.sin(this.time * 30) > 0 ? 1 : 0.4) : 1;
      const g = ctx.createRadialGradient(B.x, B.y, R * 0.3, B.x, B.y, R);
      g.addColorStop(0, 'rgba(255,230,140,0)');
      g.addColorStop(0.8, 'rgba(255,230,140,' + (0.1 * blink).toFixed(3) + ')');
      g.addColorStop(1, 'rgba(255,240,170,' + (0.3 * blink).toFixed(3) + ')');
      ctx.fillStyle = g;
      S.ellipse(ctx, B.x, B.y, R, R);
      ctx.fill();
      ctx.save();
      ctx.strokeStyle = 'rgba(255,236,160,' + (0.85 * blink).toFixed(3) + ')';
      ctx.lineWidth = 3;
      ctx.setLineDash([22, 10]);
      ctx.lineDashOffset = -this.time * 40;
      S.ellipse(ctx, B.x, B.y, R, R);
      ctx.stroke();
      ctx.setLineDash([4, 14]);
      ctx.lineDashOffset = this.time * 30;
      ctx.lineWidth = 2;
      S.ellipse(ctx, B.x, B.y, R - 10, R - 10);
      ctx.stroke();
      ctx.restore();
    }

    drawShells(ctx, world) {
      for (const s of world.shells) {
        const f = s.t / s.dur;
        const x = U.lerp(s.x0, s.x1, f), y = U.lerp(s.y0, s.y1, f);
        const h = Math.sin(f * Math.PI) * 110;
        ctx.fillStyle = 'rgba(0,0,0,' + (0.15 + f * 0.15).toFixed(3) + ')';
        S.ellipse(ctx, x, y, 4 + f * 2, 3 + f * 1.5);
        ctx.fill();
        ctx.fillStyle = '#2b2f36';
        S.ellipse(ctx, x, y - h, 4.5, 4.5);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.4)';
        S.ellipse(ctx, x - 1.3, y - h - 1.3, 1.4, 1.4);
        ctx.fill();
        if (f > 0.55) {
          ctx.strokeStyle = 'rgba(255,90,60,' + ((f - 0.55) * 1.6).toFixed(3) + ')';
          ctx.lineWidth = 1.5;
          S.ellipse(ctx, s.x1, s.y1, s.splash * (1.2 - f * 0.4), s.splash * (1.2 - f * 0.4) * 0.9);
          ctx.stroke();
        }
      }
    }

    drawDrops(ctx, world) {
      const R = C.POWERS.tear.radius;
      for (const d of world.drops) {
        const f = U.clamp(d.t / d.dur, 0, 1);
        const h = (1 - f) * (1 - f) * 760;
        ctx.strokeStyle = 'rgba(170,230,255,' + (0.35 + f * 0.5).toFixed(3) + ')';
        ctx.lineWidth = 2.5;
        ctx.save();
        ctx.setLineDash([10, 8]);
        ctx.lineDashOffset = this.time * 30;
        S.ellipse(ctx, d.x, d.y, R, R * 0.9);
        ctx.stroke();
        ctx.restore();
        ctx.fillStyle = 'rgba(20,50,80,' + (0.1 + f * 0.3).toFixed(3) + ')';
        S.ellipse(ctx, d.x, d.y, 8 + f * 22, (8 + f * 22) * 0.6);
        ctx.fill();
        S.drawTeardrop(ctx, d.x, d.y - h, 13 + f * 5, 1);
        if (Math.random() < 0.7) this.part({ kind: 'star', x: d.x + (Math.random() - 0.5) * 10, y: d.y - h - 8, vx: 0, vy: -20, z: 0, vz: 0, life: 0.4, size: 2.2, color: '#d8f4ff', add: true, grow: 0, drag: 0 });
      }
    }

    emitContinuous(world, dt) {
      const n = dt * 60;
      for (const u of world.units) {
        if (!u.firing) continue;
        const d = C.UNITS[u.type];
        const st = C.unitStats(u.type, u.level);
        const bx = u.x + Math.cos(u.aim) * (d.barrel + 1), by = u.y + Math.sin(u.aim) * (d.barrel + 1);
        const count = Math.max(1, Math.round(n * 2.5));
        for (let i = 0; i < count; i++) {
          const an = u.aim + (Math.random() - 0.5) * st.cone * 1.6;
          const life = 0.3 + Math.random() * 0.15;
          const sp = st.range / life * (0.75 + Math.random() * 0.3);
          this.part({ kind: 'fire', x: bx, y: by, vx: Math.cos(an) * sp, vy: Math.sin(an) * sp, z: 0, vz: 0, life, size: 3, grow: 22, add: true, drag: 1.2, color: null, rot: 0 });
        }
      }
      for (const a of world.ants) {
        if (a.burnT > 0 && Math.random() < dt * 10) {
          this.part({ kind: 'fire', x: a.x + (Math.random() - 0.5) * 8, y: a.y + (Math.random() - 0.5) * 8, vx: 0, vy: -25, z: 0, vz: 0, life: 0.35, size: 2.5, grow: 8, add: true, drag: 0, color: null, rot: 0 });
        }
      }
    }

    updateDrawParts(ctx, dt) {
      const ps = this.parts;
      let j = 0;
      for (let i = 0; i < ps.length; i++) {
        const p = ps[i];
        p.life -= dt;
        if (p.life <= 0) continue;
        if (p.drag) { const f = Math.max(0, 1 - p.drag * dt); p.vx *= f; p.vy *= f; }
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        if (p.vz || p.z) {
          p.vz -= 480 * dt;
          p.z += p.vz * dt;
          if (p.z < 0) { p.z = 0; p.vz = -p.vz * 0.3; p.vx *= 0.6; p.vy *= 0.6; }
        }
        p.size += p.grow * dt;
        ps[j++] = p;
      }
      ps.length = j;

      for (const p of ps) {
        const f = p.life / p.max;
        const y = p.y - (p.z || 0);
        switch (p.kind) {
          case 'fire': {
            const ci = Math.min(FIRE_COLORS.length - 1, Math.floor((1 - f) * FIRE_COLORS.length));
            ctx.globalCompositeOperation = 'lighter';
            ctx.globalAlpha = Math.min(1, f * 1.4) * 0.75;
            ctx.fillStyle = FIRE_COLORS[ci];
            S.ellipse(ctx, p.x, y, p.size, p.size);
            ctx.fill();
            break;
          }
          case 'smoke':
            ctx.globalCompositeOperation = 'source-over';
            ctx.globalAlpha = f * 0.35;
            ctx.fillStyle = 'rgb(' + p.color + ')';
            S.ellipse(ctx, p.x, y, p.size, p.size);
            ctx.fill();
            break;
          case 'spark':
            ctx.globalCompositeOperation = 'lighter';
            ctx.globalAlpha = f;
            ctx.strokeStyle = p.color;
            ctx.lineWidth = p.size;
            ctx.beginPath();
            ctx.moveTo(p.x, y);
            ctx.lineTo(p.x - p.vx * 0.03, y - p.vy * 0.03);
            ctx.stroke();
            break;
          case 'star': {
            ctx.globalCompositeOperation = 'lighter';
            ctx.globalAlpha = f;
            ctx.fillStyle = p.color;
            const s = p.size;
            ctx.beginPath();
            ctx.moveTo(p.x, y - s * 1.6); ctx.lineTo(p.x + s * 0.4, y - s * 0.4);
            ctx.lineTo(p.x + s * 1.6, y); ctx.lineTo(p.x + s * 0.4, y + s * 0.4);
            ctx.lineTo(p.x, y + s * 1.6); ctx.lineTo(p.x - s * 0.4, y + s * 0.4);
            ctx.lineTo(p.x - s * 1.6, y); ctx.lineTo(p.x - s * 0.4, y - s * 0.4);
            ctx.closePath();
            ctx.fill();
            break;
          }
          case 'leg':
            ctx.globalCompositeOperation = 'source-over';
            ctx.globalAlpha = Math.min(1, f * 2);
            ctx.strokeStyle = p.color;
            ctx.lineWidth = 1.2;
            p.rot += dt * 12;
            ctx.beginPath();
            ctx.moveTo(p.x - Math.cos(p.rot) * p.size, y - Math.sin(p.rot) * p.size);
            ctx.lineTo(p.x + Math.cos(p.rot) * p.size, y + Math.sin(p.rot) * p.size);
            ctx.stroke();
            break;
          default: // dot, drop, crumb
            ctx.globalCompositeOperation = 'source-over';
            ctx.globalAlpha = Math.min(1, f * 2);
            ctx.fillStyle = p.color;
            S.ellipse(ctx, p.x, y, p.size, p.size);
            ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    }

    drawTracers(ctx, dt) {
      ctx.lineCap = 'round';
      for (const t of this.tracers) {
        t.life -= dt;
        if (t.life <= 0) continue;
        const f = t.life / t.max;
        ctx.strokeStyle = 'rgba(' + t.color + ',' + f.toFixed(3) + ')';
        ctx.lineWidth = t.w;
        ctx.beginPath();
        const sx = U.lerp(t.x2, t.x1, f), sy = U.lerp(t.y2, t.y1, f);
        ctx.moveTo(sx, sy);
        ctx.lineTo(t.x2, t.y2);
        ctx.stroke();
      }
      if (this.tracers.length) this.tracers = this.tracers.filter((t) => t.life > 0);
    }

    jagged(pts, spread) {
      const out = [pts[0]];
      for (let i = 1; i < pts.length; i++) {
        const a = pts[i - 1], b = pts[i];
        const len = U.dist(a.x, a.y, b.x, b.y);
        const n = Math.max(2, Math.round(len / 26));
        const nx = -(b.y - a.y) / (len || 1), ny = (b.x - a.x) / (len || 1);
        for (let k = 1; k < n; k++) {
          const t = k / n, o = (Math.random() - 0.5) * spread;
          out.push({ x: U.lerp(a.x, b.x, t) + nx * o, y: U.lerp(a.y, b.y, t) + ny * o });
        }
        out.push(b);
      }
      return out;
    }

    drawBolts(ctx, dt) {
      for (const b of this.bolts) {
        b.life -= dt;
        if (b.life <= 0) continue;
        const f = b.life / b.max;
        const top = { x: b.sx, y: -this.view.oy / this.view.s - 40 };
        const path = this.jagged([top].concat(b.pts), 26);
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.globalCompositeOperation = 'lighter';
        const passes = [[12, 'rgba(120,170,255,' + (0.25 * f).toFixed(3) + ')'], [5, 'rgba(180,215,255,' + (0.6 * f).toFixed(3) + ')'], [2, 'rgba(255,255,255,' + f.toFixed(3) + ')']];
        for (const [w, col] of passes) {
          ctx.strokeStyle = col;
          ctx.lineWidth = w;
          ctx.beginPath();
          path.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
          ctx.stroke();
        }
        ctx.globalCompositeOperation = 'source-over';
      }
      if (this.bolts.length) this.bolts = this.bolts.filter((b) => b.life > 0);
    }

    drawRings(ctx, dt) {
      for (const r of this.rings) {
        r.life -= dt;
        if (r.life <= 0) continue;
        const f = r.life / r.max;
        const rad = U.lerp(r.r1, r.r0, f);
        ctx.strokeStyle = 'rgba(' + r.color + ',' + (f * 0.9).toFixed(3) + ')';
        ctx.lineWidth = r.w * f + 0.5;
        S.ellipse(ctx, r.x, r.y, rad, rad * 0.92);
        ctx.stroke();
      }
      if (this.rings.length) this.rings = this.rings.filter((r) => r.life > 0);
    }

    drawCrumbs(ctx, dt) {
      for (const c of this.crumbs) {
        c.t += dt;
        const f = U.clamp(c.t / c.dur, 0, 1);
        const e = U.easeOutCubic(f);
        const x = U.lerp(c.x0, B.x, e), y = U.lerp(c.y0, B.y, e) - Math.sin(f * Math.PI) * 70;
        ctx.fillStyle = '#f0c577';
        S.ellipse(ctx, x, y, 4, 3.4);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,240,200,0.9)';
        S.ellipse(ctx, x - 1, y - 1, 1.4, 1.1);
        ctx.fill();
        if (f >= 1 && !c.done) {
          c.done = true;
          this.text(B.x, B.y - 50, '+' + c.amount, '#9eea6a', 24);
          this.burst(B.x, B.y, 8, { kind: 'star', speed: 60, life: 0.5, size: 3, color: '#fff0b0', add: true });
        }
      }
      if (this.crumbs.length) this.crumbs = this.crumbs.filter((c) => !c.done);
    }

    drawTexts(ctx, dt) {
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (const t of this.texts) {
        t.life -= dt;
        if (t.life <= 0) continue;
        const f = t.life / t.max;
        const y = t.y - (1 - f) * 34;
        ctx.globalAlpha = Math.min(1, f * 2.5);
        ctx.font = '700 ' + t.size + 'px ' + TEXT_FONT;
        ctx.lineWidth = 4;
        ctx.strokeStyle = 'rgba(30,18,6,0.85)';
        ctx.strokeText(t.str, t.x, y);
        ctx.fillStyle = t.color;
        ctx.fillText(t.str, t.x, y);
      }
      ctx.globalAlpha = 1;
      if (this.texts.length) this.texts = this.texts.filter((t) => t.life > 0);
    }

    drawGodRays(ctx, world, dt) {
      this.divine = Math.max(0, this.divine - dt * 0.5);
      const I = 1 + this.divine * 2.2;
      const topY = -this.view.oy / this.view.s - 60;
      const g = ctx.createLinearGradient(0, topY, 0, B.y + 150);
      g.addColorStop(0, 'rgba(255,238,180,0)');
      g.addColorStop(0.55, 'rgba(255,238,180,' + (0.03 * I).toFixed(3) + ')');
      g.addColorStop(0.85, 'rgba(255,238,180,' + (0.045 * I).toFixed(3) + ')');
      g.addColorStop(1, 'rgba(255,238,180,0)');
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = g;
      const t = this.time;
      for (let i = 0; i < 4; i++) {
        const sway = Math.sin(t * 0.3 + i * 1.7) * 40;
        const cx = B.x + (i - 1.5) * 50 + sway;
        const w0 = 12 + i * 4, w1 = 50 + Math.sin(t * 0.5 + i) * 18;
        ctx.beginPath();
        ctx.moveTo(B.x + (i - 1.5) * 18 - w0, topY);
        ctx.lineTo(B.x + (i - 1.5) * 18 + w0, topY);
        ctx.lineTo(cx + w1, B.y + 150);
        ctx.lineTo(cx - w1, B.y + 150);
        ctx.closePath();
        ctx.fill();
      }
      ctx.globalCompositeOperation = 'source-over';
    }

    drawRange(ctx, x, y, type, level, ok, solid) {
      const st = C.unitStats(type, level);
      const d = C.UNITS[type];
      const col = ok ? '255,244,200' : '255,90,70';
      ctx.fillStyle = 'rgba(' + col + ',' + (solid ? 0.1 : 0.08) + ')';
      S.ellipse(ctx, x, y, st.range, st.range);
      ctx.fill();
      ctx.save();
      ctx.setLineDash([10, 7]);
      ctx.lineDashOffset = -this.time * 20;
      ctx.strokeStyle = 'rgba(' + col + ',0.8)';
      ctx.lineWidth = 2;
      ctx.stroke();
      if (d.minRange) {
        S.ellipse(ctx, x, y, d.minRange, d.minRange);
        ctx.strokeStyle = 'rgba(' + col + ',0.4)';
        ctx.stroke();
      }
      ctx.restore();
      if (solid) {
        const p = 0.5 + 0.5 * Math.sin(this.time * 5);
        ctx.strokeStyle = 'rgba(255,215,100,' + (0.6 + p * 0.4).toFixed(3) + ')';
        ctx.lineWidth = 3;
        S.ellipse(ctx, x, y, 22 + p * 2, 22 + p * 2);
        ctx.stroke();
      }
    }

    drawGhost(ctx, world, g) {
      this.drawRange(ctx, g.x, g.y, g.type, 1, !g.err, false);
      ctx.globalAlpha = g.err ? 0.45 : 0.8;
      S.drawUnit(ctx, { type: g.type, x: g.x, y: g.y, level: 1, aim: U.angleTo(B.x, B.y, g.x, g.y), recoil: 0, flash: 0 }, this.time);
      ctx.globalAlpha = 1;
      if (g.err) {
        ctx.strokeStyle = '#ff5a46';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(g.x - 9, g.y - 9); ctx.lineTo(g.x + 9, g.y + 9);
        ctx.moveTo(g.x + 9, g.y - 9); ctx.lineTo(g.x - 9, g.y + 9);
        ctx.stroke();
      }
    }

    drawTarget(ctx, p) {
      const R = C.POWERS.tear.radius;
      ctx.save();
      ctx.fillStyle = 'rgba(150,220,255,0.12)';
      S.ellipse(ctx, p.x, p.y, R, R * 0.9);
      ctx.fill();
      ctx.setLineDash([12, 8]);
      ctx.lineDashOffset = -this.time * 40;
      ctx.strokeStyle = 'rgba(190,238,255,0.9)';
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.moveTo(p.x - 14, p.y); ctx.lineTo(p.x + 14, p.y);
      ctx.moveTo(p.x, p.y - 14); ctx.lineTo(p.x, p.y + 14);
      ctx.stroke();
      ctx.restore();
    }
  }

  GT.Renderer = Renderer;
})(globalThis.GT = globalThis.GT || {});
