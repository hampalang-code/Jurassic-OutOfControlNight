/* ============================================================================
 * NIGHTFALL ART STYLE — nightfall-kit.js
 * Zero-dependency, offline, deterministic-canvas toolkit for the
 * "Nightfall Field Dossier" look: wet storm light, sodium lamps, ink forest,
 * grain, rain, top-down ground, tactical map and charts.
 *
 * Usage:  <script src="nightfall-kit.js"></script>  →  window.Nightfall
 *         <canvas class="nf-hero__canvas" data-nf-backdrop="storm"></canvas>
 *         Nightfall.mountBackdrop(canvas, { variant: 'storm', seed: 1993 })
 * API:    paintBackdrop, mountBackdrop, paintMap, mountMap, chart, makeGround,
 *         rain, initReveal, toast, rng, palettes
 * No external assets, fonts, network calls. Deterministic by seed.
 * ========================================================================== */
(function (global) {
  'use strict';

  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, t) => a + (b - a) * t;

  /** Deterministic PRNG (mulberry32). */
  function rng(seed) {
    let a = (seed >>> 0) || 1;
    return function () {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function hash1(n) {
    const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
    return x - Math.floor(x);
  }

  /* ------------------------------- colour -------------------------------- */
  const RGB_CACHE = new Map();
  function rgb(hex) {
    let hit = RGB_CACHE.get(hex);
    if (hit) return hit;
    let h = String(hex).replace('#', '');
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    const out = [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
    if (!out.some((v) => Number.isFinite(v))) return [255, 0, 255];
    RGB_CACHE.set(hex, out);
    return out;
  }
  function rgba(hex, a) {
    const c = rgb(hex);
    return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a + ')';
  }
  function mix(a, b, t) {
    const A = rgb(a);
    const B = rgb(b);
    return 'rgb(' + Math.round(lerp(A[0], B[0], t)) + ',' + Math.round(lerp(A[1], B[1], t)) + ',' + Math.round(lerp(A[2], B[2], t)) + ')';
  }
  function linear(ctx, x0, y0, x1, y1, stops) {
    const g = ctx.createLinearGradient(x0, y0, x1, y1);
    for (let i = 0; i < stops.length; i += 1) g.addColorStop(stops[i][0], stops[i][1]);
    return g;
  }
  /** Soft elliptical light blob (screen/source-over). */
  function soft(ctx, x, y, rx, ry, color, alpha, mode) {
    if (rx <= 0 || ry <= 0 || alpha <= 0) return;
    ctx.save();
    ctx.globalCompositeOperation = mode || 'screen';
    ctx.translate(x, y);
    ctx.scale(rx, ry);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    g.addColorStop(0, rgba(color, alpha));
    g.addColorStop(0.52, rgba(color, alpha * 0.55));
    g.addColorStop(1, rgba(color, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, 1, 0, TAU);
    ctx.fill();
    ctx.restore();
  }
  function glow(ctx, x, y, r, color, alpha) {
    soft(ctx, x, y, r, r, color, alpha, 'screen');
  }
  function roundRect(ctx, x, y, w, h, r) {
    const q = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + q, y);
    ctx.lineTo(x + w - q, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + q);
    ctx.lineTo(x + w, y + h - q);
    ctx.quadraticCurveTo(x + w, y + h, x + w - q, y + h);
    ctx.lineTo(x + q, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - q);
    ctx.lineTo(x, y + q);
    ctx.quadraticCurveTo(x, y, x + q, y);
    ctx.closePath();
  }
  function ellipseBlob(ctx, x, y, rx, ry, color, alpha, rot) {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, rot || 0, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  /* ------------------------------ palettes -------------------------------- */
  const PALETTES = {
    storm: {
      sky: [[0, '#02070a'], [0.28, '#061319'], [0.5, '#0b2227'], [0.68, '#143233'], [0.8, '#1d3632'], [1, '#101e1a']],
      glow: '#d18a44', glowHot: '#ffd79a', mist: '#6d9496', mistWarm: '#c99255',
      far: '#0a1c1e', mid: '#071614', near: '#040c0b',
      pineFar: '#0a1d1c', pineMid: '#071612', pineNear: '#030b09',
      fern: '#030b09', fernRim: '#467465', lamp: '#ffc46b', lampCore: '#fff0c8',
      rain: '#bcd9d9', lightning: '#e3f5f9', ground0: '#0d1c16', ground1: '#040a08',
      sign: '#e6a94a'
    },
    dusk: {
      sky: [[0, '#040a0d'], [0.3, '#0b1b1f'], [0.54, '#1a2f2e'], [0.7, '#3e3a2a'], [0.82, '#6a4a2a'], [1, '#151812']],
      glow: '#e49b4c', glowHot: '#ffd39a', mist: '#7c9188', mistWarm: '#e0a25c',
      far: '#0e1e1c', mid: '#0a1712', near: '#050d0a',
      pineFar: '#0d1d18', pineMid: '#08150f', pineNear: '#040c08',
      fern: '#040c09', fernRim: '#5c7a62', lamp: '#ffc46b', lampCore: '#fff0c8',
      rain: '#cfd9cd', lightning: null, ground0: '#122018', ground1: '#050b08',
      sign: '#e6a94a'
    },
    dawn: {
      sky: [[0, '#0a1216'], [0.28, '#1b2a2c'], [0.5, '#3f4036'], [0.68, '#84613d'], [0.82, '#cf9555'], [0.92, '#e8b77c'], [1, '#3b3426']],
      glow: '#ffd08a', glowHot: '#fff0cf', mist: '#c0b59a', mistWarm: '#ffd8a4',
      far: '#2a2e25', mid: '#1a221a', near: '#0c1310',
      pineFar: '#242a21', pineMid: '#182018', pineNear: '#0b1210',
      fern: '#0b120d', fernRim: '#b59a6a', lamp: '#ffcf86', lampCore: '#fff4d6',
      rain: '#e6d9bd', lightning: null, ground0: '#1b1e17', ground1: '#0a0b08',
      sign: '#d7ad6b'
    }
  };

  /* --------------------------- landscape helpers -------------------------- */

  function drawPine(ctx, x, baseY, height, width, fill, rim, rimA) {
    const tiers = 4;
    ctx.save();
    for (let i = 0; i < tiers; i += 1) {
      const t = i / tiers;
      const b = baseY - height * (0.02 + t * 0.66);
      const w = width * (1 - t * 0.68);
      const top = b - height * (0.4 - t * 0.06);
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.moveTo(x, top);
      ctx.lineTo(x + w * 0.28, b - height * 0.09);
      ctx.lineTo(x + w * 0.14, b - height * 0.07);
      ctx.lineTo(x + w * 0.5, b);
      ctx.lineTo(x - w * 0.5, b);
      ctx.lineTo(x - w * 0.14, b - height * 0.07);
      ctx.lineTo(x - w * 0.28, b - height * 0.09);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = fill;
    ctx.fillRect(x - Math.max(1, width * 0.035), baseY - height * 0.07, Math.max(2, width * 0.07), height * 0.08);
    if (rim && rimA) {
      ctx.strokeStyle = rgba(rim, rimA);
      ctx.lineWidth = Math.max(0.7, width * 0.018);
      ctx.beginPath();
      ctx.moveTo(x, baseY - height);
      ctx.lineTo(x - width * 0.15, baseY - height * 0.4);
      ctx.stroke();
    }
    ctx.restore();
  }

  function ridgeY(x, w, base, amp, phase) {
    return base + Math.sin((x / w) * 5.4 + phase) * amp + Math.sin((x / w) * 13.1 + phase * 1.9) * amp * 0.34;
  }

  /** Far ridge + pine fringe. */
  function drawRidge(ctx, w, h, baseY, amp, pal, phase, colorKey, sizeKey) {
    const color = pal[colorKey] || pal.far;
    const size = sizeKey === 'far' ? 0.075 : sizeKey === 'mid' ? 0.12 : 0.17;
    ctx.save();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, h);
    for (let x = 0; x <= w + 10; x += 12) ctx.lineTo(x, ridgeY(x, w, baseY, amp, phase));
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fill();
    const step = Math.max(9, w * 0.012 * (sizeKey === 'far' ? 0.75 : 1));
    for (let x = -step; x < w + step; x += step * (0.7 + hash1(x * 0.13) * 0.8)) {
      const yy = ridgeY(x, w, baseY, amp, phase);
      const ht = h * size * (0.5 + hash1(x * 0.37 + 3) * 0.9);
      const wd = ht * (0.36 + hash1(x * 0.71) * 0.14);
      const fill = hash1(x * 0.29) > 0.5 ? pal.pineFar : pal.pineMid;
      drawPine(ctx, x, yy + ht * 0.1, ht, wd, colorKey === 'far' ? color : fill, null, 0);
    }
    ctx.restore();
  }

  /** Foreground fern / broad frond. */
  function drawFrond(ctx, x, y, len, ang, bend, color, rim, rimA, seed) {
    const r = rng(seed);
    const p0 = { x, y };
    const p2 = { x: x + Math.cos(ang) * len, y: y + Math.sin(ang) * len };
    const nx = -Math.sin(ang);
    const ny = Math.cos(ang);
    const p1 = { x: (p0.x + p2.x) / 2 + nx * bend, y: (p0.y + p2.y) / 2 + ny * bend };
    const at = (t) => ({
      x: (1 - t) * (1 - t) * p0.x + 2 * (1 - t) * t * p1.x + t * t * p2.x,
      y: (1 - t) * (1 - t) * p0.y + 2 * (1 - t) * t * p1.y + t * t * p2.y
    });
    const tan = (t) => {
      const dx = 2 * (1 - t) * (p1.x - p0.x) + 2 * t * (p2.x - p1.x);
      const dy = 2 * (1 - t) * (p1.y - p0.y) + 2 * t * (p2.y - p1.y);
      const l = Math.hypot(dx, dy) || 1;
      return { x: dx / l, y: dy / l };
    };
    // spine
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineCap = 'round';
    ctx.lineWidth = Math.max(1.2, len * 0.017);
    ctx.beginPath();
    ctx.moveTo(p0.x, p0.y);
    ctx.quadraticCurveTo(p1.x, p1.y, p2.x, p2.y);
    ctx.stroke();
    // leaflets
    const n = Math.max(9, Math.round(len / 13));
    for (let i = 1; i <= n; i += 1) {
      const t = i / n;
      const q = at(t);
      const tg = tan(t);
      const ll = Math.sin(Math.min(1, t * 1.08) * Math.PI) * len * (0.16 + 0.05 * r()) * (1 - t * 0.25);
      for (const side of [-1, 1]) {
        const la = Math.atan2(tg.y, tg.x) + side * (1.12 - t * 0.42);
        const ex = q.x + Math.cos(la) * ll;
        const ey = q.y + Math.sin(la) * ll;
        ctx.strokeStyle = color;
        ctx.lineWidth = Math.max(1, len * 0.012 * (1 - t * 0.4));
        ctx.beginPath();
        ctx.moveTo(q.x, q.y);
        ctx.quadraticCurveTo(
          q.x + Math.cos(la - side * 0.25) * ll * 0.6,
          q.y + Math.sin(la - side * 0.25) * ll * 0.6,
          ex, ey
        );
        ctx.stroke();
        if (rim && rimA && side === -1 && i % 2 === 0) {
          ctx.strokeStyle = rgba(rim, rimA * (0.4 + r() * 0.6));
          ctx.lineWidth = Math.max(0.7, len * 0.006);
          ctx.beginPath();
          ctx.moveTo(q.x, q.y);
          ctx.lineTo(ex, ey);
          ctx.stroke();
        }
      }
    }
    ctx.restore();
  }

  function drawFernCluster(ctx, x, y, size, baseAng, spread, pal, alpha, seed) {
    const r = rng(seed);
    const count = 5 + Math.floor(r() * 3);
    ctx.save();
    ctx.globalAlpha = alpha == null ? 1 : alpha;
    for (let i = 0; i < count; i += 1) {
      const t = count === 1 ? 0.5 : i / (count - 1);
      const ang = baseAng + (t - 0.5) * spread + (r() - 0.5) * 0.16;
      const len = size * (0.76 + r() * 0.62);
      const bend = (r() - 0.5) * size * 0.34;
      const col = i % 3 === 0 ? mix(pal.fern, pal.fernRim, 0.1) : pal.fern;
      drawFrond(ctx, x + (r() - 0.5) * size * 0.14, y + (r() - 0.5) * 6, len, ang, bend, col, pal.fernRim, 0.26 + r() * 0.18, Math.floor(r() * 1e6));
    }
    ctx.restore();
  }

  /** Broad-leaf branch at the top / side frame. */
  function drawBranch(ctx, x, y, len, ang, pal, seed, side) {
    const r = rng(seed);
    ctx.save();
    ctx.strokeStyle = pal.near;
    ctx.lineCap = 'round';
    ctx.lineWidth = Math.max(4, len * 0.055);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + Math.cos(ang) * len * 0.5, y + Math.sin(ang) * len * 0.5 - len * 0.12, x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    ctx.stroke();
    for (let i = 0; i < 9; i += 1) {
      const t = 0.25 + r() * 0.72;
      const bx = x + Math.cos(ang) * len * t;
      const by = y + Math.sin(ang) * len * t - len * 0.2 * t * (1 - t);
      const la = ang + (side || 1) * (0.55 + r() * 0.6) * (i % 2 ? 1 : 0.72);
      const ll = len * (0.22 + r() * 0.2);
      const ex = bx + Math.cos(la) * ll;
      const ey = by + Math.sin(la) * ll;
      ctx.fillStyle = r() > 0.45 ? pal.fern : mix(pal.fern, pal.pineMid, 0.55);
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.quadraticCurveTo(bx + Math.cos(la - 0.3) * ll * 0.6, by + Math.sin(la - 0.3) * ll * 0.6 - ll * 0.18, ex, ey);
      ctx.quadraticCurveTo(bx + Math.cos(la + 0.4) * ll * 0.6, by + Math.sin(la + 0.4) * ll * 0.6 + ll * 0.12, bx, by);
      ctx.fill();
      ctx.strokeStyle = rgba(pal.fernRim, 0.16);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.lineTo(ex, ey);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawLightning(ctx, x0, y0, x1, y1, seed, opts) {
    const o = opts || {};
    const r = rng(seed);
    const color = o.color || '#dff3f8';
    const width = o.width || 3;
    const n = 13;
    const pts = [{ x: x0, y: y0 }];
    for (let i = 1; i < n; i += 1) {
      const t = i / n;
      const jx = (r() - 0.5) * 54 * (1 - t * 0.55);
      const jy = (r() - 0.5) * 22;
      pts.push({ x: lerp(x0, x1, t) + jx, y: lerp(y0, y1, t) + jy });
    }
    pts.push({ x: x1, y: y1 });
    const stroke = (list, w, a) => {
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      ctx.strokeStyle = rgba(color, a);
      ctx.lineWidth = w;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(list[0].x, list[0].y);
      for (let i = 1; i < list.length; i += 1) ctx.lineTo(list[i].x, list[i].y);
      ctx.stroke();
      ctx.restore();
    };
    stroke(pts, width * 8, 0.045);
    stroke(pts, width * 3.2, 0.11);
    stroke(pts, width * 1.5, 0.32);
    stroke(pts, width * 0.72, 0.82);
    const branches = o.branches == null ? 3 : o.branches;
    for (let b = 0; b < branches; b += 1) {
      const k = 2 + Math.floor(r() * (pts.length - 5));
      const start = pts[k];
      const dir = r() > 0.5 ? 1 : -1;
      const bl = 60 + r() * 150;
      let bx = start.x;
      let by = start.y;
      const branch = [{ x: bx, y: by }];
      for (let j = 0; j < 5; j += 1) {
        bx += dir * bl * 0.22 + (r() - 0.5) * 22;
        by += bl * 0.24;
        branch.push({ x: bx, y: by });
      }
      stroke(branch, width * 1.6, 0.18);
      stroke(branch, width * 0.7, 0.55);
    }
  }

  /* --------------------------- the watchtower ----------------------------- */

  function drawSign(ctx, x, y, w, h, rot, top, bottom, pal) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot || 0);
    // posts
    ctx.fillStyle = '#040a08';
    ctx.fillRect(-w * 0.38, h * 0.35, 6, h * 0.95);
    ctx.fillRect(w * 0.34, h * 0.35, 6, h * 0.95);
    // board
    ctx.fillStyle = '#08110d';
    roundRect(ctx, -w / 2, -h / 2, w, h, 3);
    ctx.fill();
    ctx.strokeStyle = rgba(pal.sign || pal.lamp, 0.64);
    ctx.lineWidth = 2;
    roundRect(ctx, -w / 2 + 4, -h / 2 + 4, w - 8, h - 8, 2);
    ctx.stroke();
    ctx.strokeStyle = rgba(pal.sign || pal.lamp, 0.22);
    ctx.lineWidth = 1;
    roundRect(ctx, -w / 2 - 2, -h / 2 - 2, w + 4, h + 4, 3);
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.fillStyle = rgba('#f3e6c8', 0.92);
    ctx.font = '700 ' + Math.round(h * 0.42) + 'px "Avenir Next Condensed","Arial Narrow","Helvetica Neue",sans-serif';
    ctx.fillText(top || 'NIGHTFALL', 0, -h * 0.04);
    ctx.fillStyle = rgba(pal.sign || pal.lamp, 0.78);
    ctx.font = '600 ' + Math.round(h * 0.16) + 'px "Avenir Next Condensed","Arial Narrow",sans-serif';
    ctx.fillText(bottom || 'FIELD STATION', 0, h * 0.3);
    // rust marks
    const rr = rng(Math.round(w * 7 + h * 3));
    for (let i = 0; i < 10; i += 1) {
      ctx.fillStyle = rgba('#b06a30', 0.06 + rr() * 0.08);
      ctx.beginPath();
      ctx.ellipse((rr() - 0.5) * w * 0.84, (rr() - 0.5) * h * 0.72, 2 + rr() * 5, 1 + rr() * 2, rr() * 3, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawTower(ctx, w, h, pal, opts) {
    const u = h / 900;
    const tx = w * 0.735;
    const base = h * 0.782;
    const top = h * 0.262;
    const H = base - top;
    const r = rng((opts && opts.seed) || 64);
    // ground pool of warm light
    soft(ctx, tx - 20 * u, base + 8 * u, 380 * u, 130 * u, pal.glow, 0.3, 'screen');
    soft(ctx, tx - 130 * u, base + 22 * u, 220 * u, 60 * u, pal.lampCore, 0.16, 'screen');

    // ---- fence across the middle ground ----
    const fenceX0 = w * 0.42;
    const fenceX1 = w * 1.01;
    const fy = (x) => base - 16 * u + Math.sin(x * 0.006 + 0.7) * 8 * u;
    ctx.save();
    ctx.strokeStyle = rgba('#050b09', 0.92);
    for (let k = 0; k < 3; k += 1) {
      ctx.lineWidth = (k === 0 ? 2.2 : 1.4) * u;
      ctx.beginPath();
      for (let x = fenceX0; x <= fenceX1; x += 14 * u) {
        const y = fy(x) - (12 + k * 9) * u + Math.sin(x * 0.02 + k) * 2 * u;
        if (x === fenceX0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    for (let x = fenceX0; x <= fenceX1; x += 66 * u) {
      const y = fy(x);
      ctx.fillStyle = '#040a08';
      ctx.fillRect(x - 3.4 * u, y - 38 * u, 6.8 * u, 44 * u);
      ctx.fillStyle = rgba(pal.mist, 0.22);
      ctx.fillRect(x - 3 * u, y - 38 * u, 1.4 * u, 42 * u);
      ctx.fillStyle = '#0b1210';
      ctx.beginPath();
      ctx.moveTo(x, y - 44 * u); ctx.lineTo(x + 4 * u, y - 38 * u); ctx.lineTo(x - 4 * u, y - 38 * u); ctx.closePath(); ctx.fill();
      if (r() > 0.55) {
        glow(ctx, x, y - 40 * u, 9 * u, pal.lamp, 0.24);
        ctx.fillStyle = rgba(pal.lampCore, 0.72);
        ctx.fillRect(x - 1.2 * u, y - 41 * u, 2.4 * u, 2.4 * u);
      }
    }
    ctx.restore();

    // ---- tower legs + braces ----
    const legTopW = 24 * u;
    const legBaseW = 76 * u;
    const legLift = 6 * u;
    const drawBeam = (x0, y0, x1, y1, wid, col) => {
      ctx.strokeStyle = col || '#030908';
      ctx.lineWidth = wid;
      ctx.lineCap = 'square';
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.stroke();
    };
    // back legs (darker)
    drawBeam(tx - legTopW, top + 10 * u, tx - legBaseW * 0.66, base - 18 * u, 7 * u, '#030807');
    drawBeam(tx + legTopW, top + 10 * u, tx + legBaseW * 0.66, base - 18 * u, 7 * u, '#030807');
    // cross braces
    for (let i = 0; i < 4; i += 1) {
      const t0 = i / 4;
      const t1 = (i + 1) / 4;
      const xl0 = lerp(tx - legTopW, tx - legBaseW, t0);
      const xr0 = lerp(tx + legTopW, tx + legBaseW, t0);
      const xl1 = lerp(tx - legTopW, tx - legBaseW, t1);
      const xr1 = lerp(tx + legTopW, tx + legBaseW, t1);
      const y0 = lerp(top + 14 * u, base - 18 * u, t0);
      const y1 = lerp(top + 14 * u, base - 18 * u, t1);
      drawBeam(xl0, y0, xr1, y1, 3.2 * u, '#08110e');
      drawBeam(xr0, y0, xl1, y1, 3.2 * u, '#08110e');
    }
    // front legs
    drawBeam(tx - legTopW, top + 10 * u, tx - legBaseW, base - 12 * u, 11 * u, '#040b09');
    drawBeam(tx + legTopW, top + 10 * u, tx + legBaseW, base - 12 * u, 11 * u, '#040b09');
    // warm rim on the left leg (lamp side)
    ctx.strokeStyle = rgba(pal.lamp, 0.3);
    ctx.lineWidth = 2 * u;
    ctx.beginPath();
    ctx.moveTo(tx - legTopW - 4 * u, top + 12 * u);
    ctx.lineTo(tx - legBaseW - 4 * u, base - 14 * u);
    ctx.stroke();
    ctx.strokeStyle = rgba(pal.mist, 0.2);
    ctx.lineWidth = 1.4 * u;
    ctx.beginPath();
    ctx.moveTo(tx - legTopW + 5 * u, top + 14 * u);
    ctx.lineTo(tx - legBaseW + 5 * u, base - 16 * u);
    ctx.stroke();

    // ladder (right side)
    for (let i = 0; i <= 13; i += 1) {
      const t = i / 13;
      const lx = lerp(tx + 34 * u, tx + 66 * u, t);
      const ly = lerp(top + 24 * u, base - 18 * u, t);
      ctx.fillStyle = rgba('#0a1210', 0.95);
      ctx.fillRect(lx - 12 * u, ly, 26 * u, 2.4 * u);
    }
    ctx.strokeStyle = '#050d0b';
    ctx.lineWidth = 2.4 * u;
    ctx.beginPath(); ctx.moveTo(tx + 34 * u, top + 24 * u); ctx.lineTo(tx + 66 * u, base - 18 * u); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(tx + 46 * u, top + 24 * u); ctx.lineTo(tx + 78 * u, base - 18 * u); ctx.stroke();

    // ---- platform ----
    ctx.fillStyle = '#030908';
    roundRect(ctx, tx - 112 * u, top, 224 * u, 12 * u, 2); ctx.fill();
    ctx.fillStyle = '#0b1512';
    ctx.fillRect(tx - 104 * u, top - 3 * u, 208 * u, 4 * u);
    ctx.strokeStyle = rgba(pal.mist, 0.22);
    ctx.lineWidth = 1.2 * u;
    ctx.beginPath(); ctx.moveTo(tx - 104 * u, top - 4 * u); ctx.lineTo(tx + 100 * u, top - 4 * u); ctx.stroke();
    // rail
    ctx.strokeStyle = '#050d0b';
    ctx.lineWidth = 3 * u;
    ctx.beginPath();
    ctx.moveTo(tx - 106 * u, top - 30 * u); ctx.lineTo(tx + 106 * u, top - 30 * u);
    ctx.moveTo(tx - 106 * u, top - 16 * u); ctx.lineTo(tx + 106 * u, top - 16 * u);
    ctx.stroke();
    for (let x = -106; x <= 106; x += 26) {
      ctx.fillStyle = '#050d0b';
      ctx.fillRect(tx + x * u - 1.4 * u, top - 32 * u, 2.8 * u, 32 * u);
    }

    // ---- cabin ----
    const cw = 70 * u;
    const ctop = top - 78 * u;
    const cbot = top - 8 * u;
    ctx.fillStyle = linear(ctx, tx - cw, ctop, tx + cw, cbot, [[0, '#0d1915'], [0.5, '#08120f'], [1, '#040b09']]);
    roundRect(ctx, tx - cw, ctop, cw * 2, cbot - ctop, 2); ctx.fill();
    // plank lines
    ctx.strokeStyle = rgba('#020605', 0.55);
    ctx.lineWidth = 1 * u;
    for (let i = 1; i < 6; i += 1) {
      const yy = ctop + (i / 6) * (cbot - ctop);
      ctx.beginPath(); ctx.moveTo(tx - cw + 3 * u, yy); ctx.lineTo(tx + cw - 3 * u, yy); ctx.stroke();
    }
    ctx.strokeStyle = rgba(pal.mist, 0.24);
    ctx.lineWidth = 1.2 * u;
    ctx.beginPath(); ctx.moveTo(tx - cw, ctop); ctx.lineTo(tx - cw, cbot); ctx.stroke();

    // roof (gable)
    ctx.fillStyle = '#040b09';
    ctx.beginPath();
    ctx.moveTo(tx - cw - 18 * u, ctop + 3 * u);
    ctx.lineTo(tx, ctop - 44 * u);
    ctx.lineTo(tx + cw + 18 * u, ctop + 3 * u);
    ctx.lineTo(tx + cw + 10 * u, ctop + 13 * u);
    ctx.lineTo(tx, ctop - 28 * u);
    ctx.lineTo(tx - cw - 10 * u, ctop + 13 * u);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = rgba(pal.lamp, 0.34);
    ctx.lineWidth = 1.7 * u;
    ctx.beginPath();
    ctx.moveTo(tx - cw - 16 * u, ctop + 4 * u);
    ctx.lineTo(tx, ctop - 42 * u);
    ctx.stroke();

    // windows (amber practicals)
    const win = (wx, wy, ww, wh, lit) => {
      ctx.fillStyle = lit ? rgba(pal.lamp, 0.9) : rgba('#0d1a17', 0.9);
      roundRect(ctx, wx, wy, ww, wh, 1.5); ctx.fill();
      if (lit) {
        glow(ctx, wx + ww / 2, wy + wh / 2, 42 * u, pal.lamp, 0.34);
        ctx.fillStyle = rgba(pal.lampCore, 0.82);
        ctx.fillRect(wx + 2 * u, wy + 2 * u, ww - 4 * u, (wh - 4 * u) * 0.44);
        ctx.fillStyle = rgba('#07100c', 0.9);
        ctx.fillRect(wx + ww / 2 - 0.8 * u, wy, 1.6 * u, wh);
        ctx.fillRect(wx, wy + wh / 2 - 0.8 * u, ww, 1.6 * u);
      }
      ctx.strokeStyle = '#020605';
      ctx.lineWidth = 1.8 * u;
      roundRect(ctx, wx, wy, ww, wh, 1.5); ctx.stroke();
    };
    win(tx - 52 * u, ctop + 18 * u, 32 * u, 24 * u, true);
    win(tx + 18 * u, ctop + 18 * u, 24 * u, 24 * u, r() > 0.35);
    // door
    ctx.fillStyle = '#030908';
    ctx.fillRect(tx - 16 * u, ctop + 46 * u, 22 * u, 34 * u);
    ctx.fillStyle = rgba(pal.lamp, 0.32);
    ctx.fillRect(tx - 2 * u, ctop + 62 * u, 2 * u, 2 * u);

    // antenna
    ctx.strokeStyle = '#040b09';
    ctx.lineWidth = 2.6 * u;
    ctx.beginPath();
    ctx.moveTo(tx + 4 * u, ctop - 34 * u); ctx.lineTo(tx + 10 * u, ctop - 122 * u);
    ctx.stroke();
    ctx.lineWidth = 1.3 * u;
    for (let i = 0; i < 3; i += 1) {
      const yy = ctop - 72 * u - i * 16 * u;
      ctx.beginPath(); ctx.moveTo(tx + 8 * u - (12 - i * 3) * u, yy); ctx.lineTo(tx + 10 * u + (14 - i * 3) * u, yy); ctx.stroke();
    }
    // antenna beacon
    glow(ctx, tx + 10 * u, ctop - 124 * u, 26 * u, '#ff6a4a', 0.36);
    ctx.fillStyle = '#ff8a62';
    ctx.beginPath(); ctx.arc(tx + 10 * u, ctop - 124 * u, 2.6 * u, 0, TAU); ctx.fill();

    // ---- floodlight arm on the left of the platform ----
    const lampX = tx - 154 * u;
    const lampY = top - 32 * u;
    ctx.strokeStyle = '#030908';
    ctx.lineWidth = 6.5 * u;
    ctx.beginPath();
    ctx.moveTo(tx - 100 * u, top - 26 * u); ctx.lineTo(tx - 138 * u, lampY - 2 * u);
    ctx.stroke();
    ctx.fillStyle = '#050d0b';
    roundRect(ctx, lampX - 22 * u, lampY - 13 * u, 46 * u, 23 * u, 5 * u); ctx.fill();
    ctx.strokeStyle = rgba(pal.mist, 0.25);
    ctx.lineWidth = 1.2 * u;
    roundRect(ctx, lampX - 22 * u, lampY - 13 * u, 46 * u, 23 * u, 5 * u); ctx.stroke();
    // lens
    ctx.fillStyle = pal.lampCore;
    roundRect(ctx, lampX - 16 * u, lampY - 3 * u, 34 * u, 8 * u, 3 * u); ctx.fill();

    // light cone: sweeps down-left across the fence
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const cone = ctx.createLinearGradient(lampX, lampY, lampX - 560 * u, base + 60 * u);
    cone.addColorStop(0, rgba(pal.lamp, 0.34));
    cone.addColorStop(0.5, rgba(pal.lamp, 0.12));
    cone.addColorStop(1, rgba(pal.lamp, 0));
    ctx.fillStyle = cone;
    ctx.beginPath();
    ctx.moveTo(lampX - 16 * u, lampY + 6 * u);
    ctx.lineTo(lampX - 620 * u, base + 100 * u);
    ctx.lineTo(lampX - 300 * u, base + 80 * u);
    ctx.lineTo(lampX + 16 * u, lampY + 8 * u);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    // huge lamp bloom
    glow(ctx, lampX, lampY, 250 * u, pal.lamp, 0.3);
    glow(ctx, lampX, lampY, 90 * u, pal.lamp, 0.36);
    glow(ctx, lampX, lampY, 26 * u, pal.lampCore, 0.8);
    soft(ctx, lampX, lampY, 360 * u, 160 * u, pal.lamp, 0.15);

    // light catches on tower / ground
    soft(ctx, tx - 40 * u, base + 30 * u, 280 * u, 46 * u, pal.lamp, 0.24);
    // cable from cabin to fence
    ctx.strokeStyle = rgba('#020605', 0.8);
    ctx.lineWidth = 1.4 * u;
    ctx.beginPath();
    ctx.moveTo(tx + 40 * u, ctop + 20 * u);
    ctx.quadraticCurveTo(tx + 130 * u, base - 120 * u, tx + 70 * u, base - 40 * u);
    ctx.stroke();

    // gate sign (optional)
    if (opts && opts.sign) {
      drawSign(ctx, tx - 226 * u, base - 8 * u, 154 * u, 54 * u, -0.055, opts.sign.top || 'NIGHTFALL', opts.sign.bottom || 'FIELD STATION', pal);
    }
    // wet ground streaks under lamp
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    for (let i = 0; i < 14; i += 1) {
      const sx = tx - 80 * u - r() * 300 * u;
      const sy = base + 8 * u + r() * 44 * u;
      ctx.strokeStyle = rgba(pal.lamp, 0.05 + r() * 0.1);
      ctx.lineWidth = 1 + r() * 2.4;
      ctx.beginPath();
      ctx.moveTo(sx, sy); ctx.lineTo(sx + 18 * u + r() * 40 * u, sy + 1.5 * u);
      ctx.stroke();
    }
    ctx.restore();
  }

  /* -------------------------------- rain ---------------------------------- */

  function addRain(ctx, w, h, seed, opts) {
    const o = opts || {};
    const r = rng(seed || 77);
    const color = o.color || '#bcd9d9';
    const count = o.count || Math.round((w * h) / 3800);
    const slant = 0.26;
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.lineCap = 'round';
    for (let i = 0; i < count; i += 1) {
      const x = r() * (w * 1.15) - w * 0.08;
      const y = r() * h * 1.05 - h * 0.05;
      const len = h * (0.012 + r() * 0.034) * (r() > 0.88 ? 1.7 : 1);
      const a = 0.035 + r() * 0.16;
      ctx.strokeStyle = rgba(color, a);
      ctx.lineWidth = 0.6 + r() * 1.3;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x - len * slant, y + len);
      ctx.stroke();
    }
    // a few bright near streaks
    const near = Math.max(4, Math.round(count * 0.05));
    for (let i = 0; i < near; i += 1) {
      const x = r() * w;
      const y = r() * h * 0.9;
      const len = h * (0.05 + r() * 0.06);
      ctx.strokeStyle = rgba(color, 0.16 + r() * 0.12);
      ctx.lineWidth = 1.2 + r() * 1.4;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x - len * slant, y + len);
      ctx.stroke();
    }
    ctx.restore();
  }

  /** Animated rain layer for games (call each frame; deterministic by drop index). */
  function rain(ctx, w, h, t, opts) {
    const o = opts || {};
    const count = o.count || 110;
    const color = o.color || '#cfe4e2';
    const speed = o.speed || 0.62;
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.lineCap = 'round';
    for (let i = 0; i < count; i += 1) {
      const k = i + 1;
      const depth = 0.55 + hash1(k * 3.3) * 0.9;
      const x = hash1(k * 1.7) * (w + 180) - 90;
      const y = ((hash1(k * 5.3) * (h + 160) + t * 1000 * speed * depth) % (h + 160)) - 80;
      const len = (10 + hash1(k * 7.1) * 32) * depth;
      const a = (0.05 + hash1(k * 9.9) * 0.2) * (o.alpha || 1);
      ctx.strokeStyle = rgba(color, a);
      ctx.lineWidth = 0.6 + hash1(k * 2.2) * 1.3;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x - len * 0.27, y + len);
      ctx.stroke();
    }
    ctx.restore();
  }

  /* -------------------------- grain & vignette ---------------------------- */

  let GRAIN_TILE = null;
  function grainTile() {
    if (GRAIN_TILE) return GRAIN_TILE;
    const size = 160;
    const c = global.document.createElement('canvas');
    c.width = size; c.height = size;
    const x = c.getContext('2d');
    const img = x.createImageData(size, size);
    const r = rng(90210);
    for (let i = 0; i < img.data.length; i += 4) {
      const v = 110 + Math.floor(r() * 145);
      img.data[i] = v; img.data[i + 1] = v; img.data[i + 2] = v;
      img.data[i + 3] = Math.floor(16 + r() * 36);
    }
    x.putImageData(img, 0, 0);
    GRAIN_TILE = c;
    return c;
  }
  function addGrain(ctx, w, h, alpha) {
    try {
      const pat = ctx.createPattern(grainTile(), 'repeat');
      if (!pat) return;
      ctx.save();
      ctx.globalAlpha = alpha == null ? 0.5 : alpha;
      ctx.globalCompositeOperation = 'overlay';
      ctx.fillStyle = pat;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    } catch (e) { /* canvas pattern unavailable */ }
  }
  function addVignette(ctx, w, h, strength) {
    const s = strength == null ? 0.78 : strength;
    ctx.save();
    let g = ctx.createRadialGradient(w * 0.54, h * 0.46, Math.min(w, h) * 0.18, w * 0.54, h * 0.46, Math.max(w, h) * 0.74);
    g.addColorStop(0, 'rgba(1,4,3,0)');
    g.addColorStop(0.58, 'rgba(1,4,3,' + (0.18 * s) + ')');
    g.addColorStop(1, 'rgba(1,3,2,' + (0.9 * s) + ')');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    g = ctx.createLinearGradient(0, h * 0.72, 0, h);
    g.addColorStop(0, 'rgba(3,7,6,0)');
    g.addColorStop(1, 'rgba(2,5,4,' + (0.72 * s) + ')');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }

  /* --------------------------- paintBackdrop ------------------------------ */

  function paintBackdrop(canvas, opts) {
    const o = opts || {};
    const variant = o.variant || 'storm';
    const pal = PALETTES[variant] || PALETTES.storm;
    const seed = o.seed == null ? 1993 : o.seed;
    const r = rng(seed);
    let rect;
    try { rect = canvas.getBoundingClientRect(); } catch (e) { rect = { width: 0, height: 0 }; }
    const w = Math.max(2, Math.round(o.width || rect.width || canvas.clientWidth || 1440));
    const h = Math.max(2, Math.round(o.height || rect.height || canvas.clientHeight || 860));
    const dpr = Math.min(o.maxDpr || 2, global.devicePixelRatio || 1);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const isDawn = variant === 'dawn';
    const horizon = h * (isDawn ? 0.64 : 0.68);

    // 1. sky
    ctx.fillStyle = linear(ctx, 0, 0, w * 0.25, h * 0.95, pal.sky);
    ctx.fillRect(0, 0, w, h);

    // 2. glow behind the site / horizon
    soft(ctx, w * 0.77, horizon - h * 0.03, w * 0.42, h * 0.3, pal.glow, isDawn ? 0.5 : 0.44);
    soft(ctx, w * 0.76, horizon - h * 0.02, w * 0.22, h * 0.16, pal.glowHot, isDawn ? 0.38 : 0.24);
    soft(ctx, w * 0.2, h * 0.34, w * 0.3, h * 0.22, pal.mist, 0.12);

    // 3. storm cloud masses
    if (!isDawn) {
      for (let i = 0; i < 20; i += 1) {
        const cx = r() * w;
        const cy = h * (0.03 + r() * 0.34);
        const rx = w * (0.1 + r() * 0.2);
        const ry = h * (0.05 + r() * 0.13);
        soft(ctx, cx, cy, rx, ry, r() > 0.5 ? '#02070a' : '#0a1a1e', 0.4 + r() * 0.3, 'source-over');
      }
      for (let i = 0; i < 12; i += 1) {
        soft(ctx, w * (0.25 + r() * 0.75), h * (0.12 + r() * 0.28), w * (0.1 + r() * 0.16), h * (0.03 + r() * 0.06), '#446c74', 0.08 + r() * 0.1);
      }
    } else {
      for (let i = 0; i < 12; i += 1) {
        soft(ctx, r() * w, h * (0.05 + r() * 0.26), w * (0.14 + r() * 0.22), h * (0.05 + r() * 0.1), r() > 0.5 ? '#0c1518' : '#4a4a3c', 0.22 + r() * 0.16, 'source-over');
      }
    }

    // 4. lightning
    if (pal.lightning && o.lightning !== false) {
      soft(ctx, w * 0.6, h * 0.16, w * 0.34, h * 0.26, '#9fc6d4', 0.24);
      drawLightning(ctx, w * 0.64, -h * 0.02, w * 0.52, horizon * 0.86, seed + 11, { color: pal.lightning, width: Math.max(1.8, h * 0.003), branches: 3 });
      drawLightning(ctx, w * 0.4, h * 0.05, w * 0.35, horizon * 0.7, seed + 23, { color: pal.lightning, width: Math.max(1, h * 0.0017), branches: 1 });
    }

    // 5. far ridges + pine belts
    drawRidge(ctx, w, h, horizon - h * 0.055, h * 0.02, pal, 0.6, 'far', 'far');
    drawRidge(ctx, w, h, horizon - h * 0.02, h * 0.03, pal, 2.1, 'mid', 'mid');
    soft(ctx, w * 0.6, horizon - h * 0.02, w * 0.55, h * 0.07, pal.mist, 0.26);
    soft(ctx, w * 0.82, horizon + h * 0.01, w * 0.3, h * 0.055, pal.mistWarm, 0.2);

    // 6. ground plane
    ctx.fillStyle = linear(ctx, 0, horizon - h * 0.02, 0, h, [[0, pal.ground0], [0.45, mix(pal.ground0, '#020605', 0.5)], [1, pal.ground1]]);
    ctx.beginPath();
    ctx.moveTo(0, horizon - h * 0.01);
    ctx.bezierCurveTo(w * 0.2, horizon - h * 0.045, w * 0.45, horizon + h * 0.015, w * 0.62, horizon - h * 0.005);
    ctx.bezierCurveTo(w * 0.82, horizon - h * 0.03, w * 0.94, horizon - h * 0.01, w, horizon + h * 0.012);
    ctx.lineTo(w, h); ctx.lineTo(0, h); ctx.closePath();
    ctx.fill();
    soft(ctx, w * 0.66, horizon + h * 0.09, w * 0.38, h * 0.12, pal.glow, 0.12);
    // wet ground streaks
    for (let i = 0; i < 24; i += 1) {
      const yy = horizon + h * (0.02 + r() * 0.3);
      const xx = r() * w;
      ctx.strokeStyle = rgba(i % 4 === 0 ? pal.lamp : pal.mist, 0.035 + r() * 0.07);
      ctx.lineWidth = 1 + r() * 2.6;
      ctx.beginPath();
      ctx.moveTo(xx, yy); ctx.lineTo(xx + w * (0.03 + r() * 0.1), yy + 1);
      ctx.stroke();
    }

    // 7. mid pines left / sides
    for (let i = 0; i < 16; i += 1) {
      const px = w * (0.02 + r() * 0.34);
      const py = horizon + h * (0.02 + r() * 0.06);
      const ht = h * (0.13 + r() * 0.12);
      drawPine(ctx, px, py, ht, ht * 0.46, mix(pal.pineMid, pal.pineNear, 0.4), pal.fernRim, 0.12);
    }
    for (let i = 0; i < 12; i += 1) {
      const px = w * (0.9 + r() * 0.12);
      const py = horizon + h * (0.01 + r() * 0.05);
      const ht = h * (0.14 + r() * 0.12);
      drawPine(ctx, px, py, ht, ht * 0.46, pal.pineNear, pal.fernRim, 0.1);
    }

    // 8. the site (tower / lamp) or open ridge
    const subject = o.subject || (variant === 'storm' || variant === 'dusk' ? 'tower' : 'none');
    if (subject === 'tower') drawTower(ctx, w, h, pal, { sign: o.sign, seed: seed + 5 });

    // optional eyes in the treeline
    if (o.eyes) {
      const ex = w * (o.eyesX || 0.57);
      const ey = h * (o.eyesY || 0.56);
      glow(ctx, ex, ey, 18, pal.lamp, 0.3);
      ctx.fillStyle = rgba(pal.lampCore, 0.94);
      ctx.beginPath(); ctx.ellipse(ex - 6, ey, 2.6, 1.7, 0, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.ellipse(ex + 7, ey + 1, 2.4, 1.5, 0, 0, TAU); ctx.fill();
    }

    // 9. foreground: tree line, branches, ferns
    ctx.save();
    // deep shade at the bottom corners
    soft(ctx, -w * 0.04, h * 1.02, w * 0.3, h * 0.36, '#010403', 0.92, 'source-over');
    soft(ctx, w * 1.03, h * 1.03, w * 0.32, h * 0.4, '#010403', 0.94, 'source-over');
    // foreground ferns
    drawFernCluster(ctx, w * 0.03, h * 1.0, h * 0.42, -1.12, 1.15, pal, 0.98, seed + 31);
    drawFernCluster(ctx, w * 0.13, h * 1.03, h * 0.34, -1.45, 0.95, pal, 0.94, seed + 37);
    drawFernCluster(ctx, w * 0.99, h * 0.98, h * 0.46, -1.98, 1.2, pal, 0.98, seed + 41);
    drawFernCluster(ctx, w * 0.89, h * 1.02, h * 0.32, -1.7, 0.9, pal, 0.92, seed + 43);
    // top-right branch and trunk on the right edge
    drawBranch(ctx, w * 1.015, h * 0.2, h * 0.5, Math.PI * 0.82, pal, seed + 53, 1);
    ctx.strokeStyle = pal.near;
    ctx.lineWidth = Math.max(8, w * 0.012);
    ctx.beginPath();
    ctx.moveTo(w * 1.012, h * 0.56);
    ctx.bezierCurveTo(w * 0.965, h * 0.64, w * 0.966, h * 0.8, w * 0.985, h * 1.02);
    ctx.stroke();
    ctx.strokeStyle = rgba(pal.fernRim, 0.14);
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(w * 0.997, h * 0.58);
    ctx.bezierCurveTo(w * 0.955, h * 0.68, w * 0.96, h * 0.83, w * 0.978, h * 1.0);
    ctx.stroke();
    ctx.restore();

    // 10. drifting mist
    soft(ctx, w * 0.62, h * 0.74, w * 0.34, h * 0.05, pal.mist, isDawn ? 0.3 : 0.2);
    soft(ctx, w * 0.84, h * 0.8, w * 0.22, h * 0.05, pal.mistWarm, 0.16);

    // 11. rain
    if (o.rain !== false) addRain(ctx, w, h, seed + 71, { color: pal.rain, count: Math.round((w * h) / 4200) });

    // 12. film finish
    addGrain(ctx, w, h, o.grain == null ? 0.55 : o.grain);
    addVignette(ctx, w, h, o.vignette == null ? 0.82 : o.vignette);
    return { width: w, height: h };
  }

  const backdropWatchers = new WeakMap();
  /** Paint now + repaint on resize (debounced). */
  function mountBackdrop(canvas, opts) {
    if (!canvas) return;
    try { paintBackdrop(canvas, opts || {}); } catch (e) { console.warn('[nightfall] backdrop paint failed', e); }
    if (backdropWatchers.has(canvas)) return;
    if (typeof ResizeObserver === 'undefined') return;
    let timer = 0;
    const ro = new ResizeObserver(() => {
      global.clearTimeout(timer);
      timer = global.setTimeout(() => {
        try { paintBackdrop(canvas, opts || {}); } catch (e) { /* keep last frame */ }
      }, 160);
    });
    ro.observe(canvas);
    backdropWatchers.set(canvas, ro);
  }

  /* ------------------------------- map ------------------------------------ */

  function paintMap(canvas, opts) {
    const o = opts || {};
    let rect;
    try { rect = canvas.getBoundingClientRect(); } catch (e) { rect = { width: 0, height: 0 }; }
    const w = Math.max(2, Math.round(o.width || rect.width || 900));
    const h = Math.max(2, Math.round(o.height || rect.height || 480));
    const dpr = Math.min(o.maxDpr || 2, global.devicePixelRatio || 1);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const X = (v) => v * w;
    const Y = (v) => v * h;
    const r = rng(o.seed || 604);
    ctx.fillStyle = linear(ctx, 0, 0, w, h, [[0, '#0a1713'], [0.5, '#0c1b16'], [1, '#07110e']]);
    ctx.fillRect(0, 0, w, h);

    // terrain mottles
    for (let i = 0; i < 140; i += 1) {
      ellipseBlob(ctx, r() * w, r() * h, w * (0.012 + r() * 0.05), h * (0.01 + r() * 0.03), r() > 0.5 ? '#14291e' : '#0a1712', 0.2 + r() * 0.2, r() * 3);
    }

    // contour rings around two hills
    function contour(cx, cy, rad, seed, color, width, alpha) {
      ctx.save();
      ctx.strokeStyle = rgba(color, alpha);
      ctx.lineWidth = width;
      ctx.beginPath();
      const n = 64;
      for (let i = 0; i <= n; i += 1) {
        const a = (i / n) * TAU;
        const rr = rad * (1 + Math.sin(a * 3 + seed) * 0.12 + Math.sin(a * 5 + seed * 2.3) * 0.06);
        const x = cx + Math.cos(a) * rr * 1.28;
        const y = cy + Math.sin(a) * rr * 0.82;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();
      ctx.restore();
    }
    for (let i = 0; i < 8; i += 1) {
      contour(X(0.34), Y(0.6), X(0.05 + i * 0.027), 1.3, '#6fb0a0', i === 4 ? 1.2 : 0.8, i === 4 ? 0.34 : 0.17);
    }
    for (let i = 0; i < 6; i += 1) {
      contour(X(0.74), Y(0.43), X(0.045 + i * 0.025), 4.1, '#6fb0a0', i === 3 ? 1.2 : 0.8, i === 3 ? 0.3 : 0.15);
    }

    // river
    ctx.save();
    const river = new Path2D();
    river.moveTo(X(-0.02), Y(0.36));
    river.bezierCurveTo(X(0.2), Y(0.32), X(0.28), Y(0.52), X(0.42), Y(0.6));
    river.bezierCurveTo(X(0.56), Y(0.68), X(0.66), Y(0.86), X(0.82), Y(0.78));
    river.bezierCurveTo(X(0.9), Y(0.74), X(0.96), Y(0.66), X(1.02), Y(0.68));
    ctx.globalCompositeOperation = 'screen';
    ctx.strokeStyle = rgba('#1e4c48', 0.72); ctx.lineWidth = Math.max(16, h * 0.05); ctx.lineCap = 'round'; ctx.stroke(river);
    ctx.globalCompositeOperation = 'source-over';
    ctx.strokeStyle = rgba('#173f3c', 0.95); ctx.lineWidth = Math.max(12, h * 0.035); ctx.stroke(river);
    ctx.strokeStyle = rgba('#6fb0a0', 0.26); ctx.lineWidth = 1.2; ctx.stroke(river);
    ctx.strokeStyle = rgba('#9fd8cc', 0.13); ctx.lineWidth = 1; ctx.setLineDash([6, 12]); ctx.stroke(river);
    ctx.restore();

    // forest clusters
    const cluster = (cx, cy, sx, sy, n) => {
      for (let i = 0; i < n; i += 1) {
        const a = r() * TAU;
        const d = Math.pow(r(), 0.6);
        const x = cx + Math.cos(a) * sx * d;
        const y = cy + Math.sin(a) * sy * d;
        const rr = 2 + r() * 6;
        ellipseBlob(ctx, x, y, rr * 1.5, rr, r() > 0.55 ? '#173425' : '#0c2118', 0.55, r());
        ellipseBlob(ctx, x - rr * 0.5, y - rr * 0.4, rr * 0.7, rr * 0.5, '#3b5b36', 0.3, r());
      }
    };
    cluster(X(0.13), Y(0.28), X(0.11), Y(0.16), 60);
    cluster(X(0.87), Y(0.22), X(0.1), Y(0.13), 46);
    cluster(X(0.2), Y(0.84), X(0.14), Y(0.13), 60);
    cluster(X(0.86), Y(0.85), X(0.12), Y(0.13), 54);
    cluster(X(0.66), Y(0.62), X(0.08), Y(0.1), 26);

    // clearing glow
    soft(ctx, X(0.56), Y(0.57), X(0.22), Y(0.2), '#4c6a44', 0.22, 'source-over');

    // road from south to gate
    const road = new Path2D();
    road.moveTo(X(0.57), Y(1.02));
    road.bezierCurveTo(X(0.55), Y(0.84), X(0.58), Y(0.72), X(0.56), Y(0.62));
    road.bezierCurveTo(X(0.54), Y(0.5), X(0.55), Y(0.38), X(0.6), Y(0.26));
    ctx.save();
    ctx.strokeStyle = rgba('#3a2d1c', 0.85); ctx.lineWidth = 9; ctx.lineCap = 'round'; ctx.stroke(road);
    ctx.strokeStyle = rgba('#6b5331', 0.55); ctx.lineWidth = 2; ctx.setLineDash([2, 7]); ctx.stroke(road);
    ctx.restore();

    // fence line
    const fenceY = (v) => Y(0.265 + Math.sin(v * 5.2 + 0.4) * 0.02);
    ctx.save();
    ctx.strokeStyle = rgba('#d6cbb2', 0.5); ctx.lineWidth = 1.2;
    ctx.beginPath();
    for (let i = 0; i <= 40; i += 1) { const v = i / 40; const x = X(v); const y = fenceY(v); if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); }
    ctx.stroke();
    ctx.strokeStyle = rgba('#d6cbb2', 0.22); ctx.setLineDash([3, 4]);
    ctx.beginPath();
    for (let i = 0; i <= 40; i += 1) { const v = i / 40; const x = X(v); const y = fenceY(v) - 6; if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); }
    ctx.stroke();
    ctx.setLineDash([]);
    for (let i = 0; i <= 30; i += 1) {
      const v = i / 30;
      ctx.fillStyle = '#c6bca2';
      ctx.fillRect(X(v) - 1, fenceY(v) - 6, 2, 9);
    }
    ctx.restore();

    // sector boundary
    ctx.save();
    ctx.strokeStyle = rgba('#e6a94a', 0.28); ctx.lineWidth = 1; ctx.setLineDash([7, 8]);
    ctx.strokeRect(X(0.38), Y(0.32), X(0.42), Y(0.46));
    ctx.restore();

    // lamps
    const lamps = o.lamps || [{ x: 0.24, y: 0.275, label: 'L1' }, { x: 0.4, y: 0.262, label: 'L2' }, { x: 0.6, y: 0.27, label: 'L3' }, { x: 0.77, y: 0.25, label: 'L4' }];
    for (let i = 0; i < lamps.length; i += 1) {
      const L = lamps[i];
      const lx = X(L.x);
      const ly = fenceY(L.x);
      glow(ctx, lx, ly, h * 0.055, '#e6a94a', 0.3);
      ctx.fillStyle = '#ffd58a';
      ctx.beginPath(); ctx.arc(lx, ly, 3.2, 0, TAU); ctx.fill();
      ctx.strokeStyle = rgba('#e6a94a', 0.7); ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(lx, ly, 8, 0, TAU); ctx.stroke();
      ctx.strokeStyle = rgba('#e6a94a', 0.28);
      ctx.beginPath(); ctx.arc(lx, ly, 15, 0, TAU); ctx.stroke();
      ctx.fillStyle = rgba('#f1ebd9', 0.78);
      ctx.font = '600 9px "SF Mono", Menlo, monospace';
      ctx.fillText(L.label || 'L' + (i + 1), lx + 11, ly - 9);
    }
    // a teal signal pin + a blood contact marker
    const px = X(0.63), py = Y(0.56);
    ctx.save(); ctx.translate(px, py); ctx.rotate(Math.PI / 4);
    ctx.fillStyle = '#6fb0a0'; ctx.fillRect(-3.5, -3.5, 7, 7);
    ctx.strokeStyle = rgba('#6fb0a0', 0.4); ctx.strokeRect(-9, -9, 18, 18);
    ctx.restore();
    ctx.fillStyle = rgba('#f1ebd9', 0.7); ctx.font = '600 9px "SF Mono", Menlo, monospace';
    ctx.fillText('SIG-07', px + 12, py + 3);
    // scan rings
    ctx.strokeStyle = rgba('#6fb0a0', 0.1); ctx.lineWidth = 1;
    for (let i = 1; i <= 3; i += 1) { ctx.beginPath(); ctx.arc(X(0.56), Y(0.56), i * h * 0.06, 0, TAU); ctx.stroke(); }

    // grid
    ctx.save();
    ctx.strokeStyle = rgba('#ece5d3', 0.055); ctx.lineWidth = 1;
    for (let i = 1; i < 8; i += 1) { ctx.beginPath(); ctx.moveTo(X(i / 8), 0); ctx.lineTo(X(i / 8), h); ctx.stroke(); }
    for (let j = 1; j < 5; j += 1) { ctx.beginPath(); ctx.moveTo(0, Y(j / 5)); ctx.lineTo(w, Y(j / 5)); ctx.stroke(); }
    ctx.fillStyle = rgba('#ece5d3', 0.3);
    ctx.font = '600 8px "SF Mono", Menlo, monospace';
    for (let i = 0; i < 8; i += 1) ctx.fillText(String.fromCharCode(65 + i), X(i / 8) + 4, 12);
    for (let j = 0; j < 5; j += 1) ctx.fillText('0' + (j + 1), 4, Y(j / 5) + 12);
    ctx.restore();

    // labels
    ctx.save();
    ctx.fillStyle = rgba('#ece5d3', 0.42);
    ctx.font = '600 9px "Avenir Next Condensed","Arial Narrow",sans-serif';
    ctx.fillText('NORTH RIDGE  /  SECTOR 04', X(0.39), Y(0.97));
    ctx.fillStyle = rgba('#6fb0a0', 0.5);
    ctx.fillText('RIVER', X(0.37), Y(0.64));
    ctx.fillStyle = rgba('#e6a94a', 0.62);
    ctx.fillText('PERIMETER 04', X(0.64), Y(0.32));
    ctx.restore();

    // compass
    ctx.save();
    ctx.translate(X(0.945), Y(0.13));
    ctx.strokeStyle = rgba('#ece5d3', 0.5); ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(0, 0, 14, 0, TAU); ctx.stroke();
    ctx.fillStyle = '#e6a94a';
    ctx.beginPath(); ctx.moveTo(0, -19); ctx.lineTo(4, 0); ctx.lineTo(-4, 0); ctx.closePath(); ctx.fill();
    ctx.fillStyle = rgba('#ece5d3', 0.5);
    ctx.beginPath(); ctx.moveTo(0, 20); ctx.lineTo(4, 0); ctx.lineTo(-4, 0); ctx.closePath(); ctx.fill();
    ctx.fillStyle = rgba('#ece5d3', 0.8); ctx.font = '700 9px "SF Mono", Menlo, monospace'; ctx.textAlign = 'center';
    ctx.fillText('N', 0, -22);
    ctx.restore();

    // scale bar
    ctx.save();
    ctx.fillStyle = rgba('#ece5d3', 0.42); ctx.font = '600 8px "SF Mono", Menlo, monospace';
    ctx.fillText('0', X(0.045), Y(0.93));
    ctx.fillRect(X(0.045), Y(0.945), X(0.075), 3);
    ctx.fillRect(X(0.0825), Y(0.945), X(0.0375), 3);
    ctx.fillStyle = 'rgba(4,9,8,0.8)';
    ctx.fillRect(X(0.045), Y(0.945), X(0.0375), 3);
    ctx.fillStyle = rgba('#ece5d3', 0.42);
    ctx.fillText('1.2 km', X(0.128), Y(0.93));
    ctx.restore();

    addGrain(ctx, w, h, 0.45);
    addVignette(ctx, w, h, 0.62);
    return { width: w, height: h };
  }

  const mapWatchers = new WeakMap();
  /** Paint map + optional radar sweep animation. Returns a controller {stop}. */
  function mountMap(canvas, opts) {
    if (!canvas) return null;
    const o = opts || {};
    let base = null;
    let raf = 0;
    let running = true;
    let t0 = 0;
    const reduced = global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches;
    function build() {
      const w = Math.max(2, Math.round(canvas.clientWidth || o.width || 900));
      const h = Math.max(2, Math.round(canvas.clientHeight || o.height || 480));
      base = global.document.createElement('canvas');
      paintMap(base, Object.assign({}, o, { width: w, height: h, maxDpr: 1 }));
      canvas.width = Math.round(w * Math.min(2, global.devicePixelRatio || 1));
      canvas.height = Math.round(h * Math.min(2, global.devicePixelRatio || 1));
      t0 = 0;
    }
    function draw(ts) {
      if (!running || !base) return;
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      if (!w || !h) { raf = global.requestAnimationFrame(draw); return; }
      const dpr = Math.min(2, global.devicePixelRatio || 1);
      const ctx = canvas.getContext('2d');
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      ctx.drawImage(base, 0, 0, w, h);
      if (!t0) t0 = ts;
      const t = (ts - t0) / 1000;
      const cx = w * 0.56, cy = h * 0.56;
      const rr = Math.max(w, h) * 0.55;
      const ang = t * 0.55 - Math.PI / 2;
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, rr, ang - 0.24, ang);
      ctx.closePath();
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, rr);
      g.addColorStop(0, 'rgba(111,176,160,0)');
      g.addColorStop(0.7, 'rgba(111,176,160,0.07)');
      g.addColorStop(1, 'rgba(111,176,160,0.2)');
      ctx.fillStyle = g;
      ctx.fill();
      ctx.strokeStyle = 'rgba(150,220,205,0.32)';
      ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(ang) * rr, cy + Math.sin(ang) * rr); ctx.stroke();
      ctx.restore();
      // pulse blips
      for (let i = 0; i < 3; i += 1) {
        const bx = w * (0.56 + [0.06, -0.16, 0.21][i]);
        const by = h * (0.56 + [0.02, 0.11, -0.14][i]);
        const phase = (t * 0.5 + i * 0.33) % 1;
        ctx.strokeStyle = rgba('#6fb0a0', (1 - phase) * 0.5);
        ctx.lineWidth = 1;
        ctx.beginPath(); ctx.arc(bx, by, 3 + phase * 15, 0, TAU); ctx.stroke();
      }
      raf = global.requestAnimationFrame(draw);
    }
    build();
    if (reduced || o.animated === false) {
      const c = canvas.getContext('2d');
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.drawImage(base, 0, 0, canvas.width, canvas.height);
    } else {
      raf = global.requestAnimationFrame(draw);
    }
    if (typeof ResizeObserver !== 'undefined' && !mapWatchers.has(canvas)) {
      let timer = 0;
      const ro = new ResizeObserver(() => {
        global.clearTimeout(timer);
        timer = global.setTimeout(() => { build(); if (reduced || o.animated === false) { const c = canvas.getContext('2d'); c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(base, 0, 0, canvas.width, canvas.height); } }, 180);
      });
      ro.observe(canvas);
      mapWatchers.set(canvas, ro);
    }
    return { stop() { running = false; if (raf) global.cancelAnimationFrame(raf); } };
  }

  /* ------------------------------- charts --------------------------------- */

  function chart(canvas, series, opts) {
    if (!canvas) return;
    const o = opts || {};
    let rect;
    try { rect = canvas.getBoundingClientRect(); } catch (e) { rect = { width: 0, height: 0 }; }
    const w = Math.max(2, Math.round(o.width || rect.width || 520));
    const h = Math.max(2, Math.round(o.height || 150));
    const dpr = Math.min(2, global.devicePixelRatio || 1);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const lists = (Array.isArray(series) ? series : [series]).map((s) => (Array.isArray(s) ? s : (s.data || [])));
    let lo = o.min == null ? Infinity : o.min;
    let hi = o.max == null ? -Infinity : o.max;
    lists.forEach((arr) => arr.forEach((v) => { if (v < lo) lo = v; if (v > hi) hi = v; }));
    if (lo === Infinity) { lo = 0; hi = 1; }
    if (hi === lo) hi = lo + 1;
    const padT = 8, padB = 16, padL = 4, padR = 4;
    const iw = w - padL - padR;
    const ih = h - padT - padB;
    // grid
    ctx.strokeStyle = 'rgba(214,203,178,0.10)';
    ctx.lineWidth = 1;
    for (let i = 0; i <= 4; i += 1) {
      const yy = padT + (ih * i) / 4;
      ctx.beginPath(); ctx.moveTo(padL, yy); ctx.lineTo(w - padR, yy); ctx.stroke();
    }
    const palette = o.colors || ['#e6a94a', '#6fb0a0', '#c4432f'];
    lists.forEach((arr, si) => {
      if (!arr.length) return;
      const col = palette[si % palette.length];
      const pts = arr.map((v, i) => ({
        x: padL + (arr.length === 1 ? 0 : (i / (arr.length - 1)) * iw),
        y: padT + ih - ((v - lo) / (hi - lo)) * ih
      }));
      if (o.fill !== false) {
        const g = ctx.createLinearGradient(0, padT, 0, padT + ih);
        g.addColorStop(0, rgba(col, si === 0 ? 0.22 : 0.1));
        g.addColorStop(1, rgba(col, 0));
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(pts[0].x, padT + ih);
        pts.forEach((p) => ctx.lineTo(p.x, p.y));
        ctx.lineTo(pts[pts.length - 1].x, padT + ih);
        ctx.closePath();
        ctx.fill();
      }
      ctx.strokeStyle = rgba(col, si === 0 ? 0.95 : 0.7);
      ctx.lineWidth = si === 0 ? 1.8 : 1.2;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      pts.forEach((p, i) => { if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y); });
      ctx.stroke();
      const last = pts[pts.length - 1];
      glow(ctx, last.x, last.y, 12, col, 0.32);
      ctx.fillStyle = col;
      ctx.beginPath(); ctx.arc(last.x, last.y, 2.6, 0, TAU); ctx.fill();
    });
    if (o.labels && o.labels.length) {
      ctx.fillStyle = 'rgba(236,229,211,0.42)';
      ctx.font = '600 8px "SF Mono", Menlo, monospace';
      const n = o.labels.length;
      o.labels.forEach((lab, i) => {
        const x = padL + (n === 1 ? 0 : (i / (n - 1)) * iw);
        ctx.textAlign = i === 0 ? 'left' : i === n - 1 ? 'right' : 'center';
        ctx.fillText(lab, x, h - 3);
      });
    }
  }

  /* ---------------------------- top-down ground --------------------------- */

  function makeGround(opts) {
    const o = opts || {};
    const W = o.w || 1000;
    const H = o.h || 620;
    const scale = o.scale || 1.5;
    const seed = o.seed == null ? 41 : o.seed;
    const r = rng(seed);
    const c = global.document.createElement('canvas');
    c.width = Math.round(W * scale);
    c.height = Math.round(H * scale);
    const ctx = c.getContext('2d');
    ctx.scale(scale, scale);

    // base forest floor
    ctx.fillStyle = linear(ctx, 0, 0, 0, H, [[0, '#06110d'], [0.22, '#0e1f16'], [0.52, '#1a2c1d'], [0.82, '#122118'], [1, '#08120e']]);
    ctx.fillRect(0, 0, W, H);
    soft(ctx, W * 0.5, H * 0.62, W * 0.48, H * 0.4, '#3a5030', 0.3, 'source-over');

    // mottled grass / moss
    for (let i = 0; i < 260; i += 1) {
      const x = r() * W;
      const y = H * 0.2 + r() * H * 0.82;
      const rx = 14 + r() * 54;
      const ry = 5 + r() * 18;
      const cols = ['#0c1d14', '#17301f', '#213b25', '#2b4529', '#1a2c1c', '#352f1c', '#0a1811'];
      ellipseBlob(ctx, x, y, rx, ry, cols[Math.floor(r() * cols.length)], 0.14 + r() * 0.2, (r() - 0.5) * 0.8);
    }
    // leaf litter
    for (let i = 0; i < 130; i += 1) {
      const x = r() * W, y = 170 + r() * (H - 180);
      ellipseBlob(ctx, x, y, 1.5 + r() * 4.5, 1 + r() * 2.2, r() > 0.5 ? '#594424' : '#3d341f', 0.2 + r() * 0.28, r() * 3);
    }

    // winding path from the gate to bottom
    const path = new Path2D();
    path.moveTo(W * 0.5, H + 20);
    path.bezierCurveTo(W * 0.44, H * 0.8, W * 0.52, H * 0.58, W * 0.5, H * 0.4);
    path.bezierCurveTo(W * 0.49, H * 0.3, W * 0.5, H * 0.25, W * 0.5, 150);
    ctx.save();
    ctx.lineCap = 'round';
    ctx.strokeStyle = rgba('#2e2417', 0.85); ctx.lineWidth = 76; ctx.stroke(path);
    ctx.strokeStyle = rgba('#4b3a24', 0.55); ctx.lineWidth = 58; ctx.stroke(path);
    ctx.strokeStyle = rgba('#6a5333', 0.3); ctx.lineWidth = 30; ctx.stroke(path);
    ctx.strokeStyle = rgba('#1e1911', 0.7); ctx.lineWidth = 5; ctx.setLineDash([22, 34]); ctx.stroke(path);
    ctx.strokeStyle = rgba('#7d6540', 0.22); ctx.lineWidth = 2; ctx.setLineDash([30, 28]); ctx.stroke(path);
    ctx.restore();
    // path stones
    for (let i = 0; i < 22; i += 1) {
      const t = 0.06 + r() * 0.9;
      const x = W * (0.5 + (r() - 0.5) * 0.1) + Math.sin(t * 9) * 14;
      const y = H * (1 - t) * 0.96;
      ellipseBlob(ctx, x, y, 2 + r() * 4, 1.4 + r() * 2.6, r() > 0.5 ? '#5d513a' : '#3f3626', 0.55, r() * 2);
    }

    // puddles (wet reflections)
    const puddles = [[340, 380, 62, 20], [664, 330, 54, 17], [424, 486, 74, 22], [716, 492, 56, 16], [270, 512, 48, 15], [600, 420, 36, 11]];
    puddles.forEach((p, i) => {
      const [x, y, rx, ry] = p;
      ctx.save();
      ctx.fillStyle = linear(ctx, x - rx, y - ry, x + rx, y + ry, [[0, '#0b2223'], [0.5, '#081715'], [1, '#0d1e1a']]);
      ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, TAU); ctx.fill();
      ctx.strokeStyle = rgba('#9fbfb4', 0.25); ctx.lineWidth = 1.4; ctx.stroke();
      // reflection
      soft(ctx, x + rx * 0.2, y - ry * 0.1, rx * 0.72, ry * 0.7, i % 2 ? '#e6a94a' : '#6fb0a0', 0.2, 'screen');
      ctx.strokeStyle = rgba('#dceadf', 0.18); ctx.lineWidth = 1;
      ctx.beginPath(); ctx.ellipse(x - rx * 0.24, y, rx * 0.36, ry * 0.36, 0, 0, TAU); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(x + rx * 0.3, y + 2, rx * 0.2, ry * 0.24, 0, 0, TAU); ctx.stroke();
      ctx.restore();
    });

    // rocks
    const rocks = [[180, 330, 16], [142, 552, 24], [812, 563, 27], [744, 300, 14], [908, 398, 18], [266, 290, 11], [604, 584, 14]];
    rocks.forEach(([x, y, rr]) => {
      const pts = [];
      const n = 7;
      for (let i = 0; i < n; i += 1) {
        const a = (i / n) * TAU;
        const rad = rr * (0.7 + r() * 0.45);
        pts.push([x + Math.cos(a) * rad * 1.24, y + Math.sin(a) * rad * 0.72]);
      }
      ctx.fillStyle = rgba('#030807', 0.6);
      ctx.beginPath(); ctx.ellipse(x + 3, y + rr * 0.45, rr * 1.25, rr * 0.55, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = '#26312a';
      ctx.beginPath(); pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p[0], p[1]) : ctx.lineTo(p[0], p[1]))); ctx.closePath(); ctx.fill();
      ctx.fillStyle = rgba('#5b6a5b', 0.5);
      ctx.beginPath(); ctx.ellipse(x - rr * 0.25, y - rr * 0.28, rr * 0.6, rr * 0.3, -0.35, 0, TAU); ctx.fill();
      ctx.strokeStyle = rgba('#9fb3a2', 0.24); ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.ellipse(x - rr * 0.1, y - rr * 0.3, rr * 0.7, rr * 0.34, -0.3, Math.PI, Math.PI * 1.85); ctx.stroke();
      // moss
      ellipseBlob(ctx, x - rr * 0.2, y + rr * 0.1, rr * 0.5, rr * 0.25, '#4a6334', 0.35, 0.2);
    });

    // grass tufts
    for (let i = 0; i < 170; i += 1) {
      const x = 20 + r() * (W - 40);
      const y = 170 + r() * (H - 190);
      const s = 0.55 + r() * 0.9;
      ctx.strokeStyle = rgba(r() > 0.5 ? '#46613a' : '#2e4a30', 0.4 + r() * 0.3);
      ctx.lineWidth = 1 + r() * 0.7;
      ctx.lineCap = 'round';
      const blades = 3 + Math.floor(r() * 3);
      for (let b = 0; b < blades; b += 1) {
        const a = -Math.PI / 2 + (r() - 0.5) * 1.1;
        ctx.beginPath();
        ctx.moveTo(x + (b - 1) * 2, y);
        ctx.quadraticCurveTo(x + (b - 1) * 2 + Math.cos(a) * 5 * s, y - 6 * s, x + Math.cos(a) * 11 * s, y + Math.sin(a) * 12 * s);
        ctx.stroke();
      }
    }

    // forest canopy at top (drawn over path origin) — dense treeline
    const canopy = (cx, cy, rad, n, dark) => {
      for (let i = 0; i < n; i += 1) {
        const a = r() * TAU;
        const d = Math.pow(r(), 0.7) * rad;
        const x = cx + Math.cos(a) * d * 1.55;
        const y = cy + Math.sin(a) * d * 0.72;
        const rr = 16 + r() * 24;
        ellipseBlob(ctx, x + 4, y + rr * 0.35, rr * 1.34, rr * 0.7, '#010504', 0.55, 0);
        ellipseBlob(ctx, x, y, rr * 1.25, rr * 0.82, dark ? '#07140e' : (r() > 0.5 ? '#0f2519' : '#16311f'), 0.95, 0);
        ellipseBlob(ctx, x - rr * 0.2, y - rr * 0.34, rr * 0.75, rr * 0.38, r() > 0.6 ? '#2e4e30' : '#22402a', 0.55, 0);
        ellipseBlob(ctx, x - rr * 0.42, y - rr * 0.48, rr * 0.38, rr * 0.2, '#5d7a49', 0.32, 0);
      }
    };
    for (let x = -20; x < W + 40; x += 44 + r() * 26) canopy(x, 26 + r() * 30, 46 + r() * 20, 5, true);
    for (let x = -20; x < W + 40; x += 56 + r() * 34) canopy(x, 96 + r() * 26, 38 + r() * 18, 4, false);
    canopy(20, 250, 60, 7, true);
    canopy(-6, 420, 54, 7, true);
    canopy(W + 8, 250, 64, 8, true);
    canopy(W - 4, 420, 54, 7, true);
    // trunks peeking at the edges
    for (let i = 0; i < 6; i += 1) {
      const x = i < 3 ? 6 + i * 26 : W - 12 - (i - 3) * 28;
      const y = 140 + r() * 150;
      ctx.fillStyle = '#050d09';
      ctx.beginPath(); ctx.moveTo(x, y + 90); ctx.lineTo(x + 9, y + 90); ctx.lineTo(x + 7, y - 20); ctx.lineTo(x + 2, y - 20); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = rgba('#6f7d61', 0.24); ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(x + 2, y + 80); ctx.lineTo(x + 3, y - 18); ctx.stroke();
    }
    // top forest floor shadow gradient
    ctx.fillStyle = linear(ctx, 0, 0, 0, 190, [[0, 'rgba(1,5,4,0.95)'], [0.5, 'rgba(2,7,5,0.6)'], [1, 'rgba(2,7,5,0)']]);
    ctx.fillRect(0, 0, W, 190);

    // ---- fence across the clearing ----
    const fy = (x) => 150 + Math.sin(x * 0.0075 + 0.9) * 7;
    // fence shadow
    ctx.save();
    ctx.strokeStyle = 'rgba(0,0,0,0.55)'; ctx.lineWidth = 12;
    ctx.beginPath();
    for (let x = 20; x <= W - 20; x += 12) { const y = fy(x) + 18; if (x === 20) ctx.moveTo(x, y); else ctx.lineTo(x, y); }
    ctx.stroke();
    ctx.restore();
    // wires
    for (let k = 0; k < 3; k += 1) {
      ctx.strokeStyle = rgba(k === 1 ? '#dfe4cd' : '#9aa790', 0.42 + k * 0.06);
      ctx.lineWidth = k === 1 ? 2 : 1.3;
      const sag = [46, 32, 18][k];
      ctx.beginPath();
      for (let x = 20; x <= W - 20; x += 10) {
        const y = fy(x) - sag + Math.sin(x * 0.033 + k * 1.4) * 2.2;
        if (x === 20) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    // posts
    for (let x = 40; x <= W - 30; x += 68) {
      const y = fy(x);
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.beginPath(); ctx.ellipse(x + 9, y + 12, 12, 5, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = '#0a110d';
      ctx.fillRect(x - 5, y - 64, 10, 80);
      ctx.fillStyle = '#252f23';
      ctx.fillRect(x - 5, y - 64, 4, 80);
      ctx.fillStyle = 'rgba(184,196,167,0.32)';
      ctx.fillRect(x - 4, y - 64, 1.6, 78);
      ctx.fillStyle = '#060c09';
      ctx.beginPath(); ctx.moveTo(x, y - 74); ctx.lineTo(x + 7, y - 62); ctx.lineTo(x - 7, y - 62); ctx.closePath(); ctx.fill();
      // hazard plate on every 3rd post
      if ((Math.round(x) - 40) % 204 === 0) {
        ctx.save();
        ctx.translate(x + 7, y - 34); ctx.rotate(-0.06);
        ctx.fillStyle = '#10140e'; ctx.fillRect(-15, -10, 30, 20);
        ctx.strokeStyle = rgba('#e6a94a', 0.6); ctx.lineWidth = 1; ctx.strokeRect(-15, -10, 30, 20);
        ctx.fillStyle = rgba('#e6a94a', 0.72);
        ctx.fillRect(-12, -6, 24, 2.4); ctx.fillRect(-12, -1, 15, 2.4); ctx.fillRect(-12, 4, 20, 2.4);
        ctx.restore();
      }
    }

    // crates + lantern prop at right
    function crate(x, y, w, h) {
      ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.beginPath(); ctx.ellipse(x + w * 0.5 + 6, y + h + 3, w * 0.58, 8, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = '#5d4a2d'; ctx.fillRect(x, y, w, h);
      ctx.fillStyle = '#7a633d'; ctx.fillRect(x, y, w, h * 0.18);
      ctx.strokeStyle = '#2a2114'; ctx.lineWidth = 2; ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
      ctx.beginPath(); ctx.moveTo(x + 3, y + 3); ctx.lineTo(x + w - 3, y + h - 3); ctx.stroke();
      ctx.strokeStyle = rgba('#e6a94a', 0.3); ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(x + w * 0.2, y + 4); ctx.lineTo(x + w * 0.2, y + h - 4); ctx.stroke();
      ctx.fillStyle = rgba('#efe2bf', 0.4); ctx.font = '700 8px "Arial Narrow",sans-serif'; ctx.fillText('B-04', x + w * 0.36, y + h * 0.62);
    }
    crate(848, 476, 40, 34);
    crate(886, 490, 30, 26);
    crate(858, 446, 28, 24);
    // oil drum left
    ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.beginPath(); ctx.ellipse(152, 428, 22, 7, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#3a3628'; ctx.beginPath(); ctx.ellipse(146, 390, 15, 7, 0, 0, TAU); ctx.fill();
    ctx.fillRect(131, 390, 30, 34);
    ctx.fillStyle = '#23261c'; ctx.beginPath(); ctx.ellipse(146, 424, 15, 7, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(230,169,74,0.55)'; ctx.fillRect(131, 398, 30, 6);
    ctx.fillStyle = '#0d120c'; ctx.beginPath(); ctx.ellipse(146, 390, 13, 5.6, 0, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#58604c'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.ellipse(146, 390, 15, 7, 0, 0, TAU); ctx.stroke();

    // foreground ferns
    drawFernCluster(ctx, 40, 612, 130, -1.1, 1.2, PALETTES.storm, 0.98, 903);
    drawFernCluster(ctx, 965, 618, 140, -1.98, 1.2, PALETTES.storm, 0.98, 907);
    drawFernCluster(ctx, 120, 606, 84, -1.45, 0.9, PALETTES.storm, 0.9, 911);
    drawFernCluster(ctx, 886, 608, 90, -1.7, 0.9, PALETTES.storm, 0.9, 913);

    // wet rim light on ground near fence
    soft(ctx, 500, 180, 420, 40, '#e6a94a', 0.07);
    // finish
    addGrain(ctx, W, H, 0.38);
    addVignette(ctx, W, H, 0.72);
    return c;
  }

  /* ------------------------------ UI helpers ------------------------------- */

  function initReveal(root) {
    const doc = global.document;
    if (!doc) return;
    doc.documentElement.classList.add('nf-js');
    const els = Array.from((root || doc).querySelectorAll('.nf-reveal'));
    const reduced = global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced || typeof IntersectionObserver === 'undefined') {
      els.forEach((el) => el.classList.add('is-in'));
      return;
    }
    const io = new IntersectionObserver((entries) => {
      entries.forEach((en) => {
        if (en.isIntersecting) {
          en.target.classList.add('is-in');
          io.unobserve(en.target);
        }
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -6% 0px' });
    els.forEach((el) => io.observe(el));
  }

  function toast(message, opts) {
    const doc = global.document;
    if (!doc) return;
    const o = opts || {};
    let stack = doc.querySelector('.nf-toast-stack');
    if (!stack) {
      stack = doc.createElement('div');
      stack.className = 'nf-toast-stack';
      stack.setAttribute('aria-live', 'polite');
      doc.body.appendChild(stack);
    }
    const el = doc.createElement('div');
    el.className = 'nf-toast';
    el.setAttribute('role', 'status');
    if (o.kind === 'danger') el.style.borderLeftColor = 'var(--nf-blood-hot)';
    if (o.kind === 'teal') el.style.borderLeftColor = 'var(--nf-teal)';
    const strong = doc.createElement('strong');
    strong.textContent = o.title || 'FIELD NOTE';
    const span = doc.createElement('span');
    span.textContent = message;
    el.appendChild(strong);
    el.appendChild(span);
    stack.appendChild(el);
    const ttl = o.ttl == null ? 3400 : o.ttl;
    global.setTimeout(() => {
      el.classList.add('is-out');
      global.setTimeout(() => el.remove(), 220);
    }, ttl);
  }

  function autoMount() {
    const doc = global.document;
    if (!doc) return;
    doc.querySelectorAll('[data-nf-backdrop]').forEach((el) => {
      if (el.tagName !== 'CANVAS') return;
      const variant = el.getAttribute('data-nf-backdrop') || 'storm';
      mountBackdrop(el, {
        variant,
        seed: Number(el.getAttribute('data-nf-seed') || 1993),
        subject: el.getAttribute('data-nf-subject') || undefined,
        sign: el.getAttribute('data-nf-sign-top') ? { top: el.getAttribute('data-nf-sign-top'), bottom: el.getAttribute('data-nf-sign-bottom') || '' } : undefined,
        eyes: el.hasAttribute('data-nf-eyes')
      });
    });
    initReveal(doc);
  }
  if (global.document) {
    if (global.document.readyState === 'loading') global.document.addEventListener('DOMContentLoaded', autoMount);
    else autoMount();
  }

  const Nightfall = {
    version: '1.0.0',
    TAU, clamp, lerp, rng, hash1, rgb, rgba, mix,
    palettes: PALETTES,
    paintBackdrop, mountBackdrop, paintMap, mountMap, chart,
    makeGround, rain, addRain, addGrain, addVignette, drawFernCluster, drawLightning,
    initReveal, toast
  };
  global.Nightfall = Nightfall;
  if (typeof module !== 'undefined' && module.exports) module.exports = Nightfall;
})(typeof window !== 'undefined' ? window : globalThis);
