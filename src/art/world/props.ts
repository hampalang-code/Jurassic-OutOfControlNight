/**
 * Runtime props for all three chapters: jungle nature, park exterior,
 * visitor-centre interior, and optional gameplay dressing.
 *
 * Every prop is drawn bottom-anchored (anchor 0.5, 0.95) so the engine's
 * y-sorting and collision footprints read naturally; tall objects (trees,
 * gates, sheds) grow upward from that base. A subtle contact shadow grounds
 * each prop, but no large baked floor shadow is included.
 */
import type { SpriteArt } from './contract';
import {
  PAL,
  rgba,
  rng,
  shape,
  traceSmooth,
  traceBlob,
  traceTube,
  traceLeaf,
  tracePoly,
  traceRound,
  traceBurst,
  strokeLine,
  tubeSide,
  halftone,
  linear,
  radial,
  paperFinish,
  canvasSprite,
  hashSeed,
  glowSpot,
  sparkle,
  speckle,
  lighten,
  darken,
  mix,
  type Pt,
} from './kit';
import { frond, leafSprig, grassBlades } from './kit';
import { lightning, sparkCluster, impactBurst } from './effects';

type DrawFn = (ctx: CanvasRenderingContext2D, w: number, h: number) => void;

interface PropDef {
  w: number;
  h: number;
  height: number;
  ax?: number;
  ay?: number;
  draw: DrawFn;
}

const DEFS: Record<string, PropDef> = {};

function def(key: string, w: number, h: number, height: number, draw: DrawFn, opts: { ax?: number; ay?: number } = {}): void {
  DEFS[key] = { w, h, height, draw, ...opts };
}

/** Recommended on-screen height in world units for each prop (80–340). */
export const PROP_DISPLAY_HEIGHTS: Record<string, number> = {};

/* ------------------------------------------------------------------ */
/* Shared prop helpers                                                 */
/* ------------------------------------------------------------------ */

function softShadow(ctx: CanvasRenderingContext2D, cx: number, cy: number, rx: number, ry: number, alpha = 0.42): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(1, ry / rx);
  const g = ctx.createRadialGradient(0, 0, rx * 0.12, 0, 0, rx);
  g.addColorStop(0, rgba(PAL.ink, alpha));
  g.addColorStop(0.58, rgba(PAL.ink, alpha * 0.66));
  g.addColorStop(1, rgba(PAL.ink, 0));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, rx, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function lampHalo(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string = PAL.gold, alpha = 0.55): void {
  glowSpot(ctx, x, y, r, color, alpha);
  glowSpot(ctx, x, y, r * 0.42, PAL.white, alpha * 0.65);
}

/** Manually tracked text, centred on cx. Used only on original in-world signage. */
function tracked(
  ctx: CanvasRenderingContext2D,
  text: string,
  cx: number,
  y: number,
  spacing: number,
  font: string,
  color: string,
  opts: { stroke?: string; lw?: number; alpha?: number } = {},
): void {
  ctx.save();
  ctx.font = font;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.globalAlpha *= opts.alpha ?? 1;
  const chars = [...text];
  const widths = chars.map((ch) => ctx.measureText(ch).width);
  const total = widths.reduce((a, b) => a + b, 0) + spacing * Math.max(0, chars.length - 1);
  let x = cx - total / 2;
  for (let i = 0; i < chars.length; i += 1) {
    if (opts.stroke) {
      ctx.strokeStyle = opts.stroke;
      ctx.lineWidth = opts.lw ?? 4;
      ctx.lineJoin = 'round';
      ctx.strokeText(chars[i], x, y);
    }
    ctx.fillStyle = color;
    ctx.fillText(chars[i], x, y);
    x += widths[i] + spacing;
  }
  ctx.restore();
}

function hazardBand(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, c1 = '#e8c34a', c2 = '#1b1c14', stripe = 11): void {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.fillStyle = c1;
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = c2;
  for (let sx = x - h - stripe; sx < x + w + stripe; sx += stripe * 2) {
    ctx.beginPath();
    ctx.moveTo(sx, y + h);
    ctx.lineTo(sx + stripe, y + h);
    ctx.lineTo(sx + stripe + h, y);
    ctx.lineTo(sx + h, y);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function rivet(ctx: CanvasRenderingContext2D, x: number, y: number, r = 2.2): void {
  ctx.save();
  ctx.fillStyle = '#8a9996';
  ctx.strokeStyle = PAL.ink;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = rgba(PAL.white, 0.85);
  ctx.beginPath();
  ctx.arc(x - r * 0.32, y - r * 0.32, r * 0.36, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function bolt(ctx: CanvasRenderingContext2D, x: number, y: number, r = 2.6): void {
  ctx.save();
  ctx.fillStyle = PAL.brass;
  ctx.strokeStyle = PAL.ink;
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = rgba(PAL.amberLight, 0.95);
  ctx.beginPath();
  ctx.arc(x - r * 0.3, y - r * 0.3, r * 0.34, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** Layered paper-cut foliage clump. */
function leafClump(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  seed: number,
  tones: string[],
  opts: { ink?: string; lw?: number; sprigs?: number; sprigLen?: number; rim?: string } = {},
): void {
  const { ink = PAL.ink, lw = 5.4, sprigs = 8, sprigLen = 22, rim = PAL.leafBright } = opts;
  const r = rng(seed * 37 + 5);
  const base = tones[0];
  const mid = tones[1] ?? tones[0];
  const top = tones[2] ?? tones[0];
  shape(ctx, (c) => traceBlob(c, cx, cy, rx, ry, seed, 0.22, 12), {
    fill: base,
    ink,
    lw,
    drop: { dx: 2.4, dy: 4, color: rgba(PAL.ink, 0.42) },
    inside: (c) => {
      c.fillStyle = rgba(mid, 0.92);
      c.beginPath();
      c.ellipse(cx - rx * 0.14, cy - ry * 0.2, rx * 0.66, ry * 0.56, -0.2, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = rgba(top, 0.9);
      c.beginPath();
      c.ellipse(cx + rx * 0.2, cy - ry * 0.28, rx * 0.4, ry * 0.32, -0.3, 0, Math.PI * 2);
      c.fill();
      // leaf facets
      c.strokeStyle = rgba(darken(base, 0.45), 0.85);
      c.lineWidth = 2.6;
      c.lineCap = 'round';
      for (let i = 0; i < 6; i += 1) {
        const a = -2.4 + i * 0.62 + (r() - 0.5) * 0.2;
        c.beginPath();
        c.moveTo(cx + Math.cos(a) * rx * 0.2, cy + Math.sin(a) * ry * 0.2);
        c.quadraticCurveTo(cx + Math.cos(a) * rx * 0.55, cy + Math.sin(a) * ry * 0.55, cx + Math.cos(a) * rx * 0.86, cy + Math.sin(a) * ry * 0.78);
        c.stroke();
      }
      c.save();
      c.globalAlpha = 0.32;
      c.fillStyle = halftone(c, PAL.ink, 8, 1.8, 0.35);
      c.fillRect(cx - rx, cy - ry, rx * 2, ry * 2);
      c.restore();
      // warm rim
      c.strokeStyle = rgba(rim, 0.9);
      c.lineWidth = 4;
      c.lineCap = 'round';
      c.beginPath();
      c.arc(cx, cy, Math.min(rx, ry) * 0.86, -2.3, -0.7);
      c.stroke();
      c.strokeStyle = rgba(PAL.tealWet, 0.6);
      c.lineWidth = 2.6;
      c.beginPath();
      c.arc(cx, cy, Math.min(rx, ry) * 0.78, -1.7, -1.0);
      c.stroke();
    },
  });
  // individual paper leaves around the rim
  for (let i = 0; i < sprigs; i += 1) {
    const a = -Math.PI + r() * Math.PI * 2;
    const d = 0.62 + r() * 0.46;
    const sx = cx + Math.cos(a) * rx * d;
    const sy = cy + Math.sin(a) * ry * d;
    const col = tones[Math.floor(r() * tones.length)];
    leafSprig(ctx, sx, sy, a + (r() - 0.5) * 0.8, sprigLen * (0.7 + r() * 0.6), col, ink, lw * 0.62, 0.44);
  }
}

function grassClump(ctx: CanvasRenderingContext2D, x: number, y: number, spread: number, count: number, height: number, seed: number): void {
  grassBlades(ctx, x, y, spread, count, height, ['#27492f', '#3d6b4a', '#4f7a45', '#6f9a58', '#9fbd6a'], seed, rgba(PAL.ink, 0.9), 2.2);
}

function concreteBase(ctx: CanvasRenderingContext2D, rx: number, ry: number, cy: number, cx: number, tone = '#4a5a56'): void {
  shape(ctx, (c) => traceBlob(c, cx, cy, rx, ry, 7, 0.12, 11), {
    fill: tone,
    ink: PAL.ink,
    lw: 5,
    inside: (c) => {
      c.fillStyle = rgba('#7d928d', 0.8);
      c.beginPath();
      c.ellipse(cx - rx * 0.2, cy - ry * 0.36, rx * 0.55, ry * 0.34, -0.1, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = rgba('#2f3c3a', 0.8);
      c.beginPath();
      c.ellipse(cx + rx * 0.2, cy + ry * 0.3, rx * 0.6, ry * 0.42, 0.1, 0, Math.PI * 2);
      c.fill();
      // moss
      c.fillStyle = rgba('#3d6b4a', 0.85);
      c.beginPath();
      c.ellipse(cx - rx * 0.46, cy + ry * 0.12, rx * 0.24, ry * 0.3, 0.4, 0, Math.PI * 2);
      c.fill();
    },
  });
}

function steelPost(ctx: CanvasRenderingContext2D, x: number, top: number, bottom: number, w: number, tone = '#33443f', hi = '#7f928d'): void {
  shape(ctx, (c) => traceRound(c, x - w / 2, top, w, bottom - top, 4), {
    fill: tone,
    ink: PAL.ink,
    lw: 5,
    inside: (c) => {
      c.fillStyle = rgba(hi, 0.88);
      c.fillRect(x - w / 2 + 4, top + 4, w * 0.24, bottom - top - 10);
      c.fillStyle = rgba('#0d1513', 0.85);
      c.fillRect(x + w / 2 - 7, top + 4, 4.4, bottom - top - 8);
      // rust streaks
      c.fillStyle = rgba('#a4552f', 0.75);
      c.beginPath();
      c.ellipse(x - 2, top + (bottom - top) * 0.62, w * 0.24, 9, 0, 0, Math.PI * 2);
      c.fill();
      c.beginPath();
      c.ellipse(x - 4, top + (bottom - top) * 0.8, w * 0.16, 6, 0, 0, Math.PI * 2);
      c.fill();
    },
  });
}

function wire(ctx: CanvasRenderingContext2D, pts: Pt[], color = '#8fa39d', lw = 2.6, casing = true): void {
  if (casing) strokeLine(ctx, pts, { color: PAL.ink, lw: lw + 3, alpha: 0.9 });
  strokeLine(ctx, pts, { color, lw });
  strokeLine(ctx, pts.map(([x, y]) => [x, y - lw * 0.34] as Pt), { color: rgba(PAL.white, 0.6), lw: lw * 0.36 });
}

function insulator(ctx: CanvasRenderingContext2D, x: number, y: number, s = 1): void {
  // ribbed ceramic insulator stack
  for (let i = 0; i < 3; i += 1) {
    shape(ctx, (c) => traceBlob(c, x, y - i * 7 * s, 9.4 * s - i * 1.2 * s, 4.6 * s, i + 2, 0.08, 9), {
      fill: i === 1 ? '#e8dcc0' : '#d9c9a4',
      ink: PAL.ink,
      lw: 3.2,
    });
  }
  ctx.fillStyle = rgba(PAL.ink, 0.8);
  ctx.beginPath();
  ctx.ellipse(x, y - 21 * s, 4.6 * s, 2.6 * s, 0, 0, Math.PI * 2);
  ctx.fill();
}

/* ================================================================== */
/* NATURE                                                              */
/* ================================================================== */

function drawTreeLarge(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  softShadow(ctx, 180, 444, 146, 34, 0.46);
  // ---- back canopy (dark) ----
  leafClump(ctx, 84, 204, 76, 62, 11, ['#163423', '#1f422b', '#27503a']);
  leafClump(ctx, 280, 196, 74, 60, 12, ['#163423', '#1f422b', '#27503a']);
  leafClump(ctx, 180, 142, 104, 78, 13, ['#173a27', '#21482f', '#2b573c']);
  leafClump(ctx, 102, 108, 68, 56, 14, ['#193d29', '#254e33', '#2f5c40']);
  leafClump(ctx, 262, 100, 70, 56, 15, ['#193d29', '#254e33', '#2f5c40']);
  leafClump(ctx, 180, 62, 82, 52, 16, ['#1b412c', '#285436', '#326344']);

  // ---- trunk + buttress roots ----
  const trunkPts: Pt[] = [[180, 440], [176, 392], [174, 340], [178, 288], [182, 240], [180, 198]];
  const trunkRad = [46, 38, 32, 28, 25, 22];
  // root flares
  for (const [tx, ty, r0, r1] of [
    [122, 446, 18, 7],
    [234, 444, 20, 8],
    [96, 452, 14, 5],
    [262, 450, 15, 6],
  ] as const) {
    shape(ctx, (c) => traceTube(c, [[180, 428], [(180 + tx) / 2, (428 + ty) / 2 - 6], [tx, ty]], [r0, r0 * 0.7, r1], 8), {
      fill: '#3a2a1c',
      ink: PAL.ink,
      lw: 5.4,
      inside: (c) => {
        c.strokeStyle = rgba('#8a5a35', 0.9);
        c.lineWidth = 4;
        c.lineCap = 'round';
        c.beginPath();
        c.moveTo(176, 424);
        c.quadraticCurveTo((176 + tx) / 2, (424 + ty) / 2 - 8, tx + 3, ty - 3);
        c.stroke();
      },
    });
  }
  shape(ctx, (c) => traceTube(c, trunkPts, trunkRad, 10), {
    fill: '#463221',
    ink: PAL.ink,
    lw: 6.2,
    drop: { dx: 3, dy: 5, color: rgba(PAL.ink, 0.42) },
    inside: (c) => {
      // bark ridges
      c.save();
      c.lineCap = 'round';
      for (let k = 0; k < 7; k += 1) {
        const x = 154 + k * 8.4;
        c.strokeStyle = k % 2 ? rgba('#2a1d12', 0.9) : rgba('#8a5a35', 0.8);
        c.lineWidth = k % 2 ? 4.4 : 3.2;
        c.beginPath();
        c.moveTo(x + (k % 3) * 2, 430);
        c.bezierCurveTo(x - 6, 380, x + 8, 320, x + 2, 255);
        c.stroke();
      }
      c.restore();
      // moss on the trunk
      for (const [mx, my, mr] of [[160, 372, 15], [198, 344, 12], [164, 300, 11], [194, 262, 10]] as const) {
        shape(c, (p) => traceBlob(p, mx, my, mr, mr * 0.72, mx + my, 0.26, 9), {
          fill: '#3d6b4a',
          ink: rgba(PAL.ink, 0.8),
          lw: 2.8,
          inside: (p) => {
            p.fillStyle = rgba('#6f9a58', 0.85);
            p.beginPath();
            p.ellipse(mx - 2, my - 3, mr * 0.42, mr * 0.28, -0.2, 0, Math.PI * 2);
            p.fill();
          },
        });
      }
      // knot hole
      shape(c, (p) => traceBlob(p, 186, 348, 10, 13, 5, 0.12, 9), { fill: '#1a120c', ink: PAL.ink, lw: 3.4 });
      c.strokeStyle = rgba('#8a5a35', 0.9);
      c.lineWidth = 3;
      c.beginPath();
      c.arc(186, 348, 13, 0.4, 4.4);
      c.stroke();
      // wet highlight along the lit side
      c.strokeStyle = rgba('#d9a25e', 0.8);
      c.lineWidth = 5;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(198, 424);
      c.quadraticCurveTo(206, 360, 200, 260);
      c.stroke();
      c.strokeStyle = rgba(PAL.tealWet, 0.65);
      c.lineWidth = 2.6;
      c.beginPath();
      c.moveTo(200, 416);
      c.quadraticCurveTo(207, 372, 204, 320);
      c.stroke();
    },
  });

  // ---- mid canopy ----
  leafClump(ctx, 90, 180, 68, 54, 21, ['#234d33', '#2f5c40', '#3d6b4a'], { sprigs: 9 });
  leafClump(ctx, 268, 172, 68, 54, 22, ['#234d33', '#2f5c40', '#3d6b4a'], { sprigs: 9 });
  leafClump(ctx, 176, 124, 92, 64, 23, ['#27543a', '#366848', '#48805a'], { sprigs: 10 });
  leafClump(ctx, 118, 84, 58, 44, 24, ['#2a5940', '#3a6e4e', '#4f8a60'], { sprigs: 8 });
  leafClump(ctx, 242, 76, 60, 44, 25, ['#2a5940', '#3a6e4e', '#4f8a60'], { sprigs: 8 });

  // ---- front foliage & highlights ----
  leafClump(ctx, 146, 160, 46, 34, 31, ['#3a6e4e', '#4f8a60', '#6f9a58'], { sprigs: 7, sprigLen: 20, rim: '#ffd166' });
  leafClump(ctx, 224, 144, 44, 32, 32, ['#3a6e4e', '#4f8a60', '#6f9a58'], { sprigs: 7, sprigLen: 20, rim: '#ffd166' });
  leafClump(ctx, 184, 86, 44, 32, 33, ['#427a56', '#5f9a62', '#8fbd6a'], { sprigs: 6, sprigLen: 18, rim: '#ffe08a' });
  leafClump(ctx, 100, 138, 36, 28, 34, ['#356647', '#4a8459', '#6f9a58'], { sprigs: 6, sprigLen: 18 });
  leafClump(ctx, 268, 128, 36, 28, 35, ['#356647', '#4a8459', '#6f9a58'], { sprigs: 6, sprigLen: 18 });

  // ---- hanging vines ----
  for (const [vx, vy, len, sway] of [[74, 236, 88, -12], [288, 232, 96, 14], [130, 244, 58, -6], [236, 238, 64, 8]] as const) {
    const pts: Pt[] = [[vx, vy], [vx + sway * 0.4, vy + len * 0.4], [vx + sway, vy + len * 0.8], [vx + sway * 1.2, vy + len]];
    shape(ctx, (c) => traceTube(c, pts, [4.4, 3.6, 2.8, 1.8], 7), { fill: '#2f5a3a', ink: PAL.ink, lw: 3.2 });
    for (let k = 1; k <= 4; k += 1) {
      const t = k / 4;
      const px = vx + sway * t + (k % 2 ? 8 : -8);
      const py = vy + len * t;
      leafSprig(ctx, px, py, k % 2 ? 0.5 : 2.5, 15, k % 2 ? '#4f8a60' : '#6f9a58', PAL.ink, 2.8, 0.42);
    }
  }
  // base grass & ferns
  grassClump(ctx, 112, 452, 34, 10, 30, 5);
  grassClump(ctx, 250, 452, 32, 9, 26, 9);
  grassClump(ctx, 180, 456, 28, 8, 22, 13);
  for (let i = 0; i < 3; i += 1) {
    shape(ctx, (c) => traceLeaf(c, 66 + i * 8, 446, 34, 11, -2.5 + i * 0.34, 8), { fill: i % 2 ? '#4f8a60' : '#3d6b4a', ink: PAL.ink, lw: 3.6 });
  }
  // amber fireflies / rain sparkle
  for (const [sx, sy] of [[92, 132], [252, 96], [206, 66], [130, 208]] as const) sparkle(ctx, sx, sy, 4.6, PAL.gold, 0.85);
  // rain-wet canopy glints
  for (const [gx, gy] of [[142, 78], [212, 58], [288, 132], [72, 166]] as const) sparkle(ctx, gx, gy, 3.2, PAL.white, 0.6);
}

function drawPalm(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  softShadow(ctx, 148, 368, 100, 24, 0.42);
  // base rocks / grass
  shape(ctx, (c) => traceBlob(c, 128, 366, 36, 14, 5, 0.18, 10), {
    fill: '#3d4c49',
    ink: PAL.ink,
    lw: 4.6,
    inside: (c) => {
      c.fillStyle = rgba('#7d928d', 0.75);
      c.beginPath();
      c.ellipse(118, 361, 18, 6, -0.2, 0, Math.PI * 2);
      c.fill();
    },
  });
  // trunk
  const trunk: Pt[] = [[132, 366], [128, 322], [136, 274], [150, 226], [162, 186], [168, 158]];
  const rad = [22, 20, 18, 16, 14, 12];
  shape(ctx, (c) => traceTube(c, trunk, rad, 10), {
    fill: '#6b5232',
    ink: PAL.ink,
    lw: 6,
    drop: { dx: 2.6, dy: 4.6, color: rgba(PAL.ink, 0.42) },
    inside: (c) => {
      // ring bands
      c.save();
      c.strokeStyle = rgba('#3a2a1a', 0.9);
      c.lineWidth = 4;
      c.lineCap = 'round';
      for (let k = 0; k < 8; k += 1) {
        const t = (k + 0.6) / 8;
        const x = 132 + (168 - 132) * t + Math.sin(t * 3) * 6;
        const y = 360 - t * 198;
        c.beginPath();
        c.moveTo(x - 19 + t * 4, y);
        c.quadraticCurveTo(x, y + 6, x + 19 - t * 4, y + 1);
        c.stroke();
      }
      c.restore();
      c.strokeStyle = rgba('#c99a5e', 0.9);
      c.lineWidth = 5;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(144, 358);
      c.quadraticCurveTo(150, 286, 162, 208);
      c.stroke();
      c.strokeStyle = rgba(PAL.tealWet, 0.65);
      c.lineWidth = 2.6;
      c.beginPath();
      c.moveTo(148, 348);
      c.quadraticCurveTo(154, 290, 166, 218);
      c.stroke();
      // moss
      for (const [mx, my, mr] of [[128, 330, 9], [142, 282, 8], [152, 240, 7]] as const) {
        shape(c, (p) => traceBlob(p, mx, my, mr, mr * 0.7, mx, 0.22, 8), { fill: '#3d6b4a', ink: rgba(PAL.ink, 0.8), lw: 2.4 });
      }
    },
  });

  // fronds — back layer first (darker), then front
  const crown: Pt = [168, 156];
  const backFronds: [number, number, number, number][] = [
    [-2.78, 112, 0.78, 10],
    [-1.72, 120, 0.5, 11],
    [-0.32, 116, 0.4, 10],
    [0.62, 96, 0.34, 9],
    [2.5, 94, 0.34, 9],
    [2.92, 106, 0.5, 10],
  ];
  for (let i = 0; i < backFronds.length; i += 1) {
    const [ang, len, droop, lc] = backFronds[i];
    frond(ctx, crown, ang, len, lc, {
      color: i % 2 === 0 ? '#245c3a' : '#2b6a42',
      colorLight: '#3d7a4e',
      colorDark: '#183f29',
      lw: 3.2,
      droop,
      leafW: 0.34,
      seed: i + 2,
    });
  }
  // coconuts
  for (const [cx, cy, r] of [[160, 168, 11], [178, 172, 10], [168, 180, 9]] as const) {
    shape(ctx, (c) => traceBlob(c, cx, cy, r, r * 1.02, cx, 0.1, 9), {
      fill: '#6b4526',
      ink: PAL.ink,
      lw: 4,
      inside: (c) => {
        c.fillStyle = rgba('#c98a4e', 0.85);
        c.beginPath();
        c.ellipse(cx - r * 0.3, cy - r * 0.34, r * 0.42, r * 0.3, -0.4, 0, Math.PI * 2);
        c.fill();
      },
    });
  }
  const frontFronds: [number, number, number, number][] = [
    [-2.42, 126, 0.72, 12],
    [-1.5, 132, 0.52, 13],
    [-0.72, 124, 0.44, 12],
    [0.12, 112, 0.38, 11],
    [1.0, 104, 0.4, 10],
    [2.72, 116, 0.58, 11],
  ];
  for (let i = 0; i < frontFronds.length; i += 1) {
    const [ang, len, droop, lc] = frontFronds[i];
    frond(ctx, crown, ang, len, lc, {
      color: i % 2 === 0 ? '#3f7f4c' : '#4c8a52',
      colorLight: '#86b86a',
      colorDark: '#2b6240',
      lw: 3.4,
      droop,
      leafW: 0.36,
      seed: i + 30,
    });
  }
  // dead hanging frond + amber rim
  frond(ctx, [166, 168], 1.42, 78, 8, { color: '#8a6a32', colorLight: '#b98a3e', colorDark: '#5a4420', droop: 0.34, leafW: 0.3, seed: 44 });
  strokeLine(ctx, [[160, 118], [184, 86], [220, 66]], { color: rgba(PAL.amberLight, 0.9), lw: 4 });
  // base grass
  grassClump(ctx, 122, 372, 36, 10, 28, 3);
  grassClump(ctx, 166, 376, 30, 8, 24, 6);
  grassClump(ctx, 92, 374, 24, 7, 22, 8);
  // rain sparkle
  for (const [sx, sy] of [[214, 92], [96, 152], [230, 148]] as const) sparkle(ctx, sx, sy, 4, PAL.gold, 0.8);
}

function drawFern(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  softShadow(ctx, 80, 128, 62, 14, 0.4);
  const base: Pt = [80, 126];
  // mossy base
  shape(ctx, (c) => traceBlob(c, 80, 126, 30, 10, 4, 0.2, 10), { fill: '#27492f', ink: PAL.ink, lw: 4 });
  // back fronds
  const back: [number, number, number][] = [
    [-2.72, 64, 0.6],
    [-2.2, 72, 0.66],
    [2.86, 62, 0.55],
    [2.42, 70, 0.6],
  ];
  for (let i = 0; i < back.length; i += 1) {
    const [a, len, droop] = back[i];
    frond(ctx, base, a, len, 7, { color: '#245c3a', colorLight: '#36744a', colorDark: '#173f29', lw: 3, droop, leafW: 0.4, seed: i + 3 });
  }
  // front fronds
  const front: [number, number, number][] = [
    [-2.94, 66, 0.58],
    [-2.44, 78, 0.68],
    [-1.92, 78, 0.7],
    [-1.42, 68, 0.62],
    [-0.92, 58, 0.55],
    [-0.48, 46, 0.5],
  ];
  for (let i = 0; i < front.length; i += 1) {
    const [a, len, droop] = front[i];
    frond(ctx, base, a, len, 7, {
      color: i % 2 === 0 ? '#3f7f4c' : '#4c8a52',
      colorLight: '#93c172',
      colorDark: '#2b6240',
      lw: 3.4,
      droop,
      leafW: 0.42,
      seed: i + 20,
    });
  }
  // fiddlehead curl
  shape(ctx, (c) => traceTube(c, [[80, 124], [78, 108], [84, 98], [92, 98], [94, 104], [90, 108]], [4, 3.4, 2.8, 2.4, 2, 1.4], 8), { fill: '#5f9a62', ink: PAL.ink, lw: 3.4 });
  // highlights
  strokeLine(ctx, [[60, 102], [76, 84], [90, 72]], { color: rgba(PAL.amberLight, 0.85), lw: 3 });
  grassClump(ctx, 78, 130, 20, 6, 14, 5);
  for (const [sx, sy] of [[46, 78], [110, 84], [84, 56]] as const) sparkle(ctx, sx, sy, 3.6, PAL.gold, 0.75);
}

function drawBush(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  softShadow(ctx, 100, 136, 82, 20, 0.42);
  leafClump(ctx, 70, 106, 46, 34, 3, ['#1c422c', '#27543a', '#326344'], { sprigs: 8 });
  leafClump(ctx, 134, 104, 48, 34, 5, ['#1c422c', '#27543a', '#326344'], { sprigs: 8 });
  leafClump(ctx, 100, 74, 62, 42, 7, ['#27543a', '#366848', '#48805a'], { sprigs: 11 });
  leafClump(ctx, 78, 88, 36, 28, 9, ['#356647', '#4a8459', '#6f9a58'], { sprigs: 7, sprigLen: 18, rim: '#ffd166' });
  leafClump(ctx, 126, 84, 38, 28, 11, ['#356647', '#4a8459', '#6f9a58'], { sprigs: 7, sprigLen: 18, rim: '#ffd166' });
  // berries / tiny flowers
  for (const [bx, by] of [[50, 84], [66, 68], [110, 58], [142, 76], [150, 94], [88, 96], [120, 100]] as const) {
    shape(ctx, (c) => traceBlob(c, bx, by, 4.6, 4.6, bx, 0.12, 8), {
      fill: bx % 2 === 0 ? PAL.amber : '#e24a32',
      ink: PAL.ink,
      lw: 2.2,
      inside: (c) => {
        c.fillStyle = rgba(PAL.white, 0.85);
        c.beginPath();
        c.arc(bx - 1.4, by - 1.6, 1.4, 0, Math.PI * 2);
        c.fill();
      },
    });
  }
  grassClump(ctx, 68, 140, 28, 8, 22, 3);
  grassClump(ctx, 128, 140, 30, 8, 20, 7);
  grassClump(ctx, 100, 142, 24, 7, 18, 11);
  for (const [sx, sy] of [[62, 64], [136, 56]] as const) sparkle(ctx, sx, sy, 3.6, PAL.gold, 0.72);
}

function drawRockLarge(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  softShadow(ctx, 122, 152, 104, 22, 0.46);
  // back left boulder
  shape(
    ctx,
    (c) => traceSmooth(c, [[22, 146], [26, 112], [46, 84], [80, 70], [116, 78], [128, 104], [124, 138], [104, 156], [58, 158]], true),
    {
      fill: '#354441',
      ink: PAL.ink,
      lw: 5.6,
      drop: { dx: 2.6, dy: 4.4, color: rgba(PAL.ink, 0.42) },
      inside: (c) => {
        c.fillStyle = rgba('#687d79', 0.9);
        c.beginPath();
        c.moveTo(42, 96);
        c.quadraticCurveTo(62, 76, 88, 74);
        c.lineTo(100, 90);
        c.quadraticCurveTo(74, 92, 56, 110);
        c.closePath();
        c.fill();
        c.fillStyle = rgba('#1d2a28', 0.85);
        c.beginPath();
        c.moveTo(104, 104);
        c.lineTo(126, 110);
        c.lineTo(122, 140);
        c.lineTo(98, 152);
        c.closePath();
        c.fill();
      },
    },
  );
  // main boulder
  shape(
    ctx,
    (c) => traceSmooth(c, [[62, 150], [58, 122], [72, 96], [102, 74], [140, 66], [176, 78], [198, 104], [206, 136], [192, 158], [156, 164], [108, 162]], true),
    {
      fill: '#465753',
      ink: PAL.ink,
      lw: 6.4,
      drop: { dx: 3, dy: 5, color: rgba(PAL.ink, 0.44) },
      inside: (c) => {
        // top lit plane
        c.fillStyle = rgba('#8a9f9a', 0.95);
        c.beginPath();
        c.moveTo(74, 104);
        c.quadraticCurveTo(100, 78, 140, 72);
        c.lineTo(168, 80);
        c.quadraticCurveTo(140, 88, 114, 108);
        c.quadraticCurveTo(94, 112, 74, 104);
        c.closePath();
        c.fill();
        // front shade
        c.fillStyle = rgba('#2c3a38', 0.88);
        c.beginPath();
        c.moveTo(150, 116);
        c.lineTo(196, 108);
        c.lineTo(202, 138);
        c.lineTo(188, 156);
        c.lineTo(152, 162);
        c.closePath();
        c.fill();
        // warm rim on the top right
        c.strokeStyle = rgba(PAL.amber, 0.75);
        c.lineWidth = 4;
        c.lineCap = 'round';
        c.beginPath();
        c.moveTo(120, 74);
        c.quadraticCurveTo(162, 68, 192, 98);
        c.stroke();
        // cracks
        c.strokeStyle = rgba(PAL.ink, 0.85);
        c.lineWidth = 3.2;
        c.lineCap = 'round';
        c.beginPath();
        c.moveTo(98, 108);
        c.lineTo(112, 126);
        c.lineTo(104, 146);
        c.stroke();
        c.beginPath();
        c.moveTo(112, 126);
        c.lineTo(136, 132);
        c.stroke();
        c.beginPath();
        c.moveTo(166, 96);
        c.lineTo(178, 118);
        c.stroke();
        // moss
        for (const [mx, my, mr] of [[84, 100, 16], [124, 82, 12], [188, 128, 11]] as const) {
          shape(c, (p) => traceBlob(p, mx, my, mr, mr * 0.56, mx + my, 0.24, 9), {
            fill: '#3d6b4a',
            ink: rgba(PAL.ink, 0.85),
            lw: 2.8,
            inside: (p) => {
              p.fillStyle = rgba('#8fbd6a', 0.85);
              p.beginPath();
              p.ellipse(mx - 3, my - 2, mr * 0.42, mr * 0.26, -0.2, 0, Math.PI * 2);
              p.fill();
            },
          });
        }
        // lichen speckles
        c.fillStyle = rgba('#e8dcc0', 0.75);
        for (const [lx, ly] of [[70, 126], [150, 96], [180, 110], [92, 144], [138, 150]] as const) {
          c.beginPath();
          c.arc(lx, ly, 2.6, 0, Math.PI * 2);
          c.fill();
        }
        // wet glints
        c.strokeStyle = rgba(PAL.tealWet, 0.8);
        c.lineWidth = 3;
        c.lineCap = 'round';
        c.beginPath();
        c.moveTo(108, 86);
        c.quadraticCurveTo(134, 76, 160, 82);
        c.stroke();
        c.strokeStyle = rgba(PAL.white, 0.8);
        c.lineWidth = 2.2;
        c.beginPath();
        c.moveTo(112, 83);
        c.quadraticCurveTo(136, 75, 156, 79);
        c.stroke();
      },
    },
  );
  // small front rock + grass
  shape(
    ctx,
    (c) => traceSmooth(c, [[24, 156], [28, 136], [46, 124], [72, 128], [84, 144], [78, 160], [48, 164]], true),
    {
      fill: '#3d4c49',
      ink: PAL.ink,
      lw: 5,
      drop: { dx: 2, dy: 3.4, color: rgba(PAL.ink, 0.42) },
      inside: (c) => {
        c.fillStyle = rgba('#7d928d', 0.9);
        c.beginPath();
        c.ellipse(48, 133, 16, 5, -0.2, 0, Math.PI * 2);
        c.fill();
        c.fillStyle = rgba('#1d2a28', 0.85);
        c.beginPath();
        c.ellipse(70, 150, 12, 9, 0.2, 0, Math.PI * 2);
        c.fill();
      },
    },
  );
  grassClump(ctx, 42, 162, 24, 8, 24, 3);
  grassClump(ctx, 90, 162, 20, 6, 20, 5);
  grassClump(ctx, 200, 160, 26, 8, 24, 9);
  grassClump(ctx, 214, 162, 18, 6, 18, 11);
  // tiny fern at the base
  for (let i = 0; i < 4; i += 1) leafSprig(ctx, 70 + i * 5, 160, -2.4 + i * 0.42, 22, i % 2 ? '#4f8a60' : '#3d6b4a', PAL.ink, 3, 0.44);
}

function drawRockSmall(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  softShadow(ctx, 56, 70, 42, 11, 0.42);
  shape(
    ctx,
    (c) => traceSmooth(c, [[10, 68], [14, 48], [30, 34], [52, 32], [72, 42], [84, 58], [80, 72], [58, 78], [28, 76]], true),
    {
      fill: '#465753',
      ink: PAL.ink,
      lw: 5,
      drop: { dx: 2.2, dy: 3.6, color: rgba(PAL.ink, 0.42) },
      inside: (c) => {
        c.fillStyle = rgba('#8a9f9a', 0.95);
        c.beginPath();
        c.moveTo(22, 50);
        c.quadraticCurveTo(34, 36, 54, 36);
        c.lineTo(64, 44);
        c.quadraticCurveTo(46, 44, 36, 56);
        c.closePath();
        c.fill();
        c.fillStyle = rgba('#2c3a38', 0.85);
        c.beginPath();
        c.moveTo(62, 50);
        c.lineTo(82, 58);
        c.lineTo(78, 72);
        c.lineTo(58, 76);
        c.closePath();
        c.fill();
        c.fillStyle = '#3d6b4a';
        c.beginPath();
        c.ellipse(34, 44, 10, 5, -0.2, 0, Math.PI * 2);
        c.fill();
        c.strokeStyle = rgba(PAL.ink, 0.85);
        c.lineWidth = 2.6;
        c.beginPath();
        c.moveTo(44, 52);
        c.lineTo(52, 62);
        c.lineTo(48, 72);
        c.stroke();
        c.strokeStyle = rgba(PAL.tealWet, 0.75);
        c.lineWidth = 2.4;
        c.beginPath();
        c.moveTo(28, 40);
        c.quadraticCurveTo(42, 34, 58, 38);
        c.stroke();
      },
    },
  );
  shape(
    ctx,
    (c) => traceSmooth(c, [[58, 76], [62, 62], [76, 56], [92, 60], [100, 72], [94, 80], [74, 82]], true),
    {
      fill: '#3d4c49',
      ink: PAL.ink,
      lw: 4.4,
      inside: (c) => {
        c.fillStyle = rgba('#7d928d', 0.85);
        c.beginPath();
        c.ellipse(78, 62, 11, 4, -0.2, 0, Math.PI * 2);
        c.fill();
      },
    },
  );
  grassClump(ctx, 22, 76, 14, 5, 14, 3);
  grassClump(ctx, 84, 82, 12, 4, 12, 6);
}

function drawLog(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  softShadow(ctx, 104, 96, 88, 15, 0.44);
  // main log body
  const pts: Pt[] = [[34, 84], [76, 74], [124, 66], [162, 60]];
  const rad = [22, 24, 23, 21];
  shape(ctx, (c) => traceTube(c, pts, rad, 10), {
    fill: '#4a3524',
    ink: PAL.ink,
    lw: 5.8,
    drop: { dx: 2.6, dy: 4.4, color: rgba(PAL.ink, 0.42) },
    inside: (c) => {
      // bark ridges
      c.save();
      c.lineCap = 'round';
      for (let k = 0; k < 6; k += 1) {
        const y = 58 + k * 8;
        c.strokeStyle = k % 2 ? rgba('#2a1d12', 0.9) : rgba('#8a5a35', 0.85);
        c.lineWidth = k % 2 ? 3.6 : 2.8;
        c.beginPath();
        c.moveTo(26, y + 2);
        c.quadraticCurveTo(84, y - 8, 156, y - 6);
        c.stroke();
      }
      c.restore();
      // moss along the top
      for (const [mx, my, mr] of [[58, 58, 16], [98, 52, 14], [132, 48, 11]] as const) {
        shape(c, (p) => traceBlob(p, mx, my, mr, mr * 0.54, mx, 0.26, 9), {
          fill: '#3d6b4a',
          ink: rgba(PAL.ink, 0.85),
          lw: 2.8,
          inside: (p) => {
            p.fillStyle = rgba('#8fbd6a', 0.85);
            p.beginPath();
            p.ellipse(mx - 3, my - 2, mr * 0.42, mr * 0.24, -0.2, 0, Math.PI * 2);
            p.fill();
          },
        });
      }
      // wet highlight
      c.strokeStyle = rgba('#d9a25e', 0.85);
      c.lineWidth = 4.4;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(32, 68);
      c.quadraticCurveTo(88, 58, 152, 50);
      c.stroke();
      c.strokeStyle = rgba(PAL.tealWet, 0.65);
      c.lineWidth = 2.4;
      c.beginPath();
      c.moveTo(42, 64);
      c.quadraticCurveTo(90, 55, 140, 50);
      c.stroke();
    },
  });
  // cut end face with rings
  shape(ctx, (c) => traceBlob(c, 166, 60, 21, 22, 4, 0.1, 11), {
    fill: '#d9b078',
    ink: PAL.ink,
    lw: 5.4,
    drop: { dx: 2, dy: 3.4, color: rgba(PAL.ink, 0.42) },
    inside: (c) => {
      c.strokeStyle = rgba('#a87a44', 0.95);
      c.lineWidth = 2.6;
      for (let k = 1; k <= 4; k += 1) {
        c.beginPath();
        c.ellipse(166, 60, 4.6 * k, 4.8 * k, 0.1, 0, Math.PI * 2);
        c.stroke();
      }
      c.fillStyle = '#8a5a35';
      c.beginPath();
      c.ellipse(167, 60, 3.4, 3.6, 0, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = rgba('#f6e0b8', 0.75);
      c.beginPath();
      c.ellipse(160, 52, 7, 4, -0.4, 0, Math.PI * 2);
      c.fill();
    },
  });
  // broken branch stub
  shape(ctx, (c) => traceTube(c, [[94, 46], [100, 30], [112, 22]], [9, 7, 5], 6), {
    fill: '#4a3524',
    ink: PAL.ink,
    lw: 4.6,
    drop: { dx: 1.6, dy: 2.6, color: rgba(PAL.ink, 0.42) },
  });
  shape(ctx, (c) => traceBlob(c, 114, 21, 6, 5.4, 3, 0.12, 8), { fill: '#d9b078', ink: PAL.ink, lw: 3 });
  // mushrooms
  for (const [mx, my, mr] of [[52, 78, 8], [66, 82, 6], [132, 74, 7]] as const) {
    shape(ctx, (c) => traceTube(c, [[mx, my + 8], [mx, my + 1]], [3, 2.6], 4), { fill: '#e8dcc0', ink: PAL.ink, lw: 2.6 });
    shape(ctx, (c) => traceBlob(c, mx, my, mr, mr * 0.7, mx, 0.14, 9), {
      fill: '#c9682f',
      ink: PAL.ink,
      lw: 3.2,
      inside: (c) => {
        c.fillStyle = rgba('#ffe0b0', 0.9);
        for (const [dx, dy] of [[-mr * 0.4, -mr * 0.2], [mr * 0.3, -mr * 0.3], [0, mr * 0.1]] as const) {
          c.beginPath();
          c.arc(mx + dx, my + dy, 1.4, 0, Math.PI * 2);
          c.fill();
        }
      },
    });
  }
  grassClump(ctx, 30, 98, 22, 7, 22, 3);
  grassClump(ctx, 92, 100, 24, 7, 18, 6);
  grassClump(ctx, 164, 96, 22, 7, 22, 9);
  grassClump(ctx, 190, 94, 16, 5, 18, 12);
  for (const [sx, sy] of [[46, 62], [118, 44]] as const) sparkle(ctx, sx, sy, 3.6, PAL.gold, 0.72);
}

function drawGrassTuft(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  softShadow(ctx, 60, 90, 46, 11, 0.38);
  shape(ctx, (c) => traceBlob(c, 60, 90, 36, 9, 5, 0.2, 10), { fill: '#1f3a29' });
  // back blades
  grassBlades(ctx, 60, 90, 42, 12, 58, ['#16301f', '#1f3d2a', '#27492f', '#2f5636'], 11, rgba(PAL.ink, 0.92), 2.6);
  // mid
  grassBlades(ctx, 60, 92, 40, 12, 54, ['#27492f', '#3d6b4a', '#4f7a45', '#5f8a4c'], 13, rgba(PAL.ink, 0.92), 2.4);
  // seed heads
  for (const [sx, sy, lean, hgt] of [[36, 90, -10, 54], [60, 92, 4, 64], [84, 90, 12, 52], [72, 92, 8, 58], [48, 92, -6, 46]] as const) {
    const p0: Pt = [sx, sy];
    const p1: Pt = [sx + lean * 0.4, sy - hgt * 0.6];
    const p2: Pt = [sx + lean, sy - hgt];
    shape(ctx, (c) => traceTube(c, [p0, p1, p2], [2.8, 2.2, 1.4], 7), { fill: '#5f8a4c', ink: PAL.ink, lw: 2.4 });
    shape(ctx, (c) => traceBlob(c, p2[0], p2[1] - 5, 5.6, 10, sx, 0.18, 8), { fill: '#c99a45', ink: PAL.ink, lw: 2.6 });
    shape(ctx, (c) => traceBlob(c, p2[0] - 1.4, p2[1] - 8, 2.8, 4.6, sx + 2, 0.16, 7), { fill: '#ffd166' });
  }
  // front bright blades + broad leaves
  grassBlades(ctx, 60, 94, 34, 9, 42, ['#4f7a45', '#6f9a58', '#8fb268', '#9fbd6a'], 17, rgba(PAL.ink, 0.95), 2.2);
  for (let i = 0; i < 3; i += 1) {
    shape(ctx, (c) => traceLeaf(c, 44 + i * 14, 92, 30 + i * 6, 9, -2.5 + i * 0.42, 7), { fill: i % 2 ? '#6f9a58' : '#4f7a45', ink: PAL.ink, lw: 3 });
  }
  for (const [sx, sy] of [[44, 46], [78, 40], [62, 32]] as const) sparkle(ctx, sx, sy, 3.4, PAL.gold, 0.8);
}

/* ================================================================== */
/* PARK EXTERIOR                                                       */
/* ================================================================== */

function drawFencePost(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  softShadow(ctx, 50, 154, 40, 12, 0.44);
  concreteBase(ctx, 28, 11, 148, 50, '#4a5a56');
  // post
  steelPost(ctx, 50, 34, 146, 26, '#33443f', '#7f928d');
  // insulators on either side
  insulator(ctx, 34, 42, 0.9);
  insulator(ctx, 66, 42, 0.9);
  // top warning lamp
  shape(ctx, (c) => traceRound(c, 38, 20, 24, 18, 6), {
    fill: '#3a4749',
    ink: PAL.ink,
    lw: 4.4,
    drop: { dx: 1.6, dy: 2.8, color: rgba(PAL.ink, 0.42) },
    inside: (c) => {
      c.fillStyle = PAL.amber;
      c.beginPath();
      c.roundRect(3, 3, 18, 12, 5);
      c.fill();
      c.fillStyle = rgba(PAL.white, 0.9);
      c.beginPath();
      c.ellipse(8, 7, 4, 2.4, -0.3, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = rgba(PAL.ink, 0.85);
      c.lineWidth = 2;
      for (let i = 0; i < 3; i += 1) {
        c.beginPath();
        c.moveTo(6 + i * 6, 20);
        c.lineTo(6 + i * 6, 2);
        c.stroke();
      }
    },
  });
  lampHalo(ctx, 50, 28, 34, PAL.gold, 0.55);
  // cap
  shape(ctx, (c) => traceBlob(c, 50, 18, 15, 5.4, 4, 0.1, 9), { fill: '#2c3a38', ink: PAL.ink, lw: 4 });
  // hazard band on the post
  hazardBand(ctx, 38, 92, 24, 20);
  ctx.save();
  ctx.strokeStyle = PAL.ink;
  ctx.lineWidth = 3.4;
  ctx.strokeRect(38, 92, 24, 20);
  ctx.restore();
  // dangling wires with a spark
  wire(ctx, [[34, 46], [18, 50], [6, 62]], '#8fa39d', 2.6);
  wire(ctx, [[66, 46], [82, 50], [96, 62]], '#8fa39d', 2.6);
  wire(ctx, [[50, 38], [48, 70], [56, 92]], '#e8dcc0', 2.2);
  // rust + wet
  strokeLine(ctx, [[60, 120], [60, 140]], { color: rgba(PAL.tealWet, 0.75), lw: 3 });
  strokeLine(ctx, [[41, 124], [41, 138]], { color: rgba(PAL.amber, 0.6), lw: 2.4 });
  grassClump(ctx, 26, 160, 18, 6, 18, 3);
  grassClump(ctx, 74, 160, 18, 6, 16, 6);
  sparkCluster(ctx, 86, 56, 7, 4, PAL.gold);
}

function drawFenceMesh(ctx: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number, opts: { sag?: number; torn?: boolean; seed?: number } = {}): void {
  const { sag = 0, torn = false, seed = 3 } = opts;
  const r = rng(seed * 19 + 3);
  ctx.save();
  // faint dark backing for readability
  ctx.fillStyle = 'rgba(10,22,20,0.34)';
  ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
  ctx.beginPath();
  ctx.rect(x0, y0, x1 - x0, y1 - y0);
  ctx.clip();
  const step = 16;
  const line = (x: number, y: number, dir: 1 | -1, col: string, lw: number) => {
    ctx.strokeStyle = col;
    ctx.lineWidth = lw;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + (y1 - y) * dir, y1);
    ctx.stroke();
  };
  for (let x = x0 - (y1 - y0); x < x1 + (y1 - y0); x += step) {
    const col = r() > 0.82 ? '#c9d6d0' : '#6f8480';
    line(x, y0 + Math.sin((x - x0) * 0.05) * sag, 1, PAL.ink, 4.2);
    line(x, y0 + Math.sin((x - x0) * 0.05) * sag, 1, col, 2);
    line(x, y0 + Math.sin((x - x0) * 0.05) * sag, -1, PAL.ink, 4.2);
    line(x, y0 + Math.sin((x - x0) * 0.05) * sag, -1, col, 2);
  }
  ctx.restore();
  if (torn) {
    // rip a ragged hole in the middle
    ctx.save();
    ctx.globalCompositeOperation = 'destination-out';
    ctx.beginPath();
    ctx.moveTo(x0 + (x1 - x0) * 0.34, y0 + 16);
    ctx.quadraticCurveTo(x0 + (x1 - x0) * 0.48, y0 + (y1 - y0) * 0.42, x0 + (x1 - x0) * 0.4, y1 - 12);
    ctx.quadraticCurveTo(x0 + (x1 - x0) * 0.58, y1 - 22, x0 + (x1 - x0) * 0.64, y0 + 22);
    ctx.quadraticCurveTo(x0 + (x1 - x0) * 0.52, y0 + 8, x0 + (x1 - x0) * 0.34, y0 + 16);
    ctx.fill();
    ctx.restore();
  }
}

function drawFenceSegment(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  softShadow(ctx, 140, 194, 120, 16, 0.42);
  // concrete bases + posts
  concreteBase(ctx, 26, 10, 186, 36, '#4a5a56');
  concreteBase(ctx, 26, 10, 186, 244, '#4a5a56');
  steelPost(ctx, 36, 40, 184, 20, '#33443f', '#7f928d');
  steelPost(ctx, 244, 40, 184, 20, '#33443f', '#7f928d');
  // mesh panel
  drawFenceMesh(ctx, 46, 64, 234, 178, { sag: 2, seed: 5 });
  // dark backing behind mesh is translucent; frame around
  shape(ctx, (c) => traceRound(c, 44, 60, 192, 122, 4), { fill: null, ink: PAL.ink, lw: 5.4 });
  // top rail
  shape(ctx, (c) => traceRound(c, 30, 44, 220, 12, 5), {
    fill: '#4a5c58',
    ink: PAL.ink,
    lw: 4.6,
    inside: (c) => {
      c.fillStyle = rgba('#d4ded8', 0.9);
      c.fillRect(4, 2, 212, 3.4);
      c.fillStyle = rgba('#1c2725', 0.8);
      c.fillRect(4, 8, 212, 2.6);
    },
  });
  // insulators + electric wires
  for (const ix of [52, 140, 228]) insulator(ctx, ix, 42, 0.9);
  wire(ctx, [[52, 22], [96, 14], [140, 22], [184, 14], [228, 22]], '#e8dcc0', 3);
  wire(ctx, [[52, 32], [96, 26], [140, 32], [184, 26], [228, 32]], '#8fa39d', 2.4);
  // warning lamp at centre
  shape(ctx, (c) => traceRound(c, 128, 14, 24, 18, 6), {
    fill: '#3a4749',
    ink: PAL.ink,
    lw: 4.2,
    inside: (c) => {
      c.fillStyle = PAL.amber;
      c.beginPath();
      c.roundRect(3, 3, 18, 12, 5);
      c.fill();
      c.fillStyle = rgba(PAL.white, 0.9);
      c.beginPath();
      c.ellipse(8, 7, 4, 2.4, -0.3, 0, Math.PI * 2);
      c.fill();
    },
  });
  lampHalo(ctx, 140, 22, 30, PAL.gold, 0.5);
  // hazard sign plate
  shape(ctx, (c) => traceRound(c, 116, 84, 48, 40, 5), {
    fill: '#e8c34a',
    ink: PAL.ink,
    lw: 4.4,
    drop: { dx: 1.6, dy: 2.6, color: rgba(PAL.ink, 0.42) },
    inside: (c) => {
      c.fillStyle = '#1a1c14';
      c.beginPath();
      c.moveTo(24, 6);
      c.lineTo(42, 35);
      c.lineTo(6, 35);
      c.closePath();
      c.fill();
      c.fillStyle = PAL.gold;
      c.beginPath();
      c.moveTo(25, 12);
      c.lineTo(32, 25);
      c.lineTo(25, 24);
      c.lineTo(27, 32);
      c.lineTo(18, 21);
      c.lineTo(25, 22);
      c.closePath();
      c.fill();
      c.fillStyle = '#1a1c14';
      c.fillRect(8, 36, 32, 2.4);
    },
  });
  // red rust streaks + wet glints
  strokeLine(ctx, [[68, 74], [72, 100], [68, 124]], { color: rgba('#a4552f', 0.75), lw: 4 });
  strokeLine(ctx, [[214, 84], [210, 112]], { color: rgba('#a4552f', 0.7), lw: 3.6 });
  strokeLine(ctx, [[90, 66], [130, 62]], { color: rgba(PAL.tealWet, 0.75), lw: 3 });
  strokeLine(ctx, [[170, 60], [210, 64]], { color: rgba(PAL.white, 0.7), lw: 2.6 });
  // spark on the right insulator
  sparkCluster(ctx, 236, 34, 9, 7, PAL.gold);
  lightning(ctx, 236, 34, 258, 16, 4, PAL.gold, PAL.white, 3.6);
  // grass
  grassClump(ctx, 32, 194, 20, 6, 20, 3);
  grassClump(ctx, 248, 194, 22, 7, 22, 8);
  grassClump(ctx, 140, 192, 40, 8, 14, 11);
}

function drawFenceBroken(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  softShadow(ctx, 150, 202, 130, 18, 0.44);
  // right post bent outward
  shape(ctx, (c) => traceTube(c, [[252, 190], [258, 130], [274, 72], [296, 38]], [14, 12, 11, 10], 8), {
    fill: '#33443f',
    ink: PAL.ink,
    lw: 5.4,
    drop: { dx: 2.4, dy: 4, color: rgba(PAL.ink, 0.42) },
    inside: (c) => {
      c.strokeStyle = rgba('#7f928d', 0.9);
      c.lineWidth = 4;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(248, 180);
      c.quadraticCurveTo(258, 112, 288, 48);
      c.stroke();
      c.strokeStyle = rgba('#a4552f', 0.8);
      c.lineWidth = 4;
      c.beginPath();
      c.moveTo(262, 150);
      c.lineTo(258, 176);
      c.stroke();
    },
  });
  // cracked concrete base with chunks
  concreteBase(ctx, 30, 11, 190, 42, '#4a5a56');
  shape(ctx, (c) => traceBlob(c, 262, 196, 34, 12, 4, 0.2, 10), {
    fill: '#3d4c49',
    ink: PAL.ink,
    lw: 4.6,
    inside: (c) => {
      c.strokeStyle = rgba(PAL.ink, 0.85);
      c.lineWidth = 2.6;
      c.beginPath();
      c.moveTo(-22, 2);
      c.lineTo(-8, -4);
      c.lineTo(2, 4);
      c.lineTo(14, -2);
      c.stroke();
    },
  });
  for (const [rx, ry, rr] of [[48, 208, 8], [210, 212, 6], [250, 210, 7], [282, 206, 5]] as const) {
    shape(ctx, (c) => traceBlob(c, rx, ry, rr, rr * 0.7, rx, 0.24, 8), { fill: '#5c6f6c', ink: PAL.ink, lw: 3.4 });
  }
  // left post still standing but leaning
  steelPost(ctx, 36, 44, 184, 22, '#33443f', '#7f928d');
  // torn mesh: sagging left flap + hanging right shred
  ctx.save();
  ctx.translate(0, 0);
  ctx.beginPath();
  ctx.rect(46, 70, 100, 116);
  ctx.clip();
  drawFenceMesh(ctx, 44, 62, 158, 182, { sag: 8, seed: 8 });
  ctx.restore();
  // ripped edge tendrils
  for (let i = 0; i < 5; i += 1) {
    wire(ctx, [[146, 76 + i * 22], [156 + i * 4, 84 + i * 22], [150 - i * 2, 96 + i * 20]], i % 2 ? '#8fa39d' : '#c9d6d0', 2.2);
  }
  shape(ctx, (c) => traceRound(c, 44, 66, 104, 114, 4), { fill: null, ink: PAL.ink, lw: 4.8 });
  // snapped top rail drooping from the right post
  shape(ctx, (c) => traceTube(c, [[258, 76], [220, 96], [176, 122]], [7, 6, 5], 7), {
    fill: '#4a5c58',
    ink: PAL.ink,
    lw: 4.6,
    drop: { dx: 1.8, dy: 3, color: rgba(PAL.ink, 0.42) },
    inside: (c) => {
      c.strokeStyle = rgba('#d4ded8', 0.85);
      c.lineWidth = 2.6;
      c.beginPath();
      c.moveTo(250, 76);
      c.quadraticCurveTo(212, 98, 178, 120);
      c.stroke();
    },
  });
  // snapped cables + sparks
  wire(ctx, [[38, 40], [86, 32], [112, 70], [120, 108]], '#e8dcc0', 3);
  wire(ctx, [[298, 54], [268, 62], [262, 100]], '#e8dcc0', 2.8);
  wire(ctx, [[36, 60], [84, 78], [92, 128], [86, 162]], '#8fa39d', 2.6);
  sparkCluster(ctx, 112, 72, 13, 6, PAL.gold);
  lightning(ctx, 112, 72, 148, 44, 3, PAL.gold, PAL.white, 4.4);
  lightning(ctx, 112, 72, 128, 114, 9, PAL.tealWet, PAL.white, 3.8);
  impactBurst(ctx, 112, 72, 9, 4, 'electric', 8);
  // dangling warning lamp
  shape(ctx, (c) => traceTube(c, [[264, 96], [268, 118], [264, 132]], [3, 2.6, 2.2], 5), { fill: '#2c3436', ink: PAL.ink, lw: 3 });
  shape(ctx, (c) => traceRound(c, 250, 130, 26, 20, 6), {
    fill: '#3a4749',
    ink: PAL.ink,
    lw: 4.2,
    inside: (c) => {
      c.fillStyle = '#c8781e';
      c.beginPath();
      c.roundRect(4, 4, 18, 12, 5);
      c.fill();
      c.fillStyle = rgba(PAL.gold, 0.9);
      c.beginPath();
      c.ellipse(9, 8, 4, 2.4, -0.3, 0, Math.PI * 2);
      c.fill();
    },
  });
  // hazard plate on the ground
  shape(ctx, (c) => traceSmooth(c, [[184, 196], [232, 190], [240, 210], [192, 216]], true), {
    fill: '#e8c34a',
    ink: PAL.ink,
    lw: 4,
    drop: { dx: 1.4, dy: 2.4, color: rgba(PAL.ink, 0.42) },
    inside: (c) => {
      c.fillStyle = '#1a1c14';
      c.beginPath();
      c.moveTo(22, 4);
      c.lineTo(38, 22);
      c.lineTo(10, 22);
      c.closePath();
      c.fill();
    },
  });
  // grass through the gap
  grassClump(ctx, 166, 206, 26, 8, 22, 5);
  grassClump(ctx, 130, 204, 22, 7, 20, 8);
  grassClump(ctx, 34, 194, 20, 6, 20, 3);
  grassClump(ctx, 286, 204, 18, 6, 18, 12);
  for (const [sx, sy] of [[126, 40], [152, 112], [70, 60]] as const) sparkle(ctx, sx, sy, 4, PAL.gold, 0.9);
}

function drawPaddockSign(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  softShadow(ctx, 76, 148, 44, 11, 0.42);
  concreteBase(ctx, 22, 8, 144, 72, '#4a5a56');
  steelPost(ctx, 72, 52, 142, 16, '#33443f', '#7f928d');
  // sign plate, slightly tilted
  ctx.save();
  ctx.translate(76, 68);
  ctx.rotate(-0.035);
  shape(ctx, (c) => traceRound(c, -58, -48, 116, 86, 8), {
    fill: '#1c3835',
    ink: PAL.ink,
    lw: 6,
    drop: { dx: 2.6, dy: 4.4, color: rgba(PAL.ink, 0.44) },
    inside: (c) => {
      // cream border
      c.strokeStyle = '#f4e9cf';
      c.lineWidth = 4.4;
      c.beginPath();
      c.roundRect(-51, -41, 102, 72, 5);
      c.stroke();
      c.strokeStyle = rgba(PAL.amber, 0.95);
      c.lineWidth = 2.2;
      c.beginPath();
      c.roundRect(-46, -36, 92, 62, 4);
      c.stroke();
      // top strip
      c.fillStyle = '#c8781e';
      c.fillRect(-51, -41, 102, 14);
      c.fillStyle = '#f4e9cf';
      c.fillRect(-51, -27.4, 102, 2.4);
      // hazard strip at bottom
      c.save();
      c.beginPath();
      c.rect(-51, 20, 102, 10);
      c.clip();
      c.fillStyle = '#e8c34a';
      c.fillRect(-51, 20, 102, 10);
      c.fillStyle = '#1b1c14';
      for (let sx = -64; sx < 64; sx += 14) {
        c.beginPath();
        c.moveTo(sx, 32);
        c.lineTo(sx + 7, 32);
        c.lineTo(sx + 14, 20);
        c.lineTo(sx + 7, 20);
        c.closePath();
        c.fill();
      }
      c.restore();
      // bolt holes
      for (const [bx, by] of [[-46, -34], [46, -34], [-46, 24], [46, 24]] as const) bolt(c, bx + 58, by + 48, 3);
      // warning triangle pictogram
      c.save();
      c.translate(0, 4);
      c.fillStyle = '#e8c34a';
      c.strokeStyle = PAL.ink;
      c.lineWidth = 3.4;
      c.beginPath();
      c.moveTo(0, -20);
      c.lineTo(20, 14);
      c.lineTo(-20, 14);
      c.closePath();
      c.fill();
      c.stroke();
      // dino-eye / lightning mark inside
      c.fillStyle = '#1b1c14';
      c.beginPath();
      c.moveTo(2, -11);
      c.lineTo(7, 2);
      c.lineTo(1, 1);
      c.lineTo(4, 10);
      c.lineTo(-6, -3);
      c.lineTo(0, -2);
      c.closePath();
      c.fill();
      c.restore();
      // rust streaks
      c.fillStyle = rgba('#a4552f', 0.65);
      c.beginPath();
      c.ellipse(-42, 14, 6, 12, 0.3, 0, Math.PI * 2);
      c.fill();
      c.beginPath();
      c.ellipse(44, -12, 4, 14, -0.2, 0, Math.PI * 2);
      c.fill();
    },
  });
  tracked(ctx, 'NUBLAR', 0, -31, 3, '700 12px Georgia, "Times New Roman", serif', '#f4e9cf');
  tracked(ctx, '围栏区 09', 0, 4, 3, '700 23px "Songti SC", "STSong", serif', '#f4e9cf', { stroke: PAL.ink, lw: 4 });
  tracked(ctx, 'PADDOCK 09', 0, 36, 1.6, '700 8px Georgia, serif', '#f4e9cf');
  ctx.restore();
  // reflector lamp on top
  shape(ctx, (c) => traceBlob(c, 76, 26, 6.4, 5, 3, 0.1, 8), { fill: PAL.amber, ink: PAL.ink, lw: 3 });
  lampHalo(ctx, 76, 26, 13, PAL.gold, 0.5);
  // vines + grass
  grassClump(ctx, 62, 148, 20, 6, 20, 4);
  grassClump(ctx, 88, 148, 18, 6, 16, 7);
  leafSprig(ctx, 52, 110, 2.4, 22, '#4f8a60', PAL.ink, 3, 0.42);
  leafSprig(ctx, 40, 126, 2.6, 20, '#3d6b4a', PAL.ink, 3, 0.42);
  sparkle(ctx, 104, 36, 3.6, PAL.gold, 0.8);
}

function drawMainGate(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  // ground shadow + wet road
  softShadow(ctx, 280, 400, 258, 26, 0.48);
  // wet road pool in the opening
  shape(ctx, (c) => traceBlob(c, 320, 398, 150, 20, 5, 0.14, 12), { fill: '#12292b' });
  const roadSheen = linear(ctx, 180, 400, 500, 400, [
    [0, rgba('#f2b33d', 0)],
    [0.45, rgba('#f2b33d', 0.42)],
    [0.62, rgba('#ffd166', 0.3)],
    [1, rgba('#f2b33d', 0)],
  ]);
  ctx.save();
  ctx.fillStyle = roadSheen;
  ctx.beginPath();
  ctx.ellipse(330, 398, 130, 13, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // ---- fence wings ----
  for (const [fx0, fx1] of [[8, 84], [478, 556]] as const) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(fx0, 196, fx1 - fx0, 182);
    ctx.clip();
    drawFenceMesh(ctx, fx0, 196, fx1, 378, { sag: 4, seed: fx0 });
    ctx.restore();
    shape(ctx, (c) => traceRound(c, fx0 + 2, 196, fx1 - fx0 - 4, 182, 4), { fill: null, ink: PAL.ink, lw: 5.4 });
    steelPost(ctx, fx0 + 8, 210, 372, 18, '#2c3a38', '#7f928d');
    steelPost(ctx, fx1 - 8, 210, 372, 18, '#2c3a38', '#7f928d');
    shape(ctx, (c) => traceRound(c, fx0 + 2, 196, fx1 - fx0 - 4, 12, 5), { fill: '#4a5c58', ink: PAL.ink, lw: 4.4 });
  }

  // ---- stone pylons ----
  for (const [px, isRight] of [[112, false], [448, true]] as const) {
    // pylon body
    const bodyPts: Pt[] = [[px - 36, 388], [px - 40, 300], [px - 38, 220], [px - 34, 168], [px - 24, 154], [px + 24, 154], [px + 34, 168], [px + 38, 220], [px + 40, 300], [px + 36, 388]];
    shape(ctx, (c) => traceSmooth(c, bodyPts, true), {
      fill: '#3f4d4b',
      ink: PAL.ink,
      lw: 7,
      drop: { dx: 4, dy: 6, color: rgba(PAL.ink, 0.45) },
      inside: (c) => {
        // stone courses
        c.save();
        c.strokeStyle = rgba(PAL.ink, 0.72);
        c.lineWidth = 3.4;
        c.lineCap = 'round';
        for (let row = 0; row < 7; row += 1) {
          const y = 168 + row * 32;
          c.beginPath();
          c.moveTo(px - 42, y);
          c.quadraticCurveTo(px, y + 6, px + 42, y - 2);
          c.stroke();
          for (let col = 0; col < 3; col += 1) {
            const x = px - 26 + col * 26 + (row % 2 ? 12 : 0);
            c.beginPath();
            c.moveTo(x, y + 2);
            c.lineTo(x + (row % 2 ? 4 : -3), y + 28);
            c.stroke();
          }
        }
        c.restore();
        // stone tone patches
        const rr = rng(px * 7 + 3);
        for (let k = 0; k < 16; k += 1) {
          const sx = px - 30 + rr() * 60;
          const sy = 176 + rr() * 200;
          c.globalAlpha = 0.3 + rr() * 0.3;
          c.fillStyle = rr() > 0.5 ? '#5c6f6c' : '#2c3a38';
          c.beginPath();
          c.roundRect(sx - 10, sy - 7, 18 + rr() * 12, 12 + rr() * 6, 4);
          c.fill();
        }
        c.globalAlpha = 1;
        // warm light spill on the inner face
        const grd = linear(c, px - 40, 0, px + 40, 0, [
          [0, rgba('#07110d', 0.45)],
          [0.5, rgba('#f2b33d', 0)],
          [1, rgba('#f2b33d', isRight ? 0.12 : 0.34)],
        ]);
        c.fillStyle = grd;
        c.fillRect(px - 44, 150, 88, 242);
        // moss + wet streaks
        c.fillStyle = rgba('#3d6b4a', 0.9);
        for (const [mx, my, mr] of [[px - 30, 360, 14], [px + 26, 322, 11], [px - 24, 262, 9]] as const) {
          c.beginPath();
          c.ellipse(mx, my, mr, mr * 0.6, 0.2, 0, Math.PI * 2);
          c.fill();
        }
        c.strokeStyle = rgba(PAL.tealWet, 0.75);
        c.lineWidth = 3;
        c.lineCap = 'round';
        c.beginPath();
        c.moveTo(px + 26, 326);
        c.lineTo(px + 24, 372);
        c.stroke();
        c.beginPath();
        c.moveTo(px - 28, 300);
        c.lineTo(px - 30, 344);
        c.stroke();
        // hazard strip at base
        c.save();
        c.beginPath();
        c.rect(px - 38, 354, 76, 20);
        c.clip();
        c.fillStyle = '#e8c34a';
        c.fillRect(px - 38, 354, 76, 20);
        c.fillStyle = '#1b1c14';
        for (let sx = px - 52; sx < px + 50; sx += 18) {
          c.beginPath();
          c.moveTo(sx, 376);
          c.lineTo(sx + 9, 376);
          c.lineTo(sx + 27, 354);
          c.lineTo(sx + 18, 354);
          c.closePath();
          c.fill();
        }
        c.restore();
        c.strokeStyle = rgba(PAL.ink, 0.9);
        c.lineWidth = 4;
        c.strokeRect(px - 38, 354, 76, 20);
      },
    });
    // cap stone
    shape(ctx, (c) => traceRound(c, px - 42, 142, 84, 18, 6), {
      fill: '#556663',
      ink: PAL.ink,
      lw: 6,
      drop: { dx: 2.4, dy: 4, color: rgba(PAL.ink, 0.44) },
      inside: (c) => {
        c.fillStyle = rgba('#9aa7a3', 0.85);
        c.fillRect(5, 3, 74, 4);
        c.fillStyle = rgba('#2c3a38', 0.85);
        c.fillRect(5, 12, 74, 4);
      },
    });
    // beacon housing on top
    shape(ctx, (c) => traceRound(c, px - 22, 96, 44, 48, 8), {
      fill: '#3a4749',
      ink: PAL.ink,
      lw: 6,
      drop: { dx: 2.4, dy: 4, color: rgba(PAL.ink, 0.44) },
      inside: (c) => {
        // amber glass
        c.fillStyle = '#f2b33d';
        c.beginPath();
        c.roundRect(6, 8, 32, 30, 6);
        c.fill();
        const g = linear(c, 6, 8, 38, 38, [
          [0, rgba('#fff3c0', 0.95)],
          [0.45, rgba('#ffd166', 0.6)],
          [1, rgba('#c8781e', 0.75)],
        ]);
        c.fillStyle = g;
        c.beginPath();
        c.roundRect(6, 8, 32, 30, 6);
        c.fill();
        c.strokeStyle = rgba(PAL.ink, 0.9);
        c.lineWidth = 3;
        for (let i = 0; i < 3; i += 1) {
          c.beginPath();
          c.moveTo(13 + i * 9, 42);
          c.lineTo(13 + i * 9, 5);
          c.stroke();
        }
        c.fillStyle = rgba(PAL.white, 0.95);
        c.beginPath();
        c.ellipse(15, 17, 6, 4, -0.4, 0, Math.PI * 2);
        c.fill();
      },
    });
    // metal hood + finial
    shape(ctx, (c) => traceSmooth(c, [[px - 28, 96], [px - 30, 84], [px - 12, 78], [px + 12, 78], [px + 30, 84], [px + 28, 96]], true), {
      fill: '#2c3a38',
      ink: PAL.ink,
      lw: 5.4,
      drop: { dx: 1.8, dy: 3, color: rgba(PAL.ink, 0.42) },
      inside: (c) => {
        c.strokeStyle = rgba(PAL.amberLight, 0.9);
        c.lineWidth = 3.2;
        c.lineCap = 'round';
        c.beginPath();
        c.moveTo(-20, 86);
        c.quadraticCurveTo(0, 81, 20, 86);
        c.stroke();
      },
    });
    shape(ctx, (c) => traceBlob(c, px, 74, 7, 6, 3, 0.1, 8), { fill: PAL.brass, ink: PAL.ink, lw: 3.4 });
    lampHalo(ctx, px, 118, 64, PAL.gold, 0.62);
    if (isRight) {
      // lit guard window
      shape(ctx, (c) => traceRound(c, px - 18, 204, 36, 44, 5), {
        fill: '#f2b33d',
        ink: PAL.ink,
        lw: 5,
        drop: { dx: 1.6, dy: 2.8, color: rgba(PAL.ink, 0.42) },
        inside: (c) => {
          const g = linear(c, 0, 0, 36, 44, [
            [0, rgba('#fff3c0', 0.95)],
            [0.55, rgba('#ffd166', 0.8)],
            [1, rgba('#c8781e', 0.9)],
          ]);
          c.fillStyle = g;
          c.fillRect(0, 0, 36, 44);
          c.fillStyle = 'rgba(40,32,20,0.85)';
          c.fillRect(16.4, 0, 3.2, 44);
          c.fillRect(0, 20.4, 36, 3.2);
          c.fillStyle = rgba('#5a3f26', 0.92);
          c.beginPath();
          c.ellipse(11, 32, 7, 9, 0, 0, Math.PI * 2);
          c.fill();
        },
      });
      lampHalo(ctx, px, 226, 46, PAL.gold, 0.5);
      // plaque
      shape(ctx, (c) => traceRound(c, px - 20, 262, 40, 15, 3), { fill: '#c99a45', ink: PAL.ink, lw: 3 });
      tracked(ctx, 'SECURITY', px, 270, 0.8, '700 7px Georgia, serif', '#1b1c14');
      // antenna mast
      shape(ctx, (c) => traceTube(c, [[px + 20, 80], [px + 26, 40], [px + 24, 12]], [3.6, 2.8, 2], 6), { fill: '#2c3a38', ink: PAL.ink, lw: 3.4 });
      shape(ctx, (c) => traceBlob(c, px + 24, 10, 4.4, 4.4, 3, 0.1, 8), { fill: PAL.amber, ink: PAL.ink, lw: 2.6 });
      sparkle(ctx, px + 24, 10, 5, PAL.gold, 0.9);
    } else {
      // left pylon plaque
      shape(ctx, (c) => traceRound(c, px - 24, 242, 48, 18, 3), { fill: '#1c3835', ink: PAL.ink, lw: 3.4 });
      tracked(ctx, 'NUBLAR', px, 251.6, 1.4, '700 10px Georgia, serif', '#f4e9cf');
    }
  }

  // ---- arch beam across the top ----
  const beamPts: Pt[] = [[104, 166], [156, 128], [226, 106], [280, 100], [334, 106], [404, 128], [456, 166]];
  const beamRad = [12, 13, 14, 15, 14, 13, 12];
  shape(ctx, (c) => traceTube(c, beamPts, beamRad, 10), {
    fill: '#33443f',
    ink: PAL.ink,
    lw: 7,
    drop: { dx: 3, dy: 5, color: rgba(PAL.ink, 0.45) },
    inside: (c) => {
      c.strokeStyle = rgba('#8fa39d', 0.95);
      c.lineWidth = 5;
      c.lineCap = 'round';
      traceLine(c, [[112, 158], [160, 121], [228, 99], [280, 93], [332, 99], [400, 121], [448, 158]]);
      c.stroke();
      c.strokeStyle = rgba(PAL.amber, 0.8);
      c.lineWidth = 3;
      traceLine(c, [[118, 152], [164, 116], [230, 96], [280, 90], [330, 96], [396, 116], [442, 152]]);
      c.stroke();
      // rivets along the arch
      for (let i = 0; i < 9; i += 1) {
        const t = i / 8;
        const bx = 120 + t * 320;
        const by = 164 - Math.sin(t * Math.PI) * 62;
        rivet(c, bx, by, 2.6);
      }
      // hazard bands at the ends
      c.save();
      c.beginPath();
      c.rect(100, 146, 34, 30);
      c.clip();
      c.fillStyle = '#e8c34a';
      c.fillRect(100, 146, 34, 30);
      c.fillStyle = '#1b1c14';
      for (let sx = 92; sx < 140; sx += 14) {
        c.beginPath();
        c.moveTo(sx, 178);
        c.lineTo(sx + 7, 178);
        c.lineTo(sx + 21, 146);
        c.lineTo(sx + 14, 146);
        c.closePath();
        c.fill();
      }
      c.restore();
      c.save();
      c.beginPath();
      c.rect(426, 146, 34, 30);
      c.clip();
      c.fillStyle = '#e8c34a';
      c.fillRect(426, 146, 34, 30);
      c.fillStyle = '#1b1c14';
      for (let sx = 418; sx < 466; sx += 14) {
        c.beginPath();
        c.moveTo(sx, 178);
        c.lineTo(sx + 7, 178);
        c.lineTo(sx + 21, 146);
        c.lineTo(sx + 14, 146);
        c.closePath();
        c.fill();
      }
      c.restore();
    },
  });

  // ---- hanging sign board ----
  for (const cx of [196, 364]) {
    wire(ctx, [[cx, 112], [cx - 2, 134]], '#c9b78d', 3.4);
    wire(ctx, [[cx + 10, 112], [cx + 10, 134]], '#c9b78d', 3.4);
  }
  shape(ctx, (c) => traceRound(c, 156, 130, 248, 76, 10), {
    fill: '#16322f',
    ink: PAL.ink,
    lw: 7,
    drop: { dx: 3, dy: 5, color: rgba(PAL.ink, 0.46) },
    inside: (c) => {
      // amber outer keyline
      c.strokeStyle = '#f2b33d';
      c.lineWidth = 5;
      c.beginPath();
      c.roundRect(7, 7, 234, 62, 7);
      c.stroke();
      c.strokeStyle = rgba('#fff3c0', 0.8);
      c.lineWidth = 2;
      c.beginPath();
      c.roundRect(11, 11, 226, 54, 5);
      c.stroke();
      // subtle wood grain
      c.globalAlpha = 0.35;
      c.fillStyle = halftone(c, PAL.ink, 8, 1.6, 0.35);
      c.fillRect(0, 0, 248, 76);
      c.globalAlpha = 1;
      // corner rivets
      for (const [bx, by] of [[14, 14], [234, 14], [14, 62], [234, 62]] as const) bolt(c, bx, by, 3);
      // dino-eye emblem left and right (original mark)
      for (const ex of [40, 208]) {
        shape(c, (p) => traceSmooth(p, [[ex - 14, 0], [ex - 5, -10], [ex + 9, -9], [ex + 16, -1], [ex + 8, 8], [ex - 6, 8]], true), {
          fill: '#f2b33d',
          ink: PAL.ink,
          lw: 3,
          inside: (p) => {
            p.fillStyle = '#16322f';
            p.beginPath();
            p.ellipse(ex + 1, -1, 4.6, 5, 0, 0, Math.PI * 2);
            p.fill();
            p.fillStyle = '#ffd166';
            p.beginPath();
            p.ellipse(ex + 1, -1, 2, 4.4, 0, 0, Math.PI * 2);
            p.fill();
            p.fillStyle = '#16322f';
            p.beginPath();
            p.ellipse(ex + 1, -1, 0.8, 3.4, 0, 0, Math.PI * 2);
            p.fill();
          },
        });
      }
      // rust streaks at the bottom
      c.fillStyle = rgba('#a4552f', 0.55);
      c.beginPath();
      c.ellipse(174, 70, 10, 9, 0.2, 0, Math.PI * 2);
      c.fill();
      c.beginPath();
      c.ellipse(386, 71, 9, 8, -0.2, 0, Math.PI * 2);
      c.fill();
      // wet sheen
      c.strokeStyle = rgba(PAL.tealWet, 0.55);
      c.lineWidth = 4;
      c.beginPath();
      c.moveTo(170, 16);
      c.lineTo(240, 14);
      c.stroke();
    },
  });
  tracked(ctx, 'NUBLAR', 280, 161, 12, '700 42px Georgia, "Times New Roman", serif', '#ffd166', { stroke: '#07110d', lw: 7 });
  tracked(ctx, 'NUBLAR', 280, 158.6, 12, '700 42px Georgia, "Times New Roman", serif', '#fff3c0');
  tracked(ctx, '围栏区 · FENCE SECTOR', 280, 190, 4, '700 15px "Songti SC", "STSong", "Noto Serif CJK SC", serif', '#f4e9cf', { stroke: '#07110d', lw: 3.6 });

  // ---- hanging lanterns on either side ----
  for (const lx of [128, 432]) {
    shape(ctx, (c) => traceTube(c, [[lx, 150], [lx, 180]], [3, 2.6], 4), { fill: '#2c3436', ink: PAL.ink, lw: 3 });
    shape(ctx, (c) => traceRound(c, lx - 12, 178, 24, 30, 6), {
      fill: '#3a4749',
      ink: PAL.ink,
      lw: 4.4,
      inside: (c) => {
        c.fillStyle = '#ffd166';
        c.beginPath();
        c.roundRect(4, 5, 16, 20, 5);
        c.fill();
        const g = linear(c, 4, 5, 20, 25, [
          [0, rgba('#fff6d0', 0.95)],
          [0.6, rgba('#ffd166', 0.7)],
          [1, rgba('#c8781e', 0.8)],
        ]);
        c.fillStyle = g;
        c.beginPath();
        c.roundRect(4, 5, 16, 20, 5);
        c.fill();
        c.fillStyle = rgba(PAL.ink, 0.9);
        c.fillRect(11.4, 4, 2.4, 22);
        c.fillRect(4, 14.4, 16, 2.2);
      },
    });
    shape(ctx, (c) => traceRound(c, lx - 11, 176, 22, 7, 3), { fill: '#2c3436', ink: PAL.ink, lw: 3.4 });
    lampHalo(ctx, lx, 194, 42, PAL.gold, 0.6);
  }

  // ---- sliding mesh gate (left panel closed, right panel pushed back) ----
  const gateY0 = 200;
  const gateY1 = 376;
  // left panel
  ctx.save();
  ctx.beginPath();
  ctx.rect(154, gateY0, 146, gateY1 - gateY0);
  ctx.clip();
  drawFenceMesh(ctx, 152, gateY0, 302, gateY1, { sag: 2, seed: 21 });
  ctx.restore();
  shape(ctx, (c) => traceRound(c, 152, gateY0, 150, gateY1 - gateY0, 6), { fill: null, ink: PAL.ink, lw: 6.4 });
  // gate frame bars
  shape(ctx, (c) => traceRound(c, 148, gateY0 - 4, 158, 14, 5), {
    fill: '#4a5c58',
    ink: PAL.ink,
    lw: 4.8,
    inside: (c) => {
      c.fillStyle = rgba('#d4ded8', 0.9);
      c.fillRect(4, 2, 150, 3.4);
      c.fillStyle = rgba('#1c2725', 0.85);
      c.fillRect(4, 9.4, 150, 2.6);
    },
  });
  shape(ctx, (c) => traceRound(c, 148, gateY1 - 8, 158, 14, 5), {
    fill: '#4a5c58',
    ink: PAL.ink,
    lw: 4.8,
    inside: (c) => {
      c.fillStyle = rgba('#d4ded8', 0.85);
      c.fillRect(4, 2, 150, 3.2);
      c.fillStyle = rgba('#1c2725', 0.85);
      c.fillRect(4, 9.4, 150, 2.6);
    },
  });
  // vertical centre mullion
  shape(ctx, (c) => traceRound(c, 222, gateY0 + 6, 10, gateY1 - gateY0 - 12, 4), {
    fill: '#3a4c49',
    ink: PAL.ink,
    lw: 4.4,
    inside: (c) => {
      c.fillStyle = rgba('#8fa39d', 0.85);
      c.fillRect(2, 4, 2.8, gateY1 - gateY0 - 22);
    },
  });
  // gate hazard strip + warning plate
  hazardBand(ctx, 160, 346, 134, 18);
  ctx.save();
  ctx.strokeStyle = PAL.ink;
  ctx.lineWidth = 3.6;
  ctx.strokeRect(160, 346, 134, 18);
  ctx.restore();
  shape(ctx, (c) => traceRound(c, 176, 236, 96, 40, 5), {
    fill: '#e8c34a',
    ink: PAL.ink,
    lw: 4.4,
    drop: { dx: 1.6, dy: 2.6, color: rgba(PAL.ink, 0.42) },
    inside: (c) => {
      c.fillStyle = '#1a1c14';
      c.beginPath();
      c.moveTo(22, 6);
      c.lineTo(36, 28);
      c.lineTo(8, 28);
      c.closePath();
      c.fill();
      c.fillStyle = PAL.gold;
      c.beginPath();
      c.moveTo(23, 11);
      c.lineTo(28, 21);
      c.lineTo(23, 20);
      c.lineTo(25, 27);
      c.lineTo(17, 18);
      c.lineTo(23, 19);
      c.closePath();
      c.fill();
      c.fillStyle = '#1a1c14';
      c.fillRect(42, 12, 46, 5);
      c.fillRect(42, 22, 34, 4);
    },
  });
  // right gate panel slid behind the right pylon
  ctx.save();
  ctx.beginPath();
  ctx.rect(392, gateY0, 44, gateY1 - gateY0);
  ctx.clip();
  drawFenceMesh(ctx, 388, gateY0, 438, gateY1, { sag: 2, seed: 29 });
  ctx.restore();
  shape(ctx, (c) => traceRound(c, 390, gateY0, 46, gateY1 - gateY0, 5), { fill: null, ink: PAL.ink, lw: 5.4 });

  // amber warning lamp on the left gate
  shape(ctx, (c) => traceRound(c, 150, 222, 20, 16, 5), {
    fill: '#3a4749',
    ink: PAL.ink,
    lw: 3.8,
    inside: (c) => {
      c.fillStyle = PAL.amber;
      c.beginPath();
      c.roundRect(3, 3, 14, 10, 4);
      c.fill();
    },
  });
  lampHalo(ctx, 160, 230, 30, PAL.gold, 0.55);

  // ---- foreground: puddle reflections, grass, wiring ----
  for (const [px2, py2, rx, ry] of [[210, 398, 52, 9], [360, 402, 64, 10], [486, 396, 40, 8]] as const) {
    shape(ctx, (c) => traceBlob(c, px2, py2, rx, ry, px2, 0.16, 12), { fill: '#102a2b', ink: rgba(PAL.ink, 0.55), lw: 2.4 });
    ctx.save();
    ctx.fillStyle = rgba(PAL.amber, 0.55);
    ctx.beginPath();
    ctx.ellipse(px2 + rx * 0.2, py2, rx * 0.3, ry * 0.34, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = rgba(PAL.tealWet, 0.6);
    ctx.beginPath();
    ctx.ellipse(px2 - rx * 0.24, py2 - 1, rx * 0.34, ry * 0.26, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  grassClump(ctx, 68, 394, 34, 10, 26, 5);
  grassClump(ctx, 494, 394, 32, 10, 24, 8);
  grassClump(ctx, 140, 398, 20, 6, 18, 11);
  grassClump(ctx, 424, 398, 20, 6, 18, 14);
  for (let i = 0; i < 4; i += 1) leafSprig(ctx, 480 + i * 4, 360, -1.9 + i * 0.3, 26, i % 2 ? '#4f8a60' : '#3d6b4a', PAL.ink, 3.4, 0.42);
  for (const [sx, sy] of [[138, 100], [430, 92], [242, 118], [330, 112]] as const) sparkle(ctx, sx, sy, 4.6, PAL.gold, 0.85);
  for (const [gx, gy] of [[282, 206], [200, 170], [384, 214]] as const) sparkle(ctx, gx, gy, 3.2, PAL.white, 0.55);
}

function traceLine(c: CanvasRenderingContext2D, pts: Pt[]): void {
  c.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i += 1) c.lineTo(pts[i][0], pts[i][1]);
}

function drawLampPost(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  softShadow(ctx, 70, 302, 44, 11, 0.44);
  // ornate base
  shape(ctx, (c) => traceSmooth(c, [[46, 300], [50, 282], [58, 272], [82, 272], [90, 282], [94, 300]], true), {
    fill: '#2f403a',
    ink: PAL.ink,
    lw: 5.4,
    drop: { dx: 2.2, dy: 3.6, color: rgba(PAL.ink, 0.42) },
    inside: (c) => {
      c.fillStyle = rgba('#7f928d', 0.85);
      c.beginPath();
      c.ellipse(64, 280, 12, 4, -0.1, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = rgba(PAL.amber, 0.7);
      c.fillRect(62, 286, 16, 4);
      c.strokeStyle = rgba(PAL.ink, 0.85);
      c.lineWidth = 2.4;
      c.beginPath();
      c.moveTo(54, 292);
      c.lineTo(86, 292);
      c.stroke();
    },
  });
  // fluted post
  shape(ctx, (c) => traceRound(c, 58, 108, 20, 170, 7), {
    fill: '#33443f',
    ink: PAL.ink,
    lw: 5.6,
    drop: { dx: 2, dy: 3.4, color: rgba(PAL.ink, 0.42) },
    inside: (c) => {
      c.fillStyle = rgba('#8fa39d', 0.95);
      c.fillRect(4, 8, 5.4, 156);
      c.fillStyle = rgba('#0d1513', 0.85);
      c.fillRect(14.4, 8, 3.6, 158);
      c.fillStyle = rgba(PAL.amber, 0.75);
      c.fillRect(4, 116, 5.4, 26);
      // rings
      c.fillStyle = '#4a5c58';
      c.fillRect(0, 34, 20, 8);
      c.fillStyle = '#1c2725';
      c.fillRect(0, 39, 20, 3);
      c.fillStyle = rgba(PAL.tealWet, 0.65);
      c.fillRect(6, 60, 2.6, 46);
      // rust
      c.fillStyle = rgba('#a4552f', 0.7);
      c.beginPath();
      c.ellipse(12, 90, 4.4, 12, 0, 0, Math.PI * 2);
      c.fill();
    },
  });
  // decorative collar under the arm
  shape(ctx, (c) => traceRound(c, 52, 104, 32, 12, 4), { fill: '#4a5c58', ink: PAL.ink, lw: 4.4 });
  // curved arm
  const armPts: Pt[] = [[68, 108], [68, 78], [80, 60], [98, 58], [106, 68]];
  shape(ctx, (c) => traceTube(c, armPts, [7.4, 6.8, 6.2, 5.8, 5.4], 9), {
    fill: '#33443f',
    ink: PAL.ink,
    lw: 5,
    drop: { dx: 1.8, dy: 3, color: rgba(PAL.ink, 0.42) },
    inside: (c) => {
      c.strokeStyle = rgba('#8fa39d', 0.95);
      c.lineWidth = 3.4;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(64, 102);
      c.quadraticCurveTo(62, 72, 80, 56);
      c.quadraticCurveTo(94, 48, 104, 60);
      c.stroke();
      c.strokeStyle = rgba(PAL.amber, 0.85);
      c.lineWidth = 2.4;
      c.beginPath();
      c.moveTo(72, 100);
      c.quadraticCurveTo(70, 74, 84, 62);
      c.stroke();
    },
  });
  // scroll bracket
  shape(ctx, (c) => traceSmooth(c, [[84, 60], [92, 48], [104, 50], [108, 62], [100, 68], [96, 58], [90, 62]], true), { fill: '#4a5c58', ink: PAL.ink, lw: 4.4 });
  // hanging lantern
  shape(ctx, (c) => traceTube(c, [[104, 66], [102, 82]], [3, 2.6], 4), { fill: '#2c3436', ink: PAL.ink, lw: 3.2 });
  shape(ctx, (c) => traceSmooth(c, [[84, 84], [102, 78], [120, 84], [118, 92], [86, 92]], true), {
    fill: '#2c3a38',
    ink: PAL.ink,
    lw: 4.8,
    drop: { dx: 1.8, dy: 3, color: rgba(PAL.ink, 0.42) },
    inside: (c) => {
      c.strokeStyle = rgba(PAL.amberLight, 0.95);
      c.lineWidth = 3;
      c.beginPath();
      c.moveTo(88, 86);
      c.quadraticCurveTo(102, 81, 116, 86);
      c.stroke();
    },
  });
  // glass
  shape(ctx, (c) => traceSmooth(c, [[86, 92], [118, 92], [114, 124], [102, 132], [90, 124]], true), {
    fill: '#ffd166',
    ink: PAL.ink,
    lw: 4.8,
    inside: (c) => {
      const g = linear(c, 86, 92, 118, 128, [
        [0, rgba('#fff8d8', 1)],
        [0.42, rgba('#ffe08a', 0.95)],
        [0.78, rgba('#f2b33d', 0.95)],
        [1, rgba('#c8781e', 0.95)],
      ]);
      c.fillStyle = g;
      c.fillRect(0, 0, 140, 140);
      // filament / core glow
      c.fillStyle = rgba(PAL.white, 0.95);
      c.beginPath();
      c.ellipse(102, 108, 7, 10, 0, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = rgba(PAL.ink, 0.9);
      c.lineWidth = 3;
      c.beginPath();
      c.moveTo(96, 92);
      c.quadraticCurveTo(101, 104, 102, 126);
      c.stroke();
      c.beginPath();
      c.moveTo(108, 92);
      c.quadraticCurveTo(104, 104, 103, 126);
      c.stroke();
      c.fillStyle = rgba(PAL.white, 0.85);
      c.beginPath();
      c.ellipse(93, 102, 3.4, 7, 0.2, 0, Math.PI * 2);
      c.fill();
    },
  });
  // lantern cage ribs + bottom finial
  strokeLine(ctx, [[88, 94], [90, 124]], { color: rgba(PAL.ink, 0.85), lw: 3 });
  strokeLine(ctx, [[116, 94], [114, 124]], { color: rgba(PAL.ink, 0.85), lw: 3 });
  shape(ctx, (c) => traceBlob(c, 102, 134, 7, 6, 3, 0.1, 8), { fill: '#2c3a38', ink: PAL.ink, lw: 3.8 });
  shape(ctx, (c) => traceBlob(c, 102, 138, 3.4, 4, 4, 0.1, 7), { fill: PAL.brass, ink: PAL.ink, lw: 2.6 });
  // glow + rain halo
  lampHalo(ctx, 102, 108, 32, PAL.gold, 0.72);
  // rain streaks catching the light
  for (const [rx, ry, rl] of [[86, 60, 22], [116, 48, 26], [98, 70, 16], [124, 84, 18]] as const) {
    strokeLine(ctx, [[rx, ry], [rx - 4, ry + rl]], { color: rgba(PAL.gold, 0.72), lw: 2.4, smooth: false });
  }
  // base grass
  grassClump(ctx, 48, 306, 18, 6, 20, 3);
  grassClump(ctx, 92, 306, 18, 6, 18, 6);
  sparkle(ctx, 102, 74, 4.4, PAL.gold, 0.9);
  sparkle(ctx, 80, 136, 3.4, PAL.white, 0.7);
}

/* end of part 1 (more props appended below) */

/* ================================================================== */
/* PARK EXTERIOR — crates, barrels, vehicles, structures, dock          */
/* ================================================================== */

function drawCrate(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  softShadow(ctx, 70, 122, 62, 13, 0.44);
  const wood = { top: '#c99a5e', front: '#a87a48', side: '#7c5630', deep: '#4a3018' };
  // right side face
  shape(ctx, (c) => tracePoly(c, [[100, 56], [122, 38], [122, 102], [100, 122]], true), {
    fill: wood.side,
    ink: PAL.ink,
    lw: 5.2,
    inside: (c) => {
      c.strokeStyle = rgba(wood.deep, 0.9);
      c.lineWidth = 3;
      for (let i = 0; i < 4; i += 1) {
        c.beginPath();
        c.moveTo(102, 66 + i * 13);
        c.lineTo(120, 52 + i * 12);
        c.stroke();
      }
      c.fillStyle = rgba(PAL.ink, 0.35);
      c.beginPath();
      c.moveTo(100, 100);
      c.lineTo(122, 82);
      c.lineTo(122, 102);
      c.lineTo(100, 122);
      c.closePath();
      c.fill();
      c.strokeStyle = rgba(PAL.amber, 0.6);
      c.lineWidth = 2.6;
      c.beginPath();
      c.moveTo(120, 42);
      c.lineTo(120, 98);
      c.stroke();
    },
  });
  // front face
  shape(ctx, (c) => tracePoly(c, [[26, 56], [100, 56], [100, 122], [26, 122]], true), {
    fill: wood.front,
    ink: PAL.ink,
    lw: 5.6,
    drop: { dx: -1.6, dy: 3, color: rgba(PAL.ink, 0.36) },
    inside: (c) => {
      // horizontal slats
      c.strokeStyle = rgba(wood.deep, 0.95);
      c.lineWidth = 3.2;
      for (let i = 1; i < 4; i += 1) {
        c.beginPath();
        c.moveTo(28, 56 + i * 16.4);
        c.lineTo(99, 56 + i * 16.4);
        c.stroke();
      }
      c.strokeStyle = rgba('#e0b478', 0.85);
      c.lineWidth = 2.4;
      for (let i = 0; i < 4; i += 1) {
        c.beginPath();
        c.moveTo(30, 60 + i * 16.4);
        c.lineTo(98, 60 + i * 16.4);
        c.stroke();
      }
      // corner battens
      c.fillStyle = wood.side;
      c.fillRect(26, 56, 10, 66);
      c.fillRect(90, 56, 10, 66);
      c.strokeStyle = PAL.ink;
      c.lineWidth = 3.2;
      c.strokeRect(26, 56, 10, 66);
      c.strokeRect(90, 56, 10, 66);
      // nails
      for (const ny of [64, 84, 104]) {
        rivet(c, 31, ny, 2.2);
        rivet(c, 95, ny, 2.2);
      }
      // stencil: dino footprint + NUBLAR
      c.save();
      c.globalAlpha = 0.88;
      c.fillStyle = '#f2b33d';
      c.beginPath();
      c.ellipse(52, 82, 9, 7, -0.2, 0, Math.PI * 2);
      c.fill();
      for (const [tx, ty, a] of [[42, 75, -0.5], [49, 70, -0.1], [58, 70, 0.25], [65, 76, 0.6]] as const) {
        c.beginPath();
        c.ellipse(tx, ty, 5, 2.6, a, 0, Math.PI * 2);
        c.fill();
      }
      c.restore();
      tracked(c, 'NUBLAR', 71, 102, 1.6, '700 10px Georgia, serif', rgba('#f2b33d', 0.92));
      c.fillStyle = rgba('#f2b33d', 0.85);
      c.fillRect(44, 112, 46, 2.4);
      // wear + wet
      c.fillStyle = rgba(PAL.ink, 0.35);
      c.beginPath();
      c.ellipse(84, 116, 14, 8, 0.2, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = rgba(PAL.tealWet, 0.7);
      c.lineWidth = 3;
      c.beginPath();
      c.moveTo(32, 62);
      c.lineTo(84, 60);
      c.stroke();
    },
  });
  // top face
  shape(ctx, (c) => tracePoly(c, [[26, 56], [48, 38], [122, 38], [100, 56]], true), {
    fill: wood.top,
    ink: PAL.ink,
    lw: 5.6,
    inside: (c) => {
      c.strokeStyle = rgba(wood.deep, 0.9);
      c.lineWidth = 2.8;
      for (let i = 1; i < 4; i += 1) {
        c.beginPath();
        c.moveTo(26 + i * 13, 56 - i * 1.2);
        c.lineTo(48 + i * 13, 38 - i * 1.2);
        c.stroke();
      }
      c.strokeStyle = rgba('#f6d8a0', 0.9);
      c.lineWidth = 3.4;
      c.beginPath();
      c.moveTo(38, 46);
      c.lineTo(106, 44);
      c.stroke();
      // amber warning stencil
      c.fillStyle = rgba('#f2b33d', 0.9);
      c.beginPath();
      c.moveTo(70, 46);
      c.lineTo(78, 43);
      c.lineTo(86, 46);
      c.lineTo(78, 50);
      c.closePath();
      c.fill();
      c.fillStyle = rgba(PAL.ink, 0.85);
      c.beginPath();
      c.arc(78, 46.4, 2.2, 0, Math.PI * 2);
      c.fill();
    },
  });
  grassClump(ctx, 24, 128, 16, 5, 16, 4);
  grassClump(ctx, 116, 126, 14, 4, 14, 7);
  sparkle(ctx, 46, 42, 3.2, PAL.gold, 0.7);
}

function drawBarrel(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  softShadow(ctx, 58, 136, 44, 11, 0.44);
  // body
  shape(
    ctx,
    (c) => traceSmooth(c, [[28, 48], [24, 74], [25, 104], [30, 130], [86, 130], [91, 104], [92, 74], [88, 48]], true),
    {
      fill: '#4b5c59',
      ink: PAL.ink,
      lw: 5.8,
      drop: { dx: 2.6, dy: 4.4, color: rgba(PAL.ink, 0.44) },
      inside: (c) => {
        // cylindrical shading
        const g = linear(c, 24, 0, 92, 0, [
          [0, rgba('#0d1513', 0.85)],
          [0.2, rgba('#0d1513', 0.2)],
          [0.42, rgba('#d4ded8', 0.85)],
          [0.58, rgba('#8a9996', 0.3)],
          [0.85, rgba('#0d1513', 0.75)],
          [1, rgba('#0d1513', 0.95)],
        ]);
        c.fillStyle = g;
        c.fillRect(20, 46, 76, 88);
        // hazard band
        c.save();
        c.beginPath();
        c.rect(24, 82, 68, 20);
        c.clip();
        hazardBand(c, 20, 82, 80, 20, '#e8c34a', '#1b1c14', 10);
        c.restore();
        c.strokeStyle = rgba(PAL.ink, 0.9);
        c.lineWidth = 3.2;
        c.beginPath();
        c.moveTo(25, 82);
        c.lineTo(91, 82);
        c.moveTo(25, 102);
        c.lineTo(91, 102);
        c.stroke();
        // rust patches + label
        c.fillStyle = rgba('#a4552f', 0.85);
        c.beginPath();
        c.ellipse(74, 116, 9, 12, 0.2, 0, Math.PI * 2);
        c.fill();
        c.beginPath();
        c.ellipse(38, 64, 6, 8, -0.2, 0, Math.PI * 2);
        c.fill();
        c.fillStyle = '#f4e9cf';
        c.beginPath();
        c.roundRect(38, 56, 26, 16, 2.4);
        c.fill();
        c.strokeStyle = PAL.ink;
        c.lineWidth = 2.2;
        c.stroke();
        c.fillStyle = '#1b1c14';
        c.beginPath();
        c.moveTo(48, 59);
        c.lineTo(54, 64);
        c.lineTo(48, 63);
        c.lineTo(51, 69);
        c.lineTo(43, 63);
        c.lineTo(48, 64);
        c.closePath();
        c.fill();
        c.fillRect(43, 67.4, 14, 2);
        // wet highlight
        c.strokeStyle = rgba(PAL.tealWet, 0.8);
        c.lineWidth = 3.4;
        c.lineCap = 'round';
        c.beginPath();
        c.moveTo(36, 52);
        c.quadraticCurveTo(33, 72, 35, 96);
        c.stroke();
        c.strokeStyle = rgba(PAL.white, 0.8);
        c.lineWidth = 2.2;
        c.beginPath();
        c.moveTo(39, 54);
        c.quadraticCurveTo(36, 68, 37, 80);
        c.stroke();
      },
    },
  );
  // rolling hoops
  for (const by of [64, 112]) {
    shape(ctx, (c) => traceRound(c, 23, by, 70, 10, 5), {
      fill: '#2c3a38',
      ink: PAL.ink,
      lw: 4,
      inside: (c) => {
        c.fillStyle = rgba('#8fa39d', 0.9);
        c.fillRect(4, 2, 30, 2.6);
        c.fillStyle = rgba(PAL.amber, 0.8);
        c.fillRect(36, 2, 18, 2.2);
      },
    });
  }
  // top ellipse
  shape(ctx, (c) => traceBlob(c, 58, 48, 31, 11, 5, 0.04, 14), {
    fill: '#68797a',
    ink: PAL.ink,
    lw: 5.4,
    inside: (c) => {
      c.fillStyle = '#3d4c49';
      c.beginPath();
      c.ellipse(58, 48, 24, 7.6, 0, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = rgba('#d4ded8', 0.9);
      c.lineWidth = 3;
      c.beginPath();
      c.ellipse(58, 47, 26, 8.4, 0, 3.3, 5.9);
      c.stroke();
      c.fillStyle = rgba(PAL.tealWet, 0.75);
      c.beginPath();
      c.ellipse(46, 44, 10, 2.8, -0.2, 0, Math.PI * 2);
      c.fill();
      // bung + cap
      shape(c, (p) => traceBlob(p, 72, 46, 6.4, 4.4, 3, 0.08, 8), { fill: PAL.brass, ink: PAL.ink, lw: 3 });
      shape(c, (p) => traceBlob(p, 42, 50, 4.6, 3.2, 4, 0.08, 8), { fill: '#2c3436', ink: PAL.ink, lw: 2.6 });
    },
  });
  grassClump(ctx, 26, 138, 18, 6, 18, 4);
  grassClump(ctx, 92, 138, 16, 5, 16, 8);
  sparkle(ctx, 48, 38, 3.4, PAL.gold, 0.72);
}

function drawJeepWreck(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  softShadow(ctx, 164, 184, 134, 16, 0.48);
  // rain puddle under the wreck
  shape(ctx, (c) => traceBlob(c, 156, 186, 128, 11, 4, 0.16, 12), { fill: '#122a2b', ink: rgba(PAL.ink, 0.5), lw: 2.6 });
  ctx.save();
  ctx.fillStyle = rgba(PAL.amber, 0.4);
  ctx.beginPath();
  ctx.ellipse(258, 188, 34, 4.4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = rgba(PAL.tealWet, 0.45);
  ctx.beginPath();
  ctx.ellipse(100, 188, 42, 4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // ---- wheels ----
  const wheel = (cx: number, cy: number, rx: number, ry: number, flat: boolean) => {
    shape(ctx, (c) => traceBlob(c, cx, cy, rx, ry, cx, 0.06, 14), {
      fill: '#1c1f1e',
      ink: PAL.ink,
      lw: 6,
      drop: { dx: 2.4, dy: 4, color: rgba(PAL.ink, 0.45) },
      inside: (c) => {
        // tread notches
        c.strokeStyle = rgba('#3d4c49', 0.95);
        c.lineWidth = 3;
        for (let i = 0; i < 9; i += 1) {
          const a = (i / 9) * Math.PI * 2;
          c.beginPath();
          c.moveTo(cx + Math.cos(a) * rx * 0.86, cy + Math.sin(a) * ry * 0.86);
          c.lineTo(cx + Math.cos(a) * rx * 0.98, cy + Math.sin(a) * ry * 0.98);
          c.stroke();
        }
        // hub
        c.fillStyle = '#5c6f6c';
        c.beginPath();
        c.ellipse(cx - 2, cy - 2, rx * 0.46, ry * 0.46, 0, 0, Math.PI * 2);
        c.fill();
        c.strokeStyle = PAL.ink;
        c.lineWidth = 3;
        c.stroke();
        c.fillStyle = '#d4ded8';
        c.beginPath();
        c.ellipse(cx - 4, cy - 5, rx * 0.2, ry * 0.18, -0.3, 0, Math.PI * 2);
        c.fill();
        c.fillStyle = '#3a4749';
        c.beginPath();
        c.arc(cx - 2, cy - 2, rx * 0.14, 0, Math.PI * 2);
        c.fill();
        for (let i = 0; i < 5; i += 1) {
          const a = (i / 5) * Math.PI * 2 + 0.3;
          rivet(c, cx - 2 + Math.cos(a) * rx * 0.32, cy - 2 + Math.sin(a) * ry * 0.32, 1.8);
        }
        if (flat) {
          c.fillStyle = rgba('#07110d', 0.75);
          c.beginPath();
          c.ellipse(cx, cy + ry * 0.66, rx * 0.86, ry * 0.24, 0, 0, Math.PI * 2);
          c.fill();
        }
      },
    });
  };
  wheel(88, 160, 27, 26, false);
  wheel(242, 170, 28, 20, true);

  // ---- body ----
  const bodyPts: Pt[] = [
    [44, 144], [40, 114], [54, 102], [102, 96], [130, 96], [142, 84], [176, 80], [198, 98],
    [226, 106], [266, 114], [294, 128], [298, 152], [284, 166], [254, 166], [226, 162], [196, 160],
    [160, 162], [120, 160], [88, 158], [54, 156], [40, 150],
  ];
  shape(ctx, (c) => traceSmooth(c, bodyPts, true), {
    fill: '#8f7c46',
    ink: PAL.ink,
    lw: 6.6,
    drop: { dx: 3, dy: 5, color: rgba(PAL.ink, 0.46) },
    inside: (c) => {
      // top highlight
      c.fillStyle = rgba('#d0ba7c', 0.95);
      c.beginPath();
      c.moveTo(56, 104);
      c.quadraticCurveTo(102, 96, 140, 92);
      c.quadraticCurveTo(178, 84, 200, 100);
      c.lineTo(232, 110);
      c.quadraticCurveTo(180, 100, 130, 104);
      c.quadraticCurveTo(90, 108, 58, 114);
      c.closePath();
      c.fill();
      // lower shade
      c.fillStyle = rgba('#4f4223', 0.9);
      c.beginPath();
      c.moveTo(44, 140);
      c.quadraticCurveTo(100, 152, 170, 152);
      c.quadraticCurveTo(240, 152, 292, 144);
      c.lineTo(294, 154);
      c.quadraticCurveTo(240, 168, 160, 162);
      c.quadraticCurveTo(90, 160, 42, 150);
      c.closePath();
      c.fill();
      // door seam + handle
      c.strokeStyle = rgba(PAL.ink, 0.85);
      c.lineWidth = 3.4;
      c.beginPath();
      c.moveTo(134, 102);
      c.quadraticCurveTo(128, 128, 134, 152);
      c.stroke();
      c.beginPath();
      c.moveTo(190, 104);
      c.quadraticCurveTo(188, 130, 196, 154);
      c.stroke();
      c.fillStyle = '#2c3a38';
      c.beginPath();
      c.roundRect(150, 120, 16, 6, 3);
      c.fill();
      c.strokeStyle = PAL.ink;
      c.lineWidth = 2.2;
      c.stroke();
      // rust patches & dents
      for (const [rx, ry, rr, rot] of [[186, 142, 14, 0.2], [70, 132, 12, -0.3], [268, 148, 10, 0.1], [116, 112, 8, 0.4]] as const) {
        c.fillStyle = rgba('#a4552f', 0.9);
        c.beginPath();
        c.ellipse(rx, ry, rr, rr * 0.62, rot, 0, Math.PI * 2);
        c.fill();
        c.strokeStyle = rgba(PAL.ink, 0.7);
        c.lineWidth = 2;
        c.stroke();
      }
      // side stencil
      c.fillStyle = rgba('#f4e9cf', 0.85);
      c.beginPath();
      c.arc(88, 118, 13, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = PAL.ink;
      c.lineWidth = 2.6;
      c.stroke();
      tracked(c, '09', 88, 119, 0.6, '700 14px Georgia, serif', '#1b1c14');
      tracked(c, 'NUBLAR', 84, 142, 1.4, '700 8px Georgia, serif', rgba('#f4e9cf', 0.8));
      // mud splatter
      c.fillStyle = rgba('#3a3120', 0.85);
      for (const [mx, my, mr] of [[60, 150, 8], [104, 156, 7], [210, 160, 9], [268, 160, 7], [240, 140, 6]] as const) {
        c.beginPath();
        c.ellipse(mx, my, mr, mr * 0.6, 0.2, 0, Math.PI * 2);
        c.fill();
      }
      // warm wet glints
      c.strokeStyle = rgba(PAL.amberLight, 0.85);
      c.lineWidth = 3.2;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(70, 104);
      c.quadraticCurveTo(100, 98, 130, 96);
      c.stroke();
      c.strokeStyle = rgba(PAL.tealWet, 0.75);
      c.lineWidth = 2.6;
      c.beginPath();
      c.moveTo(204, 104);
      c.quadraticCurveTo(238, 110, 266, 120);
      c.stroke();
    },
  });

  // ---- cabin / broken windshield ----
  shape(ctx, (c) => traceSmooth(c, [[132, 98], [150, 76], [178, 72], [200, 92], [204, 128], [190, 150], [134, 150]], true), {
    fill: '#182c2c',
    ink: PAL.ink,
    lw: 5.6,
    drop: { dx: 2, dy: 3.4, color: rgba(PAL.ink, 0.42) },
    inside: (c) => {
      // glass shards catching cold light
      c.fillStyle = rgba('#3f7f7a', 0.85);
      c.beginPath();
      c.moveTo(146, 88);
      c.lineTo(174, 78);
      c.lineTo(196, 94);
      c.lineTo(170, 102);
      c.closePath();
      c.fill();
      c.strokeStyle = rgba('#cfe8e0', 0.9);
      c.lineWidth = 2.4;
      c.beginPath();
      c.moveTo(150, 86);
      c.lineTo(166, 100);
      c.lineTo(190, 92);
      c.moveTo(166, 100);
      c.lineTo(178, 114);
      c.stroke();
      // steering wheel hint
      c.strokeStyle = rgba('#8fa39d', 0.85);
      c.lineWidth = 3.4;
      c.beginPath();
      c.ellipse(166, 126, 12, 7, -0.4, 0, Math.PI * 2);
      c.stroke();
      c.strokeStyle = rgba(PAL.ink, 0.9);
      c.lineWidth = 2.4;
      c.beginPath();
      c.moveTo(156, 124);
      c.lineTo(174, 132);
      c.stroke();
    },
  });
  // bent windshield frame
  shape(ctx, (c) => traceTube(c, [[134, 148], [132, 112], [142, 82], [164, 72], [184, 74], [200, 90], [204, 122]], [6, 5.6, 5.4, 5.4, 5.4, 5.4, 5.6], 8), {
    fill: '#556663',
    ink: PAL.ink,
    lw: 4.6,
    drop: { dx: 1.8, dy: 3, color: rgba(PAL.ink, 0.42) },
    inside: (c) => {
      c.strokeStyle = rgba('#d4ded8', 0.9);
      c.lineWidth = 2.6;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(136, 146);
      c.quadraticCurveTo(130, 104, 148, 78);
      c.quadraticCurveTo(170, 68, 196, 88);
      c.stroke();
    },
  });

  // ---- roll bar + roof rack with tarp + crate ----
  shape(ctx, (c) => traceTube(c, [[130, 98], [140, 68], [172, 62], [198, 72], [204, 98]], [6.4, 6.2, 6.2, 6, 6], 8), {
    fill: '#4a5c58',
    ink: PAL.ink,
    lw: 4.8,
    drop: { dx: 2, dy: 3.2, color: rgba(PAL.ink, 0.42) },
    inside: (c) => {
      c.strokeStyle = rgba('#d4ded8', 0.9);
      c.lineWidth = 2.8;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(134, 96);
      c.quadraticCurveTo(140, 66, 172, 60);
      c.quadraticCurveTo(192, 62, 202, 82);
      c.stroke();
      c.strokeStyle = rgba(PAL.amber, 0.75);
      c.lineWidth = 2.4;
      ctx.beginPath();
      c.moveTo(144, 66);
      c.quadraticCurveTo(168, 58, 190, 68);
      c.stroke();
    },
  });
  // roof rack
  shape(ctx, (c) => traceRound(c, 48, 88, 84, 10, 4), { fill: '#4a5c58', ink: PAL.ink, lw: 4.2 });
  for (const bx of [56, 78, 100, 120]) shape(ctx, (c) => traceTube(c, [[bx, 92], [bx, 102]], [3.4, 3], 4), { fill: '#4a5c58', ink: PAL.ink, lw: 3 });
  // rolled tarp
  shape(ctx, (c) => traceTube(c, [[58, 82], [96, 78]], [9.4, 9], 6), {
    fill: '#b8a67c',
    ink: PAL.ink,
    lw: 4.4,
    drop: { dx: 1.4, dy: 2.6, color: rgba(PAL.ink, 0.42) },
    inside: (c) => {
      c.strokeStyle = rgba('#7a6a48', 0.9);
      c.lineWidth = 2.6;
      c.beginPath();
      c.moveTo(64, 74);
      c.lineTo(96, 71);
      c.stroke();
      c.strokeStyle = rgba('#f6e6be', 0.9);
      c.lineWidth = 3;
      c.beginPath();
      c.moveTo(62, 78);
      c.lineTo(94, 75);
      c.stroke();
      c.strokeStyle = PAL.ink;
      c.lineWidth = 2.6;
      c.beginPath();
      c.moveTo(72, 72);
      c.lineTo(74, 88);
      c.moveTo(86, 70);
      c.lineTo(87, 86);
      c.stroke();
    },
  });
  // jerry can
  shape(ctx, (c) => traceRound(c, 102, 60, 18, 26, 4), {
    fill: '#6f7046',
    ink: PAL.ink,
    lw: 4.2,
    drop: { dx: 1.4, dy: 2.6, color: rgba(PAL.ink, 0.42) },
    inside: (c) => {
      c.fillStyle = rgba('#959564', 0.9);
      c.fillRect(3, 3, 4.4, 19);
      c.fillStyle = '#e8c34a';
      c.fillRect(2, 11, 14, 3.4);
      c.fillStyle = PAL.ink;
      c.fillRect(3, 6, 5, 2);
    },
  });

  // ---- open hood + engine ----
  shape(ctx, (c) => traceSmooth(c, [[210, 102], [250, 110], [288, 124], [286, 140], [250, 132], [214, 124]], true), {
    fill: '#4a3f24',
    ink: PAL.ink,
    lw: 4.8,
    inside: (c) => {
      c.fillStyle = rgba('#2c2616', 0.95);
      c.fillRect(0, 0, 320, 200);
      c.fillStyle = '#68797a';
      c.beginPath();
      c.roundRect(228, 114, 34, 14, 4);
      c.fill();
      c.strokeStyle = PAL.ink;
      c.lineWidth = 2.6;
      c.stroke();
      c.fillStyle = PAL.amber;
      c.beginPath();
      c.arc(238, 121, 3.4, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = '#a4552f';
      c.fillRect(246, 116, 10, 8);
    },
  });
  // bent hood lid
  shape(ctx, (c) => traceSmooth(c, [[214, 98], [252, 84], [292, 74], [304, 84], [288, 96], [244, 112], [224, 114]], true), {
    fill: '#a08a4c',
    ink: PAL.ink,
    lw: 5.6,
    drop: { dx: 2.4, dy: 4, color: rgba(PAL.ink, 0.44) },
    inside: (c) => {
      c.fillStyle = rgba('#6b5a2c', 0.92);
      c.beginPath();
      c.moveTo(226, 108);
      c.quadraticCurveTo(266, 96, 296, 86);
      c.lineTo(300, 92);
      c.quadraticCurveTo(266, 104, 228, 114);
      c.closePath();
      c.fill();
      c.strokeStyle = rgba('#e6cf90', 0.9);
      c.lineWidth = 3.2;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(226, 98);
      c.quadraticCurveTo(262, 86, 292, 78);
      c.stroke();
      c.fillStyle = rgba('#a4552f', 0.85);
      c.beginPath();
      c.ellipse(270, 92, 9, 5, 0.3, 0, Math.PI * 2);
      c.fill();
    },
  });
  // steam from the engine
  for (const [sx, sy, sr, a] of [[268, 78, 13, 0.34], [282, 62, 16, 0.28], [298, 46, 18, 0.2]] as const) {
    ctx.save();
    ctx.globalAlpha = a;
    shape(ctx, (c) => traceBlob(c, sx, sy, sr, sr * 0.8, sx, 0.24, 9), { fill: '#c9d6d0', ink: rgba(PAL.ink, 0.36), lw: 2.4 });
    ctx.restore();
  }
  // broken headlight (one ember still alive)
  shape(ctx, (c) => traceBlob(c, 288, 144, 10, 9, 4, 0.08, 10), {
    fill: '#3a4749',
    ink: PAL.ink,
    lw: 4.2,
    inside: (c) => {
      c.fillStyle = PAL.amber;
      c.beginPath();
      c.arc(0, 0, 6.4, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = PAL.white;
      c.beginPath();
      c.arc(-1.6, -1.6, 2.6, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = rgba(PAL.ink, 0.9);
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(-5, -4);
      c.lineTo(3, 3);
      c.moveTo(3, -5);
      c.lineTo(-3, 4);
      c.stroke();
    },
  });
  lampHalo(ctx, 288, 144, 28, PAL.gold, 0.5);
  // bent bumper
  shape(ctx, (c) => traceTube(c, [[284, 158], [304, 168], [300, 180], [280, 178]], [6, 5.6, 5.4, 5.2], 7), {
    fill: '#68797a',
    ink: PAL.ink,
    lw: 4.4,
    drop: { dx: 1.8, dy: 3, color: rgba(PAL.ink, 0.42) },
    inside: (c) => {
      c.strokeStyle = rgba('#e8efe9', 0.9);
      c.lineWidth = 2.6;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(286, 155);
      c.quadraticCurveTo(304, 164, 300, 176);
      c.stroke();
    },
  });
  // vines & grass reclaiming the wreck
  for (let i = 0; i < 4; i += 1) leafSprig(ctx, 56 + i * 8, 154, -2.2 + i * 0.4, 26, i % 2 ? '#4f8a60' : '#3d6b4a', PAL.ink, 3.4, 0.42);
  leafSprig(ctx, 292, 170, 0.4, 24, '#4f8a60', PAL.ink, 3.2, 0.42);
  leafSprig(ctx, 304, 164, 1.0, 20, '#3d6b4a', PAL.ink, 3.2, 0.42);
  grassClump(ctx, 30, 184, 26, 8, 22, 4);
  grassClump(ctx, 128, 190, 22, 7, 18, 7);
  grassClump(ctx, 214, 190, 22, 7, 18, 10);
  grassClump(ctx, 304, 184, 22, 7, 22, 13);
  for (const [sx, sy] of [[282, 132], [150, 70]] as const) sparkle(ctx, sx, sy, 4, PAL.gold, 0.82);
}

function drawMaintenanceShed(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  softShadow(ctx, 200, 336, 172, 18, 0.48);
  // porch slab
  shape(ctx, (c) => traceRound(c, 36, 320, 328, 24, 7), {
    fill: '#3d4c49',
    ink: PAL.ink,
    lw: 6,
    drop: { dx: 3, dy: 4, color: rgba(PAL.ink, 0.44) },
    inside: (c) => {
      c.fillStyle = rgba('#7d928d', 0.75);
      c.beginPath();
      c.moveTo(14, 10);
      c.quadraticCurveTo(120, 4, 300, 8);
      c.lineTo(300, 14);
      c.quadraticCurveTo(120, 11, 14, 16);
      c.closePath();
      c.fill();
      c.fillStyle = rgba('#2c3a38', 0.85);
      c.fillRect(10, 18, 308, 5);
      // hazard edge
      c.save();
      c.beginPath();
      c.rect(30, 6, 300, 8);
      c.clip();
      hazardBand(c, 28, 6, 304, 8, '#e8c34a', '#1b1c14', 8);
      c.restore();
      c.strokeStyle = rgba(PAL.amber, 0.55);
      c.lineWidth = 4;
      c.beginPath();
      c.moveTo(170, 14);
      c.quadraticCurveTo(210, 18, 250, 14);
      c.stroke();
    },
  });

  // ---- back wall ----
  const wall = (c: CanvasRenderingContext2D) => {
    c.moveTo(84, 152);
    c.lineTo(318, 152);
    c.lineTo(318, 326);
    c.lineTo(84, 326);
    c.closePath();
  };
  shape(ctx, wall, {
    fill: '#465648',
    ink: PAL.ink,
    lw: 6.2,
    drop: { dx: 2.4, dy: 4, color: rgba(PAL.ink, 0.42) },
    inside: (c) => {
      // corrugated metal upper wall
      c.fillStyle = '#3c4c41';
      c.fillRect(84, 152, 234, 174);
      c.strokeStyle = rgba(PAL.ink, 0.45);
      c.lineWidth = 3;
      for (let x = 96; x < 318; x += 14) {
        c.beginPath();
        c.moveTo(x, 154);
        c.lineTo(x, 244);
        c.stroke();
        c.strokeStyle = rgba('#8fa39d', 0.35);
        c.beginPath();
        c.moveTo(x + 4, 154);
        c.lineTo(x + 4, 244);
        c.stroke();
        c.strokeStyle = rgba(PAL.ink, 0.45);
        c.lineWidth = 3;
      }
      // lower wood wainscot
      c.fillStyle = '#6b4f32';
      c.fillRect(84, 244, 234, 82);
      c.strokeStyle = rgba('#3a2a1a', 0.9);
      c.lineWidth = 3;
      for (let x = 96; x < 318; x += 26) {
        c.beginPath();
        c.moveTo(x, 246);
        c.lineTo(x, 324);
        c.stroke();
        c.strokeStyle = rgba('#bd8a4e', 0.6);
        c.beginPath();
        c.moveTo(x + 3, 246);
        c.lineTo(x + 3, 324);
        c.stroke();
        c.strokeStyle = rgba('#3a2a1a', 0.9);
        c.lineWidth = 3;
      }
      c.fillStyle = '#4a3520';
      c.fillRect(84, 242, 234, 8);
      c.strokeStyle = PAL.ink;
      c.lineWidth = 3.4;
      c.strokeRect(84, 242, 234, 8);
      // rust + grime streaks
      c.fillStyle = rgba('#a4552f', 0.62);
      for (const [rx, ry, rr] of [[264, 210, 12], [300, 180, 9], [120, 176, 8], [160, 226, 9]] as const) {
        c.beginPath();
        c.ellipse(rx, ry, rr, rr * 1.7, 0.06, 0, Math.PI * 2);
        c.fill();
      }
      // warm light wash from the window & lamp
      c.save();
      c.globalCompositeOperation = 'lighter';
      const g = c.createRadialGradient(130, 210, 4, 130, 210, 92);
      g.addColorStop(0, rgba(PAL.amber, 0.3));
      g.addColorStop(1, rgba(PAL.amber, 0));
      c.fillStyle = g;
      c.fillRect(84, 152, 234, 174);
      c.restore();
    },
  });

  // ---- window ----
  shape(ctx, (c) => traceRound(c, 102, 180, 60, 54, 5), {
    fill: '#ffd166',
    ink: PAL.ink,
    lw: 5.6,
    drop: { dx: 2, dy: 3.4, color: rgba(PAL.ink, 0.44) },
    inside: (c) => {
      const g = linear(c, 0, 0, 60, 54, [
        [0, rgba('#fff6d0', 1)],
        [0.5, rgba('#ffd166', 0.92)],
        [1, rgba('#c8781e', 0.95)],
      ]);
      c.fillStyle = g;
      c.fillRect(0, 0, 60, 54);
      // tool silhouettes on the sill inside
      c.fillStyle = 'rgba(80,52,24,0.9)';
      c.beginPath();
      c.roundRect(10, 36, 24, 8, 2);
      c.fill();
      c.beginPath();
      c.arc(20, 40, 5, 0, Math.PI * 2);
      c.fill();
      c.fillRect(38, 26, 5, 24);
      c.beginPath();
      c.arc(40.5, 24, 6, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = 'rgba(30,22,12,0.95)';
      c.lineWidth = 4;
      c.beginPath();
      c.moveTo(30, 0);
      c.lineTo(30, 54);
      c.moveTo(0, 27);
      c.lineTo(60, 27);
      c.stroke();
      // diagonal reflection
      c.fillStyle = rgba(PAL.white, 0.4);
      c.beginPath();
      c.moveTo(8, 0);
      c.lineTo(22, 0);
      c.lineTo(6, 34);
      c.lineTo(0, 34);
      c.closePath();
      c.fill();
    },
  });
  shape(ctx, (c) => traceRound(c, 98, 234, 68, 10, 3), { fill: '#6b4f32', ink: PAL.ink, lw: 4.4 });
  lampHalo(ctx, 132, 208, 46, PAL.gold, 0.55);

  // ---- doorway ----
  shape(ctx, (c) => traceRound(c, 176, 174, 68, 152, 6), {
    fill: '#122220',
    ink: PAL.ink,
    lw: 6.2,
    drop: { dx: 2, dy: 3.4, color: rgba(PAL.ink, 0.42) },
    inside: (c) => {
      // depth: back wall, shelf, warm spill
      c.fillStyle = '#1b302c';
      c.fillRect(6, 6, 56, 140);
      c.fillStyle = '#0d1b19';
      c.beginPath();
      c.ellipse(36, 140, 30, 34, 0, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = rgba('#c99a45', 0.85);
      c.lineWidth = 4;
      c.beginPath();
      c.moveTo(8, 74);
      c.lineTo(60, 74);
      c.stroke();
      c.fillStyle = rgba('#a4552f', 0.9);
      c.beginPath();
      c.roundRect(14, 56, 14, 18, 3);
      c.fill();
      c.fillStyle = rgba('#6f8a5c', 0.9);
      c.beginPath();
      c.roundRect(34, 62, 18, 12, 3);
      c.fill();
      // warm floor spill
      c.fillStyle = rgba('#f2b33d', 0.3);
      c.beginPath();
      c.ellipse(36, 142, 30, 10, 0, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = rgba(PAL.amber, 0.5);
      c.beginPath();
      c.ellipse(10, 122, 8, 24, 0, 0, Math.PI * 2);
      c.fill();
    },
  });
  // door frame
  shape(ctx, (c) => traceRound(c, 172, 168, 76, 12, 4), { fill: '#6b4f32', ink: PAL.ink, lw: 4.6 });
  // open door leaf swung out to the left
  shape(ctx, (c) => traceSmooth(c, [[176, 180], [156, 190], [152, 318], [172, 326]], true), {
    fill: '#55705c',
    ink: PAL.ink,
    lw: 5.4,
    drop: { dx: 2, dy: 3.6, color: rgba(PAL.ink, 0.44) },
    inside: (c) => {
      c.fillStyle = rgba('#32473a', 0.9);
      c.beginPath();
      c.rect(0, 0, 12, 160);
      c.fill();
      c.fillStyle = '#8fa39d';
      c.beginPath();
      c.roundRect(10, 84, 7, 16, 3);
      c.fill();
      c.strokeStyle = PAL.ink;
      c.lineWidth = 2.4;
      c.stroke();
      c.fillStyle = rgba('#e8c34a', 0.9);
      c.fillRect(6, 36, 8, 18);
      c.fillStyle = '#1b1c14';
      c.fillRect(8, 40, 4, 8);
    },
  });

  // ---- breaker box on the right wall ----
  shape(ctx, (c) => traceRound(c, 258, 172, 54, 72, 6), {
    fill: '#3a4749',
    ink: PAL.ink,
    lw: 5.6,
    drop: { dx: 2.4, dy: 4, color: rgba(PAL.ink, 0.46) },
    inside: (c) => {
      c.fillStyle = '#2a3537';
      c.fillRect(4, 4, 46, 64);
      c.strokeStyle = rgba('#8fa39d', 0.9);
      c.lineWidth = 3;
      c.strokeRect(4, 4, 46, 64);
      // warning stripe
      c.save();
      c.beginPath();
      c.rect(6, 56, 42, 10);
      c.clip();
      hazardBand(c, 6, 56, 42, 10, '#e8c34a', '#1b1c14', 8);
      c.restore();
      // lightning icon
      c.fillStyle = '#ffd166';
      c.beginPath();
      c.moveTo(28, 10);
      c.lineTo(36, 24);
      c.lineTo(29, 23);
      c.lineTo(32, 36);
      c.lineTo(20, 30);
      c.lineTo(27, 28);
      c.lineTo(20, 14);
      c.closePath();
      c.fill();
      c.strokeStyle = PAL.ink;
      c.lineWidth = 2.6;
      c.stroke();
      // lever
      c.fillStyle = '#e24a32';
      c.beginPath();
      c.roundRect(8, 34, 14, 20, 4);
      c.fill();
      c.strokeStyle = PAL.ink;
      c.lineWidth = 2.8;
      c.stroke();
      c.fillStyle = '#f4e9cf';
      c.beginPath();
      c.roundRect(11, 36, 8, 6, 2);
      c.fill();
      // pilot lamp
      c.fillStyle = PAL.amber;
      c.beginPath();
      c.arc(42, 16, 5, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = PAL.ink;
      c.lineWidth = 2.4;
      c.stroke();
    },
  });
  lampHalo(ctx, 300, 188, 26, PAL.gold, 0.55);
  // conduit pipes from the breaker box up under the eave
  shape(ctx, (c) => traceTube(c, [[272, 172], [272, 150], [268, 142]], [5, 5, 5], 5), { fill: '#4b5c59', ink: PAL.ink, lw: 4 });
  shape(ctx, (c) => traceTube(c, [[292, 172], [292, 152], [296, 144]], [4.4, 4.4, 4.4], 5), { fill: '#4b5c59', ink: PAL.ink, lw: 4 });

  // ---- workbench under the window ----
  shape(ctx, (c) => traceRound(c, 88, 270, 76, 16, 4), {
    fill: '#a87a48',
    ink: PAL.ink,
    lw: 5,
    drop: { dx: 2, dy: 3.4, color: rgba(PAL.ink, 0.44) },
    inside: (c) => {
      c.fillStyle = rgba('#d9b078', 0.9);
      c.fillRect(3, 2, 70, 4);
      c.fillStyle = rgba('#5a3c20', 0.9);
      c.fillRect(3, 11, 70, 4);
    },
  });
  for (const lx of [94, 154]) shape(ctx, (c) => traceRound(c, lx, 286, 8, 36, 3), { fill: '#4a3520', ink: PAL.ink, lw: 4 });
  // toolbox
  shape(ctx, (c) => traceRound(c, 98, 246, 34, 24, 4), {
    fill: '#a4552f',
    ink: PAL.ink,
    lw: 4.4,
    drop: { dx: 1.6, dy: 2.8, color: rgba(PAL.ink, 0.42) },
    inside: (c) => {
      c.fillStyle = rgba('#cf7a45', 0.9);
      c.fillRect(3, 3, 28, 4);
      c.fillStyle = '#3a4749';
      c.fillRect(12, 10, 10, 6);
      c.strokeStyle = PAL.ink;
      c.lineWidth = 2.4;
      c.strokeRect(12, 10, 10, 6);
      c.fillStyle = '#e8c34a';
      c.fillRect(15, 17, 4, 3);
    },
  });
  // coil of cable + a wrench hanging
  ctx.save();
  ctx.strokeStyle = PAL.ink;
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.ellipse(146, 252, 12, 9, 0.2, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = '#c99a45';
  ctx.lineWidth = 3.6;
  ctx.beginPath();
  ctx.ellipse(146, 252, 12, 9, 0.2, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
  shape(ctx, (c) => traceRound(c, 160, 248, 5, 22, 2), { fill: '#8fa39d', ink: PAL.ink, lw: 2.8 });
  shape(ctx, (c) => traceBlob(c, 162, 247, 6, 5, 2, 0.1, 8), { fill: '#8fa39d', ink: PAL.ink, lw: 2.8 });

  // ---- roof canopy ----
  shape(
    ctx,
    (c) => traceSmooth(c, [[28, 122], [48, 58], [84, 40], [200, 32], [316, 40], [352, 58], [372, 122], [350, 138], [50, 138]], true),
    {
      fill: '#2f4a44',
      ink: PAL.ink,
      lw: 7,
      drop: { dx: 3.4, dy: 6, color: rgba(PAL.ink, 0.46) },
      inside: (c) => {
        // roof shading: ridge lighter, eave darker
        const g = linear(c, 0, 34, 0, 138, [
          [0, rgba('#6f8a80', 0.9)],
          [0.35, rgba('#3d5f58', 0.6)],
          [0.8, rgba('#18322e', 0.85)],
          [1, rgba('#0d1f1c', 0.95)],
        ]);
        c.fillStyle = g;
        c.fillRect(20, 28, 360, 116);
        // corrugation ribs fanning from ridge to eave
        c.strokeStyle = rgba(PAL.ink, 0.7);
        c.lineWidth = 3.2;
        for (let i = 0; i < 15; i += 1) {
          const t = i / 14;
          const xt = 62 + t * 276;
          const xb = 42 + t * 316;
          c.beginPath();
          c.moveTo(xt, 40);
          c.quadraticCurveTo((xt + xb) / 2 + (t - 0.5) * 8, 86, xb, 134);
          c.stroke();
          c.strokeStyle = rgba('#b9cfc4', 0.28);
          c.beginPath();
          c.moveTo(xt + 5, 42);
          c.quadraticCurveTo((xt + xb) / 2 + (t - 0.5) * 8 + 5, 86, xb + 6, 132);
          c.stroke();
          c.strokeStyle = rgba(PAL.ink, 0.7);
          c.lineWidth = 3.2;
        }
        // rust streaks
        for (const [rx, ry, rw] of [[86, 70, 13], [300, 66, 11], [336, 92, 9], [204, 54, 8]] as const) {
          c.fillStyle = rgba('#a4552f', 0.78);
          c.beginPath();
          c.ellipse(rx, ry, rw, rw * 1.8, 0.16, 0, Math.PI * 2);
          c.fill();
        }
        // wet sheen + amber rim on the right slope
        c.strokeStyle = rgba(PAL.tealWet, 0.78);
        c.lineWidth = 5;
        c.lineCap = 'round';
        c.beginPath();
        c.moveTo(70, 64);
        c.quadraticCurveTo(170, 42, 280, 48);
        c.stroke();
        c.strokeStyle = rgba(PAL.white, 0.75);
        c.lineWidth = 2.6;
        c.beginPath();
        c.moveTo(96, 58);
        c.quadraticCurveTo(180, 42, 256, 46);
        c.stroke();
        c.strokeStyle = rgba(PAL.amber, 0.88);
        c.lineWidth = 5;
        c.beginPath();
        c.moveTo(300, 46);
        c.quadraticCurveTo(342, 58, 368, 108);
        c.stroke();
        // ridge cap
        c.strokeStyle = PAL.ink;
        c.lineWidth = 12;
        c.lineCap = 'round';
        c.beginPath();
        c.moveTo(60, 44);
        c.quadraticCurveTo(200, 28, 340, 44);
        c.stroke();
        c.strokeStyle = '#4a6c63';
        c.lineWidth = 6.4;
        c.beginPath();
        c.moveTo(60, 44);
        c.quadraticCurveTo(200, 28, 340, 44);
        c.stroke();
        c.strokeStyle = rgba('#cfe8e0', 0.75);
        c.lineWidth = 2.4;
        c.beginPath();
        c.moveTo(78, 41);
        c.quadraticCurveTo(200, 27, 326, 40);
        c.stroke();
        // rain drips at the eave
        for (const dx of [70, 112, 154, 236, 292, 330]) {
          c.fillStyle = rgba(PAL.tealWet, 0.85);
          c.beginPath();
          c.ellipse(dx, 142 + (dx % 3) * 3, 2.4, 5.4, 0.16, 0, Math.PI * 2);
          c.fill();
        }
      },
    },
  );
  // vent pipe on the roof
  shape(ctx, (c) => traceRound(c, 286, 28, 14, 30, 4), { fill: '#4b5c59', ink: PAL.ink, lw: 4.6 });
  shape(ctx, (c) => traceRound(c, 280, 20, 26, 10, 4), { fill: '#68797a', ink: PAL.ink, lw: 4.4 });
  // antenna
  shape(ctx, (c) => traceTube(c, [[78, 52], [70, 28], [64, 10]], [3.2, 2.4, 1.8], 6), { fill: '#33443f', ink: PAL.ink, lw: 3.4 });
  shape(ctx, (c) => traceBlob(c, 64, 9, 4.4, 4.4, 3, 0.1, 8), { fill: PAL.amber, ink: PAL.ink, lw: 2.6 });
  sparkle(ctx, 64, 9, 5, PAL.gold, 0.9);

  // ---- fascia sign board ----
  shape(ctx, (c) => traceRound(c, 66, 124, 268, 34, 6), {
    fill: '#16322f',
    ink: PAL.ink,
    lw: 6,
    drop: { dx: 2.6, dy: 4.4, color: rgba(PAL.ink, 0.46) },
    inside: (c) => {
      c.strokeStyle = '#f2b33d';
      c.lineWidth = 3.6;
      c.beginPath();
      c.roundRect(4, 4, 260, 26, 4);
      c.stroke();
      // bolt icon left, wrench icon right (original workshop mark)
      c.fillStyle = '#ffd166';
      c.beginPath();
      c.moveTo(26, 8);
      c.lineTo(33, 19);
      c.lineTo(27, 18);
      c.lineTo(29, 27);
      c.lineTo(19, 21);
      c.lineTo(25, 20);
      c.lineTo(19, 10);
      c.closePath();
      c.fill();
      c.strokeStyle = PAL.ink;
      c.lineWidth = 2.2;
      c.stroke();
      c.save();
      c.strokeStyle = '#ffd166';
      c.lineWidth = 4.4;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(240, 12);
      c.lineTo(254, 26);
      c.stroke();
      c.beginPath();
      c.arc(238, 10, 5.6, 0, Math.PI * 2);
      c.stroke();
      c.restore();
      for (const bx of [10, 288]) bolt(c, bx + 3, 17, 2.6);
    },
  });
  tracked(ctx, '维护站', 200, 137, 6, '700 20px "Songti SC", "STSong", serif', '#f4e9cf', { stroke: PAL.ink, lw: 4 });
  tracked(ctx, 'MAINTENANCE', 200, 151, 4.6, '700 8.6px Georgia, serif', '#f2b33d');

  // ---- canopy posts ----
  for (const px of [66, 330]) {
    shape(ctx, (c) => traceRound(c, px, 138, 14, 190, 5), {
      fill: '#3a4a40',
      ink: PAL.ink,
      lw: 5.4,
      drop: { dx: 2, dy: 3.6, color: rgba(PAL.ink, 0.44) },
      inside: (c) => {
        c.fillStyle = rgba('#8fa39d', 0.9);
        c.fillRect(2.6, 6, 4.4, 174);
        c.fillStyle = rgba('#0d1513', 0.8);
        c.fillRect(9.6, 6, 3, 176);
        c.fillStyle = rgba(PAL.amber, 0.8);
        c.fillRect(2.6, 96, 4.4, 20);
        c.fillStyle = rgba('#a4552f', 0.75);
        c.beginPath();
        c.ellipse(8, 58, 5, 12, 0, 0, Math.PI * 2);
        c.fill();
      },
    });
    // diagonal brace
    shape(ctx, (c) => traceTube(c, [[px + (px < 200 ? 6 : -6), 160], [px + (px < 200 ? 34 : -34), 190]], [5, 4.4], 5), {
      fill: '#3a4a40',
      ink: PAL.ink,
      lw: 4.2,
    });
    // hazard wrap at the base
    hazardBand(ctx, px + 1, 280, 12, 24);
    ctx.save();
    ctx.strokeStyle = PAL.ink;
    ctx.lineWidth = 3;
    ctx.strokeRect(px + 1, 280, 12, 24);
    ctx.restore();
  }

  // ---- hanging work lamp under the fascia ----
  shape(ctx, (c) => traceTube(c, [[204, 158], [204, 172]], [3.4, 3], 4), { fill: '#2c3436', ink: PAL.ink, lw: 3 });
  shape(ctx, (c) => traceSmooth(c, [[190, 172], [204, 166], [218, 172], [218, 180], [190, 180]], true), { fill: '#2c3a38', ink: PAL.ink, lw: 4.4 });
  shape(ctx, (c) => traceBlob(c, 204, 184, 10, 8, 4, 0.08, 9), {
    fill: '#ffd166',
    ink: PAL.ink,
    lw: 4,
    inside: (c) => {
      c.fillStyle = rgba(PAL.white, 0.95);
      c.beginPath();
      c.ellipse(-1, -2, 5, 3.4, -0.3, 0, Math.PI * 2);
      c.fill();
    },
  });
  lampHalo(ctx, 204, 186, 52, PAL.gold, 0.72);
  // pool of light on the porch floor
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const pool = ctx.createRadialGradient(204, 328, 4, 204, 328, 86);
  pool.addColorStop(0, rgba(PAL.amber, 0.42));
  pool.addColorStop(0.55, rgba(PAL.amber, 0.16));
  pool.addColorStop(1, rgba(PAL.amber, 0));
  ctx.fillStyle = pool;
  ctx.beginPath();
  ctx.ellipse(204, 328, 88, 16, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // ---- clutter: crate + coil + cable ----
  shape(ctx, (c) => traceRound(c, 280, 298, 38, 26, 4), {
    fill: '#a87a48',
    ink: PAL.ink,
    lw: 4.4,
    drop: { dx: 1.6, dy: 2.8, color: rgba(PAL.ink, 0.42) },
    inside: (c) => {
      c.fillStyle = rgba('#d9b078', 0.9);
      c.fillRect(3, 2, 32, 4);
      c.strokeStyle = rgba('#5a3c20', 0.9);
      c.lineWidth = 2.6;
      c.beginPath();
      c.moveTo(4, 12);
      c.lineTo(34, 12);
      c.stroke();
      c.fillStyle = '#f2b33d';
      c.fillRect(6, 16, 12, 5);
    },
  });
  // coil of hose
  ctx.save();
  ctx.strokeStyle = PAL.ink;
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.ellipse(88, 310, 14, 10, 0.1, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = '#3d6b4a';
  ctx.lineWidth = 4.4;
  ctx.beginPath();
  ctx.ellipse(88, 310, 14, 10, 0.1, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
  grassClump(ctx, 36, 336, 26, 8, 22, 4);
  grassClump(ctx, 366, 336, 26, 8, 22, 7);
  for (const [sx, sy] of [[204, 166], [300, 174], [132, 192]] as const) sparkle(ctx, sx, sy, 3.8, PAL.gold, 0.82);
}

function drawBreakerBox(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  softShadow(ctx, 65, 158, 46, 10, 0.44);
  concreteBase(ctx, 28, 9, 152, 65, '#4a5a56');
  // post
  shape(ctx, (c) => traceRound(c, 57, 104, 16, 52, 4), {
    fill: '#3a4a44',
    ink: PAL.ink,
    lw: 5,
    drop: { dx: 2, dy: 3.4, color: rgba(PAL.ink, 0.42) },
    inside: (c) => {
      c.fillStyle = rgba('#8fa39d', 0.9);
      c.fillRect(2.6, 4, 4.4, 42);
      c.fillStyle = rgba(PAL.amber, 0.8);
      c.fillRect(2.6, 20, 4.4, 14);
    },
  });
  // conduit pipes
  shape(ctx, (c) => traceTube(c, [[48, 108], [48, 62], [44, 48], [44, 30]], [5, 5, 5, 5], 6), { fill: '#4b5c59', ink: PAL.ink, lw: 4.2 });
  shape(ctx, (c) => traceTube(c, [[82, 108], [82, 56], [86, 42], [86, 26]], [4.4, 4.4, 4.4, 4.4], 6), { fill: '#4b5c59', ink: PAL.ink, lw: 4.2 });
  // cabinet body
  shape(ctx, (c) => traceRound(c, 22, 34, 86, 86, 8), {
    fill: '#33443f',
    ink: PAL.ink,
    lw: 6,
    drop: { dx: 3, dy: 5, color: rgba(PAL.ink, 0.46) },
    inside: (c) => {
      c.fillStyle = rgba('#7f928d', 0.9);
      c.fillRect(5, 5, 76, 5);
      c.fillStyle = rgba('#0d1513', 0.85);
      c.fillRect(5, 76, 76, 5);
      // inner panel
      c.fillStyle = '#1f2c2a';
      c.beginPath();
      c.roundRect(9, 14, 68, 60, 4);
      c.fill();
      c.strokeStyle = rgba('#8fa39d', 0.9);
      c.lineWidth = 3;
      c.stroke();
      // lightning warning icon
      c.fillStyle = '#ffd166';
      c.beginPath();
      c.moveTo(36, 20);
      c.lineTo(47, 37);
      c.lineTo(38, 36);
      c.lineTo(42, 52);
      c.lineTo(26, 44);
      c.lineTo(36, 42);
      c.lineTo(27, 24);
      c.closePath();
      c.fill();
      c.strokeStyle = PAL.ink;
      c.lineWidth = 2.6;
      c.stroke();
      // mains lever
      c.fillStyle = '#e24a32';
      c.beginPath();
      c.roundRect(52, 24, 16, 26, 5);
      c.fill();
      c.strokeStyle = PAL.ink;
      c.lineWidth = 3;
      c.stroke();
      c.fillStyle = '#f4e9cf';
      c.beginPath();
      c.roundRect(56, 27, 8, 7, 2.4);
      c.fill();
      // pilot lamp
      c.fillStyle = PAL.amber;
      c.beginPath();
      c.arc(76, 20, 5.4, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = PAL.ink;
      c.lineWidth = 2.6;
      c.stroke();
      // hazard stripe along the bottom of the panel
      c.save();
      c.beginPath();
      c.rect(8, 60, 70, 12);
      c.clip();
      hazardBand(c, 8, 60, 70, 12, '#e8c34a', '#1b1c14', 9);
      c.restore();
      c.strokeStyle = PAL.ink;
      c.lineWidth = 2.8;
      c.strokeRect(8, 60, 70, 12);
    },
  });
  // open door leaf to the left
  shape(ctx, (c) => traceSmooth(c, [[22, 38], [8, 46], [6, 112], [22, 118]], true), {
    fill: '#465a54',
    ink: PAL.ink,
    lw: 5.2,
    drop: { dx: 2, dy: 3.6, color: rgba(PAL.ink, 0.44) },
    inside: (c) => {
      c.fillStyle = rgba('#2c3a38', 0.9);
      c.beginPath();
      c.rect(0, 0, 9, 84);
      c.fill();
      c.fillStyle = rgba('#8fa39d', 0.9);
      c.fillRect(3, 6, 3, 70);
      c.fillStyle = '#c99a45';
      c.beginPath();
      c.roundRect(8, 42, 6, 12, 2.4);
      c.fill();
      c.strokeStyle = PAL.ink;
      c.lineWidth = 2.2;
      c.stroke();
    },
  });
  // hinges
  for (const hy of [48, 100]) {
    shape(ctx, (c) => traceRound(c, 18, hy, 10, 6, 2.4), { fill: '#68797a', ink: PAL.ink, lw: 2.6 });
  }
  // "HIGH VOLTAGE" plate
  shape(ctx, (c) => traceRound(c, 42, 122, 46, 14, 3), { fill: '#e8c34a', ink: PAL.ink, lw: 3 });
  tracked(ctx, '高压危险', 65, 129.6, 1.6, '700 9px "Songti SC", "STSong", serif', '#1b1c14');
  lampHalo(ctx, 98, 54, 30, PAL.gold, 0.58);
  sparkCluster(ctx, 84, 30, 8, 5, PAL.gold);
  lightning(ctx, 84, 30, 108, 14, 2, PAL.gold, PAL.white, 3.4);
  grassClump(ctx, 34, 162, 18, 6, 18, 4);
  grassClump(ctx, 96, 162, 18, 6, 16, 7);
}

function drawLureStation(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  softShadow(ctx, 120, 250, 88, 14, 0.46);
  // base plate
  shape(ctx, (c) => traceRound(c, 62, 236, 116, 20, 6), {
    fill: '#3a4749',
    ink: PAL.ink,
    lw: 5.8,
    drop: { dx: 2.6, dy: 4.4, color: rgba(PAL.ink, 0.44) },
    inside: (c) => {
      c.fillStyle = rgba('#8fa39d', 0.9);
      c.fillRect(5, 4, 106, 4);
      c.save();
      c.beginPath();
      c.rect(6, 11, 104, 7);
      c.clip();
      hazardBand(c, 6, 11, 104, 7, '#e8c34a', '#1b1c14', 9);
      c.restore();
    },
  });
  // tripod legs
  for (const [x1, y1, x2, y2] of [[104, 150, 56, 238], [136, 150, 184, 238], [120, 160, 120, 242]] as const) {
    shape(ctx, (c) => traceTube(c, [[x1, y1], [(x1 + x2) / 2 + (x1 < 120 ? -6 : 6), (y1 + y2) / 2], [x2, y2]], [7, 6, 5.4], 7), {
      fill: '#3a4a44',
      ink: PAL.ink,
      lw: 4.8,
      drop: { dx: 1.6, dy: 2.8, color: rgba(PAL.ink, 0.42) },
      inside: (c) => {
        c.strokeStyle = rgba('#8fa39d', 0.9);
        c.lineWidth = 2.8;
        c.lineCap = 'round';
        c.beginPath();
        c.moveTo(x1 - 2, y1 + 8);
        c.lineTo(x2 - 2, y2 - 8);
        c.stroke();
        c.fillStyle = rgba(PAL.amber, 0.8);
        c.beginPath();
        c.ellipse((x1 + x2) / 2, (y1 + y2) / 2, 4, 8, 0.2, 0, Math.PI * 2);
        c.fill();
      },
    });
  }
  // cross braces
  shape(ctx, (c) => traceTube(c, [[82, 204], [160, 204]], [4.6, 4.6], 5), { fill: '#3a4a44', ink: PAL.ink, lw: 4 });
  shape(ctx, (c) => traceTube(c, [[88, 190], [154, 212]], [4, 4], 5), { fill: '#3a4a44', ink: PAL.ink, lw: 3.6 });
  // mast
  shape(ctx, (c) => traceTube(c, [[120, 240], [120, 150], [120, 84]], [8, 7, 6], 7), {
    fill: '#3a4a44',
    ink: PAL.ink,
    lw: 5.2,
    drop: { dx: 2, dy: 3.4, color: rgba(PAL.ink, 0.42) },
    inside: (c) => {
      c.strokeStyle = rgba('#a9c2b9', 0.9);
      c.lineWidth = 3;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(117, 234);
      c.lineTo(117, 92);
      c.stroke();
      c.fillStyle = rgba(PAL.amber, 0.85);
      c.fillRect(115.6, 170, 4, 22);
    },
  });
  // speaker horns left & right
  const horn = (dir: -1 | 1, ex: number, ey: number) => {
    const pts: Pt[] = [[120 + dir * 8, 98], [120 + dir * 30, 86], [ex, ey]];
    shape(ctx, (c) => traceTube(c, pts, [9, 14, 24], 8), {
      fill: '#8a9996',
      ink: PAL.ink,
      lw: 5.6,
      drop: { dx: 2.4, dy: 4, color: rgba(PAL.ink, 0.44) },
      inside: (c) => {
        c.strokeStyle = rgba('#e8efe9', 0.95);
        c.lineWidth = 4;
        c.lineCap = 'round';
        c.beginPath();
        c.moveTo(124 + dir * 6, 92);
        c.quadraticCurveTo(120 + dir * 36, 86, ex - dir * 6, ey - 4);
        c.stroke();
        c.strokeStyle = rgba('#3a4749', 0.9);
        c.lineWidth = 4;
        c.beginPath();
        c.moveTo(124 + dir * 10, 106);
        c.quadraticCurveTo(130 + dir * 30, 100, ex - dir * 4, ey + 10);
        c.stroke();
      },
    });
    // bell opening
    const ang = Math.atan2(ey - 92, ex - 120);
    ctx.save();
    ctx.translate(ex, ey);
    ctx.rotate(ang);
    shape(ctx, (c) => traceBlob(c, 2, 0, 9, 25, dir + 3, 0.05, 12), {
      fill: '#1a2524',
      ink: PAL.ink,
      lw: 5.6,
      inside: (c) => {
        c.strokeStyle = rgba('#8fa39d', 0.9);
        c.lineWidth = 3;
        c.beginPath();
        c.ellipse(0, 0, 4.4, 15, 0, 0, Math.PI * 2);
        c.stroke();
        c.strokeStyle = rgba(PAL.amber, 0.85);
        c.lineWidth = 3;
        c.beginPath();
        c.ellipse(-1, 0, 7.4, 21, 0, 0, Math.PI * 2);
        c.stroke();
      },
    });
    ctx.restore();
    // sound arcs from the bell
    const a0 = ang;
    for (let k = 0; k < 3; k += 1) {
      const rr = 28 + k * 13;
      ctx.save();
      ctx.strokeStyle = rgba(PAL.ink, 0.55);
      ctx.lineWidth = 6 - k;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(ex, ey, rr, a0 - 0.44, a0 + 0.44);
      ctx.stroke();
      ctx.strokeStyle = rgba(k === 1 ? PAL.gold : PAL.amberLight, 0.9 - k * 0.15);
      ctx.lineWidth = 3.4 - k * 0.6;
      ctx.beginPath();
      ctx.arc(ex, ey, rr, a0 - 0.44, a0 + 0.44);
      ctx.stroke();
      ctx.restore();
    }
  };
  horn(-1, 62, 70);
  horn(1, 180, 62);
  // control box on the mast
  shape(ctx, (c) => traceRound(c, 100, 148, 42, 56, 6), {
    fill: '#3a4749',
    ink: PAL.ink,
    lw: 5.4,
    drop: { dx: 2.4, dy: 4, color: rgba(PAL.ink, 0.44) },
    inside: (c) => {
      c.fillStyle = '#263234';
      c.beginPath();
      c.roundRect(4, 4, 34, 48, 4);
      c.fill();
      c.strokeStyle = rgba('#8fa39d', 0.9);
      c.lineWidth = 2.8;
      c.stroke();
      // dial gauge
      c.fillStyle = '#f4e9cf';
      c.beginPath();
      c.arc(14, 15, 7.4, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = PAL.ink;
      c.lineWidth = 2.4;
      c.stroke();
      c.strokeStyle = '#e24a32';
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(14, 15);
      c.lineTo(19, 10);
      c.stroke();
      // LEDs
      for (let i = 0; i < 3; i += 1) {
        c.fillStyle = i === 0 ? PAL.amber : i === 1 ? PAL.tealWet : '#e24a32';
        c.beginPath();
        c.arc(27 + i * 0, 10 + i * 7, 3.2, 0, Math.PI * 2);
        c.fill();
        c.strokeStyle = PAL.ink;
        c.lineWidth = 1.8;
        c.stroke();
      }
      // lever
      c.fillStyle = '#e8c34a';
      c.beginPath();
      c.roundRect(10, 28, 8, 18, 3);
      c.fill();
      c.strokeStyle = PAL.ink;
      c.lineWidth = 2.6;
      c.stroke();
      c.fillStyle = '#e24a32';
      c.beginPath();
      c.arc(14, 28, 5.4, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = PAL.ink;
      c.lineWidth = 2.4;
      c.stroke();
      // speaker grille slots
      c.fillStyle = '#0d1513';
      for (let i = 0; i < 4; i += 1) c.fillRect(24, 34 + i * 4.6, 11, 2.2);
    },
  });
  // sign plate on the base
  shape(ctx, (c) => traceRound(c, 82, 208, 76, 26, 5), {
    fill: '#16322f',
    ink: PAL.ink,
    lw: 4.6,
    drop: { dx: 1.8, dy: 3, color: rgba(PAL.ink, 0.44) },
    inside: (c) => {
      c.strokeStyle = '#f2b33d';
      c.lineWidth = 2.8;
      c.beginPath();
      c.roundRect(3, 3, 70, 20, 3);
      c.stroke();
    },
  });
  tracked(ctx, '诱饵站', 120, 216, 3, '700 14px "Songti SC", "STSong", serif', '#f4e9cf');
  tracked(ctx, 'LURE BEACON', 120, 227.4, 1.6, '700 6.4px Georgia, serif', '#f2b33d');
  // beacon on top
  shape(ctx, (c) => traceRound(c, 108, 64, 24, 12, 4), { fill: '#3a4749', ink: PAL.ink, lw: 4.4 });
  shape(ctx, (c) => traceBlob(c, 120, 54, 12, 13, 5, 0.06, 11), {
    fill: PAL.amber,
    ink: PAL.ink,
    lw: 4.8,
    inside: (c) => {
      const g = radial(c, 118, 51, 1, 15, [
        [0, rgba(PAL.white, 1)],
        [0.4, rgba(PAL.gold, 0.95)],
        [1, rgba(PAL.amberDeep, 0.95)],
      ]);
      c.fillStyle = g;
      c.beginPath();
      c.arc(0, 0, 13, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = rgba(PAL.white, 0.95);
      c.beginPath();
      c.ellipse(-4, -5, 4, 3, -0.5, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = rgba(PAL.ink, 0.9);
      c.lineWidth = 2.6;
      c.beginPath();
      c.moveTo(-11, 4);
      c.quadraticCurveTo(0, 9, 11, 4);
      c.stroke();
    },
  });
  shape(ctx, (c) => traceRound(c, 110, 40, 20, 8, 3.4), { fill: '#2c3436', ink: PAL.ink, lw: 3.8 });
  shape(ctx, (c) => traceBlob(c, 120, 36, 5, 5, 3, 0.1, 8), { fill: PAL.brass, ink: PAL.ink, lw: 2.8 });
  lampHalo(ctx, 120, 54, 58, PAL.gold, 0.72);
  // antenna whip
  shape(ctx, (c) => traceTube(c, [[132, 68], [142, 40], [148, 14]], [3.2, 2.4, 1.8], 6), { fill: '#2c3436', ink: PAL.ink, lw: 3.2 });
  shape(ctx, (c) => traceBlob(c, 148, 12, 4.4, 4.4, 3, 0.1, 8), { fill: PAL.amber, ink: PAL.ink, lw: 2.6 });
  // ground cable to a small stake
  shape(ctx, (c) => traceTube(c, [[100, 232], [80, 240], [66, 248], [50, 252]], [3.4, 3, 2.8, 2.6], 7), { fill: '#2c3436', ink: PAL.ink, lw: 3.2 });
  // foreground grass
  grassClump(ctx, 44, 258, 26, 8, 24, 4);
  grassClump(ctx, 196, 258, 26, 8, 24, 8);
  for (const [sx, sy] of [[120, 26], [62, 44], [176, 36], [46, 104]] as const) sparkle(ctx, sx, sy, 4.4, PAL.gold, 0.88);
  for (const [sx, sy] of [[196, 88], [40, 140]] as const) sparkle(ctx, sx, sy, 3.4, PAL.tealWet, 0.8);
}

function drawDockBoat(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  // dark water pool
  shape(ctx, (c) => traceBlob(c, 222, 236, 200, 15, 7, 0.12, 14), { fill: '#0f2628', ink: rgba(PAL.ink, 0.7), lw: 3.4 });
  for (const [wx, wy, rx, ry, col] of [[70, 234, 46, 5, PAL.tealWet], [162, 242, 60, 5, PAL.fog], [300, 238, 54, 5, PAL.tealWet], [382, 226, 34, 4, PAL.fog]] as const) {
    ctx.save();
    ctx.strokeStyle = rgba(col, 0.55);
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.ellipse(wx, wy, rx, ry, 0, 0.15, Math.PI - 0.15);
    ctx.stroke();
    ctx.restore();
  }
  // hull
  const hullPts: Pt[] = [
    [40, 178], [58, 168], [110, 162], [190, 158], [280, 156], [344, 152], [386, 150], [410, 164],
    [414, 186], [402, 204], [376, 218], [330, 230], [252, 236], [160, 236], [86, 232], [48, 220], [34, 198],
  ];
  shape(ctx, (c) => traceSmooth(c, hullPts, true), {
    fill: '#e8dcc0',
    ink: PAL.ink,
    lw: 7,
    drop: { dx: 3.4, dy: 5.6, color: rgba(PAL.ink, 0.46) },
    inside: (c) => {
      // teal bottom paint below the waterline
      c.fillStyle = '#1c3f3e';
      c.beginPath();
      c.moveTo(34, 200);
      c.quadraticCurveTo(130, 222, 250, 220);
      c.quadraticCurveTo(360, 216, 414, 186);
      c.lineTo(404, 208);
      c.quadraticCurveTo(360, 228, 250, 236);
      c.quadraticCurveTo(130, 236, 48, 220);
      c.closePath();
      c.fill();
      // rust-red sheer stripe
      c.fillStyle = '#a4552f';
      c.beginPath();
      c.moveTo(40, 184);
      c.quadraticCurveTo(140, 176, 250, 174);
      c.quadraticCurveTo(350, 170, 410, 166);
      c.lineTo(412, 184);
      c.quadraticCurveTo(350, 190, 250, 194);
      c.quadraticCurveTo(140, 196, 40, 202);
      c.closePath();
      c.fill();
      c.strokeStyle = rgba(PAL.ink, 0.85);
      c.lineWidth = 3.2;
      c.beginPath();
      c.moveTo(40, 184);
      c.quadraticCurveTo(140, 176, 250, 174);
      c.quadraticCurveTo(350, 170, 410, 166);
      c.stroke();
      // cream upper highlight
      c.fillStyle = rgba('#fff6de', 0.9);
      c.beginPath();
      c.moveTo(54, 168);
      c.quadraticCurveTo(140, 160, 250, 158);
      c.quadraticCurveTo(340, 154, 388, 152);
      c.lineTo(386, 160);
      c.quadraticCurveTo(300, 164, 240, 166);
      c.quadraticCurveTo(140, 168, 58, 176);
      c.closePath();
      c.fill();
      // rust & water streaks
      for (const [rx, ry, rr] of [[118, 196, 10], [206, 188, 7], [330, 186, 9], [368, 198, 6]] as const) {
        c.fillStyle = rgba('#a4552f', 0.75);
        c.beginPath();
        c.ellipse(rx, ry, rr, rr * 1.7, 0.1, 0, Math.PI * 2);
        c.fill();
      }
      // draft marks + hull number
      c.fillStyle = 'rgba(26,40,38,0.8)';
      for (let i = 0; i < 4; i += 1) c.fillRect(60 + i * 9, 210 + i * 2, 6, 2.4);
      // name on the bow
      tracked(c, 'NUBLAR', 334, 174, 3.4, '700 16px Georgia, "Times New Roman", serif', '#16322f');
      tracked(c, 'EVAC 01', 334, 186, 2.4, '700 7px Georgia, serif', '#16322f');
      // wet glints
      c.strokeStyle = rgba(PAL.tealWet, 0.85);
      c.lineWidth = 4;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(54, 174);
      c.quadraticCurveTo(140, 164, 240, 162);
      c.stroke();
      c.strokeStyle = rgba(PAL.white, 0.8);
      c.lineWidth = 2.6;
      c.beginPath();
      c.moveTo(72, 170);
      c.quadraticCurveTo(140, 163, 210, 161);
      c.stroke();
    },
  });
  // bow rail
  for (const px of [330, 356, 382, 404]) {
    shape(ctx, (c) => traceTube(c, [[px, 154], [px - 2, 130]], [3.4, 2.8], 5), { fill: '#4a5c58', ink: PAL.ink, lw: 3.4 });
  }
  shape(ctx, (c) => traceTube(c, [[330, 130], [356, 124], [382, 122], [406, 128]], [3.6, 3.6, 3.6, 3.4], 6), {
    fill: '#4a5c58',
    ink: PAL.ink,
    lw: 3.8,
    inside: (c) => {
      c.strokeStyle = rgba('#d4ded8', 0.9);
      c.lineWidth = 2.2;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(332, 127);
      c.quadraticCurveTo(360, 120, 392, 122);
      c.stroke();
    },
  });
  // ---- cabin / wheelhouse ----
  shape(ctx, (c) => traceSmooth(c, [[148, 160], [150, 112], [164, 96], [232, 90], [258, 94], [270, 108], [274, 158]], true), {
    fill: '#f0e5ca',
    ink: PAL.ink,
    lw: 6.2,
    drop: { dx: 2.6, dy: 4.4, color: rgba(PAL.ink, 0.44) },
    inside: (c) => {
      c.fillStyle = rgba('#cbb78d', 0.85);
      c.beginPath();
      c.moveTo(148, 160);
      c.lineTo(150, 114);
      c.quadraticCurveTo(160, 100, 178, 96);
      c.lineTo(178, 158);
      c.closePath();
      c.fill();
      // warm window band
      c.fillStyle = '#ffd166';
      c.beginPath();
      c.roundRect(178, 112, 74, 34, 4);
      c.fill();
      c.strokeStyle = PAL.ink;
      c.lineWidth = 4;
      c.stroke();
      // mullions
      c.strokeStyle = PAL.ink;
      c.lineWidth = 4;
      for (let i = 1; i < 3; i += 1) {
        c.beginPath();
        c.moveTo(178 + i * 24.6, 112);
        c.lineTo(178 + i * 24.6, 146);
        c.stroke();
      }
      // warm interior glow / silhouettes
      const g = linear(c, 178, 112, 252, 146, [
        [0, rgba('#fff6d0', 0.9)],
        [0.5, rgba('#ffd166', 0.72)],
        [1, rgba('#c8781e', 0.85)],
      ]);
      c.fillStyle = g;
      c.beginPath();
      c.roundRect(180, 114, 70, 30, 3);
      c.fill();
      c.fillStyle = 'rgba(86,56,26,0.85)';
      c.beginPath();
      c.arc(212, 130, 7, 0, Math.PI * 2);
      c.fill();
      c.fillRect(204, 136, 16, 9);
      c.fillRect(236, 119, 8, 26);
      // roof band highlight
      c.fillStyle = rgba('#fff6de', 0.95);
      c.beginPath();
      c.moveTo(162, 98);
      c.lineTo(234, 92);
      c.lineTo(254, 96);
      c.lineTo(246, 102);
      c.lineTo(168, 106);
      c.closePath();
      c.fill();
      // cabin side stripe + life ring
      c.fillStyle = '#a4552f';
      c.fillRect(150, 152, 122, 6);
      c.strokeStyle = PAL.ink;
      c.lineWidth = 2.8;
      c.beginPath();
      c.moveTo(150, 152);
      c.lineTo(272, 152);
      c.stroke();
      // life ring on the cabin
      shape(c, (p) => traceBlob(p, 166, 132, 14, 14, 5, 0.06, 12), {
        fill: '#f4e9cf',
        ink: PAL.ink,
        lw: 4,
        inside: (p) => {
          p.fillStyle = '#e24a32';
          for (let i = 0; i < 4; i += 1) {
            p.beginPath();
            p.ellipse(166 + Math.cos(i * 1.57 + 0.4) * 10, 132 + Math.sin(i * 1.57 + 0.4) * 10, 4.4, 3, i * 1.57, 0, Math.PI * 2);
            p.fill();
          }
          p.fillStyle = '#16322f';
          p.beginPath();
          p.arc(166, 132, 5.4, 0, Math.PI * 2);
          p.fill();
        },
      });
      // cabin door
      c.fillStyle = '#3a4a40';
      c.beginPath();
      c.roundRect(232, 112, 28, 42, 3);
      c.fill();
      c.strokeStyle = PAL.ink;
      c.lineWidth = 3.6;
      c.stroke();
      c.fillStyle = PAL.brass;
      c.beginPath();
      c.arc(254, 134, 2.8, 0, Math.PI * 2);
      c.fill();
    },
  });
  // cabin roof
  shape(ctx, (c) => traceSmooth(c, [[140, 112], [152, 92], [170, 84], [234, 80], [262, 86], [276, 104], [274, 112]], true), {
    fill: '#2f4a44',
    ink: PAL.ink,
    lw: 6,
    drop: { dx: 2.4, dy: 4, color: rgba(PAL.ink, 0.44) },
    inside: (c) => {
      c.strokeStyle = rgba('#8fbd9f', 0.8);
      c.lineWidth = 4;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(160, 94);
      c.quadraticCurveTo(210, 84, 264, 94);
      c.stroke();
      c.strokeStyle = rgba(PAL.amber, 0.85);
      c.lineWidth = 3;
      c.beginPath();
      c.moveTo(240, 86);
      c.quadraticCurveTo(262, 90, 274, 104);
      c.stroke();
      c.strokeStyle = rgba(PAL.tealWet, 0.8);
      c.lineWidth = 3;
      c.beginPath();
      c.moveTo(152, 102);
      c.quadraticCurveTo(164, 90, 184, 86);
      c.stroke();
    },
  });
  // mast + beacon + radar
  shape(ctx, (c) => traceTube(c, [[206, 84], [204, 52], [208, 22]], [4.4, 3.4, 2.4], 6), { fill: '#3a4749', ink: PAL.ink, lw: 3.8 });
  shape(ctx, (c) => traceRound(c, 196, 32, 24, 7, 3), { fill: '#4a5c58', ink: PAL.ink, lw: 3.4 });
  shape(ctx, (c) => traceBlob(c, 208, 19, 6, 6, 3, 0.08, 8), {
    fill: PAL.amber,
    ink: PAL.ink,
    lw: 3.2,
    inside: (c) => {
      c.fillStyle = PAL.white;
      c.beginPath();
      c.arc(-1.8, -1.8, 2.2, 0, Math.PI * 2);
      c.fill();
    },
  });
  lampHalo(ctx, 208, 22, 16, PAL.gold, 0.7);
  // radar dome on the roof
  shape(ctx, (c) => traceBlob(c, 172, 78, 14, 10, 4, 0.08, 10), { fill: '#d9c9a4', ink: PAL.ink, lw: 4.2 });
  shape(ctx, (c) => traceRound(c, 164, 88, 16, 6, 2), { fill: '#3a4749', ink: PAL.ink, lw: 3.2 });
  // exhaust stack
  shape(ctx, (c) => traceRound(c, 286, 92, 12, 48, 4), { fill: '#4a5c58', ink: PAL.ink, lw: 4.4 });
  shape(ctx, (c) => traceRound(c, 282, 86, 20, 9, 3.4), { fill: '#68797a', ink: PAL.ink, lw: 3.8 });
  // ---- stern: rope coil + flag pole ----
  shape(ctx, (c) => traceTube(c, [[50, 168], [47, 118]], [3.4, 2.6], 5), { fill: '#3a4749', ink: PAL.ink, lw: 3.4 });
  shape(ctx, (c) => traceSmooth(c, [[47, 120], [72, 126], [84, 136], [70, 140], [48, 136]], true), {
    fill: '#f2b33d',
    ink: PAL.ink,
    lw: 3.8,
    drop: { dx: 1.4, dy: 2.4, color: rgba(PAL.ink, 0.42) },
    inside: (c) => {
      c.fillStyle = '#16322f';
      c.beginPath();
      c.ellipse(62, 131, 6.4, 5, 0.1, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = PAL.gold;
      c.beginPath();
      c.ellipse(62, 131, 2.8, 3.6, 0, 0, Math.PI * 2);
      c.fill();
    },
  });
  // mooring rope from the bow to a bollard
  shape(ctx, (c) => traceTube(c, [[410, 180], [426, 196], [430, 220], [416, 236]], [4.4, 4, 3.8, 3.6], 8), { fill: '#c9b78d', ink: PAL.ink, lw: 3.8 });
  shape(ctx, (c) => traceRound(c, 406, 224, 20, 16, 5), { fill: '#3a4a44', ink: PAL.ink, lw: 4.4 });
  shape(ctx, (c) => traceRound(c, 410, 220, 12, 7, 3), { fill: '#68797a', ink: PAL.ink, lw: 3 });
  // rail along the aft deck
  for (const px of [92, 120, 146]) shape(ctx, (c) => traceTube(c, [[px, 158], [px, 138]], [3.2, 2.6], 5), { fill: '#4a5c58', ink: PAL.ink, lw: 3.2 });
  shape(ctx, (c) => traceTube(c, [[92, 138], [120, 134], [148, 136]], [3.2, 3.2, 3.2], 6), { fill: '#4a5c58', ink: PAL.ink, lw: 3.6 });
  // life ring hanging on the aft rail
  shape(ctx, (c) => traceBlob(c, 118, 152, 13, 13, 6, 0.06, 12), {
    fill: '#f4e9cf',
    ink: PAL.ink,
    lw: 3.8,
    inside: (c) => {
      c.fillStyle = '#e24a32';
      for (let i = 0; i < 4; i += 1) {
        c.beginPath();
        c.ellipse(118 + Math.cos(i * 1.57 + 0.5) * 9, 152 + Math.sin(i * 1.57 + 0.5) * 9, 4, 2.8, i * 1.57, 0, Math.PI * 2);
        c.fill();
      }
      c.fillStyle = '#16322f';
      c.beginPath();
      c.arc(118, 152, 5, 0, Math.PI * 2);
      c.fill();
    },
  });
  // waterline foam + reflections
  for (const [fx, fy, fr] of [[88, 232, 18], [170, 238, 24], [272, 240, 22], [352, 230, 16], [398, 214, 12]] as const) {
    shape(ctx, (c) => traceBlob(c, fx, fy, fr, fr * 0.28, fx, 0.26, 9), { fill: rgba('#d9f0e8', 0.85) });
  }
  // amber reflections on the water
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const [rx, ry, rw] of [[208, 244, 30], [300, 244, 22], [140, 246, 18]] as const) {
    const g = ctx.createRadialGradient(rx, ry, 1, rx, ry, rw);
    g.addColorStop(0, rgba(PAL.gold, 0.45));
    g.addColorStop(1, rgba(PAL.gold, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(rx, ry, rw, 6, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  // rain streaks + sparkle
  for (const [rx, ry, rl] of [[150, 30, 26], [246, 44, 22], [320, 112, 26], [86, 92, 20], [384, 86, 24]] as const) {
    strokeLine(ctx, [[rx, ry], [rx - 5, ry + rl]], { color: rgba(PAL.fog, 0.6), lw: 2.2, smooth: false });
  }
  for (const [sx, sy] of [[208, 18], [336, 150], [158, 148], [50, 132]] as const) sparkle(ctx, sx, sy, 4.2, PAL.gold, 0.85);
}

function drawDockPlank(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  softShadow(ctx, 160, 112, 152, 12, 0.42);
  // side face (thickness + posts)
  shape(ctx, (c) => traceRound(c, 16, 96, 288, 20, 4), {
    fill: '#4a3520',
    ink: PAL.ink,
    lw: 5.4,
    inside: (c) => {
      c.fillStyle = rgba('#2c1e10', 0.88);
      c.fillRect(4, 10, 280, 8);
      c.fillStyle = rgba('#7a5a34', 0.9);
      c.fillRect(4, 3, 280, 4);
      // support beams
      for (const bx of [44, 118, 202, 274]) {
        c.fillStyle = '#33240f';
        c.fillRect(bx - 6, 0, 12, 20);
        c.strokeStyle = PAL.ink;
        c.lineWidth = 2.6;
        c.strokeRect(bx - 6, 0, 12, 20);
      }
    },
  });
  // deck planks (3/4 top view)
  const rows = 4;
  const x0 = 14;
  const x1 = 306;
  const yTop = 30;
  const yBot = 98;
  for (let r = 0; r < rows; r += 1) {
    const ry0 = yTop + r * ((yBot - yTop) / rows);
    const ry1 = ry0 + (yBot - yTop) / rows;
    const tone = ['#9a7044', '#a87a4a', '#8f663c', '#9f7446'][r % 4];
    shape(ctx, (c) => tracePoly(c, [[x0, ry0], [x1, ry0], [x1, ry1], [x0, ry1]], true), {
      fill: tone,
      ink: PAL.ink,
      lw: 4.6,
      inside: (c) => {
        // grain
        c.strokeStyle = rgba('#5a3c20', 0.85);
        c.lineWidth = 2.4;
        for (let k = 0; k < 3; k += 1) {
          c.beginPath();
          c.moveTo(18, ry0 + 5 + k * 5.4);
          c.bezierCurveTo(100, ry0 + 2 + k * 5.4, 200, ry0 + 9 + k * 5.4, 304, ry0 + 5 + k * 5.4);
          c.stroke();
        }
        c.strokeStyle = rgba('#d9a25e', 0.85);
        c.lineWidth = 2.6;
        c.beginPath();
        c.moveTo(20, ry0 + 3);
        c.quadraticCurveTo(140, ry0 + 6, 300, ry0 + 3);
        c.stroke();
        // nails
        for (const nx of [34, 104, 176, 248, 292]) {
          rivet(c, nx, ry0 + 8, 2);
          rivet(c, nx, ry1 - 6, 2);
        }
        // wet sheen
        c.fillStyle = rgba(PAL.tealWet, 0.35);
        c.beginPath();
        c.ellipse(96 + r * 34, ry0 + 9, 42, 5, 0, 0, Math.PI * 2);
        c.fill();
        c.fillStyle = rgba(PAL.amber, 0.28);
        c.beginPath();
        c.ellipse(220 - r * 18, ry0 + 11, 26, 4, 0, 0, Math.PI * 2);
        c.fill();
      },
    });
  }
  // gap shadows between planks
  for (let r = 1; r < rows; r += 1) {
    const gy = yTop + r * ((yBot - yTop) / rows);
    ctx.fillStyle = rgba(PAL.ink, 0.85);
    ctx.fillRect(x0 + 2, gy - 1.6, x1 - x0 - 4, 3.2);
  }
  // corner posts with rope wraps
  for (const [px, py, ph] of [[30, 104, 34], [120, 106, 32], [208, 106, 32], [292, 104, 34]] as const) {
    shape(ctx, (c) => traceRound(c, px - 9, py - ph, 18, ph, 4), {
      fill: '#5a3f26',
      ink: PAL.ink,
      lw: 4.8,
      drop: { dx: 2, dy: 3.4, color: rgba(PAL.ink, 0.42) },
      inside: (c) => {
        c.fillStyle = rgba('#a87a4a', 0.9);
        c.fillRect(2.6, 3, 4.6, ph - 8);
        c.fillStyle = rgba('#2c1e10', 0.85);
        c.fillRect(11.4, 3, 3.4, ph - 8);
        // rope wraps
        c.strokeStyle = '#d9c9a4';
        c.lineWidth = 3;
        for (let k = 0; k < 3; k += 1) {
          c.beginPath();
          c.moveTo(px - 11, py - ph + 8 + k * 6);
          c.quadraticCurveTo(px, py - ph + 11 + k * 6, px + 11, py - ph + 8 + k * 6);
          c.stroke();
        }
        c.fillStyle = rgba('#3d6b4a', 0.85);
        c.beginPath();
        c.ellipse(px + 2, py - 5, 8, 4, 0.2, 0, Math.PI * 2);
        c.fill();
      },
    });
  }
  // coiled rope near the left post
  ctx.save();
  ctx.strokeStyle = PAL.ink;
  ctx.lineWidth = 9;
  ctx.beginPath();
  ctx.ellipse(62, 66, 15, 8, -0.1, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = '#d9c9a4';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.ellipse(62, 66, 15, 8, -0.1, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = rgba('#8a744a', 0.9);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(62, 66, 15, 8, -0.1, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
  // wet puddle on the deck
  shape(ctx, (c) => traceBlob(c, 226, 72, 36, 8, 4, 0.18, 10), { fill: rgba('#12302f', 0.75), ink: rgba(PAL.ink, 0.5), lw: 2.4 });
  ctx.save();
  ctx.fillStyle = rgba(PAL.amber, 0.6);
  ctx.beginPath();
  ctx.ellipse(236, 71, 12, 2.8, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = rgba(PAL.tealWet, 0.6);
  ctx.beginPath();
  ctx.ellipse(214, 71, 10, 2.4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  // grass/weed at the edges
  grassClump(ctx, 12, 108, 16, 5, 20, 4);
  grassClump(ctx, 310, 108, 16, 5, 20, 7);
  for (const [sx, sy] of [[160, 40], [268, 48], [86, 44]] as const) sparkle(ctx, sx, sy, 3.2, PAL.gold, 0.65);
}

function drawSearchlight(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  softShadow(ctx, 100, 222, 74, 13, 0.46);
  // tripod
  for (const [fx, fy, hx, hy] of [[48, 222, 100, 156], [152, 222, 100, 156], [100, 228, 100, 160]] as const) {
    shape(ctx, (c) => traceTube(c, [[hx, hy], [(hx + fx) / 2 + (fx < 100 ? -4 : 4), (hy + fy) / 2], [fx, fy]], [7.4, 6.4, 6], 7), {
      fill: '#3a4a44',
      ink: PAL.ink,
      lw: 5,
      drop: { dx: 1.8, dy: 3, color: rgba(PAL.ink, 0.42) },
      inside: (c) => {
        c.strokeStyle = rgba('#8fa39d', 0.9);
        c.lineWidth = 2.8;
        c.lineCap = 'round';
        c.beginPath();
        c.moveTo(hx - 2, hy + 8);
        c.lineTo(fx - 2, fy - 8);
        c.stroke();
        c.fillStyle = rgba(PAL.amber, 0.8);
        c.beginPath();
        c.ellipse((hx + fx) / 2, (hy + fy) / 2, 4, 7, 0.2, 0, Math.PI * 2);
        c.fill();
      },
    });
  }
  // cross brace + hub
  shape(ctx, (c) => traceTube(c, [[74, 190], [128, 190]], [4.4, 4.4], 5), { fill: '#3a4a44', ink: PAL.ink, lw: 3.8 });
  shape(ctx, (c) => traceBlob(c, 100, 158, 15, 12, 4, 0.1, 10), {
    fill: '#4a5c58',
    ink: PAL.ink,
    lw: 5,
    inside: (c) => {
      c.fillStyle = rgba('#d4ded8', 0.9);
      c.beginPath();
      c.ellipse(-3, -4, 6, 3.4, -0.3, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = PAL.brass;
      c.beginPath();
      c.arc(0, 0, 4.6, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = PAL.ink;
      c.lineWidth = 2.4;
      c.stroke();
    },
  });
  // yoke arms
  shape(ctx, (c) => traceTube(c, [[100, 154], [86, 132], [94, 112]], [6, 5.4, 5], 6), { fill: '#3a4a44', ink: PAL.ink, lw: 4.6 });
  shape(ctx, (c) => traceTube(c, [[100, 154], [116, 132], [126, 114]], [6, 5.4, 5], 6), { fill: '#3a4a44', ink: PAL.ink, lw: 4.6 });
  // drum housing (tilted up-right)
  ctx.save();
  ctx.translate(112, 106);
  ctx.rotate(-0.46);
  // rear housing
  shape(ctx, (c) => traceRound(c, -54, -34, 42, 68, 12), {
    fill: '#3a4749',
    ink: PAL.ink,
    lw: 6.2,
    drop: { dx: 2.6, dy: 4.4, color: rgba(PAL.ink, 0.46) },
    inside: (c) => {
      c.fillStyle = rgba('#8fa39d', 0.9);
      c.fillRect(6, 6, 30, 8);
      c.fillStyle = rgba('#0d1513', 0.85);
      c.fillRect(6, 52, 30, 8);
      c.fillStyle = rgba('#a4552f', 0.8);
      c.beginPath();
      c.ellipse(22, 40, 9, 11, 0.2, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = '#e8c34a';
      c.fillRect(10, 20, 16, 6);
      c.strokeStyle = PAL.ink;
      c.lineWidth = 2.4;
      c.strokeRect(10, 20, 16, 6);
    },
  });
  // drum body
  shape(ctx, (c) => traceRound(c, -22, -42, 68, 84, 10), {
    fill: '#4b5c59',
    ink: PAL.ink,
    lw: 6.4,
    drop: { dx: 2.6, dy: 4.4, color: rgba(PAL.ink, 0.46) },
    inside: (c) => {
      const g = linear(c, 0, -42, 0, 42, [
        [0, rgba('#d4ded8', 0.95)],
        [0.22, rgba('#8fa39d', 0.85)],
        [0.55, rgba('#3a4749', 0.5)],
        [0.85, rgba('#0d1513', 0.9)],
        [1, rgba('#0d1513', 0.98)],
      ]);
      c.fillStyle = g;
      c.fillRect(-22, -42, 68, 84);
      // cooling ribs
      c.strokeStyle = rgba(PAL.ink, 0.9);
      c.lineWidth = 3.6;
      for (let i = 0; i < 4; i += 1) {
        c.beginPath();
        c.moveTo(-12 + i * 14, -38);
        c.lineTo(-12 + i * 14, 38);
        c.stroke();
      }
      c.strokeStyle = rgba('#e8efe9', 0.8);
      c.lineWidth = 2.4;
      for (let i = 0; i < 4; i += 1) {
        c.beginPath();
        c.moveTo(-8 + i * 14, -34);
        c.lineTo(-8 + i * 14, -10);
        c.stroke();
      }
      // hazard label
      c.fillStyle = '#e8c34a';
      c.beginPath();
      c.roundRect(4, 8, 24, 16, 3);
      c.fill();
      c.strokeStyle = PAL.ink;
      c.lineWidth = 2.4;
      c.stroke();
      c.fillStyle = '#1b1c14';
      c.beginPath();
      c.moveTo(16, 10);
      c.lineTo(21, 17);
      c.lineTo(17, 16.6);
      c.lineTo(19, 22);
      c.lineTo(12, 18);
      c.lineTo(16, 17.4);
      c.lineTo(12, 11.6);
      c.closePath();
      c.fill();
      // wet sheen
      c.strokeStyle = rgba(PAL.tealWet, 0.85);
      c.lineWidth = 3.6;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(-16, -30);
      c.quadraticCurveTo(6, -36, 34, -30);
      c.stroke();
    },
  });
  // brass rim
  shape(ctx, (c) => traceRound(c, 42, -47, 16, 94, 8), {
    fill: '#c99a45',
    ink: PAL.ink,
    lw: 6.2,
    drop: { dx: 2.4, dy: 4, color: rgba(PAL.ink, 0.44) },
    inside: (c) => {
      c.fillStyle = rgba('#ffe6a0', 0.9);
      c.fillRect(4, 6, 4, 78);
      c.fillStyle = rgba('#6b4a1e', 0.9);
      c.fillRect(11, 6, 3, 82);
    },
  });
  // glowing lens
  shape(ctx, (c) => traceBlob(c, 60, 0, 12, 44, 4, 0.04, 14), {
    fill: '#ffe08a',
    ink: PAL.ink,
    lw: 5.4,
    inside: (c) => {
      const g = radial(c, 58, -2, 2, 42, [
        [0, rgba(PAL.white, 1)],
        [0.32, rgba('#fff0b0', 1)],
        [0.68, rgba('#ffd166', 0.92)],
        [1, rgba('#f2a13a', 0.9)],
      ]);
      c.fillStyle = g;
      c.beginPath();
      c.arc(0, 0, 42, 0, Math.PI * 2);
      c.fill();
      // lens rings
      c.strokeStyle = rgba(PAL.amberDeep, 0.8);
      c.lineWidth = 3;
      for (const rr of [14, 24, 34]) {
        c.beginPath();
        c.ellipse(0, 0, rr * 0.36, rr, 0, 0, Math.PI * 2);
        c.stroke();
      }
      c.fillStyle = rgba(PAL.white, 0.95);
      c.beginPath();
      c.ellipse(-2, -14, 5, 12, 0.1, 0, Math.PI * 2);
      c.fill();
    },
  });
  // handle on top
  shape(ctx, (c) => traceTube(c, [[-28, -40], [-18, -54], [0, -56], [16, -46]], [5, 5, 5, 4.6], 6), { fill: '#3a4749', ink: PAL.ink, lw: 4.2 });
  // cable from the back down to the ground
  shape(ctx, (c) => traceTube(c, [[-52, 8], [-66, 40], [-58, 74], [-34, 92]], [5, 4.6, 4.4, 4], 8), { fill: '#1f2626', ink: PAL.ink, lw: 3.6 });
  ctx.restore();
  // beam + halo (in world space; lens sits near x≈160, y≈76)
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const beam = ctx.createLinearGradient(158, 78, 196, 16);
  beam.addColorStop(0, rgba('#ffd166', 0.62));
  beam.addColorStop(0.6, rgba('#ffd166', 0.22));
  beam.addColorStop(1, rgba('#ffd166', 0));
  ctx.fillStyle = beam;
  ctx.beginPath();
  ctx.moveTo(150, 92);
  ctx.lineTo(196, 14);
  ctx.lineTo(196, 56);
  ctx.lineTo(164, 104);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  lampHalo(ctx, 156, 78, 40, PAL.gold, 0.72);
  // crank + rust + grass
  shape(ctx, (c) => traceTube(c, [[100, 156], [118, 170], [132, 164]], [4.4, 4, 3.8], 5), { fill: '#68797a', ink: PAL.ink, lw: 3.8 });
  shape(ctx, (c) => traceBlob(c, 132, 164, 6.4, 5, 4, 0.1, 8), { fill: '#a4552f', ink: PAL.ink, lw: 3.2 });
  grassClump(ctx, 44, 230, 22, 7, 22, 4);
  grassClump(ctx, 158, 230, 22, 7, 22, 7);
  for (const [sx, sy] of [[168, 62], [142, 46], [184, 88]] as const) sparkle(ctx, sx, sy, 4.4, PAL.gold, 0.9);
}

function drawGenerator(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  softShadow(ctx, 96, 146, 80, 13, 0.46);
  // skid frame
  shape(ctx, (c) => traceRound(c, 22, 128, 148, 16, 6), {
    fill: '#3a4749',
    ink: PAL.ink,
    lw: 5.4,
    drop: { dx: 2.6, dy: 4, color: rgba(PAL.ink, 0.44) },
    inside: (c) => {
      c.fillStyle = rgba('#8fa39d', 0.9);
      c.fillRect(6, 3, 134, 4);
      c.fillStyle = rgba('#0d1513', 0.85);
      c.fillRect(6, 11, 134, 3.4);
    },
  });
  for (const fx of [36, 156]) shape(ctx, (c) => traceRound(c, fx, 140, 14, 8, 3), { fill: '#2c3436', ink: PAL.ink, lw: 3.4 });
  // roll cage
  const cagePts: Pt[] = [[38, 128], [38, 64], [48, 52], [142, 52], [154, 64], [154, 128]];
  shape(ctx, (c) => traceTube(c, cagePts, [6.4, 6.2, 6.2, 6.2, 6.2, 6.4], 8), {
    fill: '#4a5c58',
    ink: PAL.ink,
    lw: 5.2,
    drop: { dx: 2.2, dy: 3.6, color: rgba(PAL.ink, 0.42) },
    inside: (c) => {
      c.strokeStyle = rgba('#d4ded8', 0.9);
      c.lineWidth = 2.8;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(40, 124);
      c.lineTo(40, 66);
      c.quadraticCurveTo(46, 54, 58, 53);
      c.lineTo(138, 53);
      c.stroke();
      c.strokeStyle = rgba(PAL.amber, 0.8);
      c.lineWidth = 2.4;
      c.beginPath();
      c.moveTo(132, 53);
      c.quadraticCurveTo(148, 56, 152, 68);
      c.stroke();
    },
  });
  // fuel tank / body housing
  shape(ctx, (c) => traceRound(c, 48, 76, 84, 52, 8), {
    fill: '#b5562c',
    ink: PAL.ink,
    lw: 6,
    drop: { dx: 2.8, dy: 4.6, color: rgba(PAL.ink, 0.46) },
    inside: (c) => {
      const g = linear(c, 0, 0, 0, 52, [
        [0, rgba('#f08a52', 0.95)],
        [0.35, rgba('#c9682f', 0.6)],
        [0.8, rgba('#7c3218', 0.9)],
        [1, rgba('#4a1e10', 0.95)],
      ]);
      c.fillStyle = g;
      c.fillRect(0, 0, 84, 52);
      // vent slots
      c.fillStyle = rgba('#2a130c', 0.92);
      for (let i = 0; i < 5; i += 1) c.fillRect(8, 12 + i * 6, 30, 3.4);
      c.strokeStyle = rgba('#f0b080', 0.8);
      c.lineWidth = 2;
      c.strokeRect(7, 11, 32, 29);
      // cream label
      c.fillStyle = '#f4e9cf';
      c.beginPath();
      c.roundRect(46, 12, 30, 20, 3);
      c.fill();
      c.strokeStyle = PAL.ink;
      c.lineWidth = 2.6;
      c.stroke();
      c.fillStyle = '#1b1c14';
      c.beginPath();
      c.moveTo(60, 15);
      c.lineTo(66, 22);
      c.lineTo(61, 21.6);
      c.lineTo(64, 28);
      c.lineTo(55, 23);
      c.lineTo(60, 22.4);
      c.lineTo(55, 16.6);
      c.closePath();
      c.fill();
      c.fillRect(48, 26, 26, 2.4);
      // gauges
      c.fillStyle = '#f4e9cf';
      c.beginPath();
      c.arc(72, 42, 8, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = PAL.ink;
      c.lineWidth = 2.6;
      c.stroke();
      c.strokeStyle = '#e24a32';
      c.lineWidth = 2.2;
      c.beginPath();
      c.moveTo(72, 42);
      c.lineTo(77, 37);
      c.stroke();
      c.fillStyle = PAL.amber;
      c.beginPath();
      c.arc(52, 42, 4.4, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = PAL.ink;
      c.lineWidth = 2;
      c.stroke();
      // highlight + grime
      c.strokeStyle = rgba('#ffd9b8', 0.85);
      c.lineWidth = 3.4;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(8, 8);
      c.lineTo(40, 7);
      c.stroke();
      c.fillStyle = rgba('#2a130c', 0.7);
      c.beginPath();
      c.ellipse(74, 48, 10, 5, 0.2, 0, Math.PI * 2);
      c.fill();
    },
  });
  // engine top / cylinder head
  shape(ctx, (c) => traceRound(c, 58, 62, 42, 18, 5), {
    fill: '#4b5c59',
    ink: PAL.ink,
    lw: 5,
    drop: { dx: 1.8, dy: 3, color: rgba(PAL.ink, 0.42) },
    inside: (c) => {
      c.fillStyle = rgba('#d4ded8', 0.9);
      c.fillRect(4, 3, 34, 4);
      c.fillStyle = rgba('#0d1513', 0.9);
      for (let i = 0; i < 4; i += 1) c.fillRect(8 + i * 7, 9, 4, 6);
    },
  });
  // fuel cap + pull cord
  shape(ctx, (c) => traceRound(c, 104, 58, 16, 10, 4), { fill: PAL.brass, ink: PAL.ink, lw: 3.8 });
  shape(ctx, (c) => traceTube(c, [[46, 84], [32, 90], [30, 104]], [4, 3.6, 3.2], 5), { fill: '#2c3436', ink: PAL.ink, lw: 3.2 });
  shape(ctx, (c) => traceBlob(c, 30, 106, 5.4, 5.4, 3, 0.1, 8), { fill: '#e8c34a', ink: PAL.ink, lw: 3 });
  // exhaust pipe with heat shield
  shape(ctx, (c) => traceTube(c, [[136, 78], [146, 60], [152, 44]], [7, 6.4, 6], 6), {
    fill: '#4b5c59',
    ink: PAL.ink,
    lw: 4.8,
    inside: (c) => {
      c.strokeStyle = rgba('#d4ded8', 0.9);
      c.lineWidth = 2.8;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(134, 74);
      c.lineTo(148, 46);
      c.stroke();
      c.fillStyle = rgba('#a4552f', 0.85);
      c.beginPath();
      c.ellipse(142, 62, 5, 8, 0.5, 0, Math.PI * 2);
      c.fill();
    },
  });
  shape(ctx, (c) => traceRound(c, 138, 58, 16, 14, 4), { fill: '#68797a', ink: PAL.ink, lw: 3.6 });
  // exhaust smoke
  for (const [sx, sy, sr, a] of [[152, 38, 9, 0.34], [162, 28, 11, 0.24], [172, 20, 11, 0.16]] as const) {
    ctx.save();
    ctx.globalAlpha = a;
    shape(ctx, (c) => traceBlob(c, sx, sy, sr, sr * 0.8, sx, 0.24, 9), { fill: '#c9d6d0', ink: rgba(PAL.ink, 0.36), lw: 2.4 });
    ctx.restore();
  }
  // cable drum + trailing cable
  ctx.save();
  ctx.strokeStyle = PAL.ink;
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.ellipse(162, 114, 14, 11, 0.1, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = '#2c3436';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.ellipse(162, 114, 14, 11, 0.1, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = rgba('#8fa39d', 0.8);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(162, 114, 14, 11, 0.1, 3.4, 5.4);
  ctx.stroke();
  ctx.restore();
  shape(ctx, (c) => traceTube(c, [[168, 116], [176, 130], [172, 146], [178, 154]], [4.4, 4, 3.8, 3.6], 7), { fill: '#2c3436', ink: PAL.ink, lw: 3.4 });
  shape(ctx, (c) => traceRound(c, 174, 150, 10, 8, 2.4), { fill: PAL.amber, ink: PAL.ink, lw: 3 });
  // hazard base strip
  ctx.save();
  ctx.beginPath();
  ctx.rect(24, 130, 144, 9);
  ctx.clip();
  hazardBand(ctx, 24, 130, 144, 9, '#e8c34a', '#1b1c14', 9);
  ctx.restore();
  // little fuel can
  shape(ctx, (c) => traceRound(c, 12, 104, 22, 30, 5), {
    fill: '#6f7046',
    ink: PAL.ink,
    lw: 4.4,
    drop: { dx: 1.8, dy: 3, color: rgba(PAL.ink, 0.42) },
    inside: (c) => {
      c.fillStyle = rgba('#959564', 0.9);
      c.fillRect(3, 3, 5, 22);
      c.fillStyle = '#e8c34a';
      c.fillRect(2, 12, 18, 4);
      c.fillStyle = PAL.ink;
      c.fillRect(3, 7, 6, 2.4);
    },
  });
  shape(ctx, (c) => traceTube(c, [[22, 104], [26, 96], [34, 94]], [3.4, 3, 2.8], 5), { fill: '#4a5c58', ink: PAL.ink, lw: 3 });
  // wet glints + grass
  strokeLine(ctx, [[60, 82], [92, 80]], { color: rgba(PAL.tealWet, 0.8), lw: 3.4 });
  grassClump(ctx, 22, 156, 22, 7, 22, 4);
  grassClump(ctx, 166, 156, 22, 7, 22, 7);
  sparkle(ctx, 104, 44, 4, PAL.gold, 0.85);
  sparkle(ctx, 58, 108, 3.2, PAL.gold, 0.75);
}

/* ================================================================== */
/* OPTIONAL GAMEPLAY DRESSING                                          */
/* ================================================================== */

function drawTrap(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  softShadow(ctx, 66, 84, 54, 10, 0.44);
  // chain + anchor stake
  const chainPts: Pt[] = [[20, 74], [10, 82], [4, 76]];
  shape(ctx, (c) => traceTube(c, [[28, 78], [18, 86], [10, 80]], [2.8, 2.6, 2.4], 5), { fill: '#4b5c59', ink: PAL.ink, lw: 3.2 });
  for (let i = 0; i < 4; i += 1) {
    ctx.save();
    ctx.translate(22 - i * 5.6, 78 + i * 1.6);
    ctx.rotate(0.4 + i * 0.3);
    ctx.strokeStyle = PAL.ink;
    ctx.lineWidth = 4.6;
    ctx.beginPath();
    ctx.ellipse(0, 0, 4.4, 2.8, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = '#8a9996';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.ellipse(0, 0, 4.4, 2.8, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
  void chainPts;
  // base plate / mechanism
  shape(ctx, (c) => traceBlob(c, 68, 72, 40, 15, 4, 0.1, 12), {
    fill: '#3a4749',
    ink: PAL.ink,
    lw: 5.4,
    drop: { dx: 2.4, dy: 4, color: rgba(PAL.ink, 0.46) },
    inside: (c) => {
      c.fillStyle = rgba('#8fa39d', 0.9);
      c.beginPath();
      c.ellipse(58, 66, 26, 6, -0.06, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = rgba('#0d1513', 0.85);
      c.beginPath();
      c.ellipse(72, 78, 30, 6, 0.06, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = rgba(PAL.ink, 0.85);
      c.lineWidth = 2.6;
      c.beginPath();
      c.moveTo(44, 70);
      c.quadraticCurveTo(68, 60, 92, 70);
      c.stroke();
    },
  });
  // spring coil
  for (let i = 0; i < 4; i += 1) {
    ctx.save();
    ctx.translate(100 - i * 3.4, 64 + i * 6.6);
    ctx.strokeStyle = PAL.ink;
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.ellipse(0, 0, 9, 4.4, -0.3, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = '#c99a45';
    ctx.lineWidth = 3.6;
    ctx.beginPath();
    ctx.ellipse(0, 0, 9, 4.4, -0.3, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
  // open jaws — two toothed arcs
  const jaw = (side: -1 | 1) => {
    const pts: Pt[] = side < 0
      ? [[36, 68], [22, 56], [22, 42], [32, 34], [42, 34]]
      : [[100, 68], [114, 56], [114, 42], [104, 34], [94, 34]];
    shape(ctx, (c) => traceTube(c, pts, [7.4, 7, 6.4, 6, 5.6], 8), {
      fill: '#8a9996',
      ink: PAL.ink,
      lw: 4.8,
      drop: { dx: 2, dy: 3.4, color: rgba(PAL.ink, 0.44) },
      inside: (c) => {
        c.strokeStyle = rgba('#f6f8f2', 0.95);
        c.lineWidth = 2.8;
        c.lineCap = 'round';
        c.beginPath();
        c.moveTo(pts[0][0] + side * 2, pts[0][1] - 3);
        c.quadraticCurveTo(pts[1][0], pts[1][1] - 4, pts[2][0], pts[2][1]);
        c.stroke();
        c.strokeStyle = rgba('#3a4749', 0.9);
        c.lineWidth = 3;
        c.beginPath();
        c.moveTo(pts[0][0] - side * 2, pts[0][1] + 4);
        c.quadraticCurveTo(pts[1][0], pts[1][1] + 4, pts[2][0], pts[2][1] + 4);
        c.stroke();
      },
    });
    // teeth along the inner edge
    for (let i = 0; i < 4; i += 1) {
      const tx = side < 0 ? 34 + i * 4.6 : 96 - i * 4.6;
      const ty = 42 + (i % 2) * 4;
      shape(ctx, (c) => tracePoly(c, [[tx - 3.4, ty], [tx + side * 8.6, ty + 3 + (i % 2) * 2], [tx + 3.4, ty + 7.6]], true), {
        fill: '#e8e2ce',
        ink: PAL.ink,
        lw: 2.4,
      });
    }
  };
  jaw(-1);
  jaw(1);
  // trigger plate + amber warning strip
  shape(ctx, (c) => traceBlob(c, 68, 68, 12, 7, 3, 0.1, 10), {
    fill: '#c99a45',
    ink: PAL.ink,
    lw: 3.6,
    inside: (c) => {
      c.fillStyle = rgba('#ffe6a0', 0.9);
      c.beginPath();
      c.ellipse(-2.6, -2, 5, 2.6, -0.3, 0, Math.PI * 2);
      c.fill();
    },
  });
  // warning flag on a stake behind
  shape(ctx, (c) => traceTube(c, [[108, 78], [110, 48], [106, 26]], [3, 2.6, 2.2], 5), { fill: '#4a5c58', ink: PAL.ink, lw: 3.2 });
  shape(ctx, (c) => traceSmooth(c, [[104, 30], [116, 34], [123, 40], [116, 45], [104, 44]], true), {
    fill: '#e8c34a',
    ink: PAL.ink,
    lw: 3.8,
    drop: { dx: 1.4, dy: 2.4, color: rgba(PAL.ink, 0.42) },
    inside: (c) => {
      c.fillStyle = '#1b1c14';
      c.beginPath();
      c.moveTo(12, 5);
      c.lineTo(18, 12);
      c.lineTo(13, 11.6);
      c.lineTo(15, 17);
      c.lineTo(7, 13);
      c.lineTo(12, 12.4);
      c.lineTo(7, 7);
      c.closePath();
      c.fill();
    },
  });
  // amber rim + wet glints + grass
  strokeLine(ctx, [[34, 34], [112, 34]], { color: rgba(PAL.amberLight, 0.9), lw: 3.2 });
  strokeLine(ctx, [[58, 62], [80, 62]], { color: rgba(PAL.tealWet, 0.85), lw: 3 });
  grassClump(ctx, 26, 90, 18, 6, 18, 4);
  grassClump(ctx, 112, 90, 18, 6, 18, 8);
  sparkle(ctx, 68, 56, 4, PAL.gold, 0.85);
}

function drawDecoy(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  softShadow(ctx, 66, 106, 48, 9, 0.44);
  // tripod legs
  for (const [fx, fy] of [[30, 104], [102, 104], [68, 110]] as const) {
    shape(ctx, (c) => traceTube(c, [[68, 68], [(68 + fx) / 2, (68 + fy) / 2 - 4], [fx, fy]], [5, 4.4, 4], 6), {
      fill: '#3a4a44',
      ink: PAL.ink,
      lw: 4.2,
      drop: { dx: 1.6, dy: 2.8, color: rgba(PAL.ink, 0.42) },
      inside: (c) => {
        c.strokeStyle = rgba('#8fa39d', 0.9);
        c.lineWidth = 2.2;
        c.beginPath();
        c.moveTo(66, 72);
        c.lineTo(fx + 2, fy - 6);
        c.stroke();
      },
    });
  }
  // emitter body
  shape(ctx, (c) => traceRound(c, 42, 42, 52, 40, 10), {
    fill: '#3a4749',
    ink: PAL.ink,
    lw: 5.6,
    drop: { dx: 2.4, dy: 4, color: rgba(PAL.ink, 0.46) },
    inside: (c) => {
      c.fillStyle = '#22302f';
      c.beginPath();
      c.roundRect(5, 5, 42, 30, 7);
      c.fill();
      c.strokeStyle = rgba('#8fa39d', 0.9);
      c.lineWidth = 2.8;
      c.stroke();
      // chaos emblem — amber dino eye / spiral
      c.fillStyle = '#ffd166';
      c.beginPath();
      c.moveTo(26, 12);
      c.quadraticCurveTo(38, 12, 42, 20);
      c.quadraticCurveTo(38, 28, 26, 28);
      c.quadraticCurveTo(18, 28, 16, 20);
      c.quadraticCurveTo(18, 12, 26, 12);
      c.closePath();
      c.fill();
      c.strokeStyle = PAL.ink;
      c.lineWidth = 2.6;
      c.stroke();
      c.fillStyle = '#3a1c18';
      c.beginPath();
      c.ellipse(30, 20, 4.6, 6.4, 0, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = PAL.amber;
      c.beginPath();
      c.ellipse(30, 20, 1.8, 5, 0, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = PAL.white;
      c.beginPath();
      c.arc(27.6, 17.4, 1.8, 0, Math.PI * 2);
      c.fill();
      // corner LEDs
      for (const [lx, ly, col] of [[10, 10, PAL.amber], [42, 10, PAL.tealWet], [10, 30, PAL.alarm], [42, 30, PAL.amber]] as const) {
        c.fillStyle = col;
        c.beginPath();
        c.arc(lx, ly, 2.4, 0, Math.PI * 2);
        c.fill();
        c.strokeStyle = PAL.ink;
        c.lineWidth = 1.6;
        c.stroke();
      }
    },
  });
  // antenna + beacon
  shape(ctx, (c) => traceTube(c, [[78, 44], [84, 28], [88, 18]], [3.2, 2.4, 1.8], 6), { fill: '#2c3436', ink: PAL.ink, lw: 3.2 });
  shape(ctx, (c) => traceBlob(c, 88, 16, 4.6, 4.6, 3, 0.1, 8), {
    fill: PAL.gold,
    ink: PAL.ink,
    lw: 2.8,
    inside: (c) => {
      c.fillStyle = PAL.white;
      c.beginPath();
      c.arc(-1.4, -1.4, 1.8, 0, Math.PI * 2);
      c.fill();
    },
  });
  lampHalo(ctx, 88, 16, 13, PAL.gold, 0.62);
  // speaker grille
  for (let i = 0; i < 4; i += 1) {
    shape(ctx, (c) => traceRound(c, 48, 50 + i * 4.6, 22, 2.8, 1.4), { fill: rgba('#0d1513', 0.92) });
  }
  // side handle
  shape(ctx, (c) => traceTube(c, [[42, 58], [34, 62], [36, 72]], [4, 3.6, 3.4], 5), { fill: '#68797a', ink: PAL.ink, lw: 3.4 });
  // emitting lure rings (sound + light)
  for (let k = 0; k < 3; k += 1) {
    const rr = 32 + k * 9;
    ctx.save();
    ctx.strokeStyle = rgba(PAL.ink, 0.4);
    ctx.lineWidth = 6 - k;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(68, 64, rr, -2.2, -0.9);
    ctx.stroke();
    ctx.strokeStyle = rgba(k === 1 ? PAL.tealWet : PAL.gold, 0.9 - k * 0.2);
    ctx.lineWidth = 3.4 - k * 0.6;
    ctx.beginPath();
    ctx.arc(68, 64, rr, -2.2, -0.9);
    ctx.stroke();
    ctx.restore();
  }
  // ground cable
  shape(ctx, (c) => traceTube(c, [[42, 74], [24, 84], [14, 96], [6, 106]], [3.4, 3, 2.8, 2.6], 7), { fill: '#1f2626', ink: PAL.ink, lw: 3.2 });
  // hazard base ring
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(68, 104, 34, 7, 0, 0, Math.PI * 2);
  ctx.clip();
  hazardBand(ctx, 30, 96, 76, 16, '#e8c34a', '#1b1c14', 8);
  ctx.restore();
  ctx.save();
  ctx.strokeStyle = PAL.ink;
  ctx.lineWidth = 3.4;
  ctx.beginPath();
  ctx.ellipse(68, 104, 34, 7, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
  grassClump(ctx, 26, 114, 16, 5, 16, 4);
  grassClump(ctx, 110, 114, 16, 5, 16, 8);
  for (const [sx, sy] of [[34, 30], [112, 42], [86, 20]] as const) sparkle(ctx, sx, sy, 4, PAL.gold, 0.88);
}

/* ================================================================== */
/* EXTRAS: pickups, beacons, FX                                        */
/* ================================================================== */

function drawArchive(ctx: CanvasRenderingContext2D, w: number, h: number, variant: number | null): void {
  // soft magical glow behind
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const accents = ['#f2b33d', '#6fb3a9', '#e24a32'];
  const accent = variant == null ? '#f2b33d' : accents[Math.floor(variant / 3) % 3];
  const g = ctx.createRadialGradient(55, 56, 2, 55, 56, 46);
  g.addColorStop(0, rgba(accent, 0.55));
  g.addColorStop(0.55, rgba(accent, 0.22));
  g.addColorStop(1, rgba(accent, 0));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 110, 100);
  ctx.restore();
  softShadow(ctx, 55, 90, 34, 8, 0.36);
  // folder back
  shape(ctx, (c) => traceSmooth(c, [[26, 36], [40, 28], [74, 28], [84, 36], [86, 82], [74, 86], [32, 86], [24, 80]], true), {
    fill: '#d9a63c',
    ink: PAL.ink,
    lw: 5.4,
    drop: { dx: 2.2, dy: 3.8, color: rgba(PAL.ink, 0.44) },
    inside: (c) => {
      c.fillStyle = rgba('#f6d27a', 0.95);
      c.beginPath();
      c.moveTo(28, 40);
      c.lineTo(41, 32);
      c.lineTo(74, 32);
      c.lineTo(82, 39);
      c.lineTo(82, 48);
      c.lineTo(30, 48);
      c.closePath();
      c.fill();
      c.strokeStyle = rgba('#8a5a1e', 0.9);
      c.lineWidth = 2.8;
      c.beginPath();
      c.moveTo(26, 44);
      c.lineTo(86, 44);
      c.stroke();
    },
  });
  // tape cassette peeking out of the folder
  shape(ctx, (c) => traceRound(c, 36, 34, 40, 28, 4), {
    fill: '#1f2425',
    ink: PAL.ink,
    lw: 4.4,
    drop: { dx: 1.6, dy: 2.6, color: rgba(PAL.ink, 0.44) },
    inside: (c) => {
      c.fillStyle = '#f4e9cf';
      c.beginPath();
      c.roundRect(5, 5, 30, 14, 3);
      c.fill();
      c.strokeStyle = PAL.ink;
      c.lineWidth = 2.2;
      c.stroke();
      c.fillStyle = accent;
      c.beginPath();
      c.roundRect(6, 17, 28, 4, 1.4);
      c.fill();
      c.fillStyle = '#2c3436';
      c.beginPath();
      c.arc(14, 11, 4.4, 0, Math.PI * 2);
      c.fill();
      c.beginPath();
      c.arc(27, 11, 4.4, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = '#f4e9cf';
      c.beginPath();
      c.arc(14, 11, 2, 0, Math.PI * 2);
      c.fill();
      c.beginPath();
      c.arc(27, 11, 2, 0, Math.PI * 2);
      c.fill();
    },
  });
  // paper sheet + text lines
  shape(ctx, (c) => traceSmooth(c, [[50, 42], [80, 42], [86, 52], [86, 82], [56, 84], [46, 78], [46, 50]], true), {
    fill: '#f4e9cf',
    ink: PAL.ink,
    lw: 4.6,
    drop: { dx: 2, dy: 3.2, color: rgba(PAL.ink, 0.44) },
    inside: (c) => {
      c.fillStyle = rgba('#cbb78d', 0.9);
      c.fillRect(8, 12, 26, 2.6);
      c.fillRect(8, 18, 20, 2.4);
      c.fillRect(8, 24, 24, 2.4);
      c.fillRect(8, 30, 14, 2.4);
      c.fillStyle = accent;
      c.beginPath();
      c.roundRect(7, 4, 12, 4, 1.4);
      c.fill();
    },
  });
  // stamp / chapter pips
  if (variant != null) {
    const ch = Math.floor(variant / 3) + 1;
    for (let i = 0; i < ch; i += 1) {
      shape(ctx, (c) => traceBlob(c, 68 + i * 7, 33, 3, 3, i + 2, 0.08, 8), { fill: accent, ink: PAL.ink, lw: 2 });
    }
  }
  // amber glow rays + sparkles
  for (let i = 0; i < 4; i += 1) {
    const a = -2.4 + i * 0.52;
    const r0 = 44;
    const r1 = 54 + (i % 2) * 5;
    strokeLine(ctx, [[55 + Math.cos(a) * r0, 54 + Math.sin(a) * r0], [55 + Math.cos(a) * r1, 54 + Math.sin(a) * r1]], { color: rgba(PAL.gold, 0.8), lw: 3.4, smooth: false });
  }
  for (const [sx, sy, sr] of [[22, 32, 4], [88, 28, 4.4], [96, 60, 3.4], [16, 68, 3.6]] as const) sparkle(ctx, sx, sy, sr, i2(sx) ? PAL.gold : PAL.white, 0.92);
}
function i2(n: number): boolean {
  return n % 2 === 0;
}

function drawCheckpointBeacon(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const g = ctx.createRadialGradient(55, 52, 2, 55, 52, 52);
  g.addColorStop(0, rgba(PAL.gold, 0.6));
  g.addColorStop(0.5, rgba(PAL.amber, 0.24));
  g.addColorStop(1, rgba(PAL.amber, 0));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 110, 150);
  ctx.restore();
  softShadow(ctx, 55, 136, 38, 8, 0.42);
  // concrete base
  concreteBase(ctx, 26, 9, 134, 55, '#4a5a56');
  // short post
  shape(ctx, (c) => traceRound(c, 46, 88, 18, 48, 5), {
    fill: '#3a4a44',
    ink: PAL.ink,
    lw: 5.2,
    drop: { dx: 2, dy: 3.4, color: rgba(PAL.ink, 0.42) },
    inside: (c) => {
      c.fillStyle = rgba('#8fa39d', 0.9);
      c.fillRect(3, 4, 4.6, 38);
      c.fillStyle = rgba(PAL.amber, 0.85);
      c.fillRect(3, 18, 4.6, 16);
      c.save();
      c.beginPath();
      c.rect(0, 34, 18, 10);
      c.clip();
      hazardBand(c, 0, 34, 18, 10, '#e8c34a', '#1b1c14', 7);
      c.restore();
    },
  });
  // chevron sign plate pointing up
  shape(ctx, (c) => traceRound(c, 24, 58, 62, 32, 7), {
    fill: '#16322f',
    ink: PAL.ink,
    lw: 5.2,
    drop: { dx: 2.2, dy: 3.8, color: rgba(PAL.ink, 0.46) },
    inside: (c) => {
      c.strokeStyle = '#f2b33d';
      c.lineWidth = 3.4;
      c.beginPath();
      c.roundRect(4, 4, 54, 24, 4);
      c.stroke();
      // double chevron
      for (let k = 0; k < 2; k += 1) {
        c.strokeStyle = k === 0 ? '#ffd166' : '#f2b33d';
        c.lineWidth = 5.4;
        c.lineCap = 'round';
        c.lineJoin = 'round';
        c.beginPath();
        c.moveTo(18 + k * 0 + 0, 19 - k * 6 + 4);
        c.lineTo(31, 10 - k * 6 + 4);
        c.lineTo(44, 19 - k * 6 + 4);
        c.stroke();
      }
      c.fillStyle = PAL.cream;
      c.beginPath();
      c.arc(53, 10, 3, 0, Math.PI * 2);
      c.fill();
    },
  });
  // lantern on top
  shape(ctx, (c) => traceRound(c, 44, 40, 22, 22, 5), {
    fill: '#3a4749',
    ink: PAL.ink,
    lw: 4.8,
    drop: { dx: 2, dy: 3.2, color: rgba(PAL.ink, 0.44) },
    inside: (c) => {
      c.fillStyle = '#ffd166';
      c.beginPath();
      c.roundRect(5, 5, 12, 12, 4);
      c.fill();
      c.fillStyle = rgba(PAL.white, 0.95);
      c.beginPath();
      c.ellipse(9, 9, 3.4, 2.6, -0.4, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = rgba(PAL.ink, 0.9);
      c.lineWidth = 2.4;
      c.beginPath();
      c.moveTo(11, 20);
      c.lineTo(11, 4);
      c.stroke();
    },
  });
  shape(ctx, (c) => traceSmooth(c, [[40, 40], [42, 32], [55, 28], [68, 32], [70, 40]], true), {
    fill: '#2c3a38',
    ink: PAL.ink,
    lw: 4.2,
  });
  shape(ctx, (c) => traceBlob(c, 55, 27, 4.4, 4, 3, 0.1, 8), { fill: PAL.brass, ink: PAL.ink, lw: 2.6 });
  lampHalo(ctx, 55, 48, 38, PAL.gold, 0.78);
  // light ring on the ground
  ctx.save();
  ctx.globalAlpha = 0.75;
  ctx.strokeStyle = rgba(PAL.ink, 0.7);
  ctx.lineWidth = 6.4;
  ctx.beginPath();
  ctx.ellipse(55, 132, 34, 9, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = PAL.gold;
  ctx.lineWidth = 3.6;
  ctx.beginPath();
  ctx.ellipse(55, 132, 34, 9, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
  grassClump(ctx, 28, 140, 16, 5, 16, 4);
  grassClump(ctx, 84, 140, 16, 5, 16, 7);
  for (const [sx, sy] of [[26, 38], [86, 42], [55, 14]] as const) sparkle(ctx, sx, sy, 4, PAL.gold, 0.9);
}

function drawMedkit(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const g = ctx.createRadialGradient(55, 58, 2, 55, 58, 46);
  g.addColorStop(0, rgba('#ffd166', 0.5));
  g.addColorStop(0.6, rgba('#ffd166', 0.16));
  g.addColorStop(1, rgba('#ffd166', 0));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 110, 100);
  ctx.restore();
  softShadow(ctx, 55, 88, 38, 8, 0.42);
  // box
  shape(ctx, (c) => traceRound(c, 20, 38, 70, 48, 8), {
    fill: '#f4e9cf',
    ink: PAL.ink,
    lw: 5.6,
    drop: { dx: 2.4, dy: 4, color: rgba(PAL.ink, 0.44) },
    inside: (c) => {
      const gr = linear(c, 0, 0, 0, 48, [
        [0, rgba('#fff9e9', 0.98)],
        [0.5, rgba('#f0e5ca', 0.9)],
        [1, rgba('#cbb78d', 0.95)],
      ]);
      c.fillStyle = gr;
      c.fillRect(0, 0, 70, 48);
      // lid seam
      c.strokeStyle = rgba(PAL.ink, 0.85);
      c.lineWidth = 3;
      c.beginPath();
      c.moveTo(2, 16);
      c.lineTo(68, 16);
      c.stroke();
      c.fillStyle = rgba(PAL.amber, 0.9);
      c.fillRect(3, 17.6, 64, 3);
      // red cross
      c.fillStyle = '#e24a32';
      c.beginPath();
      c.roundRect(27, 23, 16, 19, 3);
      c.fill();
      c.beginPath();
      c.roundRect(23, 27, 24, 11, 3);
      c.fill();
      c.strokeStyle = PAL.ink;
      c.lineWidth = 2.8;
      c.beginPath();
      c.roundRect(27, 23, 16, 19, 3);
      c.stroke();
      c.beginPath();
      c.roundRect(23, 27, 24, 11, 3);
      c.stroke();
      // glow highlight
      c.fillStyle = rgba(PAL.white, 0.85);
      c.beginPath();
      c.ellipse(44, 25, 6, 2.4, -0.2, 0, Math.PI * 2);
      c.fill();
    },
  });
  // handle
  shape(ctx, (c) => traceTube(c, [[40, 38], [42, 28], [55, 25], [68, 28], [70, 38]], [4.4, 4.4, 4.4, 4.4, 4.4], 7), {
    fill: '#3a4749',
    ink: PAL.ink,
    lw: 4.4,
    drop: { dx: 1.4, dy: 2.4, color: rgba(PAL.ink, 0.4) },
    inside: (c) => {
      c.strokeStyle = rgba('#d4ded8', 0.9);
      c.lineWidth = 2.2;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(42, 36);
      c.quadraticCurveTo(44, 27, 55, 24);
      c.quadraticCurveTo(66, 27, 68, 36);
      c.stroke();
    },
  });
  // latches
  for (const lx of [28, 74]) shape(ctx, (c) => traceRound(c, lx, 36, 8, 10, 2.4), { fill: PAL.brass, ink: PAL.ink, lw: 2.8 });
  // little green plus mark + sparkles
  for (const [sx, sy, sr] of [[14, 40, 4], [94, 46, 4.4], [86, 24, 3.6], [18, 66, 3.4]] as const) sparkle(ctx, sx, sy, sr, sx % 2 ? PAL.gold : PAL.white, 0.9);
  grassClump(ctx, 22, 92, 14, 4, 14, 4);
  grassClump(ctx, 88, 92, 14, 4, 14, 7);
}

function drawElectricArc(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const g = ctx.createRadialGradient(80, 80, 2, 80, 80, 72);
  g.addColorStop(0, rgba('#fff6c0', 0.9));
  g.addColorStop(0.3, rgba('#ffe08a', 0.55));
  g.addColorStop(0.65, rgba('#6fb3a9', 0.28));
  g.addColorStop(1, rgba('#6fb3a9', 0));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 160, 160);
  ctx.restore();
  // branching arcs
  for (let i = 0; i < 7; i += 1) {
    const a = (i / 7) * Math.PI * 2 + 0.3;
    const r = 52 + (i % 3) * 12;
    lightning(ctx, 80, 80, 80 + Math.cos(a) * r, 80 + Math.sin(a) * r * 0.86, i + 2, i % 2 ? PAL.gold : PAL.tealWet, PAL.white, 4.4 - (i % 2));
  }
  impactBurst(ctx, 80, 80, 22, 7, 'electric', 10);
  sparkCluster(ctx, 80, 80, 34, 9, PAL.gold);
  for (let i = 0; i < 8; i += 1) {
    const a = i * 0.82 + 0.4;
    sparkle(ctx, 80 + Math.cos(a) * (42 + (i % 3) * 9), 80 + Math.sin(a) * (40 + (i % 2) * 10), 4.4, i % 2 ? PAL.gold : PAL.white, 0.9);
  }
}

/* props definitions are registered in props-registry.ts (part 2) */

/* ================================================================== */
/* VISITOR CENTRE INTERIOR                                             */
/* ================================================================== */

const INT = {
  wood: '#6b4a2b',
  woodHi: '#bd8249',
  woodMid: '#8a5a35',
  woodDeep: '#3f2a17',
  walnut: '#4a3220',
  teal: '#2f5f5c',
  tealDeep: '#1c3835',
  tealHi: '#6fb3a9',
  rust: '#a4552f',
  rustHi: '#d07a3f',
  cream: '#f4e9cf',
  paper: '#e8d9b8',
  steel: '#8fa39d',
  steelHi: '#e0eae5',
  steelShade: '#4b5c59',
  steelDeep: '#2c3a38',
  brass: '#c99a45',
  brassHi: '#ffe6a0',
  brassShade: '#86622a',
  ink: '#07110d',
};

/** A soft warm pool of light on the floor / surface (additive). */
function warmPool(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, alpha = 0.4, color = PAL.amber): void {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const g = ctx.createRadialGradient(x, y, 2, x, y, rx);
  g.addColorStop(0, rgba(color, alpha));
  g.addColorStop(0.55, rgba(color, alpha * 0.36));
  g.addColorStop(1, rgba(color, 0));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawWallPanel(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  // base wall
  ctx.fillStyle = '#203a36';
  ctx.fillRect(0, 0, 512, 240);
  // upper plaster with subtle damask pattern
  shape(ctx, (c) => tracePoly(c, [[0, 16], [512, 16], [512, 148], [0, 148]], true), {
    fill: '#254440',
    inside: (c) => {
      const g = linear(c, 0, 16, 0, 148, [
        [0, rgba('#0b1a18', 0.75)],
        [0.45, rgba('#2f5f5c', 0.35)],
        [1, rgba('#0b1a18', 0.55)],
      ]);
      c.fillStyle = g;
      c.fillRect(0, 16, 512, 132);
      // damask diamonds
      c.strokeStyle = rgba('#3f7f7a', 0.32);
      c.lineWidth = 2.6;
      for (let x = 26; x < 512; x += 64) {
        for (let y = 44; y < 140; y += 44) {
          c.beginPath();
          c.moveTo(x, y - 14);
          c.lineTo(x + 14, y);
          c.lineTo(x, y + 14);
          c.lineTo(x - 14, y);
          c.closePath();
          c.stroke();
          c.beginPath();
          c.arc(x, y, 4.4, 0, Math.PI * 2);
          c.stroke();
        }
      }
      c.save();
      c.globalAlpha = 0.28;
      c.fillStyle = halftone(c, PAL.ink, 9, 1.8, 0.35);
      c.fillRect(0, 16, 512, 132);
      c.restore();
    },
  });
  // wainscot wood panels
  shape(ctx, (c) => tracePoly(c, [[0, 150], [512, 150], [512, 232], [0, 232]], true), {
    fill: INT.wood,
    ink: null,
    inside: (c) => {
      const g = linear(c, 0, 150, 0, 232, [
        [0, rgba('#8a5a35', 0.9)],
        [0.2, rgba('#6b4a2b', 0.7)],
        [0.85, rgba('#3a2817', 0.9)],
        [1, rgba('#1c120a', 0.95)],
      ]);
      c.fillStyle = g;
      c.fillRect(0, 150, 512, 82);
      // recessed panel frames
      for (let i = 0; i < 8; i += 1) {
        const x = 14 + i * 62;
        c.strokeStyle = rgba('#2c1d10', 0.9);
        c.lineWidth = 4;
        c.strokeRect(x, 162, 48, 54);
        c.strokeStyle = rgba('#d9a25e', 0.55);
        c.lineWidth = 2.6;
        c.beginPath();
        c.moveTo(x + 4, 166);
        c.lineTo(x + 44, 166);
        c.stroke();
        c.strokeStyle = rgba('#2c1d10', 0.7);
        c.beginPath();
        c.moveTo(x + 6, 212);
        c.lineTo(x + 42, 212);
        c.stroke();
      }
      // sheen
      c.strokeStyle = rgba(PAL.tealWet, 0.35);
      c.lineWidth = 4;
      c.beginPath();
      c.moveTo(20, 158);
      c.lineTo(500, 158);
      c.stroke();
    },
  });
  // chair rail
  shape(ctx, (c) => traceRound(c, -4, 142, 520, 14, 4), {
    fill: '#3a2817',
    ink: PAL.ink,
    lw: 4.4,
    inside: (c) => {
      c.fillStyle = rgba('#bd8249', 0.95);
      c.fillRect(2, 2, 516, 3.6);
      c.fillStyle = rgba(PAL.amber, 0.5);
      c.fillRect(2, 6, 516, 2);
      c.fillStyle = rgba('#0d0905', 0.9);
      c.fillRect(2, 10, 516, 3);
    },
  });
  // crown molding
  shape(ctx, (c) => traceRound(c, -4, 6, 520, 16, 4), {
    fill: '#33230f',
    ink: PAL.ink,
    lw: 4.6,
    inside: (c) => {
      c.fillStyle = rgba('#bd8249', 0.85);
      c.fillRect(2, 2, 516, 3.4);
      c.fillStyle = rgba('#0d0905', 0.9);
      c.fillRect(2, 11, 516, 3);
    },
  });
  // baseboard
  shape(ctx, (c) => traceRound(c, -4, 220, 520, 16, 4), {
    fill: '#241709',
    ink: PAL.ink,
    lw: 4.6,
    inside: (c) => {
      c.fillStyle = rgba('#8a5a35', 0.85);
      c.fillRect(2, 2, 516, 3.4);
      c.fillStyle = rgba('#bd8249', 0.55);
      c.fillRect(2, 6, 516, 2);
    },
  });
  // central framed fossil plaque
  shape(ctx, (c) => traceRound(c, 186, 34, 140, 92, 5), {
    fill: INT.brassShade,
    ink: PAL.ink,
    lw: 5.4,
    drop: { dx: 2.6, dy: 4.4, color: rgba(PAL.ink, 0.45) },
    inside: (c) => {
      c.fillStyle = '#16322f';
      c.beginPath();
      c.roundRect(9, 9, 122, 74, 3);
      c.fill();
      c.strokeStyle = rgba(PAL.amber, 0.9);
      c.lineWidth = 3;
      c.strokeRect(9, 9, 122, 74);
      // amber fern fossil
      c.strokeStyle = PAL.amber;
      c.lineWidth = 4;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(40, 74);
      c.quadraticCurveTo(60, 54, 86, 44);
      c.stroke();
      for (let k = 0; k < 6; k += 1) {
        const t = k / 5;
        const bx = 44 + t * 40;
        const by = 72 - t * 26;
        const l = 12 - k * 0.9;
        c.beginPath();
        c.moveTo(bx, by);
        c.lineTo(bx - 8, by - l);
        c.moveTo(bx, by);
        c.lineTo(bx + 8, by - l * 0.7);
        c.stroke();
      }
      // small dino silhouette
      c.fillStyle = PAL.gold;
      c.beginPath();
      c.moveTo(88, 62);
      c.quadraticCurveTo(96, 50, 110, 48);
      c.quadraticCurveTo(118, 48, 120, 54);
      c.lineTo(114, 58);
      c.quadraticCurveTo(110, 62, 104, 64);
      c.lineTo(100, 72);
      c.lineTo(94, 70);
      c.lineTo(98, 64);
      c.quadraticCurveTo(92, 66, 88, 62);
      c.closePath();
      c.fill();
      // stars
      for (const [sx, sy] of [[26, 22], [114, 20], [120, 72], [22, 68]] as const) sparkle(c, sx, sy, 3, PAL.gold, 0.85);
      c.strokeStyle = rgba(PAL.amberLight, 0.9);
      c.lineWidth = 2.4;
      c.strokeRect(9, 9, 122, 74);
      c.fillStyle = rgba(PAL.tealWet, 0.6);
      c.beginPath();
      c.moveTo(12, 16);
      c.lineTo(34, 12);
      c.lineTo(12, 48);
      c.closePath();
      c.fill();
    },
  });
  // brass corner rosettes on the frame
  for (const [bx, by] of [[192, 40], [320, 40], [192, 120], [320, 120]] as const) bolt(ctx, bx, by, 3.2);
  // wall sconces at either side
  for (const sx of [86, 426]) {
    warmPool(ctx, sx, 96, 66, 66, 0.5);
    shape(ctx, (c) => traceRound(c, sx - 9, 96, 18, 32, 6), {
      fill: INT.brassShade,
      ink: PAL.ink,
      lw: 4.2,
      drop: { dx: 1.6, dy: 2.6, color: rgba(PAL.ink, 0.44) },
      inside: (c) => {
        c.fillStyle = rgba(INT.brassHi, 0.95);
        c.fillRect(2.4, 3, 4, 24);
        c.fillStyle = rgba(PAL.ink, 0.9);
        c.fillRect(10, 3, 3, 26);
      },
    });
    shape(ctx, (c) => traceSmooth(c, [[sx - 20, 88], [sx, 74], [sx + 20, 88], [sx + 13, 98], [sx - 13, 98]], true), {
      fill: '#ffd166',
      ink: PAL.ink,
      lw: 4.6,
      drop: { dx: 1.8, dy: 3, color: rgba(PAL.ink, 0.44) },
      inside: (c) => {
        const g = linear(c, -20, 74, 20, 100, [
          [0, rgba('#fff6d0', 0.98)],
          [0.5, rgba('#ffd166', 0.95)],
          [1, rgba('#c8781e', 0.95)],
        ]);
        c.fillStyle = g;
        c.beginPath();
        c.moveTo(-20, 88);
        c.lineTo(0, 74);
        c.lineTo(20, 88);
        c.lineTo(13, 98);
        c.lineTo(-13, 98);
        c.closePath();
        c.fill();
        c.strokeStyle = rgba(PAL.ink, 0.85);
        c.lineWidth = 2.6;
        c.beginPath();
        c.moveTo(0, 74);
        c.lineTo(0, 98);
        c.stroke();
        c.fillStyle = rgba(PAL.white, 0.9);
        c.beginPath();
        c.ellipse(-7, 84, 4, 6, -0.3, 0, Math.PI * 2);
        c.fill();
      },
    });
    shape(ctx, (c) => traceBlob(c, sx, 70, 5, 5, 3, 0.1, 8), { fill: INT.brass, ink: PAL.ink, lw: 3 });
    lampHalo(ctx, sx, 88, 34, PAL.gold, 0.62);
  }
  // subtle ambient shadow at the base
  const baseG = linear(ctx, 0, 200, 0, 240, [
    [0, rgba(PAL.ink, 0)],
    [1, rgba(PAL.ink, 0.55)],
  ]);
  ctx.fillStyle = baseG;
  ctx.fillRect(0, 200, 512, 40);
  // wet tracks / scuffs near the base
  speckle(ctx, 0, 160, 512, 76, 40, 17, [PAL.ink, PAL.cream, PAL.amber], 0.6, 1.8, 0.35);
}

function drawDoorWood(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  softShadow(ctx, 75, 212, 62, 11, 0.44);
  // frame
  shape(ctx, (c) => traceRound(c, 12, 14, 126, 200, 8), {
    fill: '#3a2817',
    ink: PAL.ink,
    lw: 6.2,
    drop: { dx: 3, dy: 5, color: rgba(PAL.ink, 0.46) },
    inside: (c) => {
      c.fillStyle = rgba('#6b4a2b', 0.9);
      c.fillRect(6, 6, 114, 188);
      const g = linear(c, 12, 0, 126, 0, [
        [0, rgba('#1c120a', 0.85)],
        [0.2, rgba('#6b4a2b', 0.2)],
        [0.8, rgba('#bd8249', 0.5)],
        [1, rgba('#1c120a', 0.8)],
      ]);
      c.fillStyle = g;
      c.fillRect(6, 6, 114, 188);
    },
  });
  // amber transom window above the doors
  shape(ctx, (c) => traceRound(c, 28, 24, 94, 34, 5), {
    fill: '#ffd166',
    ink: PAL.ink,
    lw: 4.8,
    inside: (c) => {
      const g = linear(c, 0, 0, 94, 34, [
        [0, rgba('#fff6d0', 1)],
        [0.5, rgba('#ffd166', 0.95)],
        [1, rgba('#c8781e', 0.95)],
      ]);
      c.fillStyle = g;
      c.fillRect(0, 0, 94, 34);
      c.strokeStyle = rgba(PAL.ink, 0.9);
      c.lineWidth = 4;
      c.beginPath();
      c.moveTo(47, 0);
      c.lineTo(47, 34);
      c.stroke();
      c.beginPath();
      c.arc(47, 34, 22, Math.PI, 0);
      c.stroke();
      c.fillStyle = rgba(PAL.white, 0.5);
      c.beginPath();
      c.moveTo(8, 0);
      c.lineTo(22, 0);
      c.lineTo(8, 26);
      c.lineTo(0, 26);
      c.closePath();
      c.fill();
    },
  });
  lampHalo(ctx, 75, 40, 44, PAL.gold, 0.58);
  // two door leaves
  for (const [dx, mirror] of [[28, 1], [80, -1]] as const) {
    shape(ctx, (c) => traceRound(c, dx, 66, 42, 132, 4), {
      fill: INT.woodMid,
      ink: PAL.ink,
      lw: 5.4,
      drop: { dx: 1.8, dy: 3, color: rgba(PAL.ink, 0.42) },
      inside: (c) => {
        const g = linear(c, 0, 0, 42, 132, [
          [0, rgba('#c98a4e', 0.92)],
          [0.35, rgba('#8a5a35', 0.9)],
          [0.8, rgba('#5a3a20', 0.92)],
          [1, rgba('#3a2817', 0.95)],
        ]);
        c.fillStyle = g;
        c.fillRect(0, 0, 42, 132);
        // wood grain
        c.strokeStyle = rgba('#3a2414', 0.6);
        c.lineWidth = 2;
        for (let k = 0; k < 4; k += 1) {
          c.beginPath();
          c.moveTo(4 + k * 9, 6);
          c.bezierCurveTo(2 + k * 9, 42, 8 + k * 9, 88, 5 + k * 9, 128);
          c.stroke();
        }
        // raised panels
        c.fillStyle = rgba('#6b4a2b', 0.9);
        c.beginPath();
        c.roundRect(7, 10, 28, 50, 3);
        c.fill();
        c.strokeStyle = PAL.ink;
        c.lineWidth = 2.8;
        c.stroke();
        c.strokeStyle = rgba('#e0b478', 0.8);
        c.lineWidth = 2;
        c.beginPath();
        c.moveTo(10, 13);
        c.lineTo(32, 13);
        c.stroke();
        c.fillStyle = rgba('#6b4a2b', 0.9);
        c.beginPath();
        c.roundRect(7, 68, 28, 54, 3);
        c.fill();
        c.strokeStyle = PAL.ink;
        c.lineWidth = 2.8;
        c.stroke();
        c.strokeStyle = rgba('#e0b478', 0.8);
        c.lineWidth = 2;
        c.beginPath();
        c.moveTo(10, 71);
        c.lineTo(32, 71);
        c.stroke();
        // brass push plate + handle
        const hx = mirror > 0 ? 32 : 10;
        c.fillStyle = INT.brass;
        c.beginPath();
        c.roundRect(hx - 4, 62, 8, 28, 3);
        c.fill();
        c.strokeStyle = PAL.ink;
        c.lineWidth = 2.6;
        c.stroke();
        c.fillStyle = INT.brassHi;
        c.fillRect(hx - 2, 64, 2.4, 10);
        c.fillStyle = INT.brass;
        c.beginPath();
        c.arc(hx, 90, 5, 0, Math.PI * 2);
        c.fill();
        c.strokeStyle = PAL.ink;
        c.lineWidth = 2.4;
        c.stroke();
        // hinges
        for (const hy of [76, 130, 182]) {
          c.fillStyle = INT.brassShade;
          c.beginPath();
          c.roundRect(mirror > 0 ? -2 : 38, hy, 6, 12, 2);
          c.fill();
          c.strokeStyle = PAL.ink;
          c.lineWidth = 2;
          c.stroke();
        }
      },
    });
  }
  // center seam + kick plate
  ctx.fillStyle = rgba(PAL.ink, 0.9);
  ctx.fillRect(70, 68, 2.4, 130);
  for (const kx of [30, 82]) {
    shape(ctx, (c) => traceRound(c, kx, 178, 38, 16, 3), {
      fill: INT.brass,
      ink: PAL.ink,
      lw: 3.6,
      inside: (c) => {
        c.fillStyle = rgba(INT.brassHi, 0.9);
        c.fillRect(3, 2.4, 32, 2.6);
        c.fillStyle = rgba(INT.brassShade, 0.9);
        c.fillRect(3, 11, 32, 2.6);
      },
    });
  }
  // name plate above the doors
  shape(ctx, (c) => traceRound(c, 42, 60, 66, 14, 3), { fill: '#16322f', ink: PAL.ink, lw: 3.6 });
  tracked(ctx, '游客中心', 75, 67.4, 2.4, '700 9px "Songti SC", "STSong", serif', '#f2b33d');
  // light leaking under the doors + shadow
  warmPool(ctx, 75, 204, 60, 12, 0.55);
  ctx.save();
  ctx.fillStyle = rgba(PAL.amber, 0.9);
  ctx.fillRect(30, 198, 88, 3);
  ctx.restore();
  softShadow(ctx, 75, 214, 65, 10, 0.4);
  // scuffs & wet shoe marks
  for (const [sx, sy] of [[40, 206], [58, 210], [104, 208]] as const) {
    ctx.fillStyle = rgba(PAL.ink, 0.35);
    ctx.beginPath();
    ctx.ellipse(sx, sy, 8, 3.4, 0.2, 0, Math.PI * 2);
    ctx.fill();
  }
  sparkle(ctx, 118, 36, 4, PAL.gold, 0.85);
}

function drawReceptionDesk(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  softShadow(ctx, 150, 172, 136, 15, 0.46);
  // back shelving / key rack hint behind the counter
  shape(ctx, (c) => traceRound(c, 42, 26, 216, 60, 6), {
    fill: '#3a2817',
    ink: PAL.ink,
    lw: 5.4,
    drop: { dx: 2.4, dy: 4, color: rgba(PAL.ink, 0.44) },
    inside: (c) => {
      c.fillStyle = '#16322f';
      c.fillRect(6, 6, 204, 48);
      // little key cubbies with amber keys
      for (let i = 0; i < 8; i += 1) {
        const x = 12 + i * 25;
        c.fillStyle = rgba('#254440', 0.95);
        c.fillRect(x, 10, 21, 40);
        c.strokeStyle = rgba(PAL.ink, 0.9);
        c.lineWidth = 2;
        c.strokeRect(x, 10, 21, 40);
        c.fillStyle = PAL.brass;
        c.beginPath();
        c.arc(x + 10.5, 28, 4.4, 0, Math.PI * 2);
        c.fill();
        c.strokeStyle = PAL.ink;
        c.lineWidth = 2;
        c.stroke();
        c.fillStyle = PAL.amber;
        c.fillRect(x + 9.4, 31, 2.2, 8);
      }
      c.fillStyle = rgba('#0b1a18', 0.85);
      c.fillRect(6, 48, 204, 6);
      c.fillStyle = PAL.cream;
      c.beginPath();
      c.roundRect(78, 12, 86, 14, 3);
      c.fill();
      c.strokeStyle = PAL.ink;
      c.lineWidth = 2.4;
      c.stroke();
    },
  });
  tracked(ctx, 'KEY REGISTRY · 客房钥匙', 121, 19.6, 1.8, '700 7px "Songti SC", "STSong", serif', '#16322f');
  // desk top (3/4 view)
  shape(ctx, (c) => traceSmooth(c, [[18, 88], [34, 66], [122, 60], [266, 62], [284, 80], [282, 108], [270, 122], [30, 122], [16, 106]], true), {
    fill: '#2f5f5c',
    ink: PAL.ink,
    lw: 6.4,
    drop: { dx: 3, dy: 5, color: rgba(PAL.ink, 0.46) },
    inside: (c) => {
      // polished marble/teal top
      const g = linear(c, 20, 62, 280, 122, [
        [0, rgba('#6fb3a9', 0.92)],
        [0.4, rgba('#2f5f5c', 0.9)],
        [1, rgba('#142c2a', 0.95)],
      ]);
      c.fillStyle = g;
      c.fillRect(16, 58, 270, 66);
      // veins
      c.strokeStyle = rgba('#cfe8e0', 0.55);
      c.lineWidth = 2.4;
      c.beginPath();
      c.moveTo(34, 82);
      c.bezierCurveTo(90, 70, 140, 96, 196, 78);
      c.bezierCurveTo(230, 68, 258, 84, 278, 76);
      c.stroke();
      c.strokeStyle = rgba(PAL.amber, 0.35);
      c.lineWidth = 2.2;
      c.beginPath();
      c.moveTo(44, 108);
      c.bezierCurveTo(110, 96, 170, 114, 262, 100);
      c.stroke();
      // gold inlay edge
      c.strokeStyle = rgba(PAL.amberLight, 0.85);
      c.lineWidth = 3.4;
      c.beginPath();
      c.moveTo(24, 90);
      c.quadraticCurveTo(150, 74, 278, 84);
      c.stroke();
      // warm light pool
      c.save();
      c.globalCompositeOperation = 'lighter';
      const rg = c.createRadialGradient(96, 82, 4, 96, 82, 72);
      rg.addColorStop(0, rgba(PAL.gold, 0.35));
      rg.addColorStop(1, rgba(PAL.gold, 0));
      c.fillStyle = rg;
      c.fillRect(16, 58, 270, 66);
      c.restore();
    },
  });
  // desk front
  shape(ctx, (c) => traceSmooth(c, [[28, 118], [270, 118], [274, 132], [266, 168], [256, 176], [40, 176], [30, 166], [24, 130]], true), {
    fill: INT.woodMid,
    ink: PAL.ink,
    lw: 6,
    drop: { dx: 2.6, dy: 4.4, color: rgba(PAL.ink, 0.46) },
    inside: (c) => {
      const g = linear(c, 0, 0, 300, 0, [
        [0, rgba('#3a2817', 0.92)],
        [0.14, rgba('#8a5a35', 0.9)],
        [0.5, rgba('#bd8249', 0.75)],
        [0.86, rgba('#8a5a35', 0.9)],
        [1, rgba('#3a2817', 0.95)],
      ]);
      c.fillStyle = g;
      c.fillRect(16, 0, 270, 70);
      // panel moldings
      for (let i = 0; i < 4; i += 1) {
        const x = 48 + i * 50;
        c.strokeStyle = rgba(PAL.ink, 0.9);
        c.lineWidth = 3;
        c.strokeRect(x, 10, 40, 42);
        c.strokeStyle = rgba(INT.woodHi, 0.9);
        c.lineWidth = 2.4;
        c.beginPath();
        c.moveTo(x + 4, 13);
        c.lineTo(x + 36, 13);
        c.stroke();
        c.fillStyle = rgba('#3a2817', 0.6);
        c.fillRect(x + 6, 16, 28, 32);
      }
      // brass kick strip
      c.fillStyle = INT.brass;
      c.fillRect(18, 58, 260, 7);
      c.strokeStyle = PAL.ink;
      c.lineWidth = 2.8;
      c.strokeRect(18, 58, 260, 7);
      c.fillStyle = rgba(INT.brassHi, 0.9);
      c.fillRect(20, 59.6, 256, 2);
    },
  });
  // sign on the front
  shape(ctx, (c) => traceRound(c, 100, 130, 104, 26, 5), {
    fill: '#16322f',
    ink: PAL.ink,
    lw: 4.2,
    drop: { dx: 1.4, dy: 2.4, color: rgba(PAL.ink, 0.42) },
    inside: (c) => {
      c.strokeStyle = '#f2b33d';
      c.lineWidth = 2.6;
      c.beginPath();
      c.roundRect(3, 3, 98, 20, 3);
      c.stroke();
      // little dino mark
      c.fillStyle = '#ffd166';
      c.beginPath();
      c.moveTo(12, 14);
      c.quadraticCurveTo(16, 8, 24, 7);
      c.lineTo(27, 10);
      c.lineTo(22, 12);
      c.lineTo(19, 17);
      c.lineTo(15, 16);
      c.lineTo(16, 13);
      c.quadraticCurveTo(12, 15, 12, 14);
      c.closePath();
      c.fill();
    },
  });
  tracked(ctx, '游客中心', 160, 143, 4, '700 14px "Songti SC", "STSong", serif', '#f4e9cf');
  tracked(ctx, 'VISITOR CENTER', 160, 152, 1.8, '700 6.4px Georgia, serif', '#f2b33d');
  // ---- items on the desk ----
  // service bell
  shape(ctx, (c) => traceBlob(c, 70, 78, 15, 12, 4, 0.08, 11), {
    fill: INT.brass,
    ink: PAL.ink,
    lw: 4.4,
    drop: { dx: 1.6, dy: 2.8, color: rgba(PAL.ink, 0.42) },
    inside: (c) => {
      const g = radial(c, -4, -5, 1, 18, [
        [0, rgba('#fff6d0', 1)],
        [0.5, rgba('#f2c46a', 0.95)],
        [1, rgba('#8a5a1e', 0.95)],
      ]);
      c.fillStyle = g;
      c.beginPath();
      c.arc(0, 0, 18, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = rgba(PAL.ink, 0.85);
      c.lineWidth = 2.6;
      c.beginPath();
      c.moveTo(-10, 5);
      c.quadraticCurveTo(0, 9, 10, 5);
      c.stroke();
      c.fillStyle = INT.brassShade;
      c.beginPath();
      c.roundRect(-18, 8, 36, 7, 3);
      c.fill();
      c.strokeStyle = PAL.ink;
      c.lineWidth = 3.2;
      c.stroke();
    },
  });
  shape(ctx, (c) => traceBlob(c, 70, 66, 4.6, 4.6, 3, 0.1, 8), { fill: INT.brassHi, ink: PAL.ink, lw: 2.8 });
  // ledger + papers
  shape(ctx, (c) => traceSmooth(c, [[100, 74], [148, 70], [160, 84], [150, 96], [106, 98], [94, 86]], true), {
    fill: INT.cream,
    ink: PAL.ink,
    lw: 4,
    drop: { dx: 1.6, dy: 2.6, color: rgba(PAL.ink, 0.42) },
    inside: (c) => {
      c.strokeStyle = rgba('#8a744a', 0.9);
      c.lineWidth = 2.4;
      for (let i = 0; i < 4; i += 1) {
        c.beginPath();
        c.moveTo(14, 10 + i * 6);
        c.lineTo(54 - i * 2, 8 + i * 6);
        c.stroke();
      }
      c.fillStyle = INT.rust;
      c.fillRect(8, 6, 7, 22);
      c.strokeStyle = PAL.ink;
      c.lineWidth = 2.2;
      c.strokeRect(8, 6, 7, 22);
    },
  });
  // desk lamp (warm)
  shape(ctx, (c) => traceBlob(c, 240, 86, 14, 6, 4, 0.1, 10), { fill: INT.brassShade, ink: PAL.ink, lw: 3.6 });
  shape(ctx, (c) => traceTube(c, [[240, 84], [244, 62], [230, 48]], [3.4, 3, 2.8], 6), { fill: INT.brass, ink: PAL.ink, lw: 3.2 });
  shape(ctx, (c) => traceSmooth(c, [[208, 44], [226, 34], [246, 42], [250, 56], [230, 62], [210, 58]], true), {
    fill: '#ffd166',
    ink: PAL.ink,
    lw: 4.4,
    drop: { dx: 1.6, dy: 2.6, color: rgba(PAL.ink, 0.42) },
    inside: (c) => {
      const g = linear(c, 208, 34, 250, 62, [
        [0, rgba('#fff6d0', 1)],
        [0.55, rgba('#ffd166', 0.95)],
        [1, rgba('#c8781e', 0.95)],
      ]);
      c.fillStyle = g;
      c.beginPath();
      c.moveTo(208, 44);
      c.lineTo(226, 34);
      c.lineTo(246, 42);
      c.lineTo(250, 56);
      c.lineTo(230, 62);
      c.lineTo(210, 58);
      c.closePath();
      c.fill();
      c.strokeStyle = rgba(PAL.ink, 0.85);
      c.lineWidth = 2.4;
      c.beginPath();
      c.moveTo(228, 36);
      c.lineTo(230, 60);
      c.stroke();
    },
  });
  lampHalo(ctx, 232, 52, 42, PAL.gold, 0.66);
  // small potted orchid / fern on the corner
  for (let i = 0; i < 3; i += 1) leafSprig(ctx, 46, 82, -2.4 + i * 0.5, 24, i % 2 ? '#6f9a58' : '#4f8a60', PAL.ink, 3.2, 0.42);
  shape(ctx, (c) => traceSmooth(c, [[36, 82], [56, 80], [60, 94], [55, 100], [38, 100], [33, 92]], true), {
    fill: '#c9682f',
    ink: PAL.ink,
    lw: 4,
    drop: { dx: 1.4, dy: 2.4, color: rgba(PAL.ink, 0.42) },
  });
  // shadow beneath the desk
  softShadow(ctx, 150, 178, 128, 10, 0.44);
  sparkle(ctx, 232, 40, 4.2, PAL.gold, 0.85);
}

function drawTableRound(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  softShadow(ctx, 75, 136, 62, 12, 0.46);
  // pedestal + feet
  shape(ctx, (c) => traceRound(c, 64, 92, 22, 36, 6), {
    fill: '#4a3220',
    ink: PAL.ink,
    lw: 5.2,
    drop: { dx: 2, dy: 3.4, color: rgba(PAL.ink, 0.44) },
    inside: (c) => {
      c.fillStyle = rgba('#bd8249', 0.9);
      c.fillRect(5, 4, 5.4, 28);
      c.fillStyle = rgba('#1c120a', 0.85);
      c.fillRect(14, 4, 3.6, 30);
    },
  });
  for (const [fx, fy, w2, h2] of [[42, 128, 34, 10], [82, 130, 34, 10], [66, 124, 20, 16]] as const) {
    shape(ctx, (c) => traceRound(c, fx, fy, w2, h2, 4), {
      fill: '#4a3220',
      ink: PAL.ink,
      lw: 4.6,
      inside: (c) => {
        c.fillStyle = rgba('#bd8249', 0.85);
        c.fillRect(3, 2, w2 - 8, 2.8);
      },
    });
  }
  // table edge thickness
  shape(ctx, (c) => traceBlob(c, 75, 76, 62, 32, 4, 0.03, 16), {
    fill: '#5a3a20',
    ink: PAL.ink,
    lw: 5.8,
    drop: { dx: 2.4, dy: 4, color: rgba(PAL.ink, 0.44) },
  });
  // table top
  shape(ctx, (c) => traceBlob(c, 75, 68, 62, 31, 4, 0.03, 16), {
    fill: '#a87a48',
    ink: PAL.ink,
    lw: 5.8,
    inside: (c) => {
      const g = radial(c, 56, 56, 4, 78, [
        [0, rgba('#e0b478', 0.98)],
        [0.5, rgba('#a87a48', 0.95)],
        [1, rgba('#5a3a20', 0.95)],
      ]);
      c.fillStyle = g;
      c.fillRect(0, 20, 160, 100);
      // wood rings
      c.strokeStyle = rgba('#5a3a20', 0.7);
      c.lineWidth = 2.2;
      for (const rr of [1, 2, 3]) {
        c.beginPath();
        c.ellipse(68, 64, rr * 15, rr * 7.4, 0.1, 0, Math.PI * 2);
        c.stroke();
      }
      c.strokeStyle = rgba('#ffe0a8', 0.8);
      c.lineWidth = 3.4;
      c.lineCap = 'round';
      c.beginPath();
      c.ellipse(74, 66, 54, 25, 0, 3.4, 5.2);
      c.stroke();
      c.strokeStyle = rgba(PAL.tealWet, 0.65);
      c.lineWidth = 2.4;
      c.beginPath();
      c.ellipse(74, 64, 48, 21, 0, 3.6, 4.8);
      c.stroke();
    },
  });
  // teal runner
  shape(ctx, (c) => traceSmooth(c, [[30, 58], [52, 48], [108, 48], [124, 58], [108, 70], [52, 70]], true), {
    fill: '#2f5f5c',
    ink: PAL.ink,
    lw: 3.6,
    inside: (c) => {
      c.strokeStyle = rgba(PAL.amber, 0.9);
      c.lineWidth = 2.4;
      c.beginPath();
      c.moveTo(10, 4);
      c.lineTo(10, 26);
      c.moveTo(88, 4);
      c.lineTo(88, 26);
      c.stroke();
      c.fillStyle = rgba(PAL.amber, 0.85);
      for (let i = 0; i < 5; i += 1) c.fillRect(22 + i * 13, 11, 5, 5);
    },
  });
  // map / papers
  shape(ctx, (c) => traceSmooth(c, [[44, 56], [88, 50], [100, 62], [92, 76], [50, 78], [40, 68]], true), {
    fill: INT.cream,
    ink: PAL.ink,
    lw: 3.6,
    drop: { dx: 1.4, dy: 2.4, color: rgba(PAL.ink, 0.42) },
    inside: (c) => {
      c.strokeStyle = rgba('#8a744a', 0.9);
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(4, 8);
      c.lineTo(24, 5);
      c.lineTo(30, 14);
      c.lineTo(12, 18);
      c.closePath();
      c.stroke();
      c.fillStyle = rgba(PAL.amber, 0.85);
      c.beginPath();
      c.arc(46, 12, 2.8, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = rgba('#8a744a', 0.8);
      c.beginPath();
      c.moveTo(36, 14);
      c.quadraticCurveTo(46, 18, 56, 12);
      c.stroke();
    },
  });
  // coffee cup + saucer
  ctx.save();
  ctx.translate(104, 58);
  shape(ctx, (c) => traceBlob(c, 0, 8, 14, 5, 4, 0.08, 10), { fill: INT.cream, ink: PAL.ink, lw: 3.4 });
  shape(ctx, (c) => traceSmooth(c, [[-9, 0], [8, 0], [7, 10], [2, 13], [-4, 13], [-8, 10]], true), {
    fill: '#f4e9cf',
    ink: PAL.ink,
    lw: 3.8,
    inside: (c) => {
      c.fillStyle = '#e8d9b8';
      c.beginPath();
      c.ellipse(0, 1, 7.4, 3.4, 0, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = '#4a2c16';
      c.beginPath();
      c.ellipse(0, 1.4, 6, 2.4, 0, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = INT.rust;
      c.lineWidth = 2.6;
      c.beginPath();
      c.moveTo(-7, 6);
      c.lineTo(7, 6);
      c.stroke();
    },
  });
  shape(ctx, (c) => traceTube(c, [[8, 4], [15, 6], [13, 11]], [2.8, 2.4, 2.2], 5), { fill: '#f4e9cf', ink: PAL.ink, lw: 3 });
  // steam
  for (let i = 0; i < 2; i += 1) {
    strokeLine(ctx, [[-2 + i * 6, -6], [-5 + i * 6, -14], [0 + i * 6, -20]], { color: rgba(PAL.cream, 0.55), lw: 2.8 });
  }
  ctx.restore();
  // small candle lantern
  shape(ctx, (c) => traceRound(c, 52, 40, 18, 24, 4), {
    fill: '#3a4749',
    ink: PAL.ink,
    lw: 3.8,
    drop: { dx: 1.4, dy: 2.4, color: rgba(PAL.ink, 0.42) },
    inside: (c) => {
      c.fillStyle = '#ffd166';
      c.beginPath();
      c.roundRect(4, 4, 10, 16, 3);
      c.fill();
      c.fillStyle = rgba(PAL.white, 0.95);
      c.beginPath();
      c.ellipse(8, 8, 3.4, 5, 0, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = rgba(PAL.ink, 0.9);
      c.lineWidth = 2.4;
      c.beginPath();
      c.moveTo(9, 20);
      c.lineTo(9, 4);
      c.stroke();
    },
  });
  shape(ctx, (c) => traceTube(c, [[57, 42], [60, 34], [66, 32]], [2.8, 2.4, 2.2], 5), { fill: '#3a4749', ink: PAL.ink, lw: 2.8 });
  lampHalo(ctx, 60, 52, 34, PAL.gold, 0.6);
  sparkle(ctx, 60, 36, 3.8, PAL.gold, 0.85);
}

function drawChair(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  softShadow(ctx, 48, 124, 36, 9, 0.44);
  // back legs
  for (const bx of [26, 70]) {
    shape(ctx, (c) => traceRound(c, bx, 76, 9, 44, 3.6), { fill: '#3f2a17', ink: PAL.ink, lw: 4.4 });
  }
  // front legs + stretcher
  for (const bx of [30, 68]) {
    shape(ctx, (c) => traceRound(c, bx, 96, 10, 30, 3.6), {
      fill: '#6b4a2b',
      ink: PAL.ink,
      lw: 4.6,
      drop: { dx: 1.4, dy: 2.4, color: rgba(PAL.ink, 0.42) },
      inside: (c) => {
        c.fillStyle = rgba('#bd8249', 0.9);
        c.fillRect(2, 3, 3, 22);
      },
    });
  }
  shape(ctx, (c) => traceRound(c, 32, 112, 42, 6, 3), { fill: '#4a3220', ink: PAL.ink, lw: 3.8 });
  // backrest posts + pad
  shape(ctx, (c) => traceSmooth(c, [[22, 96], [20, 46], [26, 28], [38, 22], [64, 24], [74, 34], [76, 52], [74, 96]], true), {
    fill: '#6b4a2b',
    ink: PAL.ink,
    lw: 5.2,
    drop: { dx: 2, dy: 3.4, color: rgba(PAL.ink, 0.44) },
    inside: (c) => {
      c.fillStyle = rgba('#bd8249', 0.9);
      c.beginPath();
      c.moveTo(23, 90);
      c.lineTo(22, 48);
      c.quadraticCurveTo(26, 30, 38, 25);
      c.lineTo(42, 28);
      c.quadraticCurveTo(30, 36, 28, 52);
      c.lineTo(29, 90);
      c.closePath();
      c.fill();
      // teal upholstered pad
      c.fillStyle = '#2f5f5c';
      c.beginPath();
      c.roundRect(30, 34, 38, 46, 8);
      c.fill();
      c.strokeStyle = PAL.ink;
      c.lineWidth = 3.6;
      c.stroke();
      c.fillStyle = rgba('#6fb3a9', 0.65);
      c.beginPath();
      c.ellipse(40, 44, 9, 5, -0.4, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = rgba('#142c2a', 0.7);
      c.beginPath();
      c.ellipse(58, 68, 10, 7, 0.3, 0, Math.PI * 2);
      c.fill();
      // brass nailheads
      for (let i = 0; i < 5; i += 1) {
        bolt(c, 33, 38 + i * 9, 2);
        bolt(c, 65, 38 + i * 9, 2);
      }
    },
  });
  // seat cushion
  shape(ctx, (c) => traceSmooth(c, [[22, 88], [38, 80], [72, 80], [82, 88], [80, 104], [68, 112], [36, 112], [22, 104]], true), {
    fill: '#6b4a2b',
    ink: PAL.ink,
    lw: 5.6,
    drop: { dx: 2.2, dy: 4, color: rgba(PAL.ink, 0.44) },
    inside: (c) => {
      c.fillStyle = '#356a66';
      c.beginPath();
      c.moveTo(28, 88);
      c.quadraticCurveTo(52, 82, 78, 88);
      c.quadraticCurveTo(80, 98, 68, 104);
      c.quadraticCurveTo(44, 108, 28, 102);
      c.closePath();
      c.fill();
      c.strokeStyle = paletteInk;
      c.lineWidth = 3;
      c.stroke();
      c.fillStyle = rgba('#8fd0c4', 0.75);
      c.beginPath();
      c.ellipse(44, 89, 16, 4, -0.1, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = rgba(PAL.ink, 0.8);
      c.lineWidth = 2.4;
      c.beginPath();
      c.moveTo(30, 96);
      c.quadraticCurveTo(52, 102, 76, 96);
      c.stroke();
    },
  });
  // front apron with brass studs
  shape(ctx, (c) => traceRound(c, 26, 102, 54, 9, 3), { fill: '#4a3220', ink: PAL.ink, lw: 3.8 });
  for (let i = 0; i < 4; i += 1) bolt(ctx, 34 + i * 13, 106.6, 2);
}

const paletteInk = '#07110d';

function drawPlantIndoor(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  softShadow(ctx, 70, 190, 48, 11, 0.44);
  // brass planter
  shape(ctx, (c) => traceSmooth(c, [[36, 156], [104, 156], [98, 178], [88, 192], [52, 192], [42, 178]], true), {
    fill: '#a97a32',
    ink: PAL.ink,
    lw: 5.8,
    drop: { dx: 2.4, dy: 4, color: rgba(PAL.ink, 0.46) },
    inside: (c) => {
      const g = linear(c, 36, 0, 104, 0, [
        [0, rgba('#5a3c14', 0.95)],
        [0.24, rgba('#c99a45', 0.95)],
        [0.46, rgba('#ffe6a0', 0.98)],
        [0.72, rgba('#c99a45', 0.92)],
        [1, rgba('#5a3c14', 0.95)],
      ]);
      c.fillStyle = g;
      c.fillRect(28, 150, 84, 48);
      // repoussé band
      c.strokeStyle = rgba('#4a3010', 0.9);
      c.lineWidth = 3;
      c.beginPath();
      c.moveTo(36, 166);
      c.quadraticCurveTo(70, 174, 104, 166);
      c.stroke();
      c.strokeStyle = rgba('#ffe6a0', 0.9);
      c.lineWidth = 2.4;
      c.beginPath();
      c.moveTo(38, 170);
      c.quadraticCurveTo(70, 178, 102, 170);
      c.stroke();
      for (let i = 0; i < 5; i += 1) {
        c.fillStyle = rgba('#5a3c14', 0.85);
        c.beginPath();
        c.arc(48 + i * 11, 162, 3, 0, Math.PI * 2);
        c.fill();
      }
      // patina
      c.fillStyle = rgba('#3d6b4a', 0.45);
      c.beginPath();
      c.ellipse(46, 182, 9, 6, 0.3, 0, Math.PI * 2);
      c.fill();
    },
  });
  shape(ctx, (c) => traceRound(c, 32, 150, 76, 12, 5), {
    fill: '#c99a45',
    ink: PAL.ink,
    lw: 5,
    inside: (c) => {
      c.fillStyle = rgba('#ffe6a0', 0.95);
      c.fillRect(4, 2.4, 66, 3.2);
    },
  });
  // soil
  shape(ctx, (c) => traceBlob(c, 70, 152, 34, 7, 4, 0.1, 12), { fill: '#2c2418', ink: PAL.ink, lw: 3.6 });
  // big back fronds
  const base: Pt = [70, 150];
  const back: [number, number, number][] = [
    [-2.72, 74, 0.62],
    [-2.12, 86, 0.64],
    [-1.5, 84, 0.58],
    [-0.82, 78, 0.54],
    [-0.28, 66, 0.48],
    [2.92, 72, 0.58],
    [2.34, 80, 0.6],
  ];
  for (let i = 0; i < back.length; i += 1) {
    const [a, len, droop] = back[i];
    frond(ctx, base, a, len, 8, {
      color: i % 2 ? '#245c3a' : '#2b6a42',
      colorLight: '#3d7a4e',
      colorDark: '#173f29',
      lw: 3.8,
      droop,
      leafW: 0.4,
      seed: i + 5,
    });
  }
  // broad leaves
  for (const [a, len, col] of [[-2.38, 66, '#3f7f4c'], [-1.8, 64, '#4c8a52'], [-1.12, 62, '#3f7f4c'], [-0.56, 56, '#4c8a52'], [2.7, 58, '#3f7f4c']] as const) {
    shape(ctx, (c) => traceLeaf(c, 70, 148, len, len * 0.24, a, len * 0.2), {
      fill: col,
      ink: PAL.ink,
      lw: 4.2,
      drop: { dx: 2, dy: 3.4, color: rgba(PAL.ink, 0.42) },
      inside: (c) => {
        c.strokeStyle = rgba('#a5c470', 0.9);
        c.lineWidth = 2.6;
        c.beginPath();
        c.moveTo(70, 148);
        c.lineTo(70 + Math.cos(a) * len * 0.8, 148 + Math.sin(a) * len * 0.8 - len * 0.14);
        c.stroke();
        c.strokeStyle = rgba('#1f3d2a', 0.75);
        c.lineWidth = 2;
        for (let k = 0; k < 4; k += 1) {
          const t = 0.22 + k * 0.17;
          c.beginPath();
          c.moveTo(70 + Math.cos(a) * len * t, 148 + Math.sin(a) * len * t - len * 0.06);
          c.lineTo(70 + Math.cos(a + 0.24) * len * (t + 0.1), 148 + Math.sin(a + 0.24) * len * (t + 0.1) - len * 0.08);
          c.stroke();
        }
      },
    });
  }
  // front bright fronds
  const front: [number, number, number][] = [
    [-2.94, 62, 0.52],
    [-2.42, 72, 0.6],
    [-1.9, 72, 0.58],
    [-1.36, 66, 0.54],
    [-0.82, 58, 0.48],
  ];
  for (let i = 0; i < front.length; i += 1) {
    const [a, len, droop] = front[i];
    frond(ctx, base, a, len, 7, {
      color: i % 2 ? '#4c8a52' : '#3f7f4c',
      colorLight: '#a5c470',
      colorDark: '#2b6240',
      lw: 3.8,
      droop,
      leafW: 0.42,
      seed: i + 40,
    });
  }
  // amber rim + sparkling dust
  strokeLine(ctx, [[36, 76], [56, 56], [82, 44]], { color: rgba(PAL.amberLight, 0.85), lw: 3.4 });
  for (const [sx, sy] of [[24, 86], [112, 96], [72, 32], [118, 58]] as const) sparkle(ctx, sx, sy, 4.2, PAL.gold, 0.85);
  for (const [sx, sy] of [[32, 116], [96, 128]] as const) sparkle(ctx, sx, sy, 3.2, PAL.tealWet, 0.75);
}

function drawSofa(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  softShadow(ctx, 125, 134, 112, 14, 0.46);
  // backrest
  shape(ctx, (c) => traceSmooth(c, [[38, 98], [34, 60], [44, 36], [76, 26], [124, 22], [176, 24], [208, 32], [220, 54], [218, 94], [198, 104], [52, 106]], true), {
    fill: '#2f5f5c',
    ink: PAL.ink,
    lw: 6.4,
    drop: { dx: 3, dy: 5, color: rgba(PAL.ink, 0.46) },
    inside: (c) => {
      const g = linear(c, 40, 24, 216, 100, [
        [0, rgba('#142c2a', 0.9)],
        [0.3, rgba('#2f5f5c', 0.85)],
        [0.62, rgba('#6fb3a9', 0.8)],
        [0.85, rgba('#356a66', 0.9)],
        [1, rgba('#0f2422', 0.95)],
      ]);
      c.fillStyle = g;
      c.fillRect(30, 20, 200, 90);
      // tufting buttons & diamond folds
      c.strokeStyle = rgba(PAL.ink, 0.85);
      c.lineWidth = 2.8;
      for (let r = 0; r < 2; r += 1) {
        for (let k = 0; k < 5; k += 1) {
          const bx = 62 + k * 32 + (r % 2) * 16;
          const by = 48 + r * 26;
          c.beginPath();
          c.moveTo(bx - 14, by - 10);
          c.quadraticCurveTo(bx, by, bx + 14, by - 10);
          c.moveTo(bx - 14, by + 10);
          c.quadraticCurveTo(bx, by, bx + 14, by + 10);
          c.stroke();
          c.fillStyle = '#16322f';
          c.beginPath();
          c.arc(bx, by, 4.4, 0, Math.PI * 2);
          c.fill();
          c.strokeStyle = PAL.ink;
          c.lineWidth = 2.2;
          c.stroke();
          c.fillStyle = rgba(PAL.amberLight, 0.9);
          c.beginPath();
          c.arc(bx - 1.4, by - 1.4, 1.6, 0, Math.PI * 2);
          c.fill();
        }
      }
      // top highlight
      c.strokeStyle = rgba('#a9e0d6', 0.85);
      c.lineWidth = 4;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(76, 32);
      c.quadraticCurveTo(130, 24, 196, 34);
      c.stroke();
      // amber rim on the right arm
      c.strokeStyle = rgba(PAL.amber, 0.8);
      c.lineWidth = 4;
      c.beginPath();
      c.moveTo(204, 36);
      c.quadraticCurveTo(220, 54, 218, 88);
      c.stroke();
    },
  });
  // seat cushions
  for (const [x0, x1] of [[70, 128], [128, 186]] as const) {
    shape(ctx, (c) => traceSmooth(c, [[x0, 88], [x0 + 8, 76], [x1 - 8, 76], [x1, 88], [x1 - 2, 108], [x0 + 4, 108]], true), {
      fill: '#3a7772',
      ink: PAL.ink,
      lw: 5.4,
      drop: { dx: 2, dy: 3.6, color: rgba(PAL.ink, 0.44) },
      inside: (c) => {
        c.fillStyle = rgba('#8fd0c4', 0.75);
        c.beginPath();
        c.ellipse((x0 + x1) / 2 - 4, 82, 20, 5, -0.06, 0, Math.PI * 2);
        c.fill();
        c.fillStyle = rgba('#142c2a', 0.75);
        c.beginPath();
        c.ellipse((x0 + x1) / 2, 102, 24, 6, 0, 0, Math.PI * 2);
        c.fill();
        c.strokeStyle = rgba(PAL.ink, 0.85);
        c.lineWidth = 2.6;
        c.beginPath();
        c.moveTo(x0 + 8, 94);
        c.quadraticCurveTo((x0 + x1) / 2, 99, x1 - 6, 93);
        c.stroke();
      },
    });
  }
  // arms
  for (const [ax, mirror] of [[34, 1], [180, -1]] as const) {
    shape(ctx, (c) => traceSmooth(c, [[ax, 124], [ax - 6, 92], [ax + 8, 72], [ax + 28, 70], [ax + 34, 86], [ax + 32, 124]], true), {
      fill: '#356a66',
      ink: PAL.ink,
      lw: 6,
      drop: { dx: 2.4, dy: 4, color: rgba(PAL.ink, 0.46) },
      inside: (c) => {
        const g = linear(c, ax, 70, ax + 34, 124, [
          [0, rgba('#8fd0c4', 0.85)],
          [0.4, rgba('#356a66', 0.9)],
          [1, rgba('#102624', 0.95)],
        ]);
        c.fillStyle = g;
        c.fillRect(ax - 8, 68, 44, 58);
        c.fillStyle = rgba('#142c2a', 0.75);
        c.beginPath();
        c.ellipse(ax + 16, 112, 16, 8, 0, 0, Math.PI * 2);
        c.fill();
        c.strokeStyle = rgba('#a9e0d6', 0.85);
        c.lineWidth = 3.6;
        c.lineCap = 'round';
        c.beginPath();
        c.moveTo(ax + 2, 78);
        c.quadraticCurveTo(ax + 14, 72, ax + 26, 78);
        c.stroke();
      },
    });
    // brass studs along the arm front
    for (let i = 0; i < 5; i += 1) bolt(ctx, ax + 6 + (mirror > 0 ? 0 : 22), 96 + i * 7, 2.2);
  }
  // front rail
  shape(ctx, (c) => traceRound(c, 44, 112, 160, 16, 5), {
    fill: '#2a5552',
    ink: PAL.ink,
    lw: 5,
    inside: (c) => {
      c.fillStyle = rgba('#6fb3a9', 0.7);
      c.fillRect(6, 2.6, 148, 3);
      c.fillStyle = rgba('#102624', 0.85);
      c.fillRect(6, 10, 148, 4);
    },
  });
  for (let i = 0; i < 8; i += 1) bolt(ctx, 56 + i * 19, 120, 2.2);
  // legs
  for (const lx of [50, 196]) {
    shape(ctx, (c) => traceSmooth(c, [[lx - 7, 124], [lx - 4, 136], [lx, 138], [lx + 4, 136], [lx + 7, 124]], true), {
      fill: INT.brassShade,
      ink: PAL.ink,
      lw: 3.8,
    });
  }
  // throw pillows
  shape(ctx, (c) => traceSmooth(c, [[70, 66], [94, 56], [112, 66], [106, 88], [82, 92], [66, 82]], true), {
    fill: '#b5562c',
    ink: PAL.ink,
    lw: 5,
    drop: { dx: 2, dy: 3.4, color: rgba(PAL.ink, 0.44) },
    inside: (c) => {
      c.fillStyle = rgba('#e08a52', 0.9);
      c.beginPath();
      c.ellipse(84, 68, 16, 7, -0.3, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = rgba(PAL.amberLight, 0.9);
      c.lineWidth = 3;
      c.beginPath();
      c.moveTo(74, 82);
      c.quadraticCurveTo(88, 76, 98, 82);
      c.stroke();
      c.fillStyle = PAL.gold;
      c.beginPath();
      c.arc(88, 74, 4, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = PAL.ink;
      c.lineWidth = 2;
      c.stroke();
    },
  });
  shape(ctx, (c) => traceSmooth(c, [[176, 70], [198, 62], [214, 72], [210, 92], [190, 96], [172, 86]], true), {
    fill: '#e8c34a',
    ink: PAL.ink,
    lw: 4.8,
    drop: { dx: 1.8, dy: 3.2, color: rgba(PAL.ink, 0.44) },
    inside: (c) => {
      c.fillStyle = rgba('#fff0b0', 0.9);
      c.beginPath();
      c.ellipse(190, 72, 13, 6, -0.2, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = '#a4552f';
      c.beginPath();
      c.moveTo(184, 74);
      c.lineTo(198, 74);
      c.lineTo(190, 86);
      c.closePath();
      c.fill();
    },
  });
  sparkle(ctx, 120, 32, 4.2, PAL.gold, 0.8);
}

function drawCounterSteel(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  softShadow(ctx, 145, 140, 130, 13, 0.46);
  // back splash
  shape(ctx, (c) => traceRound(c, 30, 22, 240, 34, 4), {
    fill: '#4b5c59',
    ink: PAL.ink,
    lw: 5.4,
    drop: { dx: 2.4, dy: 4, color: rgba(PAL.ink, 0.44) },
    inside: (c) => {
      const g = linear(c, 0, 24, 0, 58, [
        [0, rgba('#e0eae5', 0.95)],
        [0.35, rgba('#8fa39d', 0.9)],
        [1, rgba('#3a4a44', 0.92)],
      ]);
      c.fillStyle = g;
      c.fillRect(0, 0, 240, 40);
      c.fillStyle = rgba('#2c3a38', 0.8);
      for (let i = 0; i < 12; i += 1) c.fillRect(12 + i * 19, 24, 2.4, 10);
      c.fillStyle = rgba(PAL.tealWet, 0.75);
      c.beginPath();
      c.ellipse(70, 12, 42, 4, 0, 0, Math.PI * 2);
      c.fill();
    },
  });
  // steel top
  shape(ctx, (c) => traceSmooth(c, [[18, 62], [34, 48], [138, 44], [262, 46], [284, 60], [282, 86], [266, 98], [34, 98], [18, 86]], true), {
    fill: '#aebdb8',
    ink: PAL.ink,
    lw: 6.4,
    drop: { dx: 3, dy: 5, color: rgba(PAL.ink, 0.46) },
    inside: (c) => {
      const g = linear(c, 20, 44, 280, 100, [
        [0, rgba('#f4f8f2', 0.98)],
        [0.28, rgba('#c9d6d0', 0.95)],
        [0.58, rgba('#8fa39d', 0.92)],
        [0.84, rgba('#c9d6d0', 0.85)],
        [1, rgba('#5c6f6c', 0.95)],
      ]);
      c.fillStyle = g;
      c.fillRect(16, 44, 270, 58);
      // brushed steel lines
      c.strokeStyle = rgba('#ffffff', 0.55);
      c.lineWidth = 2;
      for (let i = 0; i < 9; i += 1) {
        c.beginPath();
        c.moveTo(24 + i * 4, 54 + i * 4);
        c.lineTo(272 - i * 3, 54 + i * 4);
        c.stroke();
      }
      // dark reflection band
      c.fillStyle = rgba('#1c2a28', 0.35);
      c.beginPath();
      c.moveTo(30, 82);
      c.quadraticCurveTo(140, 74, 270, 82);
      c.lineTo(266, 94);
      c.quadraticCurveTo(140, 88, 34, 94);
      c.closePath();
      c.fill();
      // warm reflection
      c.fillStyle = rgba(PAL.amber, 0.3);
      c.beginPath();
      c.ellipse(214, 62, 38, 6, -0.06, 0, Math.PI * 2);
      c.fill();
    },
  });
  // front cabinets
  shape(ctx, (c) => traceSmooth(c, [[26, 94], [270, 94], [274, 106], [268, 134], [258, 140], [40, 140], [30, 132], [22, 104]], true), {
    fill: '#5c6f6c',
    ink: PAL.ink,
    lw: 6,
    drop: { dx: 2.6, dy: 4.4, color: rgba(PAL.ink, 0.46) },
    inside: (c) => {
      const g = linear(c, 20, 0, 280, 0, [
        [0, rgba('#2c3a38', 0.9)],
        [0.18, rgba('#8fa39d', 0.92)],
        [0.42, rgba('#c9d6d0', 0.85)],
        [0.68, rgba('#8fa39d', 0.88)],
        [1, rgba('#2c3a38', 0.92)],
      ]);
      c.fillStyle = g;
      c.fillRect(16, 0, 270, 48);
      // cabinet doors
      for (let i = 0; i < 3; i += 1) {
        const x = 38 + i * 74;
        c.fillStyle = rgba('#4b5c59', 0.85);
        c.beginPath();
        c.roundRect(x, 8, 64, 34, 3);
        c.fill();
        c.strokeStyle = PAL.ink;
        c.lineWidth = 3.2;
        c.stroke();
        c.strokeStyle = rgba('#e0eae5', 0.85);
        c.lineWidth = 2.4;
        c.beginPath();
        c.moveTo(x + 5, 11);
        c.lineTo(x + 59, 11);
        c.stroke();
        c.fillStyle = rgba('#1c2a28', 0.5);
        c.fillRect(x + 8, 26, 48, 10);
        // handle
        c.fillStyle = '#e0eae5';
        c.beginPath();
        c.roundRect(x + 52, 16, 7, 16, 3);
        c.fill();
        c.strokeStyle = PAL.ink;
        c.lineWidth = 2.4;
        c.stroke();
      }
      // kick plate
      c.fillStyle = '#2c3a38';
      c.fillRect(22, 42, 252, 6);
      c.strokeStyle = PAL.ink;
      c.lineWidth = 4.4;
      c.beginPath();
      c.moveTo(0, 46);
      c.lineTo(280, 46);
      c.stroke();
    },
  });
  // items on top: cutting board with veg, steel bowl, cleaver, towel
  shape(ctx, (c) => traceSmooth(c, [[62, 68], [124, 62], [142, 72], [136, 84], [72, 88], [58, 78]], true), {
    fill: '#c99a5e',
    ink: PAL.ink,
    lw: 4.4,
    drop: { dx: 1.8, dy: 2.8, color: rgba(PAL.ink, 0.42) },
    inside: (c) => {
      c.strokeStyle = rgba('#8a6a3a', 0.85);
      c.lineWidth = 2.2;
      for (let i = 0; i < 3; i += 1) {
        c.beginPath();
        c.moveTo(10, 8 + i * 5);
        c.lineTo(68, 6 + i * 5);
        c.stroke();
      }
      // tomatoes & greens
      for (const [tx, ty, tr, col] of [[24, 10, 8, '#e24a32'], [40, 13, 7, '#e24a32'], [54, 8, 6.4, '#f08a3c']] as const) {
        shape(c, (p) => traceBlob(p, tx, ty, tr, tr * 0.9, tx, 0.1, 9), {
          fill: col,
          ink: PAL.ink,
          lw: 2.8,
          inside: (p) => { p.fillStyle = rgba(PAL.white, 0.75); p.beginPath(); p.arc(tx - tr * 0.32, ty - tr * 0.34, tr * 0.26, 0, Math.PI * 2); p.fill(); },
        });
        c.fillStyle = '#3d6b4a';
        c.beginPath();
        c.ellipse(tx + 2, ty - tr * 0.8, 3.4, 1.8, 0.2, 0, Math.PI * 2);
        c.fill();
      }
      // leafy greens
      for (let i = 0; i < 3; i += 1) {
        shape(c, (p) => traceLeaf(p, 44 + i * 7, 22, 20, 7, 0.5 + i * 0.3, 4), { fill: i % 2 ? '#6f9a58' : '#4f8a60', ink: PAL.ink, lw: 2.6 });
      }
      // cleaver
      shape(c, (p) => traceRound(p, -4, 6, 24, 15, 3), { fill: '#d4ded8', ink: PAL.ink, lw: 3, drop: { dx: 1.2, dy: 2, color: rgba(PAL.ink, 0.36) } });
      shape(c, (p) => traceRound(p, 16, 10, 14, 5, 2.4), { fill: '#3a2c1e', ink: PAL.ink, lw: 2.8 });
    },
  });
  // steel bowl
  shape(ctx, (c) => traceSmooth(c, [[188, 58], [228, 58], [224, 76], [210, 84], [196, 78]], true), {
    fill: '#8fa39d',
    ink: PAL.ink,
    lw: 4.8,
    drop: { dx: 1.8, dy: 3, color: rgba(PAL.ink, 0.42) },
    inside: (c) => {
      const g = linear(c, 188, 58, 228, 84, [
        [0, rgba('#f4f8f2', 0.95)],
        [0.5, rgba('#aebdb8', 0.9)],
        [1, rgba('#4b5c59', 0.92)],
      ]);
      c.fillStyle = g;
      c.fillRect(184, 54, 48, 32);
      c.fillStyle = '#e8d9b8';
      c.beginPath();
      c.ellipse(208, 60, 19, 5.4, 0, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = PAL.ink;
      c.lineWidth = 2.6;
      c.stroke();
      c.fillStyle = rgba('#e24a32', 0.9);
      c.beginPath();
      c.ellipse(208, 60, 11, 2.8, 0, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = rgba('#f4f8f2', 0.9);
      c.lineWidth = 2.6;
      c.beginPath();
      c.moveTo(190, 68);
      c.quadraticCurveTo(198, 80, 208, 82);
      c.stroke();
    },
  });
  // dish towel hanging from the front
  shape(ctx, (c) => traceSmooth(c, [[196, 100], [224, 100], [222, 132], [212, 138], [200, 132]], true), {
    fill: '#e8dcc0',
    ink: PAL.ink,
    lw: 4.2,
    drop: { dx: 1.8, dy: 2.8, color: rgba(PAL.ink, 0.42) },
    inside: (c) => {
      c.fillStyle = rgba('#e24a32', 0.85);
      c.fillRect(0, 22, 30, 6);
      c.fillStyle = rgba('#2f5f5c', 0.85);
      c.fillRect(0, 30, 30, 4);
      c.strokeStyle = rgba('#a89268', 0.9);
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(6, 4);
      c.lineTo(6, 30);
      c.stroke();
    },
  });
  // warm rim + sparkles
  strokeLine(ctx, [[36, 52], [140, 46], [258, 48]], { color: rgba(PAL.white, 0.9), lw: 4 });
  strokeLine(ctx, [[36, 54], [140, 48]], { color: rgba(PAL.tealWet, 0.9), lw: 3 });
  sparkle(ctx, 248, 52, 4.4, PAL.gold, 0.85);
  sparkle(ctx, 34, 94, 3.4, PAL.white, 0.7);
}

function drawKitchenIsland(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  softShadow(ctx, 145, 158, 130, 14, 0.46);
  // base cabinet (front)
  shape(ctx, (c) => traceSmooth(c, [[26, 92], [270, 92], [276, 106], [272, 148], [262, 158], [40, 158], [28, 148], [22, 106]], true), {
    fill: '#5a4630',
    ink: PAL.ink,
    lw: 6.4,
    drop: { dx: 2.8, dy: 4.6, color: rgba(PAL.ink, 0.46) },
    inside: (c) => {
      const g = linear(c, 20, 0, 280, 0, [
        [0, rgba('#2c2014', 0.92)],
        [0.16, rgba('#8a5a35', 0.92)],
        [0.46, rgba('#bd8249', 0.85)],
        [0.78, rgba('#8a5a35', 0.9)],
        [1, rgba('#2c2014', 0.95)],
      ]);
      c.fillStyle = g;
      c.fillRect(16, 0, 270, 68);
      // drawers & doors
      for (let i = 0; i < 2; i += 1) {
        const x = 42 + i * 112;
        c.fillStyle = rgba('#6b4a2b', 0.92);
        c.beginPath();
        c.roundRect(x, 8, 98, 18, 3);
        c.fill();
        c.strokeStyle = PAL.ink;
        c.lineWidth = 3.2;
        c.stroke();
        c.fillStyle = '#c99a45';
        c.beginPath();
        c.roundRect(x + 36, 13, 26, 6, 3);
        c.fill();
        c.strokeStyle = PAL.ink;
        c.lineWidth = 2.4;
        c.stroke();
        c.fillStyle = rgba('#6b4a2b', 0.92);
        c.beginPath();
        c.roundRect(x, 32, 98, 28, 3);
        c.fill();
        c.strokeStyle = PAL.ink;
        c.lineWidth = 3.2;
        c.stroke();
        c.fillStyle = rgba('#d9a25e', 0.85);
        c.fillRect(x + 6, 35, 86, 2.8);
      }
      // kick plate
      c.fillStyle = '#20160c';
      c.fillRect(26, 58, 244, 8);
      c.strokeStyle = PAL.ink;
      c.lineWidth = 4;
      c.beginPath();
      c.moveTo(0, 62);
      c.lineTo(280, 62);
      c.stroke();
    },
  });
  // steel counter top
  shape(ctx, (c) => traceSmooth(c, [[16, 64], [32, 46], [138, 40], [260, 42], [280, 58], [278, 86], [264, 100], [32, 100], [16, 88]], true), {
    fill: '#aebdb8',
    ink: PAL.ink,
    lw: 6.6,
    drop: { dx: 3, dy: 5, color: rgba(PAL.ink, 0.46) },
    inside: (c) => {
      const g = linear(c, 18, 40, 284, 100, [
        [0, rgba('#f4f8f2', 0.98)],
        [0.26, rgba('#d4ded8', 0.95)],
        [0.55, rgba('#8fa39d', 0.92)],
        [0.8, rgba('#c9d6d0', 0.88)],
        [1, rgba('#5c6f6c', 0.95)],
      ]);
      c.fillStyle = g;
      c.fillRect(14, 40, 268, 62);
      // brushed lines
      c.strokeStyle = rgba('#ffffff', 0.5);
      c.lineWidth = 2;
      for (let i = 0; i < 9; i += 1) {
        c.beginPath();
        c.moveTo(24 + i * 3, 50 + i * 4.4);
        c.lineTo(274 - i * 3, 50 + i * 4.4);
        c.stroke();
      }
      // warm light reflection
      c.fillStyle = rgba(PAL.amber, 0.34);
      c.beginPath();
      c.ellipse(120, 62, 54, 8, -0.06, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = rgba(PAL.tealWet, 0.32);
      c.beginPath();
      c.ellipse(226, 74, 42, 7, 0.04, 0, Math.PI * 2);
      c.fill();
    },
  });
  // big cutting board with vegetables
  shape(ctx, (c) => traceSmooth(c, [[60, 66], [150, 58], [176, 68], [170, 86], [80, 92], [56, 80]], true), {
    fill: '#c99a5e',
    ink: PAL.ink,
    lw: 4.6,
    drop: { dx: 1.8, dy: 3, color: rgba(PAL.ink, 0.42) },
    inside: (c) => {
      c.strokeStyle = rgba('#8a6a3a', 0.85);
      c.lineWidth = 2.4;
      for (let i = 0; i < 4; i += 1) {
        c.beginPath();
        c.moveTo(10, 9 + i * 4.6);
        c.lineTo(96, 5 + i * 4.6);
        c.stroke();
      }
      c.strokeStyle = rgba('#f6e2b8', 0.85);
      c.lineWidth = 2.6;
      c.beginPath();
      c.moveTo(12, 7);
      c.lineTo(92, 3);
      c.stroke();
      // carrots, tomatoes, greens, sliced mushrooms
      for (const [cx, cy, a, col] of [[30, 16, 0.5, '#f08a3c'], [46, 12, 0.2, '#f08a3c'], [62, 16, 0.7, '#f08a3c']] as const) {
        shape(c, (p) => traceLeaf(p, cx, cy, 22, 4.6, a, 2), { fill: col, ink: PAL.ink, lw: 2.6 });
        c.fillStyle = '#4f8a60';
        c.beginPath();
        c.ellipse(cx + Math.cos(a) * 22, cy + Math.sin(a) * 22, 4.6, 2.6, a + 0.4, 0, Math.PI * 2);
        c.fill();
      }
      for (const [tx, ty, tr] of [[38, 30, 7.4], [54, 33, 6.6]] as const) {
        shape(c, (p) => traceBlob(p, tx, ty, tr, tr * 0.9, tx, 0.1, 9), {
          fill: '#e24a32',
          ink: PAL.ink,
          lw: 2.8,
          inside: (p) => { p.fillStyle = rgba(PAL.white, 0.75); p.beginPath(); p.arc(tx - tr * 0.3, ty - tr * 0.32, tr * 0.26, 0, Math.PI * 2); p.fill(); },
        });
      }
      for (let i = 0; i < 4; i += 1) {
        shape(c, (p) => traceLeaf(p, 74 + i * 5, 28 + (i % 2) * 4, 18, 6.6, 0.3 + i * 0.24, 3), { fill: i % 2 ? '#6f9a58' : '#4f8a60', ink: PAL.ink, lw: 2.6 });
      }
      // chef's knife
      shape(c, (p) => traceSmooth(p, [[74, 6], [102, 4], [112, 8], [104, 14], [76, 13]], true), { fill: '#e0eae5', ink: PAL.ink, lw: 2.8, drop: { dx: 1, dy: 1.8, color: rgba(PAL.ink, 0.36) } });
      shape(c, (p) => traceRound(p, 108, 6, 16, 6, 2.8), { fill: '#3a2c1e', ink: PAL.ink, lw: 2.6 });
    },
  });
  // stock pot with steam
  shape(ctx, (c) => traceSmooth(c, [[204, 66], [246, 64], [252, 78], [248, 92], [206, 94], [198, 82]], true), {
    fill: '#68797a',
    ink: PAL.ink,
    lw: 5,
    drop: { dx: 2, dy: 3.4, color: rgba(PAL.ink, 0.44) },
    inside: (c) => {
      const g = linear(c, 198, 64, 252, 94, [
        [0, rgba('#e0eae5', 0.95)],
        [0.35, rgba('#8fa39d', 0.9)],
        [0.7, rgba('#4b5c59', 0.92)],
        [1, rgba('#1c2a28', 0.95)],
      ]);
      c.fillStyle = g;
      c.fillRect(194, 60, 62, 38);
      c.fillStyle = '#2c3a38';
      c.beginPath();
      c.ellipse(225, 66, 24, 6.4, 0, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = PAL.ink;
      c.lineWidth = 3;
      c.stroke();
      c.fillStyle = '#e8c34a';
      c.beginPath();
      c.ellipse(225, 66, 17, 4, 0, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = '#e24a32';
      c.beginPath();
      c.arc(220, 65, 3.4, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = '#4f8a60';
      c.beginPath();
      c.arc(230, 67, 3, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = rgba('#e0eae5', 0.9);
      c.lineWidth = 3;
      c.beginPath();
      c.moveTo(204, 74);
      c.quadraticCurveTo(210, 88, 220, 91);
      c.stroke();
    },
  });
  shape(ctx, (c) => traceTube(c, [[250, 70], [262, 70], [264, 78]], [4, 3.6, 3.2], 5), { fill: '#4b5c59', ink: PAL.ink, lw: 3.4 });
  for (const [sx, sy, sr, a] of [[218, 48, 10, 0.36], [232, 36, 12, 0.26], [222, 24, 13, 0.16]] as const) {
    ctx.save();
    ctx.globalAlpha = a;
    shape(ctx, (c) => traceBlob(c, sx, sy, sr, sr * 0.76, sx, 0.24, 9), { fill: '#e8e2ce', ink: rgba(PAL.ink, 0.35), lw: 2.4 });
    ctx.restore();
  }
  // small bowl of lemons
  shape(ctx, (c) => traceSmooth(c, [[46, 64], [84, 64], [80, 76], [66, 82], [52, 77]], true), {
    fill: '#2f5f5c',
    ink: PAL.ink,
    lw: 4.4,
    drop: { dx: 1.6, dy: 2.6, color: rgba(PAL.ink, 0.42) },
    inside: (c) => {
      for (const [lx, ly] of [[56, 64], [68, 61], [78, 65]] as const) {
        c.fillStyle = '#ffd166';
        c.beginPath();
        c.ellipse(lx, ly, 8, 6.4, 0.2, 0, Math.PI * 2);
        c.fill();
        c.strokeStyle = PAL.ink;
        c.lineWidth = 2.4;
        c.stroke();
        c.fillStyle = rgba(PAL.white, 0.8);
        c.beginPath();
        c.ellipse(lx - 2.4, ly - 2.2, 3.4, 1.8, -0.3, 0, Math.PI * 2);
        c.fill();
      }
      c.strokeStyle = rgba('#8fd0c4', 0.8);
      c.lineWidth = 2.6;
      c.beginPath();
      c.moveTo(48, 70);
      c.quadraticCurveTo(62, 78, 82, 70);
      c.stroke();
    },
  });
  // hanging towel on the side
  shape(ctx, (c) => traceSmooth(c, [[246, 100], [272, 100], [270, 128], [260, 136], [248, 128]], true), {
    fill: '#e8dcc0',
    ink: PAL.ink,
    lw: 4,
    drop: { dx: 1.6, dy: 2.6, color: rgba(PAL.ink, 0.42) },
    inside: (c) => {
      c.fillStyle = rgba('#2f5f5c', 0.9);
      c.fillRect(0, 18, 30, 5);
      c.fillStyle = rgba('#e24a32', 0.9);
      c.fillRect(0, 25, 30, 3.4);
      c.strokeStyle = rgba('#a89268', 0.9);
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(8, 4);
      c.lineTo(8, 28);
      c.stroke();
    },
  });
  // warm rim + sparkle
  strokeLine(ctx, [[36, 50], [140, 44], [258, 46]], { color: rgba(PAL.white, 0.9), lw: 4 });
  strokeLine(ctx, [[36, 52], [134, 46]], { color: rgba(PAL.tealWet, 0.9), lw: 3 });
  sparkle(ctx, 244, 48, 4.4, PAL.gold, 0.85);
  sparkle(ctx, 110, 44, 3.4, PAL.white, 0.7);
}

/* end of interior part A (stove, fridge, pantry, shelf, console, server, locker, medical, breaker, terminal, lamp, rug appended below) */

function drawStove(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  softShadow(ctx, 95, 158, 80, 12, 0.46);
  // backguard
  shape(ctx, (c) => traceRound(c, 30, 20, 134, 40, 7), {
    fill: '#5c6f6c',
    ink: PAL.ink,
    lw: 5.8,
    drop: { dx: 2.4, dy: 4, color: rgba(PAL.ink, 0.44) },
    inside: (c) => {
      const g = linear(c, 0, 0, 0, 40, [
        [0, rgba('#e0eae5', 0.96)],
        [0.3, rgba('#aebdb8', 0.92)],
        [0.75, rgba('#5c6f6c', 0.92)],
        [1, rgba('#2c3a38', 0.95)],
      ]);
      c.fillStyle = g;
      c.fillRect(0, 0, 134, 40);
      // clock dial
      c.fillStyle = '#f4e9cf';
      c.beginPath();
      c.arc(67, 20, 13, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = PAL.ink;
      c.lineWidth = 3;
      c.stroke();
      c.strokeStyle = '#1b1c14';
      c.lineWidth = 2.4;
      c.beginPath();
      c.moveTo(67, 20);
      c.lineTo(67, 12);
      c.moveTo(67, 20);
      c.lineTo(73, 23);
      c.stroke();
      c.fillStyle = PAL.amber;
      c.beginPath();
      c.arc(67, 20, 2.2, 0, Math.PI * 2);
      c.fill();
      // brand plate + knobs
      c.fillStyle = '#16322f';
      c.beginPath();
      c.roundRect(14, 15, 32, 12, 3);
      c.fill();
      c.strokeStyle = PAL.ink;
      c.lineWidth = 2.4;
      c.stroke();
      tracked(c, 'NUBLAR', 30, 21.6, 1.2, '700 7px Georgia, serif', '#f2b33d');
      for (let i = 0; i < 3; i += 1) {
        c.fillStyle = '#2c3a38';
        c.beginPath();
        c.arc(98 + i * 13, 20, 5.6, 0, Math.PI * 2);
        c.fill();
        c.strokeStyle = PAL.ink;
        c.lineWidth = 2.4;
        c.stroke();
        c.fillStyle = PAL.amber;
        c.fillRect(97 + i * 13, 17, 2.2, 6);
      }
    },
  });
  // cooktop top surface
  shape(ctx, (c) => traceSmooth(c, [[22, 76], [34, 50], [160, 48], [170, 74], [166, 86], [26, 86]], true), {
    fill: '#4b5c59',
    ink: PAL.ink,
    lw: 6.2,
    drop: { dx: 2.8, dy: 4.6, color: rgba(PAL.ink, 0.46) },
    inside: (c) => {
      const g = linear(c, 22, 48, 170, 88, [
        [0, rgba('#e0eae5', 0.95)],
        [0.3, rgba('#aebdb8', 0.92)],
        [0.62, rgba('#68797a', 0.92)],
        [1, rgba('#2c3a38', 0.95)],
      ]);
      c.fillStyle = g;
      c.fillRect(20, 48, 154, 40);
      // back vent strip
      c.fillStyle = rgba('#1c2a28', 0.9);
      for (let i = 0; i < 10; i += 1) c.fillRect(36 + i * 12, 51, 6, 4);
      // burner grates
      const burner = (bx: number, by: number, br: number) => {
        c.fillStyle = '#1c2a28';
        c.beginPath();
        c.ellipse(bx, by, br, br * 0.48, 0, 0, Math.PI * 2);
        c.fill();
        c.strokeStyle = '#8fa39d';
        c.lineWidth = 3.4;
        c.beginPath();
        c.ellipse(bx, by, br, br * 0.48, 0, 0, Math.PI * 2);
        c.stroke();
        c.strokeStyle = '#3a4749';
        c.lineWidth = 3.6;
        for (let k = 0; k < 4; k += 1) {
          const a = (k / 4) * Math.PI * 2 + 0.6;
          c.beginPath();
          c.moveTo(bx - Math.cos(a) * br * 0.8, by - Math.sin(a) * br * 0.4);
          c.lineTo(bx + Math.cos(a) * br * 0.8, by + Math.sin(a) * br * 0.4);
          c.stroke();
        }
        c.fillStyle = '#2c3a38';
        c.beginPath();
        c.ellipse(bx, by, br * 0.36, br * 0.18, 0, 0, Math.PI * 2);
        c.fill();
      };
      burner(60, 62, 18);
      burner(104, 60, 17);
      burner(140, 64, 15);
      burner(86, 76, 15);
      // warm flame glow under the pot
      const fg = c.createRadialGradient(60, 64, 2, 60, 64, 24);
      fg.addColorStop(0, rgba(PAL.gold, 0.85));
      fg.addColorStop(0.5, rgba(PAL.ember, 0.5));
      fg.addColorStop(1, rgba(PAL.ember, 0));
      c.fillStyle = fg;
      c.beginPath();
      c.ellipse(60, 64, 24, 12, 0, 0, Math.PI * 2);
      c.fill();
    },
  });
  // stock pot on front-left burner
  shape(ctx, (c) => traceSmooth(c, [[40, 42], [80, 40], [86, 60], [82, 74], [42, 76], [36, 60]], true), {
    fill: '#68797a',
    ink: PAL.ink,
    lw: 5,
    drop: { dx: 2, dy: 3.4, color: rgba(PAL.ink, 0.44) },
    inside: (c) => {
      const g = linear(c, 36, 40, 86, 76, [
        [0, rgba('#f4f8f2', 0.96)],
        [0.35, rgba('#aebdb8', 0.92)],
        [0.72, rgba('#4b5c59', 0.94)],
        [1, rgba('#1c2a28', 0.95)],
      ]);
      c.fillStyle = g;
      c.fillRect(34, 38, 54, 40);
      c.fillStyle = '#2c3a38';
      c.beginPath();
      c.ellipse(60, 42, 22, 7, 0, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = PAL.ink;
      c.lineWidth = 3;
      c.stroke();
      c.fillStyle = '#e8c34a';
      c.beginPath();
      c.ellipse(60, 42, 15, 4.4, 0, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = '#e24a32';
      c.beginPath();
      c.arc(56, 41, 3.4, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = '#4f8a60';
      c.beginPath();
      c.arc(65, 43, 3, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = rgba('#e0eae5', 0.9);
      c.lineWidth = 3;
      c.beginPath();
      c.moveTo(42, 50);
      c.quadraticCurveTo(48, 68, 58, 73);
      c.stroke();
    },
  });
  // kettle on back-right
  shape(ctx, (c) => traceBlob(c, 136, 58, 15, 13, 4, 0.1, 10), {
    fill: '#b5562c',
    ink: PAL.ink,
    lw: 4.4,
    drop: { dx: 1.6, dy: 2.8, color: rgba(PAL.ink, 0.42) },
    inside: (c) => {
      c.fillStyle = rgba('#f08a52', 0.95);
      c.beginPath();
      c.ellipse(-4, -5, 7, 4, -0.3, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = rgba('#ffe0c0', 0.85);
      c.lineWidth = 2.4;
      c.beginPath();
      c.arc(0, 0, 10, 3.6, 5.2);
      c.stroke();
    },
  });
  shape(ctx, (c) => traceTube(c, [[124, 52], [120, 44], [126, 40]], [3, 2.6, 2.2], 5), { fill: '#4b5c59', ink: PAL.ink, lw: 3 });
  shape(ctx, (c) => traceTube(c, [[138, 46], [140, 38], [148, 38]], [3.4, 3, 2.6], 5), { fill: '#4b5c59', ink: PAL.ink, lw: 3 });
  // steam
  for (const [sx, sy, sr, a] of [[56, 28, 10, 0.34], [70, 18, 12, 0.24], [126, 28, 9, 0.26]] as const) {
    ctx.save();
    ctx.globalAlpha = a;
    shape(ctx, (c) => traceBlob(c, sx, sy, sr, sr * 0.76, sx, 0.24, 9), { fill: '#e8e2ce', ink: rgba(PAL.ink, 0.35), lw: 2.4 });
    ctx.restore();
  }
  // oven body
  shape(ctx, (c) => traceRound(c, 28, 84, 136, 70, 7), {
    fill: '#5c6f6c',
    ink: PAL.ink,
    lw: 6.2,
    drop: { dx: 2.8, dy: 4.6, color: rgba(PAL.ink, 0.46) },
    inside: (c) => {
      const g = linear(c, 28, 84, 164, 154, [
        [0, rgba('#e0eae5', 0.98)],
        [0.3, rgba('#aebdb8', 0.92)],
        [0.68, rgba('#5c6f6c', 0.92)],
        [1, rgba('#2c3a38', 0.95)],
      ]);
      c.fillStyle = g;
      c.fillRect(0, 0, 136, 70);
      // control strip
      c.fillStyle = '#3a4749';
      c.fillRect(4, 4, 128, 12);
      c.strokeStyle = PAL.ink;
      c.lineWidth = 2.4;
      c.strokeRect(4, 4, 128, 12);
      for (let i = 0; i < 5; i += 1) {
        c.fillStyle = i === 2 ? PAL.amber : '#1c2a28';
        c.beginPath();
        c.arc(18 + i * 24, 10, 3.4, 0, Math.PI * 2);
        c.fill();
        c.strokeStyle = PAL.ink;
        c.lineWidth = 1.8;
        c.stroke();
      }
      c.fillStyle = PAL.amber;
      c.beginPath();
      c.arc(112, 10, 3.4, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = PAL.ink;
      c.lineWidth = 1.8;
      c.stroke();
      // oven door
      c.fillStyle = '#8fa39d';
      c.beginPath();
      c.roundRect(12, 20, 112, 44, 6);
      c.fill();
      c.strokeStyle = PAL.ink;
      c.lineWidth = 4;
      c.stroke();
      c.fillStyle = rgba('#f4f8f2', 0.85);
      c.beginPath();
      c.roundRect(16, 23, 104, 5, 3);
      c.fill();
      // window with warm glow
      c.fillStyle = '#1b2b2c';
      c.beginPath();
      c.roundRect(26, 32, 84, 26, 5);
      c.fill();
      c.strokeStyle = PAL.ink;
      c.lineWidth = 3.4;
      c.stroke();
      const og = c.createRadialGradient(68, 46, 2, 68, 46, 46);
      og.addColorStop(0, rgba(PAL.gold, 0.85));
      og.addColorStop(0.55, rgba(PAL.ember, 0.4));
      og.addColorStop(1, rgba(PAL.ember, 0));
      c.fillStyle = og;
      c.beginPath();
      c.roundRect(28, 34, 80, 22, 4);
      c.fill();
      c.strokeStyle = rgba('#3a2c1e', 0.9);
      c.lineWidth = 2.4;
      c.beginPath();
      c.moveTo(30, 42);
      c.lineTo(106, 42);
      c.moveTo(30, 50);
      c.lineTo(106, 50);
      c.stroke();
      c.fillStyle = rgba(PAL.ink, 0.65);
      c.beginPath();
      c.ellipse(52, 48, 14, 7, 0, 0, Math.PI * 2);
      c.fill();
      // handle bar
      c.fillStyle = '#e0eae5';
      c.beginPath();
      c.roundRect(16, 16, 104, 6, 3);
      c.fill();
      c.strokeStyle = PAL.ink;
      c.lineWidth = 2.8;
      c.stroke();
      // kick plate
      c.fillStyle = '#2c3a38';
      c.fillRect(8, 64, 120, 5);
      c.strokeStyle = PAL.ink;
      c.lineWidth = 3;
      c.beginPath();
      c.moveTo(0, 68);
      c.lineTo(140, 68);
      c.stroke();
    },
  });
  lampHalo(ctx, 68, 46, 26, PAL.gold, 0.42);
  // side panel shading
  shape(ctx, (c) => traceRound(c, 160, 86, 8, 66, 3), { fill: '#2c3a38', ink: PAL.ink, lw: 4.4 });
  sparkle(ctx, 64, 28, 4, PAL.gold, 0.85);
  sparkle(ctx, 150, 44, 3.4, PAL.white, 0.7);
}

function drawFridge(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  softShadow(ctx, 72, 246, 58, 10, 0.46);
  // body top edge
  shape(ctx, (c) => traceRound(c, 26, 18, 96, 24, 7), {
    fill: '#8fa39d',
    ink: PAL.ink,
    lw: 5.8,
    drop: { dx: 2.4, dy: 4, color: rgba(PAL.ink, 0.44) },
    inside: (c) => {
      c.fillStyle = rgba('#e0eae5', 0.95);
      c.fillRect(4, 3, 88, 5);
      c.fillStyle = rgba('#4b5c59', 0.9);
      c.fillRect(4, 13, 88, 5);
    },
  });
  // main body
  shape(ctx, (c) => traceRound(c, 24, 34, 100, 214, 8), {
    fill: '#aebdb8',
    ink: PAL.ink,
    lw: 6.4,
    drop: { dx: 3, dy: 5, color: rgba(PAL.ink, 0.46) },
    inside: (c) => {
      const g = linear(c, 24, 34, 124, 248, [
        [0, rgba('#f4f8f2', 0.98)],
        [0.22, rgba('#d4ded8', 0.95)],
        [0.52, rgba('#aebdb8', 0.92)],
        [0.78, rgba('#68797a', 0.92)],
        [1, rgba('#2c3a38', 0.96)],
      ]);
      c.fillStyle = g;
      c.fillRect(0, 0, 100, 214);
      // brushed vertical streaks
      c.strokeStyle = rgba('#ffffff', 0.5);
      c.lineWidth = 2;
      for (let i = 0; i < 7; i += 1) {
        c.beginPath();
        c.moveTo(8 + i * 13, 26);
        c.lineTo(8 + i * 13, 200);
        c.stroke();
      }
      // door split
      c.strokeStyle = PAL.ink;
      c.lineWidth = 4.4;
      c.beginPath();
      c.moveTo(2, 62);
      c.lineTo(98, 62);
      c.stroke();
      c.fillStyle = rgba('#0d1513', 0.9);
      c.fillRect(2, 58, 96, 4);
      // freezer handle
      c.fillStyle = '#e0eae5';
      c.beginPath();
      c.roundRect(78, 18, 9, 34, 4.4);
      c.fill();
      c.strokeStyle = PAL.ink;
      c.lineWidth = 3.4;
      c.stroke();
      c.fillStyle = rgba('#ffffff', 0.95);
      c.fillRect(80.4, 21, 3, 24);
      // fridge handle
      c.fillStyle = '#e0eae5';
      c.beginPath();
      c.roundRect(78, 74, 9, 76, 4.4);
      c.fill();
      c.strokeStyle = PAL.ink;
      c.lineWidth = 3.4;
      c.stroke();
      c.fillStyle = rgba('#ffffff', 0.95);
      c.fillRect(80.4, 78, 3, 58);
      // hinges
      for (const hy of [44, 96, 196]) {
        c.fillStyle = '#68797a';
        c.beginPath();
        c.roundRect(0, hy, 8, 18, 3);
        c.fill();
        c.strokeStyle = PAL.ink;
        c.lineWidth = 2.8;
        c.stroke();
      }
      // notes and magnets
      shape(c, (p) => traceRound(p, 16, 92, 28, 22, 2.6), { fill: '#f4e9cf', ink: PAL.ink, lw: 2.8, drop: { dx: 1.2, dy: 2, color: rgba(PAL.ink, 0.36) } });
      c.strokeStyle = rgba('#8a744a', 0.9);
      c.lineWidth = 2;
      for (let i = 0; i < 3; i += 1) {
        c.beginPath();
        c.moveTo(20, 98 + i * 5);
        c.lineTo(40 - i * 3, 98 + i * 5);
        c.stroke();
      }
      shape(c, (p) => traceRound(p, 22, 84, 14, 10, 2), { fill: '#ffd166', ink: PAL.ink, lw: 2.4 });
      shape(c, (p) => traceRound(p, 48, 84, 24, 16, 2.2), { fill: '#e8d9b8', ink: PAL.ink, lw: 2.6, drop: { dx: 1, dy: 1.6, color: rgba(PAL.ink, 0.34) } });
      c.fillStyle = '#d9c9a4';
      c.beginPath();
      c.roundRect(50, 96, 20, 5, 2);
      c.fill();
      c.strokeStyle = PAL.ink;
      c.lineWidth = 1.8;
      c.stroke();
      // dino magnet
      shape(c, (p) => traceSmooth(p, [[46, 116], [52, 110], [62, 110], [66, 114], [60, 118], [56, 124], [52, 122], [54, 118], [48, 120]], true), { fill: '#e24a32', ink: PAL.ink, lw: 2.2 });
      // "keep closed" sign
      shape(c, (p) => traceRound(p, 14, 140, 34, 22, 3), { fill: '#16322f', ink: PAL.ink, lw: 3 });
      tracked(c, '随手关门', 31, 147.6, 1.2, '700 7px "Songti SC", "STSong", serif', '#f2b33d');
      tracked(c, 'KEEP CLOSED', 31, 156, 0.8, '700 5px Georgia, serif', '#f4e9cf');
      // rust & grime at the base + dents
      c.fillStyle = rgba('#a4552f', 0.72);
      c.beginPath();
      c.ellipse(22, 198, 12, 10, 0.2, 0, Math.PI * 2);
      c.fill();
      c.beginPath();
      c.ellipse(92, 164, 8, 12, 0.1, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = rgba(PAL.ink, 0.35);
      c.beginPath();
      c.ellipse(48, 184, 20, 8, 0.2, 0, Math.PI * 2);
      c.fill();
      // vent grille
      c.fillStyle = '#2c3a38';
      c.fillRect(8, 190, 84, 14);
      c.strokeStyle = PAL.ink;
      c.lineWidth = 2.8;
      c.strokeRect(8, 190, 84, 14);
      c.fillStyle = '#0d1513';
      for (let i = 0; i < 7; i += 1) c.fillRect(13 + i * 11, 193, 6, 8);
      // wet highlight
      c.strokeStyle = rgba(PAL.tealWet, 0.85);
      c.lineWidth = 3.6;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(12, 40);
      c.lineTo(12, 70);
      c.stroke();
    },
  });
  // little magnet note on top edge + sparkle
  sparkle(ctx, 108, 30, 4.2, PAL.gold, 0.85);
  // shadow at the base
  softShadow(ctx, 74, 250, 58, 8, 0.42);
}

function drawPantryDoor(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  softShadow(ctx, 75, 212, 62, 11, 0.44);
  // frame
  shape(ctx, (c) => traceRound(c, 12, 14, 126, 200, 8), {
    fill: '#3a4749',
    ink: PAL.ink,
    lw: 6.2,
    drop: { dx: 3, dy: 5, color: rgba(PAL.ink, 0.46) },
    inside: (c) => {
      c.fillStyle = '#4b5c59';
      c.fillRect(6, 6, 114, 188);
      const g = linear(c, 12, 0, 126, 0, [
        [0, rgba('#14201e', 0.85)],
        [0.22, rgba('#68797a', 0.4)],
        [0.8, rgba('#aebdb8', 0.5)],
        [1, rgba('#14201e', 0.85)],
      ]);
      c.fillStyle = g;
      c.fillRect(6, 6, 114, 188);
    },
  });
  // door leaf (swinging, slightly ajar, warmer light leaking on the right edge)
  shape(ctx, (c) => traceSmooth(c, [[26, 64], [124, 68], [126, 200], [24, 200]], true), {
    fill: '#6b7d72',
    ink: PAL.ink,
    lw: 6,
    drop: { dx: 2.8, dy: 4.6, color: rgba(PAL.ink, 0.46) },
    inside: (c) => {
      const g = linear(c, 24, 64, 126, 200, [
        [0, rgba('#c9d6d0', 0.9)],
        [0.28, rgba('#8fa39d', 0.9)],
        [0.62, rgba('#55705c', 0.9)],
        [1, rgba('#2a3c34', 0.95)],
      ]);
      c.fillStyle = g;
      c.fillRect(20, 60, 110, 144);
      // kick plate
      c.fillStyle = '#aebdb8';
      c.beginPath();
      c.roundRect(12, 106, 92, 26, 4);
      c.fill();
      c.strokeStyle = PAL.ink;
      c.lineWidth = 3.6;
      c.stroke();
      c.fillStyle = rgba('#f4f8f2', 0.85);
      c.fillRect(16, 109, 84, 3.4);
      c.fillStyle = rgba('#4b5c59', 0.8);
      c.fillRect(16, 124, 84, 4);
      // scuffs & dents on the kick plate
      c.strokeStyle = rgba(PAL.ink, 0.8);
      c.lineWidth = 2.4;
      for (let i = 0; i < 4; i += 1) {
        c.beginPath();
        c.moveTo(24 + i * 16, 114 + (i % 2) * 6);
        c.lineTo(36 + i * 16, 116 + (i % 2) * 6);
        c.stroke();
      }
      // porthole window
      c.fillStyle = '#ffd166';
      c.beginPath();
      c.arc(74, 78, 23, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = PAL.ink;
      c.lineWidth = 5.4;
      c.stroke();
      const wg = radial(c, 70, 72, 2, 26, [
        [0, rgba('#fff6d0', 1)],
        [0.5, rgba('#ffd166', 0.95)],
        [1, rgba('#c8781e', 0.95)],
      ]);
      c.fillStyle = wg;
      c.beginPath();
      c.arc(74, 78, 20, 0, Math.PI * 2);
      c.fill();
      // shelves silhouette inside
      c.fillStyle = 'rgba(70,44,20,0.85)';
      c.fillRect(60, 70, 28, 4);
      c.beginPath();
      c.roundRect(64, 60, 9, 12, 2);
      c.fill();
      c.beginPath();
      c.roundRect(78, 62, 8, 10, 2);
      c.fill();
      c.strokeStyle = 'rgba(40,24,12,0.95)';
      c.lineWidth = 4;
      c.beginPath();
      c.moveTo(74, 56);
      c.lineTo(74, 100);
      c.moveTo(52, 78);
      c.lineTo(96, 78);
      c.stroke();
      // reflection
      c.fillStyle = rgba(PAL.white, 0.42);
      c.beginPath();
      c.moveTo(60, 62);
      c.lineTo(70, 58);
      c.lineTo(54, 90);
      c.lineTo(48, 86);
      c.closePath();
      c.fill();
      // push plate + handle
      c.fillStyle = INT.brass;
      c.beginPath();
      c.roundRect(28, 120, 12, 32, 4);
      c.fill();
      c.strokeStyle = PAL.ink;
      c.lineWidth = 3;
      c.stroke();
      c.fillStyle = INT.brassHi;
      c.fillRect(30.4, 123, 3, 22);
      c.fillStyle = INT.brass;
      c.beginPath();
      c.arc(34, 160, 6, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = PAL.ink;
      c.lineWidth = 2.6;
      c.stroke();
      // hinges on the left
      for (const hy of [78, 132, 184]) {
        c.fillStyle = '#68797a';
        c.beginPath();
        c.roundRect(0, hy, 10, 16, 3);
        c.fill();
        c.strokeStyle = PAL.ink;
        c.lineWidth = 2.8;
        c.stroke();
      }
      // grime at the bottom
      c.fillStyle = rgba(PAL.ink, 0.35);
      c.beginPath();
      c.ellipse(70, 198, 44, 10, 0, 0, Math.PI * 2);
      c.fill();
      // warm light spill at the ajar edge
      c.strokeStyle = rgba(PAL.gold, 0.9);
      c.lineWidth = 4;
      c.beginPath();
      c.moveTo(124, 70);
      c.lineTo(126, 198);
      c.stroke();
    },
  });
  // sign plate on the frame
  shape(ctx, (c) => traceRound(c, 34, 22, 82, 30, 5), {
    fill: '#16322f',
    ink: PAL.ink,
    lw: 4.6,
    drop: { dx: 1.8, dy: 3, color: rgba(PAL.ink, 0.44) },
    inside: (c) => {
      c.strokeStyle = '#f2b33d';
      c.lineWidth = 2.8;
      c.beginPath();
      c.roundRect(3, 3, 76, 24, 3);
      c.stroke();
      // pot icon
      c.fillStyle = '#ffd166';
      c.beginPath();
      c.roundRect(8, 12, 14, 9, 2.4);
      c.fill();
      c.fillRect(6, 10, 18, 3);
      c.strokeStyle = PAL.ink;
      c.lineWidth = 2;
      c.strokeRect(8, 12, 14, 9);
    },
  });
  tracked(ctx, '储藏室', 88, 33, 3, '700 14px "Songti SC", "STSong", serif', '#f4e9cf');
  tracked(ctx, 'PANTRY', 88, 43.4, 2.4, '700 7px Georgia, serif', '#f2b33d');
  lampHalo(ctx, 74, 78, 34, PAL.gold, 0.62);
  warmPool(ctx, 92, 208, 54, 11, 0.6);
  ctx.save();
  ctx.fillStyle = rgba(PAL.amber, 0.9);
  ctx.fillRect(36, 202, 80, 3);
  ctx.restore();
  softShadow(ctx, 78, 214, 64, 10, 0.42);
  sparkle(ctx, 116, 34, 4, PAL.gold, 0.85);
}

function drawShelf(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  softShadow(ctx, 95, 192, 82, 12, 0.46);
  // back panel
  shape(ctx, (c) => traceRound(c, 28, 30, 134, 162, 4), {
    fill: '#3a3c30',
    ink: PAL.ink,
    lw: 4.8,
    inside: (c) => {
      c.fillStyle = rgba('#1c1e18', 0.9);
      c.fillRect(4, 4, 126, 154);
      c.fillStyle = rgba('#5a5c48', 0.5);
      c.fillRect(4, 4, 126, 10);
    },
  });
  // uprights
  for (const ux of [18, 158]) {
    shape(ctx, (c) => traceRound(c, ux, 22, 14, 176, 4), {
      fill: '#4a5c58',
      ink: PAL.ink,
      lw: 5,
      drop: { dx: 2, dy: 3.4, color: rgba(PAL.ink, 0.44) },
      inside: (c) => {
        c.fillStyle = rgba('#d4ded8', 0.9);
        c.fillRect(2.6, 5, 3.6, 162);
        c.fillStyle = rgba(PAL.amber, 0.8);
        c.fillRect(2.6, 86, 3.6, 18);
      },
    });
  }
  // shelves
  const shelfY = [48, 94, 140, 186];
  for (let s = 0; s < shelfY.length; s += 1) {
    const y = shelfY[s];
    shape(ctx, (c) => traceRound(c, 22, y, 146, 12, 3), {
      fill: s === 3 ? '#5a3f26' : '#8a6a3c',
      ink: PAL.ink,
      lw: 4.4,
      drop: { dx: 1.8, dy: 3, color: rgba(PAL.ink, 0.44) },
      inside: (c) => {
        c.fillStyle = rgba('#e0b478', 0.9);
        c.fillRect(3, 2, 140, 3.4);
        c.fillStyle = rgba('#3a2817', 0.9);
        c.fillRect(3, 8, 140, 2.8);
      },
    });
  }
  // ---- shelf 1 (top, y 48): boxes + jars ----
  shape(ctx, (c) => traceRound(c, 34, 14, 34, 34, 4), {
    fill: '#b5562c',
    ink: PAL.ink,
    lw: 4,
    drop: { dx: 1.6, dy: 2.6, color: rgba(PAL.ink, 0.42) },
    inside: (c) => {
      c.fillStyle = '#f4e9cf';
      c.beginPath();
      c.roundRect(5, 10, 24, 14, 2);
      c.fill();
      c.fillStyle = '#1b1c14';
      c.fillRect(8, 13, 18, 2.4);
      c.fillRect(8, 18, 12, 2);
      c.fillStyle = rgba('#f08a52', 0.9);
      c.fillRect(4, 2, 26, 5);
    },
  });
  shape(ctx, (c) => traceRound(c, 74, 20, 26, 28, 3), {
    fill: '#e8c34a',
    ink: PAL.ink,
    lw: 3.8,
    drop: { dx: 1.4, dy: 2.4, color: rgba(PAL.ink, 0.42) },
    inside: (c) => {
      c.fillStyle = '#16322f';
      c.beginPath();
      c.moveTo(13, 6);
      c.lineTo(19, 13);
      c.lineTo(13, 12);
      c.lineTo(15, 20);
      c.lineTo(7, 14);
      c.lineTo(13, 14);
      c.closePath();
      c.fill();
    },
  });
  // jars
  for (const [jx, jw, jh, col] of [[108, 16, 26, '#f08a3c'], [128, 14, 22, '#e24a32'], [144, 13, 20, '#6fb3a9']] as const) {
    shape(ctx, (c) => traceRound(c, jx, 48 - jh - 2, jw, jh, 4), {
      fill: rgba(col, 0.92),
      ink: PAL.ink,
      lw: 3.4,
      drop: { dx: 1.2, dy: 2, color: rgba(PAL.ink, 0.38) },
      inside: (c) => {
        c.fillStyle = rgba(PAL.white, 0.45);
        c.fillRect(2.6, 4, 3.2, jh - 10);
        c.fillStyle = '#f4e9cf';
        c.fillRect(2, jh * 0.4, jw - 4, jh * 0.32);
        c.fillStyle = '#1b1c14';
        c.fillRect(4, jh * 0.48, jw - 8, 2);
      },
    });
    shape(ctx, (c) => traceRound(c, jx + 1, 48 - jh - 6, jw - 2, 6, 2.4), { fill: '#c99a45', ink: PAL.ink, lw: 2.8 });
  }
  // ---- shelf 2 (y 94): cans + sacks ----
  for (let i = 0; i < 5; i += 1) {
    const cx = 38 + i * 21;
    const col = ['#e24a32', '#e8c34a', '#3f7f7a', '#f08a3c', '#b5562c'][i];
    shape(ctx, (c) => traceRound(c, cx, 62, 17, 32, 4), {
      fill: col,
      ink: PAL.ink,
      lw: 3.6,
      drop: { dx: 1.2, dy: 2, color: rgba(PAL.ink, 0.38) },
      inside: (c) => {
        c.fillStyle = rgba(PAL.white, 0.75);
        c.fillRect(3, 2.6, 11, 3);
        c.fillStyle = '#f4e9cf';
        c.beginPath();
        c.roundRect(2, 12, 13, 12, 2);
        c.fill();
        c.fillStyle = '#1b1c14';
        c.fillRect(4, 15, 9, 2);
        c.fillRect(4, 19, 6, 1.8);
        c.fillStyle = rgba(PAL.ink, 0.35);
        c.fillRect(12, 4, 3, 26);
      },
    });
    shape(ctx, (c) => traceBlob(c, cx + 8.5, 64, 8.6, 3.4, i + 2, 0.06, 10), { fill: '#d4ded8', ink: PAL.ink, lw: 2.6 });
  }
  // flour sack
  shape(ctx, (c) => traceSmooth(c, [[136, 66], [140, 62], [158, 62], [162, 68], [160, 94], [140, 94]], true), {
    fill: '#e8dcc0',
    ink: PAL.ink,
    lw: 3.8,
    drop: { dx: 1.4, dy: 2.4, color: rgba(PAL.ink, 0.42) },
    inside: (c) => {
      c.fillStyle = '#c9b78d';
      c.beginPath();
      c.ellipse(12, 24, 8, 8, 0, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = '#a4552f';
      c.beginPath();
      c.roundRect(4, 10, 17, 9, 2);
      c.fill();
      c.strokeStyle = PAL.ink;
      c.lineWidth = 2;
      c.stroke();
    },
  });
  shape(ctx, (c) => traceRound(c, 136, 58, 26, 7, 3), { fill: '#c9b78d', ink: PAL.ink, lw: 3 });
  // ---- shelf 3 (y 140): bottles + tins + a box ----
  for (const [bx, bh, col] of [[38, 30, '#2f5f5c'], [58, 36, '#a4552f'], [80, 28, '#e8c34a'], [98, 34, '#4f8a60'], [120, 30, '#8a5a35']] as const) {
    shape(ctx, (c) => traceSmooth(c, [[bx, 138], [bx + 2, 138 - bh * 0.6], [bx + 6, 138 - bh * 0.72], [bx + 7, 138 - bh], [bx + 13, 138 - bh], [bx + 14, 138 - bh * 0.72], [bx + 18, 138 - bh * 0.6], [bx + 20, 138]], true), {
      fill: col,
      ink: PAL.ink,
      lw: 3.4,
      drop: { dx: 1.2, dy: 2, color: rgba(PAL.ink, 0.38) },
      inside: (c) => {
        c.fillStyle = rgba(PAL.white, 0.5);
        c.fillRect(6, 4, 3, bh - 10);
        c.fillStyle = '#f4e9cf';
        c.beginPath();
        c.roundRect(4, bh * 0.42, 12, 10, 2);
        c.fill();
        c.fillStyle = '#1b1c14';
        c.fillRect(6, bh * 0.48, 8, 1.8);
        c.fillRect(6, bh * 0.54, 6, 1.8);
      },
    });
    shape(ctx, (c) => traceRound(c, bx + 4, 138 - bh - 6, 9, 7, 2.4), { fill: '#3a2c1e', ink: PAL.ink, lw: 2.6 });
  }
  // tipped tin + stacked tins
  for (let i = 0; i < 3; i += 1) {
    shape(ctx, (c) => traceRound(c, 142, 108 + i * 10, 26, 9, 3.4), {
      fill: i === 1 ? '#e24a32' : '#68797a',
      ink: PAL.ink,
      lw: 3,
      inside: (c) => {
        c.fillStyle = rgba(PAL.white, 0.7);
        c.fillRect(3, 2, 18, 2.4);
      },
    });
  }
  shape(ctx, (c) => traceRound(c, 120, 126, 24, 12, 4), { fill: '#e8c34a', ink: PAL.ink, lw: 3, drop: { dx: 1, dy: 1.8, color: rgba(PAL.ink, 0.38) } });
  // ---- bottom shelf (y 186): crate + bottle ----
  shape(ctx, (c) => traceRound(c, 40, 156, 56, 30, 4), {
    fill: '#a87a48',
    ink: PAL.ink,
    lw: 4.2,
    drop: { dx: 1.8, dy: 3, color: rgba(PAL.ink, 0.44) },
    inside: (c) => {
      c.fillStyle = rgba('#d9b078', 0.9);
      c.fillRect(3, 2, 50, 4);
      c.strokeStyle = rgba('#5a3c20', 0.9);
      c.lineWidth = 2.4;
      for (let i = 1; i < 3; i += 1) {
        c.beginPath();
        c.moveTo(4, i * 8 + 2);
        c.lineTo(52, i * 8 + 2);
        c.stroke();
      }
      c.fillStyle = '#16322f';
      c.beginPath();
      c.roundRect(16, 10, 24, 12, 2);
      c.fill();
      tracked(c, 'NUBLAR', 28, 16.6, 1, '700 6px Georgia, serif', '#f2b33d');
    },
  });
  shape(ctx, (c) => traceRound(c, 110, 160, 20, 26, 4), {
    fill: '#3f7f7a',
    ink: PAL.ink,
    lw: 3.6,
    drop: { dx: 1.4, dy: 2.4, color: rgba(PAL.ink, 0.42) },
    inside: (c) => {
      c.fillStyle = rgba(PAL.white, 0.5);
      c.fillRect(3, 4, 3.4, 16);
      c.fillStyle = '#f4e9cf';
      c.fillRect(3, 9, 14, 10);
      c.fillStyle = '#a4552f';
      c.fillRect(3, 21, 14, 3.4);
    },
  });
  // warm rim + dust
  strokeLine(ctx, [[32, 44], [160, 42]], { color: rgba(PAL.amberLight, 0.85), lw: 3.2 });
  sparkle(ctx, 150, 30, 3.8, PAL.gold, 0.82);
  sparkle(ctx, 36, 100, 3.2, PAL.white, 0.65);
}

function drawConsole(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  softShadow(ctx, 145, 172, 130, 14, 0.48);
  // back monitor riser / wall unit
  shape(ctx, (c) => traceRound(c, 40, 18, 210, 86, 8), {
    fill: '#2c2a2c',
    ink: PAL.ink,
    lw: 6.2,
    drop: { dx: 2.8, dy: 4.6, color: rgba(PAL.ink, 0.48) },
    inside: (c) => {
      c.fillStyle = '#1a1c1f';
      c.fillRect(6, 6, 198, 74);
      c.fillStyle = rgba('#3a4749', 0.9);
      c.fillRect(6, 6, 198, 8);
      c.strokeStyle = rgba(PAL.amber, 0.35);
      c.lineWidth = 2.4;
      c.strokeRect(10, 18, 190, 56);
    },
  });
  // left monitor — fence map
  shape(ctx, (c) => traceRound(c, 50, 26, 82, 66, 6), {
    fill: '#d9c9a4',
    ink: PAL.ink,
    lw: 5.4,
    drop: { dx: 2.2, dy: 3.6, color: rgba(PAL.ink, 0.44) },
    inside: (c) => {
      c.fillStyle = '#0d1f1e';
      c.beginPath();
      c.roundRect(6, 6, 70, 50, 4);
      c.fill();
      c.strokeStyle = rgba(PAL.ink, 0.95);
      c.lineWidth = 3;
      c.stroke();
      // fence map: grid + amber route + teal paddocks
      c.strokeStyle = rgba(PAL.tealWet, 0.55);
      c.lineWidth = 1.8;
      for (let i = 0; i < 5; i += 1) {
        c.beginPath();
        c.moveTo(10, 12 + i * 9);
        c.lineTo(72, 12 + i * 9);
        c.stroke();
        c.beginPath();
        c.moveTo(14 + i * 12, 10);
        c.lineTo(14 + i * 12, 52);
        c.stroke();
      }
      c.strokeStyle = PAL.amber;
      c.lineWidth = 2.8;
      c.beginPath();
      c.moveTo(14, 46);
      c.lineTo(28, 34);
      c.lineTo(44, 36);
      c.lineTo(56, 22);
      c.lineTo(68, 18);
      c.stroke();
      for (const [dx, dy, col] of [[14, 46, PAL.gold], [44, 36, PAL.ember], [68, 18, PAL.alarm]] as const) {
        c.fillStyle = col;
        c.beginPath();
        c.arc(dx, dy, 3.4, 0, Math.PI * 2);
        c.fill();
        c.strokeStyle = PAL.ink;
        c.lineWidth = 1.8;
        c.stroke();
      }
      c.fillStyle = rgba(PAL.amber, 0.85);
      c.fillRect(10, 8, 26, 4);
      c.fillStyle = rgba(PAL.tealWet, 0.85);
      c.fillRect(56, 8, 16, 4);
      // scanlines
      c.fillStyle = rgba(PAL.ink, 0.22);
      for (let i = 0; i < 12; i += 1) c.fillRect(8, 10 + i * 4, 66, 1.6);
    },
  });
  // right monitor — system log / waveform
  shape(ctx, (c) => traceRound(c, 156, 28, 84, 64, 6), {
    fill: '#d9c9a4',
    ink: PAL.ink,
    lw: 5.4,
    drop: { dx: 2.2, dy: 3.6, color: rgba(PAL.ink, 0.44) },
    inside: (c) => {
      c.fillStyle = '#101b1a';
      c.beginPath();
      c.roundRect(6, 6, 72, 48, 4);
      c.fill();
      c.strokeStyle = rgba(PAL.ink, 0.95);
      c.lineWidth = 3;
      c.stroke();
      // amber text lines
      for (let i = 0; i < 5; i += 1) {
        c.fillStyle = i === 2 ? PAL.gold : rgba(PAL.amber, 0.9);
        c.fillRect(11, 12 + i * 7, 26 + (i % 3) * 10, 3);
      }
      // teal waveform
      c.strokeStyle = PAL.tealWet;
      c.lineWidth = 2.4;
      c.beginPath();
      c.moveTo(10, 44);
      for (let i = 0; i <= 14; i += 1) {
        c.lineTo(10 + i * 4.4, 44 - Math.abs(Math.sin(i * 1.1)) * 10);
      }
      c.stroke();
      c.fillStyle = PAL.alarm;
      c.beginPath();
      c.arc(68, 14, 3.2, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = PAL.ink;
      c.lineWidth = 1.8;
      c.stroke();
      c.fillStyle = rgba(PAL.ink, 0.22);
      for (let i = 0; i < 12; i += 1) c.fillRect(8, 10 + i * 4, 68, 1.6);
    },
  });
  lampHalo(ctx, 90, 56, 46, '#ffd166', 0.36);
  lampHalo(ctx, 198, 58, 46, PAL.tealWet, 0.32);
  // desk top (sloped control surface)
  shape(ctx, (c) => traceSmooth(c, [[14, 104], [32, 90], [258, 88], [282, 102], [282, 126], [270, 138], [26, 138], [12, 126]], true), {
    fill: '#3d4142',
    ink: PAL.ink,
    lw: 6.4,
    drop: { dx: 3, dy: 5, color: rgba(PAL.ink, 0.48) },
    inside: (c) => {
      const g = linear(c, 16, 88, 280, 138, [
        [0, rgba('#68797a', 0.95)],
        [0.35, rgba('#3d4142', 0.95)],
        [0.75, rgba('#252a2b', 0.95)],
        [1, rgba('#141819', 0.98)],
      ]);
      c.fillStyle = g;
      c.fillRect(12, 86, 274, 54);
      // panel seams
      c.strokeStyle = rgba(PAL.ink, 0.9);
      c.lineWidth = 3;
      c.beginPath();
      c.moveTo(20, 106);
      c.quadraticCurveTo(146, 98, 276, 106);
      c.stroke();
      c.strokeStyle = rgba('#aebdb8', 0.7);
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(22, 103);
      c.quadraticCurveTo(146, 95, 274, 103);
      c.stroke();
      // button rows
      const btnCols = [PAL.amber, PAL.gold, PAL.alarm, PAL.tealWet, PAL.cream, PAL.amber];
      for (let i = 0; i < 12; i += 1) {
        const bx = 40 + i * 15;
        c.fillStyle = btnCols[i % btnCols.length];
        c.beginPath();
        c.roundRect(bx, 112, 9, 8, 2.4);
        c.fill();
        c.strokeStyle = PAL.ink;
        c.lineWidth = 2.2;
        c.stroke();
        c.fillStyle = rgba(PAL.white, 0.65);
        c.fillRect(bx + 1.6, 113.4, 4, 2);
      }
      // lever switches on the left
      for (const lx of [32, 48]) {
        c.fillStyle = '#1c1a1c';
        c.beginPath();
        c.roundRect(lx - 6, 112, 12, 18, 4);
        c.fill();
        c.strokeStyle = PAL.ink;
        c.lineWidth = 2.4;
        c.stroke();
        c.fillStyle = PAL.alarm;
        c.beginPath();
        c.arc(lx, 110, 5, 0, Math.PI * 2);
        c.fill();
        c.strokeStyle = PAL.ink;
        c.lineWidth = 2.2;
        c.stroke();
        c.fillStyle = rgba(PAL.white, 0.8);
        c.beginPath();
        c.arc(lx - 1.6, 108.4, 1.6, 0, Math.PI * 2);
        c.fill();
      }
      // big red arm button on the right
      c.fillStyle = '#2c1a18';
      c.beginPath();
      c.roundRect(232, 110, 30, 20, 5);
      c.fill();
      c.strokeStyle = PAL.ink;
      c.lineWidth = 2.8;
      c.stroke();
      c.fillStyle = PAL.alarm;
      c.beginPath();
      c.arc(247, 119, 7.4, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = PAL.ink;
      c.lineWidth = 2.6;
      c.stroke();
      c.fillStyle = rgba(PAL.white, 0.8);
      c.beginPath();
      c.ellipse(244.6, 116.4, 2.6, 1.8, -0.4, 0, Math.PI * 2);
      c.fill();
      // small joystick
      c.fillStyle = '#1c1a1c';
      c.beginPath();
      c.roundRect(200, 108, 20, 14, 4);
      c.fill();
      c.strokeStyle = PAL.ink;
      c.lineWidth = 2.4;
      c.stroke();
      c.fillStyle = '#68797a';
      c.beginPath();
      c.roundRect(208, 98, 5, 14, 2.4);
      c.fill();
      c.strokeStyle = PAL.ink;
      c.lineWidth = 2;
      c.stroke();
      c.fillStyle = PAL.amber;
      c.beginPath();
      c.arc(210.5, 96, 5, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = PAL.ink;
      c.lineWidth = 2.2;
      c.stroke();
    },
  });
  // desk front
  shape(ctx, (c) => traceRound(c, 26, 134, 244, 32, 6), {
    fill: '#3a4749',
    ink: PAL.ink,
    lw: 6,
    drop: { dx: 2.6, dy: 4.4, color: rgba(PAL.ink, 0.46) },
    inside: (c) => {
      const g = linear(c, 26, 134, 270, 166, [
        [0, rgba('#68797a', 0.95)],
        [0.3, rgba('#3a4749', 0.92)],
        [0.8, rgba('#1c2526', 0.95)],
        [1, rgba('#0d1513', 0.98)],
      ]);
      c.fillStyle = g;
      c.fillRect(0, 0, 244, 36);
      // vents
      c.fillStyle = rgba('#0d1513', 0.9);
      for (let i = 0; i < 9; i += 1) c.fillRect(22 + i * 11, 11, 6, 12);
      c.strokeStyle = PAL.ink;
      c.lineWidth = 2.6;
      c.strokeRect(18, 7, 102, 20);
      // name plate
      c.fillStyle = '#16322f';
      c.beginPath();
      c.roundRect(140, 8, 82, 18, 4);
      c.fill();
      c.strokeStyle = '#f2b33d';
      c.lineWidth = 2.4;
      c.stroke();
      tracked(c, '控制台', 181, 17.6, 2.6, '700 11px "Songti SC", "STSong", serif', '#f4e9cf');
      // amber strip
      c.fillStyle = PAL.amber;
      c.fillRect(14, 29, 216, 3.4);
    },
  });
  // cables on the right
  shape(ctx, (c) => traceTube(c, [[264, 120], [282, 138], [276, 160], [286, 170]], [4.4, 4, 3.8, 3.4], 7), { fill: '#1c1a1c', ink: PAL.ink, lw: 3.4 });
  shape(ctx, (c) => traceTube(c, [[52, 166], [40, 178], [44, 188]], [3.6, 3.4, 3], 6), { fill: '#1c1a1c', ink: PAL.ink, lw: 3 });
  // coffee mug on the desk edge
  shape(ctx, (c) => traceRound(c, 262, 128, 16, 18, 4), {
    fill: '#f4e9cf',
    ink: PAL.ink,
    lw: 3.6,
    drop: { dx: 1.4, dy: 2.4, color: rgba(PAL.ink, 0.42) },
    inside: (c) => {
      c.fillStyle = '#4a2c16';
      c.beginPath();
      c.ellipse(8, 3, 6, 2.4, 0, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = '#a4552f';
      c.fillRect(0, 8, 16, 4);
    },
  });
  sparkle(ctx, 72, 100, 3.6, PAL.gold, 0.8);
  sparkle(ctx, 228, 92, 3.6, PAL.tealWet, 0.8);
}

function drawServerRack(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  softShadow(ctx, 70, 244, 54, 10, 0.48);
  // top cap
  shape(ctx, (c) => traceRound(c, 24, 16, 92, 20, 5), {
    fill: '#3a4749',
    ink: PAL.ink,
    lw: 5.4,
    drop: { dx: 2.2, dy: 3.6, color: rgba(PAL.ink, 0.44) },
    inside: (c) => {
      c.fillStyle = rgba('#aebdb8', 0.9);
      c.fillRect(4, 3, 84, 4);
      c.fillStyle = rgba('#0d1513', 0.9);
      c.fillRect(4, 11, 84, 5);
    },
  });
  // cabinet
  shape(ctx, (c) => traceRound(c, 22, 32, 96, 212, 7), {
    fill: '#2c3436',
    ink: PAL.ink,
    lw: 6.4,
    drop: { dx: 3, dy: 5, color: rgba(PAL.ink, 0.48) },
    inside: (c) => {
      const g = linear(c, 22, 32, 118, 244, [
        [0, rgba('#68797a', 0.95)],
        [0.18, rgba('#3a4749', 0.95)],
        [0.6, rgba('#22282a', 0.96)],
        [1, rgba('#0d1112', 0.98)],
      ]);
      c.fillStyle = g;
      c.fillRect(0, 0, 96, 212);
      // rack units
      for (let u = 0; u < 8; u += 1) {
        const y = 14 + u * 23;
        c.fillStyle = u % 2 === 0 ? '#1c2426' : '#232c2e';
        c.beginPath();
        c.roundRect(8, y, 80, 20, 3);
        c.fill();
        c.strokeStyle = rgba(PAL.ink, 0.95);
        c.lineWidth = 2.8;
        c.stroke();
        c.fillStyle = rgba('#68797a', 0.8);
        c.fillRect(12, y + 4, 24, 3.4);
        // vents
        c.fillStyle = 'rgba(7,17,13,0.9)';
        for (let k = 0; k < 5; k += 1) c.fillRect(12 + k * 4.6, y + 10, 3, 6);
        // LEDs
        for (let k = 0; k < 5; k += 1) {
          const on = (u * 3 + k * 7) % 5 !== 0;
          c.fillStyle = !on ? '#1c2426' : k % 2 === 0 ? PAL.amber : k % 3 === 0 ? PAL.tealWet : PAL.alarm;
          c.beginPath();
          c.arc(48 + k * 7.4, y + 9, 2.8, 0, Math.PI * 2);
          c.fill();
          if (on) glowSpot(c, 48 + k * 7.4, y + 9, 8, k % 2 === 0 ? PAL.amber : PAL.tealWet, 0.5);
          c.strokeStyle = PAL.ink;
          c.lineWidth = 1.4;
          c.stroke();
        }
        // handle
        c.fillStyle = rgba('#aebdb8', 0.9);
        c.beginPath();
        c.roundRect(74, y + 4, 5, 12, 2.4);
        c.fill();
        c.strokeStyle = PAL.ink;
        c.lineWidth = 1.8;
        c.stroke();
      }
      // label plate
      c.fillStyle = '#16322f';
      c.beginPath();
      c.roundRect(12, 196, 68, 12, 3);
      c.fill();
      c.strokeStyle = '#f2b33d';
      c.lineWidth = 2.2;
      c.stroke();
      // side vents
      c.fillStyle = rgba('#0d1513', 0.85);
      for (let i = 0; i < 6; i += 1) c.fillRect(84, 44 + i * 9, 8, 4);
      // wet/scratch highlight
      c.strokeStyle = rgba(PAL.amber, 0.65);
      c.lineWidth = 3;
      c.beginPath();
      c.moveTo(83, 36);
      c.lineTo(83, 190);
      c.stroke();
    },
  });
  tracked(ctx, 'SYS · 04', 46, 203.4, 1.6, '700 7px Georgia, serif', '#f2b33d');
  // cable bundle down the side
  for (const [ox, col] of [[0, '#e24a32'], [6, '#e8c34a'], [12, '#6fb3a9']] as const) {
    shape(ctx, (c) => traceTube(c, [[116 + ox, 70], [128 + ox, 110], [126 + ox, 170], [130 + ox, 208], [124 + ox, 232]], [4, 3.8, 3.6, 3.6, 3.4], 7), {
      fill: col,
      ink: PAL.ink,
      lw: 3.2,
      drop: { dx: 1.4, dy: 2.4, color: rgba(PAL.ink, 0.42) },
    });
  }
  // indicator glow + sparkles
  lampHalo(ctx, 58, 76, 34, PAL.amber, 0.36);
  lampHalo(ctx, 72, 144, 32, PAL.tealWet, 0.34);
  sparkle(ctx, 104, 56, 4, PAL.gold, 0.85);
  sparkle(ctx, 36, 154, 3.4, PAL.tealWet, 0.8);
}

function drawLocker(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  softShadow(ctx, 72, 218, 56, 10, 0.46);
  // top cap
  shape(ctx, (c) => traceRound(c, 24, 16, 96, 18, 5), {
    fill: '#4f5c42',
    ink: PAL.ink,
    lw: 5.4,
    drop: { dx: 2.2, dy: 3.6, color: rgba(PAL.ink, 0.44) },
    inside: (c) => {
      c.fillStyle = rgba('#7a8965', 0.95);
      c.fillRect(4, 3, 88, 4);
      c.fillStyle = rgba('#1c2418', 0.9);
      c.fillRect(4, 10, 88, 4.4);
    },
  });
  // body
  shape(ctx, (c) => traceRound(c, 24, 32, 96, 184, 6), {
    fill: '#5d6b4c',
    ink: PAL.ink,
    lw: 6.4,
    drop: { dx: 3, dy: 5, color: rgba(PAL.ink, 0.46) },
    inside: (c) => {
      const g = linear(c, 24, 32, 120, 216, [
        [0, rgba('#93a37a', 0.95)],
        [0.24, rgba('#6b7a56', 0.92)],
        [0.62, rgba('#4f5c42', 0.94)],
        [1, rgba('#262f1d', 0.96)],
      ]);
      c.fillStyle = g;
      c.fillRect(0, 0, 96, 184);
      // door seams (double locker)
      c.strokeStyle = PAL.ink;
      c.lineWidth = 4;
      c.beginPath();
      c.moveTo(48, 6);
      c.lineTo(48, 178);
      c.stroke();
      c.strokeStyle = rgba('#d9e2c4', 0.5);
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(50.6, 8);
      c.lineTo(50.6, 176);
      c.stroke();
      // left door vents + tag
      c.fillStyle = 'rgba(13,21,13,0.92)';
      for (let i = 0; i < 4; i += 1) {
        c.beginPath();
        c.roundRect(11, 20 + i * 6, 26, 3.4, 1.6);
        c.fill();
        c.beginPath();
        c.roundRect(11, 146 + i * 6, 26, 3.4, 1.6);
        c.fill();
      }
      // right door vents
      for (let i = 0; i < 4; i += 1) {
        c.beginPath();
        c.roundRect(58, 20 + i * 6, 26, 3.4, 1.6);
        c.fill();
        c.beginPath();
        c.roundRect(58, 146 + i * 6, 26, 3.4, 1.6);
        c.fill();
      }
      // handles + padlock
      for (const hx of [40, 56]) {
        c.fillStyle = '#d4ded8';
        c.beginPath();
        c.roundRect(hx, 78, 7, 28, 3.4);
        c.fill();
        c.strokeStyle = PAL.ink;
        c.lineWidth = 3;
        c.stroke();
        c.fillStyle = rgba(PAL.white, 0.9);
        c.fillRect(hx + 1.8, 81, 2.4, 20);
      }
      // padlock on the right handle
      shape(c, (p) => traceTube(p, [[60, 86], [60, 78], [67, 76], [73, 80], [73, 86]], [3.4, 3.4, 3.4, 3.4, 3.4], 6), { fill: '#8fa39d', ink: PAL.ink, lw: 3 });
      shape(c, (p) => traceRound(p, 56, 84, 23, 20, 5), {
        fill: '#f2b33d',
        ink: PAL.ink,
        lw: 4,
        drop: { dx: 1.4, dy: 2.4, color: rgba(PAL.ink, 0.42) },
        inside: (p) => {
          p.fillStyle = '#1b1c14';
          p.beginPath();
          p.arc(11.5, 9.4, 3.8, 0, Math.PI * 2);
          p.fill();
          p.fillRect(10, 9.4, 3, 7);
          p.fillStyle = rgba(PAL.amberLight, 0.9);
          p.beginPath();
          p.ellipse(7.4, 4.4, 6, 2.4, -0.2, 0, Math.PI * 2);
          p.fill();
        },
      });
      // left door label: SECURITY
      c.fillStyle = '#16322f';
      c.beginPath();
      c.roundRect(10, 62, 28, 34, 4);
      c.fill();
      c.strokeStyle = '#f2b33d';
      c.lineWidth = 2.4;
      c.stroke();
      // right door: ID card + amber tag
      c.fillStyle = '#f4e9cf';
      c.beginPath();
      c.roundRect(58, 66, 26, 34, 3);
      c.fill();
      c.strokeStyle = PAL.ink;
      c.lineWidth = 2.8;
      c.stroke();
      c.fillStyle = '#8a9996';
      c.beginPath();
      c.roundRect(62, 71, 18, 14, 2);
      c.fill();
      c.strokeStyle = PAL.ink;
      c.lineWidth = 2;
      c.stroke();
      c.fillStyle = '#3a2c22';
      c.beginPath();
      c.arc(71, 77, 4, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = '#1b1c14';
      c.fillRect(62, 89, 17, 2.2);
      c.fillRect(62, 93, 12, 2);
      // amber tag tied to the handle
      c.strokeStyle = '#c9b78d';
      c.lineWidth = 2.4;
      c.beginPath();
      c.moveTo(43, 106);
      c.quadraticCurveTo(48, 118, 40, 128);
      c.stroke();
      shape(c, (p) => traceRound(p, 28, 126, 24, 18, 4), {
        fill: '#f2b33d',
        ink: PAL.ink,
        lw: 3.2,
      });
      c.fillStyle = '#1b1c14';
      c.fillRect(34, 133, 12, 2.6);
      c.fillRect(34, 137, 8, 2);
      // rust, scuffs, dents
      c.fillStyle = rgba('#a4552f', 0.72);
      c.beginPath();
      c.ellipse(30, 170, 12, 10, 0.2, 0, Math.PI * 2);
      c.fill();
      c.beginPath();
      c.ellipse(104, 104, 8, 14, 0.1, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = rgba(PAL.ink, 0.35);
      c.beginPath();
      c.ellipse(84, 168, 20, 8, 0.2, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = rgba(PAL.ink, 0.7);
      c.lineWidth = 2.4;
      c.beginPath();
      c.moveTo(68, 118);
      c.lineTo(82, 124);
      c.moveTo(74, 130);
      c.lineTo(90, 132);
      c.stroke();
      // wet highlight
      c.strokeStyle = rgba(PAL.tealWet, 0.8);
      c.lineWidth = 3.6;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(28, 42);
      c.lineTo(28, 74);
      c.stroke();
    },
  });
  tracked(ctx, '安保', 24, 73, 2, '700 10px "Songti SC", "STSong", serif', '#f2b33d');
  tracked(ctx, 'SECURITY', 24, 82, 1.2, '700 5.4px Georgia, serif', '#f4e9cf');
  // base shadow + feet
  for (const fx of [34, 108]) shape(ctx, (c) => traceRound(c, fx - 8, 212, 16, 8, 3), { fill: '#262f1d', ink: PAL.ink, lw: 3.6 });
  sparkle(ctx, 108, 46, 4, PAL.gold, 0.82);
}

function drawMedicalCot(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  softShadow(ctx, 125, 132, 108, 13, 0.46);
  // frame legs + wheels
  const leg = (lx: number, ly: number, wheelY: number) => {
    shape(ctx, (c) => traceTube(c, [[lx, ly], [lx, wheelY - 8]], [6, 5.4], 6), { fill: '#8fa39d', ink: PAL.ink, lw: 4.4 });
    shape(ctx, (c) => traceBlob(c, lx, wheelY, 8.4, 8.4, lx, 0.06, 10), {
      fill: '#2c3436',
      ink: PAL.ink,
      lw: 4,
      inside: (c) => {
        c.fillStyle = '#8fa39d';
        c.beginPath();
        c.arc(0, 0, 3.6, 0, Math.PI * 2);
        c.fill();
        c.strokeStyle = PAL.ink;
        c.lineWidth = 2;
        c.stroke();
      },
    });
  };
  leg(42, 96, 124);
  leg(208, 96, 124);
  leg(66, 100, 126);
  leg(188, 100, 126);
  // side rail frame
  shape(ctx, (c) => traceTube(c, [[28, 96], [226, 96]], [6.4, 6.4], 5), { fill: '#aebdb8', ink: PAL.ink, lw: 4.4 });
  // headboard bar
  shape(ctx, (c) => traceTube(c, [[28, 78], [26, 48], [46, 42]], [6.6, 5.8, 5.4], 7), { fill: '#aebdb8', ink: PAL.ink, lw: 4.6, drop: { dx: 1.6, dy: 2.8, color: rgba(PAL.ink, 0.42) } });
  shape(ctx, (c) => traceTube(c, [[28, 78], [30, 50]], [5.4, 5], 5), { fill: '#8fa39d', ink: PAL.ink, lw: 4 });
  // mattress
  shape(ctx, (c) => traceSmooth(c, [[26, 78], [40, 58], [120, 52], [206, 58], [226, 74], [228, 96], [214, 110], [40, 110], [26, 98]], true), {
    fill: '#f4e9cf',
    ink: PAL.ink,
    lw: 6.2,
    drop: { dx: 2.8, dy: 4.6, color: rgba(PAL.ink, 0.46) },
    inside: (c) => {
      const g = linear(c, 26, 52, 228, 112, [
        [0, rgba('#fff9e9', 0.98)],
        [0.38, rgba('#f4e9cf', 0.95)],
        [0.72, rgba('#d9c9a4', 0.92)],
        [1, rgba('#8f8262', 0.95)],
      ]);
      c.fillStyle = g;
      c.fillRect(22, 50, 210, 64);
      // sheet creases
      c.strokeStyle = rgba('#a89268', 0.85);
      c.lineWidth = 2.6;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(92, 64);
      c.quadraticCurveTo(110, 76, 108, 100);
      c.stroke();
      c.beginPath();
      c.moveTo(112, 62);
      c.quadraticCurveTo(128, 74, 124, 94);
      c.stroke();
      // side drop shade
      c.fillStyle = rgba('#8f8262', 0.75);
      c.beginPath();
      c.moveTo(40, 98);
      c.quadraticCurveTo(120, 108, 214, 98);
      c.lineTo(214, 110);
      c.quadraticCurveTo(120, 116, 40, 110);
      c.closePath();
      c.fill();
      // teal folded blanket at the foot
      shape(c, (p) => traceSmooth(p, [[150, 60], [196, 58], [220, 72], [216, 96], [196, 104], [160, 104], [146, 90], [144, 72]], true), {
        fill: '#2f5f5c',
        ink: PAL.ink,
        lw: 4.8,
        drop: { dx: 1.8, dy: 3, color: rgba(PAL.ink, 0.44) },
        inside: (p) => {
          const bg = linear(p, 144, 58, 220, 104, [
            [0, rgba('#6fb3a9', 0.95)],
            [0.4, rgba('#3a7772', 0.95)],
            [1, rgba('#142c2a', 0.95)],
          ]);
          p.fillStyle = bg;
          p.fillRect(140, 54, 86, 56);
          p.strokeStyle = rgba(PAL.amber, 0.9);
          p.lineWidth = 3.4;
          p.beginPath();
          p.moveTo(162, 62);
          p.quadraticCurveTo(172, 80, 164, 100);
          p.stroke();
          p.strokeStyle = rgba('#cfe8e0', 0.8);
          p.lineWidth = 2.6;
          p.beginPath();
          p.moveTo(184, 62);
          p.quadraticCurveTo(194, 80, 186, 100);
          p.stroke();
          p.strokeStyle = rgba(PAL.ink, 0.8);
          p.lineWidth = 2.4;
          p.beginPath();
          p.moveTo(154, 90);
          p.quadraticCurveTo(180, 98, 214, 90);
          p.stroke();
        },
      });
      // pillow
      shape(c, (p) => traceSmooth(p, [[38, 62], [58, 52], [86, 54], [96, 66], [90, 82], [66, 86], [42, 82], [34, 72]], true), {
        fill: '#fff9e9',
        ink: PAL.ink,
        lw: 4.8,
        drop: { dx: 1.8, dy: 3, color: rgba(PAL.ink, 0.44) },
        inside: (p) => {
          p.fillStyle = rgba('#e8d9b8', 0.9);
          p.beginPath();
          p.ellipse(64, 76, 20, 6, 0.1, 0, Math.PI * 2);
          p.fill();
          p.strokeStyle = rgba('#a89268', 0.85);
          p.lineWidth = 2.2;
          p.beginPath();
          p.moveTo(42, 68);
          p.quadraticCurveTo(64, 76, 90, 68);
          p.stroke();
          p.fillStyle = rgba(PAL.white, 0.9);
          p.beginPath();
          p.ellipse(60, 58, 14, 4, -0.2, 0, Math.PI * 2);
          p.fill();
        },
      });
      // clipboard at the foot
      shape(c, (p) => traceRound(p, 196, 80, 24, 18, 2.6), { fill: '#c99a5e', ink: PAL.ink, lw: 3, drop: { dx: 1, dy: 1.8, color: rgba(PAL.ink, 0.4) } });
      shape(c, (p) => traceRound(p, 199, 82, 18, 13, 1.6), { fill: '#f4e9cf', ink: PAL.ink, lw: 2 });
      c.fillStyle = '#1b1c14';
      c.fillRect(202, 86, 11, 1.8);
      c.fillRect(202, 90, 8, 1.6);
      c.fillStyle = '#e24a32';
      c.fillRect(207, 78, 7, 5);
    },
  });
  // side rail bar in front of the mattress
  shape(ctx, (c) => traceTube(c, [[52, 96], [58, 78], [86, 74], [118, 78], [126, 94]], [5, 4.6, 4.6, 4.6, 5], 7), {
    fill: '#aebdb8',
    ink: PAL.ink,
    lw: 4.2,
    drop: { dx: 1.6, dy: 2.8, color: rgba(PAL.ink, 0.42) },
    inside: (c) => {
      c.strokeStyle = rgba('#ffffff', 0.9);
      c.lineWidth = 2.4;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(56, 92);
      c.quadraticCurveTo(60, 78, 86, 74);
      c.stroke();
    },
  });
  // little IV stand? small tray with bottle at the head
  shape(ctx, (c) => traceRound(c, 44, 100, 26, 10, 3), { fill: '#8fa39d', ink: PAL.ink, lw: 3.6 });
  sparkle(ctx, 214, 54, 4, PAL.gold, 0.82);
}

function drawMedicalCabinet(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  softShadow(ctx, 75, 194, 58, 10, 0.46);
  // body
  shape(ctx, (c) => traceRound(c, 24, 20, 102, 174, 8), {
    fill: '#e8dcc0',
    ink: PAL.ink,
    lw: 6.2,
    drop: { dx: 3, dy: 5, color: rgba(PAL.ink, 0.46) },
    inside: (c) => {
      const g = linear(c, 24, 20, 126, 194, [
        [0, rgba('#fff9e9', 0.98)],
        [0.3, rgba('#f0e5ca', 0.95)],
        [0.7, rgba('#d9c9a4', 0.93)],
        [1, rgba('#8f8262', 0.95)],
      ]);
      c.fillStyle = g;
      c.fillRect(0, 0, 102, 174);
      // top red cross emblem plaque
      c.fillStyle = '#16322f';
      c.beginPath();
      c.roundRect(30, 8, 42, 22, 5);
      c.fill();
      c.strokeStyle = PAL.ink;
      c.lineWidth = 3;
      c.stroke();
      c.fillStyle = '#e24a32';
      c.beginPath();
      c.roundRect(47.6, 11, 6.8, 16, 2);
      c.fill();
      c.beginPath();
      c.roundRect(43, 15.6, 16, 6.8, 2);
      c.fill();
      c.strokeStyle = PAL.ink;
      c.lineWidth = 2;
      c.stroke();
      // upper glass cabinet
      c.fillStyle = '#1b302e';
      c.beginPath();
      c.roundRect(12, 38, 78, 66, 4);
      c.fill();
      c.strokeStyle = PAL.ink;
      c.lineWidth = 4;
      c.stroke();
      // shelves + bottles inside
      const glassTint = c.createLinearGradient(12, 38, 90, 104);
      glassTint.addColorStop(0, 'rgba(111,179,169,0.35)');
      glassTint.addColorStop(0.6, 'rgba(20,44,42,0.2)');
      glassTint.addColorStop(1, 'rgba(7,17,13,0.45)');
      c.fillStyle = glassTint;
      c.fillRect(14, 40, 74, 62);
      c.fillStyle = 'rgba(232,217,184,0.85)';
      c.fillRect(14, 66, 74, 4);
      c.fillRect(14, 88, 74, 4);
      // bottles
      const bottles: [number, number, number, string][] = [
        [20, 52, 16, '#e8c34a'],
        [32, 46, 22, '#a4552f'],
        [44, 54, 14, '#6fb3a9'],
        [54, 48, 20, '#f4e9cf'],
        [66, 52, 16, '#e24a32'],
        [78, 46, 22, '#3f7f7a'],
        [24, 74, 16, '#f08a3c'],
        [38, 78, 12, '#f4e9cf'],
        [52, 72, 18, '#6fb3a9'],
        [66, 76, 14, '#e8c34a'],
        [80, 74, 16, '#a4552f'],
      ];
      for (const [bx, bh, bw, col] of bottles) {
        c.fillStyle = col;
        c.beginPath();
        c.roundRect(bx, (bx > 50 && bh < 20 ? 88 : 66) - bh, bw, bh, 3);
        c.fill();
        c.strokeStyle = PAL.ink;
        c.lineWidth = 2.4;
        c.stroke();
        c.fillStyle = '#f4e9cf';
        c.fillRect(bx + 1.6, (bx > 50 && bh < 20 ? 88 : 66) - bh * 0.6, bw - 3.2, bh * 0.34);
        c.fillStyle = '#3a2c1e';
        c.fillRect(bx + bw * 0.28, (bx > 50 && bh < 20 ? 88 : 66) - bh - 4, bw * 0.44, 5);
      }
      // glass reflection
      c.fillStyle = 'rgba(255,255,255,0.28)';
      c.beginPath();
      c.moveTo(18, 42);
      c.lineTo(38, 40);
      c.lineTo(18, 92);
      c.lineTo(14, 88);
      c.closePath();
      c.fill();
      // glass door frame + handle
      c.strokeStyle = rgba('#f4f8f2', 0.9);
      c.lineWidth = 3;
      c.beginPath();
      c.moveTo(52, 40);
      c.lineTo(52, 102);
      c.stroke();
      c.fillStyle = '#c99a45';
      c.beginPath();
      c.roundRect(48, 64, 7, 18, 3);
      c.fill();
      c.strokeStyle = PAL.ink;
      c.lineWidth = 2.6;
      c.stroke();
      // lower drawers
      for (let i = 0; i < 2; i += 1) {
        const dy = 112 + i * 28;
        c.fillStyle = '#f0e5ca';
        c.beginPath();
        c.roundRect(12, dy, 78, 22, 3);
        c.fill();
        c.strokeStyle = PAL.ink;
        c.lineWidth = 3.4;
        c.stroke();
        c.fillStyle = '#c99a45';
        c.beginPath();
        c.roundRect(40, dy + 7, 22, 8, 3.4);
        c.fill();
        c.strokeStyle = PAL.ink;
        c.lineWidth = 2.4;
        c.stroke();
        c.fillStyle = '#a4552f';
        c.beginPath();
        c.roundRect(18, dy + 6, 14, 10, 2.4);
        c.fill();
        c.strokeStyle = PAL.ink;
        c.lineWidth = 2;
        c.stroke();
        c.fillStyle = '#1b1c14';
        c.fillRect(21, dy + 9, 8, 1.8);
        c.fillRect(21, dy + 12, 5, 1.6);
      }
      // rust + scuffs at the base
      c.fillStyle = rgba('#a4552f', 0.72);
      c.beginPath();
      c.ellipse(24, 182, 12, 9, 0.2, 0, Math.PI * 2);
      c.fill();
      c.beginPath();
      c.ellipse(112, 160, 7, 12, 0.1, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = rgba(PAL.tealWet, 0.8);
      c.lineWidth = 3.2;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(112, 28);
      c.lineTo(112, 58);
      c.stroke();
    },
  });
  // label plate
  shape(ctx, (c) => traceRound(c, 30, 158, 42, 16, 3), { fill: '#16322f', ink: PAL.ink, lw: 3.2 });
  tracked(ctx, '医疗', 51, 166.6, 2.4, '700 9px "Songti SC", "STSong", serif', '#f2b33d');
  lampHalo(ctx, 52, 70, 34, PAL.gold, 0.32);
  sparkle(ctx, 114, 34, 4.2, PAL.gold, 0.85);
}

/* end of interior part B */

function drawBreakerPanel(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  softShadow(ctx, 80, 162, 62, 10, 0.46);
  // conduits from the top
  for (const [px, pw] of [[34, 9], [64, 8], [98, 9], [126, 7]] as const) {
    shape(ctx, (c) => traceTube(c, [[px, 30], [px, 16], [px + 3, 10]], [pw * 0.7, pw * 0.7, pw * 0.7], 6), { fill: '#4b5c59', ink: PAL.ink, lw: 4 });
  }
  // cabinet body
  shape(ctx, (c) => traceRound(c, 16, 24, 128, 132, 9), {
    fill: '#3a4749',
    ink: PAL.ink,
    lw: 6.6,
    drop: { dx: 3, dy: 5, color: rgba(PAL.ink, 0.48) },
    inside: (c) => {
      const g = linear(c, 16, 24, 144, 156, [
        [0, rgba('#8fa39d', 0.95)],
        [0.2, rgba('#5c6f6c', 0.94)],
        [0.62, rgba('#3a4749', 0.95)],
        [1, rgba('#151e1f', 0.98)],
      ]);
      c.fillStyle = g;
      c.fillRect(0, 0, 128, 132);
      // inner panel
      c.fillStyle = '#161f20';
      c.beginPath();
      c.roundRect(10, 12, 108, 108, 6);
      c.fill();
      c.strokeStyle = rgba('#aebdb8', 0.9);
      c.lineWidth = 4;
      c.stroke();
      // danger header strip
      c.save();
      c.beginPath();
      c.rect(12, 15, 104, 18);
      c.clip();
      hazardBand(c, 12, 15, 104, 18, '#e8c34a', '#1b1c14', 12);
      c.restore();
      c.strokeStyle = PAL.ink;
      c.lineWidth = 3;
      c.strokeRect(12, 15, 104, 18);
      // lightning emblem in the header
      c.fillStyle = '#1b1c14';
      c.beginPath();
      c.moveTo(66, 18);
      c.lineTo(74, 25);
      c.lineTo(68, 25);
      c.lineTo(71, 31);
      c.lineTo(60, 26);
      c.lineTo(66, 26);
      c.lineTo(61, 20);
      c.closePath();
      c.fill();
      // three big breaker levers
      const labels = ['I', 'II', 'III'];
      for (let i = 0; i < 3; i += 1) {
        const lx = 24 + i * 34;
        // slot housing
        c.fillStyle = '#252f31';
        c.beginPath();
        c.roundRect(lx, 42, 26, 60, 6);
        c.fill();
        c.strokeStyle = PAL.ink;
        c.lineWidth = 3.4;
        c.stroke();
        c.strokeStyle = rgba('#8fa39d', 0.7);
        c.lineWidth = 2.4;
        c.beginPath();
        c.moveTo(lx + 5, 48);
        c.lineTo(lx + 5, 96);
        c.stroke();
        // slot
        c.fillStyle = '#0b1112';
        c.beginPath();
        c.roundRect(lx + 9, 48, 8, 48, 4);
        c.fill();
        c.strokeStyle = rgba(PAL.ink, 0.95);
        c.lineWidth = 2.4;
        c.stroke();
        // lever handle: first two UP (on), last one down (off) — visual storytelling
        const up = i < 2;
        const hy = up ? 50 : 82;
        c.fillStyle = '#e8c34a';
        c.beginPath();
        c.roundRect(lx + 3, hy, 20, 15, 6);
        c.fill();
        c.strokeStyle = PAL.ink;
        c.lineWidth = 3.2;
        c.stroke();
        c.fillStyle = i === 2 ? '#e24a32' : '#3f7f4a';
        c.beginPath();
        c.roundRect(lx + 6, hy + 3, 14, 6, 3);
        c.fill();
        c.fillStyle = rgba(PAL.white, 0.9);
        c.beginPath();
        c.roundRect(lx + 7, hy + 2, 8, 2.4, 1.2);
        c.fill();
        // indicator lamp
        c.fillStyle = i === 2 ? '#5a2a22' : PAL.amber;
        c.beginPath();
        c.arc(lx + 13, 108, 4.6, 0, Math.PI * 2);
        c.fill();
        c.strokeStyle = PAL.ink;
        c.lineWidth = 2.2;
        c.stroke();
        if (i < 2) glowSpot(c, lx + 13, 108, 12, PAL.amber, 0.65);
        // roman numeral label
        tracked(c, labels[i], lx + 13, 38, 1, '700 10px Georgia, serif', '#f4e9cf');
      }
      // gauges at the top corners
      for (const gx of [26, 102]) {
        c.fillStyle = '#f4e9cf';
        c.beginPath();
        c.arc(gx, 23, 8, 0, Math.PI * 2);
        c.fill();
        c.strokeStyle = PAL.ink;
        c.lineWidth = 2.6;
        c.stroke();
        c.strokeStyle = '#e24a32';
        c.lineWidth = 2;
        c.beginPath();
        c.moveTo(gx, 23);
        c.lineTo(gx + 5, 18);
        c.stroke();
      }
      // warning label at the bottom
      c.fillStyle = '#f4e9cf';
      c.beginPath();
      c.roundRect(30, 118, 68, 12, 3);
      c.fill();
      c.strokeStyle = PAL.ink;
      c.lineWidth = 2.4;
      c.stroke();
      // wet highlights
      c.strokeStyle = rgba(PAL.tealWet, 0.8);
      c.lineWidth = 3.2;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(20, 34);
      c.lineTo(20, 62);
      c.stroke();
      c.strokeStyle = rgba(PAL.amber, 0.7);
      c.lineWidth = 2.6;
      c.beginPath();
      c.moveTo(140, 40);
      c.lineTo(140, 70);
      c.stroke();
    },
  });
  tracked(ctx, '主电闸', 80, 138, 3, '700 13px "Songti SC", "STSong", serif', '#f4e9cf', { stroke: PAL.ink, lw: 3.6 });
  tracked(ctx, 'MAIN BREAKERS', 80, 148, 1.8, '700 6.4px Georgia, serif', '#f2b33d');
  // side hinges + latch
  for (const hy of [44, 92]) shape(ctx, (c) => traceRound(c, 10, hy, 10, 16, 3), { fill: '#68797a', ink: PAL.ink, lw: 2.8 });
  shape(ctx, (c) => traceRound(c, 136, 74, 8, 18, 3), { fill: '#c99a45', ink: PAL.ink, lw: 3 });
  lampHalo(ctx, 47, 132, 28, PAL.gold, 0.5);
  sparkCluster(ctx, 122, 44, 8, 6, PAL.gold);
  lightning(ctx, 122, 44, 142, 28, 3, PAL.gold, PAL.white, 3.4);
  sparkle(ctx, 34, 18, 4, PAL.gold, 0.86);
}

function drawTerminal(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  softShadow(ctx, 100, 170, 88, 12, 0.48);
  // desk top
  shape(ctx, (c) => traceSmooth(c, [[14, 104], [30, 92], [170, 90], [188, 102], [188, 124], [176, 136], [22, 136], [12, 122]], true), {
    fill: '#6b4a2b',
    ink: PAL.ink,
    lw: 6.2,
    drop: { dx: 2.8, dy: 4.6, color: rgba(PAL.ink, 0.46) },
    inside: (c) => {
      const g = linear(c, 14, 90, 188, 136, [
        [0, rgba('#d9a25e', 0.95)],
        [0.35, rgba('#8a5a35', 0.94)],
        [0.72, rgba('#4a3220', 0.95)],
        [1, rgba('#241709', 0.98)],
      ]);
      c.fillStyle = g;
      c.fillRect(12, 88, 178, 52);
      c.strokeStyle = rgba('#3a2414', 0.7);
      c.lineWidth = 2.2;
      for (let i = 0; i < 4; i += 1) {
        c.beginPath();
        c.moveTo(20, 98 + i * 7);
        c.bezierCurveTo(70, 94 + i * 7, 120, 102 + i * 7, 182, 98 + i * 7);
        c.stroke();
      }
      c.strokeStyle = rgba(PAL.amberLight, 0.85);
      c.lineWidth = 3;
      c.beginPath();
      c.moveTo(24, 103);
      c.quadraticCurveTo(104, 94, 178, 101);
      c.stroke();
    },
  });
  // desk legs / drawer unit
  shape(ctx, (c) => traceRound(c, 28, 132, 56, 34, 5), {
    fill: '#4a3220',
    ink: PAL.ink,
    lw: 5,
    drop: { dx: 2, dy: 3.4, color: rgba(PAL.ink, 0.44) },
    inside: (c) => {
      c.fillStyle = '#6b4a2b';
      c.fillRect(4, 4, 48, 12);
      c.fillRect(4, 20, 48, 10);
      c.strokeStyle = PAL.ink;
      c.lineWidth = 2.6;
      c.strokeRect(4, 4, 48, 12);
      c.strokeRect(4, 20, 48, 10);
      c.fillStyle = '#c99a45';
      c.beginPath();
      c.roundRect(22, 8, 14, 4.4, 2.2);
      c.fill();
      c.strokeStyle = PAL.ink;
      c.lineWidth = 1.8;
      c.stroke();
      c.fillStyle = '#c99a45';
      c.beginPath();
      c.roundRect(22, 23, 14, 4, 2);
      c.fill();
      c.strokeStyle = PAL.ink;
      c.lineWidth = 1.8;
      c.stroke();
    },
  });
  shape(ctx, (c) => traceRound(c, 158, 132, 12, 32, 4), { fill: '#4a3220', ink: PAL.ink, lw: 4.6, drop: { dx: 1.6, dy: 2.8, color: rgba(PAL.ink, 0.42) } });
  // CRT monitor
  shape(ctx, (c) => traceRound(c, 44, 26, 102, 78, 10), {
    fill: '#d9c9a4',
    ink: PAL.ink,
    lw: 6.4,
    drop: { dx: 3, dy: 5, color: rgba(PAL.ink, 0.48) },
    inside: (c) => {
      const g = linear(c, 44, 26, 146, 104, [
        [0, rgba('#fff9e9', 0.98)],
        [0.32, rgba('#ecdfc0', 0.96)],
        [0.7, rgba('#cbb78d', 0.94)],
        [1, rgba('#8a7a56', 0.96)],
      ]);
      c.fillStyle = g;
      c.fillRect(0, 0, 102, 78);
      // screen bezel
      c.fillStyle = '#3a3c34';
      c.beginPath();
      c.roundRect(12, 10, 78, 50, 7);
      c.fill();
      c.strokeStyle = PAL.ink;
      c.lineWidth = 4;
      c.stroke();
      // screen
      c.fillStyle = '#0c1b1a';
      c.beginPath();
      c.roundRect(17, 14, 68, 42, 6);
      c.fill();
      const sg = radial(c, 40, 30, 2, 56, [
        [0, rgba('#58c9a8', 0.5)],
        [0.6, rgba('#1c6b5a', 0.24)],
        [1, rgba('#0c1b1a', 0)],
      ]);
      c.fillStyle = sg;
      c.beginPath();
      c.roundRect(17, 14, 68, 42, 6);
      c.fill();
      // amber text lines
      for (let i = 0; i < 5; i += 1) {
        c.fillStyle = i === 3 ? PAL.gold : rgba(PAL.amber, 0.92);
        c.fillRect(23, 20 + i * 6.4, 24 + (i % 3) * 12, 2.8);
      }
      c.fillStyle = PAL.alarm;
      c.fillRect(23, 47, 30, 2.6);
      // little dino / fence glyph
      c.strokeStyle = rgba(PAL.tealWet, 0.9);
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(62, 24);
      c.lineTo(70, 32);
      c.lineTo(62, 40);
      c.lineTo(54, 32);
      c.closePath();
      c.stroke();
      c.fillStyle = PAL.gold;
      c.beginPath();
      c.arc(62, 32, 2.8, 0, Math.PI * 2);
      c.fill();
      // scanlines
      c.fillStyle = rgba(PAL.ink, 0.25);
      for (let i = 0; i < 11; i += 1) c.fillRect(19, 16 + i * 3.8, 64, 1.4);
      c.fillStyle = rgba(PAL.white, 0.35);
      c.beginPath();
      c.moveTo(20, 16);
      c.lineTo(34, 16);
      c.lineTo(20, 40);
      c.closePath();
      c.fill();
      // casing details: vent + power LED + badge
      c.fillStyle = 'rgba(30,32,26,0.9)';
      for (let i = 0; i < 4; i += 1) c.fillRect(20 + i * 8, 66, 5, 4);
      c.fillStyle = PAL.amber;
      c.beginPath();
      c.arc(114, 68, 3, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = PAL.ink;
      c.lineWidth = 2;
      c.stroke();
      c.fillStyle = '#16322f';
      c.beginPath();
      c.roundRect(60, 64, 38, 10, 2.6);
      c.fill();
      c.strokeStyle = PAL.ink;
      c.lineWidth = 2.2;
      c.stroke();
    },
  });
  tracked(ctx, 'MAINFRAME', 79, 69.6, 1.6, '700 6.4px Georgia, serif', '#f2b33d');
  lampHalo(ctx, 80, 58, 46, '#7fe0c0', 0.3);
  // monitor stand
  shape(ctx, (c) => traceRound(c, 80, 102, 30, 8, 3), { fill: '#cbb78d', ink: PAL.ink, lw: 4 });
  shape(ctx, (c) => traceRound(c, 70, 106, 50, 8, 3), { fill: '#b8a67c', ink: PAL.ink, lw: 3.8 });
  // keyboard
  shape(ctx, (c) => traceSmooth(c, [[56, 114], [128, 112], [142, 124], [136, 134], [64, 134], [52, 124]], true), {
    fill: '#e8dcc0',
    ink: PAL.ink,
    lw: 4.6,
    drop: { dx: 2, dy: 3.2, color: rgba(PAL.ink, 0.44) },
    inside: (c) => {
      c.fillStyle = rgba('#cbb78d', 0.9);
      c.fillRect(4, 12, 78, 10);
      for (let r = 0; r < 3; r += 1) {
        for (let k = 0; k < 9; k += 1) {
          c.fillStyle = r === 2 && k > 2 && k < 7 ? '#f4e9cf' : '#fff9e9';
          c.beginPath();
          c.roundRect(7 + k * 7.6, 4 + r * 6.4, 6, 5, 1.4);
          c.fill();
          c.strokeStyle = rgba(PAL.ink, 0.9);
          c.lineWidth = 1.4;
          c.stroke();
        }
      }
      c.fillStyle = PAL.amber;
      c.beginPath();
      c.roundRect(66, 12, 7, 4.6, 1.4);
      c.fill();
    },
  });
  // tower at the right
  shape(ctx, (c) => traceRound(c, 146, 74, 36, 72, 5), {
    fill: '#cbb78d',
    ink: PAL.ink,
    lw: 5.4,
    drop: { dx: 2.4, dy: 4, color: rgba(PAL.ink, 0.46) },
    inside: (c) => {
      const g = linear(c, 146, 74, 182, 146, [
        [0, rgba('#fff9e9', 0.98)],
        [0.35, rgba('#e8dcc0', 0.95)],
        [0.75, rgba('#b8a67c', 0.94)],
        [1, rgba('#6b5c3c', 0.96)],
      ]);
      c.fillStyle = g;
      c.fillRect(0, 0, 36, 72);
      // drive bays
      c.fillStyle = '#3a3c34';
      for (let i = 0; i < 2; i += 1) {
        c.beginPath();
        c.roundRect(6, 8 + i * 13, 24, 10, 2.4);
        c.fill();
        c.strokeStyle = PAL.ink;
        c.lineWidth = 2.4;
        c.stroke();
        c.fillStyle = '#8fa39d';
        c.fillRect(9, 12 + i * 13, 14, 2.4);
        c.fillStyle = i === 0 ? PAL.amber : '#3a3c34';
        c.beginPath();
        c.arc(26, 13 + i * 13, 2, 0, Math.PI * 2);
        c.fill();
      }
      // vents + badge
      c.fillStyle = 'rgba(30,32,26,0.85)';
      for (let i = 0; i < 5; i += 1) c.fillRect(7, 42 + i * 5, 22, 2.6);
      c.fillStyle = '#16322f';
      c.beginPath();
      c.roundRect(7, 28, 22, 9, 2.4);
      c.fill();
      c.strokeStyle = PAL.ink;
      c.lineWidth = 2;
      c.stroke();
      c.fillStyle = PAL.amber;
      c.beginPath();
      c.arc(26, 34, 2.2, 0, Math.PI * 2);
      c.fill();
    },
  });
  tracked(ctx, 'SYS', 18, 32.6, 1.2, '700 6px Georgia, serif', '#f2b33d');
  // mug + papers + cable
  shape(ctx, (c) => traceRound(c, 158, 104, 16, 16, 4), {
    fill: '#f4e9cf',
    ink: PAL.ink,
    lw: 3.4,
    drop: { dx: 1.2, dy: 2.2, color: rgba(PAL.ink, 0.42) },
    inside: (c) => {
      c.fillStyle = '#4a2c16';
      c.beginPath();
      c.ellipse(8, 3, 6, 2.2, 0, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = '#2f5f5c';
      c.fillRect(0, 8, 16, 4);
    },
  });
  shape(ctx, (c) => traceSmooth(c, [[26, 110], [54, 106], [62, 116], [56, 128], [30, 128], [22, 120]], true), {
    fill: '#f4e9cf',
    ink: PAL.ink,
    lw: 3.2,
    drop: { dx: 1.2, dy: 2.2, color: rgba(PAL.ink, 0.42) },
    inside: (c) => {
      c.strokeStyle = rgba('#8a744a', 0.9);
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(8, 8);
      c.lineTo(28, 6);
      c.moveTo(8, 13);
      c.lineTo(24, 11);
      c.stroke();
    },
  });
  shape(ctx, (c) => traceTube(c, [[180, 110], [188, 128], [186, 150], [182, 164]], [4, 3.6, 3.2, 3], 7), { fill: '#1f2626', ink: PAL.ink, lw: 3.2 });
  sparkle(ctx, 118, 30, 4, PAL.gold, 0.85);
  sparkle(ctx, 36, 100, 3.2, PAL.tealWet, 0.75);
}

function drawFloorLamp(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  // glow halo behind
  warmPool(ctx, 56, 78, 54, 54, 0.55);
  softShadow(ctx, 55, 246, 34, 9, 0.46);
  // base
  shape(ctx, (c) => traceBlob(c, 55, 242, 28, 9, 4, 0.06, 12), {
    fill: '#8a6a2c',
    ink: PAL.ink,
    lw: 5.2,
    drop: { dx: 2.2, dy: 3.6, color: rgba(PAL.ink, 0.44) },
    inside: (c) => {
      c.fillStyle = rgba('#ffe6a0', 0.9);
      c.beginPath();
      c.ellipse(50, 239, 18, 4, 0, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = rgba('#4a3010', 0.85);
      c.beginPath();
      c.ellipse(58, 245, 22, 4.4, 0, 0, Math.PI * 2);
      c.fill();
    },
  });
  shape(ctx, (c) => traceBlob(c, 55, 236, 12, 6, 5, 0.08, 10), { fill: '#c99a45', ink: PAL.ink, lw: 4 });
  // pole
  shape(ctx, (c) => traceRound(c, 52, 104, 6.4, 132, 3), {
    fill: '#c99a45',
    ink: PAL.ink,
    lw: 4.4,
    inside: (c) => {
      c.fillStyle = rgba('#ffe6a0', 0.95);
      c.fillRect(1.6, 4, 2.4, 122);
      c.fillStyle = rgba('#6b4a1e', 0.9);
      c.fillRect(4.4, 4, 1.8, 122);
      // decorative rings
      c.fillStyle = '#8a6a2c';
      c.fillRect(0, 20, 6.4, 6);
      c.fillRect(0, 100, 6.4, 6);
      c.fillStyle = '#ffe6a0';
      c.fillRect(0, 21.6, 6.4, 2);
      c.fillRect(0, 101.6, 6.4, 2);
    },
  });
  // shade (amber fabric trapezoid)
  shape(ctx, (c) => traceSmooth(c, [[28, 96], [38, 44], [54, 38], [70, 44], [84, 96], [74, 104], [36, 104]], true), {
    fill: '#ffd166',
    ink: PAL.ink,
    lw: 6,
    drop: { dx: 2.6, dy: 4.4, color: rgba(PAL.ink, 0.46) },
    inside: (c) => {
      const g = linear(c, 28, 40, 84, 100, [
        [0, rgba('#fff6d0', 1)],
        [0.36, rgba('#ffe08a', 0.98)],
        [0.72, rgba('#f2b33d', 0.96)],
        [1, rgba('#b06a1c', 0.95)],
      ]);
      c.fillStyle = g;
      c.fillRect(24, 36, 66, 72);
      // pleats
      c.strokeStyle = rgba('#a86a1c', 0.8);
      c.lineWidth = 2.6;
      for (let i = 0; i < 5; i += 1) {
        const t = i / 4;
        c.beginPath();
        c.moveTo(40 + t * 28, 44);
        c.quadraticCurveTo(36 + t * 44, 72, 37 + t * 38, 100);
        c.stroke();
      }
      c.strokeStyle = rgba('#fff6d0', 0.85);
      c.lineWidth = 2.4;
      c.beginPath();
      c.moveTo(40, 44);
      c.quadraticCurveTo(38, 70, 38, 94);
      c.stroke();
      // scalloped trim + fringe
      c.fillStyle = '#e8c34a';
      for (let i = 0; i < 7; i += 1) {
        c.beginPath();
        c.arc(34 + i * 7, 102, 5, 0, Math.PI * 2);
        c.fill();
        c.strokeStyle = PAL.ink;
        c.lineWidth = 2.4;
        c.stroke();
      }
      for (let i = 0; i < 9; i += 1) {
        c.strokeStyle = '#c99a45';
        c.lineWidth = 2.4;
        c.beginPath();
        c.moveTo(32 + i * 6, 106);
        c.lineTo(31 + i * 6.4, 114 + (i % 2) * 3);
        c.stroke();
      }
      // inner glow at the bottom
      c.save();
      c.globalCompositeOperation = 'lighter';
      const ig = c.createRadialGradient(56, 92, 2, 56, 92, 36);
      ig.addColorStop(0, rgba(PAL.white, 0.85));
      ig.addColorStop(0.5, rgba(PAL.gold, 0.5));
      ig.addColorStop(1, rgba(PAL.gold, 0));
      c.fillStyle = ig;
      c.fillRect(24, 60, 66, 48);
      c.restore();
      // warm rim
      c.strokeStyle = rgba(PAL.amberLight, 0.95);
      c.lineWidth = 3.4;
      c.beginPath();
      c.moveTo(38, 46);
      c.quadraticCurveTo(54, 38, 70, 46);
      c.stroke();
    },
  });
  // finial + pull chain
  shape(ctx, (c) => traceBlob(c, 54, 36, 6, 5, 3, 0.1, 8), { fill: '#c99a45', ink: PAL.ink, lw: 3.4 });
  shape(ctx, (c) => traceBlob(c, 54, 31, 3.4, 3.4, 4, 0.1, 7), { fill: '#ffe6a0', ink: PAL.ink, lw: 2.6 });
  strokeLine(ctx, [[78, 104], [80, 126], [78, 140]], { color: '#c99a45', lw: 2.6 });
  shape(ctx, (c) => traceBlob(c, 78, 144, 4.4, 5.4, 3, 0.1, 8), { fill: '#ffe6a0', ink: PAL.ink, lw: 2.6 });
  // halo + warm floor pool
  lampHalo(ctx, 56, 82, 52, PAL.gold, 0.72);
  warmPool(ctx, 56, 244, 46, 12, 0.5);
  // sparkles / dust motes in the light
  for (const [sx, sy, sr] of [[24, 66, 4], [88, 62, 4.4], [44, 118, 3.4], [74, 124, 3.6], [98, 86, 3.2]] as const) sparkle(ctx, sx, sy, sr, PAL.gold, 0.85);
  sparkle(ctx, 56, 28, 4.2, PAL.white, 0.8);
}

function drawRug(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  softShadow(ctx, 150, 160, 138, 16, 0.42);
  // fringe tassels on both ends
  for (const side of [-1, 1] as const) {
    for (let i = 0; i < 11; i += 1) {
      const y = 58 + i * 9;
      const x0 = side < 0 ? 20 : 280;
      const x1 = x0 + side * (10 + (i % 2) * 3);
      strokeLine(ctx, [[x0, y], [(x0 + x1) / 2, y + 2], [x1, y + 4 - (i % 3)]], { color: PAL.ink, lw: 5 });
      strokeLine(ctx, [[x0, y], [(x0 + x1) / 2, y + 2], [x1, y + 4 - (i % 3)]], { color: i % 2 ? '#e8d9b8' : '#c99a45', lw: 2.8 });
    }
  }
  // main rug body (slight perspective)
  shape(ctx, (c) => traceSmooth(c, [[20, 46], [70, 34], [150, 30], [230, 34], [280, 46], [284, 102], [280, 156], [232, 168], [150, 172], [68, 168], [20, 156], [16, 102]], true), {
    fill: '#1c3835',
    ink: PAL.ink,
    lw: 6.4,
    drop: { dx: 3, dy: 5, color: rgba(PAL.ink, 0.46) },
    inside: (c) => {
      const g = linear(c, 20, 30, 280, 172, [
        [0, rgba('#3a7772', 0.95)],
        [0.3, rgba('#1c3835', 0.95)],
        [0.7, rgba('#142c2a', 0.96)],
        [1, rgba('#0d1f1e', 0.98)],
      ]);
      c.fillStyle = g;
      c.fillRect(0, 0, 300, 190);
      // outer rust border
      c.strokeStyle = '#a4552f';
      c.lineWidth = 13;
      c.beginPath();
      c.roundRect(14, 34, 272, 136, 22);
      c.stroke();
      c.strokeStyle = '#e8c34a';
      c.lineWidth = 4;
      c.beginPath();
      c.roundRect(24, 42, 252, 120, 16);
      c.stroke();
      c.strokeStyle = rgba(PAL.ink, 0.9);
      c.lineWidth = 2.8;
      c.beginPath();
      c.roundRect(30, 47, 240, 110, 13);
      c.stroke();
      // inner field
      c.fillStyle = 'rgba(22,50,47,0.9)';
      c.beginPath();
      c.roundRect(34, 51, 232, 102, 11);
      c.fill();
      c.strokeStyle = rgba(PAL.amber, 0.85);
      c.lineWidth = 3;
      c.stroke();
      // repeating geometric border motifs
      for (let i = 0; i < 10; i += 1) {
        const x = 60 + i * 20;
        c.fillStyle = i % 2 ? '#e8c34a' : '#e24a32';
        c.beginPath();
        c.moveTo(x, 44);
        c.lineTo(x + 6, 49);
        c.lineTo(x, 54);
        c.lineTo(x - 6, 49);
        c.closePath();
        c.fill();
        c.strokeStyle = PAL.ink;
        c.lineWidth = 1.8;
        c.stroke();
        c.beginPath();
        c.moveTo(x, 150);
        c.lineTo(x + 6, 155);
        c.lineTo(x, 160);
        c.lineTo(x - 6, 155);
        c.closePath();
        c.fill();
        c.stroke();
      }
      // centre medallion — dino-eye / compass
      const cx = 150;
      const cy = 102;
      c.fillStyle = '#a4552f';
      c.beginPath();
      c.moveTo(cx, cy - 42);
      c.lineTo(cx + 54, cy);
      c.lineTo(cx, cy + 42);
      c.lineTo(cx - 54, cy);
      c.closePath();
      c.fill();
      c.strokeStyle = '#e8c34a';
      c.lineWidth = 5;
      c.stroke();
      c.strokeStyle = PAL.ink;
      c.lineWidth = 3;
      c.stroke();
      c.fillStyle = '#16322f';
      c.beginPath();
      c.moveTo(cx, cy - 28);
      c.lineTo(cx + 36, cy);
      c.lineTo(cx, cy + 28);
      c.lineTo(cx - 36, cy);
      c.closePath();
      c.fill();
      c.strokeStyle = '#f2b33d';
      c.lineWidth = 3.4;
      c.stroke();
      // dino eye emblem
      c.fillStyle = '#f2b33d';
      c.beginPath();
      c.moveTo(cx - 22, cy);
      c.quadraticCurveTo(cx - 8, cy - 14, cx + 12, cy - 10);
      c.quadraticCurveTo(cx + 22, cy - 6, cx + 26, cy);
      c.quadraticCurveTo(cx + 14, cy + 12, cx - 4, cy + 10);
      c.quadraticCurveTo(cx - 16, cy + 8, cx - 22, cy);
      c.closePath();
      c.fill();
      c.strokeStyle = PAL.ink;
      c.lineWidth = 2.6;
      c.stroke();
      c.fillStyle = '#16322f';
      c.beginPath();
      c.ellipse(cx + 2, cy, 6, 7, 0, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = '#ffd166';
      c.beginPath();
      c.ellipse(cx + 2, cy, 2.6, 5.8, 0, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = '#16322f';
      c.beginPath();
      c.ellipse(cx + 2, cy, 1, 4.4, 0, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = PAL.white;
      c.beginPath();
      c.arc(cx - 2, cy - 4, 2, 0, Math.PI * 2);
      c.fill();
      // corner motifs
      for (const [dx, dy] of [[-78, -30], [78, -30], [-78, 30], [78, 30]] as const) {
        c.fillStyle = '#e8c34a';
        c.beginPath();
        c.moveTo(cx + dx, cy + dy - 8);
        c.lineTo(cx + dx + 10, cy + dy);
        c.lineTo(cx + dx, cy + dy + 8);
        c.lineTo(cx + dx - 10, cy + dy);
        c.closePath();
        c.fill();
        c.strokeStyle = PAL.ink;
        c.lineWidth = 2.4;
        c.stroke();
        c.fillStyle = '#e24a32';
        c.beginPath();
        c.arc(cx + dx, cy + dy, 3.4, 0, Math.PI * 2);
        c.fill();
      }
      // weave texture & wear
      c.globalAlpha = 0.34;
      c.fillStyle = halftone(c, PAL.ink, 6, 1.4, 0.4);
      c.fillRect(20, 34, 260, 138);
      c.globalAlpha = 1;
      const rr = rng(31);
      for (let k = 0; k < 10; k += 1) {
        const wx = 40 + rr() * 220;
        const wy = 50 + rr() * 100;
        c.globalAlpha = 0.18 + rr() * 0.14;
        c.fillStyle = k % 2 ? '#f4e9cf' : '#07110d';
        c.beginPath();
        c.ellipse(wx, wy, 14 + rr() * 18, 6 + rr() * 6, rr() * 1.4, 0, Math.PI * 2);
        c.fill();
      }
      c.globalAlpha = 1;
      // soft top light & bottom shade
      const tg = linear(c, 0, 34, 0, 172, [
        [0, rgba(PAL.cream, 0.16)],
        [0.35, rgba(PAL.cream, 0)],
        [0.75, rgba(PAL.ink, 0.22)],
        [1, rgba(PAL.ink, 0.5)],
      ]);
      c.fillStyle = tg;
      c.fillRect(20, 34, 260, 138);
    },
  });
  // gold sheen along the upper edge
  strokeLine(ctx, [[40, 44], [110, 36], [190, 35], [260, 44]], { color: rgba(PAL.cream, 0.65), lw: 3.4 });
}

/* ================================================================== */
/* Registry                                                            */
/* ================================================================== */

function registerAll(): void {
  // nature
  def('tree_large', 360, 480, 300, drawTreeLarge);
  def('palm', 300, 400, 240, drawPalm);
  def('fern', 160, 140, 85, drawFern);
  def('bush', 200, 150, 110, drawBush);
  def('rock_large', 240, 170, 130, drawRockLarge);
  def('rock_small', 110, 80, 55, drawRockSmall);
  def('log', 210, 110, 70, drawLog);
  def('grass_tuft', 120, 100, 60, drawGrassTuft);
  // park exterior
  def('fence_post', 100, 170, 110, drawFencePost);
  def('fence_segment', 280, 210, 140, drawFenceSegment);
  def('fence_broken', 300, 220, 140, drawFenceBroken);
  def('main_gate', 560, 430, 300, drawMainGate);
  def('paddock_sign', 150, 160, 105, drawPaddockSign);
  def('lamp_post', 140, 320, 200, drawLampPost);
  def('crate', 140, 135, 80, drawCrate);
  def('barrel', 115, 150, 85, drawBarrel);
  def('jeep_wreck', 320, 200, 140, drawJeepWreck);
  def('maintenance_shed', 400, 360, 255, drawMaintenanceShed);
  def('breaker_box', 130, 170, 100, drawBreakerBox);
  def('lure_station', 240, 270, 165, drawLureStation);
  def('dock_boat', 440, 260, 190, drawDockBoat);
  def('dock_plank', 320, 130, 85, drawDockPlank);
  def('searchlight', 200, 240, 150, drawSearchlight);
  def('generator', 190, 160, 105, drawGenerator);
  // interior
  def('wall_panel', 512, 240, 160, drawWallPanel);
  def('door_wood', 150, 230, 160, drawDoorWood);
  def('reception_desk', 300, 190, 110, drawReceptionDesk);
  def('table_round', 150, 150, 78, drawTableRound);
  def('chair', 95, 135, 72, drawChair);
  def('plant_indoor', 140, 210, 120, drawPlantIndoor);
  def('sofa', 250, 150, 88, drawSofa);
  def('counter_steel', 290, 160, 96, drawCounterSteel);
  def('kitchen_island', 290, 175, 98, drawKitchenIsland);
  def('stove', 190, 175, 105, drawStove);
  def('fridge', 145, 265, 170, drawFridge);
  def('pantry_door', 150, 230, 160, drawPantryDoor);
  def('shelf', 190, 210, 130, drawShelf);
  def('console', 290, 190, 105, drawConsole);
  def('server_rack', 140, 260, 155, drawServerRack);
  def('locker', 145, 235, 145, drawLocker);
  def('medical_cot', 250, 150, 82, drawMedicalCot);
  def('medical_cabinet', 150, 210, 128, drawMedicalCabinet);
  def('breaker_panel', 160, 175, 108, drawBreakerPanel);
  def('terminal', 200, 185, 105, drawTerminal);
  def('floor_lamp', 110, 265, 150, drawFloorLamp);
  def('rug', 300, 185, 90, drawRug);
  // optional dressing
  def('trap', 130, 95, 55, drawTrap);
  def('decoy', 130, 120, 70, drawDecoy);
  // extras
  def('archive_pickup', 110, 100, 55, (ctx, w, h) => drawArchive(ctx, w, h, null));
  def('checkpoint_beacon', 110, 150, 90, drawCheckpointBeacon);
  def('medkit', 110, 105, 60, drawMedkit);
  def('electric_arc', 160, 160, 140, drawElectricArc, { ax: 0.5, ay: 0.5 });
  for (let i = 0; i < 9; i += 1) {
    def(`archive_${i}`, 110, 100, 55, (ctx, w, h) => drawArchive(ctx, w, h, i));
  }
  for (const [k, v] of Object.entries(DEFS)) {
    PROP_DISPLAY_HEIGHTS[k] = v.height;
  }
}

export function createProps(): Record<string, SpriteArt> {
  if (!Object.keys(DEFS).length) registerAll();
  const out: Record<string, SpriteArt> = {};
  for (const [key, d] of Object.entries(DEFS)) {
    out[key] = canvasSprite(d.w, d.h, d.ax ?? 0.5, d.ay ?? 0.95, (ctx, cw, ch) => {
      ctx.save();
      d.draw(ctx, cw, ch);
      ctx.restore();
      paperFinish(ctx, cw, ch, {
        grain: 0.42,
        fibre: 0.3,
        specks: 14,
        seed: hashSeed(`prop:${key}`),
        bottomShade: 0.1,
      });
    });
  }
  return out;
}

void tracePoly;
void traceBurst;
void tubeSide;
void darken;
void mix;
void lighten;
void impactBurst;
void speckle;
