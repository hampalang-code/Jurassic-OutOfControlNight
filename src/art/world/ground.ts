/**
 * Seamless 512×512 ground tiles and runtime FX masks.
 * Every motif that touches a tile edge is drawn with wrap-around copies so the
 * 512×512 tiles repeat without visible seams. Wrapped motifs receive a fresh
 * seeded RNG per copy, so all copies are pixel-identical where they meet.
 */
import type { SpriteArt } from './contract';
import {
  PAL,
  canvasSprite,
  rgba,
  rng,
  shape,
  traceBlob,
  traceLeaf,
  traceTube,
  strokeLine,
  grassBlades,
  paperFinish,
  halftone,
  linear,
  radial,
  lerp,
  type Pt,
} from './kit';

const TILE = 512;

/** Draw a motif at (x,y) and wrap it across tile edges when near a border. */
function wrapDraw(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  reach: number,
  fn: (c: CanvasRenderingContext2D, ox: number, oy: number, r: () => number) => void,
  seed = 1,
): void {
  const xs = [0];
  const ys = [0];
  if (x - reach < 0) xs.push(TILE);
  if (x + reach > TILE) xs.push(-TILE);
  if (y - reach < 0) ys.push(TILE);
  if (y + reach > TILE) ys.push(-TILE);
  for (const ox of xs) {
    for (const oy of ys) {
      fn(ctx, ox, oy, rng(seed * 9973 + 7));
    }
  }
}

/* ------------------------------------------------------------------ */
/* Seamless paper tiles (256px, aligned to 512 tile)                   */
/* ------------------------------------------------------------------ */

const tileCache = new Map<string, HTMLCanvasElement>();

function grainTile(): HTMLCanvasElement {
  const cached = tileCache.get('grain');
  if (cached) return cached;
  const cv = document.createElement('canvas');
  cv.width = 256;
  cv.height = 256;
  const c = cv.getContext('2d')!;
  const img = c.createImageData(256, 256);
  const r = rng(0x5eed);
  for (let i = 0; i < 256 * 256; i += 1) {
    const px = i * 4;
    if (r() < 0.5) {
      img.data[px] = 7;
      img.data[px + 1] = 17;
      img.data[px + 2] = 13;
      img.data[px + 3] = Math.floor(r() * 60);
    } else {
      img.data[px] = 255;
      img.data[px + 1] = 240;
      img.data[px + 2] = 208;
      img.data[px + 3] = Math.floor(r() * 40);
    }
  }
  c.putImageData(img, 0, 0);
  tileCache.set('grain', cv);
  return cv;
}

function fibreTile(): HTMLCanvasElement {
  const cached = tileCache.get('fibre');
  if (cached) return cached;
  const cv = document.createElement('canvas');
  cv.width = 256;
  cv.height = 256;
  const c = cv.getContext('2d')!;
  c.lineCap = 'round';
  const r = rng(0xf1b3e);
  for (let i = 0; i < 110; i += 1) {
    const x = r() * 256;
    const y = r() * 256;
    const len = 6 + r() * 22;
    const a = (r() - 0.5) * 0.9 + (r() > 0.5 ? 0.35 : -0.35);
    c.strokeStyle = r() > 0.48 ? rgba(PAL.cream, 0.12 + r() * 0.16) : rgba(PAL.ink, 0.1 + r() * 0.16);
    c.lineWidth = 0.7 + r() * 1.1;
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len);
    c.stroke();
  }
  tileCache.set('fibre', cv);
  return cv;
}

/** Wrapped scattered specks — keeps tile edges clean. */
function wrapSpeckle(
  ctx: CanvasRenderingContext2D,
  count: number,
  seed: number,
  colors: string[],
  sizeMin = 0.7,
  sizeMax = 2,
  alpha = 0.5,
): void {
  const r = rng(seed);
  for (let i = 0; i < count; i += 1) {
    const x = r() * TILE;
    const y = r() * TILE;
    const rad = lerp(sizeMin, sizeMax, r());
    const col = colors[Math.floor(r() * colors.length)];
    const a = alpha * (0.4 + r() * 0.6);
    const rot = r() * Math.PI;
    const elongated = r() > 0.7;
    wrapDraw(
      ctx,
      x,
      y,
      rad * 2 + 2,
      (c, ox, oy) => {
        c.save();
        c.globalAlpha = a;
        c.fillStyle = col;
        c.beginPath();
        if (elongated) c.ellipse(x + ox, y + oy, rad * 1.8, rad * 0.7, rot, 0, Math.PI * 2);
        else c.arc(x + ox, y + oy, rad, 0, Math.PI * 2);
        c.fill();
        c.restore();
      },
      seed + i * 17,
    );
  }
}

function groundFinish(ctx: CanvasRenderingContext2D, grain = 0.4, fibre = 0.28, seed = 1): void {
  ctx.save();
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = grain;
  ctx.fillStyle = ctx.createPattern(grainTile(), 'repeat')!;
  ctx.fillRect(0, 0, TILE, TILE);
  ctx.globalAlpha = fibre;
  ctx.fillStyle = ctx.createPattern(fibreTile(), 'repeat')!;
  ctx.fillRect(0, 0, TILE, TILE);
  ctx.restore();
  wrapSpeckle(ctx, 60, seed, [PAL.ink, PAL.cream, PAL.fog], 0.6, 1.8, 0.4);
}

/* ------------------------------------------------------------------ */
/* JUNGLE — wet mud, leaf litter, moss                                 */
/* ------------------------------------------------------------------ */

function drawJungle(ctx: CanvasRenderingContext2D): void {
  const R = rng(0x1a2b3c);
  ctx.fillStyle = '#1b2a1f';
  ctx.fillRect(0, 0, TILE, TILE);

  // broad soil / moss mottling
  const mottle = ['#223621', '#263a23', '#1e3322', '#2b3b25', '#17281d', '#2c3324', '#21351f'];
  for (let i = 0; i < 26; i += 1) {
    const x = R() * TILE;
    const y = R() * TILE;
    const r = 52 + R() * 96;
    const ratio = 0.55 + R() * 0.35;
    const col = mottle[Math.floor(R() * mottle.length)];
    const rot = R() * 6.28;
    wrapDraw(
      ctx,
      x,
      y,
      r * 1.25,
      (c, ox, oy) => {
        c.save();
        c.globalAlpha = 0.72;
        shape(c, (p) => traceBlob(p, x + ox, y + oy, r, r * ratio, i + 3, 0.22, 11), { fill: col });
        c.restore();
      },
      i + 1,
    );
    void rot;
  }

  // damp shaded hollows
  for (let i = 0; i < 9; i += 1) {
    const x = R() * TILE;
    const y = R() * TILE;
    const r = 34 + R() * 48;
    const rot = R() * 0.8;
    wrapDraw(
      ctx,
      x,
      y,
      r * 1.3,
      (c, ox, oy, rr) => {
        const g = radial(c, x + ox, y + oy, 2, r, [
          [0, rgba('#0e2018', 0.62)],
          [0.6, rgba('#0e2018', 0.36)],
          [1, rgba('#0e2018', 0)],
        ]);
        c.fillStyle = g;
        c.beginPath();
        c.ellipse(x + ox, y + oy, r, r * 0.62, rot + (rr() - 0.5) * 0.2, 0, Math.PI * 2);
        c.fill();
      },
      i + 20,
    );
  }

  // moss cushions
  const mossCols = ['#2f4a30', '#3d6b4a', '#35583a', '#4b7a4a'];
  for (let i = 0; i < 16; i += 1) {
    const x = 30 + R() * (TILE - 60);
    const y = 30 + R() * (TILE - 60);
    const rad = 22 + R() * 34;
    wrapDraw(
      ctx,
      x,
      y,
      rad * 1.8,
      (c, ox, oy, rr) => {
        for (let k = 0; k < 7; k += 1) {
          const a = rr() * Math.PI * 2;
          const d = rr() * rad;
          const mx = x + ox + Math.cos(a) * d;
          const my = y + oy + Math.sin(a) * d * 0.62;
          const brx = rad * (0.3 + rr() * 0.3);
          const bry = rad * (0.2 + rr() * 0.2);
          const col = mossCols[Math.floor(rr() * mossCols.length)];
          c.save();
          c.globalAlpha = 0.88;
          shape(c, (p) => traceBlob(p, mx, my, brx, bry, i * 11 + k, 0.26, 9), { fill: col });
          c.restore();
        }
        // tiny bright moss specks
        c.save();
        for (let k = 0; k < 16; k += 1) {
          const a = rr() * Math.PI * 2;
          const d = rr() * rad * 1.1;
          c.globalAlpha = 0.5 + rr() * 0.4;
          c.fillStyle = rr() > 0.5 ? '#6f9a58' : '#9fbd6a';
          c.beginPath();
          c.arc(x + ox + Math.cos(a) * d, y + oy + Math.sin(a) * d * 0.66, 1.2 + rr() * 1.8, 0, Math.PI * 2);
          c.fill();
        }
        c.restore();
      },
      i + 50,
    );
  }

  // wet puddles (dark teal, cold sky sheen + ripple rings)
  for (let i = 0; i < 7; i += 1) {
    const x = 40 + R() * (TILE - 80);
    const y = 40 + R() * (TILE - 80);
    const rx = 36 + R() * 40;
    const ry = rx * (0.42 + R() * 0.2);
    wrapDraw(
      ctx,
      x,
      y,
      rx * 1.4,
      (c, ox, oy) => {
        const px = x + ox;
        const py = y + oy;
        c.save();
        shape(c, (p) => traceBlob(p, px, py, rx, ry, i * 7 + 2, 0.18, 11), {
          fill: '#102a29',
          ink: rgba('#07110d', 0.55),
          lw: 2,
        });
        // cold sky reflection
        const g = linear(c, px - rx, py - ry, px + rx, py + ry, [
          [0, rgba('#3f7f7a', 0.1)],
          [0.5, rgba('#6fb3a9', 0.42)],
          [1, rgba('#2f5f5c', 0.1)],
        ]);
        c.globalAlpha = 0.7;
        c.fillStyle = g;
        c.beginPath();
        c.ellipse(px - rx * 0.12, py - ry * 0.18, rx * 0.62, ry * 0.46, -0.2, 0, Math.PI * 2);
        c.fill();
        // warm amber glint
        c.globalAlpha = 0.5;
        c.fillStyle = rgba('#f2b33d', 0.5);
        c.beginPath();
        c.ellipse(px + rx * 0.3, py + ry * 0.12, rx * 0.18, ry * 0.14, 0.2, 0, Math.PI * 2);
        c.fill();
        // ripples
        c.globalAlpha = 0.42;
        c.strokeStyle = PAL.fog;
        c.lineWidth = 1.3;
        for (let k = 1; k <= 2; k += 1) {
          c.beginPath();
          c.ellipse(px + rx * 0.08, py + ry * 0.05, rx * 0.22 * k, ry * 0.2 * k, 0.1, 0, Math.PI * 2);
          c.stroke();
        }
        c.restore();
      },
      i + 80,
    );
  }

  // fallen twigs
  for (let i = 0; i < 18; i += 1) {
    const x = 20 + R() * (TILE - 40);
    const y = 20 + R() * (TILE - 40);
    const len = 18 + R() * 34;
    const a = R() * Math.PI * 2;
    const bend = (R() - 0.5) * 8;
    wrapDraw(
      ctx,
      x,
      y,
      len + 10,
      (c, ox, oy) => {
        const p0: Pt = [x + ox, y + oy];
        const p1: Pt = [x + ox + Math.cos(a) * len * 0.5 - Math.sin(a) * bend, y + oy + Math.sin(a) * len * 0.5 + Math.cos(a) * bend];
        const p2: Pt = [x + ox + Math.cos(a) * len, y + oy + Math.sin(a) * len];
        c.save();
        c.globalAlpha = 0.92;
        shape(c, (p) => traceTube(p, [p0, p1, p2], [2.6, 2.1, 1.2], 6), { fill: '#4a3722', ink: '#07110d', lw: 1.8 });
        c.globalAlpha = 0.5;
        strokeLine(c, [[p0[0], p0[1] - 1.2], [p1[0], p1[1] - 1.2], [p2[0], p2[1] - 0.8]], { color: '#b9853b', lw: 1.2 });
        c.restore();
      },
      i + 110,
    );
  }

  // grass tufts / small ground plants
  for (let i = 0; i < 30; i += 1) {
    const x = 14 + R() * (TILE - 28);
    const y = 14 + R() * (TILE - 28);
    const spread = 14 + R() * 16;
    const h = 12 + R() * 16;
    const count = 5 + Math.floor(R() * 4);
    wrapDraw(
      ctx,
      x,
      y,
      36,
      (c, ox, oy) => {
        c.save();
        c.globalAlpha = 0.92;
        grassBlades(c, x + ox, y + oy, spread, count, h, ['#3d6b4a', '#4f7a45', '#5f8a4c', '#6f9a58'], i * 13 + 5, rgba('#07110d', 0.8), 1.6);
        c.restore();
      },
      i + 150,
    );
  }

  // small fern rosettes
  for (let i = 0; i < 7; i += 1) {
    const x = 36 + R() * (TILE - 72);
    const y = 36 + R() * (TILE - 72);
    wrapDraw(
      ctx,
      x,
      y,
      66,
      (c, ox, oy, rr) => {
        c.save();
        c.globalAlpha = 0.9;
        for (let k = 0; k < 5; k += 1) {
          const a = -Math.PI * 0.5 + (k - 2) * 0.5 + (rr() - 0.5) * 0.2;
          const len = 22 + rr() * 12;
          shape(c, (p) => traceLeaf(p, x + ox, y + oy, len, 6.5, a + Math.PI * 0.5, 5), {
            fill: k % 2 ? '#4f7a45' : '#5f8a4c',
            ink: rgba('#07110d', 0.85),
            lw: 1.7,
          });
        }
        c.restore();
      },
      i + 190,
    );
  }

  // pebbles
  for (let i = 0; i < 26; i += 1) {
    const x = 12 + R() * (TILE - 24);
    const y = 12 + R() * (TILE - 24);
    const rx = 3 + R() * 6;
    const stoneCol = R() > 0.5 ? '#3f4d4b' : '#4a5a56';
    wrapDraw(
      ctx,
      x,
      y,
      rx + 6,
      (c, ox, oy) => {
        c.save();
        c.globalAlpha = 0.86;
        shape(c, (p) => traceBlob(p, x + ox, y + oy, rx, rx * 0.68, i + 5, 0.2, 8), {
          fill: stoneCol,
          ink: rgba('#07110d', 0.8),
          lw: 1.4,
        });
        c.globalAlpha = 0.65;
        c.fillStyle = '#7d928d';
        c.beginPath();
        c.ellipse(x + ox - rx * 0.25, y + oy - rx * 0.25, rx * 0.36, rx * 0.22, -0.3, 0, Math.PI * 2);
        c.fill();
        c.restore();
      },
      i + 230,
    );
  }

  // fallen leaves — the signature jungle confetti
  const leafCols = ['#8a4f2a', '#a86a32', '#c08a3c', '#8c6a34', '#5f6a32', '#6f7a3a', '#7a4426', '#b9853b'];
  for (let i = 0; i < 120; i += 1) {
    const x = 8 + R() * (TILE - 16);
    const y = 8 + R() * (TILE - 16);
    const len = 6 + R() * 10;
    const a = R() * Math.PI * 2;
    const col = leafCols[Math.floor(R() * leafCols.length)];
    wrapDraw(
      ctx,
      x,
      y,
      len + 8,
      (c, ox, oy) => {
        c.save();
        c.translate(ox, oy);
        c.save();
        c.translate(1.4, 2);
        c.globalAlpha = 0.4;
        shape(c, (p) => traceLeaf(p, x, y, len, len * 0.36, a, 1.5), { fill: '#07110d' });
        c.restore();
        c.globalAlpha = 0.94;
        shape(c, (p) => traceLeaf(p, x, y, len, len * 0.36, a, 1.5), { fill: col, ink: rgba('#07110d', 0.78), lw: 1.3 });
        c.globalAlpha = 0.6;
        strokeLine(c, [[x + Math.cos(a) * 1.5, y + Math.sin(a) * 1.5], [x + Math.cos(a) * len * 0.8, y + Math.sin(a) * len * 0.8]], {
          color: '#f2b33d',
          lw: 0.9,
          smooth: false,
        });
        c.restore();
      },
      i + 300,
    );
  }

  // wet glints + leaf-litter specks
  wrapSpeckle(ctx, 100, 0x71, ['#6f9892', '#f2b33d', '#9fbd6a', '#07110d'], 0.7, 2.1, 0.55);

  groundFinish(ctx, 0.44, 0.3, 0x11);
}

/* ------------------------------------------------------------------ */
/* VISITOR — walnut parquet + ornamental teal/amber carpet runner       */
/* ------------------------------------------------------------------ */

function drawVisitor(ctx: CanvasRenderingContext2D): void {
  const R = rng(0x2b3c4d);
  // ---- wood planks -------------------------------------------------
  const rowH = 64;
  const tones = ['#3b2c20', '#35271d', '#423125', '#392b20', '#3f2e22', '#33251c', '#453426', '#37291e'];
  for (let row = 0; row < TILE / rowH; row += 1) {
    const y0 = row * rowH;
    ctx.fillStyle = tones[row % tones.length];
    ctx.fillRect(0, y0, TILE, rowH);
    // periodic wood grain
    for (let g = 0; g < 12; g += 1) {
      const baseY = y0 + 8 + R() * (rowH - 16);
      const amp = 2 + R() * 4;
      const k = 1 + Math.floor(R() * 2);
      const phase = R() * Math.PI * 2;
      const light = R() > 0.45;
      ctx.save();
      ctx.strokeStyle = light ? rgba('#d9a25e', 0.13 + R() * 0.1) : rgba('#120c08', 0.22 + R() * 0.14);
      ctx.lineWidth = 1 + R() * 1.8;
      ctx.beginPath();
      for (let x = 0; x <= TILE; x += 8) {
        const y = baseY + Math.sin((x / TILE) * Math.PI * 2 * k + phase) * amp;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
      ctx.restore();
    }
    // knots
    for (let kn = 0; kn < 2; kn += 1) {
      const kx = R() * TILE;
      const ky = y0 + 14 + R() * (rowH - 28);
      wrapDraw(
        ctx,
        kx,
        ky,
        22,
        (c, ox, oy) => {
          c.save();
          c.strokeStyle = rgba('#1a110b', 0.55);
          c.lineWidth = 1.6;
          for (let ring = 1; ring <= 3; ring += 1) {
            c.beginPath();
            c.ellipse(kx + ox, ky + oy, 4 * ring, 2.4 * ring, 0.3, 0, Math.PI * 2);
            c.stroke();
          }
          c.restore();
        },
        row * 10 + kn,
      );
    }
    // plank joints (staggered every row)
    const joints = row % 2 === 0 ? [86, 300, 454] : [178, 388];
    for (const jx of joints) {
      ctx.fillStyle = rgba('#0c0806', 0.72);
      ctx.fillRect(jx, y0, 3, rowH);
      ctx.fillStyle = rgba('#e0b070', 0.16);
      ctx.fillRect(jx + 3, y0 + 2, 1.4, rowH - 4);
      // nails
      for (const ny of [y0 + 9, y0 + rowH - 11]) {
        ctx.fillStyle = rgba('#0c0806', 0.8);
        ctx.beginPath();
        ctx.arc(jx - 5, ny, 2.1, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = rgba('#d7b25c', 0.65);
        ctx.beginPath();
        ctx.arc(jx - 5.5, ny - 0.6, 0.9, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // bevel highlight / shadow at row edges
    ctx.fillStyle = rgba('#ffd9a0', 0.12);
    ctx.fillRect(0, y0, TILE, 1.6);
    ctx.fillStyle = rgba('#07110d', 0.62);
    ctx.fillRect(0, y0 + rowH - 2.4, TILE, 2.4);
    ctx.fillStyle = rgba('#07110d', 0.38);
    ctx.fillRect(0, y0 + rowH - 5, TILE, 2.6);
  }

  // ---- carpet runner band (y 196..316) -----------------------------
  const top = 196;
  const bot = 316;
  const mid = (top + bot) / 2;
  // brass inlay strips
  for (const sy of [top - 9, bot + 1]) {
    ctx.fillStyle = '#c99a45';
    ctx.fillRect(0, sy, TILE, 8);
    ctx.fillStyle = rgba('#ffe6a0', 0.55);
    ctx.fillRect(0, sy + 1, TILE, 2);
    ctx.fillStyle = rgba('#4a3115', 0.85);
    ctx.fillRect(0, sy + 6.4, TILE, 1.8);
    ctx.fillStyle = rgba('#07110d', 0.8);
    ctx.fillRect(0, sy + 8, TILE, 1.6);
    ctx.fillStyle = rgba('#07110d', 0.7);
    ctx.fillRect(0, sy - 1.4, TILE, 1.4);
  }
  // carpet base
  ctx.fillStyle = '#1c3835';
  ctx.fillRect(0, top, TILE, bot - top);
  // woven vertical gradient sheen
  const cg = linear(ctx, 0, top, 0, bot, [
    [0, rgba('#07110d', 0.55)],
    [0.16, rgba('#07110d', 0.12)],
    [0.45, rgba('#6fb3a9', 0.1)],
    [0.82, rgba('#07110d', 0.14)],
    [1, rgba('#07110d', 0.58)],
  ]);
  ctx.fillStyle = cg;
  ctx.fillRect(0, top, TILE, bot - top);
  // carpet weave texture
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, top, TILE, bot - top);
  ctx.clip();
  ctx.globalAlpha = 0.16;
  ctx.fillStyle = ctx.createPattern(fibreTile(), 'repeat')!;
  ctx.fillRect(0, top, TILE, bot - top);
  ctx.restore();

  // border bands: alternating cream/rust triangles
  for (const [by, dir] of [
    [top + 7, 1],
    [bot - 23, -1],
  ] as const) {
    ctx.fillStyle = '#c8781e';
    ctx.fillRect(0, by, TILE, 16);
    ctx.fillStyle = rgba('#07110d', 0.45);
    ctx.fillRect(0, by, TILE, 2);
    for (let x = 0; x < TILE; x += 16) {
      ctx.fillStyle = (x / 16) % 2 === 0 ? '#f4e9cf' : '#a4552f';
      ctx.beginPath();
      ctx.moveTo(x, by + 2);
      ctx.lineTo(x + 8, by + 13);
      ctx.lineTo(x + 16, by + 2);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = rgba('#07110d', 0.4);
    ctx.fillRect(0, by + 14, TILE, 2);
    void dir;
  }

  // repeating lozenge medallions (period 128)
  for (let x0 = 0; x0 < TILE; x0 += 128) {
    const cx = x0 + 64;
    const diamond = (rx: number, ry: number) => (p: CanvasRenderingContext2D) => {
      p.moveTo(cx, mid - ry);
      p.lineTo(cx + rx, mid);
      p.lineTo(cx, mid + ry);
      p.lineTo(cx - rx, mid);
      p.closePath();
    };
    shape(ctx, diamond(42, 40), { fill: '#a4552f', ink: '#07110d', lw: 2.6 });
    shape(ctx, diamond(33, 31), { fill: '#f2b33d', ink: '#07110d', lw: 2 });
    shape(ctx, diamond(23, 22), { fill: '#1c3835', ink: '#07110d', lw: 2 });
    shape(ctx, diamond(12, 11.5), { fill: '#e24a32', ink: '#07110d', lw: 1.8 });
    // centre cream rosette
    ctx.fillStyle = '#f4e9cf';
    for (let k = 0; k < 4; k += 1) {
      const a = (k / 4) * Math.PI * 2 + Math.PI / 4;
      ctx.beginPath();
      ctx.ellipse(cx + Math.cos(a) * 5.2, mid + Math.sin(a) * 5.2, 4, 2.4, a, 0, Math.PI * 2);
      ctx.fill();
    }
    // side motifs between medallions
    const sx = x0;
    shape(
      ctx,
      (p) => {
        p.moveTo(sx, mid - 26);
        p.lineTo(sx + 16, mid);
        p.lineTo(sx, mid + 26);
        p.lineTo(sx - 16, mid);
        p.closePath();
      },
      { fill: '#c8781e', ink: '#07110d', lw: 2.2 },
    );
    shape(
      ctx,
      (p) => {
        p.moveTo(sx, mid - 14);
        p.lineTo(sx + 8, mid);
        p.lineTo(sx, mid + 14);
        p.lineTo(sx - 8, mid);
        p.closePath();
      },
      { fill: '#f4e9cf', ink: '#07110d', lw: 1.6 },
    );
    // little corner diamonds
    for (const [dx, dy] of [
      [-40, -36],
      [40, -36],
      [-40, 36],
      [40, 36],
    ] as const) {
      shape(
        ctx,
        (p) => {
          p.moveTo(cx + dx, mid + dy - 6);
          p.lineTo(cx + dx + 6, mid + dy);
          p.lineTo(cx + dx, mid + dy + 6);
          p.lineTo(cx + dx - 6, mid + dy);
          p.closePath();
        },
        { fill: '#6fb3a9', ink: '#07110d', lw: 1.6 },
      );
    }
  }

  // wear / scuffs / dust
  for (let i = 0; i < 9; i += 1) {
    const x = R() * TILE;
    const y = R() * TILE;
    const r = 26 + R() * 44;
    const rot = R() * 0.8;
    wrapDraw(
      ctx,
      x,
      y,
      r,
      (c, ox, oy) => {
        c.save();
        c.globalAlpha = 0.16;
        const g = radial(c, x + ox, y + oy, 2, r, [
          [0, '#07110d'],
          [0.65, '#07110d'],
          [1, 'rgba(7,17,13,0)'],
        ]);
        c.fillStyle = g;
        c.beginPath();
        c.ellipse(x + ox, y + oy, r, r * 0.62, rot, 0, Math.PI * 2);
        c.fill();
        c.restore();
      },
      i + 400,
    );
  }
  // wet shoe prints near the edge of the runner (storm tracked in)
  for (let i = 0; i < 6; i += 1) {
    const x = 40 + i * 74 + R() * 20;
    const y = 340 + R() * 44 + (i % 2) * 8;
    ctx.save();
    ctx.globalAlpha = 0.28;
    ctx.fillStyle = '#07110d';
    ctx.beginPath();
    ctx.ellipse(x, y, 8, 13, 0.28, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(x + 11, y + 22, 6.5, 9.5, 0.28, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  // warm flecks & dust
  wrapSpeckle(ctx, 70, 0x42, ['#f2b33d', '#e8d9b8', '#07110d', '#6fb3a9'], 0.6, 1.8, 0.4);

  groundFinish(ctx, 0.42, 0.28, 0x22);
}

/* ------------------------------------------------------------------ */
/* PERIMETER — rain-slick asphalt, stone pavers, grass verge           */
/* ------------------------------------------------------------------ */

function drawPerimeter(ctx: CanvasRenderingContext2D): void {
  const R = rng(0x3c4d5e);
  // asphalt base
  ctx.fillStyle = '#1d2829';
  ctx.fillRect(0, 0, TILE, TILE);

  // asphalt mottling
  const mottle = ['#243133', '#182324', '#283436', '#1a2728', '#202e30', '#142324'];
  for (let i = 0; i < 24; i += 1) {
    const x = R() * TILE;
    const y = R() * TILE;
    const r = 44 + R() * 84;
    const ratio = 0.5 + R() * 0.35;
    const col = mottle[i % mottle.length];
    wrapDraw(
      ctx,
      x,
      y,
      r * 1.2,
      (c, ox, oy) => {
        c.save();
        c.globalAlpha = 0.7;
        shape(c, (p) => traceBlob(p, x + ox, y + oy, r, r * ratio, i + 11, 0.24, 11), { fill: col });
        c.restore();
      },
      i + 500,
    );
  }

  // aggregate speckle (fine gravel in the tarmac)
  wrapSpeckle(ctx, 360, 0x5a, ['#4a5a56', '#6f8480', '#0e1717', '#32403f', '#8a9b96'], 0.6, 1.7, 0.5);

  // faded amber lane line (dashed, wraps)
  for (let x = 14; x < TILE; x += 118) {
    ctx.save();
    ctx.globalAlpha = 0.42;
    ctx.fillStyle = '#c8781e';
    ctx.beginPath();
    ctx.roundRect(x, 112, 70, 9, 4);
    ctx.fill();
    ctx.globalAlpha = 0.32;
    ctx.fillStyle = '#ffd166';
    ctx.beginPath();
    ctx.roundRect(x + 3, 113.5, 64, 2.4, 2);
    ctx.fill();
    // worn chips
    ctx.globalAlpha = 0.5;
    ctx.fillStyle = '#1d2829';
    for (let k = 0; k < 5; k += 1) {
      ctx.beginPath();
      ctx.arc(x + 6 + R() * 58, 112 + R() * 9, 1.2 + R() * 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // cracks
  for (let i = 0; i < 10; i += 1) {
    let x = R() * TILE;
    let y = 140 + R() * 160;
    const pts: Pt[] = [[x, y]];
    let a = R() * Math.PI * 2;
    for (let k = 0; k < 5; k += 1) {
      a += (R() - 0.5) * 1.2;
      x += Math.cos(a) * (10 + R() * 16);
      y += Math.sin(a) * (8 + R() * 12);
      pts.push([x, y]);
    }
    const crackIdx = [1 + Math.floor(R() * 3), 2 + Math.floor(R() * 2)];
    wrapDraw(
      ctx,
      pts[0][0],
      pts[0][1],
      100,
      (c, ox, oy, rr) => {
        const shifted = pts.map(([px, py]) => [px + ox, py + oy] as Pt);
        strokeLine(c, shifted, { color: rgba('#07110d', 0.85), lw: 2.6, smooth: false });
        strokeLine(c, shifted.map(([px, py]) => [px + 1.2, py + 1.6] as Pt), { color: rgba('#6f9892', 0.35), lw: 1.1, smooth: false });
        // moss/grass in the crack
        for (let k = 0; k < 4; k += 1) {
          const [px, py] = shifted[crackIdx[k % 2]];
          grassBlades(c, px, py, 8, 3, 7 + rr() * 6, ['#3d6b4a', '#4f7a45', '#6f9a58'], i * 17 + k, rgba('#07110d', 0.8), 1.3);
        }
      },
      i + 600,
    );
  }

  // stone paver walkway band (y 332..448)
  const bandTop = 332;
  const bandBot = 448;
  ctx.save();
  ctx.fillStyle = '#2c3836';
  ctx.fillRect(0, bandTop - 6, TILE, bandBot - bandTop + 12);
  const edgeG = linear(ctx, 0, bandTop - 8, 0, bandTop + 6, [
    [0, rgba('#07110d', 0)],
    [1, rgba('#07110d', 0.7)],
  ]);
  ctx.fillStyle = edgeG;
  ctx.fillRect(0, bandTop - 8, TILE, 14);
  const edgeG2 = linear(ctx, 0, bandBot - 6, 0, bandBot + 10, [
    [0, rgba('#07110d', 0.7)],
    [1, rgba('#07110d', 0)],
  ]);
  ctx.fillStyle = edgeG2;
  ctx.fillRect(0, bandBot - 6, TILE, 16);
  ctx.restore();

  // slab layout: 3 rows, each periodic sum 512
  const rowDefs: { y: number; h: number; cuts: number[] }[] = [
    { y: bandTop, h: 38, cuts: [0, 132, 222, 344] },
    { y: bandTop + 38, h: 40, cuts: [0, 76, 190, 320, 430] },
    { y: bandTop + 78, h: 38, cuts: [0, 120, 262, 380] },
  ];
  const slabTones = ['#3d4c49', '#465652', '#354441', '#4d5d59', '#3a4946', '#435350'];
  for (let rIdx = 0; rIdx < rowDefs.length; rIdx += 1) {
    const { y, h, cuts } = rowDefs[rIdx];
    for (let i = 0; i < cuts.length; i += 1) {
      const x0 = cuts[i];
      const x1 = i + 1 < cuts.length ? cuts[i + 1] : TILE;
      const w = x1 - x0;
      const tone = slabTones[(i + rIdx * 2) % slabTones.length];
      shape(
        ctx,
        (p) => traceRoundR(p, x0 + 2, y + 2, w - 4, h - 4, 5),
        {
          fill: tone,
          ink: '#07110d',
          lw: 2.6,
          inside: (c) => {
            c.globalAlpha = 0.5;
            const g = linear(c, x0, y, x1, y + h, [
              [0, rgba('#a9c2b9', 0.45)],
              [0.4, rgba('#6f9892', 0.1)],
              [1, rgba('#07110d', 0.35)],
            ]);
            c.fillStyle = g;
            c.fillRect(x0, y, w, h);
            c.globalAlpha = 0.28;
            c.fillStyle = c.createPattern(fibreTile(), 'repeat')!;
            c.fillRect(x0, y, w, h);
            c.globalAlpha = 0.22;
            c.fillStyle = '#d9f0e8';
            c.beginPath();
            c.ellipse(x0 + w * 0.34, y + h * 0.36, w * 0.22, 3, -0.12, 0, Math.PI * 2);
            c.fill();
          },
        },
      );
      // pebble / moss in joints
      if (R() > 0.4) {
        const gx = x0 + R() * w;
        const gh = 8 + R() * 8;
        wrapDraw(
          ctx,
          gx,
          y + h - 2,
          16,
          (c, ox, oy) => {
            grassBlades(c, gx + ox, y + h - 2 + oy, 8, 3, gh, ['#3d6b4a', '#4f7a45', '#6f9a58', '#3a5a30'], i * 23 + rIdx * 7, rgba('#07110d', 0.85), 1.4);
          },
          i * 3 + rIdx * 11 + 700,
        );
      }
    }
  }

  // grass verge clusters along bottom band and in patches
  const tufts: [number, number, number][] = [
    [26, 470, 30],
    [76, 486, 24],
    [128, 466, 28],
    [210, 486, 26],
    [288, 468, 30],
    [350, 490, 22],
    [404, 466, 32],
    [468, 484, 26],
    [20, 452, 22],
    [494, 460, 20],
    [160, 24, 18],
    [444, 20, 20],
    [330, 250, 16],
    [98, 216, 15],
  ];
  for (let i = 0; i < tufts.length; i += 1) {
    const [x, y, spread] = tufts[i];
    wrapDraw(
      ctx,
      x,
      y,
      60,
      (c, ox, oy) => {
        c.save();
        c.globalAlpha = 0.62;
        shape(c, (p) => traceBlob(p, x + ox, y + oy + 4, spread * 0.9, 10, i + 30, 0.24, 9), { fill: '#1b3324' });
        c.globalAlpha = 1;
        grassBlades(c, x + ox, y + oy + 6, spread * 1.4, 10, 26 + (i % 3) * 6, ['#27492f', '#3d6b4a', '#4f7a45', '#6f9a58', '#9fbd6a'], i * 31 + 7, rgba('#07110d', 0.9), 1.9);
        grassBlades(c, x + ox, y + oy + 8, spread * 1.1, 7, 18, ['#4f7a45', '#6f9a58', '#9fbd6a'], i * 41 + 3, rgba('#07110d', 0.85), 1.6);
        c.restore();
      },
      i + 800,
    );
  }

  // puddles on the asphalt (cold sky reflection + amber shimmer)
  const puddles: [number, number, number, number][] = [
    [86, 206, 62, 24],
    [300, 84, 54, 20],
    [430, 262, 72, 26],
    [210, 492, 58, 18],
    [498, 168, 44, 16],
    [30, 314, 46, 18],
  ];
  for (let i = 0; i < puddles.length; i += 1) {
    const [x, y, rx, ry] = puddles[i];
    wrapDraw(
      ctx,
      x,
      y,
      rx * 1.3,
      (c, ox, oy) => {
        const px = x + ox;
        const py = y + oy;
        c.save();
        shape(c, (p) => traceBlob(p, px, py, rx, ry, i * 13 + 4, 0.16, 12), {
          fill: '#0f282b',
          ink: rgba('#07110d', 0.6),
          lw: 2,
        });
        const g = linear(c, px - rx, py - ry, px + rx, py + ry, [
          [0, rgba('#3f7f7a', 0.15)],
          [0.48, rgba('#a9c2b9', 0.5)],
          [0.72, rgba('#6fb3a9', 0.3)],
          [1, rgba('#2f5f5c', 0.12)],
        ]);
        c.fillStyle = g;
        c.beginPath();
        c.ellipse(px, py - ry * 0.1, rx * 0.78, ry * 0.66, -0.08, 0, Math.PI * 2);
        c.fill();
        // amber lamp reflection
        c.globalAlpha = 0.55;
        c.fillStyle = '#f2b33d';
        c.beginPath();
        c.ellipse(px + rx * 0.26, py + ry * 0.08, rx * 0.2, ry * 0.24, 0.2, 0, Math.PI * 2);
        c.fill();
        // rain ripples
        c.globalAlpha = 0.55;
        c.strokeStyle = '#d9f0e8';
        c.lineWidth = 1.3;
        for (let k = 1; k <= 3; k += 1) {
          c.beginPath();
          c.ellipse(px - rx * 0.14, py + ry * 0.02, rx * 0.16 * k, ry * 0.15 * k, 0.08, 0, Math.PI * 2);
          c.stroke();
        }
        c.restore();
      },
      i + 900,
    );
  }

  // rain rings on the tarmac
  for (let i = 0; i < 22; i += 1) {
    const x = R() * TILE;
    const y = R() * TILE;
    const rr = 5 + R() * 9;
    const a = 0.28 + R() * 0.25;
    wrapDraw(
      ctx,
      x,
      y,
      rr + 4,
      (c, ox, oy) => {
        c.save();
        c.strokeStyle = rgba('#a9c2b9', a);
        c.lineWidth = 1.2;
        c.beginPath();
        c.ellipse(x + ox, y + oy, rr, rr * 0.48, 0, 0, Math.PI * 2);
        c.stroke();
        c.restore();
      },
      i + 1000,
    );
  }

  // fallen leaves blowing across the road
  const leafCols = ['#8a4f2a', '#a86a32', '#c08a3c', '#7a4426', '#95602c'];
  for (let i = 0; i < 34; i += 1) {
    const x = 10 + R() * (TILE - 20);
    const y = 10 + R() * (TILE - 20);
    const len = 6 + R() * 8;
    const a = R() * Math.PI * 2;
    const col = leafCols[Math.floor(R() * leafCols.length)];
    wrapDraw(
      ctx,
      x,
      y,
      len + 8,
      (c, ox, oy) => {
        c.save();
        c.translate(ox, oy);
        c.globalAlpha = 0.9;
        shape(c, (p) => traceLeaf(p, x, y, len, len * 0.36, a, 1.2), { fill: col, ink: rgba('#07110d', 0.8), lw: 1.2 });
        c.restore();
      },
      i + 1100,
    );
  }

  // wet sheen streaks
  for (let i = 0; i < 16; i += 1) {
    const x = R() * TILE;
    const y = 120 + R() * 200;
    const len = 30 + R() * 70;
    const a = 0.14 + R() * 0.12;
    const lw = 2 + R() * 2.4;
    wrapDraw(
      ctx,
      x,
      y,
      len + 10,
      (c, ox, oy) => {
        c.save();
        c.globalAlpha = a;
        c.strokeStyle = '#cfe8e0';
        c.lineWidth = lw;
        c.lineCap = 'round';
        c.beginPath();
        c.moveTo(x + ox, y + oy);
        c.lineTo(x + ox + len, y + oy - 3);
        c.stroke();
        c.restore();
      },
      i + 1200,
    );
  }

  wrapSpeckle(ctx, 60, 0x66, ['#f2b33d', '#a9c2b9', '#07110d', '#6f9892'], 0.7, 2, 0.45);
  groundFinish(ctx, 0.46, 0.3, 0x33);
}

function traceRoundR(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  const rr = Math.min(r, w / 2, h / 2);
  c.moveTo(x + rr, y);
  c.arcTo(x + w, y, x + w, y + h, rr);
  c.arcTo(x + w, y + h, x, y + h, rr);
  c.arcTo(x, y + h, x, y, rr);
  c.arcTo(x, y, x + w, y, rr);
  c.closePath();
}

/* ------------------------------------------------------------------ */
/* FX                                                                  */
/* ------------------------------------------------------------------ */

/** Soft elliptical blob shadow, 160×80. Engine tints / scales it per actor. */
function drawShadow(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  ctx.save();
  ctx.translate(w / 2, h / 2);
  ctx.scale(1, h / w);
  const g = ctx.createRadialGradient(0, 0, 2, 0, 0, w / 2);
  g.addColorStop(0, 'rgba(3,8,6,0.76)');
  g.addColorStop(0.42, 'rgba(3,8,6,0.58)');
  g.addColorStop(0.72, 'rgba(3,8,6,0.26)');
  g.addColorStop(1, 'rgba(3,8,6,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, w / 2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  // faint print grain inside the shadow so it belongs to the same world
  ctx.save();
  ctx.globalCompositeOperation = 'source-atop';
  ctx.globalAlpha = 0.35;
  ctx.fillStyle = ctx.createPattern(grainTile(), 'repeat')!;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
}

/** Warm practical-light radial glow, 256×256 (use additive / screen). */
function drawGlow(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const g = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
  g.addColorStop(0, 'rgba(255,225,150,0.96)');
  g.addColorStop(0.16, 'rgba(255,196,96,0.8)');
  g.addColorStop(0.38, 'rgba(242,160,60,0.46)');
  g.addColorStop(0.66, 'rgba(200,120,30,0.16)');
  g.addColorStop(1, 'rgba(160,90,20,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  // subtle screen-print dither ring so the glow isn't a clean digital gradient
  ctx.save();
  ctx.globalCompositeOperation = 'source-atop';
  ctx.globalAlpha = 0.22;
  ctx.fillStyle = halftone(ctx, '#ffd166', 9, 1.8, 0.4);
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
}

/** Tall-grass concealment overlay, 512×256, horizontal wrap, soft edges. */
function drawGrassPatch(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const R = rng(0x77aa11);
  // soft dark bed so the patch reads as depth when overlaid on ground
  const bed = linear(ctx, 0, h * 0.35, 0, h, [
    [0, 'rgba(7,17,13,0)'],
    [0.62, 'rgba(7,17,13,0.26)'],
    [0.88, 'rgba(7,17,13,0.44)'],
    [1, 'rgba(7,17,13,0)'],
  ]);
  ctx.fillStyle = bed;
  ctx.fillRect(0, 0, w, h);

  const wrap = (x: number, reach: number, fn: (ox: number, r: () => number) => void, seed: number) => {
    const copies = [0];
    if (x - reach < 0) copies.push(w);
    if (x + reach > w) copies.push(-w);
    for (const ox of copies) fn(ox, rng(seed * 7919 + 3));
  };

  // back layer: dark blades
  for (let i = 0; i < 52; i += 1) {
    const x = R() * w;
    const baseY = h * 0.72 + R() * h * 0.14;
    const spread = 16 + R() * 22;
    const height = 58 + R() * 62;
    wrap(
      x,
      spread + 40,
      (ox) => {
        grassBlades(ctx, x + ox, baseY, spread, 7, height, ['#16301f', '#1f3d2a', '#27492f', '#2f5636'], i * 7 + 2, 'rgba(7,17,13,0.9)', 2.2);
      },
      i + 1,
    );
  }
  // broad leaves / lower foliage
  for (let i = 0; i < 18; i += 1) {
    const x = 20 + R() * (w - 40);
    const y = h * 0.74 + R() * h * 0.14;
    const len = 44 + R() * 34;
    const a = -Math.PI * 0.5 + (R() - 0.5) * 1.5;
    const col = R() > 0.5 ? '#2f5a3a' : '#3d6b4a';
    wrap(
      x,
      len + 10,
      (ox) => {
        shape(ctx, (p) => traceLeaf(p, x + ox, y, len, len * 0.3, a, len * 0.18), {
          fill: col,
          ink: '#07110d',
          lw: 2.6,
          drop: { dx: 2, dy: 3, color: 'rgba(7,17,13,0.4)' },
        });
        strokeLine(ctx, [[x + ox, y], [x + ox + Math.cos(a) * len * 0.8, y + Math.sin(a) * len * 0.8]], {
          color: '#6f9a58',
          lw: 1.8,
          alpha: 0.8,
          smooth: false,
        });
      },
      i + 20,
    );
  }
  // mid layer
  for (let i = 0; i < 58; i += 1) {
    const x = R() * w;
    const baseY = h * 0.78 + R() * h * 0.13;
    const spread = 14 + R() * 20;
    const height = 62 + R() * 68;
    wrap(
      x,
      spread + 46,
      (ox) => {
        grassBlades(ctx, x + ox, baseY, spread, 6, height, ['#27492f', '#3d6b4a', '#4f7a45', '#5f8a4c'], i * 11 + 5, 'rgba(7,17,13,0.92)', 2.3);
      },
      i + 40,
    );
  }
  // seed heads / reed tips (amber rim catches the lamp)
  for (let i = 0; i < 14; i += 1) {
    const x = 24 + R() * (w - 48);
    const baseY = h * 0.72 + R() * h * 0.12;
    const height = 82 + R() * 46;
    const lean = (R() - 0.5) * 26;
    wrap(
      x,
      46,
      (ox) => {
        const p0: Pt = [x + ox, baseY];
        const p1: Pt = [x + ox + lean * 0.4, baseY - height * 0.55];
        const p2: Pt = [x + ox + lean, baseY - height];
        shape(ctx, (p) => traceTube(p, [p0, p1, p2], [2.6, 2, 1.2], 7), { fill: '#4f7a45', ink: '#07110d', lw: 1.8 });
        shape(ctx, (p) => traceBlob(p, p2[0], p2[1] - 5, 7, 13, i + 3, 0.18, 8), { fill: '#c08a3c', ink: '#07110d', lw: 1.8 });
        shape(ctx, (p) => traceBlob(p, p2[0] - 1.5, p2[1] - 8, 3.4, 6, i + 4, 0.16, 7), { fill: '#f2b33d' });
        strokeLine(ctx, [[p2[0] + 2, p2[1] - 12], [p2[0] + 4, p2[1] - 15]], { color: '#ffd166', lw: 2, smooth: false });
      },
      i + 60,
    );
  }
  // front layer: bright blades with rim light
  for (let i = 0; i < 46; i += 1) {
    const x = R() * w;
    const baseY = h * 0.86 + R() * h * 0.1;
    const spread = 12 + R() * 18;
    const height = 46 + R() * 58;
    wrap(
      x,
      spread + 40,
      (ox) => {
        grassBlades(ctx, x + ox, baseY, spread, 5, height, ['#4f7a45', '#6f9a58', '#8fb268', '#9fbd6a'], i * 13 + 9, 'rgba(7,17,13,0.95)', 2.1);
      },
      i + 80,
    );
  }
  // warm rim flecks across the tops
  for (let i = 0; i < 36; i += 1) {
    const x = R() * w;
    const y = h * 0.68 + R() * h * 0.22;
    ctx.save();
    ctx.globalAlpha = 0.5 + R() * 0.4;
    ctx.fillStyle = R() > 0.55 ? '#9fbd6a' : '#f2b33d';
    ctx.beginPath();
    ctx.arc(x, y, 1 + R() * 1.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  // gentle top & bottom fade so the overlay can be placed anywhere
  ctx.save();
  ctx.globalCompositeOperation = 'destination-out';
  const topFade = linear(ctx, 0, 0, 0, 34, [
    [0, 'rgba(0,0,0,1)'],
    [1, 'rgba(0,0,0,0)'],
  ]);
  ctx.fillStyle = topFade;
  ctx.fillRect(0, 0, w, 34);
  const botFade = linear(ctx, 0, h - 16, 0, h, [
    [0, 'rgba(0,0,0,0)'],
    [1, 'rgba(0,0,0,1)'],
  ]);
  ctx.fillStyle = botFade;
  ctx.fillRect(0, h - 16, w, 16);
  ctx.restore();

  // paper finish limited to painted pixels
  ctx.save();
  ctx.globalCompositeOperation = 'source-atop';
  ctx.globalAlpha = 0.4;
  ctx.fillStyle = ctx.createPattern(grainTile(), 'repeat')!;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
}

/** Interior shadow / curtain-mask overlay, 512×256, soft edges, horizontally tileable. */
function drawShadowPatch(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  // Base soft dark field: vertical fade + periodic curtain folds
  const img = ctx.createImageData(w, h);
  const data = img.data;
  for (let y = 0; y < h; y += 1) {
    const v = y / h;
    const ny = 0.5 + 0.5 * Math.sin(v * Math.PI);
    const edge = Math.min(1, Math.min(y / 38, (h - y) / 46));
    for (let x = 0; x < w; x += 1) {
      const u = x / w;
      const fold = 0.62 + 0.24 * Math.sin(u * Math.PI * 2 * 7 + 0.6) + 0.1 * Math.sin(u * Math.PI * 2 * 13 + 2.1);
      const hem = 0.75 + 0.25 * Math.sin(u * Math.PI * 2 * 4 + 1.2);
      const a = Math.max(0, Math.min(0.74, (0.42 + 0.34 * ny * hem) * fold * edge));
      const i = (y * w + x) * 4;
      data[i] = 7;
      data[i + 1] = 18;
      data[i + 2] = 16;
      data[i + 3] = Math.round(a * 255);
    }
  }
  ctx.putImageData(img, 0, 0);

  // soft highlight ridges on curtain folds (cool rim from storm-lit windows)
  for (let k = 0; k < 7; k += 1) {
    const x = (k + 0.5) * (w / 7) + 6;
    const g = linear(ctx, x - 26, 0, x + 14, 0, [
      [0, 'rgba(111,152,146,0)'],
      [0.52, 'rgba(111,152,146,0.16)'],
      [0.72, 'rgba(169,194,185,0.22)'],
      [1, 'rgba(111,152,146,0)'],
    ]);
    ctx.save();
    ctx.globalAlpha = 0.8;
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(x - 26, 30);
    ctx.quadraticCurveTo(x - 8, h * 0.5, x - 24, h - 26);
    ctx.lineTo(x + 8, h - 26);
    ctx.quadraticCurveTo(x + 20, h * 0.5, x + 12, 30);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  // faint top valance shadow bar
  const bar = linear(ctx, 0, 0, 0, 44, [
    [0, 'rgba(7,17,13,0.72)'],
    [0.7, 'rgba(7,17,13,0.3)'],
    [1, 'rgba(7,17,13,0)'],
  ]);
  ctx.save();
  ctx.fillStyle = bar;
  ctx.fillRect(0, 0, w, 44);
  ctx.restore();
  // dust motes
  ctx.save();
  const r = rng(0x99);
  for (let i = 0; i < 34; i += 1) {
    ctx.globalAlpha = 0.12 + r() * 0.22;
    ctx.fillStyle = r() > 0.5 ? '#a9c2b9' : '#f2b33d';
    ctx.beginPath();
    ctx.arc(r() * w, r() * h, 0.8 + r() * 1.6, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  // grain only where alpha exists
  ctx.save();
  ctx.globalCompositeOperation = 'source-atop';
  ctx.globalAlpha = 0.3;
  ctx.fillStyle = ctx.createPattern(grainTile(), 'repeat')!;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
}

/* ------------------------------------------------------------------ */
/* Export                                                              */
/* ------------------------------------------------------------------ */

export function createGround(): {
  jungle: SpriteArt;
  visitor: SpriteArt;
  perimeter: SpriteArt;
} {
  return {
    jungle: canvasSprite(TILE, TILE, 0, 0, (ctx) => drawJungle(ctx)),
    visitor: canvasSprite(TILE, TILE, 0, 0, (ctx) => drawVisitor(ctx)),
    perimeter: canvasSprite(TILE, TILE, 0, 0, (ctx) => drawPerimeter(ctx)),
  };
}

export function createFx(): {
  shadow: SpriteArt;
  glow: SpriteArt;
  grassPatch: SpriteArt;
  shadowPatch: SpriteArt;
} {
  return {
    shadow: canvasSprite(160, 80, 0.5, 0.5, (ctx, w, h) => drawShadow(ctx, w, h)),
    glow: canvasSprite(256, 256, 0.5, 0.5, (ctx, w, h) => drawGlow(ctx, w, h)),
    grassPatch: canvasSprite(512, 256, 0.5, 0.5, (ctx, w, h) => drawGrassPatch(ctx, w, h)),
    shadowPatch: canvasSprite(512, 256, 0.5, 0.5, (ctx, w, h) => drawShadowPatch(ctx, w, h)),
  };
}

void paperFinish;
