/**
 * Shared 3/4-view human rig for the four playable characters and NPCs.
 * Characters are drawn facing right; the engine flips them horizontally.
 *
 * Coordinates: 280×360 canvas, anchor at (0.5, 0.92) ≈ (140, 331). Feet rest
 * on y≈330, heads sit around y≈70, heads/hats stay inside x∈[15, 268].
 */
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
  strokeLine,
  tubeSide,
  speckle,
  mix,
  clamp,
  type Pt,
} from './kit';

export type Expr = 'calm' | 'focus' | 'grit' | 'shout' | 'hurt' | 'smirk' | 'scared' | 'determined';
export type FrameKind = 'idle' | 'move' | 'attack' | 'hurt';

export interface Pose {
  hip: Pt;
  lean: number;
  headOff: Pt;
  headRot: number;
  backElbow: Pt;
  backHand: Pt;
  frontElbow: Pt;
  frontHand: Pt;
  backKnee: Pt;
  backAnkle: Pt;
  frontKnee: Pt;
  frontAnkle: Pt;
  backFootRot: number;
  frontFootRot: number;
  expr: Expr;
  weaponRot: number;
}

export interface SkinRamp {
  base: string;
  light: string;
  shade: string;
  deep: string;
}

export interface ClothRamp {
  base: string;
  light: string;
  shade: string;
  deep: string;
}

export interface HumanCfg {
  lw: number;
  sleeve: ClothRamp & { rolled?: boolean; cuff?: string };
  trousers: ClothRamp & { patch?: boolean };
  boots: { base: string; light: string; shade: string; sole: string };
  skin: SkinRamp;
  /** omit the rig-drawn far arm (custom sling etc.) */
  hideBackArm?: boolean;
  /** omit the rig-drawn near arm */
  hideFrontArm?: boolean;
  behind?: (ctx: CanvasRenderingContext2D, pose: Pose, frame: FrameKind, pts: RigPoints) => void;
  torso: (ctx: CanvasRenderingContext2D, pose: Pose, frame: FrameKind) => void;
  head: (ctx: CanvasRenderingContext2D, pose: Pose, frame: FrameKind) => void;
  weapon?: (ctx: CanvasRenderingContext2D, hand: Pt, rot: number, pose: Pose, frame: FrameKind, pts: RigPoints) => void;
  afterWeapon?: (ctx: CanvasRenderingContext2D, pose: Pose, frame: FrameKind, pts: RigPoints) => void;
  afterAll?: (ctx: CanvasRenderingContext2D, pose: Pose, frame: FrameKind, pts: RigPoints) => void;
}

export interface RigPoints {
  hip: Pt;
  shoulderB: Pt;
  shoulderF: Pt;
  neckBase: Pt;
  headCenter: Pt;
  headRot: number;
  handF: Pt;
  handB: Pt;
  elbowF: Pt;
  elbowB: Pt;
  footF: Pt;
  footB: Pt;
}

export function rotAbout(pivot: Pt, angle: number, lx: number, ly: number): Pt {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return [pivot[0] + lx * c - ly * s, pivot[1] + lx * s + ly * c];
}

export function withHand(
  ctx: CanvasRenderingContext2D,
  hand: Pt,
  rot: number,
  fn: (c: CanvasRenderingContext2D) => void,
): void {
  ctx.save();
  ctx.translate(hand[0], hand[1]);
  ctx.rotate(rot);
  fn(ctx);
  ctx.restore();
}

export function handPoint(hand: Pt, rot: number, dist: number): Pt {
  return [hand[0] + Math.cos(rot) * dist, hand[1] + Math.sin(rot) * dist];
}

/** Transform a weapon-local point (grip at origin) to world space. */
export function localPoint(hand: Pt, rot: number, lx: number, ly: number): Pt {
  const c = Math.cos(rot);
  const s = Math.sin(rot);
  return [hand[0] + lx * c - ly * s, hand[1] + lx * s + ly * c];
}

/* ------------------------------------------------------------------ */
/* Limbs                                                               */
/* ------------------------------------------------------------------ */

function dimColor(hex: string, far: boolean, amount = 0.28): string {
  return far ? mix(hex, PAL.ink, amount) : hex;
}

export function drawBoot(
  ctx: CanvasRenderingContext2D,
  ankle: Pt,
  rot: number,
  col: { base: string; light: string; shade: string; sole: string },
  far: boolean,
  lw: number,
): void {
  const base = dimColor(col.base, far);
  const light = dimColor(col.light, far);
  const shade = dimColor(col.shade, far);
  ctx.save();
  ctx.translate(ankle[0], ankle[1]);
  ctx.rotate(rot);
  // shaft + foot silhouette
  const boot = (c: CanvasRenderingContext2D) => {
    c.moveTo(-12, -17);
    c.lineTo(10, -17);
    c.quadraticCurveTo(12, -8, 13, -1);
    c.quadraticCurveTo(21, -2, 27, 4);
    c.quadraticCurveTo(31, 8, 29, 12);
    c.lineTo(27, 14);
    c.lineTo(-8, 14);
    c.quadraticCurveTo(-13, 12, -13, 7);
    c.closePath();
  };
  shape(ctx, boot, {
    fill: base,
    ink: PAL.ink,
    lw,
    inside: (c) => {
      // toe highlight
      c.fillStyle = light;
      c.globalAlpha = 0.55;
      c.beginPath();
      c.ellipse(20, 2, 8, 4, 0.4, 0, Math.PI * 2);
      c.fill();
      // shaft shade
      c.fillStyle = shade;
      c.globalAlpha = 0.6;
      c.beginPath();
      c.ellipse(-7, 2, 6, 11, 0.1, 0, Math.PI * 2);
      c.fill();
      // ankle crease
      c.globalAlpha = 0.8;
      c.strokeStyle = PAL.ink;
      c.lineWidth = 2.2;
      c.beginPath();
      c.moveTo(3, -1);
      c.quadraticCurveTo(8, 2, 13, 1);
      c.stroke();
    },
  });
  // sole
  shape(
    ctx,
    (c) => {
      c.moveTo(-12, 9);
      c.lineTo(26, 9);
      c.quadraticCurveTo(32, 11, 30, 14.5);
      c.lineTo(27, 15.5);
      c.lineTo(-9, 15.5);
      c.quadraticCurveTo(-14, 14, -13, 10);
      c.closePath();
    },
    { fill: col.sole, ink: PAL.ink, lw: lw * 0.78 },
  );
  // laces / strap
  ctx.strokeStyle = rgba(PAL.ink, 0.9);
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  for (let i = 0; i < 3; i += 1) {
    ctx.beginPath();
    ctx.moveTo(0 + i * 5, -11 + i * 1.5);
    ctx.lineTo(7 + i * 5, -9 + i * 1.5);
    ctx.stroke();
  }
  ctx.strokeStyle = rgba(light, 0.7);
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-8, -14);
  ctx.lineTo(6, -14);
  ctx.stroke();
  ctx.restore();
}

function drawLeg(
  ctx: CanvasRenderingContext2D,
  hipPt: Pt,
  knee: Pt,
  ankle: Pt,
  cfg: HumanCfg,
  far: boolean,
  lw: number,
): void {
  const base = dimColor(cfg.trousers.base, far);
  const light = dimColor(cfg.trousers.light, far);
  const shade = dimColor(cfg.trousers.shade, far);
  const deep = dimColor(cfg.trousers.deep, far);
  // mid points give a natural thigh/calf curve
  const thighMid: Pt = [(hipPt[0] + knee[0]) / 2 + 2, (hipPt[1] + knee[1]) / 2];
  const calfMid: Pt = [(knee[0] + ankle[0]) / 2 - 2, (knee[1] + ankle[1]) / 2];
  const pts: Pt[] = [hipPt, thighMid, knee, calfMid, ankle];
  const radii = [17.5, 15.5, 12.5, 11.5, 8.5];
  shape(ctx, (c) => traceTube(c, pts, radii, 8), {
    fill: base,
    ink: PAL.ink,
    lw,
    inside: (c) => {
      // front-edge warm highlight
      c.save();
      c.globalAlpha = 0.72;
      c.strokeStyle = light;
      c.lineWidth = 3.6;
      c.lineCap = 'round';
      const hl = tubeSide(pts, radii, -1, 0.62);
      traceSmooth(c, hl, false);
      c.stroke();
      c.restore();
      // back-side shade
      c.save();
      c.globalAlpha = 0.55;
      c.strokeStyle = shade;
      c.lineWidth = 5;
      c.lineCap = 'round';
      const sh = tubeSide(pts, radii, 1, 0.66);
      traceSmooth(c, sh, false);
      c.stroke();
      c.restore();
      // knee folds
      c.save();
      c.strokeStyle = deep;
      c.lineWidth = 2.6;
      c.lineCap = 'round';
      c.globalAlpha = 0.9;
      c.beginPath();
      c.moveTo(knee[0] - 9, knee[1] - 5);
      c.quadraticCurveTo(knee[0] - 2, knee[1] - 1, knee[0] + 6, knee[1] - 4);
      c.stroke();
      c.beginPath();
      c.moveTo(knee[0] - 7, knee[1] + 4);
      c.quadraticCurveTo(knee[0], knee[1] + 7, knee[0] + 8, knee[1] + 4);
      c.stroke();
      // ankle bunching
      c.beginPath();
      c.moveTo(ankle[0] - 8, ankle[1] - 9);
      c.quadraticCurveTo(ankle[0] - 1, ankle[1] - 5, ankle[0] + 7, ankle[1] - 8);
      c.stroke();
      c.restore();
      // knee patch for rangers
      if (cfg.trousers.patch && !far) {
        c.save();
        c.globalAlpha = 0.8;
        c.fillStyle = shade;
        c.beginPath();
        c.ellipse(knee[0] + 1, knee[1], 10, 12, 0.1, 0, Math.PI * 2);
        c.fill();
        c.strokeStyle = deep;
        c.lineWidth = 1.8;
        c.setLineDash([3, 3]);
        c.stroke();
        c.restore();
      }
    },
  });
}

export function drawHand(
  ctx: CanvasRenderingContext2D,
  p: Pt,
  angle: number,
  skin: SkinRamp,
  far: boolean,
  lw: number,
  mode: 'fist' | 'grip' | 'open' = 'fist',
): void {
  const base = dimColor(skin.base, far);
  const light = dimColor(skin.light, far);
  const shade = dimColor(skin.shade, far);
  ctx.save();
  ctx.translate(p[0], p[1]);
  ctx.rotate(angle);
  if (mode === 'open') {
    shape(ctx, (c) => traceBlob(c, 2, 0, 11, 8.5, 9, 0.12, 9), { fill: base, ink: PAL.ink, lw: lw * 0.8 });
    for (let i = 0; i < 3; i += 1) {
      shape(ctx, (c) => traceBlob(c, 12, -5 + i * 5, 6, 3.2, 12 + i, 0.12, 7), { fill: base, ink: PAL.ink, lw: lw * 0.62 });
    }
    shape(ctx, (c) => traceBlob(c, 1, -8, 6, 3.6, 5, 0.15, 7), { fill: light, ink: PAL.ink, lw: lw * 0.62 });
  } else {
    // closed fist / weapon grip
    shape(ctx, (c) => traceBlob(c, 0, 0, 11, 9.5, 3, 0.12, 9), { fill: base, ink: PAL.ink, lw: lw * 0.85 });
    // thumb
    shape(ctx, (c) => traceBlob(c, -2, -8, 7.5, 4.6, 8, 0.14, 8), { fill: base, ink: PAL.ink, lw: lw * 0.7 });
    // knuckle highlight + finger lines
    ctx.save();
    ctx.globalAlpha = 0.75;
    ctx.fillStyle = light;
    ctx.beginPath();
    ctx.ellipse(3, -3, 6, 3.4, 0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = rgba(shade, 0.95);
    ctx.lineWidth = 1.8;
    ctx.lineCap = 'round';
    for (let i = 0; i < 2; i += 1) {
      ctx.beginPath();
      ctx.moveTo(4 + i * 4, 2);
      ctx.lineTo(5 + i * 4, 7);
      ctx.stroke();
    }
    ctx.restore();
  }
  ctx.restore();
}

function drawArm(
  ctx: CanvasRenderingContext2D,
  shoulder: Pt,
  elbow: Pt,
  hand: Pt,
  cfg: HumanCfg,
  far: boolean,
  lw: number,
  skin: SkinRamp,
): void {
  const rolled = !!cfg.sleeve.rolled;
  const sBase = dimColor(cfg.sleeve.base, far);
  const sLight = dimColor(cfg.sleeve.light, far);
  const sShade = dimColor(cfg.sleeve.shade, far);
  const sDeep = dimColor(cfg.sleeve.deep, far);
  const skBase = dimColor(skin.base, far);
  const skLight = dimColor(skin.light, far);
  const skShade = dimColor(skin.shade, far);
  const dx = hand[0] - elbow[0];
  const dy = hand[1] - elbow[1];
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  const wrist: Pt = [hand[0] - ux * 7, hand[1] - uy * 7];
  const forearmAngle = Math.atan2(uy, ux);

  if (rolled) {
    // upper sleeve to just past the elbow
    const elbowExt: Pt = [elbow[0] + ux * 5, elbow[1] + uy * 5];
    const upperPts: Pt[] = [shoulder, [(shoulder[0] + elbow[0]) / 2 + 1, (shoulder[1] + elbow[1]) / 2], elbow, elbowExt];
    const upperR = [17, 15, 13, 12.5];
    shape(ctx, (c) => traceTube(c, upperPts, upperR, 8), {
      fill: sBase,
      ink: PAL.ink,
      lw,
      inside: (c) => {
        c.save();
        c.globalAlpha = 0.72;
        c.strokeStyle = sLight;
        c.lineWidth = 3.6;
        c.lineCap = 'round';
        traceSmooth(c, tubeSide(upperPts, upperR, -1, 0.62), false);
        c.stroke();
        c.restore();
        c.save();
        c.globalAlpha = 0.5;
        c.strokeStyle = sShade;
        c.lineWidth = 5;
        c.lineCap = 'round';
        traceSmooth(c, tubeSide(upperPts, upperR, 1, 0.68), false);
        c.stroke();
        c.restore();
      },
    });
    // rolled cuff band at elbow
    const cuff0: Pt = [elbow[0] - ux * 5, elbow[1] - uy * 5];
    const cuff1: Pt = [elbow[0] + ux * 9, elbow[1] + uy * 9];
    shape(ctx, (c) => traceTube(c, [cuff0, cuff1], [14.5, 13.6], 5), {
      fill: sLight,
      ink: PAL.ink,
      lw: lw * 0.85,
      inside: (c) => {
        c.globalAlpha = 0.8;
        c.strokeStyle = sShade;
        c.lineWidth = 2.2;
        c.beginPath();
        c.moveTo(cuff0[0] + 2, cuff0[1] - 8);
        c.lineTo(cuff1[0] + 2, cuff1[1] - 7);
        c.stroke();
        c.beginPath();
        c.moveTo(cuff0[0], cuff0[1] + 5);
        c.lineTo(cuff1[0], cuff1[1] + 5);
        c.stroke();
      },
    });
    // bare forearm
    const forePts: Pt[] = [elbow, [(elbow[0] + wrist[0]) / 2, (elbow[1] + wrist[1]) / 2], wrist];
    const foreR = [11.5, 10.6, 8.2];
    shape(ctx, (c) => traceTube(c, forePts, foreR, 8), {
      fill: skBase,
      ink: PAL.ink,
      lw: lw * 0.92,
      inside: (c) => {
        c.save();
        c.globalAlpha = 0.82;
        c.strokeStyle = skLight;
        c.lineWidth = 3;
        c.lineCap = 'round';
        traceSmooth(c, tubeSide(forePts, foreR, -1, 0.55), false);
        c.stroke();
        c.restore();
        c.save();
        c.globalAlpha = 0.6;
        c.strokeStyle = skShade;
        c.lineWidth = 3.4;
        c.lineCap = 'round';
        traceSmooth(c, tubeSide(forePts, foreR, 1, 0.62), false);
        c.stroke();
        c.restore();
        // elbow crease + wrist line
        c.strokeStyle = rgba(PAL.ink, 0.65);
        c.lineWidth = 1.8;
        c.beginPath();
        c.moveTo(elbow[0] - 7, elbow[1] + 2);
        c.quadraticCurveTo(elbow[0], elbow[1] + 6, elbow[0] + 6, elbow[1] + 3);
        c.stroke();
        c.beginPath();
        c.moveTo(wrist[0] - 6, wrist[1] - 4);
        c.lineTo(wrist[0] + 4, wrist[1] - 5);
        c.stroke();
      },
    });
  } else {
    const mid1: Pt = [(shoulder[0] + elbow[0]) / 2 + 1, (shoulder[1] + elbow[1]) / 2];
    const mid2: Pt = [(elbow[0] + wrist[0]) / 2, (elbow[1] + wrist[1]) / 2];
    const pts: Pt[] = [shoulder, mid1, elbow, mid2, wrist];
    const radii = [17, 15, 13.2, 11.6, 9.4];
    shape(ctx, (c) => traceTube(c, pts, radii, 8), {
      fill: sBase,
      ink: PAL.ink,
      lw,
      inside: (c) => {
        c.save();
        c.globalAlpha = 0.75;
        c.strokeStyle = sLight;
        c.lineWidth = 3.8;
        c.lineCap = 'round';
        traceSmooth(c, tubeSide(pts, radii, -1, 0.62), false);
        c.stroke();
        c.restore();
        c.save();
        c.globalAlpha = 0.52;
        c.strokeStyle = sShade;
        c.lineWidth = 5.2;
        c.lineCap = 'round';
        traceSmooth(c, tubeSide(pts, radii, 1, 0.68), false);
        c.stroke();
        c.restore();
        // elbow folds
        c.save();
        c.strokeStyle = sDeep;
        c.lineWidth = 2.4;
        c.lineCap = 'round';
        c.globalAlpha = 0.9;
        c.beginPath();
        c.moveTo(elbow[0] - 9, elbow[1] - 6);
        c.quadraticCurveTo(elbow[0] - 1, elbow[1] - 2, elbow[0] + 7, elbow[1] - 5);
        c.stroke();
        c.beginPath();
        c.moveTo(elbow[0] - 7, elbow[1] + 4);
        c.quadraticCurveTo(elbow[0], elbow[1] + 7, elbow[0] + 6, elbow[1] + 4);
        c.stroke();
        c.restore();
      },
    });
    // cuff
    const cuff0: Pt = [wrist[0] - ux * 11, wrist[1] - uy * 11];
    const cuff1: Pt = [wrist[0] + ux * 3, wrist[1] + uy * 3];
    shape(ctx, (c) => traceTube(c, [cuff0, cuff1], [10.8, 10.2], 5), {
      fill: cfg.sleeve.cuff ?? sShade,
      ink: PAL.ink,
      lw: lw * 0.8,
      inside: (c) => {
        c.globalAlpha = 0.7;
        c.strokeStyle = sLight;
        c.lineWidth = 2;
        c.beginPath();
        c.moveTo(cuff0[0] - 3, cuff0[1] - 6);
        c.lineTo(cuff1[0] - 2, cuff1[1] - 6);
        c.stroke();
      },
    });
  }
  drawHand(ctx, hand, forearmAngle, skin, far, lw, 'grip');
}

/* ------------------------------------------------------------------ */
/* Face                                                                */
/* ------------------------------------------------------------------ */

export interface FaceStyle {
  skin: SkinRamp;
  expr: Expr;
  female?: boolean;
  brow?: string;
  stubble?: number;
  mustache?: { base: string; light: string; shade: string } | null;
  beard?: { base: string; light: string } | null;
  older?: boolean;
  lipColor?: string | null;
  earring?: string | null;
  glasses?: boolean;
  glassesTilt?: number;
  hatShadow?: number;
}

/** Face profile bounding points, facing right (head-local coords). */
function traceFace(c: CanvasRenderingContext2D, female: boolean): void {
  const jaw = female ? 0.9 : 1;
  const pts: Pt[] = [
    [-11, -31],
    [2, -34],
    [15, -31],
    [24, -24],
    [27, -16],
    [27, -9],
    [30, -4],
    [36, 4],
    [36, 8],
    [32, 10],
    [31, 13],
    [30, 17],
    [31, 20],
    [29, 24],
    [26 * jaw, 29],
    [23 * jaw, 34],
    [19 * jaw, 38],
    [11 * jaw, 40],
    [2 * jaw, 39],
    [-7 * jaw, 35],
    [-15 * jaw, 29],
    [-21 * jaw, 22],
    [-24, 15],
    [-25, 8],
    [-28, -1],
    [-28, -14],
    [-24, -24],
    [-17, -31],
  ];
  traceSmooth(c, pts, true);
}

/** Draw the 3/4-profile face (ear, skin, shading, eye, brow, nose, mouth, facial hair). */
export function drawFace(ctx: CanvasRenderingContext2D, st: FaceStyle): void {
  const { skin, expr, female = false, stubble = 0, mustache = null, beard = null, older = false, lipColor = null, earring = null, glasses = false, glassesTilt = 0, hatShadow = 0.45, brow = PAL.hair } = st;
  const lw = 4.6;

  // ear (behind face)
  shape(ctx, (c) => traceBlob(c, -21, 4, 7.2, 10.2, 5, 0.1, 9), { fill: skin.shade, ink: PAL.ink, lw: lw * 0.86 });
  ctx.save();
  ctx.strokeStyle = rgba(skin.deep, 0.9);
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-23, 0);
  ctx.quadraticCurveTo(-18, 2, -20, 8);
  ctx.stroke();
  ctx.restore();

  // face silhouette
  shape(ctx, (c) => traceFace(c, female), {
    fill: skin.base,
    ink: PAL.ink,
    lw,
    inside: (c) => {
      // forehead / hat shadow
      if (hatShadow > 0) {
        const g = c.createLinearGradient(0, -34, 0, -6);
        g.addColorStop(0, rgba(skin.deep, hatShadow));
        g.addColorStop(1, rgba(skin.deep, 0));
        c.fillStyle = g;
        c.fillRect(-32, -36, 74, 34);
      }
      // cheek contour
      c.fillStyle = rgba(skin.shade, 0.5);
      c.beginPath();
      c.ellipse(8, 14, 13, 9, 0.25, 0, Math.PI * 2);
      c.fill();
      // jaw shade
      c.fillStyle = rgba(skin.shade, 0.56);
      c.beginPath();
      c.ellipse(0, 32, 18, 8, 0.15, 0, Math.PI * 2);
      c.fill();
      // back-of-head shade
      c.fillStyle = rgba(skin.shade, 0.42);
      c.beginPath();
      c.ellipse(-20, 2, 9, 22, 0.08, 0, Math.PI * 2);
      c.fill();
      // warm cheek light
      c.fillStyle = rgba(skin.light, 0.82);
      c.beginPath();
      c.ellipse(15, 3, 9, 6, 0.3, 0, Math.PI * 2);
      c.fill();
      c.beginPath();
      c.ellipse(24, -2, 4.5, 3.2, 0.4, 0, Math.PI * 2);
      c.fill();
      // nose bridge highlight
      c.strokeStyle = rgba(skin.light, 0.9);
      c.lineWidth = 2.6;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(27, -7);
      c.quadraticCurveTo(29, 2, 34, 7);
      c.stroke();
      // nostril
      c.strokeStyle = rgba(PAL.ink, 0.85);
      c.lineWidth = 2.2;
      c.beginPath();
      c.moveTo(32, 9.6);
      c.quadraticCurveTo(34, 8.6, 35.4, 7.2);
      c.stroke();
      // eye socket shade
      c.fillStyle = rgba(skin.shade, 0.5);
      c.beginPath();
      c.ellipse(13, -10, 12, 7, 0.05, 0, Math.PI * 2);
      c.fill();
      // stubble along jaw / upper lip
      if (stubble > 0) {
        c.save();
        c.globalAlpha = 0.5 * stubble;
        const r = rng(713);
        c.fillStyle = PAL.inkSoft;
        for (let i = 0; i < 130; i += 1) {
          const a = r() * Math.PI * 2;
          const rr = Math.sqrt(r());
          const px = 2 + Math.cos(a) * rr * 25;
          const py = 25 + Math.sin(a) * rr * 13;
          c.beginPath();
          c.arc(px, py, 0.8 + r() * 1.6, 0, Math.PI * 2);
          c.fill();
        }
        c.restore();
      }
    },
  });

  // eye
  if (!glasses) {
    if (expr === 'hurt') {
      // squeezed-shut eye
      strokeLine(ctx, [[5, -6], [12, -9], [20, -6]], { color: PAL.ink, lw: 4, smooth: false });
      strokeLine(ctx, [[8, -2], [14, -3], [19, -1]], { color: rgba(PAL.ink, 0.7), lw: 2.2, smooth: false });
    } else {
      const wide = expr === 'shout' || expr === 'scared';
      const narrow = expr === 'grit' || expr === 'focus' || expr === 'determined';
      const openY = wide ? 1.02 : narrow ? 0.62 : 0.82;
      // sclera
      shape(
        ctx,
        (c) => {
          c.moveTo(4.5, -7.2);
          c.quadraticCurveTo(11, -7.2 - 6 * openY, 20.5, -7.4 - 4.2 * openY);
          c.quadraticCurveTo(23, -7.2, 21.4, -4.2);
          c.quadraticCurveTo(16, -0.8 - 1.4 * openY, 8.6, -2.6);
          c.quadraticCurveTo(5.4, -4, 4.5, -7.2);
          c.closePath();
        },
        { fill: PAL.cream, ink: PAL.ink, lw: 2.4 },
      );
      // iris
      const irisColor = female ? '#6b7a3f' : '#b8742a';
      ctx.save();
      ctx.beginPath();
      ctx.arc(15.4, -7.2, 3.9, 0, Math.PI * 2);
      ctx.fillStyle = irisColor;
      ctx.fill();
      ctx.strokeStyle = PAL.ink;
      ctx.lineWidth = 1.8;
      ctx.stroke();
      ctx.fillStyle = PAL.ink;
      ctx.beginPath();
      ctx.arc(16.4, -7.2, 1.9, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = PAL.white;
      ctx.beginPath();
      ctx.arc(17.5, -8.9, 1.15, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      // upper lid (heavy ink)
      strokeLine(ctx, [[4.4, -8], [11.5, -12.8 - 2.6 * openY], [21.5, -11 - 2.2 * openY]], { color: PAL.ink, lw: 4.4 });
      // lower lid
      strokeLine(ctx, [[7.6, -2.4], [14.4, -0.8], [20.6, -3.2]], { color: rgba(PAL.ink, 0.72), lw: 2, smooth: true });
      if (female) {
        // lashes
        strokeLine(ctx, [[21, -11.5], [24.5, -13.6]], { color: PAL.ink, lw: 2.4, smooth: false });
        strokeLine(ctx, [[20.6, -10], [24, -10.6]], { color: PAL.ink, lw: 2, smooth: false });
      }
      // age / fatigue line under eye
      if (older || expr === 'grit' || expr === 'focus') {
        strokeLine(ctx, [[8, 1.4], [14, 2.4], [19, 1]], { color: rgba(skin.deep, 0.75), lw: 1.8 });
      }
    }

    // eyebrow
    let bpts: Pt[];
    if (expr === 'shout' || expr === 'hurt' || expr === 'scared') {
      bpts = [[2, -22], [10, -24.5], [19, -22], [25, -17.5]];
    } else if (expr === 'grit' || expr === 'focus' || expr === 'determined') {
      bpts = [[2, -19], [10, -18], [19, -14.6], [26, -13.4]];
    } else {
      bpts = [[2, -19.6], [10, -21.6], [19, -19.4], [26, -15.8]];
    }
    shape(ctx, (c) => traceTube(c, bpts, [2.2, 3.4, 3.2, 1.6], 6), { fill: brow, ink: rgba(PAL.ink, 0.85), lw: 1.1 });
  }

  // mouth
  drawMouth(ctx, st);

  // moustache / beard
  if (mustache) {
    shape(
      ctx,
      (c) => {
        c.moveTo(17.5, 16.6);
        c.quadraticCurveTo(23, 12.6, 30, 14.6);
        c.quadraticCurveTo(35.4, 15.6, 37.6, 19.4);
        c.quadraticCurveTo(35, 22.6, 31, 19.6);
        c.quadraticCurveTo(26.6, 17.4, 22.6, 20.2);
        c.quadraticCurveTo(19, 21, 17.5, 16.6);
        c.closePath();
      },
      { fill: mustache.base, ink: PAL.ink, lw: 3, drop: { dx: 1, dy: 2, color: rgba(PAL.ink, 0.45) } },
    );
    // moustache highlight fibres
    ctx.save();
    ctx.strokeStyle = mustache.light;
    ctx.lineWidth = 1.8;
    ctx.lineCap = 'round';
    ctx.globalAlpha = 0.8;
    for (let i = 0; i < 3; i += 1) {
      ctx.beginPath();
      ctx.moveTo(21 + i * 4.5, 16.6 + i * 0.4);
      ctx.quadraticCurveTo(24 + i * 4.5, 14.4 + i * 0.4, 27 + i * 4.5, 15.6 + i * 0.4);
      ctx.stroke();
    }
    ctx.restore();
  }
  if (beard) {
    shape(
      ctx,
      (c) => {
        c.moveTo(0, 28);
        c.quadraticCurveTo(8, 29, 14, 32);
        c.quadraticCurveTo(22, 35, 23.6, 38.6);
        c.quadraticCurveTo(23, 43.4, 17, 44);
        c.quadraticCurveTo(9, 43.4, 3, 39.6);
        c.quadraticCurveTo(-1, 34, 0, 28);
        c.closePath();
      },
      { fill: beard.base, ink: PAL.ink, lw: 2.8, drop: { dx: 1, dy: 1.6, color: rgba(PAL.ink, 0.4) } },
    );
    ctx.save();
    ctx.strokeStyle = rgba(beard.light, 0.85);
    ctx.lineWidth = 1.7;
    ctx.lineCap = 'round';
    for (let i = 0; i < 3; i += 1) {
      ctx.beginPath();
      ctx.moveTo(6 + i * 5, 34 + i * 1.2);
      ctx.lineTo(8 + i * 5, 39 + i * 1.2);
      ctx.stroke();
    }
    ctx.restore();
  }
  if (earring) {
    ctx.save();
    ctx.fillStyle = earring;
    ctx.strokeStyle = PAL.ink;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(-22, 16, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
  // sunglasses (Malcolm)
  if (glasses) {
    ctx.save();
    ctx.translate(0, 0);
    ctx.rotate(glassesTilt);
    // far lens sliver
    shape(
      ctx,
      (c) => {
        c.moveTo(28, -13.5);
        c.lineTo(39, -11.5);
        c.quadraticCurveTo(41.6, -8.6, 38.4, -5.4);
        c.lineTo(28.6, -3.2);
        c.closePath();
      },
      { fill: '#121a1e', ink: PAL.ink, lw: 3.4 },
    );
    // near lens
    shape(
      ctx,
      (c) => {
        c.moveTo(-1, -15.4);
        c.quadraticCurveTo(10, -18.8, 23.4, -15.2);
        c.quadraticCurveTo(28.4, -13.6, 28.6, -8.2);
        c.quadraticCurveTo(28.4, -2.6, 21.4, -0.8);
        c.quadraticCurveTo(12, 0.4, 5.6, -3.4);
        c.quadraticCurveTo(0.4, -6.6, -1, -15.4);
        c.closePath();
      },
      {
        fill: '#10171b',
        ink: PAL.ink,
        lw: 4,
        inside: (c) => {
          // amber + teal reflections
          c.globalAlpha = 0.85;
          c.fillStyle = PAL.amber;
          c.beginPath();
          c.moveTo(2, -10);
          c.lineTo(11, -15.6);
          c.lineTo(17, -15.2);
          c.lineTo(8.6, -7.6);
          c.closePath();
          c.fill();
          c.fillStyle = PAL.tealWet;
          c.beginPath();
          c.moveTo(14, -4.2);
          c.lineTo(24, -11);
          c.lineTo(27, -8.4);
          c.lineTo(18, -1.8);
          c.closePath();
          c.fill();
          c.globalAlpha = 0.9;
          c.fillStyle = PAL.white;
          c.beginPath();
          c.ellipse(9, -12, 3.4, 1.4, -0.5, 0, Math.PI * 2);
          c.fill();
        },
      },
    );
    // bridge + temple arm
    strokeLine(ctx, [[27.4, -13.4], [32, -13.2], [35.6, -12.2]], { color: PAL.ink, lw: 4.2, smooth: false });
    strokeLine(ctx, [[-1.4, -12.4], [-12, -10.6], [-19, -8]], { color: PAL.ink, lw: 4.2 });
    // rim highlight
    strokeLine(ctx, [[2, -14.6], [12, -16.8], [22, -14.8]], { color: rgba(PAL.cream, 0.75), lw: 1.6 });
    ctx.restore();
  }
}

function drawMouth(ctx: CanvasRenderingContext2D, st: FaceStyle): void {
  const { expr, skin, female = false, lipColor = null } = st;
  const ink = PAL.ink;
  const lip = lipColor ?? (female ? '#b5543f' : skin.shade);
  if (expr === 'grit' || expr === 'determined') {
    // clenched teeth
    shape(
      ctx,
      (c) => {
        c.moveTo(19.4, 19.2);
        c.quadraticCurveTo(25, 17.6, 31.2, 19.4);
        c.quadraticCurveTo(32.4, 22.4, 30.2, 24.8);
        c.quadraticCurveTo(25, 26.6, 19.8, 24.6);
        c.closePath();
      },
      { fill: '#3a1c18', ink, lw: 2.8 },
    );
    ctx.save();
    ctx.fillStyle = PAL.cream;
    ctx.beginPath();
    ctx.roundRect(20.6, 19.8, 9.4, 3.6, 1.2);
    ctx.fill();
    ctx.strokeStyle = rgba(ink, 0.85);
    ctx.lineWidth = 1.4;
    for (let i = 1; i < 4; i += 1) {
      ctx.beginPath();
      ctx.moveTo(20.6 + i * 2.35, 20);
      ctx.lineTo(20.6 + i * 2.35, 23.2);
      ctx.stroke();
    }
    ctx.restore();
    strokeLine(ctx, [[18.6, 17.6], [21.4, 18.2]], { color: rgba(ink, 0.8), lw: 2, smooth: false });
  } else if (expr === 'shout') {
    shape(
      ctx,
      (c) => {
        c.moveTo(18.6, 18.2);
        c.quadraticCurveTo(25, 16.4, 31.6, 18.6);
        c.quadraticCurveTo(33.6, 22, 31.4, 26.6);
        c.quadraticCurveTo(25.4, 30, 19.8, 26.8);
        c.quadraticCurveTo(17.2, 22.4, 18.6, 18.2);
        c.closePath();
      },
      { fill: '#351714', ink, lw: 3 },
    );
    ctx.save();
    ctx.fillStyle = PAL.cream;
    ctx.beginPath();
    ctx.roundRect(20.4, 18.8, 9.6, 3.2, 1.2);
    ctx.fill();
    ctx.fillStyle = '#b5453a';
    ctx.beginPath();
    ctx.ellipse(25.6, 26.2, 5, 2.4, 0.12, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    strokeLine(ctx, [[18.2, 16.8], [21.6, 17.4]], { color: rgba(ink, 0.8), lw: 2.2, smooth: false });
  } else if (expr === 'hurt') {
    shape(
      ctx,
      (c) => {
        c.moveTo(20, 18.6);
        c.quadraticCurveTo(25, 17.2, 31, 19);
        c.quadraticCurveTo(32.6, 23, 30, 26.6);
        c.quadraticCurveTo(25, 29, 20.4, 26.2);
        c.quadraticCurveTo(18.4, 22.4, 20, 18.6);
        c.closePath();
      },
      { fill: '#3a1a16', ink, lw: 2.8 },
    );
    ctx.save();
    ctx.fillStyle = PAL.cream;
    ctx.beginPath();
    ctx.roundRect(21, 19.2, 8.8, 3, 1);
    ctx.fill();
    ctx.beginPath();
    ctx.roundRect(21.8, 24.8, 7.4, 2.2, 1);
    ctx.fill();
    ctx.restore();
    strokeLine(ctx, [[20, 15.4], [24, 16.2]], { color: rgba(ink, 0.75), lw: 2.2, smooth: false });
    strokeLine(ctx, [[27, 15.6], [31, 16.4]], { color: rgba(ink, 0.75), lw: 2.2, smooth: false });
  } else {
    // closed mouth: calm / focus / smirk / scared
    const smile = expr === 'smirk' ? 1 : expr === 'calm' ? 0.35 : expr === 'scared' ? -0.7 : 0;
    const y0 = 21.2;
    const pts: Pt[] = [
      [19.6, y0 - smile * 0.6],
      [24.2, y0 + 1.4],
      [29, y0 + 0.8],
      [32.4, y0 - 1.4 - smile * 2.2],
    ];
    // lips fill for female / everyone a hint
    shape(
      ctx,
      (c) => {
        c.moveTo(19.2, y0 - 1.4);
        c.quadraticCurveTo(24, y0 - 3.2, 30.2, y0 - 2.4);
        c.quadraticCurveTo(33.6, y0 - 1.2, 33.6, y0 - 0.2 - smile * 1.6);
        c.quadraticCurveTo(28, y0 + 2.6, 23.4, y0 + 2.2);
        c.quadraticCurveTo(20.4, y0 + 1.8, 19.2, y0 - 1.4);
        c.closePath();
      },
      { fill: lip, ink: rgba(ink, 0.9), lw: 2.2 },
    );
    strokeLine(ctx, pts, { color: ink, lw: female ? 2.6 : 3, smooth: true });
    // lower lip highlight
    strokeLine(ctx, [[23.6, y0 + 3.4], [28.4, y0 + 3.2]], { color: rgba(skin.light, 0.8), lw: 1.8, smooth: false });
    // chin crease
    strokeLine(ctx, [[22.6, 30.4], [27, 30]], { color: rgba(skin.shade, 0.75), lw: 1.8, smooth: false });
  }
}

/* ------------------------------------------------------------------ */
/* Full rig                                                            */
/* ------------------------------------------------------------------ */

export function drawBaseHuman(
  ctx: CanvasRenderingContext2D,
  cfg: HumanCfg,
  pose: Pose,
  frame: FrameKind,
): RigPoints {
  const lw = cfg.lw;
  const { hip, lean } = pose;
  const shoulderB = rotAbout(hip, lean, -26, -74);
  const shoulderF = rotAbout(hip, lean, 25, -74);
  const neckBase = rotAbout(hip, lean, 3, -86);
  const baseHead = rotAbout(hip, lean, 4, -132);
  const headCenter: Pt = [baseHead[0] + pose.headOff[0], baseHead[1] + pose.headOff[1]];
  const headRot = pose.headRot;

  const pts: RigPoints = {
    hip,
    shoulderB,
    shoulderF,
    neckBase,
    headCenter,
    headRot,
    handF: pose.frontHand,
    handB: pose.backHand,
    elbowF: pose.frontElbow,
    elbowB: pose.backElbow,
    footF: pose.frontAnkle,
    footB: pose.backAnkle,
  };

  // behind: satchel / jacket back / sling
  cfg.behind?.(ctx, pose, frame, pts);

  // back arm (far side)
  if (!cfg.hideBackArm) drawArm(ctx, shoulderB, pose.backElbow, pose.backHand, cfg, true, lw, cfg.skin);

  // legs
  const hipB = rotAbout(hip, lean, -9, 4);
  const hipF = rotAbout(hip, lean, 9, 4);
  drawLeg(ctx, hipB, pose.backKnee, pose.backAnkle, cfg, true, lw);
  drawBoot(ctx, pose.backAnkle, pose.backFootRot, cfg.boots, true, lw);
  drawLeg(ctx, hipF, pose.frontKnee, pose.frontAnkle, cfg, false, lw);
  drawBoot(ctx, pose.frontAnkle, pose.frontFootRot, cfg.boots, false, lw);

  // torso (hip-local, rotated by lean)
  ctx.save();
  ctx.translate(hip[0], hip[1]);
  ctx.rotate(lean);
  cfg.torso(ctx, pose, frame);
  ctx.restore();

  // neck
  const attach = rotAbout(headCenter, headRot, 3, 34);
  const neckMid: Pt = [(neckBase[0] + attach[0]) / 2 - 1, (neckBase[1] + attach[1]) / 2];
  shape(
    ctx,
    (c) => traceTube(c, [neckBase, neckMid, attach], [13.5, 12, 11], 6),
    {
      fill: cfg.skin.shade,
      ink: PAL.ink,
      lw: lw * 0.95,
      inside: (c) => {
        c.fillStyle = cfg.skin.base;
        c.globalAlpha = 0.85;
        c.beginPath();
        c.ellipse(attach[0] + 5, attach[1] - 1, 8, 11, 0.2, 0, Math.PI * 2);
        c.fill();
      },
    },
  );

  // head
  ctx.save();
  ctx.translate(headCenter[0], headCenter[1]);
  ctx.rotate(headRot);
  cfg.head(ctx, pose, frame);
  ctx.restore();

  // front arm (near side)
  if (!cfg.hideFrontArm) drawArm(ctx, shoulderF, pose.frontElbow, pose.frontHand, cfg, false, lw, cfg.skin);

  // weapon
  cfg.weapon?.(ctx, pose.frontHand, pose.weaponRot, pose, frame, pts);
  cfg.afterWeapon?.(ctx, pose, frame, pts);
  cfg.afterAll?.(ctx, pose, frame, pts);

  return pts;
}

/* ------------------------------------------------------------------ */
/* Pose helpers                                                        */
/* ------------------------------------------------------------------ */

/** Base idle pose; override fields per character / frame. */
export function basePose(over: Partial<Pose> = {}): Pose {
  return {
    hip: [140, 204],
    lean: 0.03,
    headOff: [0, 0],
    headRot: 0,
    backElbow: [104, 166],
    backHand: [118, 204],
    frontElbow: [184, 164],
    frontHand: [190, 196],
    backKnee: [122, 262],
    backAnkle: [120, 316],
    frontKnee: [160, 258],
    frontAnkle: [166, 316],
    backFootRot: 0.04,
    frontFootRot: 0.06,
    expr: 'focus',
    weaponRot: 0.9,
    ...over,
  };
}

/** Slight per-frame bob applied to hip so idle/move read at a glance. */
export function bob(pose: Pose, dx: number, dy: number): Pose {
  const shift = (p: Pt): Pt => [p[0] + dx, p[1] + dy];
  return {
    ...pose,
    hip: shift(pose.hip),
    backElbow: shift(pose.backElbow),
    backHand: shift(pose.backHand),
    frontElbow: shift(pose.frontElbow),
    frontHand: shift(pose.frontHand),
    backKnee: shift(pose.backKnee),
    backAnkle: shift(pose.backAnkle),
    frontKnee: shift(pose.frontKnee),
    frontAnkle: shift(pose.frontAnkle),
    headOff: [pose.headOff[0] + dx, pose.headOff[1] + dy],
  };
}

/* ------------------------------------------------------------------ */
/* Small cloth helpers shared by outfits                               */
/* ------------------------------------------------------------------ */

/** Stitched seam line. */
export function seam(ctx: CanvasRenderingContext2D, pts: Pt[], color = rgba(PAL.ink, 0.55), lw = 2, dash: number[] = []): void {
  ctx.save();
  ctx.setLineDash(dash);
  strokeLine(ctx, pts, { color, lw });
  ctx.restore();
}

/** Button. */
export function button(ctx: CanvasRenderingContext2D, x: number, y: number, r = 3.4, color: string = PAL.brass, hi: string = PAL.amberLight): void {
  shape(ctx, (c) => traceBlob(c, x, y, r, r, 3, 0.06, 8), { fill: color, ink: PAL.ink, lw: 2 });
  ctx.save();
  ctx.fillStyle = hi;
  ctx.globalAlpha = 0.9;
  ctx.beginPath();
  ctx.arc(x - r * 0.3, y - r * 0.3, r * 0.32, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** Fabric fold: tapered dark/light stroke. */
export function fold(ctx: CanvasRenderingContext2D, pts: Pt[], color: string, lw = 3, alpha = 0.85): void {
  strokeLine(ctx, pts, { color, lw, alpha, smooth: true });
}

/** Small stitched pocket with flap. */
export function pocket(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  body: string,
  shade: string,
  light: string,
  lw = 3.4,
): void {
  shape(ctx, (c) => tracePoly(c, [[x, y], [x + w, y], [x + w, y + h], [x, y + h]], true), {
    fill: body,
    ink: PAL.ink,
    lw,
    drop: { dx: 1.6, dy: 2.4, color: rgba(PAL.ink, 0.35) },
    inside: (c) => {
      c.fillStyle = rgba(shade, 0.55);
      c.beginPath();
      c.ellipse(x + w * 0.3, y + h * 0.7, w * 0.26, h * 0.3, 0, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = rgba(light, 0.65);
      c.beginPath();
      c.ellipse(x + w * 0.72, y + h * 0.28, w * 0.22, h * 0.2, 0, 0, Math.PI * 2);
      c.fill();
    },
  });
  // flap
  shape(
    ctx,
    (c) => {
      c.moveTo(x - 1, y - 2);
      c.lineTo(x + w + 1, y - 2);
      c.lineTo(x + w + 1, y + h * 0.34);
      c.quadraticCurveTo(x + w * 0.5, y + h * 0.48, x - 1, y + h * 0.34);
      c.closePath();
    },
    { fill: light, ink: PAL.ink, lw: lw * 0.9, drop: { dx: 1.4, dy: 2.2, color: rgba(PAL.ink, 0.4) } },
  );
  button(ctx, x + w * 0.5, y + h * 0.26, 2.8, PAL.brass, PAL.amberLight);
}

void clamp;
void traceLeaf;
void speckle;
