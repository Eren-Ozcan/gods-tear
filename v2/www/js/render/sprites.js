// Procedural sprite drawing: ants, toy soldiers, bread loaf, nests, picnic scenery.
(function (GT) {
  'use strict';

  const U = GT.U;
  const C = GT.Config;
  const B = C.BREAD;
  const TAU = U.TAU;
  const ANT_SCALE = 1.25;

  function ellipse(ctx, x, y, rx, ry, rot) {
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, rot || 0, 0, TAU);
  }

  // ---------------------------------------------------------------- ants
  const ANT_PAL = {
    worker: { gaster: '#231913', body: '#2d2119', head: '#2d2119', leg: '#1a120d', hi: 'rgba(255,238,215,0.24)' },
    fire: { gaster: '#5e160c', body: '#b8361e', head: '#c63d21', leg: '#4a120a', hi: 'rgba(255,220,180,0.32)' },
    soldier: { gaster: '#2a1e16', body: '#3b2b1f', head: '#4a3420', leg: '#1d140e', hi: 'rgba(255,228,196,0.24)' },
    flyer: { gaster: '#2d2522', body: '#3c312b', head: '#3c312b', leg: '#211a16', hi: 'rgba(255,255,255,0.24)', wing: 'rgba(214,232,255,0.45)' },
    queen: { gaster: '#40210f', body: '#553219', head: '#5e391c', leg: '#27160b', hi: 'rgba(255,220,180,0.28)', wing: 'rgba(235,222,196,0.4)', crown: '#f2c14e' },
    empress: { gaster: '#2b1236', body: '#401d4b', head: '#4c2355', leg: '#1a0b20', hi: 'rgba(240,205,255,0.32)', wing: 'rgba(232,206,255,0.4)', crown: '#ffd966' },
  };

  function antScale(a) { return a.def.size * ANT_SCALE; }

  // Batched soft shadows under a list of ants (ground or air)
  function drawAntShadows(ctx, ants, air) {
    ctx.fillStyle = air ? 'rgba(20,30,10,0.16)' : 'rgba(20,25,10,0.26)';
    ctx.beginPath();
    for (const a of ants) {
      if (a.air !== air) continue;
      const s = antScale(a);
      const ox = air ? 10 : 2, oy = air ? 18 : 3;
      const rx = 12 * s, ry = 5.5 * s;
      const x = a.x + ox, y = a.y + oy;
      ctx.moveTo(x + Math.cos(a.ang) * rx, y + Math.sin(a.ang) * rx);
      ctx.ellipse(x, y, rx, ry, a.ang, 0, TAU);
    }
    ctx.fill();
  }

  function drawAnt(ctx, a, time) {
    const P = ANT_PAL[a.type];
    const s = antScale(a);
    const flash = a.hitT > 0;
    const boss = a.boss;
    ctx.save();
    ctx.translate(a.x, a.y);
    ctx.rotate(a.ang);
    ctx.scale(s, s);

    // legs: alternating tripod gait; flyers tuck them in
    ctx.strokeStyle = flash ? '#ffffff' : P.leg;
    ctx.lineWidth = boss ? 1.4 : 1.15;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    const L = a.air ? 0.62 : 1;
    for (let i = 0; i < 3; i++) {
      const bx = 1.6 - i * 1.7;
      const baseAng = i === 0 ? 0.75 : i === 1 ? 1.55 : 2.35;
      for (let side = -1; side <= 1; side += 2) {
        const ph = a.walk + ((i + (side > 0 ? 1 : 0)) % 2) * Math.PI;
        const sw = a.air ? 0.3 : Math.sin(ph) * 0.38;
        const ang = side * (baseAng + sw);
        const kx = bx + Math.cos(ang) * 5.2 * L, ky = Math.sin(ang) * 5.2 * L;
        const bend = side * (i === 0 ? -0.55 : i === 2 ? 0.55 : 0.2);
        ctx.moveTo(bx, 0);
        ctx.lineTo(kx, ky);
        ctx.lineTo(kx + Math.cos(ang + bend) * 5.5 * L, ky + Math.sin(ang + bend) * 5.5 * L);
      }
    }
    ctx.stroke();

    // abdomen
    const gx = boss ? -11 : -8.5, grx = boss ? 9.5 : 6.8, gry = boss ? 6.3 : 5.2;
    ctx.fillStyle = flash ? '#ffffff' : P.gaster;
    ellipse(ctx, gx, 0, grx, gry);
    ctx.fill();
    if (boss && !flash) {
      ctx.strokeStyle = a.type === 'empress' ? 'rgba(230,185,60,0.55)' : 'rgba(255,210,160,0.18)';
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      for (let k = 0; k < 4; k++) {
        const x = gx - 5 + k * 3;
        ctx.moveTo(x, -gry * 0.85);
        ctx.quadraticCurveTo(x - 1.5, 0, x, gry * 0.85);
      }
      ctx.stroke();
    }
    // waist + thorax
    ctx.fillStyle = flash ? '#ffffff' : P.body;
    ellipse(ctx, -3.1, 0, 1.7, 1.35);
    ctx.fill();
    ellipse(ctx, 0.3, 0, 3.9, 2.5);
    ctx.fill();
    // head
    const hr = a.type === 'soldier' ? 4.4 : boss ? 3.8 : 3.3;
    const hx = 5.2 + (hr - 3.3) * 1.2;
    ctx.fillStyle = flash ? '#ffffff' : P.head;
    ellipse(ctx, hx, 0, hr, hr * 0.95);
    ctx.fill();
    // mandibles
    if (a.type === 'soldier' || boss) {
      ctx.strokeStyle = flash ? '#ffffff' : '#120b07';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      const chew = a.state === 'bite' ? Math.sin(time * 18) * 0.6 : 0;
      ctx.moveTo(hx + hr * 0.7, -1.6);
      ctx.quadraticCurveTo(hx + hr + 2.8, -2.4 - chew, hx + hr + 2.6, -0.3);
      ctx.moveTo(hx + hr * 0.7, 1.6);
      ctx.quadraticCurveTo(hx + hr + 2.8, 2.4 + chew, hx + hr + 2.6, 0.3);
      ctx.stroke();
    }
    // glossy highlights
    if (!flash) {
      ctx.fillStyle = P.hi;
      ellipse(ctx, gx - 1, -gry * 0.4, grx * 0.45, gry * 0.28);
      ctx.fill();
      ellipse(ctx, hx - 0.6, -hr * 0.38, hr * 0.42, hr * 0.26);
      ctx.fill();
    }
    // antennae
    ctx.strokeStyle = flash ? '#ffffff' : P.leg;
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    const sway = Math.sin(time * 7 + a.phase) * 0.7;
    const tip = hx + hr * 0.6;
    for (let side = -1; side <= 1; side += 2) {
      ctx.moveTo(tip, side * 1.2);
      ctx.lineTo(tip + 3.4, side * (4 + sway * 0.4));
      ctx.lineTo(tip + 6.6, side * (2.6 + sway));
    }
    ctx.stroke();
    // stolen crumb in the jaws
    if (a.carry > 0) {
      ctx.fillStyle = '#ecc177';
      ellipse(ctx, tip + 3.4, 0, 3, 2.5);
      ctx.fill();
      ctx.fillStyle = '#b87a37';
      ellipse(ctx, tip + 4.2, 0.7, 1.2, 0.9);
      ctx.fill();
    }
    // wings
    if (P.wing && (a.air || boss)) {
      const flap = a.air ? 0.45 + Math.abs(Math.sin(time * 40 + a.phase)) * 0.55 : 0.75;
      ctx.fillStyle = P.wing;
      ctx.strokeStyle = 'rgba(255,255,255,0.4)';
      ctx.lineWidth = 0.5;
      for (let side = -1; side <= 1; side += 2) {
        ctx.save();
        ctx.translate(-0.5, side * 1.2);
        ctx.rotate(side * 2.6);
        ctx.scale(1, flap);
        ellipse(ctx, boss ? 6 : 8, 0, boss ? 6.5 : 8.5, 2.9);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
    }
    // boss crown
    if (P.crown) {
      ctx.fillStyle = P.crown;
      ctx.strokeStyle = '#7a5410';
      ctx.lineWidth = 0.5;
      ctx.beginPath();
      for (let k = 0; k < 10; k++) {
        const r = k % 2 ? 2 : 3.6;
        const an = (k / 10) * TAU;
        const x = hx - 0.5 + Math.cos(an) * r, y = Math.sin(an) * r;
        if (k) ctx.lineTo(x, y); else ctx.moveTo(x, y);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#c0392b';
      ellipse(ctx, hx - 0.5, 0, 0.9, 0.9);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawAntHealth(ctx, a) {
    const s = antScale(a);
    const w = a.boss ? 64 : 22 * s;
    const y = a.y - 16 * s - (a.air ? 6 : 0);
    const f = U.clamp(a.hp / a.maxHp, 0, 1);
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(a.x - w / 2 - 1, y - 1, w + 2, a.boss ? 6 : 4);
    ctx.fillStyle = f > 0.5 ? '#9ad14b' : f > 0.25 ? '#f2c14e' : '#e0503a';
    ctx.fillRect(a.x - w / 2, y, w * f, a.boss ? 4 : 2);
  }

  // ---------------------------------------------------------------- soldiers
  const UNIT_PAL = {
    rifle: { base: '#4a6622', body: '#62852c', helm: '#709636', dark: '#2f4217', hi: 'rgba(235,255,190,0.38)' },
    flamer: { base: '#8c7744', body: '#b39a5c', helm: '#c4ab6b', dark: '#5f4f2c', hi: 'rgba(255,246,214,0.45)' },
    sniper: { base: '#34432a', body: '#435631', helm: '#4f653a', dark: '#1f2917', hi: 'rgba(214,236,186,0.32)' },
    mortar: { base: '#475a78', body: '#5c7394', helm: '#6a83a6', dark: '#2d3a52', hi: 'rgba(220,235,255,0.42)' },
  };

  function drawChevrons(ctx, level) {
    if (level < 2) return;
    ctx.save();
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    for (let i = 0; i < level - 1; i++) {
      const y = 22 + i * 5;
      ctx.beginPath();
      ctx.moveTo(-6, y - 3);
      ctx.lineTo(0, y + 1);
      ctx.lineTo(6, y - 3);
      ctx.strokeStyle = '#3a2a08';
      ctx.lineWidth = 4;
      ctx.stroke();
      ctx.strokeStyle = '#f2c14e';
      ctx.lineWidth = 2.2;
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawMuzzle(ctx, x, y, size) {
    ctx.save();
    ctx.translate(x, y);
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = 'rgba(255,214,110,0.9)';
    ctx.beginPath();
    for (let k = 0; k < 8; k++) {
      const r = k % 2 ? size * 0.35 : size;
      const an = (k / 8) * TAU;
      if (k) ctx.lineTo(Math.cos(an) * r, Math.sin(an) * r); else ctx.moveTo(r, 0);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawUnit(ctx, u, time, noShadow) {
    const P = UNIT_PAL[u.type];
    ctx.save();
    ctx.translate(u.x, u.y);
    if (!noShadow) {
      ctx.fillStyle = 'rgba(15,20,5,0.3)';
      ellipse(ctx, 3, 5, 18, 16);
      ctx.fill();
    }
    // plastic stand
    ctx.fillStyle = P.base;
    ellipse(ctx, 0, 0, 17, 17);
    ctx.fill();
    ctx.strokeStyle = u.level >= 3 ? '#f2c14e' : P.dark;
    ctx.lineWidth = u.level >= 3 ? 2.4 : 1.5;
    ctx.stroke();
    ctx.fillStyle = P.hi;
    ellipse(ctx, -6, -8, 7, 3.5, -0.5);
    ctx.fill();

    ctx.save();
    ctx.rotate(u.aim);
    ctx.translate(-(u.recoil || 0) * 2.5, 0);
    ctx.lineCap = 'round';
    const fl = u.flash > 0;
    switch (u.type) {
      case 'rifle': {
        ctx.strokeStyle = '#5a3b1e'; ctx.lineWidth = 3.6;
        ctx.beginPath(); ctx.moveTo(-3, 3.6); ctx.lineTo(4, 3.6); ctx.stroke();
        ctx.strokeStyle = '#262a1a'; ctx.lineWidth = 2.8;
        ctx.beginPath(); ctx.moveTo(4, 3.6); ctx.lineTo(22, 3.6); ctx.stroke();
        body(ctx, P, 0, 6.5, 10, 6.6);
        hands(ctx, P, [[6, 4.4], [13, 3.9]]);
        if (fl) drawMuzzle(ctx, 24, 3.6, 7);
        break;
      }
      case 'sniper': {
        ctx.strokeStyle = '#1b1e14'; ctx.lineWidth = 2.4;
        ctx.beginPath(); ctx.moveTo(-2, 3); ctx.lineTo(31, 3); ctx.stroke();
        ctx.fillStyle = '#111';
        ctx.fillRect(9, 0.4, 8, 2);
        body(ctx, P, 0, 6.5, 10, 6.4);
        // ghillie tufts
        ctx.strokeStyle = '#2c3b1c'; ctx.lineWidth = 1.2;
        ctx.beginPath();
        for (let k = 0; k < 9; k++) {
          const an = (k / 9) * TAU + 0.3;
          ctx.moveTo(Math.cos(an) * 6, Math.sin(an) * 8);
          ctx.lineTo(Math.cos(an + 0.25) * 10, Math.sin(an + 0.25) * 12);
        }
        ctx.stroke();
        hands(ctx, P, [[5, 3.8], [11, 3.2]]);
        if (fl) drawMuzzle(ctx, 33, 3, 9);
        break;
      }
      case 'flamer': {
        // twin fuel tanks on the back
        for (let side = -1; side <= 1; side += 2) {
          ctx.fillStyle = '#b8452c';
          ellipse(ctx, -8.5, side * 4.3, 3.8, 3.4);
          ctx.fill();
          ctx.strokeStyle = '#6e2414'; ctx.lineWidth = 1; ctx.stroke();
          ctx.fillStyle = 'rgba(255,220,200,0.5)';
          ellipse(ctx, -9.5, side * 4.3 - 1.3, 1.4, 0.9);
          ctx.fill();
        }
        ctx.strokeStyle = '#3a3a3a'; ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.moveTo(-7, 6); ctx.quadraticCurveTo(-2, 10, 4, 5); ctx.stroke();
        ctx.strokeStyle = '#55595c'; ctx.lineWidth = 3.8;
        ctx.beginPath(); ctx.moveTo(3, 4.4); ctx.lineTo(19, 4.4); ctx.stroke();
        ctx.fillStyle = '#2b2d2f';
        ellipse(ctx, 19.5, 4.4, 2.2, 2.2); ctx.fill();
        body(ctx, P, 0, 6.3, 9.6, 6.5);
        hands(ctx, P, [[6, 5], [12, 4.4]]);
        if (!u.firing) {
          ctx.fillStyle = 'rgba(120,180,255,0.8)';
          ellipse(ctx, 21.5, 4.4, 1.4 + Math.sin(time * 30) * 0.4, 1.1); ctx.fill();
        }
        break;
      }
      case 'mortar': {
        ctx.strokeStyle = '#2b313b'; ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.moveTo(13, 0); ctx.lineTo(20, -7); ctx.moveTo(13, 0); ctx.lineTo(20, 7); ctx.stroke();
        ctx.fillStyle = '#3a414d';
        ellipse(ctx, 13, 0, 6.5, 6.5); ctx.fill();
        ctx.fillStyle = '#0d0f13';
        ellipse(ctx, 13, 0, 4, 4); ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.3)'; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.arc(13, 0, 5.6, -2.6, -1.2); ctx.stroke();
        body(ctx, P, -4, 6, 9, 6.2);
        hands(ctx, P, [[6, -4], [6, 4]]);
        if (fl) {
          ctx.fillStyle = 'rgba(230,230,230,0.7)';
          ellipse(ctx, 13, 0, 7, 7); ctx.fill();
        }
        break;
      }
    }
    ctx.restore();
    drawChevrons(ctx, u.level);
    ctx.restore();
  }

  function body(ctx, P, x, rx, ry, helmR) {
    ctx.fillStyle = P.body;
    ellipse(ctx, x - 1, 0, rx, ry);
    ctx.fill();
    ctx.strokeStyle = P.dark; ctx.lineWidth = 1; ctx.stroke();
    ctx.fillStyle = P.helm;
    ellipse(ctx, x, 0, helmR, helmR);
    ctx.fill();
    ctx.strokeStyle = P.dark; ctx.lineWidth = 1.2; ctx.stroke();
    ctx.fillStyle = P.hi;
    ellipse(ctx, x - 2, -2.2, helmR * 0.42, helmR * 0.28, -0.4);
    ctx.fill();
  }

  function hands(ctx, P, pts) {
    ctx.fillStyle = P.body;
    ctx.strokeStyle = P.dark;
    ctx.lineWidth = 0.8;
    for (const p of pts) { ellipse(ctx, p[0], p[1], 2.3, 2.3); ctx.fill(); ctx.stroke(); }
  }

  // ---------------------------------------------------------------- bread
  // Pre-planned bite marks, spread around the rim with the golden angle.
  const BITES = [];
  (function () {
    const rng = U.makeRng(4242);
    for (let i = 0; i < 24; i++) {
      const an = i * 2.39996 + rng() * 0.3;
      const depth = i < 12 ? 2 : -6 - rng() * 8; // later bites cut deeper into the loaf
      BITES.push({
        x: Math.cos(an) * (B.rx + depth),
        y: Math.sin(an) * (B.ry + depth * 0.7),
        r: 10 + rng() * 7 + (i >= 12 ? 3 : 0),
      });
    }
  })();

  function renderBread(canvas, bites, scale) {
    const pad = 14;
    const w = (B.rx + pad) * 2, h = (B.ry + pad) * 2;
    canvas.width = Math.ceil(w * scale);
    canvas.height = Math.ceil(h * scale);
    const ctx = canvas.getContext('2d');
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.translate(w / 2, h / 2);

    const g = ctx.createRadialGradient(-22, -20, 6, 0, 0, B.rx + 6);
    g.addColorStop(0, '#f3c676');
    g.addColorStop(0.5, '#d88f3b');
    g.addColorStop(0.85, '#b06521');
    g.addColorStop(1, '#8e4c15');
    ctx.fillStyle = g;
    ellipse(ctx, 0, 0, B.rx, B.ry);
    ctx.fill();

    // flour dusting
    const rng = U.makeRng(77);
    ctx.fillStyle = 'rgba(255,248,232,0.28)';
    for (let i = 0; i < 90; i++) {
      const an = rng() * TAU, rr = Math.sqrt(rng()) * 0.8;
      ellipse(ctx, Math.cos(an) * B.rx * rr - 8, Math.sin(an) * B.ry * rr - 6, 0.6 + rng() * 1.3, 0.6 + rng());
      ctx.fill();
    }

    // the long score along the somun, showing pale crumb inside
    ctx.save();
    ctx.rotate(-0.07);
    const cg = ctx.createLinearGradient(0, -10, 0, 6);
    cg.addColorStop(0, '#fbe7b5');
    cg.addColorStop(1, '#e7bf74');
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.moveTo(-54, 3);
    ctx.quadraticCurveTo(0, -15, 55, -3);
    ctx.quadraticCurveTo(0, 7, -54, 3);
    ctx.fill();
    ctx.strokeStyle = '#9b5a1e';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,236,190,0.7)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-50, 0);
    ctx.quadraticCurveTo(0, -17, 51, -6);
    ctx.stroke();
    ctx.restore();

    // crust rim
    ctx.strokeStyle = 'rgba(95,45,10,0.45)';
    ctx.lineWidth = 2.5;
    ellipse(ctx, 0, 0, B.rx - 1, B.ry - 1);
    ctx.stroke();

    // bites: cut out, then paint exposed crumb along the new edge
    const n = Math.min(bites, BITES.length);
    if (n > 0) {
      ctx.globalCompositeOperation = 'destination-out';
      for (let i = 0; i < n; i++) { const b = BITES[i]; ellipse(ctx, b.x, b.y, b.r, b.r); ctx.fill(); }
      ctx.globalCompositeOperation = 'source-atop';
      for (let i = 0; i < n; i++) {
        const b = BITES[i];
        ctx.strokeStyle = '#f5dca2';
        ctx.lineWidth = 6;
        ellipse(ctx, b.x, b.y, b.r + 2, b.r + 2);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(190,130,60,0.5)';
        ctx.lineWidth = 1.2;
        ellipse(ctx, b.x, b.y, b.r + 5, b.r + 5);
        ctx.stroke();
      }
      ctx.globalCompositeOperation = 'source-over';
    }
    return { w, h };
  }

  // ---------------------------------------------------------------- scenery
  function hashRng(x, y) {
    return U.makeRng((Math.imul(x | 0, 73856093) ^ Math.imul(y | 0, 19349663)) >>> 0);
  }

  function drawGrass(ctx, x0, y0, x1, y1) {
    ctx.fillStyle = '#5d8c36';
    ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
    // large soft patches
    const cell = 160;
    for (let cy = Math.floor(y0 / cell); cy <= Math.ceil(y1 / cell); cy++) {
      for (let cx = Math.floor(x0 / cell); cx <= Math.ceil(x1 / cell); cx++) {
        const r = hashRng(cx + 999, cy - 555);
        const x = cx * cell + r() * cell, y = cy * cell + r() * cell;
        const rad = 60 + r() * 110;
        const g = ctx.createRadialGradient(x, y, 0, x, y, rad);
        const dark = r() < 0.5;
        g.addColorStop(0, dark ? 'rgba(52,86,30,0.35)' : 'rgba(140,180,80,0.22)');
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
      }
    }
    // blades, batched per colour
    const colors = ['#4a7a2a', '#6b9e40', '#79ad4b', '#557f30', '#8cbd58'];
    const paths = colors.map(() => []);
    const step = 13;
    for (let cy = Math.floor(y0 / step); cy <= Math.ceil(y1 / step); cy++) {
      for (let cx = Math.floor(x0 / step); cx <= Math.ceil(x1 / step); cx++) {
        const r = hashRng(cx, cy);
        for (let k = 0; k < 2; k++) {
          const x = cx * step + r() * step, y = cy * step + r() * step;
          const len = 4 + r() * 7;
          const an = -Math.PI / 2 + (r() - 0.5) * 1.1;
          paths[(r() * colors.length) | 0].push(x, y, x + Math.cos(an) * len, y + Math.sin(an) * len);
        }
      }
    }
    ctx.lineCap = 'round';
    ctx.lineWidth = 1.5;
    colors.forEach((c, i) => {
      const p = paths[i];
      ctx.strokeStyle = c;
      ctx.beginPath();
      for (let k = 0; k < p.length; k += 4) { ctx.moveTo(p[k], p[k + 1]); ctx.lineTo(p[k + 2], p[k + 3]); }
      ctx.stroke();
    });
    // little flowers & pebbles
    const fc = 90;
    for (let cy = Math.floor(y0 / fc); cy <= Math.ceil(y1 / fc); cy++) {
      for (let cx = Math.floor(x0 / fc); cx <= Math.ceil(x1 / fc); cx++) {
        const r = hashRng(cx - 77, cy + 31);
        if (r() < 0.45) continue;
        const x = cx * fc + r() * fc, y = cy * fc + r() * fc;
        const kind = r();
        if (kind < 0.5) drawDaisy(ctx, x, y, 3 + r() * 2, r() < 0.7 ? '#fbf8ef' : '#f7d64a');
        else if (kind < 0.8) drawClover(ctx, x, y, 3 + r() * 2);
        else {
          ctx.fillStyle = r() < 0.5 ? '#a39a86' : '#8c8473';
          ellipse(ctx, x, y, 3 + r() * 3, 2 + r() * 2, r() * 3);
          ctx.fill();
          ctx.fillStyle = 'rgba(255,255,255,0.25)';
          ellipse(ctx, x - 1, y - 1, 1.4, 0.9);
          ctx.fill();
        }
      }
    }
  }

  function drawDaisy(ctx, x, y, r, color) {
    ctx.fillStyle = color;
    for (let k = 0; k < 6; k++) {
      const an = (k / 6) * TAU;
      ellipse(ctx, x + Math.cos(an) * r, y + Math.sin(an) * r, r * 0.7, r * 0.45, an);
      ctx.fill();
    }
    ctx.fillStyle = color === '#f7d64a' ? '#c77d18' : '#f2c231';
    ellipse(ctx, x, y, r * 0.55, r * 0.55);
    ctx.fill();
  }

  function drawClover(ctx, x, y, r) {
    ctx.fillStyle = '#3f6f24';
    for (let k = 0; k < 3; k++) {
      const an = (k / 3) * TAU - Math.PI / 2;
      ellipse(ctx, x + Math.cos(an) * r * 0.8, y + Math.sin(an) * r * 0.8, r * 0.75, r * 0.75);
      ctx.fill();
    }
  }

  function drawBlanket(ctx) {
    const cx = B.x, cy = B.y + 10, w = 500, h = 540;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-0.045);
    ctx.save();
    ctx.shadowColor = 'rgba(20,30,5,0.45)';
    ctx.shadowBlur = 18;
    ctx.shadowOffsetY = 6;
    ctx.fillStyle = '#f4e8cf';
    ctx.fillRect(-w / 2, -h / 2, w, h);
    ctx.restore();
    ctx.save();
    ctx.beginPath();
    ctx.rect(-w / 2, -h / 2, w, h);
    ctx.clip();
    const band = 28, period = 56;
    ctx.fillStyle = 'rgba(192,44,36,0.52)';
    for (let x = -w / 2; x < w / 2; x += period) ctx.fillRect(x, -h / 2, band, h);
    for (let y = -h / 2; y < h / 2; y += period) ctx.fillRect(-w / 2, y, w, band);
    // weave texture
    const rng = U.makeRng(99);
    ctx.strokeStyle = 'rgba(255,255,255,0.08)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = 0; i < 700; i++) {
      const x = -w / 2 + rng() * w, y = -h / 2 + rng() * h;
      ctx.moveTo(x, y); ctx.lineTo(x + 4, y);
    }
    ctx.stroke();
    // fold creases
    ctx.strokeStyle = 'rgba(80,30,20,0.12)';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(-w / 2, 8); ctx.lineTo(w / 2, -4); ctx.moveTo(-12, -h / 2); ctx.lineTo(4, h / 2); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.16)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-w / 2, 5); ctx.lineTo(w / 2, -7); ctx.moveTo(-15, -h / 2); ctx.lineTo(1, h / 2); ctx.stroke();
    // subtle edge darkening
    ctx.strokeStyle = 'rgba(90,30,20,0.18)';
    ctx.lineWidth = 10;
    ctx.strokeRect(-w / 2, -h / 2, w, h);
    ctx.restore();
    // fringe
    ctx.strokeStyle = '#efe0c2';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    for (let x = -w / 2 + 4; x < w / 2; x += 7) {
      ctx.moveTo(x, -h / 2); ctx.lineTo(x + 1, -h / 2 - 8);
      ctx.moveTo(x, h / 2); ctx.lineTo(x - 1, h / 2 + 8);
    }
    ctx.stroke();
    ctx.restore();
  }

  function drawBoard(ctx) {
    ctx.save();
    ctx.translate(B.x, B.y + 4);
    ctx.save();
    ctx.shadowColor = 'rgba(40,20,5,0.45)';
    ctx.shadowBlur = 14;
    ctx.shadowOffsetY = 6;
    const g = ctx.createRadialGradient(-30, -26, 10, 0, 0, 130);
    g.addColorStop(0, '#d9a164');
    g.addColorStop(1, '#a3693a');
    ctx.fillStyle = g;
    ellipse(ctx, 0, 0, 118, 88);
    ctx.fill();
    ctx.restore();
    ctx.strokeStyle = 'rgba(110,60,25,0.22)';
    ctx.lineWidth = 1.2;
    for (let k = 1; k < 7; k++) {
      ellipse(ctx, 6 - k * 1.2, 3, 16 * k, 12 * k * 0.95);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(80,40,15,0.5)';
    ctx.lineWidth = 3;
    ellipse(ctx, 0, 0, 116, 86);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,225,180,0.3)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, 0, 110, 80, 0, Math.PI * 1.05, Math.PI * 1.6);
    ctx.stroke();
    ctx.restore();
  }

  // Turkish tea glass on a saucer, plus a small plate of olives and cheese
  function drawPicnicProps(ctx) {
    // tea
    ctx.save();
    ctx.translate(528, 360);
    ctx.fillStyle = 'rgba(40,20,5,0.25)';
    ellipse(ctx, 3, 4, 25, 25); ctx.fill();
    ctx.fillStyle = '#fbf8f1';
    ellipse(ctx, 0, 0, 24, 24); ctx.fill();
    ctx.strokeStyle = '#c0392b'; ctx.lineWidth = 2.5;
    ellipse(ctx, 0, 0, 21.5, 21.5); ctx.stroke();
    ctx.strokeStyle = '#d9a93c'; ctx.lineWidth = 1;
    ellipse(ctx, 0, 0, 18.5, 18.5); ctx.stroke();
    const tg = ctx.createRadialGradient(-3, -3, 1, 0, 0, 13);
    tg.addColorStop(0, '#d0521f');
    tg.addColorStop(0.7, '#9a2f0f');
    tg.addColorStop(1, '#6d1f08');
    ctx.fillStyle = tg;
    ellipse(ctx, 0, 0, 12.5, 12.5); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 1.6;
    ellipse(ctx, 0, 0, 13.5, 13.5); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(0, 0, 9, -2.4, -1.5); ctx.stroke();
    ctx.strokeStyle = '#b8b8b8'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(8, 12); ctx.lineTo(20, 6); ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(-21, 10, 7, 7);
    ctx.strokeStyle = 'rgba(0,0,0,0.12)'; ctx.lineWidth = 0.8;
    ctx.strokeRect(-21, 10, 7, 7);
    ctx.restore();

    // olives & cheese
    ctx.save();
    ctx.translate(208, 770);
    ctx.fillStyle = 'rgba(40,20,5,0.25)';
    ellipse(ctx, 3, 5, 34, 34); ctx.fill();
    ctx.fillStyle = '#fdfbf5';
    ellipse(ctx, 0, 0, 33, 33); ctx.fill();
    ctx.strokeStyle = 'rgba(40,70,120,0.5)'; ctx.lineWidth = 2;
    ellipse(ctx, 0, 0, 29, 29); ctx.stroke();
    ctx.fillStyle = '#fbf6e4';
    ctx.strokeStyle = 'rgba(160,140,100,0.5)'; ctx.lineWidth = 1;
    ctx.save(); ctx.rotate(0.3); ctx.fillRect(-4, -18, 18, 13); ctx.strokeRect(-4, -18, 18, 13); ctx.restore();
    ctx.save(); ctx.rotate(-0.2); ctx.fillRect(-16, -12, 14, 11); ctx.strokeRect(-16, -12, 14, 11); ctx.restore();
    const olives = [[-8, 10, '#221c19'], [3, 13, '#221c19'], [12, 5, '#221c19'], [-15, 2, '#6f7f2a'], [8, 18, '#6f7f2a']];
    for (const o of olives) {
      ctx.fillStyle = o[2];
      ellipse(ctx, o[0], o[1], 4.6, 3.6, 0.5); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      ellipse(ctx, o[0] - 1.4, o[1] - 1.2, 1.4, 0.9); ctx.fill();
    }
    ctx.restore();
  }

  function drawNest(ctx, n, active) {
    ctx.save();
    ctx.translate(n.x, n.y);
    const R = active ? 40 : 30;
    const g = ctx.createRadialGradient(-6, -8, 3, 0, 0, R);
    g.addColorStop(0, active ? '#b07b48' : '#8e7c58');
    g.addColorStop(0.6, active ? '#8a5a30' : '#77684a');
    g.addColorStop(1, 'rgba(90,60,30,0)');
    ctx.fillStyle = g;
    ellipse(ctx, 0, 0, R, R * 0.86);
    ctx.fill();
    const rng = U.makeRng(((n.x * 31) ^ (n.y * 17)) >>> 0);
    for (let i = 0; i < 60; i++) {
      const an = rng() * TAU, rr = Math.sqrt(rng()) * R * 0.8;
      ctx.fillStyle = rng() < 0.5 ? 'rgba(60,35,15,0.5)' : 'rgba(215,170,120,0.45)';
      ellipse(ctx, Math.cos(an) * rr, Math.sin(an) * rr * 0.86, 1 + rng() * 1.4, 0.8 + rng());
      ctx.fill();
    }
    if (active) {
      const hg = ctx.createRadialGradient(0, 1, 1, 0, 0, 13);
      hg.addColorStop(0, '#050302');
      hg.addColorStop(0.7, '#1c120a');
      hg.addColorStop(1, 'rgba(60,35,15,0.9)');
      ctx.fillStyle = hg;
      ellipse(ctx, 0, 0, 13, 10.5);
      ctx.fill();
      ctx.strokeStyle = 'rgba(230,190,140,0.35)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(0, 0, 14, 11.5, 0, 0.2, Math.PI - 0.2);
      ctx.stroke();
    } else {
      ctx.fillStyle = '#6b5a3c';
      ellipse(ctx, 0, 0, 7, 5.5);
      ctx.fill();
      ctx.fillStyle = '#a89878';
      ellipse(ctx, -1, -1, 5, 3.6);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawTeardrop(ctx, x, y, size, alpha) {
    ctx.save();
    ctx.translate(x, y);
    ctx.globalAlpha = alpha == null ? 1 : alpha;
    const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, size * 2.4);
    glow.addColorStop(0, 'rgba(160,225,255,0.55)');
    glow.addColorStop(1, 'rgba(160,225,255,0)');
    ctx.fillStyle = glow;
    ellipse(ctx, 0, 0, size * 2.4, size * 2.4);
    ctx.fill();
    const g = ctx.createLinearGradient(-size, -size * 1.6, size, size);
    g.addColorStop(0, '#e9fbff');
    g.addColorStop(0.45, '#7fd4ff');
    g.addColorStop(1, '#2a86d6');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(0, -size * 1.9);
    ctx.bezierCurveTo(size * 0.35, -size * 1.1, size, -size * 0.35, size, size * 0.2);
    ctx.arc(0, size * 0.2, size, 0, Math.PI);
    ctx.bezierCurveTo(-size, -size * 0.35, -size * 0.35, -size * 1.1, 0, -size * 1.9);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ellipse(ctx, -size * 0.38, -size * 0.05, size * 0.2, size * 0.42, 0.3);
    ctx.fill();
    ctx.restore();
  }

  // Small standalone icons for the DOM (shop, wave preview, help)
  function unitIcon(type, px) {
    const cv = document.createElement('canvas');
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = cv.height = Math.round(px * dpr);
    const ctx = cv.getContext('2d');
    const s = (px * dpr) / 50;
    ctx.setTransform(s, 0, 0, s, 25 * s, 24 * s);
    drawUnit(ctx, { type, x: 0, y: 0, level: 1, aim: -Math.PI / 4, recoil: 0, flash: 0 }, 0, false);
    return cv;
  }

  function antIcon(type, px) {
    const cv = document.createElement('canvas');
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = cv.height = Math.round(px * dpr);
    const ctx = cv.getContext('2d');
    const def = C.ANTS[type];
    const fit = 32 / (def.size * ANT_SCALE * (def.boss ? 1.25 : 1));
    const s = (px * dpr) / 44 * Math.min(1.5, fit);
    ctx.setTransform(s, 0, 0, s, (px * dpr) / 2, (px * dpr) / 2);
    drawAnt(ctx, { type, def, x: 0, y: 0, ang: -Math.PI / 2, walk: 0.6, air: !!def.air, boss: !!def.boss, state: 'go', hitT: 0, carry: 0, phase: 0 }, 0.3);
    return cv;
  }

  GT.Sprites = {
    ellipse, drawAnt, drawAntShadows, drawAntHealth, drawUnit, renderBread, BITES,
    drawGrass, drawBlanket, drawBoard, drawPicnicProps, drawNest, drawTeardrop,
    unitIcon, antIcon, UNIT_PAL, ANT_PAL, ANT_SCALE,
  };
})(globalThis.GT = globalThis.GT || {});
