/**
 * Shared action-FX helpers for attack / hurt frames: impact stars, electric
 * arcs, flare bursts, motion arcs, speed lines, dust puffs. All flat poster
 * colours with ink contours so they match the cut-paper style.
 */
import { PAL, rgba, rng, shape, traceBurst, traceBlob, traceLeaf, tracePoly, traceSmooth, strokeLine, sparkle, glowSpot, type Pt } from './kit';

/** Thick tapered crescent used for weapon-swing motion trails. */
export function motionArc(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  a0: number,
  a1: number,
  width: number,
  color: string,
  opts: { ink?: string; alpha?: number; taper?: number } = {},
): void {
  const { ink = PAL.ink, alpha = 0.9, taper = 0.8 } = opts;
  const steps = 16;
  const outer: Pt[] = [];
  const inner: Pt[] = [];
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    const a = a0 + (a1 - a0) * t;
    const w = width * (0.15 + Math.sin(t * Math.PI) * (0.65 + taper * 0.35));
    outer.push([cx + Math.cos(a) * (r + w * 0.5), cy + Math.sin(a) * (r + w * 0.5)]);
    inner.push([cx + Math.cos(a) * (r - w * 0.5), cy + Math.sin(a) * (r - w * 0.5)]);
  }
  const pts = [...outer, ...inner.reverse()];
  ctx.save();
  ctx.globalAlpha *= alpha;
  shape(ctx, (c) => traceSmooth(c, pts, true), { fill: color, ink, lw: 2.6 });
  ctx.restore();
}

/** Jagged electric arc between two points. */
export function lightning(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  seed: number,
  color: string = PAL.gold,
  core: string = PAL.white,
  lw = 4.5,
): void {
  const r = rng(seed * 37 + 5);
  const pts: Pt[] = [[x0, y0]];
  const segs = 6;
  const dx = x1 - x0;
  const dy = y1 - y0;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  for (let i = 1; i < segs; i += 1) {
    const t = i / segs;
    const off = (r() - 0.5) * 2 * Math.min(18, len * 0.22);
    pts.push([x0 + dx * t + nx * off, y0 + dy * t + ny * off]);
  }
  pts.push([x1, y1]);
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  strokeLine(ctx, pts, { color: PAL.ink, lw: lw + 4, smooth: false });
  strokeLine(ctx, pts, { color, lw: lw + 1.4, smooth: false });
  strokeLine(ctx, pts, { color: core, lw: Math.max(1.6, lw * 0.5), smooth: false });
  ctx.restore();
  // branches
  if (len > 40) {
    for (let b = 0; b < 2; b += 1) {
      const idx = 2 + b;
      if (idx >= pts.length - 1) break;
      const [bx, by] = pts[idx];
      const a = Math.atan2(dy, dx) + (r() > 0.5 ? 0.7 : -0.7) + (r() - 0.5) * 0.4;
      const bl = 10 + r() * 14;
      const ex = bx + Math.cos(a) * bl;
      const ey = by + Math.sin(a) * bl;
      strokeLine(ctx, [[bx, by], [ex, ey]], { color: PAL.ink, lw: lw * 0.65 + 2, smooth: false });
      strokeLine(ctx, [[bx, by], [ex, ey]], { color, lw: lw * 0.65, smooth: false });
    }
  }
}

/** Radiant impact star. `kind` picks the palette: hit (amber), electric, flare. */
export function impactBurst(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  seed = 1,
  kind: 'hit' | 'electric' | 'flare' | 'hurt' = 'hit',
  rays = 9,
): void {
  const pal: Record<string, { outer: string; mid: string; core: string }> = {
    hit: { outer: PAL.amber, mid: PAL.gold, core: PAL.white },
    electric: { outer: PAL.tealWet, mid: PAL.gold, core: PAL.white },
    flare: { outer: PAL.ember, mid: PAL.amber, core: PAL.white },
    hurt: { outer: PAL.alarm, mid: PAL.ember, core: PAL.gold },
  };
  const c = pal[kind];
  ctx.save();
  // soft glow behind
  glowSpot(ctx, x, y, r * 2.1, kind === 'electric' ? '#8fe0d4' : kind === 'hurt' ? PAL.alarm : PAL.amber, 0.55);
  // outer rays
  shape(ctx, (p) => traceBurst(p, x, y, r * 1.55, r * 0.55, rays, seed, 0.42), { fill: c.mid, ink: PAL.ink, lw: 3.2 });
  // main star
  shape(ctx, (p) => traceBurst(p, x, y, r, r * 0.36, rays - 2, seed + 3, 0.34), { fill: c.core, ink: PAL.ink, lw: 2.4 });
  // hot centre
  ctx.fillStyle = c.core;
  ctx.beginPath();
  ctx.arc(x, y, r * 0.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** Directional muzzle / flare flash pointing along `angle`. */
export function muzzleFlash(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  angle: number,
  size: number,
  seed = 1,
  kind: 'flare' | 'gun' = 'flare',
): void {
  const outer = kind === 'flare' ? PAL.ember : PAL.amber;
  const mid = kind === 'flare' ? PAL.amber : PAL.gold;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  glowSpot(ctx, 0, 0, size * 2.4, kind === 'flare' ? '#ffb347' : '#ffe08a', 0.7);
  // long forward tongue
  const tongue: Pt[] = [
    [-size * 0.35, 0],
    [size * 0.35, -size * 0.34],
    [size * 0.9, -size * 0.16],
    [size * 1.55, 0],
    [size * 0.9, size * 0.16],
    [size * 0.35, size * 0.34],
  ];
  shape(ctx, (p) => traceSmooth(p, tongue, true), { fill: outer, ink: PAL.ink, lw: 2.8 });
  const inner: Pt[] = [
    [-size * 0.15, 0],
    [size * 0.4, -size * 0.18],
    [size * 0.95, 0],
    [size * 0.4, size * 0.18],
  ];
  shape(ctx, (p) => traceSmooth(p, inner, true), { fill: mid });
  ctx.fillStyle = PAL.white;
  ctx.beginPath();
  ctx.arc(size * 0.22, 0, size * 0.2, 0, Math.PI * 2);
  ctx.fill();
  // side sparks
  const r = rng(seed * 17 + 3);
  for (let i = 0; i < 6; i += 1) {
    const a = (r() - 0.5) * 2.2;
    const d = size * (0.8 + r() * 1.1);
    sparkle(ctx, Math.cos(a) * d, Math.sin(a) * d * 0.8, 2 + r() * 3, i % 2 ? PAL.gold : PAL.white, 0.95);
  }
  ctx.restore();
}

/** Speed lines behind a moving figure. */
export function speedLines(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  len: number,
  count: number,
  angle: number,
  seed: number,
  color: string = PAL.fog,
  alpha = 0.55,
  spread = 34,
): void {
  const r = rng(seed * 91 + 13);
  ctx.save();
  ctx.lineCap = 'round';
  for (let i = 0; i < count; i += 1) {
    const off = (r() - 0.5) * spread * 2;
    const px = x + Math.cos(angle + Math.PI / 2) * off;
    const py = y + Math.sin(angle + Math.PI / 2) * off;
    const l = len * (0.45 + r() * 0.75);
    ctx.strokeStyle = rgba(color, alpha * (0.4 + r() * 0.6));
    ctx.lineWidth = 1.4 + r() * 2.6;
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(px + Math.cos(angle) * l, py + Math.sin(angle) * l);
    ctx.stroke();
  }
  ctx.restore();
}

/** Low dust / rain splash puffs at a footfall. */
export function dustPuff(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  seed = 1,
  color: string = '#8a9b90',
): void {
  const r = rng(seed * 53 + 11);
  ctx.save();
  for (let i = 0; i < 6; i += 1) {
    const a = Math.PI + (r() - 0.5) * 1.6;
    const d = size * (0.25 + r() * 0.8);
    const rad = size * (0.28 + r() * 0.34);
    ctx.globalAlpha = 0.5 + r() * 0.35;
    shape(
      ctx,
      (p) => traceBlob(p, x + Math.cos(a) * d, y - Math.abs(Math.sin(a)) * d * 0.5, rad, rad * 0.72, seed * 7 + i, 0.24, 8),
      { fill: i % 2 ? color : '#6f8480', ink: rgba(PAL.ink, 0.64), lw: 2 },
    );
  }
  ctx.restore();
}

/** Small sharp shards flying outward (for impacts / hits). */
export function shards(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  count: number,
  dist: number,
  seed: number,
  colors: string[],
  dir = 0,
  spread = Math.PI * 2,
): void {
  const r = rng(seed * 29 + 7);
  ctx.save();
  for (let i = 0; i < count; i += 1) {
    const a = dir + (r() - 0.5) * spread;
    const d = dist * (0.45 + r() * 0.8);
    const px = x + Math.cos(a) * d;
    const py = y + Math.sin(a) * d * 0.85;
    const len = 6 + r() * 9;
    shape(ctx, (p) => traceLeaf(p, px, py, len, len * 0.28, a + (r() - 0.5) * 0.8, 0), {
      fill: colors[Math.floor(r() * colors.length)],
      ink: PAL.ink,
      lw: 2,
    });
  }
  ctx.restore();
}

/** Swirling smoke / vapour puffs trailing a projectile. */
export function smokeTrail(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  count: number,
  spacing: number,
  angle: number,
  size: number,
  seed: number,
  color: string = '#a9c2b9',
): void {
  const r = rng(seed * 61 + 17);
  ctx.save();
  for (let i = count - 1; i >= 0; i -= 1) {
    const t = (i + 1) / count;
    const px = x + Math.cos(angle) * spacing * i + (r() - 0.5) * 8;
    const py = y + Math.sin(angle) * spacing * i + (r() - 0.5) * 10;
    const rad = size * (0.35 + t * 0.85);
    ctx.globalAlpha = 0.28 + (1 - t) * 0.42;
    shape(ctx, (p) => traceBlob(p, px, py, rad, rad * 0.82, seed * 3 + i, 0.26, 9), {
      fill: i % 3 === 0 ? '#d7d2ba' : color,
      ink: rgba(PAL.ink, 0.5),
      lw: 2,
    });
  }
  ctx.restore();
}

/** Flat wind / whoosh curve. */
export function whoosh(
  ctx: CanvasRenderingContext2D,
  pts: Pt[],
  color: string = PAL.fog,
  lw = 4,
  alpha = 0.6,
): void {
  strokeLine(ctx, pts, { color: PAL.ink, lw: lw + 3.4, alpha: alpha * 0.65 });
  strokeLine(ctx, pts, { color, lw, alpha });
}

/** Simple lightning spark cluster around a point, used for stun baton impacts. */
export function sparkCluster(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  seed: number,
  color: string = PAL.gold,
): void {
  const rr = rng(seed * 43 + 9);
  for (let i = 0; i < 5; i += 1) {
    const a = rr() * Math.PI * 2;
    const d = r * (0.5 + rr() * 0.8);
    sparkle(ctx, x + Math.cos(a) * d, y + Math.sin(a) * d, 3 + rr() * 4, i % 2 ? color : PAL.white, 0.95);
  }
  for (let i = 0; i < 4; i += 1) {
    const a = rr() * Math.PI * 2;
    lightning(ctx, x, y, x + Math.cos(a) * r * 1.4, y + Math.sin(a) * r * 1.4, seed + i * 3, color, PAL.white, 3);
  }
}

/** Faint contact highlight ring under a jumping / slamming creature. */
export function shockRing(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  rx: number,
  ry: number,
  color: string = PAL.amber,
  alpha = 0.7,
): void {
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.strokeStyle = color;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = PAL.ink;
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.ellipse(x, y, rx + 3.6, ry + 2.4, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

void tracePoly;
