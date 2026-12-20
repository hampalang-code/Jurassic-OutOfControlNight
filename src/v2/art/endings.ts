/**
 * v2.0 ending cards — 8 full-bleed 1600×900 cinematic illustrations (4 characters × dawn / survivor).
 *
 * 100% original procedural Canvas 2D: no external images, fonts, URLs, film logos or actor likenesses.
 * Style: painterly cinematic realism — wet wood/steel/water, storm-to-dawn light, rim-lit figures,
 * built-in film grain, vignette and a calm/dark left + bottom zone for the UI text overlay.
 *
 * Contract: createEndingCards(): EndingCards keyed
 *   'grant:dawn' | 'grant:survivor' | 'sattler:dawn' | 'sattler:survivor' |
 *   'malcolm:dawn' | 'malcolm:survivor' | 'muldoon:dawn' | 'muldoon:survivor'
 * Each canvas is 1600×900. Deterministic (seeded PRNG). No text overlay baked in (only diegetic props:
 * chalk equations, notebook scribbles, cassette labels, stencil marks).
 *
 * Preview / QA: artifacts/v2-art/endings/preview.html
 */
import type { EndingCards } from './contract';

const W = 1600;
const H = 900;
const TAU = Math.PI * 2;

type Ctx = CanvasRenderingContext2D;
type RGB = [number, number, number];
type Pt = [number, number];

/* ============================================================================
 * 1. Math, deterministic RNG, colour
 * ========================================================================== */

const clamp = (v: number, a: number, b: number): number => (v < a ? a : v > b ? b : v);
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const smooth = (a: number, b: number, v: number): number => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const easeIn = (t: number): number => t * t;
const easeOut = (t: number): number => 1 - (1 - t) * (1 - t);

/** Mulberry32 — small, fast, deterministic. */
function makeRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const rgbCache = new Map<string, RGB>();
function rgbOf(hex: string): RGB {
  const hit = rgbCache.get(hex);
  if (hit) return hit;
  let out: RGB;
  const s = hex.trim();
  if (s.startsWith('rgb')) {
    // accept rgba()/rgb() strings so colour helpers compose safely
    const m = s.match(/rgba?\(([^)]+)\)/);
    const p = m ? m[1].split(',').map((v) => parseFloat(v)) : [255, 0, 255, 1];
    out = [p[0] || 0, p[1] || 0, p[2] || 0];
  } else {
    let h = s.replace('#', '');
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    out = [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
    if (!Number.isFinite(out[0]) || !Number.isFinite(out[1]) || !Number.isFinite(out[2])) out = [255, 0, 255];
  }
  rgbCache.set(hex, out);
  return out;
}
function css(c: RGB, a = 1): string {
  return `rgba(${Math.round(c[0])},${Math.round(c[1])},${Math.round(c[2])},${a})`;
}
function rgba(hex: string, a: number): string {
  const c = rgbOf(hex);
  return `rgba(${c[0]},${c[1]},${c[2]},${a})`;
}
function mixRGB(a: RGB, b: RGB, t: number): RGB {
  return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
}
function mixHex(a: string, b: string, t: number): string {
  return css(mixRGB(rgbOf(a), rgbOf(b), clamp(t, 0, 1)));
}
/** amt > 0 lightens toward white, amt < 0 darkens toward black. */
function shade(hex: string, amt: number): string {
  const c = rgbOf(hex);
  const t = Math.abs(amt);
  const target: RGB = amt >= 0 ? [255, 255, 255] : [0, 0, 0];
  return css(mixRGB(c, target, t));
}

/* ============================================================================
 * 2. Canvas / path / gradient primitives
 * ========================================================================== */

function newCanvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function gradLin(ctx: Ctx, x0: number, y0: number, x1: number, y1: number, stops: Array<[number, string]>): CanvasGradient {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  for (const [p, c] of stops) g.addColorStop(clamp(p, 0, 1), c);
  return g;
}
function gradRad(ctx: Ctx, x: number, y: number, r0: number, r1: number, stops: Array<[number, string]>): CanvasGradient {
  const g = ctx.createRadialGradient(x, y, r0, x, y, r1);
  for (const [p, c] of stops) g.addColorStop(clamp(p, 0, 1), c);
  return g;
}

/** Soft radial glow blob; mode defaults to screen. */
function glow(
  ctx: Ctx, x: number, y: number, r: number, color: string, alpha = 1,
  comp: GlobalCompositeOperation = 'screen', squashY = 1,
): void {
  if (alpha <= 0.001 || r <= 0.01) return;
  const c = rgbOf(color);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
  g.addColorStop(0, `rgba(${c[0]},${c[1]},${c[2]},${alpha})`);
  g.addColorStop(0.28, `rgba(${c[0]},${c[1]},${c[2]},${alpha * 0.62})`);
  g.addColorStop(0.62, `rgba(${c[0]},${c[1]},${c[2]},${alpha * 0.2})`);
  g.addColorStop(1, `rgba(${c[0]},${c[1]},${c[2]},0)`);
  ctx.save();
  ctx.globalCompositeOperation = comp;
  ctx.translate(x, y);
  ctx.scale(1, squashY);
  ctx.fillStyle = g;
  ctx.fillRect(-r, -r, r * 2, r * 2);
  ctx.restore();
}

/** Soft ellipse wash (source-over or custom) — for mist, cloud banks, shadows. */
function softEllipse(
  ctx: Ctx, x: number, y: number, rx: number, ry: number, color: string, alpha = 1,
  comp: GlobalCompositeOperation = 'source-over', inner = 0.0,
): void {
  if (alpha <= 0.001 || rx <= 0.01 || ry <= 0.01) return;
  const c = rgbOf(color);
  const g = ctx.createRadialGradient(0, 0, inner, 0, 0, 1);
  g.addColorStop(0, `rgba(${c[0]},${c[1]},${c[2]},${alpha})`);
  g.addColorStop(0.55, `rgba(${c[0]},${c[1]},${c[2]},${alpha * 0.55})`);
  g.addColorStop(1, `rgba(${c[0]},${c[1]},${c[2]},0)`);
  ctx.save();
  ctx.globalCompositeOperation = comp;
  ctx.translate(x, y);
  ctx.scale(rx, ry);
  ctx.fillStyle = g;
  ctx.fillRect(-1, -1, 2, 2);
  ctx.restore();
}

/** Smooth Catmull-Rom path through points. */
function tracePath(ctx: Ctx, pts: Pt[], closed = true, tension = 1): void {
  const n = pts.length;
  if (n < 2) return;
  const at = (i: number): Pt => pts[closed ? ((i % n) + n) % n : clamp(i, 0, n - 1)];
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  const segs = closed ? n : n - 1;
  for (let i = 0; i < segs; i++) {
    const p0 = at(i - 1), p1 = at(i), p2 = at(i + 1), p3 = at(i + 2);
    const k = tension / 6;
    ctx.bezierCurveTo(
      p1[0] + (p2[0] - p0[0]) * k, p1[1] + (p2[1] - p0[1]) * k,
      p2[0] - (p3[0] - p1[0]) * k, p2[1] - (p3[1] - p1[1]) * k,
      p2[0], p2[1],
    );
  }
  if (closed) ctx.closePath();
}

function fillShape(ctx: Ctx, pts: Pt[], fill: string | CanvasGradient, closed = true, tension = 0.9): void {
  tracePath(ctx, pts, closed, tension);
  ctx.fillStyle = fill;
  ctx.fill();
}
function strokeShape(ctx: Ctx, pts: Pt[], stroke: string, lw: number, closed = true, tension = 0.9): void {
  tracePath(ctx, pts, closed, tension);
  ctx.strokeStyle = stroke;
  ctx.lineWidth = lw;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.stroke();
}

function roundRect(ctx: Ctx, x: number, y: number, w: number, h: number, r: number): void {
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

/** Thin hand-drawn-ish line with slight jitter along points. */
function inkLine(ctx: Ctx, pts: Pt[], color: string, lw: number, alpha = 1, jitter = 0, rnd?: () => number): void {
  if (pts.length < 2) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = color;
  ctx.lineWidth = lw;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  const j = jitter;
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) {
    const r1 = rnd ? (rnd() - 0.5) * j : 0;
    const r2 = rnd ? (rnd() - 0.5) * j : 0;
    ctx.lineTo(pts[i][0] + r1, pts[i][1] + r2);
  }
  ctx.stroke();
  ctx.restore();
}

/* ============================================================================
 * 3. Value noise / fbm (for sky, water, cloud, grain)
 * ========================================================================== */

function hash2(x: number, y: number, seed: number): number {
  let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(seed | 0, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
function vnoise(x: number, y: number, seed: number): number {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash2(xi, yi, seed), b = hash2(xi + 1, yi, seed);
  const c = hash2(xi, yi + 1, seed), d = hash2(xi + 1, yi + 1, seed);
  return lerp(lerp(a, b, u), lerp(c, d, u), v);
}
function fbm(x: number, y: number, seed: number, oct = 4, lac = 2.03, gain = 0.5): number {
  let amp = 1, sum = 0, norm = 0, fx = x, fy = y;
  for (let i = 0; i < oct; i++) {
    sum += amp * vnoise(fx, fy, seed + i * 17);
    norm += amp;
    amp *= gain;
    fx = fx * lac + 1.7;
    fy = fy * lac + 9.2;
  }
  return sum / norm;
}

/* ============================================================================
 * 4. Sky — low-res fbm pixel pass + full-res glow/rays/cloud banks
 * ========================================================================== */

interface SkyPalette {
  zenith: string;
  mid: string;
  horizon: string;
  cloudDark: string;
  cloudCool: string;
  cloudLit: string;
  cloudRim: string;
  glow: string;
  glowCore: string;
  stormDark: string;
  haze: string;
}
interface SkyOptions {
  horizonY: number;
  sunX: number;
  sunY: number;
  sunStrength: number;
  sunSigma: number;
  stormX: number;
  stormY: number;
  stormRadius: number;
  stormStrength: number;
  cloudCover: number;
  cloudScale: number;
  shear: number;
  seed: number;
  palette: SkyPalette;
}

function paintSky(ctx: Ctx, o: SkyOptions): void {
  const lw = 440, lh = 248;
  const buf = newCanvas(lw, lh);
  const bc = buf.getContext('2d')!;
  const im = bc.createImageData(lw, lh);
  const d = im.data;
  const P = o.palette;
  const zen = rgbOf(P.zenith), mid = rgbOf(P.mid), hor = rgbOf(P.horizon);
  const cDark = rgbOf(P.cloudDark), cLit = rgbOf(P.cloudLit), cRim = rgbOf(P.cloudRim), cCool = rgbOf(P.cloudCool);
  const glowC = rgbOf(P.glow), coreC = rgbOf(P.glowCore), stormC = rgbOf(P.stormDark), hazeC = rgbOf(P.haze);
  const hN = o.horizonY / H;
  const sunU = o.sunX / W, sunV = o.sunY / H;
  const asp = W / H;
  const stU = o.stormX / W, stV = o.stormY / H;
  const sunSig = o.sunSigma;

  for (let py = 0; py < lh; py++) {
    const v = py / (lh - 1);
    const hv = clamp(v / hN, 0, 1);
    for (let px = 0; px < lw; px++) {
      const u = px / (lw - 1);
      // ---- base sky gradient
      let r = zen[0], g = zen[1], b = zen[2];
      const m1 = smooth(0, 0.58, hv);
      r = lerp(r, mid[0], m1); g = lerp(g, mid[1], m1); b = lerp(b, mid[2], m1);
      const m2 = Math.pow(smooth(0.4, 1, hv), 1.25);
      r = lerp(r, hor[0], m2); g = lerp(g, hor[1], m2); b = lerp(b, hor[2], m2);

      // ---- sun / storm distances (x compressed for screen aspect)
      const sdx = (u - sunU) * asp * 0.62, sdy = v - sunV;
      const sd2 = sdx * sdx + sdy * sdy;
      const nearSun = Math.exp(-sd2 / (2 * sunSig * sunSig * 4.8));
      const tdx = (u - stU) * asp * 0.52, tdy = v - stV;
      const td = Math.sqrt(tdx * tdx + tdy * tdy);
      const stormF = Math.pow(clamp(1 - td / o.stormRadius, 0, 1), 1.35) * o.stormStrength;

      // ---- domain-warped cloud field
      const wx = fbm(u * 2.4 + 3.1, v * 2.8 + 8.4, o.seed + 13, 3) - 0.5;
      const wy = fbm(u * 2.4 + 7.7, v * 2.8 + 2.2, o.seed + 29, 3) - 0.5;
      const nx = (u * 2.15 + wx * 0.85 + v * o.shear) * o.cloudScale;
      const ny = (v * 2.75 + wy * 0.65) * o.cloudScale * 0.92;
      const n = fbm(nx + 1.7, ny + 3.9, o.seed, 5, 2.07, 0.52);
      const n2 = fbm(nx * 2.7 + 5.1, ny * 2.7 + 9.3, o.seed + 53, 3);
      const cover = o.cloudCover - 0.25 * Math.pow(hv, 1.9);
      let dens = smooth(cover - 0.08, cover + 0.26, n + (n2 - 0.5) * 0.17);
      dens *= 0.5 + 0.5 * smooth(0.16, 0.82, n2 + 0.22);
      // opening in the cloud deck around the sun (bright break)
      dens *= 1 - 0.6 * Math.exp(-sd2 / (2 * sunSig * sunSig * 3.6));
      dens = clamp(dens, 0, 1);

      // ---- cloud colour: blue-slate bodies far from sun, burning warm rims near it
      const bodyMix = clamp(0.22 + 0.55 * (n - 0.38) + 0.2 * (n2 - 0.5), 0, 1);
      let cr = lerp(cDark[0], cCool[0], bodyMix);
      let cg = lerp(cDark[1], cCool[1], bodyMix);
      let cb = lerp(cDark[2], cCool[2], bodyMix);
      const warmF = clamp(nearSun * 1.18 + (n - 0.5) * 0.62 + (n2 - 0.5) * 0.42 - 0.05, 0, 1);
      cr = lerp(cr, cLit[0], warmF); cg = lerp(cg, cLit[1], warmF); cb = lerp(cb, cLit[2], warmF);
      const rim = Math.pow(nearSun, 2.4) * 0.95 * smooth(0.36, 0.84, n2 + 0.18);
      cr = lerp(cr, cRim[0], rim); cg = lerp(cg, cRim[1], rim); cb = lerp(cb, cRim[2], rim);
      // storm darkens clouds
      const sAmt = clamp(stormF * (0.58 + 0.4 * dens) + 0.1 * stormF, 0, 0.94);
      cr = lerp(cr, stormC[0], sAmt); cg = lerp(cg, stormC[1], sAmt); cb = lerp(cb, stormC[2], sAmt);

      // storm darkens base sky
      const sb = clamp(stormF * 0.78, 0, 0.96);
      r = lerp(r, stormC[0], sb); g = lerp(g, stormC[1], sb); b = lerp(b, stormC[2], sb);

      // cloud over base
      r = lerp(r, cr, dens * 0.94); g = lerp(g, cg, dens * 0.94); b = lerp(b, cb, dens * 0.94);

      // ---- additive sun glow
      const sg1 = Math.exp(-sd2 / (2 * sunSig * sunSig * 1.5));
      const sg2 = Math.exp(-sd2 / (2 * (sunSig * 0.34) * (sunSig * 0.34)));
      const band = Math.exp(-Math.pow((v - hN) / 0.05, 2)) * (0.3 + 0.7 * Math.exp(-Math.pow((u - sunU) / 0.42, 2)));
      const aGlow = (sg1 * 0.34 + band * 0.44) * o.sunStrength;
      const aCore = sg2 * 0.42 * o.sunStrength;
      r += glowC[0] * aGlow + coreC[0] * aCore;
      g += glowC[1] * aGlow + coreC[1] * aCore;
      b += glowC[2] * aGlow + coreC[2] * aCore;

      // ---- horizon haze
      const hz = Math.exp(-Math.pow((v - hN) / 0.034, 2)) * 0.46;
      r = lerp(r, hazeC[0], hz); g = lerp(g, hazeC[1], hz); b = lerp(b, hazeC[2], hz);

      // below horizon: fall to dark haze (water covers it)
      if (v > hN) {
        const t2 = smooth(0, 0.3, (v - hN) / (1 - hN));
        r = lerp(r, hazeC[0] * 0.24, t2); g = lerp(g, hazeC[1] * 0.24, t2); b = lerp(b, hazeC[2] * 0.26, t2);
      }

      const dth = (hash2(px, py, o.seed + 991) - 0.5) * 4.0;
      const idx = (py * lw + px) * 4;
      d[idx] = clamp(r + dth, 0, 255);
      d[idx + 1] = clamp(g + dth, 0, 255);
      d[idx + 2] = clamp(b + dth, 0, 255);
      d[idx + 3] = 255;
    }
  }
  bc.putImageData(im, 0, 0);
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(buf, 0, 0, W, H);
  ctx.restore();
}

/** Full-res sky finishing: sun disc, warm/cool cloud banks, crepuscular rays, birds. */
function paintSkyDetails(
  ctx: Ctx, o: {
    horizonY: number; sunX: number; sunY: number; sunStrength: number;
    seed: number; warm: string; cool: string; storm: string;
    rays?: number; rayAlpha?: number; sunDisc?: boolean; bankAlpha?: number; birds?: number;
    warmSide?: 1 | -1;
  },
): void {
  const rnd = makeRng(o.seed + 7);
  // soft huge cloud banks top (dark) — gives depth over the pixel sky
  ctx.save();
  for (let i = 0; i < 10; i++) {
    const x = rnd() * W;
    const y = -40 + rnd() * 190;
    const rx = 240 + rnd() * 360;
    const ry = 60 + rnd() * 80;
    const isStorm = x < W * 0.52 || rnd() < 0.35;
    softEllipse(ctx, x, y, rx, ry, isStorm ? o.storm : mixHex(o.storm, o.cool, 0.5), 0.3 + rnd() * 0.25, 'source-over');
  }
  // warm underlit wisps around sun
  for (let i = 0; i < 9; i++) {
    const dx = (rnd() - 0.5) * 520;
    const x = o.sunX + dx - 40;
    const y = o.horizonY - 20 - rnd() * 170;
    const rx = 120 + rnd() * 230;
    const ry = 14 + rnd() * 26;
    softEllipse(ctx, x, y, rx, ry, mixHex(o.warm, '#fff3da', rnd() * 0.6), (0.2 + rnd() * 0.22) * o.sunStrength, 'screen');
  }
  ctx.restore();

  // crepuscular rays from the sun
  const rayN = o.rays ?? 0;
  if (rayN > 0) {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    for (let i = 0; i < rayN; i++) {
      const a = (-Math.PI * 0.82) + (i / Math.max(1, rayN - 1)) * Math.PI * 0.78 + (rnd() - 0.5) * 0.07;
      const len = 620 + rnd() * 520;
      const spread = 0.018 + rnd() * 0.03;
      const alpha = (0.028 + rnd() * 0.045) * (o.rayAlpha ?? 1) * o.sunStrength;
      const x1 = o.sunX + Math.cos(a) * len, y1 = o.sunY + Math.sin(a) * len;
      const x2 = o.sunX + Math.cos(a + spread) * len, y2 = o.sunY + Math.sin(a + spread) * len;
      const g = ctx.createLinearGradient(o.sunX, o.sunY, (x1 + x2) / 2, (y1 + y2) / 2);
      g.addColorStop(0, rgba(o.warm, alpha));
      g.addColorStop(0.55, rgba(o.warm, alpha * 0.45));
      g.addColorStop(1, rgba(o.warm, 0));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(o.sunX, o.sunY);
      ctx.lineTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  // sun halo + disc
  if (o.sunDisc !== false) {
    glow(ctx, o.sunX, o.sunY, 290, o.warm, 0.24 * o.sunStrength, 'screen');
    glow(ctx, o.sunX, o.sunY, 92, '#ffe9c2', 0.42 * o.sunStrength, 'screen');
    glow(ctx, o.sunX, o.sunY, 34, '#fff8e8', 0.86 * o.sunStrength, 'screen');
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.fillStyle = rgba('#fff6e0', 0.86 * o.sunStrength);
    ctx.beginPath();
    ctx.arc(o.sunX, o.sunY, 12, 0, TAU);
    ctx.fill();
    ctx.restore();
  }
  // tiny birds (optional)
  const bn = o.birds ?? 0;
  if (bn > 0) {
    ctx.save();
    ctx.strokeStyle = rgba('#1c232b', 0.72);
    ctx.lineWidth = 1.8;
    ctx.lineCap = 'round';
    for (let i = 0; i < bn; i++) {
      const x = W * 0.42 + rnd() * W * 0.42;
      const y = 200 + rnd() * 130;
      const s = 5 + rnd() * 6;
      ctx.beginPath();
      ctx.moveTo(x - s, y + s * 0.25);
      ctx.quadraticCurveTo(x - s * 0.45, y - s * 0.5, x, y);
      ctx.quadraticCurveTo(x + s * 0.45, y - s * 0.5, x + s, y + s * 0.25);
      ctx.stroke();
    }
    ctx.restore();
  }
}

/** Full-res painted cloud structure: layered dark banks, warm underlit edges, a bank slipping across the sun. */
function paintCloudBanks(
  ctx: Ctx, o: {
    seed: number; sunX: number; sunY: number; horizonY: number;
    storm: string; cool: string; warm: string; dark: string; strength?: number; sunCover?: number;
  },
): void {
  const rnd = makeRng(o.seed + 19);
  const s = o.strength ?? 1;
  ctx.save();
  // 1. heavy storm bank upper-left / top
  for (let i = 0; i < 18; i++) {
    const t = i / 17;
    const x = lerp(-140, 800, t) + (rnd() - 0.5) * 90;
    const y = 24 + Math.sin(t * 3.2 + 0.4) * 62 + rnd() * 86;
    const rx = 170 + rnd() * 250;
    const ry = 40 + rnd() * 58;
    softEllipse(ctx, x, y, rx, ry, mixHex(o.dark, o.storm, rnd() * 0.7), (0.34 + rnd() * 0.3) * s, 'source-over');
  }
  // 2. mid-level dark bands with warm underside near the sun
  for (let i = 0; i < 20; i++) {
    const x = 220 + rnd() * 1420;
    const y = 62 + rnd() * 246;
    const near = Math.exp(-Math.pow((x - o.sunX) / 520, 2)) * Math.exp(-Math.pow((y - o.sunY + 30) / 250, 2));
    const rx = 130 + rnd() * 250;
    const ry = 14 + rnd() * 30;
    softEllipse(ctx, x, y, rx, ry, mixHex(o.dark, o.storm, 0.35 + rnd() * 0.35), (0.24 + rnd() * 0.26) * s, 'source-over');
    if (near > 0.06) {
      softEllipse(ctx, x + rx * 0.08, y + ry * 0.68, rx * 0.92, ry * 0.58, mixHex(o.warm, '#ffe9c8', rnd() * 0.55), (0.2 + rnd() * 0.28) * near * s, 'screen');
    }
  }
  // 3. long dark bank slipping across the lower sun, with a burning rim
  const cover = o.sunCover ?? 1;
  if (cover > 0) {
    for (let i = 0; i < 9; i++) {
      const x = o.sunX - 330 + i * 82 + (rnd() - 0.5) * 46;
      const y = o.sunY + 24 + Math.sin(i * 0.86 + 1.2) * 12 + rnd() * 11;
      softEllipse(ctx, x, y, 110 + rnd() * 100, 11 + rnd() * 13, o.dark, (0.44 + rnd() * 0.22) * cover * s, 'source-over');
      softEllipse(ctx, x, y - 13, 95 + rnd() * 72, 6 + rnd() * 6, o.warm, (0.36 + rnd() * 0.26) * cover * s, 'screen');
    }
    // thin bright slit just above the bank
    for (let i = 0; i < 5; i++) {
      const x = o.sunX - 120 + i * 62 + (rnd() - 0.5) * 30;
      softEllipse(ctx, x, o.sunY + 6 + rnd() * 5, 70 + rnd() * 50, 3 + rnd() * 3, '#fff1d2', (0.3 + rnd() * 0.25) * cover * s, 'screen');
    }
  }
  // 4. high warm wisps around the sun
  for (let i = 0; i < 8; i++) {
    const x = o.sunX + (rnd() - 0.5) * 600;
    const y = o.horizonY - 35 - rnd() * 150;
    softEllipse(ctx, x, y, 100 + rnd() * 190, 8 + rnd() * 14, mixHex(o.warm, '#fff2dc', rnd() * 0.6), (0.16 + rnd() * 0.2) * s, 'screen');
  }
  // 5. cool teal cloud underside far from sun (right/left bottom sky)
  for (let i = 0; i < 10; i++) {
    const x = rnd() * W;
    const y = o.horizonY - 16 - rnd() * 80;
    softEllipse(ctx, x, y, 150 + rnd() * 200, 12 + rnd() * 20, o.cool, (0.1 + rnd() * 0.14) * s, 'source-over');
  }
  ctx.restore();
}

/** Painterly directional streaks across the sky (cloud texture / wind). */
function paintCloudStreaks(
  ctx: Ctx, o: {
    seed: number; sunX: number; sunY: number; horizonY: number;
    warm: string; dark: string; storm: string; cool: string; strength?: number; slant?: number; count?: number;
  },
): void {
  const rnd = makeRng(o.seed + 37);
  const s = o.strength ?? 1;
  const slant = o.slant ?? -0.07;
  const n = o.count ?? 270;
  ctx.save();
  ctx.lineCap = 'round';
  for (let i = 0; i < n; i++) {
    const x = rnd() * (W + 160) - 80;
    const y = Math.pow(rnd(), 1.25) * (o.horizonY - 22) - 8;
    const near = Math.exp(-Math.pow((x - o.sunX) / 540, 2)) * Math.exp(-Math.pow((y - o.sunY + 46) / 270, 2));
    const len = 60 + rnd() * 200;
    const sl = slant + (rnd() - 0.5) * 0.16;
    let col: string;
    let alpha: number;
    if (near > 0.16 && rnd() < 0.62) {
      ctx.globalCompositeOperation = 'screen';
      col = mixHex(o.warm, '#fff0d2', rnd() * 0.65);
      alpha = (0.03 + rnd() * 0.065) * near * s;
    } else {
      ctx.globalCompositeOperation = 'source-over';
      col = rnd() < 0.72 ? mixHex(o.dark, o.storm, rnd() * 0.6) : mixHex(o.cool, o.dark, 0.5 + rnd() * 0.4);
      alpha = (0.035 + rnd() * 0.085) * s * (0.55 + 0.45 * (1 - near));
    }
    ctx.strokeStyle = rgba(col, alpha);
    ctx.lineWidth = 1 + rnd() * 2.8;
    ctx.beginPath();
    ctx.moveTo(x - len / 2, y);
    ctx.quadraticCurveTo(x, y + sl * len * 0.5 + (rnd() - 0.5) * 9, x + len / 2, y + sl * len);
    ctx.stroke();
  }
  ctx.restore();
}

/* ============================================================================
 * 5. Water — low-res reflective base + full-res painterly wave strokes
 * ========================================================================== */

interface WaterPalette {
  far: string;
  mid: string;
  deep: string;
  sunPath: string;
  sunPathCore: string;
  cool: string;
  dark: string;
  foam: string;
}
interface WaterOptions {
  horizonY: number;
  sunX: number;
  sunStrength: number;
  seed: number;
  palette: WaterPalette;
  strokes?: number;
  leftDark?: number;
  rightDark?: number;
  rainRings?: number;
  foamNear?: number;
  dim?: number;
  x0?: number;
  x1?: number;
}

function paintWater(ctx: Ctx, o: WaterOptions): void {
  const x0 = o.x0 ?? 0, x1 = o.x1 ?? W;
  const hY = o.horizonY;
  const regionH = H - hY;
  // ---- low-res reflective base
  const lw = 320, lh = 96;
  const buf = newCanvas(lw, lh);
  const bc = buf.getContext('2d')!;
  const im = bc.createImageData(lw, lh);
  const d = im.data;
  const P = o.palette;
  const far = rgbOf(P.far), mid = rgbOf(P.mid), deep = rgbOf(P.deep);
  const sunP = rgbOf(P.sunPath), sunC = rgbOf(P.sunPathCore), cool = rgbOf(P.cool), dark = rgbOf(P.dark);
  const sunU = o.sunX / W;

  for (let py = 0; py < lh; py++) {
    const v = py / (lh - 1);
    for (let px = 0; px < lw; px++) {
      const u = px / (lw - 1);
      let r = far[0], g = far[1], b = far[2];
      const m1 = smooth(0, 0.36, v);
      r = lerp(r, mid[0], m1); g = lerp(g, mid[1], m1); b = lerp(b, mid[2], m1);
      const m2 = smooth(0.26, 1, Math.pow(v, 0.82));
      r = lerp(r, deep[0], m2); g = lerp(g, deep[1], m2); b = lerp(b, deep[2], m2);

      const w = fbm(u * 7.2 + v * 2.2, v * 30 + 4, o.seed, 3);
      const w2 = fbm(u * 17 + 2, v * 58 + 9, o.seed + 13, 2);
      const rip = (w - 0.5) * 0.85 + (w2 - 0.5) * 0.55;

      // sun path widening toward viewer
      const pathW = 0.026 + 0.23 * v;
      const pd = Math.abs(u - sunU);
      const path = Math.exp(-Math.pow(pd / pathW, 2)) * (0.18 + 0.82 * v) * o.sunStrength;
      // cool sky sheen across water
      const sheen = (0.4 + rip) * 0.2;
      r = lerp(r, cool[0], clamp(sheen, 0, 0.45));
      g = lerp(g, cool[1], clamp(sheen, 0, 0.45));
      b = lerp(b, cool[2], clamp(sheen, 0, 0.45));

      // dark side gradient
      const sideDark = (o.leftDark ?? 0) * smooth(0.72, 0.05, u) + (o.rightDark ?? 0) * smooth(0.72, 0.95, u);
      r = lerp(r, dark[0], clamp(sideDark, 0, 0.85));
      g = lerp(g, dark[1], clamp(sideDark, 0, 0.85));
      b = lerp(b, dark[2], clamp(sideDark, 0, 0.85));

      // modulation from ripples
      const mod = rip * 30;
      r += mod * 0.7; g += mod * 0.85; b += mod * 0.95;

      // sun path reflection
      const pm = clamp(path * (0.38 + 0.55 * w + 0.34 * w2), 0, 0.92);
      r = lerp(r, sunP[0], pm); g = lerp(g, sunP[1], pm); b = lerp(b, sunP[2], pm);
      // glitter
      const gl = smooth(0.6, 0.86, w2 * 0.65 + w * 0.35 + 0.08) * clamp(path * 1.7, 0, 1);
      r += sunC[0] * gl * 0.95; g += sunC[1] * gl * 0.95; b += sunC[2] * gl * 0.95;

      // mist at horizon
      const hz = Math.exp(-Math.pow(v / 0.08, 1.6)) * 0.35;
      r = lerp(r, far[0], hz); g = lerp(g, far[1], hz); b = lerp(b, far[2], hz);

      const dimV = o.dim ?? 1;
      const dth = (hash2(px, py, o.seed + 311) - 0.5) * 3;
      const idx = (py * lw + px) * 4;
      d[idx] = clamp(r * dimV + dth, 0, 255);
      d[idx + 1] = clamp(g * dimV + dth, 0, 255);
      d[idx + 2] = clamp(b * dimV + dth, 0, 255);
      d[idx + 3] = 255;
    }
  }
  bc.putImageData(im, 0, 0);
  ctx.save();
  ctx.beginPath();
  ctx.rect(x0, hY, x1 - x0, regionH);
  ctx.clip();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(buf, 0, 0, lw, lh, x0, hY, x1 - x0, regionH);
  // warm reflector cone under the sun + deep cool corners
  softEllipse(ctx, o.sunX, hY + 14, 330, 100, P.sunPath, 0.42 * o.sunStrength, 'screen');
  softEllipse(ctx, o.sunX, hY + 120, 240, 170, P.sunPath, 0.2 * o.sunStrength, 'screen');
  ctx.fillStyle = gradLin(ctx, 0, hY, 0, hY + 26, [[0, rgba(P.sunPathCore, 0.5 * o.sunStrength)], [1, rgba(P.sunPathCore, 0)]]);
  ctx.fillRect(x0 + Math.max(0, o.sunX - 260), hY, 520, 26);

  // ---- painterly strokes
  const rnd = makeRng(o.seed + 101);
  const n = o.strokes ?? 460;
  const sunUpx = o.sunX;
  // dark troughs first
  for (let i = 0; i < Math.round(n * 0.38); i++) {
    const v = Math.pow(rnd(), 1.55);
    const y = hY + 6 + v * (regionH - 10);
    const u = rnd();
    const x = x0 + u * (x1 - x0);
    const len = (18 + rnd() * 90) * (0.4 + 1.1 * v);
    const thick = (0.8 + rnd() * 2.2) * (0.35 + 1.15 * v);
    const wob = (rnd() - 0.5) * 5 * (0.3 + v);
    ctx.strokeStyle = rgba(P.dark, (0.06 + rnd() * 0.16) * (0.45 + 0.55 * v));
    ctx.lineWidth = thick;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x - len / 2, y);
    ctx.quadraticCurveTo(x, y + wob, x + len / 2, y + wob * 0.4);
    ctx.stroke();
  }
  // highlights (screen)
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  for (let i = 0; i < n; i++) {
    const v = Math.pow(rnd(), 1.45);
    const y = hY + 3 + v * (regionH - 6);
    const u = rnd();
    const x = x0 + u * (x1 - x0);
    const nearSun = Math.exp(-Math.pow((x - sunUpx) / (64 + 270 * v), 2)) * o.sunStrength;
    const len = (14 + rnd() * 84) * (0.34 + 1.25 * v);
    const thick = (0.6 + rnd() * 1.9) * (0.35 + 1.1 * v);
    const wob = (rnd() - 0.5) * 6 * (0.3 + v);
    const warmMix = clamp(nearSun * (0.65 + rnd() * 0.5), 0, 1);
    const col = mixHex(P.cool, P.sunPathCore, warmMix);
    const a = (0.05 + rnd() * 0.22) * (0.35 + 0.65 * v) * (0.5 + 1.15 * nearSun);
    ctx.strokeStyle = rgba(col, a);
    ctx.lineWidth = thick;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x - len / 2, y);
    ctx.quadraticCurveTo(x, y + wob, x + len / 2, y + wob * 0.35);
    ctx.stroke();
  }
  // sun glitter column
  const glit = Math.round(130 * o.sunStrength);
  for (let i = 0; i < glit; i++) {
    const v = Math.pow(rnd(), 1.25);
    const y = hY + 2 + v * (regionH - 4);
    const spread = 20 + 180 * v;
    const x = sunUpx + (rnd() - 0.5) * 2 * spread * Math.pow(rnd(), 0.75);
    const len = (4 + rnd() * 26) * (0.4 + 1.1 * v);
    const a = (0.12 + rnd() * 0.5) * (0.35 + 0.65 * (1 - v * 0.5));
    ctx.strokeStyle = rgba(rnd() < 0.72 ? P.sunPathCore : P.sunPath, a);
    ctx.lineWidth = 0.8 + rnd() * 2.1 * (0.4 + v);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x - len / 2, y);
    ctx.lineTo(x + len / 2, y + (rnd() - 0.5) * 2);
    ctx.stroke();
  }
  ctx.restore();

  // ---- horizon shimmer line
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  for (let i = 0; i < 90; i++) {
    const x = x0 + rnd() * (x1 - x0);
    const nearSun = Math.exp(-Math.pow((x - sunUpx) / 360, 2)) * o.sunStrength;
    const w = 20 + rnd() * 110;
    ctx.strokeStyle = rgba(mixHex(P.cool, P.sunPathCore, nearSun * 0.8), 0.06 + 0.14 * nearSun + rnd() * 0.05);
    ctx.lineWidth = 1 + rnd() * 1.8;
    ctx.beginPath();
    ctx.moveTo(x, hY + 2 + rnd() * 5);
    ctx.lineTo(x + w, hY + 2 + rnd() * 5);
    ctx.stroke();
  }
  ctx.restore();

  // ---- rain rings
  const rings = o.rainRings ?? 0;
  if (rings > 0) {
    for (let i = 0; i < rings; i++) {
      const v = Math.pow(rnd(), 1.2);
      const y = hY + 12 + v * (regionH - 20);
      const x = x0 + rnd() * (x1 - x0);
      const rr = (2.5 + rnd() * 9) * (0.4 + 1.2 * v);
      ctx.strokeStyle = rgba(P.foam, 0.1 + rnd() * 0.22);
      ctx.lineWidth = 0.8 + rnd() * 1.2;
      ctx.beginPath();
      ctx.ellipse(x, y, rr, rr * 0.34, 0, 0, TAU);
      ctx.stroke();
      if (rnd() < 0.4) {
        ctx.beginPath();
        ctx.ellipse(x, y, rr * 0.5, rr * 0.17, 0, 0, TAU);
        ctx.stroke();
      }
    }
  }
  ctx.restore();
}

/** Churned wake / foam band between two points (boat stern → receding water). */
function paintWake(
  ctx: Ctx, o: {
    x0: number; y0: number; x1: number; y1: number; w0: number; w1: number;
    seed: number; color: string; alpha?: number; warm?: string; streaks?: number;
  },
): void {
  const rnd = makeRng(o.seed);
  const dx = o.x1 - o.x0, dy = o.y1 - o.y0;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len, ny = dx / len;
  const a = o.alpha ?? 0.5;
  const warm = o.warm ?? o.color;
  ctx.save();
  // soft foam mist band
  for (let i = 0; i < 28; i++) {
    const t = rnd();
    const w = lerp(o.w0, o.w1, t) * (0.45 + rnd() * 0.55);
    const cx = o.x0 + dx * t + nx * (rnd() - 0.5) * w;
    const cy = o.y0 + dy * t + ny * (rnd() - 0.5) * w * 0.42;
    softEllipse(ctx, cx, cy, 40 + rnd() * 90, 7 + rnd() * 11 + t * 7, warm, a * 0.3 * (0.5 + rnd() * 0.6), 'screen');
  }
  // foam streaks along two diverging edges + churn
  ctx.globalCompositeOperation = 'screen';
  const N = o.streaks ?? 120;
  for (let i = 0; i < N; i++) {
    const t = Math.pow(rnd(), 0.82);
    const spread = lerp(o.w0, o.w1, t) * 0.5;
    const edge = rnd() < 0.5 ? -1 : 1;
    const off = rnd() < 0.66 ? edge * (0.62 + rnd() * 0.5) * spread : (rnd() - 0.5) * spread * 1.25;
    const cx = o.x0 + dx * t + nx * off + (rnd() - 0.5) * 14;
    const cy = o.y0 + dy * t + ny * off * 0.42 + (rnd() - 0.5) * 7;
    const sl = (10 + rnd() * 42) * (0.5 + t);
    const ang = Math.atan2(dy, dx) + (rnd() - 0.5) * 0.5;
    const col = rnd() < 0.62 ? warm : '#fff5dc';
    ctx.strokeStyle = rgba(col, a * (0.16 + rnd() * 0.52) * (0.4 + 0.6 * t));
    ctx.lineWidth = 1 + rnd() * 2.7;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - Math.cos(ang) * sl, cy - Math.sin(ang) * sl * 0.5);
    ctx.quadraticCurveTo(cx, cy + (rnd() - 0.5) * 5, cx + Math.cos(ang) * sl, cy + Math.sin(ang) * sl * 0.5);
    ctx.stroke();
  }
  // bright glints
  for (let i = 0; i < Math.round(N * 0.38); i++) {
    const t = rnd();
    const off = (rnd() - 0.5) * lerp(o.w0, o.w1, t);
    const x = o.x0 + dx * t + nx * off, y = o.y0 + dy * t + ny * off * 0.42;
    ctx.fillStyle = rgba('#fff6e2', a * (0.25 + rnd() * 0.62));
    ctx.beginPath();
    ctx.ellipse(x, y, 1.5 + rnd() * 4.2, 0.8 + rnd() * 1.6, 0, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}

/** Wavy vertical reflection under a light/object. */
function paintReflection(
  ctx: Ctx, o: {
    x: number; y: number; w: number; h: number; color: string; color2?: string; alpha: number;
    seed: number; comp?: GlobalCompositeOperation; dashes?: number; taper?: number;
  },
): void {
  const rnd = makeRng(o.seed);
  const n = o.dashes ?? 46;
  ctx.save();
  ctx.globalCompositeOperation = o.comp ?? 'screen';
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    const y = o.y + t * o.h;
    const wv = Math.sin(t * 14 + o.seed * 0.13) * o.w * 0.28 * (0.3 + t);
    const w = o.w * (1 - t * (o.taper ?? 0.45)) * (0.35 + rnd() * 0.8);
    const x = o.x + wv + (rnd() - 0.5) * o.w * 0.34 * (0.2 + t);
    const a = o.alpha * Math.pow(1 - t, 1.3) * (0.4 + rnd() * 0.8);
    ctx.fillStyle = rgba(rnd() < 0.72 ? o.color : (o.color2 ?? o.color), a);
    ctx.beginPath();
    ctx.ellipse(x, y, w * 0.5, 1.2 + t * 2.6 + rnd() * 1.4, 0, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}

/* ============================================================================
 * 6. Atmosphere: mist, rain, lightning, vignette, grain, text-safe scrim
 * ========================================================================== */

function mistBand(ctx: Ctx, y: number, h: number, color: string, alpha: number, comp: GlobalCompositeOperation = 'screen'): void {
  ctx.save();
  ctx.globalCompositeOperation = comp;
  const g = gradLin(ctx, 0, y - h, 0, y + h, [
    [0, rgba(color, 0)],
    [0.5, rgba(color, alpha)],
    [1, rgba(color, 0)],
  ]);
  ctx.fillStyle = g;
  ctx.fillRect(0, y - h, W, h * 2);
  ctx.restore();
}

function paintMist(
  ctx: Ctx, o: {
    horizonY: number; seed: number; color: string; alpha?: number; bands?: number;
    low?: number; high?: number; comp?: GlobalCompositeOperation; warm?: string; warmX?: number;
  },
): void {
  const rnd = makeRng(o.seed + 5);
  const a = o.alpha ?? 0.35;
  const n = o.bands ?? 5;
  ctx.save();
  ctx.globalCompositeOperation = o.comp ?? 'screen';
  for (let i = 0; i < n; i++) {
    const y = o.horizonY - 26 + i * (10 + rnd() * 14) + rnd() * 16;
    const h = 26 + rnd() * 40;
    const warmMix = o.warm ? clamp(1 - Math.abs((rnd() * W - (o.warmX ?? W * 0.8)) / 520), 0, 1) * 0.7 : 0;
    const col = o.warm ? mixHex(o.color, o.warm, warmMix) : o.color;
    const g = gradLin(ctx, 0, y - h, 0, y + h, [
      [0, rgba(col, 0)],
      [0.5, rgba(col, a * (0.5 + rnd() * 0.6))],
      [1, rgba(col, 0)],
    ]);
    ctx.fillStyle = g;
    ctx.fillRect(0, y - h, W, h * 2);
  }
  ctx.restore();
}

interface RainOptions {
  seed: number;
  strength: number;
  slant?: number;
  color?: string;
  brightColor?: string;
  x0?: number; x1?: number; y0?: number; y1?: number;
  near?: number;
  backlit?: Array<{ x: number; y: number; r: number; color: string; intensity: number }>;
}
function paintRain(ctx: Ctx, o: RainOptions): void {
  const rnd = makeRng(o.seed + 41);
  const slant = o.slant ?? 0.16;
  const c = o.color ?? '#c8d3d8';
  const bright = o.brightColor ?? '#e9eef0';
  const x0 = o.x0 ?? -80, x1 = o.x1 ?? W + 80, y0 = o.y0 ?? -60, y1 = o.y1 ?? H + 60;
  const s = o.strength;
  ctx.save();
  ctx.lineCap = 'round';
  // far rain
  const farN = Math.round(760 * s * (o.near ?? 1));
  ctx.strokeStyle = c;
  for (let i = 0; i < farN; i++) {
    const x = x0 + rnd() * (x1 - x0);
    const y = y0 + rnd() * (y1 - y0);
    const len = 12 + rnd() * 28;
    ctx.globalAlpha = 0.035 + rnd() * 0.09;
    ctx.lineWidth = 0.6 + rnd() * 0.7;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x - slant * len, y + len);
    ctx.stroke();
  }
  // mid rain
  const midN = Math.round(520 * s * (o.near ?? 1));
  for (let i = 0; i < midN; i++) {
    const x = x0 + rnd() * (x1 - x0);
    const y = y0 + rnd() * (y1 - y0);
    const len = 32 + rnd() * 58;
    ctx.globalAlpha = 0.06 + rnd() * 0.14;
    ctx.lineWidth = 0.9 + rnd() * 1.1;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x - slant * len, y + len);
    ctx.stroke();
  }
  // near streaks
  const nearN = Math.round(90 * s * (o.near ?? 1));
  for (let i = 0; i < nearN; i++) {
    const x = x0 + rnd() * (x1 - x0);
    const y = y0 + rnd() * (y1 - y0);
    const len = 80 + rnd() * 120;
    ctx.globalAlpha = 0.07 + rnd() * 0.14;
    ctx.lineWidth = 1.4 + rnd() * 2.2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x - slant * len, y + len);
    ctx.stroke();
  }
  // backlit rain near lamps / sunset
  const bl = o.backlit ?? [];
  if (bl.length) {
    ctx.globalCompositeOperation = 'screen';
    for (const b of bl) {
      const n = Math.round(90 * s * b.intensity);
      for (let i = 0; i < n; i++) {
        const ang = rnd() * TAU;
        const rad = Math.pow(rnd(), 0.65) * b.r;
        const x = b.x + Math.cos(ang) * rad;
        const y = b.y + Math.sin(ang) * rad * 0.85;
        const len = 8 + rnd() * 20;
        ctx.globalAlpha = (0.14 + rnd() * 0.34) * b.intensity * (1 - rad / b.r * 0.55);
        ctx.strokeStyle = rnd() < 0.65 ? b.color : bright;
        ctx.lineWidth = 0.8 + rnd() * 1.3;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x - slant * len, y + len);
        ctx.stroke();
      }
    }
  }
  ctx.restore();
}

/** Splash / drip ticks on a wet surface. */
function paintSplashes(ctx: Ctx, o: { seed: number; count: number; y0: number; y1: number; x0?: number; x1?: number; color?: string; alpha?: number }): void {
  const rnd = makeRng(o.seed + 71);
  const x0 = o.x0 ?? 0, x1 = o.x1 ?? W;
  const col = o.color ?? '#e6e3d6';
  ctx.save();
  ctx.lineCap = 'round';
  for (let i = 0; i < o.count; i++) {
    const x = x0 + rnd() * (x1 - x0);
    const y = o.y0 + Math.pow(rnd(), 0.8) * (o.y1 - o.y0);
    const s = 2 + rnd() * 7 + (y - o.y0) / (o.y1 - o.y0 + 1) * 5;
    ctx.strokeStyle = rgba(col, (o.alpha ?? 0.35) * (0.3 + rnd() * 0.7));
    ctx.lineWidth = 0.8 + rnd() * 1.2;
    ctx.beginPath();
    ctx.moveTo(x - s, y);
    ctx.quadraticCurveTo(x, y - s * 0.9, x + s, y);
    ctx.stroke();
    if (rnd() < 0.35) {
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + (rnd() - 0.5) * 4, y - s * 1.3);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function paintLightning(ctx: Ctx, x: number, y: number, seed: number, alpha = 0.7, color = '#dbe4ee'): void {
  const rnd = makeRng(seed);
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  glow(ctx, x, y, 190, color, 0.28 * alpha, 'screen');
  let px = x, py = y;
  ctx.strokeStyle = rgba(color, alpha);
  ctx.lineWidth = 2.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(px, py);
  for (let i = 0; i < 9; i++) {
    px += (rnd() - 0.48) * 46;
    py += 22 + rnd() * 26;
    ctx.lineTo(px, py);
    if (rnd() < 0.35) {
      const bx = px, by = py;
      ctx.moveTo(bx, by);
      ctx.lineTo(bx + (rnd() - 0.5) * 60, by + 20 + rnd() * 38);
      ctx.moveTo(px, py);
    }
  }
  ctx.stroke();
  ctx.restore();
}

/** Cinematic vignette + cool/warm grade. */
function paintVignette(ctx: Ctx, o?: { strength?: number; warm?: number; cool?: number; centerX?: number; centerY?: number }): void {
  const strength = o?.strength ?? 0.62;
  const cx = (o?.centerX ?? 0.6) * W, cy = (o?.centerY ?? 0.46) * H;
  const g = ctx.createRadialGradient(cx, cy, H * 0.22, cx, cy, H * 1.02);
  g.addColorStop(0, 'rgba(3,6,8,0)');
  g.addColorStop(0.52, 'rgba(3,6,8,0.12)');
  g.addColorStop(0.8, `rgba(3,6,8,${strength * 0.55})`);
  g.addColorStop(1, `rgba(3,6,8,${strength})`);
  ctx.save();
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  // top/bottom cinematic falloff
  ctx.fillStyle = gradLin(ctx, 0, 0, 0, 130, [[0, 'rgba(3,6,8,0.42)'], [1, 'rgba(3,6,8,0)']]);
  ctx.fillRect(0, 0, W, 130);
  ctx.fillStyle = gradLin(ctx, 0, H - 150, 0, H, [[0, 'rgba(3,6,8,0)'], [1, 'rgba(3,6,8,0.48)']]);
  ctx.fillRect(0, H - 150, W, 150);
  if (o?.warm) {
    ctx.globalCompositeOperation = 'soft-light';
    const wg = ctx.createRadialGradient(W * 0.82, H * 0.36, 20, W * 0.82, H * 0.36, W * 0.62);
    wg.addColorStop(0, `rgba(255,176,92,${o.warm})`);
    wg.addColorStop(1, 'rgba(255,176,92,0)');
    ctx.fillStyle = wg;
    ctx.fillRect(0, 0, W, H);
  }
  if (o?.cool) {
    ctx.globalCompositeOperation = 'soft-light';
    const cg = ctx.createRadialGradient(W * 0.14, H * 0.48, 20, W * 0.14, H * 0.48, W * 0.52);
    cg.addColorStop(0, `rgba(38,88,104,${o.cool})`);
    cg.addColorStop(1, 'rgba(38,88,104,0)');
    ctx.fillStyle = cg;
    ctx.fillRect(0, 0, W, H);
  }
  ctx.restore();
}

/** Baked dark area for UI copy (left side + bottom), kept soft so the painting still breathes. */
function paintTextScrim(ctx: Ctx, o?: { left?: number; bottom?: number; right?: number; top?: number; stop?: number }): void {
  const left = o?.left ?? 0.66;
  const bottom = o?.bottom ?? 0.56;
  const right = o?.right ?? 0.0;
  const top = o?.top ?? 0.1;
  const stop = o?.stop ?? 0.52;
  ctx.save();
  const lg = gradLin(ctx, 0, 0, W * stop, 0, [
    [0, `rgba(4,7,9,${left})`],
    [0.42, `rgba(4,7,9,${left * 0.74})`],
    [0.76, `rgba(4,7,9,${left * 0.3})`],
    [1, 'rgba(4,7,9,0)'],
  ]);
  ctx.fillStyle = lg;
  ctx.fillRect(0, 0, W * stop, H);
  const bg = gradLin(ctx, 0, H * 0.64, 0, H, [
    [0, 'rgba(4,7,9,0)'],
    [0.58, `rgba(4,7,9,${bottom * 0.62})`],
    [1, `rgba(4,7,9,${bottom})`],
  ]);
  ctx.fillStyle = bg;
  ctx.fillRect(0, H * 0.64, W, H * 0.36);
  if (top > 0) {
    ctx.fillStyle = gradLin(ctx, 0, 0, 0, 110, [[0, `rgba(4,7,9,${top})`], [1, 'rgba(4,7,9,0)']]);
    ctx.fillRect(0, 0, W, 110);
  }
  if (right > 0) {
    ctx.fillStyle = gradLin(ctx, W * 0.82, 0, W, 0, [[0, 'rgba(4,7,9,0)'], [1, `rgba(4,7,9,${right})`]]);
    ctx.fillRect(W * 0.82, 0, W * 0.18, H);
  }
  ctx.restore();
}

/* ---- film grain (cached tile, overlay) ---- */
let grainTileCache: HTMLCanvasElement | null = null;
function grainTile(): HTMLCanvasElement {
  if (grainTileCache) return grainTileCache;
  const s = 256;
  const c = newCanvas(s, s);
  const cx = c.getContext('2d')!;
  const im = cx.createImageData(s, s);
  const d = im.data;
  const rnd = makeRng(0x51a7c0de);
  for (let i = 0; i < s * s; i++) {
    // gaussian-ish around 128
    const n = (rnd() + rnd() + rnd() + rnd() - 2) * 0.75;
    const v = clamp(128 + n * 122, 0, 255);
    d[i * 4] = v; d[i * 4 + 1] = v; d[i * 4 + 2] = v; d[i * 4 + 3] = 255;
  }
  cx.putImageData(im, 0, 0);
  grainTileCache = c;
  return c;
}
function paintGrain(ctx: Ctx, alpha = 0.16, seed = 1): void {
  const tile = grainTile();
  const pat = ctx.createPattern(tile, 'repeat');
  if (!pat) return;
  const rnd = makeRng(seed * 977 + 3);
  ctx.save();
  ctx.globalCompositeOperation = 'overlay';
  ctx.globalAlpha = alpha;
  ctx.translate(-Math.floor(rnd() * 256), -Math.floor(rnd() * 256));
  ctx.fillStyle = pat;
  ctx.fillRect(0, 0, W + 260, H + 260);
  // larger soft grain
  ctx.globalCompositeOperation = 'soft-light';
  ctx.globalAlpha = alpha * 0.55;
  ctx.scale(2.1, 2.1);
  ctx.fillRect(0, 0, W / 2.1 + 300, H / 2.1 + 300);
  ctx.restore();
}

/* ============================================================================
 * 7. Wet wood surfaces (boat deck / dock) in perspective
 * ========================================================================== */

interface WoodSurfaceOpts {
  farX0: number; farX1: number; farY: number;
  nearX0: number; nearX1: number; nearY: number;
  cols: number;
  rows: number;
  seed: number;
  base: string;
  baseAlt: string;
  dark: string;
  grain: string;
  gap: string;
  highlight: string;
  rowPower?: number;
  grainAlpha?: number;
  tone?: number;
}
interface WoodGeom {
  pt: (s: number, u: number) => Pt;
  seams: number[];
  rowU: number[];
  cols: number;
  rows: number;
}

function makeWoodGeom(o: WoodSurfaceOpts): WoodGeom {
  const rnd = makeRng(o.seed + 5);
  const seams: number[] = [];
  for (let i = 0; i <= o.cols; i++) {
    const base = i / o.cols;
    const j = i === 0 || i === o.cols ? 0 : (rnd() - 0.5) * (0.3 / o.cols);
    seams.push(base + j);
  }
  const rp = o.rowPower ?? 1.65;
  const rowU: number[] = [];
  for (let r = 0; r <= o.rows; r++) rowU.push(Math.pow(r / o.rows, rp));
  const pt = (s: number, u: number): Pt => {
    const fx = lerp(o.farX0, o.farX1, s);
    const nx = lerp(o.nearX0, o.nearX1, s);
    const yy = lerp(o.farY, o.nearY, u) + Math.sin(s * 19 + u * 7) * 2.5;
    return [lerp(fx, nx, u), yy];
  };
  return { pt, seams, rowU, cols: o.cols, rows: o.rows };
}

/** Paints a wet wooden surface (boat deck / dock) in perspective and returns its geometry. */
function paintWoodSurface(ctx: Ctx, o: WoodSurfaceOpts): WoodGeom {
  const geo = makeWoodGeom(o);
  const rnd = makeRng(o.seed + 17);
  const { pt, seams, rowU } = geo;
  const tone = o.tone ?? 1;
  ctx.save();
  // ---- planks
  for (let r = 0; r < o.rows; r++) {
    const u0 = rowU[r], u1 = rowU[r + 1];
    const rowMid = (u0 + u1) / 2;
    for (let c = 0; c < o.cols; c++) {
      const s0 = seams[c], s1 = seams[c + 1];
      const A = pt(s0 + 0.0015, u0 + 0.002), B = pt(s1 - 0.0015, u0 + 0.002);
      const C = pt(s1 - 0.0015, u1 - 0.002), D = pt(s0 + 0.0015, u1 - 0.002);
      // plank tone
      const tv = rnd();
      const baseCol = mixHex(o.base, o.baseAlt, tv);
      const darkMix = 0.1 + rnd() * 0.36 + (1 - rowMid) * 0.16;
      const colTop = mixHex(baseCol, o.dark, darkMix * 0.65 * tone);
      const colBot = mixHex(baseCol, o.dark, darkMix * 0.2 * tone);
      const g = ctx.createLinearGradient((A[0] + B[0]) / 2, A[1], (C[0] + D[0]) / 2, C[1]);
      g.addColorStop(0, colTop);
      g.addColorStop(0.6, mixHex(baseCol, o.dark, darkMix * 0.42 * tone));
      g.addColorStop(1, colBot);
      tracePath(ctx, [A, B, C, D], true, 0);
      ctx.fillStyle = g;
      ctx.fill();
      // clip to plank for grain and wet streaks
      ctx.save();
      tracePath(ctx, [A, B, C, D], true, 0);
      ctx.clip();
      // wood grain along plank
      const grains = 3 + Math.floor(rnd() * 3);
      for (let k = 0; k < grains; k++) {
        const sg = lerp(s0, s1, 0.1 + rnd() * 0.8);
        const gpts: Pt[] = [];
        const samples = 6;
        const ph = rnd() * 6;
        const amp = 0.003 + rnd() * 0.004;
        for (let q = 0; q <= samples; q++) {
          const u = lerp(u0, u1, q / samples);
          const wob = Math.sin(q * 1.35 + ph) * amp + Math.sin(q * 3.3 + ph * 2) * amp * 0.4;
          gpts.push(pt(sg + wob, u));
        }
        tracePath(ctx, gpts, false, 0.9);
        ctx.strokeStyle = rgba(rnd() < 0.66 ? o.grain : o.highlight, (o.grainAlpha ?? 0.22) * (0.32 + rnd() * 0.85));
        ctx.lineWidth = 0.7 + rnd() * 1.4 + rowMid * 1.5;
        ctx.lineCap = 'round';
        ctx.stroke();
      }
      // knot
      if (rnd() < 0.22) {
        const ks = lerp(s0, s1, 0.25 + rnd() * 0.5), ku = lerp(u0, u1, 0.3 + rnd() * 0.45);
        const kp = pt(ks, ku);
        const kr = 2 + rnd() * 3.5 + rowMid * 4;
        ctx.fillStyle = rgba(o.dark, 0.34);
        ctx.beginPath();
        ctx.ellipse(kp[0], kp[1], kr, kr * 0.55, 0, 0, TAU);
        ctx.fill();
        ctx.strokeStyle = rgba(o.grain, 0.3);
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.ellipse(kp[0], kp[1], kr * 1.5, kr * 0.8, 0, 0, TAU);
        ctx.stroke();
      }
      // wet streak highlight along the plank (sky/lamp reflection)
      if (rnd() < 0.62) {
        const sg = lerp(s0, s1, 0.16 + rnd() * 0.68);
        const uA = lerp(u0, u1, 0.2 + rnd() * 0.25), uB = lerp(u0, u1, 0.6 + rnd() * 0.34);
        const pA = pt(sg, uA), pB = pt(sg, uB);
        const gg = ctx.createLinearGradient(pA[0], pA[1], pB[0], pB[1]);
        gg.addColorStop(0, rgba(o.highlight, 0));
        gg.addColorStop(0.5, rgba(o.highlight, 0.1 + rnd() * 0.14));
        gg.addColorStop(1, rgba(o.highlight, 0));
        ctx.strokeStyle = gg;
        ctx.lineWidth = 1.4 + rnd() * 3.5 * (0.3 + rowMid);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(pA[0], pA[1]);
        ctx.lineTo(pB[0], pB[1]);
        ctx.stroke();
      }
      ctx.restore();
    }
  }
  // staggered butt joints (short, per plank — no continuous grid lines)
  for (let r = 1; r < o.rows; r++) {
    const u = rowU[r];
    const rowMid = (rowU[r - 1] + u) / 2;
    for (let c = 0; c < o.cols; c++) {
      if (rnd() > 0.34) continue;
      const pA = pt(seams[c] + 0.004, u), pB = pt(seams[c + 1] - 0.004, u);
      ctx.strokeStyle = rgba(o.gap, 0.72);
      ctx.lineWidth = 1.4 + rowMid * 2.6;
      ctx.lineCap = 'butt';
      ctx.beginPath();
      ctx.moveTo(pA[0], pA[1]);
      ctx.lineTo(pB[0], pB[1]);
      ctx.stroke();
      ctx.strokeStyle = rgba(o.highlight, 0.12 + rowMid * 0.1);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(pA[0], pA[1] + 2.4 + rowMid * 2.2);
      ctx.lineTo(pB[0], pB[1] + 2.4 + rowMid * 2.2);
      ctx.stroke();
      // nails at this joint
      for (const sv of [0.16, 0.84]) {
        const p = pt(lerp(seams[c], seams[c + 1], sv), u + 0.012);
        const rad = 1 + u * 2.2;
        ctx.fillStyle = rgba('#0b0a08', 0.72);
        ctx.beginPath();
        ctx.arc(p[0], p[1], rad, 0, TAU);
        ctx.fill();
        ctx.fillStyle = rgba(o.highlight, 0.5);
        ctx.beginPath();
        ctx.arc(p[0] - rad * 0.3, p[1] - rad * 0.3, rad * 0.36, 0, TAU);
        ctx.fill();
      }
    }
  }
  // ---- seams (gaps)
  for (let c = 0; c <= o.cols; c++) {
    const s = seams[c];
    const pA = pt(s, 0), pB = pt(s, 1);
    ctx.strokeStyle = rgba(o.gap, 0.68);
    ctx.lineWidth = 1.7;
    ctx.beginPath();
    ctx.moveTo(pA[0], pA[1]);
    ctx.lineTo(pB[0], pB[1]);
    ctx.stroke();
    ctx.strokeStyle = rgba(o.highlight, 0.11);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(pA[0] + 2.4, pA[1]);
    ctx.lineTo(pB[0] + 4, pB[1]);
    ctx.stroke();
  }
  ctx.restore();
  return geo;
}

/** Soft wet sheen / light pool on a wood surface region. */
function paintSheen(ctx: Ctx, o: { x: number; y: number; w: number; h: number; color: string; alpha: number; comp?: GlobalCompositeOperation; angle?: number }): void {
  ctx.save();
  ctx.globalCompositeOperation = o.comp ?? 'screen';
  ctx.translate(o.x + o.w / 2, o.y + o.h / 2);
  if (o.angle) ctx.rotate(o.angle);
  ctx.scale(o.w / 2, o.h / 2);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  g.addColorStop(0, rgba(o.color, o.alpha));
  g.addColorStop(0.5, rgba(o.color, o.alpha * 0.52));
  g.addColorStop(1, rgba(o.color, 0));
  ctx.fillStyle = g;
  ctx.fillRect(-1, -1, 2, 2);
  ctx.restore();
}

/** Puddle with reflected sky/lamp + ripple rings. */
function paintPuddle(ctx: Ctx, o: {
  x: number; y: number; rx: number; ry: number; seed: number;
  dark: string; sky: string; warm?: string; warmX?: number; alpha?: number; rings?: number; highlight?: string;
}): void {
  const rnd = makeRng(o.seed);
  ctx.save();
  // organic blob
  const pts: Pt[] = [];
  const n = 12;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU;
    const rr = 1 + (rnd() - 0.5) * 0.26;
    pts.push([o.x + Math.cos(a) * o.rx * rr, o.y + Math.sin(a) * o.ry * rr]);
  }
  tracePath(ctx, pts, true, 0.9);
  ctx.fillStyle = rgba(o.dark, o.alpha ?? 0.72);
  ctx.fill();
  ctx.save();
  tracePath(ctx, pts, true, 0.9);
  ctx.clip();
  // sky reflection gradient
  const g = ctx.createLinearGradient(o.x - o.rx, o.y - o.ry, o.x + o.rx, o.y + o.ry);
  g.addColorStop(0, rgba(o.sky, 0.34));
  g.addColorStop(0.55, rgba(o.sky, 0.1));
  g.addColorStop(1, rgba(o.dark, 0.2));
  ctx.fillStyle = g;
  ctx.fillRect(o.x - o.rx * 1.4, o.y - o.ry * 1.5, o.rx * 2.8, o.ry * 3);
  if (o.warm) {
    const wd = o.warmX !== undefined ? Math.abs(o.x - o.warmX) : 0;
    const wa = clamp(1 - wd / 420, 0, 1);
    if (wa > 0.02) {
      softEllipse(ctx, o.x - o.rx * 0.15, o.y - o.ry * 0.1, o.rx * 0.9, o.ry * 0.7, o.warm, 0.5 * wa, 'screen');
    }
  }
  // ripple rings
  const rings = o.rings ?? 2;
  for (let i = 0; i < rings; i++) {
    const rx = (0.18 + rnd() * 0.52) * o.rx, ry = rx * (o.ry / o.rx) * 0.85;
    ctx.strokeStyle = rgba(o.highlight ?? o.sky, 0.16 + rnd() * 0.22);
    ctx.lineWidth = 1 + rnd() * 1.2;
    ctx.beginPath();
    ctx.ellipse(o.x + (rnd() - 0.5) * o.rx * 0.7, o.y + (rnd() - 0.5) * o.ry * 0.5, rx, ry, 0, 0, TAU);
    ctx.stroke();
  }
  ctx.restore();
  // rim highlight (sky reflection on the meniscus)
  ctx.strokeStyle = rgba(o.highlight ?? o.sky, 0.3);
  ctx.lineWidth = 1.4;
  tracePath(ctx, pts.slice(0, 6), false, 0.9);
  ctx.stroke();
  ctx.restore();
}

/* ============================================================================
 * 8. Land: jungle ridge, palms, distant dock/island
 * ========================================================================== */

function paintJungleRidge(ctx: Ctx, o: {
  x0: number; x1: number; baseY: number; height: number; seed: number;
  color: string; colorNear?: string; rimColor?: string; rimSide?: -1 | 1; rimAlpha?: number;
  texture?: number; palms?: number; mistBase?: string;
}): void {
  const rnd = makeRng(o.seed + 23);
  const rimSide = o.rimSide ?? 1;
  const n = 46;
  const top: Pt[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const x = lerp(o.x0, o.x1, t);
    const env = Math.pow(Math.sin(t * Math.PI), 0.45);
    const f1 = fbm(t * 5.2 + 3, 0.5, o.seed, 3);
    const f2 = fbm(t * 16 + 7, 2.5, o.seed + 3, 2);
    const bump = (f1 * 0.72 + f2 * 0.28);
    const y = o.baseY - o.height * env * (0.42 + 0.62 * bump) - rnd() * 3;
    top.push([x, y]);
  }
  const pts: Pt[] = [[o.x0, o.baseY + 16], ...top, [o.x1, o.baseY + 16]];
  tracePath(ctx, pts, true, 0.55);
  const g = gradLin(ctx, 0, o.baseY - o.height, 0, o.baseY + 14, [
    [0, o.color],
    [0.62, o.colorNear ?? o.color],
    [1, shade(o.colorNear ?? o.color, -0.35)],
  ]);
  ctx.fillStyle = g;
  ctx.fill();
  // canopy bumps / texture (clusters of foliage)
  const tex = o.texture ?? 1;
  if (tex > 0) {
    ctx.save();
    tracePath(ctx, pts, true, 0.55);
    ctx.clip();
    const clusters = Math.round(70 * tex * Math.max(0.4, (o.x1 - o.x0) / 600));
    for (let i = 0; i < clusters; i++) {
      const t = rnd();
      const x = lerp(o.x0, o.x1, t);
      const yOff = (0.05 + rnd() * 0.7) * o.height * (0.35 + 0.65 * Math.sin(t * Math.PI));
      const y = o.baseY - yOff + 14;
      const r = 14 + rnd() * 28;
      const cc = rnd() < 0.5 ? shade(o.color, 0.1 + rnd() * 0.12) : shade(o.colorNear ?? o.color, -0.25 - rnd() * 0.25);
      softEllipse(ctx, x, y, r * 1.35, r * 0.85, cc, 0.5 + rnd() * 0.35, 'source-over');
    }
    // rim light along the top where facing the sun
    const rimPts = top.map(([x, y]) => [x, y + 2] as Pt);
    ctx.strokeStyle = rgba(o.rimColor ?? '#f2b06a', (o.rimAlpha ?? 0.35));
    ctx.lineWidth = 2.2;
    ctx.lineJoin = 'round';
    tracePath(ctx, rimPts, false, 0.55);
    ctx.stroke();
    ctx.restore();
  }
  // palms
  const palms = o.palms ?? 0;
  for (let i = 0; i < palms; i++) {
    const t = 0.08 + rnd() * 0.84;
    const x = lerp(o.x0, o.x1, t);
    const env = Math.pow(Math.sin(t * Math.PI), 0.45);
    const groundY = o.baseY - o.height * env * 0.44;
    const h = o.height * (0.75 + rnd() * 0.6);
    paintPalm(ctx, x, groundY + 6, h, o.color, o.rimColor, rimSide, o.seed + i * 11);
  }
  if (o.mistBase) {
    mistBand(ctx, o.baseY - 4, 26, o.mistBase, 0.3, 'screen');
  }
}

/** Silhouette palm; base at (x, y). */
function paintPalm(ctx: Ctx, x: number, y: number, h: number, color: string, rim?: string, rimSide: 1 | -1 = 1, seed = 1): void {
  const rnd = makeRng(seed);
  const lean = (rnd() - 0.5) * h * 0.36;
  const topX = x + lean, topY = y - h;
  const ctrlX = x + lean * 0.22, ctrlY = y - h * 0.58;
  ctx.save();
  // tapered curved trunk
  const w0 = Math.max(3.4, h * 0.075), w1 = Math.max(1.8, h * 0.03);
  const left: Pt[] = [], right: Pt[] = [];
  for (let i = 0; i <= 9; i++) {
    const t = i / 9;
    const px = (1 - t) * (1 - t) * x + 2 * (1 - t) * t * ctrlX + t * t * topX;
    const py = (1 - t) * (1 - t) * y + 2 * (1 - t) * t * ctrlY + t * t * topY;
    const w = lerp(w0, w1, t);
    left.push([px - w, py]);
    right.push([px + w, py]);
  }
  fillShape(ctx, [...left, ...right.reverse()], color, true, 0.6);
  // trunk rings
  for (let i = 0; i < 7; i++) {
    const t = 0.12 + i * 0.12;
    const px = (1 - t) * (1 - t) * x + 2 * (1 - t) * t * ctrlX + t * t * topX;
    const py = (1 - t) * (1 - t) * y + 2 * (1 - t) * t * ctrlY + t * t * topY;
    const w = lerp(w0, w1, t) * 0.9;
    ctx.strokeStyle = 'rgba(0,0,0,0.36)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(px - w, py);
    ctx.lineTo(px + w, py + 1.4);
    ctx.stroke();
  }
  if (rim) {
    const rimPts: Pt[] = [];
    for (let i = 0; i <= 9; i++) {
      const t = i / 9;
      const px = (1 - t) * (1 - t) * x + 2 * (1 - t) * t * ctrlX + t * t * topX;
      const py = (1 - t) * (1 - t) * y + 2 * (1 - t) * t * ctrlY + t * t * topY;
      rimPts.push([px + rimSide * lerp(w0, w1, t) * 0.9, py]);
    }
    inkLine(ctx, rimPts, rim, Math.max(1.2, h * 0.014), 0.42);
  }
  // crown: drooping feathered fronds
  const fronds = 10 + Math.floor(rnd() * 2);
  for (let i = 0; i < fronds; i++) {
    const a = -Math.PI * 1.02 + (i / (fronds - 1)) * Math.PI * 1.04 + (rnd() - 0.5) * 0.14;
    const len = h * (0.4 + rnd() * 0.26);
    const droop = h * (0.16 + rnd() * 0.24);
    const ex = topX + Math.cos(a) * len;
    const ey = topY + Math.sin(a) * len * 0.5 + droop;
    const cx = topX + Math.cos(a) * len * 0.6;
    const cy = topY + Math.sin(a) * len * 0.36 - droop * 0.3;
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(1.8, h * 0.04);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(topX, topY);
    ctx.quadraticCurveTo(cx, cy, ex, ey);
    ctx.stroke();
    if (rim && Math.cos(a) * rimSide > 0.05) {
      ctx.strokeStyle = rgba(rim, 0.34);
      ctx.lineWidth = Math.max(1, h * 0.015);
      ctx.beginPath();
      ctx.moveTo(topX, topY - 1);
      ctx.quadraticCurveTo(cx, cy - 1, ex, ey - 1);
      ctx.stroke();
    }
    // leaflets
    for (let k = 1; k <= 7; k++) {
      const t = k / 8;
      const px = (1 - t) * (1 - t) * topX + 2 * (1 - t) * t * cx + t * t * ex;
      const py = (1 - t) * (1 - t) * topY + 2 * (1 - t) * t * cy + t * t * ey;
      const tx = 2 * (1 - t) * (cx - topX) + 2 * t * (ex - cx);
      const ty = 2 * (1 - t) * (cy - topY) + 2 * t * (ey - cy);
      const tl = Math.hypot(tx, ty) || 1;
      const nx = -ty / tl, ny = tx / tl;
      const ll = h * 0.13 * (0.45 + t);
      for (const side of [-1, 1]) {
        ctx.lineWidth = Math.max(1.1, h * 0.02);
        ctx.strokeStyle = color;
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.quadraticCurveTo(
          px + nx * side * ll * 0.7 + (tx / tl) * ll * 0.3, py + ny * side * ll * 0.7 + (ty / tl) * ll * 0.3,
          px + nx * side * ll * 0.8 + (tx / tl) * ll * 0.7, py + ny * side * ll * 0.8 + (ty / tl) * ll * 0.72 + ll * 0.35,
        );
        ctx.stroke();
      }
    }
  }
  // crown heart
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(topX, topY, Math.max(2.2, h * 0.06), 0, TAU);
  ctx.fill();
  ctx.restore();
}

/** Distant dock silhouette (receding pier) with a shed, lamp posts, wet reflections. */
function paintDistantDock(ctx: Ctx, o: {
  x0: number; x1: number; y: number; seed: number; color: string; lampColor?: string;
  posts?: number; height?: number; alpha?: number; lampEvery?: number; mist?: boolean;
}): void {
  const rnd = makeRng(o.seed + 3);
  const h = o.height ?? 12;
  const lc = o.lampColor ?? '#ffbd6a';
  const w = o.x1 - o.x0;
  ctx.save();
  ctx.globalAlpha = o.alpha ?? 1;
  // pilings first (behind deck)
  const posts = o.posts ?? 8;
  for (let i = 0; i < posts; i++) {
    const t = i / (posts - 1);
    const x = lerp(o.x0 + 10, o.x1 - 10, t);
    const pw = 4 + t * 4;
    const ph = 12 + h * 2.2 + rnd() * 8;
    ctx.fillStyle = shade(o.color, -0.25);
    ctx.fillRect(x - pw / 2, o.y - 2, pw, ph);
    // wet glint
    ctx.fillStyle = rgba('#ffd9a4', 0.34);
    ctx.fillRect(x + pw / 2 - 1.2, o.y + 2, 1.2, Math.min(ph * 0.5, 14));
  }
  // shed silhouette at the left end
  const sx = o.x0 + w * 0.06, sy = o.y - 2;
  ctx.fillStyle = o.color;
  ctx.beginPath();
  ctx.moveTo(sx, sy);
  ctx.lineTo(sx, sy - 26);
  ctx.lineTo(sx + 10, sy - 34);
  ctx.lineTo(sx + 50, sy - 34);
  ctx.lineTo(sx + 60, sy - 26);
  ctx.lineTo(sx + 60, sy);
  ctx.closePath();
  ctx.fill();
  // tiny warm window on shed
  ctx.fillStyle = rgba('#ffd694', 0.95);
  ctx.fillRect(sx + 16, sy - 22, 8, 9);
  glow(ctx, sx + 20, sy - 18, 26, lc, 0.55, 'screen');
  // roof rim
  ctx.strokeStyle = rgba('#ffd9a4', 0.5);
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(sx + 10, sy - 34);
  ctx.lineTo(sx + 50, sy - 34);
  ctx.stroke();
  // deck slab
  ctx.fillStyle = o.color;
  ctx.beginPath();
  ctx.moveTo(o.x0, o.y - 2);
  ctx.lineTo(o.x1, o.y - 2);
  ctx.lineTo(o.x1, o.y + h * 0.5);
  ctx.lineTo(o.x0, o.y + h * 0.9);
  ctx.closePath();
  ctx.fill();
  // deck rim light
  ctx.strokeStyle = rgba(lc, 0.42);
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(o.x0 + 54, o.y - 3);
  ctx.lineTo(o.x1, o.y - 3);
  ctx.stroke();
  // railing + lamp posts
  const lamps: Array<{ x: number; y: number }> = [];
  const postsR = o.posts ?? 8;
  for (let i = 0; i < postsR * 3; i++) {
    const t = i / (postsR * 3 - 1);
    const x = lerp(o.x0 + 58, o.x1 - 8, t);
    const rh = 12 + Math.sin(t * Math.PI) * 7;
    ctx.fillStyle = rgba(o.color, 0.92);
    ctx.fillRect(x - 1, o.y - rh, 2, rh);
  }
  ctx.strokeStyle = rgba(o.color, 0.95);
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(o.x0 + 56, o.y - 16);
  ctx.quadraticCurveTo((o.x0 + o.x1) / 2, o.y - 23, o.x1, o.y - 18);
  ctx.stroke();
  // lamp posts
  const lampXs = [o.x0 + w * 0.32, o.x0 + w * 0.64, o.x1 - 22];
  for (const lx of lampXs) {
    ctx.strokeStyle = o.color;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(lx, o.y);
    ctx.lineTo(lx, o.y - 34);
    ctx.stroke();
    ctx.strokeStyle = rgba(o.color, 0.9);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(lx, o.y - 34);
    ctx.lineTo(lx + 6, o.y - 34);
    ctx.stroke();
    // lamp head
    ctx.fillStyle = rgba('#fff3d2', 0.98);
    ctx.beginPath();
    ctx.arc(lx + 7, o.y - 31, 2.8, 0, TAU);
    ctx.fill();
    glow(ctx, lx + 7, o.y - 31, 34, lc, 0.72, 'screen');
    glow(ctx, lx + 7, o.y - 31, 12, '#fff6dc', 0.9, 'screen');
    lamps.push({ x: lx + 7, y: o.y - 31 });
  }
  // warm spill on deck
  for (const lp of lamps) softEllipse(ctx, lp.x, o.y + 2, 46, 10, lc, 0.45, 'screen');

  // reflections climbing down the water
  for (const lp of lamps) {
    paintReflection(ctx, { x: lp.x, y: o.y + 8, w: 18 + rnd() * 12, h: 46 + rnd() * 42, color: lc, color2: '#fff0cc', alpha: 0.4, seed: o.seed + Math.floor(lp.x), dashes: 24 });
  }
  // dark reflection of the pier itself
  for (let i = 0; i < 6; i++) {
    const x = lerp(o.x0 + 20, o.x1 - 10, rnd());
    paintReflection(ctx, { x, y: o.y + 8, w: 30 + rnd() * 30, h: 20 + rnd() * 18, color: o.color, alpha: 0.34, seed: o.seed + 40 + i, dashes: 12, comp: 'source-over' });
  }
  ctx.restore();
}

/* ============================================================================
 * 9. Shared palette definitions
 * ========================================================================== */

const DAWN_SKY: SkyPalette = {
  zenith: '#0d172c',
  mid: '#3a436a',
  horizon: '#ffad63',
  cloudDark: '#1a2444',
  cloudCool: '#5b6590',
  cloudLit: '#ff9c55',
  cloudRim: '#ffe5b6',
  glow: '#ffb45c',
  glowCore: '#fff3d4',
  stormDark: '#081222',
  haze: '#ffc07f',
};
const GREY_SKY: SkyPalette = {
  zenith: '#0b1119',
  mid: '#24303c',
  horizon: '#6c7f88',
  cloudDark: '#131a23',
  cloudCool: '#3d4955',
  cloudLit: '#7b8d96',
  cloudRim: '#b8c5cb',
  glow: '#9fb0b8',
  glowCore: '#d2dbde',
  stormDark: '#070c12',
  haze: '#7c8d96',
};

const DAWN_WATER: WaterPalette = {
  far: '#f0aa68', mid: '#514c57', deep: '#091722',
  sunPath: '#ffb867', sunPathCore: '#fff3d6', cool: '#7e98a6', dark: '#050e15', foam: '#f8e7cc',
};
const GREY_WATER: WaterPalette = {
  far: '#5f717b', mid: '#2c3b45', deep: '#0a131a',
  sunPath: '#a9b8bf', sunPathCore: '#dde5e7', cool: '#7b8d96', dark: '#060d12', foam: '#d8e0e2',
};

/* ============================================================================
 * 9b. Character heads & hats — original characters, not actor likenesses.
 * Local space: unit = head half-height, origin at eye line, +x = facing direction.
 * ========================================================================== */

type Mood = 'warm' | 'calm' | 'resolved' | 'weary' | 'grim' | 'wry' | 'bitter' | 'sleep' | 'determined';
interface MoodCfg {
  /** brow: negative = lowered toward centre (stern), positive = raised (worried). */
  brow: number;
  /** eye openness 0..1. */
  eye: number;
  /** mouth: -1 frown .. +1 warm smile. */
  mouth: number;
  /** asymmetric smirk (near corner raised). */
  asym: number;
  /** slight lip parting. */
  open: number;
}
const MOODS: Record<Mood, MoodCfg> = {
  warm: { brow: -0.06, eye: 0.78, mouth: 0.62, asym: 0.14, open: 0.05 },
  calm: { brow: 0.0, eye: 0.72, mouth: 0.2, asym: 0.05, open: 0.0 },
  resolved: { brow: -0.12, eye: 0.74, mouth: 0.3, asym: 0.08, open: 0.0 },
  weary: { brow: 0.14, eye: 0.48, mouth: 0.02, asym: 0.02, open: 0.07 },
  grim: { brow: -0.22, eye: 0.6, mouth: -0.34, asym: 0.0, open: 0.0 },
  wry: { brow: -0.08, eye: 0.62, mouth: 0.66, asym: 0.4, open: 0.06 },
  bitter: { brow: 0.02, eye: 0.5, mouth: 0.5, asym: 0.34, open: 0.04 },
  sleep: { brow: 0.0, eye: 0.0, mouth: 0.32, asym: 0.06, open: 0.0 },
  determined: { brow: -0.18, eye: 0.78, mouth: 0.12, asym: 0.0, open: 0.0 },
};

interface HeadOpts {
  x: number;
  y: number;
  r: number;
  dir: 1 | -1;
  /** Screen-side key light: +1 = from right, -1 = from left. */
  light?: -1 | 1;
  skin?: string;
  skinLit?: string;
  skinShade?: string;
  hair?: string;
  hairLit?: string;
  hairStyle?: 'short' | 'wavy' | 'ponytail' | 'kidShort' | 'kidLong' | 'buzz';
  mood?: Mood;
  eyesClosed?: boolean;
  iris?: string;
  stubble?: number;
  moustache?: number;
  beard?: number;
  age?: number;
  glasses?: 'none' | 'shades';
  hat?: 'none' | 'wide' | 'boonie';
  hatColor?: string;
  rim?: string;
  rimAlpha?: number;
  tilt?: number;
  seed?: number;
  sweat?: number;
  browAsym?: number;
  look?: number;
  /** Override expression brow asymmetry (e.g. one brow raised for wry). */
  oneBrowUp?: number;
  /** Extra shadow on the non-lit side (backlit / lantern scenes) 0..1. */
  shadow?: number;
}

function eyeShape(ctx: Ctx, cx: number, cy: number, w: number, h: number, open: number, iris: string, L: number, look: number, lash: string): void {
  // socket shadow
  softEllipse(ctx, cx + 0.005, cy - 0.01, w * 0.82, 0.14, '#3a2016', 0.34, 'source-over');
  const op = clamp(open, 0, 1);
  if (op < 0.08) {
    // closed / sleeping eye: soft lid arc + lashes
    ctx.strokeStyle = lash;
    ctx.lineWidth = 0.055;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - w * 0.52, cy - 0.005);
    ctx.quadraticCurveTo(cx, cy + 0.085, cx + w * 0.52, cy - 0.015);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(60,32,20,0.45)';
    ctx.lineWidth = 0.035;
    ctx.beginPath();
    ctx.moveTo(cx - w * 0.46, cy - 0.06);
    ctx.quadraticCurveTo(cx, cy - 0.085, cx + w * 0.46, cy - 0.065);
    ctx.stroke();
    return;
  }
  const hh = h * (0.45 + 0.55 * op);
  const top = cy - hh * 0.58;
  const bot = cy + hh * 0.48;
  const pts: Pt[] = [
    [cx - w * 0.52, cy + 0.012],
    [cx - w * 0.3, top + 0.01],
    [cx - w * 0.02, top - 0.012],
    [cx + w * 0.3, top + 0.008],
    [cx + w * 0.54, cy - 0.008],
    [cx + w * 0.3, bot],
    [cx, bot + 0.012],
    [cx - w * 0.3, bot],
  ];
  // sclera
  tracePath(ctx, pts, true, 0.85);
  ctx.fillStyle = gradLin(ctx, cx, top, cx, bot, [[0, '#b9a894'], [0.35, '#efe4d2'], [0.8, '#d9c9b5'], [1, '#ab9782']]);
  ctx.fill();
  ctx.save();
  tracePath(ctx, pts, true, 0.85);
  ctx.clip();
  // iris
  const ix = cx + look * w * 0.14 + L * w * 0.045;
  const iy = cy + 0.008;
  const ir = hh * 0.66;
  ctx.fillStyle = iris;
  ctx.beginPath();
  ctx.arc(ix, iy, ir, 0, TAU);
  ctx.fill();
  // iris depth
  ctx.fillStyle = 'rgba(0,0,0,0.34)';
  ctx.beginPath();
  ctx.arc(ix, iy, ir, 0, TAU);
  ctx.fill();
  ctx.fillStyle = iris;
  ctx.beginPath();
  ctx.arc(ix - L * ir * 0.16, iy + ir * 0.14, ir * 0.62, 0, TAU);
  ctx.fill();
  // pupil
  ctx.fillStyle = '#0a0807';
  ctx.beginPath();
  ctx.arc(ix, iy, ir * 0.44, 0, TAU);
  ctx.fill();
  // catchlight
  ctx.fillStyle = 'rgba(255,246,228,0.92)';
  ctx.beginPath();
  ctx.arc(ix + L * ir * 0.36, iy - ir * 0.36, ir * 0.25, 0, TAU);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,240,214,0.5)';
  ctx.beginPath();
  ctx.arc(ix - L * ir * 0.3, iy + ir * 0.32, ir * 0.14, 0, TAU);
  ctx.fill();
  // upper lid shadow on eyeball
  ctx.fillStyle = 'rgba(32,18,12,0.46)';
  ctx.beginPath();
  ctx.ellipse(cx, top - 0.01, w * 0.62, hh * 0.36, 0, 0, TAU);
  ctx.fill();
  ctx.restore();
  // upper lid / lash line
  ctx.strokeStyle = lash;
  ctx.lineWidth = 0.062;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - w * 0.55, cy + 0.006);
  ctx.quadraticCurveTo(cx - w * 0.18, top - 0.035, cx + w * 0.26, top - 0.004);
  ctx.quadraticCurveTo(cx + w * 0.48, cy - 0.022, cx + w * 0.59, cy - 0.012);
  ctx.stroke();
  // lower lid
  ctx.strokeStyle = 'rgba(72,40,26,0.62)';
  ctx.lineWidth = 0.032;
  ctx.beginPath();
  ctx.moveTo(cx - w * 0.42, cy + hh * 0.36);
  ctx.quadraticCurveTo(cx, bot + 0.022, cx + w * 0.46, cy + hh * 0.26);
  ctx.stroke();
  // eyelid crease
  ctx.strokeStyle = 'rgba(84,46,28,0.42)';
  ctx.lineWidth = 0.032;
  ctx.beginPath();
  ctx.moveTo(cx - w * 0.44, top - 0.075);
  ctx.quadraticCurveTo(cx, top - 0.135, cx + w * 0.44, top - 0.075);
  ctx.stroke();
}

function drawHead(ctx: Ctx, o: HeadOpts): void {
  const r = o.r;
  const dir = o.dir;
  const L: 1 | -1 = ((o.light ?? 1) * dir) >= 0 ? 1 : -1;
  const mood = MOODS[o.mood ?? 'calm'];
  const skin = o.skin ?? '#c98c62';
  const skinLit = o.skinLit ?? '#f4c492';
  const skinShade = o.skinShade ?? '#7a4a30';
  const hair = o.hair ?? '#3c2d22';
  const hairLit = o.hairLit ?? shade(hair, 0.34);
  const lash = o.hairStyle === 'ponytail' || o.hairStyle === 'kidLong' ? '#2a1b14' : shade(hair, -0.35);
  const iris = o.iris ?? '#5f5236';
  const rim = o.rim ?? '#ffd49a';
  const rimA = o.rimAlpha ?? 0.82;
  const rnd = makeRng((o.seed ?? 5) * 131 + 17);
  const age = o.age ?? 0;
  const browAsym = o.browAsym ?? mood.asym;
  const oneUp = o.oneBrowUp ?? (o.mood === 'wry' || o.mood === 'bitter' ? 1 : 0);
  const facePts: Pt[] = [
    [-0.46, -0.86], [-0.06, -1.0], [0.3, -0.9], [0.52, -0.62], [0.57, -0.24], [0.56, -0.02],
    [0.72, 0.2], [0.74, 0.32], [0.6, 0.42], [0.52, 0.6], [0.39, 0.82], [0.17, 1.0],
    [-0.08, 1.06], [-0.36, 0.92], [-0.58, 0.6], [-0.66, 0.14], [-0.64, -0.36], [-0.56, -0.68],
  ];

  ctx.save();
  ctx.translate(o.x, o.y);
  if (o.tilt) ctx.rotate(o.tilt);
  ctx.scale(dir * r, r);

  // ---------------- back hair
  const hairBack = (): void => {
    ctx.fillStyle = gradLin(ctx, L * 0.8, -0.8, -L * 0.8, 0.9, [[0, hairLit], [0.4, hair], [1, shade(hair, -0.45)]]);
    if (o.hairStyle === 'wavy') {
      // voluminous curls behind the skull
      fillShape(ctx, [[-0.86, 0.28], [-1.02, -0.12], [-0.98, -0.6], [-0.72, -1.04], [-0.3, -1.24], [0.16, -1.26], [0.54, -1.08], [0.76, -0.74], [0.8, -0.34], [0.68, -0.28], [0.5, -0.62], [0.12, -0.78], [-0.26, -0.68], [-0.56, -0.38], [-0.66, 0.02], [-0.62, 0.34]], ctx.fillStyle as unknown as string, true, 0.9);
      // curls
      for (let i = 0; i < 7; i++) {
        const cx = -0.92 + rnd() * 0.22 - i * 0.02;
        const cy = -0.7 + i * 0.16;
        ctx.fillStyle = i % 2 ? hair : shade(hair, -0.25);
        ctx.beginPath();
        ctx.arc(cx + (rnd() - 0.5) * 0.12, cy, 0.2 + rnd() * 0.08, 0, TAU);
        ctx.fill();
      }
    } else if (o.hairStyle === 'ponytail') {
      // ponytail sweeping back/down
      fillShape(ctx, [[-0.66, -0.52], [-0.94, -0.3], [-1.16, 0.12], [-1.2, 0.56], [-1.08, 0.92], [-0.86, 0.98], [-0.78, 0.7], [-0.86, 0.34], [-0.76, -0.04], [-0.6, -0.26]], gradLin(ctx, -0.7, -0.5, -1.25, 0.9, [[0, hairLit], [0.45, hair], [1, shade(hair, -0.4)]]), true, 0.9);
      // strands
      for (let i = 0; i < 5; i++) {
        const t = i / 4;
        ctx.strokeStyle = rgba(i < 2 ? hairLit : shade(hair, -0.3), 0.5);
        ctx.lineWidth = 0.04;
        ctx.beginPath();
        ctx.moveTo(-0.82 - t * 0.12, -0.34 + t * 0.14);
        ctx.quadraticCurveTo(-1.08 - t * 0.08, 0.1, -1.02 + t * 0.08, 0.6 + t * 0.2);
        ctx.stroke();
      }
      // hair tie
      ctx.strokeStyle = '#c8a25c';
      ctx.lineWidth = 0.07;
      ctx.beginPath();
      ctx.arc(-0.82, -0.26, 0.12, -0.9, 1.2);
      ctx.stroke();
    } else if (o.hairStyle === 'kidLong') {
      fillShape(ctx, [[-0.76, 0.0], [-0.92, 0.3], [-0.9, 0.76], [-0.72, 1.06], [-0.48, 0.96], [-0.58, 0.6], [-0.62, 0.26], [-0.58, -0.04]], gradLin(ctx, -0.6, 0, -1.0, 1.0, [[0, hairLit], [0.5, hair], [1, shade(hair, -0.4)]]), true, 0.85);
    } else {
      fillShape(ctx, [[-0.72, 0.22], [-0.78, -0.16], [-0.72, -0.62], [-0.46, -0.98], [-0.04, -1.12], [0.36, -1.0], [0.6, -0.72], [0.58, -0.48], [0.34, -0.64], [-0.04, -0.72], [-0.4, -0.56], [-0.58, -0.2], [-0.6, 0.2]], ctx.fillStyle as unknown as string, true, 0.85);
    }
  };
  hairBack();

  // ---------------- ear
  fillShape(ctx, [[-0.66, -0.08], [-0.56, -0.06], [-0.54, 0.1], [-0.6, 0.26], [-0.72, 0.28], [-0.79, 0.14]], gradLin(ctx, -0.8, 0, -0.55, 0.2, [[0, mixHex(skin, skinShade, 0.55)], [0.6, mixHex(skin, skinShade, 0.25)], [1, skin]]), true, 0.9);
  ctx.strokeStyle = rgba(skinShade, 0.72);
  ctx.lineWidth = 0.045;
  ctx.beginPath();
  ctx.moveTo(-0.71, -0.01);
  ctx.quadraticCurveTo(-0.62, 0.02, -0.62, 0.14);
  ctx.quadraticCurveTo(-0.64, 0.22, -0.7, 0.22);
  ctx.stroke();

  // ---------------- face base
  const faceGrad = gradLin(ctx, L * 0.72, -0.62, -L * 0.66, 0.86, [
    [0, skinLit], [0.34, skin], [0.68, mixHex(skin, skinShade, 0.5)], [1, mixHex(skin, skinShade, 0.88)],
  ]);
  fillShape(ctx, facePts, faceGrad, true, 0.82);

  // face modelling inside clip
  ctx.save();
  tracePath(ctx, facePts, true, 0.82);
  ctx.clip();
  // shadow side wash
  ctx.fillStyle = gradLin(ctx, -L * 0.95, 0.1, L * 0.35, -0.2, [[0, rgba(skinShade, 0.74)], [0.55, rgba(skinShade, 0.28)], [1, 'rgba(0,0,0,0)']]);
  ctx.fillRect(-1.2, -1.2, 2.4, 2.4);
  // forehead highlight
  softEllipse(ctx, L * 0.24, -0.56, 0.42, 0.3, skinLit, 0.5, 'screen');
  // cheekbone highlight
  softEllipse(ctx, L * 0.3, 0.14, 0.34, 0.24, mixHex(skinLit, '#ffe0b8', 0.4), 0.42, 'screen');
  // cheek warmth
  softEllipse(ctx, 0.34, 0.36, 0.26, 0.2, '#c86a4c', 0.16 + age * 0.04, 'source-over');
  // temple / eye socket shading
  softEllipse(ctx, 0.3, -0.08, 0.21, 0.15, '#4a2a1a', 0.26, 'source-over');
  softEllipse(ctx, -0.1, -0.07, 0.17, 0.14, '#3a2014', 0.34, 'source-over');
  // brow ridge light
  softEllipse(ctx, L * 0.3, -0.4, 0.34, 0.1, skinLit, 0.34, 'screen');
  // jaw / chin shadow
  ctx.fillStyle = gradLin(ctx, 0, 0.5, 0, 1.1, [[0, 'rgba(44,24,14,0)'], [1, rgba(skinShade, 0.62)]]);
  ctx.fillRect(-1, 0.45, 2, 0.7);
  // hat-brim shadow across the brow / eyes
  if (o.hat && o.hat !== 'none') {
    ctx.fillStyle = gradLin(ctx, 0, -0.98, 0, 0.08, [[0, 'rgba(8,9,12,0.62)'], [0.6, 'rgba(8,9,12,0.34)'], [1, 'rgba(8,9,12,0)']]);
    ctx.fillRect(-1.2, -1.2, 2.4, 2.4);
  }
  // nose side shadow on shadow side
  ctx.fillStyle = gradLin(ctx, L * 0.48, 0.02, -L * 0.18, 0.34, [[0, rgba(skinShade, 0.62)], [0.6, rgba(skinShade, 0.34)], [1, 'rgba(0,0,0,0)']]);
  fillShape(ctx, [[0.18, -0.16], [0.58, -0.1], [0.78, 0.22], [0.86, 0.34], [0.62, 0.46], [0.44, 0.42], [0.42, 0.22]], ctx.fillStyle as unknown as string, true, 0.85);
  // creases: nasolabial + crow's feet (age)
  if (age > 0.25) {
    ctx.strokeStyle = rgba(skinShade, 0.42 * age);
    ctx.lineWidth = 0.028;
    ctx.beginPath();
    ctx.moveTo(0.54, 0.44);
    ctx.quadraticCurveTo(0.62, 0.56, 0.56, 0.7);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-0.26, 0.48);
    ctx.quadraticCurveTo(-0.34, 0.6, -0.28, 0.72);
    ctx.stroke();
    // forehead lines
    for (let i = 0; i < 2; i++) {
      ctx.strokeStyle = rgba(skinShade, (0.22 - i * 0.05) * age);
      ctx.lineWidth = 0.024;
      ctx.beginPath();
      ctx.moveTo(-0.3 + i * 0.05, -0.56 - i * 0.1);
      ctx.quadraticCurveTo(0.05, -0.66 - i * 0.1, 0.38, -0.56 - i * 0.1);
      ctx.stroke();
    }
    // crow's feet
    for (let i = 0; i < 3; i++) {
      ctx.strokeStyle = rgba(skinShade, 0.36 * age);
      ctx.lineWidth = 0.022;
      ctx.beginPath();
      ctx.moveTo(0.52, -0.08 + i * 0.035);
      ctx.lineTo(0.64 + i * 0.015, -0.13 + i * 0.05);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-0.34, -0.07 + i * 0.035);
      ctx.lineTo(-0.46 - i * 0.01, -0.12 + i * 0.05);
      ctx.stroke();
    }
  }
  ctx.restore();

  // ---------------- stubble / beard base (under features, over skin)
  const stub = o.stubble ?? 0;
  const beard = o.beard ?? 0;
  if (stub > 0 || beard > 0) {
    ctx.save();
    tracePath(ctx, facePts, true, 0.82);
    ctx.clip();
    // beard mass on jaw / chin / upper lip
    const ba = clamp(stub * 0.55 + beard * 0.4, 0, 0.85);
    if (ba > 0.03) {
      ctx.fillStyle = gradLin(ctx, 0, 0.28, 0, 1.06, [[0, rgba(hair, 0)], [0.35, rgba(hair, ba * 0.55)], [0.8, rgba(hair, ba * 0.8)], [1, rgba(hair, ba * 0.95)]]);
      fillShape(ctx, [[-0.72, 0.24], [-0.5, 0.52], [-0.2, 0.66], [0.14, 0.62], [0.44, 0.54], [0.62, 0.42], [0.68, 0.62], [0.5, 0.86], [0.22, 1.04], [-0.1, 1.08], [-0.44, 0.96], [-0.7, 0.66]], ctx.fillStyle as unknown as string, true, 0.85);
      // moustache shadow / stubble
      fillShape(ctx, [[-0.06, 0.5], [0.14, 0.46], [0.4, 0.46], [0.6, 0.5], [0.58, 0.58], [0.36, 0.56], [0.12, 0.58], [0.02, 0.56]], rgba(hair, ba * 0.62), true, 0.85);
    }
    // whisker specks
    const specks = Math.round(52 * (stub + beard * 0.7));
    for (let i = 0; i < specks; i++) {
      const x = -0.5 + rnd() * 1.12;
      const y = 0.44 + rnd() * 0.56;
      ctx.strokeStyle = rgba(hair, 0.2 + rnd() * 0.38);
      ctx.lineWidth = 0.018 + rnd() * 0.02;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + 0.02 + rnd() * 0.03, y + 0.035 + rnd() * 0.04);
      ctx.stroke();
    }
    ctx.restore();
  }

  // ---------------- eyes + brows
  const look = o.look ?? 0;
  const eyeOpen = o.eyesClosed ? 0 : mood.eye;
  // far eye
  eyeShape(ctx, -0.1, -0.045, 0.175, 0.082, eyeOpen, iris, L, look, lash);
  // near eye
  eyeShape(ctx, 0.29, -0.05, 0.2, 0.092, eyeOpen, iris, L, look, lash);

  // brows
  const bBase = -0.235;
  const browY = (inner: boolean, near: boolean): number => {
    const b = mood.brow * 0.17;
    const up = near && oneUp ? -0.085 : 0;
    return inner ? bBase - b * 0.55 + up - (near ? 0.012 : 0.02) : bBase - 0.05 + b * 0.55 + up * 0.5;
  };
  const nearCornerUp = -browAsym * 0.06;
  for (const near of [false, true]) {
    const x0 = near ? 0.15 : -0.31, x1 = near ? 0.47 : -0.015;
    const y0 = browY(true, near), y1 = browY(false, near);
    const midX = lerp(x0, x1, near ? 0.55 : 0.45);
    const midY = lerp(y0, y1, 0.4) - 0.04 - (near ? nearCornerUp * 0.4 : 0);
    ctx.strokeStyle = mixHex(shade(hair, -0.24), '#2a201a', 0.3);
    ctx.lineWidth = near ? 0.066 : 0.056;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.quadraticCurveTo(midX, midY, x1, y1);
    ctx.stroke();
    // brow hair texture
    for (let i = 0; i < 4; i++) {
      const t = 0.15 + i * 0.22;
      const bx = lerp(x0, x1, t);
      const by = lerp(y0, y1, t) - 0.03;
      ctx.strokeStyle = rgba(hairLit, 0.34);
      ctx.lineWidth = 0.022;
      ctx.beginPath();
      ctx.moveTo(bx, by + 0.03);
      ctx.lineTo(bx + (near ? 0.05 : -0.04), by - 0.035);
      ctx.stroke();
    }
  }

  // ---------------- nose
  // bridge highlight (subtle)
  ctx.strokeStyle = rgba(mixHex(skinLit, '#fff2da', 0.3), 0.24);
  ctx.lineWidth = 0.038;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0.27, -0.22);
  ctx.quadraticCurveTo(0.4, -0.08, 0.52, 0.14);
  ctx.stroke();
  // tip highlight
  softEllipse(ctx, 0.6, 0.23, 0.09, 0.075, '#fff0d6', 0.4, 'screen');
  // nostril + underside
  ctx.fillStyle = 'rgba(46,22,14,0.78)';
  ctx.beginPath();
  ctx.ellipse(0.46, 0.375, 0.068, 0.032, 0.26, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = rgba(skinShade, 0.72);
  ctx.lineWidth = 0.034;
  ctx.beginPath();
  ctx.moveTo(0.42, 0.4);
  ctx.quadraticCurveTo(0.53, 0.455, 0.64, 0.39);
  ctx.stroke();
  // nose bridge edge shadow (facing side)
  ctx.strokeStyle = rgba(skinShade, 0.36);
  ctx.lineWidth = 0.026;
  ctx.beginPath();
  ctx.moveTo(0.54, -0.02);
  ctx.quadraticCurveTo(0.6, 0.08, 0.66, 0.2);
  ctx.stroke();

  // ---------------- mouth
  const m = mood.mouth;
  const asym = browAsym * 0.7;
  const mx = 0.25, my = 0.64;
  const cLx = mx - 0.2, cRx = mx + 0.22;
  const cLy = my - m * 0.05 + asym * 0.03;
  const cRy = my - m * 0.05 - asym * 0.075;
  const lipDark = mixHex(skinShade, '#8a4438', 0.45);
  const lipLight = mixHex(skinShade, '#b76a56', 0.48);
  // upper lip
  fillShape(ctx, [[cLx, cLy], [mx - 0.09, my - 0.038 - m * 0.015], [mx - 0.01, my - 0.052 - m * 0.015], [mx + 0.08, my - 0.036 - m * 0.015], [cRx, cRy], [mx + 0.07, my - 0.004], [mx - 0.04, my - 0.006]], lipDark, true, 0.8);
  // lower lip
  fillShape(ctx, [[cLx + 0.025, cLy + 0.012], [mx - 0.05, my + 0.01], [mx + 0.05, my + 0.014], [cRx - 0.012, cRy + 0.014], [mx + 0.11, my + 0.062 + mood.open * 0.55], [mx - 0.02, my + 0.084 + mood.open * 0.7], [mx - 0.13, my + 0.045]], lipLight, true, 0.8);
  // mouth line
  ctx.strokeStyle = 'rgba(48,22,16,0.82)';
  ctx.lineWidth = 0.036;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cLx, cLy);
  ctx.quadraticCurveTo(mx - 0.02, my + 0.003 + mood.open * 0.15, mx + 0.07, my - 0.002 + mood.open * 0.12);
  ctx.quadraticCurveTo(mx + 0.14, my - 0.01, cRx, cRy);
  ctx.stroke();
  // lip highlight
  softEllipse(ctx, mx + 0.03 + L * 0.03, my + 0.052, 0.09, 0.026, '#ffe0c4', 0.24, 'screen');
  // corner shadows
  softEllipse(ctx, cLx - 0.008, cLy + 0.01, 0.042, 0.032, '#3a1c12', 0.5, 'source-over');
  softEllipse(ctx, cRx + 0.01, cRy + 0.01, 0.042, 0.032, '#3a1c12', 0.5, 'source-over');
  // under-lip shadow
  softEllipse(ctx, mx + 0.02, my + 0.125, 0.14, 0.04, skinShade, 0.36, 'source-over');
  // chin highlight
  softEllipse(ctx, 0.18, 0.88, 0.15, 0.085, skinLit, 0.26, 'screen');

  // ---------------- moustache (Muldoon)
  if ((o.moustache ?? 0) > 0) {
    const ma = o.moustache ?? 0;
    const mcol = mixHex(hair, '#6e6150', 0.35);
    fillShape(ctx, [[-0.08, 0.57], [0.04, 0.51], [0.24, 0.5], [0.42, 0.515], [0.58, 0.56], [0.6, 0.65], [0.44, 0.6], [0.26, 0.585], [0.1, 0.6], [-0.04, 0.635]], gradLin(ctx, 0, 0.48, 0, 0.68, [[0, mixHex(mcol, '#c9b28e', 0.35)], [0.5, mcol], [1, shade(mcol, -0.4)]]), true, 0.85);
    for (let i = 0; i < 22; i++) {
      const t = rnd();
      const x = -0.06 + t * 0.68;
      const y = 0.52 + Math.sin(t * 3) * 0.03 + rnd() * 0.05;
      ctx.strokeStyle = rgba(i % 3 === 0 ? '#d8c5a2' : shade(mcol, -0.35), 0.42 + ma * 0.2);
      ctx.lineWidth = 0.024;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + 0.06 + rnd() * 0.05, y + 0.05 + rnd() * 0.04);
      ctx.stroke();
    }
  }

  // ---------------- front hair
  const hairFront = (): void => {
    const hg = gradLin(ctx, L * 0.7, -1.0, -L * 0.7, 0.1, [[0, hairLit], [0.35, hair], [1, shade(hair, -0.42)]]);
    if (o.hairStyle === 'wavy') {
      fillShape(ctx, [[-0.68, -0.34], [-0.72, -0.72], [-0.46, -1.04], [-0.06, -1.16], [0.36, -1.08], [0.66, -0.8], [0.72, -0.5], [0.6, -0.46], [0.48, -0.7], [0.24, -0.82], [-0.06, -0.84], [-0.36, -0.68], [-0.56, -0.28], [-0.58, 0.02], [-0.68, -0.02]], hg, true, 0.9);
      // curls on top/forehead
      for (let i = 0; i < 6; i++) {
        const cx = -0.46 + i * 0.18 + (rnd() - 0.5) * 0.08;
        const cy = -1.02 + Math.sin(i * 1.3) * 0.07 + rnd() * 0.06;
        ctx.fillStyle = i % 2 ? hair : shade(hair, -0.22);
        ctx.beginPath();
        ctx.arc(cx, cy, 0.15 + rnd() * 0.06, 0, TAU);
        ctx.fill();
      }
      for (let i = 0; i < 18; i++) {
        const x = -0.6 + rnd() * 1.1;
        const y = -1.05 + rnd() * 0.35;
        ctx.strokeStyle = rgba(rnd() < 0.42 ? hairLit : shade(hair, -0.32), 0.5);
        ctx.lineWidth = 0.028;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.quadraticCurveTo(x + 0.1, y - 0.08, x + 0.2 + rnd() * 0.1, y - 0.02);
        ctx.stroke();
      }
    } else if (o.hairStyle === 'ponytail') {
      fillShape(ctx, [[-0.7, -0.36], [-0.72, -0.74], [-0.44, -1.04], [-0.02, -1.12], [0.4, -1.0], [0.64, -0.72], [0.62, -0.48], [0.48, -0.66], [0.24, -0.78], [-0.08, -0.8], [-0.38, -0.64], [-0.56, -0.3], [-0.6, 0.02], [-0.7, 0.0]], hg, true, 0.9);
      // side strands
      for (let i = 0; i < 12; i++) {
        const x = -0.62 + rnd() * 1.12;
        const y = -1.0 + rnd() * 0.32;
        ctx.strokeStyle = rgba(rnd() < 0.45 ? hairLit : shade(hair, -0.3), 0.55);
        ctx.lineWidth = 0.03;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.quadraticCurveTo(x + 0.24, y - 0.06, x + 0.44 + rnd() * 0.1, y + 0.04);
        ctx.stroke();
      }
    } else if (o.hairStyle === 'kidShort') {
      fillShape(ctx, [[-0.66, -0.3], [-0.66, -0.68], [-0.4, -0.98], [-0.02, -1.08], [0.38, -0.98], [0.62, -0.72], [0.62, -0.46], [0.48, -0.6], [0.28, -0.72], [0.02, -0.74], [-0.3, -0.62], [-0.54, -0.32], [-0.58, 0.02], [-0.66, 0.0]], hg, true, 0.9);
      // messy fringe
      for (let i = 0; i < 4; i++) {
        fillShape(ctx, [[-0.26 + i * 0.17, -0.76], [-0.14 + i * 0.17, -0.96], [0.0 + i * 0.17, -0.74], [-0.06 + i * 0.17, -0.7]], hair, true, 0.85);
      }
      for (let i = 0; i < 10; i++) {
        const x = -0.52 + rnd() * 1.0;
        const y = -0.95 + rnd() * 0.26;
        ctx.strokeStyle = rgba(rnd() < 0.5 ? hairLit : shade(hair, -0.3), 0.55);
        ctx.lineWidth = 0.032;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.quadraticCurveTo(x + 0.16, y - 0.07, x + 0.3, y + 0.04);
        ctx.stroke();
      }
    } else if (o.hairStyle === 'kidLong') {
      fillShape(ctx, [[-0.68, -0.34], [-0.7, -0.72], [-0.44, -1.02], [-0.02, -1.1], [0.38, -1.0], [0.64, -0.72], [0.64, -0.48], [0.48, -0.64], [0.24, -0.74], [-0.08, -0.76], [-0.38, -0.62], [-0.56, -0.28], [-0.6, 0.02], [-0.68, 0.0]], hg, true, 0.9);
      // side fringe framing face
      fillShape(ctx, [[0.44, -0.74], [0.62, -0.66], [0.74, -0.32], [0.72, 0.06], [0.64, 0.1], [0.62, -0.28], [0.5, -0.56]], hair, true, 0.85);
      for (let i = 0; i < 12; i++) {
        const x = -0.6 + rnd() * 1.12;
        const y = -0.98 + rnd() * 0.3;
        ctx.strokeStyle = rgba(rnd() < 0.48 ? hairLit : shade(hair, -0.3), 0.55);
        ctx.lineWidth = 0.03;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.quadraticCurveTo(x + 0.2, y - 0.06, x + 0.38, y + 0.04);
        ctx.stroke();
      }
    } else {
      // short / buzz
      fillShape(ctx, [[-0.68, -0.32], [-0.7, -0.68], [-0.44, -0.98], [-0.04, -1.08], [0.38, -0.98], [0.62, -0.72], [0.6, -0.46], [0.46, -0.62], [0.24, -0.74], [-0.08, -0.76], [-0.4, -0.62], [-0.58, -0.28], [-0.6, 0.04], [-0.68, 0.0]], hg, true, 0.9);
      for (let i = 0; i < 14; i++) {
        const x = -0.58 + rnd() * 1.1;
        const y = -1.0 + rnd() * 0.32;
        ctx.strokeStyle = rgba(rnd() < 0.45 ? hairLit : shade(hair, -0.32), 0.52);
        ctx.lineWidth = 0.03;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.quadraticCurveTo(x + 0.16, y - 0.06, x + 0.3, y + 0.03);
        ctx.stroke();
      }
    }
    // sideburn
    fillShape(ctx, [[-0.66, -0.28], [-0.56, -0.32], [-0.54, 0.06], [-0.58, 0.2], [-0.68, 0.08]], hair, true, 0.85);
  };
  hairFront();

  // ---------------- sunglasses (Malcolm)
  if (o.glasses === 'shades') {
    // bridge
    ctx.strokeStyle = '#26241f';
    ctx.lineWidth = 0.07;
    ctx.beginPath();
    ctx.moveTo(0.04, -0.1);
    ctx.lineTo(0.16, -0.12);
    ctx.stroke();
    // temple arm
    ctx.strokeStyle = '#26241f';
    ctx.lineWidth = 0.075;
    ctx.beginPath();
    ctx.moveTo(-0.36, -0.14);
    ctx.lineTo(-0.68, -0.08);
    ctx.stroke();
    for (const near of [false, true]) {
      const cx = near ? 0.33 : -0.15;
      const cy = -0.08;
      const w = near ? 0.5 : 0.44, h = 0.36;
      const lens: Pt[] = [
        [cx - w * 0.46, cy - h * 0.34], [cx + w * 0.1, cy - h * 0.48], [cx + w * 0.52, cy - h * 0.28],
        [cx + w * 0.56, cy + h * 0.16], [cx + w * 0.16, cy + h * 0.44], [cx - w * 0.32, cy + h * 0.4], [cx - w * 0.52, cy + h * 0.06],
      ];
      tracePath(ctx, lens, true, 0.85);
      ctx.fillStyle = gradLin(ctx, cx - w * 0.4, cy - h * 0.4, cx + w * 0.4, cy + h * 0.4, [[0, '#2c2e2c'], [0.45, '#171a1b'], [1, '#3b352c']]);
      ctx.fill();
      // amber reflection (dawn in the lenses)
      ctx.save();
      tracePath(ctx, lens, true, 0.85);
      ctx.clip();
      ctx.fillStyle = gradLin(ctx, cx + w * 0.6, cy - h * 0.4, cx - w * 0.1, cy + h * 0.5, [[0, 'rgba(255,196,120,0.8)'], [0.45, 'rgba(255,160,84,0.3)'], [1, 'rgba(255,180,100,0)']]);
      ctx.fillRect(cx - w, cy - h, w * 2, h * 2);
      ctx.strokeStyle = 'rgba(255,236,200,0.55)';
      ctx.lineWidth = 0.06;
      ctx.beginPath();
      ctx.moveTo(cx - w * 0.1, cy - h * 0.42);
      ctx.lineTo(cx + w * 0.38, cy - h * 0.32);
      ctx.stroke();
      ctx.restore();
      // frame
      tracePath(ctx, lens, true, 0.85);
      ctx.strokeStyle = '#201f1c';
      ctx.lineWidth = 0.075;
      ctx.stroke();
      tracePath(ctx, lens, true, 0.85);
      ctx.strokeStyle = 'rgba(255,210,150,0.5)';
      ctx.lineWidth = 0.028;
      ctx.stroke();
    }
  }

  // ---------------- hat
  const hc = o.hatColor ?? '#7d6a48';
  if (o.hat === 'wide') {
    // brim (wide, dipping in front)
    const brim: Pt[] = [[-1.2, -0.3], [-0.92, -0.58], [-0.44, -0.72], [0.16, -0.76], [0.7, -0.66], [1.04, -0.48], [1.12, -0.28], [0.86, -0.12], [0.46, -0.28], [0.06, -0.36], [-0.42, -0.34], [-0.86, -0.16], [-1.16, -0.1]];
    fillShape(ctx, brim, gradLin(ctx, -1.3, -0.6, 1.2, 0.1, [[0, shade(hc, -0.5)], [0.3, shade(hc, -0.24)], [0.62, hc], [0.86, mixHex(hc, '#ffe0ae', 0.55)], [1, mixHex(hc, '#ffd08a', 0.72)]]), true, 0.82);
    // brim top highlight + underside dark edge
    ctx.strokeStyle = rgba(mixHex(hc, '#ffe4b6', 0.6), 0.68);
    ctx.lineWidth = 0.055;
    ctx.beginPath();
    ctx.moveTo(-1.14, -0.32);
    ctx.quadraticCurveTo(-0.44, -0.76, 0.16, -0.8);
    ctx.quadraticCurveTo(0.76, -0.7, 1.06, -0.48);
    ctx.stroke();
    ctx.strokeStyle = rgba(shade(hc, -0.6), 0.8);
    ctx.lineWidth = 0.07;
    ctx.beginPath();
    ctx.moveTo(-1.16, -0.12);
    ctx.quadraticCurveTo(-0.8, -0.2, -0.42, -0.34);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0.46, -0.28);
    ctx.quadraticCurveTo(0.8, -0.16, 1.08, -0.28);
    ctx.stroke();
    // crown
    const crown: Pt[] = [[-0.58, -0.56], [-0.6, -0.96], [-0.42, -1.32], [-0.06, -1.46], [0.28, -1.42], [0.5, -1.2], [0.6, -0.86], [0.6, -0.56], [0.32, -0.68], [-0.06, -0.72], [-0.4, -0.66]];
    fillShape(ctx, crown, gradLin(ctx, -0.6, -1.3, 0.7, -0.5, [[0, shade(hc, -0.42)], [0.4, hc], [0.78, mixHex(hc, '#ffe0ae', 0.42)], [1, mixHex(hc, '#ffd08a', 0.6)]]), true, 0.85);
    // crown crease
    ctx.strokeStyle = rgba(shade(hc, -0.55), 0.72);
    ctx.lineWidth = 0.07;
    ctx.beginPath();
    ctx.moveTo(-0.36, -1.26);
    ctx.quadraticCurveTo(0.02, -1.34, 0.36, -1.2);
    ctx.stroke();
    // hat band
    fillShape(ctx, [[-0.58, -0.82], [-0.26, -0.84], [0.12, -0.86], [0.46, -0.82], [0.6, -0.76], [0.6, -0.62], [0.32, -0.72], [-0.06, -0.76], [-0.42, -0.7], [-0.58, -0.6]], '#3b2f22', true, 0.85);
    ctx.strokeStyle = 'rgba(212,168,104,0.8)';
    ctx.lineWidth = 0.035;
    ctx.beginPath();
    ctx.moveTo(-0.52, -0.76);
    ctx.quadraticCurveTo(0, -0.88, 0.54, -0.76);
    ctx.stroke();
    // rim light on crown/brim lit side
    ctx.strokeStyle = rgba(rim, rimA);
    ctx.lineWidth = 0.06;
    ctx.beginPath();
    ctx.moveTo(0.28, -1.42);
    ctx.quadraticCurveTo(0.52, -1.22, 0.6, -0.86);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0.7, -0.68);
    ctx.quadraticCurveTo(1.0, -0.54, 1.1, -0.34);
    ctx.stroke();
  } else if (o.hat === 'boonie') {
    // soft bucket brim
    const brim: Pt[] = [[-0.98, -0.36], [-0.74, -0.62], [-0.22, -0.76], [0.32, -0.74], [0.8, -0.58], [1.02, -0.38], [0.84, -0.18], [0.46, -0.3], [0.04, -0.4], [-0.4, -0.38], [-0.76, -0.24], [-0.96, -0.16]];
    fillShape(ctx, brim, gradLin(ctx, -1.1, -0.6, 1.1, 0.08, [[0, shade(hc, -0.52)], [0.32, shade(hc, -0.22)], [0.62, hc], [0.86, mixHex(hc, '#ffe0ae', 0.5)], [1, mixHex(hc, '#ffd08a', 0.66)]]), true, 0.85);
    // wavy brim edge + underside shadow
    ctx.strokeStyle = rgba(shade(hc, -0.62), 0.85);
    ctx.lineWidth = 0.07;
    ctx.beginPath();
    ctx.moveTo(-0.96, -0.16);
    ctx.quadraticCurveTo(-0.74, -0.2, -0.4, -0.38);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0.46, -0.3);
    ctx.quadraticCurveTo(0.76, -0.14, 1.0, -0.34);
    ctx.stroke();
    ctx.strokeStyle = rgba(mixHex(hc, '#ffe4b6', 0.62), 0.7);
    ctx.lineWidth = 0.055;
    ctx.beginPath();
    ctx.moveTo(-0.72, -0.64);
    ctx.quadraticCurveTo(-0.2, -0.8, 0.32, -0.78);
    ctx.quadraticCurveTo(0.78, -0.62, 1.0, -0.42);
    ctx.stroke();
    // crown
    const crown: Pt[] = [[-0.76, -0.56], [-0.78, -0.94], [-0.56, -1.26], [-0.1, -1.38], [0.34, -1.32], [0.6, -1.1], [0.66, -0.76], [0.66, -0.54], [0.34, -0.66], [-0.06, -0.7], [-0.44, -0.64]];
    fillShape(ctx, crown, gradLin(ctx, -0.7, -1.3, 0.7, -0.5, [[0, shade(hc, -0.4)], [0.42, hc], [0.8, mixHex(hc, '#ffe0ae', 0.4)], [1, mixHex(hc, '#ffd08a', 0.58)]]), true, 0.88);
    // band
    fillShape(ctx, [[-0.76, -0.8], [-0.38, -0.84], [0.06, -0.86], [0.48, -0.8], [0.66, -0.74], [0.66, -0.6], [0.34, -0.7], [-0.08, -0.74], [-0.46, -0.68], [-0.76, -0.58]], '#4a4330', true, 0.85);
    // rim
    ctx.strokeStyle = rgba(rim, rimA);
    ctx.lineWidth = 0.06;
    ctx.beginPath();
    ctx.moveTo(0.34, -1.32);
    ctx.quadraticCurveTo(0.6, -1.1, 0.66, -0.76);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0.76, -0.6);
    ctx.quadraticCurveTo(0.96, -0.48, 1.02, -0.36);
    ctx.stroke();
  }

  // ---------------- extra shadow on the non-lit side (clipped to the face; never a rect over the canvas)
  if ((o.shadow ?? 0) > 0.01) {
    ctx.save();
    tracePath(ctx, facePts, true, 0.82);
    ctx.clip();
    const shA = 0.3 + (o.shadow ?? 0) * 0.6;
    ctx.fillStyle = gradLin(ctx, -L * 0.9, -0.2, L * 0.5, 0.1, [[0, `rgba(7,11,17,${shA})`], [0.58, `rgba(7,11,17,${shA * 0.34})`], [1, 'rgba(7,11,17,0)']]);
    ctx.fillRect(-2, -2, 4, 4);
    ctx.restore();
  }
  // subtle warm edge light on the lit contour (thin, never crossing the face)
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  ctx.lineCap = 'round';
  const edge: Pt[] = L > 0
    ? [[0.3, -0.9], [0.52, -0.62], [0.57, -0.24], [0.56, -0.02], [0.72, 0.2], [0.74, 0.32], [0.6, 0.42], [0.52, 0.6], [0.39, 0.82], [0.17, 1.0]]
    : [[-0.46, -0.86], [-0.64, -0.36], [-0.66, 0.14], [-0.58, 0.6], [-0.36, 0.92], [-0.08, 1.06]];
  ctx.strokeStyle = rgba(rim, rimA * 0.5);
  ctx.lineWidth = 0.034;
  tracePath(ctx, edge, false, 0.8);
  ctx.stroke();
  // soft light bloom on the lit cheek
  softEllipse(ctx, L * 0.42, 0.1, 0.3, 0.34, rim, 0.16 * rimA, 'screen');
  ctx.restore();

  // wet speculars (rain droplets / sweat)
  if ((o.sweat ?? 0) > 0) {
    for (let i = 0; i < 4; i++) {
      const sx = -0.3 + rnd() * 0.9, sy = -0.5 + rnd() * 0.9;
      softEllipse(ctx, sx, sy, 0.045, 0.06, '#fff4e0', 0.55 * (o.sweat ?? 0), 'screen');
    }
  }
  ctx.restore();
}

/** Profile head (looking back over the shoulder), facing left by default, drawn in local units. */
function drawHeadProfile(ctx: Ctx, o: {
  x: number; y: number; r: number; dir?: 1 | -1; light?: -1 | 1;
  skin?: string; skinLit?: string; skinShade?: string;
  hair?: string; hairLit?: string; hairStyle?: 'ponytail' | 'short' | 'wavy';
  mood?: Mood; rim?: string; rimAlpha?: number; seed?: number; tilt?: number;
  stubble?: number; sweat?: number;
}): void {
  const r = o.r;
  const dir = o.dir ?? 1;
  const L: 1 | -1 = ((o.light ?? 1) * dir) >= 0 ? 1 : -1;
  const mood = MOODS[o.mood ?? 'calm'];
  const skin = o.skin ?? '#d29a72';
  const skinLit = o.skinLit ?? '#f6c898';
  const skinShade = o.skinShade ?? '#84512f';
  const hair = o.hair ?? '#553722';
  const hairLit = o.hairLit ?? '#b07a44';
  const rim = o.rim ?? '#ffd49a';
  const rimA = o.rimAlpha ?? 0.85;
  const rnd = makeRng((o.seed ?? 5) * 173 + 9);
  const hairStyle = o.hairStyle ?? 'ponytail';
  ctx.save();
  ctx.translate(o.x, o.y);
  if (o.tilt) ctx.rotate(o.tilt);
  ctx.scale(dir * r, r);
  // ---- ponytail / back hair behind
  ctx.fillStyle = gradLin(ctx, L * 0.6, -0.8, -L * 0.8, 0.9, [[0, hairLit], [0.4, hair], [1, shade(hair, -0.45)]]);
  if (hairStyle === 'ponytail') {
    // gathered hair sweeping back
    fillShape(ctx, [[-0.2, -0.88], [-0.6, -0.82], [-0.86, -0.5], [-0.92, -0.1], [-1.06, 0.34], [-1.12, 0.76], [-1.02, 1.06], [-0.84, 1.14], [-0.7, 0.92], [-0.74, 0.56], [-0.64, 0.2], [-0.52, -0.16], [-0.3, -0.44]], gradLin(ctx, -0.3, -0.8, -1.1, 1.1, [[0, mixHex(hair, hairLit, 0.5)], [0.38, hair], [1, shade(hair, -0.42)]]), true, 0.9);
    for (let i = 0; i < 6; i++) {
      ctx.strokeStyle = rgba(i < 2 ? hairLit : shade(hair, -0.32), 0.52);
      ctx.lineWidth = 0.04;
      ctx.beginPath();
      ctx.moveTo(-0.62 - i * 0.03, -0.42 + i * 0.1);
      ctx.quadraticCurveTo(-0.92 - i * 0.03, 0.1, -0.88 - i * 0.02, 0.8 + i * 0.05);
      ctx.stroke();
    }
    // hair tie
    ctx.strokeStyle = '#c9a35e';
    ctx.lineWidth = 0.075;
    ctx.beginPath();
    ctx.arc(-0.58, -0.34, 0.13, -1.0, 1.3);
    ctx.stroke();
  } else {
    fillShape(ctx, [[-0.7, 0.3], [-0.86, -0.2], [-0.72, -0.72], [-0.34, -1.52], [0.26, -1.44], [0.68, -1.0], [0.84, -0.5], [0.94, 0.06], [0.8, 0.38], [0.5, 0.2], [0.18, -0.3], [-0.2, -0.36], [-0.48, -0.02]], ctx.fillStyle as unknown as string, true, 0.9);
  }
  // ---- neck
  fillShape(ctx, [[-0.34, 0.7], [-0.62, 0.86], [-0.72, 1.72], [0.08, 1.74], [0.26, 1.12], [0.2, 0.72]], gradLin(ctx, L * 0.4, 0.8, -L * 0.6, 1.6, [[0, mixHex(skin, skinLit, 0.25)], [0.45, mixHex(skin, skinShade, 0.42)], [1, mixHex(skin, skinShade, 0.8)]]), true, 0.8);
  // ---- face profile silhouette (facing +x in local space: forehead, nose, lips, chin, jaw back to ear)
  const face: Pt[] = [
    [0.34, -0.94], [0.66, -0.7], [0.76, -0.34], [0.74, -0.08], [0.86, 0.08], [1.02, 0.28], [1.0, 0.38], [0.86, 0.4],
    [0.86, 0.5], [0.94, 0.56], [0.88, 0.64], [0.9, 0.72], [0.8, 0.86], [0.58, 1.02], [0.22, 1.04], [-0.14, 0.92],
    [-0.44, 0.66], [-0.56, 0.32], [-0.6, 0.0], [-0.5, -0.44], [-0.2, -0.78], [0.1, -0.94],
  ];
  fillShape(ctx, face, gradLin(ctx, L * 0.75, -0.6, -L * 0.5, 0.9, [[0, skinLit], [0.36, skin], [0.72, mixHex(skin, skinShade, 0.55)], [1, mixHex(skin, skinShade, 0.9)]]), true, 0.82);
  ctx.save();
  tracePath(ctx, face, true, 0.82);
  ctx.clip();
  ctx.fillStyle = gradLin(ctx, -L * 0.9, 0.2, L * 0.2, -0.2, [[0, rgba(skinShade, 0.78)], [0.6, rgba(skinShade, 0.3)], [1, 'rgba(0,0,0,0)']]);
  ctx.fillRect(-1.4, -1.4, 2.8, 2.8);
  softEllipse(ctx, L * 0.5, -0.5, 0.34, 0.28, skinLit, 0.44, 'screen');
  softEllipse(ctx, 0.48, 0.15, 0.26, 0.22, '#c86a4c', 0.17, 'source-over');
  // under-jaw shadow
  ctx.fillStyle = gradLin(ctx, 0, 0.6, 0, 1.08, [[0, 'rgba(44,24,14,0)'], [1, rgba(skinShade, 0.6)]]);
  ctx.fillRect(-1, 0.5, 2, 0.7);
  // eye socket + brow
  softEllipse(ctx, 0.5, -0.08, 0.22, 0.15, '#3e2116', 0.48, 'source-over');
  ctx.restore();
  // brow
  ctx.strokeStyle = shade(hair, -0.3);
  ctx.lineWidth = 0.085;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0.28, -0.26 - mood.brow * 0.06);
  ctx.quadraticCurveTo(0.52, -0.34 - mood.brow * 0.04, 0.76, -0.2);
  ctx.stroke();
  // eye (profile: lash line + iris sliver)
  const open = o.mood === 'sleep' ? 0 : mood.eye;
  if (open < 0.1) {
    ctx.strokeStyle = '#2a1b14';
    ctx.lineWidth = 0.06;
    ctx.beginPath();
    ctx.moveTo(0.4, -0.04);
    ctx.quadraticCurveTo(0.56, 0.02, 0.72, -0.04);
    ctx.stroke();
  } else {
    const eh = 0.12 * (0.5 + 0.5 * open);
    fillShape(ctx, [[0.36, -0.04], [0.52, -0.04 - eh], [0.7, -0.03 - eh * 0.6], [0.76, -0.02], [0.66, 0.02 + eh * 0.5], [0.46, 0.03 + eh * 0.5]], '#e9dcc8', true, 0.85);
    ctx.fillStyle = '#4c3e2b';
    ctx.beginPath();
    ctx.arc(0.68, -0.02, eh * 0.72, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#0a0807';
    ctx.beginPath();
    ctx.arc(0.7, -0.02, eh * 0.34, 0, TAU);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,246,228,0.9)';
    ctx.beginPath();
    ctx.arc(0.68 + L * 0.03, -0.06 - eh * 0.2, eh * 0.2, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = '#2a1b14';
    ctx.lineWidth = 0.07;
    ctx.beginPath();
    ctx.moveTo(0.36, -0.04);
    ctx.quadraticCurveTo(0.54, -0.08 - eh, 0.76, -0.04);
    ctx.stroke();
    // lashes
    ctx.lineWidth = 0.032;
    ctx.beginPath();
    ctx.moveTo(0.72, -0.08);
    ctx.lineTo(0.84, -0.13);
    ctx.stroke();
  }
  // nostril
  ctx.fillStyle = 'rgba(46,22,14,0.8)';
  ctx.beginPath();
  ctx.ellipse(0.9, 0.34, 0.06, 0.035, 0.3, 0, TAU);
  ctx.fill();
  // lips
  const m = mood.mouth;
  const lipD = mixHex(skinShade, '#8e4436', 0.65);
  const lipL = mixHex(skinShade, '#c0705a', 0.72);
  fillShape(ctx, [[0.86, 0.52], [1.0, 0.52 + m * -0.02], [0.94, 0.6], [0.86, 0.62]], lipD, true, 0.8);
  fillShape(ctx, [[0.86, 0.62], [0.96, 0.62], [0.94, 0.7 + m * 0.03], [0.84, 0.72 + m * 0.02]], lipL, true, 0.8);
  ctx.strokeStyle = 'rgba(44,20,14,0.88)';
  ctx.lineWidth = 0.045;
  ctx.beginPath();
  ctx.moveTo(0.84, 0.62);
  ctx.quadraticCurveTo(0.95, 0.64 + m * 0.02, 1.0, 0.56 - m * 0.05);
  ctx.stroke();
  // chin highlight + jaw
  softEllipse(ctx, 0.62, 0.88, 0.16, 0.1, skinLit, 0.34, 'screen');
  // stubble
  if ((o.stubble ?? 0) > 0) {
    ctx.save();
    tracePath(ctx, face, true, 0.82);
    ctx.clip();
    ctx.fillStyle = rgba(hair, 0.3 * (o.stubble ?? 0));
    ctx.fillRect(0, 0.42, 1.2, 0.7);
    ctx.restore();
  }
  // ear
  fillShape(ctx, [[-0.02, -0.06], [0.14, -0.12], [0.2, 0.1], [0.12, 0.32], [-0.04, 0.32], [-0.12, 0.1]], gradLin(ctx, 0, 0, 0.2, 0.3, [[0, mixHex(skin, skinShade, 0.55)], [1, mixHex(skin, skinShade, 0.2)]]), true, 0.9);
  ctx.strokeStyle = rgba(skinShade, 0.7);
  ctx.lineWidth = 0.04;
  ctx.beginPath();
  ctx.moveTo(0.04, 0.02);
  ctx.quadraticCurveTo(0.12, 0.06, 0.1, 0.2);
  ctx.stroke();
  // hair front over forehead / temple
  ctx.fillStyle = gradLin(ctx, L * 0.6, -0.8, -L * 0.6, 0.4, [[0, hairLit], [0.4, hair], [1, shade(hair, -0.4)]]);
  fillShape(ctx, [[-0.56, -0.46], [-0.58, -0.84], [-0.32, -1.18], [0.06, -1.28], [0.44, -1.2], [0.66, -0.98], [0.68, -0.74], [0.5, -0.76], [0.32, -0.84], [0.18, -0.68], [0.04, -0.48], [-0.12, -0.2], [-0.28, 0.08], [-0.42, -0.16], [-0.5, -0.36]], gradLin(ctx, -0.5, -1.1, 0.4, -0.2, [[0, shade(hair, -0.3)], [0.45, hair], [0.85, mixHex(hair, hairLit, 0.55)]]), true, 0.88);
  // loose strands
  for (let i = 0; i < 5; i++) {
    const sx = 0.26 + rnd() * 0.34;
    ctx.strokeStyle = rgba(i % 2 ? hairLit : hair, 0.62);
    ctx.lineWidth = 0.032;
    ctx.beginPath();
    ctx.moveTo(sx, -0.62 + rnd() * 0.12);
    ctx.quadraticCurveTo(sx + 0.14, -0.3 + rnd() * 0.1, sx + 0.04 + rnd() * 0.1, 0.04 + rnd() * 0.08);
    ctx.stroke();
  }
  // rim light along profile (lit side)
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  ctx.strokeStyle = rgba(rim, rimA * 0.55);
  ctx.lineWidth = 0.034;
  ctx.lineCap = 'round';
  if (L > 0) {
    ctx.beginPath();
    ctx.moveTo(0.4, -0.88);
    ctx.quadraticCurveTo(0.66, -0.62, 0.72, -0.28);
  } else {
    ctx.beginPath();
    ctx.moveTo(-0.52, -0.32);
    ctx.quadraticCurveTo(-0.56, 0.32, -0.28, 0.72);
  }
  ctx.stroke();
  // hair rim
  ctx.strokeStyle = rgba(rim, rimA * 0.75);
  ctx.lineWidth = 0.055;
  ctx.beginPath();
  if (L > 0) {
    ctx.moveTo(0.1, -1.3);
    ctx.quadraticCurveTo(0.5, -1.2, 0.7, -0.86);
  } else {
    ctx.moveTo(-0.9, 0.1);
    ctx.quadraticCurveTo(-1.02, 0.6, -0.9, 1.0);
  }
  ctx.stroke();
  ctx.restore();
  // droplets
  if ((o.sweat ?? 0) > 0) {
    for (let i = 0; i < 3; i++) {
      softEllipse(ctx, 0.3 + rnd() * 0.4, -0.4 + rnd() * 0.7, 0.04, 0.055, '#fff4e0', 0.55 * (o.sweat ?? 0), 'screen');
    }
  }
  ctx.restore();
}

/* ============================================================================
 * 10. Ending scenes (painted one by one below)
 * ========================================================================== */

/** Shared aft-deck set for Grant's two cards: wet planks, teak gunwale, steel stern rail, cabin edge + lantern. */
function paintAftDeck(ctx: Ctx, o: { dawn: boolean; seed: number; windowFigures?: 'none' | 'kids' }): void {
  const dawn = o.dawn;
  const rnd = makeRng(o.seed + 7);
  const wood = dawn
    ? { base: '#6b4c32', baseAlt: '#87613e', dark: '#1b120c', grain: '#100b07', gap: '#070504', highlight: '#ffe3b4' }
    : { base: '#3e3d3b', baseAlt: '#4e4b47', dark: '#0f1214', grain: '#0a0c0d', gap: '#070909', highlight: '#c7d3d8' };
  paintWoodSurface(ctx, {
    farX0: 390, farX1: 1520, farY: 554, nearX0: -460, nearX1: 2100, nearY: 948,
    cols: 10, rows: 8, seed: o.seed, ...wood,
    rowPower: 1.68, grainAlpha: dawn ? 0.34 : 0.24, tone: dawn ? 0.88 : 0.96,
  });
  // wet sheen: sunrise on the right, cool sea-light on the left
  if (dawn) {
    paintSheen(ctx, { x: 640, y: 540, w: 1040, h: 460, color: '#ffc47c', alpha: 0.46 });
    paintSheen(ctx, { x: 1080, y: 600, w: 620, h: 380, color: '#ffe6be', alpha: 0.32 });
    paintSheen(ctx, { x: 70, y: 660, w: 460, h: 300, color: '#3d5560', alpha: 0.28 });
  } else {
    paintSheen(ctx, { x: 640, y: 540, w: 1040, h: 460, color: '#9fb6c0', alpha: 0.22 });
    paintSheen(ctx, { x: 70, y: 660, w: 460, h: 300, color: '#1b2a33', alpha: 0.36 });
  }
  // cool shadow rolling in from the storm side (left)
  ctx.save();
  ctx.fillStyle = gradLin(ctx, 0, 0, 980, 0, [[0, dawn ? 'rgba(5,10,14,0.74)' : 'rgba(4,8,11,0.72)'], [0.5, 'rgba(5,10,14,0.38)'], [1, 'rgba(5,10,14,0)']]);
  ctx.fillRect(0, 550, 1000, 360);
  ctx.restore();

  // puddles reflecting sky / cabin lamp
  paintPuddle(ctx, { x: 704, y: 758, rx: 98, ry: 25, seed: o.seed + 3, dark: '#171713', sky: dawn ? '#ffd19a' : '#9fb4bd', warm: dawn ? '#ffcf92' : undefined, warmX: 1340, rings: 2, alpha: 0.64, highlight: dawn ? '#ffeacb' : '#c9d6da' });
  paintPuddle(ctx, { x: 1418, y: 848, rx: 112, ry: 26, seed: o.seed + 9, dark: '#111310', sky: dawn ? '#ffcf96' : '#a7bac2', warm: dawn ? '#ffc07a' : undefined, warmX: 1340, rings: 3, alpha: 0.62, highlight: dawn ? '#fff0d2' : '#d2dde0' });
  paintPuddle(ctx, { x: 880, y: 846, rx: 66, ry: 16, seed: o.seed + 14, dark: '#121310', sky: dawn ? '#ffd39e' : '#9fb3bb', warm: dawn ? '#ffcf92' : undefined, warmX: 1340, rings: 1, alpha: 0.52 });

  // ---- gunwale cap + stern rail
  const gwTop = (x: number): number => 538 + x * 0.008;
  const railY = (x: number): number => 500 + x * 0.0115;
  // stanchions
  for (const x of [300, 560, 820, 1080, 1338]) {
    const yT = railY(x), yB = gwTop(x) + 5;
    const g = gradLin(ctx, x - 5, 0, x + 5, 0, [[0, '#1e2425'], [0.42, '#767c79'], [0.66, dawn ? '#f6c98f' : '#b4c2c8'], [1, '#2c3132']]);
    ctx.fillStyle = g;
    roundRect(ctx, x - 4.5, yT, 9, yB - yT, 3);
    ctx.fill();
    ctx.fillStyle = '#242827';
    ctx.beginPath();
    ctx.ellipse(x, yB, 9, 3.6, 0, 0, TAU);
    ctx.fill();
  }
  // mid rail
  ctx.strokeStyle = dawn ? 'rgba(176,142,100,0.95)' : 'rgba(112,126,132,0.95)';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(236, railY(236) + 25);
  ctx.lineTo(1458, railY(1458) + 25);
  ctx.stroke();
  // top rail tube
  ctx.strokeStyle = gradLin(ctx, 0, 490, 0, 522, [[0, dawn ? '#ffe4b8' : '#d6e1e4'], [0.34, dawn ? '#cf9a5e' : '#93a5ac'], [0.68, '#4d483f'], [1, '#1f1d19']]);
  ctx.lineWidth = 10;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(212, railY(212));
  ctx.lineTo(1466, railY(1466));
  ctx.stroke();
  ctx.strokeStyle = dawn ? 'rgba(255,238,204,0.82)' : 'rgba(230,240,242,0.62)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(224, railY(224) - 3.2);
  ctx.lineTo(1460, railY(1460) - 3.2);
  ctx.stroke();

  // teak gunwale cap
  ctx.beginPath();
  ctx.moveTo(110, gwTop(110) - 2);
  ctx.lineTo(1474, gwTop(1474) - 2);
  ctx.lineTo(1474, gwTop(1474) + 21);
  ctx.lineTo(110, gwTop(110) + 22);
  ctx.closePath();
  ctx.fillStyle = gradLin(ctx, 0, 533, 0, 571, [[0, dawn ? '#cf9c62' : '#7c888a'], [0.2, dawn ? '#7c5a39' : '#454d4f'], [0.68, '#2c2117'], [1, '#100d0a']]);
  ctx.fill();
  ctx.strokeStyle = dawn ? 'rgba(255,218,166,0.86)' : 'rgba(198,212,216,0.5)';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(118, gwTop(118) - 1.4);
  ctx.lineTo(1472, gwTop(1472) - 1.4);
  ctx.stroke();
  // grain / seams on the cap
  for (let i = 0; i < 16; i++) {
    const x = 150 + rnd() * 1280;
    const y = gwTop(x);
    ctx.strokeStyle = rgba(dawn ? '#1d150e' : '#0c1011', 0.24 + rnd() * 0.24);
    ctx.lineWidth = 1 + rnd();
    ctx.beginPath();
    ctx.moveTo(x, y + 5 + rnd() * 10);
    ctx.lineTo(x + 24 + rnd() * 60, y + 5 + rnd() * 12);
    ctx.stroke();
  }
  for (const sx of [400, 760, 1120, 1400]) {
    ctx.strokeStyle = 'rgba(0,0,0,0.44)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(sx, gwTop(sx) - 1);
    ctx.lineTo(sx - 2, gwTop(sx) + 21);
    ctx.stroke();
  }
  // stern cleat (brass) on the cap at left-center
  ctx.save();
  const cxp = 360, cyp = gwTop(cxp) - 2;
  ctx.fillStyle = gradLin(ctx, cxp, cyp - 16, cxp, cyp, [[0, dawn ? '#ffe4b0' : '#c8d4d8'], [0.5, '#9c7a48'], [1, '#3b2c1a']]);
  roundRect(ctx, cxp - 26, cyp - 9, 52, 10, 5);
  ctx.fill();
  roundRect(ctx, cxp - 17, cyp - 18, 10, 12, 4);
  ctx.fill();
  roundRect(ctx, cxp + 7, cyp - 18, 10, 12, 4);
  ctx.fill();
  ctx.restore();

  // ---- cabin side on the right edge (wheelhouse corner) + roof + lit window
  ctx.save();
  const wallPath = (): void => {
    ctx.beginPath();
    ctx.moveTo(1470, 442);
    ctx.lineTo(1600, 412);
    ctx.lineTo(1600, 900);
    ctx.lineTo(1436, 900);
    ctx.lineTo(1450, 560);
    ctx.closePath();
  };
  // roof overhang
  ctx.fillStyle = dawn ? '#222d2b' : '#10181a';
  ctx.beginPath();
  ctx.moveTo(1434, 428);
  ctx.lineTo(1600, 396);
  ctx.lineTo(1600, 430);
  ctx.lineTo(1444, 462);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = dawn ? 'rgba(255,214,160,0.9)' : 'rgba(174,192,198,0.55)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(1436, 428);
  ctx.lineTo(1600, 396);
  ctx.stroke();
  // wall
  wallPath();
  ctx.fillStyle = gradLin(ctx, 1440, 0, 1600, 0, dawn
    ? [[0, '#4c5248'], [0.25, '#33403c'], [0.7, '#1c2828'], [1, '#111a1b']]
    : [[0, '#242f32'], [0.35, '#182326'], [1, '#0c1315']]);
  ctx.fill();
  // vertical boards
  for (const sx of [1504, 1544, 1584]) {
    ctx.strokeStyle = 'rgba(0,0,0,0.36)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(sx, 452);
    ctx.lineTo(sx - 5, 900);
    ctx.stroke();
    ctx.strokeStyle = dawn ? 'rgba(255,205,150,0.13)' : 'rgba(170,190,196,0.07)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(sx + 2, 452);
    ctx.lineTo(sx - 3, 900);
    ctx.stroke();
  }
  // warm/cool rim on wall's left edge
  wallPath();
  ctx.fillStyle = gradLin(ctx, 1436, 0, 1510, 0, [[0, dawn ? 'rgba(255,190,126,0.62)' : 'rgba(160,180,188,0.26)'], [1, 'rgba(255,255,255,0)']]);
  ctx.fill();

  // window
  const wx = 1476, wy = 506, ww = 104, wh = 158;
  ctx.fillStyle = dawn ? '#2a2620' : '#141a1b';
  roundRect(ctx, wx - 12, wy - 12, ww + 24, wh + 24, 10);
  ctx.fill();
  ctx.strokeStyle = dawn ? 'rgba(255,214,158,0.55)' : 'rgba(170,190,196,0.3)';
  ctx.lineWidth = 2.4;
  roundRect(ctx, wx - 12, wy - 12, ww + 24, wh + 24, 10);
  ctx.stroke();
  roundRect(ctx, wx, wy, ww, wh, 5);
  ctx.fillStyle = gradRad(ctx, wx + ww * 0.42, wy + wh * 0.36, 6, ww * 1.2, dawn
    ? [[0, '#fff2cf'], [0.35, '#ffd28c'], [0.72, '#d98c46'], [1, '#7a4522']]
    : [[0, '#f4d49a'], [0.4, '#d6a463'], [0.75, '#8c6238'], [1, '#3c2c1c']]);
  ctx.fill();
  ctx.save();
  roundRect(ctx, wx, wy, ww, wh, 5);
  ctx.clip();
  // interior hints: bunk edge, curtain, hanging lamp
  ctx.fillStyle = 'rgba(88,50,22,0.58)';
  ctx.fillRect(wx, wy + wh * 0.7, ww, wh * 0.32);
  fillShape(ctx, [[wx + 2, wy + 2], [wx + 30, wy + 2], [wx + 23, wy + wh * 0.72], [wx + 4, wy + wh * 0.72]], 'rgba(118,70,34,0.62)', true, 0.5);
  glow(ctx, wx + ww * 0.66, wy + wh * 0.3, 38, '#fff3c8', 0.82, 'screen');
  ctx.fillStyle = 'rgba(255,246,214,0.95)';
  ctx.beginPath();
  ctx.arc(wx + ww * 0.66, wy + wh * 0.3, 4.2, 0, TAU);
  ctx.fill();
  // two small sleeping silhouettes inside the warm cabin (Tim & Lex, safe)
  if (o.windowFigures === 'kids') {
    const kid = (kx: number, ky: number, kr: number, longHair: boolean): void => {
      // shoulders / blanket
      fillShape(ctx, [[kx - kr * 1.9, ky + kr * 3.3], [kx - kr * 1.5, ky + kr * 0.9], [kx + kr * 1.5, ky + kr * 0.9], [kx + kr * 1.9, ky + kr * 3.3]], 'rgba(58,34,18,0.94)', true, 0.8);
      // head
      ctx.fillStyle = 'rgba(52,30,16,0.96)';
      ctx.beginPath();
      ctx.ellipse(kx, ky, kr * 0.92, kr, 0, 0, TAU);
      ctx.fill();
      if (longHair) {
        fillShape(ctx, [[kx - kr * 1.15, ky - kr * 0.3], [kx - kr * 1.5, ky + kr * 1.9], [kx - kr * 0.9, ky + kr * 2.4], [kx - kr * 0.55, ky + kr * 0.8]], 'rgba(46,26,14,0.96)', true, 0.85);
      }
      // warm rim from the cabin lamp
      ctx.strokeStyle = 'rgba(255,226,170,0.82)';
      ctx.lineWidth = 2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(kx + kr * 0.12, ky - kr * 0.08, kr * 0.92, -1.0, 0.5);
      ctx.stroke();
    };
    kid(wx + ww * 0.3, wy + wh * 0.56, 11, false);
    kid(wx + ww * 0.74, wy + wh * 0.53, 12, true);
  }
  ctx.restore();
  // mullions
  ctx.fillStyle = dawn ? '#1e1c18' : '#101516';
  ctx.fillRect(wx + ww * 0.52 - 3.5, wy, 7, wh);
  ctx.fillRect(wx, wy + wh * 0.48 - 3, ww, 6);
  // glass sheen
  ctx.strokeStyle = 'rgba(255,242,214,0.38)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(wx + 10, wy + wh * 0.64);
  ctx.lineTo(wx + 38, wy + 12);
  ctx.stroke();
  // spill
  glow(ctx, wx + ww * 0.5, wy + wh * 0.5, 200, '#ffc47e', dawn ? 0.4 : 0.22, 'screen');

  // hanging storm lantern at the cabin corner
  const lx = 1444, ly = 500;
  ctx.strokeStyle = '#1b1d1c';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(1462, 466);
  ctx.lineTo(1470, 464);
  ctx.lineTo(1446, 474);
  ctx.stroke();
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(lx, ly - 26, 8, Math.PI * 0.15, Math.PI * 0.95);
  ctx.stroke();
  // body
  const lg = gradLin(ctx, lx - 16, 0, lx + 16, 0, [[0, '#4a3b25'], [0.4, '#c69a58'], [0.62, '#ffe0a2'], [1, '#6a4d2a']]);
  ctx.fillStyle = lg;
  roundRect(ctx, lx - 13, ly - 18, 26, 34, 7);
  ctx.fill();
  // glass
  ctx.fillStyle = gradRad(ctx, lx, ly, 2, 20, [[0, '#fffbe6'], [0.45, '#ffd98e'], [1, '#e08a36']]);
  roundRect(ctx, lx - 8, ly - 13, 16, 24, 5);
  ctx.fill();
  // top cap + base
  ctx.fillStyle = '#2c2318';
  roundRect(ctx, lx - 11, ly - 24, 22, 8, 3);
  ctx.fill();
  roundRect(ctx, lx - 12, ly + 14, 24, 8, 3);
  ctx.fill();
  glow(ctx, lx, ly, 170, '#ffc478', dawn ? 0.72 : 0.62, 'screen');
  glow(ctx, lx, ly, 60, '#fff0c8', 0.8, 'screen');

  // life ring on the cabin wall
  const rx2 = 1518, ry2 = 748, rr2 = 41;
  ctx.save();
  ctx.translate(rx2, ry2);
  ctx.scale(0.93, 1);
  softEllipse(ctx, 7, 8, rr2 * 1.25, rr2 * 1.25, '#000000', 0.5);
  ctx.lineWidth = 15;
  ctx.strokeStyle = dawn ? '#cf6a30' : '#a9552c';
  ctx.beginPath();
  ctx.arc(0, 0, rr2 - 8, 0, TAU);
  ctx.stroke();
  ctx.strokeStyle = dawn ? '#f0e2c6' : '#c7c9c2';
  for (const a of [0.15, Math.PI / 2 + 0.15, Math.PI + 0.15, Math.PI * 1.5 + 0.15]) {
    ctx.beginPath();
    ctx.arc(0, 0, rr2 - 8, a - 0.2, a + 0.2);
    ctx.stroke();
  }
  // shading + wet highlight
  ctx.strokeStyle = 'rgba(0,0,0,0.38)';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(0, 0, rr2 - 1, -0.3, 1.4);
  ctx.stroke();
  ctx.strokeStyle = dawn ? 'rgba(255,226,176,0.72)' : 'rgba(205,220,225,0.45)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, 0, rr2 - 15, -2.4, -1.15);
  ctx.stroke();
  // rope strap
  ctx.strokeStyle = '#b79767';
  ctx.lineWidth = 3.4;
  ctx.beginPath();
  ctx.moveTo(-10, -rr2 + 2);
  ctx.quadraticCurveTo(0, -rr2 - 14, 12, -rr2 + 2);
  ctx.stroke();
  ctx.restore();

  // rope coil on deck bottom right
  ctx.save();
  const rcx = 1548, rcy = 860;
  for (let i = 0; i < 6; i++) {
    ctx.strokeStyle = i % 2 ? (dawn ? '#b08a58' : '#6f7a7c') : (dawn ? '#6e5636' : '#414b4e');
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.ellipse(rcx + (rnd() - 0.5) * 8, rcy + (rnd() - 0.5) * 5, 46 - i * 2.4, 15 - i * 0.8, 0.06, 0.2 + i * 0.25, Math.PI * 1.7 + i * 0.22);
    ctx.stroke();
  }
  softEllipse(ctx, rcx + 4, rcy + 14, 62, 16, '#000000', 0.45);
  ctx.restore();
  ctx.restore();
}

function paintGrantDawn(ctx: Ctx): void {
  const horizonY = 388;
  const sunX = 1336, sunY = 352;

  // ---- sky
  paintSky(ctx, {
    horizonY, sunX, sunY, sunStrength: 0.94, sunSigma: 0.12,
    stormX: 120, stormY: 46, stormRadius: 0.98, stormStrength: 0.95,
    cloudCover: 0.45, cloudScale: 1.0, shear: 0.14, seed: 11, palette: DAWN_SKY,
  });
  paintSkyDetails(ctx, {
    horizonY, sunX, sunY, sunStrength: 0.94, seed: 11,
    warm: '#ffc47c', cool: '#8fa2b0', storm: '#121b26',
    rays: 8, rayAlpha: 0.8, birds: 2,
  });
  paintCloudBanks(ctx, {
    seed: 11, sunX, sunY, horizonY, storm: '#121b26', cool: '#4c5b6b',
    warm: '#ffc47c', dark: '#0d151f', strength: 1, sunCover: 1,
  });
  paintCloudStreaks(ctx, {
    seed: 11, sunX, sunY, horizonY, warm: '#ffc47c', dark: '#111a24', storm: '#0b1219', cool: '#5a6a7a', strength: 1,
  });

  // ---- sea first, then the receding island + dock sit on the horizon
  paintWater(ctx, {
    horizonY, sunX, sunStrength: 0.94, seed: 41, palette: DAWN_WATER,
    strokes: 540, leftDark: 0.52, rainRings: 16, dim: 0.96,
  });
  paintJungleRidge(ctx, {
    x0: 40, x1: 740, baseY: horizonY + 3, height: 64, seed: 17,
    color: '#2a3a41', colorNear: '#1d2d34', rimColor: '#f4b27a', rimSide: 1, rimAlpha: 0.5,
    texture: 0.8, palms: 4, mistBase: '#f4b680',
  });
  paintJungleRidge(ctx, {
    x0: -70, x1: 590, baseY: horizonY + 5, height: 108, seed: 21,
    color: '#162830', colorNear: '#0d1b21', rimColor: '#eda66e', rimSide: 1, rimAlpha: 0.55,
    texture: 1.25, palms: 9, mistBase: '#f0b27e',
  });
  paintDistantDock(ctx, {
    x0: 150, x1: 540, y: horizonY + 36, seed: 31, color: '#0b1519', lampColor: '#ffc27a',
    posts: 8, height: 12,
  });
  mistBand(ctx, horizonY + 9, 25, '#ffd09a', 0.4, 'screen');
  mistBand(ctx, horizonY - 6, 15, '#dcb08e', 0.24, 'screen');
  // warm horizon glow over the island base
  softEllipse(ctx, sunX - 40, horizonY + 4, 520, 46, '#ffca8c', 0.38, 'screen');
  paintReflection(ctx, { x: sunX, y: horizonY + 4, w: 300, h: 360, color: '#ffcf92', color2: '#ffe8c4', alpha: 0.46, seed: 43, dashes: 74, taper: 0.15 });

  // churned wake trailing back toward the receding dock
  paintWake(ctx, { x0: 1080, y0: 500, x1: 470, y1: 448, w0: 140, w1: 235, seed: 47, color: '#ffe8c6', alpha: 0.62, warm: '#ffd9a4', streaks: 140 });
  // dark hull/wake trough behind the rail
  softEllipse(ctx, 820, 522, 360, 26, '#0a1620', 0.5, 'source-over');

  // ---- deck, rail, cabin
  paintAftDeck(ctx, { dawn: true, seed: 51 });
  paintGrantDawnFigures(ctx, { seed: 61 });

  // ---- atmosphere & finish
  paintSplashes(ctx, { seed: 71, count: 48, y0: 600, y1: 880, x0: 640, x1: 1600, color: '#ffe3bc', alpha: 0.26 });
  paintRain(ctx, {
    seed: 81, strength: 0.24, slant: 0.22, color: '#d9d4c8', brightColor: '#fff0d2',
    backlit: [{ x: 1260, y: 400, r: 330, color: '#ffd79a', intensity: 0.7 }],
  });
  paintVignette(ctx, { strength: 0.52, warm: 0.22, cool: 0.18, centerX: 0.64, centerY: 0.44 });
  paintTextScrim(ctx, { left: 0.62, bottom: 0.48, top: 0.1, stop: 0.48 });
  paintGrain(ctx, 0.12, 1101);
}

/* ============================================================================
 * 9c. Shared hands, props & figure helpers
 * ========================================================================== */

interface HandOpts {
  skin: string;
  skinLit: string;
  skinShade: string;
  /** 0 = relaxed, 1 = gripping a handle/strap. */
  grip?: number;
  light?: 1 | -1;
  seed?: number;
  thumbSide?: 1 | -1;
}
/** Small painterly hand, centred at (x, y), roughly `s` px across. */
function drawHand(ctx: Ctx, x: number, y: number, s: number, rot: number, o: HandOpts): void {
  const rnd = makeRng((o.seed ?? 3) * 91 + 7);
  const grip = o.grip ?? 0;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.scale(s, s);
  // palm / back of hand
  fillShape(ctx, [[-0.42, -0.3], [-0.1, -0.42], [0.32, -0.34], [0.46, -0.06], [0.4, 0.3], [0.06, 0.42], [-0.34, 0.32], [-0.48, 0.04]], gradLin(ctx, -0.4, -0.4, 0.45, 0.4, [[0, o.skinLit], [0.45, o.skin], [1, o.skinShade]]), true, 0.85);
  // fingers (curled when gripping)
  const len = 0.5 + 0.12 * (1 - grip);
  for (let i = 0; i < 4; i++) {
    const fx = -0.3 + i * 0.19;
    const fy = 0.24 + Math.sin(i * 1.1) * 0.04;
    const ang = 0.16 + i * 0.08 + grip * 0.5;
    fillShape(ctx, [
      [fx - 0.085, fy - 0.08], [fx + 0.085, fy - 0.08],
      [fx + 0.09 + Math.sin(ang) * len * 0.55 + 0.06, fy + Math.cos(ang) * len * 0.55],
      [fx + 0.02 + Math.sin(ang) * len * 0.9 + 0.12 * grip, fy + Math.cos(ang) * len * 0.9],
      [fx - 0.07 + Math.sin(ang) * len * 0.55 + 0.06, fy + Math.cos(ang) * len * 0.55],
    ], gradLin(ctx, fx - 0.1, fy, fx + 0.2, fy + len, [[0, o.skin], [0.55, o.skinShade], [1, mixHex(o.skinShade, '#2a160e', 0.45)]]), true, 0.85);
    // knuckle highlight
    softEllipse(ctx, fx + 0.02, fy - 0.02, 0.1, 0.06, o.skinLit, 0.45, 'screen');
  }
  // thumb
  const ts = o.thumbSide ?? 1;
  fillShape(ctx, [[-0.36 * ts, -0.06], [-0.56 * ts, 0.1], [-0.52 * ts, 0.4], [-0.34 * ts, 0.52], [-0.2 * ts, 0.38], [-0.24 * ts, 0.14]], gradLin(ctx, -0.55 * ts, 0, -0.2 * ts, 0.45, [[0, o.skin], [0.6, o.skinShade], [1, mixHex(o.skinShade, '#2a160e', 0.35)]]), true, 0.85);
  // shadow crease
  ctx.strokeStyle = rgba(o.skinShade, 0.6);
  ctx.lineWidth = 0.045;
  ctx.beginPath();
  ctx.moveTo(-0.3, 0.12);
  ctx.quadraticCurveTo(0.02, 0.24, 0.36, 0.12);
  ctx.stroke();
  // warm rim on lit side
  ctx.strokeStyle = 'rgba(255,214,160,0.66)';
  ctx.lineWidth = 0.06;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0.34 * (o.light ?? 1), -0.32);
  ctx.quadraticCurveTo(0.48 * (o.light ?? 1), 0.0, 0.36 * (o.light ?? 1), 0.28);
  ctx.stroke();
  ctx.restore();
  void rnd;
}

/** Tapered painted limb (sleeve / trouser leg) through points, with optional warm rim. */
function strokeLimb(
  ctx: Ctx, pts: Pt[], width: number, fill: string | CanvasGradient,
  rim?: string, rimSide: 1 | -1 = 1, rimAlpha = 0.75,
): void {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  tracePath(ctx, pts, false, 1);
  ctx.strokeStyle = fill;
  ctx.lineWidth = width;
  ctx.stroke();
  if (rim) {
    ctx.globalCompositeOperation = 'screen';
    ctx.globalAlpha = rimAlpha * 0.6;
    ctx.strokeStyle = rim;
    ctx.lineWidth = Math.max(1.2, width * 0.13);
    ctx.beginPath();
    const off = pts.map(([x, y], i) => [x + rimSide * width * (0.3 - i * 0.06), y - width * 0.04] as Pt);
    tracePath(ctx, off, false, 1);
    ctx.stroke();
  }
  ctx.restore();
}

/** Storm lantern (hurricane lamp): brass frame, glowing glass, handle, big warm halo. */
function paintLantern(ctx: Ctx, x: number, y: number, s: number, o?: { glow?: number; seed?: number; handle?: boolean }): void {
  const g = o?.glow ?? 1;
  const rnd = makeRng((o?.seed ?? 3) + 17);
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  // ground pool
  glow(ctx, 0, 12, 150, '#ffc478', 0.62 * g, 'screen');
  // handle
  if (o?.handle !== false) {
    ctx.strokeStyle = '#3a2f20';
    ctx.lineWidth = 4.4;
    ctx.beginPath();
    ctx.arc(0, -38, 19, Math.PI * 1.08, Math.PI * 1.92);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,214,150,0.55)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(0, -38, 19, Math.PI * 1.18, Math.PI * 1.5);
    ctx.stroke();
  }
  // top cap
  fillShape(ctx, [[-17, -28], [17, -28], [12, -38], [-12, -38]], gradLin(ctx, -17, -38, 17, -28, [[0, '#4a3a24'], [0.5, '#b78a4e'], [0.8, '#ffe0a8'], [1, '#6b4c28']]), true, 0.5);
  // chimney
  fillShape(ctx, [[-8, -28], [8, -28], [10, -18], [-10, -18]], '#2c261e', true, 0.4);
  // glass globe
  ctx.fillStyle = gradRad(ctx, 0, 0, 2, 30, [[0, '#fff6d4'], [0.28, '#ffe09a'], [0.62, '#ffb14e'], [1, '#cf6e1e']]);
  ctx.beginPath();
  ctx.ellipse(0, 2, 17.5, 24, 0, 0, TAU);
  ctx.fill();
  // flame
  ctx.fillStyle = 'rgba(255,252,224,0.96)';
  ctx.beginPath();
  ctx.ellipse(0, 2, 4.4, 8, 0, 0, TAU);
  ctx.fill();
  // brass cage
  ctx.strokeStyle = 'rgba(74,56,32,0.9)';
  ctx.lineWidth = 2.8;
  ctx.beginPath();
  ctx.ellipse(0, 2, 17.5, 24, 0, 0, TAU);
  ctx.stroke();
  for (const sx of [-10, 0, 10]) {
    ctx.strokeStyle = 'rgba(60,46,28,0.8)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(sx * 0.9, -18);
    ctx.quadraticCurveTo(sx * 1.25, 2, sx * 0.9, 22);
    ctx.stroke();
  }
  // base
  fillShape(ctx, [[-15, 20], [15, 20], [17, 28], [-17, 28]], gradLin(ctx, -17, 20, 17, 28, [[0, '#47351f'], [0.42, '#c99a58'], [0.66, '#ffe2ac'], [1, '#5a4226']]), true, 0.4);
  // wet glint
  ctx.fillStyle = 'rgba(255,240,204,0.9)';
  ctx.beginPath();
  ctx.ellipse(-9, -4, 2.2, 5.2, 0.1, 0, TAU);
  ctx.fill();
  // halo
  glow(ctx, 0, 0, 155, '#ffb96a', 0.56 * g, 'screen');
  glow(ctx, 0, 0, 66, '#ffe9b8', 0.62 * g, 'screen');
  void rnd;
  ctx.restore();
}

/** Weathered wooden crate / locker with slats, metal corners and wet rim. */
function paintCrate(ctx: Ctx, x: number, y: number, w: number, h: number, o?: {
  tone?: 'warm' | 'grey'; stencil?: string; rim?: string; seed?: number; labels?: boolean;
}): void {
  const warm = (o?.tone ?? 'warm') === 'warm';
  const rnd = makeRng((o?.seed ?? 5) + 3);
  const rim = o?.rim ?? (warm ? '#ffd9a0' : '#c3d2d8');
  ctx.save();
  // shadow beneath
  softEllipse(ctx, x + w * 0.5 + 6, y + h + 2, w * 0.62, 13, '#000000', 0.5);
  // body
  ctx.fillStyle = gradLin(ctx, x, y, x + w * 0.2, y + h, warm
    ? [[0, '#8a6238'], [0.34, '#6b4a2b'], [0.72, '#432d1a'], [1, '#21160e']]
    : [[0, '#5f6462'], [0.4, '#3f4646'], [1, '#1c2122']]);
  roundRect(ctx, x, y, w, h, 4);
  ctx.fill();
  // top face
  fillShape(ctx, [[x + 2, y], [x + w - 2, y], [x + w - 12, y - 14], [x + 16, y - 14]], warm
    ? gradLin(ctx, x, y - 14, x + w, y, [[0, '#c09058'], [0.5, '#a57844'], [1, '#ffd9a0']])
    : gradLin(ctx, x, y - 14, x + w, y, [[0, '#7f8888'], [0.5, '#606a6a'], [1, '#aebcc0']]), true, 0.25);
  // slats
  const slats = Math.max(3, Math.round(h / 26));
  for (let i = 0; i < slats; i++) {
    const sy = y + 6 + (i / slats) * (h - 12);
    ctx.strokeStyle = 'rgba(10,8,6,0.5)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x + 3, sy);
    ctx.lineTo(x + w - 3, sy);
    ctx.stroke();
    ctx.strokeStyle = rgba(rim, 0.16);
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(x + 4, sy + 2.2);
    ctx.lineTo(x + w - 4, sy + 2.2);
    ctx.stroke();
    for (let k = 0; k < 5; k++) {
      const gx = x + 10 + rnd() * (w - 20);
      ctx.strokeStyle = rgba(warm ? '#1c120b' : '#101414', 0.28 + rnd() * 0.25);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(gx, sy + 4);
      ctx.lineTo(gx + 10 + rnd() * 30, sy + 5 + rnd() * 5);
      ctx.stroke();
    }
  }
  // steel corners
  ctx.strokeStyle = warm ? '#8b7a5a' : '#7c8789';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(x + 3, y + 18);
  ctx.lineTo(x + 3, y + 3);
  ctx.lineTo(x + 18, y + 3);
  ctx.moveTo(x + w - 18, y + 3);
  ctx.lineTo(x + w - 3, y + 3);
  ctx.lineTo(x + w - 3, y + 18);
  ctx.stroke();
  // rim light
  ctx.strokeStyle = rgba(rim, 0.66);
  ctx.lineWidth = 2.6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x + w * 0.35, y - 12);
  ctx.lineTo(x + w - 12, y - 12);
  ctx.stroke();
  ctx.strokeStyle = rgba(rim, 0.34);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x + w - 2, y + 4);
  ctx.lineTo(x + w - 2, y + h - 8);
  ctx.stroke();
  // stencil
  if (o?.stencil) {
    ctx.save();
    ctx.globalAlpha = 0.72;
    ctx.fillStyle = warm ? '#e8d3ac' : '#c8d0d0';
    ctx.font = '700 15px "PingFang SC", "Helvetica Neue", sans-serif';
    ctx.fillText(o.stencil, x + 14, y + h - 14);
    ctx.restore();
  }
  ctx.restore();
}

/** Wet footprint on deck: dark pressed sole + glistening rim. */
function paintFootprint(ctx: Ctx, x: number, y: number, len: number, wid: number, angle: number, o: {
  dark?: string; rim?: string; alpha?: number; small?: boolean; seed?: number;
}): void {
  const alpha = o.alpha ?? 0.8;
  const dark = o.dark ?? '#0d0a07';
  const rim = o.rim ?? '#ffd9a2';
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  const hw = wid / 2;
  // forefoot
  fillShape(ctx, [[-len * 0.5, 0], [-len * 0.42, -hw * 0.78], [-len * 0.18, -hw], [len * 0.02, -hw * 0.72], [len * 0.08, -hw * 0.18], [len * 0.08, hw * 0.2], [len * 0.0, hw * 0.8], [-len * 0.2, hw], [-len * 0.43, hw * 0.68]], rgba(dark, alpha), true, 0.85);
  // heel
  fillShape(ctx, [[len * 0.14, -hw * 0.52], [len * 0.34, -hw * 0.62], [len * 0.5, -hw * 0.24], [len * 0.5, hw * 0.24], [len * 0.34, hw * 0.6], [len * 0.13, hw * 0.52], [len * 0.08, 0]], rgba(dark, alpha), true, 0.85);
  // wet rim highlight (light from lower right)
  ctx.strokeStyle = rgba(rim, alpha * 0.62);
  ctx.lineWidth = Math.max(1, len * 0.065);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-len * 0.44, hw * 0.44);
  ctx.quadraticCurveTo(-len * 0.2, hw * 0.96, len * 0.04, hw * 0.66);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(len * 0.18, hw * 0.46);
  ctx.quadraticCurveTo(len * 0.38, hw * 0.56, len * 0.48, hw * 0.16);
  ctx.stroke();
  // tread
  if (!o.small) {
    ctx.strokeStyle = rgba(rim, alpha * 0.2);
    ctx.lineWidth = 1.2;
    for (let i = 0; i < 4; i++) {
      const tx = -len * 0.4 + i * len * 0.11;
      ctx.beginPath();
      ctx.moveTo(tx, -hw * 0.6);
      ctx.lineTo(tx + len * 0.04, hw * 0.6);
      ctx.stroke();
    }
  }
  ctx.restore();
}

/* ============================================================================
 * 9d. Grant pair — figures, props, scenes
 * ========================================================================== */

function paintGrantDawnFigures(ctx: Ctx, o: { seed: number }): void {
  const rnd = makeRng(o.seed + 3);
  // ---- trail of wet footprints: Grant's boots + two children's small shoes
  const prints: Array<{ x: number; y: number; len: number; wid: number; ang: number; small?: boolean; a?: number }> = [
    { x: 530, y: 886, len: 36, wid: 16, ang: -0.26, a: 0.68 },
    { x: 580, y: 874, len: 22, wid: 10, ang: -0.22, small: true, a: 0.62 },
    { x: 632, y: 862, len: 34, wid: 15, ang: -0.18, a: 0.66 },
    { x: 684, y: 850, len: 21, wid: 10, ang: -0.15, small: true, a: 0.6 },
    { x: 734, y: 840, len: 33, wid: 15, ang: -0.12, a: 0.64 },
    { x: 788, y: 830, len: 20, wid: 9.5, ang: -0.1, small: true, a: 0.58 },
    { x: 838, y: 822, len: 32, wid: 14, ang: -0.07, a: 0.62 },
    { x: 890, y: 816, len: 19, wid: 9, ang: -0.05, small: true, a: 0.54 },
    { x: 938, y: 810, len: 30, wid: 13.5, ang: -0.02, a: 0.56 },
  ];
  for (const p of prints) {
    paintFootprint(ctx, p.x, p.y, p.len, p.wid, p.ang, { alpha: p.a ?? 0.62, small: p.small, dark: '#130f0b', rim: '#ffe6bc', seed: p.x });
    softEllipse(ctx, p.x + 5, p.y + 3, p.len * 0.42, 3.6, '#ffdca6', 0.5, 'screen');
  }

  // ---- low stern locker / bench behind the group
  paintCrate(ctx, 996, 754, 336, 122, { tone: 'warm', rim: '#ffe0b0', seed: 5 });
  // thermos on the locker edge
  ctx.save();
  ctx.fillStyle = gradLin(ctx, 1300, 0, 1322, 0, [[0, '#1c3a3a'], [0.45, '#4b7a72'], [0.7, '#e2e9d6'], [1, '#243d3c']]);
  roundRect(ctx, 1305, 724, 18, 44, 5);
  ctx.fill();
  ctx.fillStyle = '#8d6a3e';
  roundRect(ctx, 1307, 714, 14, 12, 3);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,225,180,0.72)';
  ctx.fillRect(1309, 728, 2.6, 32);
  ctx.restore();

  // ---- Grant's legs & boots below the blanket
  const khaki = '#a98a5e', khakiSh = '#54432d', khakiLit = '#e8c78e';
  strokeLimb(ctx, [[1070, 760], [1030, 812], [1000, 862]], 50, gradLin(ctx, 990, 760, 1080, 870, [[0, khakiSh], [0.5, khaki], [1, khakiLit]]), '#ffd9a2', 1, 0.6);
  strokeLimb(ctx, [[1172, 762], [1206, 814], [1236, 860]], 50, gradLin(ctx, 1160, 760, 1248, 870, [[0, khakiSh], [0.45, khaki], [1, khakiLit]]), '#ffd9a2', 1, 0.82);
  // boots
  fillShape(ctx, [[966, 856], [1018, 848], [1024, 878], [958, 886], [950, 872]], gradLin(ctx, 950, 850, 1024, 886, [[0, '#241a12'], [0.5, '#4b3523'], [0.82, '#a67440'], [1, '#f0c080']]), true, 0.7);
  fillShape(ctx, [[1212, 856], [1258, 850], [1274, 880], [1214, 888], [1202, 874]], gradLin(ctx, 1200, 850, 1274, 888, [[0, '#241a12'], [0.48, '#4b3523'], [0.8, '#b07a42'], [1, '#f6c888']]), true, 0.7);
  ctx.strokeStyle = 'rgba(255,226,174,0.6)';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(972, 864);
  ctx.lineTo(1010, 858);
  ctx.moveTo(1220, 864);
  ctx.lineTo(1254, 858);
  ctx.stroke();

  // ---- Grant torso: khaki field shirt under a dark leather vest
  const vest = '#382a1f', vestLit = '#8a5c34', vestSh = '#17100b';
  const torso: Pt[] = [[1052, 640], [1082, 610], [1122, 602], [1166, 610], [1196, 636], [1206, 692], [1200, 752], [1176, 786], [1124, 798], [1068, 790], [1032, 752], [1028, 690], [1038, 656]];
  fillShape(ctx, torso, gradLin(ctx, 1030, 620, 1210, 780, [[0, '#3a332a'], [0.32, khakiSh], [0.64, khaki], [0.88, khakiLit], [1, '#ffe4b8']]), true, 0.82);
  // shirt chest strip / collar
  fillShape(ctx, [[1108, 624], [1124, 610], [1142, 622], [1130, 684], [1114, 698], [1104, 662]], gradLin(ctx, 1104, 612, 1140, 694, [[0, '#6e5c3e'], [0.55, khaki], [1, khakiLit]]), true, 0.75);
  // vest panels
  fillShape(ctx, [[1044, 636], [1082, 612], [1104, 626], [1106, 690], [1090, 744], [1058, 784], [1030, 740], [1028, 682]], gradLin(ctx, 1026, 630, 1108, 780, [[0, vestSh], [0.4, vest], [0.78, '#63452c'], [1, '#b07c48']]), true, 0.82);
  fillShape(ctx, [[1172, 614], [1196, 640], [1206, 694], [1198, 754], [1174, 786], [1146, 772], [1140, 710], [1132, 668], [1138, 632]], gradLin(ctx, 1128, 616, 1208, 786, [[0, vest], [0.5, '#5c4030'], [0.84, vestLit], [1, '#ffd69c']]), true, 0.82);
  inkLine(ctx, [[1046, 640], [1074, 670], [1066, 726], [1056, 780]], 'rgba(16,11,8,0.66)', 2.6);
  inkLine(ctx, [[1172, 620], [1152, 664], [1160, 718], [1150, 784]], 'rgba(16,11,8,0.66)', 2.6);
  // collar wings
  fillShape(ctx, [[1092, 614], [1114, 630], [1098, 646], [1078, 628]], gradLin(ctx, 1078, 614, 1114, 646, [[0, '#3a3024'], [0.62, '#6e5c3e'], [1, '#a5885a']]), true, 0.7);
  fillShape(ctx, [[1138, 614], [1122, 630], [1138, 646], [1156, 630]], gradLin(ctx, 1122, 614, 1156, 646, [[0, '#6e5c3e'], [0.7, khaki], [1, khakiLit]]), true, 0.7);
  // vest pockets / buttons
  ctx.strokeStyle = 'rgba(18,12,9,0.62)';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(1048, 700);
  ctx.lineTo(1080, 706);
  ctx.lineTo(1082, 736);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(1152, 690);
  ctx.lineTo(1184, 684);
  ctx.lineTo(1186, 724);
  ctx.stroke();
  for (const [bx, by] of [[1076, 664], [1074, 690], [1178, 660], [1180, 688]]) {
    ctx.fillStyle = 'rgba(226,196,142,0.82)';
    ctx.beginPath();
    ctx.arc(bx, by, 2.8, 0, TAU);
    ctx.fill();
  }
  // folds on shirt/vest
  for (let i = 0; i < 8; i++) {
    const fx = 1054 + rnd() * 116, fy = 656 + rnd() * 96;
    ctx.strokeStyle = rgba('#1c140e', 0.3 + rnd() * 0.18);
    ctx.lineWidth = 2.2 + rnd() * 2;
    ctx.beginPath();
    ctx.moveTo(fx, fy);
    ctx.quadraticCurveTo(fx + 8, fy + 14, fx + 2 + rnd() * 9, fy + 32);
    ctx.stroke();
  }
  // wet highlights + warm rim on the right
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  ctx.strokeStyle = 'rgba(255,210,152,0.86)';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(1166, 612);
  ctx.quadraticCurveTo(1198, 644, 1206, 700);
  ctx.quadraticCurveTo(1204, 752, 1180, 784);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,230,186,0.5)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(1108, 604);
  ctx.quadraticCurveTo(1144, 594, 1176, 610);
  ctx.stroke();
  ctx.restore();

  // ---- Tim (Grant's left, yellow rain jacket, eyes closed, spoon in hand)
  fillShape(ctx, [[986, 694], [1004, 670], [1044, 660], [1072, 676], [1078, 738], [1024, 752], [982, 736]], gradLin(ctx, 980, 668, 1078, 744, [[0, '#4c3a1e'], [0.4, '#a97e2e'], [0.76, '#e8b44c'], [1, '#ffe098']]), true, 0.85);
  fillShape(ctx, [[1008, 668], [1032, 660], [1046, 684], [1016, 692]], '#8a6428', true, 0.75);
  ctx.strokeStyle = 'rgba(255,236,178,0.8)';
  ctx.lineWidth = 3.6;
  ctx.beginPath();
  ctx.moveTo(1052, 668);
  ctx.quadraticCurveTo(1070, 690, 1074, 724);
  ctx.stroke();
  // spoon (held up at chest, catching dawn)
  ctx.strokeStyle = gradLin(ctx, 1048, 744, 1096, 712, [[0, '#7a705e'], [0.5, '#d8d2be'], [1, '#fff6da']]);
  ctx.lineWidth = 5.6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(1050, 742);
  ctx.lineTo(1092, 714);
  ctx.stroke();
  ctx.fillStyle = gradLin(ctx, 1084, 700, 1112, 724, [[0, '#8b8370'], [0.42, '#f0ead6'], [0.78, '#fffbe8'], [1, '#9a9482']]);
  ctx.beginPath();
  ctx.ellipse(1100, 710, 13, 8.2, -0.55, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,248,220,0.95)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(1100, 710, 12, 7.2, -0.55, Math.PI * 1.05, Math.PI * 1.65);
  ctx.stroke();
  drawHand(ctx, 1044, 748, 25, -0.52, { skin: '#e0a87c', skinLit: '#ffd2a6', skinShade: '#96603f', grip: 0.92, light: 1, seed: 3 });
  // Tim's head (drawn after jacket; face warm-lit from the right)
  drawHead(ctx, {
    x: 1024, y: 644, r: 23, dir: 1, light: 1, tilt: 0.16,
    skin: '#e0a87c', skinLit: '#ffd2a6', skinShade: '#9a6444',
    hair: '#5c4028', hairLit: '#a97640', hairStyle: 'kidShort',
    mood: 'sleep', eyesClosed: true, iris: '#5a4028', seed: 13,
    rim: '#ffdca6', rimAlpha: 0.8, sweat: 0.45,
  });

  // ---- Lex (Grant's right, leaning on his shoulder, long dark hair up in a loose braid)
  fillShape(ctx, [[1180, 682], [1208, 660], [1250, 664], [1272, 692], [1274, 746], [1214, 756], [1178, 736]], gradLin(ctx, 1178, 664, 1274, 748, [[0, '#3a2822'], [0.42, '#774234'], [0.8, '#b25c42'], [1, '#f4a474']]), true, 0.85);
  fillShape(ctx, [[1196, 664], [1224, 654], [1242, 674], [1214, 688]], '#a35a40', true, 0.75);
  // braid falling over her shoulder
  for (let i = 0; i < 5; i++) {
    ctx.fillStyle = i % 2 ? '#2e2019' : '#463026';
    ctx.beginPath();
    ctx.ellipse(1246 - i * 2, 700 + i * 13, 11 - i * 1.1, 8.5 - i * 0.6, 0.3, 0, TAU);
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(255,206,150,0.62)';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(1260, 692);
  ctx.quadraticCurveTo(1272, 716, 1266, 744);
  ctx.stroke();
  drawHead(ctx, {
    x: 1214, y: 630, r: 25, dir: -1, light: 1, tilt: -0.17,
    skin: '#dfa87c', skinLit: '#ffd0a2', skinShade: '#96603f',
    hair: '#33241c', hairLit: '#8a6544', hairStyle: 'kidLong',
    mood: 'sleep', eyesClosed: true, iris: '#5a4028', seed: 15,
    rim: '#ffdca6', rimAlpha: 0.86, sweat: 0.4,
  });

  // ---- the wool blanket: draped over laps & both children, Grant's torso above it
  ctx.save();
  const bl: Pt[] = [
    [984, 756], [1014, 732], [1058, 738], [1104, 752], [1150, 746], [1188, 726], [1240, 714], [1280, 730],
    [1302, 768], [1308, 810], [1298, 846], [1268, 870], [1220, 880], [1152, 872], [1084, 880], [1020, 870],
    [978, 850], [960, 804], [968, 772],
  ];
  fillShape(ctx, bl, gradLin(ctx, 970, 690, 1305, 868, [[0, '#33251c'], [0.28, '#644630'], [0.58, '#a47144'], [0.84, '#d59a5c'], [1, '#ffd49a']]), true, 0.9);
  ctx.save();
  tracePath(ctx, bl, true, 0.9);
  ctx.clip();
  // subtle plaid: thin rust & cream bands
  const bands = [
    { pts: [[982, 792], [1054, 776], [1130, 790], [1210, 772], [1300, 790]], w: 2.6, c: 'rgba(146,66,40,0.26)' },
    { pts: [[972, 836], [1042, 816], [1126, 830], [1212, 810], [1304, 830]], w: 4, c: 'rgba(84,58,40,0.34)' },
    { pts: [[972, 843], [1042, 823], [1126, 837], [1212, 817], [1304, 837]], w: 1.6, c: 'rgba(238,214,170,0.22)' },
    { pts: [[1054, 744], [1046, 790], [1040, 836], [1046, 874]], w: 2.4, c: 'rgba(146,66,40,0.22)' },
    { pts: [[1158, 746], [1150, 792], [1144, 838], [1150, 876]], w: 2.4, c: 'rgba(146,66,40,0.22)' },
    { pts: [[1248, 728], [1252, 780], [1246, 830], [1242, 870]], w: 2.8, c: 'rgba(84,58,40,0.28)' },
  ];
  for (const b of bands) {
    tracePath(ctx, b.pts as Pt[], false, 0.9);
    ctx.strokeStyle = b.c;
    ctx.lineWidth = b.w;
    ctx.lineCap = 'round';
    ctx.stroke();
  }
  // deep folds
  const folds: Array<[Pt[], number]> = [
    [[[1012, 762], [1026, 796], [1014, 836], [1026, 868]], 17],
    [[[1088, 750], [1100, 790], [1088, 838], [1100, 874]], 22],
    [[[1172, 744], [1190, 786], [1178, 830], [1190, 870]], 21],
    [[[1246, 732], [1258, 778], [1246, 824], [1258, 864]], 18],
    [[[1284, 752], [1294, 794], [1282, 838], [1288, 862]], 13],
  ];
  for (const [pts, w] of folds) {
    tracePath(ctx, pts, false, 0.9);
    ctx.strokeStyle = 'rgba(28,18,12,0.5)';
    ctx.lineWidth = w * 0.72;
    ctx.lineCap = 'round';
    ctx.stroke();
    tracePath(ctx, pts.map(([x, y]) => [x + 8, y - 4] as Pt), false, 0.9);
    ctx.strokeStyle = 'rgba(255,212,154,0.2)';
    ctx.lineWidth = w * 0.24;
    ctx.stroke();
  }
  // warm edge light along blanket's right edge
  ctx.strokeStyle = 'rgba(255,224,174,0.88)';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(1242, 716);
  ctx.quadraticCurveTo(1312, 752, 1306, 814);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,228,184,0.46)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(1016, 734);
  ctx.quadraticCurveTo(1060, 734, 1106, 750);
  ctx.stroke();
  // fringe at right hem
  for (let i = 0; i < 12; i++) {
    const fx = 1264 + i * 3.2, fy = 872 - i * 1.0;
    ctx.strokeStyle = 'rgba(255,214,160,0.62)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(fx, fy);
    ctx.lineTo(fx + 6 + rnd() * 5, fy + 10 + rnd() * 5);
    ctx.stroke();
  }
  ctx.restore();
  ctx.restore();

  // ---- Grant's arms around the children's shoulders
  // right arm around Lex (screen right)
  strokeLimb(ctx, [[1180, 648], [1216, 680], [1246, 694]], 37, gradLin(ctx, 1168, 636, 1258, 704, [[0, '#2b231b'], [0.42, '#4c3d28'], [0.82, '#7e6540'], [1, '#d8b078']]), '#ffe2b4', 1, 0.5);
  fillShape(ctx, [[1230, 682], [1262, 688], [1262, 712], [1224, 704]], '#5e4c32', true, 0.7);
  drawHand(ctx, 1264, 706, 31, 0.86, { skin: '#c08660', skinLit: '#f9cc96', skinShade: '#74452c', grip: 0.3, light: 1, seed: 5 });
  // left arm curled around Tim (screen left)
  strokeLimb(ctx, [[1060, 646], [1026, 676], [1010, 694]], 36, gradLin(ctx, 1000, 636, 1070, 704, [[0, '#2b231b'], [0.45, '#4c3d28'], [0.86, '#7e6540'], [1, '#c9a26c']]), '#ffd9a2', 1, 0.32);
  fillShape(ctx, [[998, 680], [1034, 676], [1040, 698], [1004, 706]], '#5e4c32', true, 0.7);
  drawHand(ctx, 1014, 710, 29, 1.18, { skin: '#c08660', skinLit: '#f9cc96', skinShade: '#74452c', grip: 0.3, light: 1, seed: 7 });

  // ---- Grant's head last so hat + shoulders layer correctly
  drawHead(ctx, {
    x: 1116, y: 568, r: 35, dir: -1, light: 1, tilt: 0.07, look: -0.3,
    skin: '#bd8058', skinLit: '#f2c28c', skinShade: '#6a3e28',
    hair: '#463426', hairLit: '#8a6b4c', hairStyle: 'short',
    mood: 'warm', stubble: 0.8, beard: 0.32, age: 0.62, hat: 'wide', hatColor: '#6f5c3e',
    iris: '#6b5a3a', seed: 3, rim: '#ffdca6', rimAlpha: 0.9, sweat: 0.55,
  });

  // contact shadow under the group
  softEllipse(ctx, 1142, 884, 230, 19, '#050403', 0.66, 'source-over');

  // ---- lantern + mug on the deck right of the group
  paintLantern(ctx, 1354, 802, 1.16, { glow: 1, seed: 4 });
  ctx.save();
  ctx.fillStyle = gradLin(ctx, 1398, 0, 1428, 0, [[0, '#2d3c3a'], [0.45, '#8fa39a'], [0.7, '#f2ead6'], [1, '#3a4a46']]);
  roundRect(ctx, 1398, 828, 25, 27, 4);
  ctx.fill();
  ctx.strokeStyle = '#d9d0b8';
  ctx.lineWidth = 3.4;
  ctx.beginPath();
  ctx.arc(1425, 842, 9, -1.1, 1.1);
  ctx.stroke();
  softEllipse(ctx, 1410, 828, 12, 3.4, '#3a2a1a', 0.8, 'source-over');
  ctx.restore();
  // warm amber spill on the group's lit side
  softEllipse(ctx, 1300, 790, 220, 140, '#ffb868', 0.2, 'screen');
  softEllipse(ctx, 1354, 850, 130, 24, '#ffb868', 0.44, 'screen');
}

function drawGrantStanding(ctx: Ctx, x: number, y: number, s: number, o: { lantern?: boolean }): void {
  // x,y = feet centre on deck. s=1 → head r≈32, top of hat ≈ y-436.
  const rnd = makeRng(913);
  const rimW = '#ffd29a';
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  // contact shadow on deck
  softEllipse(ctx, 8, 4, 96, 18, '#030608', 0.74, 'source-over');

  // ---- legs: wide stance, weight on the right leg
  strokeLimb(ctx, [[-26, -178], [-36, -100], [-44, -30]], 54, gradLin(ctx, -64, -180, 6, -24, [[0, '#0d1012'], [0.45, '#2a2d2c'], [0.8, '#5e5a4a'], [1, '#c9b184']]), rimW, 1, 0.4);
  strokeLimb(ctx, [[28, -176], [40, -102], [52, -28]], 56, gradLin(ctx, 4, -180, 74, -22, [[0, '#101315'], [0.42, '#2c2f2e'], [0.78, '#6e6854'], [1, '#f2cf98']]), rimW, 1, 0.72);
  // knee / boot folds
  ctx.strokeStyle = 'rgba(8,10,11,0.66)';
  ctx.lineWidth = 3.4;
  ctx.beginPath();
  ctx.moveTo(-60, -122);
  ctx.quadraticCurveTo(-40, -112, -14, -122);
  ctx.moveTo(4, -126);
  ctx.quadraticCurveTo(28, -116, 56, -124);
  ctx.stroke();
  // boots
  fillShape(ctx, [[-78, -30], [-36, -34], [-18, -2], [-86, 6], [-92, -10]], gradLin(ctx, -90, -32, -18, 4, [[0, '#0e0b09'], [0.46, '#2e2216'], [0.82, '#7e5832'], [1, '#f0c080']]), true, 0.7);
  fillShape(ctx, [[26, -32], [68, -32], [88, 2], [22, 6], [12, -8]], gradLin(ctx, 18, -32, 88, 4, [[0, '#0e0b09'], [0.46, '#2e2216'], [0.82, '#8e6236'], [1, '#ffd49c']]), true, 0.7);
  ctx.strokeStyle = 'rgba(255,226,178,0.72)';
  ctx.lineWidth = 2.8;
  ctx.beginPath();
  ctx.moveTo(32, -26);
  ctx.quadraticCurveTo(58, -24, 78, -4);
  ctx.stroke();

  // ---- torso: khaki field shirt + dark leather vest, shoulders hunched
  fillShape(ctx, [[-62, -300], [-38, -332], [4, -340], [48, -328], [68, -292], [72, -218], [56, -170], [6, -156], [-48, -166], [-70, -212], [-72, -268]], gradLin(ctx, -74, -330, 74, -160, [[0, '#161a1d'], [0.3, '#3b3528'], [0.58, '#6c5c3e'], [0.84, '#b79a66'], [1, '#f4d4a2']]), true, 0.82);
  // vest panels (dark leather)
  fillShape(ctx, [[-68, -298], [-40, -328], [-22, -272], [-28, -200], [-52, -164], [-72, -212], [-74, -266]], gradLin(ctx, -76, -318, -20, -170, [[0, '#0f0c09'], [0.42, '#251b14'], [0.82, '#523620'], [1, '#a06c3c']]), true, 0.82);
  fillShape(ctx, [[34, -330], [62, -304], [74, -256], [68, -196], [40, -160], [24, -196], [22, -268]], gradLin(ctx, 22, -328, 74, -166, [[0, '#2a1e16'], [0.46, '#4a3220'], [0.82, '#7c522c'], [1, '#f0bc80']]), true, 0.82);
  inkLine(ctx, [[-42, -322], [-28, -272], [-34, -206], [-52, -168]], 'rgba(8,6,5,0.72)', 2.8);
  inkLine(ctx, [[34, -324], [26, -270], [32, -208], [42, -164]], 'rgba(8,6,5,0.72)', 2.8);
  // shirt collar: small, muted khaki
  fillShape(ctx, [[-34, -338], [-6, -314], [-26, -292], [-50, -314]], gradLin(ctx, -50, -338, -6, -292, [[0, '#15181a'], [0.6, '#5e5038'], [1, '#a08a60']]), true, 0.7);
  fillShape(ctx, [[-2, -338], [28, -318], [8, -294], [-20, -314]], gradLin(ctx, -20, -338, 28, -294, [[0, '#5e5038'], [0.65, '#a08a60'], [1, '#d8bc88']]), true, 0.7);
  // placket + buttons
  inkLine(ctx, [[-4, -310], [-6, -250], [-8, -184]], 'rgba(30,24,16,0.62)', 2.6);
  for (const by of [-300, -270, -238, -204]) {
    ctx.fillStyle = 'rgba(226,208,170,0.76)';
    ctx.beginPath();
    ctx.arc(-5, by, 2.8, 0, TAU);
    ctx.fill();
  }
  // belt
  fillShape(ctx, [[-60, -178], [6, -168], [60, -178], [60, -162], [6, -152], [-60, -162]], '#1b140e', true, 0.5);
  ctx.fillStyle = '#b99052';
  roundRect(ctx, -10, -174, 20, 16, 3);
  ctx.fill();
  // folds
  for (let i = 0; i < 9; i++) {
    const fx = -54 + rnd() * 110, fy = -260 + rnd() * 76;
    ctx.strokeStyle = rgba('#0d0b08', 0.34 + rnd() * 0.24);
    ctx.lineWidth = 2.4 + rnd() * 2.4;
    ctx.beginPath();
    ctx.moveTo(fx, fy);
    ctx.quadraticCurveTo(fx + 9, fy + 16, fx + 3 + rnd() * 10, fy + 36);
    ctx.stroke();
  }
  // warm lantern bounce on the screen-left of torso; cool sky sheen on the right shoulder
  softEllipse(ctx, -76, -214, 100, 120, '#ffb868', 0.42, 'screen');
  softEllipse(ctx, 62, -296, 54, 44, '#9fb8c4', 0.3, 'screen');

  // ---- neck
  fillShape(ctx, [[-20, -350], [20, -350], [26, -308], [-24, -308]], gradLin(ctx, -20, -350, 26, -308, [[0, '#4a3020'], [0.55, '#8f6244'], [1, '#d8a878']]), true, 0.7);

  // ---- head: 3/4 facing left, weary, watching the dark island; lantern under-lights the face
  drawHead(ctx, {
    x: -4, y: -384, r: 31, dir: -1, light: -1, tilt: 0.05,
    skin: '#84563c', skinLit: '#e2ac76', skinShade: '#382216',
    hair: '#33261c', hairLit: '#6e543c', hairStyle: 'short',
    mood: 'weary', stubble: 0.84, beard: 0.38, age: 0.68, hat: 'wide', hatColor: '#54452f',
    iris: '#6b5a3a', seed: 3, rim: '#ffd49c', rimAlpha: 0.95, sweat: 0.85, shadow: 0.82,
  });

  // ---- right arm bent, holding the lantern out from his side (screen-left)
  strokeLimb(ctx, [[-60, -292], [-90, -240], [-114, -190]], 46, gradLin(ctx, -130, -294, -52, -180, [[0, '#0c0f11'], [0.38, '#2c2a22'], [0.74, '#5e543c'], [1, '#e8c088']]), rimW, 1, 0.7);
  fillShape(ctx, [[-132, -200], [-88, -208], [-84, -182], [-126, -172]], '#6e5a3c', true, 0.7);
  drawHand(ctx, -118, -172, 32, 0.42, { skin: '#8a5a3e', skinLit: '#ffd2a4', skinShade: '#523022', grip: 0.95, light: 1, seed: 9 });
  if (o.lantern !== false) paintLantern(ctx, -140, -114, 1.84, { glow: 1.15, seed: 8 });

  // ---- left arm hanging at his side, hand loose (screen-right)
  strokeLimb(ctx, [[58, -292], [72, -232], [70, -178]], 44, gradLin(ctx, 48, -294, 96, -172, [[0, '#0c0f11'], [0.4, '#2c2a22'], [0.78, '#5e543c'], [1, '#d8b47e']]), rimW, 1, 0.6);
  fillShape(ctx, [[46, -190], [92, -196], [94, -170], [48, -162]], '#6e5a3c', true, 0.7);
  drawHand(ctx, 74, -152, 30, 0.1, { skin: '#9a684a', skinLit: '#e8b47e', skinShade: '#5e3826', grip: 0.35, light: 1, seed: 11 });

  // warm lantern bloom over the hand / coat / deck; cool sky kicker on the right
  softEllipse(ctx, -138, -124, 132, 166, '#ffb45e', 0.34, 'screen');
  softEllipse(ctx, -96, 8, 186, 40, '#ffb868', 0.42, 'screen');
  softEllipse(ctx, -140, 58, 96, 22, '#ffd08c', 0.28, 'screen');
  softEllipse(ctx, 68, -300, 52, 70, '#a9c0cb', 0.2, 'screen');
  ctx.restore();
}

/** Small folding child's seat with a dropped toy — the unfinished thread in Grant:survivor. */
function paintEmptyChildSeat(ctx: Ctx, x: number, y: number, s: number): void {
  // x,y = base centre. s≈1 → seat ~130px wide.
  const rnd = makeRng(77);
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  softEllipse(ctx, 6, 2, 92, 18, '#030608', 0.68, 'source-over');
  // folding wooden frame
  const wood = (a: number, b: number): CanvasGradient => gradLin(ctx, a, 0, b, 0, [[0, '#231a12'], [0.45, '#6b4a2c'], [0.82, '#c08a4e'], [1, '#ffd9a6']]);
  ctx.lineCap = 'round';
  // rear legs / back posts
  ctx.strokeStyle = wood(-70, -40);
  ctx.lineWidth = 9;
  ctx.beginPath();
  ctx.moveTo(-56, 0);
  ctx.lineTo(-48, -88);
  ctx.moveTo(58, 0);
  ctx.lineTo(50, -88);
  ctx.stroke();
  // front legs
  ctx.strokeStyle = wood(-60, -20);
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.moveTo(-62, 0);
  ctx.lineTo(-38, -46);
  ctx.moveTo(64, 0);
  ctx.lineTo(40, -46);
  ctx.stroke();
  // canvas seat (wet, empty, slightly sagging)
  fillShape(ctx, [[-62, -50], [60, -54], [72, -42], [64, -28], [-66, -26], [-72, -38]], gradLin(ctx, -66, -54, 70, -28, [[0, '#2f3f40'], [0.42, '#506664'], [0.78, '#8f9b8c'], [1, '#d9cdaa']]), true, 0.65);
  // canvas back
  fillShape(ctx, [[-56, -92], [56, -94], [64, -52], [-62, -48]], gradLin(ctx, -58, -94, 66, -50, [[0, '#2a3839'], [0.42, '#4c605e'], [0.74, '#8e998a'], [1, '#e4d6b2']]), true, 0.65);
  // wet highlight + seam
  ctx.strokeStyle = 'rgba(255,226,180,0.62)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(56, -88);
  ctx.quadraticCurveTo(64, -68, 68, -42);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(10,14,14,0.5)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-58, -48);
  ctx.quadraticCurveTo(0, -42, 60, -50);
  ctx.stroke();

  // folded damp blanket left on the seat
  fillShape(ctx, [[-56, -56], [-30, -76], [6, -74], [16, -56], [4, -40], [-40, -38]], gradLin(ctx, -56, -74, 18, -40, [[0, '#3a2b21'], [0.5, '#7a5638'], [0.85, '#c08e52'], [1, '#f0c484']]), true, 0.85);
  ctx.strokeStyle = 'rgba(120,60,38,0.55)';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(-44, -62);
  ctx.quadraticCurveTo(-18, -70, 8, -62);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,220,170,0.42)';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(-36, -54);
  ctx.quadraticCurveTo(-12, -60, 8, -54);
  ctx.stroke();

  // toy dinosaur (original little stegosaurus-ish rubber toy) sitting on the seat
  ctx.save();
  ctx.translate(22, -68);
  ctx.rotate(-0.08);
  const toyG = gradLin(ctx, -26, -30, 30, 14, [[0, '#3b5e3e'], [0.42, '#6f9a52'], [0.74, '#b8c65e'], [1, '#ffe08a']]);
  // body
  fillShape(ctx, [[-26, 4], [-20, -14], [2, -20], [22, -14], [32, -2], [26, 10], [4, 14], [-16, 12]], toyG, true, 0.85);
  // neck + head
  fillShape(ctx, [[22, -12], [38, -26], [52, -24], [56, -16], [46, -10], [34, -4], [26, 2]], toyG, true, 0.85);
  // tail
  fillShape(ctx, [[-22, 2], [-42, -2], [-56, -12], [-50, -16], [-36, -10], [-22, -8]], toyG, true, 0.85);
  // plates
  for (let i = 0; i < 5; i++) {
    const px = -22 + i * 9;
    fillShape(ctx, [[px, -16], [px + 4, -28 - (i === 2 ? 5 : 0)], [px + 9, -16]], i % 2 ? '#e8c468' : '#c9a64e', true, 0.7);
  }
  // legs
  fillShape(ctx, [[-14, 8], [-8, 8], [-6, 22], [-14, 22]], '#4f7444', true, 0.6);
  fillShape(ctx, [[10, 8], [16, 8], [18, 22], [10, 22]], '#557c48', true, 0.6);
  // eye + highlight
  ctx.fillStyle = '#1a1610';
  ctx.beginPath();
  ctx.arc(46, -18, 2.2, 0, TAU);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,246,214,0.9)';
  ctx.beginPath();
  ctx.arc(47, -19, 0.9, 0, TAU);
  ctx.fill();
  softEllipse(ctx, 8, -8, 16, 8, '#fff0c0', 0.36, 'screen');
  ctx.restore();

  // small rain boot on its side on the deck
  ctx.save();
  ctx.translate(-78, -4);
  ctx.rotate(-0.35);
  fillShape(ctx, [[-16, -4], [-8, -22], [6, -22], [8, -4], [22, 0], [20, 12], [-16, 12]], gradLin(ctx, -16, -22, 22, 12, [[0, '#8a6a22'], [0.45, '#d9a83c'], [0.84, '#ffd978'], [1, '#fff0b8']]), true, 0.8);
  ctx.strokeStyle = 'rgba(255,238,180,0.7)';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(8, -22);
  ctx.quadraticCurveTo(12, -10, 20, 0);
  ctx.stroke();
  ctx.restore();
  void rnd;
  ctx.restore();
}

function paintGrantSurvivorFigures(ctx: Ctx, o: { seed: number }): void {
  // rain-washed footprints, fading: boots + small shoes
  const prints: Array<{ x: number; y: number; len: number; wid: number; ang: number; small?: boolean; a?: number }> = [
    { x: 546, y: 884, len: 42, wid: 19, ang: -0.24, a: 0.6 },
    { x: 600, y: 870, len: 25, wid: 12, ang: -0.2, small: true, a: 0.46 },
    { x: 652, y: 858, len: 40, wid: 18, ang: -0.17, a: 0.56 },
    { x: 706, y: 846, len: 24, wid: 11.5, ang: -0.14, small: true, a: 0.42 },
    { x: 758, y: 836, len: 38, wid: 17, ang: -0.1, a: 0.52 },
    { x: 812, y: 826, len: 23, wid: 11, ang: -0.07, small: true, a: 0.38 },
    { x: 868, y: 818, len: 35, wid: 16, ang: -0.04, a: 0.44 },
    { x: 920, y: 812, len: 21, wid: 10, ang: -0.02, small: true, a: 0.32 },
  ];
  for (const p of prints) {
    paintFootprint(ctx, p.x, p.y, p.len, p.wid, p.ang, { alpha: p.a ?? 0.45, small: p.small, dark: '#05090b', rim: '#c6d4d9', seed: p.x });
    softEllipse(ctx, p.x + 4, p.y + 3, p.len * 0.44, 3.6, '#bccdd4', 0.2, 'screen');
  }
  // Grant standing at the stern rail, lantern low at his side
  drawGrantStanding(ctx, 1086, 882, 1.06, { lantern: true });
  // warm lantern pool on the wet deck
  softEllipse(ctx, 982, 804, 190, 46, '#ffb868', 0.4, 'screen');
  softEllipse(ctx, 962, 842, 96, 22, '#ffd08c', 0.3, 'screen');
  // empty child's seat + toy + dropped boot, right foreground (cabin light catches it)
  paintEmptyChildSeat(ctx, 1352, 878, 1.08);
  // faint warm spill from the cabin lantern onto the seat & toy
  softEllipse(ctx, 1362, 800, 150, 76, '#ffc07a', 0.28, 'screen');
  softEllipse(ctx, 1368, 838, 74, 34, '#ffd49a', 0.26, 'screen');
}

function paintGrantSurvivor(ctx: Ctx): void {
  const horizonY = 392;
  const sunX = 1300, sunY = 356;

  // ---- heavy grey sky, storm still sitting on the island
  paintSky(ctx, {
    horizonY, sunX, sunY, sunStrength: 0.3, sunSigma: 0.09,
    stormX: 240, stormY: 60, stormRadius: 1.35, stormStrength: 1.0,
    cloudCover: 0.4, cloudScale: 1.05, shear: 0.2, seed: 12, palette: GREY_SKY,
  });
  paintSkyDetails(ctx, {
    horizonY, sunX, sunY, sunStrength: 0.3, seed: 12,
    warm: '#b8c2c6', cool: '#5e6d77', storm: '#0a1118',
    rays: 0, sunDisc: false, birds: 0,
  });
  paintCloudBanks(ctx, {
    seed: 12, sunX, sunY, horizonY, storm: '#0b1219', cool: '#48545f',
    warm: '#aebbc1', dark: '#0d141b', strength: 1.15, sunCover: 0.7,
  });
  paintCloudStreaks(ctx, {
    seed: 12, sunX, sunY, horizonY, warm: '#aebbc1', dark: '#0f161d', storm: '#090f15', cool: '#4d5964', strength: 1.15, slant: -0.12, count: 320,
  });
  // pale cold break at the horizon
  glow(ctx, sunX, horizonY - 8, 280, '#b6c3c9', 0.34, 'screen', 0.32);
  glow(ctx, sunX, horizonY - 6, 90, '#d6dfe2', 0.28, 'screen', 0.4);

  // ---- sea
  paintWater(ctx, {
    horizonY, sunX, sunStrength: 0.36, seed: 42, palette: GREY_WATER,
    strokes: 520, leftDark: 0.66, rainRings: 46, dim: 0.9,
  });
  // rain haze / wind streaks over the sea
  mistBand(ctx, horizonY + 12, 34, '#9fb0b8', 0.4, 'screen');

  // ---- island + receding dock (further away, dimmer, rain-veiled)
  paintJungleRidge(ctx, {
    x0: 20, x1: 700, baseY: horizonY + 3, height: 74, seed: 19,
    color: '#1d2b32', colorNear: '#142128', rimColor: '#afbcc2', rimSide: 1, rimAlpha: 0.22,
    texture: 0.9, palms: 5,
  });
  paintJungleRidge(ctx, {
    x0: -80, x1: 560, baseY: horizonY + 5, height: 118, seed: 23,
    color: '#111e25', colorNear: '#0a151a', rimColor: '#9fb0b8', rimSide: 1, rimAlpha: 0.18,
    texture: 1.3, palms: 10,
  });
  paintDistantDock(ctx, {
    x0: 90, x1: 440, y: horizonY + 40, seed: 33, color: '#081216', lampColor: '#e8b06a',
    posts: 8, height: 11, alpha: 0.92,
  });
  mistBand(ctx, horizonY + 6, 30, '#9fb1ba', 0.46, 'screen');
  mistBand(ctx, horizonY + 56, 48, '#7f929c', 0.34, 'screen');

  // wake trailing back toward the island
  paintWake(ctx, { x0: 1110, y0: 500, x1: 440, y1: 442, w0: 155, w1: 260, seed: 48, color: '#dfe6e6', alpha: 0.54, warm: '#c6d3d8', streaks: 150 });
  softEllipse(ctx, 820, 524, 380, 28, '#060d12', 0.56, 'source-over');
  // rain rings & wind chop near the stern
  for (let i = 0; i < 16; i++) {
    const rx = 520 + makeRng(60 + i)() * 560;
    const ry = 468 + makeRng(70 + i)() * 46;
    ctx.strokeStyle = 'rgba(214,224,226,0.22)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.ellipse(rx, ry, 8 + (i % 4) * 3, 2.6 + (i % 3), 0, 0, TAU);
    ctx.stroke();
  }

  // ---- deck, rail, cabin
  paintAftDeck(ctx, { dawn: false, seed: 52, windowFigures: 'kids' });
  paintGrantSurvivorFigures(ctx, { seed: 62 });

  // ---- rain, mist, grade
  paintMist(ctx, { horizonY, seed: 66, color: '#8fa1aa', alpha: 0.26, bands: 4, warm: '#c6d0d2', warmX: 1150 });
  paintSplashes(ctx, { seed: 72, count: 110, y0: 590, y1: 890, x0: 500, x1: 1600, color: '#d5dfe2', alpha: 0.34 });
  paintRain(ctx, {
    seed: 82, strength: 1.02, slant: 0.24, color: '#c6d2d8', brightColor: '#eaf0f0',
    backlit: [{ x: 1010, y: 740, r: 180, color: '#ffd8a2', intensity: 0.5 }, { x: 1370, y: 620, r: 240, color: '#ffcf94', intensity: 0.35 }, { x: 1300, y: 400, r: 300, color: '#d5dfe2', intensity: 0.4 }],
  });
  paintVignette(ctx, { strength: 0.6, warm: 0.06, cool: 0.26, centerX: 0.62, centerY: 0.44 });
  paintTextScrim(ctx, { left: 0.64, bottom: 0.54, top: 0.12, stop: 0.48 });
  paintGrain(ctx, 0.15, 1102);
}

/* ============================================================================
 * 9e. Dock / boat / gangway / aid station / distant silhouettes
 * ========================================================================== */

/** Wooden piling with wet bands, rope wraps and a soft water reflection. */
function paintPiling(ctx: Ctx, x: number, topY: number, botY: number, w: number, o?: {
  light?: string; mid?: string; dark?: string; rim?: string; rope?: boolean; cap?: boolean; seed?: number; reflect?: boolean;
}): void {
  const light = o?.light ?? '#8a7458', mid = o?.mid ?? '#4a3d2e', dark = o?.dark ?? '#17120e';
  const rim = o?.rim ?? '#ffd9a2';
  const rnd = makeRng((o?.seed ?? 5) + 11);
  ctx.save();
  // reflection in water
  if (o?.reflect !== false) {
    paintReflection(ctx, { x, y: botY - 4, w: w * 1.6, h: 44 + w * 1.8, color: dark, alpha: 0.34, seed: (o?.seed ?? 5) + 3, dashes: 18, comp: 'source-over' });
  }
  // body
  const g = gradLin(ctx, x - w / 2, 0, x + w / 2, 0, [[0, dark], [0.32, mid], [0.62, light], [0.86, mid], [1, dark]]);
  roundRect(ctx, x - w / 2, topY, w, botY - topY, Math.min(6, w * 0.22));
  ctx.fillStyle = g;
  ctx.fill();
  // grain
  for (let i = 0; i < 10; i++) {
    const gx = x - w * 0.36 + rnd() * w * 0.72;
    ctx.strokeStyle = rgba('#0c0907', 0.24 + rnd() * 0.26);
    ctx.lineWidth = 1 + rnd() * 1.6;
    ctx.beginPath();
    ctx.moveTo(gx, topY + 4 + rnd() * 20);
    ctx.quadraticCurveTo(gx + (rnd() - 0.5) * 5, (topY + botY) / 2, gx + (rnd() - 0.5) * 4, botY - 10);
    ctx.stroke();
  }
  // wet dark band near waterline + moss
  const wetY = botY - 26;
  ctx.fillStyle = gradLin(ctx, 0, wetY, 0, botY, [[0, 'rgba(6,12,14,0)'], [0.6, 'rgba(6,14,16,0.66)'], [1, 'rgba(6,14,16,0.86)']]);
  ctx.fillRect(x - w / 2, wetY, w, 26);
  ctx.fillStyle = 'rgba(62,84,52,0.4)';
  ctx.fillRect(x - w / 2, botY - 14, w, 14);
  // rope wraps
  if (o?.rope !== false) {
    for (let i = 0; i < 4; i++) {
      const ry = topY + 34 + i * 8;
      ctx.strokeStyle = i % 2 ? '#b99764' : '#6f5a3a';
      ctx.lineWidth = 4.6;
      ctx.beginPath();
      ctx.moveTo(x - w / 2 - 2, ry);
      ctx.quadraticCurveTo(x, ry + 5, x + w / 2 + 2, ry - 2);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,226,176,0.35)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(x - w / 2, ry - 1.5);
      ctx.quadraticCurveTo(x, ry + 2.5, x + w / 2, ry - 4);
      ctx.stroke();
    }
  }
  // warm rim
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  ctx.strokeStyle = rgba(rim, 0.64);
  ctx.lineWidth = Math.max(2, w * 0.12);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x + w * 0.32, topY + 2);
  ctx.lineTo(x + w * 0.32, botY - 22);
  ctx.stroke();
  ctx.restore();
  // cap
  if (o?.cap !== false) {
    ctx.fillStyle = gradLin(ctx, x - w * 0.6, 0, x + w * 0.6, 0, [[0, dark], [0.5, mid], [0.78, light], [1, dark]]);
    roundRect(ctx, x - w * 0.62, topY - 7, w * 1.24, 10, 4);
    ctx.fill();
    ctx.strokeStyle = rgba(rim, 0.72);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x - w * 0.48, topY - 7);
    ctx.lineTo(x + w * 0.52, topY - 7);
    ctx.stroke();
  }
  ctx.restore();
}

/** Heavy gangway / boarding ramp between dock and boat. */
function paintGangway(ctx: Ctx, x0: number, y0: number, x1: number, y1: number, w: number, o?: {
  warm?: boolean; rim?: string; seed?: number; rails?: boolean;
}): void {
  const warm = o?.warm ?? true;
  const rim = o?.rim ?? (warm ? '#ffd9a2' : '#c3d2d8');
  const rnd = makeRng((o?.seed ?? 3) + 7);
  const dx = x1 - x0, dy = y1 - y0;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len, ny = dx / len;
  const hw0 = w / 2, hw1 = w * 0.42;
  const A: Pt = [x0 - nx * hw0, y0 - ny * hw0], B: Pt = [x0 + nx * hw0, y0 + ny * hw0];
  const C: Pt = [x1 + nx * hw1, y1 + ny * hw1], D: Pt = [x1 - nx * hw1, y1 - ny * hw1];
  ctx.save();
  // shadow under ramp
  softEllipse(ctx, (x0 + x1) / 2 + 10, (y0 + y1) / 2 + 26, len * 0.52, 18, '#020608', 0.62, 'source-over');
  // ramp body
  fillShape(ctx, [A, B, C, D], gradLin(ctx, x0, y0, x1, y1, warm
    ? [[0, '#2c241b'], [0.4, '#6b5336'], [0.75, '#a17a4a'], [1, '#e2b87c']]
    : [[0, '#1b2224'], [0.45, '#3c4648'], [0.8, '#6b787a'], [1, '#b6c4c8']]), true, 0.2);
  // cross cleats
  const n = 9;
  for (let i = 1; i < n; i++) {
    const t = i / n;
    const cx = lerp(x0, x1, t), cy = lerp(y0, y1, t);
    const hw = lerp(hw0, hw1, t);
    ctx.strokeStyle = 'rgba(8,6,5,0.68)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(cx - nx * hw, cy - ny * hw);
    ctx.lineTo(cx + nx * hw, cy + ny * hw);
    ctx.stroke();
    ctx.strokeStyle = rgba(rim, 0.34);
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(cx - nx * hw + 1.5, cy - ny * hw + 2);
    ctx.lineTo(cx + nx * hw + 1.5, cy + ny * hw + 2);
    ctx.stroke();
  }
  // side stringers
  for (const side of [-1, 1]) {
    const p0: Pt = [x0 + nx * side * hw0, y0 + ny * side * hw0];
    const p1: Pt = [x1 + nx * side * hw1, y1 + ny * side * hw1];
    ctx.strokeStyle = warm ? '#c99a5c' : '#a9b8bc';
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(p0[0], p0[1]);
    ctx.lineTo(p1[0], p1[1]);
    ctx.stroke();
    ctx.strokeStyle = rgba(rim, 0.9);
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(p0[0], p0[1] - 2);
    ctx.lineTo(p1[0], p1[1] - 2);
    ctx.stroke();
    // handrail
    if (o?.rails !== false) {
      ctx.strokeStyle = warm ? 'rgba(196,166,116,0.95)' : 'rgba(168,184,190,0.95)';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(p0[0] + side * 3, p0[1] - 52);
      ctx.lineTo(p1[0] + side * 2, p1[1] - 42);
      ctx.stroke();
      ctx.strokeStyle = rgba(rim, 0.8);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(p0[0] + side * 3, p0[1] - 54);
      ctx.lineTo(p1[0] + side * 2, p1[1] - 44);
      ctx.stroke();
      for (let k = 0; k <= 3; k++) {
        const t = k / 3;
        const px = lerp(p0[0], p1[0], t) + side * 2, py = lerp(p0[1], p1[1], t);
        ctx.strokeStyle = warm ? '#8a7450' : '#5e6c70';
        ctx.lineWidth = 4.4;
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(px, py - lerp(52, 42, t));
        ctx.stroke();
      }
    }
  }
  // wet glints
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  for (let i = 0; i < 10; i++) {
    const t = 0.1 + rnd() * 0.8;
    const cx = lerp(x0, x1, t) + (rnd() - 0.5) * w * 0.5;
    const cy = lerp(y0, y1, t) + (rnd() - 0.5) * 5;
    ctx.fillStyle = rgba(rim, 0.18 + rnd() * 0.24);
    ctx.beginPath();
    ctx.ellipse(cx, cy, 8 + rnd() * 16, 1.8 + rnd() * 1.8, Math.atan2(dy, dx), 0, TAU);
    ctx.fill();
  }
  ctx.restore();
  ctx.restore();
}

/** Side view of the evacuation boat (bow left, stern right) with lit cabin, mast and deck silhouettes. */
function paintBoatSide(ctx: Ctx, o: {
  x: number; y: number; s: number; warm: boolean; seed: number;
  wake?: boolean; figures?: 'boarding' | 'safe' | 'none'; rim?: string; lamps?: number;
}): void {
  const warm = o.warm;
  const rimCol = o.rim ?? (warm ? '#ffd49a' : '#c6d4d9');
  const rnd = makeRng(o.seed + 31);
  ctx.save();
  ctx.translate(o.x, o.y);
  ctx.scale(o.s, o.s);

  // dark reflection / contact shadow under hull
  softEllipse(ctx, 6, 20, 356, 32, '#030b10', 0.66, 'source-over');
  // wake if moving
  if (o.wake) {
    paintWake(ctx, { x0: 300, y0: 14, x1: 760, y1: 44, w0: 52, w1: 150, seed: o.seed + 5, color: warm ? '#ffe8c6' : '#dfe6e6', alpha: 0.58, warm: warm ? '#ffd9a4' : '#c6d3d8', streaks: 90 });
    // bow wave
    paintWake(ctx, { x0: -318, y0: 6, x1: -430, y1: 24, w0: 26, w1: 60, seed: o.seed + 9, color: warm ? '#fff0d4' : '#e8eeee', alpha: 0.62, warm: warm ? '#ffd9a4' : '#d5dfe2', streaks: 40 });
  }
  // ---- hull
  const hull: Pt[] = [[-332, -86], [-250, -76], [-130, -68], [20, -64], [180, -60], [336, -56], [342, 2], [302, 16], [182, 24], [20, 28], [-140, 30], [-268, 22], [-322, 4], [-340, -46]];
  fillShape(ctx, hull, gradLin(ctx, -330, -70, 330, 0, warm
    ? [[0, '#3a4038'], [0.18, '#7d7054'], [0.46, '#c9b184'], [0.74, '#f0d5a2'], [1, '#ffe6b8']]
    : [[0, '#1c2a2e'], [0.3, '#3c4a4c'], [0.62, '#6b7878'], [0.86, '#9aa8a8'], [1, '#c6d2d2']]), true, 0.45);
  // lower navy band + boot stripe
  fillShape(ctx, [[-330, -18], [-140, -12], [20, -8], [182, -12], [340, -18], [340, 4], [300, 16], [180, 24], [20, 28], [-140, 30], [-268, 22], [-324, 4]], gradLin(ctx, 0, -20, 0, 30, [[0, warm ? '#1a3038' : '#101b20'], [0.5, warm ? '#0e1e26' : '#0a1216'], [1, '#070e12']]), true, 0.45);
  // teal sheer stripe
  fillShape(ctx, [[-332, -48], [-130, -36], [20, -32], [182, -34], [336, -42], [338, -32], [182, -24], [20, -22], [-130, -26], [-332, -38]], warm ? '#2f5e60' : '#2c4a52', true, 0.35);
  // boot stripe at waterline
  ctx.strokeStyle = warm ? 'rgba(168,76,44,0.9)' : 'rgba(120,64,52,0.8)';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(-310, -8);
  ctx.quadraticCurveTo(0, 2, 334, -10);
  ctx.stroke();
  // hull shading + wet highlights
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  ctx.strokeStyle = rgba(rimCol, 0.82);
  ctx.lineWidth = 4.4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-330, -84);
  ctx.quadraticCurveTo(-180, -68, 20, -63);
  ctx.quadraticCurveTo(200, -58, 336, -54);
  ctx.stroke();
  for (let i = 0; i < 9; i++) {
    const hx = -260 + rnd() * 540;
    const hy = -54 + rnd() * 40;
    ctx.strokeStyle = rgba(rimCol, 0.16 + rnd() * 0.22);
    ctx.lineWidth = 1.6 + rnd() * 2;
    ctx.beginPath();
    ctx.moveTo(hx, hy);
    ctx.lineTo(hx + 26 + rnd() * 44, hy + 4 + rnd() * 6);
    ctx.stroke();
  }
  // bow wave foam
  for (let i = 0; i < 12; i++) {
    softEllipse(ctx, -336 + rnd() * 60, 2 + rnd() * 14, 18 + rnd() * 26, 5 + rnd() * 6, warm ? '#fff2d8' : '#e6eded', 0.34 + rnd() * 0.26, 'screen');
  }
  ctx.restore();

  // ---- bow rail
  ctx.strokeStyle = warm ? '#e2c08a' : '#b8c6ca';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-318, -120);
  ctx.quadraticCurveTo(-250, -132, -170, -128);
  ctx.lineTo(-80, -122);
  ctx.stroke();
  for (let i = 0; i < 5; i++) {
    const bx = -312 + i * 50;
    ctx.strokeStyle = warm ? '#9a7c50' : '#6e7c80';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(bx, -86 - i * 5);
    ctx.lineTo(bx, -122 + i * 2);
    ctx.stroke();
  }
  // foredeck cleat + coiled rope
  fillShape(ctx, [[-176, -78], [-150, -82], [-142, -72], [-170, -68]], '#3a3328', true, 0.6);
  for (let i = 0; i < 4; i++) {
    ctx.strokeStyle = i % 2 ? '#c9a874' : '#8a6e48';
    ctx.lineWidth = 4.4;
    ctx.beginPath();
    ctx.ellipse(-166, -74, 16 - i * 1.6, 5.5 - i * 0.7, 0.05, 0.3, Math.PI * 1.7);
    ctx.stroke();
  }

  // ---- cabin
  const cabin: Pt[] = [[-84, -58], [-84, -138], [-52, -166], [84, -170], [190, -162], [226, -140], [232, -58]];
  fillShape(ctx, cabin, gradLin(ctx, -90, -170, 236, -58, warm
    ? [[0, '#3a4642'], [0.24, '#6e6c58'], [0.52, '#c9b58a'], [0.8, '#f2d8a8'], [1, '#ffe8c0']]
    : [[0, '#1e2a2c'], [0.32, '#3c4a4c'], [0.64, '#667476'], [0.88, '#96a4a6'], [1, '#c2ced0']]), true, 0.5);
  // cabin roof overhang
  fillShape(ctx, [[-94, -140], [-58, -172], [86, -178], [196, -168], [236, -144], [232, -132], [190, -154], [84, -164], [-52, -158], [-84, -132]], warm ? '#2a3432' : '#182224', true, 0.45);
  ctx.strokeStyle = rgba(rimCol, 0.86);
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-56, -172);
  ctx.lineTo(86, -178);
  ctx.quadraticCurveTo(196, -170, 234, -146);
  ctx.stroke();
  // cabin side windows (warm glow)
  const winAt = (wx: number, wy: number, ww: number, wh: number, bright: number): void => {
    ctx.fillStyle = warm ? '#221f1a' : '#101618';
    roundRect(ctx, wx - 6, wy - 6, ww + 12, wh + 12, 7);
    ctx.fill();
    roundRect(ctx, wx, wy, ww, wh, 4);
    ctx.fillStyle = gradRad(ctx, wx + ww * 0.4, wy + wh * 0.4, 2, ww * 1.1, warm
      ? [[0, '#fff4d2'], [0.35, '#ffd88e'], [0.74, '#d98c3e'], [1, '#7a431e']]
      : [[0, '#f2d9a4'], [0.4, '#cf9c5c'], [0.78, '#875c34'], [1, '#3a2a1a']]);
    ctx.fill();
    // interior hints
    ctx.save();
    roundRect(ctx, wx, wy, ww, wh, 4);
    ctx.clip();
    ctx.fillStyle = 'rgba(64,38,20,0.66)';
    ctx.fillRect(wx, wy + wh * 0.66, ww, wh * 0.4);
    if (bright > 0.5) {
      // seated silhouette(s) inside
      ctx.fillStyle = 'rgba(48,28,14,0.9)';
      ctx.beginPath();
      ctx.arc(wx + ww * (0.32 + rnd() * 0.1), wy + wh * 0.5, wh * 0.15, 0, TAU);
      ctx.fill();
      fillShape(ctx, [[wx + ww * 0.12, wy + wh], [wx + ww * 0.18, wy + wh * 0.62], [wx + ww * 0.48, wy + wh * 0.62], [wx + ww * 0.54, wy + wh]], 'rgba(44,26,14,0.92)', true, 0.7);
      if (wind) {
        ctx.beginPath();
        ctx.arc(wx + ww * 0.7, wy + wh * 0.54, wh * 0.14, 0, TAU);
        ctx.fill();
        fillShape(ctx, [[wx + ww * 0.52, wy + wh], [wx + ww * 0.58, wy + wh * 0.66], [wx + ww * 0.84, wy + wh * 0.66], [wx + ww * 0.9, wy + wh]], 'rgba(44,26,14,0.92)', true, 0.7);
      }
    }
    ctx.fillStyle = 'rgba(255,240,206,0.3)';
    ctx.beginPath();
    ctx.moveTo(wx + 8, wy + wh);
    ctx.lineTo(wx + ww * 0.55, wy);
    ctx.lineTo(wx + ww * 0.72, wy);
    ctx.lineTo(wx + 20, wy + wh);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    glow(ctx, wx + ww * 0.5, wy + wh * 0.5, 70, '#ffc478', warm ? 0.44 : 0.3, 'screen');
  };
  const wind = true;
  winAt(-56, -128, 42, 38, 0);
  winAt(2, -130, 54, 42, 1);
  winAt(80, -132, 48, 44, 1);
  winAt(156, -134, 40, 46, 1);
  // mullions
  ctx.fillStyle = warm ? '#221f1a' : '#101618';
  ctx.fillRect(26, -130, 5, 42);
  ctx.fillRect(104, -132, 5, 44);
  // cabin door
  ctx.fillStyle = warm ? '#2c2620' : '#121a1c';
  roundRect(ctx, 212, -140, 30, 82, 4);
  ctx.fill();
  ctx.fillStyle = gradLin(ctx, 216, -136, 238, -64, warm ? [[0, '#ffd694'], [1, '#b06c2e']] : [[0, '#d4a468'], [1, '#6a4a28']]);
  roundRect(ctx, 217, -133, 20, 44, 3);
  ctx.fill();
  glow(ctx, 227, -110, 46, '#ffc478', 0.44, 'screen');
  // roof gear: radar arch, mast, antennas, spotlight
  ctx.strokeStyle = warm ? '#d8b684' : '#aab8bc';
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(20, -178);
  ctx.quadraticCurveTo(24, -236, 44, -258);
  ctx.lineTo(70, -258);
  ctx.quadraticCurveTo(88, -236, 92, -178);
  ctx.stroke();
  // radar bar
  ctx.strokeStyle = warm ? '#f0d2a0' : '#c2ced0';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.moveTo(32, -258);
  ctx.lineTo(84, -262);
  ctx.stroke();
  // mast + antenna
  ctx.strokeStyle = warm ? '#b89a6a' : '#8a989c';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(58, -260);
  ctx.lineTo(64, -318);
  ctx.stroke();
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(64, -316);
  ctx.lineTo(92, -344);
  ctx.stroke();
  // mast light
  ctx.fillStyle = '#fff3d2';
  ctx.beginPath();
  ctx.arc(64, -320, 3.6, 0, TAU);
  ctx.fill();
  glow(ctx, 64, -320, 34, warm ? '#ffd08c' : '#c8d6da', 0.62, 'screen');
  // stern lamp on pole
  ctx.strokeStyle = warm ? '#9a8058' : '#6e7c80';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(292, -58);
  ctx.lineTo(292, -142);
  ctx.lineTo(306, -146);
  ctx.stroke();
  ctx.fillStyle = '#fff3d2';
  ctx.beginPath();
  ctx.arc(308, -144, 5, 0, TAU);
  ctx.fill();
  glow(ctx, 308, -144, 76, warm ? '#ffc478' : '#f0c888', 0.78, 'screen');
  glow(ctx, 308, -144, 26, '#fff3d0', 0.92, 'screen');

  // fenders hanging over the side
  for (const [fx, fy] of [[-150, -18], [36, -16], [150, -16]] as Array<[number, number]>) {
    ctx.strokeStyle = '#b9a37a';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(fx, fy - 54);
    ctx.lineTo(fx, fy - 18);
    ctx.stroke();
    fillShape(ctx, [[fx - 10, fy - 20], [fx + 10, fy - 20], [fx + 13, fy + 2], [fx + 8, fy + 14], [fx - 8, fy + 14], [fx - 13, fy + 2]], warm
      ? gradLin(ctx, fx - 12, fy - 20, fx + 12, fy + 12, [[0, '#7a4a28'], [0.42, '#e8a45e'], [0.8, '#ffe0aa'], [1, '#b97a42']])
      : gradLin(ctx, fx - 12, fy - 20, fx + 12, fy + 12, [[0, '#3c4648'], [0.42, '#8e9a9a'], [0.8, '#d2dada'], [1, '#677274']]), true, 0.8);
  }
  // life ring on cabin side
  ctx.save();
  ctx.translate(196, -96);
  ctx.scale(0.86, 1);
  ctx.lineWidth = 9;
  ctx.strokeStyle = warm ? '#cf6a30' : '#a9552c';
  ctx.beginPath();
  ctx.arc(0, 0, 20, 0, TAU);
  ctx.stroke();
  ctx.strokeStyle = warm ? '#f0e2c6' : '#c7c9c2';
  for (const a of [0.2, Math.PI / 2 + 0.2, Math.PI + 0.2, Math.PI * 1.5 + 0.2]) {
    ctx.beginPath();
    ctx.arc(0, 0, 20, a - 0.24, a + 0.24);
    ctx.stroke();
  }
  ctx.restore();

  // glow spill around cabin & on water
  glow(ctx, 60, -100, 240, '#ffc478', warm ? 0.32 : 0.22, 'screen');
  paintReflection(ctx, { x: 120, y: 10, w: 170, h: 110, color: warm ? '#ffc478' : '#e8bc80', color2: '#fff0cc', alpha: 0.42, seed: o.seed + 13, dashes: 34 });
  paintReflection(ctx, { x: 308, y: 10, w: 56, h: 86, color: warm ? '#ffd08c' : '#f0c888', alpha: 0.5, seed: o.seed + 17, dashes: 26 });

  // ---- deck silhouettes (Grant + kids / Sattler / Muldoon), backlit
  const figure = (fx: number, kind: 'grant' | 'sattler' | 'muldoon' | 'kid', fs: number): void => {
    ctx.save();
    ctx.translate(fx, -62);
    ctx.scale(fs, fs);
    const dark = warm ? '#1a1a17' : '#0d1416';
    if (kind === 'grant') {
      // legs
      fillShape(ctx, [[-12, 0], [-8, -70], [-2, -72], [2, -4], [10, 0]], dark, true, 0.6);
      fillShape(ctx, [[4, 0], [2, -70], [9, -72], [15, -4], [22, 0]], dark, true, 0.6);
      // torso
      fillShape(ctx, [[-22, -74], [-16, -116], [2, -124], [20, -114], [24, -74], [8, -66], [-12, -66]], dark, true, 0.7);
      // arm around kids
      fillShape(ctx, [[14, -112], [44, -92], [46, -80], [38, -78], [10, -96]], dark, true, 0.7);
      // head + wide hat
      ctx.fillStyle = dark;
      ctx.beginPath();
      ctx.arc(0, -138, 12, 0, TAU);
      ctx.fill();
      fillShape(ctx, [[-30, -148], [-12, -158], [14, -158], [32, -146], [26, -139], [0, -145], [-24, -140]], dark, true, 0.7);
      fillShape(ctx, [[-12, -156], [-8, -170], [8, -172], [14, -158]], dark, true, 0.6);
      // rim
      ctx.strokeStyle = rgba(rimCol, 0.8);
      ctx.lineWidth = 2.6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(16, -158);
      ctx.quadraticCurveTo(32, -148, 30, -140);
      ctx.moveTo(22, -114);
      ctx.quadraticCurveTo(26, -94, 22, -74);
      ctx.stroke();
    } else if (kind === 'sattler') {
      fillShape(ctx, [[-12, 0], [-7, -68], [2, -70], [4, -4], [12, 0]], dark, true, 0.6);
      fillShape(ctx, [[4, 0], [3, -68], [10, -70], [16, -4], [22, 0]], dark, true, 0.6);
      fillShape(ctx, [[-18, -72], [-13, -114], [2, -122], [18, -113], [21, -72], [6, -64], [-10, -64]], dark, true, 0.7);
      ctx.fillStyle = dark;
      ctx.beginPath();
      ctx.arc(-2, -135, 11.5, 0, TAU);
      ctx.fill();
      // ponytail
      fillShape(ctx, [[-12, -140], [-26, -130], [-30, -106], [-22, -100], [-14, -118]], dark, true, 0.7);
      // med bag at hip
      fillShape(ctx, [[12, -72], [30, -68], [32, -48], [14, -46]], dark, true, 0.6);
      // rim
      ctx.strokeStyle = rgba(rimCol, 0.82);
      ctx.lineWidth = 2.6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(8, -144);
      ctx.quadraticCurveTo(18, -124, 20, -106);
      ctx.moveTo(18, -104);
      ctx.quadraticCurveTo(22, -86, 20, -72);
      ctx.stroke();
    } else if (kind === 'muldoon') {
      fillShape(ctx, [[-16, 0], [-10, -66], [-2, -68], [2, -4], [12, 0]], dark, true, 0.6);
      fillShape(ctx, [[6, 0], [4, -66], [12, -68], [18, -4], [26, 0]], dark, true, 0.6);
      fillShape(ctx, [[-24, -70], [-20, -116], [4, -126], [24, -114], [28, -70], [8, -62], [-14, -62]], dark, true, 0.7);
      ctx.fillStyle = dark;
      ctx.beginPath();
      ctx.arc(0, -136, 12, 0, TAU);
      ctx.fill();
      // boonie
      fillShape(ctx, [[-20, -146], [-10, -158], [12, -158], [22, -146], [16, -138], [0, -142], [-14, -138]], dark, true, 0.7);
      // lowered rifle
      ctx.strokeStyle = dark;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(24, -96);
      ctx.lineTo(44, -34);
      ctx.stroke();
      ctx.strokeStyle = rgba(rimCol, 0.8);
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(26, -98);
      ctx.lineTo(46, -36);
      ctx.stroke();
      // rim
      ctx.strokeStyle = rgba(rimCol, 0.82);
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(14, -156);
      ctx.quadraticCurveTo(26, -140, 24, -118);
      ctx.moveTo(24, -112);
      ctx.quadraticCurveTo(28, -90, 26, -72);
      ctx.stroke();
    } else {
      // child silhouette
      fillShape(ctx, [[-7, 0], [-5, -42], [0, -44], [2, -4], [6, 0]], dark, true, 0.6);
      fillShape(ctx, [[2, 0], [2, -42], [7, -44], [10, -4], [14, 0]], dark, true, 0.6);
      fillShape(ctx, [[-12, -44], [-9, -74], [2, -80], [13, -73], [15, -44], [4, -38], [-6, -38]], dark, true, 0.7);
      ctx.fillStyle = dark;
      ctx.beginPath();
      ctx.arc(0, -90, 9, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = rgba(rimCol, 0.75);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(6, -98);
      ctx.quadraticCurveTo(14, -82, 14, -64);
      ctx.stroke();
    }
    ctx.restore();
  };
  if (o.figures === 'boarding') {
    // Grant + two children near the bow, a crew hand at the rail
    figure(-112, 'grant', 0.72);
    figure(-68, 'kid', 0.6);
    figure(-48, 'kid', 0.56);
    figure(2, 'sattler', 0.66);
  } else if (o.figures === 'safe') {
    figure(-86, 'grant', 0.68);
    figure(-42, 'kid', 0.58);
    figure(-20, 'kid', 0.54);
    figure(26, 'muldoon', 0.68);
    figure(78, 'sattler', 0.66);
  }
  ctx.restore();
}

/** Simple backlit silhouette person on the dock/boat (for background groups). */
function paintSilhouette(ctx: Ctx, x: number, y: number, h: number, kind: 'grant' | 'sattler' | 'muldoon' | 'kid' | 'plain', rim: string, alpha = 0.96): void {
  const s = h / 150;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  ctx.globalAlpha = alpha;
  const dark = '#141715';
  if (kind === 'kid') {
    fillShape(ctx, [[-8, 0], [-6, -44], [0, -46], [2, -4], [7, 0]], dark, true, 0.6);
    fillShape(ctx, [[2, 0], [2, -44], [8, -46], [11, -4], [15, 0]], dark, true, 0.6);
    fillShape(ctx, [[-13, -46], [-10, -78], [2, -84], [14, -77], [16, -46], [4, -40], [-6, -40]], dark, true, 0.7);
    ctx.fillStyle = dark;
    ctx.beginPath();
    ctx.arc(0, -95, 10, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = rgba(rim, 0.8);
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(7, -104);
    ctx.quadraticCurveTo(16, -86, 15, -64);
    ctx.stroke();
    ctx.restore();
    return;
  }
  // legs
  fillShape(ctx, [[-13, 0], [-9, -64], [-1, -66], [2, -4], [10, 0]], dark, true, 0.6);
  fillShape(ctx, [[4, 0], [3, -64], [11, -66], [16, -4], [23, 0]], dark, true, 0.6);
  // torso
  fillShape(ctx, [[-20, -68], [-17, -112], [2, -122], [20, -112], [24, -68], [8, -60], [-12, -60]], dark, true, 0.7);
  // arms
  if (kind === 'muldoon') {
    fillShape(ctx, [[16, -110], [38, -84], [46, -40], [40, -38], [28, -74], [12, -94]], dark, true, 0.7);
    ctx.strokeStyle = dark;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(32, -92);
    ctx.lineTo(52, -22);
    ctx.stroke();
  } else {
    fillShape(ctx, [[-19, -108], [-26, -70], [-20, -44], [-13, -46], [-14, -76], [-11, -100]], dark, true, 0.7);
    fillShape(ctx, [[18, -108], [27, -72], [22, -46], [15, -48], [16, -78], [11, -100]], dark, true, 0.7);
  }
  // head
  ctx.fillStyle = dark;
  ctx.beginPath();
  ctx.arc(0, -134, 12.5, 0, TAU);
  ctx.fill();
  if (kind === 'grant') {
    fillShape(ctx, [[-31, -146], [-14, -158], [14, -158], [33, -144], [26, -137], [0, -143], [-24, -138]], dark, true, 0.7);
    fillShape(ctx, [[-12, -154], [-8, -169], [9, -171], [15, -156]], dark, true, 0.6);
  } else if (kind === 'muldoon') {
    fillShape(ctx, [[-22, -146], [-11, -158], [12, -158], [23, -146], [17, -137], [0, -142], [-15, -138]], dark, true, 0.7);
    fillShape(ctx, [[14, -108], [40, -80], [48, -38], [42, -36], [30, -72], [10, -92]], dark, true, 0.7);
  } else if (kind === 'sattler') {
    fillShape(ctx, [[-10, -142], [-27, -132], [-33, -106], [-24, -100], [-15, -118]], dark, true, 0.7);
    // med bag
    fillShape(ctx, [[16, -70], [34, -64], [36, -42], [18, -42]], dark, true, 0.6);
  }
  // rim
  ctx.strokeStyle = rgba(rim, 0.85);
  ctx.lineWidth = 2.8;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(12, -146);
  ctx.quadraticCurveTo(24, -128, 24, -110);
  ctx.moveTo(24, -108);
  ctx.quadraticCurveTo(27, -86, 24, -68);
  ctx.stroke();
  ctx.restore();
}

/* ============================================================================
 * 9f. Sattler pair — aid station, survivors, figure, scenes
 * ========================================================================== */

/** Field aid station: canvas canopy with a painted medical cross, table, supplies and lantern. */
function paintAidStation(ctx: Ctx, x: number, y: number, s: number, o?: {
  warm?: boolean; abandoned?: boolean; seed?: number;
}): void {
  const warm = o?.warm ?? true;
  const abandoned = o?.abandoned ?? false;
  const rnd = makeRng((o?.seed ?? 7) + 5);
  const rim = warm ? '#ffd6a0' : '#c2d1d6';
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  // shadow footprint
  softEllipse(ctx, 0, 2, 150, 22, '#030607', 0.62, 'source-over');
  // ---- rear poles
  const lean = abandoned ? 8 : 0;
  const pole = (px: number, topY: number, botY: number, alpha = 1): void => {
    ctx.strokeStyle = gradLin(ctx, px - 5, 0, px + 5, 0, [[0, '#2a2218'], [0.45, '#8a6f46'], [0.78, warm ? '#f0c88c' : '#a8b6ba'], [1, '#2e281f']]);
    ctx.lineWidth = 8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(px, topY);
    ctx.lineTo(px + (abandoned ? lean * 0.4 : 0), botY);
    ctx.stroke();
    ctx.globalAlpha = alpha;
  };
  // ---- tarp canopy (sloped, wet canvas)
  const tarp: Pt[] = abandoned
    ? [[-128, -166], [-72, -196], [18, -190], [96, -160], [150, -118], [154, -84], [110, -96], [48, -120], [-10, -112], [-64, -116], [-110, -98], [-138, -80], [-146, -108]]
    : [[-136, -128], [-96, -180], [-10, -204], [86, -198], [152, -168], [168, -124], [150, -110], [92, -142], [12, -158], [-72, -146], [-124, -118]];
  // upper / outer face
  fillShape(ctx, tarp, gradLin(ctx, -140, -204, 166, -84, warm
    ? [[0, '#5c5a4a'], [0.28, '#a89a76'], [0.58, '#e2d2a8'], [0.84, '#fff0c8'], [1, '#ffd99c']]
    : [[0, '#3c4648'], [0.35, '#6b7678'], [0.7, '#9aa5a6'], [1, '#c2cccd']]), true, 0.75);
  // canvas folds + seams
  const foldLines: Pt[][] = abandoned
    ? [[[-120, -156], [-60, -168], [4, -150], [70, -146]], [[-90, -140], [-30, -140], [30, -128], [100, -120]], [[0, -190], [24, -160], [44, -128]]]
    : [[[-126, -136], [-62, -162], [10, -168], [88, -148]], [[-104, -170], [-36, -186], [40, -178], [112, -158]], [[18, -202], [34, -168], [44, -142]]];
  for (const fl of foldLines) {
    tracePath(ctx, fl, false, 0.9);
    ctx.strokeStyle = 'rgba(46,38,26,0.42)';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.stroke();
    tracePath(ctx, fl.map(([px, py]) => [px + 5, py - 5] as Pt), false, 0.9);
    ctx.strokeStyle = 'rgba(255,238,200,0.36)';
    ctx.lineWidth = 2.4;
    ctx.stroke();
  }
  // warm under-glow from lantern
  softEllipse(ctx, 12, -108, 130, 56, warm ? '#ffb868' : '#7c8c92', warm ? 0.42 : 0.2, 'screen');
  // valance with hand-painted medical cross
  fillShape(ctx, [[-128, -112], [150, -118], [154, -88], [-122, -80]], warm
    ? gradLin(ctx, 0, -118, 0, -80, [[0, '#e8d6ac'], [0.5, '#cdb282'], [1, '#8a7248']])
    : gradLin(ctx, 0, -118, 0, -80, [[0, '#a8b0ae'], [0.5, '#7c8686'], [1, '#4a5456']]), true, 0.4);
  ctx.strokeStyle = 'rgba(50,38,24,0.5)';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(-124, -84);
  ctx.lineTo(150, -90);
  ctx.stroke();
  // cross emblem
  ctx.save();
  ctx.translate(-38, -102);
  ctx.rotate(-0.03);
  ctx.fillStyle = warm ? '#c4552f' : '#9a5540';
  roundRect(ctx, -7, -17, 14, 34, 2);
  ctx.fill();
  roundRect(ctx, -17, -7, 34, 14, 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,236,200,0.46)';
  roundRect(ctx, -5, -15, 4, 28, 1);
  ctx.fill();
  ctx.restore();
  // poles
  pole(-126, -112, 2, 0.95);
  pole(148, -90, 2, 0.95);
  // front poles (shorter) + guy ropes
  ctx.strokeStyle = warm ? '#e2c08a' : '#b2c0c4';
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-126, -112);
  ctx.lineTo(-150, 4);
  ctx.moveTo(148, -90);
  ctx.lineTo(170, 4);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(210,190,150,0.7)';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(-136, -128);
  ctx.lineTo(-188, -6);
  ctx.moveTo(160, -108);
  ctx.lineTo(206, -10);
  ctx.stroke();

  // ---- folding table with supplies
  const ty = -44;
  fillShape(ctx, [[-108, ty], [80, ty - 4], [90, ty + 13], [-102, ty + 17]], gradLin(ctx, 0, ty - 4, 0, ty + 17, warm ? [[0, '#f0d8a8'], [0.45, '#b99a68'], [1, '#5a4628']] : [[0, '#c2c8c4'], [0.45, '#8a9392'], [1, '#3e4648']]), true, 0.25);
  ctx.strokeStyle = 'rgba(34,26,16,0.7)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-102, ty + 17);
  ctx.lineTo(90, ty + 13);
  ctx.stroke();
  // table legs
  for (const lx of [-96, 78]) {
    ctx.strokeStyle = warm ? '#8a7450' : '#5c686a';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(lx, ty + 14);
    ctx.lineTo(lx + (lx < 0 ? -6 : 8), 2);
    ctx.stroke();
  }
  // supplies: med box, bottles, bandage rolls, folded blanket
  if (!abandoned) {
    // metal med box (olive with cross)
    fillShape(ctx, [[-76, ty - 30], [-26, ty - 32], [-22, ty - 2], [-80, ty]], gradLin(ctx, -80, ty - 32, -22, ty, [[0, '#2c3a32'], [0.45, '#5e6f5a'], [0.82, '#b9b48e'], [1, '#e8d8a8']]), true, 0.25);
    ctx.strokeStyle = 'rgba(12,14,10,0.7)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-76, ty - 30);
    ctx.lineTo(-26, ty - 32);
    ctx.stroke();
    ctx.fillStyle = warm ? '#c4552f' : '#96503c';
    roundRect(ctx, -54, ty - 24, 6, 16, 1);
    ctx.fill();
    roundRect(ctx, -59, ty - 19, 16, 6, 1);
    ctx.fill();
    // bandage rolls
    for (const [rx, ry] of [[-10, ty - 10], [8, ty - 8], [26, ty - 12]] as Array<[number, number]>) {
      ctx.fillStyle = gradLin(ctx, rx - 10, ry - 8, rx + 10, ry + 8, [[0, '#8a7e68'], [0.4, '#f0e4c8'], [0.8, '#fff6dc'], [1, '#b8aa8c']]);
      ctx.beginPath();
      ctx.ellipse(rx, ry, 11, 8, 0.1, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = 'rgba(120,100,70,0.62)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(rx, ry, 6, 4.2, 0.1, 0.4, Math.PI * 1.7);
      ctx.stroke();
    }
    // amber bottle + white bottle
    fillShape(ctx, [[44, ty - 24], [58, ty - 24], [60, ty - 4], [42, ty - 3]], gradLin(ctx, 42, ty - 24, 60, ty - 3, [[0, '#4a2c12'], [0.45, '#b06a2e'], [0.82, '#ffcc80'], [1, '#e09a4e']]), true, 0.3);
    ctx.fillStyle = '#e8e2d0';
    roundRect(ctx, 46, ty - 32, 10, 9, 2);
    ctx.fill();
    fillShape(ctx, [[64, ty - 20], [76, ty - 21], [78, ty - 3], [62, ty - 2]], gradLin(ctx, 62, ty - 21, 78, ty - 2, [[0, '#6b7472'], [0.5, '#d8dcd6'], [0.82, '#fff8e8'], [1, '#a8b0ac']]), true, 0.3);
    // rolled blanket + clipboard
    fillShape(ctx, [[-100, ty - 12], [-82, ty - 16], [-76, ty - 4], [-96, ty]], gradLin(ctx, -100, ty - 16, -76, ty, [[0, '#3c3a32'], [0.5, '#7a745c'], [0.85, '#c9bc94'], [1, '#f0e0b0']]), true, 0.7);
  } else {
    // abandoned: tipped table, dropped bandage roll, kicked box
    fillShape(ctx, [[-84, ty + 10], [24, ty + 2], [34, ty + 24], [-78, ty + 34]], warm ? '#8a744e' : '#5c6668', true, 0.4);
    ctx.fillStyle = 'rgba(236,228,208,0.9)';
    ctx.beginPath();
    ctx.ellipse(58, 2, 12, 5.5, 0.4, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = 'rgba(160,150,128,0.9)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(70, 4);
    ctx.quadraticCurveTo(98, 12, 110, 4);
    ctx.stroke();
  }
  // hanging lantern under the canopy
  if (!abandoned) {
    paintLantern(ctx, 96, -104, 0.88, { glow: 0.92, seed: 6 });
  }
  ctx.restore();
}

/** Walking wounded survivor (bandaged head / sling / blanket) heading for the gangway. */
function drawSurvivor(ctx: Ctx, x: number, y: number, s: number, kind: 'elder' | 'woman' | 'seated', o?: {
  warm?: boolean; rim?: string; seed?: number; facing?: 1 | -1;
}): void {
  const warm = o?.warm ?? true;
  const rim = o?.rim ?? (warm ? '#ffd6a0' : '#c6d3d8');
  const facing = o?.facing ?? 1;
  const rnd = makeRng((o?.seed ?? 3) + 19);
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s * facing, s);
  // contact shadow
  softEllipse(ctx, 8, 2, 46, 10, '#030607', 0.66, 'source-over');
  const coat = warm ? '#3a403c' : '#252e32';
  const coatLit = warm ? '#a08c64' : '#7a8a8e';
  if (kind === 'seated') {
    // sits on a crate, wrapped in a blanket, bandaged leg stretched out
    // crate
    paintCrate(ctx, -42, -48, 88, 50, { tone: warm ? 'warm' : 'grey', seed: 4, rim });
    // body
    fillShape(ctx, [[-36, -58], [-28, -104], [-4, -120], [26, -112], [34, -70], [20, -46], [-18, -44]], gradLin(ctx, -36, -116, 36, -46, [[0, '#2c302e'], [0.45, coat], [0.82, coatLit], [1, '#ffe2b4']]), true, 0.82);
    // blanket over shoulders/lap
    fillShape(ctx, [[-40, -96], [-18, -122], [20, -118], [40, -92], [48, -48], [34, -34], [-8, -38], [-38, -52]], gradLin(ctx, -40, -118, 48, -38, [[0, '#38332a'], [0.42, '#7a6242'], [0.78, '#c49a5e'], [1, '#ffd8a0']]), true, 0.85);
    for (const [a, b] of [[[-34, -80], [36, -74]], [[-36, -62], [40, -56]]] as Array<[Pt, Pt]>) {
      ctx.strokeStyle = 'rgba(140,66,40,0.5)';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(a[0], a[1]);
      ctx.quadraticCurveTo(0, (a[1] + b[1]) / 2 + 6, b[0], b[1]);
      ctx.stroke();
    }
    // bandaged leg
    fillShape(ctx, [[10, -46], [44, -38], [72, -26], [74, -10], [40, -12], [8, -24]], gradLin(ctx, 8, -44, 74, -10, [[0, '#d8ccb0'], [0.5, '#f4ead0'], [1, '#fff8e6']]), true, 0.8);
    ctx.strokeStyle = 'rgba(150,130,100,0.6)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.moveTo(28 + i * 10, -40 + i * 3);
      ctx.lineTo(24 + i * 10, -22 + i * 2);
      ctx.stroke();
    }
    // head (bandage + blanket hood)
    drawHead(ctx, { x: 0, y: -138, r: 20, dir: 1, light: 1, skin: '#c08a62', skinLit: '#f0bc88', skinShade: '#6e442e', hair: '#6a5c4a', hairLit: '#b0a080', hairStyle: 'short', mood: 'weary', stubble: 0.5, age: 0.6, iris: '#5a5040', seed: 8, rim, rimAlpha: 0.8, shadow: 0.2 });
    // bandage wrap around forehead
    fillShape(ctx, [[-23, -152], [22, -154], [24, -140], [-22, -136]], gradLin(ctx, -23, -154, 24, -136, [[0, '#a89c82'], [0.45, '#f2e8d0'], [0.82, '#fff8e8'], [1, '#cdbf9f']]), true, 0.7);
    ctx.strokeStyle = 'rgba(150,130,100,0.66)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-16, -147);
    ctx.lineTo(12, -150);
    ctx.stroke();
    ctx.restore();
    return;
  }
  // ---- standing / walking survivor
  // legs
  const legCol = warm ? '#242a2c' : '#161c20';
  strokeLimb(ctx, [[-12, -102], [-20, -52], [-24, -8]], 30, gradLin(ctx, -34, -104, 0, -6, [[0, '#101416'], [0.5, legCol], [1, '#6a6a5c']]), rim, 1, 0.5);
  strokeLimb(ctx, [[12, -102], [20, -56], [28, -8]], 30, gradLin(ctx, 0, -104, 44, -6, [[0, legCol], [0.5, '#3e423c'], [1, '#b8a678']]), rim, 1, 0.62);
  // boots
  fillShape(ctx, [[-44, -10], [-24, -14], [-12, 0], [-48, 4], [-52, -2]], '#161310', true, 0.6);
  fillShape(ctx, [[14, -12], [38, -12], [50, 2], [14, 4], [6, -4]], '#161310', true, 0.6);
  // hunched torso / coat
  if (kind === 'woman') {
    // blanket shawl over head & shoulders
    fillShape(ctx, [[-44, -106], [-36, -154], [-8, -170], [26, -162], [44, -128], [46, -84], [34, -66], [-6, -60], [-40, -72]], gradLin(ctx, -44, -168, 46, -60, [[0, '#2e2a24'], [0.38, '#6a563c'], [0.74, '#b08a54'], [1, '#ffd49c']]), true, 0.85);
    for (const [a, b, c] of [[[-34, -120], [-4, -132], [34, -116]], [[-38, -94], [-6, -104], [40, -88]], [[-34, -76], [0, -82], [42, -70]]] as Array<[Pt, Pt, Pt]>) {
      ctx.strokeStyle = 'rgba(120,60,38,0.44)';
      ctx.lineWidth = 4.6;
      ctx.beginPath();
      ctx.moveTo(a[0], a[1]);
      ctx.quadraticCurveTo(b[0], b[1], c[0], c[1]);
      ctx.stroke();
    }
    // bandaged wrist held at chest
    fillShape(ctx, [[10, -118], [38, -112], [48, -96], [38, -82], [12, -90]], gradLin(ctx, 10, -118, 48, -84, [[0, '#e8dcc0'], [0.5, '#fff6e2'], [1, '#fffdf2']]), true, 0.8);
    ctx.strokeStyle = 'rgba(150,130,100,0.6)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(20, -112);
    ctx.lineTo(26, -88);
    ctx.moveTo(32, -108);
    ctx.lineTo(38, -86);
    ctx.stroke();
    drawHead(ctx, { x: 2, y: -152, r: 20, dir: 1, light: 1, skin: '#c8936a', skinLit: '#f4c490', skinShade: '#7a4e34', hair: '#4a3526', hairLit: '#9a7248', hairStyle: 'ponytail', mood: 'weary', age: 0.4, iris: '#5a4630', seed: 12, rim, rimAlpha: 0.84, shadow: 0.2 });
    // blanket hood rim around head
    tracePath(ctx, [[-30, -160], [-18, -184], [14, -188], [36, -170], [38, -148], [24, -164], [-2, -172], [-22, -154]], false, 0.9);
    ctx.strokeStyle = rgba(rim, 0.7);
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.stroke();
  } else {
    // elder: dark wet coat, hunched, head bandage + arm sling
    fillShape(ctx, [[-36, -108], [-30, -148], [-6, -160], [24, -152], [40, -122], [42, -76], [28, -54], [-8, -48], [-36, -62]], gradLin(ctx, -36, -158, 42, -50, [[0, '#1c2224'], [0.42, coat], [0.78, coatLit], [1, '#ffe2b4']]), true, 0.84);
    // coat lapel + buttons
    inkLine(ctx, [[-6, -158], [0, -112], [-4, -56]], 'rgba(8,10,10,0.7)', 2.6);
    for (const by of [-136, -112, -88, -66]) {
      ctx.fillStyle = 'rgba(230,212,170,0.78)';
      ctx.beginPath();
      ctx.arc(2, by, 2.6, 0, TAU);
      ctx.fill();
    }
    // arm in sling (cream) across chest
    fillShape(ctx, [[-20, -130], [22, -138], [44, -112], [36, -84], [12, -92], [-8, -104]], gradLin(ctx, -20, -138, 44, -84, [[0, '#b8aa8c'], [0.45, '#f4e8cc'], [0.82, '#fff8e4'], [1, '#ffe2b0']]), true, 0.82);
    ctx.strokeStyle = 'rgba(140,120,90,0.62)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-14, -116);
    ctx.quadraticCurveTo(10, -102, 38, -94);
    ctx.stroke();
    // sling strap around neck
    inkLine(ctx, [[-12, -146], [6, -128], [28, -140]], 'rgba(220,208,180,0.85)', 5);
    drawHead(ctx, { x: 2, y: -162, r: 21, dir: 1, light: 1, skin: '#bd855f', skinLit: '#f2c08c', skinShade: '#6a4029', hair: '#8a8172', hairLit: '#c9c0a8', hairStyle: 'short', mood: 'weary', stubble: 0.7, age: 0.95, iris: '#5a5040', seed: 9, rim, rimAlpha: 0.86, shadow: 0.24 });
    // head bandage
    fillShape(ctx, [[-24, -178], [-12, -186], [18, -188], [28, -172], [24, -160], [-2, -172], [-22, -164]], gradLin(ctx, -24, -186, 28, -160, [[0, '#a89c82'], [0.45, '#f2e8d0'], [0.82, '#fff8e8'], [1, '#cdbf9f']]), true, 0.7);
    ctx.strokeStyle = 'rgba(150,130,100,0.66)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-15, -174);
    ctx.lineTo(16, -178);
    ctx.stroke();
    // warm rim
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.strokeStyle = rgba(rim, 0.8);
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(26, -152);
    ctx.quadraticCurveTo(42, -122, 42, -78);
    ctx.stroke();
    ctx.restore();
  }
  // cane for elder
  if (kind === 'elder') {
    ctx.strokeStyle = '#3a2c1c';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(40, -88);
    ctx.lineTo(48, 2);
    ctx.stroke();
    ctx.strokeStyle = rgba(rim, 0.6);
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(42, -86);
    ctx.lineTo(50, 0);
    ctx.stroke();
  }
  void rnd;
  ctx.restore();
}

/** Sattler: field vest over rolled khaki sleeves, ponytail, med bag, lantern, reaching to help a survivor. */
function drawSattlerStanding(ctx: Ctx, x: number, y: number, s: number, o?: { reach?: boolean; lantern?: boolean; back?: boolean }): void {
  const rim = '#ffd49a';
  const rnd = makeRng(577);
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  // contact shadow
  softEllipse(ctx, 8, 4, 78, 15, '#04070a', 0.68, 'source-over');
  // ---- legs: dark field trousers + boots, stepping forward
  strokeLimb(ctx, [[-18, -174], [-26, -92], [-34, -24]], 46, gradLin(ctx, -54, -176, 6, -22, [[0, '#101416'], [0.45, '#2c3030'], [0.82, '#6a6654'], [1, '#e0c08c']]), rim, 1, 0.56);
  strokeLimb(ctx, [[22, -174], [32, -96], [42, -22]], 48, gradLin(ctx, 0, -176, 62, -20, [[0, '#12161a'], [0.42, '#303434'], [0.78, '#79725c'], [1, '#ffdca6']]), rim, 1, 0.86);
  // boots
  fillShape(ctx, [[-58, -28], [-20, -32], [-6, -2], [-66, 6], [-72, -8]], gradLin(ctx, -72, -30, -8, 4, [[0, '#100d0a'], [0.48, '#33261a'], [0.84, '#8a6036'], [1, '#f0c080']]), true, 0.7);
  fillShape(ctx, [[18, -28], [58, -28], [76, 2], [14, 6], [4, -8]], gradLin(ctx, 10, -28, 76, 4, [[0, '#100d0a'], [0.46, '#33261a'], [0.82, '#9a6c3c'], [1, '#ffd49c']]), true, 0.7);
  // ---- torso: rolled-sleeve khaki shirt + olive field vest
  const khaki = '#b79a68', khakiSh = '#5e4e34', khakiLit = '#f0d29a';
  fillShape(ctx, [[-58, -294], [-34, -324], [4, -332], [42, -322], [62, -290], [64, -216], [48, -168], [2, -158], [-44, -168], [-64, -212], [-66, -266]], gradLin(ctx, -66, -324, 66, -162, [[0, '#3a3a34'], [0.32, khakiSh], [0.62, khaki], [0.86, khakiLit], [1, '#ffeec6']]), true, 0.82);
  // field vest (olive) panels
  fillShape(ctx, [[-62, -290], [-34, -322], [-16, -264], [-22, -200], [-42, -166], [-66, -212], [-68, -260]], gradLin(ctx, -68, -314, -16, -170, [[0, '#232a1e'], [0.42, '#4a5138'], [0.82, '#7c7c54'], [1, '#b8ac74']]), true, 0.82);
  fillShape(ctx, [[28, -324], [58, -298], [64, -252], [56, -196], [34, -160], [18, -196], [16, -264]], gradLin(ctx, 16, -322, 64, -164, [[0, '#343a28'], [0.48, '#5e6040'], [0.82, '#8f8a5c'], [1, '#f0d69c']]), true, 0.82);
  inkLine(ctx, [[-36, -316], [-22, -266], [-28, -204], [-42, -170]], 'rgba(10,12,8,0.68)', 2.6);
  inkLine(ctx, [[30, -318], [20, -268], [26, -206], [34, -166]], 'rgba(10,12,8,0.68)', 2.6);
  // vest pockets
  for (const [px, py] of [[-48, -244], [38, -238]] as Array<[number, number]>) {
    ctx.strokeStyle = 'rgba(10,12,8,0.62)';
    ctx.lineWidth = 2.4;
    roundRect(ctx, px, py, 26, 30, 3);
    ctx.stroke();
    ctx.fillStyle = 'rgba(240,224,180,0.72)';
    ctx.beginPath();
    ctx.arc(px + 13, py + 5, 2.6, 0, TAU);
    ctx.fill();
  }
  // rolled sleeve cuffs at shoulders (shirt)
  fillShape(ctx, [[-66, -292], [-44, -312], [-32, -300], [-50, -282]], '#c9ac78', true, 0.7);
  fillShape(ctx, [[46, -312], [64, -290], [54, -278], [36, -298]], '#ffe0ac', true, 0.7);
  // shirt collar
  fillShape(ctx, [[-26, -332], [0, -310], [-18, -290], [-42, -312]], gradLin(ctx, -42, -332, 0, -290, [[0, '#3a3a34'], [0.6, khaki], [1, khakiLit]]), true, 0.7);
  fillShape(ctx, [[4, -332], [30, -314], [12, -292], [-12, -310]], gradLin(ctx, -12, -332, 30, -292, [[0, khaki], [0.7, khakiLit], [1, '#fff0cc']]), true, 0.7);
  // placket + buttons
  inkLine(ctx, [[2, -306], [0, -250], [-2, -182]], 'rgba(40,32,20,0.56)', 2.4);
  for (const by of [-294, -264, -232, -200]) {
    ctx.fillStyle = 'rgba(244,228,194,0.84)';
    ctx.beginPath();
    ctx.arc(1, by, 2.8, 0, TAU);
    ctx.fill();
  }
  // belt
  fillShape(ctx, [[-54, -178], [4, -168], [54, -178], [54, -162], [4, -152], [-54, -162]], '#231a12', true, 0.5);
  ctx.fillStyle = '#c69a58';
  roundRect(ctx, -9, -174, 18, 15, 3);
  ctx.fill();
  // folds
  for (let i = 0; i < 8; i++) {
    const fx = -48 + rnd() * 96, fy = -258 + rnd() * 74;
    ctx.strokeStyle = rgba('#141410', 0.32 + rnd() * 0.2);
    ctx.lineWidth = 2.2 + rnd() * 2.2;
    ctx.beginPath();
    ctx.moveTo(fx, fy);
    ctx.quadraticCurveTo(fx + 8, fy + 15, fx + 2 + rnd() * 9, fy + 34);
    ctx.stroke();
  }
  // warm rim on her right / sunrise side
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  ctx.strokeStyle = 'rgba(255,210,152,0.88)';
  ctx.lineWidth = 4.8;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(40, -324);
  ctx.quadraticCurveTo(64, -288, 64, -216);
  ctx.quadraticCurveTo(60, -182, 48, -166);
  ctx.stroke();
  ctx.restore();

  // ---- crossbody strap + med bag on her right hip
  ctx.strokeStyle = '#2c2a20';
  ctx.lineWidth = 13;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-40, -318);
  ctx.quadraticCurveTo(6, -250, 42, -196);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(214,182,118,0.7)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-38, -314);
  ctx.quadraticCurveTo(8, -248, 42, -198);
  ctx.stroke();
  // bag body
  const bagX = 42, bagY = -186;
  fillShape(ctx, [[bagX - 34, bagY - 18], [bagX + 26, bagY - 22], [bagX + 34, bagY + 16], [bagX + 24, bagY + 48], [bagX - 30, bagY + 44], [bagX - 40, bagY + 12]], gradLin(ctx, bagX - 38, bagY - 22, bagX + 34, bagY + 46, [[0, '#1e241a'], [0.42, '#3e4a32'], [0.8, '#75774c'], [1, '#d8c48c']]), true, 0.82);
  // flap
  fillShape(ctx, [[bagX - 36, bagY - 16], [bagX + 26, bagY - 20], [bagX + 30, bagY + 2], [bagX + 2, bagY + 10], [bagX - 34, bagY + 4]], gradLin(ctx, bagX - 36, bagY - 20, bagX + 30, bagY + 10, [[0, '#1c2218'], [0.5, '#424e34'], [0.86, '#8a8656'], [1, '#f0d8a0']]), true, 0.8);
  // cross
  ctx.fillStyle = '#d2572f';
  roundRect(ctx, bagX - 3, bagY + 10, 9, 24, 1.5);
  ctx.fill();
  roundRect(ctx, bagX - 11, bagY + 17, 25, 9, 1.5);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,230,190,0.6)';
  roundRect(ctx, bagX - 1, bagY + 12, 3, 20, 1);
  ctx.fill();
  // buckle
  ctx.strokeStyle = '#d8b46c';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(bagX + 4, bagY + 2, 6, 0, TAU);
  ctx.stroke();

  // ---- neck
  fillShape(ctx, [[-16, -344], [20, -344], [24, -304], [-20, -304]], gradLin(ctx, -16, -344, 24, -304, [[0, '#5a3a28'], [0.55, '#b07c58'], [1, '#f0c090']]), true, 0.7);

  // ---- head: Sattler 3/4 facing right, tired warm smile, ponytail, sunrise rim
  drawHead(ctx, {
    x: 4, y: -380, r: 32, dir: 1, light: 1, tilt: -0.04,
    skin: '#b47e58', skinLit: '#f0bc88', skinShade: '#66402a',
    hair: '#4e3220', hairLit: '#a06e3c', hairStyle: 'ponytail',
    mood: 'resolved', age: 0.44, iris: '#6f6a42', seed: 5, rim: '#ffd8a2', rimAlpha: 0.92, sweat: 0.6, shadow: 0.22,
  });

  // ---- left arm (screen-left) holding the lantern up a little
  strokeLimb(ctx, [[-56, -290], [-76, -240], [-82, -196]], 42, gradLin(ctx, -98, -292, -40, -186, [[0, '#3a3a34'], [0.45, khakiSh], [0.82, khaki], [1, '#d8b47e']]), '#ffd9a2', 1, 0.4);
  fillShape(ctx, [[-98, -204], [-64, -210], [-62, -186], [-94, -178]], '#bca06c', true, 0.7);
  // lantern handle in hand, held at hip height
  if (o?.lantern !== false) {
    paintLantern(ctx, -86, -142, 1.46, { glow: 1.05, seed: 12 });
  }
  drawHand(ctx, -82, -188, 29, 0.36, { skin: '#c48a62', skinLit: '#ffd2a4', skinShade: '#75482e', grip: 0.95, light: 1, seed: 9 });

  // ---- right arm reaching toward the survivor / gangway
  if (o?.reach !== false) {
    strokeLimb(ctx, [[54, -288], [90, -252], [126, -236]], 42, gradLin(ctx, 44, -290, 136, -228, [[0, '#3a3a34'], [0.42, khakiSh], [0.78, khaki], [1, '#ffe2b4']]), '#ffe2b4', 1, 0.85);
    fillShape(ctx, [[118, -248], [150, -242], [146, -216], [114, -222]], '#d8bc88', true, 0.7);
    drawHand(ctx, 136, -224, 29, -0.42, { skin: '#c48a62', skinLit: '#ffd4a8', skinShade: '#75482e', grip: 0.45, light: 1, seed: 11 });
  } else {
    strokeLimb(ctx, [[54, -288], [70, -230], [68, -180]], 42, gradLin(ctx, 46, -290, 92, -172, [[0, '#3a3a34'], [0.42, khakiSh], [0.78, khaki], [1, '#f0d09a']]), '#ffe2b4', 1, 0.8);
    drawHand(ctx, 68, -158, 29, 0.1, { skin: '#c48a62', skinLit: '#ffd4a8', skinShade: '#75482e', grip: 0.35, light: 1, seed: 11 });
  }
  // warm lantern spill on deck
  softEllipse(ctx, -72, 6, 150, 34, '#ffb868', 0.34, 'screen');
  ctx.restore();
}

function paintSattlerDawn(ctx: Ctx): void {
  const horizonY = 408;
  const sunX = 1092, sunY = 372;
  // ---- dawn sky over the water
  paintSky(ctx, {
    horizonY, sunX, sunY, sunStrength: 0.96, sunSigma: 0.12,
    stormX: 130, stormY: 44, stormRadius: 1.0, stormStrength: 0.92,
    cloudCover: 0.44, cloudScale: 1.0, shear: 0.14, seed: 21, palette: DAWN_SKY,
  });
  paintSkyDetails(ctx, {
    horizonY, sunX, sunY, sunStrength: 0.96, seed: 21, warm: '#ffc47c', cool: '#8fa2b0', storm: '#121b26',
    rays: 9, rayAlpha: 0.9, birds: 4,
  });
  paintCloudBanks(ctx, { seed: 21, sunX, sunY, horizonY, storm: '#121b26', cool: '#4c5b6b', warm: '#ffc47c', dark: '#0d151f', strength: 0.96, sunCover: 0.9 });
  paintCloudStreaks(ctx, { seed: 21, sunX, sunY, horizonY, warm: '#ffc47c', dark: '#111a24', storm: '#0b1219', cool: '#5a6a7a', strength: 0.96 });

  // ---- sea
  paintWater(ctx, {
    horizonY, sunX, sunStrength: 0.96, seed: 51, palette: DAWN_WATER,
    strokes: 500, leftDark: 0.56, rainRings: 12, dim: 0.96,
  });
  // ---- distant island at far left, mist, a couple of gulls
  paintJungleRidge(ctx, {
    x0: -80, x1: 440, baseY: horizonY + 4, height: 92, seed: 27,
    color: '#162830', colorNear: '#0c1a20', rimColor: '#eda66e', rimSide: 1, rimAlpha: 0.5,
    texture: 1.15, palms: 8, mistBase: '#f0b27e',
  });
  paintJungleRidge(ctx, {
    x0: 60, x1: 520, baseY: horizonY + 3, height: 52, seed: 25,
    color: '#26363c', colorNear: '#1b2b31', rimColor: '#f4b27a', rimSide: 1, rimAlpha: 0.42,
    texture: 0.7, palms: 3,
  });
  mistBand(ctx, horizonY + 8, 24, '#ffd09a', 0.42, 'screen');
  softEllipse(ctx, sunX - 20, horizonY + 4, 460, 42, '#ffca8c', 0.34, 'screen');
  paintReflection(ctx, { x: sunX, y: horizonY + 4, w: 250, h: 300, color: '#ffcf92', color2: '#ffe8c4', alpha: 0.44, seed: 53, dashes: 66, taper: 0.15 });

  // ---- dock foreground (left → right, meeting the boat at right)
  // water edge & pilings on the left
  paintPiling(ctx, 352, 508, 760, 32, { seed: 3, rim: '#ffd9a2' });
  paintPiling(ctx, 430, 520, 760, 28, { seed: 5, rim: '#ffd9a2', rope: true });
  paintPiling(ctx, 250, 560, 820, 38, { seed: 7, rim: '#ffd9a2' });
  paintWoodSurface(ctx, {
    farX0: 380, farX1: 1270, farY: 618, nearX0: -260, nearX1: 1660, nearY: 940,
    cols: 12, rows: 8, seed: 55,
    base: '#6b4c32', baseAlt: '#87613e', dark: '#1b120c', grain: '#100b07', gap: '#070504', highlight: '#ffe3b4',
    rowPower: 1.68, grainAlpha: 0.32, tone: 0.9,
  });
  // dock sheen: warm sunrise centre-right, cool shadow left
  paintSheen(ctx, { x: 560, y: 590, w: 900, h: 380, color: '#ffc47c', alpha: 0.42 });
  paintSheen(ctx, { x: 40, y: 640, w: 520, h: 320, color: '#2c4654', alpha: 0.38 });
  ctx.save();
  ctx.fillStyle = gradLin(ctx, 0, 0, 720, 0, [[0, 'rgba(5,10,14,0.78)'], [0.55, 'rgba(5,10,14,0.36)'], [1, 'rgba(5,10,14,0)']]);
  ctx.fillRect(0, 560, 740, 340);
  ctx.restore();
  // puddles + dock edge foam
  paintPuddle(ctx, { x: 606, y: 808, rx: 104, ry: 26, seed: 58, dark: '#14130f', sky: '#ffd19a', warm: '#ffcf92', warmX: 1000, rings: 3, alpha: 0.62, highlight: '#ffeacb' });
  paintPuddle(ctx, { x: 896, y: 848, rx: 86, ry: 20, seed: 59, dark: '#13120f', sky: '#ffd19a', warm: '#ffc988', warmX: 1020, rings: 2, alpha: 0.56 });
  // wet edge where dock meets water at left
  for (let i = 0; i < 18; i++) {
    softEllipse(ctx, 360 + i * 16 + makeRng(80 + i)() * 10, 704 + i * 5 + (makeRng(90 + i)() - 0.5) * 8, 16 + makeRng(100 + i)() * 18, 4 + makeRng(110 + i)() * 4, '#fff0d4', 0.24, 'screen');
  }

  // ---- aid station behind Sattler (canvas canopy, cross, table, lantern)
  paintAidStation(ctx, 774, 706, 1.06, { warm: true, seed: 7 });
  // crates by the station
  paintCrate(ctx, 604, 700, 98, 74, { tone: 'warm', stencil: 'AID', rim: '#ffe0b0', seed: 8 });
  paintCrate(ctx, 700, 726, 70, 54, { tone: 'warm', rim: '#ffe0b0', seed: 9 });

  // ---- the boat at right (bow left), warm windows, gangway
  paintBoatSide(ctx, { x: 1452, y: 668, s: 0.96, warm: true, seed: 31, figures: 'boarding' });
  paintGangway(ctx, 1040, 760, 1228, 606, 86, { warm: true, rim: '#ffe0b0', seed: 35 });

  // ---- survivors boarding
  // elder with head bandage & sling, helped by Sattler, stepping onto the gangway
  drawSurvivor(ctx, 1110, 764, 1.0, 'elder', { warm: true, rim: '#ffe0b2', seed: 14 });
  // woman wrapped in a blanket with a bandaged wrist, following up the gangway
  drawSurvivor(ctx, 1188, 702, 0.92, 'woman', { warm: true, rim: '#ffe0b2', seed: 15 });

  // ---- Sattler: med bag, lantern, reaching to steady the elder survivor
  drawSattlerStanding(ctx, 976, 880, 1.02, { reach: true, lantern: true });
  softEllipse(ctx, 890, 824, 150, 34, '#ffb868', 0.32, 'screen');

  // ---- atmosphere
  paintSplashes(ctx, { seed: 73, count: 40, y0: 640, y1: 890, x0: 520, x1: 1600, color: '#ffe3bc', alpha: 0.24 });
  paintRain(ctx, {
    seed: 83, strength: 0.26, slant: 0.22, color: '#d9d4c8', brightColor: '#fff0d2',
    backlit: [{ x: 1010, y: 760, r: 150, color: '#ffd79a', intensity: 0.55 }, { x: 900, y: 500, r: 280, color: '#ffd79a', intensity: 0.5 }],
  });
  paintMist(ctx, { horizonY: horizonY + 6, seed: 67, color: '#ffd2a0', alpha: 0.18, bands: 3, warm: '#ffe2bc', warmX: 1050 });
  paintVignette(ctx, { strength: 0.52, warm: 0.22, cool: 0.18, centerX: 0.64, centerY: 0.46 });
  paintTextScrim(ctx, { left: 0.62, bottom: 0.5, top: 0.1, stop: 0.46 });
  paintGrain(ctx, 0.12, 2101);
}

function paintSattlerSurvivor(ctx: Ctx): void {
  const horizonY = 400;
  const sunX = 1268, sunY = 360;
  const rnd = makeRng(2243);
  // ---- lingering storm, heavy grey sky with a thin cold break
  paintSky(ctx, {
    horizonY, sunX, sunY, sunStrength: 0.34, sunSigma: 0.09,
    stormX: 260, stormY: 50, stormRadius: 1.4, stormStrength: 1.0,
    cloudCover: 0.42, cloudScale: 1.06, shear: 0.2, seed: 22, palette: GREY_SKY,
  });
  paintSkyDetails(ctx, { horizonY, sunX, sunY, sunStrength: 0.34, seed: 22, warm: '#b8c2c6', cool: '#5e6d77', storm: '#0a1118', rays: 0, sunDisc: false });
  paintCloudBanks(ctx, { seed: 22, sunX, sunY, horizonY, storm: '#0b1219', cool: '#48545f', warm: '#aebbc1', dark: '#0d141b', strength: 1.18, sunCover: 0.75 });
  paintCloudStreaks(ctx, { seed: 22, sunX, sunY, horizonY, warm: '#aebbc1', dark: '#0f161d', storm: '#090f15', cool: '#4d5964', strength: 1.15, slant: -0.12, count: 320 });
  glow(ctx, sunX, horizonY - 8, 300, '#b6c3c9', 0.34, 'screen', 0.32);
  glow(ctx, sunX, horizonY - 6, 96, '#d6dfe2', 0.26, 'screen', 0.4);

  // ---- cold sea
  paintWater(ctx, { horizonY, sunX, sunStrength: 0.36, seed: 52, palette: GREY_WATER, strokes: 520, leftDark: 0.68, rainRings: 52, dim: 0.9 });
  mistBand(ctx, horizonY + 12, 34, '#9fb0b8', 0.42, 'screen');

  // ---- dark island + dock with the abandoned aid station
  paintJungleRidge(ctx, {
    x0: -60, x1: 660, baseY: horizonY + 5, height: 128, seed: 29,
    color: '#111e25', colorNear: '#0a151a', rimColor: '#9fb0b8', rimSide: 1, rimAlpha: 0.2,
    texture: 1.3, palms: 11,
  });
  paintJungleRidge(ctx, {
    x0: 200, x1: 760, baseY: horizonY + 4, height: 66, seed: 31,
    color: '#1b2930', colorNear: '#132027', rimColor: '#aebbc1', rimSide: 1, rimAlpha: 0.24,
    texture: 0.8, palms: 5,
  });
  // midground pier reaching out from the island toward the right
  ctx.save();
  const pierY = horizonY + 56;
  fillShape(ctx, [[470, pierY], [796, pierY + 22], [804, pierY + 34], [462, pierY + 22]], gradLin(ctx, 0, pierY, 0, pierY + 34, [[0, '#1f2e33'], [0.5, '#162329'], [1, '#0a1216']]), true, 0.2);
  for (let i = 0; i < 7; i++) {
    const px = lerp(486, 786, i / 6);
    const py = lerp(pierY + 8, pierY + 26, i / 6);
    paintPiling(ctx, px, py, py + 30, 9 + i * 2, { seed: 20 + i, rope: false, cap: false, reflect: true, rim: '#a9b8be', light: '#4e5b5e', mid: '#2a3639', dark: '#0b1215' });
  }
  // abandoned aid station on the pier: sagging canopy, empty stretcher, one lantern left behind
  paintAidStation(ctx, 648, 544, 0.68, { warm: false, abandoned: true, seed: 11 });
  // empty stretcher beside the station
  ctx.save();
  ctx.translate(714, 566);
  ctx.rotate(-0.05);
  softEllipse(ctx, 0, 14, 66, 9, '#020506', 0.6, 'source-over');
  // legs
  ctx.strokeStyle = '#3a4144';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(-40, 8);
  ctx.lineTo(-44, 20);
  ctx.moveTo(38, 6);
  ctx.lineTo(42, 18);
  ctx.stroke();
  // frame rails
  ctx.strokeStyle = '#8c9a9e';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-54, -6);
  ctx.lineTo(46, -10);
  ctx.stroke();
  // canvas + rumpled empty blanket
  fillShape(ctx, [[-52, -8], [44, -12], [50, 0], [44, 12], [-48, 10]], gradLin(ctx, -52, -12, 50, 12, [[0, '#4c5658'], [0.45, '#8c9698'], [0.82, '#c2cac8'], [1, '#e8e4d2']]), true, 0.75);
  fillShape(ctx, [[-40, -8], [-18, -20], [12, -18], [28, -6], [16, 8], [-18, 6], [-38, 2]], gradLin(ctx, -40, -20, 28, 8, [[0, '#3c4648'], [0.5, '#7e8a8a'], [0.85, '#c8cfc8'], [1, '#efe8d4']]), true, 0.86);
  ctx.strokeStyle = 'rgba(36,44,46,0.55)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-32, -6);
  ctx.quadraticCurveTo(-8, -14, 20, -6);
  ctx.stroke();
  // pillow
  fillShape(ctx, [[32, -16], [56, -18], [60, -6], [38, -4]], gradLin(ctx, 32, -18, 60, -4, [[0, '#707c7e'], [0.5, '#c2cac8'], [1, '#f0ead8']]), true, 0.85);
  ctx.restore();
  // the lone lantern left on the pier (the warm dot in the cold)
  paintLantern(ctx, 804, 610, 0.94, { glow: 1.0, seed: 14 });
  paintReflection(ctx, { x: 804, y: 636, w: 42, h: 84, color: '#ffc478', color2: '#ffe4b8', alpha: 0.52, seed: 17, dashes: 24 });
  // med box / tipped crate
  paintCrate(ctx, 542, 584, 44, 34, { tone: 'grey', rim: '#c2d1d6', seed: 12 });
  // pier warm pool reflection
  softEllipse(ctx, 788, 608, 86, 18, '#ffc478', 0.42, 'screen');
  ctx.restore();

  // rain-veiled mist over the pier / island base
  mistBand(ctx, horizonY + 50, 38, '#93a5ae', 0.4, 'screen');
  mistBand(ctx, horizonY + 96, 44, '#7f929c', 0.32, 'screen');

  // wake from our boat heading away from the station (lower right → left)
  paintWake(ctx, { x0: 1140, y0: 706, x1: 740, y1: 640, w0: 120, w1: 260, seed: 57, color: '#dfe6e6', alpha: 0.54, warm: '#c6d3d8', streaks: 140 });
  softEllipse(ctx, 980, 716, 280, 34, '#060d12', 0.52, 'source-over');

  // ---- boat deck foreground right: wet planks, rail, cabin edge
  // custom foreground: gunwale/rail running diagonally from centre to right
  paintWoodSurface(ctx, {
    farX0: 880, farX1: 1600, farY: 742, nearX0: 460, nearX1: 2040, nearY: 980,
    cols: 8, rows: 6, seed: 62,
    base: '#3e3d3b', baseAlt: '#4e4b47', dark: '#0f1214', grain: '#0a0c0d', gap: '#070909', highlight: '#c7d3d8',
    rowPower: 1.6, grainAlpha: 0.22, tone: 0.96,
  });
  paintSheen(ctx, { x: 900, y: 740, w: 720, h: 240, color: '#9fb6c0', alpha: 0.2 });
  paintSheen(ctx, { x: 1360, y: 700, w: 340, h: 280, color: '#ffc47e', alpha: 0.26 });
  // puddle with rain rings on the deck
  paintPuddle(ctx, { x: 1210, y: 838, rx: 110, ry: 24, seed: 64, dark: '#0b1114', sky: '#9fb3bb', warm: '#ffcf94', warmX: 1450, rings: 3, alpha: 0.62, highlight: '#d2dde0' });

  // steel stern rail (diagonal) + cabin edge on the far right
  const railAt = (x: number): number => 690 - (x - 880) * 0.115;
  const gwAt = (x: number): number => 742 - (x - 880) * 0.1;
  for (const x of [940, 1120, 1320, 1500]) {
    const yT = railAt(x), yB = gwAt(x) + 4;
    ctx.fillStyle = gradLin(ctx, x - 5, 0, x + 5, 0, [[0, '#141a1c'], [0.42, '#5e6a6c'], [0.68, '#c2d0d4'], [1, '#242c2e']]);
    roundRect(ctx, x - 5, yT, 10, yB - yT, 3);
    ctx.fill();
  }
  ctx.strokeStyle = gradLin(ctx, 0, 660, 0, 700, [[0, '#d6e1e4'], [0.34, '#8fa2a8'], [0.68, '#454e50'], [1, '#1c2224']]);
  ctx.lineWidth = 10;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(900, railAt(900));
  ctx.lineTo(1600, railAt(1600));
  ctx.stroke();
  ctx.strokeStyle = 'rgba(232,242,244,0.72)';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(912, railAt(912) - 3.2);
  ctx.lineTo(1600, railAt(1600) - 3.2);
  ctx.stroke();
  // teak gunwale
  ctx.beginPath();
  ctx.moveTo(860, gwAt(860) - 6);
  ctx.lineTo(1600, gwAt(1600) - 6);
  ctx.lineTo(1600, gwAt(1600) + 22);
  ctx.lineTo(860, gwAt(860) + 20);
  ctx.closePath();
  ctx.fillStyle = gradLin(ctx, 0, 700, 0, 780, [[0, '#7c888a'], [0.2, '#454d4f'], [0.68, '#2c2117'], [1, '#100d0a']]);
  ctx.fill();
  ctx.strokeStyle = 'rgba(198,212,216,0.6)';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(868, gwAt(868) - 5);
  ctx.lineTo(1600, gwAt(1600) - 5);
  ctx.stroke();
  // cabin edge far right with warm window (the evacuees are safe inside)
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(1452, 452);
  ctx.lineTo(1600, 420);
  ctx.lineTo(1600, 900);
  ctx.lineTo(1436, 900);
  ctx.lineTo(1448, 620);
  ctx.closePath();
  ctx.fillStyle = gradLin(ctx, 1440, 0, 1600, 0, [[0, '#2a3638'], [0.32, '#1b272a'], [0.72, '#101a1c'], [1, '#0a1214']]);
  ctx.fill();
  // roof
  ctx.fillStyle = '#10181a';
  ctx.beginPath();
  ctx.moveTo(1430, 420);
  ctx.lineTo(1600, 388);
  ctx.lineTo(1600, 424);
  ctx.lineTo(1444, 458);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(174,192,198,0.55)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(1432, 420);
  ctx.lineTo(1600, 388);
  ctx.stroke();
  // warm window
  ctx.fillStyle = '#141a1b';
  roundRect(ctx, 1472, 500, 134, 164, 11);
  ctx.fill();
  roundRect(ctx, 1484, 512, 110, 140, 6);
  ctx.fillStyle = gradRad(ctx, 1524, 560, 6, 130, [[0, '#f6d8a2'], [0.4, '#dba966'], [0.78, '#96693a'], [1, '#42301e']]);
  ctx.fill();
  ctx.save();
  roundRect(ctx, 1484, 512, 110, 140, 6);
  ctx.clip();
  // seated survivors inside (silhouettes: one bandaged head, one wrapped in a blanket)
  const sil = (sx: number, sy: number, sr: number, bandage: boolean): void => {
    ctx.fillStyle = 'rgba(52,32,18,0.94)';
    ctx.beginPath();
    ctx.ellipse(sx, sy, sr * 0.9, sr, 0, 0, TAU);
    ctx.fill();
    fillShape(ctx, [[sx - sr * 1.75, sy + sr * 3.2], [sx - sr * 1.4, sy + sr * 0.9], [sx + sr * 1.4, sy + sr * 0.9], [sx + sr * 1.75, sy + sr * 3.2]], 'rgba(48,30,16,0.95)', true, 0.8);
    if (bandage) {
      fillShape(ctx, [[sx - sr, sy - sr * 0.95], [sx + sr * 0.9, sy - sr * 1.05], [sx + sr, sy - sr * 0.35], [sx - sr * 0.9, sy - sr * 0.25]], 'rgba(232,222,198,0.9)', true, 0.7);
    }
    ctx.strokeStyle = 'rgba(255,228,174,0.85)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(sx + sr * 0.12, sy - sr * 0.08, sr * 0.9, -1.0, 0.5);
    ctx.stroke();
  };
  sil(1518, 590, 11, true);
  sil(1552, 612, 12, false);
  // hanging lamp inside
  glow(ctx, 1548, 536, 30, '#fff3c8', 0.8, 'screen');
  ctx.fillStyle = 'rgba(255,246,214,0.95)';
  ctx.beginPath();
  ctx.arc(1548, 536, 4, 0, TAU);
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = '#0e1416';
  ctx.fillRect(1536, 512, 7, 140);
  ctx.fillRect(1484, 578, 110, 6);
  glow(ctx, 1540, 584, 200, '#ffc47e', 0.34, 'screen');
  // hanging lantern on the cabin corner
  paintLantern(ctx, 1450, 512, 0.92, { glow: 0.7, seed: 21 });
  // life ring
  ctx.save();
  ctx.translate(1524, 760);
  ctx.scale(0.9, 1);
  softEllipse(ctx, 6, 8, 52, 52, '#000000', 0.5);
  ctx.lineWidth = 15;
  ctx.strokeStyle = '#a9552c';
  ctx.beginPath();
  ctx.arc(0, 0, 32, 0, TAU);
  ctx.stroke();
  ctx.strokeStyle = '#c7c9c2';
  for (const a of [0.15, Math.PI / 2 + 0.15, Math.PI + 0.15, Math.PI * 1.5 + 0.15]) {
    ctx.beginPath();
    ctx.arc(0, 0, 32, a - 0.2, a + 0.2);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(0,0,0,0.4)';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(0, 0, 39, -0.3, 1.4);
  ctx.stroke();
  ctx.restore();
  ctx.restore();

  // ---- Sattler at the stern rail, back 3/4, looking back at the dark island
  drawSattlerBack(ctx, 1104, 880, 1.06);

  // ---- rain, splashes, mist, grade
  paintMist(ctx, { horizonY: horizonY + 80, seed: 68, color: '#8fa1aa', alpha: 0.24, bands: 4, warm: '#c6d0d2', warmX: 1200 });
  paintSplashes(ctx, { seed: 74, count: 120, y0: 620, y1: 890, x0: 520, x1: 1600, color: '#d5dfe2', alpha: 0.34 });
  paintRain(ctx, {
    seed: 84, strength: 1.02, slant: 0.24, color: '#c6d2d8', brightColor: '#eaf0f0',
    backlit: [{ x: 792, y: 590, r: 140, color: '#ffd8a2', intensity: 0.5 }, { x: 1500, y: 580, r: 240, color: '#ffcf94', intensity: 0.35 }, { x: 1260, y: 400, r: 300, color: '#d5dfe2', intensity: 0.4 }],
  });
  paintVignette(ctx, { strength: 0.6, warm: 0.05, cool: 0.26, centerX: 0.6, centerY: 0.44 });
  paintTextScrim(ctx, { left: 0.62, bottom: 0.54, top: 0.12, stop: 0.46 });
  paintGrain(ctx, 0.15, 2201);
  void rnd;
}

/** Sattler from the back 3/4 at the stern rail, looking back over her shoulder toward the island. */
function drawSattlerBack(ctx: Ctx, x: number, y: number, s: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  softEllipse(ctx, 8, 4, 86, 16, '#030608', 0.72, 'source-over');
  // legs (cut by deck shadow) — she stands at the rail, weight on one leg
  strokeLimb(ctx, [[-22, -180], [-30, -92], [-38, -20]], 48, gradLin(ctx, -60, -180, 6, -18, [[0, '#0a0e11'], [0.45, '#232727'], [0.82, '#4e4e42'], [1, '#b09a70']]), '#ffd49a', 1, 0.36);
  strokeLimb(ctx, [[24, -180], [32, -96], [40, -18]], 50, gradLin(ctx, 2, -182, 64, -16, [[0, '#0e1215'], [0.42, '#2c3030'], [0.78, '#6a6654'], [1, '#e8c48e']]), '#ffd49a', 1, 0.62);
  fillShape(ctx, [[-66, -24], [-24, -30], [-8, -2], [-72, 6], [-78, -8]], gradLin(ctx, -78, -28, -10, 4, [[0, '#0c0a08'], [0.48, '#2e2216'], [0.84, '#805a34'], [1, '#e8bc80']]), true, 0.7);
  fillShape(ctx, [[16, -26], [60, -26], [78, 2], [12, 6], [2, -8]], gradLin(ctx, 8, -26, 78, 4, [[0, '#0c0a08'], [0.46, '#2e2216'], [0.82, '#8e6438'], [1, '#f4cc94']]), true, 0.7);

  // back / torso: olive field vest over khaki shirt, turned slightly toward the island (left)
  const khaki = '#8a744c', khakiSh = '#3e3424', khakiLit = '#c9a870';
  fillShape(ctx, [[-64, -296], [-42, -330], [0, -338], [44, -326], [66, -292], [68, -212], [52, -166], [4, -156], [-48, -164], [-68, -208], [-70, -264]], gradLin(ctx, -70, -330, 70, -160, [[0, '#13181c'], [0.32, '#332c20'], [0.64, khaki], [0.86, khakiLit], [1, '#e8cc9a']]), true, 0.82);
  // vest back panel
  fillShape(ctx, [[-58, -294], [-36, -326], [4, -334], [42, -322], [62, -290], [64, -224], [48, -176], [0, -166], [-46, -174], [-64, -214], [-66, -264]], gradLin(ctx, -66, -324, 66, -164, [[0, '#141a14'], [0.4, '#32382a'], [0.76, '#5c5e42'], [0.92, '#98905e'], [1, '#d8c088']]), true, 0.82);
  // vest yoke seam + back strap
  ctx.strokeStyle = 'rgba(10,12,8,0.62)';
  ctx.lineWidth = 2.8;
  ctx.beginPath();
  ctx.moveTo(-46, -290);
  ctx.quadraticCurveTo(0, -302, 48, -288);
  ctx.stroke();
  fillShape(ctx, [[-48, -268], [46, -264], [46, -250], [-48, -254]], '#22281c', true, 0.4);
  // centre back seam
  inkLine(ctx, [[0, -300], [0, -244], [2, -170]], 'rgba(10,12,8,0.56)', 2.4);
  // folds
  const rnd = makeRng(559);
  for (let i = 0; i < 8; i++) {
    const fx = -46 + rnd() * 92, fy = -262 + rnd() * 76;
    ctx.strokeStyle = rgba('#0e100c', 0.32 + rnd() * 0.22);
    ctx.lineWidth = 2.4 + rnd() * 2.2;
    ctx.beginPath();
    ctx.moveTo(fx, fy);
    ctx.quadraticCurveTo(fx + 8, fy + 16, fx + 2 + rnd() * 9, fy + 34);
    ctx.stroke();
  }
  // rolled sleeve shoulder (her right shoulder is on screen-left, turned toward the island)
  ctx.fillStyle = '#c9ac78';
  fillShape(ctx, [[-66, -292], [-44, -318], [-28, -304], [-48, -278]], '#bca06c', true, 0.7);

  // med bag strap across the back + bag at her right hip (screen-right)
  ctx.strokeStyle = '#26261e';
  ctx.lineWidth = 14;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-38, -314);
  ctx.quadraticCurveTo(4, -250, 44, -190);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(214,182,118,0.62)';
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.moveTo(-36, -310);
  ctx.quadraticCurveTo(6, -248, 44, -192);
  ctx.stroke();
  // bag at hip
  fillShape(ctx, [[42, -196], [86, -200], [96, -162], [88, -128], [46, -132], [36, -164]], gradLin(ctx, 36, -200, 96, -130, [[0, '#161c14'], [0.42, '#35402c'], [0.8, '#6e6e46'], [1, '#d8c48c']]), true, 0.82);
  fillShape(ctx, [[42, -196], [86, -200], [90, -172], [68, -164], [40, -172]], gradLin(ctx, 40, -200, 90, -166, [[0, '#141a12'], [0.5, '#3c4830'], [0.86, '#808052'], [1, '#ecd49c']]), true, 0.8);
  // cross on the back flap edge
  ctx.fillStyle = '#c4552f';
  roundRect(ctx, 60, -154, 8, 20, 1.5);
  ctx.fill();
  roundRect(ctx, 54, -148, 20, 8, 1.5);
  ctx.fill();
  // cool sky rim on her right side / warm cabin light from the right
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  ctx.strokeStyle = 'rgba(214,226,232,0.7)';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(44, -326);
  ctx.quadraticCurveTo(68, -292, 68, -214);
  ctx.stroke();
  softEllipse(ctx, 64, -260, 56, 92, '#ffc47e', 0.44, 'screen');
  ctx.restore();

  // neck / collar
  fillShape(ctx, [[-22, -350], [20, -350], [26, -306], [-24, -306]], gradLin(ctx, -22, -350, 26, -306, [[0, '#4a3020'], [0.55, '#9a6c4a'], [1, '#e0b080']]), true, 0.7);
  fillShape(ctx, [[-38, -340], [-4, -314], [-24, -292], [-50, -318]], gradLin(ctx, -50, -340, -4, -292, [[0, '#1a1e1a'], [0.6, '#4e4632'], [1, '#9a8458']]), true, 0.7);
  fillShape(ctx, [[-4, -340], [28, -320], [8, -294], [-22, -316]], gradLin(ctx, -22, -340, 28, -294, [[0, '#4e4632'], [0.65, '#9a8458'], [1, '#d8bc88']]), true, 0.7);

  // head in profile, facing left (looking back at the island), ponytail streaming right
  drawHeadProfile(ctx, {
    x: -14, y: -384, r: 31, dir: -1, light: 1, tilt: 0.04,
    skin: '#966246', skinLit: '#e2ac7a', skinShade: '#4a2c1c',
    hair: '#44301f', hairLit: '#9a6a3c', hairStyle: 'ponytail',
    mood: 'weary', rim: '#ffd8a2', rimAlpha: 0.86, seed: 21, sweat: 0.9,
  });

  // left hand resting on the wet steel rail (screen-left)
  strokeLimb(ctx, [[-58, -292], [-82, -240], [-92, -202]], 42, gradLin(ctx, -108, -294, -44, -188, [[0, '#12161a'], [0.42, khakiSh], [0.82, khaki], [1, '#d0ac7a']]), '#b9ccd4', 1, 0.56);
  drawHand(ctx, -94, -190, 30, 0.36, { skin: '#966246', skinLit: '#e8b482', skinShade: '#4a2c1c', grip: 0.72, light: 1, seed: 17 });
  // right arm hanging, hand loose near the bag
  strokeLimb(ctx, [[56, -290], [74, -236], [72, -186]], 42, gradLin(ctx, 46, -292, 96, -180, [[0, '#181c20'], [0.42, khakiSh], [0.82, khaki], [1, '#f0d09a']]), '#b9ccd4', 1, 0.66);
  drawHand(ctx, 70, -168, 29, 0.12, { skin: '#bc815c', skinLit: '#f2c08e', skinShade: '#6a4028', grip: 0.3, light: 1, seed: 19 });

  ctx.restore();
}

/* ============================================================================
 * 9g. Malcolm pair — evidence, chaos equations, notebook, pages, figure, scenes
 * ========================================================================== */

/** Original chaos attractor (de Jong / Clifford-style map) drawn as chalk or ink dots. */
function paintAttractor(ctx: Ctx, cx: number, cy: number, sx: number, sy: number, color: string, alpha: number, seed = 1, n = 1300, dot = 1.1): void {
  const rnd = makeRng(seed + 7);
  let x = 0.1 + rnd() * 0.1, y = 0.1 + rnd() * 0.1;
  const a = 1.4 + (rnd() - 0.5) * 0.24, b = -2.3 + (rnd() - 0.5) * 0.3, c = 2.4 + (rnd() - 0.5) * 0.3, d = -2.1 + (rnd() - 0.5) * 0.24;
  ctx.save();
  ctx.fillStyle = color;
  for (let i = 0; i < n; i++) {
    const nx = (Math.sin(a * y) - Math.cos(b * x)) * 0.5;
    const ny = (Math.sin(c * x) - Math.cos(d * y)) * 0.5;
    x = nx; y = ny;
    if (i > 40) {
      const px = cx + x * sx, py = cy + y * sy;
      ctx.globalAlpha = alpha * (0.4 + rnd() * 0.6);
      ctx.beginPath();
      ctx.arc(px, py, dot * (0.6 + rnd() * 0.8), 0, TAU);
      ctx.fill();
    }
  }
  ctx.restore();
}

/** Original logistic-map bifurcation diagram (r → x) drawn in chalk / ink. */
function paintBifurcation(ctx: Ctx, x0: number, y0: number, w: number, h: number, color: string, alpha: number, n = 520): void {
  ctx.save();
  ctx.fillStyle = color;
  ctx.strokeStyle = color;
  for (let i = 0; i < n; i++) {
    const r = 2.6 + (i / n) * 1.4;
    let x = 0.37;
    for (let k = 0; k < 42; k++) x = r * x * (1 - x);
    for (let k = 0; k < 26; k++) {
      x = r * x * (1 - x);
      const px = x0 + ((r - 2.6) / 1.4) * w;
      const py = y0 + h - x * h;
      ctx.globalAlpha = alpha * (0.4 + (k / 26) * 0.6);
      ctx.fillRect(px, py, Math.max(1, w / n * 0.9), 1.4);
    }
  }
  ctx.restore();
}

/** Dark field slate/blackboard with original chaos equations, attractor and bifurcation diagram. */
function paintChaosBoard(ctx: Ctx, x: number, y: number, w: number, h: number, rot: number, o?: { chalk?: string; glow?: number }): void {
  const chalk = o?.chalk ?? '#f0e6cc';
  const rnd = makeRng(331);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  // shadow
  softEllipse(ctx, 10, h * 0.92, w * 0.62, h * 0.16, '#020506', 0.62, 'source-over');
  // wooden frame
  ctx.fillStyle = gradLin(ctx, 0, 0, w, h, [[0, '#3a2c1c'], [0.4, '#6e5230'], [0.78, '#b98a4e'], [1, '#f4cc8e']]);
  roundRect(ctx, -10, -10, w + 20, h + 20, 6);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,220,170,0.66)';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(4, -9);
  ctx.lineTo(w - 8, -9);
  ctx.stroke();
  // slate
  ctx.fillStyle = gradLin(ctx, 0, 0, w * 0.4, h, [[0, '#1b2528'], [0.42, '#121b1e'], [0.8, '#0c1315'], [1, '#0a1012']]);
  roundRect(ctx, 0, 0, w, h, 3);
  ctx.fill();
  // slate chalk dust
  for (let i = 0; i < 46; i++) {
    softEllipse(ctx, rnd() * w, rnd() * h, 18 + rnd() * 40, 6 + rnd() * 14, '#cfd8d4', 0.025 + rnd() * 0.035, 'screen');
  }
  // chalk border
  ctx.strokeStyle = rgba(chalk, 0.36);
  ctx.lineWidth = 2;
  roundRect(ctx, 10, 10, w - 20, h - 20, 2);
  ctx.stroke();
  // title
  ctx.fillStyle = rgba(chalk, 0.9);
  ctx.font = 'italic 600 17px Georgia, "Songti SC", serif';
  ctx.fillText('ORDER  /  CHAOS', 24, 40);
  ctx.strokeStyle = rgba(chalk, 0.6);
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(24, 48);
  ctx.lineTo(166, 48);
  ctx.stroke();
  // equations (left column)
  ctx.font = 'italic 14px Georgia, "Songti SC", serif';
  const eqs: Array<[string, number, number, number]> = [
    ['xₙ₊₁ = r xₙ(1−xₙ)', 24, 76, 0.92],
    ['r → 3.57', 24, 99, 0.82],
    ['λ > 0', 24, 122, 0.86],
    ['Δx₀ ≠ 0 ⇒ ?', 24, 145, 0.88],
  ];
  for (const [t, ex, ey, ea] of eqs) {
    ctx.fillStyle = rgba(chalk, ea);
    ctx.fillText(t, ex, ey);
  }
  // order → chaos arrow
  ctx.strokeStyle = rgba(chalk, 0.74);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(26, 160);
  ctx.lineTo(142, 160);
  ctx.lineTo(133, 154);
  ctx.moveTo(142, 160);
  ctx.lineTo(133, 166);
  ctx.stroke();
  ctx.font = 'italic 10.5px Georgia, serif';
  ctx.fillStyle = rgba(chalk, 0.68);
  ctx.fillText('stable', 26, 175);
  ctx.fillText('chaos', 112, 175);
  // bifurcation diagram lower-left
  paintBifurcation(ctx, 26, h * 0.75, w * 0.44, h * 0.19, rgba(chalk, 0.82), 0.76, 360);
  ctx.strokeStyle = rgba(chalk, 0.56);
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(26, h * 0.75);
  ctx.lineTo(26, h * 0.94);
  ctx.lineTo(26 + w * 0.44, h * 0.94);
  ctx.stroke();
  ctx.font = 'italic 11px Georgia, serif';
  ctx.fillStyle = rgba(chalk, 0.62);
  ctx.fillText('r', 26 + w * 0.44 + 5, h * 0.94 + 2);
  ctx.fillText('x', 17, h * 0.75 - 2);
  // attractor upper-right (clear of the equations)
  paintAttractor(ctx, w - 42, 112, 30, 38, rgba(chalk, 0.88), 0.84, 17, 1700, 1.05);
  ctx.font = 'italic 9px Georgia, serif';
  ctx.fillStyle = rgba(chalk, 0.56);
  ctx.fillText('attractor', w - 66, 164);
  // date
  ctx.font = 'italic 600 11px Georgia, serif';
  ctx.fillStyle = rgba(chalk, 0.62);
  ctx.fillText('06 · 11', w - 62, h - 22);
  // warm sun rim on the board's right edge
  ctx.strokeStyle = 'rgba(255,210,150,0.6)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(w + 9, 8);
  ctx.lineTo(w + 9, h - 8);
  ctx.stroke();
  ctx.restore();
}

/** Open field notebook with handwritten equations, bifurcation sketch and an attractor. */
function paintNotebook(ctx: Ctx, x: number, y: number, w: number, h: number, rot: number, o?: { tone?: 'warm' | 'grey'; seed?: number }): void {
  const warm = (o?.tone ?? 'warm') === 'warm';
  const rnd = makeRng((o?.seed ?? 7) + 13);
  const ink = warm ? '#2e2a22' : '#262c30';
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  // shadow
  softEllipse(ctx, w * 0.52, h * 0.62, w * 0.62, h * 0.46, '#020405', 0.62, 'source-over');
  // cover edge
  ctx.fillStyle = warm ? '#5a3c24' : '#2c3438';
  roundRect(ctx, -8, -6, w + 16, h + 14, 5);
  ctx.fill();
  // pages (two-page spread)
  const pg = (px: number, pw: number, tone: number): void => {
    fillShape(ctx, [[px, 4], [px + pw, 0], [px + pw + 2, h - 3], [px + 2, h + 2]], warm
      ? gradLin(ctx, px, 0, px + pw, h, [[0, '#d8c39a'], [0.4, '#f0e0bc'], [0.8, '#fff3d2'], [1, '#e8d4a8']])
      : gradLin(ctx, px, 0, px + pw, h, [[0, '#9aa2a0'], [0.4, '#c9cec8'], [0.8, '#ecebe0'], [1, '#c2c8c2']]), true, 0.12);
    void tone;
  };
  pg(0, w * 0.5, 0);
  pg(w * 0.5, w * 0.5, 1);
  // page stack edge
  ctx.fillStyle = warm ? '#c2a878' : '#8a9290';
  ctx.fillRect(2, h - 2, w - 4, 4);
  // gutter shadow
  ctx.fillStyle = gradLin(ctx, w * 0.5 - 16, 0, w * 0.5 + 16, 0, [[0, 'rgba(40,28,16,0)'], [0.5, 'rgba(40,28,16,0.42)'], [1, 'rgba(40,28,16,0)']]);
  ctx.fillRect(w * 0.5 - 16, 0, 32, h);
  // ruled lines
  ctx.strokeStyle = rgba(ink, 0.16);
  ctx.lineWidth = 1;
  for (let i = 0; i < 9; i++) {
    const ly = 16 + i * ((h - 26) / 8);
    ctx.beginPath();
    ctx.moveTo(12, ly);
    ctx.lineTo(w * 0.46, ly - 2);
    ctx.moveTo(w * 0.54, ly - 2);
    ctx.lineTo(w - 12, ly);
    ctx.stroke();
  }
  // left page: handwritten notes + attractor
  ctx.strokeStyle = rgba(ink, 0.74);
  ctx.lineWidth = 1.6;
  for (let i = 0; i < 6; i++) {
    const ly = 20 + i * 11;
    ctx.beginPath();
    ctx.moveTo(14, ly);
    ctx.bezierCurveTo(30, ly - 4, 40, ly + 4, 56, ly - 1);
    ctx.bezierCurveTo(68, ly - 4, 78, ly + 2, 88 + rnd() * 14, ly);
    ctx.stroke();
  }
  ctx.font = 'italic 600 12px Georgia, serif';
  ctx.fillStyle = rgba(ink, 0.86);
  ctx.fillText('xₙ₊₁ = r xₙ(1−xₙ)', 16, 92);
  ctx.fillText('λ > 0', 16, 106);
  paintAttractor(ctx, w * 0.26, h * 0.69, w * 0.1, h * 0.13, rgba(ink, 0.82), 0.8, 23, 700, 0.9);
  // right page: bifurcation diagram + scribbles
  paintBifurcation(ctx, w * 0.56, h * 0.14, w * 0.36, h * 0.34, rgba(ink, 0.86), 0.78, 260);
  ctx.strokeStyle = rgba(ink, 0.74);
  ctx.lineWidth = 1.6;
  for (let i = 0; i < 4; i++) {
    const ly = h * 0.58 + i * 10;
    ctx.beginPath();
    ctx.moveTo(w * 0.56, ly);
    ctx.bezierCurveTo(w * 0.62, ly - 4, w * 0.68, ly + 4, w * 0.74 + rnd() * 20, ly - 1);
    ctx.stroke();
  }
  // margin ring marks
  ctx.fillStyle = rgba(ink, 0.3);
  for (const rx of [w * 0.47, w * 0.53]) {
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.arc(rx, 22 + i * (h - 40) / 3.4, 2.4, 0, TAU);
      ctx.fill();
    }
  }
  // warm highlight edge & wet sheen
  ctx.strokeStyle = warm ? 'rgba(255,236,196,0.85)' : 'rgba(220,228,228,0.6)';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(w * 0.2, 2);
  ctx.lineTo(w - 3, 1);
  ctx.stroke();
  softEllipse(ctx, w * 0.7, h * 0.35, w * 0.25, h * 0.3, warm ? '#fff0c8' : '#e8eeee', 0.26, 'screen');
  ctx.restore();
}

/** Handheld cassette recorder with glowing REC LED, speaker grille and piano keys. */
function paintRecorder(ctx: Ctx, x: number, y: number, s: number, rot: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.scale(s, s);
  softEllipse(ctx, 4, 36, 62, 12, '#020405', 0.66, 'source-over');
  // body
  ctx.fillStyle = gradLin(ctx, -54, -32, 54, 36, [[0, '#1a1d1e'], [0.35, '#3c4244'], [0.68, '#5e6668'], [1, '#23282a']]);
  roundRect(ctx, -56, -34, 112, 68, 7);
  ctx.fill();
  // top edge highlight
  ctx.strokeStyle = 'rgba(255,224,176,0.75)';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(-50, -33);
  ctx.lineTo(46, -33);
  ctx.stroke();
  // speaker grille
  ctx.fillStyle = '#141819';
  roundRect(ctx, -48, -26, 42, 44, 4);
  ctx.fill();
  ctx.fillStyle = 'rgba(190,200,198,0.42)';
  for (let i = 0; i < 6; i++) {
    for (let k = 0; k < 8; k++) {
      ctx.beginPath();
      ctx.arc(-42 + i * 6.4, -20 + k * 5, 1.4, 0, TAU);
      ctx.fill();
    }
  }
  // cassette window
  ctx.fillStyle = '#0c0f10';
  roundRect(ctx, -2, -26, 50, 28, 4);
  ctx.fill();
  ctx.fillStyle = '#d9cfb4';
  roundRect(ctx, 2, -22, 42, 15, 2);
  ctx.fill();
  ctx.fillStyle = '#22201c';
  ctx.beginPath();
  ctx.arc(14, -14, 5, 0, TAU);
  ctx.arc(32, -14, 5, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#c9b890';
  ctx.beginPath();
  ctx.arc(14, -14, 1.8, 0, TAU);
  ctx.arc(32, -14, 1.8, 0, TAU);
  ctx.fill();
  // piano keys
  for (let i = 0; i < 5; i++) {
    ctx.fillStyle = i === 0 ? '#d9d2c0' : '#b9b4a6';
    roundRect(ctx, 2 + i * 11, 8, 8.6, 14, 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.fillRect(2 + i * 11, 18, 8.6, 3);
  }
  // REC LED
  ctx.fillStyle = '#ff5a3c';
  ctx.beginPath();
  ctx.arc(46, 22, 3.6, 0, TAU);
  ctx.fill();
  glow(ctx, 46, 22, 26, '#ff5a3c', 0.9, 'screen');
  ctx.fillStyle = '#fff3ea';
  ctx.beginPath();
  ctx.arc(45, 21, 1.3, 0, TAU);
  ctx.fill();
  // small label
  ctx.fillStyle = 'rgba(236,226,204,0.8)';
  ctx.font = '700 7.5px "Helvetica Neue", sans-serif';
  ctx.fillText('REC', 34, 31);
  // wet glint
  ctx.strokeStyle = 'rgba(255,228,186,0.6)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(36, -31);
  ctx.quadraticCurveTo(56, -28, 55, -4);
  ctx.stroke();
  ctx.restore();
}

/** Compact cassette tape with an original handwritten label. */
function paintCassette(ctx: Ctx, x: number, y: number, s: number, rot: number, o?: { label?: string; warm?: boolean; seed?: number }): void {
  const warm = o?.warm ?? true;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.scale(s, s);
  softEllipse(ctx, 4, 26, 52, 10, '#020405', 0.6, 'source-over');
  // shell
  ctx.fillStyle = gradLin(ctx, -44, -26, 44, 26, warm ? [[0, '#2a2520'], [0.4, '#5e5142'], [0.78, '#a98a5c'], [1, '#e8c48a']] : [[0, '#191d1e'], [0.45, '#3a4244'], [0.8, '#6e787a'], [1, '#aab6ba']]);
  roundRect(ctx, -44, -27, 88, 54, 5);
  ctx.fill();
  // label
  ctx.fillStyle = warm ? '#efe2c4' : '#d2d6d2';
  roundRect(ctx, -38, -23, 76, 34, 2);
  ctx.fill();
  ctx.fillStyle = warm ? '#b8482e' : '#7a5a52';
  ctx.fillRect(-38, -23, 76, 8);
  ctx.fillStyle = '#f6ecd4';
  ctx.font = '700 7px "Helvetica Neue", sans-serif';
  ctx.fillText('EVIDENCE', -34, -16.6);
  ctx.fillStyle = '#2a251e';
  ctx.font = 'italic 600 9.5px Georgia, serif';
  ctx.fillText(o?.label ?? '06.11  FIELD LOG', -34, -4);
  ctx.strokeStyle = 'rgba(42,37,30,0.55)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(-34, 1);
  ctx.lineTo(28, 1);
  ctx.stroke();
  // reel windows
  ctx.fillStyle = '#1a1816';
  ctx.beginPath();
  ctx.arc(-17, 10, 7.4, 0, TAU);
  ctx.arc(17, 10, 7.4, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#efe4c8';
  ctx.beginPath();
  ctx.arc(-17, 10, 3, 0, TAU);
  ctx.arc(17, 10, 3, 0, TAU);
  ctx.fill();
  // screws
  ctx.fillStyle = '#9a8a6c';
  for (const [sx, sy] of [[-39, 22], [39, 22], [0, 25]] as Array<[number, number]>) {
    ctx.beginPath();
    ctx.arc(sx, sy, 1.6, 0, TAU);
    ctx.fill();
  }
  // warm rim / wet sheen
  ctx.strokeStyle = warm ? 'rgba(255,226,176,0.8)' : 'rgba(212,224,228,0.6)';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(-36, -26);
  ctx.lineTo(36, -26);
  ctx.stroke();
  softEllipse(ctx, 10, -12, 30, 10, '#fff0c8', 0.22, 'screen');
  ctx.restore();
}

/** Loose sheet of notebook paper (flying, soaked, or lying on the deck) with equations/attractor. */
function paintPage(ctx: Ctx, x: number, y: number, w: number, h: number, rot: number, o: {
  seed?: number; warm?: boolean; alpha?: number; sketch?: 'attractor' | 'bifurcation' | 'notes' | 'graph'; blur?: number; wet?: boolean;
}): void {
  const warm = o?.warm ?? false;
  const rnd = makeRng((o?.seed ?? 5) + 29);
  const ink = warm ? '#3a3022' : '#2a3236';
  const alpha = o?.alpha ?? 1;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(x, y);
  ctx.rotate(rot);
  // soft shadow below-right
  softEllipse(ctx, w * 0.16, h * 0.24, w * 0.62, h * 0.56, '#020405', 0.4, 'source-over');
  // paper (slightly curled corners)
  const curl = w * 0.06;
  const pts: Pt[] = [[-w / 2, -h / 2], [w / 2 - curl, -h / 2], [w / 2, -h / 2 + curl], [w / 2 + 3, h / 2 - 4], [w / 2 - curl * 1.3, h / 2 + 4], [-w / 2 + 2, h / 2 + 2], [-w / 2 - 3, -h / 2 + 6]];
  fillShape(ctx, pts, warm
    ? gradLin(ctx, -w / 2, -h / 2, w / 2, h / 2, [[0, '#d9c59c'], [0.4, '#f4e6c2'], [0.78, '#fff6dc'], [1, '#e6d2a6']])
    : gradLin(ctx, -w / 2, -h / 2, w / 2, h / 2, [[0, '#6e7b7e'], [0.38, '#9faaa9'], [0.76, '#cdd2cc'], [1, '#8e9b9c']]), true, 0.35);
  // ruled lines
  ctx.strokeStyle = rgba(ink, 0.16);
  ctx.lineWidth = 1;
  for (let i = 0; i < 6; i++) {
    const ly = -h * 0.36 + i * (h * 0.13);
    ctx.beginPath();
    ctx.moveTo(-w * 0.4, ly);
    ctx.lineTo(w * 0.38, ly + 1);
    ctx.stroke();
  }
  // content
  const sk = o.sketch ?? 'notes';
  if (sk === 'attractor') {
    paintAttractor(ctx, 0, -h * 0.04, w * 0.29, h * 0.3, rgba(ink, 0.84), 0.82, (o?.seed ?? 5) * 7 + 3, 700, 1.1);
    ctx.font = 'italic 600 11px Georgia, serif';
    ctx.fillStyle = rgba(ink, 0.82);
    ctx.fillText('Δx₀ ≠ 0', -w * 0.38, -h * 0.4);
  } else if (sk === 'bifurcation') {
    paintBifurcation(ctx, -w * 0.36, -h * 0.36, w * 0.72, h * 0.56, rgba(ink, 0.86), 0.84, 190);
    ctx.strokeStyle = rgba(ink, 0.7);
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-w * 0.36, -h * 0.36);
    ctx.lineTo(-w * 0.36, h * 0.24);
    ctx.lineTo(w * 0.38, h * 0.24);
    ctx.stroke();
    ctx.font = 'italic 600 11px Georgia, serif';
    ctx.fillStyle = rgba(ink, 0.84);
    ctx.fillText('r → 3.57', w * 0.04, h * 0.38);
  } else if (sk === 'graph') {
    ctx.strokeStyle = rgba(ink, 0.72);
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-w * 0.36, h * 0.22);
    ctx.lineTo(w * 0.38, h * 0.22);
    ctx.moveTo(-w * 0.36, h * 0.22);
    ctx.lineTo(-w * 0.36, -h * 0.38);
    ctx.stroke();
    // jagged curve
    ctx.strokeStyle = rgba(ink, 0.86);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-w * 0.34, h * 0.18);
    for (let i = 1; i <= 12; i++) {
      ctx.lineTo(-w * 0.34 + (i / 12) * w * 0.68, h * 0.16 - (rnd() * 0.8 + 0.2) * h * 0.46 * Math.sin((i / 12) * Math.PI));
    }
    ctx.stroke();
    ctx.font = 'italic 600 10px Georgia, serif';
    ctx.fillStyle = rgba(ink, 0.84);
    ctx.fillText('t →', w * 0.26, h * 0.36);
  } else {
    ctx.strokeStyle = rgba(ink, 0.74);
    ctx.lineWidth = 1.7;
    for (let i = 0; i < 5; i++) {
      const ly = -h * 0.3 + i * 12;
      ctx.beginPath();
      ctx.moveTo(-w * 0.36, ly);
      ctx.bezierCurveTo(-w * 0.2, ly - 4, -w * 0.05, ly + 4, w * 0.12 + rnd() * w * 0.2, ly - 1);
      ctx.stroke();
    }
    ctx.font = 'italic 600 12px Georgia, serif';
    ctx.fillStyle = rgba(ink, 0.86);
    ctx.fillText('xₙ₊₁ = r xₙ(1−xₙ)', -w * 0.36, h * 0.3);
  }
  // wet sheen / light catch
  ctx.strokeStyle = warm ? 'rgba(255,236,196,0.7)' : 'rgba(228,236,238,0.56)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-w * 0.4, -h * 0.44);
  ctx.lineTo(w * 0.32, -h * 0.47);
  ctx.stroke();
  if (o?.wet) {
    softEllipse(ctx, w * 0.12, h * 0.1, w * 0.34, h * 0.26, '#4a5a60', 0.24, 'source-over');
    ctx.strokeStyle = 'rgba(220,232,236,0.42)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(w * 0.1, h * 0.14, w * 0.22, h * 0.12, 0.2, 0.2, 2.4);
    ctx.stroke();
  }
  ctx.restore();
}

/** Malcolm: dark leather jacket, black shirt, wavy hair, stubble, sunglasses; dawn pose raises a cassette. */
function drawMalcolmDawn(ctx: Ctx, x: number, y: number, s: number): void {
  const rim = '#ffd49a';
  const rnd = makeRng(733);
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  softEllipse(ctx, 8, 4, 82, 15, '#04070a', 0.7, 'source-over');
  // legs: dark jeans + boots, relaxed stance
  strokeLimb(ctx, [[-20, -176], [-30, -96], [-40, -22]], 48, gradLin(ctx, -58, -178, 6, -18, [[0, '#0a0d10'], [0.45, '#22262a'], [0.82, '#4c4c44'], [1, '#c9a878']]), rim, 1, 0.52);
  strokeLimb(ctx, [[24, -176], [36, -98], [46, -20]], 50, gradLin(ctx, 2, -178, 68, -16, [[0, '#0b0e11'], [0.42, '#24282c'], [0.78, '#58564a'], [1, '#f0c890']]), rim, 1, 0.86);
  // boots
  fillShape(ctx, [[-66, -26], [-26, -30], [-10, -2], [-76, 6], [-82, -8]], gradLin(ctx, -82, -28, -12, 4, [[0, '#0b0907'], [0.48, '#2a2018'], [0.84, '#7c5836'], [1, '#eec080']]), true, 0.7);
  fillShape(ctx, [[18, -26], [62, -26], [82, 2], [14, 6], [4, -8]], gradLin(ctx, 8, -26, 82, 4, [[0, '#0b0907'], [0.46, '#2a2018'], [0.82, '#8a623a'], [1, '#f8cc94']]), true, 0.7);

  // torso: dark leather jacket over black shirt, shoulders loose
  const leather = '#2c231d', leatherSh = '#100c0a', leatherLit = '#9a6436';
  fillShape(ctx, [[-60, -294], [-36, -326], [4, -334], [44, -324], [66, -292], [68, -214], [50, -164], [4, -154], [-46, -162], [-66, -208], [-68, -264]], gradLin(ctx, -68, -328, 68, -160, [[0, '#0d0c0b'], [0.32, '#1e1916'], [0.62, leather], [0.86, '#5e4230'], [1, leatherLit]]), true, 0.82);
  // jacket lapels open over black shirt
  fillShape(ctx, [[-58, -294], [-34, -324], [-14, -262], [-20, -196], [-42, -162], [-64, -208], [-66, -260]], gradLin(ctx, -66, -318, -14, -166, [[0, leatherSh], [0.45, '#1c1613'], [0.82, '#4c3626'], [1, '#b47c46']]), true, 0.82);
  fillShape(ctx, [[26, -324], [58, -300], [66, -252], [58, -196], [34, -160], [16, -196], [14, -264]], gradLin(ctx, 14, -322, 66, -164, [[0, '#1c1613'], [0.44, '#3a2c22'], [0.8, '#6e4c2e'], [1, '#f2c07e']]), true, 0.82);
  // black shirt V
  fillShape(ctx, [[-16, -322], [10, -304], [26, -322], [22, -200], [2, -172], [-18, -200]], gradLin(ctx, -16, -322, 26, -172, [[0, '#0a0b0c'], [0.5, '#161719'], [0.82, '#2c2c2c'], [1, '#4a4038']]), true, 0.7);
  // solid dark shirt front (clean V between the leather lapels)
  fillShape(ctx, [[-22, -326], [8, -300], [34, -326], [34, -210], [8, -166], [-28, -210]], gradLin(ctx, -22, -326, 34, -166, [[0, '#090a0b'], [0.5, '#131415'], [0.84, '#232222'], [1, '#3a3530']]), true, 0.7);
  // shirt buttons / chain hint
  ctx.fillStyle = 'rgba(196,176,140,0.72)';
  for (const by of [-292, -264, -234, -204]) {
    ctx.beginPath();
    ctx.arc(4, by, 2.4, 0, TAU);
    ctx.fill();
  }
  // leather folds & shine
  for (let i = 0; i < 7; i++) {
    const fx = -44 + rnd() * 88, fy = -266 + rnd() * 76;
    ctx.strokeStyle = rgba('#0b0908', 0.38 + rnd() * 0.24);
    ctx.lineWidth = 2.4 + rnd() * 2.4;
    ctx.beginPath();
    ctx.moveTo(fx, fy);
    ctx.quadraticCurveTo(fx + 8, fy + 16, fx + 2 + rnd() * 9, fy + 34);
    ctx.stroke();
  }
  // leather wet sheen
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  softEllipse(ctx, 40, -256, 26, 68, '#ffe0b0', 0.24, 'screen');
  ctx.strokeStyle = 'rgba(255,206,146,0.88)';
  ctx.lineWidth = 4.6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(42, -326);
  ctx.quadraticCurveTo(68, -290, 68, -214);
  ctx.quadraticCurveTo(64, -180, 50, -164);
  ctx.stroke();
  ctx.restore();

  // dark undershirt / collar behind the neck, then a compact neck
  fillShape(ctx, [[-26, -344], [28, -344], [32, -296], [-30, -296]], '#0b0c0d', true, 0.6);
  fillShape(ctx, [[-14, -350], [16, -350], [18, -310], [-18, -310]], gradLin(ctx, -14, -350, 18, -310, [[0, '#3a261a'], [0.55, '#8a5e42'], [1, '#d4a272']]), true, 0.7);

  // head: 3/4 facing right toward the dawn, wry smile, sunglasses catching the sunrise
  drawHead(ctx, {
    x: 4, y: -384, r: 32, dir: 1, light: 1, tilt: -0.06,
    skin: '#b47e5a', skinLit: '#f2c08e', skinShade: '#5e3a26',
    hair: '#241c17', hairLit: '#6e5844', hairStyle: 'wavy',
    mood: 'wry', stubble: 0.92, beard: 0.36, age: 0.48, glasses: 'shades',
    iris: '#3d2f25', seed: 7, rim: '#ffd49a', rimAlpha: 0.94, sweat: 0.55, shadow: 0.1,
  });

  // left arm (screen-left) bent, holding the dossier/notebook against his chest
  strokeLimb(ctx, [[-58, -290], [-70, -238], [-46, -206]], 42, gradLin(ctx, -86, -292, -32, -196, [[0, '#0c0c0c'], [0.42, '#221c18'], [0.8, '#4c3626'], [1, '#d8a870']]), rim, 1, 0.5);
  // notebook tucked in the crook of the arm
  ctx.save();
  ctx.translate(-42, -214);
  ctx.rotate(-0.32);
  ctx.fillStyle = '#3a2a1c';
  roundRect(ctx, -28, -20, 56, 42, 3);
  ctx.fill();
  ctx.fillStyle = '#e8d8b4';
  roundRect(ctx, -30, -24, 58, 40, 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(40,32,22,0.6)';
  ctx.lineWidth = 1.4;
  for (let i = 0; i < 4; i++) {
    ctx.beginPath();
    ctx.moveTo(-24, -16 + i * 8);
    ctx.lineTo(20, -16 + i * 8);
    ctx.stroke();
  }
  paintAttractor(ctx, 2, -2, 13, 12, 'rgba(46,38,28,0.8)', 0.8, 31, 240, 0.8);
  ctx.restore();
  drawHand(ctx, -38, -198, 29, 0.5, { skin: '#b47e5a', skinLit: '#ffd2a4', skinShade: '#6a402c', grip: 0.7, light: 1, seed: 5 });

  // right arm raised, holding up the cassette (evidence saved)
  strokeLimb(ctx, [[54, -288], [82, -250], [96, -222]], 42, gradLin(ctx, 44, -290, 106, -212, [[0, '#0c0c0c'], [0.42, '#221c18'], [0.8, '#4c3626'], [1, '#ffd9a2']]), '#ffe2b4', 1, 0.9);
  // cassette in his raised hand, catching the sunrise
  ctx.save();
  ctx.translate(108, -238);
  ctx.rotate(-0.24);
  paintCassette(ctx, 0, 0, 0.78, 0, { warm: true, label: '06.11  PROOF' });
  ctx.restore();
  drawHand(ctx, 100, -218, 30, -0.7, { skin: '#b47e5a', skinLit: '#ffd4a8', skinShade: '#6a402c', grip: 0.85, light: 1, seed: 9 });
  // warm sparkle on the tape
  glow(ctx, 112, -238, 36, '#ffe0b0', 0.6, 'screen');

  // lantern pool near his feet
  softEllipse(ctx, 40, 4, 120, 26, '#ffb868', 0.28, 'screen');
  ctx.restore();
}

/** Malcolm at the dock, bitter wry, soaked notebook in hand, pages blowing around. */
function drawMalcolmClose(ctx: Ctx, x: number, y: number, s: number): void {
  const rim = '#d8c8b0';
  const rnd = makeRng(731);
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  // legs (cropped by bottom of frame)
  strokeLimb(ctx, [[-26, -172], [-38, -80], [-50, 20]], 54, gradLin(ctx, -68, -172, 8, 24, [[0, '#090c0e'], [0.45, '#1f2427'], [0.82, '#454842'], [1, '#8e8266']]), rim, 1, 0.4);
  strokeLimb(ctx, [[28, -172], [42, -84], [56, 24]], 56, gradLin(ctx, 4, -174, 78, 26, [[0, '#0a0d0f'], [0.42, '#22272a'], [0.78, '#57574c'], [1, '#c4b48e']]), rim, 1, 0.62);

  // torso: wet dark leather jacket over black shirt, hunched against wind/rain
  const leather = '#241d18', leatherSh = '#0c0a09', leatherLit = '#7a5434';
  fillShape(ctx, [[-76, -296], [-46, -336], [6, -348], [56, -336], [84, -298], [88, -210], [66, -152], [8, -140], [-56, -150], [-82, -204], [-86, -264]], gradLin(ctx, -86, -340, 86, -148, [[0, '#0a0b0b'], [0.3, '#1e1916'], [0.58, leather], [0.86, '#5a4030'], [1, leatherLit]]), true, 0.82);
  // open jacket lapels over black shirt
  fillShape(ctx, [[-74, -298], [-44, -334], [-18, -266], [-26, -192], [-56, -150], [-82, -206], [-84, -264]], gradLin(ctx, -84, -326, -18, -160, [[0, leatherSh], [0.46, '#1a1512'], [0.82, '#483424'], [1, '#a87644']]), true, 0.82);
  fillShape(ctx, [[30, -336], [72, -306], [86, -250], [78, -186], [46, -144], [20, -184], [16, -264]], gradLin(ctx, 16, -334, 86, -150, [[0, '#1a1512'], [0.44, '#382a20'], [0.8, '#6c4a2e'], [1, '#e8b87c']]), true, 0.82);
  // black shirt
  fillShape(ctx, [[-20, -336], [14, -314], [34, -334], [30, -198], [4, -162], [-24, -198]], gradLin(ctx, -20, -336, 34, -162, [[0, '#08090a'], [0.5, '#141516'], [0.84, '#2a2a2a'], [1, '#45403a']]), true, 0.7);
  // shirt buttons + wet sheen
  ctx.fillStyle = 'rgba(190,172,140,0.7)';
  for (const by of [-300, -268, -236, -204]) {
    ctx.beginPath();
    ctx.arc(6, by, 2.8, 0, TAU);
    ctx.fill();
  }
  // jacket folds / creases
  for (let i = 0; i < 10; i++) {
    const fx = -58 + rnd() * 116, fy = -268 + rnd() * 90;
    ctx.strokeStyle = rgba('#090807', 0.36 + rnd() * 0.26);
    ctx.lineWidth = 2.6 + rnd() * 2.6;
    ctx.beginPath();
    ctx.moveTo(fx, fy);
    ctx.quadraticCurveTo(fx + 9, fy + 16, fx + 2 + rnd() * 10, fy + 38);
    ctx.stroke();
  }
  // rain-wet highlight streaks on shoulders
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  softEllipse(ctx, 52, -260, 26, 78, '#d8c8b0', 0.22, 'screen');
  softEllipse(ctx, -66, -276, 30, 46, '#8ea8b4', 0.22, 'screen');
  ctx.strokeStyle = 'rgba(220,210,190,0.72)';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(52, -336);
  ctx.quadraticCurveTo(84, -298, 88, -214);
  ctx.stroke();
  ctx.restore();

  // dark undershirt / collar behind the neck, then a compact neck
  fillShape(ctx, [[-36, -344], [34, -344], [38, -286], [-38, -286]], '#0a0b0c', true, 0.6);
  fillShape(ctx, [[-16, -366], [18, -366], [20, -322], [-20, -322]], gradLin(ctx, -16, -366, 20, -326, [[0, '#38261b'], [0.55, '#845a40'], [1, '#caa078']]), true, 0.7);
  // collar turned up against the rain
  fillShape(ctx, [[-46, -334], [-56, -360], [-34, -350], [-24, -338]], '#13100e', true, 0.7);
  fillShape(ctx, [[58, -336], [72, -360], [44, -350], [32, -338]], '#1c1714', true, 0.7);

  // head: no sunglasses — bitter wry half-smile, one brow up, rain on the face
  drawHead(ctx, {
    x: 8, y: -408, r: 40, dir: -1, light: 1, tilt: 0.06,
    skin: '#a87452', skinLit: '#e8b684', skinShade: '#523122',
    hair: '#241c17', hairLit: '#6a5440', hairStyle: 'wavy',
    mood: 'bitter', stubble: 0.95, beard: 0.42, age: 0.55, oneBrowUp: 1,
    iris: '#3d2f25', seed: 11, rim: '#d8c8b0', rimAlpha: 0.85, sweat: 1.0, shadow: 0.32,
  });

  // left arm (screen-left) clutching the soaked notebook to his chest
  strokeLimb(ctx, [[-68, -292], [-86, -234], [-58, -198]], 46, gradLin(ctx, -102, -296, -38, -188, [[0, '#0a0b0b'], [0.42, '#211b17'], [0.8, '#483424'], [1, '#c9a270']]), rim, 1, 0.5);
  ctx.save();
  ctx.translate(-56, -208);
  ctx.rotate(-0.3);
  // soaked notebook, pages fanned
  ctx.fillStyle = '#3a2a1c';
  roundRect(ctx, -34, -26, 68, 54, 4);
  ctx.fill();
  fillShape(ctx, [[-36, -30], [26, -34], [32, 18], [-30, 26]], gradLin(ctx, -36, -34, 32, 26, [[0, '#9aa4a2'], [0.45, '#d4d8d0'], [0.82, '#f2f0e2'], [1, '#b8c0ba']]), true, 0.25);
  ctx.strokeStyle = 'rgba(40,44,44,0.7)';
  ctx.lineWidth = 1.6;
  for (let i = 0; i < 4; i++) {
    ctx.beginPath();
    ctx.moveTo(-28, -24 + i * 9);
    ctx.lineTo(18, -27 + i * 9);
    ctx.stroke();
  }
  paintAttractor(ctx, 0, -6, 15, 13, 'rgba(36,42,44,0.82)', 0.82, 37, 260, 0.85);
  // rain drops on the cover
  softEllipse(ctx, -12, 16, 18, 8, '#8aa0a8', 0.34, 'source-over');
  ctx.restore();
  drawHand(ctx, -48, -190, 32, 0.46, { skin: '#a87452', skinLit: '#e8b684', skinShade: '#5a3626', grip: 0.72, light: 1, seed: 5 });

  // right arm (screen-right) reaching to catch a flying page
  strokeLimb(ctx, [[66, -292], [104, -262], [134, -242]], 46, gradLin(ctx, 56, -296, 146, -232, [[0, '#0a0b0b'], [0.42, '#211b17'], [0.8, '#483424'], [1, '#e8bc84']]), '#e8d4b4', 1, 0.8);
  drawHand(ctx, 146, -238, 33, -0.5, { skin: '#a87452', skinLit: '#f0c08c', skinShade: '#5a3626', grip: 0.5, light: 1, seed: 9 });

  // ground shadow
  softEllipse(ctx, 14, 24, 120, 22, '#020506', 0.7, 'source-over');
  ctx.restore();
}

function paintMalcolmDawn(ctx: Ctx): void {
  const horizonY = 402;
  const sunX = 1236, sunY = 366;
  // ---- golden dawn with a chaos attractor ghosted in the bright clouds
  paintSky(ctx, {
    horizonY, sunX, sunY, sunStrength: 0.98, sunSigma: 0.12,
    stormX: 110, stormY: 40, stormRadius: 1.0, stormStrength: 0.9,
    cloudCover: 0.44, cloudScale: 1.0, shear: 0.13, seed: 31, palette: DAWN_SKY,
  });
  paintSkyDetails(ctx, { horizonY, sunX, sunY, sunStrength: 0.98, seed: 31, warm: '#ffc47c', cool: '#8fa2b0', storm: '#121b26', rays: 10, rayAlpha: 1, birds: 2 });
  paintCloudBanks(ctx, { seed: 31, sunX, sunY, horizonY, storm: '#121b26', cool: '#4c5b6b', warm: '#ffc47c', dark: '#0d151f', strength: 0.98, sunCover: 0.85 });
  paintCloudStreaks(ctx, { seed: 31, sunX, sunY, horizonY, warm: '#ffc47c', dark: '#111a24', storm: '#0b1219', cool: '#5a6a7a', strength: 0.96 });
  // ---- sea
  paintWater(ctx, { horizonY, sunX, sunStrength: 0.98, seed: 61, palette: DAWN_WATER, strokes: 520, leftDark: 0.56, rainRings: 10, dim: 0.96 });
  // far island left
  paintJungleRidge(ctx, { x0: -60, x1: 500, baseY: horizonY + 4, height: 96, seed: 37, color: '#162830', colorNear: '#0c1a20', rimColor: '#eda66e', rimSide: 1, rimAlpha: 0.5, texture: 1.2, palms: 9, mistBase: '#f0b27e' });
  mistBand(ctx, horizonY + 8, 24, '#ffd09a', 0.42, 'screen');
  softEllipse(ctx, sunX - 20, horizonY + 4, 460, 42, '#ffca8c', 0.36, 'screen');
  paintReflection(ctx, { x: sunX, y: horizonY + 4, w: 280, h: 360, color: '#ffcf92', color2: '#ffe8c4', alpha: 0.46, seed: 63, dashes: 70, taper: 0.15 });

  // ---- dock foreground: pilings left, wet planks, warm sheen
  paintPiling(ctx, 444, 512, 806, 36, { seed: 3, rim: '#ffd9a2' });
  paintPiling(ctx, 512, 532, 820, 30, { seed: 5, rim: '#ffd9a2' });
  paintWoodSurface(ctx, {
    farX0: 500, farX1: 1480, farY: 606, nearX0: 60, nearX1: 2020, nearY: 950,
    cols: 11, rows: 8, seed: 65,
    base: '#6b4c32', baseAlt: '#87613e', dark: '#1b120c', grain: '#100b07', gap: '#070504', highlight: '#ffe3b4',
    rowPower: 1.68, grainAlpha: 0.32, tone: 0.9,
  });
  paintSheen(ctx, { x: 660, y: 590, w: 960, h: 400, color: '#ffc47c', alpha: 0.44 });
  paintSheen(ctx, { x: 60, y: 640, w: 520, h: 320, color: '#2c4654', alpha: 0.38 });
  ctx.save();
  ctx.fillStyle = gradLin(ctx, 0, 0, 760, 0, [[0, 'rgba(5,10,14,0.78)'], [0.55, 'rgba(5,10,14,0.38)'], [1, 'rgba(5,10,14,0)']]);
  ctx.fillRect(0, 560, 780, 350);
  ctx.restore();
  paintPuddle(ctx, { x: 690, y: 820, rx: 110, ry: 27, seed: 68, dark: '#14130f', sky: '#ffd19a', warm: '#ffcf92', warmX: 1200, rings: 3, alpha: 0.62, highlight: '#ffeacb' });
  paintPuddle(ctx, { x: 980, y: 866, rx: 96, ry: 22, seed: 69, dark: '#13120f', sky: '#ffd19a', warm: '#ffc988', warmX: 1230, rings: 2, alpha: 0.56 });

  // ---- boat at right edge with warm cabin (moored)
  paintBoatSide(ctx, { x: 1520, y: 690, s: 0.95, warm: true, seed: 33, figures: 'none', wake: false });
  // ---- chaos blackboard leaning on the boat/cabin
  paintChaosBoard(ctx, 1312, 452, 204, 244, 0.035, { chalk: '#f2e8d0' });
  // spill of warm light over the board
  softEllipse(ctx, 1420, 560, 140, 160, '#ffbe78', 0.14, 'screen');

  // ---- foreground crate with evidence: notebook, recorder, cassette, pencil
  paintCrate(ctx, 1112, 738, 300, 150, { tone: 'warm', stencil: 'FIELD LOG', rim: '#ffe0b0', seed: 10 });
  paintNotebook(ctx, 1128, 706, 176, 96, -0.055, { tone: 'warm', seed: 9 });
  paintRecorder(ctx, 1352, 716, 0.9, -0.06);
  paintCassette(ctx, 1292, 776, 0.82, -0.08, { warm: true, label: '06.11  PROOF' });
  // pencil
  ctx.save();
  ctx.translate(1136, 820);
  ctx.rotate(-0.12);
  ctx.fillStyle = '#d4a03c';
  roundRect(ctx, 0, -3, 62, 6, 2);
  ctx.fill();
  ctx.fillStyle = '#2c2620';
  ctx.beginPath();
  ctx.moveTo(62, -3);
  ctx.lineTo(74, 0);
  ctx.lineTo(62, 3);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#e8b0a0';
  roundRect(ctx, -6, -3.4, 7, 6.8, 2);
  ctx.fill();
  ctx.restore();
  // small evidence tag hanging off cassette
  ctx.save();
  ctx.translate(1264, 794);
  ctx.rotate(0.14);
  ctx.fillStyle = '#e9dcbc';
  roundRect(ctx, -12, 0, 30, 16, 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(70,56,38,0.8)';
  ctx.font = '700 7px "Helvetica Neue", sans-serif';
  ctx.fillText('A-06', -8, 10.5);
  ctx.restore();
  // lantern on the deck by the crate
  paintLantern(ctx, 1424, 812, 0.98, { glow: 0.95, seed: 16 });
  softEllipse(ctx, 1418, 856, 130, 24, '#ffb868', 0.36, 'screen');

  // ---- Malcolm silhouetted against the dawn, cassette raised
  drawMalcolmDawn(ctx, 972, 880, 1.06);

  // ---- atmosphere
  paintSplashes(ctx, { seed: 75, count: 36, y0: 650, y1: 890, x0: 540, x1: 1600, color: '#ffe3bc', alpha: 0.24 });
  paintRain(ctx, {
    seed: 85, strength: 0.3, slant: 0.22, color: '#d9d4c8', brightColor: '#fff0d2',
    backlit: [{ x: 1230, y: 420, r: 360, color: '#ffd79a', intensity: 0.8 }, { x: 1420, y: 800, r: 130, color: '#ffd79a', intensity: 0.5 }],
  });
  paintMist(ctx, { horizonY: horizonY + 8, seed: 77, color: '#ffd2a0', alpha: 0.18, bands: 3, warm: '#ffe2bc', warmX: 1180 });
  paintVignette(ctx, { strength: 0.54, warm: 0.22, cool: 0.18, centerX: 0.66, centerY: 0.46 });
  paintTextScrim(ctx, { left: 0.62, bottom: 0.5, top: 0.1, stop: 0.46 });
  paintGrain(ctx, 0.12, 3101);
}

function paintMalcolmSurvivor(ctx: Ctx): void {
  const horizonY = 400;
  const sunX = 1290, sunY = 364;
  const rnd = makeRng(3357);
  // ---- grey storm, wind & rain, a weak cold break low on the horizon
  paintSky(ctx, {
    horizonY, sunX, sunY, sunStrength: 0.34, sunSigma: 0.09,
    stormX: 280, stormY: 52, stormRadius: 1.4, stormStrength: 1.0,
    cloudCover: 0.42, cloudScale: 1.06, shear: 0.22, seed: 32, palette: GREY_SKY,
  });
  paintSkyDetails(ctx, { horizonY, sunX, sunY, sunStrength: 0.34, seed: 32, warm: '#b8c2c6', cool: '#5e6d77', storm: '#0a1118', rays: 0, sunDisc: false });
  paintCloudBanks(ctx, { seed: 32, sunX, sunY, horizonY, storm: '#0b1219', cool: '#48545f', warm: '#aebbc1', dark: '#0d141b', strength: 1.2, sunCover: 0.75, });
  paintCloudStreaks(ctx, { seed: 32, sunX, sunY, horizonY, warm: '#aebbc1', dark: '#0f161d', storm: '#090f15', cool: '#4d5964', strength: 1.2, slant: -0.16, count: 360 });
  glow(ctx, sunX, horizonY - 8, 300, '#b6c3c9', 0.34, 'screen', 0.32);
  glow(ctx, sunX, horizonY - 6, 96, '#d6dfe2', 0.26, 'screen', 0.4);

  // ---- sea
  paintWater(ctx, { horizonY, sunX, sunStrength: 0.36, seed: 62, palette: GREY_WATER, strokes: 540, leftDark: 0.68, rainRings: 56, dim: 0.9 });
  mistBand(ctx, horizonY + 12, 34, '#9fb0b8', 0.42, 'screen');
  // dark island, rain-veiled
  paintJungleRidge(ctx, { x0: -70, x1: 620, baseY: horizonY + 5, height: 122, seed: 39, color: '#111e25', colorNear: '#0a151a', rimColor: '#9fb0b8', rimSide: 1, rimAlpha: 0.2, texture: 1.3, palms: 11 });
  paintJungleRidge(ctx, { x0: 140, x1: 700, baseY: horizonY + 4, height: 66, seed: 41, color: '#1b2930', colorNear: '#132027', rimColor: '#aebbc1', rimSide: 1, rimAlpha: 0.24, texture: 0.8, palms: 5 });
  mistBand(ctx, horizonY + 54, 42, '#8fa1aa', 0.42, 'screen');

  // ---- dock: pilings on left edge, wet planks running across the foreground
  paintPiling(ctx, 402, 548, 840, 38, { seed: 6, rim: '#c6d4d9', light: '#6e7c80', mid: '#3c4648', dark: '#0c1214' });
  paintPiling(ctx, 470, 570, 850, 32, { seed: 8, rim: '#c6d4d9', light: '#6e7c80', mid: '#3c4648', dark: '#0c1214' });
  paintWoodSurface(ctx, {
    farX0: 430, farX1: 1480, farY: 632, nearX0: 30, nearX1: 2060, nearY: 960,
    cols: 11, rows: 8, seed: 72,
    base: '#3a3c3b', baseAlt: '#4a4a47', dark: '#0e1113', grain: '#090b0c', gap: '#060808', highlight: '#d2dde0',
    rowPower: 1.68, grainAlpha: 0.24, tone: 0.96,
  });
  paintSheen(ctx, { x: 640, y: 600, w: 960, h: 400, color: '#9fb6c0', alpha: 0.2 });
  paintSheen(ctx, { x: 1200, y: 600, w: 420, h: 380, color: '#ffc47e', alpha: 0.22 });
  ctx.save();
  ctx.fillStyle = gradLin(ctx, 0, 0, 780, 0, [[0, 'rgba(4,8,11,0.8)'], [0.55, 'rgba(4,8,11,0.4)'], [1, 'rgba(4,8,11,0)']]);
  ctx.fillRect(0, 580, 800, 350);
  ctx.restore();
  // puddles with rain rings
  paintPuddle(ctx, { x: 690, y: 842, rx: 108, ry: 25, seed: 76, dark: '#0a1013', sky: '#9fb3bb', warm: '#ffcf94', warmX: 1500, rings: 4, alpha: 0.66, highlight: '#d2dde0' });
  paintPuddle(ctx, { x: 1010, y: 882, rx: 120, ry: 26, seed: 77, dark: '#0a1013', sky: '#9fb3bb', warm: '#ffcf94', warmX: 1500, rings: 3, alpha: 0.6, highlight: '#d2dde0' });
  paintPuddle(ctx, { x: 1340, y: 858, rx: 90, ry: 20, seed: 78, dark: '#0a1013', sky: '#a7bac2', warm: '#ffc988', warmX: 1500, rings: 3, alpha: 0.56 });

  // ---- boat at right in the rain (waiting / about to leave), warm lamps, everyone safe aboard
  paintBoatSide(ctx, { x: 1648, y: 716, s: 0.82, warm: false, seed: 35, figures: 'safe', wake: true });


  // ---- scattered pages on the deck (soaked, some pasted flat)
  paintPage(ctx, 1268, 886, 104, 128, 1.42, { seed: 3, warm: false, sketch: 'attractor', wet: true, alpha: 0.92 });
  paintPage(ctx, 1330, 862, 78, 96, -0.5, { seed: 4, warm: false, sketch: 'bifurcation', wet: true, alpha: 0.86 });
  paintPage(ctx, 1148, 868, 72, 88, 0.28, { seed: 5, warm: false, sketch: 'notes', wet: true, alpha: 0.86 });
  // the dropped recorder + loose cassette in the puddle
  paintRecorder(ctx, 1232, 850, 0.72, 0.42);
  paintCassette(ctx, 1172, 896, 0.66, -0.2, { warm: false, label: '06.11  PROOF' });
  softEllipse(ctx, 1232, 864, 76, 12, '#0a1013', 0.46, 'source-over');

  // ---- pages torn loose, twisting in the wind
  const flying: Array<{ x: number; y: number; w: number; h: number; rot: number; sk: 'attractor' | 'bifurcation' | 'notes' | 'graph'; a: number; blur?: number }> = [
    { x: 520, y: 570, w: 68, h: 88, rot: -0.62, sk: 'notes', a: 0.62 },
    { x: 610, y: 690, w: 78, h: 98, rot: 0.38, sk: 'attractor', a: 0.72 },
    { x: 668, y: 468, w: 66, h: 84, rot: -0.24, sk: 'graph', a: 0.66 },
    { x: 764, y: 566, w: 88, h: 112, rot: 0.6, sk: 'bifurcation', a: 0.8 },
    { x: 900, y: 682, w: 92, h: 118, rot: 0.32, sk: 'attractor', a: 0.86 },
    { x: 834, y: 792, w: 80, h: 102, rot: -0.4, sk: 'notes', a: 0.8 },
    { x: 958, y: 400, w: 58, h: 74, rot: -0.5, sk: 'graph', a: 0.62 },
    { x: 1216, y: 486, w: 66, h: 84, rot: 0.7, sk: 'notes', a: 0.74 },
    { x: 1408, y: 446, w: 68, h: 86, rot: -0.32, sk: 'attractor', a: 0.78 },
  ];
  for (const f of flying) {
    // wind motion tails
    ctx.save();
    ctx.strokeStyle = 'rgba(214,224,228,0.22)';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(f.x - 24, f.y - 10);
    ctx.quadraticCurveTo(f.x - 54, f.y - 4, f.x - 84, f.y + 8);
    ctx.stroke();
    ctx.restore();
    paintPage(ctx, f.x, f.y, f.w, f.h, f.rot, { seed: Math.round(f.x), warm: false, sketch: f.sk, alpha: f.a });
  }

  // ---- Malcolm, alone on the dock, bitter wry, reaching for a page
  drawMalcolmClose(ctx, 1054, 990, 1.06);
  // a page caught in his raised hand
  paintPage(ctx, 1236, 742, 62, 78, 0.5, { seed: 41, warm: false, sketch: 'attractor', alpha: 0.95 });
  // subtle cold rim + warm boat spill on his back
  softEllipse(ctx, 1150, 820, 130, 170, '#ffc47e', 0.14, 'screen');

  // ---- rain, splashes, wind, grade
  paintMist(ctx, { horizonY: horizonY + 80, seed: 79, color: '#8fa1aa', alpha: 0.24, bands: 4, warm: '#c6d0d2', warmX: 1300 });
  paintSplashes(ctx, { seed: 76, count: 130, y0: 630, y1: 890, x0: 460, x1: 1600, color: '#d5dfe2', alpha: 0.34 });
  paintRain(ctx, {
    seed: 86, strength: 1.06, slant: 0.28, color: '#c6d2d8', brightColor: '#eaf0f0',
    backlit: [{ x: 1360, y: 660, r: 260, color: '#ffcf94', intensity: 0.4 }, { x: 1300, y: 410, r: 300, color: '#d5dfe2', intensity: 0.4 }],
  });
  paintVignette(ctx, { strength: 0.6, warm: 0.05, cool: 0.26, centerX: 0.64, centerY: 0.46 });
  paintTextScrim(ctx, { left: 0.62, bottom: 0.52, top: 0.12, stop: 0.46 });
  paintGrain(ctx, 0.15, 3201);
  void rnd;
}

/* ============================================================================
 * 9h. Muldoon pair — dock gate, trap lines, raptors, rifle, figure, scenes
 * ========================================================================== */

/** Chain-link mesh panel inside a parallelogram (p0 bottom-left, p1 bottom-right, p2 top-right, p3 top-left). */
function paintMeshPanel(ctx: Ctx, p0: Pt, p1: Pt, p2: Pt, p3: Pt, o: { color: string; rim: string; cell?: number; alpha?: number }): void {
  const cell = o.cell ?? 15;
  ctx.save();
  const path: Pt[] = [p0, p1, p2, p3];
  tracePath(ctx, path, true, 0);
  ctx.fillStyle = 'rgba(8,12,14,0.32)';
  ctx.fill();
  ctx.save();
  tracePath(ctx, path, true, 0);
  ctx.clip();
  const xs = [p0[0], p1[0], p2[0], p3[0]];
  const ys = [p0[1], p1[1], p2[1], p3[1]];
  const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
  const H2 = maxY - minY;
  ctx.globalAlpha = o.alpha ?? 0.9;
  ctx.strokeStyle = o.color;
  ctx.lineWidth = 1.5;
  for (let d = minX - H2; d <= maxX + H2; d += cell) {
    ctx.beginPath();
    ctx.moveTo(d, minY);
    ctx.lineTo(d + H2, maxY);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(d + H2, minY);
    ctx.lineTo(d, maxY);
    ctx.stroke();
  }
  // warm/cool glints on some links
  ctx.globalCompositeOperation = 'screen';
  ctx.strokeStyle = o.rim;
  ctx.lineWidth = 1;
  ctx.globalAlpha = 0.42;
  for (let d = minX - H2; d <= maxX + H2; d += cell * 3.4) {
    ctx.beginPath();
    ctx.moveTo(d, minY + H2 * 0.25);
    ctx.lineTo(d + H2 * 0.72, maxY - H2 * 0.05);
    ctx.stroke();
  }
  ctx.restore();
  // frame
  tracePath(ctx, path, true, 0);
  ctx.strokeStyle = o.color;
  ctx.lineWidth = 6;
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.strokeStyle = o.rim;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(p3[0], p3[1]);
  ctx.lineTo(p2[0], p2[1]);
  ctx.stroke();
  ctx.restore();
}

/** Dock gate: two steel posts, open chain-link leaves, hazard stripes, sign and a floodlight. */
function paintGate(ctx: Ctx, x: number, y: number, s: number, o: { warm: boolean; seed: number; openLeft?: boolean; lamp?: boolean }): void {
  const warm = o.warm;
  const rim = warm ? '#ffd49a' : '#c6d4d9';
  const steel = warm ? '#2a3234' : '#1a2428';
  const steelLit = warm ? '#7c705c' : '#58676c';
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  // local coords: left post at x=-190, right post at x=+210; bases at y=0; tops at y=-400
  const post = (px: number, top: number, w: number): void => {
    softEllipse(ctx, px + 8, 4, 34, 10, '#020506', 0.68, 'source-over');
    // concrete base
    fillShape(ctx, [[px - w * 0.9, -8], [px + w * 0.9, -10], [px + w * 1.05, 6], [px - w * 1.05, 8]], warm ? '#4a4a40' : '#2c3538', true, 0.3);
    // beam
    ctx.fillStyle = gradLin(ctx, px - w / 2, 0, px + w / 2, 0, [[0, '#0e1315'], [0.35, steel], [0.68, steelLit], [0.86, warm ? '#f2c88c' : '#aebcc0'], [1, steel]]);
    roundRect(ctx, px - w / 2, top, w, -top - 4, 4);
    ctx.fill();
    // rivets
    for (let ry = top + 22; ry < -18; ry += 38) {
      ctx.fillStyle = 'rgba(8,10,11,0.7)';
      ctx.beginPath();
      ctx.arc(px + w * 0.16, ry, 2.6, 0, TAU);
      ctx.fill();
      ctx.fillStyle = rgba(rim, 0.5);
      ctx.beginPath();
      ctx.arc(px + w * 0.16 - 0.8, ry - 0.8, 1.1, 0, TAU);
      ctx.fill();
    }
    // hazard stripes band near base
    ctx.save();
    roundRect(ctx, px - w / 2 + 2, -78, w - 4, 32, 2);
    ctx.clip();
    for (let i = -4; i < 8; i++) {
      ctx.fillStyle = i % 2 ? '#1a1a18' : '#d8a43c';
      ctx.beginPath();
      ctx.moveTo(px - w / 2 + i * 16, -78);
      ctx.lineTo(px - w / 2 + i * 16 + 12, -78);
      ctx.lineTo(px - w / 2 + i * 16 - 8, -46);
      ctx.lineTo(px - w / 2 + i * 16 - 20, -46);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(8,10,11,0.4)';
    ctx.fillRect(px - w / 2, -78, w, 32);
    ctx.restore();
    // rim light down the right edge
    ctx.strokeStyle = rgba(rim, 0.7);
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(px + w * 0.36, top + 6);
    ctx.lineTo(px + w * 0.36, -26);
    ctx.stroke();
  };
  // dark jungle backdrop inside/behind the gate frame
  softEllipse(ctx, 10, -230, 230, 210, '#060d10', 0.72, 'source-over');
  // posts
  post(-190, -404, 34);
  post(210, -396, 34);
  // top beam
  ctx.fillStyle = gradLin(ctx, 0, -408, 0, -388, [[0, warm ? '#f2c88c' : '#b8c6ca'], [0.45, steelLit], [1, steel]]);
  roundRect(ctx, -220, -414, 468, 18, 5);
  ctx.fill();
  ctx.strokeStyle = 'rgba(8,10,11,0.7)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-210, -396);
  ctx.lineTo(238, -396);
  ctx.stroke();
  // barbed wire strands along the top beam
  ctx.strokeStyle = warm ? '#8a7a5e' : '#627175';
  ctx.lineWidth = 2;
  for (let k = 0; k < 2; k++) {
    ctx.beginPath();
    for (let i = 0; i <= 24; i++) {
      const bx = -236 + i * 19;
      const by = -420 - k * 9 + (i % 2 ? 2.4 : -2.4);
      if (i === 0) ctx.moveTo(bx, by);
      else ctx.lineTo(bx, by);
    }
    ctx.stroke();
  }
  for (let i = 0; i < 8; i++) {
    const bx = -228 + i * 58;
    ctx.strokeStyle = warm ? '#a08a64' : '#7c8a8e';
    ctx.lineWidth = 1.5;
    for (const k of [0, 1]) {
      const by = -420 - k * 9;
      ctx.beginPath();
      ctx.moveTo(bx - 4, by - 5);
      ctx.lineTo(bx + 4, by + 5);
      ctx.moveTo(bx + 4, by - 5);
      ctx.lineTo(bx - 4, by + 5);
      ctx.stroke();
    }
  }
  // open chain-link leaves (foreshortened, swung back toward the viewer)
  paintMeshPanel(ctx, [-186, 0], [-78, 6], [-96, -372], [-180, -384], { color: steelLit, rim, cell: 20 });
  paintMeshPanel(ctx, [206, 0], [116, 8], [128, -368], [202, -380], { color: steelLit, rim, cell: 20 });
  // hazard chevrons on the leaves' mid-rails
  for (const [ax, ay, bx, by] of [[-182, -196, -84, -188], [120, -188, 204, -196]] as Array<[number, number, number, number]>) {
    ctx.strokeStyle = '#d8a43c';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(bx, by);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(16,16,14,0.8)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(ax, ay + 5);
    ctx.lineTo(bx, by + 5);
    ctx.stroke();
  }
  // sign plate on the left post
  ctx.save();
  ctx.translate(-190, -330);
  ctx.rotate(-0.02);
  ctx.fillStyle = warm ? '#e2d2ac' : '#bcc6c4';
  roundRect(ctx, -46, -22, 96, 44, 3);
  ctx.fill();
  ctx.strokeStyle = '#2a2c28';
  ctx.lineWidth = 3;
  roundRect(ctx, -46, -22, 96, 44, 3);
  ctx.stroke();
  ctx.fillStyle = '#23251f';
  ctx.font = '700 15px "Helvetica Neue", "PingFang SC", sans-serif';
  ctx.fillText('DOCK 03', -36, 1);
  ctx.font = '600 8.5px "Helvetica Neue", sans-serif';
  ctx.fillText('AUTHORIZED ONLY', -36, 13);
  ctx.restore();
  // chain + padlock hanging on the right post
  ctx.strokeStyle = warm ? '#9a8a68' : '#6e7c80';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(214, -262);
  ctx.quadraticCurveTo(246, -238, 236, -196);
  ctx.stroke();
  ctx.fillStyle = '#b08a48';
  roundRect(ctx, 226, -196, 20, 24, 4);
  ctx.fill();
  ctx.strokeStyle = '#c9b484';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(236, -196, 8, Math.PI, 0);
  ctx.stroke();
  // floodlight on the left post
  if (o.lamp !== false) {
    const lx = -190, ly = -380;
    ctx.strokeStyle = steel;
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(lx, ly + 16);
    ctx.lineTo(lx + 28, ly - 8);
    ctx.stroke();
    ctx.fillStyle = '#232b2c';
    roundRect(ctx, lx + 18, ly - 26, 34, 24, 6);
    ctx.fill();
    // lamp face
    ctx.fillStyle = warm ? '#fff0c8' : '#ffe2a8';
    ctx.beginPath();
    ctx.ellipse(lx + 34, ly - 4, 12, 8, 0.35, 0, TAU);
    ctx.fill();
    glow(ctx, lx + 34, ly - 4, 76, warm ? '#ffc478' : '#ffd08c', 0.9, 'screen');
    glow(ctx, lx + 34, ly - 4, 26, '#fff3d4', 1, 'screen');
    // light cone into the gate
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const cone = ctx.createLinearGradient(lx + 34, ly, lx + 150, 20);
    cone.addColorStop(0, warm ? 'rgba(255,214,150,0.4)' : 'rgba(255,214,150,0.34)');
    cone.addColorStop(0.55, 'rgba(255,206,140,0.14)');
    cone.addColorStop(1, 'rgba(255,200,130,0)');
    ctx.fillStyle = cone;
    ctx.beginPath();
    ctx.moveTo(lx + 34, ly - 4);
    ctx.lineTo(lx + 250, 20);
    ctx.lineTo(lx - 40, 20);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();
}

/** Dark muddy bank / fern line where the dock gate opens onto the island. */
function paintGateBank(ctx: Ctx, o: { x0: number; x1: number; topY: number; baseY: number; warm: boolean; seed: number }): void {
  const rnd = makeRng(o.seed + 3);
  const rim = o.warm ? '#f0b47a' : '#a9b8be';
  const pts: Pt[] = [[o.x0, o.baseY + 8]];
  const n = 16;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const x = lerp(o.x0, o.x1, t);
    const y = lerp(o.topY, o.baseY, Math.pow(t, 1.5)) + Math.sin(t * 9 + 0.6) * 9 + (rnd() - 0.5) * 8;
    pts.push([x, y]);
  }
  pts.push([o.x1, o.baseY + 8]);
  fillShape(ctx, pts, gradLin(ctx, 0, o.topY, 0, o.baseY + 8, o.warm
    ? [[0, '#1e2c28'], [0.34, '#152420'], [0.72, '#0c181a'], [1, '#050c0e']]
    : [[0, '#162426'], [0.34, '#0e1a1d'], [0.72, '#081215'], [1, '#040a0c']]), true, 0.55);
  // fern clumps + low bushes
  for (let i = 0; i < 22; i++) {
    const t = 0.05 + rnd() * 0.9;
    const x = lerp(o.x0, o.x1, t);
    const y = lerp(o.topY, o.baseY, Math.pow(t, 1.5)) + 10 + rnd() * 20;
    const r = 10 + rnd() * 18;
    softEllipse(ctx, x, y, r * 1.3, r * 0.7, rnd() < 0.5 ? '#1c2c26' : '#0f1c1c', 0.5 + rnd() * 0.3, 'source-over');
    // fern fronds
    if (rnd() < 0.5) {
      ctx.strokeStyle = rgba(o.warm ? '#2e4234' : '#203236', 0.85);
      ctx.lineWidth = 2;
      for (let k = 0; k < 4; k++) {
        const a = -0.9 + k * 0.55 + (rnd() - 0.5) * 0.2;
        ctx.beginPath();
        ctx.moveTo(x, y + 6);
        ctx.quadraticCurveTo(x + Math.cos(a) * r * 0.6, y - Math.abs(Math.sin(a)) * r * 1.1, x + Math.cos(a) * r * 1.2, y - r * 0.4 + rnd() * 8);
        ctx.stroke();
      }
    }
  }
  // top rim light
  const topPts: Pt[] = [];
  for (let i = 0; i <= 10; i++) {
    const t = i / 10;
    topPts.push([lerp(o.x0 + 20, o.x1 - 20, t), lerp(o.topY, o.baseY, Math.pow(t, 1.5)) + Math.sin(t * 9 + 0.6) * 7]);
  }
  inkLine(ctx, topPts, rgba(rim, 0.38), 2.4, 0.8);
}

/** Raptor silhouette, side view facing left, with warm rim and eye glint. */
function paintRaptor(ctx: Ctx, x: number, y: number, h: number, dir: 1 | -1, o?: {
  rim?: string; eye?: string; alpha?: number; mist?: number; seed?: number; crouch?: number;
}): void {
  const rim = o?.rim ?? '#ffd49a';
  const eye = o?.eye ?? '#ffcf5a';
  const alpha = o?.alpha ?? 1;
  const rnd = makeRng((o?.seed ?? 3) + 9);
  const s = h / 100;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(dir * s, s);
  ctx.globalAlpha = alpha;
  const body = '#18211e';
  const bodyLit = '#3d4a3c';
  // shadow under feet
  softEllipse(ctx, 4, 2, 62, 8, '#020506', 0.56, 'source-over');
  // tail (sweeping right/up)
  fillShape(ctx, [[6, -58], [48, -62], [94, -54], [128, -40], [132, -34], [100, -42], [56, -46], [16, -44]], gradLin(ctx, 0, -62, 128, -36, [[0, body], [0.6, body], [1, bodyLit]]), true, 0.8);
  // body
  fillShape(ctx, [[-24, -56], [-8, -74], [22, -76], [44, -64], [46, -46], [28, -30], [2, -28], [-20, -36]], gradLin(ctx, -24, -74, 46, -30, [[0, body], [0.5, '#232c26'], [0.82, bodyLit], [1, '#c98a50']]), true, 0.82);
  // neck + head (to the left)
  fillShape(ctx, [[-22, -58], [-42, -76], [-58, -86], [-74, -88], [-86, -80], [-84, -72], [-68, -70], [-56, -64], [-44, -50], [-26, -44]], gradLin(ctx, -20, -60, -86, -84, [[0, '#232c26'], [0.6, body], [1, bodyLit]]), true, 0.85);
  // jaw line + teeth hint
  fillShape(ctx, [[-84, -74], [-74, -68], [-58, -66], [-60, -72], [-76, -76]], '#0e1412', true, 0.8);
  // crest / brow ridge
  fillShape(ctx, [[-68, -88], [-52, -94], [-40, -86], [-54, -86]], body, true, 0.8);
  // arms
  fillShape(ctx, [[-6, -48], [-22, -38], [-34, -30], [-30, -24], [-16, -32], [2, -42]], body, true, 0.8);
  // legs (walking/retreating stride)
  fillShape(ctx, [[-12, -32], [-26, -18], [-30, 2], [-40, 4], [-38, -6], [-30, -26], [-14, -40]], body, true, 0.8);
  fillShape(ctx, [[16, -36], [24, -16], [20, 2], [10, 4], [12, -4], [14, -22], [6, -38]], body, true, 0.8);
  // sickle claw hint
  ctx.strokeStyle = body;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-38, 2);
  ctx.quadraticCurveTo(-46, 8, -40, 12);
  ctx.stroke();
  // warm rim along the back & tail
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  ctx.strokeStyle = rgba(rim, 0.8);
  ctx.lineWidth = 2.6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-52, -88);
  ctx.quadraticCurveTo(-24, -80, 20, -78);
  ctx.quadraticCurveTo(64, -68, 120, -44);
  ctx.stroke();
  ctx.strokeStyle = rgba(rim, 0.5);
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(-58, -82);
  ctx.quadraticCurveTo(-72, -86, -84, -80);
  ctx.stroke();
  ctx.restore();
  // eye glint
  ctx.fillStyle = eye;
  ctx.beginPath();
  ctx.arc(-66, -81, 2.2, 0, TAU);
  ctx.fill();
  glow(ctx, -66, -81, 13, eye, 0.9, 'screen');
  // mist / shadow fade at feet
  if ((o?.mist ?? 0) > 0) {
    softEllipse(ctx, 10, 0, 70, 14, '#8fa1aa', 0.4 * (o?.mist ?? 0), 'screen');
  }
  void rnd;
  ctx.restore();
}

/** Heavy steel jaw trap with chain, spring and a marker ribbon. */
function paintTrap(ctx: Ctx, x: number, y: number, s: number, o?: { sprung?: boolean; warm?: boolean; ribbon?: string; chainTo?: Pt; seed?: number; glow?: number }): void {
  const warm = o?.warm ?? true;
  const rim = warm ? '#ffd49a' : '#d8e2e6';
  const ribbon = o?.ribbon ?? '#d86a34';
  const rnd = makeRng((o?.seed ?? 3) + 5);
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  // shadow
  softEllipse(ctx, 4, 6, 68, 15, '#020506', 0.7, 'source-over');
  // chain leading away
  const chainPts: Pt[] = o?.chainTo ? [o.chainTo, [x - 30 * s, y + 2], [x - 6 * s, y - 4]] : [[-110, -14], [-62, -2], [-20, 2]];
  ctx.lineCap = 'round';
  for (let i = 0; i < 14; i++) {
    const t = i / 13;
    const px = lerp(chainPts[0][0], chainPts[2][0], t) + (rnd() - 0.5) * 4;
    const py = lerp(chainPts[0][1], chainPts[2][1], t) + Math.sin(t * 3) * 3;
    ctx.strokeStyle = i % 2 ? (warm ? '#b89a6a' : '#8e9a9c') : (warm ? '#5a4a34' : '#3c4648');
    ctx.lineWidth = 5.4;
    ctx.beginPath();
    ctx.ellipse(px, py, 5.2, 3.2, t * 1.4, 0, TAU);
    ctx.stroke();
  }
  // base plate
  fillShape(ctx, [[-44, -2], [40, -6], [56, 10], [44, 20], [-46, 18], [-56, 8]], warm
    ? gradLin(ctx, -56, -6, 56, 20, [[0, '#3a3026'], [0.4, '#6e5a3e'], [0.78, '#a98a58'], [1, '#f2cc8e']])
    : gradLin(ctx, -56, -6, 56, 20, [[0, '#20282a'], [0.4, '#3c4648'], [0.78, '#6e7a7c'], [1, '#c2cece']]), true, 0.3);
  // spring coils
  for (let i = 0; i < 4; i++) {
    ctx.strokeStyle = warm ? '#c9a468' : '#909c9e';
    ctx.lineWidth = 3.4;
    ctx.beginPath();
    ctx.ellipse(-30 + i * 7, 6, 5, 8, 0.5, 0, TAU);
    ctx.stroke();
  }
  // jaws: two arcs with teeth
  const open = !o?.sprung;
  const jawY = open ? -24 : -8;
  const jawR = open ? 36 : 22;
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.translate(side * 20, jawY);
    ctx.rotate(side * (open ? 0.42 : -0.1));
    // jaw bar
    ctx.strokeStyle = warm ? '#6e6252' : '#4a5456';
    ctx.lineWidth = 8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(0, 0, jawR, Math.PI * 0.2, Math.PI * 0.8, side < 0);
    ctx.stroke();
    ctx.strokeStyle = rgba(rim, 0.8);
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(0, 0, jawR + 4, Math.PI * 0.28, Math.PI * 0.72, side < 0);
    ctx.stroke();
    // teeth
    for (let i = 0; i < 7; i++) {
      const a = Math.PI * (0.24 + i * 0.085);
      const tx = Math.cos(a) * jawR;
      const ty = Math.sin(a) * jawR;
      fillShape(ctx, [[tx - 4, ty], [tx + 4, ty], [tx + (side < 0 ? 8 : -8) * 0.2, ty - 12], [tx, ty - 15]], warm ? '#e8dcc0' : '#c2ccca', true, 0.6);
    }
    ctx.restore();
  }
  // pressure plate + trigger
  fillShape(ctx, [[-16, 2], [18, 0], [22, 8], [-18, 10]], warm ? '#8a7a5a' : '#5e6a6c', true, 0.4);
  // ribbon marker tied to the jaw
  ctx.save();
  ctx.translate(40, -12);
  ctx.rotate(0.3);
  fillShape(ctx, [[0, 0], [26, -8], [36, 4], [36, 20], [24, 26], [10, 14]], gradLin(ctx, 0, -8, 36, 24, [[0, ribbon], [0.5, shade(ribbon, 0.16)], [0.85, shade(ribbon, 0.42)], [1, '#ffe6c0']]), true, 0.7);
  ctx.strokeStyle = 'rgba(60,28,16,0.5)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(10, 6);
  ctx.quadraticCurveTo(22, 4, 30, 12);
  ctx.stroke();
  ctx.restore();
  // warm/cold glints
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  ctx.strokeStyle = rgba(rim, 0.72);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-26, -18);
  ctx.quadraticCurveTo(2, -28, 30, -16);
  ctx.stroke();
  ctx.restore();
  // small glow if near a lamp
  if (o?.glow) glow(ctx, 0, 0, 70, warm ? '#ffc478' : '#d8e2e6', o.glow, 'screen');
  ctx.restore();
}

/** Muldoon: ranger shirt, boonie hat, moustache, bandolier, rifle; dawn lowers the rifle, survivor guards the gate. */
function drawMuldoon(ctx: Ctx, x: number, y: number, s: number, o: { mode: 'dawn' | 'survivor' }): void {
  const dawn = o.mode === 'dawn';
  const rim = dawn ? '#ffd49a' : '#ffcf96';
  const cool = '#c6d4d9';
  const rnd = makeRng(881);
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  softEllipse(ctx, 10, 4, 96, 18, '#030608', 0.74, 'source-over');
  // ---- legs: olive ranger trousers, planted stance
  strokeLimb(ctx, [[-26, -176], [-36, -98], [-44, -28]], 56, gradLin(ctx, -64, -178, 6, -24, [[0, '#0b0e0e'], [0.42, '#222a24'], [0.78, '#4e5540'], [1, dawn ? '#d8b47e' : '#9aa69a']]), rim, 1, dawn ? 0.5 : 0.42);
  strokeLimb(ctx, [[28, -176], [40, -100], [52, -26]], 58, gradLin(ctx, 4, -178, 76, -22, [[0, '#0c0f0f'], [0.42, '#242c26'], [0.76, '#565c44'], [1, dawn ? '#f4d09a' : '#b2bcac']]), rim, 1, dawn ? 0.86 : 0.72);
  // boots
  fillShape(ctx, [[-80, -30], [-38, -34], [-18, -2], [-88, 6], [-94, -10]], gradLin(ctx, -92, -32, -18, 4, [[0, '#0c0a08'], [0.46, '#2c2216'], [0.82, '#7e5a34'], [1, '#f0c080']]), true, 0.7);
  fillShape(ctx, [[26, -32], [70, -32], [90, 2], [22, 6], [12, -8]], gradLin(ctx, 18, -32, 90, 4, [[0, '#0c0a08'], [0.46, '#2c2216'], [0.82, '#8e6438'], [1, '#ffd49c']]), true, 0.7);
  // ---- torso: khaki ranger shirt, web belt, bandolier
  const khaki = '#9a8254', khakiSh = '#463a26', khakiLit = '#e8c88c';
  fillShape(ctx, [[-64, -298], [-40, -332], [4, -342], [50, -330], [72, -294], [74, -214], [56, -168], [6, -156], [-48, -166], [-70, -212], [-72, -268]], gradLin(ctx, -74, -334, 74, -160, [[0, '#14181a'], [0.3, '#39382c'], [0.6, khakiSh], [0.84, khaki], [1, khakiLit]]), true, 0.82);
  // open collar + shirt placket
  fillShape(ctx, [[-38, -336], [-6, -310], [-28, -286], [-56, -314]], gradLin(ctx, -56, -336, -6, -286, [[0, '#15191b'], [0.6, '#4c4632'], [1, '#a08858']]), true, 0.7);
  fillShape(ctx, [[-2, -336], [32, -314], [10, -288], [-24, -312]], gradLin(ctx, -24, -336, 32, -288, [[0, '#4c4632'], [0.65, '#a08858'], [1, '#d8b880']]), true, 0.7);
  inkLine(ctx, [[-6, -312], [-8, -252], [-10, -182]], 'rgba(26,22,14,0.62)', 2.8);
  for (const by of [-300, -270, -238, -204]) {
    ctx.fillStyle = 'rgba(240,226,190,0.84)';
    ctx.beginPath();
    ctx.arc(-7, by, 3, 0, TAU);
    ctx.fill();
  }
  // ranger chest pockets with flaps + small badge patch
  for (const px of [-56, 22]) {
    ctx.strokeStyle = 'rgba(26,22,14,0.62)';
    ctx.lineWidth = 2.6;
    roundRect(ctx, px, -268, 34, 42, 3);
    ctx.stroke();
    fillShape(ctx, [[px - 2, -270], [px + 36, -270], [px + 34, -256], [px + 18, -250], [px, -256]], gradLin(ctx, px, -270, px + 36, -250, [[0, '#5a4e34'], [0.55, '#a08a58'], [1, '#e8c88c']]), true, 0.4);
    ctx.fillStyle = 'rgba(240,226,190,0.8)';
    ctx.beginPath();
    ctx.arc(px + 17, -261, 2.6, 0, TAU);
    ctx.fill();
  }
  // shoulder patch (original ranger patch: shield with leaf/ridge)
  fillShape(ctx, [[-68, -318], [-44, -322], [-38, -302], [-52, -288], [-68, -300]], '#3c4a34', true, 0.7);
  ctx.strokeStyle = '#c9b078';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-62, -306);
  ctx.lineTo(-52, -314);
  ctx.lineTo(-44, -304);
  ctx.stroke();
  // folds
  for (let i = 0; i < 8; i++) {
    const fx = -52 + rnd() * 104, fy = -256 + rnd() * 76;
    ctx.strokeStyle = rgba('#14120e', 0.32 + rnd() * 0.22);
    ctx.lineWidth = 2.4 + rnd() * 2.4;
    ctx.beginPath();
    ctx.moveTo(fx, fy);
    ctx.quadraticCurveTo(fx + 9, fy + 16, fx + 3 + rnd() * 9, fy + 36);
    ctx.stroke();
  }
  // bandolier across the chest with shotgun shells
  ctx.save();
  ctx.translate(0, -242);
  ctx.rotate(-0.62);
  ctx.fillStyle = '#2e2418';
  roundRect(ctx, -84, -12, 176, 26, 4);
  ctx.fill();
  ctx.strokeStyle = 'rgba(186,150,92,0.6)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-80, -9);
  ctx.lineTo(80, -9);
  ctx.moveTo(-80, 11);
  ctx.lineTo(80, 11);
  ctx.stroke();
  for (let i = 0; i < 9; i++) {
    const sx = -70 + i * 17;
    ctx.fillStyle = dawn ? '#c9552e' : '#a3502e';
    roundRect(ctx, sx - 4.4, -8, 8.8, 18, 3);
    ctx.fill();
    ctx.fillStyle = '#d8b068';
    roundRect(ctx, sx - 4.4, 8, 8.8, 6, 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,220,170,0.5)';
    ctx.fillRect(sx - 2.6, -6, 1.8, 12);
  }
  ctx.restore();
  // belt + holster
  fillShape(ctx, [[-62, -180], [6, -170], [64, -180], [64, -162], [6, -152], [-62, -162]], '#1c150f', true, 0.5);
  ctx.fillStyle = '#c09a58';
  roundRect(ctx, -12, -176, 24, 18, 3);
  ctx.fill();
  // sheathed knife on the belt
  ctx.save();
  ctx.translate(48, -168);
  ctx.rotate(0.22);
  fillShape(ctx, [[-8, 0], [8, 0], [10, 44], [0, 56], [-10, 44]], '#2c241a', true, 0.5);
  ctx.fillStyle = '#b08a50';
  roundRect(ctx, -10, -4, 20, 8, 2);
  ctx.fill();
  ctx.restore();

  // lighting overlays on torso
  if (dawn) {
    softEllipse(ctx, 60, -260, 54, 90, '#ffb868', 0.32, 'screen');
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.strokeStyle = 'rgba(255,210,152,0.86)';
    ctx.lineWidth = 4.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(48, -332);
    ctx.quadraticCurveTo(74, -294, 74, -214);
    ctx.quadraticCurveTo(70, -184, 58, -168);
    ctx.stroke();
    ctx.restore();
  } else {
    softEllipse(ctx, -68, -260, 60, 96, '#ffb868', 0.28, 'screen');
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.strokeStyle = 'rgba(206,220,226,0.62)';
    ctx.lineWidth = 3.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(48, -332);
    ctx.quadraticCurveTo(74, -294, 74, -214);
    ctx.stroke();
    ctx.restore();
  }

  // ---- dark undershirt + compact neck (keeps the open collar from reading as a bright bib)
  fillShape(ctx, [[-30, -342], [32, -342], [34, -292], [-30, -292]], dawn ? '#201c15' : '#15130f', true, 0.6);
  fillShape(ctx, [[-14, -352], [16, -352], [18, -312], [-18, -312]], gradLin(ctx, -14, -352, 18, -312, [[0, '#32241a'], [0.55, dawn ? '#8e6444' : '#6a4832'], [1, dawn ? '#e0b080' : '#a67e58']]), true, 0.7);

  // ---- head: boonie hat, moustache, weathered; dawn looks left with quiet relief, survivor grim
  drawHead(ctx, {
    x: -4, y: -386, r: 32, dir: -1, light: dawn ? 1 : -1, tilt: dawn ? 0.03 : 0.09,
    skin: dawn ? '#b27c56' : '#75492f', skinLit: dawn ? '#f2c08a' : '#c08b5c', skinShade: '#3e2316',
    hair: '#4a4034', hairLit: '#93846a', hairStyle: 'short',
    mood: dawn ? 'resolved' : 'grim', stubble: 0.58, moustache: 1.0, age: 0.94, hat: 'boonie', hatColor: dawn ? '#5e5a3e' : '#4e4a34',
    iris: '#5f6a68', seed: 9, rim, rimAlpha: 0.92, sweat: 0.9, shadow: dawn ? 0.2 : 0.86,
  });

  // ---- rifle
  const drawRifle = (stockX: number, stockY: number, muzzleX: number, muzzleY: number): void => {
    const dx = muzzleX - stockX, dy = muzzleY - stockY;
    const len = Math.hypot(dx, dy);
    const ux = dx / len, uy = dy / len;
    const nx = -uy, ny = ux;
    // stock (wooden)
    fillShape(ctx, [[stockX - nx * 10, stockY - ny * 10], [stockX + ux * 44 - nx * 9, stockY + uy * 44 - ny * 9], [stockX + ux * 52 - nx * 5, stockY + uy * 52 - ny * 5], [stockX + ux * 54 + nx * 7, stockY + uy * 54 + ny * 7], [stockX + ux * 16 + nx * 12, stockY + uy * 16 + ny * 12], [stockX + nx * 12, stockY + ny * 12]], gradLin(ctx, stockX - nx * 10, stockY - ny * 10, stockX + ux * 50, stockY + uy * 50, [[0, '#3a2a1a'], [0.45, '#6e4c2c'], [0.8, '#b07c44'], [1, '#f2c888']]), true, 0.7);
    // fore-end wood
    fillShape(ctx, [[stockX + ux * 104 - nx * 7, stockY + uy * 104 - ny * 7], [stockX + ux * 168 - nx * 6, stockY + uy * 168 - ny * 6], [stockX + ux * 168 + nx * 6, stockY + uy * 168 + ny * 6], [stockX + ux * 104 + nx * 7, stockY + uy * 104 + ny * 7]], '#5e3f26', true, 0.6);
    // receiver + barrel
    ctx.strokeStyle = '#22282a';
    ctx.lineWidth = 8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(stockX + ux * 54, stockY + uy * 54);
    ctx.lineTo(stockX + ux * len, stockY + uy * len);
    ctx.stroke();
    ctx.strokeStyle = rgba(rim, 0.72);
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(stockX + ux * 58 - nx * 3, stockY + uy * 58 - ny * 3);
    ctx.lineTo(stockX + ux * (len - 4) - nx * 2, stockY + uy * (len - 4) - ny * 2);
    ctx.stroke();
    // scope
    ctx.strokeStyle = '#1a2022';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(stockX + ux * 82 - nx * 8, stockY + uy * 82 - ny * 8);
    ctx.lineTo(stockX + ux * 132 - nx * 8, stockY + uy * 132 - ny * 8);
    ctx.stroke();
    ctx.strokeStyle = rgba(rim, 0.6);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(stockX + ux * 84 - nx * 12, stockY + uy * 84 - ny * 12);
    ctx.lineTo(stockX + ux * 130 - nx * 12, stockY + uy * 130 - ny * 12);
    ctx.stroke();
    // sling
    ctx.strokeStyle = 'rgba(72,54,34,0.92)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(stockX + ux * 34 + nx * 10, stockY + uy * 34 + ny * 10);
    ctx.quadraticCurveTo(stockX + ux * 90 + nx * 34, stockY + uy * 90 + ny * 34, stockX + ux * 160 + nx * 8, stockY + uy * 160 + ny * 8);
    ctx.stroke();
  };

  if (dawn) {
    // rifle lowered in his right hand (screen-left), muzzle down toward the deck; left hand relaxed at his side
    drawRifle(-86, -214, -132, -22);
    // right arm down gripping the stock
    strokeLimb(ctx, [[-62, -292], [-88, -250], [-82, -216]], 44, gradLin(ctx, -102, -294, -46, -204, [[0, '#0c0f10'], [0.42, '#332e22'], [0.8, '#6e5f40'], [1, '#e8c48c']]), rim, 1, 0.66);
    drawHand(ctx, -76, -212, 32, 0.24, { skin: '#b27c56', skinLit: '#ffd2a4', skinShade: '#6a402c', grip: 0.9, light: 1, seed: 7 });
    // left arm hanging, hand loose near the belt
    strokeLimb(ctx, [[58, -292], [74, -234], [72, -182]], 42, gradLin(ctx, 48, -294, 96, -176, [[0, '#0c0f10'], [0.42, '#332e22'], [0.8, '#6e5f40'], [1, '#f4d09a']]), rim, 1, 0.78);
    drawHand(ctx, 74, -160, 30, 0.12, { skin: '#b27c56', skinLit: '#ffd4a8', skinShade: '#6a402c', grip: 0.35, light: 1, seed: 11 });
  } else {
    // survivor: rifle held across the body in both hands, low-ready, guarding the gate
    drawRifle(58, -212, -106, -156);
    // right arm (screen-left) bent to the stock
    strokeLimb(ctx, [[-62, -292], [-74, -238], [-28, -214]], 44, gradLin(ctx, -96, -294, -18, -204, [[0, '#0b0e0f'], [0.42, '#2e2b20'], [0.8, '#62573c'], [1, '#e8c48c']]), rim, 1, 0.6);
    drawHand(ctx, -8, -212, 31, -0.5, { skin: '#a2704e', skinLit: '#f4c490', skinShade: '#5e3826', grip: 0.9, light: -1, seed: 7 });
    // left arm (screen-right) supporting the fore-end
    strokeLimb(ctx, [[58, -292], [66, -240], [6, -196]], 44, gradLin(ctx, 46, -294, -2, -186, [[0, '#0b0e0f'], [0.42, '#2e2b20'], [0.8, '#62573c'], [1, '#f4d09a']]), rim, 1, 0.66);
    drawHand(ctx, -24, -178, 31, -0.7, { skin: '#a2704e', skinLit: '#f4c490', skinShade: '#5e3826', grip: 0.88, light: -1, seed: 11 });
    // warm floodlight bounce from the gate (screen-left)
    softEllipse(ctx, -76, -230, 80, 110, '#ffb868', 0.24, 'screen');
    // cold rain rim on the right side
    softEllipse(ctx, 68, -290, 44, 70, '#a9c0cb', 0.28, 'screen');
  }
  ctx.restore();
}

function paintMuldoonDawn(ctx: Ctx): void {
  const horizonY = 404;
  const sunX = 1128, sunY = 368;
  const rnd = makeRng(4411);
  // ---- hard-won dawn
  paintSky(ctx, {
    horizonY, sunX, sunY, sunStrength: 0.98, sunSigma: 0.12,
    stormX: 120, stormY: 44, stormRadius: 1.0, stormStrength: 0.9,
    cloudCover: 0.44, cloudScale: 1.0, shear: 0.14, seed: 41, palette: DAWN_SKY,
  });
  paintSkyDetails(ctx, { horizonY, sunX, sunY, sunStrength: 0.98, seed: 41, warm: '#ffc47c', cool: '#8fa2b0', storm: '#121b26', rays: 11, rayAlpha: 1, birds: 3 });
  paintCloudBanks(ctx, { seed: 41, sunX, sunY, horizonY, storm: '#121b26', cool: '#4c5b6b', warm: '#ffc47c', dark: '#0d151f', strength: 0.98, sunCover: 0.8 });
  paintCloudStreaks(ctx, { seed: 41, sunX, sunY, horizonY, warm: '#ffc47c', dark: '#111a24', storm: '#0b1219', cool: '#5a6a7a', strength: 0.96 });

  // ---- sea on the right half, dark jungle mass on the left
  paintWater(ctx, { horizonY, sunX, sunStrength: 0.98, seed: 71, palette: DAWN_WATER, strokes: 460, leftDark: 0.5, rainRings: 10, dim: 0.96 });
  paintJungleRidge(ctx, { x0: -80, x1: 820, baseY: horizonY + 6, height: 148, seed: 47, color: '#0e1c20', colorNear: '#081216', rimColor: '#e8a064', rimSide: 1, rimAlpha: 0.48, texture: 1.4, palms: 10, mistBase: '#f0b27e' });
  paintJungleRidge(ctx, { x0: 520, x1: 1060, baseY: horizonY + 4, height: 82, seed: 49, color: '#1c2c30', colorNear: '#122024', rimColor: '#f2b27a', rimSide: 1, rimAlpha: 0.44, texture: 0.9, palms: 5 });
  mistBand(ctx, horizonY + 8, 24, '#ffd09a', 0.42, 'screen');
  // sun shimmer under the sun (between gate and boat)
  softEllipse(ctx, sunX - 10, horizonY + 4, 420, 40, '#ffca8c', 0.36, 'screen');
  paintReflection(ctx, { x: sunX, y: horizonY + 4, w: 260, h: 340, color: '#ffcf92', color2: '#ffe8c4', alpha: 0.46, seed: 73, dashes: 66, taper: 0.15 });
  mistBand(ctx, horizonY + 62, 44, '#ffd2a0', 0.24, 'screen');

  // ---- dock: wet planks from x≈300 to right; dark water at far left bottom
  paintPiling(ctx, 342, 582, 860, 38, { seed: 11, rim: '#ffd9a2' });
  paintPiling(ctx, 408, 600, 870, 32, { seed: 13, rim: '#ffd9a2' });
  paintWoodSurface(ctx, {
    farX0: 400, farX1: 1600, farY: 648, nearX0: 80, nearX1: 2100, nearY: 980,
    cols: 12, rows: 8, seed: 79,
    base: '#6b4c32', baseAlt: '#87613e', dark: '#1b120c', grain: '#100b07', gap: '#070504', highlight: '#ffe3b4',
    rowPower: 1.68, grainAlpha: 0.32, tone: 0.9,
  });
  paintSheen(ctx, { x: 720, y: 630, w: 900, h: 380, color: '#ffc47c', alpha: 0.44 });
  paintSheen(ctx, { x: 100, y: 680, w: 520, h: 300, color: '#2c4654', alpha: 0.36 });
  ctx.save();
  ctx.fillStyle = gradLin(ctx, 0, 0, 760, 0, [[0, 'rgba(5,10,14,0.76)'], [0.55, 'rgba(5,10,14,0.36)'], [1, 'rgba(5,10,14,0)']]);
  ctx.fillRect(0, 600, 780, 320);
  ctx.restore();
  paintPuddle(ctx, { x: 640, y: 842, rx: 104, ry: 24, seed: 81, dark: '#14130f', sky: '#ffd19a', warm: '#ffcf92', warmX: 1050, rings: 3, alpha: 0.62, highlight: '#ffeacb' });
  paintPuddle(ctx, { x: 986, y: 876, rx: 96, ry: 20, seed: 82, dark: '#13120f', sky: '#ffd19a', warm: '#ffc988', warmX: 1130, rings: 2, alpha: 0.56 });

  // ---- muddy bank / fern line inside the gate opening
  paintGateBank(ctx, { x0: 540, x1: 1040, topY: 556, baseY: 676, warm: true, seed: 61 });
  mistBand(ctx, 566, 26, '#c9d3c8', 0.32, 'screen');
  // raptors retreating through the gate into the treeline
  paintRaptor(ctx, 792, 560, 104, -1, { rim: '#ffd08c', eye: '#ffcf5a', alpha: 0.96, mist: 0.6, seed: 3, crouch: 0.4 });
  paintRaptor(ctx, 706, 546, 92, -1, { rim: '#ffd08c', eye: '#ffc84a', alpha: 0.92, mist: 0.8, seed: 5 });
  paintRaptor(ctx, 634, 530, 80, -1, { rim: '#f2b878', eye: '#ffc040', alpha: 0.82, mist: 1, seed: 7 });
  mistBand(ctx, 520, 30, '#f2c898', 0.32, 'screen');

  // ---- dock gate, swung open
  paintGate(ctx, 752, 664, 1.06, { warm: true, seed: 21, lamp: true });

  // ---- trap line across the dock + the last trap (sprung), shell casings, ribbon
  // trip line from the gate post toward the foreground
  ctx.save();
  ctx.strokeStyle = 'rgba(54,44,30,0.9)';
  ctx.lineWidth = 3.4;
  ctx.beginPath();
  ctx.moveTo(690, 668);
  ctx.quadraticCurveTo(760, 760, 862, 862);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,214,160,0.5)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(692, 666);
  ctx.quadraticCurveTo(762, 758, 864, 860);
  ctx.stroke();
  // warning ribbon flags along the trip line
  for (const [fx, fy] of [[726, 712], [788, 780], [840, 834]] as Array<[number, number]>) {
    ctx.save();
    ctx.translate(fx, fy);
    ctx.rotate(0.5);
    fillShape(ctx, [[0, 0], [18, -8], [24, 4], [12, 14]], '#e8a23a', true, 0.6);
    ctx.strokeStyle = 'rgba(50,36,20,0.7)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(4, 2);
    ctx.lineTo(16, 2);
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();

  // ---- boat at right, gangway, everyone boarding / safe
  paintBoatSide(ctx, { x: 1524, y: 684, s: 0.94, warm: true, seed: 39, figures: 'boarding', wake: false });
  paintGangway(ctx, 1104, 762, 1246, 616, 84, { warm: true, rim: '#ffe0b0', seed: 43 });
  // a duffel / med crate on the dock by the gangway
  paintCrate(ctx, 1182, 780, 74, 56, { tone: 'warm', rim: '#ffe0b0', seed: 14 });

  // ---- Muldoon, rifle lowered, watching the raptors go
  drawMuldoon(ctx, 1052, 884, 1.06, { mode: 'dawn' });
  softEllipse(ctx, 1010, 856, 120, 24, '#ffb868', 0.24, 'screen');
  // the sprung trap left in the foreground, trail line running back toward the gate
  paintTrap(ctx, 878, 844, 1.32, { warm: true, sprung: true, glow: 0.28, chainTo: [690, 884], ribbon: '#d86a34', seed: 17 });
  // spent shells on the deck
  for (const [sx, sy, sa] of [[806, 888, 0.4], [832, 880, -0.3], [952, 878, 0.8]] as Array<[number, number, number]>) {
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(sa);
    ctx.fillStyle = '#c9a45c';
    roundRect(ctx, -9, -3.4, 18, 6.8, 2.4);
    ctx.fill();
    ctx.fillStyle = '#e8b86a';
    roundRect(ctx, -9, -3.4, 8, 6.8, 2.4);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,232,180,0.8)';
    ctx.fillRect(-6, -2.4, 10, 1.6);
    ctx.restore();
  }

  // ---- atmosphere: golden mist, light drizzle, birds, flare
  paintMist(ctx, { horizonY: horizonY + 20, seed: 87, color: '#ffd2a0', alpha: 0.24, bands: 4, warm: '#ffe2bc', warmX: 1080 });
  paintSplashes(ctx, { seed: 77, count: 34, y0: 660, y1: 890, x0: 560, x1: 1600, color: '#ffe3bc', alpha: 0.22 });
  paintRain(ctx, {
    seed: 87, strength: 0.34, slant: 0.22, color: '#d9d4c8', brightColor: '#fff0d2',
    backlit: [{ x: 1090, y: 420, r: 360, color: '#ffd79a', intensity: 0.8 }, { x: 620, y: 360, r: 160, color: '#ffd79a', intensity: 0.5 }],
  });
  paintVignette(ctx, { strength: 0.56, warm: 0.24, cool: 0.2, centerX: 0.64, centerY: 0.46 });
  paintTextScrim(ctx, { left: 0.64, bottom: 0.5, top: 0.1, stop: 0.46 });
  paintGrain(ctx, 0.12, 4101);
  void rnd;
}

function paintMuldoonSurvivor(ctx: Ctx): void {
  const horizonY = 400;
  const sunX = 1312, sunY = 366;
  const rnd = makeRng(4477);
  // ---- cold, rain-soaked storm lingering
  paintSky(ctx, {
    horizonY, sunX, sunY, sunStrength: 0.32, sunSigma: 0.09,
    stormX: 260, stormY: 52, stormRadius: 1.45, stormStrength: 1.0,
    cloudCover: 0.42, cloudScale: 1.06, shear: 0.22, seed: 42, palette: GREY_SKY,
  });
  paintSkyDetails(ctx, { horizonY, sunX, sunY, sunStrength: 0.32, seed: 42, warm: '#b8c2c6', cool: '#5e6d77', storm: '#0a1118', rays: 0, sunDisc: false });
  paintCloudBanks(ctx, { seed: 42, sunX, sunY, horizonY, storm: '#0b1219', cool: '#48545f', warm: '#aebbc1', dark: '#0d141b', strength: 1.2, sunCover: 0.75 });
  paintCloudStreaks(ctx, { seed: 42, sunX, sunY, horizonY, warm: '#aebbc1', dark: '#0f161d', storm: '#090f15', cool: '#4d5964', strength: 1.2, slant: -0.16, count: 340 });
  glow(ctx, sunX, horizonY - 8, 300, '#b6c3c9', 0.34, 'screen', 0.32);
  glow(ctx, sunX, horizonY - 6, 96, '#d6dfe2', 0.26, 'screen', 0.4);

  // ---- sea & dark jungle
  paintWater(ctx, { horizonY, sunX, sunStrength: 0.36, seed: 72, palette: GREY_WATER, strokes: 520, leftDark: 0.66, rainRings: 50, dim: 0.9 });
  paintJungleRidge(ctx, { x0: -80, x1: 840, baseY: horizonY + 6, height: 150, seed: 51, color: '#0d1a1f', colorNear: '#071115', rimColor: '#9fb0b8', rimSide: 1, rimAlpha: 0.2, texture: 1.4, palms: 10, mistBase: '#7f929c' });
  paintJungleRidge(ctx, { x0: 500, x1: 1020, baseY: horizonY + 4, height: 78, seed: 53, color: '#18262c', colorNear: '#101c21', rimColor: '#aebbc1', rimSide: 1, rimAlpha: 0.24, texture: 0.85, palms: 5 });
  mistBand(ctx, horizonY + 8, 26, '#9fb0b8', 0.42, 'screen');
  mistBand(ctx, horizonY + 68, 46, '#8396a0', 0.36, 'screen');

  // ---- muddy bank / fern line inside the gate opening
  paintGateBank(ctx, { x0: 490, x1: 1000, topY: 558, baseY: 680, warm: false, seed: 63 });
  // ---- waiting raptors in the dark beyond the gate: faint shapes + eye glints
  ctx.save();
  for (const [ex, ey, r] of [[648, 500, 1.0], [690, 514, 0.9], [744, 492, 1.1], [782, 522, 0.85]] as Array<[number, number, number]>) {
    softEllipse(ctx, ex - 20, ey + 14, 50 * r, 30 * r, '#050c0f', 0.9, 'source-over');
  }
  ctx.restore();
  paintRaptor(ctx, 756, 574, 96, -1, { rim: '#aebcc2', eye: '#ffcf5a', alpha: 0.52, mist: 0.9, seed: 13 });
  paintRaptor(ctx, 676, 560, 88, -1, { rim: '#aebcc2', eye: '#ffc84a', alpha: 0.42, mist: 1, seed: 15 });
  // eye glints only (the rest is darkness)
  for (const [ex, ey] of [[628, 492], [644, 494], [708, 506], [724, 508], [802, 500], [818, 502]] as Array<[number, number]>) {
    const r2 = makeRng(ex);
    ctx.fillStyle = 'rgba(255,212,90,0.96)';
    ctx.beginPath();
    ctx.ellipse(ex, ey, 3.2 + r2() * 1.4, 2.1 + r2(), 0.1, 0, TAU);
    ctx.fill();
    glow(ctx, ex, ey, 12 + r2() * 6, '#ffc84a', 0.82, 'screen');
  }
  mistBand(ctx, 536, 34, '#aebcc2', 0.32, 'screen');

  // ---- dock with gate on the left, wet planks across the foreground
  paintPiling(ctx, 330, 592, 860, 40, { seed: 23, rim: '#c6d4d9', light: '#6e7c80', mid: '#3c4648', dark: '#0c1214' });
  paintPiling(ctx, 396, 610, 870, 34, { seed: 25, rim: '#c6d4d9', light: '#6e7c80', mid: '#3c4648', dark: '#0c1214' });
  paintWoodSurface(ctx, {
    farX0: 400, farX1: 1600, farY: 650, nearX0: 80, nearX1: 2100, nearY: 980,
    cols: 12, rows: 8, seed: 92,
    base: '#3a3c3b', baseAlt: '#4a4a47', dark: '#0e1113', grain: '#090b0c', gap: '#060808', highlight: '#d2dde0',
    rowPower: 1.68, grainAlpha: 0.24, tone: 0.96,
  });
  paintSheen(ctx, { x: 720, y: 640, w: 900, h: 380, color: '#9fb6c0', alpha: 0.2 });
  paintSheen(ctx, { x: 980, y: 640, w: 520, h: 360, color: '#ffc47e', alpha: 0.22 });
  ctx.save();
  ctx.fillStyle = gradLin(ctx, 0, 0, 780, 0, [[0, 'rgba(4,8,11,0.8)'], [0.55, 'rgba(4,8,11,0.4)'], [1, 'rgba(4,8,11,0)']]);
  ctx.fillRect(0, 600, 800, 330);
  ctx.restore();
  paintPuddle(ctx, { x: 668, y: 856, rx: 106, ry: 24, seed: 94, dark: '#0a1013', sky: '#9fb3bb', warm: '#ffcf94', warmX: 1360, rings: 4, alpha: 0.66, highlight: '#d2dde0' });
  paintPuddle(ctx, { x: 1040, y: 884, rx: 118, ry: 24, seed: 95, dark: '#0a1013', sky: '#9fb3bb', warm: '#ffcf94', warmX: 1300, rings: 3, alpha: 0.6, highlight: '#d2dde0' });
  paintPuddle(ctx, { x: 1420, y: 862, rx: 86, ry: 20, seed: 96, dark: '#0a1013', sky: '#a7bac2', warm: '#ffc988', warmX: 1480, rings: 3, alpha: 0.56 });

  // ---- the gate, half-open, floodlight burning in the rain
  paintGate(ctx, 706, 668, 1.06, { warm: false, seed: 23, lamp: true });

  // ---- boat pulling away at the right edge, warm lamps, silhouettes looking back
  paintBoatSide(ctx, { x: 1552, y: 724, s: 0.86, warm: false, seed: 41, figures: 'safe', wake: true });
  // bow wave & wash spreading from the departing boat
  paintWake(ctx, { x0: 1290, y0: 760, x1: 1080, y1: 812, w0: 76, w1: 130, seed: 77, color: '#e2e9e9', alpha: 0.46, warm: '#c6d3d8', streaks: 70 });
  softEllipse(ctx, 1330, 780, 180, 28, '#060d12', 0.44, 'source-over');
  // warm spill from the boat across the wet deck edge
  softEllipse(ctx, 1420, 742, 220, 54, '#ffc47e', 0.24, 'screen');

  // ---- the trap left behind in the foreground, chain trailing toward the gate
  ctx.save();
  ctx.strokeStyle = 'rgba(140,150,150,0.9)';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(870, 846);
  ctx.quadraticCurveTo(960, 888, 1090, 880);
  ctx.stroke();
  ctx.restore();
  paintTrap(ctx, 1186, 862, 1.44, { warm: false, sprung: false, glow: 0.18, chainTo: [900, 852], ribbon: '#c9662f', seed: 19 });
  // marker peg + ribbon beside the trap
  ctx.save();
  ctx.translate(1078, 830);
  ctx.rotate(-0.12);
  ctx.fillStyle = '#4a3c2a';
  roundRect(ctx, -4, -34, 8, 44, 2);
  ctx.fill();
  fillShape(ctx, [[2, -34], [28, -42], [36, -28], [22, -16], [4, -20]], gradLin(ctx, 2, -42, 36, -18, [[0, '#c9662f'], [0.6, '#e8934a'], [1, '#ffd0a0']]), true, 0.7);
  ctx.restore();
  // spent shells + an empty trap marker
  for (const [sx, sy, sa] of [[1130, 894, 0.3], [1264, 884, -0.4]] as Array<[number, number, number]>) {
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(sa);
    ctx.fillStyle = '#b9a06a';
    roundRect(ctx, -9, -3.4, 18, 6.8, 2.4);
    ctx.fill();
    ctx.fillStyle = '#e2c07a';
    roundRect(ctx, -9, -3.4, 8, 6.8, 2.4);
    ctx.fill();
    ctx.restore();
  }

  // ---- Muldoon standing guard at the gate, rifle across his body, grim duty
  drawMuldoon(ctx, 978, 890, 1.1, { mode: 'survivor' });
  // cold rim from the sky + warm lamp edge on his left
  softEllipse(ctx, 900, 780, 150, 180, '#ffb868', 0.24, 'screen');
  softEllipse(ctx, 1030, 560, 90, 150, '#a9c0cb', 0.18, 'screen');

  // ---- rain, splashes, mist, grade
  paintMist(ctx, { horizonY: horizonY + 80, seed: 89, color: '#8fa1aa', alpha: 0.26, bands: 4, warm: '#c6d0d2', warmX: 1380 });
  paintSplashes(ctx, { seed: 79, count: 140, y0: 650, y1: 890, x0: 480, x1: 1600, color: '#d5dfe2', alpha: 0.36 });
  paintRain(ctx, {
    seed: 89, strength: 1.06, slant: 0.26, color: '#c6d2d8', brightColor: '#eaf0f0',
    backlit: [{ x: 600, y: 430, r: 200, color: '#ffd8a2', intensity: 0.55 }, { x: 1480, y: 660, r: 260, color: '#ffcf94', intensity: 0.42 }, { x: 1320, y: 410, r: 300, color: '#d5dfe2', intensity: 0.4 }],
  });
  paintVignette(ctx, { strength: 0.62, warm: 0.06, cool: 0.26, centerX: 0.62, centerY: 0.44 });
  paintTextScrim(ctx, { left: 0.64, bottom: 0.54, top: 0.12, stop: 0.48 });
  paintGrain(ctx, 0.15, 4201);
  void rnd;
}

/* ============================================================================
 * Public API
 * ========================================================================== */

export function createEndingCards(): EndingCards {
  const keys = [
    'grant:dawn', 'grant:survivor',
    'sattler:dawn', 'sattler:survivor',
    'malcolm:dawn', 'malcolm:survivor',
    'muldoon:dawn', 'muldoon:survivor',
  ] as const;
  const cards: EndingCards = {};
  for (const key of keys) {
    const c = newCanvas(W, H);
    const ctx = c.getContext('2d')!;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    switch (key) {
      case 'grant:dawn': paintGrantDawn(ctx); break;
      case 'grant:survivor': paintGrantSurvivor(ctx); break;
      case 'sattler:dawn': paintSattlerDawn(ctx); break;
      case 'sattler:survivor': paintSattlerSurvivor(ctx); break;
      case 'malcolm:dawn': paintMalcolmDawn(ctx); break;
      case 'malcolm:survivor': paintMalcolmSurvivor(ctx); break;
      case 'muldoon:dawn': paintMuldoonDawn(ctx); break;
      case 'muldoon:survivor': paintMuldoonSurvivor(ctx); break;
    }
    cards[key] = c;
  }
  return cards;
}
