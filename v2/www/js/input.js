// Pointer + keyboard input.
// Touch: press-drag-release places soldiers / aims the tear; two fingers pinch-zoom and pan.
// Mouse: hover previews, click commits, wheel zooms, drag (or right-drag) pans while zoomed in.
(function (GT) {
  'use strict';

  const Input = {
    init(game, canvas) {
      const R = () => game.renderer;
      const pts = new Map(); // pointerId -> canvas-local position
      let primary = null;    // pointer driving tap / ghost / aim
      let panning = false;
      let pinch = null;
      let downAt = null;

      const local = (e) => {
        const r = canvas.getBoundingClientRect();
        return { x: e.clientX - r.left, y: e.clientY - r.top };
      };
      const toWorld = (l) => R().toWorld(l.x, l.y);
      const playing = () => game.state === 'play';
      const aim = (l) => {
        const p = toWorld(l);
        if (game.sel.power === 'tear') game.pointer = p;
        else if (game.sel.shop) game.updateGhost(p);
      };
      const pair = () => {
        const [a, b] = Array.from(pts.values());
        return { d: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)), mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 };
      };

      canvas.addEventListener('wheel', (e) => {
        if (!playing()) return;
        e.preventDefault();
        const l = local(e);
        const dy = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
        R().zoomAt(l.x, l.y, Math.exp(-dy * 0.0015));
        if (game.ghost || game.pointer) aim(l);
      }, { passive: false });

      canvas.addEventListener('pointerdown', (e) => {
        if (!playing()) return;
        GT.Audio.unlock();
        const l = local(e);
        pts.set(e.pointerId, l);
        try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
        e.preventDefault();
        if (pts.size === 2) {
          // second finger: this gesture is a pinch, drop whatever the first finger was doing
          primary = null;
          panning = false;
          game.ghost = null;
          game.pointer = null;
          pinch = pair();
          return;
        }
        if (pts.size > 2) return;
        primary = e.pointerId;
        panning = e.pointerType === 'mouse' && e.button !== 0;
        downAt = l;
        if (!panning) aim(l);
      });

      canvas.addEventListener('pointermove', (e) => {
        if (!playing()) return;
        const l = local(e);
        if (pts.has(e.pointerId)) {
          const prev = pts.get(e.pointerId);
          pts.set(e.pointerId, l);
          if (pinch && pts.size >= 2) {
            const now = pair();
            R().panBy(now.mx - pinch.mx, now.my - pinch.my);
            R().zoomAt(now.mx, now.my, now.d / pinch.d);
            pinch = now;
            return;
          }
          if (e.pointerId !== primary) return;
          const free = !game.sel.shop && !game.sel.power;
          if (!panning && free && R().zoom > 1 && Math.hypot(l.x - downAt.x, l.y - downAt.y) > 8) panning = true;
          if (panning) { R().panBy(l.x - prev.x, l.y - prev.y); return; }
          aim(l);
          return;
        }
        if (e.pointerType === 'mouse') aim(l);
      });

      const end = (e, commit) => {
        if (!pts.has(e.pointerId)) return;
        pts.delete(e.pointerId);
        const touch = e.pointerType !== 'mouse';
        if (pinch) {
          if (pts.size < 2) pinch = null;
          primary = null;
          return;
        }
        if (e.pointerId !== primary) return;
        primary = null;
        const wasPan = panning;
        panning = false;
        if (!playing()) return;
        if (commit && !wasPan) {
          const p = toWorld(local(e));
          if (game.sel.power === 'tear') game.castTearAt(p);
          else if (game.sel.shop) game.tryPlace(p);
          else game.tapAt(p);
        }
        if (touch) { game.ghost = null; game.pointer = null; }
      };
      canvas.addEventListener('pointerup', (e) => end(e, true));
      canvas.addEventListener('pointercancel', (e) => end(e, false));
      canvas.addEventListener('pointerleave', (e) => {
        if (e.pointerType === 'mouse' && primary == null) { game.ghost = null; game.pointer = null; }
      });
      canvas.addEventListener('contextmenu', (e) => e.preventDefault());

      window.addEventListener('keydown', (e) => {
        if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
        const k = e.key.toLowerCase();
        if (game.state === 'paused' && (k === 'escape' || k === 'p')) { game.resume(); return; }
        if (game.state !== 'play') return;
        const order = GT.Config.UNIT_ORDER;
        if (k >= '1' && k <= '4') { game.selectShop(order[+k - 1]); return; }
        if (k === 'q') { game.pressPower('tear'); return; }
        if (k === 'w') { game.pressPower('bolt'); return; }
        if (k === 'e') { game.pressPower('shield'); return; }
        if (k === 'u' && game.sel.unit) { game.upgradeSelected(); return; }
        if (k === '+' || k === '=') { R().zoomCenter(1.25); return; }
        if (k === '-' || k === '_') { R().zoomCenter(0.8); return; }
        if (k === '0') { R().resetCamera(); return; }
        if (k === ' ' || k === 'enter') {
          if (game.world && game.world.phase === 'break') { e.preventDefault(); game.startWave(); }
          return;
        }
        if (k === 'escape') {
          if (game.sel.shop || game.sel.power || game.sel.unit) game.clearSelection();
          else game.pause();
          return;
        }
        if (k === 'p') game.pause();
      });
    },
  };

  GT.Input = Input;
})(globalThis.GT = globalThis.GT || {});
