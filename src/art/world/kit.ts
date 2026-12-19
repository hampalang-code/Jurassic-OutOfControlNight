/**
 * Drawing kit for runtime world art.
 *
 * Visual language: limited-palette paper-cut / screen-print movie poster.
 *  - bold ink contours over layered cut-paper shapes
 *  - flat fills + 2–3 tone ramps, halftone and hatch texture
 *  - warm amber key light vs. cold storm-teal rim light
 *  - paper grain, fibres and print speckle on every sprite
 *
 * Everything is deterministic (seeded RNG) so sprites are identical on each run.
 */
import { PALETTE } from '../tokens';
import type { SpriteArt } from './contract';

export type Pt = [number, number];

/* ------------------------------------------------------------------ */
/* Palette — derived from the shared tokens, kept in tight families.   */
/* ------------------------------------------------------------------ */

export const PAL = {
  ...PALETTE,
  // warm earth / cloth
  khaki: '#b5945c',
  khakiLight: '#dcc08a',
  khakiShade: '#80673e',
  khakiDeep: '#4b3c25',
  olive: '#6f7046',
  oliveLight: '#959564',
  oliveShade: '#484a2e',
  oliveDeep: '#2a2c1c',
  rust: '#a4552f',
  rustLight: '#cf7a45',
  rustShade: '#74391f',
  rustDeep: '#4a2414',
  rustHi: '#eda66a',
  wood: '#8a5a35',
  woodLight: '#bd8249',
  woodShade: '#5a3820',
  woodDeep: '#34200f',
  // leather / denim / steel
  leather: '#23262c',
  leatherLight: '#48525c',
  leatherHi: '#7c8b94',
  leatherDeep: '#101216',
  denim: '#2d4553',
  denimLight: '#4f6d7b',
  denimShade: '#1b2c36',
  denimDeep: '#101a20',
  steel: '#9aa7a3',
  steelLight: '#d4ded8',
  steelShade: '#5c6f6c',
  steelDeep: '#2c3a38',
  gunmetal: '#3a4749',
  gunmetalLight: '#68797a',
  // greens
  green: '#3f6e45',
  greenLight: '#6c9860',
  greenShade: '#27492f',
  greenDeep: '#142d1c',
  leaf: '#6f9a58',
  leafLight: '#a5c470',
  leafShade: '#3d6b4a',
  leafDeep: '#1f3d2a',
  moss: '#3d6b4a',
  // amber / fire
  amber: '#f2b33d',
  amberLight: '#ffd166',
  amberShade: '#c8781e',
  amberDeep: '#8f4f16',
  yellow: '#e8c34a',
  yellowLight: '#ffdf7e',
  yellowShade: '#b08d32',
  rim: '#ffd9a0',
  brass: '#c99a45',
  brassLight: '#f0cf7a',
  brassShade: '#86622a',
  ember: '#ff8a3c',
  alarm: '#e24a32',
  alarmDark: '#a52f24',
  alarmLight: '#ff7a5c',
  // cool storm
  teal: '#1c3f3e',
  tealLight: '#2f5f5c',
  tealMid: '#3f7f7a',
  tealWet: '#6fb3a9',
  mist: '#6f9892',
  fog: '#a9c2b9',
  // dino families
  RexDark: '#2b2e1e',
  RexBase: '#44462c',
  RexLight: '#6b653c',
  RexBelly: '#8a7648',
  RexRim: '#b99a5c',
  RaptorDark: '#3c3a20',
  RaptorBase: '#9a6d33',
  RaptorLight: '#c69148',
  RaptorBelly: '#e3c48a',
  RaptorStripe: '#4d4a26',
  DiloDark: '#1e3a2a',
  DiloBase: '#3f6e45',
  DiloLight: '#6f9a58',
  DiloBelly: '#c9cc7c',
  DiloFrill: '#e8c34a',
  DiloSpot: '#f08a3c',
  GalliDark: '#6b3d20',
  GalliBase: '#b56a38',
  GalliLight: '#df9552',
  GalliBelly: '#f0d3a4',
  BrachDark: '#263d46',
  BrachBase: '#4e6f7c',
  BrachLight: '#7d9aa4',
  BrachBelly: '#a9c0c1',
  BrachSpot: '#35545f',
  TrikeDark: '#4a2416',
  TrikeBase: '#9a4f2b',
  TrikeLight: '#c9773f',
  TrikeBelly: '#d9a56a',
  TrikeFrill: '#d07a3a',
  TrikeCream: '#efd29a',
  // misc
  cream: '#f4e9cf',
  paper: '#e8d9b8',
  paperDeep: '#cbb78d',
  white: '#fff9e9',
  skin: '#d9a27a',
  skinLight: '#efc39d',
  skinShade: '#a86f4f',
  skinDeep: '#6e4633',
  hair: '#3a2a20',
  hairWarm: '#6b4a2e',
  hairGrey: '#8b8175',
  blonde: '#e0b55f',
  blondeLight: '#f6d98f',
  blondeShade: '#a8792f',
  auburn: '#8f4a2c',
  ink: '#07110d',
  inkSoft: '#0c1915',
} as const;

/* ------------------------------------------------------------------ */
/* Small utilities                                                     */
/* ------------------------------------------------------------------ */

export function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/** Deterministic PRNG (mulberry32). */
export function rng(seed: number): () => number {
  let a = (seed >>> 0) || 1;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Stable string hash → uint32 seed. */
export function hashSeed(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i += 1) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function parseHex(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
  return [parseInt(full.slice(0, 2), 16), parseInt(full.slice(2, 4), 16), parseInt(full.slice(4, 6), 16)];
}

/** hex → rgba() string with alpha. */
export function rgba(hex: string, alpha: number): string {
  const [r, g, b] = parseHex(hex);
  return `rgba(${r},${g},${b},${clamp(alpha, 0, 1)})`;
}

/** Blend two hex colours; t=0 → a, t=1 → b. */
export function mix(a: string, b: string, t: number): string {
  const [r1, g1, b1] = parseHex(a);
  const [r2, g2, b2] = parseHex(b);
  const k = clamp(t, 0, 1);
  const to = (n: number) => Math.round(n).toString(16).padStart(2, '0');
  return `#${to(lerp(r1, r2, k))}${to(lerp(g1, g2, k))}${to(lerp(b1, b2, k))}`;
}

export function lighten(hex: string, t: number): string {
  return mix(hex, '#fff4d8', t);
}

export function darken(hex: string, t: number): string {
  return mix(hex, '#07110d', t);
}

/* ------------------------------------------------------------------ */
/* Canvas creation                                                     */
/* ------------------------------------------------------------------ */

export type DrawFn = (ctx: CanvasRenderingContext2D, w: number, h: number) => void;

/**
 * Create a transparent canvas sprite. `ax`/`ay` are normalised anchors.
 * Canvas pixel size equals the reported `w`/`h` so aspect ratios are exact.
 */
export function canvasSprite(w: number, h: number, ax: number, ay: number, draw: DrawFn): SpriteArt {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable');
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  draw(ctx, w, h);
  return { src: canvas, w, h, ax, ay };
}

/* ------------------------------------------------------------------ */
/* Gradients                                                           */
/* ------------------------------------------------------------------ */

export function linear(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  stops: [number, string][],
): CanvasGradient {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  for (const [t, c] of stops) g.addColorStop(t, c);
  return g;
}

export function radial(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r0: number,
  r1: number,
  stops: [number, string][],
): CanvasGradient {
  const g = ctx.createRadialGradient(x, y, r0, x, y, r1);
  for (const [t, c] of stops) g.addColorStop(t, c);
  return g;
}

/* ------------------------------------------------------------------ */
/* Path builders                                                       */
/* ------------------------------------------------------------------ */

/** Trace a polygon through points. */
export function tracePoly(c: CanvasRenderingContext2D, pts: Pt[], closed = true): void {
  if (!pts.length) return;
  c.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i += 1) c.lineTo(pts[i][0], pts[i][1]);
  if (closed) c.closePath();
}

/** Trace a smooth closed/open curve through points (midpoint quadratic smoothing). */
export function traceSmooth(c: CanvasRenderingContext2D, pts: Pt[], closed = true): void {
  const n = pts.length;
  if (n === 0) return;
  if (n === 1) {
    c.moveTo(pts[0][0], pts[0][1]);
    return;
  }
  if (n === 2) {
    c.moveTo(pts[0][0], pts[0][1]);
    c.lineTo(pts[1][0], pts[1][1]);
    return;
  }
  if (closed) {
    const mid = (a: Pt, b: Pt): Pt => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    const m0 = mid(pts[n - 1], pts[0]);
    c.moveTo(m0[0], m0[1]);
    for (let i = 0; i < n; i += 1) {
      const p = pts[i];
      const q = pts[(i + 1) % n];
      const m = mid(p, q);
      c.quadraticCurveTo(p[0], p[1], m[0], m[1]);
    }
    c.closePath();
    return;
  }
  c.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < n - 1; i += 1) {
    const p = pts[i];
    const q = pts[i + 1];
    const m: Pt = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
    c.quadraticCurveTo(p[0], p[1], m[0], m[1]);
  }
  c.lineTo(pts[n - 1][0], pts[n - 1][1]);
}

/** Trace an organic blob (rough oval with seeded wobble). */
export function traceBlob(
  c: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  seed = 1,
  wobble = 0.14,
  count = 12,
): void {
  const r = rng(seed * 7919 + 17);
  const pts: Pt[] = [];
  for (let i = 0; i < count; i += 1) {
    const a = (i / count) * Math.PI * 2;
    const k = 1 + (r() * 2 - 1) * wobble;
    pts.push([cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k]);
  }
  traceSmooth(c, pts, true);
}

/** Trace a pointed leaf from base to tip. `angle` in radians. */
export function traceLeaf(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  len: number,
  wid: number,
  angle: number,
  bend = 0,
): void {
  const ca = Math.cos(angle);
  const sa = Math.sin(angle);
  const nx = -sa;
  const ny = ca;
  const tx = x + ca * len - nx * bend;
  const ty = y + sa * len - ny * bend;
  const mx = x + ca * len * 0.48 - nx * bend * 0.35;
  const my = y + sa * len * 0.48 - ny * bend * 0.35;
  c.moveTo(x, y);
  c.quadraticCurveTo(mx + nx * wid, my + ny * wid, tx, ty);
  c.quadraticCurveTo(mx - nx * wid, my - ny * wid, x, y);
  c.closePath();
}

/** Trace a star-burst / impact shape. */
export function traceBurst(
  c: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rOuter: number,
  rInner: number,
  points = 8,
  seed = 1,
  jitter = 0.25,
): void {
  const r = rng(seed * 131 + 7);
  const pts: Pt[] = [];
  const total = points * 2;
  for (let i = 0; i < total; i += 1) {
    const a = (i / total) * Math.PI * 2 + (r() - 0.5) * 0.12;
    const rad = i % 2 === 0 ? rOuter * (1 + (r() - 0.5) * jitter) : rInner * (1 + (r() - 0.5) * jitter);
    pts.push([cx + Math.cos(a) * rad, cy + Math.sin(a) * rad]);
  }
  tracePoly(c, pts, true);
}

/** Trace a rounded rectangle. */
export function traceRound(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const rr = Math.min(r, w / 2, h / 2);
  c.moveTo(x + rr, y);
  c.arcTo(x + w, y, x + w, y + h, rr);
  c.arcTo(x + w, y + h, x, y + h, rr);
  c.arcTo(x, y + h, x, y, rr);
  c.arcTo(x, y, x + w, y, rr);
  c.closePath();
}

/** Trace an ellipse. */
export function traceEllipse(
  c: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  rot = 0,
): void {
  c.ellipse(cx, cy, Math.abs(rx), Math.abs(ry), rot, 0, Math.PI * 2);
  c.closePath();
}

/* ------------------------------------------------------------------ */
/* Tapered tube (limbs, tails, necks, branches, ropes)                 */
/* ------------------------------------------------------------------ */

interface TubeSample {
  x: number;
  y: number;
  nx: number;
  ny: number;
  r: number;
  tx: number;
  ty: number;
}

function catmull(p0: number, p1: number, p2: number, p3: number, t: number): number {
  const t2 = t * t;
  const t3 = t2 * t;
  return 0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
}

/** Sample a tapered tube along a Catmull-Rom spline. */
export function tubeSamples(pts: Pt[], radii: number[], perSeg = 10): TubeSample[] {
  const n = pts.length;
  if (n < 2) return [];
  const out: { x: number; y: number; r: number }[] = [];
  for (let i = 0; i < n - 1; i += 1) {
    const p0 = pts[Math.max(i - 1, 0)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(i + 2, n - 1)];
    const r1 = radii[Math.min(i, radii.length - 1)];
    const r2 = radii[Math.min(i + 1, radii.length - 1)];
    for (let s = 0; s < perSeg; s += 1) {
      const t = s / perSeg;
      out.push({
        x: catmull(p0[0], p1[0], p2[0], p3[0], t),
        y: catmull(p0[1], p1[1], p2[1], p3[1], t),
        r: lerp(r1, r2, t),
      });
    }
  }
  out.push({ x: pts[n - 1][0], y: pts[n - 1][1], r: radii[Math.min(n - 1, radii.length - 1)] });
  const samples: TubeSample[] = [];
  for (let i = 0; i < out.length; i += 1) {
    const a = out[Math.max(i - 1, 0)];
    const b = out[Math.min(i + 1, out.length - 1)];
    let tx = b.x - a.x;
    let ty = b.y - a.y;
    const len = Math.hypot(tx, ty) || 1;
    tx /= len;
    ty /= len;
    samples.push({ x: out[i].x, y: out[i].y, r: out[i].r, tx, ty, nx: -ty, ny: tx });
  }
  return samples;
}

/** Trace a closed tapered-tube outline with round caps. */
export function traceTube(c: CanvasRenderingContext2D, pts: Pt[], radii: number[], perSeg = 10): void {
  const s = tubeSamples(pts, radii, perSeg);
  if (s.length < 2) return;
  const left = s.map((p) => [p.x + p.nx * p.r, p.y + p.ny * p.r] as Pt);
  const right = s.map((p) => [p.x - p.nx * p.r, p.y - p.ny * p.r] as Pt);
  const last = s[s.length - 1];
  const first = s[0];
  c.moveTo(left[0][0], left[0][1]);
  for (let i = 1; i < left.length; i += 1) c.lineTo(left[i][0], left[i][1]);
  c.arc(last.x, last.y, last.r, Math.atan2(last.ny, last.nx), Math.atan2(last.ny, last.nx) - Math.PI, true);
  for (let i = right.length - 1; i >= 0; i -= 1) c.lineTo(right[i][0], right[i][1]);
  c.arc(first.x, first.y, first.r, Math.atan2(first.ny, first.nx) - Math.PI, Math.atan2(first.ny, first.nx), true);
  c.closePath();
}

/** Points offset to one side of a tube, for rim-light / shade strokes. */
export function tubeSide(pts: Pt[], radii: number[], side: -1 | 1, frac = 0.62, perSeg = 10): Pt[] {
  return tubeSamples(pts, radii, perSeg).map((p) => [p.x + p.nx * p.r * frac * side, p.y + p.ny * p.r * frac * side] as Pt);
}

/* ------------------------------------------------------------------ */
/* Patterns: halftone / hatch / grain                                  */
/* ------------------------------------------------------------------ */

function patternCanvas(size: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  return [c, c.getContext('2d')!];
}

const patternCache = new Map<string, HTMLCanvasElement>();

/** Tileable halftone dot tile. */
function halftoneTile(color: string, spacing: number, radius: number): HTMLCanvasElement {
  const key = `ht|${color}|${spacing}|${radius}`;
  const cached = patternCache.get(key);
  if (cached) return cached;
  const s = Math.max(4, Math.round(spacing));
  const [cv, c] = patternCanvas(s);
  c.fillStyle = color;
  const dot = (x: number, y: number) => {
    c.beginPath();
    c.arc(x, y, radius, 0, Math.PI * 2);
    c.fill();
  };
  dot(s / 2, s / 2);
  dot(0, 0);
  dot(s, 0);
  dot(0, s);
  dot(s, s);
  patternCache.set(key, cv);
  return cv;
}

/** Create a halftone CanvasPattern (cached tile). */
export function halftone(
  ctx: CanvasRenderingContext2D,
  color: string,
  spacing = 8,
  radius = 1.7,
  angle = 0,
): CanvasPattern {
  const p = ctx.createPattern(halftoneTile(color, spacing, radius), 'repeat')!;
  if (angle) {
    try {
      p.setTransform(new DOMMatrix().rotate((angle * 180) / Math.PI));
    } catch {
      /* ignore — browsers without pattern transforms simply get axis-aligned dots */
    }
  }
  return p;
}

/** Tileable hatch line tile. */
function hatchTile(color: string, spacing: number, width: number): HTMLCanvasElement {
  const key = `hatch|${color}|${spacing}|${width}`;
  const cached = patternCache.get(key);
  if (cached) return cached;
  const s = Math.max(4, Math.round(spacing));
  const [cv, c] = patternCanvas(s);
  c.strokeStyle = color;
  c.lineWidth = width;
  c.beginPath();
  c.moveTo(0, s);
  c.lineTo(s, 0);
  c.stroke();
  patternCache.set(key, cv);
  return cv;
}

export function hatch(
  ctx: CanvasRenderingContext2D,
  color: string,
  spacing = 7,
  width = 1.4,
  angle = 0,
): CanvasPattern {
  const p = ctx.createPattern(hatchTile(color, spacing, width), 'repeat')!;
  if (angle) {
    try {
      p.setTransform(new DOMMatrix().rotate((angle * 180) / Math.PI));
    } catch {
      /* noop */
    }
  }
  return p;
}

/* ------------------------------------------------------------------ */
/* Shape layer helper: paper shadow + fill + halftone + ink contour    */
/* ------------------------------------------------------------------ */

export interface ShapeOpts {
  fill?: string | CanvasGradient | CanvasPattern | null;
  ink?: string | null;
  lw?: number;
  /** offset drop-paper shadow drawn behind the shape */
  drop?: { dx: number; dy: number; color: string } | null;
  /** halftone dots clipped inside the shape */
  dot?: { color: string; alpha?: number; spacing?: number; r?: number; angle?: number } | null;
  /** diagonal hatching clipped inside the shape */
  hatch?: { color: string; alpha?: number; spacing?: number; width?: number; angle?: number } | null;
  alpha?: number;
  /** optional inner clip callback to draw additional details clipped to this shape */
  inside?: ((c: CanvasRenderingContext2D) => void) | null;
}

/**
 * Draw one cut-paper layer: optional offset shadow, flat fill, clipped pattern
 * texture, optional clipped detail pass, then bold ink contour.
 */
export function shape(
  ctx: CanvasRenderingContext2D,
  trace: (c: CanvasRenderingContext2D) => void,
  opts: ShapeOpts = {},
): void {
  const { fill, ink = PAL.ink, lw = 0, drop = null, dot = null, hatch: ht = null, alpha, inside = null } = opts;
  ctx.save();
  if (alpha != null) ctx.globalAlpha *= alpha;
  if (drop) {
    ctx.save();
    ctx.translate(drop.dx, drop.dy);
    ctx.beginPath();
    trace(ctx);
    ctx.fillStyle = drop.color;
    ctx.fill();
    ctx.restore();
  }
  ctx.beginPath();
  trace(ctx);
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (fill && (dot || ht)) {
    ctx.save();
    ctx.clip();
    if (dot) {
      ctx.globalAlpha = dot.alpha ?? 0.5;
      ctx.fillStyle = halftone(ctx, dot.color, dot.spacing ?? 8, dot.r ?? 1.7, dot.angle ?? 0);
      ctx.fillRect(-2000, -2000, 6000, 6000);
    }
    if (ht) {
      ctx.globalAlpha = ht.alpha ?? 0.5;
      ctx.fillStyle = hatch(ctx, ht.color, ht.spacing ?? 7, ht.width ?? 1.4, ht.angle ?? 0);
      ctx.fillRect(-2000, -2000, 6000, 6000);
    }
    ctx.restore();
  }
  if (fill && inside) {
    ctx.save();
    ctx.beginPath();
    trace(ctx);
    ctx.clip();
    inside(ctx);
    ctx.restore();
  }
  if (ink && lw > 0) {
    ctx.beginPath();
    trace(ctx);
    ctx.strokeStyle = ink;
    ctx.lineWidth = lw;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.stroke();
  }
  ctx.restore();
}

/** Clip to a traced path and run a callback. */
export function withClip(
  ctx: CanvasRenderingContext2D,
  trace: (c: CanvasRenderingContext2D) => void,
  fn: (c: CanvasRenderingContext2D) => void,
): void {
  ctx.save();
  ctx.beginPath();
  trace(ctx);
  ctx.clip();
  fn(ctx);
  ctx.restore();
}

/* ------------------------------------------------------------------ */
/* Stroke helpers                                                      */
/* ------------------------------------------------------------------ */

export interface StrokeOpts {
  color?: string;
  lw?: number;
  alpha?: number;
  smooth?: boolean;
  closed?: boolean;
  /** dark under-stroke for an ink-cased highlight */
  casing?: string | null;
  casingLw?: number;
}

/** Stroke a polyline (optionally smooth) with round caps. */
export function strokeLine(
  ctx: CanvasRenderingContext2D,
  pts: Pt[],
  opts: StrokeOpts = {},
): void {
  const { color = PAL.ink, lw = 4, alpha = 1, smooth = true, closed = false, casing = null, casingLw = 0 } = opts;
  if (pts.length < 2) return;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  const path = () => {
    ctx.beginPath();
    if (smooth) traceSmooth(ctx, pts, closed);
    else tracePoly(ctx, pts, closed);
  };
  if (casing) {
    path();
    ctx.strokeStyle = casing;
    ctx.lineWidth = lw + casingLw;
    ctx.stroke();
  }
  path();
  ctx.strokeStyle = color;
  ctx.lineWidth = lw;
  ctx.stroke();
  ctx.restore();
}

/** Simple ink-cased highlight stroke. */
export function rim(
  ctx: CanvasRenderingContext2D,
  pts: Pt[],
  color: string,
  lw = 3,
  casing: string | null = null,
  alpha = 1,
): void {
  strokeLine(ctx, pts, { color, lw, casing, casingLw: casing ? lw * 0.9 : 0, alpha });
}

/** Draw a soft radial glow patch (additive-ish) centred at x,y. */
export function glowSpot(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  color: string,
  alpha = 0.8,
): void {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, rgba(color, alpha));
  g.addColorStop(0.45, rgba(color, alpha * 0.42));
  g.addColorStop(1, rgba(color, 0));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** Scatter small specks (leaf litter, rust, dust, stars). */
export function speckle(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  count: number,
  seed: number,
  colors: string[],
  sizeMin = 1,
  sizeMax = 3,
  alpha = 0.7,
): void {
  const r = rng(seed);
  ctx.save();
  for (let i = 0; i < count; i += 1) {
    const px = x + r() * w;
    const py = y + r() * h;
    const rad = lerp(sizeMin, sizeMax, r());
    ctx.globalAlpha = alpha * (0.45 + r() * 0.55);
    ctx.fillStyle = colors[Math.floor(r() * colors.length)];
    if (r() > 0.72) {
      ctx.beginPath();
      ctx.ellipse(px, py, rad * 1.7, rad * 0.7, r() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.arc(px, py, rad, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

/** Slanted rain streaks. */
export function rainStreaks(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  count: number,
  seed: number,
  color = PAL.fog,
  alpha = 0.4,
): void {
  const r = rng(seed);
  ctx.save();
  ctx.lineCap = 'round';
  for (let i = 0; i < count; i += 1) {
    const px = x + r() * w;
    const py = y + r() * h;
    const len = 8 + r() * 26;
    ctx.strokeStyle = rgba(color, alpha * (0.35 + r() * 0.65));
    ctx.lineWidth = 0.8 + r() * 1.5;
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(px - len * 0.34, py + len);
    ctx.stroke();
  }
  ctx.restore();
}

/** Small four-point sparkle. */
export function sparkle(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  color: string,
  alpha = 1,
): void {
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.quadraticCurveTo(x + r * 0.18, y - r * 0.18, x + r, y);
  ctx.quadraticCurveTo(x + r * 0.18, y + r * 0.18, x, y + r);
  ctx.quadraticCurveTo(x - r * 0.18, y + r * 0.18, x - r, y);
  ctx.quadraticCurveTo(x - r * 0.18, y - r * 0.18, x, y - r);
  ctx.fill();
  ctx.restore();
}

/* ------------------------------------------------------------------ */
/* Paper finish: grain, fibres, print specks                           */
/* ------------------------------------------------------------------ */

const finishCache = new Map<string, HTMLCanvasElement>();

function grainTile(): HTMLCanvasElement {
  const key = 'grain';
  const cached = finishCache.get(key);
  if (cached) return cached;
  // 256 divides 512 / 1024, so ground tiles stay seamless under the grain pattern.
  const size = 256;
  const [cv, c] = patternCanvas(size);
  const img = c.createImageData(size, size);
  const r = rng(0x5eed);
  for (let i = 0; i < size * size; i += 1) {
    const v = r();
    const px = i * 4;
    if (v < 0.5) {
      // dark ink fleck
      img.data[px] = 7;
      img.data[px + 1] = 17;
      img.data[px + 2] = 13;
      img.data[px + 3] = Math.floor(r() * 66);
    } else {
      // warm paper fleck
      img.data[px] = 255;
      img.data[px + 1] = 240;
      img.data[px + 2] = 208;
      img.data[px + 3] = Math.floor(r() * 46);
    }
  }
  c.putImageData(img, 0, 0);
  finishCache.set(key, cv);
  return cv;
}

function fibreTile(): HTMLCanvasElement {
  const key = 'fibre';
  const cached = finishCache.get(key);
  if (cached) return cached;
  const size = 256;
  const [cv, c] = patternCanvas(size);
  const r = rng(0xf1b3e);
  c.lineCap = 'round';
  for (let i = 0; i < 110; i += 1) {
    const x = r() * size;
    const y = r() * size;
    const len = 6 + r() * 22;
    const a = (r() - 0.5) * 0.9 + (r() > 0.5 ? 0.35 : -0.35);
    const light = r() > 0.48;
    c.strokeStyle = light ? rgba(PAL.cream, 0.12 + r() * 0.16) : rgba(PAL.ink, 0.1 + r() * 0.16);
    c.lineWidth = 0.7 + r() * 1.1;
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len);
    c.stroke();
  }
  finishCache.set(key, cv);
  return cv;
}

export interface FinishOpts {
  /** grain strength 0..1 (default 0.5) */
  grain?: number;
  /** fibres strength 0..1 (default 0.45) */
  fibre?: number;
  /** number of print specks scattered over the whole sprite */
  specks?: number;
  seed?: number;
  /** subtle darkening toward the bottom edge, 0..1 */
  bottomShade?: number;
}

/**
 * Apply the shared screen-print paper finish. Uses `source-atop`, so grain
 * only lands on pixels that are already painted — transparency is preserved.
 */
export function paperFinish(ctx: CanvasRenderingContext2D, w: number, h: number, opts: FinishOpts = {}): void {
  const { grain = 0.5, fibre = 0.42, specks = 14, seed = 1, bottomShade = 0 } = opts;
  ctx.save();
  ctx.globalCompositeOperation = 'source-atop';
  if (grain > 0) {
    ctx.globalAlpha = grain;
    ctx.fillStyle = ctx.createPattern(grainTile(), 'repeat')!;
    ctx.fillRect(0, 0, w, h);
  }
  if (fibre > 0) {
    ctx.globalAlpha = fibre;
    ctx.fillStyle = ctx.createPattern(fibreTile(), 'repeat')!;
    ctx.fillRect(0, 0, w, h);
  }
  if (bottomShade > 0) {
    ctx.globalAlpha = 1;
    const g = ctx.createLinearGradient(0, h * 0.55, 0, h);
    g.addColorStop(0, rgba(PAL.ink, 0));
    g.addColorStop(1, rgba(PAL.ink, bottomShade));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  }
  if (specks > 0) {
    const r = rng(seed * 977 + 31);
    for (let i = 0; i < specks; i += 1) {
      const x = r() * w;
      const y = r() * h;
      const rad = 0.6 + r() * 1.7;
      ctx.globalAlpha = 0.25 + r() * 0.35;
      ctx.fillStyle = r() > 0.42 ? PAL.cream : PAL.ink;
      ctx.beginPath();
      ctx.arc(x, y, rad, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

/* ------------------------------------------------------------------ */
/* Shared motif helpers                                                */
/* ------------------------------------------------------------------ */

/** A small leafy sprig used to texture canopies and bushes. */
export function leafSprig(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  angle: number,
  len: number,
  color: string,
  ink: string | null = PAL.ink,
  lw = 2.4,
  wid = 0.38,
): void {
  shape(ctx, (c) => traceLeaf(c, x, y, len, len * wid, angle, len * 0.12), { fill: color, ink, lw });
}

/** A curved frond: spine + paired leaflets, used for ferns and palms. */
export function frond(
  ctx: CanvasRenderingContext2D,
  origin: Pt,
  angle: number,
  len: number,
  leaflets: number,
  opts: {
    color: string;
    colorLight?: string;
    colorDark?: string;
    ink?: string | null;
    lw?: number;
    droop?: number;
    leafW?: number;
    seed?: number;
  },
): void {
  const { color, colorLight = lighten(color, 0.22), colorDark = darken(color, 0.3), ink = PAL.ink, lw = 2.6, droop = 0.5, leafW = 0.3, seed = 1 } = opts;
  const r = rng(seed * 53 + 9);
  // spine points along a drooping arc
  const spine: Pt[] = [];
  const steps = 10;
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    const a = angle + droop * t * t;
    const d = len * t;
    spine.push([origin[0] + Math.cos(a) * d, origin[1] + Math.sin(a) * d]);
  }
  // leaflets first (behind spine), alternating sides
  for (let i = 2; i <= steps; i += 1) {
    const t = i / steps;
    const a = angle + droop * t * t;
    const [sx, sy] = spine[i];
    const llen = len * leafW * (1.2 - t * 0.55) * (0.8 + r() * 0.35);
    for (const side of [-1, 1] as const) {
      const la = a + side * (0.9 + (r() - 0.5) * 0.18);
      const col = i % 2 === 0 ? color : side < 0 ? colorLight : colorDark;
      shape(ctx, (c) => traceLeaf(c, sx, sy, llen * (side < 0 ? 0.88 : 1), llen * 0.34, la, llen * 0.14), {
        fill: col,
        ink,
        lw: lw * 0.8,
        drop: { dx: 1.5, dy: 2.5, color: rgba(PAL.ink, 0.35) },
      });
    }
  }
  // spine
  shape(ctx, (c) => traceTube(c, spine, spine.map((_, i) => lerp(Math.max(1.6, lw * 0.72), 0.7, i / steps)), 4), {
    fill: colorDark,
    ink,
    lw: lw * 0.7,
  });
}

/** Tiny grass blades cluster. */
export function grassBlades(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  spread: number,
  count: number,
  height: number,
  colors: string[],
  seed: number,
  ink: string | null = PAL.ink,
  lw = 2,
): void {
  const r = rng(seed);
  for (let i = 0; i < count; i += 1) {
    const bx = x + (r() - 0.5) * spread;
    const h = height * (0.55 + r() * 0.65);
    const lean = (r() - 0.5) * spread * 0.8;
    const base = colors[Math.floor(r() * colors.length)];
    const tipX = bx + lean;
    const tipY = y - h;
    const col = i % 3 === 0 ? lighten(base, 0.18) : i % 3 === 1 ? base : darken(base, 0.16);
    shape(
      ctx,
      (c) => {
        c.moveTo(bx - 2.2, y);
        c.quadraticCurveTo(bx - 1.4 + lean * 0.35, y - h * 0.55, tipX, tipY);
        c.quadraticCurveTo(bx + 2.4 + lean * 0.45, y - h * 0.5, bx + 2.4, y);
        c.closePath();
      },
      { fill: col, ink, lw: lw * 0.8 },
    );
  }
}

/** Soft contact shadow ellipse (subtle, only for grounded props). */
export function contactShadow(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  alpha = 0.45,
): void {
  const g = ctx.createRadialGradient(cx, cy, rx * 0.1, cx, cy, rx);
  g.addColorStop(0, rgba(PAL.ink, alpha));
  g.addColorStop(0.55, rgba(PAL.ink, alpha * 0.65));
  g.addColorStop(1, rgba(PAL.ink, 0));
  ctx.save();
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}
