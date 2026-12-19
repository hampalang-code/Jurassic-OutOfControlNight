/**
 * Playable characters (Grant / Sattler / Malcolm / Muldoon) and story NPCs
 * (Tim / Lex / guard). All original designs, 3/4 side view facing right.
 *
 * Canvas: 280×360, anchor (0.5, 0.92). Feet rest around y=331; hats stay
 * inside the canvas; attack / hurt FX are drawn in the same sprite.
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
  traceRound,
  tracePoly,
  traceBurst,
  strokeLine,
  halftone,
  linear,
  radial,
  paperFinish,
  canvasSprite,
  hashSeed,
  mix,
  glowSpot,
  sparkle,
  speckle,
  type Pt,
} from './kit';
import {
  drawBaseHuman,
  drawFace,
  drawHand,
  basePose,
  bob,
  pocket,
  button,
  fold,
  seam,
  withHand,
  localPoint,
  rotAbout,
  type HumanCfg,
  type Pose,
  type FrameKind,
  type SkinRamp,
  type ClothRamp,
} from './human-kit';
import {
  motionArc,
  lightning,
  impactBurst,
  muzzleFlash,
  speedLines,
  dustPuff,
  shards,
  smokeTrail,
  whoosh,
  sparkCluster,
} from './effects';

const CW = 280;
const CH = 360;
const CAX = 0.5;
const CAY = 0.92;

/* ================================================================== */
/* GRANT — palaeontologist: wide-brim fedora, khaki field jacket,      */
/* rock hammer, leather satchel, stubble.                              */
/* ================================================================== */

const GRANT_SKIN: SkinRamp = { base: '#cf9a70', light: '#efc49c', shade: '#9a6a49', deep: '#5f3f2c' };
const GRANT_JACKET: ClothRamp = { base: '#b5945c', light: '#dcc08a', shade: '#80673e', deep: '#4b3c25' };
const GRANT_TROUSERS: ClothRamp = { base: '#6b6040', light: '#97895d', shade: '#463e2a', deep: '#2a2518' };
const GRANT_BOOTS = { base: '#5e4128', light: '#946b40', shade: '#3c2a18', sole: '#1d140d' };

function grantTorso(ctx: CanvasRenderingContext2D, _pose: Pose, frame: FrameKind): void {
  const J = GRANT_JACKET;
  // flaring coat tail on the move
  if (frame === 'move' || frame === 'attack') {
    const tail: Pt[] =
      frame === 'move'
        ? [[-30, -4], [-48, 2], [-66, 14], [-72, 28], [-58, 33], [-42, 24], [-30, 12]]
        : [[-30, -2], [-50, 4], [-64, 14], [-66, 26], [-52, 30], [-38, 20], [-28, 8]];
    shape(ctx, (c) => traceSmooth(c, tail, true), {
      fill: J.shade,
      ink: PAL.ink,
      lw: 5,
      drop: { dx: 2, dy: 4, color: rgba(PAL.ink, 0.42) },
      inside: (c) => {
        c.strokeStyle = rgba(J.base, 0.8);
        c.lineWidth = 4;
        c.lineCap = 'round';
        c.beginPath();
        c.moveTo(-38, 4);
        c.quadraticCurveTo(-54, 14, -60, 27);
        c.stroke();
        c.strokeStyle = rgba(J.deep, 0.85);
        c.lineWidth = 2.4;
        c.beginPath();
        c.moveTo(-46, 10);
        c.quadraticCurveTo(-58, 18, -64, 30);
        c.stroke();
      },
    });
  }

  // leather field satchel behind the back hip
  shape(
    ctx,
    (c) => traceSmooth(c, [[-56, -12], [-44, -18], [-30, -14], [-25, 0], [-29, 15], [-42, 21], [-56, 14], [-60, 1]], true),
    {
      fill: '#6b4526',
      ink: PAL.ink,
      lw: 4.8,
      drop: { dx: 2, dy: 4, color: rgba(PAL.ink, 0.45) },
      inside: (c) => {
        c.fillStyle = rgba('#3c2414', 0.75);
        c.beginPath();
        c.ellipse(-48, 10, 12, 8, 0.3, 0, Math.PI * 2);
        c.fill();
        c.fillStyle = rgba('#c98a4e', 0.85);
        c.beginPath();
        c.ellipse(-46, -10, 12, 5, -0.2, 0, Math.PI * 2);
        c.fill();
        c.strokeStyle = rgba(PAL.ink, 0.7);
        c.lineWidth = 2.2;
        c.beginPath();
        c.moveTo(-55, -2);
        c.quadraticCurveTo(-42, 2, -28, -2);
        c.stroke();
      },
    },
  );
  // satchel flap + brass buckle
  shape(
    ctx,
    (c) => traceSmooth(c, [[-57, -10], [-44, -16], [-30, -12], [-27, -4], [-40, 0], [-55, -3]], true),
    { fill: '#8a5a32', ink: PAL.ink, lw: 3.6, drop: { dx: 1, dy: 2, color: rgba(PAL.ink, 0.4) } },
  );
  shape(ctx, (c) => traceRound(c, -47, -6, 11, 10, 2.5), { fill: PAL.brass, ink: PAL.ink, lw: 2.6 });
  ctx.fillStyle = PAL.amberLight;
  ctx.beginPath();
  ctx.arc(-43.5, -2.8, 1.8, 0, Math.PI * 2);
  ctx.fill();

  // jacket body
  const body: Pt[] = [
    [-34, 5], [-38, -20], [-41, -50], [-39, -73], [-34, -86], [-23, -92], [-8, -94],
    [8, -92], [24, -88], [35, -79], [41, -61], [41, -40], [37, -18], [34, 3],
    [29, 13], [10, 16], [-10, 14], [-28, 11],
  ];
  shape(ctx, (c) => traceSmooth(c, body, true), {
    fill: J.base,
    ink: PAL.ink,
    lw: 5.8,
    drop: { dx: 2.5, dy: 4, color: rgba(PAL.ink, 0.42) },
    inside: (c) => {
      // back shade + halftone
      c.fillStyle = rgba(J.shade, 0.85);
      c.beginPath();
      c.moveTo(-42, -50);
      c.quadraticCurveTo(-30, -40, -26, -16);
      c.quadraticCurveTo(-24, 2, -30, 14);
      c.lineTo(-42, 8);
      c.closePath();
      c.fill();
      c.globalAlpha = 0.4;
      c.fillStyle = halftone(c, J.deep, 8, 1.7, 0.35);
      c.fillRect(-44, -94, 32, 110);
      c.globalAlpha = 1;
      // front chest warm light
      c.fillStyle = rgba(J.light, 0.75);
      c.beginPath();
      c.moveTo(22, -86);
      c.quadraticCurveTo(38, -72, 38, -52);
      c.quadraticCurveTo(34, -42, 26, -46);
      c.quadraticCurveTo(20, -64, 22, -86);
      c.closePath();
      c.fill();
      c.fillStyle = rgba(J.light, 0.5);
      c.beginPath();
      c.ellipse(32, -24, 7, 16, 0.12, 0, Math.PI * 2);
      c.fill();
      // lower shade
      c.fillStyle = rgba(J.shade, 0.55);
      c.beginPath();
      c.ellipse(-8, 10, 36, 10, 0, 0, Math.PI * 2);
      c.fill();
      // folds
      c.strokeStyle = rgba(J.deep, 0.9);
      c.lineWidth = 3;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(34, -44);
      c.quadraticCurveTo(28, -32, 30, -20);
      c.stroke();
      c.beginPath();
      c.moveTo(-30, -56);
      c.quadraticCurveTo(-22, -42, -24, -28);
      c.stroke();
      c.beginPath();
      c.moveTo(6, 6);
      c.quadraticCurveTo(10, 10, 12, 14);
      c.stroke();
      c.strokeStyle = rgba(J.light, 0.72);
      c.lineWidth = 3.4;
      c.beginPath();
      c.moveTo(26, -84);
      c.quadraticCurveTo(36, -74, 39, -62);
      c.stroke();
    },
  });

  // inner shirt V
  shape(
    ctx,
    (c) => traceSmooth(c, [[2, -93], [16, -90], [26, -76], [23, -60], [13, -52], [2, -64], [-3, -82]], true),
    {
      fill: '#3f4632',
      ink: PAL.ink,
      lw: 3.8,
      inside: (c) => {
        c.fillStyle = rgba('#272c1d', 0.85);
        c.beginPath();
        c.ellipse(8, -74, 9, 14, 0.1, 0, Math.PI * 2);
        c.fill();
        c.fillStyle = rgba('#6f7852', 0.6);
        c.beginPath();
        c.ellipse(18, -82, 7, 4, 0.5, 0, Math.PI * 2);
        c.fill();
      },
    },
  );
  // shirt collar peeking out
  shape(
    ctx,
    (c) => traceSmooth(c, [[8, -92], [20, -88], [18, -80], [10, -82], [4, -86]], true),
    { fill: '#d9c795', ink: PAL.ink, lw: 3 },
  );

  // jacket collar — back flap and front lapel
  shape(
    ctx,
    (c) => traceSmooth(c, [[-20, -90], [-28, -80], [-22, -68], [-11, -72], [-7, -84]], true),
    { fill: J.shade, ink: PAL.ink, lw: 4, drop: { dx: 1.5, dy: 2.5, color: rgba(PAL.ink, 0.4) } },
  );
  shape(
    ctx,
    (c) => traceSmooth(c, [[10, -93], [25, -86], [31, -73], [24, -61], [14, -68], [6, -82]], true),
    {
      fill: J.light,
      ink: PAL.ink,
      lw: 4.2,
      drop: { dx: 1.5, dy: 2.5, color: rgba(PAL.ink, 0.42) },
      inside: (c) => {
        c.strokeStyle = rgba(J.deep, 0.8);
        c.lineWidth = 2.6;
        c.beginPath();
        c.moveTo(14, -86);
        c.quadraticCurveTo(22, -78, 24, -68);
        c.stroke();
        c.strokeStyle = rgba(PAL.cream, 0.6);
        c.lineWidth = 2;
        c.beginPath();
        c.moveTo(12, -90);
        c.quadraticCurveTo(22, -84, 28, -74);
        c.stroke();
      },
    },
  );

  // chest pockets
  pocket(ctx, 13, -56, 21, 22, J.base, J.shade, J.light, 3.4);
  pocket(ctx, -22, -54, 19, 21, mix(J.base, J.shade, 0.35), J.deep, J.shade, 3.2);

  // front placket + buttons
  seam(ctx, [[19, -63], [23, -40], [26, -14], [27, 12]], rgba(J.deep, 0.95), 2.8);
  for (let i = 0; i < 4; i += 1) button(ctx, 20.5 + i * 1.7, -56 + i * 17, 2.9, PAL.brass, PAL.amberLight);

  // diagonal leather field strap with brass buckle
  shape(
    ctx,
    (c) => traceTube(c, [[-25, -84], [-12, -66], [4, -42], [19, -17], [25, 2]], [6.6, 6.2, 6, 5.8, 5.6], 8),
    {
      fill: '#6b4526',
      ink: PAL.ink,
      lw: 3.4,
      inside: (c) => {
        c.strokeStyle = rgba('#c98a4e', 0.85);
        c.lineWidth = 2.4;
        c.lineCap = 'round';
        c.beginPath();
        c.moveTo(-22, -82);
        c.quadraticCurveTo(-2, -52, 20, -10);
        c.stroke();
        c.strokeStyle = rgba('#3c2414', 0.9);
        c.lineWidth = 2;
        c.beginPath();
        c.moveTo(-27, -82);
        c.quadraticCurveTo(-8, -50, 16, -6);
        c.stroke();
      },
    },
  );
  shape(ctx, (c) => traceRound(c, 2, -50, 12, 13, 2.5), { fill: PAL.brass, ink: PAL.ink, lw: 2.8 });
  ctx.fillStyle = rgba(PAL.amberLight, 0.9);
  ctx.fillRect(4.6, -47.6, 7, 2.4);
  ctx.fillStyle = rgba(PAL.ink, 0.8);
  ctx.fillRect(7.6, -50, 2.2, 13);

  // belt + buckle + small hip pouch
  shape(
    ctx,
    (c) => traceSmooth(c, [[-34, -9], [-8, -5], [20, -5], [35, -8], [36, 3], [20, 6], [-8, 7], [-34, 4]], true),
    { fill: '#4a3520', ink: PAL.ink, lw: 3.8, drop: { dx: 1, dy: 2, color: rgba(PAL.ink, 0.4) } },
  );
  shape(ctx, (c) => traceRound(c, 20, -8, 14, 14, 3), { fill: PAL.brass, ink: PAL.ink, lw: 3 });
  ctx.fillStyle = rgba(PAL.ink, 0.85);
  ctx.beginPath();
  ctx.roundRect(24, -4.6, 6, 7.4, 2);
  ctx.fill();
  ctx.fillStyle = rgba(PAL.amberLight, 0.9);
  ctx.fillRect(21.6, -6.4, 9.4, 2);
  // small pouch at back hip
  shape(
    ctx,
    (c) => traceSmooth(c, [[-40, 0], [-31, -3], [-24, 2], [-24, 14], [-32, 18], [-41, 13]], true),
    {
      fill: '#8a6238',
      ink: PAL.ink,
      lw: 3.4,
      drop: { dx: 1.5, dy: 2.5, color: rgba(PAL.ink, 0.4) },
      inside: (c) => {
        c.strokeStyle = rgba('#4a3520', 0.9);
        c.lineWidth = 2.2;
        c.beginPath();
        c.moveTo(-38, 3);
        c.quadraticCurveTo(-32, 8, -26, 4);
        c.stroke();
      },
    },
  );
  button(ctx, -32, 5, 2.4, PAL.brass, PAL.amberLight);

  // warm rim light along the front edge
  strokeLine(ctx, [[33, -84], [40, -66], [40, -48], [36, -28]], { color: rgba(PAL.amberLight, 0.8), lw: 3.2 });
  // tiny fossil pin on the chest pocket
  shape(ctx, (c) => traceBlob(c, 25, -60, 3.6, 3.2, 4, 0.14, 8), { fill: PAL.amber, ink: PAL.ink, lw: 1.8 });
}

function grantHead(ctx: CanvasRenderingContext2D, _pose: Pose, _frame: FrameKind): void {
  // hair at the back / sideburn under the hat
  shape(
    ctx,
    (c) => traceSmooth(c, [[-28, -24], [-22, -14], [-18, 2], [-12, 8], [-8, 0], [-10, -12], [-18, -24]], true),
    { fill: PAL.hairWarm, ink: PAL.ink, lw: 4.2, inside: (c) => { c.strokeStyle = rgba(PAL.hairGrey, 0.8); c.lineWidth = 2; c.beginPath(); c.moveTo(-22, -16); c.quadraticCurveTo(-16, -4, -14, 4); c.stroke(); } },
  );
  drawFace(ctx, {
    skin: GRANT_SKIN,
    expr: _pose.expr,
    stubble: 0.55,
    older: true,
    brow: '#5a4330',
    hatShadow: 0.55,
  });
  // ---- fedora ----
  const brimPts: Pt[] = [
    [-66, -18], [-58, -28], [-38, -34], [-10, -36], [18, -35], [44, -30], [62, -23], [68, -16],
    [63, -9], [52, -11], [42, -17], [32, -23], [18, -26], [-6, -28], [-32, -26], [-52, -21], [-64, -16],
  ];
  shape(ctx, (c) => traceSmooth(c, brimPts, true), {
    fill: '#a98a55',
    ink: PAL.ink,
    lw: 5.6,
    drop: { dx: 2, dy: 4, color: rgba(PAL.ink, 0.45) },
    inside: (c) => {
      // underside of the brim
      c.fillStyle = rgba('#4b3c25', 0.92);
      c.beginPath();
      c.moveTo(-66, -18);
      c.quadraticCurveTo(-36, -24, -6, -27);
      c.quadraticCurveTo(20, -26, 34, -21);
      c.quadraticCurveTo(52, -12, 63, -9);
      c.lineTo(68, -16);
      c.quadraticCurveTo(50, -21, 30, -27);
      c.quadraticCurveTo(0, -33, -38, -32);
      c.quadraticCurveTo(-56, -27, -66, -18);
      c.closePath();
      c.fill();
      // top sheen
      c.strokeStyle = rgba('#ecd39c', 0.95);
      c.lineWidth = 3.8;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(-54, -28);
      c.quadraticCurveTo(-12, -36, 38, -32);
      c.stroke();
      // halftone texture on the back of the brim
      c.globalAlpha = 0.3;
      c.fillStyle = halftone(c, PAL.ink, 8, 1.6, 0.4);
      c.fillRect(-70, -38, 74, 34);
    },
  });
  // crown
  const crownPts: Pt[] = [
    [-35, -27], [-37, -43], [-33, -53], [-24, -60], [-14, -61], [-7, -54], [1, -57], [12, -58],
    [22, -53], [28, -43], [29, -28], [14, -25], [-8, -24], [-24, -25],
  ];
  shape(ctx, (c) => traceSmooth(c, crownPts, true), {
    fill: '#b5945c',
    ink: PAL.ink,
    lw: 5.6,
    drop: { dx: 2, dy: 4, color: rgba(PAL.ink, 0.45) },
    inside: (c) => {
      c.fillStyle = rgba('#7d653d', 0.9);
      c.beginPath();
      c.moveTo(-37, -30);
      c.quadraticCurveTo(-40, -48, -27, -59);
      c.lineTo(-14, -62);
      c.quadraticCurveTo(-26, -48, -24, -26);
      c.closePath();
      c.fill();
      c.strokeStyle = rgba('#ecd39c', 0.95);
      c.lineWidth = 3.8;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(-18, -56);
      c.quadraticCurveTo(-6, -52, 6, -53);
      c.stroke();
      c.beginPath();
      c.moveTo(14, -54);
      c.quadraticCurveTo(24, -48, 26, -38);
      c.stroke();
      // centre dent
      c.strokeStyle = rgba('#4b3c25', 0.95);
      c.lineWidth = 3.2;
      c.beginPath();
      c.moveTo(-3, -56);
      c.quadraticCurveTo(2, -46, 5, -36);
      c.stroke();
      c.strokeStyle = rgba('#e6cd96', 0.8);
      c.lineWidth = 2.2;
      c.beginPath();
      c.moveTo(4, -56);
      c.quadraticCurveTo(9, -46, 11, -38);
      c.stroke();
      // hat band
      c.fillStyle = '#4a3a24';
      c.beginPath();
      c.moveTo(-37, -39);
      c.quadraticCurveTo(-6, -34, 29, -38);
      c.lineTo(29, -28);
      c.quadraticCurveTo(-6, -23, -37, -28);
      c.closePath();
      c.fill();
      c.strokeStyle = rgba(PAL.ink, 0.95);
      c.lineWidth = 3;
      c.stroke();
      c.strokeStyle = rgba('#d7b25c', 0.8);
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(-33, -34.4);
      c.quadraticCurveTo(-6, -29.6, 26, -33.4);
      c.stroke();
    },
  });
  // fossil pin on the band
  shape(ctx, (c) => traceBlob(c, 20, -35, 5.2, 5.2, 6, 0.08, 8), { fill: PAL.amber, ink: PAL.ink, lw: 2.2 });
  ctx.fillStyle = PAL.amberLight;
  ctx.beginPath();
  ctx.arc(18.8, -36.4, 1.7, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = rgba(PAL.ink, 0.8);
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(20, -35, 2.6, 0.2, 4.2);
  ctx.stroke();
  // brim amber rim
  strokeLine(ctx, [[42, -32], [60, -25], [67, -17]], { color: rgba(PAL.amberLight, 0.9), lw: 3.2 });
}

function drawGrantWeapon(
  ctx: CanvasRenderingContext2D,
  hand: Pt,
  rot: number,
  _pose: Pose,
  frame: FrameKind,
): void {
  withHand(ctx, hand, rot, (c) => {
    // handle
    shape(c, (p) => traceTube(p, [[-14, 4], [8, 2], [38, -1]], [5.2, 4.8, 4.2], 7), {
      fill: '#8a5a35',
      ink: PAL.ink,
      lw: 4.2,
      inside: (p) => {
        p.strokeStyle = rgba('#d09a5c', 0.9);
        p.lineWidth = 2.2;
        p.lineCap = 'round';
        p.beginPath();
        p.moveTo(-8, 1.4);
        p.quadraticCurveTo(14, -0.4, 36, -3.4);
        p.stroke();
        p.strokeStyle = rgba('#3a2414', 0.8);
        p.lineWidth = 1.8;
        p.beginPath();
        p.moveTo(-10, 6);
        p.quadraticCurveTo(14, 4, 37, 1);
        p.stroke();
      },
    });
    // leather grip wrap
    shape(c, (p) => traceTube(p, [[-11, 3.8], [8, 2.4]], [5.8, 5.4], 5), {
      fill: '#3c2a18',
      ink: PAL.ink,
      lw: 3.8,
      inside: (p) => {
        p.strokeStyle = rgba('#b9853b', 0.85);
        p.lineWidth = 2;
        p.lineCap = 'round';
        for (let i = 0; i < 4; i += 1) {
          p.beginPath();
          p.moveTo(-8 + i * 4.4, -1.4);
          p.lineTo(-4.4 + i * 4.4, 6);
          p.stroke();
        }
      },
    });
    // steel head collar
    shape(c, (p) => traceRound(p, 35, -10, 15, 18, 4.5), {
      fill: '#6f7d79',
      ink: PAL.ink,
      lw: 4.6,
      inside: (p) => {
        p.fillStyle = '#b6c2bd';
        p.globalAlpha = 0.9;
        p.beginPath();
        p.ellipse(40, -6, 5, 3.4, -0.3, 0, Math.PI * 2);
        p.fill();
        p.fillStyle = '#3c4b48';
        p.globalAlpha = 0.8;
        p.beginPath();
        p.ellipse(44, 5, 4, 4, 0.2, 0, Math.PI * 2);
        p.fill();
      },
    });
    // pick — curved spike sweeping up
    shape(
      c,
      (p) => traceSmooth(p, [[37, -9], [39, -21], [34, -31], [24, -37], [27, -28], [31, -19], [31, -10]], true),
      {
        fill: '#aeb9b4',
        ink: PAL.ink,
        lw: 4.2,
        inside: (p) => {
          p.strokeStyle = '#fff9e9';
          p.lineWidth = 2.2;
          p.lineCap = 'round';
          p.beginPath();
          p.moveTo(38, -12);
          p.quadraticCurveTo(38, -24, 29, -33);
          p.stroke();
          p.strokeStyle = rgba('#4b5c59', 0.9);
          p.lineWidth = 2;
          p.beginPath();
          p.moveTo(34, -12);
          p.quadraticCurveTo(35, -22, 27, -31);
          p.stroke();
        },
      },
    );
    // flat hammer poll
    shape(c, (p) => traceSmooth(p, [[43, -6], [51, -3], [55, 7], [53, 17], [45, 19], [40, 10], [39, 0]], true), {
      fill: '#8f9c97',
      ink: PAL.ink,
      lw: 4.4,
      inside: (p) => {
        p.fillStyle = '#e8efe9';
        p.globalAlpha = 0.85;
        p.beginPath();
        p.ellipse(45, 3, 3.2, 8, 0.15, 0, Math.PI * 2);
        p.fill();
        p.fillStyle = rgba('#3c4b48', 0.9);
        p.beginPath();
        p.ellipse(51.5, 10, 2.6, 6.4, 0.16, 0, Math.PI * 2);
        p.fill();
      },
    });
    // amber wrap near the head
    shape(c, (p) => traceTube(p, [[29, 0], [36, -0.6]], [5.2, 5], 4), { fill: '#f2b33d', ink: PAL.ink, lw: 3.2 });

    if (frame === 'attack') {
      // strike flash + impact star at the hammer face
      impactBurst(c, 46, 8, 14, 5, 'hit', 9);
      sparkle(c, 38, -8, 6, PAL.white, 0.95);
      sparkle(c, 54, 21, 5, PAL.gold, 0.9);
      // crackling chips
      shards(c, 50, 15, 4, 20, 9, [PAL.amber, PAL.gold, PAL.ember], 0.7, 1.8);
    }
  });
}

const GRANT_IDLE: Pose = basePose({
  hip: [140, 204],
  lean: 0.02,
  headOff: [1, 0],
  headRot: 0.0,
  backElbow: [103, 168],
  backHand: [116, 204],
  frontElbow: [183, 166],
  frontHand: [192, 198],
  backKnee: [122, 262],
  backAnkle: [120, 316],
  frontKnee: [161, 259],
  frontAnkle: [167, 316],
  expr: 'focus',
  weaponRot: 0.86,
});

const GRANT_MOVE: Pose = {
  hip: [138, 208],
  lean: 0.24,
  headOff: [0, -2],
  headRot: -0.07,
  backElbow: [104, 152],
  backHand: [88, 178],
  frontElbow: [197, 158],
  frontHand: [218, 170],
  backKnee: [112, 256],
  backAnkle: [88, 292],
  frontKnee: [188, 258],
  frontAnkle: [208, 304],
  backFootRot: 0.92,
  frontFootRot: 0.16,
  expr: 'determined',
  weaponRot: -1.0,
};

const GRANT_ATTACK: Pose = {
  hip: [138, 212],
  lean: 0.3,
  headOff: [0, -4],
  headRot: -0.12,
  backElbow: [106, 154],
  backHand: [82, 170],
  frontElbow: [200, 170],
  frontHand: [219, 201],
  backKnee: [104, 268],
  backAnkle: [76, 300],
  frontKnee: [182, 264],
  frontAnkle: [202, 317],
  backFootRot: 0.82,
  frontFootRot: 0.04,
  expr: 'grit',
  weaponRot: 0.56,
};

const GRANT_HURT: Pose = {
  hip: [134, 210],
  lean: -0.16,
  headOff: [-6, 2],
  headRot: -0.16,
  backElbow: [100, 168],
  backHand: [82, 188],
  frontElbow: [190, 160],
  frontHand: [212, 196],
  backKnee: [114, 264],
  backAnkle: [100, 316],
  frontKnee: [174, 262],
  frontAnkle: [192, 306],
  backFootRot: 0.06,
  frontFootRot: 0.26,
  expr: 'hurt',
  weaponRot: 0.62,
};

const grantCfg: HumanCfg = {
  lw: 5.8,
  sleeve: { ...GRANT_JACKET, cuff: '#80673e' },
  trousers: GRANT_TROUSERS,
  boots: GRANT_BOOTS,
  skin: GRANT_SKIN,
  torso: grantTorso,
  head: grantHead,
  weapon: drawGrantWeapon,
};

function drawGrantFrame(ctx: CanvasRenderingContext2D, frame: FrameKind): void {
  const pose = frame === 'idle' ? GRANT_IDLE : frame === 'move' ? GRANT_MOVE : frame === 'attack' ? GRANT_ATTACK : GRANT_HURT;
  if (frame === 'move') {
    speedLines(ctx, 100, 190, 60, 5, Math.PI, 4, PAL.fog, 0.5, 38);
    dustPuff(ctx, 92, 304, 16, 4);
  }
  if (frame === 'attack') {
    // big swing trail behind the figure
    motionArc(ctx, 166, 158, 96, -1.18, 0.56, 25, PAL.amber, { alpha: 0.82, ink: PAL.ink });
    motionArc(ctx, 166, 158, 96, -0.86, 0.32, 10, PAL.gold, { alpha: 0.9, ink: undefined });
    speedLines(ctx, 84, 180, 54, 4, Math.PI, 7, PAL.fog, 0.45, 34);
    dustPuff(ctx, 78, 312, 18, 8);
    dustPuff(ctx, 202, 324, 14, 10);
  }
  drawBaseHuman(ctx, grantCfg, pose, frame);
  if (frame === 'hurt') {
    impactBurst(ctx, 184, 150, 19, 6, 'hurt', 9);
    shards(ctx, 180, 152, 6, 38, 12, [PAL.alarm, PAL.ember, PAL.gold], 2.7, 2.4);
    speedLines(ctx, 262, 170, 44, 4, Math.PI, 11, PAL.alarmLight, 0.65, 32);
  }
}

/* ================================================================== */
/* SATTLER — palaeobotanist: blonde ponytail, rolled-sleeve khaki      */
/* shirt, olive trousers, stun baton, field medical pouch.             */
/* ================================================================== */

const SAT_SKIN: SkinRamp = { base: '#e2b088', light: '#f8d2ac', shade: '#b27c58', deep: '#704a34' };
const SAT_SHIRT: ClothRamp = { base: '#c9aa6e', light: '#ecd59e', shade: '#96794a', deep: '#5c4a2b' };
const SAT_TROUSERS: ClothRamp = { base: '#566247', light: '#7d8a64', shade: '#37432f', deep: '#1f271a' };
const SAT_BOOTS = { base: '#6b4a2d', light: '#9e7549', shade: '#44301c', sole: '#1e150d' };
const SAT_HAIR = { base: '#e0b55f', light: '#f8dd96', shade: '#a8792f', deep: '#6f4c1e' };

function sattlerTorso(ctx: CanvasRenderingContext2D, _pose: Pose, frame: FrameKind): void {
  const S = SAT_SHIRT;
  // flaring shirt hem / hip satchel on the move
  if (frame === 'move' || frame === 'attack') {
    const tail: Pt[] =
      frame === 'move'
        ? [[-26, -2], [-42, 4], [-54, 14], [-56, 24], [-44, 26], [-32, 18], [-24, 8]]
        : [[-26, 0], [-40, 4], [-50, 12], [-52, 22], [-40, 24], [-30, 16], [-22, 6]];
    shape(ctx, (c) => traceSmooth(c, tail, true), {
      fill: '#8f7a4c',
      ink: PAL.ink,
      lw: 4.6,
      drop: { dx: 2, dy: 3, color: rgba(PAL.ink, 0.4) },
      inside: (c) => {
        c.strokeStyle = rgba(S.light, 0.8);
        c.lineWidth = 3.2;
        c.lineCap = 'round';
        c.beginPath();
        c.moveTo(-32, 4);
        c.quadraticCurveTo(-44, 12, -48, 22);
        c.stroke();
      },
    });
  }
  // canvas field satchel at the back hip
  shape(
    ctx,
    (c) => traceSmooth(c, [[-48, -8], [-38, -13], [-27, -9], [-23, 3], [-27, 15], [-38, 19], [-49, 12], [-52, 2]], true),
    {
      fill: '#7a6340',
      ink: PAL.ink,
      lw: 4.4,
      drop: { dx: 2, dy: 3.5, color: rgba(PAL.ink, 0.42) },
      inside: (c) => {
        c.fillStyle = rgba('#4c3d27', 0.75);
        c.beginPath();
        c.ellipse(-42, 9, 10, 7, 0.3, 0, Math.PI * 2);
        c.fill();
        c.fillStyle = rgba('#c9aa6e', 0.85);
        c.beginPath();
        c.ellipse(-39, -7, 10, 4, -0.2, 0, Math.PI * 2);
        c.fill();
      },
    },
  );
  shape(
    ctx,
    (c) => traceSmooth(c, [[-49, -7], [-38, -12], [-27, -8], [-26, -1], [-38, 3], [-48, 0]], true),
    { fill: '#a08150', ink: PAL.ink, lw: 3.2 },
  );
  shape(ctx, (c) => traceRound(c, -42, -4, 10, 9, 2.2), { fill: PAL.brass, ink: PAL.ink, lw: 2.4 });

  // shirt body
  const body: Pt[] = [
    [-27, 4], [-30, -18], [-33, -42], [-32, -64], [-28, -78], [-17, -87], [-4, -90],
    [10, -89], [24, -85], [32, -74], [36, -58], [35, -40], [30, -20], [26, -2],
    [23, 9], [6, 11], [-12, 9], [-23, 7],
  ];
  shape(ctx, (c) => traceSmooth(c, body, true), {
    fill: S.base,
    ink: PAL.ink,
    lw: 5.4,
    drop: { dx: 2.5, dy: 4, color: rgba(PAL.ink, 0.42) },
    inside: (c) => {
      // back shade + halftone
      c.fillStyle = rgba(S.shade, 0.88);
      c.beginPath();
      c.moveTo(-34, -52);
      c.quadraticCurveTo(-24, -42, -22, -18);
      c.quadraticCurveTo(-22, 0, -26, 10);
      c.lineTo(-34, 6);
      c.closePath();
      c.fill();
      c.globalAlpha = 0.38;
      c.fillStyle = halftone(c, S.deep, 8, 1.6, 0.35);
      c.fillRect(-36, -90, 28, 102);
      c.globalAlpha = 1;
      // chest warm light
      c.fillStyle = rgba(S.light, 0.85);
      c.beginPath();
      c.moveTo(22, -82);
      c.quadraticCurveTo(34, -68, 35, -52);
      c.quadraticCurveTo(33, -42, 26, -44);
      c.quadraticCurveTo(21, -60, 22, -82);
      c.closePath();
      c.fill();
      c.fillStyle = rgba(S.light, 0.6);
      c.beginPath();
      c.ellipse(29, -26, 6, 14, 0.12, 0, Math.PI * 2);
      c.fill();
      // under-bust shade
      c.fillStyle = rgba(S.shade, 0.6);
      c.beginPath();
      c.ellipse(22, -38, 11, 7, 0.25, 0, Math.PI * 2);
      c.fill();
      // waist tuck folds
      c.strokeStyle = rgba(S.deep, 0.9);
      c.lineWidth = 2.8;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(10, -18);
      c.quadraticCurveTo(12, -8, 10, 2);
      c.stroke();
      c.beginPath();
      c.moveTo(2, -16);
      c.quadraticCurveTo(3, -8, 0, 2);
      c.stroke();
      c.beginPath();
      c.moveTo(30, -44);
      c.quadraticCurveTo(26, -34, 28, -24);
      c.stroke();
      c.strokeStyle = rgba(S.light, 0.75);
      c.lineWidth = 3;
      c.beginPath();
      c.moveTo(24, -80);
      c.quadraticCurveTo(33, -70, 34, -58);
      c.stroke();
    },
  });

  // throat + open collar
  shape(
    ctx,
    (c) => traceSmooth(c, [[6, -91], [17, -88], [21, -78], [13, -68], [5, -76], [2, -86]], true),
    { fill: SAT_SKIN.shade, ink: PAL.ink, lw: 3.2, inside: (c) => { c.fillStyle = rgba(SAT_SKIN.base, 0.9); c.beginPath(); c.ellipse(13, -82, 7, 6, 0.2, 0, Math.PI * 2); c.fill(); } },
  );
  // collar flaps
  shape(
    ctx,
    (c) => traceSmooth(c, [[-6, -90], [-17, -86], [-19, -76], [-10, -70], [-3, -79]], true),
    { fill: S.shade, ink: PAL.ink, lw: 3.6, drop: { dx: 1.2, dy: 2, color: rgba(PAL.ink, 0.38) } },
  );
  shape(
    ctx,
    (c) => traceSmooth(c, [[10, -91], [23, -86], [29, -76], [22, -68], [12, -72], [7, -82]], true),
    {
      fill: S.light,
      ink: PAL.ink,
      lw: 3.8,
      drop: { dx: 1.4, dy: 2.2, color: rgba(PAL.ink, 0.4) },
      inside: (c) => {
        c.strokeStyle = rgba(S.deep, 0.8);
        c.lineWidth = 2.2;
        c.beginPath();
        c.moveTo(14, -85);
        c.quadraticCurveTo(21, -79, 24, -72);
        c.stroke();
      },
    },
  );
  // necklace cord + amber tooth pendant
  strokeLine(ctx, [[3, -84], [9, -72], [14, -66]], { color: '#4a3520', lw: 2.4 });
  shape(ctx, (c) => traceSmooth(c, [[14, -67], [18, -64], [17, -57], [13, -55], [11, -61]], true), {
    fill: PAL.amber,
    ink: PAL.ink,
    lw: 2.2,
    inside: (c) => { c.fillStyle = PAL.amberLight; c.beginPath(); c.ellipse(14.6, -63, 1.8, 3.2, 0.2, 0, Math.PI * 2); c.fill(); },
  });

  // front placket + buttons
  seam(ctx, [[17, -68], [21, -44], [24, -22], [25, -4]], rgba(S.deep, 0.95), 2.6);
  for (let i = 0; i < 5; i += 1) button(ctx, 18.6 + i * 1.4, -60 + i * 13.4, 2.6, '#e8d9b8', PAL.white);

  // breast pocket with pen
  pocket(ctx, 13, -57, 20, 21, S.base, S.shade, S.light, 3.2);
  shape(ctx, (c) => traceRound(c, 25, -72, 4, 15, 2), { fill: '#3e5a44', ink: PAL.ink, lw: 2.2 });
  ctx.fillStyle = PAL.amber;
  ctx.fillRect(25.6, -72, 2.8, 4);
  ctx.fillStyle = PAL.steelLight;
  ctx.fillRect(26.4, -68, 1.2, 9);

  // belt with brass buckle
  shape(
    ctx,
    (c) => traceSmooth(c, [[-27, -8], [-6, -4], [18, -4], [27, -7], [28, 3], [18, 6], [-6, 7], [-27, 4]], true),
    { fill: '#4a3320', ink: PAL.ink, lw: 3.6, drop: { dx: 1, dy: 2, color: rgba(PAL.ink, 0.4) } },
  );
  shape(ctx, (c) => traceRound(c, 15, -7, 13, 13, 3), { fill: PAL.brass, ink: PAL.ink, lw: 2.8 });
  ctx.fillStyle = rgba(PAL.ink, 0.85);
  ctx.beginPath();
  ctx.roundRect(18.6, -3.8, 5.6, 6.8, 2);
  ctx.fill();
  ctx.fillStyle = rgba(PAL.amberLight, 0.9);
  ctx.fillRect(16.6, -5.6, 8.4, 1.8);

  // medical pouch on the belt
  shape(
    ctx,
    (c) => traceSmooth(c, [[-34, -2], [-25, -5], [-19, 0], [-19, 13], [-26, 17], [-34, 12]], true),
    {
      fill: '#d9c9a4',
      ink: PAL.ink,
      lw: 3.4,
      drop: { dx: 1.5, dy: 2.5, color: rgba(PAL.ink, 0.4) },
      inside: (c) => {
        c.fillStyle = rgba('#a89268', 0.8);
        c.beginPath();
        c.ellipse(-31, 9, 5, 5, 0.2, 0, Math.PI * 2);
        c.fill();
        // red cross
        c.fillStyle = PAL.alarm;
        c.fillRect(-28.6, 2.4, 3.6, 9.6);
        c.fillRect(-31.6, 5.4, 9.6, 3.6);
      },
    },
  );
  // strap loop over the pouch
  shape(
    ctx,
    (c) => traceSmooth(c, [[-35, -2], [-25, -5], [-18, 0], [-19, 4], [-26, 2], [-34, 3]], true),
    { fill: '#8a6a3c', ink: PAL.ink, lw: 2.8 },
  );

  // warm rim light
  strokeLine(ctx, [[27, -82], [34, -68], [35, -52], [32, -36]], { color: rgba(PAL.amberLight, 0.85), lw: 3 });
}

function sattlerHair(ctx: CanvasRenderingContext2D, frame: FrameKind): void {
  const H = SAT_HAIR;
  // ponytail — swings with motion
  const sw =
    frame === 'move'
      ? { dx: -13, dy: -7, curl: -7 }
      : frame === 'attack'
        ? { dx: -9, dy: -5, curl: -4 }
        : frame === 'hurt'
          ? { dx: 9, dy: -9, curl: 9 }
          : { dx: 0, dy: 0, curl: 0 };
  const tail: Pt[] = [
    [-22, -22],
    [-36 + sw.dx * 0.4, -26 + sw.dy * 0.4],
    [-51 + sw.dx * 0.8, -20 + sw.dy * 0.8],
    [-62 + sw.dx, -4 + sw.dy + sw.curl * 0.3],
    [-66 + sw.dx, 18 + sw.dy + sw.curl],
    [-62 + sw.dx * 0.9, 38 + sw.dy + sw.curl * 1.25],
    [-53 + sw.dx * 0.75, 52 + sw.dy + sw.curl * 1.5],
  ];
  const radii = [9.5, 12.5, 12.5, 11.5, 9.5, 6.4, 2.8];
  shape(ctx, (c) => traceTube(c, tail, radii, 9), {
    fill: H.base,
    ink: PAL.ink,
    lw: 5,
    drop: { dx: 2, dy: 4, color: rgba(PAL.ink, 0.42) },
    inside: (c) => {
      // underside shade
      c.save();
      c.globalAlpha = 0.78;
      c.strokeStyle = H.shade;
      c.lineWidth = 6.4;
      c.lineCap = 'round';
      const sh = tail.map((p, i) => [p[0] - radii[i] * 0.5, p[1] + radii[i] * 0.34] as Pt);
      traceSmooth(c, sh, false);
      c.stroke();
      c.restore();
      // golden highlight
      c.save();
      c.globalAlpha = 0.92;
      c.strokeStyle = H.light;
      c.lineWidth = 4.2;
      c.lineCap = 'round';
      const hl = tail.map((p, i) => [p[0] + radii[i] * 0.42, p[1] - radii[i] * 0.38] as Pt);
      traceSmooth(c, hl, false);
      c.stroke();
      c.restore();
      // flowing strands
      c.save();
      c.strokeStyle = rgba(H.deep, 0.85);
      c.lineWidth = 2.4;
      c.lineCap = 'round';
      for (let k = 0; k < 3; k += 1) {
        const a = tail[2 + k];
        const b = tail[3 + k];
        c.beginPath();
        c.moveTo(a[0] - 3, a[1] + 4 + k);
        c.quadraticCurveTo(b[0] - 2, b[1] - 6, b[0] + 4, b[1] - 2);
        c.stroke();
      }
      c.restore();
      // tip split
      c.save();
      c.strokeStyle = rgba(H.deep, 0.9);
      c.lineWidth = 2.2;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(tail[5][0] - 3, tail[5][1] + 2);
      c.quadraticCurveTo(tail[6][0] - 5, tail[6][1] - 5, tail[6][0] - 2, tail[6][1] - 10);
      c.stroke();
      c.restore();
    },
  });
  // small amber hair tie at the base
  ctx.save();
  ctx.translate(-35 + sw.dx * 0.35, -25 + sw.dy * 0.35);
  ctx.rotate(0.72);
  shape(ctx, (c) => traceRound(c, -4.4, -7.2, 8.8, 14.4, 4), {
    fill: PAL.amber,
    ink: PAL.ink,
    lw: 3.2,
    inside: (c) => {
      c.fillStyle = rgba(PAL.amberLight, 0.95);
      c.fillRect(-2.6, -4.6, 5.2, 2.4);
      c.fillStyle = rgba(PAL.amberDeep, 0.85);
      c.fillRect(-2.6, 1.6, 5.2, 2.2);
    },
  });
  ctx.restore();

  // hair cap over the skull
  const cap: Pt[] = [
    [-29, -19], [-28, -31], [-18, -40], [-4, -43], [9, -41], [20, -33], [25, -23],
    [15, -25], [5, -28], [-5, -24], [-9, -13], [-14, -4], [-22, -5], [-28, -11],
  ];
  shape(ctx, (c) => traceSmooth(c, cap, true), {
    fill: H.base,
    ink: PAL.ink,
    lw: 4.8,
    drop: { dx: 1.6, dy: 3, color: rgba(PAL.ink, 0.42) },
    inside: (c) => {
      c.fillStyle = rgba(H.shade, 0.88);
      c.beginPath();
      c.moveTo(-29, -19);
      c.quadraticCurveTo(-27, -34, -12, -40);
      c.lineTo(-2, -41);
      c.quadraticCurveTo(-15, -31, -15, -7);
      c.lineTo(-22, -5);
      c.closePath();
      c.fill();
      c.strokeStyle = rgba(H.light, 0.95);
      c.lineWidth = 4;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(-16, -35);
      c.quadraticCurveTo(0, -40, 14, -34);
      c.stroke();
      c.strokeStyle = rgba(H.deep, 0.8);
      c.lineWidth = 2.2;
      c.beginPath();
      c.moveTo(-24, -14);
      c.quadraticCurveTo(-18, -26, -6, -34);
      c.stroke();
      c.beginPath();
      c.moveTo(-20, -8);
      c.quadraticCurveTo(-14, -22, -2, -32);
      c.stroke();
    },
  });
  // side-swept fringe
  shape(
    ctx,
    (c) => traceSmooth(c, [[0, -34], [13, -36], [25, -29], [30, -18], [25, -12], [16, -17], [7, -24], [-3, -27]], true),
    {
      fill: H.light,
      ink: PAL.ink,
      lw: 4.2,
      drop: { dx: 1.4, dy: 2.6, color: rgba(PAL.ink, 0.42) },
      inside: (c) => {
        c.strokeStyle = rgba(H.shade, 0.9);
        c.lineWidth = 2.4;
        c.lineCap = 'round';
        c.beginPath();
        c.moveTo(8, -30);
        c.quadraticCurveTo(19, -26, 24, -17);
        c.stroke();
        c.strokeStyle = rgba(H.base, 0.95);
        c.lineWidth = 2.2;
        c.beginPath();
        c.moveTo(2, -29);
        c.quadraticCurveTo(12, -27, 18, -20);
        c.stroke();
      },
    },
  );
  // loose strand in front of the ear
  shape(ctx, (c) => traceSmooth(c, [[-16, -14], [-9, -8], [-7, 4], [-11, 12], [-14, 4], [-18, -6]], true), {
    fill: H.base,
    ink: PAL.ink,
    lw: 3.4,
  });
  // small swept strand at the nape
  shape(ctx, (c) => traceSmooth(c, [[-28, -8], [-22, 6], [-16, 14], [-20, 16], [-27, 8], [-31, -4]], true), {
    fill: H.base,
    ink: PAL.ink,
    lw: 3.4,
  });
}

function sattlerHead(ctx: CanvasRenderingContext2D, pose: Pose, frame: FrameKind): void {
  sattlerHair(ctx, frame);
  drawFace(ctx, {
    skin: SAT_SKIN,
    expr: pose.expr,
    female: true,
    brow: '#8a6428',
    lipColor: '#b5543f',
    earring: PAL.amber,
    hatShadow: 0.28,
  });
  // a little fringe strand over the brow after the face so it sits in front
  shape(ctx, (c) => traceSmooth(c, [[20, -30], [27, -23], [29, -13], [24, -10], [21, -19], [15, -26]], true), {
    fill: SAT_HAIR.base,
    ink: PAL.ink,
    lw: 3.4,
  });
  strokeLine(ctx, [[23, -25], [26, -15]], { color: rgba(SAT_HAIR.light, 0.95), lw: 2 });
}

function drawSattlerWeapon(
  ctx: CanvasRenderingContext2D,
  hand: Pt,
  rot: number,
  _pose: Pose,
  frame: FrameKind,
): void {
  withHand(ctx, hand, rot, (c) => {
    // grip with pommel
    shape(c, (p) => traceTube(p, [[-12, 0], [2, 0]], [6, 5.4], 6), {
      fill: '#23262c',
      ink: PAL.ink,
      lw: 4.2,
      inside: (p) => {
        p.strokeStyle = rgba('#68797a', 0.9);
        p.lineWidth = 2;
        p.lineCap = 'round';
        for (let i = 0; i < 3; i += 1) {
          p.beginPath();
          p.moveTo(-8 + i * 4, -4);
          p.lineTo(-8 + i * 4, 4);
          p.stroke();
        }
      },
    });
    shape(c, (p) => traceBlob(p, -13, 0, 5.4, 5.4, 4, 0.08, 8), { fill: PAL.brass, ink: PAL.ink, lw: 3 });
    ctx.fillStyle = PAL.amberLight;
    ctx.beginPath();
    ctx.arc(-14.4, -1.6, 1.7, 0, Math.PI * 2);
    ctx.fill();
    // amber band at the guard
    shape(c, (p) => traceRound(p, 2, -7, 6, 14, 2.6), { fill: PAL.amber, ink: PAL.ink, lw: 3.2 });
    // steel shaft
    shape(c, (p) => traceTube(p, [[7, 0], [26, 0], [42, 0]], [5.4, 4.8, 4.2], 7), {
      fill: '#5c6f6c',
      ink: PAL.ink,
      lw: 4.2,
      inside: (p) => {
        p.strokeStyle = rgba('#d4ded8', 0.95);
        p.lineWidth = 2.6;
        p.lineCap = 'round';
        p.beginPath();
        p.moveTo(9, -2.4);
        p.lineTo(39, -2.4);
        p.stroke();
        p.strokeStyle = rgba('#2c3a38', 0.9);
        p.lineWidth = 2.2;
        p.beginPath();
        p.moveTo(9, 2.6);
        p.lineTo(39, 2.6);
        p.stroke();
      },
    });
    // copper coils / amber bands
    for (const cx of [16, 24, 32]) {
      shape(c, (p) => traceRound(p, cx - 3, -6.6, 6, 13.2, 2.6), {
        fill: '#f2b33d',
        ink: PAL.ink,
        lw: 2.6,
        inside: (p) => { p.fillStyle = rgba(PAL.white, 0.8); p.fillRect(1.6, 2, 2.6, 6); },
      });
    }
    // prongs
    shape(c, (p) => traceTube(p, [[41, -3], [49, -6]], [3.4, 2.4], 5), { fill: '#b8c4bf', ink: PAL.ink, lw: 3.4 });
    shape(c, (p) => traceTube(p, [[41, 3], [49, 6]], [3.4, 2.4], 5), { fill: '#b8c4bf', ink: PAL.ink, lw: 3.4 });
    shape(c, (p) => traceBlob(p, 50, -6.4, 3.4, 3.4, 2, 0.08, 8), { fill: PAL.gold, ink: PAL.ink, lw: 2.4 });
    shape(c, (p) => traceBlob(p, 50, 6.4, 3.4, 3.4, 3, 0.08, 8), { fill: PAL.gold, ink: PAL.ink, lw: 2.4 });
    ctx.fillStyle = PAL.white;
    ctx.beginPath();
    ctx.arc(49.2, -7.2, 1.3, 0, Math.PI * 2);
    ctx.fill();

    if (frame === 'attack') {
      // arcs and target burst just ahead of the prongs
      lightning(c, 50, -6, 64, -13, 4, PAL.gold, PAL.white, 4.2);
      lightning(c, 50, 6, 65, 11, 7, PAL.tealWet, PAL.white, 4);
      lightning(c, 48, 0, 58, 0, 11, PAL.gold, PAL.white, 3.6);
      impactBurst(c, 57, 0, 13, 9, 'electric', 9);
      sparkCluster(c, 52, 0, 13, 6, PAL.gold);
      sparkle(c, 44, -11, 5.4, PAL.white, 0.95);
    }
  });
}

const SAT_IDLE: Pose = basePose({
  hip: [142, 205],
  lean: 0.02,
  headOff: [1, 0],
  headRot: 0.02,
  backElbow: [104, 162],
  backHand: [121, 199],
  frontElbow: [182, 166],
  frontHand: [194, 190],
  backKnee: [124, 262],
  backAnkle: [122, 316],
  frontKnee: [158, 259],
  frontAnkle: [164, 316],
  expr: 'calm',
  weaponRot: -0.52,
});

const SAT_MOVE: Pose = {
  hip: [140, 208],
  lean: 0.22,
  headOff: [0, -2],
  headRot: -0.05,
  backElbow: [104, 156],
  backHand: [86, 182],
  frontElbow: [194, 158],
  frontHand: [214, 168],
  backKnee: [112, 256],
  backAnkle: [86, 292],
  frontKnee: [188, 258],
  frontAnkle: [208, 303],
  backFootRot: 0.92,
  frontFootRot: 0.16,
  expr: 'determined',
  weaponRot: -0.34,
};

const SAT_ATTACK: Pose = {
  hip: [140, 211],
  lean: 0.25,
  headOff: [0, -3],
  headRot: -0.08,
  backElbow: [106, 158],
  backHand: [82, 176],
  frontElbow: [186, 168],
  frontHand: [197, 181],
  backKnee: [106, 266],
  backAnkle: [78, 300],
  frontKnee: [184, 262],
  frontAnkle: [202, 317],
  backFootRot: 0.8,
  frontFootRot: 0.04,
  expr: 'grit',
  weaponRot: -0.04,
};

const SAT_HURT: Pose = {
  hip: [136, 210],
  lean: -0.14,
  headOff: [-5, 2],
  headRot: -0.13,
  backElbow: [102, 164],
  backHand: [86, 190],
  frontElbow: [186, 162],
  frontHand: [206, 174],
  backKnee: [112, 264],
  backAnkle: [102, 316],
  frontKnee: [176, 262],
  frontAnkle: [190, 306],
  backFootRot: 0.06,
  frontFootRot: 0.24,
  expr: 'hurt',
  weaponRot: 0.42,
};

const sattlerCfg: HumanCfg = {
  lw: 5.6,
  sleeve: { ...SAT_SHIRT, rolled: true, cuff: '#ecd59e' },
  trousers: SAT_TROUSERS,
  boots: SAT_BOOTS,
  skin: SAT_SKIN,
  torso: sattlerTorso,
  head: sattlerHead,
  weapon: drawSattlerWeapon,
};

function drawSattlerFrame(ctx: CanvasRenderingContext2D, frame: FrameKind): void {
  const pose = frame === 'idle' ? SAT_IDLE : frame === 'move' ? SAT_MOVE : frame === 'attack' ? SAT_ATTACK : SAT_HURT;
  if (frame === 'move') {
    speedLines(ctx, 98, 186, 58, 5, Math.PI, 14, PAL.fog, 0.5, 36);
    dustPuff(ctx, 92, 304, 15, 6);
  }
  if (frame === 'attack') {
    // electric aura behind
    for (let i = 0; i < 3; i += 1) {
      lightning(ctx, 158 + i * 16, 190 - i * 22, 220, 200 - i * 10, 20 + i * 5, i === 1 ? PAL.tealWet : PAL.gold, PAL.white, 3.2);
    }
    speedLines(ctx, 86, 178, 50, 4, Math.PI, 17, PAL.fog, 0.45, 34);
    dustPuff(ctx, 78, 312, 16, 12);
    dustPuff(ctx, 204, 324, 13, 14);
  }
  drawBaseHuman(ctx, sattlerCfg, pose, frame);
  if (frame === 'hurt') {
    impactBurst(ctx, 178, 150, 18, 8, 'hurt', 9);
    shards(ctx, 174, 152, 5, 36, 22, [PAL.alarm, PAL.ember, PAL.gold], 2.7, 2.4);
    speedLines(ctx, 260, 168, 42, 4, Math.PI, 23, PAL.alarmLight, 0.65, 32);
  }
}

/* ================================================================== */
/* MALCOLM — chaotician: black leather jacket, curls, sunglasses,      */
/* flare gun. Leans back, hand in pocket.                              */
/* ================================================================== */

const MAL_SKIN: SkinRamp = { base: '#d9a57c', light: '#f4c8a2', shade: '#a67250', deep: '#67432e' };
const MAL_LEATHER: ClothRamp = { base: '#23262c', light: '#55606b', shade: '#14161a', deep: '#0a0c0e' };
const MAL_TROUSERS: ClothRamp = { base: '#2b3b44', light: '#4c6470', shade: '#1a252c', deep: '#0d1418' };
const MAL_BOOTS = { base: '#1f2226', light: '#4d565d', shade: '#101214', sole: '#07080a' };
const MAL_HAIR = { base: '#1b1816', light: '#4a3a2c', shade: '#0d0b0a' };

function malcolmTorso(ctx: CanvasRenderingContext2D, _pose: Pose, frame: FrameKind): void {
  const L = MAL_LEATHER;
  // flaring jacket tails
  if (frame === 'move' || frame === 'attack') {
    const tail: Pt[] =
      frame === 'move'
        ? [[-36, 0], [-56, 4], [-74, 16], [-80, 30], [-64, 34], [-46, 24], [-34, 12]]
        : [[-36, 2], [-56, 6], [-72, 16], [-76, 28], [-60, 32], [-44, 22], [-32, 10]];
    shape(ctx, (c) => traceSmooth(c, tail, true), {
      fill: '#17191d',
      ink: PAL.ink,
      lw: 5.4,
      drop: { dx: 2, dy: 4, color: rgba(PAL.ink, 0.45) },
      inside: (c) => {
        c.strokeStyle = rgba('#48525c', 0.95);
        c.lineWidth = 4;
        c.lineCap = 'round';
        c.beginPath();
        c.moveTo(-42, 5);
        c.quadraticCurveTo(-60, 14, -68, 28);
        c.stroke();
        c.strokeStyle = rgba(PAL.amber, 0.55);
        c.lineWidth = 2.4;
        c.beginPath();
        c.moveTo(-54, 12);
        c.quadraticCurveTo(-68, 20, -74, 30);
        c.stroke();
      },
    });
  }

  // jacket base
  const body: Pt[] = [
    [-34, 5], [-40, -20], [-43, -50], [-41, -73], [-35, -87], [-22, -94], [-6, -96],
    [8, -93], [24, -89], [37, -80], [44, -60], [43, -38], [38, -16], [35, 4],
    [30, 15], [10, 19], [-12, 17], [-30, 12],
  ];
  shape(ctx, (c) => traceSmooth(c, body, true), {
    fill: L.base,
    ink: PAL.ink,
    lw: 6,
    drop: { dx: 2.5, dy: 4.5, color: rgba(PAL.ink, 0.45) },
    inside: (c) => {
      // deep back shade + halftone
      c.fillStyle = rgba(L.deep, 0.9);
      c.beginPath();
      c.moveTo(-44, -50);
      c.quadraticCurveTo(-32, -44, -28, -18);
      c.quadraticCurveTo(-26, 6, -32, 16);
      c.lineTo(-45, 8);
      c.closePath();
      c.fill();
      c.globalAlpha = 0.55;
      c.fillStyle = halftone(c, '#000000', 8, 1.8, 0.35);
      c.fillRect(-46, -98, 34, 118);
      c.globalAlpha = 1;
      // leather sheen on shoulder and chest
      c.fillStyle = rgba(L.light, 0.78);
      c.beginPath();
      c.moveTo(20, -88);
      c.quadraticCurveTo(38, -78, 42, -58);
      c.quadraticCurveTo(39, -50, 32, -54);
      c.quadraticCurveTo(24, -68, 20, -88);
      c.closePath();
      c.fill();
      c.strokeStyle = rgba('#8a99a2', 0.85);
      c.lineWidth = 3.4;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(26, -84);
      c.quadraticCurveTo(38, -74, 40, -58);
      c.stroke();
      c.strokeStyle = rgba(L.shade, 0.95);
      c.lineWidth = 3;
      c.beginPath();
      c.moveTo(34, -42);
      c.quadraticCurveTo(28, -30, 31, -18);
      c.stroke();
      c.beginPath();
      c.moveTo(-32, -58);
      c.quadraticCurveTo(-24, -44, -26, -28);
      c.stroke();
      // amber rim on the leading edge
      c.strokeStyle = rgba(PAL.amber, 0.72);
      c.lineWidth = 2.8;
      c.beginPath();
      c.moveTo(32, -88);
      c.quadraticCurveTo(43, -74, 43, -54);
      c.stroke();
    },
  });

  // open shirt front
  shape(
    ctx,
    (c) => traceSmooth(c, [[-2, -92], [10, -91], [22, -85], [30, -70], [30, -54], [24, -44], [14, -48], [4, -62], [-4, -80]], true),
    {
      fill: '#2c2e34',
      ink: PAL.ink,
      lw: 4,
      inside: (c) => {
        c.fillStyle = rgba('#17181c', 0.9);
        c.beginPath();
        c.ellipse(10, -70, 10, 18, 0.15, 0, Math.PI * 2);
        c.fill();
        c.strokeStyle = rgba('#5a5e68', 0.9);
        c.lineWidth = 2.4;
        c.lineCap = 'round';
        c.beginPath();
        c.moveTo(14, -82);
        c.quadraticCurveTo(22, -68, 24, -52);
        c.stroke();
        // silver pendant
        c.strokeStyle = rgba(PAL.steelLight, 0.9);
        c.lineWidth = 2;
        c.beginPath();
        c.moveTo(2, -90);
        c.quadraticCurveTo(10, -76, 16, -66);
        c.stroke();
      },
    },
  );
  // throat + tee collar
  shape(ctx, (c) => traceSmooth(c, [[4, -94], [14, -92], [15, -84], [8, -82], [2, -86]], true), { fill: '#33363c', ink: PAL.ink, lw: 3 });
  shape(ctx, (c) => traceBlob(c, 16, -63, 4.6, 5.6, 5, 0.12, 8), { fill: PAL.steelLight, ink: PAL.ink, lw: 2.2 });
  ctx.fillStyle = PAL.white;
  ctx.beginPath();
  ctx.arc(14.8, -65, 1.4, 0, Math.PI * 2);
  ctx.fill();

  // popped collar — back and front
  shape(
    ctx,
    (c) => traceSmooth(c, [[-20, -91], [-31, -106], [-13, -112], [-3, -96], [-8, -86]], true),
    {
      fill: '#1b1e23',
      ink: PAL.ink,
      lw: 4.6,
      drop: { dx: 1.6, dy: 2.6, color: rgba(PAL.ink, 0.45) },
      inside: (c) => {
        c.strokeStyle = rgba('#55606b', 0.9);
        c.lineWidth = 3;
        c.beginPath();
        c.moveTo(-26, -103);
        c.quadraticCurveTo(-17, -104, -8, -97);
        c.stroke();
      },
    },
  );
  shape(
    ctx,
    (c) => traceSmooth(c, [[8, -93], [17, -112], [36, -107], [39, -90], [29, -84], [14, -85]], true),
    {
      fill: '#282c33',
      ink: PAL.ink,
      lw: 4.8,
      drop: { dx: 1.8, dy: 3, color: rgba(PAL.ink, 0.45) },
      inside: (c) => {
        c.strokeStyle = rgba('#8a99a2', 0.9);
        c.lineWidth = 3.2;
        c.beginPath();
        c.moveTo(18, -106);
        c.quadraticCurveTo(28, -104, 32, -94);
        c.stroke();
        c.strokeStyle = rgba(PAL.amber, 0.65);
        c.lineWidth = 2.2;
        c.beginPath();
        c.moveTo(23, -108);
        c.quadraticCurveTo(34, -103, 36, -92);
        c.stroke();
      },
    },
  );

  // wide lapels
  shape(
    ctx,
    (c) => traceSmooth(c, [[-9, -86], [-1, -74], [-9, -51], [-22, -62], [-24, -80]], true),
    {
      fill: '#2b2f36',
      ink: PAL.ink,
      lw: 4,
      drop: { dx: 1.4, dy: 2.4, color: rgba(PAL.ink, 0.42) },
      inside: (c) => {
        c.strokeStyle = rgba('#68757f', 0.9);
        c.lineWidth = 2.6;
        c.beginPath();
        c.moveTo(-8, -80);
        c.quadraticCurveTo(-14, -69, -10, -56);
        c.stroke();
      },
    },
  );
  shape(
    ctx,
    (c) => traceSmooth(c, [[8, -87], [25, -83], [37, -66], [35, -48], [23, -43], [13, -60], [7, -74]], true),
    {
      fill: '#30353d',
      ink: PAL.ink,
      lw: 4.4,
      drop: { dx: 1.6, dy: 2.8, color: rgba(PAL.ink, 0.45) },
      inside: (c) => {
        c.strokeStyle = rgba('#9aa7a3', 0.9);
        c.lineWidth = 3;
        c.beginPath();
        c.moveTo(12, -82);
        c.quadraticCurveTo(28, -76, 34, -62);
        c.stroke();
        c.strokeStyle = rgba(PAL.amber, 0.7);
        c.lineWidth = 2.2;
        c.beginPath();
        c.moveTo(16, -84);
        c.quadraticCurveTo(31, -76, 36, -61);
        c.stroke();
        // lapel stud
        c.fillStyle = PAL.steelLight;
        c.strokeStyle = PAL.ink;
        c.lineWidth = 2;
        c.beginPath();
        c.arc(27, -67, 3.2, 0, Math.PI * 2);
        c.fill();
        c.stroke();
      },
    },
  );

  // zipper teeth + pull
  seam(ctx, [[16, -60], [22, -38], [25, -16], [27, 6]], rgba('#9aa7a3', 0.85), 2.6);
  ctx.save();
  ctx.strokeStyle = rgba(PAL.ink, 0.9);
  ctx.lineWidth = 2;
  for (let i = 0; i < 9; i += 1) {
    const p = [17.6 + i * 1.1, -57 + i * 7];
    ctx.beginPath();
    ctx.moveTo(p[0] - 3.4, p[1]);
    ctx.lineTo(p[0] + 3.4, p[1] - 1.6);
    ctx.stroke();
  }
  ctx.restore();
  shape(ctx, (c) => traceRound(c, 12, -64, 9, 13, 3), { fill: PAL.steel, ink: PAL.ink, lw: 2.6 });
  ctx.fillStyle = PAL.ink;
  ctx.fillRect(15.6, -61, 2, 7);

  // leather creases at waist
  fold(ctx, [[-28, -24], [-18, -14], [-6, -12]], rgba('#0a0c0e', 0.9), 3);
  fold(ctx, [[34, -26], [28, -14], [20, -10]], rgba('#0a0c0e', 0.9), 3);
  fold(ctx, [[-30, -6], [-16, 2], [0, 2]], rgba('#0a0c0e', 0.8), 2.6);

  // belt with steel buckle
  shape(
    ctx,
    (c) => traceSmooth(c, [[-31, 0], [-8, 4], [18, 5], [34, 2], [34, 12], [18, 15], [-8, 14], [-31, 10]], true),
    {
      fill: '#3a2c1e',
      ink: PAL.ink,
      lw: 3.8,
      drop: { dx: 1, dy: 2, color: rgba(PAL.ink, 0.42) },
      inside: (c) => {
        c.strokeStyle = rgba('#8a6a44', 0.85);
        c.lineWidth = 2.4;
        c.beginPath();
        c.moveTo(-28, 4);
        c.quadraticCurveTo(2, 8, 31, 5);
        c.stroke();
      },
    },
  );
  shape(ctx, (c) => traceRound(c, 18, 2, 14, 14, 3), { fill: PAL.steel, ink: PAL.ink, lw: 3 });
  ctx.fillStyle = '#38423f';
  ctx.beginPath();
  ctx.roundRect(22, 5.2, 6.4, 7.6, 2);
  ctx.fill();
  ctx.fillStyle = rgba(PAL.white, 0.85);
  ctx.fillRect(19.6, 3.4, 9, 2);
  // wallet chain loop
  ctx.save();
  ctx.strokeStyle = PAL.steel;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(-16, 12);
  ctx.quadraticCurveTo(-6, 24, 6, 14);
  ctx.stroke();
  ctx.strokeStyle = PAL.ink;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(-16, 12);
  ctx.quadraticCurveTo(-6, 24, 6, 14);
  ctx.stroke();
  ctx.restore();

  // warm rim light
  strokeLine(ctx, [[35, -84], [43, -66], [43, -46], [38, -26]], { color: rgba(PAL.amber, 0.8), lw: 3.2 });
}

function malcolmHead(ctx: CanvasRenderingContext2D, pose: Pose, frame: FrameKind): void {
  const H = MAL_HAIR;
  // back curls (behind face)
  const backCurls: [number, number, number][] = [
    [-34, -18, 13],
    [-36, -2, 12],
    [-30, 12, 11],
    [-26, -34, 12],
  ];
  for (let i = 0; i < backCurls.length; i += 1) {
    const [x, y, r] = backCurls[i];
    shape(ctx, (c) => traceBlob(c, x, y, r, r * 0.95, i + 3, 0.28, 10), {
      fill: H.base,
      ink: PAL.ink,
      lw: 4.4,
      inside: (c) => {
        c.strokeStyle = rgba(H.light, 0.9);
        c.lineWidth = 2.6;
        c.lineCap = 'round';
        c.beginPath();
        c.arc(x - 1, y - 1, r * 0.5, 3.4, 5.2);
        c.stroke();
      },
    });
  }
  drawFace(ctx, {
    skin: MAL_SKIN,
    expr: pose.expr,
    stubble: 0.4,
    beard: { base: '#1b1816', light: '#4a3a2c' },
    brow: '#2a211a',
    glasses: true,
    glassesTilt: frame === 'hurt' ? -0.18 : 0,
    hatShadow: 0.32,
  });
  // top & front curls (in front of forehead)
  const curls: [number, number, number][] = [
    [-24, -38, 12],
    [-12, -43, 12],
    [2, -44, 11],
    [14, -40, 11],
    [24, -33, 10],
    [30, -23, 9],
    [-32, -26, 11],
    [8, -34, 9],
    [19, -35, 8],
  ];
  for (let i = 0; i < curls.length; i += 1) {
    const [x, y, r] = curls[i];
    shape(ctx, (c) => traceBlob(c, x, y, r, r * 0.94, i * 5 + 2, 0.28, 10), {
      fill: H.base,
      ink: PAL.ink,
      lw: 4.4,
      drop: i < 6 ? { dx: 1.4, dy: 2.4, color: rgba(PAL.ink, 0.42) } : null,
      inside: (c) => {
        c.strokeStyle = rgba(H.light, 0.95);
        c.lineWidth = 2.8;
        c.lineCap = 'round';
        c.beginPath();
        c.arc(x - 1.4, y - 1, r * 0.52, 3.3, 5.1);
        c.stroke();
        c.strokeStyle = rgba(PAL.amber, 0.55);
        c.lineWidth = 1.8;
        c.beginPath();
        c.arc(x + 1, y - 1.6, r * 0.66, 3.9, 4.8);
        c.stroke();
      },
    });
  }
  // a couple of loose curls falling over the forehead
  shape(ctx, (c) => traceSmooth(c, [[16, -34], [24, -28], [27, -19], [22, -14], [18, -22], [12, -28]], true), {
    fill: H.base,
    ink: PAL.ink,
    lw: 3.8,
  });
  shape(ctx, (c) => traceSmooth(c, [[-14, -34], [-6, -29], [-2, -21], [-8, -17], [-13, -23], [-18, -29]], true), {
    fill: H.base,
    ink: PAL.ink,
    lw: 3.6,
  });
  // sideburn
  shape(ctx, (c) => traceSmooth(c, [[-26, -22], [-18, -14], [-15, -2], [-20, 4], [-26, -4], [-29, -14]], true), {
    fill: H.base,
    ink: PAL.ink,
    lw: 3.8,
  });
  // sunglasses temple reflection
  sparkle(ctx, 34, -13, 4.4, PAL.white, 0.9);
}

function drawMalcolmWeapon(
  ctx: CanvasRenderingContext2D,
  hand: Pt,
  rot: number,
  _pose: Pose,
  frame: FrameKind,
): void {
  withHand(ctx, hand, rot, (c) => {
    // wooden grip (angled back-down)
    shape(c, (p) => traceSmooth(p, [[-2, 2], [6, 0], [8, 8], [2, 18], [-8, 22], [-13, 17], [-6, 10]], true), {
      fill: '#7a4a2a',
      ink: PAL.ink,
      lw: 4.2,
      inside: (p) => {
        p.strokeStyle = rgba('#c98a4e', 0.9);
        p.lineWidth = 2.2;
        p.lineCap = 'round';
        p.beginPath();
        p.moveTo(-4, 12);
        p.lineTo(4, 4);
        p.stroke();
        p.strokeStyle = rgba('#3a2414', 0.9);
        p.lineWidth = 1.8;
        p.beginPath();
        p.moveTo(-6, 17);
        p.lineTo(5, 9);
        p.stroke();
      },
    });
    // trigger guard
    shape(c, (p) => traceTube(p, [[-2, 12], [8, 14], [12, 8]], [2.6, 2.6, 2.4], 5), { fill: '#3a4749', ink: PAL.ink, lw: 3.2 });
    shape(c, (p) => traceTube(p, [[2, 8], [7, 12]], [2.2, 1.8], 4), { fill: '#68797a', ink: PAL.ink, lw: 2.6 });
    // receiver housing
    shape(c, (p) => traceSmooth(p, [[-4, -8], [10, -11], [24, -10], [27, -3], [24, 6], [10, 8], [0, 6], [-5, 0]], true), {
      fill: '#3a4749',
      ink: PAL.ink,
      lw: 4.6,
      drop: { dx: 1.6, dy: 2.6, color: rgba(PAL.ink, 0.42) },
      inside: (p) => {
        p.fillStyle = '#8a9996';
        p.globalAlpha = 0.9;
        p.beginPath();
        p.ellipse(12, -7, 10, 3, -0.1, 0, Math.PI * 2);
        p.fill();
        p.fillStyle = rgba('#101719', 0.9);
        p.beginPath();
        p.ellipse(8, 4, 7, 3, 0.1, 0, Math.PI * 2);
        p.fill();
        // hammer
        p.fillStyle = PAL.steel;
        p.strokeStyle = PAL.ink;
        p.lineWidth = 2.6;
        p.beginPath();
        p.roundRect(-7, -11, 8, 9, 2.4);
        p.fill();
        p.stroke();
      },
    });
    // flared orange barrel
    shape(c, (p) => traceSmooth(p, [[22, -10], [30, -11], [38, -12], [42, -8], [42, 3], [38, 7], [30, 7], [22, 6]], true), {
      fill: '#d4572b',
      ink: PAL.ink,
      lw: 4.6,
      drop: { dx: 1.6, dy: 2.6, color: rgba(PAL.ink, 0.42) },
      inside: (p) => {
        p.fillStyle = rgba('#ff8a3c', 0.95);
        p.beginPath();
        p.ellipse(31, -7, 9, 3.2, -0.08, 0, Math.PI * 2);
        p.fill();
        p.fillStyle = rgba('#8e2f1c', 0.95);
        p.beginPath();
        p.ellipse(32, 5, 9, 3.4, 0.06, 0, Math.PI * 2);
        p.fill();
        p.fillStyle = PAL.cream;
        p.globalAlpha = 0.85;
        p.beginPath();
        p.roundRect(26, -2, 11, 4, 1.6);
        p.fill();
        p.globalAlpha = 1;
        p.fillStyle = PAL.ink;
        p.beginPath();
        p.roundRect(28, 0, 7, 2, 1);
        p.fill();
      },
    });
    // muzzle ring + bore
    shape(c, (p) => traceRound(p, 40, -12, 7, 20, 3), { fill: '#68797a', ink: PAL.ink, lw: 3.6 });
    shape(c, (p) => traceRound(p, 44, -9, 4, 14, 2), { fill: '#101719', ink: PAL.ink, lw: 2.6 });
    ctx.fillStyle = rgba(PAL.amber, 0.9);
    ctx.beginPath();
    ctx.ellipse(45, -6, 1.6, 3, 0, 0, Math.PI * 2);
    ctx.fill();
    // front sight
    shape(c, (p) => tracePoly(p, [[34, -12], [38, -18], [40, -17], [39, -11]], true), { fill: '#68797a', ink: PAL.ink, lw: 2.6 });
    // warm highlight along top
    strokeLine(c, [[24, -9.6], [34, -11.4], [40, -10]], { color: rgba(PAL.amberLight, 0.9), lw: 2.6 });

    if (frame === 'attack') {
      // big flare burst at the muzzle + ember flying ahead
      muzzleFlash(c, 45, -2, 0, 12, 5, 'flare');
      const fly: Pt = [62, -11];
      glowSpot(c, fly[0], fly[1], 17, '#ffcf6b', 0.9);
      shape(c, (p) => traceBurst(p, fly[0], fly[1], 10, 3.8, 8, 4, 0.4), { fill: PAL.gold, ink: PAL.ink, lw: 2.8 });
      ctx.fillStyle = PAL.white;
      ctx.beginPath();
      ctx.arc(fly[0], fly[1], 3.4, 0, Math.PI * 2);
      ctx.fill();
      // smoke trail behind the ember
      smokeTrail(c, 46, -6, 5, 8, Math.PI + 0.28, 6.4, 3, '#c9c3ab');
      // recoil streaks
      whoosh(c, [[-12, -14], [-26, -18]], PAL.amberLight, 3.4, 0.8);
      whoosh(c, [[-8, 8], [-22, 10]], PAL.amber, 3, 0.7);
      for (let i = 0; i < 4; i += 1) sparkle(c, 54 + i * 5, -12 + (i % 2 ? 7 : -8), 3.4, i % 2 ? PAL.gold : PAL.white, 0.95);
    }
  });
}

const MAL_IDLE: Pose = basePose({
  hip: [138, 205],
  lean: -0.05,
  headOff: [2, 0],
  headRot: 0.05,
  backElbow: [101, 162],
  backHand: [120, 203],
  frontElbow: [181, 168],
  frontHand: [197, 203],
  backKnee: [120, 262],
  backAnkle: [117, 316],
  frontKnee: [160, 260],
  frontAnkle: [167, 316],
  expr: 'smirk',
  weaponRot: 0.12,
});

const MAL_MOVE: Pose = {
  hip: [138, 208],
  lean: 0.2,
  headOff: [0, -2],
  headRot: -0.04,
  backElbow: [104, 156],
  backHand: [86, 182],
  frontElbow: [194, 156],
  frontHand: [214, 168],
  backKnee: [112, 256],
  backAnkle: [86, 292],
  frontKnee: [188, 258],
  frontAnkle: [208, 303],
  backFootRot: 0.92,
  frontFootRot: 0.16,
  expr: 'focus',
  weaponRot: -0.28,
};

const MAL_ATTACK: Pose = {
  hip: [140, 210],
  lean: 0.16,
  headOff: [0, -2],
  headRot: -0.06,
  backElbow: [106, 164],
  backHand: [86, 188],
  frontElbow: [196, 162],
  frontHand: [207, 156],
  backKnee: [106, 266],
  backAnkle: [80, 301],
  frontKnee: [182, 263],
  frontAnkle: [201, 317],
  backFootRot: 0.78,
  frontFootRot: 0.04,
  expr: 'grit',
  weaponRot: -0.34,
};

const MAL_HURT: Pose = {
  hip: [134, 210],
  lean: -0.17,
  headOff: [-5, 2],
  headRot: -0.14,
  backElbow: [100, 164],
  backHand: [84, 190],
  frontElbow: [188, 158],
  frontHand: [206, 168],
  backKnee: [112, 264],
  backAnkle: [100, 316],
  frontKnee: [174, 262],
  frontAnkle: [190, 307],
  backFootRot: 0.06,
  frontFootRot: 0.24,
  expr: 'hurt',
  weaponRot: 0.24,
};

const malcolmCfg: HumanCfg = {
  lw: 5.9,
  sleeve: { ...MAL_LEATHER, cuff: '#14161a' },
  trousers: MAL_TROUSERS,
  boots: MAL_BOOTS,
  skin: MAL_SKIN,
  torso: malcolmTorso,
  head: malcolmHead,
  weapon: drawMalcolmWeapon,
};

function drawMalcolmFrame(ctx: CanvasRenderingContext2D, frame: FrameKind): void {
  const pose = frame === 'idle' ? MAL_IDLE : frame === 'move' ? MAL_MOVE : frame === 'attack' ? MAL_ATTACK : MAL_HURT;
  if (frame === 'move') {
    speedLines(ctx, 100, 190, 56, 5, Math.PI, 24, PAL.fog, 0.5, 36);
    dustPuff(ctx, 92, 304, 15, 18);
  }
  if (frame === 'attack') {
    // warm flare light behind the shot + speed lines
    glowSpot(ctx, 224, 148, 54, '#ffb347', 0.36);
    speedLines(ctx, 92, 180, 52, 4, Math.PI, 27, PAL.fog, 0.45, 34);
    whoosh(ctx, [[146, 122], [192, 130], [226, 136]], PAL.amberLight, 4, 0.7);
    dustPuff(ctx, 78, 312, 16, 22);
    dustPuff(ctx, 204, 324, 13, 24);
  }
  drawBaseHuman(ctx, malcolmCfg, pose, frame);
  if (frame === 'hurt') {
    impactBurst(ctx, 182, 148, 19, 10, 'hurt', 9);
    shards(ctx, 178, 150, 6, 36, 28, [PAL.alarm, PAL.ember, PAL.gold], 2.7, 2.4);
    speedLines(ctx, 262, 170, 44, 4, Math.PI, 29, PAL.alarmLight, 0.65, 32);
  }
}

/* ================================================================== */
/* MULDOON — game warden: campaign hat, moustache, khaki ranger shirt, */
/* bandolier + radio, tranquiliser rifle.                              */
/* ================================================================== */

const MUL_SKIN: SkinRamp = { base: '#c9976d', light: '#ecc098', shade: '#966847', deep: '#5c3e2a' };
const MUL_SHIRT: ClothRamp = { base: '#b89a62', light: '#e0c68f', shade: '#83693d', deep: '#4d3c22' };
const MUL_TROUSERS: ClothRamp = { base: '#5f5a3a', light: '#89835c', shade: '#3e3b26', deep: '#222114' };
const MUL_BOOTS = { base: '#6b4a2c', light: '#a1784a', shade: '#432d1a', sole: '#1e140c' };
const MUL_HAT = { base: '#a08350', light: '#d2b47c', shade: '#6e5732', deep: '#3e301c' };
const MUL_HAIR = { base: '#5b4632', light: '#93744e', shade: '#3a2c1e' };

function muldoonTorso(ctx: CanvasRenderingContext2D, _pose: Pose, frame: FrameKind): void {
  const S = MUL_SHIRT;
  // flaring shirt hem on the move
  if (frame === 'move' || frame === 'attack') {
    const tail: Pt[] =
      frame === 'move'
        ? [[-32, -2], [-50, 4], [-66, 15], [-70, 27], [-56, 31], [-40, 22], [-30, 10]]
        : [[-32, 0], [-50, 5], [-63, 14], [-66, 25], [-52, 29], [-38, 20], [-28, 8]];
    shape(ctx, (c) => traceSmooth(c, tail, true), {
      fill: '#7d653d',
      ink: PAL.ink,
      lw: 5,
      drop: { dx: 2, dy: 4, color: rgba(PAL.ink, 0.42) },
      inside: (c) => {
        c.strokeStyle = rgba(S.base, 0.85);
        c.lineWidth = 3.8;
        c.lineCap = 'round';
        c.beginPath();
        c.moveTo(-38, 4);
        c.quadraticCurveTo(-54, 13, -60, 26);
        c.stroke();
      },
    });
  }
  // canteen at the back hip
  shape(
    ctx,
    (c) => traceSmooth(c, [[-52, -8], [-42, -13], [-32, -10], [-27, 0], [-29, 12], [-40, 18], [-52, 13], [-57, 2]], true),
    {
      fill: '#4a5a48',
      ink: PAL.ink,
      lw: 4.4,
      drop: { dx: 2, dy: 3.5, color: rgba(PAL.ink, 0.45) },
      inside: (c) => {
        c.fillStyle = rgba('#2c3a2c', 0.85);
        c.beginPath();
        c.ellipse(-44, 8, 9, 8, 0.2, 0, Math.PI * 2);
        c.fill();
        c.fillStyle = rgba('#7f9474', 0.9);
        c.beginPath();
        c.ellipse(-44, -6, 8, 4.4, -0.15, 0, Math.PI * 2);
        c.fill();
        c.strokeStyle = rgba('#c9a35a', 0.9);
        c.lineWidth = 3.4;
        c.beginPath();
        c.moveTo(-49, -5);
        c.quadraticCurveTo(-40, 4, -50, 12);
        c.stroke();
      },
    },
  );
  shape(ctx, (c) => traceRound(c, -46, -17, 12, 9, 3), { fill: '#3a4749', ink: PAL.ink, lw: 3 });
  shape(ctx, (c) => traceRound(c, -44, -22, 8, 7, 2.6), { fill: PAL.brass, ink: PAL.ink, lw: 2.6 });

  // shirt body
  const body: Pt[] = [
    [-33, 5], [-38, -20], [-41, -50], [-39, -72], [-35, -85], [-22, -93], [-6, -96],
    [8, -94], [24, -90], [37, -82], [43, -62], [42, -40], [37, -18], [34, 3],
    [29, 14], [10, 17], [-12, 15], [-29, 12],
  ];
  shape(ctx, (c) => traceSmooth(c, body, true), {
    fill: S.base,
    ink: PAL.ink,
    lw: 5.8,
    drop: { dx: 2.5, dy: 4.5, color: rgba(PAL.ink, 0.42) },
    inside: (c) => {
      c.fillStyle = rgba(S.shade, 0.88);
      c.beginPath();
      c.moveTo(-42, -52);
      c.quadraticCurveTo(-30, -44, -27, -18);
      c.quadraticCurveTo(-26, 2, -32, 15);
      c.lineTo(-43, 8);
      c.closePath();
      c.fill();
      c.globalAlpha = 0.4;
      c.fillStyle = halftone(c, S.deep, 8, 1.8, 0.35);
      c.fillRect(-44, -96, 34, 114);
      c.globalAlpha = 1;
      // front warm light
      c.fillStyle = rgba(S.light, 0.8);
      c.beginPath();
      c.moveTo(20, -88);
      c.quadraticCurveTo(39, -78, 42, -58);
      c.quadraticCurveTo(38, -47, 30, -52);
      c.quadraticCurveTo(23, -68, 20, -88);
      c.closePath();
      c.fill();
      c.fillStyle = rgba(S.light, 0.55);
      c.beginPath();
      c.ellipse(32, -26, 7, 16, 0.12, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = rgba(S.shade, 0.55);
      c.beginPath();
      c.ellipse(-8, 11, 36, 9, 0, 0, Math.PI * 2);
      c.fill();
      // folds
      c.strokeStyle = rgba(S.deep, 0.9);
      c.lineWidth = 3;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(34, -44);
      c.quadraticCurveTo(28, -32, 30, -20);
      c.stroke();
      c.beginPath();
      c.moveTo(-30, -56);
      c.quadraticCurveTo(-22, -42, -24, -28);
      c.stroke();
      c.strokeStyle = rgba(S.light, 0.75);
      c.lineWidth = 3.4;
      c.beginPath();
      c.moveTo(26, -84);
      c.quadraticCurveTo(36, -74, 40, -62);
      c.stroke();
    },
  });

  // collar
  shape(ctx, (c) => traceSmooth(c, [[-8, -94], [-20, -88], [-22, -78], [-12, -74], [-4, -84]], true), {
    fill: S.shade,
    ink: PAL.ink,
    lw: 3.6,
    drop: { dx: 1.2, dy: 2, color: rgba(PAL.ink, 0.38) },
  });
  shape(
    ctx,
    (c) => traceSmooth(c, [[8, -95], [23, -90], [31, -80], [25, -70], [13, -74], [6, -84]], true),
    {
      fill: S.light,
      ink: PAL.ink,
      lw: 4,
      drop: { dx: 1.4, dy: 2.4, color: rgba(PAL.ink, 0.42) },
      inside: (c) => {
        c.strokeStyle = rgba(S.deep, 0.85);
        c.lineWidth = 2.4;
        c.beginPath();
        c.moveTo(14, -88);
        c.quadraticCurveTo(23, -82, 26, -74);
        c.stroke();
        c.strokeStyle = rgba(PAL.cream, 0.6);
        c.lineWidth = 2;
        c.beginPath();
        c.moveTo(10, -92);
        c.quadraticCurveTo(22, -86, 29, -78);
        c.stroke();
      },
    },
  );
  button(ctx, 15, -77, 2.6, '#e8d9b8', PAL.white);
  button(ctx, -11, -78, 2.4, '#e8d9b8', PAL.white);

  // placket + buttons
  seam(ctx, [[18, -84], [23, -56], [26, -28], [27, 8]], rgba(S.deep, 0.95), 2.8);
  for (let i = 0; i < 5; i += 1) button(ctx, 20.6 + i * 1.4, -72 + i * 15.4, 2.8, '#e8d9b8', PAL.white);

  // chest pockets
  pocket(ctx, 12, -60, 21, 23, S.base, S.shade, S.light, 3.4);
  pocket(ctx, -22, -58, 20, 22, mix(S.base, S.shade, 0.35), S.deep, S.shade, 3.2);

  // epaulettes
  shape(ctx, (c) => traceSmooth(c, [[-33, -84], [-18, -93], [-13, -87], [-27, -78]], true), {
    fill: S.light,
    ink: PAL.ink,
    lw: 3.4,
    drop: { dx: 1.2, dy: 2, color: rgba(PAL.ink, 0.38) },
  });
  button(ctx, -23, -86, 2.4, '#e8d9b8', PAL.white);
  shape(ctx, (c) => traceSmooth(c, [[21, -90], [36, -84], [39, -77], [26, -81]], true), {
    fill: S.light,
    ink: PAL.ink,
    lw: 3.4,
    drop: { dx: 1.2, dy: 2, color: rgba(PAL.ink, 0.38) },
  });
  button(ctx, 29, -85, 2.4, '#e8d9b8', PAL.white);

  // ranger shoulder patch
  shape(
    ctx,
    (c) => traceSmooth(c, [[30, -74], [40, -73], [42, -61], [36, -55], [29, -61]], true),
    {
      fill: '#3e5a44',
      ink: PAL.ink,
      lw: 2.8,
      inside: (c) => {
        c.fillStyle = PAL.amber;
        c.beginPath();
        c.moveTo(31.6, -67);
        c.lineTo(35.4, -71);
        c.lineTo(39.4, -67);
        c.lineTo(35.4, -59);
        c.closePath();
        c.fill();
        c.strokeStyle = PAL.ink;
        c.lineWidth = 1.6;
        c.stroke();
        c.fillStyle = PAL.cream;
        c.beginPath();
        c.arc(35.4, -66, 1.7, 0, Math.PI * 2);
        c.fill();
      },
    },
  );

  // bandolier with brass darts
  shape(
    ctx,
    (c) => traceTube(c, [[-26, -86], [-12, -64], [4, -40], [20, -16], [29, -2]], [7, 6.6, 6.2, 6, 5.8], 8),
    {
      fill: '#5a3f26',
      ink: PAL.ink,
      lw: 3.6,
      inside: (c) => {
        c.strokeStyle = rgba('#c98a4e', 0.85);
        c.lineWidth = 2.6;
        c.lineCap = 'round';
        c.beginPath();
        c.moveTo(-23, -84);
        c.quadraticCurveTo(-4, -52, 24, -10);
        c.stroke();
        c.strokeStyle = rgba('#2e1e10', 0.9);
        c.lineWidth = 2.2;
        c.beginPath();
        c.moveTo(-29, -84);
        c.quadraticCurveTo(-10, -50, 20, -6);
        c.stroke();
      },
    },
  );
  // dart loops on the bandolier
  const darts: [number, number, number][] = [
    [-14, -62, -0.98],
    [-4, -46, -0.9],
    [6, -30, -0.86],
    [16, -14, -0.82],
  ];
  for (let i = 0; i < darts.length; i += 1) {
    const [dx, dy, ang] = darts[i];
    ctx.save();
    ctx.translate(dx, dy);
    ctx.rotate(ang);
    shape(ctx, (c) => traceRound(c, -6, -5.4, 15, 10.8, 3.4), {
      fill: '#3a4749',
      ink: PAL.ink,
      lw: 2.8,
      inside: (c) => {
        c.fillStyle = PAL.brass;
        c.beginPath();
        c.roundRect(1, -3.6, 7, 7.2, 2);
        c.fill();
        c.fillStyle = PAL.amberLight;
        c.beginPath();
        c.roundRect(2, -2.6, 5, 2.4, 1);
        c.fill();
      },
    });
    shape(ctx, (c) => tracePoly(c, [[-9, -3.4], [-14, 0], [-9, 3.4]], true), { fill: PAL.amber, ink: PAL.ink, lw: 2.2 });
    ctx.restore();
  }

  // shoulder radio
  shape(
    ctx,
    (c) => traceRound(c, -16, -76, 15, 24, 3.4),
    {
      fill: '#2c3436',
      ink: PAL.ink,
      lw: 3.4,
      drop: { dx: 1.4, dy: 2.4, color: rgba(PAL.ink, 0.42) },
      inside: (c) => {
        c.fillStyle = rgba('#4b5c59', 0.95);
        c.beginPath();
        c.roundRect(2, 2.4, 11, 8, 2);
        c.fill();
        c.fillStyle = PAL.ink;
        for (let i = 0; i < 3; i += 1) {
          c.fillRect(4, 4 + i * 2.2, 7, 1.1);
        }
        c.fillStyle = PAL.amber;
        c.beginPath();
        c.arc(4.4, 14, 1.9, 0, Math.PI * 2);
        c.fill();
        c.fillStyle = PAL.white;
        c.beginPath();
        c.arc(4, 13.4, 0.8, 0, Math.PI * 2);
        c.fill();
      },
    },
  );
  shape(ctx, (c) => traceTube(c, [[-11, -76], [-14, -96]], [2.4, 1.6], 5), { fill: '#2c3436', ink: PAL.ink, lw: 2.6 });
  shape(ctx, (c) => traceBlob(c, -14.4, -98, 3, 3, 3, 0.1, 8), { fill: PAL.amber, ink: PAL.ink, lw: 2 });

  // belt + buckle + pouches
  shape(
    ctx,
    (c) => traceSmooth(c, [[-34, -9], [-8, -5], [20, -5], [35, -8], [36, 3], [20, 6], [-8, 7], [-34, 4]], true),
    { fill: '#4a3520', ink: PAL.ink, lw: 3.8, drop: { dx: 1, dy: 2, color: rgba(PAL.ink, 0.4) } },
  );
  shape(ctx, (c) => traceRound(c, 20, -8, 14, 14, 3), { fill: PAL.brass, ink: PAL.ink, lw: 3 });
  ctx.fillStyle = rgba(PAL.ink, 0.85);
  ctx.beginPath();
  ctx.roundRect(24, -4.6, 6, 7.4, 2);
  ctx.fill();
  ctx.fillStyle = rgba(PAL.amberLight, 0.9);
  ctx.fillRect(21.6, -6.4, 9.4, 2);
  // holster / pouch at the front hip
  shape(
    ctx,
    (c) => traceSmooth(c, [[11, 2], [22, 0], [29, 6], [28, 19], [18, 23], [10, 17]], true),
    {
      fill: '#6b4a2b',
      ink: PAL.ink,
      lw: 3.4,
      drop: { dx: 1.5, dy: 2.6, color: rgba(PAL.ink, 0.42) },
      inside: (c) => {
        c.strokeStyle = rgba('#c98a4e', 0.85);
        c.lineWidth = 2.2;
        c.beginPath();
        c.moveTo(14, 6);
        c.quadraticCurveTo(21, 10, 26, 7);
        c.stroke();
      },
    },
  );
  button(ctx, 19.6, 8, 2.4, PAL.brass, PAL.amberLight);

  // warm rim light
  strokeLine(ctx, [[32, -86], [41, -68], [42, -50], [38, -30]], { color: rgba(PAL.amberLight, 0.82), lw: 3.2 });
}

function muldoonHead(ctx: CanvasRenderingContext2D, pose: Pose, frame: FrameKind): void {
  // hair at temple / sideburn
  shape(ctx, (c) => traceSmooth(c, [[-28, -22], [-20, -14], [-17, 0], [-12, 8], [-7, 2], [-9, -10], [-17, -24]], true), {
    fill: MUL_HAIR.base,
    ink: PAL.ink,
    lw: 4.2,
    inside: (c) => {
      c.strokeStyle = rgba(MUL_HAIR.light, 0.85);
      c.lineWidth = 2;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(-22, -16);
      c.quadraticCurveTo(-16, -6, -14, 3);
      c.stroke();
    },
  });
  drawFace(ctx, {
    skin: MUL_SKIN,
    expr: pose.expr,
    stubble: 0.45,
    older: true,
    brow: '#4a3a2a',
    mustache: { base: '#5b4632', light: '#9a7a52', shade: '#3a2c1e' },
    hatShadow: 0.55,
  });

  // ---- campaign hat ----
  const brimPts: Pt[] = [
    [-68, -19], [-60, -28], [-40, -33], [-10, -35], [20, -34], [48, -30], [66, -23], [72, -16],
    [66, -9], [50, -10], [34, -14], [20, -19], [-4, -22], [-30, -22], [-52, -18], [-64, -15],
  ];
  shape(ctx, (c) => traceSmooth(c, brimPts, true), {
    fill: MUL_HAT.base,
    ink: PAL.ink,
    lw: 5.8,
    drop: { dx: 2, dy: 4, color: rgba(PAL.ink, 0.46) },
    inside: (c) => {
      // brim underside
      c.fillStyle = rgba(MUL_HAT.deep, 0.92);
      c.beginPath();
      c.moveTo(-68, -19);
      c.quadraticCurveTo(-34, -22, -4, -22);
      c.quadraticCurveTo(22, -19, 36, -14);
      c.quadraticCurveTo(52, -9, 66, -9);
      c.lineTo(72, -16);
      c.quadraticCurveTo(52, -22, 30, -28);
      c.quadraticCurveTo(0, -34, -38, -32);
      c.quadraticCurveTo(-56, -27, -68, -19);
      c.closePath();
      c.fill();
      // top sheen
      c.strokeStyle = rgba(MUL_HAT.light, 0.95);
      c.lineWidth = 3.8;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(-56, -28);
      c.quadraticCurveTo(-12, -36, 40, -32);
      c.stroke();
      c.globalAlpha = 0.3;
      c.fillStyle = halftone(c, PAL.ink, 8, 1.6, 0.4);
      c.fillRect(-72, -38, 76, 36);
    },
  });
  // crown — Montana peak
  const crownPts: Pt[] = [
    [-33, -25], [-35, -43], [-31, -55], [-23, -62], [-12, -63], [-6, -58], [0, -60], [8, -62],
    [18, -58], [26, -48], [30, -33], [29, -25], [12, -22], [-10, -21], [-24, -22],
  ];
  shape(ctx, (c) => traceSmooth(c, crownPts, true), {
    fill: MUL_HAT.base,
    ink: PAL.ink,
    lw: 5.8,
    drop: { dx: 2, dy: 4, color: rgba(PAL.ink, 0.46) },
    inside: (c) => {
      c.fillStyle = rgba(MUL_HAT.shade, 0.9);
      c.beginPath();
      c.moveTo(-35, -28);
      c.quadraticCurveTo(-38, -46, -25, -60);
      c.lineTo(-12, -64);
      c.quadraticCurveTo(-24, -48, -22, -24);
      c.closePath();
      c.fill();
      // four dents of the Montana peak
      c.strokeStyle = rgba(MUL_HAT.deep, 0.92);
      c.lineWidth = 3;
      c.lineCap = 'round';
      for (const [x0, x1] of [
        [-16, -19],
        [-5, -6],
        [7, 8],
        [17, 15],
      ] as const) {
        c.beginPath();
        c.moveTo(x0, -60);
        c.quadraticCurveTo(x1, -48, x1 + 1, -36);
        c.stroke();
      }
      // ridges highlight
      c.strokeStyle = rgba(MUL_HAT.light, 0.9);
      c.lineWidth = 2.6;
      for (const [x0, x1] of [
        [-11, -13],
        [1, 1],
        [12, 11],
      ] as const) {
        c.beginPath();
        c.moveTo(x0, -59);
        c.quadraticCurveTo(x1, -48, x1, -37);
        c.stroke();
      }
      // hat band
      c.fillStyle = '#3a2c1c';
      c.beginPath();
      c.moveTo(-35, -36);
      c.quadraticCurveTo(-6, -31, 30, -35);
      c.lineTo(30, -25);
      c.quadraticCurveTo(-6, -20, -35, -25);
      c.closePath();
      c.fill();
      c.strokeStyle = rgba(PAL.ink, 0.95);
      c.lineWidth = 3;
      c.stroke();
      c.strokeStyle = rgba('#d7b25c', 0.8);
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(-31, -31.6);
      c.quadraticCurveTo(-6, -27, 27, -30.6);
      c.stroke();
    },
  });
  // ranger badge on the band
  shape(ctx, (c) => traceSmooth(c, [[17, -38], [25, -38], [27, -31], [21, -25], [15, -31]], true), {
    fill: PAL.brass,
    ink: PAL.ink,
    lw: 2.4,
    inside: (c) => {
      c.fillStyle = PAL.amberLight;
      c.beginPath();
      c.moveTo(21, -35.4);
      c.lineTo(23.4, -32.6);
      c.lineTo(21, -29);
      c.lineTo(18.6, -32.6);
      c.closePath();
      c.fill();
    },
  });
  // amber rim on the brim
  strokeLine(ctx, [[46, -32], [64, -24], [71, -16]], { color: rgba(PAL.amberLight, 0.9), lw: 3.2 });
}

function drawMuldoonWeapon(
  ctx: CanvasRenderingContext2D,
  hand: Pt,
  rot: number,
  _pose: Pose,
  frame: FrameKind,
): void {
  withHand(ctx, hand, rot, (c) => {
    // ---- wooden stock ----
    shape(
      c,
      (p) => traceSmooth(p, [[-58, 13], [-61, 0], [-55, -7], [-42, -9], [-28, -6], [-16, 0], [-6, 5], [-1, 11], [-5, 16], [-18, 17], [-36, 13], [-50, 16]], true),
      {
        fill: '#8a5a35',
        ink: PAL.ink,
        lw: 4.8,
        drop: { dx: 2, dy: 3.4, color: rgba(PAL.ink, 0.42) },
        inside: (p) => {
          p.fillStyle = rgba('#bd8249', 0.95);
          p.beginPath();
          p.moveTo(-52, -5);
          p.quadraticCurveTo(-36, -8, -16, 1);
          p.quadraticCurveTo(-28, 0, -46, 2);
          p.closePath();
          p.fill();
          p.fillStyle = rgba('#4a2c16', 0.9);
          p.beginPath();
          p.ellipse(-30, 12, 22, 4.4, 0.06, 0, Math.PI * 2);
          p.fill();
          p.strokeStyle = rgba('#4a2c16', 0.85);
          p.lineWidth = 2.2;
          p.lineCap = 'round';
          p.beginPath();
          p.moveTo(-46, 2);
          p.quadraticCurveTo(-34, 5, -22, 3);
          p.stroke();
          p.beginPath();
          p.moveTo(-42, 8);
          p.quadraticCurveTo(-30, 10, -18, 8);
          p.stroke();
        },
      },
    );
    // butt pad
    shape(c, (p) => traceRound(p, -64, -6, 8, 22, 3.4), {
      fill: '#2c2520',
      ink: PAL.ink,
      lw: 3.6,
      inside: (p) => {
        p.strokeStyle = rgba('#68797a', 0.8);
        p.lineWidth = 1.8;
        for (let i = 0; i < 4; i += 1) {
          p.beginPath();
          p.moveTo(-62, -2 + i * 4.4);
          p.lineTo(-58, -2 + i * 4.4);
          p.stroke();
        }
      },
    });
    // receiver
    shape(c, (p) => traceSmooth(p, [[-4, -9], [12, -12], [27, -10], [31, -4], [29, 5], [20, 9], [4, 9], [-4, 5]], true), {
      fill: '#3a4749',
      ink: PAL.ink,
      lw: 4.6,
      drop: { dx: 1.6, dy: 2.6, color: rgba(PAL.ink, 0.42) },
      inside: (p) => {
        p.fillStyle = rgba('#8a9996', 0.95);
        p.beginPath();
        p.ellipse(12, -9, 14, 2.4, 0, 0, Math.PI * 2);
        p.fill();
        p.fillStyle = rgba('#101719', 0.9);
        p.beginPath();
        p.roundRect(8, -3, 12, 5.4, 2);
        p.fill();
        p.fillStyle = rgba('#5c6f6c', 0.95);
        p.beginPath();
        p.roundRect(22, -6.4, 6, 7, 2);
        p.fill();
      },
    });
    // bolt handle
    shape(c, (p) => traceTube(p, [[12, -9], [20, -17], [26, -16]], [2.8, 2.4, 2.4], 5), { fill: '#8a9996', ink: PAL.ink, lw: 3 });
    shape(c, (p) => traceBlob(p, 27, -16, 4.2, 4.2, 2, 0.08, 8), { fill: '#d4ded8', ink: PAL.ink, lw: 2.6 });
    // trigger guard + trigger
    shape(c, (p) => traceTube(p, [[3, 9], [10, 16], [19, 11]], [2.8, 2.8, 2.4], 5), { fill: '#3a4749', ink: PAL.ink, lw: 3.2 });
    shape(c, (p) => traceTube(p, [[10, 7], [11, 14]], [2.4, 1.8], 4), { fill: '#8a9996', ink: PAL.ink, lw: 2.6 });
    // dart magazine with amber ampoules
    shape(c, (p) => traceRound(p, 13, 4, 18, 10, 3), {
      fill: '#2c3436',
      ink: PAL.ink,
      lw: 3.2,
      inside: (p) => {
        for (let i = 0; i < 3; i += 1) {
          p.fillStyle = i === 1 ? PAL.tealWet : PAL.amber;
          p.beginPath();
          p.roundRect(3 + i * 5.2, 2.4, 3.8, 5.6, 1.6);
          p.fill();
        }
      },
    });
    // wooden fore-end
    shape(c, (p) => traceTube(p, [[22, 2], [42, 0], [58, -1]], [8.4, 7.4, 6.4], 8), {
      fill: '#8a5a35',
      ink: PAL.ink,
      lw: 4.4,
      inside: (p) => {
        p.strokeStyle = rgba('#c98a4e', 0.95);
        p.lineWidth = 2.8;
        p.lineCap = 'round';
        p.beginPath();
        p.moveTo(25, -3.6);
        p.quadraticCurveTo(40, -5.4, 55, -5.4);
        p.stroke();
        p.strokeStyle = rgba('#4a2c16', 0.85);
        p.lineWidth = 2;
        p.beginPath();
        p.moveTo(27, 5);
        p.quadraticCurveTo(40, 4.6, 54, 3);
        p.stroke();
        // checkering
        p.strokeStyle = rgba('#3a2414', 0.8);
        p.lineWidth = 1.4;
        for (let i = 0; i < 4; i += 1) {
          p.beginPath();
          p.moveTo(32 + i * 5, -3);
          p.lineTo(35 + i * 5, 3);
          p.stroke();
        }
      },
    });
    // barrel
    shape(c, (p) => traceTube(p, [[26, -5], [52, -5.4], [76, -6]], [5.2, 4.6, 4], 8), {
      fill: '#4b5c59',
      ink: PAL.ink,
      lw: 4.2,
      inside: (p) => {
        p.strokeStyle = rgba('#d4ded8', 0.9);
        p.lineWidth = 2.4;
        p.lineCap = 'round';
        p.beginPath();
        p.moveTo(28, -7.8);
        p.lineTo(74, -8.4);
        p.stroke();
        p.strokeStyle = rgba('#1c2725', 0.9);
        p.lineWidth = 2;
        p.beginPath();
        p.moveTo(28, -2.6);
        p.lineTo(74, -3.4);
        p.stroke();
      },
    });
    // muzzle collar + front sight
    shape(c, (p) => traceRound(p, 74, -11, 7, 11, 3), { fill: '#68797a', ink: PAL.ink, lw: 3.2 });
    shape(c, (p) => tracePoly(p, [[69, -10], [72, -16], [75, -15], [75, -10]], true), { fill: '#68797a', ink: PAL.ink, lw: 2.6 });
    // scope
    shape(c, (p) => traceRound(p, 34, -20, 22, 9, 4), { fill: '#68797a', ink: PAL.ink, lw: 3.4 });
    shape(c, (p) => traceRound(p, 54, -21, 6, 11, 3), { fill: '#3a4749', ink: PAL.ink, lw: 2.8 });
    shape(c, (p) => traceRound(p, 30, -20, 6, 9, 2.6), { fill: '#3a4749', ink: PAL.ink, lw: 2.8 });
    shape(c, (p) => traceRound(p, 39, -14, 6, 7, 2), { fill: '#3a4749', ink: PAL.ink, lw: 2.4 });
    shape(c, (p) => traceRound(p, 50, -14, 6, 7, 2), { fill: '#3a4749', ink: PAL.ink, lw: 2.4 });
    ctx.fillStyle = rgba(PAL.amber, 0.9);
    ctx.beginPath();
    ctx.ellipse(58.6, -15.6, 1.8, 3.8, 0, 0, Math.PI * 2);
    ctx.fill();
    strokeLine(c, [[36, -19], [52, -19]], { color: rgba(PAL.cream, 0.85), lw: 2.2 });
    // leather sling loop under the stock
    shape(c, (p) => traceTube(p, [[-36, 14], [-28, 22], [-14, 18]], [2.8, 2.8, 2.4], 5), { fill: '#3a2c1e', ink: PAL.ink, lw: 2.8 });
    // warm rim
    strokeLine(c, [[28, -8.6], [50, -9], [72, -9.6]], { color: rgba(PAL.amberLight, 0.85), lw: 2.4 });

    if (frame === 'attack') {
      muzzleFlash(c, 82, -5, 0.02, 8.6, 7, 'gun');
      // flying tranquiliser dart + tracer
      strokeLine(c, [[84, -4], [94, -6]], { color: rgba(PAL.amberLight, 0.85), lw: 3 });
      shape(c, (p) => traceSmooth(p, [[90, -9.4], [97, -11], [101, -10], [97.6, -7.6], [91, -6.8]], true), {
        fill: '#d4ded8',
        ink: PAL.ink,
        lw: 2.4,
      });
      shape(c, (p) => traceBlob(p, 102, -10, 3.2, 3.2, 3, 0.12, 8), { fill: PAL.amber, ink: PAL.ink, lw: 2 });
      shape(c, (p) => tracePoly(c, [[88, -9], [84, -11.4], [86.6, -6]], true), { fill: PAL.tealWet, ink: PAL.ink, lw: 2 });
      smokeTrail(c, 80, -5, 4, 7, Math.PI + 0.2, 5.6, 5, '#c9c3ab');
      // recoil puffs behind the butt
      whoosh(c, [[-46, -4], [-58, -8]], PAL.amberLight, 3.2, 0.75);
      for (let i = 0; i < 4; i += 1) sparkle(c, 88 + i * 2.6, -8 + (i % 2 ? 6 : -8), 3, i % 2 ? PAL.gold : PAL.white, 0.95);
    }
  });
}

const MUL_IDLE: Pose = basePose({
  hip: [140, 204],
  lean: 0.02,
  headOff: [1, 0],
  headRot: 0.0,
  backElbow: [104, 174],
  backHand: [132, 212],
  frontElbow: [186, 168],
  frontHand: [180, 190],
  backKnee: [118, 262],
  backAnkle: [114, 316],
  frontKnee: [164, 260],
  frontAnkle: [170, 316],
  expr: 'focus',
  weaponRot: -0.35,
});

const MUL_MOVE: Pose = {
  hip: [138, 208],
  lean: 0.22,
  headOff: [0, -2],
  headRot: -0.06,
  backElbow: [104, 154],
  backHand: [86, 180],
  frontElbow: [192, 158],
  frontHand: [206, 168],
  backKnee: [112, 256],
  backAnkle: [86, 292],
  frontKnee: [188, 258],
  frontAnkle: [208, 304],
  backFootRot: 0.92,
  frontFootRot: 0.16,
  expr: 'determined',
  weaponRot: -0.5,
};

const MUL_ATTACK: Pose = {
  hip: [139, 209],
  lean: 0.16,
  headOff: [0, -2],
  headRot: -0.03,
  backElbow: [144, 172],
  backHand: [208, 160],
  frontElbow: [191, 178],
  frontHand: [170, 168],
  backKnee: [108, 266],
  backAnkle: [82, 301],
  frontKnee: [184, 263],
  frontAnkle: [202, 317],
  backFootRot: 0.78,
  frontFootRot: 0.04,
  expr: 'grit',
  weaponRot: -0.1,
};

const MUL_HURT: Pose = {
  hip: [135, 210],
  lean: -0.14,
  headOff: [-5, 2],
  headRot: -0.12,
  backElbow: [100, 168],
  backHand: [84, 190],
  frontElbow: [188, 172],
  frontHand: [198, 192],
  backKnee: [114, 264],
  backAnkle: [102, 316],
  frontKnee: [176, 262],
  frontAnkle: [190, 307],
  backFootRot: 0.06,
  frontFootRot: 0.24,
  expr: 'hurt',
  weaponRot: 0.34,
};

const muldoonCfg: HumanCfg = {
  lw: 5.9,
  sleeve: { ...MUL_SHIRT, cuff: '#83693d' },
  trousers: { ...MUL_TROUSERS, patch: true },
  boots: MUL_BOOTS,
  skin: MUL_SKIN,
  torso: muldoonTorso,
  head: muldoonHead,
  weapon: drawMuldoonWeapon,
  afterWeapon: (ctx, pose, frame, pts) => {
    // far hand visibly supporting the rifle (over the wood)
    if (frame === 'attack') {
      // support hand on the fore-end
      const p = localPoint(pose.frontHand, pose.weaponRot, 46, -3);
      drawHand(ctx, p, 0.2, MUL_SKIN, true, 5.9, 'grip');
    } else if (frame === 'move') {
      // carried one-handed; keep the off-hand as a pump fist
      drawHand(ctx, pose.backHand, 0.5, MUL_SKIN, true, 5.9, 'fist');
    } else if (frame === 'idle') {
      const p = localPoint(pose.frontHand, pose.weaponRot, -48, 8);
      drawHand(ctx, p, -0.2, MUL_SKIN, true, 5.9, 'grip');
    } else {
      drawHand(ctx, pose.backHand, 0.4, MUL_SKIN, true, 5.9, 'fist');
    }
    void pts;
  },
};

function drawMuldoonFrame(ctx: CanvasRenderingContext2D, frame: FrameKind): void {
  const pose = frame === 'idle' ? MUL_IDLE : frame === 'move' ? MUL_MOVE : frame === 'attack' ? MUL_ATTACK : MUL_HURT;
  if (frame === 'move') {
    speedLines(ctx, 98, 190, 60, 5, Math.PI, 31, PAL.fog, 0.5, 38);
    dustPuff(ctx, 90, 304, 16, 26);
  }
  if (frame === 'attack') {
    glowSpot(ctx, 232, 152, 46, '#ffcf6b', 0.36);
    motionArc(ctx, 190, 170, 82, -0.42, 0.02, 15, PAL.amber, { alpha: 0.6 });
    speedLines(ctx, 92, 180, 50, 4, Math.PI, 33, PAL.fog, 0.45, 34);
    dustPuff(ctx, 78, 312, 16, 28);
    dustPuff(ctx, 204, 324, 13, 30);
  }
  drawBaseHuman(ctx, muldoonCfg, pose, frame);
  if (frame === 'hurt') {
    impactBurst(ctx, 186, 148, 19, 12, 'hurt', 9);
    shards(ctx, 182, 150, 6, 36, 34, [PAL.alarm, PAL.ember, PAL.gold], 2.7, 2.4);
    speedLines(ctx, 264, 170, 44, 4, Math.PI, 35, PAL.alarmLight, 0.65, 32);
  }
}


/* ================================================================== */
/* NPCs — Tim, Lex, and the injured security guard                     */
/* ================================================================== */

function buildNpcSprite(w: number, h: number, seedName: string, scale: number, draw: (ctx: CanvasRenderingContext2D) => void): SpriteArt {
  return canvasSprite(w, h, 0.5, 0.92, (ctx, cw, ch) => {
    ctx.save();
    // centre the 280×360 stage horizontally and rest the boots on the anchor
    ctx.translate(cw / 2 - 140 * scale, ch * 0.92 - 331 * scale);
    ctx.scale(scale, scale);
    draw(ctx);
    ctx.restore();
    paperFinish(ctx, cw, ch, { grain: 0.46, fibre: 0.36, specks: 14, seed: hashSeed(seedName), bottomShade: 0.14 });
  });
}

/* ---- Tim: amber windbreaker, baseball cap, backpack, flashlight ---- */
const TIM_SKIN: SkinRamp = { base: '#e6b48c', light: '#fbd6b2', shade: '#b9805a', deep: '#77513a' };

function timTorso(ctx: CanvasRenderingContext2D, _pose: Pose, _frame: FrameKind): void {
  const J = { base: '#e0a63c', light: '#ffd166', shade: '#b07424', deep: '#6e4514' };
  // backpack behind
  shape(
    ctx,
    (c) => traceSmooth(c, [[-48, -36], [-34, -44], [-20, -42], [-14, -28], [-16, 2], [-26, 16], [-42, 16], [-52, 4], [-54, -18]], true),
    {
      fill: '#b5502e',
      ink: PAL.ink,
      lw: 5,
      drop: { dx: 2, dy: 4, color: rgba(PAL.ink, 0.42) },
      inside: (c) => {
        c.fillStyle = rgba('#7c2f1c', 0.9);
        c.beginPath();
        c.ellipse(-44, 2, 10, 14, 0.1, 0, Math.PI * 2);
        c.fill();
        c.fillStyle = rgba('#f0a25e', 0.9);
        c.beginPath();
        c.ellipse(-38, -34, 10, 5, -0.2, 0, Math.PI * 2);
        c.fill();
        // front pocket
        c.fillStyle = '#8a3b22';
        c.beginPath();
        c.roundRect(-46, -10, 21, 18, 4);
        c.fill();
        c.strokeStyle = PAL.ink;
        c.lineWidth = 2.6;
        c.stroke();
        c.fillStyle = PAL.amberLight;
        c.beginPath();
        c.arc(-35.5, -10, 2.6, 0, Math.PI * 2);
        c.fill();
        c.strokeStyle = PAL.ink;
        c.lineWidth = 1.8;
        c.stroke();
      },
    },
  );
  // backpack strap over shoulder
  // windbreaker body (kid proportions, boxy)
  const body: Pt[] = [
    [-29, 6], [-34, -16], [-37, -42], [-35, -66], [-29, -80], [-17, -88], [-3, -91],
    [11, -90], [25, -85], [34, -74], [38, -58], [37, -38], [32, -18], [28, 2],
    [24, 12], [8, 14], [-10, 13], [-24, 11],
  ];
  shape(ctx, (c) => traceSmooth(c, body, true), {
    fill: J.base,
    ink: PAL.ink,
    lw: 5.8,
    drop: { dx: 2.5, dy: 4, color: rgba(PAL.ink, 0.42) },
    inside: (c) => {
      c.fillStyle = rgba(J.shade, 0.9);
      c.beginPath();
      c.moveTo(-38, -52);
      c.quadraticCurveTo(-26, -44, -24, -18);
      c.quadraticCurveTo(-23, 4, -28, 13);
      c.lineTo(-38, 8);
      c.closePath();
      c.fill();
      c.globalAlpha = 0.35;
      c.fillStyle = halftone(c, J.deep, 8, 1.8, 0.35);
      c.fillRect(-40, -92, 32, 106);
      c.globalAlpha = 1;
      c.fillStyle = rgba(J.light, 0.85);
      c.beginPath();
      c.moveTo(20, -84);
      c.quadraticCurveTo(36, -74, 38, -54);
      c.quadraticCurveTo(34, -44, 27, -48);
      c.quadraticCurveTo(21, -64, 20, -84);
      c.closePath();
      c.fill();
      c.strokeStyle = rgba(J.deep, 0.9);
      c.lineWidth = 3;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(34, -42);
      c.quadraticCurveTo(28, -30, 30, -18);
      c.stroke();
      c.beginPath();
      c.moveTo(-28, -52);
      c.quadraticCurveTo(-20, -38, -22, -24);
      c.stroke();
    },
  });
  // cream tee in the open zip
  shape(ctx, (c) => traceSmooth(c, [[4, -89], [16, -87], [22, -76], [19, -62], [11, -56], [3, -66], [-1, -82]], true), {
    fill: '#f4e9cf',
    ink: PAL.ink,
    lw: 3.6,
    inside: (c) => {
      c.fillStyle = rgba('#cbb78d', 0.9);
      c.beginPath();
      c.ellipse(9, -72, 7, 9, 0.1, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = PAL.rust;
      c.beginPath();
      c.roundRect(2, -68, 15, 5, 2);
      c.fill();
    },
  });
  // collar / hood behind neck
  shape(ctx, (c) => traceSmooth(c, [[-18, -86], [-26, -94], [-14, -100], [-2, -92], [-4, -82], [-12, -80]], true), {
    fill: J.shade,
    ink: PAL.ink,
    lw: 4.2,
    drop: { dx: 1.4, dy: 2.4, color: rgba(PAL.ink, 0.4) },
  });
  shape(ctx, (c) => traceSmooth(c, [[8, -90], [22, -86], [28, -76], [22, -68], [12, -73], [6, -82]], true), {
    fill: J.light,
    ink: PAL.ink,
    lw: 4,
    drop: { dx: 1.4, dy: 2.4, color: rgba(PAL.ink, 0.4) },
  });
  // zipper + reflective strip
  seam(ctx, [[17, -66], [21, -44], [24, -22], [25, 2]], rgba(J.deep, 0.95), 2.6);
  shape(ctx, (c) => traceSmooth(c, [[-36, -22], [-8, -18], [20, -19], [35, -23], [35, -14], [20, -10], [-8, -9], [-36, -13]], true), {
    fill: '#f4e9cf',
    ink: PAL.ink,
    lw: 3,
    inside: (c) => {
      c.fillStyle = rgba('#ffd166', 0.95);
      c.fillRect(-32, -20, 64, 3.4);
      c.fillStyle = rgba('#cbb78d', 0.9);
      c.fillRect(-32, -14.6, 64, 2.6);
    },
  });
  // zipper pull
  shape(ctx, (c) => traceRound(c, 17, -68, 9, 12, 3), { fill: PAL.steel, ink: PAL.ink, lw: 2.6 });
  // strap over the shoulder
  shape(ctx, (c) => traceTube(c, [[-20, -86], [-10, -64], [-2, -42], [4, -22]], [5.4, 5.2, 5, 4.8], 6), {
    fill: '#8a3b22',
    ink: PAL.ink,
    lw: 3.2,
    inside: (c) => {
      c.strokeStyle = rgba('#f0a25e', 0.8);
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(-18, -82);
      c.quadraticCurveTo(-2, -52, 3, -26);
      c.stroke();
    },
  });
  shape(ctx, (c) => traceRound(c, -8, -58, 11, 10, 2.6), { fill: PAL.brass, ink: PAL.ink, lw: 2.6 });
  // hem + small pocket
  pocket(ctx, 12, -44, 17, 17, J.base, J.shade, J.light, 3);
  // warm rim
  strokeLine(ctx, [[27, -82], [35, -70], [38, -52], [36, -34]], { color: rgba(PAL.amberLight, 0.9), lw: 3 });
}

function timHead(ctx: CanvasRenderingContext2D, _pose: Pose, _frame: FrameKind): void {
  ctx.save();
  ctx.scale(1.09, 1.09);
  // hair tufts at the back / sideburn
  shape(ctx, (c) => traceSmooth(c, [[-28, -22], [-22, -12], [-18, 4], [-11, 8], [-7, 0], [-10, -14], [-18, -26]], true), {
    fill: '#6b4a2e',
    ink: PAL.ink,
    lw: 4.2,
  });
  drawFace(ctx, {
    skin: TIM_SKIN,
    expr: 'determined',
    brow: '#6b4a2e',
    hatShadow: 0.42,
  });
  // freckles
  ctx.save();
  ctx.fillStyle = rgba('#a86f4f', 0.75);
  for (const [fx, fy] of [[10, 7], [15, 9], [20, 7], [13, 12], [18, 13]] as const) {
    ctx.beginPath();
    ctx.arc(fx, fy, 1.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  // baseball cap — teal crown, amber brim
  const cap: Pt[] = [
    [-30, -26], [-29, -42], [-20, -53], [-5, -58], [10, -57], [22, -50], [29, -39], [31, -28],
    [18, -27], [4, -28], [-8, -26], [-20, -25],
  ];
  shape(ctx, (c) => traceSmooth(c, cap, true), {
    fill: '#2f6b63',
    ink: PAL.ink,
    lw: 5,
    drop: { dx: 1.8, dy: 3.2, color: rgba(PAL.ink, 0.42) },
    inside: (c) => {
      c.fillStyle = rgba('#1c443f', 0.9);
      c.beginPath();
      c.moveTo(-30, -26);
      c.quadraticCurveTo(-30, -46, -10, -56);
      c.lineTo(0, -57);
      c.quadraticCurveTo(-16, -46, -14, -26);
      c.closePath();
      c.fill();
      c.strokeStyle = rgba('#7fb3a6', 0.95);
      c.lineWidth = 3.6;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(-20, -48);
      c.quadraticCurveTo(-6, -55, 8, -52);
      c.stroke();
      // seams
      c.strokeStyle = rgba('#1c443f', 0.9);
      c.lineWidth = 2.4;
      c.beginPath();
      c.moveTo(2, -56);
      c.quadraticCurveTo(6, -44, 6, -30);
      c.stroke();
      // cap button
      c.fillStyle = PAL.amber;
      c.strokeStyle = PAL.ink;
      c.lineWidth = 2.4;
      c.beginPath();
      c.arc(2, -57, 3.6, 0, Math.PI * 2);
      c.fill();
      c.stroke();
    },
  });
  // amber brim, swept forward
  shape(
    ctx,
    (c) => traceSmooth(c, [[12, -36], [34, -38], [56, -30], [63, -22], [55, -16], [38, -20], [22, -26], [10, -29]], true),
    {
      fill: '#f2b33d',
      ink: PAL.ink,
      lw: 5,
      drop: { dx: 2, dy: 3.6, color: rgba(PAL.ink, 0.44) },
      inside: (c) => {
        c.fillStyle = rgba('#c8781e', 0.9);
        c.beginPath();
        c.moveTo(14, -29);
        c.quadraticCurveTo(34, -25, 58, -19);
        c.lineTo(63, -22);
        c.quadraticCurveTo(38, -33, 12, -35);
        c.closePath();
        c.fill();
        c.strokeStyle = rgba('#ffe08a', 0.95);
        c.lineWidth = 3.4;
        c.lineCap = 'round';
        c.beginPath();
        c.moveTo(26, -34);
        c.quadraticCurveTo(42, -32, 56, -25);
        c.stroke();
      },
    },
  );
  // little tuft escaping the cap at the front
  shape(ctx, (c) => traceSmooth(c, [[22, -34], [30, -30], [33, -22], [27, -20], [23, -26], [18, -29]], true), {
    fill: '#6b4a2e',
    ink: PAL.ink,
    lw: 3.4,
  });
  ctx.restore();
}

function drawFlashlight(
  ctx: CanvasRenderingContext2D,
  hand: Pt,
  rot: number,
  frame: FrameKind,
  glowColor = '#ffd166',
): void {
  withHand(ctx, hand, rot, (c) => {
    // body
    shape(c, (p) => traceTube(p, [[-10, 1], [10, 0], [28, 0]], [6.4, 6.8, 7.6], 7), {
      fill: '#3a4749',
      ink: PAL.ink,
      lw: 4.4,
      inside: (p) => {
        p.strokeStyle = rgba('#8a9996', 0.95);
        p.lineWidth = 2.6;
        p.lineCap = 'round';
        p.beginPath();
        p.moveTo(-8, -2.6);
        p.quadraticCurveTo(10, -4.2, 26, -3.4);
        p.stroke();
        p.strokeStyle = rgba('#101719', 0.9);
        p.lineWidth = 2.2;
        p.beginPath();
        p.moveTo(-6, 3.6);
        p.lineTo(24, 3.8);
        p.stroke();
        // grip ridges
        p.strokeStyle = rgba(PAL.ink, 0.9);
        p.lineWidth = 2;
        for (let i = 0; i < 3; i += 1) {
          p.beginPath();
          p.moveTo(-4 + i * 5, -5);
          p.lineTo(-4 + i * 5, 5);
          p.stroke();
        }
        // amber switch
        p.fillStyle = PAL.amber;
        p.beginPath();
        p.roundRect(4, -8, 9, 4.6, 2);
        p.fill();
        p.strokeStyle = PAL.ink;
        p.lineWidth = 1.8;
        p.stroke();
      },
    });
    // head ring
    shape(c, (p) => traceRound(p, 27, -10.4, 9, 20.8, 4), {
      fill: '#68797a',
      ink: PAL.ink,
      lw: 4,
      inside: (p) => {
        p.fillStyle = rgba('#d4ded8', 0.95);
        p.beginPath();
        p.roundRect(2, 2.4, 5, 12, 2);
        p.fill();
      },
    });
    // glowing lens
    const g = radial(c, 38, 0, 1, 16, [
      [0, rgba(PAL.white, 0.98)],
      [0.4, rgba(glowColor, 0.9)],
      [1, rgba(glowColor, 0)],
    ]);
    c.save();
    c.globalCompositeOperation = 'lighter';
    c.fillStyle = g;
    c.beginPath();
    c.arc(38, 0, 16, 0, Math.PI * 2);
    c.fill();
    c.restore();
    shape(c, (p) => traceBlob(p, 36.4, 0, 4.6, 8.2, 3, 0.08, 8), { fill: PAL.gold, ink: PAL.ink, lw: 2.6 });
    ctx.fillStyle = PAL.white;
    ctx.beginPath();
    ctx.ellipse(36.6, -1.6, 2.2, 4.2, 0, 0, Math.PI * 2);
    ctx.fill();
    if (frame === 'idle') {
      sparkle(c, 46, -8, 4.4, PAL.white, 0.9);
    }
  });
}

function timCfg(): HumanCfg {
  return {
    lw: 5.8,
    sleeve: { base: '#e0a63c', light: '#ffd166', shade: '#b07424', deep: '#6e4514', cuff: '#b07424' },
    trousers: { base: '#6f7a46', light: '#98a368', shade: '#4c5530', deep: '#2c321b' },
    boots: { base: '#3f6f7a', light: '#7fb3b6', shade: '#274a54', sole: '#f4e9cf' },
    skin: TIM_SKIN,
    torso: timTorso,
    head: timHead,
    weapon: (ctx, hand, rot, _pose, frame) => drawFlashlight(ctx, hand, rot, frame),
  };
}

function drawTim(ctx: CanvasRenderingContext2D): void {
  const pose = basePose({
    hip: [140, 208],
    lean: 0.03,
    headOff: [2, 0],
    headRot: 0.02,
    backElbow: [104, 174],
    backHand: [122, 204],
    frontElbow: [180, 176],
    frontHand: [194, 196],
    backKnee: [124, 266],
    backAnkle: [122, 316],
    frontKnee: [160, 264],
    frontAnkle: [166, 316],
    expr: 'determined',
    weaponRot: 0.22,
  });
  drawBaseHuman(ctx, timCfg(), pose, 'idle');
}

/* ---- Lex: teal rain jacket, auburn ponytail, walkie-talkie ---------- */
const LEX_SKIN: SkinRamp = { base: '#e8b992', light: '#fbd8b8', shade: '#bb8560', deep: '#7b543c' };
const LEX_HAIR = { base: '#a8542c', light: '#e08a4c', shade: '#74361c', deep: '#4a2010' };

function lexTorso(ctx: CanvasRenderingContext2D, _pose: Pose, _frame: FrameKind): void {
  const J = { base: '#3f6f7a', light: '#74a8ac', shade: '#274a54', deep: '#16303a' };
  // small cream satchel behind
  shape(
    ctx,
    (c) => traceSmooth(c, [[-48, -14], [-37, -20], [-25, -16], [-20, -2], [-24, 14], [-37, 20], [-49, 14], [-53, 0]], true),
    {
      fill: '#d9c9a4',
      ink: PAL.ink,
      lw: 4.8,
      drop: { dx: 2, dy: 3.6, color: rgba(PAL.ink, 0.42) },
      inside: (c) => {
        c.fillStyle = rgba('#a89268', 0.85);
        c.beginPath();
        c.ellipse(-44, 10, 10, 7, 0.3, 0, Math.PI * 2);
        c.fill();
        c.fillStyle = rgba('#f4e9cf', 0.9);
        c.beginPath();
        c.ellipse(-40, -12, 11, 4.6, -0.2, 0, Math.PI * 2);
        c.fill();
        c.fillStyle = PAL.rust;
        c.beginPath();
        c.roundRect(-42, -2, 13, 9, 2.4);
        c.fill();
        c.strokeStyle = PAL.ink;
        c.lineWidth = 2;
        c.stroke();
      },
    },
  );
  // rain jacket body
  const body: Pt[] = [
    [-29, 6], [-34, -16], [-37, -42], [-35, -66], [-29, -80], [-17, -88], [-3, -91],
    [11, -90], [25, -85], [34, -74], [38, -58], [37, -38], [32, -18], [29, 2],
    [25, 13], [8, 15], [-10, 14], [-24, 12],
  ];
  shape(ctx, (c) => traceSmooth(c, body, true), {
    fill: J.base,
    ink: PAL.ink,
    lw: 5.8,
    drop: { dx: 2.5, dy: 4, color: rgba(PAL.ink, 0.42) },
    inside: (c) => {
      c.fillStyle = rgba(J.shade, 0.9);
      c.beginPath();
      c.moveTo(-38, -52);
      c.quadraticCurveTo(-26, -44, -24, -18);
      c.quadraticCurveTo(-23, 4, -28, 14);
      c.lineTo(-38, 8);
      c.closePath();
      c.fill();
      c.globalAlpha = 0.35;
      c.fillStyle = halftone(c, J.deep, 8, 1.8, 0.35);
      c.fillRect(-40, -92, 32, 108);
      c.globalAlpha = 1;
      c.fillStyle = rgba(J.light, 0.88);
      c.beginPath();
      c.moveTo(20, -84);
      c.quadraticCurveTo(36, -74, 38, -54);
      c.quadraticCurveTo(34, -44, 27, -48);
      c.quadraticCurveTo(21, -64, 20, -84);
      c.closePath();
      c.fill();
      // wet shine streaks
      c.strokeStyle = rgba('#d9f0e8', 0.8);
      c.lineWidth = 2.8;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(31, -78);
      c.quadraticCurveTo(37, -68, 37, -58);
      c.stroke();
      c.beginPath();
      c.moveTo(-32, -58);
      c.quadraticCurveTo(-28, -46, -29, -34);
      c.stroke();
      c.strokeStyle = rgba(J.deep, 0.9);
      c.lineWidth = 2.8;
      c.beginPath();
      c.moveTo(33, -42);
      c.quadraticCurveTo(28, -30, 30, -18);
      c.stroke();
      c.beginPath();
      c.moveTo(-26, -30);
      c.quadraticCurveTo(-20, -20, -22, -8);
      c.stroke();
    },
  });
  // hood folded behind the neck
  shape(ctx, (c) => traceSmooth(c, [[-22, -86], [-34, -92], [-30, -102], [-14, -102], [2, -94], [8, -86], [-4, -82], [-14, -80]], true), {
    fill: J.shade,
    ink: PAL.ink,
    lw: 4.4,
    drop: { dx: 1.4, dy: 2.6, color: rgba(PAL.ink, 0.42) },
    inside: (c) => {
      c.strokeStyle = rgba(J.light, 0.85);
      c.lineWidth = 2.6;
      c.beginPath();
      c.moveTo(-28, -94);
      c.quadraticCurveTo(-14, -98, 0, -92);
      c.stroke();
    },
  });
  // jacket collar
  shape(ctx, (c) => traceSmooth(c, [[8, -91], [23, -87], [30, -77], [23, -68], [12, -73], [6, -82]], true), {
    fill: J.light,
    ink: PAL.ink,
    lw: 4,
    drop: { dx: 1.4, dy: 2.4, color: rgba(PAL.ink, 0.4) },
    inside: (c) => {
      c.strokeStyle = rgba(J.deep, 0.9);
      c.lineWidth = 2.2;
      c.beginPath();
      c.moveTo(14, -84);
      c.quadraticCurveTo(22, -78, 25, -72);
      c.stroke();
    },
  });
  // cream tee in the open zip
  shape(ctx, (c) => traceSmooth(c, [[3, -89], [15, -87], [21, -76], [18, -62], [10, -56], [2, -66], [-2, -82]], true), {
    fill: '#f4e9cf',
    ink: PAL.ink,
    lw: 3.6,
    inside: (c) => {
      c.fillStyle = rgba('#cbb78d', 0.9);
      c.beginPath();
      c.ellipse(8, -72, 7, 9, 0.1, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = J.base;
      c.beginPath();
      c.roundRect(0, -67, 16, 5, 2);
      c.fill();
    },
  });
  // toggles down the front
  seam(ctx, [[17, -66], [21, -44], [24, -22], [25, 2]], rgba(J.deep, 0.95), 2.6);
  for (let i = 0; i < 5; i += 1) {
    shape(ctx, (c) => traceRound(c, 17.2 + i * 1.5, -62 + i * 13.6, 7.2, 4.6, 2.2), { fill: '#d9c9a4', ink: PAL.ink, lw: 2.2 });
  }
  // reflective pocket strips
  shape(ctx, (c) => traceSmooth(c, [[11, -44], [30, -44], [31, -22], [12, -22]], true), {
    fill: J.shade,
    ink: PAL.ink,
    lw: 3,
    inside: (c) => {
      c.fillStyle = '#f4e9cf';
      c.beginPath();
      c.roundRect(3, 4, 15, 5, 2);
      c.fill();
      c.fillStyle = PAL.amber;
      c.beginPath();
      c.roundRect(3, 12, 15, 4, 2);
      c.fill();
    },
  });
  // drawstring at the hem
  shape(ctx, (c) => traceSmooth(c, [[-26, 6], [-4, 10], [18, 9], [28, 5], [28, 12], [18, 16], [-4, 17], [-26, 13]], true), {
    fill: J.shade,
    ink: PAL.ink,
    lw: 3.2,
  });
  // small camera hanging from the neck
  shape(ctx, (c) => traceRound(c, 8, -68, 16, 12, 3), {
    fill: '#2c3436',
    ink: PAL.ink,
    lw: 2.8,
    inside: (c) => {
      c.fillStyle = '#8a9996';
      c.beginPath();
      c.arc(8, 6, 4.2, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = PAL.ink;
      c.lineWidth = 1.8;
      c.stroke();
      c.fillStyle = PAL.tealWet;
      c.beginPath();
      c.arc(8, 6, 2.2, 0, Math.PI * 2);
      c.fill();
    },
  });
  // warm rim
  strokeLine(ctx, [[27, -82], [35, -70], [38, -52], [36, -34]], { color: rgba(PAL.amberLight, 0.9), lw: 3 });
}

function lexHead(ctx: CanvasRenderingContext2D, _pose: Pose, _frame: FrameKind): void {
  ctx.save();
  ctx.scale(1.08, 1.08);
  // high auburn ponytail swinging behind
  const tail: Pt[] = [
    [-22, -28], [-34, -42], [-50, -42], [-64, -30], [-70, -10], [-68, 12], [-60, 30],
  ];
  shape(ctx, (c) => traceTube(c, tail, [9, 11.5, 12, 11, 8.6, 5.6, 2.6], 9), {
    fill: LEX_HAIR.base,
    ink: PAL.ink,
    lw: 5,
    drop: { dx: 2, dy: 4, color: rgba(PAL.ink, 0.42) },
    inside: (c) => {
      c.save();
      c.globalAlpha = 0.8;
      c.strokeStyle = LEX_HAIR.shade;
      c.lineWidth = 6;
      c.lineCap = 'round';
      traceSmooth(c, tail.map((p, i) => [p[0] - [9, 11.5, 12, 11, 8.6, 5.6, 2.6][i] * 0.5, p[1] + [9, 11.5, 12, 11, 8.6, 5.6, 2.6][i] * 0.34] as Pt), false);
      c.stroke();
      c.restore();
      c.save();
      c.globalAlpha = 0.95;
      c.strokeStyle = LEX_HAIR.light;
      c.lineWidth = 4;
      c.lineCap = 'round';
      traceSmooth(c, tail.map((p, i) => [p[0] + [9, 11.5, 12, 11, 8.6, 5.6, 2.6][i] * 0.4, p[1] - [9, 11.5, 12, 11, 8.6, 5.6, 2.6][i] * 0.36] as Pt), false);
      c.stroke();
      c.restore();
      c.save();
      c.strokeStyle = rgba(LEX_HAIR.deep, 0.85);
      c.lineWidth = 2.2;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(-44, -44);
      c.quadraticCurveTo(-58, -34, -62, -18);
      c.stroke();
      c.restore();
    },
  });
  // amber scrunchie
  shape(ctx, (c) => traceBlob(c, -30, -38, 8.6, 7.4, 4, 0.12, 8), { fill: PAL.amber, ink: PAL.ink, lw: 3.2 });
  ctx.fillStyle = rgba(PAL.amberLight, 0.9);
  ctx.beginPath();
  ctx.ellipse(-32, -40, 3.6, 2, -0.4, 0, Math.PI * 2);
  ctx.fill();

  // hair cap
  const cap: Pt[] = [
    [-29, -20], [-27, -33], [-17, -42], [-3, -45], [10, -42], [21, -34], [26, -23],
    [15, -25], [5, -28], [-5, -24], [-9, -13], [-14, -4], [-22, -5], [-28, -11],
  ];
  shape(ctx, (c) => traceSmooth(c, cap, true), {
    fill: LEX_HAIR.base,
    ink: PAL.ink,
    lw: 4.8,
    drop: { dx: 1.6, dy: 3, color: rgba(PAL.ink, 0.42) },
    inside: (c) => {
      c.fillStyle = rgba(LEX_HAIR.shade, 0.85);
      c.beginPath();
      c.moveTo(-29, -20);
      c.quadraticCurveTo(-27, -34, -12, -42);
      c.lineTo(-2, -43);
      c.quadraticCurveTo(-14, -32, -15, -7);
      c.lineTo(-22, -5);
      c.closePath();
      c.fill();
      c.strokeStyle = rgba(LEX_HAIR.light, 0.95);
      c.lineWidth = 4;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(-16, -36);
      c.quadraticCurveTo(0, -42, 14, -35);
      c.stroke();
      c.strokeStyle = rgba(LEX_HAIR.deep, 0.8);
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(-22, -12);
      c.quadraticCurveTo(-16, -26, -4, -36);
      c.stroke();
    },
  });
  drawFace(ctx, {
    skin: LEX_SKIN,
    expr: 'determined',
    female: true,
    brow: '#74361c',
    lipColor: '#bd5f4c',
    hatShadow: 0.3,
  });
  // freckles
  ctx.save();
  ctx.fillStyle = rgba('#b07a58', 0.75);
  for (const [fx, fy] of [[10, 8], [15, 10], [20, 8]] as const) {
    ctx.beginPath();
    ctx.arc(fx, fy, 1.15, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  // side-swept fringe
  shape(ctx, (c) => traceSmooth(c, [[0, -36], [14, -38], [26, -30], [31, -19], [25, -12], [16, -17], [7, -25], [-3, -28]], true), {
    fill: LEX_HAIR.light,
    ink: PAL.ink,
    lw: 4.2,
    drop: { dx: 1.4, dy: 2.6, color: rgba(PAL.ink, 0.42) },
    inside: (c) => {
      c.strokeStyle = rgba(LEX_HAIR.shade, 0.9);
      c.lineWidth = 2.4;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(8, -32);
      c.quadraticCurveTo(20, -27, 25, -18);
      c.stroke();
    },
  });
  // loose strand and nape curl
  shape(ctx, (c) => traceSmooth(c, [[-16, -14], [-9, -8], [-7, 4], [-11, 12], [-14, 4], [-18, -6]], true), {
    fill: LEX_HAIR.base,
    ink: PAL.ink,
    lw: 3.4,
  });
  shape(ctx, (c) => traceSmooth(c, [[-27, -8], [-21, 5], [-14, 12], [-19, 14], [-26, 7], [-30, -4]], true), {
    fill: LEX_HAIR.base,
    ink: PAL.ink,
    lw: 3.4,
  });
  ctx.restore();
}

function drawWalkie(ctx: CanvasRenderingContext2D, hand: Pt, rot: number): void {
  withHand(ctx, hand, rot, (c) => {
    // body
    shape(c, (p) => traceRound(p, -8, -22, 20, 34, 4.4), {
      fill: '#3a4749',
      ink: PAL.ink,
      lw: 4.4,
      drop: { dx: 1.6, dy: 2.6, color: rgba(PAL.ink, 0.42) },
      inside: (p) => {
        p.fillStyle = rgba('#8a9996', 0.95);
        p.beginPath();
        p.roundRect(2, 2.4, 12, 5, 2);
        p.fill();
        p.fillStyle = '#101719';
        p.beginPath();
        p.roundRect(4, 3.8, 8, 2.2, 1);
        p.fill();
        p.fillStyle = rgba('#68797a', 0.95);
        for (let i = 0; i < 4; i += 1) {
          p.beginPath();
          p.roundRect(4, 12 + i * 3.4, 10, 1.8, 1);
          p.fill();
        }
        p.fillStyle = PAL.amber;
        p.beginPath();
        p.arc(5, -15, 2.2, 0, Math.PI * 2);
        p.fill();
        p.fillStyle = PAL.white;
        p.beginPath();
        p.arc(4.4, -15.6, 0.9, 0, Math.PI * 2);
        p.fill();
        p.fillStyle = PAL.alarm;
        p.beginPath();
        p.arc(11.4, -15, 1.7, 0, Math.PI * 2);
        p.fill();
        p.fillStyle = '#2c3436';
        p.beginPath();
        p.roundRect(4, -8, 9, 6, 1.6);
        p.fill();
      },
    });
    // antenna
    shape(c, (p) => traceTube(p, [[7, -22], [11, -40], [12, -50]], [2.8, 2.2, 1.8], 6), { fill: '#2c3436', ink: PAL.ink, lw: 3 });
    shape(c, (p) => traceBlob(p, 12, -52, 3.2, 3.2, 3, 0.1, 8), { fill: PAL.amber, ink: PAL.ink, lw: 2.2 });
    // side clip
    shape(c, (p) => traceRound(p, -11, -8, 5, 18, 2.4), { fill: '#68797a', ink: PAL.ink, lw: 2.6 });
    // signal arcs
    ctx.save();
    ctx.strokeStyle = rgba(PAL.gold, 0.9);
    ctx.lineWidth = 2.8;
    ctx.lineCap = 'round';
    for (let k = 1; k <= 2; k += 1) {
      ctx.beginPath();
      ctx.arc(13, -50, 6 + k * 5, -0.9, 0.5);
      ctx.stroke();
    }
    ctx.restore();
  });
}

function lexCfg(): HumanCfg {
  return {
    lw: 5.8,
    sleeve: { base: '#3f6f7a', light: '#74a8ac', shade: '#274a54', deep: '#16303a', cuff: '#274a54' },
    trousers: { base: '#6b4a3a', light: '#966c54', shade: '#483024', deep: '#2a1b14' },
    boots: { base: '#f4e9cf', light: '#ffffff', shade: '#cbb78d', sole: '#b5502e' },
    skin: LEX_SKIN,
    torso: lexTorso,
    head: lexHead,
    weapon: (ctx, hand, rot) => drawWalkie(ctx, hand, rot),
  };
}

function drawLex(ctx: CanvasRenderingContext2D): void {
  const pose = basePose({
    hip: [140, 209],
    lean: 0.03,
    headOff: [2, 0],
    headRot: 0.02,
    backElbow: [106, 160],
    backHand: [122, 196],
    frontElbow: [186, 166],
    frontHand: [202, 176],
    backKnee: [124, 266],
    backAnkle: [122, 316],
    frontKnee: [160, 264],
    frontAnkle: [166, 316],
    expr: 'determined',
    weaponRot: -0.5,
  });
  drawBaseHuman(ctx, lexCfg(), pose, 'idle');
}

/* ---- Guard: olive rain poncho, cap, arm in a sling, flashlight ------- */
const GUARD_SKIN: SkinRamp = { base: '#c9976d', light: '#ecc098', shade: '#966847', deep: '#5c3e2a' };

function guardTorso(ctx: CanvasRenderingContext2D, _pose: Pose, _frame: FrameKind): void {
  const P = { base: '#4f5c42', light: '#7a8965', shade: '#333e2c', deep: '#1c2418' };
  // poncho / rain cape body
  const body: Pt[] = [
    [-36, 6], [-42, -18], [-45, -48], [-42, -72], [-36, -86], [-22, -94], [-6, -96],
    [8, -94], [24, -90], [38, -82], [46, -62], [45, -40], [40, -18], [37, 4],
    [31, 16], [10, 20], [-12, 18], [-31, 13],
  ];
  shape(ctx, (c) => traceSmooth(c, body, true), {
    fill: P.base,
    ink: PAL.ink,
    lw: 5.8,
    drop: { dx: 2.5, dy: 4.5, color: rgba(PAL.ink, 0.42) },
    inside: (c) => {
      c.fillStyle = rgba(P.shade, 0.9);
      c.beginPath();
      c.moveTo(-45, -50);
      c.quadraticCurveTo(-32, -42, -28, -16);
      c.quadraticCurveTo(-27, 6, -33, 17);
      c.lineTo(-45, 8);
      c.closePath();
      c.fill();
      c.globalAlpha = 0.4;
      c.fillStyle = halftone(c, P.deep, 8, 1.8, 0.35);
      c.fillRect(-47, -98, 36, 118);
      c.globalAlpha = 1;
      // wet sheen
      c.fillStyle = rgba(P.light, 0.85);
      c.beginPath();
      c.moveTo(22, -88);
      c.quadraticCurveTo(40, -78, 44, -58);
      c.quadraticCurveTo(40, -47, 32, -52);
      c.quadraticCurveTo(25, -68, 22, -88);
      c.closePath();
      c.fill();
      c.strokeStyle = rgba('#d9f0e8', 0.85);
      c.lineWidth = 3;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(30, -82);
      c.quadraticCurveTo(41, -70, 42, -56);
      c.stroke();
      c.beginPath();
      c.moveTo(-34, -62);
      c.quadraticCurveTo(-28, -48, -30, -32);
      c.stroke();
      // rain droplets
      c.fillStyle = rgba('#cfe8e0', 0.8);
      for (const [dx, dy, rr] of [[38, -40, 2.4], [32, -22, 2], [20, -70, 1.8], [-26, -30, 2], [16, 6, 2.2]] as const) {
        c.beginPath();
        c.ellipse(dx, dy, rr * 0.7, rr * 1.4, 0.2, 0, Math.PI * 2);
        c.fill();
      }
      // folds
      c.strokeStyle = rgba(P.deep, 0.9);
      c.lineWidth = 3;
      c.beginPath();
      c.moveTo(34, -40);
      c.quadraticCurveTo(28, -28, 31, -14);
      c.stroke();
      c.beginPath();
      c.moveTo(-28, -36);
      c.quadraticCurveTo(-20, -22, -22, -6);
      c.stroke();
      c.beginPath();
      c.moveTo(30, -78);
      c.quadraticCurveTo(40, -68, 43, -52);
      c.stroke();
    },
  });
  // shoulder cape / hood collapsed at the back
  shape(ctx, (c) => traceSmooth(c, [[-30, -80], [-48, -74], [-56, -54], [-48, -36], [-36, -44], [-32, -64]], true), {
    fill: P.shade,
    ink: PAL.ink,
    lw: 4.6,
    drop: { dx: 2, dy: 3.2, color: rgba(PAL.ink, 0.42) },
    inside: (c) => {
      c.strokeStyle = rgba(P.light, 0.8);
      c.lineWidth = 2.6;
      c.beginPath();
      c.moveTo(-42, -70);
      c.quadraticCurveTo(-50, -58, -46, -44);
      c.stroke();
    },
  });
  // high collar / storm flap
  shape(ctx, (c) => traceSmooth(c, [[-10, -94], [-24, -88], [-26, -74], [-12, -66], [2, -72], [6, -88]], true), {
    fill: P.light,
    ink: PAL.ink,
    lw: 4.2,
    drop: { dx: 1.4, dy: 2.6, color: rgba(PAL.ink, 0.42) },
  });
  shape(ctx, (c) => traceSmooth(c, [[8, -95], [24, -91], [36, -82], [38, -70], [27, -66], [14, -74], [5, -84]], true), {
    fill: P.base,
    ink: PAL.ink,
    lw: 4.4,
    drop: { dx: 1.6, dy: 2.8, color: rgba(PAL.ink, 0.42) },
    inside: (c) => {
      c.strokeStyle = rgba(P.light, 0.9);
      c.lineWidth = 2.8;
      c.beginPath();
      c.moveTo(12, -88);
      c.quadraticCurveTo(24, -84, 32, -74);
      c.stroke();
      c.strokeStyle = rgba(PAL.amber, 0.8);
      c.lineWidth = 2.2;
      c.beginPath();
      c.moveTo(14, -91);
      c.quadraticCurveTo(27, -86, 35, -76);
      c.stroke();
    },
  });
  // reflective safety strip + radio on the chest
  shape(ctx, (c) => traceSmooth(c, [[-34, -36], [-6, -32], [22, -33], [38, -38], [38, -28], [22, -23], [-6, -22], [-34, -26]], true), {
    fill: '#d9c9a4',
    ink: PAL.ink,
    lw: 3.2,
    inside: (c) => {
      c.fillStyle = PAL.amber;
      c.fillRect(-30, -34, 64, 3.4);
      c.fillStyle = rgba('#8a7a56', 0.85);
      c.fillRect(-30, -27, 64, 2.6);
    },
  });
  // radio clipped at the chest
  shape(ctx, (c) => traceRound(c, -8, -72, 15, 24, 3.4), {
    fill: '#2c3436',
    ink: PAL.ink,
    lw: 3.4,
    drop: { dx: 1.4, dy: 2.4, color: rgba(PAL.ink, 0.42) },
    inside: (c) => {
      c.fillStyle = rgba('#4b5c59', 0.95);
      c.beginPath();
      c.roundRect(2, 2.4, 11, 8, 2);
      c.fill();
      c.fillStyle = PAL.ink;
      for (let i = 0; i < 3; i += 1) c.fillRect(4, 4 + i * 2.2, 7, 1.1);
      c.fillStyle = PAL.amber;
      c.beginPath();
      c.arc(4.4, 14, 1.9, 0, Math.PI * 2);
      c.fill();
    },
  });
  shape(ctx, (c) => traceTube(c, [[-3, -72], [-6, -92]], [2.4, 1.6], 5), { fill: '#2c3436', ink: PAL.ink, lw: 2.6 });
  // name badge
  shape(ctx, (c) => traceRound(c, 22, -66, 14, 10, 2), { fill: '#f4e9cf', ink: PAL.ink, lw: 2.6 });
  ctx.fillStyle = rgba('#4a3520', 0.9);
  ctx.fillRect(24.6, -63.4, 8.8, 1.8);
  ctx.fillRect(24.6, -60.4, 6, 1.6);

  // ---- injured left arm in a sling across the chest ----
  // sling strap from neck to the forearm cradle
  shape(ctx, (c) => traceTube(c, [[12, -90], [22, -72], [26, -50], [20, -30]], [5.4, 5.2, 5, 5], 8), {
    fill: '#d9c9a4',
    ink: PAL.ink,
    lw: 3.4,
    inside: (c) => {
      c.strokeStyle = rgba('#a89268', 0.9);
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(14, -86);
      c.quadraticCurveTo(24, -58, 21, -34);
      c.stroke();
    },
  });
  // bandaged forearm resting in the sling
  shape(ctx, (c) => traceSmooth(c, [[-22, -34], [-8, -40], [10, -36], [25, -26], [27, -12], [16, -6], [-2, -10], [-18, -20]], true), {
    fill: '#e8dcc0',
    ink: PAL.ink,
    lw: 4.4,
    drop: { dx: 2, dy: 3.2, color: rgba(PAL.ink, 0.42) },
    inside: (c) => {
      c.strokeStyle = rgba('#b8a680', 0.95);
      c.lineWidth = 2.6;
      c.lineCap = 'round';
      for (let i = 0; i < 5; i += 1) {
        c.beginPath();
        c.moveTo(-16 + i * 8, -36 + i * 1.8);
        c.lineTo(-11 + i * 8, -10 + i * 0.6);
        c.stroke();
      }
      // faint amber antiseptic stain on the bandage
      c.fillStyle = rgba('#c8781e', 0.35);
      c.beginPath();
      c.ellipse(8, -24, 7, 6, 0.2, 0, Math.PI * 2);
      c.fill();
    },
  });
  // sling cloth cradle under the forearm
  shape(
    ctx,
    (c) => traceSmooth(c, [[-18, -22], [-6, -8], [14, -4], [28, -12], [32, -4], [18, 8], [-6, 6], [-24, -8], [-26, -20]], true),
    {
      fill: '#c9b88f',
      ink: PAL.ink,
      lw: 4,
      drop: { dx: 1.6, dy: 2.6, color: rgba(PAL.ink, 0.42) },
      inside: (c) => {
        c.strokeStyle = rgba('#8a7a56', 0.9);
        c.lineWidth = 2.4;
        c.beginPath();
        c.moveTo(-14, -12);
        c.quadraticCurveTo(4, 2, 26, -6);
        c.stroke();
        c.fillStyle = PAL.amber;
        c.beginPath();
        c.roundRect(12, -4, 10, 5, 2);
        c.fill();
        c.strokeStyle = PAL.ink;
        c.lineWidth = 1.8;
        c.stroke();
      },
    },
  );
  // sling strap around the neck
  shape(ctx, (c) => traceTube(c, [[-2, -88], [14, -86], [28, -74]], [4.6, 4.6, 4.4], 6), { fill: '#d9c9a4', ink: PAL.ink, lw: 3.2 });
  // belt + pouch
  shape(
    ctx,
    (c) => traceSmooth(c, [[-36, -8], [-8, -4], [20, -4], [38, -8], [38, 4], [20, 8], [-8, 9], [-36, 5]], true),
    { fill: '#3a2c1e', ink: PAL.ink, lw: 3.8, drop: { dx: 1, dy: 2, color: rgba(PAL.ink, 0.4) } },
  );
  shape(ctx, (c) => traceRound(c, 20, -7, 14, 14, 3), { fill: PAL.brass, ink: PAL.ink, lw: 3 });
  ctx.fillStyle = rgba(PAL.ink, 0.85);
  ctx.beginPath();
  ctx.roundRect(24, -3.6, 6, 7.4, 2);
  ctx.fill();
  ctx.fillStyle = rgba(PAL.amberLight, 0.9);
  ctx.fillRect(21.6, -5.4, 9.4, 2);
  shape(
    ctx,
    (c) => traceSmooth(c, [[-36, 0], [-27, -3], [-20, 2], [-20, 14], [-28, 18], [-37, 13]], true),
    {
      fill: '#6b4a2b',
      ink: PAL.ink,
      lw: 3.4,
      drop: { dx: 1.5, dy: 2.5, color: rgba(PAL.ink, 0.4) },
      inside: (c) => {
        c.strokeStyle = rgba('#c98a4e', 0.85);
        c.lineWidth = 2.2;
        c.beginPath();
        c.moveTo(-34, 3);
        c.quadraticCurveTo(-28, 8, -22, 4);
        c.stroke();
      },
    },
  );
  // wet rim light
  strokeLine(ctx, [[34, -84], [44, -68], [44, -48], [39, -28]], { color: rgba(PAL.amberLight, 0.85), lw: 3.2 });
}

function guardHead(ctx: CanvasRenderingContext2D, _pose: Pose, _frame: FrameKind): void {
  // wet dark hair at the back
  shape(ctx, (c) => traceSmooth(c, [[-28, -22], [-22, -12], [-18, 4], [-12, 8], [-8, 1], [-10, -12], [-18, -25]], true), {
    fill: '#3a2c22',
    ink: PAL.ink,
    lw: 4.2,
  });
  drawFace(ctx, {
    skin: GUARD_SKIN,
    expr: 'focus',
    stubble: 0.7,
    older: true,
    brow: '#3a2c22',
    hatShadow: 0.5,
  });
  // plaster on the cheek + small cut
  ctx.save();
  ctx.translate(19, 12);
  ctx.rotate(-0.32);
  shape(ctx, (c) => traceRound(c, -7, -3.4, 14, 6.8, 2.6), {
    fill: '#f4e9cf',
    ink: PAL.ink,
    lw: 2.2,
    inside: (c) => {
      c.fillStyle = rgba('#d9b98a', 0.85);
      c.fillRect(-3, -1.2, 6, 2.4);
    },
  });
  ctx.restore();

  // security cap — dark olive with amber badge
  const cap: Pt[] = [
    [-31, -26], [-30, -42], [-21, -53], [-6, -59], [10, -58], [23, -51], [31, -39], [33, -27],
    [18, -26], [4, -28], [-8, -26], [-20, -25],
  ];
  shape(ctx, (c) => traceSmooth(c, cap, true), {
    fill: '#3a4534',
    ink: PAL.ink,
    lw: 5,
    drop: { dx: 1.8, dy: 3.2, color: rgba(PAL.ink, 0.42) },
    inside: (c) => {
      c.fillStyle = rgba('#232b20', 0.9);
      c.beginPath();
      c.moveTo(-31, -26);
      c.quadraticCurveTo(-31, -46, -10, -57);
      c.lineTo(0, -58);
      c.quadraticCurveTo(-17, -46, -15, -26);
      c.closePath();
      c.fill();
      c.strokeStyle = rgba('#7f9474', 0.95);
      c.lineWidth = 3.6;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(-20, -48);
      c.quadraticCurveTo(-6, -56, 8, -53);
      c.stroke();
      c.strokeStyle = rgba('#232b20', 0.9);
      c.lineWidth = 2.4;
      c.beginPath();
      c.moveTo(3, -57);
      c.quadraticCurveTo(7, -45, 7, -30);
      c.stroke();
      // cap badge
      c.fillStyle = PAL.brass;
      c.strokeStyle = PAL.ink;
      c.lineWidth = 2.2;
      c.beginPath();
      c.moveTo(9, -48);
      c.lineTo(17, -48);
      c.lineTo(18, -41);
      c.lineTo(13, -36);
      c.lineTo(8, -41);
      c.closePath();
      c.fill();
      c.stroke();
      c.fillStyle = PAL.amberLight;
      c.beginPath();
      c.arc(13, -43.4, 2, 0, Math.PI * 2);
      c.fill();
    },
  });
  // brim (wet gloss)
  shape(
    ctx,
    (c) => traceSmooth(c, [[14, -36], [36, -38], [58, -30], [66, -21], [58, -15], [40, -19], [24, -26], [12, -29]], true),
    {
      fill: '#2f3a2c',
      ink: PAL.ink,
      lw: 5,
      drop: { dx: 2, dy: 3.6, color: rgba(PAL.ink, 0.44) },
      inside: (c) => {
        c.fillStyle = rgba('#1c2418', 0.9);
        c.beginPath();
        c.moveTo(14, -29);
        c.quadraticCurveTo(36, -24, 60, -18);
        c.lineTo(66, -21);
        c.quadraticCurveTo(40, -33, 14, -35);
        c.closePath();
        c.fill();
        c.strokeStyle = rgba('#a9c2b9', 0.85);
        c.lineWidth = 3;
        c.lineCap = 'round';
        c.beginPath();
        c.moveTo(28, -34);
        c.quadraticCurveTo(44, -31, 58, -24);
        c.stroke();
      },
    },
  );
  // damp hair strands escaping the cap
  shape(ctx, (c) => traceSmooth(c, [[-27, -22], [-20, -26], [-14, -16], [-16, -6], [-23, -9], [-28, -16]], true), {
    fill: '#3a2c22',
    ink: PAL.ink,
    lw: 3.6,
  });
  // sweat / rain drop
  shape(ctx, (c) => traceSmooth(c, [[-6, -12], [-2, -6], [-3, 0], [-8, -1], [-9, -7]], true), { fill: '#a9c2b9', ink: PAL.ink, lw: 2 });
}

function guardCfg(): HumanCfg {
  return {
    lw: 5.9,
    sleeve: { base: '#4f5c42', light: '#7a8965', shade: '#333e2c', deep: '#1c2418', cuff: '#333e2c' },
    trousers: { base: '#3f4636', light: '#626b52', shade: '#292f23', deep: '#151911' },
    boots: { base: '#2c2620', light: '#5a5148', shade: '#1a1612', sole: '#0c0a08' },
    skin: GUARD_SKIN,
    torso: guardTorso,
    head: guardHead,
    hideBackArm: true,
    weapon: (ctx, hand, rot, _pose, frame) => drawFlashlight(ctx, hand, rot, frame),
  };
}

function drawGuard(ctx: CanvasRenderingContext2D): void {
  const pose = basePose({
    hip: [138, 206],
    lean: 0.05,
    headOff: [0, 1],
    headRot: 0.06,
    backElbow: [102, 170],
    backHand: [120, 204],
    frontElbow: [186, 172],
    frontHand: [200, 194],
    backKnee: [120, 262],
    backAnkle: [118, 316],
    frontKnee: [162, 260],
    frontAnkle: [168, 316],
    expr: 'focus',
    weaponRot: 0.26,
  });
  drawBaseHuman(ctx, guardCfg(), pose, 'idle');
}

export function createNpcs(): WorldArt['npcs'] {
  return {
    tim: buildNpcSprite(160, 210, 'npc:tim', 0.58, drawTim),
    lex: buildNpcSprite(160, 210, 'npc:lex', 0.58, drawLex),
    guard: buildNpcSprite(180, 230, 'npc:guard', 0.63, drawGuard),
  };
}

/* ================================================================== */
/* Actor assembly                                                      */
/* ================================================================== */

function buildActor(
  seedName: string,
  drawFrame: (ctx: CanvasRenderingContext2D, frame: FrameKind) => void,
  frames: FrameKind[] = ['idle', 'move', 'attack', 'hurt'],
): ActorArt {
  const out: Partial<Record<FrameKind, SpriteArt>> = {};
  for (const frame of frames) {
    out[frame] = canvasSprite(CW, CH, CAX, CAY, (ctx, w, h) => {
      drawFrame(ctx, frame);
      paperFinish(ctx, w, h, {
        grain: 0.46,
        fibre: 0.36,
        specks: 18,
        seed: hashSeed(`${seedName}:${frame}`),
        bottomShade: 0.16,
      });
    });
  }
  return { idle: out.idle!, move: out.move, attack: out.attack, hurt: out.hurt };
}

export function createCharacters(): WorldArt['characters'] {
  return {
    grant: buildActor('grant', drawGrantFrame),
    sattler: buildActor('sattler', drawSattlerFrame),
    malcolm: buildActor('malcolm', drawMalcolmFrame),
    muldoon: buildActor('muldoon', drawMuldoonFrame),
  };
}

void rng;
void traceBlob;
void traceRound;
void traceBurst;
void radial;
void speckle;
void bob;
void rotAbout;
