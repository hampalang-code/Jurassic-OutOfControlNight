/**
 * The remaining four dinosaurs: dilophosaurus (venom + neck frill),
 * gallimimus (long-necked sprinter), brachiosaurus (long-neck giant) and
 * triceratops (frill + three horns). Same paper-cut poster language as T-Rex
 * and raptor; all poses non-gory.
 */
import type { ActorArt, SpriteArt } from './contract';
import {
  PAL,
  rgba,
  rng,
  shape,
  traceSmooth,
  traceBlob,
  traceTube,
  tracePoly,
  strokeLine,
  tubeSide,
  tubeSamples,
  linear,
  halftone,
  paperFinish,
  canvasSprite,
  hashSeed,
  glowSpot,
  sparkle,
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
} from './dino-kit';
import { impactBurst, lightning, shards, speedLines } from './effects';

type FrameKind = 'idle' | 'move' | 'attack';

function buildDinoActor(
  w: number,
  h: number,
  seedName: string,
  draw: (ctx: CanvasRenderingContext2D, frame: FrameKind) => void,
): ActorArt {
  const mk = (frame: FrameKind): SpriteArt =>
    canvasSprite(w, h, 0.5, 0.92, (ctx, cw, ch) => {
      ctx.save();
      draw(ctx, frame);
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
/* DILOPHOSAURUS — 340×240. Green, yellow spots, flaring neck frill,    */
/* double crest, venom spit.                                            */
/* ================================================================== */

const DILO: DinoRamp = {
  dark: '#1e3a2a',
  base: '#3f6e45',
  light: '#78a45e',
  belly: '#cfd184',
  rim: '#f6d46e',
  stripe: '#27492f',
  scar: '#f0e0a8',
  claw: '#efe4c4',
  eye: '#ffd23e',
};

const DILO_FRILL = {
  base: '#e8c34a',
  light: '#ffe28a',
  spot: '#f08a3c',
  spotDeep: '#c95a2a',
  rim: '#a8482a',
  rib: '#3f6e45',
  ribDark: '#22422c',
};

function diloFrill(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, openness: number, tilt: number): void {
  // fan sweeps from up-left, around the back, to below the neck
  const a0 = -2.05 + (1 - openness) * 0.35;
  const a1 = 1.28 - (1 - openness) * 0.3;
  const steps = 26;
  const outer: Pt[] = [];
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    const a = a0 + (a1 - a0) * t + tilt;
    const lobe = 0.93 + 0.07 * Math.cos(t * Math.PI * 2 * 7);
    outer.push([cx + Math.cos(a) * r * lobe, cy + Math.sin(a) * r * lobe]);
  }
  const fan: Pt[] = [[cx, cy], ...outer];
  // dark ruff behind
  shape(ctx, (c) => traceSmooth(c, fan.map(([x, y]) => [cx + (x - cx) * 1.1, cy + (y - cy) * 1.1] as Pt), true), {
    fill: DILO_FRILL.rim,
    ink: PAL.ink,
    lw: 6.6,
    drop: { dx: 3, dy: 5, color: rgba(PAL.ink, 0.42) },
  });
  shape(ctx, (c) => traceSmooth(c, fan, true), {
    fill: DILO_FRILL.base,
    ink: PAL.ink,
    lw: 5.8,
    inside: (c) => {
      // inner glow
      const g = c.createRadialGradient(cx, cy, r * 0.1, cx, cy, r);
      g.addColorStop(0, rgba(DILO_FRILL.light, 0.95));
      g.addColorStop(0.55, rgba(DILO_FRILL.base, 0.4));
      g.addColorStop(1, rgba(DILO_FRILL.spotDeep, 0.55));
      c.fillStyle = g;
      c.beginPath();
      c.arc(cx, cy, r * 1.12, 0, Math.PI * 2);
      c.fill();
      // orange spots
      const rr = rng(51);
      for (let k = 0; k < 11; k += 1) {
        const a = a0 + 0.18 + rr() * (a1 - a0 - 0.36) + tilt;
        const d = r * (0.36 + rr() * 0.47);
        const rad = r * (0.07 + rr() * 0.07);
        const px = cx + Math.cos(a) * d;
        const py = cy + Math.sin(a) * d;
        shape(c, (p) => traceBlob(p, px, py, rad * 1.15, rad, k + 3, 0.16, 8), {
          fill: k % 3 === 0 ? DILO_FRILL.spotDeep : DILO_FRILL.spot,
          ink: PAL.ink,
          lw: 2.8,
          inside: (p) => {
            p.fillStyle = rgba(PAL.amberLight, 0.9);
            p.beginPath();
            p.ellipse(px - rad * 0.26, py - rad * 0.28, rad * 0.4, rad * 0.28, -0.4, 0, Math.PI * 2);
            p.fill();
          },
        });
      }
      // ribs radiating from the neck
      c.save();
      c.lineCap = 'round';
      for (let k = 0; k < 7; k += 1) {
        const a = a0 + 0.08 + (k / 6) * (a1 - a0 - 0.16) + tilt;
        const ex = cx + Math.cos(a) * r * 0.88;
        const ey = cy + Math.sin(a) * r * 0.88;
        strokeLine(c, [[cx + Math.cos(a) * 14, cy + Math.sin(a) * 14], [cx + Math.cos(a) * r * 0.55, cy + Math.sin(a) * r * 0.55], [ex, ey]], {
          color: PAL.ink,
          lw: 6.2,
        });
        strokeLine(c, [[cx + Math.cos(a) * 14, cy + Math.sin(a) * 14], [cx + Math.cos(a) * r * 0.55, cy + Math.sin(a) * r * 0.55], [ex, ey]], {
          color: k % 2 === 0 ? DILO_FRILL.rib : DILO_FRILL.ribDark,
          lw: 3.6,
        });
      }
      c.restore();
      // scalloped rim shadow
      c.save();
      c.strokeStyle = rgba(DILO_FRILL.rim, 0.9);
      c.lineWidth = 7;
      c.beginPath();
      for (let i = 0; i <= steps; i += 1) {
        const [x, y] = outer[i];
        if (i === 0) c.moveTo(x, y);
        else c.lineTo(x, y);
      }
      c.stroke();
      c.restore();
      // wet highlight
      c.strokeStyle = rgba(PAL.white, 0.8);
      c.lineWidth = 3;
      c.lineCap = 'round';
      c.beginPath();
      c.arc(cx, cy, r * 0.9, a0 + 0.25 + tilt, a0 + 0.62 + tilt);
      c.stroke();
    },
  });
}

function diloBody(ctx: CanvasRenderingContext2D, cx: number, cy: number, ang: number, pal: DinoRamp): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(ang);
  const body: Pt[] = [
    [-68, -6], [-60, -28], [-38, -42], [-10, -46], [20, -44], [46, -36], [64, -22],
    [72, -4], [66, 16], [48, 32], [20, 40], [-12, 40], [-44, 32], [-62, 16],
  ];
  shape(ctx, (c) => traceSmooth(c, body, true), {
    fill: pal.base,
    ink: PAL.ink,
    lw: 6.6,
    drop: { dx: 2.4, dy: 4, color: rgba(PAL.ink, 0.42) },
    inside: (c) => {
      // pale belly
      c.fillStyle = rgba(pal.belly, 0.94);
      c.beginPath();
      c.moveTo(-64, 12);
      c.quadraticCurveTo(-38, 40, 8, 40);
      c.quadraticCurveTo(46, 38, 68, 12);
      c.quadraticCurveTo(46, 30, 16, 34);
      c.quadraticCurveTo(-22, 36, -48, 24);
      c.closePath();
      c.fill();
      // dark saddle
      c.fillStyle = rgba(pal.dark, 0.9);
      c.beginPath();
      c.moveTo(-70, -8);
      c.quadraticCurveTo(-54, -36, -20, -46);
      c.quadraticCurveTo(20, -50, 50, -34);
      c.quadraticCurveTo(66, -22, 72, -6);
      c.quadraticCurveTo(54, -26, 22, -36);
      c.quadraticCurveTo(-14, -42, -44, -28);
      c.quadraticCurveTo(-60, -16, -66, 0);
      c.closePath();
      c.fill();
      // warm dorsal light + rim
      c.strokeStyle = rgba(pal.light, 0.96);
      c.lineWidth = 5;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(-46, -36);
      c.quadraticCurveTo(-10, -46, 28, -40);
      c.quadraticCurveTo(50, -34, 64, -22);
      c.stroke();
      c.strokeStyle = rgba(pal.rim, 0.95);
      c.lineWidth = 3.2;
      c.beginPath();
      c.moveTo(-32, -42);
      c.quadraticCurveTo(8, -48, 44, -36);
      c.stroke();
      // yellow spots on the flank
      const rr = rng(77);
      for (let k = 0; k < 9; k += 1) {
        const px = -44 + rr() * 88;
        const py = -30 + rr() * 42;
        const rad = 3.4 + rr() * 3.2;
        shape(c, (p) => traceBlob(p, px, py, rad * 1.15, rad, k + 2, 0.18, 8), {
          fill: PAL.yellow,
          ink: PAL.ink,
          lw: 2,
          inside: (p) => { p.fillStyle = rgba(PAL.amberLight, 0.9); p.beginPath(); p.ellipse(px - rad * 0.25, py - rad * 0.25, rad * 0.36, rad * 0.26, -0.4, 0, Math.PI * 2); p.fill(); },
        });
      }
      // stripes
      c.save();
      c.globalAlpha = 0.72;
      c.strokeStyle = pal.stripe ?? PAL.ink;
      c.lineCap = 'round';
      for (let i = 0; i < 5; i += 1) {
        const x = -48 + i * 24;
        c.lineWidth = 7 - i * 0.5;
        c.beginPath();
        c.moveTo(x, -38 + Math.sin(i) * 3);
        c.quadraticCurveTo(x - 4, -16 + i * 2, x + 5, 6 + Math.sin(i * 1.5) * 5);
        c.stroke();
      }
      c.restore();
      // halftone
      c.save();
      c.globalAlpha = 0.32;
      c.fillStyle = halftone(c, PAL.ink, 7, 1.6, 0.35);
      c.fillRect(-74, -14, 148, 60);
      c.restore();
      wetGlints(c, [[-28, -40], [2, -44], [28, -40]], PAL.white, 2.6, 0.84);
    },
  });
  ctx.restore();
}

function diloHead(ctx: CanvasRenderingContext2D, x: number, y: number, ang: number, scale: number, jaw: number, pal: DinoRamp, frame: FrameKind): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(ang);
  ctx.scale(scale, scale);
  const lw = 6.4;
  const pivot: Pt = [4, 8];
  const rotJ = (p: Pt): Pt => {
    const dx = p[0] - pivot[0];
    const dy = p[1] - pivot[1];
    return [pivot[0] + dx * Math.cos(jaw) - dy * Math.sin(jaw), pivot[1] + dx * Math.sin(jaw) + dy * Math.cos(jaw)];
  };
  const lowerTop: Pt[] = [[4, 8], [34, 12], [68, 12], [96, 8], [108, 4]];
  const lowerTopR = lowerTop.map(rotJ);
  if (jaw > 0.05) {
    shape(ctx, (c) => traceSmooth(c, [[4, 8], [38, 4], [74, 2], [100, 0], [110, -2], ...lowerTopR.slice().reverse()], true), {
      fill: '#421c19',
      ink: PAL.ink,
      lw: 4.4,
      inside: (c) => {
        c.fillStyle = '#2a100f';
        c.beginPath();
        c.ellipse(24, 12 + jaw * 12, 16, 10, 0.1, 0, Math.PI * 2);
        c.fill();
        const t0 = rotJ([32, 11]);
        const t1 = rotJ([64, 11]);
        const t2 = rotJ([92, 7]);
        shape(c, (cc) => traceTube(cc, [t0, t1, t2], [6, 5.2, 3.4], 7), { fill: '#9a3f36', ink: PAL.ink, lw: 3 });
      },
    });
  }
  // lower jaw
  ctx.save();
  ctx.translate(pivot[0], pivot[1]);
  ctx.rotate(jaw);
  ctx.translate(-pivot[0], -pivot[1]);
  shape(
    ctx,
    (c) => traceSmooth(c, [[-20, 4], [-6, 12], [12, 18], [38, 22], [68, 23], [94, 20], [110, 14], [116, 20], [106, 30], [86, 37], [58, 39], [28, 36], [2, 28], [-18, 16]], true),
    {
      fill: '#c9ad74',
      ink: PAL.ink,
      lw: 5.6,
      inside: (c) => {
        c.fillStyle = rgba('#96794a', 0.9);
        c.beginPath();
        c.moveTo(-14, 18);
        c.quadraticCurveTo(38, 34, 92, 30);
        c.lineTo(104, 24);
        c.quadraticCurveTo(74, 40, 36, 36);
        c.closePath();
        c.fill();
        c.strokeStyle = rgba('#f0e0b8', 0.9);
        c.lineWidth = 3;
        c.lineCap = 'round';
        c.beginPath();
        c.moveTo(36, 20);
        c.quadraticCurveTo(68, 22, 98, 16);
        c.stroke();
      },
    },
  );
  for (const [tx, ty, tl] of [[40, 18, 7], [56, 20, 6.4], [72, 20, 7.6], [88, 17, 6.4], [102, 12, 7.6]] as const) {
    shape(
      ctx,
      (c) => {
        c.moveTo(tx - 3.4, ty + 1);
        c.quadraticCurveTo(tx + 1.2, ty - tl * 0.6, tx + 2.6, ty - tl);
        c.quadraticCurveTo(tx + 4.4, ty - tl * 0.4, tx + 4.6, ty + 1);
        c.closePath();
      },
      { fill: '#f6ecd2', ink: PAL.ink, lw: 2.2 },
    );
  }
  ctx.restore();

  // far crest (behind the skull)
  shape(
    ctx,
    (c) => traceSmooth(c, [[-4, -32], [6, -50], [22, -58], [42, -54], [60, -42], [48, -36], [30, -38], [14, -32]], true),
    {
      fill: '#c9a23c',
      ink: PAL.ink,
      lw: 5.4,
      drop: { dx: 1.4, dy: 2.4, color: rgba(PAL.ink, 0.4) },
      inside: (c) => {
        c.strokeStyle = rgba('#7c4a1e', 0.9);
        c.lineWidth = 2.6;
        for (let i = 0; i < 4; i += 1) {
          c.beginPath();
          c.moveTo(10 + i * 9, -52 + i * 2.4);
          c.lineTo(4 + i * 9, -38 + i * 1.4);
          c.stroke();
        }
      },
    },
  );

  // upper skull
  const upper: Pt[] = [
    [-22, -18], [-12, -30], [4, -36], [22, -37], [40, -32], [60, -26], [80, -19], [96, -11],
    [106, -4], [108, 3], [102, 8], [88, 7], [72, 6], [56, 7], [40, 8], [22, 9], [6, 9], [-10, 5], [-20, -4],
  ];
  shape(ctx, (c) => traceSmooth(c, upper, true), {
    fill: pal.base,
    ink: PAL.ink,
    lw,
    drop: { dx: 2, dy: 3.6, color: rgba(PAL.ink, 0.42) },
    inside: (c) => {
      c.fillStyle = rgba(pal.belly, 0.95);
      c.beginPath();
      c.moveTo(8, 10);
      c.quadraticCurveTo(54, 2, 88, 4);
      c.quadraticCurveTo(100, 4, 108, 0);
      c.lineTo(106, 8);
      c.quadraticCurveTo(64, 10, 8, 10);
      c.closePath();
      c.fill();
      c.fillStyle = rgba(pal.dark, 0.92);
      c.beginPath();
      c.moveTo(-22, -18);
      c.quadraticCurveTo(-8, -34, 14, -40);
      c.quadraticCurveTo(40, -42, 66, -30);
      c.quadraticCurveTo(88, -20, 106, -4);
      c.quadraticCurveTo(84, -16, 56, -26);
      c.quadraticCurveTo(26, -34, 2, -30);
      c.quadraticCurveTo(-12, -24, -18, -10);
      c.closePath();
      c.fill();
      c.strokeStyle = rgba(pal.light, 0.96);
      c.lineWidth = 5;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(0, -35);
      c.quadraticCurveTo(32, -40, 64, -28);
      c.quadraticCurveTo(88, -18, 102, -7);
      c.stroke();
      c.strokeStyle = rgba(pal.rim, 0.95);
      c.lineWidth = 3;
      c.beginPath();
      c.moveTo(14, -40);
      c.quadraticCurveTo(46, -38, 76, -24);
      c.stroke();
      // eye mask
      c.fillStyle = rgba(pal.dark, 0.9);
      c.beginPath();
      c.moveTo(14, -24);
      c.quadraticCurveTo(38, -28, 62, -20);
      c.quadraticCurveTo(76, -16, 86, -10);
      c.quadraticCurveTo(64, -12, 44, -13);
      c.quadraticCurveTo(26, -13, 16, -9);
      c.closePath();
      c.fill();
      // yellow cheek spots
      for (const [sx, sy, sr] of [[28, 2, 4.6], [42, 0, 3.8], [56, 2, 4], [68, 0, 3.2], [84, 0, 3.4], [20, -4, 3.4]] as const) {
        shape(c, (p) => traceBlob(p, sx, sy, sr * 1.1, sr, 5 + sx, 0.16, 8), { fill: PAL.yellow, ink: PAL.ink, lw: 2 });
      }
      // yellow spots along the snout
      for (const [sx, sy, sr] of [[74, -22, 3.4], [88, -16, 3], [98, -9, 2.6]] as const) {
        shape(c, (p) => traceBlob(p, sx, sy, sr * 1.1, sr, 12 + sx, 0.16, 8), { fill: PAL.yellow, ink: PAL.ink, lw: 1.8 });
      }
      // nostril
      c.fillStyle = PAL.ink;
      c.beginPath();
      c.ellipse(97, -8, 4, 2.4, -0.42, 0, Math.PI * 2);
      c.fill();
      wetGlints(c, [[86, -14], [100, -5]], PAL.white, 2.6, 0.9);
      wetGlints(c, [[24, -36], [50, -32]], PAL.white, 2.2, 0.7);
    },
  });

  // near crest — a thin blade rising from the snout
  shape(
    ctx,
    (c) => traceSmooth(c, [[10, -33], [18, -49], [34, -60], [54, -58], [72, -46], [64, -38], [46, -38], [28, -32]], true),
    {
      fill: DILO_FRILL.base,
      ink: PAL.ink,
      lw: 5.6,
      drop: { dx: 1.8, dy: 3, color: rgba(PAL.ink, 0.42) },
      inside: (c) => {
        c.strokeStyle = rgba('#8a5a1e', 0.95);
        c.lineWidth = 3;
        c.lineCap = 'round';
        for (let i = 0; i < 5; i += 1) {
          c.beginPath();
          c.moveTo(18 + i * 9, -48 - i * 1.4);
          c.lineTo(12 + i * 9, -36 + i * 0.6);
          c.stroke();
        }
        c.strokeStyle = rgba(DILO_FRILL.light, 0.95);
        c.lineWidth = 3;
        c.beginPath();
        c.moveTo(24, -53);
        c.quadraticCurveTo(44, -60, 64, -50);
        c.stroke();
        c.fillStyle = rgba(DILO_FRILL.spot, 0.9);
        for (const [px, py] of [[30, -46], [44, -50], [56, -46]] as const) {
          c.beginPath();
          c.arc(px, py, 2.6, 0, Math.PI * 2);
          c.fill();
        }
      },
    },
  );

  // brow + eye
  shape(ctx, (c) => traceBlob(c, 38, -18, 12, 9.6, 4, 0.12, 9), { fill: '#1a1e13', ink: PAL.ink, lw: 4.2 });
  drawDinoEye(ctx, 38, -18, 7, pal.eye ?? '#ffd23e', { slit: true, angry: true, browColor: PAL.ink, lw: 3.8, glow: true });
  shape(ctx, (c) => traceSmooth(c, [[14, -34], [28, -41], [46, -40], [62, -32], [58, -26], [42, -31], [26, -31], [16, -26]], true), {
    fill: pal.base,
    ink: PAL.ink,
    lw: 4.8,
    drop: { dx: 1.2, dy: 2.2, color: rgba(PAL.ink, 0.42) },
    inside: (c) => {
      c.strokeStyle = rgba(pal.rim, 0.95);
      c.lineWidth = 2.6;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(22, -36);
      c.quadraticCurveTo(38, -40, 54, -34);
      c.stroke();
    },
  });

  // upper teeth
  for (const [tx, ty, tl] of [[50, 6, 6.4], [62, 7, 8], [74, 7, 6.4], [86, 6, 8.4], [98, 4, 7], [106, 1, 8]] as const) {
    shape(
      ctx,
      (c) => {
        c.moveTo(tx - 3.4, ty - 1);
        c.quadraticCurveTo(tx + 1, ty + tl * 0.6, tx + 2.4, ty + tl);
        c.quadraticCurveTo(tx + 4.2, ty + tl * 0.4, tx + 4.4, ty - 1);
        c.closePath();
      },
      { fill: '#f6ecd2', ink: PAL.ink, lw: 2.2 },
    );
  }

  // venom glow at the mouth while spitting
  if (frame === 'attack') {
    glowSpot(ctx, 112, 8, 30, '#d9f26a', 0.85);
    // droplets sprayed forward
    const drops: [number, number, number, number][] = [
      [120, 12, 7, 0.4],
      [132, 20, 6, 0.8],
      [126, 28, 5, 1.4],
      [142, 12, 5, 0.5],
      [138, 34, 4.4, 1.1],
      [148, 24, 4, 0.7],
    ];
    for (const [dx, dy, rad, rot] of drops) {
      shape(ctx, (c) => traceBlob(c, dx, dy, rad * 1.2, rad * 0.82, dx, 0.14, 8), {
        fill: '#d9f26a',
        ink: PAL.ink,
        lw: 2.6,
        inside: (c) => {
          c.fillStyle = '#f6ffb0';
          c.beginPath();
          c.ellipse(dx - rad * 0.3, dy - rad * 0.3, rad * 0.4, rad * 0.26, rot, 0, Math.PI * 2);
          c.fill();
        },
      });
    }
    // mist puffs
    for (const [dx, dy, rad] of [[118, 16, 9], [134, 8, 8], [144, 30, 9]] as const) {
      shape(ctx, (c) => traceBlob(c, dx, dy, rad, rad * 0.8, dx + 3, 0.24, 8), { fill: '#e8f27a', ink: rgba(PAL.ink, 0.55), lw: 2.2 });
    }
    // spray streaks
    strokeLine(ctx, [[108, 8], [126, 14], [146, 18]], { color: PAL.ink, lw: 6.4 });
    strokeLine(ctx, [[108, 8], [126, 14], [146, 18]], { color: '#d9f26a', lw: 3.6 });
    strokeLine(ctx, [[106, 10], [122, 24], [138, 32]], { color: PAL.ink, lw: 5 });
    strokeLine(ctx, [[106, 10], [122, 24], [138, 32]], { color: '#e8f27a', lw: 2.8 });
  }
  ctx.restore();
}

function diloArm(ctx: CanvasRenderingContext2D, shoulder: Pt, elbow: Pt, hand: Pt, pal: DinoRamp, far: boolean): void {
  const p = dimRamp(pal, far);
  const pts: Pt[] = [shoulder, elbow, hand];
  shape(ctx, (c) => traceTube(c, pts, [9, 7.2, 5.2], 6), {
    fill: p.base,
    ink: PAL.ink,
    lw: 4.8,
    inside: (c) => {
      c.strokeStyle = rgba(p.light, 0.9);
      c.lineWidth = 2.8;
      c.lineCap = 'round';
      traceSmooth(c, tubeSide(pts, [9, 7.2, 5.2], -1, 0.5), false);
      c.stroke();
    },
  });
  const ang = Math.atan2(hand[1] - elbow[1], hand[0] - elbow[0]);
  for (let i = -1; i <= 1; i += 1) {
    const base: Pt = [hand[0] + Math.cos(ang + i * 0.5) * 3, hand[1] + Math.sin(ang + i * 0.5) * 3];
    const tip: Pt = [base[0] + Math.cos(ang + i * 0.42) * 17, base[1] + Math.sin(ang + i * 0.42) * 17 + 2];
    drawClaw(ctx, base, tip, 3.2, p.claw ?? '#efe4c4', 2.6, 0.5);
  }
}

function drawDiloFrame(ctx: CanvasRenderingContext2D, frame: FrameKind): void {
  const pal = DILO;
  if (frame === 'idle') {
    drawTail(ctx, [[102, 156], [66, 168], [36, 162], [20, 144], [13, 120], [10, 98]], [25, 21, 15, 9, 4.5, 2], pal, {
      stripe: pal.stripe,
      stripeCount: 6,
      stripeWidth: 7,
      spots: { color: PAL.yellow, count: 14, size: 4.4, seed: 8 },
      lw: 6.4,
    });
    diloArm(ctx, [196, 128], [210, 138], [222, 130], pal, true);
    drawDinoLeg(ctx, {
      hip: [132, 160], knee: [108, 182], ankle: [118, 200], ball: [134, 214], pal,
      thighR: 23, shinR: 13, footR: 9, toeLen: 29, toeSpread: 7.6, toeDir: 0.08, far: true, lw: 6.4,
    });
    diloBody(ctx, 142, 142, -0.02, pal);
    diloFrill(ctx, 232, 106, 43, 0.72, 0.1);
    shape(ctx, (c) => traceTube(c, [[192, 124], [216, 110], [242, 100]], [25, 21, 17], 8), {
      fill: pal.base,
      ink: PAL.ink,
      lw: 6.4,
      drop: { dx: 2.2, dy: 3.6, color: rgba(PAL.ink, 0.42) },
      inside: (c) => {
        c.fillStyle = rgba(pal.dark, 0.9);
        c.beginPath();
        c.moveTo(176, 108);
        c.quadraticCurveTo(204, 96, 234, 88);
        c.quadraticCurveTo(250, 88, 256, 96);
        c.quadraticCurveTo(224, 108, 198, 130);
        c.closePath();
        c.fill();
        c.strokeStyle = rgba(pal.belly, 0.92);
        c.lineWidth = 6.4;
        c.lineCap = 'round';
        c.beginPath();
        c.moveTo(186, 138);
        c.quadraticCurveTo(216, 126, 246, 112);
        c.stroke();
        c.strokeStyle = rgba(pal.light, 0.95);
        c.lineWidth = 4.2;
        c.beginPath();
        c.moveTo(198, 106);
        c.quadraticCurveTo(222, 96, 246, 92);
        c.stroke();
        c.strokeStyle = rgba(pal.stripe ?? PAL.ink, 0.82);
        c.lineWidth = 6;
        c.lineCap = 'round';
        for (let i = 0; i < 3; i += 1) {
          c.beginPath();
          c.moveTo(196 + i * 13, 100 + i * 2);
          c.quadraticCurveTo(202 + i * 13, 112 + i * 2, 212 + i * 13, 118 + i * 2);
          c.stroke();
        }
        // yellow neck spots
        for (const [sx, sy] of [[202, 116], [220, 104], [238, 96]] as const) {
          shape(c, (p) => traceBlob(p, sx, sy, 3.4, 3, 3 + sx, 0.16, 8), { fill: PAL.yellow, ink: PAL.ink, lw: 1.8 });
        }
      },
    });
    diloHead(ctx, 238, 96, 0.1, 0.84, 0.08, pal, frame);
    diloArm(ctx, [202, 130], [220, 140], [234, 132], pal, false);
    drawDinoLeg(ctx, {
      hip: [158, 160], knee: [186, 180], ankle: [166, 198], ball: [182, 212], pal,
      thighR: 24, shinR: 14, footR: 9.6, toeLen: 31, toeSpread: 8, toeDir: 0.06, lw: 6.8,
    });
    rainSplash(ctx, 178, 220, 12, 4, PAL.fog);
  } else if (frame === 'move') {
    speedLines(ctx, 112, 138, 64, 5, Math.PI, 12, PAL.fog, 0.5, 42);
    drawTail(ctx, [[104, 148], [66, 152], [34, 142], [18, 122], [10, 98]], [24, 20, 14, 8, 3.4], pal, {
      stripe: pal.stripe,
      stripeCount: 6,
      stripeWidth: 7,
      spots: { color: PAL.yellow, count: 12, size: 4.2, seed: 9 },
      lw: 6.4,
    });
    diloArm(ctx, [196, 126], [214, 134], [228, 124], pal, true);
    drawDinoLeg(ctx, {
      hip: [158, 158], knee: [196, 174], ankle: [216, 194], ball: [234, 208], pal,
      thighR: 23, shinR: 13, footR: 9, toeLen: 28, toeSpread: 7.6, toeDir: 0.16, far: true, lw: 6.4,
    });
    diloBody(ctx, 146, 140, 0.1, pal);
    diloFrill(ctx, 232, 102, 52, 0.86, 0.2);
    shape(ctx, (c) => traceTube(c, [[194, 118], [220, 104], [244, 96]], [24, 20, 16], 8), {
      fill: pal.base,
      ink: PAL.ink,
      lw: 6.4,
      drop: { dx: 2.2, dy: 3.6, color: rgba(PAL.ink, 0.42) },
      inside: (c) => {
        c.fillStyle = rgba(pal.dark, 0.9);
        c.beginPath();
        c.moveTo(178, 102);
        c.quadraticCurveTo(206, 90, 236, 84);
        c.quadraticCurveTo(252, 84, 258, 92);
        c.quadraticCurveTo(226, 104, 200, 126);
        c.closePath();
        c.fill();
        c.strokeStyle = rgba(pal.belly, 0.92);
        c.lineWidth = 6.4;
        c.lineCap = 'round';
        c.beginPath();
        c.moveTo(188, 132);
        c.quadraticCurveTo(218, 120, 248, 108);
        c.stroke();
        c.strokeStyle = rgba(pal.light, 0.95);
        c.lineWidth = 4.2;
        c.beginPath();
        c.moveTo(200, 100);
        c.quadraticCurveTo(224, 90, 248, 88);
        c.stroke();
        c.strokeStyle = rgba(pal.stripe ?? PAL.ink, 0.82);
        c.lineWidth = 6;
        c.lineCap = 'round';
        for (let i = 0; i < 3; i += 1) {
          c.beginPath();
          c.moveTo(198 + i * 13, 94 + i * 2);
          c.quadraticCurveTo(204 + i * 13, 106 + i * 2, 214 + i * 13, 112 + i * 2);
          c.stroke();
        }
        for (const [sx, sy] of [[204, 110], [222, 98], [240, 92]] as const) {
          shape(c, (p) => traceBlob(p, sx, sy, 3.4, 3, 3 + sx, 0.16, 8), { fill: PAL.yellow, ink: PAL.ink, lw: 1.8 });
        }
      },
    });
    diloHead(ctx, 240, 92, 0.12, 0.84, 0.24, pal, frame);
    diloArm(ctx, [204, 126], [224, 136], [238, 126], pal, false);
    drawDinoLeg(ctx, {
      hip: [140, 160], knee: [110, 182], ankle: [88, 198], ball: [72, 210], pal,
      thighR: 24, shinR: 14, footR: 9.6, toeLen: 30, toeSpread: 8, toeDir: 2.62, lw: 6.8,
    });
    rainSplash(ctx, 236, 218, 14, 7, PAL.fog);
    rainSplash(ctx, 78, 216, 14, 10, PAL.fog);
  } else {
    // attack — rears up, flares the frill, spits venom
    speedLines(ctx, 104, 130, 56, 5, Math.PI, 14, PAL.fog, 0.45, 40);
    drawTail(ctx, [[100, 158], [66, 172], [38, 178], [22, 170], [12, 152]], [25, 21, 15, 9, 4], pal, {
      stripe: pal.stripe,
      stripeCount: 6,
      stripeWidth: 7,
      spots: { color: PAL.yellow, count: 12, size: 4.2, seed: 11 },
      lw: 6.4,
    });
    diloArm(ctx, [198, 132], [216, 146], [230, 142], pal, true);
    drawDinoLeg(ctx, {
      hip: [136, 166], knee: [108, 188], ankle: [122, 206], ball: [140, 218], pal,
      thighR: 23, shinR: 13, footR: 9, toeLen: 28, toeSpread: 7.6, toeDir: 0.06, far: true, lw: 6.4,
    });
    diloBody(ctx, 146, 144, -0.08, pal);
    // fully flared frill
    diloFrill(ctx, 226, 110, 74, 1, 0.16);
    shape(ctx, (c) => traceTube(c, [[192, 126], [214, 112], [238, 106]], [25, 21, 17], 8), {
      fill: pal.base,
      ink: PAL.ink,
      lw: 6.4,
      drop: { dx: 2.2, dy: 3.6, color: rgba(PAL.ink, 0.42) },
      inside: (c) => {
        c.fillStyle = rgba(pal.dark, 0.9);
        c.beginPath();
        c.moveTo(176, 110);
        c.quadraticCurveTo(204, 98, 232, 94);
        c.quadraticCurveTo(248, 94, 254, 102);
        c.quadraticCurveTo(224, 112, 198, 134);
        c.closePath();
        c.fill();
        c.strokeStyle = rgba(pal.belly, 0.92);
        c.lineWidth = 6.4;
        c.lineCap = 'round';
        c.beginPath();
        c.moveTo(186, 140);
        c.quadraticCurveTo(214, 130, 242, 118);
        c.stroke();
        c.strokeStyle = rgba(pal.light, 0.95);
        c.lineWidth = 4.2;
        c.beginPath();
        c.moveTo(198, 108);
        c.quadraticCurveTo(222, 98, 244, 96);
        c.stroke();
        c.strokeStyle = rgba(pal.stripe ?? PAL.ink, 0.82);
        c.lineWidth = 6;
        c.lineCap = 'round';
        for (let i = 0; i < 3; i += 1) {
          c.beginPath();
          c.moveTo(196 + i * 13, 102 + i * 2);
          c.quadraticCurveTo(202 + i * 13, 114 + i * 2, 212 + i * 13, 120 + i * 2);
          c.stroke();
        }
        for (const [sx, sy] of [[202, 120], [220, 108], [236, 100]] as const) {
          shape(c, (p) => traceBlob(p, sx, sy, 3.4, 3, 3 + sx, 0.16, 8), { fill: PAL.yellow, ink: PAL.ink, lw: 1.8 });
        }
      },
    });
    diloHead(ctx, 234, 102, 0.18, 0.84, 0.46, pal, frame);
    // venom spray in world space (in front of the mouth)
    const spray: Pt[] = [[302, 126], [314, 132], [324, 144], [322, 160], [312, 170]];
    glowSpot(ctx, 303, 146, 20, '#d9f26a', 0.42);
    for (let i = 0; i < spray.length; i += 1) {
      const [sx, sy] = spray[i];
      const rad = 7.4 - i * 0.9;
      shape(ctx, (c) => traceBlob(c, sx, sy, rad * 1.25, rad * 0.85, i + 5, 0.16, 8), {
        fill: i % 2 ? '#d9f26a' : '#e8f27a',
        ink: PAL.ink,
        lw: 2.8,
        inside: (c) => {
          c.fillStyle = '#f8ffc0';
          c.beginPath();
          c.ellipse(sx - rad * 0.3, sy - rad * 0.32, rad * 0.42, rad * 0.26, 0.2, 0, Math.PI * 2);
          c.fill();
        },
      });
    }
    // splatter droplets
    for (const [dx, dy, rad] of [[318, 128, 4.2], [322, 158, 3.8], [312, 182, 4], [323, 176, 3], [296, 150, 3.2]] as const) {
      shape(ctx, (c) => traceBlob(c, dx, dy, rad * 1.15, rad * 0.85, dx, 0.14, 8), { fill: '#e8f27a', ink: PAL.ink, lw: 2.4 });
      ctx.fillStyle = '#f8ffc0';
      ctx.beginPath();
      ctx.arc(dx - rad * 0.3, dy - rad * 0.3, rad * 0.34, 0, Math.PI * 2);
      ctx.fill();
    }
    // mist
    for (const [mx, my, mr] of [[302, 150, 9], [314, 170, 8], [288, 138, 7]] as const) {
      shape(ctx, (c) => traceBlob(c, mx, my, mr, mr * 0.78, mx + my, 0.24, 8), { fill: '#e8f27a', ink: rgba(PAL.ink, 0.5), lw: 2.2 });
    }
    diloArm(ctx, [204, 132], [224, 142], [238, 134], pal, false);
    drawDinoLeg(ctx, {
      hip: [160, 164], knee: [188, 184], ankle: [170, 204], ball: [188, 218], pal,
      thighR: 24, shinR: 14, footR: 9.6, toeLen: 31, toeSpread: 8, toeDir: 0.06, lw: 6.8,
    });
    stompDust(ctx, 166, 226, 16, 6, '#8a9b90');
    rainSplash(ctx, 190, 226, 14, 12, PAL.fog);
  }
}

export function createDilophosaurus(): ActorArt {
  return buildDinoActor(340, 240, 'dilophosaurus', (ctx, frame) => drawDiloFrame(ctx, frame));
}

/* ================================================================== */
/* GALLIMIMUS — 320×230. Slender orange-brown sprinter, long neck and   */
/* legs, small head, feathered arms.                                    */
/* ================================================================== */

const GALLI: DinoRamp = {
  dark: '#6b3d20',
  base: '#b56a38',
  light: '#e09a58',
  belly: '#f2d8ac',
  rim: '#ffe0a8',
  stripe: '#8a4a26',
  scar: '#f6e2b8',
  claw: '#f0e2c0',
  eye: '#ffd23e',
};

function galliBody(ctx: CanvasRenderingContext2D, cx: number, cy: number, ang: number, pal: DinoRamp): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(ang);
  const body: Pt[] = [
    [-60, -6], [-52, -28], [-30, -40], [-4, -44], [22, -42], [46, -32], [60, -16],
    [64, 4], [58, 22], [38, 34], [10, 40], [-18, 40], [-44, 32], [-58, 16],
  ];
  shape(ctx, (c) => traceSmooth(c, body, true), {
    fill: pal.base,
    ink: PAL.ink,
    lw: 6.2,
    drop: { dx: 2.2, dy: 3.8, color: rgba(PAL.ink, 0.42) },
    inside: (c) => {
      // pale belly
      c.fillStyle = rgba(pal.belly, 0.95);
      c.beginPath();
      c.moveTo(-56, 12);
      c.quadraticCurveTo(-32, 38, 8, 40);
      c.quadraticCurveTo(44, 38, 60, 14);
      c.quadraticCurveTo(40, 30, 12, 34);
      c.quadraticCurveTo(-22, 36, -44, 24);
      c.closePath();
      c.fill();
      // dark saddle
      c.fillStyle = rgba(pal.dark, 0.88);
      c.beginPath();
      c.moveTo(-62, -8);
      c.quadraticCurveTo(-46, -34, -14, -44);
      c.quadraticCurveTo(20, -48, 46, -32);
      c.quadraticCurveTo(58, -22, 64, -6);
      c.quadraticCurveTo(48, -24, 20, -34);
      c.quadraticCurveTo(-12, -40, -40, -26);
      c.quadraticCurveTo(-54, -14, -58, 0);
      c.closePath();
      c.fill();
      c.strokeStyle = rgba(pal.light, 0.96);
      c.lineWidth = 4.6;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(-42, -34);
      c.quadraticCurveTo(-8, -44, 28, -38);
      c.quadraticCurveTo(48, -32, 58, -20);
      c.stroke();
      c.strokeStyle = rgba(pal.rim, 0.95);
      c.lineWidth = 3;
      c.beginPath();
      c.moveTo(-28, -40);
      c.quadraticCurveTo(8, -46, 42, -34);
      c.stroke();
      // feather-like markings
      c.save();
      c.globalAlpha = 0.82;
      c.strokeStyle = pal.stripe ?? PAL.ink;
      c.lineCap = 'round';
      for (let i = 0; i < 5; i += 1) {
        const x = -42 + i * 20;
        c.lineWidth = 6.4 - i * 0.4;
        c.beginPath();
        c.moveTo(x + 8, -38 + Math.sin(i) * 3);
        c.quadraticCurveTo(x - 2, -16 + i * 2, x + 10, 6 + Math.sin(i * 1.5) * 5);
        c.stroke();
      }
      c.restore();
      c.save();
      c.globalAlpha = 0.32;
      c.fillStyle = halftone(c, PAL.ink, 7, 1.6, 0.35);
      c.fillRect(-66, -14, 132, 58);
      c.restore();
      wetGlints(c, [[-26, -38], [4, -42], [28, -36]], PAL.white, 2.4, 0.82);
    },
  });
  ctx.restore();
}

function galliHead(ctx: CanvasRenderingContext2D, x: number, y: number, ang: number, scale: number, beak: number, pal: DinoRamp): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(ang);
  ctx.scale(scale, scale);
  const lw = 6;
  // neck crest feathers / head tuft
  for (let i = 0; i < 3; i += 1) {
    const a = -2.2 + i * 0.34;
    shape(ctx, (c) => traceSmooth(c, [[-14, -20], [-34 - i * 4, -34 - i * 4], [-26 - i * 2, -20], [-18, -14]], true), {
      fill: i === 1 ? '#f2d8ac' : pal.base,
      ink: PAL.ink,
      lw: 3.8,
      drop: { dx: 1, dy: 1.8, color: rgba(PAL.ink, 0.4) },
    });
    void a;
  }
  // small head
  const head: Pt[] = [
    [-18, -14], [-10, -24], [4, -28], [18, -26], [30, -20], [42, -13], [50, -8], [54, -2],
    [50, 4], [42, 7], [32, 6], [20, 7], [6, 7], [-8, 5], [-16, -2], [-20, -8],
  ];
  shape(ctx, (c) => traceSmooth(c, head, true), {
    fill: pal.base,
    ink: PAL.ink,
    lw,
    drop: { dx: 1.8, dy: 3, color: rgba(PAL.ink, 0.42) },
    inside: (c) => {
      c.fillStyle = rgba(pal.belly, 0.95);
      c.beginPath();
      c.moveTo(-14, 4);
      c.quadraticCurveTo(14, 8, 40, 6);
      c.quadraticCurveTo(48, 4, 52, 0);
      c.lineTo(48, 8);
      c.quadraticCurveTo(20, 10, -8, 8);
      c.closePath();
      c.fill();
      c.fillStyle = rgba(pal.dark, 0.9);
      c.beginPath();
      c.moveTo(-18, -14);
      c.quadraticCurveTo(-8, -26, 8, -28);
      c.quadraticCurveTo(28, -26, 44, -14);
      c.quadraticCurveTo(28, -20, 8, -22);
      c.quadraticCurveTo(-6, -20, -14, -10);
      c.closePath();
      c.fill();
      c.strokeStyle = rgba(pal.light, 0.96);
      c.lineWidth = 4;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(-4, -25);
      c.quadraticCurveTo(14, -27, 32, -19);
      c.stroke();
      c.strokeStyle = rgba(pal.rim, 0.95);
      c.lineWidth = 2.6;
      c.beginPath();
      c.moveTo(2, -27);
      c.quadraticCurveTo(22, -25, 40, -15);
      c.stroke();
      wetGlints(c, [[34, -12], [46, -6]], PAL.white, 2.4, 0.88);
    },
  });
  // beak (upper + lower) — slightly open for a squawk
  shape(
    ctx,
    (c) => traceSmooth(c, [[40, -11], [54, -8], [68, -3], [72, 2], [64, 6], [52, 6], [42, 4]], true),
    {
      fill: '#f0c45a',
      ink: PAL.ink,
      lw: 4.8,
      inside: (c) => {
        c.fillStyle = 'rgba(200,120,30,0.9)';
        c.beginPath();
        c.moveTo(46, 2);
        c.quadraticCurveTo(58, 4, 68, 2);
        c.lineTo(64, 6);
        c.quadraticCurveTo(54, 6, 44, 4);
        c.closePath();
        c.fill();
        c.strokeStyle = rgba(PAL.amberLight, 0.95);
        c.lineWidth = 2.6;
        c.lineCap = 'round';
        c.beginPath();
        c.moveTo(46, -7);
        c.quadraticCurveTo(58, -5, 68, 0);
        c.stroke();
      },
    },
  );
  // lower beak
  ctx.save();
  ctx.translate(42, 4);
  ctx.rotate(-0.12 - beak * 0.4);
  ctx.translate(-42, -4);
  shape(ctx, (c) => traceSmooth(c, [[38, 2], [54, 3], [66, 6], [64, 11], [50, 12], [38, 9]], true), {
    fill: '#d9a83e',
    ink: PAL.ink,
    lw: 4.4,
  });
  ctx.restore();
  // dark eye with amber ring
  shape(ctx, (c) => traceBlob(c, 18, -10, 10, 8.6, 4, 0.12, 9), { fill: '#1a1e13', ink: PAL.ink, lw: 3.6 });
  drawDinoEye(ctx, 18, -10, 6.4, '#ffd23e', { slit: false, angry: false, browColor: '#5c3a22', lw: 3.2, glow: true });
  // warm brow
  strokeLine(ctx, [[6, -19], [16, -22], [28, -18]], { color: '#5c3a22', lw: 4.2 });
  ctx.restore();
}

function galliArm(ctx: CanvasRenderingContext2D, shoulder: Pt, elbow: Pt, hand: Pt, pal: DinoRamp, far: boolean, spread = 0): void {
  const p = dimRamp(pal, far);
  const pts: Pt[] = [shoulder, elbow, hand];
  shape(ctx, (c) => traceTube(c, pts, [8, 6.4, 4.8], 6), {
    fill: p.base,
    ink: PAL.ink,
    lw: 4.6,
    inside: (c) => {
      c.strokeStyle = rgba(p.light, 0.9);
      c.lineWidth = 2.6;
      c.lineCap = 'round';
      traceSmooth(c, tubeSide(pts, [8, 6.4, 4.8], -1, 0.5), false);
      c.stroke();
    },
  });
  // feather fan
  const ang = Math.atan2(hand[1] - elbow[1], hand[0] - elbow[0]);
  for (let i = 0; i < 4; i += 1) {
    const fa = ang + (i - 1.5) * 0.32 + spread;
    const base: Pt = [hand[0], hand[1]];
    const tip: Pt = [base[0] + Math.cos(fa) * (20 + i * 3), base[1] + Math.sin(fa) * (20 + i * 3) + 7];
    shape(ctx, (c) => traceSmooth(c, [[base[0], base[1] - 3], [base[0] + (tip[0] - base[0]) * 0.5, base[1] + (tip[1] - base[1]) * 0.5 - 6], [tip[0], tip[1]], [base[0] + (tip[0] - base[0]) * 0.46, base[1] + (tip[1] - base[1]) * 0.5 + 4]], true), {
      fill: i % 2 === 0 ? '#f2d8ac' : p.base,
      ink: PAL.ink,
      lw: 3.4,
      drop: { dx: 1.2, dy: 2.2, color: rgba(PAL.ink, 0.4) },
      inside: (c) => {
        c.strokeStyle = rgba(pal.dark, 0.85);
        c.lineWidth = 1.8;
        c.beginPath();
        c.moveTo(base[0], base[1]);
        c.lineTo(tip[0] - (tip[0] - base[0]) * 0.2, tip[1] - (tip[1] - base[1]) * 0.2);
        c.stroke();
      },
    });
  }
}

function drawGalliFrame(ctx: CanvasRenderingContext2D, frame: FrameKind): void {
  const pal = GALLI;
  if (frame === 'idle') {
    drawTail(ctx, [[98, 142], [64, 150], [34, 146], [18, 132], [12, 112]], [21, 18, 13, 7, 3], pal, {
      stripe: pal.stripe,
      stripeCount: 5,
      stripeWidth: 6.4,
      lw: 6,
    });
    // tail feathers
    for (let i = 0; i < 3; i += 1) {
      shape(ctx, (c) => traceSmooth(c, [[26, 112], [12 - i * 5, 96 - i * 5], [4 - i * 6, 86 - i * 4], [16, 96 + i * 2], [26, 106]], true), {
        fill: i === 1 ? '#f2d8ac' : pal.base,
        ink: PAL.ink,
        lw: 3.4,
        drop: { dx: 1, dy: 2, color: rgba(PAL.ink, 0.4) },
      });
    }
    galliArm(ctx, [190, 128], [204, 140], [216, 134], pal, true);
    drawDinoLeg(ctx, {
      hip: [128, 158], knee: [108, 180], ankle: [120, 196], ball: [134, 206], pal,
      thighR: 17, shinR: 9, footR: 6.6, toeLen: 25, toeSpread: 6, toeDir: 0.08, far: true, lw: 5.8,
    });
    galliBody(ctx, 136, 132, -0.04, pal);
    // long neck
    shape(ctx, (c) => traceTube(c, [[192, 114], [214, 92], [236, 70], [252, 52]], [17, 14.5, 12, 10], 9), {
      fill: pal.base,
      ink: PAL.ink,
      lw: 6,
      drop: { dx: 2, dy: 3.4, color: rgba(PAL.ink, 0.42) },
      inside: (c) => {
        c.fillStyle = rgba(pal.dark, 0.88);
        c.beginPath();
        c.moveTo(176, 106);
        c.quadraticCurveTo(202, 84, 228, 58);
        c.quadraticCurveTo(244, 42, 256, 40);
        c.quadraticCurveTo(246, 56, 228, 76);
        c.quadraticCurveTo(206, 100, 188, 124);
        c.closePath();
        c.fill();
        c.strokeStyle = rgba(pal.belly, 0.92);
        c.lineWidth = 5.4;
        c.lineCap = 'round';
        c.beginPath();
        c.moveTo(196, 128);
        c.quadraticCurveTo(220, 102, 246, 76);
        c.stroke();
        c.strokeStyle = rgba(pal.light, 0.95);
        c.lineWidth = 4;
        c.beginPath();
        c.moveTo(204, 94);
        c.quadraticCurveTo(226, 72, 250, 52);
        c.stroke();
        c.strokeStyle = rgba(pal.rim, 0.95);
        c.lineWidth = 2.4;
        c.beginPath();
        c.moveTo(212, 88);
        c.quadraticCurveTo(232, 68, 252, 50);
        c.stroke();
        c.strokeStyle = rgba(pal.stripe ?? PAL.ink, 0.82);
        c.lineWidth = 5;
        c.lineCap = 'round';
        for (let i = 0; i < 4; i += 1) {
          c.beginPath();
          c.moveTo(208 + i * 10, 96 - i * 12);
          c.quadraticCurveTo(214 + i * 10, 104 - i * 12, 222 + i * 10, 104 - i * 13);
          c.stroke();
        }
      },
    });
    galliHead(ctx, 254, 46, 0.06, 0.7, 0.1, pal);
    galliArm(ctx, [196, 130], [212, 142], [226, 134], pal, false);
    drawDinoLeg(ctx, {
      hip: [152, 158], knee: [176, 178], ankle: [160, 196], ball: [174, 206], pal,
      thighR: 18, shinR: 9.6, footR: 7, toeLen: 27, toeSpread: 6.6, toeDir: 0.06, lw: 6.2,
    });
    rainSplash(ctx, 170, 216, 12, 5, PAL.fog);
  } else if (frame === 'move') {
    // sprint — neck stretched, legs in full stride
    speedLines(ctx, 112, 128, 74, 6, Math.PI, 21, PAL.fog, 0.54, 46);
    speedLines(ctx, 76, 92, 46, 4, Math.PI - 0.1, 24, PAL.fog, 0.42, 34);
    drawTail(ctx, [[94, 148], [54, 148], [26, 140], [16, 122], [12, 102]], [20, 17, 12, 7, 3], pal, {
      stripe: pal.stripe,
      stripeCount: 5,
      stripeWidth: 6,
      lw: 6,
    });
    for (let i = 0; i < 4; i += 1) {
      shape(ctx, (c) => traceSmooth(c, [[28, 104], [14 - i * 5, 88 - i * 5], [6 - i * 6, 76 - i * 3], [18, 90 + i * 2], [28, 98]], true), {
        fill: i % 2 === 0 ? '#f2d8ac' : pal.base,
        ink: PAL.ink,
        lw: 3.2,
        drop: { dx: 1, dy: 2, color: rgba(PAL.ink, 0.36) },
      });
    }
    galliArm(ctx, [194, 126], [212, 136], [226, 126], pal, true, -0.3);
    drawDinoLeg(ctx, {
      hip: [164, 158], knee: [200, 170], ankle: [228, 188], ball: [244, 202], pal,
      thighR: 16, shinR: 8.6, footR: 6.4, toeLen: 25, toeSpread: 6, toeDir: 0.1, far: true, lw: 5.8,
    });
    galliBody(ctx, 142, 136, 0.1, pal);
    shape(ctx, (c) => traceTube(c, [[198, 116], [222, 94], [246, 80], [260, 72]], [16, 13.8, 11.6, 10], 9), {
      fill: pal.base,
      ink: PAL.ink,
      lw: 6,
      drop: { dx: 2, dy: 3.4, color: rgba(PAL.ink, 0.42) },
      inside: (c) => {
        c.fillStyle = rgba(pal.dark, 0.88);
        c.beginPath();
        c.moveTo(184, 106);
        c.quadraticCurveTo(210, 84, 238, 64);
        c.quadraticCurveTo(254, 54, 264, 56);
        c.quadraticCurveTo(252, 70, 232, 86);
        c.quadraticCurveTo(210, 104, 194, 126);
        c.closePath();
        c.fill();
        c.strokeStyle = rgba(pal.belly, 0.92);
        c.lineWidth = 5.4;
        c.lineCap = 'round';
        c.beginPath();
        c.moveTo(202, 130);
        c.quadraticCurveTo(228, 106, 254, 88);
        c.stroke();
        c.strokeStyle = rgba(pal.light, 0.95);
        c.lineWidth = 4;
        c.beginPath();
        c.moveTo(210, 98);
        c.quadraticCurveTo(234, 78, 258, 66);
        c.stroke();
        c.strokeStyle = rgba(pal.rim, 0.95);
        c.lineWidth = 2.4;
        c.beginPath();
        c.moveTo(216, 92);
        c.quadraticCurveTo(240, 74, 260, 64);
        c.stroke();
        c.strokeStyle = rgba(pal.stripe ?? PAL.ink, 0.82);
        c.lineWidth = 5;
        c.lineCap = 'round';
        for (let i = 0; i < 4; i += 1) {
          c.beginPath();
          c.moveTo(214 + i * 10, 98 - i * 8);
          c.quadraticCurveTo(220 + i * 10, 106 - i * 8, 228 + i * 10, 106 - i * 9);
          c.stroke();
        }
      },
    });
    galliHead(ctx, 262, 70, 0.04, 0.7, 0.16, pal);
    galliArm(ctx, [200, 128], [218, 136], [232, 124], pal, false, -0.24);
    drawDinoLeg(ctx, {
      hip: [152, 160], knee: [118, 178], ankle: [86, 194], ball: [68, 206], pal,
      thighR: 17, shinR: 9, footR: 6.6, toeLen: 25, toeSpread: 6, toeDir: 2.52, lw: 6.2,
    });
    rainSplash(ctx, 74, 214, 16, 8, PAL.fog);
    rainSplash(ctx, 252, 214, 16, 11, PAL.fog);
    stompDust(ctx, 236, 216, 14, 5, '#8a9b90');
  } else {
    // attack — startled kick + alarm squawk
    drawTail(ctx, [[98, 140], [66, 154], [40, 158], [24, 150], [16, 132]], [21, 18, 13, 7, 3], pal, {
      stripe: pal.stripe,
      stripeCount: 5,
      stripeWidth: 6,
      lw: 6,
    });
    for (let i = 0; i < 4; i += 1) {
      shape(ctx, (c) => traceSmooth(c, [[34, 136], [22 - i * 4, 122 - i * 4], [14 - i * 3, 110 - i * 3], [24, 122 + i * 2], [34, 130]], true), {
        fill: i % 2 === 0 ? '#f2d8ac' : pal.base,
        ink: PAL.ink,
        lw: 3.2,
        drop: { dx: 1, dy: 2, color: rgba(PAL.ink, 0.36) },
      });
    }
    galliArm(ctx, [186, 112], [164, 98], [146, 88], pal, true, 0.3);
    drawDinoLeg(ctx, {
      hip: [134, 152], knee: [112, 178], ankle: [100, 194], ball: [88, 206], pal,
      thighR: 17, shinR: 9, footR: 6.6, toeLen: 25, toeSpread: 6, toeDir: 0.08, far: true, lw: 5.8,
    });
    galliBody(ctx, 136, 128, -0.2, pal);
    // neck arched
    shape(ctx, (c) => traceTube(c, [[188, 106], [210, 82], [228, 58], [242, 42]], [16, 14, 12, 10], 9), {
      fill: pal.base,
      ink: PAL.ink,
      lw: 6,
      drop: { dx: 2, dy: 3.4, color: rgba(PAL.ink, 0.42) },
      inside: (c) => {
        c.fillStyle = rgba(pal.dark, 0.88);
        c.beginPath();
        c.moveTo(172, 98);
        c.quadraticCurveTo(200, 74, 224, 48);
        c.quadraticCurveTo(238, 34, 250, 32);
        c.quadraticCurveTo(240, 48, 222, 66);
        c.quadraticCurveTo(202, 90, 184, 114);
        c.closePath();
        c.fill();
        c.strokeStyle = rgba(pal.belly, 0.92);
        c.lineWidth = 5.4;
        c.lineCap = 'round';
        c.beginPath();
        c.moveTo(192, 120);
        c.quadraticCurveTo(216, 94, 240, 68);
        c.stroke();
        c.strokeStyle = rgba(pal.light, 0.95);
        c.lineWidth = 4;
        c.beginPath();
        c.moveTo(200, 86);
        c.quadraticCurveTo(222, 64, 244, 44);
        c.stroke();
        c.strokeStyle = rgba(pal.rim, 0.95);
        c.lineWidth = 2.4;
        c.beginPath();
        c.moveTo(208, 80);
        c.quadraticCurveTo(228, 60, 246, 42);
        c.stroke();
        c.strokeStyle = rgba(pal.stripe ?? PAL.ink, 0.82);
        c.lineWidth = 5;
        c.lineCap = 'round';
        for (let i = 0; i < 4; i += 1) {
          c.beginPath();
          c.moveTo(206 + i * 10, 88 - i * 12);
          c.quadraticCurveTo(212 + i * 10, 96 - i * 12, 220 + i * 10, 96 - i * 13);
          c.stroke();
        }
      },
    });
    galliHead(ctx, 244, 36, -0.12, 0.7, 0.9, pal);
    // alarm squawk arcs
    roarArcs(ctx, 290, 48, -0.35, 3, 10, 7, PAL.amberLight, 0.62, 0.78);
    // near arm flared out
    galliArm(ctx, [202, 112], [228, 98], [248, 88], pal, false, 0.5);
    // kicking leg
    drawDinoLeg(ctx, {
      hip: [150, 150], knee: [192, 150], ankle: [226, 140], ball: [246, 132], pal,
      thighR: 18, shinR: 9.6, footR: 7, toeLen: 27, toeSpread: 7, toeDir: 0.04, lw: 6.2,
    });
    // kick motion trails
    for (let k = 0; k < 3; k += 1) {
      strokeLine(ctx, [[212 + k * 4, 124 + k * 10], [252 + k * 6, 112 + k * 8], [286 + k * 5, 112 + k * 10]], { color: PAL.ink, lw: 6 - k, alpha: 0.8 });
      strokeLine(ctx, [[212 + k * 4, 124 + k * 10], [252 + k * 6, 112 + k * 8], [286 + k * 5, 112 + k * 10]], { color: k === 1 ? PAL.gold : PAL.amberLight, lw: 3 - k * 0.4, alpha: 0.9 });
    }
    stompDust(ctx, 88, 218, 18, 5, '#8a9b90');
    rainSplash(ctx, 92, 218, 14, 13, PAL.fog);
  }
}

export function createGallimimus(): ActorArt {
  return buildDinoActor(320, 230, 'gallimimus', (ctx, frame) => drawGalliFrame(ctx, frame));
}

/* ================================================================== */
/* BRACHIOSAURUS — 720×440. Blue-grey long-neck giant, opening vista.   */
/* ================================================================== */

const BRACH: DinoRamp = {
  dark: '#243b44',
  base: '#4d6d7a',
  light: '#86a3ab',
  belly: '#b3c8c8',
  rim: '#f6cf93',
  stripe: '#2c4852',
  scar: '#e6dcb8',
  claw: '#d9c9a4',
  eye: '#ffd166',
};

function brachNeck(ctx: CanvasRenderingContext2D, pts: Pt[], radii: number[], pal: DinoRamp): void {
  shape(ctx, (c) => traceTube(c, pts, radii, 10), {
    fill: pal.base,
    ink: PAL.ink,
    lw: 7.8,
    drop: { dx: 3, dy: 5, color: rgba(PAL.ink, 0.42) },
    inside: (c) => {
      // underside pale
      c.save();
      c.globalAlpha = 0.9;
      c.strokeStyle = pal.belly;
      c.lineWidth = 13;
      c.lineCap = 'round';
      traceSmooth(c, tubeSide(pts, radii, 1, 0.56), false);
      c.stroke();
      c.restore();
      // dark back
      c.save();
      c.globalAlpha = 0.85;
      c.strokeStyle = pal.dark;
      c.lineWidth = 12;
      c.lineCap = 'round';
      traceSmooth(c, tubeSide(pts, radii, -1, 0.74), false);
      c.stroke();
      c.restore();
      // warm rim along the leading edge
      c.save();
      c.globalAlpha = 0.95;
      c.strokeStyle = pal.rim;
      c.lineWidth = 4.4;
      c.lineCap = 'round';
      traceSmooth(c, tubeSide(pts, radii, -1, 0.92).slice(1, 13), false);
      c.stroke();
      c.restore();
      // top highlight
      c.save();
      c.globalAlpha = 0.8;
      c.strokeStyle = pal.light;
      c.lineWidth = 7;
      c.lineCap = 'round';
      traceSmooth(c, tubeSide(pts, radii, -1, 0.56), false);
      c.stroke();
      c.restore();
      // neck folds
      c.save();
      c.strokeStyle = rgba(pal.dark, 0.85);
      c.lineWidth = 3.4;
      c.lineCap = 'round';
      const sm = tubeSamples(pts, radii, 8);
      for (let k = 3; k < sm.length - 3; k += 5) {
        const s = sm[k];
        c.beginPath();
        c.moveTo(s.x - s.nx * s.r * 0.86, s.y - s.ny * s.r * 0.86);
        c.quadraticCurveTo(s.x + s.tx * 7, s.y + s.ty * 7, s.x + s.nx * s.r * 0.86, s.y + s.ny * s.r * 0.86);
        c.stroke();
      }
      c.restore();
      // darker blotches / spots
      const rr = rng(133);
      for (let k = 0; k < 12; k += 1) {
        const idx = 2 + Math.floor(rr() * (sm.length - 4));
        const s = sm[idx];
        const off = (rr() * 2 - 1) * s.r * 0.5;
        const rad = 5 + rr() * 7;
        c.save();
        c.globalAlpha = 0.62;
        c.fillStyle = pal.stripe ?? PAL.ink;
        c.beginPath();
        c.ellipse(s.x + s.nx * off, s.y + s.ny * off, rad * 1.2, rad * 0.8, rr() * 3, 0, Math.PI * 2);
        c.fill();
        c.restore();
      }
      // halftone on the trailing side
      c.save();
      c.globalAlpha = 0.36;
      c.fillStyle = halftone(c, PAL.ink, 9, 2, 0.35);
      c.fillRect(0, 0, 720, 440);
      c.restore();
      // wet glints
      wetGlints(c, [[pts[1][0] + 6, pts[1][1] - 10], [pts[2][0] + 8, pts[2][1] - 8], [pts[3][0] + 6, pts[3][1] - 6]], PAL.white, 3.2, 0.82);
    },
  });
}

function brachHead(ctx: CanvasRenderingContext2D, x: number, y: number, ang: number, scale: number, mouth: number, pal: DinoRamp): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(ang);
  ctx.scale(scale, scale);
  const lw = 7;
  // gentle head with high nasal arch
  const skull: Pt[] = [
    [-22, -16], [-12, -28], [2, -34], [16, -38], [30, -44], [42, -46], [52, -42], [56, -34],
    [62, -24], [72, -16], [82, -8], [88, 0], [88, 8], [80, 12], [66, 14], [48, 14], [28, 13],
    [8, 10], [-8, 5], [-20, -4],
  ];
  shape(ctx, (c) => traceSmooth(c, skull, true), {
    fill: pal.base,
    ink: PAL.ink,
    lw,
    drop: { dx: 2.4, dy: 4, color: rgba(PAL.ink, 0.42) },
    inside: (c) => {
      // pale muzzle / chin
      c.fillStyle = rgba(pal.belly, 0.95);
      c.beginPath();
      c.moveTo(6, 12);
      c.quadraticCurveTo(44, 20, 82, 14);
      c.quadraticCurveTo(90, 10, 90, 4);
      c.lineTo(86, 14);
      c.quadraticCurveTo(50, 18, 8, 13);
      c.closePath();
      c.fill();
      // dark crown
      c.fillStyle = rgba(pal.dark, 0.9);
      c.beginPath();
      c.moveTo(-22, -16);
      c.quadraticCurveTo(-6, -36, 22, -46);
      c.quadraticCurveTo(44, -50, 58, -32);
      c.quadraticCurveTo(74, -20, 88, -4);
      c.quadraticCurveTo(66, -22, 42, -34);
      c.quadraticCurveTo(18, -38, -6, -24);
      c.closePath();
      c.fill();
      // nasal arch crest
      shape(c, (p) => traceSmooth(p, [[26, -40], [34, -52], [46, -56], [56, -50], [60, -40], [52, -40], [42, -46], [34, -42]], true), {
        fill: pal.light,
        ink: PAL.ink,
        lw: 5.6,
        inside: (p) => {
          p.strokeStyle = rgba(pal.rim, 0.95);
          p.lineWidth = 3.2;
          p.lineCap = 'round';
          p.beginPath();
          p.moveTo(34, -50);
          p.quadraticCurveTo(46, -54, 55, -47);
          p.stroke();
        },
      });
      // warm top light
      c.strokeStyle = rgba(pal.light, 0.96);
      c.lineWidth = 5.4;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(-6, -30);
      c.quadraticCurveTo(18, -42, 42, -40);
      c.stroke();
      c.strokeStyle = rgba(pal.rim, 0.96);
      c.lineWidth = 3.4;
      c.beginPath();
      c.moveTo(-2, -34);
      c.quadraticCurveTo(24, -46, 48, -44);
      c.stroke();
      // nostril on the arch
      c.fillStyle = PAL.ink;
      c.beginPath();
      c.ellipse(48, -44, 4.6, 2.8, -0.3, 0, Math.PI * 2);
      c.fill();
      // cheek markings
      const rr = rng(88);
      for (let k = 0; k < 5; k += 1) {
        c.globalAlpha = 0.55;
        c.fillStyle = pal.stripe ?? PAL.ink;
        c.beginPath();
        c.ellipse(14 + rr() * 46, -14 + rr() * 16, 6 + rr() * 5, 4 + rr() * 3, rr(), 0, Math.PI * 2);
        c.fill();
      }
      c.globalAlpha = 1;
      wetGlints(c, [[66, -16], [82, -6]], PAL.white, 3, 0.9);
      wetGlints(c, [[22, -36], [42, -40]], PAL.white, 2.6, 0.72);
      // mouth line (gentle)
      strokeLine(c, [[86, 8], [70, 12], [48, 12]], { color: PAL.ink, lw: 4.4 });
      // tiny peg teeth
      for (const [tx, ty] of [[72, 11], [62, 12], [82, 9]] as const) {
        shape(c, (p) => tracePoly(p, [[tx - 3, ty], [tx, ty + 6], [tx + 3, ty]], true), { fill: '#f6ecd2', ink: PAL.ink, lw: 2 });
      }
      // mouth opening for the call
      if (mouth > 0.1) {
        shape(
          c,
          (p) => traceSmooth(p, [[84, 8], [64, 12 + mouth * 16], [44, 12 + mouth * 12], [22, 10 + mouth * 8], [40, 16 + mouth * 4], [70, 16 + mouth * 8]], true),
          { fill: '#421c19', ink: PAL.ink, lw: 4.4 },
        );
      }
    },
  });
  // eye — gentle, warm
  shape(ctx, (c) => traceBlob(c, 34, -22, 12, 10, 4, 0.12, 9), { fill: '#1a1e13', ink: PAL.ink, lw: 4.2 });
  drawDinoEye(ctx, 34, -22, 7, pal.eye ?? '#ffd166', { slit: false, angry: false, browColor: '#2c3c40', lw: 3.4, glow: false });
  // soft brow
  shape(ctx, (c) => traceSmooth(c, [[18, -34], [30, -40], [46, -37], [54, -30], [46, -30], [30, -32], [20, -28]], true), {
    fill: pal.base,
    ink: PAL.ink,
    lw: 4.6,
    inside: (c) => {
      c.strokeStyle = rgba(pal.rim, 0.95);
      c.lineWidth = 2.8;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(24, -36);
      c.quadraticCurveTo(38, -40, 50, -33);
      c.stroke();
    },
  });
  // ear / cheek frill
  shape(ctx, (c) => traceSmooth(c, [[-12, -12], [-22, -4], [-22, 8], [-12, 10], [-6, 0]], true), {
    fill: pal.base,
    ink: PAL.ink,
    lw: 4.6,
  });
  ctx.restore();
}

function drawBrachFrame(ctx: CanvasRenderingContext2D, frame: FrameKind): void {
  const pal = BRACH;
  // -------- legs configuration --------
  const legs = {
    farFront: { hip: [414, 342] as Pt, knee: [404, 366] as Pt, ankle: [408, 386] as Pt, ball: [426, 394] as Pt, toeDir: 0.06, toeLen: 26, thighR: 34, shinR: 26, footR: 22 },
    farRear: { hip: [264, 340] as Pt, knee: [254, 366] as Pt, ankle: [258, 386] as Pt, ball: [276, 394] as Pt, toeDir: 0.06, toeLen: 25, thighR: 36, shinR: 27, footR: 22 },
  };
  const nearFront = { hip: [454, 344] as Pt, knee: [446, 368] as Pt, ankle: [450, 388] as Pt, ball: [468, 398] as Pt, toeDir: 0.05, toeLen: 28, thighR: 38, shinR: 28, footR: 24 };
  const nearRear = { hip: [302, 342] as Pt, knee: [294, 368] as Pt, ankle: [298, 388] as Pt, ball: [316, 398] as Pt, toeDir: 0.05, toeLen: 27, thighR: 40, shinR: 30, footR: 24 };

  let headX = 594;
  let headY = 48;
  let headAng = 0.1;
  let bodyCx = 360;
  let bodyCy = 284;
  let bodyAng = -0.02;
  const neckPts: Pt[] = [[496, 238], [522, 200], [546, 158], [564, 116], [578, 82], [590, 56]];
  const tailPts: Pt[] = [[214, 320], [154, 340], [94, 342], [46, 326], [18, 300]];

  if (frame === 'move') {
    bodyCx = 358;
    bodyCy = 286;
    bodyAng = 0.01;
    headX = 600;
    headY = 56;
    headAng = 0.12;
    // slow walk: near front stepping, far rear stepping
    nearFront.hip = [456, 342];
    nearFront.knee = [468, 362];
    nearFront.ankle = [476, 380];
    nearFront.ball = [496, 390];
    nearFront.toeDir = 0.02;
    legs.farRear.hip = [262, 338];
    legs.farRear.knee = [246, 362];
    legs.farRear.ankle = [236, 380];
    legs.farRear.ball = [246, 392];
    tailPts.splice(0, tailPts.length, [212, 320], [156, 334], [98, 328], [50, 306], [22, 274]);
    neckPts.splice(0, neckPts.length, [500, 240], [532, 206], [560, 168], [582, 128], [598, 94], [610, 66]);
  } else if (frame === 'attack') {
    // call / warning stomp: rears slightly, neck arches high, mouth open
    bodyCx = 358;
    bodyCy = 278;
    bodyAng = -0.05;
    headX = 592;
    headY = 54;
    headAng = -0.06;
    neckPts.splice(0, neckPts.length, [494, 232], [516, 190], [536, 144], [552, 106], [566, 74], [578, 58]);
    // front near leg lifted for a stomp
    nearFront.hip = [454, 340];
    nearFront.knee = [478, 352];
    nearFront.ankle = [496, 370];
    nearFront.ball = [512, 386];
    nearFront.toeDir = 0.2;
    tailPts.splice(0, tailPts.length, [214, 314], [154, 330], [96, 328], [50, 306], [22, 276]);
    const rr = rng(77);
    for (let i = 0; i < 10; i += 1) {
      shape(ctx, (c) => traceBlob(c, 150 + rr() * 300, 380 + rr() * 22, 8 + rr() * 14, 4 + rr() * 6, i + 3, 0.2, 8), { fill: rgba('#a9c2b9', 0.35) });
    }
    // speed/wind arcs behind
    speedLines(ctx, 170, 230, 90, 5, Math.PI, 31, PAL.fog, 0.4, 80);
  }

  // -------- far legs --------
  for (const [spec, far] of [
    [legs.farRear, true],
    [legs.farFront, true],
  ] as const) {
    drawDinoLeg(ctx, { ...spec, pal, far, claws: 'nail', clawLen: 10, toeSpread: 12, lw: 7.8 });
  }
  // -------- tail --------
  drawTail(ctx, tailPts, [42, 35, 25, 14, 5], pal, {
    stripe: pal.stripe,
    stripeCount: 7,
    stripeWidth: 10,
    spots: { color: pal.stripe ?? pal.dark, count: 10, size: 7, seed: 21 },
    lw: 7.2,
    bellyFrac: 0.6,
  });

  // -------- body (in local rotated frame) --------
  ctx.save();
  ctx.translate(bodyCx, bodyCy);
  ctx.rotate(bodyAng);
  const body: Pt[] = [
    [-150, -38], [-128, -62], [-84, -80], [-30, -92], [28, -94], [86, -88], [134, -74],
    [166, -54], [178, -26], [172, 8], [150, 38], [112, 62], [58, 80], [-6, 86], [-72, 78],
    [-126, 58], [-158, 28],
  ];
  shape(ctx, (c) => traceSmooth(c, body, true), {
    fill: pal.base,
    ink: PAL.ink,
    lw: 8.2,
    drop: { dx: 3.5, dy: 6, color: rgba(PAL.ink, 0.42) },
    inside: (c) => {
      // pale belly
      c.fillStyle = rgba(pal.belly, 0.95);
      c.beginPath();
      c.moveTo(-150, 26);
      c.quadraticCurveTo(-120, 62, -58, 78);
      c.quadraticCurveTo(10, 88, 72, 78);
      c.quadraticCurveTo(124, 64, 154, 34);
      c.quadraticCurveTo(170, 16, 174, 2);
      c.quadraticCurveTo(150, 42, 108, 60);
      c.quadraticCurveTo(42, 82, -20, 80);
      c.quadraticCurveTo(-90, 74, -140, 44);
      c.closePath();
      c.fill();
      // belly folds
      c.strokeStyle = rgba(pal.dark, 0.62);
      c.lineWidth = 3.2;
      c.lineCap = 'round';
      for (let i = 0; i < 7; i += 1) {
        const x = -104 + i * 34;
        c.beginPath();
        c.moveTo(x, 54 + Math.sin(i * 0.8) * 7);
        c.quadraticCurveTo(x + 5, 66 + Math.sin(i * 0.8) * 5, x + 14, 74 + Math.sin(i * 0.8) * 3);
        c.stroke();
      }
      // dark dorsal mantle
      c.fillStyle = rgba(pal.dark, 0.9);
      c.beginPath();
      c.moveTo(-152, -36);
      c.quadraticCurveTo(-120, -76, -68, -88);
      c.quadraticCurveTo(-10, -98, 52, -94);
      c.quadraticCurveTo(116, -86, 162, -58);
      c.quadraticCurveTo(178, -40, 180, -22);
      c.quadraticCurveTo(152, -52, 112, -70);
      c.quadraticCurveTo(48, -88, -16, -86);
      c.quadraticCurveTo(-78, -82, -120, -56);
      c.quadraticCurveTo(-144, -36, -154, -12);
      c.closePath();
      c.fill();
      // warm rim along the back
      c.strokeStyle = rgba(pal.light, 0.96);
      c.lineWidth = 8;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(-106, -68);
      c.quadraticCurveTo(-40, -88, 36, -88);
      c.quadraticCurveTo(100, -82, 144, -58);
      c.stroke();
      c.strokeStyle = rgba(pal.rim, 0.96);
      c.lineWidth = 4.4;
      c.beginPath();
      c.moveTo(-78, -76);
      c.quadraticCurveTo(-8, -94, 62, -88);
      c.quadraticCurveTo(110, -80, 148, -56);
      c.stroke();
      // large blotches
      const rr = rng(41);
      for (let k = 0; k < 14; k += 1) {
        const px = -120 + rr() * 260;
        const py = -66 + rr() * 70;
        const rad = 7 + rr() * 10;
        c.save();
        c.globalAlpha = 0.58;
        c.fillStyle = pal.stripe ?? PAL.ink;
        c.beginPath();
        c.ellipse(px, py, rad * 1.3, rad * 0.8, rr() * 3, 0, Math.PI * 2);
        c.fill();
        c.restore();
      }
      // halftone underside
      c.save();
      c.globalAlpha = 0.36;
      c.fillStyle = halftone(c, PAL.ink, 9, 2, 0.35);
      c.fillRect(-160, -10, 330, 110);
      c.restore();
      // shoulder / hip folds
      c.strokeStyle = rgba(pal.dark, 0.85);
      c.lineWidth = 3.6;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(136, -58);
      c.quadraticCurveTo(150, -28, 142, 4);
      c.stroke();
      c.beginPath();
      c.moveTo(-98, -48);
      c.quadraticCurveTo(-84, -20, -94, 16);
      c.stroke();
      c.beginPath();
      c.moveTo(62, -24);
      c.quadraticCurveTo(76, 2, 70, 32);
      c.stroke();
      // wet glints + tiny scars
      wetGlints(c, [[-52, -84], [-10, -89], [30, -89]], PAL.white, 3.6, 0.85);
      wetGlints(c, [[96, -82], [126, -68]], PAL.white, 3, 0.72);
      c.save();
      c.lineCap = 'round';
      for (let k = 0; k < 3; k += 1) {
        c.strokeStyle = rgba(PAL.ink, 0.88);
        c.lineWidth = 6.6;
        c.beginPath();
        c.moveTo(14 + k * 12, -14 + k * 5);
        c.quadraticCurveTo(26 + k * 12, 8 + k * 5, 18 + k * 12, 32 + k * 5);
        c.stroke();
        c.strokeStyle = pal.scar ?? '#e6dcb8';
        c.lineWidth = 3.4;
        c.beginPath();
        c.moveTo(15 + k * 12, -13 + k * 5);
        c.quadraticCurveTo(27 + k * 12, 9 + k * 5, 19 + k * 12, 33 + k * 5);
        c.stroke();
      }
      c.restore();
    },
  });
  ctx.restore();

  // -------- neck + head --------
  brachNeck(ctx, neckPts, [58, 50, 42, 32, 23, 16], pal);
  brachHead(ctx, headX, headY, headAng, 0.74, frame === 'attack' ? 0.9 : 0.0, pal);

  // -------- near legs --------
  drawDinoLeg(ctx, { ...nearRear, pal, claws: 'nail', clawLen: 11, toeSpread: 13, lw: 8.2 });
  drawDinoLeg(ctx, { ...nearFront, pal, claws: 'nail', clawLen: 11, toeSpread: 13, lw: 8.2 });

  // -------- FX --------
  if (frame === 'idle') {
    // calm breath mist near the nostrils
    for (let i = 0; i < 2; i += 1) {
      ctx.save();
      ctx.globalAlpha = 0.16 + i * 0.05;
      shape(ctx, (c) => traceBlob(c, 650 + i * 10, 50 + i * 8, 13 - i * 3, 8 - i * 2, 4 + i, 0.2, 8), { fill: '#cfe8e0' });
      ctx.restore();
    }
    rainSplash(ctx, 620, 220, 18, 4, PAL.fog);
  }
  if (frame === 'move') {
    speedLines(ctx, 190, 240, 70, 4, Math.PI, 35, PAL.fog, 0.32, 90);
    rainSplash(ctx, 500, 404, 24, 7, PAL.fog);
    stompDust(ctx, 484, 404, 24, 5, '#8a9b90');
    rainSplash(ctx, 250, 406, 20, 9, PAL.fog);
  }
  if (frame === 'attack') {
    // deep call: arcs ripple out from the mouth
    roarArcs(ctx, 642, 72, 0.16, 4, 12, 9, PAL.gold, 0.78, 0.76);
    roarArcs(ctx, 642, 72, 0.16, 3, 18, 9, PAL.fog, 0.55, 0.68);
    // ground shake rings at the lifted foot
    groundRing(ctx, 508, 400, 54, 14, PAL.amber, 0.55);
    stompDust(ctx, 490, 402, 26, 8, '#8a9b90');
    rainSplash(ctx, 504, 404, 22, 12, PAL.fog);
    for (let i = 0; i < 3; i += 1) sparkle(ctx, 606 + i * 9, 48 + i * 9, 4.4, PAL.gold, 0.85);
  }
}

export function createBrachiosaurus(): ActorArt {
  return buildDinoActor(720, 440, 'brachiosaurus', (ctx, frame) => drawBrachFrame(ctx, frame));
}

/* ================================================================== */
/* TRICERATOPS — 420×270. Rust-brown, huge bony frill, three horns,     */
/* parrot beak. Charge attack.                                          */
/* ================================================================== */

const TRIKE: DinoRamp = {
  dark: '#4f2717',
  base: '#9c4f2b',
  light: '#d07a3f',
  belly: '#e6b478',
  rim: '#ffc890',
  stripe: '#6b3520',
  scar: '#f0d9a8',
  claw: '#e8d8b0',
  eye: '#ffb347',
};

function trikeBody(ctx: CanvasRenderingContext2D, cx: number, cy: number, ang: number, pal: DinoRamp): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(ang);
  const body: Pt[] = [
    [-114, -34], [-92, -56], [-54, -72], [-8, -78], [40, -74], [80, -62], [106, -44],
    [120, -20], [118, 8], [104, 34], [78, 54], [40, 68], [-6, 72], [-54, 66], [-98, 48], [-122, 24],
  ];
  shape(ctx, (c) => traceSmooth(c, body, true), {
    fill: pal.base,
    ink: PAL.ink,
    lw: 7,
    drop: { dx: 3, dy: 5, color: rgba(PAL.ink, 0.42) },
    inside: (c) => {
      // pale belly
      c.fillStyle = rgba(pal.belly, 0.94);
      c.beginPath();
      c.moveTo(-118, 22);
      c.quadraticCurveTo(-88, 58, -30, 68);
      c.quadraticCurveTo(36, 76, 88, 56);
      c.quadraticCurveTo(112, 42, 122, 16);
      c.quadraticCurveTo(100, 42, 64, 56);
      c.quadraticCurveTo(10, 72, -44, 62);
      c.quadraticCurveTo(-88, 52, -114, 26);
      c.closePath();
      c.fill();
      // dark dorsal mantle
      c.fillStyle = rgba(pal.dark, 0.9);
      c.beginPath();
      c.moveTo(-114, -34);
      c.quadraticCurveTo(-84, -68, -32, -78);
      c.quadraticCurveTo(28, -82, 78, -64);
      c.quadraticCurveTo(108, -46, 122, -20);
      c.quadraticCurveTo(98, -44, 62, -58);
      c.quadraticCurveTo(10, -70, -38, -66);
      c.quadraticCurveTo(-84, -58, -110, -26);
      c.closePath();
      c.fill();
      // shoulder hump highlight
      c.strokeStyle = rgba(pal.light, 0.96);
      c.lineWidth = 6;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(-70, -62);
      c.quadraticCurveTo(-16, -76, 40, -68);
      c.quadraticCurveTo(80, -58, 106, -36);
      c.stroke();
      c.strokeStyle = rgba(pal.rim, 0.96);
      c.lineWidth = 3.6;
      c.beginPath();
      c.moveTo(-48, -70);
      c.quadraticCurveTo(10, -80, 62, -62);
      c.stroke();
      // stripes
      c.save();
      c.globalAlpha = 0.72;
      c.strokeStyle = pal.stripe ?? PAL.ink;
      c.lineCap = 'round';
      for (let i = 0; i < 6; i += 1) {
        const x = -90 + i * 32;
        c.lineWidth = 11 - i * 0.8;
        c.beginPath();
        c.moveTo(x, -64 + Math.sin(i) * 5);
        c.quadraticCurveTo(x - 7, -30 + i * 2, x + 5, 6 + Math.sin(i * 1.7) * 8);
        c.stroke();
      }
      c.restore();
      // halftone
      c.save();
      c.globalAlpha = 0.34;
      c.fillStyle = halftone(c, PAL.ink, 8, 1.9, 0.35);
      c.fillRect(-126, -20, 250, 100);
      c.restore();
      // light spots / dust marks
      const rr = rng(63);
      for (let k = 0; k < 12; k += 1) {
        const px = -80 + rr() * 160;
        const py = -46 + rr() * 44;
        c.globalAlpha = 0.42;
        c.fillStyle = k % 3 === 0 ? pal.light : pal.dark;
        c.beginPath();
        c.ellipse(px, py, 4 + rr() * 6, 3 + rr() * 4, rr() * 3, 0, Math.PI * 2);
        c.fill();
      }
      c.globalAlpha = 1;
      // old flank scars
      c.save();
      c.lineCap = 'round';
      for (let k = 0; k < 2; k += 1) {
        c.strokeStyle = rgba(PAL.ink, 0.9);
        c.lineWidth = 7;
        c.beginPath();
        c.moveTo(14 + k * 12, -34 + k * 6);
        c.quadraticCurveTo(28 + k * 12, -12 + k * 6, 20 + k * 12, 14 + k * 6);
        c.stroke();
        c.strokeStyle = pal.scar ?? '#f0d9a8';
        c.lineWidth = 3.8;
        c.beginPath();
        c.moveTo(15 + k * 12, -33 + k * 6);
        c.quadraticCurveTo(29 + k * 12, -11 + k * 6, 21 + k * 12, 15 + k * 6);
        c.stroke();
      }
      c.restore();
      wetGlints(c, [[-42, -68], [-6, -73], [26, -71]], PAL.white, 3.4, 0.84);
      wetGlints(c, [[74, -60], [98, -48]], PAL.white, 2.8, 0.7);
    },
  });
  ctx.restore();
}

/**
 * Triceratops head group: frill + face + three horns. Local origin sits at the
 * neck pivot; the frill rises around local (-6,-46) and the beak reaches local
 * (106, 8).
 */
function trikeHead(ctx: CanvasRenderingContext2D, px: number, py: number, ang: number, pal: DinoRamp, frame: FrameKind): void {
  ctx.save();
  ctx.translate(px, py);
  ctx.rotate(ang);
  const lw = 7;

  // ---- far brow horn (behind frill / face) ----
  const farHornPts: Pt[] = [[28, -60], [40, -84], [58, -102], [82, -112], [90, -108], [70, -92], [52, -72], [44, -56]];
  shape(ctx, (c) => traceSmooth(c, farHornPts, true), {
    fill: '#d9c08a',
    ink: PAL.ink,
    lw: 6.4,
    drop: { dx: 2, dy: 3.4, color: rgba(PAL.ink, 0.42) },
    inside: (c) => {
      c.fillStyle = rgba('#f6e8c0', 0.95);
      c.beginPath();
      c.moveTo(42, -72);
      c.quadraticCurveTo(58, -92, 82, -106);
      c.lineTo(86, -100);
      c.quadraticCurveTo(64, -86, 48, -64);
      c.closePath();
      c.fill();
      c.strokeStyle = rgba('#8a6a3a', 0.9);
      c.lineWidth = 2.6;
      for (let i = 0; i < 3; i += 1) {
        c.beginPath();
        c.moveTo(44 + i * 7, -68 - i * 6);
        c.lineTo(56 + i * 7, -62 - i * 6);
        c.stroke();
      }
    },
  });

  // ---- frill (bone shield) ----
  const frill: Pt[] = [
    [-4, -112], [26, -108], [48, -92], [58, -66], [54, -40], [42, -16], [22, 6], [-4, 26],
    [-32, 34], [-56, 22], [-68, -2], [-72, -32], [-68, -62], [-56, -88], [-34, -106],
  ];
  // scalloped knobs along the upper rim
  const knobs: [number, number, number][] = [
    [-58, -84, 12],
    [-40, -102, 13],
    [-16, -112, 13],
    [10, -112, 12],
    [32, -104, 12],
    [50, -86, 11],
    [58, -62, 10],
  ];
  for (let i = 0; i < knobs.length; i += 1) {
    const [kx, ky, kr] = knobs[i];
    shape(ctx, (c) => traceBlob(c, kx, ky, kr, kr * 0.9, i + 4, 0.12, 9), {
      fill: '#8a3e22',
      ink: PAL.ink,
      lw: 5.6,
      drop: { dx: 2, dy: 3.2, color: rgba(PAL.ink, 0.42) },
    });
  }
  shape(ctx, (c) => traceSmooth(c, frill, true), {
    fill: '#a8482a',
    ink: PAL.ink,
    lw: 7,
    drop: { dx: 3, dy: 5, color: rgba(PAL.ink, 0.44) },
    inside: (c) => {
      // inner field
      c.fillStyle = '#c9682f';
      c.beginPath();
      c.moveTo(-2, -94);
      c.quadraticCurveTo(26, -92, 42, -78);
      c.quadraticCurveTo(48, -58, 44, -38);
      c.quadraticCurveTo(34, -14, 14, 6);
      c.quadraticCurveTo(-6, 18, -28, 20);
      c.quadraticCurveTo(-48, 10, -56, -12);
      c.quadraticCurveTo(-58, -42, -50, -68);
      c.quadraticCurveTo(-34, -88, -14, -94);
      c.closePath();
      c.fill();
      // warm gradient
      const g = linear(c, -60, -100, 40, 20, [
        [0, rgba('#ffd08a', 0.55)],
        [0.45, rgba('#f0a45a', 0.2)],
        [1, rgba('#5a2414', 0.5)],
      ]);
      c.fillStyle = g;
      c.beginPath();
      c.moveTo(-2, -94);
      c.quadraticCurveTo(26, -92, 42, -78);
      c.quadraticCurveTo(48, -58, 44, -38);
      c.quadraticCurveTo(34, -14, 14, 6);
      c.quadraticCurveTo(-6, 18, -28, 20);
      c.quadraticCurveTo(-48, 10, -56, -12);
      c.quadraticCurveTo(-58, -42, -50, -68);
      c.quadraticCurveTo(-34, -88, -14, -94);
      c.closePath();
      c.fill();
      // radiating grooves
      c.save();
      c.strokeStyle = rgba('#6b2f18', 0.85);
      c.lineWidth = 3.4;
      c.lineCap = 'round';
      const grooveEnds: [number, number][] = [
        [-58, -74], [-66, -44], [-62, -14], [-48, 12], [-28, 26], [-8, 14], [8, -8],
      ];
      for (let k = 0; k < grooveEnds.length; k += 1) {
        const [ex, ey] = grooveEnds[k];
        c.beginPath();
        c.moveTo(-10 + (ex + 10) * 0.18, -34 + (ey + 34) * 0.18);
        c.quadraticCurveTo(-10 + (ex + 10) * 0.56 + 6, -34 + (ey + 34) * 0.56 - 4, ex, ey);
        c.stroke();
      }
      c.restore();
      // cream triangular markings along the rim
      for (let k = 0; k < 7; k += 1) {
        const a = -2.5 + k * 0.36;
        const rOut = 62 + (k === 0 || k === 6 ? -8 : 0);
        const rIn = 42;
        const cx0 = -6;
        const cy0 = -40;
        const px0 = cx0 + Math.cos(a) * rIn;
        const py0 = cy0 + Math.sin(a) * rIn;
        const px1 = cx0 + Math.cos(a + 0.14) * rOut;
        const py1 = cy0 + Math.sin(a + 0.14) * rOut;
        const px2 = cx0 + Math.cos(a - 0.14) * rOut;
        const py2 = cy0 + Math.sin(a - 0.14) * rOut;
        shape(c, (p) => traceSmooth(p, [[px0, py0], [px1, py1], [px2, py2]], true), {
          fill: '#f2d9a0',
          ink: PAL.ink,
          lw: 3.2,
          inside: (p) => {
            p.fillStyle = rgba('#f08a3c', 0.9);
            p.beginPath();
            p.ellipse((px0 + px1 + px2) / 3, (py0 + py1 + py2) / 3, 3.4, 2.4, a, 0, Math.PI * 2);
            p.fill();
          },
        });
      }
      // amber spots on the inner frill
      for (const [sx, sy, sr] of [[-24, -66, 5.4], [-36, -42, 4.6], [-30, -16, 4.6], [-8, -56, 4.2], [6, -34, 4], [-14, -22, 4], [16, -70, 4.4]] as const) {
        shape(c, (p) => traceBlob(p, sx, sy, sr * 1.12, sr, 7 + sx, 0.16, 8), {
          fill: '#ffd166',
          ink: PAL.ink,
          lw: 2.4,
          inside: (p) => { p.fillStyle = rgba(PAL.white, 0.8); p.beginPath(); p.arc(sx - sr * 0.28, sy - sr * 0.28, sr * 0.3, 0, Math.PI * 2); p.fill(); },
        });
      }
      // scar across the frill
      c.save();
      c.lineCap = 'round';
      for (let k = 0; k < 2; k += 1) {
        c.strokeStyle = rgba(PAL.ink, 0.9);
        c.lineWidth = 7;
        c.beginPath();
        c.moveTo(-44 + k * 10, -78 + k * 8);
        c.quadraticCurveTo(-30 + k * 10, -62 + k * 8, -34 + k * 10, -44 + k * 8);
        c.stroke();
        c.strokeStyle = '#f0d9a8';
        c.lineWidth = 3.8;
        c.beginPath();
        c.moveTo(-43 + k * 10, -77 + k * 8);
        c.quadraticCurveTo(-29 + k * 10, -61 + k * 8, -33 + k * 10, -43 + k * 8);
        c.stroke();
      }
      c.restore();
      // rim light
      strokeLine(c, [[-56, -88], [-34, -104], [-8, -110], [22, -106], [44, -92]], { color: rgba(PAL.rim, 0.95), lw: 4.6 });
      wetGlints(c, [[-58, -82], [-46, -98]], PAL.white, 3, 0.8);
      // halftone lower-left
      c.save();
      c.globalAlpha = 0.34;
      c.fillStyle = halftone(c, PAL.ink, 8, 1.8, 0.35);
      c.fillRect(-72, -40, 80, 74);
      c.restore();
    },
  });

  // ---- face ----
  const face: Pt[] = [
    [4, -54], [28, -62], [52, -62], [74, -52], [90, -38], [100, -22], [104, -8], [104, 6],
    [100, 18], [90, 28], [74, 36], [54, 38], [34, 34], [16, 26], [2, 14], [-8, -4], [-8, -28],
  ];
  shape(ctx, (c) => traceSmooth(c, face, true), {
    fill: pal.light,
    ink: PAL.ink,
    lw,
    drop: { dx: 2.4, dy: 4, color: rgba(PAL.ink, 0.42) },
    inside: (c) => {
      // upper face highlight
      c.fillStyle = rgba(pal.light, 0.95);
      c.beginPath();
      c.ellipse(40, -36, 34, 16, -0.2, 0, Math.PI * 2);
      c.fill();
      // darker snout
      c.fillStyle = rgba(pal.base, 0.92);
      c.beginPath();
      c.moveTo(58, -44);
      c.quadraticCurveTo(88, -34, 102, -8);
      c.quadraticCurveTo(100, 10, 86, 22);
      c.quadraticCurveTo(76, 10, 72, -10);
      c.quadraticCurveTo(64, -28, 58, -44);
      c.closePath();
      c.fill();
      // cheek shade
      c.fillStyle = rgba(pal.dark, 0.62);
      c.beginPath();
      c.ellipse(26, 8, 22, 14, 0.2, 0, Math.PI * 2);
      c.fill();
      // jaw / mouth line
      c.strokeStyle = rgba(PAL.ink, 0.95);
      c.lineWidth = 4.6;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(96, 14);
      c.quadraticCurveTo(74, 24, 46, 24);
      c.stroke();
      // nostril
      c.fillStyle = PAL.ink;
      c.beginPath();
      c.ellipse(84, -6, 5.2, 3.4, -0.4, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = rgba(pal.light, 0.9);
      c.lineWidth = 2.6;
      c.beginPath();
      c.arc(84, -7, 7.6, 3.6, 5.6);
      c.stroke();
      // wrinkles across the snout
      c.strokeStyle = rgba(pal.dark, 0.85);
      c.lineWidth = 2.8;
      for (let i = 0; i < 3; i += 1) {
        c.beginPath();
        c.moveTo(68 + i * 8, -34 + i * 6);
        c.quadraticCurveTo(76 + i * 8, -28 + i * 6, 82 + i * 8, -22 + i * 6);
        c.stroke();
      }
      // cheek spots
      for (const [sx, sy, sr] of [[42, -6, 4.6], [30, -14, 3.8], [54, 10, 4], [24, 2, 3.4], [70, 6, 3.6]] as const) {
        shape(c, (p) => traceBlob(p, sx, sy, sr * 1.1, sr, 9 + sx, 0.16, 8), { fill: '#ffd166', ink: PAL.ink, lw: 2.2 });
      }
      // halftone
      c.save();
      c.globalAlpha = 0.3;
      c.fillStyle = halftone(c, PAL.ink, 8, 1.7, 0.35);
      c.fillRect(0, -30, 60, 68);
      c.restore();
      // wet highlights
      wetGlints(c, [[64, -44], [82, -32], [96, -16]], PAL.white, 3.2, 0.86);
      wetGlints(c, [[24, -54], [46, -58]], PAL.white, 2.8, 0.72);
    },
  });

  // ---- beak (hooked, parrot-like) ----
  shape(
    ctx,
    (c) => traceSmooth(c, [[86, 10], [100, 8], [112, 12], [118, 20], [116, 30], [106, 36], [94, 34], [88, 26], [92, 18]], true),
    {
      fill: '#e8d2a0',
      ink: PAL.ink,
      lw: 6.2,
      drop: { dx: 2, dy: 3.2, color: rgba(PAL.ink, 0.42) },
      inside: (c) => {
        c.fillStyle = rgba('#b08a4e', 0.95);
        c.beginPath();
        c.moveTo(108, 12);
        c.quadraticCurveTo(120, 18, 118, 28);
        c.quadraticCurveTo(112, 36, 100, 34);
        c.quadraticCurveTo(110, 26, 108, 12);
        c.closePath();
        c.fill();
        c.strokeStyle = rgba('#fff3cf', 0.95);
        c.lineWidth = 3.2;
        c.lineCap = 'round';
        c.beginPath();
        c.moveTo(92, 15);
        c.quadraticCurveTo(104, 12, 114, 18);
        c.stroke();
        c.fillStyle = rgba(PAL.ink, 0.9);
        c.beginPath();
        c.ellipse(109, 24, 2.4, 4.4, 0.3, 0, Math.PI * 2);
        c.fill();
      },
    },
  );
  // lower beak / jaw
  shape(
    ctx,
    (c) => traceSmooth(c, [[84, 28], [96, 34], [100, 42], [88, 46], [72, 44], [56, 40], [40, 34], [30, 26], [48, 26], [68, 28]], true),
    {
      fill: '#c9a76a',
      ink: PAL.ink,
      lw: 5.6,
    },
  );

  // ---- near brow horn ----
  const nearHornPts: Pt[] = [[46, -58], [62, -78], [82, -94], [104, -104], [112, -100], [94, -86], [74, -68], [62, -50]];
  shape(ctx, (c) => traceSmooth(c, nearHornPts, true), {
    fill: '#e8d2a0',
    ink: PAL.ink,
    lw: 6.8,
    drop: { dx: 2.4, dy: 4, color: rgba(PAL.ink, 0.44) },
    inside: (c) => {
      c.fillStyle = rgba('#fff3cf', 0.95);
      c.beginPath();
      c.moveTo(58, -68);
      c.quadraticCurveTo(76, -88, 104, -100);
      c.lineTo(108, -94);
      c.quadraticCurveTo(86, -84, 68, -62);
      c.closePath();
      c.fill();
      c.fillStyle = rgba('#9a7a44', 0.9);
      c.beginPath();
      c.moveTo(62, -54);
      c.quadraticCurveTo(74, -68, 92, -82);
      c.quadraticCurveTo(80, -68, 72, -52);
      c.closePath();
      c.fill();
      c.strokeStyle = rgba('#8a6a3a', 0.95);
      c.lineWidth = 2.8;
      for (let i = 0; i < 4; i += 1) {
        c.beginPath();
        c.moveTo(58 + i * 8, -62 - i * 7);
        c.quadraticCurveTo(66 + i * 8, -66 - i * 7, 74 + i * 8, -68 - i * 7);
        c.stroke();
      }
      wetGlints(c, [[80, -94], [98, -101]], PAL.white, 3, 0.85);
    },
  });

  // ---- nose horn ----
  const noseHorn: Pt[] = [[82, -30], [92, -44], [104, -58], [110, -64], [106, -50], [102, -34], [96, -22], [88, -22]];
  shape(ctx, (c) => traceSmooth(c, noseHorn, true), {
    fill: '#f0deb4',
    ink: PAL.ink,
    lw: 6.2,
    drop: { dx: 1.8, dy: 3.2, color: rgba(PAL.ink, 0.42) },
    inside: (c) => {
      c.strokeStyle = rgba('#fff3cf', 0.95);
      c.lineWidth = 3;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(88, -28);
      c.quadraticCurveTo(96, -44, 108, -60);
      c.stroke();
      c.strokeStyle = rgba('#8a6a3a', 0.9);
      c.lineWidth = 2.4;
      for (let i = 0; i < 2; i += 1) {
        c.beginPath();
        c.moveTo(86 + i * 5, -32 - i * 5);
        c.lineTo(96 + i * 5, -34 - i * 5);
        c.stroke();
      }
    },
  });

  // ---- eye + brow ----
  shape(ctx, (c) => traceBlob(c, 56, -30, 14, 11, 4, 0.12, 9), { fill: '#1a1e13', ink: PAL.ink, lw: 4.6 });
  drawDinoEye(ctx, 56, -30, 8, pal.eye ?? '#ffb347', { slit: false, angry: true, browColor: PAL.ink, lw: 4, glow: true });
  shape(ctx, (c) => traceSmooth(c, [[36, -48], [52, -56], [72, -52], [86, -42], [78, -38], [60, -42], [42, -40]], true), {
    fill: pal.base,
    ink: PAL.ink,
    lw: 5.4,
    drop: { dx: 1.6, dy: 2.6, color: rgba(PAL.ink, 0.42) },
    inside: (c) => {
      c.strokeStyle = rgba(pal.rim, 0.95);
      c.lineWidth = 3;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(44, -48);
      c.quadraticCurveTo(60, -53, 78, -45);
      c.stroke();
    },
  });
  // brow scar
  strokeLine(ctx, [[64, -50], [72, -38]], { color: PAL.ink, lw: 6.4 });
  strokeLine(ctx, [[64, -50], [72, -38]], { color: '#f0d9a8', lw: 3.2 });

  void frame;
  ctx.restore();
}

function drawTrikeFrame(ctx: CanvasRenderingContext2D, frame: FrameKind): void {
  const pal = TRIKE;
  const legs = {
    farFront: { hip: [228, 204] as Pt, knee: [224, 218] as Pt, ankle: [230, 228] as Pt, ball: [246, 234] as Pt, toeDir: 0.06, toeLen: 20, thighR: 25, shinR: 18, footR: 13 },
    farRear: { hip: [92, 206] as Pt, knee: [86, 220] as Pt, ankle: [92, 230] as Pt, ball: [108, 234] as Pt, toeDir: 0.06, toeLen: 19, thighR: 27, shinR: 19, footR: 13 },
  };
  const nearFront = { hip: [262, 206] as Pt, knee: [260, 220] as Pt, ankle: [266, 230] as Pt, ball: [282, 234] as Pt, toeDir: 0.06, toeLen: 21, thighR: 28, shinR: 20, footR: 14 };
  const nearRear = { hip: [126, 208] as Pt, knee: [120, 222] as Pt, ankle: [126, 232] as Pt, ball: [142, 236] as Pt, toeDir: 0.06, toeLen: 20, thighR: 30, shinR: 21, footR: 14 };
  let body = { cx: 174, cy: 158, ang: -0.01 };
  let head = { x: 294, y: 162, ang: 0.05 };
  let tailPts: Pt[] = [[88, 196], [56, 208], [32, 210], [20, 202], [14, 188]];

  if (frame === 'move') {
    body = { cx: 176, cy: 160, ang: 0.02 };
    head = { x: 296, y: 168, ang: 0.1 };
    nearFront.hip = [262, 204];
    nearFront.knee = [272, 216];
    nearFront.ankle = [282, 226];
    nearFront.ball = [300, 232];
    nearFront.toeDir = 0.02;
    legs.farRear.hip = [92, 204];
    legs.farRear.knee = [76, 218];
    legs.farRear.ankle = [64, 226];
    legs.farRear.ball = [52, 232];
    tailPts = [[88, 200], [56, 214], [32, 218], [20, 212], [14, 198]];
  } else if (frame === 'attack') {
    body = { cx: 164, cy: 164, ang: 0.1 };
    head = { x: 276, y: 178, ang: 0.24 };
    nearFront.hip = [258, 212];
    nearFront.knee = [272, 224];
    nearFront.ankle = [280, 234];
    nearFront.ball = [298, 238];
    nearFront.toeDir = 0.02;
    legs.farFront.hip = [224, 208];
    legs.farFront.knee = [218, 222];
    legs.farFront.ankle = [220, 232];
    legs.farFront.ball = [236, 236];
    nearRear.hip = [118, 214];
    nearRear.knee = [96, 226];
    nearRear.ankle = [74, 236];
    nearRear.ball = [58, 242];
    nearRear.toeDir = 0.5;
    legs.farRear.hip = [88, 212];
    legs.farRear.knee = [82, 224];
    legs.farRear.ankle = [88, 234];
    legs.farRear.ball = [104, 238];
    tailPts = [[84, 200], [52, 208], [28, 202], [18, 186], [14, 170]];
  }

  if (frame === 'move') {
    speedLines(ctx, 120, 168, 52, 4, Math.PI, 41, PAL.fog, 0.42, 50);
  }
  if (frame === 'attack') {
    speedLines(ctx, 110, 170, 84, 6, Math.PI, 45, PAL.fog, 0.55, 66);
    speedLines(ctx, 80, 140, 52, 4, Math.PI - 0.1, 48, PAL.fog, 0.42, 44);
  }

  // far legs
  drawDinoLeg(ctx, { ...legs.farRear, pal, far: true, claws: 'nail', lw: 7 });
  drawDinoLeg(ctx, { ...legs.farFront, pal, far: true, claws: 'nail', lw: 7 });

  // tail
  drawTail(ctx, tailPts, [29, 23, 15, 8, 3], pal, {
    stripe: pal.stripe,
    stripeCount: 5,
    stripeWidth: 8,
    lw: 6.8,
    bellyFrac: 0.56,
  });

  // body
  trikeBody(ctx, body.cx, body.cy, body.ang, pal);
  // neck bridge
  shape(ctx, (c) => traceTube(c, [[276, 166], [296, 164], [312, 162]], [42, 38, 34], 8), {
    fill: pal.base,
    ink: PAL.ink,
    lw: 7,
    drop: { dx: 2.6, dy: 4.4, color: rgba(PAL.ink, 0.42) },
    inside: (c) => {
      c.strokeStyle = rgba(pal.belly, 0.9);
      c.lineWidth = 12;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(278, 186);
      c.quadraticCurveTo(298, 180, 316, 176);
      c.stroke();
      c.strokeStyle = rgba(pal.light, 0.95);
      c.lineWidth = 6;
      c.beginPath();
      c.moveTo(282, 150);
      c.quadraticCurveTo(300, 148, 314, 150);
      c.stroke();
    },
  });
  // head + frill + horns
  trikeHead(ctx, head.x, head.y, head.ang, pal, frame);

  // near legs
  drawDinoLeg(ctx, { ...nearRear, pal, claws: 'nail', lw: 7.4 });
  drawDinoLeg(ctx, { ...nearFront, pal, claws: 'nail', lw: 7.6 });

  // FX
  if (frame === 'idle') {
    rainSplash(ctx, 296, 252, 12, 6, PAL.fog);
    // soft grunt mist
    for (let i = 0; i < 2; i += 1) {
      ctx.save();
      ctx.globalAlpha = 0.14 + i * 0.05;
      shape(ctx, (c) => traceBlob(c, 404 + i * 8, 178 + i * 6, 11 - i * 2, 7 - i * 2, 3 + i, 0.2, 8), { fill: '#cfe8e0' });
      ctx.restore();
    }
  }
  if (frame === 'move') {
    rainSplash(ctx, 300, 246, 14, 8, PAL.fog);
    stompDust(ctx, 286, 246, 16, 6, '#8a9b90');
  }
  if (frame === 'attack') {
    // horn charge impact + dust
    impactBurst(ctx, 384, 150, 11, 13, 'hit', 8);
    for (let k = 0; k < 3; k += 1) {
      strokeLine(ctx, [[356 + k * 7, 104 + k * 12], [388 + k * 4, 124 + k * 8], [404, 160 + k * 6]], { color: PAL.ink, lw: 6.6 - k * 0.8, alpha: 0.85 });
      strokeLine(ctx, [[356 + k * 7, 104 + k * 12], [388 + k * 4, 124 + k * 8], [404, 160 + k * 6]], { color: k === 1 ? PAL.gold : PAL.amberLight, lw: 3.6 - k * 0.4, alpha: 0.92 });
    }
    shards(ctx, 382, 150, 5, 22, 12, [PAL.amber, PAL.gold, '#c9b78d'], 0.4, 2);
    groundRing(ctx, 286, 246, 48, 13, PAL.amber, 0.6);
    stompDust(ctx, 250, 246, 26, 9, '#8a9b90');
    rainSplash(ctx, 300, 248, 20, 11, PAL.fog);
    stompDust(ctx, 66, 246, 18, 7, '#8a9b90');
  }
}

export function createTriceratops(): ActorArt {
  return buildDinoActor(420, 270, 'triceratops', (ctx, frame) => drawTrikeFrame(ctx, frame));
}

void rng;
void sparkle;
void glowSpot;
void tracePoly;
void mix;
void lightning;
