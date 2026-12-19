/**
 * Shared drawing kit for the original screen artwork (paper-cut / screen-print
 * movie-poster style). Everything here is deterministic and dependency-free so
 * the same SVG is produced on every load.
 */
import { FONTS, PALETTE } from '../tokens';

export const P = PALETTE;
export const F = FONTS;

/** Compact number formatting for path data. */
export const n = (v: number): string => {
  const r = Math.round(v * 10) / 10;
  return Number.isInteger(r) ? String(r) : r.toFixed(1);
};

/** Deterministic PRNG (mulberry32). */
export function rng(seed: number): () => number {
  let a = (seed * 2654435761) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

/** Build a font-family attribute without raw single quotes (data-URL safe). */
export const fontAttr = (stack: string): string => `font-family="${stack.replace(/"/g, '&quot;')}"`;

/** Escape text for XML. */
export function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

export interface GrainIds {
  grain: string;
  fiber: string;
  speck?: string;
}

/**
 * Film-grain / paper-fibre filters. Apply via `paperOverlay`.
 * `grain` = fine paper tooth, `fiber` = coarse pressed-paper mottling.
 */
export function grainDefs(ids: GrainIds, seed = 7): string {
  const s = seed;
  return (
    `<filter id="${ids.grain}" x="-2%" y="-2%" width="104%" height="104%" color-interpolation-filters="sRGB">` +
    `<feTurbulence type="fractalNoise" baseFrequency="0.86" numOctaves="2" seed="${s}" stitchTiles="stitch"/>` +
    `<feColorMatrix type="saturate" values="0"/>` +
    `<feComponentTransfer><feFuncA type="linear" slope="1.15" intercept="-0.12"/></feComponentTransfer>` +
    `</filter>` +
    `<filter id="${ids.fiber}" x="-2%" y="-2%" width="104%" height="104%" color-interpolation-filters="sRGB">` +
    `<feTurbulence type="fractalNoise" baseFrequency="0.011 0.019" numOctaves="3" seed="${s + 3}" stitchTiles="stitch"/>` +
    `<feColorMatrix type="saturate" values="0"/>` +
    `<feComponentTransfer><feFuncA type="linear" slope="0.95" intercept="0"/></feComponentTransfer>` +
    `</filter>`
  );
}

export function paperOverlay(w: number, h: number, ids: GrainIds, grainOpacity = 0.46, fiberOpacity = 0.34): string {
  return (
    `<rect width="${w}" height="${h}" filter="url(#${ids.fiber})" opacity="${fiberOpacity}" style="mix-blend-mode:soft-light"/>` +
    `<rect width="${w}" height="${h}" filter="url(#${ids.grain})" opacity="${grainOpacity}" style="mix-blend-mode:overlay"/>`
  );
}

/** Soft-edged vignette rectangle. */
export function vignette(
  w: number,
  h: number,
  id: string,
  opts: { color?: string; opacity?: number; rx?: number; ry?: number; inner?: string } = {},
): string {
  const { color = P.black, opacity = 0.82, rx = 0.62, ry = 0.62, inner = '40%' } = opts;
  return (
    `<radialGradient id="${id}" cx="50%" cy="48%" r="${Math.max(rx, ry)}" gradientTransform="translate(0.5 0.48) scale(1 ${(ry / Math.max(rx, ry)).toFixed(2)}) translate(-0.5 -0.48)">` +
    `<stop offset="${inner}" stop-color="${color}" stop-opacity="0"/>` +
    `<stop offset="0.78" stop-color="${color}" stop-opacity="${opacity * 0.55}"/>` +
    `<stop offset="1" stop-color="${color}" stop-opacity="${opacity}"/>` +
    `</radialGradient>` +
    `<rect width="${w}" height="${h}" fill="url(#${id})"/>`
  );
}

/* ------------------------------------------------------------------ */
/* Rain, mist, stars, bokeh                                            */
/* ------------------------------------------------------------------ */

export interface RainOpts {
  w: number;
  h: number;
  count: number;
  seed?: number;
  x0?: number;
  x1?: number;
  y0?: number;
  y1?: number;
  lenMin?: number;
  lenMax?: number;
  /** Degrees from vertical, positive leans like wind blowing left-to-right (top-right to bottom-left). */
  angle?: number;
  color?: string;
  width?: number;
  opacity?: number;
}

/** One rain layer as a single stroked path (compact, fast). */
export function rainLayer(o: RainOpts): string {
  const rr = rng(o.seed ?? 11);
  const x0 = o.x0 ?? -40;
  const x1 = o.x1 ?? o.w + 40;
  const y0 = o.y0 ?? -30;
  const y1 = o.y1 ?? o.h + 20;
  const lenMin = o.lenMin ?? 26;
  const lenMax = o.lenMax ?? 84;
  const ang = ((o.angle ?? 14) * Math.PI) / 180;
  const dx = -Math.tan(ang);
  let d = '';
  for (let i = 0; i < o.count; i++) {
    const x = x0 + rr() * (x1 - x0);
    const y = y0 + rr() * (y1 - y0);
    const l = lenMin + rr() * (lenMax - lenMin);
    d += `M${n(x)} ${n(y)}l${n(dx * l)} ${n(l)}`;
  }
  return `<path d="${d}" fill="none" stroke="${o.color ?? P.fog}" stroke-width="${o.width ?? 1.2}" stroke-linecap="round" opacity="${o.opacity ?? 0.22}"/>`;
}

/** Slanted rain plus a few brighter near streaks and ground splashes. */
export function rainSet(
  w: number,
  h: number,
  seed: number,
  opts: { intensity?: number; color?: string; warm?: string; splashes?: boolean } = {},
): string {
  const k = opts.intensity ?? 1;
  const c = opts.color ?? P.fog;
  const warm = opts.warm ?? P.gold;
  let s = '';
  s += rainLayer({ w, h, count: Math.round(90 * k), seed: seed + 1, lenMin: 18, lenMax: 46, angle: 13, color: c, width: 0.9, opacity: 0.16 });
  s += rainLayer({ w, h, count: Math.round(64 * k), seed: seed + 2, lenMin: 34, lenMax: 74, angle: 15, color: c, width: 1.3, opacity: 0.22 });
  s += rainLayer({ w, h, count: Math.round(30 * k), seed: seed + 3, lenMin: 58, lenMax: 120, angle: 17, color: warm, width: 1.8, opacity: 0.24 });
  s += rainLayer({ w, h, count: Math.round(16 * k), seed: seed + 5, lenMin: 74, lenMax: 150, angle: 18, color: P.white, width: 1.5, opacity: 0.2 });
  if (opts.splashes) {
    const rr = rng(seed + 9);
    let d = '';
    for (let i = 0; i < Math.round(46 * k); i++) {
      const x = rr() * w;
      const y = h * (0.6 + rr() * 0.38);
      const rw = 3 + rr() * 12;
      d += `M${n(x - rw)} ${n(y)}q${n(rw)} ${n(-2 - rr() * 2)} ${n(rw * 2)} 0`;
    }
    s += `<path d="${d}" fill="none" stroke="${c}" stroke-width="1.5" stroke-linecap="round" opacity="0.26"/>`;
  }
  return s;
}

/** Soft mist/fog band built from overlapping radial gradients. */
export function mistBand(
  w: number,
  y: number,
  id: string,
  color: string = P.mist,
  opacity = 0.32,
  x0 = 0,
  x1 = 1,
): string {
  return (
    `<radialGradient id="${id}" cx="50%" cy="50%" r="50%">` +
    `<stop offset="0" stop-color="${color}" stop-opacity="${opacity}"/>` +
    `<stop offset="0.6" stop-color="${color}" stop-opacity="${opacity * 0.45}"/>` +
    `<stop offset="1" stop-color="${color}" stop-opacity="0"/>` +
    `</radialGradient>` +
    `<ellipse cx="${n((x0 + x1) * 0.5 * w)}" cy="${n(y)}" rx="${n(((x1 - x0) * w) / 2)}" ry="${n(Math.max(26, w * 0.042))}" fill="url(#${id})"/>`
  );
}

/** Tiny radial glow disc. */
export function glowCircle(cx: number, cy: number, r: number, id: string, color: string, opacity = 0.8, stops: [number, number][] = []): string {
  const st = stops.length
    ? stops
    : [
        [0, 1],
        [0.35, 0.55],
        [0.7, 0.16],
        [1, 0],
      ];
  return (
    `<radialGradient id="${id}" cx="50%" cy="50%" r="50%">` +
    st.map(([o, a]) => `<stop offset="${o}" stop-color="${color}" stop-opacity="${a * opacity}"/>`).join('') +
    `</radialGradient>` +
    `<circle cx="${n(cx)}" cy="${n(cy)}" r="${n(r)}" fill="url(#${id})"/>`
  );
}

/* ------------------------------------------------------------------ */
/* Foliage generators                                                  */
/* ------------------------------------------------------------------ */

/**
 * Palm / fern frond silhouette: a curved serrated feather.
 * Origin at the base, main axis pointing along +x, drooping along +y.
 */
export function frondD(
  len: number,
  width: number,
  droop = 0.35,
  serrations = 9,
  seed = 1,
  lift = 0.18,
): string {
  const rr = rng(seed);
  const spine = (t: number): [number, number] => [len * t, len * (lift * Math.sin(Math.PI * t) + droop * t * t)];
  const norm = (t: number): [number, number] => {
    const e = 0.01;
    const a = spine(Math.max(0, t - e));
    const b = spine(Math.min(1, t + e));
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const l = Math.hypot(dx, dy) || 1;
    return [-dy / l, dx / l];
  };
  const pts: string[] = [];
  // upper edge, base -> tip
  for (let i = 0; i <= serrations; i++) {
    const t = 0.06 + (i / serrations) * 0.92;
    const [sx, sy] = spine(t);
    const [nx, ny] = norm(t);
    const profile = Math.sin(Math.PI * Math.pow(t, 0.72)) * (0.85 + rr() * 0.3);
    const l = (width * profile) / 2 + (i === 0 ? 0 : 0);
    pts.push(`${n(sx - nx * l)} ${n(sy - ny * l)}`);
    if (i < serrations) {
      const tm = t + 0.5 / serrations;
      const [mx, my] = spine(tm);
      const [mnx, mny] = norm(tm);
      const ml = (width * Math.sin(Math.PI * Math.pow(Math.min(1, tm), 0.72)) * 0.34) / 2;
      pts.push(`${n(mx - mnx * ml)} ${n(my - mny * ml)}`);
    }
  }
  // lower edge, tip -> base
  for (let i = serrations; i >= 0; i--) {
    const t = 0.06 + (i / serrations) * 0.92;
    const [sx, sy] = spine(t);
    const [nx, ny] = norm(t);
    const profile = Math.sin(Math.PI * Math.pow(t, 0.72)) * (0.85 + rr() * 0.3);
    const l = (width * profile) / 2;
    pts.push(`${n(sx + nx * l)} ${n(sy + ny * l)}`);
    if (i > 0) {
      const tm = t - 0.5 / serrations;
      const [mx, my] = spine(tm);
      const [mnx, mny] = norm(tm);
      const ml = (width * Math.sin(Math.PI * Math.pow(Math.max(0, tm), 0.72)) * 0.34) / 2;
      pts.push(`${n(mx + mnx * ml)} ${n(my + mny * ml)}`);
    }
  }
  return `M${pts.join('L')}Z`;
}

/** Broad banana / broadleaf shape with a wavy edge. Origin at stem, pointing +x. */
export function leafD(len: number, width: number, droop = 0.28, seed = 1, waves = 4): string {
  const rr = rng(seed);
  const top: string[] = [];
  const bot: string[] = [];
  const steps = waves * 2;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const x = len * t;
    const arch = len * (0.12 * Math.sin(Math.PI * t) + droop * t * t);
    const w = (width / 2) * Math.sin(Math.PI * Math.pow(t, 0.78)) * (0.86 + rr() * 0.24);
    top.push(`${n(x)} ${n(arch - w)}`);
    bot.push(`${n(x)} ${n(arch + w)}`);
  }
  const tip = `${n(len)} ${n(len * (droop + 0.06))}`;
  return `M0 0Q${n(len * 0.18)} ${n(-width * 0.42)} ${top[1]}L${top.slice(2).join('L')}L${tip}L${bot.slice(1, -1).reverse().join('L')}Q${n(len * 0.18)} ${n(width * 0.42)} 0 0Z`;
}

/** A tuft of grass blades. Baseline from x0..x1 at y; blades rise by up to `h`. */
export function grassD(x0: number, x1: number, y: number, h: number, count = 14, seed = 1, lean = 0.3): string {
  const rr = rng(seed);
  let d = '';
  for (let i = 0; i < count; i++) {
    const x = x0 + rr() * (x1 - x0);
    const bh = h * (0.45 + rr() * 0.65);
    const tipX = x + (rr() - 0.5 + lean) * bh * 0.8;
    const w = 2.2 + rr() * 3.2;
    d += `M${n(x - w)} ${n(y)}Q${n(x - w * 0.4 + (tipX - x) * 0.4)} ${n(y - bh * 0.6)} ${n(tipX)} ${n(y - bh)}Q${n(x + w * 0.6 + (tipX - x) * 0.35)} ${n(y - bh * 0.5)} ${n(x + w)} ${n(y)}Z`;
  }
  return d;
}

/** Fern clump: several fronds fanned from a base point. */
export function fernClump(x: number, y: number, size: number, seed: number, color: string, count = 5, opacity = 1): string {
  const rr = rng(seed);
  let s = `<g fill="${color}" opacity="${opacity}">`;
  for (let i = 0; i < count; i++) {
    const a = -100 + (i / Math.max(1, count - 1)) * 120 + (rr() - 0.5) * 14;
    const l = size * (0.62 + rr() * 0.5);
    const w = size * (0.28 + rr() * 0.14);
    s += `<path d="${frondD(l, w, 0.42 + rr() * 0.22, 7, seed * 13 + i, 0.42)}" transform="translate(${n(x)} ${n(y)}) rotate(${n(a)})"/>`;
  }
  return s + '</g>';
}

/** Wide tropical leaf at a given anchor/angle. */
export function leaf(x: number, y: number, len: number, width: number, angle: number, seed: number, color: string, droop = 0.25, opacity = 1): string {
  return `<path d="${leafD(len, width, droop, seed)}" transform="translate(${n(x)} ${n(y)}) rotate(${n(angle)})" fill="${color}" opacity="${opacity}"/>`;
}

/** Slanted palm trunk. */
export function palmTrunk(x: number, y: number, h: number, lean: number, w: number, color: string, color2?: string): string {
  const tx = x + lean;
  const ty = y - h;
  const d = `M${n(x - w)} ${n(y)}C${n(x - w * 0.8 + lean * 0.25)} ${n(y - h * 0.35)} ${n(tx - w * 0.55 - lean * 0.2)} ${n(y - h * 0.72)} ${n(tx - w * 0.32)} ${n(ty)}L${n(tx + w * 0.4)} ${n(ty)}C${n(tx + w * 0.65 - lean * 0.15)} ${n(y - h * 0.68)} ${n(x + w * 0.85 + lean * 0.25)} ${n(y - h * 0.32)} ${n(x + w)} ${n(y)}Z`;
  let s = `<path d="${d}" fill="${color}"/>`;
  if (color2) {
    const rings = 7;
    for (let i = 0; i < rings; i++) {
      const t = (i + 0.6) / rings;
      const cx = x + lean * t * t * 0.92;
      const cy = y - h * t;
      const ww = w * (1 - t * 0.5);
      s += `<path d="M${n(cx - ww)} ${n(cy)}q${n(ww)} ${n(6 + t * 4)} ${n(ww * 2)} 0" fill="none" stroke="${color2}" stroke-width="${n(2 + (1 - t) * 2)}" opacity="0.65"/>`;
    }
  }
  return s;
}

/* ------------------------------------------------------------------ */
/* Lightning                                                           */
/* ------------------------------------------------------------------ */

export interface BoltResult {
  d: string;
  branches: string[];
}

/** Jagged lightning polyline from (x,y) heading down-ish at angle `deg` from vertical. */
export function boltPath(x: number, y: number, len: number, deg: number, seed: number, branches = 3): BoltResult {
  const rr = rng(seed);
  const rad = (deg * Math.PI) / 180;
  let px = x;
  let py = y;
  const steps = 10;
  let d = `M${n(px)} ${n(py)}`;
  const pts: [number, number][] = [[px, py]];
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const spread = Math.sin(Math.PI * t) * len * 0.12;
    px = x + Math.sin(rad) * len * t + (rr() - 0.5) * spread * 2;
    py = y + Math.cos(rad) * len * t;
    pts.push([px, py]);
    d += `L${n(px)} ${n(py)}`;
  }
  const branchList: string[] = [];
  for (let b = 0; b < branches; b++) {
    const idx = 2 + Math.floor(rr() * (steps - 4));
    const [bx, by] = pts[idx];
    const bl = len * (0.18 + rr() * 0.22);
    const dir = (rr() > 0.5 ? 1 : -1) * (0.5 + rr() * 0.45);
    let cx = bx;
    let cy = by;
    let bd = `M${n(cx)} ${n(cy)}`;
    const bsteps = 4;
    for (let j = 1; j <= bsteps; j++) {
      cx += Math.sin(rad + dir) * (bl / bsteps) + (rr() - 0.5) * 14;
      cy += Math.cos(rad + dir * 0.5) * (bl / bsteps);
      bd += `L${n(cx)} ${n(cy)}`;
    }
    branchList.push(bd);
  }
  return { d, branches: branchList };
}

/** Glowing lightning bolt (blurred halo + hot core + branches). */
export function lightningBolt(x: number, y: number, len: number, deg: number, seed: number, scale = 1, branches = 3): string {
  const { d, branches: br } = boltPath(x, y, len, deg, seed, branches);
  return (
    `<g fill="none" stroke-linecap="round" stroke-linejoin="round">` +
    `<path d="${d}" stroke="${P.gold}" stroke-width="${n(14 * scale)}" opacity="0.2" filter="url(#boltBlur)"/>` +
    `<path d="${d}" stroke="${P.gold}" stroke-width="${n(7 * scale)}" opacity="0.38"/>` +
    `<path d="${d}" stroke="${P.white}" stroke-width="${n(2.6 * scale)}"/>` +
    br.map((b) => `<path d="${b}" stroke="${P.gold}" stroke-width="${n(4.5 * scale)}" opacity="0.3"/><path d="${b}" stroke="${P.white}" stroke-width="${n(1.5 * scale)}" opacity="0.9"/>`).join('') +
    `</g>`
  );
}

export const BOLT_BLUR_DEF = `<filter id="boltBlur" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="9"/></filter>`;

/* ------------------------------------------------------------------ */
/* Shared atmosphere snippets                                          */
/* ------------------------------------------------------------------ */

/** Diagonal claw slashes (3 tapered marks). */
export function clawSlashes(x: number, y: number, len: number, gap: number, angle: number, color: string, opacity = 0.9, seed = 3): string {
  const rr = rng(seed);
  let s = `<g fill="${color}" opacity="${opacity}" transform="translate(${n(x)} ${n(y)}) rotate(${n(angle)})">`;
  for (let i = 0; i < 3; i++) {
    const oy = i * gap;
    const l = len * (0.82 + rr() * 0.3);
    const w = 5 + rr() * 4;
    s += `<path d="M0 ${n(oy)}Q${n(l * 0.45)} ${n(oy - w * 0.8)} ${n(l)} ${n(oy - w * 1.6)}Q${n(l * 0.55)} ${n(oy + w * 0.5)} ${n(w * 1.2)} ${n(oy + w * 1.8)}Z"/>`;
  }
  return s + '</g>';
}

/** Chain-link / mesh fence panel between two posts. */
export function chainPanel(x0: number, y0: number, x1: number, y1: number, rows: number, cols: number, color: string, width = 2, opacity = 0.55): string {
  let d = '';
  for (let r = 0; r <= rows; r++) {
    const t = r / rows;
    d += `M${n(lerp(x0, x1, t))} ${n(lerp(y0, y1, t))}L${n(lerp(x1, x0, t))} ${n(lerp(y1, y0, t))}`;
  }
  for (let c = 0; c <= cols; c++) {
    const t = c / cols;
    d += `M${n(lerp(x0, x1, t))} ${n(lerp(y0, y1, t))}L${n(lerp(x0, x1, 1 - t))} ${n(lerp(y1, y0, 1 - t))}`;
  }
  return `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" opacity="${opacity}"/>`;
}

/** Distant conifer/jungle canopy silhouette band. */
export function canopyBand(
  x0: number,
  x1: number,
  yBase: number,
  hMin: number,
  hMax: number,
  seed: number,
  color: string,
  count = 16,
  opacity = 1,
): string {
  const rr = rng(seed);
  const pts: string[] = [];
  const step = (x1 - x0) / count;
  const tops: [number, number][] = [];
  for (let i = 0; i <= count; i++) {
    const x = x0 + i * step;
    const h = lerp(hMin, hMax, Math.sin((i / count) * Math.PI) * 0.6 + rr() * 0.55);
    tops.push([x, yBase - h]);
  }
  let d = `M${n(x0)} ${n(yBase)}`;
  for (let i = 0; i <= count; i++) {
    const [x, top] = tops[i];
    const prevX = i === 0 ? x0 : tops[i - 1][0];
    const mx = (prevX + x) / 2;
    const bump = 16 + rr() * 26;
    d += `Q${n(mx)} ${n(Math.min(top, tops[Math.max(0, i - 1)][1]) - bump)} ${n(x)} ${n(top)}`;
  }
  d += `L${n(x1)} ${n(yBase)}Z`;
  return `<path d="${d}" fill="${color}" opacity="${opacity}"/>`;
}
