/**
 * The six dinosaurs — original paper-cut / screen-print designs facing right.
 * Each species has idle / move / attack frames with clearly different posture,
 * silhouette and FX, and never shows gore: attacks are lunges, bites, swipes,
 * poison spray or startle kicks, all readable at gameplay scale.
 */
import type { ActorArt, SpriteArt, WorldArt } from './contract';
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
  mix,
  type Pt,
} from './kit';
import {
  drawTail,
  drawDinoLeg,
  drawClaw,
  drawDinoEye,
  roarArcs,
  biteStreaks,
  stompDust,
  rainSplash,
  groundRing,
  wetGlints,
  dimRamp,
  type DinoRamp,
  type LegSpec,
} from './dino-kit';
import { impactBurst, lightning, shards, speedLines } from './effects';

type FrameKind = 'idle' | 'move' | 'attack';

function buildDinoActor(
  w: number,
  h: number,
  seedName: string,
  draw: (ctx: CanvasRenderingContext2D, frame: FrameKind, w: number, h: number) => void,
): ActorArt {
  const mk = (frame: FrameKind): SpriteArt =>
    canvasSprite(w, h, 0.5, 0.92, (ctx, cw, ch) => {
      ctx.save();
      draw(ctx, frame, cw, ch);
      ctx.restore();
      paperFinish(ctx, cw, ch, {
        grain: 0.48,
        fibre: 0.36,
        specks: 22,
        seed: hashSeed(`${seedName}:${frame}`),
        bottomShade: 0.15,
      });
    });
  return { idle: mk('idle'), move: mk('move'), attack: mk('attack') };
}

/* ================================================================== */
/* T-REX — 640×420. Dark olive/brown tyrant, amber eyes, old scars.     */
/* ================================================================== */

const REX: DinoRamp = {
  dark: '#2a2c1c',
  base: '#47482c',
  light: '#716a3e',
  belly: '#96814f',
  rim: '#d8b26c',
  stripe: '#222415',
  scar: '#e6d3a4',
  claw: '#e8dcc0',
  eye: '#ffb347',
};

function rexArm(ctx: CanvasRenderingContext2D, shoulder: Pt, elbow: Pt, hand: Pt, pal: DinoRamp, far: boolean): void {
  const p = dimRamp(pal, far);
  const pts: Pt[] = [shoulder, elbow, hand];
  shape(ctx, (c) => traceTube(c, pts, [12, 9.5, 7], 7), {
    fill: p.base,
    ink: PAL.ink,
    lw: 5.4,
    inside: (c) => {
      c.strokeStyle = rgba(p.light, 0.9);
      c.lineWidth = 3.4;
      c.lineCap = 'round';
      traceSmooth(c, tubeSide(pts, [12, 9.5, 7], -1, 0.5), false);
      c.stroke();
      c.strokeStyle = rgba(p.dark, 0.9);
      c.lineWidth = 3.6;
      traceSmooth(c, tubeSide(pts, [12, 9.5, 7], 1, 0.6), false);
      c.stroke();
    },
  });
  // two hooked claws
  const ang = Math.atan2(hand[1] - elbow[1], hand[0] - elbow[0]);
  drawClaw(ctx, [hand[0] + Math.cos(ang - 0.3) * 3, hand[1] + Math.sin(ang - 0.3) * 3], [hand[0] + 22, hand[1] + 6], 4.6, p.claw ?? '#e8dcc0', 3, 0.5);
  drawClaw(ctx, [hand[0] + Math.cos(ang + 0.2) * 3, hand[1] + Math.sin(ang + 0.2) * 3], [hand[0] + 17, hand[1] + 16], 4.2, p.claw ?? '#e8dcc0', 3, 0.5);
  // knuckle highlight
  ctx.fillStyle = rgba(p.light, 0.9);
  ctx.beginPath();
  ctx.arc(hand[0] - 2, hand[1] - 4, 3.4, 0, Math.PI * 2);
  ctx.fill();
}

function rexBody(ctx: CanvasRenderingContext2D, cx: number, cy: number, ang: number, pal: DinoRamp): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(ang);
  const body: Pt[] = [
    [-132, -8], [-120, -44], [-86, -74], [-38, -92], [14, -97], [66, -92], [106, -76],
    [132, -52], [146, -24], [142, 8], [126, 40], [94, 64], [48, 80], [-8, 82], [-64, 72],
    [-108, 48], [-130, 20],
  ];
  shape(ctx, (c) => traceSmooth(c, body, true), {
    fill: pal.base,
    ink: PAL.ink,
    lw: 8,
    drop: { dx: 3.5, dy: 6, color: rgba(PAL.ink, 0.42) },
    inside: (c) => {
      // belly band
      c.fillStyle = rgba(pal.belly, 0.92);
      c.beginPath();
      c.moveTo(-128, 22);
      c.quadraticCurveTo(-84, 62, -8, 76);
      c.quadraticCurveTo(66, 74, 112, 48);
      c.quadraticCurveTo(130, 34, 138, 16);
      c.quadraticCurveTo(118, 46, 86, 62);
      c.quadraticCurveTo(30, 80, -30, 72);
      c.quadraticCurveTo(-84, 60, -122, 30);
      c.closePath();
      c.fill();
      // belly plates / ribs
      c.strokeStyle = rgba(pal.dark, 0.65);
      c.lineWidth = 3;
      c.lineCap = 'round';
      for (let i = 0; i < 6; i += 1) {
        const x = -76 + i * 30;
        c.beginPath();
        c.moveTo(x, 52 + Math.sin(i * 0.9) * 6);
        c.quadraticCurveTo(x + 4, 64 + Math.sin(i * 0.9) * 4, x + 12, 72 + Math.sin(i * 0.9) * 3);
        c.stroke();
      }
      // dark dorsal mantle
      c.fillStyle = rgba(pal.dark, 0.9);
      c.beginPath();
      c.moveTo(-130, -14);
      c.quadraticCurveTo(-116, -54, -80, -78);
      c.quadraticCurveTo(-30, -94, 20, -96);
      c.quadraticCurveTo(74, -92, 112, -72);
      c.quadraticCurveTo(134, -52, 146, -24);
      c.quadraticCurveTo(128, -46, 102, -62);
      c.quadraticCurveTo(60, -82, 10, -86);
      c.quadraticCurveTo(-42, -84, -82, -64);
      c.quadraticCurveTo(-110, -42, -118, -10);
      c.closePath();
      c.fill();
      // warm dorsal highlight
      c.strokeStyle = rgba(pal.light, 0.95);
      c.lineWidth = 6;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(-94, -68);
      c.quadraticCurveTo(-30, -88, 34, -88);
      c.quadraticCurveTo(88, -82, 122, -58);
      c.stroke();
      c.strokeStyle = rgba(pal.rim, 0.95);
      c.lineWidth = 3.6;
      c.beginPath();
      c.moveTo(-74, -76);
      c.quadraticCurveTo(-10, -92, 56, -88);
      c.quadraticCurveTo(100, -80, 128, -56);
      c.stroke();
      // dark tiger stripes down the flank
      c.save();
      c.globalAlpha = 0.72;
      c.strokeStyle = pal.stripe ?? PAL.ink;
      c.lineCap = 'round';
      for (let i = 0; i < 6; i += 1) {
        const x = -104 + i * 38;
        c.lineWidth = 13 - i * 0.9;
        c.beginPath();
        c.moveTo(x, -66 + Math.sin(i) * 5);
        c.quadraticCurveTo(x - 8, -30 + i * 2, x + 6, 4 + Math.sin(i * 1.7) * 10);
        c.stroke();
      }
      c.restore();
      // halftone shadow low on the flank
      c.save();
      c.globalAlpha = 0.36;
      c.fillStyle = halftone(c, PAL.ink, 9, 2, 0.35);
      c.fillRect(-140, -20, 280, 110);
      c.restore();
      // old claw scars across the ribs
      c.save();
      c.lineCap = 'round';
      for (let k = 0; k < 3; k += 1) {
        c.strokeStyle = rgba(PAL.ink, 0.9);
        c.lineWidth = 7.4;
        c.beginPath();
        c.moveTo(8 + k * 13, -26 + k * 6);
        c.quadraticCurveTo(24 + k * 13, 0 + k * 6, 16 + k * 13, 28 + k * 6);
        c.stroke();
        c.strokeStyle = pal.scar ?? '#e6d3a4';
        c.lineWidth = 4.2;
        c.beginPath();
        c.moveTo(9 + k * 13, -25 + k * 6);
        c.quadraticCurveTo(25 + k * 13, 1 + k * 6, 17 + k * 13, 29 + k * 6);
        c.stroke();
      }
      c.restore();
      // rain-wet glints on the back and shoulder
      wetGlints(c, [[-58, -82], [-22, -89], [16, -90]], PAL.white, 3.2, 0.82);
      wetGlints(c, [[80, -78], [104, -68]], PAL.white, 2.8, 0.72);
    },
  });
  ctx.restore();
}

function rexHead(ctx: CanvasRenderingContext2D, x: number, y: number, ang: number, scale: number, jaw: number, pal: DinoRamp, frame: FrameKind): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(ang);
  ctx.scale(scale, scale);
  const lw = 7.4;

  // ---- mouth cavity + tongue (behind jaws) ----
  const pivot: Pt = [10, 14];
  const rotJ = (p: Pt): Pt => {
    const dx = p[0] - pivot[0];
    const dy = p[1] - pivot[1];
    return [pivot[0] + dx * Math.cos(jaw) - dy * Math.sin(jaw), pivot[1] + dx * Math.sin(jaw) + dy * Math.cos(jaw)];
  };
  const lowerTop: Pt[] = [
    [10, 14], [48, 20], [88, 22], [126, 20], [150, 18],
  ];
  const lowerTopR = lowerTop.map(rotJ);
  if (jaw > 0.05) {
    const cavPts: Pt[] = [[10, 14], [52, 10], [100, 10], [140, 10], [160, 4], ...lowerTopR.slice().reverse()];
    shape(ctx, (c) => traceSmooth(c, cavPts, true), {
      fill: '#421c19',
      ink: PAL.ink,
      lw: 5.4,
      inside: (c) => {
        // deep throat
        c.fillStyle = '#2a100f';
        c.beginPath();
        c.ellipse(34, 22 + jaw * 18, 26, 18, 0.1, 0, Math.PI * 2);
        c.fill();
        // tongue
        const t0 = rotJ([46, 20]);
        const t1 = rotJ([88, 21]);
        const t2 = rotJ([128, 19]);
        shape(c, (c2) => traceTube(c2, [t0, t1, t2], [9, 8.4, 5.4], 8), {
          fill: '#9a3f36',
          ink: PAL.ink,
          lw: 4,
          inside: (c2) => {
            c2.strokeStyle = rgba('#e08a72', 0.9);
            c2.lineWidth = 3;
            c2.lineCap = 'round';
            c2.beginPath();
            c2.moveTo(t0[0] + 8, t0[1] - 4);
            c2.quadraticCurveTo(t1[0], t1[1] - 6, t2[0] - 4, t2[1] - 2);
            c2.stroke();
          },
        });
      },
    });
  }

  // ---- lower jaw ----
  ctx.save();
  ctx.translate(pivot[0], pivot[1]);
  ctx.rotate(jaw);
  ctx.translate(-pivot[0], -pivot[1]);
  const lower: Pt[] = [
    [-22, 8], [-8, 18], [10, 26], [40, 32], [74, 35], [108, 34], [136, 29], [156, 22],
    [162, 28], [152, 40], [130, 49], [100, 54], [68, 55], [38, 51], [12, 42], [-10, 30], [-26, 18],
  ];
  shape(ctx, (c) => traceSmooth(c, lower, true), {
    fill: '#8a7a4e',
    ink: PAL.ink,
    lw,
    inside: (c) => {
      c.fillStyle = rgba('#6b5d3a', 0.9);
      c.beginPath();
      c.moveTo(-22, 20);
      c.quadraticCurveTo(40, 46, 110, 42);
      c.quadraticCurveTo(144, 38, 158, 28);
      c.lineTo(150, 42);
      c.quadraticCurveTo(104, 56, 44, 50);
      c.closePath();
      c.fill();
      c.strokeStyle = rgba('#c9b27e', 0.9);
      c.lineWidth = 3.6;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(46, 30);
      c.quadraticCurveTo(86, 33, 126, 28);
      c.stroke();
      // chin scutes
      c.strokeStyle = rgba(pal.dark, 0.85);
      c.lineWidth = 2.6;
      for (let i = 0; i < 5; i += 1) {
        c.beginPath();
        c.moveTo(40 + i * 22, 38 + Math.sin(i) * 2);
        c.lineTo(46 + i * 22, 50 + Math.sin(i) * 2);
        c.stroke();
      }
    },
  });
  // lower teeth (tilt up)
  const lowerTeeth: [number, number, number][] = [
    [52, 24, 7], [68, 26, 9], [84, 27, 7.4], [100, 27, 10], [116, 26, 7.6], [132, 23, 10.4], [148, 20, 8],
  ];
  for (let i = 0; i < lowerTeeth.length; i += 1) {
    const [tx, ty, tl] = lowerTeeth[i];
    shape(
      ctx,
      (c) => {
        c.moveTo(tx - 4.4, ty + 1);
        c.quadraticCurveTo(tx + 1.6, ty - tl * 0.7, tx + 3.4, ty - tl);
        c.quadraticCurveTo(tx + 5.4, ty - tl * 0.5, tx + 5.6, ty + 1);
        c.closePath();
      },
      { fill: '#f4e9cf', ink: PAL.ink, lw: 2.8, inside: (c) => { c.fillStyle = rgba('#cbb78d', 0.8); c.beginPath(); c.ellipse(tx + 2.4, ty - 2, 2, tl * 0.4, 0.15, 0, Math.PI * 2); c.fill(); } },
    );
  }
  ctx.restore();

  // ---- upper skull ----
  const upper: Pt[] = [
    [-28, -28], [-14, -46], [8, -58], [34, -64], [56, -63], [76, -56], [96, -48], [118, -40],
    [140, -30], [156, -18], [165, -6], [164, 5], [154, 10], [138, 11], [120, 12], [102, 12],
    [84, 10], [66, 10], [48, 12], [30, 14], [12, 15], [-8, 11], [-24, 3],
  ];
  shape(ctx, (c) => traceSmooth(c, upper, true), {
    fill: pal.base,
    ink: PAL.ink,
    lw,
    drop: { dx: 2.6, dy: 4.6, color: rgba(PAL.ink, 0.42) },
    inside: (c) => {
      // underside / lip border
      c.fillStyle = rgba(pal.belly, 0.95);
      c.beginPath();
      c.moveTo(14, 16);
      c.quadraticCurveTo(70, 4, 118, 6);
      c.quadraticCurveTo(146, 6, 162, 0);
      c.lineTo(160, 10);
      c.quadraticCurveTo(120, 14, 70, 12);
      c.closePath();
      c.fill();
      // top dark mantle
      c.fillStyle = rgba(pal.dark, 0.92);
      c.beginPath();
      c.moveTo(-26, -28);
      c.quadraticCurveTo(-12, -48, 10, -58);
      c.quadraticCurveTo(36, -66, 60, -64);
      c.quadraticCurveTo(96, -54, 124, -40);
      c.quadraticCurveTo(148, -28, 164, -8);
      c.quadraticCurveTo(148, -20, 120, -32);
      c.quadraticCurveTo(82, -48, 42, -50);
      c.quadraticCurveTo(8, -48, -12, -26);
      c.closePath();
      c.fill();
      // warm top light + rim
      c.strokeStyle = rgba(pal.light, 0.96);
      c.lineWidth = 6;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(2, -54);
      c.quadraticCurveTo(44, -62, 92, -46);
      c.quadraticCurveTo(130, -34, 156, -14);
      c.stroke();
      c.strokeStyle = rgba(pal.rim, 0.96);
      c.lineWidth = 3.6;
      c.beginPath();
      c.moveTo(28, -62);
      c.quadraticCurveTo(72, -62, 110, -44);
      c.quadraticCurveTo(140, -30, 162, -10);
      c.stroke();
      // cheek / jaw muscle shade
      c.fillStyle = rgba(pal.dark, 0.6);
      c.beginPath();
      c.ellipse(28, -6, 22, 14, 0.2, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = rgba('#b06a3a', 0.25);
      c.beginPath();
      c.ellipse(48, -12, 16, 8, 0.3, 0, Math.PI * 2);
      c.fill();
      // snout scutes / bumps
      c.strokeStyle = rgba(pal.dark, 0.9);
      c.lineWidth = 2.8;
      c.lineCap = 'round';
      for (let i = 0; i < 7; i += 1) {
        const bx = 78 + i * 10;
        const by = -40 + i * 3.4;
        c.beginPath();
        c.arc(bx, by, 4.6, 0.2, 2.8);
        c.stroke();
      }
      for (let i = 0; i < 4; i += 1) {
        c.beginPath();
        c.arc(96 + i * 12, -20 + i * 2.2, 3.6, 0.3, 2.7);
        c.stroke();
      }
      // halftone cheek shadow
      c.save();
      c.globalAlpha = 0.34;
      c.fillStyle = halftone(c, PAL.ink, 8, 1.8, 0.35);
      c.fillRect(-10, -34, 64, 44);
      c.restore();
      // old scars across the snout
      c.save();
      c.lineCap = 'round';
      for (let k = 0; k < 3; k += 1) {
        c.strokeStyle = rgba(PAL.ink, 0.92);
        c.lineWidth = 7.6;
        c.beginPath();
        c.moveTo(104 + k * 9, -36 + k * 2);
        c.lineTo(92 + k * 9, -12 + k * 3);
        c.stroke();
        c.strokeStyle = pal.scar ?? '#e6d3a4';
        c.lineWidth = 4.2;
        c.beginPath();
        c.moveTo(105 + k * 9, -35 + k * 2);
        c.lineTo(93 + k * 9, -11 + k * 3);
        c.stroke();
      }
      c.restore();
      // wet nose highlights
      wetGlints(c, [[134, -22], [150, -15], [162, -5]], PAL.white, 3.6, 0.9);
      wetGlints(c, [[56, -60], [84, -53], [108, -44]], PAL.white, 3, 0.72);
      // nostril
      c.fillStyle = PAL.ink;
      c.beginPath();
      c.ellipse(148, -14, 6.4, 3.6, -0.42, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = rgba(pal.light, 0.8);
      c.lineWidth = 2.6;
      c.beginPath();
      c.arc(148, -15, 8.4, 3.7, 5.4);
      c.stroke();
    },
  });

  // ---- brow ridge + eye ----
  const eyeX = 62;
  const eyeY = -27;
  // eye socket dark
  shape(ctx, (c) => traceBlob(c, eyeX + 2, eyeY + 1, 18, 14, 4, 0.14, 9), {
    fill: '#1a1e13',
    ink: PAL.ink,
    lw: 5,
    inside: (c) => {
      c.fillStyle = rgba(pal.dark, 0.9);
      c.beginPath();
      c.ellipse(0, 0, 18, 14, 0, 0, Math.PI * 2);
      c.fill();
    },
  });
  drawDinoEye(ctx, eyeX, eyeY, 9.2, pal.eye ?? PAL.amber, { slit: true, angry: true, browColor: PAL.ink, lw: 4.4, glow: true });
  // heavy brow ridge over the eye
  shape(
    ctx,
    (c) => traceSmooth(c, [[22, -54], [42, -67], [66, -66], [86, -56], [92, -46], [72, -50], [50, -52], [32, -46]], true),
    {
      fill: pal.base,
      ink: PAL.ink,
      lw: 6.4,
      drop: { dx: 1.8, dy: 3, color: rgba(PAL.ink, 0.42) },
      inside: (c) => {
        c.strokeStyle = rgba(pal.rim, 0.95);
        c.lineWidth = 3.6;
        c.lineCap = 'round';
        c.beginPath();
        c.moveTo(34, -58);
        c.quadraticCurveTo(56, -65, 80, -55);
        c.stroke();
        c.strokeStyle = rgba(pal.dark, 0.9);
        c.lineWidth = 2.8;
        c.beginPath();
        c.moveTo(40, -51);
        c.quadraticCurveTo(60, -55, 82, -48);
        c.stroke();
      },
    },
  );
  // brow scar notch
  strokeLine(ctx, [[74, -66], [80, -52]], { color: PAL.ink, lw: 7 });
  strokeLine(ctx, [[74, -66], [80, -52]], { color: pal.scar ?? '#e6d3a4', lw: 3.6 });

  // ---- upper teeth ----
  const upperTeeth: [number, number, number, number][] = [
    [70, 8, 9, 0.1], [82, 10, 11, 0.16], [94, 11, 8, 0.08], [106, 11, 12, 0.2], [118, 11, 9, 0.12],
    [130, 11, 13, 0.22], [141, 10, 9.4, 0.14], [150, 8, 12, 0.26], [158, 3, 8.4, 0.32],
  ];
  for (let i = 0; i < upperTeeth.length; i += 1) {
    const [tx, ty, tl, bend] = upperTeeth[i];
    shape(
      ctx,
      (c) => {
        c.moveTo(tx - 5, ty - 1);
        c.quadraticCurveTo(tx + 1.4 + bend * 12, ty + tl * 0.65, tx + 3.6 + bend * 20, ty + tl);
        c.quadraticCurveTo(tx + 6.4 + bend * 10, ty + tl * 0.5, tx + 6.2, ty - 1);
        c.closePath();
      },
      {
        fill: '#f6ecd2',
        ink: PAL.ink,
        lw: 3,
        inside: (c) => {
          c.fillStyle = rgba('#cbb78d', 0.85);
          c.beginPath();
          c.ellipse(tx + 2.6 + bend * 6, ty + tl * 0.5, 2, tl * 0.42, 0.12, 0, Math.PI * 2);
          c.fill();
          c.fillStyle = rgba(PAL.white, 0.9);
          c.beginPath();
          c.ellipse(tx - 0.6, ty + 1, 2, 3.4, 0, 0, Math.PI * 2);
          c.fill();
        },
      },
    );
  }

  // ---- small details: cheek scar, rain drops ----
  strokeLine(ctx, [[24, 4], [34, -12]], { color: PAL.ink, lw: 5.4 });
  strokeLine(ctx, [[24, 4], [34, -12]], { color: pal.scar ?? '#e6d3a4', lw: 2.8 });
  // rain beads dripping off the jaw
  for (const [dx, dy, rr] of [[116, 58, 2.6], [88, 60, 2.2], [146, 46, 2]] as const) {
    ctx.fillStyle = rgba(PAL.tealWet, 0.9);
    ctx.beginPath();
    ctx.ellipse(dx, dy + Math.sin(jaw * 5 + dx) * 2, rr * 0.8, rr * 1.6, 0.2, 0, Math.PI * 2);
    ctx.fill();
  }
  void frame;
  ctx.restore();
}

/* T-Rex poses */

function drawTrexFrame(ctx: CanvasRenderingContext2D, frame: FrameKind): void {
  const pal = REX;
  if (frame === 'idle') {
    const body = { cx: 330, cy: 196, ang: -0.02 };
    // tail
    drawTail(ctx, [[268, 216], [200, 228], [132, 222], [72, 198], [34, 158], [16, 114]], [48, 42, 32, 22, 12, 4], pal, {
      stripe: pal.stripe,
      stripeCount: 7,
      stripeWidth: 12,
      scars: [{ pts: [[160, 196]], length: 30, angle: 1.0 }, { pts: [[92, 176]], length: 22, angle: 1.2 }],
      lw: 7.6,
    });
    // far arm
    rexArm(ctx, [438, 214], [456, 228], [468, 222], pal, true);
    // far leg
    drawDinoLeg(ctx, {
      hip: [286, 248], knee: [258, 302], ankle: [246, 342], ball: [258, 372], pal,
      thighR: 38, shinR: 20, footR: 13, toeLen: 42, toeSpread: 12, toeDir: 0.07, far: true, lw: 7.6,
    });
    // body
    rexBody(ctx, body.cx, body.cy, body.ang, pal);
    // neck
    shape(ctx, (c) => traceTube(c, [[428, 140], [454, 116], [478, 100]], [56, 50, 44], 9), {
      fill: pal.base,
      ink: PAL.ink,
      lw: 8,
      drop: { dx: 3, dy: 5, color: rgba(PAL.ink, 0.42) },
      inside: (c) => {
        c.fillStyle = rgba(pal.dark, 0.9);
        c.beginPath();
        c.moveTo(406, 110);
        c.quadraticCurveTo(438, 96, 466, 82);
        c.quadraticCurveTo(484, 80, 494, 90);
        c.quadraticCurveTo(460, 110, 432, 146);
        c.closePath();
        c.fill();
        c.strokeStyle = rgba(pal.belly, 0.92);
        c.lineWidth = 10;
        c.lineCap = 'round';
        c.beginPath();
        c.moveTo(418, 170);
        c.quadraticCurveTo(452, 142, 484, 122);
        c.stroke();
        c.strokeStyle = rgba(pal.light, 0.95);
        c.lineWidth = 6;
        c.beginPath();
        c.moveTo(432, 104);
        c.quadraticCurveTo(458, 88, 484, 86);
        c.stroke();
        c.strokeStyle = rgba(pal.rim, 0.9);
        c.lineWidth = 3.4;
        c.beginPath();
        c.moveTo(440, 96);
        c.quadraticCurveTo(464, 84, 486, 86);
        c.stroke();
        wetGlints(c, [[446, 100], [470, 88]], PAL.white, 2.8, 0.8);
        // neck stripes
        c.strokeStyle = rgba(pal.stripe ?? PAL.ink, 0.8);
        c.lineWidth = 10;
        c.lineCap = 'round';
        for (let i = 0; i < 3; i += 1) {
          c.beginPath();
          c.moveTo(424 + i * 16, 116 + i * 1);
          c.quadraticCurveTo(432 + i * 16, 128 + i * 2, 444 + i * 16, 132 + i * 2);
          c.stroke();
        }
      },
    });
    rexHead(ctx, 472, 96, 0.1, 0.92, 0.1, pal, frame);
    // near arm
    rexArm(ctx, [452, 224], [470, 242], [484, 236], pal, false);
    // near leg
    drawDinoLeg(ctx, {
      hip: [342, 250], knee: [314, 308], ankle: [334, 344], ball: [350, 372], pal,
      thighR: 42, shinR: 22, footR: 14, toeLen: 44, toeSpread: 13, toeDir: 0.07, lw: 8,
    });
    // subtle breath mist
    for (let i = 0; i < 2; i += 1) {
      ctx.save();
      ctx.globalAlpha = 0.16 + i * 0.06;
      shape(ctx, (c) => traceBlob(c, 610 + i * 9, 132 + i * 8, 11 - i * 2, 7 - i * 1.5, 3 + i, 0.2, 8), { fill: '#a9c2b9' });
      ctx.restore();
    }
  } else if (frame === 'move') {
    // running charge — body pitched forward, tail streaming, jaws open
    speedLines(ctx, 190, 196, 110, 7, Math.PI, 5, PAL.fog, 0.5, 82);
    speedLines(ctx, 150, 120, 70, 4, Math.PI - 0.1, 9, PAL.fog, 0.4, 60);
    const body = { cx: 312, cy: 202, ang: 0.13 };
    drawTail(ctx, [[252, 212], [188, 212], [124, 194], [64, 160], [28, 118], [16, 86]], [46, 40, 30, 20, 11, 4], pal, {
      stripe: pal.stripe,
      stripeCount: 7,
      stripeWidth: 12,
      lw: 7.6,
    });
    rexArm(ctx, [432, 212], [452, 226], [464, 220], pal, true);
    drawDinoLeg(ctx, {
      hip: [280, 250], knee: [212, 292], ankle: [166, 322], ball: [146, 342], pal,
      thighR: 38, shinR: 20, footR: 13, toeLen: 38, toeSpread: 12, toeDir: 2.72, far: true, lw: 7.6,
    });
    rexBody(ctx, body.cx, body.cy, body.ang, pal);
    shape(ctx, (c) => traceTube(c, [[422, 152], [454, 126], [482, 106]], [56, 49, 43], 9), {
      fill: pal.base,
      ink: PAL.ink,
      lw: 8,
      drop: { dx: 3, dy: 5, color: rgba(PAL.ink, 0.42) },
      inside: (c) => {
        c.fillStyle = rgba(pal.dark, 0.9);
        c.beginPath();
        c.moveTo(400, 118);
        c.quadraticCurveTo(434, 104, 464, 88);
        c.quadraticCurveTo(482, 86, 492, 96);
        c.quadraticCurveTo(458, 118, 426, 156);
        c.closePath();
        c.fill();
        c.strokeStyle = rgba(pal.belly, 0.92);
        c.lineWidth = 10;
        c.lineCap = 'round';
        c.beginPath();
        c.moveTo(412, 180);
        c.quadraticCurveTo(450, 150, 484, 128);
        c.stroke();
        c.strokeStyle = rgba(pal.light, 0.95);
        c.lineWidth = 6;
        c.beginPath();
        c.moveTo(430, 114);
        c.quadraticCurveTo(458, 96, 484, 92);
        c.stroke();
        c.strokeStyle = rgba(pal.rim, 0.9);
        c.lineWidth = 3.4;
        c.beginPath();
        c.moveTo(438, 104);
        c.quadraticCurveTo(462, 90, 486, 92);
        c.stroke();
        wetGlints(c, [[444, 108], [468, 96]], PAL.white, 2.8, 0.8);
        c.strokeStyle = rgba(pal.stripe ?? PAL.ink, 0.8);
        c.lineWidth = 10;
        c.lineCap = 'round';
        for (let i = 0; i < 3; i += 1) {
          c.beginPath();
          c.moveTo(420 + i * 16, 120 + i * 1);
          c.quadraticCurveTo(430 + i * 16, 132 + i * 2, 440 + i * 16, 136 + i * 2);
          c.stroke();
        }
      },
    });
    rexHead(ctx, 476, 102, 0.16, 0.9, 0.36, pal, frame);
    // roar / breath arcs
    roarArcs(ctx, 594, 148, 0.22, 2, 10, 8, PAL.fog, 0.55, 0.5);
    rexArm(ctx, [448, 222], [468, 240], [482, 234], pal, false);
    drawDinoLeg(ctx, {
      hip: [346, 250], knee: [378, 304], ankle: [374, 346], ball: [398, 372], pal,
      thighR: 42, shinR: 22, footR: 14, toeLen: 44, toeSpread: 13, toeDir: 0.05, lw: 8,
    });
    rainSplash(ctx, 384, 382, 26, 12, PAL.fog);
    stompDust(ctx, 360, 386, 26, 4, '#8a9b90');
  } else {
    // attack — lunging bite: head thrust forward-down, jaws wide, body pitched
    speedLines(ctx, 176, 196, 120, 8, Math.PI, 8, PAL.fog, 0.55, 86);
    speedLines(ctx, 130, 118, 74, 4, Math.PI - 0.12, 13, PAL.fog, 0.42, 56);
    const body = { cx: 318, cy: 218, ang: 0.22 };
    drawTail(ctx, [[252, 230], [186, 228], [122, 204], [64, 164], [32, 118], [22, 80]], [46, 40, 30, 20, 11, 4], pal, {
      stripe: pal.stripe,
      stripeCount: 7,
      stripeWidth: 12,
      lw: 7.6,
    });
    rexArm(ctx, [440, 236], [464, 250], [482, 244], pal, true);
    drawDinoLeg(ctx, {
      hip: [272, 262], knee: [198, 286], ankle: [150, 312], ball: [126, 340], pal,
      thighR: 38, shinR: 20, footR: 13, toeLen: 38, toeSpread: 12, toeDir: 2.8, far: true, lw: 7.6,
    });
    rexBody(ctx, body.cx, body.cy, body.ang, pal);
    shape(ctx, (c) => traceTube(c, [[430, 174], [464, 156], [494, 142]], [56, 49, 43], 9), {
      fill: pal.base,
      ink: PAL.ink,
      lw: 8,
      drop: { dx: 3, dy: 5, color: rgba(PAL.ink, 0.42) },
      inside: (c) => {
        c.fillStyle = rgba(pal.dark, 0.9);
        c.beginPath();
        c.moveTo(412, 138);
        c.quadraticCurveTo(448, 122, 478, 106);
        c.quadraticCurveTo(498, 104, 512, 116);
        c.quadraticCurveTo(472, 140, 438, 178);
        c.closePath();
        c.fill();
        c.strokeStyle = rgba(pal.belly, 0.92);
        c.lineWidth = 10;
        c.lineCap = 'round';
        c.beginPath();
        c.moveTo(420, 206);
        c.quadraticCurveTo(462, 180, 498, 158);
        c.stroke();
        c.strokeStyle = rgba(pal.light, 0.95);
        c.lineWidth = 6;
        c.beginPath();
        c.moveTo(440, 132);
        c.quadraticCurveTo(468, 116, 496, 114);
        c.stroke();
        c.strokeStyle = rgba(pal.rim, 0.9);
        c.lineWidth = 3.4;
        c.beginPath();
        c.moveTo(448, 124);
        c.quadraticCurveTo(474, 110, 498, 114);
        c.stroke();
        wetGlints(c, [[456, 128], [480, 116]], PAL.white, 2.8, 0.8);
        c.strokeStyle = rgba(pal.stripe ?? PAL.ink, 0.8);
        c.lineWidth = 10;
        c.lineCap = 'round';
        for (let i = 0; i < 3; i += 1) {
          c.beginPath();
          c.moveTo(428 + i * 16, 144 + i * 1);
          c.quadraticCurveTo(438 + i * 16, 156 + i * 2, 448 + i * 16, 160 + i * 2);
          c.stroke();
        }
      },
    });
    rexHead(ctx, 488, 140, 0.36, 0.88, 0.58, pal, frame);
    // bite streaks + impact star just ahead of the jaws
    biteStreaks(ctx, 584, 204, 28, 5, PAL.amberLight, 5);
    impactBurst(ctx, 582, 220, 12, 9, 'hit', 8);
    shards(ctx, 572, 226, 5, 22, 6, [PAL.amber, PAL.gold, '#c9b78d'], 0.5, 1.8);
    roarArcs(ctx, 588, 204, 0.4, 2, 24, 9, PAL.amberLight, 0.6, 0.5);
    rexArm(ctx, [456, 240], [480, 254], [498, 246], pal, false);
    drawDinoLeg(ctx, {
      hip: [350, 268], knee: [392, 316], ankle: [388, 352], ball: [406, 376], pal,
      thighR: 42, shinR: 22, footR: 14, toeLen: 44, toeSpread: 13, toeDir: 0.04, lw: 8,
    });
    groundRing(ctx, 410, 384, 58, 16, PAL.amber, 0.7);
    stompDust(ctx, 388, 388, 30, 8, '#8a9b90');
    rainSplash(ctx, 360, 388, 24, 15, PAL.fog);
  }
}

export function createTrex(): ActorArt {
  return buildDinoActor(640, 420, 'trex', (ctx, frame) => drawTrexFrame(ctx, frame));
}

/* ================================================================== */
/* RAPTOR — 360×210. Lean ochre/olive striped pack hunter, yellow eyes, */
/* sickle claws.                                                        */
/* ================================================================== */

const RAPTOR: DinoRamp = {
  dark: '#34361e',
  base: '#a87435',
  light: '#d09b4e',
  belly: '#efd4a0',
  rim: '#ffe08a',
  stripe: '#47461f',
  scar: '#f0d9a8',
  claw: '#f2e8cc',
  eye: '#ffd23e',
};

function raptorBody(ctx: CanvasRenderingContext2D, cx: number, cy: number, ang: number, pal: DinoRamp): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(ang);
  const body: Pt[] = [
    [-74, -6], [-66, -28], [-42, -42], [-12, -48], [20, -46], [48, -38], [66, -24],
    [74, -4], [68, 16], [50, 32], [22, 40], [-10, 40], [-42, 32], [-64, 18],
  ];
  shape(ctx, (c) => traceSmooth(c, body, true), {
    fill: pal.base,
    ink: PAL.ink,
    lw: 6.6,
    drop: { dx: 2.4, dy: 4, color: rgba(PAL.ink, 0.42) },
    inside: (c) => {
      // cream belly
      c.fillStyle = rgba(pal.belly, 0.95);
      c.beginPath();
      c.moveTo(-68, 14);
      c.quadraticCurveTo(-40, 40, 6, 40);
      c.quadraticCurveTo(44, 38, 66, 14);
      c.quadraticCurveTo(46, 30, 16, 34);
      c.quadraticCurveTo(-22, 36, -50, 24);
      c.closePath();
      c.fill();
      // dark dorsal saddle
      c.fillStyle = rgba(pal.dark, 0.9);
      c.beginPath();
      c.moveTo(-76, -8);
      c.quadraticCurveTo(-58, -36, -22, -48);
      c.quadraticCurveTo(20, -52, 52, -34);
      c.quadraticCurveTo(68, -22, 74, -6);
      c.quadraticCurveTo(56, -26, 24, -36);
      c.quadraticCurveTo(-14, -42, -46, -28);
      c.quadraticCurveTo(-64, -14, -70, 0);
      c.closePath();
      c.fill();
      // warm dorsal light
      c.strokeStyle = rgba(pal.light, 0.96);
      c.lineWidth = 5;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(-48, -36);
      c.quadraticCurveTo(-12, -46, 26, -40);
      c.quadraticCurveTo(50, -34, 64, -22);
      c.stroke();
      c.strokeStyle = rgba(pal.rim, 0.95);
      c.lineWidth = 3.2;
      c.beginPath();
      c.moveTo(-34, -42);
      c.quadraticCurveTo(6, -48, 42, -36);
      c.stroke();
      // tiger stripes
      c.save();
      c.globalAlpha = 0.85;
      c.strokeStyle = pal.stripe ?? PAL.ink;
      c.lineCap = 'round';
      for (let i = 0; i < 6; i += 1) {
        const x = -56 + i * 24;
        c.lineWidth = 8 - i * 0.4;
        c.beginPath();
        c.moveTo(x, -40 + Math.sin(i) * 3);
        c.quadraticCurveTo(x - 5, -16 + i * 2, x + 6, 8 + Math.sin(i * 1.5) * 6);
        c.stroke();
      }
      c.restore();
      // halftone shadow
      c.save();
      c.globalAlpha = 0.32;
      c.fillStyle = halftone(c, PAL.ink, 7, 1.6, 0.35);
      c.fillRect(-80, -14, 160, 60);
      c.restore();
      // scars
      c.save();
      c.lineCap = 'round';
      for (let k = 0; k < 2; k += 1) {
        c.strokeStyle = rgba(PAL.ink, 0.9);
        c.lineWidth = 5.6;
        c.beginPath();
        c.moveTo(26 + k * 8, -22 + k * 6);
        c.quadraticCurveTo(38 + k * 8, -8 + k * 6, 32 + k * 8, 8 + k * 6);
        c.stroke();
        c.strokeStyle = pal.scar ?? '#f0d9a8';
        c.lineWidth = 3;
        c.beginPath();
        c.moveTo(27 + k * 8, -21 + k * 6);
        c.quadraticCurveTo(39 + k * 8, -7 + k * 6, 33 + k * 8, 9 + k * 6);
        c.stroke();
      }
      c.restore();
      wetGlints(c, [[-30, -40], [0, -45], [28, -41]], PAL.white, 2.6, 0.82);
    },
  });
  ctx.restore();
}

function raptorHead(ctx: CanvasRenderingContext2D, x: number, y: number, ang: number, scale: number, jaw: number, pal: DinoRamp, frame: FrameKind): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(ang);
  ctx.scale(scale, scale);
  const lw = 6.4;
  const pivot: Pt = [6, 8];
  const rotJ = (p: Pt): Pt => {
    const dx = p[0] - pivot[0];
    const dy = p[1] - pivot[1];
    return [pivot[0] + dx * Math.cos(jaw) - dy * Math.sin(jaw), pivot[1] + dx * Math.sin(jaw) + dy * Math.cos(jaw)];
  };
  const lowerTop: Pt[] = [[6, 8], [38, 12], [74, 12], [104, 8], [116, 4]];
  const lowerTopR = lowerTop.map(rotJ);
  if (jaw > 0.05) {
    shape(
      ctx,
      (c) => traceSmooth(c, [[6, 8], [42, 4], [80, 2], [108, 0], [118, -2], ...lowerTopR.slice().reverse()], true),
      {
        fill: '#4a1f1c',
        ink: PAL.ink,
        lw: 4.4,
        inside: (c) => {
          c.fillStyle = '#2c1210';
          c.beginPath();
          c.ellipse(26, 12 + jaw * 12, 17, 10, 0.1, 0, Math.PI * 2);
          c.fill();
          const t0 = rotJ([34, 11]);
          const t1 = rotJ([70, 11]);
          const t2 = rotJ([100, 7]);
          shape(c, (cc) => traceTube(cc, [t0, t1, t2], [6, 5.4, 3.6], 7), { fill: '#9a3f36', ink: PAL.ink, lw: 3 });
        },
      },
    );
  }
  // lower jaw
  ctx.save();
  ctx.translate(pivot[0], pivot[1]);
  ctx.rotate(jaw);
  ctx.translate(-pivot[0], -pivot[1]);
  shape(
    ctx,
    (c) => traceSmooth(c, [[-18, 4], [-4, 12], [14, 18], [42, 22], [74, 23], [102, 20], [120, 14], [126, 20], [116, 30], [94, 37], [62, 39], [30, 36], [4, 28], [-16, 16]], true),
    {
      fill: '#c9ad74',
      ink: PAL.ink,
      lw: 5.6,
      inside: (c) => {
        c.fillStyle = rgba('#96794a', 0.9);
        c.beginPath();
        c.moveTo(-14, 18);
        c.quadraticCurveTo(40, 34, 100, 30);
        c.lineTo(114, 24);
        c.quadraticCurveTo(80, 40, 40, 36);
        c.closePath();
        c.fill();
        c.strokeStyle = rgba('#f0e0b8', 0.9);
        c.lineWidth = 3;
        c.lineCap = 'round';
        c.beginPath();
        c.moveTo(40, 20);
        c.quadraticCurveTo(74, 22, 104, 16);
        c.stroke();
      },
    },
  );
  // lower teeth
  for (const [tx, ty, tl] of [[44, 18, 8], [60, 20, 7], [78, 20, 8.4], [96, 17, 7], [112, 12, 8.4]] as const) {
    shape(
      ctx,
      (c) => {
        c.moveTo(tx - 3.6, ty + 1);
        c.quadraticCurveTo(tx + 1.4, ty - tl * 0.6, tx + 2.8, ty - tl);
        c.quadraticCurveTo(tx + 4.6, ty - tl * 0.4, tx + 4.8, ty + 1);
        c.closePath();
      },
      { fill: '#f6ecd2', ink: PAL.ink, lw: 2.4 },
    );
  }
  ctx.restore();

  // upper skull
  const upper: Pt[] = [
    [-22, -18], [-12, -32], [6, -40], [28, -42], [48, -38], [66, -32], [86, -24], [104, -16],
    [118, -8], [124, -1], [122, 6], [112, 8], [96, 8], [78, 7], [60, 7], [42, 8], [24, 9], [6, 9], [-10, 5], [-20, -4],
  ];
  shape(ctx, (c) => traceSmooth(c, upper, true), {
    fill: pal.base,
    ink: PAL.ink,
    lw,
    drop: { dx: 2, dy: 3.6, color: rgba(PAL.ink, 0.42) },
    inside: (c) => {
      // lip / underside
      c.fillStyle = rgba(pal.belly, 0.95);
      c.beginPath();
      c.moveTo(6, 10);
      c.quadraticCurveTo(58, 2, 100, 4);
      c.quadraticCurveTo(116, 4, 124, 0);
      c.lineTo(122, 8);
      c.quadraticCurveTo(70, 10, 8, 10);
      c.closePath();
      c.fill();
      // dark top
      c.fillStyle = rgba(pal.dark, 0.92);
      c.beginPath();
      c.moveTo(-22, -18);
      c.quadraticCurveTo(-8, -36, 14, -42);
      c.quadraticCurveTo(42, -44, 68, -32);
      c.quadraticCurveTo(96, -22, 122, -4);
      c.quadraticCurveTo(94, -18, 62, -28);
      c.quadraticCurveTo(30, -36, 2, -32);
      c.quadraticCurveTo(-12, -26, -18, -10);
      c.closePath();
      c.fill();
      // warm top light / rim
      c.strokeStyle = rgba(pal.light, 0.96);
      c.lineWidth = 5;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(0, -36);
      c.quadraticCurveTo(32, -42, 66, -30);
      c.quadraticCurveTo(94, -20, 116, -6);
      c.stroke();
      c.strokeStyle = rgba(pal.rim, 0.95);
      c.lineWidth = 3;
      c.beginPath();
      c.moveTo(16, -41);
      c.quadraticCurveTo(50, -40, 82, -26);
      c.stroke();
      // darker eye stripe (raptor mask)
      c.fillStyle = rgba(pal.dark, 0.92);
      c.beginPath();
      c.moveTo(18, -22);
      c.quadraticCurveTo(44, -28, 74, -20);
      c.quadraticCurveTo(92, -14, 104, -8);
      c.quadraticCurveTo(80, -12, 54, -14);
      c.quadraticCurveTo(32, -14, 20, -10);
      c.closePath();
      c.fill();
      // scars on snout
      c.save();
      c.lineCap = 'round';
      for (let k = 0; k < 2; k += 1) {
        c.strokeStyle = rgba(PAL.ink, 0.9);
        c.lineWidth = 5;
        c.beginPath();
        c.moveTo(86 + k * 8, -24 + k * 3);
        c.lineTo(76 + k * 8, -8 + k * 3);
        c.stroke();
        c.strokeStyle = pal.scar ?? '#f0d9a8';
        c.lineWidth = 2.8;
        c.beginPath();
        c.moveTo(87 + k * 8, -23 + k * 3);
        c.lineTo(77 + k * 8, -7 + k * 3);
        c.stroke();
      }
      c.restore();
      // nostril
      c.fillStyle = PAL.ink;
      c.beginPath();
      c.ellipse(111, -8, 4.4, 2.6, -0.42, 0, Math.PI * 2);
      c.fill();
      wetGlints(c, [[98, -14], [114, -6]], PAL.white, 2.8, 0.9);
      wetGlints(c, [[30, -38], [56, -34]], PAL.white, 2.2, 0.75);
    },
  });
  // eye — bright yellow with slit
  shape(ctx, (c) => traceBlob(c, 42, -20, 12.5, 10, 4, 0.12, 9), {
    fill: '#1a1e13',
    ink: PAL.ink,
    lw: 4.2,
  });
  drawDinoEye(ctx, 42, -20, 7.2, pal.eye ?? '#ffd23e', { slit: true, angry: true, browColor: PAL.ink, lw: 3.8, glow: true });
  // brow ridge
  shape(ctx, (c) => traceSmooth(c, [[16, -36], [30, -43], [48, -42], [64, -34], [60, -28], [44, -33], [28, -33], [18, -28]], true), {
    fill: pal.base,
    ink: PAL.ink,
    lw: 5,
    drop: { dx: 1.4, dy: 2.4, color: rgba(PAL.ink, 0.42) },
    inside: (c) => {
      c.strokeStyle = rgba(pal.rim, 0.95);
      c.lineWidth = 2.8;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(24, -38);
      c.quadraticCurveTo(40, -42, 56, -36);
      c.stroke();
    },
  });
  // upper teeth
  for (const [tx, ty, tl] of [[58, 6, 7.6], [70, 7, 9.4], [82, 7, 7.6], [94, 7, 10], [106, 5, 8.4], [116, 2, 9.6]] as const) {
    shape(
      ctx,
      (c) => {
        c.moveTo(tx - 3.8, ty - 1);
        c.quadraticCurveTo(tx + 1.2, ty + tl * 0.6, tx + 2.8, ty + tl);
        c.quadraticCurveTo(tx + 4.8, ty + tl * 0.4, tx + 5, ty - 1);
        c.closePath();
      },
      { fill: '#f6ecd2', ink: PAL.ink, lw: 2.4, inside: (c) => { c.fillStyle = rgba('#cbb78d', 0.85); c.beginPath(); c.ellipse(tx + 2, ty + tl * 0.5, 1.5, tl * 0.4, 0.1, 0, Math.PI * 2); c.fill(); } },
    );
  }
  void frame;
  ctx.restore();
}

function raptorArm(ctx: CanvasRenderingContext2D, shoulder: Pt, elbow: Pt, hand: Pt, pal: DinoRamp, far: boolean): void {
  const p = dimRamp(pal, far);
  const pts: Pt[] = [shoulder, elbow, hand];
  shape(ctx, (c) => traceTube(c, pts, [9, 7.4, 5.4], 6), {
    fill: p.base,
    ink: PAL.ink,
    lw: 4.6,
    inside: (c) => {
      c.strokeStyle = rgba(p.light, 0.9);
      c.lineWidth = 2.8;
      c.lineCap = 'round';
      traceSmooth(c, tubeSide(pts, [9, 7.4, 5.4], -1, 0.5), false);
      c.stroke();
    },
  });
  // three hooked claws
  const ang = Math.atan2(hand[1] - elbow[1], hand[0] - elbow[0]);
  for (let i = -1; i <= 1; i += 1) {
    const base: Pt = [hand[0] + Math.cos(ang + i * 0.5) * 3, hand[1] + Math.sin(ang + i * 0.5) * 3];
    const tip: Pt = [base[0] + Math.cos(ang + i * 0.42) * 19, base[1] + Math.sin(ang + i * 0.42) * 19 + 3];
    drawClaw(ctx, base, tip, 3.4, p.claw ?? '#f2e8cc', 2.6, 0.5);
  }
}

function drawRaptorFrame(ctx: CanvasRenderingContext2D, frame: FrameKind): void {
  const pal = RAPTOR;
  if (frame === 'idle') {
    drawTail(ctx, [[100, 116], [64, 124], [36, 118], [20, 102], [13, 78], [12, 58]], [23, 20, 14, 8, 4, 2], pal, {
      stripe: pal.stripe,
      stripeCount: 6,
      stripeWidth: 7,
      lw: 6.2,
    });
    raptorArm(ctx, [222, 108], [240, 120], [252, 114], pal, true);
    drawDinoLeg(ctx, {
      hip: [144, 122], knee: [120, 140], ankle: [130, 160], ball: [146, 178], pal,
      thighR: 22, shinR: 12, footR: 8.6, toeLen: 28, toeSpread: 7, toeDir: 0.1, far: true, lw: 6.2,
      sickle: { base: [144, 172], tip: [164, 158], width: 5.4 },
    });
    raptorBody(ctx, 164, 100, -0.03, pal);
    // neck
    shape(ctx, (c) => traceTube(c, [[214, 86], [238, 78], [262, 78]], [25, 21, 17], 8), {
      fill: pal.base,
      ink: PAL.ink,
      lw: 6.4,
      drop: { dx: 2.2, dy: 3.6, color: rgba(PAL.ink, 0.42) },
      inside: (c) => {
        c.fillStyle = rgba(pal.dark, 0.9);
        c.beginPath();
        c.moveTo(198, 68);
        c.quadraticCurveTo(224, 62, 250, 60);
        c.quadraticCurveTo(264, 62, 270, 70);
        c.quadraticCurveTo(240, 76, 214, 92);
        c.closePath();
        c.fill();
        c.strokeStyle = rgba(pal.belly, 0.92);
        c.lineWidth = 6;
        c.lineCap = 'round';
        c.beginPath();
        c.moveTo(206, 102);
        c.quadraticCurveTo(234, 94, 262, 90);
        c.stroke();
        c.strokeStyle = rgba(pal.light, 0.95);
        c.lineWidth = 4;
        c.beginPath();
        c.moveTo(214, 72);
        c.quadraticCurveTo(238, 68, 260, 68);
        c.stroke();
        c.strokeStyle = rgba(pal.stripe ?? PAL.ink, 0.85);
        c.lineWidth = 6;
        c.lineCap = 'round';
        for (let i = 0; i < 3; i += 1) {
          c.beginPath();
          c.moveTo(216 + i * 13, 66 + i * 2);
          c.quadraticCurveTo(222 + i * 13, 78 + i * 2, 230 + i * 13, 84 + i * 2);
          c.stroke();
        }
      },
    });
    raptorHead(ctx, 247, 76, 0.1, 0.84, 0.08, pal, frame);
    raptorArm(ctx, [228, 110], [248, 122], [262, 114], pal, false);
    drawDinoLeg(ctx, {
      hip: [168, 122], knee: [194, 140], ankle: [176, 160], ball: [190, 178], pal,
      thighR: 24, shinR: 13, footR: 9.4, toeLen: 30, toeSpread: 8, toeDir: 0.08, lw: 6.6,
      sickle: { base: [184, 170], tip: [208, 154], width: 6 },
    });
    rainSplash(ctx, 180, 190, 12, 6, PAL.fog);
  } else if (frame === 'move') {
    // sprinting low, tail straight, both feet off the ground
    speedLines(ctx, 120, 104, 70, 6, Math.PI, 3, PAL.fog, 0.52, 44);
    speedLines(ctx, 84, 74, 44, 4, Math.PI - 0.08, 7, PAL.fog, 0.42, 32);
    drawTail(ctx, [[102, 112], [64, 104], [32, 90], [16, 72], [12, 52]], [23, 18, 12, 7, 3], pal, {
      stripe: pal.stripe,
      stripeCount: 6,
      stripeWidth: 7,
      lw: 6.2,
    });
    raptorArm(ctx, [218, 110], [240, 118], [254, 108], pal, true);
    drawDinoLeg(ctx, {
      hip: [180, 118], knee: [222, 132], ankle: [250, 150], ball: [270, 170], pal,
      thighR: 22, shinR: 12, footR: 8.6, toeLen: 28, toeSpread: 7, toeDir: 0.28, far: true, lw: 6.2,
      sickle: { base: [264, 162], tip: [286, 148], width: 5.4 },
    });
    raptorBody(ctx, 166, 100, 0.1, pal);
    shape(ctx, (c) => traceTube(c, [[218, 86], [244, 78], [268, 76]], [24, 20, 16], 8), {
      fill: pal.base,
      ink: PAL.ink,
      lw: 6.4,
      drop: { dx: 2.2, dy: 3.6, color: rgba(PAL.ink, 0.42) },
      inside: (c) => {
        c.fillStyle = rgba(pal.dark, 0.9);
        c.beginPath();
        c.moveTo(204, 68);
        c.quadraticCurveTo(230, 60, 258, 58);
        c.quadraticCurveTo(272, 60, 278, 68);
        c.quadraticCurveTo(246, 74, 218, 94);
        c.closePath();
        c.fill();
        c.strokeStyle = rgba(pal.belly, 0.92);
        c.lineWidth = 6;
        c.lineCap = 'round';
        c.beginPath();
        c.moveTo(212, 102);
        c.quadraticCurveTo(240, 94, 266, 88);
        c.stroke();
        c.strokeStyle = rgba(pal.light, 0.95);
        c.lineWidth = 4;
        c.beginPath();
        c.moveTo(218, 72);
        c.quadraticCurveTo(244, 66, 266, 66);
        c.stroke();
        c.strokeStyle = rgba(pal.stripe ?? PAL.ink, 0.85);
        c.lineWidth = 6;
        c.lineCap = 'round';
        for (let i = 0; i < 3; i += 1) {
          c.beginPath();
          c.moveTo(218 + i * 13, 64 + i * 2);
          c.quadraticCurveTo(224 + i * 13, 76 + i * 2, 232 + i * 13, 82 + i * 2);
          c.stroke();
        }
      },
    });
    raptorHead(ctx, 253, 74, 0.1, 0.84, 0.28, pal, frame);
    raptorArm(ctx, [224, 112], [246, 122], [260, 112], pal, false);
    drawDinoLeg(ctx, {
      hip: [158, 120], knee: [126, 140], ankle: [104, 160], ball: [88, 176], pal,
      thighR: 24, shinR: 13, footR: 9.4, toeLen: 30, toeSpread: 8, toeDir: 2.6, lw: 6.6,
      sickle: { base: [84, 170], tip: [62, 154], width: 6 },
    });
    rainSplash(ctx, 92, 190, 16, 8, PAL.fog);
    rainSplash(ctx, 270, 190, 14, 11, PAL.fog);
  } else {
    // attack — pouncing slash: jaws wide, claws raking, tail whipping
    speedLines(ctx, 118, 100, 78, 7, Math.PI, 6, PAL.fog, 0.55, 48);
    speedLines(ctx, 78, 68, 46, 4, Math.PI - 0.1, 10, PAL.fog, 0.42, 32);
    drawTail(ctx, [[102, 114], [66, 110], [36, 96], [20, 76], [14, 56]], [23, 18, 12, 7, 3], pal, {
      stripe: pal.stripe,
      stripeCount: 6,
      stripeWidth: 7,
      lw: 6.2,
    });
    raptorArm(ctx, [220, 112], [242, 120], [256, 110], pal, true);
    drawDinoLeg(ctx, {
      hip: [144, 124], knee: [112, 142], ankle: [86, 156], ball: [70, 172], pal,
      thighR: 22, shinR: 12, footR: 8.6, toeLen: 28, toeSpread: 7, toeDir: 2.62, far: true, lw: 6.2,
      sickle: { base: [66, 166], tip: [44, 150], width: 5.4 },
    });
    raptorBody(ctx, 160, 102, 0.13, pal);
    shape(ctx, (c) => traceTube(c, [[214, 90], [240, 86], [262, 86]], [24, 20, 16], 8), {
      fill: pal.base,
      ink: PAL.ink,
      lw: 6.4,
      drop: { dx: 2.2, dy: 3.6, color: rgba(PAL.ink, 0.42) },
      inside: (c) => {
        c.fillStyle = rgba(pal.dark, 0.9);
        c.beginPath();
        c.moveTo(198, 72);
        c.quadraticCurveTo(224, 66, 250, 66);
        c.quadraticCurveTo(264, 68, 272, 76);
        c.quadraticCurveTo(240, 82, 214, 100);
        c.closePath();
        c.fill();
        c.strokeStyle = rgba(pal.belly, 0.92);
        c.lineWidth = 6;
        c.lineCap = 'round';
        c.beginPath();
        c.moveTo(208, 106);
        c.quadraticCurveTo(236, 100, 264, 96);
        c.stroke();
        c.strokeStyle = rgba(pal.light, 0.95);
        c.lineWidth = 4;
        c.beginPath();
        c.moveTo(214, 78);
        c.quadraticCurveTo(240, 72, 262, 74);
        c.stroke();
        c.strokeStyle = rgba(pal.stripe ?? PAL.ink, 0.85);
        c.lineWidth = 6;
        c.lineCap = 'round';
        for (let i = 0; i < 3; i += 1) {
          c.beginPath();
          c.moveTo(212 + i * 13, 70 + i * 2);
          c.quadraticCurveTo(218 + i * 13, 82 + i * 2, 226 + i * 13, 88 + i * 2);
          c.stroke();
        }
      },
    });
    raptorHead(ctx, 249, 84, 0.22, 0.84, 0.52, pal, frame);
    // raking claw arm in front
    raptorArm(ctx, [228, 112], [258, 122], [280, 108], pal, false);
    // slash arcs + impact
    for (let k = 0; k < 2; k += 1) {
      strokeLine(ctx, [[286 + k * 8, 82 - k * 4], [314 + k * 6, 96 - k * 2], [326, 124 + k * 5]], { color: PAL.ink, lw: 7.4 - k, alpha: 0.9 });
      strokeLine(ctx, [[286 + k * 8, 82 - k * 4], [314 + k * 6, 96 - k * 2], [326, 124 + k * 5]], { color: k === 0 ? PAL.gold : PAL.amberLight, lw: 4.2 - k * 0.6, alpha: 0.95 });
    }
    impactBurst(ctx, 320, 120, 13, 7, 'hit', 8);
    shards(ctx, 314, 122, 4, 22, 9, [PAL.amber, PAL.gold, pal.belly], 0.3, 1.8);
    drawDinoLeg(ctx, {
      hip: [170, 124], knee: [200, 144], ankle: [190, 166], ball: [206, 180], pal,
      thighR: 24, shinR: 13, footR: 9.4, toeLen: 30, toeSpread: 8, toeDir: 0.08, lw: 6.6,
      sickle: { base: [200, 172], tip: [224, 158], width: 6 },
    });
    rainSplash(ctx, 200, 192, 15, 14, PAL.fog);
    stompDust(ctx, 170, 192, 14, 9, '#8a9b90');
  }
}

export function createRaptor(): ActorArt {
  return buildDinoActor(360, 210, 'raptor', (ctx, frame) => drawRaptorFrame(ctx, frame));
}

/* ================================================================== */
/* Placeholder exports filled in below (dilophosaurus, gallimimus,     */
/* brachiosaurus, triceratops) — see second half of file.              */
/* ================================================================== */

export function createDinos(): WorldArt['dinos'] {
  return {
    trex: createTrex(),
    raptor: createRaptor(),
    dilophosaurus: createDilophosaurus(),
    gallimimus: createGallimimus(),
    brachiosaurus: createBrachiosaurus(),
    triceratops: createTriceratops(),
  };
}

// The remaining species are defined in ./dinos-more.ts and re-exported here
// to keep this file readable.
import {
  createDilophosaurus,
  createGallimimus,
  createBrachiosaurus,
  createTriceratops,
} from './dinos-more';

void sparkle;
void speckle;
void traceRound;
void tracePoly;
void traceLeaf;
void linear;
void radial;
void rng;
void mix;
