/**
 * v2.0 realistic creature art — all-original procedural Canvas 2D.
 *
 * Everything here is generated at runtime from code: no external images, fonts, URLs or samples.
 * Style: cinematic, painterly-realistic "Jurassic Park movie" creature design —
 * layered gradients, wet scales, rim light, muscle shading, amber eyes, teeth, claws, scars,
 * restrained wounds on hurt/death frames. Deterministic (seeded PRNG) so screenshots/QA are stable.
 *
 * Exports: createCreatureArt(): CreatureArt (cached), CREATURE_ART_STATS, and static frame specs.
 * See src/v2/art/contract.ts for the ActorArt / DinoArt / HumanArt contract.
 * Every actor is drawn facing RIGHT with its feet anchored near (0.5, 0.9) of the canvas; the
 * renderer flips horizontally for left-facing.
 */
import type { ArtCanvas, CreatureArt, DinoArt, HumanArt } from './contract';
import { ART_HEIGHT_GUIDE } from './contract';
import type { CharacterId, DinoSpecies, NpcId, WeaponId } from '../game/types';

/* ============================================================================
 * 1. Math, color & deterministic RNG
 * ========================================================================== */

type RGB = readonly [number, number, number];
interface Pt { x: number; y: number }

const PI = Math.PI;
const TAU = PI * 2;
const DEG = PI / 180;

const clamp = (v: number, a: number, b: number): number => (v < a ? a : v > b ? b : v);
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const smooth = (t: number): number => t * t * (3 - 2 * t);

function rgba(c: RGB, a = 1): string {
  const aa = clamp(a, 0, 1);
  return `rgba(${Math.round(c[0])},${Math.round(c[1])},${Math.round(c[2])},${aa.toFixed(3)})`;
}
function mixc(a: RGB, b: RGB, t: number): RGB {
  const k = clamp(t, 0, 1);
  return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
}
/** f > 0 lightens toward white, f < 0 darkens toward black. */
function shade(c: RGB, f: number): RGB {
  return f >= 0 ? mixc(c, [255, 255, 255], f) : mixc(c, [0, 0, 0], -f);
}
function dimc(c: RGB, amount: number): RGB {
  return mixc(c, [18, 22, 21], amount);
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rrange = (rng: () => number, a: number, b: number): number => a + (b - a) * rng();
const rpick = <T>(rng: () => number, arr: readonly T[]): T => arr[Math.min(arr.length - 1, Math.floor(rng() * arr.length))];

function mkCanvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function ctx2d(c: HTMLCanvasElement): CanvasRenderingContext2D {
  const ctx = c.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable');
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  return ctx;
}

/* ============================================================================
 * 2. Geometry helpers (Catmull-Rom splines, variable-width ribbons)
 * ========================================================================== */

/** Catmull-Rom sample of 4 control values. */
function cr(p0: number, p1: number, p2: number, p3: number, t: number): number {
  const t2 = t * t;
  const t3 = t2 * t;
  return 0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
}

/** Sample a closed or open Catmull-Rom spline through control points. */
function catmullPts(ctrl: Pt[], steps = 8, closed = false): Pt[] {
  const n = ctrl.length;
  if (n < 2) return ctrl.slice();
  const out: Pt[] = [];
  const count = closed ? n : n - 1;
  for (let i = 0; i < count; i++) {
    const p0 = closed ? ctrl[(i - 1 + n) % n] : ctrl[Math.max(0, i - 1)];
    const p1 = ctrl[i];
    const p2 = ctrl[(i + 1) % n];
    const p3 = closed ? ctrl[(i + 2) % n] : ctrl[Math.min(n - 1, i + 2)];
    for (let j = 0; j < steps; j++) {
      const t = j / steps;
      out.push({ x: cr(p0.x, p1.x, p2.x, p3.x, t), y: cr(p0.y, p1.y, p2.y, p3.y, t) });
    }
  }
  if (closed) out.push({ ...out[0] });
  else out.push({ ...ctrl[n - 1] });
  return out;
}

function tracePts(ctx: CanvasRenderingContext2D, pts: Pt[], closed = true): void {
  ctx.beginPath();
  if (!pts.length) return;
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  if (closed) ctx.closePath();
}

function traceSmooth(ctx: CanvasRenderingContext2D, ctrl: Pt[], closed = true, steps = 8): void {
  const pts = catmullPts(ctrl, steps, closed);
  tracePts(ctx, pts, closed);
}

function pathFromSmooth(ctrl: Pt[], closed = true, steps = 8): Path2D {
  const pts = catmullPts(ctrl, steps, closed);
  const p = new Path2D();
  if (!pts.length) return p;
  p.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) p.lineTo(pts[i].x, pts[i].y);
  if (closed) p.closePath();
  return p;
}

function linGrad(ctx: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number, stops: Array<[number, string]>): CanvasGradient {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  for (const [p, c] of stops) g.addColorStop(clamp(p, 0, 1), c);
  return g;
}

function radGrad(ctx: CanvasRenderingContext2D, x0: number, y0: number, r0: number, x1: number, y1: number, r1: number, stops: Array<[number, string]>): CanvasGradient {
  const g = ctx.createRadialGradient(x0, y0, Math.max(0, r0), x1, y1, Math.max(0.01, r1));
  for (const [p, c] of stops) g.addColorStop(clamp(p, 0, 1), c);
  return g;
}

/** A control point for a variable-width ribbon. top = dorsal/lit half-width, bot = ventral half-width. */
interface RibbonCtrl { x: number; y: number; top: number; bot: number }
interface Sample {
  x: number; y: number;
  tx: number; ty: number; // unit tangent (tail -> head)
  nx: number; ny: number; // unit normal, pointing "up" / dorsal / lit side
  top: number; bot: number;
  len: number; // cumulative arc length
}

function buildRibbon(ctrl: RibbonCtrl[], steps = 8): Sample[] {
  const n = ctrl.length;
  if (!n) return [];
  if (n === 1) {
    const c = ctrl[0];
    return [{ x: c.x, y: c.y, tx: 1, ty: 0, nx: 0, ny: -1, top: c.top, bot: c.bot, len: 0 }];
  }
  const raw: RibbonCtrl[] = [];
  for (let i = 0; i < n - 1; i++) {
    const a = ctrl[Math.max(0, i - 1)], b = ctrl[i], c = ctrl[i + 1], d = ctrl[Math.min(n - 1, i + 2)];
    for (let j = 0; j < steps; j++) {
      const t = j / steps;
      raw.push({
        x: cr(a.x, b.x, c.x, d.x, t), y: cr(a.y, b.y, c.y, d.y, t),
        top: cr(a.top, b.top, c.top, d.top, t), bot: cr(a.bot, b.bot, c.bot, d.bot, t),
      });
    }
  }
  raw.push({ ...ctrl[n - 1] });
  const out: Sample[] = [];
  let len = 0;
  for (let i = 0; i < raw.length; i++) {
    const p = raw[i];
    const prev = raw[Math.max(0, i - 1)];
    const next = raw[Math.min(raw.length - 1, i + 1)];
    let tx = next.x - prev.x;
    let ty = next.y - prev.y;
    const m = Math.hypot(tx, ty) || 1;
    tx /= m; ty /= m;
    if (i > 0) len += Math.hypot(p.x - raw[i - 1].x, p.y - raw[i - 1].y);
    out.push({ x: p.x, y: p.y, tx, ty, nx: ty, ny: -tx, top: Math.max(0.01, p.top), bot: Math.max(0.01, p.bot), len });
  }
  return out;
}

/** Point on a ribbon at normalized cross offset k: +1 = dorsal edge, -1 = ventral edge, 0 = center. */
function sp(s: Sample, k: number): Pt {
  const off = k >= 0 ? s.top * k : s.bot * k;
  return { x: s.x + s.nx * off, y: s.y + s.ny * off };
}

function atT(ss: Sample[], t: number): Sample {
  const i = Math.round(clamp(t, 0, 1) * (ss.length - 1));
  return ss[i];
}

function sampleAtLen(ss: Sample[], len: number): Sample {
  if (len <= 0) return ss[0];
  if (len >= ss[ss.length - 1].len) return ss[ss.length - 1];
  let lo = 0, hi = ss.length - 1;
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1;
    if (ss[mid].len <= len) lo = mid; else hi = mid;
  }
  return ss[lo];
}

function pathRibbon(ctx: CanvasRenderingContext2D, ss: Sample[]): void {
  ctx.beginPath();
  if (!ss.length) return;
  for (let i = 0; i < ss.length; i++) {
    const p = sp(ss[i], 1);
    if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
  }
  for (let i = ss.length - 1; i >= 0; i--) {
    const p = sp(ss[i], -1);
    ctx.lineTo(p.x, p.y);
  }
  ctx.closePath();
}

function edgePts(ss: Sample[], k: number, t0 = 0, t1 = 1): Pt[] {
  const i0 = Math.round(clamp(t0, 0, 1) * (ss.length - 1));
  const i1 = Math.round(clamp(t1, 0, 1) * (ss.length - 1));
  const out: Pt[] = [];
  const step = i1 >= i0 ? 1 : -1;
  for (let i = i0; step > 0 ? i <= i1 : i >= i1; i += step) out.push(sp(ss[i], k));
  return out;
}

/** Build a closed band between two cross offsets of a ribbon (follows the curve). */
function traceBand(ctx: CanvasRenderingContext2D, ss: Sample[], kA: number, kB: number, t0 = 0, t1 = 1): void {
  const i0 = Math.round(clamp(t0, 0, 1) * (ss.length - 1));
  const i1 = Math.round(clamp(t1, 0, 1) * (ss.length - 1));
  ctx.beginPath();
  let first = true;
  for (let i = i0; i <= i1; i++) {
    const p = sp(ss[i], kA);
    if (first) { ctx.moveTo(p.x, p.y); first = false; } else ctx.lineTo(p.x, p.y);
  }
  for (let i = i1; i >= i0; i--) {
    const p = sp(ss[i], kB);
    ctx.lineTo(p.x, p.y);
  }
  ctx.closePath();
}

function bboxOfSamples(ss: Sample[]): { x0: number; y0: number; x1: number; y1: number } {
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (const s of ss) {
    for (const k of [-1, 1]) {
      const p = sp(s, k);
      if (p.x < x0) x0 = p.x; if (p.x > x1) x1 = p.x;
      if (p.y < y0) y0 = p.y; if (p.y > y1) y1 = p.y;
    }
  }
  return { x0, y0, x1, y1 };
}

/* ============================================================================
 * 3. Palettes & shared paint effects
 * ========================================================================== */

interface SkinPalette {
  base: RGB;   // mid hide
  dark: RGB;   // shadowed hide
  light: RGB;  // lit / dorsal hide
  belly: RGB;  // underside
  stripe: RGB; // markings, deep creases
  accent: RGB; // eyes / crests / warning colour
  claw: RGB;
  mouth: RGB;
  tongue: RGB;
  tooth: RGB;
  wet: RGB;
  rim: RGB;    // cool storm fill / rim
  contour: RGB;
}

function rimWarm(pal: SkinPalette): RGB {
  return mixc(pal.light, [255, 236, 198], 0.62);
}

interface GradientStop { p: number; c: RGB; a: number }

/** Fill a ribbon with a cross-sectional gradient (ventral shadow -> dorsal light). */
function fillRibbonBase(ctx: CanvasRenderingContext2D, ss: Sample[], pal: SkinPalette, stops?: GradientStop[], midT = 0.52, deep = 1): void {
  const mid = atT(ss, midT);
  const p0 = sp(mid, -1);
  const p1 = sp(mid, 1);
  const g = ctx.createLinearGradient(p0.x, p0.y, p1.x, p1.y);
  const st: GradientStop[] = stops ?? [
    { p: 0, c: shade(pal.dark, -0.36), a: 1 },
    { p: 0.2, c: shade(pal.dark, -0.06), a: 1 },
    { p: 0.46, c: shade(pal.base, -0.3), a: 1 },
    { p: 0.68, c: shade(pal.base, -0.1), a: 1 },
    { p: 0.86, c: shade(pal.light, -0.08), a: 1 },
    { p: 1, c: shade(pal.light, 0.16), a: 1 },
  ];
  for (const s of st) g.addColorStop(clamp(s.p, 0, 1), rgba(s.c, s.a * deep));
  pathRibbon(ctx, ss);
  ctx.fillStyle = g;
  ctx.fill();
}

/** Soft belly band + bottom ambient occlusion, clipped to the current ribbon path. */
function paintBellyAndAO(ctx: CanvasRenderingContext2D, ss: Sample[], pal: SkinPalette, belly = 0.8, ao = 0.7, t0 = 0.08, t1 = 0.96): void {
  if (belly > 0) {
    const mid = atT(ss, 0.55);
    traceBand(ctx, ss, -0.24, -0.95, t0, t1);
    const g = ctx.createLinearGradient(sp(mid, -0.24).x, sp(mid, -0.24).y, sp(mid, -0.95).x, sp(mid, -0.95).y);
    g.addColorStop(0, rgba(pal.belly, 0));
    g.addColorStop(0.5, rgba(pal.belly, 0.5 * belly));
    g.addColorStop(1, rgba(shade(pal.belly, -0.26), 0.72 * belly));
    ctx.fillStyle = g;
    ctx.fill();
  }
  if (ao > 0) {
    const mid = atT(ss, 0.55);
    traceBand(ctx, ss, -0.6, -1.0, t0, t1);
    const g = ctx.createLinearGradient(sp(mid, -0.6).x, sp(mid, -0.6).y, sp(mid, -1).x, sp(mid, -1).y);
    g.addColorStop(0, 'rgba(8,9,7,0)');
    g.addColorStop(0.7, `rgba(8,9,7,${(0.32 * ao).toFixed(3)})`);
    g.addColorStop(1, `rgba(6,7,6,${(0.62 * ao).toFixed(3)})`);
    ctx.fillStyle = g;
    ctx.fill();
  }
}

/** Soft irregular colour blotches (mottling / camo). */
function paintMottle(
  ctx: CanvasRenderingContext2D, rng: () => number, ss: Sample[], pal: SkinPalette,
  count: number, sizeMin: number, sizeMax: number, t0 = 0.04, t1 = 0.96, kMin = -0.5, kMax = 0.85, alpha = 0.18,
): void {
  for (let i = 0; i < count; i++) {
    const s = atT(ss, rrange(rng, t0, t1));
    const p = sp(s, rrange(rng, kMin, kMax));
    const r = rrange(rng, sizeMin, sizeMax);
    const dark = rng() < 0.56;
    const c = dark ? pal.stripe : pal.light;
    const a = rrange(rng, alpha * 0.45, alpha);
    const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
    g.addColorStop(0, rgba(c, a));
    g.addColorStop(0.55, rgba(c, a * 0.62));
    g.addColorStop(1, rgba(c, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, TAU);
    ctx.fill();
  }
}

/** Tapered dark bands following the body cross-section (tiger/raptor stripes). */
function paintBands(
  ctx: CanvasRenderingContext2D, rng: () => number, ss: Sample[], color: RGB,
  o: { count: number; alpha?: number; reach?: number; width?: number; start?: number; end?: number; lean?: number; t0?: number; t1?: number },
): void {
  const { count } = o;
  const alpha = o.alpha ?? 0.52;
  const reach = o.reach ?? 0.18;
  const width = o.width ?? 10;
  const start = o.start ?? 0.38;
  const end = o.end ?? 0.86;
  const lean = o.lean ?? -0.34;
  const t0 = o.t0 ?? 0.06;
  const t1 = o.t1 ?? 0.94;
  const steps = 7;
  for (let i = 0; i < count; i++) {
    const f = (i + 0.5) / count;
    const t = lerp(t0, t1, f);
    const s = atT(ss, t);
    const wTop = width * rrange(rng, 0.72, 1.25);
    const pts: Pt[] = [];
    for (let j = 0; j <= steps; j++) {
      const q = j / steps;
      const k = lerp(1.04, reach, q);
      const p = sp(s, k);
      // lean the band toward the tail as it goes down the flank
      const shift = lean * (q * q) * (s.top + s.bot) * 0.75;
      pts.push({ x: p.x + s.tx * shift, y: p.y + s.ty * shift });
    }
    // left/right edges in tangent direction, tapering down the flank
    ctx.beginPath();
    for (let j = 0; j <= steps; j++) {
      const q = j / steps;
      const w = wTop * (1 - 0.62 * q);
      const p = pts[j];
      const x = p.x + s.tx * w, y = p.y + s.ty * w;
      if (j === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    for (let j = steps; j >= 0; j--) {
      const q = j / steps;
      const w = wTop * (1 - 0.62 * q);
      const p = pts[j];
      ctx.lineTo(p.x - s.tx * w, p.y - s.ty * w);
    }
    ctx.closePath();
    ctx.fillStyle = rgba(color, alpha * rrange(rng, 0.8, 1.15));
    ctx.fill();
    // darker core
    ctx.beginPath();
    for (let j = 0; j <= steps; j++) {
      const q = j / steps;
      const w = wTop * 0.42 * (1 - 0.7 * q);
      const p = pts[j];
      const x = p.x + s.tx * w, y = p.y + s.ty * w;
      if (j === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    for (let j = steps; j >= 0; j--) {
      const q = j / steps;
      const w = wTop * 0.42 * (1 - 0.7 * q);
      const p = pts[j];
      ctx.lineTo(p.x - s.tx * w, p.y - s.ty * w);
    }
    ctx.closePath();
    ctx.fillStyle = rgba(shade(color, -0.25), alpha * 0.45);
    ctx.fill();
  }
}

/** Pebbled / scaly hide texture batched into three Path2D layers for speed. */
function paintScales(
  ctx: CanvasRenderingContext2D, rng: () => number, ss: Sample[], pal: SkinPalette,
  o: { spacing: number; size: number; alpha?: number; kMin?: number; kMax?: number; rowStep?: number; t0?: number; t1?: number; base?: RGB },
): void {
  const alpha = o.alpha ?? 0.62;
  const kMin = o.kMin ?? -0.82;
  const kMax = o.kMax ?? 0.96;
  const rowStep = o.rowStep ?? 0.26;
  const t0 = o.t0 ?? 0;
  const t1 = o.t1 ?? 1;
  const total = ss[ss.length - 1].len;
  const dark = new Path2D();
  const light = new Path2D();
  const hi = new Path2D();
  const base = o.base ?? pal.base;
  for (let l = total * t0; l <= total * t1; l += o.spacing) {
    const s = sampleAtLen(ss, l);
    for (let k = kMin; k <= kMax + 0.001; k += rowStep) {
      const kk = clamp(k + rrange(rng, -rowStep * 0.34, rowStep * 0.34), -1, 1);
      const p = sp(s, kk);
      const jx = rrange(rng, -o.spacing * 0.3, o.spacing * 0.3);
      const jy = rrange(rng, -o.spacing * 0.22, o.spacing * 0.22);
      const x = p.x + s.tx * jx + s.nx * jy;
      const y = p.y + s.ty * jx + s.ny * jy;
      const r = o.size * (0.62 + 0.55 * (kk * 0.5 + 0.5)) * rrange(rng, 0.68, 1.32);
      const ang = Math.atan2(s.ty, s.tx) + rrange(rng, -0.8, 0.8);
      dark.moveTo(x + Math.cos(ang) * r, y + Math.sin(ang) * r);
      dark.ellipse(x, y, r, r * 0.7, ang, 0, TAU);
      light.moveTo(x - r * 0.16 + Math.cos(ang) * r * 0.62, y - r * 0.26 + Math.sin(ang) * r * 0.62);
      light.ellipse(x - r * 0.16, y - r * 0.26, r * 0.62, r * 0.36, ang, 0, TAU);
      if (r > 1.6) {
        hi.moveTo(x - r * 0.22 + r * 0.2, y - r * 0.34);
        hi.arc(x - r * 0.22, y - r * 0.34, r * 0.2, 0, TAU);
      }
    }
  }
  ctx.fillStyle = rgba(shade(base, -0.6), alpha * 0.5);
  ctx.fill(dark);
  ctx.fillStyle = rgba(shade(base, 0.46), alpha * 0.24);
  ctx.fill(light);
  ctx.fillStyle = rgba(pal.wet, alpha * 0.26);
  ctx.fill(hi);
  // fine pores / speckle between scales
  const spkD = new Path2D(), spkL = new Path2D();
  const nSpk = Math.min(520, Math.round(total * 0.75));
  for (let i = 0; i < nSpk; i++) {
    const sm = sampleAtLen(ss, rrange(rng, total * t0, total * t1));
    const p = sp(sm, rrange(rng, -0.92, 0.95));
    const r = rrange(rng, 0.7, 1.9);
    const path = rng() < 0.6 ? spkD : spkL;
    path.moveTo(p.x + r, p.y);
    path.arc(p.x, p.y, r, 0, TAU);
  }
  ctx.fillStyle = rgba(shade(base, -0.62), 0.34 * alpha);
  ctx.fill(spkD);
  ctx.fillStyle = rgba(shade(pal.light, 0.2), 0.2 * alpha);
  ctx.fill(spkL);
}

/** Broken specular streaks + glints; call inside the clipped silhouette. */
function paintWet(
  ctx: CanvasRenderingContext2D, rng: () => number, ss: Sample[], pal: SkinPalette,
  o: { strength?: number; k0?: number; k1?: number; streaks?: number; t0?: number; t1?: number; band?: boolean },
): void {
  const st = o.strength ?? 1;
  const k0 = o.k0 ?? 0.4;
  const k1 = o.k1 ?? 0.96;
  const t0 = o.t0 ?? 0.02;
  const t1 = o.t1 ?? 0.98;
  if (o.band !== false) {
    const mid = atT(ss, 0.5);
    traceBand(ctx, ss, k0, 1.02, t0, t1);
    const pA = sp(mid, k0), pB = sp(mid, 1.02);
    const g = ctx.createLinearGradient(pA.x, pA.y, pB.x, pB.y);
    g.addColorStop(0, rgba(pal.wet, 0));
    g.addColorStop(0.6, rgba(pal.wet, 0.1 * st));
    g.addColorStop(1, rgba(pal.wet, 0.28 * st));
    ctx.fillStyle = g;
    ctx.fill();
  }
  const streaks = o.streaks ?? 9;
  for (let i = 0; i < streaks; i++) {
    const a = rrange(rng, t0 + 0.02, Math.max(t0 + 0.03, t1 - 0.16));
    const b = Math.min(t1, a + rrange(rng, 0.05, 0.18));
    const k = rrange(rng, 0.45, 0.93);
    const pts: Pt[] = [];
    const n = 6;
    for (let j = 0; j <= n; j++) {
      const s = atT(ss, lerp(a, b, j / n));
      const kk = clamp(k + Math.sin(j * 1.9 + i * 2.1) * 0.045, -0.98, 0.98);
      pts.push(sp(s, kk));
    }
    tracePts(ctx, pts, false);
    ctx.strokeStyle = rgba(pal.wet, 0.1 + 0.14 * st);
    ctx.lineWidth = rrange(rng, 2.2, 5.5);
    ctx.stroke();
    tracePts(ctx, pts.slice(1, n), false);
    ctx.strokeStyle = rgba([255, 250, 236], 0.22 + 0.26 * st);
    ctx.lineWidth = rrange(rng, 0.9, 1.8);
    ctx.stroke();
  }
  for (let i = 0; i < 12; i++) {
    const s = atT(ss, rrange(rng, t0, t1));
    const p = sp(s, rrange(rng, 0.5, 0.92));
    const r = rrange(rng, 1.1, 2.6);
    ctx.fillStyle = rgba([255, 250, 236], rrange(rng, 0.25, 0.62) * st);
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, r * 1.7, r * 0.68, -0.35, 0, TAU);
    ctx.fill();
  }
}

/** Dark contour + warm dorsal rim + cool ventral bounce. */
function paintRimAndContour(
  ctx: CanvasRenderingContext2D, ss: Sample[], pal: SkinPalette,
  o: { lw?: number; contour?: number; rim?: number; topT0?: number; topT1?: number; cool?: number } = {},
): void {
  const lw = o.lw ?? 2.2;
  const contour = o.contour ?? 0.86;
  const rim = o.rim ?? 1;
  const cool = o.cool ?? 0.9;
  pathRibbon(ctx, ss);
  ctx.strokeStyle = rgba(pal.contour, contour);
  ctx.lineWidth = lw;
  ctx.stroke();
  // warm rim light along the dorsal edge
  const top = edgePts(ss, 0.972, o.topT0 ?? 0.02, o.topT1 ?? 0.97);
  if (top.length > 2) {
    tracePts(ctx, top, false);
    ctx.strokeStyle = rgba(rimWarm(pal), 0.16 * rim);
    ctx.lineWidth = lw * 3.4;
    ctx.stroke();
    tracePts(ctx, top, false);
    ctx.strokeStyle = rgba(rimWarm(pal), 0.62 * rim);
    ctx.lineWidth = Math.max(1.1, lw * 0.72);
    ctx.stroke();
  }
  // cool bounce along the belly edge
  const bot = edgePts(ss, -0.972, o.topT0 ?? 0.05, o.topT1 ?? 0.98);
  if (bot.length > 2 && cool > 0) {
    tracePts(ctx, bot, false);
    ctx.strokeStyle = rgba(pal.rim, 0.3 * cool);
    ctx.lineWidth = Math.max(1, lw * 0.6);
    ctx.stroke();
  }
}

/** Whole-body gradient shading (soft top light + bottom shadow) clipped to the current path. */
function paintGlobalAO(ctx: CanvasRenderingContext2D, b: { x0: number; y0: number; x1: number; y1: number }, strength = 0.6): void {
  const g = ctx.createLinearGradient(0, b.y0, 0, b.y1);
  g.addColorStop(0, 'rgba(255,244,218,0.08)');
  g.addColorStop(0.36, 'rgba(10,14,13,0)');
  g.addColorStop(0.72, `rgba(8,13,13,${(0.3 * strength).toFixed(3)})`);
  g.addColorStop(1, `rgba(5,9,9,${(0.62 * strength).toFixed(3)})`);
  ctx.fillStyle = g;
  ctx.fillRect(b.x0 - 4, b.y0 - 4, b.x1 - b.x0 + 8, b.y1 - b.y0 + 8);
}

/* ---------------------------- individual details --------------------------- */

/** Soft contact shadow on the ground under the actor. */
function groundShadow(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, alpha = 0.5): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1, ry / Math.max(1, rx));
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
  g.addColorStop(0, `rgba(4,6,5,${alpha.toFixed(3)})`);
  g.addColorStop(0.5, `rgba(4,6,5,${(alpha * 0.72).toFixed(3)})`);
  g.addColorStop(0.82, `rgba(4,6,5,${(alpha * 0.26).toFixed(3)})`);
  g.addColorStop(1, 'rgba(4,6,5,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, rx, 0, TAU);
  ctx.fill();
  ctx.restore();
}

/** Curved horn claw with highlight. Direction `ang` (radians), curving toward +y for ang=0. */
function paintClaw(
  ctx: CanvasRenderingContext2D, x: number, y: number, ang: number, len: number, w: number, pal: SkinPalette,
  o: { curve?: number; alpha?: number; lw?: number } = {},
): void {
  const curve = o.curve ?? 0.28;
  const alpha = o.alpha ?? 1;
  const dx = Math.cos(ang), dy = Math.sin(ang);
  const nx = -dy, ny = dx;
  const tipX = x + dx * len;
  const tipY = y + dy * len + len * curve;
  const c1x = x + dx * len * 0.55 + nx * w * 0.8;
  const c1y = y + dy * len * 0.55 + ny * w * 0.8;
  const c2x = x + dx * len * 0.55 - nx * w * 0.45;
  const c2y = y + dy * len * 0.55 - ny * w * 0.45;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.beginPath();
  ctx.moveTo(x + nx * w, y + ny * w);
  ctx.quadraticCurveTo(c1x, c1y, tipX, tipY);
  ctx.quadraticCurveTo(c2x, c2y, x - nx * w, y - ny * w);
  ctx.closePath();
  const g = ctx.createLinearGradient(x, y, tipX, tipY);
  const base = pal.claw;
  g.addColorStop(0, rgba(shade(base, -0.15), 1));
  g.addColorStop(0.55, rgba(shade(base, 0.16), 1));
  g.addColorStop(1, rgba(shade(base, 0.52), 1));
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = rgba(pal.contour, 0.85);
  ctx.lineWidth = o.lw ?? 1.5;
  ctx.stroke();
  // highlight along the upper edge
  ctx.beginPath();
  ctx.moveTo(x + nx * w * 0.5, y + ny * w * 0.5);
  ctx.quadraticCurveTo(c1x * 0.55 + x * 0.45 + nx * w * 0.15, c1y * 0.55 + y * 0.45 + ny * w * 0.15, tipX - dx * len * 0.12, tipY - dy * len * 0.12);
  ctx.strokeStyle = rgba(mixc(pal.wet, base, 0.2), 0.55);
  ctx.lineWidth = Math.max(0.8, w * 0.34);
  ctx.stroke();
  ctx.restore();
}

/** Ivory tooth; dir=+PI/2 points down (upper jaw), -PI/2 points up (lower jaw). */
function paintTooth(
  ctx: CanvasRenderingContext2D, x: number, y: number, dir: number, len: number, w: number, pal: SkinPalette,
  bend = 0, alpha = 1, broken = false,
): void {
  const dx = Math.cos(dir), dy = Math.sin(dir);
  const nx = -dy, ny = dx;
  const L = broken ? len * 0.55 : len;
  const tipX = x + dx * L - Math.sin(dir) * bend * 0.5;
  const tipY = y + dy * L + Math.cos(dir) * bend * 0.5;
  const midX = x + dx * L * 0.55 + nx * bend;
  const midY = y + dy * L * 0.55 + ny * bend;
  const tipW = broken ? w * 0.34 : w * 0.12;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.beginPath();
  ctx.moveTo(x + nx * w * 0.5, y + ny * w * 0.5);
  ctx.quadraticCurveTo(midX + nx * w * 0.38, midY + ny * w * 0.38, tipX + nx * tipW, tipY + ny * tipW);
  ctx.quadraticCurveTo(tipX - nx * tipW, tipY - ny * tipW, midX - nx * w * 0.38, midY - ny * w * 0.38);
  ctx.quadraticCurveTo(x - dx * w * 0.2, y - dy * w * 0.2, x - nx * w * 0.5, y - ny * w * 0.5);
  ctx.closePath();
  const g = ctx.createLinearGradient(x, y, tipX, tipY);
  g.addColorStop(0, rgba(shade(pal.tooth, -0.34), 1));
  g.addColorStop(0.3, rgba(shade(pal.tooth, -0.08), 1));
  g.addColorStop(0.72, rgba(pal.tooth, 1));
  g.addColorStop(1, rgba(shade(pal.tooth, 0.3), 1));
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = rgba(shade(pal.tooth, -0.62), 0.8);
  ctx.lineWidth = 1.05;
  ctx.stroke();
  // wet highlight
  ctx.beginPath();
  ctx.moveTo(x + nx * w * 0.22 + dx * L * 0.12, y + ny * w * 0.22 + dy * L * 0.12);
  ctx.quadraticCurveTo(midX + nx * w * 0.2, midY + ny * w * 0.2, tipX - dx * L * 0.15, tipY - dy * L * 0.15);
  ctx.strokeStyle = 'rgba(255,252,238,0.6)';
  ctx.lineWidth = Math.max(0.7, w * 0.16);
  ctx.stroke();
  ctx.restore();
}

/** Reptile eye: glowing amber iris, slit pupil, eyelids, catchlights. */
function paintEye(
  ctx: CanvasRenderingContext2D, x: number, y: number, r: number,
  o: { iris?: RGB; state?: 'normal' | 'fierce' | 'pain' | 'dead'; glow?: number; slit?: boolean; look?: number; lidColor?: RGB },
): void {
  const state = o.state ?? 'normal';
  const iris = o.iris ?? [236, 170, 54];
  const look = o.look ?? 0;
  ctx.save();
  if (state === 'dead') {
    // closed, sunken lid
    ctx.beginPath();
    ctx.ellipse(x, y, r * 1.12, r * 0.92, -0.06, 0, TAU);
    ctx.fillStyle = 'rgba(26,20,14,0.9)';
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(x - r * 1.05, y + r * 0.05);
    ctx.quadraticCurveTo(x, y + r * 0.62, x + r * 1.05, y - r * 0.08);
    ctx.strokeStyle = rgba(shade(o.lidColor ?? [70, 62, 42], -0.35), 0.95);
    ctx.lineWidth = Math.max(1.4, r * 0.26);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x - r * 0.7, y - r * 0.22);
    ctx.quadraticCurveTo(x, y + r * 0.18, x + r * 0.78, y - r * 0.26);
    ctx.strokeStyle = rgba(shade(o.lidColor ?? [70, 62, 42], 0.32), 0.55);
    ctx.lineWidth = Math.max(1, r * 0.16);
    ctx.stroke();
    ctx.restore();
    return;
  }
  // warm glow halo
  const glow = o.glow ?? 0.5;
  if (glow > 0) {
    const g = ctx.createRadialGradient(x, y, r * 0.3, x, y, r * 3.4);
    g.addColorStop(0, rgba(iris, 0.5 * glow));
    g.addColorStop(0.5, rgba(iris, 0.18 * glow));
    g.addColorStop(1, rgba(iris, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r * 3.4, 0, TAU);
    ctx.fill();
  }
  // socket shadow
  ctx.beginPath();
  ctx.ellipse(x, y, r * 1.55, r * 1.36, -0.08, 0, TAU);
  ctx.fillStyle = 'rgba(14,11,8,0.82)';
  ctx.fill();
  // eyeball / iris
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(x, y, r, r * 0.96, 0, 0, TAU);
  ctx.clip();
  const ig = ctx.createRadialGradient(x + r * 0.28, y - r * 0.22, r * 0.12, x, y, r * 1.08);
  ig.addColorStop(0, rgba(shade(iris, 0.55), 1));
  ig.addColorStop(0.42, rgba(shade(iris, 0.12), 1));
  ig.addColorStop(0.82, rgba(shade(iris, -0.22), 1));
  ig.addColorStop(1, rgba(shade(iris, -0.62), 1));
  ctx.fillStyle = ig;
  ctx.fillRect(x - r * 1.2, y - r * 1.2, r * 2.4, r * 2.4);
  // iris striations
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * TAU + 0.2;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * r * 0.38, y + Math.sin(a) * r * 0.38);
    ctx.lineTo(x + Math.cos(a) * r * (0.72 + 0.16 * (i % 3)), y + Math.sin(a) * r * (0.72 + 0.16 * (i % 3)));
    ctx.strokeStyle = rgba(shade(iris, i % 2 ? 0.45 : -0.42), 0.4);
    ctx.lineWidth = Math.max(0.6, r * 0.075);
    ctx.stroke();
  }
  // pupil
  const px = x + look * r * 0.22;
  if (o.slit !== false) {
    ctx.beginPath();
    ctx.ellipse(px, y, r * (state === 'fierce' ? 0.2 : 0.24), r * 0.74, 0, 0, TAU);
    ctx.fillStyle = 'rgba(8,6,5,0.97)';
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(px, y, r * 0.34, r * 0.82, 0, 0, TAU);
    ctx.strokeStyle = rgba(shade(iris, -0.7), 0.55);
    ctx.lineWidth = Math.max(0.7, r * 0.12);
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.arc(px, y, r * 0.42, 0, TAU);
    ctx.fillStyle = 'rgba(8,6,5,0.97)';
    ctx.fill();
  }
  // lower iris glow bounce
  const bg = ctx.createLinearGradient(x, y + r * 0.1, x, y + r);
  bg.addColorStop(0, rgba(shade(iris, 0.5), 0));
  bg.addColorStop(1, rgba(shade(iris, 0.6), 0.5));
  ctx.fillStyle = bg;
  ctx.fillRect(x - r, y, r * 2, r);
  ctx.restore();
  // eyelid rim (upper)
  const lidDrop = state === 'pain' ? 0.62 : state === 'fierce' ? 0.42 : 0.3;
  ctx.beginPath();
  ctx.ellipse(x, y - r * 0.04, r * 1.02, r * 1.02, 0, PI * 1.06, PI * 1.94);
  ctx.strokeStyle = 'rgba(16,12,8,0.96)';
  ctx.lineWidth = Math.max(1.4, r * 0.28);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x - r * 0.98, y - r * (0.35 + lidDrop * 0.28));
  ctx.quadraticCurveTo(x, y - r * (1.12 + lidDrop * 0.1), x + r * 1.0, y - r * (0.42 + lidDrop * 0.25));
  ctx.strokeStyle = rgba(o.lidColor ?? [84, 74, 48], 0.96);
  ctx.lineWidth = Math.max(1.2, r * 0.3);
  ctx.stroke();
  // lower lid line
  ctx.beginPath();
  ctx.moveTo(x - r * 0.9, y + r * 0.56);
  ctx.quadraticCurveTo(x, y + r * 1.1, x + r * 0.94, y + r * 0.48);
  ctx.strokeStyle = 'rgba(16,12,8,0.75)';
  ctx.lineWidth = Math.max(1, r * 0.2);
  ctx.stroke();
  // catchlights
  ctx.beginPath();
  ctx.ellipse(x - r * 0.3, y - r * 0.36, r * 0.24, r * 0.18, -0.5, 0, TAU);
  ctx.fillStyle = 'rgba(255,252,240,0.94)';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(x + r * 0.34, y + r * 0.28, r * 0.1, 0, TAU);
  ctx.fillStyle = 'rgba(255,240,206,0.66)';
  ctx.fill();
  ctx.restore();
}

/** Old healed scar (pale, slightly raised with stitch ticks). */
function paintScar(ctx: CanvasRenderingContext2D, x: number, y: number, ang: number, len: number, rng: () => number, pal: SkinPalette, alpha = 0.62): void {
  const dx = Math.cos(ang), dy = Math.sin(ang);
  const nx = -dy, ny = dx;
  const pts: Pt[] = [];
  for (let i = 0; i <= 5; i++) {
    const t = i / 5 - 0.5;
    pts.push({ x: x + dx * len * t + nx * Math.sin(t * 5.1) * len * 0.035, y: y + dy * len * t + ny * Math.sin(t * 5.1) * len * 0.035 });
  }
  // inflamed/dark halo
  tracePts(ctx, pts, false);
  ctx.strokeStyle = rgba([72, 42, 30], 0.5 * alpha);
  ctx.lineWidth = 4.2;
  ctx.stroke();
  // pale scar tissue
  tracePts(ctx, pts, false);
  ctx.strokeStyle = rgba(mixc(pal.belly, [232, 196, 174], 0.55), alpha);
  ctx.lineWidth = 2.2;
  ctx.stroke();
  tracePts(ctx, pts, false);
  ctx.strokeStyle = rgba([255, 232, 212], 0.42 * alpha);
  ctx.lineWidth = 0.9;
  ctx.stroke();
  // stitch marks
  const n = Math.max(2, Math.round(len / 12));
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n - 0.5;
    const cx = x + dx * len * t;
    const cy = y + dy * len * t;
    const w = rrange(rng, 3.5, 7);
    ctx.beginPath();
    ctx.moveTo(cx - nx * w, cy - ny * w);
    ctx.lineTo(cx + nx * w, cy + ny * w);
    ctx.strokeStyle = rgba([90, 58, 42], 0.45 * alpha);
    ctx.lineWidth = 1.3;
    ctx.stroke();
  }
}

/** Restrained open wound with torn skin, wet blood, and streaks. */
function paintWound(
  ctx: CanvasRenderingContext2D, x: number, y: number, ang: number, len: number, rng: () => number, pal: SkinPalette,
  o: { severity?: number; streakDir?: number; streakLen?: number; lw?: number } = {},
): void {
  const sev = o.severity ?? 1;
  const dx = Math.cos(ang), dy = Math.sin(ang);
  const nx = -dy, ny = dx;
  const strokeLen = o.streakLen ?? 36 * sev;
  const dir = o.streakDir ?? 1;
  // blood streaks running down (gravity)
  for (let i = 0; i < 4; i++) {
    const t = rrange(rng, -0.36, 0.36);
    const x0 = x + dx * len * t;
    const y0 = y + dy * len * t;
    const sl = strokeLen * rrange(rng, 0.45, 1.15);
    const lx = x0 + rrange(rng, -5, 6);
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.quadraticCurveTo(x0 + rrange(rng, -4, 5), y0 + sl * 0.5, x0 + rrange(rng, -7, 8), y0 + sl * dir);
    ctx.strokeStyle = rgba([112, 18, 18], rrange(rng, 0.36, 0.66) * sev);
    ctx.lineWidth = rrange(rng, 1.4, 4.2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(lx, y0 + sl * dir + rrange(rng, 0, 5), rrange(rng, 1.1, 2.6), 0, TAU);
    ctx.fillStyle = rgba([96, 14, 16], 0.62 * sev);
    ctx.fill();
  }
  // torn dark gash
  const n = 6;
  const upper: Pt[] = [], lower: Pt[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const px = x + dx * len * (t - 0.5);
    const py = y + dy * len * (t - 0.5);
    const w = Math.sin(t * PI) * (4.2 + 2.6 * sev) * rrange(rng, 0.65, 1.2);
    upper.push({ x: px + nx * w, y: py + ny * w });
    lower.push({ x: px - nx * w, y: py - ny * w });
  }
  // raw rim (pink/red flesh)
  ctx.beginPath();
  for (let i = 0; i <= n; i++) { if (i === 0) ctx.moveTo(upper[i].x, upper[i].y); else ctx.lineTo(upper[i].x, upper[i].y); }
  for (let i = n; i >= 0; i--) ctx.lineTo(lower[i].x, lower[i].y);
  ctx.closePath();
  ctx.fillStyle = rgba([150, 42, 36], 0.9 * sev);
  ctx.fill();
  ctx.strokeStyle = rgba([78, 16, 16], 0.9);
  ctx.lineWidth = 1.2;
  ctx.stroke();
  // dark inner cavity
  ctx.beginPath();
  for (let i = 1; i < n; i++) {
    const t = i / n;
    const px = x + dx * len * (t - 0.5);
    const py = y + dy * len * (t - 0.5);
    const w = Math.sin(t * PI) * (2.1 + 1.4 * sev);
    if (i === 1) ctx.moveTo(px + nx * w, py + ny * w);
    else ctx.lineTo(px + nx * w, py + ny * w);
    ctx.lineTo(px - nx * w * 0.8, py - ny * w * 0.8);
  }
  ctx.closePath();
  ctx.fillStyle = 'rgba(48,8,10,0.92)';
  ctx.fill();
  // wet blood glint
  for (let i = 0; i < 4; i++) {
    const t = rrange(rng, 0.2, 0.8);
    const px = x + dx * len * (t - 0.5) + nx * rrange(rng, -2, 2);
    const py = y + dy * len * (t - 0.5) + ny * rrange(rng, -2, 2);
    ctx.beginPath();
    ctx.ellipse(px, py, rrange(rng, 1.2, 2.8), rrange(rng, 0.6, 1.2), ang, 0, TAU);
    ctx.fillStyle = `rgba(236,86,70,${rrange(rng, 0.38, 0.72) * sev})`;
    ctx.fill();
  }
  // torn skin fringe along upper edge
  for (let i = 0; i < 5; i++) {
    const t = rrange(rng, 0.12, 0.88);
    const px = x + dx * len * (t - 0.5) + nx * (3.5 + 2 * sev);
    const py = y + dy * len * (t - 0.5) + ny * (3.5 + 2 * sev);
    ctx.beginPath();
    ctx.moveTo(px - dx * 3, py - dy * 3);
    ctx.lineTo(px + nx * rrange(rng, 2, 5), py + ny * rrange(rng, 2, 5));
    ctx.lineTo(px + dx * 3, py + dy * 3);
    ctx.strokeStyle = rgba(mixc(pal.belly, [220, 140, 120], 0.4), 0.68);
    ctx.lineWidth = 1.4;
    ctx.stroke();
  }
}

/** Restrained dark blood pool on the ground. */
function bloodPool(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, rng: () => number, alpha = 0.72): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1, ry / Math.max(1, rx));
  // irregular pool
  const pts: Pt[] = [];
  const n = 14;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU;
    const r = 1 + 0.16 * Math.sin(a * 3 + 0.7) + rng() * 0.12;
    pts.push({ x: Math.cos(a) * rx * r, y: Math.sin(a) * rx * r });
  }
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) {
    const p = pts[i], q = pts[(i + 1) % pts.length];
    ctx.quadraticCurveTo(p.x, p.y, (p.x + q.x) / 2, (p.y + q.y) / 2);
  }
  ctx.closePath();
  const g = ctx.createRadialGradient(-rx * 0.2, -rx * 0.15, rx * 0.05, 0, 0, rx * 1.1);
  g.addColorStop(0, `rgba(104,14,16,${alpha})`);
  g.addColorStop(0.55, `rgba(68,9,12,${alpha})`);
  g.addColorStop(0.88, `rgba(38,6,8,${(alpha * 0.85).toFixed(3)})`);
  g.addColorStop(1, 'rgba(30,5,7,0)');
  ctx.fillStyle = g;
  ctx.fill();
  // glossy highlight
  ctx.beginPath();
  ctx.ellipse(-rx * 0.28, -rx * 0.32, rx * 0.34, rx * 0.12, -0.3, 0, TAU);
  ctx.fillStyle = `rgba(226,104,86,${0.28 * alpha})`;
  ctx.fill();
  ctx.restore();
}

/** Small dust / rain-mist puff (used sparingly for motion and impacts). */
function dustPuff(ctx: CanvasRenderingContext2D, rng: () => number, x: number, y: number, r: number, alpha = 0.3, color: RGB = [150, 138, 112]): void {
  for (let i = 0; i < 5; i++) {
    const dx = rrange(rng, -r * 0.6, r * 0.6);
    const dy = rrange(rng, -r * 0.35, r * 0.2);
    const rr = r * rrange(rng, 0.4, 0.95);
    const g = ctx.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, rr);
    g.addColorStop(0, rgba(color, alpha * rrange(rng, 0.5, 1)));
    g.addColorStop(0.6, rgba(color, alpha * 0.4));
    g.addColorStop(1, rgba(color, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x + dx, y + dy, rr, 0, TAU);
    ctx.fill();
  }
}

/* ============================================================================
 * 4. Shared limb / foot / arm painting
 * ========================================================================== */

function dimPalette(p: SkinPalette, amt: number): SkinPalette {
  return {
    base: dimc(p.base, amt), dark: dimc(p.dark, amt + 0.14), light: dimc(p.light, amt),
    belly: dimc(p.belly, amt + 0.06), stripe: dimc(p.stripe, amt), accent: dimc(p.accent, amt * 0.45),
    claw: dimc(p.claw, amt), mouth: dimc(p.mouth, amt), tongue: dimc(p.tongue, amt),
    tooth: dimc(p.tooth, amt), wet: dimc(p.wet, amt * 0.62), rim: dimc(p.rim, amt * 0.5), contour: p.contour,
  };
}

function fillBlob(ctx: CanvasRenderingContext2D, ctrl: Pt[], fill: string | CanvasGradient, contour?: { color: string; lw: number }, steps = 8): void {
  traceSmooth(ctx, ctrl, true, steps);
  ctx.fillStyle = fill;
  ctx.fill();
  if (contour) {
    ctx.strokeStyle = contour.color;
    ctx.lineWidth = contour.lw;
    ctx.stroke();
  }
}

function strokeOpen(ctx: CanvasRenderingContext2D, ctrl: Pt[], color: string, lw: number, steps = 8): void {
  traceSmooth(ctx, ctrl, false, steps);
  ctx.strokeStyle = color;
  ctx.lineWidth = lw;
  ctx.stroke();
}

/** Paint a limb ribbon (thigh / shin / arm) with volume, scales, wet edges and contour. */
function paintLimbSkin(
  ctx: CanvasRenderingContext2D, ss: Sample[], pal: SkinPalette,
  o: {
    rng: () => number; lw: number; scaleSpacing: number; scaleSize: number; scaleAlpha?: number;
    wet?: number; mottle?: number; aoRoot?: number; aoTip?: number;
    bands?: { color: RGB; count: number; alpha: number; reach?: number; width?: number };
    rim?: number; contour?: number; highlight?: number;
    rootBlend?: boolean;
  },
): void {
  const { rng } = o;
  const mid = atT(ss, 0.48);
  const p0 = sp(mid, -1), p1 = sp(mid, 1);
  const g = ctx.createLinearGradient(p0.x, p0.y, p1.x, p1.y);
  g.addColorStop(0, rgba(shade(pal.dark, -0.28), 1));
  g.addColorStop(0.28, rgba(shade(pal.dark, -0.02), 1));
  g.addColorStop(0.55, rgba(shade(pal.base, -0.06), 1));
  g.addColorStop(0.8, rgba(pal.base, 1));
  g.addColorStop(0.95, rgba(shade(pal.light, 0.04), 1));
  g.addColorStop(1, rgba(shade(pal.light, 0.16), 1));
  pathRibbon(ctx, ss);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.save();
  pathRibbon(ctx, ss);
  ctx.clip();
  // cylindrical sheen + muscle highlight
  const hp = sp(atT(ss, 0.38), 0.48);
  const hr = (ss[ss.length - 1].len || 60) * 0.45;
  const hg = ctx.createRadialGradient(hp.x, hp.y, 0, hp.x, hp.y, hr);
  hg.addColorStop(0, rgba(pal.light, 0.24 * (o.highlight ?? 1)));
  hg.addColorStop(0.55, rgba(pal.light, 0.08 * (o.highlight ?? 1)));
  hg.addColorStop(1, rgba(pal.light, 0));
  ctx.fillStyle = hg;
  ctx.fillRect(hp.x - hr, hp.y - hr, hr * 2, hr * 2);
  // root / tip ambient occlusion
  const a0 = o.rootBlend ? 0.12 : (o.aoRoot ?? 0.36);
  const a1 = o.aoTip ?? 0.3;
  const s0 = ss[0], s1 = ss[ss.length - 1];
  const ag = ctx.createLinearGradient(s0.x, s0.y, s1.x, s1.y);
  ag.addColorStop(0, `rgba(7,8,7,${a0})`);
  ag.addColorStop(0.14, `rgba(7,8,7,${a0 * 0.5})`);
  ag.addColorStop(0.3, 'rgba(7,8,7,0)');
  ag.addColorStop(0.72, 'rgba(7,8,7,0)');
  ag.addColorStop(1, `rgba(7,8,7,${a1})`);
  ctx.fillStyle = ag;
  ctx.fillRect(0, 0, 2000, 2000);
  // mottling
  if (o.mottle) {
    for (let i = 0; i < o.mottle; i++) {
      const s = atT(ss, rrange(rng, 0.05, 0.95));
      const p = sp(s, rrange(rng, -0.6, 0.85));
      const r = rrange(rng, 5, 14);
      const c = rng() < 0.55 ? pal.stripe : pal.light;
      const a = rrange(rng, 0.05, 0.16);
      const gg = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
      gg.addColorStop(0, rgba(c, a)); gg.addColorStop(1, rgba(c, 0));
      ctx.fillStyle = gg; ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, TAU); ctx.fill();
    }
  }
  // bands (stripes wrap around limbs)
  if (o.bands) {
    const b = o.bands;
    for (let i = 0; i < b.count; i++) {
      const t = 0.14 + (i + 0.5) / b.count * 0.72 + rrange(rng, -0.03, 0.03);
      const s = atT(ss, t);
      const w = b.width ?? 10;
      const reach = b.reach ?? 0.15;
      ctx.beginPath();
      const N = 6;
      for (let j = 0; j <= N; j++) {
        const k = lerp(1.05, reach, j / N);
        const p = sp(s, k);
        const sh = (j / N) * (j / N) * w * 0.7;
        const x = p.x - s.tx * sh + s.tx * w * 0.5, y = p.y - s.ty * sh + s.ty * w * 0.5;
        if (j === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      for (let j = N; j >= 0; j--) {
        const k = lerp(1.05, reach, j / N);
        const p = sp(s, k);
        const sh = (j / N) * (j / N) * w * 0.7;
        ctx.lineTo(p.x - s.tx * sh - s.tx * w * 0.5, p.y - s.ty * sh - s.ty * w * 0.5);
      }
      ctx.closePath();
      ctx.fillStyle = rgba(b.color, b.alpha * rrange(rng, 0.8, 1.15));
      ctx.fill();
    }
  }
  // scales
  if (o.scaleSpacing > 0) {
    paintScales(ctx, rng, ss, pal, { spacing: o.scaleSpacing, size: o.scaleSize, alpha: o.scaleAlpha ?? 0.58, kMin: -0.8, kMax: 0.92, rowStep: 0.32 });
  }
  // wet sheen & glints
  if ((o.wet ?? 0) > 0) {
    paintWet(ctx, rng, ss, pal, { strength: (o.wet ?? 1) * 0.72, k0: 0.35, k1: 1.0, streaks: 4, band: true });
  }
  ctx.restore();
  if (o.rootBlend) {
    // open contour at the root: the thigh melts into the flank instead of reading as a saddlebag
    const i0 = Math.floor(ss.length * 0.2);
    ctx.beginPath();
    for (let i = i0; i < ss.length; i++) { const p = sp(ss[i], 1); if (i === i0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y); }
    for (let i = ss.length - 1; i >= i0; i--) { const p = sp(ss[i], -1); ctx.lineTo(p.x, p.y); }
    ctx.strokeStyle = rgba(pal.contour, o.contour ?? 0.9);
    ctx.lineWidth = o.lw;
    ctx.stroke();
    const rim = o.rim ?? 0.9;
    const top = edgePts(ss, 0.972, 0.2, 0.98);
    tracePts(ctx, top, false);
    ctx.strokeStyle = rgba(rimWarm(pal), 0.18 * rim);
    ctx.lineWidth = o.lw * 3.2;
    ctx.stroke();
    tracePts(ctx, top, false);
    ctx.strokeStyle = rgba(rimWarm(pal), 0.66 * rim);
    ctx.lineWidth = Math.max(1.1, o.lw * 0.7);
    ctx.stroke();
    const bot = edgePts(ss, -0.972, 0.24, 0.98);
    tracePts(ctx, bot, false);
    ctx.strokeStyle = rgba(pal.rim, 0.28);
    ctx.lineWidth = Math.max(1, o.lw * 0.58);
    ctx.stroke();
  } else {
    paintRimAndContour(ctx, ss, pal, { lw: o.lw, rim: o.rim ?? 0.85, contour: o.contour ?? 0.86, cool: 0.9 });
  }
}

/* ============================================================================
 * 5. Theropod rig (T-Rex, raptor, dilophosaurus, gallimimus)
 * ========================================================================== */

type EyeState = 'normal' | 'fierce' | 'pain' | 'dead';

interface LegChain { hip: Pt; knee: Pt; ankle: Pt; foot: Pt }

interface DinoPose {
  dx?: number; dy?: number; pitch?: number;
  neck?: number; head?: number; headDx?: number; headDy?: number;
  jaw?: number; tail?: number; tailCurl?: number;
  nearFoot?: [number, number]; farFoot?: [number, number];
  nearToe?: number; farToe?: number;
  nearMeta?: number; farMeta?: number;
  arm?: number;
  eye?: EyeState;
  wound?: number;
  frill?: number;
  spit?: number;
  spineOverride?: Array<[number, number]>;
  legNearOverride?: LegChain;
  legFarOverride?: LegChain;
  shadow?: { x: number; y: number; rx: number; ry: number; alpha: number };
  blood?: Array<{ x: number; y: number; rx: number; ry: number; a?: number }>;
  dust?: Array<{ x: number; y: number; r: number; a?: number }>;
  headScale?: number;
  toeCurl?: number;
}

interface HeadCtx {
  ctx: CanvasRenderingContext2D;
  rng: () => number;
  pal: SkinPalette;
  jaw: number;
  eye: EyeState;
  wound: number;
  frame: number;
  pose: DinoPose;
  W: number;
  H: number;
}

interface TheropodSpec {
  W: number; H: number; groundY: number;
  spine: Array<[number, number, number, number]>;
  tailRootIdx: number;
  neckStartIdx: number;
  hipPivot: [number, number];
  hipNear: [number, number, number, number];
  hipFar: [number, number, number, number];
  armRoot: [number, number, number, number];
  leg: { thigh: number; shin: number; meta: number; metaLean: number };
  thighW: [number, number, number];
  shinW: [number, number, number];
  metaW: [number, number, number];
  foot: { toeLen: number; toeW: number; clawLen: number; angles: [number, number, number]; lenMul: [number, number, number]; ys: [number, number, number]; sickle?: boolean };
  arm: { upper: number; fore: number; w: number; clawLen: number; fingers: number };
  pal: SkinPalette;
  farDim: number;
  contourLw: number;
  skin: {
    scaleSpacing: number; scaleSize: number; scaleAlpha?: number; mottle: number; wet: number;
    bands?: { count: number; alpha: number; reach: number; width: number; lean?: number; color?: RGB };
  };
  headScale: number;
  head: (ctx: CanvasRenderingContext2D, h: HeadCtx) => void;
  behindHead?: (ctx: CanvasRenderingContext2D, env: { samples: Sample[]; rng: () => number; pal: SkinPalette; head: { x: number; y: number; rot: number }; pose: DinoPose; W: number; H: number }) => void;
  spineExtras?: (ctx: CanvasRenderingContext2D, env: { samples: Sample[]; rng: () => number; pal: SkinPalette }) => void;
  afterBody?: (ctx: CanvasRenderingContext2D, env: { samples: Sample[]; rng: () => number; pal: SkinPalette; pose: DinoPose }) => void;
  scars?: Array<{ t: number; k: number; len: number; ang: number; alpha?: number }>;
  woundSpots?: Array<{ t: number; k: number; len: number; ang: number; sev?: number }>;
  shadow: { x: number; y: number; rx: number; ry: number; alpha: number };
}

function rotPt(p: { x: number; y: number }, o: Pt, a: number): void {
  const c = Math.cos(a), s = Math.sin(a);
  const x = p.x - o.x, y = p.y - o.y;
  p.x = o.x + x * c - y * s;
  p.y = o.y + x * s + y * c;
}

/** 2-bone IK returning the knee/elbow; bend=+1 puts the joint toward +x/forward. */
function ik2(root: Pt, target: Pt, l1: number, l2: number, bend: 1 | -1): [Pt, Pt] {
  let dx = target.x - root.x, dy = target.y - root.y;
  let d = Math.hypot(dx, dy) || 0.001;
  const maxD = l1 + l2 - 1.5;
  if (d > maxD) {
    const k = maxD / d;
    dx *= k; dy *= k; d = maxD;
  }
  const minD = Math.abs(l1 - l2) + 2;
  if (d < minD) {
    const k = minD / Math.max(0.001, d);
    dx *= k; dy *= k; d = minD;
  }
  const base = Math.atan2(dy, dx);
  const cosA = clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1);
  const A = Math.acos(cosA);
  const ang = bend > 0 ? base - A : base + A;
  return [{ x: root.x + Math.cos(ang) * l1, y: root.y + Math.sin(ang) * l1 }, { x: root.x + dx, y: root.y + dy }];
}

function midBulge(a: Pt, b: Pt, bulge: number): Pt {
  const dx = b.x - a.x, dy = b.y - a.y;
  const m = Math.hypot(dx, dy) || 1;
  return { x: (a.x + b.x) / 2 + (dy / m) * bulge, y: (a.y + b.y) / 2 + (-dx / m) * bulge };
}

/** Draw a theropod leg as one continuous muscular ribbon (thigh -> shin -> metatarsus) + foot. */
function drawTheropodLeg(
  ctx: CanvasRenderingContext2D, spec: TheropodSpec, leg: LegChain, near: boolean, rng: () => number,
): void {
  const pal = near ? spec.pal : dimPalette(spec.pal, spec.farDim);
  const lw = near ? spec.contourLw : Math.max(1.4, spec.contourLw * 0.82);
  const sc = near ? 1 : 0.9;
  const { hip, knee, ankle, foot } = leg;
  const kToH = { x: hip.x - knee.x, y: hip.y - knee.y };
  const kToA = { x: ankle.x - knee.x, y: ankle.y - knee.y };
  const aToK = { x: knee.x - ankle.x, y: knee.y - ankle.y };
  const aToF = { x: foot.x - ankle.x, y: foot.y - ankle.y };
  const norm = (v: Pt, l: number): Pt => { const m = Math.hypot(v.x, v.y) || 1; return { x: (v.x / m) * l, y: (v.y / m) * l }; };
  const thMid = midBulge(hip, knee, near ? 11 : 8);
  const shMid = midBulge(knee, ankle, near ? -8 : -6);
  const meMid = midBulge(ankle, foot, near ? 3 : 2);
  const k1 = norm(kToH, 9);
  const k2 = norm(kToA, 12);
  const a1 = norm(aToK, 8);
  const a2 = norm(aToF, 6);
  const rootUp = norm(kToH, 1);
  const ctrl: RibbonCtrl[] = [
    { x: hip.x + rootUp.x * 26 * sc - 4, y: hip.y + rootUp.y * 26 * sc - 6, top: 8 * sc, bot: 10 * sc },
    { x: hip.x + rootUp.x * 12 * sc, y: hip.y + rootUp.y * 12 * sc, top: spec.thighW[0] * sc * 0.9, bot: spec.thighW[0] * sc * 1.0 },
    { x: hip.x + rootUp.x * 2 * sc, y: hip.y + rootUp.y * 2 * sc, top: spec.thighW[0] * sc, bot: spec.thighW[0] * sc * 1.08 },
    { x: thMid.x, y: thMid.y, top: spec.thighW[1] * sc, bot: spec.thighW[1] * sc * 1.14 },
    { x: knee.x + k1.x, y: knee.y + k1.y, top: spec.thighW[2] * sc * 1.08, bot: spec.thighW[2] * sc * 1.12 },
    { x: knee.x, y: knee.y, top: spec.thighW[2] * sc, bot: spec.thighW[2] * sc * 1.02 },
    { x: knee.x + k2.x, y: knee.y + k2.y, top: spec.shinW[0] * sc, bot: spec.shinW[0] * sc * 1.1 },
    { x: shMid.x, y: shMid.y, top: spec.shinW[1] * sc, bot: spec.shinW[1] * sc * 1.14 },
    { x: ankle.x + a1.x, y: ankle.y + a1.y, top: spec.shinW[2] * sc * 1.12, bot: spec.shinW[2] * sc * 1.08 },
    { x: ankle.x, y: ankle.y, top: spec.metaW[0] * sc, bot: spec.metaW[0] * sc * 1.06 },
    { x: meMid.x, y: meMid.y, top: spec.metaW[1] * sc, bot: spec.metaW[1] * sc * 1.08 },
    { x: foot.x - a2.x, y: foot.y - a2.y, top: spec.metaW[2] * sc, bot: spec.metaW[2] * sc * 1.05 },
    { x: foot.x, y: foot.y, top: spec.metaW[2] * sc * 1.02, bot: spec.metaW[2] * sc },
  ];
  const ss = buildRibbon(ctrl, 7);
  paintLimbSkin(ctx, ss, pal, {
    rng, lw, scaleSpacing: spec.skin.scaleSpacing * 0.82, scaleSize: spec.skin.scaleSize * 0.98,
    wet: spec.skin.wet * 0.95, mottle: near ? 9 : 4, aoRoot: 0.4, aoTip: 0.2, highlight: 1.05, rootBlend: near,
    bands: spec.skin.bands ? { color: spec.skin.bands.color ?? pal.stripe, count: 2, alpha: spec.skin.bands.alpha * 0.5, width: spec.skin.bands.width * 0.6 } : undefined,
  });

  // knee cap highlight + crease, ankle tendon highlight
  ctx.save();
  const kp = { x: knee.x - 3 * sc, y: knee.y - 5 * sc };
  const kg = ctx.createRadialGradient(kp.x, kp.y, 0, kp.x, kp.y, 22 * sc);
  kg.addColorStop(0, rgba(rimWarm(pal), 0.28));
  kg.addColorStop(1, rgba(rimWarm(pal), 0));
  ctx.fillStyle = kg;
  ctx.beginPath(); ctx.arc(kp.x, kp.y, 22 * sc, 0, TAU); ctx.fill();
  // tendon / skin creases across the knee and ankle
  for (const [cx, cy, a, len] of [[knee.x, knee.y, 0.6, 18 * sc], [ankle.x, ankle.y, 0.5, 12 * sc]] as Array<[number, number, number, number]>) {
    const dx = Math.cos(a) * len, dy = Math.sin(a) * len;
    ctx.beginPath();
    ctx.moveTo(cx - dx, cy - dy);
    ctx.quadraticCurveTo(cx + 2 * sc, cy + 1 * sc, cx + dx, cy + dy);
    ctx.strokeStyle = rgba(pal.contour, 0.42);
    ctx.lineWidth = 1.8 * sc;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx - dx * 0.8, cy - dy * 0.8 + 2);
    ctx.quadraticCurveTo(cx + 2 * sc, cy + 3 * sc, cx + dx * 0.8, cy + dy * 0.8 + 1);
    ctx.strokeStyle = rgba(rimWarm(pal), 0.22);
    ctx.lineWidth = 1.4 * sc;
    ctx.stroke();
  }
  ctx.restore();

  // --- foot ---
  const f = spec.foot;
  const ground = spec.groundY;
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(foot.x - 2, foot.y + 1, spec.metaW[2] * 1.36 * sc, spec.metaW[2] * 0.9 * sc, 0.05, 0, TAU);
  const pg = ctx.createLinearGradient(foot.x - 20, foot.y - 14, foot.x + 6, foot.y + 16);
  pg.addColorStop(0, rgba(shade(pal.base, -0.08), 1));
  pg.addColorStop(0.55, rgba(shade(pal.base, -0.36), 1));
  pg.addColorStop(1, rgba(shade(pal.dark, 0.04), 1));
  ctx.fillStyle = pg;
  ctx.fill();
  ctx.strokeStyle = rgba(pal.contour, 0.9);
  ctx.lineWidth = lw * 0.78;
  ctx.stroke();
  ctx.restore();

  const order = [0, 1, 2]; // far toe -> middle -> near toe
  for (const idx of order) {
    const ang = f.angles[idx];
    const len = f.toeLen * f.lenMul[idx] * sc;
    const dy = f.ys[idx] * sc;
    const tip = { x: foot.x + Math.cos(ang) * len, y: Math.min(ground + 2.5, foot.y + dy + Math.sin(ang) * len * 0.34) };
    const mid2 = { x: (foot.x + tip.x) / 2 + 2, y: (foot.y + tip.y) / 2 + (idx === 2 ? 5 : 1) * sc };
    const toePal = idx === 0 ? dimPalette(pal, 0.24) : pal;
    const toeCtrl: RibbonCtrl[] = [
      { x: foot.x, y: foot.y, top: f.toeW * 0.98 * sc, bot: f.toeW * 0.98 * sc },
      { x: mid2.x, y: mid2.y, top: f.toeW * 1.08 * sc, bot: f.toeW * 0.96 * sc },
      { x: tip.x, y: tip.y, top: f.toeW * 0.54 * sc, bot: f.toeW * 0.58 * sc },
    ];
    const tSS = buildRibbon(toeCtrl, 8);
    paintLimbSkin(ctx, tSS, toePal, {
      rng, lw: lw * 0.76, scaleSpacing: spec.skin.scaleSpacing * 0.55, scaleSize: spec.skin.scaleSize * 0.74,
      wet: 0.72, mottle: 0, aoRoot: 0.24, aoTip: 0.1, highlight: 0.85, bands: undefined,
    });
    // knuckle bump + tendon line
    ctx.beginPath();
    ctx.ellipse(mid2.x, mid2.y - 2 * sc, f.toeW * 0.68 * sc, f.toeW * 0.46 * sc, 0, 0, TAU);
    ctx.fillStyle = rgba(shade(pal.light, 0.08), 0.26);
    ctx.fill();
    strokeOpen(ctx, [{ x: foot.x + 4, y: foot.y - 3 }, { x: mid2.x, y: mid2.y - 4 }, { x: tip.x - 4, y: tip.y - 2 }], rgba(rimWarm(pal), 0.36), 1.6 * sc);
    // claw
    paintClaw(ctx, tip.x - Math.cos(ang) * 3, tip.y - 2.5 * sc, ang + 0.12, f.clawLen * sc, f.toeW * 0.46 * sc, toePal, { curve: 0.38, lw: 1.4 });
  }
  // raptor sickle claw on the inner toe (raised, iconic)
  if (f.sickle && near) {
    const sx = foot.x + 14 * sc, sy = foot.y - 9 * sc;
    paintClaw(ctx, sx, sy, -0.86, 25 * sc, 6.5 * sc, pal, { curve: 0.52, lw: 1.45 });
  }
}

/** Small forelimb with clawed fingers. `raise` 0 = tucked/folded, 1 = raised forward. */
function drawTheropodArm(
  ctx: CanvasRenderingContext2D, spec: TheropodSpec, root: Pt, raise: number, rng: () => number,
): void {
  const pal = spec.pal;
  const a = spec.arm;
  const r = clamp(raise, 0, 1);
  const lw = Math.max(1.3, spec.contourLw * 0.72);
  const shoulder = { x: root.x, y: root.y };
  const a1 = 1.08 - r * 1.0;
  const elbow = { x: shoulder.x + Math.cos(a1) * a.upper, y: shoulder.y + Math.sin(a1) * a.upper };
  const a2 = 0.46 - r * 1.0;
  const wrist = { x: elbow.x + Math.cos(a2) * a.fore, y: elbow.y + Math.sin(a2) * a.fore };
  const upMid = midBulge(shoulder, elbow, 3);
  const foMid = midBulge(elbow, wrist, -2.5);
  const armCtrl: RibbonCtrl[] = [
    { x: shoulder.x - 2, y: shoulder.y, top: a.w * 1.14, bot: a.w * 1.2 },
    { x: upMid.x, y: upMid.y, top: a.w * 1.2, bot: a.w * 1.26 },
    { x: elbow.x, y: elbow.y, top: a.w * 0.94, bot: a.w * 0.98 },
    { x: foMid.x, y: foMid.y, top: a.w * 0.8, bot: a.w * 0.84 },
    { x: wrist.x, y: wrist.y, top: a.w * 0.56, bot: a.w * 0.6 },
  ];
  const armSS = buildRibbon(armCtrl, 8);
  paintLimbSkin(ctx, armSS, pal, { rng, lw, scaleSpacing: 4.6, scaleSize: 2.3, wet: 0.75, mottle: 2, aoRoot: 0.64, aoTip: 0.1, highlight: 0.9 });
  // fingers + claws
  for (let i = 0; i < a.fingers; i++) {
    const fa = a2 + 0.26 + (i - (a.fingers - 1) / 2) * 0.42 - r * 0.18;
    const fl = 13 + i * 1.4;
    const tip = { x: wrist.x + Math.cos(fa) * fl, y: wrist.y + Math.sin(fa) * fl };
    const fSS = buildRibbon([
      { x: wrist.x, y: wrist.y, top: a.w * 0.48, bot: a.w * 0.5 },
      { x: (wrist.x + tip.x) / 2, y: (wrist.y + tip.y) / 2, top: a.w * 0.42, bot: a.w * 0.42 },
      { x: tip.x, y: tip.y, top: a.w * 0.3, bot: a.w * 0.3 },
    ], 6);
    paintLimbSkin(ctx, fSS, pal, { rng, lw: lw * 0.82, scaleSpacing: 0, scaleSize: 0, wet: 0.45, mottle: 0, aoRoot: 0, aoTip: 0, highlight: 0.6 });
    paintClaw(ctx, tip.x, tip.y, fa + 0.16, a.clawLen * (i === 0 ? 1 : 0.84), a.w * 0.46, pal, { curve: 0.46, lw: 1.2 });
  }
  // elbow glint
  ctx.beginPath();
  ctx.ellipse(elbow.x - 2, elbow.y - 2, a.w * 0.46, a.w * 0.3, -0.4, 0, TAU);
  ctx.fillStyle = rgba(pal.wet, 0.26);
  ctx.fill();
}

/** Paint the main spine ribbon (tail -> torso -> neck) and its skin. */
function paintTheropodBody(
  ctx: CanvasRenderingContext2D, spec: TheropodSpec, samples: Sample[], rng: () => number, pose: DinoPose,
): void {
  const pal = spec.pal;
  const skin = spec.skin;
  const b = bboxOfSamples(samples);
  // base gradient
  fillRibbonBase(ctx, samples, pal, undefined, 0.48);
  ctx.save();
  pathRibbon(ctx, samples);
  ctx.clip();
  // belly + ambient occlusion
  paintBellyAndAO(ctx, samples, pal, 0.9, 0.72, 0.08, 0.95);
  // large colour mottling / camo
  paintMottle(ctx, rng, samples, pal, skin.mottle, 14, 44, 0.36, 0.95, -0.55, 0.86, 0.22);
  // stripes / bands
  if (skin.bands) {
    paintBands(ctx, rng, samples, skin.bands.color ?? pal.stripe, {
      count: skin.bands.count, alpha: skin.bands.alpha, reach: skin.bands.reach, width: skin.bands.width, lean: skin.bands.lean,
    });
  }
  // scales
  paintScales(ctx, rng, samples, pal, { spacing: skin.scaleSpacing, size: skin.scaleSize, alpha: skin.scaleAlpha ?? 0.58 });
  // skin folds / wrinkles along the flank
  for (let i = 0; i < 8; i++) {
    const a = rrange(rng, 0.3, 0.78);
    const b = Math.min(0.95, a + rrange(rng, 0.045, 0.13));
    const k = rrange(rng, -0.5, 0.55);
    const pts: Pt[] = [];
    for (let j = 0; j <= 5; j++) {
      const sm = atT(samples, lerp(a, b, j / 5));
      pts.push(sp(sm, k + Math.sin(j * 1.4 + i) * 0.035));
    }
    tracePts(ctx, pts, false);
    ctx.strokeStyle = 'rgba(10,9,7,0.26)';
    ctx.lineWidth = rrange(rng, 1.8, 3.4);
    ctx.stroke();
    tracePts(ctx, pts.map((q) => ({ x: q.x - 1.5, y: q.y - 2 })), false);
    ctx.strokeStyle = rgba(rimWarm(pal), 0.16);
    ctx.lineWidth = 1.3;
    ctx.stroke();
  }
  // dorsal scutes / spine extras
  if (spec.spineExtras) spec.spineExtras(ctx, { samples, rng, pal });
  // wet sheen
  paintWet(ctx, rng, samples, pal, { strength: skin.wet, k0: 0.32, k1: 0.98, streaks: 11 });
  // whole-body light falloff
  paintGlobalAO(ctx, b, 0.72);
  // old scars
  if (spec.scars) {
    for (const sc of spec.scars) {
      const s = atT(samples, sc.t);
      const p = sp(s, sc.k);
      paintScar(ctx, p.x, p.y, sc.ang, sc.len, rng, pal, sc.alpha ?? 0.62);
    }
  }
  // open wounds (hurt/death frames)
  if ((pose.wound ?? 0) > 0.02 && spec.woundSpots) {
    for (const w of spec.woundSpots) {
      const s = atT(samples, w.t);
      const p = sp(s, w.k);
      paintWound(ctx, p.x, p.y, w.ang, w.len, rng, pal, { severity: (w.sev ?? 1) * clamp(pose.wound ?? 1, 0, 1), streakDir: 1, streakLen: 42 });
    }
  }
  ctx.restore();
  paintRimAndContour(ctx, samples, pal, { lw: spec.contourLw, rim: 1, contour: 0.88 });
}

/** Full theropod frame renderer. */
function renderTheropod(ctx: CanvasRenderingContext2D, spec: TheropodSpec, pose: DinoPose, seed: number, frame: number): void {
  const { W, H, pal } = spec;
  const rng = mulberry32(seed);
  const ground = spec.groundY;

  // ---- ground shadow + dust (behind everything) ----
  const sh = pose.shadow ?? { x: spec.shadow.x * W, y: spec.shadow.y * H, rx: spec.shadow.rx * W, ry: spec.shadow.ry * H, alpha: spec.shadow.alpha };
  groundShadow(ctx, sh.x, sh.y, sh.rx, sh.ry, sh.alpha);
  if (pose.blood) {
    for (const b of pose.blood) bloodPool(ctx, b.x, b.y, b.rx, b.ry, rng, b.a ?? 0.72);
  }
  if (pose.dust) {
    for (const d of pose.dust) dustPuff(ctx, rng, d.x, d.y, d.r, d.a ?? 0.26);
  }

  // ---- spine transform ----
  const ctrl: RibbonCtrl[] = spec.spine.map(([u, v, top, bot]) => ({ x: u * W, y: v * H, top: top * H, bot: bot * H }));
  let headAnchor: Pt;
  let headRot: number;
  if (pose.spineOverride) {
    const ov = pose.spineOverride;
    for (let i = 0; i < ctrl.length; i++) {
      const o = ov[Math.min(i, ov.length - 1)];
      ctrl[i].x = o[0] * W;
      ctrl[i].y = o[1] * H;
    }
    const end = ctrl[ctrl.length - 1];
    headAnchor = { x: end.x + (pose.headDx ?? 0), y: end.y + (pose.headDy ?? 0) };
    headRot = (pose.head ?? 0) + (pose.neck ?? 0);
  } else {
    const pivot = { x: spec.hipPivot[0] * W, y: spec.hipPivot[1] * H };
    const dx = pose.dx ?? 0, dy = pose.dy ?? 0, pitch = pose.pitch ?? 0;
    for (const p of ctrl) {
      rotPt(p, pivot, pitch);
      p.x += dx; p.y += dy;
    }
    // neck rotation about neck base
    const nr = pose.neck ?? 0;
    if (nr !== 0) {
      const np = { x: ctrl[spec.neckStartIdx].x, y: ctrl[spec.neckStartIdx].y };
      for (let i = spec.neckStartIdx + 1; i < ctrl.length; i++) rotPt(ctrl[i], np, nr);
    }
    // tail rotation about tail root (+ progressive curl)
    const tr = pose.tail ?? 0;
    const curl = pose.tailCurl ?? 0;
    if (tr !== 0 || curl !== 0) {
      const tp = { x: ctrl[spec.tailRootIdx].x, y: ctrl[spec.tailRootIdx].y };
      for (let i = 0; i < spec.tailRootIdx; i++) {
        const w = (spec.tailRootIdx - i) / spec.tailRootIdx;
        rotPt(ctrl[i], tp, tr + curl * w * w);
      }
    }
    const end = ctrl[ctrl.length - 1];
    headAnchor = { x: end.x + (pose.headDx ?? 0), y: end.y + (pose.headDy ?? 0) };
    headRot = pitch + (pose.neck ?? 0) + (pose.head ?? 0);
  }
  const samples = buildRibbon(ctrl, 8);

  // ---- joints & limbs ----
  const jointOnSpine = (t: number, k: number, ox: number, oy: number): Pt => {
    const p = sp(atT(samples, t), k);
    return { x: p.x + ox, y: p.y + oy };
  };
  const nearHip = jointOnSpine(spec.hipNear[0], spec.hipNear[1], spec.hipNear[2], spec.hipNear[3]);
  const farHip = jointOnSpine(spec.hipFar[0], spec.hipFar[1], spec.hipFar[2], spec.hipFar[3]);
  const armRoot = jointOnSpine(spec.armRoot[0], spec.armRoot[1], spec.armRoot[2], spec.armRoot[3]);

  const makeLeg = (hip: Pt, target: [number, number], toe: number | undefined, metaOff: number | undefined, override?: LegChain): LegChain => {
    if (override) return override;
    const lean = spec.leg.metaLean + (toe ?? 0) * 0.35 + (metaOff ?? 0);
    const foot = { x: target[0], y: target[1] };
    const ankle = { x: foot.x - Math.sin(lean) * spec.leg.meta, y: foot.y - Math.cos(lean) * spec.leg.meta };
    const [knee, ankle2] = ik2(hip, ankle, spec.leg.thigh, spec.leg.shin, 1);
    return { hip, knee, ankle: ankle2, foot };
  };
  const nearFootT = pose.nearFoot ?? [spec.shadow.x * W, ground];
  const farFootT = pose.farFoot ?? [spec.shadow.x * W + 40, ground - 3];
  const nearLeg = makeLeg(nearHip, nearFootT, pose.nearToe, pose.nearMeta, pose.legNearOverride);
  const farLeg = makeLeg(farHip, farFootT, pose.farToe, pose.farMeta, pose.legFarOverride);

  // ---- draw: far leg -> body -> near leg -> arm -> behindHead -> head ----
  drawTheropodLeg(ctx, spec, farLeg, false, rng);
  paintTheropodBody(ctx, spec, samples, rng, pose);
  if (spec.afterBody) spec.afterBody(ctx, { samples, rng, pal, pose });
  drawTheropodLeg(ctx, spec, nearLeg, true, rng);
  drawTheropodArm(ctx, spec, armRoot, pose.arm ?? 0, rng);
  if (spec.behindHead) spec.behindHead(ctx, { samples, rng, pal, head: { x: headAnchor.x, y: headAnchor.y, rot: headRot }, pose, W, H });

  // ---- head ----
  ctx.save();
  ctx.translate(headAnchor.x, headAnchor.y);
  ctx.rotate(headRot);
  const hs = (pose.headScale ?? 1) * spec.headScale;
  if (hs !== 1) ctx.scale(hs, hs);
  spec.head(ctx, { ctx, rng, pal, jaw: clamp(pose.jaw ?? 0, 0, 1), eye: pose.eye ?? 'normal', wound: pose.wound ?? 0, frame, pose, W, H });
  ctx.restore();
}

/* ============================================================================
 * 6. TYRANNOSAURUS REX — the apex predator (800×550)
 * ========================================================================== */

/** Scatter small scales inside an arbitrary local-space region (used by heads). */
function paintBlobScales(
  ctx: CanvasRenderingContext2D, rng: () => number, x0: number, y0: number, x1: number, y1: number,
  count: number, sizeMin: number, sizeMax: number, pal: SkinPalette, alpha = 0.58,
  vary?: (x: number, y: number) => number,
): void {
  const d = new Path2D(), l = new Path2D(), hi = new Path2D();
  for (let i = 0; i < count; i++) {
    const x = rrange(rng, x0, x1);
    const y = rrange(rng, y0, y1);
    const r = rrange(rng, sizeMin, sizeMax) * (vary ? vary(x, y) : 1);
    const ang = rrange(rng, -0.9, 0.9);
    d.moveTo(x + Math.cos(ang) * r, y + Math.sin(ang) * r);
    d.ellipse(x, y, r, r * 0.68, ang, 0, TAU);
    l.moveTo(x - r * 0.16 + Math.cos(ang) * r * 0.6, y - r * 0.26 + Math.sin(ang) * r * 0.6);
    l.ellipse(x - r * 0.16, y - r * 0.26, r * 0.6, r * 0.34, ang, 0, TAU);
    if (r > 1.7) {
      hi.moveTo(x - r * 0.22 + r * 0.2, y - r * 0.34);
      hi.arc(x - r * 0.22, y - r * 0.34, r * 0.2, 0, TAU);
    }
  }
  ctx.fillStyle = rgba(shade(pal.base, -0.62), alpha * 0.48);
  ctx.fill(d);
  ctx.fillStyle = rgba(shade(pal.light, 0.16), alpha * 0.24);
  ctx.fill(l);
  ctx.fillStyle = rgba(pal.wet, alpha * 0.27);
  ctx.fill(hi);
}

function rotLocal(p: Pt, o: Pt, a: number): Pt {
  const c = Math.cos(a), s = Math.sin(a);
  const x = p.x - o.x, y = p.y - o.y;
  return { x: o.x + x * c - y * s, y: o.y + x * s + y * c };
}

const TREX_PAL: SkinPalette = {
  base: [80, 76, 48],
  dark: [22, 23, 15],
  light: [172, 146, 80],
  belly: [106, 92, 56],
  stripe: [30, 30, 19],
  accent: [244, 170, 46],
  claw: [28, 23, 17],
  mouth: [64, 17, 17],
  tongue: [136, 40, 38],
  tooth: [226, 212, 172],
  wet: [255, 236, 196],
  rim: [104, 174, 180],
  contour: [11, 10, 8],
};

const TREX_UPPER: Pt[] = [
  { x: -44, y: 6 }, { x: -55, y: -16 }, { x: -51, y: -44 }, { x: -35, y: -68 }, { x: -13, y: -86 },
  { x: 13, y: -95 }, { x: 36, y: -93 }, { x: 54, y: -87 }, { x: 69, y: -74 }, { x: 87, y: -66 },
  { x: 109, y: -58 }, { x: 131, y: -48 }, { x: 151, y: -35 }, { x: 164, y: -20 }, { x: 171, y: -5 },
  { x: 170, y: 8 }, { x: 159, y: 13 }, { x: 141, y: 10 }, { x: 119, y: 11 }, { x: 97, y: 8 },
  { x: 75, y: 9 }, { x: 53, y: 7 }, { x: 33, y: 9 }, { x: 13, y: 9 }, { x: -11, y: 10 }, { x: -30, y: 8 },
];
const TREX_LOWER: Pt[] = [
  { x: -16, y: 10 }, { x: -2, y: 25 }, { x: 20, y: 38 }, { x: 46, y: 47 }, { x: 76, y: 52 }, { x: 106, y: 53 },
  { x: 132, y: 48 }, { x: 150, y: 40 }, { x: 162, y: 30 }, { x: 168, y: 18 }, { x: 165, y: 9 }, { x: 148, y: 11 },
  { x: 126, y: 14 }, { x: 102, y: 16 }, { x: 78, y: 14 }, { x: 54, y: 13 }, { x: 32, y: 12 }, { x: 12, y: 10 },
];
const TREX_UPPER_TEETH: Array<[number, number, number, number, number]> = [
  [40, 10, 12, 6.2, 0], [51, 9, 15, 7.0, 0], [62, 8, 17, 7.4, 0], [73, 8, 14, 7.0, 1], [84, 8, 18, 8.0, 0],
  [95, 8, 21, 8.6, 0], [106, 8, 17, 8.0, 0], [117, 9, 20, 8.8, 0], [128, 10, 23, 9.4, 0], [139, 10, 18, 8.6, 0],
  [149, 11, 24, 9.6, 0], [159, 12, 19, 8.8, 0], [166, 12, 15, 7.8, 1],
];
const TREX_LOWER_TEETH: Array<[number, number, number, number, number]> = [
  [42, 13, 11, 6.0, 0], [53, 13, 13, 6.6, 0], [64, 13, 12, 6.4, 0], [75, 14, 15, 7.2, 0], [86, 15, 12, 6.6, 0],
  [97, 15, 16, 7.6, 0], [108, 16, 13, 7.0, 0], [119, 16, 18, 8.0, 0], [130, 16, 15, 7.4, 0], [141, 15, 19, 8.4, 0],
  [151, 14, 15, 7.6, 0], [160, 12, 14, 7.2, 1],
];

function drawTrexHead(ctx: CanvasRenderingContext2D, h: HeadCtx): void {
  const { pal } = h;
  const rng = mulberry32(h.frame * 131 + 7001);
  const jawT = clamp(h.jaw, 0, 1);
  const jawA = jawT * 0.6;
  const pivot = { x: 0, y: 10 };
  const eyeState = h.eye;
  const upperPath = pathFromSmooth(TREX_UPPER, true, 9);
  const lowerPath = pathFromSmooth(TREX_LOWER, true, 9);

  // ---------- 1. mouth cavity + tongue ----------
  if (jawT > 0.02) {
    const upperLip: Pt[] = [{ x: 10, y: 9 }, { x: 40, y: 9 }, { x: 70, y: 8 }, { x: 100, y: 9 }, { x: 130, y: 11 }, { x: 150, y: 11 }, { x: 166, y: 12 }, { x: 170, y: 8 }];
    const lowerTop: Pt[] = [{ x: 12, y: 10 }, { x: 34, y: 12 }, { x: 56, y: 13 }, { x: 80, y: 14 }, { x: 104, y: 16 }, { x: 128, y: 15 }, { x: 150, y: 12 }, { x: 164, y: 10 }];
    const lowerRot = lowerTop.map((p) => rotLocal(p, pivot, jawA));
    ctx.beginPath();
    ctx.moveTo(4, 8);
    for (const p of upperLip) ctx.lineTo(p.x, p.y);
    ctx.lineTo(lowerRot[lowerRot.length - 1].x, lowerRot[lowerRot.length - 1].y);
    for (let i = lowerRot.length - 2; i >= 0; i--) ctx.lineTo(lowerRot[i].x, lowerRot[i].y);
    ctx.closePath();
    const mg = ctx.createLinearGradient(0, 8, 120, 76);
    mg.addColorStop(0, 'rgba(20,5,7,0.98)');
    mg.addColorStop(0.3, 'rgba(72,18,20,1)');
    mg.addColorStop(0.7, 'rgba(112,34,32,1)');
    mg.addColorStop(1, 'rgba(58,17,18,1)');
    ctx.fillStyle = mg;
    ctx.fill();
    const tg = ctx.createRadialGradient(16, 14, 2, 16, 14, 58);
    tg.addColorStop(0, 'rgba(5,2,3,0.94)');
    tg.addColorStop(1, 'rgba(5,2,3,0)');
    ctx.fillStyle = tg;
    ctx.fillRect(0, 0, 120, 100);
    // tongue rests on the floor of the mouth (rotates with the jaw)
    ctx.save();
    ctx.translate(pivot.x, pivot.y);
    ctx.rotate(jawA);
    ctx.translate(-pivot.x, -pivot.y);
    const tongue: Pt[] = [
      { x: 20, y: 8 }, { x: 40, y: 9 }, { x: 66, y: 11 }, { x: 96, y: 12 }, { x: 124, y: 12 }, { x: 142, y: 9 },
      { x: 138, y: 18 }, { x: 118, y: 23 }, { x: 90, y: 25 }, { x: 62, y: 22 }, { x: 38, y: 18 }, { x: 20, y: 14 },
    ];
    const tgr = ctx.createLinearGradient(20, 8, 130, 24);
    tgr.addColorStop(0, 'rgba(86,24,24,1)');
    tgr.addColorStop(0.55, rgba(pal.tongue, 1));
    tgr.addColorStop(1, 'rgba(188,80,68,1)');
    fillBlob(ctx, tongue, tgr, { color: 'rgba(40,11,13,0.84)', lw: 1.8 }, 6);
    strokeOpen(ctx, [{ x: 48, y: 12 }, { x: 88, y: 15 }, { x: 122, y: 14 }], 'rgba(255,208,192,0.38)', 2.4);
    ctx.restore();
  }

  // ---------- 2. lower jaw ----------
  ctx.save();
  ctx.translate(pivot.x, pivot.y);
  ctx.rotate(jawA);
  ctx.translate(-pivot.x, -pivot.y);
  const lg = ctx.createLinearGradient(10, 4, 24, 56);
  lg.addColorStop(0, rgba(shade(pal.dark, -0.14), 1));
  lg.addColorStop(0.3, rgba(shade(pal.base, -0.3), 1));
  lg.addColorStop(0.62, rgba(shade(pal.belly, -0.06), 1));
  lg.addColorStop(0.86, rgba(shade(pal.light, -0.04), 1));
  lg.addColorStop(1, rgba(shade(pal.light, 0.1), 1));
  ctx.fillStyle = lg;
  ctx.fill(lowerPath);
  ctx.save();
  ctx.clip(lowerPath);
  const cg = ctx.createLinearGradient(0, 26, 0, 56);
  cg.addColorStop(0, rgba(pal.belly, 0));
  cg.addColorStop(0.55, rgba(pal.belly, 0.46));
  cg.addColorStop(1, rgba(shade(pal.belly, 0.22), 0.56));
  ctx.fillStyle = cg;
  ctx.fillRect(-30, 6, 220, 60);
  for (let i = 0; i < 9; i++) {
    const x = rrange(rng, 4, 164), y = rrange(rng, 14, 52);
    const r = rrange(rng, 9, 24);
    const c = rng() < 0.55 ? pal.stripe : pal.light;
    const a = rrange(rng, 0.07, 0.18);
    const gg = ctx.createRadialGradient(x, y, 0, x, y, r);
    gg.addColorStop(0, rgba(c, a)); gg.addColorStop(1, rgba(c, 0));
    ctx.fillStyle = gg; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
  }
  paintBlobScales(ctx, rng, 0, 12, 170, 56, 86, 2.0, 4.2, pal, 0.58, (x, y) => (y > 38 ? 0.92 : 1.06));
  // throat / jaw line creases
  strokeOpen(ctx, [{ x: 12, y: 30 }, { x: 44, y: 42 }, { x: 86, y: 49 }, { x: 134, y: 45 }], 'rgba(18,14,9,0.38)', 2.4);
  strokeOpen(ctx, [{ x: 40, y: 28 }, { x: 78, y: 38 }, { x: 124, y: 36 }], 'rgba(18,14,9,0.26)', 2);
  strokeOpen(ctx, [{ x: 100, y: 32 }, { x: 134, y: 32 }, { x: 156, y: 26 }], 'rgba(18,14,9,0.24)', 1.9);
  // wet chin sheen
  strokeOpen(ctx, [{ x: 48, y: 48 }, { x: 86, y: 51 }, { x: 128, y: 47 }, { x: 156, y: 39 }], rgba(pal.wet, 0.36), 3.6);
  strokeOpen(ctx, [{ x: 62, y: 48.5 }, { x: 100, y: 50 }, { x: 134, y: 46 }], 'rgba(255,250,236,0.46)', 1.4);
  for (const [x, y, rx, ry] of [[70, 44, 7, 2.6], [112, 44, 9, 2.8], [146, 38, 6, 2.4]] as Array<[number, number, number, number]>) {
    ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0.14, 0, TAU); ctx.fillStyle = 'rgba(255,250,238,0.34)'; ctx.fill();
  }
  if (h.wound > 0.02) {
    paintWound(ctx, 88, 28, 0.2, 38, rng, pal, { severity: h.wound * 0.92, streakLen: 24 });
    paintWound(ctx, 138, 30, 0.32, 24, rng, pal, { severity: h.wound * 0.8, streakLen: 18 });
  }
  ctx.restore();
  // contour + rims under the jaw
  ctx.strokeStyle = rgba(pal.contour, 0.94);
  ctx.lineWidth = 3;
  ctx.stroke(lowerPath);
  strokeOpen(ctx, [{ x: 8, y: 28 }, { x: 34, y: 42 }, { x: 66, y: 51 }, { x: 100, y: 54 }, { x: 132, y: 49 }, { x: 154, y: 40 }, { x: 165, y: 29 }], rgba(pal.rim, 0.34), 2);
  strokeOpen(ctx, [{ x: 44, y: 47 }, { x: 84, y: 52 }, { x: 120, y: 49 }, { x: 148, y: 41 }], rgba(rimWarm(pal), 0.34), 1.8);
  // lower gum + teeth
  strokeOpen(ctx, [{ x: 16, y: 10 }, { x: 54, y: 13 }, { x: 100, y: 16 }, { x: 140, y: 16 }, { x: 164, y: 10 }], 'rgba(92,28,26,0.97)', 7);
  strokeOpen(ctx, [{ x: 22, y: 9 }, { x: 58, y: 11.6 }, { x: 104, y: 14.4 }, { x: 140, y: 14.4 }], 'rgba(186,82,64,0.52)', 1.8);
  for (const [x, y, len, w, broken] of TREX_LOWER_TEETH) {
    paintTooth(ctx, x, y + 1, -PI / 2, len, w, pal, -2.8, 0.98, broken === 1);
  }
  ctx.restore();

  // ---------- 3. upper skull ----------
  const ug = ctx.createLinearGradient(26, -98, 4, 24);
  ug.addColorStop(0, rgba(shade(pal.light, 0.06), 1));
  ug.addColorStop(0.24, rgba(shade(pal.base, 0.08), 1));
  ug.addColorStop(0.56, rgba(shade(pal.base, -0.24), 1));
  ug.addColorStop(0.82, rgba(shade(pal.dark, 0.08), 1));
  ug.addColorStop(1, rgba(shade(pal.dark, 0.22), 1));
  ctx.fillStyle = ug;
  ctx.fill(upperPath);
  ctx.save();
  ctx.clip(upperPath);

  // broad tonal mottling: dark olive bands down the snout + warm cheek
  const patches: Array<[number, number, number, number, RGB]> = [
    [24, -54, 38, 0.3, pal.stripe], [70, -54, 32, 0.3, pal.stripe], [118, -38, 28, 0.26, pal.stripe],
    [98, -26, 34, 0.2, pal.light], [48, -30, 32, 0.26, shade(pal.light, 0.1)], [136, -18, 26, 0.22, pal.base],
    [8, -66, 26, 0.24, pal.light], [86, -68, 22, 0.2, pal.stripe], [154, -8, 18, 0.28, shade(pal.dark, 0.1)],
    [60, -44, 22, 0.22, pal.stripe],
  ];
  for (const [x, y, r, a, c] of patches) {
    const gg = ctx.createRadialGradient(x, y, 0, x, y, r);
    gg.addColorStop(0, rgba(c, a)); gg.addColorStop(0.62, rgba(c, a * 0.6)); gg.addColorStop(1, rgba(c, 0));
    ctx.fillStyle = gg; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
  }
  // scale pebbling (bigger on snout bridge & cheek, finer around eye)
  paintBlobScales(ctx, rng, -42, -94, 170, 13, 210, 2.3, 5.8, pal, 0.66, (x, y) => {
    const eyeD = Math.hypot(x - 42, y + 48);
    if (eyeD < 24) return 0.58;
    if (x > 88 && y < -18) return 1.16;
    return 0.94;
  });
  // heavy brow boss + creases
  fillBlob(ctx, [{ x: 14, y: -68 }, { x: 32, y: -82 }, { x: 55, y: -82 }, { x: 72, y: -70 }, { x: 60, y: -58 }, { x: 38, y: -62 }, { x: 20, y: -60 }], rgba(shade(pal.light, 0.24), 0.42));
  strokeOpen(ctx, [{ x: 18, y: -69 }, { x: 38, y: -78 }, { x: 58, y: -74 }], rgba(rimWarm(pal), 0.66), 3.4);
  strokeOpen(ctx, [{ x: 21, y: -58 }, { x: 42, y: -63 }, { x: 64, y: -58 }], 'rgba(10,8,6,0.62)', 4.2);
  // brow bosses (small horny ridges above the eye)
  fillBlob(ctx, [{ x: 24, y: -84 }, { x: 32, y: -91 }, { x: 42, y: -90 }, { x: 40, y: -81 }, { x: 30, y: -79 }], rgba(shade(pal.light, 0.38), 0.66));
  fillBlob(ctx, [{ x: 48, y: -89 }, { x: 58, y: -93 }, { x: 66, y: -86 }, { x: 60, y: -78 }, { x: 50, y: -80 }], rgba(shade(pal.light, 0.34), 0.6));
  // ear / temporal opening behind the eye
  ctx.save();
  ctx.translate(7, -42);
  ctx.rotate(-0.38);
  ctx.beginPath(); ctx.ellipse(0, 0, 7.5, 3.6, 0, 0, TAU);
  ctx.fillStyle = 'rgba(9,7,5,0.9)'; ctx.fill();
  ctx.beginPath(); ctx.ellipse(0, 0, 9, 5, 0, PI * 0.98, PI * 1.94);
  ctx.strokeStyle = rgba(rimWarm(pal), 0.42); ctx.lineWidth = 2; ctx.stroke();
  ctx.restore();
  // snout bridge wrinkles
  for (const [x0, y0, x1, y1] of [[84, -66, 82, -50], [98, -62, 96, -45], [114, -56, 112, -39], [130, -46, 129, -30], [146, -34, 145, -20]] as Array<[number, number, number, number]>) {
    strokeOpen(ctx, [{ x: x0, y: y0 }, { x: (x0 + x1) / 2 + 1.8, y: (y0 + y1) / 2 }, { x: x1, y: y1 }], 'rgba(14,11,7,0.42)', 2.2);
  }
  // cheek / jaw muscle creases
  strokeOpen(ctx, [{ x: 14, y: -34 }, { x: 30, y: -23 }, { x: 56, y: -15 }], 'rgba(12,10,7,0.48)', 2.8);
  strokeOpen(ctx, [{ x: 62, y: -44 }, { x: 86, y: -36 }, { x: 108, y: -27 }], 'rgba(12,10,7,0.36)', 2.3);
  strokeOpen(ctx, [{ x: 28, y: -12 }, { x: 54, y: -6 }, { x: 80, y: -2 }], 'rgba(12,10,7,0.32)', 2.1);
  strokeOpen(ctx, [{ x: 96, y: -10 }, { x: 124, y: -8 }, { x: 150, y: -4 }], 'rgba(12,10,7,0.34)', 2.2);
  // old scars
  paintScar(ctx, 110, -31, 1.06, 44, rng, pal, 0.72);
  paintScar(ctx, 142, -25, 0.96, 24, rng, pal, 0.64);
  paintScar(ctx, 64, -70, 0.74, 22, rng, pal, 0.58);
  paintScar(ctx, 30, -38, 0.95, 20, rng, pal, 0.52);
  // fresh wounds (hurt / death)
  if (h.wound > 0.02) {
    paintWound(ctx, 74, -32, 0.62, 44, rng, pal, { severity: h.wound, streakLen: 46 });
    paintWound(ctx, 132, -24, 0.44, 26, rng, pal, { severity: h.wound * 0.92, streakLen: 32 });
  }
  // deep eye socket shadow
  const sock = ctx.createRadialGradient(42, -48, 5, 42, -48, 31);
  sock.addColorStop(0, 'rgba(9,7,5,0.96)');
  sock.addColorStop(0.58, 'rgba(14,11,7,0.76)');
  sock.addColorStop(1, 'rgba(14,11,7,0)');
  ctx.fillStyle = sock;
  ctx.beginPath();
  ctx.ellipse(42, -48, 31, 23, -0.12, 0, TAU);
  ctx.fill();
  // eye
  paintEye(ctx, 42, -48, 7.5, { iris: [248, 176, 48], state: eyeState, glow: 0.5, look: 0.3, lidColor: [92, 78, 48] });
  // brow ridge catches the key light
  strokeOpen(ctx, [{ x: 20, y: -68 }, { x: 38, y: -77 }, { x: 58, y: -73 }], rgba(rimWarm(pal), 0.72), 3);
  // nostril
  ctx.save();
  ctx.translate(153, -23);
  ctx.rotate(-0.42);
  ctx.beginPath();
  ctx.ellipse(0, 0, 7, 3.2, 0, 0, TAU);
  ctx.fillStyle = 'rgba(9,7,5,0.96)';
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(0, 0, 8.8, 4.8, 0, PI * 0.94, PI * 1.96);
  ctx.strokeStyle = rgba(rimWarm(pal), 0.62);
  ctx.lineWidth = 2.2;
  ctx.stroke();
  ctx.restore();
  strokeOpen(ctx, [{ x: 146, y: -31 }, { x: 158, y: -27 }, { x: 161, y: -15 }], 'rgba(12,10,7,0.44)', 2.4);
  // wet sheen across the snout bridge
  const sheen = ctx.createLinearGradient(40, -88, 160, -12);
  sheen.addColorStop(0, rgba(pal.wet, 0.03));
  sheen.addColorStop(0.42, rgba(pal.wet, 0.26));
  sheen.addColorStop(1, rgba(pal.wet, 0.12));
  ctx.fillStyle = sheen;
  ctx.beginPath();
  ctx.moveTo(8, -94);
  ctx.lineTo(62, -86);
  ctx.lineTo(112, -62);
  ctx.lineTo(152, -36);
  ctx.lineTo(170, -8);
  ctx.lineTo(150, -10);
  ctx.lineTo(108, -36);
  ctx.lineTo(64, -58);
  ctx.lineTo(14, -72);
  ctx.closePath();
  ctx.fill();
  strokeOpen(ctx, [{ x: 0, y: -86 }, { x: 26, y: -89 }, { x: 52, y: -82 }], 'rgba(255,248,232,0.42)', 3.8);
  strokeOpen(ctx, [{ x: 80, y: -65 }, { x: 110, y: -52 }, { x: 142, y: -34 }], 'rgba(255,248,232,0.46)', 4);
  strokeOpen(ctx, [{ x: 152, y: -27 }, { x: 165, y: -12 }], 'rgba(255,250,238,0.56)', 3);
  for (const [x, y, rx, ry, a] of [[18, -80, 10, 3.6, 0.42], [62, -70, 9, 3.2, 0.36], [106, -49, 11, 3.4, 0.38], [150, -18, 7, 2.8, 0.44], [88, -30, 9, 9, 0.14], [132, -36, 8, 6, 0.16]] as Array<[number, number, number, number, number]>) {
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, -0.38, 0, TAU);
    ctx.fillStyle = rgba([255, 252, 240], a);
    ctx.fill();
  }
  ctx.restore();

  // contour + rim light on the upper skull
  ctx.strokeStyle = rgba(pal.contour, 0.96);
  ctx.lineWidth = 3;
  ctx.stroke(upperPath);
  const topRim: Pt[] = [{ x: -52, y: -34 }, { x: -45, y: -58 }, { x: -30, y: -76 }, { x: -10, y: -88 }, { x: 13, y: -96 }, { x: 36, y: -94 }, { x: 54, y: -88 }, { x: 69, y: -75 }, { x: 87, y: -67 }, { x: 109, y: -59 }, { x: 131, y: -49 }, { x: 151, y: -36 }, { x: 164, y: -21 }, { x: 171, y: -6 }];
  strokeOpen(ctx, topRim, rgba(rimWarm(pal), 0.22), 8);
  strokeOpen(ctx, topRim, rgba(rimWarm(pal), 0.82), 2.6);
  strokeOpen(ctx, [{ x: 8, y: 10 }, { x: 33, y: 9 }, { x: 53, y: 7 }, { x: 75, y: 9 }, { x: 97, y: 8 }, { x: 119, y: 11 }, { x: 141, y: 10 }, { x: 159, y: 13 }], 'rgba(10,8,6,0.76)', 2.4);

  // upper gum + teeth
  strokeOpen(ctx, [{ x: 20, y: 9 }, { x: 50, y: 8 }, { x: 82, y: 7.6 }, { x: 112, y: 8.6 }, { x: 142, y: 10.6 }, { x: 160, y: 11.6 }, { x: 168, y: 10 }], 'rgba(94,28,26,0.97)', 7.2);
  strokeOpen(ctx, [{ x: 28, y: 8 }, { x: 64, y: 7 }, { x: 102, y: 7.8 }, { x: 140, y: 9.4 }, { x: 160, y: 10.4 }], 'rgba(190,84,66,0.54)', 1.9);
  for (const [x, y, len, w, broken] of TREX_UPPER_TEETH) {
    paintTooth(ctx, x, y, PI / 2, len, w, pal, 3.2, 0.98, broken === 1);
  }

  // saliva strands & drool when the jaws are open
  if (jawT > 0.36) {
    const pairs: Array<[Pt, Pt]> = [
      [{ x: 124, y: 14 }, rotLocal({ x: 112, y: 14 }, pivot, jawA)],
      [{ x: 144, y: 15 }, rotLocal({ x: 134, y: 15 }, pivot, jawA)],
      [{ x: 160, y: 15 }, rotLocal({ x: 152, y: 13 }, pivot, jawA)],
    ];
    for (const [a, b] of pairs) {
      const mx = (a.x + b.x) / 2 - 2;
      const my = (a.y + b.y) / 2 + 8;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.quadraticCurveTo(mx, my, b.x, b.y);
      ctx.strokeStyle = 'rgba(224,240,242,0.44)';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.quadraticCurveTo(mx, my, b.x, b.y);
      ctx.strokeStyle = 'rgba(255,255,250,0.7)';
      ctx.lineWidth = 0.8;
      ctx.stroke();
    }
    const dp = rotLocal({ x: 160, y: 19 }, pivot, jawA);
    const dl = 18 + jawT * 30;
    ctx.beginPath();
    ctx.moveTo(dp.x, dp.y);
    ctx.quadraticCurveTo(dp.x + 5, dp.y + dl * 0.5, dp.x - 1, dp.y + dl);
    ctx.strokeStyle = 'rgba(230,244,244,0.38)';
    ctx.lineWidth = 2.4;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(dp.x - 1, dp.y + dl, 2, 0, TAU);
    ctx.fillStyle = 'rgba(240,250,250,0.66)';
    ctx.fill();
  }
  // blood at the mouth corner on wounded frames
  if (h.wound > 0.4) {
    strokeOpen(ctx, [{ x: 34, y: 14 }, { x: 40, y: 26 }, { x: 38, y: 38 }], 'rgba(118,18,18,0.66)', 3.2);
    strokeOpen(ctx, [{ x: 76, y: 12 }, { x: 80, y: 24 }, { x: 78, y: 34 }], 'rgba(100,14,16,0.58)', 2.6);
    strokeOpen(ctx, [{ x: 186, y: 12 }, { x: 186, y: 26 }, { x: 182, y: 36 }], 'rgba(112,16,18,0.6)', 2.6);
  }
}

const TREX_SPEC: TheropodSpec = {
  W: 800, H: 550, groundY: 495,
  spine: [
    [0.025, 0.60, 0.007, 0.007],
    [0.095, 0.585, 0.020, 0.023],
    [0.185, 0.545, 0.040, 0.046],
    [0.285, 0.47, 0.070, 0.082],
    [0.39, 0.44, 0.118, 0.148],
    [0.50, 0.45, 0.122, 0.166],
    [0.60, 0.43, 0.116, 0.158],
    [0.665, 0.375, 0.094, 0.112],
    [0.708, 0.335, 0.068, 0.078],
    [0.744, 0.27, 0.062, 0.068],
  ],
  tailRootIdx: 3, neckStartIdx: 7, hipPivot: [0.42, 0.47],
  hipNear: [0.4444, -0.34, -8, 0],
  hipFar: [0.47, -0.30, 34, -2],
  armRoot: [0.70, -0.72, 4, 6],
  leg: { thigh: 100, shin: 92, meta: 80, metaLean: 0.3 },
  thighW: [48, 56, 36],
  shinW: [36, 28, 16],
  metaW: [15, 17, 20],
  foot: { toeLen: 62, toeW: 13.5, clawLen: 20, angles: [-0.22, 0.02, 0.24], lenMul: [0.82, 1.0, 0.88], ys: [-10, -2, 4] },
  arm: { upper: 30, fore: 24, w: 10.5, clawLen: 16, fingers: 2 },
  pal: TREX_PAL,
  farDim: 0.28,
  contourLw: 2.7,
  skin: {
    scaleSpacing: 7.8, scaleSize: 4.4, scaleAlpha: 0.58, mottle: 36, wet: 1,
    bands: { count: 9, alpha: 0.26, reach: 0.52, width: 32, lean: -0.42 },
  },
  headScale: 1,
  head: drawTrexHead,
  spineExtras: (ctx, env) => {
    const { samples, rng: r, pal } = env;
    // rough dorsal scutes / osteoderms along back and tail
    for (let t = 0.07; t < 0.7; t += 0.024) {
      const sm = atT(samples, t + rrange(r, -0.008, 0.008));
      const p = sp(sm, rrange(r, 0.86, 0.96));
      const rr = rrange(r, 4.2, 8.4) * (0.7 + 0.5 * Math.sin(t * 8.4));
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, rr * 1.35, rr * 0.8, Math.atan2(sm.ty, sm.tx), 0, TAU);
      ctx.fillStyle = rgba(shade(pal.dark, 0.05), 0.82);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(p.x - rr * 0.2, p.y - rr * 0.38, rr * 0.8, rr * 0.36, Math.atan2(sm.ty, sm.tx) - 0.1, 0, TAU);
      ctx.fillStyle = rgba(rimWarm(pal), 0.48);
      ctx.fill();
    }
  },
  scars: [
    { t: 0.56, k: 0.12, len: 62, ang: 0.72, alpha: 0.72 },
    { t: 0.66, k: 0.36, len: 38, ang: 0.92, alpha: 0.62 },
    { t: 0.40, k: 0.32, len: 46, ang: 1.0, alpha: 0.6 },
  ],
  woundSpots: [
    { t: 0.57, k: -0.06, len: 58, ang: 0.74, sev: 1 },
    { t: 0.67, k: 0.3, len: 36, ang: 0.9, sev: 0.9 },
  ],
  shadow: { x: 0.465, y: 0.928, rx: 0.32, ry: 0.05, alpha: 0.62 },
};

const TREX_REST_NEAR: [number, number] = [340, 495];
const TREX_REST_FAR: [number, number] = [396, 492];

function gaitFoot(rest: [number, number], phase: number, stride: number, lift: number): [number, number] {
  return [rest[0] + stride * Math.cos(TAU * phase), rest[1] - lift * Math.max(0, -Math.sin(TAU * phase))];
}

function trexPoses(): Record<'idle' | 'walk' | 'run' | 'attack' | 'hurt' | 'roar' | 'limp' | 'death', DinoPose[]> {
  const idle: DinoPose[] = [
    { dx: 0, dy: 0, pitch: -0.02, neck: -0.03, head: -0.04, jaw: 0.04, tail: 0.02, arm: 0.06, nearFoot: TREX_REST_NEAR, farFoot: TREX_REST_FAR },
    { dx: 1, dy: 2.5, pitch: 0.0, neck: 0.01, head: 0.02, jaw: 0.1, tail: -0.01, tailCurl: -0.05, arm: 0.02, nearFoot: TREX_REST_NEAR, farFoot: TREX_REST_FAR },
  ];
  const walk: DinoPose[] = [0, 1, 2, 3].map((i) => {
    const p = i / 4;
    const near = gaitFoot(TREX_REST_NEAR, p, 44, 24);
    const far = gaitFoot(TREX_REST_FAR, (p + 0.5) % 1, 44, 24);
    return {
      dx: 2 * Math.sin(TAU * p + 0.4), dy: 2.4 - 2.6 * Math.cos(TAU * 2 * p), pitch: 0.03 + 0.012 * Math.sin(TAU * p * 2),
      neck: 0.02 + 0.025 * Math.sin(TAU * p * 2 + 0.8), head: 0.035 * Math.sin(TAU * p * 2 + 1.6), jaw: 0.08,
      tail: 0.05 + 0.045 * Math.sin(TAU * p + 0.7), tailCurl: 0.13 * Math.sin(TAU * p + 0.2),
      nearFoot: near, farFoot: far, nearToe: near[1] < TREX_REST_NEAR[1] - 2 ? 0.8 : 0, farToe: far[1] < TREX_REST_FAR[1] - 2 ? 0.8 : 0,
      arm: 0.08,
    };
  });
  const run: DinoPose[] = [0, 1, 2, 3].map((i) => {
    const p = i / 4;
    const near = gaitFoot(TREX_REST_NEAR, p, 86, 52);
    const far = gaitFoot(TREX_REST_FAR, (p + 0.5) % 1, 86, 52);
    const bob = [3, 10, -2, -9][i];
    return {
      dx: 8 + 3 * Math.sin(TAU * p), dy: bob, pitch: 0.11 + 0.02 * Math.sin(TAU * p + 0.4),
      neck: -0.11 + 0.03 * Math.sin(TAU * p + 1), head: -0.03 + 0.04 * Math.sin(TAU * p + 1.8), jaw: 0.2,
      tail: 0.14 + 0.06 * Math.sin(TAU * p + 0.4), tailCurl: 0.16 * Math.sin(TAU * p + 0.1),
      nearFoot: near, farFoot: far, nearToe: near[1] < TREX_REST_NEAR[1] - 4 ? 1.1 : 0.1, farToe: far[1] < TREX_REST_FAR[1] - 4 ? 1.1 : 0.1,
      arm: 0.32,
      dust: [
        { x: near[0] - 28, y: 500, r: 28, a: 0.22 },
        { x: far[0] - 38, y: 498, r: 24, a: 0.18 },
      ],
    };
  });
  const attack: DinoPose[] = [
    { dx: -16, dy: -10, pitch: -0.08, neck: -0.12, head: -0.14, jaw: 0.3, tail: 0.14, arm: 0.55, nearFoot: [336, 495], farFoot: [400, 492], eye: 'fierce' },
    {
      dx: 5, dy: 5, pitch: 0.09, neck: 0.08, head: 0.05, headDx: 2, headDy: 2, jaw: 0.66, tail: 0.3, tailCurl: 0.08,
      arm: 0.2, nearFoot: [392, 495], farFoot: [366, 490], eye: 'fierce', dust: [{ x: 344, y: 501, r: 30, a: 0.28 }, { x: 414, y: 503, r: 24, a: 0.22 }],
    },
    {
      dx: 2, dy: 7, pitch: 0.07, neck: 0.05, head: 0.12, headDx: 0, jaw: 0.36, tail: 0.14, tailCurl: 0.12,
      arm: 0.12, nearFoot: [386, 495], farFoot: [368, 492], eye: 'fierce', dust: [{ x: 336, y: 502, r: 26, a: 0.2 }],
    },
  ];
  const hurt: DinoPose[] = [
    {
      dx: -20, dy: 9, pitch: -0.07, neck: -0.2, head: -0.1, headDx: -6, headDy: -4, jaw: 0.44, tail: -0.12, tailCurl: -0.2,
      nearFoot: [334, 491], farFoot: [410, 486], nearToe: 0.7, arm: 0.6, eye: 'pain', wound: 1,
      dust: [{ x: 314, y: 500, r: 26, a: 0.2 }],
    },
  ];
  const roar: DinoPose[] = [
    { dx: -2, dy: -3, pitch: -0.02, neck: -0.1, head: -0.12, jaw: 0.26, tail: 0.04, arm: 0.45, nearFoot: [338, 495], farFoot: [400, 492], eye: 'fierce' },
    {
      dx: -2, dy: -6, pitch: -0.035, neck: -0.18, head: -0.21, jaw: 0.82, tail: 0.12, tailCurl: 0.06, arm: 0.82,
      nearFoot: [334, 495], farFoot: [402, 492], eye: 'fierce',
      dust: [{ x: 318, y: 501, r: 28, a: 0.16 }, { x: 422, y: 502, r: 24, a: 0.14 }],
    },
  ];
  const limp: DinoPose[] = [
    { dx: 0, dy: 7, pitch: 0.04, neck: 0.1, head: 0.11, jaw: 0.14, tail: -0.08, arm: 0.1, nearFoot: [368, 495], farFoot: [386, 492], eye: 'pain', wound: 0.85 },
    { dx: -2, dy: 10, pitch: 0.06, neck: 0.12, head: 0.13, jaw: 0.18, tail: -0.1, arm: 0.08, nearFoot: [338, 495], farFoot: [406, 486], farToe: 0.9, eye: 'pain', wound: 0.85, dust: [{ x: 394, y: 499, r: 20, a: 0.18 }] },
    { dx: 1, dy: 6, pitch: 0.03, neck: 0.08, head: 0.1, jaw: 0.12, tail: -0.06, arm: 0.1, nearFoot: [346, 486], nearToe: 0.9, farFoot: [394, 492], eye: 'pain', wound: 0.85 },
  ];
  const death: DinoPose[] = [
    {
      dx: -8, dy: 22, pitch: 0.1, neck: 0.13, head: 0.15, jaw: 0.42, tail: -0.04, arm: 0.3,
      nearFoot: [334, 495], farFoot: [408, 490], eye: 'pain', wound: 1,
      dust: [{ x: 318, y: 501, r: 32, a: 0.24 }, { x: 420, y: 501, r: 26, a: 0.2 }],
    },
    {
      spineOverride: [
        [0.03, 0.8], [0.1, 0.79], [0.2, 0.75], [0.3, 0.7], [0.39, 0.67], [0.49, 0.66], [0.59, 0.65], [0.655, 0.64], [0.7, 0.63], [0.74, 0.63],
      ],
      neck: 0.1, head: 0.36, jaw: 0.32, eye: 'pain', wound: 1,
      shadow: { x: 0.48 * 800, y: 0.932 * 550, rx: 0.34 * 800, ry: 0.056 * 550, alpha: 0.62 },
      blood: [{ x: 530, y: 493, rx: 68, ry: 15, a: 0.62 }],
      legNearOverride: { hip: { x: 310, y: 396 }, knee: { x: 394, y: 452 }, ankle: { x: 350, y: 468 }, foot: { x: 410, y: 490 } },
      legFarOverride: { hip: { x: 366, y: 390 }, knee: { x: 448, y: 446 }, ankle: { x: 396, y: 462 }, foot: { x: 458, y: 486 } },
      dust: [{ x: 312, y: 500, r: 36, a: 0.26 }, { x: 466, y: 502, r: 32, a: 0.22 }],
    },
    {
      spineOverride: [
        [0.03, 0.878], [0.105, 0.868], [0.20, 0.835], [0.29, 0.795], [0.38, 0.76], [0.48, 0.735], [0.58, 0.72], [0.65, 0.705], [0.70, 0.685], [0.735, 0.67],
      ],
      neck: 0.1, head: 0.34, jaw: 0.09, headDx: 4, headDy: 2, eye: 'dead', wound: 1,
      shadow: { x: 0.5 * 800, y: 0.945 * 550, rx: 0.37 * 800, ry: 0.05 * 550, alpha: 0.62 },
      blood: [{ x: 560, y: 493, rx: 82, ry: 16, a: 0.72 }, { x: 420, y: 495, rx: 78, ry: 13, a: 0.52 }],
      legNearOverride: { hip: { x: 296, y: 444 }, knee: { x: 402, y: 458 }, ankle: { x: 340, y: 476 }, foot: { x: 408, y: 490 } },
      legFarOverride: { hip: { x: 358, y: 436 }, knee: { x: 462, y: 450 }, ankle: { x: 396, y: 468 }, foot: { x: 464, y: 486 } },
    },
  ];
  return { idle, walk, run, attack, hurt, roar, limp, death };
}

/* ============================================================================
 * 7. RAPTOR (400×260)
 * ========================================================================== */

/* ============================================================================
 * 8. VELOCIRAPTOR (400×260) — sleek, mottled ochre with dark stripes and quills
 * ========================================================================== */

const RAPTOR_PAL: SkinPalette = {
  base: [140, 90, 42],
  dark: [34, 25, 15],
  light: [210, 158, 84],
  belly: [198, 170, 120],
  stripe: [30, 22, 14],
  accent: [248, 204, 62],
  claw: [28, 23, 17],
  mouth: [72, 21, 21],
  tongue: [148, 50, 46],
  tooth: [234, 220, 180],
  wet: [255, 240, 206],
  rim: [116, 180, 184],
  contour: [11, 9, 7],
};

function drawRaptorHead(ctx: CanvasRenderingContext2D, h: HeadCtx): void {
  const { pal } = h;
  const rng = mulberry32(h.frame * 137 + 8101);
  const jawT = clamp(h.jaw, 0, 1);
  const jawA = jawT * 0.62;
  const pivot = { x: 0, y: 5 };
  const upper: Pt[] = [
    { x: -19, y: 2 }, { x: -24, y: -10 }, { x: -21, y: -23 }, { x: -11, y: -31 }, { x: 3, y: -35 },
    { x: 17, y: -34 }, { x: 28, y: -31 }, { x: 39, y: -27 }, { x: 50, y: -23 }, { x: 61, y: -18 },
    { x: 71, y: -12 }, { x: 79, y: -6 }, { x: 84, y: 0 }, { x: 84, y: 5 }, { x: 78, y: 8 },
    { x: 66, y: 6 }, { x: 52, y: 7 }, { x: 38, y: 5 }, { x: 24, y: 6 }, { x: 10, y: 5 }, { x: -4, y: 6 }, { x: -12, y: 4 },
  ];
  const lower: Pt[] = [
    { x: -10, y: 6 }, { x: -2, y: 12 }, { x: 10, y: 17 }, { x: 24, y: 21 }, { x: 40, y: 23 }, { x: 54, y: 22 },
    { x: 66, y: 18 }, { x: 76, y: 12 }, { x: 82, y: 7 }, { x: 80, y: 3 }, { x: 70, y: 5 }, { x: 56, y: 7 },
    { x: 40, y: 7 }, { x: 24, y: 6 }, { x: 10, y: 6 }, { x: 0, y: 5 },
  ];
  const upperPath = pathFromSmooth(upper, true, 8);
  const lowerPath = pathFromSmooth(lower, true, 8);

  // ---- mouth cavity + tongue ----
  if (jawT > 0.02) {
    const lipU: Pt[] = [{ x: 6, y: 6 }, { x: 24, y: 6 }, { x: 44, y: 6 }, { x: 60, y: 7 }, { x: 74, y: 8 }, { x: 82, y: 5 }];
    const lipL: Pt[] = [{ x: 10, y: 6 }, { x: 24, y: 6 }, { x: 40, y: 7 }, { x: 56, y: 7 }, { x: 70, y: 5 }, { x: 80, y: 3 }];
    const lowRot = lipL.map((p) => rotLocal(p, pivot, jawA));
    ctx.beginPath();
    ctx.moveTo(2, 5);
    for (const p of lipU) ctx.lineTo(p.x, p.y);
    ctx.lineTo(lowRot[lowRot.length - 1].x, lowRot[lowRot.length - 1].y);
    for (let i = lowRot.length - 2; i >= 0; i--) ctx.lineTo(lowRot[i].x, lowRot[i].y);
    ctx.closePath();
    const mg = ctx.createLinearGradient(0, 6, 60, 44);
    mg.addColorStop(0, 'rgba(22,5,7,1)'); mg.addColorStop(0.5, 'rgba(82,22,22,1)'); mg.addColorStop(1, 'rgba(120,40,36,1)');
    ctx.fillStyle = mg; ctx.fill();
    ctx.save(); ctx.translate(pivot.x, pivot.y); ctx.rotate(jawA); ctx.translate(-pivot.x, -pivot.y);
    fillBlob(ctx, [{ x: 10, y: 5 }, { x: 28, y: 6 }, { x: 48, y: 7 }, { x: 66, y: 7 }, { x: 70, y: 4 }, { x: 64, y: 10 }, { x: 46, y: 12 }, { x: 26, y: 11 }, { x: 12, y: 9 }], rgba(pal.tongue, 1), { color: 'rgba(44,12,14,0.8)', lw: 1.2 }, 6);
    strokeOpen(ctx, [{ x: 26, y: 7 }, { x: 48, y: 8.5 }, { x: 66, y: 7 }], 'rgba(255,210,196,0.34)', 1.6);
    ctx.restore();
  }
  // ---- lower jaw ----
  ctx.save(); ctx.translate(pivot.x, pivot.y); ctx.rotate(jawA); ctx.translate(-pivot.x, -pivot.y);
  const lg = ctx.createLinearGradient(8, 2, 16, 24);
  lg.addColorStop(0, rgba(shade(pal.dark, -0.1), 1)); lg.addColorStop(0.5, rgba(shade(pal.base, -0.24), 1));
  lg.addColorStop(0.82, rgba(shade(pal.belly, -0.08), 1)); lg.addColorStop(1, rgba(shade(pal.light, 0.06), 1));
  ctx.fillStyle = lg; ctx.fill(lowerPath);
  ctx.save(); ctx.clip(lowerPath);
  const cg = ctx.createLinearGradient(0, 12, 0, 24);
  cg.addColorStop(0, rgba(pal.belly, 0)); cg.addColorStop(1, rgba(pal.belly, 0.5));
  ctx.fillStyle = cg; ctx.fillRect(-12, 2, 110, 30);
  paintBlobScales(ctx, rng, 0, 6, 82, 24, 34, 1.1, 2.3, pal, 0.5);
  strokeOpen(ctx, [{ x: 8, y: 14 }, { x: 28, y: 20 }, { x: 52, y: 22 }, { x: 72, y: 15 }], 'rgba(16,12,8,0.34)', 1.5);
  strokeOpen(ctx, [{ x: 30, y: 21 }, { x: 52, y: 22.5 }, { x: 68, y: 18 }], rgba(pal.wet, 0.36), 1.8);
  if (h.wound > 0.02) paintWound(ctx, 44, 12, 0.18, 18, rng, pal, { severity: h.wound * 0.9, streakLen: 10 });
  ctx.restore();
  ctx.strokeStyle = rgba(pal.contour, 0.94); ctx.lineWidth = 1.9; ctx.stroke(lowerPath);
  strokeOpen(ctx, [{ x: 18, y: 15 }, { x: 42, y: 23 }, { x: 60, y: 21 }, { x: 76, y: 13 }], rgba(pal.rim, 0.34), 1.3);
  strokeOpen(ctx, [{ x: 20, y: 11 }, { x: 46, y: 15 }, { x: 68, y: 14 }, { x: 80, y: 7 }], 'rgba(92,28,26,0.95)', 4.2);
  for (const [x, y, len, w] of [[24, 8, 5, 3.2], [32, 9, 6, 3.4], [40, 9, 5, 3.2], [48, 9, 6.5, 3.6], [56, 8, 5.5, 3.4], [64, 7, 6.5, 3.6], [72, 6, 5, 3.2], [78, 5, 4.5, 3]] as Array<[number, number, number, number]>) {
    paintTooth(ctx, x, y, -PI / 2, len, w, pal, -1.6, 0.96, false);
  }
  ctx.restore();

  // ---- upper skull ----
  const ug = ctx.createLinearGradient(14, -36, 4, 12);
  ug.addColorStop(0, rgba(shade(pal.light, 0.04), 1)); ug.addColorStop(0.3, rgba(shade(pal.base, 0.06), 1));
  ug.addColorStop(0.62, rgba(shade(pal.base, -0.28), 1)); ug.addColorStop(0.86, rgba(shade(pal.dark, 0.06), 1)); ug.addColorStop(1, rgba(shade(pal.dark, 0.2), 1));
  ctx.fillStyle = ug; ctx.fill(upperPath);
  ctx.save(); ctx.clip(upperPath);
  // ochre / dark head markings
  for (const [x, y, r, a, c] of [[10, -22, 18, 0.32, pal.stripe], [38, -22, 16, 0.28, pal.stripe], [60, -14, 14, 0.3, pal.stripe], [26, -12, 16, 0.2, pal.light], [48, -8, 12, 0.18, pal.light], [74, -6, 10, 0.26, shade(pal.dark, 0.06)], [6, -32, 14, 0.24, pal.light]] as Array<[number, number, number, number, RGB]>) {
    const gg = ctx.createRadialGradient(x, y, 0, x, y, r);
    gg.addColorStop(0, rgba(c, a)); gg.addColorStop(1, rgba(c, 0));
    ctx.fillStyle = gg; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
  }
  paintBlobScales(ctx, rng, -14, -34, 84, 7, 76, 1.2, 3.0, pal, 0.56, (x, y) => (Math.hypot(x - 24, y + 22) < 12 ? 0.6 : 1));
  // dark mask stripe from eye to snout
  ctx.beginPath();
  ctx.moveTo(12, -27); ctx.quadraticCurveTo(38, -24, 62, -12); ctx.lineTo(80, -4); ctx.lineTo(80, 2); ctx.quadraticCurveTo(54, -8, 30, -16); ctx.quadraticCurveTo(18, -19, 8, -20); ctx.closePath();
  ctx.fillStyle = rgba(pal.stripe, 0.55); ctx.fill();
  // brow ridge
  fillBlob(ctx, [{ x: 10, y: -28 }, { x: 20, y: -35 }, { x: 34, y: -32 }, { x: 40, y: -26 }, { x: 28, y: -25 }, { x: 16, y: -25 }], rgba(shade(pal.light, 0.24), 0.5));
  strokeOpen(ctx, [{ x: 12, y: -28 }, { x: 24, y: -33 }, { x: 36, y: -29 }], rgba(rimWarm(pal), 0.68), 1.8);
  strokeOpen(ctx, [{ x: 14, y: -25 }, { x: 28, y: -27 }, { x: 38, y: -24 }], 'rgba(10,8,6,0.62)', 2.2);
  // eye socket + eye
  const sock = ctx.createRadialGradient(24, -22, 2, 24, -22, 13);
  sock.addColorStop(0, 'rgba(9,7,5,0.95)'); sock.addColorStop(0.65, 'rgba(12,9,6,0.62)'); sock.addColorStop(1, 'rgba(12,9,6,0)');
  ctx.fillStyle = sock; ctx.beginPath(); ctx.ellipse(24, -22, 13, 10, -0.1, 0, TAU); ctx.fill();
  paintEye(ctx, 24, -22, 5.2, { iris: [250, 208, 64], state: h.eye, glow: 0.55, look: 0.3, lidColor: [104, 74, 36] });
  // nostril
  ctx.save(); ctx.translate(73, -6); ctx.rotate(-0.35);
  ctx.beginPath(); ctx.ellipse(0, 0, 3.4, 1.7, 0, 0, TAU); ctx.fillStyle = 'rgba(9,7,5,0.94)'; ctx.fill();
  ctx.beginPath(); ctx.ellipse(0, 0, 4.4, 2.4, 0, PI * 0.94, PI * 1.96); ctx.strokeStyle = rgba(rimWarm(pal), 0.6); ctx.lineWidth = 1.3; ctx.stroke();
  ctx.restore();
  // snout wrinkles + scars
  for (const [x0, y0, x1, y1] of [[42, -22, 41, -12], [52, -18, 51, -9], [62, -13, 61, -5]] as Array<[number, number, number, number]>) {
    strokeOpen(ctx, [{ x: x0, y: y0 }, { x: x0 + 1, y: (y0 + y1) / 2 }, { x: x1, y: y1 }], 'rgba(12,9,6,0.42)', 1.4);
  }
  paintScar(ctx, 56, -13, 1.0, 22, rng, pal, 0.72);
  paintScar(ctx, 36, -30, 0.7, 12, rng, pal, 0.62);
  paintScar(ctx, 16, -16, 0.9, 14, rng, pal, 0.56);
  if (h.wound > 0.02) {
    paintWound(ctx, 44, -12, 0.5, 22, rng, pal, { severity: h.wound, streakLen: 18 });
    paintWound(ctx, 68, -8, 0.35, 14, rng, pal, { severity: h.wound * 0.9, streakLen: 12 });
  }
  // wet sheen on snout & brow
  strokeOpen(ctx, [{ x: 4, y: -32 }, { x: 16, y: -33 }, { x: 30, y: -29 }], 'rgba(255,248,232,0.46)', 2);
  strokeOpen(ctx, [{ x: 44, y: -24 }, { x: 60, y: -17 }, { x: 76, y: -8 }], 'rgba(255,248,232,0.46)', 2.2);
  for (const [x, y, rx, ry] of [[14, -30, 4, 1.6], [50, -20, 5, 1.8], [70, -10, 4, 1.6]] as Array<[number, number, number, number]>) {
    ctx.beginPath(); ctx.ellipse(x, y, rx, ry, -0.35, 0, TAU); ctx.fillStyle = 'rgba(255,250,238,0.42)'; ctx.fill();
  }
  ctx.restore();
  // contour + rim
  ctx.strokeStyle = rgba(pal.contour, 0.96); ctx.lineWidth = 1.9; ctx.stroke(upperPath);
  const rim: Pt[] = [{ x: -23, y: -14 }, { x: -19, y: -27 }, { x: -8, y: -33 }, { x: 5, y: -36 }, { x: 18, y: -35 }, { x: 29, y: -32 }, { x: 40, y: -28 }, { x: 51, y: -24 }, { x: 62, y: -19 }, { x: 72, y: -13 }, { x: 80, y: -7 }, { x: 84, y: 0 }];
  strokeOpen(ctx, rim, rgba(rimWarm(pal), 0.22), 5); strokeOpen(ctx, rim, rgba(rimWarm(pal), 0.82), 1.7);
  strokeOpen(ctx, [{ x: 4, y: 6 }, { x: 24, y: 6 }, { x: 38, y: 5 }, { x: 52, y: 7 }, { x: 66, y: 6 }, { x: 78, y: 8 }], 'rgba(10,8,6,0.74)', 1.7);
  // upper gum + teeth
  strokeOpen(ctx, [{ x: 12, y: 6 }, { x: 32, y: 5.5 }, { x: 52, y: 6 }, { x: 70, y: 7 }, { x: 82, y: 5.5 }], 'rgba(94,28,26,0.96)', 3.8);
  for (const [x, y, len, w, brk] of [[22, 6, 7, 3.6, 0], [30, 5.6, 8.5, 4.0, 0], [38, 5.4, 7, 3.8, 1], [46, 5.6, 9, 4.2, 0], [54, 6, 7.5, 3.8, 0], [62, 6, 9, 4.2, 0], [70, 7, 8, 4.0, 0], [77, 7, 7, 3.8, 0], [82, 6, 6, 3.4, 1]] as Array<[number, number, number, number, number]>) {
    paintTooth(ctx, x, y, PI / 2, len, w, pal, 1.6, 0.98, brk === 1);
  }
  // head quills (swept back from the crown)
  const qr = mulberry32(501 + h.frame * 17);
  for (let i = 0; i < 7; i++) {
    const bx = -14 + i * 3.4, by = -26 - i * 0.6;
    const ang = -2.55 - i * 0.07 + rrange(qr, -0.08, 0.08);
    const ql = 16 + i * 1.6;
    const tip = { x: bx + Math.cos(ang) * ql, y: by + Math.sin(ang) * ql };
    ctx.beginPath();
    ctx.moveTo(bx, by + 2.5);
    ctx.quadraticCurveTo(bx + Math.cos(ang) * ql * 0.55, by + Math.sin(ang) * ql * 0.55 - 2, tip.x, tip.y);
    ctx.quadraticCurveTo(bx + Math.cos(ang) * ql * 0.5 + 2, by + Math.sin(ang) * ql * 0.5 + 3, bx + 1.5, by + 4);
    ctx.closePath();
    ctx.fillStyle = rgba(i % 2 ? [86, 44, 24] : [58, 32, 18], 0.92);
    ctx.fill();
    ctx.strokeStyle = 'rgba(16,10,6,0.8)'; ctx.lineWidth = 1; ctx.stroke();
    strokeOpen(ctx, [{ x: bx + 1, y: by + 1 }, { x: bx + Math.cos(ang) * ql * 0.7, y: by + Math.sin(ang) * ql * 0.7 }], 'rgba(198,126,62,0.6)', 1.1);
  }
  // saliva when jaws open
  if (jawT > 0.4) {
    for (const [ax, ay, bx, by] of [[62, 9, 66, 7], [72, 9, 76, 8]] as Array<[number, number, number, number]>) {
      const b = rotLocal({ x: bx, y: by }, pivot, jawA);
      ctx.beginPath(); ctx.moveTo(ax, ay); ctx.quadraticCurveTo((ax + b.x) / 2, (ay + b.y) / 2 + 5, b.x, b.y);
      ctx.strokeStyle = 'rgba(228,242,244,0.44)'; ctx.lineWidth = 1.4; ctx.stroke();
    }
  }
  if (h.wound > 0.4) {
    strokeOpen(ctx, [{ x: 20, y: 8 }, { x: 24, y: 16 }, { x: 22, y: 23 }], 'rgba(116,18,18,0.62)', 2);
    strokeOpen(ctx, [{ x: 60, y: 9 }, { x: 62, y: 16 }], 'rgba(100,14,16,0.52)', 1.7);
  }
}

function drawRaptorQuills(ctx: CanvasRenderingContext2D, env: { samples: Sample[]; rng: () => number; pal: SkinPalette }): void {
  const { samples, rng } = env;
  const stroke = (s: Sample, k: number, len: number, back: number, col: RGB, alpha: number) => {
    const b = sp(s, k);
    const ang = Math.atan2(s.ty, s.tx) + PI + back;
    const tip = { x: b.x + Math.cos(ang) * len, y: b.y + Math.sin(ang) * len - len * 0.36 };
    ctx.beginPath();
    ctx.moveTo(b.x + s.nx * 3, b.y + s.ny * 3);
    ctx.quadraticCurveTo(b.x + Math.cos(ang) * len * 0.55 + s.nx * 4, b.y + Math.sin(ang) * len * 0.55 + s.ny * 4 - 2, tip.x, tip.y);
    ctx.quadraticCurveTo(b.x + Math.cos(ang) * len * 0.5 - s.nx * 2, b.y + Math.sin(ang) * len * 0.5 - s.ny * 2 + 3, b.x, b.y + 2);
    ctx.closePath();
    ctx.fillStyle = rgba(col, alpha);
    ctx.fill();
    ctx.strokeStyle = 'rgba(16,10,6,0.72)';
    ctx.lineWidth = 1;
    ctx.stroke();
  };
  // neck & shoulder quills
  for (let t = 0.64; t < 0.9; t += 0.032) {
    const s = atT(samples, t);
    const len = 12 + 10 * Math.sin((t - 0.64) * PI * 3.2) + rrange(rng, -2, 3);
    stroke(s, 0.9, Math.max(7, len), rrange(rng, 0.28, 0.5), rng() < 0.5 ? [72, 38, 22] : [122, 70, 36], 0.9);
    stroke(s, 0.82, Math.max(6, len * 0.72), rrange(rng, 0.4, 0.65), [48, 28, 16], 0.82);
  }
  // tail quills
  for (let t = 0.05; t < 0.3; t += 0.035) {
    const s = atT(samples, t);
    if (s.top < 4) continue;
    const len = 9 + 8 * Math.sin(t * 14 + 0.6) + rrange(rng, -1.5, 2);
    stroke(s, 0.92, Math.max(6, len), rrange(rng, 0.3, 0.55), rng() < 0.5 ? [86, 46, 24] : [140, 82, 40], 0.86);
  }
}

const RAPTOR_SPEC: TheropodSpec = {
  W: 400, H: 260, groundY: 234,
  spine: [
    [0.025, 0.585, 0.007, 0.007],
    [0.11, 0.565, 0.015, 0.017],
    [0.22, 0.54, 0.030, 0.034],
    [0.33, 0.50, 0.050, 0.058],
    [0.435, 0.47, 0.072, 0.082],
    [0.55, 0.46, 0.078, 0.094],
    [0.635, 0.415, 0.054, 0.064],
    [0.695, 0.345, 0.036, 0.040],
    [0.75, 0.265, 0.035, 0.038],
  ],
  tailRootIdx: 3, neckStartIdx: 6, hipPivot: [0.43, 0.47],
  hipNear: [0.4444, -0.36, -5, 0],
  hipFar: [0.46, -0.31, 12, -1],
  armRoot: [0.68, -0.62, 2, 2],
  leg: { thigh: 52, shin: 46, meta: 36, metaLean: 0.34 },
  thighW: [17, 21, 11],
  shinW: [11, 8, 5],
  metaW: [5, 5.5, 7],
  foot: { toeLen: 28, toeW: 5.5, clawLen: 10, angles: [-0.25, 0.02, 0.26], lenMul: [0.82, 1.0, 0.86], ys: [-4, -1, 2], sickle: true },
  arm: { upper: 14, fore: 12, w: 4.6, clawLen: 8.5, fingers: 3 },
  pal: RAPTOR_PAL,
  farDim: 0.28,
  contourLw: 1.9,
  skin: {
    scaleSpacing: 5.2, scaleSize: 2.4, scaleAlpha: 0.58, mottle: 24, wet: 0.95,
    bands: { count: 15, alpha: 0.58, reach: 0.52, width: 9, lean: -0.42 },
  },
  headScale: 1,
  head: drawRaptorHead,
  afterBody: drawRaptorQuills,
  scars: [
    { t: 0.54, k: 0.14, len: 30, ang: 0.7, alpha: 0.7 },
    { t: 0.64, k: 0.36, len: 18, ang: 0.9, alpha: 0.6 },
    { t: 0.38, k: 0.3, len: 22, ang: 1.0, alpha: 0.58 },
  ],
  woundSpots: [
    { t: 0.56, k: -0.06, len: 28, ang: 0.76, sev: 1 },
    { t: 0.66, k: 0.3, len: 18, ang: 0.9, sev: 0.9 },
  ],
  shadow: { x: 0.465, y: 0.932, rx: 0.34, ry: 0.056, alpha: 0.58 },
};

function raptorPoses(): Record<'idle' | 'walk' | 'run' | 'attack' | 'hurt' | 'roar' | 'limp' | 'death', DinoPose[]> {
  const RN: [number, number] = [202, 234];
  const RF: [number, number] = [236, 231];
  const idle: DinoPose[] = [
    { dx: 0, dy: 0, pitch: 0.02, neck: 0.03, head: 0.04, jaw: 0.06, tail: 0.04, arm: 0.2, nearFoot: RN, farFoot: RF },
    { dx: 1, dy: 1.8, pitch: 0.035, neck: 0.07, head: 0.07, jaw: 0.14, tail: 0.0, tailCurl: -0.08, arm: 0.14, nearFoot: RN, farFoot: RF },
  ];
  const walk: DinoPose[] = [0, 1, 2, 3].map((i) => {
    const p = i / 4;
    const near = gaitFoot(RN, p, 28, 16);
    const far = gaitFoot(RF, (p + 0.5) % 1, 28, 16);
    return {
      dx: 1.5 * Math.sin(TAU * p + 0.4), dy: 1.4 - 1.8 * Math.cos(TAU * 2 * p), pitch: 0.04 + 0.015 * Math.sin(TAU * p * 2),
      neck: 0.03 + 0.04 * Math.sin(TAU * p * 2 + 0.8), head: -0.02 + 0.05 * Math.sin(TAU * p * 2 + 1.7), jaw: 0.08,
      tail: 0.06 + 0.06 * Math.sin(TAU * p + 0.7), tailCurl: 0.16 * Math.sin(TAU * p + 0.2),
      nearFoot: near, farFoot: far, nearToe: near[1] < RN[1] - 2 ? 0.8 : 0, farToe: far[1] < RF[1] - 2 ? 0.8 : 0, arm: 0.22,
    };
  });
  const run: DinoPose[] = [0, 1, 2, 3].map((i) => {
    const p = i / 4;
    const near = gaitFoot(RN, p, 54, 31);
    const far = gaitFoot(RF, (p + 0.5) % 1, 54, 31);
    const bob = [2, 7, -2, -7][i];
    return {
      dx: 8 + 2 * Math.sin(TAU * p), dy: bob, pitch: 0.13 + 0.025 * Math.sin(TAU * p + 0.4),
      neck: -0.14 + 0.04 * Math.sin(TAU * p + 1), head: -0.02 + 0.05 * Math.sin(TAU * p + 1.8), jaw: 0.22,
      tail: 0.2 + 0.08 * Math.sin(TAU * p + 0.4), tailCurl: 0.24 * Math.sin(TAU * p + 0.1),
      nearFoot: near, farFoot: far, nearToe: near[1] < RN[1] - 4 ? 1.1 : 0.1, farToe: far[1] < RF[1] - 4 ? 1.1 : 0.1,
      arm: 0.48,
      dust: [{ x: near[0] - 12, y: 237, r: 16, a: 0.22 }, { x: far[0] - 18, y: 236, r: 14, a: 0.18 }],
    };
  });
  const attack: DinoPose[] = [
    { dx: -8, dy: -4, pitch: -0.06, neck: -0.1, head: -0.12, jaw: 0.34, tail: 0.12, arm: 0.72, nearFoot: [200, 234], farFoot: [238, 231], eye: 'fierce' },
    { dx: 8, dy: 3, pitch: 0.11, neck: 0.12, head: 0.05, headDx: 5, headDy: 2, jaw: 0.78, tail: 0.34, tailCurl: 0.1, arm: 0.28, nearFoot: [228, 234], farFoot: [206, 231], eye: 'fierce', dust: [{ x: 198, y: 238, r: 18, a: 0.24 }, { x: 246, y: 239, r: 14, a: 0.2 }] },
    { dx: 3, dy: 5, pitch: 0.07, neck: 0.06, head: 0.12, jaw: 0.38, tail: 0.18, tailCurl: 0.12, arm: 0.2, nearFoot: [220, 234], farFoot: [210, 232], eye: 'fierce' },
  ];
  const hurt: DinoPose[] = [
    { dx: -11, dy: 5, pitch: -0.08, neck: -0.18, head: -0.12, headDx: -3, jaw: 0.55, tail: -0.12, tailCurl: -0.2, nearFoot: [196, 228], farFoot: [238, 231], nearToe: 0.7, arm: 0.65, eye: 'pain', wound: 1, dust: [{ x: 186, y: 238, r: 15, a: 0.18 }] },
  ];
  const roar: DinoPose[] = [
    { dx: 0, dy: -2, pitch: -0.05, neck: -0.12, head: -0.16, jaw: 0.34, tail: 0.1, arm: 0.6, nearFoot: [198, 234], farFoot: [240, 231], eye: 'fierce' },
    { dx: -1, dy: -5, pitch: -0.1, neck: -0.22, head: -0.2, jaw: 0.86, tail: 0.18, tailCurl: 0.06, arm: 0.92, nearFoot: [194, 234], farFoot: [242, 231], eye: 'fierce', dust: [{ x: 186, y: 238, r: 16, a: 0.16 }] },
  ];
  const limp: DinoPose[] = [
    { dx: 0, dy: 4, pitch: 0.05, neck: 0.1, head: 0.12, jaw: 0.14, tail: -0.08, arm: 0.16, nearFoot: [216, 234], farFoot: [232, 231], eye: 'pain', wound: 0.85 },
    { dx: -2, dy: 6, pitch: 0.07, neck: 0.13, head: 0.14, jaw: 0.2, tail: -0.12, arm: 0.12, nearFoot: [200, 234], farFoot: [244, 228], farToe: 0.9, eye: 'pain', wound: 0.85, dust: [{ x: 236, y: 237, r: 12, a: 0.18 }] },
    { dx: 1, dy: 4, pitch: 0.04, neck: 0.09, head: 0.1, jaw: 0.12, tail: -0.06, arm: 0.16, nearFoot: [204, 227], nearToe: 0.9, farFoot: [236, 231], eye: 'pain', wound: 0.85 },
  ];
  const death: DinoPose[] = [
    { dx: -5, dy: 13, pitch: 0.11, neck: 0.14, head: 0.16, jaw: 0.44, tail: -0.04, arm: 0.35, nearFoot: [198, 234], farFoot: [242, 230], eye: 'pain', wound: 1, dust: [{ x: 184, y: 238, r: 18, a: 0.22 }] },
    {
      spineOverride: [[0.03, 0.76], [0.11, 0.75], [0.21, 0.72], [0.32, 0.68], [0.42, 0.66], [0.53, 0.65], [0.63, 0.65], [0.69, 0.67], [0.74, 0.70]],
      neck: 0.1, head: 0.36, jaw: 0.34, eye: 'pain', wound: 1,
      shadow: { x: 0.48 * 400, y: 0.935 * 260, rx: 0.38 * 400, ry: 0.062 * 260, alpha: 0.6 },
      blood: [{ x: 236, y: 232, rx: 34, ry: 8, a: 0.62 }],
      legNearOverride: { hip: { x: 185, y: 184 }, knee: { x: 238, y: 214 }, ankle: { x: 206, y: 222 }, foot: { x: 242, y: 238 } },
      legFarOverride: { hip: { x: 212, y: 180 }, knee: { x: 262, y: 210 }, ankle: { x: 230, y: 219 }, foot: { x: 268, y: 236 } },
      dust: [{ x: 180, y: 240, r: 20, a: 0.24 }],
    },
    {
      spineOverride: [[0.03, 0.86], [0.11, 0.85], [0.21, 0.82], [0.31, 0.78], [0.41, 0.75], [0.52, 0.735], [0.61, 0.725], [0.67, 0.72], [0.71, 0.70]],
      neck: 0.08, head: 0.34, jaw: 0.08, headDx: 2, headDy: 2, eye: 'dead', wound: 1,
      shadow: { x: 0.5 * 400, y: 0.945 * 260, rx: 0.42 * 400, ry: 0.05 * 260, alpha: 0.6 },
      blood: [{ x: 252, y: 232, rx: 38, ry: 8, a: 0.7 }, { x: 196, y: 233, rx: 26, ry: 6, a: 0.5 }],
      legNearOverride: { hip: { x: 156, y: 204 }, knee: { x: 206, y: 224 }, ankle: { x: 178, y: 227 }, foot: { x: 212, y: 231 } },
      legFarOverride: { hip: { x: 182, y: 200 }, knee: { x: 232, y: 220 }, ankle: { x: 202, y: 225 }, foot: { x: 238, y: 229 } },
    },
  ];
  return { idle, walk, run, attack, hurt, roar, limp, death };
}

/* ============================================================================
 * 9. DILOPHOSAURUS (420×270) — green-brown, twin crests, flaring neck frill, venom
 * ========================================================================== */

const DILO_PAL: SkinPalette = {
  base: [92, 102, 52],
  dark: [24, 30, 17],
  light: [172, 172, 90],
  belly: [168, 158, 98],
  stripe: [34, 40, 21],
  accent: [238, 168, 58],
  claw: [30, 25, 17],
  mouth: [80, 23, 23],
  tongue: [150, 48, 44],
  tooth: [232, 218, 178],
  wet: [255, 242, 208],
  rim: [116, 180, 176],
  contour: [11, 12, 8],
};

function drawDiloHead(ctx: CanvasRenderingContext2D, h: HeadCtx): void {
  const { pal } = h;
  const rng = mulberry32(h.frame * 139 + 9103);
  const jawT = clamp(h.jaw, 0, 1);
  const jawA = jawT * 0.58;
  const pivot = { x: 0, y: 5 };
  const upper: Pt[] = [
    { x: -18, y: 2 }, { x: -23, y: -9 }, { x: -20, y: -20 }, { x: -11, y: -27 }, { x: 1, y: -29 },
    { x: 13, y: -28 }, { x: 26, y: -24 }, { x: 39, y: -20 }, { x: 52, y: -16 }, { x: 64, y: -11 },
    { x: 74, y: -5 }, { x: 81, y: 1 }, { x: 82, y: 6 }, { x: 76, y: 9 }, { x: 64, y: 7 },
    { x: 51, y: 8 }, { x: 38, y: 6 }, { x: 24, y: 7 }, { x: 10, y: 6 }, { x: -4, y: 7 }, { x: -12, y: 5 },
  ];
  const lower: Pt[] = [
    { x: -10, y: 7 }, { x: -2, y: 13 }, { x: 10, y: 18 }, { x: 24, y: 22 }, { x: 40, y: 24 }, { x: 54, y: 23 },
    { x: 64, y: 19 }, { x: 73, y: 13 }, { x: 80, y: 8 }, { x: 78, y: 4 }, { x: 68, y: 6 }, { x: 54, y: 8 },
    { x: 40, y: 8 }, { x: 24, y: 7 }, { x: 10, y: 7 }, { x: 0, y: 6 },
  ];
  const upperPath = pathFromSmooth(upper, true, 8);
  const lowerPath = pathFromSmooth(lower, true, 8);

  // ---- crests (far first, then near) — drawn behind the skull top ----
  const crestFar: Pt[] = [{ x: 6, y: -27 }, { x: 10, y: -42 }, { x: 22, y: -51 }, { x: 38, y: -51 }, { x: 49, y: -43 }, { x: 50, y: -32 }, { x: 42, y: -26 }, { x: 24, y: -25 }];
  const crestNear: Pt[] = [{ x: 10, y: -24 }, { x: 15, y: -41 }, { x: 28, y: -49 }, { x: 46, y: -48 }, { x: 58, y: -39 }, { x: 59, y: -26 }, { x: 48, y: -20 }, { x: 28, y: -20 }];
  // far crest
  fillBlob(ctx, crestFar, rgba([112, 48, 24], 1), { color: rgba(pal.contour, 0.92), lw: 1.8 }, 8);
  // near crest with bands
  const cg = ctx.createLinearGradient(14, -50, 54, -20);
  cg.addColorStop(0, 'rgb(214, 100, 38)'); cg.addColorStop(0.45, 'rgb(196, 84, 32)'); cg.addColorStop(1, 'rgb(120, 48, 24)');
  ctx.fillStyle = cg; traceSmooth(ctx, crestNear, true, 8); ctx.fill();
  ctx.save(); traceSmooth(ctx, crestNear, true, 8); ctx.clip();
  for (let i = 0; i < 7; i++) {
    const x = 17 + i * 6.6;
    ctx.beginPath();
    ctx.moveTo(x, -52); ctx.quadraticCurveTo(x + 4, -38, x + 2, -19);
    ctx.lineTo(x + 6, -19); ctx.quadraticCurveTo(x + 8, -38, x + 5, -52);
    ctx.closePath();
    ctx.fillStyle = rgba([244, 194, 70], 0.7); ctx.fill();
  }
  const ch = ctx.createLinearGradient(18, -50, 34, -26);
  ch.addColorStop(0, 'rgba(255,236,180,0.55)'); ch.addColorStop(0.5, 'rgba(255,210,130,0.12)'); ch.addColorStop(1, 'rgba(60,20,10,0.3)');
  ctx.fillStyle = ch; ctx.fillRect(0, -56, 80, 44);
  ctx.restore();
  ctx.strokeStyle = rgba(pal.contour, 0.94); ctx.lineWidth = 1.9; traceSmooth(ctx, crestNear, true, 8); ctx.stroke();
  strokeOpen(ctx, [{ x: 16, y: -43 }, { x: 28, y: -48 }, { x: 44, y: -46 }], 'rgba(255,236,190,0.68)', 1.8);

  // ---- mouth cavity + tongue ----
  if (jawT > 0.02) {
    const lipU: Pt[] = [{ x: 6, y: 7 }, { x: 24, y: 7 }, { x: 44, y: 7 }, { x: 60, y: 8 }, { x: 74, y: 9 }, { x: 80, y: 6 }];
    const lipL: Pt[] = [{ x: 10, y: 7 }, { x: 24, y: 7 }, { x: 40, y: 8 }, { x: 56, y: 8 }, { x: 68, y: 6 }, { x: 78, y: 4 }];
    const lowRot = lipL.map((p) => rotLocal(p, pivot, jawA));
    ctx.beginPath(); ctx.moveTo(2, 6);
    for (const p of lipU) ctx.lineTo(p.x, p.y);
    ctx.lineTo(lowRot[lowRot.length - 1].x, lowRot[lowRot.length - 1].y);
    for (let i = lowRot.length - 2; i >= 0; i--) ctx.lineTo(lowRot[i].x, lowRot[i].y);
    ctx.closePath();
    const mg = ctx.createLinearGradient(0, 7, 60, 46);
    mg.addColorStop(0, 'rgba(20,5,7,1)'); mg.addColorStop(0.5, 'rgba(82,22,22,1)'); mg.addColorStop(1, 'rgba(120,40,36,1)');
    ctx.fillStyle = mg; ctx.fill();
    ctx.save(); ctx.translate(pivot.x, pivot.y); ctx.rotate(jawA); ctx.translate(-pivot.x, -pivot.y);
    fillBlob(ctx, [{ x: 10, y: 6 }, { x: 28, y: 7 }, { x: 48, y: 8 }, { x: 64, y: 7 }, { x: 68, y: 4 }, { x: 62, y: 12 }, { x: 44, y: 14 }, { x: 26, y: 13 }, { x: 12, y: 10 }], rgba(pal.tongue, 1), { color: 'rgba(44,12,14,0.8)', lw: 1.2 }, 6);
    ctx.restore();
  }
  // ---- lower jaw ----
  ctx.save(); ctx.translate(pivot.x, pivot.y); ctx.rotate(jawA); ctx.translate(-pivot.x, -pivot.y);
  const lg = ctx.createLinearGradient(8, 2, 16, 26);
  lg.addColorStop(0, rgba(shade(pal.dark, -0.1), 1)); lg.addColorStop(0.5, rgba(shade(pal.base, -0.26), 1));
  lg.addColorStop(0.82, rgba(shade(pal.belly, -0.1), 1)); lg.addColorStop(1, rgba(shade(pal.light, 0.06), 1));
  ctx.fillStyle = lg; ctx.fill(lowerPath);
  ctx.save(); ctx.clip(lowerPath);
  const cg2 = ctx.createLinearGradient(0, 12, 0, 26);
  cg2.addColorStop(0, rgba(pal.belly, 0)); cg2.addColorStop(1, rgba(pal.belly, 0.46));
  ctx.fillStyle = cg2; ctx.fillRect(-12, 2, 110, 32);
  paintBlobScales(ctx, rng, 0, 6, 80, 25, 34, 1.2, 2.4, pal, 0.52);
  strokeOpen(ctx, [{ x: 8, y: 15 }, { x: 28, y: 21 }, { x: 52, y: 23 }, { x: 70, y: 16 }], 'rgba(14,12,8,0.36)', 1.6);
  strokeOpen(ctx, [{ x: 30, y: 22 }, { x: 52, y: 23.5 }, { x: 66, y: 19 }], rgba(pal.wet, 0.36), 1.8);
  if (h.wound > 0.02) paintWound(ctx, 42, 13, 0.18, 20, rng, pal, { severity: h.wound * 0.9, streakLen: 10 });
  ctx.restore();
  ctx.strokeStyle = rgba(pal.contour, 0.94); ctx.lineWidth = 1.9; ctx.stroke(lowerPath);
  strokeOpen(ctx, [{ x: 18, y: 16 }, { x: 42, y: 24 }, { x: 60, y: 22 }, { x: 74, y: 14 }], rgba(pal.rim, 0.34), 1.3);
  strokeOpen(ctx, [{ x: 20, y: 12 }, { x: 46, y: 16 }, { x: 66, y: 15 }, { x: 78, y: 8 }], 'rgba(92,28,26,0.95)', 4.2);
  for (const [x, y, len, w] of [[24, 9, 5, 3.2], [32, 10, 6, 3.4], [40, 10, 5, 3.2], [48, 10, 6.5, 3.6], [56, 9, 5.5, 3.4], [64, 8, 6.5, 3.6], [72, 7, 5, 3.2], [78, 6, 4.5, 3]] as Array<[number, number, number, number]>) {
    paintTooth(ctx, x, y, -PI / 2, len, w, pal, -1.6, 0.96, false);
  }
  ctx.restore();

  // ---- upper skull ----
  const ug = ctx.createLinearGradient(14, -32, 4, 13);
  ug.addColorStop(0, rgba(shade(pal.light, 0.08), 1)); ug.addColorStop(0.3, rgba(shade(pal.base, 0.1), 1));
  ug.addColorStop(0.62, rgba(shade(pal.base, -0.26), 1)); ug.addColorStop(0.86, rgba(shade(pal.dark, 0.08), 1)); ug.addColorStop(1, rgba(shade(pal.dark, 0.2), 1));
  ctx.fillStyle = ug; ctx.fill(upperPath);
  ctx.save(); ctx.clip(upperPath);
  for (const [x, y, r, a, c] of [[10, -18, 16, 0.3, pal.stripe], [36, -18, 15, 0.28, pal.stripe], [58, -13, 13, 0.28, pal.stripe], [26, -9, 14, 0.2, pal.light], [48, -8, 12, 0.18, pal.light], [72, -5, 9, 0.26, shade(pal.dark, 0.06)], [6, -26, 12, 0.22, pal.light]] as Array<[number, number, number, number, RGB]>) {
    const gg = ctx.createRadialGradient(x, y, 0, x, y, r);
    gg.addColorStop(0, rgba(c, a)); gg.addColorStop(1, rgba(c, 0));
    ctx.fillStyle = gg; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
  }
  paintBlobScales(ctx, rng, -14, -30, 82, 8, 74, 1.2, 2.9, pal, 0.56, (x, y) => (Math.hypot(x - 24, y + 20) < 12 ? 0.6 : 1));
  // dark mask stripe
  ctx.beginPath(); ctx.moveTo(12, -25); ctx.quadraticCurveTo(38, -21, 62, -10); ctx.lineTo(79, -3); ctx.lineTo(79, 3); ctx.quadraticCurveTo(54, -6, 30, -14); ctx.quadraticCurveTo(18, -17, 8, -18); ctx.closePath();
  ctx.fillStyle = rgba(pal.stripe, 0.55); ctx.fill();
  // brow
  fillBlob(ctx, [{ x: 10, y: -25 }, { x: 20, y: -31 }, { x: 33, y: -28 }, { x: 39, y: -22 }, { x: 28, y: -22 }, { x: 16, y: -22 }], rgba(shade(pal.light, 0.24), 0.48));
  strokeOpen(ctx, [{ x: 12, y: -25 }, { x: 24, y: -30 }, { x: 35, y: -26 }], rgba(rimWarm(pal), 0.66), 1.8);
  strokeOpen(ctx, [{ x: 14, y: -22 }, { x: 28, y: -24 }, { x: 37, y: -21 }], 'rgba(10,8,6,0.62)', 2.1);
  // eye
  const sock = ctx.createRadialGradient(24, -20, 2, 24, -20, 12);
  sock.addColorStop(0, 'rgba(9,7,5,0.95)'); sock.addColorStop(0.65, 'rgba(12,9,6,0.62)'); sock.addColorStop(1, 'rgba(12,9,6,0)');
  ctx.fillStyle = sock; ctx.beginPath(); ctx.ellipse(24, -20, 12, 9.5, -0.1, 0, TAU); ctx.fill();
  paintEye(ctx, 24, -20, 5, { iris: [246, 196, 58], state: h.eye, glow: 0.5, look: 0.3, lidColor: [86, 88, 44] });
  // nostril
  ctx.save(); ctx.translate(72, -5); ctx.rotate(-0.35);
  ctx.beginPath(); ctx.ellipse(0, 0, 3.2, 1.6, 0, 0, TAU); ctx.fillStyle = 'rgba(9,7,5,0.94)'; ctx.fill();
  ctx.beginPath(); ctx.ellipse(0, 0, 4.2, 2.3, 0, PI * 0.94, PI * 1.96); ctx.strokeStyle = rgba(rimWarm(pal), 0.6); ctx.lineWidth = 1.3; ctx.stroke();
  ctx.restore();
  for (const [x0, y0, x1, y1] of [[42, -20, 41, -11], [52, -16, 51, -8], [62, -12, 61, -5]] as Array<[number, number, number, number]>) {
    strokeOpen(ctx, [{ x: x0, y: y0 }, { x: x0 + 1, y: (y0 + y1) / 2 }, { x: x1, y: y1 }], 'rgba(12,9,6,0.42)', 1.4);
  }
  paintScar(ctx, 54, -12, 1.0, 20, rng, pal, 0.72);
  paintScar(ctx, 34, -26, 0.7, 11, rng, pal, 0.58);
  if (h.wound > 0.02) {
    paintWound(ctx, 42, -11, 0.5, 22, rng, pal, { severity: h.wound, streakLen: 18 });
    paintWound(ctx, 66, -8, 0.35, 13, rng, pal, { severity: h.wound * 0.9, streakLen: 12 });
  }
  strokeOpen(ctx, [{ x: 4, y: -27 }, { x: 16, y: -29 }, { x: 30, y: -25 }], 'rgba(255,248,232,0.44)', 2);
  strokeOpen(ctx, [{ x: 44, y: -21 }, { x: 60, y: -14 }, { x: 74, y: -7 }], 'rgba(255,248,232,0.44)', 2.2);
  for (const [x, y, rx, ry] of [[14, -26, 4, 1.6], [50, -17, 5, 1.8], [68, -8, 4, 1.6]] as Array<[number, number, number, number]>) {
    ctx.beginPath(); ctx.ellipse(x, y, rx, ry, -0.35, 0, TAU); ctx.fillStyle = 'rgba(255,250,238,0.42)'; ctx.fill();
  }
  ctx.restore();
  // contour + rim
  ctx.strokeStyle = rgba(pal.contour, 0.96); ctx.lineWidth = 1.9; ctx.stroke(upperPath);
  const rim: Pt[] = [{ x: -22, y: -13 }, { x: -18, y: -24 }, { x: -8, y: -29 }, { x: 4, y: -30 }, { x: 17, y: -29 }, { x: 29, y: -25 }, { x: 42, y: -21 }, { x: 55, y: -17 }, { x: 66, y: -12 }, { x: 75, y: -6 }, { x: 81, y: 0 }];
  strokeOpen(ctx, rim, rgba(rimWarm(pal), 0.22), 5); strokeOpen(ctx, rim, rgba(rimWarm(pal), 0.8), 1.7);
  strokeOpen(ctx, [{ x: 4, y: 7 }, { x: 24, y: 7 }, { x: 38, y: 6 }, { x: 51, y: 8 }, { x: 64, y: 7 }, { x: 76, y: 9 }], 'rgba(10,8,6,0.74)', 1.7);
  strokeOpen(ctx, [{ x: 12, y: 7 }, { x: 32, y: 6.4 }, { x: 52, y: 7 }, { x: 70, y: 8 }, { x: 80, y: 6.5 }], 'rgba(94,28,26,0.95)', 3.8);
  for (const [x, y, len, w, brk] of [[22, 7, 6, 3.4, 0], [30, 6.6, 7.5, 3.8, 0], [38, 6.4, 6.5, 3.6, 1], [46, 6.6, 8, 4.0, 0], [54, 7, 7, 3.6, 0], [62, 7, 8, 4.0, 0], [70, 8, 7.5, 3.8, 0], [77, 8, 6.5, 3.6, 0], [81, 7, 5.5, 3.2, 1]] as Array<[number, number, number, number, number]>) {
    paintTooth(ctx, x, y, PI / 2, len, w, pal, 1.5, 0.98, brk === 1);
  }
  // venom spray from the mouth on attack frames
  if ((h.pose.spit ?? 0) > 0.05) {
    const sp = clamp(h.pose.spit ?? 0, 0, 1);
    const sr = mulberry32(777 + h.frame * 13);
    for (let i = 0; i < 12; i++) {
      const t = i / 12;
      const x = 82 + t * 20 + rrange(sr, -2, 3);
      const y = 8 + Math.sin(t * 6 + i) * 3 + rrange(sr, 3, 12) * (0.4 + t * 0.6);
      const r = rrange(sr, 1.2, 3.2) * (0.6 + sp * 0.6);
      const g = ctx.createRadialGradient(x, y, 0, x, y, r * 2.6);
      g.addColorStop(0, `rgba(214, 236, 120, ${0.8 * sp})`);
      g.addColorStop(0.45, `rgba(168, 200, 74, ${0.5 * sp})`);
      g.addColorStop(1, 'rgba(140, 170, 60, 0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r * 2.6, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.arc(x, y, r * 0.7, 0, TAU); ctx.fillStyle = `rgba(238, 248, 180, ${0.85 * sp})`; ctx.fill();
    }
    for (let i = 0; i < 3; i++) {
      const y0 = 10 + i * 3;
      const pts: Pt[] = [];
      for (let j = 0; j < 5; j++) pts.push({ x: 82 + j * 4, y: y0 + j * (0.6 + i * 0.4) + Math.sin(j * 1.3 + i) * 2 });
      tracePts(ctx, pts, false);
      ctx.strokeStyle = `rgba(214, 236, 140, ${0.34 * sp})`; ctx.lineWidth = 2.2; ctx.stroke();
    }
  }
  if (h.wound > 0.4) {
    strokeOpen(ctx, [{ x: 20, y: 9 }, { x: 24, y: 17 }, { x: 22, y: 24 }], 'rgba(116,18,18,0.62)', 2);
    strokeOpen(ctx, [{ x: 60, y: 10 }, { x: 62, y: 17 }], 'rgba(100,14,16,0.52)', 1.7);
  }
}

function drawDiloFrill(ctx: CanvasRenderingContext2D, env: { samples: Sample[]; rng: () => number; pal: SkinPalette; head: { x: number; y: number; rot: number }; pose: DinoPose }): void {
  const frill = clamp(env.pose.frill ?? 0.12, 0, 1);
  const cx = env.head.x - 14;
  const cy = env.head.y + 12;
  const R = 24 + frill * 46;
  const a0 = -3.05, a1 = -0.28;
  const N = 11;
  const rng = mulberry32(3301 + Math.round(frill * 100));
  // fan polygon
  ctx.save();
  ctx.translate(cx, cy);
  ctx.beginPath();
  const outer: Pt[] = [], inner: Pt[] = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const a = lerp(a0, a1, t);
    const sc = 1 - 0.1 * Math.abs(Math.sin(t * PI * 5));
    const rr = R * (0.92 + 0.1 * Math.sin(t * PI * 5 + 0.4)) * sc;
    outer.push({ x: Math.cos(a) * rr, y: Math.sin(a) * rr });
    inner.push({ x: Math.cos(a) * R * 0.42, y: Math.sin(a) * R * 0.42 });
  }
  ctx.moveTo(outer[0].x, outer[0].y);
  for (let i = 1; i <= N; i++) ctx.lineTo(outer[i].x, outer[i].y);
  for (let i = N; i >= 0; i--) ctx.lineTo(inner[i].x, inner[i].y);
  ctx.closePath();
  const g = ctx.createRadialGradient(0, 0, R * 0.3, 0, 0, R * 1.05);
  g.addColorStop(0, 'rgb(214, 132, 52)');
  g.addColorStop(0.55, 'rgb(190, 96, 40)');
  g.addColorStop(0.86, 'rgb(128, 56, 26)');
  g.addColorStop(1, 'rgb(72, 32, 16)');
  ctx.fillStyle = g; ctx.fill();
  ctx.save(); ctx.clip();
  // yellow rays / bands
  for (let i = 0; i < N; i += 2) {
    const a = lerp(a0, a1, (i + 0.5) / N);
    ctx.beginPath();
    ctx.moveTo(Math.cos(a - 0.07) * R * 0.42, Math.sin(a - 0.07) * R * 0.42);
    ctx.lineTo(Math.cos(a - 0.09) * R * 1.02, Math.sin(a - 0.09) * R * 1.02);
    ctx.lineTo(Math.cos(a + 0.09) * R * 1.02, Math.sin(a + 0.09) * R * 1.02);
    ctx.lineTo(Math.cos(a + 0.07) * R * 0.42, Math.sin(a + 0.07) * R * 0.42);
    ctx.closePath();
    ctx.fillStyle = `rgba(244, 186, 72, ${0.5 + 0.18 * frill})`; ctx.fill();
  }
  // dark eye-spots / blotches
  for (let i = 0; i < 9; i++) {
    const a = rrange(rng, a0 + 0.1, a1 - 0.1);
    const rr = rrange(rng, 0.55, 0.9) * R;
    ctx.beginPath(); ctx.ellipse(Math.cos(a) * rr, Math.sin(a) * rr, rrange(rng, 3, 6.5), rrange(rng, 2, 4), a + PI / 2, 0, TAU);
    ctx.fillStyle = 'rgba(68, 28, 16, 0.58)'; ctx.fill();
    ctx.beginPath(); ctx.ellipse(Math.cos(a) * rr - 1, Math.sin(a) * rr - 1, 1.8, 1.2, a, 0, TAU);
    ctx.fillStyle = 'rgba(255, 224, 150, 0.5)'; ctx.fill();
  }
  ctx.restore();
  // ribs + rim
  for (let i = 0; i <= N; i++) {
    const a = lerp(a0, a1, i / N);
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * R * 0.42, Math.sin(a) * R * 0.42);
    ctx.lineTo(Math.cos(a) * R * 0.96, Math.sin(a) * R * 0.96);
    ctx.strokeStyle = 'rgba(64, 26, 14, 0.6)'; ctx.lineWidth = 1.8; ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * R * 0.44, Math.sin(a) * R * 0.44);
    ctx.lineTo(Math.cos(a) * R * 0.93, Math.sin(a) * R * 0.93);
    ctx.strokeStyle = 'rgba(255, 214, 140, 0.32)'; ctx.lineWidth = 0.9; ctx.stroke();
  }
  ctx.strokeStyle = rgba(env.pal.contour, 0.9); ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(outer[0].x, outer[0].y);
  for (let i = 1; i <= N; i++) ctx.lineTo(outer[i].x, outer[i].y);
  ctx.stroke();
  ctx.restore();
}

const DILO_SPEC: TheropodSpec = {
  W: 420, H: 270, groundY: 243,
  spine: [
    [0.025, 0.60, 0.007, 0.007],
    [0.11, 0.585, 0.016, 0.018],
    [0.22, 0.555, 0.032, 0.036],
    [0.33, 0.515, 0.050, 0.058],
    [0.44, 0.48, 0.070, 0.080],
    [0.555, 0.47, 0.076, 0.090],
    [0.64, 0.42, 0.050, 0.060],
    [0.698, 0.365, 0.036, 0.040],
    [0.748, 0.30, 0.035, 0.038],
  ],
  tailRootIdx: 3, neckStartIdx: 6, hipPivot: [0.43, 0.48],
  hipNear: [0.4444, -0.36, -5, 0],
  hipFar: [0.465, -0.31, 16, -1],
  armRoot: [0.69, -0.62, 2, 2],
  leg: { thigh: 55, shin: 48, meta: 38, metaLean: 0.32 },
  thighW: [18, 22, 12],
  shinW: [12, 9, 5.5],
  metaW: [5.5, 6, 7.5],
  foot: { toeLen: 30, toeW: 5.8, clawLen: 11, angles: [-0.24, 0.02, 0.25], lenMul: [0.82, 1.0, 0.86], ys: [-4, -1, 2] },
  arm: { upper: 15, fore: 12, w: 4.8, clawLen: 8.5, fingers: 3 },
  pal: DILO_PAL,
  farDim: 0.28,
  contourLw: 1.9,
  skin: {
    scaleSpacing: 5.4, scaleSize: 2.4, scaleAlpha: 0.56, mottle: 26, wet: 0.95,
    bands: { count: 11, alpha: 0.42, reach: 0.55, width: 14, lean: -0.4 },
  },
  headScale: 1,
  head: drawDiloHead,
  behindHead: drawDiloFrill,
  scars: [
    { t: 0.53, k: 0.12, len: 30, ang: 0.7, alpha: 0.68 },
    { t: 0.65, k: 0.34, len: 18, ang: 0.9, alpha: 0.58 },
  ],
  woundSpots: [
    { t: 0.56, k: -0.06, len: 28, ang: 0.76, sev: 1 },
    { t: 0.66, k: 0.3, len: 18, ang: 0.9, sev: 0.9 },
  ],
  shadow: { x: 0.47, y: 0.932, rx: 0.34, ry: 0.055, alpha: 0.56 },
};

function diloPoses(): Record<'idle' | 'walk' | 'run' | 'attack' | 'hurt' | 'roar' | 'limp' | 'death', DinoPose[]> {
  const DN: [number, number] = [212, 243];
  const DF: [number, number] = [246, 240];
  const idle: DinoPose[] = [
    { dx: 0, dy: 0, pitch: 0.02, neck: 0.02, head: 0.04, jaw: 0.05, tail: 0.04, arm: 0.16, frill: 0.12, nearFoot: DN, farFoot: DF },
    { dx: 1, dy: 1.8, pitch: 0.03, neck: 0.06, head: 0.06, jaw: 0.13, tail: 0.0, tailCurl: -0.08, arm: 0.1, frill: 0.18, nearFoot: DN, farFoot: DF },
  ];
  const walk: DinoPose[] = [0, 1, 2, 3].map((i) => {
    const p = i / 4;
    const near = gaitFoot(DN, p, 29, 16);
    const far = gaitFoot(DF, (p + 0.5) % 1, 29, 16);
    return {
      dx: 1.5 * Math.sin(TAU * p + 0.4), dy: 1.5 - 1.8 * Math.cos(TAU * 2 * p), pitch: 0.03 + 0.015 * Math.sin(TAU * p * 2),
      neck: 0.03 + 0.045 * Math.sin(TAU * p * 2 + 0.8), head: -0.02 + 0.05 * Math.sin(TAU * p * 2 + 1.7), jaw: 0.09,
      tail: 0.06 + 0.06 * Math.sin(TAU * p + 0.7), tailCurl: 0.15 * Math.sin(TAU * p + 0.2),
      nearFoot: near, farFoot: far, nearToe: near[1] < DN[1] - 2 ? 0.8 : 0, farToe: far[1] < DF[1] - 2 ? 0.8 : 0, arm: 0.18, frill: 0.18,
    };
  });
  const run: DinoPose[] = [0, 1, 2, 3].map((i) => {
    const p = i / 4;
    const near = gaitFoot(DN, p, 50, 28);
    const far = gaitFoot(DF, (p + 0.5) % 1, 50, 28);
    const bob = [2, 6, -2, -6][i];
    return {
      dx: 7 + 2 * Math.sin(TAU * p), dy: bob, pitch: 0.11 + 0.02 * Math.sin(TAU * p + 0.4),
      neck: -0.12 + 0.04 * Math.sin(TAU * p + 1), head: -0.02 + 0.05 * Math.sin(TAU * p + 1.8), jaw: 0.22,
      tail: 0.18 + 0.07 * Math.sin(TAU * p + 0.4), tailCurl: 0.22 * Math.sin(TAU * p + 0.1),
      nearFoot: near, farFoot: far, nearToe: near[1] < DN[1] - 4 ? 1.1 : 0.1, farToe: far[1] < DF[1] - 4 ? 1.1 : 0.1, arm: 0.35, frill: 0.28,
      dust: [{ x: near[0] - 12, y: 246, r: 16, a: 0.2 }, { x: far[0] - 18, y: 245, r: 14, a: 0.16 }],
    };
  });
  const attack: DinoPose[] = [
    { dx: -9, dy: -3, pitch: -0.05, neck: -0.1, head: -0.12, jaw: 0.28, tail: 0.12, arm: 0.6, frill: 0.6, nearFoot: [210, 243], farFoot: [248, 240], eye: 'fierce' },
    { dx: 5, dy: 2, pitch: 0.06, neck: 0.1, head: 0.08, headDx: 4, headDy: 2, jaw: 0.74, tail: 0.26, tailCurl: 0.08, arm: 0.25, frill: 1, spit: 1, nearFoot: [236, 243], farFoot: [224, 240], eye: 'fierce', dust: [{ x: 206, y: 247, r: 18, a: 0.24 }] },
    { dx: 2, dy: 4, pitch: 0.04, neck: 0.06, head: 0.08, jaw: 0.44, tail: 0.14, tailCurl: 0.1, arm: 0.2, frill: 0.86, spit: 0.38, nearFoot: [230, 243], farFoot: [226, 241], eye: 'fierce' },
  ];
  const hurt: DinoPose[] = [
    { dx: -12, dy: 5, pitch: -0.07, neck: -0.17, head: -0.11, headDx: -4, jaw: 0.52, tail: -0.12, tailCurl: -0.2, nearFoot: [206, 238], farFoot: [250, 240], nearToe: 0.7, arm: 0.6, frill: 0.42, eye: 'pain', wound: 1, dust: [{ x: 194, y: 247, r: 15, a: 0.18 }] },
  ];
  const roar: DinoPose[] = [
    { dx: -1, dy: -2, pitch: -0.03, neck: -0.1, head: -0.14, jaw: 0.36, tail: 0.1, arm: 0.6, frill: 0.8, nearFoot: [208, 243], farFoot: [250, 240], eye: 'fierce' },
    { dx: -2, dy: -5, pitch: -0.06, neck: -0.18, head: -0.2, jaw: 0.84, tail: 0.18, tailCurl: 0.06, arm: 0.9, frill: 1, nearFoot: [204, 243], farFoot: [252, 240], eye: 'fierce', dust: [{ x: 194, y: 247, r: 16, a: 0.16 }] },
  ];
  const limp: DinoPose[] = [
    { dx: 0, dy: 4, pitch: 0.05, neck: 0.1, head: 0.12, jaw: 0.14, tail: -0.08, arm: 0.14, frill: 0.2, nearFoot: [226, 243], farFoot: [242, 240], eye: 'pain', wound: 0.85 },
    { dx: -2, dy: 6, pitch: 0.07, neck: 0.13, head: 0.14, jaw: 0.2, tail: -0.12, arm: 0.1, frill: 0.22, nearFoot: [210, 243], farFoot: [254, 237], farToe: 0.9, eye: 'pain', wound: 0.85, dust: [{ x: 246, y: 246, r: 12, a: 0.18 }] },
    { dx: 1, dy: 4, pitch: 0.04, neck: 0.09, head: 0.1, jaw: 0.12, tail: -0.06, arm: 0.14, frill: 0.2, nearFoot: [214, 236], nearToe: 0.9, farFoot: [246, 240], eye: 'pain', wound: 0.85 },
  ];
  const death: DinoPose[] = [
    { dx: -6, dy: 13, pitch: 0.11, neck: 0.13, head: 0.15, jaw: 0.42, tail: -0.04, arm: 0.3, frill: 0.4, nearFoot: [208, 243], farFoot: [250, 239], eye: 'pain', wound: 1, dust: [{ x: 194, y: 247, r: 18, a: 0.22 }] },
    {
      spineOverride: [[0.03, 0.76], [0.11, 0.75], [0.21, 0.72], [0.32, 0.68], [0.42, 0.66], [0.53, 0.65], [0.63, 0.65], [0.69, 0.67], [0.74, 0.70]],
      neck: 0.1, head: 0.36, jaw: 0.32, eye: 'pain', wound: 1, frill: 0.52,
      shadow: { x: 0.48 * 420, y: 0.935 * 270, rx: 0.38 * 420, ry: 0.06 * 270, alpha: 0.6 },
      blood: [{ x: 248, y: 240, rx: 36, ry: 8, a: 0.62 }],
      legNearOverride: { hip: { x: 185, y: 184 }, knee: { x: 238, y: 214 }, ankle: { x: 206, y: 222 }, foot: { x: 242, y: 238 } },
      legFarOverride: { hip: { x: 212, y: 180 }, knee: { x: 262, y: 210 }, ankle: { x: 230, y: 219 }, foot: { x: 268, y: 236 } },
      dust: [{ x: 190, y: 248, r: 20, a: 0.24 }],
    },
    {
      spineOverride: [[0.03, 0.86], [0.11, 0.85], [0.21, 0.82], [0.31, 0.78], [0.41, 0.75], [0.52, 0.73], [0.61, 0.715], [0.67, 0.705], [0.72, 0.70]],
      neck: 0.08, head: 0.34, jaw: 0.08, headDx: 2, headDy: 2, eye: 'dead', wound: 1, frill: 0.4,
      shadow: { x: 0.5 * 420, y: 0.945 * 270, rx: 0.42 * 420, ry: 0.05 * 270, alpha: 0.6 },
      blood: [{ x: 262, y: 241, rx: 40, ry: 8, a: 0.7 }, { x: 204, y: 242, rx: 28, ry: 6, a: 0.5 }],
      legNearOverride: { hip: { x: 162, y: 206 }, knee: { x: 214, y: 226 }, ankle: { x: 184, y: 230 }, foot: { x: 220, y: 238 } },
      legFarOverride: { hip: { x: 188, y: 202 }, knee: { x: 240, y: 222 }, ankle: { x: 210, y: 227 }, foot: { x: 246, y: 236 } },
    },
  ];
  return { idle, walk, run, attack, hurt, roar, limp, death };
}

/* ============================================================================
 * 10. GALLIMIMUS (420×270) — ostrich-like, sandy, fast
 * ========================================================================== */

const GALLI_PAL: SkinPalette = {
  base: [190, 154, 94],
  dark: [82, 58, 32],
  light: [244, 218, 160],
  belly: [230, 208, 164],
  stripe: [118, 80, 40],
  accent: [238, 184, 74],
  claw: [70, 54, 36],
  mouth: [112, 62, 46],
  tongue: [176, 104, 78],
  tooth: [232, 218, 182],
  wet: [255, 246, 220],
  rim: [126, 182, 176],
  contour: [22, 16, 10],
};

function drawGalliHead(ctx: CanvasRenderingContext2D, h: HeadCtx): void {
  const { pal } = h;
  const rng = mulberry32(h.frame * 149 + 10111);
  const jawT = clamp(h.jaw, 0, 1);
  const jawA = jawT * 0.56;
  const pivot = { x: 0, y: 5 };
  const upper: Pt[] = [
    { x: -18, y: 2 }, { x: -22, y: -8 }, { x: -19, y: -17 }, { x: -10, y: -23 }, { x: 2, y: -25 },
    { x: 14, y: -23 }, { x: 26, y: -19 }, { x: 38, y: -14 }, { x: 48, y: -9 }, { x: 55, y: -4 },
    { x: 58, y: 1 }, { x: 55, y: 4 }, { x: 46, y: 5 }, { x: 36, y: 5 }, { x: 26, y: 6 }, { x: 14, y: 5 }, { x: 2, y: 6 }, { x: -8, y: 5 }, { x: -14, y: 3 },
  ];
  const lower: Pt[] = [
    { x: -10, y: 5 }, { x: -2, y: 10 }, { x: 8, y: 13 }, { x: 20, y: 15 }, { x: 34, y: 15 }, { x: 46, y: 12 },
    { x: 54, y: 8 }, { x: 56, y: 4 }, { x: 50, y: 5 }, { x: 40, y: 7 }, { x: 28, y: 7 }, { x: 16, y: 6 }, { x: 4, y: 6 }, { x: -4, y: 5 },
  ];
  const upperPath = pathFromSmooth(upper, true, 8);
  const lowerPath = pathFromSmooth(lower, true, 8);

  // mouth + tongue
  if (jawT > 0.02) {
    const lipU: Pt[] = [{ x: 8, y: 5 }, { x: 24, y: 5 }, { x: 40, y: 4 }, { x: 54, y: 2 }];
    const lipL: Pt[] = [{ x: 10, y: 5 }, { x: 24, y: 6 }, { x: 40, y: 6 }, { x: 54, y: 4 }];
    const lowRot = lipL.map((p) => rotLocal(p, pivot, jawA));
    ctx.beginPath(); ctx.moveTo(4, 5);
    for (const p of lipU) ctx.lineTo(p.x, p.y);
    ctx.lineTo(lowRot[lowRot.length - 1].x, lowRot[lowRot.length - 1].y);
    for (let i = lowRot.length - 2; i >= 0; i--) ctx.lineTo(lowRot[i].x, lowRot[i].y);
    ctx.closePath();
    const mg = ctx.createLinearGradient(0, 5, 40, 26);
    mg.addColorStop(0, 'rgba(40,16,12,1)'); mg.addColorStop(1, 'rgba(130,62,46,1)');
    ctx.fillStyle = mg; ctx.fill();
    ctx.save(); ctx.translate(pivot.x, pivot.y); ctx.rotate(jawA); ctx.translate(-pivot.x, -pivot.y);
    fillBlob(ctx, [{ x: 12, y: 5 }, { x: 28, y: 5.6 }, { x: 44, y: 5 }, { x: 48, y: 2.4 }, { x: 42, y: 8 }, { x: 28, y: 9 }, { x: 14, y: 8 }], rgba(pal.tongue, 1), { color: 'rgba(66,26,18,0.8)', lw: 1.1 }, 6);
    ctx.restore();
  }
  // lower jaw
  ctx.save(); ctx.translate(pivot.x, pivot.y); ctx.rotate(jawA); ctx.translate(-pivot.x, -pivot.y);
  const lg = ctx.createLinearGradient(8, 2, 16, 18);
  lg.addColorStop(0, rgba(shade(pal.dark, 0.0), 1)); lg.addColorStop(0.5, rgba(shade(pal.base, -0.24), 1)); lg.addColorStop(1, rgba(shade(pal.light, 0.04), 1));
  ctx.fillStyle = lg; ctx.fill(lowerPath);
  ctx.save(); ctx.clip(lowerPath);
  // beak horn on lower jaw
  const bgL = ctx.createLinearGradient(40, 6, 56, 12);
  bgL.addColorStop(0, 'rgba(120, 92, 52, 0)'); bgL.addColorStop(1, 'rgba(64, 48, 28, 0.96)');
  ctx.fillStyle = bgL; ctx.fillRect(36, 2, 24, 18);
  paintBlobScales(ctx, rng, 0, 5, 44, 16, 16, 1.0, 2.1, pal, 0.44);
  strokeOpen(ctx, [{ x: 20, y: 14 }, { x: 38, y: 15 }, { x: 52, y: 9 }], rgba(pal.wet, 0.32), 1.5);
  ctx.restore();
  ctx.strokeStyle = rgba(pal.contour, 0.9); ctx.lineWidth = 1.7; ctx.stroke(lowerPath);
  strokeOpen(ctx, [{ x: 10, y: 9 }, { x: 26, y: 14 }, { x: 44, y: 12 }], rgba(pal.rim, 0.3), 1.2);
  ctx.restore();

  // upper head
  const ug = ctx.createLinearGradient(12, -26, 4, 8);
  ug.addColorStop(0, rgba(shade(pal.light, 0.14), 1)); ug.addColorStop(0.34, rgba(shade(pal.base, 0.12), 1));
  ug.addColorStop(0.68, rgba(shade(pal.base, -0.22), 1)); ug.addColorStop(1, rgba(shade(pal.dark, 0.16), 1));
  ctx.fillStyle = ug; ctx.fill(upperPath);
  ctx.save(); ctx.clip(upperPath);
  for (const [x, y, r, a, c] of [[6, -14, 12, 0.26, pal.stripe], [28, -13, 12, 0.24, pal.stripe], [44, -8, 10, 0.2, pal.light], [16, -20, 10, 0.2, pal.light], [48, -3, 8, 0.24, shade(pal.dark, 0.05)]] as Array<[number, number, number, number, RGB]>) {
    const gg = ctx.createRadialGradient(x, y, 0, x, y, r);
    gg.addColorStop(0, rgba(c, a)); gg.addColorStop(1, rgba(c, 0));
    ctx.fillStyle = gg; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
  }
  paintBlobScales(ctx, rng, -12, -24, 46, 6, 40, 1.0, 2.3, pal, 0.5);
  // dark eye stripe / mask
  ctx.beginPath(); ctx.moveTo(8, -20); ctx.quadraticCurveTo(28, -17, 46, -8); ctx.lineTo(56, -2); ctx.lineTo(54, 2); ctx.quadraticCurveTo(36, -5, 20, -11); ctx.quadraticCurveTo(12, -13, 4, -14); ctx.closePath();
  ctx.fillStyle = rgba(pal.stripe, 0.55); ctx.fill();
  // beak horn overlay
  const bgU = ctx.createLinearGradient(38, -12, 58, 4);
  bgU.addColorStop(0, 'rgba(120, 92, 52, 0)'); bgU.addColorStop(0.55, 'rgba(96, 72, 40, 0.82)'); bgU.addColorStop(1, 'rgba(58, 42, 24, 0.98)');
  ctx.fillStyle = bgU;
  ctx.beginPath(); ctx.moveTo(36, -14); ctx.quadraticCurveTo(50, -8, 58, 1); ctx.lineTo(54, 5); ctx.lineTo(44, 6); ctx.quadraticCurveTo(42, -4, 32, -10); ctx.closePath(); ctx.fill();
  strokeOpen(ctx, [{ x: 40, y: -9 }, { x: 50, y: -4 }, { x: 56, y: 1 }], 'rgba(255,238,200,0.54)', 1.5);
  // brow + eye
  const sock = ctx.createRadialGradient(18, -15, 2, 18, -15, 11);
  sock.addColorStop(0, 'rgba(16,12,8,0.94)'); sock.addColorStop(0.65, 'rgba(20,14,9,0.6)'); sock.addColorStop(1, 'rgba(20,14,9,0)');
  ctx.fillStyle = sock; ctx.beginPath(); ctx.ellipse(18, -15, 11, 9, -0.1, 0, TAU); ctx.fill();
  paintEye(ctx, 18, -15, 5.4, { iris: [226, 172, 78], state: h.eye, glow: 0.42, look: 0.25, lidColor: [158, 122, 68], slit: false });
  fillBlob(ctx, [{ x: 6, y: -20 }, { x: 16, y: -25 }, { x: 28, y: -22 }, { x: 33, y: -17 }, { x: 22, y: -17 }, { x: 12, y: -17 }], rgba(shade(pal.light, 0.3), 0.5));
  strokeOpen(ctx, [{ x: 9, y: -21 }, { x: 20, y: -24 }, { x: 30, y: -20 }], rgba(rimWarm(pal), 0.74), 1.8);
  strokeOpen(ctx, [{ x: 10, y: -18 }, { x: 22, y: -19 }, { x: 31, y: -16 }], 'rgba(14,10,7,0.6)', 2);
  // nostril
  ctx.save(); ctx.translate(48, -4); ctx.rotate(-0.35);
  ctx.beginPath(); ctx.ellipse(0, 0, 2.6, 1.3, 0, 0, TAU); ctx.fillStyle = 'rgba(10,8,6,0.94)'; ctx.fill();
  ctx.restore();
  paintScar(ctx, 36, -8, 1.0, 13, rng, pal, 0.55);
  if (h.wound > 0.02) paintWound(ctx, 30, -8, 0.5, 16, rng, pal, { severity: h.wound, streakLen: 12 });
  strokeOpen(ctx, [{ x: 2, y: -22 }, { x: 14, y: -24 }, { x: 28, y: -20 }], 'rgba(255,248,232,0.48)', 2);
  strokeOpen(ctx, [{ x: 34, y: -13 }, { x: 46, y: -8 }], 'rgba(255,248,232,0.42)', 1.8);
  ctx.restore();
  ctx.strokeStyle = rgba(pal.contour, 0.92); ctx.lineWidth = 1.8; ctx.stroke(upperPath);
  const rim: Pt[] = [{ x: -20, y: -12 }, { x: -16, y: -22 }, { x: -6, y: -26 }, { x: 4, y: -26 }, { x: 15, y: -24 }, { x: 27, y: -20 }, { x: 39, y: -15 }, { x: 49, y: -10 }, { x: 56, y: -4 }];
  strokeOpen(ctx, rim, rgba(rimWarm(pal), 0.24), 4.4); strokeOpen(ctx, rim, rgba(rimWarm(pal), 0.86), 1.7);
  // tiny serrations on beak + head feather tuft
  for (let i = 0; i < 4; i++) {
    const bx = 46 + i * 2.6, by = 4 - i * 1.2;
    ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx + 2.4, by + 1.8); ctx.lineTo(bx + 0.8, by + 0.8); ctx.closePath();
    ctx.fillStyle = 'rgba(64, 48, 28, 0.9)'; ctx.fill();
  }
  for (let i = 0; i < 6; i++) {
    const bx = -12 + i * 2.6, by = -17 - i * 0.4;
    const ang = -2.65 - i * 0.08 + rrange(rng, -0.07, 0.07);
    const ql = 13 + i * 1.4;
    const tip = { x: bx + Math.cos(ang) * ql, y: by + Math.sin(ang) * ql };
    ctx.beginPath(); ctx.moveTo(bx, by + 2);
    ctx.quadraticCurveTo(bx + Math.cos(ang) * ql * 0.55, by + Math.sin(ang) * ql * 0.55 - 2, tip.x, tip.y);
    ctx.quadraticCurveTo(bx + Math.cos(ang) * ql * 0.5 + 2, by + Math.sin(ang) * ql * 0.5 + 3, bx + 1.5, by + 3.6);
    ctx.closePath(); ctx.fillStyle = rgba(i % 2 ? [196, 154, 90] : [140, 102, 54], 0.94); ctx.fill();
    ctx.strokeStyle = 'rgba(62, 42, 22, 0.7)'; ctx.lineWidth = 0.9; ctx.stroke();
  }
  if (h.wound > 0.4) {
    strokeOpen(ctx, [{ x: 16, y: 6 }, { x: 20, y: 12 }, { x: 18, y: 17 }], 'rgba(116,18,18,0.58)', 1.8);
  }
}

const GALLI_SPEC: TheropodSpec = {
  W: 420, H: 270, groundY: 243,
  spine: [
    [0.025, 0.58, 0.006, 0.006],
    [0.11, 0.565, 0.014, 0.016],
    [0.22, 0.54, 0.028, 0.032],
    [0.33, 0.50, 0.046, 0.052],
    [0.44, 0.455, 0.068, 0.078],
    [0.55, 0.44, 0.078, 0.094],
    [0.635, 0.375, 0.048, 0.058],
    [0.70, 0.31, 0.028, 0.032],
    [0.755, 0.245, 0.022, 0.025],
    [0.805, 0.185, 0.022, 0.025],
  ],
  tailRootIdx: 3, neckStartIdx: 6, hipPivot: [0.43, 0.47],
  hipNear: [0.4444, -0.34, -4, 0],
  hipFar: [0.47, -0.30, 16, -1],
  armRoot: [0.68, -0.6, 2, 2],
  leg: { thigh: 46, shin: 52, meta: 48, metaLean: 0.24 },
  thighW: [16, 20, 9],
  shinW: [9, 8, 5],
  metaW: [5, 5, 6],
  foot: { toeLen: 28, toeW: 5.2, clawLen: 9, angles: [-0.22, 0.02, 0.24], lenMul: [0.82, 1.0, 0.86], ys: [-3, -1, 2] },
  arm: { upper: 13, fore: 11, w: 4.0, clawLen: 7.5, fingers: 3 },
  pal: GALLI_PAL,
  farDim: 0.26,
  contourLw: 1.85,
  skin: {
    scaleSpacing: 5.4, scaleSize: 2.2, scaleAlpha: 0.5, mottle: 22, wet: 0.85,
    bands: { count: 12, alpha: 0.4, reach: 0.44, width: 12, lean: -0.38 },
  },
  headScale: 1,
  head: drawGalliHead,
  afterBody: (ctx, env) => {
    const { samples, rng } = env;
    // fluffy tail & neck plume strokes
    for (let t = 0.04; t < 0.26; t += 0.03) {
      const s = atT(samples, t);
      if (s.top < 3.4) continue;
      const b = sp(s, 0.9);
      const ang = Math.atan2(s.ty, s.tx) + PI + rrange(rng, 0.24, 0.48);
      const len = 10 + 8 * Math.sin(t * 16 + 0.5) + rrange(rng, -1.5, 2.5);
      const tip = { x: b.x + Math.cos(ang) * len, y: b.y + Math.sin(ang) * len - len * 0.34 };
      ctx.beginPath();
      ctx.moveTo(b.x + s.nx * 3, b.y + s.ny * 3);
      ctx.quadraticCurveTo(b.x + Math.cos(ang) * len * 0.5 + s.nx * 4, b.y + Math.sin(ang) * len * 0.5 + s.ny * 4 - 2, tip.x, tip.y);
      ctx.quadraticCurveTo(b.x + Math.cos(ang) * len * 0.4, b.y + Math.sin(ang) * len * 0.4 + 3, b.x, b.y + 3);
      ctx.closePath();
      ctx.fillStyle = rgba(rng() < 0.5 ? [222, 190, 130] : [166, 128, 72], 0.88); ctx.fill();
      ctx.strokeStyle = 'rgba(86, 58, 30, 0.66)'; ctx.lineWidth = 0.9; ctx.stroke();
    }
    for (let t = 0.66; t < 0.78; t += 0.03) {
      const s = atT(samples, t);
      const b = sp(s, 0.9);
      const ang = Math.atan2(s.ty, s.tx) + PI + rrange(rng, 0.4, 0.7);
      const len = 9 + rrange(rng, -1, 3);
      ctx.beginPath();
      ctx.moveTo(b.x, b.y + 2);
      ctx.quadraticCurveTo(b.x + Math.cos(ang) * len * 0.6, b.y + Math.sin(ang) * len * 0.6 - 2, b.x + Math.cos(ang) * len, b.y + Math.sin(ang) * len);
      ctx.quadraticCurveTo(b.x + Math.cos(ang) * len * 0.4 + 2, b.y + Math.sin(ang) * len * 0.4 + 2, b.x, b.y + 3);
      ctx.closePath();
      ctx.fillStyle = rgba([206, 172, 112], 0.84); ctx.fill();
      ctx.strokeStyle = 'rgba(86, 58, 30, 0.6)'; ctx.lineWidth = 0.8; ctx.stroke();
    }
  },
  scars: [{ t: 0.55, k: 0.14, len: 26, ang: 0.72, alpha: 0.62 }],
  woundSpots: [{ t: 0.57, k: -0.02, len: 24, ang: 0.76, sev: 1 }],
  shadow: { x: 0.47, y: 0.93, rx: 0.32, ry: 0.052, alpha: 0.52 },
};

function galliPoses(): Record<'idle' | 'walk' | 'run' | 'attack' | 'hurt' | 'roar' | 'limp' | 'death', DinoPose[]> {
  const GN: [number, number] = [206, 243];
  const GF: [number, number] = [240, 240];
  const idle: DinoPose[] = [
    { dx: 0, dy: 0, pitch: 0.01, neck: 0.02, head: 0.03, jaw: 0.03, tail: 0.04, arm: 0.22, nearFoot: GN, farFoot: GF },
    { dx: 1, dy: 1.6, pitch: 0.03, neck: 0.07, head: 0.08, jaw: 0.1, tail: 0.0, tailCurl: -0.08, arm: 0.15, nearFoot: GN, farFoot: GF },
  ];
  const walk: DinoPose[] = [0, 1, 2, 3].map((i) => {
    const p = i / 4;
    const near = gaitFoot(GN, p, 30, 18);
    const far = gaitFoot(GF, (p + 0.5) % 1, 30, 18);
    return {
      dx: 1.5 * Math.sin(TAU * p + 0.4), dy: 1.8 - 2.0 * Math.cos(TAU * 2 * p), pitch: 0.03 + 0.015 * Math.sin(TAU * p * 2),
      neck: 0.04 + 0.05 * Math.sin(TAU * p * 2 + 0.8), head: -0.04 + 0.07 * Math.sin(TAU * p * 2 + 1.5), jaw: 0.07,
      tail: 0.05 + 0.06 * Math.sin(TAU * p + 0.7), tailCurl: 0.16 * Math.sin(TAU * p + 0.2),
      nearFoot: near, farFoot: far, nearToe: near[1] < GN[1] - 2 ? 0.8 : 0, farToe: far[1] < GF[1] - 2 ? 0.8 : 0, arm: 0.24,
    };
  });
  const run: DinoPose[] = [0, 1, 2, 3].map((i) => {
    const p = i / 4;
    const near = gaitFoot(GN, p, 64, 36);
    const far = gaitFoot(GF, (p + 0.5) % 1, 64, 36);
    const bob = [3, 7, -3, -8][i];
    return {
      dx: 10 + 2 * Math.sin(TAU * p), dy: bob, pitch: 0.14 + 0.03 * Math.sin(TAU * p + 0.4),
      neck: 0.12 + 0.05 * Math.sin(TAU * p + 1), head: -0.2 + 0.05 * Math.sin(TAU * p + 1.8), jaw: 0.16,
      tail: 0.2 + 0.08 * Math.sin(TAU * p + 0.4), tailCurl: 0.24 * Math.sin(TAU * p + 0.1),
      nearFoot: near, farFoot: far, nearToe: near[1] < GN[1] - 4 ? 1.2 : 0.1, farToe: far[1] < GF[1] - 4 ? 1.2 : 0.1,
      arm: 0.42,
      dust: [{ x: near[0] - 14, y: 246, r: 18, a: 0.24 }, { x: far[0] - 22, y: 245, r: 16, a: 0.2 }],
    };
  });
  const attack: DinoPose[] = [
    { dx: -8, dy: -4, pitch: -0.07, neck: -0.14, head: -0.14, jaw: 0.2, tail: 0.1, arm: 0.6, nearFoot: [204, 243], farFoot: [242, 240], eye: 'fierce' },
    { dx: 10, dy: 4, pitch: 0.13, neck: 0.24, head: 0.22, headDx: 5, headDy: 4, jaw: 0.66, tail: 0.3, tailCurl: 0.1, arm: 0.3, nearFoot: [236, 243], farFoot: [212, 240], eye: 'fierce', dust: [{ x: 198, y: 247, r: 20, a: 0.26 }, { x: 252, y: 248, r: 16, a: 0.22 }] },
    { dx: 4, dy: 2, pitch: 0.05, neck: 0.12, head: 0.12, jaw: 0.3, tail: 0.16, tailCurl: 0.1, arm: 0.25, nearFoot: [192, 214], nearToe: 1, farFoot: [236, 240], eye: 'fierce', dust: [{ x: 188, y: 248, r: 16, a: 0.18 }] },
  ];
  const hurt: DinoPose[] = [
    { dx: -12, dy: 4, pitch: -0.08, neck: -0.2, head: -0.14, headDx: -4, jaw: 0.52, tail: -0.12, tailCurl: -0.22, nearFoot: [200, 236], farFoot: [242, 240], nearToe: 0.8, arm: 0.7, eye: 'pain', wound: 1, dust: [{ x: 188, y: 247, r: 15, a: 0.18 }] },
  ];
  const roar: DinoPose[] = [
    { dx: 0, dy: -2, pitch: -0.04, neck: -0.1, head: -0.16, jaw: 0.3, tail: 0.1, arm: 0.6, nearFoot: [204, 243], farFoot: [242, 240], eye: 'fierce' },
    { dx: -1, dy: -5, pitch: -0.08, neck: -0.18, head: -0.22, jaw: 0.84, tail: 0.18, tailCurl: 0.06, arm: 0.92, nearFoot: [200, 243], farFoot: [244, 240], eye: 'fierce', dust: [{ x: 188, y: 247, r: 16, a: 0.16 }] },
  ];
  const limp: DinoPose[] = [
    { dx: 0, dy: 5, pitch: 0.06, neck: 0.14, head: 0.14, jaw: 0.12, tail: -0.08, arm: 0.18, nearFoot: [220, 243], farFoot: [238, 240], eye: 'pain', wound: 0.8 },
    { dx: -2, dy: 7, pitch: 0.08, neck: 0.17, head: 0.16, jaw: 0.18, tail: -0.12, arm: 0.14, nearFoot: [204, 243], farFoot: [250, 236], farToe: 0.9, eye: 'pain', wound: 0.8, dust: [{ x: 242, y: 246, r: 12, a: 0.18 }] },
    { dx: 1, dy: 4, pitch: 0.05, neck: 0.12, head: 0.12, jaw: 0.1, tail: -0.06, arm: 0.18, nearFoot: [208, 235], nearToe: 0.9, farFoot: [242, 240], eye: 'pain', wound: 0.8 },
  ];
  const death: DinoPose[] = [
    { dx: -6, dy: 13, pitch: 0.12, neck: 0.16, head: 0.18, jaw: 0.42, tail: -0.04, arm: 0.36, nearFoot: [202, 243], farFoot: [244, 239], eye: 'pain', wound: 1, dust: [{ x: 188, y: 247, r: 18, a: 0.22 }] },
    {
      spineOverride: [[0.03, 0.78], [0.11, 0.77], [0.21, 0.74], [0.32, 0.70], [0.42, 0.67], [0.52, 0.66], [0.62, 0.65], [0.68, 0.65], [0.73, 0.66], [0.78, 0.68]],
      neck: 0.1, head: 0.34, jaw: 0.32, eye: 'pain', wound: 1,
      shadow: { x: 0.48 * 420, y: 0.935 * 270, rx: 0.38 * 420, ry: 0.06 * 270, alpha: 0.58 },
      blood: [{ x: 262, y: 240, rx: 34, ry: 8, a: 0.6 }],
      legNearOverride: { hip: { x: 176, y: 185 }, knee: { x: 228, y: 216 }, ankle: { x: 196, y: 222 }, foot: { x: 230, y: 238 } },
      legFarOverride: { hip: { x: 200, y: 181 }, knee: { x: 250, y: 212 }, ankle: { x: 218, y: 219 }, foot: { x: 252, y: 236 } },
      dust: [{ x: 186, y: 248, r: 20, a: 0.24 }],
    },
    {
      spineOverride: [[0.03, 0.86], [0.11, 0.85], [0.21, 0.82], [0.31, 0.79], [0.41, 0.76], [0.52, 0.735], [0.61, 0.72], [0.67, 0.72], [0.71, 0.74], [0.75, 0.77]],
      neck: 0.08, head: 0.42, jaw: 0.1, headDx: 2, headDy: 2, eye: 'dead', wound: 1,
      shadow: { x: 0.5 * 420, y: 0.945 * 270, rx: 0.42 * 420, ry: 0.05 * 270, alpha: 0.58 },
      blood: [{ x: 260, y: 241, rx: 36, ry: 8, a: 0.66 }, { x: 200, y: 242, rx: 26, ry: 6, a: 0.48 }],
      legNearOverride: { hip: { x: 168, y: 211 }, knee: { x: 220, y: 224 }, ankle: { x: 186, y: 231 }, foot: { x: 216, y: 241 } },
      legFarOverride: { hip: { x: 190, y: 207 }, knee: { x: 240, y: 220 }, ankle: { x: 208, y: 229 }, foot: { x: 238, y: 239 } },
    },
  ];
  return { idle, walk, run, attack, hurt, roar, limp, death };
}

/* ============================================================================
 * 11. Shared quadruped helpers (brachiosaurus, triceratops)
 * ========================================================================== */

interface QuadLeg { hip: Pt; knee: Pt; ankle: Pt; foot: Pt }

/** Columnar leg: continuous ribbon + round foot pad + toenails. */
function drawColumnLeg(
  ctx: CanvasRenderingContext2D, leg: QuadLeg, widths: [number, number, number, number], pal: SkinPalette,
  near: boolean, rng: () => number, lw: number, scaleSp: number, scaleSz: number, toeLen = 20,
): void {
  const p = near ? pal : dimPalette(pal, 0.22);
  const { hip, knee, ankle, foot } = leg;
  const up = { x: hip.x - knee.x, y: hip.y - knee.y };
  const um = Math.hypot(up.x, up.y) || 1;
  const ux = up.x / um, uy = up.y / um;
  const ctrl: RibbonCtrl[] = [
    { x: hip.x + ux * 20, y: hip.y + uy * 20, top: widths[0] * 0.34, bot: widths[0] * 0.34 },
    { x: hip.x + ux * 6, y: hip.y + uy * 6, top: widths[0] * 0.96, bot: widths[0] * 1.02 },
    { x: hip.x, y: hip.y, top: widths[0], bot: widths[0] * 1.06 },
    { x: (hip.x + knee.x) / 2 + 2, y: (hip.y + knee.y) / 2, top: widths[1], bot: widths[1] * 1.06 },
    { x: knee.x, y: knee.y, top: widths[1] * 0.9, bot: widths[1] * 0.94 },
    { x: (knee.x + ankle.x) / 2, y: (knee.y + ankle.y) / 2, top: widths[2], bot: widths[2] * 1.06 },
    { x: ankle.x, y: ankle.y, top: widths[2] * 0.94, bot: widths[2] * 1.02 },
    { x: foot.x, y: foot.y, top: widths[3], bot: widths[3] * 1.08 },
  ];
  const ss = buildRibbon(ctrl, 7);
  paintLimbSkin(ctx, ss, p, {
    rng, lw, scaleSpacing: scaleSp, scaleSize: scaleSz, wet: 0.86, mottle: near ? 8 : 3,
    aoRoot: 0.34, aoTip: 0.2, highlight: 1.0, rootBlend: true,
  });
  // skin folds around the knee and ankle
  for (const [cx, cy, r] of [[knee.x, knee.y, widths[1]], [ankle.x, ankle.y, widths[2]]] as Array<[number, number, number]>) {
    ctx.beginPath();
    ctx.arc(cx, cy - 1, r * 0.9, PI * 1.08, PI * 1.92);
    ctx.strokeStyle = rgba(p.contour, 0.34);
    ctx.lineWidth = lw * 0.8;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx - 1, cy - 2, r * 0.82, PI * 1.12, PI * 1.88);
    ctx.strokeStyle = rgba(rimWarm(p), 0.28);
    ctx.lineWidth = lw * 0.6;
    ctx.stroke();
  }
  // foot pad
  ctx.beginPath();
  const fg = ctx.createLinearGradient(foot.x - 16, foot.y - 14, foot.x + 12, foot.y + 8);
  fg.addColorStop(0, rgba(shade(p.base, 0.08), 1)); fg.addColorStop(0.5, rgba(shade(p.base, -0.22), 1)); fg.addColorStop(1, rgba(shade(p.dark, 0.16), 1));
  ctx.ellipse(foot.x + 3, foot.y - 1, widths[3] * 1.4, widths[3] * 0.86, 0.04, 0, TAU);
  ctx.fillStyle = fg; ctx.fill();
  ctx.strokeStyle = rgba(p.contour, 0.9); ctx.lineWidth = lw * 0.85; ctx.stroke();
  // toenails
  for (let i = 0; i < 3; i++) {
    const nx = foot.x + 6 + i * (toeLen * 0.42);
    const ny = foot.y + 1 + (i === 1 ? 2 : 0);
    ctx.beginPath();
    ctx.ellipse(nx, ny, toeLen * 0.26, toeLen * 0.2, 0.12, 0, TAU);
    const ng = ctx.createLinearGradient(nx - 4, ny - 4, nx + 5, ny + 4);
    ng.addColorStop(0, rgba(shade(p.claw, 0.32), 1)); ng.addColorStop(1, rgba(shade(p.claw, 0.04), 1));
    ctx.fillStyle = ng; ctx.fill();
    ctx.strokeStyle = rgba(p.contour, 0.86); ctx.lineWidth = lw * 0.6; ctx.stroke();
    ctx.beginPath(); ctx.ellipse(nx - 1, ny - 2, toeLen * 0.14, toeLen * 0.07, 0.1, 0, TAU); ctx.fillStyle = rgba(p.wet, 0.34); ctx.fill();
  }
}

function makeQuadLeg(hip: Pt, foot: [number, number], thigh: number, shin: number, meta: number, metaLean = 0.1, override?: QuadLeg): QuadLeg {
  if (override) return override;
  const f = { x: foot[0], y: foot[1] };
  const ankle = { x: f.x - Math.sin(metaLean) * meta, y: f.y - Math.cos(metaLean) * meta };
  const [knee, a2] = ik2(hip, ankle, thigh, shin, 1);
  return { hip, knee, ankle: a2, foot: f };
}

/* ============================================================================
 * 12. BRACHIOSAURUS (480×580) — grey-green colossal sauropod
 * ========================================================================== */

const BRACHIO_PAL: SkinPalette = {
  base: [104, 118, 98],
  dark: [32, 45, 42],
  light: [178, 188, 160],
  belly: [152, 154, 122],
  stripe: [60, 76, 68],
  accent: [230, 190, 104],
  claw: [56, 50, 40],
  mouth: [82, 52, 46],
  tongue: [140, 76, 66],
  tooth: [226, 214, 184],
  wet: [255, 246, 218],
  rim: [128, 184, 184],
  contour: [14, 16, 14],
};

const BRACHIO_SPINE: Array<[number, number, number, number]> = [
  [0.03, 0.74, 0.008, 0.008],
  [0.12, 0.72, 0.024, 0.026],
  [0.24, 0.68, 0.048, 0.052],
  [0.35, 0.62, 0.078, 0.086],
  [0.45, 0.585, 0.108, 0.122],
  [0.56, 0.55, 0.116, 0.138],
  [0.645, 0.48, 0.086, 0.098],
  [0.69, 0.38, 0.052, 0.058],
  [0.725, 0.28, 0.038, 0.044],
  [0.745, 0.20, 0.030, 0.034],
  [0.775, 0.135, 0.026, 0.029],
  [0.80, 0.11, 0.024, 0.026],
];

interface BrachioPose {
  dx?: number; dy?: number; pitch?: number; neck?: number; head?: number; headDx?: number; headDy?: number; jaw?: number; tail?: number; tailCurl?: number;
  feet?: [[number, number], [number, number], [number, number], [number, number]]; // fn, ff, hn, hf
  eye?: EyeState;
  wound?: number;
  spineOverride?: Array<[number, number]>;
  legsOverride?: [QuadLeg?, QuadLeg?, QuadLeg?, QuadLeg?];
  shadow?: { x: number; y: number; rx: number; ry: number; alpha: number };
  blood?: Array<{ x: number; y: number; rx: number; ry: number; a?: number }>;
  dust?: Array<{ x: number; y: number; r: number; a?: number }>;
  toeAngles?: [number, number, number, number];
}

function drawBrachioHead(ctx: CanvasRenderingContext2D, jaw: number, eye: EyeState, wound: number, frame: number): void {
  const pal = BRACHIO_PAL;
  const rng = mulberry32(frame * 211 + 1217);
  const jawA = clamp(jaw, 0, 1) * 0.52;
  const pivot = { x: 0, y: 4 };
  const upper: Pt[] = [
    { x: -15, y: 2 }, { x: -18, y: -6 }, { x: -15, y: -13 }, { x: -6, y: -17 }, { x: 5, y: -18 },
    { x: 15, y: -17 }, { x: 25, y: -14 }, { x: 34, y: -10 }, { x: 41, y: -5 }, { x: 44, y: 0 },
    { x: 41, y: 4 }, { x: 33, y: 5 }, { x: 25, y: 5 }, { x: 15, y: 4 }, { x: 5, y: 5 }, { x: -5, y: 4 }, { x: -10, y: 3 },
  ];
  const lower: Pt[] = [
    { x: -8, y: 5 }, { x: -1, y: 9 }, { x: 8, y: 12 }, { x: 18, y: 13 }, { x: 28, y: 13 }, { x: 37, y: 10 },
    { x: 42, y: 6 }, { x: 40, y: 3 }, { x: 32, y: 4 }, { x: 22, y: 5 }, { x: 12, y: 5 }, { x: 2, y: 5 },
  ];
  const upperPath = pathFromSmooth(upper, true, 8);
  const lowerPath = pathFromSmooth(lower, true, 8);
  // mouth
  if (jaw > 0.03) {
    const lipU: Pt[] = [{ x: 6, y: 5 }, { x: 20, y: 4 }, { x: 34, y: 4 }, { x: 42, y: 2 }];
    const lipL: Pt[] = [{ x: 10, y: 5 }, { x: 24, y: 5 }, { x: 36, y: 5 }, { x: 41, y: 4 }];
    const lr = lipL.map((p) => rotLocal(p, pivot, jawA));
    ctx.beginPath(); ctx.moveTo(4, 5);
    for (const p of lipU) ctx.lineTo(p.x, p.y);
    ctx.lineTo(lr[lr.length - 1].x, lr[lr.length - 1].y);
    for (let i = lr.length - 2; i >= 0; i--) ctx.lineTo(lr[i].x, lr[i].y);
    ctx.closePath();
    const mg = ctx.createLinearGradient(0, 5, 30, 22);
    mg.addColorStop(0, 'rgba(40,18,14,1)'); mg.addColorStop(1, 'rgba(122,58,46,1)');
    ctx.fillStyle = mg; ctx.fill();
    ctx.save(); ctx.translate(pivot.x, pivot.y); ctx.rotate(jawA); ctx.translate(-pivot.x, -pivot.y);
    fillBlob(ctx, [{ x: 12, y: 5 }, { x: 26, y: 5.6 }, { x: 38, y: 5 }, { x: 40, y: 2 }, { x: 34, y: 8 }, { x: 22, y: 9 }, { x: 12, y: 8 }], rgba(pal.tongue, 1), { color: 'rgba(64,26,18,0.8)', lw: 1.1 }, 6);
    ctx.restore();
  }
  // lower jaw
  ctx.save(); ctx.translate(pivot.x, pivot.y); ctx.rotate(jawA); ctx.translate(-pivot.x, -pivot.y);
  const lg = ctx.createLinearGradient(8, 2, 16, 16);
  lg.addColorStop(0, rgba(shade(pal.dark, 0.02), 1)); lg.addColorStop(0.5, rgba(shade(pal.base, -0.26), 1)); lg.addColorStop(1, rgba(shade(pal.light, 0.02), 1));
  ctx.fillStyle = lg; ctx.fill(lowerPath);
  ctx.save(); ctx.clip(lowerPath);
  paintBlobScales(ctx, rng, 0, 5, 40, 14, 14, 1.0, 2.1, pal, 0.46);
  strokeOpen(ctx, [{ x: 14, y: 11 }, { x: 28, y: 12 }, { x: 38, y: 8 }], rgba(pal.wet, 0.34), 1.5);
  ctx.restore();
  ctx.strokeStyle = rgba(pal.contour, 0.9); ctx.lineWidth = 1.7; ctx.stroke(lowerPath);
  strokeOpen(ctx, [{ x: 8, y: 8 }, { x: 22, y: 13 }, { x: 36, y: 11 }], rgba(pal.rim, 0.3), 1.2);
  for (const x of [14, 22, 30, 37]) paintTooth(ctx, x, 6, -PI / 2, 2.6, 2.6, pal, -0.6, 0.9, false);
  ctx.restore();
  // upper
  const ug = ctx.createLinearGradient(12, -19, 4, 7);
  ug.addColorStop(0, rgba(shade(pal.light, 0.14), 1)); ug.addColorStop(0.36, rgba(shade(pal.base, 0.12), 1));
  ug.addColorStop(0.7, rgba(shade(pal.base, -0.24), 1)); ug.addColorStop(1, rgba(shade(pal.dark, 0.14), 1));
  ctx.fillStyle = ug; ctx.fill(upperPath);
  ctx.save(); ctx.clip(upperPath);
  for (const [x, y, r, a, c] of [[4, -9, 9, 0.26, pal.stripe], [22, -8, 9, 0.24, pal.stripe], [34, -5, 7, 0.26, shade(pal.dark, 0.06)], [14, -14, 8, 0.22, pal.light]] as Array<[number, number, number, number, RGB]>) {
    const gg = ctx.createRadialGradient(x, y, 0, x, y, r);
    gg.addColorStop(0, rgba(c, a)); gg.addColorStop(1, rgba(c, 0));
    ctx.fillStyle = gg; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
  }
  paintBlobScales(ctx, rng, -12, -18, 42, 6, 42, 0.9, 2.1, pal, 0.5);
  // nasal crest / dome
  fillBlob(ctx, [{ x: 22, y: -14 }, { x: 28, y: -17 }, { x: 35, y: -13 }, { x: 33, y: -9 }, { x: 25, y: -10 }], rgba(shade(pal.light, 0.28), 0.48));
  strokeOpen(ctx, [{ x: 22, y: -14 }, { x: 29, y: -16 }, { x: 35, y: -12 }], rgba(rimWarm(pal), 0.62), 1.5);
  // eye
  const sock = ctx.createRadialGradient(13, -10, 1, 13, -10, 9);
  sock.addColorStop(0, 'rgba(12,10,8,0.94)'); sock.addColorStop(0.7, 'rgba(14,12,9,0.6)'); sock.addColorStop(1, 'rgba(14,12,9,0)');
  ctx.fillStyle = sock; ctx.beginPath(); ctx.ellipse(13, -10, 9, 7.5, -0.1, 0, TAU); ctx.fill();
  paintEye(ctx, 13, -10, 3.9, { iris: [210, 158, 76], state: eye, glow: 0.3, look: 0.2, lidColor: [94, 112, 88], slit: false });
  fillBlob(ctx, [{ x: 4, y: -14 }, { x: 11, y: -17 }, { x: 20, y: -14 }, { x: 24, y: -10 }, { x: 15, y: -11 }, { x: 7, y: -11 }], rgba(shade(pal.light, 0.28), 0.46));
  strokeOpen(ctx, [{ x: 6, y: -15 }, { x: 14, y: -17 }, { x: 22, y: -13 }], rgba(rimWarm(pal), 0.7), 1.5);
  // nostril
  ctx.save(); ctx.translate(37, -5); ctx.rotate(-0.3);
  ctx.beginPath(); ctx.ellipse(0, 0, 2.2, 1.2, 0, 0, TAU); ctx.fillStyle = 'rgba(10,9,7,0.94)'; ctx.fill();
  ctx.restore();
  // wrinkles / scars
  strokeOpen(ctx, [{ x: 24, y: -8 }, { x: 28, y: -4 }, { x: 34, y: -2 }], 'rgba(14,14,10,0.4)', 1.3);
  paintScar(ctx, 24, -6, 0.9, 11, rng, pal, 0.55);
  if (wound > 0.02) paintWound(ctx, 21, -5, 0.5, 13, rng, pal, { severity: wound, streakLen: 10 });
  strokeOpen(ctx, [{ x: 0, y: -15 }, { x: 11, y: -17 }, { x: 23, y: -13 }], 'rgba(255,250,236,0.46)', 1.7);
  ctx.restore();
  ctx.strokeStyle = rgba(pal.contour, 0.9); ctx.lineWidth = 1.7; ctx.stroke(upperPath);
  const rim: Pt[] = [{ x: -16, y: -8 }, { x: -12, y: -15 }, { x: -2, y: -18 }, { x: 7, y: -19 }, { x: 17, y: -18 }, { x: 27, y: -15 }, { x: 36, y: -11 }, { x: 42, y: -5 }];
  strokeOpen(ctx, rim, rgba(rimWarm(pal), 0.24), 4.4); strokeOpen(ctx, rim, rgba(rimWarm(pal), 0.84), 1.6);
  // upper lip + peg teeth
  strokeOpen(ctx, [{ x: 10, y: 5 }, { x: 24, y: 4.4 }, { x: 36, y: 5 }, { x: 42, y: 4 }], 'rgba(88,44,38,0.92)', 2.8);
  for (const x of [16, 24, 32, 38, 42]) paintTooth(ctx, x, 5, PI / 2, 2.6, 2.6, pal, 0.6, 0.9, false);
}

function brachioPoses(): Record<'idle' | 'walk' | 'run' | 'attack' | 'hurt' | 'roar' | 'limp' | 'death', BrachioPose[]> {
  const F0: [number, number] = [288, 522], F1: [number, number] = [322, 519], H0: [number, number] = [211, 522], H1: [number, number] = [247, 519];
  const idle: BrachioPose[] = [
    { dy: 0, neck: 0.0, head: 0.04, jaw: 0.04, tail: 0.02, feet: [F0, F1, H0, H1] },
    { dy: 2, neck: 0.03, head: 0.07, jaw: 0.1, tail: -0.01, tailCurl: -0.06, feet: [F0, F1, H0, H1] },
  ];
  const walk: BrachioPose[] = [0, 1, 2, 3].map((i) => {
    const ph = [0, 0.25, 0.5, 0.75];
    const fn = gaitFoot(F0, (ph[i] + 0.0) % 1, 26, 14);
    const ff = gaitFoot(F1, (ph[i] + 0.25) % 1, 26, 14);
    const hn = gaitFoot(H0, (ph[i] + 0.75) % 1, 24, 13);
    const hf = gaitFoot(H1, (ph[i] + 0.5) % 1, 24, 13);
    return {
      dx: 1.5 * Math.sin(TAU * ph[i]), dy: 1.6 - 1.8 * Math.cos(TAU * 2 * ph[i]), pitch: 0.012,
      neck: 0.03 + 0.04 * Math.sin(TAU * ph[i] + 0.5), head: 0.03 + 0.05 * Math.sin(TAU * ph[i] + 1.2), jaw: 0.07,
      tail: 0.04 + 0.05 * Math.sin(TAU * ph[i] + 0.6), tailCurl: 0.12 * Math.sin(TAU * ph[i] + 0.2), feet: [fn, ff, hn, hf],
    };
  });
  const run: BrachioPose[] = [0, 1, 2, 3].map((i) => {
    const p = i / 4;
    const bob = [3, 8, -3, -8][i];
    const fn = gaitFoot(F0, p, 42, 26);
    const ff = gaitFoot(F1, (p + 0.12) % 1, 42, 26);
    const hn = gaitFoot(H0, (p + 0.5) % 1, 40, 24);
    const hf = gaitFoot(H1, (p + 0.62) % 1, 40, 24);
    return {
      dx: 5 + 2 * Math.sin(TAU * p), dy: bob, pitch: 0.04 + 0.02 * Math.sin(TAU * p + 0.4),
      neck: 0.08 + 0.06 * Math.sin(TAU * p + 1.1), head: -0.06 + 0.06 * Math.sin(TAU * p + 1.8), jaw: 0.18,
      tail: 0.12 + 0.07 * Math.sin(TAU * p + 0.4), tailCurl: 0.16 * Math.sin(TAU * p + 0.1), feet: [fn, ff, hn, hf],
      dust: [{ x: fn[0] - 26, y: 525, r: 36, a: 0.24 }, { x: hn[0] - 30, y: 524, r: 32, a: 0.2 }],
    };
  });
  const attack: BrachioPose[] = [
    { dx: -8, dy: -5, pitch: -0.045, neck: -0.08, head: -0.12, jaw: 0.1, tail: 0.08, feet: [F0, F1, H0, H1], eye: 'fierce' },
    {
      dx: 4, dy: 4, pitch: 0.055, neck: 0.17, head: 0.16, headDx: -3, headDy: 2, jaw: 0.42, tail: 0.16, tailCurl: 0.06,
      feet: [[300, 512], [330, 518], [210, 522], [246, 519]], eye: 'fierce',
      dust: [{ x: 286, y: 526, r: 34, a: 0.28 }, { x: 340, y: 526, r: 28, a: 0.24 }],
    },
    { dx: 2, dy: 5, pitch: 0.04, neck: 0.12, head: 0.12, jaw: 0.18, tail: 0.1, tailCurl: 0.1, feet: [[296, 522], [328, 519], [210, 522], [246, 519]], eye: 'normal', dust: [{ x: 280, y: 526, r: 28, a: 0.2 }, { x: 340, y: 526, r: 22, a: 0.16 }] },
  ];
  const hurt: BrachioPose[] = [
    { dx: -9, dy: 5, pitch: -0.03, neck: -0.09, head: -0.1, headDx: -3, headDy: -2, jaw: 0.36, tail: -0.06, tailCurl: -0.1, feet: [[280, 522], [324, 516], [212, 522], [248, 518]], eye: 'pain', wound: 1, dust: [{ x: 268, y: 525, r: 30, a: 0.2 }] },
  ];
  const roar: BrachioPose[] = [
    { dx: 0, dy: -3, pitch: -0.02, neck: -0.08, head: -0.1, jaw: 0.28, tail: 0.05, feet: [F0, F1, H0, H1], eye: 'fierce' },
    { dx: -2, dy: -6, pitch: -0.04, neck: -0.14, head: -0.16, jaw: 0.76, tail: 0.12, tailCurl: 0.06, feet: [[284, 522], [324, 519], [210, 522], [248, 519]], eye: 'fierce', dust: [{ x: 270, y: 526, r: 30, a: 0.18 }, { x: 344, y: 526, r: 26, a: 0.16 }] },
  ];
  const limp: BrachioPose[] = [
    { dy: 5, dx: 0, pitch: 0.02, neck: 0.08, head: 0.1, jaw: 0.1, tail: -0.06, feet: [[296, 522], [322, 519], [224, 522], [242, 518]], eye: 'pain', wound: 0.85 },
    { dy: 7, dx: -1, pitch: 0.03, neck: 0.1, head: 0.12, jaw: 0.14, tail: -0.08, feet: [[286, 522], [326, 519], [206, 522], [252, 512]], eye: 'pain', wound: 0.85, dust: [{ x: 244, y: 520, r: 16, a: 0.18 }] },
    { dy: 5, dx: 1, pitch: 0.02, neck: 0.07, head: 0.09, jaw: 0.09, tail: -0.05, feet: [[294, 513], [322, 519], [212, 522], [246, 519]], eye: 'pain', wound: 0.85 },
  ];
  const death: BrachioPose[] = [
    {
      dx: -6, dy: 22, pitch: 0.06, neck: 0.08, head: 0.14, jaw: 0.4, tail: -0.02,
      feet: [[292, 522], [330, 518], [208, 522], [246, 518]], eye: 'pain', wound: 1,
      dust: [{ x: 264, y: 526, r: 40, a: 0.28 }, { x: 348, y: 526, r: 34, a: 0.24 }],
    },
    {
      spineOverride: [[0.03, 0.84], [0.12, 0.83], [0.23, 0.79], [0.33, 0.74], [0.43, 0.71], [0.54, 0.69], [0.63, 0.68], [0.69, 0.68], [0.73, 0.70], [0.76, 0.73], [0.79, 0.75], [0.82, 0.76]],
      neck: 0.08, head: 0.32, jaw: 0.3, eye: 'pain', wound: 1,
      feet: [[300, 522], [340, 518], [204, 522], [244, 518]],
      shadow: { x: 0.48 * 480, y: 0.925 * 580, rx: 0.38 * 480, ry: 0.042 * 580, alpha: 0.62 },
      blood: [{ x: 286, y: 524, rx: 62, ry: 12, a: 0.6 }],
      dust: [{ x: 246, y: 528, r: 42, a: 0.28 }, { x: 360, y: 528, r: 36, a: 0.24 }],
    },
    {
      spineOverride: [[0.03, 0.90], [0.12, 0.885], [0.23, 0.85], [0.33, 0.80], [0.43, 0.77], [0.54, 0.75], [0.63, 0.735], [0.69, 0.75], [0.73, 0.80], [0.76, 0.84], [0.79, 0.855], [0.82, 0.86]],
      neck: 0.1, head: 0.32, jaw: 0.08, headDx: 2, headDy: 2, eye: 'dead', wound: 1,
      feet: [[364, 522], [402, 519], [246, 522], [284, 519]],
      legsOverride: [
        { hip: { x: 303, y: 478 }, knee: { x: 340, y: 494 }, ankle: { x: 360, y: 502 }, foot: { x: 378, y: 515 } },
        { hip: { x: 330, y: 474 }, knee: { x: 366, y: 490 }, ankle: { x: 386, y: 498 }, foot: { x: 404, y: 511 } },
        { hip: { x: 223, y: 502 }, knee: { x: 250, y: 510 }, ankle: { x: 264, y: 514 }, foot: { x: 284, y: 518 } },
        { hip: { x: 250, y: 500 }, knee: { x: 276, y: 508 }, ankle: { x: 292, y: 512 }, foot: { x: 312, y: 516 } },
      ],
      shadow: { x: 0.49 * 480, y: 0.935 * 580, rx: 0.4 * 480, ry: 0.036 * 580, alpha: 0.62 },
      blood: [{ x: 356, y: 523, rx: 74, ry: 12, a: 0.7 }, { x: 262, y: 524, rx: 70, ry: 10, a: 0.52 }],
    },
  ];
  return { idle, walk, run, attack, hurt, roar, limp, death };
}

const BRACHIO_LEG_W = { fn: [25, 18, 14, 13] as [number, number, number, number], ff: [23, 17, 13, 12] as [number, number, number, number], hn: [29, 20, 15, 14] as [number, number, number, number], hf: [27, 19, 14, 13] as [number, number, number, number] };

function renderBrachio(ctx: CanvasRenderingContext2D, pose: BrachioPose, seed: number, frame: number): void {
  const W = 480, H = 580, ground = 522, pal = BRACHIO_PAL;
  const rng = mulberry32(seed);
  const sh = pose.shadow ?? { x: 0.48 * W, y: 0.925 * H, rx: 0.37 * W, ry: 0.04 * H, alpha: 0.58 };
  groundShadow(ctx, sh.x, sh.y, sh.rx, sh.ry, sh.alpha);
  if (pose.blood) for (const b of pose.blood) bloodPool(ctx, b.x, b.y, b.rx, b.ry, rng, b.a ?? 0.7);
  if (pose.dust) for (const d of pose.dust) dustPuff(ctx, rng, d.x, d.y, d.r, d.a ?? 0.24);

  const ctrl: RibbonCtrl[] = BRACHIO_SPINE.map(([u, v, top, bot]) => ({ x: u * W, y: v * H, top: top * H, bot: bot * H }));
  const pivot = { x: 0.46 * W, y: 0.60 * H };
  let headAnchor: Pt; let headRot: number;
  const dx = pose.dx ?? 0, dy = pose.dy ?? 0, pitch = pose.pitch ?? 0;
  if (pose.spineOverride) {
    for (let i = 0; i < ctrl.length; i++) { const o = pose.spineOverride[Math.min(i, pose.spineOverride.length - 1)]; ctrl[i].x = o[0] * W; ctrl[i].y = o[1] * H; }
    const end = ctrl[ctrl.length - 1];
    headAnchor = { x: end.x + (pose.headDx ?? 0), y: end.y + (pose.headDy ?? 0) };
    headRot = (pose.neck ?? 0) + (pose.head ?? 0);
  } else {
    for (const p of ctrl) { rotPt(p, pivot, pitch); p.x += dx; p.y += dy; }
    if (pose.neck) { const np = { x: ctrl[7].x, y: ctrl[7].y }; for (let i = 8; i < ctrl.length; i++) rotPt(ctrl[i], np, pose.neck); }
    if (pose.tail || pose.tailCurl) {
      const tp = { x: ctrl[3].x, y: ctrl[3].y };
      for (let i = 0; i < 3; i++) { const w = (3 - i) / 3; rotPt(ctrl[i], tp, (pose.tail ?? 0) + (pose.tailCurl ?? 0) * w * w); }
    }
    const end = ctrl[ctrl.length - 1];
    headAnchor = { x: end.x, y: end.y };
    headRot = pitch + (pose.neck ?? 0) + (pose.head ?? 0);
  }
  const samples = buildRibbon(ctrl, 8);
  // hips from spine (so death overrides work)
  const hp = (t: number, k: number, ox: number, oy: number): Pt => { const p = sp(atT(samples, t), k); return { x: p.x + ox, y: p.y + oy }; };
  const fnHip = hp(0.54, -0.9, 0, 0);
  const ffHip = hp(0.565, -0.86, 30, -3);
  const hnHip = hp(0.36, -0.88, 0, 0);
  const hfHip = hp(0.385, -0.84, 28, -3);
  const feet = pose.feet ?? [[288, 522], [322, 519], [211, 522], [247, 519]];
  const nTag = (p: Pt, tag: string): Pt => p;
  const ov = pose.legsOverride ?? [];
  const fnLeg = ov[0] ?? makeQuadLeg(fnHip, feet[0], 62, 62, 24, 0.06);
  const ffLeg = ov[1] ?? makeQuadLeg(ffHip, feet[1], 58, 58, 24, 0.08);
  const hnLeg = ov[2] ?? makeQuadLeg(hnHip, feet[2], 58, 58, 22, 0.12);
  const hfLeg = ov[3] ?? makeQuadLeg(hfHip, feet[3], 54, 54, 22, 0.14);
  void nTag;

  // draw far legs
  drawColumnLeg(ctx, ffLeg, BRACHIO_LEG_W.ff, pal, false, rng, 2.1, 6.2, 2.9, 20);
  drawColumnLeg(ctx, hfLeg, BRACHIO_LEG_W.hf, pal, false, rng, 2.1, 6.4, 3.0, 20);

  // body
  fillRibbonBase(ctx, samples, pal, [
    { p: 0, c: shade(pal.dark, -0.34), a: 1 }, { p: 0.2, c: shade(pal.dark, -0.05), a: 1 }, { p: 0.46, c: shade(pal.base, -0.3), a: 1 },
    { p: 0.68, c: shade(pal.base, -0.1), a: 1 }, { p: 0.86, c: shade(pal.light, -0.08), a: 1 }, { p: 1, c: shade(pal.light, 0.16), a: 1 },
  ], 0.46);
  ctx.save(); pathRibbon(ctx, samples); ctx.clip();
  paintBellyAndAO(ctx, samples, pal, 0.85, 0.7, 0.06, 0.95);
  paintMottle(ctx, rng, samples, pal, 40, 22, 70, 0.05, 0.95, -0.55, 0.88, 0.24);
  paintBands(ctx, rng, samples, pal.stripe, { count: 8, alpha: 0.22, reach: 0.55, width: 44, lean: -0.4, t0: 0.08, t1: 0.8 });
  paintScales(ctx, rng, samples, pal, { spacing: 7.4, size: 4.2, alpha: 0.58 });
  // heavy neck folds
  for (let t = 0.68; t < 0.975; t += 0.026) {
    const s = atT(samples, t);
    const a = sp(s, 0.82), b = sp(s, -0.72);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.quadraticCurveTo((a.x + b.x) / 2 + s.tx * 5, (a.y + b.y) / 2 + s.ty * 5, b.x, b.y);
    ctx.strokeStyle = 'rgba(10, 14, 13, 0.28)'; ctx.lineWidth = 2.6; ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(a.x + s.tx * 2, a.y + s.ty * 2);
    ctx.quadraticCurveTo((a.x + b.x) / 2 + s.tx * 7, (a.y + b.y) / 2 + s.ty * 7, b.x + s.tx * 2, b.y + s.ty * 2);
    ctx.strokeStyle = rgba(rimWarm(pal), 0.16); ctx.lineWidth = 1.6; ctx.stroke();
  }
  // skin folds torso
  for (let i = 0; i < 8; i++) {
    const a = rrange(rng, 0.16, 0.62), b = Math.min(0.85, a + rrange(rng, 0.04, 0.1)), k = rrange(rng, -0.55, 0.5);
    const pts: Pt[] = [];
    for (let j = 0; j <= 5; j++) { const sm = atT(samples, lerp(a, b, j / 5)); pts.push(sp(sm, k + Math.sin(j * 1.3 + i) * 0.03)); }
    tracePts(ctx, pts, false); ctx.strokeStyle = 'rgba(10,13,12,0.24)'; ctx.lineWidth = rrange(rng, 2, 3.6); ctx.stroke();
    tracePts(ctx, pts.map((q) => ({ x: q.x - 1.5, y: q.y - 2.5 })), false); ctx.strokeStyle = rgba(rimWarm(pal), 0.14); ctx.lineWidth = 1.4; ctx.stroke();
  }
  paintWet(ctx, rng, samples, pal, { strength: 1, k0: 0.3, k1: 0.98, streaks: 12 });
  paintGlobalAO(ctx, bboxOfSamples(samples), 0.74);
  // scars + wound
  paintScar(ctx, ...(() => { const q = sp(atT(samples, 0.5), 0.2); return [q.x, q.y] as [number, number]; })(), 0.72, 62, rng, pal, 0.68);
  paintScar(ctx, ...(() => { const q = sp(atT(samples, 0.58), 0.5); return [q.x, q.y] as [number, number]; })(), 0.95, 34, rng, pal, 0.58);
  if ((pose.wound ?? 0) > 0.02) {
    const w = clamp(pose.wound ?? 1, 0, 1);
    const q1 = sp(atT(samples, 0.5), -0.05); const q2 = sp(atT(samples, 0.58), 0.38);
    paintWound(ctx, q1.x, q1.y, 0.74, 58, rng, pal, { severity: w, streakLen: 48 });
    paintWound(ctx, q2.x, q2.y, 0.9, 32, rng, pal, { severity: w * 0.9, streakLen: 34 });
  }
  ctx.restore();
  paintRimAndContour(ctx, samples, pal, { lw: 2.6, rim: 1, contour: 0.88 });

  // near legs (hind then front)
  drawColumnLeg(ctx, hnLeg, BRACHIO_LEG_W.hn, pal, true, rng, 2.4, 7, 3.3, 22);
  drawColumnLeg(ctx, fnLeg, BRACHIO_LEG_W.fn, pal, true, rng, 2.4, 7, 3.3, 22);

  // head
  ctx.save(); ctx.translate(headAnchor.x, headAnchor.y); ctx.rotate(headRot);
  drawBrachioHead(ctx, pose.jaw ?? 0, pose.eye ?? 'normal', pose.wound ?? 0, frame);
  ctx.restore();
}

/* ============================================================================
 * 13. TRICERATOPS (440×320) — bulky, horned, scalloped frill
 * ========================================================================== */

const TRIKE_PAL: SkinPalette = {
  base: [124, 108, 86],
  dark: [44, 37, 28],
  light: [196, 172, 132],
  belly: [162, 146, 114],
  stripe: [68, 56, 40],
  accent: [206, 78, 48],
  claw: [52, 42, 32],
  mouth: [88, 48, 38],
  tongue: [154, 76, 60],
  tooth: [228, 216, 186],
  wet: [255, 244, 214],
  rim: [128, 182, 178],
  contour: [14, 12, 9],
};

const TRIKE_SPINE: Array<[number, number, number, number]> = [
  [0.05, 0.655, 0.014, 0.014],
  [0.14, 0.635, 0.034, 0.036],
  [0.25, 0.60, 0.078, 0.086],
  [0.37, 0.57, 0.12, 0.136],
  [0.50, 0.555, 0.14, 0.158],
  [0.60, 0.55, 0.14, 0.162],
  [0.68, 0.53, 0.105, 0.122],
  [0.72, 0.535, 0.09, 0.10],
];

interface TrikePose {
  dx?: number; dy?: number; pitch?: number; neck?: number; head?: number; headDx?: number; headDy?: number; jaw?: number; tail?: number; tailCurl?: number;
  feet?: [[number, number], [number, number], [number, number], [number, number]];
  eye?: EyeState;
  wound?: number;
  spineOverride?: Array<[number, number]>;
  legsOverride?: [QuadLeg?, QuadLeg?, QuadLeg?, QuadLeg?];
  shadow?: { x: number; y: number; rx: number; ry: number; alpha: number };
  blood?: Array<{ x: number; y: number; rx: number; ry: number; a?: number }>;
  dust?: Array<{ x: number; y: number; r: number; a?: number }>;
}

function drawTrikeHead(ctx: CanvasRenderingContext2D, jaw: number, eye: EyeState, wound: number, frame: number): void {
  const pal = TRIKE_PAL;
  const rng = mulberry32(frame * 223 + 1319);
  const jawA = clamp(jaw, 0, 1) * 0.55;
  const pivot = { x: 0, y: 8 };

  // ---------- frill (behind the skull) ----------
  const frillCtrl: Pt[] = [
    { x: 6, y: -40 }, { x: 26, y: -52 }, { x: 44, y: -72 }, { x: 48, y: -96 }, { x: 38, y: -116 },
    { x: 18, y: -128 }, { x: -6, y: -132 }, { x: -30, y: -126 }, { x: -48, y: -110 }, { x: -56, y: -86 },
    { x: -52, y: -64 }, { x: -38, y: -46 }, { x: -18, y: -36 },
  ];
  // scalloped bumps along the rim
  const frillPts = catmullPts(frillCtrl, 8, true);
  ctx.beginPath();
  for (let i = 0; i < frillPts.length; i++) {
    const p = frillPts[i];
    const prev = frillPts[(i - 1 + frillPts.length) % frillPts.length];
    const next = frillPts[(i + 1) % frillPts.length];
    let nx = next.y - prev.y, ny = -(next.x - prev.x);
    const m = Math.hypot(nx, ny) || 1; nx /= m; ny /= m;
    const bump = 4 + 3.2 * Math.sin(i * 0.74 + 0.5) + 2 * Math.sin(i * 0.31);
    const q = { x: p.x + nx * bump, y: p.y + ny * bump };
    if (i === 0) ctx.moveTo(q.x, q.y); else ctx.lineTo(q.x, q.y);
  }
  ctx.closePath();
  const fg = ctx.createRadialGradient(-4, -78, 10, -6, -86, 92);
  fg.addColorStop(0, 'rgb(176, 96, 62)'); fg.addColorStop(0.45, 'rgb(154, 76, 48)'); fg.addColorStop(0.8, 'rgb(104, 50, 34)'); fg.addColorStop(1, 'rgb(60, 30, 22)');
  ctx.fillStyle = fg; ctx.fill();
  ctx.save(); ctx.clip();
  // radiating bony ribs
  for (let i = 0; i < 13; i++) {
    const a = lerp(-2.8, -0.3, i / 12);
    const bx = -12, by = -54;
    ctx.beginPath();
    ctx.moveTo(bx, by);
    ctx.quadraticCurveTo(bx + Math.cos(a) * 40, by + Math.sin(a) * 46, bx + Math.cos(a) * 84, by + Math.sin(a) * 78);
    ctx.strokeStyle = i % 2 ? 'rgba(70, 32, 20, 0.44)' : 'rgba(248, 208, 150, 0.34)'; ctx.lineWidth = i % 2 ? 4 : 2.2; ctx.stroke();
  }
  // dark blotches / eye-spots
  for (let i = 0; i < 12; i++) {
    const a = rrange(rng, -2.7, -0.4), rr = rrange(rng, 34, 76);
    const x = -10 + Math.cos(a) * rr, y = -58 + Math.sin(a) * rr * 0.86;
    ctx.beginPath(); ctx.ellipse(x, y, rrange(rng, 4, 8), rrange(rng, 2.6, 5), a + PI / 2, 0, TAU);
    ctx.fillStyle = 'rgba(64, 28, 18, 0.5)'; ctx.fill();
    ctx.beginPath(); ctx.ellipse(x - 1, y - 1.4, 1.8, 1.1, a, 0, TAU); ctx.fillStyle = 'rgba(255, 220, 160, 0.35)'; ctx.fill();
  }
  // pale outer rim highlight
  strokeOpen(ctx, [{ x: 34, y: -114 }, { x: 16, y: -127 }, { x: -6, y: -131 }, { x: -31, y: -124 }, { x: -50, y: -106 }], 'rgba(248, 214, 160, 0.5)', 4);
  ctx.restore();
  ctx.strokeStyle = rgba(pal.contour, 0.94); ctx.lineWidth = 2.4; ctx.stroke();
  strokeOpen(ctx, [{ x: 30, y: -113 }, { x: 14, y: -125 }, { x: -6, y: -129 }, { x: -31, y: -122 }], 'rgba(250, 220, 168, 0.6)', 2);
  // frill base shadow
  const fsh = ctx.createRadialGradient(8, -46, 4, 8, -46, 44);
  fsh.addColorStop(0, 'rgba(12,9,7,0.66)'); fsh.addColorStop(1, 'rgba(12,9,7,0)');
  ctx.fillStyle = fsh; ctx.beginPath(); ctx.arc(8, -46, 44, 0, TAU); ctx.fill();

  // ---------- mouth cavity + tongue ----------
  if (jaw > 0.03) {
    const lipU: Pt[] = [{ x: 14, y: 12 }, { x: 34, y: 12 }, { x: 54, y: 12 }, { x: 72, y: 11 }, { x: 88, y: 9 }];
    const lipL: Pt[] = [{ x: 16, y: 12 }, { x: 36, y: 13 }, { x: 56, y: 13 }, { x: 74, y: 12 }, { x: 88, y: 8 }];
    const lr = lipL.map((p) => rotLocal(p, pivot, jawA));
    ctx.beginPath(); ctx.moveTo(8, 10);
    for (const p of lipU) ctx.lineTo(p.x, p.y);
    ctx.lineTo(lr[lr.length - 1].x, lr[lr.length - 1].y);
    for (let i = lr.length - 2; i >= 0; i--) ctx.lineTo(lr[i].x, lr[i].y);
    ctx.closePath();
    const mg = ctx.createLinearGradient(0, 10, 70, 46);
    mg.addColorStop(0, 'rgba(28,10,8,1)'); mg.addColorStop(0.5, 'rgba(96,38,28,1)'); mg.addColorStop(1, 'rgba(132,58,42,1)');
    ctx.fillStyle = mg; ctx.fill();
    ctx.save(); ctx.translate(pivot.x, pivot.y); ctx.rotate(jawA); ctx.translate(-pivot.x, -pivot.y);
    fillBlob(ctx, [{ x: 18, y: 10 }, { x: 38, y: 11 }, { x: 60, y: 11 }, { x: 80, y: 9 }, { x: 82, y: 6 }, { x: 74, y: 13 }, { x: 54, y: 15 }, { x: 34, y: 14 }, { x: 18, y: 13 }], rgba(pal.tongue, 1), { color: 'rgba(54,20,14,0.8)', lw: 1.2 }, 6);
    ctx.restore();
  }

  // ---------- lower jaw / beak ----------
  const lower: Pt[] = [
    { x: -12, y: 10 }, { x: -2, y: 19 }, { x: 14, y: 26 }, { x: 34, y: 30 }, { x: 54, y: 30 }, { x: 70, y: 27 },
    { x: 82, y: 22 }, { x: 90, y: 14 }, { x: 88, y: 8 }, { x: 78, y: 11 }, { x: 64, y: 13 }, { x: 48, y: 13 }, { x: 32, y: 12 }, { x: 16, y: 10 }, { x: 2, y: 8 },
  ];
  ctx.save(); ctx.translate(pivot.x, pivot.y); ctx.rotate(jawA); ctx.translate(-pivot.x, -pivot.y);
  const lpath = pathFromSmooth(lower, true, 8);
  const lg = ctx.createLinearGradient(10, 8, 40, 34);
  lg.addColorStop(0, rgba(shade(pal.dark, 0.02), 1)); lg.addColorStop(0.5, rgba(shade(pal.base, -0.22), 1)); lg.addColorStop(1, rgba(shade(pal.belly, 0.02), 1));
  ctx.fillStyle = lg; ctx.fill(lpath);
  ctx.save(); ctx.clip(lpath);
  // dark beak tip
  const bgl = ctx.createLinearGradient(64, 12, 92, 20);
  bgl.addColorStop(0, 'rgba(58,44,30,0)'); bgl.addColorStop(0.55, 'rgba(52,38,26,0.9)'); bgl.addColorStop(1, 'rgba(30,22,14,0.98)');
  ctx.fillStyle = bgl; ctx.fillRect(58, 6, 38, 30);
  paintBlobScales(ctx, rng, 0, 12, 70, 28, 34, 1.3, 2.7, pal, 0.5);
  strokeOpen(ctx, [{ x: 16, y: 22 }, { x: 42, y: 29 }, { x: 70, y: 26 }], rgba(pal.wet, 0.34), 2);
  if (wound > 0.02) paintWound(ctx, 44, 20, 0.16, 26, rng, pal, { severity: wound * 0.9, streakLen: 16 });
  ctx.restore();
  ctx.strokeStyle = rgba(pal.contour, 0.94); ctx.lineWidth = 2.2; ctx.stroke(lpath);
  strokeOpen(ctx, [{ x: 8, y: 21 }, { x: 36, y: 31 }, { x: 66, y: 28 }, { x: 86, y: 16 }], rgba(pal.rim, 0.32), 1.6);
  strokeOpen(ctx, [{ x: 76, y: 13 }, { x: 86, y: 10 }], 'rgba(250, 236, 204, 0.44)', 2);
  // lower teeth
  for (const [x, y, len] of [[32, 12, 5], [42, 12, 6], [52, 12, 5.5], [62, 12, 6], [72, 11, 5]] as Array<[number, number, number]>) {
    paintTooth(ctx, x, y, -PI / 2, len, 4.2, pal, -1, 0.92, false);
  }
  ctx.restore();

  // ---------- upper skull ----------
  const upper: Pt[] = [
    { x: -22, y: -8 }, { x: -16, y: -30 }, { x: -2, y: -44 }, { x: 18, y: -48 }, { x: 40, y: -46 },
    { x: 58, y: -38 }, { x: 72, y: -26 }, { x: 84, y: -14 }, { x: 94, y: 0 }, { x: 96, y: 8 },
    { x: 90, y: 13 }, { x: 78, y: 12 }, { x: 64, y: 13 }, { x: 48, y: 13 }, { x: 32, y: 13 }, { x: 16, y: 12 }, { x: 2, y: 10 }, { x: -10, y: 6 },
  ];
  const upath = pathFromSmooth(upper, true, 8);
  const ug = ctx.createLinearGradient(24, -50, 8, 16);
  ug.addColorStop(0, rgba(shade(pal.light, 0.08), 1)); ug.addColorStop(0.32, rgba(shade(pal.base, 0.08), 1));
  ug.addColorStop(0.64, rgba(shade(pal.base, -0.26), 1)); ug.addColorStop(1, rgba(shade(pal.dark, 0.16), 1));
  ctx.fillStyle = ug; ctx.fill(upath);
  ctx.save(); ctx.clip(upath);
  for (const [x, y, r, a, c] of [[10, -28, 20, 0.3, pal.stripe], [42, -30, 18, 0.26, pal.stripe], [64, -18, 16, 0.28, pal.stripe], [30, -12, 18, 0.2, pal.light], [54, -8, 14, 0.18, pal.light], [82, -2, 12, 0.28, shade(pal.dark, 0.06)]] as Array<[number, number, number, number, RGB]>) {
    const gg = ctx.createRadialGradient(x, y, 0, x, y, r);
    gg.addColorStop(0, rgba(c, a)); gg.addColorStop(1, rgba(c, 0));
    ctx.fillStyle = gg; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
  }
  paintBlobScales(ctx, rng, -18, -46, 94, 13, 96, 1.6, 3.8, pal, 0.58, (x, y) => (Math.hypot(x - 24, y + 28) < 13 ? 0.6 : 1));
  // beak overlay
  const bgu = ctx.createLinearGradient(64, -20, 96, 8);
  bgu.addColorStop(0, 'rgba(58,44,30,0)'); bgu.addColorStop(0.5, 'rgba(58,44,30,0.86)'); bgu.addColorStop(1, 'rgba(30,22,14,1)');
  ctx.fillStyle = bgu;
  ctx.beginPath(); ctx.moveTo(62, -24); ctx.quadraticCurveTo(82, -14, 96, 6); ctx.lineTo(90, 13); ctx.lineTo(76, 12); ctx.quadraticCurveTo(72, -2, 54, -14); ctx.closePath(); ctx.fill();
  strokeOpen(ctx, [{ x: 72, y: -12 }, { x: 86, y: -3 }, { x: 92, y: 6 }], 'rgba(250, 238, 206, 0.5)', 2);
  // cheek jugal flare
  fillBlob(ctx, [{ x: 4, y: 2 }, { x: 16, y: 12 }, { x: 32, y: 16 }, { x: 28, y: 8 }, { x: 14, y: 2 }], rgba(shade(pal.light, 0.12), 0.42));
  strokeOpen(ctx, [{ x: 4, y: 3 }, { x: 16, y: 13 }, { x: 31, y: 16 }], rgba(rimWarm(pal), 0.48), 2.2);
  strokeOpen(ctx, [{ x: 8, y: 0 }, { x: 26, y: 8 }, { x: 44, y: 8 }], 'rgba(12,10,7,0.4)', 2);
  // brow + eye
  const sock = ctx.createRadialGradient(24, -28, 2, 24, -28, 15);
  sock.addColorStop(0, 'rgba(10,8,6,0.96)'); sock.addColorStop(0.65, 'rgba(14,11,8,0.7)'); sock.addColorStop(1, 'rgba(14,11,8,0)');
  ctx.fillStyle = sock; ctx.beginPath(); ctx.ellipse(24, -28, 15, 12, -0.12, 0, TAU); ctx.fill();
  paintEye(ctx, 24, -28, 5.3, { iris: [238, 178, 70], state: eye, glow: 0.45, look: 0.3, lidColor: [98, 82, 56] });
  fillBlob(ctx, [{ x: 8, y: -36 }, { x: 20, y: -44 }, { x: 36, y: -41 }, { x: 42, y: -34 }, { x: 30, y: -34 }, { x: 16, y: -33 }], rgba(shade(pal.light, 0.24), 0.5));
  strokeOpen(ctx, [{ x: 9, y: -37 }, { x: 22, y: -43 }, { x: 38, y: -39 }], rgba(rimWarm(pal), 0.68), 2.4);
  strokeOpen(ctx, [{ x: 12, y: -33 }, { x: 26, y: -36 }, { x: 40, y: -32 }], 'rgba(10,8,6,0.62)', 2.6);
  // nostril
  ctx.save(); ctx.translate(66, -12); ctx.rotate(-0.35);
  ctx.beginPath(); ctx.ellipse(0, 0, 3.4, 1.8, 0, 0, TAU); ctx.fillStyle = 'rgba(9,7,5,0.94)'; ctx.fill();
  ctx.beginPath(); ctx.ellipse(0, 0, 4.4, 2.4, 0, PI * 0.94, PI * 1.96); ctx.strokeStyle = rgba(rimWarm(pal), 0.56); ctx.lineWidth = 1.4; ctx.stroke();
  ctx.restore();
  // wrinkles + scars
  for (const [x0, y0, x1, y1] of [[48, -30, 47, -18], [58, -24, 57, -13], [70, -18, 69, -8]] as Array<[number, number, number, number]>) {
    strokeOpen(ctx, [{ x: x0, y: y0 }, { x: x0 + 1, y: (y0 + y1) / 2 }, { x: x1, y: y1 }], 'rgba(12,10,7,0.42)', 1.6);
  }
  paintScar(ctx, 46, -24, 1.0, 24, rng, pal, 0.68);
  paintScar(ctx, 68, -18, 0.9, 14, rng, pal, 0.58);
  paintScar(ctx, 20, -12, 0.8, 16, rng, pal, 0.56);
  if (wound > 0.02) {
    paintWound(ctx, 46, -18, 0.56, 26, rng, pal, { severity: wound, streakLen: 24 });
    paintWound(ctx, 72, -10, 0.4, 16, rng, pal, { severity: wound * 0.9, streakLen: 16 });
  }
  // wet sheen
  strokeOpen(ctx, [{ x: 2, y: -42 }, { x: 18, y: -45 }, { x: 36, y: -41 }], 'rgba(255,248,232,0.44)', 2.6);
  strokeOpen(ctx, [{ x: 50, y: -32 }, { x: 68, y: -22 }, { x: 84, y: -8 }], 'rgba(255,248,232,0.44)', 2.8);
  for (const [x, y, rx, ry] of [[14, -38, 6, 2.2], [58, -28, 7, 2.4], [80, -12, 5, 2]] as Array<[number, number, number, number]>) {
    ctx.beginPath(); ctx.ellipse(x, y, rx, ry, -0.35, 0, TAU); ctx.fillStyle = 'rgba(255,250,238,0.42)'; ctx.fill();
  }
  ctx.restore();
  // contour + rim
  ctx.strokeStyle = rgba(pal.contour, 0.96); ctx.lineWidth = 2.4; ctx.stroke(upath);
  const rim: Pt[] = [{ x: -20, y: -20 }, { x: -12, y: -36 }, { x: 2, y: -45 }, { x: 20, y: -48 }, { x: 40, y: -46 }, { x: 58, y: -39 }, { x: 73, y: -27 }, { x: 85, y: -14 }, { x: 94, y: 0 }];
  strokeOpen(ctx, rim, rgba(rimWarm(pal), 0.24), 6); strokeOpen(ctx, rim, rgba(rimWarm(pal), 0.82), 2.2);
  // upper lip / teeth
  strokeOpen(ctx, [{ x: 14, y: 12 }, { x: 34, y: 12.4 }, { x: 54, y: 12 }, { x: 72, y: 11 }, { x: 86, y: 10 }], 'rgba(86,42,32,0.94)', 3.4);
  for (const [x, y, len] of [[28, 12, 5.5], [38, 12, 6.5], [48, 12, 6], [58, 12, 6.5], [68, 11, 5.5], [78, 11, 5], [86, 10, 4.5]] as Array<[number, number, number]>) {
    paintTooth(ctx, x, y, PI / 2, len, 4.4, pal, 1, 0.94, false);
  }

  // ---------- horns (drawn over the skull) ----------
  // far brow horn
  {
    const base = { x: 40, y: -42 }, tip = { x: 68, y: -94 };
    const mid = { x: 56, y: -66 };
    const hc = buildRibbon([
      { x: base.x, y: base.y, top: 7.5, bot: 7.5 }, { x: mid.x - 4, y: mid.y, top: 6, bot: 6 }, { x: tip.x, y: tip.y, top: 1.4, bot: 1.4 },
    ], 8);
    const hg = ctx.createLinearGradient(base.x, base.y, tip.x, tip.y);
    hg.addColorStop(0, 'rgb(142, 124, 92)'); hg.addColorStop(0.35, 'rgb(196, 176, 138)'); hg.addColorStop(0.82, 'rgb(238, 226, 198)'); hg.addColorStop(1, 'rgb(250, 242, 220)');
    pathRibbon(ctx, hc); ctx.fillStyle = hg; ctx.fill();
    ctx.strokeStyle = rgba(pal.contour, 0.94); ctx.lineWidth = 2; ctx.stroke();
    strokeOpen(ctx, [{ x: 44, y: -48 }, { x: 56, y: -66 }, { x: 66, y: -88 }], 'rgba(255, 250, 236, 0.6)', 2);
  }
  // near brow horn
  {
    const base = { x: 26, y: -38 }, tip = { x: 46, y: -98 };
    const hc = buildRibbon([
      { x: base.x, y: base.y, top: 10.5, bot: 10.5 }, { x: 32, y: -62, top: 8.6, bot: 8.6 }, { x: 39, y: -82, top: 5.2, bot: 5.2 }, { x: tip.x, y: tip.y, top: 1.6, bot: 1.6 },
    ], 8);
    // bony boss at the base
    ctx.beginPath(); ctx.ellipse(base.x, base.y, 15, 11, -0.3, 0, TAU);
    const bg = ctx.createRadialGradient(base.x - 4, base.y - 5, 2, base.x, base.y, 17);
    bg.addColorStop(0, 'rgb(206, 186, 148)'); bg.addColorStop(0.6, 'rgb(150, 128, 92)'); bg.addColorStop(1, 'rgb(84, 66, 46)');
    ctx.fillStyle = bg; ctx.fill(); ctx.strokeStyle = rgba(pal.contour, 0.9); ctx.lineWidth = 2; ctx.stroke();
    const hg = ctx.createLinearGradient(base.x, base.y, tip.x, tip.y);
    hg.addColorStop(0, 'rgb(164, 144, 108)'); hg.addColorStop(0.32, 'rgb(216, 196, 158)'); hg.addColorStop(0.8, 'rgb(246, 236, 210)'); hg.addColorStop(1, 'rgb(255, 250, 232)');
    pathRibbon(ctx, hc); ctx.fillStyle = hg; ctx.fill();
    ctx.strokeStyle = rgba(pal.contour, 0.94); ctx.lineWidth = 2.2; ctx.stroke();
    // growth rings
    for (let i = 1; i <= 4; i++) {
      const s = atT(hc, 0.16 + i * 0.14); const a = sp(s, 0.8), b = sp(s, -0.8);
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.quadraticCurveTo((a.x + b.x) / 2 + 2, (a.y + b.y) / 2, b.x, b.y);
      ctx.strokeStyle = 'rgba(96, 76, 50, 0.42)'; ctx.lineWidth = 1.6; ctx.stroke();
    }
    strokeOpen(ctx, [{ x: 28, y: -44 }, { x: 34, y: -66 }, { x: 40, y: -86 }, { x: 45, y: -95 }], 'rgba(255, 252, 240, 0.66)', 2.2);
    strokeOpen(ctx, [{ x: 22, y: -40 }, { x: 28, y: -60 }, { x: 36, y: -82 }], rgba(pal.rim, 0.34), 1.8);
  }
  // nose horn
  {
    const base = { x: 64, y: -14 }, tip = { x: 74, y: -50 };
    const hc = buildRibbon([
      { x: base.x, y: base.y, top: 8, bot: 8 }, { x: 67, y: -30, top: 5.4, bot: 5.4 }, { x: tip.x, y: tip.y, top: 1.5, bot: 1.5 },
    ], 8);
    const hg = ctx.createLinearGradient(base.x, base.y, tip.x, tip.y);
    hg.addColorStop(0, 'rgb(146, 124, 88)'); hg.addColorStop(0.4, 'rgb(206, 186, 148)'); hg.addColorStop(1, 'rgb(252, 244, 222)');
    pathRibbon(ctx, hc); ctx.fillStyle = hg; ctx.fill();
    ctx.strokeStyle = rgba(pal.contour, 0.94); ctx.lineWidth = 2; ctx.stroke();
    strokeOpen(ctx, [{ x: 64, y: -20 }, { x: 68, y: -34 }, { x: 72, y: -46 }], 'rgba(255, 252, 240, 0.62)', 1.8);
  }

  // blood at mouth corner
  if (wound > 0.4) {
    strokeOpen(ctx, [{ x: 22, y: 14 }, { x: 26, y: 26 }, { x: 24, y: 36 }], 'rgba(116,18,18,0.62)', 2.4);
    strokeOpen(ctx, [{ x: 66, y: 14 }, { x: 68, y: 24 }], 'rgba(100,14,16,0.52)', 2);
  }
}

function trikePoses(): Record<'idle' | 'walk' | 'run' | 'attack' | 'hurt' | 'roar' | 'limp' | 'death', TrikePose[]> {
  const F0: [number, number] = [264, 288], F1: [number, number] = [296, 285], H0: [number, number] = [196, 288], H1: [number, number] = [230, 285];
  const idle: TrikePose[] = [
    { dy: 0, neck: 0.0, head: 0.03, jaw: 0.04, tail: 0.03, feet: [F0, F1, H0, H1] },
    { dy: 1.8, neck: 0.02, head: 0.06, jaw: 0.1, tail: 0.0, tailCurl: -0.06, feet: [F0, F1, H0, H1] },
  ];
  const walk: TrikePose[] = [0, 1, 2, 3].map((i) => {
    const ph = [0, 0.25, 0.5, 0.75][i];
    const fn = gaitFoot(F0, ph, 18, 10);
    const ff = gaitFoot(F1, (ph + 0.25) % 1, 18, 10);
    const hn = gaitFoot(H0, (ph + 0.75) % 1, 17, 9);
    const hf = gaitFoot(H1, (ph + 0.5) % 1, 17, 9);
    return {
      dx: 1.2 * Math.sin(TAU * ph), dy: 1.3 - 1.5 * Math.cos(TAU * 2 * ph), pitch: 0.015,
      neck: 0.02 + 0.03 * Math.sin(TAU * ph + 0.5), head: 0.03 + 0.04 * Math.sin(TAU * ph + 1.2), jaw: 0.06,
      tail: 0.05 + 0.06 * Math.sin(TAU * ph + 0.6), tailCurl: 0.14 * Math.sin(TAU * ph + 0.2), feet: [fn, ff, hn, hf],
    };
  });
  const run: TrikePose[] = [0, 1, 2, 3].map((i) => {
    const p = i / 4;
    const bob = [2, 6, -2, -6][i];
    const fn = gaitFoot(F0, p, 31, 20);
    const ff = gaitFoot(F1, (p + 0.12) % 1, 31, 20);
    const hn = gaitFoot(H0, (p + 0.5) % 1, 29, 18);
    const hf = gaitFoot(H1, (p + 0.62) % 1, 29, 18);
    return {
      dx: 6 + 2 * Math.sin(TAU * p), dy: bob, pitch: 0.05 + 0.02 * Math.sin(TAU * p + 0.4),
      neck: 0.05 + 0.04 * Math.sin(TAU * p + 1.1), head: 0.08 + 0.05 * Math.sin(TAU * p + 1.8), jaw: 0.14,
      tail: 0.12 + 0.07 * Math.sin(TAU * p + 0.4), tailCurl: 0.16 * Math.sin(TAU * p + 0.1), feet: [fn, ff, hn, hf],
      dust: [{ x: fn[0] - 22, y: 292, r: 28, a: 0.24 }, { x: hn[0] - 26, y: 291, r: 24, a: 0.2 }],
    };
  });
  const attack: TrikePose[] = [
    { dx: -9, dy: -3, pitch: -0.05, neck: -0.04, head: -0.1, jaw: 0.08, tail: 0.08, feet: [F0, F1, H0, H1], eye: 'fierce' },
    {
      dx: 8, dy: 3, pitch: 0.09, neck: 0.09, head: 0.2, headDx: 4, headDy: 2, jaw: 0.36, tail: 0.18, tailCurl: 0.06,
      feet: [[288, 288], [298, 284], [190, 288], [232, 284]], eye: 'fierce',
      dust: [{ x: 250, y: 293, r: 32, a: 0.3 }, { x: 312, y: 293, r: 28, a: 0.26 }],
    },
    { dx: 4, dy: 4, pitch: 0.07, neck: 0.05, head: 0.12, jaw: 0.18, tail: 0.1, tailCurl: 0.1, feet: [[280, 288], [298, 285], [194, 288], [230, 285]], eye: 'fierce', dust: [{ x: 246, y: 293, r: 26, a: 0.2 }] },
  ];
  const hurt: TrikePose[] = [
    { dx: -10, dy: 5, pitch: -0.045, neck: -0.1, head: -0.08, headDx: -3, headDy: -2, jaw: 0.42, tail: -0.06, tailCurl: -0.12, feet: [[258, 288], [300, 282], [196, 288], [232, 284]], eye: 'pain', wound: 1, dust: [{ x: 246, y: 293, r: 28, a: 0.2 }] },
  ];
  const roar: TrikePose[] = [
    { dx: 0, dy: -2, pitch: -0.02, neck: -0.08, head: -0.12, jaw: 0.28, tail: 0.06, feet: [F0, F1, H0, H1], eye: 'fierce' },
    { dx: -2, dy: -4, pitch: -0.04, neck: -0.14, head: -0.18, jaw: 0.72, tail: 0.12, tailCurl: 0.06, feet: [[262, 288], [298, 285], [194, 288], [232, 285]], eye: 'fierce', dust: [{ x: 248, y: 293, r: 28, a: 0.18 }, { x: 316, y: 293, r: 24, a: 0.16 }] },
  ];
  const limp: TrikePose[] = [
    { dx: 0, dy: 4, pitch: 0.03, neck: 0.06, head: 0.1, jaw: 0.1, tail: -0.06, feet: [[272, 288], [296, 285], [206, 288], [226, 284]], eye: 'pain', wound: 0.82 },
    { dx: -1, dy: 6, pitch: 0.04, neck: 0.08, head: 0.12, jaw: 0.14, tail: -0.08, feet: [[262, 288], [300, 285], [190, 288], [236, 278]], eye: 'pain', wound: 0.82, dust: [{ x: 228, y: 290, r: 14, a: 0.18 }] },
    { dx: 1, dy: 4, pitch: 0.02, neck: 0.05, head: 0.09, jaw: 0.09, tail: -0.05, feet: [[270, 280], [296, 285], [196, 288], [230, 285]], eye: 'pain', wound: 0.82 },
  ];
  const death: TrikePose[] = [
    {
      dx: -5, dy: 16, pitch: 0.07, neck: 0.08, head: 0.12, jaw: 0.4, tail: -0.02,
      feet: [[266, 288], [300, 284], [192, 288], [232, 284]], eye: 'pain', wound: 1,
      dust: [{ x: 248, y: 293, r: 36, a: 0.28 }, { x: 320, y: 293, r: 30, a: 0.24 }],
    },
    {
      spineOverride: [[0.07, 0.80], [0.15, 0.785], [0.25, 0.75], [0.36, 0.71], [0.48, 0.685], [0.59, 0.67], [0.67, 0.665], [0.72, 0.67]],
      neck: 0.08, head: 0.28, jaw: 0.32, eye: 'pain', wound: 1,
      feet: [[286, 288], [322, 285], [208, 288], [248, 285]],
      shadow: { x: 0.48 * 440, y: 0.925 * 320, rx: 0.4 * 440, ry: 0.056 * 320, alpha: 0.62 },
      blood: [{ x: 300, y: 291, rx: 46, ry: 9, a: 0.62 }],
      dust: [{ x: 236, y: 294, r: 38, a: 0.28 }, { x: 340, y: 294, r: 32, a: 0.24 }],
    },
    {
      spineOverride: [[0.07, 0.875], [0.15, 0.86], [0.25, 0.825], [0.36, 0.785], [0.48, 0.76], [0.59, 0.745], [0.67, 0.74], [0.72, 0.745]],
      neck: 0.08, head: 0.3, jaw: 0.09, headDx: 2, headDy: 2, eye: 'dead', wound: 1,
      legsOverride: [
        { hip: { x: 268, y: 272 }, knee: { x: 294, y: 282 }, ankle: { x: 288, y: 287 }, foot: { x: 302, y: 289 } },
        { hip: { x: 298, y: 268 }, knee: { x: 324, y: 279 }, ankle: { x: 316, y: 284 }, foot: { x: 330, y: 286 } },
        { hip: { x: 226, y: 275 }, knee: { x: 252, y: 281 }, ankle: { x: 244, y: 286 }, foot: { x: 258, y: 288 } },
        { hip: { x: 254, y: 272 }, knee: { x: 280, y: 279 }, ankle: { x: 272, y: 284 }, foot: { x: 286, y: 286 } },
      ],
      shadow: { x: 0.49 * 440, y: 0.94 * 320, rx: 0.43 * 440, ry: 0.05 * 320, alpha: 0.62 },
      blood: [{ x: 330, y: 286, rx: 44, ry: 9, a: 0.7 }, { x: 236, y: 288, rx: 36, ry: 7, a: 0.5 }],
    },
  ];
  return { idle, walk, run, attack, hurt, roar, limp, death };
}

const TRIKE_LEG_W = { fn: [15, 13, 11, 11] as [number, number, number, number], ff: [14, 12, 10, 10] as [number, number, number, number], hn: [17, 14, 12, 12] as [number, number, number, number], hf: [16, 13, 11, 11] as [number, number, number, number] };

function renderTrike(ctx: CanvasRenderingContext2D, pose: TrikePose, seed: number, frame: number): void {
  const W = 440, H = 320, ground = 288, pal = TRIKE_PAL;
  const rng = mulberry32(seed);
  const sh = pose.shadow ?? { x: 0.47 * W, y: 0.922 * H, rx: 0.37 * W, ry: 0.05 * H, alpha: 0.58 };
  groundShadow(ctx, sh.x, sh.y, sh.rx, sh.ry, sh.alpha);
  if (pose.blood) for (const b of pose.blood) bloodPool(ctx, b.x, b.y, b.rx, b.ry, rng, b.a ?? 0.7);
  if (pose.dust) for (const d of pose.dust) dustPuff(ctx, rng, d.x, d.y, d.r, d.a ?? 0.24);

  const ctrl: RibbonCtrl[] = TRIKE_SPINE.map(([u, v, top, bot]) => ({ x: u * W, y: v * H, top: top * H, bot: bot * H }));
  const pivot = { x: 0.48 * W, y: 0.60 * H };
  let headAnchor: Pt; let headRot: number;
  const dx = pose.dx ?? 0, dy = pose.dy ?? 0, pitch = pose.pitch ?? 0;
  if (pose.spineOverride) {
    for (let i = 0; i < ctrl.length; i++) { const o = pose.spineOverride[Math.min(i, pose.spineOverride.length - 1)]; ctrl[i].x = o[0] * W; ctrl[i].y = o[1] * H; }
    const end = ctrl[ctrl.length - 1];
    headAnchor = { x: end.x + (pose.headDx ?? 0), y: end.y + (pose.headDy ?? 0) };
    headRot = (pose.neck ?? 0) + (pose.head ?? 0);
  } else {
    for (const p of ctrl) { rotPt(p, pivot, pitch); p.x += dx; p.y += dy; }
    if (pose.neck) { const np = { x: ctrl[6].x, y: ctrl[6].y }; for (let i = 7; i < ctrl.length; i++) rotPt(ctrl[i], np, pose.neck); }
    if (pose.tail || pose.tailCurl) {
      const tp = { x: ctrl[3].x, y: ctrl[3].y };
      for (let i = 0; i < 3; i++) { const w = (3 - i) / 3; rotPt(ctrl[i], tp, (pose.tail ?? 0) + (pose.tailCurl ?? 0) * w * w); }
    }
    const end = ctrl[ctrl.length - 1];
    headAnchor = { x: end.x + (pose.headDx ?? 0), y: end.y + (pose.headDy ?? 0) };
    headRot = pitch + (pose.neck ?? 0) + (pose.head ?? 0);
  }
  const samples = buildRibbon(ctrl, 8);
  const hp = (t: number, k: number, ox: number, oy: number): Pt => { const p = sp(atT(samples, t), k); return { x: p.x + ox, y: p.y + oy }; };
  const fnHip = hp(0.72, -0.88, 0, 0);
  const ffHip = hp(0.75, -0.84, 26, -3);
  const hnHip = hp(0.42, -0.88, 0, 0);
  const hfHip = hp(0.45, -0.84, 26, -3);
  const feet = pose.feet ?? [[264, 288], [296, 285], [196, 288], [230, 285]];
  const ov = pose.legsOverride ?? [];
  const fnLeg = ov[0] ?? makeQuadLeg(fnHip, feet[0], 34, 34, 14, 0.06);
  const ffLeg = ov[1] ?? makeQuadLeg(ffHip, feet[1], 32, 32, 14, 0.08);
  const hnLeg = ov[2] ?? makeQuadLeg(hnHip, feet[2], 34, 34, 14, 0.1);
  const hfLeg = ov[3] ?? makeQuadLeg(hfHip, feet[3], 32, 32, 14, 0.12);
  void ground;

  // far legs
  drawColumnLeg(ctx, ffLeg, TRIKE_LEG_W.ff, pal, false, rng, 1.9, 4.8, 2.2, 12);
  drawColumnLeg(ctx, hfLeg, TRIKE_LEG_W.hf, pal, false, rng, 1.9, 4.8, 2.2, 12);

  // body
  fillRibbonBase(ctx, samples, pal, [
    { p: 0, c: shade(pal.dark, -0.32), a: 1 }, { p: 0.2, c: shade(pal.dark, -0.04), a: 1 }, { p: 0.46, c: shade(pal.base, -0.28), a: 1 },
    { p: 0.68, c: shade(pal.base, -0.08), a: 1 }, { p: 0.86, c: shade(pal.light, -0.08), a: 1 }, { p: 1, c: shade(pal.light, 0.16), a: 1 },
  ], 0.48);
  ctx.save(); pathRibbon(ctx, samples); ctx.clip();
  paintBellyAndAO(ctx, samples, pal, 0.86, 0.72, 0.06, 0.95);
  paintMottle(ctx, rng, samples, pal, 30, 12, 40, 0.06, 0.94, -0.55, 0.88, 0.24);
  paintBands(ctx, rng, samples, pal.stripe, { count: 9, alpha: 0.28, reach: 0.52, width: 22, lean: -0.42, t0: 0.1, t1: 0.9 });
  paintScales(ctx, rng, samples, pal, { spacing: 6.2, size: 3.5, alpha: 0.58 });
  // heavy hide folds
  for (let i = 0; i < 9; i++) {
    const a = rrange(rng, 0.22, 0.82), b = Math.min(0.92, a + rrange(rng, 0.035, 0.09)), k = rrange(rng, -0.55, 0.35);
    const pts: Pt[] = [];
    for (let j = 0; j <= 5; j++) { const sm = atT(samples, lerp(a, b, j / 5)); pts.push(sp(sm, k + Math.sin(j * 1.4 + i) * 0.04)); }
    tracePts(ctx, pts, false); ctx.strokeStyle = 'rgba(10,9,7,0.3)'; ctx.lineWidth = rrange(rng, 1.8, 3); ctx.stroke();
    tracePts(ctx, pts.map((q) => ({ x: q.x - 1.5, y: q.y - 2 })), false); ctx.strokeStyle = rgba(rimWarm(pal), 0.16); ctx.lineWidth = 1.3; ctx.stroke();
  }
  // dorsal ridge bumps
  for (let t = 0.12; t < 0.82; t += 0.045) {
    const sm = atT(samples, t + rrange(rng, -0.01, 0.01));
    const q = sp(sm, rrange(rng, 0.86, 0.96));
    const rr = rrange(rng, 3.4, 6.4);
    ctx.beginPath(); ctx.ellipse(q.x, q.y, rr * 1.3, rr * 0.72, Math.atan2(sm.ty, sm.tx), 0, TAU);
    ctx.fillStyle = rgba(shade(pal.dark, 0.06), 0.76); ctx.fill();
    ctx.beginPath(); ctx.ellipse(q.x - rr * 0.2, q.y - rr * 0.36, rr * 0.78, rr * 0.32, Math.atan2(sm.ty, sm.tx), 0, TAU);
    ctx.fillStyle = rgba(rimWarm(pal), 0.42); ctx.fill();
  }
  paintWet(ctx, rng, samples, pal, { strength: 0.95, k0: 0.32, k1: 0.98, streaks: 10 });
  paintGlobalAO(ctx, bboxOfSamples(samples), 0.74);
  // scars + wound
  {
    const q = sp(atT(samples, 0.48), 0.18); paintScar(ctx, q.x, q.y, 0.72, 46, rng, pal, 0.68);
    const q2 = sp(atT(samples, 0.58), 0.44); paintScar(ctx, q2.x, q2.y, 0.95, 26, rng, pal, 0.58);
  }
  if ((pose.wound ?? 0) > 0.02) {
    const w = clamp(pose.wound ?? 1, 0, 1);
    const q1 = sp(atT(samples, 0.47), 0.02); const q2 = sp(atT(samples, 0.56), 0.36);
    paintWound(ctx, q1.x, q1.y, 0.74, 44, rng, pal, { severity: w, streakLen: 36 });
    paintWound(ctx, q2.x, q2.y, 0.9, 26, rng, pal, { severity: w * 0.9, streakLen: 26 });
  }
  ctx.restore();
  paintRimAndContour(ctx, samples, pal, { lw: 2.5, rim: 1, contour: 0.88 });

  // near legs
  drawColumnLeg(ctx, hnLeg, TRIKE_LEG_W.hn, pal, true, rng, 2.2, 5.2, 2.6, 14);
  drawColumnLeg(ctx, fnLeg, TRIKE_LEG_W.fn, pal, true, rng, 2.2, 5.2, 2.6, 14);

  // head + frill + horns
  ctx.save(); ctx.translate(headAnchor.x, headAnchor.y); ctx.rotate(headRot);
  drawTrikeHead(ctx, pose.jaw ?? 0, pose.eye ?? 'normal', pose.wound ?? 0, frame);
  ctx.restore();
}

/* ============================================================================
 * 14. HUMAN TOOLKIT — painterly world figures (240×230) + portraits (360×460)
 * ========================================================================== */

interface HumanLook {
  id: string;
  name: string;
  height: number;
  skin: RGB; skinDark: RGB; skinLight: RGB;
  hair: RGB; hairLight: RGB;
  hairStyle: 'short' | 'tied' | 'ponytail' | 'curly' | 'bob';
  hat?: 'wide' | 'boonie' | 'cap' | 'beanie' | null;
  hatColor?: RGB; hatBand?: RGB;
  shirt: RGB; shirtLight: RGB; shirtDark: RGB;
  pants: RGB; pantsLight: RGB; pantsDark: RGB;
  boots: RGB; bootsLight: RGB;
  outer?: { type: 'vest' | 'leather' | 'raincoat' | 'staff' | 'workwear'; color: RGB; light: RGB; dark: RGB; trim?: RGB };
  accent: RGB;
  facialHair: 'none' | 'stubble' | 'moustache' | 'beard';
  glasses?: boolean;
  bandolier?: boolean;
  medBag?: boolean;
  female?: boolean;
  build: number;
  age: number;
  melee: 'hammer' | 'stun';
  gear?: 'medbag' | 'tablet' | 'wrench' | 'none';
}

const LOOKS: Record<string, HumanLook> = {
  grant: {
    id: 'grant', name: '艾伦·格兰特', height: ART_HEIGHT_GUIDE.heroes,
    skin: [198, 148, 110], skinDark: [112, 72, 52], skinLight: [240, 200, 160],
    hair: [76, 58, 42], hairLight: [150, 134, 112], hairStyle: 'short', hat: 'wide', hatColor: [92, 76, 50], hatBand: [46, 34, 22],
    shirt: [176, 150, 104], shirtLight: [212, 188, 140], shirtDark: [100, 82, 54],
    pants: [116, 96, 68], pantsLight: [152, 130, 96], pantsDark: [62, 50, 36],
    boots: [60, 44, 30], bootsLight: [108, 82, 54],
    outer: { type: 'vest', color: [98, 64, 40], light: [156, 112, 72], dark: [48, 30, 18], trim: [70, 44, 26] },
    accent: [196, 154, 82], facialHair: 'stubble', build: 1.04, age: 0.62, melee: 'hammer',
  },
  sattler: {
    id: 'sattler', name: '艾莉·萨特勒', height: ART_HEIGHT_GUIDE.heroes,
    skin: [216, 172, 132], skinDark: [132, 88, 64], skinLight: [248, 214, 180],
    hair: [122, 62, 34], hairLight: [194, 116, 64], hairStyle: 'tied',
    shirt: [202, 180, 140], shirtLight: [234, 216, 178], shirtDark: [122, 104, 74],
    pants: [146, 124, 86], pantsLight: [182, 160, 118], pantsDark: [78, 64, 42],
    boots: [70, 54, 36], bootsLight: [122, 96, 64],
    outer: { type: 'vest', color: [102, 100, 66], light: [152, 148, 102], dark: [50, 48, 30], trim: [72, 68, 42] },
    accent: [190, 68, 52], facialHair: 'none', medBag: true, female: true, build: 0.9, age: 0.26, melee: 'stun', gear: 'medbag',
  },
  malcolm: {
    id: 'malcolm', name: '伊恩·马尔科姆', height: ART_HEIGHT_GUIDE.heroes,
    skin: [204, 162, 124], skinDark: [118, 78, 56], skinLight: [244, 206, 170],
    hair: [44, 34, 28], hairLight: [96, 76, 58], hairStyle: 'curly',
    shirt: [34, 32, 34], shirtLight: [78, 74, 76], shirtDark: [16, 15, 16],
    pants: [52, 48, 44], pantsLight: [90, 84, 76], pantsDark: [26, 24, 22],
    boots: [40, 32, 26], bootsLight: [86, 68, 52],
    outer: { type: 'leather', color: [42, 34, 30], light: [112, 88, 68], dark: [18, 14, 12], trim: [86, 64, 46] },
    accent: [204, 150, 70], facialHair: 'stubble', glasses: true, build: 1.02, age: 0.44, melee: 'hammer',
  },
  muldoon: {
    id: 'muldoon', name: '罗伯特·穆尔多', height: ART_HEIGHT_GUIDE.heroes,
    skin: [188, 140, 104], skinDark: [104, 68, 48], skinLight: [236, 194, 154],
    hair: [112, 98, 82], hairLight: [180, 168, 148], hairStyle: 'short', hat: 'boonie', hatColor: [122, 106, 70], hatBand: [66, 52, 32],
    shirt: [170, 146, 98], shirtLight: [206, 182, 130], shirtDark: [98, 82, 52],
    pants: [106, 94, 64], pantsLight: [144, 130, 94], pantsDark: [56, 48, 32],
    boots: [54, 42, 30], bootsLight: [102, 78, 52],
    outer: { type: 'vest', color: [114, 106, 68], light: [162, 152, 104], dark: [58, 52, 32], trim: [80, 70, 42] },
    accent: [196, 160, 74], facialHair: 'moustache', bandolier: true, build: 1.06, age: 0.84, melee: 'hammer',
  },
  zhou: {
    id: 'zhou', name: '老周', height: ART_HEIGHT_GUIDE.npcs,
    skin: [178, 130, 96], skinDark: [96, 60, 42], skinLight: [224, 180, 140],
    hair: [146, 138, 124], hairLight: [200, 192, 178], hairStyle: 'short', hat: 'cap', hatColor: [64, 68, 48], hatBand: [40, 42, 30],
    shirt: [120, 110, 70], shirtLight: [164, 150, 98], shirtDark: [66, 58, 36],
    pants: [78, 72, 52], pantsLight: [112, 104, 78], pantsDark: [42, 38, 26],
    boots: [48, 40, 28], bootsLight: [92, 76, 52],
    outer: { type: 'raincoat', color: [128, 118, 74], light: [188, 176, 116], dark: [64, 58, 34], trim: [86, 78, 46] },
    accent: [196, 160, 80], facialHair: 'stubble', build: 1.03, age: 0.92, melee: 'hammer',
  },
  xiaoman: {
    id: 'xiaoman', name: '小满', height: ART_HEIGHT_GUIDE.npcs,
    skin: [228, 188, 154], skinDark: [146, 100, 76], skinLight: [252, 226, 200],
    hair: [36, 30, 28], hairLight: [96, 76, 62], hairStyle: 'ponytail',
    shirt: [212, 168, 64], shirtLight: [246, 212, 120], shirtDark: [132, 96, 34],
    pants: [62, 66, 74], pantsLight: [98, 104, 114], pantsDark: [32, 34, 40],
    boots: [58, 48, 36], bootsLight: [112, 92, 66],
    outer: { type: 'raincoat', color: [214, 168, 62], light: [248, 214, 122], dark: [134, 98, 34], trim: [236, 198, 96] },
    accent: [198, 62, 48], facialHair: 'none', medBag: true, female: true, build: 0.88, age: 0.12, melee: 'hammer', gear: 'medbag',
  },
  linlan: {
    id: 'linlan', name: '林岚', height: ART_HEIGHT_GUIDE.npcs,
    skin: [218, 178, 142], skinDark: [130, 88, 66], skinLight: [248, 216, 186],
    hair: [42, 34, 32], hairLight: [98, 78, 68], hairStyle: 'bob',
    shirt: [212, 200, 172], shirtLight: [240, 230, 206], shirtDark: [126, 116, 94],
    pants: [50, 52, 60], pantsLight: [84, 88, 98], pantsDark: [26, 28, 32],
    boots: [44, 38, 32], bootsLight: [88, 76, 62],
    outer: { type: 'staff', color: [46, 68, 76], light: [104, 138, 144], dark: [22, 34, 40], trim: [208, 196, 166] },
    accent: [230, 182, 84], facialHair: 'none', glasses: true, female: true, build: 0.9, age: 0.32, melee: 'hammer', gear: 'tablet',
  },
  ahai: {
    id: 'ahai', name: '阿海', height: ART_HEIGHT_GUIDE.npcs,
    skin: [190, 142, 106], skinDark: [104, 68, 48], skinLight: [236, 194, 156],
    hair: [46, 38, 32], hairLight: [100, 84, 68], hairStyle: 'short', hat: 'beanie', hatColor: [150, 78, 42], hatBand: [98, 50, 26],
    shirt: [96, 96, 78], shirtLight: [140, 138, 112], shirtDark: [48, 48, 38],
    pants: [70, 70, 58], pantsLight: [104, 102, 84], pantsDark: [36, 36, 30],
    boots: [44, 38, 30], bootsLight: [88, 74, 56],
    outer: { type: 'workwear', color: [98, 96, 78], light: [144, 140, 112], dark: [46, 46, 36], trim: [182, 146, 62] },
    accent: [188, 150, 64], facialHair: 'beard', build: 1.08, age: 0.74, melee: 'hammer', gear: 'wrench',
  },
};

/* ------------------------------ weapons ------------------------------ */

function rrectPath(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  const rr = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
  ctx.lineTo(x + rr, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
  ctx.lineTo(x, y + rr);
  ctx.quadraticCurveTo(x, y, x + rr, y);
  ctx.closePath();
}

function metalBox(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number, base: RGB = [58, 60, 64], light: RGB = [168, 174, 180]): void {
  rrectPath(ctx, x, y, w, h, r);
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, rgba(shade(base, 0.34), 1));
  g.addColorStop(0.24, rgba(light, 0.92));
  g.addColorStop(0.42, rgba(shade(base, 0.14), 1));
  g.addColorStop(0.78, rgba(shade(base, -0.34), 1));
  g.addColorStop(1, rgba(shade(base, -0.52), 1));
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = 'rgba(10,10,10,0.9)';
  ctx.lineWidth = 1.15;
  ctx.stroke();
}

function woodBox(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number, base: RGB = [116, 70, 38]): void {
  rrectPath(ctx, x, y, w, h, r);
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, rgba(shade(base, 0.42), 1));
  g.addColorStop(0.3, rgba(shade(base, 0.16), 1));
  g.addColorStop(0.7, rgba(shade(base, -0.2), 1));
  g.addColorStop(1, rgba(shade(base, -0.48), 1));
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = 'rgba(12,9,6,0.9)';
  ctx.lineWidth = 1.1;
  ctx.stroke();
  // grain highlight
  ctx.beginPath();
  ctx.moveTo(x + 4, y + h * 0.26);
  ctx.lineTo(x + w - 4, y + h * 0.22);
  ctx.strokeStyle = rgba(shade(base, 0.64), 0.5);
  ctx.lineWidth = 0.9;
  ctx.stroke();
}

const W_NAME: Record<string, string> = { pistol: 'PISTOL', shotgun: 'SHOTGUN', rifle: 'RIFLE', tranq: 'TRANQ', flare: 'FLARE', stun: 'STUN', hammer: 'HAMMER' };

/** Draw a weapon at grip (gx, gy) pointing along `ang` (0 = right, + = down). */
function drawWeapon(ctx: CanvasRenderingContext2D, kind: WeaponId | 'hammer', gx: number, gy: number, ang: number, spark = 0): { tx: number; ty: number } {
  ctx.save();
  ctx.translate(gx, gy);
  ctx.rotate(ang);
  let tipX = 30, tipY = 0;
  const dark = [28, 28, 30] as RGB;
  const brass = [192, 152, 66] as RGB;
  if (kind === 'pistol') {
    // grip
    ctx.save(); ctx.rotate(0.34);
    woodBox(ctx, -12, -1, 9, 18, 3, [52, 40, 30]);
    ctx.restore();
    // slide + frame
    metalBox(ctx, -7, -7, 31, 8, 2.5);
    metalBox(ctx, 1, 1, 17, 5, 2, [44, 46, 50]);
    // muzzle + sight
    ctx.fillStyle = 'rgba(8,8,9,0.96)'; ctx.beginPath(); ctx.ellipse(24, -3.4, 2.2, 3.4, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = rgba([214, 216, 214], 0.9); ctx.fillRect(21, -10, 2, 3);
    // slide serrations
    for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.moveTo(-4 + i * 2.2, -6.2); ctx.lineTo(-5 + i * 2.2, -0.2); ctx.strokeStyle = 'rgba(10,10,10,0.6)'; ctx.lineWidth = 1; ctx.stroke(); }
    tipX = 27; tipY = -3;
  } else if (kind === 'shotgun') {
    woodBox(ctx, -30, -4, 22, 11, 3, [116, 68, 36]);       // stock
    metalBox(ctx, -10, -7, 22, 11, 2.5, [52, 54, 58]);     // receiver
    metalBox(ctx, 11, -6, 56, 7, 2.4, [46, 48, 52]);       // barrel
    woodBox(ctx, 16, 1, 32, 7, 2.5, [108, 64, 34]);        // pump fore-end
    for (let i = 0; i < 6; i++) { ctx.beginPath(); ctx.moveTo(19 + i * 4.6, 1.6); ctx.lineTo(19 + i * 4.6, 7.6); ctx.strokeStyle = 'rgba(40,22,10,0.6)'; ctx.lineWidth = 1.1; ctx.stroke(); }
    ctx.fillStyle = 'rgba(8,8,9,0.96)'; ctx.beginPath(); ctx.ellipse(67, -2.6, 2.6, 3.6, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = rgba([224, 214, 170], 0.95); ctx.fillRect(64, -9.6, 2.4, 3.4); // bead sight
    // trigger guard
    ctx.beginPath(); ctx.arc(0, 7, 5.5, 0.1, PI * 0.92); ctx.strokeStyle = 'rgba(14,14,15,0.95)'; ctx.lineWidth = 2; ctx.stroke();
    tipX = 67; tipY = -3;
  } else if (kind === 'rifle') {
    woodBox(ctx, -32, -5, 27, 12, 3.4, [102, 62, 34]);     // stock
    metalBox(ctx, -8, -6, 28, 10, 2.4, [50, 52, 56]);      // receiver
    metalBox(ctx, 19, -5, 54, 5.4, 2.2, [40, 42, 46]);     // barrel
    metalBox(ctx, 69, -6.6, 8, 8.6, 2, [42, 44, 48]);      // muzzle brake
    // scope
    metalBox(ctx, 2, -14, 24, 7, 3, [36, 38, 42]);
    ctx.fillStyle = 'rgba(120, 150, 160, 0.75)'; ctx.beginPath(); ctx.ellipse(25, -10.6, 2, 2.9, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(10,10,11,0.95)'; ctx.beginPath(); ctx.ellipse(3, -10.6, 1.8, 2.7, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(14,14,15,0.95)'; ctx.fillRect(8, -7.2, 3, 2); ctx.fillRect(17, -7.2, 3, 2);
    // bolt handle
    metalBox(ctx, 6, -1, 4, 7, 1.6, [56, 58, 62]);
    ctx.fillStyle = rgba(brass, 0.9); ctx.beginPath(); ctx.ellipse(9, 7, 2.4, 2.4, 0, 0, TAU); ctx.fill();
    // sling
    ctx.beginPath(); ctx.moveTo(14, 5); ctx.quadraticCurveTo(38, 16, 58, 3); ctx.strokeStyle = 'rgba(58, 42, 26, 0.92)'; ctx.lineWidth = 3; ctx.stroke();
    tipX = 76; tipY = -2;
  } else if (kind === 'tranq') {
    woodBox(ctx, -30, -4, 24, 11, 3.2, [124, 82, 44]);     // stock
    metalBox(ctx, -8, -7, 26, 11, 2.6, [58, 66, 70]);      // receiver (teal-grey)
    metalBox(ctx, 17, -5, 46, 5.2, 2.2, [46, 54, 58]);     // barrel
    // scope
    metalBox(ctx, 0, -15, 24, 7, 3, [38, 44, 48]);
    ctx.fillStyle = 'rgba(130, 190, 190, 0.8)'; ctx.beginPath(); ctx.ellipse(23, -11.6, 2, 2.9, 0, 0, TAU); ctx.fill();
    // dart canister under barrel
    metalBox(ctx, 24, 1, 20, 8, 3.6, [200, 112, 40]);
    ctx.fillStyle = 'rgba(255, 214, 150, 0.8)'; ctx.fillRect(27, 2.4, 14, 1.8);
    metalBox(ctx, 46, 0, 9, 7, 2.6, [192, 100, 40]);
    // CO2 cylinder
    metalBox(ctx, -3, 4, 9, 8, 3.4, [86, 98, 102]);
    ctx.beginPath(); ctx.moveTo(10, 8); ctx.quadraticCurveTo(28, 18, 48, 7); ctx.strokeStyle = 'rgba(46, 82, 86, 0.95)'; ctx.lineWidth = 2.4; ctx.stroke();
    tipX = 65; tipY = -2;
  } else if (kind === 'flare') {
    // chunky orange flare pistol
    ctx.save(); ctx.rotate(0.3);
    woodBox(ctx, -12, -2, 11, 19, 3.6, [62, 42, 28]);
    ctx.restore();
    metalBox(ctx, -6, -8, 16, 12, 3, [64, 66, 70]);
    rrectPath(ctx, 8, -9, 22, 15, 4);
    const fg = ctx.createLinearGradient(0, -9, 0, 6);
    fg.addColorStop(0, 'rgb(252, 160, 76)'); fg.addColorStop(0.45, 'rgb(214, 100, 42)'); fg.addColorStop(1, 'rgb(122, 48, 22)');
    ctx.fillStyle = fg; ctx.fill(); ctx.strokeStyle = 'rgba(16,10,8,0.92)'; ctx.lineWidth = 1.3; ctx.stroke();
    ctx.fillStyle = 'rgba(10,8,8,0.96)'; ctx.beginPath(); ctx.ellipse(30, -1.6, 3, 4.8, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = rgba([250, 232, 190], 0.85); ctx.fillRect(13, -7.6, 14, 1.8);
    tipX = 32; tipY = -2;
  } else if (kind === 'stun') {
    // stun baton: dark grip + shaft + copper electrodes
    woodBox(ctx, -10, -3.2, 16, 6.6, 2.6, [34, 34, 36]);
    metalBox(ctx, 5, -2.8, 34, 5.6, 2.2, [52, 54, 58]);
    metalBox(ctx, 37, -3.4, 8, 6.8, 2.2, [184, 128, 56]);
    // yellow hazard band
    ctx.fillStyle = 'rgba(236, 200, 72, 0.94)'; ctx.fillRect(20, -2.6, 5, 5.2);
    ctx.fillStyle = 'rgba(30, 28, 24, 0.9)'; ctx.fillRect(22, -2.6, 1.6, 5.2);
    tipX = 47; tipY = 0;
    if (spark > 0.02) {
      const rng = mulberry32(99 + Math.round(spark * 100));
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 6; i++) {
        const a = rrange(rng, -0.9, 0.9);
        const l = rrange(rng, 8, 24) * (0.5 + spark);
        ctx.beginPath();
        ctx.moveTo(45, 0);
        ctx.lineTo(45 + Math.cos(a) * l * 0.5 + rrange(rng, -4, 4), Math.sin(a) * l * 0.5 + rrange(rng, -4, 4));
        ctx.lineTo(45 + Math.cos(a) * l, Math.sin(a) * l + rrange(rng, -3, 3));
        ctx.strokeStyle = `rgba(255, 238, 150, ${0.5 + 0.4 * spark})`; ctx.lineWidth = 1.3; ctx.stroke();
      }
      const g = ctx.createRadialGradient(45, 0, 0, 45, 0, 20);
      g.addColorStop(0, `rgba(255, 244, 180, ${0.7 * spark})`); g.addColorStop(0.45, `rgba(150, 210, 255, ${0.32 * spark})`); g.addColorStop(1, 'rgba(120, 180, 255, 0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(45, 0, 20, 0, TAU); ctx.fill();
      ctx.restore();
    }
  } else {
    // hammer (geologist pick): wooden handle + steel head
    ctx.save(); ctx.rotate(0.06);
    woodBox(ctx, -14, -2.6, 40, 5.6, 2.6, [128, 84, 44]);
    ctx.restore();
    // steel head
    metalBox(ctx, 22, -10, 12, 20, 3, [64, 66, 70]);
    ctx.beginPath(); ctx.moveTo(34, -10); ctx.lineTo(43, -6); ctx.lineTo(43, 3); ctx.lineTo(34, 8); ctx.closePath();
    const hg = ctx.createLinearGradient(34, -10, 44, 4);
    hg.addColorStop(0, 'rgba(214, 220, 224, 0.95)'); hg.addColorStop(0.5, 'rgba(118, 124, 130, 1)'); hg.addColorStop(1, 'rgba(40, 42, 46, 1)');
    ctx.fillStyle = hg; ctx.fill(); ctx.strokeStyle = 'rgba(8,8,9,0.92)'; ctx.lineWidth = 1.2; ctx.stroke();
    ctx.fillStyle = 'rgba(58, 46, 32, 0.9)'; ctx.fillRect(21, 0, 14, 2.8);
    tipX = 42; tipY = 0;
  }
  ctx.restore();
  return { tx: gx + Math.cos(ang) * tipX - Math.sin(ang) * tipY, ty: gy + Math.sin(ang) * tipX + Math.cos(ang) * tipY };
}

/* ------------------------------ world figure ------------------------------ */

interface HumanPose {
  x?: number; crouch?: number; lean?: number; headTilt?: number; headDx?: number; headDy?: number;
  nearFoot?: [number, number]; farFoot?: [number, number];
  nearHand?: [number, number]; farHand?: [number, number];
  nearElbow?: 1 | -1; farElbow?: 1 | -1;
  weapon?: WeaponId | 'hammer' | 'none';
  weaponAngle?: number;
  aim?: boolean;
  meleeSpark?: number;
  swing?: number;
  dust?: Array<{ x: number; y: number; r: number; a?: number }>;
  expression?: 'neutral' | 'strain' | 'pain' | 'fierce';
  gearOut?: boolean;
}

const HUMAN_W = 240, HUMAN_H = 230, HUMAN_GROUND = 207;

function paintHumanHeadWorld(ctx: CanvasRenderingContext2D, look: HumanLook, hx: number, hy: number, ang: number, expression: string): void {
  ctx.save();
  ctx.translate(hx, hy);
  ctx.rotate(ang);
  const fs = look.female ? 0.92 : 1.02;
  // ponytail / back hair
  if (look.hairStyle === 'ponytail' || look.hairStyle === 'tied') {
    const tailCol = look.hair;
    fillBlob(ctx, [{ x: -8 * fs, y: -8 }, { x: -15 * fs, y: -4 }, { x: -21 * fs, y: 4 }, { x: -22 * fs, y: 13 }, { x: -17 * fs, y: 17 }, { x: -13 * fs, y: 10 }, { x: -11 * fs, y: 2 }, { x: -7 * fs, y: -2 }], rgba(tailCol, 1), { color: rgba([14, 12, 10], 0.9), lw: 1.2 }, 6);
    strokeOpen(ctx, [{ x: -13 * fs, y: -4 }, { x: -19 * fs, y: 5 }, { x: -19 * fs, y: 14 }], rgba(look.hairLight, 0.62), 1.4);
  }
  // neck
  // (drawn by caller)
  // ears
  for (const sx of [-1, 1]) {
    ctx.beginPath(); ctx.ellipse(sx * 9.6 * fs - 0.5, 1.5, 2.7, 3.6, sx * 0.12, 0, TAU);
    ctx.fillStyle = rgba(shade(look.skin, -0.08), 1); ctx.fill();
    ctx.strokeStyle = 'rgba(26,18,12,0.8)'; ctx.lineWidth = 1; ctx.stroke();
  }
  // face base
  const face: Pt[] = [
    { x: -9.2 * fs, y: 1 }, { x: -9.6 * fs, y: -5 }, { x: -7.4 * fs, y: -10.5 }, { x: -2 * fs, y: -13 }, { x: 4.5 * fs, y: -12.6 },
    { x: 8.6 * fs, y: -8.6 }, { x: 9.8 * fs, y: -1.6 }, { x: 9.2 * fs, y: 5.2 }, { x: 6.2 * fs, y: 11 }, { x: 1.4 * fs, y: 13.6 },
    { x: -3.8 * fs, y: 12 }, { x: -7.6 * fs, y: 7.4 },
  ];
  const fg = ctx.createLinearGradient(8 * fs, -12, -8 * fs, 12);
  fg.addColorStop(0, rgba(look.skinLight, 1)); fg.addColorStop(0.45, rgba(look.skin, 1)); fg.addColorStop(1, rgba(look.skinDark, 1));
  fillBlob(ctx, face, fg, { color: 'rgba(24,16,11,0.86)', lw: 1.25 }, 8);
  ctx.save(); traceSmooth(ctx, face, true, 8); ctx.clip();
  // shadow side + brow shadow
  const sh = ctx.createLinearGradient(-10 * fs, 0, 4 * fs, 0);
  sh.addColorStop(0, rgba(look.skinDark, 0.62)); sh.addColorStop(0.7, rgba(look.skinDark, 0.06)); sh.addColorStop(1, rgba(look.skinDark, 0));
  ctx.fillStyle = sh; ctx.fillRect(-14, -16, 30, 34);
  // cheek highlight (key from upper right)
  ctx.beginPath(); ctx.ellipse(4.8 * fs, 1.8, 3.6, 4.6, -0.3, 0, TAU); ctx.fillStyle = rgba(look.skinLight, 0.5); ctx.fill();
  ctx.beginPath(); ctx.ellipse(1.5 * fs, -8.6, 5.2, 2.2, 0.1, 0, TAU); ctx.fillStyle = rgba(look.skinLight, 0.42); ctx.fill();
  // brows
  const browY = -5.6;
  const strain = expression === 'pain' || expression === 'strain' || expression === 'fierce';
  strokeOpen(ctx, [{ x: -6.6 * fs, y: browY - (strain ? 0.6 : 1.1) }, { x: -2.6 * fs, y: browY - 1.6 }, { x: -0.8 * fs, y: browY - 0.5 }], rgba(look.hair, 0.94), 2.1);
  strokeOpen(ctx, [{ x: 1.2 * fs, y: browY - 0.5 }, { x: 3.4 * fs, y: browY - 1.7 }, { x: 7 * fs, y: browY - (strain ? 0.4 : 1.2) }], rgba(look.hair, 0.94), 2.1);
  // eye sockets
  for (const ex of [-3.8 * fs, 4.0 * fs]) {
    ctx.beginPath(); ctx.ellipse(ex, -2.2, 3.2, 2.3, 0, 0, TAU); ctx.fillStyle = rgba(look.skinDark, 0.66); ctx.fill();
    ctx.beginPath(); ctx.ellipse(ex + 0.3, -2.2, 1.9, 1.15, 0, 0, TAU); ctx.fillStyle = expression === 'pain' ? 'rgba(26,18,14,0.95)' : 'rgba(236, 226, 206, 0.94)'; ctx.fill();
    ctx.beginPath(); ctx.arc(ex + 0.5, -2.2, expression === 'pain' ? 0.8 : 1.05, 0, TAU); ctx.fillStyle = expression === 'pain' ? 'rgba(20,14,10,1)' : 'rgba(46, 36, 26, 1)'; ctx.fill();
    if (expression !== 'pain') { ctx.beginPath(); ctx.arc(ex - 0.2, -2.7, 0.45, 0, TAU); ctx.fillStyle = 'rgba(255,252,240,0.9)'; ctx.fill(); }
    // upper lid
    ctx.beginPath(); ctx.moveTo(ex - 2.6, -2.4); ctx.quadraticCurveTo(ex, -4.2, ex + 2.8, -2.4); ctx.strokeStyle = 'rgba(22,15,11,0.94)'; ctx.lineWidth = 1.25; ctx.stroke();
  }
  // nose
  ctx.beginPath(); ctx.moveTo(0.8, -2); ctx.lineTo(1.6, 3.6); ctx.strokeStyle = rgba(look.skinDark, 0.6); ctx.lineWidth = 1.3; ctx.stroke();
  ctx.beginPath(); ctx.ellipse(0.6, 4.4, 2.5, 1.5, 0.1, 0, TAU); ctx.fillStyle = rgba(look.skinDark, 0.72); ctx.fill();
  ctx.beginPath(); ctx.ellipse(1.4, 3.4, 1.3, 0.9, 0, 0, TAU); ctx.fillStyle = rgba(look.skinLight, 0.72); ctx.fill();
  // mouth
  const mouthY = 7.6;
  const pain = expression === 'pain';
  ctx.beginPath();
  if (pain) { ctx.ellipse(0.8, mouthY + 0.6, 2.8, 2.1, 0, 0, TAU); ctx.fillStyle = 'rgba(42, 18, 16, 0.94)'; ctx.fill(); }
  else if (look.facialHair === 'moustache' || look.facialHair === 'beard') {
    ctx.moveTo(-3.2, mouthY - 0.4); ctx.quadraticCurveTo(0.6, mouthY + 0.7, 4.2, mouthY - 0.5);
    ctx.strokeStyle = 'rgba(40, 24, 18, 0.86)'; ctx.lineWidth = 1.6; ctx.stroke();
  } else {
    ctx.moveTo(-3.2, mouthY); ctx.quadraticCurveTo(0.6, mouthY + 0.9 + (expression === 'fierce' ? 0.4 : 0), 4.2, mouthY - 0.3);
    ctx.strokeStyle = 'rgba(58, 30, 24, 0.88)'; ctx.lineWidth = 1.45; ctx.stroke();
  }
  // facial hair
  if (look.facialHair === 'stubble' || look.facialHair === 'beard' || look.facialHair === 'moustache') {
    const a = look.facialHair === 'moustache' ? 0.34 : 0.52;
    const jaw: Pt[] = [{ x: -7 * fs, y: 3 }, { x: -6.2 * fs, y: 8 }, { x: -1.6 * fs, y: 12.4 }, { x: 3 * fs, y: 12.2 }, { x: 6.6 * fs, y: 8.6 }, { x: 7.8 * fs, y: 4 }];
    for (let i = 0; i < jaw.length - 1; i++) {
      for (let j = 0; j < 3; j++) {
        const t = (j + 0.5) / 3;
        const px = lerp(jaw[i].x, jaw[i + 1].x, t), py = lerp(jaw[i].y, jaw[i + 1].y, t) + 1;
        ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px + 0.8, py + 2.2); ctx.strokeStyle = rgba(look.hair, a); ctx.lineWidth = 1; ctx.stroke();
      }
    }
    if (look.facialHair === 'moustache' || look.facialHair === 'beard') {
      ctx.beginPath(); ctx.moveTo(-3.8 * fs, 6.2); ctx.quadraticCurveTo(0.4, 4.9, 4.8 * fs, 6.2); ctx.quadraticCurveTo(2.8, 8.9, 0.4, 8.2); ctx.quadraticCurveTo(-2.2, 8.9, -3.8 * fs, 6.2); ctx.closePath();
      ctx.fillStyle = rgba(look.hair, 0.94); ctx.fill();
      strokeOpen(ctx, [{ x: -2.8 * fs, y: 6.2 }, { x: 0.4, y: 5.6 }, { x: 3.8 * fs, y: 6.2 }], rgba(look.hairLight, 0.5), 0.9);
    }
    if (look.facialHair === 'beard') {
      ctx.beginPath(); ctx.moveTo(-7.2 * fs, 4.4); ctx.quadraticCurveTo(-6.6 * fs, 10.6, -1.6 * fs, 13.8); ctx.quadraticCurveTo(3, 14.4, 7.2 * fs, 9); ctx.quadraticCurveTo(8.4 * fs, 5, 7.6 * fs, 3.4); ctx.quadraticCurveTo(4.4 * fs, 8.8, 0.6, 9.6); ctx.quadraticCurveTo(-3.6 * fs, 9.2, -7.2 * fs, 4.4); ctx.closePath();
      ctx.fillStyle = rgba(look.hair, 0.82); ctx.fill();
      for (let i = 0; i < 10; i++) { const px = lerp(-4.6, 4.6, i / 9) * fs; ctx.beginPath(); ctx.moveTo(px, 10 + (i % 2) * 1.2); ctx.lineTo(px + 0.8, 13.4); ctx.strokeStyle = rgba(look.hairLight, 0.42); ctx.lineWidth = 0.9; ctx.stroke(); }
    }
  }
  ctx.restore();

  // hair / headgear
  const hat = look.hat;
  if (hat) {
    const hc = look.hatColor ?? [110, 92, 62];
    const hb = look.hatBand ?? [54, 42, 28];
    if (hat === 'wide') {
      // crown
      const cg = ctx.createLinearGradient(-10, -24, 12, -10);
      cg.addColorStop(0, rgba(shade(hc, -0.32), 1)); cg.addColorStop(0.5, rgba(hc, 1)); cg.addColorStop(1, rgba(shade(hc, 0.3), 1));
      fillBlob(ctx, [{ x: -10.6, y: -7.6 }, { x: -8.6, y: -15.6 }, { x: -4.6, y: -20.6 }, { x: 1.6, y: -22.4 }, { x: 7.4, y: -19.6 }, { x: 10.4, y: -13.2 }, { x: 10.8, y: -7.2 }, { x: 0, y: -5.6 }], cg, { color: 'rgba(18,13,8,0.9)', lw: 1.3 }, 8);
      // band
      strokeOpen(ctx, [{ x: -9.6, y: -9.6 }, { x: 0, y: -8.2 }, { x: 9.8, y: -9.2 }], rgba(hb, 0.96), 2.8);
      // brim
      const bg = ctx.createLinearGradient(-17, -8, 17, -2);
      bg.addColorStop(0, rgba(shade(hc, -0.42), 1)); bg.addColorStop(0.5, rgba(shade(hc, 0.08), 1)); bg.addColorStop(1, rgba(shade(hc, 0.36), 1));
      fillBlob(ctx, [{ x: -17.6, y: -7.4 }, { x: -11, y: -9.6 }, { x: 0, y: -8.4 }, { x: 12, y: -9.4 }, { x: 18.4, y: -6.6 }, { x: 14.4, y: -2.8 }, { x: 5, y: -1.8 }, { x: -4, y: -2.2 }, { x: -12.6, y: -3.4 }], bg, { color: 'rgba(18,13,8,0.92)', lw: 1.35 }, 8);
      strokeOpen(ctx, [{ x: -14, y: -6.4 }, { x: -2, y: -5.6 }, { x: 10, y: -5.8 }], rgba(shade(hc, 0.5), 0.62), 1.5);
      // crown crease
      strokeOpen(ctx, [{ x: 0.4, y: -21 }, { x: 0.8, y: -13 }], rgba(shade(hc, -0.42), 0.6), 1.5);
    } else if (hat === 'boonie') {
      const cg = ctx.createLinearGradient(-10, -22, 12, -8);
      cg.addColorStop(0, rgba(shade(hc, -0.34), 1)); cg.addColorStop(0.55, rgba(hc, 1)); cg.addColorStop(1, rgba(shade(hc, 0.32), 1));
      fillBlob(ctx, [{ x: -10.8, y: -6.2 }, { x: -9.8, y: -14 }, { x: -5.6, y: -19.6 }, { x: 0.6, y: -21.4 }, { x: 7.4, y: -19 }, { x: 10.6, y: -13 }, { x: 11, y: -6.4 }, { x: 0, y: -4.6 }], cg, { color: 'rgba(18,13,8,0.9)', lw: 1.3 }, 8);
      strokeOpen(ctx, [{ x: -8.8, y: -10.6 }, { x: 0.4, y: -9.2 }, { x: 9.4, y: -10.2 }], rgba(hb, 0.94), 2.4);
      const bg = ctx.createLinearGradient(-15, -7, 15, -2);
      bg.addColorStop(0, rgba(shade(hc, -0.4), 1)); bg.addColorStop(0.55, rgba(shade(hc, 0.06), 1)); bg.addColorStop(1, rgba(shade(hc, 0.32), 1));
      fillBlob(ctx, [{ x: -15.4, y: -6.4 }, { x: -8, y: -8.4 }, { x: 0, y: -7.4 }, { x: 8, y: -8.4 }, { x: 15.8, y: -6.2 }, { x: 13, y: -2.6 }, { x: 4, y: -1.8 }, { x: -5, y: -2.2 }, { x: -12, y: -3 }], bg, { color: 'rgba(18,13,8,0.92)', lw: 1.3 }, 8);
      strokeOpen(ctx, [{ x: -12, y: -5.6 }, { x: 0, y: -4.6 }, { x: 11, y: -5.2 }], rgba(shade(hc, 0.48), 0.56), 1.4);
    } else if (hat === 'cap') {
      const cg = ctx.createLinearGradient(-9, -20, 10, -8);
      cg.addColorStop(0, rgba(shade(hc, -0.3), 1)); cg.addColorStop(0.55, rgba(hc, 1)); cg.addColorStop(1, rgba(shade(hc, 0.32), 1));
      fillBlob(ctx, [{ x: -10, y: -5.6 }, { x: -9.6, y: -12.6 }, { x: -5, y: -18.4 }, { x: 1.8, y: -19.6 }, { x: 8.4, y: -17 }, { x: 10.6, y: -11.6 }, { x: 9.8, y: -5.8 }], cg, { color: 'rgba(16,12,8,0.92)', lw: 1.3 }, 8);
      // visor to the right/front
      fillBlob(ctx, [{ x: 2, y: -8.4 }, { x: 12, y: -8.6 }, { x: 18.6, y: -5.2 }, { x: 15, y: -2.6 }, { x: 6.6, y: -4.2 }], rgba(shade(hc, -0.22), 1), { color: 'rgba(16,12,8,0.92)', lw: 1.3 }, 8);
      strokeOpen(ctx, [{ x: 6.6, y: -7.4 }, { x: 14.4, y: -5.6 }], rgba(shade(hc, 0.44), 0.62), 1.4);
      ctx.beginPath(); ctx.arc(0.4, -17.2, 1.6, 0, TAU); ctx.fillStyle = rgba(shade(hc, 0.36), 0.9); ctx.fill();
    } else if (hat === 'beanie') {
      const cg = ctx.createLinearGradient(-10, -22, 10, -6);
      cg.addColorStop(0, rgba(shade(hc, -0.34), 1)); cg.addColorStop(0.55, rgba(hc, 1)); cg.addColorStop(1, rgba(shade(hc, 0.34), 1));
      fillBlob(ctx, [{ x: -10.6, y: -4.6 }, { x: -10.4, y: -12.4 }, { x: -5.8, y: -18.8 }, { x: 0.6, y: -20.8 }, { x: 7.6, y: -18.6 }, { x: 10.8, y: -12.2 }, { x: 10.6, y: -4.4 }, { x: 0, y: -3.4 }], cg, { color: 'rgba(16,12,8,0.92)', lw: 1.3 }, 8);
      // folded cuff + knit ribs
      fillBlob(ctx, [{ x: -10.8, y: -7.6 }, { x: 0, y: -8.4 }, { x: 10.8, y: -7.8 }, { x: 10.6, y: -4.2 }, { x: 0, y: -3.2 }, { x: -10.6, y: -4.2 }], rgba(shade(hc, -0.14), 1), { color: 'rgba(16,12,8,0.92)', lw: 1.25 }, 8);
      for (let i = -4; i <= 4; i++) strokeOpen(ctx, [{ x: i * 2.3, y: -17.6 + Math.abs(i) * 0.7 }, { x: i * 2.4, y: -8.4 }], rgba(shade(hc, i % 2 ? 0.34 : -0.36), 0.54), 1.2);
      strokeOpen(ctx, [{ x: -8.8, y: -11 }, { x: 0, y: -12.2 }, { x: 8.8, y: -11 }], rgba(shade(hc, 0.5), 0.42), 1.3);
    }
  } else {
    // hair cap + fringe
    const hc = look.hair;
    if (look.hairStyle === 'curly') {
      for (let i = 0; i < 12; i++) {
        const a = lerp(-2.9, -0.2, i / 11);
        const rx = Math.cos(a) * 9.8, ry = -3 + Math.sin(a) * 8.6;
        ctx.beginPath(); ctx.arc(rx, ry - 1.5, rrange(mulberry32(31 + i), 3.2, 4.8), 0, TAU);
        ctx.fillStyle = rgba(i % 3 === 0 ? look.hairLight : hc, 0.96); ctx.fill();
        ctx.strokeStyle = 'rgba(14,10,8,0.82)'; ctx.lineWidth = 1.1; ctx.stroke();
      }
      for (let i = 0; i < 7; i++) { ctx.beginPath(); ctx.arc(-6 + i * 2.2, -9.4 - (i % 2) * 1.6, 2.5, 0, TAU); ctx.fillStyle = rgba(hc, 0.95); ctx.fill(); }
    } else if (look.hairStyle === 'bob') {
      fillBlob(ctx, [{ x: -11.6, y: -2.4 }, { x: -11.4, y: -9.6 }, { x: -6.4, y: -15.4 }, { x: 1, y: -16.4 }, { x: 8.4, y: -13.4 }, { x: 11.8, y: -7 }, { x: 11.6, y: 2.4 }, { x: 9.8, y: 8.8 }, { x: 6.6, y: 7.4 }, { x: 7.8, y: -1.6 }, { x: 6.2, y: -7.6 }, { x: 0.6, y: -10.2 }, { x: -5.4, y: -8.4 }, { x: -8.2, y: -2.4 }, { x: -8.8, y: 7.8 }, { x: -11.4, y: 8.2 }], rgba(hc, 0.98), { color: 'rgba(14,11,9,0.9)', lw: 1.25 }, 8);
      strokeOpen(ctx, [{ x: -7.6, y: -11.6 }, { x: 0.6, y: -14.4 }, { x: 8.2, y: -10.6 }], rgba(look.hairLight, 0.6), 1.8);
    } else {
      // short / tied hair cap
      fillBlob(ctx, [{ x: -9.8, y: -3.4 }, { x: -9.8, y: -10 }, { x: -5.8, y: -14.8 }, { x: 0.6, y: -16 }, { x: 7.2, y: -13.6 }, { x: 10.2, y: -8.2 }, { x: 9.8, y: -3.4 }, { x: 7.2, y: -6.8 }, { x: 2.6, y: -9.4 }, { x: -3, y: -9 }, { x: -7.2, y: -6.4 }], rgba(hc, 0.98), { color: 'rgba(14,11,9,0.9)', lw: 1.25 }, 8);
      strokeOpen(ctx, [{ x: -6.6, y: -11.4 }, { x: 0.6, y: -14 }, { x: 7.4, y: -10.6 }], rgba(look.hairLight, 0.58), 1.8);
      if (look.hairStyle === 'tied') {
        // bun at back
        ctx.beginPath(); ctx.arc(-10.2, -8.6, 4.4, 0, TAU); ctx.fillStyle = rgba(hc, 0.98); ctx.fill(); ctx.strokeStyle = 'rgba(14,11,9,0.9)'; ctx.lineWidth = 1.2; ctx.stroke();
      }
    }
  }
  // glasses
  if (look.glasses) {
    for (const ex of [-3.8 * fs, 4.0 * fs]) {
      rrectPath(ctx, ex - 3.4, -5.6, 6.8, 4.9, 1.5);
      ctx.fillStyle = 'rgba(32, 42, 44, 0.62)'; ctx.fill();
      ctx.strokeStyle = 'rgba(16,14,12,0.95)'; ctx.lineWidth = 1.2; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(ex - 1.8, -4.6); ctx.lineTo(ex + 0.6, -4.6); ctx.strokeStyle = 'rgba(210, 226, 226, 0.72)'; ctx.lineWidth = 0.8; ctx.stroke();
    }
    ctx.beginPath(); ctx.moveTo(-0.4, -3.4); ctx.lineTo(0.6, -3.4); ctx.strokeStyle = 'rgba(16,14,12,0.95)'; ctx.lineWidth = 1.1; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-7.2, -3.6); ctx.lineTo(-9.4, -3); ctx.moveTo(7.4, -3.6); ctx.lineTo(9.6, -3); ctx.strokeStyle = 'rgba(16,14,12,0.9)'; ctx.lineWidth = 1; ctx.stroke();
  }
  ctx.restore();
}

/** Paint one human world frame. */
function renderHuman(ctx: CanvasRenderingContext2D, look: HumanLook, pose: HumanPose, seed: number): void {
  const rng = mulberry32(seed);
  const P = { x: 118 + (pose.x ?? 0), y: 123 + (pose.crouch ?? 0) };
  const lean = pose.lean ?? 0.02;
  const ca = Math.cos(lean), sa = Math.sin(lean);
  const bp = (lx: number, ly: number): Pt => ({ x: P.x + lx * ca - ly * sa, y: P.y + lx * sa + ly * ca });
  const S = bp(0, -58);
  const shoulderN = bp(-11 * look.build, -52);
  const shoulderF = bp(11 * look.build, -52);
  const headC = bp(3 + (pose.headDx ?? 0), -78 + (pose.headDy ?? 0));
  const headAng = lean * 0.66 + (pose.headTilt ?? 0);
  const hipN = bp(-6.5, 4), hipF = bp(7, 3);
  const nearFoot = pose.nearFoot ?? [110, 207];
  const farFoot = pose.farFoot ?? [132, 206];
  // legs
  const legAnkle = (f: [number, number]): Pt => ({ x: f[0], y: f[1] - 7 });
  const mkLeg = (hip: Pt, f: [number, number]): { hip: Pt; knee: Pt; ankle: Pt; foot: Pt } => {
    const ank = legAnkle(f);
    const [knee, a2] = ik2(hip, ank, 37, 37, 1);
    return { hip, knee, ankle: a2, foot: { x: f[0], y: f[1] } };
  };
  const nearLeg = mkLeg(hipN, nearFoot);
  const farLeg = mkLeg(hipF, farFoot);
  // arms
  const nearElbow = pose.nearElbow ?? -1;
  const farElbow = pose.farElbow ?? -1;
  const nearHandT = pose.nearHand ?? [bp(-13, -4).x, bp(-13, -4).y];
  const farHandT = pose.farHand ?? [bp(12, -6).x, bp(12, -6).y];
  const [nearElb, nearHand] = ik2(shoulderN, { x: nearHandT[0], y: nearHandT[1] }, 26, 24, nearElbow);
  const [farElb, farHand] = ik2(shoulderF, { x: farHandT[0], y: farHandT[1] }, 26, 24, farElbow);

  // ground shadow
  groundShadow(ctx, P.x - 4, 213, look.female ? 38 : 44, 8.5, 0.52);
  if (pose.dust) for (const d of pose.dust) dustPuff(ctx, rng, d.x, d.y, d.r, d.a ?? 0.24);

  // clothing palettes
  const pantsPal: SkinPalette = {
    base: look.pants, dark: look.pantsDark, light: look.pantsLight, belly: look.pants, stripe: look.pantsDark, accent: look.accent,
    claw: look.boots, mouth: [70, 30, 26], tongue: [130, 50, 46], tooth: [230, 220, 190], wet: [220, 230, 230], rim: [112, 164, 166], contour: [12, 11, 9],
  };
  const skinPal: SkinPalette = {
    base: look.skin, dark: look.skinDark, light: look.skinLight, belly: look.skin, stripe: look.skinDark, accent: look.accent,
    claw: look.boots, mouth: [80, 34, 28], tongue: [140, 56, 50], tooth: [236, 226, 196], wet: [255, 240, 214], rim: [112, 164, 166], contour: [16, 12, 9],
  };
  const outerPal = look.outer ? {
    base: look.outer.color, dark: look.outer.dark, light: look.outer.light, belly: look.outer.color, stripe: look.outer.dark, accent: look.accent,
    claw: look.boots, mouth: [70, 30, 26], tongue: [130, 50, 46], tooth: [230, 220, 190], wet: [226, 236, 234], rim: [112, 164, 166], contour: [10, 9, 8],
  } as SkinPalette : pantsPal;

  const drawBoot = (leg: { ankle: Pt; foot: Pt }, dim: boolean): void => {
    const p = dim ? dimc(look.boots, 0.3) : look.boots;
    const pl = dim ? dimc(look.bootsLight, 0.3) : look.bootsLight;
    const fx = leg.foot.x, fy = leg.foot.y;
    const lifted = fy < 204;
    const ang = lifted ? 0.3 : 0.02;
    ctx.save();
    ctx.translate(fx, fy - 1);
    ctx.rotate(ang);
    const bg = ctx.createLinearGradient(-6, -10, 12, 2);
    bg.addColorStop(0, rgba(shade(p, 0.22), 1)); bg.addColorStop(0.45, rgba(p, 1)); bg.addColorStop(1, rgba(shade(p, -0.34), 1));
    fillBlob(ctx, [{ x: -7.4, y: -7 }, { x: -6.4, y: -13 }, { x: -0.6, y: -13.6 }, { x: 4.6, y: -11.6 }, { x: 12.4, y: -7.4 }, { x: 14, y: -2.8 }, { x: 11.6, y: 0.4 }, { x: 2, y: 1 }, { x: -6.6, y: 0.4 }], bg, { color: 'rgba(10,8,6,0.92)', lw: 1.4 }, 8);
    // sole
    strokeOpen(ctx, [{ x: -6.8, y: -0.4 }, { x: 2, y: 0.8 }, { x: 11.4, y: 0.2 }], 'rgba(14,12,10,0.92)', 2.2);
    // toe cap highlight
    strokeOpen(ctx, [{ x: 3.4, y: -9.4 }, { x: 9.4, y: -7.2 }, { x: 12.4, y: -3.6 }], rgba(pl, 0.72), 1.6);
    // laces / wet
    strokeOpen(ctx, [{ x: -2, y: -11.4 }, { x: 2.4, y: -8.6 }, { x: 6.4, y: -6.6 }], rgba(shade(p, -0.4), 0.8), 1.2);
    ctx.restore();
  };

  const paintLeg = (leg: { hip: Pt; knee: Pt; ankle: Pt; foot: Pt }, dim: boolean): void => {
    const p = dim ? dimPalette(pantsPal, 0.34) : pantsPal;
    const ctrl: RibbonCtrl[] = [
      { x: leg.hip.x, y: leg.hip.y, top: 9.4 * look.build, bot: 9.8 * look.build },
      { x: (leg.hip.x + leg.knee.x) / 2 + 1.5, y: (leg.hip.y + leg.knee.y) / 2, top: 8.6 * look.build, bot: 9 * look.build },
      { x: leg.knee.x, y: leg.knee.y, top: 6.8 * look.build, bot: 7.2 * look.build },
      { x: (leg.knee.x + leg.ankle.x) / 2, y: (leg.knee.y + leg.ankle.y) / 2, top: 6.2 * look.build, bot: 6.4 * look.build },
      { x: leg.ankle.x, y: leg.ankle.y, top: 5.6, bot: 5.8 },
    ];
    const ss = buildRibbon(ctrl, 7);
    paintLimbSkin(ctx, ss, p, { rng, lw: 1.7, scaleSpacing: 0, scaleSize: 0, wet: 0.62, mottle: 0, aoRoot: 0.34, aoTip: 0.12, highlight: 0.9, rootBlend: true });
    // thigh cargo pocket
    if (!dim) {
      ctx.save(); ctx.translate(leg.hip.x + 3, leg.hip.y + 18); ctx.rotate(0.08);
      rrectPath(ctx, -5.5, -6, 11, 13, 2);
      ctx.fillStyle = rgba(shade(look.pants, -0.14), 0.96); ctx.fill();
      ctx.strokeStyle = 'rgba(12,10,8,0.8)'; ctx.lineWidth = 1.1; ctx.stroke();
      strokeOpen(ctx, [{ x: -5, y: -2.4 }, { x: 5, y: -2.4 }], rgba(look.pantsDark, 0.9), 1.3);
      ctx.restore();
    }
    drawBoot(leg, dim);
  };

  const paintArm = (shoulder: Pt, elbow: Pt, hand: Pt, dim: boolean, longSleeve: boolean): void => {
    const p = dim ? dimPalette(look.outer ? outerPal : pantsPal, 0.34) : (look.outer ? outerPal : pantsPal);
    const sleevePal = look.outer && (look.outer.type === 'leather' || look.outer.type === 'raincoat' || look.outer.type === 'staff' || look.outer.type === 'workwear')
      ? p : (dim ? dimPalette({ ...pantsPal, base: look.shirt, light: look.shirtLight, dark: look.shirtDark }, 0.34) : { ...pantsPal, base: look.shirt, light: look.shirtLight, dark: look.shirtDark });
    const sh = shoulder;
    const el = elbow;
    const hd = hand;
    // sleeve: shoulder -> elbow -> mid-forearm
    const foreEnd = longSleeve ? { x: lerp(el.x, hd.x, 0.82), y: lerp(el.y, hd.y, 0.82) } : { x: lerp(el.x, hd.x, 0.3), y: lerp(el.y, hd.y, 0.3) };
    const ss = buildRibbon([
      { x: sh.x, y: sh.y, top: 7.6 * look.build, bot: 8.2 * look.build },
      { x: el.x, y: el.y, top: 6.2 * look.build, bot: 6.6 * look.build },
      { x: foreEnd.x, y: foreEnd.y, top: 5.2 * look.build, bot: 5.4 * look.build },
    ], 7);
    paintLimbSkin(ctx, ss, sleevePal, { rng, lw: 1.65, scaleSpacing: 0, scaleSize: 0, wet: look.outer?.type === 'raincoat' || look.outer?.type === 'leather' ? 0.9 : 0.55, mottle: 0, aoRoot: 0.38, aoTip: 0.1, highlight: 0.9, rootBlend: true });
    // forearm skin (rolled sleeve) + hand
    if (!longSleeve) {
      const fa = buildRibbon([
        { x: foreEnd.x, y: foreEnd.y, top: 4.4, bot: 4.6 },
        { x: hd.x, y: hd.y, top: 4.2, bot: 4.4 },
      ], 4);
      paintLimbSkin(ctx, fa, dim ? dimPalette(skinPal, 0.34) : skinPal, { rng, lw: 1.3, scaleSpacing: 0, scaleSize: 0, wet: 0.4, mottle: 0, aoRoot: 0.1, aoTip: 0.1, highlight: 0.7 });
    }
    // hand
    const hp = dim ? dimc(look.skin, 0.34) : look.skin;
    ctx.beginPath(); ctx.arc(hd.x, hd.y, 4.4, 0, TAU);
    ctx.fillStyle = rgba(hp, 1); ctx.fill();
    ctx.strokeStyle = 'rgba(16,12,9,0.9)'; ctx.lineWidth = 1.3; ctx.stroke();
    ctx.beginPath(); ctx.arc(hd.x - 1.2, hd.y - 1.2, 1.7, 0, TAU); ctx.fillStyle = rgba(look.skinLight, 0.6); ctx.fill();
    // glove? keep bare hands
  };

  // ============ DRAW ORDER ============
  // 1. far arm (behind body)
  paintArm(shoulderF, farElb, farHand, true, !(look.outer?.type === 'vest') && look.outer?.type !== 'leather' ? false : false);
  // 2. far leg, near leg
  paintLeg(farLeg, true);
  paintLeg(nearLeg, false);

  // 3. torso (local space)
  ctx.save();
  ctx.translate(P.x, P.y);
  ctx.rotate(lean);
  const bs = look.build;
  const torsoCtrl: Pt[] = [
    { x: -13 * bs, y: 4 }, { x: -15 * bs, y: -8 }, { x: -13 * bs, y: -22 }, { x: -14 * bs, y: -36 }, { x: -16 * bs, y: -48 },
    { x: -17 * bs, y: -58 }, { x: -11 * bs, y: -65 }, { x: 0, y: -66 }, { x: 10 * bs, y: -63 }, { x: 16 * bs, y: -56 },
    { x: 18 * bs, y: -46 }, { x: 17 * bs, y: -34 }, { x: 14 * bs, y: -22 }, { x: 13 * bs, y: -10 }, { x: 15 * bs, y: 2 },
    { x: 8, y: 7 }, { x: -2, y: 7 }, { x: -9, y: 6 },
  ];
  const torsoPath = pathFromSmooth(torsoCtrl, true, 8);
  // base shirt
  {
    const g = ctx.createLinearGradient(16 * bs, -60, -15 * bs, 8);
    g.addColorStop(0, rgba(look.shirtLight, 1)); g.addColorStop(0.42, rgba(look.shirt, 1)); g.addColorStop(1, rgba(look.shirtDark, 1));
    ctx.fillStyle = g; ctx.fill(torsoPath);
  }
  ctx.save(); ctx.clip(torsoPath);
  // shirt folds + shadow
  const shg = ctx.createLinearGradient(-16 * bs, 0, 6 * bs, 0);
  shg.addColorStop(0, rgba(look.shirtDark, 0.62)); shg.addColorStop(0.55, rgba(look.shirtDark, 0.1)); shg.addColorStop(1, rgba(look.shirtDark, 0));
  ctx.fillStyle = shg; ctx.fillRect(-22, -70, 46, 84);
  for (let i = 0; i < 4; i++) {
    const x = -8 + i * 5.4;
    strokeOpen(ctx, [{ x: x * bs, y: -54 + i * 2 }, { x: (x + 2.4) * bs, y: -32 }, { x: (x + 1.2) * bs, y: -10 }], rgba(look.shirtDark, 0.38), 1.6);
  }
  // outer garment
  if (look.outer) {
    const o = look.outer;
    const og = (x0: number, y0: number, x1: number, y1: number, cols: [RGB, RGB, RGB]) => {
      const g = ctx.createLinearGradient(x0, y0, x1, y1);
      g.addColorStop(0, rgba(cols[1], 1)); g.addColorStop(0.45, rgba(cols[0], 1)); g.addColorStop(1, rgba(cols[2], 1));
      return g;
    };
    if (o.type === 'vest') {
      // back panel + front panel, open in the middle showing shirt
      const back: Pt[] = [{ x: -15 * bs, y: -60 }, { x: -8 * bs, y: -66 }, { x: -2 * bs, y: -64 }, { x: -1 * bs, y: -34 }, { x: -2 * bs, y: -6 }, { x: -9 * bs, y: 4 }, { x: -15 * bs, y: -8 }, { x: -16 * bs, y: -34 }];
      fillBlob(ctx, back, og(-15 * bs, -60, -2, 4, [o.color, o.light, o.dark]), { color: 'rgba(12,10,8,0.86)', lw: 1.6 }, 8);
      const front: Pt[] = [{ x: 4 * bs, y: -64 }, { x: 11 * bs, y: -62 }, { x: 17 * bs, y: -53 }, { x: 17.6 * bs, y: -34 }, { x: 14 * bs, y: -10 }, { x: 12 * bs, y: 4 }, { x: 6 * bs, y: 5 }, { x: 4 * bs, y: -12 }, { x: 3 * bs, y: -36 }];
      fillBlob(ctx, front, og(6, -62, 18, 4, [o.color, o.light, o.dark]), { color: 'rgba(12,10,8,0.86)', lw: 1.6 }, 8);
      // vest shoulder/back rim
      strokeOpen(ctx, [{ x: -14 * bs, y: -58 }, { x: -8 * bs, y: -64 }, { x: -2 * bs, y: -63 }], rgba(o.light, 0.82), 2.2);
      strokeOpen(ctx, [{ x: 5 * bs, y: -62 }, { x: 11 * bs, y: -60 }, { x: 16 * bs, y: -52 }], rgba(o.light, 0.82), 2.2);
      // pocket + seam
      strokeOpen(ctx, [{ x: 6 * bs, y: -30 }, { x: 14 * bs, y: -31 }], rgba(o.dark, 0.84), 1.4);
      strokeOpen(ctx, [{ x: -13 * bs, y: -26 }, { x: -3 * bs, y: -25 }], rgba(o.dark, 0.8), 1.3);
      // front opening highlight
      strokeOpen(ctx, [{ x: 4 * bs, y: -62 }, { x: 3.4 * bs, y: -36 }, { x: 5 * bs, y: -10 }], rgba(o.trim ?? o.dark, 0.95), 2);
    } else if (o.type === 'leather') {
      // full jacket with open front showing black shirt
      fillBlob(ctx, [{ x: -15 * bs, y: -62 }, { x: -6 * bs, y: -67 }, { x: 3 * bs, y: -66 }, { x: 12 * bs, y: -62 }, { x: 18 * bs, y: -52 }, { x: 18.4 * bs, y: -32 }, { x: 15 * bs, y: -8 }, { x: 13 * bs, y: 5 }, { x: 5 * bs, y: 6 }, { x: 2.4 * bs, y: -14 }, { x: 0.4 * bs, y: -38 }, { x: -2 * bs, y: -58 }, { x: -9 * bs, y: -60 }], og(-14, -64, 18, 6, [o.color, o.light, o.dark]), { color: 'rgba(8,7,6,0.92)', lw: 1.7 }, 8);
      // shirt strip in the opening
      fillBlob(ctx, [{ x: 0.6 * bs, y: -60 }, { x: 4.2 * bs, y: -62 }, { x: 4.6 * bs, y: -36 }, { x: 4.4 * bs, y: -8 }, { x: 1.4 * bs, y: -8 }, { x: 0.2 * bs, y: -36 }], rgba(look.shirt, 1), { color: 'rgba(8,7,6,0.85)', lw: 1.2 }, 6);
      // lapels
      fillBlob(ctx, [{ x: -4 * bs, y: -64 }, { x: 2 * bs, y: -64 }, { x: 5 * bs, y: -50 }, { x: 0.4 * bs, y: -38 }, { x: -4.6 * bs, y: -48 }], rgba(shade(o.light, 0.06), 0.98), { color: 'rgba(8,7,6,0.9)', lw: 1.4 }, 6);
      fillBlob(ctx, [{ x: 8 * bs, y: -64 }, { x: 13 * bs, y: -60 }, { x: 14 * bs, y: -48 }, { x: 6.4 * bs, y: -38 }, { x: 5.4 * bs, y: -50 }], rgba(shade(o.light, 0.12), 0.98), { color: 'rgba(8,7,6,0.9)', lw: 1.4 }, 6);
      // leather sheen
      strokeOpen(ctx, [{ x: -12 * bs, y: -54 }, { x: -13 * bs, y: -34 }, { x: -9 * bs, y: -12 }], rgba(o.light, 0.54), 2.6);
      strokeOpen(ctx, [{ x: 13 * bs, y: -54 }, { x: 15 * bs, y: -36 }], rgba(o.light, 0.7), 2);
      strokeOpen(ctx, [{ x: 4.2 * bs, y: -52 }, { x: 4.6 * bs, y: -30 }], 'rgba(220, 200, 160, 0.42)', 1.2);
      // zipper teeth hint
      for (let i = 0; i < 5; i++) { ctx.fillStyle = 'rgba(170, 150, 110, 0.7)'; ctx.fillRect(3.2 * bs + (i % 2) * 0.6, -26 + i * 4, 1.4, 2); }
    } else if (o.type === 'raincoat') {
      // full slicker with glossy wet highlights, high collar, buttons
      fillBlob(ctx, [{ x: -15 * bs, y: -64 }, { x: -7 * bs, y: -69 }, { x: 4 * bs, y: -69 }, { x: 12 * bs, y: -64 }, { x: 18 * bs, y: -54 }, { x: 19 * bs, y: -32 }, { x: 16.4 * bs, y: -6 }, { x: 14 * bs, y: 6 }, { x: -13 * bs, y: 6 }, { x: -16 * bs, y: -12 }, { x: -17 * bs, y: -42 }], og(-14, -66, 18, 6, [o.color, o.light, o.dark]), { color: 'rgba(10,9,7,0.92)', lw: 1.7 }, 8);
      // front placket + buttons
      strokeOpen(ctx, [{ x: 4.6 * bs, y: -64 }, { x: 5.4 * bs, y: -32 }, { x: 5.8 * bs, y: 4 }], rgba(o.dark, 0.95), 2.4);
      strokeOpen(ctx, [{ x: 6.4 * bs, y: -62 }, { x: 7.2 * bs, y: -32 }, { x: 7.6 * bs, y: 2 }], rgba(o.light, 0.62), 1.3);
      for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.arc(6.4 * bs, -50 + i * 13, 1.7, 0, TAU); ctx.fillStyle = rgba(shade(o.dark, 0.2), 1); ctx.fill(); ctx.beginPath(); ctx.arc(5.9 * bs, -50.6 + i * 13, 0.7, 0, TAU); ctx.fillStyle = rgba(o.light, 0.8); ctx.fill(); }
      // collar
      fillBlob(ctx, [{ x: -8 * bs, y: -68 }, { x: 0, y: -71 }, { x: 6 * bs, y: -69 }, { x: 9 * bs, y: -60 }, { x: 2 * bs, y: -58 }, { x: -4 * bs, y: -61 }, { x: -9 * bs, y: -62 }], rgba(shade(o.color, -0.12), 1), { color: 'rgba(10,9,7,0.9)', lw: 1.5 }, 6);
      // wet glossy highlights
      strokeOpen(ctx, [{ x: -11 * bs, y: -56 }, { x: -13 * bs, y: -36 }, { x: -10 * bs, y: -14 }], 'rgba(255, 250, 232, 0.56)', 2.8);
      strokeOpen(ctx, [{ x: 11 * bs, y: -56 }, { x: 14 * bs, y: -38 }, { x: 12 * bs, y: -16 }], 'rgba(255, 250, 232, 0.66)', 2.2);
      strokeOpen(ctx, [{ x: -6 * bs, y: -62 }, { x: 0, y: -64 }, { x: 7 * bs, y: -61 }], 'rgba(255, 250, 232, 0.5)', 1.8);
    } else if (o.type === 'staff') {
      // visitor-center staff jacket: navy/teal with cream collar & badge
      fillBlob(ctx, [{ x: -15 * bs, y: -62 }, { x: -7 * bs, y: -67 }, { x: 4 * bs, y: -67 }, { x: 12 * bs, y: -62 }, { x: 18 * bs, y: -52 }, { x: 18.4 * bs, y: -32 }, { x: 15.4 * bs, y: -8 }, { x: 13 * bs, y: 6 }, { x: -12 * bs, y: 6 }, { x: -15.4 * bs, y: -12 }, { x: -16.4 * bs, y: -42 }], og(-14, -64, 18, 6, [o.color, o.light, o.dark]), { color: 'rgba(8,9,9,0.92)', lw: 1.7 }, 8);
      // cream collar
      fillBlob(ctx, [{ x: -9 * bs, y: -66 }, { x: -2 * bs, y: -69 }, { x: 3 * bs, y: -67 }, { x: 6 * bs, y: -59 }, { x: 0, y: -57 }, { x: -6 * bs, y: -60 }], rgba(o.trim ?? [208, 196, 166], 1), { color: 'rgba(10,9,7,0.9)', lw: 1.4 }, 6);
      fillBlob(ctx, [{ x: 6 * bs, y: -66 }, { x: 11 * bs, y: -61 }, { x: 10 * bs, y: -55 }, { x: 5 * bs, y: -58 }], rgba(o.trim ?? [208, 196, 166], 1), { color: 'rgba(10,9,7,0.9)', lw: 1.4 }, 6);
      // zip + badge
      strokeOpen(ctx, [{ x: 3.6 * bs, y: -62 }, { x: 4.4 * bs, y: -32 }, { x: 4.6 * bs, y: 4 }], rgba(o.dark, 0.92), 2.2);
      strokeOpen(ctx, [{ x: 5.6 * bs, y: -58 }, { x: 6.6 * bs, y: -30 }], rgba(o.light, 0.7), 1.4);
      // ID badge on chest
      ctx.save(); ctx.translate(11 * bs, -42); ctx.rotate(0.06);
      rrectPath(ctx, -4.4, -5.4, 9, 11, 1.6); ctx.fillStyle = 'rgba(222, 212, 186, 0.98)'; ctx.fill(); ctx.strokeStyle = 'rgba(12,10,8,0.9)'; ctx.lineWidth = 1.1; ctx.stroke();
      ctx.fillStyle = rgba(look.accent, 1); ctx.fillRect(-3.4, -4.4, 7, 3.6);
      ctx.fillStyle = 'rgba(60, 58, 52, 0.9)'; ctx.fillRect(-3.2, 0.4, 5.6, 1.1); ctx.fillRect(-3.2, 2.2, 4.2, 1.1);
      ctx.restore();
      // lanyard
      strokeOpen(ctx, [{ x: -3 * bs, y: -64 }, { x: 2 * bs, y: -52 }, { x: 8 * bs, y: -47 }], rgba(look.accent, 0.9), 1.8);
      // wet sheen
      strokeOpen(ctx, [{ x: -11 * bs, y: -56 }, { x: -13 * bs, y: -34 }, { x: -9 * bs, y: -12 }], 'rgba(255, 248, 230, 0.46)', 2.4);
      strokeOpen(ctx, [{ x: 12 * bs, y: -56 }, { x: 14.4 * bs, y: -38 }], 'rgba(255, 248, 230, 0.6)', 2);
    } else {
      // workwear coverall with bib, straps and oil stains
      fillBlob(ctx, [{ x: -14.6 * bs, y: -62 }, { x: -7 * bs, y: -67 }, { x: 4 * bs, y: -67 }, { x: 12 * bs, y: -62 }, { x: 18 * bs, y: -52 }, { x: 18.4 * bs, y: -32 }, { x: 15.4 * bs, y: -8 }, { x: 13 * bs, y: 6 }, { x: -12 * bs, y: 6 }, { x: -15.4 * bs, y: -12 }, { x: -16 * bs, y: -42 }], og(-14, -64, 18, 6, [o.color, o.light, o.dark]), { color: 'rgba(8,8,7,0.92)', lw: 1.7 }, 8);
      // shirt collar
      fillBlob(ctx, [{ x: -8 * bs, y: -66 }, { x: -2 * bs, y: -68 }, { x: 3 * bs, y: -66 }, { x: 5 * bs, y: -58 }, { x: 0, y: -56 }, { x: -6 * bs, y: -59 }], rgba(look.shirt, 1), { color: 'rgba(10,9,7,0.9)', lw: 1.4 }, 6);
      // bib + straps
      fillBlob(ctx, [{ x: -7 * bs, y: -42 }, { x: 9 * bs, y: -42 }, { x: 10 * bs, y: 4 }, { x: -8 * bs, y: 4 }], rgba(shade(o.color, -0.16), 0.96), { color: 'rgba(10,9,8,0.84)', lw: 1.5 }, 4);
      strokeOpen(ctx, [{ x: -5.4 * bs, y: -64 }, { x: -4.4 * bs, y: -42 }], rgba(o.trim ?? look.accent, 0.9), 2.4);
      strokeOpen(ctx, [{ x: 6.4 * bs, y: -64 }, { x: 6.4 * bs, y: -42 }], rgba(o.trim ?? look.accent, 0.9), 2.4);
      // oil stains
      for (const [x, y, r] of [[-7, -24, 5.4], [7, -10, 4.4], [-2, -48, 3.2], [10, -30, 3.4], [-10, -6, 3.8]] as Array<[number, number, number]>) {
        const g = ctx.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStop(0, 'rgba(28, 24, 18, 0.74)'); g.addColorStop(0.65, 'rgba(34, 28, 20, 0.44)'); g.addColorStop(1, 'rgba(34, 28, 20, 0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
      }
      // wet sheen
      strokeOpen(ctx, [{ x: -11 * bs, y: -54 }, { x: -12 * bs, y: -34 }], 'rgba(255, 248, 230, 0.44)', 2.4);
      strokeOpen(ctx, [{ x: 12 * bs, y: -54 }, { x: 13.4 * bs, y: -36 }], 'rgba(255, 248, 230, 0.52)', 2);
    }
  }
  // med bag strap / bandolier
  if (look.medBag) {
    strokeOpen(ctx, [{ x: 13 * bs, y: -60 }, { x: 2 * bs, y: -34 }, { x: -12 * bs, y: -8 }], 'rgba(92, 62, 36, 0.98)', 4.8);
    strokeOpen(ctx, [{ x: 13 * bs, y: -60 }, { x: 2 * bs, y: -34 }, { x: -12 * bs, y: -8 }], 'rgba(190, 146, 92, 0.62)', 1.4);
    // crossbody bag at hip (near side)
    ctx.save(); ctx.translate(-13 * bs, 1); ctx.rotate(-0.08);
    rrectPath(ctx, -8, -9, 17, 17, 3.6);
    const bgr = ctx.createLinearGradient(-8, -9, 9, 8); bgr.addColorStop(0, 'rgb(156, 112, 66)'); bgr.addColorStop(0.5, 'rgb(118, 80, 44)'); bgr.addColorStop(1, 'rgb(66, 42, 22)');
    ctx.fillStyle = bgr; ctx.fill(); ctx.strokeStyle = 'rgba(10,8,6,0.92)'; ctx.lineWidth = 1.6; ctx.stroke();
    // red cross
    ctx.fillStyle = 'rgba(232, 226, 210, 0.96)'; ctx.fillRect(-4.4, -4.4, 8.8, 8.8);
    ctx.fillStyle = 'rgba(196, 52, 42, 0.98)'; ctx.fillRect(-1.5, -3.4, 3, 6.8); ctx.fillRect(-3.4, -1.5, 6.8, 3);
    strokeOpen(ctx, [{ x: -6.6, y: -7.4 }, { x: 6.2, y: -7.4 }], 'rgba(240, 208, 154, 0.56)', 1.4);
    ctx.restore();
  }
  if (look.bandolier) {
    // leather bandolier with brass shells
    strokeOpen(ctx, [{ x: -11 * bs, y: -62 }, { x: 2 * bs, y: -36 }, { x: 14 * bs, y: -8 }], 'rgba(88, 58, 30, 0.98)', 5.6);
    strokeOpen(ctx, [{ x: -11 * bs, y: -62 }, { x: 2 * bs, y: -36 }, { x: 14 * bs, y: -8 }], 'rgba(180, 132, 76, 0.6)', 1.5);
    for (let i = 0; i < 6; i++) {
      const t = 0.14 + i * 0.14;
      const x = lerp(-11, 14, t) * bs, y = lerp(-62, -8, t);
      ctx.save(); ctx.translate(x + 2, y); ctx.rotate(0.5);
      rrectPath(ctx, -1.8, -5, 3.6, 8.4, 1.2); ctx.fillStyle = 'rgba(196, 156, 70, 0.98)'; ctx.fill(); ctx.strokeStyle = 'rgba(30,22,12,0.9)'; ctx.lineWidth = 0.9; ctx.stroke();
      ctx.fillStyle = 'rgba(224, 190, 104, 0.9)'; ctx.fillRect(-1.2, -4, 1, 5);
      ctx.restore();
    }
  }
  // belt
  rrectPath(ctx, -13 * bs, -5, 28 * bs, 6.4, 2); ctx.fillStyle = 'rgba(58, 42, 28, 0.96)'; ctx.fill(); ctx.strokeStyle = 'rgba(10,8,6,0.9)'; ctx.lineWidth = 1.2; ctx.stroke();
  ctx.fillStyle = rgba(look.accent, 0.95); ctx.fillRect(1.4 * bs, -5, 4.6, 6.4);
  // rim light on back & shoulder + wet shoulder sheen
  strokeOpen(ctx, [{ x: -14.6 * bs, y: -56 }, { x: -10 * bs, y: -64 }, { x: -2 * bs, y: -66 }], 'rgba(255, 238, 206, 0.34)', 2.6);
  strokeOpen(ctx, [{ x: 8 * bs, y: -64 }, { x: 15 * bs, y: -58 }, { x: 18 * bs, y: -48 }], 'rgba(255, 244, 218, 0.62)', 2.2);
  ctx.restore();
  // torso contour
  ctx.strokeStyle = 'rgba(10, 9, 8, 0.9)';
  ctx.lineWidth = 1.9;
  ctx.stroke(torsoPath);
  if (look.gear === 'medbag' && !look.medBag) {
    // small satchel for xiaoman (drawn on back hip)
    ctx.save(); ctx.translate(-15, -2); ctx.rotate(-0.1);
    rrectPath(ctx, -7, -8, 15, 15, 3); ctx.fillStyle = 'rgba(96, 76, 52, 0.98)'; ctx.fill(); ctx.strokeStyle = 'rgba(10,8,6,0.92)'; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.fillStyle = 'rgba(232, 226, 210, 0.96)'; ctx.fillRect(-3.6, -4, 7.2, 7.2);
    ctx.fillStyle = 'rgba(196, 52, 42, 0.98)'; ctx.fillRect(-1.2, -2.8, 2.4, 5.6); ctx.fillRect(-2.8, -1.2, 5.6, 2.4);
    ctx.restore();
  }
  ctx.restore(); // end torso local

  // 4. neck + head
  {
    const nb = bp(1, -58);
    const hx = headC.x, hy = headC.y;
    // neck ribbon
    const nSS = buildRibbon([
      { x: nb.x, y: nb.y, top: 6.4, bot: 6.8 },
      { x: lerp(nb.x, hx, 0.6), y: lerp(nb.y, hy, 0.6) + 1, top: 5.6, bot: 5.8 },
      { x: hx - 0.5, y: hy + 7, top: 5.2, bot: 5.4 },
    ], 6);
    paintLimbSkin(ctx, nSS, skinPal, { rng, lw: 1.4, scaleSpacing: 0, scaleSize: 0, wet: 0.3, mottle: 0, aoRoot: 0.42, aoTip: 0.16, highlight: 0.7 });
    // collar over neck base (for jackets)
    if (look.outer && look.outer.type !== 'vest') {
      const c = look.outer;
      fillBlob(ctx, [{ x: nb.x - 9, y: nb.y - 4 }, { x: nb.x - 2, y: nb.y - 8 }, { x: nb.x + 7, y: nb.y - 6 }, { x: nb.x + 8, y: nb.y + 1 }, { x: nb.x + 2, y: nb.y + 3 }, { x: nb.x - 6, y: nb.y + 2 }], rgba(shade(c.color, -0.08), 1), { color: 'rgba(10,9,8,0.9)', lw: 1.5 }, 6);
      strokeOpen(ctx, [{ x: nb.x - 8, y: nb.y - 3 }, { x: nb.x - 1, y: nb.y - 6.4 }, { x: nb.x + 6, y: nb.y - 5 }], rgba(c.light, 0.68), 1.6);
    }
    paintHumanHeadWorld(ctx, look, hx, hy, headAng, pose.expression ?? 'neutral');
  }

  // 5. near arm
  const hooded = look.outer?.type === 'raincoat';
  paintArm(shoulderN, nearElb, nearHand, false, !(look.outer?.type === 'vest' && !(look.female && look.id === 'sattler')) && !look.female ? true : true);
  void hooded;

  // 6. weapons & held gear
  const wKind: WeaponId | 'hammer' | 'none' = pose.weapon ?? 'none';
  if (wKind !== 'none') {
    if (pose.aim) {
      const ang = pose.weaponAngle ?? 0;
      drawWeapon(ctx, wKind, nearHand.x, nearHand.y, ang, 0);
    } else {
      // melee: weapon held in near hand, drawn with a hand overlay
      const ang = pose.weaponAngle ?? 0.5;
      drawWeapon(ctx, wKind, nearHand.x, nearHand.y, ang, pose.meleeSpark ?? 0);
      if (pose.swing) {
        // motion arc
        const cx = shoulderN.x + 2, cy = shoulderN.y + 4;
        for (let i = 0; i < 3; i++) {
          ctx.beginPath();
          ctx.arc(cx, cy, 34 + i * 7, -1.5 + i * 0.1, 0.3 + i * 0.12);
          ctx.strokeStyle = `rgba(255, 244, 214, ${0.24 - i * 0.06})`;
          ctx.lineWidth = 3.2 - i * 0.6;
          ctx.stroke();
        }
      }
      // hand over grip
      ctx.beginPath(); ctx.arc(nearHand.x, nearHand.y, 4.2, 0, TAU); ctx.fillStyle = rgba(look.skin, 1); ctx.fill(); ctx.strokeStyle = 'rgba(16,12,9,0.9)'; ctx.lineWidth = 1.3; ctx.stroke();
      ctx.beginPath(); ctx.arc(nearHand.x - 1.1, nearHand.y - 1.1, 1.5, 0, TAU); ctx.fillStyle = rgba(look.skinLight, 0.6); ctx.fill();
    }
  } else if (look.gear === 'tablet' && pose.gearOut) {
    // tablet held in near hand
    ctx.save(); ctx.translate(nearHand.x + 4, nearHand.y - 2); ctx.rotate(-0.16);
    rrectPath(ctx, -8, -10, 21, 15, 2.2); ctx.fillStyle = 'rgba(32, 34, 38, 0.98)'; ctx.fill(); ctx.strokeStyle = 'rgba(8,8,9,0.95)'; ctx.lineWidth = 1.3; ctx.stroke();
    rrectPath(ctx, -6, -8.4, 17, 11.8, 1.2);
    const sg = ctx.createLinearGradient(-6, -8, 11, 3); sg.addColorStop(0, 'rgb(96, 156, 168)'); sg.addColorStop(0.6, 'rgb(36, 84, 96)'); sg.addColorStop(1, 'rgb(20, 44, 52)');
    ctx.fillStyle = sg; ctx.fill();
    ctx.fillStyle = 'rgba(210, 240, 240, 0.7)'; ctx.fillRect(-4.6, -7, 8, 1.1); ctx.fillRect(-4.6, -4.8, 11, 1); ctx.fillRect(-4.6, -2.8, 6, 1);
    ctx.restore();
    ctx.beginPath(); ctx.arc(nearHand.x, nearHand.y, 4, 0, TAU); ctx.fillStyle = rgba(look.skin, 1); ctx.fill(); ctx.strokeStyle = 'rgba(16,12,9,0.9)'; ctx.lineWidth = 1.3; ctx.stroke();
  } else if (look.gear === 'wrench' && pose.gearOut) {
    // big wrench in near hand
    ctx.save(); ctx.translate(nearHand.x, nearHand.y); ctx.rotate(-0.9);
    metalBox(ctx, -4, -2.6, 34, 5.2, 2.2, [72, 76, 80]);
    metalBox(ctx, 28, -7, 11, 14, 2.6, [72, 76, 80]);
    ctx.beginPath(); ctx.moveTo(39, -7); ctx.lineTo(46, -4.6); ctx.lineTo(42, -1.4); ctx.lineTo(42, 1.6); ctx.lineTo(46, 4.6); ctx.lineTo(39, 7); ctx.closePath();
    ctx.fillStyle = 'rgb(116, 120, 126)'; ctx.fill(); ctx.strokeStyle = 'rgba(8,8,9,0.92)'; ctx.lineWidth = 1.2; ctx.stroke();
    ctx.fillStyle = 'rgba(24, 22, 20, 0.88)'; ctx.fillRect(-4, -1.4, 12, 2.8);
    ctx.restore();
    ctx.beginPath(); ctx.arc(nearHand.x, nearHand.y, 4.2, 0, TAU); ctx.fillStyle = rgba(look.skin, 1); ctx.fill(); ctx.strokeStyle = 'rgba(16,12,9,0.9)'; ctx.lineWidth = 1.3; ctx.stroke();
  }
}

/* ------------------------------ human poses ------------------------------ */

const H_REST_N: [number, number] = [110, 207];
const H_REST_F: [number, number] = [132, 206];

function humanIdlePoses(look: HumanLook): HumanPose[] {
  const hold = look.gear === 'tablet' ? { nearHand: [146, 100] as [number, number] } : look.gear === 'wrench' ? { nearHand: [140, 104] as [number, number] } : {};
  return [
    { lean: 0.03, nearFoot: H_REST_N, farFoot: H_REST_F, nearHand: [107, 112], farHand: [129, 112], gearOut: true, ...hold },
    { lean: 0.05, crouch: 1.4, headTilt: -0.04, nearFoot: H_REST_N, farFoot: H_REST_F, nearHand: [107, 113], farHand: [129, 113], gearOut: true, ...hold },
  ];
}

function humanRunPoses(look: HumanLook): HumanPose[] {
  const stride = look.female ? 21 : 23, lift = 13;
  return [0, 1, 2, 3].map((i) => {
    const p = i / 4;
    const nearF = gaitFoot(H_REST_N, p, stride, lift);
    const farF = gaitFoot(H_REST_F, (p + 0.5) % 1, stride, lift);
    const lean = 0.21;
    const P = { x: 122, y: 121 + [0, -2, 1, -3][i] };
    const S = { x: P.x + 58 * Math.sin(lean), y: P.y - 58 * Math.cos(lean) };
    const swN = -Math.cos(TAU * p);
    const swF = Math.cos(TAU * p);
    return {
      x: 4, lean, headTilt: -0.08 + 0.04 * Math.sin(TAU * p), headDy: 1,
      nearFoot: nearF, farFoot: farF,
      nearHand: [S.x + 13 * swN, S.y + 27 - 7 * Math.max(0, swN)],
      farHand: [S.x + 13 * swF, S.y + 27 - 7 * Math.max(0, swF)],
      nearElbow: -1, farElbow: -1,
      expression: 'strain',
      dust: i === 0 || i === 2 ? [{ x: nearF[0] - 12, y: 210, r: 13, a: 0.16 }] : undefined,
    };
  });
}

function humanDeadPoses(look: HumanLook): HumanPose[] {
  // (dead frames are rendered by renderHumanDown; poses are placeholders carrying expression)
  return [{ expression: 'pain' }, { expression: 'pain' }];
}

/** Lying/collapsed figure for dead frames. stage 0 = fallen on side, stage 1 = still. */
function renderHumanDown(ctx: CanvasRenderingContext2D, look: HumanLook, stage: number, seed: number): void {
  const rng = mulberry32(seed);
  const P = [100, 190, 84, 206];
  const skinPal: SkinPalette = {
    base: look.skin, dark: look.skinDark, light: look.skinLight, belly: look.skin, stripe: look.skinDark, accent: look.accent,
    claw: look.boots, mouth: [80, 34, 28], tongue: [140, 56, 50], tooth: [236, 226, 196], wet: [255, 240, 214], rim: [112, 164, 166], contour: [16, 12, 9],
  };
  const pantsPal: SkinPalette = {
    base: look.pants, dark: look.pantsDark, light: look.pantsLight, belly: look.pants, stripe: look.pantsDark, accent: look.accent,
    claw: look.boots, mouth: [70, 30, 26], tongue: [130, 50, 46], tooth: [230, 220, 190], wet: [220, 230, 230], rim: [112, 164, 166], contour: [12, 11, 9],
  };
  const coat = look.outer ? { base: look.outer.color, dark: look.outer.dark, light: look.outer.light, belly: look.outer.color, stripe: look.outer.dark, accent: look.accent, claw: look.boots, mouth: [70, 30, 26], tongue: [130, 50, 46], tooth: [230, 220, 190], wet: [226, 236, 234], rim: [112, 164, 166], contour: [10, 9, 8] } as SkinPalette : pantsPal;
  const groundY = 207;
  groundShadow(ctx, 122, 215, 68, 10, 0.56);
  // blood pool (restrained)
  bloodPool(ctx, 152, 210, 34, 6.5, rng, 0.62);
  if (stage === 0) {
    // fallen on side, upper body propped
    // far arm
    drawLyingArm(ctx, look, coat, { x: 120, y: 190 }, { x: 106, y: 202 }, { x: 94, y: 208 }, true);
    // legs
    drawLyingLeg(ctx, look, pantsPal, { x: 92, y: 193 }, { x: 74, y: 204 }, { x: 58, y: 206 }, true);
    drawLyingLeg(ctx, look, pantsPal, { x: 88, y: 197 }, { x: 70, y: 210 }, { x: 52, y: 210 }, false);
    // torso
    drawLyingTorso(ctx, look, coat, { x: 88, y: 194 }, { x: 136, y: 182 }, 11.5, 13.5);
    // head (tilted up, dazed)
    paintHumanHeadWorld(ctx, look, 151, 171, -0.34, 'pain');
    // near arm
    drawLyingArm(ctx, look, coat, { x: 130, y: 184 }, { x: 144, y: 200 }, { x: 140, y: 212 }, false);
    // dropped item
    drawDownDrop(ctx, look, 168, 211, 0.12);
  } else {
    // far arm stretched out
    drawLyingArm(ctx, look, coat, { x: 128, y: 190 }, { x: 112, y: 202 }, { x: 98, y: 208 }, true);
    // legs extended to the left
    drawLyingLeg(ctx, look, pantsPal, { x: 88, y: 195 }, { x: 64, y: 202 }, { x: 42, y: 204 }, true);
    drawLyingLeg(ctx, look, pantsPal, { x: 84, y: 199 }, { x: 60, y: 205 }, { x: 36, y: 206 }, false);
    // torso lying flat
    drawLyingTorso(ctx, look, coat, { x: 84, y: 196 }, { x: 136, y: 190 }, 11.5, 13.5);
    // head resting on the ground
    paintHumanHeadWorld(ctx, look, 154, 185, 0.14, 'pain');
    // near arm across the ground
    drawLyingArm(ctx, look, coat, { x: 134, y: 191 }, { x: 148, y: 203 }, { x: 162, y: 210 }, false);
    // dropped item
    drawDownDrop(ctx, look, 174, 211, 0.08);
  }
}

function drawDownDrop(ctx: CanvasRenderingContext2D, look: HumanLook, x: number, y: number, ang: number): void {
  const isHero = look.id === 'grant' || look.id === 'sattler' || look.id === 'malcolm' || look.id === 'muldoon';
  if (isHero) { drawWeapon(ctx, look.melee, x, y, ang, 0); return; }
  if (look.gear === 'tablet') {
    ctx.save(); ctx.translate(x, y); ctx.rotate(0.16);
    rrectPath(ctx, -10, -5.6, 22, 11, 2.2); ctx.fillStyle = 'rgba(34, 36, 40, 0.98)'; ctx.fill(); ctx.strokeStyle = 'rgba(8,8,9,0.95)'; ctx.lineWidth = 1.4; ctx.stroke();
    rrectPath(ctx, -7.8, -4, 17.6, 7.8, 1.2); ctx.fillStyle = 'rgba(44, 84, 94, 0.94)'; ctx.fill();
    ctx.fillStyle = 'rgba(210, 240, 240, 0.66)'; ctx.fillRect(-6, -2.6, 9, 1); ctx.fillRect(-6, -0.6, 12, 1);
    ctx.restore();
  } else if (look.gear === 'wrench') {
    ctx.save(); ctx.translate(x - 10, y); ctx.rotate(0.06);
    metalBox(ctx, -22, -3.2, 32, 6.4, 2.4, [72, 76, 80]); metalBox(ctx, 8, -7, 11, 14, 2.6, [72, 76, 80]);
    ctx.beginPath(); ctx.moveTo(19, -7); ctx.lineTo(27, -4.6); ctx.lineTo(22, -1.4); ctx.lineTo(22, 1.6); ctx.lineTo(27, 4.6); ctx.lineTo(19, 7); ctx.closePath();
    ctx.fillStyle = 'rgb(120, 124, 130)'; ctx.fill(); ctx.strokeStyle = 'rgba(8,8,9,0.92)'; ctx.lineWidth = 1.2; ctx.stroke();
    ctx.restore();
  } else {
    // dropped flashlight
    ctx.save(); ctx.translate(x - 14, y); ctx.rotate(0.12);
    metalBox(ctx, -16, -3.6, 28, 7.2, 2.6, [52, 54, 56]); metalBox(ctx, 10, -4.6, 8, 9.2, 2.2, [66, 68, 72]);
    ctx.fillStyle = 'rgba(250, 240, 196, 0.88)'; ctx.beginPath(); ctx.ellipse(18, 0, 2.4, 4, 0, 0, TAU); ctx.fill();
    ctx.restore();
  }
}

function drawLyingTorso(ctx: CanvasRenderingContext2D, look: HumanLook, coat: SkinPalette, hip: Pt, shoulder: Pt, halfW: number, halfH: number): void {
  const ang = Math.atan2(shoulder.y - hip.y, shoulder.x - hip.x);
  ctx.save();
  ctx.translate((hip.x + shoulder.x) / 2, (hip.y + shoulder.y) / 2);
  ctx.rotate(ang);
  const len = Math.hypot(shoulder.x - hip.x, shoulder.y - hip.y);
  // local x = along body from hip (-len/2) to shoulder (+len/2)
  const pal = look.outer ? coat : { ...coat, base: look.shirt, light: look.shirtLight, dark: look.shirtDark };
  const ctrl: Pt[] = [
    { x: -len / 2 - 3, y: -halfW * 0.78 }, { x: -len / 4, y: -halfW }, { x: len / 4, y: -halfW * 1.06 }, { x: len / 2 + 2, y: -halfH * 0.86 },
    { x: len / 2 + 7, y: -halfH * 0.3 }, { x: len / 2 + 6, y: halfH * 0.34 }, { x: len / 2, y: halfH * 0.86 }, { x: len / 4, y: halfW * 1.04 },
    { x: -len / 4, y: halfW * 1.06 }, { x: -len / 2 - 4, y: halfW * 0.84 }, { x: -len / 2 - 8, y: halfW * 0.2 }, { x: -len / 2 - 7, y: -halfW * 0.3 },
  ];
  const path = pathFromSmooth(ctrl, true, 8);
  const g = ctx.createLinearGradient(0, -halfH, 0, halfH);
  g.addColorStop(0, rgba(shade(pal.light, 0.06), 1)); g.addColorStop(0.4, rgba(pal.base, 1)); g.addColorStop(1, rgba(pal.dark, 1));
  ctx.fillStyle = g; ctx.fill(path);
  ctx.save(); ctx.clip(path);
  // cloth folds
  for (let i = 0; i < 5; i++) {
    const fx = -len * 0.32 + i * len * 0.16;
    strokeOpen(ctx, [{ x: fx, y: -halfW * 0.8 }, { x: fx + 5, y: -halfW * 0.1 }, { x: fx + 2, y: halfW * 0.8 }], rgba(pal.dark, 0.42), 2);
  }
  // straps
  if (look.medBag || look.bandolier) {
    strokeOpen(ctx, [{ x: -len * 0.36, y: -halfW * 0.7 }, { x: 0, y: 0 }, { x: len * 0.36, y: halfW * 0.7 }], look.bandolier ? 'rgba(78, 52, 28, 0.96)' : 'rgba(92, 62, 36, 0.96)', 4.6);
  }
  // belt near hip
  strokeOpen(ctx, [{ x: -len / 2 + 1, y: -halfW * 0.86 }, { x: -len / 2 + 2, y: halfW * 0.86 }], 'rgba(54, 40, 28, 0.95)', 5);
  // rim light on top edge & wet sheen
  strokeOpen(ctx, [{ x: -len * 0.4, y: -halfW * 0.94 }, { x: 0, y: -halfW * 1.02 }, { x: len * 0.42, y: -halfH * 0.88 }], 'rgba(255, 242, 214, 0.56)', 2.6);
  strokeOpen(ctx, [{ x: -len * 0.3, y: halfW * 0.96 }, { x: len * 0.3, y: halfW * 0.9 }], 'rgba(10, 10, 9, 0.42)', 3.4);
  ctx.restore();
  ctx.strokeStyle = 'rgba(10, 9, 8, 0.92)'; ctx.lineWidth = 2; ctx.stroke(path);
  ctx.restore();
}

function drawLyingLeg(ctx: CanvasRenderingContext2D, look: HumanLook, pal: SkinPalette, hip: Pt, knee: Pt, ankle: Pt, dim: boolean): void {
  const p = dim ? dimPalette(pal, 0.32) : pal;
  const ss = buildRibbon([
    { x: hip.x, y: hip.y, top: 10, bot: 10.5 },
    { x: knee.x, y: knee.y, top: 7.4, bot: 7.8 },
    { x: ankle.x, y: ankle.y, top: 5.8, bot: 6 },
  ], 8);
  paintLimbSkin(ctx, ss, p, { rng: mulberry32(11), lw: 1.8, scaleSpacing: 0, scaleSize: 0, wet: 0.55, mottle: 0, aoRoot: 0.3, aoTip: 0.16, highlight: 0.7, rootBlend: true });
  // boot lying sideways
  const bx = ankle.x, by = ankle.y;
  const ang = Math.atan2(ankle.y - knee.y, ankle.x - knee.x) - 0.1;
  ctx.save(); ctx.translate(bx, by); ctx.rotate(ang + PI);
  const b = dim ? dimc(look.boots, 0.3) : look.boots;
  const bl = dim ? dimc(look.bootsLight, 0.3) : look.bootsLight;
  const bg = ctx.createLinearGradient(-4, -8, 10, 8);
  bg.addColorStop(0, rgba(shade(b, 0.24), 1)); bg.addColorStop(0.5, rgba(b, 1)); bg.addColorStop(1, rgba(shade(b, -0.36), 1));
  fillBlob(ctx, [{ x: -4, y: -7 }, { x: 2, y: -8.4 }, { x: 13, y: -6.4 }, { x: 18, y: -2.6 }, { x: 16, y: 3.4 }, { x: 6, y: 5.4 }, { x: -4, y: 4 }], bg, { color: 'rgba(10,8,6,0.92)', lw: 1.5 }, 8);
  strokeOpen(ctx, [{ x: 1, y: -6.4 }, { x: 9, y: -5.2 }, { x: 15, y: -2.2 }], rgba(bl, 0.72), 1.6);
  ctx.restore();
}

function drawLyingArm(ctx: CanvasRenderingContext2D, look: HumanLook, coat: SkinPalette, shoulder: Pt, elbow: Pt, hand: Pt, dim: boolean): void {
  const longSleeve = look.outer?.type === 'leather' || look.outer?.type === 'raincoat' || look.outer?.type === 'staff' || look.outer?.type === 'workwear' || look.outer?.type === 'vest';
  const sleeveBase: SkinPalette = look.outer && longSleeve && look.outer.type !== 'vest' ? coat : { ...coat, base: look.shirt, light: look.shirtLight, dark: look.shirtDark };
  const p = dim ? dimPalette(sleeveBase, 0.32) : sleeveBase;
  const end = longSleeve ? { x: lerp(elbow.x, hand.x, 0.82), y: lerp(elbow.y, hand.y, 0.82) } : { x: lerp(elbow.x, hand.x, 0.35), y: lerp(elbow.y, hand.y, 0.35) };
  const ss = buildRibbon([
    { x: shoulder.x, y: shoulder.y, top: 8, bot: 8.4 },
    { x: elbow.x, y: elbow.y, top: 6.4, bot: 6.8 },
    { x: end.x, y: end.y, top: 5.2, bot: 5.4 },
  ], 7);
  paintLimbSkin(ctx, ss, p, { rng: mulberry32(13), lw: 1.7, scaleSpacing: 0, scaleSize: 0, wet: 0.6, mottle: 0, aoRoot: 0.34, aoTip: 0.14, highlight: 0.8, rootBlend: true });
  if (!longSleeve) {
    const fa = buildRibbon([{ x: end.x, y: end.y, top: 4.4, bot: 4.6 }, { x: hand.x, y: hand.y, top: 4.2, bot: 4.4 }], 4);
    paintLimbSkin(ctx, fa, dim ? dimPalette({ ...p, base: look.skin, light: look.skinLight, dark: look.skinDark }, 0.32) : { ...p, base: look.skin, light: look.skinLight, dark: look.skinDark }, { rng: mulberry32(17), lw: 1.3, scaleSpacing: 0, scaleSize: 0, wet: 0.35, mottle: 0, aoRoot: 0.1, aoTip: 0.1, highlight: 0.6 });
  }
  ctx.beginPath(); ctx.arc(hand.x, hand.y, 4.3, 0, TAU);
  ctx.fillStyle = rgba(dim ? dimc(look.skin, 0.32) : look.skin, 1); ctx.fill();
  ctx.strokeStyle = 'rgba(16,12,9,0.9)'; ctx.lineWidth = 1.3; ctx.stroke();
}

function heroAimPoses(look: HumanLook): Record<WeaponId, HumanPose[]> {
  const base = { x: -8, crouch: 1, lean: 0.08, headTilt: 0.0, headDy: 0, nearFoot: [100, 207] as [number, number], farFoot: [124, 206] as [number, number], nearElbow: -1 as const, farElbow: -1 as const, aim: true, expression: 'fierce' as const };
  const mk = (weapon: WeaponId, nearHand: [number, number], farHand: [number, number], weaponAngle: number): HumanPose[] => [
    { ...base, weapon, nearHand, farHand, weaponAngle },
  ];
  return {
    pistol: mk('pistol', [146, 86], [152, 93], -0.02),
    shotgun: mk('shotgun', [138, 90], [163, 87], -0.06),
    rifle: mk('rifle', [136, 88], [162, 86], -0.04),
    tranq: mk('tranq', [138, 88], [162, 86], -0.04),
    flare: mk('flare', [148, 86], [156, 94], -0.03),
    stun: mk('stun', [144, 88], [156, 94], 0.08),
  };
}

function heroAnimPoses(look: HumanLook): Record<'idle' | 'run' | 'dodge' | 'melee' | 'hurt' | 'dead', HumanPose[]> {
  const meleeW = look.melee;
  const dodge: HumanPose[] = [
    { lean: 0.24, crouch: 12, x: 2, headTilt: 0.1, nearFoot: [104, 207], farFoot: [134, 206], nearHand: [110, 118], farHand: [128, 122], expression: 'strain', dust: [{ x: 102, y: 210, r: 14, a: 0.2 }] },
    { lean: 0.34, crouch: 16, x: 12, headTilt: 0.14, nearFoot: [132, 207], farFoot: [98, 206], nearHand: [128, 124], farHand: [112, 130], expression: 'strain', dust: [{ x: 94, y: 210, r: 16, a: 0.22 }, { x: 136, y: 211, r: 13, a: 0.18 }] },
  ];
  const melee: HumanPose[] = [
    { lean: -0.06, crouch: 3, x: -2, headTilt: -0.04, nearFoot: [108, 207], farFoot: [136, 206], nearHand: [100, 82], farHand: [124, 104], weapon: meleeW, weaponAngle: -1.15, expression: 'fierce' },
    { lean: 0.27, crouch: 4, x: 9, headTilt: 0.08, nearFoot: [122, 207], farFoot: [104, 206], nearHand: [144, 108], farHand: [116, 118], weapon: meleeW, weaponAngle: 0.62, swing: 1, meleeSpark: meleeW === 'stun' ? 1 : 0, expression: 'fierce', dust: [{ x: 128, y: 211, r: 15, a: 0.22 }] },
  ];
  const hurt: HumanPose[] = [
    { lean: -0.18, crouch: 5, x: -6, headTilt: -0.15, headDy: -1, nearFoot: [102, 207], farFoot: [136, 206], nearHand: [111, 104], farHand: [93, 112], nearElbow: -1, farElbow: -1, expression: 'pain', dust: [{ x: 92, y: 210, r: 13, a: 0.16 }] },
  ];
  return { idle: humanIdlePoses(look), run: humanRunPoses(look), dodge, melee, hurt, dead: humanDeadPoses(look) };
}

function npcAnimPoses(look: HumanLook): Record<'idle' | 'run' | 'hurt' | 'dead', HumanPose[]> {
  const hurt: HumanPose[] = [
    { lean: -0.18, crouch: 5, x: -6, headTilt: -0.15, headDy: -1, nearFoot: [102, 207], farFoot: [136, 206], nearHand: [111, 104], farHand: [93, 112], expression: 'pain', dust: [{ x: 92, y: 210, r: 13, a: 0.16 }] },
  ];
  return { idle: humanIdlePoses(look), run: humanRunPoses(look), hurt, dead: humanDeadPoses(look) };
}

/* ------------------------------ portraits (360×460) ------------------------------ */

interface PortraitCfg {
  bg: { deep: RGB; mid: RGB; warm: RGB; cool: RGB };
  faceW: number; jawW: number; noseW: number; eyeColor: RGB;
  brow: number;       // -1 furrowed .. +1 relaxed/raised
  mouth: 'firm' | 'smirk' | 'determined' | 'stern' | 'weary' | 'soft';
  glasses: 'none' | 'sun' | 'clear';
  broad?: number;
}

const PORTRAIT_CFG: Record<string, PortraitCfg> = {
  grant: { bg: { deep: [10, 20, 16], mid: [22, 40, 32], warm: [232, 156, 64], cool: [58, 122, 124] }, faceW: 1.04, jawW: 1.0, noseW: 1.04, eyeColor: [116, 122, 84], brow: -0.5, mouth: 'firm', glasses: 'none' },
  sattler: { bg: { deep: [18, 20, 14], mid: [42, 38, 24], warm: [242, 170, 76], cool: [74, 128, 124] }, faceW: 0.94, jawW: 0.88, noseW: 0.9, eyeColor: [104, 70, 42], brow: 0.1, mouth: 'determined', glasses: 'none' },
  malcolm: { bg: { deep: [14, 14, 14], mid: [32, 28, 24], warm: [236, 150, 58], cool: [76, 132, 138] }, faceW: 1.03, jawW: 0.94, noseW: 1.02, eyeColor: [72, 54, 38], brow: 0.5, mouth: 'smirk', glasses: 'sun' },
  muldoon: { bg: { deep: [10, 18, 14], mid: [26, 38, 28], warm: [230, 154, 62], cool: [58, 118, 118] }, faceW: 1.08, jawW: 1.06, noseW: 1.1, eyeColor: [112, 128, 136], brow: -0.8, mouth: 'stern', glasses: 'none' },
  zhou: { bg: { deep: [10, 16, 14], mid: [24, 36, 30], warm: [222, 150, 66], cool: [62, 116, 116] }, faceW: 1.08, jawW: 1.04, noseW: 1.12, eyeColor: [84, 66, 46], brow: -0.4, mouth: 'weary', glasses: 'none' },
  xiaoman: { bg: { deep: [14, 20, 16], mid: [36, 42, 28], warm: [244, 180, 84], cool: [72, 130, 126] }, faceW: 0.93, jawW: 0.86, noseW: 0.88, eyeColor: [88, 56, 34], brow: 0.35, mouth: 'determined', glasses: 'none' },
  linlan: { bg: { deep: [8, 16, 20], mid: [20, 38, 44], warm: [232, 162, 74], cool: [72, 138, 146] }, faceW: 0.94, jawW: 0.88, noseW: 0.9, eyeColor: [74, 54, 38], brow: 0.1, mouth: 'firm', glasses: 'clear' },
  ahai: { bg: { deep: [10, 18, 20], mid: [24, 38, 40], warm: [242, 158, 66], cool: [64, 120, 132] }, faceW: 1.1, jawW: 1.1, noseW: 1.14, eyeColor: [76, 60, 42], brow: -0.6, mouth: 'stern', glasses: 'none' },
};

function drawPortraitBg(ctx: CanvasRenderingContext2D, cfg: PortraitCfg, seed: number, variant: number): void {
  const W = 360, H = 460;
  const rng = mulberry32(seed);
  const b = cfg.bg;
  const g0 = ctx.createLinearGradient(0, 0, 0, H);
  g0.addColorStop(0, rgba(b.mid, 1));
  g0.addColorStop(0.52, rgba(b.deep, 1));
  g0.addColorStop(1, rgba(shade(b.deep, -0.35), 1));
  ctx.fillStyle = g0; ctx.fillRect(0, 0, W, H);
  // warm sodium / storm glow top-right
  let g = ctx.createRadialGradient(292, 84, 8, 292, 84, 280);
  g.addColorStop(0, rgba(b.warm, 0.56)); g.addColorStop(0.42, rgba(b.warm, 0.2)); g.addColorStop(1, rgba(b.warm, 0));
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  // cool fill left
  g = ctx.createRadialGradient(28, 200, 10, 28, 200, 260);
  g.addColorStop(0, rgba(b.cool, 0.5)); g.addColorStop(0.6, rgba(b.cool, 0.16)); g.addColorStop(1, rgba(b.cool, 0));
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  // bokeh
  for (let i = 0; i < 30; i++) {
    const x = rrange(rng, -10, W + 10), y = rrange(rng, 0, 330), r = rrange(rng, 5, 30);
    const warm = rng() < 0.58;
    const c = warm ? b.warm : b.cool;
    const a = rrange(rng, 0.05, 0.24);
    const bg2 = ctx.createRadialGradient(x, y, 0, x, y, r);
    bg2.addColorStop(0, rgba(c, a)); bg2.addColorStop(0.55, rgba(c, a * 0.6)); bg2.addColorStop(1, rgba(c, 0));
    ctx.fillStyle = bg2; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
  }
  // distant foliage silhouettes (wet leaves)
  ctx.save();
  for (let i = 0; i < 18; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const x = side < 0 ? rrange(rng, -20, 66) : rrange(rng, W - 62, W + 16);
    const y = rrange(rng, 10, 330);
    const len = rrange(rng, 22, 58);
    const ang = rrange(rng, -1.1, 1.1) + (side < 0 ? 0.3 : -0.3);
    const c = mixc([6, 14, 11], b.mid, 0.24);
    ctx.save(); ctx.translate(x, y); ctx.rotate(ang);
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(len * 0.5, -len * 0.32, len, 0); ctx.quadraticCurveTo(len * 0.5, len * 0.32, 0, 0); ctx.closePath();
    ctx.fillStyle = rgba(c, 0.72); ctx.fill();
    ctx.strokeStyle = rgba(shade(c, 0.24), 0.6); ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(2, 0); ctx.lineTo(len - 2, 0); ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
  // rain streaks
  for (let i = 0; i < 46; i++) {
    const x = rrange(rng, -20, W + 20), y = rrange(rng, -10, 320), l = rrange(rng, 16, 46);
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - l * 0.24, y + l);
    ctx.strokeStyle = `rgba(206, 226, 224, ${rrange(rng, 0.05, 0.17)})`; ctx.lineWidth = rrange(rng, 0.7, 1.5); ctx.stroke();
  }
  // lower mist
  g = ctx.createLinearGradient(0, 300, 0, H);
  g.addColorStop(0, rgba(b.deep, 0)); g.addColorStop(1, rgba(shade(b.deep, -0.5), 0.86));
  ctx.fillStyle = g; ctx.fillRect(0, 280, W, H - 280);
  // vignette
  g = ctx.createRadialGradient(180, 200, 120, 180, 220, 330);
  g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(0.72, 'rgba(0,0,0,0.28)'); g.addColorStop(1, 'rgba(0,0,0,0.74)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  // subtle film grain
  for (let i = 0; i < 420; i++) {
    ctx.fillStyle = `rgba(${rng() < 0.5 ? '255,246,226' : '0,0,0'}, ${rrange(rng, 0.015, 0.05)})`;
    ctx.fillRect(rrange(rng, 0, W), rrange(rng, 0, H), 1, 1);
  }
  void variant;
}

function drawPortrait(ctx: CanvasRenderingContext2D, look: HumanLook, cfg: PortraitCfg): void {
  const W = 360, H = 460;
  const rng = mulberry32(9000 + look.id.length * 37 + look.name.charCodeAt(0));
  const fw = cfg.faceW, jw = cfg.jawW, nw = cfg.noseW;
  const cx = 180;
  const eyeY = 168;
  const eyeL = cx - 30, eyeR = cx + 30;
  const chinY = look.female ? 265 : 277;
  const skin = look.skin, skinD = look.skinDark, skinL = look.skinLight;
  const warmRim: RGB = [255, 220, 168];
  const coolRim: RGB = [140, 200, 204];
  drawPortraitBg(ctx, cfg, 7000 + look.id.charCodeAt(0) * 53, 0);

  // ================= neck =================
  const neck: Pt[] = [{ x: 140, y: 258 }, { x: 134, y: 316 }, { x: 140, y: 350 }, { x: 180, y: 366 }, { x: 220, y: 350 }, { x: 226, y: 316 }, { x: 220, y: 258 }];
  const ng = ctx.createLinearGradient(134, 280, 226, 370);
  ng.addColorStop(0, rgba(skinD, 1)); ng.addColorStop(0.45, rgba(skin, 1)); ng.addColorStop(1, rgba(skinL, 0.96));
  fillBlob(ctx, neck, ng, { color: 'rgba(22,15,10,0.9)', lw: 2.6 }, 8);
  ctx.save(); traceSmooth(ctx, neck, true, 8); ctx.clip();
  // under-jaw shadow
  const jsh = ctx.createLinearGradient(0, 270, 0, 340);
  jsh.addColorStop(0, rgba([26, 16, 12], 0.74)); jsh.addColorStop(0.55, rgba([26, 16, 12], 0.2)); jsh.addColorStop(1, rgba([26, 16, 12], 0));
  ctx.fillStyle = jsh; ctx.fillRect(130, 260, 100, 90);
  // neck tendon highlight + creases
  strokeOpen(ctx, [{ x: 168, y: 296 }, { x: 166, y: 328 }, { x: 170, y: 352 }], rgba(skinL, 0.46), 5);
  strokeOpen(ctx, [{ x: 202, y: 296 }, { x: 208, y: 334 }], rgba(skinL, 0.38), 4);
  strokeOpen(ctx, [{ x: 148, y: 318 }, { x: 178, y: 330 }, { x: 212, y: 320 }], rgba(skinD, 0.46), 2.8);
  strokeOpen(ctx, [{ x: 152, y: 340 }, { x: 182, y: 350 }, { x: 210, y: 342 }], rgba(skinD, 0.36), 2.4);
  ctx.restore();

  // ================= shoulders / clothing =================
  const coat = look.outer;
  const bodyCols = coat ? { base: coat.color, light: coat.light, dark: coat.dark, trim: coat.trim ?? look.accent } : { base: look.shirt, light: look.shirtLight, dark: look.shirtDark, trim: look.accent };
  const shoulderPath = pathFromSmooth([
    { x: 2, y: 460 }, { x: 6, y: 420 }, { x: 22, y: 380 }, { x: 56, y: 348 }, { x: 102, y: 328 }, { x: 144, y: 322 },
    { x: 168, y: 336 }, { x: 180, y: 358 }, { x: 192, y: 336 }, { x: 216, y: 322 }, { x: 258, y: 328 }, { x: 304, y: 348 },
    { x: 340, y: 380 }, { x: 356, y: 420 }, { x: 358, y: 460 },
  ], true, 8);
  ctx.fillStyle = (() => {
    const g = ctx.createLinearGradient(60, 330, 310, 460);
    g.addColorStop(0, rgba(shade(bodyCols.dark, -0.1), 1)); g.addColorStop(0.4, rgba(bodyCols.base, 1)); g.addColorStop(0.8, rgba(shade(bodyCols.light, 0.08), 1)); g.addColorStop(1, rgba(shade(bodyCols.base, -0.22), 1));
    return g;
  })();
  ctx.fill(shoulderPath);
  ctx.save(); ctx.clip(shoulderPath);
  // cloth folds
  for (let i = 0; i < 9; i++) {
    const x = 34 + i * 36 + rrange(rng, -8, 8);
    strokeOpen(ctx, [{ x, y: 350 + rrange(rng, -12, 12) }, { x: x + rrange(rng, -14, 16), y: 398 }, { x: x + rrange(rng, -22, 24), y: 458 }], rgba(bodyCols.dark, rrange(rng, 0.2, 0.44)), rrange(rng, 2, 4.4));
    strokeOpen(ctx, [{ x: x + 3, y: 356 }, { x: x + 4 + rrange(rng, -12, 12), y: 404 }, { x: x + 2 + rrange(rng, -16, 18), y: 450 }], rgba(bodyCols.light, rrange(rng, 0.14, 0.34)), rrange(rng, 1.4, 2.6));
  }
  // shoulder rim lights
  strokeOpen(ctx, [{ x: 46, y: 364 }, { x: 86, y: 346 }, { x: 130, y: 336 }], rgba(coolRim, 0.55), 5.5);
  strokeOpen(ctx, [{ x: 46, y: 364 }, { x: 86, y: 346 }, { x: 130, y: 336 }], rgba([224, 242, 240], 0.56), 2);
  strokeOpen(ctx, [{ x: 226, y: 336 }, { x: 274, y: 344 }, { x: 316, y: 366 }], rgba(warmRim, 0.66), 6);
  strokeOpen(ctx, [{ x: 226, y: 336 }, { x: 274, y: 344 }, { x: 316, y: 366 }], rgba([255, 246, 226], 0.6), 2.2);
  // coat/vest specific layers on chest
  if (coat) {
    if (coat.type === 'vest') {
      // shirt in the V + vest panels
      ctx.fillStyle = (() => {
        const g = ctx.createLinearGradient(150, 330, 230, 460);
        g.addColorStop(0, rgba(look.shirtLight, 1)); g.addColorStop(0.5, rgba(look.shirt, 1)); g.addColorStop(1, rgba(look.shirtDark, 1));
        return g;
      })();
      traceSmooth(ctx, [{ x: 150, y: 338 }, { x: 174, y: 352 }, { x: 180, y: 384 }, { x: 188, y: 352 }, { x: 212, y: 338 }, { x: 226, y: 460 }, { x: 138, y: 460 }], true, 8);
      const vgS = ctx.createLinearGradient(180, 340, 180, 460);
      vgS.addColorStop(0, rgba(shade(look.shirt, -0.12), 1)); vgS.addColorStop(0.55, rgba(look.shirt, 1)); vgS.addColorStop(1, rgba(shade(look.shirtDark, 0.06), 1));
      ctx.fillStyle = vgS; ctx.fill();
      // open-collar neck shadow (breaks the bow-tie read)
      fillBlob(ctx, [{ x: 162, y: 324 }, { x: 198, y: 324 }, { x: 190, y: 360 }, { x: 180, y: 380 }, { x: 170, y: 360 }], rgba(shade(look.shirt, -0.5), 0.94), undefined, 6);
      // vest left/right panels
      const vgL = ctx.createLinearGradient(20, 360, 160, 460);
      vgL.addColorStop(0, rgba(shade(coat.dark, -0.06), 1)); vgL.addColorStop(0.5, rgba(coat.color, 1)); vgL.addColorStop(1, rgba(shade(coat.color, 0.16), 1));
      fillBlob(ctx, [{ x: 4, y: 460 }, { x: 12, y: 406 }, { x: 48, y: 364 }, { x: 102, y: 340 }, { x: 150, y: 336 }, { x: 168, y: 352 }, { x: 160, y: 378 }, { x: 142, y: 414 }, { x: 132, y: 460 }], vgL, { color: 'rgba(10,8,6,0.9)', lw: 2.4 }, 8);
      const vgR = ctx.createLinearGradient(230, 360, 350, 460);
      vgR.addColorStop(0, rgba(shade(coat.color, 0.2), 1)); vgR.addColorStop(0.5, rgba(coat.color, 1)); vgR.addColorStop(1, rgba(shade(coat.dark, 0.04), 1));
      fillBlob(ctx, [{ x: 358, y: 460 }, { x: 350, y: 408 }, { x: 314, y: 364 }, { x: 258, y: 340 }, { x: 212, y: 336 }, { x: 194, y: 352 }, { x: 204, y: 380 }, { x: 220, y: 416 }, { x: 232, y: 460 }], vgR, { color: 'rgba(10,8,6,0.9)', lw: 2.4 }, 8);
      // vest collar + seams + pocket
      strokeOpen(ctx, [{ x: 150, y: 338 }, { x: 160, y: 352 }, { x: 152, y: 380 }, { x: 138, y: 410 }], rgba(coat.light, 0.76), 3);
      strokeOpen(ctx, [{ x: 212, y: 338 }, { x: 202, y: 354 }, { x: 210, y: 382 }, { x: 224, y: 412 }], rgba(coat.light, 0.84), 3);
      strokeOpen(ctx, [{ x: 54, y: 400 }, { x: 98, y: 392 }, { x: 120, y: 404 }], rgba(coat.dark, 0.84), 2.4);
      strokeOpen(ctx, [{ x: 244, y: 404 }, { x: 288, y: 394 }, { x: 312, y: 408 }], rgba(coat.dark, 0.8), 2.4);
      // shirt collar points (wide, angled out over the vest edge)
      // vest lapels / collar flaps in the vest's own leather-canvas tone (shirt V stays visible between them)
      const flapL = shade(coat.color, -0.06);
      const flapR = mixc(coat.color, coat.light, 0.62);
      fillBlob(ctx, [{ x: 128, y: 328 }, { x: 166, y: 338 }, { x: 160, y: 376 }, { x: 120, y: 362 }, { x: 110, y: 344 }], rgba(flapL, 1), { color: 'rgba(14,11,8,0.8)', lw: 2.2 }, 8);
      fillBlob(ctx, [{ x: 232, y: 328 }, { x: 194, y: 338 }, { x: 200, y: 376 }, { x: 240, y: 362 }, { x: 250, y: 344 }], rgba(flapR, 1), { color: 'rgba(14,11,8,0.8)', lw: 2.2 }, 8);
      strokeOpen(ctx, [{ x: 140, y: 334 }, { x: 164, y: 342 }, { x: 158, y: 366 }], rgba(coat.light, 0.72), 2.2);
      strokeOpen(ctx, [{ x: 220, y: 334 }, { x: 196, y: 342 }, { x: 202, y: 366 }], rgba(shade(coat.light, 0.24), 0.8), 2.2);
    } else if (coat.type === 'leather') {
      // black shirt at the opening
      fillBlob(ctx, [{ x: 152, y: 342 }, { x: 180, y: 360 }, { x: 208, y: 344 }, { x: 222, y: 460 }, { x: 140, y: 460 }], rgba(look.shirt, 1), { color: 'rgba(8,7,6,0.9)', lw: 2 }, 8);
      // jacket sides + lapels
      const jgL = ctx.createLinearGradient(14, 360, 170, 460);
      jgL.addColorStop(0, rgba(shade(coat.dark, -0.16), 1)); jgL.addColorStop(0.42, rgba(coat.color, 1)); jgL.addColorStop(0.78, rgba(coat.light, 0.86)); jgL.addColorStop(1, rgba(coat.color, 1));
      fillBlob(ctx, [{ x: 2, y: 460 }, { x: 10, y: 406 }, { x: 46, y: 362 }, { x: 102, y: 338 }, { x: 150, y: 332 }, { x: 164, y: 350 }, { x: 150, y: 382 }, { x: 136, y: 420 }, { x: 130, y: 460 }], jgL, { color: 'rgba(6,5,5,0.94)', lw: 2.6 }, 8);
      const jgR = ctx.createLinearGradient(230, 360, 352, 460);
      jgR.addColorStop(0, rgba(coat.light, 0.98)); jgR.addColorStop(0.35, rgba(coat.color, 1)); jgR.addColorStop(1, rgba(shade(coat.dark, 0.1), 1));
      fillBlob(ctx, [{ x: 360, y: 460 }, { x: 350, y: 406 }, { x: 314, y: 362 }, { x: 258, y: 338 }, { x: 212, y: 332 }, { x: 198, y: 350 }, { x: 212, y: 382 }, { x: 228, y: 420 }, { x: 234, y: 460 }], jgR, { color: 'rgba(6,5,5,0.94)', lw: 2.6 }, 8);
      // lapels
      fillBlob(ctx, [{ x: 142, y: 334 }, { x: 166, y: 340 }, { x: 176, y: 372 }, { x: 156, y: 412 }, { x: 132, y: 440 }, { x: 134, y: 396 }, { x: 126, y: 356 }], rgba(shade(coat.light, 0.16), 0.98), { color: 'rgba(6,5,5,0.94)', lw: 2.4 }, 8);
      fillBlob(ctx, [{ x: 220, y: 334 }, { x: 196, y: 340 }, { x: 188, y: 372 }, { x: 208, y: 412 }, { x: 232, y: 438 }, { x: 228, y: 396 }, { x: 234, y: 356 }], rgba(shade(coat.light, 0.24), 0.98), { color: 'rgba(6,5,5,0.94)', lw: 2.4 }, 8);
      // leather sheen streaks
      strokeOpen(ctx, [{ x: 70, y: 376 }, { x: 96, y: 358 }, { x: 122, y: 352 }], 'rgba(240, 208, 160, 0.44)', 4.4);
      strokeOpen(ctx, [{ x: 246, y: 354 }, { x: 282, y: 364 }, { x: 312, y: 384 }], 'rgba(255, 234, 198, 0.62)', 4.8);
      strokeOpen(ctx, [{ x: 160, y: 346 }, { x: 166, y: 372 }], 'rgba(255, 240, 210, 0.5)', 2.4);
      strokeOpen(ctx, [{ x: 206, y: 348 }, { x: 198, y: 376 }], 'rgba(255, 240, 210, 0.56)', 2.4);
      // open collar neck shadow + shirt collar points
      fillBlob(ctx, [{ x: 162, y: 322 }, { x: 198, y: 322 }, { x: 190, y: 360 }, { x: 180, y: 380 }, { x: 170, y: 360 }], 'rgba(5, 5, 5, 0.94)', undefined, 6);
      fillBlob(ctx, [{ x: 130, y: 330 }, { x: 170, y: 340 }, { x: 162, y: 374 }, { x: 124, y: 358 }, { x: 118, y: 342 }], rgba(shade(look.shirt, 0.2), 1), { color: 'rgba(6,6,6,0.76)', lw: 2 }, 8);
      fillBlob(ctx, [{ x: 230, y: 330 }, { x: 190, y: 340 }, { x: 198, y: 374 }, { x: 236, y: 358 }, { x: 242, y: 342 }], rgba(shade(look.shirt, 0.28), 1), { color: 'rgba(6,6,6,0.76)', lw: 2 }, 8);
      for (let i = 0; i < 6; i++) { ctx.fillStyle = 'rgba(176, 158, 120, 0.78)'; ctx.fillRect(180 + (i % 2) * 1.4, 374 + i * 12, 2.4, 5); }
      // collar of shirt open
      strokeOpen(ctx, [{ x: 172, y: 358 }, { x: 180, y: 384 }, { x: 190, y: 358 }], 'rgba(160, 140, 104, 0.7)', 1.8);
    } else if (coat.type === 'raincoat') {
      // full slicker + collar + placket
      const rg = ctx.createLinearGradient(40, 340, 330, 460);
      rg.addColorStop(0, rgba(shade(coat.dark, -0.1), 1)); rg.addColorStop(0.38, rgba(coat.color, 1)); rg.addColorStop(0.74, rgba(coat.light, 0.94)); rg.addColorStop(1, rgba(coat.color, 1));
      ctx.fillStyle = rg;
      traceSmooth(ctx, [{ x: 12, y: 460 }, { x: 22, y: 392 }, { x: 70, y: 350 }, { x: 128, y: 332 }, { x: 164, y: 340 }, { x: 180, y: 368 }, { x: 198, y: 340 }, { x: 236, y: 332 }, { x: 294, y: 350 }, { x: 340, y: 394 }, { x: 350, y: 460 }], true, 8);
      ctx.fill();
      // high collar
      fillBlob(ctx, [{ x: 160, y: 322 }, { x: 200, y: 322 }, { x: 190, y: 362 }, { x: 180, y: 380 }, { x: 170, y: 362 }], rgba(shade(coat.dark, -0.24), 0.96), undefined, 6);
      fillBlob(ctx, [{ x: 122, y: 350 }, { x: 148, y: 326 }, { x: 174, y: 340 }, { x: 180, y: 384 }, { x: 168, y: 396 }, { x: 150, y: 372 }, { x: 126, y: 368 }], rgba(shade(coat.color, -0.1), 1), { color: 'rgba(8,7,6,0.92)', lw: 2.6 }, 8);
      fillBlob(ctx, [{ x: 238, y: 350 }, { x: 212, y: 326 }, { x: 188, y: 340 }, { x: 182, y: 384 }, { x: 194, y: 396 }, { x: 212, y: 372 }, { x: 234, y: 368 }], rgba(shade(coat.light, 0.16), 1), { color: 'rgba(8,7,6,0.92)', lw: 2.6 }, 8);
      // placket + buttons
      strokeOpen(ctx, [{ x: 182, y: 392 }, { x: 184, y: 426 }, { x: 186, y: 460 }], rgba(coat.dark, 0.96), 5.6);
      strokeOpen(ctx, [{ x: 188, y: 392 }, { x: 190, y: 426 }, { x: 192, y: 460 }], rgba(coat.light, 0.72), 2.2);
      for (let i = 0; i < 2; i++) {
        ctx.beginPath(); ctx.arc(184, 408 + i * 28, 5.4, 0, TAU); ctx.fillStyle = rgba(shade(coat.dark, 0.24), 1); ctx.fill();
        ctx.strokeStyle = 'rgba(8,7,6,0.9)'; ctx.lineWidth = 1.8; ctx.stroke();
        ctx.beginPath(); ctx.arc(182.4, 406 + i * 28, 1.7, 0, TAU); ctx.fillStyle = rgba(coat.light, 0.9); ctx.fill();
      }
      // glossy wet sheen
      strokeOpen(ctx, [{ x: 54, y: 382 }, { x: 86, y: 356 }, { x: 124, y: 342 }], 'rgba(255, 250, 234, 0.68)', 7.5);
      strokeOpen(ctx, [{ x: 58, y: 380 }, { x: 88, y: 356 }, { x: 122, y: 344 }], 'rgba(255, 252, 240, 0.82)', 2.8);
      strokeOpen(ctx, [{ x: 240, y: 342 }, { x: 280, y: 356 }, { x: 314, y: 384 }], 'rgba(255, 250, 234, 0.72)', 7);
      strokeOpen(ctx, [{ x: 244, y: 344 }, { x: 282, y: 358 }, { x: 312, y: 382 }], 'rgba(255, 252, 240, 0.86)', 2.8);
      strokeOpen(ctx, [{ x: 108, y: 400 }, { x: 122, y: 438 }, { x: 128, y: 460 }], 'rgba(255, 248, 228, 0.4)', 5);
      strokeOpen(ctx, [{ x: 250, y: 404 }, { x: 268, y: 440 }, { x: 272, y: 460 }], 'rgba(255, 248, 228, 0.44)', 5);
      // rain droplets
      for (let i = 0; i < 12; i++) {
        const x = rrange(rng, 28, 332), y = rrange(rng, 350, 452), r = rrange(rng, 1.6, 4);
        ctx.beginPath(); ctx.ellipse(x, y, r * 0.7, r * 1.3, 0.16, 0, TAU); ctx.fillStyle = `rgba(255, 252, 240, ${rrange(rng, 0.24, 0.56)})`; ctx.fill();
        ctx.beginPath(); ctx.ellipse(x - r * 0.24, y - r * 0.36, r * 0.24, r * 0.42, 0, 0, TAU); ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.fill();
      }
    } else if (coat.type === 'staff') {
      // navy/teal staff jacket with cream collar, zip, badge, lanyard
      const rg = ctx.createLinearGradient(30, 340, 330, 460);
      rg.addColorStop(0, rgba(shade(coat.dark, -0.12), 1)); rg.addColorStop(0.4, rgba(coat.color, 1)); rg.addColorStop(0.74, rgba(coat.light, 0.92)); rg.addColorStop(1, rgba(shade(coat.color, -0.1), 1));
      ctx.fillStyle = rg;
      traceSmooth(ctx, [{ x: 12, y: 460 }, { x: 22, y: 392 }, { x: 70, y: 350 }, { x: 128, y: 332 }, { x: 164, y: 340 }, { x: 180, y: 368 }, { x: 198, y: 340 }, { x: 236, y: 332 }, { x: 294, y: 350 }, { x: 340, y: 394 }, { x: 350, y: 460 }], true, 8);
      ctx.fill();
      // neck-hole shadow under the collar
      fillBlob(ctx, [{ x: 162, y: 322 }, { x: 198, y: 322 }, { x: 190, y: 360 }, { x: 180, y: 378 }, { x: 170, y: 360 }], rgba(shade(coat.dark, -0.2), 0.96), undefined, 6);
      // cream collar (wide, angled out)
      const cc = coat.trim ?? [208, 196, 166];
      fillBlob(ctx, [{ x: 104, y: 356 }, { x: 134, y: 322 }, { x: 170, y: 336 }, { x: 180, y: 376 }, { x: 164, y: 394 }, { x: 144, y: 370 }, { x: 108, y: 374 }], rgba(shade(cc, -0.08), 1), { color: 'rgba(8,8,8,0.82)', lw: 2.8 }, 8);
      fillBlob(ctx, [{ x: 256, y: 356 }, { x: 226, y: 322 }, { x: 190, y: 336 }, { x: 180, y: 376 }, { x: 196, y: 394 }, { x: 216, y: 370 }, { x: 252, y: 374 }], rgba(shade(cc, 0.1), 1), { color: 'rgba(8,8,8,0.82)', lw: 2.8 }, 8);
      strokeOpen(ctx, [{ x: 126, y: 348 }, { x: 146, y: 330 }, { x: 168, y: 340 }], rgba([255, 248, 228], 0.62), 2.8);
      strokeOpen(ctx, [{ x: 234, y: 348 }, { x: 214, y: 330 }, { x: 192, y: 340 }], rgba([255, 248, 228], 0.7), 2.8);
      // zip + shoulder seams
      strokeOpen(ctx, [{ x: 182, y: 394 }, { x: 184, y: 426 }, { x: 186, y: 460 }], rgba(coat.dark, 0.96), 3.4);
      strokeOpen(ctx, [{ x: 186, y: 394 }, { x: 188, y: 426 }, { x: 190, y: 460 }], rgba(coat.light, 0.8), 1.6);
      for (let i = 0; i < 5; i++) { ctx.fillStyle = 'rgba(190, 204, 204, 0.66)'; ctx.fillRect(183 + (i % 2) * 1.2, 400 + i * 11, 1.6, 3.4); }
      strokeOpen(ctx, [{ x: 100, y: 348 }, { x: 126, y: 362 }, { x: 140, y: 388 }], rgba(coat.light, 0.6), 3);
      strokeOpen(ctx, [{ x: 264, y: 346 }, { x: 238, y: 362 }, { x: 226, y: 388 }], rgba(coat.light, 0.72), 3);
      // lanyard + ID badge
      strokeOpen(ctx, [{ x: 148, y: 342 }, { x: 166, y: 388 }, { x: 194, y: 420 }], rgba(look.accent, 0.96), 4.6);
      strokeOpen(ctx, [{ x: 148, y: 342 }, { x: 166, y: 388 }, { x: 194, y: 420 }], 'rgba(255, 226, 154, 0.72)', 1.6);
      ctx.save(); ctx.translate(208, 418); ctx.rotate(0.08);
      rrectPath(ctx, -28, -19, 56, 38, 4); ctx.fillStyle = 'rgba(228, 220, 198, 0.98)'; ctx.fill(); ctx.strokeStyle = 'rgba(10,9,8,0.92)'; ctx.lineWidth = 2.4; ctx.stroke();
      rrectPath(ctx, -24, -15, 48, 12, 2); ctx.fillStyle = rgba(coat.color, 1); ctx.fill();
      ctx.fillStyle = rgba(look.accent, 1); ctx.fillRect(-20, -12, 16, 6);
      ctx.fillStyle = 'rgba(70, 68, 62, 0.9)'; ctx.fillRect(-20, 2, 38, 2.4); ctx.fillRect(-20, 8, 28, 2.4);
      ctx.restore();
      // rim + glossy sheen
      strokeOpen(ctx, [{ x: 50, y: 384 }, { x: 84, y: 356 }, { x: 124, y: 342 }], 'rgba(255, 248, 230, 0.5)', 6);
      strokeOpen(ctx, [{ x: 242, y: 342 }, { x: 282, y: 358 }, { x: 316, y: 388 }], 'rgba(255, 248, 230, 0.62)', 6.4);
      strokeOpen(ctx, [{ x: 246, y: 344 }, { x: 284, y: 360 }, { x: 314, y: 386 }], 'rgba(255, 252, 240, 0.76)', 2.4);
    } else {
      // workwear: canvas jacket + bib + oil stains + collar
      const rg = ctx.createLinearGradient(30, 340, 330, 460);
      rg.addColorStop(0, rgba(shade(coat.dark, -0.12), 1)); rg.addColorStop(0.4, rgba(coat.color, 1)); rg.addColorStop(0.76, rgba(coat.light, 0.94)); rg.addColorStop(1, rgba(shade(coat.dark, 0.06), 1));
      ctx.fillStyle = rg;
      traceSmooth(ctx, [{ x: 12, y: 460 }, { x: 22, y: 392 }, { x: 70, y: 346 }, { x: 128, y: 330 }, { x: 164, y: 340 }, { x: 180, y: 366 }, { x: 198, y: 340 }, { x: 236, y: 330 }, { x: 294, y: 346 }, { x: 340, y: 394 }, { x: 350, y: 460 }], true, 8);
      ctx.fill();
      // turned-down collar
      fillBlob(ctx, [{ x: 160, y: 322 }, { x: 200, y: 322 }, { x: 190, y: 362 }, { x: 180, y: 380 }, { x: 170, y: 362 }], rgba(shade(coat.dark, -0.24), 0.96), undefined, 6);
      fillBlob(ctx, [{ x: 118, y: 358 }, { x: 146, y: 328 }, { x: 172, y: 342 }, { x: 180, y: 382 }, { x: 164, y: 394 }, { x: 148, y: 370 }, { x: 120, y: 372 }], rgba(shade(coat.color, -0.16), 1), { color: 'rgba(8,7,6,0.92)', lw: 2.8 }, 8);
      fillBlob(ctx, [{ x: 242, y: 358 }, { x: 214, y: 328 }, { x: 188, y: 342 }, { x: 182, y: 382 }, { x: 198, y: 394 }, { x: 214, y: 370 }, { x: 240, y: 372 }], rgba(shade(coat.light, 0.12), 1), { color: 'rgba(8,7,6,0.92)', lw: 2.8 }, 8);
      // placket + brass snaps
      strokeOpen(ctx, [{ x: 182, y: 390 }, { x: 184, y: 426 }, { x: 186, y: 460 }], rgba(coat.dark, 0.96), 5.2);
      strokeOpen(ctx, [{ x: 188, y: 390 }, { x: 190, y: 426 }, { x: 192, y: 460 }], rgba(coat.light, 0.72), 2);
      for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(185, 402 + i * 22, 4.4, 0, TAU); ctx.fillStyle = rgba(coat.trim ?? look.accent, 1); ctx.fill(); ctx.strokeStyle = 'rgba(20,14,8,0.9)'; ctx.lineWidth = 1.6; ctx.stroke(); }
      // bib pocket & shoulder straps
      strokeOpen(ctx, [{ x: 104, y: 348 }, { x: 128, y: 366 }, { x: 138, y: 408 }, { x: 142, y: 452 }], rgba(coat.trim ?? look.accent, 0.84), 7);
      strokeOpen(ctx, [{ x: 104, y: 348 }, { x: 128, y: 366 }, { x: 138, y: 408 }, { x: 142, y: 452 }], 'rgba(255, 226, 160, 0.5)', 2.2);
      // oil / grease stains
      for (const [x, y, r, a] of [[74, 396, 34, 0.58], [256, 416, 40, 0.5], [306, 386, 24, 0.46], [122, 438, 26, 0.44], [208, 448, 30, 0.38]] as Array<[number, number, number, number]>) {
        const g = ctx.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStop(0, `rgba(22, 18, 12, ${a})`); g.addColorStop(0.6, `rgba(28, 22, 14, ${a * 0.62})`); g.addColorStop(1, 'rgba(28, 22, 14, 0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
      }
      // wet sheen & rim
      strokeOpen(ctx, [{ x: 44, y: 388 }, { x: 78, y: 358 }, { x: 118, y: 340 }], 'rgba(255, 246, 224, 0.46)', 6.4);
      strokeOpen(ctx, [{ x: 244, y: 340 }, { x: 286, y: 356 }, { x: 320, y: 388 }], 'rgba(255, 246, 224, 0.6)', 6.8);
      strokeOpen(ctx, [{ x: 248, y: 342 }, { x: 286, y: 358 }, { x: 318, y: 386 }], 'rgba(255, 252, 240, 0.74)', 2.4);
    }
  }
  // medbag strap / bandolier across chest (heroes)
  if (look.medBag) {
    strokeOpen(ctx, [{ x: 296, y: 348 }, { x: 236, y: 388 }, { x: 128, y: 460 }], 'rgba(86, 58, 32, 0.98)', 13);
    strokeOpen(ctx, [{ x: 296, y: 348 }, { x: 236, y: 388 }, { x: 128, y: 460 }], 'rgba(186, 140, 86, 0.72)', 3.2);
    strokeOpen(ctx, [{ x: 288, y: 352 }, { x: 230, y: 392 }, { x: 132, y: 456 }], 'rgba(44, 28, 14, 0.72)', 1.8);
  }
  if (look.bandolier) {
    strokeOpen(ctx, [{ x: 62, y: 350 }, { x: 132, y: 392 }, { x: 246, y: 460 }], 'rgba(82, 54, 28, 0.98)', 22);
    strokeOpen(ctx, [{ x: 62, y: 350 }, { x: 132, y: 392 }, { x: 246, y: 460 }], 'rgba(176, 130, 76, 0.78)', 5);
    strokeOpen(ctx, [{ x: 62, y: 350 }, { x: 132, y: 392 }, { x: 246, y: 460 }], 'rgba(40, 26, 14, 0.7)', 2);
    for (let i = 0; i < 7; i++) {
      const t = 0.12 + i * 0.12;
      const x = lerp(62, 246, t) * 1 + 0, y = lerp(350, 460, t * t * 0.9 + t * 0.1) + 2;
      ctx.save(); ctx.translate(x + 6, y - 2); ctx.rotate(0.78);
      rrectPath(ctx, -5.6, -14, 11.2, 26, 3); ctx.fillStyle = 'rgb(202, 160, 70)'; ctx.fill(); ctx.strokeStyle = 'rgba(28, 20, 10, 0.94)'; ctx.lineWidth = 2; ctx.stroke();
      rrectPath(ctx, -3.6, 3, 7.2, 9, 2); ctx.fillStyle = 'rgb(150, 48, 36)'; ctx.fill();
      ctx.fillStyle = 'rgba(255, 232, 160, 0.74)'; ctx.fillRect(-3.4, -11, 2.4, 11);
      ctx.restore();
    }
  }
  ctx.restore();
  ctx.strokeStyle = 'rgba(8, 7, 6, 0.94)'; ctx.lineWidth = 3; ctx.stroke(shoulderPath);

  // ================= hair behind head =================
  if (look.hairStyle === 'ponytail') {
    // high ponytail sweeping down the left side
    fillBlob(ctx, [{ x: 128, y: 118 }, { x: 106, y: 106 }, { x: 82, y: 114 }, { x: 64, y: 140 }, { x: 56, y: 178 }, { x: 58, y: 218 }, { x: 68, y: 248 }, { x: 84, y: 256 }, { x: 94, y: 236 }, { x: 96, y: 204 }, { x: 106, y: 172 }, { x: 122, y: 148 }, { x: 138, y: 136 }], rgba(look.hair, 0.98), { color: 'rgba(8,7,6,0.94)', lw: 2.8 }, 8);
    for (let i = 0; i < 18; i++) {
      const t = i / 17;
      strokeOpen(ctx, [{ x: 120 - t * 28, y: 120 + t * 10 }, { x: 94 - t * 40, y: 150 + t * 28 }, { x: 64 + t * 8, y: 208 + t * 34 }], rgba(i % 3 === 0 ? look.hairLight : shade(look.hair, -0.32), 0.58), rrange(rng, 1.6, 3.4));
    }
    strokeOpen(ctx, [{ x: 116, y: 122 }, { x: 84, y: 148 }, { x: 64, y: 196 }, { x: 62, y: 228 }], rgba(look.hairLight, 0.72), 4.2);
    strokeOpen(ctx, [{ x: 76, y: 126 }, { x: 62, y: 162 }], 'rgba(140, 196, 198, 0.46)', 4);
  } else if (look.hairStyle === 'bob') {
    fillBlob(ctx, [{ x: 122, y: 112 }, { x: 108, y: 140 }, { x: 100, y: 186 }, { x: 98, y: 236 }, { x: 108, y: 268 }, { x: 128, y: 280 }, { x: 140, y: 250 }, { x: 132, y: 210 }, { x: 130, y: 160 }, { x: 138, y: 120 }], rgba(look.hair, 0.98), { color: 'rgba(8,7,6,0.94)', lw: 2.6 }, 8);
    fillBlob(ctx, [{ x: 238, y: 112 }, { x: 252, y: 140 }, { x: 260, y: 186 }, { x: 262, y: 236 }, { x: 252, y: 268 }, { x: 232, y: 280 }, { x: 220, y: 250 }, { x: 228, y: 210 }, { x: 230, y: 160 }, { x: 222, y: 120 }], rgba(look.hair, 0.98), { color: 'rgba(8,7,6,0.94)', lw: 2.6 }, 8);
  } else if (look.hairStyle === 'tied') {
    // low bun / tail at back-left
    fillBlob(ctx, [{ x: 124, y: 180 }, { x: 108, y: 204 }, { x: 100, y: 238 }, { x: 108, y: 270 }, { x: 126, y: 282 }, { x: 142, y: 262 }, { x: 140, y: 222 }, { x: 136, y: 194 }], rgba(look.hair, 0.98), { color: 'rgba(8,7,6,0.94)', lw: 2.8 }, 8);
    for (let i = 0; i < 10; i++) {
      const t = i / 9;
      strokeOpen(ctx, [{ x: 126 - t * 12, y: 192 + t * 10 }, { x: 112 - t * 4, y: 228 + t * 22 }, { x: 118 + t * 10, y: 262 + t * 12 }], rgba(i % 3 === 0 ? look.hairLight : shade(look.hair, -0.26), 0.6), rrange(rng, 1.8, 3.2));
    }
  } else if (look.hairStyle === 'curly') {
    const cr = mulberry32(4242);
    for (let i = 0; i < 34; i++) {
      const a = lerp(-3.02, -0.12, i / 33) + rrange(cr, -0.05, 0.05);
      const rr = rrange(cr, 58, 78);
      const x = 180 + Math.cos(a) * rr, y = 162 + Math.sin(a) * rrange(cr, 62, 82);
      const r = rrange(cr, 10, 19);
      ctx.beginPath(); ctx.arc(x, y, r, 0, TAU);
      const g = ctx.createRadialGradient(x - r * 0.36, y - r * 0.4, 1, x, y, r * 1.1);
      g.addColorStop(0, rgba(look.hairLight, 0.94)); g.addColorStop(0.42, rgba(look.hair, 1)); g.addColorStop(1, rgba(shade(look.hair, -0.44), 1));
      ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = 'rgba(8,7,6,0.92)'; ctx.lineWidth = 2.2; ctx.stroke();
      strokeOpen(ctx, [{ x: x - r * 0.44, y: y - r * 0.34 }, { x: x - r * 0.05, y: y - r * 0.62 }], 'rgba(255, 228, 190, 0.28)', 2);
    }
  }

  // ================= ears =================
  for (const sx of [-1, 1]) {
    const ex = cx + sx * 64 * fw;
    const eg = ctx.createLinearGradient(ex - 12, 168, ex + 12, 204);
    eg.addColorStop(0, rgba(skinL, 1)); eg.addColorStop(0.5, rgba(skin, 1)); eg.addColorStop(1, rgba(skinD, 1));
    ctx.beginPath(); ctx.ellipse(ex, 184, 10.5, 19, sx * 0.14, 0, TAU);
    ctx.fillStyle = eg; ctx.fill(); ctx.strokeStyle = 'rgba(20,13,9,0.88)'; ctx.lineWidth = 2.2; ctx.stroke();
    ctx.beginPath(); ctx.ellipse(ex + sx * 1.4, 185, 5.4, 11.4, sx * 0.14, 0, TAU); ctx.fillStyle = rgba(skinD, 0.7); ctx.fill();
    ctx.beginPath(); ctx.ellipse(ex - sx * 2, 175, 3, 6.6, sx * 0.3, 0, TAU); ctx.fillStyle = rgba(skinL, 0.5); ctx.fill();
  }

  // ================= face =================
  const faceCtrl: Pt[] = [
    { x: 180, y: 96 }, { x: 180 + 40 * fw, y: 102 }, { x: 180 + 58 * fw, y: 122 }, { x: 180 + 65 * fw, y: 160 },
    { x: 180 + 62 * fw, y: 198 }, { x: 180 + 56 * fw * jw, y: 226 }, { x: 180 + 41 * fw * jw, y: chinY - 22 },
    { x: 180 + 19 * fw * jw, y: chinY - 8 }, { x: 180 + 2 * fw, y: chinY }, { x: 180 - 19 * fw * jw, y: chinY - 7 },
    { x: 180 - 41 * fw * jw, y: chinY - 20 }, { x: 180 - 56 * fw * jw, y: 228 }, { x: 180 - 62 * fw, y: 198 },
    { x: 180 - 65 * fw, y: 160 }, { x: 180 - 58 * fw, y: 122 }, { x: 180 - 40 * fw, y: 102 },
  ];
  const facePath = pathFromSmooth(faceCtrl, true, 9);
  const fg = ctx.createLinearGradient(180 + 68 * fw, 106, 180 - 60 * fw, chinY + 6);
  fg.addColorStop(0, rgba(skinL, 1)); fg.addColorStop(0.34, rgba(skin, 1)); fg.addColorStop(0.72, rgba(shade(skin, -0.16), 1)); fg.addColorStop(1, rgba(skinD, 1));
  ctx.fillStyle = fg; ctx.fill(facePath);
  ctx.save(); ctx.clip(facePath);

  // --- broad face shading ---
  // shadow side (left)
  let sg = ctx.createLinearGradient(180 - 70 * fw, 150, 180 + 8 * fw, 160);
  sg.addColorStop(0, rgba([38, 22, 16], 0.66)); sg.addColorStop(0.52, rgba([50, 30, 20], 0.3)); sg.addColorStop(1, 'rgba(50, 30, 20, 0)');
  ctx.fillStyle = sg; ctx.fillRect(90, 80, 190, 220);
  // warm key on the right side
  sg = ctx.createLinearGradient(180 + 66 * fw, 130, 180 + 6 * fw, 190);
  sg.addColorStop(0, rgba([255, 224, 178], 0.42)); sg.addColorStop(0.55, rgba([255, 214, 164], 0.12)); sg.addColorStop(1, 'rgba(255, 214, 164, 0)');
  ctx.fillStyle = sg; ctx.fillRect(170, 80, 120, 220);
  // forehead shadow from hair/hat
  sg = ctx.createLinearGradient(0, 100, 0, 170);
  sg.addColorStop(0, 'rgba(30, 18, 12, 0.56)'); sg.addColorStop(0.55, 'rgba(30, 18, 12, 0.16)'); sg.addColorStop(1, 'rgba(30, 18, 12, 0)');
  ctx.fillStyle = sg; ctx.fillRect(100, 92, 170, 92);
  // cheek hollows / temples
  for (const [x, y, rx, ry, a] of [[180 - 46 * fw, 214, 22, 28, 0.34], [180 + 46 * fw, 216, 20, 26, 0.24], [180 - 50 * fw, 146, 16, 22, 0.28], [180 + 48 * fw, 146, 14, 20, 0.2]] as Array<[number, number, number, number, number]>) {
    const g = ctx.createRadialGradient(x, y, 2, x, y, Math.max(rx, ry));
    g.addColorStop(0, `rgba(58, 32, 22, ${a})`); g.addColorStop(1, 'rgba(58, 32, 22, 0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, TAU); ctx.fill();
  }
  // warm cheekbone / forehead / chin highlights
  for (const [x, y, rx, ry, a] of [[180 + 34 * fw, 130, 26, 15, 0.4], [180 + 42 * fw, 198, 20, 13, 0.48], [180 + 4, 254, 20, 11, 0.3], [180 - 38 * fw, 196, 15, 11, 0.2], [180 + 2, 122, 26, 11, 0.24]] as Array<[number, number, number, number, number]>) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, Math.max(rx, ry) * 1.4);
    g.addColorStop(0, `rgba(255, 232, 196, ${a})`); g.addColorStop(0.6, `rgba(255, 224, 182, ${a * 0.4})`); g.addColorStop(1, 'rgba(255, 224, 182, 0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(x, y, rx * 1.4, ry * 1.4, 0, 0, TAU); ctx.fill();
  }
  // weathered flush (cheeks / nose)
  for (const [x, y, rx, ry, a] of [[180 - 38 * fw, 202, 22, 13, 0.2], [180 + 38 * fw, 202, 22, 13, 0.22], [180, 212, 16, 12, 0.2]] as Array<[number, number, number, number, number]>) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, rx);
    g.addColorStop(0, `rgba(190, 82, 58, ${a})`); g.addColorStop(1, 'rgba(190, 82, 58, 0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, TAU); ctx.fill();
  }
  // age wrinkles (forehead)
  const age = look.age;
  const eyeLx = eyeL, eyeRx = eyeR;
  if (age > 0.3) {
    for (let i = 0; i < 3; i++) {
      const y = 124 + i * 9;
      strokeOpen(ctx, [{ x: 180 - 34 * fw + i * 3, y: y + 3 }, { x: 180 - 6, y: y - 2 }, { x: 180 + 16, y: y - 1 }, { x: 180 + 38 * fw - i * 2, y: y + 4 }], `rgba(70, 40, 28, ${0.24 + age * 0.24})`, 2 + age);
      strokeOpen(ctx, [{ x: 180 - 30 * fw + i * 3, y: y + 5 }, { x: 180 - 6, y: y + 0.6 }, { x: 180 + 24, y: y + 2 }], 'rgba(255, 226, 188, 0.16)', 1.6);
    }
  }
  // glabella furrow
  if (cfg.brow < -0.2) {
    strokeOpen(ctx, [{ x: 176, y: 141 }, { x: 175, y: 152 }], 'rgba(64, 36, 24, 0.5)', 2.4);
    strokeOpen(ctx, [{ x: 185, y: 141 }, { x: 186, y: 152 }], 'rgba(64, 36, 24, 0.42)', 2.2);
  }
  // --- eye sockets ---
  for (const ex of [eyeLx, eyeRx]) {
    const g = ctx.createRadialGradient(ex, eyeY - 1, 4, ex, eyeY, 34);
    g.addColorStop(0, 'rgba(38, 22, 14, 0.66)'); g.addColorStop(0.62, 'rgba(46, 26, 16, 0.36)'); g.addColorStop(1, 'rgba(46, 26, 16, 0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(ex, eyeY, 34, 24, 0, 0, TAU); ctx.fill();
    // under-eye bag
    strokeOpen(ctx, [{ x: ex - 22, y: eyeY + 14 }, { x: ex - 4, y: eyeY + 19 }, { x: ex + 18, y: eyeY + 14 }], `rgba(78, 46, 32, ${0.3 + age * 0.24})`, 3);
    strokeOpen(ctx, [{ x: ex - 18, y: eyeY + 18 }, { x: ex, y: eyeY + 22 }, { x: ex + 16, y: eyeY + 18 }], 'rgba(255, 228, 194, 0.18)', 2);
  }

  // --- eyes or sunglasses ---
  if (cfg.glasses === 'sun') {
    // dark aviator lenses over the eye area
    for (const [ex, rx, ry] of [[eyeLx + 2, 27, 20], [eyeRx - 2, 27, 20]] as Array<[number, number, number]>) {
      // frame shadow
      ctx.beginPath(); ctx.ellipse(ex, eyeY + 2, rx + 5, ry + 5, 0.04, 0, TAU); ctx.fillStyle = 'rgba(10, 8, 6, 0.5)'; ctx.fill();
      ctx.beginPath(); ctx.ellipse(ex, eyeY, rx, ry, 0.04, 0, TAU);
      const lg = ctx.createLinearGradient(ex - rx, eyeY - ry, ex + rx, eyeY + ry);
      lg.addColorStop(0, 'rgb(26, 28, 30)'); lg.addColorStop(0.42, 'rgb(58, 62, 66)'); lg.addColorStop(0.62, 'rgb(34, 38, 42)'); lg.addColorStop(1, 'rgb(12, 13, 14)');
      ctx.fillStyle = lg; ctx.fill();
      ctx.strokeStyle = 'rgba(194, 164, 104, 0.96)'; ctx.lineWidth = 3.2; ctx.stroke();
      // reflection streaks
      ctx.save(); ctx.beginPath(); ctx.ellipse(ex, eyeY, rx - 2, ry - 2, 0.04, 0, TAU); ctx.clip();
      const rg = ctx.createLinearGradient(ex - rx, eyeY - ry, ex + rx * 0.6, eyeY + ry);
      rg.addColorStop(0, 'rgba(244, 190, 110, 0.42)'); rg.addColorStop(0.35, 'rgba(244, 190, 110, 0.06)'); rg.addColorStop(0.62, 'rgba(140, 190, 200, 0.16)'); rg.addColorStop(1, 'rgba(140, 190, 200, 0)');
      ctx.fillStyle = rg; ctx.fillRect(ex - rx, eyeY - ry, rx * 2, ry * 2);
      strokeOpen(ctx, [{ x: ex - rx * 0.7, y: eyeY - ry * 0.46 }, { x: ex - rx * 0.1, y: eyeY - ry * 0.64 }], 'rgba(255, 236, 198, 0.56)', 3.4);
      ctx.restore();
      // rim highlight
      strokeOpen(ctx, [{ x: ex - rx * 0.86, y: eyeY - ry * 0.5 }, { x: ex - rx * 0.34, y: eyeY - ry * 0.88 }, { x: ex + rx * 0.2, y: eyeY - ry * 0.92 }], 'rgba(255, 248, 226, 0.68)', 2.4);
    }
    // bridge + temples
    strokeOpen(ctx, [{ x: eyeLx + 27, y: eyeY - 6 }, { x: 180, y: eyeY - 12 }, { x: eyeRx - 27, y: eyeY - 6 }], 'rgba(200, 170, 110, 0.96)', 4);
    strokeOpen(ctx, [{ x: eyeLx - 25, y: eyeY - 8 }, { x: 118, y: eyeY - 10 }], 'rgba(170, 142, 90, 0.94)', 4);
    strokeOpen(ctx, [{ x: eyeRx + 25, y: eyeY - 8 }, { x: 240, y: eyeY - 10 }], 'rgba(214, 184, 124, 0.96)', 4);
  } else {
    // eyes
    for (const [ex, side] of [[eyeLx, -1], [eyeRx, 1]] as Array<[number, number]>) {
      const ew = 13.0, eh = 5.7;
      // sclera almond
      const eyePath = new Path2D();
      eyePath.moveTo(ex - ew, eyeY + 1.6);
      eyePath.quadraticCurveTo(ex - ew * 0.5, eyeY - eh - 1, ex + ew * 0.34, eyeY - eh + 0.6);
      eyePath.quadraticCurveTo(ex + ew * 0.86, eyeY - eh + 1.8, ex + ew, eyeY + 0.6);
      eyePath.quadraticCurveTo(ex + ew * 0.56, eyeY + eh + 0.8, ex - ew * 0.1, eyeY + eh + 0.2);
      eyePath.quadraticCurveTo(ex - ew * 0.68, eyeY + eh - 0.4, ex - ew, eyeY + 1.6);
      ctx.save();
      ctx.fillStyle = 'rgb(208, 196, 176)'; ctx.fill(eyePath);
      ctx.clip(eyePath);
      // sclera shading
      const scl = ctx.createLinearGradient(ex, eyeY - eh, ex, eyeY + eh);
      scl.addColorStop(0, 'rgba(42, 26, 18, 0.82)'); scl.addColorStop(0.55, 'rgba(42, 26, 18, 0.16)'); scl.addColorStop(1, 'rgba(42, 26, 18, 0.34)');
      ctx.fillStyle = scl; ctx.fillRect(ex - ew, eyeY - eh - 2, ew * 2, eh * 2 + 4);
      // iris
      const ix = ex + 1.6, iy = eyeY - 0.8;
      const ir = 7.0;
      const ig = ctx.createRadialGradient(ix + 2, iy - 2, 1, ix, iy, ir * 1.1);
      ig.addColorStop(0, rgba(shade(cfg.eyeColor, 0.56), 1)); ig.addColorStop(0.45, rgba(cfg.eyeColor, 1)); ig.addColorStop(0.82, rgba(shade(cfg.eyeColor, -0.32), 1)); ig.addColorStop(1, rgba(shade(cfg.eyeColor, -0.68), 1));
      ctx.fillStyle = ig; ctx.beginPath(); ctx.arc(ix, iy, ir, 0, TAU); ctx.fill();
      // striations
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * TAU + 0.3;
        ctx.beginPath(); ctx.moveTo(ix + Math.cos(a) * 3, iy + Math.sin(a) * 3); ctx.lineTo(ix + Math.cos(a) * (5.8 + (i % 3)), iy + Math.sin(a) * (5.8 + (i % 3)));
        ctx.strokeStyle = rgba(shade(cfg.eyeColor, i % 2 ? -0.45 : 0.5), 0.44); ctx.lineWidth = 0.9; ctx.stroke();
      }
      // limbal ring
      ctx.beginPath(); ctx.arc(ix, iy, ir - 0.6, 0, TAU); ctx.strokeStyle = 'rgba(22, 14, 10, 0.74)'; ctx.lineWidth = 2; ctx.stroke();
      // pupil
      ctx.beginPath(); ctx.arc(ix, iy, 2.9, 0, TAU); ctx.fillStyle = 'rgba(8, 7, 7, 0.98)'; ctx.fill();
      // catchlights
      ctx.beginPath(); ctx.ellipse(ix - 2.2, iy - 2.6, 2.3, 1.8, -0.5, 0, TAU); ctx.fillStyle = 'rgba(255, 252, 242, 0.96)'; ctx.fill();
      ctx.beginPath(); ctx.arc(ix + 2.4, iy + 2.4, 0.9, 0, TAU); ctx.fillStyle = 'rgba(255, 238, 206, 0.74)'; ctx.fill();
      ctx.restore();
      // upper lid + lashes
      ctx.beginPath(); ctx.moveTo(ex - ew - 1, eyeY + 1.8); ctx.quadraticCurveTo(ex - ew * 0.5, eyeY - eh - 2.6, ex + ew * 0.34, eyeY - eh - 0.8); ctx.quadraticCurveTo(ex + ew * 0.88, eyeY - eh, ex + ew + 1.6, eyeY + 0.4);
      ctx.strokeStyle = 'rgba(18, 11, 8, 0.98)'; ctx.lineWidth = 4.6; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(ex - ew * 0.6, eyeY - eh - 1.2); ctx.quadraticCurveTo(ex, eyeY - eh - 6.4, ex + ew * 0.86, eyeY - eh - 1.6);
      ctx.strokeStyle = rgba(skinD, 0.78); ctx.lineWidth = 2.8; ctx.stroke();
      // lower lid
      ctx.beginPath(); ctx.moveTo(ex - ew * 0.84, eyeY + 3.2); ctx.quadraticCurveTo(ex, eyeY + eh + 2.8, ex + ew * 0.9, eyeY + 2.2);
      ctx.strokeStyle = 'rgba(36, 22, 15, 0.72)'; ctx.lineWidth = 1.8; ctx.stroke();
      strokeOpen(ctx, [{ x: ex - ew * 0.6, y: eyeY + eh + 3.6 }, { x: ex + 2, y: eyeY + eh + 5.4 }], rgba(skinL, 0.44), 2);
    }
    // eyelid shadow crease above both eyes
    for (const ex of [eyeLx, eyeRx]) {
      strokeOpen(ctx, [{ x: ex - 18, y: eyeY - 13 }, { x: ex - 2, y: eyeY - 17 }, { x: ex + 16, y: eyeY - 12 }], rgba(skinD, 0.56), 2.8);
    }
    // crow's feet
    if (age > 0.35) {
      for (const ex of [eyeLx - 22, eyeRx + 22]) {
        const dir = ex < 180 ? -1 : 1;
        for (let i = 0; i < 3; i++) {
          strokeOpen(ctx, [{ x: ex, y: eyeY + 1 + i * 3 }, { x: ex + dir * (8 + i * 2), y: eyeY - 2 + i * 5 }], `rgba(70, 42, 28, ${0.32 + age * 0.24})`, 1.8);
        }
      }
    }
  }

  // --- eyebrows ---
  const browCol = look.hair;
  const browY = 150 + cfg.brow * 2;
  for (const [ex, side] of [[eyeLx, -1], [eyeRx, 1]] as Array<[number, number]>) {
    const inner = { x: ex - side * 23, y: browY + 4 + cfg.brow * 3.6 };
    const mid = { x: ex - side * 2, y: browY - 4 - cfg.brow * 2 };
    const outer = { x: ex + side * 27, y: browY + 3 - cfg.brow * 1.4 };
    const thick = look.id === 'muldoon' || look.id === 'ahai' || look.id === 'zhou' ? 1.36 : look.id === 'sattler' || look.id === 'xiaoman' || look.id === 'linlan' ? 0.98 : 1.08;
    for (let layer = 0; layer < 3; layer++) {
      ctx.beginPath();
      ctx.moveTo(inner.x, inner.y + layer * 1.2);
      ctx.quadraticCurveTo(mid.x, mid.y - 4 + layer * 1.6, outer.x, outer.y + layer * 1.1);
      ctx.strokeStyle = rgba(layer === 0 ? shade(browCol, -0.44) : layer === 1 ? shade(browCol, -0.1) : mixc(browCol, look.hairLight, 0.44), 0.94 - layer * 0.12);
      ctx.lineWidth = (6.6 - layer * 1.2) * thick;
      ctx.stroke();
    }
    // individual brow hairs
    for (let i = 0; i < 16; i++) {
      const t = i / 15;
      const bx = lerp(inner.x, outer.x, t), by = lerp(inner.y, outer.y, t) - Math.sin(t * PI) * 4 + rrange(rng, -2, 2);
      ctx.beginPath(); ctx.moveTo(bx, by + 2); ctx.lineTo(bx + side * rrange(rng, 3, 7), by - rrange(rng, 2.6, 5.4));
      ctx.strokeStyle = rgba(i % 3 === 0 ? mixc(browCol, look.hairLight, 0.6) : shade(browCol, -0.2), 0.76); ctx.lineWidth = 1.4; ctx.stroke();
    }
  }

  // --- nose ---
  const noseTipY = 209;
  // bridge shadow (left side) + highlight (right)
  strokeOpen(ctx, [{ x: 174 - 2 * nw, y: 162 }, { x: 169 - 3 * nw, y: 184 }, { x: 167 - 4 * nw, y: 199 }], rgba(skinD, 0.58), 7.4);
  strokeOpen(ctx, [{ x: 184, y: 160 }, { x: 187, y: 183 }, { x: 188, y: 198 }], rgba([255, 234, 200], 0.58), 5.6);
  strokeOpen(ctx, [{ x: 186, y: 164 }, { x: 190, y: 185 }, { x: 190, y: 199 }], rgba([255, 246, 224], 0.64), 1.9);
  // nose tip + ball
  const tg = ctx.createRadialGradient(185, noseTipY - 6, 1, 181, noseTipY - 2, 18);
  tg.addColorStop(0, rgba([255, 230, 198], 0.78)); tg.addColorStop(0.5, rgba(shade(skin, 0.16), 0.6)); tg.addColorStop(1, rgba(skin, 0));
  ctx.fillStyle = tg; ctx.beginPath(); ctx.ellipse(182, noseTipY - 2, 20, 16, 0, 0, TAU); ctx.fill();
  // under-nose shadow
  const ngS = ctx.createLinearGradient(0, noseTipY - 2, 0, noseTipY + 14);
  ngS.addColorStop(0, rgba([48, 26, 16], 0.56)); ngS.addColorStop(1, 'rgba(48, 26, 16, 0)');
  ctx.fillStyle = ngS; ctx.beginPath(); ctx.ellipse(181, noseTipY + 2, 22, 9, 0, 0, TAU); ctx.fill();
  // nostrils
  for (const sx of [-1, 1]) {
    const nx = 181 + sx * 10.5 * nw, ny = noseTipY + 5.4;
    ctx.beginPath(); ctx.ellipse(nx, ny, 5.2 * nw, 2.9, sx * 0.4, 0, TAU); ctx.fillStyle = 'rgba(38, 18, 13, 0.88)'; ctx.fill();
    ctx.beginPath(); ctx.ellipse(nx - sx * 1.2, ny - 2.2, 3.6 * nw, 1.5, sx * 0.4, 0, TAU); ctx.fillStyle = rgba(skinL, 0.46); ctx.fill();
  }
  // alar wings
  for (const sx of [-1, 1]) {
    const ax = 181 + sx * 15 * nw;
    strokeOpen(ctx, [{ x: ax, y: noseTipY - 10 }, { x: ax + sx * 4, y: noseTipY - 2 }, { x: ax + sx * 1.2, y: noseTipY + 6 }], rgba(skinD, 0.62), 3.2);
    strokeOpen(ctx, [{ x: ax + sx * 1.2, y: noseTipY - 8 }, { x: ax + sx * 4.6, y: noseTipY - 1 }], rgba(skinL, 0.46), 2);
  }
  // nose bridge side contour
  strokeOpen(ctx, [{ x: 171 - 2 * nw, y: 168 }, { x: 167 - 3 * nw, y: 196 }, { x: 167 - 2 * nw, y: 210 }], rgba([56, 32, 20], 0.44), 3);

  // deeper modelling: under-cheekbone and jawline shadow, warm cheek glow
  for (const sx of [-1, 1]) {
    const g = ctx.createRadialGradient(180 + sx * 46 * fw, 226, 3, 180 + sx * 46 * fw, 226, 34);
    g.addColorStop(0, `rgba(52, 30, 20, ${sx < 0 ? 0.42 : 0.3})`); g.addColorStop(1, 'rgba(52, 30, 20, 0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(180 + sx * 46 * fw, 226, 34, 28, sx * 0.3, 0, TAU); ctx.fill();
    const g2 = ctx.createRadialGradient(180 + sx * 44 * fw, 190, 2, 180 + sx * 44 * fw, 190, 26);
    g2.addColorStop(0, `rgba(186, 84, 58, ${sx > 0 ? 0.26 : 0.18})`); g2.addColorStop(1, 'rgba(186, 84, 58, 0)');
    ctx.fillStyle = g2; ctx.beginPath(); ctx.ellipse(180 + sx * 44 * fw, 190, 26, 18, 0, 0, TAU); ctx.fill();
  }
  // jaw shadow toward the neck
  {
    const jg = ctx.createLinearGradient(0, chinY - 26, 0, chinY + 4);
    jg.addColorStop(0, 'rgba(40, 22, 14, 0)'); jg.addColorStop(1, 'rgba(40, 22, 14, 0.5)');
    ctx.fillStyle = jg; ctx.fillRect(110, chinY - 28, 140, 34);
  }
  // --- nasolabial folds ---
  for (const sx of [-1, 1]) {
    strokeOpen(ctx, [{ x: 181 + sx * 21 * nw, y: 214 }, { x: 181 + sx * 26 * nw, y: 230 }, { x: 181 + sx * 24 * nw, y: 247 }], `rgba(72, 42, 28, ${0.36 + age * 0.24})`, 3.4);
    strokeOpen(ctx, [{ x: 181 + sx * 23.4 * nw, y: 218 }, { x: 181 + sx * 28 * nw, y: 232 }], 'rgba(255, 230, 196, 0.24)', 2);
    // cheek fold highlight
    strokeOpen(ctx, [{ x: 181 + sx * 35 * fw, y: 228 }, { x: 181 + sx * 41 * fw, y: 244 }], 'rgba(255, 226, 190, 0.24)', 2.6);
  }

  // --- mouth ---
  const mY = 245 + (look.female ? 2 : 0) + (cfg.mouth === 'weary' ? 2 : 0);
  const smile = cfg.mouth === 'smirk' ? 1 : cfg.mouth === 'soft' ? 0.55 : cfg.mouth === 'determined' ? 0.25 : 0;
  const frown = cfg.mouth === 'stern' || cfg.mouth === 'weary' ? 1 : 0;
  const mW = look.female ? 21 : 24.5;
  // upper lip
  fillBlob(ctx, [
    { x: 180 - mW, y: mY + smile * 1 - frown * 1 }, { x: 180 - mW * 0.55, y: mY - 5.2 }, { x: 180 - 4, y: mY - 3.4 }, { x: 180, y: mY - 2.2 },
    { x: 180 + 4, y: mY - 3.6 }, { x: 180 + mW * 0.55, y: mY - 5.4 }, { x: 180 + mW, y: mY + 1 - smile * 3.4 + frown * 1 }, { x: 180 + mW * 0.4, y: mY + 2.2 }, { x: 180, y: mY + 1.4 }, { x: 180 - mW * 0.45, y: mY + 2.1 },
  ], rgba(mixc(skinD, [138, 66, 58], 0.42), 0.94), { color: 'rgba(56, 26, 20, 0.6)', lw: 1.6 }, 8);
  // lower lip
  fillBlob(ctx, [
    { x: 180 - mW * 0.8, y: mY + 2.2 }, { x: 180 - mW * 0.3, y: mY + 4.6 }, { x: 180 + 4, y: mY + 4.2 }, { x: 180 + mW * 0.36, y: mY + 5 }, { x: 180 + mW * 0.8, y: mY + 2.4 - smile * 1.8 },
    { x: 180 + mW * 0.5, y: mY + 10.4 }, { x: 180, y: mY + 12.6 }, { x: 180 - mW * 0.5, y: mY + 10 },
  ], rgba(mixc(skin, [176, 100, 86], 0.46), 0.94), { color: 'rgba(62, 30, 22, 0.58)', lw: 1.6 }, 8);
  // lip highlight + mouth line
  strokeOpen(ctx, [{ x: 180 - mW * 0.42, y: mY + 8 }, { x: 180 + 2, y: mY + 10.4 }, { x: 180 + mW * 0.44, y: mY + 7.6 }], 'rgba(255, 224, 202, 0.54)', 2.6);
  strokeOpen(ctx, [{ x: 180 - mW * 0.94, y: mY + smile * 0.6 - smile * 1.6 - frown * 0.6 }, { x: 180 - mW * 0.4, y: mY + 1.4 }, { x: 180, y: mY + 1.8 }, { x: 180 + mW * 0.42, y: mY + 1.4 }, { x: 180 + mW * 0.96, y: mY + 0.6 - smile * 4.6 + frown * 1.6 }], 'rgba(28, 13, 10, 0.94)', 2.8);
  // mouth corners
  for (const sx of [-1, 1]) {
    const cxp = 180 + sx * mW * 0.98, cyp = mY + (sx > 0 ? -smile * 4.2 : -smile * 0.6) + frown * 1.2;
    strokeOpen(ctx, [{ x: cxp, y: cyp }, { x: cxp + sx * 3.4, y: cyp + 3.6 }], 'rgba(40, 20, 14, 0.8)', 2.4);
  }
  // philtrum + chin crease
  strokeOpen(ctx, [{ x: 180, y: noseTipY + 12 }, { x: 180, y: mY - 8 }], 'rgba(84, 50, 34, 0.34)', 3);
  strokeOpen(ctx, [{ x: 180 - 12, y: mY + 15 }, { x: 180, y: mY + 17.4 }, { x: 180 + 12, y: mY + 15 }], 'rgba(74, 44, 30, 0.4)', 2.6);
  strokeOpen(ctx, [{ x: 180 - 10, y: mY + 17 }, { x: 180, y: mY + 19 }, { x: 180 + 10, y: mY + 17 }], 'rgba(255, 230, 198, 0.24)', 2);

  // --- facial hair (stubble / moustache / beard) ---
  if (look.facialHair === 'stubble' || look.facialHair === 'moustache' || look.facialHair === 'beard') {
    const hairC = look.hair;
    // stubble field on jaw / chin / upper lip
    const stubbleA = look.facialHair === 'stubble' ? (look.id === 'malcolm' ? 0.5 : 0.56) : 0.42;
    for (let i = 0; i < 300; i++) {
      const t = rng();
      let x: number, y: number;
      if (t < 0.5) {
        // jaw / chin ring
        const a = rrange(rng, 0.12, PI - 0.12);
        x = 180 + Math.cos(a) * (40 + rng() * 22) * fw * (0.9 + 0.14 * rng());
        y = 212 + Math.sin(a) * (46 + rng() * 22);
      } else if (t < 0.82) {
        x = 180 + rrange(rng, -30, 30);
        y = rrange(rng, 218, 246);
      } else {
        x = 180 + rrange(rng, -26, 26);
        y = rrange(rng, 230, 258);
      }
      if (y > chinY + 6) continue;
      const len = rrange(rng, 2.4, 5.4);
      const ang = rrange(rng, 0.3, 1.1);
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(ang) * len * 0.5, y + Math.sin(ang) * len);
      const g = rng() < 0.2 ? look.hairLight : hairC;
      ctx.strokeStyle = rgba(g, stubbleA * rrange(rng, 0.55, 1.1)); ctx.lineWidth = rrange(rng, 0.9, 1.7); ctx.stroke();
    }
    // moustache
    if (look.facialHair === 'moustache' || look.facialHair === 'beard') {
      const mCol = look.hair;
      for (const sx of [-1, 1]) {
        for (let i = 0; i < 46; i++) {
          const t = i / 45;
          const bx = 180 + sx * (2 + t * 25 * (look.id === 'muldoon' ? 1.06 : 0.94));
          const by = mY - 5.4 + Math.sin(t * 2.4) * 1.1 + t * 1.6 + rrange(rng, -1.4, 2.2);
          const len = rrange(rng, 5, 11);
          ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx + sx * len * rrange(rng, 0.4, 0.8), by + len * rrange(rng, 0.42, 0.9));
          ctx.strokeStyle = rgba(i % 4 === 0 ? look.hairLight : mCol, rrange(rng, 0.7, 0.96)); ctx.lineWidth = rrange(rng, 1.6, 3.2); ctx.stroke();
        }
      }
      // denser moustache fill
      const mg = ctx.createLinearGradient(180 - 28, mY - 10, 180 + 28, mY + 6);
      mg.addColorStop(0, rgba(shade(mCol, -0.5), 0.97)); mg.addColorStop(0.5, rgba(shade(mCol, -0.2), 0.98)); mg.addColorStop(1, rgba(mixc(mCol, look.hairLight, 0.46), 0.96));
      fillBlob(ctx, [{ x: 180 - 30, y: mY - 1.6 }, { x: 180 - 22, y: mY - 8.6 }, { x: 180 - 8, y: mY - 9.8 }, { x: 180, y: mY - 8.4 }, { x: 180 + 8, y: mY - 10 }, { x: 180 + 22, y: mY - 8.8 }, { x: 180 + 31, y: mY - 1.8 }, { x: 180 + 26, y: mY + 4.6 }, { x: 180 + 14, y: mY + 2.4 }, { x: 180 + 6, y: mY + 0.4 }, { x: 180, y: mY + 0.8 }, { x: 180 - 6, y: mY + 0.2 }, { x: 180 - 14, y: mY + 2.2 }, { x: 180 - 26, y: mY + 4.4 }], mg, { color: 'rgba(16, 10, 7, 0.88)', lw: 2.6 }, 9);
      // highlight strands
      for (let i = 0; i < 16; i++) {
        const bx = 180 + rrange(rng, -24, 24), by = mY - 5.4 + rrange(rng, -2, 2);
        strokeOpen(ctx, [{ x: bx, y: by }, { x: bx + rrange(rng, -3, 3), y: by + rrange(rng, 2.4, 5.6) }], rgba(look.hairLight, 0.58), 1.5);
      }
    }
    // beard mass for Ahai
    if (look.facialHair === 'beard') {
      const bCol = look.hair;
      const bg2 = ctx.createLinearGradient(180 - 60, 200, 180 + 60, 286);
      bg2.addColorStop(0, rgba(shade(bCol, -0.34), 0.96)); bg2.addColorStop(0.45, rgba(bCol, 0.98)); bg2.addColorStop(0.82, rgba(mixc(bCol, look.hairLight, 0.5), 0.96)); bg2.addColorStop(1, rgba(shade(bCol, -0.4), 0.96));
      fillBlob(ctx, [
        { x: 180 - 60 * fw, y: 196 }, { x: 180 - 62 * fw, y: 226 }, { x: 180 - 52 * fw, y: 258 }, { x: 180 - 30 * fw, y: 284 }, { x: 180 - 6, y: 296 }, { x: 180 + 16, y: 294 }, { x: 180 + 40 * fw, y: 278 },
        { x: 180 + 60 * fw, y: 246 }, { x: 180 + 62 * fw, y: 212 }, { x: 180 + 52 * fw, y: 204 }, { x: 180 + 45 * fw, y: 232 }, { x: 180 + 36 * fw, y: 248 }, { x: 180 + 23 * fw, y: 252 }, { x: 180, y: 248 }, { x: 180 - 23 * fw, y: 252 },
        { x: 180 - 37 * fw, y: 248 }, { x: 180 - 47 * fw, y: 230 }, { x: 180 - 54 * fw, y: 206 },
      ], bg2, { color: 'rgba(14, 10, 7, 0.94)', lw: 3 }, 9);
      // beard hair strokes
      for (let i = 0; i < 130; i++) {
        const a = rrange(rng, 0.14, PI - 0.14);
        const rr = 52 + rng() * 26;
        const bx = 180 + Math.cos(a) * rr * fw * 0.86, by = 218 + Math.sin(a) * rr * 0.9;
        if (by > 294) continue;
        const len = rrange(rng, 6, 16);
        const ang = rrange(rng, 0.7, 1.9);
        ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx + Math.cos(ang) * len * 0.5, by + Math.sin(ang) * len);
        ctx.strokeStyle = rgba(i % 4 === 0 ? look.hairLight : i % 5 === 0 ? [140, 124, 108] : shade(bCol, -0.2), rrange(rng, 0.4, 0.86)); ctx.lineWidth = rrange(rng, 1.2, 2.8); ctx.stroke();
      }
      // grey streaks in beard
      for (let i = 0; i < 22; i++) {
        const bx = 180 + rrange(rng, -42, 42) * fw, by = rrange(rng, 224, 282);
        ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx + rrange(rng, -3, 4), by + rrange(rng, 6, 14));
        ctx.strokeStyle = 'rgba(190, 178, 160, 0.44)'; ctx.lineWidth = 1.3; ctx.stroke();
      }
    }
  }
  // scars
  if (look.id === 'muldoon') {
    paintScar(ctx, 222, 176, 0.6, 30, rng, { ...skinPalFrom(look) }, 0.5);
  }
  if (look.id === 'grant') {
    paintScar(ctx, 142, 166, -0.5, 22, rng, { ...skinPalFrom(look) }, 0.32);
  }
  // wet sheen (rain on skin)
  strokeOpen(ctx, [{ x: 180 + 34 * fw, y: 120 }, { x: 180 + 48 * fw, y: 150 }, { x: 180 + 46 * fw, y: 178 }], 'rgba(255, 244, 222, 0.32)', 4.4);
  strokeOpen(ctx, [{ x: 180 + 30 * fw, y: 186 }, { x: 180 + 36 * fw, y: 204 }], 'rgba(255, 244, 222, 0.42)', 3.4);
  strokeOpen(ctx, [{ x: 168, y: 184 }, { x: 164, y: 198 }], 'rgba(255, 240, 214, 0.24)', 3);
  // rain droplets on face
  for (let i = 0; i < 7; i++) {
    const x = 180 + rrange(rng, -44, 48) * fw, y = rrange(rng, 118, 232);
    ctx.beginPath(); ctx.ellipse(x, y, 1.6, 3, 0.1, 0, TAU); ctx.fillStyle = 'rgba(255, 250, 238, 0.5)'; ctx.fill();
  }
  ctx.restore(); // end face clip

  // face contour (soft but present)
  ctx.strokeStyle = 'rgba(22, 15, 11, 0.86)'; ctx.lineWidth = 2.8; ctx.stroke(facePath);
  strokeOpen(ctx, [{ x: 180 - 52 * fw, y: 128 }, { x: 180 - 62 * fw, y: 162 }, { x: 180 - 60 * fw, y: 198 }, { x: 180 - 52 * fw, y: 234 }], rgba(coolRim, 0.56), 4.6);
  strokeOpen(ctx, [{ x: 180 + 46 * fw, y: 116 }, { x: 180 + 62 * fw, y: 152 }, { x: 180 + 63 * fw, y: 190 }, { x: 180 + 56 * fw, y: 224 }], rgba(warmRim, 0.68), 5);

  // ================= hair front / hats =================
  const hat = look.hat;
  if (hat) {
    const hsc = hat === 'wide' || hat === 'boonie' ? [0.88, 0.9] : hat === 'beanie' ? [0.97, 0.98] : [0.94, 0.94];
    ctx.save();
    ctx.translate(180, 120);
    ctx.scale(hsc[0], hsc[1]);
    ctx.translate(-180, -114);
    const hc = look.hatColor ?? [110, 92, 62];
    const hb = look.hatBand ?? [54, 42, 28];
    if (hat === 'wide') {
      // crown
      const cg = ctx.createLinearGradient(90, 40, 280, 128);
      cg.addColorStop(0, rgba(shade(hc, -0.52), 1)); cg.addColorStop(0.42, rgba(hc, 1)); cg.addColorStop(0.78, rgba(shade(hc, 0.28), 1)); cg.addColorStop(1, rgba(shade(hc, -0.16), 1));
      fillBlob(ctx, [{ x: 96, y: 112 }, { x: 104, y: 74 }, { x: 130, y: 44 }, { x: 172, y: 28 }, { x: 216, y: 34 }, { x: 248, y: 58 }, { x: 264, y: 96 }, { x: 268, y: 120 }, { x: 228, y: 112 }, { x: 180, y: 108 }, { x: 132, y: 112 }], cg, { color: 'rgba(10, 8, 6, 0.94)', lw: 3.4 }, 8);
      // crown top crease + dent
      strokeOpen(ctx, [{ x: 172, y: 31 }, { x: 176, y: 56 }, { x: 170, y: 78 }], rgba(shade(hc, -0.5), 0.72), 3.4);
      strokeOpen(ctx, [{ x: 128, y: 48 }, { x: 156, y: 36 }, { x: 190, y: 33 }], 'rgba(255, 246, 222, 0.56)', 3.4);
      strokeOpen(ctx, [{ x: 204, y: 38 }, { x: 236, y: 52 }, { x: 256, y: 80 }], 'rgba(255, 240, 208, 0.68)', 4.6);
      // band
      fillBlob(ctx, [{ x: 98, y: 104 }, { x: 180, y: 94 }, { x: 266, y: 108 }, { x: 264, y: 124 }, { x: 180, y: 114 }, { x: 100, y: 122 }], rgba(hb, 0.98), { color: 'rgba(8, 6, 5, 0.9)', lw: 2.4 }, 6);
      strokeOpen(ctx, [{ x: 112, y: 108 }, { x: 180, y: 99 }, { x: 252, y: 110 }], 'rgba(214, 176, 110, 0.55)', 2.2);
      // brim (curved down at edges)
      const bg = ctx.createLinearGradient(14, 118, 350, 148);
      bg.addColorStop(0, rgba(shade(hc, -0.56), 1)); bg.addColorStop(0.34, rgba(shade(hc, -0.16), 1)); bg.addColorStop(0.62, rgba(shade(hc, 0.14), 1)); bg.addColorStop(0.84, rgba(shade(hc, 0.36), 1)); bg.addColorStop(1, rgba(shade(hc, -0.3), 1));
      fillBlob(ctx, [{ x: 14, y: 126 }, { x: 42, y: 108 }, { x: 104, y: 98 }, { x: 180, y: 102 }, { x: 258, y: 98 }, { x: 320, y: 112 }, { x: 348, y: 136 }, { x: 336, y: 158 }, { x: 286, y: 164 }, { x: 232, y: 150 }, { x: 180, y: 142 }, { x: 126, y: 150 }, { x: 68, y: 164 }, { x: 26, y: 150 }], bg, { color: 'rgba(8, 7, 5, 0.96)', lw: 4 }, 10);
      // brim rim light & underside shadow
      strokeOpen(ctx, [{ x: 28, y: 126 }, { x: 62, y: 108 }, { x: 118, y: 100 }], 'rgba(170, 214, 212, 0.62)', 4.6);
      strokeOpen(ctx, [{ x: 262, y: 100 }, { x: 312, y: 112 }, { x: 342, y: 134 }], 'rgba(255, 232, 190, 0.8)', 5.6);
      strokeOpen(ctx, [{ x: 40, y: 144 }, { x: 100, y: 132 }, { x: 180, y: 128 }, { x: 264, y: 132 }, { x: 332, y: 146 }], 'rgba(255, 240, 212, 0.38)', 2.6);
      strokeOpen(ctx, [{ x: 34, y: 156 }, { x: 86, y: 160 }, { x: 128, y: 148 }, { x: 180, y: 140 }, { x: 240, y: 148 }, { x: 296, y: 160 }, { x: 334, y: 154 }], 'rgba(8, 6, 5, 0.66)', 4);
      // cast shadow on forehead
      const shg2 = ctx.createLinearGradient(0, 136, 0, 176);
      shg2.addColorStop(0, 'rgba(14, 9, 7, 0.62)'); shg2.addColorStop(1, 'rgba(14, 9, 7, 0)');
      ctx.fillStyle = shg2; ctx.fillRect(112, 136, 140, 42);
    } else if (hat === 'boonie') {
      const cg = ctx.createLinearGradient(96, 58, 274, 130);
      cg.addColorStop(0, rgba(shade(hc, -0.54), 1)); cg.addColorStop(0.42, rgba(hc, 1)); cg.addColorStop(0.76, rgba(shade(hc, 0.28), 1)); cg.addColorStop(1, rgba(shade(hc, -0.2), 1));
      fillBlob(ctx, [{ x: 100, y: 108 }, { x: 108, y: 72 }, { x: 132, y: 46 }, { x: 174, y: 34 }, { x: 214, y: 40 }, { x: 244, y: 62 }, { x: 260, y: 94 }, { x: 262, y: 116 }, { x: 222, y: 108 }, { x: 180, y: 104 }, { x: 134, y: 108 }], cg, { color: 'rgba(10, 8, 6, 0.94)', lw: 3.4 }, 8);
      strokeOpen(ctx, [{ x: 132, y: 52 }, { x: 166, y: 40 }, { x: 204, y: 44 }], 'rgba(255, 246, 222, 0.56)', 3.6);
      strokeOpen(ctx, [{ x: 210, y: 44 }, { x: 242, y: 62 }, { x: 256, y: 86 }], 'rgba(255, 238, 204, 0.72)', 4.8);
      fillBlob(ctx, [{ x: 100, y: 100 }, { x: 180, y: 90 }, { x: 262, y: 102 }, { x: 260, y: 118 }, { x: 180, y: 110 }, { x: 102, y: 118 }], rgba(hb, 0.98), { color: 'rgba(8, 6, 5, 0.9)', lw: 2.4 }, 6);
      strokeOpen(ctx, [{ x: 116, y: 104 }, { x: 180, y: 96 }, { x: 246, y: 106 }], 'rgba(214, 176, 110, 0.55)', 2.2);
      const bg = ctx.createLinearGradient(22, 118, 342, 146);
      bg.addColorStop(0, rgba(shade(hc, -0.56), 1)); bg.addColorStop(0.36, rgba(shade(hc, -0.14), 1)); bg.addColorStop(0.64, rgba(shade(hc, 0.16), 1)); bg.addColorStop(0.86, rgba(shade(hc, 0.38), 1)); bg.addColorStop(1, rgba(shade(hc, -0.3), 1));
      fillBlob(ctx, [{ x: 22, y: 126 }, { x: 54, y: 108 }, { x: 112, y: 98 }, { x: 180, y: 100 }, { x: 250, y: 98 }, { x: 310, y: 110 }, { x: 340, y: 130 }, { x: 330, y: 152 }, { x: 278, y: 160 }, { x: 228, y: 148 }, { x: 180, y: 140 }, { x: 130, y: 148 }, { x: 78, y: 160 }, { x: 32, y: 148 }], bg, { color: 'rgba(8, 7, 5, 0.96)', lw: 4 }, 10);
      strokeOpen(ctx, [{ x: 34, y: 128 }, { x: 68, y: 108 }, { x: 122, y: 100 }], 'rgba(170, 214, 212, 0.62)', 4.6);
      strokeOpen(ctx, [{ x: 254, y: 100 }, { x: 304, y: 112 }, { x: 334, y: 132 }], 'rgba(255, 232, 190, 0.82)', 5.6);
      strokeOpen(ctx, [{ x: 46, y: 144 }, { x: 104, y: 132 }, { x: 180, y: 128 }, { x: 260, y: 132 }, { x: 322, y: 144 }], 'rgba(255, 240, 212, 0.36)', 2.6);
      strokeOpen(ctx, [{ x: 38, y: 154 }, { x: 90, y: 158 }, { x: 132, y: 146 }, { x: 180, y: 138 }, { x: 236, y: 146 }, { x: 290, y: 158 }, { x: 328, y: 152 }], 'rgba(8, 6, 5, 0.68)', 4);
      // ragged brim edge notches
      for (let i = 0; i < 6; i++) {
        const x = 56 + i * 48 + rrange(rng, -8, 8);
        ctx.beginPath(); ctx.moveTo(x, 156 + Math.sin(i) * 4); ctx.lineTo(x + 6, 148); ctx.lineTo(x + 12, 157); ctx.closePath();
        ctx.fillStyle = rgba(shade(hc, -0.56), 0.96); ctx.fill();
      }
      const shg2 = ctx.createLinearGradient(0, 138, 0, 178);
      shg2.addColorStop(0, 'rgba(14, 9, 7, 0.62)'); shg2.addColorStop(1, 'rgba(14, 9, 7, 0)');
      ctx.fillStyle = shg2; ctx.fillRect(112, 138, 140, 42);
    } else if (hat === 'cap') {
      const cg = ctx.createLinearGradient(100, 56, 268, 138);
      cg.addColorStop(0, rgba(shade(hc, -0.5), 1)); cg.addColorStop(0.45, rgba(hc, 1)); cg.addColorStop(0.78, rgba(shade(hc, 0.3), 1)); cg.addColorStop(1, rgba(shade(hc, -0.18), 1));
      fillBlob(ctx, [{ x: 102, y: 124 }, { x: 108, y: 78 }, { x: 134, y: 46 }, { x: 176, y: 34 }, { x: 218, y: 42 }, { x: 248, y: 70 }, { x: 262, y: 112 }, { x: 262, y: 130 }, { x: 180, y: 122 }, { x: 108, y: 132 }], cg, { color: 'rgba(10, 8, 6, 0.94)', lw: 3.4 }, 8);
      strokeOpen(ctx, [{ x: 132, y: 52 }, { x: 168, y: 40 }, { x: 206, y: 44 }], 'rgba(255, 246, 222, 0.5)', 3.6);
      strokeOpen(ctx, [{ x: 210, y: 46 }, { x: 242, y: 68 }, { x: 258, y: 98 }], 'rgba(255, 238, 204, 0.68)', 4.8);
      // curved visor to the right/front
      const vg = ctx.createLinearGradient(180, 110, 335, 150);
      vg.addColorStop(0, rgba(shade(hc, -0.1), 1)); vg.addColorStop(0.5, rgba(shade(hc, 0.24), 1)); vg.addColorStop(1, rgba(shade(hc, -0.34), 1));
      fillBlob(ctx, [{ x: 180, y: 112 }, { x: 250, y: 104 }, { x: 318, y: 112 }, { x: 344, y: 132 }, { x: 336, y: 150 }, { x: 292, y: 148 }, { x: 236, y: 134 }, { x: 186, y: 130 }], vg, { color: 'rgba(8, 7, 5, 0.96)', lw: 3.8 }, 9);
      strokeOpen(ctx, [{ x: 256, y: 106 }, { x: 312, y: 114 }, { x: 338, y: 132 }], 'rgba(255, 232, 190, 0.76)', 5);
      strokeOpen(ctx, [{ x: 200, y: 130 }, { x: 258, y: 136 }, { x: 314, y: 146 }, { x: 336, y: 146 }], 'rgba(8, 6, 5, 0.62)', 4);
      // badge
      ctx.beginPath(); ctx.ellipse(176, 74, 13, 14, 0, 0, TAU); ctx.fillStyle = 'rgba(206, 176, 100, 0.94)'; ctx.fill(); ctx.strokeStyle = 'rgba(34, 24, 12, 0.92)'; ctx.lineWidth = 2.6; ctx.stroke();
      ctx.beginPath(); ctx.ellipse(176, 74, 8, 9, 0, 0, TAU); ctx.fillStyle = 'rgba(84, 64, 44, 0.94)'; ctx.fill();
      const shg2 = ctx.createLinearGradient(0, 132, 0, 172);
      shg2.addColorStop(0, 'rgba(14, 9, 7, 0.58)'); shg2.addColorStop(1, 'rgba(14, 9, 7, 0)');
      ctx.fillStyle = shg2; ctx.fillRect(106, 132, 100, 40);
    } else if (hat === 'beanie') {
      const cg = ctx.createLinearGradient(90, 40, 280, 150);
      cg.addColorStop(0, rgba(shade(hc, -0.52), 1)); cg.addColorStop(0.42, rgba(hc, 1)); cg.addColorStop(0.76, rgba(shade(hc, 0.32), 1)); cg.addColorStop(1, rgba(shade(hc, -0.22), 1));
      fillBlob(ctx, [{ x: 96, y: 128 }, { x: 98, y: 82 }, { x: 118, y: 48 }, { x: 156, y: 28 }, { x: 200, y: 26 }, { x: 242, y: 44 }, { x: 266, y: 82 }, { x: 268, y: 128 }, { x: 226, y: 120 }, { x: 180, y: 116 }, { x: 132, y: 120 }], cg, { color: 'rgba(10, 8, 6, 0.94)', lw: 3.6 }, 8);
      // knit ribs
      for (let i = -6; i <= 6; i++) {
        strokeOpen(ctx, [{ x: 180 + i * 12 + rrange(rng, -2, 2), y: 36 + Math.abs(i) * 5 }, { x: 180 + i * 15, y: 80 + Math.abs(i) * 2 }, { x: 180 + i * 17, y: 118 }], rgba(i % 2 ? shade(hc, 0.36) : shade(hc, -0.4), 0.54), 4);
        strokeOpen(ctx, [{ x: 184 + i * 12, y: 40 + Math.abs(i) * 5 }, { x: 186 + i * 15, y: 82 }], rgba([255, 238, 208], 0.26), 1.8);
      }
      // folded cuff
      fillBlob(ctx, [{ x: 92, y: 106 }, { x: 180, y: 96 }, { x: 270, y: 108 }, { x: 270, y: 136 }, { x: 180, y: 124 }, { x: 94, y: 134 }], rgba(shade(hc, -0.18), 1), { color: 'rgba(10, 8, 6, 0.94)', lw: 3.4 }, 8);
      strokeOpen(ctx, [{ x: 104, y: 112 }, { x: 180, y: 102 }, { x: 258, y: 112 }], 'rgba(255, 232, 196, 0.54)', 3.6);
      for (let i = -5; i <= 5; i++) {
        strokeOpen(ctx, [{ x: 180 + i * 15, y: 104 }, { x: 180 + i * 15.6, y: 126 }], rgba(shade(hc, i % 2 ? 0.3 : -0.4), 0.5), 3);
      }
      strokeOpen(ctx, [{ x: 210, y: 44 }, { x: 246, y: 66 }, { x: 264, y: 98 }], 'rgba(255, 240, 212, 0.68)', 5);
      strokeOpen(ctx, [{ x: 118, y: 62 }, { x: 108, y: 92 }], 'rgba(140, 196, 198, 0.5)', 4.4);
      // cast shadow
      const shg2 = ctx.createLinearGradient(0, 132, 0, 174);
      shg2.addColorStop(0, 'rgba(14, 9, 7, 0.62)'); shg2.addColorStop(1, 'rgba(14, 9, 7, 0)');
      ctx.fillStyle = shg2; ctx.fillRect(106, 132, 150, 44);
    }
    ctx.restore();
  } else {
    // front hair (no hat)
    const hc = look.hair;
    const hl = look.hairLight;
    if (look.hairStyle === 'curly') {
      // curls framing forehead / temples (irregular, layered)
      const fr = mulberry32(5151);
      for (let i = 0; i < 28; i++) {
        const a = lerp(-2.9, -0.24, i / 27) + rrange(fr, -0.08, 0.08);
        const rr = rrange(fr, 52, 72);
        const x = 180 + Math.cos(a) * rr, y = 146 + Math.sin(a) * rrange(fr, 54, 70);
        if (y > 152 && Math.abs(x - 180) < 42) continue;
        const r = rrange(fr, 10, 18);
        ctx.beginPath(); ctx.arc(x, y, r, 0, TAU);
        const g = ctx.createRadialGradient(x - r * 0.36, y - r * 0.4, 1, x, y, r * 1.15);
        g.addColorStop(0, rgba(hl, 0.96)); g.addColorStop(0.46, rgba(hc, 1)); g.addColorStop(1, rgba(shade(hc, -0.44), 1));
        ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = 'rgba(8, 7, 6, 0.92)'; ctx.lineWidth = 2.2; ctx.stroke();
        strokeOpen(ctx, [{ x: x - r * 0.44, y: y - r * 0.34 }, { x: x + r * 0.06, y: y - r * 0.64 }], 'rgba(255, 232, 196, 0.34)', 2.2);
      }
      // forehead curl falling over the hairline
      for (let i = 0; i < 5; i++) {
        const x = 152 + i * 13 + rrange(fr, -4, 4), y = 106 + Math.abs(i - 2) * 7 + rrange(fr, -3, 3);
        ctx.beginPath(); ctx.arc(x, y, rrange(fr, 9, 14), 0, TAU);
        const g = ctx.createRadialGradient(x - 4, y - 4, 1, x, y, 15);
        g.addColorStop(0, rgba(hl, 0.92)); g.addColorStop(0.5, rgba(hc, 1)); g.addColorStop(1, rgba(shade(hc, -0.42), 1));
        ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = 'rgba(8, 7, 6, 0.92)'; ctx.lineWidth = 2; ctx.stroke();
      }
    } else if (look.hairStyle === 'bob') {
      // side-parted bob with bangs
      fillBlob(ctx, [{ x: 112, y: 160 }, { x: 108, y: 120 }, { x: 124, y: 88 }, { x: 158, y: 68 }, { x: 196, y: 66 }, { x: 232, y: 82 }, { x: 254, y: 114 }, { x: 258, y: 158 }, { x: 244, y: 152 }, { x: 236, y: 120 }, { x: 216, y: 98 }, { x: 184, y: 88 }, { x: 150, y: 96 }, { x: 130, y: 120 }, { x: 124, y: 158 }], rgba(hc, 0.98), { color: 'rgba(8, 7, 6, 0.94)', lw: 3 }, 9);
      for (let i = 0; i < 22; i++) {
        const t = i / 21;
        strokeOpen(ctx, [{ x: 150 + t * 78, y: 82 + Math.sin(t * PI) * 8 }, { x: 128 + t * 118, y: 108 + Math.sin(t * PI) * 10 }, { x: 118 + t * 142, y: 152 }], rgba(i % 3 === 0 ? hl : shade(hc, 0.16), rrange(rng, 0.36, 0.66)), rrange(rng, 1.8, 3.4));
      }
      // side part + fringe
      strokeOpen(ctx, [{ x: 196, y: 72 }, { x: 206, y: 92 }, { x: 200, y: 116 }], 'rgba(10, 8, 7, 0.8)', 3.4);
      strokeOpen(ctx, [{ x: 204, y: 80 }, { x: 232, y: 98 }, { x: 244, y: 128 }], 'rgba(255, 236, 204, 0.56)', 4.4);
      strokeOpen(ctx, [{ x: 152, y: 82 }, { x: 130, y: 104 }, { x: 120, y: 138 }], 'rgba(150, 204, 206, 0.5)', 4.2);
    } else {
      // short / tied / ponytail front hairline
      const capCol = mixc(hc, [255, 240, 214], 0.04);
      fillBlob(ctx, [{ x: 120, y: 150 }, { x: 118, y: 118 }, { x: 132, y: 90 }, { x: 160, y: 72 }, { x: 192, y: 68 }, { x: 224, y: 78 }, { x: 246, y: 102 }, { x: 252, y: 136 }, { x: 246, y: 156 }, { x: 238, y: 124 }, { x: 220, y: 100 }, { x: 194, y: 88 }, { x: 162, y: 90 }, { x: 138, y: 108 }, { x: 128, y: 140 }], rgba(capCol, 0.98), { color: 'rgba(8, 7, 6, 0.94)', lw: 3 }, 9);
      for (let i = 0; i < 26; i++) {
        const t = i / 25;
        const x0 = 130 + t * 104, y0 = 94 + Math.sin(t * PI) * -14;
        strokeOpen(ctx, [{ x: x0, y: y0 }, { x: x0 + (t - 0.5) * 22 + rrange(rng, -4, 4), y: y0 + rrange(rng, 12, 22) }], rgba(i % 3 === 0 ? hl : shade(hc, 0.18), rrange(rng, 0.4, 0.72)), rrange(rng, 1.8, 3.2));
      }
      // temple greys for older men
      if (look.age > 0.55) {
        for (const sx of [-1, 1]) {
          for (let i = 0; i < 12; i++) {
            const x = 180 + sx * (48 + rrange(rng, 0, 14)) * fw, y = 108 + rrange(rng, 0, 58);
            ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + sx * rrange(rng, 3, 8), y + rrange(rng, 8, 18)); ctx.strokeStyle = `rgba(206, 198, 182, ${rrange(rng, 0.36, 0.72)})`; ctx.lineWidth = rrange(rng, 1.4, 2.8); ctx.stroke();
          }
        }
      }
      if (look.hairStyle === 'tied') {
        // loose strands at temples + hair clip
        for (const sx of [-1, 1]) {
          for (let i = 0; i < 5; i++) {
            const x = 180 + sx * (56 + rrange(rng, 0, 8)) * fw;
            strokeOpen(ctx, [{ x, y: 112 + i * 4 }, { x: x + sx * rrange(rng, 4, 10), y: 146 + i * 8 }, { x: x + sx * rrange(rng, -8, 6), y: 180 + i * 8 }], rgba(i % 2 ? hl : hc, 0.86), rrange(rng, 1.6, 3));
          }
        }
        strokeOpen(ctx, [{ x: 180 + 40 * fw, y: 104 }, { x: 180 + 50 * fw, y: 112 }], 'rgba(255, 238, 208, 0.6)', 3);
      }
      if (look.hairStyle === 'ponytail') {
        // soft bangs / loose strands framing the face
        for (const sx of [-1, 1]) {
          for (let i = 0; i < 5; i++) {
            const x = 180 + sx * (52 + rrange(rng, 0, 8)) * fw;
            strokeOpen(ctx, [{ x, y: 108 + i * 4 }, { x: x + sx * rrange(rng, 4, 11), y: 144 + i * 8 }, { x: x + sx * rrange(rng, -8, 6), y: 184 + i * 8 }], rgba(i % 2 ? hl : hc, 0.9), rrange(rng, 1.6, 3.2));
          }
        }
        // side fringe
        fillBlob(ctx, [{ x: 180 - 46, y: 92 }, { x: 180 - 18, y: 86 }, { x: 180 - 4, y: 100 }, { x: 180 - 22, y: 112 }, { x: 180 - 46, y: 116 }, { x: 180 - 56, y: 104 }], rgba(hc, 0.96), { color: 'rgba(8, 7, 6, 0.9)', lw: 2.6 }, 8);
        strokeOpen(ctx, [{ x: 180 + 40 * fw, y: 100 }, { x: 180 + 52 * fw, y: 118 }], 'rgba(255, 238, 208, 0.62)', 3.4);
        // hair tie
        ctx.beginPath(); ctx.ellipse(180 - 56, 128, 5, 9, 0.3, 0, TAU); ctx.fillStyle = rgba(look.accent, 0.96); ctx.fill(); ctx.strokeStyle = 'rgba(20, 14, 8, 0.9)'; ctx.lineWidth = 1.8; ctx.stroke();
      }
    }
    // face-framing strands for the women
    if (look.female) {
      for (const sx of [-1, 1]) {
        for (let i = 0; i < 4; i++) {
          const x0 = 180 + sx * (52 + i * 4) * fw;
          strokeOpen(ctx, [{ x: x0, y: 128 + i * 3 }, { x: x0 + sx * rrange(rng, 4, 10), y: 160 + i * 6 }, { x: x0 + sx * rrange(rng, -10, 4), y: 196 + i * 8 }, { x: x0 + sx * rrange(rng, 0, 12), y: 228 + i * 5 }], rgba(i % 2 ? hl : hc, 0.88), rrange(rng, 2.2, 4.4));
        }
      }
    }
    // sideburns
    if (look.facialHair !== 'none') {
      for (const sx of [-1, 1]) {
        fillBlob(ctx, [{ x: 180 + sx * 60 * fw, y: 150 }, { x: 180 + sx * 67 * fw, y: 170 }, { x: 180 + sx * 64 * fw, y: 198 }, { x: 180 + sx * 56 * fw, y: 192 }, { x: 180 + sx * 56 * fw, y: 164 }], rgba(look.hair, 0.92), { color: 'rgba(8, 7, 6, 0.7)', lw: 1.8 }, 6);
      }
    }
  }

  // ================= glasses (clear, Linlan) =================
  if (cfg.glasses === 'clear') {
    for (const ex of [eyeL, eyeR]) {
      rrectPath(ctx, ex - 24, eyeY - 21, 48, 39, 9);
      ctx.fillStyle = 'rgba(190, 226, 230, 0.16)'; ctx.fill();
      ctx.strokeStyle = 'rgba(30, 32, 34, 0.96)'; ctx.lineWidth = 4.2; ctx.stroke();
      ctx.strokeStyle = 'rgba(210, 222, 220, 0.72)'; ctx.lineWidth = 1.4; ctx.stroke();
      // lens highlight
      ctx.save(); rrectPath(ctx, ex - 22, eyeY - 19, 44, 35, 8); ctx.clip();
      const lg = ctx.createLinearGradient(ex - 24, eyeY - 20, ex + 14, eyeY + 14);
      lg.addColorStop(0, 'rgba(236, 250, 250, 0.42)'); lg.addColorStop(0.4, 'rgba(236, 250, 250, 0.06)'); lg.addColorStop(0.72, 'rgba(140, 200, 206, 0.16)'); lg.addColorStop(1, 'rgba(140, 200, 206, 0)');
      ctx.fillStyle = lg; ctx.fillRect(ex - 26, eyeY - 22, 52, 42);
      strokeOpen(ctx, [{ x: ex - 16, y: eyeY - 12 }, { x: ex - 4, y: eyeY - 16 }], 'rgba(255, 255, 250, 0.68)', 3.4);
      ctx.restore();
    }
    // bridge + temples
    strokeOpen(ctx, [{ x: eyeL + 24, y: eyeY - 8 }, { x: 180, y: eyeY - 13 }, { x: eyeR - 24, y: eyeY - 8 }], 'rgba(34, 36, 38, 0.96)', 4);
    strokeOpen(ctx, [{ x: eyeL - 24, y: eyeY - 8 }, { x: 116, y: eyeY - 12 }], 'rgba(34, 36, 38, 0.94)', 4);
    strokeOpen(ctx, [{ x: eyeR + 24, y: eyeY - 8 }, { x: 244, y: eyeY - 12 }], 'rgba(34, 36, 38, 0.94)', 4);
    // glint
    for (const ex of [eyeL, eyeR]) {
      ctx.beginPath(); ctx.arc(ex - 14, eyeY - 10, 2.6, 0, TAU); ctx.fillStyle = 'rgba(255, 255, 250, 0.82)'; ctx.fill();
    }
  }
  // ================= additional props / details =================
  // rain beads on shoulders
  for (let i = 0; i < 10; i++) {
    const x = rrange(rng, 44, 320), y = rrange(rng, 362, 448);
    if (Math.abs(x - 180) < 56 && y < 400) continue;
    ctx.beginPath(); ctx.ellipse(x, y, 1.8, 3.2, 0.12, 0, TAU); ctx.fillStyle = 'rgba(255, 250, 238, 0.36)'; ctx.fill();
  }
  // foreground foliage / vignette corners
  const vg = ctx.createRadialGradient(180, 210, 140, 180, 220, 330);
  vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(0.78, 'rgba(0,0,0,0.2)'); vg.addColorStop(1, 'rgba(0,0,0,0.68)');
  ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
  // final warm rim on right shoulder/hat + cool left
  strokeOpen(ctx, [{ x: 300, y: 374 }, { x: 334, y: 408 }, { x: 348, y: 452 }], 'rgba(255, 214, 154, 0.46)', 6);
  strokeOpen(ctx, [{ x: 22, y: 398 }, { x: 12, y: 438 }, { x: 10, y: 458 }], 'rgba(140, 202, 204, 0.42)', 5);
  // label plaque hint at bottom? none (UI overlays names)
}

function skinPalFrom(look: HumanLook): SkinPalette {
  return {
    base: look.skin, dark: look.skinDark, light: look.skinLight, belly: look.skin, stripe: look.skinDark, accent: look.accent,
    claw: look.boots, mouth: [80, 34, 28], tongue: [140, 56, 50], tooth: [236, 226, 196], wet: [255, 240, 214], rim: [112, 164, 166], contour: [16, 12, 9],
  };
}

/* ============================================================================
 * 15. ASSEMBLY — createCreatureArt()
 * ========================================================================== */

type DinoAnim = 'idle' | 'walk' | 'run' | 'attack' | 'hurt' | 'roar' | 'limp' | 'death';
const DINO_ANIMS: DinoAnim[] = ['idle', 'walk', 'run', 'attack', 'hurt', 'roar', 'limp', 'death'];
const HERO_ANIMS = ['idle', 'run', 'dodge', 'melee', 'hurt', 'dead'] as const;
const NPC_ANIMS = ['idle', 'run', 'hurt', 'dead'] as const;
const AIM_WEAPONS: WeaponId[] = ['pistol', 'shotgun', 'rifle', 'tranq', 'flare', 'stun'];

const DINO_LABELS: Record<DinoSpecies, string> = {
  trex: '霸王龙 · TYRANNOSAURUS REX',
  raptor: '迅猛龙 · VELOCIRAPTOR',
  dilophosaurus: '双脊龙 · DILOPHOSAURUS',
  gallimimus: '似鸡龙 · GALLIMIMUS',
  brachiosaurus: '腕龙 · BRACHIOSAURUS',
  triceratops: '三角龙 · TRICERATOPS',
};

const HERO_IDS: CharacterId[] = ['grant', 'sattler', 'malcolm', 'muldoon'];
const NPC_IDS: NpcId[] = ['zhou', 'xiaoman', 'linlan', 'ahai'];

function buildDinoFrames<P>(
  W: number, H: number, poses: Record<DinoAnim, P[]>,
  draw: (ctx: CanvasRenderingContext2D, pose: P, seed: number, frame: number) => void, seedBase: number,
): Record<DinoAnim, ArtCanvas[]> {
  const out = {} as Record<DinoAnim, ArtCanvas[]>;
  let k = 0;
  for (const anim of DINO_ANIMS) {
    out[anim] = poses[anim].map((pose, i) => {
      const c = mkCanvas(W, H);
      draw(ctx2d(c), pose, seedBase + k * 7919 + i * 131, i);
      k++;
      return c;
    });
  }
  return out;
}

function buildDinos(): Record<DinoSpecies, DinoArt> {
  const make = <P,>(species: DinoSpecies, label: string, W: number, H: number, poses: Record<DinoAnim, P[]>, draw: (ctx: CanvasRenderingContext2D, pose: P, seed: number, frame: number) => void, seedBase: number): DinoArt => ({
    species, label,
    frames: buildDinoFrames(W, H, poses, draw, seedBase),
    height: ART_HEIGHT_GUIDE[species],
    anchorX: 0.5,
    anchorY: 0.9,
  });
  return {
    trex: make('trex', DINO_LABELS.trex, 800, 550, trexPoses(), (ctx, pose, seed, frame) => renderTheropod(ctx, TREX_SPEC, pose, seed, frame), 1103),
    raptor: make('raptor', DINO_LABELS.raptor, 400, 260, raptorPoses(), (ctx, pose, seed, frame) => renderTheropod(ctx, RAPTOR_SPEC, pose, seed, frame), 2207),
    dilophosaurus: make('dilophosaurus', DINO_LABELS.dilophosaurus, 420, 270, diloPoses(), (ctx, pose, seed, frame) => renderTheropod(ctx, DILO_SPEC, pose, seed, frame), 3301),
    gallimimus: make('gallimimus', DINO_LABELS.gallimimus, 420, 270, galliPoses(), (ctx, pose, seed, frame) => renderTheropod(ctx, GALLI_SPEC, pose, seed, frame), 4409),
    brachiosaurus: make('brachiosaurus', DINO_LABELS.brachiosaurus, 480, 580, brachioPoses(), (ctx, pose, seed, frame) => renderBrachio(ctx, pose, seed, frame), 5501),
    triceratops: make('triceratops', DINO_LABELS.triceratops, 440, 320, trikePoses(), (ctx, pose, seed, frame) => renderTrike(ctx, pose, seed, frame), 6607),
  };
}

function buildPortrait(look: HumanLook): ArtCanvas {
  const c = mkCanvas(360, 460);
  const ctx = ctx2d(c);
  const cfg = PORTRAIT_CFG[look.id] ?? PORTRAIT_CFG.grant;
  drawPortrait(ctx, look, cfg);
  return c;
}

function buildHero(look: HumanLook): HumanArt {
  const poses = heroAnimPoses(look);
  const frames = {} as HumanArt['frames'];
  let k = 0;
  for (const anim of HERO_ANIMS) {
    frames[anim] = poses[anim].map((pose, i) => {
      const c = mkCanvas(HUMAN_W, HUMAN_H);
      const ctx = ctx2d(c);
      if (anim === 'dead') renderHumanDown(ctx, look, i, 8100 + k * 131 + i * 17);
      else renderHuman(ctx, look, pose, 8100 + k * 7919 + i * 131);
      k++;
      return c;
    });
  }
  const aimPoses = heroAimPoses(look);
  const aim: Partial<Record<WeaponId, ArtCanvas[]>> = {};
  for (const w of AIM_WEAPONS) {
    aim[w] = aimPoses[w].map((pose, i) => {
      const c = mkCanvas(HUMAN_W, HUMAN_H);
      renderHuman(ctx2d(c), look, pose, 9700 + k * 7927 + i * 131);
      k++;
      return c;
    });
  }
  return {
    id: look.id as CharacterId,
    name: look.name,
    frames,
    aim,
    portrait: buildPortrait(look),
    height: look.height,
    anchorX: 0.5,
    anchorY: 0.9,
  };
}

function buildNpc(look: HumanLook): HumanArt {
  const poses = npcAnimPoses(look);
  const frames = {} as HumanArt['frames'];
  let k = 0;
  for (const anim of NPC_ANIMS) {
    frames[anim] = poses[anim].map((pose, i) => {
      const c = mkCanvas(HUMAN_W, HUMAN_H);
      const ctx = ctx2d(c);
      if (anim === 'dead') renderHumanDown(ctx, look, i, 8700 + k * 131 + i * 17);
      else renderHuman(ctx, look, pose, 8700 + k * 7919 + i * 131);
      k++;
      return c;
    });
  }
  return {
    id: look.id as NpcId,
    name: look.name,
    frames,
    portrait: buildPortrait(look),
    height: look.height,
    anchorX: 0.5,
    anchorY: 0.9,
  };
}

export interface CreatureArtStats {
  genMs: number;
  totalFrames: number;
  totalPixels: number;
  estimatedMB: number;
  byGroup: Record<string, { frames: number; pixels: number }>;
}

export interface CreatureArtMeta {
  heights: Record<string, number>;
  frameCounts: {
    dinos: Record<DinoSpecies, Record<DinoAnim, number>>;
    heroes: Record<CharacterId, { anims: Record<string, number>; aim: Record<string, number> }>;
    npcs: Record<NpcId, Record<string, number>>;
  };
  canvasSizes: Record<string, { w: number; h: number }>;
}

let cachedArt: CreatureArt | null = null;
let cachedStats: CreatureArtStats | null = null;
let cachedMeta: CreatureArtMeta | null = null;

const nowMs = (): number => (typeof performance !== 'undefined' ? performance.now() : Date.now());

/**
 * Build (or return the cached) full creature art set: 6 dinosaurs, 4 heroes, 4 NPCs.
 * Synchronous and deterministic; ~1–2s on first call, instant afterwards.
 */
export function createCreatureArt(): CreatureArt {
  if (cachedArt) return cachedArt;
  const t0 = nowMs();
  const dinos = buildDinos();
  const heroes = {} as Record<CharacterId, HumanArt>;
  for (const id of HERO_IDS) heroes[id] = buildHero(LOOKS[id]);
  const npcs = {} as Record<NpcId, HumanArt>;
  for (const id of NPC_IDS) npcs[id] = buildNpc(LOOKS[id]);
  const art: CreatureArt = { dinos, heroes, npcs };

  // stats
  const byGroup: Record<string, { frames: number; pixels: number }> = {};
  let totalFrames = 0, totalPixels = 0;
  const add = (group: string, c: ArtCanvas): void => {
    const g = byGroup[group] ?? (byGroup[group] = { frames: 0, pixels: 0 });
    g.frames++; g.pixels += c.width * c.height;
    totalFrames++; totalPixels += c.width * c.height;
  };
  for (const d of Object.values(dinos)) for (const arr of Object.values(d.frames)) for (const c of arr) add('dino:' + d.species, c);
  for (const h of Object.values(heroes)) {
    for (const arr of Object.values(h.frames)) if (arr) for (const c of arr) add('hero:' + h.id, c);
    for (const arr of Object.values(h.aim ?? {})) if (arr) for (const c of arr) add('hero:' + h.id, c);
    add('hero:' + h.id, h.portrait);
  }
  for (const n of Object.values(npcs)) {
    for (const arr of Object.values(n.frames)) if (arr) for (const c of arr) add('npc:' + n.id, c);
    add('npc:' + n.id, n.portrait);
  }
  cachedStats = {
    genMs: Math.round((nowMs() - t0) * 10) / 10,
    totalFrames,
    totalPixels,
    estimatedMB: Math.round((totalPixels * 4) / 1048576 * 10) / 10,
    byGroup,
  };

  // meta (frame counts, canvas sizes, heights)
  const counts = (a: Partial<Record<string, ArtCanvas[]>>): Record<string, number> => {
    const o: Record<string, number> = {};
    for (const [k, v] of Object.entries(a)) if (v) o[k] = v.length;
    return o;
  };
  const dinosMeta = {} as Record<DinoSpecies, Record<DinoAnim, number>>;
  for (const sp of Object.keys(dinos) as DinoSpecies[]) dinosMeta[sp] = counts(dinos[sp].frames) as Record<DinoAnim, number>;
  const heroesMeta = {} as Record<CharacterId, { anims: Record<string, number>; aim: Record<string, number> }>;
  for (const id of HERO_IDS) heroesMeta[id] = { anims: counts(heroes[id].frames), aim: counts(heroes[id].aim ?? {}) };
  const npcsMeta = {} as Record<NpcId, Record<string, number>>;
  for (const id of NPC_IDS) npcsMeta[id] = counts(npcs[id].frames);
  cachedMeta = {
    heights: { ...ART_HEIGHT_GUIDE },
    frameCounts: { dinos: dinosMeta, heroes: heroesMeta, npcs: npcsMeta },
    canvasSizes: {
      trex: { w: 800, h: 550 }, raptor: { w: 400, h: 260 }, dilophosaurus: { w: 420, h: 270 },
      gallimimus: { w: 420, h: 270 }, brachiosaurus: { w: 480, h: 580 }, triceratops: { w: 440, h: 320 },
      hero: { w: HUMAN_W, h: HUMAN_H }, npc: { w: HUMAN_W, h: HUMAN_H }, portrait: { w: 360, h: 460 },
    },
  };
  cachedArt = art;
  return art;
}

/** Stats from the last createCreatureArt() call (null before first call). */
export function getCreatureArtStats(): CreatureArtStats | null { return cachedStats; }
/** Frame counts / canvas sizes / heights metadata (null before first call). */
export function getCreatureArtMeta(): CreatureArtMeta | null { return cachedMeta; }
