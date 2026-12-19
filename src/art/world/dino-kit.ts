/**
 * Shared anatomy helpers for the six dinosaurs: tails, theropod/quadruped
 * legs with claws, eyes and roar/impact arcs. Built for the same paper-cut /
 * screen-print look as the human sprites: flat limited-palette fills, bold ink
 * contours, halftone shadow, warm amber rim vs. cold storm-teal wet highlights.
 */
import {
  PAL,
  rgba,
  rng,
  shape,
  traceSmooth,
  traceBlob,
  traceTube,
  tracePoly,
  traceLeaf,
  strokeLine,
  tubeSide,
  tubeSamples,
  halftone,
  linear,
  radial,
  mix,
  lighten,
  darken,
  sparkle,
  glowSpot,
  type Pt,
} from './kit';

export interface DinoRamp {
  dark: string;
  base: string;
  light: string;
  belly: string;
  rim: string;
  /** optional accent stripe colour */
  stripe?: string;
  /** pale scar colour */
  scar?: string;
  /** claw / horn colour */
  claw?: string;
  eye?: string;
}

export function dimRamp(pal: DinoRamp, far: boolean, amount = 0.34): DinoRamp {
  if (!far) return pal;
  return {
    ...pal,
    dark: mix(pal.dark, PAL.ink, amount),
    base: mix(pal.base, PAL.ink, amount),
    light: mix(pal.light, PAL.ink, amount),
    belly: mix(pal.belly, PAL.ink, amount),
    rim: mix(pal.rim, PAL.ink, amount * 0.6),
    stripe: pal.stripe ? mix(pal.stripe, PAL.ink, amount) : undefined,
    scar: pal.scar ? mix(pal.scar, PAL.ink, amount * 0.5) : undefined,
    claw: pal.claw ? mix(pal.claw, PAL.ink, amount * 0.6) : undefined,
  };
}

/* ------------------------------------------------------------------ */
/* Tail                                                                */
/* ------------------------------------------------------------------ */

export interface TailOpts {
  stripe?: string;
  stripeCount?: number;
  stripeWidth?: number;
  spots?: { color: string; count: number; size: number; seed?: number };
  scars?: { pts: [number, number][]; length: number; angle: number }[];
  bellyFrac?: number;
  lw?: number;
  drop?: boolean;
}

/** A thick-to-thin tail with belly band, dorsal highlight, stripes and scars. */
export function drawTail(
  ctx: CanvasRenderingContext2D,
  pts: Pt[],
  radii: number[],
  pal: DinoRamp,
  opts: TailOpts = {},
): void {
  const { stripe, stripeCount = 6, stripeWidth = 9, spots = null, scars = [], bellyFrac = 0.58, lw = 6.4, drop = true } = opts;
  const samples = tubeSamples(pts, radii, 10);
  shape(ctx, (c) => traceTube(c, pts, radii, 10), {
    fill: pal.base,
    ink: PAL.ink,
    lw,
    drop: drop ? { dx: 2.6, dy: 4.5, color: rgba(PAL.ink, 0.42) } : null,
    inside: (c) => {
      // underside / belly band
      c.save();
      c.globalAlpha = 0.78;
      c.strokeStyle = pal.belly;
      c.lineWidth = 9;
      c.lineCap = 'round';
      traceSmooth(c, tubeSide(pts, radii, 1, bellyFrac), false);
      c.stroke();
      c.restore();
      // deeper underside shade
      c.save();
      c.globalAlpha = 0.5;
      c.strokeStyle = pal.dark;
      c.lineWidth = 7;
      c.lineCap = 'round';
      traceSmooth(c, tubeSide(pts, radii, 1, 0.82), false);
      c.stroke();
      c.restore();
      // dorsal highlight
      c.save();
      c.globalAlpha = 0.85;
      c.strokeStyle = pal.light;
      c.lineWidth = 7;
      c.lineCap = 'round';
      traceSmooth(c, tubeSide(pts, radii, -1, 0.52), false);
      c.stroke();
      c.restore();
      // warm rim along the top edge
      c.save();
      c.globalAlpha = 0.92;
      c.strokeStyle = pal.rim;
      c.lineWidth = 3.2;
      c.lineCap = 'round';
      traceSmooth(c, tubeSide(pts, radii, -1, 0.9).slice(2, Math.max(5, samples.length - 4)), false);
      c.stroke();
      c.restore();
      // halftone shadow along the lower side
      c.save();
      c.globalAlpha = 0.35;
      c.fillStyle = halftone(c, PAL.ink, 8, 1.7, 0.35);
      c.beginPath();
      c.rect(0, 0, 2000, 2000);
      c.fill();
      c.restore();
      // stripes
      if (stripe) {
        c.save();
        c.globalAlpha = 0.82;
        c.strokeStyle = stripe;
        c.lineCap = 'round';
        for (let k = 0; k < stripeCount; k += 1) {
          const t = (k + 0.8) / (stripeCount + 0.6);
          const idx = Math.min(samples.length - 1, Math.round(1 + t * (samples.length - 3)));
          const s = samples[idx];
          const a = [s.x - s.nx * s.r * 0.95, s.y - s.ny * s.r * 0.95] as Pt;
          const b = [s.x + s.nx * s.r * 0.95, s.y + s.ny * s.r * 0.95] as Pt;
          c.lineWidth = stripeWidth * (1 - t * 0.45);
          c.beginPath();
          c.moveTo(a[0] - s.tx * 5, a[1] - s.ty * 5);
          c.quadraticCurveTo(s.x + s.tx * 4, s.y + s.ty * 4, b[0] - s.tx * 6, b[1] - s.ty * 6);
          c.stroke();
        }
        c.restore();
      }
      // spots
      if (spots) {
        const r = rng(spots.seed ?? 17);
        c.save();
        c.fillStyle = spots.color;
        for (let k = 0; k < spots.count; k += 1) {
          const t = 0.06 + r() * 0.8;
          const idx = Math.min(samples.length - 1, Math.round(t * (samples.length - 1)));
          const s = samples[idx];
          const off = (r() * 2 - 1) * s.r * 0.62;
          c.globalAlpha = 0.65 + r() * 0.3;
          c.beginPath();
          c.ellipse(s.x + s.nx * off, s.y + s.ny * off, spots.size * (0.55 + r() * 0.7), spots.size * (0.4 + r() * 0.55), r() * Math.PI, 0, Math.PI * 2);
          c.fill();
        }
        c.restore();
      }
      // scars across the tail
      for (const sc of scars) {
        c.save();
        c.strokeStyle = pal.scar ?? '#d9c08a';
        c.lineWidth = 3.4;
        c.lineCap = 'round';
        c.globalAlpha = 0.9;
        for (let k = 0; k < 3; k += 1) {
          const bx = sc.pts[0][0] + k * 7;
          const by = sc.pts[0][1] + k * 4;
          c.beginPath();
          c.moveTo(bx, by);
          c.lineTo(bx + Math.cos(sc.angle) * sc.length * (0.8 + k * 0.12), by + Math.sin(sc.angle) * sc.length * (0.8 + k * 0.12));
          c.stroke();
        }
        c.restore();
      }
    },
  });
}

/* ------------------------------------------------------------------ */
/* Claws and legs                                                      */
/* ------------------------------------------------------------------ */

/** Curved claw / talon from base to tip. */
export function drawClaw(
  ctx: CanvasRenderingContext2D,
  base: Pt,
  tip: Pt,
  width: number,
  color: string,
  lw = 3,
  curve = 0.35,
): void {
  const dx = tip[0] - base[0];
  const dy = tip[1] - base[1];
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  const mx = base[0] + dx * 0.55 + nx * len * curve * 0.5;
  const my = base[1] + dy * 0.55 + ny * len * curve * 0.5;
  shape(
    ctx,
    (c) => {
      c.moveTo(base[0] + nx * width, base[1] + ny * width);
      c.quadraticCurveTo(mx + nx * width * 0.55, my + ny * width * 0.55, tip[0], tip[1]);
      c.quadraticCurveTo(mx - nx * width * 0.55, my - ny * width * 0.55, base[0] - nx * width, base[1] - ny * width);
      c.closePath();
    },
    {
      fill: color,
      ink: PAL.ink,
      lw,
      inside: (c) => {
        c.strokeStyle = rgba(PAL.white, 0.65);
        c.lineWidth = Math.max(1.2, width * 0.34);
        c.lineCap = 'round';
        c.beginPath();
        c.moveTo(base[0] + nx * width * 0.4 + dx * 0.14, base[1] + ny * width * 0.4 + dy * 0.14);
        c.quadraticCurveTo(mx + nx * width * 0.2, my + ny * width * 0.2, tip[0] - dx * 0.12, tip[1] - dy * 0.12);
        c.stroke();
      },
    },
  );
}

export interface LegSpec {
  hip: Pt;
  knee: Pt;
  ankle: Pt;
  /** ball of the foot (base of the toes) */
  ball: Pt;
  pal: DinoRamp;
  lw?: number;
  far?: boolean;
  thighR?: number;
  shinR?: number;
  footR?: number;
  toeLen?: number;
  toeSpread?: number;
  /** explicit toe tip points; overrides automatic toes */
  toes?: Pt[];
  /** toe direction (radians) for automatic toes; default slightly down-forward */
  toeDir?: number;
  /** claw style: hooked talons or blunt nails */
  claws?: 'talon' | 'nail' | 'none';
  clawLen?: number;
  /** raised sickle claw (raptor) */
  sickle?: { base: Pt; tip: Pt; width?: number };
  /** extra front toe / spur */
  markings?: boolean;
  /** warm rim colour override */
  rim?: string;
}

/**
 * Digitigrade / columnar dinosaur leg: thigh → shin → foot → toes + claws.
 * Far-side legs are automatically dimmed toward ink.
 */
export function drawDinoLeg(ctx: CanvasRenderingContext2D, spec: LegSpec): void {
  const {
    hip,
    knee,
    ankle,
    ball,
    lw = 6.4,
    far = false,
    thighR = 28,
    shinR = 16,
    footR = 11,
    toeLen = 30,
    toeSpread = 9,
    claws = 'talon',
    clawLen = 16,
    sickle = null,
    toes: explicitToes = null,
  } = spec;
  const pal = dimRamp(spec.pal, far);
  const rim = spec.rim ? mix(spec.rim, far ? PAL.ink : PAL.white, 0.05) : pal.rim;

  // thigh
  const hipMid: Pt = [(hip[0] + knee[0]) / 2 - 3, (hip[1] + knee[1]) / 2 + 2];
  const thighPts: Pt[] = [hip, hipMid, knee];
  const thighRad = [thighR, thighR * 0.9, thighR * 0.62];
  shape(ctx, (c) => traceTube(c, thighPts, thighRad, 8), {
    fill: pal.base,
    ink: PAL.ink,
    lw,
    drop: far ? null : { dx: 2.4, dy: 4, color: rgba(PAL.ink, 0.42) },
    inside: (c) => {
      // front warm light
      c.save();
      c.globalAlpha = 0.82;
      c.strokeStyle = pal.light;
      c.lineWidth = Math.max(4, thighR * 0.26);
      c.lineCap = 'round';
      traceSmooth(c, tubeSide(thighPts, thighRad, -1, 0.58), false);
      c.stroke();
      c.restore();
      // back shade
      c.save();
      c.globalAlpha = 0.72;
      c.strokeStyle = pal.dark;
      c.lineWidth = Math.max(6, thighR * 0.5);
      c.lineCap = 'round';
      traceSmooth(c, tubeSide(thighPts, thighRad, 1, 0.68), false);
      c.stroke();
      c.restore();
      // halftone shade
      c.save();
      c.globalAlpha = 0.32;
      c.fillStyle = halftone(c, PAL.ink, 8, 1.7, 0.35);
      c.fillRect(hip[0] - thighR * 2, hip[1] - thighR * 2, thighR * 4, (knee[1] - hip[1]) + thighR * 4);
      c.restore();
      // muscle creases
      c.strokeStyle = rgba(pal.dark, 0.92);
      c.lineWidth = 3;
      c.lineCap = 'round';
      for (let k = 0; k < 3; k += 1) {
        const t = 0.28 + k * 0.24;
        const mx = hip[0] + (knee[0] - hip[0]) * t;
        const my = hip[1] + (knee[1] - hip[1]) * t;
        c.beginPath();
        c.moveTo(mx - thighR * 0.34, my - 4);
        c.quadraticCurveTo(mx, my + 6, mx + thighR * 0.38, my + 1);
        c.stroke();
      }
      // rim on the leading edge
      c.strokeStyle = rim;
      c.globalAlpha = 0.95;
      c.lineWidth = 3.4;
      traceSmooth(c, tubeSide(thighPts, thighRad, -1, 0.9).slice(1), false);
      c.stroke();
    },
  });

  // shin
  const shinMid: Pt = [(knee[0] + ankle[0]) / 2 + 2, (knee[1] + ankle[1]) / 2];
  const shinPts: Pt[] = [knee, shinMid, ankle];
  const shinRad = [shinR * 1.12, shinR, shinR * 0.68];
  shape(ctx, (c) => traceTube(c, shinPts, shinRad, 8), {
    fill: pal.base,
    ink: PAL.ink,
    lw: lw * 0.94,
    inside: (c) => {
      c.save();
      c.globalAlpha = 0.82;
      c.strokeStyle = pal.light;
      c.lineWidth = Math.max(3, shinR * 0.34);
      c.lineCap = 'round';
      traceSmooth(c, tubeSide(shinPts, shinRad, -1, 0.55), false);
      c.stroke();
      c.restore();
      c.save();
      c.globalAlpha = 0.68;
      c.strokeStyle = pal.dark;
      c.lineWidth = Math.max(4, shinR * 0.52);
      c.lineCap = 'round';
      traceSmooth(c, tubeSide(shinPts, shinRad, 1, 0.66), false);
      c.stroke();
      c.restore();
      // ankle / hock creases
      c.strokeStyle = rgba(pal.dark, 0.92);
      c.lineWidth = 2.6;
      c.lineCap = 'round';
      for (let k = 0; k < 2; k += 1) {
        const mx = knee[0] + (ankle[0] - knee[0]) * (0.42 + k * 0.26);
        const my = knee[1] + (ankle[1] - knee[1]) * (0.42 + k * 0.26);
        c.beginPath();
        c.moveTo(mx - shinR * 0.5, my - 2);
        c.quadraticCurveTo(mx, my + 4, mx + shinR * 0.6, my);
        c.stroke();
      }
      c.strokeStyle = rim;
      c.globalAlpha = 0.9;
      c.lineWidth = 2.8;
      traceSmooth(c, tubeSide(shinPts, shinRad, -1, 0.88).slice(1), false);
      c.stroke();
    },
  });

  // foot / metatarsus
  const footPts: Pt[] = [ankle, [(ankle[0] + ball[0]) / 2 + 1, (ankle[1] + ball[1]) / 2], ball];
  const footRad = [footR * 0.95, footR, footR * 0.88];
  shape(ctx, (c) => traceTube(c, footPts, footRad, 7), {
    fill: pal.base,
    ink: PAL.ink,
    lw: lw * 0.9,
    inside: (c) => {
      c.save();
      c.globalAlpha = 0.8;
      c.strokeStyle = pal.light;
      c.lineWidth = Math.max(2.6, footR * 0.38);
      c.lineCap = 'round';
      traceSmooth(c, tubeSide(footPts, footRad, -1, 0.55), false);
      c.stroke();
      c.restore();
      c.save();
      c.globalAlpha = 0.7;
      c.strokeStyle = pal.dark;
      c.lineWidth = Math.max(3, footR * 0.55);
      c.lineCap = 'round';
      traceSmooth(c, tubeSide(footPts, footRad, 1, 0.66), false);
      c.stroke();
      c.restore();
      // tendril lines
      c.strokeStyle = rgba(pal.dark, 0.85);
      c.lineWidth = 2.2;
      c.beginPath();
      c.moveTo(ankle[0] + 1, ankle[1] + 2);
      c.quadraticCurveTo((ankle[0] + ball[0]) / 2, (ankle[1] + ball[1]) / 2 - 2, ball[0], ball[1] - 2);
      c.stroke();
    },
  });

  // toes
  const footAng = spec.toeDir ?? 0.1;
  const dirs = explicitToes ?? [
    [ball[0] + Math.cos(footAng - 0.3) * toeLen * 0.82 - toeSpread * 0.5, ball[1] + Math.sin(footAng - 0.3) * toeLen * 0.82 - 1],
    [ball[0] + Math.cos(footAng) * toeLen, ball[1] + Math.sin(footAng) * toeLen],
    [ball[0] + Math.cos(footAng + 0.34) * toeLen * 0.86 + toeSpread * 0.4, ball[1] + Math.sin(footAng + 0.34) * toeLen * 0.86 + 2],
  ] as Pt[];
  for (let i = 0; i < dirs.length; i += 1) {
    const tip = dirs[i];
    const mid: Pt = [(ball[0] + tip[0]) / 2, (ball[1] + tip[1]) / 2 + 2];
    shape(ctx, (c) => traceTube(c, [ball, mid, tip], [footR * 0.72, footR * 0.62, footR * 0.4], 6), {
      fill: pal.base,
      ink: PAL.ink,
      lw: lw * 0.78,
      inside: (c) => {
        c.strokeStyle = rgba(pal.light, 0.9);
        c.lineWidth = 2.6;
        c.lineCap = 'round';
        c.beginPath();
        c.moveTo(ball[0] + 3, ball[1] - footR * 0.44);
        c.quadraticCurveTo(mid[0], mid[1] - footR * 0.5, tip[0] - 3, tip[1] - 2);
        c.stroke();
        // toe knuckle
        c.strokeStyle = rgba(pal.dark, 0.9);
        c.lineWidth = 2;
        c.beginPath();
        c.moveTo(mid[0] - 3, mid[1] - 3);
        c.lineTo(mid[0] + 2, mid[1] + 3);
        c.stroke();
      },
    });
    if (claws === 'talon') {
      const ang = Math.atan2(tip[1] - ball[1], tip[0] - ball[0]);
      const cb: Pt = [tip[0] - Math.cos(ang) * 3, tip[1] - Math.sin(ang) * 3];
      const ct: Pt = [tip[0] + Math.cos(ang + 0.28) * clawLen, tip[1] + Math.sin(ang + 0.28) * clawLen];
      drawClaw(ctx, cb, ct, Math.max(3.4, footR * 0.42), pal.claw ?? '#e8dcc0', 3, 0.42);
    } else if (claws === 'nail') {
      const ang = Math.atan2(tip[1] - ball[1], tip[0] - ball[0]);
      shape(
        ctx,
        (c) => traceBlob(c, tip[0] + Math.cos(ang) * 3, tip[1] + Math.sin(ang) * 1.4 + 1.6, 6.4, 4.4, i + 4, 0.12, 8),
        { fill: pal.claw ?? '#d9c9a4', ink: PAL.ink, lw: 2.8 },
      );
    }
  }

  // raised sickle claw
  if (sickle) {
    const { base, tip, width = 6 } = sickle;
    const mid: Pt = [base[0] + (tip[0] - base[0]) * 0.4, base[1] + (tip[1] - base[1]) * 0.4 - 6];
    shape(ctx, (c) => traceTube(c, [base, mid, tip], [width, width * 0.8, width * 0.5], 6), {
      fill: pal.base,
      ink: PAL.ink,
      lw: lw * 0.8,
      inside: (c) => {
        c.strokeStyle = rgba(pal.light, 0.9);
        c.lineWidth = 2.4;
        c.lineCap = 'round';
        c.beginPath();
        c.moveTo(base[0] + 2, base[1] - width * 0.5);
        c.lineTo(tip[0] - 2, tip[1] - 2);
        c.stroke();
      },
    });
    drawClaw(ctx, [tip[0] - 2, tip[1] - 1], [tip[0] + 22, tip[1] + 6], Math.max(4.2, width * 0.7), pal.claw ?? '#e8dcc0', 3.4, 0.62);
  }
}

/* ------------------------------------------------------------------ */
/* Eyes                                                                */
/* ------------------------------------------------------------------ */

export function drawDinoEye(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  iris: string,
  opts: { slit?: boolean; angry?: boolean; browColor?: string; lw?: number; glow?: boolean } = {},
): void {
  const { slit = true, angry = true, browColor = PAL.ink, lw = 3.4, glow = true } = opts;
  if (glow) glowSpot(ctx, x, y, r * 4.4, iris, 0.42);
  // dark socket
  shape(ctx, (c) => traceBlob(c, x + (angry ? 1.4 : 0), y + 0.6, r * 1.62, r * 1.34, 3, 0.12, 9), { fill: '#141a12', ink: PAL.ink, lw: lw * 0.8 });
  // eyeball
  shape(ctx, (c) => traceBlob(c, x, y, r * 1.06, r * 0.94, 5, 0.06, 10), {
    fill: iris,
    ink: PAL.ink,
    lw: lw * 0.7,
    inside: (c) => {
      c.fillStyle = rgba(PAL.white, 0.9);
      c.beginPath();
      c.ellipse(x - r * 0.28, y - r * 0.32, r * 0.34, r * 0.26, -0.4, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = rgba(PAL.amberDeep, 0.75);
      c.beginPath();
      c.ellipse(x + r * 0.3, y + r * 0.3, r * 0.5, r * 0.36, 0.3, 0, Math.PI * 2);
      c.fill();
    },
  });
  // pupil
  if (slit) {
    ctx.save();
    ctx.fillStyle = '#0b0d08';
    ctx.beginPath();
    ctx.ellipse(x + r * 0.12, y, r * 0.22, r * 0.7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  } else {
    ctx.fillStyle = '#0b0d08';
    ctx.beginPath();
    ctx.arc(x + r * 0.12, y, r * 0.42, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = PAL.white;
  ctx.beginPath();
  ctx.arc(x - r * 0.14, y - r * 0.36, r * 0.2, 0, Math.PI * 2);
  ctx.fill();
  // brow ridge / lid
  if (angry) {
    strokeLine(
      ctx,
      [[x - r * 1.7, y - r * 1.34], [x - r * 0.2, y - r * 1.1], [x + r * 1.5, y - r * 0.62]],
      { color: browColor, lw: lw * 1.5, smooth: false },
    );
  } else {
    strokeLine(ctx, [[x - r * 1.4, y - r * 1.2], [x, y - r * 1.44], [x + r * 1.4, y - r * 1.1]], { color: browColor, lw: lw * 1.2 });
  }
}

/* ------------------------------------------------------------------ */
/* FX helpers                                                          */
/* ------------------------------------------------------------------ */

/** Expanding roar / call arcs in front of an open mouth. */
export function roarArcs(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  dir: number,
  count = 3,
  r0 = 18,
  step = 14,
  color: string = PAL.fog,
  spread = 0.7,
  alpha = 0.62,
): void {
  ctx.save();
  ctx.lineCap = 'round';
  for (let i = 0; i < count; i += 1) {
    const r = r0 + i * step;
    ctx.strokeStyle = rgba(PAL.ink, alpha * 0.55);
    ctx.lineWidth = 6 - i * 1.1;
    ctx.beginPath();
    ctx.arc(x, y, r, dir - spread, dir + spread);
    ctx.stroke();
    ctx.strokeStyle = rgba(color, alpha * (1 - i * 0.16));
    ctx.lineWidth = 3.6 - i * 0.7;
    ctx.beginPath();
    ctx.arc(x, y, r, dir - spread, dir + spread);
    ctx.stroke();
  }
  ctx.restore();
}

/** Bite / slash impact streaks. */
export function biteStreaks(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  seed = 1,
  color = PAL.amberLight,
  count = 5,
): void {
  const rr = rng(seed * 17 + 3);
  ctx.save();
  ctx.lineCap = 'round';
  for (let i = 0; i < count; i += 1) {
    const a = -1.2 + (i / (count - 1)) * 2.4 + (rr() - 0.5) * 0.2;
    const r0 = r * (0.35 + rr() * 0.2);
    const r1 = r * (0.85 + rr() * 0.35);
    const cx = x + Math.cos(a) * r0;
    const cy = y + Math.sin(a) * r0;
    const ex = x + Math.cos(a) * r1;
    const ey = y + Math.sin(a) * r1;
    strokeLine(ctx, [[cx, cy], [ex, ey]], { color: PAL.ink, lw: 7.4 - i * 0.5, smooth: false });
    strokeLine(ctx, [[cx, cy], [ex, ey]], { color, lw: 4.4 - i * 0.4, smooth: false });
  }
  ctx.restore();
}

/** Small splash + dust at a heavy footfall. */
export function stompDust(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  seed = 1,
  color: string = '#8a9b90',
): void {
  const r = rng(seed * 43 + 7);
  ctx.save();
  for (let i = 0; i < 7; i += 1) {
    const a = Math.PI + (r() - 0.5) * 2.4;
    const d = size * (0.35 + r() * 1.05);
    const rad = size * (0.22 + r() * 0.36);
    ctx.globalAlpha = 0.45 + r() * 0.35;
    shape(
      ctx,
      (p) => traceBlob(p, x + Math.cos(a) * d, y - Math.abs(Math.sin(a)) * d * 0.55, rad * 1.25, rad * 0.78, seed * 11 + i, 0.24, 8),
      { fill: i % 2 ? color : '#6f8480', ink: rgba(PAL.ink, 0.62), lw: 2, drop: { dx: 1.4, dy: 2.2, color: rgba(PAL.ink, 0.3) } },
    );
  }
  // flying grit
  for (let i = 0; i < 5; i += 1) {
    const a = Math.PI + (r() - 0.5) * 2;
    const d = size * (0.8 + r() * 0.9);
    shape(ctx, (p) => traceLeaf(p, x + Math.cos(a) * d, y - 6 - r() * size * 0.5, 5 + r() * 5, 2.2, a + (r() - 0.5), 0), {
      fill: i % 2 ? '#8a9b90' : '#c9b78d',
      ink: PAL.ink,
      lw: 1.8,
    });
  }
  ctx.restore();
}

/** Wet mud / rain splash droplets behind a running foot. */
export function rainSplash(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  seed = 1,
  color: string = '#a9c2b9',
): void {
  const r = rng(seed * 71 + 5);
  ctx.save();
  for (let i = 0; i < 9; i += 1) {
    const a = Math.PI * 1.1 + (r() - 0.5) * 1.3;
    const d = size * (0.35 + r() * 1.05);
    const px = x + Math.cos(a) * d;
    const py = y - Math.abs(Math.sin(a)) * d * 0.7;
    ctx.globalAlpha = 0.55 + r() * 0.4;
    ctx.fillStyle = i % 3 === 0 ? PAL.white : color;
    ctx.beginPath();
    ctx.ellipse(px, py, 1.6 + r() * 2.2, 2.6 + r() * 3.4, a, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/** Ground impact ring for heavy attacks. */
export function groundRing(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  rx: number,
  ry: number,
  color: string = PAL.amber,
  alpha = 0.65,
): void {
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.strokeStyle = PAL.ink;
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = color;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

/** Tiny wet highlight strokes along a curve. */
export function wetGlints(
  ctx: CanvasRenderingContext2D,
  pts: Pt[],
  color: string = PAL.white,
  lw = 2.6,
  alpha = 0.85,
): void {
  strokeLine(ctx, pts, { color: rgba(PAL.tealWet, alpha), lw: lw + 2.6 });
  strokeLine(ctx, pts, { color, lw, alpha });
}

void tracePoly;
void lighten;
void darken;
void linear;
void radial;
void sparkle;
