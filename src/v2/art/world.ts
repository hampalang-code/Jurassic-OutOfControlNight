/**
 * v2.0 runtime world art — realistic cinematic 2.5D, 100% original procedural Canvas 2D.
 *
 * Exports `createWorldArt(): WorldArt` per `./contract.ts`:
 *   - `props`: one detailed, transparent-background sprite for every PROP_KEYS entry
 *     (84 keys in `../world/props`), painted bottom-anchored at (0.5, 0.92).
 *   - `grounds`: three full-map hand-painted canvases (ch1 2500×1400, ch2 2400×1350,
 *     ch3 2500×1400 ≈ 0.5 px per world unit) aligned with the map layouts in
 *     `../world/maps.ts`; the renderer stretches each ground to its world map size.
 *
 * Visual language: wet rainforest / storm night / sodium lamps / red emergency lights /
 * dawn. Painted gradients, value-noise mottling, bark / leaf / metal / rust / fabric
 * detail, contact shadows, wet specular highlights and film grain. No external images,
 * fonts, URLs or libraries are used anywhere. All shapes are painted from code.
 */
import type { ArtCanvas, WorldArt } from './contract';
import { PROP_KEYS, type PropKey } from '../world/props';
import { MAPS } from '../world/maps';

/* ================================================================== */
/* 0. Small utilities                                                  */
/* ================================================================== */

type C2D = CanvasRenderingContext2D;
type Pt = [number, number];
type DrawFn = (ctx: C2D, w: number, h: number) => void;

function hashSeed(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i += 1) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function seedOf(a: number, b: number, c: number): number {
  return (a * 131 + b * 17 + c * 7 + 3) >>> 0;
}

function rng(seed: number): () => number {
  let a = (seed >>> 0) || 1;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}
function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}
function smooth(t: number): number {
  return t * t * (3 - 2 * t);
}

function parseHex(hex: string): [number, number, number] {
  let h = hex.replace('#', '');
  if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}
function rgba(hex: string, a: number): string {
  const [r, g, b] = parseHex(hex);
  return `rgba(${r},${g},${b},${clamp(a, 0, 1)})`;
}
function mix(a: string, b: string, t: number): string {
  const [r1, g1, b1] = parseHex(a);
  const [r2, g2, b2] = parseHex(b);
  const k = clamp(t, 0, 1);
  const to = (n: number) => Math.round(n).toString(16).padStart(2, '0');
  return `#${to(lerp(r1, r2, k))}${to(lerp(g1, g2, k))}${to(lerp(b1, b2, k))}`;
}
function lighten(hex: string, t: number): string {
  return mix(hex, '#fff4dc', t);
}
function darken(hex: string, t: number): string {
  return mix(hex, '#040a09', t);
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, C2D] {
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  const ctx = cv.getContext('2d')!;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  return [cv, ctx];
}

/* ================================================================== */
/* 1. Palette — wet jungle, storm night, sodium & blood-red lights     */
/* ================================================================== */

const C = {
  // night / storm
  void: '#040909',
  deepNight: '#07110f',
  night: '#0b1a18',
  tealDeep: '#102a29',
  teal: '#173b39',
  tealMid: '#245552',
  tealLit: '#3c7772',
  mist: '#7fa7a1',
  fog: '#a9c2b9',
  // foliage
  leafVoid: '#06130d',
  leafDeep: '#0c2016',
  leafDark: '#143122',
  leafMid: '#214a2c',
  leaf: '#336238',
  leafLit: '#4f7f41',
  leafHi: '#7da150',
  leafSun: '#aebe64',
  moss: '#3d5a2c',
  mossLit: '#6f8a3e',
  // earth / path
  soilVoid: '#120f0c',
  soilDark: '#1d1712',
  soil: '#2c2319',
  mud: '#3b2e20',
  mudWet: '#261d14',
  mudLit: '#5c4931',
  path: '#5f4e36',
  pathLit: '#836c48',
  gravel: '#6f6a5c',
  gravelLit: '#96907f',
  // wood
  woodVoid: '#1c120c',
  woodDark: '#2c1d13',
  wood: '#4b3320',
  woodMid: '#6d4b2b',
  woodLit: '#94693f',
  woodHi: '#c0915c',
  woodGrey: '#6b6157',
  woodGreyLit: '#9a8f80',
  // metal / rust
  steelVoid: '#11191a',
  steelDark: '#1e2829',
  steel: '#3b4a4a',
  steelMid: '#5d6f6e',
  steelLit: '#8c9d99',
  steelHi: '#d3ded8',
  rustDark: '#3b1d12',
  rust: '#7a3a22',
  rustLit: '#b55a2e',
  rustHi: '#e08a4a',
  // concrete
  concreteDark: '#333b38',
  concrete: '#4e5854',
  concreteLit: '#78847d',
  concreteHi: '#a6b0a6',
  // interior
  cream: '#eae1ca',
  creamDim: '#c4b99f',
  creamDark: '#8f856d',
  bone: '#d9cdb0',
  boneShade: '#9c8f73',
  boneDark: '#5f5540',
  brassDark: '#5c3f18',
  brass: '#b1843a',
  brassLit: '#d9ab54',
  brassHi: '#ffe3a0',
  // lights
  sodium: '#ffb054',
  amber: '#ffc46b',
  amberDeep: '#e08a30',
  gold: '#ffe2a0',
  warmWhite: '#ffeccb',
  coolWhite: '#e2f0f4',
  moon: '#a8c8da',
  red: '#ff3a2a',
  redHot: '#ff7a5a',
  redDeep: '#a31f16',
  screenTeal: '#6fe0c0',
  screenAmber: '#ffc04a',
  // organic
  egg: '#d8ccb0',
  eggShade: '#a39472',
  eggSpeck: '#7a6a4c',
  blood: '#5c1a13',
  bloodDark: '#3a0f0b',
  // misc
  black: '#030606',
  white: '#f6f3e8',
  pine: '#1f3a2a',
  olive: '#5a5a34',
  oliveDark: '#38381f',
  oliveLit: '#8a8a52',
  khaki: '#a08a58',
  khakiDark: '#6b5a34',
  khakiLit: '#cbb47c',
  canvas: '#8d7f58',
  canvasDark: '#5e5438',
  canvasLit: '#b7a878',
  orange: '#c96a2c',
  orangeLit: '#ef9550',
} as const;

/* ================================================================== */
/* 2. Paths, gradients, basic paints                                   */
/* ================================================================== */

function lin(ctx: C2D, x0: number, y0: number, x1: number, y1: number, stops: [number, string][]): CanvasGradient {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  for (const [t, c] of stops) g.addColorStop(t, c);
  return g;
}
function rad(ctx: C2D, x: number, y: number, r0: number, r1: number, stops: [number, string][]): CanvasGradient {
  const g = ctx.createRadialGradient(x, y, r0, x, y, r1);
  for (const [t, c] of stops) g.addColorStop(t, c);
  return g;
}

function tracePoly(c: C2D, pts: Pt[], closed = true): void {
  if (!pts.length) return;
  c.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i += 1) c.lineTo(pts[i][0], pts[i][1]);
  if (closed) c.closePath();
}

function traceEllipse(c: C2D, cx: number, cy: number, rx: number, ry: number, rot = 0): void {
  c.ellipse(cx, cy, Math.max(0.01, rx), Math.max(0.01, ry), rot, 0, Math.PI * 2);
  c.closePath();
}

function traceRound(c: C2D, x: number, y: number, w: number, h: number, r: number): void {
  const rr = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
  c.moveTo(x + rr, y);
  c.arcTo(x + w, y, x + w, y + h, rr);
  c.arcTo(x + w, y + h, x, y + h, rr);
  c.arcTo(x, y + h, x, y, rr);
  c.arcTo(x, y, x + w, y, rr);
  c.closePath();
}

/** Catmull-Rom through points → array of sampled points. */
function curveSamples(pts: Pt[], steps = 10): Pt[] {
  const n = pts.length;
  if (n === 0) return [];
  if (n === 1) return [pts[0]];
  const out: Pt[] = [];
  const at = (i: number) => pts[Math.max(0, Math.min(n - 1, i))];
  const cr = (p0: number, p1: number, p2: number, p3: number, t: number) => {
    const t2 = t * t;
    const t3 = t2 * t;
    return 0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
  };
  for (let i = 0; i < n - 1; i += 1) {
    const p0 = at(i - 1);
    const p1 = at(i);
    const p2 = at(i + 1);
    const p3 = at(i + 2);
    for (let s = 0; s < steps; s += 1) {
      const t = s / steps;
      out.push([cr(p0[0], p1[0], p2[0], p3[0], t), cr(p0[1], p1[1], p2[1], p3[1], t)]);
    }
  }
  out.push(pts[n - 1]);
  return out;
}

/** Smooth closed/open curve through control points (Catmull-Rom → cubic bezier). */
function traceSmooth(c: C2D, pts: Pt[], closed = true, tension = 0.5): void {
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
  const at = (i: number): Pt => (closed ? pts[((i % n) + n) % n] : pts[Math.max(0, Math.min(n - 1, i))]);
  const k = tension / 3;
  c.moveTo(pts[0][0], pts[0][1]);
  const segs = closed ? n : n - 1;
  for (let i = 0; i < segs; i += 1) {
    const p0 = at(i - 1);
    const p1 = at(i);
    const p2 = at(i + 1);
    const p3 = at(i + 2);
    c.bezierCurveTo(
      p1[0] + (p2[0] - p0[0]) * k,
      p1[1] + (p2[1] - p0[1]) * k,
      p2[0] - (p3[0] - p1[0]) * k,
      p2[1] - (p3[1] - p1[1]) * k,
      p2[0],
      p2[1],
    );
  }
  if (closed) c.closePath();
}

/** Organic irregular blob (closed smooth path). */
function traceBlob(c: C2D, cx: number, cy: number, rx: number, ry: number, seed: number, wobble = 0.16, n = 12): void {
  const r = rng(seed * 7919 + 17);
  const pts: Pt[] = [];
  for (let i = 0; i < n; i += 1) {
    const a = (i / n) * Math.PI * 2;
    const k = 1 + (r() * 2 - 1) * wobble;
    pts.push([cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k]);
  }
  traceSmooth(c, pts, true, 0.55);
}

function fillPath(c: C2D, trace: (c: C2D) => void, fill: string | CanvasGradient | CanvasPattern, stroke?: string, lw = 1.5): void {
  c.beginPath();
  trace(c);
  c.fillStyle = fill;
  c.fill();
  if (stroke) {
    c.strokeStyle = stroke;
    c.lineWidth = lw;
    c.stroke();
  }
}

function strokeTrace(c: C2D, trace: (c: C2D) => void, color: string, lw = 1.5, alpha = 1): void {
  c.save();
  c.globalAlpha *= alpha;
  c.beginPath();
  trace(c);
  c.strokeStyle = color;
  c.lineWidth = lw;
  c.stroke();
  c.restore();
}

function clipTo(c: C2D, trace: (c: C2D) => void, body: (c: C2D) => void): void {
  c.save();
  c.beginPath();
  trace(c);
  c.clip();
  body(c);
  c.restore();
}

function traceRoundRectPath(x: number, y: number, w: number, h: number, r: number): (c: C2D) => void {
  return (c) => traceRound(c, x, y, w, h, r);
}

/** Soft ground contact shadow. */
function contactShadow(ctx: C2D, cx: number, cy: number, rx: number, ry: number, alpha = 0.58): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(1, Math.max(0.05, ry / rx));
  const g = ctx.createRadialGradient(0, 0, rx * 0.06, 0, 0, rx);
  g.addColorStop(0, `rgba(2,5,5,${alpha})`);
  g.addColorStop(0.42, `rgba(2,5,5,${alpha * 0.8})`);
  g.addColorStop(0.72, `rgba(2,5,5,${alpha * 0.38})`);
  g.addColorStop(1, 'rgba(2,5,5,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, rx, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** Additive practical-light halo. */
function glow(ctx: C2D, x: number, y: number, r: number, color: string, alpha = 0.75): void {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, rgba(color, alpha));
  g.addColorStop(0.28, rgba(color, alpha * 0.62));
  g.addColorStop(0.58, rgba(color, alpha * 0.24));
  g.addColorStop(0.82, rgba(color, alpha * 0.07));
  g.addColorStop(1, rgba(color, 0));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** Soft radial darkening / coloured wash inside a clip. */
function softEllipse(ctx: C2D, cx: number, cy: number, rx: number, ry: number, color: string, alpha: number): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(1, Math.max(0.02, ry / rx));
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
  g.addColorStop(0, rgba(color, alpha));
  g.addColorStop(0.55, rgba(color, alpha * 0.6));
  g.addColorStop(1, rgba(color, 0));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, rx, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function speckle(ctx: C2D, x: number, y: number, w: number, h: number, count: number, seed: number, colors: string[], rmin = 0.6, rmax = 2.2, alpha = 0.6): void {
  const r = rng(seed * 131 + 7);
  ctx.save();
  for (let i = 0; i < count; i += 1) {
    const px = x + r() * w;
    const py = y + r() * h;
    const rr = lerp(rmin, rmax, r() * r());
    ctx.globalAlpha = alpha * (0.35 + r() * 0.65);
    ctx.fillStyle = colors[Math.floor(r() * colors.length)];
    ctx.beginPath();
    ctx.ellipse(px, py, rr * (0.7 + r() * 0.9), rr, r() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/** Bright wet specular stroke. */
function wetLine(ctx: C2D, pts: Pt[], color = '#e8f6f6', lw = 2, alpha = 0.7, casing = 'rgba(3,8,8,0.55)'): void {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  traceSmooth(ctx, pts, false, 0.5);
  ctx.strokeStyle = casing;
  ctx.lineWidth = lw + 2.6;
  ctx.globalAlpha = alpha * 0.7;
  ctx.stroke();
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = color;
  ctx.lineWidth = lw;
  ctx.stroke();
  ctx.restore();
}

/* ================================================================== */
/* 3. Procedural textures (tileable value noise + grain)               */
/* ================================================================== */

const TEX = new Map<string, HTMLCanvasElement>();

/** Tileable fbm value-noise tile (grayscale). */
function fbmTile(seed: number, size = 128, cells = 4, octaves = 4): HTMLCanvasElement {
  const key = `fbm:${seed}:${size}:${cells}:${octaves}`;
  const hit = TEX.get(key);
  if (hit) return hit;
  const r = rng(seed);
  interface Layer {
    cells: number;
    data: Float32Array;
    amp: number;
  }
  const layers: Layer[] = [];
  let amp = 1;
  let total = 0;
  for (let o = 0; o < octaves; o += 1) {
    const cc = Math.min(64, cells * (1 << o));
    const data = new Float32Array(cc * cc);
    for (let i = 0; i < data.length; i += 1) data[i] = r();
    layers.push({ cells: cc, data, amp });
    total += amp;
    amp *= 0.5;
  }
  const [cv, c] = makeCanvas(size, size);
  const img = c.createImageData(size, size);
  for (let y = 0; y < size; y += 1) {
    const v = y / size;
    for (let x = 0; x < size; x += 1) {
      const u = x / size;
      let val = 0;
      for (const L of layers) {
        const gx = u * L.cells;
        const gy = v * L.cells;
        const x0 = Math.floor(gx);
        const y0 = Math.floor(gy);
        const fx = smooth(gx - x0);
        const fy = smooth(gy - y0);
        const xa = x0 % L.cells;
        const xb = (x0 + 1) % L.cells;
        const ya = y0 % L.cells;
        const yb = (y0 + 1) % L.cells;
        const v00 = L.data[ya * L.cells + xa];
        const v10 = L.data[ya * L.cells + xb];
        const v01 = L.data[yb * L.cells + xa];
        const v11 = L.data[yb * L.cells + xb];
        const a = lerp(v00, v10, fx);
        const b = lerp(v01, v11, fx);
        val += L.amp * lerp(a, b, fy);
      }
      val = clamp(val / total, 0, 1);
      const g = Math.round(val * 255);
      const i = (y * size + x) * 4;
      img.data[i] = g;
      img.data[i + 1] = g;
      img.data[i + 2] = g;
      img.data[i + 3] = 255;
    }
  }
  c.putImageData(img, 0, 0);
  TEX.set(key, cv);
  return cv;
}

/** Transparent film-grain tile (dark & light specks). */
function grainTile(seed: number, size = 160): HTMLCanvasElement {
  const key = `grain:${seed}:${size}`;
  const hit = TEX.get(key);
  if (hit) return hit;
  const [cv, c] = makeCanvas(size, size);
  const img = c.createImageData(size, size);
  const r = rng(seed);
  for (let i = 0; i < size * size; i += 1) {
    const p = i * 4;
    const v = r();
    const bright = r() > 0.5;
    img.data[p] = bright ? 255 : 0;
    img.data[p + 1] = bright ? 246 : 4;
    img.data[p + 2] = bright ? 226 : 8;
    img.data[p + 3] = Math.floor((0.25 + r() * 0.75) * 190 * (v < 0.35 ? 0.45 : 1));
  }
  c.putImageData(img, 0, 0);
  TEX.set(key, cv);
  return cv;
}

function patternOf(ctx: C2D, tile: HTMLCanvasElement, scale = 1, angle = 0, ox = 0, oy = 0): CanvasPattern {
  const pat = ctx.createPattern(tile, 'repeat')!;
  try {
    const m = new DOMMatrix();
    m.translateSelf(ox, oy);
    m.rotateSelf((angle * 180) / Math.PI);
    m.scaleSelf(scale, scale);
    pat.setTransform(m);
  } catch {
    /* older browsers: untiled pattern still works */
  }
  return pat;
}

interface NoiseOpts {
  seed?: number;
  alpha?: number;
  scale?: number;
  mode?: GlobalCompositeOperation;
  cells?: number;
  octaves?: number;
  angle?: number;
  ox?: number;
  oy?: number;
}

/** Overlay fbm noise (texture) over a rect. Typically called inside a clip or full-canvas. */
function noiseOver(ctx: C2D, x: number, y: number, w: number, h: number, opts: NoiseOpts = {}): void {
  const { seed = 7, alpha = 0.35, scale = 1, mode = 'overlay', cells = 4, octaves = 4, angle = 0, ox = 0, oy = 0 } = opts;
  ctx.save();
  ctx.globalCompositeOperation = mode;
  ctx.globalAlpha = alpha;
  ctx.fillStyle = patternOf(ctx, fbmTile(seed, 128, cells, octaves), scale, angle, ox, oy);
  ctx.fillRect(x, y, w, h);
  ctx.restore();
}

/** Texture overlay limited to already-painted pixels (sprites). */
function noiseAtop(ctx: C2D, w: number, h: number, opts: NoiseOpts = {}): void {
  const { seed = 7, alpha = 0.3, scale = 1, mode = 'overlay', cells = 4, octaves = 4 } = opts;
  ctx.save();
  ctx.globalCompositeOperation = mode === 'overlay' ? 'source-atop' : mode;
  ctx.globalAlpha = alpha;
  ctx.fillStyle = patternOf(ctx, fbmTile(seed, 128, cells, octaves), scale);
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
}

/** Final photographic finish for a sprite: grain + subtle warm/cool split + micro-contrast. */
function finishSprite(ctx: C2D, w: number, h: number, seed: number, grain = 0.15): void {
  ctx.save();
  ctx.globalCompositeOperation = 'source-atop';
  // soft colour mottle
  ctx.globalAlpha = 0.16;
  ctx.fillStyle = patternOf(ctx, fbmTile(seed + 3, 128, 3, 3), 2.2);
  ctx.fillRect(0, 0, w, h);
  // fine film grain
  ctx.globalAlpha = grain;
  ctx.fillStyle = patternOf(ctx, grainTile(seed, 160), 1);
  ctx.fillRect(0, 0, w, h);
  // cool shadow / warm highlight grade
  ctx.globalCompositeOperation = 'source-atop';
  ctx.globalAlpha = 0.1;
  ctx.fillStyle = lin(ctx, 0, 0, w, h, [
    [0, 'rgba(255,214,150,0.8)'],
    [0.45, 'rgba(255,255,255,0)'],
    [1, 'rgba(24,72,86,0.9)'],
  ]);
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
}

/* ================================================================== */
/* 4. Tube / branch helpers                                            */
/* ================================================================== */

function tubeEdges(pts: Pt[], r0: number, r1: number, steps = 12): { c: Pt[]; l: Pt[]; r: Pt[]; rad: number[] } {
  const c = curveSamples(pts, steps);
  const l: Pt[] = [];
  const r: Pt[] = [];
  const rad: number[] = [];
  for (let i = 0; i < c.length; i += 1) {
    const a = c[Math.max(0, i - 1)];
    const b = c[Math.min(c.length - 1, i + 1)];
    let tx = b[0] - a[0];
    let ty = b[1] - a[1];
    const len = Math.hypot(tx, ty) || 1;
    tx /= len;
    ty /= len;
    const rr = lerp(r0, r1, i / Math.max(1, c.length - 1));
    rad.push(rr);
    l.push([c[i][0] - ty * rr, c[i][1] + tx * rr]);
    r.push([c[i][0] + ty * rr, c[i][1] - tx * rr]);
  }
  return { c, l, r, rad };
}

function traceEdges(c: C2D, l: Pt[], r: Pt[]): void {
  c.moveTo(l[0][0], l[0][1]);
  for (let i = 1; i < l.length; i += 1) c.lineTo(l[i][0], l[i][1]);
  for (let i = r.length - 1; i >= 0; i -= 1) c.lineTo(r[i][0], r[i][1]);
  c.closePath();
}

/** Paint a rope / hose / cable with cylindrical shading and highlights. */
function drawRope(ctx: C2D, pts: Pt[], r0: number, r1: number, base: string, opts: { hi?: string; dark?: string; twist?: boolean; seed?: number } = {}): void {
  const { hi = lighten(base, 0.4), dark = darken(base, 0.55), twist = true, seed = 3 } = opts;
  const { c, l, r, rad } = tubeEdges(pts, r0, r1, 12);
  const minX = Math.min(...l.map((p) => p[0]), ...r.map((p) => p[0]));
  const maxX = Math.max(...l.map((p) => p[0]), ...r.map((p) => p[0]));
  fillPath(ctx, (cc) => traceEdges(cc, l, r), lin(ctx, minX, 0, maxX, 0, [
    [0, dark],
    [0.32, base],
    [0.5, hi],
    [0.68, base],
    [1, dark],
  ]));
  if (twist) {
    clipTo(ctx, (cc) => traceEdges(cc, l, r), (cc) => {
      const rr = rng(seed * 31 + 5);
      cc.strokeStyle = rgba(dark, 0.65);
      for (let i = 0; i < c.length; i += 2) {
        const p = c[i];
        const rr0 = rad[i];
        cc.lineWidth = 1 + rr() * 1.4;
        cc.beginPath();
        cc.moveTo(p[0] - rr0 * 0.9, p[1] - rr0 * 0.5);
        cc.lineTo(p[0] + rr0 * 0.9, p[1] + rr0 * 0.5);
        cc.stroke();
      }
      cc.strokeStyle = rgba(hi, 0.45);
      cc.lineWidth = Math.max(1, r0 * 0.28);
      cc.beginPath();
      traceSmooth(cc, l.map((p, i) => [p[0] + (r[i][0] - l[i][0]) * 0.36, p[1] + (r[i][1] - l[i][1]) * 0.36] as Pt), false, 0.5);
      cc.stroke();
    });
  }
}

/** Paint a generic branch/trunk with bark ridges. */
function drawBranch(
  ctx: C2D,
  pts: Pt[],
  r0: number,
  r1: number,
  opts: { base?: string; dark?: string; hi?: string; bark?: number; seed?: number; moss?: number } = {},
): void {
  const { base = C.wood, dark = C.woodVoid, hi = C.woodHi, bark = 0.7, seed = 5, moss = 0.25 } = opts;
  const { c, l, r, rad } = tubeEdges(pts, r0, r1, 12);
  const minX = Math.min(...l.map((p) => p[0]), ...r.map((p) => p[0]));
  const maxX = Math.max(...l.map((p) => p[0]), ...r.map((p) => p[0]));
  // silhouette
  fillPath(ctx, (cc) => traceEdges(cc, l, r), lin(ctx, minX, 0, maxX, 0, [
    [0, dark],
    [0.22, darken(base, 0.35)],
    [0.42, base],
    [0.58, mix(base, hi, 0.55)],
    [0.78, base],
    [1, dark],
  ]));
  clipTo(ctx, (cc) => traceEdges(cc, l, r), (cc) => {
    const rr = rng(seed * 97 + 11);
    // bark ridges following the trunk direction
    const n = Math.max(4, Math.floor(c.length * 0.5));
    for (let k = 0; k < n; k += 1) {
      const t = (k + rr() * 0.7) / n;
      const side = rr() * 2 - 1;
      const ridge: Pt[] = [];
      const segs = Math.min(c.length - 1, Math.max(3, Math.floor(c.length * 0.5)));
      const start = Math.floor(rr() * Math.max(1, c.length - segs));
      for (let i = start; i < Math.min(c.length, start + segs); i += 1) {
        const p = c[i];
        const a = c[Math.max(0, i - 1)];
        const b = c[Math.min(c.length - 1, i + 1)];
        let tx = b[0] - a[0];
        let ty = b[1] - a[1];
        const len = Math.hypot(tx, ty) || 1;
        tx /= len;
        ty /= len;
        const off = side * rad[i] * (0.72 + 0.18 * Math.sin(i * 0.9 + k));
        ridge.push([p[0] - ty * off, p[1] + tx * off]);
      }
      if (ridge.length < 2) continue;
      const isHi = rr() > 0.58;
      cc.strokeStyle = isHi ? rgba(hi, 0.4 * bark) : rgba(dark, 0.72 * bark);
      cc.lineWidth = 1.2 + rr() * (rad[0] * 0.12 + 1.4);
      cc.beginPath();
      traceSmooth(cc, ridge, false, 0.5);
      cc.stroke();
    }
    // knots
    for (let k = 0; k < Math.max(1, Math.floor(rad[0] * 0.09)); k += 1) {
      const i = Math.floor(rr() * (c.length - 1));
      const p = c[i];
      const kx = p[0] + (rr() * 2 - 1) * rad[i] * 0.4;
      const ky = p[1] + (rr() * 2 - 1) * rad[i] * 0.35;
      cc.fillStyle = rgba(dark, 0.8);
      cc.beginPath();
      cc.ellipse(kx, ky, rad[i] * 0.16, rad[i] * 0.22, rr(), 0, Math.PI * 2);
      cc.fill();
      cc.strokeStyle = rgba(hi, 0.35);
      cc.lineWidth = 1.4;
      cc.beginPath();
      cc.ellipse(kx, ky, rad[i] * 0.16 + 2.4, rad[i] * 0.22 + 2.4, rr(), 0, Math.PI * 2);
      cc.stroke();
    }
    // moss
    if (moss > 0) {
      for (let k = 0; k < Math.ceil(rad[0] * 0.12 * moss); k += 1) {
        const i = Math.floor(rr() * c.length);
        const p = c[i];
        const mx = p[0] + (rr() * 2 - 1) * rad[i] * 0.5;
        const my = p[1] + (rr() * 2 - 1) * rad[i] * 0.4;
        const mr = rad[i] * (0.22 + rr() * 0.24);
        softEllipse(cc, mx, my, mr, mr * 0.7, C.moss, 0.75);
        softEllipse(cc, mx - mr * 0.2, my - mr * 0.2, mr * 0.55, mr * 0.4, C.mossLit, 0.55);
      }
    }
    // wet highlight streak on the lit side
    const hl: Pt[] = [];
    for (let i = 1; i < c.length - 1; i += 1) {
      const p = c[i];
      hl.push([p[0] + (l[i][0] - p[0]) * 0.52, p[1] + (l[i][1] - p[1]) * 0.52]);
    }
    if (hl.length > 2) {
      cc.strokeStyle = rgba('#f4e6c8', 0.3);
      cc.lineWidth = Math.max(1.4, r0 * 0.12);
      cc.beginPath();
      traceSmooth(cc, hl, false, 0.5);
      cc.stroke();
    }
  });
}

/* ================================================================== */
/* 5. Leaves, foliage clouds, grass                                    */
/* ================================================================== */

interface Tone {
  base: string;
  mid: string;
  lit: string;
  hi: string;
}

const TONES_JUNGLE: Tone[] = [
  { base: '#06140d', mid: '#0b2116', lit: '#12301d', hi: '#1b4026' },
  { base: '#0a1e14', mid: '#123120', lit: '#1d4529', hi: '#2a5833' },
  { base: '#102a1b', mid: '#1d4228', lit: '#2e5c34', hi: '#43763f' },
  { base: '#193b25', mid: '#2b5733', lit: '#42763e', hi: '#5f914a' },
  { base: '#264f2e', mid: '#3e6e3c', lit: '#5d8a47', hi: '#86a955' },
  { base: '#3a6537', mid: '#578547', lit: '#7da155', hi: '#b2c271' },
];

const TONES_FERN: Tone[] = [
  { base: '#0a1e13', mid: '#153522', lit: '#21492c', hi: '#2f5c36' },
  { base: '#143222', mid: '#224c2f', lit: '#33663b', hi: '#4a8046' },
  { base: '#204a2d', mid: '#36683a', lit: '#4f8542', hi: '#72a250' },
  { base: '#356236', mid: '#527f44', lit: '#78a252', hi: '#a8c06a' },
];

const TONES_PALM: Tone[] = [
  { base: '#0d2417', mid: '#1a3d26', lit: '#2a5733', hi: '#3d703e' },
  { base: '#173a24', mid: '#295a33', lit: '#407a3f', hi: '#5f964a' },
  { base: '#29522e', mid: '#44763f', lit: '#69964c', hi: '#95b45c' },
  { base: '#4a6d38', mid: '#6d9147', lit: '#9bb65a', hi: '#c9cf7c' },
];

const TONES_BAMBOO: Tone[] = [
  { base: '#1a3320', mid: '#2c4f2c', lit: '#446d38', hi: '#5f8745' },
  { base: '#36592f', mid: '#557b3c', lit: '#7d9d4c', hi: '#a9bc64' },
  { base: '#667d3f', mid: '#8fa34f', lit: '#b5c56a', hi: '#d8dc90' },
];

/** Single realistic leaf with gradient, midrib and optional wet highlight. */
function leaf(
  ctx: C2D,
  x: number,
  y: number,
  len: number,
  wid: number,
  ang: number,
  bend: number,
  tone: Tone,
  opts: { alpha?: number; vein?: boolean; glint?: boolean; tipHi?: string } = {},
): void {
  const { alpha = 1, vein = true, glint = false, tipHi } = opts;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(ang);
  ctx.globalAlpha *= alpha;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.bezierCurveTo(len * 0.2, -wid, len * 0.62, -wid * 0.95 + bend * 0.4, len, bend);
  ctx.bezierCurveTo(len * 0.68, wid * 0.82 + bend * 0.45, len * 0.22, wid, 0, 0);
  ctx.closePath();
  const g = ctx.createLinearGradient(0, 0, len, bend);
  g.addColorStop(0, tone.base);
  g.addColorStop(0.4, tone.mid);
  g.addColorStop(0.76, tone.lit);
  g.addColorStop(1, tipHi ?? tone.hi);
  ctx.fillStyle = g;
  ctx.fill();
  if (vein) {
    ctx.strokeStyle = rgba(tone.hi, 0.34);
    ctx.lineWidth = Math.max(0.6, wid * 0.13);
    ctx.beginPath();
    ctx.moveTo(len * 0.06, 0);
    ctx.quadraticCurveTo(len * 0.5, bend * 0.3, len * 0.92, bend * 0.86);
    ctx.stroke();
    // highlight along the lit edge
    ctx.strokeStyle = rgba('#f6edc4', 0.22);
    ctx.lineWidth = Math.max(0.6, wid * 0.1);
    ctx.beginPath();
    ctx.moveTo(len * 0.14, -wid * 0.72);
    ctx.quadraticCurveTo(len * 0.56, -wid * 0.72 + bend * 0.3, len * 0.9, bend * 0.9 - wid * 0.16);
    ctx.stroke();
  }
  if (glint) {
    ctx.fillStyle = 'rgba(232,248,240,0.72)';
    ctx.beginPath();
    ctx.ellipse(len * 0.6, -wid * 0.24 + bend * 0.5, len * 0.1, wid * 0.12, 0.4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

interface CloudOpts {
  tones?: Tone[];
  count?: number;
  len?: number;
  wid?: number;
  under?: number;
  seed?: number;
  glints?: number;
  alpha?: number;
  droop?: number;
  light?: [number, number];
  rim?: string;
}

/** Dense painted foliage cloud: dark under-mass + many layered leaves + wet glints. */
function foliageCloud(ctx: C2D, cx: number, cy: number, rx: number, ry: number, seed: number, opts: CloudOpts = {}): void {
  const {
    tones = TONES_JUNGLE,
    count = Math.round(70 + (rx + ry) * 0.22),
    len = Math.max(16, Math.min(42, Math.min(rx, ry) * 0.46)),
    wid = len * 0.34,
    under = 0.95,
    glints = 7,
    alpha = 1,
    droop = 0,
    light = [-0.55, -0.85],
    rim = '#e9d9a8',
  } = opts;
  const r = rng(seed * 1337 + 19);
  const li = Math.hypot(light[0], light[1]) || 1;
  const lx = light[0] / li;
  const ly = light[1] / li;
  ctx.save();
  ctx.globalAlpha *= alpha;
  // deep shadowed mass under the leaves
  if (under > 0) {
    const g = rad(ctx, cx - rx * 0.12, cy - ry * 0.16, rx * 0.08, Math.max(rx, ry) * 1.12, [
      [0, rgba(tones[0].mid, under)],
      [0.55, rgba(tones[0].base, under * 0.94)],
      [0.86, rgba(tones[0].base, under * 0.5)],
      [1, rgba(tones[0].base, 0)],
    ]);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(1, ry / rx);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, rx * 0.94, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    // solid irregular dark core
    fillPath(ctx, (c) => traceBlob(c, cx, cy + ry * 0.04, rx * 0.8, ry * 0.78, seed + 3, 0.2, 13), rgba(tones[0].base, Math.min(0.97, under)));
  }
  // generate leaves
  interface L {
    x: number;
    y: number;
    len: number;
    wid: number;
    ang: number;
    bend: number;
    score: number;
    t: number;
    glint: boolean;
  }
  const leaves: L[] = [];
  for (let i = 0; i < count; i += 1) {
    const a = r() * Math.PI * 2;
    const d = Math.sqrt(r()) * 0.94;
    const x = cx + Math.cos(a) * rx * d;
    const y = cy + Math.sin(a) * ry * d;
    const nx = (x - cx) / Math.max(1, rx);
    const ny = (y - cy) / Math.max(1, ry);
    const score = clamp(0.5 - 0.52 * (nx * lx + ny * ly) + (r() - 0.5) * 0.5, 0, 1);
    const ang = Math.atan2(y - cy + ry * 0.32, x - cx + rx * 0.12) + (r() - 0.5) * 1.3;
    const ll = len * (0.66 + r() * 0.72);
    leaves.push({
      x,
      y,
      len: ll,
      wid: ll * (0.26 + r() * 0.14),
      ang,
      bend: (r() - 0.5) * ll * 0.36 + droop * ll,
      score,
      t: Math.min(tones.length - 1, Math.floor(score * tones.length + (r() - 0.5) * 0.9 + 0.01)),
      glint: false,
    });
  }
  leaves.sort((a, b) => a.score - b.score);
  for (let i = 0; i < leaves.length; i += 1) {
    const L = leaves[i];
    const tone = tones[clamp(L.t, 0, tones.length - 1)];
    leaf(ctx, L.x, L.y, L.len, L.wid, L.ang, L.bend, tone, { alpha: 0.86 + r() * 0.14, vein: L.len > 16, glint: false });
  }
  // lit rim leaves on the light side
  for (let i = 0; i < Math.min(18, Math.round(count * 0.16)); i += 1) {
    const a = -Math.PI * 0.95 + r() * Math.PI * 0.7;
    const d = 0.66 + r() * 0.34;
    const x = cx + Math.cos(a) * rx * d;
    const y = cy + Math.sin(a) * ry * d;
    const ll = len * (0.72 + r() * 0.45);
    const tone = tones[tones.length - 1 - Math.floor(r() * 2)];
    leaf(ctx, x, y, ll, ll * 0.3, a + (r() - 0.5) * 0.9, (r() - 0.5) * ll * 0.3, tone, { alpha: 0.95, vein: true, glint: r() > 0.55, tipHi: rim });
  }
  // wet glints
  for (let i = 0; i < glints; i += 1) {
    const a = r() * Math.PI * 2;
    const d = Math.sqrt(r()) * 0.8;
    const x = cx + Math.cos(a) * rx * d;
    const y = cy + Math.sin(a) * ry * d;
    ctx.fillStyle = `rgba(230,246,242,${0.35 + r() * 0.45})`;
    ctx.beginPath();
    ctx.ellipse(x, y, 1.2 + r() * 1.8, 0.8 + r() * 1.1, r() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/** Grass blades emerging from a base point. */
function grassBlades(
  ctx: C2D,
  bx: number,
  by: number,
  spread: number,
  count: number,
  height: number,
  seed: number,
  palette: string[],
  opts: { lw?: number; lean?: number; alpha?: number } = {},
): void {
  const { lw = 2.2, lean = 0.5, alpha = 1 } = opts;
  const r = rng(seed * 53 + 7);
  ctx.save();
  ctx.globalAlpha *= alpha;
  for (let i = 0; i < count; i += 1) {
    const x0 = bx + (r() * 2 - 1) * spread * 0.5;
    const h = height * (0.45 + r() * 0.75);
    const dir = (r() * 2 - 1) * lean + (x0 - bx) / Math.max(1, spread) * 0.8;
    const tipX = x0 + dir * h * 0.62;
    const tipY = by - h;
    const w = lw * (0.7 + r() * 0.8);
    const col = palette[Math.floor(r() * palette.length)];
    const g = ctx.createLinearGradient(x0, by, tipX, tipY);
    g.addColorStop(0, darken(col, 0.55));
    g.addColorStop(0.45, col);
    g.addColorStop(1, lighten(col, 0.32));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(x0 - w, by);
    ctx.quadraticCurveTo(x0 - w * 0.5 + (tipX - x0) * 0.4, by - h * 0.62, tipX, tipY);
    ctx.quadraticCurveTo(x0 + w * 0.8 + (tipX - x0) * 0.36, by - h * 0.56, x0 + w, by);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

/** Short dense ground cover / moss tuft. */
function groundCover(ctx: C2D, cx: number, cy: number, rx: number, ry: number, seed: number, tones: Tone[] = TONES_FERN): void {
  const r = rng(seed * 71 + 3);
  const n = Math.max(10, Math.round(rx * 0.9));
  for (let i = 0; i < n; i += 1) {
    const a = r() * Math.PI * 2;
    const d = Math.sqrt(r());
    const x = cx + Math.cos(a) * rx * d;
    const y = cy + Math.sin(a) * ry * d;
    const ll = 10 + r() * 16;
    leaf(ctx, x, y, ll, ll * 0.36, -Math.PI * 0.5 + (r() - 0.5) * 2.2, (r() - 0.5) * 5, tones[Math.floor(r() * tones.length)], { alpha: 0.9, vein: false });
  }
}

/* ================================================================== */
/* 6. Prop registry                                                    */
/* ================================================================== */

interface PropSpec {
  w: number;
  h: number;
  draw: DrawFn;
}
const PROPS: Partial<Record<PropKey, PropSpec>> = {};

function prop(key: PropKey, w: number, h: number, draw: DrawFn): void {
  PROPS[key] = { w, h, draw };
}

/* ================================================================== */
/* 7. VEGETATION & TERRAIN (13)                                        */
/* ================================================================== */

prop('tree_large', 580, 740, (ctx, w, h) => {
  const baseY = h * 0.92;
  contactShadow(ctx, w * 0.5, baseY + 6, 168, 30, 0.62);
  // ground plants at base
  for (let i = 0; i < 9; i += 1) {
    const a = -Math.PI * 0.9 + (i / 8) * Math.PI * 0.8;
    const r = rng(900 + i);
    leaf(ctx, w * 0.5 + Math.cos(a) * 62, baseY - 8 + r() * 6, 48 + r() * 30, 14 + r() * 8, a, r() * 8, TONES_FERN[2 + (i % 2)], { alpha: 0.95 });
  }
  grassBlades(ctx, w * 0.36, baseY - 2, 56, 22, 54, 31, [C.leafMid, C.leaf, C.leafLit, C.leafHi], { lw: 2.6 });
  grassBlades(ctx, w * 0.66, baseY - 2, 52, 20, 46, 37, [C.leafDark, C.leafMid, C.leaf, C.leafLit], { lw: 2.4 });

  // ---- back canopy ----
  foliageCloud(ctx, w * 0.42, 258, 210, 158, 11, { tones: TONES_JUNGLE.slice(0, 4), count: 72, under: 0.94, glints: 2, alpha: 0.96 });
  foliageCloud(ctx, w * 0.7, 240, 176, 142, 12, { tones: TONES_JUNGLE.slice(0, 4), count: 60, under: 0.94, glints: 2, alpha: 0.96 });
  foliageCloud(ctx, w * 0.52, 150, 190, 126, 13, { tones: TONES_JUNGLE.slice(0, 4), count: 64, under: 0.94, glints: 2 });
  foliageCloud(ctx, w * 0.28, 150, 140, 108, 14, { tones: TONES_JUNGLE.slice(0, 4), count: 46, under: 0.94, glints: 2 });

  // ---- trunk, roots & main limbs ----
  // buttress roots
  const rootDefs: [Pt[], number, number][] = [
    [[[290, 630], [234, 652], [172, 674], [130, 686]], 34, 9],
    [[[292, 632], [350, 654], [412, 672], [452, 684]], 32, 9],
    [[[276, 636], [240, 668], [216, 690], [198, 706]], 24, 7],
    [[[310, 634], [356, 668], [384, 690], [404, 704]], 24, 7],
    [[[284, 648], [270, 678], [262, 700]], 20, 6],
    [[[306, 646], [322, 676], [332, 700]], 20, 6],
  ];
  for (let i = 0; i < rootDefs.length; i += 1) {
    const [pts, r0, r1] = rootDefs[i];
    drawBranch(ctx, pts, r0, r1, { base: C.wood, dark: C.woodVoid, hi: C.woodLit, bark: 0.85, seed: 60 + i, moss: 0.9 });
  }
  // main trunk
  drawBranch(ctx, [[288, 642], [292, 560], [282, 470], [272, 390], [276, 320], [286, 268]], 62, 34, {
    base: C.wood,
    dark: C.woodVoid,
    hi: C.woodHi,
    bark: 1,
    seed: 21,
    moss: 1.2,
  });
  // moss cushions on the trunk
  for (const [mx, my, mr] of [[256, 520, 26], [320, 476, 20], [266, 404, 22], [318, 590, 18]] as const) {
    softEllipse(ctx, mx, my, mr, mr * 0.72, C.moss, 0.85);
    softEllipse(ctx, mx - mr * 0.22, my - mr * 0.25, mr * 0.5, mr * 0.32, C.mossLit, 0.6);
    speckle(ctx, mx - mr, my - mr * 0.6, mr * 2, mr * 1.2, 14, mx + my, [C.mossLit, C.leafHi, C.moss], 0.8, 2.2, 0.5);
  }
  // vines spiralling up the trunk
  for (let v = 0; v < 3; v += 1) {
    const r = rng(120 + v);
    const vp: Pt[] = [];
    for (let k = 0; k <= 7; k += 1) {
      const y = 620 - k * 46;
      vp.push([292 + Math.sin(k * 0.9 + v * 2.1) * (52 - k * 2.6) + (r() - 0.5) * 8, y]);
    }
    drawRope(ctx, vp, 5, 2.4, '#2b4a2c', { hi: '#7fa457', dark: '#0d1e13', twist: false, seed: 33 + v });
    for (let k = 1; k < vp.length - 1; k += 2) {
      const [vx, vy] = vp[k];
      leaf(ctx, vx, vy, 22 + r() * 10, 8, (r() - 0.5) * 2, 4, TONES_JUNGLE[3 + (k % 2)], { vein: true });
    }
  }

  // main limbs
  const limbs: [Pt[], number, number][] = [
    [[[280, 330], [236, 286], [180, 258], [128, 246]], 26, 8],
    [[[282, 322], [330, 280], [386, 256], [440, 252]], 26, 8],
    [[[276, 300], [256, 236], [242, 190], [244, 152]], 22, 7],
    [[[284, 296], [312, 230], [344, 180], [372, 144]], 22, 7],
    [[[280, 360], [214, 344], [164, 330], [116, 322]], 18, 5],
    [[[286, 356], [356, 342], [414, 332], [462, 320]], 18, 5],
  ];
  for (let i = 0; i < limbs.length; i += 1) {
    const [pts, r0, r1] = limbs[i];
    drawBranch(ctx, pts, r0, r1, { base: C.wood, dark: C.woodVoid, hi: C.woodLit, bark: 0.8, seed: 80 + i, moss: 0.5 });
  }

  // ---- mid & front canopy ----
  foliageCloud(ctx, w * 0.34, 214, 152, 118, 21, { tones: TONES_JUNGLE.slice(1, 6), count: 62, under: 0.9, glints: 5, len: 34 });
  foliageCloud(ctx, w * 0.68, 204, 152, 116, 22, { tones: TONES_JUNGLE.slice(1, 6), count: 58, under: 0.9, glints: 5, len: 34 });
  foliageCloud(ctx, w * 0.5, 128, 168, 104, 23, { tones: TONES_JUNGLE.slice(2, 6), count: 70, under: 0.86, glints: 7, len: 32 });
  foliageCloud(ctx, w * 0.24, 116, 112, 88, 24, { tones: TONES_JUNGLE.slice(2, 6), count: 48, under: 0.86, glints: 5, len: 30 });
  foliageCloud(ctx, w * 0.76, 122, 112, 86, 25, { tones: TONES_JUNGLE.slice(2, 6), count: 48, under: 0.86, glints: 5, len: 30 });
  foliageCloud(ctx, w * 0.5, 222, 128, 76, 26, { tones: TONES_JUNGLE.slice(3), count: 44, under: 0.8, glints: 6, len: 32, alpha: 0.96 });
  foliageCloud(ctx, w * 0.34, 168, 92, 62, 27, { tones: TONES_JUNGLE.slice(4), count: 30, under: 0.74, glints: 5, len: 28 });
  foliageCloud(ctx, w * 0.64, 156, 90, 60, 28, { tones: TONES_JUNGLE.slice(4), count: 30, under: 0.74, glints: 5, len: 28 });

  // hanging vines / lianas from the crown
  for (const [vx, vy, len, sway, seed] of [[132, 286, 150, -16, 5], [452, 284, 170, 18, 6], [206, 300, 96, -8, 7], [382, 296, 104, 9, 8]] as const) {
    const r = rng(seed * 17 + 3);
    const pts: Pt[] = [[vx, vy], [vx + sway * 0.4, vy + len * 0.4], [vx + sway, vy + len * 0.78], [vx + sway * 1.2, vy + len]];
    drawRope(ctx, pts, 3.6, 1.6, '#33472b', { hi: '#8aa55a', dark: '#0e1c11', twist: false, seed });
    for (let k = 1; k <= 5; k += 1) {
      const t = k / 5;
      const px = vx + sway * t + (k % 2 ? 9 : -8) + (r() - 0.5) * 6;
      const py = vy + len * t;
      leaf(ctx, px, py, 17 + r() * 10, 7, (k % 2 ? 0.6 : 2.5) + (r() - 0.5) * 0.6, 4, TONES_JUNGLE[k % 2 ? 4 : 3], { vein: true });
      leaf(ctx, px + 3, py + 9, 14, 6, 1.2 + r(), 3, TONES_JUNGLE[3], { vein: false });
    }
  }
  // fireflies / wet glints
  for (const [gx, gy] of [[150, 140], [420, 180], [310, 90], [250, 240], [480, 130]] as const) {
    ctx.fillStyle = 'rgba(240,250,235,0.8)';
    ctx.beginPath();
    ctx.ellipse(gx, gy, 2.4, 1.6, 0.4, 0, Math.PI * 2);
    ctx.fill();
  }
  softEllipse(ctx, w * 0.5, 700, 150, 34, '#020605', 0.5);
  finishSprite(ctx, w, h, 101, 0.16);
});

prop('tree_canopy', 700, 780, (ctx, w, h) => {
  const baseY = h * 0.92;
  contactShadow(ctx, w * 0.5, baseY + 4, 230, 32, 0.62);
  // dark trunk stub & roots deep in the shade
  drawBranch(ctx, [[350, baseY + 6], [346, 690], [352, 640], [360, 590]], 58, 40, { base: C.woodDark, dark: C.woodVoid, hi: C.wood, bark: 0.8, seed: 31, moss: 0.7 });
  for (let i = 0; i < 7; i += 1) {
    const a = -Math.PI * 0.86 + (i / 6) * Math.PI * 0.72;
    const r = rng(500 + i);
    leaf(ctx, 350 + Math.cos(a) * 60, baseY - 8 + r() * 8, 46 + r() * 26, 16 + r() * 8, a, r() * 8, TONES_FERN[1 + (i % 2)], { alpha: 0.95 });
  }
  // deep under-canopy mass
  foliageCloud(ctx, 350, 400, 320, 260, 41, { tones: TONES_JUNGLE.slice(0, 3), count: 130, under: 0.97, glints: 2, len: 42, alpha: 0.97 });
  foliageCloud(ctx, 180, 360, 170, 170, 42, { tones: TONES_JUNGLE.slice(0, 3), count: 76, under: 0.96, glints: 2, len: 40 });
  foliageCloud(ctx, 530, 350, 176, 174, 43, { tones: TONES_JUNGLE.slice(0, 3), count: 78, under: 0.96, glints: 2, len: 40 });
  foliageCloud(ctx, 350, 210, 280, 160, 44, { tones: TONES_JUNGLE.slice(0, 3), count: 110, under: 0.96, glints: 2, len: 40 });

  // visible spreading limbs
  const limbs: [Pt[], number, number][] = [
    [[[350, 610], [300, 520], [220, 448], [120, 402]], 34, 10],
    [[[350, 610], [402, 520], [482, 444], [584, 398]], 34, 10],
    [[[350, 590], [340, 460], [326, 360], [300, 282]], 28, 9],
    [[[354, 590], [382, 468], [402, 372], [432, 292]], 28, 9],
    [[[350, 620], [268, 596], [190, 566], [118, 548]], 22, 6],
    [[[352, 620], [438, 594], [518, 564], [590, 540]], 22, 6],
  ];
  for (let i = 0; i < limbs.length; i += 1) {
    const [pts, r0, r1] = limbs[i];
    drawBranch(ctx, pts, r0, r1, { base: C.woodDark, dark: C.woodVoid, hi: C.woodLit, bark: 0.85, seed: 70 + i, moss: 0.6 });
  }

  // mid & lit crown
  foliageCloud(ctx, 210, 310, 180, 138, 45, { tones: TONES_JUNGLE.slice(1), count: 92, under: 0.92, glints: 8, len: 40 });
  foliageCloud(ctx, 500, 302, 186, 140, 46, { tones: TONES_JUNGLE.slice(1), count: 92, under: 0.92, glints: 8, len: 40 });
  foliageCloud(ctx, 350, 170, 236, 138, 47, { tones: TONES_JUNGLE.slice(2), count: 118, under: 0.9, glints: 12, len: 40 });
  foliageCloud(ctx, 160, 190, 140, 110, 48, { tones: TONES_JUNGLE.slice(2), count: 64, under: 0.88, glints: 8, len: 38 });
  foliageCloud(ctx, 552, 188, 142, 110, 49, { tones: TONES_JUNGLE.slice(2), count: 64, under: 0.88, glints: 8, len: 38 });
  foliageCloud(ctx, 350, 106, 168, 86, 50, { tones: TONES_JUNGLE.slice(3), count: 78, under: 0.82, glints: 12, len: 36 });
  foliageCloud(ctx, 250, 172, 110, 76, 51, { tones: TONES_JUNGLE.slice(4), count: 42, under: 0.76, glints: 7, len: 34 });
  foliageCloud(ctx, 452, 160, 112, 76, 52, { tones: TONES_JUNGLE.slice(4), count: 42, under: 0.76, glints: 7, len: 34 });
  foliageCloud(ctx, 350, 282, 160, 74, 53, { tones: TONES_JUNGLE.slice(3), count: 54, under: 0.84, glints: 8, len: 38 });

  // lianas hanging from the underside
  for (const [vx, vy, len, sway, seed] of [[96, 480, 170, -12, 4], [610, 470, 190, 14, 5], [206, 500, 120, -8, 6], [500, 506, 130, 9, 7], [350, 520, 150, 4, 8]] as const) {
    const r = rng(seed * 19 + 1);
    const pts: Pt[] = [[vx, vy], [vx + sway * 0.4, vy + len * 0.42], [vx + sway, vy + len * 0.8], [vx + sway * 1.15, vy + len]];
    drawRope(ctx, pts, 4.2, 1.8, '#2c4428', { hi: '#87a459', dark: '#0c1a10', twist: false, seed });
    for (let k = 1; k <= 6; k += 1) {
      const t = k / 6;
      const px = vx + sway * t + (k % 2 ? 10 : -9) + (r() - 0.5) * 7;
      const py = vy + len * t;
      leaf(ctx, px, py, 20 + r() * 11, 8, (k % 2 ? 0.7 : 2.5) + (r() - 0.5) * 0.6, 5, TONES_JUNGLE[k % 2 ? 4 : 3], { vein: true });
      leaf(ctx, px + 2, py + 10, 15, 6, 1.3 + r(), 3, TONES_JUNGLE[3], { vein: false });
    }
  }
  // light shafts & glints
  for (let i = 0; i < 16; i += 1) {
    const r = rng(600 + i);
    const x = 120 + r() * 470;
    const y = 100 + r() * 260;
    ctx.fillStyle = `rgba(240,250,232,${0.3 + r() * 0.45})`;
    ctx.beginPath();
    ctx.ellipse(x, y, 2 + r() * 2.4, 1.2 + r() * 1.4, r() * 3, 0, Math.PI * 2);
    ctx.fill();
  }
  softEllipse(ctx, 350, 720, 260, 44, '#020605', 0.55);
  finishSprite(ctx, w, h, 102, 0.16);
});

prop('palm', 420, 580, (ctx, w, h) => {
  const baseY = h * 0.92;
  contactShadow(ctx, 206, baseY + 4, 126, 24, 0.58);
  // base ferns / grass
  for (let i = 0; i < 8; i += 1) {
    const a = -Math.PI * 0.9 + (i / 7) * Math.PI * 0.8;
    const r = rng(310 + i);
    leaf(ctx, 204 + Math.cos(a) * 42, baseY - 4 + r() * 5, 42 + r() * 26, 13 + r() * 7, a, r() * 7, TONES_FERN[2 + (i % 2)], { alpha: 0.95 });
  }
  grassBlades(ctx, 190, baseY - 2, 54, 18, 44, 12, [C.leafMid, C.leaf, C.leafLit], { lw: 2.4 });
  // curved ringed trunk
  const trunkPts: Pt[] = [[210, baseY - 4], [196, 452], [178, 386], [172, 318], [184, 258], [204, 208], [214, 176]];
  const { l, r: trR } = tubeEdges(trunkPts, 25, 14, 12);
  const minX = Math.min(...l.map((p) => p[0]), ...trR.map((p) => p[0]));
  const maxX = Math.max(...l.map((p) => p[0]), ...trR.map((p) => p[0]));
  fillPath(ctx, (c) => traceEdges(c, l, trR), lin(ctx, minX, 0, maxX, 0, [
    [0, '#231a12'],
    [0.22, '#4a3a28'],
    [0.44, '#8a7656'],
    [0.6, '#b29a72'],
    [0.8, '#5c4a34'],
    [1, '#221810'],
  ]));
  clipTo(ctx, (c) => traceEdges(c, l, trR), (c) => {
    // ring bands
    const rr = rng(44);
    for (let i = 0; i < 16; i += 1) {
      const t = i / 15;
      const y = baseY - 20 - t * 450;
      const x = 208 - t * 26 + Math.sin(t * 3.4) * 16;
      c.strokeStyle = rgba('#1c140d', 0.72);
      c.lineWidth = 3 + rr() * 2;
      c.beginPath();
      c.moveTo(x - 34, y + 3);
      c.quadraticCurveTo(x, y + 11, x + 34, y + 1);
      c.stroke();
      c.strokeStyle = rgba('#d0b588', 0.34);
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(x - 30, y - 1);
      c.quadraticCurveTo(x, y + 6, x + 28, y - 3);
      c.stroke();
    }
    // bark fibres
    for (let i = 0; i < 18; i += 1) {
      const x = 176 + rr() * 46;
      c.strokeStyle = rr() > 0.5 ? rgba('#1a120c', 0.5) : rgba('#d6bd92', 0.26);
      c.lineWidth = 1.4 + rr() * 1.6;
      c.beginPath();
      c.moveTo(x, baseY - 12);
      c.bezierCurveTo(x - 8, 420, x + 14, 300, x + 4, 196);
      c.stroke();
    }
    // moss & lichen
    for (const [mx, my, mr] of [[186, 470, 16], [172, 392, 12], [196, 300, 11], [214, 232, 9]] as const) {
      softEllipse(ctx, mx, my, mr, mr * 0.7, C.moss, 0.8);
      softEllipse(ctx, mx - 3, my - 3, mr * 0.5, mr * 0.32, C.mossLit, 0.55);
    }
    // wet highlight on lit edge
    c.strokeStyle = 'rgba(244,236,210,0.42)';
    c.lineWidth = 4;
    c.beginPath();
    c.moveTo(186, baseY - 28);
    c.bezierCurveTo(172, 452, 158, 360, 176, 250);
    c.stroke();
  });

  // crown fronds
  const crown: Pt = [214, 172];
  const r = rng(73);
  const frond = (ang: number, len: number, droop: number, tone: Tone, seed: number, front: boolean) => {
    const rr = rng(seed * 29 + 7);
    const steps = 14;
    const spine: Pt[] = [];
    for (let i = 0; i <= steps; i += 1) {
      const t = i / steps;
      const a = ang + droop * t * t;
      spine.push([crown[0] + Math.cos(a) * len * t, crown[1] + Math.sin(a) * len * t + t * t * len * 0.1]);
    }
    // leaflets along the spine (back-to-front)
    for (let i = 2; i <= steps; i += 1) {
      const t = i / steps;
      const p = spine[i];
      const a = ang + droop * t * t;
      const ll = len * 0.34 * (1 - t * 0.55) * (0.8 + rr() * 0.4);
      for (const side of [-1, 1] as const) {
        const la = a + side * (0.95 + (rr() - 0.5) * 0.24) - 0.1;
        const tone2 = side < 0 ? (front ? tone : tonesDown(tone)) : tone;
        leaf(ctx, p[0], p[1], ll, ll * 0.15, la, ll * 0.2 * side, tone2, { alpha: 0.96, vein: false });
      }
    }
    // spine
    ctx.strokeStyle = '#1a2a17';
    ctx.lineWidth = 4.4;
    ctx.beginPath();
    traceSmooth(ctx, spine, false, 0.5);
    ctx.stroke();
    ctx.strokeStyle = rgba('#b9bb75', 0.7);
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    traceSmooth(ctx, spine.map(([x, y]) => [x, y - 2] as Pt), false, 0.5);
    ctx.stroke();
  };
  const tonesDown = (t: Tone): Tone => ({ base: darken(t.base, 0.35), mid: darken(t.mid, 0.3), lit: darken(t.lit, 0.22), hi: darken(t.hi, 0.18) });
  // back fronds
  const backDefs: [number, number, number, number][] = [
    [-2.62, 150, 0.82, 0], [-1.92, 158, 0.6, 1], [-1.36, 156, 0.56, 2], [-0.86, 150, 0.5, 3], [0.22, 140, 0.46, 4], [2.74, 148, 0.6, 5], [2.24, 156, 0.58, 6],
  ];
  for (let i = 0; i < backDefs.length; i += 1) {
    const [ang, len, droop, ti] = backDefs[i];
    frond(ang, len, droop, tonesDown(TONES_PALM[ti % 3]), i + 3, false);
  }
  // coconuts
  for (const [cx, cy, cr] of [[206, 184, 14], [224, 192, 13], [212, 202, 12], [194, 196, 11]] as const) {
    fillPath(ctx, (c) => traceBlob(c, cx, cy, cr, cr * 0.98, cx, 0.1, 10), rad(ctx, cx - cr * 0.35, cy - cr * 0.4, cr * 0.1, cr * 1.4, [
      [0, '#b98a54'],
      [0.45, '#6f4a28'],
      [1, '#241509'],
    ]));
    ctx.strokeStyle = 'rgba(240,214,160,0.4)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(cx, cy, cr * 0.72, 3.5, 5.2);
    ctx.stroke();
  }
  // front fronds
  const frontDefs: [number, number, number, number][] = [
    [-2.86, 132, 0.72, 1], [-2.28, 158, 0.7, 2], [-1.6, 164, 0.56, 3], [-1.06, 160, 0.5, 2], [-0.5, 148, 0.44, 3], [0.06, 126, 0.4, 2], [2.52, 138, 0.52, 3],
  ];
  for (let i = 0; i < frontDefs.length; i += 1) {
    const [ang, len, droop, ti] = frontDefs[i];
    frond(ang, len, droop, TONES_PALM[ti], i + 30, true);
  }
  // dead hanging frond
  frond(1.02, 104, 0.36, TONES_PALM[0], 55, false);
  // highlights
  for (let i = 0; i < 8; i += 1) {
    const gx = 150 + r() * 150;
    const gy = 90 + r() * 130;
    ctx.fillStyle = `rgba(245,250,230,${0.4 + r() * 0.4})`;
    ctx.beginPath();
    ctx.ellipse(gx, gy, 2 + r() * 1.8, 1.2 + r(), r() * 3, 0, Math.PI * 2);
    ctx.fill();
  }
  finishSprite(ctx, w, h, 103, 0.15);
});

prop('fern', 190, 170, (ctx, w, h) => {
  const baseY = h * 0.92;
  contactShadow(ctx, 95, baseY + 2, 68, 14, 0.5);
  // dark base mass
  softEllipse(ctx, 95, baseY - 16, 48, 20, C.leafDeep, 0.9);
  const r = rng(23);
  const frond = (ang: number, len: number, droop: number, toneIdx: number, seed: number) => {
    const rr = rng(seed * 31 + 9);
    const steps = 12;
    const pts: Pt[] = [];
    for (let i = 0; i <= steps; i += 1) {
      const t = i / steps;
      const a = ang + droop * t * t;
      pts.push([95 + Math.cos(a) * len * t, baseY - 8 + Math.sin(a) * len * t + t * t * len * 0.12]);
    }
    for (let i = 2; i <= steps; i += 1) {
      const t = i / steps;
      const p = pts[i];
      const a = ang + droop * t * t;
      const ll = len * 0.32 * (1 - t * 0.5) * (0.8 + rr() * 0.35);
      for (const side of [-1, 1] as const) {
        const la = a + side * 1.0 + (rr() - 0.5) * 0.2;
        leaf(ctx, p[0], p[1], ll, ll * 0.24, la, ll * 0.16 * side, TONES_FERN[(toneIdx + (side < 0 ? 1 : 0)) % TONES_FERN.length], { vein: false, alpha: 0.96, glint: rr() > 0.86 });
      }
    }
    ctx.strokeStyle = '#1a2e18';
    ctx.lineWidth = 3;
    ctx.beginPath();
    traceSmooth(ctx, pts, false, 0.5);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(190,214,128,0.6)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    traceSmooth(ctx, pts.map(([x, y]) => [x, y - 1.6] as Pt), false, 0.5);
    ctx.stroke();
  };
  const defs: [number, number, number, number][] = [
    [-2.86, 58, 0.5, 0], [-2.48, 68, 0.55, 1], [-2.06, 72, 0.58, 2], [-1.62, 70, 0.55, 1], [-1.18, 64, 0.5, 3], [-0.74, 54, 0.46, 2],
  ];
  for (let i = 0; i < defs.length; i += 1) { const [a, l, d, t] = defs[i]; frond(a, l, d, t, i + 2); }
  for (let i = 0; i < 4; i += 1) {
    const a = -Math.PI * 0.9 + i * 0.38;
    leaf(ctx, 95 + Math.cos(a) * 12, baseY - 6, 30 + r() * 14, 9, a, 6, TONES_FERN[1 + (i % 2)], { alpha: 0.9 });
  }
  grassBlades(ctx, 95, baseY, 34, 12, 18, 4, [C.leafDark, C.leafMid, C.leaf], { lw: 1.8 });
  finishSprite(ctx, w, h, 104, 0.13);
});

prop('bush', 300, 210, (ctx, w, h) => {
  ctx.save();
  ctx.translate(25, 0);
  const baseY = h * 0.92;
  contactShadow(ctx, 125, baseY + 2, 94, 17, 0.55);
  // stems
  for (let i = 0; i < 5; i += 1) {
    const a = -Math.PI * 0.72 + i * 0.36;
    drawBranch(ctx, [[125 + (i - 2) * 6, baseY - 4], [125 + Math.cos(a) * 34, baseY - 46 + Math.sin(a) * 14], [125 + Math.cos(a) * 60, baseY - 74 + Math.sin(a) * 22]], 8, 3, { base: C.woodDark, dark: C.woodVoid, hi: C.woodLit, bark: 0.6, seed: 40 + i, moss: 0.4 });
  }
  // foliage layers
  foliageCloud(ctx, 84, 118, 66, 52, 51, { tones: TONES_JUNGLE.slice(0, 4), count: 46, under: 0.94, glints: 2, len: 28 });
  foliageCloud(ctx, 170, 112, 68, 52, 52, { tones: TONES_JUNGLE.slice(0, 4), count: 46, under: 0.94, glints: 2, len: 28 });
  foliageCloud(ctx, 124, 86, 82, 58, 53, { tones: TONES_JUNGLE.slice(1, 5), count: 64, under: 0.9, glints: 5, len: 28 });
  foliageCloud(ctx, 78, 78, 52, 42, 54, { tones: TONES_JUNGLE.slice(2, 6), count: 34, under: 0.82, glints: 4, len: 24 });
  foliageCloud(ctx, 168, 74, 54, 42, 55, { tones: TONES_JUNGLE.slice(2, 6), count: 34, under: 0.82, glints: 4, len: 24 });
  foliageCloud(ctx, 122, 128, 56, 34, 56, { tones: TONES_JUNGLE.slice(2, 6), count: 30, under: 0.8, glints: 5, len: 26 });
  // berries
  const r = rng(88);
  for (let i = 0; i < 12; i += 1) {
    const bx = 60 + r() * 130;
    const by = 68 + r() * 76;
    const br = 3.4 + r() * 2;
    fillPath(ctx, (c) => traceEllipse(c, bx, by, br, br * 1.05), rad(ctx, bx - br * 0.4, by - br * 0.4, 0.4, br * 1.5, [[0, '#e8a06a'], [0.5, '#b23a2a'], [1, '#4a1410']]));
    ctx.fillStyle = 'rgba(255,240,220,0.75)';
    ctx.beginPath();
    ctx.arc(bx - br * 0.35, by - br * 0.35, br * 0.28, 0, Math.PI * 2);
    ctx.fill();
  }
  grassBlades(ctx, 88, baseY, 40, 14, 30, 6, [C.leafDark, C.leafMid, C.leaf], { lw: 2 });
  grassBlades(ctx, 162, baseY, 38, 12, 26, 9, [C.leafDark, C.leafMid, C.leafLit], { lw: 2 });
  ctx.restore();
  finishSprite(ctx, w, h, 105, 0.15);
});

prop('grass_clump', 160, 130, (ctx, w, h) => {
  const baseY = h * 0.92;
  contactShadow(ctx, 80, baseY, 56, 11, 0.46);
  softEllipse(ctx, 80, baseY - 6, 42, 12, C.leafDeep, 0.85);
  grassBlades(ctx, 80, baseY, 72, 30, 90, 21, [C.leafDeep, C.leafDark, C.leafMid, C.leaf], { lw: 2.6, lean: 0.7 });
  grassBlades(ctx, 80, baseY, 58, 22, 74, 22, [C.leafMid, C.leaf, C.leafLit, C.leafHi], { lw: 2.2, lean: 0.55 });
  // seed heads
  const r = rng(41);
  for (let i = 0; i < 6; i += 1) {
    const bx = 80 + (r() * 2 - 1) * 24;
    const hh = 74 + r() * 28;
    const lean = (r() * 2 - 1) * 18;
    const tip: Pt = [bx + lean, baseY - hh];
    ctx.strokeStyle = '#3d4a26';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(bx, baseY);
    ctx.quadraticCurveTo(bx + lean * 0.4, baseY - hh * 0.6, tip[0], tip[1]);
    ctx.stroke();
    for (let k = 0; k < 7; k += 1) {
      const t = k / 6;
      const gx = tip[0] - lean * 0.22 * (1 - t) + (k % 2 ? 3 : -3);
      const gy = tip[1] + t * 20;
      fillPath(ctx, (c) => traceEllipse(c, gx, gy, 3.6, 2.2, 0.5 * (k % 2 ? 1 : -1)), i % 2 ? '#a68a4c' : '#c4a45c');
    }
  }
  // a few broad blades
  for (let i = 0; i < 4; i += 1) {
    const a = -Math.PI * 0.68 + i * 0.22;
    leaf(ctx, 80 + (i - 1.5) * 8, baseY - 4, 58 + r() * 20, 11, a, 12, TONES_FERN[2 + (i % 2)], { alpha: 0.95 });
  }
  finishSprite(ctx, w, h, 106, 0.12);
});

prop('bamboo', 300, 600, (ctx, w, h) => {
  const baseY = h * 0.92;
  contactShadow(ctx, 150, baseY + 2, 96, 16, 0.55);
  // base undergrowth
  for (let i = 0; i < 10; i += 1) {
    const a = -Math.PI * 0.9 + (i / 9) * Math.PI * 0.8;
    const r = rng(710 + i);
    leaf(ctx, 150 + Math.cos(a) * 48, baseY - 4 + r() * 6, 44 + r() * 24, 14, a, r() * 8, TONES_FERN[1 + (i % 3)], { alpha: 0.95 });
  }
  const r = rng(37);
  const culms: { pts: Pt[]; r0: number; r1: number; tone: string; hi: string }[] = [
    { pts: [[112, baseY - 2], [104, 440], [116, 330], [104, 220], [118, 120], [126, 56]], r0: 11, r1: 5, tone: '#4f6b34', hi: '#aabf62' },
    { pts: [[150, baseY], [152, 452], [140, 360], [154, 250], [146, 150], [158, 74]], r0: 12, r1: 5.4, tone: '#5f7a3a', hi: '#c2d076' },
    { pts: [[186, baseY - 2], [196, 444], [182, 350], [196, 248], [188, 160], [200, 96]], r0: 11, r1: 5, tone: '#48642f', hi: '#a2b85c' },
    { pts: [[132, baseY - 2], [124, 420], [136, 300], [126, 210], [140, 130]], r0: 8.6, r1: 4.4, tone: '#3f5a2c', hi: '#93aa53' },
    { pts: [[172, baseY - 2], [176, 430], [164, 320], [178, 220], [170, 140]], r0: 8.4, r1: 4.2, tone: '#4a6631', hi: '#a5bb5e' },
    { pts: [[208, baseY - 2], [212, 460], [224, 380], [214, 290], [226, 210]], r0: 7.4, r1: 3.8, tone: '#3a5428', hi: '#8ea350' },
  ];
  // leaves first (behind upper culms)
  const leafClusters: [number, number, number, number][] = [];
  for (let i = 0; i < 24; i += 1) {
    const c = culms[i % culms.length];
    const t = 0.35 + r() * 0.62;
    const seg = Math.min(c.pts.length - 1, Math.floor(t * (c.pts.length - 1)));
    const p = c.pts[seg];
    leafClusters.push([p[0] + (r() * 2 - 1) * 26, p[1] + (r() * 2 - 1) * 22, -2.6 + r() * 2.6, 26 + r() * 26]);
  }
  for (const [lx, ly, ang, ll] of leafClusters) {
    for (let k = 0; k < 4; k += 1) {
      leaf(ctx, lx, ly, ll * (0.7 + r() * 0.5), ll * 0.16, ang + (k - 1.5) * 0.36 + (r() - 0.5) * 0.2, 6, TONES_BAMBOO[Math.floor(r() * 3)], { alpha: 0.94, vein: true });
    }
  }
  // culms
  for (let i = 0; i < culms.length; i += 1) {
    const c = culms[i];
    const { l, r: rr, c: cc } = tubeEdges(c.pts, c.r0, c.r1, 12);
    const minX = Math.min(...l.map((p) => p[0]), ...rr.map((p) => p[0]));
    const maxX = Math.max(...l.map((p) => p[0]), ...rr.map((p) => p[0]));
    fillPath(ctx, (x) => traceEdges(x, l, rr), lin(ctx, minX, 0, maxX, 0, [
      [0, darken(c.tone, 0.62)],
      [0.25, c.tone],
      [0.45, c.hi],
      [0.62, lighten(c.tone, 0.22)],
      [0.84, c.tone],
      [1, darken(c.tone, 0.66)],
    ]));
    clipTo(ctx, (x) => traceEdges(x, l, rr), (x) => {
      // nodes
      for (let k = 1; k < cc.length - 2; k += 3) {
        const p = cc[k];
        const pr = 0.9;
        x.strokeStyle = 'rgba(20,32,14,0.8)';
        x.lineWidth = 3.4;
        x.beginPath();
        x.moveTo(p[0] - 16 * pr, p[1] - 2);
        x.quadraticCurveTo(p[0], p[1] + 5, p[0] + 16 * pr, p[1] - 1);
        x.stroke();
        x.strokeStyle = 'rgba(226,232,182,0.55)';
        x.lineWidth = 2;
        x.beginPath();
        x.moveTo(p[0] - 14, p[1] - 4);
        x.quadraticCurveTo(p[0], p[1] + 2, p[0] + 14, p[1] - 3);
        x.stroke();
      }
      // wet specular
      x.strokeStyle = 'rgba(240,248,224,0.42)';
      x.lineWidth = 2.6;
      x.beginPath();
      traceSmooth(x, l.map((p, k) => [p[0] + (rr[k][0] - l[k][0]) * 0.28, p[1] + (rr[k][1] - l[k][1]) * 0.28] as Pt), false, 0.5);
      x.stroke();
    });
  }
  // foreground leaves
  for (let i = 0; i < 8; i += 1) {
    const lx = 80 + r() * 150;
    const ly = 120 + r() * 220;
    for (let k = 0; k < 3; k += 1) {
      leaf(ctx, lx, ly, 26 + r() * 20, 5.4, -2.4 + r() * 2.2, 6, TONES_BAMBOO[1 + (k % 2)], { alpha: 0.95, vein: false });
    }
  }
  grassBlades(ctx, 130, baseY, 40, 12, 30, 8, [C.leafDark, C.leafMid, C.leaf], { lw: 2 });
  finishSprite(ctx, w, h, 107, 0.15);
});

prop('vines', 300, 560, (ctx, w, h) => {
  const baseY = h * 0.92;
  // background leaf mass at top
  foliageCloud(ctx, 150, 100, 128, 74, 61, { tones: TONES_JUNGLE.slice(0, 4), count: 62, under: 0.94, glints: 3, len: 32 });
  foliageCloud(ctx, 90, 168, 68, 58, 62, { tones: TONES_JUNGLE.slice(1, 5), count: 34, under: 0.88, glints: 4, len: 28 });
  foliageCloud(ctx, 212, 156, 72, 60, 63, { tones: TONES_JUNGLE.slice(1, 5), count: 34, under: 0.88, glints: 4, len: 28 });
  const r = rng(17);
  const vineDefs: [number, number, number, number][] = [
    [58, 64, 468, -18], [96, 80, 386, 10], [134, 76, 430, -8], [170, 88, 360, 14], [204, 72, 470, 12], [244, 84, 372, -10],
  ];
  for (let i = 0; i < vineDefs.length; i += 1) {
    const [vx, vy, len, sway] = vineDefs[i];
    const pts: Pt[] = [[vx, vy]];
    for (let k = 1; k <= 6; k += 1) {
      const t = k / 6;
      pts.push([vx + sway * Math.sin(t * 3.1) + (r() - 0.5) * 12, vy + len * t]);
    }
    drawRope(ctx, pts, 5.2, 2.2, i % 2 ? '#31482a' : '#3b4a26', { hi: '#93a95e', dark: '#0d1a0f', twist: false, seed: 30 + i });
    // leaves along the vine
    const n = Math.floor(len / 40);
    for (let k = 1; k <= n; k += 1) {
      const t = k / (n + 0.5);
      const idx = Math.min(pts.length - 2, Math.floor(t * (pts.length - 1)));
      const p = pts[idx];
      const side = k % 2 ? 1 : -1;
      const ll = 24 + r() * 16;
      leaf(ctx, p[0] + side * 6, p[1], ll, ll * 0.34, Math.PI * 0.5 * (side > 0 ? 0.6 : 1.4) + (r() - 0.5) * 0.5, 6 * side, TONES_JUNGLE[2 + (k % 3)], { alpha: 0.95, glint: k % 4 === 0 });
      if (k % 3 === 0) leaf(ctx, p[0], p[1] + 10, ll * 0.7, ll * 0.26, -0.6 * side, 4, TONES_JUNGLE[3], { alpha: 0.9, vein: false });
    }
    // curving tendril at tip
    const tip = pts[pts.length - 1];
    ctx.strokeStyle = '#2e4a28';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(tip[0], tip[1]);
    ctx.bezierCurveTo(tip[0] + 14, tip[1] + 10, tip[0] - 12, tip[1] + 26, tip[0] + 8, tip[1] + 34);
    ctx.stroke();
    leaf(ctx, tip[0] + 6, tip[1] + 32, 18, 6, 0.6, 4, TONES_JUNGLE[4], { vein: false });
  }
  // foreground leaves clusters
  for (let i = 0; i < 5; i += 1) {
    const lx = 50 + r() * 200;
    const ly = 130 + r() * 240;
    for (let k = 0; k < 4; k += 1) leaf(ctx, lx, ly, 24 + r() * 16, 9, -Math.PI * 0.5 + (k - 1.5) * 0.5 + (r() - 0.5) * 0.3, 6, TONES_JUNGLE[3 + (k % 2)], { alpha: 0.94 });
  }
  softEllipse(ctx, 150, baseY - 6, 110, 16, '#020605', 0.4);
  finishSprite(ctx, w, h, 108, 0.14);
});

prop('dead_tree', 450, 600, (ctx, w, h) => {
  const baseY = h * 0.92;
  contactShadow(ctx, 226, baseY + 4, 140, 24, 0.58);
  // roots & base debris
  for (let i = 0; i < 7; i += 1) {
    const a = -Math.PI * 0.9 + (i / 6) * Math.PI * 0.8;
    const r = rng(820 + i);
    leaf(ctx, 226 + Math.cos(a) * 56, baseY - 4 + r() * 6, 38 + r() * 22, 12, a, r() * 8, TONES_FERN[1 + (i % 2)], { alpha: 0.92 });
  }
  const roots: [Pt[], number, number][] = [
    [[[226, baseY - 20], [188, baseY - 4], [150, baseY + 6], [116, baseY + 8]], 26, 7],
    [[[232, baseY - 20], [278, baseY - 2], [320, baseY + 6], [356, baseY + 8]], 26, 7],
    [[[220, baseY - 14], [200, baseY + 2], [176, baseY + 12]], 18, 5],
    [[[238, baseY - 14], [262, baseY + 2], [286, baseY + 12]], 18, 5],
  ];
  for (let i = 0; i < roots.length; i += 1) {
    const [pts, r0, r1] = roots[i];
    drawBranch(ctx, pts, r0, r1, { base: '#51463a', dark: '#17130f', hi: '#b7a78c', bark: 1, seed: 20 + i, moss: 0.7 });
  }
  // trunk
  drawBranch(ctx, [[228, baseY - 12], [216, 470], [236, 380], [220, 290], [240, 214]], 54, 28, {
    base: '#5a4e40',
    dark: '#191511',
    hi: '#cdbb9c',
    bark: 1.1,
    seed: 9,
    moss: 1,
  });
  // hollow
  fillPath(ctx, (c) => traceBlob(c, 232, 380, 18, 34, 5, 0.16, 11), rad(ctx, 232, 380, 2, 36, [[0, '#070605'], [0.6, '#17120e'], [1, '#3a2f24']]));
  ctx.strokeStyle = 'rgba(180,160,128,0.35)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.ellipse(232, 380, 19, 35, 0, 0, Math.PI * 2);
  ctx.stroke();
  // gnarled limbs
  const limbs: [Pt[], number, number][] = [
    [[[234, 264], [196, 210], [150, 172], [104, 156], [76, 168]], 22, 5],
    [[[238, 258], [288, 196], [340, 160], [392, 150], [420, 172]], 22, 5],
    [[[238, 230], [256, 168], [292, 122], [330, 90], [348, 56]], 20, 5],
    [[[236, 240], [218, 168], [190, 112], [160, 78], [140, 44]], 19, 4.6],
    [[[240, 232], [266, 150], [258, 104], [274, 66]], 14, 4],
    [[[226, 330], [184, 306], [156, 290]], 13, 4],
    [[[250, 336], [294, 314], [326, 306]], 13, 4],
    [[[160, 160], [136, 138], [116, 106]], 10, 3],
  ];
  for (let i = 0; i < limbs.length; i += 1) {
    const [pts, r0, r1] = limbs[i];
    drawBranch(ctx, pts, r0, r1, { base: '#5a4e40', dark: '#191511', hi: '#cdbb9c', bark: 1, seed: 60 + i, moss: 0.45 });
  }
  // broken stubs
  const r = rng(33);
  for (const [sx, sy, ang, len] of [[186, 210, -2.5, 26], [320, 190, -0.6, 24], [212, 150, -1.9, 22], [286, 130, -1.1, 20]] as const) {
    fillPath(ctx, (c) => tracePoly(c, [[sx - 6, sy + 6], [sx + Math.cos(ang) * len, sy + Math.sin(ang) * len], [sx + 7, sy - 5]]), '#4a4034');
  }
  // moss on the trunk & roots
  for (const [mx, my, mr] of [[212, 470, 24], [244, 330, 18], [226, 550, 22], [198, 540, 16], [276, 552, 18]] as const) {
    softEllipse(ctx, mx, my, mr, mr * 0.7, C.moss, 0.82);
    softEllipse(ctx, mx - mr * 0.2, my - mr * 0.22, mr * 0.48, mr * 0.3, C.mossLit, 0.58);
  }
  // a few clinging dry leaves & hanging vine
  drawRope(ctx, [[164, 170], [156, 210], [168, 250], [160, 288]], 3.4, 1.6, '#3c4428', { hi: '#9ca35e', dark: '#11160c', twist: false, seed: 5 });
  for (let k = 0; k < 5; k += 1) {
    leaf(ctx, 160 + (k % 2 ? 8 : -8), 196 + k * 20, 18, 7, k % 2 ? 0.7 : 2.5, 4, TONES_JUNGLE[1 + (k % 2)], { alpha: 0.85 });
  }
  for (let i = 0; i < 7; i += 1) {
    const gx = 110 + r() * 260;
    const gy = 60 + r() * 190;
    ctx.fillStyle = `rgba(240,248,232,${0.3 + r() * 0.35})`;
    ctx.beginPath();
    ctx.ellipse(gx, gy, 2 + r() * 1.6, 1.2 + r() * 1, r() * 3, 0, Math.PI * 2);
    ctx.fill();
  }
  grassBlades(ctx, 180, baseY + 4, 44, 14, 42, 4, [C.leafDark, C.leafMid, C.leaf], { lw: 2.2 });
  grassBlades(ctx, 300, baseY + 4, 40, 12, 38, 8, [C.leafDark, C.leafMid, C.leafLit], { lw: 2.2 });
  finishSprite(ctx, w, h, 109, 0.16);
});

prop('fallen_log', 400, 220, (ctx, w, h) => {
  const baseY = h * 0.92;
  contactShadow(ctx, 200, baseY + 2, 160, 20, 0.58);
  // ground plants behind
  for (let i = 0; i < 8; i += 1) {
    const a = -Math.PI * 0.92 + (i / 7) * Math.PI * 0.84;
    const r = rng(920 + i);
    leaf(ctx, 190 + Math.cos(a) * 110, baseY - 10 + r() * 8, 34 + r() * 22, 11, a, r() * 8, TONES_FERN[1 + (i % 3)], { alpha: 0.92 });
  }
  // log body
  const logPts: Pt[] = [[58, baseY - 38], [120, baseY - 46], [196, baseY - 52], [268, baseY - 50], [322, baseY - 44]];
  const { l, r: rg, c } = tubeEdges(logPts, 34, 29, 12);
  fillPath(ctx, (x) => traceEdges(x, l, rg), lin(ctx, 0, baseY - 86, 0, baseY - 8, [
    [0, '#201811'],
    [0.16, '#4a3826'],
    [0.38, '#7a5e3c'],
    [0.56, '#6a5134'],
    [0.8, '#3a2c1c'],
    [1, '#140e0a'],
  ]));
  clipTo(ctx, (x) => traceEdges(x, l, rg), (x) => {
    const rr = rng(66);
    // bark ridges
    for (let k = 0; k < 26; k += 1) {
      const yOff = (rr() * 2 - 1) * 28;
      const p: Pt[] = [];
      for (let i = 0; i < c.length; i += 2) p.push([c[i][0] + (rr() - 0.5) * 10, c[i][1] + yOff + Math.sin(i * 0.7 + k) * 3]);
      x.strokeStyle = rr() > 0.55 ? 'rgba(224,196,146,0.22)' : 'rgba(10,8,6,0.62)';
      x.lineWidth = 1.4 + rr() * 2.4;
      x.beginPath();
      traceSmooth(x, p, false, 0.5);
      x.stroke();
    }
    // moss along the top
    for (const [mx, my, mr] of [[96, baseY - 64, 26], [164, baseY - 72, 22], [236, baseY - 70, 24], [296, baseY - 60, 16]] as const) {
      softEllipse(x, mx, my, mr, mr * 0.5, C.moss, 0.9);
      softEllipse(x, mx - mr * 0.24, my - mr * 0.16, mr * 0.55, mr * 0.26, C.mossLit, 0.65);
      speckle(x, mx - mr, my - mr * 0.4, mr * 2, mr * 0.9, 12, mx, [C.mossLit, C.leafHi, C.moss], 0.7, 2, 0.55);
    }
    // wet highlight along the top-left
    wetLine(x, [[70, baseY - 62], [140, baseY - 70], [214, baseY - 74], [286, baseY - 68]], 'rgba(240,246,226,0.5)', 2.6, 0.7);
    // small fungi
    for (const [fx, fy, fr] of [[118, baseY - 42, 9], [132, baseY - 36, 7], [264, baseY - 44, 8]] as const) {
      fillPath(x, (p) => traceEllipse(p, fx, fy, fr, fr * 0.6, 0.1), rad(x, fx - 2, fy - 2, 0.5, fr * 1.3, [[0, '#f2d7a8'], [0.6, '#c98a48'], [1, '#6b3a1a']]));
      x.fillStyle = '#2a1a0e';
      x.fillRect(fx - 2, fy + fr * 0.4, 4, 8);
    }
  });
  // broken end with rings
  fillPath(ctx, (x) => traceEllipse(x, 326, baseY - 44, 22, 28, 0.12), rad(ctx, 320, baseY - 52, 2, 32, [[0, '#d9b886'], [0.5, '#b08a54'], [1, '#5c3f22']]), '#1a120c', 2.4);
  for (let k = 1; k <= 4; k += 1) {
    ctx.strokeStyle = `rgba(90,62,34,${0.7 - k * 0.08})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(326, baseY - 44, 4.6 * k, 6 * k, 0.12, 0, Math.PI * 2);
    ctx.stroke();
  }
  // branch stub
  drawBranch(ctx, [[170, baseY - 76], [178, baseY - 102], [196, baseY - 118]], 10, 4, { base: '#4a3826', dark: '#17110c', hi: '#b89a6a', bark: 0.7, seed: 7, moss: 0.3 });
  // foreground ferns & grass
  for (let i = 0; i < 4; i += 1) {
    const a = -Math.PI * 0.72 + i * 0.3;
    leaf(ctx, 84 + i * 6, baseY - 4, 36 + i * 5, 11, a, 9, TONES_FERN[2 + (i % 2)], { alpha: 0.96 });
  }
  grassBlades(ctx, 70, baseY + 2, 36, 12, 34, 5, [C.leafDark, C.leafMid, C.leaf], { lw: 2.1 });
  grassBlades(ctx, 300, baseY + 2, 40, 12, 30, 9, [C.leafDark, C.leafMid, C.leafLit], { lw: 2.1 });
  finishSprite(ctx, w, h, 110, 0.15);
});

prop('boulder', 290, 230, (ctx, w, h) => {
  const baseY = h * 0.92;
  contactShadow(ctx, 146, baseY - 2, 116, 22, 0.62);
  // small stones at base
  for (const [sx, sy, sr] of [[52, baseY - 8, 16], [246, baseY - 10, 13], [96, baseY - 2, 10]] as const) {
    fillPath(ctx, (c) => traceBlob(c, sx, sy, sr, sr * 0.7, sx, 0.14, 9), lin(ctx, sx - sr, sy - sr, sx + sr, sy + sr, [[0, '#8a948a'], [0.5, '#58645c'], [1, '#232b28']]));
  }
  // main boulder silhouette
  const rockPts: Pt[] = [[34, baseY - 14], [40, baseY - 62], [68, baseY - 108], [110, baseY - 146], [162, baseY - 162], [212, baseY - 154], [250, baseY - 122], [266, baseY - 78], [260, baseY - 32], [236, baseY - 6], [188, baseY + 2], [118, baseY + 2], [68, baseY - 2]];
  fillPath(ctx, (c) => traceSmooth(c, rockPts, true, 0.42), lin(ctx, 60, baseY - 160, 250, baseY + 4, [
    [0, '#a3ada2'],
    [0.22, '#6f7c72'],
    [0.5, '#4a5751'],
    [0.78, '#2c3633'],
    [1, '#141b19'],
  ]));
  clipTo(ctx, (c) => traceSmooth(c, rockPts, true, 0.42), (c) => {
    // top-left lit facets
    const facet = (pts: Pt[], fill: string | CanvasGradient, alpha = 1) => {
      c.save();
      c.globalAlpha = alpha;
      fillPath(ctx, (x) => tracePoly(x, pts, true), fill);
      c.restore();
    };
    facet([[58, baseY - 66], [82, baseY - 112], [122, baseY - 144], [162, baseY - 156], [178, baseY - 140], [140, baseY - 118], [108, baseY - 84], [86, baseY - 44]], lin(ctx, 60, baseY - 160, 180, baseY - 40, [[0, '#c3c9b6'], [0.55, '#8c988a'], [1, '#5b675e']]), 0.9);
    facet([[178, baseY - 140], [212, baseY - 150], [246, baseY - 120], [256, baseY - 92], [226, baseY - 104], [196, baseY - 118]], lin(ctx, 180, baseY - 150, 250, baseY - 100, [[0, '#aab49f'], [0.6, '#77847a'], [1, '#4a5650']]), 0.85);
    // right shadow plane
    facet([[226, baseY - 104], [256, baseY - 92], [258, baseY - 44], [238, baseY - 10], [196, baseY - 2], [186, baseY - 40], [204, baseY - 82]], lin(ctx, 190, baseY - 100, 250, baseY, [[0, '#2a3532'], [1, '#101715']]), 0.82);
    // lower front face
    facet([[64, baseY - 44], [86, baseY - 44], [108, baseY - 20], [110, baseY + 2], [72, baseY - 2], [42, baseY - 16]], lin(ctx, 50, baseY - 40, 110, baseY, [[0, '#4c5852'], [1, '#1b2320']]), 0.8);
    // cracks
    c.strokeStyle = 'rgba(8,12,11,0.8)';
    c.lineWidth = 3;
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(108, baseY - 144);
    c.lineTo(124, baseY - 112);
    c.lineTo(112, baseY - 86);
    c.lineTo(130, baseY - 62);
    c.stroke();
    c.beginPath();
    c.moveTo(124, baseY - 112);
    c.lineTo(156, baseY - 108);
    c.lineTo(178, baseY - 88);
    c.stroke();
    c.beginPath();
    c.moveTo(196, baseY - 150);
    c.lineTo(214, baseY - 130);
    c.lineTo(206, baseY - 108);
    c.stroke();
    c.strokeStyle = 'rgba(196,204,186,0.28)';
    c.lineWidth = 1.4;
    c.beginPath();
    c.moveTo(110, baseY - 144);
    c.lineTo(126, baseY - 112);
    c.stroke();
    // moss cap & patches
    for (const [mx, my, mr] of [[108, baseY - 148, 32], [156, baseY - 158, 24], [70, baseY - 104, 20], [226, baseY - 146, 18], [206, baseY - 46, 18], [58, baseY - 40, 15]] as const) {
      softEllipse(ctx, mx, my, mr, mr * 0.56, C.moss, 0.9);
      softEllipse(ctx, mx - mr * 0.2, my - mr * 0.2, mr * 0.55, mr * 0.3, C.mossLit, 0.62);
      speckle(ctx, mx - mr, my - mr * 0.4, mr * 2, mr * 0.9, 12, mx, [C.mossLit, C.leafHi, C.moss], 0.8, 2.2, 0.5);
    }
    // lichen
    speckle(ctx, 70, baseY - 140, 160, 100, 40, 71, ['#d9d2b4', '#b8b79a', '#8f9a7c'], 1, 3.6, 0.45);
    // wet glints
    wetLine(ctx, [[84, baseY - 114], [118, baseY - 140], [158, baseY - 154]], 'rgba(238,248,244,0.66)', 3.2, 0.75);
    wetLine(ctx, [[174, baseY - 148], [204, baseY - 144]], 'rgba(238,248,244,0.55)', 2.4, 0.65);
    for (const [dx, dy] of [[100, baseY - 118], [140, baseY - 132], [60, baseY - 80], [216, baseY - 128]] as const) {
      ctx.fillStyle = 'rgba(240,250,246,0.6)';
      c.beginPath();
      c.ellipse(dx, dy, 2.4, 1.4, 0.4, 0, Math.PI * 2);
      c.fill();
    }
    // texture
    noiseOver(ctx, 20, baseY - 170, 260, 180, { seed: 12, alpha: 0.34, scale: 1.4, cells: 5 });
  });
  // grass & fern at the base
  grassBlades(ctx, 54, baseY + 4, 30, 8, 26, 4, [C.leafDark, C.leafMid, C.leaf], { lw: 2 });
  grassBlades(ctx, 240, baseY + 4, 32, 8, 24, 8, [C.leafDark, C.leafMid, C.leafLit], { lw: 2 });
  for (let i = 0; i < 3; i += 1) leaf(ctx, 92 + i * 8, baseY - 2, 30, 9, -1.9 + i * 0.32, 6, TONES_FERN[2 + (i % 2)], { alpha: 0.95 });
  finishSprite(ctx, w, h, 111, 0.17);
});

prop('rock_cluster', 270, 180, (ctx, w, h) => {
  const baseY = h * 0.92;
  contactShadow(ctx, 136, baseY - 2, 110, 18, 0.58);
  const mkRock = (pts: Pt[], seed: number, lit: string, mid: string, dark: string, moss: number) => {
    fillPath(ctx, (c) => traceSmooth(c, pts, true, 0.42), lin(ctx, pts[0][0], baseY - 100, pts[3][0] + 40, baseY, [[0, lit], [0.4, mid], [0.78, dark], [1, '#101614']]));
    clipTo(ctx, (c) => traceSmooth(c, pts, true, 0.42), (c) => {
      noiseOver(ctx, 0, 0, w, h, { seed, alpha: 0.32, scale: 1.2, cells: 5 });
      // top light
      softEllipse(ctx, pts[2][0] - 10, pts[2][1] + 10, 42, 20, '#e9e6cc', 0.24);
      // cracks
      const r = rng(seed);
      c.strokeStyle = 'rgba(8,11,10,0.75)';
      c.lineWidth = 2.6;
      for (let k = 0; k < 3; k += 1) {
        const x0 = pts[1][0] + r() * 80;
        const y0 = pts[1][1] + r() * 40;
        c.beginPath();
        c.moveTo(x0, y0);
        c.lineTo(x0 + 8 + r() * 14, y0 + 12 + r() * 10);
        c.lineTo(x0 + 4 + r() * 16, y0 + 28 + r() * 14);
        c.stroke();
      }
      // moss
      if (moss > 0) {
        for (let k = 0; k < 4; k += 1) {
          const mx = pts[1][0] + r() * (pts[5][0] - pts[1][0]);
          const my = pts[2][1] + r() * 26;
          const mr = 10 + r() * 16 * moss;
          softEllipse(ctx, mx, my, mr, mr * 0.56, C.moss, 0.88);
          softEllipse(ctx, mx - mr * 0.2, my - mr * 0.2, mr * 0.5, mr * 0.28, C.mossLit, 0.6);
        }
      }
      wetLine(ctx, [[pts[2][0] - 26, pts[2][1] + 14], [pts[3][0] - 22, pts[3][1] + 8], [pts[4][0] - 20, pts[4][1] + 22]], 'rgba(240,248,240,0.62)', 2.8, 0.7);
    });
  };
  mkRock([[24, baseY - 10], [36, baseY - 52], [64, baseY - 86], [104, baseY - 104], [146, baseY - 92], [164, baseY - 58], [154, baseY - 22], [112, baseY - 2], [58, baseY]], 51, '#b2b9a8', '#6b786e', '#2a3431', 1);
  mkRock([[158, baseY - 4], [166, baseY - 44], [194, baseY - 74], [232, baseY - 86], [258, baseY - 64], [264, baseY - 30], [246, baseY - 6], [200, baseY + 2]], 52, '#9aa396', '#5a665e', '#232c2a', 0.8);
  mkRock([[98, baseY - 2], [104, baseY - 30], [128, baseY - 48], [158, baseY - 42], [172, baseY - 18], [160, baseY + 2], [124, baseY + 6]], 53, '#8e988c', '#4e5a54', '#1c2422', 0.5);
  // reeds
  grassBlades(ctx, 36, baseY + 4, 26, 8, 30, 3, [C.leafDark, C.leafMid, C.leaf], { lw: 2 });
  grassBlades(ctx, 236, baseY + 4, 28, 9, 32, 7, [C.leafDark, C.leafMid, C.leafLit], { lw: 2 });
  grassBlades(ctx, 148, baseY + 6, 30, 8, 22, 11, [C.leafDark, C.leafMid, C.leaf], { lw: 1.8 });
  for (let i = 0; i < 3; i += 1) leaf(ctx, 70 + i * 10, baseY + 2, 26, 8, -2.2 + i * 0.36, 5, TONES_FERN[2], { alpha: 0.95 });
  finishSprite(ctx, w, h, 112, 0.16);
});

prop('mud_pool', 300, 140, (ctx, w, h) => {
  const cx = 150;
  const cy = 78;
  // muddy halo
  softEllipse(ctx, cx, cy, 146, 62, '#1d1812', 0.86);
  softEllipse(ctx, cx, cy, 126, 48, '#2a2218', 0.9);
  // wet mud rim
  fillPath(ctx, (c) => traceBlob(c, cx, cy, 122, 46, 5, 0.16, 16), lin(ctx, 0, cy - 46, 0, cy + 46, [
    [0, '#3a3024'],
    [0.45, '#241e16'],
    [1, '#14110d'],
  ]));
  noiseOver(ctx, 30, 28, 240, 100, { seed: 81, alpha: 0.4, scale: 1.2, cells: 5 });
  // water
  const waterPts = (c: C2D) => traceBlob(c, cx + 2, cy + 2, 104, 34, 7, 0.14, 16);
  fillPath(ctx, waterPts, lin(ctx, cx - 100, cy - 30, cx + 100, cy + 34, [
    [0, '#2c3f42'],
    [0.35, '#1c2c2e'],
    [0.7, '#142224'],
    [1, '#0c1617'],
  ]));
  clipTo(ctx, waterPts, (c) => {
    // sky sheen
    softEllipse(ctx, cx - 28, cy - 10, 74, 20, '#a8c4cc', 0.34);
    softEllipse(ctx, cx + 36, cy + 12, 60, 14, '#0a1213', 0.6);
    // warm sodium reflection
    softEllipse(ctx, cx + 44, cy + 4, 26, 8, '#ffb054', 0.42);
    softEllipse(ctx, cx + 44, cy + 4, 10, 4, '#ffe2a0', 0.55);
    // ripples
    for (const [rx, ry, rr] of [[52, 9, 0.5], [70, 12, 0.4], [32, 6, 0.6]] as const) {
      c.strokeStyle = `rgba(200,226,224,${rr * 0.42})`;
      c.lineWidth = 1.6;
      c.beginPath();
      c.ellipse(cx - 20 + rx * 0.4, cy - 2 + ry * 0.2, rx, ry * 0.44, 0.08, 0, Math.PI * 2);
      c.stroke();
    }
    // a few leaves floating
    for (const [lx, ly, la] of [[92, 72, 0.4], [204, 84, 2.4], [128, 96, 1.2]] as const) {
      fillPath(ctx, (x) => traceEllipse(x, lx, ly, 8, 3.4, la), '#5a4a2c');
      c.strokeStyle = 'rgba(200,180,120,0.45)';
      c.lineWidth = 1;
      c.beginPath();
      c.moveTo(lx - 6, ly);
      c.lineTo(lx + 6, ly + 1);
      c.stroke();
    }
    noiseOver(ctx, 30, 30, 240, 100, { seed: 83, alpha: 0.24, scale: 1.5, cells: 6 });
  });
  // rim highlights & grass at edges
  wetLine(ctx, [[62, 62], [90, 46], [128, 42]], 'rgba(232,244,240,0.55)', 2.6, 0.6);
  wetLine(ctx, [[196, 108], [230, 102], [252, 92]], 'rgba(255,214,150,0.5)', 2.2, 0.5);
  // mud splashes & footprint marks
  speckle(ctx, 40, 44, 220, 70, 30, 85, ['#4a3c2a', '#2a2218', '#6a583c'], 1.2, 4.2, 0.6);
  grassBlades(ctx, 44, 112, 26, 8, 24, 4, [C.leafDark, C.leafMid, C.leaf], { lw: 2, alpha: 0.9 });
  grassBlades(ctx, 258, 108, 24, 7, 22, 8, [C.leafDark, C.leafMid, C.leaf], { lw: 2, alpha: 0.9 });
  grassBlades(ctx, 150, 124, 30, 7, 16, 11, [C.leafDark, C.leafMid, C.leaf], { lw: 1.8, alpha: 0.85 });
  // soft transparent fade at extreme edges
  ctx.save();
  ctx.globalCompositeOperation = 'destination-out';
  const edge = ctx.createRadialGradient(cx, cy, 100, cx, cy, 150);
  edge.addColorStop(0, 'rgba(0,0,0,0)');
  edge.addColorStop(0.7, 'rgba(0,0,0,0.15)');
  edge.addColorStop(1, 'rgba(0,0,0,0.95)');
  ctx.fillStyle = edge;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
  finishSprite(ctx, w, h, 113, 0.15);
});

/* @@APPEND_PROPS@@ */

/* ================================================================== */
/* 100. Assembly                                                       */
/* ================================================================== */

let cachedWorld: WorldArt | null = null;

export function createWorldArt(): WorldArt {
  if (cachedWorld) return cachedWorld;
  const props = {} as Record<PropKey, ArtCanvas>;
  for (const key of PROP_KEYS) {
    const spec = PROPS[key];
    if (!spec) {
      // Development fallback — final build must cover every key (verified by QA).
      const [cv, ctx] = makeCanvas(120, 120);
      ctx.fillStyle = '#3a2a1a';
      ctx.fillRect(20, 20, 80, 80);
      props[key] = cv;
      continue;
    }
    const [cv, ctx] = makeCanvas(spec.w, spec.h);
    ctx.save();
    spec.draw(ctx, spec.w, spec.h);
    ctx.restore();
    props[key] = cv;
  }
  const grounds: WorldArt['grounds'] = {
    ch1: groundCh1(),
    ch2: groundCh2(),
    ch3: groundCh3(),
  };
  cachedWorld = { props, grounds };
  return cachedWorld;
}

/* ================================================================== */
/* 8. Shared sign / material helpers for props                         */
/* ================================================================== */

const F_CN_SERIF = '"Songti SC","STSong","Noto Serif CJK SC",serif';
const F_CN_SANS = '"PingFang SC","Hiragino Sans GB","Noto Sans CJK SC",sans-serif';
const F_EN_SERIF = 'Georgia,"Times New Roman",serif';
const F_EN_SANS = '"Avenir Next","Helvetica Neue",Arial,sans-serif';

interface TextOpts {
  font?: string;
  weight?: number | string;
  align?: CanvasTextAlign;
  baseline?: CanvasTextBaseline;
  spacing?: number;
  stroke?: string;
  lw?: number;
  alpha?: number;
  italic?: boolean;
}

function textAt(ctx: C2D, text: string, x: number, y: number, size: number, color: string, opts: TextOpts = {}): void {
  const { font = F_EN_SERIF, weight = 700, align = 'center', baseline = 'middle', spacing = 0, stroke, lw = 3, alpha = 1, italic = false } = opts;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.font = `${italic ? 'italic ' : ''}${weight} ${size}px ${font}`;
  ctx.textBaseline = baseline;
  if (spacing && !/[\u3000-\u9fff]/.test(text)) {
    const chars = [...text];
    const ws = chars.map((ch) => ctx.measureText(ch).width);
    const total = ws.reduce((a, b) => a + b, 0) + spacing * Math.max(0, chars.length - 1);
    let cx = align === 'center' ? x - total / 2 : align === 'right' ? x - total : x;
    ctx.textAlign = 'left';
    for (let i = 0; i < chars.length; i += 1) {
      if (stroke) {
        ctx.strokeStyle = stroke;
        ctx.lineWidth = lw;
        ctx.lineJoin = 'round';
        ctx.strokeText(chars[i], cx, y);
      }
      ctx.fillStyle = color;
      ctx.fillText(chars[i], cx, y);
      cx += ws[i] + spacing;
    }
  } else {
    ctx.textAlign = align;
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = lw;
      ctx.lineJoin = 'round';
      ctx.strokeText(text, x, y);
    }
    ctx.fillStyle = color;
    ctx.fillText(text, x, y);
  }
  ctx.restore();
}

function rustPatch(ctx: C2D, x: number, y: number, rx: number, ry: number, seed: number, alpha = 0.8): void {
  softEllipse(ctx, x, y, rx, ry, C.rust, alpha * 0.85);
  softEllipse(ctx, x - rx * 0.22, y - ry * 0.22, rx * 0.52, ry * 0.5, C.rustLit, alpha * 0.6);
  speckle(ctx, x - rx, y - ry, rx * 2, ry * 2, Math.max(5, Math.round(rx * 0.5)), seed + 3, [C.rust, C.rustLit, C.rustHi, C.rustDark], 0.8, 2.4, alpha);
}

function rivets(ctx: C2D, pts: Pt[], rad0 = 2.6): void {
  for (const [x, y] of pts) {
    fillPath(ctx, (c) => traceEllipse(c, x, y, rad0, rad0), rad(ctx, x - rad0 * 0.4, y - rad0 * 0.4, 0.4, rad0 * 1.6, [[0, '#e6ece6'], [0.5, '#8a9b96'], [1, '#2a3533']]), 'rgba(8,14,13,0.75)', 1);
  }
}

function hazardStripes(ctx: C2D, x: number, y: number, w: number, h: number, stripe = 12, c1 = '#d9b040', c2 = '#14140f', alpha = 1): void {
  ctx.save();
  ctx.globalAlpha *= alpha;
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
  // grime
  ctx.globalAlpha *= 0.35;
  ctx.fillStyle = patternOf(ctx, fbmTile(45, 128, 4, 3), 1.2);
  ctx.fillRect(x, y, w, h);
  ctx.restore();
}

/** Warm lit window / pane with frame, reflections, optional mullions. */
function litWindow(ctx: C2D, x: number, y: number, w: number, h: number, opts: { warm?: number; glowR?: number; mullions?: [number, number]; frame?: string; bars?: boolean; seed?: number } = {}): void {
  const { warm = 1, glowR = 0, mullions = [1, 1], frame = '#241a10', bars = false, seed = 1 } = opts;
  const r = rng(seed * 71 + 3);
  // glow
  if (glowR > 0) glow(ctx, x + w / 2, y + h / 2, glowR, C.sodium, 0.42 * warm);
  // frame
  fillPath(ctx, (c) => traceRound(c, x - 5, y - 5, w + 10, h + 10, 4), lin(ctx, x, y, x, y + h, [[0, lighten(frame, 0.25)], [0.5, frame], [1, darken(frame, 0.4)]]));
  // glass warm gradient
  const g = lin(ctx, x, y, x + w * 0.7, y + h, warm > 0.5
    ? [[0, '#fff2c4'], [0.35, '#ffd98a'], [0.72, '#f2a84e'], [1, '#a85a22']]
    : [[0, '#4a6a70'], [0.5, '#22383e'], [1, '#0e1c20']]);
  fillPath(ctx, (c) => traceRound(c, x, y, w, h, 2), g);
  clipTo(ctx, (c) => traceRound(c, x, y, w, h, 2), (c) => {
    // interior silhouettes
    if (warm > 0.5) {
      ctx.fillStyle = 'rgba(92,52,20,0.55)';
      ctx.fillRect(x + w * 0.08, y + h * 0.52, w * 0.26, h * 0.42);
      ctx.fillRect(x + w * 0.64, y + h * 0.4, w * 0.22, h * 0.54);
      c.beginPath();
      c.ellipse(x + w * 0.5, y + h * 0.46, w * 0.1, h * 0.2, 0, 0, Math.PI * 2);
      c.fill();
      softEllipse(ctx, x + w * 0.32, y + h * 0.32, w * 0.4, h * 0.34, '#fffbe8', 0.55);
    } else {
      ctx.fillStyle = 'rgba(168,200,210,0.22)';
      c.beginPath();
      c.moveTo(x + w * 0.1, y);
      c.lineTo(x + w * 0.36, y);
      c.lineTo(x + w * 0.16, y + h);
      c.lineTo(x, y + h);
      c.lineTo(x, y + h * 0.4);
      c.closePath();
      c.fill();
    }
    // rain streaks / grime
    for (let i = 0; i < 7; i += 1) {
      const sx = x + r() * w;
      c.strokeStyle = `rgba(12,20,20,${0.12 + r() * 0.16})`;
      c.lineWidth = 1 + r() * 2;
      c.beginPath();
      c.moveTo(sx, y);
      c.lineTo(sx - 2 - r() * 4, y + h * (0.4 + r() * 0.6));
      c.stroke();
    }
  });
  // mullions
  for (let i = 1; i <= mullions[0]; i += 1) {
    const mx = x + (w * i) / (mullions[0] + 1);
    ctx.strokeStyle = frame;
    ctx.lineWidth = Math.max(3, w * 0.045);
    ctx.beginPath();
    ctx.moveTo(mx, y);
    ctx.lineTo(mx, y + h);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,226,170,0.35)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(mx + 2, y + 2);
    ctx.lineTo(mx + 2, y + h - 2);
    ctx.stroke();
  }
  for (let i = 1; i <= mullions[1]; i += 1) {
    const my = y + (h * i) / (mullions[1] + 1);
    ctx.strokeStyle = frame;
    ctx.lineWidth = Math.max(3, h * 0.045);
    ctx.beginPath();
    ctx.moveTo(x, my);
    ctx.lineTo(x + w, my);
    ctx.stroke();
  }
  if (bars) {
    ctx.save();
    ctx.strokeStyle = 'rgba(10,14,14,0.9)';
    ctx.lineWidth = 3;
    for (let bx = x + 8; bx < x + w; bx += 11) {
      ctx.beginPath();
      ctx.moveTo(bx, y);
      ctx.lineTo(bx, y + h);
      ctx.stroke();
    }
    ctx.restore();
  }
  // frame edge highlight
  strokeTrace(ctx, (c) => traceRound(c, x - 5, y - 5, w + 10, h + 10, 4), 'rgba(240,210,160,0.28)', 1.6, 1);
  strokeTrace(ctx, (c) => traceRound(c, x - 2, y - 2, w + 4, h + 4, 2), 'rgba(6,10,10,0.9)', 2.2, 1);
}

/** Small warm lamp fixture (bulb + cage) placed at x,y with glow. */
function lampFixture(ctx: C2D, x: number, y: number, size: number, opts: { color?: string; glowR?: number; alpha?: number } = {}): void {
  const { color = C.sodium, glowR = size * 5, alpha = 0.85 } = opts;
  glow(ctx, x, y, glowR, color, alpha);
  // bracket / housing
  fillPath(ctx, (c) => traceRound(c, x - size * 1.15, y - size * 1.7, size * 2.3, size * 1.1, size * 0.4), lin(ctx, x, y - size * 1.7, x, y - size * 0.6, [[0, '#5a6662'], [0.5, '#2c3634'], [1, '#121817']]));
  fillPath(ctx, (c) => traceEllipse(c, x, y - size * 0.35, size * 0.82, size * 0.95), rad(ctx, x - size * 0.2, y - size * 0.5, 0.5, size * 1.3, [[0, '#fffbe8'], [0.35, color], [0.8, '#e08a30'], [1, '#5c3210']]));
  ctx.strokeStyle = 'rgba(16,20,18,0.85)';
  ctx.lineWidth = Math.max(1.4, size * 0.14);
  for (const k of [-0.5, 0, 0.5]) {
    ctx.beginPath();
    ctx.moveTo(x + k * size * 1.2, y - size * 1.2);
    ctx.quadraticCurveTo(x + k * size * 1.6, y - size * 0.4, x + k * size * 1.2, y + size * 0.5);
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(255,250,230,0.92)';
  ctx.beginPath();
  ctx.ellipse(x - size * 0.22, y - size * 0.55, size * 0.28, size * 0.42, 0.3, 0, Math.PI * 2);
  ctx.fill();
}

/** Wooden sign board with cream/gold text; used for park signage. */
function parkSign(
  ctx: C2D,
  x: number,
  y: number,
  w: number,
  h: number,
  opts: { bg?: string; border?: string; lines: { text: string; size: number; font?: string; color?: string; y: number; spacing?: number; weight?: number | string }[]; hazard?: boolean; seed?: number; rust?: number; tilt?: number },
): void {
  const { bg = '#18352f', border = '#e0b451', lines, hazard = false, seed = 3, rust = 0.7, tilt = 0 } = opts;
  const r = rng(seed * 31 + 7);
  ctx.save();
  ctx.translate(x + w / 2, y + h / 2);
  ctx.rotate(tilt);
  ctx.translate(-w / 2, -h / 2);
  // plate
  fillPath(ctx, (c) => traceRound(c, 0, 0, w, h, 8), lin(ctx, 0, 0, w * 0.6, h, [[0, lighten(bg, 0.14)], [0.45, bg], [1, darken(bg, 0.42)]]));
  clipTo(ctx, (c) => traceRound(c, 0, 0, w, h, 8), (c) => {
    noiseOver(ctx, 0, 0, w, h, { seed: seed + 2, alpha: 0.34, scale: 1.4, cells: 5 });
    // border
    c.strokeStyle = border;
    c.lineWidth = Math.max(3, w * 0.022);
    c.beginPath();
    c.roundRect(w * 0.035, h * 0.055, w * 0.93, h * 0.89, 5);
    c.stroke();
    c.strokeStyle = rgba(border, 0.55);
    c.lineWidth = Math.max(1.4, w * 0.01);
    c.beginPath();
    c.roundRect(w * 0.058, h * 0.09, w * 0.884, h * 0.82, 4);
    c.stroke();
    if (hazard) {
      const hh = Math.max(12, h * 0.17);
      hazardStripes(c, 2, h - hh - 2, w - 4, hh, Math.max(8, hh * 0.7));
      ctx.fillStyle = 'rgba(6,10,9,0.55)';
      ctx.fillRect(0, h - hh - 2, w, 2);
    }
    // rust at edges
    if (rust > 0) {
      for (let i = 0; i < 7; i += 1) {
        const rx = r() > 0.5 ? r() * w * 0.18 : w - r() * w * 0.18;
        const ry = r() > 0.5 ? r() * h * 0.16 : h - r() * h * 0.16;
        softEllipse(ctx, rx, ry, 8 + r() * 16, 6 + r() * 12, C.rust, 0.75 * rust);
        softEllipse(ctx, rx - 2, ry - 2, 5 + r() * 6, 3 + r() * 5, C.rustLit, 0.55 * rust);
      }
      // drips
      for (let i = 0; i < 4; i += 1) {
        const dx = r() * w;
        c.strokeStyle = rgba(C.rust, 0.45 * rust);
        c.lineWidth = 1.6 + r() * 2;
        c.beginPath();
        c.moveTo(dx, 4);
        c.lineTo(dx + (r() - 0.5) * 6, 12 + r() * 26);
        c.stroke();
      }
    }
    // wet sheen
    softEllipse(ctx, w * 0.24, h * 0.18, w * 0.3, h * 0.14, '#f4f0dc', 0.16);
  });
  for (const ln of lines) {
    textAt(ctx, ln.text, w / 2, (ln.y / h) * h, ln.size, ln.color ?? '#f2ebd6', {
      font: ln.font ?? F_EN_SERIF,
      weight: ln.weight ?? 700,
      spacing: ln.spacing ?? 2,
      stroke: 'rgba(6,12,10,0.8)',
      lw: Math.max(2, ln.size * 0.14),
    });
  }
  // corner bolts
  rivets(ctx, [[w * 0.075, h * 0.1], [w * 0.925, h * 0.1], [w * 0.075, h * 0.9], [w * 0.925, h * 0.9]], Math.max(2.4, w * 0.018));
  ctx.restore();
}

/* ================================================================== */
/* 9. JUNGLE / PADDOCK / RANGER / MAINTENANCE (31)                     */
/* ================================================================== */

prop('jeep_wreck', 470, 340, (ctx, w, h) => {
  const baseY = h * 0.92;
  contactShadow(ctx, w * 0.5, baseY - 4, 190, 26, 0.62);
  // mud puddle
  fillPath(ctx, (c) => traceBlob(c, w * 0.5, baseY - 2, 200, 24, 3, 0.16, 14), lin(ctx, 0, baseY - 26, 0, baseY + 22, [[0, '#2a2218'], [0.5, '#16130f'], [1, '#0a0c0b']]));
  softEllipse(ctx, w * 0.42, baseY - 8, 100, 8, '#27404a', 0.5);
  softEllipse(ctx, w * 0.7, baseY - 6, 60, 6, C.sodium, 0.32);

  // wheels (rear round, front flat)
  const wheel = (cx: number, cy: number, rx: number, ry: number, flat: boolean) => {
    fillPath(ctx, (c) => traceBlob(c, cx, cy, rx, ry, cx, 0.06, 14), rad(ctx, cx - rx * 0.3, cy - ry * 0.35, 2, rx * 1.3, [[0, '#3a3d38'], [0.55, '#1c1e1c'], [1, '#080a09']]));
    clipTo(ctx, (c) => traceBlob(c, cx, cy, rx, ry, cx, 0.06, 14), (c) => {
      c.strokeStyle = 'rgba(86,90,80,0.55)';
      c.lineWidth = 3;
      for (let i = 0; i < 10; i += 1) {
        const a = (i / 10) * Math.PI * 2;
        c.beginPath();
        c.moveTo(cx + Math.cos(a) * rx * 0.8, cy + Math.sin(a) * ry * 0.8);
        c.lineTo(cx + Math.cos(a) * rx * 1.02, cy + Math.sin(a) * ry * 1.02);
        c.stroke();
      }
      // hub
      fillPath(ctx, (p) => traceEllipse(p, cx - 2, cy - 2, rx * 0.46, ry * 0.46), rad(ctx, cx - rx * 0.2, cy - ry * 0.2, 1, rx * 0.6, [[0, '#a39a80'], [0.5, '#5c5a4a'], [1, '#1c1c16']]));
      c.strokeStyle = 'rgba(8,10,9,0.85)';
      c.lineWidth = 2.4;
      c.beginPath();
      c.ellipse(cx - 2, cy - 2, rx * 0.46, ry * 0.46, 0, 0, Math.PI * 2);
      c.stroke();
      for (let i = 0; i < 5; i += 1) {
        const a = (i / 5) * Math.PI * 2 + 0.3;
        rivets(ctx, [[cx - 2 + Math.cos(a) * rx * 0.3, cy - 2 + Math.sin(a) * ry * 0.3]], 2.2);
      }
      if (flat) softEllipse(ctx, cx, cy + ry * 0.62, rx * 0.9, ry * 0.3, '#050706', 0.9);
    });
  };
  wheel(118, baseY - 32, 38, 36, false);
  wheel(342, baseY - 24, 40, 28, true);

  // body: rear left, crumpled front right (olive drab)
  const bodyPts: Pt[] = [[58, baseY - 74], [62, baseY - 128], [96, baseY - 156], [170, baseY - 166], [232, baseY - 164], [258, baseY - 190], [320, baseY - 198], [380, baseY - 180], [392, baseY - 152], [360, baseY - 134], [368, baseY - 92], [352, baseY - 52], [300, baseY - 42], [212, baseY - 48], [140, baseY - 40], [86, baseY - 46]];
  fillPath(ctx, (c) => traceSmooth(c, bodyPts, true, 0.42), lin(ctx, 60, baseY - 200, 380, baseY - 40, [[0, '#a99c66'], [0.28, '#7c7448'], [0.55, '#5c5634'], [0.82, '#3a3620'], [1, '#1a1810']]));
  clipTo(ctx, (c) => traceSmooth(c, bodyPts, true, 0.42), (c) => {
    // top light band
    fillPath(ctx, (p) => traceSmooth(p, [[76, baseY - 150], [110, baseY - 172], [180, baseY - 178], [232, baseY - 177], [262, baseY - 198], [300, baseY - 208], [340, baseY - 202], [356, baseY - 188], [300, baseY - 190], [262, baseY - 176], [206, baseY - 166], [140, baseY - 158], [92, baseY - 142]], true), lin(ctx, 70, baseY - 205, 120, baseY - 150, [[0, 'rgba(244,236,196,0.72)'], [1, 'rgba(244,236,196,0)']]));
    // red-brown stripe + NUBLAR stencil
    ctx.fillStyle = 'rgba(150,58,32,0.88)';
    ctx.fillRect(70, baseY - 120, 110, 10);
    ctx.fillStyle = 'rgba(238,228,192,0.82)';
    textAt(ctx, 'NUBLAR', 124, baseY - 100, 15, 'rgba(238,228,192,0.85)', { spacing: 2.4, font: F_EN_SERIF });
    textAt(ctx, '09', 112, baseY - 74, 22, 'rgba(238,228,192,0.82)', { font: F_EN_SERIF });
    // rust & dents
    rustPatch(c, 200, baseY - 84, 26, 18, 21, 0.9);
    rustPatch(c, 330, baseY - 100, 20, 24, 22, 0.85);
    rustPatch(c, 86, baseY - 72, 18, 14, 23, 0.8);
    // crumpled hood panels
    c.strokeStyle = 'rgba(16,16,10,0.75)';
    c.lineWidth = 3;
    c.beginPath();
    c.moveTo(280, baseY - 170);
    c.lineTo(322, baseY - 156);
    c.lineTo(356, baseY - 164);
    c.stroke();
    c.beginPath();
    c.moveTo(270, baseY - 150);
    c.lineTo(318, baseY - 138);
    c.lineTo(350, baseY - 144);
    c.stroke();
    // mud splatter along the bottom & wheels
    for (let i = 0; i < 26; i += 1) {
      const r = rng(70 + i);
      softEllipse(ctx, 76 + r() * 280, baseY - 54 - r() * 24, 12 + r() * 22, 6 + r() * 10, i % 3 ? '#4a3f28' : '#2c2418', 0.62);
    }
    // wet streaks
    wetLine(ctx, [[98, baseY - 168], [150, baseY - 182], [200, baseY - 180]], 'rgba(232,246,238,0.62)', 3.2, 0.7);
    // texture
    noiseOver(ctx, 50, baseY - 210, 350, 180, { seed: 31, alpha: 0.36, scale: 1.3, cells: 5 });
  });
  // open crumpled hood & engine bay
  fillPath(ctx, (c) => traceSmooth(c, [[262, baseY - 196], [310, baseY - 224], [372, baseY - 226], [408, baseY - 200], [398, baseY - 176], [352, baseY - 172], [304, baseY - 176], [268, baseY - 180]], true), lin(ctx, 260, baseY - 230, 410, baseY - 170, [[0, '#8c8456'], [0.4, '#5c5634'], [0.75, '#34301c'], [1, '#16140d']]));
  clipTo(ctx, (c) => traceSmooth(c, [[262, baseY - 196], [310, baseY - 224], [372, baseY - 226], [408, baseY - 200], [398, baseY - 176], [352, baseY - 172], [304, baseY - 176], [268, baseY - 180]], true), (c) => {
    wetLine(ctx, [[282, baseY - 206], [330, baseY - 222], [378, baseY - 218]], 'rgba(240,244,224,0.55)', 3, 0.7);
    rustPatch(c, 340, baseY - 200, 22, 12, 41, 0.75);
    noiseOver(ctx, 250, baseY - 230, 170, 70, { seed: 42, alpha: 0.34, scale: 1.2, cells: 5 });
  });
  // exposed engine block
  fillPath(ctx, (c) => traceRound(c, 292, baseY - 186, 62, 28, 6), lin(ctx, 0, baseY - 186, 0, baseY - 158, [[0, '#6a6f62'], [0.5, '#3a403a'], [1, '#151917']]));
  rivets(ctx, [[300, baseY - 176], [318, baseY - 172], [336, baseY - 176], [344, baseY - 184]], 2.6);
  softEllipse(ctx, 336, baseY - 164, 14, 8, C.amber, 0.55);

  // windshield frame + cracked glass
  fillPath(ctx, (c) => traceSmooth(c, [[244, baseY - 162], [252, baseY - 204], [270, baseY - 226], [306, baseY - 232], [322, baseY - 214], [326, baseY - 190], [300, baseY - 172]], true), lin(ctx, 248, baseY - 230, 320, baseY - 170, [[0, '#2a3a3c'], [0.5, '#162426'], [1, '#0a1112']]));
  clipTo(ctx, (c) => traceSmooth(c, [[244, baseY - 162], [252, baseY - 204], [270, baseY - 226], [306, baseY - 232], [322, baseY - 214], [326, baseY - 190], [300, baseY - 172]], true), (c) => {
    fillPath(ctx, (p) => tracePoly(p, [[270, baseY - 220], [296, baseY - 226], [308, baseY - 206], [288, baseY - 196], [266, baseY - 202]], true), 'rgba(120,160,164,0.35)');
    c.strokeStyle = 'rgba(226,242,238,0.75)';
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(262, baseY - 212);
    c.lineTo(284, baseY - 198);
    c.lineTo(300, baseY - 212);
    c.lineTo(312, baseY - 196);
    c.moveTo(284, baseY - 198);
    c.lineTo(280, baseY - 176);
    c.stroke();
    wetLine(ctx, [[276, baseY - 222], [300, baseY - 228]], 'rgba(240,250,246,0.6)', 2.4, 0.6);
  });
  strokeTrace(ctx, (c) => traceSmooth(c, [[244, baseY - 162], [252, baseY - 204], [270, baseY - 226], [306, baseY - 232], [322, baseY - 214], [326, baseY - 190], [300, baseY - 172]], true), 'rgba(10,12,10,0.9)', 4.4, 1);

  // roll bar / roof rack with tarp + crate
  drawBranch(ctx, [[248, baseY - 196], [254, baseY - 246], [288, baseY - 262], [330, baseY - 252], [344, baseY - 222]], 8, 7, { base: '#3a4440', dark: '#0e1412', hi: '#c2cec6', bark: 0.28, seed: 5, moss: 0 });
  fillPath(ctx, (c) => traceRound(c, 78, baseY - 232, 150, 14, 6), lin(ctx, 0, baseY - 232, 0, baseY - 218, [[0, '#6b7873'], [0.5, '#38413e'], [1, '#121716']]));
  for (const bx of [92, 132, 186]) fillPath(ctx, (c) => traceRound(c, bx, baseY - 222, 10, 22, 3), lin(ctx, bx, 0, bx + 10, 0, [[0, '#2a3330'], [0.5, '#687570'], [1, '#161c1a']]));
  // rolled tarp
  fillPath(ctx, (c) => traceRound(c, 104, baseY - 262, 86, 34, 14), lin(ctx, 0, baseY - 262, 0, baseY - 228, [[0, '#c2b184'], [0.38, '#93855c'], [0.8, '#574e34'], [1, '#2a2518']]));
  clipTo(ctx, (c) => traceRound(c, 104, baseY - 262, 86, 34, 14), (c) => {
    c.strokeStyle = 'rgba(44,38,22,0.8)';
    c.lineWidth = 4;
    for (const bx of [126, 160]) {
      c.beginPath();
      c.moveTo(bx, baseY - 262);
      c.lineTo(bx + 2, baseY - 228);
      c.stroke();
    }
    wetLine(ctx, [[114, baseY - 254], [164, baseY - 256], [182, baseY - 250]], 'rgba(240,244,222,0.55)', 3, 0.6);
    noiseOver(ctx, 100, baseY - 266, 100, 44, { seed: 51, alpha: 0.4, scale: 1.1, cells: 5 });
  });
  // jerry can
  fillPath(ctx, (c) => traceRound(c, 204, baseY - 262, 38, 48, 6), lin(ctx, 204, 0, 242, 0, [[0, '#8a8a52'], [0.4, '#6b6b3c'], [0.8, '#3f3f22'], [1, '#1e1e10']]));
  fillPath(ctx, (c) => traceRound(c, 208, baseY - 252, 12, 30, 4), lin(ctx, 208, 0, 220, 0, [[0, '#c4c47e'], [1, 'rgba(100,100,60,0)']]));
  ctx.fillStyle = '#d9b040';
  ctx.fillRect(214, baseY - 236, 24, 6);
  strikeLine: {
    strokeTrace(ctx, (c) => traceRound(c, 204, baseY - 262, 38, 48, 6), 'rgba(8,10,8,0.85)', 3, 1);
  }

  // vines & moss reclaiming the wreck
  for (let i = 0; i < 4; i += 1) {
    const r = rng(200 + i);
    const vx = 76 + i * 22;
    drawRope(ctx, [[vx, baseY - 150 + i * 8], [vx - 8 + r() * 14, baseY - 104], [vx + (r() - 0.5) * 26, baseY - 54], [vx + 10, baseY - 18]], 3.4, 1.6, '#3a5228', { hi: '#93a95e', dark: '#0e1a0f', twist: false, seed: 210 + i });
    for (let k = 0; k < 4; k += 1) leaf(ctx, vx + (k % 2 ? 8 : -7), baseY - 130 + k * 26, 20, 8, k % 2 ? 0.7 : 2.5, 4, TONES_JUNGLE[3 + (k % 2)], { vein: true });
  }
  for (let i = 0; i < 5; i += 1) leaf(ctx, 360 + i * 6, baseY - 46 - (i % 2) * 10, 22, 8, -1.8 + i * 0.3, 5, TONES_FERN[2], { vein: false });
  grassBlades(ctx, 70, baseY + 2, 34, 10, 34, 13, [C.leafDark, C.leafMid, C.leaf], { lw: 2.2 });
  grassBlades(ctx, 390, baseY + 2, 36, 10, 32, 17, [C.leafDark, C.leafMid, C.leafLit], { lw: 2.2 });
  // faint surviving headlight
  glow(ctx, 384, baseY - 112, 26, C.sodium, 0.45);
  fillPath(ctx, (c) => traceEllipse(c, 382, baseY - 112, 11, 10), rad(ctx, 380, baseY - 114, 1, 12, [[0, '#fff3c8'], [0.5, '#ffc46b'], [1, '#8a4a1a']]));
  strokeTrace(ctx, (c) => traceEllipse(c, 382, baseY - 112, 11, 10), 'rgba(8,10,9,0.9)', 3, 1);
  finishSprite(ctx, w, h, 201, 0.17);
});

prop('paddock_sign', 240, 270, (ctx, w, h) => {
  const baseY = h * 0.92;
  contactShadow(ctx, w * 0.5, baseY - 4, 56, 12, 0.6);
  // concrete footing
  fillPath(ctx, (c) => traceBlob(c, w * 0.5, baseY - 10, 38, 14, 3, 0.12, 12), lin(ctx, 0, baseY - 24, 0, baseY + 4, [[0, '#7b857c'], [0.5, '#4e5854'], [1, '#232a27']]));
  softEllipse(ctx, w * 0.5 - 10, baseY - 15, 18, 5, '#b7bfb4', 0.5);
  // steel post
  fillPath(ctx, (c) => traceRound(c, w * 0.5 - 11, 72, 22, baseY - 84, 5), lin(ctx, w * 0.5 - 11, 0, w * 0.5 + 11, 0, [[0, '#252f2d'], [0.3, '#5c6b67'], [0.5, '#a3b1ab'], [0.72, '#4a5754'], [1, '#1a211f']]));
  clipTo(ctx, (c) => traceRound(c, w * 0.5 - 11, 72, 22, baseY - 84, 5), (c) => {
    rustPatch(c, w * 0.5 + 4, 190, 9, 26, 7, 0.8);
    rustPatch(c, w * 0.5 - 5, 130, 7, 14, 8, 0.65);
    noiseOver(ctx, w * 0.5 - 14, 70, 28, 190, { seed: 9, alpha: 0.35, scale: 1, cells: 5 });
    wetLine(ctx, [[w * 0.5 - 5, 84], [w * 0.5 - 5, 210]], 'rgba(238,246,240,0.55)', 2.4, 0.65);
  });
  // sign plate
  ctx.save();
  ctx.translate(w * 0.5, 132);
  ctx.rotate(-0.035);
  // backing plate
  fillPath(ctx, (c) => traceRound(c, -98, -76, 196, 152, 12), lin(ctx, -98, -76, 80, 76, [[0, '#2a4f46'], [0.45, '#16332f'], [1, '#0a1c1a']]));
  fillPath(ctx, (c) => traceRound(c, -98, -76, 196, 152, 12), 'rgba(0,0,0,0)', 'rgba(8,12,11,0.9)', 6);
  parkSign(ctx, -92, -70, 184, 140, {
    bg: '#17352f',
    border: '#e0b451',
    seed: 12,
    hazard: true,
    rust: 0.85,
    lines: [
      { text: 'NUBLAR', size: 17, y: 22, spacing: 3.2, color: '#f4e4b4' },
      { text: '围栏区', size: 34, y: 58, font: F_CN_SERIF, color: '#f6edd6', spacing: 2 },
      { text: 'PADDOCK 09', size: 15, y: 87, spacing: 3, color: '#f2b85c' },
      { text: 'HIGH VOLTAGE · 高压危险', size: 9.5, y: 104, font: F_CN_SANS, spacing: 0.8, color: '#e8dcc0', weight: 600 },
    ],
  });
  // warning diamond icon overlay
  fillPath(ctx, (c) => tracePoly(c, [[-60, -42], [-38, -66], [-16, -42], [-38, -18]]), '#e8b83c');
  strokeTrace(ctx, (c) => tracePoly(c, [[-60, -42], [-38, -66], [-16, -42], [-38, -18]]), 'rgba(12,14,10,0.9)', 3, 1);
  fillPath(ctx, (c) => tracePoly(c, [[-40, -56], [-33, -43], [-37, -43], [-34, -32], [-45, -45], [-39, -45]]), '#14150f');
  // bullet dents
  for (const [dx, dy, dr] of [[58, -38, 5], [74, 22, 4], [-70, 30, 4.4]] as const) {
    fillPath(ctx, (c) => traceEllipse(c, dx, dy, dr, dr * 0.9), rad(ctx, dx - 1, dy - 1, 0.5, dr * 1.4, [[0, '#0a0d0c'], [0.7, '#2a2420'], [1, '#8a7a5c']]));
    strokeTrace(ctx, (c) => traceEllipse(c, dx, dy, dr + 1.5, dr * 0.9 + 1.5), 'rgba(190,170,130,0.45)', 1.6, 1);
  }
  ctx.restore();
  // small amber reflector lamp on top
  fillPath(ctx, (c) => traceRound(c, w * 0.5 - 14, 44, 28, 22, 6), lin(ctx, 0, 44, 0, 66, [[0, '#58645f'], [0.5, '#2a3331'], [1, '#0e1312']]));
  fillPath(ctx, (c) => traceRound(c, w * 0.5 - 8, 49, 16, 11, 4), rad(ctx, w * 0.5 - 3, 52, 1, 12, [[0, '#fff6d6'], [0.5, C.amber], [1, '#8a4a1a']]));
  glow(ctx, w * 0.5, 55, 34, C.sodium, 0.55);
  // vines & grass
  for (let i = 0; i < 4; i += 1) {
    const r = rng(300 + i);
    leaf(ctx, 66 + i * 4 + r() * 6, 178 + i * 8, 22 + r() * 10, 8, 2.4 + r() * 0.6, 4, TONES_JUNGLE[3 + (i % 2)], { vein: true });
  }
  drawRope(ctx, [[58, 200], [64, 168], [56, 140]], 3, 1.6, '#3a5228', { hi: '#93a95e', dark: '#0e1a0f', twist: false, seed: 310 });
  grassBlades(ctx, 92, baseY + 2, 26, 8, 26, 4, [C.leafDark, C.leafMid, C.leaf], { lw: 2 });
  grassBlades(ctx, 152, baseY + 2, 26, 8, 24, 7, [C.leafDark, C.leafMid, C.leafLit], { lw: 2 });
  finishSprite(ctx, w, h, 202, 0.15);
});

prop('fence_post', 140, 210, (ctx, w, h) => {
  const baseY = h * 0.92;
  contactShadow(ctx, w * 0.5, baseY - 4, 48, 10, 0.58);
  // concrete footing
  fillPath(ctx, (c) => traceBlob(c, w * 0.5, baseY - 14, 34, 14, 3, 0.1, 12), lin(ctx, 0, baseY - 28, 0, baseY + 2, [[0, '#8a948a'], [0.45, '#555f5a'], [1, '#202724']]));
  softEllipse(ctx, w * 0.5 - 8, baseY - 20, 15, 4.4, '#c2c9bc', 0.45);
  speckle(ctx, 30, baseY - 24, 80, 24, 14, 5, ['#3d5a2c', '#233a24', '#6f8a3e'], 1, 2.8, 0.55);
  // steel post
  const px = w * 0.5 - 12;
  fillPath(ctx, (c) => traceRound(c, px, 44, 24, baseY - 58, 4), lin(ctx, px, 0, px + 24, 0, [[0, '#1e2827'], [0.24, '#4a5a57'], [0.44, '#9aa9a3'], [0.62, '#5d6d69'], [0.84, '#2c3735'], [1, '#0e1413']]));
  clipTo(ctx, (c) => traceRound(c, px, 44, 24, baseY - 58, 4), (c) => {
    // hazard band
    hazardStripes(c, px, 112, 24, 24, 10);
    ctx.fillStyle = 'rgba(10,10,8,0.55)';
    ctx.fillRect(px, 112, 24, 2);
    ctx.fillRect(px, 134, 24, 2);
    rustPatch(c, px + 15, 168, 9, 26, 11, 0.85);
    rustPatch(c, px + 6, 74, 7, 12, 12, 0.6);
    noiseOver(ctx, px, 44, 24, baseY - 58, { seed: 13, alpha: 0.4, scale: 1, cells: 5 });
    wetLine(ctx, [[px + 7, 56], [px + 7, 152]], 'rgba(240,248,242,0.58)', 2.6, 0.7);
  });
  // insulator brackets + porcelain insulators
  for (const [bx, by, s] of [[w * 0.5 - 26, 68, 0.86], [w * 0.5 + 26, 68, 0.86], [w * 0.5, 54, 0.78]] as const) {
    fillPath(ctx, (c) => traceRound(c, bx - 8, by + 12, 16, 8, 2.4), lin(ctx, 0, by, 0, by + 22, [[0, '#5d6d69'], [1, '#1a2221']]));
    for (let k = 0; k < 3; k += 1) {
      fillPath(ctx, (c) => traceEllipse(c, bx, by - k * 7 * s, 9.4 * s - k * 1.4, 4.8 * s), lin(ctx, bx - 9, by - k * 7 * s, bx + 9, by - k * 7 * s, [[0, '#7a7460'], [0.35, '#e8dcc0'], [0.7, '#c4b592'], [1, '#5c5846']]));
      strokeTrace(ctx, (c) => traceEllipse(c, bx, by - k * 7 * s, 9.4 * s - k * 1.4, 4.8 * s), 'rgba(10,12,10,0.75)', 2, 1);
    }
    fillPath(ctx, (c) => traceEllipse(c, bx, by - 20 * s, 4.6 * s, 3 * s), rad(ctx, bx - 2, by - 21 * s, 0.5, 6, [[0, '#ffe6a0'], [1, '#8a5a1e']]));
  }
  // trailing wires
  for (const [y0, sag] of [[48, 10], [62, 14], [76, 9]] as const) {
    ctx.strokeStyle = 'rgba(6,10,9,0.9)';
    ctx.lineWidth = 4.4;
    ctx.beginPath();
    ctx.moveTo(8, y0 - 8);
    ctx.quadraticCurveTo(w * 0.5, y0 + sag, w - 8, y0 - 6);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(160,176,168,0.85)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(8, y0 - 8);
    ctx.quadraticCurveTo(w * 0.5, y0 + sag, w - 8, y0 - 6);
    ctx.stroke();
  }
  // small amber warning lamp
  lampFixture(ctx, w * 0.5, 30, 7, { glowR: 34, alpha: 0.62 });
  // grass at base
  grassBlades(ctx, 38, baseY + 2, 26, 8, 28, 5, [C.leafDark, C.leafMid, C.leaf], { lw: 2 });
  grassBlades(ctx, 100, baseY + 2, 26, 8, 26, 9, [C.leafDark, C.leafMid, C.leafLit], { lw: 2 });
  finishSprite(ctx, w, h, 203, 0.15);
});

/** Chain-link mesh panel between (x0,y0)-(x1,y1). */
function chainLink(ctx: C2D, x0: number, y0: number, x1: number, y1: number, seed = 3, cell = 15, alpha = 0.82): void {
  const r = rng(seed * 17 + 5);
  ctx.save();
  ctx.beginPath();
  ctx.rect(x0, y0, x1 - x0, y1 - y0);
  ctx.clip();
  // dark translucent backing for readability
  const bg = ctx.createLinearGradient(x0, y0, x1, y1);
  bg.addColorStop(0, 'rgba(8,14,14,0.34)');
  bg.addColorStop(0.5, 'rgba(8,14,14,0.2)');
  bg.addColorStop(1, 'rgba(8,14,14,0.38)');
  ctx.fillStyle = bg;
  ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
  // diamond wires
  const drawSet = (dir: 1 | -1) => {
    for (let sx = x0 - (y1 - y0); sx < x1 + (y1 - y0); sx += cell) {
      const dark = r() > 0.6;
      ctx.strokeStyle = dark ? 'rgba(6,10,10,0.9)' : 'rgba(120,136,130,0.8)';
      ctx.lineWidth = dark ? 3.2 : 1.7;
      ctx.globalAlpha = alpha;
      ctx.beginPath();
      ctx.moveTo(sx, y0);
      ctx.lineTo(sx + (y1 - y0) * dir, y1);
      ctx.stroke();
    }
  };
  drawSet(1);
  drawSet(-1);
  // wet glints on wires
  ctx.globalAlpha = 1;
  for (let i = 0; i < 12; i += 1) {
    const gx = x0 + r() * (x1 - x0);
    const gy = y0 + r() * (y1 - y0);
    ctx.fillStyle = `rgba(232,246,242,${0.3 + r() * 0.4})`;
    ctx.beginPath();
    ctx.ellipse(gx, gy, 2 + r() * 2, 1 + r() * 1.2, r() * 3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  // rust breaks / torn spots
  for (let i = 0; i < 4; i += 1) {
    const rx = x0 + r() * (x1 - x0);
    const ry = y0 + r() * (y1 - y0);
    rustPatch(ctx, rx, ry, 8 + r() * 8, 6 + r() * 6, seed * 7 + i, 0.6);
  }
}

prop('electric_fence', 440, 280, (ctx, w, h) => {
  const baseY = h * 0.92;
  contactShadow(ctx, w * 0.5, baseY - 8, 190, 20, 0.6);
  // concrete footings + posts
  for (const px of [42, 398]) {
    fillPath(ctx, (c) => traceBlob(c, px, baseY - 18, 30, 13, px, 0.1, 12), lin(ctx, 0, baseY - 32, 0, baseY, [[0, '#8a948a'], [0.45, '#555f5a'], [1, '#202724']]));
    softEllipse(ctx, px - 7, baseY - 24, 13, 4, '#c2c9bc', 0.45);
    fillPath(ctx, (c) => traceRound(c, px - 10, 50, 20, baseY - 58, 4), lin(ctx, px - 10, 0, px + 10, 0, [[0, '#1e2827'], [0.26, '#4a5a57'], [0.46, '#9aa9a3'], [0.64, '#5d6d69'], [0.86, '#2c3735'], [1, '#0e1413']]));
    hazardStripes(ctx, px - 10, 150, 20, 20, 9);
    strokeTrace(ctx, (c) => traceRound(c, px - 10, 50, 20, baseY - 58, 4), 'rgba(6,10,9,0.88)', 2.6, 1);
    rustPatch(ctx, px + 5, 120, 7, 18, px, 0.7);
    // insulators
    for (const iy of [62, 76, 90]) {
      for (let k = 0; k < 2; k += 1) {
        fillPath(ctx, (c) => traceEllipse(c, px, iy - k * 5, 8, 3.6), lin(ctx, px - 8, 0, px + 8, 0, [[0, '#7a7460'], [0.4, '#e8dcc0'], [0.75, '#c4b592'], [1, '#5c5846']]));
        strokeTrace(ctx, (c) => traceEllipse(c, px, iy - k * 5, 8, 3.6), 'rgba(10,12,10,0.75)', 1.6, 1);
      }
    }
  }
  // mesh
  chainLink(ctx, 58, 96, 382, 226, 7, 15, 0.85);
  // wires along top (electric)
  for (const [y0, sag, col] of [[48, 10, '#cfd9d2'], [60, 14, '#9fb1aa'], [74, 8, '#cfd9d2']] as const) {
    ctx.strokeStyle = 'rgba(5,9,8,0.92)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(40, y0);
    ctx.quadraticCurveTo(w * 0.5, y0 + sag, 400, y0);
    ctx.stroke();
    ctx.strokeStyle = col;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(40, y0);
    ctx.quadraticCurveTo(w * 0.5, y0 + sag, 400, y0);
    ctx.stroke();
  }
  // top rail & frame
  fillPath(ctx, (c) => traceRound(c, 54, 84, 332, 12, 5), lin(ctx, 0, 84, 0, 96, [[0, '#8a9a95'], [0.35, '#4a5a57'], [0.7, '#2c3735'], [1, '#101615']]));
  strokeTrace(ctx, (c) => traceRound(c, 54, 84, 332, 12, 5), 'rgba(6,10,9,0.9)', 2.6, 1);
  fillPath(ctx, (c) => traceRound(c, 54, 220, 332, 12, 5), lin(ctx, 0, 220, 0, 232, [[0, '#6d7c78'], [0.45, '#3d4a47'], [1, '#101615']]));
  // warning plate on the mesh
  parkSign(ctx, w * 0.5 - 58, 140, 116, 74, {
    bg: '#d9b03c', border: '#14150f', seed: 21, rust: 0.5, hazard: false,
    lines: [
      { text: '⚠', size: 28, y: 20, color: '#14150f', font: F_EN_SANS },
      { text: '高压危险', size: 19, y: 44, font: F_CN_SERIF, color: '#14150f', spacing: 1, weight: 800 },
      { text: 'ELECTRIC FENCE', size: 9.5, y: 61, font: F_EN_SANS, color: '#14150f', spacing: 1.2 },
    ],
  });
  // ceramic / rust details + glints
  rustPatch(ctx, 110, 186, 16, 14, 31, 0.7);
  rustPatch(ctx, 300, 160, 18, 16, 32, 0.65);
  // small electric arc glint on the upper wire
  for (let i = 0; i < 3; i += 1) {
    const gx = 130 + i * 12;
    const gy = 56 + i * 3;
    ctx.strokeStyle = 'rgba(150,220,255,0.9)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(gx, gy);
    ctx.lineTo(gx + 7, gy - 5);
    ctx.lineTo(gx + 12, gy + 2);
    ctx.lineTo(gx + 20, gy - 4);
    ctx.stroke();
  }
  glow(ctx, 146, 58, 30, '#9fdcff', 0.4);
  // grass at base
  for (const gx of [22, 76, 356, 418]) grassBlades(ctx, gx, baseY + 2, 22, 7, 26, gx, [C.leafDark, C.leafMid, C.leaf], { lw: 2 });
  finishSprite(ctx, w, h, 204, 0.15);
});

prop('fence_broken', 470, 300, (ctx, w, h) => {
  const baseY = h * 0.92;
  contactShadow(ctx, w * 0.5, baseY - 8, 200, 22, 0.62);
  // mud + debris
  fillPath(ctx, (c) => traceBlob(c, w * 0.52, baseY - 8, 190, 26, 5, 0.2, 14), lin(ctx, 0, baseY - 32, 0, baseY + 16, [[0, '#3a3022'], [0.55, '#211b13'], [1, '#0c0c0a']]));
  softEllipse(ctx, w * 0.42, baseY - 10, 80, 9, '#27404a', 0.42);
  // left post still standing
  fillPath(ctx, (c) => traceBlob(c, 54, baseY - 18, 30, 13, 54, 0.1, 12), lin(ctx, 0, baseY - 32, 0, baseY, [[0, '#8a948a'], [0.45, '#555f5a'], [1, '#202724']]));
  fillPath(ctx, (c) => traceRound(c, 42, 58, 22, baseY - 68, 4), lin(ctx, 42, 0, 64, 0, [[0, '#1e2827'], [0.26, '#4a5a57'], [0.46, '#9aa9a3'], [0.64, '#5d6d69'], [0.86, '#2c3735'], [1, '#0e1413']]));
  hazardStripes(ctx, 42, 160, 22, 22, 9);
  strokeTrace(ctx, (c) => traceRound(c, 42, 58, 22, baseY - 68, 4), 'rgba(6,10,9,0.88)', 2.6, 1);
  // right post bent outward
  const bendPts: Pt[] = [[404, baseY - 12], [410, 190], [428, 122], [462, 72], [486, 46]];
  const bent = tubeEdges(bendPts, 12, 10, 10);
  fillPath(ctx, (c) => traceEdges(c, bent.l, bent.r), lin(ctx, 380, 0, 470, 0, [[0, '#1e2827'], [0.3, '#5c6b67'], [0.52, '#a9b7b1'], [0.76, '#4a5754'], [1, '#141b1a']]));
  clipTo(ctx, (c) => traceEdges(c, bent.l, bent.r), (c) => {
    rustPatch(c, 430, 130, 9, 20, 44, 0.85);
    noiseOver(ctx, 390, 40, 100, baseY - 50, { seed: 45, alpha: 0.4, scale: 1, cells: 5 });
    wetLine(ctx, [[424, 112], [456, 70], [478, 50]], 'rgba(238,246,240,0.6)', 2.6, 0.68);
  });
  // torn mesh: left flap hanging/sagging, shreds on the bent post
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(64, 98);
  ctx.lineTo(206, 100);
  ctx.quadraticCurveTo(200, 160, 178, 214);
  ctx.lineTo(84, 226);
  ctx.quadraticCurveTo(70, 170, 64, 98);
  ctx.closePath();
  ctx.clip();
  chainLink(ctx, 58, 92, 214, 232, 11, 15, 0.86);
  ctx.restore();
  // curled torn wires along the rip
  const r = rng(77);
  for (let i = 0; i < 8; i += 1) {
    const sx = 196 + i * 2;
    const sy = 102 + i * 15;
    ctx.strokeStyle = 'rgba(6,10,9,0.9)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.quadraticCurveTo(sx + 22 + r() * 14, sy + 6, sx + 10 + r() * 26, sy + 22 + r() * 10);
    ctx.stroke();
    ctx.strokeStyle = i % 2 ? '#c4d2cc' : '#8a9b96';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.quadraticCurveTo(sx + 22 + r() * 14, sy + 6, sx + 10 + r() * 26, sy + 22 + r() * 10);
    ctx.stroke();
  }
  // top rail drooping from the standing post
  const rail = tubeEdges([[60, 86], [130, 98], [186, 132], [204, 168]], 8, 6.4, 10);
  fillPath(ctx, (c) => traceEdges(c, rail.l, rail.r), lin(ctx, 50, 80, 220, 170, [[0, '#9aa9a3'], [0.35, '#4a5a57'], [0.7, '#2c3735'], [1, '#101615']]));
  strokeTrace(ctx, (c) => traceEdges(c, rail.l, rail.r), 'rgba(6,10,9,0.9)', 2.4, 1);
  // snapped cables + arcs
  for (const [pts, col] of [
    [[[50, 58], [110, 44], [156, 66], [176, 110]], '#cfd9d2'],
    [[[442, 62], [406, 80], [384, 112], [392, 150]], '#cfd9d2'],
    [[[56, 76], [120, 96], [148, 138], [150, 180]], '#8a9b96'],
  ] as const) {
    ctx.strokeStyle = 'rgba(5,9,8,0.92)';
    ctx.lineWidth = 5.4;
    ctx.beginPath();
    traceSmooth(ctx, pts.map(([x, y]) => [x, y] as Pt), false, 0.5);
    ctx.stroke();
    ctx.strokeStyle = col;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    traceSmooth(ctx, pts.map(([x, y]) => [x, y] as Pt), false, 0.5);
    ctx.stroke();
  }
  // electric sparks at the snapped ends
  const sparkBurst = (sx: number, sy: number, rr: number, seed: number) => {
    glow(ctx, sx, sy, rr * 4.2, '#a8e4ff', 0.62);
    glow(ctx, sx, sy, rr * 2, '#fff6d6', 0.7);
    const rrng = rng(seed);
    for (let k = 0; k < 7; k += 1) {
      const a = rrng() * Math.PI * 2;
      const l = rr * (0.6 + rrng() * 1.2);
      ctx.strokeStyle = 'rgba(255,250,220,0.95)';
      ctx.lineWidth = 1.8 + rrng() * 1.6;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      let px = sx;
      let py = sy;
      for (let s = 1; s <= 3; s += 1) {
        px += Math.cos(a) * l * 0.34 + (rrng() - 0.5) * 6;
        py += Math.sin(a) * l * 0.34 + (rrng() - 0.5) * 6;
        ctx.lineTo(px, py);
      }
      ctx.stroke();
    }
    ctx.fillStyle = '#fffbe8';
    ctx.beginPath();
    ctx.arc(sx, sy, rr * 0.32, 0, Math.PI * 2);
    ctx.fill();
  };
  sparkBurst(176, 108, 11, 51);
  sparkBurst(392, 148, 9, 52);
  // fallen warning plate & concrete chunks
  ctx.save();
  ctx.translate(232, baseY - 22);
  ctx.rotate(0.24);
  parkSign(ctx, -52, -28, 104, 56, {
    bg: '#d9b03c', border: '#14150f', seed: 61, rust: 0.6,
    lines: [{ text: '围栏破损', size: 18, y: 20, font: F_CN_SERIF, color: '#14150f', weight: 800 }, { text: 'BREACH', size: 10, y: 40, font: F_EN_SANS, color: '#14150f', spacing: 2 }],
  });
  ctx.restore();
  for (const [dx, dy, dr] of [[110, baseY - 12, 10], [268, baseY - 8, 8], [432, baseY - 10, 12], [336, baseY - 4, 7], [152, baseY - 2, 6]] as const) {
    fillPath(ctx, (c) => traceBlob(c, dx, dy, dr, dr * 0.68, dx, 0.2, 8), lin(ctx, dx - dr, dy - dr, dx + dr, dy + dr, [[0, '#9aa49a'], [0.5, '#58625d'], [1, '#222927']]));
    strokeTrace(ctx, (c) => traceBlob(c, dx, dy, dr, dr * 0.68, dx, 0.2, 8), 'rgba(8,11,10,0.8)', 1.8, 1);
  }
  // grass through the gap
  grassBlades(ctx, 246, baseY + 2, 30, 10, 34, 71, [C.leafDark, C.leafMid, C.leaf], { lw: 2.2 });
  grassBlades(ctx, 330, baseY + 2, 26, 8, 28, 73, [C.leafDark, C.leafMid, C.leafLit], { lw: 2.2 });
  grassBlades(ctx, 24, baseY + 2, 22, 7, 26, 75, [C.leafDark, C.leafMid, C.leaf], { lw: 2 });
  finishSprite(ctx, w, h, 205, 0.16);
});

prop('paddock_gate', 460, 350, (ctx, w, h) => {
  const baseY = h * 0.92;
  contactShadow(ctx, w * 0.5, baseY - 6, 212, 24, 0.64);
  // concrete apron
  fillPath(ctx, (c) => traceBlob(c, w * 0.5, baseY - 8, 206, 22, 4, 0.1, 14), lin(ctx, 0, baseY - 30, 0, baseY + 12, [[0, '#6d7770'], [0.5, '#414b47'], [1, '#1a201e']]));
  softEllipse(ctx, w * 0.42, baseY - 10, 110, 8, '#2a4a4c', 0.42);
  // stone/steel pillars
  for (const px of [48, 412]) {
    fillPath(ctx, (c) => traceRound(c, px - 34, 94, 68, baseY - 104, 8), lin(ctx, px - 34, 0, px + 34, 0, [[0, '#232d2b'], [0.2, '#55635f'], [0.42, '#8c9a94'], [0.62, '#4e5c58'], [0.85, '#2a3432'], [1, '#101615']]));
    clipTo(ctx, (c) => traceRound(c, px - 34, 94, 68, baseY - 104, 8), (c) => {
      // stone blocks
      c.strokeStyle = 'rgba(8,12,11,0.6)';
      c.lineWidth = 2.6;
      for (let row = 0; row < 7; row += 1) {
        const y = 116 + row * 34;
        c.beginPath();
        c.moveTo(px - 36, y);
        c.quadraticCurveTo(px, y + 5, px + 36, y - 2);
        c.stroke();
        for (let col = 0; col < 2; col += 1) {
          const x = px - 18 + col * 30 + (row % 2 ? 10 : 0);
          c.beginPath();
          c.moveTo(x, y + 3);
          c.lineTo(x + (row % 2 ? 3 : -3), y + 30);
          c.stroke();
        }
      }
      // warm spill from lamp
      softEllipse(ctx, px - 14, 150, 34, 44, C.sodium, 0.34);
      rustPatch(c, px + 16, 270, 12, 26, px, 0.8);
      noiseOver(ctx, px - 36, 92, 72, baseY - 100, { seed: 23 + px, alpha: 0.36, scale: 1.2, cells: 5 });
      hazardStripes(c, px - 34, baseY - 46, 68, 24, 12);
      ctx.fillStyle = 'rgba(8,8,6,0.6)';
      ctx.fillRect(px - 34, baseY - 48, 68, 3);
    });
    // cap stone
    fillPath(ctx, (c) => traceRound(c, px - 42, 82, 84, 20, 6), lin(ctx, 0, 82, 0, 102, [[0, '#a6b0a6'], [0.45, '#687570'], [1, '#2a3331']]));
    strokeTrace(ctx, (c) => traceRound(c, px - 42, 82, 84, 20, 6), 'rgba(6,10,9,0.9)', 3, 1);
  }
  // gate leaves (steel frame + mesh + diagonal braces)
  const leaf = (x0: number, x1: number, mirror: boolean) => {
    const y0 = 112;
    const y1 = baseY - 34;
    chainLink(ctx, x0 + 10, y0 + 10, x1 - 10, y1 - 10, mirror ? 33 : 31, 15, 0.86);
    // frame
    fillPath(ctx, (c) => traceRound(c, x0, y0, x1 - x0, 14, 5), lin(ctx, 0, y0, 0, y0 + 14, [[0, '#b2bfb8'], [0.35, '#5c6b67'], [0.7, '#2e3937'], [1, '#0e1413']]));
    fillPath(ctx, (c) => traceRound(c, x0, y0 + 14, 12, y1 - y0 - 14, 4), lin(ctx, x0, 0, x0 + 12, 0, [[0, '#a6b3ad'], [0.4, '#5c6b67'], [1, '#1a2221']]));
    fillPath(ctx, (c) => traceRound(c, x1 - 12, y0 + 14, 12, y1 - y0 - 14, 4), lin(ctx, x1 - 12, 0, x1, 0, [[0, '#a6b3ad'], [0.4, '#5c6b67'], [1, '#1a2221']]));
    fillPath(ctx, (c) => traceRound(c, x0, y1 - 12, x1 - x0, 14, 5), lin(ctx, 0, y1 - 12, 0, y1 + 2, [[0, '#8a9a94'], [0.4, '#4a5a57'], [1, '#101615']]));
    // diagonal braces
    for (const [ax, bx] of mirror ? [[x0 + 6, x1 - 6], [x1 - 6, x0 + 6]] : [[x0 + 6, x1 - 6], [x1 - 6, x0 + 6]] as const) {
      const p0: Pt = [ax, y0 + 18];
      const p1: Pt = [bx, y1 - 18];
      const t = tubeEdges([p0, p1], 5.4, 5.4, 6);
      fillPath(ctx, (c) => traceEdges(c, t.l, t.r), lin(ctx, 0, y0, 0, y1, [[0, '#7a8a85'], [0.5, '#3d4a47'], [1, '#141b1a']]));
      strokeTrace(ctx, (c) => traceEdges(c, t.l, t.r), 'rgba(6,10,9,0.85)', 2, 1);
    }
    // hazard strip along bottom rail
    hazardStripes(ctx, x0 + 4, y1 - 8, x1 - x0 - 8, 10, 9);
    // wet highlights
    wetLine(ctx, [[x0 + 12, y0 + 4], [x1 - 14, y0 + 4]], 'rgba(240,246,242,0.6)', 2.4, 0.65);
    strokeTrace(ctx, (c) => traceRound(c, x0, y0, x1 - x0, y1 - y0, 4), 'rgba(6,10,9,0.9)', 3, 1);
  };
  leaf(84, 228, false);
  leaf(232, 376, true);
  // center latch + chain + padlock
  fillPath(ctx, (c) => traceRound(c, 220, 168, 20, 44, 5), lin(ctx, 220, 0, 240, 0, [[0, '#c9d4ce'], [0.4, '#6d7c78'], [1, '#1c2423']]));
  strokeTrace(ctx, (c) => traceRound(c, 220, 168, 20, 44, 5), 'rgba(6,10,9,0.9)', 2.6, 1);
  for (const [px, py] of [[212, 188], [248, 188], [230, 226]] as const) {
    fillPath(ctx, (c) => traceRound(c, px - 9, py - 7, 18, 20, 5), lin(ctx, px - 9, 0, px + 9, 0, [[0, '#d9b040'], [0.4, '#a37a28'], [1, '#4a3210']]));
    strokeTrace(ctx, (c) => traceRound(c, px - 9, py - 7, 18, 20, 5), 'rgba(8,9,6,0.9)', 2.4, 1);
  }
  // chain loop
  drawRope(ctx, [[214, 200], [202, 220], [208, 250], [224, 268], [242, 250], [246, 220], [234, 200]], 4.6, 4, '#7c8782', { hi: '#d4ded8', dark: '#1e2624', twist: false, seed: 87 });
  // "PADDOCK 09" header plate across the top
  parkSign(ctx, w * 0.5 - 76, 52, 152, 48, {
    bg: '#16322f', border: '#e0b451', seed: 31, rust: 0.75, hazard: true,
    lines: [
      { text: 'PADDOCK 09', size: 19, y: 19, spacing: 2.8, color: '#f6e8bc' },
      { text: '围栏区 · 重地', size: 11, y: 37, font: F_CN_SANS, color: '#f2b85c', weight: 600 },
    ],
  });
  // warning lamps on pillars
  for (const lx of [48, 412]) {
    lampFixture(ctx, lx, 68, 8.4, { glowR: 44, alpha: 0.68 });
  }
  // red beacon on the right pillar
  fillPath(ctx, (c) => traceRound(c, 402, 58, 20, 16, 5), lin(ctx, 0, 58, 0, 74, [[0, '#58645f'], [1, '#181e1d']]));
  fillPath(ctx, (c) => traceEllipse(c, 412, 66, 7, 6), rad(ctx, 410, 64, 0.5, 8, [[0, '#fff0e0'], [0.4, C.redHot], [1, '#7a1810']]));
  glow(ctx, 412, 66, 34, C.red, 0.6);
  // grass & moss
  grassBlades(ctx, 30, baseY + 4, 24, 8, 26, 91, [C.leafDark, C.leafMid, C.leaf], { lw: 2 });
  grassBlades(ctx, 430, baseY + 4, 24, 8, 26, 93, [C.leafDark, C.leafMid, C.leafLit], { lw: 2 });
  grassBlades(ctx, 150, baseY + 4, 30, 7, 18, 95, [C.leafDark, C.leafMid, C.leaf], { lw: 1.8 });
  grassBlades(ctx, 320, baseY + 4, 30, 7, 18, 97, [C.leafDark, C.leafMid, C.leaf], { lw: 1.8 });
  finishSprite(ctx, w, h, 206, 0.16);
});

prop('trail_sign', 190, 220, (ctx, w, h) => {
  const baseY = h * 0.92;
  contactShadow(ctx, w * 0.5, baseY - 4, 46, 10, 0.58);
  // wooden post
  fillPath(ctx, (c) => traceRound(c, w * 0.5 - 9, 36, 18, baseY - 46, 4), lin(ctx, w * 0.5 - 9, 0, w * 0.5 + 9, 0, [[0, '#1e140d'], [0.28, '#5a4126'], [0.46, '#9a7246'], [0.64, '#6a4c2c'], [0.86, '#3a2817'], [1, '#140e09']]));
  clipTo(ctx, (c) => traceRound(c, w * 0.5 - 9, 36, 18, baseY - 46, 4), (c) => {
    const rr = rng(8);
    for (let i = 0; i < 8; i += 1) {
      c.strokeStyle = rr() > 0.5 ? 'rgba(224,190,136,0.32)' : 'rgba(10,7,5,0.6)';
      c.lineWidth = 1 + rr() * 1.8;
      const x = w * 0.5 - 7 + rr() * 14;
      c.beginPath();
      c.moveTo(x, 42);
      c.bezierCurveTo(x - 4, 100, x + 4, 160, x, baseY - 14);
      c.stroke();
    }
    rustPatch(c, w * 0.5 + 5, 150, 6, 14, 9, 0.35);
    wetLine(ctx, [[w * 0.5 - 4, 44], [w * 0.5 - 4, 140]], 'rgba(244,236,214,0.45)', 2, 0.6);
  });
  // arrow boards
  const board = (cy: number, wd: number, hh: number, dir: 1 | -1, text: string, sub: string, seed: number) => {
    ctx.save();
    ctx.translate(w * 0.5 + dir * 10, cy);
    ctx.rotate(dir * 0.045);
    const x0 = -wd / 2;
    const pts: Pt[] = dir > 0
      ? [[x0, -hh / 2], [wd / 2 - 22, -hh / 2], [wd / 2, 0], [wd / 2 - 22, hh / 2], [x0, hh / 2], [x0 - 8, 0]]
      : [[x0 + 22, -hh / 2], [-x0, -hh / 2], [-x0 + 8, 0], [-x0, hh / 2], [x0 + 22, hh / 2], [x0, 0]];
    fillPath(ctx, (c) => traceSmooth(c, pts, true, 0.16), lin(ctx, 0, -hh / 2, 0, hh / 2, [[0, '#b08a56'], [0.35, '#7d5e38'], [0.75, '#4a3520'], [1, '#241a0f']]));
    clipTo(ctx, (c) => traceSmooth(c, pts, true, 0.16), (c) => {
      const rr = rng(seed);
      for (let i = 0; i < 6; i += 1) {
        c.strokeStyle = rr() > 0.5 ? 'rgba(232,206,158,0.3)' : 'rgba(20,13,8,0.52)';
        c.lineWidth = 1.2 + rr() * 1.6;
        c.beginPath();
        c.moveTo(-wd / 2, -hh / 2 + 6 + i * (hh / 7));
        c.bezierCurveTo(-wd * 0.15, -hh / 2 + 4 + i * (hh / 7), wd * 0.2, -hh / 2 + 9 + i * (hh / 7), wd / 2, -hh / 2 + 6 + i * (hh / 7));
        c.stroke();
      }
      noiseOver(ctx, -wd / 2 - 10, -hh / 2, wd + 20, hh, { seed: seed + 2, alpha: 0.36, scale: 1.1, cells: 5 });
      // paint layer (cream) patch
      ctx.fillStyle = 'rgba(232,220,190,0.16)';
      ctx.fillRect(-wd / 2 + 8, -hh / 2 + 4, wd - 26, hh - 8);
      // moss & damp
      for (let i = 0; i < 4; i += 1) softEllipse(ctx, -wd / 2 + rr() * wd, rr() > 0.5 ? -hh / 2 + 2 : hh / 2 - 2, 10 + rr() * 10, 4 + rr() * 4, C.moss, 0.7);
    });
    strokeTrace(ctx, (c) => traceSmooth(c, pts, true, 0.16), 'rgba(8,7,5,0.92)', 3.4, 1);
    textAt(ctx, text, dir * 6 - 4, -4, 17, '#f1e7cc', { font: F_CN_SERIF, weight: 800, spacing: 1, stroke: 'rgba(22,15,8,0.9)', lw: 3 });
    textAt(ctx, sub, dir * 6 - 4, 13, 8.4, '#e2b25c', { font: F_EN_SANS, weight: 700, spacing: 1.4, stroke: 'rgba(22,15,8,0.85)', lw: 2 });
    // nails
    rivets(ctx, [[dir * 4 - 4, 0]], 3);
    ctx.restore();
  };
  board(70, 150, 44, 1, '护林站', 'RANGER STATION', 11);
  board(116, 150, 44, -1, '围栏区', 'PADDOCK 09', 12);
  board(162, 140, 40, 1, '观察哨', 'LOOKOUT', 13);
  // moss at base
  softEllipse(ctx, w * 0.5 - 8, baseY - 10, 24, 10, C.moss, 0.8);
  grassBlades(ctx, w * 0.5 - 20, baseY + 2, 24, 7, 26, 41, [C.leafDark, C.leafMid, C.leaf], { lw: 2 });
  grassBlades(ctx, w * 0.5 + 22, baseY + 2, 22, 6, 22, 43, [C.leafDark, C.leafMid, C.leafLit], { lw: 2 });
  for (let i = 0; i < 4; i += 1) leaf(ctx, w * 0.5 - 18 + i * 10, baseY - 2, 24, 8, -2.1 + i * 0.42, 5, TONES_FERN[2], { alpha: 0.94 });
  finishSprite(ctx, w, h, 207, 0.15);
});

prop('lamppost', 320, 410, (ctx, w, h) => {
  ctx.save();
  ctx.translate(60, 0);
  const baseY = h * 0.92;
  contactShadow(ctx, 96, baseY - 2, 60, 12, 0.6);
  // concrete plinth
  fillPath(ctx, (c) => traceRound(c, 68, baseY - 34, 56, 34, 6), lin(ctx, 0, baseY - 34, 0, baseY, [[0, '#8e988e'], [0.4, '#5b6660'], [1, '#202724']]));
  softEllipse(ctx, 88, baseY - 26, 18, 5, '#c8cfc2', 0.45);
  fillPath(ctx, (c) => traceRound(c, 76, baseY - 44, 40, 14, 4), lin(ctx, 0, baseY - 44, 0, baseY - 30, [[0, '#4a5a57'], [1, '#141b1a']]));
  // post with slight curve
  const postPts: Pt[] = [[96, baseY - 34], [96, 260], [98, 160], [102, 108], [118, 82], [146, 72], [166, 78]];
  const post = tubeEdges(postPts, 10.5, 7, 12);
  fillPath(ctx, (c) => traceEdges(c, post.l, post.r), lin(ctx, 82, 0, 112, 0, [[0, '#0e1513'], [0.26, '#2c3b37'], [0.46, '#657873'], [0.6, '#98aba4'], [0.76, '#4a5c58'], [1, '#182220']]));
  clipTo(ctx, (c) => traceEdges(c, post.l, post.r), (c) => {
    // access door & hazard band
    ctx.fillStyle = 'rgba(8,12,11,0.55)';
    ctx.fillRect(86, 268, 20, 44);
    c.strokeStyle = 'rgba(180,196,188,0.4)';
    c.lineWidth = 1.6;
    c.strokeRect(86, 268, 20, 44);
    hazardStripes(c, 82, 224, 30, 18, 8);
    ctx.fillStyle = 'rgba(8,8,6,0.6)';
    ctx.fillRect(80, 222, 34, 3);
    rustPatch(c, 102, 330, 8, 20, 7, 0.8);
    rustPatch(c, 94, 190, 6, 12, 8, 0.55);
    // warm glow on the metal under the lamp
    softEllipse(ctx, 104, 126, 28, 34, C.sodium, 0.42);
    noiseOver(ctx, 80, 60, 44, baseY - 70, { seed: 9, alpha: 0.36, scale: 1.1, cells: 5 });
    wetLine(ctx, [[88, baseY - 60], [88, 240], [92, 150]], 'rgba(240,246,238,0.55)', 3, 0.68);
  });
  // cobra-head lamp housing
  fillPath(ctx, (c) => traceSmooth(c, [[146, 56], [178, 54], [200, 70], [206, 90], [188, 98], [166, 94], [150, 82]], true, 0.42), lin(ctx, 140, 50, 200, 100, [[0, '#6f807b'], [0.35, '#3b4a46'], [0.75, '#1c2624'], [1, '#0c1211']]));
  fillPath(ctx, (c) => traceSmooth(c, [[160, 90], [184, 92], [202, 86], [192, 104], [170, 106]], true, 0.42), rad(ctx, 180, 98, 2, 30, [[0, '#fffbe8'], [0.4, C.amber], [0.8, '#e08a30'], [1, '#5a3010']]));
  // glow & light cone
  glow(ctx, 180, 100, 74, C.sodium, 0.82);
  glow(ctx, 180, 100, 44, C.gold, 0.9);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const cone = ctx.createLinearGradient(0, 100, 0, 360);
  cone.addColorStop(0, 'rgba(255,196,110,0.28)');
  cone.addColorStop(0.5, 'rgba(255,180,90,0.1)');
  cone.addColorStop(1, 'rgba(255,170,80,0)');
  ctx.fillStyle = cone;
  ctx.beginPath();
  ctx.moveTo(168, 104);
  ctx.lineTo(198, 100);
  ctx.lineTo(238, 360);
  ctx.lineTo(100, 360);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  // warm ribbon on the post
  wetLine(ctx, [[90, 292], [89, 210], [92, 150]], 'rgba(255,214,150,0.65)', 2.6, 0.65);
  // rust + moss at base
  rustPatch(ctx, 116, baseY - 38, 10, 8, 11, 0.5);
  softEllipse(ctx, 72, baseY - 6, 24, 8, C.moss, 0.8);
  grassBlades(ctx, 62, baseY + 2, 24, 7, 28, 14, [C.leafDark, C.leafMid, C.leaf], { lw: 2 });
  grassBlades(ctx, 128, baseY + 2, 22, 6, 22, 16, [C.leafDark, C.leafMid, C.leafLit], { lw: 2 });
  ctx.restore();
  finishSprite(ctx, w, h, 208, 0.15);
});

prop('floodlight', 330, 440, (ctx, w, h) => {
  const baseY = h * 0.92;
  contactShadow(ctx, 160, baseY - 4, 104, 18, 0.58);
  // tripod legs
  for (const [fx, fy, hx, hy] of [[70, baseY - 4, 160, 310], [252, baseY - 4, 160, 310], [162, baseY + 2, 160, 310]] as const) {
    const leg = tubeEdges([[hx, hy], [(hx + fx) / 2 + (fx < hx ? -10 : 10), (hy + fy) / 2], [fx, fy]], 6.4, 4.4, 8);
    fillPath(ctx, (c) => traceEdges(c, leg.l, leg.r), lin(ctx, 0, hy, 0, fy, [[0, '#4a5a57'], [0.45, '#232d2b'], [1, '#0d1211']]));
    strokeTrace(ctx, (c) => traceEdges(c, leg.l, leg.r), 'rgba(5,9,8,0.9)', 2.2, 1);
    fillPath(ctx, (c) => traceRound(c, fx - 14, fy - 8, 28, 12, 4), lin(ctx, 0, fy - 8, 0, fy + 4, [[0, '#5d6d69'], [0.5, '#2a3331'], [1, '#0c1110']]));
  }
  // brace ring
  for (const [x0, y0, x1, y1] of [[112, 336, 208, 336], [160, 350, 86, 386], [160, 350, 240, 386]] as const) {
    const b = tubeEdges([[x0, y0], [x1, y1]], 3.6, 3.6, 4);
    fillPath(ctx, (c) => traceEdges(c, b.l, b.r), '#2c3735');
  }
  // pole
  const pole = tubeEdges([[160, 316], [160, 190], [160, 128]], 7.6, 6, 8);
  fillPath(ctx, (c) => traceEdges(c, pole.l, pole.r), lin(ctx, 150, 0, 170, 0, [[0, '#101716'], [0.28, '#3d4a47'], [0.5, '#8a9a94'], [0.68, '#4a5a57'], [1, '#161d1c']]));
  hazardStripes(ctx, 149, 238, 22, 20, 9);
  strokeTrace(ctx, (c) => traceRound(c, 150, 238, 22, 20, 2), 'rgba(8,10,9,0.8)', 2, 1);
  // crossbar
  fillPath(ctx, (c) => traceRound(c, 92, 110, 136, 14, 5), lin(ctx, 0, 110, 0, 124, [[0, '#8a9a94'], [0.4, '#4a5a57'], [0.75, '#232d2b'], [1, '#0c1110']]));
  strokeTrace(ctx, (c) => traceRound(c, 92, 110, 136, 14, 5), 'rgba(6,10,9,0.9)', 2.6, 1);
  // flood heads
  const head = (x: number, y: number, rot: number) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    // housing
    fillPath(ctx, (c) => traceRound(c, -32, -24, 64, 48, 7), lin(ctx, 0, -24, 0, 24, [[0, '#5c6b67'], [0.3, '#2e3937'], [0.72, '#161d1c'], [1, '#080c0b']]));
    // fins
    for (let i = 0; i < 5; i += 1) {
      ctx.strokeStyle = 'rgba(10,14,13,0.75)';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(-26 + i * 11, -22);
      ctx.lineTo(-26 + i * 11, -12);
      ctx.stroke();
    }
    // lens
    fillPath(ctx, (c) => traceRound(c, -24, -4, 48, 26, 5), rad(ctx, -2, 8, 2, 40, [[0, '#fffdf0'], [0.34, '#fff0bc'], [0.72, '#ffc46b'], [1, '#a85e22']]));
    // barn doors
    fillPath(ctx, (c) => traceRound(c, -32, 20, 64, 8, 3), lin(ctx, 0, 20, 0, 28, [[0, '#6d7c78'], [1, '#1c2423']]));
    strokeTrace(ctx, (c) => traceRound(c, -32, -24, 64, 48, 7), 'rgba(6,10,9,0.92)', 3, 1);
    // lens glint
    ctx.fillStyle = 'rgba(255,255,246,0.9)';
    ctx.beginPath();
    ctx.ellipse(-8, 4, 10, 5, -0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };
  head(122, 88, 0.16);
  head(200, 88, -0.16);
  // beams & glows
  glow(ctx, 122, 98, 84, C.warmWhite, 0.62);
  glow(ctx, 200, 98, 84, C.warmWhite, 0.62);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const [bx, dir] of [[122, -1], [200, 1]] as const) {
    const g = ctx.createLinearGradient(bx, 100, bx + dir * 80, 400);
    g.addColorStop(0, 'rgba(255,242,204,0.34)');
    g.addColorStop(0.55, 'rgba(255,232,180,0.12)');
    g.addColorStop(1, 'rgba(255,225,170,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(bx - 18, 106);
    ctx.lineTo(bx + 18, 106);
    ctx.lineTo(bx + 96 + dir * 30, 410);
    ctx.lineTo(bx - 96 + dir * 30, 410);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
  // cable down the pole & coil on the ground
  drawRope(ctx, [[166, 160], [174, 240], [168, 330], [182, baseY - 16], [228, baseY - 8], [268, baseY - 16], [282, baseY - 34], [262, baseY - 38], [242, baseY - 24], [252, baseY - 6]], 4.6, 3.6, '#161d1c', { hi: '#6d7c78', dark: '#050807', twist: true, seed: 15 });
  // junction box with amber LED
  fillPath(ctx, (c) => traceRound(c, 162, 300, 26, 34, 5), lin(ctx, 162, 0, 188, 0, [[0, '#5c6b67'], [0.5, '#2c3735'], [1, '#0e1413']]));
  strokeTrace(ctx, (c) => traceRound(c, 162, 300, 26, 34, 5), 'rgba(6,10,9,0.9)', 2.4, 1);
  fillPath(ctx, (c) => traceEllipse(c, 175, 312, 4.6, 4.6), rad(ctx, 174, 311, 0.4, 6, [[0, '#fff6d6'], [0.5, C.amber], [1, '#8a4a1a']]));
  glow(ctx, 175, 312, 18, C.sodium, 0.6);
  softEllipse(ctx, 160, baseY - 8, 86, 12, C.sodium, 0.22);
  grassBlades(ctx, 54, baseY + 4, 22, 7, 24, 21, [C.leafDark, C.leafMid, C.leaf], { lw: 2 });
  grassBlades(ctx, 268, baseY + 4, 22, 7, 24, 23, [C.leafDark, C.leafMid, C.leafLit], { lw: 2 });
  finishSprite(ctx, w, h, 209, 0.15);
});

prop('generator', 260, 260, (ctx, w, h) => {
  const baseY = h * 0.92;
  contactShadow(ctx, 128, baseY - 4, 104, 16, 0.6);
  // mud
  fillPath(ctx, (c) => traceBlob(c, 128, baseY - 2, 112, 14, 3, 0.14, 12), lin(ctx, 0, baseY - 14, 0, baseY + 10, [[0, '#3a3022'], [0.6, '#1d1811'], [1, '#0a0c0a']]));
  // skid frame
  fillPath(ctx, (c) => traceRound(c, 34, baseY - 34, 194, 22, 6), lin(ctx, 0, baseY - 34, 0, baseY - 12, [[0, '#7d8c87'], [0.35, '#3d4a47'], [0.75, '#1c2423'], [1, '#0a0f0e']]));
  strokeTrace(ctx, (c) => traceRound(c, 34, baseY - 34, 194, 22, 6), 'rgba(5,9,8,0.9)', 2.8, 1);
  fillPath(ctx, (c) => traceRound(c, 46, baseY - 46, 170, 16, 4), lin(ctx, 0, baseY - 46, 0, baseY - 30, [[0, '#5c6b67'], [1, '#202927']]));
  // main housing
  fillPath(ctx, (c) => traceSmooth(c, [[52, baseY - 46], [50, baseY - 108], [62, baseY - 136], [112, baseY - 146], [150, baseY - 140], [164, baseY - 120], [170, baseY - 46]], true, 0.24), lin(ctx, 44, baseY - 150, 176, baseY - 40, [[0, '#ffb46a'], [0.2, '#e08038'], [0.46, '#b45a24'], [0.74, '#7a3a18'], [1, '#2e160a']]));
  clipTo(ctx, (c) => traceSmooth(c, [[52, baseY - 46], [50, baseY - 108], [62, baseY - 136], [112, baseY - 146], [150, baseY - 140], [164, baseY - 120], [170, baseY - 46]], true, 0.24), (c) => {
    // louver vents
    for (let i = 0; i < 6; i += 1) {
      fillPath(ctx, (p) => traceRound(p, 64, baseY - 126 + i * 11, 54, 6, 3), lin(ctx, 0, baseY - 126 + i * 11, 0, baseY - 120 + i * 11, [[0, '#2a160c'], [0.6, '#120b07'], [1, '#5a2c12']]));
      ctx.fillStyle = 'rgba(255,200,140,0.2)';
      ctx.fillRect(64, baseY - 126 + i * 11, 54, 1.6);
    }
    // label stencil
    c.save();
    c.translate(94, baseY - 64);
    c.rotate(-0.02);
    textAt(ctx, 'NUBLAR', 0, 0, 15, 'rgba(250,240,214,0.86)', { spacing: 2.4 });
    textAt(ctx, 'POWER', 0, 16, 10, 'rgba(250,240,214,0.72)', { spacing: 3, font: F_EN_SANS });
    c.restore();
    // hazard corner
    hazardStripes(c, 52, baseY - 56, 118, 10, 8);
    // grime / wet
    rustPatch(c, 150, baseY - 84, 14, 20, 31, 0.7);
    rustPatch(c, 60, baseY - 60, 12, 14, 32, 0.6);
    noiseOver(ctx, 46, baseY - 150, 132, 110, { seed: 33, alpha: 0.34, scale: 1.2, cells: 5 });
    wetLine(ctx, [[64, baseY - 130], [108, baseY - 140], [142, baseY - 136]], 'rgba(255,244,220,0.55)', 2.8, 0.66);
  });
  strokeTrace(ctx, (c) => traceSmooth(c, [[52, baseY - 46], [50, baseY - 108], [62, baseY - 136], [112, baseY - 146], [150, baseY - 140], [164, baseY - 120], [170, baseY - 46]], true, 0.24), 'rgba(8,8,6,0.92)', 3.4, 1);
  // fuel tank on top
  fillPath(ctx, (c) => traceRound(c, 76, baseY - 168, 72, 30, 10), lin(ctx, 0, baseY - 168, 0, baseY - 138, [[0, '#c2b07a'], [0.28, '#8a7a4c'], [0.62, '#4e4428'], [1, '#1e1a0e']]));
  strokeTrace(ctx, (c) => traceRound(c, 76, baseY - 168, 72, 30, 10), 'rgba(8,8,6,0.9)', 3, 1);
  fillPath(ctx, (c) => traceRound(c, 106, baseY - 176, 16, 10, 3), lin(ctx, 0, baseY - 176, 0, baseY - 166, [[0, '#9a8f68'], [1, '#3a3420']]));
  wetLine(ctx, [[84, baseY - 162], [132, baseY - 162]], 'rgba(255,248,226,0.6)', 2.4, 0.6);
  // engine cylinder at left
  fillPath(ctx, (c) => traceRound(c, 42, baseY - 122, 26, 54, 8), lin(ctx, 42, 0, 68, 0, [[0, '#1a211f'], [0.35, '#4a5754'], [0.55, '#8b9a95'], [0.75, '#3d4a47'], [1, '#101615']]));
  for (let i = 0; i < 5; i += 1) {
    fillPath(ctx, (c) => traceRound(c, 40, baseY - 116 + i * 9, 30, 5, 2), lin(ctx, 0, baseY - 116 + i * 9, 0, baseY - 111 + i * 9, [[0, '#8b9a95'], [0.5, '#3d4a47'], [1, '#101615']]));
  }
  // exhaust stack + smoke
  fillPath(ctx, (c) => traceRound(c, 58, baseY - 196, 13, 56, 5), lin(ctx, 58, 0, 71, 0, [[0, '#3d4a47'], [0.45, '#1c2423'], [1, '#080c0b']]));
  fillPath(ctx, (c) => traceRound(c, 54, baseY - 204, 21, 12, 4), lin(ctx, 0, baseY - 204, 0, baseY - 192, [[0, '#7d8c87'], [1, '#1c2423']]));
  for (const [sx, sy, sr, al] of [[68, baseY - 208, 9, 0.32], [78, baseY - 218, 11, 0.22], [90, baseY - 225, 13, 0.13]] as const) {
    softEllipse(ctx, sx, sy, sr, sr * 0.8, '#d9d4c0', al);
  }
  // control panel on the right
  fillPath(ctx, (c) => traceRound(c, 172, baseY - 132, 52, 86, 7), lin(ctx, 172, 0, 224, 0, [[0, '#e2b25c'], [0.3, '#a37a32'], [0.66, '#5c4218'], [1, '#241a08']]));
  clipTo(ctx, (c) => traceRound(c, 172, baseY - 132, 52, 86, 7), (c) => {
    noiseOver(ctx, 170, baseY - 136, 56, 92, { seed: 35, alpha: 0.34, scale: 1, cells: 5 });
    // gauges
    for (const [gx, gy, gr] of [[190, baseY - 114, 10], [206, baseY - 114, 8]] as const) {
      fillPath(ctx, (p) => traceEllipse(p, gx, gy, gr, gr), rad(ctx, gx - 2, gy - 2, 1, gr * 1.2, [[0, '#f2ecd2'], [0.65, '#b8ad84'], [1, '#3a3420']]));
      c.strokeStyle = 'rgba(8,10,8,0.9)';
      c.lineWidth = 2.4;
      c.beginPath();
      c.arc(gx, gy, gr, 0, Math.PI * 2);
      c.stroke();
      c.strokeStyle = '#a3261a';
      c.lineWidth = 1.8;
      c.beginPath();
      c.moveTo(gx, gy);
      c.lineTo(gx + gr * 0.5, gy - gr * 0.55);
      c.stroke();
    }
    // breakers
    for (let i = 0; i < 3; i += 1) {
      fillPath(ctx, (p) => traceRound(p, 182 + i * 13, baseY - 94, 9, 18, 2), lin(ctx, 0, baseY - 94, 0, baseY - 76, [[0, '#e8e0c2'], [0.5, '#8a8264'], [1, '#2a2618']]));
    }
    // amber / red pilot lights
    for (const [lx, ly, col] of [[192, baseY - 64, C.amber], [208, baseY - 64, C.red]] as const) {
      fillPath(ctx, (p) => traceEllipse(p, lx, ly, 4.6, 4.6), rad(ctx, lx - 1, ly - 1, 0.5, 6, [[0, '#fffbe8'], [0.45, col], [1, '#4a1a0c']]));
      glow(ctx, lx, ly, 16, col, 0.55);
    }
    textAt(ctx, 'POWER', 198, baseY - 50, 8, 'rgba(30,22,10,0.85)', { spacing: 1.2, font: F_EN_SANS });
  });
  strokeTrace(ctx, (c) => traceRound(c, 172, baseY - 132, 52, 86, 7), 'rgba(8,8,6,0.92)', 3, 1);
  // cable reel at right front
  fillPath(ctx, (c) => traceEllipse(c, 222, baseY - 30, 20, 26), rad(ctx, 216, baseY - 38, 2, 28, [[0, '#5c6b67'], [0.55, '#2c3735'], [1, '#0c1110']]));
  for (let k = 1; k <= 3; k += 1) {
    ctx.strokeStyle = 'rgba(10,14,13,0.8)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(222, baseY - 30, 6 * k, 8 * k, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.strokeStyle = '#d9a03c';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.ellipse(222, baseY - 30, 14, 20, 0, 0.4, 2.2);
  ctx.stroke();
  // handles
  drawBranch(ctx, [[34, baseY - 94], [22, baseY - 104], [22, baseY - 126], [34, baseY - 132]], 5, 5, { base: '#2c3735', dark: '#0c1110', hi: '#9aa9a3', bark: 0.2, seed: 5, moss: 0 });
  // grass
  grassBlades(ctx, 40, baseY + 4, 22, 6, 24, 41, [C.leafDark, C.leafMid, C.leaf], { lw: 2 });
  grassBlades(ctx, 222, baseY + 4, 24, 7, 26, 43, [C.leafDark, C.leafMid, C.leaf], { lw: 2 });
  finishSprite(ctx, w, h, 210, 0.16);
});

prop('breaker_box', 210, 230, (ctx, w, h) => {
  ctx.save();
  ctx.translate(12, 0);
  const baseY = h * 0.92;
  contactShadow(ctx, 88, baseY - 4, 62, 12, 0.6);
  // concrete footing + post
  fillPath(ctx, (c) => traceBlob(c, 88, baseY - 12, 44, 13, 3, 0.1, 12), lin(ctx, 0, baseY - 26, 0, baseY + 2, [[0, '#8a948a'], [0.45, '#555f5a'], [1, '#202724']]));
  fillPath(ctx, (c) => traceRound(c, 80, 120, 16, baseY - 132, 4), lin(ctx, 80, 0, 96, 0, [[0, '#1e2827'], [0.3, '#5c6b67'], [0.5, '#9aa9a3'], [0.72, '#4a5754'], [1, '#101615']]));
  hazardStripes(ctx, 80, 170, 16, 20, 8);
  strokeTrace(ctx, (c) => traceRound(c, 80, 170, 16, 20, 2), 'rgba(8,10,9,0.8)', 2, 1);
  // conduits
  for (const [cx, cw] of [[64, 8], [70, 6]] as const) {
    fillPath(ctx, (c) => traceRound(c, cx, 24, cw, 72, 3), lin(ctx, cx, 0, cx + cw, 0, [[0, '#1a2221'], [0.5, '#6d7c78'], [1, '#1a2221']]));
  }
  // cabinet body (open door to the right)
  fillPath(ctx, (c) => traceRound(c, 34, 48, 108, 148, 8), lin(ctx, 40, 48, 142, 196, [[0, '#8b9a95'], [0.24, '#4a5a57'], [0.56, '#2c3735'], [0.86, '#151c1b'], [1, '#080c0b']]));
  // interior (recessed)
  fillPath(ctx, (c) => traceRound(c, 42, 56, 92, 132, 5), lin(ctx, 46, 60, 130, 184, [[0, '#1c2a2b'], [0.5, '#0e1819'], [1, '#060c0c']]));
  clipTo(ctx, (c) => traceRound(c, 42, 56, 92, 132, 5), (c) => {
    // back plate
    fillPath(ctx, (p) => traceRound(p, 50, 66, 76, 112, 4), lin(ctx, 0, 66, 0, 178, [[0, '#40504f'], [0.5, '#2a3635'], [1, '#141c1c']]));
    // bus bars
    for (const [bx, col] of [[60, '#c9a23c'], [72, '#b04a2a'], [84, '#3a6b7a']] as const) {
      fillPath(ctx, (p) => traceRound(p, bx, 74, 6, 92, 2), lin(ctx, bx, 0, bx + 6, 0, [[0, lighten(col, 0.45)], [0.5, col], [1, darken(col, 0.6)]]));
    }
    // breaker rows
    for (let i = 0; i < 4; i += 1) {
      for (let j = 0; j < 2; j += 1) {
        const bx = 94 + j * 16;
        const by = 84 + i * 20;
        fillPath(ctx, (p) => traceRound(p, bx, by, 12, 15, 2), lin(ctx, 0, by, 0, by + 15, [[0, '#e6dfc4'], [0.45, '#a39a7a'], [1, '#3a3624']]));
        ctx.fillStyle = i === 0 ? '#d9b040' : '#2a2a22';
        ctx.fillRect(bx + 3, by + (i === 0 ? 4 : 8), 6, 6);
      }
    }
    // big main lever (red handle, down/off) on the left
    fillPath(ctx, (p) => traceRound(p, 50, 88, 26, 54, 5), lin(ctx, 50, 0, 76, 0, [[0, '#8a7a54'], [0.5, '#4a3f28'], [1, '#1c170e']]));
    fillPath(ctx, (p) => traceRound(p, 56, 94, 14, 32, 5), lin(ctx, 56, 0, 70, 0, [[0, '#ffb46a'], [0.35, '#e05a2a'], [0.7, '#a32a18'], [1, '#3a0c08']]));
    strokeTrace(ctx, (p) => traceRound(p, 56, 94, 14, 32, 5), 'rgba(8,8,6,0.9)', 2.4, 1);
    ctx.globalAlpha = 1;
    textAt(ctx, 'MAIN', 63, 158, 8, 'rgba(242,235,214,0.82)', { spacing: 1.4, font: F_EN_SANS });
    // indicator lamps
    for (const [lx, ly, col] of [[108, 72, C.red], [122, 72, C.amber]] as const) {
      fillPath(ctx, (p) => traceEllipse(p, lx, ly, 4.4, 4.4), rad(ctx, lx - 1, ly - 1, 0.4, 6, [[0, '#fffbe8'], [0.45, col], [1, '#4a1a0c']]));
      glow(ctx, lx, ly, 15, col, 0.6);
    }
    // warning sticker
    fillPath(ctx, (p) => traceRound(p, 92, 152, 34, 22, 3), '#e0b83c');
    textAt(ctx, '高压', 109, 160, 10, '#17150d', { font: F_CN_SERIF, weight: 800 });
    textAt(ctx, 'DANGER', 109, 170, 5.6, '#17150d', { font: F_EN_SANS, spacing: 1 });
    noiseOver(ctx, 40, 54, 98, 138, { seed: 37, alpha: 0.32, scale: 1, cells: 5 });
  });
  // harness wires
  for (let i = 0; i < 4; i += 1) {
    ctx.strokeStyle = ['#c9a23c', '#b04a2a', '#3a6b7a', '#8a8a52'][i];
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(114 + i * 4, 158);
    ctx.bezierCurveTo(128 + i * 6, 180, 112 + i * 3, 196, 118 + i * 4, 210);
    ctx.stroke();
  }
  // open door (to the right), hazard + warning label
  ctx.save();
  ctx.translate(146, 52);
  ctx.rotate(0.1);
  fillPath(ctx, (c) => traceRound(c, 0, 0, 34, 144, 6), lin(ctx, 0, 0, 34, 0, [[0, '#8b9a95'], [0.3, '#4a5a57'], [0.7, '#232d2b'], [1, '#101615']]));
  clipTo(ctx, (c) => traceRound(c, 0, 0, 34, 144, 6), (c) => {
    hazardStripes(c, 0, 100, 34, 16, 8);
    rustPatch(c, 22, 40, 10, 20, 31, 0.75);
    noiseOver(ctx, 0, 0, 34, 144, { seed: 32, alpha: 0.36, scale: 1, cells: 5 });
    softEllipse(ctx, 8, 30, 16, 40, C.sodium, 0.3);
  });
  strokeTrace(ctx, (c) => traceRound(c, 0, 0, 34, 144, 6), 'rgba(6,10,9,0.92)', 3, 1);
  // warning triangle on the door
  fillPath(ctx, (c) => tracePoly(c, [[17, 40], [32, 68], [2, 68]]), '#e0b83c');
  strokeTrace(ctx, (c) => tracePoly(c, [[17, 40], [32, 68], [2, 68]]), 'rgba(10,10,8,0.9)', 2.4, 1);
  fillPath(ctx, (c) => tracePoly(c, [[18, 49], [21, 58], [19, 58], [21, 64], [14, 54], [17, 54]]), '#14150f');
  ctx.restore();
  // hinges
  for (const hy of [66, 120, 174]) rivets(ctx, [[140, hy]], 3.2);
  // glow from interior lamps
  glow(ctx, 100, 88, 34, C.red, 0.42);
  glow(ctx, 122, 76, 26, C.amber, 0.5);
  // small amber lamp on top
  fillPath(ctx, (c) => traceRound(c, 70, 34, 36, 18, 6), lin(ctx, 0, 34, 0, 52, [[0, '#657873'], [0.5, '#2c3b37'], [1, '#0e1413']]));
  fillPath(ctx, (c) => traceEllipse(c, 88, 42, 8, 6), rad(ctx, 86, 40, 0.5, 9, [[0, '#fff6d6'], [0.45, C.amber], [1, '#7a3a14']]));
  glow(ctx, 88, 42, 30, C.sodium, 0.62);
  // rust, moss & grass
  rustPatch(ctx, 42, 188, 12, 10, 33, 0.75);
  softEllipse(ctx, 58, baseY - 4, 18, 6, C.moss, 0.8);
  grassBlades(ctx, 44, baseY + 2, 22, 7, 26, 51, [C.leafDark, C.leafMid, C.leaf], { lw: 2 });
  grassBlades(ctx, 132, baseY + 2, 24, 7, 24, 53, [C.leafDark, C.leafMid, C.leaf], { lw: 2 });
  ctx.restore();
  finishSprite(ctx, w, h, 211, 0.15);
});

prop('radio_tower', 340, 680, (ctx, w, h) => {
  const baseY = h * 0.92;
  contactShadow(ctx, 170, baseY - 4, 116, 20, 0.6);
  // guy wires
  for (const [gx, gy] of [[40, baseY - 8], [300, baseY - 8], [62, baseY - 2]] as const) {
    ctx.strokeStyle = 'rgba(5,9,8,0.9)';
    ctx.lineWidth = 3.6;
    ctx.beginPath();
    ctx.moveTo(168, 180);
    ctx.lineTo(gx, gy);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(170,186,178,0.7)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(168, 180);
    ctx.lineTo(gx, gy);
    ctx.stroke();
    fillPath(ctx, (c) => traceRound(c, gx - 10, gy - 6, 20, 10, 3), lin(ctx, 0, gy - 6, 0, gy + 4, [[0, '#7d8c87'], [1, '#1c2423']]));
  }
  // base pad + equipment cabinet + cable
  fillPath(ctx, (c) => traceBlob(c, 170, baseY - 10, 92, 18, 3, 0.08, 14), lin(ctx, 0, baseY - 28, 0, baseY + 8, [[0, '#7d8780'], [0.45, '#4a5550'], [1, '#1a211f']]));
  fillPath(ctx, (c) => traceRound(c, 196, baseY - 58, 62, 44, 6), lin(ctx, 196, 0, 258, 0, [[0, '#8b9a95'], [0.28, '#4a5a57'], [0.68, '#232d2b'], [1, '#0c1110']]));
  clipTo(ctx, (c) => traceRound(c, 196, baseY - 58, 62, 44, 6), (c) => {
    hazardStripes(c, 196, baseY - 26, 62, 8, 7);
    rustPatch(c, 244, baseY - 46, 10, 12, 21, 0.8);
    noiseOver(ctx, 196, baseY - 60, 64, 48, { seed: 22, alpha: 0.36, scale: 1, cells: 5 });
    fillPath(ctx, (p) => traceEllipse(p, 214, baseY - 42, 4, 4), rad(ctx, 213, baseY - 43, 0.4, 5, [[0, '#fff6d6'], [0.5, C.amber], [1, '#7a3a14']]));
  });
  strokeTrace(ctx, (c) => traceRound(c, 196, baseY - 58, 62, 44, 6), 'rgba(6,10,9,0.9)', 2.8, 1);
  glow(ctx, 214, baseY - 42, 18, C.sodium, 0.56);
  drawRope(ctx, [[196, baseY - 28], [170, baseY - 20], [150, baseY - 24], [140, baseY - 14]], 4.6, 3.6, '#141b1a', { hi: '#6d7c78', dark: '#050807', twist: true, seed: 8 });
  // lattice mast
  const legL: Pt[] = [[124, baseY - 16], [136, 400], [148, 210], [158, 74]];
  const legR: Pt[] = [[216, baseY - 16], [204, 400], [192, 210], [182, 74]];
  const legDraw = (pts: Pt[], r0: number, r1: number, seed: number) => {
    const t = tubeEdges(pts, r0, r1, 8);
    fillPath(ctx, (c) => traceEdges(c, t.l, t.r), lin(ctx, 110, 0, 230, 0, [[0, '#0c1110'], [0.3, '#3d4a47'], [0.5, '#8b9a95'], [0.7, '#3d4a47'], [1, '#0c1110']]));
    clipTo(ctx, (c) => traceEdges(c, t.l, t.r), (c) => {
      // red/white aviation bands on the upper mast
      for (let k = 0; k < 3; k += 1) {
        if (k % 2 === 0) {
          ctx.fillStyle = 'rgba(190,52,36,0.82)';
          ctx.fillRect(120, 240 + k * 52 + (seed % 2) * 10, 120, 22);
        }
      }
      rustPatch(c, 140, baseY - 120, 9, 26, seed, 0.8);
      noiseOver(ctx, 110, 60, 120, baseY - 70, { seed: seed + 4, alpha: 0.36, scale: 1.2, cells: 5 });
      wetLine(ctx, [[138, baseY - 40], [150, 300], [164, 100]], 'rgba(240,246,240,0.55)', 2.4, 0.64);
    });
  };
  // cross bracing
  const levels = [baseY - 20, 450, 360, 282, 214, 158, 110, 78];
  for (let i = 0; i < levels.length - 1; i += 1) {
    const y0 = levels[i];
    const y1 = levels[i + 1];
    const xl0 = lerp(126, 158, (baseY - 16 - y0) / (baseY - 16 - 74));
    const xr0 = lerp(214, 182, (baseY - 16 - y0) / (baseY - 16 - 74));
    const xl1 = lerp(126, 158, (baseY - 16 - y1) / (baseY - 16 - 74));
    const xr1 = lerp(214, 182, (baseY - 16 - y1) / (baseY - 16 - 74));
    for (const [ax, bx] of [[xl0, xr1], [xr0, xl1]] as const) {
      const t = tubeEdges([[ax, y0], [bx, y1]], 3.4, 2.8, 4);
      fillPath(ctx, (c) => traceEdges(c, t.l, t.r), '#2c3735');
      strokeTrace(ctx, (c) => traceEdges(c, t.l, t.r), 'rgba(8,12,11,0.9)', 1.8, 1);
      wetLine(ctx, [[ax, y0], [bx, y1]], 'rgba(200,214,208,0.36)', 1.6, 0.5);
    }
    // horizontal braces
    const t = tubeEdges([[xl0, y0], [xr0, y0]], 3, 3, 4);
    fillPath(ctx, (c) => traceEdges(c, t.l, t.r), '#33403d');
  }
  legDraw(legN(legL), 9, 5, 3);
  legDraw(legN(legR), 9, 5, 4);
  function legN(pts: Pt[]): Pt[] { return pts; }
  // cables drooping between antennas
  for (const [x0, y0, x1, y1] of [[150, 200, 188, 180], [170, 300, 196, 280]] as const) {
    drawRope(ctx, [[x0, y0], [(x0 + x1) / 2, Math.max(y0, y1) + 22], [x1, y1]], 3.2, 2.6, '#141b1a', { hi: '#6d7c78', dark: '#050807', twist: false, seed: 19 });
  }
  // dish antennas
  const dish = (cx: number, cy: number, rr: number, ang: number, seed: number) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(ang);
    fillPath(ctx, (c) => traceEllipse(c, 0, 0, rr * 0.52, rr), lin(ctx, -rr * 0.5, 0, rr * 0.5, 0, [[0, '#8b9a95'], [0.32, '#4a5a57'], [0.62, '#232d2b'], [1, '#0a0f0e']]));
    strokeTrace(ctx, (c) => traceEllipse(c, 0, 0, rr * 0.52, rr), 'rgba(6,10,9,0.92)', 3, 1);
    fillPath(ctx, (c) => traceEllipse(c, rr * 0.2, 0, rr * 0.3, rr * 0.74), rad(ctx, rr * 0.32, -rr * 0.1, 1, rr, [[0, '#f4f0dc'], [0.4, '#c9c2a8'], [0.78, '#5c6b67'], [1, '#1c2423']]));
    strokeTrace(ctx, (c) => traceEllipse(c, rr * 0.2, 0, rr * 0.3, rr * 0.74), 'rgba(6,10,9,0.9)', 2.4, 1);
    ctx.fillStyle = 'rgba(240,248,244,0.6)';
    ctx.beginPath();
    ctx.ellipse(-rr * 0.2, -rr * 0.45, rr * 0.1, rr * 0.3, 0.3, 0, Math.PI * 2);
    ctx.fill();
    // feed horn
    ctx.strokeStyle = '#2c3735';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(rr * 0.2, 0);
    ctx.lineTo(rr * 0.72, 0);
    ctx.stroke();
    fillPath(ctx, (c) => traceEllipse(c, rr * 0.76, 0, rr * 0.14, rr * 0.14), '#5c6b67');
    ctx.restore();
  };
  dish(112, 292, 34, -0.5, 5);
  dish(232, 236, 30, 0.42, 6);
  dish(126, 180, 24, -0.46, 7);
  // whip antennas
  for (const [ax, ay, bx, by] of [[160, 78, 150, 26], [180, 78, 196, 20], [144, 250, 124, 200]] as const) {
    ctx.strokeStyle = '#0e1413';
    ctx.lineWidth = 3.4;
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(bx, by);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(190,204,198,0.6)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(bx, by);
    ctx.stroke();
  }
  // top beacon
  fillPath(ctx, (c) => traceRound(c, 162, 58, 16, 20, 4), lin(ctx, 0, 58, 0, 78, [[0, '#5c6b67'], [1, '#141b1a']]));
  fillPath(ctx, (c) => traceEllipse(c, 170, 56, 9, 9), rad(ctx, 168, 54, 0.5, 11, [[0, '#fff0e0'], [0.4, C.redHot], [0.8, C.redDeep], [1, '#3a0a06']]));
  glow(ctx, 170, 56, 48, C.red, 0.8);
  glow(ctx, 170, 56, 20, C.redHot, 0.85);
  // crown light strips
  for (const [lx, ly] of [[152, 96], [188, 96]] as const) {
    fillPath(ctx, (c) => traceEllipse(c, lx, ly, 4.4, 4.4), rad(ctx, lx - 1, ly - 1, 0.5, 5.6, [[0, '#fffbe8'], [0.5, C.amber], [1, '#7a3a14']]));
    glow(ctx, lx, ly, 18, C.sodium, 0.6);
  }
  // base grass & warning sign
  parkSign(ctx, 30, baseY - 66, 74, 46, {
    bg: '#d9b03c', border: '#14150f', seed: 44, rust: 0.5,
    lines: [{ text: '无线电台', size: 13, y: 17, font: F_CN_SERIF, color: '#14150f', weight: 800 }, { text: 'RADIO MAST', size: 8, y: 32, font: F_EN_SANS, color: '#14150f', spacing: 1.2 }],
  });
  grassBlades(ctx, 94, baseY + 4, 26, 8, 28, 61, [C.leafDark, C.leafMid, C.leaf], { lw: 2 });
  grassBlades(ctx, 256, baseY + 4, 26, 8, 26, 63, [C.leafDark, C.leafMid, C.leafLit], { lw: 2 });
  finishSprite(ctx, w, h, 212, 0.17);
});

prop('ranger_station', 900, 680, (ctx, w, h) => {
  const baseY = h * 0.92;
  contactShadow(ctx, w * 0.5, baseY - 12, 400, 34, 0.66);
  // ground plants behind porch
  for (let i = 0; i < 6; i += 1) {
    const r = rng(600 + i);
    leaf(ctx, 56 + i * 8, baseY - 118 - (i % 2) * 14, 44 + r() * 20, 14, -1.9 + r() * 0.7, 8, TONES_FERN[1 + (i % 2)], { alpha: 0.94 });
  }

  // ---- stone foundation ----
  fillPath(ctx, (c) => traceRound(c, 104, baseY - 66, 700, 56, 6), lin(ctx, 0, baseY - 66, 0, baseY - 10, [[0, '#8a948c'], [0.34, '#5c6862'], [0.72, '#39443f'], [1, '#1a211e']]));
  clipTo(ctx, (c) => traceRound(c, 104, baseY - 66, 700, 56, 6), (c) => {
    const rr = rng(17);
    for (let row = 0; row < 3; row += 1) {
      const y = baseY - 60 + row * 18;
      c.strokeStyle = 'rgba(8,12,11,0.55)';
      c.lineWidth = 2;
      for (let col = 0; col < 12; col += 1) {
        const x = 110 + col * 60 + (row % 2 ? 28 : 0);
        c.beginPath();
        c.moveTo(x, y + 2);
        c.lineTo(x + (rr() - 0.5) * 6, y + 18);
        c.stroke();
      }
      c.strokeStyle = 'rgba(180,190,180,0.22)';
      c.beginPath();
      c.moveTo(108, y);
      c.lineTo(796, y);
      c.stroke();
    }
    noiseOver(ctx, 100, baseY - 68, 708, 60, { seed: 18, alpha: 0.36, scale: 1.4, cells: 5 });
    mossOnBase(c, 100, baseY - 30, 700, 26);
  });
  // moss helper inline (declared below via function hoisting)
  function mossOnBase(c: C2D, x: number, y: number, wd: number, hh: number): void {
    for (let i = 0; i < 12; i += 1) {
      const r = rng(900 + i);
      softEllipse(ctx, x + r() * wd, y + r() * hh, 16 + r() * 22, 6 + r() * 8, C.moss, 0.75);
    }
  }

  // ---- porch deck ----
  fillPath(ctx, (c) => traceRound(c, 82, baseY - 58, 744, 48, 6), lin(ctx, 0, baseY - 58, 0, baseY - 10, [[0, '#a07a4a'], [0.3, '#6d4e2a'], [0.7, '#3f2c17'], [1, '#1c130b']]));
  clipTo(ctx, (c) => traceRound(c, 82, baseY - 58, 744, 48, 6), (c) => {
    // plank lines
    for (let i = 0; i < 8; i += 1) {
      const y = baseY - 56 + i * 6;
      c.strokeStyle = 'rgba(16,11,7,0.72)';
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(84, y);
      c.lineTo(824, y + (i % 2 ? 1 : -1));
      c.stroke();
      c.strokeStyle = 'rgba(240,214,164,0.2)';
      c.beginPath();
      c.moveTo(84, y + 2.4);
      c.lineTo(824, y + 2.4);
      c.stroke();
    }
    noiseOver(ctx, 80, baseY - 60, 750, 54, { seed: 24, alpha: 0.36, scale: 1.3, cells: 5 });
    // warm spill from porch lamp
    softEllipse(ctx, 512, baseY - 36, 120, 22, C.sodium, 0.44);
    softEllipse(ctx, 240, baseY - 34, 70, 16, C.sodium, 0.26);
    softEllipse(ctx, 660, baseY - 34, 70, 16, C.sodium, 0.26);
  });
  strokeTrace(ctx, (c) => traceRound(c, 82, baseY - 58, 744, 48, 6), 'rgba(8,7,5,0.92)', 3.4, 1);
  // steps
  for (let i = 0; i < 3; i += 1) {
    fillPath(ctx, (c) => traceRound(c, 386 - i * 10, baseY - 16 + i * 10, 128 + i * 20, 13, 4), lin(ctx, 0, baseY - 16 + i * 10, 0, baseY - 3 + i * 10, [[0, '#a07a4a'], [0.5, '#5c4124'], [1, '#241810']]));
    strokeTrace(ctx, (c) => traceRound(c, 386 - i * 10, baseY - 16 + i * 10, 128 + i * 20, 13, 4), 'rgba(8,7,5,0.9)', 2.6, 1);
    softEllipse(ctx, 450, baseY - 9 + i * 10, 64, 4, C.sodium, 0.28);
  }

  // ---- cabin body: horizontal timber siding ----
  const bodyPts: Pt[] = [[128, baseY - 74], [128, 326], [770, 326], [770, baseY - 74]];
  fillPath(ctx, (c) => tracePoly(c, bodyPts, true), lin(ctx, 128, 0, 770, baseY - 70, [[0, '#8a6a40'], [0.18, '#6a4d2c'], [0.48, '#4a3420'], [0.78, '#2e2014'], [1, '#160f09']]));
  clipTo(ctx, (c) => tracePoly(c, bodyPts, true), (c) => {
    // log/siding courses
    for (let i = 0; i < 15; i += 1) {
      const y = 338 + i * 18;
      ctx.fillStyle = i % 2 ? 'rgba(12,8,5,0.42)' : 'rgba(12,8,5,0.28)';
      ctx.fillRect(126, y, 646, 7);
      c.strokeStyle = 'rgba(232,200,148,0.28)';
      c.lineWidth = 2.4;
      c.beginPath();
      c.moveTo(128, y + 8);
      c.quadraticCurveTo(450, y + 11, 770, y + 8);
      c.stroke();
      c.strokeStyle = 'rgba(10,7,4,0.72)';
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(128, y + 15);
      c.quadraticCurveTo(450, y + 16, 770, y + 15);
      c.stroke();
    }
    // vertical corner posts
    for (const px of [132, 758]) {
      fillPath(ctx, (p) => traceRound(p, px - 13, 326, 26, baseY - 400, 5), lin(ctx, 0, 326, 0, baseY - 70, [[0, '#6a4d2c'], [0.5, '#402d1a'], [1, '#160f09']]));
      wetLine(ctx, [[px - 4, 340], [px - 4, baseY - 96]], 'rgba(244,230,200,0.34)', 2.4, 0.55);
    }
    // warm gradients near windows/door
    softEllipse(ctx, 244, 438, 110, 92, C.sodium, 0.36);
    softEllipse(ctx, 662, 438, 110, 92, C.sodium, 0.36);
    softEllipse(ctx, 452, 480, 70, 80, C.sodium, 0.32);
    // wood grain & knots
    const rr = rng(41);
    for (let i = 0; i < 26; i += 1) {
      const x = 140 + rr() * 620;
      const y = 340 + rr() * 220;
      c.strokeStyle = rr() > 0.5 ? 'rgba(224,192,140,0.16)' : 'rgba(12,8,5,0.34)';
      c.lineWidth = 1 + rr() * 1.6;
      c.beginPath();
      c.moveTo(x, y);
      c.bezierCurveTo(x + 20, y + 3, x + 40, y - 2, x + 64, y + 2);
      c.stroke();
    }
    // shadows under roof & porch overhang
    const sh = c.createLinearGradient(0, 326, 0, 420);
    sh.addColorStop(0, 'rgba(5,6,4,0.82)');
    sh.addColorStop(0.5, 'rgba(5,6,4,0.34)');
    sh.addColorStop(1, 'rgba(5,6,4,0)');
    ctx.fillStyle = sh;
    ctx.fillRect(128, 326, 642, 96);
    // damp / moss at bottom
    softEllipse(ctx, 200, baseY - 84, 120, 16, C.moss, 0.46);
    softEllipse(ctx, 700, baseY - 84, 100, 14, C.moss, 0.42);
    noiseOver(ctx, 120, 320, 660, 300, { seed: 42, alpha: 0.4, scale: 1.5, cells: 5 });
  });
  // corner trim highlight
  strokeTrace(ctx, (c) => tracePoly(c, bodyPts, true), 'rgba(8,6,4,0.92)', 4, 1);

  // ---- windows (warm lit) ----
  litWindow(ctx, 182, 390, 122, 96, { warm: 1, glowR: 150, mullions: [1, 1], frame: '#241a10', seed: 11 });
  litWindow(ctx, 602, 390, 122, 96, { warm: 1, glowR: 150, mullions: [1, 1], frame: '#241a10', seed: 12 });
  // window boxes with plants
  for (const wx of [180, 600]) {
    fillPath(ctx, (c) => traceRound(c, wx - 6, 492, 134, 16, 4), lin(ctx, wx, 492, wx, 508, [[0, '#7a5a34'], [0.5, '#46311b'], [1, '#1c130b']]));
    strokeTrace(ctx, (c) => traceRound(c, wx - 6, 492, 134, 16, 4), 'rgba(8,7,5,0.9)', 2.4, 1);
    for (let i = 0; i < 7; i += 1) {
      const r = rng(wx + i);
      leaf(ctx, wx + 10 + i * 18, 494, 22 + r() * 12, 8, -1.4 + r() * 1.2, 5, TONES_JUNGLE[3 + (i % 2)], { vein: true });
      if (i % 2 === 0) {
        fillPath(ctx, (c) => traceEllipse(c, wx + 14 + i * 18, 494 - 6 - r() * 8, 4, 4), rad(ctx, wx + 12 + i * 18, 486, 0.5, 5, [[0, '#ffe6a0'], [0.6, '#d96a2a'], [1, '#5a1e0c']]));
      }
    }
  }

  // ---- front door ----
  fillPath(ctx, (c) => traceRound(c, 408, 386, 92, 178, 6), lin(ctx, 0, 386, 0, 564, [[0, '#5a3f22'], [0.45, '#3a2816'], [0.86, '#1e140c'], [1, '#0e0a06']]));
  clipTo(ctx, (c) => traceRound(c, 408, 386, 92, 178, 6), (c) => {
    // door planks
    for (let i = 1; i < 4; i += 1) {
      c.strokeStyle = 'rgba(8,6,4,0.8)';
      c.lineWidth = 2.6;
      c.beginPath();
      c.moveTo(408 + i * 23, 388);
      c.lineTo(408 + i * 23, 562);
      c.stroke();
    }
    // glass pane with warm light
    fillPath(ctx, (p) => traceRound(p, 424, 404, 60, 62, 4), lin(ctx, 0, 404, 0, 466, [[0, '#fff2c4'], [0.45, '#ffd98a'], [0.82, '#f2a84e'], [1, '#a85a22']]));
    c.strokeStyle = 'rgba(12,9,6,0.9)';
    c.lineWidth = 4;
    c.strokeRect(424, 404, 60, 62);
    c.beginPath();
    c.moveTo(454, 404);
    c.lineTo(454, 466);
    c.stroke();
    // warm leak at the bottom
    softEllipse(ctx, 454, 556, 44, 16, C.sodium, 0.55);
    noiseOver(ctx, 406, 384, 96, 182, { seed: 44, alpha: 0.34, scale: 1, cells: 5 });
    // paper notice on the door
    fillPath(ctx, (p) => traceRound(p, 430, 488, 44, 46, 3), lin(ctx, 0, 488, 0, 534, [[0, '#efe7ce'], [0.7, '#c9bf9f'], [1, '#8f866a']]));
    c.save();
    c.translate(452, 500);
    c.rotate(-0.04);
    textAt(ctx, '护林站', 0, 0, 12, 'rgba(32,26,16,0.9)', { font: F_CN_SERIF, weight: 800 });
    textAt(ctx, 'RANGER', 0, 12, 6.4, 'rgba(32,26,16,0.75)', { font: F_EN_SANS, spacing: 1.2 });
    textAt(ctx, 'POST', 0, 20, 6.4, 'rgba(32,26,16,0.75)', { font: F_EN_SANS, spacing: 1.2 });
    c.restore();
    rivets(ctx, [[436, 498], [468, 498]], 2.2);
  });
  strokeTrace(ctx, (c) => traceRound(c, 408, 386, 92, 178, 6), 'rgba(8,6,4,0.94)', 4, 1);
  // brass handle & kick plate
  fillPath(ctx, (c) => traceRound(c, 480, 470, 10, 24, 4), rad(ctx, 483, 474, 0.5, 14, [[0, '#fff0bc'], [0.4, C.brassLit], [0.8, C.brassDark], [1, '#2a1c08']]));
  strokeTrace(ctx, (c) => traceRound(c, 480, 470, 10, 24, 4), 'rgba(8,7,5,0.9)', 2, 1);
  fillPath(ctx, (c) => traceRound(c, 414, 540, 80, 14, 3), lin(ctx, 414, 0, 494, 0, [[0, '#7a6a4c'], [0.5, '#b8a070'], [1, '#4a3c24']]));

  // ---- porch posts & railings ----
  for (const px of [112, 282, 620, 790]) {
    const postGrad = lin(ctx, px - 11, 0, px + 11, 0, [[0, '#1a120c'], [0.3, '#5c4124'], [0.52, '#a07a48'], [0.74, '#4a3420'], [1, '#160f09']]);
    fillPath(ctx, (c) => traceRound(c, px - 11, 330, 22, baseY - 392, 4), postGrad);
    // capital & base
    fillPath(ctx, (c) => traceRound(c, px - 15, 326, 30, 14, 3), lin(ctx, 0, 326, 0, 340, [[0, '#a07a48'], [0.5, '#5c4124'], [1, '#241810']]));
    fillPath(ctx, (c) => traceRound(c, px - 15, baseY - 72, 30, 16, 3), lin(ctx, 0, baseY - 72, 0, baseY - 56, [[0, '#a07a48'], [0.5, '#5c4124'], [1, '#241810']]));
    strokeTrace(ctx, (c) => traceRound(c, px - 11, 330, 22, baseY - 392, 4), 'rgba(8,6,4,0.9)', 2.8, 1);
    // warm edge from lamp
    wetLine(ctx, [[px - 5, 344], [px - 5, baseY - 80]], 'rgba(255,214,150,0.42)', 2.2, 0.6);
  }
  // railings (left & right of steps)
  for (const [x0, x1] of [[122, 386], [514, 780]] as const) {
    // top rail
    fillPath(ctx, (c) => traceRound(c, x0, baseY - 100, x1 - x0, 13, 4), lin(ctx, 0, baseY - 100, 0, baseY - 87, [[0, '#a07a48'], [0.4, '#6a4c2a'], [0.8, '#33230f'], [1, '#150e08']]));
    strokeTrace(ctx, (c) => traceRound(c, x0, baseY - 100, x1 - x0, 13, 4), 'rgba(8,6,4,0.9)', 2.6, 1);
    wetLine(ctx, [[x0 + 8, baseY - 95], [x1 - 8, baseY - 95]], 'rgba(255,222,170,0.44)', 2, 0.55);
    // balusters
    for (let bx = x0 + 16; bx < x1 - 8; bx += 26) {
      fillPath(ctx, (c) => traceRound(c, bx - 4, baseY - 92, 8, 38, 2), lin(ctx, 0, baseY - 92, 0, baseY - 54, [[0, '#7a5a34'], [0.6, '#3f2c17'], [1, '#160f09']]));
      strokeTrace(ctx, (c) => traceRound(c, bx - 4, baseY - 92, 8, 38, 2), 'rgba(8,6,4,0.8)', 1.8, 1);
    }
    // bottom rail
    fillPath(ctx, (c) => traceRound(c, x0, baseY - 64, x1 - x0, 9, 3), lin(ctx, 0, baseY - 64, 0, baseY - 55, [[0, '#7a5a34'], [0.5, '#46311b'], [1, '#160f09']]));
  }

  // ---- sign above the porch ----
  parkSign(ctx, 326, 334, 246, 62, {
    bg: '#17352f', border: '#e0b451', seed: 61, rust: 0.8, hazard: false,
    lines: [
      { text: '护林站', size: 32, y: 23, font: F_CN_SERIF, color: '#f6edd6', spacing: 4, weight: 800 },
      { text: 'RANGER STATION · NUBLAR', size: 9.4, y: 46, font: F_EN_SANS, spacing: 2.4, color: '#f2b85c', weight: 700 },
    ],
  });
  // small emblem shield on sign left
  fillPath(ctx, (c) => traceSmooth(c, [[338, 348], [358, 342], [378, 348], [376, 366], [358, 384], [340, 366]], true, 0.3), lin(ctx, 340, 344, 378, 382, [[0, '#f2d27a'], [0.5, '#c9973a'], [1, '#6b4a18']]));
  strokeTrace(ctx, (c) => traceSmooth(c, [[338, 348], [358, 342], [378, 348], [376, 366], [358, 384], [340, 366]], true, 0.3), 'rgba(26,20,10,0.9)', 2.4, 1);
  fillPath(ctx, (c) => tracePoly(c, [[358, 351], [367, 360], [363, 360], [366, 373], [357, 366], [360, 362], [353, 356]]), '#2a2212');

  // ---- porch lantern + doorway glow ----
  lampFixture(ctx, 512, 412, 9.4, { glowR: 86, alpha: 0.9 });
  glow(ctx, 454, 500, 90, C.sodium, 0.4);
  softEllipse(ctx, 512, baseY - 40, 100, 20, C.sodium, 0.44);

  // ---- roof: corrugated metal, ridge at top ----
  // fascia
  fillPath(ctx, (c) => traceRound(c, 96, 292, 708, 26, 6), lin(ctx, 0, 292, 0, 318, [[0, '#8a9a94'], [0.35, '#4a5a57'], [0.72, '#232d2b'], [1, '#0c1110']]));
  strokeTrace(ctx, (c) => traceRound(c, 96, 292, 708, 26, 6), 'rgba(6,10,9,0.92)', 3.2, 1);
  // roof slope
  const roofPts: Pt[] = [[70, 296], [104, 178], [150, 146], [750, 146], [800, 178], [834, 296]];
  fillPath(ctx, (c) => traceSmooth(c, roofPts, true, 0.22), lin(ctx, 150, 140, 720, 300, [[0, '#8a9a8a'], [0.22, '#5c6d62'], [0.5, '#3a4a42'], [0.78, '#24302c'], [1, '#101614']]));
  clipTo(ctx, (c) => traceSmooth(c, roofPts, true, 0.22), (c) => {
    // corrugation ridges (perspective fan)
    for (let i = 0; i < 26; i += 1) {
      const t = i / 25;
      const xt = lerp(112, 792, t);
      const xb = lerp(74, 830, t);
      c.strokeStyle = 'rgba(8,12,11,0.62)';
      c.lineWidth = 3.4;
      c.beginPath();
      c.moveTo(xt, 150);
      c.lineTo(xb, 296);
      c.stroke();
      c.strokeStyle = 'rgba(214,226,214,0.32)';
      c.lineWidth = 2.2;
      c.beginPath();
      c.moveTo(xt + 6, 150);
      c.lineTo(xb + 6, 296);
      c.stroke();
    }
    // ridge cap
    fillPath(ctx, (p) => traceRound(p, 146, 138, 608, 18, 8), lin(ctx, 0, 138, 0, 156, [[0, '#c4d0c4'], [0.35, '#6d7c72'], [0.75, '#2c3833'], [1, '#101614']]));
    strokeTrace(ctx, (p) => traceRound(p, 146, 138, 608, 18, 8), 'rgba(6,10,9,0.9)', 3, 1);
    // rust patches & wet streaks
    for (const [rx, ry, rw, rh] of [[180, 170, 60, 34], [640, 200, 70, 44], [320, 250, 50, 30], [740, 260, 50, 28], [470, 160, 40, 24]] as const) {
      softEllipse(ctx, rx, ry, rw, rh, C.rust, 0.62);
      softEllipse(ctx, rx - 10, ry - 8, rw * 0.5, rh * 0.5, C.rustLit, 0.42);
    }
    // moss along eave & near ridge
    for (let i = 0; i < 9; i += 1) {
      const r = rng(500 + i);
      softEllipse(ctx, 110 + r() * 700, 286 + r() * 8, 20 + r() * 26, 5 + r() * 5, C.moss, 0.82);
    }
    for (const [mx, my] of [[210, 152], [660, 152], [520, 148]] as const) softEllipse(ctx, mx, my, 26, 6, C.moss, 0.6);
    // wet sheen bands
    for (let i = 0; i < 5; i += 1) {
      const r = rng(520 + i);
      const x = 130 + r() * 620;
      wetLine(ctx, [[x, 160 + r() * 20], [x + 22 + r() * 20, 270 + r() * 20]], 'rgba(242,246,236,0.36)', 3 + r() * 2, 0.5);
    }
    noiseOver(ctx, 60, 130, 780, 180, { seed: 48, alpha: 0.4, scale: 1.6, cells: 5 });
    // shadow under the eave
    const sh = c.createLinearGradient(0, 280, 0, 320);
    sh.addColorStop(0, 'rgba(4,6,5,0)');
    sh.addColorStop(1, 'rgba(4,6,5,0.75)');
    ctx.fillStyle = sh;
    ctx.fillRect(60, 280, 790, 40);
  });
  strokeTrace(ctx, (c) => traceSmooth(c, roofPts, true, 0.22), 'rgba(6,8,7,0.95)', 4.4, 1);
  // eave gutter
  fillPath(ctx, (c) => traceRound(c, 86, 286, 730, 14, 6), lin(ctx, 0, 286, 0, 300, [[0, '#8a9a94'], [0.35, '#4a5a57'], [0.72, '#232d2b'], [1, '#0c1110']]));
  strokeTrace(ctx, (c) => traceRound(c, 86, 286, 730, 14, 6), 'rgba(6,10,9,0.9)', 2.6, 1);
  // downspout
  drawRope(ctx, [[802, 290], [810, 330], [806, 400], [812, 520], [808, baseY - 60]], 6.4, 5.4, '#2c3735', { hi: '#a6b3ad', dark: '#0c1110', twist: false, seed: 71 });
  // chimney
  fillPath(ctx, (c) => traceRound(c, 676, 76, 62, 94, 5), lin(ctx, 676, 0, 738, 0, [[0, '#1c2423'], [0.28, '#55635f'], [0.46, '#8f9d97'], [0.68, '#3d4a47'], [1, '#0e1413']]));
  clipTo(ctx, (c) => traceRound(c, 676, 76, 62, 94, 5), (c) => {
    const rr = rng(74);
    for (let row = 0; row < 5; row += 1) {
      for (let col = 0; col < 3; col += 1) {
        const bx = 678 + col * 21 + (row % 2 ? 8 : 0);
        const by = 82 + row * 17;
        c.strokeStyle = 'rgba(8,12,11,0.7)';
        c.lineWidth = 2.4;
        c.strokeRect(bx, by, 20, 16);
        ctx.fillStyle = `rgba(${140 + rr() * 40},${150 + rr() * 30},${140 + rr() * 30},0.14)`;
        ctx.fillRect(bx + 1, by + 1, 18, 14);
      }
    }
    rustPatch(c, 720, 130, 12, 20, 75, 0.7);
    wetLine(ctx, [[688, 86], [688, 150]], 'rgba(238,246,240,0.5)', 2.6, 0.6);
    noiseOver(ctx, 674, 74, 66, 98, { seed: 76, alpha: 0.36, scale: 1, cells: 5 });
  });
  strokeTrace(ctx, (c) => traceRound(c, 676, 76, 62, 94, 5), 'rgba(6,10,9,0.92)', 3.2, 1);
  fillPath(ctx, (c) => traceRound(c, 668, 66, 78, 18, 5), lin(ctx, 0, 66, 0, 84, [[0, '#a6b3ad'], [0.45, '#5c6b67'], [1, '#1c2423']]));
  strokeTrace(ctx, (c) => traceRound(c, 668, 66, 78, 18, 5), 'rgba(6,10,9,0.92)', 2.8, 1);
  // wisp of smoke from chimney
  for (const [sx, sy, sr, al] of [[708, 52, 14, 0.2], [724, 34, 20, 0.13], [744, 14, 26, 0.08]] as const) {
    softEllipse(ctx, sx, sy, sr, sr * 0.8, '#cfd8d2', al);
  }
  // rooftop radio antenna
  drawBranch(ctx, [[230, 150], [226, 96], [214, 54], [206, 26]], 5.4, 3.2, { base: '#3d4a47', dark: '#0c1110', hi: '#c2cec6', bark: 0.2, seed: 78, moss: 0 });
  for (const [ax, ay, bx, by] of [[216, 60, 168, 48], [214, 78, 162, 84], [212, 96, 170, 112], [208, 44, 244, 32]] as const) {
    ctx.strokeStyle = '#2c3735';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(bx, by);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(210,222,216,0.55)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(bx, by);
    ctx.stroke();
  }
  fillPath(ctx, (c) => traceEllipse(c, 206, 24, 6, 6), rad(ctx, 204, 22, 0.4, 7.4, [[0, '#fff0e0'], [0.4, C.redHot], [0.8, C.redDeep], [1, '#3a0a06']]));
  glow(ctx, 206, 24, 26, C.red, 0.72);
  // satellite dish on the roof right
  ctx.save();
  ctx.translate(780, 176);
  ctx.rotate(0.46);
  fillPath(ctx, (c) => traceEllipse(c, 0, 0, 18, 30), lin(ctx, -18, 0, 18, 0, [[0, '#c8d2cc'], [0.4, '#7d8c87'], [0.76, '#3d4a47'], [1, '#141b1a']]));
  strokeTrace(ctx, (c) => traceEllipse(c, 0, 0, 18, 30), 'rgba(6,10,9,0.9)', 2.8, 1);
  fillPath(ctx, (c) => traceEllipse(c, -7, 0, 10, 22), rad(ctx, -10, -4, 1, 22, [[0, '#f4f0dc'], [0.45, '#b8b29a'], [1, '#4a5754']]));
  ctx.strokeStyle = '#2c3735';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(-7, 0);
  ctx.lineTo(-30, 0);
  ctx.stroke();
  ctx.restore();

  // ---- porch clutter: firewood, barrel, crate, boots/mat ----
  // firewood stack left
  for (let row = 0; row < 3; row += 1) {
    for (let col = 0; col < 4 - row; col += 1) {
      const lx = 128 + col * 22 + row * 11;
      const ly = baseY - 78 - row * 18;
      fillPath(ctx, (c) => traceEllipse(c, lx, ly, 11, 9), rad(ctx, lx - 3, ly - 3, 1, 12, [[0, '#d9b886'], [0.5, '#a37a48'], [1, '#4a3218']]));
      strokeTrace(ctx, (c) => traceEllipse(c, lx, ly, 11, 9), 'rgba(8,7,5,0.9)', 2.4, 1);
      fillPath(ctx, (c) => traceEllipse(c, lx, ly, 4.6, 3.8), 'rgba(70,44,20,0.8)');
    }
  }
  // barrel right of steps
  fillPath(ctx, (c) => traceRound(c, 536, baseY - 106, 40, 48, 8), lin(ctx, 536, 0, 576, 0, [[0, '#1e2827'], [0.3, '#5c6b67'], [0.52, '#98a8a2'], [0.74, '#3d4a47'], [1, '#0e1413']]));
  fillPath(ctx, (c) => traceEllipse(c, 556, baseY - 106, 20, 7), lin(ctx, 0, baseY - 113, 0, baseY - 99, [[0, '#98a8a2'], [0.5, '#4a5a57'], [1, '#1c2423']]));
  hazardStripes(ctx, 536, baseY - 84, 40, 12, 9);
  strokeTrace(ctx, (c) => traceRound(c, 536, baseY - 106, 40, 48, 8), 'rgba(6,10,9,0.9)', 2.8, 1);
  rustPatch(ctx, 566, baseY - 68, 8, 8, 81, 0.7);
  // supply crate by the door
  const crate = (x: number, y: number, cw: number, ch: number, seed: number) => {
    fillPath(ctx, (c) => traceRound(c, x, y, cw, ch, 4), lin(ctx, 0, y, 0, y + ch, [[0, '#9a8a5c'], [0.35, '#6a5e3c'], [0.72, '#3e3622'], [1, '#1a160e']]));
    clipTo(ctx, (c) => traceRound(c, x, y, cw, ch, 4), (c) => {
      const rr = rng(seed);
      for (let i = 0; i < 4; i += 1) {
        c.strokeStyle = 'rgba(10,8,5,0.66)';
        c.lineWidth = 2;
        c.beginPath();
        c.moveTo(x + 3, y + 8 + i * (ch / 4));
        c.lineTo(x + cw - 3, y + 8 + i * (ch / 4));
        c.stroke();
        c.strokeStyle = 'rgba(240,224,176,0.24)';
        c.lineWidth = 1.4;
        c.beginPath();
        c.moveTo(x + 3, y + 10 + i * (ch / 4));
        c.lineTo(x + cw - 3, y + 10 + i * (ch / 4));
        c.stroke();
      }
      c.strokeStyle = 'rgba(16,12,8,0.85)';
      c.lineWidth = 4;
      c.strokeRect(x + 3, y + 3, cw - 6, ch - 6);
      // stencil
      textAt(ctx, 'NUBLAR', x + cw / 2, y + ch * 0.44, Math.max(8, cw * 0.14), 'rgba(240,230,200,0.82)', { spacing: 1.6 });
      textAt(ctx, 'SUPPLY', x + cw / 2, y + ch * 0.62, Math.max(6, cw * 0.1), 'rgba(240,230,200,0.66)', { spacing: 1.8, font: F_EN_SANS });
      rustPatch(c, x + cw - 10, y + ch - 12, 10, 8, seed + 2, 0.5);
      noiseOver(ctx, x, y, cw, ch, { seed: seed + 3, alpha: 0.34, scale: 1, cells: 5 });
      wetLine(ctx, [[x + 8, y + 6], [x + cw - 10, y + 6]], 'rgba(255,240,210,0.4)', 2, 0.55);
    });
    strokeTrace(ctx, (c) => traceRound(c, x, y, cw, ch, 4), 'rgba(8,7,5,0.92)', 2.8, 1);
  };
  crate(596, baseY - 104, 74, 50, 91);
  crate(610, baseY - 140, 52, 38, 92);
  // doormat
  fillPath(ctx, (c) => traceRound(c, 418, baseY - 72, 74, 16, 4), lin(ctx, 0, baseY - 72, 0, baseY - 56, [[0, '#5c4a2c'], [1, '#2a2012']]));
  strokeTrace(ctx, (c) => traceRound(c, 418, baseY - 72, 74, 16, 4), 'rgba(8,7,5,0.85)', 2, 1);
  softEllipse(ctx, 456, baseY - 64, 34, 5, C.sodium, 0.5);

  // foreground grass & ferns at the corners
  for (let i = 0; i < 5; i += 1) {
    const r = rng(700 + i);
    leaf(ctx, 50 + i * 9, baseY - 6 - r() * 10, 46 + r() * 22, 14, -2.0 + i * 0.16, 8, TONES_FERN[2 + (i % 2)], { alpha: 0.96 });
  }
  for (let i = 0; i < 5; i += 1) {
    const r = rng(720 + i);
    leaf(ctx, 820 + i * 4, baseY - 6 - r() * 10, 48 + r() * 20, 15, -1.2 - i * 0.14, -8, TONES_FERN[2 + (i % 2)], { alpha: 0.96 });
  }
  grassBlades(ctx, 90, baseY + 6, 40, 12, 42, 61, [C.leafDark, C.leafMid, C.leaf], { lw: 2.4 });
  grassBlades(ctx, 800, baseY + 6, 44, 12, 40, 63, [C.leafDark, C.leafMid, C.leafLit], { lw: 2.4 });
  finishSprite(ctx, w, h, 213, 0.16);
});

prop('maintenance_shed', 860, 650, (ctx, w, h) => {
  const baseY = h * 0.92;
  contactShadow(ctx, w * 0.5, baseY - 12, 390, 32, 0.66);
  // ground plants behind
  for (let i = 0; i < 5; i += 1) {
    const r = rng(660 + i);
    leaf(ctx, 50 + i * 10, baseY - 120 - (i % 2) * 12, 46 + r() * 20, 14, -1.85 + r() * 0.6, 8, TONES_FERN[1 + (i % 2)], { alpha: 0.94 });
  }
  // concrete apron
  fillPath(ctx, (c) => traceRound(c, 54, baseY - 66, 752, 66, 8), lin(ctx, 0, baseY - 66, 0, baseY, [[0, '#8a938c'], [0.34, '#5c6761'], [0.72, '#3b4540'], [1, '#1a211e']]));
  clipTo(ctx, (c) => traceRound(c, 54, baseY - 66, 752, 66, 8), (c) => {
    // cracks + oil stains + puddles + hazard border at door
    const rr = rng(21);
    c.strokeStyle = 'rgba(10,14,13,0.66)';
    c.lineWidth = 2.2;
    for (let i = 0; i < 5; i += 1) {
      const x = 100 + rr() * 640;
      const y = baseY - 52 + rr() * 38;
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(x + 24 + rr() * 30, y + 4 + rr() * 6);
      c.lineTo(x + 46 + rr() * 26, y - 2 + rr() * 8);
      c.stroke();
    }
    for (const [px, py, pr] of [[180, baseY - 22, 44], [660, baseY - 18, 38], [430, baseY - 12, 60]] as const) {
      softEllipse(ctx, px, py, pr, pr * 0.3, '#101614', 0.62);
      softEllipse(ctx, px - pr * 0.3, py - 4, pr * 0.5, pr * 0.16, '#3a5a60', 0.4);
    }
    // warm spill from the open door
    softEllipse(ctx, 440, baseY - 28, 170, 34, C.sodium, 0.52);
    softEllipse(ctx, 440, baseY - 10, 110, 18, C.gold, 0.34);
    // red spill from emergency light
    softEllipse(ctx, 532, baseY - 50, 54, 16, C.red, 0.34);
    // hazard strip along the building base
    hazardStripes(c, 110, baseY - 72, 660, 12, 12, '#c9a53a', '#14140f', 0.85);
    ctx.fillStyle = 'rgba(8,9,7,0.55)';
    ctx.fillRect(110, baseY - 73, 660, 3);
    // oil drum stains & tire marks
    for (let i = 0; i < 8; i += 1) softEllipse(ctx, 120 + rr() * 660, baseY - 44 + rr() * 34, 10 + rr() * 16, 4 + rr() * 5, '#1c221e', 0.4);
    noiseOver(ctx, 50, baseY - 70, 760, 74, { seed: 22, alpha: 0.4, scale: 1.5, cells: 5 });
  });
  strokeTrace(ctx, (c) => traceRound(c, 54, baseY - 66, 752, 66, 8), 'rgba(8,10,9,0.9)', 3.4, 1);

  // ---- walls: corrugated steel ----
  const wallPts: Pt[] = [[104, 236], [770, 236], [770, baseY - 70], [104, baseY - 70]];
  fillPath(ctx, (c) => tracePoly(c, wallPts, true), lin(ctx, 104, 0, 770, baseY - 70, [[0, '#3f5550'], [0.3, '#2c3f3c'], [0.62, '#1e2e2c'], [1, '#0e1716']]));
  clipTo(ctx, (c) => tracePoly(c, wallPts, true), (c) => {
    // vertical corrugation
    for (let x = 106; x < 772; x += 14) {
      ctx.fillStyle = 'rgba(6,10,10,0.42)';
      ctx.fillRect(x, 236, 3, baseY - 306);
      ctx.fillStyle = 'rgba(190,210,200,0.14)';
      ctx.fillRect(x + 5, 236, 2, baseY - 306);
      ctx.fillStyle = 'rgba(8,12,12,0.18)';
      ctx.fillRect(x + 8, 236, 2, baseY - 306);
    }
    // horizontal panel seams
    for (const sy of [360, 470]) {
      ctx.fillStyle = 'rgba(6,9,9,0.72)';
      ctx.fillRect(104, sy, 668, 4);
      ctx.fillStyle = 'rgba(200,216,206,0.2)';
      ctx.fillRect(104, sy + 4, 668, 2);
      rivets(ctx, Array.from({ length: 15 }, (_, i) => [116 + i * 46, sy + 12] as Pt), 3);
    }
    // rust streaks & mottling
    const rr = rng(31);
    for (let i = 0; i < 14; i += 1) {
      const rx = 120 + rr() * 620;
      const ry = 260 + rr() * 250;
      softEllipse(ctx, rx, ry, 22 + rr() * 36, 30 + rr() * 50, rr() > 0.4 ? C.rust : C.rustDark, 0.44);
      c.strokeStyle = rgba(C.rust, 0.34 + rr() * 0.2);
      c.lineWidth = 2 + rr() * 3;
      c.beginPath();
      c.moveTo(rx, ry);
      c.bezierCurveTo(rx + 4, ry + 30, rx - 5, ry + 60, rx + 2, ry + 90 + rr() * 50);
      c.stroke();
    }
    // dark interior part of the opening
    // warm light bloom on the wall around the door
    softEllipse(ctx, 440, 430, 210, 150, C.sodium, 0.22);
    // grime at the bottom
    const gr = c.createLinearGradient(0, baseY - 150, 0, baseY - 70);
    gr.addColorStop(0, 'rgba(4,7,6,0)');
    gr.addColorStop(1, 'rgba(4,7,6,0.8)');
    ctx.fillStyle = gr;
    ctx.fillRect(104, baseY - 150, 668, 82);
    // moss along the base
    for (let i = 0; i < 7; i += 1) softEllipse(ctx, 150 + rr() * 560, baseY - 74 - rr() * 6, 18 + rr() * 22, 6 + rr() * 5, C.moss, 0.72);
    noiseOver(ctx, 100, 230, 676, 370, { seed: 32, alpha: 0.42, scale: 1.6, cells: 5 });
  });
  strokeTrace(ctx, (c) => tracePoly(c, wallPts, true), 'rgba(5,8,7,0.94)', 4.2, 1);
  // corner trim & left side return
  fillPath(ctx, (c) => traceRound(c, 96, 232, 18, baseY - 300, 4), lin(ctx, 96, 0, 114, 0, [[0, '#0e1514'], [0.4, '#4a5c58'], [0.62, '#8a9a94'], [0.85, '#2c3b38'], [1, '#0a0f0e']]));
  strokeTrace(ctx, (c) => traceRound(c, 96, 232, 18, baseY - 300, 4), 'rgba(5,8,7,0.9)', 2.8, 1);
  fillPath(ctx, (c) => traceRound(c, 760, 232, 16, baseY - 300, 4), lin(ctx, 760, 0, 776, 0, [[0, '#162220'], [0.4, '#4a5c58'], [0.62, '#8a9a94'], [0.85, '#2c3b38'], [1, '#0a0f0e']]));

  // ---- open roll-up door interior ----
  const doorX = 306;
  const doorY = 330;
  const doorW = 260;
  const doorH = baseY - 74 - doorY;
  fillPath(ctx, (c) => tracePoly(c, [[doorX, doorY], [doorX + doorW, doorY], [doorX + doorW, doorY + doorH], [doorX, doorY + doorH]], true), lin(ctx, 0, doorY, 0, doorY + doorH, [[0, '#2a1c10'], [0.35, '#6a4420'], [0.72, '#a4682c'], [1, '#d9964a']]));
  clipTo(ctx, (c) => tracePoly(c, [[doorX, doorY], [doorX + doorW, doorY], [doorX + doorW, doorY + doorH], [doorX, doorY + doorH]], true), (c) => {
    // interior back wall shelves and workbench silhouettes
    // hanging lamps
    for (const [lx, ly] of [[doorX + 68, doorY + 56], [doorX + 188, doorY + 48]] as const) {
      c.strokeStyle = 'rgba(10,8,5,0.9)';
      c.lineWidth = 3;
      c.beginPath();
      c.moveTo(lx, doorY);
      c.lineTo(lx, ly - 12);
      c.stroke();
      fillPath(ctx, (p) => traceRound(p, lx - 14, ly - 14, 28, 12, 5), lin(ctx, 0, ly - 14, 0, ly - 2, [[0, '#58645f'], [1, '#141a19']]));
      glow(ctx, lx, ly + 2, 42, C.warmWhite, 0.72);
      fillPath(ctx, (p) => traceEllipse(p, lx, ly + 2, 8, 6), rad(ctx, lx - 2, ly, 0.5, 10, [[0, '#fffbe8'], [0.5, C.amber], [1, '#a85a22']]));
    }
    // back wall with shelves
    fillPath(ctx, (p) => traceRound(p, doorX + 12, doorY + 96, 104, 150, 4), lin(ctx, 0, doorY + 96, 0, doorY + 246, [[0, '#3a2c1c'], [0.5, '#2a2014'], [1, '#130e09']]));
    for (let r = 0; r < 4; r += 1) {
      const sy = doorY + 110 + r * 34;
      fillPath(ctx, (p) => traceRound(p, doorX + 14, sy, 100, 7, 2), lin(ctx, 0, sy, 0, sy + 7, [[0, '#c99a5c'], [0.5, '#7a5a34'], [1, '#2a1e10']]));
      // boxes / cans / tools
      for (let k = 0; k < 5; k += 1) {
        const rr = rng(seedOf(r, k, 7));
        const bw = 10 + rr() * 10;
        const bh = 12 + rr() * 12;
        fillPath(ctx, (p) => traceRound(p, doorX + 18 + k * 19, sy - bh, bw, bh, 2), lin(ctx, 0, sy - bh, 0, sy, [[0, ['#c9b07a', '#8a8f5a', '#b56a3a', '#7a8a94'][k % 4]], [0.6, '#5a4a2c'], [1, '#241c10']]));
      }
    }
    // workbench on the right with vice & tools
    fillPath(ctx, (p) => traceRound(p, doorX + 140, doorY + 160, 110, 14, 3), lin(ctx, 0, doorY + 160, 0, doorY + 174, [[0, '#d9b886'], [0.4, '#8a6a40'], [1, '#3a2a16']]));
    fillPath(ctx, (p) => traceRound(p, doorX + 144, doorY + 174, 10, 62, 2), lin(ctx, 0, doorY + 174, 0, doorY + 236, [[0, '#6a5434'], [1, '#241a0e']]));
    fillPath(ctx, (p) => traceRound(p, doorX + 236, doorY + 174, 10, 62, 2), lin(ctx, 0, doorY + 174, 0, doorY + 236, [[0, '#6a5434'], [1, '#241a0e']]));
    // tools on the bench
    fillPath(ctx, (p) => traceRound(p, doorX + 156, doorY + 148, 26, 8, 3), '#2a3331');
    fillPath(ctx, (p) => traceRound(c, doorX + 196, doorY + 140, 8, 20, 2), '#5c6b67');
    fillPath(ctx, (p) => traceEllipse(p, doorX + 200, doorY + 140, 10, 7), '#7d8c87');
    // breaker cabinet silhouette on the right wall (dim)
    fillPath(ctx, (p) => traceRound(p, doorX + 196, doorY + 86, 40, 48, 3), lin(ctx, 0, doorY + 86, 0, doorY + 134, [[0, '#6d7a74'], [0.5, '#3a4542'], [1, '#141b1a']]));
    fillPath(ctx, (p) => traceEllipse(p, doorX + 210, doorY + 100, 3.4, 3.4), rad(ctx, doorX + 209, doorY + 99, 0.4, 5, [[0, '#fffbe8'], [0.5, C.amber], [1, '#7a3a14']]));
    // floor inside: wet reflection of the lamp
    const fg = c.createLinearGradient(0, doorY + doorH - 64, 0, doorY + doorH);
    fg.addColorStop(0, 'rgba(255,196,110,0)');
    fg.addColorStop(0.55, 'rgba(255,190,104,0.5)');
    fg.addColorStop(1, 'rgba(255,214,140,0.72)');
    ctx.fillStyle = fg;
    ctx.fillRect(doorX, doorY + doorH - 64, doorW, 64);
    softEllipse(ctx, doorX + doorW * 0.42, doorY + doorH - 14, doorW * 0.46, 16, C.gold, 0.6);
    // crates / drums silhouettes near the door
    fillPath(ctx, (p) => traceRound(p, doorX + 18, doorY + doorH - 74, 48, 62, 4), lin(ctx, 0, doorY + doorH - 74, 0, doorY + doorH - 12, [[0, '#a07a48'], [0.5, '#5c4222'], [1, '#241a0c']]));
    strokeTrace(ctx, (p) => traceRound(p, doorX + 18, doorY + doorH - 74, 48, 62, 4), 'rgba(18,12,7,0.8)', 2.4, 1);
    fillPath(ctx, (p) => traceRound(p, doorX + 200, doorY + doorH - 62, 40, 52, 4), lin(ctx, 0, doorY + doorH - 62, 0, doorY + doorH - 10, [[0, '#b86a3a'], [0.5, '#6d3a1e'], [1, '#2a150c']]));
    // haze
    softEllipse(ctx, doorX + doorW / 2, doorY + 90, doorW * 0.44, 70, C.gold, 0.3);
    noiseOver(ctx, doorX, doorY, doorW, doorH, { seed: 34, alpha: 0.28, scale: 1.4, cells: 5 });
  });
  // roller shutter (half-raised, corrugated slats)
  fillPath(ctx, (c) => traceRound(c, 304, 300, 264, 62, 5), lin(ctx, 0, 300, 0, 362, [[0, '#6d7c78'], [0.35, '#3d4a47'], [0.7, '#232d2b'], [1, '#0c1110']]));
  clipTo(ctx, (c) => traceRound(c, 304, 300, 264, 62, 5), (c) => {
    for (let y = 302; y < 362; y += 8) {
      ctx.fillStyle = 'rgba(6,10,9,0.56)';
      ctx.fillRect(304, y, 264, 2.6);
      ctx.fillStyle = 'rgba(214,226,216,0.24)';
      ctx.fillRect(304, y + 2.6, 264, 1.8);
    }
    rustPatch(c, 360, 330, 22, 14, 44, 0.62);
    rustPatch(c, 520, 318, 18, 12, 45, 0.55);
    noiseOver(ctx, 300, 296, 272, 68, { seed: 46, alpha: 0.36, scale: 1.3, cells: 5 });
    wetLine(ctx, [[312, 318], [470, 316], [558, 320]], 'rgba(242,246,238,0.42)', 2.4, 0.55);
  });
  strokeTrace(ctx, (c) => traceRound(c, 304, 300, 264, 62, 5), 'rgba(6,9,8,0.94)', 3.2, 1);
  // door jamb posts & hazard stripes
  for (const jx of [294, 560]) {
    fillPath(ctx, (c) => traceRound(c, jx, 322, 16, baseY - 394, 4), lin(ctx, jx, 0, jx + 16, 0, [[0, '#101715'], [0.35, '#4a5c58'], [0.55, '#8a9a94'], [0.78, '#3a4643'], [1, '#0c1110']]));
    strokeTrace(ctx, (c) => traceRound(c, jx, 322, 16, baseY - 394, 4), 'rgba(5,8,7,0.9)', 2.6, 1);
  }
  hazardStripes(ctx, 294, baseY - 138, 16, 60, 10);
  hazardStripes(ctx, 560, baseY - 138, 16, 60, 10);
  // roller housing
  fillPath(ctx, (c) => traceRound(c, 290, 288, 292, 26, 7), lin(ctx, 0, 288, 0, 314, [[0, '#9aa9a3'], [0.35, '#4a5c58'], [0.72, '#232f2d'], [1, '#0c1110']]));
  strokeTrace(ctx, (c) => traceRound(c, 290, 288, 292, 26, 7), 'rgba(5,8,7,0.92)', 3, 1);
  rivets(ctx, [[302, 300], [568, 300], [436, 300]], 3);

  // ---- roof ----
  const roofPts: Pt[] = [[68, 294], [104, 172], [148, 140], [762, 140], [806, 172], [838, 294]];
  fillPath(ctx, (c) => traceSmooth(c, roofPts, true, 0.2), lin(ctx, 150, 136, 720, 300, [[0, '#8a948a'], [0.2, '#5c6b62'], [0.48, '#3a4942'], [0.76, '#232f2a'], [1, '#0e1513']]));
  clipTo(ctx, (c) => traceSmooth(c, roofPts, true, 0.2), (c) => {
    for (let i = 0; i < 30; i += 1) {
      const t = i / 29;
      const xt = lerp(112, 802, t);
      const xb = lerp(72, 832, t);
      c.strokeStyle = 'rgba(6,10,9,0.66)';
      c.lineWidth = 3.6;
      c.beginPath();
      c.moveTo(xt, 144);
      c.lineTo(xb, 294);
      c.stroke();
      c.strokeStyle = 'rgba(214,226,214,0.3)';
      c.lineWidth = 2.2;
      c.beginPath();
      c.moveTo(xt + 6, 144);
      c.lineTo(xb + 6, 294);
      c.stroke();
    }
    // ridge cap
    fillPath(ctx, (p) => traceRound(p, 144, 132, 618, 18, 8), lin(ctx, 0, 132, 0, 150, [[0, '#c4d0c4'], [0.35, '#6d7c72'], [0.75, '#2c3833'], [1, '#101614']]));
    strokeTrace(ctx, (p) => traceRound(p, 144, 132, 618, 18, 8), 'rgba(6,10,9,0.9)', 3, 1);
    // rust & wet
    for (const [rx, ry, rw, rh] of [[200, 172, 70, 36], [610, 196, 80, 46], [370, 244, 60, 32], [700, 256, 56, 30], [480, 158, 46, 24], [130, 250, 44, 28]] as const) {
      softEllipse(ctx, rx, ry, rw, rh, C.rust, 0.68);
      softEllipse(ctx, rx - 12, ry - 8, rw * 0.5, rh * 0.5, C.rustLit, 0.44);
    }
    for (let i = 0; i < 8; i += 1) {
      const r = rng(560 + i);
      softEllipse(ctx, 100 + r() * 700, 286 + r() * 8, 22 + r() * 28, 5 + r() * 5, C.moss, 0.8);
    }
    for (let i = 0; i < 6; i += 1) {
      const r = rng(580 + i);
      const x = 120 + r() * 640;
      wetLine(ctx, [[x, 154 + r() * 18], [x + 26 + r() * 22, 276 + r() * 14]], 'rgba(242,246,236,0.34)', 3 + r() * 2, 0.5);
    }
    noiseOver(ctx, 60, 126, 790, 176, { seed: 49, alpha: 0.42, scale: 1.7, cells: 5 });
    const sh = c.createLinearGradient(0, 270, 0, 310);
    sh.addColorStop(0, 'rgba(4,6,5,0)');
    sh.addColorStop(1, 'rgba(4,6,5,0.8)');
    ctx.fillStyle = sh;
    ctx.fillRect(60, 270, 790, 44);
  });
  strokeTrace(ctx, (c) => traceSmooth(c, roofPts, true, 0.2), 'rgba(6,8,7,0.95)', 4.4, 1);
  // gutter/eave
  fillPath(ctx, (c) => traceRound(c, 84, 284, 740, 15, 6), lin(ctx, 0, 284, 0, 299, [[0, '#8a9a94'], [0.35, '#4a5a57'], [0.72, '#232d2b'], [1, '#0c1110']]));
  strokeTrace(ctx, (c) => traceRound(c, 84, 284, 740, 15, 6), 'rgba(6,10,9,0.9)', 2.8, 1);
  drawRope(ctx, [[812, 288], [818, 340], [814, 420], [820, 540], [814, baseY - 64]], 6.6, 5.6, '#2c3735', { hi: '#a6b3ad', dark: '#0c1110', twist: false, seed: 77 });

  // ---- fascia sign ----
  parkSign(ctx, 300, 232, 280, 60, {
    bg: '#17352f', border: '#e0b451', seed: 63, rust: 0.85,
    lines: [
      { text: '维护站', size: 30, y: 22, font: F_CN_SERIF, color: '#f6edd6', spacing: 5, weight: 800 },
      { text: 'MAINTENANCE · NUBLAR', size: 9.2, y: 44, font: F_EN_SANS, spacing: 2.6, color: '#f2b85c', weight: 700 },
    ],
  });
  // lamp: red emergency above the door, amber on the left corner
  fillPath(ctx, (c) => traceRound(c, 424, 262, 32, 22, 5), lin(ctx, 0, 262, 0, 284, [[0, '#7d8c87'], [0.5, '#3a4743'], [1, '#101615']]));
  fillPath(ctx, (c) => traceEllipse(c, 440, 274, 11, 9), rad(ctx, 437, 271, 0.5, 13, [[0, '#fff0e0'], [0.35, C.redHot], [0.72, C.red], [1, '#5a0e08']]));
  glow(ctx, 440, 274, 48, C.red, 0.82);
  glow(ctx, 440, 274, 22, C.redHot, 0.85);
  lampFixture(ctx, 104, 268, 9, { glowR: 70, alpha: 0.82 });
  // floodlight on right corner (cool white, warm tint)
  fillPath(ctx, (c) => traceRound(c, 760, 250, 36, 24, 6), lin(ctx, 0, 250, 0, 274, [[0, '#7d8c87'], [0.5, '#3a4743'], [1, '#101615']]));
  fillPath(ctx, (c) => traceRound(c, 770, 258, 26, 14, 4), rad(ctx, 783, 264, 0.5, 20, [[0, '#fffdf0'], [0.4, C.warmWhite], [0.8, '#d9a25a'], [1, '#6a3a14']]));
  glow(ctx, 783, 264, 58, C.warmWhite, 0.66);

  // ---- exterior details: drums, crates, pipes, conduit, AC ----
  // drums left of the door
  const drum = (x: number, y: number, cw: number, ch: number, col: string, colHi: string, seed: number) => {
    fillPath(ctx, (c) => traceRound(c, x, y, cw, ch, 8), lin(ctx, x, 0, x + cw, 0, [[0, darken(col, 0.6)], [0.28, col], [0.5, colHi], [0.72, col], [1, darken(col, 0.65)]]));
    fillPath(ctx, (c) => traceEllipse(c, x + cw / 2, y + 2, cw / 2, 7), lin(ctx, 0, y - 5, 0, y + 9, [[0, colHi], [0.5, col], [1, darken(col, 0.55)]]));
    strokeTrace(ctx, (c) => traceRound(c, x, y, cw, ch, 8), 'rgba(6,9,8,0.92)', 2.8, 1);
    for (const ry of [y + ch * 0.3, y + ch * 0.68]) {
      ctx.strokeStyle = 'rgba(8,10,9,0.72)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(x + cw / 2, ry, cw / 2 - 1, 5, 0, 0.1, Math.PI - 0.1);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(240,236,214,0.28)';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.ellipse(x + cw / 2, ry - 2, cw / 2 - 3, 4.4, 0, 0.1, Math.PI - 0.1);
      ctx.stroke();
    }
    rustPatch(ctx, x + cw * 0.7, y + ch * 0.74, cw * 0.24, ch * 0.2, seed, 0.75);
    wetLine(ctx, [[x + cw * 0.24, y + 12], [x + cw * 0.24, y + ch - 12]], 'rgba(244,246,236,0.46)', 2.4, 0.6);
    noiseOver(ctx, x - 2, y - 4, cw + 4, ch + 8, { seed: seed + 2, alpha: 0.34, scale: 1, cells: 5 });
  };
  drum(120, baseY - 144, 46, 70, '#3d5a4a', '#9ab89a', 51);
  drum(172, baseY - 138, 44, 64, '#7a3a22', '#d98a54', 52);
  // crate stack right of the door
  const crate2 = (x: number, y: number, cw: number, ch: number, seed: number) => {
    fillPath(ctx, (c) => traceRound(c, x, y, cw, ch, 4), lin(ctx, 0, y, 0, y + ch, [[0, '#a08a58'], [0.35, '#6e5c36'], [0.72, '#40351e'], [1, '#1a160e']]));
    clipTo(ctx, (c) => traceRound(c, x, y, cw, ch, 4), (c) => {
      for (let i = 1; i < 4; i += 1) {
        c.strokeStyle = 'rgba(10,8,5,0.66)';
        c.lineWidth = 2;
        c.beginPath();
        c.moveTo(x + 2, y + (ch * i) / 4);
        c.lineTo(x + cw - 2, y + (ch * i) / 4);
        c.stroke();
        c.strokeStyle = 'rgba(242,228,186,0.22)';
        c.lineWidth = 1.4;
        c.beginPath();
        c.moveTo(x + 2, y + (ch * i) / 4 + 2.4);
        c.lineTo(x + cw - 2, y + (ch * i) / 4 + 2.4);
        c.stroke();
      }
      c.strokeStyle = 'rgba(16,12,8,0.86)';
      c.lineWidth = 4;
      c.strokeRect(x + 3, y + 3, cw - 6, ch - 6);
      c.strokeStyle = 'rgba(16,12,8,0.7)';
      c.lineWidth = 5;
      c.beginPath();
      c.moveTo(x + 4, y + 4);
      c.lineTo(x + cw - 4, y + ch - 4);
      c.stroke();
      textAt(ctx, 'NUBLAR', x + cw / 2, y + ch * 0.46, Math.max(8, cw * 0.13), 'rgba(240,230,200,0.82)', { spacing: 1.6 });
      textAt(ctx, 'PARTS', x + cw / 2, y + ch * 0.66, Math.max(6, cw * 0.1), 'rgba(240,230,200,0.64)', { spacing: 1.8, font: F_EN_SANS });
      rustPatch(c, x + cw - 10, y + ch - 10, 9, 8, seed + 3, 0.5);
      noiseOver(ctx, x, y, cw, ch, { seed: seed + 4, alpha: 0.34, scale: 1, cells: 5 });
      wetLine(ctx, [[x + 8, y + 6], [x + cw - 10, y + 6]], 'rgba(255,240,210,0.38)', 2, 0.55);
    });
    strokeTrace(ctx, (c) => traceRound(c, x, y, cw, ch, 4), 'rgba(8,7,5,0.92)', 2.8, 1);
  };
  crate2(640, baseY - 122, 68, 50, 61);
  crate2(650, baseY - 158, 52, 38, 62);
  // pipes & conduit along the wall left of the door
  for (const [py, pr] of [[368, 6], [386, 4.4]] as const) {
    fillPath(ctx, (c) => traceRound(c, 128, py, 152, pr * 2, pr), lin(ctx, 0, py, 0, py + pr * 2, [[0, '#c4d0ca'], [0.35, '#6d7c78'], [0.7, '#2c3735'], [1, '#0c1110']]));
    strokeTrace(ctx, (c) => traceRound(c, 128, py, 152, pr * 2, pr), 'rgba(5,8,7,0.9)', 2, 1);
  }
  for (const px of [150, 210, 272]) {
    fillPath(ctx, (c) => traceRound(c, px - 5, 362, 10, 30, 3), lin(ctx, 0, 362, 0, 392, [[0, '#8a9a94'], [0.5, '#3d4a47'], [1, '#101615']]));
  }
  // small meter box on left wall
  fillPath(ctx, (c) => traceRound(c, 132, 418, 56, 68, 5), lin(ctx, 132, 0, 188, 0, [[0, '#9aa9a3'], [0.3, '#4a5c58'], [0.7, '#232f2d'], [1, '#0c1110']]));
  strokeTrace(ctx, (c) => traceRound(c, 132, 418, 56, 68, 5), 'rgba(5,8,7,0.92)', 2.8, 1);
  fillPath(ctx, (c) => traceEllipse(c, 158, 438, 9, 9), rad(ctx, 156, 436, 1, 10, [[0, '#f2ecd2'], [0.6, '#b8ad84'], [1, '#3a3420']]));
  ctx.strokeStyle = 'rgba(8,10,8,0.9)';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(158, 438, 9, 0, Math.PI * 2);
  ctx.stroke();
  fillPath(ctx, (c) => traceEllipse(c, 170, 464, 4.4, 4.4), rad(ctx, 169, 463, 0.4, 6, [[0, '#fffbe8'], [0.5, C.amber], [1, '#7a3a14']]));
  glow(ctx, 170, 464, 18, C.sodium, 0.54);
  // AC / vent unit on right wall
  fillPath(ctx, (c) => traceRound(c, 596, 372, 64, 46, 5), lin(ctx, 596, 0, 660, 0, [[0, '#8a9a94'], [0.3, '#4a5c58'], [0.7, '#232f2d'], [1, '#0c1110']]));
  clipTo(ctx, (c) => traceRound(c, 596, 372, 64, 46, 5), (c) => {
    for (let i = 0; i < 7; i += 1) {
      ctx.fillStyle = 'rgba(6,10,9,0.72)';
      ctx.fillRect(604, 380 + i * 5, 48, 2.6);
    }
    rustPatch(c, 644, 406, 12, 8, 57, 0.7);
    noiseOver(ctx, 594, 370, 68, 50, { seed: 58, alpha: 0.36, scale: 1, cells: 5 });
  });
  strokeTrace(ctx, (c) => traceRound(c, 596, 372, 64, 46, 5), 'rgba(5,8,7,0.92)', 2.6, 1);
  // warning plate right of the door
  parkSign(ctx, 586, 300, 132, 54, {
    bg: '#d9b03c', border: '#14150f', seed: 65, rust: 0.6,
    lines: [{ text: '当心触电', size: 17, y: 20, font: F_CN_SERIF, color: '#14150f', weight: 800 }, { text: 'HIGH VOLTAGE', size: 8.6, y: 38, font: F_EN_SANS, color: '#14150f', spacing: 1.6 }],
  });
  // foreground grass & puddle reflections
  for (let i = 0; i < 5; i += 1) {
    const r = rng(760 + i);
    leaf(ctx, 46 + i * 9, baseY - 6 - r() * 8, 46 + r() * 20, 14, -2.0 + i * 0.16, 8, TONES_FERN[2 + (i % 2)], { alpha: 0.96 });
  }
  grassBlades(ctx, 74, baseY + 6, 38, 12, 42, 64, [C.leafDark, C.leafMid, C.leaf], { lw: 2.4 });
  grassBlades(ctx, 796, baseY + 6, 40, 12, 40, 66, [C.leafDark, C.leafMid, C.leafLit], { lw: 2.4 });
  finishSprite(ctx, w, h, 214, 0.16);
});

prop('observation_post', 560, 610, (ctx, w, h) => {
  const baseY = h * 0.92;
  contactShadow(ctx, w * 0.5, baseY - 8, 190, 28, 0.64);
  // back stilts & braces
  for (const [x0, x1, col] of [[224, 236, '#1a2220'], [388, 380, '#1a2220']] as const) {
    fillPath(ctx, (c) => traceRound(c, x0 - 11, 320, 22, baseY - 340, 4), lin(ctx, x0 - 11, 0, x0 + 11, 0, [[0, '#0a0f0e'], [0.4, '#33403d'], [0.62, '#5c6b67'], [0.85, '#232d2b'], [1, '#080c0b']]));
    strokeTrace(ctx, (c) => traceRound(c, x0 - 11, 320, 22, baseY - 340, 4), 'rgba(5,8,7,0.9)', 2.6, 1);
    void x1;
  }
  // X-bracing between legs
  for (const [ax, ay, bx, by] of [[148, 356, 420, baseY - 44], [420, 356, 148, baseY - 44], [160, 470, 404, 470], [160, 500, 404, 500]] as const) {
    const t = tubeEdges([[ax, ay], [bx, by]], 6.4, 6.4, 6);
    fillPath(ctx, (c) => traceEdges(c, t.l, t.r), lin(ctx, 130, 0, 440, 0, [[0, '#0c1110'], [0.32, '#3d4a47'], [0.52, '#8a9a94'], [0.74, '#3d4a47'], [1, '#0c1110']]));
    strokeTrace(ctx, (c) => traceEdges(c, t.l, t.r), 'rgba(5,8,7,0.9)', 2.4, 1);
    wetLine(ctx, [[ax, ay], [bx, by]], 'rgba(232,240,234,0.34)', 1.8, 0.5);
  }
  // front stilts + concrete footings
  for (const sx of [150, 414]) {
    fillPath(ctx, (c) => traceBlob(c, sx, baseY - 12, 34, 13, sx, 0.1, 12), lin(ctx, 0, baseY - 26, 0, baseY + 2, [[0, '#8a948a'], [0.45, '#555f5a'], [1, '#202724']]));
    fillPath(ctx, (c) => traceRound(c, sx - 14, 330, 28, baseY - 344, 5), lin(ctx, sx - 14, 0, sx + 14, 0, [[0, '#0c1110'], [0.3, '#3d4a47'], [0.52, '#8a9a94'], [0.72, '#3d4a47'], [1, '#0a0f0e']]));
    strokeTrace(ctx, (c) => traceRound(c, sx - 14, 330, 28, baseY - 344, 5), 'rgba(5,8,7,0.92)', 2.8, 1);
    rustPatch(ctx, sx + 7, baseY - 100, 7, 22, sx + 3, 0.8);
    hazardStripes(ctx, sx - 14, baseY - 80, 28, 22, 9);
    wetLine(ctx, [[sx - 7, 350], [sx - 7, baseY - 110]], 'rgba(238,246,240,0.46)', 2.2, 0.58);
    softEllipse(ctx, sx, baseY - 6, 26, 7, C.moss, 0.72);
  }
  // ladder (left, leaning)
  const ladL: Pt = [118, baseY - 8];
  const ladR: Pt = [176, 352];
  for (const off of [0, 26]) {
    const lx = (y: number) => lerp(ladL[0], ladR[0], (ladL[1] - y) / (ladL[1] - ladR[1])) + off;
    const t = tubeEdges([[lx(baseY - 8), baseY - 8], [lx(352), 352]], 5, 4.4, 6);
    fillPath(ctx, (c) => traceEdges(c, t.l, t.r), lin(ctx, 90, 0, 200, 0, [[0, '#0c1110'], [0.35, '#4a5a57'], [0.55, '#98a8a2'], [0.78, '#3d4a47'], [1, '#0c1110']]));
    strokeTrace(ctx, (c) => traceEdges(c, t.l, t.r), 'rgba(5,8,7,0.9)', 2.4, 1);
  }
  for (let i = 0; i < 9; i += 1) {
    const y = baseY - 40 - i * 22;
    const x = lerp(ladL[0], ladR[0], (ladL[1] - y) / (ladL[1] - ladR[1]));
    fillPath(ctx, (c) => traceRound(c, x - 2, y - 3, 32, 6, 3), lin(ctx, 0, y - 3, 0, y + 3, [[0, '#98a8a2'], [0.5, '#4a5a57'], [1, '#141b1a']]));
    strokeTrace(ctx, (c) => traceRound(c, x - 2, y - 3, 32, 6, 3), 'rgba(5,8,7,0.9)', 1.8, 1);
  }
  // platform & deck
  fillPath(ctx, (c) => traceRound(c, 116, 330, 332, 38, 6), lin(ctx, 0, 330, 0, 368, [[0, '#a07a48'], [0.3, '#6d4e2a'], [0.7, '#3f2c17'], [1, '#160f09']]));
  clipTo(ctx, (c) => traceRound(c, 116, 330, 332, 38, 6), (c) => {
    for (let i = 0; i < 6; i += 1) {
      c.strokeStyle = 'rgba(12,8,5,0.72)';
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(116, 334 + i * 6);
      c.lineTo(448, 334 + i * 6);
      c.stroke();
    }
    softEllipse(ctx, 300, 344, 110, 14, C.sodium, 0.34);
    noiseOver(ctx, 114, 328, 336, 42, { seed: 71, alpha: 0.36, scale: 1.3, cells: 5 });
  });
  strokeTrace(ctx, (c) => traceRound(c, 116, 330, 332, 38, 6), 'rgba(8,6,4,0.94)', 3.4, 1);
  // support joists under the deck
  for (const jx of [160, 270, 370]) {
    fillPath(ctx, (c) => traceRound(c, jx, 360, 14, 24, 3), lin(ctx, jx, 0, jx + 14, 0, [[0, '#1a120c'], [0.4, '#5c4124'], [0.6, '#8a6a40'], [1, '#160f09']]));
  }

  // ---- cabin on the platform ----
  const cabPts: Pt[] = [[186, 330], [186, 178], [420, 178], [420, 330]];
  fillPath(ctx, (c) => tracePoly(c, cabPts, true), lin(ctx, 186, 0, 420, 330, [[0, '#8a6a40'], [0.28, '#5c4426'], [0.62, '#3a2a18'], [1, '#1a120c']]));
  clipTo(ctx, (c) => tracePoly(c, cabPts, true), (c) => {
    // horizontal planks
    for (let i = 0; i < 8; i += 1) {
      const y = 192 + i * 18;
      ctx.fillStyle = 'rgba(10,7,4,0.44)';
      ctx.fillRect(186, y, 234, 6);
      c.strokeStyle = 'rgba(236,204,150,0.26)';
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(186, y + 7);
      c.lineTo(420, y + 7);
      c.stroke();
    }
    // moss & damp at bottom
    softEllipse(ctx, 240, 322, 70, 12, C.moss, 0.5);
    softEllipse(ctx, 396, 322, 40, 10, C.moss, 0.44);
    // rain streaks
    const rr = rng(73);
    for (let i = 0; i < 10; i += 1) {
      const x = 194 + rr() * 216;
      c.strokeStyle = 'rgba(8,10,8,0.3)';
      c.lineWidth = 1.4 + rr() * 2;
      c.beginPath();
      c.moveTo(x, 186);
      c.lineTo(x - 2, 240 + rr() * 70);
      c.stroke();
    }
    // warm bloom from the window
    softEllipse(ctx, 264, 250, 100, 80, C.sodium, 0.4);
    // shadow under the roof
    const sh = c.createLinearGradient(0, 178, 0, 232);
    sh.addColorStop(0, 'rgba(4,5,4,0.85)');
    sh.addColorStop(0.6, 'rgba(4,5,4,0.38)');
    sh.addColorStop(1, 'rgba(4,5,4,0)');
    ctx.fillStyle = sh;
    ctx.fillRect(186, 178, 234, 60);
    noiseOver(ctx, 180, 174, 244, 160, { seed: 74, alpha: 0.4, scale: 1.4, cells: 5 });
  });
  strokeTrace(ctx, (c) => tracePoly(c, cabPts, true), 'rgba(8,6,4,0.94)', 4, 1);
  // big warm window
  litWindow(ctx, 214, 214, 112, 78, { warm: 1, glowR: 150, mullions: [1, 1], frame: '#22180e', seed: 31 });
  // door / hatch on the right
  fillPath(ctx, (c) => traceRound(c, 350, 214, 56, 116, 5), lin(ctx, 0, 214, 0, 330, [[0, '#5a3f22'], [0.5, '#3a2816'], [1, '#140e08']]));
  fillPath(ctx, (c) => traceRound(c, 360, 226, 36, 42, 3), lin(ctx, 0, 226, 0, 268, [[0, '#ffd98a'], [0.6, '#d98a3c'], [1, '#7a3a14']]));
  ctx.strokeStyle = 'rgba(10,7,5,0.92)';
  ctx.lineWidth = 3.4;
  ctx.strokeRect(360, 226, 36, 42);
  strokeTrace(ctx, (c) => traceRound(c, 350, 214, 56, 116, 5), 'rgba(8,6,4,0.94)', 3.4, 1);
  rivets(ctx, [[356, 224], [400, 224], [356, 320], [400, 320]], 2.6);
  softEllipse(ctx, 378, 322, 34, 10, C.sodium, 0.5);

  // railing
  for (const px of [128, 218, 310, 404, 436]) {
    fillPath(ctx, (c) => traceRound(c, px - 6, 268, 12, 70, 3), lin(ctx, px - 6, 0, px + 6, 0, [[0, '#1a120c'], [0.35, '#6d4e2a'], [0.55, '#a07a48'], [0.8, '#3f2c17'], [1, '#160f09']]));
    strokeTrace(ctx, (c) => traceRound(c, px - 6, 268, 12, 70, 3), 'rgba(8,6,4,0.9)', 2.2, 1);
  }
  fillPath(ctx, (c) => traceRound(c, 122, 262, 322, 12, 4), lin(ctx, 0, 262, 0, 274, [[0, '#b08a56'], [0.4, '#6d4e2a'], [0.8, '#33230f'], [1, '#160f09']]));
  strokeTrace(ctx, (c) => traceRound(c, 122, 262, 322, 12, 4), 'rgba(8,6,4,0.92)', 2.6, 1);
  wetLine(ctx, [[134, 266], [410, 266]], 'rgba(255,224,170,0.46)', 2, 0.55);

  // ---- roof ----
  const roofPts: Pt[] = [[152, 186], [188, 132], [228, 112], [386, 112], [428, 132], [462, 186]];
  fillPath(ctx, (c) => traceSmooth(c, roofPts, true, 0.22), lin(ctx, 200, 108, 420, 190, [[0, '#8a9a8a'], [0.25, '#5c6d62'], [0.52, '#394942'], [0.8, '#1e2a26'], [1, '#0b110f']]));
  clipTo(ctx, (c) => traceSmooth(c, roofPts, true, 0.22), (c) => {
    for (let i = 0; i < 16; i += 1) {
      const t = i / 15;
      const xt = lerp(206, 408, t);
      const xb = lerp(160, 456, t);
      c.strokeStyle = 'rgba(6,10,9,0.64)';
      c.lineWidth = 3.2;
      c.beginPath();
      c.moveTo(xt, 114);
      c.lineTo(xb, 186);
      c.stroke();
      c.strokeStyle = 'rgba(214,226,214,0.32)';
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(xt + 5, 114);
      c.lineTo(xb + 5, 186);
      c.stroke();
    }
    // ridge cap
    fillPath(ctx, (p) => traceRound(p, 226, 104, 162, 15, 7), lin(ctx, 0, 104, 0, 119, [[0, '#c4d0c4'], [0.35, '#6d7c72'], [0.75, '#2c3833'], [1, '#101614']]));
    strokeTrace(ctx, (p) => traceRound(p, 226, 104, 162, 15, 7), 'rgba(6,10,9,0.9)', 2.6, 1);
    for (const [rx, ry, rw, rh] of [[220, 136, 34, 22], [390, 150, 36, 24], [320, 166, 40, 18]] as const) {
      softEllipse(ctx, rx, ry, rw, rh, C.rust, 0.6);
      softEllipse(ctx, rx - 8, ry - 5, rw * 0.5, rh * 0.5, C.rustLit, 0.4);
    }
    softEllipse(ctx, 190, 180, 28, 5, C.moss, 0.75);
    softEllipse(ctx, 424, 178, 24, 5, C.moss, 0.7);
    wetLine(ctx, [[230, 124], [340, 120]], 'rgba(244,248,238,0.42)', 2.4, 0.55);
    noiseOver(ctx, 148, 100, 320, 92, { seed: 76, alpha: 0.4, scale: 1.5, cells: 5 });
  });
  strokeTrace(ctx, (c) => traceSmooth(c, roofPts, true, 0.22), 'rgba(6,8,7,0.95)', 4.2, 1);
  // eave & small look-out sign
  fillPath(ctx, (c) => traceRound(c, 158, 180, 298, 12, 5), lin(ctx, 0, 180, 0, 192, [[0, '#9aa9a3'], [0.35, '#4a5c58'], [0.75, '#232f2d'], [1, '#0c1110']]));
  strokeTrace(ctx, (c) => traceRound(c, 158, 180, 298, 12, 5), 'rgba(6,10,9,0.9)', 2.4, 1);
  parkSign(ctx, 190, 286, 148, 42, {
    bg: '#17352f', border: '#e0b451', seed: 77, rust: 0.7,
    lines: [{ text: '观察哨', size: 19, y: 15, font: F_CN_SERIF, color: '#f6edd6', spacing: 3, weight: 800 }, { text: 'LOOKOUT · 04', size: 7.6, y: 31, font: F_EN_SANS, color: '#f2b85c', spacing: 2 }],
  });

  // ---- spotlight + beacon + antenna ----
  // spotlight on a bracket at the right roof corner
  fillPath(ctx, (c) => traceRound(c, 438, 150, 14, 44, 4), lin(ctx, 438, 0, 452, 0, [[0, '#5c6b67'], [1, '#141b1a']]));
  fillPath(ctx, (c) => traceRound(c, 424, 128, 42, 34, 8), lin(ctx, 424, 0, 466, 0, [[0, '#8a9a94'], [0.35, '#4a5a57'], [0.72, '#232d2b'], [1, '#0c1110']]));
  fillPath(ctx, (c) => traceRound(c, 454, 136, 20, 18, 6), rad(ctx, 462, 144, 0.5, 16, [[0, '#fffdf0'], [0.4, C.warmWhite], [0.76, '#ffd98a'], [1, '#a85a22']]));
  strokeTrace(ctx, (c) => traceRound(c, 424, 128, 42, 34, 8), 'rgba(5,8,7,0.92)', 2.8, 1);
  glow(ctx, 468, 146, 96, C.warmWhite, 0.74);
  glow(ctx, 468, 146, 44, C.gold, 0.82);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const sg = ctx.createLinearGradient(470, 146, 560, 300);
  sg.addColorStop(0, 'rgba(255,248,220,0.42)');
  sg.addColorStop(0.5, 'rgba(255,236,190,0.14)');
  sg.addColorStop(1, 'rgba(255,230,180,0)');
  ctx.fillStyle = sg;
  ctx.beginPath();
  ctx.moveTo(468, 140);
  ctx.lineTo(480, 160);
  ctx.lineTo(560, 330);
  ctx.lineTo(430, 330);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  // red beacon on the roof left
  fillPath(ctx, (c) => traceRound(c, 196, 88, 20, 22, 5), lin(ctx, 196, 0, 216, 0, [[0, '#5c6b67'], [1, '#141b1a']]));
  fillPath(ctx, (c) => traceEllipse(c, 206, 88, 8, 8), rad(ctx, 204, 86, 0.5, 10, [[0, '#fff0e0'], [0.4, C.redHot], [0.8, C.redDeep], [1, '#3a0a06']]));
  glow(ctx, 206, 88, 32, C.red, 0.7);
  // antenna mast + whip
  drawBranch(ctx, [[330, 112], [326, 68], [338, 36], [330, 16]], 5.4, 3, { base: '#3d4a47', dark: '#0c1110', hi: '#c2cec6', bark: 0.2, seed: 81, moss: 0 });
  for (const [ax, ay, bx, by] of [[334, 46, 296, 40], [336, 62, 382, 58], [334, 78, 300, 88]] as const) {
    ctx.strokeStyle = '#2c3735';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(bx, by);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(210,222,216,0.55)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(bx, by);
    ctx.stroke();
  }
  // camo netting draped from the roof corner
  for (let i = 0; i < 7; i += 1) {
    const r = rng(840 + i);
    const sx = 434 + i * 10;
    const sy = 186 + r() * 14;
    fillPath(ctx, (c) => traceSmooth(c, [[sx, sy], [sx + 20 + r() * 6, sy + 6], [sx + 16 + r() * 10, sy + 34 + r() * 18], [sx - 4, sy + 26 + r() * 10]], true, 0.4), i % 2 ? 'rgba(74,86,48,0.82)' : 'rgba(56,68,40,0.86)');
  }
  for (let i = 0; i < 3; i += 1) {
    const r = rng(850 + i);
    leaf(ctx, 458 + i * 6, 226 + r() * 10, 30, 10, 1.2 + r() * 0.5, 6, TONES_JUNGLE[2 + (i % 2)], { vein: true });
  }

  // ---- under-post storage & clutter ----
  // crate & barrel
  fillPath(ctx, (c) => traceRound(c, 268, baseY - 82, 66, 48, 4), lin(ctx, 0, baseY - 82, 0, baseY - 34, [[0, '#9a8a5c'], [0.35, '#6a5e3c'], [0.72, '#3e3622'], [1, '#1a160e']]));
  clipTo(ctx, (c) => traceRound(c, 268, baseY - 82, 66, 48, 4), (c) => {
    c.strokeStyle = 'rgba(16,12,8,0.8)';
    c.lineWidth = 4;
    c.strokeRect(271, baseY - 79, 60, 42);
    c.beginPath();
    c.moveTo(272, baseY - 78);
    c.lineTo(332, baseY - 38);
    c.stroke();
    textAt(ctx, 'NUBLAR', 301, baseY - 60, 10, 'rgba(240,230,200,0.8)', { spacing: 1.4 });
    noiseOver(ctx, 266, baseY - 84, 70, 52, { seed: 83, alpha: 0.34, scale: 1, cells: 5 });
  });
  strokeTrace(ctx, (c) => traceRound(c, 268, baseY - 82, 66, 48, 4), 'rgba(8,7,5,0.92)', 2.8, 1);
  // fuel can / ammo box
  fillPath(ctx, (c) => traceRound(c, 346, baseY - 66, 46, 34, 4), lin(ctx, 0, baseY - 66, 0, baseY - 32, [[0, '#7d8a4a'], [0.45, '#4e5a2c'], [1, '#1c2210']]));
  strokeTrace(ctx, (c) => traceRound(c, 346, baseY - 66, 46, 34, 4), 'rgba(8,9,6,0.92)', 2.6, 1);
  fillPath(ctx, (c) => traceRound(c, 356, baseY - 60, 26, 8, 3), 'rgba(240,226,180,0.72)');
  softEllipse(ctx, 366, baseY - 40, 14, 4, C.sodium, 0.42);

  // foreground grass & ferns
  for (let i = 0; i < 5; i += 1) {
    const r = rng(800 + i);
    leaf(ctx, 70 + i * 8, baseY - 4 - r() * 8, 46 + r() * 22, 14, -2.0 + i * 0.16, 8, TONES_FERN[2 + (i % 2)], { alpha: 0.96 });
  }
  for (let i = 0; i < 4; i += 1) {
    const r = rng(820 + i);
    leaf(ctx, 468 + i * 6, baseY - 4 - r() * 8, 48 + r() * 20, 14, -1.2 - i * 0.16, -8, TONES_FERN[2 + (i % 2)], { alpha: 0.96 });
  }
  grassBlades(ctx, 96, baseY + 6, 36, 11, 42, 86, [C.leafDark, C.leafMid, C.leaf], { lw: 2.4 });
  grassBlades(ctx, 470, baseY + 6, 38, 11, 40, 88, [C.leafDark, C.leafMid, C.leafLit], { lw: 2.4 });
  finishSprite(ctx, w, h, 215, 0.16);
});

prop('tunnel_entrance', 610, 500, (ctx, w, h) => {
  const baseY = h * 0.92;
  contactShadow(ctx, w * 0.5, baseY - 8, 280, 26, 0.64);
  // hillside earth & foliage above the portal
  fillPath(ctx, (c) => traceSmooth(c, [[40, 168], [70, 92], [150, 46], [300, 22], [470, 36], [566, 88], [590, 170], [560, 200], [50, 200]], true, 0.4), lin(ctx, 0, 20, 0, 200, [[0, '#2c3a24'], [0.3, '#1e2c1c'], [0.7, '#121c13'], [1, '#0a120c']]));
  for (let i = 0; i < 16; i += 1) {
    const r = rng(400 + i);
    const fx = 48 + r() * 520;
    const fy = 36 + r() * 132;
    foliageCloud(ctx, fx, fy, 34 + r() * 22, 22 + r() * 14, 500 + i, { tones: TONES_JUNGLE.slice(0, 4), count: 20, under: 0.86, glints: 1, len: 22, alpha: 0.92 });
  }
  // hanging vines from the slope
  for (let i = 0; i < 7; i += 1) {
    const r = rng(700 + i);
    const vx = 70 + i * 76 + r() * 20;
    const len = 46 + r() * 62;
    drawRope(ctx, [[vx, 112 + r() * 26], [vx - 6 + r() * 12, 140 + len * 0.5], [vx + (r() - 0.5) * 14, 140 + len]], 3, 1.4, '#33482a', { hi: '#93a95e', dark: '#0e1a0f', twist: false, seed: 710 + i });
    for (let k = 0; k < 3; k += 1) leaf(ctx, vx + (k % 2 ? 6 : -6), 136 + len * (0.3 + k * 0.24), 18, 7, k % 2 ? 0.8 : 2.4, 4, TONES_JUNGLE[3], { vein: false });
  }

  // ---- concrete portal facade ----
  const facePts: Pt[] = [[84, baseY - 30], [84, 152], [128, 118], [446, 118], [494, 150], [494, baseY - 30]];
  fillPath(ctx, (c) => traceSmooth(c, facePts, true, 0.14), lin(ctx, 84, 118, 500, baseY, [[0, '#9aa39a'], [0.24, '#6e7972'], [0.55, '#49544f'], [0.82, '#2c3532'], [1, '#121816']]));
  clipTo(ctx, (c) => traceSmooth(c, facePts, true, 0.14), (c) => {
    // concrete panel seams
    c.strokeStyle = 'rgba(8,12,11,0.62)';
    c.lineWidth = 2.6;
    for (const sx of [140, 210, 370, 438]) {
      c.beginPath();
      c.moveTo(sx, 120);
      c.lineTo(sx, baseY - 28);
      c.stroke();
    }
    for (const sy of [236, 344]) {
      c.beginPath();
      c.moveTo(86, sy);
      c.lineTo(492, sy);
      c.stroke();
    }
    // form-tie holes
    for (const hx of [110, 170, 432, 478]) {
      for (const hy of [180, 290, 400]) {
        fillPath(ctx, (p) => traceEllipse(p, hx, hy, 4.4, 4.4), rad(ctx, hx - 1, hy - 1, 0.5, 6, [[0, '#0a0e0d'], [0.7, '#2a3230'], [1, '#8a948c']]));
      }
    }
    // water streaks & moss
    const rr = rng(43);
    for (let i = 0; i < 16; i += 1) {
      const x = 96 + rr() * 380;
      c.strokeStyle = `rgba(10,15,13,${0.2 + rr() * 0.26})`;
      c.lineWidth = 2 + rr() * 5;
      c.beginPath();
      c.moveTo(x, 124 + rr() * 30);
      c.bezierCurveTo(x + 4, 190, x - 5, 280, x + 2, 360 + rr() * 60);
      c.stroke();
    }
    for (let i = 0; i < 12; i += 1) {
      softEllipse(ctx, 96 + rr() * 386, 130 + rr() * 60, 20 + rr() * 26, 8 + rr() * 8, C.moss, 0.7);
    }
    for (let i = 0; i < 8; i += 1) softEllipse(ctx, 94 + rr() * 380, baseY - 56 - rr() * 16, 20 + rr() * 24, 8 + rr() * 6, C.moss, 0.72);
    // rust-colored mineral stains
    for (let i = 0; i < 7; i += 1) softEllipse(ctx, 110 + rr() * 360, 160 + rr() * 200, 18 + rr() * 22, 34 + rr() * 40, C.rust, 0.28);
    noiseOver(ctx, 80, 114, 420, baseY - 140, { seed: 44, alpha: 0.44, scale: 1.5, cells: 5 });
  });
  strokeTrace(ctx, (c) => traceSmooth(c, facePts, true, 0.14), 'rgba(5,8,7,0.94)', 4.4, 1);

  // wing walls angled outward
  for (const [side, pts] of [
    ['l', [[20, baseY - 22], [30, 218], [84, 160], [84, baseY - 30]]],
    ['r', [[556, baseY - 22], [548, 218], [494, 160], [494, baseY - 30]]],
  ] as const) {
    fillPath(ctx, (c) => traceSmooth(c, pts.map(([x, y]) => [x, y] as Pt), true, 0.14), side === 'l'
      ? lin(ctx, 20, 200, 90, baseY, [[0, '#7d8880'], [0.42, '#4c5752'], [0.8, '#252e2b'], [1, '#0e1412']])
      : lin(ctx, 560, 200, 490, baseY, [[0, '#7d8880'], [0.42, '#4c5752'], [0.8, '#252e2b'], [1, '#0e1412']]));
    clipTo(ctx, (c) => traceSmooth(c, pts.map(([x, y]) => [x, y] as Pt), true, 0.14), (c) => {
      c.strokeStyle = 'rgba(8,12,11,0.6)';
      c.lineWidth = 2.4;
      for (let i = 1; i < 5; i += 1) {
        c.beginPath();
        c.moveTo(side === 'l' ? 20 + i * 14 : 556 - i * 14, 200 + i * 30);
        c.lineTo(side === 'l' ? 84 : 494, 200 + i * 30);
        c.stroke();
      }
      noiseOver(ctx, side === 'l' ? 16 : 490, 150, 76, baseY - 170, { seed: side === 'l' ? 51 : 52, alpha: 0.4, scale: 1.2, cells: 5 });
      softEllipse(ctx, side === 'l' ? 52 : 524, baseY - 24, 30, 22, C.moss, 0.78);
      rustPatch(c, side === 'l' ? 52 : 524, baseY - 130, 14, 28, side === 'l' ? 53 : 54, 0.6);
    });
    strokeTrace(ctx, (c) => traceSmooth(c, pts.map(([x, y]) => [x, y] as Pt), true, 0.14), 'rgba(5,8,7,0.94)', 3.8, 1);
  }

  // ---- arched tunnel mouth ----
  const archPts: Pt[] = [[196, baseY - 34], [196, 280], [212, 232], [250, 198], [294, 186], [338, 198], [376, 232], [392, 280], [392, baseY - 34]];
  // arch ring (concrete)
  fillPath(ctx, (c) => traceSmooth(c, archPts, true, 0.16), lin(ctx, 196, 186, 392, baseY, [[0, '#c4ccc2'], [0.3, '#8a948c'], [0.62, '#5c6660'], [1, '#262e2c']]));
  strokeTrace(ctx, (c) => traceSmooth(c, archPts, true, 0.16), 'rgba(5,8,7,0.94)', 4, 1);
  // inner opening
  const innerPts: Pt[] = [[216, baseY - 34], [216, 286], [230, 244], [262, 216], [294, 206], [326, 216], [358, 244], [372, 286], [372, baseY - 34]];
  clipTo(ctx, (c) => traceSmooth(c, innerPts, true, 0.16), (c) => {
    // deep dark interior
    fillPath(ctx, (p) => tracePoly(p, [[200, baseY], [200, 180], [400, 180], [400, baseY]], true), lin(ctx, 0, 200, 0, baseY, [[0, '#080c0c'], [0.3, '#0e1515'], [0.72, '#1a2220'], [1, '#2a2c24']]));
    // receding walls & ceiling lights
    c.save();
    c.beginPath();
    c.moveTo(216, baseY - 30);
    c.lineTo(216, 286);
    c.lineTo(230, 244);
    c.lineTo(262, 216);
    c.lineTo(294, 206);
    c.lineTo(326, 216);
    c.lineTo(358, 244);
    c.lineTo(372, 286);
    c.lineTo(372, baseY - 30);
    c.closePath();
    c.clip();
    // perspective walls
    for (const side of [-1, 1] as const) {
      const edgeX = side < 0 ? 216 : 372;
      const innerX = side < 0 ? 266 : 322;
      fillPath(ctx, (p) => tracePoly(p, [[edgeX, 210], [innerX, 272], [innerX, baseY - 52], [edgeX, baseY - 20]], true), lin(ctx, edgeX, 0, innerX, 0, [[0, '#3a4643'], [0.5, '#202a28'], [1, '#0c1110']]));
      // wall tiles & pipes
      c.strokeStyle = 'rgba(6,10,9,0.7)';
      c.lineWidth = 2;
      for (let k = 0; k < 5; k += 1) {
        c.beginPath();
        c.moveTo(lerp(edgeX, innerX, 0.2 + k * 0.16), 280 + k * 32);
        c.lineTo(lerp(edgeX, innerX, 0.2 + k * 0.16), baseY - 36);
        c.stroke();
      }
    }
    // ceiling strip lights receding into the tunnel
    for (let k = 0; k < 4; k += 1) {
      const t = k / 4;
      const lx = lerp(294, 294, t);
      const ly = lerp(232, 300, t);
      const lw = lerp(58, 20, t);
      glow(ctx, lx, ly, 34 - k * 5, k === 0 ? C.warmWhite : C.amber, 0.85 - k * 0.14);
      fillPath(ctx, (p) => traceRound(p, lx - lw / 2, ly - 3, lw, 7, 3), k === 0 ? '#fff8e0' : '#ffd98a');
    }
    // floor light reflection
    softEllipse(ctx, 294, baseY - 42, 66, 16, C.amber, 0.62);
    softEllipse(ctx, 294, baseY - 28, 46, 10, C.gold, 0.44);
    // pipes along the right wall
    for (const [py, pr] of [[314, 5], [336, 4]] as const) {
      fillPath(ctx, (p) => traceRound(p, 330, py, 44, pr * 2, pr), lin(ctx, 0, py, 0, py + pr * 2, [[0, '#9aa9a3'], [0.5, '#3d4a47'], [1, '#0c1110']]));
    }
    // hazard stripes on the jambs
    hazardStripes(c, 214, baseY - 116, 16, 60, 10);
    hazardStripes(c, 358, baseY - 116, 16, 60, 10);
    // grime & wet floor
    noiseOver(ctx, 210, 190, 170, baseY - 200, { seed: 55, alpha: 0.3, scale: 1.2, cells: 5 });
    c.restore();
  });
  // steel frame & half-raised security shutter at the top of the mouth
  fillPath(ctx, (c) => traceRound(c, 214, 196, 168, 30, 6), lin(ctx, 0, 196, 0, 226, [[0, '#9aa9a3'], [0.35, '#4a5c58'], [0.72, '#232f2d'], [1, '#0c1110']]));
  strokeTrace(ctx, (c) => traceRound(c, 214, 196, 168, 30, 6), 'rgba(5,8,7,0.94)', 3, 1);
  for (let i = 0; i < 4; i += 1) {
    fillPath(ctx, (c) => traceRound(c, 220, 200 + i * 6, 156, 3.4, 2), 'rgba(10,14,13,0.7)');
  }
  // side door frames
  for (const [jx, jw] of [[198, 14], [378, 14]] as const) {
    fillPath(ctx, (c) => traceRound(c, jx, 238, jw, baseY - 268, 4), lin(ctx, jx, 0, jx + jw, 0, [[0, '#101715'], [0.35, '#4a5c58'], [0.56, '#8a9a94'], [0.8, '#3a4643'], [1, '#0c1110']]));
    strokeTrace(ctx, (c) => traceRound(c, jx, 238, jw, baseY - 268, 4), 'rgba(5,8,7,0.92)', 2.6, 1);
  }
  // base curb / step
  fillPath(ctx, (c) => traceRound(c, 176, baseY - 42, 260, 22, 5), lin(ctx, 0, baseY - 42, 0, baseY - 20, [[0, '#8a948c'], [0.45, '#4c5752'], [1, '#1a211f']]));
  strokeTrace(ctx, (c) => traceRound(c, 176, baseY - 42, 260, 22, 5), 'rgba(5,8,7,0.92)', 3, 1);
  // puddle reflection of the interior light on the apron
  softEllipse(ctx, 294, baseY - 12, 120, 16, C.amber, 0.48);
  softEllipse(ctx, 294, baseY - 6, 76, 9, C.gold, 0.34);

  // ---- signage & lights ----
  parkSign(ctx, 228, 128, 200, 58, {
    bg: '#17352f', border: '#e0b451', seed: 81, rust: 0.85, hazard: true,
    lines: [
      { text: '维修通道', size: 25, y: 22, font: F_CN_SERIF, color: '#f6edd6', spacing: 4, weight: 800 },
      { text: 'SERVICE TUNNEL → 游客中心', size: 8.6, y: 43, font: F_CN_SANS, color: '#f2b85c', spacing: 1.2, weight: 700 },
    ],
  });
  // amber lamp above the portal
  lampFixture(ctx, 294, 178, 9.4, { glowR: 66, alpha: 0.86 });
  // red emergency lamp on the right of the arch
  fillPath(ctx, (c) => traceRound(c, 434, 244, 26, 34, 6), lin(ctx, 0, 244, 0, 278, [[0, '#7d8c87'], [0.5, '#3a4743'], [1, '#101615']]));
  fillPath(ctx, (c) => traceEllipse(c, 447, 262, 9, 9), rad(ctx, 445, 260, 0.5, 11, [[0, '#fff0e0'], [0.35, C.redHot], [0.72, C.red], [1, '#5a0e08']]));
  glow(ctx, 447, 262, 46, C.red, 0.82);
  // conduits & junction box right side
  for (const [cx, cw] of [[420, 7], [432, 5]] as const) {
    fillPath(ctx, (c) => traceRound(c, cx, 300, cw, baseY - 330, 3), lin(ctx, cx, 0, cx + cw, 0, [[0, '#1a2221'], [0.5, '#6d7c78'], [1, '#1a2221']]));
  }
  fillPath(ctx, (c) => traceRound(c, 408, 330, 46, 56, 5), lin(ctx, 408, 0, 454, 0, [[0, '#9aa9a3'], [0.3, '#4a5c58'], [0.7, '#232f2d'], [1, '#0c1110']]));
  strokeTrace(ctx, (c) => traceRound(c, 408, 330, 46, 56, 5), 'rgba(5,8,7,0.92)', 2.6, 1);
  hazardStripes(ctx, 408, 364, 46, 10, 8);
  fillPath(ctx, (c) => traceEllipse(c, 430, 348, 4.4, 4.4), rad(ctx, 429, 347, 0.4, 6, [[0, '#fffbe8'], [0.5, C.amber], [1, '#7a3a14']]));
  glow(ctx, 430, 348, 16, C.sodium, 0.56);
  // drainage grate at base left
  fillPath(ctx, (c) => traceRound(c, 104, baseY - 28, 58, 14, 3), lin(ctx, 0, baseY - 28, 0, baseY - 14, [[0, '#3d4a47'], [1, '#0c1110']]));
  ctx.strokeStyle = 'rgba(10,14,13,0.9)';
  ctx.lineWidth = 2.4;
  for (let i = 0; i < 6; i += 1) {
    ctx.beginPath();
    ctx.moveTo(110 + i * 9, baseY - 26);
    ctx.lineTo(110 + i * 9, baseY - 16);
    ctx.stroke();
  }
  // warning sign on left wall
  parkSign(ctx, 100, 286, 80, 74, {
    bg: '#d9b03c', border: '#14150f', seed: 83, rust: 0.55,
    lines: [{ text: '⚠', size: 24, y: 20, color: '#14150f', font: F_EN_SANS }, { text: '维修重地', size: 14, y: 42, font: F_CN_SERIF, color: '#14150f', weight: 800 }, { text: 'KEEP CLEAR', size: 7.6, y: 58, font: F_EN_SANS, color: '#14150f', spacing: 1.2 }],
  });
  // rubble & plants at the base
  for (const [dx, dy, dr] of [[70, baseY - 12, 12], [538, baseY - 10, 14], [514, baseY - 2, 8], [156, baseY - 2, 7]] as const) {
    fillPath(ctx, (c) => traceBlob(c, dx, dy, dr, dr * 0.7, dx, 0.2, 8), lin(ctx, dx - dr, dy - dr, dx + dr, dy + dr, [[0, '#9aa49a'], [0.5, '#58625d'], [1, '#222927']]));
    strokeTrace(ctx, (c) => traceBlob(c, dx, dy, dr, dr * 0.7, dx, 0.2, 8), 'rgba(8,11,10,0.85)', 2, 1);
  }
  for (let i = 0; i < 5; i += 1) {
    const r = rng(900 + i);
    leaf(ctx, 46 + i * 8, baseY - 4 - r() * 8, 44 + r() * 20, 13, -2.0 + i * 0.16, 8, TONES_FERN[2 + (i % 2)], { alpha: 0.96 });
  }
  grassBlades(ctx, 82, baseY + 6, 34, 10, 40, 91, [C.leafDark, C.leafMid, C.leaf], { lw: 2.4 });
  grassBlades(ctx, 528, baseY + 6, 36, 11, 38, 93, [C.leafDark, C.leafMid, C.leafLit], { lw: 2.4 });
  finishSprite(ctx, w, h, 216, 0.16);
});

prop('truck', 520, 400, (ctx, w, h) => {
  const baseY = h * 0.92;
  contactShadow(ctx, 262, baseY - 6, 218, 26, 0.64);
  // mud strip
  fillPath(ctx, (c) => traceBlob(c, 262, baseY - 4, 224, 20, 4, 0.14, 14), lin(ctx, 0, baseY - 24, 0, baseY + 16, [[0, '#2c2418'], [0.55, '#181410'], [1, '#0a0c0a']]));
  softEllipse(ctx, 240, baseY - 8, 120, 9, '#27404a', 0.44);
  // wheels
  const wheel = (cx: number, cy: number, rx: number, ry: number) => {
    fillPath(ctx, (c) => traceBlob(c, cx, cy, rx, ry, cx, 0.05, 14), rad(ctx, cx - rx * 0.3, cy - ry * 0.36, 2, rx * 1.3, [[0, '#454841'], [0.5, '#22241f'], [1, '#080a09']]));
    clipTo(ctx, (c) => traceBlob(c, cx, cy, rx, ry, cx, 0.05, 14), (c) => {
      // treads
      c.strokeStyle = 'rgba(10,12,10,0.86)';
      c.lineWidth = 3.4;
      for (let i = 0; i < 14; i += 1) {
        const a = (i / 14) * Math.PI * 2;
        c.beginPath();
        c.moveTo(cx + Math.cos(a) * rx * 0.86, cy + Math.sin(a) * ry * 0.86);
        c.lineTo(cx + Math.cos(a + 0.12) * rx * 1.03, cy + Math.sin(a + 0.12) * ry * 1.03);
        c.stroke();
      }
      // hub
      fillPath(ctx, (p) => traceEllipse(p, cx, cy, rx * 0.56, ry * 0.56), rad(ctx, cx - rx * 0.24, cy - ry * 0.24, 1, rx * 0.7, [[0, '#d9cdb0'], [0.4, '#9a8f74'], [0.78, '#4e4838'], [1, '#14130e']]));
      c.strokeStyle = 'rgba(8,10,9,0.9)';
      c.lineWidth = 2.6;
      c.beginPath();
      c.ellipse(cx, cy, rx * 0.56, ry * 0.56, 0, 0, Math.PI * 2);
      c.stroke();
      for (let i = 0; i < 5; i += 1) {
        const a = (i / 5) * Math.PI * 2 + 0.3;
        rivets(ctx, [[cx + Math.cos(a) * rx * 0.34, cy + Math.sin(a) * ry * 0.34]], 2.4);
      }
      fillPath(ctx, (p) => traceEllipse(p, cx, cy, rx * 0.2, ry * 0.2), rad(ctx, cx - 3, cy - 3, 0.5, rx * 0.24, [[0, '#c9b992'], [0.6, '#6d5f42'], [1, '#221c10']]));
      // mud on the lower tread
      softEllipse(ctx, cx, cy + ry * 0.6, rx * 0.9, ry * 0.3, '#3a3022', 0.72);
    });
  };
  // wheel arches shadow
  fillPath(ctx, (c) => traceRound(c, 82, baseY - 126, 108, 96, 20), '#0a0c0b');
  fillPath(ctx, (c) => traceRound(c, 330, baseY - 122, 108, 96, 20), '#0a0c0b');
  wheel(136, baseY - 42, 46, 44);
  wheel(388, baseY - 42, 46, 44);

  // ---- body: olive/khaki utility pickup facing right ----
  const bodyPts: Pt[] = [[68, baseY - 72], [66, baseY - 128], [84, baseY - 152], [196, baseY - 160], [204, baseY - 184], [218, baseY - 202], [296, baseY - 208], [306, baseY - 198], [354, baseY - 196], [372, baseY - 178], [446, baseY - 166], [468, baseY - 136], [470, baseY - 84], [452, baseY - 58], [418, baseY - 46], [322, baseY - 42], [298, baseY - 40], [216, baseY - 40], [190, baseY - 44], [96, baseY - 46], [74, baseY - 54]];
  fillPath(ctx, (c) => traceSmooth(c, bodyPts, true, 0.28), lin(ctx, 70, baseY - 210, 460, baseY - 40, [[0, '#b5a878'], [0.2, '#8a7f52'], [0.46, '#615a36'], [0.74, '#3c3820'], [1, '#1a180e']]));
  clipTo(ctx, (c) => traceSmooth(c, bodyPts, true, 0.28), (c) => {
    // top light band
    fillPath(ctx, (p) => traceSmooth(p, [[78, baseY - 150], [96, baseY - 170], [196, baseY - 176], [212, baseY - 202], [296, baseY - 214], [352, baseY - 204], [408, baseY - 188], [452, baseY - 172], [462, baseY - 158], [410, baseY - 170], [352, baseY - 186], [300, baseY - 192], [212, baseY - 186], [196, baseY - 164], [96, baseY - 154]], true), lin(ctx, 80, baseY - 212, 130, baseY - 160, [[0, 'rgba(250,242,206,0.72)'], [1, 'rgba(250,242,206,0)']]));
    // side stripe & NUBLAR livery
    ctx.fillStyle = 'rgba(150,58,32,0.9)';
    ctx.fillRect(84, baseY - 110, 190, 12);
    ctx.fillStyle = 'rgba(238,228,192,0.24)';
    ctx.fillRect(84, baseY - 96, 190, 3);
    textAt(ctx, 'NUBLAR', 166, baseY - 84, 19, 'rgba(246,236,204,0.86)', { spacing: 3 });
    textAt(ctx, 'PARK SERVICE', 166, baseY - 68, 8.4, 'rgba(246,236,204,0.66)', { spacing: 2, font: F_EN_SANS });
    textAt(ctx, '07', 430, baseY - 96, 17, 'rgba(246,236,204,0.78)', { spacing: 2 });
    // panel seams
    c.strokeStyle = 'rgba(10,10,7,0.64)';
    c.lineWidth = 2.6;
    for (const sx of [212, 296, 356, 430]) {
      c.beginPath();
      c.moveTo(sx, baseY - 190);
      c.lineTo(sx + 2, baseY - 48);
      c.stroke();
    }
    c.beginPath();
    c.moveTo(66, baseY - 110);
    c.lineTo(470, baseY - 110);
    c.stroke();
    // door handle & mirror
    fillPath(ctx, (p) => traceRound(p, 318, baseY - 110, 26, 8, 4), lin(ctx, 0, baseY - 110, 0, baseY - 102, [[0, '#e6dfc4'], [0.5, '#8a8464'], [1, '#2a2618']]));
    strokeTrace(ctx, (p) => traceRound(p, 318, baseY - 110, 26, 8, 4), 'rgba(8,8,6,0.9)', 2, 1);
    // mud splatter along lower body & wheel arches
    for (let i = 0; i < 34; i += 1) {
      const r = rng(120 + i);
      softEllipse(ctx, 76 + r() * 380, baseY - 54 - r() * 40, 10 + r() * 22, 5 + r() * 9, i % 3 ? '#4a3f28' : '#2c2418', 0.58);
    }
    softEllipse(ctx, 180, baseY - 58, 52, 16, '#3a3022', 0.72);
    softEllipse(ctx, 432, baseY - 58, 52, 16, '#3a3022', 0.72);
    // rust spots
    rustPatch(c, 92, baseY - 62, 20, 14, 131, 0.7);
    rustPatch(c, 446, baseY - 110, 16, 22, 132, 0.62);
    // wet highlights
    wetLine(ctx, [[90, baseY - 158], [180, baseY - 172], [206, baseY - 186]], 'rgba(242,248,232,0.62)', 3.4, 0.7);
    wetLine(ctx, [[368, baseY - 188], [424, baseY - 172], [456, baseY - 156]], 'rgba(242,248,232,0.56)', 3, 0.62);
    noiseOver(ctx, 60, baseY - 216, 420, 180, { seed: 133, alpha: 0.38, scale: 1.4, cells: 5 });
  });
  strokeTrace(ctx, (c) => traceSmooth(c, bodyPts, true, 0.28), 'rgba(8,8,6,0.94)', 4.2, 1);
  // bed: side wall, cargo
  fillPath(ctx, (c) => traceRound(c, 84, baseY - 172, 128, 20, 6), lin(ctx, 0, baseY - 172, 0, baseY - 152, [[0, '#b5a878'], [0.4, '#7a7048'], [1, '#2e2a18']]));
  strokeTrace(ctx, (c) => traceRound(c, 84, baseY - 172, 128, 20, 6), 'rgba(8,8,6,0.92)', 3, 1);
  // cargo in the bed: tarp, crates, jerry can
  fillPath(ctx, (c) => traceSmooth(c, [[96, baseY - 170], [102, baseY - 196], [136, baseY - 208], [178, baseY - 202], [204, baseY - 188], [204, baseY - 170]], true, 0.4), lin(ctx, 96, baseY - 210, 206, baseY - 168, [[0, '#d9c896'], [0.35, '#a89a6e'], [0.72, '#665e3c'], [1, '#2c2818']]));
  clipTo(ctx, (c) => traceSmooth(c, [[96, baseY - 170], [102, baseY - 196], [136, baseY - 208], [178, baseY - 202], [204, baseY - 188], [204, baseY - 170]], true, 0.4), (c) => {
    c.strokeStyle = 'rgba(44,38,22,0.78)';
    c.lineWidth = 4;
    for (const bx of [124, 164]) {
      c.beginPath();
      c.moveTo(bx, baseY - 208);
      c.lineTo(bx + 3, baseY - 168);
      c.stroke();
    }
    wetLine(ctx, [[106, baseY - 196], [150, baseY - 206], [190, baseY - 198]], 'rgba(246,246,226,0.55)', 3, 0.62);
    noiseOver(ctx, 90, baseY - 212, 120, 46, { seed: 134, alpha: 0.4, scale: 1.1, cells: 5 });
  });
  strokeTrace(ctx, (c) => traceSmooth(c, [[96, baseY - 170], [102, baseY - 196], [136, baseY - 208], [178, baseY - 202], [204, baseY - 188], [204, baseY - 170]], true, 0.4), 'rgba(8,8,6,0.92)', 3, 1);
  // crate near the cab
  fillPath(ctx, (c) => traceRound(c, 206, baseY - 210, 52, 42, 4), lin(ctx, 0, baseY - 210, 0, baseY - 168, [[0, '#9a8a5c'], [0.35, '#6a5e3c'], [0.72, '#3e3622'], [1, '#1a160e']]));
  clipTo(ctx, (c) => traceRound(c, 206, baseY - 210, 52, 42, 4), (c) => {
    c.strokeStyle = 'rgba(16,12,8,0.82)';
    c.lineWidth = 4;
    c.strokeRect(209, baseY - 207, 46, 36);
    c.beginPath();
    c.moveTo(210, baseY - 206);
    c.lineTo(254, baseY - 172);
    c.stroke();
    textAt(ctx, 'AMMO', 232, baseY - 190, 9.4, 'rgba(240,230,200,0.8)', { spacing: 1.6 });
    wetLine(ctx, [[212, baseY - 204], [252, baseY - 204]], 'rgba(255,242,214,0.46)', 2, 0.6);
    noiseOver(ctx, 204, baseY - 212, 56, 46, { seed: 135, alpha: 0.34, scale: 1, cells: 5 });
  });
  strokeTrace(ctx, (c) => traceRound(c, 206, baseY - 210, 52, 42, 4), 'rgba(8,7,5,0.92)', 2.8, 1);

  // ---- cab: windows, roll bar, beacon ----
  // roll bar
  drawBranch(ctx, [[210, baseY - 198], [206, baseY - 244], [232, baseY - 256], [272, baseY - 246]], 9, 8, { base: '#3d4a47', dark: '#0c1110', hi: '#c2cec6', bark: 0.24, seed: 5, moss: 0 });
  // cab side windows (dark wet glass with reflections)
  const winPts: Pt[] = [[228, baseY - 200], [236, baseY - 236], [288, baseY - 240], [294, baseY - 202]];
  fillPath(ctx, (c) => traceSmooth(c, winPts, true, 0.2), lin(ctx, 228, baseY - 240, 294, baseY - 200, [[0, '#9fb4b8'], [0.28, '#4a646c'], [0.62, '#1e3036'], [1, '#0a1417']]));
  clipTo(ctx, (c) => traceSmooth(c, winPts, true, 0.2), (c) => {
    // reflected sky/light
    fillPath(ctx, (p) => traceSmooth(p, [[238, baseY - 236], [262, baseY - 238], [250, baseY - 208], [234, baseY - 206]], true, 0.3), 'rgba(226,240,240,0.42)');
    fillPath(ctx, (p) => traceSmooth(p, [[270, baseY - 238], [286, baseY - 238], [280, baseY - 214], [266, baseY - 212]], true, 0.3), 'rgba(255,196,110,0.38)');
    // wet streaks
    for (let i = 0; i < 6; i += 1) {
      const r = rng(140 + i);
      const x = 232 + r() * 58;
      c.strokeStyle = 'rgba(236,248,244,0.32)';
      c.lineWidth = 1.4 + r() * 1.6;
      c.beginPath();
      c.moveTo(x, baseY - 236);
      c.lineTo(x - 3, baseY - 206);
      c.stroke();
    }
  });
  strokeTrace(ctx, (c) => traceSmooth(c, winPts, true, 0.2), 'rgba(8,10,9,0.94)', 4, 1);
  // front windshield (narrow, at the right of the cab)
  fillPath(ctx, (c) => traceSmooth(c, [[298, baseY - 202], [306, baseY - 236], [338, baseY - 234], [352, baseY - 198]], true, 0.2), lin(ctx, 298, baseY - 238, 352, baseY - 198, [[0, '#a8bcc0'], [0.35, '#4a646c'], [0.74, '#1e3036'], [1, '#0a1417']]));
  clipTo(ctx, (c) => traceSmooth(c, [[298, baseY - 202], [306, baseY - 236], [338, baseY - 234], [352, baseY - 198]], true, 0.2), (c) => {
    fillPath(ctx, (p) => traceSmooth(p, [[306, baseY - 236], [322, baseY - 236], [316, baseY - 204], [300, baseY - 202]], true, 0.3), 'rgba(232,244,244,0.4)');
    for (let i = 0; i < 5; i += 1) {
      const r = rng(150 + i);
      const x = 304 + r() * 40;
      c.strokeStyle = 'rgba(236,248,244,0.34)';
      c.lineWidth = 1.4 + r() * 1.4;
      c.beginPath();
      c.moveTo(x, baseY - 234);
      c.lineTo(x - 2, baseY - 200);
      c.stroke();
    }
  });
  strokeTrace(ctx, (c) => traceSmooth(c, [[298, baseY - 202], [306, baseY - 236], [338, baseY - 234], [352, baseY - 198]], true, 0.2), 'rgba(8,10,9,0.94)', 3.8, 1);
  // side mirror
  fillPath(ctx, (c) => traceRound(c, 352, baseY - 190, 18, 12, 4), lin(ctx, 0, baseY - 190, 0, baseY - 178, [[0, '#8a9a94'], [0.5, '#3d4a47'], [1, '#0c1110']]));
  strokeTrace(ctx, (c) => traceRound(c, 352, baseY - 190, 18, 12, 4), 'rgba(8,10,9,0.9)', 2.2, 1);

  // hood, grille, headlights, bumper
  fillPath(ctx, (c) => traceSmooth(c, [[372, baseY - 178], [420, baseY - 170], [458, baseY - 156], [468, baseY - 132], [462, baseY - 112], [410, baseY - 108], [366, baseY - 112]], true, 0.3), lin(ctx, 370, baseY - 180, 464, baseY - 108, [[0, '#c2b482'], [0.3, '#8a7f52'], [0.68, '#5a5332'], [1, '#262212']]));
  strokeTrace(ctx, (c) => traceSmooth(c, [[372, baseY - 178], [420, baseY - 170], [458, baseY - 156], [468, baseY - 132], [462, baseY - 112], [410, baseY - 108], [366, baseY - 112]], true, 0.3), 'rgba(8,8,6,0.9)', 3.2, 1);
  wetLine(ctx, [[388, baseY - 170], [432, baseY - 160], [458, baseY - 144]], 'rgba(246,248,232,0.6)', 3, 0.66);
  // grille
  fillPath(ctx, (c) => traceRound(c, 452, baseY - 128, 18, 40, 4), lin(ctx, 452, 0, 470, 0, [[0, '#1a201f'], [0.5, '#0a0e0d'], [1, '#1a201f']]));
  for (let i = 0; i < 5; i += 1) {
    ctx.fillStyle = 'rgba(140,154,148,0.7)';
    ctx.fillRect(453, baseY - 124 + i * 7, 16, 3);
  }
  // headlight (dim warm)
  fillPath(ctx, (c) => traceEllipse(c, 462, baseY - 98, 10, 12), rad(ctx, 460, baseY - 100, 1, 13, [[0, '#fffbe8'], [0.45, C.amber], [0.85, '#c97a2a'], [1, '#4a2a10']]));
  glow(ctx, 462, baseY - 98, 42, C.sodium, 0.62);
  // tail light (red)
  fillPath(ctx, (c) => traceRound(c, 66, baseY - 122, 10, 24, 4), rad(ctx, 70, baseY - 112, 1, 16, [[0, '#ffe0d0'], [0.45, C.redHot], [0.85, C.red], [1, '#4a0c08']]));
  glow(ctx, 70, baseY - 110, 32, C.red, 0.64);
  // bumpers
  fillPath(ctx, (c) => traceRound(c, 438, baseY - 78, 42, 16, 5), lin(ctx, 0, baseY - 78, 0, baseY - 62, [[0, '#c4d0ca'], [0.35, '#6d7c78'], [0.72, '#2c3735'], [1, '#0c1110']]));
  strokeTrace(ctx, (c) => traceRound(c, 438, baseY - 78, 42, 16, 5), 'rgba(6,9,8,0.92)', 2.6, 1);
  fillPath(ctx, (c) => traceRound(c, 54, baseY - 76, 36, 16, 5), lin(ctx, 0, baseY - 76, 0, baseY - 60, [[0, '#c4d0ca'], [0.35, '#6d7c78'], [0.72, '#2c3735'], [1, '#0c1110']]));
  strokeTrace(ctx, (c) => traceRound(c, 54, baseY - 76, 36, 16, 5), 'rgba(6,9,8,0.92)', 2.6, 1);
  // amber roof beacon
  fillPath(ctx, (c) => traceRound(c, 270, baseY - 264, 34, 18, 6), lin(ctx, 0, baseY - 264, 0, baseY - 246, [[0, '#e0b83c'], [0.45, '#b8882a'], [1, '#5a3e10']]));
  fillPath(ctx, (c) => traceRound(c, 276, baseY - 268, 22, 12, 5), rad(ctx, 282, baseY - 266, 1, 16, [[0, '#fffbe8'], [0.4, C.amber], [0.8, '#e08a30'], [1, '#7a3a14']]));
  glow(ctx, 287, baseY - 264, 44, C.sodium, 0.78);
  // antenna
  drawBranch(ctx, [[252, baseY - 232], [246, baseY - 272], [238, baseY - 292]], 4, 2.4, { base: '#3d4a47', dark: '#0c1110', hi: '#c2cec6', bark: 0.2, seed: 7, moss: 0 });
  // mud on wheels & splashes
  speckle(ctx, 60, baseY - 26, 400, 30, 26, 161, ['#3a3022', '#2a2318', '#5a4a30'], 1.4, 5, 0.6);
  // grass
  for (let i = 0; i < 4; i += 1) {
    const r = rng(170 + i);
    leaf(ctx, 46 + i * 8, baseY - 2 - r() * 6, 40 + r() * 18, 12, -2.0 + i * 0.16, 7, TONES_FERN[2 + (i % 2)], { alpha: 0.95 });
  }
  grassBlades(ctx, 68, baseY + 6, 30, 9, 34, 171, [C.leafDark, C.leafMid, C.leaf], { lw: 2.2 });
  grassBlades(ctx, 478, baseY + 6, 30, 9, 32, 173, [C.leafDark, C.leafMid, C.leafLit], { lw: 2.2 });
  finishSprite(ctx, w, h, 217, 0.16);
});

/** Standing steel drum helper (used by fuel & explosive barrels). */
function drawDrum(
  ctx: C2D,
  cx: number,
  baseY: number,
  wd: number,
  ht: number,
  col: string,
  colHi: string,
  seed: number,
  opts: { hazard?: boolean; label?: string; sub?: string; icon?: 'flame' | 'explosion' } = {},
): void {
  const x = cx - wd / 2;
  const y = baseY - ht;
  contactShadow(ctx, cx, baseY - 4, wd * 0.72, 14, 0.62);
  // spilled stain
  fillPath(ctx, (c) => traceBlob(c, cx + 6, baseY - 4, wd * 0.78, 13, seed, 0.16, 12), 'rgba(14,14,10,0.6)');
  // body
  fillPath(ctx, (c) => traceRound(c, x, y, wd, ht - 6, 10), lin(ctx, x, 0, x + wd, 0, [[0, darken(col, 0.68)], [0.16, darken(col, 0.28)], [0.36, col], [0.5, colHi], [0.64, col], [0.84, darken(col, 0.4)], [1, darken(col, 0.72)]]));
  clipTo(ctx, (c) => traceRound(c, x, y, wd, ht - 6, 10), (c) => {
    // ribs
    for (const ry of [y + ht * 0.28, y + ht * 0.62, y + ht * 0.86]) {
      c.strokeStyle = 'rgba(6,9,8,0.7)';
      c.lineWidth = 4;
      c.beginPath();
      c.ellipse(cx, ry, wd / 2 - 2, 6.5, 0, 0.06, Math.PI - 0.06);
      c.stroke();
      c.strokeStyle = 'rgba(246,240,220,0.28)';
      c.lineWidth = 2;
      c.beginPath();
      c.ellipse(cx, ry - 2.6, wd / 2 - 4, 5.6, 0, 0.06, Math.PI - 0.06);
      c.stroke();
    }
    if (opts.hazard) {
      hazardStripes(c, x, y + ht * 0.1, wd, 12, 10);
      hazardStripes(c, x, baseY - 24, wd, 12, 10);
      ctx.fillStyle = 'rgba(8,8,6,0.6)';
      ctx.fillRect(x, y + ht * 0.1 + 12, wd, 2);
      ctx.fillRect(x, baseY - 26, wd, 2);
    }
    // label plate
    if (opts.label) {
      const lw = wd * 0.66;
      const lh = ht * 0.34;
      const lx = cx - lw / 2;
      const ly = y + ht * 0.36;
      fillPath(ctx, (p) => traceRound(p, lx, ly, lw, lh, 4), lin(ctx, 0, ly, 0, ly + lh, [[0, '#f2ecd8'], [0.6, '#d4ccb0'], [1, '#9a9174']]));
      c.strokeStyle = 'rgba(10,10,8,0.86)';
      c.lineWidth = 3;
      c.strokeRect(lx + 2, ly + 2, lw - 4, lh - 4);
      if (opts.icon === 'explosion') {
        fillPath(ctx, (p) => tracePoly(p, [[cx, ly + 6], [cx + 17, ly + 24], [cx - 17, ly + 24]]), '#e0b83c');
        c.strokeStyle = 'rgba(10,10,8,0.9)';
        c.lineWidth = 2.4;
        c.stroke();
        fillPath(ctx, (p) => tracePoly(p, [[cx + 1, ly + 11], [cx + 5, ly + 18], [cx + 2, ly + 18], [cx + 5, ly + 22], [cx - 4, ly + 16], [cx, ly + 16]]), '#14150f');
      }
      textAt(ctx, opts.label, cx, ly + lh * 0.68, lh * 0.3, '#231f14', { font: F_EN_SANS, weight: 800, spacing: 1 });
      if (opts.sub) textAt(ctx, opts.sub, cx, ly + lh * 0.9, lh * 0.22, '#3a3424', { font: F_CN_SERIF, weight: 800 });
      // rivets on plate
      rivets(ctx, [[lx + 6, ly + 6], [lx + lw - 6, ly + 6], [lx + 6, ly + lh - 6], [lx + lw - 6, ly + lh - 6]], 2.2);
    }
    // dents & rust
    softEllipse(ctx, x + wd * 0.24, y + ht * 0.44, wd * 0.2, ht * 0.12, '#0a0d0c', 0.4);
    softEllipse(ctx, x + wd * 0.68, y + ht * 0.7, wd * 0.24, ht * 0.14, '#0a0d0c', 0.34);
    rustPatch(c, x + wd * 0.78, baseY - 36, wd * 0.24, 22, seed, 0.85);
    rustPatch(c, x + wd * 0.16, y + 20, wd * 0.2, 14, seed + 1, 0.65);
    softEllipse(ctx, x + wd * 0.24, y + ht * 0.24, wd * 0.18, ht * 0.2, '#fff3d6', 0.2);
    wetLine(ctx, [[x + wd * 0.24, y + 14], [x + wd * 0.24, y + ht - 18]], 'rgba(248,248,234,0.56)', 3, 0.62);
    noiseOver(ctx, x, y, wd, ht, { seed: seed + 2, alpha: 0.38, scale: 1.15, cells: 5 });
  });
  // top rim & lid
  fillPath(ctx, (c) => traceEllipse(c, cx, y + 4, wd / 2, 10), lin(ctx, 0, y - 6, 0, y + 14, [[0, colHi], [0.35, col], [0.72, darken(col, 0.45)], [1, darken(col, 0.7)]]));
  strokeTrace(ctx, (c) => traceEllipse(c, cx, y + 4, wd / 2, 10), 'rgba(6,9,8,0.94)', 3.2, 1);
  fillPath(ctx, (c) => traceEllipse(c, cx, y + 2, wd * 0.36, 6.6), lin(ctx, 0, y - 4, 0, y + 8, [[0, darken(col, 0.3)], [0.5, col], [1, darken(col, 0.55)]]));
  strokeTrace(ctx, (c) => traceEllipse(c, cx, y + 2, wd * 0.36, 6.6), 'rgba(6,9,8,0.72)', 2, 1);
  // bung cap
  fillPath(ctx, (c) => traceEllipse(c, cx + wd * 0.2, y + 2, 8, 5), lin(ctx, 0, y - 3, 0, y + 7, [[0, '#c4d0ca'], [0.5, '#5c6b67'], [1, '#1a2221']]));
  strokeTrace(ctx, (c) => traceEllipse(c, cx + wd * 0.2, y + 2, 8, 5), 'rgba(6,9,8,0.9)', 2, 1);
  // wet rim highlight
  wetLine(ctx, [[x + wd * 0.14, y + 4], [x + wd * 0.4, y - 2], [x + wd * 0.62, y + 2]], 'rgba(255,250,232,0.68)', 2.6, 0.7);
  // base ring
  fillPath(ctx, (c) => traceEllipse(c, cx, baseY - 8, wd * 0.48, 9), lin(ctx, 0, baseY - 17, 0, baseY + 1, [[0, darken(col, 0.55)], [0.5, darken(col, 0.74)], [1, '#080b0a']]));
  // grass
  grassBlades(ctx, x + 4, baseY + 2, 18, 5, 22, seed + 5, [C.leafDark, C.leafMid, C.leaf], { lw: 2 });
  grassBlades(ctx, x + wd - 4, baseY + 2, 18, 5, 20, seed + 6, [C.leafDark, C.leafMid, C.leaf], { lw: 2 });
  finishSprite(ctx, wd + 20, ht + 26, seed + 90, 0.15);
}

prop('fuel_drum', 176, 218, (ctx, w, h) => {
  drawDrum(ctx, w / 2, h * 0.92, 92, 140, '#4e6a3a', '#b2c47e', 301, { label: 'FUEL', sub: '易燃', icon: 'flame' });
});

prop('explosive_barrel', 176, 214, (ctx, w, h) => {
  drawDrum(ctx, w / 2, h * 0.92, 92, 136, '#b83a24', '#ff9a6a', 302, { hazard: true, label: 'DANGER', sub: '易爆', icon: 'explosion' });
  // warning beacon glow on top
  const gx = w / 2 + 30;
  const gy = h * 0.92 - 146;
  fillPath(ctx, (c) => traceEllipse(c, gx, gy, 6, 6), rad(ctx, gx - 1.6, gy - 1.6, 0.4, 8, [[0, '#fffbe8'], [0.45, C.amber], [0.85, '#c96a20'], [1, '#4a240c']]));
  glow(ctx, gx, gy, 26, C.sodium, 0.68);
});

prop('supply_crate', 210, 186, (ctx, w, h) => {
  const baseY = h * 0.92;
  contactShadow(ctx, w * 0.5, baseY - 6, 86, 15, 0.62);
  // ground shadow / mud
  fillPath(ctx, (c) => traceBlob(c, w * 0.5, baseY - 4, 96, 14, 5, 0.14, 12), 'rgba(14,14,10,0.6)');
  // crate body (3/4 view: front + lid)
  const x = 28;
  const y = 62;
  const cw = 154;
  const ch = 92;
  // front face
  fillPath(ctx, (c) => traceRound(c, x, y + 18, cw, ch, 6), lin(ctx, x, y + 18, x + cw, y + ch + 18, [[0, '#9a8a5c'], [0.28, '#74683e'], [0.62, '#4e4528'], [0.88, '#2c2716'], [1, '#14120b']]));
  clipTo(ctx, (c) => traceRound(c, x, y + 18, cw, ch, 6), (c) => {
    // planks
    for (let i = 1; i < 4; i += 1) {
      c.strokeStyle = 'rgba(10,8,5,0.68)';
      c.lineWidth = 2.6;
      c.beginPath();
      c.moveTo(x, y + 18 + (ch * i) / 4);
      c.lineTo(x + cw, y + 18 + (ch * i) / 4);
      c.stroke();
      c.strokeStyle = 'rgba(244,228,184,0.24)';
      c.lineWidth = 1.6;
      c.beginPath();
      c.moveTo(x, y + 18 + (ch * i) / 4 + 3);
      c.lineTo(x + cw, y + 18 + (ch * i) / 4 + 3);
      c.stroke();
    }
    // corner uprights & diagonal braces
    ctx.fillStyle = 'rgba(60,50,28,0.72)';
    ctx.fillRect(x + 4, y + 22, 14, ch - 8);
    ctx.fillRect(x + cw - 18, y + 22, 14, ch - 8);
    c.strokeStyle = 'rgba(60,50,28,0.72)';
    c.lineWidth = 9;
    c.beginPath();
    c.moveTo(x + 18, y + 24);
    c.lineTo(x + cw - 18, y + ch + 8);
    c.stroke();
    c.strokeStyle = 'rgba(10,8,5,0.7)';
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(x + 18, y + 26);
    c.lineTo(x + cw - 18, y + ch + 10);
    c.stroke();
    // stencil
    textAt(ctx, 'NUBLAR', x + cw / 2, y + 50, 21, 'rgba(244,236,210,0.86)', { spacing: 3.4 });
    textAt(ctx, 'FIELD SUPPLY · 补给箱', x + cw / 2, y + 70, 9.4, 'rgba(244,236,210,0.72)', { font: F_CN_SANS, spacing: 1, weight: 700 });
    // handling marks
    textAt(ctx, '↑↑', x + 24, y + 88, 13, 'rgba(244,236,210,0.56)', { font: F_EN_SANS, spacing: 2 });
    textAt(ctx, 'NO. 07', x + cw - 26, y + 90, 8.4, 'rgba(244,236,210,0.5)', { spacing: 1.2, font: F_EN_SANS });
    rustPatch(c, x + cw - 16, y + ch + 2, 14, 12, 41, 0.55);
    noiseOver(ctx, x, y + 16, cw, ch + 4, { seed: 42, alpha: 0.38, scale: 1.2, cells: 5 });
    wetLine(ctx, [[x + 10, y + 26], [x + cw - 20, y + 26]], 'rgba(255,244,214,0.42)', 2.4, 0.58);
  });
  strokeTrace(ctx, (c) => traceRound(c, x, y + 18, cw, ch, 6), 'rgba(8,7,5,0.94)', 3.6, 1);
  // lid (top face)
  fillPath(ctx, (c) => tracePoly(c, [[x, y + 18], [x + 22, y - 4], [x + cw + 12, y - 4], [x + cw, y + 18]], true), lin(ctx, x, y - 6, x + cw, y + 20, [[0, '#c9b684'], [0.32, '#a08e5c'], [0.68, '#6a5c38'], [1, '#3a3220']]));
  clipTo(ctx, (c) => tracePoly(c, [[x, y + 18], [x + 22, y - 4], [x + cw + 12, y - 4], [x + cw, y + 18]], true), (c) => {
    for (let i = 1; i < 4; i += 1) {
      c.strokeStyle = 'rgba(10,8,5,0.6)';
      c.lineWidth = 2.2;
      c.beginPath();
      c.moveTo(x + 22 - i * 5, y - 4 + (i * 22) / 4);
      c.lineTo(x + cw + 12 - i * 3, y - 4 + (i * 22) / 4);
      c.stroke();
    }
    wetLine(ctx, [[x + 24, y + 2], [x + 80, y - 1], [x + cw + 4, y + 2]], 'rgba(255,246,220,0.6)', 2.8, 0.66);
    noiseOver(ctx, x, y - 8, cw + 16, 30, { seed: 43, alpha: 0.34, scale: 1.1, cells: 5 });
  });
  strokeTrace(ctx, (c) => tracePoly(c, [[x, y + 18], [x + 22, y - 4], [x + cw + 12, y - 4], [x + cw, y + 18]], true), 'rgba(8,7,5,0.94)', 3.4, 1);
  // straps & latches
  for (const sx of [x + 44, x + cw - 48]) {
    fillPath(ctx, (c) => traceRound(c, sx, y - 4, 14, 124, 4), lin(ctx, sx, 0, sx + 14, 0, [[0, '#1e2624'], [0.35, '#4a5a57'], [0.55, '#8a9a94'], [0.8, '#2c3735'], [1, '#0c1110']]));
    strokeTrace(ctx, (c) => traceRound(c, sx, y - 4, 14, 124, 4), 'rgba(6,9,8,0.92)', 2.4, 1);
    fillPath(ctx, (c) => traceRound(c, sx - 4, y + 46, 22, 26, 5), lin(ctx, sx - 4, 0, sx + 18, 0, [[0, '#d9b040'], [0.4, '#a37a28'], [0.78, '#5a3e10'], [1, '#2a1c08']]));
    strokeTrace(ctx, (c) => traceRound(c, sx - 4, y + 46, 22, 26, 5), 'rgba(6,9,8,0.92)', 2.4, 1);
    rivets(ctx, [[sx + 7, y + 52], [sx + 7, y + 66]], 2.6);
  }
  // side handles (rope)
  drawRope(ctx, [[x - 8, y + 50], [x - 18, y + 62], [x - 8, y + 76]], 4.6, 4, '#8a7a52', { hi: '#e2d2a2', dark: '#2a2212', twist: true, seed: 51 });
  drawRope(ctx, [[x + cw + 6, y + 44], [x + cw + 16, y + 58], [x + cw + 6, y + 72]], 4.6, 4, '#8a7a52', { hi: '#e2d2a2', dark: '#2a2212', twist: true, seed: 52 });
  // mud & grass
  softEllipse(ctx, x + 34, baseY - 8, 28, 8, '#3a3022', 0.6);
  grassBlades(ctx, x + 2, baseY + 2, 20, 6, 24, 44, [C.leafDark, C.leafMid, C.leaf], { lw: 2 });
  grassBlades(ctx, x + cw - 4, baseY + 2, 22, 6, 22, 46, [C.leafDark, C.leafMid, C.leafLit], { lw: 2 });
  finishSprite(ctx, w, h, 221, 0.16);
});

prop('ammo_box', 160, 132, (ctx, w, h) => {
  const baseY = h * 0.92;
  contactShadow(ctx, w * 0.5, baseY - 4, 60, 11, 0.6);
  // can body (olive drab) with lid & handle
  fillPath(ctx, (c) => traceRound(c, 22, 52, 116, 62, 6), lin(ctx, 22, 52, 138, 114, [[0, '#8a9a56'], [0.22, '#657340'], [0.5, '#46522c'], [0.78, '#2a321c'], [1, '#12160c']]));
  clipTo(ctx, (c) => traceRound(c, 22, 52, 116, 62, 6), (c) => {
    // ribs
    for (const rx of [36, 118]) {
      ctx.fillStyle = 'rgba(8,10,6,0.5)';
      ctx.fillRect(rx, 54, 4, 58);
      ctx.fillStyle = 'rgba(236,244,200,0.24)';
      ctx.fillRect(rx + 4, 54, 2.4, 58);
    }
    // yellow stencil
    textAt(ctx, 'AMMO', 82, 78, 23, 'rgba(244,224,140,0.94)', { spacing: 3.4, stroke: 'rgba(20,20,10,0.55)', lw: 2 });
    textAt(ctx, '5.56 · 弹药', 82, 98, 8.8, 'rgba(244,224,140,0.82)', { font: F_CN_SANS, weight: 700, spacing: 1 });
    // wear & wet
    rustPatch(c, 122, 100, 12, 10, 31, 0.5);
    noiseOver(ctx, 20, 50, 120, 66, { seed: 32, alpha: 0.36, scale: 1.1, cells: 5 });
    wetLine(ctx, [[30, 58], [130, 58]], 'rgba(250,248,224,0.54)', 2.6, 0.62);
  });
  strokeTrace(ctx, (c) => traceRound(c, 22, 52, 116, 62, 6), 'rgba(6,8,5,0.94)', 3.4, 1);
  // lid
  fillPath(ctx, (c) => traceSmooth(c, [[20, 52], [26, 36], [44, 28], [120, 28], [136, 36], [140, 52]], true, 0.24), lin(ctx, 20, 28, 140, 54, [[0, '#c2ce84'], [0.28, '#98a45c'], [0.62, '#65733c'], [1, '#2e361c']]));
  clipTo(ctx, (c) => traceSmooth(c, [[20, 52], [26, 36], [44, 28], [120, 28], [136, 36], [140, 52]], true, 0.24), (c) => {
    wetLine(ctx, [[34, 40], [84, 31], [128, 36]], 'rgba(252,250,226,0.62)', 3, 0.68);
    softEllipse(ctx, 46, 36, 20, 8, '#fff6d2', 0.26);
    noiseOver(ctx, 18, 26, 126, 30, { seed: 33, alpha: 0.3, scale: 1, cells: 5 });
  });
  strokeTrace(ctx, (c) => traceSmooth(c, [[20, 52], [26, 36], [44, 28], [120, 28], [136, 36], [140, 52]], true, 0.24), 'rgba(6,8,5,0.94)', 3.2, 1);
  // front latches
  for (const lx of [44, 104]) {
    fillPath(ctx, (c) => traceRound(c, lx, 78, 16, 26, 4), lin(ctx, lx, 0, lx + 16, 0, [[0, '#d9d4bc'], [0.4, '#9a957a'], [0.78, '#4a4634'], [1, '#1c1a10']]));
    strokeTrace(ctx, (c) => traceRound(c, lx, 78, 16, 26, 4), 'rgba(6,8,5,0.92)', 2.2, 1);
    rivets(ctx, [[lx + 8, 84], [lx + 8, 98]], 2);
  }
  // folding handle on top
  drawRope(ctx, [[58, 32], [72, 16], [94, 16], [104, 32]], 5.4, 5, '#3d4a47', { hi: '#cfdad4', dark: '#0e1413', twist: false, seed: 41 });
  fillPath(ctx, (c) => traceRound(c, 68, 12, 30, 10, 4), lin(ctx, 0, 12, 0, 22, [[0, '#9aa9a3'], [0.5, '#4a5a57'], [1, '#141b1a']]));
  // red band & warning mark
  fillPath(ctx, (c) => traceRound(c, 26, 64, 26, 12, 3), lin(ctx, 0, 64, 0, 76, [[0, '#e0603a'], [0.5, '#b83a24'], [1, '#5a1a10']]));
  strokeTrace(ctx, (c) => traceRound(c, 26, 64, 26, 12, 3), 'rgba(8,7,5,0.9)', 1.8, 1);
  // mud at the base & grass
  softEllipse(ctx, 80, baseY - 6, 50, 7, '#3a3022', 0.5);
  grassBlades(ctx, 26, baseY + 2, 18, 5, 20, 43, [C.leafDark, C.leafMid, C.leaf], { lw: 1.8 });
  grassBlades(ctx, 134, baseY + 2, 18, 5, 18, 45, [C.leafDark, C.leafMid, C.leafLit], { lw: 1.8 });
  finishSprite(ctx, w, h, 222, 0.15);
});

prop('medkit_box', 162, 136, (ctx, w, h) => {
  const baseY = h * 0.92;
  contactShadow(ctx, w * 0.5, baseY - 4, 60, 11, 0.6);
  // soft white glow to read as pick-up
  glow(ctx, 81, 78, 66, '#e8f6ea', 0.3);
  // body: off-white/cream hard case
  fillPath(ctx, (c) => traceRound(c, 24, 56, 114, 60, 8), lin(ctx, 24, 56, 138, 116, [[0, '#f4efe0'], [0.3, '#d9d2ba'], [0.62, '#a8a088'], [0.86, '#6e6852'], [1, '#3a3628']]));
  clipTo(ctx, (c) => traceRound(c, 24, 56, 114, 60, 8), (c) => {
    // subtle ribs
    for (const rx of [38, 124]) {
      ctx.fillStyle = 'rgba(80,74,54,0.34)';
      ctx.fillRect(rx, 58, 4, 56);
      ctx.fillStyle = 'rgba(255,252,240,0.5)';
      ctx.fillRect(rx + 4, 58, 2.4, 56);
    }
    // red cross emblem on a white roundel
    fillPath(ctx, (p) => traceEllipse(p, 81, 80, 22, 20), lin(ctx, 0, 60, 0, 100, [[0, '#ffffff'], [0.6, '#e8e0c8'], [1, '#b8b098']]));
    c.strokeStyle = 'rgba(40,34,22,0.7)';
    c.lineWidth = 2.4;
    c.beginPath();
    c.ellipse(81, 80, 22, 20, 0, 0, Math.PI * 2);
    c.stroke();
    fillPath(ctx, (p) => traceRound(p, 75, 66, 12, 28, 2), lin(ctx, 0, 66, 0, 94, [[0, '#ff6a4a'], [0.5, '#d93624'], [1, '#8a1e12']]));
    fillPath(ctx, (p) => traceRound(p, 67, 74, 28, 12, 2), lin(ctx, 0, 74, 0, 86, [[0, '#ff6a4a'], [0.5, '#d93624'], [1, '#8a1e12']]));
    ctx.fillStyle = 'rgba(255,230,214,0.55)';
    ctx.fillRect(77, 68, 2.6, 24);
    ctx.fillRect(69, 76, 24, 2.6);
    // label
    textAt(ctx, 'MEDKIT', 81, 103, 9.4, 'rgba(40,36,26,0.86)', { spacing: 2.6, font: F_EN_SANS, weight: 800 });
    textAt(ctx, '急救', 120, 70, 12, 'rgba(170,36,24,0.88)', { font: F_CN_SERIF, weight: 800 });
    // scuffs & wet
    rustPatch(c, 128, 104, 10, 8, 31, 0.22);
    noiseOver(ctx, 22, 54, 118, 64, { seed: 32, alpha: 0.3, scale: 1.1, cells: 5 });
    wetLine(ctx, [[32, 62], [130, 62]], 'rgba(255,255,246,0.72)', 2.6, 0.66);
  });
  strokeTrace(ctx, (c) => traceRound(c, 24, 56, 114, 60, 8), 'rgba(10,9,7,0.92)', 3.4, 1);
  // lid
  fillPath(ctx, (c) => traceSmooth(c, [[22, 56], [28, 38], [46, 30], [118, 30], [134, 38], [140, 56]], true, 0.24), lin(ctx, 22, 30, 140, 58, [[0, '#fffdf2'], [0.32, '#efe8d2'], [0.68, '#b8b096'], [1, '#6e6852']]));
  clipTo(ctx, (c) => traceSmooth(c, [[22, 56], [28, 38], [46, 30], [118, 30], [134, 38], [140, 56]], true, 0.24), (c) => {
    wetLine(ctx, [[34, 42], [84, 33], [126, 38]], 'rgba(255,255,250,0.8)', 3, 0.7);
    softEllipse(ctx, 48, 38, 20, 8, '#fffbe8', 0.34);
    noiseOver(ctx, 20, 28, 126, 32, { seed: 33, alpha: 0.26, scale: 1, cells: 5 });
  });
  strokeTrace(ctx, (c) => traceSmooth(c, [[22, 56], [28, 38], [46, 30], [118, 30], [134, 38], [140, 56]], true, 0.24), 'rgba(10,9,7,0.92)', 3.2, 1);
  // latches & handle
  for (const lx of [46, 102]) {
    fillPath(ctx, (c) => traceRound(c, lx, 82, 16, 24, 4), lin(ctx, lx, 0, lx + 16, 0, [[0, '#f4f0e0'], [0.4, '#b8b29a'], [0.78, '#5c5846'], [1, '#26241a']]));
    strokeTrace(ctx, (c) => traceRound(c, lx, 82, 16, 24, 4), 'rgba(8,7,5,0.9)', 2.2, 1);
    rivets(ctx, [[lx + 8, 88], [lx + 8, 100]], 2.2);
  }
  drawRope(ctx, [[58, 34], [72, 18], [94, 18], [104, 34]], 5.4, 5, '#3d4a47', { hi: '#cfdad4', dark: '#0e1413', twist: false, seed: 41 });
  fillPath(ctx, (c) => traceRound(c, 68, 14, 30, 10, 4), lin(ctx, 0, 14, 0, 24, [[0, '#c4d0ca'], [0.5, '#6d7c78'], [1, '#2a3331']]));
  softEllipse(ctx, 81, baseY - 5, 46, 6, '#3a3022', 0.42);
  grassBlades(ctx, 30, baseY + 2, 16, 5, 18, 47, [C.leafDark, C.leafMid, C.leaf], { lw: 1.8 });
  grassBlades(ctx, 130, baseY + 2, 16, 5, 16, 49, [C.leafDark, C.leafMid, C.leafLit], { lw: 1.8 });
  finishSprite(ctx, w, h, 223, 0.14);
});

prop('weapon_case', 220, 152, (ctx, w, h) => {
  const baseY = h * 0.92;
  contactShadow(ctx, w * 0.5, baseY - 4, 88, 13, 0.62);
  // long black hard case (3/4: top + front)
  fillPath(ctx, (c) => traceRound(c, 20, 58, 180, 58, 8), lin(ctx, 20, 58, 200, 116, [[0, '#4a5450'], [0.25, '#2a3331'], [0.6, '#181f1e'], [0.86, '#0b100f'], [1, '#050807']]));
  clipTo(ctx, (c) => traceRound(c, 20, 58, 180, 58, 8), (c) => {
    // ribs
    for (let i = 0; i < 5; i += 1) {
      const rx = 38 + i * 34;
      ctx.fillStyle = 'rgba(200,214,206,0.16)';
      ctx.fillRect(rx, 60, 6, 54);
      ctx.fillStyle = 'rgba(2,4,4,0.6)';
      ctx.fillRect(rx + 6, 60, 6, 54);
    }
    // stencil
    textAt(ctx, 'WEAPONS', 110, 84, 16, 'rgba(240,230,200,0.76)', { spacing: 3, font: F_EN_SANS, weight: 800 });
    textAt(ctx, 'NUBLAR SECURITY', 110, 100, 7.6, 'rgba(240,230,200,0.56)', { spacing: 1.8, font: F_EN_SANS });
    rustPatch(c, 184, 104, 10, 8, 31, 0.45);
    noiseOver(ctx, 18, 56, 184, 62, { seed: 32, alpha: 0.34, scale: 1.1, cells: 5 });
    wetLine(ctx, [[30, 64], [180, 64]], 'rgba(240,248,242,0.44)', 2.8, 0.6);
  });
  strokeTrace(ctx, (c) => traceRound(c, 20, 58, 180, 58, 8), 'rgba(4,6,6,0.96)', 3.6, 1);
  // lid (top face)
  fillPath(ctx, (c) => traceSmooth(c, [[18, 58], [34, 38], [58, 30], [184, 30], [202, 40], [204, 58], [196, 62], [24, 62]], true, 0.16), lin(ctx, 18, 28, 204, 64, [[0, '#6d7c78'], [0.24, '#454f4c'], [0.55, '#262e2d'], [0.82, '#111716'], [1, '#070a0a']]));
  clipTo(ctx, (c) => traceSmooth(c, [[18, 58], [34, 38], [58, 30], [184, 30], [202, 40], [204, 58], [196, 62], [24, 62]], true, 0.16), (c) => {
    // raised ribs
    for (let i = 0; i < 4; i += 1) {
      const rx = 46 + i * 36;
      ctx.fillStyle = 'rgba(196,210,204,0.16)';
      ctx.fillRect(rx, 32, 8, 28);
      ctx.fillStyle = 'rgba(2,4,4,0.55)';
      ctx.fillRect(rx + 8, 32, 6, 28);
    }
    wetLine(ctx, [[36, 50], [92, 36], [168, 34]], 'rgba(244,250,246,0.58)', 3, 0.66);
    softEllipse(ctx, 60, 42, 30, 10, '#fffbe8', 0.24);
    noiseOver(ctx, 16, 28, 190, 36, { seed: 33, alpha: 0.3, scale: 1, cells: 5 });
  });
  strokeTrace(ctx, (c) => traceSmooth(c, [[18, 58], [34, 38], [58, 30], [184, 30], [202, 40], [204, 58], [196, 62], [24, 62]], true, 0.16), 'rgba(4,6,6,0.96)', 3.4, 1);
  // latches & carry handle
  for (const lx of [56, 146]) {
    fillPath(ctx, (c) => traceRound(c, lx, 72, 20, 28, 5), lin(ctx, lx, 0, lx + 20, 0, [[0, '#9aa9a3'], [0.35, '#4a5a57'], [0.74, '#232d2b'], [1, '#0c1110']]));
    strokeTrace(ctx, (c) => traceRound(c, lx, 72, 20, 28, 5), 'rgba(4,6,6,0.94)', 2.4, 1);
    rivets(ctx, [[lx + 10, 78], [lx + 10, 94]], 2.4);
    fillPath(ctx, (c) => traceRound(c, lx + 4, 84, 12, 8, 2), '#d9b040');
  }
  drawRope(ctx, [[88, 38], [100, 20], [126, 20], [136, 38]], 6, 5.4, '#232d2b', { hi: '#8a9a94', dark: '#050807', twist: false, seed: 41 });
  fillPath(ctx, (c) => traceRound(c, 94, 14, 38, 11, 5), lin(ctx, 0, 14, 0, 25, [[0, '#5c6b67'], [0.5, '#2a3331'], [1, '#0c1110']]));
  softEllipse(ctx, 110, baseY - 4, 80, 7, '#3a3022', 0.42);
  grassBlades(ctx, 26, baseY + 2, 18, 5, 20, 49, [C.leafDark, C.leafMid, C.leaf], { lw: 2 });
  grassBlades(ctx, 192, baseY + 2, 18, 5, 18, 51, [C.leafDark, C.leafMid, C.leafLit], { lw: 2 });
  finishSprite(ctx, w, h, 224, 0.15);
});

prop('tent', 420, 340, (ctx, w, h) => {
  const baseY = h * 0.92;
  contactShadow(ctx, 210, baseY - 6, 176, 24, 0.62);
  // ground tarp & mud
  fillPath(ctx, (c) => traceBlob(c, 208, baseY - 10, 178, 20, 4, 0.12, 14), lin(ctx, 0, baseY - 30, 0, baseY + 8, [[0, '#3a3324'], [0.55, '#1f1b14'], [1, '#0a0c0a']]));
  softEllipse(ctx, 232, baseY - 12, 100, 9, '#27404a', 0.4);
  // guy ropes to pegs
  for (const [rx0, ry0, px, py] of [[46, 168, 18, baseY - 8], [372, 164, 398, baseY - 6], [114, 134, 84, baseY + 4], [308, 130, 338, baseY + 2]] as const) {
    ctx.strokeStyle = 'rgba(8,8,6,0.9)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(rx0, ry0);
    ctx.quadraticCurveTo((rx0 + px) / 2, (ry0 + py) / 2 + 10, px, py);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(208,198,164,0.76)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(rx0, ry0);
    ctx.quadraticCurveTo((rx0 + px) / 2, (ry0 + py) / 2 + 10, px, py);
    ctx.stroke();
    fillPath(ctx, (c) => traceRound(c, px - 6, py - 10, 12, 22, 3), lin(ctx, 0, py - 10, 0, py + 12, [[0, '#b8b09a'], [0.5, '#6d6a58'], [1, '#2a2a20']]));
    strokeTrace(ctx, (c) => traceRound(c, px - 6, py - 10, 12, 22, 3), 'rgba(8,8,6,0.9)', 2.2, 1);
  }
  // back fly sheet
  fillPath(ctx, (c) => traceSmooth(c, [[44, 176], [86, 102], [132, 66], [292, 60], [346, 98], [386, 174], [368, 196], [64, 198]], true, 0.34), lin(ctx, 50, 60, 380, 200, [[0, '#6d704a'], [0.28, '#4e5334'], [0.62, '#353a22'], [1, '#181b0f']]));
  // main ridge tent body
  const bodyPts: Pt[] = [[58, baseY - 18], [96, 122], [146, 82], [276, 80], [326, 118], [366, baseY - 18]];
  fillPath(ctx, (c) => traceSmooth(c, bodyPts, true, 0.16), lin(ctx, 60, 80, 360, baseY, [[0, '#d2c493'], [0.24, '#a89a68'], [0.52, '#7a7048'], [0.76, '#4a452c'], [1, '#1e1c12']]));
  clipTo(ctx, (c) => traceSmooth(c, bodyPts, true, 0.16), (c) => {
    // canvas folds & seams
    const rr = rng(61);
    for (let i = 0; i < 9; i += 1) {
      const t = i / 8;
      const x0 = lerp(96, 326, t);
      const x1 = lerp(66, 356, t);
      c.strokeStyle = 'rgba(16,14,9,0.5)';
      c.lineWidth = 2.4 + rr() * 2;
      c.beginPath();
      c.moveTo(x0, 86 + rr() * 8);
      c.bezierCurveTo(x0 - 6, 160, x1 + 10, 220, x1, baseY - 18);
      c.stroke();
      c.strokeStyle = 'rgba(248,238,200,0.28)';
      c.lineWidth = 1.8;
      c.beginPath();
      c.moveTo(x0 + 4, 88);
      c.bezierCurveTo(x0 - 2, 160, x1 + 14, 220, x1 + 4, baseY - 20);
      c.stroke();
    }
    // ridge seam
    c.strokeStyle = 'rgba(12,10,7,0.72)';
    c.lineWidth = 4;
    c.beginPath();
    c.moveTo(146, 82);
    c.quadraticCurveTo(210, 70, 276, 80);
    c.stroke();
    // warm glow from inside leaking through the flaps & entrance
    softEllipse(ctx, 208, 256, 120, 70, C.amber, 0.22);
    // damp & dirt at the base
    const gr = c.createLinearGradient(0, baseY - 96, 0, baseY - 18);
    gr.addColorStop(0, 'rgba(10,9,6,0)');
    gr.addColorStop(1, 'rgba(10,9,6,0.8)');
    ctx.fillStyle = gr;
    ctx.fillRect(50, baseY - 96, 320, 80);
    // NUBLAR stencil
    c.save();
    c.translate(126, 176);
    c.rotate(-0.06);
    textAt(ctx, 'NUBLAR', 0, 0, 20, 'rgba(248,240,212,0.72)', { spacing: 3.2 });
    textAt(ctx, 'FIELD CAMP', 0, 17, 8, 'rgba(248,240,212,0.55)', { spacing: 2, font: F_EN_SANS });
    c.restore();
    // wet sheen
    wetLine(ctx, [[112, 130], [170, 100], [244, 94]], 'rgba(255,250,230,0.5)', 3.4, 0.6);
    noiseOver(ctx, 50, 78, 340, 250, { seed: 62, alpha: 0.4, scale: 1.5, cells: 5 });
  });
  strokeTrace(ctx, (c) => traceSmooth(c, bodyPts, true, 0.16), 'rgba(8,7,5,0.94)', 4, 1);
  // front entrance: rolled flaps + interior warm glow
  const openPts: Pt[] = [[162, baseY - 20], [166, 196], [196, 140], [232, 138], [258, 186], [262, baseY - 20]];
  fillPath(ctx, (c) => traceSmooth(c, openPts, true, 0.18), lin(ctx, 0, 138, 0, baseY - 20, [[0, '#1a140c'], [0.35, '#2e2214'], [0.72, '#4a2e16'], [0.9, '#8a5426'], [1, '#c98a44']]));
  clipTo(ctx, (c) => traceSmooth(c, openPts, true, 0.18), (c) => {
    // interior glow & silhouettes (sleeping roll, lantern)
    glow(ctx, 232, 236, 48, C.sodium, 0.7);
    fillPath(ctx, (p) => traceRound(p, 212, baseY - 52, 46, 24, 10), lin(ctx, 0, baseY - 52, 0, baseY - 28, [[0, '#6d5a3c'], [0.5, '#3a2e1c'], [1, '#14100a']]));
    fillPath(ctx, (p) => traceRound(p, 176, baseY - 44, 42, 20, 8), lin(ctx, 0, baseY - 44, 0, baseY - 24, [[0, '#7a6646'], [0.5, '#3a2e1c'], [1, '#14100a']]));
    // hanging lantern
    c.strokeStyle = 'rgba(10,8,5,0.9)';
    c.lineWidth = 2.4;
    c.beginPath();
    c.moveTo(232, 144);
    c.lineTo(232, 188);
    c.stroke();
    glow(ctx, 232, 204, 40, C.gold, 0.86);
    fillPath(ctx, (p) => traceEllipse(p, 232, 204, 9, 12), rad(ctx, 230, 200, 0.5, 13, [[0, '#fffbe8'], [0.42, C.amber], [0.8, '#e08a30'], [1, '#5a3010']]));
    // floor glow
    softEllipse(ctx, 220, baseY - 26, 52, 12, C.amber, 0.62);
    noiseOver(ctx, 160, 136, 108, baseY - 156, { seed: 63, alpha: 0.24, scale: 1.2, cells: 5 });
  });
  strokeTrace(ctx, (c) => traceSmooth(c, openPts, true, 0.18), 'rgba(8,7,5,0.94)', 4, 1);
  // rolled flap edges either side of the opening
  drawRope(ctx, [[158, baseY - 24], [150, 236], [166, 160], [190, 138]], 6.6, 5.4, '#8a7c52', { hi: '#efe0b4', dark: '#2c2614', twist: true, seed: 71 });
  drawRope(ctx, [[266, baseY - 24], [276, 232], [260, 164], [238, 140]], 6.6, 5.4, '#8a7c52', { hi: '#efe0b4', dark: '#2c2614', twist: true, seed: 72 });
  // fly sheet overhang on top
  fillPath(ctx, (c) => traceSmooth(c, [[84, 130], [126, 78], [204, 54], [294, 58], [346, 92], [380, 148], [360, 156], [322, 110], [274, 82], [204, 76], [144, 96], [110, 144]], true, 0.3), lin(ctx, 90, 54, 370, 160, [[0, '#7a7c52'], [0.35, '#565a38'], [0.7, '#353a22'], [1, '#181b0f']]));
  clipTo(ctx, (c) => traceSmooth(c, [[84, 130], [126, 78], [204, 54], [294, 58], [346, 92], [380, 148], [360, 156], [322, 110], [274, 82], [204, 76], [144, 96], [110, 144]], true, 0.3), (c) => {
    wetLine(ctx, [[116, 100], [180, 64], [262, 64], [328, 88]], 'rgba(252,250,236,0.52)', 3.2, 0.62);
    noiseOver(ctx, 80, 50, 306, 112, { seed: 64, alpha: 0.36, scale: 1.4, cells: 5 });
    rustPatch(c, 334, 118, 16, 12, 65, 0.35);
  });
  strokeTrace(ctx, (c) => traceSmooth(c, [[84, 130], [126, 78], [204, 54], [294, 58], [346, 92], [380, 148], [360, 156], [322, 110], [274, 82], [204, 76], [144, 96], [110, 144]], true, 0.3), 'rgba(8,7,5,0.94)', 3.8, 1);
  // ridge pole tips & ropes
  drawBranch(ctx, [[132, 86], [118, 70], [108, 50]], 6, 4, { base: '#4a3a22', dark: '#140e08', hi: '#c2a56c', bark: 0.6, seed: 66, moss: 0 });
  drawBranch(ctx, [[290, 78], [306, 62], [316, 44]], 6, 4, { base: '#4a3a22', dark: '#140e08', hi: '#c2a56c', bark: 0.6, seed: 67, moss: 0 });
  // coil of rope & lantern post beside the entrance
  fillPath(ctx, (c) => traceRound(c, 286, baseY - 34, 54, 26, 6), lin(ctx, 0, baseY - 34, 0, baseY - 8, [[0, '#b0a074'], [0.45, '#6d6242'], [1, '#2a2416']]));
  clipTo(ctx, (c) => traceRound(c, 286, baseY - 34, 54, 26, 6), (c) => {
    c.strokeStyle = 'rgba(16,13,8,0.66)';
    c.lineWidth = 2;
    for (let i = 0; i < 5; i += 1) {
      c.beginPath();
      c.moveTo(290, baseY - 28 + i * 4);
      c.quadraticCurveTo(312, baseY - 32 + i * 4, 336, baseY - 28 + i * 4);
      c.stroke();
    }
    wetLine(ctx, [[292, baseY - 30], [318, baseY - 32], [338, baseY - 28]], 'rgba(255,246,216,0.46)', 2, 0.55);
  });
  strokeTrace(ctx, (c) => traceRound(c, 286, baseY - 34, 54, 26, 6), 'rgba(8,7,5,0.9)', 2.6, 1);
  // grass & ferns
  for (let i = 0; i < 5; i += 1) {
    const r = rng(720 + i);
    leaf(ctx, 36 + i * 8, baseY - 4 - r() * 6, 46 + r() * 20, 14, -2.0 + i * 0.16, 8, TONES_FERN[2 + (i % 2)], { alpha: 0.95 });
  }
  grassBlades(ctx, 60, baseY + 6, 34, 10, 38, 73, [C.leafDark, C.leafMid, C.leaf], { lw: 2.4 });
  grassBlades(ctx, 366, baseY + 6, 34, 10, 36, 75, [C.leafDark, C.leafMid, C.leafLit], { lw: 2.4 });
  finishSprite(ctx, w, h, 225, 0.16);
});

prop('campfire', 190, 162, (ctx, w, h) => {
  const baseY = h * 0.92;
  const cx = 95;
  contactShadow(ctx, cx, baseY - 6, 82, 16, 0.58);
  // warm ground glow
  fillPath(ctx, (c) => traceBlob(c, cx, baseY - 10, 84, 26, 4, 0.12, 14), lin(ctx, 0, baseY - 36, 0, baseY + 12, [[0, 'rgba(64,46,26,0.9)'], [0.6, '#1c1710'], [1, '#0a0c0a']]));
  softEllipse(ctx, cx, baseY - 12, 72, 22, C.sodium, 0.42);
  // stone ring
  for (let i = 0; i < 11; i += 1) {
    const a = (i / 11) * Math.PI * 2;
    const sx = cx + Math.cos(a) * 62;
    const sy = baseY - 24 + Math.sin(a) * 19;
    const rr = 11 + (i % 3) * 3;
    fillPath(ctx, (c) => traceBlob(c, sx, sy, rr, rr * 0.72, sx, 0.16, 9), lin(ctx, sx - rr, sy - rr, sx + rr, sy + rr, [[0, '#b2b6a8'], [0.42, '#6e756c'], [0.78, '#353c38'], [1, '#131816']]));
    strokeTrace(ctx, (c) => traceBlob(c, sx, sy, rr, rr * 0.72, sx, 0.16, 9), 'rgba(6,8,7,0.9)', 2.2, 1);
    softEllipse(ctx, sx - rr * 0.24, sy - rr * 0.34, rr * 0.46, rr * 0.26, '#ffe6b0', 0.32);
  }
  // ember bed
  fillPath(ctx, (c) => traceEllipse(c, cx, baseY - 26, 48, 15), rad(ctx, cx, baseY - 27, 2, 50, [[0, '#ffd98a'], [0.3, '#ff8a3a'], [0.62, '#a83a1a'], [1, '#2a100a']]));
  // logs
  for (const [x0, y0, x1, y1, r0, r1, seed] of [[44, baseY - 28, 102, baseY - 42, 9, 7, 1], [146, baseY - 28, 90, baseY - 44, 9, 7, 2], [60, baseY - 20, 132, baseY - 22, 8, 7, 3], [70, baseY - 44, 132, baseY - 32, 7, 6, 4]] as const) {
    const t = tubeEdges([[x0, y0], [(x0 + x1) / 2, Math.min(y0, y1) - 5], [x1, y1]], r0, r1, 8);
    fillPath(ctx, (c) => traceEdges(c, t.l, t.r), lin(ctx, 0, Math.min(y0, y1) - 12, 0, baseY - 14, [[0, '#7a5c3a'], [0.3, '#4a3520'], [0.7, '#241a10'], [1, '#0c0a07']]));
    clipTo(ctx, (c) => traceEdges(c, t.l, t.r), (c) => {
      wetLine(ctx, [[x0, y0 - r0 * 0.3], [x1, y1 - r1 * 0.3]], 'rgba(255,196,120,0.56)', 2.2, 0.62);
      softEllipse(ctx, (x0 + x1) / 2, Math.min(y0, y1), 20, 6, '#ff9a4a', 0.52);
    });
    strokeTrace(ctx, (c) => traceEdges(c, t.l, t.r), 'rgba(8,6,4,0.92)', 2.6, 1);
    void seed;
  }
  // flames (layered teardrops)
  const flame = (fx: number, fy: number, fw: number, fh: number, lean: number, col1: string, col2: string, col3: string) => {
    ctx.save();
    ctx.translate(fx, fy);
    const g = ctx.createLinearGradient(0, 0, 0, -fh);
    g.addColorStop(0, col1);
    g.addColorStop(0.45, col2);
    g.addColorStop(1, col3);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(-fw, 0);
    ctx.bezierCurveTo(-fw * 1.3, -fh * 0.4, -fw * 0.4 + lean * 0.4, -fh * 0.72, lean, -fh);
    ctx.bezierCurveTo(fw * 0.5 + lean * 0.6, -fh * 0.68, fw * 1.2, -fh * 0.36, fw, 0);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  };
  glow(ctx, cx, baseY - 40, 80, C.sodium, 0.8);
  flame(cx - 12, baseY - 26, 15, 56, -8, '#ffdf8a', '#ff9a3a', 'rgba(255,90,30,0.2)');
  flame(cx + 14, baseY - 26, 13, 48, 9, '#ffe6a0', '#ff9a3a', 'rgba(255,90,30,0.2)');
  flame(cx, baseY - 28, 19, 80, 3, '#fff0b8', '#ffb04a', 'rgba(255,120,40,0.15)');
  flame(cx - 2, baseY - 28, 10, 48, -2, '#fffbe0', '#ffd070', 'rgba(255,200,90,0.2)');
  // sparks
  const r = rng(71);
  for (let i = 0; i < 14; i += 1) {
    const sx = cx + (r() * 2 - 1) * 38;
    const sy = baseY - 58 - r() * 70;
    const sr = 1.2 + r() * 2;
    ctx.fillStyle = `rgba(255,${180 + Math.floor(r() * 60)},${90 + Math.floor(r() * 60)},${0.5 + r() * 0.5})`;
    ctx.beginPath();
    ctx.ellipse(sx, sy, sr, sr * (1 + r()), 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // kettle on a flat stone? keep a small tin pot at the side
  fillPath(ctx, (c) => traceRound(c, 128, baseY - 40, 30, 22, 5), lin(ctx, 128, 0, 158, 0, [[0, '#2a3331'], [0.35, '#6d7c78'], [0.55, '#b8c4be'], [0.78, '#3d4a47'], [1, '#0c1110']]));
  strokeTrace(ctx, (c) => traceRound(c, 128, baseY - 40, 30, 22, 5), 'rgba(6,8,7,0.92)', 2.4, 1);
  fillPath(ctx, (c) => traceRound(c, 128, baseY - 46, 32, 8, 4), lin(ctx, 0, baseY - 46, 0, baseY - 38, [[0, '#c4d0ca'], [0.6, '#4a5a57'], [1, '#141b1a']]));
  drawBranch(ctx, [[143, baseY - 46], [160, baseY - 50], [168, baseY - 44]], 3, 2.4, { base: '#2c3735', dark: '#0c1110', hi: '#b8c4be', bark: 0.2, seed: 5, moss: 0 });
  softEllipse(ctx, 142, baseY - 42, 14, 4, '#ffb054', 0.6);
  // grass & kindling
  grassBlades(ctx, 30, baseY + 2, 22, 6, 24, 77, [C.leafDark, C.leafMid, C.leaf], { lw: 2 });
  grassBlades(ctx, 160, baseY + 2, 22, 6, 22, 79, [C.leafDark, C.leafMid, C.leafLit], { lw: 2 });
  finishSprite(ctx, w, h, 226, 0.14);
});

prop('sandbag', 225, 160, (ctx, w, h) => {
  const baseY = h * 0.92;
  contactShadow(ctx, w * 0.5, baseY - 6, 96, 15, 0.6);
  // bag helper
  const bag = (cx: number, cy: number, bw: number, bh: number, seed: number, tone = 0) => {
    const rr = rng(seed * 17 + 3);
    const col = tone === 0 ? '#a89468' : tone === 1 ? '#8f7c54' : '#b8a478';
    const colHi = tone === 0 ? '#e6d6a8' : tone === 1 ? '#cbb98c' : '#f2e4bc';
    const pts: Pt[] = [];
    const n = 10;
    for (let i = 0; i < n; i += 1) {
      const a = (i / n) * Math.PI * 2;
      const k = 1 + (rr() * 2 - 1) * 0.1;
      pts.push([cx + Math.cos(a) * bw * 0.5 * k, cy + Math.sin(a) * bh * 0.5 * k]);
    }
    fillPath(ctx, (c) => traceSmooth(c, pts, true, 0.55), lin(ctx, cx - bw * 0.5, cy - bh * 0.5, cx + bw * 0.5, cy + bh * 0.5, [[0, colHi], [0.3, col], [0.68, darken(col, 0.34)], [1, darken(col, 0.68)]]));
    clipTo(ctx, (c) => traceSmooth(c, pts, true, 0.55), (c) => {
      // burlap weave
      c.strokeStyle = 'rgba(60,48,26,0.34)';
      c.lineWidth = 2;
      for (let i = -2; i <= 2; i += 1) {
        c.beginPath();
        c.moveTo(cx - bw * 0.5, cy + i * bh * 0.18);
        c.quadraticCurveTo(cx, cy + i * bh * 0.18 + bh * 0.14, cx + bw * 0.5, cy + i * bh * 0.18);
        c.stroke();
      }
      for (let i = -2; i <= 2; i += 1) {
        c.beginPath();
        c.moveTo(cx + i * bw * 0.18, cy - bh * 0.5);
        c.quadraticCurveTo(cx + i * bw * 0.18 + 6, cy, cx + i * bw * 0.18, cy + bh * 0.5);
        c.stroke();
      }
      // seam & tie
      c.strokeStyle = 'rgba(40,32,18,0.6)';
      c.lineWidth = 3;
      c.beginPath();
      c.moveTo(cx - bw * 0.34, cy - bh * 0.32);
      c.quadraticCurveTo(cx, cy - bh * 0.44, cx + bw * 0.34, cy - bh * 0.32);
      c.stroke();
      softEllipse(ctx, cx - bw * 0.16, cy - bh * 0.22, bw * 0.26, bh * 0.18, '#fff6d6', 0.34);
      softEllipse(ctx, cx, cy + bh * 0.32, bw * 0.42, bh * 0.16, '#1a150d', 0.46);
      softEllipse(ctx, cx + bw * 0.2, cy + bh * 0.16, bw * 0.24, bh * 0.22, '#3a3022', 0.42);
      noiseOver(ctx, cx - bw * 0.5, cy - bh * 0.5, bw, bh, { seed: seed + 5, alpha: 0.38, scale: 1, cells: 5 });
    });
    strokeTrace(ctx, (c) => traceSmooth(c, pts, true, 0.55), 'rgba(8,7,5,0.92)', 3, 1);
    // tie at the end
    fillPath(ctx, (c) => traceRound(c, cx + bw * 0.36, cy - bh * 0.16, 12, 8, 3), '#5a4a2c');
    strokeTrace(ctx, (c) => traceRound(c, cx + bw * 0.36, cy - bh * 0.16, 12, 8, 3), 'rgba(8,7,5,0.9)', 2, 1);
  };
  bag(70, baseY - 26, 106, 48, 11, 1);
  bag(158, baseY - 26, 108, 48, 12, 0);
  bag(114, baseY - 64, 110, 48, 13, 2);
  bag(66, baseY - 72, 76, 40, 14, 0);
  // wet sheen & mud
  wetLine(ctx, [[66, baseY - 54], [104, baseY - 76], [150, baseY - 84]], 'rgba(255,248,224,0.46)', 2.6, 0.58);
  softEllipse(ctx, 140, baseY - 12, 60, 8, '#3a3022', 0.5);
  grassBlades(ctx, 28, baseY + 2, 20, 6, 22, 81, [C.leafDark, C.leafMid, C.leaf], { lw: 2 });
  grassBlades(ctx, 202, baseY + 2, 20, 6, 20, 83, [C.leafDark, C.leafMid, C.leafLit], { lw: 2 });
  finishSprite(ctx, w, h, 227, 0.15);
});

prop('barricade', 300, 220, (ctx, w, h) => {
  const baseY = h * 0.92;
  contactShadow(ctx, w * 0.5, baseY - 6, 128, 18, 0.62);
  // mud & scattered sandbags
  fillPath(ctx, (c) => traceBlob(c, w * 0.5, baseY - 6, 136, 16, 4, 0.12, 14), lin(ctx, 0, baseY - 22, 0, baseY + 8, [[0, 'rgba(60,48,30,0.86)'], [0.6, '#1f1a12'], [1, '#0a0c0a']]));
  // A-frame legs (back)
  for (const [x0, x1] of [[64, 140], [236, 160]] as const) {
    const t = tubeEdges([[x0, baseY - 18], [x1, baseY - 128]], 9, 8, 6);
    fillPath(ctx, (c) => traceEdges(c, t.l, t.r), lin(ctx, 0, baseY - 130, 0, baseY - 16, [[0, '#a07a48'], [0.35, '#5c4124'], [0.75, '#2e2010'], [1, '#120c07']]));
    strokeTrace(ctx, (c) => traceEdges(c, t.l, t.r), 'rgba(8,6,4,0.92)', 2.8, 1);
  }
  // striped plank across
  const plankPts: Pt[] = [[28, baseY - 118], [270, baseY - 148], [274, baseY - 112], [32, baseY - 82]];
  fillPath(ctx, (c) => tracePoly(c, plankPts, true), lin(ctx, 0, baseY - 150, 0, baseY - 80, [[0, '#f2e6c4'], [0.4, '#d9c894'], [0.75, '#8a7648'], [1, '#3a2e18']]));
  clipTo(ctx, (c) => tracePoly(c, plankPts, true), (c) => {
    // diagonal hazard stripes
    c.save();
    c.translate(150, baseY - 115);
    c.rotate(-0.1);
    hazardStripes(c, -136, -24, 272, 48, 22, '#e0b83c', '#18160f', 1);
    c.restore();
    // wood grain & wear
    const rr = rng(31);
    for (let i = 0; i < 10; i += 1) {
      c.strokeStyle = rr() > 0.5 ? 'rgba(40,28,12,0.4)' : 'rgba(255,246,214,0.28)';
      c.lineWidth = 1.4 + rr() * 2;
      c.beginPath();
      c.moveTo(30, baseY - 112 + i * 3);
      c.lineTo(272, baseY - 140 + i * 3);
      c.stroke();
    }
    // chipped paint & mud
    for (let i = 0; i < 7; i += 1) softEllipse(ctx, 40 + rr() * 230, baseY - 130 + rr() * 40, 10 + rr() * 14, 6 + rr() * 8, '#3a2e18', 0.5);
    softEllipse(ctx, 46, baseY - 88, 30, 12, '#3a3022', 0.6);
    noiseOver(ctx, 24, baseY - 152, 256, 76, { seed: 32, alpha: 0.36, scale: 1.4, cells: 5 });
    wetLine(ctx, [[40, baseY - 118], [150, baseY - 132], [262, baseY - 146]], 'rgba(255,250,228,0.56)', 3, 0.62);
  });
  strokeTrace(ctx, (c) => tracePoly(c, plankPts, true), 'rgba(8,7,5,0.94)', 4, 1);
  // front legs & cross feet
  for (const [x0, x1] of [[44, 132], [256, 166]] as const) {
    const t = tubeEdges([[x0 + 8, baseY - 10], [x1, baseY - 140]], 10, 8.4, 6);
    fillPath(ctx, (c) => traceEdges(c, t.l, t.r), lin(ctx, 0, baseY - 140, 0, baseY - 8, [[0, '#d9b886'], [0.28, '#8a6a40'], [0.62, '#4a3420'], [0.86, '#241810'], [1, '#0e0a06']]));
    clipTo(ctx, (c) => traceEdges(c, t.l, t.r), (c) => {
      wetLine(ctx, [[x0 + 8, baseY - 30], [x1, baseY - 136]], 'rgba(255,248,224,0.42)', 2.4, 0.56);
      rustPatch(c, x1 - 8, baseY - 40, 9, 14, x1, 0.44);
    });
    strokeTrace(ctx, (c) => traceEdges(c, t.l, t.r), 'rgba(8,6,4,0.94)', 3.2, 1);
    // foot
    fillPath(ctx, (c) => traceRound(c, x0 - 6, baseY - 16, 46, 14, 5), lin(ctx, 0, baseY - 16, 0, baseY - 2, [[0, '#8a6a40'], [0.5, '#4a3420'], [1, '#1a120c']]));
    strokeTrace(ctx, (c) => traceRound(c, x0 - 6, baseY - 16, 46, 14, 5), 'rgba(8,6,4,0.92)', 2.6, 1);
  }
  // warning lamp on top
  fillPath(ctx, (c) => traceRound(c, 140, baseY - 172, 20, 30, 5), lin(ctx, 0, baseY - 172, 0, baseY - 142, [[0, '#7d8c87'], [0.5, '#3a4743'], [1, '#101615']]));
  fillPath(ctx, (c) => traceEllipse(c, 150, baseY - 164, 10, 10), rad(ctx, 147, baseY - 167, 0.5, 12, [[0, '#fffbe8'], [0.38, C.amber], [0.75, '#e08a30'], [1, '#7a3a14']]));
  glow(ctx, 150, baseY - 164, 44, C.sodium, 0.82);
  glow(ctx, 150, baseY - 164, 20, C.gold, 0.86);
  // warning sign hanging on the plank
  parkSign(ctx, 104, baseY - 118, 96, 52, {
    bg: '#d9b03c', border: '#14150f', seed: 33, rust: 0.55, tilt: -0.1,
    lines: [{ text: '禁止通行', size: 16, y: 17, font: F_CN_SERIF, color: '#14150f', weight: 800, spacing: 1 }, { text: 'STOP · KEEP OUT', size: 7.6, y: 36, font: F_EN_SANS, color: '#14150f', spacing: 1 }],
  });
  // sandbags at the base
  const sbag = (cx: number, cy: number, bw: number, bh: number, seed: number) => {
    fillPath(ctx, (c) => traceBlob(c, cx, cy, bw * 0.5, bh * 0.5, seed, 0.1, 10), lin(ctx, cx - bw * 0.5, cy - bh * 0.5, cx + bw * 0.5, cy + bh * 0.5, [[0, '#e0d0a2'], [0.3, '#a89468'], [0.7, '#5e5034'], [1, '#241e12']]));
    strokeTrace(ctx, (c) => traceBlob(c, cx, cy, bw * 0.5, bh * 0.5, seed, 0.1, 10), 'rgba(8,7,5,0.92)', 2.8, 1);
    softEllipse(ctx, cx - bw * 0.14, cy - bh * 0.2, bw * 0.24, bh * 0.16, '#fff6d6', 0.34);
    softEllipse(ctx, cx, cy + bh * 0.28, bw * 0.36, bh * 0.14, '#1a150d', 0.44);
  };
  sbag(64, baseY - 22, 76, 36, 41);
  sbag(130, baseY - 18, 72, 34, 42);
  sbag(96, baseY - 46, 70, 34, 43);
  // barbed wire coil
  for (let i = 0; i < 3; i += 1) {
    ctx.strokeStyle = i === 1 ? 'rgba(210,220,214,0.76)' : 'rgba(16,20,19,0.9)';
    ctx.lineWidth = i === 1 ? 2.2 : 4.4;
    ctx.beginPath();
    ctx.ellipse(238, baseY - 26, 34 - i * 6, 26 - i * 5, 0.18, 0, Math.PI * 2);
    ctx.stroke();
  }
  for (let i = 0; i < 8; i += 1) {
    const a = (i / 8) * Math.PI * 2;
    const bx = 238 + Math.cos(a) * 34;
    const by = baseY - 26 + Math.sin(a) * 26;
    ctx.strokeStyle = 'rgba(210,220,214,0.82)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(bx - 5, by - 5);
    ctx.lineTo(bx + 5, by + 5);
    ctx.moveTo(bx + 5, by - 5);
    ctx.lineTo(bx - 5, by + 5);
    ctx.stroke();
  }
  // mud & grass
  softEllipse(ctx, 150, baseY - 2, 110, 10, '#3a3022', 0.5);
  grassBlades(ctx, 22, baseY + 2, 22, 6, 26, 91, [C.leafDark, C.leafMid, C.leaf], { lw: 2 });
  grassBlades(ctx, 278, baseY + 2, 22, 6, 24, 93, [C.leafDark, C.leafMid, C.leafLit], { lw: 2 });
  finishSprite(ctx, w, h, 228, 0.16);
});

/** Egg helper: pale shell + speckles + wet highlight. */
function egg(ctx: C2D, cx: number, cy: number, rx: number, ry: number, rot: number, shell: string, speck: string, seed: number): void {
  const r = rng(seed * 37 + 5);
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rot);
  fillPath(ctx, (c) => traceBlob(c, 0, 0, rx, ry, seed, 0.06, 12), rad(ctx, -rx * 0.32, -ry * 0.32, Math.min(rx, ry) * 0.08, Math.max(rx, ry) * 1.36, [
    [0, lighten(shell, 0.55)],
    [0.34, shell],
    [0.72, darken(shell, 0.32)],
    [1, darken(shell, 0.66)],
  ]));
  clipTo(ctx, (c) => traceBlob(c, 0, 0, rx, ry, seed, 0.06, 12), (c) => {
    for (let i = 0; i < 16; i += 1) {
      const a = r() * Math.PI * 2;
      const d = Math.sqrt(r());
      ctx.fillStyle = rgba(speck, 0.3 + r() * 0.4);
      c.beginPath();
      c.ellipse(Math.cos(a) * rx * d * 0.8, Math.sin(a) * ry * d * 0.8, 0.8 + r() * 1.8, 0.6 + r() * 1.4, r() * 3, 0, Math.PI * 2);
      c.fill();
    }
    // highlight
    softEllipse(ctx, -rx * 0.32, -ry * 0.36, rx * 0.5, ry * 0.4, '#fffbe8', 0.62);
    softEllipse(ctx, rx * 0.3, ry * 0.4, rx * 0.6, ry * 0.42, '#231a0e', 0.34);
    // damp base
    softEllipse(ctx, 0, ry * 0.72, rx * 0.9, ry * 0.3, '#3a2e1c', 0.42);
  });
  strokeTrace(ctx, (c) => traceBlob(c, 0, 0, rx, ry, seed, 0.06, 12), 'rgba(10,8,6,0.72)', 2.4, 1);
  ctx.restore();
  void seed;
}

/** Twig / grass woven nest base. */
function nestBase(ctx: C2D, cx: number, by: number, rx: number, ry: number, seed: number, col = '#5c4a2c'): void {
  const r = rng(seed * 23 + 7);
  contactShadow(ctx, cx, by + 2, rx * 1.05, ry * 0.84, 0.58);
  // earth mound
  fillPath(ctx, (c) => traceBlob(c, cx, by - ry * 0.34, rx * 1.02, ry * 0.76, seed, 0.16, 16), lin(ctx, 0, by - ry * 1.1, 0, by + ry * 0.5, [[0, darken(col, 0.28)], [0.4, darken(col, 0.52)], [1, '#120e09']]));
  // woven rim
  for (let i = 0; i < 34; i += 1) {
    const a = Math.PI + (i / 33) * Math.PI * 2;
    const rx0 = cx + Math.cos(a) * rx * (0.78 + r() * 0.16);
    const ry0 = by - ry * 0.5 + Math.sin(a) * ry * (0.34 + r() * 0.1);
    const a2 = a + (r() - 0.5) * 1.4;
    const len = 26 + r() * 34;
    ctx.strokeStyle = i % 2 ? 'rgba(8,6,4,0.9)' : rgba(darken(col, 0.2), 0.95);
    ctx.lineWidth = 5 + r() * 2.4;
    ctx.beginPath();
    ctx.moveTo(rx0 - Math.cos(a2) * len * 0.5, ry0 - Math.sin(a2) * len * 0.28);
    ctx.quadraticCurveTo(rx0 + Math.sin(a) * 8, ry0 - 10 - r() * 10, rx0 + Math.cos(a2) * len * 0.5, ry0 + Math.sin(a2) * len * 0.28);
    ctx.stroke();
    ctx.strokeStyle = rgba(lighten(col, 0.42), 0.62);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(rx0 - Math.cos(a2) * len * 0.36, ry0 - 3 - Math.sin(a2) * len * 0.2);
    ctx.lineTo(rx0 + Math.cos(a2) * len * 0.36, ry0 - 3 + Math.sin(a2) * len * 0.2);
    ctx.stroke();
  }
  // dark hollow
  fillPath(ctx, (c) => traceEllipse(c, cx, by - ry * 0.42, rx * 0.64, ry * 0.46), rad(ctx, cx, by - ry * 0.48, rx * 0.1, rx * 0.7, [[0, '#080705'], [0.6, '#1a140d'], [1, 'rgba(50,38,22,0.5)']]));
}

prop('nest_raptor', 265, 175, (ctx, w, h) => {
  const baseY = h * 0.92;
  const cx = w / 2;
  nestBase(ctx, cx, baseY, 106, 48, 411, '#5c4a2c');
  // eggs
  egg(ctx, cx - 44, baseY - 52, 15, 19, -0.24, '#d9cdb0', '#7a6a4c', 1);
  egg(ctx, cx - 6, baseY - 58, 16, 20, 0.08, '#e2d6b8', '#8a7a58', 2);
  egg(ctx, cx + 36, baseY - 52, 15, 19, 0.3, '#cfc2a2', '#6e5e42', 3);
  egg(ctx, cx + 14, baseY - 40, 14, 17, 0.52, '#d9cdb0', '#7a6a4c', 4);
  // broken shell halves
  fillPath(ctx, (c) => traceSmooth(c, [[cx - 68, baseY - 38], [cx - 54, baseY - 48], [cx - 46, baseY - 38], [cx - 54, baseY - 34], [cx - 60, baseY - 28], [cx - 68, baseY - 30]], true, 0.2), lin(ctx, 0, baseY - 50, 0, baseY - 28, [[0, '#f2ead2'], [0.6, '#c4b898'], [1, '#6e6248']]));
  strokeTrace(ctx, (c) => traceSmooth(c, [[cx - 68, baseY - 38], [cx - 54, baseY - 48], [cx - 46, baseY - 38], [cx - 54, baseY - 34], [cx - 60, baseY - 28], [cx - 68, baseY - 30]], true, 0.2), 'rgba(10,8,6,0.8)', 2, 1);
  // feathers
  for (let i = 0; i < 7; i += 1) {
    const r = rng(430 + i);
    const fx = cx - 74 + r() * 150;
    const fy = baseY - 30 + r() * 22;
    leaf(ctx, fx, fy, 22 + r() * 12, 6, -0.6 + r() * 1.6, 4, i % 2 ? TONES_JUNGLE[4] : { base: '#5a4a2a', mid: '#8a7444', lit: '#b89a5c', hi: '#e2c684' }, { vein: true });
  }
  // small bones
  for (const [bx, by, ba] of [[cx - 84, baseY - 28, 0.4], [cx + 84, baseY - 36, -0.5], [cx + 68, baseY - 26, 0.2]] as const) {
    ctx.save();
    ctx.translate(bx, by);
    ctx.rotate(ba);
    fillPath(ctx, (c) => traceRound(c, -15, -3.4, 30, 6.8, 3.2), lin(ctx, 0, -4, 0, 4, [[0, '#f2ead0'], [0.5, '#c4b896'], [1, '#6e6248']]));
    strokeTrace(ctx, (c) => traceRound(c, -15, -3.4, 30, 6.8, 3.2), 'rgba(10,8,6,0.82)', 2, 1);
    fillPath(ctx, (c) => traceEllipse(c, -15, -2.8, 4.6, 4), '#e2d8bc');
    fillPath(ctx, (c) => traceEllipse(c, 15, 2.8, 4.6, 4), '#e2d8bc');
    ctx.restore();
  }
  // grass & leaves around
  for (let i = 0; i < 6; i += 1) {
    const r = rng(440 + i);
    const a = i < 3 ? -2.0 + i * 0.3 : 0.2 + i * 0.2;
    leaf(ctx, cx + Math.cos(a) * 100, baseY - 8 - r() * 8, 36 + r() * 16, 11, a, 6, TONES_FERN[2 + (i % 2)], { alpha: 0.94 });
  }
  grassBlades(ctx, cx - 96, baseY + 2, 26, 8, 28, 451, [C.leafDark, C.leafMid, C.leaf], { lw: 2.2 });
  grassBlades(ctx, cx + 92, baseY + 2, 26, 8, 26, 453, [C.leafDark, C.leafMid, C.leafLit], { lw: 2.2 });
  finishSprite(ctx, w, h, 231, 0.15);
});

prop('nest_dilo', 265, 185, (ctx, w, h) => {
  const baseY = h * 0.92;
  const cx = w / 2;
  nestBase(ctx, cx, baseY, 104, 48, 421, '#3a3a24');
  // slimy mud rim
  for (const [mx, my, mr] of [[cx - 62, baseY - 28, 26], [cx + 58, baseY - 24, 24], [cx, baseY - 16, 40]] as const) {
    softEllipse(ctx, mx, my, mr, mr * 0.42, '#4a5a2c', 0.72);
    softEllipse(ctx, mx - mr * 0.2, my - mr * 0.14, mr * 0.5, mr * 0.16, '#9db85a', 0.44);
  }
  // greenish eggs
  egg(ctx, cx - 42, baseY - 54, 15, 19, -0.2, '#b8bc7c', '#4e5a2c', 11);
  egg(ctx, cx - 4, baseY - 60, 16, 21, 0.06, '#c4c688', '#586234', 12);
  egg(ctx, cx + 36, baseY - 54, 15, 19, 0.28, '#aeb470', '#485426', 13);
  egg(ctx, cx + 12, baseY - 40, 14, 17, 0.5, '#b8bc7c', '#4e5a2c', 14);
  egg(ctx, cx - 24, baseY - 38, 13, 16, -0.5, '#c4c688', '#586234', 15);
  // slime sheen over the eggs & rim
  for (const [sx, sy, sr] of [[cx - 30, baseY - 50, 20], [cx + 26, baseY - 54, 18], [cx - 4, baseY - 38, 24]] as const) {
    softEllipse(ctx, sx, sy, sr, sr * 0.5, '#e6f2a0', 0.34);
  }
  // chewed ferns & bones
  for (let i = 0; i < 6; i += 1) {
    const r = rng(470 + i);
    leaf(ctx, cx - 88 + r() * 176, baseY - 26 + r() * 20, 30 + r() * 16, 9, -0.8 + r() * 2.2, 6, TONES_FERN[1 + (i % 2)], { alpha: 0.9, vein: true });
  }
  for (const [bx, by, ba] of [[cx - 78, baseY - 34, 0.5], [cx + 86, baseY - 30, -0.4]] as const) {
    ctx.save();
    ctx.translate(bx, by);
    ctx.rotate(ba);
    fillPath(ctx, (c) => traceRound(c, -18, -4, 36, 8, 4), lin(ctx, 0, -5, 0, 5, [[0, '#f2ead0'], [0.5, '#c4b896'], [1, '#5c5238']]));
    strokeTrace(ctx, (c) => traceRound(c, -18, -4, 36, 8, 4), 'rgba(10,8,6,0.84)', 2.2, 1);
    fillPath(ctx, (c) => traceEllipse(c, -18, -3, 5.4, 4.8), '#e2d8bc');
    fillPath(ctx, (c) => traceEllipse(c, 18, 3, 5.4, 4.8), '#e2d8bc');
    ctx.restore();
  }
  // acid-green drip / slime trail
  cSlime(ctx, cx + 68, baseY - 20, 22, 10);
  grassBlades(ctx, cx - 98, baseY + 2, 26, 8, 30, 461, [C.leafDark, C.leafMid, C.leaf], { lw: 2.2 });
  grassBlades(ctx, cx + 94, baseY + 2, 26, 8, 26, 463, [C.leafDark, C.leafMid, C.leafLit], { lw: 2.2 });
  finishSprite(ctx, w, h, 232, 0.15);
  function cSlime(c: C2D, x: number, y: number, rx: number, ry: number): void {
    fillPath(ctx, (p) => traceBlob(p, x, y, rx, ry, 9, 0.2, 12), rad(ctx, x - rx * 0.2, y - ry * 0.2, 1, rx * 1.2, [[0, '#eaf49a'], [0.5, '#9db85a'], [1, 'rgba(60,80,30,0.2)']]));
    softEllipse(ctx, x - rx * 0.2, y - ry * 0.2, rx * 0.34, ry * 0.3, '#fffbe0', 0.6);
  }
});

prop('nest_herbivore', 305, 205, (ctx, w, h) => {
  const baseY = h * 0.92;
  const cx = w / 2;
  contactShadow(ctx, cx, baseY - 2, 136, 22, 0.58);
  // big earth & leaf mound
  fillPath(ctx, (c) => traceBlob(c, cx, baseY - 36, 140, 52, 431, 0.14, 18), lin(ctx, 0, baseY - 90, 0, baseY + 8, [[0, '#8a7448'], [0.3, '#5e4e30'], [0.7, '#33291a'], [1, '#100d09']]));
  // twigs around the mound
  for (let i = 0; i < 26; i += 1) {
    const r = rng(480 + i);
    const a = Math.PI + (i / 25) * Math.PI * 2;
    const x = cx + Math.cos(a) * 128 * (0.8 + r() * 0.16);
    const y = baseY - 42 + Math.sin(a) * 44 * (0.7 + r() * 0.16);
    ctx.strokeStyle = i % 2 ? 'rgba(8,6,4,0.86)' : 'rgba(140,116,72,0.8)';
    ctx.lineWidth = 4.6 + r() * 2.4;
    ctx.beginPath();
    ctx.moveTo(x - 16, y + 4);
    ctx.quadraticCurveTo(x, y - 8 - r() * 6, x + 16, y + 2);
    ctx.stroke();
  }
  // hollow
  fillPath(ctx, (c) => traceEllipse(c, cx, baseY - 40, 94, 34), rad(ctx, cx, baseY - 46, 10, 100, [[0, '#0a0806'], [0.62, '#231b10'], [1, 'rgba(90,72,40,0.4)']]));
  // clutch of big eggs
  egg(ctx, cx - 58, baseY - 54, 20, 25, -0.26, '#d9cdb0', '#7a6a4c', 21);
  egg(ctx, cx - 18, baseY - 62, 21, 26, 0.04, '#e6dabc', '#8a7a58', 22);
  egg(ctx, cx + 26, baseY - 60, 21, 26, 0.2, '#d2c6a6', '#6e5e42', 23);
  egg(ctx, cx + 64, baseY - 50, 19, 24, 0.38, '#d9cdb0', '#7a6a4c', 24);
  egg(ctx, cx + 4, baseY - 40, 18, 22, 0.42, '#cfc2a2', '#6e5e42', 25);
  egg(ctx, cx - 38, baseY - 36, 18, 22, -0.5, '#e2d6b8', '#8a7a58', 26);
  // ferns & grass around
  for (let i = 0; i < 10; i += 1) {
    const r = rng(490 + i);
    const a = i < 6 ? -2.2 + i * 0.16 : 0.24 + (i - 6) * 0.26;
    leaf(ctx, cx + Math.cos(a) * 112, baseY - 12 - r() * 10, 34 + r() * 18, 12, a, 8, TONES_FERN[2 + (i % 2)], { alpha: 0.95 });
  }
  grassBlades(ctx, cx - 118, baseY + 2, 30, 9, 34, 495, [C.leafDark, C.leafMid, C.leaf], { lw: 2.4 });
  grassBlades(ctx, cx + 122, baseY + 2, 30, 9, 30, 497, [C.leafDark, C.leafMid, C.leafLit], { lw: 2.4 });
  // small leaves & petals on the mound
  for (let i = 0; i < 8; i += 1) {
    const r = rng(510 + i);
    leaf(ctx, cx - 110 + r() * 220, baseY - 16 + r() * 16, 18 + r() * 8, 7, r() * 3, 3, TONES_JUNGLE[4], { alpha: 0.8, vein: false });
  }
  finishSprite(ctx, w, h, 233, 0.15);
});

prop('bone_pile', 245, 165, (ctx, w, h) => {
  const baseY = h * 0.92;
  const cx = w / 2;
  contactShadow(ctx, cx, baseY - 4, 100, 16, 0.58);
  // dark earth & old stains
  fillPath(ctx, (c) => traceBlob(c, cx, baseY - 14, 104, 26, 441, 0.16, 16), lin(ctx, 0, baseY - 40, 0, baseY + 8, [[0, '#3a3022'], [0.5, '#221c13'], [1, '#0c0d0a']]));
  softEllipse(ctx, cx + 12, baseY - 18, 62, 16, '#2a100c', 0.52);
  softEllipse(ctx, cx - 44, baseY - 22, 30, 10, '#3a1410', 0.44);
  // ribcage: spine + curved ribs
  const spine: Pt[] = [[cx - 66, baseY - 26], [cx - 34, baseY - 46], [cx + 8, baseY - 52], [cx + 48, baseY - 42], [cx + 76, baseY - 26]];
  for (let i = 0; i < 6; i += 1) {
    const t = i / 5;
    const sx = lerp(cx - 56, cx + 64, t);
    const sy = baseY - 46 - Math.sin(t * Math.PI) * 7;
    const len = 34 + Math.sin(t * Math.PI) * 22;
    const ribPts: Pt[] = [[sx, sy], [sx - 8 - t * 4, sy - len * 0.62], [sx + 2 + t * 8, sy - len * 1.04], [sx + 18 + t * 10, sy - len * 0.72]];
    ctx.strokeStyle = 'rgba(8,7,5,0.86)';
    ctx.lineWidth = 12;
    ctx.beginPath();
    traceSmooth(ctx, ribPts, false, 0.5);
    ctx.stroke();
    ctx.strokeStyle = '#d9cdb0';
    ctx.lineWidth = 8;
    ctx.beginPath();
    traceSmooth(ctx, ribPts, false, 0.5);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,250,232,0.62)';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    traceSmooth(ctx, ribPts.map(([x, y]) => [x - 2.4, y - 2.2] as Pt), false, 0.5);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(110,96,64,0.55)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    traceSmooth(ctx, ribPts.map(([x, y]) => [x + 2.6, y + 2] as Pt), false, 0.5);
    ctx.stroke();
  }
  // spine vertebrae
  for (let i = 0; i < 6; i += 1) {
    const t = i / 5;
    const sx = lerp(cx - 64, cx + 72, t);
    const sy = baseY - 24 - Math.sin(t * Math.PI) * 26;
    fillPath(ctx, (c) => traceBlob(c, sx, sy, 10, 8, sx, 0.14, 8), rad(ctx, sx - 3, sy - 3, 1, 12, [[0, '#fff8e0'], [0.42, '#d9cdb0'], [0.8, '#8f8468'], [1, '#3a3424']]));
    strokeTrace(ctx, (c) => traceBlob(c, sx, sy, 10, 8, sx, 0.14, 8), 'rgba(8,7,5,0.86)', 2.4, 1);
  }
  // skull (theropod-like, resting sideways)
  ctx.save();
  ctx.translate(cx - 74, baseY - 44);
  ctx.rotate(-0.22);
  fillPath(ctx, (c) => traceSmooth(c, [[-38, 2], [-30, -18], [-6, -26], [24, -22], [42, -10], [50, 4], [40, 14], [22, 12], [10, 22], [-12, 24], [-32, 16]], true, 0.36), lin(ctx, 0, -28, 0, 24, [[0, '#fff8e2'], [0.34, '#d9cdb0'], [0.72, '#9a8e72'], [1, '#3e3828']]));
  clipTo(ctx, (c) => traceSmooth(c, [[-38, 2], [-30, -18], [-6, -26], [24, -22], [42, -10], [50, 4], [40, 14], [22, 12], [10, 22], [-12, 24], [-32, 16]], true, 0.36), (c) => {
    // eye socket & fenestrae
    fillPath(ctx, (p) => traceEllipse(p, 6, -8, 11, 9, 0.2), rad(ctx, 4, -10, 1, 12, [[0, '#0a0907'], [0.7, '#231d14'], [1, '#5c5240']]));
    fillPath(ctx, (p) => traceEllipse(p, 32, -2, 7, 5, 0.1), 'rgba(14,12,9,0.86)');
    fillPath(ctx, (p) => traceSmooth(p, [[14, 6], [30, 10], [38, 6], [34, 20], [16, 20]], true, 0.4), 'rgba(206,196,168,0.5)');
    // teeth along upper jaw
    for (let i = 0; i < 7; i += 1) {
      const tx = 8 + i * 5.4;
      const ty = 12 + i * 0.8;
      fillPath(ctx, (p) => tracePoly(p, [[tx, ty - 2], [tx + 3, ty + 9 + (i % 2) * 3], [tx + 5, ty - 1]], true), '#f4eed8');
      c.strokeStyle = 'rgba(60,52,32,0.6)';
      c.lineWidth = 1;
      c.stroke();
    }
    // cracks & staining
    c.strokeStyle = 'rgba(60,50,32,0.62)';
    c.lineWidth = 1.8;
    c.beginPath();
    c.moveTo(-20, -14);
    c.lineTo(-6, -6);
    c.lineTo(-10, 6);
    c.stroke();
    softEllipse(ctx, 18, 6, 24, 10, '#3a2a1c', 0.36);
    softEllipse(ctx, -14, -16, 22, 8, '#fffbe8', 0.58);
  });
  strokeTrace(ctx, (c) => traceSmooth(c, [[-38, 2], [-30, -18], [-6, -26], [24, -22], [42, -10], [50, 4], [40, 14], [22, 12], [10, 22], [-12, 24], [-32, 16]], true, 0.36), 'rgba(8,7,5,0.9)', 3.4, 1);
  ctx.restore();
  // scattered limb bones
  const limb = (x: number, y: number, ang: number, len: number) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(ang);
    fillPath(ctx, (c) => traceRound(c, -len / 2, -5, len, 10, 5), lin(ctx, 0, -6, 0, 6, [[0, '#fff8e2'], [0.38, '#d9cdb0'], [0.76, '#9a8e72'], [1, '#3e3828']]));
    strokeTrace(ctx, (c) => traceRound(c, -len / 2, -5, len, 10, 5), 'rgba(8,7,5,0.88)', 2.6, 1);
    fillPath(ctx, (c) => traceEllipse(c, -len / 2 + 3, -3.4, 7.4, 7), '#e8dfc4');
    fillPath(ctx, (c) => traceEllipse(c, -len / 2 + 3, 3.4, 7.4, 7), '#d2c6a6');
    fillPath(ctx, (c) => traceEllipse(c, len / 2 - 3, -3.4, 7.4, 7), '#e8dfc4');
    fillPath(ctx, (c) => traceEllipse(c, len / 2 - 3, 3.4, 7.4, 7), '#d2c6a6');
    ctx.strokeStyle = 'rgba(8,7,5,0.86)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.ellipse(-len / 2 + 3, -3.4, 7.4, 7, 0, 0, Math.PI * 2);
    ctx.ellipse(-len / 2 + 3, 3.4, 7.4, 7, 0, 0, Math.PI * 2);
    ctx.ellipse(len / 2 - 3, -3.4, 7.4, 7, 0, 0, Math.PI * 2);
    ctx.ellipse(len / 2 - 3, 3.4, 7.4, 7, 0, 0, Math.PI * 2);
    ctx.stroke();
    wetLine(ctx, [[-len / 2 + 12, -2.4], [len / 2 - 12, -2.4]], 'rgba(255,252,236,0.55)', 2, 0.55);
    ctx.restore();
  };
  limb(cx + 76, baseY - 16, -0.24, 62);
  limb(cx + 34, baseY - 10, 0.14, 54);
  limb(cx - 30, baseY - 10, -0.1, 46);
  // leaves & grass
  for (let i = 0; i < 6; i += 1) {
    const r = rng(520 + i);
    leaf(ctx, cx - 96 + r() * 190, baseY - 10 + r() * 16, 22 + r() * 12, 8, r() * 2.6, 4, TONES_JUNGLE[2 + (i % 2)], { alpha: 0.86, vein: false });
  }
  grassBlades(ctx, cx - 104, baseY + 2, 24, 7, 26, 531, [C.leafDark, C.leafMid, C.leaf], { lw: 2.2 });
  grassBlades(ctx, cx + 100, baseY + 2, 24, 7, 24, 533, [C.leafDark, C.leafMid, C.leafLit], { lw: 2.2 });
  finishSprite(ctx, w, h, 234, 0.16);
});

/* ================================================================== */
/* 10. VISITOR CENTER (27)                                             */
/* ================================================================== */

/** Brass / warm sconce or interior accent light. */
function sconce(ctx: C2D, x: number, y: number, s = 10, glowR = 70, color = C.sodium): void {
  fillPath(ctx, (c) => traceRound(c, x - s * 0.7, y - s * 1.5, s * 1.4, s * 1.8, s * 0.3), lin(ctx, x - s, 0, x + s, 0, [[0, C.brassDark], [0.35, C.brass], [0.55, C.brassHi], [0.8, C.brass], [1, '#2e200c']]));
  fillPath(ctx, (c) => traceEllipse(c, x, y - s * 1.9, s * 1.5, s * 0.7), lin(ctx, 0, y - s * 2.6, 0, y - s * 1.2, [[0, '#fff3cc'], [0.45, C.amber], [1, '#b06a26']]));
  glow(ctx, x, y - s * 1.6, glowR, color, 0.72);
  glow(ctx, x, y - s * 1.6, glowR * 0.42, C.gold, 0.82);
  ctx.fillStyle = 'rgba(255,250,232,0.92)';
  ctx.beginPath();
  ctx.ellipse(x - s * 0.3, y - s * 2.1, s * 0.5, s * 0.36, 0.2, 0, Math.PI * 2);
  ctx.fill();
}

/** Framed paleo-art / fossil artwork for interior walls. */
function framedArt(ctx: C2D, x: number, y: number, w: number, h: number, kind: 'skeleton' | 'amber' | 'map' | 'portrait', seed = 1): void {
  // ornate frame
  fillPath(ctx, (c) => traceRound(c, x - 8, y - 8, w + 16, h + 16, 3), lin(ctx, x - 8, y - 8, x + w + 8, y + h + 8, [[0, C.brassHi], [0.22, C.brass], [0.5, C.brassDark], [0.78, C.brass], [1, '#2c1e0a']]));
  strokeTrace(ctx, (c) => traceRound(c, x - 8, y - 8, w + 16, h + 16, 3), 'rgba(8,7,5,0.9)', 3, 1);
  fillPath(ctx, (c) => traceRound(c, x, y, w, h, 2), lin(ctx, 0, y, 0, y + h, [[0, '#1c2a26'], [0.5, '#101c19'], [1, '#081210']]));
  clipTo(ctx, (c) => traceRound(c, x, y, w, h, 2), (c) => {
    if (kind === 'skeleton') {
      // amber-toned dino silhouette in a museum mural
      softEllipse(ctx, x + w * 0.5, y + h * 0.54, w * 0.46, h * 0.42, '#e0a850', 0.34);
      fillPath(ctx, (p) => traceSmooth(p, [[x + w * 0.12, y + h * 0.7], [x + w * 0.24, y + h * 0.54], [x + w * 0.46, y + h * 0.42], [x + w * 0.68, y + h * 0.36], [x + w * 0.82, y + h * 0.3], [x + w * 0.9, y + h * 0.34], [x + w * 0.82, y + h * 0.46], [x + w * 0.6, y + h * 0.52], [x + w * 0.42, y + h * 0.64], [x + w * 0.3, y + h * 0.78], [x + w * 0.2, y + h * 0.82]], true, 0.4), 'rgba(20,14,8,0.84)');
      // ribs & eye glow
      c.strokeStyle = 'rgba(246,222,168,0.72)';
      c.lineWidth = 2.6;
      for (let i = 0; i < 5; i += 1) {
        c.beginPath();
        c.arc(x + w * (0.36 + i * 0.07), y + h * 0.58, h * (0.14 + i * 0.012), Math.PI * 0.2, Math.PI * 1.25);
        c.stroke();
      }
      fillPath(ctx, (p) => traceEllipse(p, x + w * 0.84, y + h * 0.38, 3.4, 3), '#ffe2a0');
      for (let i = 0; i < 8; i += 1) {
        const r = rng(seed * 31 + i);
        ctx.fillStyle = `rgba(255,226,160,${0.2 + r() * 0.3})`;
        c.beginPath();
        c.arc(x + r() * w, y + r() * h, 1 + r() * 2, 0, Math.PI * 2);
        c.fill();
      }
    } else if (kind === 'amber') {
      softEllipse(ctx, x + w * 0.5, y + h * 0.5, w * 0.42, h * 0.4, '#f2b044', 0.6);
      // amber fossil
      fillPath(ctx, (p) => traceBlob(p, x + w * 0.5, y + h * 0.5, w * 0.32, h * 0.34, seed, 0.14, 12), rad(ctx, x + w * 0.42, y + h * 0.4, 2, w * 0.36, [[0, '#fff0b0'], [0.28, '#ffc44a'], [0.62, '#d97a20'], [1, '#5c2a0c']]));
      softEllipse(ctx, x + w * 0.42, y + h * 0.38, w * 0.12, h * 0.1, '#fffbe0', 0.8);
      // insect silhouette
      c.strokeStyle = 'rgba(40,22,8,0.86)';
      c.lineWidth = 2.6;
      c.beginPath();
      c.ellipse(x + w * 0.5, y + h * 0.52, w * 0.1, h * 0.12, 0.4, 0, Math.PI * 2);
      c.stroke();
      c.beginPath();
      c.moveTo(x + w * 0.54, y + h * 0.46);
      c.lineTo(x + w * 0.64, y + h * 0.36);
      c.moveTo(x + w * 0.56, y + h * 0.5);
      c.lineTo(x + w * 0.68, y + h * 0.44);
      c.stroke();
    } else if (kind === 'map') {
      fillPath(ctx, (p) => traceRound(p, x + 8, y + 8, w - 16, h - 16, 2), lin(ctx, 0, y, 0, y + h, [[0, '#e9dcc0'], [0.6, '#cbb98e'], [1, '#8f7c52']]));
      c.strokeStyle = 'rgba(70,52,28,0.7)';
      c.lineWidth = 2;
      for (let i = 0; i < 5; i += 1) {
        c.beginPath();
        c.moveTo(x + 14, y + 16 + i * (h - 32) / 4);
        c.bezierCurveTo(x + w * 0.3, y + 10 + i * (h - 32) / 4, x + w * 0.6, y + 24 + i * (h - 32) / 4, x + w - 14, y + 16 + i * (h - 32) / 4);
        c.stroke();
      }
      c.strokeStyle = 'rgba(160,36,24,0.8)';
      c.setLineDash([6, 5]);
      c.lineWidth = 3;
      c.beginPath();
      c.moveTo(x + w * 0.18, y + h * 0.72);
      c.bezierCurveTo(x + w * 0.36, y + h * 0.5, x + w * 0.56, y + h * 0.6, x + w * 0.78, y + h * 0.3);
      c.stroke();
      c.setLineDash([]);
      fillPath(ctx, (p) => traceEllipse(p, x + w * 0.78, y + h * 0.3, 5, 5), '#a82418');
    } else {
      // framed portrait / founder plaque
      fillPath(ctx, (p) => traceRound(p, x + w * 0.24, y + h * 0.16, w * 0.52, h * 0.68, 4), lin(ctx, 0, y, 0, y + h, [[0, '#d9c89c'], [0.5, '#a89870'], [1, '#5c4e30']]));
      fillPath(ctx, (p) => traceEllipse(p, x + w * 0.5, y + h * 0.44, w * 0.16, h * 0.17), lin(ctx, 0, y + h * 0.26, 0, y + h * 0.6, [[0, '#e8d4ac'], [0.6, '#a88a5c'], [1, '#4a3820']]));
      fillPath(ctx, (p) => traceSmooth(p, [[x + w * 0.34, y + h * 0.8], [x + w * 0.4, y + h * 0.6], [x + w * 0.5, y + h * 0.56], [x + w * 0.6, y + h * 0.6], [x + w * 0.66, y + h * 0.8]], true, 0.4), '#3a2e1c');
    }
    // glass sheen
    ctx.fillStyle = 'rgba(232,244,240,0.12)';
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x + w * 0.4, y);
    c.lineTo(x + w * 0.14, y + h);
    c.lineTo(x, y + h);
    c.closePath();
    c.fill();
    noiseOver(ctx, x, y, w, h, { seed: seed + 9, alpha: 0.26, scale: 1.2, cells: 5 });
  });
}

prop('vc_wall', 680, 390, (ctx, w, h) => {
  const baseY = h * 0.92;
  contactShadow(ctx, w * 0.5, baseY - 6, 320, 18, 0.56);
  // baseboard / stone plinth
  fillPath(ctx, (c) => traceRound(c, 10, baseY - 46, w - 20, 46, 4), lin(ctx, 0, baseY - 46, 0, baseY, [[0, '#8a948c'], [0.3, '#5c6761'], [0.7, '#333d39'], [1, '#121816']]));
  clipTo(ctx, (c) => traceRound(c, 10, baseY - 46, w - 20, 46, 4), (c) => {
    const rr = rng(11);
    for (let i = 0; i < 8; i += 1) {
      softEllipse(ctx, 30 + rr() * 620, baseY - 30 + rr() * 20, 30 + rr() * 40, 8 + rr() * 8, i % 2 ? '#3d5a2c' : '#2a3a34', 0.4);
    }
    noiseOver(ctx, 8, baseY - 48, 664, 50, { seed: 12, alpha: 0.38, scale: 1.4, cells: 5 });
  });
  strokeTrace(ctx, (c) => traceRound(c, 10, baseY - 46, w - 20, 46, 4), 'rgba(6,8,7,0.94)', 3.2, 1);
  // main wall: dark teal-green plaster with subtle vertical fluting
  const wallPts: Pt[] = [[16, 60], [664, 60], [664, baseY - 46], [16, baseY - 46]];
  fillPath(ctx, (c) => tracePoly(c, wallPts, true), lin(ctx, 16, 40, 664, baseY - 40, [[0, '#2b4a42'], [0.24, '#1e3a34'], [0.56, '#152b27'], [0.82, '#0e211e'], [1, '#081512']]));
  clipTo(ctx, (c) => tracePoly(c, wallPts, true), (c) => {
    // vertical fluted panels
    for (let x = 26; x < 664; x += 44) {
      ctx.fillStyle = 'rgba(6,12,11,0.4)';
      ctx.fillRect(x, 64, 4, baseY - 112);
      ctx.fillStyle = 'rgba(190,214,200,0.13)';
      ctx.fillRect(x + 4, 64, 3, baseY - 112);
    }
    // wainscot wood band
    fillPath(ctx, (p) => tracePoly(p, [[16, baseY - 128], [664, baseY - 128], [664, baseY - 46], [16, baseY - 46]], true), lin(ctx, 0, baseY - 128, 0, baseY - 46, [[0, '#8a6a40'], [0.22, '#6a4d2c'], [0.62, '#46301a'], [1, '#1e140c']]));
    for (let x = 20; x < 664; x += 52) {
      c.strokeStyle = 'rgba(12,8,5,0.62)';
      c.lineWidth = 3;
      c.beginPath();
      c.moveTo(x, baseY - 124);
      c.lineTo(x, baseY - 48);
      c.stroke();
      c.strokeStyle = 'rgba(240,210,158,0.22)';
      c.lineWidth = 1.8;
      c.beginPath();
      c.moveTo(x + 4, baseY - 124);
      c.lineTo(x + 4, baseY - 48);
      c.stroke();
    }
    fillPath(ctx, (p) => traceRound(p, 16, baseY - 134, 648, 10, 3), lin(ctx, 0, baseY - 134, 0, baseY - 124, [[0, '#d9b470'], [0.4, '#9a7438'], [0.8, '#4a3418'], [1, '#1e140c']]));
    // brass picture rail
    fillPath(ctx, (p) => traceRound(p, 16, 92, 648, 8, 3), lin(ctx, 0, 92, 0, 100, [[0, C.brassHi], [0.35, C.brass], [0.72, C.brassDark], [1, '#2a1c08']]));
    // framed artworks (tileable midpoint: two frames)
    framedArt(c, 76, 128, 168, 108, 'skeleton', 5);
    framedArt(c, 300, 140, 118, 84, 'amber', 6);
    framedArt(c, 470, 128, 150, 108, 'map', 7);
    // sconces
    sconce(c, 276, 150, 11, 80);
    sconce(c, 446, 150, 11, 80);
    // warm wash & damp
    softEllipse(ctx, 276, 210, 100, 120, C.sodium, 0.2);
    softEllipse(ctx, 446, 210, 100, 120, C.sodium, 0.2);
    softEllipse(ctx, 60, baseY - 50, 66, 24, C.moss, 0.36);
    softEllipse(ctx, 630, baseY - 48, 60, 20, C.moss, 0.32);
    // marble-ish mottling & wet streaks
    for (let i = 0; i < 8; i += 1) {
      const rr = rng(20 + i);
      softEllipse(ctx, 40 + rr() * 600, 70 + rr() * 150, 40 + rr() * 60, 20 + rr() * 30, i % 2 ? '#3c6a5e' : '#0c1c19', 0.22);
    }
    noiseOver(ctx, 14, 56, 652, baseY - 110, { seed: 21, alpha: 0.36, scale: 1.5, cells: 5 });
  });
  // top cornice
  fillPath(ctx, (c) => traceRound(c, 4, 30, w - 8, 40, 6), lin(ctx, 0, 30, 0, 70, [[0, '#a8b4aa'], [0.28, '#6e7c74'], [0.62, '#3d4a45'], [1, '#121a18']]));
  strokeTrace(ctx, (c) => traceRound(c, 4, 30, w - 8, 40, 6), 'rgba(6,8,7,0.94)', 3.6, 1);
  fillPath(ctx, (c) => traceRound(c, 14, 62, w - 28, 12, 4), lin(ctx, 0, 62, 0, 74, [[0, '#d9b470'], [0.35, '#a37a38'], [0.72, '#5a3f1a'], [1, '#221708']]));
  strokeTrace(ctx, (c) => traceRound(c, 14, 62, w - 28, 12, 4), 'rgba(6,8,7,0.9)', 2.6, 1);
  // end pilasters (so wall segments overlap cleanly)
  for (const px of [10, w - 32]) {
    fillPath(ctx, (c) => traceRound(c, px, 66, 22, baseY - 112, 4), lin(ctx, px, 0, px + 22, 0, [[0, '#0e1513'], [0.3, '#4a5c58'], [0.5, '#8a9a94'], [0.74, '#3d4a47'], [1, '#0c1110']]));
    strokeTrace(ctx, (c) => traceRound(c, px, 66, 22, baseY - 112, 4), 'rgba(6,8,7,0.92)', 2.8, 1);
  }
  strokeTrace(ctx, (c) => tracePoly(c, wallPts, true), 'rgba(6,8,7,0.94)', 3.6, 1);
  finishSprite(ctx, w, h, 241, 0.16);
});

prop('vc_glass', 490, 390, (ctx, w, h) => {
  const baseY = h * 0.92;
  contactShadow(ctx, w * 0.5, baseY - 6, 230, 16, 0.5);
  // stone sill
  fillPath(ctx, (c) => traceRound(c, 8, baseY - 34, w - 16, 34, 4), lin(ctx, 0, baseY - 34, 0, baseY, [[0, '#8a948c'], [0.3, '#5c6761'], [0.7, '#333d39'], [1, '#121816']]));
  strokeTrace(ctx, (c) => traceRound(c, 8, baseY - 34, w - 16, 34, 4), 'rgba(6,8,7,0.94)', 3.2, 1);
  // glass wall
  const glassPts: Pt[] = [[26, 40], [w - 26, 40], [w - 26, baseY - 36], [26, baseY - 36]];
  fillPath(ctx, (c) => tracePoly(c, glassPts, true), lin(ctx, 20, 30, w - 20, baseY, [[0, '#1e3e42'], [0.3, '#142c30'], [0.62, '#0c1e22'], [1, '#081315']]));
  clipTo(ctx, (c) => tracePoly(c, glassPts, true), (c) => {
    // night reflections: sky gradient & interior amber glow
    const sky = c.createLinearGradient(0, 40, 0, baseY - 36);
    sky.addColorStop(0, 'rgba(86,120,128,0.5)');
    sky.addColorStop(0.45, 'rgba(30,58,66,0.32)');
    sky.addColorStop(1, 'rgba(8,16,18,0.1)');
    ctx.fillStyle = sky;
    ctx.fillRect(24, 40, w - 48, baseY - 76);
    softEllipse(ctx, w * 0.3, baseY - 140, 90, 110, C.sodium, 0.34);
    softEllipse(ctx, w * 0.72, baseY - 110, 80, 90, C.amberDeep, 0.26);
    // tree/frond silhouettes outside
    for (let i = 0; i < 7; i += 1) {
      const r = rng(31 + i);
      const bx = 40 + r() * (w - 80);
      c.strokeStyle = 'rgba(6,14,12,0.72)';
      c.lineWidth = 5 + r() * 4;
      c.beginPath();
      c.moveTo(bx, baseY - 40);
      c.quadraticCurveTo(bx + 12 - r() * 24, baseY - 130, bx + (r() - 0.5) * 50, baseY - 200 - r() * 40);
      c.stroke();
      for (let k = 0; k < 4; k += 1) {
        c.strokeStyle = 'rgba(8,20,16,0.66)';
        c.lineWidth = 4;
        c.beginPath();
        c.moveTo(bx + (r() - 0.5) * 30, baseY - 90 - k * 22);
        c.quadraticCurveTo(bx + 30 + r() * 30, baseY - 110 - k * 22, bx + 46 + r() * 24, baseY - 96 - k * 26);
        c.stroke();
      }
    }
    // rain streaks & droplets
    const rr = rng(33);
    for (let i = 0; i < 46; i += 1) {
      const sx = 26 + rr() * (w - 52);
      const sy = 40 + rr() * (baseY - 90);
      const len = 14 + rr() * 46;
      c.strokeStyle = `rgba(214,236,240,${0.12 + rr() * 0.26})`;
      c.lineWidth = 1.2 + rr() * 2;
      c.beginPath();
      c.moveTo(sx, sy);
      c.lineTo(sx - 3 - rr() * 3, sy + len);
      c.stroke();
      ctx.fillStyle = `rgba(230,246,246,${0.3 + rr() * 0.4})`;
      c.beginPath();
      c.ellipse(sx - 2, sy + len, 1.6 + rr() * 1.6, 2.4 + rr() * 1.6, 0.2, 0, Math.PI * 2);
      c.fill();
    }
    // crack
    c.strokeStyle = 'rgba(232,246,246,0.72)';
    c.lineWidth = 2.2;
    c.beginPath();
    c.moveTo(w * 0.62, 78);
    c.lineTo(w * 0.58, 130);
    c.lineTo(w * 0.64, 168);
    c.lineTo(w * 0.6, 214);
    c.moveTo(w * 0.58, 130);
    c.lineTo(w * 0.5, 150);
    c.moveTo(w * 0.64, 168);
    c.lineTo(w * 0.72, 176);
    c.stroke();
    // diagonal sheen
    ctx.fillStyle = 'rgba(230,246,244,0.1)';
    c.beginPath();
    c.moveTo(60, 40);
    c.lineTo(150, 40);
    c.lineTo(70, baseY - 36);
    c.lineTo(26, baseY - 36);
    c.lineTo(26, 90);
    c.closePath();
    c.fill();
    c.beginPath();
    c.moveTo(210, 40);
    c.lineTo(250, 40);
    c.lineTo(160, baseY - 36);
    c.lineTo(120, baseY - 36);
    c.closePath();
    c.fill();
    noiseOver(ctx, 24, 38, w - 48, baseY - 74, { seed: 34, alpha: 0.26, scale: 1.5, cells: 5 });
  });
  strokeTrace(ctx, (c) => tracePoly(c, glassPts, true), 'rgba(6,9,9,0.94)', 4, 1);
  // steel mullions
  for (const mx of [26, 150, 282, 414, w - 26]) {
    fillPath(ctx, (c) => traceRound(c, mx - 8, 36, 16, baseY - 68, 3), lin(ctx, mx - 8, 0, mx + 8, 0, [[0, '#0c1212'], [0.28, '#3d4a47'], [0.5, '#8a9a94'], [0.72, '#3d4a47'], [1, '#0a0f0e']]));
    strokeTrace(ctx, (c) => traceRound(c, mx - 8, 36, 16, baseY - 68, 3), 'rgba(5,8,7,0.94)', 2.6, 1);
    wetLine(ctx, [[mx - 3, 54], [mx - 3, baseY - 54]], 'rgba(238,248,244,0.46)', 2.2, 0.58);
  }
  // transom rail
  fillPath(ctx, (c) => traceRound(c, 22, 92, w - 44, 14, 4), lin(ctx, 0, 92, 0, 106, [[0, '#aab8b2'], [0.35, '#5c6b67'], [0.72, '#2a3331'], [1, '#0c1110']]));
  strokeTrace(ctx, (c) => traceRound(c, 22, 92, w - 44, 14, 4), 'rgba(5,8,7,0.92)', 2.8, 1);
  // top frame
  fillPath(ctx, (c) => traceRound(c, 12, 22, w - 24, 28, 5), lin(ctx, 0, 22, 0, 50, [[0, '#aab8b2'], [0.32, '#5c6b67'], [0.68, '#2a3331'], [1, '#0c1110']]));
  strokeTrace(ctx, (c) => traceRound(c, 12, 22, w - 24, 28, 5), 'rgba(5,8,7,0.94)', 3.2, 1);
  // red alarm strip reflection on the glass
  softEllipse(ctx, w * 0.78, 120, 40, 30, C.red, 0.34);
  // small decal on the glass
  fillPath(ctx, (c) => traceEllipse(c, 214, 160, 22, 22), 'rgba(217,176,60,0.82)');
  strokeTrace(ctx, (c) => traceEllipse(c, 214, 160, 22, 22), 'rgba(16,14,8,0.86)', 2.6, 1);
  textAt(ctx, 'N', 214, 161, 24, '#1a160c', { font: F_EN_SERIF, weight: 800 });
  finishSprite(ctx, w, h, 242, 0.16);
});

prop('vc_pillar', 270, 440, (ctx, w, h) => {
  const baseY = h * 0.92;
  contactShadow(ctx, 135, baseY - 6, 84, 16, 0.58);
  // plinth
  fillPath(ctx, (c) => traceRound(c, 58, baseY - 44, 154, 44, 6), lin(ctx, 0, baseY - 44, 0, baseY, [[0, '#9aa49c'], [0.3, '#68736c'], [0.68, '#3a4540'], [1, '#141b19']]));
  clipTo(ctx, (c) => traceRound(c, 58, baseY - 44, 154, 44, 6), (c) => {
    noiseOver(ctx, 56, baseY - 46, 158, 48, { seed: 31, alpha: 0.38, scale: 1.3, cells: 5 });
    for (let i = 0; i < 4; i += 1) softEllipse(ctx, 76 + i * 36, baseY - 38, 16, 6, C.moss, 0.5);
  });
  strokeTrace(ctx, (c) => traceRound(c, 58, baseY - 44, 154, 44, 6), 'rgba(6,8,7,0.94)', 3.2, 1);
  // shaft: fluted stone with brass bands and wood panel
  const shaftPts: Pt[] = [[82, baseY - 44], [88, 136], [92, 108], [178, 108], [182, 136], [188, baseY - 44]];
  fillPath(ctx, (c) => tracePoly(c, shaftPts, true), lin(ctx, 82, 0, 188, 0, [[0, '#121a18'], [0.16, '#3d4a45'], [0.34, '#7d8a82'], [0.48, '#b2bcb0'], [0.62, '#6e7b74'], [0.82, '#333f3b'], [1, '#0c1211']]));
  clipTo(ctx, (c) => tracePoly(c, shaftPts, true), (c) => {
    // flutes
    for (let i = 0; i < 6; i += 1) {
      const fx = 96 + i * 14;
      ctx.fillStyle = 'rgba(6,10,9,0.44)';
      ctx.fillRect(fx, 130, 6, baseY - 190);
      ctx.fillStyle = 'rgba(230,236,224,0.24)';
      ctx.fillRect(fx + 6, 130, 3, baseY - 190);
    }
    // dark wood medallion band with brass frame
    fillPath(ctx, (p) => traceRound(p, 86, 196, 98, 132, 8), lin(ctx, 86, 0, 184, 0, [[0, '#2a1c10'], [0.3, '#5c4022'], [0.5, '#8a6538'], [0.72, '#4a321a'], [1, '#1a110a']]));
    strokeTrace(ctx, (p) => traceRound(c, 86, 196, 98, 132, 8), 'rgba(8,7,5,0.92)', 3, 1);
    // brass medallion with original dino emblem (theropod skull silhouette)
    fillPath(ctx, (p) => traceEllipse(p, 135, 262, 34, 38), rad(ctx, 128, 250, 2, 44, [[0, '#fff0bc'], [0.4, C.brassLit], [0.75, C.brass], [1, '#3a280e']]));
    strokeTrace(ctx, (p) => traceEllipse(p, 135, 262, 34, 38), 'rgba(16,12,6,0.92)', 3.4, 1);
    fillPath(ctx, (p) => traceSmooth(p, [[118, 272], [112, 258], [122, 244], [140, 240], [154, 248], [158, 262], [150, 274], [134, 278], [126, 288], [120, 282]], true, 0.36), '#2a1e0c');
    fillPath(ctx, (p) => traceEllipse(p, 146, 256, 5, 4.4), '#ffe9b0');
    for (let i = 0; i < 4; i += 1) fillPath(ctx, (p) => tracePoly(p, [[128 + i * 5.4, 272], [130.6 + i * 5.4, 280], [133 + i * 5.4, 271]], true), '#1a1206');
    // brass rings
    for (const ry of [150, 180, 336]) {
      fillPath(ctx, (p) => traceRound(p, 84, ry, 102, 12, 4), lin(ctx, 0, ry, 0, ry + 12, [[0, '#fff0bc'], [0.3, C.brassLit], [0.62, C.brass], [0.86, C.brassDark], [1, '#2a1c08']]));
      strokeTrace(ctx, (p) => traceRound(p, 84, ry, 102, 12, 4), 'rgba(8,7,5,0.92)', 2.6, 1);
      softEllipse(ctx, 110, ry + 4, 30, 4, '#fff8d8', 0.5);
    }
    // warm uplight from below & cool top light
    softEllipse(ctx, 135, 310, 60, 46, C.sodium, 0.3);
    softEllipse(ctx, 118, 140, 30, 40, '#e6f0e6', 0.26);
    // stone mottling & damp
    for (let i = 0; i < 8; i += 1) {
      const rr = rng(41 + i);
      softEllipse(ctx, 90 + rr() * 90, 120 + rr() * 300, 14 + rr() * 18, 24 + rr() * 30, i % 2 ? '#3c4a44' : '#dfe6da', 0.16);
    }
    softEllipse(ctx, 100, baseY - 64, 26, 16, C.moss, 0.44);
    noiseOver(ctx, 80, 104, 112, baseY - 150, { seed: 42, alpha: 0.38, scale: 1.2, cells: 5 });
  });
  strokeTrace(ctx, (c) => tracePoly(c, shaftPts, true), 'rgba(6,8,7,0.94)', 4, 1);
  // capital
  fillPath(ctx, (c) => traceSmooth(c, [[74, 112], [82, 84], [100, 68], [170, 68], [188, 84], [196, 112]], true, 0.2), lin(ctx, 80, 68, 190, 112, [[0, '#c4ccc0'], [0.3, '#8a948c'], [0.62, '#59645e'], [0.86, '#2c3532'], [1, '#121816']]));
  clipTo(ctx, (c) => traceSmooth(c, [[74, 112], [82, 84], [100, 68], [170, 68], [188, 84], [196, 112]], true, 0.2), (c) => {
    for (let x = 86; x < 186; x += 13) {
      ctx.fillStyle = 'rgba(8,12,11,0.44)';
      ctx.fillRect(x, 70, 4, 42);
      ctx.fillStyle = 'rgba(240,244,232,0.22)';
      ctx.fillRect(x + 4, 70, 2.4, 42);
    }
    noiseOver(ctx, 72, 66, 128, 48, { seed: 43, alpha: 0.36, scale: 1.1, cells: 5 });
    wetLine(ctx, [[88, 78], [128, 72], [172, 76]], 'rgba(246,250,240,0.52)', 2.4, 0.58);
  });
  strokeTrace(ctx, (c) => traceSmooth(c, [[74, 112], [82, 84], [100, 68], [170, 68], [188, 84], [196, 112]], true, 0.2), 'rgba(6,8,7,0.94)', 3.6, 1);
  fillPath(ctx, (c) => traceRound(c, 70, 60, 130, 14, 5), lin(ctx, 0, 60, 0, 74, [[0, '#c4ccc0'], [0.4, '#6e7b74'], [0.8, '#2c3532'], [1, '#101615']]));
  strokeTrace(ctx, (c) => traceRound(c, 70, 60, 130, 14, 5), 'rgba(6,8,7,0.94)', 3, 1);
  // warm glow at the base
  glow(ctx, 135, 330, 78, C.sodium, 0.34);
  finishSprite(ctx, w, h, 243, 0.16);
});

prop('vc_banner', 200, 340, (ctx, w, h) => {
  const baseY = h * 0.92;
  // rod & finials
  fillPath(ctx, (c) => traceRound(c, 12, 26, 176, 12, 5), lin(ctx, 0, 26, 0, 38, [[0, '#fff0bc'], [0.28, C.brassLit], [0.55, C.brass], [0.8, C.brassDark], [1, '#2a1c08']]));
  strokeTrace(ctx, (c) => traceRound(c, 12, 26, 176, 12, 5), 'rgba(8,7,5,0.92)', 2.8, 1);
  for (const fx of [10, 190]) {
    fillPath(ctx, (c) => traceEllipse(c, fx, 32, 9, 9), rad(ctx, fx - 3, 29, 1, 11, [[0, '#fff0bc'], [0.4, C.brassLit], [0.8, C.brassDark], [1, '#2a1c08']]));
    strokeTrace(ctx, (c) => traceEllipse(c, fx, 32, 9, 9), 'rgba(8,7,5,0.92)', 2.4, 1);
  }
  // banner cloth (slight sway, swallowtail bottom)
  const clothPts: Pt[] = [[30, 42], [170, 42], [176, 268], [154, 288], [134, 306], [100, 330], [66, 306], [46, 288], [26, 268]];
  fillPath(ctx, (c) => traceSmooth(c, clothPts, true, 0.18), lin(ctx, 28, 42, 176, 320, [[0, '#2c6a58'], [0.24, '#1e4f42'], [0.52, '#143a31'], [0.78, '#0c2822'], [1, '#061613']]));
  clipTo(ctx, (c) => traceSmooth(c, clothPts, true, 0.18), (c) => {
    // vertical folds
    for (let i = 0; i < 6; i += 1) {
      const fx = 44 + i * 24;
      const g = c.createLinearGradient(fx - 12, 0, fx + 12, 0);
      g.addColorStop(0, 'rgba(4,10,8,0)');
      g.addColorStop(0.45, 'rgba(4,10,8,0.46)');
      g.addColorStop(0.7, 'rgba(210,236,216,0.16)');
      g.addColorStop(1, 'rgba(4,10,8,0)');
      ctx.fillStyle = g;
      ctx.fillRect(fx - 12, 42, 24, 290);
    }
    // gold border
    c.strokeStyle = 'rgba(224,180,81,0.88)';
    c.lineWidth = 5;
    c.beginPath();
    c.moveTo(44, 56);
    c.lineTo(44, 272);
    c.lineTo(68, 294);
    c.lineTo(100, 314);
    c.lineTo(132, 294);
    c.lineTo(156, 272);
    c.lineTo(156, 56);
    c.stroke();
    c.strokeStyle = 'rgba(255,230,160,0.36)';
    c.lineWidth = 1.8;
    c.beginPath();
    c.moveTo(48, 60);
    c.lineTo(48, 270);
    c.stroke();
    // emblem: amber medallion with theropod skull
    fillPath(ctx, (p) => traceEllipse(p, 100, 120, 40, 40), rad(ctx, 92, 110, 2, 50, [[0, '#fff0bc'], [0.36, C.brassLit], [0.72, C.brass], [1, '#3a280e']]));
    c.strokeStyle = 'rgba(26,18,8,0.92)';
    c.lineWidth = 4;
    c.beginPath();
    c.ellipse(100, 120, 40, 40, 0, 0, Math.PI * 2);
    c.stroke();
    c.strokeStyle = 'rgba(255,240,190,0.44)';
    c.lineWidth = 2;
    c.beginPath();
    c.ellipse(100, 120, 35, 35, 0, 0, Math.PI * 2);
    c.stroke();
    // skull silhouette
    fillPath(ctx, (p) => traceSmooth(p, [[82, 132], [76, 118], [86, 104], [104, 100], [118, 108], [122, 122], [114, 134], [98, 138], [90, 148], [84, 142]], true, 0.36), '#241a0c');
    fillPath(ctx, (p) => traceEllipse(p, 110, 116, 5, 4.4), '#ffe9b0');
    for (let i = 0; i < 4; i += 1) fillPath(ctx, (p) => tracePoly(p, [[92 + i * 5.6, 132], [94.6 + i * 5.6, 140], [97 + i * 5.6, 131]], true), '#1a1206');
    // text
    textAt(ctx, 'NUBLAR', 100, 190, 22, '#f2e2b4', { spacing: 4.4, stroke: 'rgba(8,14,10,0.85)', lw: 3.4 });
    textAt(ctx, '游客中心', 100, 222, 26, '#f6edd6', { font: F_CN_SERIF, weight: 800, spacing: 3, stroke: 'rgba(8,14,10,0.85)', lw: 3.4 });
    textAt(ctx, 'VISITOR CENTER', 100, 246, 9.4, '#f2b85c', { spacing: 2.6, font: F_EN_SANS, weight: 700, stroke: 'rgba(8,14,10,0.8)', lw: 2.4 });
    // rain-wet sheen & grime
    wetLine(ctx, [[52, 64], [52, 200]], 'rgba(230,246,232,0.34)', 3, 0.5);
    softEllipse(ctx, 140, 280, 40, 30, '#08120f', 0.5);
    noiseOver(ctx, 26, 40, 150, 290, { seed: 51, alpha: 0.36, scale: 1.2, cells: 5 });
  });
  strokeTrace(ctx, (c) => traceSmooth(c, clothPts, true, 0.18), 'rgba(6,8,7,0.94)', 3.8, 1);
  // gold fringe at the bottom
  for (let i = 0; i < 12; i += 1) {
    const t = i / 11;
    const x = lerp(62, 138, t);
    const y = 302 + Math.sin(t * Math.PI) * 22;
    ctx.strokeStyle = i % 2 ? C.brassLit : C.brass;
    ctx.lineWidth = 3.4;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + (t - 0.5) * 8, y + 16);
    ctx.stroke();
  }
  // hanging rings
  for (const rx of [52, 100, 148]) {
    ctx.strokeStyle = C.brassLit;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(rx, 42, 7, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(16,12,6,0.85)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(rx, 42, 7, 0, Math.PI * 2);
    ctx.stroke();
  }
  void baseY;
  finishSprite(ctx, w, h, 244, 0.15);
});

prop('vc_desk', 430, 245, (ctx, w, h) => {
  const baseY = h * 0.92;
  contactShadow(ctx, w * 0.5, baseY - 6, 190, 20, 0.62);
  // floor mat / stone base
  fillPath(ctx, (c) => traceRound(c, 22, baseY - 28, w - 44, 28, 6), lin(ctx, 0, baseY - 28, 0, baseY, [[0, '#4a5650'], [0.5, '#2c3532'], [1, '#0e1412']]));
  // desk body: curved front, dark walnut + brass inlay
  const deskPts: Pt[] = [[34, baseY - 26], [40, 122], [80, 100], [350, 100], [390, 122], [396, baseY - 26]];
  fillPath(ctx, (c) => traceSmooth(c, deskPts, true, 0.16), lin(ctx, 40, 100, 390, baseY, [[0, '#a07a48'], [0.2, '#6d4e2a'], [0.46, '#4a3420'], [0.74, '#2e2014'], [1, '#140e09']]));
  clipTo(ctx, (c) => traceSmooth(c, deskPts, true, 0.16), (c) => {
    // panel mouldings
    for (const [px, pw] of [[66, 70], [150, 96], [260, 96], [370, 70]] as const) {
      c.strokeStyle = 'rgba(10,7,4,0.72)';
      c.lineWidth = 5;
      c.beginPath();
      c.roundRect(px, 138, pw, 94, 8);
      c.stroke();
      c.strokeStyle = 'rgba(240,210,158,0.28)';
      c.lineWidth = 2;
      c.beginPath();
      c.roundRect(px + 5, 143, pw - 10, 84, 6);
      c.stroke();
    }
    // brass inlay line
    fillPath(ctx, (p) => traceRound(p, 44, 192, 342, 7, 3), lin(ctx, 0, 192, 0, 199, [[0, '#fff0bc'], [0.35, C.brassLit], [0.7, C.brass], [1, '#3a280e']]));
    // front sign plate
    fillPath(ctx, (p) => traceRound(p, 132, 154, 168, 56, 6), lin(ctx, 0, 154, 0, 210, [[0, '#1e443c'], [0.4, '#143430'], [0.8, '#0b201d'], [1, '#06100e']]));
    c.strokeStyle = 'rgba(224,180,81,0.92)';
    c.lineWidth = 3.4;
    c.beginPath();
    c.roundRect(136, 158, 160, 48, 4);
    c.stroke();
    textAt(ctx, '游客中心', 216, 176, 22, '#f6edd6', { font: F_CN_SERIF, weight: 800, spacing: 4 });
    textAt(ctx, 'VISITOR CENTER', 216, 194, 8.4, '#f2b85c', { spacing: 2.6, font: F_EN_SANS, weight: 700 });
    // wood grain & damp
    const rr = rng(61);
    for (let i = 0; i < 16; i += 1) {
      c.strokeStyle = rr() > 0.5 ? 'rgba(240,214,164,0.14)' : 'rgba(8,6,4,0.32)';
      c.lineWidth = 1 + rr() * 1.8;
      const y = 112 + rr() * 180;
      c.beginPath();
      c.moveTo(44, y);
      c.bezierCurveTo(120, y + 4, 220, y - 4, 388, y + 2);
      c.stroke();
    }
    softEllipse(ctx, 70, baseY - 24, 40, 16, C.moss, 0.3);
    noiseOver(ctx, 32, 98, 372, baseY - 120, { seed: 62, alpha: 0.38, scale: 1.5, cells: 5 });
  });
  strokeTrace(ctx, (c) => traceSmooth(c, deskPts, true, 0.16), 'rgba(8,6,4,0.94)', 4, 1);
  // stone top with overhang
  fillPath(ctx, (c) => traceSmooth(c, [[26, 100], [44, 74], [86, 56], [344, 56], [386, 74], [404, 100], [396, 116], [34, 116]], true, 0.16), lin(ctx, 40, 54, 390, 118, [[0, '#e6e0cc'], [0.24, '#b8b19a'], [0.55, '#7d7a68'], [0.82, '#4a4a40'], [1, '#22241f']]));
  clipTo(ctx, (c) => traceSmooth(c, [[26, 100], [44, 74], [86, 56], [344, 56], [386, 74], [404, 100], [396, 116], [34, 116]], true, 0.16), (c) => {
    // marble veins
    const rr = rng(63);
    for (let i = 0; i < 7; i += 1) {
      c.strokeStyle = `rgba(60,62,56,${0.22 + rr() * 0.2})`;
      c.lineWidth = 1.4 + rr() * 1.6;
      c.beginPath();
      c.moveTo(44 + rr() * 80, 62 + rr() * 40);
      c.bezierCurveTo(140 + rr() * 60, 60 + rr() * 44, 240 + rr() * 60, 58 + rr() * 44, 380 - rr() * 40, 64 + rr() * 40);
      c.stroke();
    }
    softEllipse(ctx, 150, 74, 100, 12, '#fffdf2', 0.42);
    softEllipse(ctx, 210, 106, 170, 10, C.sodium, 0.22);
    noiseOver(ctx, 24, 54, 382, 64, { seed: 64, alpha: 0.3, scale: 1.2, cells: 5 });
    // brass edge strip
    ctx.fillStyle = 'rgba(224,180,81,0.72)';
    ctx.fillRect(34, 112, 360, 3.6);
  });
  strokeTrace(ctx, (c) => traceSmooth(c, [[26, 100], [44, 74], [86, 56], [344, 56], [386, 74], [404, 100], [396, 116], [34, 116]], true, 0.16), 'rgba(8,7,5,0.94)', 3.6, 1);

  // ---- desk items ----
  // brass desk lamp
  fillPath(ctx, (c) => traceRound(c, 76, 76, 34, 10, 4), lin(ctx, 0, 76, 0, 86, [[0, '#fff0bc'], [0.4, C.brassLit], [0.8, C.brassDark], [1, '#2a1c08']]));
  drawBranch(ctx, [[92, 78], [96, 58], [112, 40], [132, 34]], 4.6, 3.6, { base: C.brass, dark: C.brassDark, hi: C.brassHi, bark: 0.2, seed: 5, moss: 0 });
  fillPath(ctx, (c) => traceSmooth(c, [[112, 34], [146, 26], [160, 40], [150, 60], [126, 58]], true, 0.4), lin(ctx, 120, 24, 160, 62, [[0, '#fff0bc'], [0.35, C.brassLit], [0.7, C.brass], [1, '#3a280e']]));
  fillPath(ctx, (c) => traceEllipse(c, 140, 58, 18, 8), rad(ctx, 138, 56, 1, 22, [[0, '#fffbe8'], [0.45, C.amber], [0.85, '#e08a30'], [1, '#6a3410']]));
  glow(ctx, 140, 64, 74, C.sodium, 0.78);
  glow(ctx, 140, 64, 34, C.gold, 0.84);
  // bell
  fillPath(ctx, (c) => traceSmooth(c, [[318, 88], [322, 74], [332, 66], [342, 74], [346, 88], [336, 92], [328, 92]], true, 0.4), lin(ctx, 318, 64, 346, 92, [[0, '#fff0bc'], [0.4, C.brassLit], [0.8, C.brass], [1, '#3a280e']]));
  fillPath(ctx, (c) => traceEllipse(c, 332, 66, 5, 4), '#fff0bc');
  strokeTrace(ctx, (c) => traceSmooth(c, [[318, 88], [322, 74], [332, 66], [342, 74], [346, 88], [336, 92], [328, 92]], true, 0.4), 'rgba(8,7,5,0.9)', 2.4, 1);
  // brochures & map stack
  fillPath(ctx, (c) => tracePoly(c, [[232, 92], [296, 88], [304, 104], [240, 108]], true), lin(ctx, 0, 88, 0, 108, [[0, '#f2ecd8'], [0.6, '#cfc4a4'], [1, '#8a8264']]));
  fillPath(ctx, (c) => tracePoly(c, [[238, 96], [294, 93], [298, 100], [242, 103]], true), '#1e5a4c');
  textAt(ctx, 'PARK MAP', 268, 99, 6.4, '#ffe2a0', { spacing: 1.4, font: F_EN_SANS, weight: 700 });
  strokeTrace(ctx, (c) => tracePoly(c, [[232, 92], [296, 88], [304, 104], [240, 108]], true), 'rgba(8,7,5,0.86)', 2.2, 1);
  // small terminal / phone
  fillPath(ctx, (c) => traceRound(c, 74, 88, 44, 18, 4), lin(ctx, 0, 88, 0, 106, [[0, '#3d4a47'], [0.5, '#1a2422'], [1, '#0a0f0e']]));
  fillPath(ctx, (c) => traceRound(c, 80, 92, 32, 10, 3), 'rgba(120,200,180,0.42)');
  // key rack on the front? no — small nameplate & papers
  fillPath(ctx, (c) => traceRound(c, 90, 104, 56, 10, 3), lin(ctx, 0, 104, 0, 114, [[0, '#f6f0dc'], [1, '#b8ae90']]));
  fillPath(ctx, (c) => traceRound(c, 96, 100, 40, 8, 3), lin(ctx, 0, 100, 0, 108, [[0, '#f6f0dc'], [1, '#c4ba9c']]));
  // mug
  fillPath(ctx, (c) => traceRound(c, 350, 80, 24, 24, 5), lin(ctx, 350, 0, 374, 0, [[0, '#f2ecda'], [0.35, '#d2c8ac'], [0.7, '#8a8268'], [1, '#3a3628']]));
  fillPath(ctx, (c) => traceEllipse(c, 362, 82, 10, 4), '#2a1a0e');
  ctx.strokeStyle = '#c4b896';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(376, 92, 8, -1.2, 1.2);
  ctx.stroke();
  // small poinsettia / plant bowl
  fillPath(ctx, (c) => traceRound(c, 46, 84, 28, 14, 5), lin(ctx, 0, 84, 0, 98, [[0, C.brassLit], [0.5, C.brass], [1, C.brassDark]]));
  for (let i = 0; i < 7; i += 1) {
    const r = rng(70 + i);
    leaf(ctx, 60 + (i - 3) * 3, 86, 22 + r() * 10, 8, -1.4 + r() * 1.4, 4, TONES_JUNGLE[3 + (i % 2)], { alpha: 0.95 });
  }
  // warm reflection on the top & front
  softEllipse(ctx, 140, 100, 70, 12, C.sodium, 0.34);
  // grass? no. floor reflection glow
  softEllipse(ctx, 216, baseY - 8, 140, 10, C.sodium, 0.22);
  finishSprite(ctx, w, h, 245, 0.16);
});

prop('vc_sofa', 350, 215, (ctx, w, h) => {
  const baseY = h * 0.92;
  contactShadow(ctx, w * 0.5, baseY - 6, 148, 18, 0.62);
  // backrest & arms first (behind)
  // back cushions (two big + rolled top)
  for (const [bx, bw] of [[66, 100], [176, 100]] as const) {
    fillPath(ctx, (c) => traceSmooth(c, [[bx, 146], [bx - 4, 74], [bx + 14, 52], [bx + bw - 12, 50], [bx + bw + 4, 70], [bx + bw, 146]], true, 0.4), lin(ctx, bx, 48, bx + bw, 148, [[0, '#4a8a70'], [0.24, '#2e6a54'], [0.56, '#1c4a3a'], [0.82, '#102e24'], [1, '#081a15']]));
    clipTo(ctx, (c) => traceSmooth(c, [[bx, 146], [bx - 4, 74], [bx + 14, 52], [bx + bw - 12, 50], [bx + bw + 4, 70], [bx + bw, 146]], true, 0.4), (c) => {
      // button tufting
      for (let i = 0; i < 3; i += 1) {
        const px = bx + 18 + i * 32;
        const py = 88 + (i % 2) * 14;
        softEllipse(ctx, px, py, 16, 10, '#0a1f19', 0.6);
        rivets(ctx, [[px, py]], 3.2);
        c.strokeStyle = 'rgba(8,20,16,0.56)';
        c.lineWidth = 2;
        c.beginPath();
        c.moveTo(px, py);
        c.lineTo(px - 16, py + 20);
        c.moveTo(px, py);
        c.lineTo(px + 16, py + 20);
        c.stroke();
      }
      // leather sheen
      softEllipse(ctx, bx + 30, 64, 34, 12, '#c4f0d6', 0.26);
      wetLine(ctx, [[bx + 12, 62], [bx + 36, 56], [bx + bw - 18, 58]], 'rgba(230,250,240,0.46)', 2.6, 0.56);
      noiseOver(ctx, bx - 6, 46, bw + 12, 104, { seed: 81 + bx, alpha: 0.34, scale: 1.1, cells: 5 });
    });
    strokeTrace(ctx, (c) => traceSmooth(c, [[bx, 146], [bx - 4, 74], [bx + 14, 52], [bx + bw - 12, 50], [bx + bw + 4, 70], [bx + bw, 146]], true, 0.4), 'rgba(6,9,8,0.94)', 3.6, 1);
  }
  // arms: rolled leather
  const arm = (x0: number, flip: boolean) => {
    const pts: Pt[] = flip
      ? [[x0 + 44, 158], [x0 + 48, 98], [x0 + 36, 76], [x0 + 16, 80], [x0 + 8, 108], [x0 + 6, 158]]
      : [[x0, 158], [x0 - 2, 98], [x0 + 10, 76], [x0 + 30, 80], [x0 + 40, 108], [x0 + 44, 158]];
    fillPath(ctx, (c) => traceSmooth(c, pts, true, 0.42), lin(ctx, x0, 74, x0 + 44, 160, [[0, '#5aa082'], [0.26, '#387a60'], [0.58, '#225a46'], [0.84, '#123628'], [1, '#081c16']]));
    clipTo(ctx, (c) => traceSmooth(c, pts, true, 0.42), (c) => {
      softEllipse(ctx, x0 + 20, 92, 16, 12, '#d4f6e0', 0.32);
      c.strokeStyle = 'rgba(8,20,16,0.56)';
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(x0 + 8, 104);
      c.lineTo(x0 + 36, 104);
      c.stroke();
      noiseOver(ctx, x0 - 6, 70, 60, 96, { seed: 83 + x0, alpha: 0.32, scale: 1, cells: 5 });
    });
    strokeTrace(ctx, (c) => traceSmooth(c, pts, true, 0.42), 'rgba(6,9,8,0.94)', 3.8, 1);
    // brass studs along the front arm
    for (let i = 0; i < 5; i += 1) rivets(ctx, [[x0 + (flip ? 14 : 30), 116 + i * 9]], 2.6);
  };
  arm(22, false);
  arm(284, true);
  // seat cushions
  for (const [sx, sw] of [[60, 104], [168, 104]] as const) {
    fillPath(ctx, (c) => traceSmooth(c, [[sx, 166], [sx - 2, 132], [sx + 16, 118], [sx + sw - 16, 118], [sx + sw + 2, 132], [sx + sw, 166], [sx + sw - 12, 174], [sx + 12, 174]], true, 0.4), lin(ctx, sx, 118, sx + sw, 176, [[0, '#63aa8a'], [0.26, '#3e8468'], [0.58, '#28624c'], [0.84, '#153c2d'], [1, '#0a2019']]));
    clipTo(ctx, (c) => traceSmooth(c, [[sx, 166], [sx - 2, 132], [sx + 16, 118], [sx + sw - 16, 118], [sx + sw + 2, 132], [sx + sw, 166], [sx + sw - 12, 174], [sx + 12, 174]], true, 0.4), (c) => {
      softEllipse(ctx, sx + 40, 134, 40, 12, '#d4f6e0', 0.3);
      softEllipse(ctx, sx + sw * 0.55, 162, 46, 12, '#081a15', 0.5);
      wetLine(ctx, [[sx + 14, 132], [sx + 46, 124], [sx + sw - 16, 126]], 'rgba(230,250,240,0.42)', 2.6, 0.54);
      noiseOver(ctx, sx - 4, 116, sw + 8, 62, { seed: 85 + sx, alpha: 0.34, scale: 1, cells: 5 });
    });
    strokeTrace(ctx, (c) => traceSmooth(c, [[sx, 166], [sx - 2, 132], [sx + 16, 118], [sx + sw - 16, 118], [sx + sw + 2, 132], [sx + sw, 166], [sx + sw - 12, 174], [sx + 12, 174]], true, 0.4), 'rgba(6,9,8,0.94)', 3.6, 1);
  }
  // front apron
  fillPath(ctx, (c) => traceRound(c, 52, 164, 246, 26, 8), lin(ctx, 0, 164, 0, 190, [[0, '#2e6a54'], [0.4, '#1c4a3a'], [0.8, '#0e2a20'], [1, '#061410']]));
  strokeTrace(ctx, (c) => traceRound(c, 52, 164, 246, 26, 8), 'rgba(6,9,8,0.94)', 3.2, 1);
  // brass nail-head trim along the bottom & arm fronts
  for (let i = 0; i < 17; i += 1) rivets(ctx, [[64 + i * 14, 176]], 2.8);
  // wooden feet
  for (const fx of [58, 288]) {
    fillPath(ctx, (c) => traceRound(c, fx - 10, baseY - 16, 20, 18, 4), lin(ctx, 0, baseY - 16, 0, baseY + 2, [[0, '#8a6538'], [0.5, '#4a321a'], [1, '#160f08']]));
    strokeTrace(ctx, (c) => traceRound(c, fx - 10, baseY - 16, 20, 18, 4), 'rgba(8,7,5,0.9)', 2.4, 1);
  }
  // throw pillow (amber/rust)
  ctx.save();
  ctx.translate(94, 116);
  ctx.rotate(-0.22);
  fillPath(ctx, (c) => traceSmooth(c, [[-30, -4], [-24, -26], [2, -30], [28, -24], [32, 0], [26, 22], [0, 26], [-26, 22]], true, 0.5), lin(ctx, -30, -30, 30, 26, [[0, '#ffd28a'], [0.28, '#e29a4a'], [0.62, '#b05a24'], [0.86, '#6a3012'], [1, '#2e1408']]));
  clipTo(ctx, (c) => traceSmooth(c, [[-30, -4], [-24, -26], [2, -30], [28, -24], [32, 0], [26, 22], [0, 26], [-26, 22]], true, 0.5), (c) => {
    // diamond pattern
    c.strokeStyle = 'rgba(70,30,12,0.56)';
    c.lineWidth = 2.4;
    for (let i = -2; i <= 2; i += 1) {
      c.beginPath();
      c.moveTo(-30, i * 10);
      c.lineTo(0, i * 10 - 14);
      c.lineTo(30, i * 10);
      c.stroke();
    }
    softEllipse(ctx, -8, -14, 18, 8, '#fff6d6', 0.44);
    noiseOver(ctx, -34, -32, 68, 62, { seed: 87, alpha: 0.3, scale: 1, cells: 5 });
  });
  strokeTrace(ctx, (c) => traceSmooth(c, [[-30, -4], [-24, -26], [2, -30], [28, -24], [32, 0], [26, 22], [0, 26], [-26, 22]], true, 0.5), 'rgba(8,6,4,0.92)', 3.2, 1);
  ctx.restore();
  // faint floor shadow & warm highlight
  softEllipse(ctx, 175, baseY - 2, 130, 8, '#050807', 0.5);
  finishSprite(ctx, w, h, 246, 0.16);
});

prop('vc_table', 235, 190, (ctx, w, h) => {
  const baseY = h * 0.92;
  contactShadow(ctx, w * 0.5, baseY - 4, 96, 14, 0.58);
  // pedestal base & stem
  fillPath(ctx, (c) => traceBlob(c, 117, baseY - 14, 58, 14, 3, 0.08, 14), lin(ctx, 0, baseY - 28, 0, baseY, [[0, '#b08a56'], [0.4, '#6d4e2a'], [0.78, '#33230f'], [1, '#140e08']]));
  fillPath(ctx, (c) => traceRound(c, 100, 120, 34, 52, 8), lin(ctx, 100, 0, 134, 0, [[0, '#1a120c'], [0.3, '#5c4124'], [0.52, '#a07a48'], [0.74, '#4a3420'], [1, '#160f09']]));
  // table top (ellipse, 3/4 view) — walnut with brass rim
  fillPath(ctx, (c) => traceEllipse(c, 117, 104, 98, 32), lin(ctx, 30, 76, 210, 134, [[0, '#d9b480'], [0.22, '#a07a48'], [0.52, '#6d4e2a'], [0.8, '#3f2c17'], [1, '#1c130b']]));
  fillPath(ctx, (c) => traceEllipse(c, 117, 100, 94, 29), lin(ctx, 30, 72, 210, 128, [[0, '#e6c690'], [0.24, '#b08a56'], [0.54, '#7a5a34'], [0.82, '#4a3420'], [1, '#241810']]));
  clipTo(ctx, (c) => traceEllipse(c, 117, 100, 94, 29), (c) => {
    // wood grain rings
    const rr = rng(71);
    for (let i = 0; i < 6; i += 1) {
      c.strokeStyle = `rgba(60,40,20,${0.22 + rr() * 0.16})`;
      c.lineWidth = 1.6 + rr() * 1.6;
      c.beginPath();
      c.ellipse(117 + (rr() - 0.5) * 8, 100 + (rr() - 0.5) * 6, 20 + i * 12, 7 + i * 4, 0, 0, Math.PI * 2);
      c.stroke();
    }
    softEllipse(ctx, 84, 88, 46, 12, '#fff6d6', 0.4);
    noiseOver(ctx, 20, 68, 196, 66, { seed: 72, alpha: 0.34, scale: 1.1, cells: 5 });
  });
  strokeTrace(ctx, (c) => traceEllipse(c, 117, 104, 98, 32), 'rgba(8,6,4,0.94)', 4, 1);
  // brass rim highlight
  ctx.strokeStyle = 'rgba(255,236,180,0.72)';
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.ellipse(117, 100, 92, 27, 0, Math.PI * 1.04, Math.PI * 1.86);
  ctx.stroke();
  // tabletop items: map, mug, small lamp, brochures
  // map sheet
  fillPath(ctx, (c) => tracePoly(c, [[62, 100], [130, 88], [156, 102], [88, 116]], true), lin(ctx, 0, 88, 0, 118, [[0, '#f2ecd8'], [0.6, '#cfc4a4'], [1, '#8a8264']]));
  strokeTrace(ctx, (c) => tracePoly(c, [[62, 100], [130, 88], [156, 102], [88, 116]], true), 'rgba(8,7,5,0.86)', 2.2, 1);
  ctx.strokeStyle = 'rgba(160,36,24,0.78)';
  ctx.lineWidth = 2.6;
  ctx.setLineDash([5, 4]);
  ctx.beginPath();
  ctx.moveTo(76, 104);
  ctx.quadraticCurveTo(104, 94, 128, 98);
  ctx.stroke();
  ctx.setLineDash([]);
  fillPath(ctx, (c) => traceEllipse(c, 132, 97, 4, 4), '#a82418');
  // mug
  fillPath(ctx, (c) => traceRound(c, 160, 84, 24, 24, 5), lin(ctx, 160, 0, 184, 0, [[0, '#f6f0de'], [0.35, '#d2c8ac'], [0.7, '#8a8268'], [1, '#3a3628']]));
  fillPath(ctx, (c) => traceEllipse(c, 172, 86, 10, 4), '#2a1a0e');
  fillPath(ctx, (c) => traceEllipse(c, 172, 85, 7, 2.6), '#5a3a1e');
  ctx.strokeStyle = '#c4b896';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(186, 96, 8, -1.2, 1.2);
  ctx.stroke();
  softEllipse(ctx, 172, 108, 18, 4, '#3a2a16', 0.5);
  // small amber table lamp / candle
  fillPath(ctx, (c) => traceRound(c, 178, 68, 20, 16, 5), lin(ctx, 178, 0, 198, 0, [[0, '#fff0bc'], [0.4, C.brassLit], [0.8, C.brass], [1, '#3a280e']]));
  fillPath(ctx, (c) => traceEllipse(c, 188, 66, 10, 7), rad(ctx, 186, 64, 0.5, 12, [[0, '#fffbe8'], [0.45, C.amber], [0.85, '#e08a30'], [1, '#6a3410']]));
  glow(ctx, 188, 64, 44, C.sodium, 0.72);
  // brochure fan
  for (let i = 0; i < 3; i += 1) {
    fillPath(ctx, (c) => tracePoly(c, [[44 + i * 6, 108 - i * 4], [82 + i * 6, 100 - i * 4], [90 + i * 6, 110 - i * 4], [52 + i * 6, 118 - i * 4]], true), lin(ctx, 0, 96, 0, 120, [[0, '#1e5a4c'], [0.6, '#123c33'], [1, '#081e1a']]));
    strokeTrace(ctx, (c) => tracePoly(c, [[44 + i * 6, 108 - i * 4], [82 + i * 6, 100 - i * 4], [90 + i * 6, 110 - i * 4], [52 + i * 6, 118 - i * 4]], true), 'rgba(8,7,5,0.86)', 1.8, 1);
  }
  textAt(ctx, 'VISITOR GUIDE', 66, 113, 5.6, 'rgba(255,226,160,0.9)', { spacing: 1, font: F_EN_SANS, weight: 700 });
  // warm pool on the tabletop
  softEllipse(ctx, 150, 100, 70, 14, C.sodium, 0.28);
  finishSprite(ctx, w, h, 247, 0.16);
});

prop('vc_chair', 190, 195, (ctx, w, h) => {
  const baseY = h * 0.92;
  contactShadow(ctx, w * 0.5, baseY - 4, 68, 12, 0.58);
  // backrest
  fillPath(ctx, (c) => traceSmooth(c, [[58, 160], [52, 74], [66, 46], [104, 36], [140, 44], [152, 72], [148, 160]], true, 0.42), lin(ctx, 56, 34, 150, 162, [[0, '#b08a56'], [0.22, '#7a5a34'], [0.52, '#52381e'], [0.8, '#2e1f10'], [1, '#140d07']]));
  clipTo(ctx, (c) => traceSmooth(c, [[58, 160], [52, 74], [66, 46], [104, 36], [140, 44], [152, 72], [148, 160]], true, 0.42), (c) => {
    // leather back pad with tufting
    fillPath(ctx, (p) => traceSmooth(p, [[72, 148], [68, 86], [80, 62], [104, 54], [128, 60], [136, 84], [134, 148]], true, 0.4), lin(ctx, 68, 54, 136, 150, [[0, '#5a9a80'], [0.3, '#34745c'], [0.62, '#1e4c3c'], [0.86, '#0f2c22'], [1, '#081a14']]));
    strokeTrace(ctx, (p) => traceSmooth(p, [[72, 148], [68, 86], [80, 62], [104, 54], [128, 60], [136, 84], [134, 148]], true, 0.4), 'rgba(8,14,12,0.9)', 2.8, 1);
    for (const [px, py] of [[88, 86], [112, 86], [100, 112]] as const) {
      softEllipse(ctx, px, py, 12, 8, '#0a1f19', 0.6);
      rivets(ctx, [[px, py]], 3);
    }
    softEllipse(ctx, 86, 64, 26, 10, '#d4f6e0', 0.32);
    // wood grain
    const rr = rng(73);
    for (let i = 0; i < 8; i += 1) {
      c.strokeStyle = rr() > 0.5 ? 'rgba(240,214,164,0.2)' : 'rgba(10,7,4,0.4)';
      c.lineWidth = 1.4 + rr();
      c.beginPath();
      c.moveTo(56 + rr() * 8, 60 + i * 12);
      c.bezierCurveTo(80, 56 + i * 12, 120, 62 + i * 12, 150, 58 + i * 12);
      c.stroke();
    }
    noiseOver(ctx, 50, 34, 106, 132, { seed: 74, alpha: 0.36, scale: 1, cells: 5 });
  });
  strokeTrace(ctx, (c) => traceSmooth(c, [[58, 160], [52, 74], [66, 46], [104, 36], [140, 44], [152, 72], [148, 160]], true, 0.42), 'rgba(8,6,4,0.94)', 3.8, 1);
  // seat cushion
  fillPath(ctx, (c) => traceSmooth(c, [[50, 152], [54, 122], [72, 110], [120, 108], [140, 120], [142, 154], [128, 164], [64, 164]], true, 0.42), lin(ctx, 52, 108, 140, 166, [[0, '#63aa8a'], [0.26, '#3e8468'], [0.58, '#28624c'], [0.84, '#153c2d'], [1, '#0a2019']]));
  clipTo(ctx, (c) => traceSmooth(c, [[50, 152], [54, 122], [72, 110], [120, 108], [140, 120], [142, 154], [128, 164], [64, 164]], true, 0.42), (c) => {
    softEllipse(ctx, 84, 124, 34, 10, '#d4f6e0', 0.3);
    softEllipse(ctx, 96, 154, 36, 10, '#081a15', 0.5);
    wetLine(ctx, [[64, 124], [96, 114], [126, 118]], 'rgba(230,250,240,0.42)', 2.4, 0.54);
    noiseOver(ctx, 48, 108, 98, 60, { seed: 75, alpha: 0.34, scale: 1, cells: 5 });
  });
  strokeTrace(ctx, (c) => traceSmooth(c, [[50, 152], [54, 122], [72, 110], [120, 108], [140, 120], [142, 154], [128, 164], [64, 164]], true, 0.42), 'rgba(8,6,4,0.94)', 3.6, 1);
  // armrests
  for (const [ax, flip] of [[40, false], [144, true]] as const) {
    fillPath(ctx, (c) => traceRound(c, ax - 6, 118, 24, 54, 8), lin(ctx, ax - 6, 0, ax + 18, 0, [[0, '#c49a62'], [0.3, '#8a6538'], [0.62, '#52381e'], [0.86, '#2a1c0e'], [1, '#120c07']]));
    fillPath(ctx, (c) => traceRound(c, ax - 10, 110, 32, 16, 7), lin(ctx, 0, 110, 0, 126, [[0, '#ffe2a6'], [0.35, '#b08a56'], [0.72, '#5a3f22'], [1, '#221708']]));
    strokeTrace(ctx, (c) => traceRound(c, ax - 10, 110, 32, 16, 7), 'rgba(8,6,4,0.92)', 2.8, 1);
    strokeTrace(ctx, (c) => traceRound(c, ax - 6, 118, 24, 54, 8), 'rgba(8,6,4,0.92)', 2.6, 1);
    wetLine(ctx, [[ax - 2, 120], [ax - 2, 158]], 'rgba(255,236,196,0.4)', 2, 0.5);
    void flip;
  }
  // legs
  for (const [lx, flip] of [[62, false], [132, false], [54, true], [140, true]] as const) {
    fillPath(ctx, (c) => traceRound(c, lx - 7, baseY - 34, 14, 38, 4), lin(ctx, lx - 7, 0, lx + 7, 0, [[0, '#1a120c'], [0.32, '#6d4e2a'], [0.52, '#b08a56'], [0.76, '#4a3420'], [1, '#140e08']]));
    strokeTrace(ctx, (c) => traceRound(c, lx - 7, baseY - 34, 14, 38, 4), 'rgba(8,6,4,0.92)', 2.4, 1);
    fillPath(ctx, (c) => traceRound(c, lx - 9, baseY - 6, 18, 8, 3), lin(ctx, 0, baseY - 6, 0, baseY + 2, [[0, C.brassLit], [0.5, C.brass], [1, C.brassDark]]));
    void flip;
  }
  softEllipse(ctx, 96, baseY - 2, 62, 6, '#050807', 0.5);
  finishSprite(ctx, w, h, 248, 0.16);
});

prop('vc_plant', 260, 320, (ctx, w, h) => {
  const baseY = h * 0.92;
  contactShadow(ctx, 130, baseY - 6, 86, 16, 0.6);
  // brass planter
  fillPath(ctx, (c) => traceSmooth(c, [[76, baseY - 84], [64, baseY - 42], [70, baseY - 8], [130, baseY - 2], [190, baseY - 8], [196, baseY - 42], [184, baseY - 84]], true, 0.22), lin(ctx, 62, 0, 198, 0, [[0, '#2e200c'], [0.2, '#6d4c1c'], [0.42, '#c49a4a'], [0.56, '#ffe0a0'], [0.72, '#a87a32'], [0.9, '#4a3212'], [1, '#1c1206']]));
  clipTo(ctx, (c) => traceSmooth(c, [[76, baseY - 84], [64, baseY - 42], [70, baseY - 8], [130, baseY - 2], [190, baseY - 8], [196, baseY - 42], [184, baseY - 84]], true, 0.22), (c) => {
    // hammered brass texture
    for (let i = 0; i < 40; i += 1) {
      const rr = rng(81 + i);
      const x = 70 + rr() * 120;
      const y = baseY - 80 + rr() * 70;
      softEllipse(ctx, x, y, 6 + rr() * 8, 4 + rr() * 5, rr() > 0.5 ? '#ffe8b0' : '#3a280e', 0.18);
    }
    // horizontal bands
    for (const by of [baseY - 64, baseY - 24]) {
      ctx.fillStyle = 'rgba(24,16,6,0.6)';
      ctx.fillRect(62, by, 136, 4);
      ctx.fillStyle = 'rgba(255,236,180,0.42)';
      ctx.fillRect(62, by + 4, 136, 2.4);
    }
    softEllipse(ctx, 98, baseY - 62, 24, 24, '#fff8dc', 0.42);
    softEllipse(ctx, 160, baseY - 30, 30, 20, C.sodium, 0.24);
    noiseOver(ctx, 60, baseY - 88, 140, 90, { seed: 82, alpha: 0.34, scale: 1.1, cells: 5 });
  });
  strokeTrace(ctx, (c) => traceSmooth(c, [[76, baseY - 84], [64, baseY - 42], [70, baseY - 8], [130, baseY - 2], [190, baseY - 8], [196, baseY - 42], [184, baseY - 84]], true, 0.22), 'rgba(8,6,4,0.94)', 4, 1);
  // soil & rim
  fillPath(ctx, (c) => traceEllipse(c, 130, baseY - 82, 56, 14), lin(ctx, 0, baseY - 96, 0, baseY - 68, [[0, '#8a6a3c'], [0.5, '#4a341c'], [1, '#1e140a']]));
  strokeTrace(ctx, (c) => traceEllipse(c, 130, baseY - 82, 56, 14), 'rgba(8,6,4,0.94)', 3.2, 1);
  // lush indoor palm / dracaena
  const r = rng(83);
  // dark under-mass
  softEllipse(ctx, 130, baseY - 160, 88, 86, C.leafDeep, 0.94);
  // stems
  for (let i = 0; i < 5; i += 1) {
    const a = -Math.PI * 0.72 + i * 0.36;
    drawBranch(ctx, [[130 + (i - 2) * 10, baseY - 86], [130 + Math.cos(a) * 36, baseY - 140 + Math.sin(a) * 10], [130 + Math.cos(a) * 60, baseY - 178 + Math.sin(a) * 16]], 8, 4, { base: '#4a5a2c', dark: '#16200e', hi: '#b2c46a', bark: 0.5, seed: 84 + i, moss: 0 });
  }
  // arching fronds
  const frond = (ang: number, len: number, droop: number, toneIdx: number, seed: number) => {
    const rr = rng(seed * 31 + 3);
    const steps = 11;
    const pts: Pt[] = [];
    for (let i = 0; i <= steps; i += 1) {
      const t = i / steps;
      const a = ang + droop * t * t;
      pts.push([130 + Math.cos(a) * len * t, baseY - 86 + Math.sin(a) * len * t + t * t * len * 0.16]);
    }
    for (let i = 2; i <= steps; i += 1) {
      const t = i / steps;
      const p = pts[i];
      const a = ang + droop * t * t;
      const ll = len * 0.32 * (1 - t * 0.5) * (0.8 + rr() * 0.4);
      for (const side of [-1, 1] as const) {
        leaf(ctx, p[0], p[1], ll, ll * 0.22, a + side * 0.96 + (rr() - 0.5) * 0.2, ll * 0.18 * side, TONES_PALM[toneIdx + (side < 0 ? 1 : 0)] ?? TONES_PALM[2], { alpha: 0.96, vein: false, glint: rr() > 0.86 });
      }
    }
    ctx.strokeStyle = '#22331a';
    ctx.lineWidth = 3.6;
    ctx.beginPath();
    traceSmooth(ctx, pts, false, 0.5);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(190,214,140,0.62)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    traceSmooth(ctx, pts.map(([x, y]) => [x, y - 2] as Pt), false, 0.5);
    ctx.stroke();
  };
  const defs: [number, number, number, number][] = [
    [-2.9, 74, 0.56, 0], [-2.5, 92, 0.62, 1], [-2.06, 104, 0.64, 2], [-1.6, 108, 0.58, 1], [-1.14, 100, 0.54, 2], [-0.72, 88, 0.5, 3], [-0.3, 72, 0.46, 2],
  ];
  for (let i = 0; i < defs.length; i += 1) {
    const [a, l, d, t] = defs[i];
    frond(a, l, d, t, i + 4);
  }
  // broad leaves from the base
  for (let i = 0; i < 6; i += 1) {
    const a = -2.3 + i * 0.34;
    leaf(ctx, 130 + Math.cos(a) * 26, baseY - 88, 42 + r() * 18, 14, a, 9, TONES_FERN[2 + (i % 2)], { alpha: 0.94 });
  }
  // warm uplight glow from the planter rim
  glow(ctx, 130, baseY - 74, 66, C.sodium, 0.42);
  softEllipse(ctx, 130, baseY - 96, 46, 20, C.gold, 0.24);
  // fallen leaf on the floor
  leaf(ctx, 54, baseY - 4, 26, 9, 2.8, 4, TONES_JUNGLE[4], { alpha: 0.86 });
  leaf(ctx, 204, baseY - 6, 24, 8, 0.4, 4, TONES_JUNGLE[3], { alpha: 0.86 });
  finishSprite(ctx, w, h, 249, 0.16);
});

/** Small monitor / screen with a painted feed. */
function monitorScreen(ctx: C2D, x: number, y: number, w: number, h: number, kind: 'fence' | 'camera' | 'static' | 'alert' | 'map' | 'data' | 'off', seed = 1): void {
  // bezel
  fillPath(ctx, (c) => traceRound(c, x - 5, y - 5, w + 10, h + 10, 5), lin(ctx, 0, y - 5, 0, y + h + 5, [[0, '#3a4442'], [0.35, '#1c2423'], [0.72, '#0e1413'], [1, '#060909']]));
  strokeTrace(ctx, (c) => traceRound(c, x - 5, y - 5, w + 10, h + 10, 5), 'rgba(4,6,6,0.94)', 2.6, 1);
  const pal: Record<string, [string, string, string]> = {
    fence: ['#0c1c18', '#1e4a36', '#7fe0a0'],
    camera: ['#101c20', '#26424a', '#b8d8dc'],
    static: ['#141a18', '#3a4a44', '#cfdad4'],
    alert: ['#2a0c08', '#8a1e12', '#ff8a5a'],
    map: ['#0a1a1a', '#12403c', '#6fe0c0'],
    data: ['#1c160a', '#4a3410', '#ffc04a'],
    off: ['#0a0e0e', '#121818', '#2a3432'],
  };
  const [c0, c1, c2] = pal[kind];
  fillPath(ctx, (c) => traceRound(c, x, y, w, h, 3), lin(ctx, x, y, x + w, y + h, [[0, c0], [0.55, c0], [1, c1]]));
  clipTo(ctx, (c) => traceRound(c, x, y, w, h, 3), (c) => {
    const r = rng(seed * 41 + 7);
    if (kind === 'fence') {
      // fence line & gate view
      c.strokeStyle = c2;
      c.lineWidth = 1.6;
      c.globalAlpha = 0.7;
      for (let i = 0; i < 7; i += 1) {
        c.beginPath();
        c.moveTo(x + 4 + i * (w / 6), y + h * 0.3);
        c.lineTo(x + 4 + i * (w / 6), y + h * 0.86);
        c.stroke();
      }
      for (let j = 0; j < 3; j += 1) {
        c.beginPath();
        c.moveTo(x, y + h * (0.4 + j * 0.16));
        c.lineTo(x + w, y + h * (0.4 + j * 0.16));
        c.stroke();
      }
      // dark posts & gate
      c.globalAlpha = 1;
      ctx.fillStyle = 'rgba(4,10,8,0.72)';
      ctx.fillRect(x + w * 0.42, y + h * 0.26, w * 0.16, h * 0.62);
      ctx.fillStyle = c2;
      c.globalAlpha = 0.9;
      ctx.fillRect(x + w * 0.46, y + h * 0.36, 2, h * 0.44);
      ctx.fillRect(x + w * 0.54, y + h * 0.36, 2, h * 0.44);
      ctx.fillStyle = '#ff5a3c';
      ctx.fillRect(x + w * 0.48, y + h * 0.22, 4, 4);
      // scanlines
      c.globalAlpha = 0.16;
      ctx.fillStyle = '#020606';
      for (let sy = y; sy < y + h; sy += 3) ctx.fillRect(x, sy, w, 1.4);
    } else if (kind === 'camera') {
      // corridor / treeline silhouette feed
      ctx.fillStyle = 'rgba(6,12,12,0.8)';
      for (let i = 0; i < 9; i += 1) {
        const bx = x + r() * w;
        const bh = h * (0.3 + r() * 0.45);
        c.beginPath();
        c.moveTo(bx - w * 0.08, y + h);
        c.quadraticCurveTo(bx, y + h - bh, bx + w * 0.1, y + h);
        c.closePath();
        c.fill();
      }
      ctx.fillStyle = 'rgba(210,230,230,0.32)';
      ctx.fillRect(x, y + h * 0.74, w, 2);
      softEllipse(ctx, x + w * 0.74, y + h * 0.32, w * 0.24, h * 0.24, c2, 0.36);
      // timestamp bars
      ctx.fillStyle = c2;
      c.globalAlpha = 0.7;
      ctx.fillRect(x + 5, y + 5, w * 0.24, 3);
      ctx.fillRect(x + 5, y + h - 9, w * 0.32, 3);
      c.globalAlpha = 0.14;
      ctx.fillStyle = '#020606';
      for (let sy = y; sy < y + h; sy += 3) ctx.fillRect(x, sy, w, 1.2);
    } else if (kind === 'static') {
      for (let i = 0; i < 200; i += 1) {
        ctx.fillStyle = `rgba(210,226,220,${0.08 + r() * 0.36})`;
        ctx.fillRect(x + r() * w, y + r() * h, 1 + r() * 3, 1 + r() * 2);
      }
      ctx.fillStyle = 'rgba(6,10,10,0.5)';
      ctx.fillRect(x, y + h * 0.44, w, h * 0.12);
      ctx.fillStyle = c2;
      c.globalAlpha = 0.7;
      ctx.fillRect(x + w * 0.24, y + h * 0.49, w * 0.52, 2.4);
    } else if (kind === 'alert') {
      fillPath(ctx, (p) => tracePoly(p, [[x + w * 0.5, y + h * 0.2], [x + w * 0.84, y + h * 0.76], [x + w * 0.16, y + h * 0.76]], true), 'rgba(255,150,90,0.9)');
      ctx.fillStyle = '#2a0c08';
      ctx.fillRect(x + w * 0.47, y + h * 0.36, w * 0.06, h * 0.2);
      ctx.fillRect(x + w * 0.47, y + h * 0.62, w * 0.06, h * 0.06);
      ctx.fillStyle = c2;
      c.globalAlpha = 0.8;
      ctx.fillRect(x + 5, y + 5, w * 0.36, 3);
      c.globalAlpha = 0.14;
      ctx.fillStyle = '#1a0604';
      for (let sy = y; sy < y + h; sy += 3) ctx.fillRect(x, sy, w, 1.4);
    } else if (kind === 'map') {
      // park map with fence grid & dots
      c.strokeStyle = 'rgba(110,224,192,0.5)';
      c.lineWidth = 1.4;
      for (let i = 1; i < 5; i += 1) {
        c.beginPath();
        c.moveTo(x + 4, y + (h * i) / 5);
        c.lineTo(x + w - 4, y + (h * i) / 5);
        c.moveTo(x + (w * i) / 5, y + 4);
        c.lineTo(x + (w * i) / 5, y + h - 4);
        c.stroke();
      }
      c.strokeStyle = c2;
      c.lineWidth = 2.4;
      c.beginPath();
      c.moveTo(x + w * 0.12, y + h * 0.74);
      c.lineTo(x + w * 0.38, y + h * 0.5);
      c.lineTo(x + w * 0.62, y + h * 0.56);
      c.lineTo(x + w * 0.86, y + h * 0.28);
      c.stroke();
      ctx.fillStyle = '#ff5a3c';
      for (const [dx, dy] of [[0.38, 0.5], [0.62, 0.56], [0.86, 0.28]] as const) {
        c.beginPath();
        c.arc(x + w * dx, y + h * dy, 3, 0, Math.PI * 2);
        c.fill();
      }
      ctx.fillStyle = c2;
      c.globalAlpha = 0.7;
      ctx.fillRect(x + 5, y + 5, w * 0.3, 3);
    } else if (kind === 'data') {
      // amber text lines terminal
      ctx.fillStyle = c2;
      c.globalAlpha = 0.85;
      for (let i = 0; i < 8; i += 1) {
        const lw = w * (0.2 + r() * 0.64);
        ctx.fillRect(x + 7, y + 8 + i * (h / 10), lw, 2.6);
      }
      c.globalAlpha = 0.9;
      ctx.fillRect(x + w * 0.72, y + h * 0.72, w * 0.2, h * 0.14);
      ctx.fillStyle = c0;
      ctx.fillRect(x + w * 0.74, y + h * 0.76, w * 0.1, h * 0.04);
      c.globalAlpha = 0.16;
      ctx.fillStyle = '#100a02';
      for (let sy = y; sy < y + h; sy += 3) ctx.fillRect(x, sy, w, 1.2);
    } else {
      // powered-off glass with faint reflection
      ctx.fillStyle = 'rgba(200,220,216,0.08)';
      c.beginPath();
      c.moveTo(x + w * 0.1, y);
      c.lineTo(x + w * 0.42, y);
      c.lineTo(x + w * 0.22, y + h);
      c.lineTo(x, y + h);
      c.lineTo(x, y + h * 0.4);
      c.closePath();
      c.fill();
    }
    // glass reflection
    ctx.fillStyle = 'rgba(240,250,248,0.08)';
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x + w * 0.36, y);
    c.lineTo(x + w * 0.12, y + h);
    c.lineTo(x, y + h);
    c.closePath();
    c.fill();
  });
  // screen edge highlight
  strokeTrace(ctx, (c) => traceRound(c, x, y, w, h, 3), 'rgba(6,9,9,0.9)', 2, 1);
  // LED
  fillPath(ctx, (c) => traceEllipse(c, x + w - 8, y + h + 9, 2.6, 2.6), kind === 'alert' ? C.red : kind === 'off' ? '#333' : '#7fe0a0');
  if (kind !== 'off') glow(ctx, x + w - 8, y + h + 9, 10, kind === 'alert' ? C.red : '#7fe0a0', 0.5);
}

/** Stainless steel surface gradient helper. */
function steelGrad(ctx: C2D, x0: number, y0: number, x1: number, y1: number, warm = 0.3): CanvasGradient {
  return lin(ctx, x0, y0, x1, y1, [
    [0, '#4a5856'],
    [0.16, '#8a9994'],
    [0.34, '#d2dbd4'],
    [0.5, warm > 0.4 ? '#f2dcb4' : '#a8b6b0'],
    [0.68, '#7c8b86'],
    [0.86, '#3d4a47'],
    [1, '#161d1c'],
  ]);
}

prop('vc_kitchen_island', 440, 250, (ctx, w, h) => {
  const baseY = h * 0.92;
  contactShadow(ctx, w * 0.5, baseY - 6, 196, 20, 0.62);
  // toe kick
  fillPath(ctx, (c) => traceRound(c, 40, baseY - 24, 360, 24, 4), lin(ctx, 0, baseY - 24, 0, baseY, [[0, '#2c3532'], [0.5, '#161d1c'], [1, '#070a09']]));
  // cabinet body (brushed steel with drawers)
  const body: Pt[] = [[44, baseY - 24], [48, 118], [78, 100], [362, 100], [392, 118], [396, baseY - 24]];
  fillPath(ctx, (c) => traceSmooth(c, body, true, 0.14), steelGrad(ctx, 48, 100, 392, baseY, 0.4));
  clipTo(ctx, (c) => traceSmooth(c, body, true, 0.14), (c) => {
    // drawer & door lines
    c.strokeStyle = 'rgba(8,12,11,0.72)';
    c.lineWidth = 3.4;
    c.beginPath();
    c.moveTo(190, 122);
    c.lineTo(190, baseY - 26);
    c.moveTo(250, 122);
    c.lineTo(250, baseY - 26);
    c.stroke();
    for (const [bx, bw] of [[84, 96], [200, 42], [260, 124]] as const) {
      c.strokeStyle = 'rgba(8,12,11,0.7)';
      c.lineWidth = 2.8;
      c.beginPath();
      c.roundRect(bx, 132, bw, 48, 6);
      c.stroke();
      c.strokeStyle = 'rgba(244,248,240,0.38)';
      c.lineWidth = 1.6;
      c.beginPath();
      c.roundRect(bx + 4, 136, bw - 8, 40, 5);
      c.stroke();
      // handle
      fillPath(ctx, (p) => traceRound(p, bx + bw * 0.2, 150, bw * 0.6, 8, 4), lin(ctx, 0, 150, 0, 158, [[0, '#fff8e0'], [0.4, C.brassLit], [0.8, C.brass], [1, '#3a280e']]));
      strokeTrace(ctx, (p) => traceRound(p, bx + bw * 0.2, 150, bw * 0.6, 8, 4), 'rgba(8,7,5,0.9)', 2, 1);
    }
    // brushed grain + warm reflection + stain
    const rr = rng(41);
    for (let i = 0; i < 26; i += 1) {
      const y = 110 + rr() * 100;
      c.strokeStyle = rr() > 0.5 ? 'rgba(244,250,246,0.2)' : 'rgba(10,14,13,0.2)';
      c.lineWidth = 1 + rr() * 1.4;
      c.beginPath();
      c.moveTo(50 + rr() * 40, y);
      c.lineTo(340 + rr() * 40, y + (rr() - 0.5) * 4);
      c.stroke();
    }
    softEllipse(ctx, 290, 160, 80, 44, C.sodium, 0.26);
    softEllipse(ctx, 110, baseY - 40, 40, 16, '#1c2422', 0.42);
    noiseOver(ctx, 42, 98, 360, baseY - 120, { seed: 42, alpha: 0.32, scale: 1.2, cells: 5 });
  });
  strokeTrace(ctx, (c) => traceSmooth(c, body, true, 0.14), 'rgba(6,9,8,0.94)', 3.8, 1);

  // counter top (thick stainless slab, 3/4 top)
  const topPts: Pt[] = [[24, 110], [52, 78], [88, 68], [352, 68], [392, 80], [416, 110], [398, 126], [42, 126]];
  fillPath(ctx, (c) => traceSmooth(c, topPts, true, 0.14), lin(ctx, 40, 64, 400, 128, [[0, '#f2e6c8'], [0.22, '#cfc8b0'], [0.5, '#9aa39c'], [0.74, '#5c6864'], [1, '#222a28']]));
  clipTo(ctx, (c) => traceSmooth(c, topPts, true, 0.14), (c) => {
    // reflection bands
    softEllipse(ctx, 140, 86, 110, 12, '#fffbe8', 0.6);
    softEllipse(ctx, 280, 100, 90, 12, C.sodium, 0.34);
    // brushed lines
    for (let i = 0; i < 12; i += 1) {
      c.strokeStyle = `rgba(60,70,66,${0.16 + (i % 3) * 0.08})`;
      c.lineWidth = 1.4;
      c.beginPath();
      c.moveTo(40, 78 + i * 4);
      c.bezierCurveTo(140, 72 + i * 4.4, 280, 84 + i * 4, 400, 78 + i * 4);
      c.stroke();
    }
    noiseOver(ctx, 24, 66, 392, 64, { seed: 43, alpha: 0.28, scale: 1.2, cells: 5 });
    // wet highlights
    wetLine(ctx, [[54, 86], [150, 74], [330, 76]], 'rgba(255,255,244,0.76)', 3, 0.72);
  });
  strokeTrace(ctx, (c) => traceSmooth(c, topPts, true, 0.14), 'rgba(6,9,8,0.94)', 3.6, 1);
  // front edge highlight
  fillPath(ctx, (c) => traceRound(c, 40, 124, 358, 8, 4), lin(ctx, 0, 124, 0, 132, [[0, '#fff8e0'], [0.35, '#a8b6b0'], [0.7, '#4a5856'], [1, '#141b1a']]));

  // ---- items on the counter ----
  // cutting board with vegetables
  fillPath(ctx, (c) => traceRound(c, 92, 92, 92, 26, 6), lin(ctx, 92, 92, 184, 118, [[0, '#e2c690'], [0.4, '#b08a56'], [0.8, '#6d4e2a'], [1, '#33230f']]));
  strokeTrace(ctx, (c) => traceRound(c, 92, 92, 92, 26, 6), 'rgba(8,6,4,0.92)', 2.8, 1);
  // tomatoes
  for (const [tx, ty, tr] of [[112, 96, 8], [128, 99, 7]] as const) {
    fillPath(ctx, (c) => traceEllipse(c, tx, ty, tr, tr * 0.86), rad(ctx, tx - 2.4, ty - 2.4, 0.5, tr * 1.3, [[0, '#ff9a6a'], [0.4, '#d93a24'], [0.8, '#8a1e12'], [1, '#3a0c08']]));
    ctx.fillStyle = '#3d5a2c';
    ctx.beginPath();
    ctx.ellipse(tx, ty - tr * 0.6, tr * 0.4, tr * 0.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,240,220,0.72)';
    ctx.beginPath();
    ctx.arc(tx - tr * 0.34, ty - tr * 0.34, tr * 0.22, 0, Math.PI * 2);
    ctx.fill();
  }
  // greens & carrot
  for (let i = 0; i < 4; i += 1) {
    const r = rng(50 + i);
    leaf(ctx, 142 + i * 5, 102 + r() * 4, 20 + r() * 8, 8, -0.7 + r() * 1.2, 4, TONES_FERN[3], { alpha: 0.95, glint: true });
  }
  fillPath(ctx, (c) => traceRound(c, 150, 104, 36, 8, 4), lin(ctx, 0, 104, 0, 112, [[0, '#ffb46a'], [0.5, '#e07a2a'], [1, '#7a3a10']]));
  // knife
  fillPath(ctx, (c) => tracePoly(c, [[100, 86], [162, 82], [166, 88], [104, 92]], true), lin(ctx, 0, 82, 0, 92, [[0, '#f2f6f2'], [0.4, '#9aa9a3'], [0.7, '#4a5a57'], [1, '#1c2423']]));
  strokeTrace(ctx, (c) => tracePoly(c, [[100, 86], [162, 82], [166, 88], [104, 92]], true), 'rgba(6,9,8,0.9)', 1.8, 1);
  fillPath(ctx, (c) => traceRound(c, 162, 81, 30, 9, 4), lin(ctx, 0, 81, 0, 90, [[0, '#7a5a34'], [0.5, '#3f2c17'], [1, '#160f09']]));
  // stock pot with lid & steam
  fillPath(ctx, (c) => traceRound(c, 252, 62, 74, 48, 8), lin(ctx, 252, 0, 326, 0, [[0, '#1e2827'], [0.28, '#5c6b67'], [0.5, '#c2ccc6'], [0.7, '#6d7c78'], [0.88, '#2c3735'], [1, '#0c1110']]));
  fillPath(ctx, (c) => traceEllipse(c, 289, 62, 38, 11), lin(ctx, 0, 52, 0, 74, [[0, '#f2f6f2'], [0.35, '#b8c4be'], [0.75, '#5c6b67'], [1, '#1c2423']]));
  strokeTrace(ctx, (c) => traceEllipse(c, 289, 62, 38, 11), 'rgba(6,9,8,0.92)', 2.8, 1);
  fillPath(ctx, (c) => traceRound(c, 278, 46, 22, 12, 5), lin(ctx, 0, 46, 0, 58, [[0, '#c2ccc6'], [0.5, '#5c6b67'], [1, '#1c2423']]));
  fillPath(ctx, (c) => traceRound(c, 246, 76, 14, 12, 5), '#3d4a47');
  fillPath(ctx, (c) => traceRound(c, 318, 76, 14, 12, 5), '#3d4a47');
  // steam
  for (const [sx, sy, sr, al] of [[280, 38, 12, 0.3], [294, 24, 16, 0.2], [310, 12, 20, 0.12]] as const) softEllipse(ctx, sx, sy, sr, sr * 0.8, '#e6e8da', al);
  wetLine(ctx, [[262, 72], [270, 80], [286, 84]], 'rgba(255,255,246,0.66)', 2.8, 0.66);
  // mixing bowl + eggs
  fillPath(ctx, (c) => traceSmooth(c, [[342, 88], [346, 104], [360, 112], [376, 110], [388, 100], [390, 86]], true, 0.4), lin(ctx, 340, 84, 392, 112, [[0, '#f2ecda'], [0.35, '#d2c8ac'], [0.72, '#8a8268'], [1, '#3a3628']]));
  strokeTrace(ctx, (c) => traceSmooth(c, [[342, 88], [346, 104], [360, 112], [376, 110], [388, 100], [390, 86]], true, 0.4), 'rgba(8,7,5,0.92)', 2.6, 1);
  fillPath(ctx, (c) => traceEllipse(c, 366, 88, 22, 7), lin(ctx, 0, 81, 0, 95, [[0, '#fff6e0'], [0.6, '#c9b896'], [1, '#6e6248']]));
  // folded towel over the edge
  fillPath(ctx, (c) => traceRound(c, 300, 112, 56, 30, 6), lin(ctx, 0, 112, 0, 142, [[0, '#f6f0de'], [0.35, '#d2c8ac'], [0.7, '#8a8268'], [1, '#3a3628']]));
  clipTo(ctx, (c) => traceRound(c, 300, 112, 56, 30, 6), (c) => {
    ctx.fillStyle = 'rgba(176,58,40,0.72)';
    ctx.fillRect(300, 118, 56, 7);
    ctx.fillStyle = 'rgba(26,74,62,0.72)';
    ctx.fillRect(300, 130, 56, 4);
    for (let i = 0; i < 4; i += 1) {
      c.strokeStyle = 'rgba(60,52,34,0.42)';
      c.lineWidth = 1.4;
      c.beginPath();
      c.moveTo(304 + i * 14, 114);
      c.lineTo(304 + i * 14, 140);
      c.stroke();
    }
  });
  strokeTrace(ctx, (c) => traceRound(c, 300, 112, 56, 30, 6), 'rgba(8,7,5,0.92)', 2.6, 1);
  // small herb pot
  fillPath(ctx, (c) => traceRound(c, 62, 96, 24, 18, 5), lin(ctx, 62, 0, 86, 0, [[0, '#c49a4a'], [0.5, '#8a6538'], [1, '#3a2812']]));
  for (let i = 0; i < 5; i += 1) leaf(ctx, 72 + (i - 2) * 2, 96, 16, 6, -1.3 + i * 0.3, 3, TONES_FERN[3], { vein: false });
  finishSprite(ctx, w, h, 251, 0.16);
});

prop('vc_kitchen_counter', 520, 255, (ctx, w, h) => {
  const baseY = h * 0.92;
  contactShadow(ctx, w * 0.5, baseY - 6, 236, 20, 0.62);
  // toe kick
  fillPath(ctx, (c) => traceRound(c, 26, baseY - 22, 468, 22, 4), lin(ctx, 0, baseY - 22, 0, baseY, [[0, '#2c3532'], [0.5, '#161d1c'], [1, '#070a09']]));
  // cabinet run
  const body: Pt[] = [[34, baseY - 22], [36, 118], [62, 100], [458, 100], [484, 118], [486, baseY - 22]];
  fillPath(ctx, (c) => traceSmooth(c, body, true, 0.12), steelGrad(ctx, 36, 100, 484, baseY, 0.34));
  clipTo(ctx, (c) => traceSmooth(c, body, true, 0.12), (c) => {
    // cabinet doors, drawers & handles
    const rr = rng(45);
    for (let i = 0; i < 6; i += 1) {
      const x = 54 + i * 74 + (i > 2 ? 0 : 0);
      c.strokeStyle = 'rgba(8,12,11,0.7)';
      c.lineWidth = 2.8;
      c.beginPath();
      c.roundRect(x, 130, 62, 54, 5);
      c.stroke();
      c.strokeStyle = 'rgba(244,248,240,0.34)';
      c.lineWidth = 1.6;
      c.beginPath();
      c.roundRect(x + 4, 134, 54, 46, 4);
      c.stroke();
      fillPath(ctx, (p) => traceRound(p, x + 20, 152, 22, 7, 3.5), lin(ctx, 0, 152, 0, 159, [[0, '#fff8e0'], [0.4, C.brassLit], [0.8, C.brass], [1, '#3a280e']]));
      strokeTrace(ctx, (p) => traceRound(p, x + 20, 152, 22, 7, 3.5), 'rgba(8,7,5,0.88)', 1.8, 1);
    }
    // vertical seams at the ends
    c.strokeStyle = 'rgba(8,12,11,0.65)';
    c.lineWidth = 3;
    c.beginPath();
    c.moveTo(36, 112);
    c.lineTo(36, baseY - 24);
    c.moveTo(484, 112);
    c.lineTo(484, baseY - 24);
    c.stroke();
    // brushed grain & reflections
    for (let i = 0; i < 26; i += 1) {
      const y = 108 + rr() * 110;
      c.strokeStyle = rr() > 0.5 ? 'rgba(244,250,246,0.18)' : 'rgba(10,14,13,0.2)';
      c.lineWidth = 1 + rr() * 1.4;
      c.beginPath();
      c.moveTo(40 + rr() * 60, y);
      c.lineTo(420 + rr() * 60, y + (rr() - 0.5) * 4);
      c.stroke();
    }
    softEllipse(ctx, 360, 156, 110, 44, C.sodium, 0.26);
    softEllipse(ctx, 100, baseY - 40, 54, 16, '#1c2422', 0.42);
    softEllipse(ctx, 420, baseY - 36, 44, 14, '#1c2422', 0.36);
    noiseOver(ctx, 34, 98, 456, baseY - 118, { seed: 46, alpha: 0.32, scale: 1.2, cells: 5 });
  });
  strokeTrace(ctx, (c) => traceSmooth(c, body, true, 0.12), 'rgba(6,9,8,0.94)', 3.8, 1);
  // counter top
  const topPts: Pt[] = [[14, 112], [42, 78], [78, 66], [446, 66], [484, 80], [508, 110], [492, 128], [30, 128]];
  fillPath(ctx, (c) => traceSmooth(c, topPts, true, 0.12), lin(ctx, 30, 62, 490, 128, [[0, '#f2e6c8'], [0.2, '#cfc8b0'], [0.48, '#9aa39c'], [0.74, '#5c6864'], [1, '#222a28']]));
  clipTo(ctx, (c) => traceSmooth(c, topPts, true, 0.12), (c) => {
    softEllipse(ctx, 120, 84, 100, 12, '#fffbe8', 0.58);
    softEllipse(ctx, 320, 98, 110, 12, C.sodium, 0.3);
    for (let i = 0; i < 12; i += 1) {
      c.strokeStyle = `rgba(60,70,66,${0.14 + (i % 3) * 0.07})`;
      c.lineWidth = 1.4;
      c.beginPath();
      c.moveTo(30, 78 + i * 4);
      c.bezierCurveTo(160, 72 + i * 4.4, 340, 84 + i * 4, 490, 78 + i * 4);
      c.stroke();
    }
    noiseOver(ctx, 14, 64, 494, 66, { seed: 47, alpha: 0.26, scale: 1.2, cells: 5 });
    wetLine(ctx, [[44, 86], [170, 73], [430, 74]], 'rgba(255,255,244,0.76)', 3.2, 0.72);
  });
  strokeTrace(ctx, (c) => traceSmooth(c, topPts, true, 0.12), 'rgba(6,9,8,0.94)', 3.6, 1);
  fillPath(ctx, (c) => traceRound(c, 30, 126, 462, 8, 4), lin(ctx, 0, 126, 0, 134, [[0, '#fff8e0'], [0.35, '#a8b6b0'], [0.7, '#4a5856'], [1, '#141b1a']]));

  // ---- backsplash + shelf with supplies (behind, to the top) ----
  // tile backsplash strip
  fillPath(ctx, (c) => traceRound(c, 40, 40, 440, 34, 4), lin(ctx, 0, 40, 0, 74, [[0, '#d9d2ba'], [0.4, '#b0a88c'], [0.75, '#6e6a54'], [1, '#34322a']]));
  clipTo(ctx, (c) => traceRound(c, 40, 40, 440, 34, 4), (c) => {
    for (let i = 0; i < 12; i += 1) {
      c.strokeStyle = 'rgba(50,46,34,0.5)';
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(40 + i * 38, 40);
      c.lineTo(40 + i * 38, 74);
      c.stroke();
    }
    c.strokeStyle = 'rgba(50,46,34,0.5)';
    c.beginPath();
    c.moveTo(40, 57);
    c.lineTo(480, 57);
    c.stroke();
    for (let i = 0; i < 10; i += 1) softEllipse(ctx, 60 + i * 44, 50 + (i % 2) * 8, 14, 5, '#d9b86a', 0.3);
    noiseOver(ctx, 38, 38, 444, 38, { seed: 48, alpha: 0.3, scale: 1, cells: 5 });
  });
  strokeTrace(ctx, (c) => traceRound(c, 40, 40, 440, 34, 4), 'rgba(8,7,5,0.9)', 2.6, 1);
  // wall shelf with jars & cans
  fillPath(ctx, (c) => traceRound(c, 50, 94, 180, 8, 3), lin(ctx, 0, 94, 0, 102, [[0, '#d9b470'], [0.4, '#8a6538'], [0.8, '#3a2812'], [1, '#140e08']]));
  for (let i = 0; i < 6; i += 1) {
    const jx = 60 + i * 28;
    const jh = 20 + (i % 3) * 6;
    fillPath(ctx, (c) => traceRound(c, jx, 94 - jh, 20, jh, 4), lin(ctx, jx, 0, jx + 20, 0, [[0, 'rgba(240,230,200,0.36)'], [0.45, 'rgba(190,170,120,0.7)'], [1, 'rgba(70,58,34,0.9)']]));
    fillPath(ctx, (c) => traceRound(c, jx + 2, 86 - jh * 0.8, 16, 8, 3), ['#b85a2a', '#4e7a3a', '#c9a23c', '#8a3a2a', '#5a6a3a', '#b0803a'][i]);
    strokeTrace(ctx, (c) => traceRound(c, jx, 94 - jh, 20, jh, 4), 'rgba(8,8,6,0.86)', 2, 1);
    ctx.fillStyle = 'rgba(255,252,238,0.6)';
    ctx.fillRect(jx + 4, 94 - jh + 3, 2.4, jh - 8);
  }

  // ---- sink ----
  fillPath(ctx, (c) => traceRound(c, 66, 84, 132, 34, 8), lin(ctx, 0, 84, 0, 118, [[0, '#1c2423'], [0.35, '#4a5856'], [0.7, '#8a9994'], [1, '#2c3532']]));
  clipTo(ctx, (c) => traceRound(c, 66, 84, 132, 34, 8), (c) => {
    fillPath(ctx, (p) => traceRound(p, 76, 92, 112, 20, 6), lin(ctx, 0, 92, 0, 112, [[0, '#0c1212'], [0.5, '#1c2625'], [1, '#2e3a38']]));
    // water & reflection
    softEllipse(ctx, 132, 102, 46, 7, '#c4d6d8', 0.4);
    softEllipse(ctx, 150, 104, 20, 4, C.sodium, 0.44);
    c.strokeStyle = 'rgba(232,246,246,0.46)';
    c.lineWidth = 1.8;
    c.beginPath();
    c.ellipse(118, 104, 26, 5, 0.1, 0, Math.PI * 2);
    c.stroke();
    c.beginPath();
    c.ellipse(148, 108, 16, 3.4, 0.1, 0, Math.PI * 2);
    c.stroke();
  });
  strokeTrace(ctx, (c) => traceRound(c, 66, 84, 132, 34, 8), 'rgba(6,9,8,0.94)', 3, 1);
  // faucet
  drawBranch(ctx, [[148, 86], [148, 60], [160, 44], [182, 42], [192, 56], [192, 76]], 7, 6, { base: '#8a9994', dark: '#161d1c', hi: '#fff8e0', bark: 0.2, seed: 5, moss: 0 });
  fillPath(ctx, (c) => traceEllipse(c, 148, 86, 12, 5), lin(ctx, 0, 81, 0, 91, [[0, '#f2f6f2'], [0.5, '#6d7c78'], [1, '#1c2423']]));
  // water stream
  fillPath(ctx, (c) => traceRound(c, 189, 76, 6, 22, 3), 'rgba(200,232,236,0.64)');
  fillPath(ctx, (c) => traceEllipse(c, 192, 100, 12, 4), 'rgba(220,240,242,0.5)');
  // spout base handle
  drawBranch(ctx, [[148, 70], [134, 66], [128, 56]], 5.4, 4.4, { base: '#8a9994', dark: '#161d1c', hi: '#fff8e0', bark: 0.2, seed: 6, moss: 0 });

  // ---- dish rack with plates & bowls ----
  fillPath(ctx, (c) => traceRound(c, 220, 82, 108, 38, 6), lin(ctx, 0, 82, 0, 120, [[0, '#6d7c78'], [0.4, '#3d4a47'], [1, '#141b1a']]));
  for (let i = 0; i < 5; i += 1) {
    fillPath(ctx, (c) => traceEllipse(c, 236 + i * 20, 88, 13, 20), lin(ctx, 236 + i * 20 - 13, 0, 236 + i * 20 + 13, 0, [[0, '#fff8e4'], [0.4, '#e2d8bc'], [0.75, '#9a9074'], [1, '#4a4432']]));
    strokeTrace(ctx, (c) => traceEllipse(c, 236 + i * 20, 88, 13, 20), 'rgba(8,7,5,0.88)', 2.2, 1);
    fillPath(ctx, (c) => traceEllipse(c, 236 + i * 20, 88, 6.4, 11), 'rgba(190,180,150,0.8)');
  }
  // bowls stack
  for (let i = 0; i < 3; i += 1) {
    fillPath(ctx, (c) => traceSmooth(c, [[288, 108 - i * 6], [292, 116 - i * 6], [310, 120 - i * 6], [328, 116 - i * 6], [332, 108 - i * 6]], true, 0.4), lin(ctx, 286, 100, 334, 122, [[0, '#fff8e4'], [0.4, '#e2d8bc'], [0.75, '#9a9074'], [1, '#4a4432']]));
    strokeTrace(ctx, (c) => traceSmooth(c, [[288, 108 - i * 6], [292, 116 - i * 6], [310, 120 - i * 6], [328, 116 - i * 6], [332, 108 - i * 6]], true, 0.4), 'rgba(8,7,5,0.88)', 2, 1);
  }
  // kettle on the stove-top area (to the right)
  fillPath(ctx, (c) => traceRound(c, 392, 104, 48, 26, 8), lin(ctx, 392, 0, 440, 0, [[0, '#1e2827'], [0.28, '#5c6b67'], [0.5, '#c2ccc6'], [0.72, '#6d7c78'], [0.9, '#2c3735'], [1, '#0c1110']]));
  fillPath(ctx, (c) => traceRound(c, 404, 90, 24, 16, 6), lin(ctx, 404, 0, 428, 0, [[0, '#c2ccc6'], [0.5, '#5c6b67'], [1, '#1c2423']]));
  strokeTrace(ctx, (c) => traceRound(c, 392, 104, 48, 26, 8), 'rgba(6,9,8,0.94)', 2.8, 1);
  drawBranch(ctx, [[436, 108], [456, 100], [464, 86]], 5, 4, { base: '#8a9994', dark: '#161d1c', hi: '#fff8e0', bark: 0.2, seed: 7, moss: 0 });
  drawBranch(ctx, [[396, 108], [380, 96], [376, 80]], 6, 5, { base: '#3d4a47', dark: '#0c1110', hi: '#c2ccc6', bark: 0.2, seed: 8, moss: 0 });
  for (const [sx, sy, sr, al] of [[464, 70, 10, 0.28], [478, 56, 14, 0.18], [494, 44, 18, 0.1]] as const) softEllipse(ctx, sx, sy, sr, sr * 0.8, '#e6e8da', al);
  // hanging utensils on a rail
  fillPath(ctx, (c) => traceRound(c, 246, 120, 0, 0, 0), 'rgba(0,0,0,0)');
  // cutting board & veg at right
  fillPath(ctx, (c) => traceRound(c, 440, 92, 56, 24, 5), lin(ctx, 440, 92, 496, 116, [[0, '#e2c690'], [0.4, '#b08a56'], [0.8, '#6d4e2a'], [1, '#33230f']]));
  strokeTrace(ctx, (c) => traceRound(c, 440, 92, 56, 24, 5), 'rgba(8,6,4,0.92)', 2.6, 1);
  for (let i = 0; i < 3; i += 1) leaf(ctx, 458 + i * 8, 100, 20, 7, -0.9 + i * 0.5, 4, TONES_FERN[3], { glint: i === 1 });
  // small label plate
  parkSign(ctx, 232, 122, 92, 26, {
    bg: '#17352f', border: '#e0b451', seed: 49, rust: 0.4,
    lines: [{ text: 'KITCHEN · 厨房', size: 10, y: 14, font: F_CN_SANS, color: '#f2e6c0', weight: 700, spacing: 1.2 }],
  });
  // warm glow & steam
  glow(ctx, 300, 60, 70, C.sodium, 0.3);
  finishSprite(ctx, w, h, 252, 0.16);
});

prop('vc_freezer', 260, 360, (ctx, w, h) => {
  const baseY = h * 0.92;
  contactShadow(ctx, w * 0.5, baseY - 6, 96, 16, 0.62);
  // puddle on the floor
  fillPath(ctx, (c) => traceBlob(c, w * 0.5 + 10, baseY - 8, 96, 14, 4, 0.16, 12), 'rgba(26,44,46,0.64)');
  softEllipse(ctx, 150, baseY - 10, 46, 6, '#9fd0d6', 0.32);
  // body: brushed stainless upright freezer
  fillPath(ctx, (c) => traceRound(c, 26, 24, 204, baseY - 32, 10), steelGrad(ctx, 26, 20, 230, baseY, 0.3));
  clipTo(ctx, (c) => traceRound(c, 26, 24, 204, baseY - 32, 10), (c) => {
    // door inset
    fillPath(ctx, (p) => traceRound(p, 38, 36, 180, baseY - 58, 8), lin(ctx, 0, 36, 0, baseY, [[0, '#d2dbd6'], [0.18, '#a8b6b0'], [0.42, '#7c8b86'], [0.72, '#4a5856'], [0.9, '#2c3836'], [1, '#141b1a']]));
    strokeTrace(ctx, (p) => traceRound(p, 38, 36, 180, baseY - 58, 8), 'rgba(6,9,8,0.92)', 3.2, 1);
    // vents at the bottom
    for (let i = 0; i < 8; i += 1) {
      ctx.fillStyle = 'rgba(6,10,9,0.72)';
      ctx.fillRect(56, baseY - 58 + i * 5, 140, 2.6);
      ctx.fillStyle = 'rgba(240,246,240,0.24)';
      ctx.fillRect(56, baseY - 55.4 + i * 5, 140, 1.4);
    }
    // frost at the edges & bottom
    for (let i = 0; i < 12; i += 1) {
      const r = rng(61 + i);
      softEllipse(ctx, 44 + r() * 168, baseY - 70 - r() * 26, 14 + r() * 18, 6 + r() * 8, '#e8f6f6', 0.28);
    }
    softEllipse(ctx, 128, 70, 80, 26, '#eef8f8', 0.24);
    // brushed grain
    for (let i = 0; i < 22; i += 1) {
      const r = rng(70 + i);
      c.strokeStyle = r() > 0.5 ? 'rgba(244,250,246,0.18)' : 'rgba(10,14,13,0.16)';
      c.lineWidth = 1 + r() * 1.4;
      c.beginPath();
      c.moveTo(42 + r() * 20, 40 + r() * 100);
      c.lineTo(210 - r() * 20, 40 + r() * 100);
      c.stroke();
    }
    // cold glow from the small window
    glow(ctx, 128, 152, 88, '#9fe6e0', 0.34);
    softEllipse(ctx, 150, 240, 70, 60, '#8ad6d8', 0.22);
    // cold mist at the base
    for (const [sx, sy, sr, al] of [[64, baseY - 30, 24, 0.2], [190, baseY - 24, 28, 0.16], [128, baseY - 16, 40, 0.12]] as const) softEllipse(ctx, sx, sy, sr, sr * 0.6, '#d8f2f2', al);
    noiseOver(ctx, 24, 22, 208, baseY - 40, { seed: 62, alpha: 0.3, scale: 1.3, cells: 5 });
  });
  strokeTrace(ctx, (c) => traceRound(c, 26, 24, 204, baseY - 32, 10), 'rgba(6,9,8,0.94)', 4, 1);
  // door hardware: hinges, big chrome handle, latch
  for (const hy of [72, 160, 250]) {
    fillPath(ctx, (c) => traceRound(c, 20, hy, 22, 34, 5), lin(ctx, 0, hy, 0, hy + 34, [[0, '#eef6f2'], [0.3, '#8a9994'], [0.65, '#3d4a47'], [1, '#0c1110']]));
    strokeTrace(ctx, (c) => traceRound(c, 20, hy, 22, 34, 5), 'rgba(5,8,7,0.94)', 2.6, 1);
    rivets(ctx, [[28, hy + 8], [28, hy + 26]], 2.6);
  }
  // handle bar
  drawBranch(ctx, [[196, 156], [216, 154], [222, 168], [222, 214], [214, 228], [198, 228]], 9, 8, { base: '#b8c4be', dark: '#1c2423', hi: '#ffffff', bark: 0.18, seed: 5, moss: 0 });
  fillPath(ctx, (c) => traceRound(c, 188, 152, 18, 76, 7), lin(ctx, 188, 0, 206, 0, [[0, '#4a5856'], [0.3, '#b8c4be'], [0.5, '#f4faf6'], [0.72, '#8a9994'], [1, '#232d2b']]));
  strokeTrace(ctx, (c) => traceRound(c, 188, 152, 18, 76, 7), 'rgba(5,8,7,0.94)', 2.6, 1);
  // small inspection window (frosted, cold glow)
  fillPath(ctx, (c) => traceRound(c, 76, 96, 104, 86, 8), lin(ctx, 0, 96, 0, 182, [[0, '#2a4a4c'], [0.4, '#163436'], [0.8, '#0a1e20'], [1, '#061214']]));
  clipTo(ctx, (c) => traceRound(c, 76, 96, 104, 86, 8), (c) => {
    softEllipse(ctx, 128, 140, 54, 40, '#8fe0d8', 0.42);
    // shelves & specimen jars silhouettes inside
    for (let r = 0; r < 2; r += 1) {
      ctx.fillStyle = 'rgba(8,20,20,0.72)';
      ctx.fillRect(76, 122 + r * 32, 104, 4);
      for (let k = 0; k < 4; k += 1) {
        fillPath(ctx, (p) => traceRound(p, 86 + k * 23, 102 + r * 32, 14, 20, 4), 'rgba(10,26,26,0.82)');
        fillPath(ctx, (p) => traceRound(p, 88 + k * 23, 104 + r * 32, 10, 16, 3), `rgba(${180 + r * 30},${90 + k * 20},${40},0.5)`);
      }
    }
    // frost & condensation
    for (let i = 0; i < 26; i += 1) {
      const r = rng(64 + i);
      ctx.fillStyle = `rgba(232,250,250,${0.14 + r() * 0.3})`;
      c.beginPath();
      c.ellipse(78 + r() * 100, 98 + r() * 82, 2 + r() * 5, 1 + r() * 3, r() * 3, 0, Math.PI * 2);
      c.fill();
    }
    ctx.fillStyle = 'rgba(240,252,252,0.16)';
    c.beginPath();
    c.moveTo(76, 96);
    c.lineTo(124, 96);
    c.lineTo(96, 182);
    c.lineTo(76, 182);
    c.closePath();
    c.fill();
  });
  strokeTrace(ctx, (c) => traceRound(c, 76, 96, 104, 86, 8), 'rgba(6,9,8,0.94)', 4, 1);
  // frost bloom around the window frame
  for (let i = 0; i < 12; i += 1) {
    const r = rng(66 + i);
    softEllipse(ctx, 76 + r() * 104, 96 + r() * 86, 8 + r() * 10, 4 + r() * 6, '#f2fbfb', 0.3);
  }

  // digital temperature readout
  fillPath(ctx, (c) => traceRound(c, 152, 58, 52, 24, 4), lin(ctx, 0, 58, 0, 82, [[0, '#0c1414'], [1, '#050909']]));
  strokeTrace(ctx, (c) => traceRound(c, 152, 58, 52, 24, 4), 'rgba(6,9,8,0.94)', 2.4, 1);
  textAt(ctx, '-18°C', 178, 71, 13, '#8ff2e0', { font: '"SFMono-Regular",Menlo,monospace', weight: 700, spacing: 1 });
  glow(ctx, 178, 70, 26, '#8ff2e0', 0.44);
  // warning label
  parkSign(ctx, 46, 212, 96, 52, {
    bg: '#d9b03c', border: '#14150f', seed: 67, rust: 0.5,
    lines: [{ text: '冷藏样本', size: 14, y: 17, font: F_CN_SERIF, color: '#14150f', weight: 800 }, { text: 'COLD STORAGE', size: 7, y: 34, font: F_EN_SANS, color: '#14150f', spacing: 1 }],
  });
  // top vent & brand strip
  fillPath(ctx, (c) => traceRound(c, 40, 28, 176, 12, 4), lin(ctx, 0, 28, 0, 40, [[0, '#b8c4be'], [0.4, '#6d7c78'], [0.8, '#2c3735'], [1, '#0c1110']]));
  textAt(ctx, 'NUBLAR · COLD', 128, 209, 7.6, 'rgba(240,246,240,0.66)', { spacing: 2, font: F_EN_SANS });
  // drips & small ice shards at base
  for (const [dx, dy] of [[56, baseY - 14], [92, baseY - 8], [188, baseY - 12]] as const) {
    fillPath(ctx, (c) => traceBlob(c, dx, dy, 8, 5, dx, 0.2, 8), lin(ctx, 0, dy - 5, 0, dy + 5, [[0, '#eefafa'], [0.5, '#a8d4d8'], [1, '#3a6066']]));
  }
  // cold mist drifting out
  for (const [sx, sy, sr, al] of [[62, baseY - 6, 26, 0.2], [212, baseY - 4, 30, 0.16], [140, baseY - 2, 44, 0.12]] as const) softEllipse(ctx, sx, sy, sr, sr * 0.5, '#e2f6f6', al);
  finishSprite(ctx, w, h, 253, 0.16);
});

prop('vc_control_console', 500, 290, (ctx, w, h) => {
  ctx.save();
  ctx.translate(14, 0);
  const baseY = h * 0.92;
  contactShadow(ctx, w * 0.5, baseY - 6, 204, 20, 0.64);
  // base plinth & cabinet
  fillPath(ctx, (c) => traceRound(c, 40, baseY - 34, 390, 34, 6), lin(ctx, 0, baseY - 34, 0, baseY, [[0, '#3a4744'], [0.45, '#1e2827'], [1, '#080c0b']]));
  strokeTrace(ctx, (c) => traceRound(c, 40, baseY - 34, 390, 34, 6), 'rgba(5,8,7,0.94)', 3.2, 1);
  fillPath(ctx, (c) => traceRound(c, 46, baseY - 20, 378, 8, 3), lin(ctx, 0, baseY - 20, 0, baseY - 12, [[0, '#8a9994'], [0.4, '#3d4a47'], [1, '#101615']]));
  // console front (dark steel with vents & panel seams)
  const body: Pt[] = [[32, baseY - 34], [36, 172], [54, 150], [418, 150], [438, 172], [442, baseY - 34]];
  fillPath(ctx, (c) => traceSmooth(c, body, true, 0.12), lin(ctx, 36, 150, 438, baseY, [[0, '#55635f'], [0.22, '#333f3c'], [0.54, '#1e2827'], [0.82, '#0f1615'], [1, '#070a0a']]));
  clipTo(ctx, (c) => traceSmooth(c, body, true, 0.12), (c) => {
    for (const px of [130, 236, 342]) {
      c.strokeStyle = 'rgba(6,10,9,0.72)';
      c.lineWidth = 3;
      c.beginPath();
      c.moveTo(px, 158);
      c.lineTo(px, baseY - 36);
      c.stroke();
      c.strokeStyle = 'rgba(200,214,208,0.16)';
      c.lineWidth = 1.6;
      c.beginPath();
      c.moveTo(px + 3, 158);
      c.lineTo(px + 3, baseY - 36);
      c.stroke();
    }
    for (let i = 0; i < 6; i += 1) {
      ctx.fillStyle = 'rgba(4,7,7,0.72)';
      ctx.fillRect(70 + i * 10, 198, 5, 62);
    }
    // label plate
    fillPath(ctx, (p) => traceRound(p, 184, 190, 104, 36, 5), lin(ctx, 0, 190, 0, 226, [[0, '#17352f'], [0.5, '#0e2420'], [1, '#06100e']]));
    c.strokeStyle = 'rgba(224,180,81,0.86)';
    c.lineWidth = 2.6;
    c.beginPath();
    c.roundRect(188, 194, 96, 28, 3);
    c.stroke();
    textAt(ctx, '控制室', 236, 204, 13, '#f6edd6', { font: F_CN_SERIF, weight: 800, spacing: 2 });
    textAt(ctx, 'CONTROL ROOM', 236, 217, 6.4, '#f2b85c', { spacing: 1.6, font: F_EN_SANS, weight: 700 });
    // cool glow from screens
    softEllipse(ctx, 240, 168, 190, 26, '#6fe0c0', 0.24);
    softEllipse(ctx, 140, baseY - 32, 90, 14, C.sodium, 0.24);
    noiseOver(ctx, 30, 148, 414, baseY - 170, { seed: 71, alpha: 0.36, scale: 1.3, cells: 5 });
  });
  strokeTrace(ctx, (c) => traceSmooth(c, body, true, 0.12), 'rgba(5,8,7,0.94)', 3.8, 1);
  // sloped control deck
  const deck: Pt[] = [[30, 156], [44, 122], [70, 110], [404, 110], [430, 122], [444, 156]];
  fillPath(ctx, (c) => traceSmooth(c, deck, true, 0.12), lin(ctx, 40, 106, 430, 160, [[0, '#6d7c78'], [0.24, '#3f4d49'], [0.58, '#252f2d'], [0.86, '#101615'], [1, '#070a0a']]));
  clipTo(ctx, (c) => traceSmooth(c, deck, true, 0.12), (c) => {
    // illuminated buttons rows
    const cols = ['#ffc46b', '#6fe0c0', '#ff5a3c', '#ffc46b', '#6fe0c0', '#e6ece6'];
    for (let r = 0; r < 2; r += 1) {
      for (let i = 0; i < 16; i += 1) {
        const bx = 92 + i * 18;
        const by = 124 + r * 14;
        const col = cols[(i + r * 2) % cols.length];
        fillPath(ctx, (p) => traceRound(p, bx, by, 11, 8, 2.4), lin(ctx, 0, by, 0, by + 8, [[0, lighten(col, 0.5)], [0.5, col], [1, darken(col, 0.55)]]));
        c.strokeStyle = 'rgba(6,9,8,0.9)';
        c.lineWidth = 1.6;
        c.stroke();
        glow(ctx, bx + 5.5, by + 4, 10, col, 0.42);
      }
    }
    // big levers on the right
    for (let i = 0; i < 3; i += 1) {
      const lx = 372 + i * 20;
      fillPath(ctx, (p) => traceRound(p, lx - 6, 138, 12, 18, 3), '#0c1212');
      drawBranch(c, [[lx, 146], [lx + 2, 130], [lx + 6, 118]], 4.6, 4.2, { base: i === 0 ? '#c94a2a' : '#8a9994', dark: '#0c1110', hi: '#fff8e0', bark: 0.18, seed: i + 1, moss: 0 });
      fillPath(ctx, (p) => traceEllipse(p, lx + 6, 116, 6, 6), i === 0 ? '#ff7a4a' : '#d2dbd6');
      glow(ctx, lx + 6, 116, 14, i === 0 ? C.red : C.amber, 0.44);
    }
    // small gauge
    fillPath(ctx, (p) => traceEllipse(p, 66, 126, 16, 12), rad(ctx, 64, 124, 1, 18, [[0, '#fffbe8'], [0.55, '#d2c8a8'], [1, '#3a3420']]));
    c.strokeStyle = 'rgba(8,10,8,0.9)';
    c.lineWidth = 2.4;
    c.beginPath();
    c.ellipse(66, 126, 16, 12, 0, 0, Math.PI * 2);
    c.stroke();
    c.strokeStyle = '#a3261a';
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(66, 126);
    c.lineTo(74, 118);
    c.stroke();
    noiseOver(ctx, 28, 108, 420, 52, { seed: 72, alpha: 0.3, scale: 1.1, cells: 5 });
    wetLine(ctx, [[50, 120], [150, 113], [300, 114]], 'rgba(238,246,242,0.44)', 2.4, 0.54);
  });
  strokeTrace(ctx, (c) => traceSmooth(c, deck, true, 0.12), 'rgba(5,8,7,0.94)', 3.6, 1);
  // monitors on top
  fillPath(ctx, (c) => traceRound(c, 118, 100, 30, 14, 4), lin(ctx, 0, 100, 0, 114, [[0, '#5c6b67'], [1, '#141b1a']]));
  monitorScreen(ctx, 54, 30, 116, 72, 'map', 11);
  monitorScreen(ctx, 190, 16, 158, 88, 'fence', 12);
  monitorScreen(ctx, 366, 34, 96, 68, 'camera', 13);
  // keyboard
  fillPath(ctx, (c) => traceRound(c, 170, 128, 108, 22, 4), lin(ctx, 0, 128, 0, 150, [[0, '#c2ccc6'], [0.35, '#6d7c78'], [0.75, '#2c3735'], [1, '#0c1110']]));
  for (let r = 0; r < 2; r += 1) {
    for (let i = 0; i < 11; i += 1) {
      ctx.fillStyle = 'rgba(10,14,13,0.76)';
      ctx.fillRect(176 + i * 9, 132 + r * 6, 7, 4.4);
    }
  }
  // desk mic
  drawBranch(ctx, [[330, 132], [334, 110], [346, 96], [360, 92]], 4.4, 3.6, { base: '#3d4a47', dark: '#0c1110', hi: '#c2ccc6', bark: 0.2, seed: 9, moss: 0 });
  fillPath(ctx, (c) => traceRound(c, 354, 82, 22, 14, 6), lin(ctx, 0, 82, 0, 96, [[0, '#5c6b67'], [0.5, '#232d2b'], [1, '#080c0b']]));
  // glow accents
  glow(ctx, 126, 56, 60, '#6fe0c0', 0.3);
  glow(ctx, 270, 46, 84, '#6fe0c0', 0.28);
  glow(ctx, 414, 70, 54, '#ffc04a', 0.26);
  ctx.restore();
  finishSprite(ctx, w, h, 254, 0.16);
});

prop('vc_monitor_wall', 505, 385, (ctx, w, h) => {
  const baseY = h * 0.92;
  contactShadow(ctx, w * 0.5, baseY - 6, 224, 18, 0.6);
  // steel rack cabinet
  fillPath(ctx, (c) => traceRound(c, 30, 24, 446, baseY - 32, 8), lin(ctx, 30, 20, 476, baseY, [[0, '#4a5856'], [0.2, '#333f3c'], [0.5, '#1e2827'], [0.8, '#0f1615'], [1, '#070a0a']]));
  clipTo(ctx, (c) => traceRound(c, 30, 24, 446, baseY - 32, 8), (c) => {
    // side vents
    for (let i = 0; i < 9; i += 1) {
      ctx.fillStyle = 'rgba(4,7,7,0.8)';
      ctx.fillRect(38, 60 + i * 24, 18, 10);
      ctx.fillRect(452, 60 + i * 24, 18, 10);
    }
    // horizontal rack rails
    for (const ry of [176, 306]) {
      ctx.fillStyle = 'rgba(8,12,11,0.6)';
      ctx.fillRect(30, ry, 446, 8);
      ctx.fillStyle = 'rgba(200,214,208,0.2)';
      ctx.fillRect(30, ry, 446, 2.4);
      rivets(ctx, Array.from({ length: 10 }, (_, i) => [58 + i * 44, ry + 4] as Pt), 2.8);
    }
    // cables at the bottom
    for (let i = 0; i < 12; i += 1) {
      const r = rng(81 + i);
      const x = 60 + i * 32;
      c.strokeStyle = i % 3 === 0 ? 'rgba(200,60,40,0.72)' : i % 3 === 1 ? 'rgba(200,160,70,0.66)' : 'rgba(20,26,25,0.86)';
      c.lineWidth = 3.4 + r() * 2;
      c.beginPath();
      c.moveTo(x, 300);
      c.bezierCurveTo(x + 14, 320, x - 16, 336, x + 6 + r() * 10, baseY - 44);
      c.stroke();
    }
    // hazard strip at the base
    hazardStripes(c, 34, baseY - 46, 438, 16, 12, '#c9a53a', '#14140f', 0.9);
    ctx.fillStyle = 'rgba(4,7,6,0.6)';
    ctx.fillRect(30, baseY - 48, 446, 3);
    // cool & alert screen glows
    softEllipse(ctx, 140, 120, 120, 80, '#6fe0c0', 0.18);
    softEllipse(ctx, 380, 120, 90, 70, '#ffc04a', 0.16);
    softEllipse(ctx, 260, 250, 130, 70, '#8fd8e0', 0.14);
    noiseOver(ctx, 28, 22, 450, baseY - 40, { seed: 82, alpha: 0.34, scale: 1.4, cells: 5 });
  });
  strokeTrace(ctx, (c) => traceRound(c, 30, 24, 446, baseY - 32, 8), 'rgba(5,8,7,0.94)', 4, 1);
  // monitors: 4 top row, 4 bottom row
  const kinds: ('fence' | 'camera' | 'static' | 'alert' | 'map' | 'data' | 'off')[] = ['fence', 'camera', 'alert', 'camera', 'map', 'static', 'camera', 'data'];
  for (let r = 0; r < 2; r += 1) {
    for (let i = 0; i < 4; i += 1) {
      const mw = 98;
      const mh = 64;
      const mx = 48 + i * 104;
      const my = 42 + r * 128;
      monitorScreen(ctx, mx, my, mw, mh, kinds[r * 4 + i], 20 + r * 4 + i);
      // second small LED strip below each monitor
      fillPath(ctx, (c) => traceRound(c, mx - 5, my + mh + 8, mw + 10, 10, 3), lin(ctx, 0, my + mh + 8, 0, my + mh + 18, [[0, '#5c6b67'], [0.5, '#2c3735'], [1, '#0c1110']]));
      for (let k = 0; k < 4; k += 1) {
        ctx.fillStyle = k === (i + r) % 4 ? '#7fe0a0' : k === 2 ? '#ff5a3c' : '#3a4a44';
        ctx.fillRect(mx + 6 + k * 20, my + mh + 11, 8, 3.4);
      }
    }
  }
  // top title strip
  fillPath(ctx, (c) => traceRound(c, 152, 276, 196, 36, 5), lin(ctx, 0, 276, 0, 312, [[0, '#17352f'], [0.5, '#0e2420'], [1, '#06100e']]));
  strokeTrace(ctx, (c) => traceRound(c, 152, 276, 196, 36, 5), 'rgba(8,7,5,0.94)', 2.8, 1);
  textAt(ctx, '安保监控 · SECURITY GRID', 250, 294, 12, '#f2e6c0', { font: F_CN_SANS, weight: 700, spacing: 1.4 });
  // side status lamps
  for (const [lx, ly, col] of [[44, 34, '#7fe0a0'], [460, 34, C.red]] as const) {
    fillPath(ctx, (c) => traceEllipse(c, lx, ly, 4.4, 4.4), rad(ctx, lx - 1, ly - 1, 0.4, 6, [[0, '#fffbe8'], [0.45, col], [1, '#3a2a10']]));
    glow(ctx, lx, ly, 16, col, 0.56);
  }
  finishSprite(ctx, w, h, 255, 0.16);
});

prop('vc_breaker_panel', 285, 295, (ctx, w, h) => {
  const baseY = h * 0.92;
  contactShadow(ctx, w * 0.5, baseY - 6, 116, 18, 0.62);
  // cabinet shell
  fillPath(ctx, (c) => traceRound(c, 28, 22, 230, baseY - 30, 8), lin(ctx, 28, 20, 258, baseY, [[0, '#6d7c78'], [0.22, '#3f4d49'], [0.52, '#252f2d'], [0.82, '#101615'], [1, '#070a0a']]));
  clipTo(ctx, (c) => traceRound(c, 28, 22, 230, baseY - 30, 8), (c) => {
    // inner backplate
    fillPath(ctx, (p) => traceRound(p, 42, 36, 202, baseY - 58, 5), lin(ctx, 0, 36, 0, baseY, [[0, '#3d4a47'], [0.4, '#232d2b'], [0.82, '#101615'], [1, '#060909']]));
    c.strokeStyle = 'rgba(4,7,7,0.86)';
    c.lineWidth = 4;
    c.beginPath();
    c.roundRect(42, 36, 202, baseY - 58, 5);
    c.stroke();
    // 3 big knife switches I / II / III
    for (let i = 0; i < 3; i += 1) {
      const sx = 82 + i * 60;
      // porcelain base
      fillPath(ctx, (p) => traceRound(p, sx - 24, 96, 48, 112, 6), lin(ctx, 0, 96, 0, 208, [[0, '#e6dfc8'], [0.3, '#b8ae90'], [0.66, '#7a7258'], [1, '#2e2c20']]));
      strokeTrace(ctx, (p) => traceRound(p, sx - 24, 96, 48, 112, 6), 'rgba(6,9,8,0.9)', 2.8, 1);
      // label
      textAt(ctx, ['I', 'II', 'III'][i], sx, 116, 22, '#231f14', { font: F_EN_SERIF, weight: 800 });
      // contacts
      fillPath(ctx, (p) => traceRound(p, sx - 16, 128, 32, 12, 3), lin(ctx, 0, 128, 0, 140, [[0, '#fff0bc'], [0.4, C.brassLit], [0.8, C.brass], [1, '#3a280e']]));
      fillPath(ctx, (p) => traceRound(p, sx - 16, 188, 32, 12, 3), lin(ctx, 0, 188, 0, 200, [[0, '#fff0bc'], [0.4, C.brassLit], [0.8, C.brass], [1, '#3a280e']]));
      // blade lever (up = off / down = on; show I,II down/on, III up/off)
      const on = i < 2;
      drawBranch(c, on ? [[sx, 150], [sx + 2, 172], [sx + 4, 196]] : [[sx, 150], [sx - 4, 126], [sx - 8, 100]], 8, 7, { base: i === 0 ? '#8a9994' : '#6d7c78', dark: '#0c1110', hi: '#fff8e0', bark: 0.16, seed: i + 1, moss: 0 });
      // red insulated handle
      fillPath(ctx, (p) => traceRound(p, (on ? sx + 4 : sx - 8) - 16, (on ? 196 : 96) - 10, 32, 22, 8), lin(ctx, 0, (on ? 196 : 96) - 10, 0, (on ? 196 : 96) + 12, [[0, '#ff9a6a'], [0.35, '#e04a2a'], [0.72, '#a3261a'], [1, '#3a0c08']]));
      strokeTrace(ctx, (p) => traceRound(p, (on ? sx + 4 : sx - 8) - 16, (on ? 196 : 96) - 10, 32, 22, 8), 'rgba(6,8,7,0.92)', 2.6, 1);
      softEllipse(ctx, (on ? sx + 4 : sx - 8) - 4, (on ? 196 : 96) - 4, 8, 4, '#ffe6d0', 0.5);
      // state lamp
      fillPath(ctx, (p) => traceEllipse(p, sx, 220, 5.6, 5.6), rad(ctx, sx - 1.4, 218.6, 0.4, 7, [[0, '#fffbe8'], [0.45, on ? '#7fe0a0' : C.red], [1, '#2a1a0a']]));
      glow(ctx, sx, 220, 18, on ? '#7fe0a0' : C.red, 0.56);
    }
    // busbars across the top
    for (const [by, col] of [[52, '#d9a23c'], [64, '#b04a2a'], [76, '#3a6b7a']] as const) {
      fillPath(ctx, (p) => traceRound(p, 48, by, 190, 7, 3), lin(ctx, 0, by, 0, by + 7, [[0, lighten(col, 0.5)], [0.45, col], [1, darken(col, 0.62)]]));
      strokeTrace(ctx, (p) => traceRound(c, 48, by, 190, 7, 3), 'rgba(6,8,7,0.9)', 1.8, 1);
    }
    // gauges at top corners
    for (const gx of [66, 220]) {
      fillPath(ctx, (p) => traceEllipse(p, gx, 72, 14, 12), rad(ctx, gx - 2, 70, 1, 16, [[0, '#fffbe8'], [0.5, '#d2c8a8'], [1, '#3a3420']]));
      c.strokeStyle = 'rgba(8,10,8,0.9)';
      c.lineWidth = 2.4;
      c.beginPath();
      c.ellipse(gx, 72, 14, 12, 0, 0, Math.PI * 2);
      c.stroke();
      c.strokeStyle = '#a3261a';
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(gx, 72);
      c.lineTo(gx + (gx < 100 ? 6 : -7), 64);
      c.stroke();
    }
    // thick cables at the bottom
    for (let i = 0; i < 6; i += 1) {
      const cx = 56 + i * 34;
      c.strokeStyle = ['#b04a2a', '#d9a23c', '#3a6b7a', '#1a2422', '#b04a2a', '#1a2422'][i];
      c.lineWidth = 6;
      c.beginPath();
      c.moveTo(cx, baseY - 42);
      c.bezierCurveTo(cx + 8, baseY - 28, cx - 8, baseY - 22, cx + 4, baseY - 8);
      c.stroke();
      c.strokeStyle = 'rgba(240,244,240,0.26)';
      c.lineWidth = 1.8;
      c.beginPath();
      c.moveTo(cx - 1.4, baseY - 42);
      c.bezierCurveTo(cx + 6, baseY - 28, cx - 10, baseY - 22, cx + 2, baseY - 8);
      c.stroke();
    }
    // warning sticker
    fillPath(ctx, (p) => tracePoly(p, [[130, 224], [156, 268], [104, 268]]), '#e0b83c');
    c.strokeStyle = 'rgba(10,10,8,0.92)';
    c.lineWidth = 2.8;
    c.stroke();
    fillPath(ctx, (p) => tracePoly(p, [[131, 234], [137, 250], [132, 250], [136, 262], [124, 248], [129, 248]]), '#14150f');
    noiseOver(ctx, 40, 34, 206, baseY - 60, { seed: 73, alpha: 0.34, scale: 1.2, cells: 5 });
  });
  strokeTrace(ctx, (c) => traceRound(c, 28, 22, 230, baseY - 30, 8), 'rgba(5,8,7,0.94)', 4, 1);
  // top title plate
  fillPath(ctx, (c) => traceRound(c, 62, 10, 162, 34, 5), lin(ctx, 0, 10, 0, 44, [[0, '#17352f'], [0.5, '#0e2420'], [1, '#06100e']]));
  strokeTrace(ctx, (c) => traceRound(c, 62, 10, 162, 34, 5), 'rgba(8,7,5,0.94)', 2.8, 1);
  textAt(ctx, '主配电 · MAIN POWER', 143, 27, 13, '#f2e6c0', { font: F_CN_SANS, weight: 700, spacing: 1.4 });
  // red glow accent
  glow(ctx, 143, 220, 74, C.red, 0.32);
  glow(ctx, 143, 74, 60, C.amber, 0.26);
  finishSprite(ctx, w, h, 256, 0.16);
});

prop('vc_security_desk', 445, 265, (ctx, w, h) => {
  const baseY = h * 0.92;
  contactShadow(ctx, w * 0.5, baseY - 6, 194, 20, 0.64);
  // desk pedestal & front
  fillPath(ctx, (c) => traceRound(c, 26, baseY - 30, 392, 30, 5), lin(ctx, 0, baseY - 30, 0, baseY, [[0, '#3a4744'], [0.5, '#1c2625'], [1, '#070a09']]));
  // front body (dark wood + steel trim)
  const body: Pt[] = [[30, baseY - 30], [34, 142], [56, 122], [388, 122], [412, 142], [416, baseY - 30]];
  fillPath(ctx, (c) => traceSmooth(c, body, true, 0.12), lin(ctx, 36, 122, 412, baseY, [[0, '#7a5a34'], [0.24, '#4a3420'], [0.56, '#2e2014'], [0.84, '#160f09'], [1, '#0a0705']]));
  clipTo(ctx, (c) => traceSmooth(c, body, true, 0.12), (c) => {
    // panels
    for (const [px, pw] of [[48, 104], [166, 112], [292, 108]] as const) {
      c.strokeStyle = 'rgba(8,5,3,0.76)';
      c.lineWidth = 5;
      c.beginPath();
      c.roundRect(px, 152, pw, 66, 8);
      c.stroke();
      c.strokeStyle = 'rgba(240,210,158,0.24)';
      c.lineWidth = 2;
      c.beginPath();
      c.roundRect(px + 5, 157, pw - 10, 56, 6);
      c.stroke();
    }
    // plate
    fillPath(ctx, (p) => traceRound(p, 148, 168, 134, 40, 5), lin(ctx, 0, 168, 0, 208, [[0, '#17352f'], [0.5, '#0e2420'], [1, '#06100e']]));
    c.strokeStyle = 'rgba(224,180,81,0.9)';
    c.lineWidth = 3;
    c.beginPath();
    c.roundRect(152, 172, 126, 32, 4);
    c.stroke();
    textAt(ctx, '保安室', 215, 184, 15, '#f6edd6', { font: F_CN_SERIF, weight: 800, spacing: 3 });
    textAt(ctx, 'SECURITY', 215, 198, 7.2, '#f2b85c', { spacing: 2.2, font: F_EN_SANS, weight: 700 });
    // wood grain, scuffs & cool glow
    const rr = rng(61);
    for (let i = 0; i < 12; i += 1) {
      c.strokeStyle = rr() > 0.5 ? 'rgba(244,218,168,0.14)' : 'rgba(8,5,3,0.34)';
      c.lineWidth = 1 + rr() * 1.6;
      const y = 128 + rr() * 100;
      c.beginPath();
      c.moveTo(36, y);
      c.bezierCurveTo(120, y + 4, 260, y - 4, 410, y + 2);
      c.stroke();
    }
    softEllipse(ctx, 200, 146, 140, 18, '#8fd8e0', 0.22);
    softEllipse(ctx, 320, 160, 60, 30, C.sodium, 0.24);
    noiseOver(ctx, 28, 120, 392, 130, { seed: 62, alpha: 0.36, scale: 1.4, cells: 5 });
  });
  strokeTrace(ctx, (c) => traceSmooth(c, body, true, 0.12), 'rgba(6,5,3,0.94)', 3.8, 1);
  // desktop slab
  fillPath(ctx, (c) => traceSmooth(c, [[18, 132], [34, 104], [66, 92], [378, 92], [412, 106], [430, 132], [418, 146], [30, 146]], true, 0.12), lin(ctx, 30, 90, 420, 146, [[0, '#b08a56'], [0.24, '#7a5a34'], [0.56, '#4a3420'], [0.82, '#2a1c10'], [1, '#120c07']]));
  clipTo(ctx, (c) => traceSmooth(c, [[18, 132], [34, 104], [66, 92], [378, 92], [412, 106], [430, 132], [418, 146], [30, 146]], true, 0.12), (c) => {
    for (let i = 0; i < 8; i += 1) {
      c.strokeStyle = 'rgba(8,5,3,0.4)';
      c.lineWidth = 1.6;
      c.beginPath();
      c.moveTo(30, 104 + i * 5);
      c.bezierCurveTo(150, 98 + i * 5, 300, 110 + i * 5, 420, 104 + i * 5);
      c.stroke();
    }
    softEllipse(ctx, 160, 108, 120, 12, '#ffd8a0', 0.32);
    noiseOver(ctx, 18, 90, 414, 58, { seed: 63, alpha: 0.3, scale: 1.2, cells: 5 });
    wetLine(ctx, [[36, 100], [150, 94], [380, 96]], 'rgba(255,240,208,0.44)', 2.4, 0.54);
  });
  strokeTrace(ctx, (c) => traceSmooth(c, [[18, 132], [34, 104], [66, 92], [378, 92], [412, 106], [430, 132], [418, 146], [30, 146]], true, 0.12), 'rgba(6,5,3,0.94)', 3.6, 1);

  // ---- on the desk: monitors, radio, lamp, logbook, mug, keys ----
  monitorScreen(ctx, 66, 30, 126, 82, 'camera', 31);
  monitorScreen(ctx, 208, 40, 108, 72, 'map', 32);
  fillPath(ctx, (c) => traceRound(c, 126, 88, 26, 12, 4), lin(ctx, 0, 88, 0, 100, [[0, '#5c6b67'], [1, '#141b1a']]));
  fillPath(ctx, (c) => traceRound(c, 250, 92, 24, 10, 4), lin(ctx, 0, 92, 0, 102, [[0, '#5c6b67'], [1, '#141b1a']]));
  // radio base
  fillPath(ctx, (c) => traceRound(c, 330, 68, 70, 44, 6), lin(ctx, 330, 0, 400, 0, [[0, '#5c6b67'], [0.28, '#2c3735'], [0.66, '#161d1c'], [1, '#080c0b']]));
  fillPath(ctx, (c) => traceRound(c, 336, 74, 58, 22, 3), lin(ctx, 0, 74, 0, 96, [[0, '#2a3331'], [1, '#0c1110']]));
  for (let i = 0; i < 7; i += 1) {
    ctx.fillStyle = 'rgba(180,196,190,0.42)';
    ctx.fillRect(340 + i * 7, 77, 4, 16);
  }
  fillPath(ctx, (c) => traceRound(c, 340, 100, 28, 8, 3), '#0c1110');
  textAt(ctx, '88.7', 370, 105, 7, '#ffc04a', { font: 'Menlo,monospace', weight: 700, spacing: 0.6 });
  glow(ctx, 370, 104, 14, C.amber, 0.44);
  fillPath(ctx, (c) => traceEllipse(c, 390, 78, 4, 4), rad(ctx, 389, 77, 0.4, 5, [[0, '#fffbe8'], [0.4, C.red], [1, '#3a0a06']]));
  glow(ctx, 390, 78, 12, C.red, 0.5);
  // handset + coiled cord
  ctx.strokeStyle = '#141b1a';
  ctx.lineWidth = 3.4;
  ctx.beginPath();
  ctx.moveTo(330, 92);
  ctx.bezierCurveTo(316, 104, 324, 122, 312, 132);
  ctx.stroke();
  drawRope(ctx, [[306, 100], [310, 114], [304, 126]], 6.4, 6, '#232d2b', { hi: '#8a9a94', dark: '#050807', twist: false, seed: 33 });
  fillPath(ctx, (c) => traceRound(c, 300, 90, 12, 40, 6), lin(ctx, 300, 0, 312, 0, [[0, '#5c6b67'], [0.4, '#2c3735'], [1, '#0c1110']]));
  strokeTrace(ctx, (c) => traceRound(c, 300, 90, 12, 40, 6), 'rgba(5,8,7,0.94)', 2.2, 1);
  // desk lamp
  fillPath(ctx, (c) => traceRound(c, 396, 100, 30, 8, 4), lin(ctx, 0, 100, 0, 108, [[0, '#fff0bc'], [0.4, C.brassLit], [0.8, C.brassDark], [1, '#2a1c08']]));
  drawBranch(ctx, [[410, 100], [412, 72], [398, 54], [376, 46]], 4.4, 3.6, { base: C.brass, dark: C.brassDark, hi: C.brassHi, bark: 0.2, seed: 5, moss: 0 });
  fillPath(ctx, (c) => traceSmooth(c, [[366, 36], [396, 32], [404, 48], [392, 62], [368, 56]], true, 0.4), lin(ctx, 368, 30, 404, 62, [[0, '#fff0bc'], [0.35, C.brassLit], [0.7, C.brass], [1, '#3a280e']]));
  fillPath(ctx, (c) => traceEllipse(c, 382, 62, 16, 7), rad(ctx, 380, 60, 1, 20, [[0, '#fffbe8'], [0.45, C.amber], [0.85, '#e08a30'], [1, '#6a3410']]));
  glow(ctx, 382, 68, 66, C.sodium, 0.74);
  // logbook + pen
  fillPath(ctx, (c) => tracePoly(c, [[188, 104], [262, 98], [268, 118], [196, 124]], true), lin(ctx, 0, 98, 0, 124, [[0, '#f2ecd8'], [0.6, '#cfc4a4'], [1, '#8a8264']]));
  strokeTrace(ctx, (c) => tracePoly(c, [[188, 104], [262, 98], [268, 118], [196, 124]], true), 'rgba(8,7,5,0.86)', 2.2, 1);
  ctx.strokeStyle = 'rgba(70,58,40,0.6)';
  ctx.lineWidth = 1.6;
  for (let i = 0; i < 4; i += 1) {
    ctx.beginPath();
    ctx.moveTo(196 + i * 2, 108 + i * 4);
    ctx.lineTo(256 + i * 2, 103 + i * 4);
    ctx.stroke();
  }
  drawBranch(ctx, [[248, 100], [270, 94], [284, 88]], 3.6, 2.6, { base: '#161d1c', dark: '#050807', hi: '#8a9a94', bark: 0.1, seed: 6, moss: 0 });
  // mug
  fillPath(ctx, (c) => traceRound(c, 300, 108, 24, 24, 5), lin(ctx, 300, 0, 324, 0, [[0, '#f6f0de'], [0.35, '#d2c8ac'], [0.7, '#8a8268'], [1, '#3a3628']]));
  fillPath(ctx, (c) => traceEllipse(c, 312, 110, 10, 4), '#2a1a0e');
  ctx.strokeStyle = '#c4b896';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(326, 120, 8, -1.2, 1.2);
  ctx.stroke();
  // keys on a ring
  ctx.strokeStyle = '#c4b896';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(72, 118, 7, 0, Math.PI * 2);
  ctx.stroke();
  for (let i = 0; i < 3; i += 1) {
    ctx.save();
    ctx.translate(72, 118);
    ctx.rotate(0.3 + i * 0.5);
    fillPath(ctx, (c) => traceRound(c, 6, -3, 26, 6, 2), lin(ctx, 0, -3, 0, 3, [[0, '#fff0bc'], [0.45, C.brassLit], [1, C.brassDark]]));
    strokeTrace(ctx, (c) => traceRound(c, 6, -3, 26, 6, 2), 'rgba(8,7,5,0.86)', 1.8, 1);
    ctx.restore();
  }
  glow(ctx, 126, 58, 60, '#6fe0c0', 0.28);
  glow(ctx, 252, 68, 52, '#6fe0c0', 0.24);
  finishSprite(ctx, w, h, 257, 0.16);
});

prop('vc_lab_bench', 470, 265, (ctx, w, h) => {
  const baseY = h * 0.92;
  contactShadow(ctx, w * 0.5, baseY - 6, 204, 20, 0.62);
  // legs & under-shelf
  const leg = (lx: number) => {
    fillPath(ctx, (c) => traceRound(c, lx - 9, 150, 18, baseY - 158, 4), lin(ctx, lx - 9, 0, lx + 9, 0, [[0, '#121817'], [0.3, '#4a5856'], [0.5, '#a8b6b0'], [0.72, '#3d4a47'], [1, '#0c1110']]));
    strokeTrace(ctx, (c) => traceRound(c, lx - 9, 150, 18, baseY - 158, 4), 'rgba(5,8,7,0.92)', 2.6, 1);
    fillPath(ctx, (c) => traceRound(c, lx - 14, baseY - 12, 28, 12, 4), lin(ctx, 0, baseY - 12, 0, baseY, [[0, '#5c6b67'], [0.5, '#2a3331'], [1, '#0c1110']]));
  };
  leg(66);
  leg(180);
  leg(294);
  leg(404);
  // lower shelf with carboys & boxes
  fillPath(ctx, (c) => traceRound(c, 60, 196, 350, 12, 4), lin(ctx, 0, 196, 0, 208, [[0, '#8a9994'], [0.4, '#3d4a47'], [1, '#101615']]));
  for (let i = 0; i < 4; i += 1) {
    const bx = 84 + i * 82;
    fillPath(ctx, (c) => traceRound(c, bx, 160, 50, 36, 6), lin(ctx, 0, 160, 0, 196, [[0, '#d2dbd6'], [0.3, '#8a9994'], [0.7, '#4a5856'], [1, '#1c2423']]));
    fillPath(ctx, (c) => traceRound(c, bx + 8, 150, 34, 14, 4), lin(ctx, 0, 150, 0, 164, [[0, '#f2f6f2'], [0.5, '#9aa9a3'], [1, '#3d4a47']]));
    strokeTrace(ctx, (c) => traceRound(c, bx, 160, 50, 36, 6), 'rgba(6,9,8,0.9)', 2.4, 1);
    fillPath(ctx, (c) => traceRound(c, bx + 10, 170, 30, 14, 3), i % 2 ? 'rgba(255,196,110,0.8)' : 'rgba(143,242,224,0.66)');
    fillPath(ctx, (c) => traceRound(c, bx + 14, 172, 22, 10, 3), '#f2ecd8');
    textAt(ctx, 'NUBLAR', bx + 25, 180, 5.4, 'rgba(30,26,16,0.86)', { font: F_EN_SANS, weight: 800, spacing: 0.8 });
  }

  // bench top: black resin slab with steel edge
  const topPts: Pt[] = [[16, 130], [42, 96], [78, 82], [396, 82], [432, 98], [458, 130], [444, 144], [30, 144]];
  fillPath(ctx, (c) => traceSmooth(c, topPts, true, 0.12), lin(ctx, 40, 80, 420, 144, [[0, '#3f4d49'], [0.22, '#252f2d'], [0.52, '#151d1c'], [0.8, '#0c1211'], [1, '#060909']]));
  clipTo(ctx, (c) => traceSmooth(c, topPts, true, 0.12), (c) => {
    // reflection & sheen
    softEllipse(ctx, 200, 102, 150, 14, '#cfeee8', 0.22);
    softEllipse(ctx, 360, 112, 80, 12, C.sodium, 0.26);
    // chemical stains & droplets
    const rr = rng(81);
    for (let i = 0; i < 8; i += 1) {
      softEllipse(ctx, 60 + rr() * 340, 96 + rr() * 34, 8 + rr() * 14, 3 + rr() * 5, i % 2 ? '#3a7a6a' : '#7a4a2a', 0.32);
    }
    for (let i = 0; i < 16; i += 1) {
      ctx.fillStyle = `rgba(230,250,246,${0.24 + rr() * 0.36})`;
      c.beginPath();
      c.ellipse(50 + rr() * 360, 90 + rr() * 42, 1.6 + rr() * 2.4, 1.2 + rr() * 1.8, 0, 0, Math.PI * 2);
      c.fill();
    }
    noiseOver(ctx, 16, 80, 442, 66, { seed: 82, alpha: 0.3, scale: 1.2, cells: 5 });
    wetLine(ctx, [[40, 100], [140, 86], [380, 86]], 'rgba(230,246,240,0.46)', 2.8, 0.56);
  });
  strokeTrace(ctx, (c) => traceSmooth(c, topPts, true, 0.12), 'rgba(5,8,7,0.94)', 3.8, 1);
  // steel front edge
  fillPath(ctx, (c) => traceRound(c, 30, 140, 414, 10, 4), lin(ctx, 0, 140, 0, 150, [[0, '#f2f6f2'], [0.3, '#a8b6b0'], [0.65, '#4a5856'], [1, '#141b1a']]));

  // ---- instruments ----
  // microscope (left)
  fillPath(ctx, (c) => traceRound(c, 70, 100, 54, 14, 4), lin(ctx, 0, 100, 0, 114, [[0, '#5c6b67'], [0.45, '#2c3735'], [1, '#0c1110']]));
  strokeTrace(ctx, (c) => traceRound(c, 70, 100, 54, 14, 4), 'rgba(5,8,7,0.94)', 2.4, 1);
  drawBranch(ctx, [[96, 102], [98, 76], [108, 56]], 8, 6, { base: '#d2dbd6', dark: '#1c2423', hi: '#ffffff', bark: 0.16, seed: 5, moss: 0 });
  drawBranch(ctx, [[104, 62], [122, 48], [136, 40]], 7, 6, { base: '#d2dbd6', dark: '#1c2423', hi: '#ffffff', bark: 0.16, seed: 6, moss: 0 });
  fillPath(ctx, (c) => traceRound(c, 128, 30, 20, 22, 4), lin(ctx, 128, 0, 148, 0, [[0, '#f2f6f2'], [0.4, '#a8b6b0'], [0.78, '#4a5856'], [1, '#141b1a']]));
  strokeTrace(ctx, (c) => traceRound(c, 128, 30, 20, 22, 4), 'rgba(5,8,7,0.94)', 2.4, 1);
  fillPath(ctx, (c) => traceEllipse(c, 138, 30, 8, 6), rad(ctx, 136, 28, 0.5, 9, [[0, '#cfeef0'], [0.6, '#4a7a8a'], [1, '#0c2026']]));
  fillPath(ctx, (c) => traceRound(c, 86, 82, 32, 10, 3), lin(ctx, 0, 82, 0, 92, [[0, '#fff0bc'], [0.5, C.brassLit], [1, C.brassDark]]));
  fillPath(ctx, (c) => traceRound(c, 102, 92, 22, 8, 2), '#f2ecd8');
  fillPath(ctx, (c) => traceEllipse(c, 113, 90, 12, 4), 'rgba(200,232,236,0.66)');
  drawBranch(ctx, [[148, 34], [155, 44], [150, 52]], 3, 2.4, { base: '#2c3735', dark: '#0c1110', hi: '#c2ccc6', bark: 0.1, seed: 7, moss: 0 });

  // test tube rack (center-left)
  fillPath(ctx, (c) => traceRound(c, 168, 88, 72, 26, 4), lin(ctx, 0, 88, 0, 114, [[0, '#b08a56'], [0.4, '#6d4e2a'], [1, '#2a1c0e']]));
  strokeTrace(ctx, (c) => traceRound(c, 168, 88, 72, 26, 4), 'rgba(6,5,3,0.92)', 2.6, 1);
  const tubeCols = ['#ffb054', '#8fe0d0', '#e05a3a', '#c9d86a', '#8fb0e0', '#e6a0c0'];
  for (let i = 0; i < 6; i += 1) {
    const tx = 178 + i * 10;
    fillPath(ctx, (c) => traceRound(c, tx, 58, 8, 40, 4), lin(ctx, 0, 58, 0, 98, [[0, 'rgba(230,246,246,0.72)'], [0.45, 'rgba(200,230,232,0.4)'], [1, 'rgba(120,160,164,0.56)']]));
    fillPath(ctx, (c) => traceRound(c, tx + 1, 78, 6, 18, 3), tubeCols[i]);
    fillPath(ctx, (c) => traceRound(c, tx - 1, 54, 10, 6, 3), lin(ctx, 0, 54, 0, 60, [[0, '#fff8e4'], [0.5, '#c9c0a4'], [1, '#6e6650']]));
    strokeTrace(ctx, (c) => traceRound(c, tx, 58, 8, 40, 4), 'rgba(8,8,6,0.78)', 1.8, 1);
    ctx.fillStyle = 'rgba(255,255,248,0.7)';
    ctx.fillRect(tx + 1.6, 60, 1.8, 30);
  }
  // petri dishes & sample jars
  for (const [px, py, pr] of [[262, 108, 18], [296, 100, 15], [274, 94, 13]] as const) {
    fillPath(ctx, (c) => traceEllipse(c, px, py, pr, pr * 0.42), lin(ctx, 0, py - pr * 0.4, 0, py + pr * 0.4, [[0, 'rgba(240,250,248,0.66)'], [0.5, 'rgba(180,214,214,0.5)'], [1, 'rgba(90,120,124,0.6)']]));
    strokeTrace(ctx, (c) => traceEllipse(c, px, py, pr, pr * 0.42), 'rgba(8,10,9,0.8)', 2, 1);
    for (let k = 0; k < 4; k += 1) {
      const r = rng(px + k);
      ctx.fillStyle = ['#c9a23c', '#d96a3a', '#7fb06a', '#8a6a4a'][k];
      ctx.beginPath();
      ctx.ellipse(px + (r() - 0.5) * pr * 1.2, py + (r() - 0.5) * pr * 0.5, 2.2 + r() * 1.6, 1.4 + r(), 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(255,255,250,0.5)';
    ctx.beginPath();
    ctx.ellipse(px - pr * 0.3, py - pr * 0.14, pr * 0.42, pr * 0.12, 0.1, 0, Math.PI * 2);
    ctx.fill();
  }
  // sample jar with amber fluid
  fillPath(ctx, (c) => traceRound(c, 334, 62, 24, 46, 6), lin(ctx, 0, 62, 0, 108, [[0, 'rgba(240,250,248,0.6)'], [0.4, 'rgba(200,230,230,0.36)'], [1, 'rgba(110,140,144,0.56)']]));
  fillPath(ctx, (c) => traceRound(c, 336, 84, 20, 22, 4), 'rgba(255,180,84,0.78)');
  fillPath(ctx, (c) => traceRound(c, 337, 88, 18, 14, 3), 'rgba(60,36,14,0.8)');
  fillPath(ctx, (c) => traceRound(c, 331, 54, 30, 10, 4), lin(ctx, 0, 54, 0, 64, [[0, '#fff8e4'], [0.5, '#c9c0a4'], [1, '#6e6650']]));
  strokeTrace(ctx, (c) => traceRound(c, 334, 62, 24, 46, 6), 'rgba(8,8,6,0.86)', 2.2, 1);
  fillPath(ctx, (c) => traceRound(c, 340, 70, 12, 14, 2), '#f2ecd8');

  // centrifuge / analyzer (right)
  fillPath(ctx, (c) => traceRound(c, 376, 66, 66, 62, 12), lin(ctx, 376, 0, 442, 0, [[0, '#f2f6f2'], [0.24, '#c2ccc6'], [0.52, '#8a9994'], [0.78, '#4a5856'], [1, '#1c2423']]));
  clipTo(ctx, (c) => traceRound(c, 376, 66, 66, 62, 12), (c) => {
    fillPath(ctx, (p) => traceEllipse(p, 409, 78, 26, 12), lin(ctx, 0, 66, 0, 90, [[0, '#3f4d49'], [0.5, '#252f2d'], [1, '#0c1211']]));
    c.strokeStyle = 'rgba(232,246,246,0.5)';
    c.lineWidth = 2;
    c.beginPath();
    c.ellipse(409, 78, 26, 12, 0, 0, Math.PI * 2);
    c.stroke();
    fillPath(ctx, (p) => traceRound(p, 388, 98, 42, 18, 4), '#101615');
    textAt(ctx, '12000', 409, 106, 9, '#8ff2e0', { font: 'Menlo,monospace', weight: 700, spacing: 0.8 });
    glow(ctx, 409, 106, 18, '#8ff2e0', 0.44);
    softEllipse(ctx, 394, 72, 18, 5, '#ffffff', 0.6);
    noiseOver(ctx, 374, 64, 70, 66, { seed: 84, alpha: 0.24, scale: 1, cells: 5 });
  });
  strokeTrace(ctx, (c) => traceRound(c, 376, 66, 66, 62, 12), 'rgba(5,8,7,0.94)', 3, 1);
  for (const bx of [384, 430]) fillPath(ctx, (c) => traceRound(c, bx, 122, 12, 10, 3), '#1c2423');

  // amber task lamp over the bench (top right)
  drawBranch(ctx, [[352, 78], [356, 54], [372, 38], [396, 32]], 4.6, 3.8, { base: C.brass, dark: C.brassDark, hi: C.brassHi, bark: 0.2, seed: 8, moss: 0 });
  fillPath(ctx, (c) => traceSmooth(c, [[384, 22], [416, 18], [428, 34], [416, 50], [388, 46]], true, 0.4), lin(ctx, 386, 16, 426, 50, [[0, '#fff0bc'], [0.35, C.brassLit], [0.7, C.brass], [1, '#3a280e']]));
  fillPath(ctx, (c) => traceEllipse(c, 404, 50, 18, 8), rad(ctx, 402, 48, 1, 22, [[0, '#fffbe8'], [0.45, C.amber], [0.85, '#e08a30'], [1, '#6a3410']]));
  glow(ctx, 404, 58, 76, C.sodium, 0.72);
  glow(ctx, 404, 58, 32, C.gold, 0.8);
  // notebook + pen
  fillPath(ctx, (c) => tracePoly(c, [[158, 104], [218, 98], [224, 118], [164, 124]], true), lin(ctx, 0, 98, 0, 124, [[0, '#f2ecd8'], [0.6, '#cfc4a4'], [1, '#8a8264']]));
  strokeTrace(ctx, (c) => tracePoly(c, [[158, 104], [218, 98], [224, 118], [164, 124]], true), 'rgba(8,7,5,0.86)', 2.2, 1);
  ctx.strokeStyle = 'rgba(70,58,40,0.6)';
  ctx.lineWidth = 1.6;
  for (let i = 0; i < 4; i += 1) {
    ctx.beginPath();
    ctx.moveTo(166 + i * 2, 108 + i * 4);
    ctx.lineTo(212 + i * 2, 103 + i * 4);
    ctx.stroke();
  }
  drawBranch(ctx, [[206, 100], [226, 94], [240, 88]], 3.4, 2.4, { base: '#2a3331', dark: '#050807', hi: '#8a9994', bark: 0.1, seed: 9, moss: 0 });
  // cool glow
  glow(ctx, 260, 96, 70, '#8fe0d0', 0.24);
  finishSprite(ctx, w, h, 258, 0.16);
});

prop('vc_lab_tank', 260, 340, (ctx, w, h) => {
  const baseY = h * 0.92;
  contactShadow(ctx, 130, baseY - 6, 94, 16, 0.62);
  // steel base plinth
  fillPath(ctx, (c) => traceRound(c, 44, baseY - 66, 172, 64, 10), lin(ctx, 44, 0, 216, 0, [[0, '#1c2423'], [0.24, '#4a5856'], [0.46, '#b8c4be'], [0.62, '#6d7c78'], [0.84, '#2c3735'], [1, '#0c1110']]));
  clipTo(ctx, (c) => traceRound(c, 44, baseY - 66, 172, 64, 10), (c) => {
    for (let i = 0; i < 5; i += 1) {
      ctx.fillStyle = 'rgba(6,10,9,0.72)';
      ctx.fillRect(58, baseY - 50 + i * 7, 144, 2.8);
      ctx.fillStyle = 'rgba(240,246,240,0.26)';
      ctx.fillRect(58, baseY - 47 + i * 7, 144, 1.6);
    }
    hazardStripes(c, 48, baseY - 20, 164, 12, 10, '#c9a53a', '#14140f', 0.86);
    // gauge on the left
    fillPath(ctx, p => traceEllipse(p, 74, baseY - 44, 15, 15), rad(ctx, 72, baseY - 46, 1, 18, [[0, '#fffbe8'], [0.5, '#d2c8a8'], [1, '#3a3420']]));
    c.strokeStyle = 'rgba(8,10,8,0.92)';
    c.lineWidth = 2.6;
    c.beginPath();
    c.ellipse(74, baseY - 44, 15, 15, 0, 0, Math.PI * 2);
    c.stroke();
    c.strokeStyle = '#a3261a';
    c.lineWidth = 2.2;
    c.beginPath();
    c.moveTo(74, baseY - 44);
    c.lineTo(82, baseY - 52);
    c.stroke();
    // label
    fillPath(ctx, p => traceRound(p, 104, baseY - 50, 96, 26, 4), lin(ctx, 0, baseY - 50, 0, baseY - 24, [[0, '#f2ecd8'], [0.6, '#d2c8a8'], [1, '#8a8264']]));
    c.strokeStyle = 'rgba(12,10,8,0.86)';
    c.lineWidth = 2.4;
    c.strokeRect(106, baseY - 48, 92, 22);
    textAt(ctx, 'SPECIMEN 07', 152, baseY - 42, 9, '#231f14', { font: F_EN_SANS, weight: 800, spacing: 1.2 });
    textAt(ctx, '活体样本 · 严禁开启', 152, baseY - 31, 7.4, '#5a2a1a', { font: F_CN_SANS, weight: 700 });
    noiseOver(ctx, 42, baseY - 68, 176, 68, { seed: 91, alpha: 0.32, scale: 1.1, cells: 5 });
  });
  strokeTrace(ctx, (c) => traceRound(c, 44, baseY - 66, 172, 64, 10), 'rgba(5,8,7,0.94)', 3.8, 1);
  // hoses from base to the tank
  drawRope(ctx, [[56, baseY - 60], [38, baseY - 96], [48, baseY - 140], [72, baseY - 160]], 7, 6, '#1a2422', { hi: '#6d7c78', dark: '#050807', twist: true, seed: 11 });
  drawRope(ctx, [[204, baseY - 60], [224, baseY - 100], [214, baseY - 140], [190, baseY - 160]], 7, 6, '#1a2422', { hi: '#6d7c78', dark: '#050807', twist: true, seed: 12 });

  // glass cylinder with glowing fluid
  const cylPts: Pt[] = [[60, 120], [60, baseY - 60], [76, baseY - 44], [184, baseY - 44], [200, baseY - 60], [200, 120]];
  fillPath(ctx, (c) => traceSmooth(c, cylPts, true, 0.1), lin(ctx, 60, 0, 200, 0, [[0, 'rgba(10,26,24,0.9)'], [0.14, 'rgba(30,64,56,0.86)'], [0.34, 'rgba(90,140,110,0.72)'], [0.5, 'rgba(160,200,140,0.62)'], [0.66, 'rgba(90,140,110,0.72)'], [0.86, 'rgba(30,64,56,0.86)'], [1, 'rgba(8,20,18,0.92)']]));
  clipTo(ctx, (c) => traceSmooth(c, cylPts, true, 0.1), (c) => {
    // fluid gradient
    const fg = c.createLinearGradient(0, 110, 0, baseY - 50);
    fg.addColorStop(0, 'rgba(60,110,80,0.5)');
    fg.addColorStop(0.4, 'rgba(120,170,100,0.62)');
    fg.addColorStop(0.8, 'rgba(150,180,90,0.72)');
    fg.addColorStop(1, 'rgba(60,90,40,0.8)');
    ctx.fillStyle = fg;
    ctx.fillRect(58, 100, 146, baseY - 130);
    // preserved specimen silhouette (curled embryo-like theropod)
    c.save();
    c.translate(130, 196);
    c.rotate(-0.22);
    softEllipse(ctx, 0, 0, 46, 38, '#1c2a14', 0.82);
    fillPath(ctx, (p) => traceSmooth(p, [[-32, 8], [-22, -18], [4, -26], [28, -18], [36, 2], [28, 20], [8, 26], [-10, 34], [-22, 26], [-14, 16], [-30, 20]], true, 0.4), 'rgba(22,32,14,0.9)');
    // eye & curled tail & limbs
    fillPath(ctx, (p) => traceEllipse(p, 22, -6, 4.6, 3.6), 'rgba(255,220,140,0.82)');
    c.strokeStyle = 'rgba(22,32,14,0.9)';
    c.lineWidth = 6;
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(-26, 22);
    c.bezierCurveTo(-46, 32, -44, 52, -24, 50);
    c.stroke();
    c.beginPath();
    c.moveTo(4, 22);
    c.bezierCurveTo(8, 36, 22, 40, 28, 30);
    c.stroke();
    c.restore();
    // bubbles
    const rr = rng(93);
    for (let i = 0; i < 26; i += 1) {
      const bx = 74 + rr() * 112;
      const by = 126 + rr() * (baseY - 190);
      const br = 1.4 + rr() * 4;
      c.strokeStyle = `rgba(230,250,230,${0.24 + rr() * 0.36})`;
      c.lineWidth = 1.4;
      c.beginPath();
      c.arc(bx, by, br, 0, Math.PI * 2);
      c.stroke();
      ctx.fillStyle = `rgba(240,255,240,${0.4 + rr() * 0.3})`;
      c.beginPath();
      c.arc(bx - br * 0.3, by - br * 0.3, br * 0.26, 0, Math.PI * 2);
      c.fill();
    }
    // glass highlights
    ctx.fillStyle = 'rgba(240,255,250,0.16)';
    c.beginPath();
    c.moveTo(72, 116);
    c.lineTo(96, 116);
    c.lineTo(84, baseY - 44);
    c.lineTo(64, baseY - 56);
    c.closePath();
    c.fill();
    ctx.fillStyle = 'rgba(240,255,250,0.1)';
    c.beginPath();
    c.moveTo(170, 116);
    c.lineTo(182, 116);
    c.lineTo(194, baseY - 56);
    c.lineTo(180, baseY - 46);
    c.closePath();
    c.fill();
    wetLine(ctx, [[72, 130], [68, baseY - 86]], 'rgba(244,255,248,0.62)', 4, 0.6);
    // top liquid surface
    fillPath(ctx, (p) => traceEllipse(p, 130, 122, 68, 11), lin(ctx, 0, 110, 0, 134, [[0, 'rgba(210,240,190,0.5)'], [0.5, 'rgba(120,170,100,0.6)'], [1, 'rgba(40,70,36,0.72)']]));
    c.strokeStyle = 'rgba(232,250,224,0.56)';
    c.lineWidth = 2.2;
    c.beginPath();
    c.ellipse(130, 122, 68, 11, 0, 0, Math.PI * 2);
    c.stroke();
    // sediment at the bottom
    for (let i = 0; i < 8; i += 1) {
      const r = rng(95 + i);
      softEllipse(ctx, 78 + r() * 104, baseY - 56 - r() * 10, 10 + r() * 14, 4 + r() * 4, '#2a3a16', 0.56);
    }
    noiseOver(ctx, 58, 100, 146, baseY - 140, { seed: 96, alpha: 0.26, scale: 1.1, cells: 5 });
  });
  strokeTrace(ctx, (c) => traceSmooth(c, cylPts, true, 0.1), 'rgba(8,12,11,0.92)', 3.6, 1);
  // steel top cap & collar
  fillPath(ctx, (c) => traceSmooth(c, [[56, 120], [62, 86], [80, 70], [180, 70], [198, 86], [204, 120], [196, 130], [64, 130]], true, 0.16), lin(ctx, 60, 66, 200, 130, [[0, '#f2f6f2'], [0.24, '#b8c4be'], [0.5, '#6d7c78'], [0.76, '#3d4a47'], [1, '#141b1a']]));
  strokeTrace(ctx, (c) => traceSmooth(c, [[56, 120], [62, 86], [80, 70], [180, 70], [198, 86], [204, 120], [196, 130], [64, 130]], true, 0.16), 'rgba(5,8,7,0.94)', 3.6, 1);
  fillPath(ctx, (c) => traceRound(c, 96, 58, 68, 20, 6), lin(ctx, 96, 0, 164, 0, [[0, '#1c2423'], [0.26, '#5c6b67'], [0.48, '#d2dbd6'], [0.68, '#6d7c78'], [0.88, '#2c3735'], [1, '#0c1110']]));
  strokeTrace(ctx, (c) => traceRound(c, 96, 58, 68, 20, 6), 'rgba(5,8,7,0.94)', 3, 1);
  fillPath(ctx, (c) => traceEllipse(c, 130, 58, 26, 7), lin(ctx, 0, 51, 0, 65, [[0, '#fff8e0'], [0.4, '#b8c4be'], [0.8, '#3d4a47'], [1, '#101615']]));
  for (const bx of [98, 122, 146, 160]) rivets(ctx, [[bx, 68]], 2.8);
  // top pipes & valve
  drawBranch(ctx, [[88, 62], [74, 44], [82, 26], [108, 20]], 7, 5.4, { base: '#8a9994', dark: '#141b1a', hi: '#fff8e0', bark: 0.18, seed: 14, moss: 0 });
  fillPath(ctx, (c) => traceEllipse(c, 88, 26, 14, 10), lin(ctx, 0, 16, 0, 36, [[0, '#fff0bc'], [0.4, C.brassLit], [0.8, C.brass], [1, '#3a280e']]));
  strokeTrace(ctx, (c) => traceEllipse(c, 88, 26, 14, 10), 'rgba(5,8,7,0.94)', 2.6, 1);
  for (const [a, xx, yy] of [[0, -12, 0], [Math.PI / 2, 0, -12]] as const) {
    ctx.save();
    ctx.translate(88, 26);
    ctx.rotate(a);
    fillPath(ctx, (c) => traceRound(c, -16, -3, 32, 6, 3), lin(ctx, -16, 0, 16, 0, [[0, '#fff0bc'], [0.5, C.brassLit], [1, C.brassDark]]));
    ctx.restore();
    void xx;
    void yy;
  }
  drawBranch(ctx, [[170, 62], [184, 42], [198, 34], [216, 34]], 6, 4.6, { base: '#8a9994', dark: '#141b1a', hi: '#fff8e0', bark: 0.18, seed: 15, moss: 0 });
  // glow & mist
  glow(ctx, 130, 200, 110, '#9fe07a', 0.34);
  glow(ctx, 130, 182, 54, '#d9f29a', 0.3);
  for (const [sx, sy, sr, al] of [[70, 150, 16, 0.22], [200, 170, 20, 0.18], [130, baseY - 40, 40, 0.14]] as const) softEllipse(ctx, sx, sy, sr, sr * 0.7, '#d9f2c0', al);
  // little warning tag hanging on the tank
  ctx.strokeStyle = '#c4b896';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(196, 126);
  ctx.quadraticCurveTo(208, 140, 200, 156);
  ctx.stroke();
  fillPath(ctx, (c) => traceRound(c, 184, 152, 40, 30, 3), lin(ctx, 0, 152, 0, 182, [[0, '#f2ecd8'], [0.6, '#d2c8a8'], [1, '#8a8264']]));
  strokeTrace(ctx, (c) => traceRound(c, 184, 152, 40, 30, 3), 'rgba(8,7,5,0.9)', 2.2, 1);
  fillPath(ctx, (c) => tracePoly(c, [[204, 158], [216, 174], [192, 174]]), '#e0b83c');
  fillPath(ctx, (c) => tracePoly(c, [[204, 162], [208, 169], [205, 169], [207, 173], [200, 167], [203, 167]]), '#14150f');
  grassBlades(ctx, 44, baseY + 2, 18, 5, 20, 31, [C.leafDark, C.leafMid, C.leaf], { lw: 2 });
  grassBlades(ctx, 218, baseY + 2, 18, 5, 18, 33, [C.leafDark, C.leafMid, C.leafLit], { lw: 2 });
  finishSprite(ctx, w, h, 259, 0.16);
});

prop('vc_skeleton', 520, 600, (ctx, w, h) => {
  const baseY = h * 0.92;
  contactShadow(ctx, 260, baseY - 8, 220, 26, 0.66);
  // spotlight cone from above (subtle)
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const sg = ctx.createLinearGradient(250, 0, 300, 420);
  sg.addColorStop(0, 'rgba(255,236,190,0)');
  sg.addColorStop(0.16, 'rgba(255,236,190,0.24)');
  sg.addColorStop(0.6, 'rgba(255,226,170,0.08)');
  sg.addColorStop(1, 'rgba(255,220,160,0)');
  ctx.fillStyle = sg;
  ctx.beginPath();
  ctx.moveTo(210, 0);
  ctx.lineTo(300, 0);
  ctx.lineTo(420, 440);
  ctx.lineTo(110, 440);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // ---- plinth ----
  fillPath(ctx, (c) => traceRound(c, 84, baseY - 58, 352, 58, 8), lin(ctx, 84, baseY - 58, 436, baseY, [[0, '#8a948c'], [0.24, '#5c6761'], [0.56, '#39443f'], [0.82, '#1e2624'], [1, '#0a0f0e']]));
  clipTo(ctx, (c) => traceRound(c, 84, baseY - 58, 352, 58, 8), (c) => {
    // stone blocks
    c.strokeStyle = 'rgba(8,12,11,0.56)';
    c.lineWidth = 2.4;
    for (let i = 0; i < 4; i += 1) {
      c.beginPath();
      c.moveTo(86, baseY - 46 + i * 13);
      c.lineTo(434, baseY - 46 + i * 13);
      c.stroke();
    }
    for (let i = 0; i < 9; i += 1) {
      c.beginPath();
      c.moveTo(104 + i * 40 + (i % 2 ? 12 : 0), baseY - 58);
      c.lineTo(104 + i * 40 + (i % 2 ? 12 : 0), baseY - 4);
      c.stroke();
    }
    // brass plaque
    fillPath(c, (p) => traceRound(p, 168, baseY - 44, 180, 30, 4), lin(ctx, 0, baseY - 44, 0, baseY - 14, [[0, '#fff0bc'], [0.28, C.brassLit], [0.58, C.brass], [0.84, C.brassDark], [1, '#2a1c08']]));
    c.strokeStyle = 'rgba(16,12,6,0.92)';
    c.lineWidth = 2.6;
    c.strokeRect(171, baseY - 41, 174, 24);
    textAt(ctx, 'NUBLAR · 迅猛龙骨骼标本', 258, baseY - 33, 11, '#231a0c', { font: F_CN_SERIF, weight: 800, spacing: 1 });
    textAt(ctx, 'VELOCIRAPTOR SPECIMEN · 07', 258, baseY - 22, 5.8, '#3a2a10', { spacing: 1.2, font: F_EN_SANS, weight: 700 });
    rivets(ctx, [[178, baseY - 38], [338, baseY - 38], [178, baseY - 20], [338, baseY - 20]], 2.2);
    softEllipse(c, 210, baseY - 44, 90, 6, '#fffbe8', 0.44);
    noiseOver(c, 82, baseY - 60, 356, 62, { seed: 61, alpha: 0.36, scale: 1.3, cells: 5 });
    softEllipse(c, 130, baseY - 14, 40, 14, C.moss, 0.34);
  });
  strokeTrace(ctx, (c) => traceRound(c, 84, baseY - 58, 352, 58, 8), 'rgba(6,8,7,0.94)', 4, 1);

  // ---- steel armature ----
  const arm = (pts: Pt[], r0 = 5.6, r1 = 4.4) => {
    const t = tubeEdges(pts, r0, r1, 8);
    fillPath(ctx, (c) => traceEdges(c, t.l, t.r), lin(ctx, 100, 0, 420, 0, [[0, '#0c1110'], [0.32, '#3d4a47'], [0.52, '#8a9994'], [0.74, '#3d4a47'], [1, '#0c1110']]));
    strokeTrace(ctx, (c) => traceEdges(c, t.l, t.r), 'rgba(5,8,7,0.9)', 2, 1);
    wetLine(ctx, pts, 'rgba(230,240,234,0.36)', 1.8, 0.5);
  };
  arm([[196, baseY - 58], [196, 384], [210, 322]]);
  arm([[350, baseY - 58], [350, 392], [338, 286], [352, 246]]);
  arm([[168, baseY - 58], [160, 470], [182, 392]], 4.4, 3.8);
  arm([[392, baseY - 58], [400, 474], [386, 420]], 4.4, 3.8);
  arm([[196, 396], [350, 412], [390, 478]], 4.6, 4);
  arm([[198, 368], [300, 300]], 4.2, 3.6);

  // ---- bones ----
  const boneCol = '#e6dcc0';
  const boneHi = '#fffbe8';
  const boneDark = '#8f8468';
  // tail (curving down-left behind everything)
  const tailPts: Pt[] = [[214, 336], [176, 350], [140, 372], [108, 398], [84, 430], [70, 466], [64, 494]];
  for (let i = 0; i < tailPts.length - 1; i += 1) {
    const [x0, y0] = tailPts[i];
    const [x1, y1] = tailPts[i + 1];
    const r0 = 15 - i * 2.2;
    const r1 = 14 - i * 2.1;
    const seg = tubeEdges([[x0, y0], [x1, y1]], r0, r1, 4);
    fillPath(ctx, (c) => traceEdges(c, seg.l, seg.r), lin(ctx, 0, y0 - r0, 0, y1 + r0, [[0, boneHi], [0.3, boneCol], [0.72, '#b8ac8c'], [1, boneDark]]));
    strokeTrace(ctx, (c) => traceEdges(c, seg.l, seg.r), 'rgba(10,8,6,0.86)', 2.6, 1);
    // tail vertebrae knobs
    for (const t of [0.3, 0.75] as const) {
      const vx = lerp(x0, x1, t);
      const vy = lerp(y0, y1, t);
      fillPath(ctx, (c) => traceBlob(c, vx, vy - r0 * 0.2, r0 * 0.62, r0 * 0.46, vx, 0.16, 8), rad(ctx, vx - 3, vy - 4, 1, r0 * 0.9, [[0, boneHi], [0.45, boneCol], [0.82, '#a89c7c'], [1, '#4a4330']]));
      strokeTrace(ctx, (c) => traceBlob(c, vx, vy - r0 * 0.2, r0 * 0.62, r0 * 0.46, vx, 0.16, 8), 'rgba(10,8,6,0.8)', 2.2, 1);
    }
  }
  // legs: far leg (darker)
  const legBone = (pts: Pt[], radii: number[], shade = 0) => {
    for (let i = 0; i < pts.length - 1; i += 1) {
      const [x0, y0] = pts[i];
      const [x1, y1] = pts[i + 1];
      const r0 = radii[i];
      const r1 = radii[i + 1];
      const seg = tubeEdges([[x0, y0], [x1, y1]], r0, r1, 5);
      fillPath(ctx, (c) => traceEdges(c, seg.l, seg.r), lin(ctx, 0, Math.min(y0, y1) - r0, 0, Math.max(y0, y1) + r0, shade
        ? [[0, '#c4b898'], [0.35, '#9a8e70'], [0.75, '#6e644c'], [1, '#3a3424']]
        : [[0, boneHi], [0.28, boneCol], [0.7, '#b8ac8c'], [1, boneDark]]));
      strokeTrace(ctx, (c) => traceEdges(c, seg.l, seg.r), 'rgba(10,8,6,0.86)', 2.8, 1);
      // joint knob
      fillPath(ctx, (c) => traceBlob(c, x0, y0, r0 * 1.24, r0 * 1.1, x0 + y0, 0.1, 9), rad(ctx, x0 - r0 * 0.3, y0 - r0 * 0.34, 1, r0 * 1.6, shade ? [[0, '#d2c6a6'], [0.5, '#9a8e70'], [1, '#3a3424']] : [[0, boneHi], [0.4, boneCol], [0.82, '#a89c7c'], [1, '#4a4330']]));
      strokeTrace(ctx, (c) => traceBlob(c, x0, y0, r0 * 1.24, r0 * 1.1, x0 + y0, 0.1, 9), 'rgba(10,8,6,0.86)', 2.6, 1);
    }
  };
  // far leg
  legBone([[210, 358], [246, 430], [228, 500], [272, 524]], [17, 12, 9, 7], 1);
  for (let i = 0; i < 3; i += 1) {
    const fx = 272 + i * 12;
    const fy = 524 - i * 2;
    const cl = tubeEdges([[fx, fy], [fx + 22 + i * 4, fy + 14 - i * 3]], 5, 1.8, 4);
    fillPath(ctx, (c) => traceEdges(c, cl.l, cl.r), '#c4b898');
    strokeTrace(ctx, (c) => traceEdges(c, cl.l, cl.r), 'rgba(10,8,6,0.86)', 2.4, 1);
  }
  // near leg
  legBone([[200, 350], [252, 414], [246, 486], [300, 508]], [19, 14, 10, 8], 0);
  // foot & sickle claw
  fillPath(ctx, (c) => traceSmooth(c, [[286, 500], [318, 500], [340, 512], [350, 526], [332, 532], [304, 526], [288, 518]], true, 0.4), lin(ctx, 0, 496, 0, 534, [[0, boneHi], [0.34, boneCol], [0.72, '#b0a484'], [1, '#5a523a']]));
  strokeTrace(ctx, (c) => traceSmooth(c, [[286, 500], [318, 500], [340, 512], [350, 526], [332, 532], [304, 526], [288, 518]], true, 0.4), 'rgba(10,8,6,0.9)', 3, 1);
  for (let i = 0; i < 3; i += 1) {
    const fx = 300 + i * 14;
    const fy = 522 + (i === 1 ? 4 : 0);
    const cl = tubeEdges([[fx, fy], [fx + 24 + i * 4, fy + 14 - i * 3]], 5.4, 2, 4);
    fillPath(ctx, (c) => traceEdges(c, cl.l, cl.r), lin(ctx, 0, fy, 0, fy + 18, [[0, boneHi], [0.5, boneCol], [1, '#5a523a']]));
    strokeTrace(ctx, (c) => traceEdges(c, cl.l, cl.r), 'rgba(10,8,6,0.9)', 2.6, 1);
  }
  // raised sickle claw on the second toe
  const sick = tubeEdges([[328, 520], [346, 506], [358, 486]], 6.4, 1.6, 5);
  fillPath(ctx, (c) => traceEdges(c, sick.l, sick.r), lin(ctx, 0, 486, 0, 522, [[0, '#fffbe8'], [0.4, boneCol], [1, '#8a7e60']]));
  strokeTrace(ctx, (c) => traceEdges(c, sick.l, sick.r), 'rgba(10,8,6,0.92)', 2.8, 1);

  // spine & ribcage
  const spine: Pt[] = [[196, 342], [232, 300], [272, 268], [314, 246], [352, 232]];
  for (let i = 0; i < spine.length - 1; i += 1) {
    const [x0, y0] = spine[i];
    const [x1, y1] = spine[i + 1];
    const seg = tubeEdges([[x0, y0], [x1, y1]], 16 - i * 1.6, 14 - i * 1.6, 5);
    fillPath(ctx, (c) => traceEdges(c, seg.l, seg.r), lin(ctx, 0, Math.min(y0, y1) - 16, 0, Math.max(y0, y1) + 16, [[0, boneHi], [0.28, boneCol], [0.7, '#b8ac8c'], [1, boneDark]]));
    strokeTrace(ctx, (c) => traceEdges(c, seg.l, seg.r), 'rgba(10,8,6,0.86)', 2.8, 1);
    // neural spines along the top
    for (let k = 0; k < 3; k += 1) {
      const t = k / 3 + 0.1;
      const px = lerp(x0, x1, t);
      const py = lerp(y0, y1, t);
      fillPath(ctx, (c) => traceSmooth(c, [[px - 8, py - 10], [px - 4, py - 32], [px + 3, py - 32], [px + 7, py - 10]], true, 0.4), lin(ctx, 0, py - 34, 0, py - 8, [[0, boneHi], [0.5, boneCol], [1, '#6e644c']]));
      strokeTrace(ctx, (c) => traceSmooth(c, [[px - 8, py - 10], [px - 4, py - 32], [px + 3, py - 32], [px + 7, py - 10]], true, 0.4), 'rgba(10,8,6,0.86)', 2.4, 1);
    }
  }
  // ribs (curving down from the spine)
  for (let i = 0; i < 7; i += 1) {
    const t = i / 6;
    const sx = lerp(232, 330, t);
    const sy = lerp(298, 244, t);
    const span = lerp(74, 54, t);
    const ribPts: Pt[] = [[sx, sy + 8], [sx + 14 + t * 8, sy + span * 0.42], [sx + 4 + t * 6, sy + span * 0.88], [sx - 24, sy + span * 0.96]];
    const t1 = tubeEdges(ribPts, 6.4, 3.4, 7);
    fillPath(ctx, (c) => traceEdges(c, t1.l, t1.r), lin(ctx, 0, sy, 0, sy + span, [[0, boneHi], [0.36, boneCol], [0.76, '#b8ac8c'], [1, '#635b42']]));
    strokeTrace(ctx, (c) => traceEdges(c, t1.l, t1.r), 'rgba(10,8,6,0.84)', 2.6, 1);
    wetLine(ctx, ribPts.map(([x, y]) => [x - 2, y - 2] as Pt), 'rgba(255,252,238,0.5)', 1.8, 0.5);
  }
  // sternum / belly ribs
  for (let i = 0; i < 4; i += 1) {
    const sx = 242 + i * 22;
    const sy = 356 + i * 2;
    fillPath(ctx, (c) => traceSmooth(c, [[sx, sy], [sx + 12, sy + 16], [sx + 4, sy + 30], [sx - 10, sy + 26]], true, 0.42), lin(ctx, 0, sy, 0, sy + 30, [[0, boneHi], [0.45, boneCol], [1, '#7a7056']]));
    strokeTrace(ctx, (c) => traceSmooth(c, [[sx, sy], [sx + 12, sy + 16], [sx + 4, sy + 30], [sx - 10, sy + 26]], true, 0.42), 'rgba(10,8,6,0.84)', 2.2, 1);
  }

  // arms (small, with claws, reaching forward)
  const armPts: Pt[] = [[340, 248], [366, 274], [390, 288]];
  const armT = tubeEdges(armPts, 8.4, 5.6, 6);
  fillPath(ctx, (c) => traceEdges(c, armT.l, armT.r), lin(ctx, 0, 244, 0, 294, [[0, boneHi], [0.36, boneCol], [0.76, '#b8ac8c'], [1, '#635b42']]));
  strokeTrace(ctx, (c) => traceEdges(c, armT.l, armT.r), 'rgba(10,8,6,0.88)', 2.6, 1);
  for (let i = 0; i < 3; i += 1) {
    const cl = tubeEdges([[390, 288], [404 + i * 8, 296 + i * 6], [414 + i * 8, 312 + i * 6]], 5, 1.6, 4);
    fillPath(ctx, (c) => traceEdges(c, cl.l, cl.r), lin(ctx, 0, 286, 0, 320, [[0, '#fffbe8'], [0.5, boneCol], [1, '#6e644c']]));
    strokeTrace(ctx, (c) => traceEdges(c, cl.l, cl.r), 'rgba(10,8,6,0.9)', 2.4, 1);
  }
  // shoulder blade
  fillPath(ctx, (c) => traceSmooth(c, [[330, 230], [356, 240], [366, 276], [346, 286], [326, 262]], true, 0.44), lin(ctx, 0, 230, 0, 288, [[0, boneHi], [0.34, boneCol], [0.72, '#a89c7c'], [1, '#4a4330']]));
  strokeTrace(ctx, (c) => traceSmooth(c, [[330, 230], [356, 240], [366, 276], [346, 286], [326, 262]], true, 0.44), 'rgba(10,8,6,0.88)', 3, 1);

  // neck & skull
  const neckPts: Pt[] = [[352, 232], [376, 214], [398, 200], [414, 190]];
  const neckT = tubeEdges(neckPts, 15, 11, 6);
  fillPath(ctx, (c) => traceEdges(c, neckT.l, neckT.r), lin(ctx, 0, 170, 0, 240, [[0, boneHi], [0.34, boneCol], [0.74, '#b8ac8c'], [1, '#5c543c']]));
  strokeTrace(ctx, (c) => traceEdges(c, neckT.l, neckT.r), 'rgba(10,8,6,0.88)', 3, 1);
  // skull (theropod, jaws open, facing right)
  ctx.save();
  ctx.translate(424, 178);
  ctx.rotate(-0.14);
  // cranium + upper jaw
  fillPath(ctx, (c) => traceSmooth(c, [[-28, 2], [-24, -20], [-4, -30], [28, -28], [56, -20], [78, -8], [88, 4], [82, 12], [58, 12], [30, 16], [6, 20], [-16, 18]], true, 0.36), lin(ctx, 0, -32, 0, 22, [[0, boneHi], [0.28, boneCol], [0.68, '#b8ac8c'], [1, '#5c543c']]));
  clipTo(ctx, (c) => traceSmooth(c, [[-28, 2], [-24, -20], [-4, -30], [28, -28], [56, -20], [78, -8], [88, 4], [82, 12], [58, 12], [30, 16], [6, 20], [-16, 18]], true, 0.36), (c) => {
    // eye socket + antorbital fenestra
    fillPath(c, (p) => traceEllipse(p, 8, -8, 13, 10, 0.14), rad(ctx, 6, -10, 1, 14, [[0, '#0a0907'], [0.68, '#241d13'], [1, '#6e6248']]));
    fillPath(c, (p) => traceEllipse(p, 42, -4, 11, 8, 0.1), rad(ctx, 41, -6, 1, 12, [[0, '#0a0907'], [0.7, '#2a2318'], [1, '#7a6e52']]));
    fillPath(c, (p) => traceSmooth(p, [[-12, 12], [10, 20], [36, 20], [42, 28], [10, 28], [-14, 22]], true, 0.4), 'rgba(22,18,12,0.86)');
    softEllipse(c, 30, -22, 36, 7, '#fffdf0', 0.56);
    // cracks
    c.strokeStyle = 'rgba(60,52,34,0.6)';
    c.lineWidth = 1.8;
    c.beginPath();
    c.moveTo(-8, -24);
    c.lineTo(4, -14);
    c.lineTo(-2, -2);
    c.stroke();
    // nasal ridge
    c.strokeStyle = 'rgba(255,252,238,0.44)';
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(20, -26);
    c.quadraticCurveTo(50, -20, 74, -8);
    c.stroke();
  });
  strokeTrace(ctx, (c) => traceSmooth(c, [[-28, 2], [-24, -20], [-4, -30], [28, -28], [56, -20], [78, -8], [88, 4], [82, 12], [58, 12], [30, 16], [6, 20], [-16, 18]], true, 0.36), 'rgba(10,8,6,0.9)', 3.4, 1);
  // upper teeth
  for (let i = 0; i < 8; i += 1) {
    const tx = 20 + i * 8;
    const ty = 13 + i * 0.4;
    const tl = 12 + (i < 5 ? 5 : 0) - i * 0.6;
    fillPath(ctx, (c) => tracePoly(c, [[tx, ty], [tx + 4 + (i % 2), ty + tl], [tx + 8, ty + 1]], true), lin(ctx, 0, ty, 0, ty + tl, [[0, '#fffdf0'], [0.5, '#e2d8bc'], [1, '#8a7e60']]));
    strokeTrace(ctx, (c) => tracePoly(c, [[tx, ty], [tx + 4 + (i % 2), ty + tl], [tx + 8, ty + 1]], true), 'rgba(10,8,6,0.86)', 1.8, 1);
  }
  ctx.restore();
  // lower jaw (open, separate)
  ctx.save();
  ctx.translate(408, 206);
  ctx.rotate(0.36);
  fillPath(ctx, (c) => traceSmooth(c, [[-42, 4], [-24, -8], [8, -8], [34, 0], [56, 8], [64, 16], [44, 20], [10, 20], [-18, 18], [-38, 14]], true, 0.4), lin(ctx, 0, -10, 0, 22, [[0, boneHi], [0.32, boneCol], [0.72, '#b0a484'], [1, '#55503a']]));
  clipTo(ctx, (c) => traceSmooth(c, [[-42, 4], [-24, -8], [8, -8], [34, 0], [56, 8], [64, 16], [44, 20], [10, 20], [-18, 18], [-38, 14]], true, 0.4), (c) => {
    fillPath(c, (p) => traceSmooth(p, [[-34, 6], [-6, 0], [28, 2], [50, 10], [30, 14], [-4, 14], [-30, 12]], true, 0.4), 'rgba(20,16,10,0.8)');
    fillPath(c, (p) => traceEllipse(p, -16, 8, 10, 5, 0.1), 'rgba(18,14,9,0.8)');
    softEllipse(c, 10, 14, 26, 5, '#fffdf0', 0.4);
  });
  strokeTrace(ctx, (c) => traceSmooth(c, [[-42, 4], [-24, -8], [8, -8], [34, 0], [56, 8], [64, 16], [44, 20], [10, 20], [-18, 18], [-38, 14]], true, 0.4), 'rgba(10,8,6,0.9)', 3.4, 1);
  // lower teeth
  for (let i = 0; i < 7; i += 1) {
    const tx = -6 + i * 8;
    const ty = -4;
    const tl = 10 + (i < 4 ? 4 : 0) - i * 0.5;
    fillPath(ctx, (c) => tracePoly(c, [[tx, ty], [tx + 4, ty - tl], [tx + 7, ty]], true), lin(ctx, 0, ty - tl, 0, ty, [[0, '#fffdf0'], [0.5, '#e2d8bc'], [1, '#8a7e60']]));
    strokeTrace(ctx, (c) => tracePoly(c, [[tx, ty], [tx + 4, ty - tl], [tx + 7, ty]], true), 'rgba(10,8,6,0.86)', 1.8, 1);
  }
  ctx.restore();

  // dust motes in the spotlight
  for (let i = 0; i < 14; i += 1) {
    const r = rng(70 + i);
    const dx = 140 + r() * 260;
    const dy = 90 + r() * 280;
    ctx.fillStyle = `rgba(255,244,214,${0.2 + r() * 0.34})`;
    ctx.beginPath();
    ctx.ellipse(dx, dy, 1.4 + r() * 1.8, 1 + r() * 1.4, r() * 3, 0, Math.PI * 2);
    ctx.fill();
  }
  // warm rim light & glow
  glow(ctx, 280, 240, 130, C.sodium, 0.2);
  // floor shadow from plinth & small debris
  softEllipse(ctx, 260, baseY - 2, 190, 8, '#040707', 0.56);
  for (const [dx, dy, dr] of [[64, baseY - 8, 10], [462, baseY - 6, 12]] as const) {
    fillPath(ctx, (c) => traceBlob(c, dx, dy, dr, dr * 0.7, dx, 0.2, 8), lin(ctx, dx - dr, dy - dr, dx + dr, dy + dr, [[0, '#9aa49a'], [0.5, '#58625d'], [1, '#222927']]));
    strokeTrace(ctx, (c) => traceBlob(c, dx, dy, dr, dr * 0.7, dx, 0.2, 8), 'rgba(8,11,10,0.85)', 2, 1);
  }
  finishSprite(ctx, w, h, 261, 0.17);
});

prop('vc_door', 275, 365, (ctx, w, h) => {
  const baseY = h * 0.92;
  contactShadow(ctx, w * 0.5, baseY - 6, 112, 16, 0.62);
  // stone surround
  fillPath(ctx, (c) => traceRound(c, 12, 30, 251, baseY - 38, 8), lin(ctx, 12, 26, 263, baseY, [[0, '#b2bcb0'], [0.24, '#7d8a82'], [0.56, '#4e5a54'], [0.82, '#2a3330'], [1, '#0e1412']]));
  clipTo(ctx, (c) => traceRound(c, 12, 30, 251, baseY - 38, 8), (c) => {
    // stone joints
    c.strokeStyle = 'rgba(8,12,11,0.56)';
    c.lineWidth = 2.4;
    for (const sy of [88, 120, 300]) {
      c.beginPath();
      c.moveTo(14, sy);
      c.lineTo(262, sy);
      c.stroke();
    }
    for (const sx of [36, 238]) {
      c.beginPath();
      c.moveTo(sx, 32);
      c.lineTo(sx, baseY - 10);
      c.stroke();
    }
    // moss & wet
    softEllipse(c, 26, baseY - 42, 12, 22, C.moss, 0.56);
    softEllipse(c, 250, baseY - 40, 12, 22, C.moss, 0.5);
    noiseOver(c, 10, 28, 256, baseY - 36, { seed: 71, alpha: 0.4, scale: 1.3, cells: 5 });
    wetLine(c, [[22, 50], [22, 160]], 'rgba(240,246,240,0.4)', 2.6, 0.5);
  });
  strokeTrace(ctx, (c) => traceRound(c, 12, 30, 251, baseY - 38, 8), 'rgba(6,8,7,0.94)', 4, 1);

  // warm glow leaking from the doorway
  glow(ctx, 137, 200, 140, C.sodium, 0.34);
  // door opening & warm light inside
  fillPath(ctx, (c) => traceRound(c, 36, 132, 203, baseY - 144, 4), lin(ctx, 0, 132, 0, baseY, [[0, '#ffe4a8'], [0.34, '#f2b45c'], [0.72, '#a05a22'], [1, '#3a1c0a']]));
  clipTo(ctx, (c) => traceRound(c, 36, 132, 203, baseY - 144, 4), (c) => {
    // lobby silhouette inside
    softEllipse(c, 137, 210, 100, 110, '#ffe9b8', 0.56);
    c.fillStyle = 'rgba(80,44,18,0.5)';
    c.fillRect(50, baseY - 100, 70, 84);
    c.fillRect(170, baseY - 74, 56, 58);
    c.beginPath();
    c.ellipse(137, 230, 20, 40, 0, 0, Math.PI * 2);
    c.fill();
    softEllipse(c, 137, baseY - 12, 92, 18, '#ffe2a0', 0.72);
  });

  // double doors (dark walnut with tall amber glass panels)
  for (const [dx, dw, flip] of [[42, 94, false], [138, 94, true]] as const) {
    fillPath(ctx, (c) => traceRound(c, dx, 136, dw, baseY - 148, 4), lin(ctx, 0, 136, 0, baseY, [[0, '#7a5a34'], [0.28, '#5a3f22'], [0.62, '#3a2816'], [0.86, '#22160c'], [1, '#0e0905']]));
    clipTo(ctx, (c) => traceRound(c, dx, 136, dw, baseY - 148, 4), (c) => {
      // wood grain & panel mouldings
      const rr = rng(73 + dx);
      for (let i = 0; i < 10; i += 1) {
        c.strokeStyle = rr() > 0.5 ? 'rgba(244,220,170,0.16)' : 'rgba(8,5,3,0.4)';
        c.lineWidth = 1.2 + rr() * 1.6;
        const x = dx + 6 + rr() * (dw - 12);
        c.beginPath();
        c.moveTo(x, 140);
        c.bezierCurveTo(x + 4, 200, x - 4, 260, x + 2, baseY - 16);
        c.stroke();
      }
      // glass panel (upper two-thirds) — amber frosted
      fillPath(c, (p) => traceRound(p, dx + 14, 152, dw - 28, 126, 5), lin(ctx, 0, 152, 0, 278, [[0, '#fff2c4'], [0.3, '#ffd98a'], [0.66, '#f2a84e'], [0.88, '#b06a28'], [1, '#6a3a14']]));
      c.strokeStyle = 'rgba(12,9,6,0.94)';
      c.lineWidth = 5;
      c.strokeRect(dx + 14, 152, dw - 28, 126);
      c.strokeStyle = 'rgba(255,226,170,0.4)';
      c.lineWidth = 1.8;
      c.strokeRect(dx + 18, 156, dw - 36, 118);
      // mullions in the glass
      c.strokeStyle = 'rgba(12,9,6,0.86)';
      c.lineWidth = 4;
      c.beginPath();
      c.moveTo(dx + dw / 2, 152);
      c.lineTo(dx + dw / 2, 278);
      c.moveTo(dx + 14, 206);
      c.lineTo(dx + dw - 14, 206);
      c.stroke();
      // reflections on the glass
      fillPath(c, (p) => tracePoly(p, [[dx + 20, 158], [dx + 36, 158], [dx + 24, 274], [dx + 16, 274]], true), 'rgba(255,252,236,0.34)');
      softEllipse(c, dx + 22, 176, 26, 20, '#fffbe8', 0.5);
      // lower wood panel
      fillPath(c, (p) => traceRound(p, dx + 12, 290, dw - 24, baseY - 312, 4), lin(ctx, 0, 290, 0, baseY, [[0, '#6d4e2a'], [0.4, '#4a3420'], [0.8, '#2a1c10'], [1, '#120c07']]));
      c.strokeStyle = 'rgba(10,7,4,0.86)';
      c.lineWidth = 4;
      c.strokeRect(dx + 12, 290, dw - 24, baseY - 312);
      c.strokeStyle = 'rgba(240,210,158,0.26)';
      c.lineWidth = 1.8;
      c.strokeRect(dx + 17, 295, dw - 34, baseY - 322);
      // brass kick plate
      fillPath(c, (p) => traceRound(p, dx + 8, baseY - 53, dw - 16, 28, 4), lin(ctx, 0, baseY - 53, 0, baseY - 25, [[0, '#fff0bc'], [0.28, C.brassLit], [0.56, C.brass], [0.82, C.brassDark], [1, '#2a1c08']]));
      c.strokeStyle = 'rgba(10,8,5,0.9)';
      c.lineWidth = 2.6;
      c.strokeRect(dx + 8, baseY - 53, dw - 16, 28);
      softEllipse(c, dx + 24, baseY - 42, 20, 6, '#fffbe8', 0.5);
      // warm light leak at the bottom
      softEllipse(c, dx + dw / 2, baseY - 20, 36, 10, C.gold, 0.5);
      noiseOver(c, dx, 134, dw, baseY - 146, { seed: 74 + dx, alpha: 0.3, scale: 1.1, cells: 5 });
    });
    strokeTrace(ctx, (c) => traceRound(c, dx, 136, dw, baseY - 148, 4), 'rgba(8,6,4,0.94)', 4, 1);
    // brass handles
    const hx = flip ? dx + 12 : dx + dw - 12;
    fillPath(ctx, (c) => traceRound(c, hx - 6, 202, 12, 58, 5), lin(ctx, hx - 6, 0, hx + 6, 0, [[0, '#fff0bc'], [0.3, C.brassLit], [0.58, C.brass], [0.84, C.brassDark], [1, '#2a1c08']]));
    strokeTrace(ctx, (c) => traceRound(c, hx - 6, 202, 12, 58, 5), 'rgba(8,7,5,0.94)', 2.6, 1);
    fillPath(ctx, (c) => traceEllipse(c, hx, 202, 9, 7), lin(ctx, 0, 195, 0, 209, [[0, '#fff0bc'], [0.4, C.brassLit], [1, C.brassDark]]));
    fillPath(ctx, (c) => traceEllipse(c, hx, 260, 9, 7), lin(ctx, 0, 253, 0, 267, [[0, '#fff0bc'], [0.4, C.brassLit], [1, C.brassDark]]));
    glow(ctx, hx, 214, 22, C.sodium, 0.3);
    // hinges
    for (const hy of [164, 240, 308]) rivets(ctx, [[flip ? dx + 3 : dx + dw - 3, hy]], 3);
  }
  // center astragal (overlap strip)
  fillPath(ctx, (c) => traceRound(c, 134, 138, 6, baseY - 152, 2), lin(ctx, 0, 138, 0, baseY, [[0, '#c49a62'], [0.5, '#6d4e2a'], [1, '#1c130b']]));

  // transom & header with sign
  fillPath(ctx, (c) => traceRound(c, 34, 82, 207, 46, 4), lin(ctx, 0, 82, 0, 128, [[0, '#fff2c4'], [0.32, '#ffd98a'], [0.68, '#e89a40'], [0.9, '#a05a22'], [1, '#5a3010']]));
  clipTo(ctx, (c) => traceRound(c, 34, 82, 207, 46, 4), (c) => {
    for (let i = 1; i < 5; i += 1) {
      c.strokeStyle = 'rgba(12,9,6,0.86)';
      c.lineWidth = 4;
      c.beginPath();
      c.moveTo(34 + (207 * i) / 5, 82);
      c.lineTo(34 + (207 * i) / 5, 128);
      c.stroke();
    }
    softEllipse(c, 88, 96, 46, 16, '#fffbe8', 0.5);
    c.fillStyle = 'rgba(255,246,220,0.24)';
    c.beginPath();
    c.moveTo(36, 82);
    c.lineTo(120, 82);
    c.lineTo(80, 128);
    c.lineTo(36, 128);
    c.closePath();
    c.fill();
  });
  strokeTrace(ctx, (c) => traceRound(c, 34, 82, 207, 46, 4), 'rgba(8,6,4,0.94)', 3.6, 1);
  // header sign
  parkSign(ctx, 54, 38, 166, 46, {
    bg: '#17352f', border: '#e0b451', seed: 75, rust: 0.6,
    lines: [
      { text: '游客中心', size: 21, y: 16, font: F_CN_SERIF, color: '#f6edd6', spacing: 4, weight: 800 },
      { text: 'VISITOR CENTER', size: 7.2, y: 33, font: F_EN_SANS, color: '#f2b85c', spacing: 2.4 },
    ],
  });
  // warm spill on the ground & mat
  fillPath(ctx, (c) => traceRound(c, 68, baseY - 14, 140, 14, 3), lin(ctx, 0, baseY - 14, 0, baseY, [[0, '#6d4e2a'], [0.5, '#3f2c17'], [1, '#1c130b']]));
  softEllipse(ctx, 137, baseY - 4, 92, 8, C.sodium, 0.5);
  finishSprite(ctx, w, h, 262, 0.16);
});

prop('vc_door_locked', 275, 365, (ctx, w, h) => {
  const baseY = h * 0.92;
  contactShadow(ctx, w * 0.5, baseY - 6, 112, 16, 0.64);
  // steel frame
  fillPath(ctx, (c) => traceRound(c, 12, 24, 251, baseY - 32, 8), lin(ctx, 12, 20, 263, baseY, [[0, '#8a9994'], [0.22, '#4a5856'], [0.54, '#2c3735'], [0.82, '#161d1c'], [1, '#070a0a']]));
  clipTo(ctx, (c) => traceRound(c, 12, 24, 251, baseY - 32, 8), (c) => {
    for (const sx of [26, 248]) {
      c.fillStyle = 'rgba(6,10,9,0.6)';
      c.fillRect(sx, 28, 5, baseY - 50);
      c.fillStyle = 'rgba(214,226,220,0.26)';
      c.fillRect(sx + 5, 28, 2.4, baseY - 50);
    }
    rivets(ctx, Array.from({ length: 7 }, (_, i) => [20, 54 + i * 42] as Pt), 2.8);
    rivets(ctx, Array.from({ length: 7 }, (_, i) => [254, 54 + i * 42] as Pt), 2.8);
    noiseOver(c, 10, 22, 256, baseY - 30, { seed: 81, alpha: 0.38, scale: 1.2, cells: 5 });
    softEllipse(c, 30, baseY - 38, 14, 24, C.moss, 0.5);
  });
  strokeTrace(ctx, (c) => traceRound(c, 12, 24, 251, baseY - 32, 8), 'rgba(5,8,7,0.94)', 4, 1);
  // red warning glow
  glow(ctx, 137, 76, 100, C.red, 0.5);
  glow(ctx, 216, 208, 46, C.red, 0.5);

  // heavy steel security door
  fillPath(ctx, (c) => traceRound(c, 42, 74, 190, baseY - 88, 6), lin(ctx, 42, 70, 232, baseY, [[0, '#7d8c87'], [0.2, '#4a5856'], [0.48, '#2c3735'], [0.76, '#18201f'], [1, '#080c0b']]));
  clipTo(ctx, (c) => traceRound(c, 42, 74, 190, baseY - 88, 6), (c) => {
    // horizontal reinforcing ribs
    for (const ry of [116, 160, 262, 304]) {
      c.fillStyle = 'rgba(6,10,9,0.58)';
      c.fillRect(44, ry, 186, 10);
      c.fillStyle = 'rgba(208,222,216,0.24)';
      c.fillRect(44, ry + 10, 186, 3);
      rivets(ctx, Array.from({ length: 7 }, (_, i) => [56 + i * 28, ry + 5] as Pt), 2.6);
    }
    // hazard stripes along the bottom
    hazardStripes(c, 44, baseY - 86, 186, 22, 14, '#d9b040', '#14140f', 0.92);
    c.fillStyle = 'rgba(5,7,6,0.62)';
    c.fillRect(42, baseY - 88, 190, 3);
    // small armoured viewport
    fillPath(c, (p) => traceRound(p, 94, 130, 86, 56, 10), lin(ctx, 0, 130, 0, 186, [[0, '#0c1414'], [0.5, '#162426'], [1, '#0a1112']]));
    c.strokeStyle = 'rgba(6,9,8,0.94)';
    c.lineWidth = 8;
    c.strokeRect(94, 130, 86, 56);
    c.strokeStyle = 'rgba(160,176,170,0.44)';
    c.lineWidth = 2.4;
    c.strokeRect(94, 130, 86, 56);
    // faint interior visible through the glass (red light)
    softEllipse(c, 137, 160, 34, 20, C.red, 0.32);
    fillPath(c, (p) => tracePoly(p, [[104, 136], [130, 136], [114, 180], [104, 180]], true), 'rgba(210,230,230,0.16)');
    c.strokeStyle = 'rgba(210,230,230,0.4)';
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(128, 136);
    c.lineTo(142, 152);
    c.lineTo(136, 172);
    c.stroke();
    // rivets & scratches
    for (let i = 0; i < 14; i += 1) {
      const r = rng(83 + i);
      c.strokeStyle = `rgba(214,226,220,${0.12 + r() * 0.2})`;
      c.lineWidth = 1.4;
      c.beginPath();
      c.moveTo(50 + r() * 170, 90 + r() * 240);
      c.lineTo(58 + r() * 170, 92 + r() * 240);
      c.stroke();
    }
    // warning sign on the door
    fillPath(c, (p) => traceRound(p, 58, 210, 70, 42, 4), '#e0b83c');
    c.strokeStyle = 'rgba(10,10,8,0.92)';
    c.lineWidth = 2.8;
    c.strokeRect(58, 210, 70, 42);
    textAt(ctx, '门禁锁定', 93, 224, 13, '#14150f', { font: F_CN_SERIF, weight: 800, spacing: 1 });
    textAt(ctx, 'STAFF ONLY', 93, 240, 7, '#14150f', { font: F_EN_SANS, weight: 800, spacing: 1.4 });
    noiseOver(c, 40, 72, 194, baseY - 86, { seed: 84, alpha: 0.38, scale: 1.2, cells: 5 });
    softEllipse(c, 196, baseY - 30, 30, 20, '#3a2a1a', 0.42);
    // cool top light
    softEllipse(c, 70, 86, 60, 14, '#e6f0ee', 0.24);
  });
  strokeTrace(ctx, (c) => traceRound(c, 42, 74, 190, baseY - 88, 6), 'rgba(5,8,7,0.96)', 4.2, 1);
  // hinges
  for (const hy of [110, 200, 286]) {
    fillPath(ctx, (c) => traceRound(c, 30, hy, 24, 34, 5), lin(ctx, 0, hy, 0, hy + 34, [[0, '#c4d0ca'], [0.3, '#6d7c78'], [0.68, '#2c3735'], [1, '#0a0f0e']]));
    strokeTrace(ctx, (c) => traceRound(c, 30, hy, 24, 34, 5), 'rgba(5,8,7,0.94)', 2.8, 1);
    rivets(ctx, [[40, hy + 8], [40, hy + 26]], 2.8);
  }
  // keycard reader + keypad on the right
  fillPath(ctx, (c) => traceRound(c, 194, 182, 46, 70, 6), lin(ctx, 194, 0, 240, 0, [[0, '#5c6b67'], [0.3, '#2c3735'], [0.7, '#161d1c'], [1, '#080c0b']]));
  strokeTrace(ctx, (c) => traceRound(c, 194, 182, 46, 70, 6), 'rgba(5,8,7,0.94)', 2.8, 1);
  fillPath(ctx, (c) => traceRound(c, 202, 190, 30, 14, 3), '#0a0f0e');
  textAt(ctx, 'ACCESS', 217, 197, 6.4, '#ff6a4a', { font: F_EN_SANS, weight: 800, spacing: 1 });
  glow(ctx, 217, 197, 16, C.red, 0.6);
  for (let r = 0; r < 3; r += 1) {
    for (let k = 0; k < 3; k += 1) {
      fillPath(ctx, (c) => traceRound(c, 201 + k * 10, 210 + r * 10, 8, 8, 2), lin(ctx, 0, 210 + r * 10, 0, 218 + r * 10, [[0, '#8a9994'], [0.5, '#3d4a47'], [1, '#101615']]));
    }
  }
  fillPath(ctx, (c) => traceRound(c, 202, 240, 30, 6, 2), '#7fe0a0');
  glow(ctx, 217, 243, 12, '#7fe0a0', 0.5);
  // big red LOCKED indicator above
  fillPath(ctx, (c) => traceRound(c, 76, 36, 122, 34, 7), lin(ctx, 0, 36, 0, 70, [[0, '#3a1410'], [0.5, '#1e0c09'], [1, '#0c0504']]));
  strokeTrace(ctx, (c) => traceRound(c, 76, 36, 122, 34, 7), 'rgba(8,6,5,0.94)', 3, 1);
  fillPath(ctx, (c) => traceEllipse(c, 92, 53, 6, 6), rad(ctx, 90, 51, 0.5, 8, [[0, '#fffbe8'], [0.4, C.redHot], [0.8, C.red], [1, '#5a0e08']]));
  textAt(ctx, 'LOCKED · 门禁锁定', 146, 54, 14, '#ff7a5a', { font: F_CN_SANS, weight: 800, spacing: 1.6 });
  glow(ctx, 92, 53, 24, C.red, 0.72);
  glow(ctx, 146, 54, 40, C.red, 0.32);
  // camera dome above
  fillPath(ctx, (c) => traceEllipse(c, 224, 46, 16, 12), lin(ctx, 0, 34, 0, 58, [[0, '#8a9994'], [0.4, '#3d4a47'], [1, '#0a0f0e']]));
  strokeTrace(ctx, (c) => traceEllipse(c, 224, 46, 16, 12), 'rgba(5,8,7,0.94)', 2.8, 1);
  fillPath(ctx, (c) => traceEllipse(c, 224, 48, 9, 7), rad(ctx, 222, 46, 1, 9, [[0, '#e0f0f0'], [0.5, '#5a8088'], [1, '#0c1c20']]));
  fillPath(ctx, (c) => traceEllipse(c, 227, 48, 3, 3), '#ff3a2a');
  glow(ctx, 227, 48, 12, C.red, 0.5);
  // red light spill at the base
  softEllipse(ctx, 137, baseY - 6, 110, 10, C.red, 0.34);
  // floor shadow & hazard strip
  hazardStripes(ctx, 56, baseY - 12, 162, 10, 8, '#c9a53a', '#14140f', 0.8);
  finishSprite(ctx, w, h, 263, 0.16);
});

prop('vc_pantry', 290, 355, (ctx, w, h) => {
  const baseY = h * 0.92;
  contactShadow(ctx, w * 0.5, baseY - 6, 124, 18, 0.62);
  // shelving unit beside the doorway (right)
  const rackX = 206;
  fillPath(ctx, (c) => traceRound(c, rackX, 66, 74, baseY - 76, 5), lin(ctx, rackX, 0, rackX + 74, 0, [[0, '#8a9994'], [0.26, '#4a5856'], [0.62, '#2c3735'], [0.86, '#161d1c'], [1, '#070a0a']]));
  clipTo(ctx, (c) => traceRound(c, rackX, 66, 74, baseY - 76, 5), (c) => {
    // shelves & supplies
    for (let r = 0; r < 4; r += 1) {
      const sy = 96 + r * 62;
      fillPath(c, (p) => traceRound(p, rackX + 3, sy, 68, 8, 2), lin(ctx, 0, sy, 0, sy + 8, [[0, '#c2ccc6'], [0.5, '#5c6b67'], [1, '#1c2423']]));
      const rr = rng(91 + r);
      for (let k = 0; k < 5; k += 1) {
        const bw = 10 + rr() * 8;
        const bh = 26 + rr() * 20;
        const bx = rackX + 8 + k * 12.4;
        const col = ['#c96a2c', '#4e7a3a', '#c9a23c', '#b23a2a', '#7a8a94', '#e2d8bc'][Math.floor(rr() * 6)];
        fillPath(c, (p) => traceRound(p, bx, sy - bh, bw, bh, 2), lin(ctx, bx, 0, bx + bw, 0, [[0, lighten(col, 0.36)], [0.45, col], [1, darken(col, 0.56)]]));
        c.strokeStyle = 'rgba(8,7,5,0.8)';
        c.lineWidth = 1.8;
        c.stroke();
        c.fillStyle = 'rgba(255,250,232,0.42)';
        c.fillRect(bx + 2, sy - bh + 3, 2, bh - 8);
        c.fillStyle = 'rgba(240,232,208,0.72)';
        c.fillRect(bx + 1.6, sy - bh * 0.58, bw - 3.2, bh * 0.26);
      }
    }
    noiseOver(c, rackX - 2, 64, 78, baseY - 72, { seed: 92, alpha: 0.32, scale: 1.1, cells: 5 });
  });
  strokeTrace(ctx, (c) => traceRound(c, rackX, 66, 74, baseY - 76, 5), 'rgba(5,8,7,0.94)', 3.4, 1);

  // doorway frame
  fillPath(ctx, (c) => traceRound(c, 24, 32, 178, baseY - 40, 8), lin(ctx, 24, 28, 202, baseY, [[0, '#b2bcb0'], [0.24, '#7d8a82'], [0.56, '#4e5a54'], [0.82, '#2a3330'], [1, '#0e1412']]));
  strokeTrace(ctx, (c) => traceRound(c, 24, 32, 178, baseY - 40, 8), 'rgba(6,8,7,0.94)', 4, 1);
  // warm interior opening
  fillPath(ctx, (c) => traceRound(c, 40, 54, 146, baseY - 66, 4), lin(ctx, 0, 54, 0, baseY, [[0, '#ffe6ac'], [0.3, '#f2b45c'], [0.68, '#b06a28'], [0.9, '#6a3a16'], [1, '#2e1608']]));
  clipTo(ctx, (c) => traceRound(c, 40, 54, 146, baseY - 66, 4), (c) => {
    // interior shelves with cans & boxes
    for (let r = 0; r < 3; r += 1) {
      const sy = 88 + r * 66;
      fillPath(c, (p) => traceRound(p, 46, sy, 134, 8, 2), lin(ctx, 0, sy, 0, sy + 8, [[0, '#8a6538'], [0.5, '#4a3420'], [1, '#1a120c']]));
      for (let k = 0; k < 7; k += 1) {
        const rr = rng(seedOf(r, k, 113));
        const bw = 11 + rr() * 9;
        const bh = 24 + rr() * 22;
        const bx = 50 + k * 18;
        const col = ['#c96a2c', '#5a8a3a', '#c9a23c', '#b23a2a', '#8a7a5a', '#e2d8bc', '#7a8a94'][Math.floor(rr() * 7)];
        fillPath(c, (p) => traceRound(p, bx, sy - bh, bw, bh, 2), lin(ctx, bx, 0, bx + bw, 0, [[0, lighten(col, 0.42)], [0.45, col], [1, darken(col, 0.52)]]));
        c.strokeStyle = 'rgba(8,7,5,0.8)';
        c.lineWidth = 1.8;
        c.stroke();
        c.fillStyle = 'rgba(255,250,232,0.46)';
        c.fillRect(bx + 2, sy - bh + 3, 2, bh - 8);
        if (k % 2 === 0) {
          c.fillStyle = 'rgba(240,232,208,0.7)';
          c.fillRect(bx + 1.6, sy - bh * 0.56, bw - 3.2, bh * 0.26);
        }
      }
    }
    // warm glow & floor
    softEllipse(c, 112, 100, 70, 50, '#fff2c8', 0.5);
    softEllipse(c, 112, baseY - 34, 70, 14, C.gold, 0.58);
    // crates on the floor inside
    fillPath(c, (p) => traceRound(p, 54, baseY - 74, 54, 48, 4), lin(ctx, 0, baseY - 74, 0, baseY - 26, [[0, '#c2a06a'], [0.4, '#7a5a34'], [1, '#2a1c10']]));
    fillPath(c, (p) => traceRound(p, 116, baseY - 62, 48, 44, 4), lin(ctx, 0, baseY - 62, 0, baseY - 18, [[0, '#b89058'], [0.4, '#6d4e2a'], [1, '#241810']]));
    softEllipse(c, 84, baseY - 64, 26, 5, '#fff2c8', 0.44);
    noiseOver(c, 38, 52, 150, baseY - 64, { seed: 94, alpha: 0.26, scale: 1.2, cells: 5 });
  });
  strokeTrace(ctx, (c) => traceRound(c, 40, 54, 146, baseY - 66, 4), 'rgba(8,6,4,0.94)', 3.8, 1);
  // open door leaf (swung to the left, warm edge)
  ctx.save();
  ctx.translate(48, 56);
  ctx.rotate(0.05);
  fillPath(ctx, (c) => traceRound(c, -28, 0, 34, baseY - 76, 4), lin(ctx, 0, 0, 34, 0, [[0, '#8a6a40'], [0.4, '#5a3f22'], [0.8, '#2e2014'], [1, '#120c07']]));
  fillPath(ctx, (c) => traceRound(c, -22, 14, 22, 120, 3), lin(ctx, 0, 14, 0, 134, [[0, '#ffe6ac'], [0.4, '#f2b45c'], [0.8, '#b06a28'], [1, '#6a3a16']]));
  strokeTrace(ctx, (c) => traceRound(c, -28, 0, 34, baseY - 76, 4), 'rgba(8,6,4,0.94)', 3.2, 1);
  fillPath(ctx, (c) => traceRound(c, -8, 184, 8, 30, 4), lin(ctx, 0, 184, 0, 214, [[0, '#fff0bc'], [0.5, C.brassLit], [1, C.brassDark]]));
  ctx.restore();
  // header sign
  parkSign(ctx, 62, 26, 150, 48, {
    bg: '#17352f', border: '#e0b451', seed: 95, rust: 0.7,
    lines: [
      { text: '储藏室', size: 21, y: 17, font: F_CN_SERIF, color: '#f6edd6', spacing: 4, weight: 800 },
      { text: 'PANTRY · 干粮与样本', size: 7.4, y: 34, font: F_CN_SANS, color: '#f2b85c', spacing: 1, weight: 700 },
    ],
  });
  // hanging lamp inside
  fillPath(ctx, (c) => traceEllipse(c, 112, 64, 13, 6), rad(ctx, 110, 62, 1, 16, [[0, '#fffbe8'], [0.45, C.amber], [0.85, '#e08a30'], [1, '#6a3410']]));
  glow(ctx, 112, 70, 56, C.sodium, 0.66);
  // warm spill on the floor
  softEllipse(ctx, 116, baseY - 4, 84, 10, C.sodium, 0.44);
  // small step
  fillPath(ctx, (c) => traceRound(c, 44, baseY - 12, 140, 12, 3), lin(ctx, 0, baseY - 12, 0, baseY, [[0, '#8a948c'], [0.5, '#4c5752'], [1, '#1a211f']]));
  strokeTrace(ctx, (c) => traceRound(c, 44, baseY - 12, 140, 12, 3), 'rgba(6,8,7,0.9)', 2.6, 1);
  finishSprite(ctx, w, h, 264, 0.16);
});

prop('vc_computer', 270, 235, (ctx, w, h) => {
  const baseY = h * 0.92;
  contactShadow(ctx, w * 0.5, baseY - 4, 98, 14, 0.6);
  // small desk
  fillPath(ctx, (c) => traceRound(c, 26, baseY - 36, 218, 32, 6), lin(ctx, 0, baseY - 36, 0, baseY - 4, [[0, '#8a6a40'], [0.3, '#5a3f22'], [0.7, '#33230f'], [1, '#140e08']]));
  fillPath(ctx, (c) => traceRound(c, 20, 128, 230, 14, 5), lin(ctx, 20, 124, 240, 142, [[0, '#d9b480'], [0.24, '#a07a48'], [0.56, '#6d4e2a'], [0.82, '#3f2c17'], [1, '#1c130b']]));
  strokeTrace(ctx, (c) => traceRound(c, 20, 128, 230, 14, 5), 'rgba(8,6,4,0.94)', 3.2, 1);
  softEllipse(ctx, 132, 132, 100, 5, '#fff6d6', 0.34);
  fillPath(ctx, (c) => traceRound(c, 40, baseY - 22, 30, 22, 4), lin(ctx, 0, baseY - 22, 0, baseY, [[0, '#5a3f22'], [1, '#1c130b']]));
  // CRT monitor
  fillPath(ctx, (c) => traceRound(c, 62, 42, 140, 92, 10), lin(ctx, 62, 38, 202, 134, [[0, '#e2d8bc'], [0.24, '#b8ac8c'], [0.56, '#7a6e52'], [0.84, '#3a3424'], [1, '#14120c']]));
  clipTo(ctx, (c) => traceRound(c, 62, 42, 140, 92, 10), (c) => {
    noiseOver(c, 60, 40, 144, 96, { seed: 61, alpha: 0.32, scale: 1.1, cells: 5 });
    softEllipse(c, 84, 54, 40, 12, '#fff8e0', 0.5);
    softEllipse(c, 160, 124, 40, 12, '#1c160c', 0.4);
  });
  strokeTrace(ctx, (c) => traceRound(c, 62, 42, 140, 92, 10), 'rgba(8,7,5,0.94)', 3.6, 1);
  // screen
  fillPath(ctx, (c) => traceRound(c, 76, 54, 112, 66, 6), lin(ctx, 0, 54, 0, 120, [[0, '#0c1c18'], [0.6, '#08120f'], [1, '#040908']]));
  clipTo(ctx, (c) => traceRound(c, 76, 54, 112, 66, 6), (c) => {
    // amber terminal text
    const rr = rng(63);
    for (let i = 0; i < 8; i += 1) {
      c.fillStyle = `rgba(255,196,74,${0.55 + rr() * 0.35})`;
      c.fillRect(84, 62 + i * 7, 30 + rr() * 60, 3);
    }
    c.fillStyle = 'rgba(255,196,74,0.92)';
    c.fillRect(84, 62, 6, 3);
    softEllipse(c, 128, 82, 44, 28, C.amber, 0.28);
    c.globalAlpha = 0.16;
    c.fillStyle = '#100a02';
    for (let sy = 54; sy < 120; sy += 3) c.fillRect(76, sy, 112, 1.2);
  });
  strokeTrace(ctx, (c) => traceRound(c, 76, 54, 112, 66, 6), 'rgba(6,9,8,0.94)', 3, 1);
  glow(ctx, 132, 86, 72, C.amber, 0.4);
  // keyboard
  fillPath(ctx, (c) => traceRound(c, 84, 114, 104, 20, 4), lin(ctx, 0, 114, 0, 134, [[0, '#e2d8bc'], [0.35, '#a89c7c'], [0.75, '#5a5440'], [1, '#1c1a12']]));
  for (let r = 0; r < 2; r += 1) {
    for (let i = 0; i < 10; i += 1) {
      ctx.fillStyle = 'rgba(24,22,14,0.74)';
      ctx.fillRect(90 + i * 9.4, 118 + r * 6.4, 7.4, 4.6);
    }
  }
  strokeTrace(ctx, (c) => traceRound(c, 84, 114, 104, 20, 4), 'rgba(8,7,5,0.92)', 2.6, 1);
  // tower beside monitor
  fillPath(ctx, (c) => traceRound(c, 206, 74, 42, 92, 5), lin(ctx, 206, 0, 248, 0, [[0, '#e2d8bc'], [0.24, '#b8ac8c'], [0.56, '#7a6e52'], [0.84, '#3a3424'], [1, '#14120c']]));
  clipTo(ctx, (c) => traceRound(c, 206, 74, 42, 92, 5), (c) => {
    for (let i = 0; i < 4; i += 1) {
      fillPath(c, (p) => traceRound(p, 212, 84 + i * 12, 30, 7, 2), lin(ctx, 0, 84 + i * 12, 0, 91 + i * 12, [[0, '#2a2820'], [0.5, '#15140f'], [1, '#0a0907']]));
    }
    fillPath(c, p => traceRound(p, 220, 136, 14, 6, 2), '#ffc04a');
    glow(ctx, 227, 139, 10, C.amber, 0.5);
    noiseOver(c, 204, 72, 46, 96, { seed: 65, alpha: 0.3, scale: 1, cells: 5 });
  });
  strokeTrace(ctx, (c) => traceRound(c, 206, 74, 42, 92, 5), 'rgba(8,7,5,0.94)', 3, 1);
  // cables
  drawRope(ctx, [[228, 166], [244, 178], [232, 196], [252, 204], [258, baseY - 40]], 4.4, 3.6, '#1a2422', { hi: '#6d7c78', dark: '#050807', twist: true, seed: 5 });
  drawRope(ctx, [[64, 112], [48, 122], [54, 132], [42, 136]], 4, 3.4, '#1a2422', { hi: '#6d7c78', dark: '#050807', twist: true, seed: 6 });
  // mug & floppy disks
  fillPath(ctx, (c) => traceRound(c, 180, 108, 22, 22, 5), lin(ctx, 180, 0, 202, 0, [[0, '#f6f0de'], [0.35, '#d2c8ac'], [0.7, '#8a8268'], [1, '#3a3628']]));
  fillPath(ctx, (c) => traceEllipse(c, 191, 110, 9, 3.6), '#2a1a0e');
  ctx.strokeStyle = '#c4b896';
  ctx.lineWidth = 3.4;
  ctx.beginPath();
  ctx.arc(204, 119, 7, -1.2, 1.2);
  ctx.stroke();
  for (const [fx, fy] of [[40, 116], [48, 110]] as const) {
    fillPath(ctx, (c) => traceRound(c, fx, fy, 24, 24, 2), lin(ctx, 0, fy, 0, fy + 24, [[0, '#3d5a8a'], [0.5, '#243a5c'], [1, '#0c1828']]));
    fillPath(ctx, (c) => traceRound(c, fx + 4, fy + 2, 14, 8, 1), '#e2d8bc');
  }
  finishSprite(ctx, w, h, 265, 0.16);
});

prop('vc_radio_console', 360, 270, (ctx, w, h) => {
  const baseY = h * 0.92;
  contactShadow(ctx, w * 0.5, baseY - 5, 150, 17, 0.62);
  // desk & side cabinet
  fillPath(ctx, (c) => traceRound(c, 22, baseY - 40, 316, 36, 5), lin(ctx, 0, baseY - 40, 0, baseY - 4, [[0, '#6d4e2a'], [0.35, '#3f2c17'], [0.75, '#241810'], [1, '#0e0905']]));
  fillPath(ctx, (c) => traceRound(c, 14, 136, 332, 14, 5), lin(ctx, 14, 132, 346, 150, [[0, '#c9a46c'], [0.24, '#8a6a40'], [0.56, '#5a3f22'], [0.82, '#33230f'], [1, '#160f08']]));
  strokeTrace(ctx, (c) => traceRound(c, 14, 136, 332, 14, 5), 'rgba(8,6,4,0.94)', 3.4, 1);
  softEllipse(ctx, 180, 140, 140, 5, '#fff6d6', 0.34);
  // front sign
  parkSign(ctx, 128, 158, 104, 34, {
    bg: '#17352f', border: '#e0b451', seed: 51, rust: 0.55,
    lines: [{ text: '无线电 · RADIO', size: 11, y: 18, font: F_CN_SANS, color: '#f2e6c0', weight: 700, spacing: 1.2 }],
  });
  // main transceiver unit (military green/steel)
  fillPath(ctx, (c) => traceRound(c, 36, 52, 196, 88, 8), lin(ctx, 36, 48, 232, 140, [[0, '#8a9a6a'], [0.24, '#5c6b44'], [0.54, '#3a462c'], [0.82, '#1e2618'], [1, '#0c100a']]));
  clipTo(ctx, (c) => traceRound(c, 36, 52, 196, 88, 8), (c) => {
    // front panel inset
    fillPath(c, (p) => traceRound(p, 46, 62, 176, 68, 5), lin(ctx, 0, 62, 0, 130, [[0, '#6d7c5a'], [0.35, '#4a563a'], [0.72, '#2a3322'], [1, '#12180e']]));
    c.strokeStyle = 'rgba(6,9,6,0.9)';
    c.lineWidth = 3;
    c.strokeRect(46, 62, 176, 68);
    // big tuning dial
    fillPath(c, (p) => traceEllipse(p, 84, 96, 22, 22), rad(ctx, 80, 92, 2, 26, [[0, '#fffbe8'], [0.5, '#d2c8a8'], [1, '#3a3420']]));
    c.strokeStyle = 'rgba(8,10,8,0.94)';
    c.lineWidth = 3.4;
    c.beginPath();
    c.ellipse(84, 96, 22, 22, 0, 0, Math.PI * 2);
    c.stroke();
    for (let i = 0; i < 12; i += 1) {
      const a = (i / 12) * Math.PI * 2;
      c.strokeStyle = 'rgba(40,34,22,0.8)';
      c.lineWidth = 1.8;
      c.beginPath();
      c.moveTo(84 + Math.cos(a) * 16, 96 + Math.sin(a) * 16);
      c.lineTo(84 + Math.cos(a) * 20, 96 + Math.sin(a) * 20);
      c.stroke();
    }
    c.strokeStyle = '#a3261a';
    c.lineWidth = 2.6;
    c.beginPath();
    c.moveTo(84, 96);
    c.lineTo(96, 86);
    c.stroke();
    fillPath(c, (p) => traceEllipse(p, 84, 96, 6, 6), '#3a3424');
    // frequency display
    fillPath(c, (p) => traceRound(p, 120, 72, 70, 24, 4), lin(ctx, 0, 72, 0, 96, [[0, '#0c1410'], [1, '#050907']]));
    c.strokeStyle = 'rgba(6,9,6,0.94)';
    c.lineWidth = 3;
    c.strokeRect(120, 72, 70, 24);
    textAt(ctx, '88.70', 155, 85, 14, '#8ff2c0', { font: 'Menlo,monospace', weight: 700, spacing: 1 });
    glow(ctx, 155, 84, 26, '#8ff2c0', 0.44);
    // speaker grille
    fillPath(c, (p) => traceRound(p, 120, 102, 70, 26, 4), lin(ctx, 0, 102, 0, 128, [[0, '#2a3322'], [1, '#0e130c']]));
    c.strokeStyle = 'rgba(180,196,160,0.4)';
    c.lineWidth = 2;
    for (let i = 0; i < 7; i += 1) {
      c.beginPath();
      c.moveTo(126 + i * 9, 106);
      c.lineTo(126 + i * 9, 124);
      c.stroke();
    }
    // knobs & switches
    for (let i = 0; i < 4; i += 1) {
      fillPath(c, (p) => traceEllipse(p, 204 + (i % 2) * 12, 76 + Math.floor(i / 2) * 18, 5.4, 5.4), rad(ctx, 202 + (i % 2) * 12, 74 + Math.floor(i / 2) * 18, 0.5, 7, [[0, '#f2ecd8'], [0.5, '#8a8268'], [1, '#2a2618']]));
      c.strokeStyle = 'rgba(6,8,6,0.9)';
      c.lineWidth = 1.8;
      c.beginPath();
      c.arc(204 + (i % 2) * 12, 76 + Math.floor(i / 2) * 18, 5.4, 0, Math.PI * 2);
      c.stroke();
    }
    fillPath(c, (p) => traceRound(p, 182, 106, 34, 14, 3), '#161c12');
    for (let i = 0; i < 3; i += 1) {
      fillPath(c, (p) => traceRound(p, 186 + i * 10, 109, 6, 8, 2), i === 0 ? '#7fe0a0' : i === 1 ? '#ffc04a' : '#ff5a3c');
      glow(ctx, 189 + i * 10, 113, 8, i === 0 ? '#7fe0a0' : i === 1 ? C.amber : C.red, 0.5);
    }
    noiseOver(c, 34, 50, 200, 92, { seed: 53, alpha: 0.34, scale: 1.1, cells: 5 });
    softEllipse(c, 60, 62, 60, 8, '#e6f0d8', 0.24);
  });
  strokeTrace(ctx, (c) => traceRound(c, 36, 52, 196, 88, 8), 'rgba(6,8,6,0.94)', 3.8, 1);
  // handset & coiled cord
  ctx.strokeStyle = 'rgba(12,16,12,0.94)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.bezierCurveTo(160, 140, 150, 160, 166, 174);
  ctx.stroke();
  drawRope(ctx, [[160, 140], [148, 152], [158, 164], [150, 176], [162, 184]], 4.6, 4, '#1e2818', { hi: '#8a9a6a', dark: '#050805', twist: false, seed: 33 });
  fillPath(ctx, (c) => traceRound(c, 136, 174, 54, 18, 8), lin(ctx, 0, 174, 0, 192, [[0, '#8a9a6a'], [0.3, '#4a563a'], [0.72, '#232d1c'], [1, '#0c100a']]));
  fillPath(ctx, (c) => traceRound(c, 142, 178, 42, 8, 4), lin(ctx, 0, 178, 0, 186, [[0, '#3a462c'], [1, '#0c100a']]));
  strokeTrace(ctx, (c) => traceRound(c, 136, 174, 54, 18, 8), 'rgba(6,8,6,0.94)', 2.8, 1);
  // desk microphone on a gooseneck
  drawBranch(ctx, [[286, 132], [292, 100], [306, 82], [326, 74]], 4.4, 3.6, { base: '#3d4a47', dark: '#0c1110', hi: '#c2ccc6', bark: 0.2, seed: 9, moss: 0 });
  fillPath(ctx, (c) => traceRound(c, 318, 58, 28, 20, 8), lin(ctx, 0, 58, 0, 78, [[0, '#5c6b67'], [0.4, '#2c3735'], [1, '#0c1110']]));
  fillPath(ctx, (c) => traceRound(c, 324, 62, 16, 12, 5), 'rgba(180,196,190,0.44)');
  strokeTrace(ctx, (c) => traceRound(c, 318, 58, 28, 20, 8), 'rgba(6,8,6,0.94)', 2.6, 1);
  fillPath(ctx, (c) => traceRound(c, 276, 128, 30, 12, 4), lin(ctx, 0, 128, 0, 140, [[0, '#8a9a94'], [0.5, '#3d4a47'], [1, '#101615']]));
  // antenna tuner box on the right
  fillPath(ctx, (c) => traceRound(c, 254, 86, 74, 54, 6), lin(ctx, 254, 0, 328, 0, [[0, '#d2dbd6'], [0.26, '#8a9994'], [0.6, '#4a5856'], [0.86, '#232d2b'], [1, '#0c1110']]));
  clipTo(ctx, (c) => traceRound(c, 254, 86, 74, 54, 6), (c) => {
    fillPath(c, (p) => traceRound(p, 262, 94, 58, 20, 3), '#0c1414');
    textAt(ctx, 'ANT', 274, 104, 8, '#8ff2c0', { font: 'Menlo,monospace', weight: 700 });
    fillPath(c, (p) => traceRound(p, 262, 118, 40, 12, 3), '#161d1c');
    c.fillStyle = '#7fe0a0';
    c.fillRect(266, 122, 12, 4);
    c.fillStyle = '#ffc04a';
    c.fillRect(282, 122, 8, 4);
    softEllipse(c, 276, 96, 30, 8, '#fffbe8', 0.42);
    noiseOver(c, 252, 84, 78, 58, { seed: 54, alpha: 0.32, scale: 1, cells: 5 });
  });
  strokeTrace(ctx, (c) => traceRound(c, 254, 86, 74, 54, 6), 'rgba(6,8,6,0.94)', 3, 1);
  // antenna cable & whip rising
  drawRope(ctx, [[300, 86], [296, 56], [312, 34], [324, 20]], 4, 2.6, '#1a2422', { hi: '#6d7c78', dark: '#050807', twist: true, seed: 7 });
  // log sheet & mug
  fillPath(ctx, (c) => tracePoly(c, [[60, 162], [120, 158], [124, 172], [66, 176]], true), lin(ctx, 0, 158, 0, 176, [[0, '#f2ecd8'], [0.6, '#cfc4a4'], [1, '#8a8264']]));
  strokeTrace(ctx, (c) => tracePoly(c, [[60, 162], [120, 158], [124, 172], [66, 176]], true), 'rgba(8,7,5,0.86)', 2, 1);
  fillPath(ctx, (c) => traceRound(c, 246, 146, 22, 22, 5), lin(ctx, 246, 0, 268, 0, [[0, '#f6f0de'], [0.35, '#d2c8ac'], [0.7, '#8a8268'], [1, '#3a3628']]));
  fillPath(ctx, (c) => traceEllipse(c, 257, 148, 9, 3.6), '#2a1a0e');
  ctx.strokeStyle = '#c4b896';
  ctx.lineWidth = 3.4;
  ctx.beginPath();
  ctx.arc(270, 157, 7, -1.2, 1.2);
  ctx.stroke();
  glow(ctx, 150, 96, 80, '#8ff2c0', 0.26);
  glow(ctx, 180, 170, 60, C.sodium, 0.3);
  finishSprite(ctx, w, h, 266, 0.16);
});

prop('vc_crate', 205, 190, (ctx, w, h) => {
  const baseY = h * 0.92;
  contactShadow(ctx, w * 0.5, baseY - 5, 82, 14, 0.6);
  // crate (lighter wood + brass corners) — 3/4 view
  const x = 26;
  const y = 66;
  const cw = 152;
  const ch = 92;
  fillPath(ctx, (c) => traceRound(c, x, y + 16, cw, ch, 6), lin(ctx, x, y + 16, x + cw, y + ch + 16, [[0, '#e2c690'], [0.26, '#b08a56'], [0.58, '#7a5a34'], [0.84, '#46301a'], [1, '#1e140c']]));
  clipTo(ctx, (c) => traceRound(c, x, y + 16, cw, ch, 6), (c) => {
    for (let i = 1; i < 4; i += 1) {
      c.strokeStyle = 'rgba(10,7,4,0.68)';
      c.lineWidth = 2.6;
      c.beginPath();
      c.moveTo(x, y + 16 + (ch * i) / 4);
      c.lineTo(x + cw, y + 16 + (ch * i) / 4);
      c.stroke();
      c.strokeStyle = 'rgba(255,244,212,0.3)';
      c.lineWidth = 1.6;
      c.beginPath();
      c.moveTo(x, y + 16 + (ch * i) / 4 + 3);
      c.lineTo(x + cw, y + 16 + (ch * i) / 4 + 3);
      c.stroke();
    }
    // corner posts
    c.fillStyle = 'rgba(110,78,42,0.8)';
    c.fillRect(x + 3, y + 20, 14, ch - 8);
    c.fillRect(x + cw - 17, y + 20, 14, ch - 8);
    // brass corners
    for (const [bx, by, bw, bh] of [[x - 2, y + 14, 24, 20], [x + cw - 22, y + 14, 24, 20], [x - 2, y + ch - 2, 24, 20], [x + cw - 22, y + ch - 2, 24, 20]] as const) {
      fillPath(c, (p) => traceRound(p, bx, by, bw, bh, 4), lin(ctx, 0, by, 0, by + bh, [[0, '#fff0bc'], [0.34, C.brassLit], [0.68, C.brass], [1, C.brassDark]]));
      c.strokeStyle = 'rgba(10,8,5,0.9)';
      c.lineWidth = 2.4;
      c.stroke();
      rivets(ctx, [[bx + 7, by + 7], [bx + bw - 7, by + 7], [bx + 7, by + bh - 7], [bx + bw - 7, by + bh - 7]], 2.2);
    }
    // stencil
    textAt(ctx, 'NUBLAR', x + cw / 2, y + 46, 22, 'rgba(52,34,16,0.82)', { spacing: 3.4 });
    textAt(ctx, 'FRAGILE · 易碎品', x + cw / 2, y + 68, 10.4, 'rgba(52,34,16,0.72)', { font: F_CN_SANS, weight: 700, spacing: 1.6 });
    // glass symbol
    c.strokeStyle = 'rgba(52,34,16,0.72)';
    c.lineWidth = 3;
    c.beginPath();
    c.moveTo(x + cw - 34, y + 86);
    c.lineTo(x + cw - 28, y + 72);
    c.lineTo(x + cw - 22, y + 86);
    c.stroke();
    c.beginPath();
    c.moveTo(x + cw - 34, y + 86);
    c.lineTo(x + cw - 22, y + 86);
    c.stroke();
    rustPatch(c, x + 16, y + 92, 12, 10, 41, 0.44);
    noiseOver(c, x, y + 14, cw, ch + 4, { seed: 42, alpha: 0.36, scale: 1.2, cells: 5 });
    wetLine(c, [[x + 10, y + 26], [x + cw - 22, y + 26]], 'rgba(255,244,214,0.5)', 2.6, 0.6);
  });
  strokeTrace(ctx, (c) => traceRound(c, x, y + 16, cw, ch, 6), 'rgba(8,6,4,0.94)', 3.6, 1);
  // lid
  fillPath(ctx, (c) => tracePoly(c, [[x, y + 16], [x + 20, y - 4], [x + cw + 10, y - 4], [x + cw, y + 16]], true), lin(ctx, x, y - 6, x + cw, y + 18, [[0, '#f6e2b0'], [0.3, '#d2b880'], [0.66, '#94764a'], [1, '#46341c']]));
  clipTo(ctx, (c) => tracePoly(c, [[x, y + 16], [x + 20, y - 4], [x + cw + 10, y - 4], [x + cw, y + 16]], true), (c) => {
    for (let i = 1; i < 4; i += 1) {
      c.strokeStyle = 'rgba(10,7,4,0.56)';
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(x + 20 - i * 5, y - 4 + (i * 20) / 4);
      c.lineTo(x + cw + 10 - i * 3, y - 4 + (i * 20) / 4);
      c.stroke();
    }
    wetLine(c, [[x + 24, y + 2], [x + 82, y - 1], [x + cw + 4, y + 2]], 'rgba(255,250,228,0.66)', 2.8, 0.68);
    noiseOver(c, x, y - 8, cw + 16, 30, { seed: 43, alpha: 0.32, scale: 1.1, cells: 5 });
  });
  strokeTrace(ctx, (c) => tracePoly(c, [[x, y + 16], [x + 20, y - 4], [x + cw + 10, y - 4], [x + cw, y + 16]], true), 'rgba(8,6,4,0.94)', 3.4, 1);
  // wood straps & brass clasps
  for (const sx of [x + 42, x + cw - 46]) {
    fillPath(ctx, (c) => traceRound(c, sx, y - 4, 12, 122, 4), lin(ctx, sx, 0, sx + 12, 0, [[0, '#d9b480'], [0.3, '#9a7442'], [0.68, '#5a3f22'], [1, '#241810']]));
    strokeTrace(ctx, (c) => traceRound(c, sx, y - 4, 12, 122, 4), 'rgba(8,6,4,0.92)', 2.4, 1);
    fillPath(ctx, (c) => traceRound(c, sx - 4, y + 44, 20, 24, 5), lin(ctx, 0, y + 44, 0, y + 68, [[0, '#fff0bc'], [0.35, C.brassLit], [0.7, C.brass], [1, C.brassDark]]));
    strokeTrace(ctx, (c) => traceRound(c, sx - 4, y + 44, 20, 24, 5), 'rgba(8,7,5,0.92)', 2.4, 1);
    rivets(ctx, [[sx + 6, y + 50], [sx + 6, y + 62]], 2.4);
  }
  // rope handles
  drawRope(ctx, [[x - 6, y + 48], [x - 16, y + 60], [x - 6, y + 74]], 4.6, 4, '#b0a074', { hi: '#f2e4b8', dark: '#3a3020', twist: true, seed: 51 });
  drawRope(ctx, [[x + cw + 6, y + 46], [x + cw + 16, y + 60], [x + cw + 6, y + 74]], 4.6, 4, '#b0a074', { hi: '#f2e4b8', dark: '#3a3020', twist: true, seed: 52 });
  // wax seal tag
  ctx.strokeStyle = '#c4b896';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(x + cw - 20, y + 34);
  ctx.quadraticCurveTo(x + cw - 2, y + 42, x + cw - 10, y + 58);
  ctx.stroke();
  fillPath(ctx, (c) => traceEllipse(c, x + cw - 10, y + 64, 10, 10), rad(ctx, x + cw - 13, y + 61, 1, 12, [[0, '#ff9a6a'], [0.45, '#c93a24'], [0.82, '#7a1e12'], [1, '#3a0c08']]));
  strokeTrace(ctx, (c) => traceEllipse(c, x + cw - 10, y + 64, 10, 10), 'rgba(8,6,4,0.9)', 2.2, 1);
  // mud & grass
  softEllipse(ctx, x + 36, baseY - 7, 30, 7, '#3a3022', 0.52);
  grassBlades(ctx, x + 2, baseY + 2, 20, 6, 24, 44, [C.leafDark, C.leafMid, C.leaf], { lw: 2 });
  grassBlades(ctx, x + cw - 4, baseY + 2, 20, 6, 22, 46, [C.leafDark, C.leafMid, C.leafLit], { lw: 2 });
  finishSprite(ctx, w, h, 267, 0.16);
});

prop('vc_fuse_box', 252, 250, (ctx, w, h) => {
  ctx.save();
  ctx.translate(14, 0);
  const baseY = h * 0.92;
  contactShadow(ctx, w * 0.5, baseY - 5, 84, 14, 0.6);
  // cabinet
  fillPath(ctx, (c) => traceRound(c, 26, 20, 168, 196, 8), lin(ctx, 26, 18, 194, 216, [[0, '#b2bcb0'], [0.22, '#7d8a82'], [0.54, '#4e5a54'], [0.82, '#2a3330'], [1, '#0e1412']]));
  clipTo(ctx, (c) => traceRound(c, 26, 20, 168, 196, 8), (c) => {
    // inner panel
    fillPath(c, (p) => traceRound(p, 36, 30, 148, 176, 5), lin(ctx, 0, 30, 0, 206, [[0, '#2e3a36'], [0.4, '#1c2624'], [0.82, '#0c1211'], [1, '#060909']]));
    c.strokeStyle = 'rgba(4,7,6,0.86)';
    c.lineWidth = 4;
    c.strokeRect(36, 30, 148, 176);
    // DIN rails
    for (const ry of [72, 116, 160]) {
      fillPath(c, (p) => traceRound(p, 44, ry, 132, 12, 2), lin(ctx, 0, ry, 0, ry + 12, [[0, '#c2ccc6'], [0.5, '#6d7c78'], [1, '#2a3331']]));
      // glass fuses & relays on rails
      for (let k = 0; k < 6; k += 1) {
        const fx = 50 + k * 21;
        if (ry === 116) {
          // relay blocks
          fillPath(c, (p) => traceRound(p, fx, ry - 14, 16, 22, 3), lin(ctx, 0, ry - 14, 0, ry + 8, [[0, '#8a9994'], [0.4, '#3d4a47'], [1, '#101615']]));
          c.fillStyle = k < 2 ? '#7fe0a0' : '#ff5a3c';
          c.fillRect(fx + 6, ry - 10, 4, 4);
          glow(ctx, fx + 8, ry - 8, 8, k < 2 ? '#7fe0a0' : C.red, 0.5);
        } else {
          // glass fuse in clips
          fillPath(c, (p) => traceRound(p, fx + 2, ry - 8, 14, 16, 3), lin(ctx, fx + 2, 0, fx + 16, 0, [[0, 'rgba(220,240,240,0.7)'], [0.45, 'rgba(160,200,204,0.52)'], [1, 'rgba(70,100,104,0.7)']]));
          fillPath(c, (p) => traceRound(p, fx, ry - 6, 4, 12, 1.6), lin(ctx, 0, ry - 6, 0, ry + 6, [[0, '#fff0bc'], [0.5, C.brassLit], [1, C.brassDark]]));
          fillPath(c, (p) => traceRound(p, fx + 14, ry - 6, 4, 12, 1.6), lin(ctx, 0, ry - 6, 0, ry + 6, [[0, '#fff0bc'], [0.5, C.brassLit], [1, C.brassDark]]));
          // filament & color band
          c.fillStyle = k === 3 ? '#ff5a3c' : '#c9a23c';
          c.fillRect(fx + 5, ry - 3, 8, 2.4);
          c.strokeStyle = 'rgba(60,50,30,0.8)';
          c.lineWidth = 1.2;
          c.beginPath();
          c.moveTo(fx + 5, ry + 3);
          c.quadraticCurveTo(fx + 9, ry - 2, fx + 13, ry + 3);
          c.stroke();
        }
      }
    }
    // wiring harness
    for (let i = 0; i < 8; i += 1) {
      const r = rng(101 + i);
      const x = 48 + i * 16;
      c.strokeStyle = i % 2 ? 'rgba(200,60,40,0.72)' : i % 3 ? 'rgba(200,160,70,0.66)' : 'rgba(80,110,140,0.7)';
      c.lineWidth = 3 + r() * 1.6;
      c.beginPath();
      c.moveTo(x, 168);
      c.bezierCurveTo(x + 8, 182, x - 8, 192, x + 4, 202);
      c.stroke();
    }
    // labels
    fillPath(c, (p) => traceRound(p, 52, 36, 62, 20, 3), lin(ctx, 0, 36, 0, 56, [[0, '#f2ecd8'], [0.6, '#d2c8a8'], [1, '#8a8264']]));
    textAt(ctx, '保险丝', 83, 46, 11, '#231f14', { font: F_CN_SERIF, weight: 800 });
    fillPath(c, (p) => traceRound(p, 120, 36, 56, 20, 3), lin(ctx, 0, 36, 0, 56, [[0, '#e0b83c'], [0.6, '#b8922a'], [1, '#6e5414']]));
    textAt(ctx, 'FUSES', 148, 46, 9, '#1a160c', { font: F_EN_SANS, weight: 800, spacing: 1.4 });
    // warning sticker
    fillPath(c, (p) => traceRound(p, 138, 168, 40, 32, 3), lin(ctx, 0, 168, 0, 200, [[0, '#f2ecd8'], [1, '#c4b898']]));
    fillPath(c, (p) => tracePoly(p, [[158, 172], [174, 194], [142, 194]]), '#e0b83c');
    c.strokeStyle = 'rgba(10,10,8,0.92)';
    c.lineWidth = 2.2;
    c.stroke();
    fillPath(c, (p) => tracePoly(p, [[159, 178], [164, 186], [160, 186], [163, 192], [155, 184], [158, 184]]), '#14150f');
    // warm/cool glow
    softEllipse(c, 86, 110, 54, 70, C.amber, 0.24);
    softEllipse(c, 120, 190, 50, 20, C.amber, 0.2);
    noiseOver(c, 24, 18, 172, 200, { seed: 102, alpha: 0.36, scale: 1.2, cells: 5 });
  });
  strokeTrace(ctx, (c) => traceRound(c, 26, 20, 168, 196, 8), 'rgba(5,8,7,0.94)', 4, 1);
  // open door leaf on the left (hinged)
  ctx.save();
  ctx.translate(26, 24);
  ctx.rotate(-0.1);
  fillPath(ctx, (c) => traceRound(c, -30, 0, 34, 190, 5), lin(ctx, 0, 0, 34, 0, [[0, '#c2ccc6'], [0.3, '#7d8a82'], [0.66, '#3d4a47'], [1, '#101615']]));
  clipTo(ctx, (c) => traceRound(c, -30, 0, 34, 190, 5), (c) => {
    hazardStripes(c, -30, 148, 34, 22, 10);
    c.strokeStyle = 'rgba(8,12,11,0.6)';
    c.lineWidth = 2.4;
    for (let i = 0; i < 4; i += 1) {
      c.beginPath();
      c.moveTo(-28, 30 + i * 28);
      c.lineTo(2, 28 + i * 28);
      c.stroke();
    }
    softEllipse(c, -14, 30, 12, 40, '#fffbe8', 0.34);
    noiseOver(c, -32, -2, 38, 194, { seed: 103, alpha: 0.36, scale: 1, cells: 5 });
  });
  strokeTrace(ctx, (c) => traceRound(c, -30, 0, 34, 190, 5), 'rgba(5,8,7,0.94)', 3.2, 1);
  ctx.restore();
  // hinge & top conduit
  fillPath(ctx, (c) => traceRound(c, 56, 2, 12, 26, 3), lin(ctx, 56, 0, 68, 0, [[0, '#1a2221'], [0.5, '#6d7c78'], [1, '#1a2221']]));
  fillPath(ctx, (c) => traceRound(c, 80, 2, 8, 26, 3), lin(ctx, 80, 0, 88, 0, [[0, '#1a2221'], [0.5, '#6d7c78'], [1, '#1a2221']]));
  // spare fuse card taped to the side
  fillPath(ctx, (c) => traceRound(c, 204, 120, 26, 54, 3), lin(ctx, 0, 120, 0, 174, [[0, '#f2ecd8'], [0.6, '#d2c8a8'], [1, '#8a8264']]));
  strokeTrace(ctx, (c) => traceRound(c, 204, 120, 26, 54, 3), 'rgba(8,7,5,0.9)', 2.2, 1);
  for (let i = 0; i < 3; i += 1) {
    fillPath(ctx, (c) => traceRound(c, 208, 128 + i * 14, 18, 6, 2), 'rgba(200,232,236,0.8)');
    fillPath(ctx, (c) => traceRound(c, 208, 130 + i * 14, 4, 10, 1.6), C.brass);
    fillPath(ctx, (c) => traceRound(c, 222, 130 + i * 14, 4, 10, 1.6), C.brass);
  }
  textAt(ctx, 'SPARE', 217, 166, 6.4, 'rgba(30,26,16,0.84)', { font: F_EN_SANS, weight: 800, spacing: 0.8 });
  glow(ctx, 110, 100, 70, C.amber, 0.32);
  glow(ctx, 110, 172, 54, C.red, 0.26);
  ctx.restore();
  finishSprite(ctx, w, h, 268, 0.16);
});

prop('vc_emergency_light', 195, 180, (ctx, w, h) => {
  const baseY = h * 0.92;
  // bracket / wall plate
  fillPath(ctx, (c) => traceRound(c, 40, 60, 116, 86, 8), lin(ctx, 40, 56, 156, 148, [[0, '#c2ccc6'], [0.24, '#7d8a82'], [0.56, '#4e5a54'], [0.82, '#2a3330'], [1, '#0e1412']]));
  clipTo(ctx, (c) => traceRound(c, 40, 60, 116, 86, 8), (c) => {
    noiseOver(c, 38, 58, 120, 90, { seed: 111, alpha: 0.36, scale: 1.1, cells: 5 });
    c.strokeStyle = 'rgba(8,12,11,0.62)';
    c.lineWidth = 2.6;
    c.strokeRect(48, 68, 100, 70);
  });
  strokeTrace(ctx, (c) => traceRound(c, 40, 60, 116, 86, 8), 'rgba(6,8,7,0.94)', 3.6, 1);
  rivets(ctx, [[50, 70], [146, 70], [50, 136], [146, 136]], 3);
  // battery box
  fillPath(ctx, (c) => traceRound(c, 62, 92, 72, 40, 5), lin(ctx, 62, 0, 134, 0, [[0, '#6d7c78'], [0.26, '#3d4a47'], [0.62, '#1e2827'], [0.86, '#101615'], [1, '#060909']]));
  clipTo(ctx, (c) => traceRound(c, 62, 92, 72, 40, 5), (c) => {
    hazardStripes(c, 64, 118, 68, 12, 8, '#d9b040', '#14140f', 0.88);
    c.fillStyle = 'rgba(214,226,220,0.24)';
    c.fillRect(66, 96, 64, 3);
    noiseOver(c, 60, 90, 76, 44, { seed: 112, alpha: 0.32, scale: 1, cells: 5 });
  });
  strokeTrace(ctx, (c) => traceRound(c, 62, 92, 72, 40, 5), 'rgba(6,8,7,0.94)', 3, 1);
  textAt(ctx, 'EMERGENCY · 应急灯', 98, 84, 9, 'rgba(242,236,214,0.9)', { font: F_CN_SANS, weight: 800, spacing: 1 });
  // conduit going up & down
  fillPath(ctx, (c) => traceRound(c, 92, 8, 14, 54, 4), lin(ctx, 92, 0, 106, 0, [[0, '#1a2221'], [0.35, '#5c6b67'], [0.55, '#a8b6b0'], [0.78, '#3d4a47'], [1, '#0c1110']]));
  fillPath(ctx, (c) => traceRound(c, 88, 12, 22, 10, 4), lin(ctx, 0, 12, 0, 22, [[0, '#8a9994'], [0.5, '#3d4a47'], [1, '#101615']]));
  // twin lamp heads on top (red glowing + white/red)
  for (const [lx, col, ang] of [[68, C.red, -0.24], [128, C.redHot, 0.24]] as const) {
    ctx.save();
    ctx.translate(lx, 54);
    ctx.rotate(ang);
    fillPath(ctx, (c) => traceSmooth(c, [[-24, 10], [-22, -10], [-8, -22], [10, -22], [24, -8], [26, 12], [10, 20], [-10, 20]], true, 0.4), lin(ctx, -24, -22, 26, 20, [[0, '#8a9994'], [0.3, '#3d4a47'], [0.66, '#1e2827'], [1, '#080c0b']]));
    fillPath(ctx, (c) => traceRound(c, -18, -10, 36, 22, 8), rad(ctx, -4, -2, 1, 30, [[0, '#fffbe8'], [0.3, '#ffd0b0'], [0.6, col], [0.9, '#7a1a12'], [1, '#2a0806']]));
    for (let i = 0; i < 4; i += 1) {
      ctx.strokeStyle = 'rgba(12,10,8,0.8)';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(-16 + i * 11, 8);
      ctx.lineTo(-14 + i * 11, 22);
      ctx.stroke();
    }
    strokeTrace(ctx, (c) => traceSmooth(c, [[-24, 10], [-22, -10], [-8, -22], [10, -22], [24, -8], [26, 12], [10, 20], [-10, 20]], true, 0.4), 'rgba(6,8,7,0.94)', 3.2, 1);
    ctx.restore();
  }
  // strong red glow
  glow(ctx, 98, 58, 62, C.red, 0.82);
  glow(ctx, 68, 52, 38, C.redHot, 0.82);
  glow(ctx, 128, 52, 38, C.redHot, 0.82);
  glow(ctx, 98, 58, 30, '#fff0e0', 0.68);
  // red wash on the plate & bracket
  softEllipse(ctx, 98, 84, 62, 24, C.red, 0.42);
  softEllipse(ctx, 98, 128, 40, 16, C.red, 0.3);
  // bolts
  rivets(ctx, [[52, 40], [144, 40]], 3.4);
  finishSprite(ctx, w, h, 269, 0.16);
});

/* ================================================================== */
/* 11. FULL-MAP GROUND PAINTING                                        */
/*     All ground functions draw in WORLD coordinates with the canvas  */
/*     context pre-scaled by 0.5 (≈0.5 px / world unit).               */
/*     Layout (forest blocks, walls, fences, anchors) is read from     */
/*     src/v2/world/maps.ts, the single source of truth.               */
/* ================================================================== */

interface GRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

function forestRects(region: 'ch1' | 'ch2' | 'ch3'): GRect[] {
  return MAPS[region].obstacles.filter((o) => o.tag === 'forest').map((o) => ({ x: o.x, y: o.y, w: o.w, h: o.h }));
}

function fenceRects(region: 'ch1' | 'ch2' | 'ch3'): GRect[] {
  return MAPS[region].obstacles.filter((o) => o.kind === 'fence').map((o) => ({ x: o.x, y: o.y, w: o.w, h: o.h }));
}

function vcWallRects(): GRect[] {
  return MAPS.ch2.obstacles.filter((o) => o.tag === 'vc-wall').map((o) => ({ x: o.x, y: o.y, w: o.w, h: o.h }));
}

/** Smooth organic polygon covering a rect (forest canopy footprint). */
function rectBlobPts(rc: GRect, seed: number, pad = 26, jitter = 34, edgeN = 4): Pt[] {
  const r = rng(seed * 17 + 5);
  const pts: Pt[] = [];
  const x0 = rc.x - pad;
  const y0 = rc.y - pad;
  const x1 = rc.x + rc.w + pad;
  const y1 = rc.y + rc.h + pad;
  const edge = (ax: number, ay: number, bx: number, by: number) => {
    for (let i = 0; i < edgeN; i += 1) {
      const t = i / edgeN;
      pts.push([lerp(ax, bx, t) + (r() - 0.5) * jitter, lerp(ay, by, t) + (r() - 0.5) * jitter]);
    }
  };
  edge(x0, y0, x1, y0);
  edge(x1, y0, x1, y1);
  edge(x1, y1, x0, y1);
  edge(x0, y1, x0, y0);
  return pts;
}

function rectBlobTrace(rc: GRect, seed: number, pad = 26, jitter = 34, edgeN = 4): (c: C2D) => void {
  const pts = rectBlobPts(rc, seed, pad, jitter, edgeN);
  return (c) => traceSmooth(c, pts, true, 0.45);
}

/** Dense dark forest undergrowth / canopy mass for the non-walkable blocks. */
function gForestMass(g: C2D, rects: GRect[], seedBase: number, opts: { dark?: number } = {}): void {
  const { dark = 0.94 } = opts;
  for (let idx = 0; idx < rects.length; idx += 1) {
    const rc = rects[idx];
    const seed = seedBase + idx * 13;
    const r = rng(seed * 29 + 7);
    const trace = rectBlobTrace(rc, seed, 56, 78, 5);
    // soft dark rim / shadow spill
    g.save();
    fillPath(g, trace, `rgba(8,15,12,${dark * 0.86})`);
    fillPath(g, rectBlobTrace(rc, seed + 1, 28, 64, 5), lin(g, rc.x, rc.y, rc.x + rc.w, rc.y + rc.h, [[0, '#233828'], [0.42, '#192e21'], [0.78, '#102218'], [1, '#0a1811']]));
    clipTo(g, trace, (c) => {
      noiseOver(c, rc.x - 40, rc.y - 40, rc.w + 80, rc.h + 80, { seed: seed + 3, alpha: 0.55, scale: 2.6, cells: 4 });
      noiseOver(c, rc.x - 40, rc.y - 40, rc.w + 80, rc.h + 80, { seed: seed + 4, alpha: 0.34, scale: 1.1, cells: 5 });
      const area = rc.w * rc.h;
      const clumps = Math.max(3, Math.min(26, Math.round(area / 14000)));
      // canopy shadow & moss clumps
      for (let i = 0; i < clumps; i += 1) {
        const bx = rc.x + r() * rc.w;
        const by = rc.y + r() * rc.h;
        const br = 40 + r() * 86;
        softEllipse(c, bx, by, br, br * 0.72, i % 3 === 0 ? '#2e5233' : i % 3 === 1 ? '#0c1c14' : '#1e3a27', 0.42);
      }
      // overhead leaf clusters (reads as dense canopy from above)
      const clusters = Math.max(2, Math.min(16, Math.round(area / 22000)));
      for (let i = 0; i < clusters; i += 1) {
        const bx = rc.x + 30 + r() * Math.max(1, rc.w - 60);
        const by = rc.y + 26 + r() * Math.max(1, rc.h - 52);
        const br = 30 + r() * 34;
        foliageCloud(c, bx, by, br, br * 0.74, seed * 7 + i, {
          tones: TONES_JUNGLE.slice(0, 4),
          count: 24,
          under: 0.78,
          glints: 0,
          len: 24,
          alpha: 0.84,
        });
      }
      // ferns & broad leaves around the edge
      for (let i = 0; i < clumps * 2; i += 1) {
        const bx = rc.x + r() * rc.w;
        const by = rc.y + r() * rc.h;
        for (let k = 0; k < 4; k += 1) {
          leaf(c, bx, by, 26 + r() * 22, 9 + r() * 5, -2.7 + r() * 3, 5, TONES_FERN[1 + (i % 2)], { alpha: 0.72, vein: false, glint: false });
        }
      }
      // moss / damp patches
      for (let i = 0; i < clumps; i += 1) {
        softEllipse(c, rc.x + r() * rc.w, rc.y + r() * rc.h, 18 + r() * 28, 9 + r() * 11, C.moss, 0.22);
      }
    });
    g.restore();
  }
}

/** Organic clearing / earth patch (dirt, grass, gravel, mud). */
function gClearing(
  g: C2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  seed: number,
  opts: { base?: string; edge?: string; lit?: string; alpha?: number; texture?: number; grass?: number; ferns?: number; pebbles?: number } = {},
): void {
  const { base = '#6a5a3e', edge = '#241d14', lit = '#8a7650', alpha = 0.96, texture = 0.4, grass = 0, ferns = 0, pebbles = 0 } = opts;
  const r = rng(seed * 31 + 11);
  g.save();
  // outer soft rim
  fillPath(g, (c) => traceBlob(c, cx, cy, rx * 1.06, ry * 1.08, seed, 0.2, 16), rgba(edge, 0.55 * alpha));
  fillPath(g, (c) => traceBlob(c, cx, cy, rx, ry, seed + 1, 0.18, 16), rgba(base, alpha));
  clipTo(g, (c) => traceBlob(c, cx, cy, rx, ry, seed + 1, 0.18, 16), (c) => {
    noiseOver(c, cx - rx, cy - ry, rx * 2, ry * 2, { seed: seed + 3, alpha: texture, scale: 2.2, cells: 4 });
    noiseOver(c, cx - rx, cy - ry, rx * 2, ry * 2, { seed: seed + 4, alpha: texture * 0.7, scale: 0.9, cells: 5 });
    // value variation: warm lit centre, dark damp edges
    softEllipse(c, cx - rx * 0.18, cy - ry * 0.22, rx * 0.66, ry * 0.6, lit, 0.34);
    softEllipse(c, cx + rx * 0.5, cy + ry * 0.5, rx * 0.56, ry * 0.46, edge, 0.36);
    softEllipse(c, cx - rx * 0.6, cy + ry * 0.52, rx * 0.42, ry * 0.34, edge, 0.26);
    // wet patches
    for (let i = 0; i < 5; i += 1) {
      const px = cx + (r() * 2 - 1) * rx * 0.62;
      const py = cy + (r() * 2 - 1) * ry * 0.56;
      softEllipse(c, px, py, 22 + r() * 40, 10 + r() * 16, '#241e16', 0.42);
      softEllipse(c, px - 6, py - 3, 10 + r() * 14, 4 + r() * 5, '#5a6e70', 0.3);
    }
    // pebbles
    for (let i = 0; i < pebbles; i += 1) {
      const px = cx + (r() * 2 - 1) * rx * 0.86;
      const py = cy + (r() * 2 - 1) * ry * 0.82;
      const pr = 3 + r() * 7;
      fillPath(c, (p) => traceBlob(p, px, py, pr, pr * 0.68, px, 0.16, 7), r() > 0.5 ? '#7d7a6a' : '#4a4a40');
      softEllipse(c, px - pr * 0.3, py - pr * 0.3, pr * 0.5, pr * 0.3, '#c4c0a8', 0.34);
    }
    // grass tufts & ferns at edges
    for (let i = 0; i < grass; i += 1) {
      const a = r() * Math.PI * 2;
      const d = 0.5 + r() * 0.5;
      grassBlades(c, cx + Math.cos(a) * rx * d, cy + Math.sin(a) * ry * d, 26, 7, 26 + r() * 18, seed + i, [C.leafDark, C.leafMid, C.leaf, C.leafLit], { lw: 4, alpha: 0.86 });
    }
    for (let i = 0; i < ferns; i += 1) {
      const a = r() * Math.PI * 2;
      const d = 0.55 + r() * 0.48;
      const fx = cx + Math.cos(a) * rx * d;
      const fy = cy + Math.sin(a) * ry * d;
      for (let k = 0; k < 5; k += 1) leaf(c, fx, fy, 26 + r() * 18, 9, -2.5 + k * 0.4 + (r() - 0.5) * 0.3, 5, TONES_FERN[2 + (k % 2)], { alpha: 0.9 });
    }
  });
  g.restore();
}

/** Sample a polyline at regular spacing. */
function alongPts(pts: Pt[], step: number): { x: number; y: number; ang: number }[] {
  const c = curveSamples(pts, 14);
  const out: { x: number; y: number; ang: number }[] = [];
  let acc = step * 0.5;
  for (let i = 1; i < c.length; i += 1) {
    const dx = c[i][0] - c[i - 1][0];
    const dy = c[i][1] - c[i - 1][1];
    const len = Math.hypot(dx, dy);
    acc += len;
    if (acc >= step) {
      acc = 0;
      out.push({ x: c[i][0], y: c[i][1], ang: Math.atan2(dy, dx) });
    }
  }
  return out;
}

function offsetPts(pts: Pt[], dist: number): Pt[] {
  const c = curveSamples(pts, 14);
  const out: Pt[] = [];
  for (let i = 0; i < c.length; i += 1) {
    const a = c[Math.max(0, i - 1)];
    const b = c[Math.min(c.length - 1, i + 1)];
    let tx = b[0] - a[0];
    let ty = b[1] - a[1];
    const l = Math.hypot(tx, ty) || 1;
    tx /= l;
    ty /= l;
    out.push([c[i][0] - ty * dist, c[i][1] + tx * dist]);
  }
  return out;
}

/** Dirt / gravel / asphalt trail with wet ruts, puddles and debris. */
function gPath(
  g: C2D,
  pts: Pt[],
  width: number,
  kind: 'dirt' | 'gravel' | 'asphalt' | 'trail' | 'lane' | 'stone',
  seed: number,
  opts: { puddles?: number; prints?: 'boot' | 'raptor' | 'trex' | 'hoof' | 'none'; lane?: boolean; road?: boolean } = {},
): void {
  const { puddles = 6, prints = 'none', lane = false, road = false } = opts;
  width *= 0.86;
  const cols = kind === 'asphalt'
    ? { edge: '#101416', dark: '#272e2d', base: '#3a4240', lit: '#4e5754' }
    : kind === 'gravel'
      ? { edge: '#221e17', dark: '#413d33', base: '#5c574b', lit: '#787264' }
      : kind === 'lane'
        ? { edge: '#1b160f', dark: '#3e3322', base: '#5a4a32', lit: '#786342' }
        : kind === 'stone'
          ? { edge: '#201f19', dark: '#5e5b4c', base: '#7e7a68', lit: '#9c9782' }
        : kind === 'trail'
          ? { edge: '#1c1710', dark: '#3a3122', base: '#564830', lit: '#74603e' }
          : { edge: '#1d1710', dark: '#3e3322', base: '#5a4a32', lit: '#786342' };
  const r = rng(seed * 53 + 17);
  const trace = (c: C2D) => traceSmooth(c, pts, false, 0.5);
  g.save();
  g.lineCap = 'round';
  g.lineJoin = 'round';
  // soft edge + body (broken, mottled look)
  g.strokeStyle = cols.edge;
  g.globalAlpha = 0.44;
  g.lineWidth = width + 30;
  g.beginPath();
  trace(g);
  g.stroke();
  g.globalAlpha = 0.9;
  g.strokeStyle = cols.dark;
  g.lineWidth = width + 10;
  g.beginPath();
  trace(g);
  g.stroke();
  g.globalAlpha = 1;
  g.strokeStyle = cols.base;
  g.lineWidth = width;
  g.beginPath();
  trace(g);
  g.stroke();
  // irregular lighter/darker patches to kill the flat ribbon look
  const pre = alongPts(pts, 52);
  for (let i = 0; i < pre.length; i += 1) {
    const sp = pre[i];
    const side = (r() * 2 - 1) * width * 0.36;
    softEllipse(g, sp.x + Math.cos(sp.ang + 1.57) * side, sp.y + Math.sin(sp.ang + 1.57) * side, 26 + r() * 40, 12 + r() * 16, i % 3 === 0 ? cols.lit : cols.dark, 0.3);
  }
  g.globalAlpha = 0.32;
  g.strokeStyle = cols.lit;
  g.lineWidth = width * 0.44;
  g.beginPath();
  trace(g);
  g.stroke();
  g.restore();

  // surface texture: mud patches, ruts, puddles, debris, prints
  const samples = alongPts(pts, 86);
  g.save();
  for (let i = 0; i < samples.length; i += 1) {
    const s = samples[i];
    const n = Math.sin(s.ang) * 0 + 1;
    void n;
    // irregular patches along the path
    if (i % 2 === 0) {
      softEllipse(g, s.x + (r() * 2 - 1) * width * 0.32, s.y + (r() * 2 - 1) * width * 0.32, 26 + r() * 44, 14 + r() * 22, i % 4 === 0 ? cols.lit : cols.edge, 0.34);
    }
    // wheel ruts on roads
    if (road || kind === 'asphalt') {
      // traced later as offset lines
    }
    // small stones / debris
    if (r() > 0.55) {
      const px = s.x + Math.cos(s.ang + 1.57) * (r() * 2 - 1) * width * 0.38;
      const py = s.y + Math.sin(s.ang + 1.57) * (r() * 2 - 1) * width * 0.38;
      const pr = 3 + r() * 6;
      fillPath(g, (c) => traceBlob(c, px, py, pr, pr * 0.66, px, 0.18, 7), r() > 0.5 ? '#8a826e' : '#4e4a3c');
      softEllipse(g, px - pr * 0.3, py - pr * 0.3, pr * 0.5, pr * 0.3, '#d9d2b8', 0.4);
    }
  }
  // puddles on the path
  for (let i = 0; i < puddles; i += 1) {
    const s = samples[Math.floor(r() * samples.length)] ?? { x: pts[0][0], y: pts[0][1], ang: 0 };
    const rx = 18 + r() * 34;
    gPuddle(g, s.x + (r() * 2 - 1) * width * 0.26, s.y + (r() * 2 - 1) * width * 0.26, rx, rx * 0.44, seed + 40 + i, kind === 'asphalt' ? '#1e2a2c' : '#26383a', kind === 'asphalt' ? 0.75 : 0.8);
  }
  g.restore();
  // ruts for roads
  if (road) {
    for (const off of [-width * 0.26, width * 0.26]) {
      const op = offsetPts(pts, off);
      g.save();
      g.lineCap = 'round';
      g.strokeStyle = 'rgba(14,12,9,0.5)';
      g.lineWidth = 12;
      g.beginPath();
      traceSmooth(g, op, false, 0.5);
      g.stroke();
      g.strokeStyle = 'rgba(160,140,100,0.18)';
      g.lineWidth = 4;
      g.beginPath();
      traceSmooth(g, op.map(([x, y]) => [x - 4, y - 4] as Pt), false, 0.5);
      g.stroke();
      g.restore();
    }
  }
  // lane markings for asphalt
  if (lane) {
    g.save();
    g.strokeStyle = 'rgba(224,200,120,0.62)';
    g.lineWidth = 7;
    g.setLineDash([34, 46]);
    g.lineCap = 'butt';
    g.beginPath();
    traceSmooth(g, pts, false, 0.5);
    g.stroke();
    g.restore();
  }
  // footprints along the path
  if (prints !== 'none') {
    gPrints(g, pts, Math.min(26, Math.max(6, Math.round(pts.length * 3.2))), seed + 90, prints, 0.44);
  }
}

/** Deep wet puddle with sky/oil-light reflections. */
function gPuddle(g: C2D, x: number, y: number, rx: number, ry: number, seed: number, tint = '#26383a', alpha = 0.84): void {
  const r = rng(seed * 37 + 5);
  softEllipse(g, x, y, rx * 1.24, ry * 1.5, '#14120e', 0.54);
  fillPath(g, (c) => traceBlob(c, x, y, rx, ry, seed, 0.16, 14), rgba(tint, alpha));
  fillPath(g, (c) => traceBlob(c, x - rx * 0.12, y - ry * 0.14, rx * 0.7, ry * 0.6, seed + 1, 0.14, 12), 'rgba(150,180,182,0.26)');
  softEllipse(g, x - rx * 0.26, y - ry * 0.22, rx * 0.46, ry * 0.34, '#d9e6e2', 0.3);
  softEllipse(g, x + rx * 0.32, y + ry * 0.24, rx * 0.3, ry * 0.26, '#ffb054', 0.16);
  g.strokeStyle = 'rgba(226,240,236,0.4)';
  g.lineWidth = 1.8;
  g.beginPath();
  g.ellipse(x - rx * 0.14, y - ry * 0.08, rx * 0.62, ry * 0.44, 0.08, 0.3, 2.5);
  g.stroke();
  for (let i = 0; i < 4; i += 1) {
    g.fillStyle = `rgba(240,250,246,${0.3 + r() * 0.3})`;
    g.beginPath();
    g.ellipse(x + (r() * 2 - 1) * rx * 0.6, y + (r() * 2 - 1) * ry * 0.5, 2 + r() * 3, 1.4 + r() * 2, r() * 3, 0, Math.PI * 2);
    g.fill();
  }
}

/** Churned muddy trail / stampede path with claw & tread marks. */
function gTrample(g: C2D, pts: Pt[], width: number, seed: number, opts: { claws?: boolean; tint?: string } = {}): void {
  const { claws = true, tint = '#3a3222' } = opts;
  const r = rng(seed * 43 + 9);
  const trace = (c: C2D) => traceSmooth(c, pts, false, 0.5);
  g.save();
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.strokeStyle = 'rgba(14,12,8,0.55)';
  g.lineWidth = width + 42;
  g.beginPath();
  trace(g);
  g.stroke();
  g.strokeStyle = '#2a2418';
  g.lineWidth = width + 16;
  g.beginPath();
  trace(g);
  g.stroke();
  g.strokeStyle = tint;
  g.lineWidth = width;
  g.beginPath();
  trace(g);
  g.stroke();
  g.strokeStyle = '#5a4c32';
  g.globalAlpha = 0.5;
  g.lineWidth = width * 0.46;
  g.beginPath();
  trace(g);
  g.stroke();
  g.restore();
  // churn ridges & splashes
  const samples = alongPts(pts, 46);
  g.save();
  for (let i = 0; i < samples.length; i += 1) {
    const s = samples[i];
    const side = (r() * 2 - 1) * width * 0.44;
    const px = s.x + Math.cos(s.ang + 1.57) * side;
    const py = s.y + Math.sin(s.ang + 1.57) * side;
    // mud ridge
    g.strokeStyle = i % 2 ? 'rgba(120,98,60,0.5)' : 'rgba(20,16,10,0.6)';
    g.lineWidth = 10 + r() * 12;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(px - Math.cos(s.ang) * 18, py - Math.sin(s.ang) * 18);
    g.quadraticCurveTo(px + (r() - 0.5) * 16, py - 14 - r() * 8, px + Math.cos(s.ang) * 18, py + Math.sin(s.ang) * 18);
    g.stroke();
    if (i % 3 === 0) {
      gPuddle(g, px + (r() - 0.5) * width * 0.5, py + (r() - 0.5) * width * 0.5, 16 + r() * 22, 7 + r() * 8, seed + i, '#2a2a1e', 0.7);
    }
  }
  g.restore();
  if (claws) gPrints(g, pts, Math.min(20, Math.max(5, Math.round(pts.length * 4))), seed + 77, 'trex', 0.58);
}

/** Footprint trails: boot / raptor / trex / hoof. */
function gPrints(g: C2D, pts: Pt[], count: number, seed: number, kind: 'boot' | 'raptor' | 'trex' | 'hoof', alpha = 0.5): void {
  const r = rng(seed * 61 + 3);
  const samples = alongPts(pts, 74);
  g.save();
  for (let i = 0; i < count; i += 1) {
    const s = samples[Math.floor(r() * samples.length)] ?? { x: pts[0][0], y: pts[0][1], ang: 0 };
    const side = i % 2 === 0 ? 1 : -1;
    const off = kind === 'trex' ? 34 : kind === 'raptor' ? 16 : 12;
    const x = s.x + Math.cos(s.ang + 1.57) * side * off + (r() - 0.5) * 22;
    const y = s.y + Math.sin(s.ang + 1.57) * side * off + (r() - 0.5) * 22;
    const ang = s.ang + (r() - 0.5) * 0.4 + (side > 0 ? 0.12 : -0.12);
    g.save();
    g.translate(x, y);
    g.rotate(ang);
    g.globalAlpha = alpha;
    if (kind === 'boot') {
      fillPath(g, (c) => traceBlob(c, 0, 0, 13, 6.4, x, 0.14, 9), '#18150f');
      fillPath(g, (c) => traceBlob(c, 0, 0, 10, 4.6, x + 1, 0.14, 9), '#2e2a1e');
      softEllipse(g, 0, -1.6, 7, 2.4, '#7a6e54', 0.42);
    } else if (kind === 'raptor') {
      // three forward toes + rear pad
      for (const a of [-0.52, 0, 0.52] as const) {
        g.save();
        g.rotate(a);
        fillPath(g, (c) => traceSmooth(c, [[4, -4.6], [26, -2.2], [32, 0], [26, 2.2], [4, 4.6]], true, 0.4), '#17140f');
        fillPath(g, (c) => traceSmooth(c, [[7, -2.8], [24, -1.2], [27, 0], [24, 1.2], [7, 2.8]], true, 0.4), '#2e2a1e');
        g.restore();
      }
      fillPath(g, (c) => traceBlob(c, -6, 0, 9, 7, x, 0.14, 9), '#17140f');
      softEllipse(g, 12, -1.6, 12, 2, '#7a6e54', 0.34);
    } else if (kind === 'trex') {
      // huge three-toed print
      for (const a of [-0.56, 0, 0.56] as const) {
        g.save();
        g.rotate(a);
        fillPath(g, (c) => traceSmooth(c, [[10, -11], [56, -5.6], [70, 0], [56, 5.6], [10, 11]], true, 0.4), '#14120d');
        fillPath(g, (c) => traceSmooth(c, [[16, -7], [52, -3.2], [60, 0], [52, 3.2], [16, 7]], true, 0.4), '#2b261a');
        g.restore();
      }
      fillPath(g, (c) => traceBlob(c, -14, 0, 22, 16, x, 0.14, 10), '#14120d');
      softEllipse(g, 26, -3, 24, 4, '#8a7c5a', 0.3);
    } else {
      // hoof: two crescents
      for (const dx of [-7, 7] as const) {
        fillPath(g, (c) => traceBlob(c, dx, 0, 6, 9, x + dx, 0.14, 8), '#18150f');
        fillPath(g, (c) => traceBlob(c, dx, 0, 4, 6.6, x + dx + 1, 0.14, 8), '#2e2a1e');
      }
      softEllipse(g, 0, -5, 12, 2.6, '#7a6e54', 0.32);
    }
    g.restore();
  }
  g.restore();
}

/** Tyre tracks along a route (two parallel ruts with tread marks). */
function gTires(g: C2D, pts: Pt[], gauge: number, seed: number, alpha = 0.62): void {
  const r = rng(seed * 47 + 3);
  g.save();
  for (const off of [-gauge / 2, gauge / 2]) {
    const op = offsetPts(pts, off);
    g.lineCap = 'round';
    g.lineJoin = 'round';
    g.strokeStyle = `rgba(12,11,8,${alpha})`;
    g.lineWidth = 18;
    g.beginPath();
    traceSmooth(g, op, false, 0.5);
    g.stroke();
    g.strokeStyle = `rgba(92,82,60,${alpha * 0.5})`;
    g.lineWidth = 7;
    g.beginPath();
    traceSmooth(g, op.map(([x, y]) => [x - 3, y - 3] as Pt), false, 0.5);
    g.stroke();
  }
  // tread blocks
  const samples = alongPts(pts, 26);
  for (let i = 0; i < samples.length; i += 1) {
    const s = samples[i];
    for (const off of [-gauge / 2, gauge / 2]) {
      const px = s.x + Math.cos(s.ang + 1.57) * off;
      const py = s.y + Math.sin(s.ang + 1.57) * off;
      g.save();
      g.translate(px, py);
      g.rotate(s.ang);
      g.fillStyle = `rgba(16,14,10,${alpha * 0.8})`;
      g.fillRect(-4, -8, 8 + r() * 4, 16);
      g.fillStyle = `rgba(140,124,90,${alpha * 0.28})`;
      g.fillRect(-4, 8, 8, 2.4);
      g.restore();
    }
  }
  g.restore();
}

/** Concrete / gravel / asphalt / timber pad. */
function gPad(g: C2D, rc: GRect, kind: 'concrete' | 'gravel' | 'asphalt' | 'dirt' | 'timber' | 'stone', seed: number, opts: { round?: number; alpha?: number; edge?: boolean } = {}): void {
  const { round = 26, alpha = 1, edge = true } = opts;
  const r = rng(seed * 39 + 13);
  const x = rc.x;
  const y = rc.y;
  const w = rc.w;
  const h = rc.h;
  const trace = (c: C2D) => traceRound(c, x, y, w, h, round);
  const cols: Record<string, { a: string; b: string; c: string; edge: string }> = {
    concrete: { a: '#7d857d', b: '#646d66', c: '#454e49', edge: '#141a18' },
    gravel: { a: '#7a7566', b: '#615c4f', c: '#403c33', edge: '#1e1b15' },
    asphalt: { a: '#454d4b', b: '#343b3a', c: '#222827', edge: '#0c1010' },
    dirt: { a: '#74624a', b: '#5c4c36', c: '#3a301e', edge: '#1c1710' },
    timber: { a: '#7a5e3a', b: '#5a4228', c: '#332415', edge: '#120d08' },
    stone: { a: '#8a8a7c', b: '#6e6e62', c: '#4a4c42', edge: '#191b17' },
  };
  const cl = cols[kind];
  g.save();
  if (edge) {
    // soft dark rim & south shadow
    fillPath(g, (c) => traceRound(c, x - 14, y - 12, w + 28, h + 30, round + 8), 'rgba(12,14,11,0.46)');
  }
  fillPath(g, trace, lin(g, x, y, x + w * 0.6, y + h, [[0, cl.a], [0.45, cl.b], [1, cl.c]]));
  clipTo(g, trace, (c) => {
    noiseOver(c, x - 10, y - 10, w + 20, h + 20, { seed: seed + 3, alpha: 0.44, scale: kind === 'asphalt' || kind === 'concrete' ? 2.2 : 1.8, cells: 4 });
    noiseOver(c, x - 10, y - 10, w + 20, h + 20, { seed: seed + 4, alpha: 0.28, scale: 0.8, cells: 5 });
    // light from top-left, damp at bottom-right
    softEllipse(c, x + w * 0.34, y + h * 0.3, w * 0.42, h * 0.36, '#fff6dc', 0.16);
    softEllipse(c, x + w * 0.74, y + h * 0.76, w * 0.4, h * 0.36, '#141a16', 0.34);
    if (kind === 'concrete' || kind === 'stone' || kind === 'timber') {
      // joints
      const step = kind === 'timber' ? 26 : kind === 'stone' ? 72 : 96;
      c.strokeStyle = 'rgba(10,13,11,0.55)';
      c.lineWidth = kind === 'timber' ? 3 : 2.4;
      if (kind === 'timber') {
        for (let yy = y + 18; yy < y + h; yy += step) {
          c.beginPath();
          c.moveTo(x, yy);
          c.lineTo(x + w, yy + (r() - 0.5) * 4);
          c.stroke();
          c.strokeStyle = 'rgba(240,216,170,0.16)';
          c.lineWidth = 1.6;
          c.beginPath();
          c.moveTo(x, yy + 3);
          c.lineTo(x + w, yy + 3);
          c.stroke();
          c.strokeStyle = 'rgba(10,13,11,0.55)';
          c.lineWidth = 3;
        }
      } else {
        for (let xx = x + step; xx < x + w; xx += step) {
          c.beginPath();
          c.moveTo(xx, y);
          c.lineTo(xx + (r() - 0.5) * 6, y + h);
          c.stroke();
        }
        for (let yy = y + step; yy < y + h; yy += step) {
          c.beginPath();
          c.moveTo(x, yy);
          c.lineTo(x + w, yy + (r() - 0.5) * 6);
          c.stroke();
        }
      }
    }
    if (kind === 'asphalt' || kind === 'concrete') {
      // cracks
      for (let i = 0; i < 6; i += 1) {
        let px = x + r() * w;
        let py = y + r() * h;
        c.strokeStyle = 'rgba(8,11,10,0.6)';
        c.lineWidth = 2 + r() * 2;
        c.beginPath();
        c.moveTo(px, py);
        for (let k = 0; k < 4; k += 1) {
          px += (r() - 0.5) * 70;
          py += 20 + r() * 36;
          c.lineTo(px, py);
        }
        c.stroke();
      }
    }
    if (kind !== 'timber') {
      // oil / damp stains
      for (let i = 0; i < 5; i += 1) {
        const px = x + r() * w;
        const py = y + r() * h;
        softEllipse(c, px, py, 26 + r() * 50, 14 + r() * 24, i % 2 ? '#12130f' : '#2c2a20', 0.36);
        softEllipse(c, px - 8, py - 4, 12 + r() * 16, 5 + r() * 8, '#5a6e70', 0.22);
      }
    }
  });
  // edge highlight / shadow lines
  g.strokeStyle = 'rgba(12,15,12,0.8)';
  g.lineWidth = 3.4;
  g.beginPath();
  trace(g);
  g.stroke();
  if (edge) {
    g.strokeStyle = 'rgba(240,236,214,0.2)';
    g.lineWidth = 2;
    g.beginPath();
    traceSmooth(g, [[x + round * 0.5, y + 2], [x + w * 0.5, y + 1], [x + w - round * 0.5, y + 2]], false, 0.5);
    g.stroke();
  }
  g.restore();
  void alpha;
}

/** Timber pier / porch deck planking. */
function gDeck(g: C2D, rc: GRect, seed: number, opts: { vertical?: boolean; color?: 'warm' | 'wet'; shadow?: boolean } = {}): void {
  const { vertical = false, color = 'wet', shadow = true } = opts;
  const r = rng(seed * 23 + 7);
  const x = rc.x;
  const y = rc.y;
  const w = rc.w;
  const h = rc.h;
  g.save();
  if (shadow) fillPath(g, (c) => traceRound(c, x - 16, y + 6, w + 32, h + 26, 14), 'rgba(8,10,8,0.58)');
  fillPath(g, (c) => traceRound(c, x, y, w, h, 10), lin(g, 0, y, 0, y + h, color === 'warm'
    ? [[0, '#a07a48'], [0.35, '#7a5a34'], [0.72, '#4a3420'], [1, '#241810']]
    : [[0, '#7a6240'], [0.3, '#56422a'], [0.7, '#332617'], [1, '#16100a']]));
  clipTo(g, (c) => traceRound(c, x, y, w, h, 10), (c) => {
    const step = 30;
    if (vertical) {
      for (let xx = x + step; xx < x + w; xx += step) {
        c.fillStyle = 'rgba(8,6,4,0.7)';
        c.fillRect(xx - 2, y, 4, h);
        c.fillStyle = 'rgba(242,214,166,0.16)';
        c.fillRect(xx + 2, y, 2, h);
        c.fillStyle = 'rgba(10,8,5,0.34)';
        c.fillRect(xx + 8, y, 3, h);
      }
    } else {
      for (let yy = y + step; yy < y + h; yy += step) {
        c.fillStyle = 'rgba(8,6,4,0.72)';
        c.fillRect(x, yy - 2, w, 4);
        c.fillStyle = 'rgba(242,214,166,0.16)';
        c.fillRect(x, yy + 2, w, 2);
        c.fillStyle = 'rgba(10,8,5,0.34)';
        c.fillRect(x, yy + 7, w, 3);
        // plank end joints & nails
        for (let k = 0; k < 5; k += 1) {
          const nx = x + r() * w;
          c.fillStyle = 'rgba(8,6,4,0.66)';
          c.fillRect(nx, yy - 2, 3, step);
          c.fillStyle = 'rgba(180,170,140,0.5)';
          c.beginPath();
          c.arc(nx + 12 + r() * 10, yy + 10, 2.4, 0, Math.PI * 2);
          c.fill();
        }
      }
    }
    noiseOver(c, x - 6, y - 6, w + 12, h + 12, { seed: seed + 3, alpha: 0.42, scale: 1.5, cells: 5 });
    // wet sheen & moss at edges
    softEllipse(c, x + w * 0.3, y + h * 0.24, w * 0.36, h * 0.2, '#e6f0e6', 0.2);
    softEllipse(c, x + w * 0.6, y + h * 0.8, w * 0.5, h * 0.3, '#0c1410', 0.36);
    for (let i = 0; i < 5; i += 1) softEllipse(c, x + r() * w, y + h - r() * 16, 20 + r() * 24, 6 + r() * 6, C.moss, 0.34);
  });
  g.strokeStyle = 'rgba(8,6,4,0.94)';
  g.lineWidth = 4;
  g.beginPath();
  traceRound(g, x, y, w, h, 10);
  g.stroke();
  g.restore();
}

/** Winding forest stream with wet banks, riffles and stones. */
function gStream(g: C2D, pts: Pt[], width: number, seed: number): void {
  const r = rng(seed * 19 + 3);
  const trace = (c: C2D) => traceSmooth(c, pts, false, 0.5);
  g.save();
  g.lineCap = 'round';
  g.lineJoin = 'round';
  // wide wet mud / gravel banks
  g.strokeStyle = 'rgba(18,16,11,0.66)';
  g.lineWidth = width + 130;
  g.beginPath();
  trace(g);
  g.stroke();
  g.strokeStyle = '#3a3424';
  g.lineWidth = width + 86;
  g.beginPath();
  trace(g);
  g.stroke();
  g.strokeStyle = '#5a4e36';
  g.globalAlpha = 0.8;
  g.lineWidth = width + 46;
  g.beginPath();
  trace(g);
  g.stroke();
  // water
  g.globalAlpha = 1;
  g.strokeStyle = '#122628';
  g.lineWidth = width + 10;
  g.beginPath();
  trace(g);
  g.stroke();
  g.strokeStyle = '#1e3e40';
  g.lineWidth = width;
  g.beginPath();
  trace(g);
  g.stroke();
  g.strokeStyle = '#2c5658';
  g.globalAlpha = 0.78;
  g.lineWidth = width * 0.52;
  g.beginPath();
  trace(g);
  g.stroke();
  g.strokeStyle = '#4a7c7c';
  g.globalAlpha = 0.36;
  g.lineWidth = width * 0.2;
  g.beginPath();
  trace(g);
  g.stroke();
  g.restore();

  // details along the stream
  const samples = alongPts(pts, 60);
  g.save();
  for (let i = 0; i < samples.length; i += 1) {
    const s = samples[i];
    const nx = Math.cos(s.ang + 1.57);
    const ny = Math.sin(s.ang + 1.57);
    // ripples / foam streaks on the water
    if (i % 2 === 0) {
      g.strokeStyle = `rgba(214,236,232,${0.24 + r() * 0.28})`;
      g.lineWidth = 2.6 + r() * 2;
      g.lineCap = 'round';
      const wd = width * (0.14 + r() * 0.26);
      g.beginPath();
      g.moveTo(s.x + nx * (r() * 2 - 1) * wd - Math.cos(s.ang) * 16, s.y + ny * (r() * 2 - 1) * wd - Math.sin(s.ang) * 16);
      g.quadraticCurveTo(s.x + (r() - 0.5) * 20, s.y + (r() - 0.5) * 20, s.x + Math.cos(s.ang) * 22, s.y + Math.sin(s.ang) * 22);
      g.stroke();
    }
    // stones & riffles
    if (i % 3 === 0) {
      const side = (r() > 0.5 ? 1 : -1) * (width * (0.34 + r() * 0.22));
      const px = s.x + nx * side;
      const py = s.y + ny * side;
      const pr = 8 + r() * 14;
      fillPath(g, (c) => traceBlob(c, px, py, pr, pr * 0.66, px, 0.2, 9), lin(g, px - pr, py - pr, px + pr, py + pr, [[0, '#9a9a8a'], [0.5, '#5c5e54'], [1, '#22241f']]));
      softEllipse(g, px - pr * 0.3, py - pr * 0.3, pr * 0.5, pr * 0.3, '#e6e8d6', 0.42);
      softEllipse(g, px + 2, py + pr * 0.76, pr * 1.1, pr * 0.4, '#c8e0dc', 0.34);
    }
    // bank reeds & wet rocks
    if (i % 2 === 1) {
      const side = (r() > 0.5 ? 1 : -1) * (width * 0.62 + 14);
      grassBlades(g, s.x + nx * side, s.y + ny * side, 30, 8, 40 + r() * 26, seed + i, [C.leafDark, C.leafMid, C.leaf, C.leafLit], { lw: 4, alpha: 0.9 });
    }
  }
  // a few foam patches at bends & around the dilo nest bank
  for (const [fx, fy] of [[1900, 2420], [2620, 2440], [2920, 2400]] as const) {
    for (let k = 0; k < 7; k += 1) softEllipse(g, fx + (r() - 0.5) * 80, fy + (r() - 0.5) * 40, 10 + r() * 16, 4 + r() * 5, '#d9ece8', 0.36);
  }
  g.restore();
}

/** Simple grass / meadow wash with tufts and flowers. */
function gMeadow(g: C2D, rc: GRect, seed: number, opts: { tone?: 'lush' | 'dry' | 'grazed'; tufts?: number } = {}): void {
  const { tone = 'lush', tufts = 0 } = opts;
  const r = rng(seed * 31 + 7);
  const { x, y, w, h } = rc;
  const traces = rectBlobPts(rc, seed, 26, 44, 4);
  g.save();
  fillPath(g, (c) => traceSmooth(c, traces, true, 0.45), tone === 'dry' ? 'rgba(84,82,48,0.9)' : tone === 'grazed' ? 'rgba(72,80,46,0.9)' : 'rgba(56,76,42,0.9)');
  clipTo(g, (c) => traceSmooth(c, traces, true, 0.45), (c) => {
    noiseOver(c, x - 30, y - 30, w + 60, h + 60, { seed: seed + 3, alpha: 0.44, scale: 2.6, cells: 4 });
    noiseOver(c, x - 30, y - 30, w + 60, h + 60, { seed: seed + 4, alpha: 0.3, scale: 0.9, cells: 5 });
    for (let i = 0; i < 14; i += 1) {
      softEllipse(c, x + r() * w, y + r() * h, 40 + r() * 80, 22 + r() * 36, i % 3 === 0 ? '#7a8a4a' : i % 3 === 1 ? '#3d5a2c' : '#5c6e3a', 0.34);
    }
    // grazed / worn patches
    for (let i = 0; i < 6; i += 1) softEllipse(c, x + r() * w, y + r() * h, 34 + r() * 60, 18 + r() * 28, '#6a5c3a', 0.42);
    const tcount = tufts || Math.round((w * h) / 16000);
    for (let i = 0; i < tcount; i += 1) {
      const gx = x + r() * w;
      const gy = y + r() * h;
      grassBlades(c, gx, gy, 26, 7, 26 + r() * 24, seed + i, tone === 'dry' ? ['#7a7444', '#8a8450', '#a89a5c', '#6a6a3e'] : [C.leafDark, C.leafMid, C.leaf, C.leafLit], { lw: 4.4, alpha: 0.86 });
      if (i % 5 === 0) {
        for (let k = 0; k < 3; k += 1) {
          fillPath(c, (p) => traceEllipse(p, gx + (r() - 0.5) * 16, gy - 6 + (r() - 0.5) * 10, 4, 3), i % 2 ? '#e8d27a' : '#e8e2c8');
        }
      }
    }
    // ferns at edges
    for (let i = 0; i < 8; i += 1) {
      const a = r() * Math.PI * 2;
      for (let k = 0; k < 4; k += 1) leaf(c, x + w * 0.5 + Math.cos(a) * w * 0.46, y + h * 0.5 + Math.sin(a) * h * 0.44, 30 + r() * 16, 10, -2.4 + k * 0.36, 5, TONES_FERN[2 + (k % 2)], { alpha: 0.85, vein: false });
    }
  });
  g.restore();
}

/** Boulders / rocks painted into the ground under rock obstacles. */
function gRockPatch(g: C2D, rc: GRect, seed: number): void {
  const r = rng(seed * 29 + 5);
  const cx = rc.x + rc.w / 2;
  const cy = rc.y + rc.h / 2;
  softEllipse(g, cx + 10, cy + rc.h * 0.42, rc.w * 0.8, rc.h * 0.44, '#14140f', 0.62);
  softEllipse(g, cx, cy, rc.w * 0.72, rc.h * 0.6, '#3a4036', 0.66);
  for (let i = 0; i < 3; i += 1) {
    const px = cx + (r() - 0.5) * rc.w * 0.5;
    const py = cy + (r() - 0.5) * rc.h * 0.3;
    const pr = 14 + r() * 16;
    fillPath(g, (c) => traceBlob(c, px, py, pr, pr * 0.68, px + i, 0.2, 9), lin(g, px - pr, py - pr, px + pr, py + pr, [[0, '#a3ada2'], [0.42, '#67746a'], [0.78, '#343d39'], [1, '#131a18']]));
    softEllipse(g, px - pr * 0.3, py - pr * 0.34, pr * 0.46, pr * 0.26, '#e6ead8', 0.42);
    softEllipse(g, px + pr * 0.1, py + pr * 0.2, pr * 0.7, pr * 0.36, C.moss, 0.42);
  }
  grassBlades(g, cx - rc.w * 0.36, cy + rc.h * 0.44, 26, 7, 26, seed + 5, [C.leafDark, C.leafMid, C.leaf], { lw: 4 });
}

/** Scatter fallen leaves / twigs. */
function gLitter(g: C2D, rc: GRect, count: number, seed: number, colors: string[] = ['#6a5a34', '#4a3e24', '#8a7444', '#3d3a22', '#7a4a2c']): void {
  const r = rng(seed * 41 + 11);
  g.save();
  for (let i = 0; i < count; i += 1) {
    const x = rc.x + r() * rc.w;
    const y = rc.y + r() * rc.h;
    const len = 7 + r() * 11;
    leaf(g, x, y, len, len * 0.4, r() * Math.PI * 2, (r() - 0.5) * 4, { base: darken(colors[i % colors.length], 0.3), mid: colors[i % colors.length], lit: lighten(colors[i % colors.length], 0.26), hi: lighten(colors[i % colors.length], 0.44) }, { alpha: 0.8, vein: false });
  }
  g.restore();
}

/** Patchy wet grass tufts + ferns on open ground edges. */
function gTufts(g: C2D, rc: GRect, count: number, seed: number, ferns = 0): void {
  const r = rng(seed * 37 + 13);
  for (let i = 0; i < count; i += 1) {
    const x = rc.x + r() * rc.w;
    const y = rc.y + r() * rc.h;
    grassBlades(g, x, y, 24, 6, 24 + r() * 20, seed + i, [C.leafDark, C.leafMid, C.leaf, C.leafLit], { lw: 4, alpha: 0.88 });
  }
  for (let i = 0; i < ferns; i += 1) {
    const x = rc.x + r() * rc.w;
    const y = rc.y + r() * rc.h;
    for (let k = 0; k < 5; k += 1) leaf(g, x, y, 28 + r() * 20, 9, -2.6 + k * 0.4 + (r() - 0.5) * 0.3, 5, TONES_FERN[1 + (k % 2)], { alpha: 0.9 });
  }
}

/** Faint lamplight / firelight stain baked into the ground (very subtle; renderer adds lights). */
function gWarmStain(g: C2D, x: number, y: number, rx: number, ry: number, color: string = C.sodium, alpha = 0.16): void {
  softEllipse(g, x, y, rx, ry, color, alpha);
}

/** Final photographic finish for a full-map ground (identity transform, pixel space). */
function gFinish(g: C2D, pxW: number, pxH: number, seed: number): void {
  g.save();
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalAlpha = 0.09;
  g.fillStyle = patternOf(g, grainTile(seed, 160), 1);
  g.fillRect(0, 0, pxW, pxH);
  // subtle cinematic grade: cool rim, warm centre
  g.globalAlpha = 0.12;
  g.fillStyle = lin(g, 0, 0, pxW, pxH, [[0, 'rgba(14,44,48,0.9)'], [0.46, 'rgba(0,0,0,0)'], [1, 'rgba(74,44,18,0.8)']]);
  g.fillRect(0, 0, pxW, pxH);
  g.restore();
}

/* ------------------------------- Ch1 ground ------------------------------- */

function groundCh1(): ArtCanvas {
  const W = 5000;
  const H = 2800;
  const [cv, g] = makeCanvas(2500, 1400);
  g.save();
  g.scale(0.5, 0.5);
  const A: Record<string, { x: number; y: number }> = MAPS.ch1.anchors ?? {};
  const S = (k: string): Pt => [A[k]?.x ?? 0, A[k]?.y ?? 0];

  // ---- 1. rainforest floor base ----
  g.fillStyle = lin(g, 0, 0, 0, H, [[0, '#1a271b'], [0.32, '#1f2d1c'], [0.66, '#242a19'], [1, '#171f14']]);
  g.fillRect(0, 0, W, H);
  noiseOver(g, 0, 0, W, H, { seed: 301, alpha: 0.52, scale: 9, cells: 3 });
  noiseOver(g, 0, 0, W, H, { seed: 302, alpha: 0.34, scale: 3.4, cells: 4 });
  for (let i = 0; i < 32; i += 1) {
    const r = rng(310 + i);
    softEllipse(g, r() * W, r() * H, 200 + r() * 380, 120 + r() * 240, i % 3 === 0 ? '#2e3a22' : i % 3 === 1 ? '#2a2418' : '#182a1c', 0.42);
  }
  gLitter(g, { x: 0, y: 0, w: W, h: H }, 700, 315, ['#5a4a2c', '#3d3520', '#6d5a32', '#2e3a20', '#4a3a22']);

  // ---- 2. non-walkable forest blocks ----
  gForestMass(g, forestRects('ch1'), 1400, { dark: 0.94 });

  // ---- 3. meadows (open, walkable) ----
  gMeadow(g, { x: 1340, y: 1880, w: 840, h: 400 }, 1501, { tone: 'lush', tufts: 34 });
  gMeadow(g, { x: 880, y: 1580, w: 330, h: 400 }, 1502, { tone: 'grazed', tufts: 10 });
  gMeadow(g, { x: 3230, y: 1430, w: 500, h: 330 }, 1503, { tone: 'grazed', tufts: 10 });

  // ---- 4. T-Rex paddock interior: churned earth, wallow, trampled grass ----
  {
    const padPts = rectBlobPts({ x: 1568, y: 248, w: 1544, h: 802 }, 1510, 26, 44, 5);
    const tracePad = (c: C2D) => traceSmooth(c, padPts, true, 0.45);
    fillPath(g, tracePad, lin(g, 1568, 248, 3112, 1050, [[0, '#3d452c'], [0.38, '#3a3a25'], [0.7, '#322d1c'], [1, '#282416']]));
    clipTo(g, tracePad, (c) => {
      noiseOver(c, 1540, 240, 1600, 830, { seed: 1511, alpha: 0.46, scale: 3.4, cells: 4 });
      noiseOver(c, 1540, 240, 1600, 830, { seed: 1512, alpha: 0.34, scale: 1.2, cells: 5 });
      // flattened grass & mud swathes
      for (let i = 0; i < 26; i += 1) {
        const r = rng(1520 + i);
        const x = 1600 + r() * 1480;
        const y = 290 + r() * 720;
        softEllipse(c, x, y, 50 + r() * 110, 26 + r() * 50, i % 3 === 0 ? '#4c5632' : i % 3 === 1 ? '#2e2a1a' : '#3e3e24', 0.48);
      }
      for (let i = 0; i < 22; i += 1) {
        const r = rng(1560 + i);
        const x = 1600 + r() * 1460;
        const y = 300 + r() * 700;
        grassBlades(c, x, y, 36, 9, 34 + r() * 24, 1570 + i, ['#5c6a3a', '#6f7a42', '#4a5630', '#8a8a50'], { lw: 4.4, alpha: 0.82 });
      }
      // mud wallow at ~ (2200, 620)
      softEllipse(c, 2200, 632, 230, 132, '#2a2418', 0.66);
      gPuddle(c, 2204, 622, 166, 88, 1531, '#2c3a32', 0.86);
      gPuddle(c, 2110, 660, 70, 38, 1532, '#26342e', 0.72);
      grassBlades(c, 1960, 690, 40, 10, 42, 1533, ['#6f7a42', '#8a8a50', '#4a5630'], { lw: 4.6, alpha: 0.86 });
      grassBlades(c, 2420, 560, 38, 10, 38, 1534, ['#6f7a42', '#8a8a50', '#4a5630'], { lw: 4.6, alpha: 0.86 });
      // T-Rex lair: trampled circle, bones & drag marks
      softEllipse(c, 2860, 900, 150, 96, '#2a2416', 0.7);
      softEllipse(c, 2850, 892, 96, 58, '#3d3522', 0.66);
      for (let i = 0; i < 5; i += 1) {
        const r = rng(1540 + i);
        const bx = 2810 + r() * 110;
        const by = 870 + r() * 68;
        g.save();
        g.translate(bx, by);
        g.rotate(r() * 3);
        fillPath(g, (c) => traceRound(c, -16, -4, 32, 8, 4), lin(g, 0, -4, 0, 4, [[0, '#efe8d0'], [0.5, '#b8ac8c'], [1, '#5c5440']]));
        strokeTrace(g, (c) => traceRound(c, -16, -4, 32, 8, 4), 'rgba(10,8,6,0.72)', 2.4, 1);
        g.restore();
      }
      // drag marks toward the broken south gap
      gTrample(g, [[2880, 920], [2900, 1010], [2900, 1060]], 86, 1545, { claws: true });
      // dotted puddles & wallow scuffs
      for (let i = 0; i < 8; i += 1) {
        const r = rng(1550 + i);
        gPuddle(g, 1700 + r() * 1360, 380 + r() * 600, 22 + r() * 34, 10 + r() * 14, 1555 + i, '#2a3a34', 0.6);
      }
    });
  }

  // ---- 5. stream & ravine (south centre) ----
  gStream(g, [[1570, 2352], [1980, 2418], [2380, 2458], [2780, 2420], [3086, 2338]], 152, 1601);
  // wet banks / mud flats around the stream & dilo nest
  gClearing(g, 2400, 2340, 150, 58, 1602, { base: '#4a4030', edge: '#141210', lit: '#6a5c42', texture: 0.44, pebbles: 10, ferns: 3 });
  // stepping stones & a fallen log crossing near the trail end (1680, 2220)
  for (let i = 0; i < 4; i += 1) {
    const sx = 1740 + i * 42;
    const sy = 2392 + i * 10;
    fillPath(g, (c) => traceBlob(c, sx, sy, 24 - i * 2, 13 - i, sx, 0.18, 9), lin(g, sx - 22, sy - 12, sx + 22, sy + 12, [[0, '#b2b6a4'], [0.48, '#6d7468'], [1, '#262d29']]));
    softEllipse(g, sx - 6, sy - 6, 12, 5, '#e8ead6', 0.5);
    softEllipse(g, sx + 2, sy + 14, 24, 6, '#cfe4e0', 0.36);
  }

  // ---- 6. clearings & yards ----
  gClearing(g, 600, 2355, 340, 178, 1611, { base: '#6a583c', edge: '#1e1810', lit: '#8a7450', texture: 0.44, grass: 8, ferns: 4, pebbles: 12 });
  gClearing(g, 690, 2262, 230, 132, 1612, { base: '#5a4c34', edge: '#18140e', lit: '#7a6646', texture: 0.46, pebbles: 6 });
  gClearing(g, 900, 1802, 246, 160, 1613, { base: '#6d5a3e', edge: '#1e1810', lit: '#8e7852', texture: 0.42, grass: 6, pebbles: 8 });
  gClearing(g, 1150, 975, 330, 200, 1614, { base: '#6e5c40', edge: '#1e1810', lit: '#907a54', texture: 0.4, grass: 8, ferns: 4, pebbles: 12 });
  gClearing(g, 2285, 1185, 185, 118, 1615, { base: '#6a5c44', edge: '#1c1810', lit: '#8a7a5a', texture: 0.4, grass: 4, pebbles: 10 });
  gClearing(g, 3690, 1510, 330, 190, 1616, { base: '#6a5c40', edge: '#1c1810', lit: '#8a7852', texture: 0.42, grass: 4, pebbles: 10 });
  gClearing(g, 4490, 790, 190, 140, 1617, { base: '#665a44', edge: '#1a1610', lit: '#85755a', texture: 0.4, pebbles: 8 });
  gClearing(g, 4180, 2095, 178, 140, 1618, { base: '#6a583c', edge: '#1c1810', lit: '#8a7450', texture: 0.42, grass: 6, pebbles: 10 });
  gClearing(g, 3870, 1700, 130, 100, 1619, { base: '#65543a', edge: '#1c1810', lit: '#85704c', texture: 0.44, grass: 4, pebbles: 6 });
  gClearing(g, 1508, 724, 96, 82, 1620, { base: '#6a5c42', edge: '#1c1810', lit: '#87765a', texture: 0.4, pebbles: 6 });
  // feeder station: straw, feed trough & ash ring
  {
    const r = rng(1630);
    for (let i = 0; i < 26; i += 1) {
      const x = 800 + r() * 220;
      const y = 1750 + r() * 120;
      g.strokeStyle = `rgba(214,186,110,${0.4 + r() * 0.3})`;
      g.lineWidth = 2.4;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + 14 + r() * 14, y - 6 + r() * 8);
      g.stroke();
    }
    fillPath(g, (c) => traceRound(c, 862, 1812, 92, 22, 8), lin(g, 0, 1812, 0, 1834, [[0, '#8a6a40'], [0.5, '#4a3420'], [1, '#1c130b']]));
    strokeTrace(g, (c) => traceRound(c, 862, 1812, 92, 22, 8), 'rgba(8,6,4,0.9)', 3, 1);
    fillPath(g, (c) => traceEllipse(c, 908, 1814, 40, 8), '#d9b86a');
    // small ash / stone ring (feeder campfire glow anchor)
    fillPath(g, (c) => traceBlob(c, 966, 1838, 34, 18, 7, 0.14, 12), '#221c14');
    for (let i = 0; i < 7; i += 1) {
      const a = (i / 7) * Math.PI * 2;
      fillPath(g, (c) => traceBlob(c, 966 + Math.cos(a) * 28, 1838 + Math.sin(a) * 13, 8, 6, 30 + i, 0.16, 8), '#8a8f84');
    }
    softEllipse(g, 966, 1838, 16, 8, '#ff9a4a', 0.34);
  }

  // ---- 7. pads, decks, aprons ----
  gDeck(g, { x: 900, y: 990, w: 500, h: 104 }, 1641, { color: 'warm' });
  // porch steps (door at 1170, 1090)
  for (let i = 0; i < 3; i += 1) {
    fillPath(g, (c) => traceRound(c, 1118 - i * 12, 1092 + i * 14, 104 + i * 24, 15, 5), lin(g, 0, 1092 + i * 14, 0, 1107 + i * 14, [[0, '#9a7444'], [0.5, '#5c4124'], [1, '#241810']]));
    strokeTrace(g, (c) => traceRound(c, 1118 - i * 12, 1092 + i * 14, 104 + i * 24, 15, 5), 'rgba(8,6,4,0.88)', 2.6, 1);
  }
  gPad(g, { x: 3440, y: 1430, w: 484, h: 138 }, 'concrete', 1642, { round: 10 });
  gPad(g, { x: 4340, y: 650, w: 300, h: 200 }, 'concrete', 1643, { round: 10 });
  gPad(g, { x: 1470, y: 670, w: 64, h: 54 }, 'concrete', 1644, { round: 8 });
  gPad(g, { x: 4040, y: 1970, w: 260, h: 130 }, 'gravel', 1645, { round: 18 });
  gPad(g, { x: 860, y: 1600, w: 420, h: 160 }, 'gravel', 1646, { round: 16 });
  // service strip behind the maintenance shed
  gPad(g, { x: 3520, y: 1200, w: 320, h: 120 }, 'gravel', 1647, { round: 12 });
  // radio tower base & cable run
  gPad(g, { x: 1432, y: 706, w: 150, h: 70 }, 'gravel', 1648, { round: 14 });

  // ---- 8. trail network (matches maps.ts trailRects) ----
  gPath(g, [[440, 2400], [660, 2280], [830, 2160], [900, 2040], [940, 1930], [900, 1840]], 196, 'dirt', 1701, { puddles: 5, prints: 'boot' });
  gPath(g, [[900, 1840], [950, 1800], [980, 1760]], 180, 'dirt', 1702, { puddles: 1 });
  gPath(g, [[980, 1760], [1020, 1600], [1090, 1400], [1140, 1220], [1170, 1100], [1170, 1045]], 196, 'dirt', 1703, { puddles: 6, prints: 'boot' });
  gPath(g, [[1170, 1090], [1250, 1096], [1320, 1090]], 176, 'dirt', 1704, { puddles: 1 });
  gPath(g, [[1320, 1090], [1500, 1180], [1720, 1250], [1960, 1220], [2140, 1180], [2320, 1180], [2550, 1300], [2900, 1400], [3200, 1460], [3500, 1520]], 208, 'dirt', 1705, { puddles: 10, prints: 'boot', road: true });
  gPath(g, [[3500, 1520], [3600, 1528], [3670, 1530]], 180, 'gravel', 1706, { puddles: 1 });
  gPath(g, [[3760, 1540], [3960, 1420], [4180, 1220], [4340, 1000], [4420, 820], [4490, 730]], 194, 'gravel', 1707, { puddles: 5, prints: 'boot' });
  gPath(g, [[3560, 1620], [3800, 1830], [3980, 2000], [4130, 2130], [4200, 2090], [4300, 2180], [4390, 2300], [4460, 2360]], 174, 'trail', 1708, { puddles: 4, prints: 'boot' });
  gPath(g, [[1100, 2000], [1400, 2060], [1680, 2120], [1960, 2240], [2200, 2300], [2400, 2330]], 172, 'trail', 1709, { puddles: 4, prints: 'boot' });
  gPath(g, [[1460, 1040], [1460, 900], [1480, 830]], 150, 'trail', 1710, { puddles: 2 });
  gPath(g, [[3800, 1830], [3840, 1760], [3866, 1712]], 132, 'trail', 1711, { puddles: 1 });
  gPath(g, [[4200, 2090], [4210, 2140], [4186, 2196]], 120, 'trail', 1712, { puddles: 1 });

  // ---- 9. T-Rex trample route (paddock → broken gap → yard → shed) ----
  gTrample(g, [[2860, 900], [2900, 1010], [2904, 1060], [2900, 1180], [2860, 1260], [2740, 1350], [2680, 1400], [2800, 1500], [2960, 1570], [3100, 1600], [3260, 1630], [3400, 1660]], 112, 1721, { claws: true });
  gTrample(g, [[3400, 1660], [3360, 1560], [3300, 1440], [3200, 1330], [3060, 1250], [3000, 1220], [2940, 1200]], 92, 1722, { claws: true, tint: '#3d3422' });
  // broken fence gap churn
  softEllipse(g, 2900, 1064, 130, 40, '#2a2418', 0.7);
  gTrample(g, [[2760, 1062], [2880, 1064], [3000, 1062]], 84, 1723, { claws: false });

  // ---- 10. fence scars (electric fence + gate + broken gap) ----
  for (const rc of fenceRects('ch1')) {
    const pad = 16;
    fillPath(g, (c) => traceRound(c, rc.x - pad, rc.y - pad, rc.w + pad * 2, rc.h + pad * 2, 10), 'rgba(22,19,13,0.78)');
    fillPath(g, (c) => traceRound(c, rc.x - 6, rc.y - 6, rc.w + 12, rc.h + 12, 6), 'rgba(82,74,52,0.62)');
    // churned strip / hazard base
    if (rc.y > 1000) hazardStripes(g, rc.x, rc.y + rc.h * 0.36, rc.w, rc.h * 0.28, 14, '#b89a3c', '#1a1810', 0.42);
  }

  // ---- 11. tyre tracks, prints, puddles, debris ----
  gTires(g, [[700, 2270], [640, 2240], [600, 2220]], 76, 1731, 0.5);
  gTires(g, [[640, 2240], [800, 2280], [900, 2360], [860, 2400]], 78, 1732, 0.48);
  gTires(g, [[3260, 1520], [3380, 1600], [3500, 1660], [3560, 1700]], 80, 1733, 0.42);
  gTires(g, [[2360, 1760], [2500, 1740], [2680, 1700], [2820, 1650]], 80, 1734, 0.42);
  gTires(g, [[3900, 1760], [3840, 1720], [3760, 1690]], 78, 1735, 0.4);
  // raptor trail: observation post → nest
  gPrints(g, [[4210, 2140], [4300, 2200], [4380, 2290], [4450, 2348]], 12, 1741, 'raptor', 0.52);
  gTrample(g, [[4240, 2170], [4330, 2240], [4410, 2330], [4460, 2368]], 84, 1742, { claws: false, tint: '#3a3424' });
  // dilo trail near the stream nest
  gPrints(g, [[2300, 2300], [2350, 2330], [2430, 2350]], 8, 1743, 'raptor', 0.44);
  // litters, tufts, rocks (rocks under rock obstacles)
  for (const o of MAPS.ch1.obstacles) {
    if (o.tag === 'rock' || o.tag === 'boulder') gRockPatch(g, { x: o.x, y: o.y, w: o.w, h: o.h }, o.x + o.y);
  }
  gLitter(g, { x: 120, y: 150, w: 4760, h: 2500 }, 500, 1751);
  gTufts(g, { x: 250, y: 1150, w: 4500, h: 1500 }, 110, 1752, 34);
  // puddles along the main road & yards
  for (const [px, py, rx, ry] of [[1530, 1240, 44, 18], [1880, 1260, 36, 15], [2720, 1350, 46, 18], [3050, 1430, 40, 16], [4040, 1300, 38, 16], [4420, 960, 32, 14], [1050, 1520, 34, 15], [1420, 2080, 46, 18], [2060, 2260, 40, 16], [3690, 1640, 48, 18], [4180, 2020, 32, 13], [880, 1990, 30, 13], [1500, 1150, 30, 12]] as const) {
    gPuddle(g, px, py, rx, ry, px + py, '#2a3a3c', 0.78);
  }
  // warm lamp / fire stains (subtle)
  gWarmStain(g, 1170, 1020, 150, 70, C.sodium, 0.26);
  gWarmStain(g, 3670, 1490, 180, 76, C.sodium, 0.26);
  gWarmStain(g, 4490, 706, 130, 56, C.sodium, 0.24);
  gWarmStain(g, 4170, 2140, 104, 48, C.sodium, 0.24);
  gWarmStain(g, 966, 1838, 100, 46, C.amber, 0.3);
  gWarmStain(g, 2440, 1260, 110, 50, C.sodium, 0.2);
  gWarmStain(g, 2320, 1120, 80, 36, C.red, 0.2);
  gWarmStain(g, 3868, 1390, 70, 34, C.red, 0.18);
  void S;

  // ---- 12. edge falloff & finish ----
  const edge = lin(g, 0, 0, 0, H, [[0, 'rgba(6,12,9,0.42)'], [0.12, 'rgba(6,12,9,0)'], [0.88, 'rgba(6,12,9,0)'], [1, 'rgba(6,12,9,0.44)']]);
  g.fillStyle = edge;
  g.fillRect(0, 0, W, H);
  g.restore();
  gFinish(g, 2500, 1400, 1801);
  return cv;
}

/** Interior floor material painter (ch2 visitor centre rooms). */
function gFloor(g: C2D, rc: GRect, kind: 'wood' | 'carpet' | 'tile' | 'terrazzo' | 'epoxy' | 'vinyl' | 'darktile' | 'concrete' | 'slate', seed: number): void {
  const r = rng(seed * 31 + 11);
  const { x, y, w, h } = rc;
  const trace = (c: C2D) => traceRectPlain(c, x, y, w, h);
  const baseCols: Record<string, [string, string, string]> = {
    wood: ['#80603a', '#604426', '#382614'],
    carpet: ['#245a4c', '#1a463c', '#0e2c26'],
    tile: ['#bdb7a0', '#9c9780', '#666250'],
    terrazzo: ['#a8a698', '#878578', '#5c5a50'],
    epoxy: ['#9aa89e', '#7e8e86', '#56645e'],
    vinyl: ['#cfcab4', '#aca890', '#74705e'],
    darktile: ['#3a4648', '#2c3638', '#1a2224'],
    concrete: ['#6d746e', '#565d58', '#3a403d'],
    slate: ['#5c665e', '#46504a', '#2a322e'],
  };
  const [ca, cb, cc] = baseCols[kind];
  g.save();
  fillPath(g, trace, lin(g, x, y, x + w * 0.5, y + h, [[0, ca], [0.5, cb], [1, cc]]));
  clipTo(g, trace, (c) => {
    if (kind === 'wood') {
      // warm walnut planks (horizontal), inlaid border & sheen
      const step = 34;
      for (let yy = y; yy < y + h; yy += step) {
        const r2 = rng(seed + Math.round(yy));
        c.fillStyle = `rgba(${r2() > 0.5 ? '30,20,10' : '250,224,176'},${0.08 + r2() * 0.12})`;
        c.fillRect(x, yy, w, step);
        c.fillStyle = 'rgba(8,6,4,0.62)';
        c.fillRect(x, yy, w, 3);
        c.fillStyle = 'rgba(250,226,180,0.16)';
        c.fillRect(x, yy + 3, w, 2);
        for (let k = 0; k < Math.ceil(w / 170); k += 1) {
          const jx = x + r() * w;
          c.fillStyle = 'rgba(8,6,4,0.54)';
          c.fillRect(jx, yy, 3, step);
        }
        // grain strokes
        for (let k = 0; k < 8; k += 1) {
          c.strokeStyle = r() > 0.5 ? 'rgba(250,228,184,0.12)' : 'rgba(12,8,5,0.24)';
          c.lineWidth = 1.4 + r() * 1.8;
          const gy = yy + 6 + r() * (step - 12);
          c.beginPath();
          c.moveTo(x + r() * w * 0.2, gy);
          c.bezierCurveTo(x + w * 0.3, gy + (r() - 0.5) * 6, x + w * 0.6, gy + (r() - 0.5) * 6, x + w - r() * w * 0.2, gy);
          c.stroke();
        }
      }
      // brass inlay border
      c.strokeStyle = 'rgba(230,190,100,0.68)';
      c.lineWidth = 7;
      c.strokeRect(x + 34, y + 34, w - 68, h - 68);
      c.strokeStyle = 'rgba(20,14,6,0.7)';
      c.lineWidth = 2.4;
      c.strokeRect(x + 40, y + 40, w - 80, h - 80);
      softEllipse(c, x + w * 0.36, y + h * 0.32, w * 0.36, h * 0.3, '#fff2cc', 0.16);
      softEllipse(c, x + w * 0.76, y + h * 0.78, w * 0.34, h * 0.3, '#1c1208', 0.36);
    } else if (kind === 'carpet') {
      // deep teal carpet with amber border, diamond medallions & wear
      fillPath(g, (c2) => traceRectPlain(c2, x, y, w, h), lin(g, x, y, x + w, y + h, [[0, '#245448'], [0.45, '#184238'], [1, '#0c2a24']]));
      softEllipse(c, x + w * 0.34, y + h * 0.32, w * 0.42, h * 0.36, '#5c9c88', 0.16);
      softEllipse(c, x + w * 0.76, y + h * 0.76, w * 0.4, h * 0.36, '#04120f', 0.36);
      c.strokeStyle = 'rgba(214,172,82,0.62)';
      c.lineWidth = 9;
      c.strokeRect(x + 26, y + 26, w - 52, h - 52);
      c.strokeStyle = 'rgba(240,214,150,0.32)';
      c.lineWidth = 3;
      c.strokeRect(x + 42, y + 42, w - 84, h - 84);
      // diamond lattice
      const step = 92;
      c.save();
      c.beginPath();
      c.rect(x + 46, y + 46, w - 92, h - 92);
      c.clip();
      for (let yy = y + step * 0.5; yy < y + h; yy += step * 0.5) {
        for (let xx = x; xx < x + w + step; xx += step) {
          const ox = (Math.round((yy - y) / (step * 0.5)) % 2) * (step / 2);
          c.strokeStyle = 'rgba(232,196,120,0.17)';
          c.lineWidth = 2.6;
          c.beginPath();
          c.moveTo(xx + ox - 30, yy);
          c.lineTo(xx + ox, yy - 26);
          c.lineTo(xx + ox + 30, yy);
          c.lineTo(xx + ox, yy + 26);
          c.closePath();
          c.stroke();
          if (Math.round((xx - x) / step + (yy - y) / step) % 3 === 0) {
            fillPath(c, (p) => traceEllipse(p, xx + ox, yy, 8, 6), 'rgba(220,170,74,0.62)');
            fillPath(c, (p) => traceEllipse(p, xx + ox, yy, 3.4, 2.6), 'rgba(40,26,10,0.8)');
          }
        }
      }
      // central medallion
      fillPath(c, (p) => traceEllipse(p, x + w / 2, y + h / 2, Math.min(w, h) * 0.24, Math.min(w, h) * 0.2), 'rgba(14,36,30,0.66)');
      c.strokeStyle = 'rgba(222,186,110,0.58)';
      c.lineWidth = 5;
      c.beginPath();
      c.ellipse(x + w / 2, y + h / 2, Math.min(w, h) * 0.24, Math.min(w, h) * 0.2, 0, 0, Math.PI * 2);
      c.stroke();
      c.restore();
      // wear & damp
      for (let i = 0; i < 8; i += 1) softEllipse(c, x + r() * w, y + r() * h, 30 + r() * 50, 18 + r() * 26, i % 2 ? '#0a201b' : '#4a8072', 0.18);
    } else if (kind === 'tile') {
      // cream / teal checker kitchen tile
      const ts = 40;
      for (let yy = y; yy < y + h; yy += ts) {
        for (let xx = x; xx < x + w; xx += ts) {
          const even = (Math.round((xx - x) / ts) + Math.round((yy - y) / ts)) % 2 === 0;
          c.fillStyle = even ? '#bdb7a0' : '#3a625a';
          c.fillRect(xx, yy, ts, ts);
        }
      }
      for (let i = 0; i < 12; i += 1) softEllipse(c, x + r() * w, y + r() * h, 40 + r() * 60, 20 + r() * 30, i % 2 ? '#233e38' : '#d9d2b8', 0.2);
      // grout
      c.strokeStyle = 'rgba(20,24,20,0.5)';
      c.lineWidth = 3;
      for (let xx = x; xx < x + w; xx += ts) {
        c.beginPath();
        c.moveTo(xx, y);
        c.lineTo(xx, y + h);
        c.stroke();
      }
      for (let yy = y; yy < y + h; yy += ts) {
        c.beginPath();
        c.moveTo(x, yy);
        c.lineTo(x + w, yy);
        c.stroke();
      }
      // wet mop streaks, spills & scuffs
      for (let i = 0; i < 10; i += 1) {
        softEllipse(c, x + r() * w, y + r() * h, 40 + r() * 80, 12 + r() * 22, i % 2 ? '#1a2a26' : '#f2ecd4', 0.2);
      }
      softEllipse(c, x + w * 0.32, y + h * 0.36, w * 0.34, h * 0.3, '#fffbe8', 0.24);
      softEllipse(c, x + w * 0.76, y + h * 0.74, w * 0.34, h * 0.32, '#0e1614', 0.32);
      // drain + pantry corner threshold
      fillPath(c, (p) => traceEllipse(p, x + w * 0.62, y + h * 0.64, 18, 12), 'rgba(16,20,18,0.8)');
      for (let i = 0; i < 5; i += 1) {
        c.strokeStyle = 'rgba(140,150,140,0.6)';
        c.lineWidth = 2.6;
        c.beginPath();
        c.moveTo(x + w * 0.62 - 12 + i * 6, y + h * 0.64 - 7);
        c.lineTo(x + w * 0.62 - 12 + i * 6, y + h * 0.64 + 7);
        c.stroke();
      }
    } else if (kind === 'terrazzo') {
      // speckled terrazzo corridor with a teal runner and brass strips
      for (let i = 0; i < 420; i += 1) {
        const px = x + r() * w;
        const py = y + r() * h;
        const pr = 2 + r() * 6;
        c.fillStyle = ['#e2dcc6', '#6d7c72', '#b08a56', '#4a5854', '#8a6a4a', '#c4c0a8'][Math.floor(r() * 6)];
        c.globalAlpha = 0.4 + r() * 0.36;
        c.beginPath();
        c.ellipse(px, py, pr, pr * (0.5 + r() * 0.6), r() * 3, 0, Math.PI * 2);
        c.fill();
      }
      c.globalAlpha = 1;
      // runner
      fillPath(c, (p) => traceRectPlain(p, x, y + h * 0.28, w, h * 0.44), lin(c, 0, y + h * 0.28, 0, y + h * 0.72, [[0, 'rgba(24,62,54,0.86)'], [0.5, 'rgba(16,46,40,0.9)'], [1, 'rgba(10,32,28,0.9)']]));
      c.strokeStyle = 'rgba(230,190,100,0.72)';
      c.lineWidth = 6;
      c.beginPath();
      c.moveTo(x, y + h * 0.28 + 8);
      c.lineTo(x + w, y + h * 0.28 + 8);
      c.moveTo(x, y + h * 0.72 - 8);
      c.lineTo(x + w, y + h * 0.72 - 8);
      c.stroke();
      c.strokeStyle = 'rgba(230,190,100,0.34)';
      c.lineWidth = 3;
      for (let xx = x + 40; xx < x + w; xx += 110) {
        c.beginPath();
        c.moveTo(xx, y + h * 0.28 + 14);
        c.lineTo(xx + 44, y + h * 0.5);
        c.lineTo(xx, y + h * 0.72 - 14);
        c.stroke();
      }
      // brass strips across the corridor every ~230
      for (let xx = x + 230; xx < x + w; xx += 230) {
        c.fillStyle = 'rgba(232,196,120,0.7)';
        c.fillRect(xx - 4, y + 6, 8, h - 12);
        c.fillStyle = 'rgba(20,16,8,0.6)';
        c.fillRect(xx + 4, y + 6, 3, h - 12);
      }
      softEllipse(c, x + w * 0.4, y + h * 0.42, w * 0.4, h * 0.2, '#fffbe8', 0.16);
      softEllipse(c, x + w * 0.8, y + h * 0.7, w * 0.3, h * 0.24, '#0c1210', 0.3);
    } else if (kind === 'epoxy') {
      // clinical pale epoxy with safety border & chemical stains
      fillPath(g, (c2) => traceRectPlain(c2, x, y, w, h), lin(g, x, y, x + w, y + h, [[0, '#a8b6ac'], [0.45, '#8a9a90'], [1, '#5e6e66']]));
      noiseOver(c, x, y, w, h, { seed: seed + 3, alpha: 0.24, scale: 2.2, cells: 4 });
      softEllipse(c, x + w * 0.32, y + h * 0.3, w * 0.4, h * 0.36, '#f4f6e8', 0.28);
      softEllipse(c, x + w * 0.76, y + h * 0.74, w * 0.34, h * 0.32, '#26322e', 0.3);
      // safety border
      c.strokeStyle = 'rgba(224,184,60,0.56)';
      c.lineWidth = 8;
      c.strokeRect(x + 14, y + 14, w - 28, h - 28);
      // stains & spills
      for (const [px, py, prx, pry, col] of [[x + w * 0.22, y + h * 0.66, 46, 26, '#4a6a2a'], [x + w * 0.64, y + h * 0.34, 34, 22, '#8a5a2a'], [x + w * 0.74, y + h * 0.62, 26, 18, '#2a6a5a']] as const) {
        softEllipse(c, px, py, prx, pry, col, 0.44);
        softEllipse(c, px - prx * 0.3, py - pry * 0.24, prx * 0.4, pry * 0.3, '#e6f0d0', 0.24);
      }
      // floor drain
      fillPath(c, (p) => traceEllipse(p, x + w * 0.86, y + h * 0.82, 16, 11), 'rgba(16,20,18,0.8)');
    } else if (kind === 'vinyl') {
      // light medical vinyl with subtle 60cm tiles and scuffs
      const ts = 64;
      for (let yy = y; yy < y + h; yy += ts) {
        for (let xx = x; xx < x + w; xx += ts) {
          const even = (Math.round((xx - x) / ts) + Math.round((yy - y) / ts)) % 2 === 0;
          c.fillStyle = even ? 'rgba(255,252,240,0.12)' : 'rgba(90,100,86,0.12)';
          c.fillRect(xx, yy, ts, ts);
        }
      }
      c.strokeStyle = 'rgba(60,64,52,0.34)';
      c.lineWidth = 2;
      for (let xx = x; xx < x + w; xx += ts) {
        c.beginPath();
        c.moveTo(xx, y);
        c.lineTo(xx, y + h);
        c.stroke();
      }
      for (let yy = y; yy < y + h; yy += ts) {
        c.beginPath();
        c.moveTo(x, yy);
        c.lineTo(x + w, yy);
        c.stroke();
      }
      // clean sheen + medical green cross floor mark near the centre
      softEllipse(c, x + w * 0.36, y + h * 0.32, w * 0.36, h * 0.32, '#ffffff', 0.28);
      softEllipse(c, x + w * 0.74, y + h * 0.74, w * 0.3, h * 0.28, '#2a322c', 0.26);
      c.save();
      c.globalAlpha = 0.5;
      fillPath(c, (p) => traceRound(p, x + w * 0.46, y + h * 0.44, 18, 62, 4), '#3d7a5a');
      fillPath(c, (p) => traceRound(p, x + w * 0.46 - 22, y + h * 0.44 + 22, 62, 18, 4), '#3d7a5a');
      c.restore();
      // scuffs
      for (let i = 0; i < 8; i += 1) softEllipse(c, x + r() * w, y + r() * h, 20 + r() * 40, 6 + r() * 10, '#3a463e', 0.2);
    } else if (kind === 'darktile') {
      // dark slate tile with sheen (security / control)
      const ts = 52;
      for (let yy = y; yy < y + h; yy += ts) {
        for (let xx = x; xx < x + w; xx += ts) {
          const even = (Math.round((xx - x) / ts) + Math.round((yy - y) / ts)) % 2 === 0;
          c.fillStyle = even ? 'rgba(255,255,240,0.05)' : 'rgba(0,0,0,0.16)';
          c.fillRect(xx, yy, ts, ts);
        }
      }
      c.strokeStyle = 'rgba(6,9,9,0.62)';
      c.lineWidth = 3;
      for (let xx = x; xx < x + w; xx += ts) {
        c.beginPath();
        c.moveTo(xx, y);
        c.lineTo(xx, y + h);
        c.stroke();
      }
      for (let yy = y; yy < y + h; yy += ts) {
        c.beginPath();
        c.moveTo(x, yy);
        c.lineTo(x + w, yy);
        c.stroke();
      }
      // cool screen sheen & scuffs
      softEllipse(c, x + w * 0.34, y + h * 0.34, w * 0.38, h * 0.32, '#9fd8d0', 0.16);
      softEllipse(c, x + w * 0.72, y + h * 0.72, w * 0.32, h * 0.3, '#040808', 0.36);
      for (let i = 0; i < 6; i += 1) softEllipse(c, x + r() * w, y + r() * h, 26 + r() * 40, 8 + r() * 14, i % 2 ? '#0a1010' : '#6a807c', 0.16);
      // under-desk cable channels glimpse
      if (kind === 'darktile' && w > 480 && h > 280) {
        c.fillStyle = 'rgba(8,12,12,0.5)';
        c.fillRect(x + 20, y + h - 28, w - 40, 8);
      }
    } else if (kind === 'concrete') {
      // garage slab: joints, oil, yellow parking bays, tyre marks
      noiseOver(c, x, y, w, h, { seed: seed + 3, alpha: 0.4, scale: 2.2, cells: 4 });
      c.strokeStyle = 'rgba(10,13,11,0.5)';
      c.lineWidth = 3;
      for (let xx = x + 200; xx < x + w; xx += 200) {
        c.beginPath();
        c.moveTo(xx, y);
        c.lineTo(xx + (r() - 0.5) * 10, y + h);
        c.stroke();
      }
      c.beginPath();
      c.moveTo(x, y + h / 2);
      c.lineTo(x + w, y + h / 2);
      c.stroke();
      for (let i = 0; i < 10; i += 1) {
        const px = x + r() * w;
        const py = y + r() * h;
        softEllipse(c, px, py, 30 + r() * 60, 16 + r() * 26, i % 2 ? '#12130f' : '#252a24', 0.4);
        softEllipse(c, px - 10, py - 6, 16 + r() * 20, 6 + r() * 8, '#4a5e60', 0.24);
      }
      // yellow bay lines around truck footprint (3130,1700,200,110)
      c.strokeStyle = 'rgba(224,188,64,0.66)';
      c.lineWidth = 8;
      c.strokeRect(3090, 1668, 280, 180);
      c.fillStyle = 'rgba(224,188,64,0.56)';
      c.fillRect(3094, 1668, 24, 10);
      // hazard strip at the big garage door
      hazardStripes(c, 3060, 1908, 320, 22, 18, '#c9a53a', '#14140f', 0.86);
      softEllipse(c, x + w * 0.4, y + h * 0.34, w * 0.34, h * 0.28, '#eef0e0', 0.16);
    } else {
      // slate / flagstone (front steps, entry)
      const ts = 86;
      for (let yy = y; yy < y + h; yy += ts) {
        for (let xx = x; xx < x + w; xx += ts) {
          const odd = (Math.round((xx - x) / ts) + Math.round((yy - y) / ts)) % 2 === 1;
          c.fillStyle = odd ? 'rgba(255,250,230,0.08)' : 'rgba(0,0,0,0.14)';
          c.fillRect(xx, yy, ts, ts);
        }
      }
      c.strokeStyle = 'rgba(10,12,10,0.56)';
      c.lineWidth = 3;
      for (let xx = x; xx < x + w; xx += ts) {
        c.beginPath();
        c.moveTo(xx, y);
        c.lineTo(xx, y + h);
        c.stroke();
      }
      for (let yy = y; yy < y + h; yy += ts) {
        c.beginPath();
        c.moveTo(x, yy);
        c.lineTo(x + w, yy);
        c.stroke();
      }
      softEllipse(c, x + w * 0.4, y + h * 0.34, w * 0.36, h * 0.28, '#fffbe8', 0.18);
      softEllipse(c, x + w * 0.7, y + h * 0.74, w * 0.34, h * 0.3, '#101410', 0.34);
    }
    // ambient occlusion at room edges
    const ao = 34;
    c.fillStyle = lin(c, 0, y, 0, y + ao, [[0, 'rgba(6,8,6,0.66)'], [1, 'rgba(6,8,6,0)']]);
    c.fillRect(x, y, w, ao);
    c.fillStyle = lin(c, 0, y + h, 0, y + h - ao, [[0, 'rgba(6,8,6,0.58)'], [1, 'rgba(6,8,6,0)']]);
    c.fillRect(x, y + h - ao, w, ao);
    c.fillStyle = lin(c, x, 0, x + ao, 0, [[0, 'rgba(6,8,6,0.56)'], [1, 'rgba(6,8,6,0)']]);
    c.fillRect(x, y, ao, h);
    c.fillStyle = lin(c, x + w, 0, x + w - ao, 0, [[0, 'rgba(6,8,6,0.5)'], [1, 'rgba(6,8,6,0)']]);
    c.fillRect(x + w - ao, y, ao, h);
  });
  g.restore();
}

function traceRectPlain(c: C2D, x: number, y: number, w: number, h: number): void {
  c.rect(x, y, w, h);
}

/* ------------------------------- Ch2 ground ------------------------------- */

function groundCh2(): ArtCanvas {
  const W = 4800;
  const H = 2700;
  const [cv, g] = makeCanvas(2400, 1350);
  g.save();
  g.scale(0.5, 0.5);

  // ---- 1. outdoor base: wet grounds around the visitor centre ----
  g.fillStyle = lin(g, 0, 0, 0, H, [[0, '#1c281c'], [0.4, '#222e1d'], [0.74, '#262a1a'], [1, '#181f15']]);
  g.fillRect(0, 0, W, H);
  noiseOver(g, 0, 0, W, H, { seed: 401, alpha: 0.5, scale: 9, cells: 3 });
  noiseOver(g, 0, 0, W, H, { seed: 402, alpha: 0.32, scale: 3.4, cells: 4 });
  for (let i = 0; i < 26; i += 1) {
    const r = rng(410 + i);
    softEllipse(g, r() * W, r() * H, 200 + r() * 360, 120 + r() * 220, i % 3 === 0 ? '#2e3a22' : i % 3 === 1 ? '#2a2618' : '#182a1c', 0.42);
  }
  gForestMass(g, forestRects('ch2'), 2400, { dark: 0.94 });

  // ---- 2. grounds: lawns, yards, plaza, parking ----
  // west garden lawn
  gMeadow(g, { x: 520, y: 1250, w: 840, h: 1000 }, 2410, { tone: 'lush', tufts: 26 });
  // courtyard garden strips
  gMeadow(g, { x: 1680, y: 2040, w: 1720, h: 540 }, 2411, { tone: 'lush', tufts: 30 });
  // south lawn / entry verges
  gMeadow(g, { x: 900, y: 2440, w: 1100, h: 220 }, 2412, { tone: 'grazed', tufts: 10 });
  gMeadow(g, { x: 3180, y: 2440, w: 900, h: 220 }, 2413, { tone: 'grazed', tufts: 10 });
  // backlot grass & service yards
  gMeadow(g, { x: 1050, y: 520, w: 2700, h: 260 }, 2414, { tone: 'grazed', tufts: 16 });

  // asphalt: entry road + parking (1900–3100 × 2400–2700)
  gPad(g, { x: 1760, y: 2400, w: 1500, h: 300 }, 'asphalt', 2420, { round: 22 });
  gPad(g, { x: 2180, y: 2560, w: 520, h: 200 }, 'asphalt', 2421, { round: 16 });
  // parking bay lines + entry chevrons
  {
    const r = rng(2422);
    g.save();
    g.strokeStyle = 'rgba(226,214,170,0.5)';
    g.lineWidth = 7;
    for (let i = 0; i < 7; i += 1) {
      const x = 1860 + i * 150;
      g.beginPath();
      g.moveTo(x, 2440);
      g.lineTo(x + 20, 2560);
      g.stroke();
    }
    // central walkway from parking to plaza
    fillPath(g, (c) => traceRound(c, 2290, 2420, 280, 180, 12), 'rgba(150,140,112,0.5)');
    for (let i = 0; i < 4; i += 1) {
      g.strokeStyle = 'rgba(226,214,170,0.42)';
      g.lineWidth = 10;
      g.beginPath();
      g.moveTo(2310, 2440 + i * 38);
      g.lineTo(2550, 2440 + i * 38);
      g.stroke();
    }
    // tyre marks
    gTires(g, [[1980, 2660], [2040, 2540], [2020, 2450]], 78, 2423, 0.32);
    gTires(g, [[2860, 2660], [2820, 2540], [2840, 2440]], 78, 2424, 0.32);
    softEllipse(g, 2360, 2470, 80, 24, '#1c2220', 0.44);
    void r;
  }
  // courtyard plaza paving (stone) around the front axis
  gPad(g, { x: 1960, y: 1958, w: 1030, h: 440 }, 'stone', 2425, { round: 18 });
  gPad(g, { x: 2180, y: 1940, w: 520, h: 56 }, 'stone', 2426, { round: 8 });
  // piazza border & centre lane
  {
    g.save();
    g.strokeStyle = 'rgba(30,28,20,0.6)';
    g.lineWidth = 10;
    g.beginPath();
    g.roundRect(1960, 1958, 1030, 440, 18);
    g.stroke();
    fillPath(g, (c) => traceRound(c, 2250, 1960, 380, 440, 12), 'rgba(178,168,140,0.34)');
    g.strokeStyle = 'rgba(224,180,81,0.44)';
    g.lineWidth = 8;
    g.beginPath();
    g.moveTo(2256, 1970);
    g.lineTo(2256, 2392);
    g.moveTo(2624, 1970);
    g.lineTo(2624, 2392);
    g.stroke();
    // inlaid compass diamond in the plaza
    g.save();
    g.translate(2436, 2230);
    g.rotate(Math.PI / 4);
    fillPath(g, (c) => traceRound(c, -80, -80, 160, 160, 8), 'rgba(24,58,52,0.5)');
    g.strokeStyle = 'rgba(230,190,100,0.64)';
    g.lineWidth = 8;
    g.strokeRect(-80, -80, 160, 160);
    g.strokeRect(-54, -54, 108, 108);
    g.restore();
    // wet sheen & puddles on the paving
    softEllipse(g, 2160, 2080, 130, 40, '#fffbe8', 0.16);
    for (const [px, py, rx, ry] of [[2080, 2150, 44, 18], [2800, 2100, 36, 14], [2380, 2320, 46, 18], [2680, 2280, 34, 14]] as const) gPuddle(g, px, py, rx, ry, px + py, '#2a3a3c', 0.68);
    g.restore();
  }
  // front flower beds / planters (2000,2420,110,50), (2870,2420,110,50), (2880,2130,110,50)
  for (const [bx, by, bw, bh, seed] of [[2000, 2420, 118, 54, 2431], [2860, 2420, 118, 54, 2432], [2872, 2120, 118, 54, 2433]] as const) {
    fillPath(g, (c) => traceRound(c, bx - 8, by - 8, bw + 16, bh + 16, 12), 'rgba(34,42,30,0.9)');
    fillPath(g, (c) => traceRound(c, bx, by, bw, bh, 10), lin(g, 0, by, 0, by + bh, [[0, '#4a3c26'], [0.6, '#2e2616'], [1, '#16120b']]));
    const r = rng(seed);
    for (let i = 0; i < 18; i += 1) {
      const fx = bx + 8 + r() * (bw - 16);
      const fy = by + 8 + r() * (bh - 16);
      grassBlades(g, fx, fy, 14, 5, 22 + r() * 12, seed + i, [C.leafMid, C.leaf, C.leafLit, C.leafHi], { lw: 3.4 });
      if (i % 2 === 0) {
        fillPath(g, (c) => traceEllipse(c, fx + 4, fy - 10, 6.4, 5.6), i % 4 === 0 ? '#e2c46a' : '#d96a4a');
        softEllipse(g, fx + 3, fy - 11, 3, 2.4, '#fff6d0', 0.6);
      }
    }
    g.strokeStyle = 'rgba(226,190,120,0.5)';
    g.lineWidth = 5;
    g.beginPath();
    g.roundRect(bx - 8, by - 8, bw + 16, bh + 16, 12);
    g.stroke();
  }

  // west yard: maintenance hut + generator slabs, gravel apron
  gPad(g, { x: 650, y: 1500, w: 660, h: 560 }, 'gravel', 2441, { round: 22 });
  gPad(g, { x: 760, y: 1260, w: 284, h: 164 }, 'concrete', 2442, { round: 10 });
  gPad(g, { x: 1058, y: 1296, w: 76, h: 58 }, 'concrete', 2443, { round: 8 });
  gPad(g, { x: 560, y: 1980, w: 560, h: 240 }, 'dirt', 2444, { round: 20 });
  // east service yard: big gravel service court
  gPad(g, { x: 3540, y: 1210, w: 860, h: 940 }, 'gravel', 2445, { round: 24 });
  for (const [cx, cy, cw, ch, sd] of [[4060, 1400, 150, 120, 2451], [4200, 1620, 150, 120, 2452], [4160, 1900, 150, 130, 2453]] as const) {
    gPad(g, { x: cx, y: cy, w: cw, h: ch }, 'concrete', sd, { round: 8, edge: false });
  }
  // backlot survey camp clearing + relay pad
  gClearing(g, 1925, 486, 200, 110, 2461, { base: '#66563a', edge: '#1a150e', lit: '#86724c', texture: 0.44, grass: 8, pebbles: 8, ferns: 4 });
  gPad(g, { x: 2800, y: 372, w: 130, h: 100 }, 'gravel', 2462, { round: 12 });
  gPad(g, { x: 1100, y: 470, w: 2600, h: 120 }, 'gravel', 2463, { round: 20 });
  // north perimeter fence scar
  for (const rc of fenceRects('ch2')) {
    fillPath(g, (c) => traceRound(c, rc.x - 18, rc.y - 14, rc.w + 36, rc.h + 32, 10), 'rgba(22,19,13,0.78)');
    fillPath(g, (c) => traceRound(c, rc.x - 6, rc.y - 4, rc.w + 12, rc.h + 12, 6), 'rgba(82,74,52,0.62)');
    hazardStripes(g, rc.x, rc.y + rc.h * 0.34, rc.w, rc.h * 0.32, 16, '#b89a3c', '#1a1810', 0.42);
  }
  // entry drive from the bottom edge
  gPath(g, [[2420, 2700], [2420, 2600], [2420, 2520], [2426, 2440], [2428, 2360], [2430, 2200], [2428, 2060], [2420, 1960]], 230, 'stone', 2464, { puddles: 0 });
  // stone forecourt steps at the front doors
  for (let i = 0; i < 3; i += 1) {
    fillPath(g, (c) => traceRound(c, 2230 - i * 16, 1940 + i * 14, 420 + i * 32, 16, 5), lin(g, 0, 1940 + i * 14, 0, 1956 + i * 14, [[0, '#c4bda0'], [0.45, '#968e74'], [1, '#4c4636']]));
    strokeTrace(g, (c) => traceRound(c, 2230 - i * 16, 1940 + i * 14, 420 + i * 32, 16, 5), 'rgba(8,8,6,0.88)', 2.6, 1);
  }
  // T-Rex roam trail in the courtyard (subtle churn) → front doors → lobby
  gTrample(g, [[3150, 2220], [2960, 2240], [2740, 2280], [2520, 2330], [2450, 2240], [2434, 2100], [2428, 1980], [2424, 1940]], 108, 2471, { claws: true, tint: '#3a3626' });
  gTrample(g, [[2434, 2100], [2500, 2050], [2640, 2020], [2800, 2040]], 84, 2472, { claws: true, tint: '#3a3626' });
  // tyre tracks (courtyard trucks, west yard, service yard, backlot)
  gTires(g, [[2010, 2180], [2140, 2150], [2260, 2180]], 78, 2473, 0.46);
  gTires(g, [[3150, 2450], [3040, 2470], [2960, 2500]], 78, 2474, 0.42);
  gTires(g, [[760, 1930], [800, 1800], [850, 1680], [860, 1600]], 78, 2475, 0.44);
  gTires(g, [[960, 1760], [1000, 1620], [1020, 1520]], 78, 2476, 0.4);
  gTires(g, [[4160, 1540], [4100, 1640], [4060, 1780]], 80, 2477, 0.42);
  gTires(g, [[4080, 2090], [4020, 1960], [4010, 1840]], 80, 2478, 0.42);
  gTires(g, [[1900, 520], [2100, 530], [2380, 545]], 74, 2479, 0.34);

  // ---- 3. VISITOR CENTRE INTERIOR ----
  // dark subfloor under the whole footprint (so gaps read as structure, never lawn)
  fillPath(g, (c) => traceRectPlain(c, 1360, 640, 2120, 1300), lin(g, 1360, 640, 3480, 1940, [[0, '#322a1e'], [0.5, '#241e15'], [1, '#16120c']]));
  // rooms (hard rects from docs/v2/MAPS.md; walls overpaint edges)
  gFloor(g, { x: 1388, y: 668, w: 892, h: 392 }, 'tile', 2501); // kitchen
  gFloor(g, { x: 2308, y: 668, w: 372, h: 392 }, 'wood', 2502); // archive
  gFloor(g, { x: 2708, y: 668, w: 744, h: 392 }, 'epoxy', 2503); // lab
  gFloor(g, { x: 1388, y: 1088, w: 2064, h: 160 }, 'terrazzo', 2504); // corridor
  gFloor(g, { x: 1976, y: 1276, w: 924, h: 636 }, 'wood', 2505); // lobby
  gFloor(g, { x: 1388, y: 1276, w: 560, h: 294 }, 'vinyl', 2506); // medical
  gFloor(g, { x: 1388, y: 1598, w: 560, h: 314 }, 'darktile', 2507); // security
  gFloor(g, { x: 2928, y: 1276, w: 524, h: 294 }, 'darktile', 2508); // control
  gFloor(g, { x: 2928, y: 1598, w: 524, h: 314 }, 'concrete', 2509); // garage
  // pantry corner in the kitchen (western end): grey service tile
  gFloor(g, { x: 1396, y: 676, w: 300, h: 220 }, 'slate', 2510);
  // lobby centre carpet & entry mat
  gFloor(g, { x: 2100, y: 1400, w: 700, h: 420 }, 'carpet', 2511);
  {
    // welcome mat inside the front doors
    fillPath(g, (c) => traceRound(c, 2296, 1790, 250, 86, 8), lin(g, 0, 1790, 0, 1876, [[0, '#1e4c40'], [0.5, '#153a32'], [1, '#0c2822']]));
    g.strokeStyle = 'rgba(230,190,100,0.8)';
    g.lineWidth = 5;
    g.beginPath();
    g.roundRect(2306, 1800, 230, 66, 6);
    g.stroke();
    textAt(g, 'NUBLAR', 2421, 1828, 22, 'rgba(246,236,208,0.86)', { spacing: 4 });
    textAt(g, 'WELCOME · 欢迎', 2421, 1852, 10, 'rgba(242,184,92,0.86)', { font: F_CN_SANS, weight: 700, spacing: 1.6 });
    // mud smears dragged in by the T-Rex
    for (let i = 0; i < 8; i += 1) {
      const r = rng(2520 + i);
      softEllipse(g, 2400 + (r() - 0.5) * 90, 1700 - i * 32 + r() * 20, 30 + r() * 34, 10 + r() * 8, '#2a2216', 0.42);
    }
    softEllipse(g, 2420, 1860, 90, 16, '#3a3022', 0.5);
    // reception desk shadow & rug
    softEllipse(g, 2070, 1478, 130, 26, '#3a2a16', 0.36);
    // lobby chandelier pools (subtle warm)
    gWarmStain(g, 2420, 1600, 260, 170, C.sodium, 0.14);
  }

  // ---- 4. walls, thresholds & pillars (dark bases; vc_wall props sit on top) ----
  for (const rc of vcWallRects()) {
    const horizontal = rc.w >= rc.h;
    fillPath(g, (c) => traceRectPlain(c, rc.x, rc.y, rc.w, rc.h), lin(g, rc.x, rc.y, horizontal ? rc.x : rc.x + rc.w, horizontal ? rc.y + rc.h : rc.y, [[0, '#4a3a26'], [0.5, '#2e2418'], [1, '#16110b']]));
    // wall shadow spill into the room (south / east)
    if (horizontal) {
      fillPath(g, (c) => traceRectPlain(c, rc.x - 8, rc.y + rc.h, rc.w + 16, 42), lin(g, 0, rc.y + rc.h, 0, rc.y + rc.h + 42, [[0, 'rgba(6,8,6,0.62)'], [1, 'rgba(6,8,6,0)']]));
      g.fillStyle = 'rgba(240,220,170,0.18)';
      g.fillRect(rc.x, rc.y, rc.w, 3);
      g.fillStyle = 'rgba(8,7,5,0.82)';
      g.fillRect(rc.x, rc.y + rc.h - 5, rc.w, 5);
    } else {
      fillPath(g, (c) => traceRectPlain(c, rc.x + rc.w, rc.y - 8, 42, rc.h + 16), lin(g, rc.x + rc.w, 0, rc.x + rc.w + 42, 0, [[0, 'rgba(6,8,6,0.62)'], [1, 'rgba(6,8,6,0)']]));
      g.fillStyle = 'rgba(240,220,170,0.16)';
      g.fillRect(rc.x, rc.y, 3, rc.h);
      g.fillStyle = 'rgba(8,7,5,0.82)';
      g.fillRect(rc.x + rc.w - 5, rc.y, 5, rc.h);
    }
  }
  // thresholds at every doorway (brass / stone strips bridging wall gaps)
  const doors: GRect[] = [
    { x: 1840, y: 1060, w: 200, h: 32 },
    { x: 2400, y: 1060, w: 180, h: 32 },
    { x: 2920, y: 1060, w: 180, h: 32 },
    { x: 1540, y: 1248, w: 180, h: 32 },
    { x: 2240, y: 1248, w: 300, h: 32 },
    { x: 3040, y: 1248, w: 180, h: 32 },
    { x: 1948, y: 1690, w: 32, h: 180 },
    { x: 2900, y: 1700, w: 32, h: 180 },
    { x: 3140, y: 1570, w: 180, h: 32 },
    { x: 2260, y: 1912, w: 360, h: 30 },
    { x: 3060, y: 1912, w: 320, h: 30 },
  ];
  for (const d of doors) {
    fillPath(g, (c) => traceRectPlain(c, d.x, d.y, d.w, d.h), lin(g, d.x, d.y, d.x + d.w, d.y + d.h, [[0, '#cfc6a8'], [0.45, '#9a9176'], [1, '#55503e']]));
    g.fillStyle = 'rgba(230,190,100,0.74)';
    if (d.w >= d.h) {
      g.fillRect(d.x, d.y + 2, d.w, 5);
      g.fillRect(d.x, d.y + d.h - 7, d.w, 5);
    } else {
      g.fillRect(d.x + 2, d.y, 5, d.h);
      g.fillRect(d.x + d.w - 7, d.y, 5, d.h);
    }
    softEllipse(g, d.x + d.w / 2, d.y + d.h / 2 + 8, Math.max(d.w, d.h) * 0.34, 10, '#14120c', 0.36);
  }
  // pillar bases (2040,1340) (2840,1340) (2040,1840) (2720,1840) 44×44
  for (const [px, py] of [[2062, 1362], [2862, 1362], [2062, 1862], [2742, 1862]] as const) {
    fillPath(g, (c) => traceBlob(c, px + 6, py + 14, 46, 30, px, 0.08, 12), 'rgba(8,8,6,0.56)');
    fillPath(g, (c) => traceRound(c, px - 26, py - 26, 52, 52, 8), lin(g, px - 26, 0, px + 26, 0, [[0, '#8a948c'], [0.4, '#5c6660'], [0.8, '#2c3532'], [1, '#0e1412']]));
    strokeTrace(g, (c) => traceRound(c, px - 26, py - 26, 52, 52, 8), 'rgba(6,8,7,0.9)', 3, 1);
  }
  // interior props' ground shadows/footprints (faint, so the rooms feel lived-in)
  softEllipse(g, 1160, 1810, 200, 60, '#1a1810', 0.26);
  // in-lobby mud trail from front doors toward the corridor
  for (let i = 0; i < 9; i += 1) {
    const r = rng(2531 + i);
    softEllipse(g, 2420 + (r() - 0.5) * 64, 1888 - i * 38, 26 + r() * 26, 9 + r() * 8, '#241e14', 0.36);
  }
  gPrints(g, [[2422, 1870], [2424, 1760], [2428, 1630], [2430, 1500], [2440, 1350], [2440, 1240]], 10, 2532, 'trex', 0.34);

  // ---- 5. path network (matches maps.ts trailRects) ----
  gPath(g, [[2420, 2480], [2430, 2350], [2430, 2120], [2420, 1960]], 200, 'stone', 2601, { puddles: 0, prints: 'boot' });
  gPath(g, [[1750, 2140], [1450, 2140], [1300, 2080], [1180, 1900], [1120, 1720], [1060, 1560], [1050, 1450]], 176, 'gravel', 2602, { puddles: 4, prints: 'boot' });
  gPath(g, [[1050, 1450], [1180, 1450], [1250, 1400], [1250, 1250], [1250, 1050], [1150, 950], [1000, 820], [950, 650], [1050, 550]], 172, 'trail', 2603, { puddles: 4, prints: 'boot' });
  gPath(g, [[1050, 550], [1250, 550], [1500, 550], [1900, 550], [2400, 550], [2860, 550], [3300, 550], [3600, 580]], 168, 'trail', 2604, { puddles: 5, prints: 'boot' });
  gPath(g, [[1810, 500], [2000, 510], [2200, 520], [2450, 550]], 132, 'trail', 2605, { puddles: 1 });
  gPath(g, [[3600, 580], [3780, 700], [3870, 840], [3920, 1060], [3900, 1260], [3900, 1460], [3880, 1660], [3850, 1850], [3810, 2040]], 178, 'gravel', 2606, { puddles: 4, prints: 'boot' });
  gPath(g, [[3810, 2040], [3680, 2130], [3500, 2210], [3300, 2250], [3050, 2260], [2700, 2280], [2450, 2350]], 182, 'dirt', 2607, { puddles: 5, prints: 'boot' });
  gPath(g, [[1050, 1450], [1050, 1560], [1056, 1640]], 150, 'gravel', 2608, { puddles: 2 });
  gPath(g, [[3880, 1660], [3920, 1760], [3960, 1900], [4020, 2010]], 150, 'gravel', 2609, { puddles: 2 });
  gPath(g, [[1750, 2140], [1820, 2200], [1900, 2230]], 130, 'trail', 2610, { puddles: 1 });

  // ---- 6. scatter details: litters, tufts, rocks, puddles, warm stains ----
  for (const o of MAPS.ch2.obstacles) {
    if (o.tag === 'rock' || o.tag === 'boulder') gRockPatch(g, { x: o.x, y: o.y, w: o.w, h: o.h }, o.x + o.y);
  }
  gLitter(g, { x: 120, y: 150, w: 4560, h: 2500 }, 420, 2701);
  gTufts(g, { x: 300, y: 900, w: 4200, h: 1700 }, 100, 2702, 30);
  for (const [px, py, rx, ry] of [[2180, 2180, 48, 18], [2640, 2360, 40, 16], [3080, 2320, 44, 18], [1840, 2260, 34, 13], [1420, 2020, 38, 15], [1180, 1860, 32, 13], [1180, 1250, 36, 14], [1560, 550, 40, 14], [2480, 560, 44, 15], [3400, 570, 36, 14], [3820, 900, 38, 15], [3920, 1560, 40, 15], [4060, 1760, 36, 14], [2160, 2470, 42, 16], [2780, 2530, 46, 16], [3450, 2200, 38, 14]] as const) {
    gPuddle(g, px, py, rx, ry, px + py, '#2a3a3c', 0.76);
  }
  gWarmStain(g, 2420, 1970, 180, 70, C.sodium, 0.2);
  gWarmStain(g, 2420, 1620, 260, 150, C.sodium, 0.14);
  gWarmStain(g, 1880, 860, 160, 80, C.warmWhite, 0.1);
  gWarmStain(g, 900, 1440, 120, 60, C.sodium, 0.18);
  gWarmStain(g, 1095, 1350, 80, 40, C.sodium, 0.16);
  gWarmStain(g, 2000, 448, 100, 46, C.amber, 0.24);
  gWarmStain(g, 3845, 2040, 160, 70, C.sodium, 0.16);

  // edge falloff & finish
  g.fillStyle = lin(g, 0, 0, 0, H, [[0, 'rgba(6,12,9,0.42)'], [0.1, 'rgba(6,12,9,0)'], [0.9, 'rgba(6,12,9,0)'], [1, 'rgba(6,12,9,0.44)']]);
  g.fillRect(0, 0, W, H);
  g.restore();
  gFinish(g, 2400, 1350, 2801);
  return cv;
}

/** Sea + tidal beach + surf for ch3 (shore runs from NE to SE; sea is east/south). */
function gSea(g: C2D, W: number, H: number, shore: Pt[], seed: number): void {
  const r = rng(seed * 29 + 7);
  g.save();
  // ---- sand & tidal flat on the land side (drawn first, sea overpaints seaward half) ----
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.strokeStyle = '#131510';
  g.lineWidth = 360;
  g.beginPath();
  traceSmooth(g, shore, false, 0.5);
  g.stroke();
  g.strokeStyle = '#7a6c4e';
  g.lineWidth = 310;
  g.beginPath();
  traceSmooth(g, shore, false, 0.5);
  g.stroke();
  g.strokeStyle = '#a08a60';
  g.lineWidth = 230;
  g.beginPath();
  traceSmooth(g, shore, false, 0.5);
  g.stroke();
  g.strokeStyle = '#6a5c40';
  g.lineWidth = 130;
  g.beginPath();
  traceSmooth(g, shore, false, 0.5);
  g.stroke();

  // ---- sea polygon ----
  const seaPts: Pt[] = [...shore, [W + 40, H + 40], [W + 40, shore[0][1] - 20]];
  const traceSea = (c: C2D) => traceSmooth(c, seaPts, true, 0.32);
  fillPath(g, traceSea, lin(g, 4300, 1200, 5000, 2800, [[0, '#1e4046'], [0.28, '#16343c'], [0.62, '#0f262e'], [1, '#08161b']]));
  clipTo(g, traceSea, (c) => {
    // shallow water band & turquoise shelf along the shore
    c.save();
    c.lineCap = 'round';
    c.lineJoin = 'round';
    c.strokeStyle = 'rgba(72,132,132,0.56)';
    c.lineWidth = 190;
    c.beginPath();
    traceSmooth(c, offsetPts(shore, -76), false, 0.5);
    c.stroke();
    c.strokeStyle = 'rgba(116,168,160,0.42)';
    c.lineWidth = 96;
    c.beginPath();
    traceSmooth(c, offsetPts(shore, -34), false, 0.5);
    c.stroke();
    c.restore();
    // depth gradient toward SE
    softEllipse(c, 4900, 2700, 520, 420, '#041014', 0.6);
    softEllipse(c, 4820, 1500, 340, 280, '#123038', 0.5);
    // wave streaks sweeping toward shore
    for (let i = 0; i < 180; i += 1) {
      const x = 4340 + r() * 700;
      const y = 1260 + r() * 1560;
      const len = 26 + r() * 86;
      const tilt = -0.32 + r() * 0.3;
      c.strokeStyle = `rgba(${150 + Math.floor(r() * 50)},${196 + Math.floor(r() * 30)},${190 + Math.floor(r() * 30)},${0.1 + r() * 0.26})`;
      c.lineWidth = 2 + r() * 4;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(x, y);
      c.quadraticCurveTo(x + len * 0.5 * Math.cos(tilt), y + len * 0.5 * Math.sin(tilt) - 6, x + len * Math.cos(tilt), y + len * Math.sin(tilt));
      c.stroke();
    }
    // surf bands: broken foam lines just off the beach
    for (const [d, wd, al] of [[14, 14, 0.78], [42, 10, 0.56], [86, 7, 0.36], [150, 5, 0.22]] as const) {
      const op = offsetPts(shore, -d);
      c.strokeStyle = `rgba(228,242,238,${al})`;
      c.lineWidth = wd;
      c.setLineDash([46 + r() * 40, 26 + r() * 26]);
      c.beginPath();
      traceSmooth(c, op, false, 0.5);
      c.stroke();
      c.setLineDash([]);
    }
    // foam blobs & whitecaps near the beach
    for (let i = 0; i < 46; i += 1) {
      const p = offsetPts(shore, -(12 + r() * 150))[Math.floor(r() * (shore.length + 200)) % offsetPts(shore, -40).length];
      if (!p) continue;
      softEllipse(c, p[0] + (r() - 0.5) * 40, p[1] + (r() - 0.5) * 30, 8 + r() * 22, 3 + r() * 6, '#e6f4f0', 0.34);
    }
    // amber dock-light reflections & boat berth water
    for (let i = 0; i < 16; i += 1) {
      softEllipse(c, 4300 + r() * 360, 2120 + r() * 120, 26 + r() * 40, 5 + r() * 5, C.sodium, 0.24);
      softEllipse(c, 4640 + r() * 240, 2160 + r() * 160, 20 + r() * 34, 4 + r() * 4, C.amber, 0.22);
    }
    // boat berth: darker water + wake ripples
    softEllipse(c, 4700, 2260, 240, 120, '#061216', 0.62);
    for (let i = 0; i < 4; i += 1) {
      c.strokeStyle = `rgba(220,238,234,${0.4 - i * 0.08})`;
      c.lineWidth = 5 - i;
      c.beginPath();
      c.ellipse(4700, 2260, 150 + i * 44, 62 + i * 18, 0.06, 0.2, Math.PI * 1.7);
      c.stroke();
    }
    // reflection of the crane / boats near the pier
    for (let i = 0; i < 7; i += 1) softEllipse(c, 4250 + i * 26, 2210 + r() * 40, 10 + r() * 16, 3 + r() * 3, '#0a1416', 0.5);
    noiseOver(c, 4200, 1200, 820, 1620, { seed: seed + 3, alpha: 0.3, scale: 3.4, cells: 4 });
  });
  // crisp foam lip along the shoreline
  g.save();
  g.lineCap = 'round';
  g.strokeStyle = 'rgba(12,16,14,0.62)';
  g.lineWidth = 26;
  g.beginPath();
  traceSmooth(g, shore, false, 0.5);
  g.stroke();
  g.strokeStyle = 'rgba(224,240,236,0.72)';
  g.lineWidth = 12;
  g.setLineDash([62, 22, 28, 18, 80, 26]);
  g.beginPath();
  traceSmooth(g, shore, false, 0.5);
  g.stroke();
  g.setLineDash([]);
  g.strokeStyle = 'rgba(244,252,250,0.6)';
  g.lineWidth = 5;
  g.setLineDash([24, 40, 54, 30]);
  g.beginPath();
  traceSmooth(g, offsetPts(shore, -16), false, 0.5);
  g.stroke();
  g.setLineDash([]);
  g.restore();

  // ---- beach details on the land side ----
  const land = offsetPts(shore, 62);
  g.save();
  // wet-sand sheen and drift lines
  for (let i = 0; i < 26; i += 1) {
    const p = land[Math.floor(r() * land.length)] ?? [4400, 2100];
    softEllipse(g, p[0] - 20 + (r() - 0.5) * 80, p[1] - 12 + (r() - 0.5) * 80, 30 + r() * 46, 10 + r() * 14, i % 3 === 0 ? '#c4b48a' : '#4a3e2a', 0.3);
  }
  // pebbles & shells
  for (let i = 0; i < 90; i += 1) {
    const p = offsetPts(shore, 30 + r() * 150)[Math.floor(r() * 200) % offsetPts(shore, 80).length] ?? [4400, 2100];
    const pr = 3 + r() * 7;
    fillPath(g, (c) => traceBlob(c, p[0] + (r() - 0.5) * 100, p[1] + (r() - 0.5) * 80, pr, pr * 0.7, i, 0.2, 7), r() > 0.5 ? '#b8b09a' : '#6d6858');
    softEllipse(g, p[0] - pr * 0.3, p[1] - pr * 0.3, pr * 0.5, pr * 0.3, '#f2eedc', 0.42);
  }
  // seaweed / kelp clumps & driftwood shadows near the high-tide line
  for (let i = 0; i < 12; i += 1) {
    const p = offsetPts(shore, 96 + r() * 40)[Math.floor(r() * 200) % offsetPts(shore, 110).length] ?? [4400, 2100];
    const sx = p[0] + (r() - 0.5) * 60;
    const sy = p[1] + (r() - 0.5) * 50;
    for (let k = 0; k < 5; k += 1) {
      g.strokeStyle = k % 2 ? 'rgba(52,74,38,0.86)' : 'rgba(84,98,48,0.82)';
      g.lineWidth = 5 + r() * 4;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(sx, sy);
      g.quadraticCurveTo(sx + 14 + r() * 16, sy - 8 + r() * 16, sx + 28 + r() * 24, sy + (r() - 0.5) * 18);
      g.stroke();
    }
  }
  // tidal pool / wet streak near the shore
  for (let i = 0; i < 8; i += 1) {
    const p = offsetPts(shore, 46)[Math.floor(r() * 200) % offsetPts(shore, 56).length] ?? [4400, 2100];
    gPuddle(g, p[0] - 16 + (r() - 0.5) * 60, p[1] - 10 + (r() - 0.5) * 60, 22 + r() * 26, 8 + r() * 8, seed + i, '#2e4a4c', 0.66);
  }
  // footprints along the beach near the dock (people reached the boat)
  gPrints(g, offsetPts(shore, 84).slice(-8), 9, seed + 51, 'boot', 0.42);
  g.restore();
  void W;
  void H;
}

/* ------------------------------- Ch3 ground ------------------------------- */

function groundCh3(): ArtCanvas {
  const W = 5000;
  const H = 2800;
  const [cv, g] = makeCanvas(2500, 1400);
  g.save();
  g.scale(0.5, 0.5);

  // ---- 1. base coastal forest floor ----
  g.fillStyle = lin(g, 0, 0, 0, H, [[0, '#1a271b'], [0.34, '#1f2d1c'], [0.68, '#252b1a'], [1, '#171f14']]);
  g.fillRect(0, 0, W, H);
  noiseOver(g, 0, 0, W, H, { seed: 501, alpha: 0.52, scale: 9, cells: 3 });
  noiseOver(g, 0, 0, W, H, { seed: 502, alpha: 0.34, scale: 3.4, cells: 4 });
  for (let i = 0; i < 28; i += 1) {
    const r = rng(510 + i);
    softEllipse(g, r() * W, r() * H, 200 + r() * 360, 120 + r() * 220, i % 3 === 0 ? '#2e3a22' : i % 3 === 1 ? '#2a2618' : '#182a1c', 0.42);
  }
  gLitter(g, { x: 0, y: 0, w: W, h: H }, 520, 515, ['#5a4a2c', '#3d3520', '#6d5a32', '#2e3a20', '#4a3a22']);

  // ---- 2. forest blocks & sea ----
  gForestMass(g, forestRects('ch3'), 3400, { dark: 0.94 });
  const shore: Pt[] = [[4500, 1300], [4440, 1600], [4400, 1900], [4380, 2150], [4430, 2380], [4560, 2560], [4780, 2760]];
  // coast rocks & shoals first (under the sea's shoreline edge)
  for (const o of MAPS.ch3.obstacles) {
    if (o.tag === 'coast-rock' || o.tag === 'rock' || o.tag === 'boulder') {
      const cx = o.x + o.w / 2;
      const cy = o.y + o.h / 2;
      const rr = Math.max(o.w, o.h) * 0.62;
      fillPath(g, (c) => traceBlob(c, cx, cy, rr, rr * 0.68, cx + cy, 0.22, 12), lin(g, cx - rr, cy - rr, cx + rr, cy + rr, [[0, '#3a4440'], [0.45, '#242e2c'], [1, '#0c1212']]));
      for (let k = 0; k < 4; k += 1) {
        const r2 = rng(o.x + o.y + k);
        const px = cx + (r2() - 0.5) * rr * 1.2;
        const py = cy + (r2() - 0.5) * rr * 0.7;
        const pr = rr * (0.3 + r2() * 0.3);
        fillPath(g, (c) => traceBlob(c, px, py - pr * 0.3, pr, pr * 0.66, px + k, 0.2, 9), lin(g, px - pr, py - pr, px + pr, py + pr, [[0, '#9aa49a'], [0.42, '#5c6660'], [0.78, '#2a3331'], [1, '#0e1413']]));
        softEllipse(g, px - pr * 0.3, py - pr * 0.5, pr * 0.46, pr * 0.26, '#e6ead8', 0.44);
        softEllipse(g, px + pr * 0.1, py + pr * 0.2, pr * 0.7, pr * 0.34, C.moss, 0.42);
      }
    }
  }
  gSea(g, W, H, shore, 3500);

  // ---- 3. open grass & herbivore paddock ----
  gMeadow(g, { x: 1180, y: 2160, w: 960, h: 440 }, 3510, { tone: 'lush', tufts: 36 });
  gMeadow(g, { x: 830, y: 1980, w: 380, h: 360 }, 3511, { tone: 'grazed', tufts: 10 });
  gMeadow(g, { x: 2380, y: 2300, w: 380, h: 280 }, 3512, { tone: 'grazed', tufts: 8 });
  gMeadow(g, { x: 3600, y: 1560, w: 300, h: 280 }, 3513, { tone: 'grazed', tufts: 8 });

  // ---- 4. arena: churned mud & torn grass (2250–3280 × 1030–1900) ----
  {
    const arenaPts = rectBlobPts({ x: 2250, y: 1030, w: 1030, h: 880 }, 3520, 46, 70, 5);
    const traceArena = (c: C2D) => traceSmooth(c, arenaPts, true, 0.45);
    // grass fringe blending the arena into the meadow
    for (let i = 0; i < 30; i += 1) {
      const r = rng(3515 + i);
      const a = r() * Math.PI * 2;
      softEllipse(g, 2765 + Math.cos(a) * (490 + r() * 80), 1470 + Math.sin(a) * (420 + r() * 60), 60 + r() * 70, 34 + r() * 40, i % 2 ? '#4e542e' : '#3a4026', 0.72);
    }
    fillPath(g, traceArena, lin(g, 2250, 1030, 3280, 1900, [[0, '#41462c'], [0.34, '#3a3a26'], [0.66, '#35301f'], [1, '#2a2618']]));
    clipTo(g, traceArena, (c) => {
      noiseOver(c, 2230, 1010, 1070, 920, { seed: 3521, alpha: 0.48, scale: 3.2, cells: 4 });
      noiseOver(c, 2230, 1010, 1070, 920, { seed: 3522, alpha: 0.34, scale: 1.2, cells: 5 });
      for (let i = 0; i < 26; i += 1) {
        const r = rng(3530 + i);
        const x = 2290 + r() * 950;
        const y = 1070 + r() * 790;
        softEllipse(c, x, y, 50 + r() * 100, 26 + r() * 50, i % 3 === 0 ? '#565c34' : i % 3 === 1 ? '#2c2618' : '#433c24', 0.46);
      }
      // surviving grass tufts
      for (let i = 0; i < 24; i += 1) {
        const r = rng(3560 + i);
        grassBlades(c, 2300 + r() * 930, 1070 + r() * 780, 36, 9, 34 + r() * 22, 3570 + i, ['#5c6a3a', '#6f7a42', '#4a5630', '#8a8a50'], { lw: 4.4, alpha: 0.82 });
      }
      // central mud pit & puddles
      softEllipse(c, 2720, 1500, 220, 150, '#241f14', 0.68);
      gPuddle(c, 2700, 1492, 176, 96, 3531, '#2c3a34', 0.86);
      gPuddle(c, 2620, 1560, 76, 42, 3532, '#28342c', 0.74);
      gPuddle(c, 2860, 1430, 64, 34, 3533, '#28342c', 0.7);
      // wreck truck debris & drag marks near (2480, 1350)
      softEllipse(c, 2490, 1380, 150, 84, '#241e14', 0.62);
      for (let i = 0; i < 10; i += 1) {
        const r = rng(3540 + i);
        const px = 2430 + r() * 200;
        const py = 1400 + r() * 120;
        fillPath(c, (p) => traceBlob(p, px, py, 8 + r() * 14, 5 + r() * 8, px, 0.2, 8), i % 2 ? '#6d6858' : '#3a3c34');
      }
      // scorch / blast marks near the sandbags & barricades
      for (const [sx, sy, sr] of [[3070, 1420, 46], [2270, 1830, 40], [3180, 1860, 44], [2900, 1650, 36]] as const) {
        softEllipse(c, sx, sy, sr, sr * 0.6, '#0e0c08', 0.6);
        softEllipse(c, sx - sr * 0.2, sy - sr * 0.2, sr * 0.5, sr * 0.3, '#4a3a20', 0.4);
      }
      // scattered shell casings / debris
      for (let i = 0; i < 16; i += 1) {
        const r = rng(3550 + i);
        const x = 2300 + r() * 900;
        const y = 1080 + r() * 760;
        c.fillStyle = r() > 0.5 ? 'rgba(214,176,90,0.8)' : 'rgba(60,60,52,0.8)';
        c.beginPath();
        c.ellipse(x, y, 5 + r() * 4, 2 + r() * 2, r() * 3, 0, Math.PI * 2);
        c.fill();
      }
    });
  }
  // T-Rex brawl route: arena → south gap → dock road → dock
  gTrample(g, [[2700, 1320], [2580, 1420], [2460, 1520], [2480, 1650], [2520, 1760], [2640, 1880], [2760, 1980], [2760, 2080], [2900, 2110], [3180, 2120], [3480, 2100], [3570, 1960]], 112, 3581, { claws: true });
  gTrample(g, [[2520, 1760], [2700, 1700], [2900, 1660], [3060, 1560], [3120, 1440]], 88, 3582, { claws: true, tint: '#3d3422' });

  // ---- 5. clearings & yards ----
  // entry yard (west, before perimeter gate)
  gClearing(g, 470, 1600, 290, 300, 3601, { base: '#6a5c40', edge: '#1c1810', lit: '#8a7852', texture: 0.42, grass: 8, pebbles: 10 });
  // perimeter gate apron
  gPad(g, { x: 700, y: 1490, w: 150, h: 170 }, 'gravel', 3602, { round: 10 });
  // maintenance yard
  gClearing(g, 1160, 1560, 370, 310, 3603, { base: '#6c5e44', edge: '#1c1810', lit: '#8c7a56', texture: 0.42, grass: 6, pebbles: 12 });
  gPad(g, { x: 860, y: 1510, w: 642, h: 130 }, 'concrete', 3604, { round: 10 });
  gPad(g, { x: 880, y: 1336, w: 380, h: 180 }, 'gravel', 3605, { round: 10 });
  for (const [cx, cy, cw, ch, sd] of [[1386, 1368, 130, 110, 3606], [1426, 1588, 130, 110, 3607]] as const) {
    gPad(g, { x: cx, y: cy, w: cw, h: ch }, 'concrete', sd, { round: 8, edge: false });
  }
  // fuel area stains
  softEllipse(g, 1370, 1480, 90, 50, '#1e1c14', 0.56);
  softEllipse(g, 1360, 1470, 44, 20, '#3a3022', 0.44);
  // lure station clearing
  gClearing(g, 1840, 1300, 250, 240, 3611, { base: '#6c5c40', edge: '#1c1810', lit: '#8c7650', texture: 0.42, grass: 6, pebbles: 10 });
  gPad(g, { x: 1802, y: 1052, w: 100, h: 80 }, 'concrete', 3612, { round: 10 });
  gPad(g, { x: 1690, y: 1210, w: 110, h: 90 }, 'gravel', 3613, { round: 10 });
  gPad(g, { x: 1610, y: 1372, w: 104, h: 76 }, 'gravel', 3614, { round: 10 });
  gPad(g, { x: 1950, y: 1480, w: 130, h: 120 }, 'dirt', 3615, { round: 14 });
  // broadcast tower field
  gPad(g, { x: 2880, y: 580, w: 380, h: 240 }, 'gravel', 3621, { round: 18 });
  gPad(g, { x: 2998, y: 590, w: 84, h: 76 }, 'concrete', 3622, { round: 8 });
  // dock yard (concrete / asphalt hardstand)
  gPad(g, { x: 3520, y: 1850, w: 870, h: 560 }, 'concrete', 3631, { round: 20 });
  gPad(g, { x: 3520, y: 1850, w: 330, h: 260 }, 'asphalt', 3632, { round: 16 });
  gPad(g, { x: 3700, y: 1830, w: 294, h: 194 }, 'concrete', 3633, { round: 10, edge: false });
  gPad(g, { x: 4230, y: 1920, w: 110, h: 110 }, 'concrete', 3634, { round: 8, edge: false });
  gPad(g, { x: 4110, y: 1900, w: 100, h: 84 }, 'dirt', 3635, { round: 10, edge: false });
  for (const [cx, cy, cw, ch, sd] of [[3540, 2230, 150, 130, 3636], [3860, 2270, 140, 120, 3637], [4080, 2290, 150, 130, 3638]] as const) {
    gPad(g, { x: cx, y: cy, w: cw, h: ch }, 'asphalt', sd, { round: 8, edge: false });
  }
  // dock road hardstand + pier deck + hazard markings
  gPad(g, { x: 3500, y: 2020, w: 1050, h: 180 }, 'asphalt', 3641, { round: 18 });
  {
    // yellow edge markings & hazard lines at the dock gate
    g.save();
    g.strokeStyle = 'rgba(230,190,70,0.62)';
    g.lineWidth = 9;
    g.setLineDash([44, 30]);
    g.beginPath();
    g.moveTo(3550, 2040);
    g.lineTo(4480, 2040);
    g.stroke();
    g.setLineDash([]);
    hazardStripes(g, 4090, 2126, 100, 34, 16, '#d9b040', '#14140f', 0.86);
    hazardStripes(g, 4192, 2082, 26, 150, 16, '#d9b040', '#14140f', 0.86);
    // oil stains & tyre marks in the yard
    for (let i = 0; i < 14; i += 1) {
      const r = rng(3642 + i);
      const px = 3580 + r() * 780;
      const py = 1900 + r() * 480;
      softEllipse(g, px, py, 26 + r() * 50, 14 + r() * 22, i % 2 ? '#12130f' : '#242822', 0.42);
      softEllipse(g, px - 10, py - 5, 14 + r() * 16, 5 + r() * 7, '#5a6e70', 0.2);
    }
    g.restore();
  }
  // pier deck (timber, wet) under the dock_pier prop, x 4200–4660, y 2080–2220
  gDeck(g, { x: 4200, y: 2080, w: 460, h: 140 }, 3651, { color: 'wet', shadow: true });
  // pier posts in the water
  for (let i = 0; i < 6; i += 1) {
    const px = 4230 + i * 78;
    for (const py of [2088, 2212]) {
      fillPath(g, (c) => traceEllipse(c, px, py, 16, 12), lin(g, 0, py - 12, 0, py + 12, [[0, '#5a4a30'], [0.5, '#33281a'], [1, '#120e09']]));
      strokeTrace(g, (c) => traceEllipse(c, px, py, 16, 12), 'rgba(6,8,6,0.9)', 3, 1);
      softEllipse(g, px + 4, py + 12, 22, 8, '#0a1416', 0.5);
    }
  }
  // boat berth wake & mooring posts
  softEllipse(g, 4700, 2258, 120, 40, '#061216', 0.6);
  for (const [mx, my] of [[4660, 2170], [4672, 2300]] as const) {
    fillPath(g, (c) => traceEllipse(c, mx, my, 15, 11), lin(g, 0, my - 11, 0, my + 11, [[0, '#6d5a38'], [0.5, '#3a2e1c'], [1, '#140f09']]));
    strokeTrace(g, (c) => traceEllipse(c, mx, my, 15, 11), 'rgba(6,8,6,0.9)', 3, 1);
    softEllipse(g, mx + 3, my + 10, 20, 7, '#0a1416', 0.46);
  }

  // ---- 6. perimeter & arena electric fence scars ----
  for (const rc of fenceRects('ch3')) {
    const pad = 16;
    const isArena = rc.x > 2150 && rc.x < 3350 && rc.y > 950 && rc.y < 1960;
    fillPath(g, (c) => traceRound(c, rc.x - pad, rc.y - pad, rc.w + pad * 2, rc.h + pad * 2, 10), isArena ? 'rgba(24,20,13,0.86)' : 'rgba(22,19,13,0.78)');
    fillPath(g, (c) => traceRound(c, rc.x - 6, rc.y - 6, rc.w + 12, rc.h + 12, 6), isArena ? 'rgba(92,80,52,0.74)' : 'rgba(82,74,52,0.62)');
    hazardStripes(g, rc.x, rc.y + (rc.h > rc.w ? rc.w * 0.34 : rc.h * 0.34), rc.w, rc.h > rc.w ? rc.w * 0.32 : rc.h * 0.32, 14, '#b89a3c', '#1a1810', 0.46);
  }

  // ---- 7. paths (matches maps.ts trailRects) ----
  gPath(g, [[430, 1560], [600, 1570], [754, 1570], [900, 1580], [1050, 1580], [1220, 1580], [1400, 1560], [1540, 1500], [1660, 1420], [1760, 1360]], 196, 'gravel', 3701, { puddles: 6, prints: 'boot' });
  gPath(g, [[1840, 1480], [1860, 1650], [1900, 1780], [2040, 1980], [2300, 2070], [2750, 2120], [3150, 2100], [3480, 2070]], 196, 'dirt', 3702, { puddles: 8, prints: 'boot', road: true });
  gPath(g, [[3480, 2070], [3660, 2080], [3860, 2120], [4050, 2140], [4130, 2150], [4260, 2150]], 206, 'asphalt', 3703, { puddles: 4, lane: true, road: true });
  gPath(g, [[1850, 1150], [1950, 1040], [2000, 950], [2200, 870], [2600, 830], [2880, 810], [3010, 760]], 184, 'trail', 3704, { puddles: 4, prints: 'boot' });
  gPath(g, [[3260, 800], [3450, 900], [3580, 1080], [3640, 1300], [3660, 1560], [3640, 1800], [3650, 1960], [3700, 2080]], 178, 'gravel', 3705, { puddles: 4, prints: 'boot' });
  gPath(g, [[2080, 2080], [1980, 2220], [1840, 2320], [1700, 2380]], 170, 'trail', 3706, { puddles: 3, prints: 'hoof' });
  gPath(g, [[900, 1380], [900, 1580]], 164, 'gravel', 3707, { puddles: 2, prints: 'boot' });
  gPath(g, [[1760, 1360], [1786, 1240], [1800, 1130]], 164, 'gravel', 3708, { puddles: 2 });
  gPath(g, [[1800, 1120], [1830, 1090], [1850, 1130]], 120, 'gravel', 3709, { puddles: 1 });
  gPath(g, [[2860, 815], [2990, 760], [3010, 720], [3030, 670]], 140, 'gravel', 3710, { puddles: 1 });
  gPath(g, [[1650, 2380], [1520, 2440], [1380, 2430]], 130, 'trail', 3711, { puddles: 2, prints: 'hoof' });

  // ---- 8. tyre tracks, prints, puddles, debris ----
  gTires(g, [[470, 1840], [560, 1760], [640, 1680], [700, 1620]], 78, 3721, 0.44);
  gTires(g, [[1000, 1880], [960, 1740], [900, 1620], [880, 1560]], 78, 3722, 0.42);
  gTires(g, [[2480, 2020], [2640, 2080], [2820, 2120]], 78, 3723, 0.4);
  gTires(g, [[3760, 2300], [3840, 2200], [3860, 2100]], 80, 3724, 0.42);
  gTires(g, [[3990, 2000], [4060, 1980], [4230, 2060]], 80, 3725, 0.42);
  gTires(g, [[2920, 700], [3040, 690], [3100, 660]], 76, 3726, 0.34);
  // herbivore prints in the paddock
  gPrints(g, [[1260, 2240], [1420, 2320], [1600, 2380], [1800, 2420], [1980, 2470]], 16, 3731, 'hoof', 0.46);
  gPrints(g, [[1350, 2520], [1560, 2500], [1800, 2540]], 8, 3732, 'hoof', 0.4);
  // raptor trail around the arena nest (3080, 1680)
  gTrample(g, [[3120, 1760], [3080, 1700], [3020, 1660], [2940, 1640]], 78, 3733, { claws: false, tint: '#3a3424' });
  gPrints(g, [[3120, 1760], [3070, 1700], [3000, 1660]], 9, 3734, 'raptor', 0.5);
  // dilo trail near maintenance nest (1380, 1780)
  gTrample(g, [[1340, 1720], [1380, 1770], [1440, 1800]], 78, 3735, { claws: false, tint: '#383a26' });

  // ---- 9. scatter details ----
  for (const o of MAPS.ch3.obstacles) {
    if (o.tag === 'rock' || o.tag === 'boulder') gRockPatch(g, { x: o.x, y: o.y, w: o.w, h: o.h }, o.x + o.y);
  }
  gLitter(g, { x: 120, y: 150, w: 4400, h: 2500 }, 480, 3741);
  gTufts(g, { x: 250, y: 1000, w: 4200, h: 1750 }, 110, 3742, 34);
  for (const [px, py, rx, ry] of [[560, 1550, 40, 15], [880, 1600, 36, 14], [1120, 1480, 44, 18], [1600, 1620, 42, 16], [1900, 1680, 38, 14], [2040, 1930, 44, 17], [2400, 2060, 46, 18], [3000, 2140, 44, 16], [3380, 2120, 42, 16], [3660, 2000, 36, 14], [3820, 1900, 40, 15], [3960, 2100, 34, 14], [2190, 1700, 36, 14], [2600, 1300, 40, 16], [3200, 1700, 38, 15]] as const) {
    gPuddle(g, px, py, rx, ry, px + py, '#2a3a3c', 0.76);
  }
  gWarmStain(g, 754, 1580, 130, 60, C.sodium, 0.2);
  gWarmStain(g, 1070, 1520, 160, 70, C.sodium, 0.22);
  gWarmStain(g, 1850, 1360, 140, 66, C.sodium, 0.22);
  gWarmStain(g, 2180, 1230, 100, 46, C.red, 0.18);
  gWarmStain(g, 3060, 660, 100, 46, C.red, 0.2);
  gWarmStain(g, 3845, 2050, 170, 74, C.sodium, 0.24);
  gWarmStain(g, 4300, 2010, 110, 50, C.warmWhite, 0.18);
  gWarmStain(g, 4400, 2180, 150, 60, C.amber, 0.2);
  gWarmStain(g, 2436, 1520, 160, 70, C.amber, 0.14);

  // edge falloff & finish
  g.fillStyle = lin(g, 0, 0, 0, H, [[0, 'rgba(6,12,9,0.42)'], [0.1, 'rgba(6,12,9,0)'], [0.9, 'rgba(6,12,9,0)'], [1, 'rgba(6,12,9,0.44)']]);
  g.fillRect(0, 0, W, H);
  g.restore();
  gFinish(g, 2500, 1400, 3801);
  return cv;
}

/* ================================================================== */
/* 12. PERIMETER / LURE / DOCK (13)                                    */
/* ================================================================== */

prop('lure_tower', 520, 740, (ctx, w, h) => {
  const baseY = h * 0.92;
  contactShadow(ctx, 260, baseY - 8, 170, 26, 0.64);
  // concrete base pad
  fillPath(ctx, (c) => traceRound(c, 150, baseY - 56, 220, 56, 10), lin(ctx, 0, baseY - 56, 0, baseY, [[0, '#9aa49c'], [0.26, '#6e7972'], [0.62, '#3d4843'], [0.86, '#202825'], [1, '#0c1110']]));
  clipTo(ctx, (c) => traceRound(c, 150, baseY - 56, 220, 56, 10), (c) => {
    noiseOver(c, 148, baseY - 58, 224, 60, { seed: 411, alpha: 0.4, scale: 1.3, cells: 5 });
    hazardStripes(c, 152, baseY - 26, 216, 16, 12, '#c9a53a', '#14140f', 0.88);
    for (let i = 0; i < 5; i += 1) softEllipse(c, 180 + i * 40, baseY - 42, 18, 6, C.moss, 0.5);
  });
  strokeTrace(ctx, (c) => traceRound(c, 150, baseY - 56, 220, 56, 10), 'rgba(5,8,7,0.94)', 4, 1);
  // guy wires
  for (const [gx, gy] of [[60, baseY - 12], [460, baseY - 12], [110, baseY - 2]] as const) {
    ctx.strokeStyle = 'rgba(5,9,8,0.9)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(252, 160);
    ctx.lineTo(gx, gy);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(170,186,178,0.66)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(252, 160);
    ctx.lineTo(gx, gy);
    ctx.stroke();
    fillPath(ctx, (c) => traceRound(c, gx - 12, gy - 7, 24, 12, 4), lin(ctx, 0, gy - 7, 0, gy + 5, [[0, '#7d8c87'], [1, '#1c2423']]));
    strokeTrace(ctx, (c) => traceRound(c, gx - 12, gy - 7, 24, 12, 4), 'rgba(6,9,8,0.9)', 2.4, 1);
  }
  // lattice mast (tapers from base ~ 190 wide to ~ 56 at top)
  const legL: Pt[] = [[178, baseY - 48], [194, 420], [212, 230], [226, 96]];
  const legR: Pt[] = [[342, baseY - 48], [326, 420], [308, 230], [294, 96]];
  const mastAt = (y: number) => {
    const t = clamp((baseY - 48 - y) / (baseY - 48 - 96), 0, 1);
    return [lerp(180, 226, t), lerp(340, 294, t)];
  };
  // cross bracing
  const levels = [baseY - 52, 560, 470, 386, 310, 242, 180, 128, 96];
  for (let i = 0; i < levels.length - 1; i += 1) {
    const y0 = levels[i];
    const y1 = levels[i + 1];
    const [xl0, xr0] = mastAt(y0);
    const [xl1, xr1] = mastAt(y1);
    for (const [ax, bx] of [[xl0, xr1], [xr0, xl1]] as const) {
      const t = tubeEdges([[ax, y0], [bx, y1]], 4.4, 3.6, 4);
      fillPath(ctx, (c) => traceEdges(c, t.l, t.r), lin(ctx, 150, 0, 370, 0, [[0, '#1a2221'], [0.35, '#4a5856'], [0.55, '#98a8a2'], [0.78, '#3d4a47'], [1, '#141b1a']]));
      strokeTrace(ctx, (c) => traceEdges(c, t.l, t.r), 'rgba(5,8,7,0.9)', 2.2, 1);
      wetLine(ctx, [[ax, y0], [bx, y1]], 'rgba(236,244,240,0.42)', 1.8, 0.5);
    }
    const h = tubeEdges([[xl0, y0], [xr0, y0]], 3.8, 3.8, 4);
    fillPath(ctx, (c) => traceEdges(c, h.l, h.r), '#33403d');
  }
  // main legs
  for (const [pts, sd] of [[legL, 3], [legR, 4]] as const) {
    const t = tubeEdges(pts, 12, 7, 10);
    fillPath(ctx, (c) => traceEdges(c, t.l, t.r), lin(ctx, 160, 0, 360, 0, [[0, '#0c1110'], [0.26, '#3d4a47'], [0.48, '#a8b6b0'], [0.66, '#5c6b67'], [0.86, '#2c3735'], [1, '#080c0b']]));
    clipTo(ctx, (c) => traceEdges(c, t.l, t.r), (c) => {
      for (let k = 0; k < 3; k += 1) {
        if (k % 2 === 0) {
          c.fillStyle = 'rgba(190,52,36,0.84)';
          c.fillRect(170, 300 + k * 92 + sd * 10, 190, 26);
        }
      }
      rustPatch(c, 200, baseY - 140, 12, 30, 420 + sd, 0.82);
      rustPatch(c, 316, 350 + sd * 20, 10, 22, 423 + sd, 0.72);
      noiseOver(c, 160, 80, 200, baseY - 130, { seed: 425 + sd, alpha: 0.38, scale: 1.2, cells: 5 });
      wetLine(c, [[188, baseY - 70], [200, 380], [220, 130]], 'rgba(240,246,240,0.56)', 2.6, 0.64);
    });
    strokeTrace(ctx, (c) => traceEdges(c, t.l, t.r), 'rgba(5,8,7,0.94)', 3, 1);
  }
  // ---- horn speaker arrays (facing out/left-right) ----
  const horn = (hx: number, hy: number, ang: number, len: number, wide: number, seed: number) => {
    ctx.save();
    ctx.translate(hx, hy);
    ctx.rotate(ang);
    // bracket
    fillPath(ctx, (c) => traceRound(c, -16, -8, 26, 16, 4), lin(ctx, 0, -8, 0, 8, [[0, '#8a9a94'], [0.5, '#3d4a47'], [1, '#101615']]));
    // horn cone
    const conePts: Pt[] = [[0, -wide * 0.26], [len * 0.72, -wide * 0.34], [len, -wide * 0.62], [len + 8, 0], [len, wide * 0.62], [len * 0.72, wide * 0.34], [0, wide * 0.26]];
    fillPath(ctx, (c) => traceSmooth(c, conePts, true, 0.28), lin(ctx, 0, -wide * 0.6, len, wide * 0.6, [[0, '#d2dbd6'], [0.24, '#a8b6b0'], [0.5, '#7d8c87'], [0.74, '#4a5856'], [0.9, '#2c3735'], [1, '#141b1a']]));
    clipTo(ctx, (c) => traceSmooth(c, conePts, true, 0.28), (c) => {
      // ribbing & wet
      for (let i = 1; i < 4; i += 1) {
        c.strokeStyle = 'rgba(10,14,13,0.5)';
        c.lineWidth = 3;
        c.beginPath();
        c.ellipse(len * (0.2 + i * 0.2), 0, 4 + i * 2, wide * (0.28 + i * 0.1), 0, 0, Math.PI * 2);
        c.stroke();
      }
      softEllipse(c, len * 0.46, -wide * 0.3, len * 0.28, wide * 0.12, '#fffbe8', 0.42);
      rustPatch(c, len * 0.72, wide * 0.3, len * 0.16, wide * 0.16, seed, 0.68);
      noiseOver(c, -6, -wide, len + 20, wide * 2, { seed: seed + 3, alpha: 0.34, scale: 1.1, cells: 5 });
    });
    // mouth rim
    fillPath(ctx, (c) => traceEllipse(c, len + 4, 0, wide * 0.22, wide * 0.64), lin(ctx, 0, -wide * 0.64, 0, wide * 0.64, [[0, '#3d4a47'], [0.35, '#0c1110'], [0.62, '#141b1a'], [1, '#2c3735']]));
    strokeTrace(ctx, (c) => traceEllipse(c, len + 4, 0, wide * 0.22, wide * 0.64), 'rgba(5,8,7,0.94)', 3.4, 1);
    // inner throat
    fillPath(ctx, (c) => traceEllipse(c, len + 8, 0, wide * 0.13, wide * 0.42), rad(ctx, len + 10, 0, 1, wide * 0.46, [[0, '#050807'], [0.6, '#141b1a'], [1, '#2c3735']]));
    strokeTrace(ctx, (c) => traceSmooth(c, conePts, true, 0.28), 'rgba(5,8,7,0.94)', 3.4, 1);
    ctx.restore();
  };
  horn(236, 300, Math.PI + 0.16, 92, 62, 431);
  horn(286, 300, 0.16, 92, 62, 432);
  horn(238, 220, Math.PI + 0.3, 82, 56, 433);
  horn(284, 220, 0.3, 82, 56, 434);
  // upper horn pair
  horn(240, 164, Math.PI + 0.2, 70, 48, 435);
  horn(282, 164, 0.2, 70, 48, 436);
  // cable runs down the mast
  drawRope(ctx, [[310, 300], [324, 380], [316, 470], [330, 560], [318, baseY - 56]], 5.4, 4.6, '#141b1a', { hi: '#6d7c78', dark: '#050807', twist: true, seed: 441 });
  drawRope(ctx, [[210, 290], [196, 380], [208, 470], [194, 560], [206, baseY - 56]], 5, 4.2, '#141b1a', { hi: '#6d7c78', dark: '#050807', twist: true, seed: 442 });
  // dishes
  ctx.save();
  ctx.translate(340, 430);
  ctx.rotate(0.42);
  fillPath(ctx, (c) => traceEllipse(c, 0, 0, 18, 34), lin(ctx, -18, 0, 18, 0, [[0, '#c8d2cc'], [0.4, '#7d8c87'], [0.76, '#3d4a47'], [1, '#141b1a']]));
  strokeTrace(ctx, (c) => traceEllipse(c, 0, 0, 18, 34), 'rgba(5,8,7,0.94)', 3, 1);
  fillPath(ctx, (c) => traceEllipse(c, -7, 0, 10, 24), rad(ctx, -10, -4, 1, 24, [[0, '#f4f0dc'], [0.45, '#b8b29a'], [1, '#4a5754']]));
  ctx.strokeStyle = '#2c3735';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(-7, 0);
  ctx.lineTo(-32, 0);
  ctx.stroke();
  ctx.restore();
  // ---- control cabinet at the base ----
  fillPath(ctx, (c) => traceRound(c, 330, baseY - 128, 86, 76, 7), lin(ctx, 330, 0, 416, 0, [[0, '#8a9a94'], [0.26, '#4a5856'], [0.62, '#2c3735'], [0.86, '#161d1c'], [1, '#070a0a']]));
  clipTo(ctx, (c) => traceRound(c, 330, baseY - 128, 86, 76, 7), (c) => {
    fillPath(c, (p) => traceRound(p, 338, baseY - 120, 44, 26, 4), '#0c1414');
    textAt(c, 'LURE', 360, baseY - 111, 9, '#8ff2c0', { font: 'Menlo,monospace', weight: 700, spacing: 0.8 });
    softEllipse(c, 360, baseY - 112, 26, 10, '#8ff2c0', 0.34);
    for (let i = 0; i < 3; i += 1) {
      fillPath(c, (p) => traceEllipse(p, 344 + i * 16, baseY - 82, 5, 5), rad(c, 342 + i * 16, baseY - 84, 0.4, 7, [[0, '#fffbe8'], [0.45, i === 0 ? '#7fe0a0' : i === 1 ? C.amber : C.red], [1, '#3a1a0c']]));
      glow(c, 344 + i * 16, baseY - 82, 12, i === 0 ? '#7fe0a0' : i === 1 ? C.amber : C.red, 0.5);
    }
    hazardStripes(c, 332, baseY - 66, 82, 12, 9, '#c9a53a', '#14140f', 0.86);
    rustPatch(c, 400, baseY - 70, 10, 12, 443, 0.74);
    noiseOver(c, 328, baseY - 130, 90, 80, { seed: 444, alpha: 0.36, scale: 1.1, cells: 5 });
  });
  strokeTrace(ctx, (c) => traceRound(c, 330, baseY - 128, 86, 76, 7), 'rgba(5,8,7,0.94)', 3.2, 1);
  // warning sign on the cabinet
  parkSign(ctx, 338, baseY - 146, 70, 30, {
    bg: '#d9b03c', border: '#14150f', seed: 445, rust: 0.4,
    lines: [{ text: '诱饵广播', size: 11, y: 15, font: F_CN_SERIF, color: '#14150f', weight: 800 }],
  });
  // top platform: beacon + antennas + warning lights
  fillPath(ctx, (c) => traceRound(c, 204, 80, 112, 22, 6), lin(ctx, 0, 80, 0, 102, [[0, '#a8b6b0'], [0.35, '#4a5856'], [0.72, '#232d2b'], [1, '#0c1110']]));
  strokeTrace(ctx, (c) => traceRound(c, 204, 80, 112, 22, 6), 'rgba(5,8,7,0.94)', 3, 1);
  // main rotating beacon (amber + red)
  fillPath(ctx, (c) => traceRound(c, 244, 46, 32, 40, 8), lin(ctx, 244, 0, 276, 0, [[0, '#8a9a94'], [0.35, '#3d4a47'], [0.7, '#1e2827'], [1, '#080c0b']]));
  fillPath(ctx, (c) => traceRound(c, 250, 36, 20, 22, 6), rad(ctx, 258, 44, 1, 16, [[0, '#fffbe8'], [0.32, '#ffd98a'], [0.62, C.amber], [0.85, '#e06a2a'], [1, '#5a1c08']]));
  glow(ctx, 260, 46, 78, C.sodium, 0.86);
  glow(ctx, 260, 46, 36, C.gold, 0.86);
  // red aviation beacon on top
  fillPath(ctx, (c) => traceEllipse(c, 260, 28, 9, 9), rad(ctx, 258, 26, 0.5, 11, [[0, '#fff0e0'], [0.38, C.redHot], [0.78, C.red], [1, '#3a0a06']]));
  glow(ctx, 260, 28, 46, C.red, 0.8);
  // antennas & dishes
  drawBranch(ctx, [[212, 80], [204, 44], [194, 20]], 5, 3, { base: '#3d4a47', dark: '#0c1110', hi: '#c2cec6', bark: 0.2, seed: 451, moss: 0 });
  drawBranch(ctx, [[306, 80], [314, 48], [326, 30]], 5, 3, { base: '#3d4a47', dark: '#0c1110', hi: '#c2cec6', bark: 0.2, seed: 452, moss: 0 });
  for (const [ax, ay, bx, by] of [[300, 66, 344, 60], [298, 52, 336, 40], [208, 60, 168, 54]] as const) {
    ctx.strokeStyle = '#2c3735';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(bx, by);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(214,226,220,0.56)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(bx, by);
    ctx.stroke();
  }
  // sign board on the base
  parkSign(ctx, 174, baseY - 136, 144, 50, {
    bg: '#17352f', border: '#e0b451', seed: 446, rust: 0.8,
    lines: [
      { text: '诱饵广播', size: 19, y: 17, font: F_CN_SERIF, color: '#f6edd6', spacing: 3, weight: 800 },
      { text: 'LURE ARRAY · 03', size: 7.6, y: 35, font: F_EN_SANS, color: '#f2b85c', spacing: 2, weight: 700 },
    ],
  });
  // grass & sandbags at the base
  for (let i = 0; i < 4; i += 1) {
    const r = rng(460 + i);
    leaf(ctx, 118 + i * 8, baseY - 4 - r() * 6, 40 + r() * 18, 12, -2.0 + i * 0.16, 7, TONES_FERN[2 + (i % 2)], { alpha: 0.94 });
  }
  grassBlades(ctx, 140, baseY + 4, 32, 9, 34, 461, [C.leafDark, C.leafMid, C.leaf], { lw: 2.4 });
  grassBlades(ctx, 430, baseY + 4, 34, 9, 32, 463, [C.leafDark, C.leafMid, C.leafLit], { lw: 2.4 });
  finishSprite(ctx, w, h, 471, 0.17);
});

prop('lure_console', 430, 265, (ctx, w, h) => {
  const baseY = h * 0.92;
  contactShadow(ctx, w * 0.5, baseY - 5, 150, 17, 0.64);
  // tripod / field stand legs
  for (const [fx, fy, sx] of [[104, baseY - 4, 0], [322, baseY - 4, 0], [214, baseY + 2, 1]] as const) {
    const t = tubeEdges([[212, 150], [fx, fy]], 8, 5.4, 6);
    fillPath(ctx, (c) => traceEdges(c, t.l, t.r), lin(ctx, 80, 0, 340, 0, [[0, '#0c1110'], [0.35, '#4a5856'], [0.55, '#98a8a2'], [0.78, '#3d4a47'], [1, '#0c1110']]));
    strokeTrace(ctx, (c) => traceEdges(c, t.l, t.r), 'rgba(5,8,7,0.94)', 2.8, 1);
    fillPath(ctx, (c) => traceRound(c, fx - 16, fy - 9, 32, 13, 4), lin(ctx, 0, fy - 9, 0, fy + 4, [[0, '#5c6b67'], [0.5, '#2a3331'], [1, '#0c1110']]));
    void sx;
  }
  // hazard-striped cross brace
  fillPath(ctx, (c) => traceRound(c, 128, 190, 172, 14, 5), lin(ctx, 0, 190, 0, 204, [[0, '#8a9a94'], [0.4, '#3d4a47'], [1, '#101615']]));
  hazardStripes(ctx, 134, 192, 160, 10, 9);
  // weatherproof case body (olive/steel) angled toward viewer
  ctx.save();
  ctx.translate(60, 40);
  ctx.rotate(-0.04);
  const casePts: Pt[] = [[0, 92], [8, 24], [34, 6], [270, 2], [306, 22], [318, 92], [300, 108], [20, 108]];
  fillPath(ctx, (c) => traceSmooth(c, casePts, true, 0.14), lin(ctx, 0, 0, 320, 110, [[0, '#9aa878'], [0.24, '#66744c'], [0.54, '#414d30'], [0.8, '#222b1a'], [1, '#0c1009']]));
  clipTo(ctx, (c) => traceSmooth(c, casePts, true, 0.14), (c) => {
    // inner front panel
    fillPath(c, (p) => traceSmooth(p, [[26, 44], [284, 38], [292, 88], [30, 96]], true, 0.14), lin(c, 0, 38, 0, 96, [[0, '#3f4a30'], [0.45, '#2a3320'], [1, '#12180d']]));
    c.strokeStyle = 'rgba(6,9,6,0.94)';
    c.lineWidth = 4;
    c.beginPath();
    traceSmooth(c, [[26, 44], [284, 38], [292, 88], [30, 96]], true, 0.14);
    c.stroke();
    // big red lever in the centre
    fillPath(c, (p) => traceRound(p, 138, 34, 34, 68, 6), lin(c, 138, 0, 172, 0, [[0, '#8a7a54'], [0.4, '#4a3f28'], [0.76, '#241e12'], [1, '#0e0c08']]));
    fillPath(c, (p) => traceRound(p, 146, 26, 18, 42, 7), lin(c, 146, 0, 164, 0, [[0, '#ff9a6a'], [0.32, '#e04a2a'], [0.66, '#a3261a'], [1, '#3a0c08']]));
    strokeTrace(c, (p) => traceRound(c, 146, 26, 18, 42, 7), 'rgba(6,8,6,0.94)', 2.8, 1);
    softEllipse(c, 152, 34, 5, 10, '#ffe6d0', 0.56);
    textAt(c, 'ARM', 155, 84, 8, 'rgba(242,235,214,0.86)', { font: F_EN_SANS, weight: 800, spacing: 1.4 });
    // dials & gauges left
    for (const [gx, gy, gr] of [[58, 62, 16], [92, 66, 12]] as const) {
      fillPath(c, (p) => traceEllipse(p, gx, gy, gr, gr), rad(c, gx - 2, gy - 2, 1, gr * 1.2, [[0, '#fffbe8'], [0.55, '#d2c8a8'], [1, '#3a3420']]));
      c.strokeStyle = 'rgba(8,10,8,0.94)';
      c.lineWidth = 2.8;
      c.beginPath();
      c.arc(gx, gy, gr, 0, Math.PI * 2);
      c.stroke();
      c.strokeStyle = '#a3261a';
      c.lineWidth = 2.2;
      c.beginPath();
      c.moveTo(gx, gy);
      c.lineTo(gx + gr * 0.52, gy - gr * 0.52);
      c.stroke();
    }
    // status lights
    for (const [lx, ly, col] of [[204, 54, C.red], [220, 54, C.amber], [236, 54, '#7fe0a0']] as const) {
      fillPath(c, (p) => traceEllipse(p, lx, ly, 5.6, 5.6), rad(c, lx - 1.4, ly - 1.4, 0.4, 7, [[0, '#fffbe8'], [0.42, col], [1, '#3a1a0c']]));
      glow(c, lx, ly, 16, col, 0.56);
    }
    // speaker grille & LEDs on the right
    fillPath(c, (p) => traceRound(p, 210, 66, 54, 22, 4), lin(c, 0, 66, 0, 88, [[0, '#2a3320'], [1, '#0e130c']]));
    for (let i = 0; i < 6; i += 1) {
      c.strokeStyle = 'rgba(180,196,160,0.44)';
      c.lineWidth = 2.2;
      c.beginPath();
      c.moveTo(216 + i * 8, 69);
      c.lineTo(216 + i * 8, 85);
      c.stroke();
    }
    // stencil label
    textAt(c, 'LURE CONTROL', 86, 40, 10, 'rgba(242,235,214,0.82)', { font: F_EN_SANS, weight: 800, spacing: 1.8 });
    noiseOver(c, 0, 0, 320, 112, { seed: 511, alpha: 0.34, scale: 1.1, cells: 5 });
    // wet & rust
    rustPatch(c, 280, 82, 16, 14, 512, 0.66);
    wetLine(c, [[26, 16], [130, 8], [270, 8]], 'rgba(250,250,232,0.5)', 3.4, 0.62);
    softEllipse(c, 48, 20, 40, 10, '#fffbe8', 0.3);
  });
  strokeTrace(ctx, (c) => traceSmooth(c, casePts, true, 0.14), 'rgba(5,8,7,0.94)', 3.8, 1);
  ctx.restore();
  // whip antenna + handset + cable
  drawBranch(ctx, [[352, 106], [360, 74], [370, 50], [378, 36]], 5, 2.8, { base: '#3d4a47', dark: '#0c1110', hi: '#c2cec6', bark: 0.18, seed: 513, moss: 0 });
  fillPath(ctx, (c) => traceEllipse(c, 378, 38, 5, 5), rad(ctx, 376, 36, 0.4, 6, [[0, '#fff0e0'], [0.4, C.redHot], [1, '#3a0a06']]));
  glow(ctx, 378, 38, 16, C.red, 0.62);
  drawRope(ctx, [[300, 140], [330, 156], [318, 178], [340, 192]], 4.6, 4, '#1a2422', { hi: '#6d7c78', dark: '#050807', twist: true, seed: 514 });
  fillPath(ctx, (c) => traceRound(c, 322, 180, 44, 18, 8), lin(ctx, 0, 180, 0, 198, [[0, '#8a9a6a'], [0.35, '#4a563a'], [0.75, '#232d1c'], [1, '#0c100a']]));
  strokeTrace(ctx, (c) => traceRound(c, 322, 180, 44, 18, 8), 'rgba(6,8,6,0.94)', 2.6, 1);
  // small speaker horn mounted on top
  ctx.save();
  ctx.translate(322, 46);
  ctx.rotate(0.24);
  fillPath(ctx, (c) => traceSmooth(c, [[0, -8], [34, -18], [58, -30], [64, 0], [58, 30], [34, 18], [0, 8]], true, 0.3), lin(ctx, 0, -30, 64, 30, [[0, '#d2dbd6'], [0.3, '#a8b6b0'], [0.6, '#6d7c78'], [0.85, '#2c3735'], [1, '#101615']]));
  fillPath(ctx, (c) => traceEllipse(c, 60, 0, 9, 26), lin(ctx, 0, -26, 0, 26, [[0, '#3d4a47'], [0.5, '#0c1110'], [1, '#1c2423']]));
  strokeTrace(ctx, (c) => traceSmooth(c, [[0, -8], [34, -18], [58, -30], [64, 0], [58, 30], [34, 18], [0, 8]], true, 0.3), 'rgba(5,8,7,0.94)', 3, 1);
  ctx.restore();
  // warning stripes on the tripod legs
  hazardStripes(ctx, 204, 150, 18, 22, 8);
  softEllipse(ctx, 160, baseY - 4, 120, 8, C.sodium, 0.22);
  glow(ctx, 196, 108, 60, C.sodium, 0.32);
  for (let i = 0; i < 4; i += 1) {
    const r = rng(520 + i);
    leaf(ctx, 70 + i * 7, baseY - 2 - r() * 5, 36 + r() * 14, 11, -2.0 + i * 0.16, 6, TONES_FERN[2 + (i % 2)], { alpha: 0.92 });
  }
  grassBlades(ctx, 88, baseY + 4, 26, 7, 26, 521, [C.leafDark, C.leafMid, C.leaf], { lw: 2.2 });
  grassBlades(ctx, 338, baseY + 4, 26, 7, 24, 523, [C.leafDark, C.leafMid, C.leafLit], { lw: 2.2 });
  finishSprite(ctx, w, h, 531, 0.16);
});

prop('dock_office', 830, 620, (ctx, w, h) => {
  const baseY = h * 0.92;
  contactShadow(ctx, 415, baseY - 12, 360, 32, 0.66);
  // timber wharf deck under/around the office
  fillPath(ctx, (c) => traceRound(c, 54, baseY - 66, 724, 64, 8), lin(ctx, 0, baseY - 66, 0, baseY, [[0, '#8a6a40'], [0.3, '#5a4226'], [0.68, '#3a2a16'], [1, '#140f09']]));
  clipTo(ctx, (c) => traceRound(c, 54, baseY - 66, 724, 64, 8), (c) => {
    for (let i = 0; i < 12; i += 1) {
      c.fillStyle = 'rgba(8,6,4,0.72)';
      c.fillRect(54, baseY - 62 + i * 5.4, 724, 2.6);
      c.fillStyle = 'rgba(244,214,164,0.16)';
      c.fillRect(54, baseY - 58.6 + i * 5.4, 724, 1.8);
    }
    for (let i = 0; i < 8; i += 1) {
      const r = rng(601 + i);
      softEllipse(c, 80 + r() * 670, baseY - 44 + r() * 30, 30 + r() * 40, 6 + r() * 8, i % 2 ? '#0e0c08' : '#5a6e70', 0.4);
    }
    softEllipse(c, 410, baseY - 30, 200, 20, C.sodium, 0.26);
    noiseOver(c, 52, baseY - 68, 728, 68, { seed: 602, alpha: 0.38, scale: 1.4, cells: 5 });
  });
  strokeTrace(ctx, (c) => traceRound(c, 54, baseY - 66, 724, 64, 8), 'rgba(6,5,3,0.94)', 3.6, 1);

  // ---- building body: corrugated harbour shack ----
  const bodyPts: Pt[] = [[104, baseY - 70], [104, 296], [724, 296], [724, baseY - 70]];
  fillPath(ctx, (c) => tracePoly(c, bodyPts, true), lin(ctx, 104, 0, 724, baseY - 70, [[0, '#5a7068'], [0.24, '#42564f'], [0.52, '#2e403b'], [0.78, '#1e2c29'], [1, '#0e1716']]));
  clipTo(ctx, (c) => tracePoly(c, bodyPts, true), (c) => {
    // vertical corrugation
    for (let x = 108; x < 724; x += 15) {
      c.fillStyle = 'rgba(6,10,9,0.42)';
      c.fillRect(x, 296, 3.4, baseY - 366);
      c.fillStyle = 'rgba(196,216,206,0.16)';
      c.fillRect(x + 5, 296, 2.2, baseY - 366);
    }
    // horizontal seams
    for (const sy of [420, 500]) {
      c.fillStyle = 'rgba(6,9,8,0.72)';
      c.fillRect(104, sy, 620, 4);
      c.fillStyle = 'rgba(200,216,206,0.2)';
      c.fillRect(104, sy + 4, 620, 2);
      rivets(c, Array.from({ length: 14 }, (_, i) => [118 + i * 44, sy + 12] as Pt), 2.8);
    }
    // rust streaks & damp
    const rr = rng(611);
    for (let i = 0; i < 16; i += 1) {
      const rx = 120 + rr() * 580;
      const ry = 310 + rr() * 220;
      softEllipse(c, rx, ry, 20 + rr() * 36, 28 + rr() * 46, rr() > 0.4 ? C.rust : C.rustDark, 0.44);
      c.strokeStyle = rgba(C.rust, 0.34 + rr() * 0.2);
      c.lineWidth = 2 + rr() * 3;
      c.beginPath();
      c.moveTo(rx, ry);
      c.bezierCurveTo(rx + 4, ry + 30, rx - 5, ry + 60, rx + 2, ry + 90 + rr() * 40);
      c.stroke();
    }
    // warm spill from the lit windows
    softEllipse(c, 250, 430, 130, 96, C.sodium, 0.34);
    softEllipse(c, 420, 440, 100, 90, C.sodium, 0.3);
    softEllipse(c, 610, 440, 100, 90, C.sodium, 0.3);
    // damp base & moss
    const gr = c.createLinearGradient(0, baseY - 150, 0, baseY - 70);
    gr.addColorStop(0, 'rgba(4,7,6,0)');
    gr.addColorStop(1, 'rgba(4,7,6,0.82)');
    c.fillStyle = gr;
    c.fillRect(104, baseY - 150, 620, 82);
    for (let i = 0; i < 8; i += 1) softEllipse(c, 140 + rr() * 560, baseY - 76 - rr() * 6, 18 + rr() * 22, 6 + rr() * 5, C.moss, 0.72);
    noiseOver(c, 100, 292, 630, baseY - 360, { seed: 612, alpha: 0.42, scale: 1.6, cells: 5 });
  });
  strokeTrace(ctx, (c) => tracePoly(c, bodyPts, true), 'rgba(5,8,7,0.94)', 4.2, 1);
  // corner trim
  for (const px of [96, 718]) {
    fillPath(ctx, (c) => traceRound(c, px, 292, 16, baseY - 360, 4), lin(ctx, px, 0, px + 16, 0, [[0, '#0e1514'], [0.35, '#4a5c58'], [0.56, '#8a9a94'], [0.82, '#2c3b38'], [1, '#0a0f0e']]));
    strokeTrace(ctx, (c) => traceRound(c, px, 292, 16, baseY - 360, 4), 'rgba(5,8,7,0.92)', 2.8, 1);
  }

  // ---- windows & door ----
  litWindow(ctx, 186, 374, 128, 100, { warm: 1, glowR: 160, mullions: [1, 1], frame: '#22180e', seed: 621 });
  litWindow(ctx, 560, 374, 128, 100, { warm: 1, glowR: 160, mullions: [1, 1], frame: '#22180e', seed: 622 });
  // door with warm light leak (safehouse entrance)
  fillPath(ctx, (c) => traceRound(c, 380, 356, 100, baseY - 426, 6), lin(ctx, 0, 356, 0, baseY - 70, [[0, '#6d5030'], [0.45, '#44301c'], [0.86, '#241810'], [1, '#0e0a06']]));
  clipTo(ctx, (c) => traceRound(c, 380, 356, 100, baseY - 426, 6), (c) => {
    for (let i = 1; i < 4; i += 1) {
      c.strokeStyle = 'rgba(8,6,4,0.8)';
      c.lineWidth = 2.8;
      c.beginPath();
      c.moveTo(380 + i * 25, 358);
      c.lineTo(380 + i * 25, baseY - 72);
      c.stroke();
    }
    fillPath(c, (p) => traceRound(p, 398, 376, 64, 76, 5), lin(c, 0, 376, 0, 452, [[0, '#fff2c4'], [0.42, '#ffd98a'], [0.82, '#f2a84e'], [1, '#a85a22']]));
    c.strokeStyle = 'rgba(10,8,5,0.9)';
    c.lineWidth = 5;
    c.strokeRect(398, 376, 64, 76);
    c.beginPath();
    c.moveTo(430, 376);
    c.lineTo(430, 452);
    c.stroke();
    softEllipse(c, 430, baseY - 82, 52, 18, C.sodium, 0.58);
    fillPath(c, (p) => traceRound(p, 404, 486, 46, 42, 3), lin(c, 0, 486, 0, 528, [[0, '#efe7ce'], [0.7, '#c9bf9f'], [1, '#8f866a']]));
    c.save();
    c.translate(427, 498);
    c.rotate(-0.03);
    textAt(c, '码头调度室', 0, 0, 11, 'rgba(32,26,16,0.9)', { font: F_CN_SERIF, weight: 800 });
    textAt(c, 'DOCK OFFICE', 0, 14, 6.6, 'rgba(32,26,16,0.78)', { font: F_EN_SANS, spacing: 1.2 });
    textAt(c, '安全屋 · SAFE', 0, 25, 7, 'rgba(130,36,26,0.86)', { font: F_CN_SANS, weight: 700 });
    c.restore();
    rivets(c, [[410, 496], [444, 496]], 2.4);
    noiseOver(c, 378, 354, 104, baseY - 420, { seed: 623, alpha: 0.34, scale: 1, cells: 5 });
  });
  strokeTrace(ctx, (c) => traceRound(c, 380, 356, 100, baseY - 426, 6), 'rgba(8,6,4,0.94)', 4, 1);
  fillPath(ctx, (c) => traceRound(c, 464, 458, 10, 26, 4), rad(ctx, 467, 462, 0.5, 15, [[0, '#fff0bc'], [0.4, C.brassLit], [0.8, C.brassDark], [1, '#2a1c08']]));
  strokeTrace(ctx, (c) => traceRound(c, 464, 458, 10, 26, 4), 'rgba(8,7,5,0.9)', 2.2, 1);
  // porch posts & small canopy
  for (const px of [120, 388, 494, 708]) {
    fillPath(ctx, (c) => traceRound(c, px - 11, 330, 22, baseY - 396, 4), lin(ctx, px - 11, 0, px + 11, 0, [[0, '#1a120c'], [0.3, '#5c4124'], [0.52, '#a07a48'], [0.74, '#4a3420'], [1, '#160f09']]));
    strokeTrace(ctx, (c) => traceRound(c, px - 11, 330, 22, baseY - 396, 4), 'rgba(8,6,4,0.92)', 2.8, 1);
    wetLine(ctx, [[px - 5, 344], [px - 5, baseY - 84]], 'rgba(255,214,150,0.42)', 2.2, 0.56);
  }
  // railing along the porch
  fillPath(ctx, (c) => traceRound(c, 104, baseY - 106, 636, 12, 4), lin(ctx, 0, baseY - 106, 0, baseY - 94, [[0, '#b08a56'], [0.4, '#6d4e2a'], [0.8, '#33230f'], [1, '#160f09']]));
  strokeTrace(ctx, (c) => traceRound(c, 104, baseY - 106, 636, 12, 4), 'rgba(8,6,4,0.92)', 2.6, 1);
  for (let bx = 120; bx < 730; bx += 30) {
    if (bx > 372 && bx < 500) continue;
    fillPath(ctx, (c) => traceRound(c, bx - 4, baseY - 98, 8, 34, 2), lin(ctx, 0, baseY - 98, 0, baseY - 64, [[0, '#7a5a34'], [0.6, '#3f2c17'], [1, '#160f09']]));
  }

  // ---- roof: corrugated gable with rust & wet ----
  const roofPts: Pt[] = [[66, 308], [100, 190], [150, 152], [686, 152], [740, 190], [776, 308]];
  fillPath(ctx, (c) => traceSmooth(c, roofPts, true, 0.2), lin(ctx, 160, 144, 700, 310, [[0, '#98a49a'], [0.2, '#68766c'], [0.46, '#44544c'], [0.74, '#2a3732'], [1, '#101614']]));
  clipTo(ctx, (c) => traceSmooth(c, roofPts, true, 0.2), (c) => {
    for (let i = 0; i < 28; i += 1) {
      const t = i / 27;
      const xt = lerp(112, 694, t);
      const xb = lerp(72, 770, t);
      c.strokeStyle = 'rgba(6,10,9,0.64)';
      c.lineWidth = 3.6;
      c.beginPath();
      c.moveTo(xt, 156);
      c.lineTo(xb, 308);
      c.stroke();
      c.strokeStyle = 'rgba(214,226,214,0.32)';
      c.lineWidth = 2.2;
      c.beginPath();
      c.moveTo(xt + 6, 156);
      c.lineTo(xb + 6, 308);
      c.stroke();
    }
    fillPath(c, (p) => traceRound(p, 146, 144, 550, 18, 8), lin(c, 0, 144, 0, 162, [[0, '#c4d0c4'], [0.35, '#6d7c74'], [0.75, '#2c3833'], [1, '#101614']]));
    strokeTrace(c, (p) => traceRound(c, 146, 144, 550, 18, 8), 'rgba(6,10,9,0.9)', 3, 1);
    for (const [rx, ry, rw, rh] of [[190, 186, 66, 36], [620, 208, 74, 46], [350, 258, 60, 32], [690, 268, 54, 30], [470, 170, 44, 24]] as const) {
      softEllipse(c, rx, ry, rw, rh, C.rust, 0.66);
      softEllipse(c, rx - 12, ry - 8, rw * 0.5, rh * 0.5, C.rustLit, 0.44);
    }
    for (let i = 0; i < 9; i += 1) {
      const r = rng(631 + i);
      softEllipse(c, 100 + r() * 660, 298 + r() * 8, 22 + r() * 28, 5 + r() * 5, C.moss, 0.82);
    }
    for (let i = 0; i < 6; i += 1) {
      const r = rng(632 + i);
      const x = 120 + r() * 620;
      wetLine(c, [[x, 166 + r() * 18], [x + 24 + r() * 22, 288 + r() * 14]], 'rgba(242,246,236,0.36)', 3 + r() * 2, 0.5);
    }
    noiseOver(c, 60, 138, 730, 178, { seed: 633, alpha: 0.42, scale: 1.7, cells: 5 });
    const sh = c.createLinearGradient(0, 282, 0, 322);
    sh.addColorStop(0, 'rgba(4,6,5,0)');
    sh.addColorStop(1, 'rgba(4,6,5,0.82)');
    c.fillStyle = sh;
    c.fillRect(60, 282, 730, 44);
  });
  strokeTrace(ctx, (c) => traceSmooth(c, roofPts, true, 0.2), 'rgba(6,8,7,0.95)', 4.4, 1);
  fillPath(ctx, (c) => traceRound(c, 82, 296, 686, 16, 6), lin(ctx, 0, 296, 0, 312, [[0, '#8a9a94'], [0.35, '#4a5857'], [0.72, '#232d2b'], [1, '#0c1110']]));
  strokeTrace(ctx, (c) => traceRound(c, 82, 296, 686, 16, 6), 'rgba(6,10,9,0.9)', 2.8, 1);

  // ---- fascia sign ----
  parkSign(ctx, 300, 250, 250, 56, {
    bg: '#17352f', border: '#e0b451', seed: 641, rust: 0.86,
    lines: [
      { text: '码头调度室', size: 27, y: 21, font: F_CN_SERIF, color: '#f6edd6', spacing: 4, weight: 800 },
      { text: 'DOCK OFFICE · NUBLAR', size: 9, y: 41, font: F_EN_SANS, color: '#f2b85c', spacing: 2.4, weight: 700 },
    ],
  });
  // lamps: warm porch lantern, red emergency above the door, dock floodlight at the corner
  lampFixture(ctx, 506, 366, 9.4, { glowR: 84, alpha: 0.9 });
  fillPath(ctx, (c) => traceRound(c, 414, 334, 32, 20, 5), lin(ctx, 0, 334, 0, 354, [[0, '#7d8c87'], [0.5, '#3a4743'], [1, '#101615']]));
  fillPath(ctx, (c) => traceEllipse(c, 430, 344, 9, 8), rad(ctx, 428, 342, 0.5, 11, [[0, '#fff0e0'], [0.35, C.redHot], [0.72, C.red], [1, '#5a0e08']]));
  glow(ctx, 430, 344, 40, C.red, 0.78);
  fillPath(ctx, (c) => traceRound(c, 742, 320, 40, 26, 6), lin(ctx, 0, 320, 0, 346, [[0, '#7d8c87'], [0.5, '#3a4743'], [1, '#101615']]));
  fillPath(ctx, (c) => traceRound(c, 752, 328, 28, 16, 4), rad(ctx, 766, 334, 0.5, 22, [[0, '#fffdf0'], [0.4, C.warmWhite], [0.8, '#d9a25a'], [1, '#6a3a14']]));
  glow(ctx, 766, 334, 62, C.warmWhite, 0.66);

  // ---- rooftop radio antenna + sign ----
  drawBranch(ctx, [[206, 152], [200, 88], [184, 44], [172, 16]], 6, 3.4, { base: '#3d4a47', dark: '#0c1110', hi: '#c2cec6', bark: 0.2, seed: 651, moss: 0 });
  for (const [ax, ay, bx, by] of [[188, 54, 138, 44], [186, 76, 130, 84], [182, 98, 142, 118], [180, 34, 216, 22]] as const) {
    ctx.strokeStyle = '#2c3735';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(bx, by);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(210,222,216,0.56)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(bx, by);
    ctx.stroke();
  }
  fillPath(ctx, (c) => traceEllipse(c, 172, 14, 6.4, 6.4), rad(ctx, 170, 12, 0.4, 8, [[0, '#fff0e0'], [0.4, C.redHot], [0.8, C.redDeep], [1, '#3a0a06']]));
  glow(ctx, 172, 14, 28, C.red, 0.74);
  // satellite dish
  ctx.save();
  ctx.translate(676, 178);
  ctx.rotate(0.42);
  fillPath(ctx, (c) => traceEllipse(c, 0, 0, 18, 30), lin(ctx, -18, 0, 18, 0, [[0, '#c8d2cc'], [0.4, '#7d8c87'], [0.76, '#3d4a47'], [1, '#141b1a']]));
  strokeTrace(ctx, (c) => traceEllipse(c, 0, 0, 18, 30), 'rgba(6,10,9,0.9)', 2.8, 1);
  fillPath(ctx, (c) => traceEllipse(c, -7, 0, 10, 22), rad(ctx, -10, -4, 1, 22, [[0, '#f4f0dc'], [0.45, '#b8b29a'], [1, '#4a5754']]));
  ctx.restore();

  // ---- dock clutter: life rings, crates, barrels, rope, bollards, fish boxes ----
  // life ring on the wall
  ctx.save();
  ctx.translate(540, 470);
  ctx.rotate(0.1);
  ctx.strokeStyle = '#e2dcc4';
  ctx.lineWidth = 17;
  ctx.beginPath();
  ctx.arc(0, 0, 24, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = '#e06a2a';
  ctx.lineWidth = 17;
  for (let i = 0; i < 4; i += 1) {
    ctx.beginPath();
    ctx.arc(0, 0, 24, (i * Math.PI) / 2 + 0.24, (i * Math.PI) / 2 + 0.9);
    ctx.stroke();
  }
  strokeTrace(ctx, (c) => traceEllipse(c, 0, 0, 32, 32), 'rgba(8,8,6,0.86)', 2.6, 1);
  strokeTrace(ctx, (c) => traceEllipse(c, 0, 0, 16, 16), 'rgba(8,8,6,0.86)', 2.6, 1);
  ctx.restore();
  // bollards on the wharf
  for (const [bx, by] of [[680, baseY - 44], [78, baseY - 42]] as const) {
    fillPath(ctx, (c) => traceRound(c, bx - 16, by - 26, 32, 34, 9), lin(ctx, bx - 16, 0, bx + 16, 0, [[0, '#1c2423'], [0.32, '#4a5856'], [0.52, '#98a8a2'], [0.74, '#3d4a47'], [1, '#0c1110']]));
    fillPath(ctx, (c) => traceEllipse(c, bx, by - 26, 20, 8), lin(ctx, 0, by - 34, 0, by - 18, [[0, '#c4d0ca'], [0.6, '#5c6b67'], [1, '#141b1a']]));
    strokeTrace(ctx, (c) => traceRound(c, bx - 16, by - 26, 32, 34, 9), 'rgba(5,8,7,0.94)', 2.8, 1);
    strokeTrace(ctx, (c) => traceEllipse(c, bx, by - 26, 20, 8), 'rgba(5,8,7,0.94)', 2.6, 1);
    drawRope(ctx, [[bx + 6, by - 16], [bx + 24, by - 6], [bx + 42, by - 4], [bx + 58, by + 6]], 5, 4.2, '#b0a074', { hi: '#f2e4b8', dark: '#3a3020', twist: true, seed: bx });
  }
  // cargo on the deck: crates & drum
  const crate3 = (x: number, y: number, cw: number, ch: number, seed: number, label: string) => {
    fillPath(ctx, (c) => traceRound(c, x, y, cw, ch, 5), lin(ctx, 0, y, 0, y + ch, [[0, '#b09a68'], [0.34, '#7a6842'], [0.72, '#463a22'], [1, '#1c180e']]));
    clipTo(ctx, (c) => traceRound(c, x, y, cw, ch, 5), (c) => {
      for (let i = 1; i < 4; i += 1) {
        c.strokeStyle = 'rgba(10,8,5,0.7)';
        c.lineWidth = 2.4;
        c.beginPath();
        c.moveTo(x + 2, y + (ch * i) / 4);
        c.lineTo(x + cw - 2, y + (ch * i) / 4);
        c.stroke();
        c.strokeStyle = 'rgba(244,232,194,0.22)';
        c.lineWidth = 1.6;
        c.beginPath();
        c.moveTo(x + 2, y + (ch * i) / 4 + 2.6);
        c.lineTo(x + cw - 2, y + (ch * i) / 4 + 2.6);
        c.stroke();
      }
      c.strokeStyle = 'rgba(16,12,8,0.86)';
      c.lineWidth = 4;
      c.strokeRect(x + 3, y + 3, cw - 6, ch - 6);
      textAt(c, 'NUBLAR', x + cw / 2, y + ch * 0.42, Math.max(8, cw * 0.15), 'rgba(244,236,214,0.84)', { spacing: 1.8 });
      textAt(c, label, x + cw / 2, y + ch * 0.64, Math.max(6, cw * 0.1), 'rgba(244,236,214,0.66)', { font: F_CN_SANS, weight: 700, spacing: 1 });
      rustPatch(c, x + cw - 12, y + ch - 12, 10, 8, seed + 2, 0.5);
      noiseOver(c, x, y, cw, ch, { seed: seed + 3, alpha: 0.36, scale: 1.1, cells: 5 });
      wetLine(c, [[x + 8, y + 6], [x + cw - 10, y + 6]], 'rgba(255,244,214,0.46)', 2.4, 0.56);
    });
    strokeTrace(ctx, (c) => traceRound(c, x, y, cw, ch, 5), 'rgba(8,7,5,0.94)', 3, 1);
  };
  crate3(116, baseY - 116, 72, 48, 661, 'DOCK');
  crate3(198, baseY - 110, 62, 42, 662, 'FRAGILE');
  fillPath(ctx, (c) => traceRound(c, 596, baseY - 124, 46, 58, 8), lin(ctx, 596, 0, 642, 0, [[0, '#1e2827'], [0.3, '#5c6b67'], [0.52, '#98a8a2'], [0.74, '#3d4a47'], [1, '#0e1413']]));
  fillPath(ctx, (c) => traceEllipse(c, 619, baseY - 124, 23, 8), lin(ctx, 0, baseY - 132, 0, baseY - 116, [[0, '#98a8a2'], [0.5, '#4a5a57'], [1, '#1c2423']]));
  hazardStripes(ctx, 596, baseY - 96, 46, 13, 10);
  strokeTrace(ctx, (c) => traceRound(c, 596, baseY - 124, 46, 58, 8), 'rgba(6,9,8,0.94)', 3, 1);
  rustPatch(ctx, 630, baseY - 80, 9, 10, 663, 0.74);
  // rope coil on the deck
  for (let i = 0; i < 4; i += 1) {
    ctx.strokeStyle = i % 2 ? '#c4b384' : '#7a6c48';
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.ellipse(300, baseY - 40, 38 - i * 6, 16 - i * 3, 0.12, 0, Math.PI * 2);
    ctx.stroke();
  }
  // foreground grass & ferns at the corners
  for (let i = 0; i < 5; i += 1) {
    const r = rng(670 + i);
    leaf(ctx, 44 + i * 8, baseY - 4 - r() * 8, 46 + r() * 20, 14, -2.0 + i * 0.16, 8, TONES_FERN[2 + (i % 2)], { alpha: 0.95 });
  }
  for (let i = 0; i < 4; i += 1) {
    const r = rng(680 + i);
    leaf(ctx, 764 + i * 4, baseY - 4 - r() * 8, 46 + r() * 18, 14, -1.2 - i * 0.16, -8, TONES_FERN[2 + (i % 2)], { alpha: 0.95 });
  }
  grassBlades(ctx, 70, baseY + 6, 36, 10, 38, 671, [C.leafDark, C.leafMid, C.leaf], { lw: 2.4 });
  grassBlades(ctx, 752, baseY + 6, 38, 10, 36, 673, [C.leafDark, C.leafMid, C.leafLit], { lw: 2.4 });
  finishSprite(ctx, w, h, 681, 0.16);
});

prop('dock_pier', 590, 320, (ctx, w, h) => {
  const baseY = h * 0.92;
  // water dark underlay & foam
  softEllipse(ctx, 295, baseY - 34, 286, 62, '#0a181b', 0.72);
  fillPath(ctx, (c) => traceBlob(c, 295, baseY - 30, 282, 54, 9, 0.12, 16), lin(ctx, 0, baseY - 86, 0, baseY + 24, [[0, '#16343a'], [0.5, '#0e2428'], [1, '#071216']]));
  for (let i = 0; i < 18; i += 1) {
    const r = rng(701 + i);
    softEllipse(ctx, 30 + r() * 530, baseY - 50 + r() * 70, 14 + r() * 30, 4 + r() * 6, '#d9ece8', 0.32);
  }
  // pier platform: 3/4 view timber deck with pilings
  const deckPts: Pt[] = [[36, 146], [72, 84], [150, 56], [454, 56], [530, 88], [558, 150], [540, 190], [360, 214], [180, 212], [52, 188]];
  fillPath(ctx, (c) => traceSmooth(c, deckPts, true, 0.16), lin(ctx, 80, 54, 500, 216, [[0, '#a8875a'], [0.24, '#7d6040'], [0.54, '#5a442c'], [0.82, '#3a2c1a'], [1, '#1a130c']]));
  clipTo(ctx, (c) => traceSmooth(c, deckPts, true, 0.16), (c) => {
    // planks (perspective rows)
    for (let i = 0; i < 10; i += 1) {
      const t = i / 10;
      const y0 = lerp(64, 196, t);
      const lx = lerp(70, 56, t);
      const rx = lerp(510, 542, t);
      c.strokeStyle = 'rgba(8,6,4,0.72)';
      c.lineWidth = 3.6;
      c.beginPath();
      c.moveTo(lx, y0);
      c.quadraticCurveTo(295, y0 + 12, rx, y0 - 6);
      c.stroke();
      c.strokeStyle = 'rgba(244,222,180,0.22)';
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(lx + 4, y0 + 4);
      c.quadraticCurveTo(295, y0 + 16, rx - 4, y0 - 2);
      c.stroke();
      c.fillStyle = 'rgba(10,8,5,0.44)';
      c.fillRect(lx + 8 + ((i * 53) % 200), y0, 4, 12);
    }
    // centre stringers
    for (const [x0, x1] of [[100, 130], [470, 500]] as const) {
      c.fillStyle = 'rgba(12,9,6,0.5)';
      c.fillRect(x0, 74, x1 - x0, 120);
      c.fillStyle = 'rgba(240,214,170,0.2)';
      c.fillRect(x0 + 4, 74, 4, 120);
    }
    // wet sheen, algae & stains
    softEllipse(c, 190, 110, 130, 30, '#e8f0e4', 0.22);
    softEllipse(c, 420, 150, 90, 26, C.sodium, 0.22);
    for (let i = 0; i < 10; i += 1) {
      const r = rng(711 + i);
      softEllipse(c, 80 + r() * 440, 90 + r() * 110, 24 + r() * 44, 8 + r() * 10, i % 3 === 0 ? C.moss : i % 3 === 1 ? '#201a12' : '#5a6e70', 0.44);
    }
    // nails
    for (let i = 0; i < 24; i += 1) {
      const r = rng(721 + i);
      ctx.fillStyle = 'rgba(20,16,10,0.7)';
      ctx.beginPath();
      ctx.arc(70 + r() * 450, 74 + r() * 124, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(240,230,200,0.44)';
      ctx.beginPath();
      ctx.arc(69 + r() * 450, 73 + r() * 124, 1.6, 0, Math.PI * 2);
      ctx.fill();
    }
    noiseOver(c, 30, 52, 530, 170, { seed: 723, alpha: 0.42, scale: 1.5, cells: 5 });
  });
  strokeTrace(ctx, (c) => traceSmooth(c, deckPts, true, 0.16), 'rgba(8,6,4,0.94)', 4.4, 1);
  // pilings descending into the water
  for (const [px, py, pr] of [[96, 200, 15], [200, 214, 15], [300, 220, 16], [404, 216, 15], [500, 198, 14]] as const) {
    fillPath(ctx, (c) => traceRound(c, px - pr, py - 10, pr * 2, 58, 6), lin(ctx, px - pr, 0, px + pr, 0, [[0, '#120e09'], [0.28, '#43321e'], [0.5, '#7a5e3a'], [0.72, '#3d2e1a'], [1, '#0e0b07']]));
    strokeTrace(ctx, (c) => traceRound(c, px - pr, py - 10, pr * 2, 58, 6), 'rgba(6,8,7,0.94)', 2.8, 1);
    // barnacles & algae near the waterline
    for (let k = 0; k < 5; k += 1) {
      const r = rng(px + k);
      softEllipse(ctx, px - pr * 0.6 + r() * pr * 1.2, py + 26 + r() * 18, 5 + r() * 5, 3 + r() * 3, k % 2 ? '#6d7c68' : '#3a4a34', 0.76);
    }
    softEllipse(ctx, px, py + 44, pr * 1.6, 8, '#d9ece8', 0.3);
  }
  // bollards & mooring rope
  for (const [bx, by] of [[120, 128], [488, 110]] as const) {
    fillPath(ctx, (c) => traceRound(c, bx - 15, by - 30, 30, 40, 9), lin(ctx, bx - 15, 0, bx + 15, 0, [[0, '#1c2423'], [0.32, '#4a5856'], [0.52, '#98a8a2'], [0.74, '#3d4a47'], [1, '#0c1110']]));
    fillPath(ctx, (c) => traceEllipse(c, bx, by - 30, 20, 9), lin(ctx, 0, by - 39, 0, by - 21, [[0, '#d2dbd6'], [0.55, '#6d7c78'], [1, '#141b1a']]));
    strokeTrace(ctx, (c) => traceRound(c, bx - 15, by - 30, 30, 40, 9), 'rgba(5,8,7,0.94)', 2.8, 1);
    strokeTrace(ctx, (c) => traceEllipse(c, bx, by - 30, 20, 9), 'rgba(5,8,7,0.94)', 2.6, 1);
  }
  drawRope(ctx, [[130, 104], [180, 140], [260, 156], [330, 148], [372, 128], [400, 154], [450, 168], [494, 130]], 8, 6.4, '#c4b384', { hi: '#f6e8bc', dark: '#3a3020', twist: true, seed: 731 });
  // life ring leaning on a piling + small crate
  ctx.save();
  ctx.translate(430, 104);
  ctx.rotate(-0.16);
  ctx.strokeStyle = '#efe8d2';
  ctx.lineWidth = 18;
  ctx.beginPath();
  ctx.arc(0, 0, 26, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = '#e06a2a';
  ctx.lineWidth = 18;
  for (let i = 0; i < 4; i += 1) {
    ctx.beginPath();
    ctx.arc(0, 0, 26, (i * Math.PI) / 2 + 0.24, (i * Math.PI) / 2 + 0.9);
    ctx.stroke();
  }
  strokeTrace(ctx, (c) => traceEllipse(c, 0, 0, 35, 35), 'rgba(8,8,6,0.88)', 2.8, 1);
  strokeTrace(ctx, (c) => traceEllipse(c, 0, 0, 17, 17), 'rgba(8,8,6,0.88)', 2.8, 1);
  ctx.restore();
  fillPath(ctx, (c) => traceRound(c, 200, 108, 52, 38, 4), lin(ctx, 0, 108, 0, 146, [[0, '#b09a68'], [0.34, '#7a6842'], [0.72, '#463a22'], [1, '#1c180e']]));
  clipTo(ctx, (c) => traceRound(c, 200, 108, 52, 38, 4), (c) => {
    c.strokeStyle = 'rgba(16,12,8,0.84)';
    c.lineWidth = 4;
    c.strokeRect(203, 111, 46, 32);
    c.beginPath();
    c.moveTo(204, 112);
    c.lineTo(248, 142);
    c.stroke();
    textAt(c, 'NUBLAR', 226, 126, 9, 'rgba(244,236,214,0.8)', { spacing: 1.4 });
    noiseOver(c, 198, 106, 56, 42, { seed: 733, alpha: 0.34, scale: 1, cells: 5 });
  });
  strokeTrace(ctx, (c) => traceRound(c, 200, 108, 52, 38, 4), 'rgba(8,7,5,0.94)', 2.8, 1);
  // water foam around the pilings
  for (const [fx, fy] of [[96, 262], [300, 280], [500, 258], [200, 274], [404, 274]] as const) {
    for (let k = 0; k < 4; k += 1) {
      const r = rng(fx + k);
      softEllipse(ctx, fx + (r() - 0.5) * 50, fy + (r() - 0.5) * 14, 12 + r() * 18, 4 + r() * 4, '#e2f2ee', 0.4);
    }
  }
  finishSprite(ctx, w, h, 741, 0.16);
});

prop('dock_boat', 710, 450, (ctx, w, h) => {
  const baseY = h * 0.92;
  // water under the hull
  fillPath(ctx, (c) => traceBlob(c, 360, baseY - 22, 340, 44, 5, 0.12, 16), lin(ctx, 0, baseY - 66, 0, baseY + 22, [[0, '#1c3a40'], [0.42, '#122a30'], [0.78, '#0a1c20'], [1, '#051012']]));
  for (let i = 0; i < 26; i += 1) {
    const r = rng(801 + i);
    softEllipse(ctx, 40 + r() * 640, baseY - 44 + r() * 60, 16 + r() * 44, 4 + r() * 6, '#d9ece8', 0.34);
  }
  // wake foam at stern (left) & bow (right)
  for (const [fx, fy, rx, ry] of [[40, baseY - 22, 54, 18], [90, baseY - 10, 46, 14], [660, baseY - 20, 52, 16], [640, baseY - 8, 40, 12]] as const) {
    softEllipse(ctx, fx, fy, rx, ry, '#e6f4f0', 0.46);
    for (let k = 0; k < 4; k += 1) {
      const r = rng(fx + k);
      softEllipse(ctx, fx + (r() - 0.5) * 60, fy + (r() - 0.5) * 16, 10 + r() * 18, 3 + r() * 5, '#f4fbf8', 0.44);
    }
  }
  // hull shadow line in the water
  softEllipse(ctx, 360, baseY - 16, 310, 14, '#04100f', 0.66);

  // ---- hull: cream / rust-red / teal workboat, bow at right ----
  const hullPts: Pt[] = [[58, baseY - 78], [70, 248], [110, 214], [240, 198], [390, 192], [486, 160], [574, 130], [640, 146], [668, 194], [656, 258], [610, baseY - 62], [536, baseY - 40], [420, baseY - 28], [260, baseY - 26], [130, baseY - 38], [76, baseY - 54]];
  fillPath(ctx, (c) => traceSmooth(c, hullPts, true, 0.28), lin(ctx, 70, 130, 660, baseY, [[0, '#f2ead2'], [0.2, '#d9cfb0'], [0.44, '#b0a482'], [0.68, '#7a7052'], [0.86, '#4a4330'], [1, '#1e1c12']]));
  clipTo(ctx, (c) => traceSmooth(c, hullPts, true, 0.28), (c) => {
    // rust-red bottom band & teal sheer strake
    fillPath(c, (p) => traceSmooth(p, [[44, baseY - 98], [76, baseY - 96], [130, baseY - 82], [260, baseY - 70], [420, baseY - 72], [540, baseY - 84], [620, baseY - 106], [680, baseY - 124], [690, baseY + 10], [40, baseY + 10]], true, 0.3), lin(c, 0, 250, 0, baseY + 10, [[0, '#c94a2a'], [0.3, '#a3361e'], [0.68, '#7a2414'], [1, '#3a0e08']]));
    fillPath(c, (p) => traceSmooth(p, [[70, 244], [112, 216], [240, 200], [390, 194], [488, 162], [576, 132], [640, 148], [664, 192], [660, 218], [560, 190], [430, 214], [250, 224], [110, 244]], true, 0.24), lin(c, 0, 130, 0, 250, [[0, '#2c6a62'], [0.5, '#1c4c46'], [1, '#0e2c28']]));
    // stripe & name on the hull
    c.fillStyle = 'rgba(224,180,81,0.9)';
    c.fillRect(96, 288, 250, 8);
    c.fillStyle = 'rgba(224,180,81,0.54)';
    c.fillRect(96, 302, 250, 4);
    textAt(c, 'NUBLAR EVAC 01', 236, 268, 26, 'rgba(58,32,16,0.86)', { spacing: 2.6, font: F_EN_SERIF, weight: 800 });
    textAt(c, '撤离船 · RESCUE', 236, 288, 11, 'rgba(200,70,40,0.9)', { font: F_CN_SANS, weight: 800, spacing: 2 });
    // portholes
    for (const [px, py] of [[448, 236], [500, 222]] as const) {
      fillPath(c, (p) => traceEllipse(p, px, py, 14, 14), lin(c, 0, py - 14, 0, py + 14, [[0, '#c2ccc6'], [0.5, '#5c6b67'], [1, '#1a2221']]));
      fillPath(c, (p) => traceEllipse(p, px, py, 9, 9), lin(c, 0, py - 9, 0, py + 9, [[0, '#fff2c4'], [0.5, '#ffc46b'], [1, '#8a4a1a']]));
      c.strokeStyle = 'rgba(8,8,6,0.9)';
      c.lineWidth = 2.6;
      c.beginPath();
      c.ellipse(px, py, 14, 14, 0, 0, Math.PI * 2);
      c.stroke();
      glow(c, px, py, 26, C.sodium, 0.5);
    }
    // panel seams, rivets & rust
    c.strokeStyle = 'rgba(10,9,6,0.62)';
    c.lineWidth = 3;
    for (const sx of [140, 310, 470, 580]) {
      c.beginPath();
      c.moveTo(sx, 210);
      c.lineTo(sx - 8, baseY - 40);
      c.stroke();
    }
    for (let i = 0; i < 8; i += 1) {
      const rr = rng(811 + i);
      rustPatch(c, 90 + rr() * 500, 300 + rr() * 80, 22 + rr() * 30, 14 + rr() * 20, 812 + i, 0.72);
    }
    // scuppers & fenders hanging over the side
    for (const [fx, fy] of [[180, 300], [380, 306], [540, 300]] as const) {
      fillPath(c, (p) => traceRound(p, fx - 11, fy - 20, 22, 46, 9), lin(c, fx - 11, 0, fx + 11, 0, [[0, '#d2dbd6'], [0.4, '#6d7c78'], [0.8, '#2c3735'], [1, '#0c1110']]));
      strokeTrace(c, (p) => traceRound(c, fx - 11, fy - 20, 22, 46, 9), 'rgba(6,9,8,0.92)', 2.6, 1);
      c.fillStyle = 'rgba(224,180,81,0.8)';
      c.fillRect(fx - 11, fy - 8, 22, 7);
    }
    // wet sheen & spray streaks
    wetLine(c, [[100, 226], [250, 208], [400, 200], [500, 176], [590, 144]], 'rgba(255,252,238,0.62)', 4, 0.7);
    wetLine(c, [[90, 246], [230, 230], [330, 224]], 'rgba(255,252,238,0.4)', 2.8, 0.58);
    noiseOver(c, 50, 124, 640, baseY - 130, { seed: 813, alpha: 0.38, scale: 1.5, cells: 5 });
  });
  strokeTrace(ctx, (c) => traceSmooth(c, hullPts, true, 0.28), 'rgba(8,8,6,0.94)', 4.6, 1);
  // rub rail (black) along the sheer
  const rubPts: Pt[] = [[64, baseY - 82], [76, 252], [114, 218], [240, 202], [390, 196], [488, 164], [576, 134], [640, 150], [666, 196]];
  ctx.strokeStyle = 'rgba(8,10,9,0.94)';
  ctx.lineWidth = 14;
  ctx.lineCap = 'round';
  ctx.beginPath();
  traceSmooth(ctx, rubPts, false, 0.5);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(160,176,168,0.5)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  traceSmooth(ctx, rubPts.map(([x, y]) => [x, y - 5] as Pt), false, 0.5);
  ctx.stroke();

  // ---- cabin / wheelhouse ----
  const cabPts: Pt[] = [[214, 200], [224, 110], [250, 74], [386, 68], [414, 100], [430, 196]];
  fillPath(ctx, (c) => traceSmooth(c, cabPts, true, 0.22), lin(ctx, 220, 64, 430, 200, [[0, '#f6efd8'], [0.24, '#ddd2b2'], [0.54, '#a89c7a'], [0.82, '#6d644a'], [1, '#2e2a1c']]));
  clipTo(ctx, (c) => traceSmooth(c, cabPts, true, 0.22), (c) => {
    // teal lower cabin band
    fillPath(c, (p) => traceSmooth(p, [[212, 172], [430, 168], [436, 206], [208, 204]], true, 0.2), lin(c, 0, 168, 0, 206, [[0, '#2c6a62'], [0.5, '#1c4c46'], [1, '#0e2c28']]));
    // cabin windows (warm lit) with mullions
    litWindow(c, 250, 108, 58, 48, { warm: 1, glowR: 50, mullions: [1, 0], frame: '#221a10', seed: 821 });
    litWindow(c, 320, 106, 58, 48, { warm: 1, glowR: 50, mullions: [1, 0], frame: '#221a10', seed: 822 });
    // door at the aft side of the cabin
    fillPath(c, (p) => traceRound(p, 390, 112, 34, 84, 5), lin(c, 0, 112, 0, 196, [[0, '#5a4228'], [0.5, '#3a2a16'], [1, '#140f08']]));
    fillPath(c, (p) => traceRound(p, 398, 122, 20, 34, 3), lin(c, 0, 122, 0, 156, [[0, '#fff2c4'], [0.5, '#ffc46b'], [1, '#8a4a1a']]));
    c.strokeStyle = 'rgba(10,8,6,0.94)';
    c.lineWidth = 3.6;
    c.strokeRect(398, 122, 20, 34);
    c.strokeStyle = 'rgba(10,8,6,0.9)';
    c.lineWidth = 3.4;
    c.strokeRect(390, 112, 34, 84);
    rivets(c, [[396, 120], [418, 120], [396, 190], [418, 190]], 2.2);
    // handrail & roof
    c.strokeStyle = 'rgba(10,10,8,0.94)';
    c.lineWidth = 8;
    c.beginPath();
    c.moveTo(214, 84);
    c.quadraticCurveTo(300, 56, 406, 62);
    c.stroke();
    c.strokeStyle = 'rgba(240,236,214,0.5)';
    c.lineWidth = 2.4;
    c.beginPath();
    c.moveTo(214, 80);
    c.quadraticCurveTo(300, 52, 406, 58);
    c.stroke();
    for (let i = 0; i < 5; i += 1) {
      const px = 226 + i * 42;
      c.strokeStyle = '#2c3735';
      c.lineWidth = 5;
      c.beginPath();
      c.moveTo(px, 70);
      c.lineTo(px, 96);
      c.stroke();
    }
    // rust, grime, wet
    rustPatch(c, 262, 184, 30, 14, 823, 0.68);
    rustPatch(c, 402, 86, 18, 12, 824, 0.6);
    wetLine(c, [[232, 88], [300, 66], [396, 64]], 'rgba(255,255,246,0.66)', 3.6, 0.66);
    noiseOver(c, 210, 62, 230, 144, { seed: 825, alpha: 0.36, scale: 1.3, cells: 5 });
  });
  strokeTrace(ctx, (c) => traceSmooth(c, cabPts, true, 0.22), 'rgba(8,8,6,0.94)', 4.2, 1);
  // cabin roof light bar / radar arch
  drawBranch(ctx, [[282, 66], [288, 34], [312, 22], [346, 26], [368, 44], [372, 66]], 6.4, 5.6, { base: '#d2dbd6', dark: '#1c2423', hi: '#ffffff', bark: 0.16, seed: 831, moss: 0 });
  fillPath(ctx, (c) => traceRound(c, 292, 16, 30, 14, 5), lin(ctx, 0, 16, 0, 30, [[0, '#f2f6f2'], [0.4, '#8a9994'], [0.78, '#3d4a47'], [1, '#101615']]));
  fillPath(ctx, (c) => traceEllipse(c, 307, 22, 10, 7), rad(ctx, 305, 20, 0.5, 12, [[0, '#fffbe8'], [0.42, C.amber], [0.82, '#e06a2a'], [1, '#7a2a0c']]));
  glow(ctx, 307, 22, 40, C.sodium, 0.72);
  drawBranch(ctx, [[336, 58], [342, 26], [360, 10]], 4.6, 2.8, { base: '#3d4a47', dark: '#0c1110', hi: '#c2cec6', bark: 0.18, seed: 832, moss: 0 });
  drawBranch(ctx, [[350, 62], [360, 34], [382, 24]], 4.2, 2.6, { base: '#3d4a47', dark: '#0c1110', hi: '#c2cec6', bark: 0.18, seed: 833, moss: 0 });
  // spotlight on the cabin front, shining right
  fillPath(ctx, (c) => traceRound(c, 414, 74, 34, 26, 7), lin(ctx, 414, 0, 448, 0, [[0, '#c2ccc6'], [0.35, '#6d7c78'], [0.72, '#2c3735'], [1, '#0c1110']]));
  fillPath(ctx, (c) => traceRound(c, 438, 80, 16, 14, 5), rad(ctx, 446, 87, 0.5, 14, [[0, '#fffdf0'], [0.4, C.warmWhite], [0.78, '#ffd98a'], [1, '#a85a22']]));
  glow(ctx, 452, 88, 60, C.warmWhite, 0.66);
  strokeTrace(ctx, (c) => traceRound(c, 414, 74, 34, 26, 7), 'rgba(6,9,8,0.94)', 2.8, 1);

  // ---- deck details: rails, life ring, rope, crates, mast, flag ----
  // bow rail (right)
  for (let i = 0; i < 6; i += 1) {
    const px = 474 + i * 32;
    const py = 164 - i * 7;
    ctx.strokeStyle = '#c2ccc6';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(px + 2, py - 34);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(8,10,9,0.94)';
    ctx.lineWidth = 9.4;
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(px + 2, py - 34);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(232,240,236,0.8)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(px - 1, py);
    ctx.lineTo(px + 1, py - 34);
    ctx.stroke();
  }
  drawRope(ctx, [[470, 130], [530, 122], [590, 104], [640, 112], [656, 132]], 6.6, 6, '#c2ccc6', { hi: '#ffffff', dark: '#2c3735', twist: false, seed: 84 });
  // life ring on the cabin side
  ctx.save();
  ctx.translate(452, 160);
  ctx.rotate(0.08);
  ctx.strokeStyle = '#efe8d2';
  ctx.lineWidth = 14;
  ctx.beginPath();
  ctx.arc(0, 0, 22, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = '#e06a2a';
  ctx.lineWidth = 14;
  for (let i = 0; i < 4; i += 1) {
    ctx.beginPath();
    ctx.arc(0, 0, 22, (i * Math.PI) / 2 + 0.24, (i * Math.PI) / 2 + 0.9);
    ctx.stroke();
  }
  strokeTrace(ctx, (c) => traceEllipse(c, 0, 0, 29, 29), 'rgba(8,8,6,0.9)', 2.6, 1);
  ctx.restore();
  // stern: outboard / engine box, rope coil, crates
  fillPath(ctx, (c) => traceRound(c, 74, 200, 74, 46, 8), lin(ctx, 74, 0, 148, 0, [[0, '#4a5856'], [0.3, '#2c3735'], [0.68, '#161d1c'], [1, '#070a0a']]));
  strokeTrace(ctx, (c) => traceRound(c, 74, 200, 74, 46, 8), 'rgba(6,9,8,0.94)', 3, 1);
  fillPath(ctx, (c) => traceRound(c, 96, 210, 30, 18, 4), lin(ctx, 96, 0, 126, 0, [[0, '#8a9a94'], [0.5, '#3d4a47'], [1, '#0c1110']]));
  fillPath(ctx, (c) => traceRound(c, 160, 188, 58, 44, 5), lin(ctx, 0, 188, 0, 232, [[0, '#c2a878'], [0.34, '#8a7448'], [0.72, '#50422a'], [1, '#1c180e']]));
  clipTo(ctx, (c) => traceRound(c, 160, 188, 58, 44, 5), (c) => {
    c.strokeStyle = 'rgba(16,12,8,0.84)';
    c.lineWidth = 4;
    c.strokeRect(163, 191, 52, 38);
    c.beginPath();
    c.moveTo(164, 192);
    c.lineTo(214, 228);
    c.stroke();
    textAt(c, 'MED', 189, 208, 11, 'rgba(244,236,214,0.84)', { spacing: 1.6 });
    textAt(c, '急救', 189, 222, 8, 'rgba(244,236,214,0.7)', { font: F_CN_SANS, weight: 800 });
    noiseOver(c, 158, 186, 62, 48, { seed: 841, alpha: 0.34, scale: 1, cells: 5 });
  });
  strokeTrace(ctx, (c) => traceRound(c, 160, 188, 58, 44, 5), 'rgba(8,7,5,0.94)', 2.8, 1);
  for (let i = 0; i < 4; i += 1) {
    ctx.strokeStyle = i % 2 ? '#c4b384' : '#7a6c48';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.ellipse(122, 176, 32 - i * 5, 13 - i * 2.4, -0.1, 0, Math.PI * 2);
    ctx.stroke();
  }
  // bow: anchor winch & chock, name plate
  drawBranch(ctx, [[606, 164], [632, 148], [656, 154], [664, 176]], 8, 7, { base: '#5c6b67', dark: '#101615', hi: '#e6ece6', bark: 0.16, seed: 851, moss: 0 });
  fillPath(ctx, (c) => traceRound(c, 584, 148, 36, 28, 6), lin(ctx, 0, 148, 0, 176, [[0, '#98a8a2'], [0.35, '#4a5856'], [0.72, '#232d2b'], [1, '#0c1110']]));
  strokeTrace(ctx, (c) => traceRound(c, 584, 148, 36, 28, 6), 'rgba(6,9,8,0.94)', 2.8, 1);
  fillPath(ctx, (c) => traceEllipse(c, 602, 160, 11, 11), lin(ctx, 0, 149, 0, 171, [[0, '#c2ccc6'], [0.5, '#3d4a47'], [1, '#0c1110']]));
  // mast with rope & pennant flag
  drawBranch(ctx, [[246, 70], [242, 26], [234, 2]], 6.5, 4, { base: '#d2dbd6', dark: '#1c2423', hi: '#ffffff', bark: 0.16, seed: 852, moss: 0 });
  fillPath(ctx, (c) => traceSmooth(c, [[236, 10], [200, 18], [176, 14], [200, 28], [236, 24]], true, 0.3), lin(ctx, 0, 10, 0, 28, [[0, '#f2ecd8'], [0.5, '#d2c8a8'], [1, '#8a8264']]));
  fillPath(ctx, (c) => tracePoly(c, [[200, 18], [176, 14], [200, 28]], true), '#b83a24');
  // bow wave & reflected light
  for (let i = 0; i < 5; i += 1) softEllipse(ctx, 650 + i * 8, baseY - 22 + (i % 2) * 8, 26, 8, '#eaf6f2', 0.42);
  // warm glow from cabin windows on the deck
  softEllipse(ctx, 300, 224, 130, 22, C.sodium, 0.34);
  glow(ctx, 296, 150, 80, C.sodium, 0.34);
  glow(ctx, 630, 200, 50, C.red, 0.26);
  // red navigation light on the bow
  fillPath(ctx, (c) => traceEllipse(c, 636, 142, 6, 6), rad(ctx, 634, 140, 0.4, 8, [[0, '#fff0e0'], [0.4, C.redHot], [0.8, C.red], [1, '#3a0a06']]));
  glow(ctx, 636, 142, 26, C.red, 0.66);
  // reflection of hull in the water
  for (let i = 0; i < 10; i += 1) {
    const r = rng(861 + i);
    softEllipse(ctx, 110 + i * 54, baseY + 4 + r() * 10, 24 + r() * 20, 5 + r() * 4, i % 3 === 0 ? '#b23a24' : '#c4b48c', 0.2);
  }
  finishSprite(ctx, w, h, 871, 0.17);
});

prop('dock_crane', 490, 750, (ctx, w, h) => {
  const baseY = h * 0.92;
  contactShadow(ctx, 250, baseY - 8, 180, 26, 0.64);
  // rail-mounted base & concrete pad
  fillPath(ctx, (c) => traceRound(c, 96, baseY - 56, 300, 56, 10), lin(ctx, 0, baseY - 56, 0, baseY, [[0, '#9aa49c'], [0.26, '#6e7972'], [0.62, '#3d4843'], [0.86, '#202825'], [1, '#0c1110']]));
  clipTo(ctx, (c) => traceRound(c, 96, baseY - 56, 300, 56, 10), (c) => {
    noiseOver(c, 94, baseY - 58, 304, 60, { seed: 901, alpha: 0.4, scale: 1.3, cells: 5 });
    hazardStripes(c, 100, baseY - 24, 292, 16, 12, '#c9a53a', '#14140f', 0.9);
    for (let i = 0; i < 6; i += 1) softEllipse(c, 130 + i * 44, baseY - 40, 18, 6, C.moss, 0.5);
  });
  strokeTrace(ctx, (c) => traceRound(c, 96, baseY - 56, 300, 56, 10), 'rgba(5,8,7,0.94)', 4, 1);
  // rails + wheels
  fillPath(ctx, (c) => traceRound(c, 88, baseY - 20, 316, 12, 4), lin(ctx, 0, baseY - 20, 0, baseY - 8, [[0, '#c4d0ca'], [0.35, '#5c6b67'], [0.72, '#2c3735'], [1, '#0c1110']]));
  for (const wx of [128, 208, 290, 362]) {
    fillPath(ctx, (c) => traceEllipse(c, wx, baseY - 12, 18, 16), rad(ctx, wx - 5, baseY - 17, 1, 20, [[0, '#8a9994'], [0.5, '#3d4a47'], [1, '#0c1110']]));
    strokeTrace(ctx, (c) => traceEllipse(c, wx, baseY - 12, 18, 16), 'rgba(5,8,7,0.94)', 2.8, 1);
    fillPath(ctx, (c) => traceEllipse(c, wx, baseY - 12, 7, 6), '#d9b040');
  }
  // turntable / slewing ring
  fillPath(ctx, (c) => traceRound(c, 176, baseY - 94, 150, 46, 12), lin(ctx, 176, 0, 326, 0, [[0, '#1e2827'], [0.28, '#5c6b67'], [0.5, '#c2ccc6'], [0.68, '#6d7c78'], [0.88, '#2c3735'], [1, '#0c1110']]));
  for (let i = 0; i < 8; i += 1) rivets(ctx, [[190 + i * 16, baseY - 78]], 2.8);
  strokeTrace(ctx, (c) => traceRound(c, 176, baseY - 94, 150, 46, 12), 'rgba(5,8,7,0.94)', 3.4, 1);

  // ---- operator cab (left, white/teal with warm window) ----
  const cabPts: Pt[] = [[128, baseY - 96], [128, baseY - 200], [154, baseY - 238], [238, baseY - 238], [264, baseY - 204], [264, baseY - 96]];
  fillPath(ctx, (c) => traceSmooth(c, cabPts, true, 0.18), lin(ctx, 128, baseY - 240, 264, baseY - 96, [[0, '#f2ecd6'], [0.24, '#d2c8a8'], [0.54, '#9a9072'], [0.8, '#5c563e'], [1, '#242014']]));
  clipTo(ctx, (c) => traceSmooth(c, cabPts, true, 0.18), (c) => {
    // teal band + hazard stripes
    fillPath(c, (p) => traceRectPlain(p, 126, baseY - 140, 140, 46), lin(c, 0, baseY - 140, 0, baseY - 94, [[0, '#2c6a62'], [0.5, '#1c4c46'], [1, '#0c2a26']]));
    hazardStripes(c, 128, baseY - 114, 136, 16, 11, '#d9b040', '#14140f', 0.9);
    // window (warm, operator silhouette)
    litWindow(c, 148, baseY - 216, 86, 62, { warm: 1, glowR: 60, mullions: [1, 0], frame: '#221a10', seed: 911 });
    c.fillStyle = 'rgba(60,36,16,0.66)';
    c.beginPath();
    c.ellipse(190, baseY - 180, 15, 19, 0, 0, Math.PI * 2);
    c.fill();
    c.fillRect(176, baseY - 168, 30, 22);
    // roof lamp & mirror
    fillPath(c, (p) => traceRound(p, 162, baseY - 250, 66, 14, 5), lin(c, 0, baseY - 250, 0, baseY - 236, [[0, '#c4d0ca'], [0.45, '#5c6b67'], [1, '#141b1a']]));
    softEllipse(c, 150, baseY - 228, 22, 8, '#fffbe8', 0.6);
    // door seam & handle
    c.strokeStyle = 'rgba(8,8,6,0.8)';
    c.lineWidth = 4;
    c.beginPath();
    c.moveTo(242, baseY - 230);
    c.lineTo(242, baseY - 100);
    c.stroke();
    fillPath(c, (p) => traceRound(p, 230, baseY - 172, 8, 26, 3), lin(c, 0, baseY - 172, 0, baseY - 146, [[0, '#fff8e0'], [0.5, C.brassLit], [1, C.brassDark]]));
    // rust & wet
    rustPatch(c, 250, baseY - 120, 16, 16, 912, 0.7);
    rustPatch(c, 142, baseY - 158, 12, 12, 913, 0.6);
    wetLine(c, [[140, baseY - 232], [190, baseY - 244], [238, baseY - 234]], 'rgba(255,255,246,0.64)', 3.6, 0.66);
    noiseOver(c, 126, baseY - 252, 142, 158, { seed: 914, alpha: 0.38, scale: 1.3, cells: 5 });
  });
  strokeTrace(ctx, (c) => traceSmooth(c, cabPts, true, 0.18), 'rgba(8,7,5,0.94)', 4, 1);
  // exhaust stack
  fillPath(ctx, (c) => traceRound(c, 132, baseY - 276, 16, 44, 6), lin(ctx, 132, 0, 148, 0, [[0, '#3d4a47'], [0.45, '#1c2423'], [1, '#080c0b']]));
  for (const [sx, sy, sr, al] of [[140, baseY - 286, 10, 0.26], [154, baseY - 300, 14, 0.16]] as const) softEllipse(ctx, sx, sy, sr, sr * 0.8, '#d9d4c0', al);

  // ---- lattice jib boom, rising to the upper right ----
  const boomRoot: Pt = [296, baseY - 108];
  const boomTip: Pt = [462, 70];
  const bdir = [boomTip[0] - boomRoot[0], boomTip[1] - boomRoot[1]];
  const blen = Math.hypot(bdir[0], bdir[1]);
  const ux = bdir[0] / blen;
  const uy = bdir[1] / blen;
  const nx = -uy;
  const ny = ux;
  const widthAt = (t: number) => lerp(38, 16, t);
  const bAt = (t: number, side: number): Pt => [boomRoot[0] + ux * blen * t + nx * widthAt(t) * side, boomRoot[1] + uy * blen * t + ny * widthAt(t) * side];
  // chords
  for (const side of [-1, 1] as const) {
    const pts: Pt[] = [];
    for (let i = 0; i <= 8; i += 1) pts.push(bAt(i / 8, side));
    const t = tubeEdges(pts, 9, 6, 8);
    fillPath(ctx, (c) => traceEdges(c, t.l, t.r), lin(ctx, 250, 0, 500, 0, [[0, '#0c1110'], [0.28, '#3d4a47'], [0.5, '#a8b6b0'], [0.72, '#4a5856'], [0.9, '#232d2b'], [1, '#080c0b']]));
    clipTo(ctx, (c) => traceEdges(c, t.l, t.r), (c) => {
      for (let k = 0; k < 3; k += 1) {
        if (k % 2 === 0) {
          c.fillStyle = 'rgba(190,52,36,0.84)';
          c.fillRect(260, 170 + k * 100, 240, 24);
        }
      }
      rustPatch(c, 360, 250, 12, 26, 920 + side, 0.76);
      noiseOver(c, 250, 60, 260, 380, { seed: 922 + side, alpha: 0.36, scale: 1.2, cells: 5 });
      wetLine(c, pts.map(([x, y]) => [x - 2, y - 2] as Pt), 'rgba(244,250,246,0.56)', 2.6, 0.62);
    });
    strokeTrace(ctx, (c) => traceEdges(c, t.l, t.r), 'rgba(5,8,7,0.94)', 2.8, 1);
  }
  // lattice web (zig-zag)
  const segs = 9;
  for (let i = 0; i < segs; i += 1) {
    const t0 = i / segs;
    const t1 = (i + 1) / segs;
    for (const [sa, sb] of [[-1, 1], [1, -1]] as const) {
      const p0 = bAt(t0, sa);
      const p1 = bAt(t1, sb);
      const t = tubeEdges([p0, p1], 4.2, 3.4, 4);
      fillPath(ctx, (c) => traceEdges(c, t.l, t.r), lin(ctx, 250, 0, 500, 0, [[0, '#141b1a'], [0.4, '#4a5856'], [0.6, '#98a8a2'], [0.82, '#2c3735'], [1, '#0c1110']]));
      strokeTrace(ctx, (c) => traceEdges(c, t.l, t.r), 'rgba(5,8,7,0.92)', 2.2, 1);
    }
    // transverse strut
    const pa = bAt(t0, -1);
    const pb = bAt(t0, 1);
    const st = tubeEdges([pa, pb], 3.6, 3.6, 3);
    fillPath(ctx, (c) => traceEdges(c, st.l, st.r), '#33403d');
  }
  // boom tip sheave & cables
  fillPath(ctx, (c) => traceEllipse(c, boomTip[0], boomTip[1], 18, 16), lin(ctx, 0, boomTip[1] - 16, 0, boomTip[1] + 16, [[0, '#c4d0ca'], [0.4, '#5c6b67'], [0.78, '#232d2b'], [1, '#0c1110']]));
  strokeTrace(ctx, (c) => traceEllipse(c, boomTip[0], boomTip[1], 18, 16), 'rgba(5,8,7,0.94)', 3, 1);
  fillPath(ctx, (c) => traceEllipse(c, boomTip[0], boomTip[1], 7, 6), '#d9b040');
  // hoist cables (two falls) & hook block
  const hookX = 432;
  const hookY = 404;
  for (const dx of [-7, 7]) {
    ctx.strokeStyle = 'rgba(8,10,9,0.94)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(boomTip[0] + dx, boomTip[1] + 8);
    ctx.lineTo(hookX + dx, hookY - 24);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(200,214,208,0.68)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(boomTip[0] + dx - 1, boomTip[1] + 8);
    ctx.lineTo(hookX + dx - 1, hookY - 24);
    ctx.stroke();
  }
  // hook block
  fillPath(ctx, (c) => traceRound(c, hookX - 22, hookY - 26, 44, 36, 9), lin(ctx, hookX - 22, 0, hookX + 22, 0, [[0, '#d9b040'], [0.35, '#b0842a'], [0.72, '#5a3e10'], [1, '#241808']]));
  strokeTrace(ctx, (c) => traceRound(c, hookX - 22, hookY - 26, 44, 36, 9), 'rgba(6,8,6,0.94)', 3, 1);
  fillPath(ctx, (c) => traceEllipse(c, hookX, hookY - 10, 12, 10), lin(ctx, 0, hookY - 20, 0, hookY, [[0, '#c4d0ca'], [0.5, '#5c6b67'], [1, '#1c2423']]));
  // hook
  ctx.strokeStyle = 'rgba(6,8,6,0.96)';
  ctx.lineWidth = 12;
  ctx.beginPath();
  ctx.arc(hookX, hookY + 20, 16, -0.6, Math.PI * 0.9);
  ctx.stroke();
  ctx.strokeStyle = '#c4d0ca';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.arc(hookX, hookY + 20, 16, -0.6, Math.PI * 0.9);
  ctx.stroke();
  // hazard stripe on the hook block
  hazardStripes(ctx, hookX - 22, hookY - 4, 44, 8, 7);
  // hanging cargo (a strapped crate) on a sling below the hook
  fillPath(ctx, (c) => traceRound(c, hookX - 32, hookY + 66, 64, 48, 5), lin(ctx, 0, hookY + 66, 0, hookY + 114, [[0, '#b09a68'], [0.34, '#7a6842'], [0.72, '#463a22'], [1, '#1c180e']]));
  clipTo(ctx, (c) => traceRound(c, hookX - 32, hookY + 66, 64, 48, 5), (c) => {
    c.strokeStyle = 'rgba(16,12,8,0.86)';
    c.lineWidth = 4;
    c.strokeRect(hookX - 29, hookY + 69, 58, 42);
    c.beginPath();
    c.moveTo(hookX - 28, hookY + 70);
    c.lineTo(hookX + 28, hookY + 110);
    c.stroke();
    textAt(c, 'NUBLAR', hookX, hookY + 88, 10, 'rgba(244,236,214,0.84)', { spacing: 1.6 });
    textAt(c, 'FREIGHT', hookX, hookY + 101, 7, 'rgba(244,236,214,0.66)', { font: F_EN_SANS, spacing: 1.2 });
    noiseOver(c, hookX - 34, hookY + 64, 68, 52, { seed: 931, alpha: 0.34, scale: 1, cells: 5 });
  });
  strokeTrace(ctx, (c) => traceRound(c, hookX - 32, hookY + 66, 64, 48, 5), 'rgba(8,7,5,0.94)', 2.8, 1);
  drawRope(ctx, [[hookX - 26, hookY + 66], [hookX - 34, hookY + 40], [hookX, hookY + 26], [hookX + 34, hookY + 40], [hookX + 26, hookY + 66]], 4.6, 4, '#8a7a52', { hi: '#e2d2a2', dark: '#2a2212', twist: true, seed: 932 });
  // ---- warning lights & boom sign ----
  fillPath(ctx, (c) => traceRound(c, boomTip[0] - 10, boomTip[1] - 34, 20, 20, 5), lin(ctx, 0, boomTip[1] - 34, 0, boomTip[1] - 14, [[0, '#5c6b67'], [1, '#141b1a']]));
  fillPath(ctx, (c) => traceEllipse(c, boomTip[0], boomTip[1] - 36, 8, 8), rad(ctx, boomTip[0] - 2, boomTip[1] - 38, 0.5, 10, [[0, '#fff0e0'], [0.4, C.redHot], [0.8, C.red], [1, '#3a0a06']]));
  glow(ctx, boomTip[0], boomTip[1] - 36, 40, C.red, 0.82);
  // amber flashing beacon on the cab roof
  fillPath(ctx, (c) => traceRound(c, 194, baseY - 266, 26, 18, 5), lin(ctx, 0, baseY - 266, 0, baseY - 248, [[0, '#f2e6b8'], [0.45, '#c9a53a'], [1, '#5a3e10']]));
  fillPath(ctx, (c) => traceRound(c, 199, baseY - 270, 16, 10, 4), rad(ctx, 205, baseY - 268, 1, 14, [[0, '#fffbe8'], [0.4, C.amber], [0.8, '#e08a30'], [1, '#7a3a14']]));
  glow(ctx, 207, baseY - 266, 44, C.sodium, 0.82);
  // stencil on the boom
  ctx.save();
  ctx.translate(362, 262);
  ctx.rotate(-0.68);
  textAt(ctx, 'NUBLAR', 0, 0, 18, 'rgba(240,232,206,0.82)', { spacing: 3.2, stroke: 'rgba(16,12,8,0.6)', lw: 2.4 });
  ctx.restore();
  // base warning sign
  parkSign(ctx, 108, baseY - 86, 86, 54, {
    bg: '#d9b03c', border: '#14150f', seed: 941, rust: 0.55,
    lines: [{ text: '吊装作业', size: 13, y: 17, font: F_CN_SERIF, color: '#14150f', weight: 800 }, { text: 'KEEP CLEAR', size: 7.4, y: 34, font: F_EN_SANS, color: '#14150f', spacing: 1.2 }],
  });
  // grass & debris
  for (let i = 0; i < 4; i += 1) {
    const r = rng(950 + i);
    leaf(ctx, 60 + i * 8, baseY - 4 - r() * 6, 40 + r() * 18, 12, -2.0 + i * 0.16, 7, TONES_FERN[2 + (i % 2)], { alpha: 0.94 });
  }
  grassBlades(ctx, 88, baseY + 4, 30, 9, 32, 951, [C.leafDark, C.leafMid, C.leaf], { lw: 2.4 });
  grassBlades(ctx, 408, baseY + 4, 32, 9, 30, 953, [C.leafDark, C.leafMid, C.leafLit], { lw: 2.4 });
  finishSprite(ctx, w, h, 961, 0.17);
});

prop('container', 460, 360, (ctx, w, h) => {
  const baseY = h * 0.92;
  contactShadow(ctx, 230, baseY - 8, 198, 24, 0.64);
  // mud & puddle
  fillPath(ctx, (c) => traceBlob(c, 230, baseY - 6, 204, 20, 5, 0.14, 14), lin(ctx, 0, baseY - 26, 0, baseY + 14, [[0, '#3a3022'], [0.55, '#1e1912'], [1, '#0a0c0a']]));
  softEllipse(ctx, 160, baseY - 8, 80, 8, '#27404a', 0.42);
  // ---- container body: 3/4 view (front face long side, right end with doors) ----
  // side face (left/front)
  const sidePts: Pt[] = [[30, 96], [58, 72], [330, 72], [330, baseY - 26], [56, baseY - 26], [30, baseY - 40]];
  fillPath(ctx, (c) => traceSmooth(c, sidePts, true, 0.1), lin(ctx, 30, 70, 330, baseY, [[0, '#d98a5a'], [0.2, '#b5643a'], [0.48, '#8a4426'], [0.76, '#5a2c18'], [1, '#24120a']]));
  clipTo(ctx, (c) => traceSmooth(c, sidePts, true, 0.1), (c) => {
    // corrugated ribs (vertical)
    for (let x = 42; x < 330; x += 18) {
      c.fillStyle = 'rgba(14,8,5,0.44)';
      c.fillRect(x, 76, 4.4, baseY - 106);
      c.fillStyle = 'rgba(255,226,190,0.24)';
      c.fillRect(x + 5.6, 76, 3.4, baseY - 106);
      c.fillStyle = 'rgba(14,8,5,0.22)';
      c.fillRect(x + 10, 76, 3, baseY - 106);
    }
    // top rail & bottom rail
    fillPath(c, (p) => traceRound(p, 34, 78, 300, 14, 4), lin(c, 0, 78, 0, 92, [[0, '#f2b688'], [0.35, '#c47a4e'], [0.72, '#7a4024'], [1, '#2e160c']]));
    fillPath(c, (p) => traceRound(p, 32, baseY - 46, 300, 16, 4), lin(c, 0, baseY - 46, 0, baseY - 30, [[0, '#a85a34'], [0.5, '#6d3520'], [1, '#24120a']]));
    // stencil branding
    textAt(c, 'NUBLAR', 128, 148, 38, 'rgba(246,236,210,0.86)', { spacing: 5, stroke: 'rgba(30,14,8,0.55)', lw: 3.4 });
    textAt(c, 'FREIGHT', 128, 178, 17, 'rgba(246,236,210,0.72)', { spacing: 5, font: F_EN_SANS, weight: 800, stroke: 'rgba(30,14,8,0.5)', lw: 2.6 });
    textAt(c, 'NBLU 407 221 · 22G1', 128, 200, 11, 'rgba(246,236,210,0.56)', { spacing: 2, font: F_EN_SANS, weight: 700 });
    textAt(c, '雨林区 · 围栏物资', 128, 222, 12, 'rgba(246,236,210,0.62)', { font: F_CN_SANS, weight: 700, spacing: 2 });
    // rust, scuffs & dents
    const rr = rng(971);
    for (let i = 0; i < 9; i += 1) {
      const rx = 50 + rr() * 270;
      const ry = 90 + rr() * 150;
      rustPatch(c, rx, ry, 18 + rr() * 30, 22 + rr() * 40, 972 + i, 0.74);
    }
    for (let i = 0; i < 12; i += 1) {
      const r2 = rng(981 + i);
      softEllipse(c, 44 + r2() * 280, 86 + r2() * 170, 24 + r2() * 40, 10 + r2() * 14, i % 3 === 0 ? '#1a2a1c' : i % 3 === 1 ? '#3a3022' : '#e0a070', 0.3);
    }
    // wet highlights & grime at the base
    wetLine(c, [[46, 92], [110, 82], [200, 80], [322, 82]], 'rgba(255,246,226,0.62)', 3.6, 0.66);
    const gr = c.createLinearGradient(0, baseY - 100, 0, baseY - 26);
    gr.addColorStop(0, 'rgba(8,6,4,0)');
    gr.addColorStop(1, 'rgba(8,6,4,0.82)');
    c.fillStyle = gr;
    c.fillRect(30, baseY - 100, 302, 76);
    for (let i = 0; i < 6; i += 1) softEllipse(c, 60 + rr() * 250, baseY - 34 - rr() * 8, 20 + rr() * 26, 7 + rr() * 6, C.moss, 0.64);
    noiseOver(c, 28, 70, 306, baseY - 94, { seed: 982, alpha: 0.42, scale: 1.6, cells: 5 });
  });
  strokeTrace(ctx, (c) => traceSmooth(c, sidePts, true, 0.1), 'rgba(6,5,3,0.94)', 4.4, 1);
  // right end: door face
  const endPts: Pt[] = [[330, 72], [382, 62], [432, 82], [432, baseY - 32], [382, baseY - 18], [330, baseY - 26]];
  fillPath(ctx, (c) => traceSmooth(c, endPts, true, 0.1), lin(ctx, 330, 62, 432, baseY, [[0, '#c47a4e'], [0.3, '#96502e'], [0.66, '#5c2e18'], [1, '#20100a']]));
  clipTo(ctx, (c) => traceSmooth(c, endPts, true, 0.1), (c) => {
    // door seam & corrugation
    c.strokeStyle = 'rgba(8,5,3,0.86)';
    c.lineWidth = 5;
    c.beginPath();
    c.moveTo(382, 66);
    c.lineTo(382, baseY - 20);
    c.stroke();
    for (let x = 340; x < 430; x += 16) {
      c.fillStyle = 'rgba(12,7,4,0.42)';
      c.fillRect(x, 72, 4, baseY - 104);
      c.fillStyle = 'rgba(255,226,190,0.2)';
      c.fillRect(x + 4.6, 72, 3, baseY - 104);
    }
    // locking bars & handles
    for (const bx of [352, 376, 394, 416]) {
      fillPath(c, (p) => traceRound(p, bx - 3, 74, 6, baseY - 106, 2), lin(c, 0, 74, 0, baseY - 32, [[0, '#e0e8e2'], [0.4, '#8a9994'], [0.75, '#3d4a47'], [1, '#101615']]));
      strokeTrace(c, (p) => traceRound(c, bx - 3, 74, 6, baseY - 106, 2), 'rgba(6,8,6,0.9)', 2, 1);
      fillPath(c, (p) => traceRound(p, bx - 12, 178, 24, 12, 4), lin(c, 0, 178, 0, 190, [[0, '#d9b040'], [0.5, '#8a6420'], [1, '#3a280c']]));
      strokeTrace(c, (p) => traceRound(c, bx - 12, 178, 24, 12, 4), 'rgba(6,8,6,0.9)', 2.2, 1);
    }
    textAt(c, 'NUBLAR', 382, 112, 15, 'rgba(246,236,210,0.76)', { spacing: 2.4 });
    textAt(c, '221', 382, 132, 12, 'rgba(246,236,210,0.56)', { spacing: 2 });
    rustPatch(c, 362, 230, 18, 26, 983, 0.76);
    rustPatch(c, 414, baseY - 66, 14, 18, 984, 0.7);
    const gr2 = c.createLinearGradient(0, baseY - 90, 0, baseY - 20);
    gr2.addColorStop(0, 'rgba(8,6,4,0)');
    gr2.addColorStop(1, 'rgba(8,6,4,0.84)');
    c.fillStyle = gr2;
    c.fillRect(330, baseY - 90, 104, 76);
    wetLine(c, [[336, 80], [382, 68], [428, 86]], 'rgba(255,246,226,0.58)', 3.2, 0.64);
    noiseOver(c, 328, 60, 108, baseY - 86, { seed: 985, alpha: 0.42, scale: 1.4, cells: 5 });
  });
  strokeTrace(ctx, (c) => traceSmooth(c, endPts, true, 0.1), 'rgba(6,5,3,0.94)', 4.2, 1);
  // top face (roof) — visible sliver
  fillPath(ctx, (c) => tracePoly(c, [[30, 96], [58, 72], [330, 72], [382, 62], [432, 82], [400, 88], [330, 92], [62, 94]], true), lin(ctx, 30, 60, 420, 100, [[0, '#f2b688'], [0.35, '#c47a4e'], [0.7, '#8a4426'], [1, '#4a2414']]));
  clipTo(ctx, (c) => tracePoly(c, [[30, 96], [58, 72], [330, 72], [382, 62], [432, 82], [400, 88], [330, 92], [62, 94]], true), (c) => {
    wetLine(c, [[60, 82], [190, 76], [320, 76], [400, 68]], 'rgba(255,248,232,0.62)', 3.6, 0.64);
    for (let i = 0; i < 5; i += 1) softEllipse(c, 90 + i * 66, 82, 26, 5, C.moss, 0.5);
    noiseOver(c, 28, 60, 410, 40, { seed: 986, alpha: 0.36, scale: 1.2, cells: 5 });
  });
  strokeTrace(ctx, (c) => tracePoly(c, [[30, 96], [58, 72], [330, 72], [382, 62], [432, 82], [400, 88], [330, 92], [62, 94]], true), 'rgba(6,5,3,0.94)', 3.6, 1);
  // corner castings (steel)
  for (const [cx, cy] of [[58, 74], [330, 72], [432, 84], [330, baseY - 26], [56, baseY - 28], [432, baseY - 34]] as const) {
    fillPath(ctx, (c) => traceRound(c, cx - 13, cy - 11, 26, 22, 4), lin(ctx, 0, cy - 11, 0, cy + 11, [[0, '#c4d0ca'], [0.4, '#5c6b67'], [0.74, '#2c3735'], [1, '#0c1110']]));
    strokeTrace(ctx, (c) => traceRound(c, cx - 13, cy - 11, 26, 22, 4), 'rgba(6,8,6,0.94)', 2.6, 1);
    fillPath(ctx, (c) => traceRound(c, cx - 6, cy - 4, 12, 8, 2), 'rgba(10,12,10,0.8)');
  }
  // ground details: mud, grass & puddle reflection
  softEllipse(ctx, 170, baseY - 6, 120, 8, '#3a3022', 0.54);
  for (let i = 0; i < 4; i += 1) {
    const r = rng(990 + i);
    leaf(ctx, 44 + i * 8, baseY - 6 - r() * 6, 40 + r() * 18, 12, -2.0 + i * 0.16, 7, TONES_FERN[2 + (i % 2)], { alpha: 0.94 });
  }
  grassBlades(ctx, 60, baseY + 6, 30, 9, 32, 991, [C.leafDark, C.leafMid, C.leaf], { lw: 2.4 });
  grassBlades(ctx, 410, baseY + 6, 32, 9, 30, 993, [C.leafDark, C.leafMid, C.leafLit], { lw: 2.4 });
  finishSprite(ctx, w, h, 994, 0.17);
});

prop('rope_coil', 200, 155, (ctx, w, h) => {
  const baseY = h * 0.92;
  contactShadow(ctx, 100, baseY - 6, 76, 14, 0.58);
  fillPath(ctx, (c) => traceBlob(c, 100, baseY - 8, 82, 18, 4, 0.1, 14), lin(ctx, 0, baseY - 26, 0, baseY + 10, [[0, '#4a3a28'], [0.5, '#2a2218'], [1, '#0c0d0a']]));
  // 5 stacked rope loops
  for (let i = 0; i < 5; i += 1) {
    const rx = 68 - i * 5;
    const ry = 26 - i * 2.4;
    const cy = baseY - 22 - i * 9;
    ctx.strokeStyle = 'rgba(8,7,5,0.94)';
    ctx.lineWidth = 18;
    ctx.beginPath();
    ctx.ellipse(100, cy + 3, rx, ry, 0.06, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = i % 2 ? '#c4b484' : '#a89868';
    ctx.lineWidth = 14;
    ctx.beginPath();
    ctx.ellipse(100, cy, rx, ry, 0.06, 0, Math.PI * 2);
    ctx.stroke();
    // fibre twist marks
    for (let k = 0; k < 18; k += 1) {
      const a = (k / 18) * Math.PI * 2;
      const px = 100 + Math.cos(a) * rx;
      const py = cy + Math.sin(a) * ry;
      ctx.strokeStyle = k % 2 ? 'rgba(70,56,32,0.7)' : 'rgba(246,236,204,0.6)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(px - 4, py - 6);
      ctx.lineTo(px + 5, py + 6);
      ctx.stroke();
    }
    // lit top & shaded underside
    ctx.strokeStyle = 'rgba(255,248,222,0.36)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.ellipse(100, cy - 2, rx * 0.94, ry * 0.9, 0.06, Math.PI * 1.08, Math.PI * 1.82);
    ctx.stroke();
  }
  // loose end trailing off
  drawRope(ctx, [[150, baseY - 32], [172, baseY - 18], [186, baseY - 6], [176, baseY + 2]], 8, 7, '#b8a878', { hi: '#f2e4b8', dark: '#3a3020', twist: true, seed: 1001 });
  // brass cleat at the side
  fillPath(ctx, (c) => traceRound(c, 24, baseY - 36, 44, 12, 5), lin(ctx, 0, baseY - 36, 0, baseY - 24, [[0, '#fff0bc'], [0.35, C.brassLit], [0.72, C.brass], [1, C.brassDark]]));
  fillPath(ctx, (c) => traceRound(c, 34, baseY - 44, 10, 12, 4), lin(ctx, 34, 0, 44, 0, [[0, '#fff0bc'], [0.5, C.brassLit], [1, C.brassDark]]));
  fillPath(ctx, (c) => traceRound(c, 48, baseY - 44, 10, 12, 4), lin(ctx, 48, 0, 58, 0, [[0, '#fff0bc'], [0.5, C.brassLit], [1, C.brassDark]]));
  strokeTrace(ctx, (c) => traceRound(c, 24, baseY - 36, 44, 12, 5), 'rgba(8,7,5,0.9)', 2.4, 1);
  rustPatch(ctx, 36, baseY - 28, 10, 8, 1002, 0.6);
  // wet deck sheen + small puddle
  gPuddle(ctx, 150, baseY - 10, 34, 10, 1003, '#2a3c3e', 0.7);
  grassBlades(ctx, 26, baseY + 4, 18, 5, 20, 1004, [C.leafDark, C.leafMid, C.leaf], { lw: 2 });
  finishSprite(ctx, w, h, 1005, 0.15);
});

prop('life_ring', 160, 170, (ctx, w, h) => {
  const baseY = h * 0.92;
  contactShadow(ctx, 80, baseY - 4, 60, 11, 0.58);
  // wooden post / hook
  fillPath(ctx, (c) => traceRound(c, 66, 20, 28, baseY - 24, 5), lin(ctx, 66, 0, 94, 0, [[0, '#1a120c'], [0.32, '#5c4124'], [0.52, '#a07a48'], [0.74, '#4a3420'], [1, '#160f09']]));
  clipTo(ctx, (c) => traceRound(c, 66, 20, 28, baseY - 24, 5), (c) => {
    for (let i = 0; i < 6; i += 1) {
      c.strokeStyle = 'rgba(10,7,4,0.56)';
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(68, 40 + i * 20);
      c.quadraticCurveTo(80, 46 + i * 20, 94, 40 + i * 20);
      c.stroke();
    }
    rustPatch(c, 84, 110, 8, 18, 1011, 0.5);
    wetLine(c, [[74, 32], [74, 140]], 'rgba(248,240,220,0.46)', 2.4, 0.56);
  });
  strokeTrace(ctx, (c) => traceRound(c, 66, 20, 28, baseY - 24, 5), 'rgba(8,6,4,0.94)', 3, 1);
  // life ring hanging on the post — orange with white bands & rope
  const ring = (cx: number, cy: number, R: number, lw: number) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-0.14);
    // rope around the ring
    ctx.strokeStyle = 'rgba(8,8,6,0.94)';
    ctx.lineWidth = lw + 14;
    ctx.beginPath();
    ctx.arc(0, 0, R, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = '#efe6cc';
    ctx.lineWidth = lw;
    ctx.beginPath();
    ctx.arc(0, 0, R, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = '#e06a2a';
    ctx.lineWidth = lw;
    for (let i = 0; i < 4; i += 1) {
      ctx.beginPath();
      ctx.arc(0, 0, R, (i * Math.PI) / 2 + 0.22, (i * Math.PI) / 2 + 0.92);
      ctx.stroke();
    }
    // weathered highlight & shade
    ctx.strokeStyle = 'rgba(255,250,232,0.54)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, 0, R + lw * 0.28, Math.PI * 1.06, Math.PI * 1.78);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(40,24,10,0.44)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(0, 0, R - lw * 0.3, Math.PI * 0.1, Math.PI * 0.84);
    ctx.stroke();
    // scuffs & salt stains
    for (let i = 0; i < 6; i += 1) {
      const r = rng(1021 + i);
      const a = r() * Math.PI * 2;
      softEllipse(ctx, Math.cos(a) * R, Math.sin(a) * R, 6 + r() * 6, 4 + r() * 4, i % 2 ? '#b8ac8c' : '#f6f2e0', 0.5);
    }
    // grab rope loops
    for (let i = 0; i < 4; i += 1) {
      const a = (i * Math.PI) / 2 + 0.57;
      const px = Math.cos(a) * (R + lw * 0.56);
      const py = Math.sin(a) * (R + lw * 0.56);
      ctx.strokeStyle = 'rgba(8,8,6,0.94)';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.arc(px, py, 9, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = '#c4b484';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(px, py, 9, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  };
  ring(86, 78, 38, 17);
  // hook & rope from the post
  fillPath(ctx, (c) => traceRound(c, 76, 34, 24, 12, 5), lin(ctx, 0, 34, 0, 46, [[0, '#c4d0ca'], [0.4, '#5c6b67'], [0.76, '#232d2b'], [1, '#0c1110']]));
  strokeTrace(ctx, (c) => traceRound(c, 76, 34, 24, 12, 5), 'rgba(6,9,8,0.94)', 2.6, 1);
  drawRope(ctx, [[88, 46], [92, 34], [84, 26], [74, 28]], 5, 4.4, '#c4b484', { hi: '#f2e4b8', dark: '#3a3020', twist: true, seed: 1031 });
  // small plaque
  parkSign(ctx, 36, baseY - 36, 74, 26, {
    bg: '#17352f', border: '#e0b451', seed: 1041, rust: 0.6,
    lines: [{ text: '救生圈 · LIFE', size: 9.4, y: 14, font: F_CN_SANS, color: '#f2e6c0', weight: 700, spacing: 1 }],
  });
  grassBlades(ctx, 30, baseY + 2, 18, 5, 22, 1051, [C.leafDark, C.leafMid, C.leaf], { lw: 2 });
  grassBlades(ctx, 126, baseY + 2, 18, 5, 20, 1053, [C.leafDark, C.leafMid, C.leafLit], { lw: 2 });
  finishSprite(ctx, w, h, 1054, 0.15);
});

prop('dock_gate', 470, 380, (ctx, w, h) => {
  const baseY = h * 0.92;
  contactShadow(ctx, w * 0.5, baseY - 6, 214, 24, 0.64);
  // concrete apron
  fillPath(ctx, (c) => traceBlob(c, w * 0.5, baseY - 8, 212, 24, 4, 0.1, 14), lin(ctx, 0, baseY - 32, 0, baseY + 14, [[0, '#7d857d'], [0.45, '#4a554f'], [1, '#1a211e']]));
  softEllipse(ctx, 200, baseY - 8, 90, 8, '#27404a', 0.44);
  hazardStripes(ctx, 60, baseY - 20, 350, 14, 12, '#d9b040', '#14140f', 0.84);
  // heavy steel posts
  for (const px of [40, 430]) {
    fillPath(ctx, (c) => traceRound(c, px - 26, 86, 52, baseY - 98, 8), lin(ctx, px - 26, 0, px + 26, 0, [[0, '#0c1110'], [0.24, '#3d4a47'], [0.46, '#c2ccc6'], [0.62, '#6d7c78'], [0.84, '#2c3735'], [1, '#0a0f0e']]));
    clipTo(ctx, (c) => traceRound(c, px - 26, 86, 52, baseY - 98, 8), (c) => {
      hazardStripes(c, px - 26, baseY - 70, 52, 26, 13);
      rustPatch(c, px + 10, 250, 12, 28, px, 0.82);
      rustPatch(c, px - 8, 160, 8, 16, px + 1, 0.62);
      noiseOver(c, px - 28, 84, 56, baseY - 94, { seed: 1061 + px, alpha: 0.4, scale: 1.2, cells: 5 });
      wetLine(c, [[px - 10, 104], [px - 10, 280]], 'rgba(240,246,240,0.56)', 2.8, 0.62);
    });
    strokeTrace(ctx, (c) => traceRound(c, px - 26, 86, 52, baseY - 98, 8), 'rgba(5,8,7,0.94)', 3.6, 1);
    // post cap & base plate
    fillPath(ctx, (c) => traceRound(c, px - 32, 76, 64, 18, 6), lin(ctx, 0, 76, 0, 94, [[0, '#c4d0ca'], [0.35, '#5c6b67'], [0.72, '#2a3331'], [1, '#0c1110']]));
    strokeTrace(ctx, (c) => traceRound(c, px - 32, 76, 64, 18, 6), 'rgba(5,8,7,0.94)', 3, 1);
    fillPath(ctx, (c) => traceRound(c, px - 34, baseY - 26, 68, 18, 5), lin(ctx, 0, baseY - 26, 0, baseY - 8, [[0, '#8a9a94'], [0.45, '#3d4a47'], [1, '#0c1110']]));
    rivets(ctx, [[px - 24, baseY - 17], [px + 24, baseY - 17]], 3);
  }
  // sliding chain-link gate leaf (closed) — frame + mesh + diagonal brace + hazard bottom
  chainLink(ctx, 76, 110, 396, baseY - 54, 33, 17, 0.88);
  const frame = (x: number, y: number, wd: number, ht: number) => {
    fillPath(ctx, (c) => traceRound(c, x, y, wd, ht, 4), lin(ctx, 0, y, 0, y + ht, [[0, '#c4d0ca'], [0.35, '#6d7c78'], [0.72, '#2a3333'], [1, '#0c1110']]));
    strokeTrace(ctx, (c) => traceRound(c, x, y, wd, ht, 4), 'rgba(5,8,7,0.94)', 2.6, 1);
  };
  frame(66, 100, 340, 16);
  frame(66, baseY - 62, 340, 16);
  frame(66, 110, 16, baseY - 168);
  frame(390, 110, 16, baseY - 168);
  // diagonal brace
  const br = tubeEdges([[84, 126], [380, baseY - 78]], 7, 7, 6);
  fillPath(ctx, (c) => traceEdges(c, br.l, br.r), lin(ctx, 80, 0, 390, 0, [[0, '#0c1110'], [0.35, '#4a5856'], [0.55, '#a8b6b0'], [0.78, '#3d4a47'], [1, '#0c1110']]));
  strokeTrace(ctx, (c) => traceEdges(c, br.l, br.r), 'rgba(5,8,7,0.94)', 2.6, 1);
  hazardStripes(ctx, 84, baseY - 56, 304, 12, 12, '#d9b040', '#14140f', 0.92);
  // centre latch + chain + padlock
  fillPath(ctx, (c) => traceRound(c, 224, 170, 22, 52, 6), lin(ctx, 224, 0, 246, 0, [[0, '#f2f6f2'], [0.35, '#8a9994'], [0.72, '#3d4a47'], [1, '#0c1110']]));
  strokeTrace(ctx, (c) => traceRound(c, 224, 170, 22, 52, 6), 'rgba(5,8,7,0.94)', 2.8, 1);
  drawRope(ctx, [[218, 196], [202, 220], [210, 250], [228, 268], [248, 250], [252, 220], [240, 198]], 5, 4.2, '#7c8782', { hi: '#d4ded8', dark: '#1e2624', twist: false, seed: 1071 });
  fillPath(ctx, (c) => traceRound(c, 216, 238, 26, 30, 7), lin(ctx, 216, 0, 242, 0, [[0, '#fff0bc'], [0.35, C.brassLit], [0.72, C.brass], [1, '#3a280e']]));
  strokeTrace(ctx, (c) => traceRound(c, 216, 238, 26, 30, 7), 'rgba(8,7,5,0.94)', 2.8, 1);
  fillPath(ctx, (c) => traceRound(c, 223, 246, 12, 14, 3), 'rgba(20,16,8,0.9)');
  // sign: 码头 DOCK / 车辆通道
  parkSign(ctx, 170, 40, 176, 54, {
    bg: '#17352f', border: '#e0b451', seed: 1081, rust: 0.86, hazard: true,
    lines: [
      { text: '码头 · DOCK', size: 21, y: 20, font: F_CN_SERIF, color: '#f6edd6', spacing: 2, weight: 800 },
      { text: '车辆通道 · KEEP CLEAR', size: 8.4, y: 39, font: F_CN_SANS, color: '#f2b85c', spacing: 1.2, weight: 700 },
    ],
  });
  // amber warning beacon on the left post
  fillPath(ctx, (c) => traceRound(c, 26, 58, 28, 22, 6), lin(ctx, 0, 58, 0, 80, [[0, '#7d8c87'], [0.5, '#3a4743'], [1, '#101615']]));
  fillPath(ctx, (c) => traceEllipse(c, 40, 68, 10, 9), rad(ctx, 37, 65, 0.5, 12, [[0, '#fffbe8'], [0.38, C.amber], [0.78, '#e06a2a'], [1, '#5a2408']]));
  glow(ctx, 40, 68, 50, C.sodium, 0.84);
  glow(ctx, 40, 68, 22, C.gold, 0.86);
  // control box on the right post
  fillPath(ctx, (c) => traceRound(c, 386, 190, 54, 66, 6), lin(ctx, 386, 0, 440, 0, [[0, '#b8c4be'], [0.3, '#5c6b67'], [0.68, '#2c3735'], [1, '#0c1110']]));
  clipTo(ctx, (c) => traceRound(c, 386, 190, 54, 66, 6), (c) => {
    fillPath(c, (p) => traceRound(p, 394, 198, 38, 16, 3), '#0c1414');
    textAt(c, 'GATE', 413, 206, 7.6, '#8ff2c0', { font: 'Menlo,monospace', weight: 700, spacing: 0.8 });
    for (let i = 0; i < 3; i += 1) {
      fillPath(c, (p) => traceEllipse(p, 400 + i * 13, 228, 4.6, 4.6), rad(c, 399 + i * 13, 227, 0.4, 6, [[0, '#fffbe8'], [0.45, i === 0 ? '#7fe0a0' : i === 1 ? C.amber : C.red], [1, '#3a1a0c']]));
      glow(c, 400 + i * 13, 228, 10, i === 0 ? '#7fe0a0' : i === 1 ? C.amber : C.red, 0.5);
    }
    fillPath(c, (p) => traceRound(p, 394, 242, 38, 8, 3), '#ffc04a');
    hazardStripes(c, 386, 250, 54, 8, 7);
    rustPatch(c, 428, 236, 8, 8, 1091, 0.7);
    noiseOver(c, 384, 188, 58, 70, { seed: 1092, alpha: 0.36, scale: 1, cells: 5 });
  });
  strokeTrace(ctx, (c) => traceRound(c, 386, 190, 54, 66, 6), 'rgba(5,8,7,0.94)', 2.8, 1);
  // red light strip on the gate header
  fillPath(ctx, (c) => traceRound(c, 180, 88, 120, 14, 5), lin(ctx, 0, 88, 0, 102, [[0, '#3a1410'], [0.5, '#1e0c09'], [1, '#0c0504']]));
  strokeTrace(ctx, (c) => traceRound(c, 180, 88, 120, 14, 5), 'rgba(8,6,5,0.94)', 2.4, 1);
  textAt(ctx, 'LOCKED · 关闭', 240, 96, 9, '#ff7a5a', { font: F_CN_SANS, weight: 800, spacing: 1.2 });
  fillPath(ctx, (c) => traceEllipse(c, 192, 95, 4, 4), rad(ctx, 191, 94, 0.4, 5, [[0, '#fffbe8'], [0.4, C.redHot], [1, '#5a0e08']]));
  glow(ctx, 192, 95, 18, C.red, 0.64);
  // moss & grass
  for (let i = 0; i < 5; i += 1) {
    const r = rng(1100 + i);
    leaf(ctx, 22 + i * 7, baseY - 4 - r() * 6, 40 + r() * 18, 12, -2.0 + i * 0.16, 7, TONES_FERN[2 + (i % 2)], { alpha: 0.92 });
  }
  grassBlades(ctx, 22, baseY + 2, 26, 8, 28, 1101, [C.leafDark, C.leafMid, C.leaf], { lw: 2.2 });
  grassBlades(ctx, 448, baseY + 2, 26, 8, 26, 1103, [C.leafDark, C.leafMid, C.leafLit], { lw: 2.2 });
  finishSprite(ctx, w, h, 1104, 0.16);
});

prop('fence_gate', 430, 340, (ctx, w, h) => {
  const baseY = h * 0.92;
  contactShadow(ctx, w * 0.5, baseY - 6, 194, 22, 0.62);
  // gravel apron
  fillPath(ctx, (c) => traceBlob(c, w * 0.5, baseY - 8, 196, 22, 4, 0.1, 14), lin(ctx, 0, baseY - 30, 0, baseY + 12, [[0, '#7a7566'], [0.45, '#4a463c'], [1, '#18160f']]));
  softEllipse(ctx, 180, baseY - 8, 80, 7, '#27404a', 0.4);
  // steel tube posts
  for (const px of [48, 390]) {
    fillPath(ctx, (c) => traceRound(c, px - 18, 78, 36, baseY - 88, 6), lin(ctx, px - 18, 0, px + 18, 0, [[0, '#0c1110'], [0.26, '#3d4a47'], [0.48, '#c2ccc6'], [0.64, '#6d7c78'], [0.86, '#2c3735'], [1, '#0a0f0e']]));
    clipTo(ctx, (c) => traceRound(c, px - 18, 78, 36, baseY - 88, 6), (c) => {
      hazardStripes(c, px - 18, 150, 36, 24, 12);
      rustPatch(c, px + 6, 240, 9, 20, px, 0.82);
      noiseOver(c, px - 20, 76, 40, baseY - 84, { seed: 1111 + px, alpha: 0.4, scale: 1.2, cells: 5 });
      wetLine(c, [[px - 7, 96], [px - 7, 240]], 'rgba(240,246,240,0.56)', 2.6, 0.62);
    });
    strokeTrace(ctx, (c) => traceRound(c, px - 18, 78, 36, baseY - 88, 6), 'rgba(5,8,7,0.94)', 3.4, 1);
    fillPath(ctx, (c) => traceRound(c, px - 24, 68, 48, 16, 5), lin(ctx, 0, 68, 0, 84, [[0, '#c4d0ca'], [0.35, '#5c6b67'], [0.72, '#2a3331'], [1, '#0c1110']]));
    strokeTrace(ctx, (c) => traceRound(c, px - 24, 68, 48, 16, 5), 'rgba(5,8,7,0.94)', 2.8, 1);
    fillPath(ctx, (c) => traceRound(c, px - 26, baseY - 24, 52, 16, 4), lin(ctx, 0, baseY - 24, 0, baseY - 8, [[0, '#8a9a94'], [0.45, '#3d4a47'], [1, '#0c1110']]));
    rivets(ctx, [[px - 17, baseY - 16], [px + 17, baseY - 16]], 2.8);
  }
  // gate: steel tube frame + chain-link + centre seam (double swing gate)
  chainLink(ctx, 74, 106, 364, baseY - 52, 41, 17, 0.86);
  const fr = (x: number, y: number, wd: number, ht: number) => {
    fillPath(ctx, (c) => traceRound(c, x, y, wd, ht, 4), lin(ctx, 0, y, 0, y + ht, [[0, '#c4d0ca'], [0.35, '#6d7c78'], [0.72, '#2a3333'], [1, '#0c1110']]));
    strokeTrace(ctx, (c) => traceRound(c, x, y, wd, ht, 4), 'rgba(5,8,7,0.94)', 2.6, 1);
  };
  fr(64, 96, 306, 15);
  fr(64, baseY - 60, 306, 15);
  fr(64, 106, 15, baseY - 162);
  fr(355, 106, 15, baseY - 162);
  fr(212, 106, 11, baseY - 162);
  // diagonal braces on each leaf
  for (const [ax, bx] of [[84, 208], [362, 228]] as const) {
    const t = tubeEdges([[ax, 122], [bx, baseY - 84]], 5.4, 5.4, 6);
    fillPath(ctx, (c) => traceEdges(c, t.l, t.r), lin(ctx, 0, 120, 0, baseY - 80, [[0, '#0c1110'], [0.35, '#4a5856'], [0.55, '#a8b6b0'], [0.78, '#3d4a47'], [1, '#0c1110']]));
    strokeTrace(ctx, (c) => traceEdges(c, t.l, t.r), 'rgba(5,8,7,0.94)', 2.4, 1);
  }
  hazardStripes(ctx, 80, baseY - 56, 278, 11, 11, '#d9b040', '#14140f', 0.9);
  // centre latch + chain
  fillPath(ctx, (c) => traceRound(c, 200, 168, 36, 20, 6), lin(ctx, 200, 0, 236, 0, [[0, '#f2f6f2'], [0.35, '#8a9994'], [0.72, '#3d4a47'], [1, '#0c1110']]));
  strokeTrace(ctx, (c) => traceRound(c, 200, 168, 36, 20, 6), 'rgba(5,8,7,0.94)', 2.8, 1);
  drawRope(ctx, [[206, 188], [196, 214], [204, 242], [222, 254], [238, 240], [242, 214], [232, 190]], 4.8, 4, '#c4b484', { hi: '#f2e4b8', dark: '#3a3020', twist: true, seed: 1121 });
  // warning sign on the gate
  parkSign(ctx, 132, 120, 112, 70, {
    bg: '#d9b03c', border: '#14150f', seed: 1131, rust: 0.55,
    lines: [
      { text: '⚠', size: 22, y: 18, color: '#14150f', font: F_EN_SANS },
      { text: '周界围栏', size: 16, y: 42, font: F_CN_SERIF, color: '#14150f', weight: 800 },
      { text: 'PERIMETER · 03', size: 7.4, y: 58, font: F_EN_SANS, color: '#14150f', spacing: 1.2 },
    ],
  });
  // amber lamp on right post
  fillPath(ctx, (c) => traceRound(c, 376, 46, 28, 26, 5), lin(ctx, 0, 46, 0, 72, [[0, '#7d8c87'], [0.5, '#3a4743'], [1, '#101615']]));
  fillPath(ctx, (c) => traceEllipse(c, 390, 56, 10, 9), rad(ctx, 387, 53, 0.5, 12, [[0, '#fffbe8'], [0.38, C.amber], [0.78, '#e06a2a'], [1, '#5a2408']]));
  glow(ctx, 390, 56, 46, C.sodium, 0.84);
  // top rail & sign header
  fillPath(ctx, (c) => traceRound(c, 60, 88, 316, 12, 4), lin(ctx, 0, 88, 0, 100, [[0, '#aab8b2'], [0.35, '#5c6b67'], [0.72, '#2a3331'], [1, '#0c1110']]));
  strokeTrace(ctx, (c) => traceRound(c, 60, 88, 316, 12, 4), 'rgba(5,8,7,0.94)', 2.6, 1);
  parkSign(ctx, 140, 30, 150, 44, {
    bg: '#17352f', border: '#e0b451', seed: 1141, rust: 0.82,
    lines: [{ text: '周界 · 03', size: 17, y: 18, font: F_CN_SERIF, color: '#f6edd6', spacing: 2, weight: 800 }, { text: 'PERIMETER GATE', size: 7, y: 33, font: F_EN_SANS, color: '#f2b85c', spacing: 1.8 }],
  });
  // grass & moss
  for (let i = 0; i < 4; i += 1) {
    const r = rng(1150 + i);
    leaf(ctx, 20 + i * 7, baseY - 4 - r() * 6, 38 + r() * 16, 11, -2.0 + i * 0.16, 6, TONES_FERN[2 + (i % 2)], { alpha: 0.92 });
  }
  grassBlades(ctx, 26, baseY + 2, 24, 7, 26, 1151, [C.leafDark, C.leafMid, C.leaf], { lw: 2.2 });
  grassBlades(ctx, 406, baseY + 2, 24, 7, 24, 1153, [C.leafDark, C.leafMid, C.leafLit], { lw: 2.2 });
  finishSprite(ctx, w, h, 1154, 0.16);
});

prop('coast_rocks', 410, 280, (ctx, w, h) => {
  const baseY = h * 0.92;
  contactShadow(ctx, 205, baseY - 8, 180, 24, 0.62);
  // dark wet tide pool / foam underlay
  fillPath(ctx, (c) => traceBlob(c, 205, baseY - 12, 190, 30, 4, 0.14, 16), lin(ctx, 0, baseY - 42, 0, baseY + 16, [[0, '#163438'], [0.5, '#0e2629'], [1, '#061214']]));
  for (let i = 0; i < 16; i += 1) {
    const r = rng(1201 + i);
    softEllipse(ctx, 40 + r() * 330, baseY - 34 + r() * 44, 14 + r() * 28, 4 + r() * 6, '#e2f2ee', 0.36);
  }
  // rock helper: faceted dark wet coastal rock with barnacles & moss
  const rock = (pts: Pt[], seed: number, lit: string, mid: string, dark: string, moss: number, fish: number) => {
    fillPath(ctx, (c) => traceSmooth(c, pts, true, 0.42), lin(ctx, pts[0][0], baseY - 130, pts[3][0] + 40, baseY + 4, [[0, lit], [0.34, mid], [0.7, dark], [1, '#0a1010']]));
    clipTo(ctx, (c) => traceSmooth(c, pts, true, 0.42), (c) => {
      const r = rng(seed * 17 + 5);
      noiseOver(c, 0, 0, w, h, { seed, alpha: 0.42, scale: 1.8, cells: 5 });
      // wet facets & cracks
      softEllipse(c, pts[2][0] - 14, pts[2][1] + 14, 46, 22, '#e6f0e8', 0.22);
      c.strokeStyle = 'rgba(6,10,9,0.78)';
      c.lineWidth = 3;
      for (let k = 0; k < 3; k += 1) {
        const x0 = pts[1][0] + r() * 80;
        const y0 = pts[1][1] + r() * 40;
        c.beginPath();
        c.moveTo(x0, y0);
        c.lineTo(x0 + 10 + r() * 14, y0 + 14 + r() * 10);
        c.lineTo(x0 + 4 + r() * 16, y0 + 30 + r() * 14);
        c.stroke();
      }
      // barnacle clusters
      for (let k = 0; k < 24; k += 1) {
        const bx = pts[1][0] + r() * (pts[5][0] - pts[1][0]);
        const by = baseY - 60 + r() * 58;
        const br = 2 + r() * 4;
        fillPath(c, (p) => traceEllipse(p, bx, by, br, br * 0.8), k % 3 === 0 ? '#d9d2b8' : '#8a9080');
        softEllipse(c, bx - br * 0.3, by - br * 0.3, br * 0.4, br * 0.3, '#fffbe8', 0.5);
      }
      // moss / algae
      if (moss > 0) {
        for (let k = 0; k < 6; k += 1) {
          const mx = pts[1][0] + r() * (pts[5][0] - pts[1][0]);
          const my = pts[2][1] + r() * 30;
          const mr = 12 + r() * 20 * moss;
          softEllipse(c, mx, my, mr, mr * 0.5, k % 2 ? C.moss : '#2a4a34', 0.86);
          softEllipse(c, mx - mr * 0.2, my - mr * 0.2, mr * 0.5, mr * 0.26, C.mossLit, 0.56);
        }
      }
      // tidal wet highlight & sea-water sheen
      wetLine(c, [[pts[2][0] - 30, pts[2][1] + 18], [pts[3][0] - 24, pts[3][1] + 10], [pts[4][0] - 20, pts[4][1] + 24]], 'rgba(240,250,246,0.64)', 3.4, 0.72);
      wetLine(c, [[pts[1][0] + 14, baseY - 40], [pts[2][0] + 20, baseY - 56]], 'rgba(240,250,246,0.44)', 2.6, 0.58);
      // kelp draped over the rock
      for (let k = 0; k < fish; k += 1) {
        const kx = pts[1][0] + 30 + r() * 120;
        const ky = baseY - 64 + r() * 30;
        c.strokeStyle = k % 2 ? 'rgba(52,78,40,0.9)' : 'rgba(86,102,50,0.86)';
        c.lineWidth = 7 + r() * 4;
        c.lineCap = 'round';
        c.beginPath();
        c.moveTo(kx, ky);
        c.bezierCurveTo(kx + 16, ky + 14, kx - 6, ky + 34, kx + 16, ky + 48);
        c.stroke();
      }
      softEllipse(c, 0, baseY - 12, pts[3][0] + 30, 22, '#0a1212', 0.44);
    });
    strokeTrace(ctx, (c) => traceSmooth(c, pts, true, 0.42), 'rgba(5,8,7,0.94)', 4, 1);
  };
  rock([[42, baseY - 12], [54, baseY - 62], [88, baseY - 100], [136, baseY - 118], [182, baseY - 102], [200, baseY - 60], [186, baseY - 20], [132, baseY + 2], [76, baseY + 2]], 1211, '#b2bcb4', '#667572', '#2a3634', 1, 4);
  rock([[188, baseY - 6], [200, baseY - 54], [236, baseY - 86], [288, baseY - 96], [332, baseY - 72], [344, baseY - 30], [326, baseY - 4], [262, baseY + 4], [212, baseY + 2]], 1212, '#a2aca6', '#586662', '#222e2c', 0.8, 3);
  rock([[120, baseY - 2], [128, baseY - 34], [160, baseY - 54], [202, baseY - 48], [226, baseY - 20], [214, baseY + 4], [162, baseY + 8]], 1213, '#96a09a', '#4e5c58', '#1c2624', 0.5, 2);
  // tide pool glint & foam ring
  gPuddle(ctx, 160, baseY - 4, 42, 12, 1221, '#2e4c50', 0.8);
  for (let i = 0; i < 8; i += 1) {
    const r = rng(1222 + i);
    softEllipse(ctx, 42 + r() * 320, baseY - 8 + r() * 14, 12 + r() * 20, 3 + r() * 5, '#eaf6f2', 0.42);
  }
  // sea grass & kelp strands at the base
  for (let i = 0; i < 6; i += 1) {
    const r = rng(1230 + i);
    grassBlades(ctx, 48 + i * 56, baseY + 2, 26, 8, 34 + r() * 20, 1231 + i, ['#4e5e3a', '#5c6a3c', '#7a7a44', '#3a4a2c'], { lw: 4.4, alpha: 0.9 });
  }
  finishSprite(ctx, w, h, 1241, 0.16);
});

prop('driftwood', 350, 200, (ctx, w, h) => {
  const baseY = h * 0.92;
  contactShadow(ctx, 170, baseY - 4, 140, 16, 0.56);
  // wet sand & foam underlay
  fillPath(ctx, (c) => traceBlob(c, 172, baseY - 8, 156, 22, 4, 0.14, 16), lin(ctx, 0, baseY - 32, 0, baseY + 14, [[0, '#8a7a56'], [0.45, '#66583e'], [1, '#2a2418']]));
  for (let i = 0; i < 12; i += 1) {
    const r = rng(1301 + i);
    softEllipse(ctx, 30 + r() * 290, baseY - 22 + r() * 26, 14 + r() * 26, 4 + r() * 5, '#eaf4f0', 0.36);
  }
  // main driftwood log (bleached, twisted)
  const logPts: Pt[] = [[48, baseY - 30], [104, baseY - 44], [168, baseY - 40], [232, baseY - 26], [292, baseY - 32]];
  const t1 = tubeEdges(logPts, 22, 13, 12);
  fillPath(ctx, (c) => traceEdges(c, t1.l, t1.r), lin(ctx, 0, baseY - 66, 0, baseY - 8, [[0, '#f2ead2'], [0.24, '#d2c8a8'], [0.5, '#a89c7a'], [0.76, '#5c5440'], [1, '#1e1c14']]));
  clipTo(ctx, (c) => traceEdges(c, t1.l, t1.r), (c) => {
    const r = rng(1302);
    // grain & cracks
    for (let i = 0; i < 18; i += 1) {
      const yOff = (r() * 2 - 1) * 18;
      c.strokeStyle = r() > 0.5 ? 'rgba(255,252,238,0.42)' : 'rgba(60,52,36,0.56)';
      c.lineWidth = 1.6 + r() * 2.4;
      c.beginPath();
      c.moveTo(30, baseY - 36 + yOff);
      c.bezierCurveTo(110, baseY - 44 + yOff + r() * 10, 200, baseY - 30 + yOff, 300, baseY - 36 + yOff);
      c.stroke();
    }
    // knots
    for (const [kx, ky] of [[100, baseY - 42], [212, baseY - 30]] as const) {
      fillPath(c, (p) => traceEllipse(p, kx, ky, 10, 7), 'rgba(70,58,38,0.8)');
      c.strokeStyle = 'rgba(255,250,234,0.5)';
      c.lineWidth = 2.6;
      c.beginPath();
      c.ellipse(kx, ky, 13, 9.4, 0, 0, Math.PI * 2);
      c.stroke();
    }
    // wet sheen & salt
    wetLine(c, [[56, baseY - 46], [130, baseY - 58], [212, baseY - 52], [284, baseY - 44]], 'rgba(255,252,240,0.68)', 3.4, 0.68);
    softEllipse(c, 110, baseY - 42, 46, 10, '#fffbe8', 0.3);
    softEllipse(c, 220, baseY - 26, 60, 12, '#3a3222', 0.42);
    noiseOver(c, 40, baseY - 68, 270, 64, { seed: 1303, alpha: 0.4, scale: 1.2, cells: 5 });
  });
  strokeTrace(ctx, (c) => traceEdges(c, t1.l, t1.r), 'rgba(8,7,5,0.94)', 3.6, 1);
  // broken end & splinters
  fillPath(ctx, (c) => traceEllipse(c, 298, baseY - 32, 15, 20), rad(ctx, 292, baseY - 38, 2, 24, [[0, '#fff8e2'], [0.45, '#c4ba98'], [0.8, '#7a7054'], [1, '#2e2a1c']]));
  for (let i = 0; i < 5; i += 1) {
    const r = rng(1304 + i);
    ctx.strokeStyle = '#e2d8bc';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(300, baseY - 40 + i * 4);
    ctx.lineTo(320 + r() * 16, baseY - 44 + i * 5 + r() * 6);
    ctx.stroke();
  }
  // side branches
  const brA = tubeEdges([[112, baseY - 46], [100, baseY - 70], [86, baseY - 86]], 10, 4, 8);
  fillPath(ctx, (c) => traceEdges(c, brA.l, brA.r), lin(ctx, 0, baseY - 90, 0, baseY - 40, [[0, '#f2ead2'], [0.4, '#c4ba98'], [0.8, '#6e664c'], [1, '#2a261a']]));
  strokeTrace(ctx, (c) => traceEdges(c, brA.l, brA.r), 'rgba(8,7,5,0.94)', 3, 1);
  const brB = tubeEdges([[196, baseY - 80], [216, baseY - 100], [244, baseY - 106]], 8, 3.4, 8);
  fillPath(ctx, (c) => traceEdges(c, brB.l, brB.r), lin(ctx, 0, baseY - 110, 0, baseY - 70, [[0, '#f2ead2'], [0.4, '#c4ba98'], [0.8, '#6e664c'], [1, '#2a261a']]));
  strokeTrace(ctx, (c) => traceEdges(c, brB.l, brB.r), 'rgba(8,7,5,0.94)', 3, 1);
  // kelp & rope tangled on the wood
  for (let i = 0; i < 4; i += 1) {
    const r = rng(1310 + i);
    ctx.strokeStyle = i % 2 ? 'rgba(52,78,40,0.92)' : 'rgba(86,102,50,0.86)';
    ctx.lineWidth = 8 + r() * 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(140, baseY - 40 - i * 4);
    ctx.bezierCurveTo(160 + r() * 20, baseY - 16, 130 + r() * 20, baseY - 6, 170 + r() * 30, baseY);
    ctx.stroke();
  }
  drawRope(ctx, [[70, baseY - 18], [100, baseY - 30], [130, baseY - 24], [150, baseY - 10]], 6, 5, '#b0a074', { hi: '#f2e4b8', dark: '#3a3020', twist: true, seed: 1321 });
  // pebbles & shells around
  for (let i = 0; i < 14; i += 1) {
    const r = rng(1330 + i);
    const px = 30 + r() * 300;
    const py = baseY - 8 + r() * 12;
    const pr = 4 + r() * 7;
    fillPath(ctx, (c) => traceBlob(c, px, py, pr, pr * 0.66, px, 0.2, 8), i % 3 === 0 ? '#e2d8bc' : i % 3 === 1 ? '#8a8a7c' : '#6d6858');
    softEllipse(ctx, px - pr * 0.3, py - pr * 0.3, pr * 0.5, pr * 0.3, '#fffbe8', 0.46);
  }
  grassBlades(ctx, 42, baseY + 2, 22, 6, 28, 1341, ['#5c6a3c', '#7a7a44', '#4e5e3a'], { lw: 3.6 });
  grassBlades(ctx, 306, baseY + 2, 22, 6, 24, 1343, ['#5c6a3c', '#7a7a44', '#4e5e3a'], { lw: 3.6 });
  finishSprite(ctx, w, h, 1351, 0.16);
});
