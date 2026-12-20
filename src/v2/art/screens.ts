/**
 * v2.0 screen key art + icon set — 100% original procedural Canvas 2D.
 *
 * Realistic cinematic direction: wet jungle, storm light, sodium-amber practicals vs cold
 * teal night, film grain, atmospheric depth, rim-lit original dinosaurs. No external images,
 * fonts, URLs, film logos, actor likenesses or official marks. No baked title text on the
 * 1600×900 plates — the UI owns typography; only diegetic signage / map labels appear.
 *
 * Contract: createScreenArt(): ScreenBaseArt (src/v2/art/contract.ts)
 * Preview:  artifacts/v2-art/screens/preview.html
 */
import type { ArtCanvas, IconKey, ScreenBaseArt } from './contract';
import { ICON_KEYS } from './contract';
import type { ChapterId } from '../game/types';

const W = 1600;
const H = 900;
const TAU = Math.PI * 2;
type Ctx = CanvasRenderingContext2D;

/* ============================================================================
 * 1. Math / RNG / colour / canvas helpers
 * ========================================================================== */

const clamp = (v: number, a: number, b: number): number => (v < a ? a : v > b ? b : v);
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const smooth = (a: number, b: number, v: number): number => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const easeOut = (t: number): number => 1 - (1 - t) * (1 - t);

function makeRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const rgbCache = new Map<string, [number, number, number]>();
function rgbOf(hex: string): [number, number, number] {
  const hit = rgbCache.get(hex);
  if (hit) return hit;
  let h = hex.trim().replace('#', '');
  if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
  const out: [number, number, number] = [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
  if (!Number.isFinite(out[0]) || !Number.isFinite(out[1]) || !Number.isFinite(out[2])) return [255, 0, 255];
  rgbCache.set(hex, out);
  return out;
}
function rgba(hex: string, a: number): string {
  const c = rgbOf(hex);
  return `rgba(${c[0]},${c[1]},${c[2]},${a})`;
}
function mixHex(a: string, b: string, t: number): string {
  const ca = rgbOf(a);
  const cb = rgbOf(b);
  return `rgb(${Math.round(lerp(ca[0], cb[0], t))},${Math.round(lerp(ca[1], cb[1], t))},${Math.round(lerp(ca[2], cb[2], t))})`;
}

function newCanvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

/* ============================================================================
 * 2. Noise textures (value-noise fbm + film grain), cached
 * ========================================================================== */

function hash2(x: number, y: number, seed: number): number {
  let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(seed | 0, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}
function vnoise(x: number, y: number, seed: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const a = hash2(xi, yi, seed);
  const b = hash2(xi + 1, yi, seed);
  const c = hash2(xi, yi + 1, seed);
  const d = hash2(xi + 1, yi + 1, seed);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function fbm(x: number, y: number, seed: number, oct = 4): number {
  let s = 0;
  let amp = 0.5;
  let f = 1;
  let norm = 0;
  for (let i = 0; i < oct; i++) {
    s += amp * vnoise(x * f, y * f, seed + i * 37);
    norm += amp;
    f *= 2.03;
    amp *= 0.5;
  }
  return s / norm;
}

const texCache = new Map<string, HTMLCanvasElement>();
/** Smooth fbm tile used for cloud/ground texture (soft-light/overlay). */
function fbmTile(seed: number, w = 256, h = 144, scale = 0.013, oct = 4): HTMLCanvasElement {
  const key = `f${seed}|${w}|${h}|${scale}|${oct}`;
  const hit = texCache.get(key);
  if (hit) return hit;
  const c = newCanvas(w, h);
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(w, h);
  const d = img.data;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const v = fbm(x * scale, y * scale, seed, oct);
      const g = clamp((v - 0.22) * 1.9, 0, 1) * 255;
      const i = (y * w + x) * 4;
      d[i] = g;
      d[i + 1] = g;
      d[i + 2] = g;
      d[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  texCache.set(key, c);
  return c;
}
/** Film grain tile (monochrome white noise). */
function grainTile(seed: number, size = 256): HTMLCanvasElement {
  const key = `g${seed}|${size}`;
  const hit = texCache.get(key);
  if (hit) return hit;
  const c = newCanvas(size, size);
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const d = img.data;
  const r = makeRng(seed * 977 + 13);
  for (let i = 0; i < size * size; i++) {
    const v = (r() * 0.72 + r() * 0.28) * 255;
    d[i * 4] = v;
    d[i * 4 + 1] = v;
    d[i * 4 + 2] = v;
    d[i * 4 + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  texCache.set(key, c);
  return c;
}

/* ============================================================================
 * 3. Painting primitives
 * ========================================================================== */

function softEllipse(
  ctx: Ctx, x: number, y: number, rx: number, ry: number, color: string, alpha: number,
  comp: GlobalCompositeOperation = 'source-over',
): void {
  if (alpha <= 0.002 || rx <= 0.1 || ry <= 0.1) return;
  ctx.save();
  ctx.globalCompositeOperation = comp;
  ctx.translate(x, y);
  ctx.scale(rx, ry);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  const c = rgbOf(color);
  g.addColorStop(0, `rgba(${c[0]},${c[1]},${c[2]},${alpha})`);
  g.addColorStop(0.42, `rgba(${c[0]},${c[1]},${c[2]},${alpha * 0.62})`);
  g.addColorStop(0.74, `rgba(${c[0]},${c[1]},${c[2]},${alpha * 0.2})`);
  g.addColorStop(1, `rgba(${c[0]},${c[1]},${c[2]},0)`);
  ctx.fillStyle = g;
  ctx.fillRect(-1, -1, 2, 2);
  ctx.restore();
}

function glow(ctx: Ctx, x: number, y: number, r: number, color: string, alpha = 1, comp: GlobalCompositeOperation = 'screen'): void {
  softEllipse(ctx, x, y, r, r, color, alpha, comp);
}

function lin(ctx: Ctx, x0: number, y0: number, x1: number, y1: number, stops: Array<[number, string]>): CanvasGradient {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  for (const [p, c] of stops) g.addColorStop(clamp(p, 0, 1), c);
  return g;
}
function rad(ctx: Ctx, x: number, y: number, r0: number, r1: number, stops: Array<[number, string]>): CanvasGradient {
  const g = ctx.createRadialGradient(x, y, r0, x, y, r1);
  for (const [p, c] of stops) g.addColorStop(clamp(p, 0, 1), c);
  return g;
}

/** Soft cloud band: layered radial blobs + rim light. */
function cloudMass(
  ctx: Ctx, rng: () => number,
  o: {
    x0: number; x1: number; yBase: number; ySpread: number; count: number; rMin: number; rMax: number;
    dark: string; mid: string; light?: string; lightX?: number; lightY?: number; alpha?: number;
  },
): void {
  const a = o.alpha ?? 1;
  const lx = o.lightX ?? (o.x0 + o.x1) * 0.5;
  const ly = o.lightY ?? o.yBase - 120;
  // dark body
  for (let i = 0; i < o.count; i++) {
    const x = lerp(o.x0, o.x1, rng());
    const y = o.yBase + (rng() - 0.5) * o.ySpread;
    const r = lerp(o.rMin, o.rMax, rng());
    softEllipse(ctx, x, y, r * 1.45, r * 0.72, o.dark, lerp(0.35, 0.85, rng()) * a);
  }
  // mid tones shifted toward light
  for (let i = 0; i < Math.round(o.count * 0.7); i++) {
    const x = lerp(o.x0, o.x1, rng());
    const y = o.yBase - o.ySpread * 0.32 + (rng() - 0.5) * o.ySpread * 0.7;
    const r = lerp(o.rMin * 0.6, o.rMax * 0.8, rng());
    softEllipse(ctx, x, y, r * 1.4, r * 0.66, o.mid, lerp(0.2, 0.6, rng()) * a);
  }
  // lit rims near the light source
  if (o.light) {
    for (let i = 0; i < Math.round(o.count * 0.55); i++) {
      const x = lerp(o.x0, o.x1, rng());
      const dx = (x - lx) / (o.x1 - o.x0);
      const lit = clamp(1 - Math.abs(dx) * 1.4, 0.1, 1);
      const y = o.yBase - o.ySpread * 0.5 + (rng() - 0.5) * o.ySpread * 0.55;
      const r = lerp(o.rMin * 0.4, o.rMax * 0.62, rng());
      softEllipse(ctx, x, y + ly * 0.002, r * 1.5, r * 0.5, o.light, lit * lerp(0.12, 0.42, rng()) * a, 'screen');
    }
  }
}

/** Wispy cloud streaks (long soft ellipses). */
function cloudWisps(ctx: Ctx, rng: () => number, x0: number, x1: number, y0: number, y1: number, count: number, color: string, alpha: number): void {
  for (let i = 0; i < count; i++) {
    const x = lerp(x0, x1, rng());
    const y = lerp(y0, y1, rng());
    const rx = lerp(90, 320, rng());
    softEllipse(ctx, x, y, rx, rx * lerp(0.07, 0.2, rng()), color, alpha * lerp(0.3, 0.85, rng()));
  }
}

/** Rain layer: slanted streaks, optionally warmed by a light source. */
function drawRain(
  ctx: Ctx, rng: () => number,
  o: {
    count: number; x0: number; x1: number; y0: number; y1: number;
    lenMin: number; lenMax: number; angle: number; color: string; alpha: number; width: number;
    lit?: Array<{ x: number; y: number; r: number; color: string }>;
  },
): void {
  ctx.save();
  ctx.lineCap = 'round';
  for (let i = 0; i < o.count; i++) {
    const x = lerp(o.x0, o.x1, rng());
    const y = lerp(o.y0, o.y1, rng());
    const len = lerp(o.lenMin, o.lenMax, rng());
    let col = o.color;
    let a = o.alpha * lerp(0.35, 1, rng());
    if (o.lit) {
      for (const L of o.lit) {
        const d = Math.hypot(x - L.x, y - L.y);
        if (d < L.r) {
          const k = 1 - d / L.r;
          col = L.color;
          a = Math.min(1, a * (1 + k * 3.2)) + k * 0.18;
        }
      }
    }
    ctx.strokeStyle = rgba(col, clamp(a, 0, 0.92));
    ctx.lineWidth = o.width * lerp(0.6, 1.25, rng());
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x - Math.tan(o.angle) * len, y + len);
    ctx.stroke();
  }
  ctx.restore();
}

/** Small ground splashes / ripple rings. */
function drawSplashes(ctx: Ctx, rng: () => number, count: number, x0: number, x1: number, y0: number, y1: number, color: string, alpha: number): void {
  ctx.save();
  for (let i = 0; i < count; i++) {
    const x = lerp(x0, x1, rng());
    const y = lerp(y0, y1, rng());
    const s = lerp(0.5, 1.5, rng());
    ctx.strokeStyle = rgba(color, alpha * lerp(0.3, 0.9, rng()));
    ctx.lineWidth = 1.1 * s;
    ctx.beginPath();
    ctx.ellipse(x, y, 9 * s, 2.4 * s, 0, 0, TAU);
    ctx.stroke();
    if (rng() > 0.5) {
      ctx.beginPath();
      ctx.ellipse(x, y, 4.4 * s, 1.2 * s, 0, 0, TAU);
      ctx.stroke();
    }
  }
  ctx.restore();
}

/** Jagged lightning bolt with glow and branches. */
function drawLightning(
  ctx: Ctx, x0: number, y0: number, x1: number, y1: number, seed: number,
  o: { color?: string; core?: string; width?: number; glow?: number; branches?: number } = {},
): Array<[number, number]> {
  const rng = makeRng(seed);
  const color = o.color ?? '#bfe0ea';
  const core = o.core ?? '#f4fbff';
  const width = o.width ?? 3.2;
  const steps = 11;
  const pts: Array<[number, number]> = [[x0, y0]];
  const dx = x1 - x0;
  const dy = y1 - y0;
  const nx = -dy;
  const ny = dx;
  const nl = Math.hypot(nx, ny) || 1;
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const spread = Math.sin(Math.PI * t) * Math.min(70, Math.hypot(dx, dy) * 0.075);
    const off = (rng() - 0.5) * 2 * spread;
    pts.push([x0 + dx * t + (nx / nl) * off, y0 + dy * t + (ny / nl) * off]);
  }
  const strokePath = (pts2: Array<[number, number]>, lw: number, col: string, a: number, blur: number): void => {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.strokeStyle = rgba(col, a);
    ctx.lineWidth = lw;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.shadowColor = rgba(color, 0.85);
    ctx.shadowBlur = blur;
    ctx.beginPath();
    pts2.forEach(([px, py], i) => (i ? ctx.lineTo(px, py) : ctx.moveTo(px, py)));
    ctx.stroke();
    ctx.restore();
  };
  const gl = o.glow ?? 1;
  strokePath(pts, width * 7, color, 0.12 * gl, 46);
  strokePath(pts, width * 3.4, color, 0.28 * gl, 24);
  strokePath(pts, width * 1.7, color, 0.55 * gl, 10);
  strokePath(pts, width, core, 0.95, 6);
  // branches
  const bn = o.branches ?? 3;
  for (let b = 0; b < bn; b++) {
    const idx = 2 + Math.floor(rng() * (steps - 4));
    const [bx, by] = pts[idx];
    const bl = Math.hypot(dx, dy) * lerp(0.16, 0.32, rng());
    const dir = (rng() > 0.5 ? 1 : -1) * lerp(0.35, 0.9, rng());
    const bpts: Array<[number, number]> = [[bx, by]];
    let cx = bx;
    let cy = by;
    for (let j = 1; j <= 4; j++) {
      cx += Math.cos(dir) * 0 + dir * (bl / 4) + (rng() - 0.5) * 14;
      cy += Math.abs(dy / Math.hypot(dx, dy) || 1) * (bl / 4) + (rng() - 0.5) * 10;
      bpts.push([cx, cy]);
    }
    strokePath(bpts, width * 2.4, color, 0.2 * gl, 16);
    strokePath(bpts, width * 0.7, core, 0.72, 4);
  }
  return pts;
}

/* ============================================================================
 * 4. Foliage
 * ========================================================================== */

function drawFrond(
  ctx: Ctx, x: number, y: number, len: number, ang: number, droop: number, width: number,
  color: string, rim?: string, rimAlpha = 0.5, seed = 1, leaflets = 11,
): void {
  const rng = makeRng(seed);
  const spine = (t: number): [number, number] => {
    const d = len * t;
    return [x + Math.cos(ang) * d, y + Math.sin(ang) * d + droop * len * t * t];
  };
  const tangent = (t: number): [number, number] => {
    const dx = Math.cos(ang) * len;
    const dy = Math.sin(ang) * len + 2 * droop * len * t;
    const l = Math.hypot(dx, dy) || 1;
    return [dx / l, dy / l];
  };
  ctx.save();
  ctx.fillStyle = color;
  for (let i = 0; i < leaflets; i++) {
    const t = 0.08 + (i / (leaflets - 1)) * 0.9;
    const [sx, sy] = spine(t);
    const [tx, ty] = tangent(t);
    const nx = -ty;
    const ny = tx;
    const prof = Math.sin(Math.PI * Math.pow(clamp(t, 0, 1), 0.72));
    const l = width * prof * lerp(0.75, 1.12, rng());
    const sweep = len * 0.14;
    for (const side of [1, -1]) {
      const tipX = sx + nx * side * l + tx * sweep;
      const tipY = sy + ny * side * l + ty * sweep + l * 0.16;
      ctx.beginPath();
      ctx.moveTo(sx - tx * 3, sy - ty * 3);
      ctx.quadraticCurveTo(
        sx + nx * side * l * 0.45 + tx * sweep * 0.35, sy + ny * side * l * 0.45 + ty * sweep * 0.35,
        tipX, tipY,
      );
      ctx.quadraticCurveTo(
        sx + nx * side * l * 0.55 + tx * sweep * 0.85 + tx * 2, sy + ny * side * l * 0.55 + ty * sweep * 0.85 + ty * 2,
        sx + tx * 4, sy + ty * 4,
      );
      ctx.closePath();
      ctx.fill();
    }
  }
  // rachis
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(1.4, width * 0.08);
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (let i = 0; i <= 12; i++) {
    const [px, py] = spine(i / 12);
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.stroke();
  if (rim) {
    ctx.strokeStyle = rgba(rim, rimAlpha);
    ctx.lineWidth = Math.max(1, width * 0.045);
    ctx.beginPath();
    for (let i = 1; i < leaflets; i++) {
      const t = 0.08 + (i / (leaflets - 1)) * 0.9;
      const [sx, sy] = spine(t);
      const [tx, ty] = tangent(t);
      const nx = -ty;
      const ny = tx;
      const prof = Math.sin(Math.PI * Math.pow(t, 0.72));
      const l = width * prof * 0.94;
      ctx.moveTo(sx, sy);
      ctx.quadraticCurveTo(sx - nx * l * 0.45 + tx * len * 0.04, sy - ny * l * 0.45 + ty * len * 0.04, sx - nx * l + tx * len * 0.14, sy - ny * l + ty * len * 0.14 + l * 0.16);
    }
    ctx.stroke();
  }
  ctx.restore();
}

function drawPalm(
  ctx: Ctx, x: number, yBase: number, height: number, lean: number, seed: number,
  o: { trunk?: string; trunkRim?: string; leaf?: string; leaf2?: string; rim?: string; rimAlpha?: number; fronds?: number; alpha?: number } = {},
): void {
  const rng = makeRng(seed);
  const trunk = o.trunk ?? '#0b1714';
  const leaf = o.leaf ?? '#0c1f19';
  const leaf2 = o.leaf2 ?? '#123028';
  const rim = o.rim ?? '#5a8790';
  const rimA = o.rimAlpha ?? 0.45;
  const alpha = o.alpha ?? 1;
  ctx.save();
  ctx.globalAlpha = alpha;
  const cx = x + lean;
  const cy = yBase - height;
  // trunk (tapered, slightly curved)
  const w0 = Math.max(7, height * 0.045);
  const w1 = Math.max(3.5, height * 0.02);
  ctx.beginPath();
  ctx.moveTo(x - w0, yBase);
  ctx.bezierCurveTo(x - w0 * 0.8 + lean * 0.2, yBase - height * 0.36, cx - w1 - lean * 0.2, yBase - height * 0.74, cx - w1, cy);
  ctx.lineTo(cx + w1, cy);
  ctx.bezierCurveTo(cx + w1 - lean * 0.2, yBase - height * 0.74, x + w0 * 0.8 + lean * 0.2, yBase - height * 0.36, x + w0, yBase);
  ctx.closePath();
  ctx.fillStyle = trunk;
  ctx.fill();
  // trunk rings & rim
  ctx.strokeStyle = rgba(rim, rimA * 0.6);
  ctx.lineWidth = Math.max(1.1, w0 * 0.18);
  for (let i = 0; i < 9; i++) {
    const t = (i + 0.5) / 9;
    const tx = x + lean * t * t;
    const ty = yBase - height * t;
    const w = lerp(w0, w1, t);
    ctx.beginPath();
    ctx.moveTo(tx - w * 0.9, ty);
    ctx.quadraticCurveTo(tx, ty + w * 0.9, tx + w * 0.9, ty);
    ctx.stroke();
  }
  ctx.strokeStyle = rgba(rim, rimA);
  ctx.lineWidth = Math.max(1.4, w0 * 0.22);
  ctx.beginPath();
  ctx.moveTo(x + w0 * 0.55, yBase - 6);
  ctx.bezierCurveTo(x + w0 * 0.6 + lean * 0.2, yBase - height * 0.36, cx + w1 * 0.7 - lean * 0.2, yBase - height * 0.74, cx + w1 * 0.7, cy + 4);
  ctx.stroke();
  // crown
  const n = o.fronds ?? 10;
  for (let i = 0; i < n; i++) {
    const a = -Math.PI * 1.02 + (i / (n - 1)) * Math.PI * 1.04 + (rng() - 0.5) * 0.14;
    const l = height * lerp(0.34, 0.56, rng());
    const droop = lerp(0.35, 0.95, rng());
    drawFrond(ctx, cx, cy, l, a, droop, l * 0.24, i % 2 ? leaf : leaf2, rim, rimA, seed * 13 + i, 12);
  }
  // a couple of hanging fronds
  for (let i = 0; i < 3; i++) {
    const a = 0.3 + i * 0.4 + (rng() - 0.5) * 0.2;
    const l = height * lerp(0.3, 0.42, rng());
    drawFrond(ctx, cx, cy + 4, l, a, 0.9, l * 0.22, leaf, rim, rimA * 0.8, seed * 29 + i, 10);
  }
  ctx.restore();
}

function drawFern(
  ctx: Ctx, x: number, y: number, size: number, seed: number, color: string, rim?: string, rimAlpha = 0.4, alpha = 1,
): void {
  const rng = makeRng(seed);
  ctx.save();
  ctx.globalAlpha = alpha;
  const n = 7;
  for (let i = 0; i < n; i++) {
    const a = -Math.PI * 0.92 + (i / (n - 1)) * Math.PI * 0.84 + (rng() - 0.5) * 0.2;
    const l = size * lerp(0.6, 1.05, rng());
    drawFrond(ctx, x, y, l, a, lerp(0.5, 1.05, rng()), l * 0.28, color, rim, rimAlpha, seed * 7 + i, 9);
  }
  ctx.restore();
}

function drawGrass(
  ctx: Ctx, rng: () => number, x0: number, x1: number, yBase: number, hMin: number, hMax: number, count: number,
  color: string, rim?: string, rimAlpha = 0.35,
): void {
  ctx.save();
  ctx.lineCap = 'round';
  for (let i = 0; i < count; i++) {
    const x = lerp(x0, x1, rng());
    const h = lerp(hMin, hMax, rng());
    const bend = (rng() - 0.35) * h * 0.8;
    ctx.strokeStyle = rgba(color, lerp(0.6, 0.98, rng()));
    ctx.lineWidth = lerp(1.4, 3.6, rng());
    ctx.beginPath();
    ctx.moveTo(x, yBase);
    ctx.quadraticCurveTo(x + bend * 0.35, yBase - h * 0.6, x + bend, yBase - h);
    ctx.stroke();
    if (rim && rng() > 0.55) {
      ctx.strokeStyle = rgba(rim, rimAlpha * lerp(0.5, 1, rng()));
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x, yBase - 2);
      ctx.quadraticCurveTo(x + bend * 0.35 + 1.5, yBase - h * 0.6, x + bend + 1.5, yBase - h);
      ctx.stroke();
    }
  }
  ctx.restore();
}

/** Leafy mid-ground canopy band (bumpy tree crowns + trunks). */
function drawCanopy(
  ctx: Ctx, x0: number, x1: number, yBase: number, hMin: number, hMax: number, seed: number,
  color: string, rim?: string, rimAlpha = 0.3, alpha = 1, litX?: number, litR?: number, litColor?: string,
): void {
  const rng = makeRng(seed);
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  const n = Math.max(6, Math.round((x1 - x0) / 76));
  for (let i = 0; i < n; i++) {
    const cx = lerp(x0, x1, (i + rng() * 0.8) / n);
    const h = lerp(hMin, hMax, Math.pow(rng(), 0.8));
    const cy = yBase - h * 0.55;
    // trunk
    if (rng() > 0.35) {
      ctx.fillStyle = color;
      ctx.fillRect(cx - lerp(3, 7, rng()), cy + h * 0.2, lerp(6, 14, rng()), yBase - cy);
    }
    // crown blobs
    for (let k = 0; k < 6; k++) {
      const bx = cx + (rng() - 0.5) * h * 1.3;
      const by = cy + (rng() - 0.5) * h * 0.6;
      const r = h * lerp(0.24, 0.5, rng());
      ctx.beginPath();
      ctx.ellipse(bx, by, r * 1.25, r * 0.85, rng() * 0.6, 0, TAU);
      ctx.fill();
    }
  }
  if (rim) {
    // rim light speckle on crown tops
    for (let i = 0; i < Math.round(n * 4); i++) {
      const x = lerp(x0, x1, rng());
      const h = lerp(hMin, hMax, Math.pow(rng(), 0.8));
      const y = yBase - h * 0.9 - rng() * 20;
      let a = rimAlpha * lerp(0.25, 0.8, rng());
      let col = rim;
      if (litX !== undefined && litR) {
        const d = Math.abs(x - litX) / litR;
        if (d < 1) {
          col = litColor ?? '#ffcf8a';
          a = Math.min(0.95, a * (1 + (1 - d) * 2.4));
        }
      }
      softEllipse(ctx, x, y, lerp(14, 46, rng()), lerp(5, 14, rng()), col, a, 'screen');
    }
  }
  ctx.restore();
}

/* ============================================================================
 * 5. T-Rex (original design, side profile facing left, local box 1300×740)
 * ========================================================================== */

const TREX_BODY =
  'M 34 286 C 44 252 78 230 120 220 C 150 212 176 204 198 192 C 216 176 234 152 262 138 C 292 122 334 114 372 122 C 408 130 438 150 464 174 C 496 200 530 216 570 228 C 620 242 676 252 732 260 C 794 268 852 282 902 304 C 940 320 970 344 992 368 C 1044 350 1108 322 1162 280 C 1200 250 1234 214 1268 172 C 1248 224 1216 274 1174 316 C 1130 360 1072 400 1012 426 C 964 448 918 460 880 466 C 836 484 786 496 734 500 C 682 504 632 494 590 474 C 548 454 510 426 480 394 C 450 362 428 328 412 296 C 398 268 390 242 386 220 C 360 222 340 232 322 244 C 296 260 260 272 218 280 C 170 290 100 292 34 286 Z';
const TREX_JAW =
  'M 336 246 C 330 296 306 344 264 380 C 226 412 178 428 132 428 C 94 426 64 412 50 388 C 42 372 50 356 68 350 C 92 342 122 352 150 362 C 186 374 226 370 262 348 C 292 330 316 300 328 268 Z';
const TREX_MOUTH =
  'M 40 286 C 100 294 170 296 230 284 C 278 274 314 254 336 244 L 332 264 C 316 296 290 326 256 350 C 216 378 168 388 126 382 C 92 376 58 352 40 320 Z';
const TREX_TONGUE =
  'M 110 342 C 160 320 224 302 286 300 C 312 300 326 314 318 330 C 292 356 232 374 168 374 C 138 372 112 358 110 342 Z';
const TREX_NEAR_LEG =
  'M 800 330 C 732 326 664 352 620 406 C 584 450 566 506 578 554 C 588 590 616 614 652 626 L 626 654 C 602 668 568 680 538 686 C 518 690 506 682 514 670 C 528 656 556 644 584 634 L 600 614 L 576 602 C 534 582 504 538 498 484 C 490 416 532 344 612 310 C 676 282 752 282 808 300 Z';
const TREX_FAR_LEG =
  'M 742 336 C 680 340 620 368 584 418 C 550 464 534 514 546 558 C 556 594 586 618 622 630 L 604 650 C 580 664 552 674 522 678 C 502 682 492 674 500 662 C 514 648 542 638 566 626 L 574 610 L 546 594 C 506 568 478 520 476 466 C 474 400 520 340 598 314 C 654 294 708 296 752 312 Z';
const TREX_ARM =
  'M 470 350 C 448 360 428 380 416 404 C 408 418 398 432 388 444 L 372 456 L 360 470 L 378 474 L 390 462 L 406 458 L 416 468 L 432 452 L 424 434 C 432 416 444 396 460 382 Z';
// [x, back-surface y, base half-width, height] — rooted along the actual neck/back/tail contour.
const TREX_SPINES: Array<[number, number, number, number]> = [
  [478, 190, 16, 26], [520, 211, 16, 28], [562, 225, 16, 28], [604, 238, 16, 30], [646, 247, 16, 30],
  [688, 254, 16, 30], [730, 259, 16, 30], [772, 265, 16, 30], [814, 273, 15, 28], [856, 285, 15, 28],
  [898, 302, 14, 26], [940, 322, 14, 26], [982, 356, 13, 24], [1024, 356, 12, 22], [1066, 340, 12, 20],
  [1108, 322, 11, 18], [1150, 292, 10, 16], [1194, 254, 9, 14],
];

interface TRexOpts {
  x: number; y: number; s: number; flip?: boolean;
  top?: string; mid?: string; belly?: string; rimCold?: string; rimWarm?: string; eye?: string;
  alpha?: number; mist?: number;
}

/** Big T-Rex silhouette with rim light, glowing eye, teeth, wet highlights. Origin = local (0,0) at box top-left. */
function drawTRex(ctx: Ctx, o: TRexOpts): void {
  const top = o.top ?? '#20271f';
  const mid = o.mid ?? '#141a15';
  const belly = o.belly ?? '#2a2a20';
  const cold = o.rimCold ?? '#b8d4dd';
  const warm = o.rimWarm ?? '#ffb060';
  const eye = o.eye ?? '#ffb43a';
  const rng = makeRng(771);
  ctx.save();
  ctx.translate(o.x + (o.flip ? 1300 * o.s : 0), o.y);
  ctx.scale(o.flip ? -o.s : o.s, o.s);
  ctx.globalAlpha = o.alpha ?? 1;

  // dorsal ridge (subtle organic spines, blended into the back)
  ctx.fillStyle = mixHex(mid, '#000000', 0.22);
  for (const [sx, sy, sw, sh] of TREX_SPINES) {
    const sw2 = sw * 0.78;
    const sh2 = sh * 0.62;
    const by = sy + 8;
    ctx.beginPath();
    ctx.moveTo(sx - sw2, by + sh2 * 0.5);
    ctx.quadraticCurveTo(sx - sw2 * 0.25, by + sh2 * 0.05, sx + sw2 * 0.1, by - sh2);
    ctx.quadraticCurveTo(sx + sw2 * 0.55, by - sh2 * 0.25, sx + sw2, by + sh2 * 0.62);
    ctx.closePath();
    ctx.fill();
  }

  // far leg
  ctx.fillStyle = mixHex(mid, '#000000', 0.48);
  ctx.fill(new Path2D(TREX_FAR_LEG));
  // far-leg warm & cold rim (subtle)
  ctx.save();
  ctx.strokeStyle = rgba(warm, 0.2);
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  ctx.stroke(new Path2D('M 584 418 C 550 464 534 514 546 558 C 556 594 586 618 622 630'));
  ctx.restore();

  // mouth cavity (deep shadow, restrained wet red)
  ctx.save();
  ctx.fillStyle = lin(ctx, 60, 280, 300, 380, [[0, '#090404'], [0.5, '#150707'], [1, '#260c0b']]);
  ctx.fill(new Path2D(TREX_MOUTH));
  ctx.restore();
  // tongue (raised with the jaw)
  ctx.save();
  ctx.translate(0, -14);
  ctx.fillStyle = lin(ctx, 120, 300, 300, 370, [[0, '#2a0d0c'], [0.5, '#431513'], [1, '#1e0908']]);
  ctx.fill(new Path2D(TREX_TONGUE));
  // wet tongue highlight
  softEllipse(ctx, 230, 330, 70, 8, '#a04c3e', 0.13, 'screen');
  softEllipse(ctx, 180, 352, 56, 7, '#7a2e24', 0.14, 'screen');
  ctx.restore();

  // lower jaw (raised slightly for a more natural gape)
  ctx.save();
  ctx.translate(0, -16);
  const jawG = lin(ctx, 60, 250, 300, 430, [[0, top], [0.45, mid], [1, belly]]);
  ctx.fillStyle = jawG;
  ctx.fill(new Path2D(TREX_JAW));
  // soft warm underlight on lower jaw (restrained)
  ctx.save();
  ctx.strokeStyle = rgba(warm, 0.16);
  ctx.lineWidth = 14;
  ctx.lineCap = 'round';
  ctx.shadowColor = rgba(warm, 0.6);
  ctx.shadowBlur = 14;
  ctx.stroke(new Path2D('M 66 384 C 92 414 128 424 168 425 C 214 424 256 404 292 366 C 312 344 326 314 332 288'));
  ctx.restore();
  ctx.save();
  ctx.strokeStyle = rgba(warm, 0.42);
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  ctx.shadowColor = rgba(warm, 0.55);
  ctx.shadowBlur = 8;
  ctx.stroke(new Path2D('M 70 384 C 94 410 128 422 166 423 C 206 422 244 406 276 376'));
  ctx.restore();
  // cold kiss on jaw front
  ctx.save();
  ctx.strokeStyle = rgba(cold, 0.3);
  ctx.lineWidth = 2.4;
  ctx.lineCap = 'round';
  ctx.stroke(new Path2D('M 54 374 C 62 392 80 404 102 412'));
  ctx.restore();
  // jaw skin folds
  ctx.strokeStyle = rgba('#000000', 0.42);
  ctx.lineWidth = 3;
  for (let i = 0; i < 5; i++) {
    const x = 110 + i * 34;
    ctx.beginPath();
    ctx.moveTo(x, 386 + i * 6);
    ctx.quadraticCurveTo(x + 10, 402 + i * 4, x + 26, 408 + i * 3);
    ctx.stroke();
  }
  // wet sheen on the jawline
  softEllipse(ctx, 150, 414, 80, 8, cold, 0.14, 'screen');
  ctx.restore();

  // teeth: upper (hanging) and lower (rising)
  const tooth = (x: number, y: number, w: number, h: number, dir: number): void => {
    ctx.beginPath();
    ctx.moveTo(x - w, y);
    ctx.quadraticCurveTo(x - w * 0.4 + dir * h * 0.14, y + dir * h * 0.55, x + dir * h * 0.1, y + dir * h);
    ctx.quadraticCurveTo(x + w * 0.5 + dir * h * 0.14, y + dir * h * 0.5, x + w, y);
    ctx.closePath();
    ctx.fillStyle = lin(ctx, x, Math.min(y, y + dir * h), x, Math.max(y, y + dir * h), [[0, '#a89a76'], [0.55, '#7f7050'], [1, '#c2b48e']]);
    ctx.fill();
    ctx.strokeStyle = rgba('#1a120c', 0.58);
    ctx.lineWidth = 1.7;
    ctx.stroke();
    // wet glint
    ctx.strokeStyle = rgba('#fff7dd', 0.28);
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(x - w * 0.3, y + dir * h * 0.25);
    ctx.lineTo(x + dir * h * 0.03, y + dir * h * 0.72);
    ctx.stroke();
    softEllipse(ctx, x + dir * h * 0.08, y + dir * h * 0.9, 5, 6, '#fff7dd', 0.12, 'screen');
  };
  const upperTeeth: Array<[number, number, number, number]> = [
    [74, 286, 7, 24], [110, 288, 6, 15], [146, 288, 8, 24], [184, 285, 9, 36], [222, 281, 7, 19],
    [258, 273, 9, 32], [294, 261, 8, 38], [326, 246, 6, 16],
  ];
  const lowerTeeth: Array<[number, number, number, number]> = [
    [98, 348, 6, 20], [132, 356, 7, 24], [168, 360, 7, 20], [204, 360, 9, 30], [240, 352, 8, 22],
    [274, 336, 8, 26], [304, 310, 7, 22], [326, 278, 6, 16],
  ];
  ctx.save();
  ctx.translate(0, -16);
  for (const [x, y, w, h] of lowerTeeth) tooth(x, y, w, h, -1);
  ctx.restore();
  for (const [x, y, w, h] of upperTeeth) tooth(x, y, w, h, 1);
  // dark gum / lip lines to bed the teeth into the jaws
  ctx.save();
  ctx.lineCap = 'round';
  ctx.strokeStyle = rgba('#0c0806', 0.92);
  ctx.lineWidth = 9;
  ctx.stroke(new Path2D('M 44 288 C 104 296 172 298 230 286 C 278 276 314 256 338 246'));
  ctx.strokeStyle = rgba(warm, 0.22);
  ctx.lineWidth = 2;
  ctx.stroke(new Path2D('M 56 290 C 108 298 170 299 226 288'));
  ctx.save();
  ctx.translate(0, -16);
  ctx.strokeStyle = rgba('#0c0806', 0.9);
  ctx.lineWidth = 8;
  ctx.stroke(new Path2D('M 92 346 C 138 358 190 364 240 354 C 278 344 308 320 326 290'));
  ctx.restore();
  ctx.restore();

  // main body
  ctx.save();
  const bodyG = lin(ctx, 80, 90, 420, 620, [[0, top], [0.36, mid], [0.72, mixHex(mid, belly, 0.55)], [1, belly]]);
  ctx.fillStyle = bodyG;
  const bodyP = new Path2D(TREX_BODY);
  ctx.fill(bodyP);
  // body shading patches (muscle, wet sheen)
  ctx.save();
  ctx.clip(bodyP);
  // dorsal dark band
  ctx.fillStyle = rgba('#070b09', 0.55);
  ctx.beginPath();
  ctx.moveTo(360, 120);
  ctx.bezierCurveTo(520, 150, 700, 190, 900, 250);
  ctx.bezierCurveTo(1060, 300, 1180, 280, 1268, 172);
  ctx.lineTo(1268, 260);
  ctx.bezierCurveTo(1100, 360, 900, 360, 700, 300);
  ctx.bezierCurveTo(560, 260, 430, 210, 360, 180);
  ctx.closePath();
  ctx.fill();
  // belly warm bounce
  softEllipse(ctx, 690, 470, 260, 90, warm, 0.14, 'screen');
  softEllipse(ctx, 430, 410, 160, 80, warm, 0.13, 'screen');
  softEllipse(ctx, 250, 360, 170, 70, warm, 0.1, 'screen');
  // cool top sheen
  softEllipse(ctx, 560, 170, 280, 60, cold, 0.11, 'screen');
  softEllipse(ctx, 870, 240, 200, 46, cold, 0.1, 'screen');
  // scale / skin strokes along flank
  ctx.lineCap = 'round';
  for (let i = 0; i < 120; i++) {
    const x = lerp(420, 900, rng());
    const y = lerp(230, 480, rng());
    const len = lerp(10, 34, rng());
    const a = 0.5 + rng() * 0.8;
    ctx.strokeStyle = rng() > 0.45 ? rgba('#000000', 0.28 * a) : rgba('#7a8a6a', 0.12 * a);
    ctx.lineWidth = lerp(1.4, 3.4, rng());
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + len * 0.5, y + lerp(-6, 8, rng()), x + len, y + lerp(-8, 12, rng()));
    ctx.stroke();
  }
  // rib / neck folds
  ctx.strokeStyle = rgba('#000000', 0.38);
  for (let i = 0; i < 6; i++) {
    ctx.lineWidth = lerp(3, 6, rng());
    ctx.beginPath();
    const x = 468 + i * 44;
    ctx.moveTo(x, 250);
    ctx.quadraticCurveTo(x + 26, 320, x - 4 + i * 4, 400 + i * 10);
    ctx.stroke();
  }
  for (let i = 0; i < 5; i++) {
    ctx.lineWidth = 3;
    ctx.beginPath();
    const x = 530 + i * 60;
    ctx.moveTo(x, 230);
    ctx.quadraticCurveTo(x + 16, 280, x + 6, 330);
    ctx.stroke();
  }
  // scars
  ctx.strokeStyle = rgba('#a98f74', 0.32);
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(600, 330);
  ctx.lineTo(640, 372);
  ctx.moveTo(632, 322);
  ctx.lineTo(602, 376);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(752, 402);
  ctx.lineTo(786, 440);
  ctx.moveTo(780, 396);
  ctx.lineTo(750, 444);
  ctx.stroke();
  // wet streaks (vertical sheen)
  for (let i = 0; i < 16; i++) {
    const x = lerp(420, 980, rng());
    const y = lerp(240, 430, rng());
    ctx.strokeStyle = rgba(cold, lerp(0.06, 0.2, rng()));
    ctx.lineWidth = lerp(2, 5, rng());
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + 6, y + 26, x + 2, y + 54);
    ctx.stroke();
  }
  ctx.restore();
  ctx.restore();

  // near leg
  ctx.save();
  const legG = lin(ctx, 520, 330, 760, 660, [[0, mid], [0.5, '#121813'], [1, '#070b08']]);
  ctx.fillStyle = legG;
  ctx.fill(new Path2D(TREX_NEAR_LEG));
  // leg rim: restrained cold front edge + warm under-edge
  ctx.strokeStyle = rgba(cold, 0.34);
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(612, 402);
  ctx.bezierCurveTo(578, 448, 562, 504, 578, 554);
  ctx.stroke();
  ctx.strokeStyle = rgba(warm, 0.26);
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(504, 480);
  ctx.bezierCurveTo(508, 530, 538, 572, 580, 598);
  ctx.stroke();
  // toes / claws
  const claw = (x: number, y: number, len: number, ang: number, col: string): void => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(ang);
    ctx.beginPath();
    ctx.moveTo(0, -8);
    ctx.quadraticCurveTo(len * 0.55, -16, len, -2);
    ctx.quadraticCurveTo(len * 0.5, 8, 0, 8);
    ctx.closePath();
    ctx.fillStyle = col;
    ctx.fill();
    ctx.strokeStyle = rgba('#080b09', 0.8);
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.strokeStyle = rgba(cold, 0.32);
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(6, -5);
    ctx.quadraticCurveTo(len * 0.55, -11, len - 6, -2);
    ctx.stroke();
    ctx.restore();
  };
  claw(522, 678, 46, 3.28, '#2a2e24');
  claw(566, 686, 42, 3.06, '#242921');
  claw(612, 692, 36, 2.78, '#2a2e24');
  // wet sheen on thigh
  softEllipse(ctx, 660, 430, 60, 90, cold, 0.08, 'screen');
  ctx.restore();

  // tiny arm + claws
  ctx.save();
  ctx.fillStyle = mid;
  ctx.fill(new Path2D(TREX_ARM));
  ctx.strokeStyle = rgba(warm, 0.34);
  ctx.lineWidth = 2.6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(390, 444);
  ctx.lineTo(378, 458);
  ctx.lineTo(364, 468);
  ctx.stroke();
  ctx.strokeStyle = rgba(cold, 0.26);
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(444, 368);
  ctx.quadraticCurveTo(424, 386, 412, 406);
  ctx.stroke();
  ctx.restore();

  // ---- head details ----
  // brow ridge mass
  ctx.save();
  ctx.fillStyle = rgba('#0a0e0b', 0.55);
  ctx.beginPath();
  ctx.moveTo(204, 196);
  ctx.bezierCurveTo(224, 160, 262, 138, 302, 134);
  ctx.bezierCurveTo(332, 132, 356, 142, 372, 156);
  ctx.bezierCurveTo(350, 160, 324, 168, 298, 182);
  ctx.bezierCurveTo(266, 198, 236, 208, 212, 214);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  // cheek / jaw muscle shadow
  softEllipse(ctx, 268, 228, 62, 32, '#060908', 0.5, 'source-over');
  // nostril
  ctx.save();
  ctx.fillStyle = '#070a08';
  ctx.beginPath();
  ctx.ellipse(74, 252, 11, 7, 0.35, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = rgba(cold, 0.4);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(74, 250, 14, Math.PI * 1.05, Math.PI * 1.9);
  ctx.stroke();
  ctx.restore();
  // eye socket + glowing eye
  ctx.save();
  ctx.fillStyle = rgba('#070907', 0.9);
  ctx.beginPath();
  ctx.ellipse(246, 196, 30, 20, 0.16, 0, TAU);
  ctx.fill();
  // heavy brow shadow
  ctx.fillStyle = rgba('#0a0d0a', 0.95);
  ctx.beginPath();
  ctx.moveTo(210, 184);
  ctx.quadraticCurveTo(242, 158, 286, 166);
  ctx.quadraticCurveTo(302, 172, 310, 186);
  ctx.quadraticCurveTo(272, 178, 242, 190);
  ctx.quadraticCurveTo(224, 198, 208, 206);
  ctx.closePath();
  ctx.fill();
  // iris
  ctx.save();
  ctx.shadowColor = rgba(eye, 0.95);
  ctx.shadowBlur = 26;
  const irisG = rad(ctx, 248, 196, 2, 14, [[0, '#fff1b8'], [0.32, eye], [0.8, '#d97a1e'], [1, '#7a3e0c']]);
  ctx.fillStyle = irisG;
  ctx.beginPath();
  ctx.ellipse(248, 196, 13.2, 10.6, 0.18, 0, TAU);
  ctx.fill();
  ctx.restore();
  // slit pupil
  ctx.fillStyle = '#0a0705';
  ctx.beginPath();
  ctx.ellipse(249, 196, 3.6, 10, 0.18, 0, TAU);
  ctx.fill();
  // catchlight
  ctx.fillStyle = rgba('#fff8e2', 0.95);
  ctx.beginPath();
  ctx.ellipse(243.5, 191, 3.2, 2.5, -0.3, 0, TAU);
  ctx.fill();
  // eye rim / lids
  ctx.strokeStyle = '#060806';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.ellipse(246, 196, 22, 15.5, 0.18, Math.PI * 1.04, Math.PI * 1.96);
  ctx.stroke();
  ctx.strokeStyle = rgba(warm, 0.55);
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.ellipse(246, 198, 22, 15.5, 0.18, 0.15, Math.PI * 0.92);
  ctx.stroke();
  // eye glow bloom
  glow(ctx, 248, 196, 60, eye, 0.27, 'screen');
  glow(ctx, 248, 196, 22, '#fff2c0', 0.24, 'screen');
  ctx.restore();

  // ---- rim lights: broken, restrained cinematic edge light ----
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  // cold top rim: soft sheen first, then a broken edge
  const rimColdPath = new Path2D('M 40 274 C 46 250 78 230 120 220 C 150 212 176 204 198 192 C 216 176 234 152 262 138 C 292 122 334 114 372 122 C 408 130 438 150 464 174 C 496 200 530 216 570 228 C 620 242 676 252 732 260 C 794 268 852 282 902 304');
  // broad soft sheen — mostly on the head; neck & back recede into the storm
  ctx.strokeStyle = rgba(cold, 0.055);
  ctx.lineWidth = 22;
  ctx.shadowColor = rgba(cold, 0.4);
  ctx.shadowBlur = 14;
  ctx.stroke(rimColdPath);
  ctx.strokeStyle = rgba(cold, 0.13);
  ctx.lineWidth = 22;
  ctx.shadowColor = rgba(cold, 0.55);
  ctx.shadowBlur = 16;
  ctx.stroke(new Path2D('M 40 274 C 46 250 78 230 120 220 C 150 212 176 204 198 192 C 216 176 234 152 262 138 C 292 122 334 114 372 122 C 408 130 438 150 464 174'));
  // broken mid rim segments (head first, then one short neck touch)
  ctx.shadowBlur = 7;
  ctx.strokeStyle = rgba(cold, 0.3);
  ctx.lineWidth = 3.2;
  for (const seg of [
    'M 42 270 C 52 246 82 230 122 220',
    'M 160 208 C 176 200 190 192 202 186',
    'M 214 174 C 236 148 262 134 292 128',
    'M 330 118 C 366 114 402 128 434 150',
    'M 504 206 C 524 218 546 224 568 230',
  ]) {
    ctx.stroke(new Path2D(seg));
  }
  // crisp rim accents on brow, crown and snout ridge
  ctx.strokeStyle = rgba('#eaf7fb', 0.62);
  ctx.lineWidth = 1.7;
  ctx.shadowColor = rgba('#eaf7fb', 0.6);
  ctx.shadowBlur = 4;
  for (const seg of [
    'M 46 266 C 56 246 82 232 118 222',
    'M 224 164 C 244 142 266 130 294 126',
    'M 338 116 C 370 114 398 124 422 140',
  ]) {
    ctx.stroke(new Path2D(seg));
  }
  // cold rim along tail top (soft, broken, low-key)
  ctx.strokeStyle = rgba(cold, 0.17);
  ctx.lineWidth = 2.6;
  ctx.shadowColor = rgba(cold, 0.45);
  ctx.shadowBlur = 6;
  ctx.stroke(new Path2D('M 1040 352 C 1076 340 1112 320 1148 296'));
  ctx.strokeStyle = rgba('#eaf7fb', 0.2);
  ctx.lineWidth = 1.4;
  ctx.shadowBlur = 2;
  ctx.stroke(new Path2D('M 1180 274 C 1210 248 1238 216 1260 184'));
  // warm underlight along jaw — soft, then a short break of real light
  const rimWarmPath = new Path2D('M 70 368 C 94 396 128 408 166 410 C 208 410 246 394 278 364 C 300 342 316 312 326 284');
  ctx.strokeStyle = rgba(warm, 0.1);
  ctx.lineWidth = 16;
  ctx.shadowColor = rgba(warm, 0.5);
  ctx.shadowBlur = 14;
  ctx.stroke(rimWarmPath);
  ctx.strokeStyle = rgba(warm, 0.26);
  ctx.lineWidth = 2.8;
  ctx.shadowBlur = 6;
  ctx.stroke(new Path2D('M 76 366 C 98 390 124 402 152 406'));
  ctx.strokeStyle = rgba(warm, 0.18);
  ctx.lineWidth = 2.3;
  ctx.stroke(new Path2D('M 250 384 C 278 366 300 340 312 312'));
  ctx.strokeStyle = rgba('#ffe6b8', 0.26);
  ctx.lineWidth = 1.3;
  ctx.shadowBlur = 2;
  ctx.stroke(new Path2D('M 82 364 C 100 384 120 396 144 402'));
  // faint warm throat / belly rim
  ctx.strokeStyle = rgba(warm, 0.16);
  ctx.lineWidth = 2.8;
  ctx.shadowColor = rgba(warm, 0.4);
  ctx.shadowBlur = 7;
  ctx.stroke(new Path2D('M 392 232 C 396 258 408 286 424 310 C 442 338 464 366 490 390'));
  // warm rim on near leg under-edge (short accent)
  ctx.strokeStyle = rgba(warm, 0.18);
  ctx.lineWidth = 2.4;
  ctx.shadowBlur = 5;
  ctx.beginPath();
  ctx.moveTo(584, 634);
  ctx.quadraticCurveTo(548, 656, 520, 668);
  ctx.stroke();
  // cold rim on near leg front / foot (short accent)
  ctx.strokeStyle = rgba(cold, 0.24);
  ctx.lineWidth = 2.3;
  ctx.shadowColor = rgba(cold, 0.45);
  ctx.shadowBlur = 5;
  ctx.beginPath();
  ctx.moveTo(616, 412);
  ctx.bezierCurveTo(590, 448, 574, 494, 578, 540);
  ctx.stroke();
  ctx.restore();

  // rain droplets across head / back (condensation highlights)
  ctx.save();
  for (let i = 0; i < 26; i++) {
    const x = lerp(80, 900, rng());
    const y = lerp(260, 470, rng());
    softEllipse(ctx, x, y, lerp(1.5, 3.4, rng()), lerp(3, 8, rng()), cold, lerp(0.1, 0.3, rng()), 'screen');
  }
  ctx.restore();

  ctx.restore();
}

/* ============================================================================
 * 6. Raptor (original design, side profile facing left, local box 680×350)
 * ========================================================================== */

const RAPTOR_BODY =
  'M 22 122 C 32 110 48 102 66 98 C 82 94 98 92 112 86 C 126 78 142 72 160 72 C 178 72 194 82 208 92 C 220 102 236 108 258 110 C 286 112 312 100 342 98 C 372 96 400 100 428 108 C 452 114 474 104 502 88 C 536 70 578 46 632 18 C 594 62 552 104 506 134 C 488 148 468 158 444 160 C 418 162 392 172 364 182 C 334 194 304 200 280 198 C 262 196 248 184 236 170 C 226 160 216 152 204 148 C 190 158 168 168 144 174 C 122 180 98 180 84 172 C 74 166 76 154 88 148 C 102 142 122 144 144 148 C 162 150 182 150 198 146 C 210 144 220 140 228 134 C 204 128 178 128 152 130 C 120 132 84 134 54 130 C 40 128 28 126 22 122 Z';
const RAPTOR_JAW = 'M 92 150 C 112 150 140 154 168 160 C 186 164 202 164 214 160 L 210 176 C 190 184 164 186 140 184 C 120 182 100 174 90 164 Z';
const RAPTOR_FAR_LEG = 'M 424 152 C 448 148 470 160 480 184 C 488 204 484 228 470 246 L 486 268 L 468 280 L 496 300 L 470 306 L 448 286 L 462 266 L 446 252 C 450 230 442 204 420 190 Z';
const RAPTOR_NEAR_LEG = 'M 412 146 C 438 146 462 164 468 192 C 474 218 464 242 444 258 L 452 286 L 482 298 L 478 314 L 438 314 L 428 288 L 402 292 L 372 310 L 350 308 L 358 292 L 398 276 L 394 260 C 372 242 362 218 368 194 C 374 168 390 148 412 146 Z';
const RAPTOR_ARM = 'M 278 186 C 292 194 306 206 314 222 L 326 226 L 334 240 L 322 242 L 320 232 L 308 228 L 296 238 L 286 230 L 294 218 C 282 208 272 198 266 190 Z';

interface RaptorOpts {
  x: number; y: number; s: number; flip?: boolean; rot?: number;
  top?: string; mid?: string; rim?: string; warm?: string; eye?: string; alpha?: number;
}

/** Raptor, side profile facing left. Origin at local top-left (box 680×350). */
function drawRaptor(ctx: Ctx, o: RaptorOpts): void {
  const top = o.top ?? '#1e241c';
  const mid = o.mid ?? '#121813';
  const rim = o.rim ?? '#a9c6cc';
  const warm = o.warm ?? '#ff9a4a';
  const eye = o.eye ?? '#ffc24a';
  const rng = makeRng(337);
  ctx.save();
  ctx.translate(o.x + (o.flip ? 680 * o.s : 0), o.y);
  ctx.scale(o.flip ? -o.s : o.s, o.s);
  if (o.rot) ctx.rotate(o.rot);
  ctx.globalAlpha = o.alpha ?? 1;
  ctx.translate(-20, 0);

  // far leg (lifted, sickle claw)
  ctx.fillStyle = mixHex(mid, '#000000', 0.35);
  ctx.fill(new Path2D(RAPTOR_FAR_LEG));
  // sickle claw
  ctx.beginPath();
  ctx.moveTo(486, 268);
  ctx.quadraticCurveTo(512, 278, 512, 302);
  ctx.quadraticCurveTo(494, 288, 476, 280);
  ctx.closePath();
  ctx.fill();

  // body
  const bodyP = new Path2D(RAPTOR_BODY);
  ctx.fillStyle = lin(ctx, 40, 60, 420, 220, [[0, top], [0.45, mid], [1, mixHex(mid, '#000000', 0.35)]]);
  ctx.fill(bodyP);
  ctx.save();
  ctx.clip(bodyP);
  // dorsal bands
  ctx.strokeStyle = rgba('#060908', 0.55);
  ctx.lineWidth = 11;
  for (let i = 0; i < 7; i++) {
    const x = 296 + i * 34;
    ctx.beginPath();
    ctx.moveTo(x, 92 + i * 5);
    ctx.quadraticCurveTo(x + 10, 130, x - 6, 168 + i * 8);
    ctx.stroke();
  }
  // warm underlight (restrained)
  softEllipse(ctx, 300, 190, 150, 50, warm, 0.1, 'screen');
  softEllipse(ctx, 420, 140, 110, 40, warm, 0.06, 'screen');
  // cold back sheen
  softEllipse(ctx, 330, 100, 130, 30, rim, 0.1, 'screen');
  // skin strokes
  for (let i = 0; i < 40; i++) {
    const x = lerp(250, 520, rng());
    const y = lerp(110, 180, rng());
    ctx.strokeStyle = rng() > 0.5 ? rgba('#000000', 0.3) : rgba('#6f8468', 0.16);
    ctx.lineWidth = lerp(1.2, 2.6, rng());
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + lerp(6, 16, rng()), y + lerp(-4, 6, rng()));
    ctx.stroke();
  }
  ctx.restore();

  // near leg
  ctx.fillStyle = lin(ctx, 350, 140, 500, 320, [[0, top], [0.5, mid], [1, '#0a0e0b']]);
  ctx.fill(new Path2D(RAPTOR_NEAR_LEG));
  // leg rim (subtle)
  ctx.strokeStyle = rgba(rim, 0.34);
  ctx.lineWidth = 2.6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(392, 154);
  ctx.bezierCurveTo(368, 182, 362, 218, 384, 248);
  ctx.stroke();
  ctx.strokeStyle = rgba(warm, 0.26);
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(470, 230);
  ctx.quadraticCurveTo(474, 260, 452, 290);
  ctx.stroke();
  // toe claws
  ctx.fillStyle = '#242a22';
  const rclaw = (x: number, y: number, l: number, a: number): void => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(a);
    ctx.beginPath();
    ctx.moveTo(0, -5);
    ctx.quadraticCurveTo(l * 0.6, -9, l, -1);
    ctx.quadraticCurveTo(l * 0.5, 6, 0, 5);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = rgba(rim, 0.28);
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(4, -3);
    ctx.quadraticCurveTo(l * 0.55, -6, l - 4, -1);
    ctx.stroke();
    ctx.restore();
  };
  rclaw(362, 306, 28, 3.26);
  rclaw(398, 302, 26, 3.12);
  rclaw(440, 308, 22, 2.9);

  // arm + claws
  ctx.fillStyle = mid;
  ctx.fill(new Path2D(RAPTOR_ARM));
  ctx.strokeStyle = rgba(warm, 0.34);
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(326, 226);
  ctx.lineTo(318, 238);
  ctx.moveTo(318, 232);
  ctx.lineTo(310, 242);
  ctx.stroke();

  // lower jaw + teeth
  ctx.fillStyle = lin(ctx, 90, 148, 210, 184, [[0, mid], [1, '#0c100d']]);
  ctx.fill(new Path2D(RAPTOR_JAW));
  ctx.fillStyle = '#a89a78';
  for (const [x, y, h] of [[100, 158, 12], [126, 164, 14], [152, 168, 13], [178, 170, 12], [200, 168, 10]] as Array<[number, number, number]>) {
    ctx.beginPath();
    ctx.moveTo(x - 5, y);
    ctx.lineTo(x + 5, y);
    ctx.lineTo(x, y - h);
    ctx.closePath();
    ctx.fill();
  }
  for (const [x, y, h] of [[62, 130, 13], [86, 134, 15], [112, 136, 14], [138, 138, 13], [164, 138, 12], [190, 136, 10]] as Array<[number, number, number]>) {
    ctx.beginPath();
    ctx.moveTo(x - 5, y);
    ctx.lineTo(x + 5, y);
    ctx.lineTo(x + 1, y + h);
    ctx.closePath();
    ctx.fill();
  }

  // eye
  ctx.save();
  ctx.fillStyle = '#070a08';
  ctx.beginPath();
  ctx.ellipse(136, 92, 15, 9, 0.18, 0, TAU);
  ctx.fill();
  ctx.shadowColor = rgba(eye, 0.95);
  ctx.shadowBlur = 16;
  ctx.fillStyle = rad(ctx, 138, 92, 1, 9, [[0, '#fff3c4'], [0.4, eye], [1, '#b96918']]);
  ctx.beginPath();
  ctx.ellipse(138, 92, 8.4, 6.2, 0.16, 0, TAU);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#0a0705';
  ctx.beginPath();
  ctx.ellipse(139, 92, 2.4, 5.4, 0.16, 0, TAU);
  ctx.fill();
  ctx.fillStyle = rgba('#fff8e2', 0.95);
  ctx.beginPath();
  ctx.arc(135.6, 89, 1.8, 0, TAU);
  ctx.fill();
  glow(ctx, 138, 92, 34, eye, 0.26, 'screen');
  ctx.restore();
  // brow ridge
  ctx.strokeStyle = rgba('#080b08', 0.9);
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(116, 84);
  ctx.quadraticCurveTo(134, 74, 158, 82);
  ctx.stroke();

  // rim lights (broken, restrained)
  ctx.save();
  ctx.lineCap = 'round';
  const rBody = new Path2D('M 40 110 C 52 100 72 94 92 90 C 106 85 118 78 132 72 C 144 68 158 66 172 68 C 190 70 204 82 220 94 C 236 106 258 110 284 110 C 314 106 344 96 376 96 C 414 96 446 108 476 106 C 502 106 530 88 562 68 C 592 48 618 30 636 16');
  ctx.strokeStyle = rgba(rim, 0.08);
  ctx.lineWidth = 17;
  ctx.shadowColor = rgba(rim, 0.42);
  ctx.shadowBlur = 10;
  ctx.stroke(rBody);
  ctx.strokeStyle = rgba(rim, 0.2);
  ctx.lineWidth = 2.2;
  ctx.shadowBlur = 4;
  for (const seg of [
    'M 42 108 C 56 98 74 94 94 88',
    'M 118 80 C 134 70 152 66 172 68',
    'M 212 88 C 232 102 254 110 282 110',
    'M 404 96 C 436 102 458 110 486 104',
    'M 542 82 C 574 58 602 36 630 18',
  ]) {
    ctx.stroke(new Path2D(seg));
  }
  ctx.strokeStyle = rgba('#eaf7fb', 0.34);
  ctx.lineWidth = 1.3;
  ctx.shadowBlur = 3;
  for (const seg of ['M 124 78 C 138 70 154 66 170 67', 'M 330 98 C 360 94 392 96 420 100', 'M 556 72 C 584 52 610 32 632 16']) {
    ctx.stroke(new Path2D(seg));
  }
  // warm jaw line (subtle)
  ctx.strokeStyle = rgba(warm, 0.1);
  ctx.lineWidth = 11;
  ctx.shadowColor = rgba(warm, 0.42);
  ctx.shadowBlur = 7;
  ctx.stroke(new Path2D('M 88 172 C 112 176 134 174 154 168 C 178 160 198 150 212 142'));
  ctx.strokeStyle = rgba(warm, 0.2);
  ctx.lineWidth = 2;
  ctx.shadowBlur = 3;
  ctx.stroke(new Path2D('M 98 172 C 120 174 140 172 158 166'));
  ctx.restore();

  // wet highlights
  for (let i = 0; i < 12; i++) {
    softEllipse(ctx, lerp(120, 520, rng()), lerp(90, 190, rng()), lerp(2, 4, rng()), lerp(4, 9, rng()), rim, lerp(0.08, 0.22, rng()), 'screen');
  }
  ctx.restore();
}

/* ============================================================================
 * 7. Brachiosaurus (distant silhouette)
 * ========================================================================== */

function drawBrachio(ctx: Ctx, x: number, y: number, s: number, color: string, rim?: string): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  ctx.fillStyle = color;
  // body + tail
  ctx.beginPath();
  ctx.moveTo(40, 360);
  ctx.bezierCurveTo(90, 300, 170, 270, 250, 270);
  ctx.bezierCurveTo(330, 268, 420, 290, 500, 310);
  ctx.bezierCurveTo(560, 324, 620, 322, 680, 300);
  ctx.lineTo(780, 260);
  ctx.lineTo(860, 240);
  ctx.lineTo(900, 250);
  ctx.lineTo(880, 270);
  ctx.lineTo(790, 300);
  ctx.bezierCurveTo(730, 330, 670, 360, 600, 380);
  ctx.bezierCurveTo(540, 396, 470, 404, 400, 400);
  ctx.bezierCurveTo(330, 396, 260, 386, 200, 370);
  ctx.closePath();
  ctx.fill();
  // neck & head
  ctx.beginPath();
  ctx.moveTo(110, 330);
  ctx.bezierCurveTo(96, 250, 120, 170, 186, 112);
  ctx.bezierCurveTo(230, 72, 290, 52, 342, 58);
  ctx.bezierCurveTo(374, 62, 396, 78, 404, 100);
  ctx.bezierCurveTo(410, 118, 400, 132, 380, 136);
  ctx.bezierCurveTo(356, 140, 330, 132, 308, 142);
  ctx.bezierCurveTo(270, 160, 242, 210, 232, 270);
  ctx.bezierCurveTo(224, 320, 224, 356, 232, 388);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(392, 86, 44, 26, 0.12, 0, TAU);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(432, 92, 24, 14, 0.28, 0, TAU);
  ctx.fill();
  // legs
  ctx.beginPath();
  ctx.moveTo(248, 380);
  ctx.lineTo(240, 500);
  ctx.lineTo(286, 500);
  ctx.lineTo(294, 386);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(480, 392);
  ctx.lineTo(474, 494);
  ctx.lineTo(520, 494);
  ctx.lineTo(522, 388);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(596, 374);
  ctx.lineTo(592, 466);
  ctx.lineTo(632, 466);
  ctx.lineTo(634, 368);
  ctx.closePath();
  ctx.fill();
  if (rim) {
    ctx.strokeStyle = rim;
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(112, 326);
    ctx.bezierCurveTo(98, 250, 122, 170, 188, 112);
    ctx.bezierCurveTo(232, 72, 292, 52, 342, 58);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(240, 270);
    ctx.bezierCurveTo(320, 268, 420, 290, 500, 310);
    ctx.bezierCurveTo(560, 324, 620, 322, 680, 300);
    ctx.stroke();
  }
  ctx.restore();
}

/* ============================================================================
 * 8. Jeep (original boxy 4×4 ranger truck, facing right by default)
 * ========================================================================== */

interface JeepOpts {
  x: number; y: number; s: number; flip?: boolean;
  body?: string; bodyHi?: string; rim?: string; warm?: string;
  lights?: boolean; beamLen?: number; beamAlpha?: number; mud?: number; alpha?: number;
}

function drawJeep(ctx: Ctx, o: JeepOpts): void {
  const body = o.body ?? '#4c5136';
  const bodyHi = o.bodyHi ?? '#7c7c52';
  const rim = o.rim ?? '#a9c6cc';
  const warm = o.warm ?? '#ffca80';
  const s = o.s;
  const lights = o.lights ?? true;
  const rng = makeRng(913);
  ctx.save();
  ctx.translate(o.x, o.y);
  ctx.scale(o.flip ? -s : s, s);
  ctx.globalAlpha = o.alpha ?? 1;
  // ground shadow
  softEllipse(ctx, 0, 4, 175, 26, '#000000', 0.72);

  // headlight beams (drawn behind car body, in front of ground)
  if (lights) {
    const len = o.beamLen ?? 460;
    const alpha = o.beamAlpha ?? 0.6;
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const bg = lin(ctx, 146, -74, 146 + len, -74 + len * 0.2, [
      [0, rgba(warm, 0.62 * alpha)], [0.35, rgba(warm, 0.26 * alpha)], [1, rgba(warm, 0)],
    ]);
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.moveTo(144, -86);
    ctx.lineTo(144 + len, -86 - len * 0.1);
    ctx.lineTo(144 + len, -34 + len * 0.34);
    ctx.lineTo(144, -58);
    ctx.closePath();
    ctx.fill();
    // lower spill
    const bg2 = lin(ctx, 144, -60, 144 + len * 0.7, 26, [[0, rgba(warm, 0.5 * alpha)], [1, rgba(warm, 0)]]);
    ctx.fillStyle = bg2;
    ctx.beginPath();
    ctx.moveTo(142, -58);
    ctx.lineTo(144 + len * 0.7, 30 + len * 0.04);
    ctx.lineTo(120 + len * 0.6, 42 + len * 0.04);
    ctx.lineTo(112, -20);
    ctx.closePath();
    ctx.fill();
    softEllipse(ctx, 146 + len * 0.34, 8 + len * 0.03, len * 0.42, 34, warm, 0.38 * alpha, 'screen');
    ctx.restore();
  }

  // wheels (back first)
  const wheel = (wx: number, wy: number, r: number, far = false): void => {
    ctx.save();
    ctx.fillStyle = far ? '#070a09' : '#0a0d0c';
    ctx.beginPath();
    ctx.arc(wx, wy, r, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = rgba('#000000', 0.9);
    ctx.lineWidth = 5;
    ctx.stroke();
    // mud & tread
    ctx.strokeStyle = rgba('#2b2e25', far ? 0.6 : 0.9);
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(wx, wy, r - 6, 0, TAU);
    ctx.stroke();
    // rim
    ctx.fillStyle = far ? '#2a3028' : '#3e4638';
    ctx.beginPath();
    ctx.arc(wx, wy, r * 0.5, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#151a15';
    ctx.beginPath();
    ctx.arc(wx, wy, r * 0.2, 0, TAU);
    ctx.fill();
    // rim highlight
    ctx.strokeStyle = rgba(rim, far ? 0.25 : 0.55);
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(wx, wy, r - 3, Math.PI * 1.08, Math.PI * 1.62);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(wx, wy, r * 0.46, Math.PI * 1.05, Math.PI * 1.7);
    ctx.stroke();
    // mud spatter
    for (let i = 0; i < 6; i++) {
      softEllipse(ctx, wx + (rng() - 0.5) * r * 1.4, wy + r * 0.5 + (rng() - 0.5) * 8, 7, 4, '#2e2c20', 0.6);
    }
    ctx.restore();
  };
  // far-side wheels peeking
  wheel(-92, -24, 22, true);
  wheel(94, -24, 22, true);

  // chassis shadow bar
  ctx.fillStyle = '#0c0f0c';
  ctx.beginPath();
  ctx.roundRect(-138, -40, 280, 22, 8);
  ctx.fill();

  // body
  const bodyPath = new Path2D(
    'M -144 -46 L -146 -86 C -146 -98 -138 -104 -126 -104 L -74 -106 L -58 -134 L 46 -138 L 68 -110 L 112 -106 C 128 -104 138 -94 140 -80 L 146 -62 L 148 -44 L 136 -36 L 122 -36 L 120 -54 C 118 -70 106 -78 92 -78 L 76 -78 L 76 -38 L -76 -38 L -76 -78 L -92 -78 C -108 -78 -120 -68 -122 -52 L -124 -36 L -138 -36 Z',
  );
  ctx.fillStyle = lin(ctx, 0, -140, 0, -34, [[0, bodyHi], [0.35, body], [1, mixHex(body, '#000000', 0.68)]]);
  ctx.fill(bodyPath);
  ctx.strokeStyle = rgba('#070a08', 0.9);
  ctx.lineWidth = 4;
  ctx.stroke(bodyPath);

  // wheel arches & fender flares
  for (const wx of [-92, 94]) {
    ctx.strokeStyle = '#141813';
    ctx.lineWidth = 12;
    ctx.beginPath();
    ctx.arc(wx, -24, 31, Math.PI * 1.04, Math.PI * 1.96);
    ctx.stroke();
    ctx.strokeStyle = rgba(rim, 0.42);
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(wx, -24, 35, Math.PI * 1.08, Math.PI * 1.6);
    ctx.stroke();
  }

  // windows & cabin interior
  ctx.save();
  ctx.fillStyle = lin(ctx, 0, -136, 0, -82, [[0, '#152528'], [0.6, '#0b1618'], [1, '#070d0e']]);
  ctx.beginPath();
  ctx.moveTo(-64, -128);
  ctx.lineTo(-42, -132);
  ctx.lineTo(-42, -84);
  ctx.lineTo(-76, -84);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-34, -132);
  ctx.lineTo(42, -134);
  ctx.lineTo(58, -108);
  ctx.lineTo(42, -82);
  ctx.lineTo(-34, -82);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(46, -108);
  ctx.lineTo(68, -106);
  ctx.lineTo(76, -82);
  ctx.lineTo(48, -82);
  ctx.closePath();
  ctx.fill();
  // windshield reflection
  ctx.strokeStyle = rgba(rim, 0.55);
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-28, -128);
  ctx.lineTo(-4, -86);
  ctx.stroke();
  ctx.strokeStyle = rgba(warm, 0.35);
  ctx.beginPath();
  ctx.moveTo(38, -130);
  ctx.lineTo(52, -108);
  ctx.stroke();
  // driver silhouette
  ctx.fillStyle = 'rgba(4,7,6,0.85)';
  ctx.beginPath();
  ctx.ellipse(6, -104, 12, 14, 0, 0, TAU);
  ctx.fill();
  ctx.beginPath();
  ctx.roundRect(-8, -96, 28, 16, 6);
  ctx.fill();
  ctx.restore();

  // doors, seams, handles
  ctx.strokeStyle = rgba('#070a08', 0.8);
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-40, -84);
  ctx.lineTo(-40, -44);
  ctx.moveTo(44, -84);
  ctx.lineTo(44, -44);
  ctx.stroke();
  ctx.fillStyle = '#151b15';
  ctx.beginPath();
  ctx.roundRect(-28, -76, 16, 5, 2);
  ctx.fill();
  ctx.beginPath();
  ctx.roundRect(58, -76, 16, 5, 2);
  ctx.fill();

  // roof rack + cargo
  ctx.fillStyle = '#1a2019';
  ctx.beginPath();
  ctx.roundRect(-66, -146, 122, 7, 3);
  ctx.fill();
  ctx.strokeStyle = '#0a0d0a';
  ctx.lineWidth = 3;
  ctx.stroke();
  for (const rx of [-58, -20, 20, 52]) {
    ctx.beginPath();
    ctx.moveTo(rx, -146);
    ctx.lineTo(rx, -136);
    ctx.stroke();
  }
  // jerry cans & spare on roof
  ctx.fillStyle = '#3d4530';
  ctx.beginPath();
  ctx.roundRect(-48, -164, 26, 20, 3);
  ctx.fill();
  ctx.strokeStyle = '#0a0d0a';
  ctx.lineWidth = 2.6;
  ctx.stroke();
  ctx.beginPath();
  ctx.roundRect(-20, -160, 22, 16, 3);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#1c211a';
  ctx.beginPath();
  ctx.arc(38, -156, 13, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = '#0a0d0a';
  ctx.stroke();
  ctx.fillStyle = '#2c3326';
  ctx.beginPath();
  ctx.arc(38, -156, 6, 0, TAU);
  ctx.fill();
  // light bar
  ctx.fillStyle = '#0b0e0b';
  ctx.beginPath();
  ctx.roundRect(-34, -158, 40, 6, 2);
  ctx.fill();
  for (const lx of [-27, -14]) {
    if (lights) {
      softEllipse(ctx, lx, -157, 8, 6, warm, 0.62, 'screen');
      ctx.fillStyle = rgba('#fff2cc', 0.9);
      ctx.beginPath();
      ctx.arc(lx, -157, 3, 0, TAU);
      ctx.fill();
    }
  }

  // bull bar & grille at front
  ctx.strokeStyle = '#0b0e0b';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(146, -82);
  ctx.lineTo(152, -80);
  ctx.lineTo(154, -40);
  ctx.lineTo(146, -38);
  ctx.stroke();
  ctx.strokeStyle = rgba(rim, 0.45);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(150, -78);
  ctx.lineTo(152, -44);
  ctx.stroke();
  // grille slats
  ctx.strokeStyle = 'rgba(4,7,6,0.75)';
  ctx.lineWidth = 2.4;
  for (let i = 0; i < 4; i++) {
    ctx.beginPath();
    ctx.moveTo(132 + i * 3, -94);
    ctx.lineTo(137 + i * 3, -62);
    ctx.stroke();
  }

  // headlights (two lamps, warm)
  const lamp = (lx: number, ly: number, r: number, glowA: number): void => {
    if (lights) {
      glow(ctx, lx, ly, r * 5.2, warm, glowA * 0.68, 'screen');
      softEllipse(ctx, lx, ly, r * 2.4, r * 1.8, '#fff0c0', 0.72, 'screen');
    }
    ctx.fillStyle = '#10130f';
    ctx.beginPath();
    ctx.arc(lx, ly, r + 2.6, 0, TAU);
    ctx.fill();
    ctx.fillStyle = lights ? rad(ctx, lx - 1, ly - 1, 0, r, [[0, '#fffdf0'], [0.55, '#ffe49a'], [1, '#ffb347']]) : '#2b2f28';
    ctx.beginPath();
    ctx.arc(lx, ly, r, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = rgba(warm, lights ? 0.9 : 0.25);
    ctx.lineWidth = 2;
    ctx.stroke();
  };
  lamp(138, -72, 9.5, 1);
  lamp(128, -64, 6.6, 0.8);
  // amber marker on roof & tail light
  if (lights) {
    softEllipse(ctx, -144, -80, 11, 8, '#ff5a3a', 0.7, 'screen');
    ctx.fillStyle = '#ff6a48';
    ctx.beginPath();
    ctx.roundRect(-148, -86, 7, 12, 2);
    ctx.fill();
    softEllipse(ctx, 40, -160, 12, 8, warm, 0.8, 'screen');
  } else {
    ctx.fillStyle = '#5a2720';
    ctx.beginPath();
    ctx.roundRect(-148, -86, 7, 12, 2);
    ctx.fill();
  }

  // body rim: cold top highlights, warm front
  ctx.save();
  ctx.lineCap = 'round';
  ctx.strokeStyle = rgba(rim, 0.62);
  ctx.lineWidth = 3.4;
  ctx.beginPath();
  ctx.moveTo(-122, -104);
  ctx.lineTo(-74, -106);
  ctx.lineTo(-58, -134);
  ctx.lineTo(46, -138);
  ctx.lineTo(68, -110);
  ctx.lineTo(112, -106);
  ctx.stroke();
  ctx.strokeStyle = rgba(warm, 0.72);
  ctx.lineWidth = 3.2;
  ctx.shadowColor = rgba(warm, 0.8);
  ctx.shadowBlur = 10;
  ctx.beginPath();
  ctx.moveTo(140, -80);
  ctx.lineTo(146, -62);
  ctx.stroke();
  ctx.restore();
  // wet sheen & mud
  softEllipse(ctx, -20, -96, 70, 22, rim, 0.09, 'screen');
  for (let i = 0; i < 18; i++) {
    softEllipse(ctx, lerp(-140, 130, rng()), lerp(-60, -30, rng()), lerp(8, 22, rng()), lerp(4, 10, rng()), '#2a2a1e', 0.35 + (o.mud ?? 0) * 0.3);
  }
  // mud spray behind wheels
  for (let i = 0; i < 12; i++) {
    softEllipse(ctx, lerp(-170, -110, rng()), lerp(-34, -4, rng()), lerp(6, 18, rng()), lerp(3, 8, rng()), '#3a3526', 0.5);
  }
  ctx.restore();
}

/* ============================================================================
 * 9. Fence run helper
 * ========================================================================== */

interface FenceOpts {
  x0: number; y0: number; x1: number; y1: number; h0: number; h1: number; posts: number; seed?: number;
  color?: string; rim?: string; rimAlpha?: number; meshAlpha?: number;
  lampAt?: number[]; lampColor?: string; lampR?: number; lampBeam?: number;
  redAt?: number[]; redColor?: string; broken?: boolean; alpha?: number; drawShadow?: boolean;
}

/** A run of tall chain-link perimeter fence between two ground points. */
function drawFenceRun(ctx: Ctx, o: FenceOpts): void {
  const rng = makeRng(o.seed ?? 33);
  const color = o.color ?? '#0b1311';
  const rim = o.rim ?? '#6f929a';
  const rimA = o.rimAlpha ?? 0.5;
  const n = Math.max(2, o.posts);
  const postX: number[] = [];
  const postG: number[] = [];
  const postH: number[] = [];
  const postT: number[] = [];
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    postX.push(lerp(o.x0, o.x1, t));
    postG.push(lerp(o.y0, o.y1, t));
    postH.push(lerp(o.h0, o.h1, t));
    postT.push(lerp(o.y0, o.y1, t) - lerp(o.h0, o.h1, t));
  }
  ctx.save();
  ctx.globalAlpha = o.alpha ?? 1;
  // chain-link mesh between posts
  ctx.save();
  ctx.globalAlpha = (o.alpha ?? 1) * (o.meshAlpha ?? 0.55);
  ctx.strokeStyle = rgba(rim, 0.55);
  ctx.lineWidth = 1.1;
  for (let i = 0; i < n - 1; i++) {
    if (o.broken && i === Math.floor((n - 1) / 2)) continue;
    const xa = postX[i];
    const xb = postX[i + 1];
    const ta = postT[i] + 8;
    const tb = postT[i + 1] + 8;
    const ba = postG[i] - 4;
    const bb = postG[i + 1] - 4;
    const cnt = 6;
    ctx.beginPath();
    for (let k = 1; k <= cnt; k++) {
      const t = k / (cnt + 1);
      ctx.moveTo(lerp(xa, xb, t), lerp(ta, tb, t));
      ctx.lineTo(lerp(xa, xb, t), lerp(ba, bb, t));
    }
    for (let k = 1; k <= 9; k++) {
      const t = k / 10;
      ctx.moveTo(xa, lerp(ta, ba, t));
      ctx.lineTo(xb, lerp(tb, bb, t));
      ctx.moveTo(xb, lerp(tb, bb, t));
      ctx.lineTo(xa, lerp(ta, ba, t));
    }
    ctx.stroke();
  }
  ctx.restore();
  // tension cables
  ctx.strokeStyle = rgba(color, 0.95);
  for (const frac of [0.72, 0.42, 0.12]) {
    ctx.lineWidth = lerp(5.2, 2.2, 1 - frac);
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const y = postT[i] + postH[i] * (1 - frac);
      if (i === 0) ctx.moveTo(postX[i], y);
      else if (o.broken && i === Math.floor(n / 2)) {
        // slack cable across the gap
        ctx.quadraticCurveTo((postX[i - 1] + postX[i]) / 2, lerp(lerp(postT[i - 1] + postH[i - 1] * (1 - frac), postT[i] + postH[i] * (1 - frac), 0.5), postG[i - 1], 0.35), postX[i], y);
      } else ctx.lineTo(postX[i], y);
    }
    ctx.stroke();
    // rim highlight on cable
    ctx.strokeStyle = rgba(rim, rimA * 0.6);
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const y = postT[i] + postH[i] * (1 - frac) - 1.6;
      if (i === 0) ctx.moveTo(postX[i], y);
      else if (o.broken && i === Math.floor(n / 2)) {
        ctx.quadraticCurveTo((postX[i - 1] + postX[i]) / 2, lerp(lerp(postT[i - 1] + postH[i - 1] * (1 - frac), postT[i] + postH[i] * (1 - frac), 0.5), postG[i - 1], 0.35) - 2, postX[i], y);
      } else ctx.lineTo(postX[i], y);
    }
    ctx.stroke();
    ctx.strokeStyle = rgba(color, 0.95);
  }
  // razor wire coils along top
  ctx.save();
  ctx.strokeStyle = rgba(rim, rimA * 0.85);
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  for (let i = 0; i < n - 1; i++) {
    if (o.broken && i === Math.floor((n - 1) / 2)) continue;
    const steps = 8;
    for (let k = 0; k <= steps; k++) {
      const t = k / steps;
      const x = lerp(postX[i], postX[i + 1], t);
      const yTop = lerp(postT[i], postT[i + 1], t);
      const yy = yTop - 6 - Math.sin(t * Math.PI * 4 + i) * 7;
      if (k === 0) ctx.moveTo(x, yy);
      else ctx.lineTo(x, yy);
    }
  }
  ctx.stroke();
  ctx.restore();

  // posts
  for (let i = 0; i < n; i++) {
    const x = postX[i];
    const g = postG[i];
    const top = postT[i];
    const w = lerp(9, 3.6, i / (n - 1));
    const brokenHere = o.broken && i === Math.floor(n / 2);
    ctx.save();
    if (brokenHere) ctx.translate(x, g);
    ctx.fillStyle = lin(ctx, x - w, 0, x + w, 0, [[0, '#050807'], [0.45, '#101714'], [1, '#1d2723']]);
    ctx.beginPath();
    if (brokenHere) {
      // mangled post
      ctx.moveTo(-w, 0);
      ctx.lineTo(-w * 0.8, -o.h0 * 0.55);
      ctx.lineTo(-w * 2.6, -o.h0 * 0.72);
      ctx.lineTo(-w * 0.5, -o.h0 * 0.78);
      ctx.lineTo(w * 0.9, -o.h0 * 0.66);
      ctx.lineTo(w * 0.6, 0);
      ctx.closePath();
    } else {
      ctx.moveTo(x - w, g);
      ctx.lineTo(x - w * 0.75, top);
      ctx.lineTo(x - w * 1.25, top - w * 0.7);
      ctx.lineTo(x, top - w * 2.4);
      ctx.lineTo(x + w * 1.25, top - w * 0.7);
      ctx.lineTo(x + w * 0.75, top);
      ctx.lineTo(x + w, g);
      ctx.closePath();
    }
    ctx.fill();
    ctx.strokeStyle = rgba('#020403', 0.85);
    ctx.lineWidth = 2.6;
    ctx.stroke();
    // rim light on post
    ctx.strokeStyle = rgba(rim, rimA * lerp(1, 0.5, i / (n - 1)));
    ctx.lineWidth = Math.max(1.2, w * 0.24);
    ctx.beginPath();
    ctx.moveTo(x + w * 0.55, g - 12);
    ctx.lineTo(x + w * 0.5, top + 8);
    ctx.stroke();
    ctx.restore();
    // top cap / insulator
    ctx.fillStyle = '#0b100e';
    ctx.beginPath();
    ctx.arc(x, top - 4, w * 1.25, 0, TAU);
    ctx.fill();
  }
  // lamps
  for (const idx of o.lampAt ?? []) {
    const i = clamp(idx, 0, n - 1);
    const x = postX[i];
    const y = postT[i] + 26;
    const lc = o.lampColor ?? '#ffc46a';
    const r = o.lampR ?? 90;
    // bracket
    ctx.strokeStyle = '#070a08';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(x, y - 14);
    ctx.lineTo(x + (i < n / 2 ? 26 : -26), y - 14);
    ctx.stroke();
    ctx.fillStyle = '#0d1210';
    ctx.beginPath();
    ctx.roundRect(x - 17, y - 15, 34, 9, 4);
    ctx.fill();
    ctx.fillStyle = lc;
    softEllipse(ctx, x, y - 2, 26, 8, '#fff6d8', 0.95, 'screen');
    ctx.beginPath();
    ctx.roundRect(x - 9, y - 4, 18, 10, 4);
    ctx.fill();
    glow(ctx, x, y - 2, r * 2.6, lc, 0.42, 'screen');
    glow(ctx, x, y - 2, r, lc, 0.8, 'screen');
    if (o.lampBeam) {
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      const bl = o.lampBeam;
      const g = lin(ctx, x, y, x + (i < n / 2 ? bl : -bl), y + bl * 0.55, [[0, rgba(lc, 0.36)], [0.5, rgba(lc, 0.12)], [1, rgba(lc, 0)]]);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(x - 8, y + 4);
      ctx.lineTo(x + 8, y + 4);
      ctx.lineTo(x + (i < n / 2 ? bl : -bl) + 150, y + bl * 0.75 + 130);
      ctx.lineTo(x + (i < n / 2 ? bl : -bl) - 150, y + bl * 0.75 + 130);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }
  // red beacons
  for (const idx of o.redAt ?? []) {
    const i = clamp(idx, 0, n - 1);
    const x = postX[i];
    const y = postT[i] - 16;
    ctx.fillStyle = '#0b100e';
    ctx.beginPath();
    ctx.roundRect(x - 6, y - 8, 12, 18, 3);
    ctx.fill();
    ctx.fillStyle = '#ff5b3d';
    ctx.beginPath();
    ctx.arc(x, y - 10, 5.4, 0, TAU);
    ctx.fill();
    glow(ctx, x, y - 10, 74, o.redColor ?? '#ff5030', 0.62, 'screen');
    softEllipse(ctx, x, y - 10, 14, 10, '#ffd0b0', 0.9, 'screen');
  }
  ctx.restore();
}

/* ============================================================================
 * 10. Surface wetness / puddles / grading
 * ========================================================================== */

function puddle(ctx: Ctx, x: number, y: number, rx: number, ry: number, rng: () => number, o: { sky?: string; warm?: string; cold?: string; alpha?: number; ripples?: number } = {}): void {
  const a = o.alpha ?? 1;
  ctx.save();
  // dark wet basin
  softEllipse(ctx, x, y, rx * 1.1, ry * 1.25, '#030807', 0.65 * a);
  // reflected sky
  softEllipse(ctx, x, y, rx, ry, o.sky ?? '#26434a', 0.55 * a, 'screen');
  softEllipse(ctx, x - rx * 0.2, y - ry * 0.15, rx * 0.72, ry * 0.72, o.sky ?? '#4d6d74', 0.35 * a, 'screen');
  if (o.warm) softEllipse(ctx, x + rx * 0.2, y + ry * 0.1, rx * 0.7, ry * 0.8, o.warm, 0.62 * a, 'screen');
  if (o.cold) softEllipse(ctx, x - rx * 0.32, y - ry * 0.1, rx * 0.5, ry * 0.55, o.cold, 0.5 * a, 'screen');
  // rim of puddle
  ctx.strokeStyle = rgba('#8fb0b0', 0.24 * a);
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0.1, Math.PI * 0.95);
  ctx.stroke();
  // ripples
  const rr = o.ripples ?? 6;
  for (let i = 0; i < rr; i++) {
    const px = x + (rng() - 0.5) * rx * 1.1;
    const py = y + (rng() - 0.5) * ry * 1.2;
    const rw = lerp(8, 34, rng());
    ctx.strokeStyle = rgba('#cfe2e2', 0.18 * a);
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.ellipse(px, py, rw, rw * 0.26, 0, 0, TAU);
    ctx.stroke();
  }
  ctx.restore();
}

/** Reflected vertical light smear on wet ground. */
function wetReflection(ctx: Ctx, x: number, y: number, w: number, h: number, color: string, alpha = 0.5): void {
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  const g = lin(ctx, 0, y, 0, y + h, [[0, rgba(color, alpha)], [0.45, rgba(color, alpha * 0.5)], [1, rgba(color, 0)]]);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(x - w * 0.32, y);
  ctx.lineTo(x + w * 0.32, y);
  ctx.lineTo(x + w, y + h);
  ctx.lineTo(x - w, y + h);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function paintGrain(ctx: Ctx, alpha: number, seed: number, w = W, h = H): void {
  ctx.save();
  ctx.globalCompositeOperation = 'overlay';
  ctx.globalAlpha = alpha;
  const pat = ctx.createPattern(grainTile(seed), 'repeat');
  if (pat) {
    ctx.fillStyle = pat;
    ctx.fillRect(0, 0, w, h);
  }
  ctx.restore();
  // subtle colour noise breakup
  ctx.save();
  ctx.globalCompositeOperation = 'soft-light';
  ctx.globalAlpha = alpha * 1.3;
  ctx.drawImage(fbmTile(seed + 5, 256, 144, 0.04, 3), 0, 0, w, h);
  ctx.restore();
}

function paintVignette(ctx: Ctx, o: { strength?: number; color?: string; cx?: number; cy?: number; rx?: number; ry?: number; w?: number; h?: number } = {}): void {
  const w = o.w ?? W;
  const h = o.h ?? H;
  const cx = (o.cx ?? 0.5) * w;
  const cy = (o.cy ?? 0.46) * h;
  const r = Math.max(w, h) * (o.rx ?? 0.74);
  ctx.save();
  const g = ctx.createRadialGradient(cx, cy, r * 0.32, cx, cy, r);
  const c = o.color ?? '#020605';
  g.addColorStop(0, rgba(c, 0));
  g.addColorStop(0.62, rgba(c, (o.strength ?? 0.62) * 0.42));
  g.addColorStop(1, rgba(c, o.strength ?? 0.62));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
}

/** Darken left and bottom for UI typography (title / chapter / prologue / ending). */
function paintScrim(ctx: Ctx, o: { left?: number; leftStop?: number; bottom?: number; bottomStart?: number; top?: number; w?: number; h?: number } = {}): void {
  const w = o.w ?? W;
  const h = o.h ?? H;
  if (o.left) {
    const g = ctx.createLinearGradient(0, 0, w * (o.leftStop ?? 0.62), 0);
    g.addColorStop(0, rgba('#020605', o.left));
    g.addColorStop(0.55, rgba('#020605', o.left * 0.62));
    g.addColorStop(1, rgba('#020605', 0));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w * (o.leftStop ?? 0.62), h);
  }
  if (o.bottom) {
    const y0 = h * (o.bottomStart ?? 0.58);
    const g = ctx.createLinearGradient(0, y0, 0, h);
    g.addColorStop(0, rgba('#020605', 0));
    g.addColorStop(0.55, rgba('#020605', o.bottom * 0.52));
    g.addColorStop(1, rgba('#020605', o.bottom));
    ctx.fillStyle = g;
    ctx.fillRect(0, y0, w, h - y0);
  }
  if (o.top) {
    const g = ctx.createLinearGradient(0, 0, 0, h * 0.34);
    g.addColorStop(0, rgba('#020605', o.top));
    g.addColorStop(1, rgba('#020605', 0));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h * 0.34);
  }
}

/** Text helper for diegetic signage / map labels (system fonts only). */
function drawText(ctx: Ctx, text: string, x: number, y: number, o: { font?: string; color?: string; align?: CanvasTextAlign; alpha?: number; spacing?: number; stroke?: string; strokeW?: number; baseline?: CanvasTextBaseline } = {}): void {
  ctx.save();
  ctx.font = o.font ?? '600 22px Georgia, "Songti SC", serif';
  ctx.fillStyle = o.color ?? '#f4e9cf';
  ctx.textAlign = o.align ?? 'left';
  ctx.textBaseline = o.baseline ?? 'alphabetic';
  ctx.globalAlpha = o.alpha ?? 1;
  if (o.stroke) {
    ctx.strokeStyle = o.stroke;
    ctx.lineWidth = o.strokeW ?? 4;
    ctx.lineJoin = 'round';
    ctx.strokeText(text, x, y);
  }
  ctx.fillText(text, x, y);
  ctx.restore();
}

/* ============================================================================
 * 11. TITLE KEY ART — storm-lashed Nublar paddock: jeep lights, fence, T-Rex
 * ========================================================================== */

function paintTitle(ctx: Ctx): void {
  const rng = makeRng(1993);
  // ---- sky ----
  ctx.fillStyle = lin(ctx, 0, 0, 0, 700, [
    [0, '#02060b'], [0.26, '#07131b'], [0.5, '#0d2229'], [0.7, '#163035'], [0.86, '#1f3a38'], [1, '#12201d'],
  ]);
  ctx.fillRect(0, 0, W, H);
  // far storm haze & park glow
  softEllipse(ctx, 1130, 520, 620, 260, '#183a3c', 0.6, 'screen');
  softEllipse(ctx, 1260, 600, 460, 190, '#7a4a24', 0.34, 'screen');
  softEllipse(ctx, 660, 520, 420, 200, '#1a3436', 0.35, 'screen');

  // ---- storm clouds ----
  cloudMass(ctx, rng, { x0: -120, x1: 1720, yBase: 130, ySpread: 190, count: 20, rMin: 130, rMax: 300, dark: '#03080d', mid: '#0a1a22', light: '#4f7a86', lightX: 820, lightY: 200, alpha: 0.95 });
  cloudMass(ctx, rng, { x0: 420, x1: 1700, yBase: 270, ySpread: 150, count: 16, rMin: 100, rMax: 240, dark: '#07161d', mid: '#12303a', light: '#9cc4d0', lightX: 820, lightY: 250, alpha: 0.85 });
  cloudMass(ctx, rng, { x0: -100, x1: 760, yBase: 230, ySpread: 170, count: 12, rMin: 110, rMax: 250, dark: '#050d13', mid: '#0c2028', light: '#395965', lightX: 540, lightY: 260, alpha: 0.9 });
  cloudWisps(ctx, rng, 100, 1600, 180, 420, 14, '#3b636e', 0.24);
  cloudWisps(ctx, rng, 200, 1500, 380, 560, 12, '#557b84', 0.16);

  // lightning bloom & bolt (behind cloud wisps, over cloud mass)
  softEllipse(ctx, 820, 170, 440, 310, '#9fc6d4', 0.46, 'screen');
  softEllipse(ctx, 800, 140, 250, 210, '#e8f4f8', 0.42, 'screen');
  drawLightning(ctx, 900, 18, 696, 452, 11, { color: '#cfe8f2', core: '#f8fdff', width: 3.8, glow: 1.1, branches: 5 });
  drawLightning(ctx, 806, 112, 640, 468, 12, { color: '#9fc6d4', core: '#e9f6fa', width: 1.8, glow: 0.6, branches: 2 });
  drawLightning(ctx, 1234, 30, 1310, 226, 14, { color: '#a9c9d6', core: '#e9f6fa', width: 1.7, glow: 0.5, branches: 2 });
  // faint far lightning on the left (kept subtle for title legibility)
  drawLightning(ctx, 430, 70, 360, 360, 13, { color: '#7fa6b2', core: '#d8ebf0', width: 1.3, glow: 0.35, branches: 1 });
  cloudWisps(ctx, rng, 600, 1300, 300, 470, 10, '#c3dde6', 0.16);

  // ---- far ridge & jungle ----
  ctx.fillStyle = lin(ctx, 0, 470, 0, 700, [[0, '#0c2025'], [1, '#050d0f']]);
  ctx.beginPath();
  ctx.moveTo(0, 570);
  ctx.bezierCurveTo(160, 520, 280, 540, 420, 510);
  ctx.bezierCurveTo(560, 480, 660, 500, 760, 528);
  ctx.bezierCurveTo(900, 504, 1040, 480, 1180, 498);
  ctx.bezierCurveTo(1320, 514, 1460, 480, 1600, 500);
  ctx.lineTo(1600, 720);
  ctx.lineTo(0, 720);
  ctx.closePath();
  ctx.fill();
  drawCanopy(ctx, -40, 1680, 640, 50, 130, 41, '#071416', '#4f7c86', 0.3, 1, 1080, 620, '#a9cdd8');
  // mist bands
  softEllipse(ctx, 900, 600, 700, 100, '#4f727a', 0.34, 'screen');
  softEllipse(ctx, 1320, 630, 520, 90, '#c88a4e', 0.18, 'screen');
  softEllipse(ctx, 320, 600, 440, 90, '#3f6068', 0.24, 'screen');

  // ---- background palms behind the T-Rex (kept clear of its face) ----
  drawPalm(ctx, 1466, 770, 610, -44, 71, { trunk: '#050d0d', leaf: '#061211', leaf2: '#0a1c19', rim: '#7fa8b2', rimAlpha: 0.5, alpha: 0.94 });
  drawPalm(ctx, 1624, 770, 640, 34, 72, { trunk: '#040b0b', leaf: '#050f0e', leaf2: '#081815', rim: '#8fb4bc', rimAlpha: 0.52, alpha: 0.96 });

  // ---- T-Rex looming over the paddock fence ----
  drawTRex(ctx, {
    x: 860, y: 18, s: 1.0, top: '#232b23', mid: '#0f1511', belly: '#25251b',
    rimCold: '#d6edf5', rimWarm: '#ffb45a', eye: '#ffb43a',
  });
  // breath vapor in front of the snout
  softEllipse(ctx, 860, 306, 90, 44, '#c9dfe4', 0.16, 'screen');
  softEllipse(ctx, 790, 270, 110, 54, '#c9dfe4', 0.11, 'screen');
  softEllipse(ctx, 720, 236, 100, 46, '#c9dfe4', 0.07, 'screen');
  // eye catch glow
  glow(ctx, 1108, 214, 78, '#ffb43a', 0.24, 'screen');
  glow(ctx, 1108, 214, 22, '#ffd88a', 0.34, 'screen');

  // low storm mist drifting around the T-Rex's chest
  softEllipse(ctx, 1380, 540, 340, 90, '#7fa2aa', 0.26, 'screen');
  softEllipse(ctx, 1180, 520, 260, 70, '#8fb0b8', 0.2, 'screen');

  // ---- fence line in front of the T-Rex ----
  // ground at fence base
  ctx.fillStyle = lin(ctx, 0, 660, 0, 900, [[0, '#0a1512'], [0.4, '#07110f'], [1, '#030807']]);
  ctx.beginPath();
  ctx.moveTo(0, 716);
  ctx.bezierCurveTo(300, 700, 560, 704, 760, 712);
  ctx.bezierCurveTo(980, 720, 1300, 700, 1600, 676);
  ctx.lineTo(1600, 900);
  ctx.lineTo(0, 900);
  ctx.closePath();
  ctx.fill();

  // floodlight mast at the fence line (amber practical)
  ctx.save();
  ctx.strokeStyle = '#070c0b';
  ctx.lineWidth = 13;
  ctx.beginPath();
  ctx.moveTo(742, 742);
  ctx.lineTo(724, 420);
  ctx.stroke();
  ctx.strokeStyle = '#1a2623';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(738, 736);
  ctx.lineTo(721, 430);
  ctx.stroke();
  ctx.strokeStyle = rgba('#8fb0b4', 0.6);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(744, 730);
  ctx.lineTo(729, 432);
  ctx.stroke();
  // arm + lamp housing
  ctx.strokeStyle = '#070c0b';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.moveTo(724, 424);
  ctx.lineTo(692, 412);
  ctx.stroke();
  ctx.fillStyle = '#0c1210';
  ctx.beginPath();
  ctx.roundRect(656, 394, 64, 24, 7);
  ctx.fill();
  ctx.strokeStyle = '#000';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.fillStyle = '#ffe8b0';
  ctx.beginPath();
  ctx.roundRect(664, 412, 46, 12, 5);
  ctx.fill();
  glow(ctx, 688, 420, 280, '#ffc46a', 0.5, 'screen');
  glow(ctx, 688, 420, 96, '#ffe6b0', 0.95, 'screen');
  // amber beam sweeping down-right along the fence
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  ctx.fillStyle = lin(ctx, 690, 420, 1080, 760, [[0, 'rgba(255,206,130,0.44)'], [0.45, 'rgba(255,186,100,0.16)'], [1, 'rgba(255,170,80,0)']]);
  ctx.beginPath();
  ctx.moveTo(680, 420);
  ctx.lineTo(720, 412);
  ctx.lineTo(1250, 760);
  ctx.lineTo(940, 810);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  ctx.restore();

  drawFenceRun(ctx, {
    x0: 700, y0: 726, x1: 1620, y1: 690, h0: 248, h1: 350, posts: 8, seed: 17,
    color: '#070d0c', rim: '#7ea2ac', rimAlpha: 0.62, meshAlpha: 0.62,
    lampAt: [1, 5], lampColor: '#ffc46a', lampR: 78, lampBeam: 200,
    redAt: [3], redColor: '#ff4e30',
  });

  // original paddock sign fixed to the fence
  ctx.save();
  ctx.translate(858, 540);
  ctx.rotate(-0.055);
  ctx.shadowColor = 'rgba(0,0,0,0.7)';
  ctx.shadowBlur = 18;
  ctx.shadowOffsetY = 8;
  ctx.fillStyle = '#0a1513';
  ctx.beginPath();
  ctx.roundRect(-104, -42, 208, 84, 6);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;
  ctx.strokeStyle = '#b78a3e';
  ctx.lineWidth = 3.4;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,214,130,0.45)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.roundRect(-96, -35, 192, 70, 4);
  ctx.stroke();
  // bolts
  for (const [bx, by] of [[-90, -30], [90, -30], [-90, 30], [90, 30]] as Array<[number, number]>) {
    ctx.fillStyle = '#3a463c';
    ctx.beginPath();
    ctx.arc(bx, by, 3.2, 0, TAU);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,235,190,0.5)';
    ctx.beginPath();
    ctx.arc(bx - 0.8, by - 0.9, 1.2, 0, TAU);
    ctx.fill();
  }
  // warm wash from the lamp
  ctx.fillStyle = 'rgba(255,190,110,0.12)';
  ctx.beginPath();
  ctx.roundRect(-104, -42, 208, 84, 6);
  ctx.fill();
  drawText(ctx, 'NUBLAR', 0, 8, { font: '700 40px Georgia, "Times New Roman", serif', align: 'center', color: '#ffd88a', stroke: '#0a0e0b', strokeW: 6 });
  ctx.fillStyle = 'rgba(255,214,130,0.6)';
  ctx.fillRect(-64, 16, 28, 1.6);
  ctx.fillRect(36, 16, 28, 1.6);
  drawText(ctx, '围栏区 · PERIMETER', 0, 34, { font: '600 14px Georgia, "Songti SC", "STSong", serif', align: 'center', color: '#f2c680' });
  ctx.restore();

  // ---- wet service road ----
  ctx.save();
  const roadG = lin(ctx, 0, 700, 0, 900, [[0, '#101d1a'], [0.42, '#0a1512'], [1, '#030807']]);
  ctx.fillStyle = roadG;
  ctx.beginPath();
  ctx.moveTo(0, 806);
  ctx.bezierCurveTo(260, 760, 520, 730, 780, 716);
  ctx.bezierCurveTo(1020, 704, 1320, 694, 1600, 678);
  ctx.lineTo(1600, 900);
  ctx.lineTo(0, 900);
  ctx.closePath();
  ctx.fill();
  // wet sheen highlight band
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  softEllipse(ctx, 860, 806, 520, 46, '#2b4a50', 0.42);
  softEllipse(ctx, 1120, 756, 420, 34, '#c98a4a', 0.26);
  softEllipse(ctx, 700, 770, 300, 36, '#ffce8a', 0.2);
  ctx.restore();
  // tire ruts
  ctx.strokeStyle = 'rgba(2,5,4,0.6)';
  ctx.lineWidth = 14;
  for (const off of [-38, 46]) {
    ctx.beginPath();
    ctx.moveTo(430 + off, 900);
    ctx.bezierCurveTo(640 + off, 800, 900 + off, 754, 1320 + off, 722);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(150,180,184,0.16)';
  ctx.lineWidth = 3;
  for (const off of [-38, 46]) {
    ctx.beginPath();
    ctx.moveTo(438 + off, 900);
    ctx.bezierCurveTo(648 + off, 802, 908 + off, 756, 1324 + off, 724);
    ctx.stroke();
  }
  // mud & grass edges
  for (let i = 0; i < 26; i++) {
    softEllipse(ctx, lerp(0, 1600, rng()), lerp(760, 900, rng()), lerp(40, 140, rng()), lerp(8, 22, rng()), i % 3 ? '#101b16' : '#1a2720', 0.55);
  }
  ctx.restore();

  // puddles
  puddle(ctx, 640, 842, 128, 22, rng, { sky: '#2a464c', warm: '#ffc070', alpha: 0.9, ripples: 5 });
  puddle(ctx, 980, 852, 160, 24, rng, { sky: '#355257', warm: '#ffc070', cold: '#9fc6d4', alpha: 0.95, ripples: 7 });
  puddle(ctx, 1280, 828, 130, 20, rng, { sky: '#3c5654', warm: '#ffb460', alpha: 0.9, ripples: 6 });
  puddle(ctx, 440, 870, 100, 17, rng, { sky: '#223e44', cold: '#9fc6d4', alpha: 0.8, ripples: 4 });
  // reflections of fence lights & lightning on wet road
  wetReflection(ctx, 720, 740, 34, 120, '#ffb85a', 0.32);
  wetReflection(ctx, 1240, 720, 26, 100, '#ffb85a', 0.22);
  wetReflection(ctx, 1050, 730, 80, 140, '#b9dbe6', 0.16);

  // ---- ranger jeep, headlights blazing toward the fence ----
  drawJeep(ctx, { x: 928, y: 808, s: 1.22, body: '#3d412d', bodyHi: '#67663f', rim: '#a9ccd6', warm: '#ffc978', lights: true, beamLen: 500, beamAlpha: 0.72, mud: 0.9 });
  // additional warm pools from the headlights on the wet road & fence
  softEllipse(ctx, 1270, 726, 300, 70, '#ffb85a', 0.28, 'screen');
  softEllipse(ctx, 1120, 720, 120, 40, '#ffd89a', 0.34, 'screen');
  wetReflection(ctx, 1110, 760, 70, 130, '#ffc070', 0.45);
  // headlight glow bloom
  glow(ctx, 1096, 712, 120, '#ffd08a', 0.46, 'screen');
  glow(ctx, 1096, 712, 34, '#fff2c8', 0.92, 'screen');
  // tail light reflection
  wetReflection(ctx, 742, 760, 22, 96, '#ff5236', 0.36);
  glow(ctx, 738, 706, 40, '#ff5236', 0.5, 'screen');

  // light shaft from headlights into the rain toward the T-Rex
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  ctx.fillStyle = lin(ctx, 1094, 712, 1500, 500, [[0, 'rgba(255,214,150,0.34)'], [0.5, 'rgba(255,196,120,0.13)'], [1, 'rgba(255,180,90,0)']]);
  ctx.beginPath();
  ctx.moveTo(1096, 700);
  ctx.lineTo(1104, 728);
  ctx.lineTo(1500, 660);
  ctx.lineTo(1420, 500);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // ---- foreground foliage framing (dark, left + bottom-right) ----
  drawPalm(ctx, 58, 900, 560, 76, 81, { trunk: '#030908', leaf: '#040c0b', leaf2: '#071512', rim: '#5f8892', rimAlpha: 0.48, alpha: 0.98 });
  drawFern(ctx, 150, 900, 240, 82, '#030b0a', '#6f9aa4', 0.48, 1);
  drawFern(ctx, 322, 900, 190, 83, '#030b0a', '#ffc27a', 0.36, 0.95);
  drawFern(ctx, 44, 900, 220, 84, '#030b0a', '#6f9aa4', 0.4, 1);
  drawPalm(ctx, 1620, 900, 520, -70, 85, { trunk: '#020807', leaf: '#030a09', leaf2: '#06110f', rim: '#6c949e', rimAlpha: 0.48, alpha: 0.98 });
  drawFern(ctx, 1510, 902, 220, 86, '#020908', '#6c949e', 0.42, 1);
  drawGrass(ctx, rng, 0, 560, 900, 40, 130, 60, '#040d0b', '#7ba2ac', 0.42);
  drawGrass(ctx, rng, 1180, 1600, 900, 30, 96, 36, '#030b09', '#ffb46a', 0.4);
  drawFern(ctx, 1566, 904, 190, 86, '#020908', '#6c949e', 0.38, 1);
  drawPalm(ctx, 1584, 920, 440, -30, 87, { trunk: '#020807', leaf: '#030a09', leaf2: '#06110f', rim: '#7aa2ac', rimAlpha: 0.44, alpha: 0.98 });
  drawFern(ctx, 1444, 908, 215, 88, '#020908', '#6c949e', 0.42, 1);

  // mist rolling across the road
  softEllipse(ctx, 760, 792, 520, 60, '#93b1b6', 0.2, 'screen');
  softEllipse(ctx, 1240, 786, 460, 54, '#ffc078', 0.16, 'screen');
  softEllipse(ctx, 420, 860, 380, 48, '#7c9ba2', 0.13, 'screen');

  // ---- rain ----
  const lit = [
    { x: 1094, y: 712, r: 330, color: '#ffe0a6' },
    { x: 1050, y: 210, r: 460, color: '#d7eef6' },
    { x: 688, y: 420, r: 300, color: '#ffd08a' },
    { x: 1240, y: 540, r: 240, color: '#ffc27a' },
  ];
  drawRain(ctx, rng, { count: 420, x0: -80, x1: 1700, y0: -40, y1: 900, lenMin: 18, lenMax: 46, angle: 0.24, color: '#a9c4cc', alpha: 0.16, width: 1.0, lit });
  drawRain(ctx, rng, { count: 260, x0: -80, x1: 1700, y0: -40, y1: 900, lenMin: 40, lenMax: 92, angle: 0.25, color: '#bfd6dc', alpha: 0.24, width: 1.5, lit });
  drawRain(ctx, rng, { count: 90, x0: 120, x1: 1700, y0: 160, y1: 920, lenMin: 80, lenMax: 170, angle: 0.26, color: '#e2f0f4', alpha: 0.24, width: 2.0, lit });
  drawSplashes(ctx, rng, 46, 360, 1560, 770, 895, '#cfe4e8', 0.5);
  // wind-blown leaves & debris near the headlights
  for (let i = 0; i < 16; i++) {
    const x = lerp(680, 1420, rng());
    const y = lerp(560, 820, rng());
    const a = rng() * TAU;
    const s = lerp(5, 14, rng());
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(a);
    ctx.fillStyle = i % 3 ? 'rgba(18,32,24,0.9)' : 'rgba(120,104,58,0.7)';
    ctx.beginPath();
    ctx.ellipse(0, 0, s, s * 0.38, 0, 0, TAU);
    ctx.fill();
    if (i % 2) {
      ctx.strokeStyle = 'rgba(255,196,120,0.35)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(-s, 0);
      ctx.lineTo(s, 0);
      ctx.stroke();
    }
    ctx.restore();
  }

  // ---- cinematic grade ----
  // cool shadows / warm highlights wash
  ctx.save();
  ctx.globalCompositeOperation = 'soft-light';
  ctx.fillStyle = lin(ctx, 0, 0, W, H, [[0, 'rgba(16,42,52,0.55)'], [0.55, 'rgba(30,50,54,0.1)'], [1, 'rgba(120,70,28,0.42)']]);
  ctx.fillRect(0, 0, W, H);
  ctx.restore();
  paintVignette(ctx, { strength: 0.78, cx: 0.56, cy: 0.48, rx: 0.74 });
  paintScrim(ctx, { left: 0.82, leftStop: 0.62, bottom: 0.78, bottomStart: 0.6, top: 0.32 });
  paintGrain(ctx, 0.15, 1101);
}

/* ============================================================================
 * 12. SELECT BACKGROUND — quiet rainy night outside the visitor center
 * ========================================================================== */

function paintSelect(ctx: Ctx): void {
  const rng = makeRng(1994);
  // ---- sky ----
  ctx.fillStyle = lin(ctx, 0, 0, 0, 700, [
    [0, '#02060a'], [0.3, '#06121a'], [0.58, '#0c2129'], [0.8, '#122c31'], [1, '#0a1819'],
  ]);
  ctx.fillRect(0, 0, W, H);
  softEllipse(ctx, 1170, 460, 640, 300, '#1d3e42', 0.6, 'screen');
  softEllipse(ctx, 1180, 560, 480, 200, '#6f4322', 0.34, 'screen');
  softEllipse(ctx, 420, 430, 420, 230, '#183238', 0.42, 'screen');
  // low storm clouds (quiet)
  cloudMass(ctx, rng, { x0: -100, x1: 1700, yBase: 130, ySpread: 180, count: 18, rMin: 120, rMax: 280, dark: '#03080c', mid: '#0a1a21', light: '#3e626c', lightX: 1260, lightY: 160, alpha: 0.95 });
  cloudMass(ctx, rng, { x0: 720, x1: 1700, yBase: 250, ySpread: 140, count: 12, rMin: 100, rMax: 230, dark: '#07151c', mid: '#102c34', light: '#7fa9b6', lightX: 1280, lightY: 200, alpha: 0.8 });
  cloudWisps(ctx, rng, 200, 1600, 260, 440, 12, '#426975', 0.18);
  // distant soft lightning (subtle)
  softEllipse(ctx, 1290, 140, 260, 170, '#8fb6c4', 0.26, 'screen');
  drawLightning(ctx, 1312, 46, 1250, 300, 31, { color: '#a9c9d4', core: '#e6f3f7', width: 1.7, glow: 0.45, branches: 2 });

  // ---- distant jungle & ridge ----
  ctx.fillStyle = lin(ctx, 0, 480, 0, 720, [[0, '#0b1e21'], [1, '#050e0e']]);
  ctx.beginPath();
  ctx.moveTo(0, 590);
  ctx.bezierCurveTo(150, 552, 280, 560, 420, 536);
  ctx.bezierCurveTo(580, 508, 700, 528, 830, 544);
  ctx.bezierCurveTo(1000, 520, 1200, 508, 1400, 520);
  ctx.bezierCurveTo(1490, 524, 1560, 530, 1600, 536);
  ctx.lineTo(1600, 760);
  ctx.lineTo(0, 760);
  ctx.closePath();
  ctx.fill();
  drawCanopy(ctx, -40, 1700, 636, 54, 140, 43, '#071517', '#547f88', 0.34, 1, 1200, 640, '#b0d0d8');
  softEllipse(ctx, 940, 600, 720, 100, '#466a72', 0.36, 'screen');
  softEllipse(ctx, 1230, 620, 520, 100, '#b87e46', 0.22, 'screen');

  // ---- visitor center facade (original modern lodge, warm interior) ----
  ctx.save();
  // backdrop trees behind the building
  drawCanopy(ctx, 820, 1640, 620, 90, 180, 47, '#050f10', '#5f8892', 0.36, 1, 1180, 520, '#ffca8a');
  // building silhouette
  ctx.fillStyle = '#07100f';
  ctx.beginPath();
  ctx.moveTo(800, 640);
  ctx.lineTo(800, 446);
  ctx.lineTo(842, 424);
  ctx.lineTo(1052, 388);
  ctx.lineTo(1096, 356);
  ctx.lineTo(1392, 336);
  ctx.lineTo(1462, 380);
  ctx.lineTo(1508, 402);
  ctx.lineTo(1508, 640);
  ctx.closePath();
  ctx.fill();
  // roof edge highlight
  ctx.strokeStyle = 'rgba(148,186,196,0.55)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(816, 442);
  ctx.lineTo(1052, 388);
  ctx.lineTo(1096, 356);
  ctx.lineTo(1392, 336);
  ctx.lineTo(1462, 380);
  ctx.stroke();
  // roof lip
  ctx.fillStyle = '#0a1514';
  ctx.beginPath();
  ctx.moveTo(790, 448);
  ctx.lineTo(1048, 392);
  ctx.lineTo(1094, 360);
  ctx.lineTo(1398, 340);
  ctx.lineTo(1470, 384);
  ctx.lineTo(1470, 400);
  ctx.lineTo(1394, 360);
  ctx.lineTo(1098, 380);
  ctx.lineTo(1054, 410);
  ctx.lineTo(790, 468);
  ctx.closePath();
  ctx.fill();

  // tall warm glass facade
  const winX = [860, 992, 1124, 1256, 1388];
  for (let i = 0; i < winX.length; i++) {
    const x = winX[i];
    const w = 104;
    const h = 204 - (i === 1 || i === 2 ? 12 : 0);
    const top = 636 - h;
    const g = lin(ctx, 0, top, 0, 636, [[0, 'rgba(166,96,44,0.92)'], [0.45, 'rgba(228,158,82,0.88)'], [1, 'rgba(96,58,30,0.9)']]);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.roundRect(x, top, w, h, 3);
    ctx.fill();
    // interior hints: hanging lamp, silhouettes
    softEllipse(ctx, x + w * 0.5, top + 28, 34, 22, '#fff0c0', 0.55, 'screen');
    softEllipse(ctx, x + w * 0.42, top + 150, 54, 40, '#4a2c16', 0.55);
    softEllipse(ctx, x + w * 0.68, top + 168, 30, 46, '#3e2412', 0.5);
    // mullions
    ctx.strokeStyle = '#0a1312';
    ctx.lineWidth = 6;
    ctx.strokeRect(x, top, w, h);
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(x + w * 0.5, top);
    ctx.lineTo(x + w * 0.5, 636);
    ctx.moveTo(x, top + 66);
    ctx.lineTo(x + w, top + 66);
    ctx.stroke();
    // glass reflection streaks
    ctx.strokeStyle = 'rgba(255,240,210,0.22)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(x + 16, top + 14);
    ctx.lineTo(x + 40, top + 60);
    ctx.stroke();
  }
  // entrance: double glass doors + canopy
  ctx.fillStyle = 'rgba(255,214,150,0.94)';
  ctx.beginPath();
  ctx.roundRect(1078, 466, 150, 170, 4);
  ctx.fill();
  softEllipse(ctx, 1153, 520, 70, 60, '#fff3cf', 0.62, 'screen');
  ctx.strokeStyle = '#0a1312';
  ctx.lineWidth = 7;
  ctx.strokeRect(1078, 466, 150, 170);
  ctx.beginPath();
  ctx.moveTo(1153, 466);
  ctx.lineTo(1153, 636);
  ctx.stroke();
  // interior silhouettes near the door
  ctx.fillStyle = 'rgba(38,22,11,0.72)';
  ctx.beginPath();
  ctx.ellipse(1124, 552, 13, 15, 0, 0, TAU);
  ctx.fill();
  ctx.beginPath();
  ctx.roundRect(1108, 566, 32, 72, 9);
  ctx.fill();
  // canopy
  ctx.fillStyle = '#0a1413';
  ctx.beginPath();
  ctx.moveTo(1040, 458);
  ctx.lineTo(1266, 450);
  ctx.lineTo(1284, 470);
  ctx.lineTo(1024, 480);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,214,150,0.45)';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(1044, 460);
  ctx.lineTo(1264, 452);
  ctx.stroke();
  // columns
  for (const cx of [1042, 1276]) {
    ctx.fillStyle = lin(ctx, cx - 12, 0, cx + 12, 0, [[0, '#0b1514'], [0.5, '#2a3330'], [1, '#0b1211']]);
    ctx.fillRect(cx - 12, 476, 24, 166);
    ctx.fillStyle = 'rgba(255,210,150,0.34)';
    ctx.fillRect(cx + 6, 480, 4, 158);
    ctx.fillStyle = '#0c1413';
    ctx.fillRect(cx - 16, 470, 32, 10);
    ctx.fillRect(cx - 16, 636, 32, 10);
  }
  // wall sconces
  for (const sx of [950, 1210, 1340]) {
    softEllipse(ctx, sx, 512, 26, 22, '#ffdf9e', 0.9, 'screen');
    glow(ctx, sx, 512, 90, '#ffb45a', 0.42, 'screen');
    ctx.fillStyle = '#1a1810';
    ctx.beginPath();
    ctx.roundRect(sx - 6, 500, 12, 22, 4);
    ctx.fill();
  }
  // signage on the facade
  drawText(ctx, 'VISITOR CENTER', 1153, 424, { font: '700 22px Georgia, "Times New Roman", serif', align: 'center', color: 'rgba(255,222,160,0.86)', stroke: '#0a0f0d', strokeW: 5 });
  drawText(ctx, '游 客 中 心', 1153, 446, { font: '600 13px Georgia, "Songti SC", "STSong", serif', align: 'center', color: 'rgba(255,222,160,0.66)', stroke: '#0a0f0d', strokeW: 4 });
  // steps & low wall
  ctx.fillStyle = '#0b1513';
  ctx.beginPath();
  ctx.roundRect(1004, 636, 318, 14, 3);
  ctx.fill();
  ctx.fillStyle = '#0d1917';
  ctx.beginPath();
  ctx.roundRect(980, 650, 366, 16, 3);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,214,150,0.3)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(1024, 640);
  ctx.lineTo(1300, 640);
  ctx.moveTo(1004, 654);
  ctx.lineTo(1322, 654);
  ctx.stroke();
  ctx.restore();
  // warm window bloom & glow spilling from the glass onto the forecourt
  for (const wx of [900, 1032, 1164, 1296, 1428]) glow(ctx, wx, 524, 130, '#ffb45a', 0.24, 'screen');
  softEllipse(ctx, 1150, 690, 440, 130, '#e09a50', 0.44, 'screen');
  softEllipse(ctx, 1150, 644, 340, 86, '#ffbf72', 0.4, 'screen');
  softEllipse(ctx, 1153, 470, 110, 100, '#ffd89a', 0.26, 'screen');

  // ---- perimeter post / red beacon left ----
  ctx.save();
  ctx.fillStyle = '#060d0c';
  ctx.beginPath();
  ctx.moveTo(150, 660);
  ctx.lineTo(158, 340);
  ctx.lineTo(168, 322);
  ctx.lineTo(178, 342);
  ctx.lineTo(186, 660);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(120,158,168,0.5)';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(180, 650);
  ctx.lineTo(174, 350);
  ctx.stroke();
  ctx.fillStyle = '#ff5a3c';
  ctx.beginPath();
  ctx.arc(168, 314, 6, 0, TAU);
  ctx.fill();
  glow(ctx, 168, 314, 56, '#ff5030', 0.55, 'screen');
  // silent fence line receding to the left
  drawFenceRun(ctx, { x0: -20, y0: 690, x1: 620, y1: 690, h0: 150, h1: 118, posts: 5, seed: 8, color: '#060c0b', rim: '#506f78', rimAlpha: 0.35, meshAlpha: 0.3, alpha: 0.85 });
  ctx.restore();

  // ---- forecourt / wet asphalt ----
  ctx.save();
  ctx.fillStyle = lin(ctx, 0, 660, 0, 900, [[0, '#0b1615'], [0.45, '#081110'], [1, '#030808']]);
  ctx.beginPath();
  ctx.moveTo(0, 700);
  ctx.bezierCurveTo(300, 670, 620, 664, 860, 676);
  ctx.bezierCurveTo(1100, 688, 1360, 676, 1600, 656);
  ctx.lineTo(1600, 900);
  ctx.lineTo(0, 900);
  ctx.closePath();
  ctx.fill();
  softEllipse(ctx, 1140, 770, 420, 70, '#8a5a30', 0.24, 'screen');
  softEllipse(ctx, 620, 740, 360, 44, '#2c4b52', 0.3, 'screen');
  // painted parking lines, worn
  ctx.strokeStyle = 'rgba(190,194,160,0.14)';
  ctx.lineWidth = 5;
  for (const [x0, x1] of [[560, 640], [700, 800], [840, 960]] as Array<[number, number]>) {
    ctx.beginPath();
    ctx.moveTo(x0, 736);
    ctx.lineTo(x1 + 40, 812);
    ctx.stroke();
  }
  ctx.restore();
  // puddles reflecting the visitor center & sky
  puddle(ctx, 1040, 812, 200, 30, rng, { sky: '#3d585c', warm: '#ffc47a', alpha: 1, ripples: 8 });
  puddle(ctx, 1280, 838, 160, 26, rng, { sky: '#45605f', warm: '#ffbe72', alpha: 0.98, ripples: 6 });
  puddle(ctx, 760, 844, 150, 22, rng, { sky: '#2b464c', cold: '#93bcc6', alpha: 0.9, ripples: 6 });
  puddle(ctx, 430, 836, 120, 20, rng, { sky: '#223c42', cold: '#8fb4be', alpha: 0.8, ripples: 4 });
  wetReflection(ctx, 1150, 704, 130, 180, '#ffbe72', 0.44);
  wetReflection(ctx, 1076, 706, 40, 140, '#ffbe72', 0.28);
  wetReflection(ctx, 1236, 706, 40, 140, '#ffbe72', 0.28);
  wetReflection(ctx, 966, 714, 26, 110, '#ffb768', 0.26);
  wetReflection(ctx, 1348, 714, 26, 110, '#ffb768', 0.22);

  // ---- parked jeep silhouette on the left (quiet, lights off) ----
  drawJeep(ctx, { x: 486, y: 796, s: 1.08, body: '#2b372b', bodyHi: '#4e5c46', rim: '#9fbdc4', warm: '#d99a5a', lights: false, mud: 0.7, alpha: 1 });
  softEllipse(ctx, 486, 800, 210, 26, '#000000', 0.6);

  // ---- path lamps & planters ----
  const bollard = (x: number, y: number, s: number, glowA: number): void => {
    ctx.save();
    ctx.fillStyle = '#080f0e';
    ctx.beginPath();
    ctx.roundRect(x - 8 * s, y - 52 * s, 16 * s, 52 * s, 4);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,228,170,0.92)';
    ctx.beginPath();
    ctx.roundRect(x - 5 * s, y - 54 * s, 10 * s, 12 * s, 4);
    ctx.fill();
    glow(ctx, x, y - 52 * s, 74 * s, '#ffbe72', glowA, 'screen');
    ctx.restore();
  };
  bollard(690, 792, 1.0, 0.44);
  bollard(1400, 786, 1.05, 0.44);
  bollard(900, 728, 0.85, 0.36);
  // planter with ferns beside the steps
  ctx.save();
  ctx.fillStyle = '#081110';
  ctx.beginPath();
  ctx.roundRect(880, 690, 118, 46, 5);
  ctx.fill();
  ctx.fillStyle = '#0c1816';
  ctx.beginPath();
  ctx.roundRect(872, 684, 134, 14, 5);
  ctx.fill();
  ctx.restore();
  drawFern(ctx, 920, 700, 110, 91, '#081714', '#ffc27a', 0.4, 0.95);
  drawFern(ctx, 966, 702, 96, 92, '#061311', '#ffc27a', 0.34, 0.95);
  drawPalm(ctx, 1362, 730, 250, 16, 93, { trunk: '#08110f', leaf: '#081512', leaf2: '#0c1e19', rim: '#ffc27a', rimAlpha: 0.36, alpha: 0.95, fronds: 9 });
  drawPalm(ctx, 856, 740, 230, -18, 94, { trunk: '#08110f', leaf: '#071311', leaf2: '#0a1a16', rim: '#ffc27a', rimAlpha: 0.32, alpha: 0.95, fronds: 9 });

  // ---- foreground dark foliage & palms ----
  drawPalm(ctx, 40, 910, 600, 74, 95, { trunk: '#020807', leaf: '#030a09', leaf2: '#06110f', rim: '#5a838e', rimAlpha: 0.42, alpha: 0.98 });
  drawFern(ctx, 130, 900, 230, 96, '#030a09', '#5a838e', 0.36, 1);
  drawFern(ctx, 310, 904, 170, 97, '#030a09', '#8b7a52', 0.28, 0.95);
  drawPalm(ctx, 1620, 900, 500, -64, 98, { trunk: '#020807', leaf: '#030a09', leaf2: '#050f0d', rim: '#5a838e', rimAlpha: 0.42, alpha: 0.98 });
  drawFern(ctx, 1520, 902, 210, 99, '#020908', '#5a838e', 0.34, 1);
  drawGrass(ctx, rng, 0, 420, 900, 34, 110, 44, '#030b0a', '#6f96a0', 0.36);
  drawGrass(ctx, rng, 1340, 1600, 900, 28, 90, 26, '#030b0a', '#ffb46a', 0.28);

  // ---- rain & mist ----
  const lit = [
    { x: 1150, y: 520, r: 380, color: '#ffe0b0' },
    { x: 1290, y: 180, r: 340, color: '#cfe6ee' },
  ];
  drawRain(ctx, rng, { count: 360, x0: -80, x1: 1700, y0: -40, y1: 900, lenMin: 18, lenMax: 46, angle: 0.2, color: '#a9c4cc', alpha: 0.14, width: 1.0, lit });
  drawRain(ctx, rng, { count: 210, x0: -80, x1: 1700, y0: -40, y1: 900, lenMin: 42, lenMax: 94, angle: 0.21, color: '#bfd6dc', alpha: 0.2, width: 1.4, lit });
  drawRain(ctx, rng, { count: 70, x0: 160, x1: 1700, y0: 220, y1: 920, lenMin: 84, lenMax: 160, angle: 0.22, color: '#e2f0f4', alpha: 0.24, width: 2.0, lit });
  drawSplashes(ctx, rng, 36, 320, 1560, 760, 895, '#cfe4e8', 0.42);
  softEllipse(ctx, 960, 742, 520, 56, '#8fadb4', 0.18, 'screen');
  softEllipse(ctx, 1180, 716, 380, 44, '#ffbe7a', 0.14, 'screen');

  // ---- grade: darker, calmer than the title ----
  ctx.save();
  ctx.fillStyle = 'rgba(4,10,10,0.14)';
  ctx.fillRect(0, 0, W, H);
  ctx.globalCompositeOperation = 'soft-light';
  ctx.fillStyle = lin(ctx, 0, 0, W, H, [[0, 'rgba(10,34,44,0.62)'], [0.55, 'rgba(20,40,44,0.16)'], [1, 'rgba(110,64,26,0.34)']]);
  ctx.fillRect(0, 0, W, H);
  ctx.restore();
  paintVignette(ctx, { strength: 0.8, cx: 0.62, cy: 0.5, rx: 0.72 });
  paintScrim(ctx, { left: 0.74, leftStop: 0.58, bottom: 0.68, bottomStart: 0.62, top: 0.44 });
  paintGrain(ctx, 0.15, 1102);
}

/* ============================================================================
 * 13. PROLOGUE — storm-night arrival: jeep headlights, muddy road, park lights
 * ========================================================================== */

function paintPrologue(ctx: Ctx): void {
  const rng = makeRng(1995);
  // ---- sky ----
  ctx.fillStyle = lin(ctx, 0, 0, 0, 660, [
    [0, '#02060b'], [0.24, '#06131b'], [0.48, '#0b2028'], [0.68, '#132e33'], [0.84, '#1b3938'], [1, '#0c1a18'],
  ]);
  ctx.fillRect(0, 0, W, H);
  softEllipse(ctx, 1120, 470, 640, 280, '#1d4044', 0.62, 'screen');
  softEllipse(ctx, 1340, 556, 420, 190, '#8a5226', 0.4, 'screen');
  softEllipse(ctx, 520, 470, 400, 210, '#173238', 0.4, 'screen');

  // ---- clouds ----
  cloudMass(ctx, rng, { x0: -120, x1: 1720, yBase: 120, ySpread: 180, count: 20, rMin: 130, rMax: 300, dark: '#03080d', mid: '#0a1a22', light: '#3f6570', lightX: 1080, lightY: 180, alpha: 0.95 });
  cloudMass(ctx, rng, { x0: 460, x1: 1700, yBase: 260, ySpread: 150, count: 16, rMin: 100, rMax: 240, dark: '#07161d', mid: '#12303a', light: '#8fb8c6', lightX: 1080, lightY: 240, alpha: 0.85 });
  cloudMass(ctx, rng, { x0: -100, x1: 720, yBase: 220, ySpread: 170, count: 12, rMin: 110, rMax: 250, dark: '#050d13', mid: '#0c2028', light: '#395965', lightX: 560, lightY: 250, alpha: 0.9 });
  cloudWisps(ctx, rng, 100, 1600, 180, 420, 14, '#3b636e', 0.22);
  cloudWisps(ctx, rng, 200, 1500, 380, 560, 10, '#557b84', 0.15);
  softEllipse(ctx, 1080, 170, 430, 300, '#9fc6d4', 0.38, 'screen');
  softEllipse(ctx, 1080, 140, 240, 200, '#e8f4f8', 0.32, 'screen');
  drawLightning(ctx, 1132, 20, 1000, 440, 21, { color: '#cfe8f2', core: '#f8fdff', width: 3.6, glow: 1.05, branches: 5 });
  drawLightning(ctx, 1022, 120, 926, 452, 22, { color: '#9fc6d4', core: '#e9f6fa', width: 1.7, glow: 0.55, branches: 2 });
  drawLightning(ctx, 470, 70, 392, 330, 23, { color: '#7fa6b2', core: '#d8ebf0', width: 1.2, glow: 0.3, branches: 1 });
  cloudWisps(ctx, rng, 760, 1400, 300, 460, 9, '#c3dde6', 0.13);

  // ---- distant park complex (warm lights in the rain) ----
  // far ridge
  ctx.fillStyle = lin(ctx, 0, 470, 0, 680, [[0, '#0b1f24'], [1, '#050e10']]);
  ctx.beginPath();
  ctx.moveTo(0, 560);
  ctx.bezierCurveTo(180, 520, 320, 540, 470, 512);
  ctx.bezierCurveTo(640, 482, 760, 500, 880, 512);
  ctx.bezierCurveTo(1040, 484, 1200, 470, 1360, 490);
  ctx.bezierCurveTo(1470, 504, 1550, 510, 1600, 516);
  ctx.lineTo(1600, 700);
  ctx.lineTo(0, 700);
  ctx.closePath();
  ctx.fill();
  drawCanopy(ctx, -40, 1020, 654, 52, 140, 49, '#071416', '#557d86', 0.32, 1, 1280, 560, '#ffc888');
  drawCanopy(ctx, 1600, 1700, 654, 70, 170, 49, '#071416', '#557d86', 0.32, 1, 1280, 560, '#ffc888');
  // mist over the low ground
  softEllipse(ctx, 1100, 596, 760, 110, '#52757c', 0.38, 'screen');
  softEllipse(ctx, 1320, 590, 560, 110, '#e09a52', 0.4, 'screen');
  softEllipse(ctx, 420, 590, 460, 90, '#3f6068', 0.26, 'screen');

  // visitor center & gate silhouettes with warm light clusters (right-center distance)
  ctx.save();
  // tree line behind
  drawCanopy(ctx, 1010, 1054, 610, 56, 100, 51, '#050f10', '#6b929c', 0.34, 1, 1290, 540, '#ffca8a');
  drawCanopy(ctx, 1594, 1650, 610, 90, 170, 51, '#050f10', '#6b929c', 0.34, 1, 1290, 540, '#ffca8a');
  // low building silhouette (visitor centre, warm light in the rain)
  ctx.fillStyle = '#071211';
  ctx.beginPath();
  ctx.moveTo(1096, 616);
  ctx.lineTo(1100, 560);
  ctx.lineTo(1164, 542);
  ctx.lineTo(1250, 526);
  ctx.lineTo(1318, 536);
  ctx.lineTo(1356, 558);
  ctx.lineTo(1402, 566);
  ctx.lineTo(1412, 616);
  ctx.closePath();
  ctx.fill();
  // roof lantern / entrance canopy
  ctx.fillStyle = '#0a1615';
  ctx.beginPath();
  ctx.moveTo(1246, 530);
  ctx.lineTo(1272, 514);
  ctx.lineTo(1310, 518);
  ctx.lineTo(1318, 538);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,206,140,0.72)';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(1104, 560);
  ctx.lineTo(1164, 542);
  ctx.lineTo(1250, 526);
  ctx.lineTo(1318, 536);
  ctx.stroke();
  // warm windows (bigger, brighter)
  for (let i = 0; i < 8; i++) {
    const x = 1116 + i * 34;
    const y = 572 + (i > 2 ? 6 : 0) + (i === 3 ? -10 : 0);
    const w = i === 3 || i === 4 ? 20 : 17;
    softEllipse(ctx, x + w / 2, y + 9, 36, 24, '#ffc878', 0.85, 'screen');
    ctx.fillStyle = '#ffe0a8';
    ctx.beginPath();
    ctx.roundRect(x, y, w, 17, 2);
    ctx.fill();
    glow(ctx, x + w / 2, y + 8, 62, '#ffb85a', 0.56, 'screen');
  }
  // entrance doors (brighter)
  ctx.fillStyle = '#fff0c8';
  ctx.beginPath();
  ctx.roundRect(1248, 562, 44, 36, 2);
  ctx.fill();
  softEllipse(ctx, 1270, 578, 50, 42, '#fff0c8', 0.85, 'screen');
  glow(ctx, 1270, 580, 110, '#ffc070', 0.6, 'screen');
  // gate: two lit posts + overhead sign + lamps
  ctx.fillStyle = '#081413';
  ctx.fillRect(1416, 528, 20, 92);
  ctx.fillRect(1546, 516, 20, 102);
  ctx.beginPath();
  ctx.moveTo(1404, 530);
  ctx.lineTo(1568, 514);
  ctx.lineTo(1568, 544);
  ctx.lineTo(1404, 560);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,214,150,0.6)';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(1406, 532);
  ctx.lineTo(1566, 516);
  ctx.stroke();
  softEllipse(ctx, 1426, 550, 44, 34, '#ffd08a', 0.92, 'screen');
  softEllipse(ctx, 1556, 538, 48, 36, '#ffd08a', 0.92, 'screen');
  glow(ctx, 1426, 550, 100, '#ffbe70', 0.76, 'screen');
  glow(ctx, 1556, 538, 104, '#ffbe70', 0.78, 'screen');
  ctx.fillStyle = '#fff2cc';
  ctx.beginPath();
  ctx.arc(1426, 550, 6.4, 0, TAU);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(1556, 538, 6.4, 0, TAU);
  ctx.fill();
  drawText(ctx, 'NUBLAR', 1486, 550, { font: '700 16px Georgia, serif', align: 'center', color: '#ffe6b4', alpha: 0.95, stroke: '#0a0f0d', strokeW: 4 });
  // lamp posts along the approach road
  for (const [lx, ly, k] of [[1118, 646, 0.8], [1204, 638, 0.86], [1296, 630, 0.9]] as Array<[number, number, number]>) {
    ctx.fillStyle = '#081312';
    ctx.fillRect(lx, ly - 34 * k, 4 * k, 38 * k);
    softEllipse(ctx, lx + 2, ly - 36 * k, 20 * k, 14 * k, '#ffe0a8', 0.94, 'screen');
    glow(ctx, lx + 2, ly - 36 * k, 60 * k, '#ffbe70', 0.66, 'screen');
  }
  // fence line with warm lamps running toward the left
  ctx.strokeStyle = '#081211';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(1010, 598);
  ctx.lineTo(1416, 580);
  ctx.stroke();
  for (let i = 0; i < 7; i++) {
    const x = 1030 + i * 58;
    const y = 597 - i * 2.4;
    ctx.fillStyle = '#081211';
    ctx.fillRect(x, y - 26, 4, 30);
    softEllipse(ctx, x + 2, y - 26, 16, 12, '#ffd088', 0.85, 'screen');
    glow(ctx, x + 2, y - 26, 36, '#ffbe70', 0.5, 'screen');
  }
  // radio mast with red beacon
  ctx.strokeStyle = '#06100f';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(1372, 616);
  ctx.lineTo(1386, 422);
  ctx.moveTo(1386, 422);
  ctx.lineTo(1394, 398);
  ctx.moveTo(1378, 530);
  ctx.lineTo(1396, 530);
  ctx.moveTo(1382, 480);
  ctx.lineTo(1398, 480);
  ctx.stroke();
  ctx.fillStyle = '#ff5a3c';
  ctx.beginPath();
  ctx.arc(1394, 396, 6, 0, TAU);
  ctx.fill();
  glow(ctx, 1394, 396, 58, '#ff5030', 0.62, 'screen');
  softEllipse(ctx, 1394, 396, 14, 12, '#ffd0b0', 0.85, 'screen');
  // warm haze / glow cluster
  softEllipse(ctx, 1300, 588, 400, 120, '#ffbe74', 0.46, 'screen');
  softEllipse(ctx, 1460, 566, 260, 110, '#ffc27a', 0.36, 'screen');
  ctx.restore();

  // ---- bright storm haze between viewer and park ----
  softEllipse(ctx, 950, 634, 560, 90, '#5b7d82', 0.22, 'screen');

  // ---- muddy road & jungle walls ----
  // ground base
  ctx.fillStyle = lin(ctx, 0, 640, 0, 900, [[0, '#0d1a17'], [0.4, '#081311'], [1, '#030807']]);
  ctx.beginPath();
  ctx.moveTo(0, 704);
  ctx.bezierCurveTo(240, 664, 520, 654, 780, 664);
  ctx.bezierCurveTo(1040, 674, 1300, 652, 1600, 630);
  ctx.lineTo(1600, 900);
  ctx.lineTo(0, 900);
  ctx.closePath();
  ctx.fill();
  // winding wet road: from bottom-left foreground toward the park lights
  ctx.save();
  ctx.fillStyle = lin(ctx, 0, 680, 0, 900, [[0, '#15231f'], [0.45, '#0d1815'], [1, '#040a08']]);
  ctx.beginPath();
  ctx.moveTo(120, 900);
  ctx.bezierCurveTo(360, 812, 630, 760, 900, 722);
  ctx.bezierCurveTo(1090, 696, 1260, 678, 1460, 664);
  ctx.lineTo(1520, 672);
  ctx.bezierCurveTo(1280, 700, 1080, 736, 920, 788);
  ctx.bezierCurveTo(720, 852, 560, 900, 520, 900);
  ctx.closePath();
  ctx.fill();
  // wet sheen on road
  ctx.globalCompositeOperation = 'screen';
  softEllipse(ctx, 980, 760, 420, 44, '#58787e', 0.36);
  softEllipse(ctx, 1140, 738, 280, 34, '#ffc078', 0.34);
  softEllipse(ctx, 760, 830, 260, 36, '#ffcc8a', 0.2);
  softEllipse(ctx, 1260, 710, 200, 24, '#ffca88', 0.3);
  ctx.restore();
  // mud ruts
  ctx.strokeStyle = 'rgba(2,5,4,0.62)';
  ctx.lineWidth = 12;
  for (const off of [-34, 44]) {
    ctx.beginPath();
    ctx.moveTo(330 + off, 900);
    ctx.bezierCurveTo(560 + off, 820, 800 + off, 762, 1120 + off * 0.6, 716);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(160,184,186,0.14)';
  ctx.lineWidth = 3;
  for (const off of [-34, 44]) {
    ctx.beginPath();
    ctx.moveTo(338 + off, 900);
    ctx.bezierCurveTo(568 + off, 822, 808 + off, 764, 1124 + off * 0.6, 718);
    ctx.stroke();
  }

  // jungle walls left and right
  drawCanopy(ctx, -60, 660, 720, 90, 240, 53, '#061110', '#5a818a', 0.4, 1, 800, 560, '#ffc888');
  drawCanopy(ctx, 1590, 1670, 720, 130, 240, 56, '#050f0e', '#6a9098', 0.36, 1, 1360, 560, '#ffca8a');
  // tall palms & trees both sides
  drawPalm(ctx, 210, 780, 520, 46, 111, { trunk: '#050d0c', leaf: '#061310', leaf2: '#0a1d19', rim: '#6f98a2', rimAlpha: 0.48, alpha: 0.98 });
  drawPalm(ctx, 470, 768, 440, 26, 112, { trunk: '#050d0c', leaf: '#061411', leaf2: '#0a1e19', rim: '#ffc27a', rimAlpha: 0.38, alpha: 0.97 });
  drawPalm(ctx, 944, 774, 360, -24, 113, { trunk: '#040b0a', leaf: '#06120f', leaf2: '#0a1c18', rim: '#ffc27a', rimAlpha: 0.42, alpha: 0.97 });
  drawPalm(ctx, 1632, 760, 550, 26, 114, { trunk: '#040b0a', leaf: '#050f0d', leaf2: '#081815', rim: '#ffc27a', rimAlpha: 0.46, alpha: 0.98 });

  // original roadside park sign (left midground, wet timber, amber letters)
  ctx.save();
  ctx.translate(376, 668);
  ctx.rotate(-0.045);
  ctx.shadowColor = 'rgba(0,0,0,0.72)';
  ctx.shadowBlur = 20;
  ctx.shadowOffsetY = 10;
  // posts
  ctx.fillStyle = '#0a1210';
  ctx.fillRect(-112, 8, 14, 150);
  ctx.fillRect(104, 8, 14, 150);
  // board
  ctx.fillStyle = '#0c1714';
  ctx.beginPath();
  ctx.roundRect(-142, -74, 284, 108, 7);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;
  ctx.strokeStyle = '#8a6a34';
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,214,140,0.3)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.roundRect(-133, -65, 266, 90, 5);
  ctx.stroke();
  // warm light from the jeep catches the board
  ctx.fillStyle = lin(ctx, -142, 0, 142, 0, [[0, 'rgba(255,200,130,0.05)'], [1, 'rgba(255,200,130,0.2)']]);
  ctx.beginPath();
  ctx.roundRect(-142, -74, 284, 108, 7);
  ctx.fill();
  drawText(ctx, 'ISLA NUBLAR', 0, -38, { font: '600 15px Georgia, "Times New Roman", serif', align: 'center', color: '#e8c98c', alpha: 0.9 });
  drawText(ctx, '努布拉岛 · 围栏区', 0, 2, { font: '700 32px Georgia, "Songti SC", "STSong", serif', align: 'center', color: '#ffd88a', stroke: '#0a0e0b', strokeW: 6 });
  drawText(ctx, 'EAST PADDOCK  ·  风暴预警', 0, 26, { font: '600 12px Georgia, "Songti SC", serif', align: 'center', color: '#d9b77a' });
  // arrow
  ctx.strokeStyle = '#ffd88a';
  ctx.lineWidth = 3.4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(66, 46);
  ctx.lineTo(112, 46);
  ctx.moveTo(100, 36);
  ctx.lineTo(112, 46);
  ctx.lineTo(100, 56);
  ctx.stroke();
  ctx.restore();

  // ---- ranger jeep driving toward the distant lights ----
  drawJeep(ctx, { x: 806, y: 804, s: 1.26, body: '#3c412c', bodyHi: '#67663f', rim: '#a9ccd6', warm: '#ffca80', lights: true, beamLen: 520, beamAlpha: 0.74, mud: 0.92 });
  // headlight cones & glow reaching toward the park
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  ctx.fillStyle = lin(ctx, 1000, 720, 1420, 620, [[0, 'rgba(255,216,150,0.5)'], [0.5, 'rgba(255,196,120,0.2)'], [1, 'rgba(255,180,90,0)']]);
  ctx.beginPath();
  ctx.moveTo(1002, 706);
  ctx.lineTo(1012, 734);
  ctx.lineTo(1420, 676);
  ctx.lineTo(1340, 570);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  softEllipse(ctx, 1160, 742, 300, 66, '#ffbe72', 0.26, 'screen');
  softEllipse(ctx, 986, 716, 130, 42, '#ffd89a', 0.36, 'screen');
  glow(ctx, 980, 706, 120, '#ffd08a', 0.46, 'screen');
  glow(ctx, 980, 706, 34, '#fff2c8', 0.92, 'screen');
  wetReflection(ctx, 1010, 756, 80, 140, '#ffc070', 0.46);
  // tail lights & reflections
  glow(ctx, 640, 700, 40, '#ff5236', 0.46, 'screen');
  wetReflection(ctx, 642, 756, 24, 100, '#ff5236', 0.36);
  // headlight backscatter lighting the rain & road edge
  softEllipse(ctx, 880, 700, 240, 80, '#ffd08a', 0.24, 'screen');
  ctx.fillStyle = 'rgba(255,210,150,0.09)';
  ctx.beginPath();
  ctx.moveTo(1000, 690);
  ctx.lineTo(1300, 610);
  ctx.lineTo(1540, 694);
  ctx.lineTo(1080, 790);
  ctx.closePath();
  ctx.fill();

  // puddles & reflections
  puddle(ctx, 700, 844, 170, 24, rng, { sky: '#2f4d52', warm: '#ffc070', cold: '#9fc6d4', alpha: 0.95, ripples: 8 });
  puddle(ctx, 1040, 862, 180, 26, rng, { sky: '#3a5658', warm: '#ffc070', alpha: 0.95, ripples: 7 });
  puddle(ctx, 1330, 816, 140, 20, rng, { sky: '#405a58', warm: '#ffb86a', alpha: 0.9, ripples: 5 });
  wetReflection(ctx, 1300, 704, 34, 110, '#ffbe72', 0.34);
  wetReflection(ctx, 1400, 694, 24, 90, '#ffbe72', 0.26);
  wetReflection(ctx, 1480, 688, 30, 100, '#ffd08a', 0.3);
  softEllipse(ctx, 1330, 700, 300, 46, '#ffc27a', 0.32, 'screen');
  softEllipse(ctx, 1470, 676, 170, 34, '#ffd08a', 0.34, 'screen');
  wetReflection(ctx, 1140, 700, 40, 100, '#b9dbe6', 0.16);

  // foreground foliage & grass
  drawPalm(ctx, 86, 900, 620, 66, 121, { trunk: '#020807', leaf: '#030b0a', leaf2: '#061311', rim: '#5f8892', rimAlpha: 0.5, alpha: 0.98 });
  drawFern(ctx, 190, 900, 230, 122, '#030b0a', '#6f9aa4', 0.46, 1);
  drawFern(ctx, 360, 900, 180, 123, '#030b0a', '#ffc27a', 0.36, 0.95);
  drawPalm(ctx, 1600, 900, 480, -56, 124, { trunk: '#020807', leaf: '#030a09', leaf2: '#050f0d', rim: '#6c949e', rimAlpha: 0.46, alpha: 0.98 });
  drawFern(ctx, 1500, 900, 200, 125, '#020908', '#6c949e', 0.4, 1);
  drawGrass(ctx, rng, 0, 560, 900, 36, 118, 54, '#040d0b', '#7ba2ac', 0.4);
  drawGrass(ctx, rng, 1180, 1600, 900, 30, 96, 34, '#030b09', '#ffb46a', 0.36);

  // mist & rain
  softEllipse(ctx, 800, 790, 520, 58, '#93b1b6', 0.2, 'screen');
  softEllipse(ctx, 1200, 772, 460, 52, '#ffc078', 0.18, 'screen');
  softEllipse(ctx, 420, 860, 380, 48, '#7c9ba2', 0.12, 'screen');
  const lit = [
    { x: 998, y: 706, r: 340, color: '#ffe0a6' },
    { x: 1080, y: 200, r: 460, color: '#d7eef6' },
    { x: 1300, y: 580, r: 460, color: '#ffd08a' },
    { x: 1460, y: 550, r: 320, color: '#ffd08a' },
    { x: 1394, y: 396, r: 200, color: '#ffb090' },
  ];
  drawRain(ctx, rng, { count: 430, x0: -80, x1: 1700, y0: -40, y1: 900, lenMin: 18, lenMax: 48, angle: 0.3, color: '#a9c4cc', alpha: 0.16, width: 1.0, lit });
  drawRain(ctx, rng, { count: 270, x0: -80, x1: 1700, y0: -40, y1: 900, lenMin: 42, lenMax: 96, angle: 0.31, color: '#bfd6dc', alpha: 0.24, width: 1.5, lit });
  drawRain(ctx, rng, { count: 110, x0: 120, x1: 1700, y0: 160, y1: 920, lenMin: 84, lenMax: 176, angle: 0.32, color: '#e2f0f4', alpha: 0.3, width: 2.2, lit });
  drawSplashes(ctx, rng, 48, 360, 1580, 760, 895, '#cfe4e8', 0.5);
  // wind-blown leaves
  for (let i = 0; i < 16; i++) {
    const x = lerp(560, 1460, rng());
    const y = lerp(520, 820, rng());
    const a = rng() * TAU;
    const s = lerp(5, 14, rng());
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(a);
    ctx.fillStyle = i % 3 ? 'rgba(18,32,24,0.9)' : 'rgba(120,104,58,0.7)';
    ctx.beginPath();
    ctx.ellipse(0, 0, s, s * 0.38, 0, 0, TAU);
    ctx.fill();
    if (i % 2) {
      ctx.strokeStyle = 'rgba(255,196,120,0.35)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(-s, 0);
      ctx.lineTo(s, 0);
      ctx.stroke();
    }
    ctx.restore();
  }

  // ---- grade ----
  ctx.save();
  ctx.globalCompositeOperation = 'soft-light';
  ctx.fillStyle = lin(ctx, 0, 0, W, H, [[0, 'rgba(12,38,48,0.58)'], [0.55, 'rgba(26,46,50,0.12)'], [1, 'rgba(122,72,28,0.42)']]);
  ctx.fillRect(0, 0, W, H);
  ctx.restore();
  paintVignette(ctx, { strength: 0.8, cx: 0.58, cy: 0.48, rx: 0.74 });
  paintScrim(ctx, { left: 0.78, leftStop: 0.6, bottom: 0.74, bottomStart: 0.62, top: 0.34 });
  paintGrain(ctx, 0.15, 1103);
}

/* ============================================================================
 * 14. Shared scene helpers for chapter plates
 * ========================================================================== */

function drawSparks(ctx: Ctx, rng: () => number, x: number, y: number, count: number, spread: number, color: string, alpha = 0.9): void {
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  for (let i = 0; i < count; i++) {
    const a = rng() * TAU;
    const d = Math.pow(rng(), 0.7) * spread;
    const px = x + Math.cos(a) * d;
    const py = y + Math.sin(a) * d * 0.7 - rng() * 20;
    const r = lerp(1, 3.6, rng());
    softEllipse(ctx, px, py, r * 4, r * 4, color, alpha * lerp(0.2, 0.65, rng()), 'screen');
    ctx.fillStyle = rgba('#fff4d2', alpha * lerp(0.5, 1, rng()));
    ctx.beginPath();
    ctx.arc(px, py, r * 0.7, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}

/** Electric arc between two points (thin, hot, with glow). */
function drawArc(ctx: Ctx, x0: number, y0: number, x1: number, y1: number, seed: number, color = '#d8f2ff', width = 2.4): void {
  drawLightning(ctx, x0, y0, x1, y1, seed, { color, core: '#ffffff', width, glow: 1.15, branches: 2 });
}

/* ============================================================================
 * 15. CHAPTER 1 — BEYOND THE FENCE: rainforest daylight collapsing into storm
 * ========================================================================== */

function paintChapter1(ctx: Ctx): void {
  const rng = makeRng(2101);
  // ---- sky: pale stormy daylight left, black storm wall right ----
  ctx.fillStyle = lin(ctx, 0, 0, 0, 700, [
    [0, '#32494c'], [0.24, '#62746f'], [0.44, '#aaa27e'], [0.6, '#dcc08c'], [0.76, '#a48b5e'], [1, '#2f3226'],
  ]);
  ctx.fillRect(0, 0, W, H);
  // right-side storm wall
  ctx.save();
  const stormG = ctx.createLinearGradient(700, 0, 1540, 0);
  stormG.addColorStop(0, 'rgba(8,16,20,0)');
  stormG.addColorStop(0.44, 'rgba(8,16,20,0.74)');
  stormG.addColorStop(1, 'rgba(5,11,15,0.97)');
  ctx.fillStyle = stormG;
  ctx.fillRect(0, 0, W, 740);
  ctx.restore();
  // warm daylight break on the left
  softEllipse(ctx, 270, 420, 460, 320, '#ffe4b0', 0.62, 'screen');
  softEllipse(ctx, 170, 330, 240, 170, '#fff4d4', 0.48, 'screen');
  softEllipse(ctx, 380, 470, 520, 230, '#fff0c8', 0.34, 'screen');
  // clouds: bright left shelf
  cloudMass(ctx, rng, { x0: -120, x1: 760, yBase: 100, ySpread: 150, count: 13, rMin: 100, rMax: 230, dark: '#4d605c', mid: '#8a8a72', light: '#fff0c8', lightX: 250, lightY: 270, alpha: 0.7 });
  cloudMass(ctx, rng, { x0: 520, x1: 1740, yBase: 150, ySpread: 200, count: 22, rMin: 130, rMax: 320, dark: '#060d12', mid: '#0d1c24', light: '#4d7480', lightX: 1280, lightY: 240, alpha: 0.96 });
  cloudMass(ctx, rng, { x0: 700, x1: 1700, yBase: 310, ySpread: 160, count: 16, rMin: 100, rMax: 250, dark: '#081218', mid: '#122b34', light: '#8fb6c2', lightX: 1280, lightY: 320, alpha: 0.88 });
  cloudWisps(ctx, rng, 640, 1600, 200, 450, 12, '#6b8e98', 0.24);
  cloudWisps(ctx, rng, 0, 760, 170, 360, 12, '#fff0cc', 0.26);
  // lightning inside the storm wall
  softEllipse(ctx, 1280, 200, 420, 280, '#9fc6d2', 0.4, 'screen');
  softEllipse(ctx, 1280, 170, 230, 190, '#e8f4f8', 0.34, 'screen');
  drawLightning(ctx, 1344, 28, 1212, 408, 41, { color: '#cfe8f2', core: '#f8fdff', width: 3.6, glow: 1.05, branches: 5 });
  drawLightning(ctx, 1250, 120, 1160, 430, 42, { color: '#9fc6d4', core: '#e9f6fa', width: 1.7, glow: 0.55, branches: 2 });
  cloudWisps(ctx, rng, 1000, 1600, 300, 470, 10, '#c3dde6', 0.14);

  // ---- distant ridge & rainforest backdrop ----
  ctx.fillStyle = lin(ctx, 0, 440, 0, 700, [[0, '#33463f'], [0.45, '#1f302b'], [1, '#0a1512']]);
  ctx.beginPath();
  ctx.moveTo(0, 560);
  ctx.bezierCurveTo(180, 500, 320, 520, 470, 488);
  ctx.bezierCurveTo(620, 458, 760, 476, 880, 496);
  ctx.bezierCurveTo(1040, 470, 1200, 452, 1360, 472);
  ctx.bezierCurveTo(1470, 486, 1550, 494, 1600, 500);
  ctx.lineTo(1600, 720);
  ctx.lineTo(0, 720);
  ctx.closePath();
  ctx.fill();
  // misty forest depth left
  drawCanopy(ctx, -60, 820, 650, 60, 170, 61, '#33493a', '#f4e4b8', 0.48, 1, 300, 520, '#fff0c8');
  drawCanopy(ctx, 640, 1700, 650, 70, 210, 63, '#0b1817', '#7c9fa6', 0.36, 1, 1320, 520, '#c8e2ea');
  softEllipse(ctx, 360, 560, 540, 110, '#e6d8b2', 0.48, 'screen');
  softEllipse(ctx, 260, 500, 360, 150, '#fff2cc', 0.3, 'screen');
  softEllipse(ctx, 1180, 590, 540, 100, '#4f727a', 0.36, 'screen');
  // tall daylit palms/trunks left
  drawPalm(ctx, 168, 722, 450, 40, 131, { trunk: '#1e2a22', leaf: '#22382b', leaf2: '#314e38', rim: '#ffe8bc', rimAlpha: 0.66, alpha: 0.95 });
  drawPalm(ctx, 64, 760, 520, 58, 133, { trunk: '#18251f', leaf: '#1a3127', leaf2: '#264232', rim: '#f8e4b8', rimAlpha: 0.52, alpha: 0.96 });

  // ---- T-Rex shadow looming out of the storm, beyond the fence ----
  drawTRex(ctx, {
    x: 930, y: 84, s: 0.86, top: '#2b3329', mid: '#141a15', belly: '#31301f',
    rimCold: '#f4edd6', rimWarm: '#d9a066', eye: '#ffd05a', alpha: 0.98,
  });
  glow(ctx, 1144, 254, 78, '#ffcb52', 0.24, 'screen');
  glow(ctx, 1144, 254, 20, '#ffd88a', 0.28, 'screen');
  // storm mist / rain curtain over its lower neck & chest
  softEllipse(ctx, 1330, 530, 380, 96, '#8fb0b6', 0.34, 'screen');
  softEllipse(ctx, 1080, 500, 260, 76, '#a9c6cc', 0.3, 'screen');
  softEllipse(ctx, 1240, 442, 240, 54, '#8fb0b6', 0.24, 'screen');

  // ---- ground & wet track ----
  ctx.fillStyle = lin(ctx, 0, 650, 0, 900, [[0, '#1e2c25'], [0.4, '#13201b'], [1, '#070e0c']]);
  ctx.beginPath();
  ctx.moveTo(0, 720);
  ctx.bezierCurveTo(300, 690, 580, 690, 820, 700);
  ctx.bezierCurveTo(1060, 710, 1340, 676, 1600, 652);
  ctx.lineTo(1600, 900);
  ctx.lineTo(0, 900);
  ctx.closePath();
  ctx.fill();
  // pale wet track
  ctx.save();
  ctx.fillStyle = lin(ctx, 0, 700, 0, 900, [[0, '#4b503e'], [0.4, '#2c3228'], [1, '#0d1411']]);
  ctx.beginPath();
  ctx.moveTo(0, 826);
  ctx.bezierCurveTo(280, 784, 580, 748, 860, 724);
  ctx.bezierCurveTo(1100, 704, 1340, 690, 1600, 674);
  ctx.lineTo(1600, 900);
  ctx.lineTo(0, 900);
  ctx.closePath();
  ctx.fill();
  ctx.globalCompositeOperation = 'screen';
  softEllipse(ctx, 420, 800, 440, 48, '#ecd9a4', 0.44);
  softEllipse(ctx, 1160, 748, 360, 40, '#ffc27a', 0.26);
  softEllipse(ctx, 820, 800, 360, 44, '#8fb6be', 0.24);
  ctx.restore();
  // tire ruts
  ctx.strokeStyle = 'rgba(8,12,9,0.55)';
  ctx.lineWidth = 13;
  for (const off of [-36, 42]) {
    ctx.beginPath();
    ctx.moveTo(180 + off, 900);
    ctx.bezierCurveTo(480 + off, 822, 820 + off, 764, 1280 + off * 0.7, 706);
    ctx.stroke();
  }

  // ---- high perimeter fence (in front of T-Rex's body) ----
  drawFenceRun(ctx, {
    x0: 470, y0: 786, x1: 1640, y1: 694, h0: 392, h1: 292, posts: 8, seed: 27,
    color: '#0d1614', rim: '#c8b98e', rimAlpha: 0.55, meshAlpha: 0.6,
    lampAt: [1, 5], lampColor: '#ffc46a', lampR: 80, lampBeam: 180,
    redAt: [2], redColor: '#ff5030',
  });
  // warm rim on fence right side (storm lamps) & cold rim left
  softEllipse(ctx, 1000, 620, 420, 80, '#ffbe72', 0.18, 'screen');
  // warning sign on the near post
  ctx.save();
  ctx.translate(642, 574);
  ctx.rotate(-0.06);
  ctx.shadowColor = 'rgba(0,0,0,0.7)';
  ctx.shadowBlur = 16;
  ctx.shadowOffsetY = 8;
  ctx.fillStyle = '#c9a63c';
  ctx.beginPath();
  ctx.moveTo(0, -48);
  ctx.lineTo(46, 0);
  ctx.lineTo(0, 48);
  ctx.lineTo(-46, 0);
  ctx.closePath();
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;
  ctx.strokeStyle = '#0c1310';
  ctx.lineWidth = 7;
  ctx.stroke();
  ctx.strokeStyle = '#f4e9cf';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, -37);
  ctx.lineTo(35, 0);
  ctx.lineTo(0, 37);
  ctx.lineTo(-35, 0);
  ctx.closePath();
  ctx.stroke();
  // lightning glyph
  ctx.fillStyle = '#12140e';
  ctx.beginPath();
  ctx.moveTo(4, -24);
  ctx.lineTo(-12, 2);
  ctx.lineTo(-1, 2);
  ctx.lineTo(-7, 24);
  ctx.lineTo(13, -4);
  ctx.lineTo(1, -4);
  ctx.closePath();
  ctx.fill();
  drawText(ctx, 'DANGER', 0, 66, { font: '700 14px Georgia, "Times New Roman", serif', align: 'center', color: '#f4e2b4', stroke: '#0b100d', strokeW: 5 });
  drawText(ctx, '10,000 V · 高压', 0, 82, { font: '600 11px Georgia, "Songti SC", serif', align: 'center', color: '#e6cf9a', stroke: '#0b100d', strokeW: 4 });
  ctx.restore();

  // ---- puddles & reflections ----
  puddle(ctx, 720, 846, 170, 24, rng, { sky: '#d9c690', warm: '#ffc070', cold: '#cfe6ee', alpha: 0.95, ripples: 7 });
  puddle(ctx, 1120, 822, 170, 22, rng, { sky: '#7c959a', warm: '#ffc070', alpha: 0.95, ripples: 7 });
  puddle(ctx, 350, 862, 140, 20, rng, { sky: '#c8b98a', cold: '#e2eef0', alpha: 0.9, ripples: 5 });
  puddle(ctx, 1400, 790, 130, 18, rng, { sky: '#5a7478', warm: '#ffb460', alpha: 0.9, ripples: 5 });
  wetReflection(ctx, 720, 744, 34, 110, '#ffb85a', 0.3);
  wetReflection(ctx, 1010, 742, 28, 100, '#ffb85a', 0.26);
  wetReflection(ctx, 1300, 716, 32, 96, '#ffb85a', 0.26);
  wetReflection(ctx, 440, 800, 50, 100, '#f2ddb0', 0.24);

  // ---- rain: light on the left, heavy on the storm side ----
  const lit = [
    { x: 1280, y: 200, r: 400, color: '#d7eef6' },
    { x: 1010, y: 560, r: 190, color: '#e8bc8a' },
    { x: 720, y: 600, r: 160, color: '#e8bc8a' },
  ];
  drawRain(ctx, rng, { count: 240, x0: 360, x1: 1700, y0: -40, y1: 900, lenMin: 20, lenMax: 54, angle: 0.28, color: '#c3d8dc', alpha: 0.16, width: 1.0, lit });
  drawRain(ctx, rng, { count: 190, x0: 700, x1: 1700, y0: -40, y1: 900, lenMin: 44, lenMax: 104, angle: 0.29, color: '#cfe2e6', alpha: 0.2, width: 1.4, lit });
  drawRain(ctx, rng, { count: 62, x0: 860, x1: 1700, y0: 180, y1: 920, lenMin: 86, lenMax: 170, angle: 0.3, color: '#e8f4f8', alpha: 0.24, width: 1.9, lit });
  drawSplashes(ctx, rng, 44, 280, 1580, 770, 895, '#e2eef0', 0.46);
  // wind-blown leaves
  for (let i = 0; i < 20; i++) {
    const x = lerp(520, 1520, rng());
    const y = lerp(380, 800, rng());
    const a = rng() * TAU;
    const s = lerp(5, 15, rng());
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(a);
    ctx.fillStyle = i % 3 ? 'rgba(26,42,30,0.9)' : 'rgba(132,112,60,0.72)';
    ctx.beginPath();
    ctx.ellipse(0, 0, s, s * 0.38, 0, 0, TAU);
    ctx.fill();
    if (i % 2) {
      ctx.strokeStyle = 'rgba(255,208,140,0.35)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(-s, 0);
      ctx.lineTo(s, 0);
      ctx.stroke();
    }
    ctx.restore();
  }

  // ---- foreground foliage: dark left/lower framing + lit right ----
  drawPalm(ctx, 36, 906, 570, 76, 141, { trunk: '#07100d', leaf: '#071511', leaf2: '#0c1e18', rim: '#f8e8bc', rimAlpha: 0.48, alpha: 0.98 });
  drawFern(ctx, 150, 902, 250, 142, '#06110e', '#f2ddb0', 0.48, 1);
  drawFern(ctx, 330, 904, 190, 143, '#07130f', '#ffc27a', 0.36, 0.95);
  drawPalm(ctx, 1620, 902, 500, -64, 144, { trunk: '#040c0a', leaf: '#051210', leaf2: '#081815', rim: '#ffc27a', rimAlpha: 0.46, alpha: 0.98 });
  drawFern(ctx, 1500, 902, 210, 145, '#040d0b', '#ffc27a', 0.42, 1);
  drawGrass(ctx, rng, 0, 560, 900, 40, 128, 58, '#06110e', '#f2ddb0', 0.42);
  drawGrass(ctx, rng, 1160, 1600, 900, 30, 96, 36, '#040d0b', '#ffb46a', 0.42);

  // atmospheric veil: storm mist rolling in from the right
  softEllipse(ctx, 900, 770, 560, 64, '#9bbcc4', 0.2, 'screen');
  softEllipse(ctx, 1280, 730, 460, 56, '#ffc078', 0.16, 'screen');
  softEllipse(ctx, 360, 840, 420, 52, '#d9cda8', 0.16, 'screen');
  // light shafts through the left canopy (soft, low-contrast)
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  for (let i = 0; i < 6; i++) {
    const x = 70 + i * 92;
    ctx.fillStyle = lin(ctx, x, 150, x + 280, 780, [[0, 'rgba(255,238,196,0.14)'], [0.55, 'rgba(255,228,170,0.06)'], [1, 'rgba(255,220,160,0)']]);
    ctx.beginPath();
    ctx.moveTo(x, 140);
    ctx.lineTo(x + 22, 140);
    ctx.lineTo(x + 320, 780);
    ctx.lineTo(x + 220, 780);
    ctx.closePath();
    ctx.fill();
    // faint secondary edge to soften the beam
    ctx.fillStyle = lin(ctx, x - 30, 160, x + 250, 760, [[0, 'rgba(255,238,196,0.08)'], [1, 'rgba(255,220,160,0)']]);
    ctx.beginPath();
    ctx.moveTo(x + 30, 150);
    ctx.lineTo(x + 44, 150);
    ctx.lineTo(x + 330, 760);
    ctx.lineTo(x + 280, 760);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // ---- grade ----
  ctx.save();
  ctx.globalCompositeOperation = 'soft-light';
  ctx.fillStyle = lin(ctx, 0, 0, W, H, [[0, 'rgba(255,228,172,0.3)'], [0.46, 'rgba(60,80,74,0.1)'], [1, 'rgba(8,28,42,0.6)']]);
  ctx.fillRect(0, 0, W, H);
  ctx.restore();
  paintVignette(ctx, { strength: 0.72, cx: 0.56, cy: 0.46, rx: 0.74 });
  paintScrim(ctx, { left: 0.66, leftStop: 0.56, bottom: 0.68, bottomStart: 0.62, top: 0.28 });
  paintGrain(ctx, 0.15, 1201);
}

/* ============================================================================
 * 16. CHAPTER 2 — AFTER HOURS: visitor center lobby at night, raptors inside
 * ========================================================================== */

function paintChapter2(ctx: Ctx): void {
  const rng = makeRng(2202);
  // ---- interior base ----
  ctx.fillStyle = lin(ctx, 0, 0, 0, 900, [[0, '#080d0e'], [0.4, '#0d1515'], [0.68, '#0c1514'], [1, '#040807']]);
  ctx.fillRect(0, 0, W, H);
  // warm ambient wash from lamps
  softEllipse(ctx, 980, 320, 720, 360, '#a0622c', 0.42, 'screen');
  softEllipse(ctx, 540, 390, 460, 270, '#7a4a22', 0.32, 'screen');
  softEllipse(ctx, 980, 500, 460, 190, '#d9934e', 0.22, 'screen');
  // cold window spill
  softEllipse(ctx, 1140, 300, 540, 320, '#356878', 0.34, 'screen');

  // ---- giant glazed wall to the storm (x 700..1520, y 96..548) ----
  ctx.save();
  // window opening
  ctx.beginPath();
  ctx.rect(700, 96, 826, 460);
  ctx.clip();
  // night outside
  ctx.fillStyle = lin(ctx, 0, 96, 0, 556, [[0, '#071219'], [0.44, '#0f2830'], [0.72, '#173a40'], [1, '#0a1a1c']]);
  ctx.fillRect(700, 96, 826, 460);
  // distant grounds & hedge silhouettes
  ctx.fillStyle = '#061013';
  ctx.beginPath();
  ctx.moveTo(700, 500);
  ctx.bezierCurveTo(820, 456, 900, 468, 980, 448);
  ctx.bezierCurveTo(1080, 424, 1160, 446, 1250, 456);
  ctx.bezierCurveTo(1350, 466, 1440, 438, 1520, 446);
  ctx.lineTo(1520, 560);
  ctx.lineTo(700, 560);
  ctx.closePath();
  ctx.fill();
  drawCanopy(ctx, 690, 1540, 520, 40, 110, 71, '#040d0e', '#5f8a94', 0.42, 1, 1160, 420, '#a9d2de');
  // rain outside
  drawRain(ctx, rng, { count: 190, x0: 700, x1: 1530, y0: 70, y1: 560, lenMin: 26, lenMax: 76, angle: 0.24, color: '#bfd9e0', alpha: 0.24, width: 1.4, lit: [{ x: 1180, y: 240, r: 220, color: '#e2f4f8' }] });
  // lightning outside
  softEllipse(ctx, 1200, 220, 320, 200, '#a9d0dc', 0.52, 'screen');
  drawLightning(ctx, 1280, 74, 1176, 392, 51, { color: '#d7eef6', core: '#fbffff', width: 3.4, glow: 1.05, branches: 4 });
  drawLightning(ctx, 1146, 120, 1082, 360, 52, { color: '#9fc6d4', core: '#e9f6fa', width: 1.5, glow: 0.5, branches: 2 });
  // wet terrace reflection outside
  softEllipse(ctx, 1120, 520, 360, 40, '#6f9aa4', 0.3, 'screen');
  ctx.restore();

  // mullions & frame
  ctx.save();
  ctx.strokeStyle = '#0a1110';
  ctx.lineWidth = 18;
  ctx.strokeRect(700, 96, 826, 460);
  ctx.lineWidth = 11;
  for (const mx of [904, 1108, 1312]) {
    ctx.beginPath();
    ctx.moveTo(mx, 96);
    ctx.lineTo(mx, 556);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(700, 268);
  ctx.lineTo(1526, 268);
  ctx.moveTo(700, 420);
  ctx.lineTo(1526, 420);
  ctx.stroke();
  // cold rim on mullions
  ctx.strokeStyle = 'rgba(150,196,204,0.42)';
  ctx.lineWidth = 2.4;
  for (const mx of [904, 1108, 1312]) {
    ctx.beginPath();
    ctx.moveTo(mx - 6, 100);
    ctx.lineTo(mx - 6, 552);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(704, 100);
  ctx.lineTo(1522, 100);
  ctx.stroke();
  // curtain edges
  ctx.fillStyle = '#0a0f0e';
  ctx.beginPath();
  ctx.moveTo(700, 96);
  ctx.lineTo(744, 96);
  ctx.bezierCurveTo(736, 240, 756, 400, 736, 556);
  ctx.lineTo(700, 556);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(1526, 96);
  ctx.lineTo(1486, 96);
  ctx.bezierCurveTo(1496, 240, 1476, 400, 1492, 556);
  ctx.lineTo(1526, 556);
  ctx.closePath();
  ctx.fill();
  // curtain warm rim
  ctx.strokeStyle = 'rgba(255,196,120,0.42)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(744, 96);
  ctx.bezierCurveTo(736, 240, 756, 400, 736, 556);
  ctx.stroke();
  ctx.restore();

  // cold light pooling on the floor from the glazing
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  ctx.fillStyle = lin(ctx, 0, 560, 0, 900, [[0, 'rgba(130,188,202,0.42)'], [0.5, 'rgba(96,148,160,0.18)'], [1, 'rgba(70,110,120,0)']]);
  ctx.beginPath();
  ctx.moveTo(740, 560);
  ctx.lineTo(1500, 560);
  ctx.lineTo(1600, 900);
  ctx.lineTo(920, 900);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // ---- left wall: dark timber, corridor arch, stairs, alarm ----
  ctx.save();
  // wall panels
  ctx.fillStyle = '#0c1211';
  ctx.fillRect(0, 0, 700, 600);
  for (let i = 0; i < 5; i++) {
    const x = 40 + i * 130;
    ctx.fillStyle = i % 2 ? '#0d1514' : '#0b1211';
    ctx.fillRect(x, 120, 118, 440);
    ctx.strokeStyle = 'rgba(0,0,0,0.7)';
    ctx.lineWidth = 4;
    ctx.strokeRect(x, 120, 118, 440);
    ctx.strokeStyle = 'rgba(160,116,66,0.14)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x + 8, 126);
    ctx.lineTo(x + 8, 554);
    ctx.stroke();
  }
  // wainscot rail
  ctx.fillStyle = '#0a100f';
  ctx.fillRect(0, 540, 700, 26);
  ctx.strokeStyle = 'rgba(190,140,80,0.34)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, 540);
  ctx.lineTo(700, 540);
  ctx.stroke();
  // corridor arch (dark, with faint eyes)
  ctx.fillStyle = '#020505';
  ctx.beginPath();
  ctx.moveTo(72, 604);
  ctx.lineTo(72, 356);
  ctx.bezierCurveTo(72, 286, 124, 244, 190, 244);
  ctx.bezierCurveTo(256, 244, 308, 286, 308, 356);
  ctx.lineTo(308, 604);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#1c2a26';
  ctx.lineWidth = 12;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,196,120,0.3)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(82, 590);
  ctx.lineTo(82, 360);
  ctx.bezierCurveTo(82, 298, 128, 256, 190, 256);
  ctx.stroke();
  // glowing eyes in the dark corridor
  for (const [ex, ey] of [[172, 434], [200, 438]] as Array<[number, number]>) {
    softEllipse(ctx, ex, ey, 24, 16, '#ffc24a', 0.32, 'screen');
    ctx.fillStyle = '#ffd260';
    ctx.beginPath();
    ctx.ellipse(ex, ey, 7, 4.4, -0.12, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#1a1206';
    ctx.beginPath();
    ctx.ellipse(ex, ey, 2.4, 4, 0, 0, TAU);
    ctx.fill();
  }
  // red alarm beacon above the arch
  ctx.fillStyle = '#1a0e0c';
  ctx.beginPath();
  ctx.roundRect(166, 196, 48, 22, 5);
  ctx.fill();
  ctx.fillStyle = '#ff5a3a';
  ctx.beginPath();
  ctx.roundRect(172, 214, 36, 18, 6);
  ctx.fill();
  softEllipse(ctx, 190, 222, 28, 16, '#ffd0b0', 0.9, 'screen');
  glow(ctx, 190, 222, 160, '#ff5030', 0.46, 'screen');
  // gentle warm wash on the stairwell side
  softEllipse(ctx, 480, 470, 220, 140, '#c98844', 0.16, 'screen');
  // red light streak on the wall/floor
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  ctx.fillStyle = lin(ctx, 190, 230, 420, 740, [[0, 'rgba(255,80,50,0.28)'], [0.5, 'rgba(255,70,44,0.1)'], [1, 'rgba(255,70,44,0)']]);
  ctx.beginPath();
  ctx.moveTo(200, 230);
  ctx.lineTo(240, 230);
  ctx.lineTo(540, 900);
  ctx.lineTo(360, 900);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  // wall sconce
  ctx.fillStyle = '#15120c';
  ctx.beginPath();
  ctx.roundRect(374, 344, 16, 40, 5);
  ctx.fill();
  softEllipse(ctx, 382, 350, 22, 18, '#ffe2a6', 0.95, 'screen');
  glow(ctx, 382, 350, 130, '#ffb45a', 0.44, 'screen');

  // banner: original visitor center identity
  ctx.save();
  ctx.translate(470, 246);
  ctx.rotate(-0.014);
  ctx.fillStyle = '#0d1816';
  ctx.beginPath();
  ctx.roundRect(-104, -58, 208, 118, 5);
  ctx.fill();
  ctx.strokeStyle = 'rgba(190,140,80,0.68)';
  ctx.lineWidth = 3.4;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,214,140,0.28)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.roundRect(-95, -49, 190, 100, 3);
  ctx.stroke();
  // small storm-claw emblem
  ctx.strokeStyle = '#e8b25a';
  ctx.lineWidth = 3.4;
  ctx.lineCap = 'round';
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.moveTo(-60 + i * 16, -24);
    ctx.quadraticCurveTo(-44 + i * 16, 2, -24 + i * 16, 18);
    ctx.stroke();
  }
  drawText(ctx, 'VISITOR CENTER', 22, -12, { font: '700 21px Georgia, "Times New Roman", serif', align: 'center', color: '#f2d49a', stroke: '#0a0f0d', strokeW: 4 });
  drawText(ctx, '游 客 中 心', 22, 16, { font: '600 15px Georgia, "Songti SC", "STSong", serif', align: 'center', color: '#d9b67c' });
  drawText(ctx, 'NUBLAR · 1993', 22, 38, { font: '600 10px Georgia, serif', align: 'center', color: '#a98a5c' });
  ctx.restore();
  ctx.restore();

  // ---- ceiling: beams & warm pendant lamps ----
  ctx.save();
  ctx.fillStyle = '#040808';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(W, 0);
  ctx.lineTo(W, 74);
  ctx.bezierCurveTo(1300, 96, 900, 84, 620, 102);
  ctx.bezierCurveTo(380, 112, 160, 108, 0, 120);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(160,120,70,0.28)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, 118);
  ctx.bezierCurveTo(160, 106, 380, 110, 620, 100);
  ctx.bezierCurveTo(900, 82, 1300, 94, 1600, 72);
  ctx.stroke();
  // beams
  ctx.strokeStyle = '#050a09';
  ctx.lineWidth = 26;
  for (const bx of [520, 900, 1280]) {
    ctx.beginPath();
    ctx.moveTo(bx, 0);
    ctx.lineTo(bx - 26, 100);
    ctx.stroke();
  }
  // pendant lamps
  const pendants: Array<[number, number, number]> = [[430, 210, 1], [760, 176, 1.1], [1080, 150, 1.2], [1400, 190, 1]];
  for (const [px, py, k] of pendants) {
    ctx.strokeStyle = '#070c0b';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(px, 78);
    ctx.lineTo(px, py - 26 * k);
    ctx.stroke();
    // shade
    ctx.fillStyle = '#101512';
    ctx.beginPath();
    ctx.moveTo(px - 34 * k, py - 4 * k);
    ctx.quadraticCurveTo(px - 26 * k, py - 34 * k, px, py - 36 * k);
    ctx.quadraticCurveTo(px + 26 * k, py - 34 * k, px + 34 * k, py - 4 * k);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,206,140,0.5)';
    ctx.lineWidth = 2.4;
    ctx.stroke();
    // bulb & glow
    softEllipse(ctx, px, py + 4, 22 * k, 13 * k, '#fff2cc', 0.98, 'screen');
    glow(ctx, px, py + 12, 210 * k, '#ffb96a', 0.58, 'screen');
    glow(ctx, px, py + 12, 80 * k, '#ffe0a8', 0.82, 'screen');
    // volumetric cone
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.fillStyle = lin(ctx, px, py, px, py + 440, [[0, 'rgba(255,210,146,0.34)'], [0.55, 'rgba(255,194,124,0.11)'], [1, 'rgba(255,180,100,0)']]);
    ctx.beginPath();
    ctx.moveTo(px - 22 * k, py + 8);
    ctx.lineTo(px + 22 * k, py + 8);
    ctx.lineTo(px + 190 * k, py + 470);
    ctx.lineTo(px - 190 * k, py + 470);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();

  // ---- back wall dressing behind the desk: key rack, shelves, framed map ----
  ctx.save();
  // dark wood back wall between stairs and window
  ctx.fillStyle = '#0b1312';
  ctx.fillRect(320, 380, 390, 250);
  // key rack / cubbies with warm pin lights
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 8; c++) {
      const x = 356 + c * 38;
      const y = 408 + r * 44;
      ctx.fillStyle = '#0e1817';
      ctx.beginPath();
      ctx.roundRect(x, y, 30, 34, 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.7)';
      ctx.lineWidth = 2.4;
      ctx.stroke();
      if ((r * 8 + c) % 3 !== 0) {
        softEllipse(ctx, x + 15, y + 8, 9, 6, '#ffd08a', 0.6, 'screen');
        ctx.fillStyle = rng() > 0.5 ? '#c9a15a' : '#a8823f';
        ctx.fillRect(x + 13, y + 10, 4, 13);
      }
    }
  }
  // framed original survey map
  ctx.save();
  ctx.translate(536, 372);
  ctx.rotate(-0.02);
  ctx.fillStyle = '#0a1210';
  ctx.fillRect(-88, -62, 176, 124);
  ctx.strokeStyle = '#8a6a3a';
  ctx.lineWidth = 5;
  ctx.strokeRect(-88, -62, 176, 124);
  ctx.fillStyle = '#17231f';
  ctx.fillRect(-78, -52, 156, 104);
  ctx.strokeStyle = 'rgba(232,200,140,0.55)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-66, 14);
  ctx.bezierCurveTo(-40, -18, -8, -8, 6, 8);
  ctx.bezierCurveTo(22, 26, 48, 18, 64, -8);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(232,200,140,0.28)';
  ctx.lineWidth = 1.4;
  for (let i = 0; i < 4; i++) {
    ctx.beginPath();
    ctx.ellipse(0, 4, 30 + i * 12, 18 + i * 8, -0.2, 0, TAU);
    ctx.stroke();
  }
  drawText(ctx, 'ISLA NUBLAR', 0, 40, { font: '700 12px Georgia, serif', align: 'center', color: '#e2c48a', alpha: 0.85 });
  ctx.restore();
  ctx.restore();

  // ---- staircase at left-center leading up into shadow ----
  ctx.save();
  ctx.fillStyle = '#080e0d';
  ctx.beginPath();
  ctx.moveTo(350, 600);
  ctx.lineTo(350, 456);
  ctx.lineTo(668, 384);
  ctx.lineTo(668, 420);
  ctx.lineTo(420, 490);
  ctx.lineTo(420, 600);
  ctx.closePath();
  ctx.fill();
  // steps
  for (let i = 0; i < 7; i++) {
    const x = 360 + i * 44;
    const y = 590 - i * 24;
    ctx.fillStyle = i % 2 ? '#0c1514' : '#0a1211';
    ctx.beginPath();
    ctx.roundRect(x, y, 72, 12, 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,196,120,0.36)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(x + 4, y + 1);
    ctx.lineTo(x + 68, y + 1);
    ctx.stroke();
    // warm stair nosing glow
    softEllipse(ctx, x + 36, y, 36, 6, '#ffbe78', 0.28, 'screen');
  }
  // handrail
  ctx.strokeStyle = '#0a1110';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.moveTo(360, 520);
  ctx.lineTo(680, 436);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,204,140,0.6)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(362, 516);
  ctx.lineTo(678, 432);
  ctx.stroke();
  for (let i = 0; i < 7; i++) {
    const x = 380 + i * 44;
    const yTop = 520 - i * 16.6;
    ctx.strokeStyle = '#0a1110';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(x, yTop);
    ctx.lineTo(x, 592 - i * 24);
    ctx.stroke();
  }
  ctx.restore();

  // ---- polished floor ----
  ctx.save();
  ctx.fillStyle = lin(ctx, 0, 590, 0, 900, [[0, '#101b19'], [0.4, '#0b1413'], [1, '#040808']]);
  ctx.beginPath();
  ctx.moveTo(0, 604);
  ctx.bezierCurveTo(300, 588, 600, 586, 860, 592);
  ctx.bezierCurveTo(1140, 598, 1400, 590, 1600, 576);
  ctx.lineTo(1600, 900);
  ctx.lineTo(0, 900);
  ctx.closePath();
  ctx.fill();
  // floor tile seams in perspective
  ctx.strokeStyle = 'rgba(0,0,0,0.55)';
  ctx.lineWidth = 3;
  for (let i = 0; i < 9; i++) {
    const x = 80 + i * 190;
    ctx.beginPath();
    ctx.moveTo(720 + (x - 720) * 0.34, 594);
    ctx.lineTo(x - 120, 900);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(0, 668);
  ctx.lineTo(1600, 660);
  ctx.moveTo(0, 752);
  ctx.lineTo(1600, 742);
  ctx.moveTo(0, 850);
  ctx.lineTo(1600, 838);
  ctx.stroke();
  // warm pools from the pendants on the polished floor
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  softEllipse(ctx, 430, 720, 200, 54, '#ffc47a', 0.24);
  softEllipse(ctx, 760, 700, 240, 64, '#ffc47a', 0.28);
  softEllipse(ctx, 1080, 690, 220, 64, '#ffc47a', 0.26);
  softEllipse(ctx, 1400, 720, 200, 56, '#ffc47a', 0.22);
  ctx.restore();
  // reflections: warm lamps, cold glass, red alarm
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  softEllipse(ctx, 430, 760, 110, 120, '#ffb96a', 0.2);
  softEllipse(ctx, 760, 740, 130, 140, '#ffb96a', 0.22);
  softEllipse(ctx, 1080, 730, 130, 150, '#ffb96a', 0.2);
  softEllipse(ctx, 1140, 700, 300, 100, '#6ea8b8', 0.22);
  softEllipse(ctx, 240, 780, 150, 80, '#ff5030', 0.16);
  softEllipse(ctx, 980, 820, 300, 70, '#ffbe72', 0.22);
  ctx.restore();
  ctx.restore();

  // ---- potted palms flanking the lobby ----
  ctx.save();
  // planter
  ctx.fillStyle = '#0b1211';
  ctx.beginPath();
  ctx.roundRect(660, 590, 92, 72, 6);
  ctx.fill();
  ctx.strokeStyle = 'rgba(190,140,80,0.45)';
  ctx.lineWidth = 3;
  ctx.stroke();
  drawPalm(ctx, 706, 598, 250, 12, 151, { trunk: '#101b17', leaf: '#12271f', leaf2: '#1a3529', rim: '#ffc98a', rimAlpha: 0.5, alpha: 0.96, fronds: 9 });
  ctx.restore();

  // ---- raptor #1: standing on the reception desk ----
  // reception desk (front + top) x 740..1260
  ctx.save();
  // under-desk darkness
  ctx.fillStyle = '#050909';
  ctx.fillRect(748, 560, 520, 84);
  // desk front: dark walnut slats
  ctx.fillStyle = lin(ctx, 0, 500, 0, 640, [[0, '#241a11'], [0.4, '#17110b'], [1, '#0a0806']]);
  ctx.beginPath();
  ctx.roundRect(740, 498, 528, 138, 5);
  ctx.fill();
  for (let i = 0; i < 16; i++) {
    ctx.strokeStyle = 'rgba(0,0,0,0.6)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(756 + i * 32, 510);
    ctx.lineTo(756 + i * 32, 634);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,196,120,0.16)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(760 + i * 32, 512);
    ctx.lineTo(760 + i * 32, 632);
    ctx.stroke();
  }
  // brass kick plate
  ctx.fillStyle = lin(ctx, 0, 616, 0, 636, [[0, '#c99a4e'], [0.5, '#8a6a34'], [1, '#4a3720']]);
  ctx.fillRect(746, 618, 516, 16);
  // counter top
  ctx.fillStyle = lin(ctx, 0, 472, 0, 500, [[0, '#d9a860'], [0.32, '#8a5e2e'], [1, '#3a2716']]);
  ctx.beginPath();
  ctx.roundRect(730, 472, 550, 28, 5);
  ctx.fill();
  ctx.strokeStyle = '#070b0a';
  ctx.lineWidth = 4;
  ctx.stroke();
  // top highlight
  ctx.strokeStyle = 'rgba(255,230,180,0.72)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(740, 476);
  ctx.lineTo(1270, 476);
  ctx.stroke();
  // desk items: lamp, ledger, phone, bell
  ctx.fillStyle = '#0d1311';
  ctx.beginPath();
  ctx.roundRect(1190, 430, 46, 46, 5);
  ctx.fill();
  softEllipse(ctx, 1212, 436, 42, 26, '#fff2cc', 0.98, 'screen');
  glow(ctx, 1212, 444, 180, '#ffb96a', 0.64, 'screen');
  softEllipse(ctx, 1120, 470, 220, 44, '#ffd08a', 0.28, 'screen');
  ctx.fillStyle = '#1a130c';
  ctx.beginPath();
  ctx.roundRect(1212, 468, 8, 10, 2);
  ctx.fill();
  // ledger & phone
  ctx.fillStyle = '#e2d2aa';
  ctx.beginPath();
  ctx.roundRect(788, 462, 82, 12, 2);
  ctx.fill();
  ctx.strokeStyle = '#0a0e0c';
  ctx.lineWidth = 2.4;
  ctx.stroke();
  ctx.fillStyle = '#101613';
  ctx.beginPath();
  ctx.roundRect(1066, 460, 74, 16, 5);
  ctx.fill();
  ctx.beginPath();
  ctx.roundRect(1078, 452, 50, 12, 5);
  ctx.fill();
  ctx.restore();

  // raptor #1 (on the desk, facing left)
  drawRaptor(ctx, { x: 900, y: 240, s: 0.73, top: '#232a21', mid: '#121813', rim: '#cfe6ee', warm: '#ffb060', eye: '#ffc24a', alpha: 1 });
  glow(ctx, 980, 308, 48, '#ffc24a', 0.4, 'screen');
  // red rim kiss on the desk raptor from the alarm
  softEllipse(ctx, 940, 380, 110, 60, '#ff5030', 0.14, 'screen');

  // ---- foreground raptor #2 (crouched on the polished floor, right) ----
  // floor shadow & reflection
  softEllipse(ctx, 1290, 846, 250, 34, '#000000', 0.72);
  softEllipse(ctx, 1300, 792, 180, 60, '#ffb060', 0.14, 'screen');
  drawRaptor(ctx, { x: 1092, y: 568, s: 1.0, top: '#222920', mid: '#0f1512', rim: '#ffc27a', warm: '#ff6a3a', eye: '#ffd05a', alpha: 1 });
  glow(ctx, 1272, 660, 50, '#ffc24a', 0.36, 'screen');
  // warm rim along back & head (from lamps / alarm)
  softEllipse(ctx, 1330, 700, 140, 70, '#ff8a4a', 0.16, 'screen');

  // ---- floor dressing: scattered papers, dropped flashlight, wet footprints ----
  ctx.save();
  // papers
  for (let i = 0; i < 9; i++) {
    const x = 420 + i * 90 + (rng() - 0.5) * 40;
    const y = 720 + rng() * 130;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate((rng() - 0.5) * 1.1);
    ctx.fillStyle = i % 3 ? 'rgba(214,202,170,0.86)' : 'rgba(190,178,148,0.8)';
    ctx.beginPath();
    ctx.roundRect(-22, -15, 44, 30, 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(40,34,24,0.6)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-14, -6);
    ctx.lineTo(14, -6);
    ctx.moveTo(-14, 2);
    ctx.lineTo(8, 2);
    ctx.stroke();
    ctx.restore();
  }
  // dropped flashlight, warm beam raking across the floor
  ctx.save();
  ctx.translate(430, 806);
  ctx.rotate(-0.14);
  ctx.fillStyle = '#0a0f0d';
  ctx.beginPath();
  ctx.roundRect(-34, -9, 68, 18, 6);
  ctx.fill();
  ctx.fillStyle = '#c99a4e';
  ctx.beginPath();
  ctx.roundRect(20, -11, 18, 22, 5);
  ctx.fill();
  softEllipse(ctx, 44, 0, 26, 14, '#fff2cc', 0.96, 'screen');
  glow(ctx, 44, 0, 90, '#ffc46a', 0.6, 'screen');
  ctx.restore();
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  ctx.fillStyle = lin(ctx, 474, 814, 900, 900, [[0, 'rgba(255,214,150,0.42)'], [0.5, 'rgba(255,196,120,0.16)'], [1, 'rgba(255,180,90,0)']]);
  ctx.beginPath();
  ctx.moveTo(468, 800);
  ctx.lineTo(486, 826);
  ctx.lineTo(980, 900);
  ctx.lineTo(760, 900);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  ctx.restore();

  // ---- atmosphere: haze, dust, tint, vignette, scrim ----
  softEllipse(ctx, 980, 520, 520, 130, '#ffc078', 0.14, 'screen');
  softEllipse(ctx, 620, 640, 460, 100, '#93b6be', 0.14, 'screen');
  // dust motes in lamp light
  for (let i = 0; i < 46; i++) {
    const x = lerp(420, 1420, rng());
    const y = lerp(160, 640, rng());
    softEllipse(ctx, x, y, lerp(1.4, 3.6, rng()), lerp(1.4, 3.6, rng()), '#ffe2b0', lerp(0.14, 0.5, rng()), 'screen');
  }
  // rain streaks across the glass interior side
  drawRain(ctx, rng, { count: 70, x0: 720, x1: 1520, y0: 110, y1: 540, lenMin: 20, lenMax: 60, angle: 0.22, color: '#cfe4ea', alpha: 0.18, width: 1.4 });
  // red emergency wash on the left
  softEllipse(ctx, 210, 360, 280, 240, '#ff5030', 0.16, 'screen');
  // warm bloom over the lobby
  softEllipse(ctx, 900, 430, 420, 240, '#ffbe72', 0.16, 'screen');
  softEllipse(ctx, 1160, 590, 300, 90, '#ffc47a', 0.16, 'screen');

  // ---- grade ----
  ctx.save();
  ctx.globalCompositeOperation = 'soft-light';
  ctx.fillStyle = lin(ctx, 0, 0, W, H, [[0, 'rgba(10,28,34,0.58)'], [0.5, 'rgba(40,36,24,0.12)'], [1, 'rgba(134,78,30,0.46)']]);
  ctx.fillRect(0, 0, W, H);
  ctx.restore();
  paintVignette(ctx, { strength: 0.78, cx: 0.58, cy: 0.48, rx: 0.74 });
  paintScrim(ctx, { left: 0.8, leftStop: 0.56, bottom: 0.68, bottomStart: 0.66, top: 0.34 });
  paintGrain(ctx, 0.15, 1202);
}

/* ============================================================================
 * 17. CHAPTER 3 — BEFORE DAWN: dock battle, lure tower, ferry, breaking light
 * ========================================================================== */

function paintChapter3(ctx: Ctx): void {
  const rng = makeRng(2303);
  // ---- base (solid) & pre-dawn sky ----
  ctx.fillStyle = '#04090d';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = lin(ctx, 0, 0, 0, 664, [
    [0, '#050b16'], [0.2, '#0a1424'], [0.4, '#12263a'], [0.56, '#234050'], [0.7, '#5c5348'], [0.81, '#b9783e'], [0.9, '#f0a85a'], [1, '#ffcf8a'],
  ]);
  ctx.fillRect(0, 0, W, 690);
  // dawn glow on the horizon right
  softEllipse(ctx, 1370, 514, 600, 250, '#ffb866', 0.66, 'screen');
  softEllipse(ctx, 1430, 508, 300, 140, '#ffe2a8', 0.66, 'screen');
  softEllipse(ctx, 520, 430, 480, 230, '#1e3d4e', 0.5, 'screen');

  // ---- storm clouds: dark masses with warm dawn-lit underbellies ----
  cloudMass(ctx, rng, { x0: -120, x1: 1720, yBase: 120, ySpread: 170, count: 20, rMin: 130, rMax: 300, dark: '#040a12', mid: '#0b1a26', light: '#456a7c', lightX: 1320, lightY: 300, alpha: 0.95 });
  cloudMass(ctx, rng, { x0: 420, x1: 1740, yBase: 300, ySpread: 130, count: 16, rMin: 100, rMax: 250, dark: '#0a1620', mid: '#1e3240', light: '#ffb86a', lightX: 1380, lightY: 430, alpha: 0.9 });
  cloudMass(ctx, rng, { x0: 680, x1: 1700, yBase: 426, ySpread: 70, count: 14, rMin: 70, rMax: 170, dark: '#3a2c26', mid: '#6e4a34', light: '#ffcf90', lightX: 1400, lightY: 470, alpha: 0.84 });
  cloudWisps(ctx, rng, 120, 1600, 220, 430, 12, '#5b7f8f', 0.22);
  cloudWisps(ctx, rng, 700, 1600, 380, 490, 12, '#ffbe7a', 0.28);
  // distant lightning fading on the left
  softEllipse(ctx, 460, 180, 300, 190, '#9fc6d4', 0.26, 'screen');
  drawLightning(ctx, 520, 40, 438, 350, 61, { color: '#a9c9d6', core: '#e8f5f9', width: 2.0, glow: 0.56, branches: 2 });
  drawLightning(ctx, 640, 90, 590, 340, 62, { color: '#8fb2be', core: '#d8ebf0', width: 1.3, glow: 0.34, branches: 1 });

  // ---- far shore / headland silhouette ----
  ctx.fillStyle = lin(ctx, 0, 430, 0, 580, [[0, '#152832'], [1, '#0a171c']]);
  ctx.beginPath();
  ctx.moveTo(0, 520);
  ctx.bezierCurveTo(140, 486, 280, 498, 420, 480);
  ctx.bezierCurveTo(560, 462, 660, 478, 760, 494);
  ctx.bezierCurveTo(900, 480, 1020, 462, 1160, 470);
  ctx.bezierCurveTo(1300, 478, 1420, 462, 1600, 478);
  ctx.lineTo(1600, 580);
  ctx.lineTo(0, 580);
  ctx.closePath();
  ctx.fill();
  drawCanopy(ctx, -40, 1000, 548, 30, 86, 73, '#071415', '#5f8a94', 0.4, 1, 700, 520, '#ffb86a');
  drawCanopy(ctx, 980, 1640, 552, 30, 96, 75, '#071314', '#ffbe7a', 0.42, 1, 1400, 520, '#ffd08a');

  // ---- sea (covers to the bottom so nothing leaks) ----
  ctx.fillStyle = lin(ctx, 0, 520, 0, 900, [[0, '#3e4238'], [0.12, '#263b3b'], [0.32, '#142c30'], [0.58, '#0a1c1f'], [1, '#040a0b']]);
  ctx.fillRect(0, 520, W, 380);
  // golden dawn path on the water
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  ctx.fillStyle = lin(ctx, 0, 520, 0, 700, [[0, 'rgba(255,214,154,0.76)'], [0.5, 'rgba(255,182,112,0.34)'], [1, 'rgba(255,160,90,0)']]);
  ctx.beginPath();
  ctx.moveTo(1290, 520);
  ctx.lineTo(1510, 520);
  ctx.lineTo(1620, 720);
  ctx.lineTo(1140, 720);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  // wave glints
  for (let i = 0; i < 70; i++) {
    const y = 526 + i * 3.4 + rng() * 3;
    const cx = lerp(60, 1600, rng());
    const w = lerp(18, 96, rng());
    const warm = cx > 900;
    softEllipse(ctx, cx, y, w, 2.3, warm ? '#ffd494' : '#8fb6be', warm ? lerp(0.24, 0.5, rng()) : lerp(0.12, 0.3, rng()), 'screen');
  }
  softEllipse(ctx, 900, 560, 620, 54, '#ffb86a', 0.24, 'screen');
  softEllipse(ctx, 1400, 555, 320, 46, '#ffe0a8', 0.38, 'screen');
  // pale foam lines toward the shore
  for (let i = 0; i < 8; i++) {
    const y = 620 + i * 16;
    ctx.strokeStyle = rgba('#ffd8ac', 0.1 - i * 0.01);
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    for (let x = 60; x <= 1540; x += 26) {
      const yy = y + Math.sin(x * 0.014 + i * 1.4) * 4 + Math.sin(x * 0.031 + i) * 2;
      if (x === 60) ctx.moveTo(x, yy);
      else ctx.lineTo(x, yy);
    }
    ctx.stroke();
  }

  // ---- dock & ferry (right) ----
  ctx.save();
  // pier deck
  ctx.fillStyle = '#0a1312';
  ctx.beginPath();
  ctx.moveTo(1194, 606);
  ctx.lineTo(1600, 578);
  ctx.lineTo(1600, 630);
  ctx.lineTo(1194, 650);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,196,130,0.62)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(1198, 608);
  ctx.lineTo(1600, 580);
  ctx.stroke();
  // planks
  ctx.strokeStyle = 'rgba(0,0,0,0.68)';
  ctx.lineWidth = 3;
  for (let i = 0; i < 13; i++) {
    const x = 1204 + i * 32;
    const yTop = 606 - i * 2;
    ctx.beginPath();
    ctx.moveTo(x, yTop);
    ctx.lineTo(x, yTop + 44);
    ctx.stroke();
  }
  // posts
  for (let i = 0; i < 6; i++) {
    const x = 1214 + i * 68;
    const yTop = 634 - i * 4;
    ctx.fillStyle = '#070e0d';
    ctx.fillRect(x - 7, yTop, 14, 92);
    ctx.strokeStyle = 'rgba(255,196,130,0.44)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(x + 4, yTop + 4);
    ctx.lineTo(x + 4, yTop + 82);
    ctx.stroke();
    softEllipse(ctx, x, 648 - i * 4, 14, 6, '#ffc078', 0.36, 'screen');
  }
  // ferry: 晨星号 / MORNING STAR (original) with warm windows
  ctx.save();
  ctx.translate(1342, 482);
  // hull
  ctx.fillStyle = lin(ctx, 0, 40, 0, 124, [[0, '#1b2523'], [0.5, '#0e1616'], [1, '#050a0a']]);
  ctx.beginPath();
  ctx.moveTo(-8, 78);
  ctx.lineTo(4, 40);
  ctx.lineTo(92, 26);
  ctx.lineTo(206, 24);
  ctx.lineTo(262, 38);
  ctx.lineTo(278, 62);
  ctx.lineTo(272, 102);
  ctx.lineTo(222, 118);
  ctx.lineTo(40, 124);
  ctx.lineTo(4, 112);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,204,140,0.66)';
  ctx.lineWidth = 3.6;
  ctx.beginPath();
  ctx.moveTo(4, 42);
  ctx.lineTo(92, 28);
  ctx.lineTo(206, 26);
  ctx.lineTo(262, 40);
  ctx.stroke();
  // hull warm rim from dawn
  ctx.strokeStyle = 'rgba(255,180,110,0.58)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(278, 62);
  ctx.lineTo(272, 102);
  ctx.stroke();
  // cabin
  ctx.fillStyle = '#101a19';
  ctx.beginPath();
  ctx.moveTo(46, 40);
  ctx.lineTo(52, 0);
  ctx.lineTo(142, -10);
  ctx.lineTo(184, 8);
  ctx.lineTo(198, 36);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,204,140,0.52)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(52, 0);
  ctx.lineTo(142, -10);
  ctx.lineTo(184, 8);
  ctx.stroke();
  // warm windows
  const winPos: Array<[number, number, number, number]> = [[62, 12, 20, 16], [90, 10, 22, 18], [120, 8, 22, 18], [150, 10, 22, 16], [70, 60, 24, 18], [102, 58, 26, 20], [136, 56, 24, 20], [170, 58, 22, 18]];
  for (const [wx, wy, ww, wh] of winPos) {
    softEllipse(ctx, wx + ww / 2, wy + wh / 2, ww * 1.5, wh * 1.5, '#ffca80', 0.7, 'screen');
    ctx.fillStyle = '#ffdda0';
    ctx.beginPath();
    ctx.roundRect(wx, wy, ww, wh, 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(120,64,26,0.55)';
    ctx.fillRect(wx + ww * 0.5 - 1, wy, 2, wh);
  }
  // bridge
  ctx.fillStyle = '#0d1615';
  ctx.beginPath();
  ctx.moveTo(190, 36);
  ctx.lineTo(196, -18);
  ctx.lineTo(236, -22);
  ctx.lineTo(250, 0);
  ctx.lineTo(256, 36);
  ctx.closePath();
  ctx.fill();
  softEllipse(ctx, 222, -2, 28, 17, '#ffe2b0', 0.84, 'screen');
  ctx.fillStyle = '#ffdda0';
  ctx.beginPath();
  ctx.roundRect(210, -10, 26, 14, 2);
  ctx.fill();
  // funnel + smoke
  ctx.fillStyle = '#0b1211';
  ctx.beginPath();
  ctx.moveTo(128, -8);
  ctx.lineTo(132, -44);
  ctx.lineTo(160, -46);
  ctx.lineTo(164, -8);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#a52f24';
  ctx.fillRect(131, -36, 30, 8);
  for (let i = 0; i < 9; i++) {
    softEllipse(ctx, 140 - i * 24, -56 - i * 14, 34 + i * 10, 22 + i * 6, i < 4 ? '#6b6258' : '#4a5350', 0.32 - i * 0.026);
  }
  // mast + lights + flag
  ctx.strokeStyle = '#0a1211';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(248, -20);
  ctx.lineTo(260, -118);
  ctx.stroke();
  softEllipse(ctx, 260, -120, 26, 20, '#ffe2b0', 0.9, 'screen');
  glow(ctx, 260, -120, 90, '#ffd08a', 0.5, 'screen');
  ctx.fillStyle = '#ffd88a';
  ctx.beginPath();
  ctx.arc(260, -120, 6, 0, TAU);
  ctx.fill();
  // red port light
  softEllipse(ctx, 40, 76, 22, 14, '#ff6040', 0.9, 'screen');
  glow(ctx, 40, 76, 70, '#ff5030', 0.5, 'screen');
  // ship name
  drawText(ctx, '晨星号 · MORNING STAR', 144, 94, { font: '700 13.5px Georgia, "Songti SC", "STSong", serif', align: 'center', color: 'rgba(242,214,166,0.92)', stroke: '#0a0f0d', strokeW: 4 });
  // mooring lines
  ctx.strokeStyle = 'rgba(20,26,22,0.95)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(24, 104);
  ctx.quadraticCurveTo(-40, 120, -94, 150);
  ctx.moveTo(250, 100);
  ctx.quadraticCurveTo(280, 118, 300, 138);
  ctx.stroke();
  // searchlight beam from the ferry sweeping left over the water
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  ctx.fillStyle = lin(ctx, 240, -12, -260, 80, [[0, 'rgba(255,232,180,0.46)'], [0.5, 'rgba(255,210,150,0.17)'], [1, 'rgba(255,190,120,0)']]);
  ctx.beginPath();
  ctx.moveTo(238, -24);
  ctx.lineTo(250, -4);
  ctx.lineTo(-300, 150);
  ctx.lineTo(-250, 20);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  ctx.restore();
  // dock lamp posts
  const dockLamp = (lx: number, ly: number, k = 1): void => {
    ctx.save();
    ctx.strokeStyle = '#08100f';
    ctx.lineWidth = 7 * k;
    ctx.beginPath();
    ctx.moveTo(lx, ly + 34 * k);
    ctx.lineTo(lx, ly - 36 * k);
    ctx.stroke();
    ctx.fillStyle = '#0a1110';
    ctx.beginPath();
    ctx.roundRect(lx - 12 * k, ly - 46 * k, 24 * k, 14 * k, 4);
    ctx.fill();
    ctx.fillStyle = '#ffe6b0';
    ctx.beginPath();
    ctx.roundRect(lx - 8 * k, ly - 34 * k, 16 * k, 9 * k, 3);
    ctx.fill();
    softEllipse(ctx, lx, ly - 30 * k, 24 * k, 14 * k, '#fff2cc', 0.95, 'screen');
    glow(ctx, lx, ly - 30 * k, 110 * k, '#ffc46a', 0.52, 'screen');
    ctx.restore();
  };
  dockLamp(1222, 574, 1);
  dockLamp(1304, 564, 0.86);
  // cargo crates & drums on the dock
  ctx.save();
  ctx.fillStyle = '#1a211a';
  ctx.beginPath();
  ctx.roundRect(1236, 590, 62, 46, 3);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,200,140,0.44)';
  ctx.lineWidth = 2.4;
  ctx.stroke();
  ctx.strokeStyle = '#0a100d';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(1240, 600);
  ctx.lineTo(1294, 600);
  ctx.moveTo(1240, 622);
  ctx.lineTo(1294, 622);
  ctx.moveTo(1262, 592);
  ctx.lineTo(1262, 632);
  ctx.moveTo(1278, 592);
  ctx.lineTo(1278, 632);
  ctx.stroke();
  ctx.fillStyle = '#262d22';
  ctx.beginPath();
  ctx.roundRect(1302, 604, 42, 32, 3);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,200,140,0.38)';
  ctx.stroke();
  // drum
  ctx.fillStyle = '#3a2a24';
  ctx.beginPath();
  ctx.roundRect(1356, 584, 30, 42, 5);
  ctx.fill();
  ctx.fillStyle = '#a52f24';
  ctx.fillRect(1356, 596, 30, 8);
  ctx.restore();
  ctx.restore();

  // ---- lure station tower (center-right, above the T-Rex's head) ----
  ctx.save();
  ctx.translate(1126, 0);
  // lattice mast
  ctx.strokeStyle = '#070d0c';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.moveTo(0, 610);
  ctx.lineTo(14, 300);
  ctx.lineTo(34, 300);
  ctx.lineTo(48, 610);
  ctx.stroke();
  ctx.lineWidth = 4;
  for (let i = 0; i < 6; i++) {
    const y0 = 576 - i * 46;
    const w0 = 15 - i * 0.9;
    ctx.beginPath();
    ctx.moveTo(-1 - w0 * 0.2 + i * 2.2, y0);
    ctx.lineTo(12 + i * 2.2, y0 - 46);
    ctx.moveTo(49 - i * 2.2, y0);
    ctx.lineTo(36 + i * 2.2, y0 - 46);
    ctx.stroke();
  }
  // crossarm with floodlights
  ctx.fillStyle = '#08100f';
  ctx.beginPath();
  ctx.roundRect(-32, 296, 108, 14, 4);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,206,140,0.58)';
  ctx.lineWidth = 2.4;
  ctx.stroke();
  for (const [lx, ly, k] of [[-18, 280, 1], [58, 276, 1]] as Array<[number, number, number]>) {
    ctx.fillStyle = '#0a1110';
    ctx.beginPath();
    ctx.roundRect(lx - 17, ly - 14, 34, 26, 5);
    ctx.fill();
    ctx.fillStyle = '#ffe8b0';
    ctx.beginPath();
    ctx.roundRect(lx - 11, ly - 8, 22, 12, 4);
    ctx.fill();
    softEllipse(ctx, lx, ly, 28, 17, '#fff2cc', 0.96, 'screen');
    glow(ctx, lx, ly, 140, '#ffc46a', 0.58, 'screen');
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const dir = -1;
    ctx.fillStyle = lin(ctx, lx, ly, lx + dir * 260, ly + 280, [[0, 'rgba(255,214,150,0.44)'], [0.5, 'rgba(255,196,120,0.15)'], [1, 'rgba(255,180,90,0)']]);
    ctx.beginPath();
    ctx.moveTo(lx - 12, ly + 10);
    ctx.lineTo(lx + 12, ly + 10);
    ctx.lineTo(lx + dir * 420 + 130, ly + 420);
    ctx.lineTo(lx + dir * 420 - 170, ly + 420);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  // horn speaker
  ctx.fillStyle = '#0b1211';
  ctx.beginPath();
  ctx.moveTo(22, 300);
  ctx.lineTo(22, 350);
  ctx.lineTo(6, 372);
  ctx.lineTo(40, 372);
  ctx.lineTo(24, 350);
  ctx.closePath();
  ctx.fill();
  // beacon on top
  ctx.fillStyle = '#0b1110';
  ctx.beginPath();
  ctx.roundRect(14, 268, 22, 18, 4);
  ctx.fill();
  ctx.fillStyle = '#ff5b3d';
  ctx.beginPath();
  ctx.arc(25, 262, 7, 0, TAU);
  ctx.fill();
  softEllipse(ctx, 25, 262, 16, 12, '#ffd0b0', 0.9, 'screen');
  glow(ctx, 25, 262, 130, '#ff5030', 0.6, 'screen');
  // sign plate
  ctx.fillStyle = '#0b1513';
  ctx.beginPath();
  ctx.roundRect(-6, 400, 62, 34, 4);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,206,140,0.72)';
  ctx.lineWidth = 2.4;
  ctx.stroke();
  drawText(ctx, '诱饵站', 25, 423, { font: '700 15px Georgia, "Songti SC", "STSong", serif', align: 'center', color: '#ffd88a' });
  ctx.restore();

  // ---- broken electric fence & arcs between T-Rex and dock ----
  drawFenceRun(ctx, {
    x0: 180, y0: 702, x1: 1088, y1: 654, h0: 256, h1: 188, posts: 6, seed: 37,
    color: '#081010', rim: '#7fa2aa', rimAlpha: 0.5, meshAlpha: 0.34,
    lampAt: [1, 4], lampColor: '#ffc46a', lampR: 60, redAt: [4], redColor: '#ff5030', broken: true, alpha: 0.9,
  });
  // torn cables arcing at the broken post (x ≈ 720)
  softEllipse(ctx, 726, 552, 140, 110, '#cfe8f4', 0.38, 'screen');
  drawArc(ctx, 686, 650, 758, 534, 71, '#e6f6ff', 3.0);
  drawArc(ctx, 758, 534, 704, 448, 72, '#cfe8f4', 2.4);
  drawArc(ctx, 686, 650, 630, 584, 73, '#ffe2a8', 2.0);
  drawArc(ctx, 704, 448, 760, 392, 74, '#cfe8f4', 1.8);
  softEllipse(ctx, 700, 622, 90, 74, '#ffb86a', 0.38, 'screen');
  drawArc(ctx, 700, 640, 756, 566, 75, '#ffe2a8', 2.4);
  drawSparks(ctx, rng, 726, 548, 28, 110, '#ffe2a8', 0.9);
  drawSparks(ctx, rng, 696, 632, 16, 74, '#ffc46a', 0.85);

  // ---- the brawl ----
  // foreground shadow / reflections under the T-Rex
  softEllipse(ctx, 760, 716, 420, 40, '#000000', 0.62);
  softEllipse(ctx, 820, 700, 300, 44, '#ffbe7a', 0.18, 'screen');
  // T-Rex, backlit by the dawn, facing right toward the lure station & dock
  drawTRex(ctx, {
    x: 322, y: 196, s: 0.73, flip: true, top: '#252c23', mid: '#101611', belly: '#35311f',
    rimCold: '#bcd8e2', rimWarm: '#ffc478', eye: '#ffd166',
  });
  glow(ctx, 1088, 344, 72, '#ffc24a', 0.28, 'screen');
  glow(ctx, 1088, 344, 18, '#ffe0a0', 0.28, 'screen');
  // warm dawn rim boost on its back/tail & a soft ground bounce
  softEllipse(ctx, 720, 420, 280, 70, '#ffb866', 0.18, 'screen');
  softEllipse(ctx, 600, 520, 220, 80, '#ffb866', 0.14, 'screen');
  softEllipse(ctx, 860, 690, 260, 50, '#ffbe7a', 0.22, 'screen');
  softEllipse(ctx, 838, 700, 130, 26, '#000000', 0.45);

  // raptor A: leaping at the T-Rex's snout from the dock side (right, facing left)
  drawRaptor(ctx, { x: 1158, y: 314, s: 0.65, rot: -0.16, top: '#242b21', mid: '#111712', rim: '#ffd08a', warm: '#ff8a4a', eye: '#ffe07a', alpha: 1 });
  glow(ctx, 1236, 372, 44, '#ffe07a', 0.38, 'screen');

  // foreground raptor B: lunging in from the left (facing right)
  softEllipse(ctx, 440, 858, 280, 38, '#000000', 0.66);
  drawRaptor(ctx, { x: 82, y: 578, s: 0.96, flip: true, rot: 0.05, top: '#1d241c', mid: '#0d1310', rim: '#ffc27a', warm: '#ff7a3a', eye: '#ffd05a', alpha: 1 });
  glow(ctx, 634, 652, 48, '#ffd05a', 0.38, 'screen');
  softEllipse(ctx, 560, 820, 190, 30, '#ffb86a', 0.22, 'screen');

  // hidden eyes in the dark bush (left foreground)
  for (const [ex, ey] of [[86, 716], [110, 720]] as Array<[number, number]>) {
    softEllipse(ctx, ex, ey, 26, 16, '#ffc24a', 0.3, 'screen');
    softEllipse(ctx, ex, ey, 8, 5, '#ffe07a', 0.95, 'screen');
    softEllipse(ctx, ex, ey, 2.6, 4.8, '#120c05', 0.95);
  }

  // signal flare burning on the wet ground + embers & smoke
  ctx.save();
  ctx.translate(934, 786);
  softEllipse(ctx, 0, 0, 190, 62, '#ff7a3a', 0.54, 'screen');
  softEllipse(ctx, 0, 0, 84, 38, '#fff0c8', 0.82, 'screen');
  glow(ctx, 0, 0, 160, '#ff6a3a', 0.56, 'screen');
  // flare stick
  ctx.strokeStyle = '#1a0d08';
  ctx.lineWidth = 9;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-26, 8);
  ctx.lineTo(16, -8);
  ctx.stroke();
  ctx.strokeStyle = '#ff5a3a';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(-22, 6);
  ctx.lineTo(14, -6);
  ctx.stroke();
  softEllipse(ctx, 22, -12, 26, 20, '#fffbe8', 0.95, 'screen');
  drawSparks(ctx, rng, 20, -14, 40, 140, '#ffd08a', 0.96);
  // smoke plume
  for (let i = 0; i < 13; i++) {
    softEllipse(ctx, -10 - i * 22 + Math.sin(i * 1.3) * 16, -40 - i * 24, 36 + i * 9, 24 + i * 6, i < 4 ? '#e8c49a' : '#6e6258', 0.34 - i * 0.024);
  }
  ctx.restore();

  // mud/water spray, debris and churned ground
  ctx.save();
  for (let i = 0; i < 38; i++) {
    const x = lerp(400, 1260, rng());
    const y = lerp(640, 860, rng());
    softEllipse(ctx, x, y, lerp(4, 18, rng()), lerp(2, 7, rng()), i % 3 ? '#cfe2e6' : '#ffd08a', lerp(0.16, 0.5, rng()), 'screen');
  }
  for (let i = 0; i < 14; i++) {
    const x = lerp(480, 1380, rng());
    const y = lerp(360, 760, rng());
    const a = rng() * TAU;
    const s = lerp(5, 15, rng());
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(a);
    ctx.fillStyle = i % 3 ? 'rgba(20,28,22,0.92)' : 'rgba(96,74,40,0.8)';
    ctx.beginPath();
    ctx.ellipse(0, 0, s, s * 0.36, 0, 0, TAU);
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();

  // ---- foreground: wet dock planks bottom-right, muddy bank bottom-left, dark water between ----
  ctx.save();
  // wet water / mud strip across the bottom centre
  ctx.fillStyle = lin(ctx, 0, 740, 0, 900, [[0, 'rgba(8,15,14,0)'], [0.35, '#0a1413'], [1, '#030807']]);
  ctx.beginPath();
  ctx.moveTo(420, 900);
  ctx.bezierCurveTo(560, 828, 760, 796, 980, 806);
  ctx.bezierCurveTo(1080, 810, 1160, 826, 1240, 850);
  ctx.lineTo(1300, 900);
  ctx.closePath();
  ctx.fill();
  // dawn & flare reflections on the wet shore
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  softEllipse(ctx, 930, 862, 180, 40, '#ff9a4a', 0.34);
  softEllipse(ctx, 930, 842, 96, 26, '#ffe0b0', 0.28);
  softEllipse(ctx, 1060, 860, 180, 34, '#ffc078', 0.26);
  softEllipse(ctx, 640, 866, 160, 28, '#ffb86a', 0.16);
  softEllipse(ctx, 380, 858, 180, 28, '#6f98a2', 0.16);
  ctx.restore();
  // dock foreground planks (right)
  ctx.fillStyle = lin(ctx, 0, 700, 0, 900, [[0, '#1a2420'], [0.45, '#101715'], [1, '#050909']]);
  ctx.beginPath();
  ctx.moveTo(1078, 900);
  ctx.bezierCurveTo(1136, 814, 1196, 744, 1278, 692);
  ctx.bezierCurveTo(1400, 662, 1520, 652, 1600, 650);
  ctx.lineTo(1600, 900);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.66)';
  ctx.lineWidth = 4;
  for (let i = 0; i < 9; i++) {
    ctx.beginPath();
    ctx.moveTo(1300 + i * 40, 670 + i * 2);
    ctx.lineTo(1140 + i * 66, 900);
    ctx.stroke();
  }
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  softEllipse(ctx, 1420, 770, 210, 62, '#ffbe7a', 0.32);
  softEllipse(ctx, 1330, 832, 240, 44, '#ffca88', 0.26);
  softEllipse(ctx, 1220, 852, 150, 40, '#ff8a4a', 0.22);
  ctx.restore();
  // muddy bank (left)
  ctx.fillStyle = lin(ctx, 0, 730, 0, 900, [[0, '#1a2118'], [0.5, '#0d1410'], [1, '#040908']]);
  ctx.beginPath();
  ctx.moveTo(0, 772);
  ctx.bezierCurveTo(200, 740, 400, 740, 580, 768);
  ctx.bezierCurveTo(700, 788, 800, 824, 880, 860);
  ctx.lineTo(960, 900);
  ctx.lineTo(0, 900);
  ctx.closePath();
  ctx.fill();
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  softEllipse(ctx, 460, 826, 280, 36, '#ffb86a', 0.24);
  softEllipse(ctx, 220, 846, 200, 28, '#6f98a2', 0.16);
  ctx.restore();
  puddle(ctx, 540, 858, 160, 21, rng, { sky: '#ffb86a', warm: '#ffc078', alpha: 0.86, ripples: 6 });
  puddle(ctx, 860, 872, 140, 18, rng, { sky: '#ffbe7a', warm: '#ff8a4a', alpha: 0.84, ripples: 5 });
  puddle(ctx, 1160, 868, 150, 18, rng, { sky: '#ffc078', warm: '#ff9a50', alpha: 0.8, ripples: 5 });
  ctx.restore();

  // foreground foliage & reeds framing
  drawPalm(ctx, 38, 906, 560, 72, 161, { trunk: '#020807', leaf: '#030a09', leaf2: '#06110f', rim: '#ffc27a', rimAlpha: 0.5, alpha: 0.98 });
  drawFern(ctx, 160, 902, 240, 162, '#030a09', '#ffc27a', 0.46, 1);
  drawFern(ctx, 330, 906, 180, 163, '#030a09', '#ffbe7a', 0.36, 0.95);
  drawGrass(ctx, rng, 0, 540, 900, 40, 126, 56, '#040d0b', '#ffc27a', 0.46);
  drawGrass(ctx, rng, 900, 1250, 900, 30, 88, 22, '#040d0b', '#ffbe7a', 0.42);
  drawFern(ctx, 1592, 904, 190, 164, '#020807', '#ffbe7a', 0.42, 0.98);

  // ---- atmosphere: mist, rain, embers ----
  softEllipse(ctx, 760, 660, 560, 72, '#ffbe7a', 0.24, 'screen');
  softEllipse(ctx, 1060, 700, 440, 60, '#ffe0b0', 0.2, 'screen');
  softEllipse(ctx, 420, 700, 420, 56, '#6f98a2', 0.16, 'screen');
  // drifting mist over the water
  softEllipse(ctx, 900, 560, 540, 46, '#ffd2a0', 0.26, 'screen');
  softEllipse(ctx, 360, 560, 420, 40, '#8fb4bc', 0.2, 'screen');
  // rain continuing, lit by dawn, floodlights & flare
  const lit = [
    { x: 1400, y: 500, r: 460, color: '#ffd8a0' },
    { x: 888, y: 764, r: 300, color: '#ffc888' },
    { x: 1140, y: 300, r: 260, color: '#ffe2b0' },
    { x: 500, y: 180, r: 300, color: '#cfe6ee' },
  ];
  drawRain(ctx, rng, { count: 300, x0: -80, x1: 1700, y0: -40, y1: 900, lenMin: 18, lenMax: 46, angle: 0.2, color: '#d7c4a8', alpha: 0.13, width: 1.0, lit });
  drawRain(ctx, rng, { count: 140, x0: 60, x1: 1700, y0: 100, y1: 900, lenMin: 42, lenMax: 96, angle: 0.21, color: '#ffd8b0', alpha: 0.18, width: 1.4, lit });
  drawRain(ctx, rng, { count: 40, x0: 300, x1: 1700, y0: 260, y1: 900, lenMin: 80, lenMax: 150, angle: 0.22, color: '#fff0d0', alpha: 0.22, width: 1.8, lit });
  drawSplashes(ctx, rng, 36, 300, 1580, 760, 895, '#ffe2c0', 0.42);
  // embers from flare & arc sparks drifting up
  for (let i = 0; i < 40; i++) {
    const x = lerp(560, 1420, rng());
    const y = lerp(320, 810, rng());
    const warm = i % 3 !== 0;
    softEllipse(ctx, x, y, lerp(2, 5, rng()), lerp(2, 5, rng()), warm ? '#ffd28a' : '#d8f2ff', lerp(0.28, 0.82, rng()), 'screen');
  }

  // ---- grade ----
  ctx.save();
  ctx.globalCompositeOperation = 'soft-light';
  ctx.fillStyle = lin(ctx, 0, 0, W, H, [[0, 'rgba(8,26,44,0.56)'], [0.48, 'rgba(36,40,42,0.1)'], [1, 'rgba(140,80,30,0.48)']]);
  ctx.fillRect(0, 0, W, H);
  ctx.restore();
  paintVignette(ctx, { strength: 0.74, cx: 0.58, cy: 0.48, rx: 0.74 });
  paintScrim(ctx, { left: 0.68, leftStop: 0.56, bottom: 0.64, bottomStart: 0.66, top: 0.3 });
  paintGrain(ctx, 0.15, 1203);
}

/* ============================================================================
 * 18. REGION MAP — aged survey chart of Isla Nublar (UI overlays markers)
 * ========================================================================== */

function paintMap(ctx: Ctx): void {
  const rng = makeRng(1996);
  // ---- aged dark chart paper ----
  ctx.fillStyle = lin(ctx, 0, 0, W, H, [[0, '#0b1614'], [0.45, '#12241f'], [0.75, '#0e1d1a'], [1, '#081210']]);
  ctx.fillRect(0, 0, W, H);
  // mottled stains
  for (let i = 0; i < 46; i++) {
    const x = lerp(0, W, rng());
    const y = lerp(0, H, rng());
    softEllipse(ctx, x, y, lerp(60, 260, rng()), lerp(40, 160, rng()), i % 3 ? '#203a30' : '#3a3320', 0.14);
  }
  ctx.save();
  ctx.globalCompositeOperation = 'overlay';
  ctx.globalAlpha = 0.36;
  ctx.drawImage(fbmTile(707, 256, 144, 0.008, 4), 0, 0, W, H);
  ctx.restore();

  // ---- border ----
  const frame = (inset: number, lw: number, color: string, alpha: number): void => {
    ctx.save();
    ctx.strokeStyle = rgba(color, alpha);
    ctx.lineWidth = lw;
    ctx.strokeRect(inset, inset, W - inset * 2, H - inset * 2);
    ctx.restore();
  };
  frame(22, 4, '#d9c28a', 0.7);
  frame(32, 1.6, '#d9c28a', 0.42);
  // corner ornaments
  for (const [cx, cy, sx, sy] of [[32, 32, 1, 1], [W - 32, 32, -1, 1], [32, H - 32, 1, -1], [W - 32, H - 32, -1, -1]] as Array<[number, number, number, number]>) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(sx, sy);
    ctx.strokeStyle = '#d9c28a';
    ctx.lineWidth = 2.4;
    ctx.strokeRect(8, 8, 34, 34);
    ctx.fillStyle = '#e8b25a';
    ctx.beginPath();
    ctx.moveTo(16, 16);
    ctx.lineTo(28, 16);
    ctx.lineTo(16, 28);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // ---- graticule ----
  ctx.save();
  ctx.strokeStyle = rgba('#d9c28a', 0.13);
  ctx.lineWidth = 1.4;
  for (let x = 120; x < W - 60; x += 80) {
    ctx.beginPath();
    ctx.moveTo(x, 52);
    ctx.lineTo(x, H - 52);
    ctx.stroke();
  }
  for (let y = 110; y < H - 60; y += 80) {
    ctx.beginPath();
    ctx.moveTo(60, y);
    ctx.lineTo(W - 60, y);
    ctx.stroke();
  }
  ctx.fillStyle = rgba('#d9c28a', 0.55);
  ctx.font = '600 11px "SFMono-Regular", Menlo, monospace';
  ctx.textAlign = 'center';
  for (let i = 0; i < 17; i++) ctx.fillText(String.fromCharCode(65 + i), 120 + i * 80, 46);
  ctx.textAlign = 'left';
  for (let i = 0; i < 10; i++) ctx.fillText(String(i + 1), 44, 114 + i * 80);
  ctx.restore();

  // ---- sea texture: depth contours & soundings ----
  ctx.save();
  for (let i = 0; i < 5; i++) {
    ctx.strokeStyle = rgba('#8fb0a8', 0.1 - i * 0.012);
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    for (let x = 48; x <= W - 48; x += 16) {
      const y = 640 + i * 26 + Math.sin(x * 0.012 + i) * 12 + Math.sin(x * 0.031 + i * 2) * 5;
      if (x === 48) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  for (let i = 0; i < 60; i++) {
    const x = lerp(70, W - 70, rng());
    const y = lerp(70, H - 70, rng());
    ctx.fillStyle = rgba('#8fb0a8', 0.22);
    ctx.font = '500 10px "SFMono-Regular", Menlo, monospace';
    ctx.fillText(String(Math.round(lerp(12, 240, rng()))), x, y);
  }
  ctx.restore();

  // ---- island coastline (original shape) ----
  const island = new Path2D(
    'M 300 512 C 280 456 318 416 360 398 C 390 358 450 338 502 348 C 542 300 620 278 690 298 C 742 268 820 278 862 318 C 922 298 990 328 1010 378 C 1070 368 1130 398 1150 448 C 1200 448 1250 478 1270 518 C 1312 528 1342 568 1332 610 C 1292 650 1232 650 1182 630 C 1142 660 1082 680 1022 660 C 962 690 882 700 822 680 C 762 700 692 700 642 670 C 582 690 502 680 462 650 C 402 650 352 620 332 580 C 300 568 290 546 300 512 Z',
  );
  // subtle elevation fill
  ctx.save();
  ctx.fillStyle = lin(ctx, 300, 300, 1200, 700, [[0, '#1e3a30'], [0.5, '#193228'], [1, '#122620']]);
  ctx.fill(island);
  ctx.clip(island);
  // terrain mottling
  for (let i = 0; i < 90; i++) {
    const x = lerp(300, 1330, rng());
    const y = lerp(290, 690, rng());
    softEllipse(ctx, x, y, lerp(30, 100, rng()), lerp(18, 60, rng()), i % 2 ? '#2a4c3a' : '#0e201b', 0.24);
  }
  // contour rings (hills)
  const hill = (cx: number, cy: number, rx: number, ry: number, n: number): void => {
    for (let i = 1; i <= n; i++) {
      ctx.strokeStyle = rgba('#d9c28a', 0.2 + i * 0.02);
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      const k = i / n;
      for (let a = 0; a <= 40; a++) {
        const ang = (a / 40) * TAU;
        const wob = 1 + Math.sin(ang * 3 + i * 1.7) * 0.1 + Math.sin(ang * 5 + i) * 0.05;
        const px = cx + Math.cos(ang) * rx * k * wob;
        const py = cy + Math.sin(ang) * ry * k * wob;
        if (a === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.stroke();
    }
  };
  hill(510, 470, 120, 80, 5);
  hill(920, 420, 150, 96, 5);
  hill(1110, 540, 90, 60, 4);
  hill(700, 590, 100, 54, 4);
  // river & creek
  ctx.strokeStyle = 'rgba(143,196,204,0.55)';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(640, 330);
  ctx.bezierCurveTo(660, 400, 620, 450, 650, 510);
  ctx.bezierCurveTo(672, 556, 716, 580, 760, 610);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(143,196,204,0.3)';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(860, 350);
  ctx.bezierCurveTo(840, 420, 880, 470, 850, 530);
  ctx.stroke();
  ctx.restore();

  // coastline glow & stroke
  ctx.save();
  ctx.strokeStyle = 'rgba(232,196,130,0.16)';
  ctx.lineWidth = 16;
  ctx.stroke(island);
  ctx.strokeStyle = '#dfc88e';
  ctx.lineWidth = 3.6;
  ctx.stroke(island);
  ctx.strokeStyle = 'rgba(255,238,196,0.6)';
  ctx.lineWidth = 1.2;
  ctx.stroke(island);
  // shallow water halo
  ctx.strokeStyle = 'rgba(143,176,168,0.28)';
  ctx.lineWidth = 2.4;
  ctx.setLineDash([10, 8]);
  ctx.stroke(island);
  ctx.setLineDash([]);
  // small islets
  for (const [ix, iy, r] of [[228, 600, 22], [1406, 456, 16], [380, 296, 12], [1262, 690, 14]] as Array<[number, number, number]>) {
    ctx.fillStyle = '#193228';
    ctx.beginPath();
    ctx.ellipse(ix, iy, r * 1.5, r, 0.4, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = '#dfc88e';
    ctx.lineWidth = 2.6;
    ctx.stroke();
  }
  ctx.restore();

  // ---- roads, trails, fences ----
  ctx.save();
  ctx.lineCap = 'round';
  // main service road: dock -> visitor center -> forest -> ranger station
  ctx.strokeStyle = 'rgba(232,196,130,0.78)';
  ctx.lineWidth = 4.4;
  ctx.setLineDash([13, 8]);
  ctx.beginPath();
  ctx.moveTo(1210, 520);
  ctx.bezierCurveTo(1130, 512, 1050, 500, 980, 490);
  ctx.bezierCurveTo(920, 482, 880, 468, 840, 468);
  ctx.bezierCurveTo(780, 468, 720, 486, 660, 500);
  ctx.bezierCurveTo(600, 514, 540, 500, 500, 472);
  ctx.bezierCurveTo(470, 452, 456, 432, 440, 412);
  ctx.stroke();
  // branch to maintenance shed / observation post
  ctx.strokeStyle = 'rgba(232,196,130,0.54)';
  ctx.lineWidth = 3;
  ctx.setLineDash([8, 7]);
  ctx.beginPath();
  ctx.moveTo(840, 468);
  ctx.bezierCurveTo(850, 520, 880, 560, 920, 600);
  ctx.bezierCurveTo(950, 630, 1010, 630, 1050, 612);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(500, 472);
  ctx.bezierCurveTo(480, 520, 500, 570, 540, 606);
  ctx.bezierCurveTo(570, 634, 620, 644, 660, 636);
  ctx.stroke();
  ctx.setLineDash([]);
  // perimeter fences (line with cross ticks)
  const fenceLine = (pts: Array<[number, number]>): void => {
    ctx.strokeStyle = 'rgba(255,154,90,0.9)';
    ctx.lineWidth = 3.6;
    ctx.beginPath();
    pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.stroke();
    for (let i = 0; i < pts.length - 1; i++) {
      const [x0, y0] = pts[i];
      const [x1, y1] = pts[i + 1];
      const n = Math.max(2, Math.round(Math.hypot(x1 - x0, y1 - y0) / 26));
      for (let k = 1; k < n; k++) {
        const t = k / n;
        const x = lerp(x0, x1, t);
        const y = lerp(y0, y1, t);
        ctx.strokeStyle = 'rgba(255,154,90,0.85)';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(x - 5, y - 5);
        ctx.lineTo(x + 5, y + 5);
        ctx.moveTo(x + 5, y - 5);
        ctx.lineTo(x - 5, y + 5);
        ctx.stroke();
      }
    }
  };
  fenceLine([[470, 400], [600, 386], [730, 410], [870, 386], [1010, 404], [1130, 436]]);
  fenceLine([[460, 430], [520, 520], [600, 590], [720, 606], [820, 640], [900, 664]]);
  ctx.restore();

  // ---- settlements & landmarks ----
  const safehouse = (x: number, y: number, label: string, sub: string, align: CanvasTextAlign = 'left', dx = 16): void => {
    // marker: small house/roof over dot
    ctx.save();
    ctx.translate(x, y);
    softEllipse(ctx, 0, 0, 26, 20, '#ffb85a', 0.3, 'screen');
    ctx.fillStyle = '#0d1715';
    ctx.beginPath();
    ctx.arc(0, 0, 12, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = '#ffcf80';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = '#ffd88a';
    ctx.beginPath();
    ctx.moveTo(-7, 1);
    ctx.lineTo(0, -7);
    ctx.lineTo(7, 1);
    ctx.lineTo(7, 7);
    ctx.lineTo(-7, 7);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#0b1210';
    ctx.lineWidth = 2;
    ctx.stroke();
    drawText(ctx, label, dx, -2, { font: '700 17px Georgia, "Songti SC", "STSong", serif', align, color: '#ffe0a6', stroke: '#0a1311', strokeW: 5 });
    drawText(ctx, sub, dx, 15, { font: '600 10px "SFMono-Regular", Menlo, monospace', align, color: 'rgba(232,196,130,0.8)', stroke: '#0a1311', strokeW: 3 });
    ctx.restore();
  };
  const poi = (x: number, y: number, label: string, align: CanvasTextAlign = 'left', dx = 12): void => {
    ctx.save();
    ctx.fillStyle = '#e8b25a';
    ctx.strokeStyle = '#0a1311';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x, y - 7);
    ctx.lineTo(x + 7, y);
    ctx.lineTo(x, y + 7);
    ctx.lineTo(x - 7, y);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    drawText(ctx, label, x + dx, y + 5, { font: '600 13px Georgia, "Songti SC", serif', align, color: '#ecd7a8', stroke: '#0a1311', strokeW: 4 });
    ctx.restore();
  };
  const nest = (x: number, y: number, label: string, align: CanvasTextAlign = 'left', dx = 13): void => {
    ctx.save();
    for (let i = 0; i < 3; i++) {
      ctx.strokeStyle = '#ff6a4a';
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x - 8 + i * 7, y - 9);
      ctx.quadraticCurveTo(x - 2 + i * 7, y, x - 8 + i * 7, y + 9);
      ctx.stroke();
    }
    drawText(ctx, label, x + dx, y + 5, { font: '600 13px Georgia, "Songti SC", serif', align, color: '#ffb09a', stroke: '#0a1311', strokeW: 4 });
    ctx.restore();
  };

  // subtle sector captions (kept clear of landmark labels)
  drawText(ctx, '雨林与围栏区  ·  PADDOCKS', 394, 342, { font: '700 11px Georgia, "Songti SC", serif', align: 'center', color: 'rgba(255,214,140,0.62)' });
  drawText(ctx, '诱饵站与码头  ·  LURE & DOCK', 1178, 704, { font: '700 11px Georgia, "Songti SC", serif', align: 'center', color: 'rgba(255,214,140,0.62)' });

  // markers
  safehouse(440, 412, '护林站', 'RANGER STATION · CH1');
  safehouse(660, 636, '维护站', 'MAINTENANCE SHED · CH1');
  safehouse(840, 468, '游客中心', 'VISITOR CENTER · CH2', 'left', 18);
  safehouse(1050, 612, '诱饵站', 'LURE STATION · CH3', 'left', 18);
  safehouse(1210, 520, '码头', 'DOCK · MORNING STAR', 'left', 18);
  poi(560, 590, '饲喂站', 'left', 12);
  poi(920, 600, '观察哨', 'left', 12);
  poi(770, 548, '厨房 / 车库', 'left', 12);
  poi(1120, 476, '广播塔', 'left', 12);
  nest(660, 356, '巢穴 · 迅猛龙', 'left', 14);
  nest(560, 330, '巢穴 · 双脊龙', 'left', 14);
  nest(980, 560, '巢穴 · 迅猛龙', 'left', 14);
  // "you are here" compass arrow? no (UI overlays)
  // offshore labels
  drawText(ctx, '太 平 洋', 170, 240, { font: '700 26px Georgia, "Songti SC", serif', align: 'center', color: 'rgba(200,220,214,0.34)', });
  drawText(ctx, 'PACIFIC OCEAN', 170, 262, { font: '600 11px Georgia, serif', align: 'center', color: 'rgba(200,220,214,0.34)' });
  drawText(ctx, '东区围栏', 980, 392, { font: '600 12px Georgia, "Songti SC", serif', align: 'center', color: 'rgba(255,170,110,0.8)', stroke: '#0a1311', strokeW: 4 });
  drawText(ctx, '溪 谷', 630, 380, { font: '600 12px Georgia, "Songti SC", serif', align: 'center', color: 'rgba(160,210,214,0.8)', stroke: '#0a1311', strokeW: 4 });

  // ---- title cartouche ----
  ctx.save();
  ctx.translate(96, 86);
  ctx.fillStyle = 'rgba(7,14,12,0.86)';
  ctx.beginPath();
  ctx.roundRect(0, 0, 428, 108, 5);
  ctx.fill();
  ctx.strokeStyle = '#d9c28a';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(217,194,138,0.4)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.roundRect(7, 7, 414, 94, 3);
  ctx.stroke();
  // tiny claw emblem
  ctx.strokeStyle = '#e8b25a';
  ctx.lineWidth = 3.4;
  ctx.lineCap = 'round';
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.moveTo(26 + i * 10, 26);
    ctx.quadraticCurveTo(38 + i * 10, 48, 52 + i * 10, 62);
    ctx.stroke();
  }
  drawText(ctx, 'ISLA NUBLAR', 104, 52, { font: '700 36px Georgia, "Times New Roman", serif', color: '#f2d8a2' });
  drawText(ctx, '努布拉岛 · 园区勘测图', 104, 82, { font: '700 19px Georgia, "Songti SC", "STSong", serif', color: '#e2c48a' });
  drawText(ctx, 'SURVEY CHART · 1993 · CONFIDENTIAL', 104, 98, { font: '600 9px "SFMono-Regular", Menlo, monospace', color: 'rgba(226,196,138,0.7)' });
  ctx.restore();

  // ---- compass rose (bottom-left) ----
  ctx.save();
  ctx.translate(176, 742);
  softEllipse(ctx, 0, 0, 100, 100, '#06100e', 0.72);
  ctx.strokeStyle = 'rgba(232,196,130,0.7)';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(0, 0, 72, 0, TAU);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(232,196,130,0.36)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(0, 0, 60, 0, TAU);
  ctx.stroke();
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * TAU;
    const r0 = i % 4 === 0 ? 50 : 62;
    ctx.strokeStyle = rgba('#e8c482', i % 4 === 0 ? 0.85 : 0.45);
    ctx.lineWidth = i % 4 === 0 ? 2.6 : 1.4;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * r0, Math.sin(a) * r0);
    ctx.lineTo(Math.cos(a) * 72, Math.sin(a) * 72);
    ctx.stroke();
  }
  // 8-point star
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU - Math.PI / 2;
    const long = i % 2 === 0 ? 54 : 30;
    const short = 11;
    ctx.fillStyle = i % 2 === 0 ? '#f2d8a2' : '#b98e4a';
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * long, Math.sin(a) * long);
    ctx.lineTo(Math.cos(a + Math.PI / 2) * short, Math.sin(a + Math.PI / 2) * short);
    ctx.lineTo(Math.cos(a - Math.PI / 2) * short, Math.sin(a - Math.PI / 2) * short);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#0a1210';
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  ctx.fillStyle = '#0a1210';
  ctx.beginPath();
  ctx.arc(0, 0, 8, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#ffd88a';
  ctx.beginPath();
  ctx.arc(0, 0, 3.6, 0, TAU);
  ctx.fill();
  drawText(ctx, 'N', 0, -84, { font: '700 24px Georgia, serif', align: 'center', color: '#f2d8a2', stroke: '#0a1210', strokeW: 5 });
  ctx.restore();

  // ---- scale bar & legend (bottom-right) ----
  ctx.save();
  ctx.translate(1066, 748);
  ctx.fillStyle = 'rgba(7,14,12,0.86)';
  ctx.beginPath();
  ctx.roundRect(0, 0, 448, 108, 5);
  ctx.fill();
  ctx.strokeStyle = 'rgba(217,194,138,0.72)';
  ctx.lineWidth = 2.4;
  ctx.stroke();
  drawText(ctx, '图例 · LEGEND', 20, 28, { font: '700 13px Georgia, "Songti SC", serif', color: '#f2d8a2' });
  // legend items
  ctx.save();
  ctx.translate(22, 46);
  ctx.fillStyle = '#0d1715';
  ctx.beginPath();
  ctx.arc(0, 0, 8, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = '#ffcf80';
  ctx.lineWidth = 2.4;
  ctx.stroke();
  ctx.fillStyle = '#ffd88a';
  ctx.beginPath();
  ctx.moveTo(-4, 1);
  ctx.lineTo(0, -4);
  ctx.lineTo(4, 1);
  ctx.lineTo(4, 5);
  ctx.lineTo(-4, 5);
  ctx.closePath();
  ctx.fill();
  drawText(ctx, '安全屋', 18, 5, { font: '600 13px Georgia, "Songti SC", serif', color: '#e6d2a6' });
  // fence
  ctx.strokeStyle = '#ff9a5a';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(96, 0);
  ctx.lineTo(132, 0);
  ctx.stroke();
  for (const fx of [102, 114, 126]) {
    ctx.beginPath();
    ctx.moveTo(fx - 4, -5);
    ctx.lineTo(fx + 4, 5);
    ctx.moveTo(fx + 4, -5);
    ctx.lineTo(fx - 4, 5);
    ctx.stroke();
  }
  drawText(ctx, '高压围栏', 142, 5, { font: '600 13px Georgia, "Songti SC", serif', color: '#e6d2a6' });
  // nest
  for (let i = 0; i < 3; i++) {
    ctx.strokeStyle = '#ff6a4a';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(236 + i * 6, -6);
    ctx.quadraticCurveTo(242 + i * 6, 0, 236 + i * 6, 6);
    ctx.stroke();
  }
  drawText(ctx, '巢穴', 260, 5, { font: '600 13px Georgia, "Songti SC", serif', color: '#e6d2a6' });
  // road
  ctx.strokeStyle = 'rgba(232,196,130,0.8)';
  ctx.lineWidth = 3;
  ctx.setLineDash([7, 5]);
  ctx.beginPath();
  ctx.moveTo(320, 0);
  ctx.lineTo(360, 0);
  ctx.stroke();
  ctx.setLineDash([]);
  drawText(ctx, '巡逻道', 370, 5, { font: '600 13px Georgia, "Songti SC", serif', color: '#e6d2a6' });
  // scale bar
  ctx.fillStyle = 'rgba(232,196,130,0.85)';
  ctx.fillRect(20, 70, 160, 7);
  ctx.fillStyle = 'rgba(10,18,16,0.9)';
  ctx.fillRect(60, 70, 40, 7);
  ctx.fillRect(120, 70, 20, 7);
  ctx.fillStyle = 'rgba(232,196,130,0.85)';
  ctx.fillRect(160, 70, 20, 7);
  drawText(ctx, '0', 20, 94, { font: '600 10px "SFMono-Regular", Menlo, monospace', color: '#d9c28a' });
  drawText(ctx, '500 m', 100, 94, { font: '600 10px "SFMono-Regular", Menlo, monospace', color: '#d9c28a', align: 'center' });
  drawText(ctx, '1 km', 180, 94, { font: '600 10px "SFMono-Regular", Menlo, monospace', color: '#d9c28a', align: 'center' });
  drawText(ctx, 'EAST PADDOCK · 05:40 FERRY', 240, 94, { font: '600 9px "SFMono-Regular", Menlo, monospace', color: 'rgba(232,196,130,0.66)' });
  ctx.restore();
  ctx.restore();

  // ---- fold creases, edge wear, stains, grade ----
  ctx.save();
  for (const fx of [400, 800, 1200]) {
    const g = lin(ctx, fx - 16, 0, fx + 16, 0, [[0, 'rgba(255,240,210,0)'], [0.5, 'rgba(255,240,210,0.1)'], [0.54, 'rgba(0,0,0,0.32)'], [1, 'rgba(0,0,0,0)']]);
    ctx.fillStyle = g;
    ctx.fillRect(fx - 16, 0, 32, H);
  }
  for (const fy of [450]) {
    const g = lin(ctx, 0, fy - 14, 0, fy + 14, [[0, 'rgba(255,240,210,0)'], [0.5, 'rgba(255,240,210,0.08)'], [0.54, 'rgba(0,0,0,0.3)'], [1, 'rgba(0,0,0,0)']]);
    ctx.fillStyle = g;
    ctx.fillRect(0, fy - 14, W, 28);
  }
  // coffee ring / stains
  ctx.strokeStyle = 'rgba(120,86,42,0.22)';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(1430, 220, 46, 0, TAU);
  ctx.stroke();
  ctx.fillStyle = 'rgba(120,86,42,0.07)';
  ctx.beginPath();
  ctx.arc(1430, 220, 44, 0, TAU);
  ctx.fill();
  softEllipse(ctx, 300, 820, 200, 80, '#0a1512', 0.4);
  ctx.restore();
  // edge darkening & vignette
  ctx.save();
  const eg = rad(ctx, W / 2, H / 2, H * 0.46, H * 0.98, [[0, 'rgba(3,8,7,0)'], [0.68, 'rgba(3,8,7,0.28)'], [1, 'rgba(2,6,5,0.86)']]);
  ctx.fillStyle = eg;
  ctx.fillRect(0, 0, W, H);
  ctx.restore();
  paintVignette(ctx, { strength: 0.6, cx: 0.5, cy: 0.48, rx: 0.78 });
  paintGrain(ctx, 0.17, 1301);
}

/* ============================================================================
 * 19. EMBLEM — original storm-clawed ranger medallion (512×512, transparent)
 * ========================================================================== */

function paintEmblem(ctx: Ctx): void {
  const S = 512;
  const rng = makeRng(777);
  ctx.clearRect(0, 0, S, S);
  ctx.save();
  ctx.translate(S / 2, S / 2);
  // drop shadow
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.72)';
  ctx.shadowBlur = 26;
  ctx.shadowOffsetY = 12;
  ctx.fillStyle = '#0a1311';
  ctx.beginPath();
  ctx.arc(0, 0, 232, 0, TAU);
  ctx.fill();
  ctx.restore();

  // notched outer rim (fence-post / gear teeth)
  const teeth = 32;
  ctx.beginPath();
  for (let i = 0; i < teeth * 2; i++) {
    const a = (i / (teeth * 2)) * TAU - Math.PI / 2;
    const r = i % 2 === 0 ? 244 : 228;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  const rimG = lin(ctx, -230, -230, 230, 230, [[0, '#ffe7b0'], [0.22, '#e2ac54'], [0.48, '#a5662a'], [0.68, '#6e3f18'], [0.84, '#c98a3e'], [1, '#ffd88a']]);
  ctx.fillStyle = rimG;
  ctx.fill();
  ctx.strokeStyle = '#140d07';
  ctx.lineWidth = 8;
  ctx.lineJoin = 'round';
  ctx.stroke();

  // outer bronze ring
  ctx.beginPath();
  ctx.arc(0, 0, 216, 0, TAU);
  ctx.fillStyle = lin(ctx, -210, -210, 210, 210, [[0, '#20170d'], [0.34, '#4a3218'], [0.68, '#8a5c2a'], [1, '#2c1c0d']]);
  ctx.fill();
  ctx.strokeStyle = '#151008';
  ctx.lineWidth = 6;
  ctx.stroke();
  // gold rim edges framing the lettering band
  ctx.strokeStyle = lin(ctx, -210, -210, 210, 210, [[0, '#ffe2a8'], [0.4, '#c98a3e'], [0.72, '#7a4c20'], [1, '#e2ac54']]);
  ctx.lineWidth = 5.5;
  ctx.beginPath();
  ctx.arc(0, 0, 214, 0, TAU);
  ctx.stroke();
  ctx.lineWidth = 4.5;
  ctx.beginPath();
  ctx.arc(0, 0, 177, 0, TAU);
  ctx.stroke();
  // rim highlight arc
  ctx.save();
  ctx.strokeStyle = 'rgba(255,238,190,0.75)';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(0, 0, 238, -2.65, -1.65);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,238,190,0.36)';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(0, 0, 228, -2.6, -1.2);
  ctx.stroke();
  ctx.restore();

  // ring text: NUBLAR (top), NIGHTFALL · 1993 (bottom)
  const arcText = (text: string, radius: number, startAng: number, endAng: number, font: string, color: string, bottom = false): void => {
    const n = text.length;
    ctx.save();
    ctx.font = font;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let i = 0; i < n; i++) {
      const t = n === 1 ? 0.5 : i / (n - 1);
      const a = lerp(startAng, endAng, t);
      ctx.save();
      // top: rotate(a + PI/2) & place at (0, -r); bottom: rotate(a - PI/2) & place at (0, +r)
      ctx.rotate(bottom ? a - Math.PI / 2 : a + Math.PI / 2);
      const py = bottom ? radius : -radius;
      // engraved shadow + gold fill
      ctx.fillStyle = 'rgba(10,6,3,0.95)';
      ctx.fillText(text[i], 1.6, py + 2.4);
      ctx.fillStyle = color;
      ctx.fillText(text[i], 0, py);
      ctx.restore();
    }
    ctx.restore();
  };
  arcText('NUBLAR', 197, -Math.PI * 0.79, -Math.PI * 0.21, '700 42px Georgia, "Times New Roman", serif', '#ffe4a6');
  arcText('NIGHTFALL · 1993', 197, Math.PI * 0.8, Math.PI * 0.2, '700 23px Georgia, "Times New Roman", serif', '#ffe4a6', true);
  // side stars
  for (const [sx, sy] of [[-196, 0], [196, 0]] as Array<[number, number]>) {
    ctx.save();
    ctx.translate(sx * 0.97, sy);
    ctx.fillStyle = '#ffe2a0';
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU - Math.PI / 2;
      const r = i % 2 === 0 ? 9 : 3.6;
      if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#3a2510';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  }

  // inner enamel disc
  const discG = rad(ctx, -30, -40, 10, 190, [[0, '#234740'], [0.5, '#122d29'], [0.82, '#0a1c19'], [1, '#05100e']]);
  ctx.beginPath();
  ctx.arc(0, 0, 172, 0, TAU);
  ctx.fillStyle = discG;
  ctx.fill();
  // storm streaks inside enamel
  ctx.save();
  ctx.beginPath();
  ctx.arc(0, 0, 170, 0, TAU);
  ctx.clip();
  for (let i = 0; i < 26; i++) {
    const x = lerp(-170, 170, rng());
    const y = lerp(-170, 170, rng());
    ctx.strokeStyle = rgba('#bfe0e6', 0.08 + rng() * 0.12);
    ctx.lineWidth = lerp(1.2, 3, rng());
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x - 20 - rng() * 12, y + 60 + rng() * 36);
    ctx.stroke();
  }
  softEllipse(ctx, -70, -76, 120, 80, '#bfe6e8', 0.16, 'screen');
  // ridge lines (mountain/fence motif)
  ctx.strokeStyle = 'rgba(255,214,140,0.18)';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(-160, 96);
  ctx.lineTo(-96, 44);
  ctx.lineTo(-46, 76);
  ctx.lineTo(6, 28);
  ctx.lineTo(66, 80);
  ctx.lineTo(110, 52);
  ctx.lineTo(164, 100);
  ctx.stroke();
  ctx.restore();

  // inner bronze ring
  ctx.beginPath();
  ctx.arc(0, 0, 172, 0, TAU);
  ctx.strokeStyle = lin(ctx, -170, -170, 170, 170, [[0, '#ffe2a8'], [0.4, '#c98a3e'], [0.7, '#7a4c20'], [1, '#e2ac54']]);
  ctx.lineWidth = 9;
  ctx.stroke();
  ctx.strokeStyle = '#1a1108';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.arc(0, 0, 176.5, 0, TAU);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, 167.5, 0, TAU);
  ctx.stroke();

  // ---- central motif: claw slashes + T-Rex head + lightning + fence ----
  ctx.save();
  ctx.beginPath();
  ctx.arc(0, 0, 164, 0, TAU);
  ctx.clip();
  // claw slashes (three deep red/ember rips behind the head)
  for (let i = 0; i < 3; i++) {
    const off = -34 + i * 30;
    ctx.save();
    ctx.translate(-6, -22 + off);
    ctx.rotate(0.58);
    const g = lin(ctx, 0, 0, 0, 240, [[0, 'rgba(255,158,88,0.92)'], [0.5, 'rgba(226,74,50,0.95)'], [1, 'rgba(120,30,22,0.16)']]);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(0, 5);
    ctx.quadraticCurveTo(120, -4, 258, -14);
    ctx.quadraticCurveTo(140, 16, 8, 24);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(30,10,6,0.82)';
    ctx.lineWidth = 3.4;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,228,176,0.58)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(12, 8);
    ctx.quadraticCurveTo(120, 0, 232, -8);
    ctx.stroke();
    ctx.restore();
  }
  // lightning bolt behind head (gold)
  ctx.save();
  ctx.translate(86, -100);
  ctx.rotate(0.18);
  ctx.fillStyle = lin(ctx, 0, 0, 40, 180, [[0, '#fff2c4'], [0.5, '#ffd166'], [1, '#e88a2b']]);
  ctx.beginPath();
  ctx.moveTo(18, 0);
  ctx.lineTo(-18, 78);
  ctx.lineTo(8, 78);
  ctx.lineTo(-16, 164);
  ctx.lineTo(44, 62);
  ctx.lineTo(14, 62);
  ctx.lineTo(42, 0);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#2a1a0b';
  ctx.lineWidth = 5;
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.restore();

  // T-Rex head profile facing left (original, sculpted gold relief)
  ctx.save();
  ctx.translate(20, 14);
  ctx.scale(0.66, 0.66);
  const headG = lin(ctx, -180, -110, 120, 140, [[0, '#fff0c0'], [0.3, '#ffd47a'], [0.58, '#e8a548'], [0.82, '#b06e2a'], [1, '#6e4218']]);
  const skull = new Path2D(
    'M -168 12 C -166 -14 -148 -34 -120 -42 C -98 -48 -78 -48 -62 -58 C -44 -72 -22 -84 2 -84 C 26 -84 48 -74 64 -58 C 78 -44 88 -26 94 -8 C 106 4 116 18 122 36 C 132 38 142 44 148 54 L 154 74 L 136 74 L 130 62 C 114 66 96 74 76 82 C 52 92 24 100 -4 102 C -34 104 -64 96 -86 82 C -104 70 -118 56 -128 40 L -150 46 L -166 42 L -158 28 L -170 24 Z',
  );
  ctx.fillStyle = headG;
  ctx.fill(skull);
  ctx.strokeStyle = '#1c1208';
  ctx.lineWidth = 11;
  ctx.lineJoin = 'round';
  ctx.stroke(skull);
  // rim highlight on top
  ctx.strokeStyle = 'rgba(255,248,220,0.8)';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-160, 6);
  ctx.bezierCurveTo(-154, -26, -124, -42, -94, -46);
  ctx.bezierCurveTo(-64, -52, -42, -68, 0, -80);
  ctx.bezierCurveTo(26, -84, 50, -72, 66, -54);
  ctx.stroke();
  // mouth interior
  ctx.fillStyle = '#2a0e09';
  ctx.beginPath();
  ctx.moveTo(-158, 34);
  ctx.bezierCurveTo(-120, 34, -74, 40, -36, 52);
  ctx.bezierCurveTo(-12, 60, 10, 62, 30, 58);
  ctx.lineTo(24, 78);
  ctx.bezierCurveTo(0, 88, -34, 86, -66, 76);
  ctx.bezierCurveTo(-100, 66, -128, 54, -152, 44);
  ctx.closePath();
  ctx.fill();
  // lower jaw (slightly lowered for a fiercer gape)
  ctx.save();
  ctx.translate(0, 9);
  const jawP = new Path2D('M -150 42 C -142 62 -126 78 -102 88 C -74 100 -38 104 -4 100 C 16 96 34 88 48 76 L 38 60 C 16 72 -14 78 -46 76 C -78 74 -108 62 -130 44 Z');
  ctx.fillStyle = lin(ctx, -150, 46, 40, 100, [[0, '#b06e2a'], [0.5, '#e8a548'], [1, '#7a4a1c']]);
  ctx.fill(jawP);
  ctx.strokeStyle = '#1c1208';
  ctx.lineWidth = 10;
  ctx.stroke(jawP);
  ctx.restore();
  // teeth
  const tG = lin(ctx, 0, 40, 0, 80, [[0, '#fff8e0'], [1, '#c9a96a']]);
  ctx.fillStyle = tG;
  const toothList: Array<[number, number, number, number]> = [[-136, 40, 7, 18], [-116, 42, 7, 16], [-98, 46, 8, 20], [-78, 50, 8, 18], [-58, 54, 9, 24], [-36, 58, 8, 18], [-16, 60, 8, 20], [2, 60, 8, 18], [18, 58, 7, 15]];
  for (const [x, y, w, h] of toothList) {
    ctx.beginPath();
    ctx.moveTo(x - w, y - 3);
    ctx.quadraticCurveTo(x, y + h * 0.55, x + 1, y + h);
    ctx.quadraticCurveTo(x + w, y + h * 0.45, x + w, y - 2);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#3a2812';
    ctx.lineWidth = 2.6;
    ctx.stroke();
  }
  ctx.save();
  ctx.translate(0, 9);
  for (const [x, y, w, h] of [[-112, 82, 6, 16], [-88, 90, 7, 20], [-60, 94, 8, 18], [-32, 96, 7, 18], [-4, 96, 7, 16], [20, 92, 6, 14]] as Array<[number, number, number, number]>) {
    ctx.beginPath();
    ctx.moveTo(x - w, y + 2);
    ctx.quadraticCurveTo(x + 1, y - h * 0.55, x + 1, y - h);
    ctx.quadraticCurveTo(x + w, y - h * 0.45, x + w, y + 2);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#3a2812';
    ctx.lineWidth = 2.6;
    ctx.stroke();
  }
  ctx.restore();
  // deep shadow beneath the jaw for relief
  softEllipse(ctx, -6, 96, 88, 22, '#140c06', 0.42);
  // brow ridge + eye socket
  ctx.fillStyle = '#1c1208';
  ctx.beginPath();
  ctx.moveTo(-76, -56);
  ctx.bezierCurveTo(-44, -74, -4, -82, 32, -70);
  ctx.bezierCurveTo(56, -62, 76, -48, 88, -32);
  ctx.bezierCurveTo(60, -44, 26, -50, -6, -48);
  ctx.bezierCurveTo(-34, -46, -58, -40, -78, -30);
  ctx.closePath();
  ctx.fill();
  // eye socket shadow
  softEllipse(ctx, 6, -16, 26, 18, '#120c06', 0.9);
  // glowing eye
  ctx.save();
  ctx.shadowColor = '#ffd166';
  ctx.shadowBlur = 34;
  ctx.fillStyle = rad(ctx, 6, -16, 2, 22, [[0, '#fffbe8'], [0.35, '#ffe07a'], [0.8, '#f09a2e'], [1, '#a85a16']]);
  ctx.beginPath();
  ctx.ellipse(6, -15, 19.5, 12.6, 0.2, 0, TAU);
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = '#140c06';
  ctx.beginPath();
  ctx.ellipse(7, -15, 4.8, 11.6, 0.2, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#fffbe8';
  ctx.beginPath();
  ctx.arc(0, -21, 4, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = '#140c06';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.ellipse(6, -15, 25.5, 16.4, 0.2, Math.PI * 1.0, Math.PI * 1.94);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,214,140,0.75)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.ellipse(6, -11, 25.5, 16.4, 0.2, 0.16, Math.PI * 0.86);
  ctx.stroke();
  // nostril & cheek creases
  ctx.fillStyle = '#1c1208';
  ctx.beginPath();
  ctx.ellipse(-134, 4, 8, 5, 0.3, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = 'rgba(60,36,14,0.8)';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-44, -10);
  ctx.quadraticCurveTo(-24, 10, -14, 34);
  ctx.moveTo(-70, 12);
  ctx.quadraticCurveTo(-52, 26, -44, 48);
  ctx.stroke();
  // scars
  ctx.strokeStyle = 'rgba(255,244,210,0.42)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(40, 4);
  ctx.lineTo(56, 24);
  ctx.moveTo(55, 2);
  ctx.lineTo(42, 27);
  ctx.stroke();
  ctx.restore();

  // fence-post motif along the lower inner rim
  ctx.save();
  for (let i = 0; i < 7; i++) {
    const x = -90 + i * 30;
    const h = 26 + Math.sin(i * 1.1) * 6;
    ctx.fillStyle = '#0c1513';
    ctx.beginPath();
    ctx.roundRect(x - 6, 122 - h, 12, h + 12, 2);
    ctx.fill();
    ctx.strokeStyle = '#c98a3e';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = '#ffd88a';
    ctx.beginPath();
    ctx.arc(x, 120 - h, 4, 0, TAU);
    ctx.fill();
    softEllipse(ctx, x, 120 - h, 16, 12, '#ffc46a', 0.6, 'screen');
  }
  ctx.strokeStyle = '#ffcf80';
  ctx.lineWidth = 2.4;
  for (const yy of [108, 126]) {
    ctx.beginPath();
    ctx.moveTo(-100, yy);
    ctx.lineTo(104, yy);
    ctx.stroke();
  }
  ctx.restore();
  ctx.restore();

  // glassy specular sweep & scratches
  ctx.save();
  ctx.beginPath();
  ctx.arc(0, 0, 240, 0, TAU);
  ctx.clip();
  const spec = lin(ctx, -200, -230, -20, 40, [[0, 'rgba(255,246,214,0.32)'], [0.5, 'rgba(255,240,200,0.1)'], [1, 'rgba(255,240,200,0)']]);
  ctx.fillStyle = spec;
  ctx.beginPath();
  ctx.moveTo(-250, -120);
  ctx.bezierCurveTo(-170, -250, 10, -270, 160, -200);
  ctx.bezierCurveTo(40, -190, -100, -120, -180, 10);
  ctx.closePath();
  ctx.fill();
  for (let i = 0; i < 16; i++) {
    const x = lerp(-200, 200, rng());
    const y = lerp(-200, 200, rng());
    ctx.strokeStyle = rgba('#fff0cc', 0.12 + rng() * 0.12);
    ctx.lineWidth = lerp(1, 2.4, rng());
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + lerp(-24, 24, rng()), y + lerp(10, 34, rng()));
    ctx.stroke();
  }
  ctx.restore();
  ctx.restore();
}

/* ============================================================================
 * 20. ICONS — 48 consistent amber/bone equipment & HUD glyphs (128×128)
 * ========================================================================== */

const IC = {
  ink: '#08110f', amber: '#f2b33d', hi: '#ffe7a8', lo: '#a8631a', ember: '#ff8a3c',
  bone: '#f4e9cf', boneD: '#c9b78d', steel: '#a9b6b2', steelD: '#3f504c',
  red: '#e24a32', redHi: '#ff9a78', redD: '#8f2a20', teal: '#2f5f5c', tealD: '#173230',
  green: '#8fb063', wood: '#9a6a3a', woodD: '#4a2f1a', copper: '#d98a4a', gold: '#ffd166',
};

type IconDraw = (c: Ctx) => void;

function ip(c: Ctx, path: () => void, fill: string | CanvasGradient, lw = 5.5, stroke = IC.ink): void {
  c.beginPath();
  path();
  c.fillStyle = fill;
  c.fill();
  if (lw > 0) {
    c.lineJoin = 'round';
    c.lineCap = 'round';
    c.strokeStyle = stroke;
    c.lineWidth = lw;
    c.stroke();
  }
}
function ipoly(c: Ctx, pts: Array<[number, number]>, fill: string | CanvasGradient, lw = 5.5, stroke = IC.ink): void {
  ip(c, () => {
    pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
    c.closePath();
  }, fill, lw, stroke);
}
function irrect(c: Ctx, x: number, y: number, w: number, h: number, r: number, fill: string | CanvasGradient, lw = 5.5, stroke = IC.ink): void {
  ip(c, () => c.roundRect(x, y, w, h, r), fill, lw, stroke);
}
function icirc(c: Ctx, x: number, y: number, r: number, fill: string | CanvasGradient, lw = 5.5, stroke = IC.ink): void {
  ip(c, () => c.arc(x, y, r, 0, TAU), fill, lw, stroke);
}
function iline(c: Ctx, pts: Array<[number, number]>, color: string, lw = 3, alpha = 1, close = false): void {
  c.save();
  c.globalAlpha = alpha;
  c.strokeStyle = color;
  c.lineWidth = lw;
  c.lineCap = 'round';
  c.lineJoin = 'round';
  c.beginPath();
  pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
  if (close) c.closePath();
  c.stroke();
  c.restore();
}
function lg(c: Ctx, x0: number, y0: number, x1: number, y1: number, stops: Array<[number, string]>): CanvasGradient {
  const g = c.createLinearGradient(x0, y0, x1, y1);
  stops.forEach(([p, col]) => g.addColorStop(p, col));
  return g;
}
function rg(c: Ctx, x: number, y: number, r: number, stops: Array<[number, string]>): CanvasGradient {
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  stops.forEach(([p, col]) => g.addColorStop(p, col));
  return g;
}
const gAmber = (c: Ctx, x0 = 24, y0 = 20, x1 = 104, y1 = 110): CanvasGradient => lg(c, x0, y0, x1, y1, [[0, IC.hi], [0.32, IC.gold], [0.62, IC.amber], [1, IC.lo]]);
const gSteel = (c: Ctx, x0 = 20, y0 = 20, x1 = 108, y1 = 108): CanvasGradient => lg(c, x0, y0, x1, y1, [[0, '#e2ebe8'], [0.35, IC.steel], [0.68, '#5d6f6b'], [1, IC.steelD]]);
const gBone = (c: Ctx, x0 = 20, y0 = 20, x1 = 108, y1 = 108): CanvasGradient => lg(c, x0, y0, x1, y1, [[0, '#fff8e4'], [0.5, IC.bone], [1, IC.boneD]]);
const gWood = (c: Ctx, x0 = 20, y0 = 20, x1 = 108, y1 = 108): CanvasGradient => lg(c, x0, y0, x1, y1, [[0, '#d2a066'], [0.45, IC.wood], [1, IC.woodD]]);
const gRed = (c: Ctx, x0 = 24, y0 = 18, x1 = 104, y1 = 112): CanvasGradient => lg(c, x0, y0, x1, y1, [[0, '#ffb08a'], [0.4, IC.red], [1, IC.redD]]);
const gTeal = (c: Ctx, x0 = 24, y0 = 20, x1 = 104, y1 = 110): CanvasGradient => lg(c, x0, y0, x1, y1, [[0, '#4f8a80'], [0.5, IC.teal], [1, IC.tealD]]);

function iconUnderlay(c: Ctx): void {
  // subtle dark vignette disc so amber glyphs read on any UI surface; corners stay transparent
  softEllipse(c, 64, 64, 62, 62, '#040a08', 0.62);
  softEllipse(c, 64, 60, 46, 42, '#ffb347', 0.1, 'screen');
}

/* ---------- weapons ---------- */
function iconPistol(c: Ctx): void {
  // slide
  ipoly(c, [[14, 44], [92, 36], [104, 44], [104, 56], [96, 60], [38, 64], [18, 62]], gAmber(c), 6);
  // grip
  ipoly(c, [[38, 62], [64, 62], [58, 106], [32, 110], [26, 104]], gWood(c, 30, 60, 60, 110), 6);
  // grip panel
  ipoly(c, [[40, 70], [56, 70], [52, 98], [38, 100]], '#2e1f13', 3);
  iline(c, [[43, 76], [51, 76], [49, 90], [41, 92]], IC.amber, 2.6, 0.8);
  // trigger guard
  iline(c, [[64, 64], [78, 68], [82, 82], [72, 88], [62, 84]], IC.steelD, 5.5);
  iline(c, [[70, 68], [72, 80]], IC.steel, 2.4);
  // muzzle
  icirc(c, 103, 50, 6.5, '#1a211e', 4);
  icirc(c, 103, 50, 2.6, IC.hi, 0);
  // top highlight & sight
  iline(c, [[20, 44], [88, 37]], '#fff6d8', 3.2, 0.9);
  ipoly(c, [[84, 34], [92, 30], [94, 34], [88, 37]], gSteel(c), 3);
  // slide serrations
  for (let i = 0; i < 4; i++) iline(c, [[66 + i * 6, 46], [64 + i * 6, 58]], '#6e3c14', 2.4, 0.7);
}
function iconShotgun(c: Ctx): void {
  // stock
  ipoly(c, [[8, 98], [22, 110], [56, 96], [66, 80], [48, 70], [22, 84]], gWood(c, 8, 70, 66, 112), 6);
  iline(c, [[22, 94], [42, 84]], '#ffe0aa', 2.8, 0.7);
  // receiver
  ipoly(c, [[44, 74], [68, 60], [88, 64], [86, 82], [60, 92]], gSteel(c, 44, 60, 88, 92), 6);
  iline(c, [[52, 74], [70, 64]], '#fff6d8', 2.8, 0.85);
  // double barrels (upper steel + under barrel, clearly two tubes)
  ipoly(c, [[80, 60], [118, 28], [128, 34], [92, 70]], gSteel(c, 80, 28, 128, 70), 5.6);
  ipoly(c, [[74, 68], [110, 38], [120, 44], [86, 78]], gSteel(c, 74, 38, 120, 78), 5.6);
  iline(c, [[84, 60], [118, 31]], '#fff6d8', 2.8, 0.9);
  iline(c, [[78, 68], [110, 41]], '#ffe7a8', 2.2, 0.65);
  // rib between barrels
  iline(c, [[88, 68], [122, 38]], IC.ink, 4.4, 0.9);
  // pump fore-end (ribbed, chunky)
  ipoly(c, [[50, 64], [82, 38], [100, 48], [74, 72], [58, 74]], gWood(c, 50, 38, 100, 74), 5.8);
  for (let i = 0; i < 4; i++) iline(c, [[62 + i * 7, 62 - i * 5], [68 + i * 7, 72 - i * 5]], '#3a2412', 3, 0.85);
  iline(c, [[62, 56], [84, 39]], '#ffe0aa', 2.8, 0.7);
  // muzzle
  icirc(c, 124, 30, 5, '#1a211e', 4);
  icirc(c, 113, 39, 4.2, '#1a211e', 3.4);
  // trigger guard
  iline(c, [[64, 84], [74, 94], [88, 88]], IC.steelD, 5);
  iline(c, [[76, 86], [78, 92]], IC.amber, 2.6);
  // spare shells on the stock
  irrect(c, 26, 82, 9, 20, 3, gRed(c, 26, 82, 35, 102), 3.6);
  irrect(c, 26, 96, 9, 7, 2, gAmber(c, 26, 96, 35, 103), 2.8);
}
function iconRifle(c: Ctx): void {
  // stock
  ipoly(c, [[8, 108], [36, 92], [52, 84], [62, 92], [48, 102], [34, 114], [16, 118]], gWood(c, 8, 84, 62, 118), 6);
  // receiver
  ipoly(c, [[48, 82], [76, 62], [90, 70], [78, 88], [62, 96]], gAmber(c, 48, 62, 90, 96), 6);
  // barrel
  ipoly(c, [[72, 66], [114, 24], [120, 30], [84, 76]], gSteel(c, 72, 24, 120, 76), 5);
  ipoly(c, [[66, 74], [104, 38], [109, 44], [74, 83]], gSteel(c, 66, 38, 109, 83), 4.5);
  // scope
  ipoly(c, [[54, 58], [86, 30], [98, 38], [66, 68]], gSteel(c, 54, 30, 98, 68), 5.5);
  icirc(c, 92, 34, 9, '#16211f', 4.5);
  icirc(c, 92, 34, 4.6, gAmber(c, 88, 30, 96, 38), 0);
  icirc(c, 90.4, 32.4, 1.8, '#fffbe8', 0);
  iline(c, [[58, 62], [86, 38]], '#fff6d8', 2.6, 0.9);
  // sling
  iline(c, [[40, 106], [56, 120], [80, 102]], IC.woodD, 5, 0.95);
  // bolt
  iline(c, [[74, 86], [84, 96], [92, 94]], IC.steelD, 5);
  icirc(c, 93, 94, 4.4, gAmber(c), 3.4);
  // muzzle
  icirc(c, 118, 28, 3.6, '#1a211e', 2.4);
}
function iconTranq(c: Ctx): void {
  // body (fat dart rifle)
  ipoly(c, [[18, 56], [76, 42], [94, 48], [96, 62], [70, 74], [24, 80], [12, 70]], gTeal(c, 14, 42, 96, 80), 6);
  // grip
  ipoly(c, [[36, 74], [62, 72], [58, 110], [32, 114], [26, 104]], gWood(c, 26, 72, 62, 114), 6);
  // canister under barrel
  ipoly(c, [[24, 78], [66, 70], [72, 84], [30, 94]], gSteel(c, 24, 70, 72, 94), 5);
  iline(c, [[32, 84], [64, 77]], IC.green, 5, 0.9);
  // muzzle + dart
  ipoly(c, [[90, 48], [106, 44], [110, 58], [96, 64]], gAmber(c, 90, 44, 110, 64), 5.5);
  iline(c, [[108, 48], [122, 40]], IC.bone, 4.2);
  ipoly(c, [[114, 38], [124, 28], [125, 38], [118, 44]], gRed(c, 114, 28, 125, 44), 3.6);
  ipoly(c, [[110, 52], [121, 56], [116, 62], [108, 58]], gRed(c, 108, 52, 121, 62), 3.4);
  // scope
  ipoly(c, [[42, 48], [74, 38], [80, 46], [48, 58]], gSteel(c, 42, 38, 80, 58), 5);
  icirc(c, 78, 42, 6.4, '#16211f', 3.6);
  icirc(c, 79, 41, 2.6, IC.gold, 0);
  // gauge
  icirc(c, 46, 60, 7, gBone(c), 3.4);
  iline(c, [[46, 60], [50, 56]], IC.red, 2.4);
  iline(c, [[24, 58], [72, 46]], '#fff6d8', 2.6, 0.85);
}
function iconStun(c: Ctx): void {
  // glow
  softEllipse(c, 64, 28, 44, 32, '#ffe8a0', 0.55, 'screen');
  // baton shaft
  ipoly(c, [[56, 86], [64, 40], [76, 40], [72, 88]], gSteel(c, 56, 40, 76, 88), 6);
  iline(c, [[63, 82], [68, 46]], '#fff6d8', 3, 0.9);
  // grip
  ipoly(c, [[54, 84], [76, 86], [80, 116], [56, 118]], gWood(c, 54, 84, 80, 118), 6);
  for (const y of [94, 104, 112]) iline(c, [[58, y], [77, y + 1]], IC.amber, 4.5);
  // prongs
  ipoly(c, [[60, 42], [48, 16], [58, 12], [68, 38]], gSteel(c, 46, 12, 68, 42), 5.5);
  ipoly(c, [[72, 38], [82, 10], [92, 16], [80, 44]], gSteel(c, 72, 10, 92, 44), 5.5);
  icirc(c, 54, 14, 4.4, gAmber(c, 48, 10, 60, 20), 3.4);
  icirc(c, 87, 13, 4.4, gAmber(c, 82, 8, 94, 20), 3.4);
  // arcs
  iline(c, [[56, 12], [48, 26], [58, 30], [46, 44]], '#fffbe8', 3.4);
  iline(c, [[88, 10], [96, 24], [86, 28], [98, 40]], '#fffbe8', 3.4);
  iline(c, [[70, 30], [70, 18], [78, 22]], IC.gold, 3);
  iline(c, [[52, 8], [40, 4], [34, 10]], IC.gold, 2.8, 0.9);
  iline(c, [[90, 6], [102, 0]], IC.gold, 2.8, 0.9);
}
function iconFlare(c: Ctx): void {
  softEllipse(c, 100, 30, 44, 40, '#ffd08a', 0.6, 'screen');
  // barrel
  ipoly(c, [[20, 74], [78, 48], [94, 34], [106, 44], [96, 62], [82, 72], [34, 94], [16, 88]], gRed(c, 16, 34, 106, 94), 6);
  // muzzle ring
  ipoly(c, [[86, 36], [106, 30], [112, 42], [98, 52]], gAmber(c, 86, 30, 112, 52), 5.5);
  // grip
  ipoly(c, [[34, 88], [60, 80], [68, 112], [44, 120], [30, 112]], gWood(c, 30, 80, 68, 120), 6);
  ipoly(c, [[42, 94], [56, 90], [62, 110], [48, 116]], '#2e1f13', 3);
  // trigger guard
  iline(c, [[62, 74], [78, 82], [80, 96], [66, 98]], IC.steelD, 5);
  // flare flame at muzzle
  const fl = rg(c, 100, 28, 30, [[0, '#fffbe8'], [0.32, '#ffe07a'], [0.68, '#ff9a3c'], [1, 'rgba(226,74,50,0)']]);
  c.fillStyle = fl;
  c.beginPath();
  c.arc(100, 28, 28, 0, TAU);
  c.fill();
  ipoly(c, [[96, 26], [100, 8], [106, 18], [112, 6], [112, 26], [104, 36]], '#fff3c4', 3.4);
  // sparks
  for (const [sx, sy] of [[84, 10], [120, 18], [118, 42], [78, 26]] as Array<[number, number]>) icirc(c, sx, sy, 2.8, IC.hi, 0);
  // highlight
  iline(c, [[28, 76], [76, 54]], '#fff6d8', 3, 0.85);
  iline(c, [[42, 100], [52, 97]], '#ffe7a8', 2.6, 0.7);
}
function iconHammer(c: Ctx): void {
  // handle
  ipoly(c, [[26, 114], [34, 108], [76, 52], [86, 54], [84, 64], [42, 116], [30, 120]], gWood(c, 26, 52, 86, 120), 6);
  iline(c, [[34, 108], [74, 58]], '#ffe7a8', 2.8, 0.75);
  // grip wrap
  for (const y of [98, 106, 114]) iline(c, [[28 + (118 - y) * 0.05, y], [42, y - 6]], IC.ink, 5);
  // head: pick (curving left-down) + flat face
  ipoly(c, [[84, 52], [68, 42], [44, 44], [24, 54], [22, 62], [42, 60], [64, 58], [80, 64]], gSteel(c, 22, 42, 84, 64), 6);
  ipoly(c, [[82, 38], [112, 22], [118, 34], [94, 54], [80, 56]], gAmber(c, 80, 22, 118, 56), 6);
  iline(c, [[84, 38], [110, 25]], '#fff6d8', 3, 0.9);
  iline(c, [[38, 48], [62, 45], [80, 50]], '#fff6d8', 2.6, 0.75);
  // collar
  ipoly(c, [[76, 54], [92, 48], [96, 62], [82, 70]], gSteel(c, 76, 48, 96, 70), 4.8);
}
/* ---------- ammo ---------- */
function iconAmmoPistol(c: Ctx): void {
  const round = (x: number, y: number, rot: number, s = 1): void => {
    c.save();
    c.translate(x, y);
    c.rotate(rot);
    c.scale(s, s);
    ipoly(c, [[-11, 12], [11, 12], [11, 56], [-11, 56]], gAmber(c, -11, 12, 11, 56), 5.5);
    ipoly(c, [[-11, 22], [11, 22], [11, 56], [-11, 56]], gBone(c, -11, 22, 11, 56), 0);
    ipoly(c, [[-11, 12], [-9, 2], [-4, -8], [0, -12], [4, -8], [9, 2], [11, 12]], gWood(c, -11, -12, 11, 12), 5.5);
    iline(c, [[-4, 18], [-4, 50]], '#fff6d8', 3, 0.8);
    iline(c, [[6, 26], [6, 52]], '#6e3c14', 2, 0.5);
    c.restore();
  };
  round(44, 60, -0.14, 1);
  round(74, 60, 0.12, 1);
  round(59, 68, 0.01, 1.06);
}
function iconAmmoShotgun(c: Ctx): void {
  const shell = (x: number, y: number, rot: number): void => {
    c.save();
    c.translate(x, y);
    c.rotate(rot);
    ipoly(c, [[-15, -42], [15, -42], [15, 28], [-15, 28]], gRed(c, -15, -42, 15, 28), 6);
    ipoly(c, [[-15, 28], [15, 28], [16, 48], [-16, 48]], gAmber(c, -16, 28, 16, 48), 6);
    ipoly(c, [[-15, 38], [15, 38], [15, 48], [-15, 48]], gSteel(c, -15, 38, 15, 48), 4.4);
    iline(c, [[-9, -34], [-9, 24]], '#ffd0b8', 3.2, 0.75);
    iline(c, [[8, -36], [8, 22]], '#7a1f18', 2.6, 0.65);
    iline(c, [[-10, -42], [0, -34], [10, -42]], IC.bone, 3.2);
    iline(c, [[-4, -42], [0, -36], [4, -42]], IC.bone, 2.4);
    c.restore();
  };
  shell(46, 70, -0.16);
  shell(80, 68, 0.14);
}
function iconAmmoRifle(c: Ctx): void {
  const round = (x: number, y: number, rot: number): void => {
    c.save();
    c.translate(x, y);
    c.rotate(rot);
    ipoly(c, [[-9, -14], [9, -14], [10, 52], [6, 58], [-6, 58], [-10, 52]], gAmber(c, -10, -14, 10, 58), 5.5);
    ipoly(c, [[-9, 18], [9, 18], [9, 52], [-9, 52]], gBone(c, -9, 18, 9, 52), 0);
    ipoly(c, [[-9, -14], [-8, -30], [-4, -46], [0, -52], [4, -46], [8, -30], [9, -14]], gWood(c, -9, -52, 9, -14), 5.5);
    iline(c, [[-3, 20], [-3, 52]], '#fff6d8', 2.8, 0.8);
    iline(c, [[-8, 8], [-8, 16]], '#6e3c14', 2.4, 0.8);
    c.restore();
  };
  round(46, 68, -0.18);
  round(82, 66, 0.16);
}
function iconAmmoTranq(c: Ctx): void {
  // two crossed darts
  for (const [x, y, rot] of [[64, 66, -0.72], [64, 66, 0.72]] as Array<[number, number, number]>) {
    c.save();
    c.translate(x, y);
    c.rotate(rot);
    // needle
    ipoly(c, [[-46, -4], [28, -5], [28, 5], [-46, 4]], gSteel(c, -46, -5, 28, 5), 4.6);
    ipoly(c, [[-46, -4], [-58, 0], [-46, 4]], gSteel(c, -58, -4, -46, 4), 4.2);
    // body / vial
    ipoly(c, [[26, -9], [50, -9], [50, 9], [26, 9]], gAmber(c, 26, -9, 50, 9), 5.5);
    iline(c, [[34, -5], [34, 5]], IC.hi, 2.6, 0.85);
    iline(c, [[42, -5], [42, 5]], '#6e3c14', 2.2, 0.7);
    // fletching
    ipoly(c, [[48, -8], [62, -16], [60, -2], [50, 0]], gRed(c, 48, -16, 62, 0), 4.4);
    ipoly(c, [[48, 8], [62, 16], [60, 2], [50, 0]], gRed(c, 48, 0, 62, 16), 4.4);
    c.restore();
  }
  // droplets
  icirc(c, 92, 94, 4.4, IC.amber, 2.8);
  icirc(c, 32, 32, 3.6, IC.amber, 2.4);
  softEllipse(c, 64, 66, 40, 36, '#ffc46a', 0.16, 'screen');
}
function iconAmmoFlare(c: Ctx): void {
  // flare canister
  ipoly(c, [[42, 46], [86, 46], [88, 104], [40, 104]], gRed(c, 40, 46, 88, 104), 6);
  ipoly(c, [[42, 46], [86, 46], [86, 62], [42, 62]], gAmber(c, 42, 46, 86, 62), 5.4);
  iline(c, [[48, 70], [48, 98]], '#ffd0b8', 3.4, 0.75);
  iline(c, [[62, 68], [62, 100]], '#7a1f18', 2.6, 0.6);
  irrect(c, 50, 74, 28, 14, 3, gBone(c, 50, 74, 78, 88), 3.4);
  iline(c, [[56, 81], [72, 81]], IC.red, 4);
  // burning tip
  const fl = rg(c, 64, 34, 28, [[0, '#fffbe8'], [0.3, '#ffe07a'], [0.7, '#ff9a3c'], [1, 'rgba(226,74,50,0)']]);
  c.fillStyle = fl;
  c.beginPath();
  c.arc(64, 34, 26, 0, TAU);
  c.fill();
  ipoly(c, [[64, 8], [74, 26], [64, 34], [54, 26]], '#fff3c4', 3.4);
  ipoly(c, [[64, 16], [70, 28], [64, 34], [58, 28]], '#ffd166', 2.4);
  for (const [sx, sy] of [[44, 22], [86, 20], [36, 38], [94, 36]] as Array<[number, number]>) icirc(c, sx, sy, 2.8, IC.hi, 0);
}
/* ---------- items ---------- */
function iconMedkit(c: Ctx): void {
  // handle
  ipoly(c, [[46, 32], [46, 22], [82, 22], [82, 32]], gSteel(c, 46, 22, 82, 32), 5.5);
  // bag body
  irrect(c, 16, 36, 96, 68, 12, gAmber(c, 16, 36, 112, 104), 6.5);
  // flap
  ip(c, () => { c.moveTo(18, 48); c.quadraticCurveTo(64, 26, 110, 48); c.lineTo(110, 62); c.quadraticCurveTo(64, 42, 18, 62); c.closePath(); }, gBone(c, 18, 34, 110, 62), 5.5);
  // strap + buckle
  iline(c, [[24, 86], [104, 86]], IC.woodD, 7);
  irrect(c, 54, 78, 20, 16, 3, gSteel(c, 54, 78, 74, 94), 4.4);
  // red cross
  irrect(c, 55, 44, 18, 42, 4, gRed(c, 55, 44, 73, 86), 4.6);
  irrect(c, 43, 56, 42, 18, 4, gRed(c, 43, 56, 85, 74), 4.6);
  iline(c, [[60, 48], [60, 62]], '#ffd0b8', 3, 0.8);
  iline(c, [[47, 61], [58, 61]], '#ffd0b8', 3, 0.8);
  // highlight
  iline(c, [[24, 44], [40, 42]], '#fff6d8', 3, 0.8);
}
function iconBattery(c: Ctx): void {
  // terminal
  irrect(c, 52, 14, 24, 14, 4, gSteel(c, 52, 14, 76, 28), 5);
  // body
  irrect(c, 38, 26, 52, 82, 8, gTeal(c, 38, 26, 90, 108), 6.5);
  // amber caps
  irrect(c, 38, 26, 52, 16, 6, gAmber(c, 38, 26, 90, 42), 5.5);
  irrect(c, 38, 92, 52, 16, 6, gAmber(c, 38, 92, 90, 108), 5.5);
  // lightning glyph
  ipoly(c, [[66, 44], [48, 68], [60, 68], [54, 92], [78, 62], [65, 62], [74, 44]], gBone(c, 48, 44, 78, 92), 4.6);
  // highlight
  iline(c, [[46, 48], [46, 88]], '#fff6d8', 3.4, 0.75);
  iline(c, [[82, 48], [82, 86]], '#0d2422', 4, 0.5);
  // charge ticks
  for (const y of [52, 64, 76]) icirc(c, 34, y, 2.2, IC.amber, 0);
}
function iconDecoy(c: Ctx): void {
  // aroma waves
  for (const [x, y, k] of [[46, 30, 1], [64, 22, 1.1], [82, 30, 1]] as Array<[number, number, number]>) {
    c.save();
    c.strokeStyle = IC.amber;
    c.globalAlpha = 0.9;
    c.lineWidth = 4.2 * k;
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(x, y + 16);
    c.bezierCurveTo(x - 10, y + 8, x + 10, y + 2, x, y - 8);
    c.bezierCurveTo(x - 8, y - 16, x + 6, y - 22, x + 2, y - 30);
    c.stroke();
    c.restore();
  }
  softEllipse(c, 64, 84, 46, 34, '#ffb86a', 0.22, 'screen');
  // burlap sack
  ipoly(c, [[56, 50], [72, 50], [84, 60], [86, 86], [72, 108], [56, 108], [42, 86], [44, 60]], gAmber(c, 42, 50, 86, 108), 6);
  // folds
  iline(c, [[52, 70], [58, 92]], '#6e3c14', 4, 0.75);
  iline(c, [[76, 70], [70, 92]], '#6e3c14', 4, 0.75);
  iline(c, [[60, 62], [64, 100]], '#fff6d8', 3, 0.55);
  // tied neck
  ipoly(c, [[54, 48], [74, 48], [78, 58], [50, 58]], gWood(c, 50, 48, 78, 58), 5.5);
  iline(c, [[54, 52], [36, 44], [32, 52]], IC.bone, 4.4);
  iline(c, [[74, 52], [92, 44], [96, 52]], IC.bone, 4.4);
  // red tag
  ipoly(c, [[84, 74], [100, 80], [96, 94], [82, 88]], gRed(c, 82, 74, 100, 94), 4);
  icirc(c, 88, 82, 2.2, IC.bone, 0);
}
function iconTrap(c: Ctx): void {
  // chain
  for (let i = 0; i < 4; i++) {
    c.save();
    c.translate(24 + i * 12, 98 + i * 2);
    c.rotate(0.5);
    c.strokeStyle = IC.ink;
    c.lineWidth = 7;
    c.beginPath();
    c.ellipse(0, 0, 8, 5, 0, 0, TAU);
    c.stroke();
    c.strokeStyle = IC.steel;
    c.lineWidth = 2.6;
    c.beginPath();
    c.ellipse(0, 0, 8, 5, 0, 0, TAU);
    c.stroke();
    c.restore();
  }
  // base plate
  ip(c, () => c.ellipse(64, 94, 44, 14, 0, 0, TAU), gSteel(c, 20, 80, 108, 108), 6);
  ip(c, () => c.ellipse(64, 90, 32, 9, 0, 0, TAU), gTeal(c, 32, 80, 96, 100), 4.4);
  // open jaws (two toothed arcs)
  for (const dir of [-1, 1]) {
    c.save();
    c.translate(64, 82);
    c.rotate(dir * 0.42);
    const jaw = (): void => {
      c.beginPath();
      c.arc(0, 8, 42, Math.PI * 1.02, Math.PI * 1.98);
      c.arc(0, 8, 26, Math.PI * 1.98, Math.PI * 1.02, true);
      c.closePath();
    };
    ip(c, jaw, gSteel(c, -42, -36, 42, 12), 6);
    // teeth
    for (let i = 0; i < 7; i++) {
      const a = Math.PI * 1.08 + (i / 6) * Math.PI * 0.84;
      const x = Math.cos(a) * 40;
      const y = 8 + Math.sin(a) * 40;
      ipoly(c, [[x - 5, y + 2], [x + 5, y + 2], [Math.cos(a) * 56, 8 + Math.sin(a) * 56]], gBone(c, x - 5, y - 12, x + 5, y + 2), 3.6);
    }
    iline(c, [[-30, -22], [-14, -32], [8, -35]], '#fff6d8', 3, 0.85);
    c.restore();
  }
  // pressure plate
  ip(c, () => { c.moveTo(46, 84); c.quadraticCurveTo(64, 68, 82, 84); c.closePath(); }, gAmber(c, 46, 68, 82, 84), 5);
  icirc(c, 64, 80, 5.4, gBone(c, 58, 74, 70, 86), 3.4);
  // trigger lever
  iline(c, [[92, 76], [110, 62], [116, 68]], IC.steelD, 6);
  iline(c, [[96, 74], [112, 63]], IC.amber, 2.8, 0.9);
  softEllipse(c, 64, 48, 46, 34, '#ffc46a', 0.14, 'screen');
}
function iconPartBarricade(c: Ctx): void {
  // crossed planks
  ipoly(c, [[14, 96], [26, 108], [104, 32], [96, 20]], gWood(c, 14, 20, 104, 108), 6);
  ipoly(c, [[104, 96], [94, 108], [16, 34], [26, 22]], gWood(c, 16, 22, 104, 108), 6);
  // wood grain
  iline(c, [[36, 84], [86, 38]], '#ffe0aa', 2.8, 0.6);
  iline(c, [[46, 96], [96, 50]], '#3a2412', 2.6, 0.6);
  iline(c, [[24, 40], [40, 24]], '#ffe0aa', 2.6, 0.55);
  // steel bracket
  irrect(c, 44, 44, 40, 40, 6, gSteel(c, 44, 44, 84, 84), 5.5);
  icirc(c, 54, 54, 4.2, gAmber(c, 48, 48, 60, 60), 3.2);
  icirc(c, 74, 54, 4.2, gAmber(c, 68, 48, 80, 60), 3.2);
  icirc(c, 54, 74, 4.2, gAmber(c, 48, 68, 60, 80), 3.2);
  icirc(c, 74, 74, 4.2, gAmber(c, 68, 68, 80, 80), 3.2);
  // metal strap
  ipoly(c, [[70, 26], [86, 16], [104, 34], [94, 44]], gSteel(c, 70, 16, 104, 44), 5);
  iline(c, [[80, 26], [96, 40]], IC.ink, 4.4, 0.8);
  softEllipse(c, 64, 64, 48, 44, '#ffc46a', 0.12, 'screen');
}
function iconPartLight(c: Ctx): void {
  // light rays
  for (let i = 0; i < 7; i++) {
    const a = -Math.PI * 0.86 + (i / 6) * Math.PI * 0.72;
    const x0 = 64 + Math.cos(a) * 34;
    const y0 = 48 + Math.sin(a) * 34;
    const x1 = 64 + Math.cos(a) * 58;
    const y1 = 48 + Math.sin(a) * 58;
    iline(c, [[x0, y0], [x1, y1]], IC.hi, i % 2 ? 5 : 6.4, 0.92);
  }
  softEllipse(c, 64, 48, 42, 34, '#ffe2a0', 0.5, 'screen');
  // housing
  ipoly(c, [[34, 44], [94, 44], [100, 72], [28, 72]], gSteel(c, 28, 44, 100, 72), 6);
  // lens
  ip(c, () => c.ellipse(64, 72, 36, 16, 0, 0, TAU), gAmber(c, 28, 56, 100, 88), 6);
  ip(c, () => c.ellipse(64, 70, 26, 10, 0, 0, TAU), '#fff6d8', 0);
  iline(c, [[42, 68], [60, 64]], '#fffbe8', 4, 0.9);
  // bracket + stand
  ipoly(c, [[54, 84], [74, 84], [78, 104], [50, 104]], gWood(c, 50, 84, 78, 104), 5.5);
  ipoly(c, [[36, 104], [92, 104], [100, 116], [28, 116]], gSteel(c, 28, 104, 100, 116), 5.5);
  // cable
  iline(c, [[78, 92], [96, 100], [104, 112], [112, 112]], IC.ink, 6);
  iline(c, [[78, 92], [96, 100], [104, 112], [112, 112]], IC.amber, 2.4, 0.9);
  // bolt details
  icirc(c, 38, 56, 3, IC.ink, 0);
  icirc(c, 90, 56, 3, IC.ink, 0);
}
function iconEmergencySyringe(c: Ctx): void {
  // auto-injector pen angled
  c.save();
  c.translate(64, 66);
  c.rotate(-0.68);
  softEllipse(c, 0, 0, 62, 32, '#ffb86a', 0.3, 'screen');
  // cap/top
  irrect(c, -18, -60, 36, 18, 6, gAmber(c, -18, -60, 18, -42), 5.5);
  // body
  irrect(c, -20, -44, 40, 72, 8, gRed(c, -20, -44, 20, 28), 6.4);
  // bone band with cross/pulse
  irrect(c, -20, -14, 40, 26, 4, gBone(c, -20, -14, 20, 12), 4.6);
  iline(c, [[-12, 0], [-4, 0], [0, -8], [5, 8], [9, 0], [13, 0]], IC.red, 4.2);
  // amber tip
  irrect(c, -16, 26, 32, 18, 5, gAmber(c, -16, 26, 16, 44), 5.5);
  // glow ring
  icirc(c, 0, 34, 20, 'rgba(255,214,130,0.35)', 0);
  softEllipse(c, 0, 36, 26, 18, '#ffe7a8', 0.75, 'screen');
  // needle
  iline(c, [[0, 44], [0, 66]], IC.steel, 5);
  iline(c, [[-2, 46], [-2, 64]], '#fffbe8', 2, 0.9);
  iline(c, [[-12, -36], [-12, 20]], '#ffd0b8', 3.6, 0.75);
  // ridges
  for (let i = 0; i < 3; i++) iline(c, [[-20, -30 + i * 5], [-14, -30 + i * 5]], '#7a1f18', 2.4, 0.7);
  c.restore();
  // droplets / pulse sparks
  for (const [dx, dy, r] of [[96, 34, 4.2], [104, 48, 3], [88, 22, 3]] as Array<[number, number, number]>) icirc(c, dx, dy, r, gAmber(c), 2.8);
  iline(c, [[86, 84], [96, 90], [104, 82]], '#ffe7a8', 4.4, 0.9);
}
function iconElectronics(c: Ctx): void {
  // PCB
  c.save();
  c.translate(64, 64);
  c.rotate(-0.12);
  irrect(c, -44, -36, 88, 72, 8, gTeal(c, -44, -36, 44, 36), 6.4);
  // traces
  for (const [pts, col] of [
    [[[-32, -22], [-12, -22], [-6, -14], [12, -14]], IC.amber],
    [[[-32, 2], [-18, 2], [-10, 10], [16, 10], [24, 18]], IC.hi],
    [[[30, -24], [30, -8], [20, 0]], IC.amber],
    [[[-26, 22], [-10, 22], [-2, 16], [12, 16]], IC.hi],
  ] as Array<[Array<[number, number]>, string]>) iline(c, pts, col, 3.6, 0.95);
  // chip
  irrect(c, -12, -14, 34, 28, 4, '#0c1514', 4.6);
  iline(c, [[-4, -8], [14, -8]], '#6f918a', 2.4, 0.8);
  iline(c, [[-4, 0], [14, 0]], '#6f918a', 2.4, 0.8);
  iline(c, [[-4, 8], [14, 8]], '#6f918a', 2.4, 0.8);
  for (const [px, py] of [[-20, -8], [-20, 8], [30, -8], [30, 8]] as Array<[number, number]>) {
    irrect(c, px, py - 2.4, 9, 5, 1.6, gAmber(c, px, py - 3, px + 9, py + 3), 2.6);
  }
  // capacitor
  icirc(c, 28, 22, 8.4, gBone(c, 20, 14, 36, 30), 4);
  iline(c, [[24, 22], [32, 22]], IC.ink, 3);
  // gold contacts along bottom
  for (let i = 0; i < 5; i++) irrect(c, -34 + i * 14, 32, 8, 9, 2, gAmber(c, -34 + i * 14, 32, -26 + i * 14, 41), 2.8);
  iline(c, [[-40, -28], [-28, -32]], '#fff6d8', 3, 0.75);
  c.restore();
  // solder sparks
  softEllipse(c, 96, 28, 18, 14, '#ffc46a', 0.5, 'screen');
  icirc(c, 98, 26, 3.4, IC.hi, 0);
}
function iconMetal(c: Ctx): void {
  // steel plate background
  ipoly(c, [[16, 76], [94, 42], [112, 58], [42, 104]], gSteel(c, 16, 42, 112, 104), 6);
  iline(c, [[28, 80], [90, 52]], '#fff6d8', 3.4, 0.8);
  // big hex nut
  c.save();
  c.translate(56, 56);
  c.rotate(0.22);
  const hex = (r: number): Array<[number, number]> => Array.from({ length: 6 }, (_, i) => [Math.cos((i / 6) * TAU + Math.PI / 6) * r, Math.sin((i / 6) * TAU + Math.PI / 6) * r] as [number, number]);
  ipoly(c, hex(38), gAmber(c, -38, -38, 38, 38), 6.4);
  ipoly(c, hex(24), gSteel(c, -24, -24, 24, 24), 5);
  icirc(c, 0, 0, 12, '#16211f', 4.4);
  iline(c, [[-22, -22], [-8, -30]], '#fff6d8', 3.2, 0.85);
  c.restore();
  // bolt through
  c.save();
  c.translate(86, 82);
  c.rotate(-0.62);
  irrect(c, -6, -34, 12, 52, 4, gSteel(c, -6, -34, 6, 18), 5);
  ipoly(c, [[-18, -34], [18, -34], [22, -48], [-22, -48]], gAmber(c, -22, -48, 22, -34), 5.4);
  for (let i = 0; i < 3; i++) iline(c, [[-6, -20 + i * 9], [6, -16 + i * 9]], IC.ink, 3, 0.8);
  c.restore();
  softEllipse(c, 64, 58, 46, 42, '#ffc46a', 0.12, 'screen');
}
function iconCloth(c: Ctx): void {
  softEllipse(c, 64, 66, 46, 40, '#ffc46a', 0.14, 'screen');
  // loose cloth strip flowing to lower-right
  ipoly(c, [[52, 72], [96, 50], [114, 58], [118, 78], [108, 98], [84, 112], [62, 106], [54, 94]], gBone(c, 52, 50, 118, 112), 6);
  // amber stripes woven into the strip
  for (const [x0, y0, x1, y1] of [[72, 74, 78, 104], [90, 62, 96, 96], [106, 62, 108, 84]] as Array<[number, number, number, number]>) iline(c, [[x0, y0], [x1, y1]], IC.amber, 6, 0.78);
  // stitched hem
  for (let i = 0; i < 5; i++) iline(c, [[64 + i * 8, 102 - i * 5.4], [68 + i * 8, 110 - i * 5.4]], IC.boneD, 2.8, 0.95);
  // rolled end (spiral)
  icirc(c, 46, 58, 30, gBone(c, 16, 28, 76, 88), 6.4);
  icirc(c, 46, 58, 21, 'transparent', 3.6, IC.amber);
  c.save();
  c.strokeStyle = IC.ink;
  c.lineWidth = 5.4;
  c.lineCap = 'round';
  c.beginPath();
  c.arc(46, 58, 21, -0.4, Math.PI * 1.15);
  c.stroke();
  c.strokeStyle = IC.amber;
  c.lineWidth = 2.6;
  c.beginPath();
  c.arc(46, 58, 21, -0.4, Math.PI * 1.15);
  c.stroke();
  c.restore();
  icirc(c, 46, 58, 7, gAmber(c, 39, 51, 53, 65), 3.6);
  // small loose thread + needle
  iline(c, [[76, 66], [104, 42], [112, 38]], IC.ink, 5.4);
  iline(c, [[76, 66], [104, 42], [112, 38]], IC.steel, 2.4);
  icirc(c, 112, 38, 3.4, gAmber(c, 108, 34, 116, 42), 2.4);
  iline(c, [[84, 58], [94, 50], [104, 56], [112, 52]], IC.bone, 3.2, 0.95);
  iline(c, [[28, 40], [38, 30]], '#fff6d8', 3.2, 0.8);
}
function iconChemicals(c: Ctx): void {
  // flask body
  softEllipse(c, 64, 86, 42, 32, '#ffc46a', 0.26, 'screen');
  // neck + stopper
  irrect(c, 50, 18, 28, 26, 6, gSteel(c, 50, 18, 78, 44), 5.5);
  ipoly(c, [[46, 14], [82, 14], [78, 28], [50, 28]], gWood(c, 46, 14, 82, 28), 5);
  // round-bottom flask
  ip(c, () => {
    c.moveTo(48, 42);
    c.lineTo(46, 56);
    c.bezierCurveTo(26, 64, 16, 84, 22, 100);
    c.bezierCurveTo(30, 114, 98, 114, 106, 100);
    c.bezierCurveTo(112, 84, 102, 64, 82, 56);
    c.lineTo(80, 42);
    c.closePath();
  }, gBone(c, 16, 42, 112, 114), 6.4);
  // liquid
  c.save();
  c.beginPath();
  c.moveTo(26, 86);
  c.bezierCurveTo(40, 76, 86, 76, 102, 86);
  c.bezierCurveTo(112, 100, 96, 112, 64, 112);
  c.bezierCurveTo(32, 112, 16, 100, 26, 86);
  c.closePath();
  c.fillStyle = gAmber(c, 20, 76, 108, 112);
  c.fill();
  c.strokeStyle = IC.ink;
  c.lineWidth = 5;
  c.stroke();
  c.restore();
  // liquid surface highlight + bubbles
  iline(c, [[34, 88], [52, 84], [76, 84], [94, 88]], '#fff6d8', 3.4, 0.85);
  for (const [bx, by, br] of [[46, 98, 4.6], [66, 92, 3.6], [82, 100, 4.2], [58, 106, 2.8]] as Array<[number, number, number]>) icirc(c, bx, by, br, 'rgba(255,238,190,0.85)', 2.4);
  // yellow hazard diamond
  c.save();
  c.translate(100, 60);
  c.rotate(0.14);
  ipoly(c, [[-14, 0], [0, -14], [14, 0], [0, 14]], gAmber(c, -14, -14, 14, 14), 4.4);
  iline(c, [[0, -7], [0, 2]], IC.ink, 4);
  icirc(c, 0, 7, 2.2, IC.ink, 0);
  c.restore();
  iline(c, [[34, 62], [36, 74]], '#fff6d8', 3.4, 0.8);
}
function iconWood(c: Ctx): void {
  // stacked planks
  ipoly(c, [[14, 84], [100, 60], [112, 72], [26, 98]], gWood(c, 14, 60, 112, 98), 6.2);
  ipoly(c, [[10, 62], [92, 38], [106, 50], [24, 76]], gWood(c, 10, 38, 106, 76), 6.2);
  ipoly(c, [[22, 42], [88, 22], [100, 32], [36, 52]], gWood(c, 22, 22, 100, 52), 6.2);
  // grain highlights & knots
  iline(c, [[22, 64], [86, 44]], '#ffe0aa', 3, 0.75);
  iline(c, [[30, 86], [94, 66]], '#ffe0aa', 3, 0.7);
  iline(c, [[34, 40], [82, 26]], '#ffe0aa', 2.6, 0.7);
  iline(c, [[46, 56], [64, 50]], '#4a2f1a', 3, 0.7);
  iline(c, [[56, 80], [78, 73]], '#4a2f1a', 3, 0.7);
  icirc(c, 72, 46, 5, gWood(c, 66, 40, 78, 52), 3);
  // nails
  icirc(c, 34, 68, 3.4, gSteel(c, 28, 62, 40, 74), 2.6);
  icirc(c, 80, 84, 3.4, gSteel(c, 74, 78, 86, 90), 2.6);
  icirc(c, 48, 36, 3, gSteel(c, 42, 30, 54, 42), 2.4);
  softEllipse(c, 60, 60, 46, 40, '#ffc46a', 0.12, 'screen');
}
function iconLights(c: Ctx): void {
  // rays
  for (let i = 0; i < 7; i++) {
    const a = -Math.PI * 0.88 + (i / 6) * Math.PI * 0.76;
    iline(c, [[64 + Math.cos(a) * 36, 42 + Math.sin(a) * 36], [64 + Math.cos(a) * 62, 42 + Math.sin(a) * 62]], IC.hi, i % 2 ? 5 : 6.6, 0.92);
  }
  softEllipse(c, 64, 42, 44, 34, '#ffe2a0', 0.56, 'screen');
  // lamp head
  ipoly(c, [[34, 36], [94, 36], [102, 66], [26, 66]], gSteel(c, 26, 36, 102, 66), 6.2);
  ip(c, () => c.ellipse(64, 66, 38, 17, 0, 0, TAU), gAmber(c, 26, 50, 102, 84), 6);
  ip(c, () => c.ellipse(64, 64, 28, 11, 0, 0, TAU), '#fff6d8', 0);
  iline(c, [[40, 62], [58, 58]], '#fffbe8', 4.2, 0.95);
  // stand / tripod
  iline(c, [[64, 82], [64, 104]], IC.ink, 9);
  iline(c, [[64, 82], [64, 104]], IC.steel, 4.4);
  iline(c, [[64, 102], [34, 118]], IC.ink, 8);
  iline(c, [[64, 102], [34, 118]], IC.steel, 3.6);
  iline(c, [[64, 102], [94, 118]], IC.ink, 8);
  iline(c, [[64, 102], [94, 118]], IC.steel, 3.6);
  iline(c, [[64, 102], [66, 120]], IC.ink, 8);
  iline(c, [[64, 102], [66, 120]], IC.steel, 3.6);
  icirc(c, 64, 102, 6, gAmber(c, 58, 96, 70, 108), 3.4);
}
function iconBarricade(c: Ctx): void {
  // rope / barbed wire across top
  c.save();
  c.strokeStyle = IC.ink;
  c.lineWidth = 6;
  c.beginPath();
  c.moveTo(10, 36);
  c.bezierCurveTo(34, 22, 52, 48, 76, 34);
  c.bezierCurveTo(94, 24, 106, 40, 118, 30);
  c.stroke();
  c.strokeStyle = IC.steel;
  c.lineWidth = 2.6;
  c.beginPath();
  c.moveTo(10, 34);
  c.bezierCurveTo(34, 20, 52, 46, 76, 32);
  c.bezierCurveTo(94, 22, 106, 38, 118, 28);
  c.stroke();
  for (const [bx, by] of [[32, 30], [58, 38], [86, 32], [108, 32]] as Array<[number, number]>) {
    iline(c, [[bx - 5, by - 5], [bx + 5, by + 5]], IC.bone, 2.8);
    iline(c, [[bx + 5, by - 5], [bx - 5, by + 5]], IC.bone, 2.8);
  }
  c.restore();
  // posts
  irrect(c, 20, 40, 16, 74, 3, gWood(c, 20, 40, 36, 114), 6);
  irrect(c, 92, 40, 16, 74, 3, gWood(c, 92, 40, 108, 114), 6);
  // planks
  ipoly(c, [[24, 58], [100, 48], [102, 66], [26, 78]], gWood(c, 24, 48, 102, 78), 5.8);
  ipoly(c, [[26, 86], [100, 76], [102, 94], [28, 104]], gWood(c, 26, 76, 102, 104), 5.8);
  iline(c, [[36, 62], [90, 54]], '#ffe0aa', 3, 0.75);
  iline(c, [[38, 90], [90, 82]], '#ffe0aa', 3, 0.7);
  // X brace
  ipoly(c, [[32, 76], [40, 76], [92, 108], [84, 110]], gAmber(c, 32, 76, 92, 110), 4.6);
  ipoly(c, [[88, 56], [94, 60], [42, 88], [36, 84]], gAmber(c, 36, 56, 94, 88), 4.6);
  // warning plate
  ipoly(c, [[52, 62], [78, 58], [80, 82], [54, 86]], gAmber(c, 52, 58, 80, 86), 4.4);
  iline(c, [[62, 66], [70, 64], [66, 74], [72, 74], [62, 84]], IC.ink, 4);
  // nails
  for (const [nx, ny] of [[28, 64], [94, 56], [30, 90], [94, 84]] as Array<[number, number]>) icirc(c, nx, ny, 3.2, gSteel(c), 2.4);
  softEllipse(c, 64, 70, 48, 44, '#ffc46a', 0.12, 'screen');
}
function iconMedical(c: Ctx): void {
  // round medic badge
  icirc(c, 64, 64, 48, gTeal(c, 16, 16, 112, 112), 7);
  icirc(c, 64, 64, 40, gAmber(c, 24, 24, 104, 104), 5);
  icirc(c, 64, 64, 32, gBone(c, 32, 32, 96, 96), 4.4);
  // red cross
  irrect(c, 55, 40, 18, 48, 4, gRed(c, 55, 40, 73, 88), 4.8);
  irrect(c, 40, 55, 48, 18, 4, gRed(c, 40, 55, 88, 73), 4.8);
  iline(c, [[59, 45], [59, 60]], '#ffd0b8', 3.2, 0.85);
  iline(c, [[45, 60], [57, 60]], '#ffd0b8', 3.2, 0.85);
  // pulse line across bottom
  iline(c, [[34, 88], [48, 88], [54, 78], [60, 96], [66, 84], [72, 88], [94, 88]], IC.ink, 5.4);
  iline(c, [[34, 87], [48, 87], [54, 77], [60, 95], [66, 83], [72, 87], [94, 87]], IC.gold, 2.8);
  // rim highlights
  iline(c, [[30, 40], [44, 26], [62, 20]], '#fff6d8', 4, 0.85);
  for (const [dx, dy] of [[30, 92], [98, 36], [98, 92], [30, 36]] as Array<[number, number]>) icirc(c, dx, dy, 3, IC.gold, 0);
}
function iconWorkbench(c: Ctx): void {
  // table top
  ipoly(c, [[10, 62], [118, 56], [120, 72], [12, 80]], gWood(c, 10, 56, 120, 80), 6.2);
  iline(c, [[18, 66], [112, 60]], '#ffe0aa', 3, 0.8);
  // legs
  ipoly(c, [[18, 78], [32, 77], [34, 118], [18, 118]], gWood(c, 18, 77, 34, 118), 5.6);
  ipoly(c, [[96, 74], [110, 73], [112, 118], [98, 118]], gWood(c, 96, 73, 112, 118), 5.6);
  // lower shelf
  ipoly(c, [[30, 98], [102, 94], [104, 106], [32, 110]], gWood(c, 30, 94, 104, 110), 5);
  iline(c, [[38, 100], [94, 97]], '#ffe0aa', 2.6, 0.7);
  // vice on the left
  irrect(c, 28, 42, 26, 20, 4, gSteel(c, 28, 42, 54, 62), 5.2);
  irrect(c, 48, 44, 10, 26, 3, gSteel(c, 44, 44, 60, 70), 4.6);
  iline(c, [[28, 52], [16, 52]], IC.steelD, 6);
  iline(c, [[16, 52], [10, 46]], IC.ink, 5);
  // hammer standing on bench
  iline(c, [[76, 58], [88, 26]], IC.ink, 9);
  iline(c, [[76, 58], [88, 26]], IC.wood, 4.6);
  ipoly(c, [[74, 24], [100, 16], [104, 28], [82, 36]], gSteel(c, 74, 16, 104, 36), 5);
  iline(c, [[80, 22], [98, 17]], '#fff6d8', 2.8, 0.85);
  // wrench leaning
  iline(c, [[66, 60], [100, 80]], IC.ink, 8);
  iline(c, [[66, 60], [100, 80]], IC.steel, 4);
  icirc(c, 102, 82, 8, gSteel(c), 4.4);
  icirc(c, 102, 82, 3.4, IC.ink, 0);
  // sawdust / sparks
  softEllipse(c, 64, 58, 46, 32, '#ffc46a', 0.2, 'screen');
}
function iconStorage(c: Ctx): void {
  // back crate
  ipoly(c, [[58, 24], [108, 32], [108, 86], [58, 80]], gWood(c, 58, 24, 108, 86), 5.8);
  iline(c, [[66, 32], [100, 38]], '#ffe0aa', 2.8, 0.7);
  // front crate
  ipoly(c, [[12, 48], [82, 42], [92, 52], [92, 106], [22, 114], [10, 102]], gAmber(c, 10, 42, 92, 114), 6.4);
  // crate planks & straps
  iline(c, [[16, 64], [88, 57]], '#6e3c14', 4.4, 0.8);
  iline(c, [[16, 88], [88, 82]], '#6e3c14', 4.4, 0.8);
  ipoly(c, [[18, 58], [32, 56], [32, 104], [18, 106]], gSteel(c, 18, 56, 32, 106), 4);
  ipoly(c, [[68, 52], [82, 50], [84, 100], [70, 102]], gSteel(c, 68, 50, 84, 102), 4);
  // latch + label
  irrect(c, 42, 70, 22, 20, 4, gSteel(c, 42, 70, 64, 90), 4.6);
  icirc(c, 53, 80, 4.4, gAmber(c, 48, 75, 58, 85), 3.2);
  irrect(c, 38, 94, 32, 12, 2, gBone(c, 38, 94, 70, 106), 3);
  iline(c, [[43, 100], [65, 99]], IC.red, 3.4);
  // highlight
  iline(c, [[24, 54], [74, 49]], '#fff6d8', 3.2, 0.8);
  softEllipse(c, 56, 74, 44, 38, '#ffc46a', 0.14, 'screen');
}
function iconRadio(c: Ctx): void {
  // signal waves
  for (let i = 1; i <= 3; i++) {
    c.save();
    c.strokeStyle = IC.amber;
    c.globalAlpha = 0.95 - i * 0.16;
    c.lineWidth = 5.4 - i * 0.6;
    c.lineCap = 'round';
    c.beginPath();
    c.arc(86, 26, 12 + i * 12, -0.9, 0.35);
    c.stroke();
    c.restore();
  }
  // antenna
  iline(c, [[52, 46], [46, 12]], IC.ink, 9);
  iline(c, [[52, 46], [46, 12]], IC.steel, 4);
  icirc(c, 46, 10, 6, gAmber(c, 40, 4, 52, 16), 3.6);
  // body
  irrect(c, 24, 42, 62, 74, 10, gTeal(c, 24, 42, 86, 116), 6.6);
  irrect(c, 32, 50, 46, 22, 5, gBone(c, 32, 50, 78, 72), 4.4);
  iline(c, [[38, 58], [72, 58]], IC.ink, 3.4, 0.8);
  iline(c, [[38, 65], [60, 65]], IC.ink, 3.4, 0.8);
  // speaker grille
  irrect(c, 34, 78, 30, 28, 4, '#0c1514', 4.4);
  for (let r = 0; r < 3; r++) for (let k = 0; k < 3; k++) icirc(c, 42 + k * 8, 86 + r * 7, 2.2, IC.steel, 0);
  // knobs & LED
  icirc(c, 74, 86, 6.4, gAmber(c, 68, 80, 80, 92), 3.6);
  icirc(c, 74, 102, 5.4, gSteel(c, 68, 96, 80, 108), 3.4);
  icirc(c, 38, 46 + 2, 0, IC.red, 0);
  softEllipse(c, 66, 100, 8, 6, '#ff6a4a', 0.9, 'screen');
  icirc(c, 66, 100, 3, IC.red, 2.2);
  iline(c, [[30, 48], [36, 46]], '#fff6d8', 3, 0.8);
}
function iconBed(c: Ctx): void {
  // moon + zzz
  ip(c, () => {
    c.arc(96, 28, 16, 0, TAU);
  }, gAmber(c, 80, 12, 112, 44), 4.6);
  ip(c, () => { c.arc(102, 24, 13, 0, TAU); }, '#0d1816', 0);
  softEllipse(c, 94, 26, 26, 22, '#ffe2a0', 0.34, 'screen');
  iline(c, [[72, 20], [72, 30], [80, 30], [72, 38], [80, 38]], IC.bone, 3.4, 0.9);
  // headboard
  irrect(c, 12, 42, 12, 62, 3, gWood(c, 12, 42, 24, 104), 5.6);
  irrect(c, 18, 40, 34, 12, 4, gWood(c, 18, 40, 52, 52), 5.2);
  // mattress + blanket
  ipoly(c, [[22, 76], [104, 70], [112, 86], [26, 96]], gBone(c, 22, 70, 112, 96), 6);
  ipoly(c, [[42, 76], [106, 70], [112, 86], [48, 94]], gRed(c, 42, 70, 112, 94), 5.4);
  iline(c, [[58, 74], [76, 72]], '#ffd0b8', 3.4, 0.8);
  iline(c, [[70, 84], [90, 82]], '#7a1f18', 3.4, 0.8);
  // pillow
  ipoly(c, [[24, 66], [48, 60], [54, 74], [30, 80]], gBone(c, 24, 60, 54, 80), 5.4);
  iline(c, [[30, 68], [44, 64]], '#fff6d8', 2.8, 0.85);
  // legs
  irrect(c, 22, 94, 10, 24, 3, gWood(c, 22, 94, 32, 118), 5);
  irrect(c, 98, 86, 10, 28, 3, gWood(c, 98, 86, 108, 114), 5);
  // footboard
  irrect(c, 104, 62, 12, 44, 3, gWood(c, 104, 62, 116, 106), 5.4);
  softEllipse(c, 64, 84, 46, 28, '#ffc46a', 0.14, 'screen');
}
function iconSkillGrant(c: Ctx): void {
  // scan ring
  icirc(c, 64, 64, 48, 'rgba(10,22,20,0.88)', 5.4);
  icirc(c, 64, 64, 41, 'transparent', 4.2, IC.amber);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU + Math.PI / 8;
    iline(c, [[64 + Math.cos(a) * 43, 64 + Math.sin(a) * 43], [64 + Math.cos(a) * 48, 64 + Math.sin(a) * 48]], IC.gold, 3.4, 0.95);
  }
  softEllipse(c, 64, 64, 46, 46, '#ffb347', 0.22, 'screen');
  // scan sweep arcs
  c.save();
  c.strokeStyle = IC.hi;
  c.globalAlpha = 0.8;
  c.lineWidth = 4;
  c.lineCap = 'round';
  c.beginPath();
  c.arc(64, 64, 33, -2.4, -1.7);
  c.stroke();
  c.beginPath();
  c.arc(64, 64, 27, 0.5, 1.2);
  c.stroke();
  c.restore();
  // three-toed footprint
  c.save();
  c.translate(64, 66);
  c.scale(1.22, 1.22);
  c.rotate(-0.12);
  ip(c, () => {
    c.moveTo(0, 22);
    c.bezierCurveTo(-14, 22, -22, 12, -18, 2);
    c.bezierCurveTo(-14, -8, -6, -8, 0, 2);
    c.bezierCurveTo(6, -8, 14, -8, 18, 2);
    c.bezierCurveTo(22, 12, 14, 22, 0, 22);
    c.closePath();
  }, gAmber(c, -20, -8, 20, 24), 4.6);
  ipoly(c, [[-22, 2], [-34, -18], [-16, -8]], gAmber(c, -34, -18, -16, 2), 4.4);
  ipoly(c, [[-4, -6], [-8, -32], [6, -12]], gAmber(c, -8, -32, 6, -6), 4.4);
  ipoly(c, [[16, -4], [30, -24], [24, -2]], gAmber(c, 16, -24, 30, -2), 4.4);
  iline(c, [[-12, 8], [-4, 14]], '#fff6d8', 3, 0.8);
  c.restore();
  // tiny eye/compass needle
  ipoly(c, [[64, 14], [70, 24], [64, 22], [58, 24]], gGoldLike(c, 58, 14, 70, 24), 3.4);
}
function iconSkillSattler(c: Ctx): void {
  // heart backdrop
  ip(c, () => {
    c.moveTo(64, 104);
    c.bezierCurveTo(18, 74, 14, 46, 30, 32);
    c.bezierCurveTo(44, 20, 60, 28, 64, 42);
    c.bezierCurveTo(68, 28, 84, 20, 98, 32);
    c.bezierCurveTo(114, 46, 110, 74, 64, 104);
    c.closePath();
  }, gRed(c, 16, 20, 112, 106), 6.4);
  softEllipse(c, 66, 46, 34, 24, '#ffd0b0', 0.34, 'screen');
  // bone cross
  irrect(c, 55, 42, 18, 44, 4, gBone(c, 55, 42, 73, 86), 4.8);
  irrect(c, 42, 55, 44, 18, 4, gBone(c, 42, 55, 86, 73), 4.8);
  // pulse line
  iline(c, [[20, 80], [40, 80], [48, 68], [56, 94], [64, 74], [72, 82], [86, 82], [108, 74]], IC.ink, 7);
  iline(c, [[20, 80], [40, 80], [48, 68], [56, 94], [64, 74], [72, 82], [86, 82], [108, 74]], IC.gold, 3.6);
  iline(c, [[33, 36], [46, 27]], '#ffd0b8', 3.4, 0.85);
  // plus sparkles
  for (const [sx, sy] of [[96, 52], [34, 92], [100, 86]] as Array<[number, number]>) {
    iline(c, [[sx - 5, sy], [sx + 5, sy]], IC.hi, 3.6, 0.9);
    iline(c, [[sx, sy - 5], [sx, sy + 5]], IC.hi, 3.6, 0.9);
  }
}
function iconSkillMalcolm(c: Ctx): void {
  // chaos attractor loops
  softEllipse(c, 64, 62, 48, 44, '#ffb86a', 0.26, 'screen');
  c.save();
  c.lineCap = 'round';
  c.lineJoin = 'round';
  // glow underlay
  c.strokeStyle = 'rgba(255,138,60,0.55)';
  c.lineWidth = 13;
  c.beginPath();
  c.moveTo(24, 80);
  c.bezierCurveTo(14, 44, 52, 20, 80, 38);
  c.bezierCurveTo(104, 54, 96, 88, 66, 96);
  c.bezierCurveTo(40, 102, 24, 78, 40, 58);
  c.bezierCurveTo(54, 40, 88, 44, 98, 66);
  c.bezierCurveTo(104, 80, 92, 94, 76, 94);
  c.stroke();
  // main loop
  c.strokeStyle = IC.ink;
  c.lineWidth = 10;
  c.beginPath();
  c.moveTo(24, 80);
  c.bezierCurveTo(14, 44, 52, 20, 80, 38);
  c.bezierCurveTo(104, 54, 96, 88, 66, 96);
  c.bezierCurveTo(40, 102, 24, 78, 40, 58);
  c.bezierCurveTo(54, 40, 88, 44, 98, 66);
  c.bezierCurveTo(104, 80, 92, 94, 76, 94);
  c.stroke();
  c.strokeStyle = IC.amber;
  c.lineWidth = 5.6;
  c.beginPath();
  c.moveTo(24, 80);
  c.bezierCurveTo(14, 44, 52, 20, 80, 38);
  c.bezierCurveTo(104, 54, 96, 88, 66, 96);
  c.bezierCurveTo(40, 102, 24, 78, 40, 58);
  c.bezierCurveTo(54, 40, 88, 44, 98, 66);
  c.bezierCurveTo(104, 80, 92, 94, 76, 94);
  c.stroke();
  c.strokeStyle = IC.hi;
  c.lineWidth = 2.4;
  c.beginPath();
  c.moveTo(30, 70);
  c.bezierCurveTo(28, 44, 56, 26, 80, 42);
  c.stroke();
  c.restore();
  // nodes + ember flare
  for (const [nx, ny, r] of [[24, 80, 6.4], [80, 38, 5.6], [66, 96, 5.6], [40, 58, 4.6], [98, 66, 5.2]] as Array<[number, number, number]>) icirc(c, nx, ny, r, gGoldLike(c, nx - r, ny - r, nx + r, ny + r), 3.6);
  // flare spark at upper right
  softEllipse(c, 100, 28, 20, 18, '#ffe0a0', 0.8, 'screen');
  ipoly(c, [[100, 10], [106, 24], [100, 30], [94, 24]], gRed(c, 94, 10, 106, 30), 3.6);
  icirc(c, 100, 28, 4.4, '#fffbe8', 2.6);
}
function iconSkillMuldoon(c: Ctx): void {
  // reticle ring
  icirc(c, 64, 64, 48, 'rgba(10,22,20,0.88)', 5.4);
  icirc(c, 64, 64, 41, 'transparent', 4.2, IC.amber);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU;
    iline(c, [[64 + Math.cos(a) * 38, 64 + Math.sin(a) * 38], [64 + Math.cos(a) * 52, 64 + Math.sin(a) * 52]], IC.gold, 5.4, 0.95);
  }
  softEllipse(c, 64, 64, 46, 46, '#ffb347', 0.2, 'screen');
  // inner trap jaws
  for (const dir of [-1, 1]) {
    c.save();
    c.translate(64, 66);
    c.rotate(dir * 0.44);
    ip(c, () => {
      c.beginPath();
      c.arc(0, 6, 30, Math.PI * 1.02, Math.PI * 1.98);
      c.arc(0, 6, 17, Math.PI * 1.98, Math.PI * 1.02, true);
      c.closePath();
    }, gSteel(c, -30, -26, 30, 10), 4.8);
    for (let i = 0; i < 6; i++) {
      const a = Math.PI * 1.08 + (i / 5) * Math.PI * 0.84;
      const x = Math.cos(a) * 28;
      const y = 6 + Math.sin(a) * 28;
      ipoly(c, [[x - 4, y + 1], [x + 4, y + 1], [Math.cos(a) * 42, 6 + Math.sin(a) * 42]], gBone(c, x - 4, y - 9, x + 4, y + 1), 3);
    }
    c.restore();
  }
  // pressure plate & amber center
  icirc(c, 64, 74, 11, gAmber(c, 53, 63, 75, 85), 4.4);
  icirc(c, 64, 74, 5, IC.red, 2.8);
  // crosshair center dot
  icirc(c, 64, 62, 3.4, IC.hi, 0);
  // chain hint
  iline(c, [[34, 96], [24, 104], [28, 112]], IC.ink, 7);
  iline(c, [[34, 96], [24, 104], [28, 112]], IC.steel, 3);
  // sparks
  for (const [sx, sy] of [[98, 34], [30, 40]] as Array<[number, number]>) {
    iline(c, [[sx - 6, sy], [sx + 6, sy]], IC.hi, 3.4, 0.9);
    iline(c, [[sx, sy - 6], [sx, sy + 6]], IC.hi, 3.4, 0.9);
  }
}
/* ---------- UI glyphs ---------- */
function gGoldLike(c: Ctx, x0: number, y0: number, x1: number, y1: number): CanvasGradient {
  return lg(c, x0, y0, x1, y1, [[0, '#fff6d4'], [0.45, IC.gold], [1, IC.amber]]);
}
function iconHp(c: Ctx): void {
  // heart
  ip(c, () => {
    c.moveTo(64, 110);
    c.bezierCurveTo(14, 78, 8, 46, 26, 30);
    c.bezierCurveTo(42, 16, 60, 26, 64, 42);
    c.bezierCurveTo(68, 26, 86, 16, 102, 30);
    c.bezierCurveTo(120, 46, 114, 78, 64, 110);
    c.closePath();
  }, gRed(c, 14, 18, 114, 112), 7);
  // highlight
  ip(c, () => {
    c.moveTo(34, 38);
    c.bezierCurveTo(44, 28, 58, 30, 64, 42);
    c.bezierCurveTo(56, 44, 46, 48, 40, 58);
    c.bezierCurveTo(34, 54, 30, 46, 34, 38);
    c.closePath();
  }, 'rgba(255,214,190,0.65)', 0);
  softEllipse(c, 60, 50, 32, 26, '#ffd0b0', 0.3, 'screen');
  // ECG pulse
  iline(c, [[22, 70], [42, 70], [50, 54], [60, 90], [69, 62], [78, 72], [92, 72], [106, 62]], IC.ink, 8.5);
  iline(c, [[22, 70], [42, 70], [50, 54], [60, 90], [69, 62], [78, 72], [92, 72], [106, 62]], IC.bone, 4.2);
  iline(c, [[22, 69], [42, 69], [50, 53], [60, 89], [69, 61], [78, 71], [92, 71]], '#fffbe8', 1.8, 0.9);
}
function iconStamina(c: Ctx): void {
  // speed arcs
  for (const [x0, y0, x1, y1] of [[16, 40, 40, 40], [10, 64, 36, 64], [16, 88, 42, 88]] as Array<[number, number, number, number]>) {
    iline(c, [[x0, y0], [x1, y1]], IC.amber, 6.4, 0.9);
  }
  softEllipse(c, 68, 64, 46, 46, '#ffc46a', 0.34, 'screen');
  // bolt
  ipoly(c, [[72, 8], [30, 66], [56, 66], [42, 118], [98, 52], [68, 52], [88, 8]], gAmber(c, 30, 8, 98, 118), 7);
  // inner highlight bolt
  ipoly(c, [[72, 20], [46, 58], [62, 58], [56, 92], [86, 50], [68, 50], [80, 20]], gGoldLike(c, 46, 20, 86, 92), 0);
  iline(c, [[68, 18], [50, 54]], '#fffbe8', 3.4, 0.85);
  // small green energy ticks
  for (const [sx, sy] of [[104, 30], [108, 62], [100, 94]] as Array<[number, number]>) icirc(c, sx, sy, 4, IC.green, 2.8);
}
function iconFlashlight(c: Ctx): void {
  // beam
  c.save();
  c.globalCompositeOperation = 'screen';
  c.fillStyle = lin(c, 78, 54, 124, 36, [[0, 'rgba(255,236,180,0.92)'], [0.5, 'rgba(255,214,140,0.42)'], [1, 'rgba(255,200,120,0)']]);
  c.beginPath();
  c.moveTo(78, 46);
  c.lineTo(122, 16);
  c.lineTo(122, 84);
  c.lineTo(78, 62);
  c.closePath();
  c.fill();
  c.restore();
  for (const [x0, y0, x1, y1] of [[88, 44, 112, 26], [88, 64, 114, 76], [94, 54, 120, 52]] as Array<[number, number, number, number]>) iline(c, [[x0, y0], [x1, y1]], IC.hi, 4.2, 0.9);
  softEllipse(c, 84, 54, 22, 22, '#fff2cc', 0.95, 'screen');
  // body
  c.save();
  c.translate(48, 60);
  c.rotate(0.42);
  irrect(c, -36, -12, 60, 24, 8, gSteel(c, -36, -12, 24, 12), 6.4);
  irrect(c, -22, -15, 24, 30, 4, gAmber(c, -22, -15, 2, 15), 5.2);
  // head
  ipoly(c, [[20, -18], [44, -24], [44, 24], [20, 18]], gSteel(c, 20, -24, 44, 24), 6.2);
  ip(c, () => c.ellipse(44, 0, 8, 20, 0, 0, TAU), gAmber(c, 36, -20, 52, 20), 5.4);
  ip(c, () => c.ellipse(44, 0, 4, 13, 0, 0, TAU), '#fffbe8', 0);
  // switch
  irrect(c, -6, -18, 14, 8, 3, gSteel(c, -6, -18, 8, -10), 3.6);
  iline(c, [[-30, -6], [12, -6]], '#fff6d8', 3.2, 0.85);
  c.restore();
}
function iconSyringe(c: Ctx): void {
  c.save();
  c.translate(64, 64);
  c.rotate(-0.74);
  // plunger
  irrect(c, -10, -56, 20, 16, 4, gSteel(c, -10, -56, 10, -40), 5);
  irrect(c, -22, -58, 44, 9, 4, gAmber(c, -22, -58, 22, -49), 4.6);
  iline(c, [[0, -44], [0, -30]], IC.ink, 7);
  iline(c, [[0, -44], [0, -30]], IC.steel, 3.4);
  // barrel
  irrect(c, -18, -32, 36, 62, 7, gBone(c, -18, -32, 18, 30), 6.4);
  // amber liquid
  ip(c, () => { c.roundRect(-13, 0, 26, 26, 4); }, gAmber(c, -13, 0, 13, 26), 0);
  iline(c, [[-8, 6], [-8, 20]], '#fff6d8', 3, 0.85);
  // measurement ticks
  for (let i = 0; i < 5; i++) iline(c, [[-18, -20 + i * 11], [-9, -20 + i * 11]], IC.ink, 3, 0.85);
  // hub + needle
  irrect(c, -12, 30, 24, 12, 3, gSteel(c, -12, 30, 12, 42), 5);
  iline(c, [[0, 42], [0, 74]], IC.ink, 7);
  iline(c, [[0, 42], [0, 74]], IC.steel, 3.4);
  iline(c, [[-1.4, 44], [-1.4, 70]], '#fffbe8', 1.8, 0.9);
  c.restore();
  // droplet
  ip(c, () => { c.moveTo(98, 78); c.bezierCurveTo(108, 88, 104, 100, 96, 100); c.bezierCurveTo(88, 100, 86, 88, 98, 78); c.closePath(); }, gAmber(c, 88, 78, 108, 100), 4.4);
  softEllipse(c, 64, 62, 42, 42, '#ffc46a', 0.18, 'screen');
  iline(c, [[92, 32], [100, 26], [108, 32]], IC.hi, 4, 0.9);
}
function iconDanger(c: Ctx): void {
  // claw slashes behind
  for (let i = 0; i < 3; i++) {
    c.save();
    c.translate(24 + i * 20, 104);
    c.rotate(-0.86);
    ipoly(c, [[0, 0], [10, -8], [70, -78], [76, -88], [66, -84], [8, -14]], gRed(c, 0, -90, 80, 0), 5);
    iline(c, [[12, -16], [64, -76]], '#ffd0b8', 3, 0.85);
    c.restore();
  }
  // predator eye
  softEllipse(c, 64, 60, 44, 34, '#ff5a3a', 0.42, 'screen');
  ip(c, () => {
    c.moveTo(16, 60);
    c.quadraticCurveTo(42, 28, 74, 38);
    c.quadraticCurveTo(100, 44, 112, 62);
    c.quadraticCurveTo(86, 88, 54, 80);
    c.quadraticCurveTo(32, 76, 16, 60);
    c.closePath();
  }, gAmber(c, 16, 30, 112, 88), 6.4);
  // slit pupil
  ip(c, () => { c.ellipse(66, 60, 8, 22, 0.14, 0, TAU); }, '#0a0d0b', 4.2);
  ip(c, () => { c.ellipse(67, 60, 3.4, 15, 0.14, 0, TAU); }, '#ff5a3a', 0);
  icirc(c, 60, 50, 4.4, '#fffbe8', 0);
  // heavy brow
  ipoly(c, [[20, 42], [46, 24], [86, 28], [110, 48], [102, 56], [80, 40], [48, 36], [26, 50]], gRed(c, 20, 24, 110, 56), 5.4);
  // corners
  iline(c, [[14, 60], [26, 60]], IC.hi, 4, 0.9);
  iline(c, [[102, 62], [114, 62]], IC.hi, 4, 0.9);
}
function iconObjective(c: Ctx): void {
  // outer ring + diamond reticle
  icirc(c, 64, 64, 48, 'rgba(10,22,20,0.86)', 5.4);
  icirc(c, 64, 64, 41, 'transparent', 4.2, IC.amber);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU + Math.PI / 4;
    iline(c, [[64 + Math.cos(a) * 40, 64 + Math.sin(a) * 40], [64 + Math.cos(a) * 52, 64 + Math.sin(a) * 52]], IC.gold, 5.4, 0.95);
  }
  softEllipse(c, 64, 64, 42, 42, '#ffb347', 0.24, 'screen');
  ipoly(c, [[64, 22], [96, 64], [64, 106], [32, 64]], gAmber(c, 32, 22, 96, 106), 6.2);
  ipoly(c, [[64, 38], [82, 64], [64, 90], [46, 64]], gTeal(c, 46, 38, 82, 90), 4.4);
  icirc(c, 64, 64, 9, gGoldLike(c, 55, 55, 73, 73), 4.4);
  icirc(c, 64, 64, 3.6, '#fffbe8', 0);
  iline(c, [[64, 14], [64, 28]], IC.hi, 4.4, 0.95);
  iline(c, [[64, 100], [64, 114]], IC.hi, 4.4, 0.95);
  iline(c, [[16, 64], [30, 64]], IC.hi, 4.4, 0.95);
  iline(c, [[98, 64], [112, 64]], IC.hi, 4.4, 0.95);
}
function iconClock(c: Ctx): void {
  // crown & loop
  icirc(c, 64, 14, 9, 'transparent', 5, IC.amber);
  irrect(c, 56, 22, 16, 10, 3, gAmber(c, 56, 22, 72, 32), 4.6);
  // case
  icirc(c, 64, 68, 44, gAmber(c, 20, 24, 108, 112), 7);
  icirc(c, 64, 68, 36, gTeal(c, 28, 32, 100, 104), 5.4);
  icirc(c, 64, 68, 30, gBone(c, 34, 38, 94, 98), 4);
  // ticks
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU;
    const r0 = i % 3 === 0 ? 22 : 25;
    iline(c, [[64 + Math.cos(a) * r0, 68 + Math.sin(a) * r0], [64 + Math.cos(a) * 28, 68 + Math.sin(a) * 28]], IC.ink, i % 3 === 0 ? 4 : 2.6, 0.9);
  }
  // hands
  iline(c, [[64, 68], [64, 46]], IC.ink, 6);
  iline(c, [[64, 68], [82, 78]], IC.ink, 5);
  icirc(c, 64, 68, 5.4, gRed(c, 58, 62, 70, 74), 3.4);
  // glass glint
  iline(c, [[42, 50], [54, 40]], '#fffbe8', 4.4, 0.85);
  iline(c, [[40, 58], [48, 50]], '#fffbe8', 3, 0.65);
  for (const [dx, dy] of [[24, 68], [104, 68], [64, 112]] as Array<[number, number]>) icirc(c, dx, dy, 3, IC.gold, 0);
}
function iconMap(c: Ctx): void {
  // folded map panels
  ipoly(c, [[10, 34], [44, 24], [76, 36], [76, 100], [44, 88], [10, 98]], gBone(c, 10, 24, 80, 100), 6);
  ipoly(c, [[76, 36], [104, 24], [118, 34], [118, 98], [104, 88], [76, 100]], gBone(c, 76, 24, 118, 100), 6);
  // map folds
  iline(c, [[44, 27], [44, 90]], IC.boneD, 3.4, 0.9);
  iline(c, [[76, 36], [76, 100]], IC.ink, 5.4);
  iline(c, [[104, 27], [104, 90]], IC.boneD, 3.4, 0.9);
  // terrain: dashed trail + river + X
  iline(c, [[22, 78], [34, 64], [48, 68], [60, 50], [86, 56], [98, 44], [108, 50]], IC.red, 4.4, 0.95);
  for (const [dx, dy] of [[40, 86], [64, 84], [90, 76], [108, 74]] as Array<[number, number]>) icirc(c, dx, dy, 3.4, IC.teal, 0);
  iline(c, [[22, 58], [32, 46], [46, 44]], IC.teal, 3.4, 0.8);
  // pin
  ip(c, () => { c.moveTo(96, 28); c.bezierCurveTo(110, 42, 108, 56, 96, 58); c.bezierCurveTo(84, 56, 82, 42, 96, 28); c.closePath(); }, gRed(c, 84, 28, 108, 58), 4.8);
  icirc(c, 96, 42, 5, gBone(c, 91, 37, 101, 47), 3);
  // highlight
  iline(c, [[16, 38], [28, 34]], '#fffbe8', 3.4, 0.85);
  softEllipse(c, 64, 62, 48, 40, '#ffc46a', 0.12, 'screen');
}
function iconQuest(c: Ctx): void {
  // clipboard board
  irrect(c, 22, 22, 84, 92, 8, gWood(c, 22, 22, 106, 114), 6.6);
  // paper
  irrect(c, 30, 34, 68, 70, 4, gBone(c, 30, 34, 98, 104), 5);
  // clip
  irrect(c, 46, 14, 36, 20, 6, gSteel(c, 46, 14, 82, 34), 5.4);
  icirc(c, 64, 21, 4.6, gAmber(c, 59, 16, 69, 26), 3.2);
  // lines
  for (let i = 0; i < 3; i++) iline(c, [[42, 50 + i * 14], [86, 50 + i * 14]], '#5a5140', 4, 0.85);
  // check boxes & big check
  for (let i = 0; i < 3; i++) irrect(c, 36, 44 + i * 14, 10, 10, 2, 'transparent', 3.4, '#5a5140');
  iline(c, [[38, 48], [42, 52], [50, 42]], IC.red, 4.4);
  // big check mark
  iline(c, [[56, 86], [68, 98], [94, 64]], IC.ink, 11);
  iline(c, [[56, 86], [68, 98], [94, 64]], IC.green, 6);
  iline(c, [[60, 86], [68, 94]], '#fffbe8', 2.4, 0.9);
  softEllipse(c, 64, 66, 46, 42, '#ffc46a', 0.14, 'screen');
}
function iconArchive(c: Ctx): void {
  // papers peeking out
  ipoly(c, [[34, 28], [86, 22], [92, 42], [40, 48]], gBone(c, 34, 22, 92, 48), 5);
  iline(c, [[44, 32], [80, 28]], '#5a5140', 3.4, 0.8);
  // folder back
  ipoly(c, [[14, 42], [48, 38], [58, 50], [108, 46], [112, 104], [20, 112], [12, 102]], gAmber(c, 12, 38, 112, 112), 6.4);
  // folder front flap
  ipoly(c, [[16, 56], [110, 50], [112, 104], [20, 112], [14, 102]], gWood(c, 14, 50, 112, 112), 6);
  iline(c, [[24, 62], [102, 56]], '#ffe0aa', 3.2, 0.8);
  // label + claw stamp
  irrect(c, 34, 68, 56, 28, 4, gBone(c, 34, 68, 90, 96), 4.4);
  iline(c, [[42, 77], [82, 74]], '#5a5140', 3.6, 0.85);
  iline(c, [[42, 86], [72, 84]], '#5a5140', 3.6, 0.85);
  // red claw stamp
  for (let i = 0; i < 3; i++) iline(c, [[88 + i * 6, 74], [82 + i * 6, 94]], IC.red, 4.4, 0.95);
  // corner rivets
  for (const [rx, ry] of [[24, 62], [104, 58], [24, 102], [104, 98]] as Array<[number, number]>) icirc(c, rx, ry, 3, gGoldLike(c, rx - 3, ry - 3, rx + 3, ry + 3), 2.2);
  softEllipse(c, 64, 72, 48, 42, '#ffc46a', 0.12, 'screen');
}
function iconSave(c: Ctx): void {
  // floppy disk
  ipoly(c, [[18, 14], [96, 14], [112, 32], [112, 106], [18, 112]], gTeal(c, 18, 14, 112, 112), 6.6);
  // metal shutter
  ipoly(c, [[34, 14], [86, 14], [86, 46], [44, 46], [34, 36]], gSteel(c, 34, 14, 86, 46), 5.4);
  irrect(c, 58, 20, 18, 20, 2, '#0c1514', 4);
  iline(c, [[40, 22], [50, 22]], '#fff6d8', 3, 0.85);
  // label
  irrect(c, 28, 58, 74, 42, 4, gBone(c, 28, 58, 102, 100), 5);
  iline(c, [[38, 70], [88, 70]], '#5a5140', 4, 0.85);
  iline(c, [[38, 82], [76, 82]], '#5a5140', 4, 0.85);
  iline(c, [[38, 92], [64, 92]], '#5a5140', 3.4, 0.7);
  // red corner tab
  ipoly(c, [[86, 64], [96, 64], [96, 74]], gRed(c, 86, 64, 96, 74), 3.4);
  // highlight
  iline(c, [[24, 22], [24, 102]], '#fff6d8', 3.4, 0.65);
  softEllipse(c, 64, 64, 48, 44, '#ffc46a', 0.14, 'screen');
  iline(c, [[92, 40], [104, 34], [108, 44]], IC.hi, 4, 0.9);
}
function iconStorm(c: Ctx): void {
  // storm cloud
  ip(c, () => {
    c.moveTo(22, 62);
    c.bezierCurveTo(10, 62, 6, 48, 16, 40);
    c.bezierCurveTo(16, 26, 34, 18, 48, 26);
    c.bezierCurveTo(56, 10, 84, 8, 94, 26);
    c.bezierCurveTo(112, 24, 122, 42, 112, 56);
    c.bezierCurveTo(116, 64, 106, 72, 96, 68);
    c.lineTo(30, 72);
    c.closePath();
  }, gTeal(c, 10, 10, 118, 72), 6.4);
  iline(c, [[28, 36], [44, 26], [62, 24]], '#cfe2e2', 3.6, 0.7);
  iline(c, [[78, 26], [94, 30], [104, 40]], '#cfe2e2', 3.4, 0.6);
  // amber lightning bolt
  softEllipse(c, 66, 88, 34, 30, '#ffc46a', 0.5, 'screen');
  ipoly(c, [[70, 64], [42, 92], [60, 92], [48, 120], [86, 82], [66, 82], [80, 64]], gAmber(c, 42, 64, 86, 120), 6);
  ipoly(c, [[68, 72], [52, 88], [62, 88], [56, 106], [76, 84], [66, 84], [72, 72]], gGoldLike(c, 52, 72, 76, 106), 0);
  // rain
  for (const [x, y] of [[26, 84], [40, 100], [94, 84], [104, 98], [82, 104]] as Array<[number, number]>) {
    iline(c, [[x, y], [x - 7, y + 16]], IC.bone, 4.2, 0.85);
  }
}
function iconNight(c: Ctx): void {
  // crescent moon
  softEllipse(c, 64, 60, 46, 42, '#ffd88a', 0.34, 'screen');
  ip(c, () => { c.arc(62, 60, 42, 0, TAU); }, gAmber(c, 20, 16, 104, 104), 6.6);
  ip(c, () => { c.arc(82, 48, 34, 0, TAU); }, '#0c1816', 0);
  // re-outline crescent to keep ink edge on inner arc
  c.save();
  c.strokeStyle = IC.ink;
  c.lineWidth = 6.6;
  c.beginPath();
  c.arc(82, 48, 34, Math.PI * 0.64, Math.PI * 1.5);
  c.stroke();
  c.restore();
  // warm inner glow
  iline(c, [[40, 34], [26, 52], [26, 74]], '#fff6d8', 4.4, 0.85);
  // stars
  const star = (x: number, y: number, r: number): void => {
    c.save();
    c.translate(x, y);
    c.fillStyle = IC.hi;
    c.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU - Math.PI / 2;
      const rr = i % 2 === 0 ? r : r * 0.38;
      if (i === 0) c.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
      else c.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
    }
    c.closePath();
    c.fill();
    c.strokeStyle = IC.ink;
    c.lineWidth = 3;
    c.stroke();
    c.restore();
  };
  star(94, 30, 12);
  star(106, 62, 8);
  star(82, 88, 7);
  // thin cloud wisp
  iline(c, [[26, 102], [52, 94], [78, 100], [102, 92]], IC.bone, 5.4, 0.8);
  iline(c, [[40, 112], [66, 108], [92, 112]], IC.steel, 4, 0.55);
}

const ICON_PAINTERS: Record<IconKey, IconDraw> = {
  'weapon:pistol': iconPistol,
  'weapon:shotgun': iconShotgun,
  'weapon:rifle': iconRifle,
  'weapon:tranq': iconTranq,
  'weapon:stun': iconStun,
  'weapon:flare': iconFlare,
  'tool:hammer': iconHammer,
  'ammo:pistol': iconAmmoPistol,
  'ammo:shotgun': iconAmmoShotgun,
  'ammo:rifle': iconAmmoRifle,
  'ammo:tranq': iconAmmoTranq,
  'ammo:flare': iconAmmoFlare,
  'item:medkit': iconMedkit,
  'item:battery': iconBattery,
  'item:decoy': iconDecoy,
  'item:trap': iconTrap,
  'item:part_barricade': iconPartBarricade,
  'item:part_light': iconPartLight,
  'item:emergency_syringe': iconEmergencySyringe,
  'material:electronics': iconElectronics,
  'material:metal': iconMetal,
  'material:cloth': iconCloth,
  'material:chemicals': iconChemicals,
  'material:wood': iconWood,
  'upgrade:lights': iconLights,
  'upgrade:barricade': iconBarricade,
  'upgrade:medical': iconMedical,
  'upgrade:workbench': iconWorkbench,
  'upgrade:storage': iconStorage,
  'upgrade:radio': iconRadio,
  'upgrade:bed': iconBed,
  'skill:grant': iconSkillGrant,
  'skill:sattler': iconSkillSattler,
  'skill:malcolm': iconSkillMalcolm,
  'skill:muldoon': iconSkillMuldoon,
  'ui:hp': iconHp,
  'ui:stamina': iconStamina,
  'ui:flashlight': iconFlashlight,
  'ui:syringe': iconSyringe,
  'ui:danger': iconDanger,
  'ui:objective': iconObjective,
  'ui:clock': iconClock,
  'ui:map': iconMap,
  'ui:quest': iconQuest,
  'ui:archive': iconArchive,
  'ui:save': iconSave,
  'ui:storm': iconStorm,
  'ui:night': iconNight,
};

function renderIcon(key: IconKey): HTMLCanvasElement {
  // draw at 2× then downsample for crisp, consistent edges
  const buf = newCanvas(256, 256);
  const bctx = buf.getContext('2d')!;
  bctx.scale(2, 2);
  bctx.lineJoin = 'round';
  bctx.lineCap = 'round';
  iconUnderlay(bctx);
  bctx.save();
  bctx.shadowColor = 'rgba(0,0,0,0.55)';
  bctx.shadowBlur = 5;
  bctx.shadowOffsetY = 2.4;
  ICON_PAINTERS[key](bctx);
  bctx.restore();
  const out = newCanvas(128, 128);
  const octx = out.getContext('2d')!;
  octx.imageSmoothingEnabled = true;
  octx.imageSmoothingQuality = 'high';
  octx.drawImage(buf, 0, 0, 128, 128);
  return out;
}

function createIcons(): Record<string, ArtCanvas> {
  const icons: Record<string, ArtCanvas> = {};
  for (const key of ICON_KEYS) icons[key] = renderIcon(key);
  return icons;
}

/* ============================================================================
 * 21. Public API
 * ========================================================================== */

function paintPlate(fn: (ctx: Ctx) => void, w = W, h = H): ArtCanvas {
  const c = newCanvas(w, h);
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  fn(ctx);
  return c;
}

/**
 * Build the complete screen base art: title, select, prologue, three chapter
 * plates, region map, emblem and the full 48-icon set. Deterministic, original,
 * procedural — no external assets.
 */
export function createScreenArt(): ScreenBaseArt {
  const chapters: Record<ChapterId, ArtCanvas> = {
    1: paintPlate(paintChapter1),
    2: paintPlate(paintChapter2),
    3: paintPlate(paintChapter3),
  };
  return {
    title: paintPlate(paintTitle),
    select: paintPlate(paintSelect),
    prologue: paintPlate(paintPrologue),
    chapters,
    map: paintPlate(paintMap),
    emblem: paintPlate(paintEmblem, 512, 512),
    icons: createIcons(),
  };
}

export default createScreenArt;
