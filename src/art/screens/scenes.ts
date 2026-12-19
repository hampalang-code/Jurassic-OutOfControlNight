/**
 * Full-bleed 16:9 scene illustrations: title background, character-select
 * background, prologue and three chapter cards. All original compositions.
 */
import { FONTS as F, PALETTE as P, svgToDataUrl } from '../tokens';
import {
  BOLT_BLUR_DEF,
  canopyBand,
  chainPanel,
  fernClump,
  fontAttr,
  frondD,
  glowCircle,
  grassD,
  leaf,
  leafD,
  lightningBolt,
  mistBand,
  n,
  palmTrunk,
  paperOverlay,
  rainLayer,
  rainSet,
  rng,
  vignette,
} from './kit';
import { CREATURE_DEFS, raptorSvg, trexHeadSvg } from './dinos';

/* ================================================================== */
/* TITLE BACKGROUND — storm night, Nublar perimeter gate, T-Rex        */
/* 1600×900. Left 45% + bottom 28% kept dark & quiet for UI.           */
/* ================================================================== */

export function buildTitleBg(): string {
  const W = 1600;
  const H = 900;
  const rr = rng(93);

  const defs =
    `<defs>` +
    `<linearGradient id="tbSky" x1="0" y1="0" x2="0" y2="1">` +
    `<stop offset="0" stop-color="#030806"/><stop offset="0.24" stop-color="#07110d"/><stop offset="0.5" stop-color="#0d2221"/><stop offset="0.68" stop-color="#173634"/><stop offset="0.8" stop-color="#1c3f3e"/><stop offset="1" stop-color="#0b1a18"/>` +
    `</linearGradient>` +
    `<radialGradient id="tbCold" cx="50%" cy="50%" r="50%">` +
    `<stop offset="0" stop-color="#e7efe4" stop-opacity="0.88"/><stop offset="0.28" stop-color="#a9c2b9" stop-opacity="0.58"/><stop offset="0.6" stop-color="#6f9892" stop-opacity="0.3"/><stop offset="1" stop-color="#2f5f5c" stop-opacity="0"/>` +
    `</radialGradient>` +
    `<radialGradient id="tbCold2" cx="50%" cy="50%" r="50%">` +
    `<stop offset="0" stop-color="#a9c2b9" stop-opacity="0.4"/><stop offset="0.55" stop-color="#2f5f5c" stop-opacity="0.22"/><stop offset="1" stop-color="#102b29" stop-opacity="0"/>` +
    `</radialGradient>` +
    `<radialGradient id="tbWarm" cx="50%" cy="50%" r="50%">` +
    `<stop offset="0" stop-color="#ffd166" stop-opacity="0.68"/><stop offset="0.38" stop-color="#ff8a3c" stop-opacity="0.34"/><stop offset="0.7" stop-color="#c8781e" stop-opacity="0.14"/><stop offset="1" stop-color="#c8781e" stop-opacity="0"/>` +
    `</radialGradient>` +
    `<radialGradient id="tbAlarm" cx="50%" cy="50%" r="50%">` +
    `<stop offset="0" stop-color="#ff6a4a" stop-opacity="0.9"/><stop offset="0.3" stop-color="#e24a32" stop-opacity="0.55"/><stop offset="0.68" stop-color="#a52f24" stop-opacity="0.2"/><stop offset="1" stop-color="#a52f24" stop-opacity="0"/>` +
    `</radialGradient>` +
    `<radialGradient id="tbLamp" cx="50%" cy="50%" r="50%">` +
    `<stop offset="0" stop-color="#fff6d4" stop-opacity="1"/><stop offset="0.24" stop-color="#ffd166" stop-opacity="0.9"/><stop offset="0.58" stop-color="#ff8a3c" stop-opacity="0.4"/><stop offset="1" stop-color="#ff8a3c" stop-opacity="0"/>` +
    `</radialGradient>` +
    `<linearGradient id="tbBeam" x1="0" y1="0" x2="0.6" y2="1">` +
    `<stop offset="0" stop-color="#ffd166" stop-opacity="0.42"/><stop offset="0.45" stop-color="#ffb347" stop-opacity="0.2"/><stop offset="1" stop-color="#ff8a3c" stop-opacity="0"/>` +
    `</linearGradient>` +
    `<linearGradient id="tbCloud" x1="0" y1="0" x2="0" y2="1">` +
    `<stop offset="0" stop-color="#24514e"/><stop offset="0.45" stop-color="#163634"/><stop offset="1" stop-color="#0b1a18"/>` +
    `</linearGradient>` +
    `<linearGradient id="tbRoad" x1="0" y1="0" x2="0" y2="1">` +
    `<stop offset="0" stop-color="#183a37"/><stop offset="0.35" stop-color="#102b29"/><stop offset="1" stop-color="#060f0d"/>` +
    `</linearGradient>` +
    `<linearGradient id="tbFog" x1="0" y1="0" x2="0" y2="1">` +
    `<stop offset="0" stop-color="#6f9892" stop-opacity="0"/><stop offset="0.5" stop-color="#6f9892" stop-opacity="0.36"/><stop offset="1" stop-color="#6f9892" stop-opacity="0"/>` +
    `</linearGradient>` +
    `<linearGradient id="tbLeftShade" x1="0" y1="0" x2="1" y2="0">` +
    `<stop offset="0" stop-color="#030806" stop-opacity="0.84"/><stop offset="0.34" stop-color="#030806" stop-opacity="0.6"/><stop offset="0.62" stop-color="#030806" stop-opacity="0.2"/><stop offset="1" stop-color="#030806" stop-opacity="0"/>` +
    `</linearGradient>` +
    `<linearGradient id="tbBottomShade" x1="0" y1="0" x2="0" y2="1">` +
    `<stop offset="0" stop-color="#030806" stop-opacity="0"/><stop offset="0.45" stop-color="#030806" stop-opacity="0.26"/><stop offset="1" stop-color="#030806" stop-opacity="0.82"/>` +
    `</linearGradient>` +
    `<linearGradient id="tbSignGlow" x1="0" y1="0" x2="0" y2="1">` +
    `<stop offset="0" stop-color="#fff3c9"/><stop offset="0.5" stop-color="#ffd166"/><stop offset="1" stop-color="#f2b33d"/>` +
    `</linearGradient>` +
    `<linearGradient id="tbFence" x1="0" y1="0" x2="0" y2="1">` +
    `<stop offset="0" stop-color="#183a37"/><stop offset="1" stop-color="#07110d"/>` +
    `</linearGradient>` +
    `<pattern id="tbDanger" width="18" height="18" patternUnits="userSpaceOnUse" patternTransform="rotate(-38)">` +
    `<rect width="18" height="18" fill="#f2b33d"/><rect width="9" height="18" fill="#07110d"/>` +
    `</pattern>` +
    `<pattern id="tbMesh" width="14" height="14" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">` +
    `<path d="M0 0H14M0 0V14" stroke="#2f5f5c" stroke-width="1.6"/>` +
    `</pattern>` +
    `<filter id="tbBlur" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="7"/></filter>` +
    `<filter id="tbBlurSm" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="3"/></filter>` +
    `<filter id="tbPaperShadow" x="-10%" y="-10%" width="120%" height="130%"><feDropShadow dx="0" dy="8" stdDeviation="7" flood-color="#030806" flood-opacity="0.6"/></filter>` +
    BOLT_BLUR_DEF +
    CREATURE_DEFS +
    grainDefsLocal('tbg', 'tbf', 17) +
    `</defs>`;

  /* ---------- sky + lightning glow ---------- */
  const sky =
    `<rect width="${W}" height="${H}" fill="url(#tbSky)"/>` +
    `<ellipse cx="1210" cy="150" rx="580" ry="360" fill="url(#tbCold)"/>` +
    `<ellipse cx="965" cy="150" rx="310" ry="200" fill="url(#tbCold)" opacity="0.95"/>` +
    `<ellipse cx="980" cy="340" rx="470" ry="250" fill="url(#tbCold2)"/>` +
    `<ellipse cx="420" cy="390" rx="500" ry="270" fill="url(#tbCold2)" opacity="0.85"/>` +
    `<ellipse cx="1250" cy="480" rx="380" ry="170" fill="url(#tbWarm)" opacity="0.62"/>`;

  /* ---------- storm clouds ---------- */
  const clouds =
    // deep top bank
    `<path d="M0 0H1600V128C1548 106 1508 136 1452 146C1404 100 1320 84 1258 116C1206 74 1116 60 1046 96C992 62 924 64 868 102C808 68 722 64 662 100C602 72 522 82 472 120C412 90 332 94 282 130C212 98 112 102 52 134L0 128Z" fill="#040b09"/>` +
    // lit billows around the lightning
    `<path d="M596 300C638 258 696 256 740 228C774 200 824 190 872 204C900 166 956 148 1006 168C1044 130 1114 124 1162 154C1214 130 1282 146 1318 188C1366 198 1404 240 1420 292L1422 356L596 356Z" fill="url(#tbCloud)"/>` +
    `<path d="M622 300C662 264 712 260 752 234C788 208 832 200 874 214C904 178 954 162 1004 180C1042 146 1108 138 1154 168C1206 144 1268 158 1306 198C1352 208 1388 246 1404 294" fill="none" stroke="#4f7f7a" stroke-width="5" opacity="0.45"/>` +
    `<path d="M760 232C790 210 826 204 860 212M906 180C940 158 986 152 1022 168M1060 152C1098 136 1144 142 1172 162" fill="none" stroke="#a9c2b9" stroke-width="3" opacity="0.5"/>` +
    // big dark cloud mass on the right, behind the T-Rex
    `<path d="M1180 0H1600V300C1554 264 1508 270 1468 236C1424 198 1382 184 1340 144C1296 100 1240 68 1180 0Z" fill="#050d0b"/>` +
    `<path d="M1290 178C1330 144 1384 150 1414 186C1450 164 1500 174 1528 206C1562 190 1590 198 1600 218V268C1558 244 1514 258 1476 236C1440 216 1410 204 1382 196Z" fill="#0a1a17"/>` +
    // dark cloud bank rolling in from the left (keeps left dark)
    `<path d="M0 96C96 72 190 82 266 126C314 92 392 88 448 116C500 78 578 70 636 98C700 132 664 188 580 208C500 228 420 214 336 234C230 258 120 250 0 270Z" fill="#050d0b"/>` +
    `<path d="M0 240C90 218 178 228 252 258C316 244 386 250 438 280C380 330 280 350 180 344C110 340 50 352 0 366Z" fill="#07110d" opacity="0.9"/>` +
    // incandescent billow rims near the lightning
    `<path d="M640 292C676 258 716 252 750 230M790 206C818 192 846 192 872 204M900 172C936 150 976 146 1010 162M1044 140C1082 124 1124 128 1158 152M1182 162C1222 142 1268 152 1302 186" fill="none" stroke="#8fb3ac" stroke-width="7" opacity="0.34" filter="url(#tbBlurSm)"/>` +
    `<path d="M676 280C704 262 726 250 750 236M812 218C834 208 854 206 874 212M922 188C948 174 976 170 1002 178M1064 158C1094 148 1120 150 1142 162" fill="none" stroke="#e7efe4" stroke-width="2.6" opacity="0.62"/>` +
    `<ellipse cx="986" cy="140" rx="220" ry="120" fill="url(#tbCold)" opacity="0.85"/>` +
    // rolling cloud shelf from the upper left, with a lit rim
    `<path d="M0 214C84 194 162 202 230 230C292 210 362 216 420 244C340 282 244 292 150 285C90 280 38 284 0 298Z" fill="#0a1a17"/>` +
    `<path d="M0 214C84 194 162 202 230 230C292 210 362 216 420 244" fill="none" stroke="#3f706c" stroke-width="4" opacity="0.62"/>` +
    // ragged cloud wisps
    `<path d="M840 330C900 314 956 316 1008 332C1064 314 1130 318 1180 340C1100 360 940 362 840 330Z" fill="#0b1b18" opacity="0.85"/>` +
    `<path d="M520 382C600 364 684 368 750 386C680 408 590 404 520 382Z" fill="#0c1f1b" opacity="0.7"/>`;

  /* ---------- lightning ---------- */
  const bolts =
    `<g opacity="0.94">` +
    lightningBolt(1006, 54, 420, -9, 41, 1.35, 4) +
    `</g>` +
    `<g opacity="0.5">` +
    lightningBolt(760, 120, 250, 8, 77, 0.7, 2) +
    `</g>` +
    `<path d="M1006 54L948 140L980 152L916 250L944 262L886 390" fill="none" stroke="#fff9e9" stroke-width="1.4" opacity="0.5"/>`;

  /* ---------- distant ridges & mist ---------- */
  const ridges =
    `<path d="M0 560L0 520C90 508 150 490 226 486C302 482 356 500 428 470C492 444 540 456 596 474C654 492 700 468 754 452C812 434 860 454 918 468C986 484 1046 456 1112 446C1186 434 1244 462 1318 452C1392 442 1460 418 1520 428C1560 434 1584 444 1600 448L1600 600L0 600Z" fill="#0b1d1a"/>` +
    `<path d="M0 600L0 548C80 540 150 528 214 534C300 542 360 520 434 512C520 504 580 530 660 534C750 540 812 496 900 496C986 496 1040 530 1120 542C1210 556 1290 520 1380 510C1470 500 1540 520 1600 532L1600 640L0 640Z" fill="#081512"/>` +
    // cold rim highlights on the ridges
    `<path d="M226 486C302 482 356 500 428 470C492 444 540 456 596 474C654 492 700 468 754 452C812 434 860 454 918 468C986 484 1046 456 1112 446C1186 434 1244 462 1318 452C1392 442 1460 418 1520 428" fill="none" stroke="#3d6b63" stroke-width="4.5" opacity="0.6"/>` +
    `<path d="M214 534C300 542 360 520 434 512C520 504 580 530 660 534C750 540 812 496 900 496C986 496 1040 530 1120 542C1210 556 1290 520 1380 510" fill="none" stroke="#2f5f5c" stroke-width="3.5" opacity="0.55"/>` +
    `<path d="M0 520C90 508 150 490 226 486C302 482 356 500 428 470" fill="none" stroke="#1c3f3e" stroke-width="4" opacity="0.8"/>` +
    `<path d="M700 472C744 448 792 440 840 456C886 472 920 472 964 458C920 490 860 498 800 492C760 488 724 482 700 472Z" fill="#163b38" opacity="0.65"/>` +
    `<rect x="0" y="458" width="1600" height="130" fill="url(#tbFog)"/>` +
    mistBand(W, 532, 'tbMistA', P.mist, 0.4, 0.05, 1.02) +
    mistBand(W, 592, 'tbMistB', P.fog, 0.27, 0, 0.98) +
    `<ellipse cx="420" cy="560" rx="360" ry="44" fill="#6f9892" opacity="0.22" filter="url(#tbBlur)"/>`;

  /* ---------- mid jungle silhouettes ---------- */
  const palette = ['#122d27', '#0e241f', '#163630', '#102b26'];
  let jungle = '';
  // far treeline across the left (low contrast, cold rim)
  jungle += canopyBand(-20, 860, 664, 96, 200, 23, '#091713', 17, 1);
  jungle += `<path d="M0 560C60 548 100 530 140 520M180 500C240 480 280 482 330 490M390 470C450 456 500 470 550 480M620 468C680 472 720 488 770 486" fill="none" stroke="#2f5f5c" stroke-width="3" opacity="0.38"/>`;
  jungle += canopyBand(120, 1000, 688, 64, 148, 31, '#0b1d19', 15, 1);
  // tall palms in the left-mid dark (visible but low contrast so the logo reads)
  jungle += palmTrunk(214, 700, 296, 42, 13, '#0a1916', '#16322c');
  for (let i = 0; i < 7; i++) {
    const a = -166 + i * 24 + (rr() - 0.5) * 8;
    const l = 160 + rr() * 66;
    jungle += `<path d="${frondD(l, l * 0.46, 0.46, 8, 90 + i, 0.34)}" transform="translate(${n(256 + (i - 3) * 2)} ${n(408)}) rotate(${n(a)})" fill="${palette[i % 3]}" opacity="0.97"/>`;
    jungle += `<path d="${frondD(l * 0.96, l * 0.34, 0.44, 7, 190 + i, 0.34)}" transform="translate(${n(258 + (i - 3) * 2)} ${n(406)}) rotate(${n(a)})" fill="#2f5f5c" opacity="0.24"/>`;
  }
  jungle += glowCircle(214, 590, 130, 'tbPalmGlow', P.amber, 0.18);
  jungle += palmTrunk(88, 720, 258, 26, 11, '#0a1916', '#16322c');
  for (let i = 0; i < 6; i++) {
    const a = -160 + i * 25;
    const l = 126 + rr() * 52;
    jungle += `<path d="${frondD(l, l * 0.46, 0.48, 7, 120 + i, 0.32)}" transform="translate(${n(114)} ${n(466)}) rotate(${n(a)})" fill="#0a1a16"/>`;
  }
  // mid-left eucalyptus / ficus mass with a cold rim
  jungle += `<path d="M368 700C356 610 380 540 430 494C462 464 510 458 548 478C586 498 604 548 600 610C598 654 590 686 582 700Z" fill="#0b1c18"/>`;
  jungle += `<path d="M436 500C466 470 512 464 548 482C580 498 598 536 600 580" fill="none" stroke="#3d6b63" stroke-width="4" opacity="0.5"/>`;
  jungle += `<path d="M368 700C356 610 380 540 430 494" fill="none" stroke="#f2b33d" stroke-width="3" opacity="0.22"/>`;
  // right-side trees behind the gate
  jungle += canopyBand(1330, 1630, 700, 120, 230, 55, '#060f0d', 10, 1);
  jungle += canopyBand(760, 1120, 706, 70, 150, 67, '#081512', 10, 1);
  // ground-level foliage clumps
  jungle += `<g fill="#081512">` + fernClump(690, 716, 128, 5, '#081512', 6) + fernClump(1480, 720, 140, 9, '#081512', 6) + fernClump(840, 724, 92, 12, '#0a1a16', 5) + `</g>`;

  /* ---------- left fence wing (receding from gate into jungle) ---------- */
  const fenceWingLeft = (() => {
    const posts: [number, number, number][] = [
      [1014, 508, 224], [966, 522, 214], [922, 534, 204], [882, 546, 194], [846, 556, 184],
    ];
    let s = `<g>`;
    // chain mesh panels
    for (let i = 0; i < posts.length - 1; i++) {
      const [x0, y0] = posts[i];
      const [x1, y1] = posts[i + 1];
      s += `<path d="M${x0} ${y0 + 10}L${x1} ${y1 + 10}L${x1} 722L${x0} 726Z" fill="#0a1916" opacity="0.92"/>`;
      s += `<g opacity="0.55">${chainPanel(x0, y0 + 10, x1, y1 + 10, 6, 5, '#2f5f5c', 1.2, 0.7)}</g>`;
    }
    for (const [x, top, h] of posts) {
      s += `<path d="M${x - 6} 728L${x - 5} ${top}L${x} ${top - 10}L${x + 5} ${top}L${x + 6} 728Z" fill="#102420"/>`;
      s += `<path d="M${x - 5} ${top + 6}L${x - 5} 720" stroke="#4f7f7a" stroke-width="1.8" opacity="0.85"/>`;
      s += `<path d="M${x - 6} ${top + 18}h12M${x - 6} ${top + 48}h12" stroke="#f2b33d" stroke-width="2" opacity="0.45"/>`;
    }
    // warm marker lamps on the fence wing
    for (const [lx, ly] of [[1014, 508], [922, 534], [846, 556]] as [number, number][]) {
      s += `<path d="M${lx + 6} ${ly + 12}h12v14h-12z" fill="#ffd166" stroke="#07110d" stroke-width="2.4"/>`;
      s += `<circle cx="${lx + 12}" cy="${ly + 19}" r="24" fill="url(#tbLamp)" opacity="0.75"/>`;
    }
    // razor wire coils on top
    let wire = '';
    for (let x = 1048; x > 850; x -= 11) {
      const t = (1048 - x) / 200;
      const y = 500 + t * 52 + Math.sin(x * 0.3) * 6;
      wire += `M${n(x)} ${n(y)}c-7 -8 7 -16 0 -24c-7 -8 7 -16 0 -24`;
    }
    s += `<path d="${wire}" fill="none" stroke="#6f9892" stroke-width="1.6" opacity="0.32"/>`;
    return s + `</g>`;
  })();

  /* ---------- gate (built before T-Rex so the beast looms over it) ---------- */
  const gate = (() => {
    let s = '';
    // ---- gate interior: dark opening with amber glow and chain mesh ----
    s += `<rect x="1118" y="470" width="232" height="270" fill="#050d0b"/>`;
    s += `<rect x="1118" y="540" width="232" height="200" fill="url(#tbWarm)" opacity="0.5"/>`;
    s += `<rect x="1118" y="506" width="232" height="234" fill="url(#tbMesh)" opacity="0.55"/>`;
    s += `<path d="M1140 738C1160 662 1200 604 1236 584C1268 604 1300 662 1320 738Z" fill="#f2b33d" opacity="0.2"/>`;
    // distant inner lamps seen through the gate
    s += glowCircle(1214, 606, 48, 'tbGateInner1', P.gold, 0.95);
    s += glowCircle(1272, 636, 30, 'tbGateInner2', P.ember, 0.75);

    // ---- gate leaves / bars: torn open in the middle by the T-Rex ----
    const bars: { x: number; top: number; lean: number; bottom: number; bend?: number }[] = [
      { x: 1134, top: 502, lean: 0, bottom: 740 },
      { x: 1154, top: 500, lean: 0, bottom: 740 },
      { x: 1174, top: 498, lean: -7, bottom: 738, bend: 600 },
      { x: 1196, top: 498, lean: -18, bottom: 734, bend: 574 },
      { x: 1218, top: 500, lean: 12, bottom: 738, bend: 592 },
      { x: 1240, top: 502, lean: 20, bottom: 736, bend: 576 },
      { x: 1262, top: 504, lean: 4, bottom: 740, bend: 610 },
      { x: 1284, top: 506, lean: 0, bottom: 740 },
      { x: 1306, top: 508, lean: 0, bottom: 740 },
      { x: 1328, top: 510, lean: 0, bottom: 740 },
    ];
    for (const b of bars) {
      if (b.bend !== undefined) {
        const mx = b.x + b.lean * 0.5;
        s += `<path d="M${b.x} ${b.top}L${n(mx + b.lean * 0.3)} ${b.bend}L${n(b.x + b.lean * 1.5)} ${b.bottom}" fill="none" stroke="#0a1512" stroke-width="10" stroke-linecap="round"/>`;
        s += `<path d="M${b.x} ${b.top}L${n(mx + b.lean * 0.3)} ${b.bend}L${n(b.x + b.lean * 1.5)} ${b.bottom}" fill="none" stroke="#f2b33d" stroke-width="2.4" stroke-linecap="round" opacity="0.8"/>`;
        // snapped bar tip
        s += `<path d="M${n(mx + b.lean * 0.3)} ${b.bend}l${b.lean > 0 ? 14 : -14} -8" stroke="#f2b33d" stroke-width="5" stroke-linecap="round" opacity="0.75"/>`;
      } else {
        s += `<path d="M${b.x} ${b.top}L${b.x} ${b.bottom}" stroke="#0a1512" stroke-width="10" stroke-linecap="round"/>`;
        s += `<path d="M${b.x + 3} ${b.top + 6}L${b.x + 3} ${b.bottom - 8}" stroke="#ffd166" stroke-width="2.2" stroke-linecap="round" opacity="0.7"/>`;
        s += `<path d="M${b.x - 5} ${b.top + 4}l10 -14l10 14z" fill="#0a1512"/>`;
      }
    }
    // horizontal rails
    s += `<path d="M1122 548L1346 548M1122 642L1346 642M1122 722L1346 722" stroke="#0a1512" stroke-width="12"/>`;
    s += `<path d="M1122 547L1346 547M1122 641L1346 641" stroke="#f2b33d" stroke-width="2.2" opacity="0.55"/>`;
    // hazard plate across the bottom of the gate
    s += `<rect x="1124" y="702" width="220" height="26" fill="url(#tbDanger)" opacity="0.9"/>`;
    s += `<rect x="1124" y="702" width="220" height="26" fill="none" stroke="#07110d" stroke-width="4"/>`;
    // broken chain hanging from the left gate post
    s += `<path d="M1124 586C1138 596 1134 622 1128 636M1128 636c-4 14 2 24 10 30" fill="none" stroke="#c9d3cf" stroke-width="3.6" stroke-dasharray="7 5" opacity="0.85"/>`;

    // ---- fence wings ----
    s += fenceWingLeft;

    // ---- left pylon ----
    const lp = 'M1048 740L1054 452L1046 436L1062 408L1106 406L1124 428L1118 446L1124 740Z';
    s += `<g filter="url(#tbPaperShadow)">` +
      `<path d="${lp}" fill="#0c1a17"/>` +
      `<path d="M1054 452L1046 436L1062 408L1106 406L1124 428L1118 446" fill="none" stroke="#4f7f7a" stroke-width="4.5" opacity="0.95"/>` +
      `<path d="M1060 448L1058 730" stroke="#1c3f3e" stroke-width="6" opacity="0.9"/>` +
      `<path d="M1112 446L1118 734" stroke="#ffb347" stroke-width="3.5" opacity="0.6"/>` +
      `<path d="M1064 452L1062 700" stroke="#f2b33d" stroke-width="2" opacity="0.28"/>` +
      `</g>`;
    // pylon steel bands + rivets
    for (const y of [486, 560, 646, 700]) {
      s += `<path d="M1052 ${y}L1120 ${y - 2}" stroke="#0a1512" stroke-width="14"/><path d="M1052 ${y - 3}L1120 ${y - 5}" stroke="#6f807c" stroke-width="3" opacity="0.9"/>`;
      for (const x of [1062, 1084, 1106]) s += `<circle cx="${x}" cy="${y - 1}" r="2.6" fill="#c9d3cf" opacity="0.85"/>`;
    }
    // hazard base
    s += `<path d="M1052 706L1122 706L1124 740L1048 740Z" fill="url(#tbDanger)" opacity="0.92"/>`;
    s += `<path d="M1052 706L1122 706L1124 740L1048 740Z" fill="none" stroke="#07110d" stroke-width="5"/>`;

    // ---- lintel / truss beam ----
    s += `<g filter="url(#tbPaperShadow)">` +
      `<path d="M1036 414L1432 386L1432 426L1036 454Z" fill="#0b1815"/>` +
      `<path d="M1040 414L1430 387" stroke="#4f7f7a" stroke-width="5.5" opacity="0.95"/>` +
      `<path d="M1040 452L1432 424" stroke="#ffb347" stroke-width="2.5" opacity="0.45"/>` +
      `</g>`;
    // truss webbing under the beam
    let truss = '';
    for (let x = 1052; x < 1410; x += 42) {
      const yTop = 444 - (x - 1040) * 0.0716;
      truss += `M${x} ${n(yTop)}L${x + 21} ${n(yTop + 32)}L${x + 42} ${n(yTop - 3)}`;
    }
    s += `<path d="${truss}" fill="none" stroke="#0a1512" stroke-width="7" stroke-linejoin="round"/>`;
    s += `<path d="${truss}" fill="none" stroke="#3f706c" stroke-width="2.2" stroke-linejoin="round" opacity="0.75"/>`;

    // ---- sign board ----
    s += `<g transform="rotate(-2 1204 468)" filter="url(#tbPaperShadow)">` +
      `<path d="M1078 424L1330 420L1334 500L1322 514L1190 516L1078 512L1072 500Z" fill="#0b1916" stroke="#f2b33d" stroke-width="5" stroke-linejoin="round"/>` +
      `<path d="M1084 430L1324 426L1328 496L1319 507L1190 509L1084 505L1079 496Z" fill="none" stroke="#ffd166" stroke-width="1.8" opacity="0.7"/>` +
      `<path d="M1078 424L1330 420L1334 500L1322 514L1190 516L1078 512L1072 500Z" fill="url(#tbWarm)" opacity="0.22"/>` +
      // chains
      `<path d="M1098 424L1092 408M1312 420L1318 402" stroke="#c9d3cf" stroke-width="3" stroke-dasharray="5 4" opacity="0.85"/>` +
      // sign text
      `<text x="1202" y="474" text-anchor="middle" ${fontAttr(F.enDisplay)} font-size="39" font-weight="900" letter-spacing="7" fill="url(#tbSignGlow)" stroke="#07110d" stroke-width="6.5" stroke-linejoin="round" paint-order="stroke">NUBLAR</text>` +
      `<path d="M1118 482H1162M1246 481H1290" stroke="#f2b33d" stroke-width="1.8" opacity="0.7"/>` +
      `<text x="1202" y="504" text-anchor="middle" ${fontAttr(F.cnDisplay)} font-size="15.5" font-weight="700" letter-spacing="4" fill="#ffd166">围栏区 <tspan fill="#ff8a3c">·</tspan> PERIMETER</text>` +
      // grime & rain drips
      `<g fill="none" stroke="#a9c2b9" stroke-width="1.6" opacity="0.32"><path d="M1128 436v20M1272 432v24M1232 436v12M1154 440v10"/></g>` +
      `<g fill="#07110d" opacity="0.7"><circle cx="1086" cy="432" r="2.4"/><circle cx="1324" cy="428" r="2.4"/><circle cx="1084" cy="503" r="2.4"/><circle cx="1320" cy="500" r="2.4"/></g>` +
      `</g>`;

    // ---- left lantern mounted on the outer pylon face ----
    s += `<g>` +
      `<path d="M1036 474L1068 472L1072 508L1034 510Z" fill="#0b1815" stroke="#f2b33d" stroke-width="3.4"/>` +
      `<path d="M1040 480L1064 478L1067 502L1039 504Z" fill="#ffd166"/>` +
      `<path d="M1040 480L1064 478L1067 502L1039 504Z" fill="url(#tbLamp)" opacity="0.85"/>` +
      `<path d="M1042 472L1047 460L1052 472M1034 510h38" stroke="#07110d" stroke-width="3.4" stroke-linecap="round"/>` +
      `</g>`;

    // ---- floodlights on the pylon tops ----
    for (const [fx, fy] of [[1072, 442], [1392, 424]] as [number, number][]) {
      s += `<g transform="translate(${fx} ${fy})">` +
        `<path d="M-14 -8L14 -10L18 8L-16 10Z" fill="#0c1a17" stroke="#6f807c" stroke-width="2.6"/>` +
        `<circle cx="2" cy="12" r="9" fill="#ffd166"/>` +
        `<circle cx="2" cy="12" r="5" fill="#fff9e9"/>` +
        `</g>`;
    }

    // ---- left alarm beacon ----
    s += `<g>` +
      `<path d="M1070 408L1088 406L1090 388L1068 390Z" fill="#0b1815" stroke="#6f807c" stroke-width="2.5"/>` +
      `<circle cx="1079" cy="384" r="8" fill="#ff6a4a"/><circle cx="1079" cy="384" r="4.2" fill="#fff0c9"/>` +
      `<circle cx="1079" cy="384" r="56" fill="url(#tbAlarm)" opacity="0.85"/>` +
      `</g>`;

    return s;
  })();

  /* ---------- T-Rex looming over the gate ---------- */
  const trex =
    `<g transform="translate(1005 -8) scale(0.72)">` +
    trexHeadSvg({ body: '#08120f', mid: '#1c3f3e', dark: '#030806', cold: '#a9c2b9', warm: '#ffb347' }) +
    `</g>`;

  /* ---------- ground, road, puddles ---------- */
  const ground = (() => {
    let s = '';
    // dark ground base
    s += `<path d="M0 704C120 684 260 676 400 686C540 696 650 706 760 706C850 706 930 698 1002 708L1052 740L1418 740C1480 726 1540 706 1600 694L1600 900L0 900Z" fill="#060f0d"/>`;
    // wet road sweeping toward the viewer
    s += `<path d="M1058 738L1400 738C1474 802 1548 860 1600 900L590 900C760 846 930 790 1058 738Z" fill="url(#tbRoad)"/>`;
    // wet sheen down the middle of the road
    s += `<path d="M1140 742C1090 800 1040 850 980 900L1320 900C1280 842 1250 790 1236 742Z" fill="#2f5f5c" opacity="0.28"/>`;
    // road edge highlights
    s += `<path d="M1058 738C930 790 760 846 590 900" fill="none" stroke="#3f706c" stroke-width="3.5" opacity="0.65"/>`;
    s += `<path d="M1400 738C1474 802 1548 860 1600 900" fill="none" stroke="#3f706c" stroke-width="3.5" opacity="0.5"/>`;
    // amber reflections of the gate lamps on the wet road
    let refl = '';
    const rr2 = rng(303);
    for (let i = 0; i < 28; i++) {
      const y = 748 + rr2() * 136;
      const cx = 1160 + (y - 748) * 0.6 + (rr2() - 0.5) * 200;
      const w = 26 + rr2() * 74 * (0.5 + (y - 744) / 160);
      refl += `M${n(cx - w)} ${n(y)}q${n(w)} ${n(-5 - rr2() * 4)} ${n(w * 2)} 0q${n(-w)} ${n(5 + rr2() * 3)} ${n(-w * 2)} 0Z`;
    }
    s += `<g fill="#ffb347" opacity="0.44">${refl}</g>`;
    // red beacon reflection
    let reflR = '';
    for (let i = 0; i < 7; i++) {
      const y = 754 + i * 15 + rr2() * 6;
      const cx = 1338 + i * 8 + (rr2() - 0.5) * 24;
      const w = 22 + i * 9;
      reflR += `M${n(cx - w)} ${n(y)}q${n(w)} ${n(-4)} ${n(w * 2)} 0q${n(-w)} ${n(4)} ${n(-w * 2)} 0Z`;
    }
    s += `<g fill="#e24a32" opacity="0.5">${reflR}</g>`;
    // puddles with cold sky sheen on the left/foreground
    s += `<g fill="#1c3f3e" opacity="0.85"><ellipse cx="852" cy="806" rx="130" ry="14"/><ellipse cx="660" cy="856" rx="160" ry="17"/><ellipse cx="1000" cy="870" rx="120" ry="12"/><ellipse cx="360" cy="824" rx="120" ry="13"/><ellipse cx="190" cy="868" rx="140" ry="15"/></g>`;
    s += `<g fill="#6f9892" opacity="0.42"><ellipse cx="846" cy="802" rx="84" ry="5"/><ellipse cx="654" cy="851" rx="108" ry="6"/><ellipse cx="996" cy="865" rx="74" ry="5"/><ellipse cx="356" cy="820" rx="78" ry="5"/><ellipse cx="186" cy="863" rx="90" ry="6"/></g>`;
    s += `<g fill="#f2b33d" opacity="0.18"><ellipse cx="470" cy="846" rx="130" ry="9"/><ellipse cx="330" cy="870" rx="90" ry="7"/><ellipse cx="840" cy="822" rx="90" ry="7"/></g>`;
    // mud / stones
    s += `<g fill="#0b1a17"><ellipse cx="960" cy="756" rx="34" ry="8"/><ellipse cx="1100" cy="790" rx="46" ry="9"/><ellipse cx="900" cy="774" rx="24" ry="6"/><ellipse cx="1320" cy="774" rx="42" ry="9"/><ellipse cx="620" cy="784" rx="28" ry="7"/><ellipse cx="480" cy="808" rx="36" ry="8"/></g>`;
    s += `<g fill="#1c3f3e" opacity="0.8"><ellipse cx="954" cy="753" rx="22" ry="4"/><ellipse cx="1094" cy="786" rx="30" ry="4"/><ellipse cx="616" cy="781" rx="16" ry="3"/></g>`;
    // broken bar & debris on the road near the gate
    s += `<path d="M1006 764L1062 748M1010 770L1058 758" stroke="#0a1512" stroke-width="7" stroke-linecap="round"/>` +
      `<path d="M1006 762L1062 746" stroke="#f2b33d" stroke-width="2" opacity="0.6"/>` +
      `<g fill="#0a1512"><ellipse cx="1038" cy="782" rx="20" ry="5"/><ellipse cx="1072" cy="796" rx="12" ry="4"/></g>` +
      `<g fill="#f2b33d" opacity="0.55"><circle cx="1022" cy="772" r="2.2"/><circle cx="1076" cy="754" r="1.8"/><circle cx="992" cy="790" r="1.6"/></g>`;
    // grass & reeds at the road edges and left foreground
    s += `<path d="${grassD(0, 700, 902, 132, 48, 8, 0.2)}" fill="#07120f"/>`;
    s += `<path d="${grassD(1120, 1600, 900, 78, 26, 15, 0.1)}" fill="#081411"/>`;
    s += `<path d="${grassD(520, 900, 898, 64, 18, 21, 0.25)}" fill="#091612"/>`;
    s += `<path d="${grassD(740, 1030, 742, 44, 16, 27, 0.22)}" fill="#07130f"/>`;
    return s;
  })();

  /* ---------- abandoned patrol jeep, left of the road ---------- */
  const jeep =
    `<g transform="translate(-104 8)">` +
    `<ellipse cx="902" cy="722" rx="146" ry="12" fill="#030806" opacity="0.75"/>` +
    // body silhouette facing right
    `<path d="M792 716L792 694L804 686L816 666L872 658L914 658L940 676L980 682L992 694L994 716Z" fill="#0a1a16"/>` +
    `<path d="M822 688L834 670L870 666L870 688Z" fill="#1c3f3e"/>` +
    `<path d="M878 688L878 666L908 666L926 680L930 688Z" fill="#1c3f3e"/>` +
    `<path d="M816 666L872 658L914 658L940 676" fill="none" stroke="#5b8c86" stroke-width="3.4" opacity="0.9"/>` +
    `<path d="M792 694L804 686L816 666" fill="none" stroke="#5b8c86" stroke-width="2.6" opacity="0.6"/>` +
    `<path d="M900 660L940 676L980 682L992 694" fill="none" stroke="#f2b33d" stroke-width="2.2" opacity="0.45"/>` +
    // roof rack, spare wheel, roll bar
    `<path d="M824 658H908M834 648H892M840 648V658M884 648V658" stroke="#0a1a16" stroke-width="4" stroke-linecap="round"/>` +
    `<circle cx="786" cy="690" r="12" fill="#040c0a" stroke="#2f5f5c" stroke-width="3"/><circle cx="786" cy="690" r="5" fill="#0a1a16"/>` +
    `<circle cx="836" cy="712" r="15" fill="#040c0a" stroke="#16322c" stroke-width="2"/><circle cx="836" cy="712" r="7" fill="#2f5f5c"/><circle cx="954" cy="712" r="15" fill="#040c0a" stroke="#16322c" stroke-width="2"/><circle cx="954" cy="712" r="7" fill="#2f5f5c"/>` +
    // hazard strip and headlights
    `<path d="M796 700H834" stroke="#f2b33d" stroke-width="4" opacity="0.75"/>` +
    `<circle cx="988" cy="692" r="6" fill="#ffd166"/><circle cx="988" cy="692" r="24" fill="#ffd166" opacity="0.45" filter="url(#tbBlurSm)"/>` +
    `<path d="M992 692L1140 666L1140 724Z" fill="#ffd166" opacity="0.16" filter="url(#tbBlur)"/>` +
    `<circle cx="978" cy="694" r="3.5" fill="#ff8a3c" opacity="0.85"/>` +
    `</g>`;

  /* ---------- right gate front: fence wing, right pylon, lantern, beacon ---------- */
  const rightGate = (() => {
    let s = '';
    // right fence wing, sitting in front of the T-Rex's body
    s += `<path d="M1424 522L1600 480L1600 742L1424 742Z" fill="#07120f"/>`;
    s += `<g opacity="0.65">${chainPanel(1428, 518, 1600, 488, 9, 8, '#3f706c', 1.6, 0.7)}</g>`;
    s += `<path d="M1424 522L1600 480" stroke="#3f706c" stroke-width="4" opacity="0.75"/>`;
    let wire = '';
    for (let x = 1600; x > 1424; x -= 11) {
      const t = (1600 - x) / 176;
      const y = 480 + t * 42 + Math.sin(x * 0.3) * 6;
      wire += `M${n(x)} ${n(y)}c-7 -8 7 -16 0 -24c-7 -8 7 -16 0 -24`;
    }
    s += `<path d="${wire}" fill="none" stroke="#a9c2b9" stroke-width="1.8" opacity="0.38"/>`;
    for (const x of [1444, 1492, 1544]) {
      const top = 486 + (1600 - x) * 0.2;
      s += `<path d="M${x - 7} 744L${x - 6} ${top}L${x} ${top - 10}L${x + 6} ${top}L${x + 7} 744Z" fill="#0a1916"/>`;
      s += `<path d="M${x - 5} ${top + 8}L${x - 5} 734" stroke="#4f7f7a" stroke-width="2" opacity="0.75"/>`;
      s += `<path d="M${x - 6} ${top + 22}h12M${x - 6} ${top + 54}h12" stroke="#f2b33d" stroke-width="2" opacity="0.4"/>`;
    }
    // right pylon
    const rp = 'M1346 742L1350 430L1338 410L1358 382L1402 378L1420 402L1412 424L1418 742Z';
    s += `<g filter="url(#tbPaperShadow)">` +
      `<path d="${rp}" fill="#0c1a17"/>` +
      `<path d="M1350 430L1338 410L1358 382L1402 378L1420 402L1412 424" fill="none" stroke="#5b8c86" stroke-width="4.5" opacity="0.95"/>` +
      `<path d="M1356 432L1358 734" stroke="#1c3f3e" stroke-width="6" opacity="0.9"/>` +
      `<path d="M1406 426L1412 734" stroke="#ff8a3c" stroke-width="3.5" opacity="0.55"/>` +
      `<path d="M1400 430L1404 700" stroke="#ffd166" stroke-width="2" opacity="0.35"/>` +
      `</g>`;
    for (const y of [462, 540, 628, 698]) {
      s += `<path d="M1350 ${y}L1414 ${y}" stroke="#0a1512" stroke-width="14"/><path d="M1350 ${y - 3}L1414 ${y - 3}" stroke="#6f807c" stroke-width="3" opacity="0.9"/>`;
      for (const x of [1360, 1382, 1404]) s += `<circle cx="${x}" cy="${y - 1}" r="2.6" fill="#c9d3cf" opacity="0.85"/>`;
    }
    s += `<path d="M1350 704L1416 704L1418 742L1346 742Z" fill="url(#tbDanger)" opacity="0.92"/>`;
    s += `<path d="M1350 704L1416 704L1418 742L1346 742Z" fill="none" stroke="#07110d" stroke-width="5"/>`;
    // right lantern on the outer face
    s += `<g>` +
      `<path d="M1408 498L1440 500L1444 534L1406 536Z" fill="#0b1815" stroke="#f2b33d" stroke-width="3.4"/>` +
      `<path d="M1412 504L1436 506L1439 528L1411 530Z" fill="#ffd166"/>` +
      `<path d="M1412 504L1436 506L1439 528L1411 530Z" fill="url(#tbLamp)" opacity="0.85"/>` +
      `<path d="M1412 498L1418 486L1424 498M1406 536h40" stroke="#07110d" stroke-width="3.4" stroke-linecap="round"/>` +
      `</g>`;
    // right red alarm beacon on the pylon top
    s += `<g>` +
      `<path d="M1368 382L1386 380L1388 358L1366 360Z" fill="#0b1815" stroke="#6f807c" stroke-width="2.5"/>` +
      `<circle cx="1377" cy="354" r="9.5" fill="#ff6a4a"/><circle cx="1377" cy="354" r="5" fill="#fff0c9"/>` +
      `<circle cx="1377" cy="354" r="78" fill="url(#tbAlarm)"/>` +
      `<path d="M1338 328L1377 354L1416 328" fill="none" stroke="#ff6a4a" stroke-width="3.5" opacity="0.55" filter="url(#tbBlurSm)"/>` +
      `</g>`;
    // small red warning strobe on the lattice
    s += `<circle cx="1432" cy="560" r="5" fill="#ff6a4a"/><circle cx="1432" cy="560" r="26" fill="url(#tbAlarm)" opacity="0.8"/>`;
    return s;
  })();

  /* ---------- light beams + glows ---------- */
  const lights =
    // warm glow spilling from the gate opening
    `<ellipse cx="1232" cy="600" rx="330" ry="220" fill="url(#tbWarm)" opacity="0.52"/>` +
    // amber beams from the floodlights, cutting down-left through the rain
    `<g opacity="0.85">` +
    `<path d="M1076 452L1090 462L950 852L780 852Z" fill="url(#tbBeam)" filter="url(#tbBlur)"/>` +
    `<path d="M1396 436L1410 446L1340 852L1170 852Z" fill="url(#tbBeam)" filter="url(#tbBlur)" opacity="0.75"/>` +
    `</g>` +
    // lamp bloom
    glowCircle(1052, 492, 118, 'tbLampGlowL', P.gold, 0.95) +
    glowCircle(1424, 518, 132, 'tbLampGlowR', P.gold, 0.95) +
    glowCircle(1377, 354, 108, 'tbAlarmGlow', P.alarm, 0.68) +
    glowCircle(1079, 384, 96, 'tbAlarmGlow2', P.alarm, 0.75) +
    // warm rim spill on the T-Rex's jaw from the lamps below
    `<ellipse cx="1130" cy="440" rx="150" ry="54" fill="url(#tbWarm)" opacity="0.5"/>` +
    // low mist rolling across the road
    `<ellipse cx="1050" cy="752" rx="400" ry="46" fill="#6f9892" opacity="0.24" filter="url(#tbBlur)"/>` +
    `<ellipse cx="1290" cy="716" rx="270" ry="36" fill="#a9c2b9" opacity="0.16" filter="url(#tbBlur)"/>` +
    `<ellipse cx="420" cy="730" rx="420" ry="54" fill="#6f9892" opacity="0.22" filter="url(#tbBlur)"/>` +
    // floating embers near the gate
    Array.from({ length: 14 }, (_, i) => {
      const x = 1020 + rr() * 390;
      const y = 430 + rr() * 250;
      return `<circle cx="${n(x)}" cy="${n(y)}" r="${n(1.2 + rr() * 1.8)}" fill="${i % 3 ? P.gold : P.ember}" opacity="${n(0.35 + rr() * 0.45)}"/>`;
    }).join('');

  /* ---------- foreground foliage & framing ---------- */
  const fg = (() => {
    let s = '';
    // top-left canopy frame with cold rim
    s += `<g fill="#030a08">` +
      `<path d="M0 0H226C206 38 176 60 138 68C114 100 74 116 30 116L0 130Z"/>` +
      `<path d="${frondD(250, 114, 0.6, 8, 301, 0.5)}" transform="translate(26 -10) rotate(24)"/>` +
      `<path d="${frondD(220, 100, 0.7, 8, 302, 0.4)}" transform="translate(84 -16) rotate(54)"/>` +
      `<path d="${frondD(180, 82, 0.7, 7, 303, 0.4)}" transform="translate(8 30) rotate(72)"/>` +
      `</g>`;
    s += `<g fill="none" stroke="#3f706c" stroke-width="2.6" opacity="0.5">` +
      `<path d="M0 0H226C206 38 176 60 138 68C114 100 74 116 30 116"/>` +
      `<path d="M60 14C110 40 150 66 182 104"/><path d="M150 10C176 42 204 64 240 78"/>` +
      `</g>`;
    // left edge trunk
    s += `<path d="M0 0H46C54 140 46 280 30 430C24 486 12 536 0 574Z" fill="#040c0a"/>`;
    s += `<path d="M40 0C50 140 44 280 30 430" fill="none" stroke="#1c3f3e" stroke-width="3.5" opacity="0.75"/>`;
    // left foreground reeds / fern silhouettes
    s += `<g>` + fernClump(76, 902, 178, 31, '#06110e', 6) + fernClump(256, 900, 136, 33, '#081512', 5) + `</g>`;
    s += `<path d="M0 744C40 716 96 710 140 730C170 744 180 780 168 806C130 790 70 796 0 830Z" fill="#050e0c"/>`;
    s += `<path d="M0 744C40 716 96 710 140 730" fill="none" stroke="#2f5f5c" stroke-width="2.6" opacity="0.5"/>`;
    // big tropical leaves framing the bottom-right
    s += `<g>` +
      `<path d="${frondD(440, 200, 0.55, 10, 401, 0.34)}" transform="translate(1622 904) rotate(-126)" fill="#050e0c"/>` +
      `<path d="${frondD(390, 176, 0.5, 10, 402, 0.4)}" transform="translate(1632 880) rotate(-96)" fill="#07120f"/>` +
      `<path d="${frondD(350, 156, 0.45, 9, 403, 0.36)}" transform="translate(1640 900) rotate(-156)" fill="#040c0a"/>` +
      `<path d="${frondD(310, 136, 0.4, 9, 404, 0.34)}" transform="translate(1604 770) rotate(-112)" fill="#081411"/>` +
      `<path d="${leafD(290, 128, 0.36, 411)}" transform="translate(1614 700) rotate(-136)" fill="#07120f"/>` +
      `<path d="${leafD(260, 112, 0.36, 413)}" transform="translate(1616 590) rotate(-150)" fill="#06100d"/>` +
      `</g>`;
    // rim-lit leaves catching the amber / cold
    s += `<path d="${leafD(260, 104, 0.4, 412)}" transform="translate(1620 930) rotate(-144)" fill="#0c1f1b"/>`;
    s += `<g fill="none" stroke-linecap="round">` +
      `<path d="M1578 846C1500 810 1432 798 1372 804" stroke="#f2b33d" stroke-width="2.6" opacity="0.5"/>` +
      `<path d="M1592 754C1520 728 1468 726 1420 740" stroke="#f2b33d" stroke-width="2.2" opacity="0.35"/>` +
      `<path d="M1596 884C1544 848 1490 832 1436 834" stroke="#a9c2b9" stroke-width="2.2" opacity="0.35"/>` +
      `<path d="M1600 610C1560 584 1520 574 1482 578" stroke="#a9c2b9" stroke-width="2.2" opacity="0.3"/>` +
      `</g>`;
    // mid-left palm silhouette (below the logo zone)
    s += palmTrunk(372, 804, 224, 26, 9, '#050e0c', '#0b1c18');
    for (let i = 0; i < 6; i++) {
      const a = -166 + i * 27 + (rr() - 0.5) * 8;
      const l = 112 + rr() * 56;
      s += `<path d="${frondD(l, l * 0.46, 0.46, 7, 420 + i, 0.34)}" transform="translate(${n(402)} ${n(582)}) rotate(${n(a)})" fill="#050f0c"/>`;
    }
    // foreground fence strands crossing the bottom-right corner
    s += `<g fill="none" stroke="#0a1714" stroke-width="5.5" opacity="0.95">` +
      `<path d="M1600 646C1500 672 1436 710 1392 762"/><path d="M1600 672C1510 698 1452 736 1412 794"/>` +
      `</g>`;
    s += `<g fill="none" stroke="#f2b33d" stroke-width="2" opacity="0.42"><path d="M1600 644C1500 670 1436 708 1392 760"/></g>`;
    // grass in the immediate foreground corners
    s += `<path d="${grassD(1380, 1600, 900, 100, 24, 43, 0.1)}" fill="#040c0a"/>`;
    s += `<path d="${grassD(0, 240, 900, 92, 22, 44, 0.24)}" fill="#040c0a"/>`;
    return s;
  })();

  /* ---------- weather + grade ---------- */
  const weather =
    rainSet(W, H, 501, { intensity: 1.3, color: P.fog, warm: P.gold, splashes: true }) +
    // rain in front of the gate, lit warm
    rainLayer({ w: W, h: H, count: 56, seed: 611, x0: 900, x1: 1600, y0: 280, y1: 880, lenMin: 50, lenMax: 130, angle: 17, color: P.gold, width: 1.8, opacity: 0.32 }) +
    // rain glinting on the left, cold
    rainLayer({ w: W, h: H, count: 32, seed: 613, x0: 0, x1: 860, y0: 80, y1: 820, lenMin: 44, lenMax: 110, angle: 15, color: '#d7e4da', width: 1.4, opacity: 0.22 }) +
    // splash glints around the lit road
    `<g fill="none" stroke="${P.gold}" stroke-width="1.8" stroke-linecap="round" opacity="0.42">` +
    Array.from({ length: 24 }, () => {
      const x = 1020 + rr() * 450;
      const y = 760 + rr() * 130;
      const w = 6 + rr() * 14;
      return `<path d="M${n(x - w)} ${n(y)}q${n(w)} ${n(-4 - rr() * 3)} ${n(w * 2)} 0"/>`;
    }).join('') +
    `</g>`;

  const grade =
    `<rect width="${W}" height="${H}" fill="url(#tbLeftShade)"/>` +
    `<rect y="500" width="${W}" height="400" fill="url(#tbBottomShade)"/>` +
    vignette(W, H, 'tbVig', { color: P.black, opacity: 0.68, rx: 0.74, ry: 0.72, inner: '52%' }) +
    paperOverlay(W, H, { grain: 'tbg', fiber: 'tbf' }, 0.44, 0.32);

  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">` +
    defs +
    sky +
    clouds +
    bolts +
    ridges +
    jungle +
    gate +
    trex +
    ground +
    jeep +
    rightGate +
    lights +
    fg +
    weather +
    grade +
    `</svg>`;
  return svg;
}

/** Local grain defs builder (kept here to avoid exporting GrainIds from kit). */
function grainDefsLocal(grain: string, fiber: string, seed: number): string {
  return (
    `<filter id="${grain}" x="-2%" y="-2%" width="104%" height="104%" color-interpolation-filters="sRGB">` +
    `<feTurbulence type="fractalNoise" baseFrequency="0.86" numOctaves="2" seed="${seed}" stitchTiles="stitch"/>` +
    `<feColorMatrix type="saturate" values="0"/>` +
    `<feComponentTransfer><feFuncA type="linear" slope="1.15" intercept="-0.12"/></feComponentTransfer>` +
    `</filter>` +
    `<filter id="${fiber}" x="-2%" y="-2%" width="104%" height="104%" color-interpolation-filters="sRGB">` +
    `<feTurbulence type="fractalNoise" baseFrequency="0.011 0.019" numOctaves="3" seed="${seed + 3}" stitchTiles="stitch"/>` +
    `<feColorMatrix type="saturate" values="0"/>` +
    `<feComponentTransfer><feFuncA type="linear" slope="0.95" intercept="0"/></feComponentTransfer>` +
    `</filter>`
  );
}

export function titleBgUrl(): string {
  return svgToDataUrl(buildTitleBg());
}
