/**
 * 16:9 full-bleed illustrations for character select, prologue and the three
 * chapters. Every scene is an original paper-cut / screen-print composition
 * with a dark quiet zone for the UI text overlay.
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
  grainDefs,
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
import { brachioSvg, CREATURE_DEFS, raptorSvg, trexBodySvg, trexHeadSvg } from './dinos';

const W = 1600;
const H = 900;

/** Standard grade for the chapter plates: left/bottom quiet zone + grain. */
function plateGrade(prefix: string, opts: { left?: number; bottom?: number; vig?: number; grain?: number } = {}): string {
  const { left = 0.66, bottom = 0.8, vig = 0.68, grain = 0.44 } = opts;
  return (
    `<radialGradient id="${prefix}Vig" cx="50%" cy="48%" r="72%">` +
    `<stop offset="0" stop-color="#030806" stop-opacity="0"/><stop offset="0.62" stop-color="#030806" stop-opacity="${(vig * 0.42).toFixed(2)}"/><stop offset="1" stop-color="#030806" stop-opacity="${vig}"/>` +
    `</radialGradient>` +
    `<linearGradient id="${prefix}Left" x1="0" y1="0" x2="1" y2="0">` +
    `<stop offset="0" stop-color="#030806" stop-opacity="${left}"/><stop offset="0.32" stop-color="#030806" stop-opacity="${(left * 0.7).toFixed(2)}"/><stop offset="0.62" stop-color="#030806" stop-opacity="${(left * 0.22).toFixed(2)}"/><stop offset="1" stop-color="#030806" stop-opacity="0"/>` +
    `</linearGradient>` +
    `<linearGradient id="${prefix}Bottom" x1="0" y1="0" x2="0" y2="1">` +
    `<stop offset="0" stop-color="#030806" stop-opacity="0"/><stop offset="0.5" stop-color="#030806" stop-opacity="${(bottom * 0.35).toFixed(2)}"/><stop offset="1" stop-color="#030806" stop-opacity="${bottom}"/>` +
    `</linearGradient>`
  );
}

function gradeLayer(prefix: string): string {
  return (
    `<rect width="${W}" height="${H}" fill="url(#${prefix}Left)"/>` +
    `<rect y="460" width="${W}" height="440" fill="url(#${prefix}Bottom)"/>` +
    `<rect width="${W}" height="${H}" fill="url(#${prefix}Vig)"/>` +
    paperOverlay(W, H, { grain: `${prefix}g`, fiber: `${prefix}f` }, 0.44, 0.32)
  );
}

/* ================================================================== */
/* CHARACTER SELECT BACKGROUND — dark, abstract, low-contrast stage    */
/* ================================================================== */

export function buildSelectBg(): string {
  const p = 'sb';
  const rr = rng(77);
  const defs =
    `<defs>` +
    `<linearGradient id="sbSky" x1="0" y1="0" x2="0" y2="1">` +
    `<stop offset="0" stop-color="#040b09"/><stop offset="0.35" stop-color="#081613"/><stop offset="0.62" stop-color="#0f2522"/><stop offset="0.82" stop-color="#0b1c19"/><stop offset="1" stop-color="#050d0b"/>` +
    `</linearGradient>` +
    `<radialGradient id="sbWarm" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#ffb347" stop-opacity="0.42"/><stop offset="0.45" stop-color="#c8781e" stop-opacity="0.22"/><stop offset="1" stop-color="#c8781e" stop-opacity="0"/></radialGradient>` +
    `<radialGradient id="sbCold" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#6f9892" stop-opacity="0.34"/><stop offset="0.55" stop-color="#2f5f5c" stop-opacity="0.18"/><stop offset="1" stop-color="#2f5f5c" stop-opacity="0"/></radialGradient>` +
    `<radialGradient id="sbAlarm" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#ff6a4a" stop-opacity="0.8"/><stop offset="0.5" stop-color="#e24a32" stop-opacity="0.3"/><stop offset="1" stop-color="#e24a32" stop-opacity="0"/></radialGradient>` +
    `<linearGradient id="sbPath" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1a3a37"/><stop offset="0.5" stop-color="#0f2522"/><stop offset="1" stop-color="#050d0b"/></linearGradient>` +
    `<linearGradient id="sbBeam" x1="0" y1="0" x2="0.7" y2="1"><stop offset="0" stop-color="#ffd166" stop-opacity="0.3"/><stop offset="0.6" stop-color="#ffb347" stop-opacity="0.12"/><stop offset="1" stop-color="#ff8a3c" stop-opacity="0"/></linearGradient>` +
    `<linearGradient id="sbFog" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6f9892" stop-opacity="0"/><stop offset="0.5" stop-color="#6f9892" stop-opacity="0.3"/><stop offset="1" stop-color="#6f9892" stop-opacity="0"/></linearGradient>` +
    `<filter id="sbBlur" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="8"/></filter>` +
    BOLT_BLUR_DEF +
    CREATURE_DEFS +
    grainDefs({ grain: 'sbg', fiber: 'sbf' }, 23) +
    plateGrade(p, { left: 0.56, bottom: 0.7, vig: 0.6 }) +
    `</defs>`;

  let s = '';
  s += `<rect width="${W}" height="${H}" fill="url(#sbSky)"/>`;
  // glows: warm right, cold left
  s += `<ellipse cx="1320" cy="340" rx="580" ry="440" fill="url(#sbWarm)"/>`;
  s += `<ellipse cx="480" cy="420" rx="560" ry="380" fill="url(#sbCold)"/>`;
  s += `<ellipse cx="1180" cy="320" rx="430" ry="300" fill="url(#sbCold)" opacity="0.85"/>`;
  // storm clouds
  s += `<path d="M0 0H1600V150C1520 128 1460 156 1400 166C1340 120 1260 112 1200 148C1130 108 1040 110 980 152C910 112 820 112 760 154C690 120 610 126 560 164C480 128 390 138 330 176C260 142 160 148 90 184L0 174Z" fill="#040b09"/>`;
  s += `<path d="M820 330C890 280 970 292 1040 258C1100 228 1180 224 1240 256C1300 228 1380 238 1430 280C1480 290 1520 330 1540 380L1540 440L820 440Z" fill="#0c211e" opacity="0.9"/>`;
  s += `<path d="M840 334C904 294 976 302 1042 270C1098 242 1174 238 1236 268C1296 242 1372 250 1420 290" fill="none" stroke="#4f7f7a" stroke-width="4" opacity="0.4"/>`;
  s += `<path d="M0 160C80 138 170 144 240 182C300 152 380 154 430 190C500 160 590 158 640 194C570 240 470 254 360 248C240 242 120 256 0 280Z" fill="#050d0b" opacity="0.95"/>`;
  // faint far lightning
  s += `<g opacity="0.55">${lightningBolt(1216, 54, 300, -5, 88, 0.85, 2)}</g>`;
  s += `<ellipse cx="1210" cy="130" rx="300" ry="170" fill="url(#sbCold)" opacity="0.9"/>`;
  // far ridges and canopy
  s += `<path d="M0 610L0 560C90 548 170 524 260 518C350 512 420 534 500 512C590 488 660 498 740 520C820 542 900 512 980 498C1060 484 1130 508 1210 520C1300 534 1380 508 1460 500C1530 494 1580 510 1600 518L1600 640L0 640Z" fill="#0a1b18"/>`;
  s += `<path d="M0 620C120 590 260 582 400 596C560 612 720 600 860 580C1020 558 1200 570 1360 588C1460 600 1540 600 1600 590L1600 700L0 700Z" fill="#07130f"/>`;
  s += `<path d="M260 518C350 512 420 534 500 512C590 488 660 498 740 520C820 542 900 512 980 498C1060 484 1130 508 1210 520" fill="none" stroke="#2f5f5c" stroke-width="3" opacity="0.45"/>`;
  // far T-Rex silhouette watching from the mist (low contrast, right side)
  s += `<g opacity="0.88" transform="translate(1002 78) scale(0.74)">` +
    trexHeadSvg({ body: '#08130f', mid: '#1c3f3e', dark: '#030806', cold: '#8fb0a8', warm: '#ffb347' }) +
    `</g>`;
  s += `<ellipse cx="1240" cy="478" rx="470" ry="130" fill="#0b1b18" opacity="0.6" filter="url(#sbBlur)"/>`;
  // fence lines left and right, receding
  s += chainPanel(50, 480, 380, 560, 10, 10, '#2f5f5c', 1.4, 0.5);
  s += chainPanel(1230, 500, 1600, 450, 10, 12, '#3f706c', 1.5, 0.55);
  for (const [x, top, bot] of [[62, 470, 740], [160, 486, 746], [268, 502, 752], [384, 520, 760], [1260, 492, 756], [1378, 476, 748], [1500, 460, 744], [1590, 446, 740]] as [number, number, number][]) {
    s += `<path d="M${x - 10} ${bot}L${x - 9} ${top}L${x} ${top - 16}L${x + 9} ${top}L${x + 10} ${bot}Z" fill="#0e211d" stroke="#030806" stroke-width="4"/>`;
    s += `<path d="M${x - 7} ${top + 10}L${x - 7} ${bot - 14}" stroke="#6f9892" stroke-width="3" opacity="0.85"/>`;
    s += `<path d="M${x - 9} ${top + 34}h18M${x - 9} ${top + 78}h18" stroke="#f2b33d" stroke-width="3" opacity="0.6"/>`;
  }
  // amber lamps on the fence + far red beacons
  s += glowCircle(384, 540, 190, 'sbLampL', P.amber, 0.9);
  s += `<path d="M366 512H402L406 548H362Z" fill="#ffd166" stroke="#07110d" stroke-width="5"/><path d="M370 520H398L400 540H368Z" fill="#fff9e9"/><path d="M366 512L374 498L382 512" fill="none" stroke="#07110d" stroke-width="5"/>`;
  s += glowCircle(1262, 500, 220, 'sbLampR', P.gold, 0.95);
  s += `<path d="M1242 470H1282L1288 510H1236Z" fill="#ffd166" stroke="#07110d" stroke-width="5"/><path d="M1248 478H1276L1278 502H1246Z" fill="#fff9e9"/><path d="M1242 470L1250 454L1258 470" fill="none" stroke="#07110d" stroke-width="5"/>`;
  s += `<circle cx="1518" cy="432" r="9" fill="#ff6a4a"/><circle cx="1518" cy="432" r="70" fill="url(#sbAlarm)"/>`;
  s += `<circle cx="160" cy="458" r="7" fill="#ff6a4a"/><circle cx="160" cy="458" r="50" fill="url(#sbAlarm)" opacity="0.8"/>`;
  // extra lanterns deeper in the scene
  s += glowCircle(90, 600, 130, 'sbLampL2', P.amber, 0.7);
  s += `<path d="M78 586H102L106 616H74Z" fill="#ffd166" stroke="#07110d" stroke-width="4.4"/>`;
  s += glowCircle(1600, 610, 150, 'sbLampR2', P.gold, 0.75);
  s += `<path d="M1582 592H1604V624H1582Z" fill="#ffd166" stroke="#07110d" stroke-width="4.4"/>`;
  // light shafts from the right-hand lamp
  s += `<g opacity="0.8"><path d="M1268 536L1296 548L1120 900L880 900Z" fill="url(#sbBeam)" filter="url(#sbBlur)"/></g>`;
  s += `<g opacity="0.55"><path d="M388 558L406 566L300 900L120 900Z" fill="url(#sbBeam)" filter="url(#sbBlur)"/></g>`;
  // wet path through the middle
  s += `<path d="M760 610C840 640 910 700 980 900L420 900C560 780 660 680 760 610Z" fill="url(#sbPath)" opacity="0.9"/>`;
  s += `<path d="M760 610C660 680 560 780 420 900" fill="none" stroke="#2f5f5c" stroke-width="3" opacity="0.35"/>`;
  let refl = '';
  for (let i = 0; i < 18; i++) {
    const y = 690 + rr() * 190;
    const cx = 750 + (y - 690) * 0.4 + (rr() - 0.5) * 260;
    const w = 30 + rr() * 80;
    refl += `M${n(cx - w)} ${n(y)}q${n(w)} ${n(-5)} ${n(w * 2)} 0q${n(-w)} ${n(5)} ${n(-w * 2)} 0Z`;
  }
  s += `<g fill="#ffb347" opacity="0.34">${refl}</g>`;
  s += `<g fill="#e24a32" opacity="0.26"><ellipse cx="1310" cy="790" rx="150" ry="9"/><ellipse cx="1290" cy="824" rx="110" ry="7"/></g>`;
  // tall palms framing the edges
  s += palmTrunk(70, 760, 380, 34, 14, '#07130f', '#102720');
  for (let i = 0; i < 6; i++) {
    const a = -162 + i * 25;
    const l = 140 + rr() * 60;
    s += `<path d="${frondD(l, l * 0.46, 0.46, 8, 531 + i, 0.34)}" transform="translate(${n(106)} ${n(384)}) rotate(${n(a)})" fill="#081512"/>`;
  }
  s += palmTrunk(1530, 760, 400, -30, 15, '#07130f', '#102720');
  for (let i = 0; i < 6; i++) {
    const a = -148 + i * 25;
    const l = 140 + rr() * 64;
    s += `<path d="${frondD(l, l * 0.46, 0.46, 8, 541 + i, 0.34)}" transform="translate(${n(1498)} ${n(364)}) rotate(${n(a)})" fill="#081512"/>`;
  }
  // mist across the stage
  s += `<rect x="0" y="530" width="1600" height="160" fill="url(#sbFog)"/>`;
  s += mistBand(W, 640, 'sbMist1', P.mist, 0.34, 0.1, 1.02);
  s += mistBand(W, 716, 'sbMist2', P.fog, 0.2, 0, 0.95);
  s += `<ellipse cx="820" cy="700" rx="620" ry="90" fill="#6f9892" opacity="0.16" filter="url(#sbBlur)"/>`;
  // ground vegetation + foreground framing
  s += `<path d="M0 700C120 668 260 664 400 676C560 690 700 706 820 700C980 692 1120 680 1260 690C1380 698 1500 684 1600 666L1600 900L0 900Z" fill="#050e0c"/>`;
  s += `<path d="${grassD(0, 700, 902, 120, 40, 9, 0.16)}" fill="#040c0a"/>`;
  s += `<path d="${grassD(1000, 1600, 900, 90, 24, 13, 0.1)}" fill="#040c0a"/>`;
  s += `<g fill="#040c0a">` +
    `<path d="${frondD(430, 200, 0.55, 10, 501, 0.36)}" transform="translate(1620 900) rotate(-126)"/>` +
    `<path d="${frondD(390, 180, 0.5, 10, 502, 0.4)}" transform="translate(1630 882) rotate(-98)"/>` +
    `<path d="${frondD(360, 160, 0.46, 9, 503, 0.36)}" transform="translate(1640 900) rotate(-154)"/>` +
    `<path d="${leafD(300, 140, 0.36, 511)}" transform="translate(1620 720) rotate(-138)"/>` +
    `<path d="${frondD(380, 180, 0.55, 10, 504, 0.36)}" transform="translate(-20 900) rotate(-56)"/>` +
    `<path d="${frondD(330, 150, 0.5, 9, 505, 0.36)}" transform="translate(10 900) rotate(-30)"/>` +
    `<path d="${leafD(280, 126, 0.36, 512)}" transform="translate(0 730) rotate(-34)"/>` +
    `</g>`;
  s += `<g fill="none" stroke="#f2b33d" stroke-width="2.4" opacity="0.35" stroke-linecap="round"><path d="M1560 860C1480 826 1410 812 1350 816M1560 760C1500 730 1450 724 1400 736"/></g>`;
  // soft top-left canopy, keeps header zone dark
  s += `<path d="M0 0H260C230 46 190 74 140 84C104 120 60 136 0 140Z" fill="#030a08"/>`;
  s += `<path d="${frondD(250, 110, 0.6, 8, 521, 0.46)}" transform="translate(20 -12) rotate(28)" fill="#030a08"/>`;
  // embers / motes in the four character accent colours
  const accents = [P.amber, '#f0c35a', '#ff6a3d', '#d7b25c'];
  s += accents.map((c, i) =>
    Array.from({ length: 5 }, () => {
      const x = 180 + rr() * 1260;
      const y = 180 + rr() * 520;
      return `<circle cx="${n(x)}" cy="${n(y)}" r="${n(1.2 + rr() * 2.2)}" fill="${c}" opacity="${n(0.25 + rr() * 0.4)}"/>`;
    }).join('')
  ).join('');
  // rain
  s += rainSet(W, H, 801, { intensity: 1.05, color: P.fog, warm: P.gold, splashes: true });
  s += `<rect x="0" y="0" width="${W}" height="${H}" fill="url(#sbSky)" opacity="0.16"/>`;
  s += gradeLayer(p);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">${defs}${s}</svg>`;
}

/* ================================================================== */
/* PROLOGUE — storm-lashed Isla Nublar, brachiosaurs, the distant gate  */
/* ================================================================== */

export function buildPrologue(): string {
  const p = 'pr';
  const rr = rng(31);
  const defs =
    `<defs>` +
    `<linearGradient id="prSky" x1="0" y1="0" x2="0" y2="1">` +
    `<stop offset="0" stop-color="#030806"/><stop offset="0.22" stop-color="#07110d"/><stop offset="0.46" stop-color="#0f2624"/><stop offset="0.64" stop-color="#1c3f3e"/><stop offset="0.78" stop-color="#234b48"/><stop offset="0.86" stop-color="#16312f"/><stop offset="1" stop-color="#0a1917"/>` +
    `</linearGradient>` +
    `<radialGradient id="prCold" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#e7efe4" stop-opacity="0.8"/><stop offset="0.3" stop-color="#a9c2b9" stop-opacity="0.46"/><stop offset="0.64" stop-color="#6f9892" stop-opacity="0.22"/><stop offset="1" stop-color="#2f5f5c" stop-opacity="0"/></radialGradient>` +
    `<radialGradient id="prDawn" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#ffd166" stop-opacity="0.55"/><stop offset="0.42" stop-color="#ff8a3c" stop-opacity="0.3"/><stop offset="0.74" stop-color="#c8781e" stop-opacity="0.12"/><stop offset="1" stop-color="#c8781e" stop-opacity="0"/></radialGradient>` +
    `<radialGradient id="prWarm" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#ffd166" stop-opacity="0.9"/><stop offset="0.3" stop-color="#ff8a3c" stop-opacity="0.5"/><stop offset="0.68" stop-color="#c8781e" stop-opacity="0.2"/><stop offset="1" stop-color="#c8781e" stop-opacity="0"/></radialGradient>` +
    `<radialGradient id="prAlarm" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#ff6a4a" stop-opacity="0.9"/><stop offset="0.4" stop-color="#e24a32" stop-opacity="0.45"/><stop offset="1" stop-color="#e24a32" stop-opacity="0"/></radialGradient>` +
    `<linearGradient id="prSea" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#163a37"/><stop offset="0.25" stop-color="#0e2725"/><stop offset="0.7" stop-color="#071614"/><stop offset="1" stop-color="#040c0a"/></linearGradient>` +
    `<linearGradient id="prFog" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6f9892" stop-opacity="0"/><stop offset="0.5" stop-color="#8fb0a8" stop-opacity="0.42"/><stop offset="1" stop-color="#6f9892" stop-opacity="0"/></linearGradient>` +
    `<linearGradient id="prIsle" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0c211e"/><stop offset="0.6" stop-color="#07130f"/><stop offset="1" stop-color="#040c0a"/></linearGradient>` +
    `<linearGradient id="prBeam" x1="0" y1="0" x2="0.6" y2="1"><stop offset="0" stop-color="#ffd166" stop-opacity="0.5"/><stop offset="0.5" stop-color="#ffb347" stop-opacity="0.2"/><stop offset="1" stop-color="#ff8a3c" stop-opacity="0"/></linearGradient>` +
    `<filter id="prBlur" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="8"/></filter>` +
    `<filter id="prBlurSm" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="3"/></filter>` +
    BOLT_BLUR_DEF +
    CREATURE_DEFS +
    grainDefs({ grain: 'prg', fiber: 'prf' }, 41) +
    plateGrade(p, { left: 0.7, bottom: 0.78, vig: 0.7 }) +
    `</defs>`;

  let s = '';
  // sky + storm glow
  s += `<rect width="${W}" height="${H}" fill="url(#prSky)"/>`;
  s += `<ellipse cx="1060" cy="150" rx="520" ry="300" fill="url(#prCold)"/>`;
  s += `<ellipse cx="600" cy="200" rx="420" ry="250" fill="url(#prCold)" opacity="0.6"/>`;
  s += `<ellipse cx="1080" cy="575" rx="540" ry="220" fill="url(#prDawn)" opacity="0.85"/>`;
  // clouds
  s += `<path d="M0 0H1600V122C1540 100 1496 132 1436 142C1386 96 1300 82 1238 114C1186 72 1096 58 1026 94C972 60 902 62 846 100C786 66 700 62 640 98C580 70 500 80 450 118C390 88 310 92 260 128C190 96 90 100 30 132L0 126Z" fill="#040b09"/>` +
    `<path d="M560 300C608 254 672 250 720 218C758 188 814 178 866 194C896 154 956 136 1010 158C1052 118 1128 112 1180 144C1234 120 1306 138 1344 182C1394 194 1434 238 1450 292L1452 356L560 356Z" fill="#163a37"/>` +
    `<path d="M620 292C664 256 714 252 756 224C792 198 840 188 884 202C914 164 966 148 1018 168C1058 132 1126 126 1172 156C1226 132 1288 148 1326 190C1376 202 1410 240 1426 290" fill="none" stroke="#8fb3ac" stroke-width="8" opacity="0.35" filter="url(#prBlurSm)"/>` +
    `<path d="M700 262C732 238 766 226 804 222M854 202C888 176 930 164 972 168M1024 160C1062 142 1106 146 1136 166M1186 168C1226 150 1272 160 1306 190" fill="none" stroke="#e7efe4" stroke-width="3" opacity="0.65"/>` +
    `<path d="M1130 0H1600V290C1554 254 1508 260 1468 226C1424 188 1382 174 1340 134C1296 90 1240 58 1130 0Z" fill="#050d0b"/>` +
    `<path d="M0 100C96 76 190 86 266 130C314 96 392 92 448 120C500 82 578 74 636 102C700 136 664 192 580 212C500 232 420 218 336 238C230 262 120 254 0 274Z" fill="#050d0b"/>` +
    `<path d="M0 260C90 236 180 244 252 274C316 260 386 266 438 296C380 346 280 366 180 360C110 356 50 368 0 382Z" fill="#07110d" opacity="0.92"/>` +
    `<path d="M760 352C840 330 930 334 1000 354C1080 332 1180 336 1250 362C1150 390 900 390 760 352Z" fill="#0b1b18" opacity="0.9"/>`;

  // lightning
  s += `<g opacity="0.96">${lightningBolt(1048, 42, 456, -6, 33, 1.5, 5)}</g>`;
  s += `<g opacity="0.55">${lightningBolt(508, 110, 300, 7, 71, 0.8, 2)}</g>`;
  s += `<ellipse cx="1040" cy="160" rx="330" ry="190" fill="url(#prCold)" opacity="0.9"/>`;

  // ---- sea ----
  s += `<rect x="0" y="572" width="${W}" height="328" fill="url(#prSea)"/>`;
  s += `<path d="M0 574C180 566 360 570 540 576C760 584 940 578 1140 570C1320 564 1480 568 1600 574L1600 590C1440 582 1280 584 1100 590C880 598 680 600 460 594C300 590 140 590 0 596Z" fill="#234b48" opacity="0.6"/>`;
  // wave bands
  let waves = '';
  for (let i = 0; i < 26; i++) {
    const y = 600 + i * 11 + (i % 3) * 3;
    const x = -40 + rr() * 1500;
    const len = 70 + rr() * 220;
    waves += `M${n(x)} ${n(y)}q${n(len * 0.3)} ${n(-7 - rr() * 4)} ${n(len * 0.6)} 0t${n(len * 0.5)} 0`;
  }
  s += `<path d="${waves}" fill="none" stroke="#3f706c" stroke-width="2.2" opacity="0.5" stroke-linecap="round"/>`;
  // lightning & dawn reflections on the water
  let seaRefl = '';
  for (let i = 0; i < 15; i++) {
    const y = 604 + i * 13 + rr() * 5;
    const cx = 1020 + (rr() - 0.5) * 230 + i * 4;
    const w = 30 + i * 13 + rr() * 40;
    seaRefl += `M${n(cx - w)} ${n(y)}q${n(w)} ${n(-4)} ${n(w * 2)} 0q${n(-w)} ${n(4)} ${n(-w * 2)} 0Z`;
  }
  s += `<g fill="#d7e4da" opacity="0.28">${seaRefl}</g>`;
  let warmRefl = '';
  for (let i = 0; i < 16; i++) {
    const y = 606 + i * 11 + rr() * 4;
    const cx = 1240 + i * 12 + (rr() - 0.5) * 130;
    const w = 22 + i * 9 + rr() * 26;
    warmRefl += `M${n(cx - w)} ${n(y)}q${n(w)} ${n(-4)} ${n(w * 2)} 0q${n(-w)} ${n(4)} ${n(-w * 2)} 0Z`;
  }
  s += `<g fill="#ffb347" opacity="0.42">${warmRefl}</g>`;

  // ---- island silhouette ----
  s += `<path d="M300 610L300 590C380 578 430 556 480 540C540 518 580 480 628 462C672 446 712 472 756 480C802 490 838 468 886 450C934 432 982 452 1032 464C1090 478 1140 456 1200 448C1270 438 1332 460 1394 474C1456 488 1510 508 1560 530C1580 540 1594 552 1600 560L1600 640L300 640Z" fill="url(#prIsle)"/>`;
  s += `<path d="M480 540C540 518 580 480 628 462C672 446 712 472 756 480C802 490 838 468 886 450C934 432 982 452 1032 464C1090 478 1140 456 1200 448C1270 438 1332 460 1394 474C1456 488 1510 508 1560 530" fill="none" stroke="#3f706c" stroke-width="4" opacity="0.6"/>`;
  // island interior trees / mid ground
  s += canopyBand(520, 1600, 648, 40, 96, 51, '#081512', 24, 1);
  s += canopyBand(660, 1600, 672, 30, 70, 57, '#050f0c', 22, 1);
  // sea stacks at left
  s += `<path d="M150 620C156 588 176 572 200 568C224 566 244 580 252 598C258 610 264 618 270 624L150 624Z" fill="#081512"/>`;
  s += `<path d="M286 626C292 600 308 588 328 586C348 586 364 598 370 616L372 626Z" fill="#07110f"/>`;
  // fog across island base
  s += `<rect x="0" y="550" width="${W}" height="130" fill="url(#prFog)"/>`;
  s += mistBand(W, 622, 'prMist1', P.mist, 0.42, 0.2, 1.02);
  s += mistBand(W, 664, 'prMist2', P.fog, 0.24, 0.15, 0.98);

  // brachiosaurs on the ridge (wonder / scale) — lit from behind by the storm
  s += `<path d="M500 650C540 590 600 548 682 540C760 532 836 556 898 594L934 650Z" fill="#07130f"/>` +
    `<path d="M512 630C552 582 606 550 682 540C760 532 832 554 892 590" fill="none" stroke="#3f706c" stroke-width="4" opacity="0.7"/>`;
  s += glowCircle(690, 360, 330, 'prBrachioGlow', P.mist, 0.45);
  s += `<g transform="translate(420 154) scale(0.56)">` +
    brachioSvg({ body: '#07130f', mid: '#1c3f3e', cold: '#d7e4da', warm: '#ffd166', dark: '#040b09', eye: '#ffd166' }) +
    `</g>`;
  s += `<g transform="translate(1092 340) scale(0.27)" opacity="0.9">` +
    brachioSvg({ body: '#081713', mid: '#163634', cold: '#a9c2b9', warm: '#ffb347', dark: '#040b09', eye: '#ffd166' }) +
    `</g>`;
  // warm rim glow from the park on the big brachio's chest
  s += `<ellipse cx="700" cy="500" rx="240" ry="90" fill="url(#prWarm)" opacity="0.42"/>`;
  s += `<ellipse cx="690" cy="536" rx="300" ry="34" fill="#6f9892" opacity="0.34" filter="url(#prBlur)"/>`;

  // ---- park compound on the right headland ----
  // tree line behind the gate
  s += canopyBand(960, 1600, 596, 34, 92, 67, '#050f0c', 16, 1);
  // long fence line with lamps running along the ridge from the gate to the left
  let fence = '';
  for (let x = 760; x < 1420; x += 52) {
    const t = (x - 760) / 660;
    const y = 572 - t * 32 + Math.sin(x * 0.12) * 4;
    fence += `M${x} ${n(y)}v${n(26 + t * 6)}`;
    if (Math.round((x - 760) / 52) % 4 === 0) {
      fence += `M${x - 8} ${n(y)}h16`;
    }
  }
  s += `<path d="${fence}" stroke="#0a1916" stroke-width="5" opacity="0.95"/>`;
  s += `<path d="${fence}" stroke="#3f706c" stroke-width="1.6" opacity="0.55" transform="translate(-1 0)"/>`;
  for (let i = 0; i < 7; i++) {
    const x = 800 + i * 84;
    const y = 562 - ((x - 760) / 660) * 32;
    s += `<circle cx="${x}" cy="${y}" r="4" fill="#ffd166"/><circle cx="${x}" cy="${y}" r="17" fill="url(#prWarm)" opacity="0.9"/>`;
  }

  // visitor center silhouette with warm windows
  s += `<g>` +
    `<path d="M980 588L984 552L1012 540L1068 532L1126 540L1160 552L1166 588Z" fill="#0a1a16" stroke="#07110d" stroke-width="4"/>` +
    `<path d="M1012 540L1068 528L1126 540" fill="none" stroke="#3f706c" stroke-width="3" opacity="0.7"/>` +
    `<g fill="#ffd166"><rect x="1002" y="558" width="14" height="12" rx="1.5"/><rect x="1024" y="558" width="14" height="12" rx="1.5"/><rect x="1052" y="556" width="16" height="14" rx="1.5"/><rect x="1092" y="558" width="14" height="12" rx="1.5"/><rect x="1116" y="558" width="14" height="12" rx="1.5"/><rect x="1140" y="560" width="10" height="10" rx="1.5"/></g>` +
    `<g fill="#ffd166" opacity="0.35"><rect x="1002" y="558" width="14" height="12"/><rect x="1024" y="558" width="14" height="12"/><rect x="1052" y="556" width="16" height="14"/><rect x="1092" y="558" width="14" height="12"/><rect x="1116" y="558" width="14" height="12"/></g>` +
    `</g>`;
  // original perimeter gate silhouette with NUBLAR sign and lamps
  s += `<g>` +
    `<path d="M1204 590L1208 520L1200 506L1214 486L1240 486L1252 504L1246 520L1250 590Z" fill="#0c1a17" stroke="#07110d" stroke-width="4"/>` +
    `<path d="M1328 590L1324 512L1332 498L1318 476L1292 474L1278 494L1286 510L1282 590Z" fill="#0c1a17" stroke="#07110d" stroke-width="4"/>` +
    `<path d="M1206 518L1326 500L1326 522L1206 540Z" fill="#0a1815" stroke="#07110d" stroke-width="4"/>` +
    `<path d="M1218 524L1312 510L1314 534L1220 548Z" fill="#0b1916" stroke="#f2b33d" stroke-width="3"/>` +
    `<text x="1266" y="536" text-anchor="middle" ${fontAttr(F.enDisplay)} font-size="15" font-weight="900" letter-spacing="2.4" fill="#ffd166">NUBLAR</text>` +
    `<rect x="1212" y="548" width="108" height="42" fill="#07110d"/>` +
    `<path d="M1218 550V590M1234 550V590M1250 550V590M1266 550V590M1282 550V590M1298 550V590M1314 550V590" stroke="#0a1916" stroke-width="5"/>` +
    `<path d="M1220 560H1312M1220 576H1312" stroke="#0a1916" stroke-width="4"/>` +
    `<path d="M1212 590C1260 562 1300 562 1330 590Z" fill="#ffb347" opacity="0.35"/>` +
    `<circle cx="1220" cy="512" r="7" fill="#ffd166"/><circle cx="1220" cy="512" r="30" fill="url(#prWarm)"/>` +
    `<circle cx="1318" cy="498" r="7" fill="#ffd166"/><circle cx="1318" cy="498" r="30" fill="url(#prWarm)"/>` +
    `<circle cx="1318" cy="470" r="5" fill="#ff6a4a"/><circle cx="1318" cy="470" r="28" fill="url(#prAlarm)"/>` +
    `</g>`;
  // radio mast with red beacon
  s += `<g>` +
    `<path d="M1276 566L1292 396L1298 366L1304 396L1320 566" fill="none" stroke="#0a1916" stroke-width="6"/>` +
    `<path d="M1282 500H1316M1286 464H1312M1290 430H1308M1292 406H1306" stroke="#0a1916" stroke-width="3.6"/>` +
    `<path d="M1298 366V344" stroke="#0a1916" stroke-width="3"/>` +
    `<circle cx="1298" cy="340" r="6" fill="#ff6a4a"/><circle cx="1298" cy="340" r="34" fill="url(#prAlarm)"/>` +
    `<circle cx="1298" cy="340" r="34" fill="url(#prAlarm)"/>` +
    `<path d="M1298 340L1270 310M1298 340L1328 306M1298 340L1298 296" stroke="#e24a32" stroke-width="2.4" opacity="0.35" filter="url(#prBlurSm)"/>` +
    `</g>`;
  // dock + ferry at far right
  s += `<g>` +
    `<path d="M1372 640L1600 628L1600 660L1368 672Z" fill="#081512" stroke="#07110d" stroke-width="4"/>` +
    `<path d="M1380 660V704M1410 658V700M1444 656V696M1478 654V692" stroke="#07110d" stroke-width="6"/>` +
    `<path d="M1436 640L1438 606L1458 596L1504 594L1526 610L1530 638Z" fill="#0a1a16" stroke="#07110d" stroke-width="4"/>` +
    `<path d="M1454 606L1476 588L1500 606" fill="none" stroke="#3f706c" stroke-width="3" opacity="0.8"/>` +
    `<g fill="#ffd166"><rect x="1448" y="614" width="12" height="10" rx="1.5"/><rect x="1470" y="612" width="14" height="12" rx="1.5"/><rect x="1496" y="614" width="12" height="10" rx="1.5"/></g>` +
    `<path d="M1440 602L1434 580M1502 594L1516 572" stroke="#0a1916" stroke-width="3"/>` +
    `<circle cx="1434" cy="578" r="4" fill="#ffd166"/><circle cx="1434" cy="578" r="16" fill="url(#prWarm)"/>` +
    `<circle cx="1516" cy="570" r="4" fill="#ff6a4a"/><circle cx="1516" cy="570" r="18" fill="url(#prAlarm)"/>` +
    `</g>`;
  // smoke from the ferry stack
  s += `<path d="M1458 594C1448 570 1466 556 1458 534C1452 518 1464 506 1460 490" fill="none" stroke="#9aa7a3" stroke-width="9" stroke-linecap="round" opacity="0.22" filter="url(#prBlurSm)"/>`;
  // dock floodlight beams
  s += `<g opacity="0.75"><path d="M1392 620L1406 630L1280 790L1150 760Z" fill="url(#prBeam)" filter="url(#prBlur)"/></g>`;
  s += glowCircle(1380, 634, 150, 'prDockGlow', P.gold, 0.85);
  s += glowCircle(1276, 560, 130, 'prGateGlow', P.gold, 0.8);

  // ---- foreground boat heading for the dock ----
  s += `<g transform="translate(1040 700)">` +
    // wake
    `<path d="M-90 66C-20 46 60 50 150 68C230 84 300 84 360 72C300 104 200 110 100 98C20 88 -40 88 -90 96Z" fill="#0e2725" opacity="0.9"/>` +
    `<path d="M-96 76C-10 62 80 68 164 84C236 98 300 98 356 88" fill="none" stroke="#a9c2b9" stroke-width="3" opacity="0.45"/>` +
    `<path d="M-30 84C20 76 80 82 130 94M40 98C90 94 140 98 186 108" fill="none" stroke="#6f9892" stroke-width="2.2" opacity="0.5"/>` +
    // hull
    `<path d="M-66 38L84 24L130 44L116 74L-52 82L-80 62Z" fill="#07130f" stroke="#030806" stroke-width="5" stroke-linejoin="round"/>` +
    `<path d="M-66 38L84 24L130 44" fill="none" stroke="#3f706c" stroke-width="3.4" opacity="0.8"/>` +
    `<path d="M-48 48L96 36L112 52L-42 64Z" fill="#0f2623"/>` +
    // cabin
    `<path d="M-28 34L-24 2L46 -6L64 10L66 30Z" fill="#0a1a16" stroke="#030806" stroke-width="5" stroke-linejoin="round"/>` +
    `<path d="M-24 2L46 -6L64 10" fill="none" stroke="#3f706c" stroke-width="3" opacity="0.8"/>` +
    `<g fill="#ffd166"><rect x="-16" y="8" width="16" height="12" rx="2"/><rect x="8" y="6" width="18" height="14" rx="2"/><rect x="36" y="8" width="14" height="12" rx="2"/></g>` +
    `<g fill="#ffd166" opacity="0.35"><rect x="-16" y="8" width="16" height="12"/><rect x="8" y="6" width="18" height="14"/></g>` +
    // mast & lantern
    `<path d="M28 -6V-56M10 -40H48" stroke="#07110d" stroke-width="5" stroke-linecap="round"/>` +
    `<circle cx="28" cy="-60" r="6" fill="#ffd166"/><circle cx="28" cy="-60" r="34" fill="url(#prWarm)"/>` +
    // person silhouette at the bow (tiny, hooded)
    `<path d="M62 22C62 10 68 2 78 0C88 -2 94 6 94 16L100 26L92 34L70 36Z" fill="#050f0c"/>` +
    `<path d="M90 28L112 22" stroke="#07110d" stroke-width="5" stroke-linecap="round"/>` +
    `</g>`;
  s += glowCircle(1068, 640, 120, 'prBoatGlow', P.gold, 0.8);

  // mist over the sea + rain
  s += `<ellipse cx="620" cy="690" rx="520" ry="60" fill="#6f9892" opacity="0.22" filter="url(#prBlur)"/>`;
  s += `<ellipse cx="1280" cy="720" rx="360" ry="46" fill="#a9c2b9" opacity="0.18" filter="url(#prBlur)"/>`;

  // foreground rocks and foliage, bottom left / right
  s += `<path d="M0 900V800C60 772 140 770 210 790C280 810 330 850 360 900Z" fill="#040c0a"/>`;
  s += `<path d="M0 806C60 780 130 778 190 794" fill="none" stroke="#2f5f5c" stroke-width="4" opacity="0.6"/>`;
  s += `<path d="M1600 900V790C1540 770 1470 774 1420 798C1380 818 1350 858 1330 900Z" fill="#040c0a"/>`;
  s += `<g fill="#040c0a">` +
    `<path d="${frondD(360, 160, 0.52, 9, 601, 0.4)}" transform="translate(-10 892) rotate(-52)"/>` +
    `<path d="${frondD(300, 136, 0.5, 9, 602, 0.36)}" transform="translate(-4 900) rotate(-26)"/>` +
    `<path d="${frondD(320, 140, 0.5, 9, 603, 0.4)}" transform="translate(1610 896) rotate(-126)"/>` +
    `<path d="${frondD(280, 126, 0.46, 8, 604, 0.36)}" transform="translate(1612 900) rotate(-152)"/>` +
    `</g>`;
  s += `<path d="${grassD(0, 380, 902, 110, 36, 13, 0.2)}" fill="#030a08"/>`;
  s += `<path d="${grassD(1340, 1600, 902, 90, 22, 17, 0.1)}" fill="#030a08"/>`;

  // weather
  s += rainSet(W, H, 901, { intensity: 1.35, color: P.fog, warm: P.gold, splashes: true });
  s += rainLayer({ w: W, h: H, count: 52, seed: 911, x0: 760, x1: 1600, y0: 260, y1: 880, lenMin: 50, lenMax: 130, angle: 17, color: P.gold, width: 1.8, opacity: 0.3 });
  s += rainLayer({ w: W, h: H, count: 36, seed: 913, x0: 0, x1: 760, y0: 60, y1: 840, lenMin: 44, lenMax: 116, angle: 15, color: '#e7efe4', width: 1.5, opacity: 0.24 });
  // sea spray glints
  s += `<g fill="#e7efe4" opacity="0.55">` +
    Array.from({ length: 26 }, () => {
      const x = 60 + rr() * 1200;
      const y = 660 + rr() * 190;
      return `<circle cx="${n(x)}" cy="${n(y)}" r="${n(1 + rr() * 2)}"/>`;
    }).join('') +
    `</g>`;

  s += gradeLayer(p);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">${defs}${s}</svg>`;
}

/* ================================================================== */
/* CHAPTER 1 — BEYOND THE FENCE                                        */
/* ================================================================== */

export function buildCh1(): string {
  const p = 'c1';
  const rr = rng(51);
  const defs =
    `<defs>` +
    `<linearGradient id="c1Sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#030806"/><stop offset="0.3" stop-color="#07110d"/><stop offset="0.58" stop-color="#0f2624"/><stop offset="0.8" stop-color="#1c3f3e"/><stop offset="1" stop-color="#0a1917"/></linearGradient>` +
    `<radialGradient id="c1Cold" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#e7efe4" stop-opacity="0.8"/><stop offset="0.32" stop-color="#a9c2b9" stop-opacity="0.42"/><stop offset="0.66" stop-color="#6f9892" stop-opacity="0.2"/><stop offset="1" stop-color="#2f5f5c" stop-opacity="0"/></radialGradient>` +
    `<radialGradient id="c1Warm" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#ffd166" stop-opacity="0.85"/><stop offset="0.34" stop-color="#ff8a3c" stop-opacity="0.42"/><stop offset="0.7" stop-color="#c8781e" stop-opacity="0.16"/><stop offset="1" stop-color="#c8781e" stop-opacity="0"/></radialGradient>` +
    `<radialGradient id="c1Alarm" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#ff6a4a" stop-opacity="0.9"/><stop offset="0.4" stop-color="#e24a32" stop-opacity="0.42"/><stop offset="1" stop-color="#e24a32" stop-opacity="0"/></radialGradient>` +
    `<linearGradient id="c1Beam" x1="0" y1="0" x2="0.8" y2="0.6"><stop offset="0" stop-color="#ffe7a8" stop-opacity="0.68"/><stop offset="0.4" stop-color="#ffb347" stop-opacity="0.32"/><stop offset="1" stop-color="#ff8a3c" stop-opacity="0"/></linearGradient>` +
    `<linearGradient id="c1Ground" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#14302c"/><stop offset="0.45" stop-color="#0b1c19"/><stop offset="1" stop-color="#040c0a"/></linearGradient>` +
    `<linearGradient id="c1Fog" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6f9892" stop-opacity="0"/><stop offset="0.5" stop-color="#8fb0a8" stop-opacity="0.36"/><stop offset="1" stop-color="#6f9892" stop-opacity="0"/></linearGradient>` +
    `<linearGradient id="c1Mud" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1d3c38"/><stop offset="0.6" stop-color="#0e221f"/><stop offset="1" stop-color="#050e0c"/></linearGradient>` +
    `<pattern id="c1Danger" width="22" height="22" patternUnits="userSpaceOnUse" patternTransform="rotate(-36)"><rect width="22" height="22" fill="#f2b33d"/><rect width="11" height="22" fill="#07110d"/></pattern>` +
    `<filter id="c1Blur" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="9"/></filter>` +
    `<filter id="c1BlurSm" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="3.5"/></filter>` +
    BOLT_BLUR_DEF +
    CREATURE_DEFS +
    grainDefs({ grain: 'c1g', fiber: 'c1f' }, 55) +
    plateGrade(p, { left: 0.66, bottom: 0.82, vig: 0.7 }) +
    `</defs>`;

  let s = '';
  // sky & lightning
  s += `<rect width="${W}" height="${H}" fill="url(#c1Sky)"/>`;
  s += `<ellipse cx="600" cy="140" rx="480" ry="280" fill="url(#c1Cold)"/>`;
  s += `<ellipse cx="360" cy="360" rx="420" ry="240" fill="url(#c1Cold)" opacity="0.6"/>`;
  s += `<path d="M0 0H1600V150C1540 126 1480 154 1420 164C1360 116 1280 108 1210 144C1130 100 1040 102 970 146C900 106 810 108 740 152C670 116 590 122 530 162C450 124 360 132 300 172C230 138 130 144 60 182L0 172Z" fill="#040b09"/>`;
  s += `<path d="M0 160C96 138 186 148 260 188C326 156 410 160 470 198C540 166 624 168 686 204C760 244 720 310 620 332C520 354 420 340 320 360C210 382 100 376 0 396Z" fill="#050d0b"/>`;
  s += `<path d="M520 372C600 340 700 344 780 378C870 348 980 356 1060 392C1160 366 1280 376 1370 410C1450 390 1530 396 1600 420L1600 500L520 500Z" fill="#081613" opacity="0.9"/>`;
  s += `<g opacity="0.96">${lightningBolt(556, 26, 420, -7, 73, 1.4, 4)}</g>`;
  s += `<ellipse cx="560" cy="130" rx="300" ry="180" fill="url(#c1Cold)" opacity="0.9"/>`;

  // far jungle wall
  s += canopyBand(-40, 1620, 610, 120, 260, 61, '#07120f', 22, 1);
  s += `<path d="M0 600C180 560 330 550 480 570C640 590 800 574 960 552C1140 528 1320 540 1600 580L1600 700L0 700Z" fill="#081512"/>`;
  // tall trunks & palms in the back
  s += palmTrunk(90, 690, 430, 36, 16, '#06100d', '#0e241f');
  for (let i = 0; i < 7; i++) {
    const a = -164 + i * 24 + (rr() - 0.5) * 8;
    const l = 180 + rr() * 76;
    s += `<path d="${frondD(l, l * 0.46, 0.46, 8, 111 + i, 0.34)}" transform="translate(${n(132)} ${n(262)}) rotate(${n(a)})" fill="${i % 2 ? '#0a1b17' : '#07130f'}"/>`;
  }
  s += palmTrunk(1510, 720, 440, -34, 17, '#06100d', '#0e241f');
  for (let i = 0; i < 7; i++) {
    const a = -150 + i * 25 + (rr() - 0.5) * 8;
    const l = 180 + rr() * 80;
    s += `<path d="${frondD(l, l * 0.46, 0.46, 8, 131 + i, 0.34)}" transform="translate(${n(1476)} ${n(282)}) rotate(${n(a)})" fill="${i % 2 ? '#0a1b17' : '#07130f'}"/>`;
  }
  s += palmTrunk(1190, 670, 300, 22, 12, '#07120f', '#102720');
  for (let i = 0; i < 6; i++) {
    const a = -160 + i * 26;
    const l = 140 + rr() * 56;
    s += `<path d="${frondD(l, l * 0.46, 0.48, 7, 151 + i, 0.32)}" transform="translate(${n(1214)} ${n(374)}) rotate(${n(a)})" fill="#081512"/>`;
  }
  s += `<rect x="0" y="470" width="${W}" height="170" fill="url(#c1Fog)"/>`;
  s += mistBand(W, 590, 'c1Mist1', P.mist, 0.42, 0.05, 1.02);

  // ---- watchtower / floodlight mast on the left ----
  s += `<g>` +
    `<path d="M170 742L186 420L210 420L226 742Z" fill="#081411" stroke="#030806" stroke-width="5"/>` +
    `<path d="M198 500L180 420M198 500L218 420M198 600L168 520M198 600L230 520M198 690L158 604M198 690L240 604" stroke="#0c1c18" stroke-width="6"/>` +
    `<path d="M158 420L240 414L246 438L154 444Z" fill="#0b1916" stroke="#030806" stroke-width="5"/>` +
    `<path d="M146 440L160 430L196 448L192 468L154 462Z" fill="#0e211d" stroke="#030806" stroke-width="4"/>` +
    `<circle cx="172" cy="458" r="13" fill="#ffd166" stroke="#07110d" stroke-width="4"/>` +
    `<circle cx="172" cy="458" r="8" fill="#fff9e9"/>` +
    `<circle cx="172" cy="458" r="76" fill="url(#c1Warm)"/>` +
    `<path d="M198 420V384" stroke="#07110d" stroke-width="5"/><circle cx="198" cy="378" r="7" fill="#ff6a4a"/><circle cx="198" cy="378" r="44" fill="url(#c1Alarm)"/>` +
    `</g>`;
  // floodlight beam sweeping across toward the T-Rex
  s += `<g opacity="0.9"><path d="M188 462L214 458L1010 780L660 900L340 850Z" fill="url(#c1Beam)" filter="url(#c1Blur)"/></g>`;
  s += `<path d="M188 462L1010 780L660 900L340 850Z" fill="url(#c1Beam)" opacity="0.35"/>`;
  s += glowCircle(950, 760, 320, 'c1Pool', P.amber, 0.55);

  // ---- perimeter fence (diagonal, torn open) ----
  // posts from left to right
  const postX = [250, 420, 600, 780, 980, 1210, 1430];
  let fence = '';
  for (let i = 0; i < postX.length; i++) {
    const x = postX[i];
    const topY = 588 - i * 22;
    const botY = 742 - i * 8;
    fence += `<path d="M${x - 12} ${botY}L${x - 9} ${topY}L${x} ${topY - 16}L${x + 9} ${topY}L${x + 12} ${botY}Z" fill="#0c1a17" stroke="#030806" stroke-width="5"/>`;
    fence += `<path d="M${x - 6} ${topY + 12}L${x - 6} ${botY - 12}" stroke="#4f7f7a" stroke-width="2.6" opacity="0.75"/>`;
    fence += `<path d="M${x - 12} ${topY + 36}H${x + 12}M${x - 12} ${topY + 92}H${x + 12}" stroke="#0a1512" stroke-width="9"/>`;
    fence += `<path d="M${x - 12} ${topY + 34}H${x + 12}" stroke="#f2b33d" stroke-width="2.6" opacity="0.55"/>`;
  }
  s += fence;
  // chain-link panels (left of breach and far right)
  s += `<g opacity="0.8">` +
    chainPanel(250, 600, 420, 578, 8, 8, '#3f706c', 1.8, 0.8) +
    chainPanel(420, 578, 600, 556, 8, 8, '#3f706c', 1.8, 0.8) +
    chainPanel(600, 556, 780, 534, 8, 8, '#3f706c', 1.8, 0.8) +
    chainPanel(1210, 500, 1430, 480, 7, 8, '#3f706c', 1.8, 0.8) +
    `</g>`;
  // horizontal cables
  s += `<path d="M250 610L780 548M250 650L780 590M250 694L780 636" fill="none" stroke="#0a1512" stroke-width="7"/>`;
  s += `<path d="M250 608L780 546" fill="none" stroke="#f2b33d" stroke-width="2.4" opacity="0.5"/>`;
  s += `<path d="M980 520L1430 484M980 562L1430 530M980 610L1430 578" fill="none" stroke="#0a1512" stroke-width="7"/>`;
  // razor wire coils on top
  let wire = '';
  for (let x = 250; x < 780; x += 13) {
    const t = (x - 250) / 530;
    const y = 584 - t * 48 + Math.sin(x * 0.28) * 7;
    wire += `M${n(x)} ${n(y)}c-8 -9 8 -17 0 -26c-8 -9 8 -17 0 -26`;
  }
  for (let x = 980; x < 1430; x += 13) {
    const t = (x - 980) / 450;
    const y = 528 - t * 38 + Math.sin(x * 0.28) * 7;
    wire += `M${n(x)} ${n(y)}c-8 -9 8 -17 0 -26c-8 -9 8 -17 0 -26`;
  }
  s += `<path d="${wire}" fill="none" stroke="#a9c2b9" stroke-width="2" opacity="0.42"/>`;

  // torn fence section at the breach (bent bars, flying debris, sparks)
  s += `<g>` +
    `<path d="M840 552C880 520 930 540 950 590C962 628 940 672 900 700" fill="none" stroke="#0c1a17" stroke-width="11" stroke-linecap="round"/>` +
    `<path d="M840 552C880 520 930 540 950 590C962 628 940 672 900 700" fill="none" stroke="#f2b33d" stroke-width="2.8" stroke-linecap="round" opacity="0.6"/>` +
    `<path d="M900 524C944 540 970 584 962 640" fill="none" stroke="#0c1a17" stroke-width="10" stroke-linecap="round"/>` +
    `<path d="M1060 516C1032 552 1038 604 1084 642" fill="none" stroke="#0c1a17" stroke-width="10" stroke-linecap="round"/>` +
    `<path d="M1110 508C1146 544 1152 596 1122 648" fill="none" stroke="#0c1a17" stroke-width="10" stroke-linecap="round"/>` +
    `<g fill="none" stroke="#a9c2b9" stroke-width="2.6" opacity="0.65" stroke-linecap="round">` +
    chainPanel(864, 548, 980, 528, 6, 5, '#3f706c', 2.2, 0.8) +
    `</g>` +
    // sparks at torn cables
    `<g><circle cx="892" cy="676" r="84" fill="url(#c1Warm)" opacity="0.9"/>` +
    `<circle cx="892" cy="676" r="8" fill="#fff9e9"/><circle cx="1060" cy="670" r="70" fill="url(#c1Warm)" opacity="0.85"/><circle cx="1060" cy="670" r="7" fill="#fff9e9"/>` +
    `<path d="M892 676L862 642L878 628L850 600L868 584" fill="none" stroke="#fff9e9" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/>` +
    `<path d="M892 676L924 646L910 632L938 604" fill="none" stroke="#ffd166" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>` +
    `<path d="M1060 670L1086 636L1070 622L1098 592" fill="none" stroke="#fff9e9" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>` +
    `<g fill="#ffd166"><circle cx="846" cy="590" r="3.4"/><circle cx="936" cy="594" r="3"/><circle cx="1104" cy="580" r="3.4"/><circle cx="872" cy="628" r="2.6"/><circle cx="1018" cy="620" r="2.8"/><circle cx="1140" cy="612" r="2.6"/></g></g>` +
    `</g>`;
  // warning sign on the left fence
  s += `<g transform="rotate(-5 322 628)">` +
    `<rect x="284" y="592" width="96" height="74" rx="5" fill="#0b1916" stroke="#f2b33d" stroke-width="5"/>` +
    `<rect x="292" y="600" width="80" height="22" fill="url(#c1Danger)" stroke="#07110d" stroke-width="3"/>` +
    `<path d="M332 628L320 650H344Z" fill="#ffd166" stroke="#07110d" stroke-width="3"/><path d="M332 635V643" stroke="#07110d" stroke-width="3.4"/><circle cx="332" cy="646" r="1.6" fill="#07110d"/>` +
    `<text x="332" y="660" text-anchor="middle" ${fontAttr(F.enDisplay)} font-size="9" font-weight="700" letter-spacing="1.4" fill="#f4e9cf">DANGER</text>` +
    `<path d="M300 672H364" stroke="#f2b33d" stroke-width="2" opacity="0.6"/>` +
    `</g>`;
  // red alarm beacon on a post
  s += `<g><circle cx="610" cy="524" r="9" fill="#ff6a4a"/><circle cx="610" cy="524" r="70" fill="url(#c1Alarm)"/><path d="M594 532H626L630 556H590Z" fill="#0b1916" stroke="#030806" stroke-width="4"/></g>`;

  // ---- T-Rex crashing through the breach ----
  s += `<g transform="translate(716 118) scale(0.84)">` +
    trexBodySvg({ body: '#08120f', mid: '#1c3f3e', dark: '#030806', cold: '#a9c2b9', warm: '#ffb347' }) +
    `</g>`;
  // dust / debris kicked up around the T-Rex's feet & fence
  s += `<g fill="#8fb0a8" opacity="0.35">` +
    Array.from({ length: 22 }, () => {
      const x = 760 + rr() * 620;
      const y = 560 + rr() * 180;
      return `<circle cx="${n(x)}" cy="${n(y)}" r="${n(2 + rr() * 5)}"/>`;
    }).join('') +
    `</g>`;
  // splash / mud spray near the feet
  s += `<g fill="none" stroke="#a9c2b9" stroke-width="4" stroke-linecap="round" opacity="0.55">` +
    `<path d="M840 748C820 722 800 710 776 706M870 756C862 726 848 708 828 696M1310 720C1332 700 1358 692 1388 692M1340 736C1360 712 1388 700 1420 702"/>` +
    `</g>`;
  s += `<g fill="#3f706c" opacity="0.65"><ellipse cx="890" cy="772" rx="130" ry="18"/><ellipse cx="1340" cy="742" rx="110" ry="16"/><ellipse cx="1100" cy="792" rx="160" ry="20"/></g>`;

  // ---- ground ----
  s += `<path d="M0 720C130 690 280 686 430 700C580 714 720 728 860 726C1020 724 1160 712 1300 710C1400 708 1500 720 1600 730L1600 900L0 900Z" fill="url(#c1Ground)"/>`;
  s += `<path d="M160 900C360 836 560 788 760 758C940 730 1160 722 1400 736C1480 740 1550 754 1600 772L1600 900Z" fill="url(#c1Mud)" opacity="0.95"/>`;
  // wet sheen & reflections
  let refl = '';
  for (let i = 0; i < 26; i++) {
    const y = 762 + rr() * 128;
    const cx = 880 + (y - 762) * 0.8 + (rr() - 0.5) * 300;
    const w = 28 + rr() * 84;
    refl += `M${n(cx - w)} ${n(y)}q${n(w)} ${n(-6 - rr() * 4)} ${n(w * 2)} 0q${n(-w)} ${n(5 + rr() * 3)} ${n(-w * 2)} 0Z`;
  }
  s += `<g fill="#ffb347" opacity="0.4">${refl}</g>`;
  let reflRed = '';
  for (let i = 0; i < 8; i++) {
    const y = 768 + i * 13 + rr() * 5;
    const cx = 620 + i * 10 + (rr() - 0.5) * 30;
    const w = 20 + i * 8;
    reflRed += `M${n(cx - w)} ${n(y)}q${n(w)} ${n(-4)} ${n(w * 2)} 0q${n(-w)} ${n(4)} ${n(-w * 2)} 0Z`;
  }
  s += `<g fill="#e24a32" opacity="0.42">${reflRed}</g>`;
  // cold puddles on the left
  s += `<g fill="#2f5f5c" opacity="0.6"><ellipse cx="380" cy="802" rx="150" ry="16"/><ellipse cx="180" cy="856" rx="160" ry="18"/><ellipse cx="700" cy="852" rx="140" ry="15"/></g>`;
  s += `<g fill="#a9c2b9" opacity="0.34"><ellipse cx="374" cy="797" rx="90" ry="6"/><ellipse cx="174" cy="850" rx="100" ry="7"/><ellipse cx="694" cy="847" rx="86" ry="6"/></g>`;
  // puddle splash rings
  s += `<g fill="none" stroke="#d7e4da" stroke-width="2.6" opacity="0.5"><ellipse cx="1140" cy="840" rx="72" ry="12"/><ellipse cx="1140" cy="840" rx="42" ry="7"/><ellipse cx="500" cy="866" rx="56" ry="9"/></g>`;
  // mud clods & stones
  s += `<g fill="#0a1815"><ellipse cx="940" cy="786" rx="40" ry="10"/><ellipse cx="1200" cy="776" rx="48" ry="10"/><ellipse cx="760" cy="820" rx="34" ry="8"/><ellipse cx="620" cy="780" rx="26" ry="7"/><ellipse cx="1060" cy="860" rx="54" ry="11"/></g>`;
  // grass & ferns at edges
  s += `<path d="${grassD(0, 600, 902, 140, 46, 19, 0.2)}" fill="#06110e"/>`;
  s += `<path d="${grassD(1220, 1600, 900, 100, 28, 23, 0.1)}" fill="#07130f"/>`;
  s += `<g fill="#07130f">` + fernClump(60, 900, 170, 31, '#07130f', 6) + fernClump(1560, 900, 160, 33, '#07130f', 6) + `</g>`;
  // dropped flashlight on the mud, glowing amber
  s += `<g transform="translate(486 812) rotate(-16)"><rect x="-26" y="-7" width="52" height="14" rx="5" fill="#0c1a17" stroke="#030806" stroke-width="4"/><rect x="18" y="-9" width="14" height="18" rx="4" fill="#ffd166" stroke="#030806" stroke-width="3.5"/><circle cx="34" cy="0" r="40" fill="url(#c1Warm)" opacity="0.9"/><path d="M36 0L132 -18L132 18Z" fill="#ffd166" opacity="0.22" filter="url(#c1BlurSm)"/></g>`;

  // ---- foreground framing foliage ----
  s += `<g fill="#030a08">` +
    `<path d="${frondD(420, 190, 0.55, 10, 701, 0.36)}" transform="translate(1616 902) rotate(-128)"/>` +
    `<path d="${frondD(370, 168, 0.5, 10, 702, 0.4)}" transform="translate(1632 878) rotate(-96)"/>` +
    `<path d="${frondD(340, 150, 0.46, 9, 703, 0.36)}" transform="translate(1640 900) rotate(-156)"/>` +
    `<path d="${leafD(300, 136, 0.36, 711)}" transform="translate(1620 714) rotate(-134)"/>` +
    `<path d="${frondD(400, 180, 0.55, 10, 704, 0.36)}" transform="translate(-14 900) rotate(-52)"/>` +
    `<path d="${leafD(290, 130, 0.36, 712)}" transform="translate(-4 760) rotate(-30)"/>` +
    `</g>`;
  s += `<g fill="none" stroke-linecap="round"><path d="M1580 846C1500 808 1424 796 1360 806" stroke="#f2b33d" stroke-width="2.8" opacity="0.5"/><path d="M1592 744C1530 716 1474 714 1424 728" stroke="#f2b33d" stroke-width="2.4" opacity="0.35"/><path d="M1588 884C1534 848 1478 832 1424 834" stroke="#a9c2b9" stroke-width="2.4" opacity="0.35"/></g>`;
  s += `<path d="${grassD(0, 240, 900, 96, 20, 27, 0.2)}" fill="#030a08"/>`;

  // rain & splashes
  s += rainSet(W, H, 921, { intensity: 1.35, color: P.fog, warm: P.gold, splashes: true });
  s += rainLayer({ w: W, h: H, count: 56, seed: 931, x0: 520, x1: 1600, y0: 200, y1: 880, lenMin: 52, lenMax: 132, angle: 17, color: P.gold, width: 1.8, opacity: 0.32 });
  s += `<g fill="none" stroke="${P.gold}" stroke-width="1.8" stroke-linecap="round" opacity="0.42">` +
    Array.from({ length: 20 }, () => {
      const x = 720 + rr() * 760;
      const y = 770 + rr() * 110;
      const w = 6 + rr() * 14;
      return `<path d="M${n(x - w)} ${n(y)}q${n(w)} ${n(-4 - rr() * 3)} ${n(w * 2)} 0"/>`;
    }).join('') +
    `</g>`;
  // floating sparks / fireflies
  s += `<g fill="#ffd166">` +
    Array.from({ length: 16 }, (_, i) => {
      const x = 760 + rr() * 700;
      const y = 420 + rr() * 280;
      return `<circle cx="${n(x)}" cy="${n(y)}" r="${n(1.2 + rr() * 2.2)}" opacity="${n(0.35 + rr() * 0.45)}"/>`;
    }).join('') +
    `</g>`;

  s += gradeLayer(p);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">${defs}${s}</svg>`;
}

/* ================================================================== */
/* CHAPTER 2 — HUNTERS IN THE KITCHEN                                  */
/* ================================================================== */

export function buildCh2(): string {
  const p = 'c2';
  const rr = rng(61);
  const defs =
    `<defs>` +
    `<radialGradient id="c2Red" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#ff6a4a" stop-opacity="0.95"/><stop offset="0.3" stop-color="#e24a32" stop-opacity="0.55"/><stop offset="0.68" stop-color="#a52f24" stop-opacity="0.22"/><stop offset="1" stop-color="#a52f24" stop-opacity="0"/></radialGradient>` +
    `<radialGradient id="c2Warm" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#ffd166" stop-opacity="0.9"/><stop offset="0.36" stop-color="#ff8a3c" stop-opacity="0.5"/><stop offset="0.72" stop-color="#c8781e" stop-opacity="0.2"/><stop offset="1" stop-color="#c8781e" stop-opacity="0"/></radialGradient>` +
    `<radialGradient id="c2Cold" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#d7e4da" stop-opacity="0.75"/><stop offset="0.4" stop-color="#8fb0a8" stop-opacity="0.4"/><stop offset="1" stop-color="#2f5f5c" stop-opacity="0"/></radialGradient>` +
    `<linearGradient id="c2Wall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#07110d"/><stop offset="0.45" stop-color="#0c1f1c"/><stop offset="1" stop-color="#081512"/></linearGradient>` +
    `<linearGradient id="c2Steel" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5e7571"/><stop offset="0.28" stop-color="#3c504d"/><stop offset="0.55" stop-color="#283a37"/><stop offset="1" stop-color="#12211f"/></linearGradient>` +
    `<linearGradient id="c2SteelTop" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7e9993"/><stop offset="0.35" stop-color="#4c625f"/><stop offset="1" stop-color="#243633"/></linearGradient>` +
    `<linearGradient id="c2Floor" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#132623"/><stop offset="1" stop-color="#050e0c"/></linearGradient>` +
    `<linearGradient id="c2Door" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#ffb347" stop-opacity="0"/><stop offset="1" stop-color="#ffb347" stop-opacity="0.8"/></linearGradient>` +
    `<linearGradient id="c2Beam" x1="0" y1="0" x2="0.6" y2="1"><stop offset="0" stop-color="#ffd166" stop-opacity="0.42"/><stop offset="0.6" stop-color="#ff8a3c" stop-opacity="0.16"/><stop offset="1" stop-color="#ff8a3c" stop-opacity="0"/></linearGradient>` +
    `<linearGradient id="c2Win" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#14312f"/><stop offset="0.5" stop-color="#1c3f3e"/><stop offset="1" stop-color="#0b1a18"/></linearGradient>` +
    `<pattern id="c2Tiles" width="56" height="56" patternUnits="userSpaceOnUse"><rect width="56" height="56" fill="#0e211e"/><rect x="2" y="2" width="52" height="52" fill="#132a26"/><path d="M0 0H56M0 0V56" stroke="#06110e" stroke-width="4"/></pattern>` +
    `<filter id="c2Blur" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="9"/></filter>` +
    `<filter id="c2BlurSm" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="3.5"/></filter>` +
    `<clipPath id="c2CounterClip"><path d="M172 478L1500 478L1540 648L150 648Z"/></clipPath>` +
    BOLT_BLUR_DEF +
    CREATURE_DEFS +
    grainDefs({ grain: 'c2g', fiber: 'c2f' }, 65) +
    plateGrade(p, { left: 0.6, bottom: 0.8, vig: 0.72 }) +
    `</defs>`;

  let s = '';
  // ambient base
  s += `<rect width="${W}" height="${H}" fill="#07110d"/>`;
  s += `<rect x="0" y="0" width="${W}" height="${H}" fill="url(#c2Wall)"/>`;
  // warm doorway glow on the left
  s += `<circle cx="100" cy="480" r="420" fill="url(#c2Warm)" opacity="0.75"/>`;
  // red alarm wash
  s += `<circle cx="1130" cy="160" r="560" fill="url(#c2Red)" opacity="0.75"/>`;
  s += `<circle cx="330" cy="130" r="360" fill="url(#c2Red)" opacity="0.55"/>`;

  // ---- back wall tiles / panels ----
  s += `<rect x="180" y="120" width="1300" height="360" fill="url(#c2Tiles)" opacity="0.5"/>`;
  s += `<path d="M180 120H1480M180 196H1480M180 120V480M1480 120V480" stroke="#06110e" stroke-width="8" opacity="0.7"/>`;
  s += `<rect x="180" y="120" width="1300" height="48" fill="#07110d" opacity="0.8"/>`;

  // ---- big window on the right: storm & lightning outside ----
  s += `<g>` +
    `<rect x="1136" y="128" width="330" height="290" fill="url(#c2Win)" stroke="#07110d" stroke-width="12"/>` +
    `<rect x="1148" y="140" width="306" height="266" fill="none" stroke="#2f5f5c" stroke-width="5"/>` +
    `<g opacity="0.9">` +
    `<path d="M1148 300C1190 270 1230 280 1260 256C1290 232 1330 236 1362 262C1390 250 1426 262 1454 288V406H1148Z" fill="#0b1c19"/>` +
    `<path d="M1148 330C1200 306 1240 314 1280 290C1320 270 1370 276 1404 300C1424 292 1440 298 1454 310V406H1148Z" fill="#07130f"/>` +
    `</g>` +
    `<g opacity="0.95">${lightningBolt(1330, 142, 200, -8, 29, 0.85, 2)}</g>` +
    `<ellipse cx="1320" cy="220" rx="150" ry="110" fill="url(#c2Cold)" opacity="0.8"/>` +
    // rain on the glass
    `<g fill="none" stroke="#a9c2b9" stroke-width="2.2" stroke-linecap="round" opacity="0.55">` +
    Array.from({ length: 26 }, (_, i) => {
      const x = 1160 + ((i * 43) % 280);
      const y = 150 + ((i * 61) % 240);
      return `<path d="M${x} ${y}l-5 26"/>`;
    }).join('') +
    `</g>` +
    `<path d="M1144 276H1460M1302 136V408" stroke="#07110d" stroke-width="10"/>` +
    `<path d="M1180 142L1200 168" stroke="#d7e4da" stroke-width="5" opacity="0.35"/>` +
    `</g>`;
  // cold window light spilling into the room
  s += `<g opacity="0.65"><path d="M1146 380L1460 360L1380 700L800 700Z" fill="url(#c2Cold)" filter="url(#c2Blur)"/></g>`;

  // ---- shelves & equipment along the back wall ----
  s += `<g>` +
    // shelf left of window
    `<rect x="700" y="208" width="380" height="12" fill="#0a1916" stroke="#030806" stroke-width="4"/>` +
    `<rect x="700" y="300" width="380" height="12" fill="#0a1916" stroke="#030806" stroke-width="4"/>` +
    // pots & jars on shelves
    `<g stroke="#030806" stroke-width="4">` +
    `<path d="M720 208V160H782V208Z" fill="#3c504d"/><path d="M714 160H788V150H714Z" fill="#4f6663"/>` +
    `<path d="M800 208V174H842V208Z" fill="#6b5a3a"/><path d="M796 174H846V164H796Z" fill="#8a7650"/>` +
    `<path d="M858 208V166H902V208Z" fill="#3c504d"/><path d="M852 166H908V154H852Z" fill="#4f6663"/>` +
    `<path d="M926 208V180H958V208Z" fill="#5e4b30"/>` +
    `<path d="M1000 208V168H1044V208Z" fill="#3c504d"/><path d="M994 168H1050V156H994Z" fill="#4f6663"/>` +
    `<path d="M722 300V266H760V300ZM778 300V272H812V300Z" fill="#5e4b30"/>` +
    `<path d="M836 300V262H880V300Z" fill="#3c504d"/><path d="M830 262H886V250H830Z" fill="#4f6663"/>` +
    `<path d="M912 300V276H950V300ZM974 300V260H1020V300Z" fill="#5e4b30"/>` +
    `</g>` +
    `<g fill="#e8d9b8" opacity="0.65"><rect x="740" y="176" width="26" height="16" rx="2"/><rect x="872" y="180" width="22" height="14" rx="2"/><rect x="1012" y="180" width="24" height="14" rx="2"/><rect x="848" y="276" width="24" height="14" rx="2"/></g>` +
    `<g fill="none" stroke="#ffb347" stroke-width="2.4" opacity="0.5"><path d="M726 210V206M806 210V206M864 210V206M1006 210V206M842 302V298M980 302V298"/></g>` +
    `</g>`;

  // hanging pot rack with pans & utensils (top center)
  s += `<g>` +
    `<path d="M420 86H980M440 86V116M500 86V106M560 86V116M620 86V104M680 86V116M740 86V106M800 86V116M860 86V106M920 86V116M960 86V104" stroke="#07110d" stroke-width="8" stroke-linecap="round"/>` +
    `<g stroke="#030806" stroke-width="5" stroke-linejoin="round">` +
    `<path d="M476 108H540V146C540 164 524 174 508 174C492 174 476 164 476 146Z" fill="#2b3b38"/><path d="M470 108H546V98H470Z" fill="#3c504d"/>` +
    `<path d="M594 106H648V140C648 156 634 164 621 164C608 164 594 156 594 140Z" fill="#3c504d"/>` +
    `<path d="M700 102H758V132C758 148 744 156 729 156C714 156 700 148 700 132Z" fill="#263633"/>` +
    `<path d="M818 108H878V142C878 160 862 168 848 168C834 168 818 160 818 142Z" fill="#2b3b38"/>` +
    `<path d="M916 102V168" stroke="#6f807c" stroke-width="6"/><ellipse cx="916" cy="182" rx="14" ry="18" fill="#3c504d"/>` +
    `<path d="M456 104V164" stroke="#6f807c" stroke-width="6"/><ellipse cx="456" cy="176" rx="12" ry="16" fill="#3c504d"/>` +
    `<path d="M600 170V236" stroke="#8a9793" stroke-width="5"/><ellipse cx="600" cy="248" rx="16" ry="20" fill="#2b3b38"/>` +
    `<path d="M766 160V210" stroke="#8a9793" stroke-width="5"/><path d="M752 210H780L786 246H746Z" fill="#3c504d"/>` +
    `<path d="M864 172V206" stroke="#8a9793" stroke-width="5"/><path d="M850 206H878L884 236H844Z" fill="#2b3b38"/>` +
    `</g>` +
    // warm glints on the pans
    `<g fill="none" stroke="#ffd166" stroke-width="3" opacity="0.55" stroke-linecap="round"><path d="M486 118H500M606 116H620M710 112H724M828 118H844M908 170V160M452 170V160"/></g>` +
    `</g>`;
  // ceiling beams
  s += `<path d="M0 0H1600V72C1400 86 1200 80 1000 88C800 96 600 86 400 94C260 100 120 94 0 102Z" fill="#040b09"/>`;
  s += `<path d="M0 72C140 68 300 66 460 68M900 70C1080 66 1280 62 1600 72" fill="none" stroke="#1c3f3e" stroke-width="5" opacity="0.55"/>`;

  // alarm beacons on the ceiling
  for (const [bx, by] of [[310, 96], [1030, 88], [1432, 112]] as [number, number][]) {
    s += `<g><path d="M${bx - 22} ${by - 18}H${bx + 22}L${bx + 16} ${by + 10}H${bx - 16}Z" fill="#0b1916" stroke="#030806" stroke-width="4"/><circle cx="${bx}" cy="${by + 14}" r="11" fill="#ff6a4a"/><circle cx="${bx}" cy="${by + 14}" r="6" fill="#ffe7c9"/><circle cx="${bx}" cy="${by + 14}" r="86" fill="url(#c2Red)"/><path d="M${bx} ${by + 14}L${bx - 82} ${by + 190}L${bx + 82} ${by + 190}Z" fill="#e24a32" opacity="0.14" filter="url(#c2Blur)"/></g>`;
  }

  // ---- back counter (stainless steel, long) ----
  s += `<path d="M172 470L1500 470L1540 640L150 640Z" fill="url(#c2SteelTop)" stroke="#030806" stroke-width="7"/>`;
  s += `<path d="M172 470L1500 470" stroke="#c9d3cf" stroke-width="5" opacity="0.8"/>`;
  s += `<path d="M150 640L1540 640L1540 700L150 700Z" fill="url(#c2Steel)" stroke="#030806" stroke-width="7"/>`;
  s += `<g fill="none" stroke="#0a1512" stroke-width="6"><path d="M320 640V700M560 640V700M800 640V700M1040 640V700M1280 640V700"/></g>`;
  s += `<g fill="none" stroke="#c9d3cf" stroke-width="5" opacity="0.8" stroke-linecap="round"><path d="M360 660V682M600 660V682M840 660V682M1080 660V682M1320 660V682"/></g>`;
  s += `<g fill="none" stroke="#0a1512" stroke-width="3" opacity="0.7"><path d="M186 488H1488M180 504H1494M164 620H1528"/></g>`;
  // steel warm/cold/red reflections on the counter
  s += `<g opacity="0.55"><path d="M1146 480H1460L1492 640H1120Z" fill="url(#c2Cold)" filter="url(#c2Blur)"/></g>`;
  s += `<g opacity="0.5"><path d="M700 480H980L990 640H690Z" fill="url(#c2Red)" filter="url(#c2Blur)"/></g>`;
  s += `<g opacity="0.55"><path d="M150 480H360L330 640H150Z" fill="url(#c2Warm)" filter="url(#c2Blur)"/></g>`;

  // ---- doorway on the left with warm light & swinging door ----
  s += `<g>` +
    `<rect x="24" y="212" width="156" height="500" fill="#07110d" stroke="#030806" stroke-width="10"/>` +
    `<rect x="44" y="234" width="116" height="462" fill="#ffb347"/>` +
    `<rect x="44" y="234" width="116" height="462" fill="url(#c2Warm)" opacity="0.8"/>` +
    `<path d="M44 234H160V696H44Z" fill="none" stroke="#ffe7a8" stroke-width="5" opacity="0.6"/>` +
    // light shaft from doorway across the floor
    `<path d="M44 690H160L520 900H80Z" fill="#ffb347" opacity="0.22" filter="url(#c2Blur)"/>` +
    // swinging door leaf, ajar
    `<path d="M160 246L282 282L270 680L160 700Z" fill="#132724" stroke="#030806" stroke-width="8"/>` +
    `<path d="M176 268L258 294L250 640L176 662Z" fill="#1c3a35" stroke="#07110d" stroke-width="4"/>` +
    `<circle cx="244" cy="474" r="10" fill="#ffd166" stroke="#030806" stroke-width="4"/>` +
    `<rect x="196" y="352" width="46" height="70" rx="4" fill="#0e211e" stroke="#07110d" stroke-width="4"/>` +
    `<path d="M204 372H234M204 388H228" stroke="#a9c2b9" stroke-width="4" opacity="0.6"/>` +
    `</g>`;

  // ---- second raptor, crouched behind the centre island, facing right ----
  s += `<g transform="translate(712 438) scale(-0.92 0.92)">` +
    raptorSvg({ body: '#08120f', mid: '#1c3f3e', dark: '#030806', cold: '#a9c2b9', warm: '#ff6a4a', eye: '#ffd166' }) +
    `</g>`;
  s += glowCircle(690, 536, 80, 'c2EyeL', P.gold, 0.5);

  // ---- centre prep island (stainless top, dark base) ----
  s += `<g>` +
    `<path d="M408 588L1012 578L1062 700L360 712Z" fill="url(#c2SteelTop)" stroke="#030806" stroke-width="8"/>` +
    `<path d="M412 590L1008 580" stroke="#e7efe4" stroke-width="5" opacity="0.75"/>` +
    `<path d="M360 712L1062 700L1068 766L360 780Z" fill="#1a2e2b" stroke="#030806" stroke-width="8"/>` +
    `<path d="M360 780L1068 766L1082 900L350 900Z" fill="#0c1c19" stroke="#030806" stroke-width="8"/>` +
    `<g fill="none" stroke="#0a1512" stroke-width="6"><path d="M540 780L548 900M724 776L732 900M908 772L916 900"/></g>` +
    `<g fill="none" stroke="#c9d3cf" stroke-width="5" opacity="0.75" stroke-linecap="round"><path d="M574 806H602M760 802H788M944 798H972"/></g>` +
    // reflection on the island top
    `<g opacity="0.42"><path d="M760 590L960 586L986 700L740 704Z" fill="url(#c2Red)" filter="url(#c2Blur)"/></g>` +
    `<g opacity="0.35"><path d="M460 592H640L610 706H440Z" fill="url(#c2Warm)" filter="url(#c2Blur)"/></g>` +
    // knife block, cutting board & a bowl on the island
    `<g transform="translate(520 566)"><path d="M0 34L14 -22H72L86 34Z" fill="#3a2a1e" stroke="#030806" stroke-width="5"/><path d="M16 -22V-70H26V-22ZM34 -22V-82H44V-22ZM52 -22V-64H62V-22ZM68 -20V-74H76V-20Z" fill="#c9d3cf" stroke="#030806" stroke-width="4"/><path d="M20 -34V-58M38 -34V-70M56 -34V-56" stroke="#6f807c" stroke-width="5"/></g>` +
    `<path d="M880 596L980 592L992 632L884 636Z" fill="#8a6a3a" stroke="#030806" stroke-width="5"/>` +
    `<g transform="translate(920 580)"><ellipse cx="0" cy="6" rx="34" ry="12" fill="#3c504d" stroke="#030806" stroke-width="5"/><path d="M-34 6C-34 -8 34 -8 34 6" fill="#4f6663" stroke="#030806" stroke-width="5"/><path d="M-24 -2C-14 -10 14 -10 24 -2" fill="none" stroke="#a9c2b9" stroke-width="4" opacity="0.7"/></g>` +
    `</g>`;

  // ---- main raptor on the back counter, silhouetted against window + red alarm ----
  // reflection on the steel (clipped to counter top)
  s += `<g clip-path="url(#c2CounterClip)" opacity="0.24" filter="url(#c2BlurSm)">` +
    `<g transform="translate(820 1016) scale(0.86 -0.86)">` +
    raptorSvg({ body: '#0a1613', mid: '#1c3f3e', dark: '#030806', cold: '#ff6a4a', warm: '#ffd166', eye: '#ffd166' }) +
    `</g>` +
    `</g>`;
  // raptor body
  s += `<g transform="translate(806 224) scale(0.88)">` +
    raptorSvg({ body: '#08120f', mid: '#1c3f3e', dark: '#030806', cold: '#c9d3cf', warm: '#ff6a4a', eye: '#ffd166' }) +
    `</g>`;
  // red rim glow + eye glow + wet steel claw marks
  s += glowCircle(1022, 322, 110, 'c2EyeR', P.gold, 0.55);
  s += `<g fill="none" stroke="#a9c2b9" stroke-width="4" stroke-linecap="round" opacity="0.7">` +
    `<path d="M906 500L930 482M920 508L944 490M936 514L958 498"/>` +
    `</g>`;
  s += `<g fill="none" stroke="#ff6a4a" stroke-width="5" stroke-linecap="round" opacity="0.7">` +
    `<path d="M1214 318C1268 300 1322 322 1352 366"/>` +
    `</g>`;
  // steam / haze near the floor
  s += `<ellipse cx="760" cy="660" rx="420" ry="46" fill="#8fb0a8" opacity="0.2" filter="url(#c2Blur)"/>`;
  s += `<ellipse cx="1240" cy="610" rx="260" ry="40" fill="#ff6a4a" opacity="0.18" filter="url(#c2Blur)"/>`;

  // ---- foreground floor: checker tiles in perspective ----
  s += `<path d="M0 700H1600V900H0Z" fill="url(#c2Floor)"/>`;
  s += `<g opacity="0.9">` +
    `<path d="M360 780L1082 766L1128 806L332 820Z" fill="#0e211e" stroke="#06110e" stroke-width="5"/>` +
    // perspective tile rows
    `<path d="M0 760L1600 738M0 800L1600 776M0 852L1600 824M0 900L1600 872" stroke="#07120f" stroke-width="7"/>` +
    `<path d="M120 744L0 900M280 740L200 900M450 736L420 900M640 732L640 900M820 730L860 900M1010 728L1080 900M1200 726L1300 900M1400 724L1520 900" stroke="#07120f" stroke-width="7"/>` +
    `</g>`;
  // tile highlights + reflections from red alarm, window, doorway
  s += `<g opacity="0.6"><path d="M880 760L1240 754L1340 900L900 900Z" fill="url(#c2Red)" filter="url(#c2Blur)"/></g>`;
  s += `<g opacity="0.5"><path d="M100 760L400 756L320 900L0 900Z" fill="url(#c2Warm)" filter="url(#c2Blur)"/></g>`;
  s += `<g opacity="0.4"><path d="M1180 760L1440 756L1520 900L1260 900Z" fill="url(#c2Cold)" filter="url(#c2Blur)"/></g>`;
  s += `<g fill="none" stroke="#a9c2b9" stroke-width="2.4" opacity="0.3"><path d="M420 792H760M480 830H900M560 874H980M1080 790H1420"/></g>`;
  // dark foreground counter corner on the left & a tipped stool silhouette
  s += `<path d="M0 760L210 736L290 900H0Z" fill="#040c0a"/>`;
  s += `<path d="M0 760L210 736" stroke="#2f5f5c" stroke-width="3.5" opacity="0.55"/>`;
  s += `<g fill="#040c0a"><path d="M1300 806L1372 780L1420 882L1404 894L1360 822L1316 836Z"/><path d="M1338 800L1340 764H1374L1372 790Z"/><ellipse cx="1358" cy="762" rx="34" ry="10"/></g>`;
  s += `<g fill="none" stroke="#f2b33d" stroke-width="2.4" opacity="0.35"><path d="M1318 800L1370 782M1380 878L1420 884"/></g>`;
  // hanging danger sign? small "KITCHEN" plate on the wall
  s += `<g transform="rotate(-1.5 780 136)"><rect x="742" y="116" width="104" height="32" rx="4" fill="#0b1916" stroke="#f2b33d" stroke-width="3.4"/><text x="794" y="138" text-anchor="middle" ${fontAttr(F.cnDisplay)} font-size="15" font-weight="700" letter-spacing="4" fill="#ffd166">厨房 KITCHEN</text></g>`;

  // hanging light cones / atmosphere
  s += `<g opacity="0.5"><path d="M310 110L350 110L470 640L180 640Z" fill="url(#c2Beam)" filter="url(#c2Blur)"/></g>`;
  s += `<g opacity="0.45"><path d="M1030 100L1070 100L1200 600L880 600Z" fill="url(#c2Beam)" filter="url(#c2Blur)"/></g>`;
  s += rainLayer({ w: W, h: H, count: 44, seed: 941, x0: 300, x1: 1200, y0: 120, y1: 840, lenMin: 40, lenMax: 110, angle: 14, color: '#d7e4da', width: 1.5, opacity: 0.16 });
  s += `<g fill="#ffd166">` +
    Array.from({ length: 16 }, () => {
      const x = 160 + rr() * 1300;
      const y = 140 + rr() * 520;
      return `<circle cx="${n(x)}" cy="${n(y)}" r="${n(1 + rr() * 2)}" opacity="${n(0.2 + rr() * 0.45)}"/>`;
    }).join('') +
    `</g>`;

  s += gradeLayer(p);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">${defs}${s}</svg>`;
}

/* ================================================================== */
/* CHAPTER 3 — DINO BRAWL                                              */
/* ================================================================== */

export function buildCh3(): string {
  const p = 'c3';
  const rr = rng(71);
  const defs =
    `<defs>` +
    `<linearGradient id="c3Sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#040b09"/><stop offset="0.28" stop-color="#081613"/><stop offset="0.52" stop-color="#122b28"/><stop offset="0.7" stop-color="#274a44"/><stop offset="0.82" stop-color="#6b5a3a"/><stop offset="0.9" stop-color="#c8781e"/><stop offset="1" stop-color="#3a2c1c"/></linearGradient>` +
    `<radialGradient id="c3Dawn" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#ffe7a8" stop-opacity="0.95"/><stop offset="0.28" stop-color="#ffb347" stop-opacity="0.72"/><stop offset="0.58" stop-color="#e24a32" stop-opacity="0.36"/><stop offset="0.82" stop-color="#a52f24" stop-opacity="0.14"/><stop offset="1" stop-color="#a52f24" stop-opacity="0"/></radialGradient>` +
    `<radialGradient id="c3Cold" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#d7e4da" stop-opacity="0.75"/><stop offset="0.35" stop-color="#a9c2b9" stop-opacity="0.38"/><stop offset="0.7" stop-color="#6f9892" stop-opacity="0.16"/><stop offset="1" stop-color="#2f5f5c" stop-opacity="0"/></radialGradient>` +
    `<radialGradient id="c3Warm" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#ffd166" stop-opacity="0.95"/><stop offset="0.32" stop-color="#ff8a3c" stop-opacity="0.55"/><stop offset="0.68" stop-color="#c8781e" stop-opacity="0.22"/><stop offset="1" stop-color="#c8781e" stop-opacity="0"/></radialGradient>` +
    `<radialGradient id="c3Alarm" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#ff6a4a" stop-opacity="0.95"/><stop offset="0.4" stop-color="#e24a32" stop-opacity="0.45"/><stop offset="1" stop-color="#e24a32" stop-opacity="0"/></radialGradient>` +
    `<linearGradient id="c3Sea" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8a5a2c"/><stop offset="0.22" stop-color="#3a3325"/><stop offset="0.55" stop-color="#102b29"/><stop offset="1" stop-color="#07110d"/></linearGradient>` +
    `<linearGradient id="c3Mud" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#243a32"/><stop offset="0.4" stop-color="#102b29"/><stop offset="1" stop-color="#060f0d"/></linearGradient>` +
    `<linearGradient id="c3Beam" x1="0" y1="0" x2="0.7" y2="1"><stop offset="0" stop-color="#ffe7a8" stop-opacity="0.6"/><stop offset="0.5" stop-color="#ffb347" stop-opacity="0.24"/><stop offset="1" stop-color="#ff8a3c" stop-opacity="0"/></linearGradient>` +
    `<linearGradient id="c3Fog" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffb347" stop-opacity="0"/><stop offset="0.45" stop-color="#ffd166" stop-opacity="0.32"/><stop offset="1" stop-color="#6f9892" stop-opacity="0"/></linearGradient>` +
    `<pattern id="c3Danger" width="20" height="20" patternUnits="userSpaceOnUse" patternTransform="rotate(-36)"><rect width="20" height="20" fill="#f2b33d"/><rect width="10" height="20" fill="#07110d"/></pattern>` +
    `<filter id="c3Blur" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="9"/></filter>` +
    `<filter id="c3BlurSm" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="3.5"/></filter>` +
    BOLT_BLUR_DEF +
    CREATURE_DEFS +
    grainDefs({ grain: 'c3g', fiber: 'c3f' }, 75) +
    plateGrade(p, { left: 0.58, bottom: 0.74, vig: 0.66 }) +
    `</defs>`;

  let s = '';
  // pre-dawn sky
  s += `<rect width="${W}" height="${H}" fill="url(#c3Sky)"/>`;
  s += `<ellipse cx="1230" cy="590" rx="640" ry="260" fill="url(#c3Dawn)"/>`;
  s += `<ellipse cx="360" cy="130" rx="480" ry="250" fill="url(#c3Cold)" opacity="0.8"/>`;
  // clouds: storm above, lit rims near the horizon
  s += `<path d="M0 0H1600V160C1530 132 1468 160 1408 172C1348 122 1268 114 1198 152C1122 106 1032 108 962 154C890 112 800 114 730 158C660 120 580 126 520 168C440 128 350 136 290 178C220 142 120 150 50 190L0 180Z" fill="#040b09"/>` +
    `<path d="M0 172C100 146 192 158 268 198C336 164 420 168 482 208C552 176 636 180 700 218C780 260 742 328 636 350C530 372 426 358 322 378C210 398 100 392 0 414Z" fill="#050d0b"/>` +
    `<path d="M560 410C650 368 760 372 840 410C930 372 1060 380 1140 420C1240 390 1370 402 1470 440C1520 424 1570 430 1600 444L1600 560L560 560Z" fill="#132e2b" opacity="0.95"/>` +
    `<path d="M0 470C140 436 280 442 410 480C520 452 660 458 760 500C640 542 460 548 300 540C180 534 80 544 0 558Z" fill="#0a1917" opacity="0.95"/>` +
    `<path d="M600 460C700 414 820 420 900 458C980 424 1090 430 1160 468C1250 440 1360 452 1450 486" fill="none" stroke="#ffb347" stroke-width="8" opacity="0.4" filter="url(#c3BlurSm)"/>`;
  // distant lightning on the left
  s += `<g opacity="0.8">${lightningBolt(470, 40, 330, -5, 37, 1.05, 3)}</g>`;
  s += `<ellipse cx="460" cy="140" rx="280" ry="160" fill="url(#c3Cold)" opacity="0.8"/>`;

  // ---- horizon: sea + dock + last ferry ----
  s += `<rect x="0" y="604" width="${W}" height="80" fill="url(#c3Sea)"/>`;
  s += `<path d="M0 604H1600V618C1420 610 1280 612 1120 618C940 624 760 622 580 616C400 610 200 612 0 620Z" fill="#ffb347" opacity="0.5"/>`;
  s += `<path d="M0 628C180 618 360 620 540 628C740 636 940 636 1140 628C1320 620 1480 622 1600 630V668C1420 654 1240 656 1040 664C820 672 600 672 380 664C240 658 120 660 0 668Z" fill="#0e2725" opacity="0.9"/>`;
  // golden reflection path under the dawn
  let dawnRefl = '';
  for (let i = 0; i < 22; i++) {
    const y = 612 + i * 7 + rr() * 3;
    const cx = 1240 + (rr() - 0.5) * 260 + i * 4;
    const w = 24 + i * 11 + rr() * 40;
    dawnRefl += `M${n(cx - w)} ${n(y)}q${n(w)} ${n(-3)} ${n(w * 2)} 0q${n(-w)} ${n(3)} ${n(-w * 2)} 0Z`;
  }
  s += `<g fill="#ffd166" opacity="0.6">${dawnRefl}</g>`;
  // far headland with gate silhouette (right)
  s += `<path d="M1330 632C1370 608 1420 588 1470 578C1520 568 1570 574 1600 584V660H1330Z" fill="#0b1c19"/>`;
  s += `<g>` +
    // pier
    `<path d="M1300 640H1600V652H1300Z" fill="#0a1815" stroke="#030806" stroke-width="4"/>` +
    `<path d="M1316 652V690M1356 650V688M1396 648V686M1436 646V684M1476 644V682" stroke="#07110d" stroke-width="7"/>` +
    // ferry silhouette with lit windows
    `<path d="M1432 636L1440 600L1488 588L1548 586L1570 602L1578 634Z" fill="#0a1815" stroke="#030806" stroke-width="5"/>` +
    `<path d="M1450 598L1470 574L1502 590" fill="none" stroke="#3f706c" stroke-width="4"/>` +
    `<rect x="1470" y="560" width="8" height="30" fill="#07110d"/><circle cx="1474" cy="556" r="6" fill="#ffd166"/><circle cx="1474" cy="556" r="34" fill="url(#c3Warm)"/>` +
    `<g fill="#ffd166"><rect x="1450" y="606" width="14" height="12" rx="2"/><rect x="1472" y="604" width="18" height="14" rx="2"/><rect x="1500" y="604" width="18" height="14" rx="2"/><rect x="1528" y="606" width="14" height="12" rx="2"/><rect x="1552" y="608" width="10" height="10" rx="2"/></g>` +
    `<g fill="#ffd166" opacity="0.4"><rect x="1450" y="606" width="14" height="12"/><rect x="1472" y="604" width="18" height="14"/><rect x="1500" y="604" width="18" height="14"/></g>` +
    `<path d="M1468 588L1462 560L1476 552" fill="none" stroke="#9aa7a3" stroke-width="7" stroke-linecap="round" opacity="0.35" filter="url(#c3BlurSm)"/>` +
    // pier lamps
    `<circle cx="1372" cy="622" r="5" fill="#ffd166"/><circle cx="1372" cy="622" r="24" fill="url(#c3Warm)"/>` +
    `<circle cx="1544" cy="606" r="5" fill="#ffd166"/><circle cx="1544" cy="606" r="24" fill="url(#c3Warm)"/>` +
    `</g>`;
  // far perimeter fence along the ridge
  let farFence = '';
  for (let x = 540; x < 1300; x += 46) {
    const t = (x - 540) / 760;
    const y = 590 - t * 14 + Math.sin(x * 0.1) * 3;
    farFence += `M${x} ${n(y)}v${n(26 + t * 4)}`;
  }
  s += `<path d="${farFence}" stroke="#0a1915" stroke-width="5" opacity="0.9"/>`;
  for (let i = 0; i < 8; i++) {
    const x = 580 + i * 96;
    const y = 586 - ((x - 540) / 760) * 14;
    s += `<circle cx="${x}" cy="${y}" r="4" fill="#ffd166"/><circle cx="${x}" cy="${y}" r="18" fill="url(#c3Warm)" opacity="0.9"/>`;
  }
  s += mistBand(W, 628, 'c3Mist1', '#ffd166', 0.3, 0.2, 1.02);
  s += `<rect x="0" y="560" width="${W}" height="100" fill="url(#c3Fog)"/>`;

  // ---- midground perimeter fence (bent, sparking) ----
  const posts = [[120, 500, 760], [320, 484, 760], [1160, 470, 760], [1370, 480, 760]] as [number, number, number][];
  for (const [x, top, bot] of posts) {
    s += `<path d="M${x - 14} ${bot}L${x - 10} ${top}L${x} ${top - 18}L${x + 10} ${top}L${x + 14} ${bot}Z" fill="#0a1815" stroke="#030806" stroke-width="5"/>`;
    s += `<path d="M${x - 7} ${top + 14}L${x - 7} ${bot - 20}" stroke="#4f7f7a" stroke-width="2.8" opacity="0.8"/>`;
    s += `<path d="M${x - 14} ${top + 40}H${x + 14}M${x - 14} ${top + 104}H${x + 14}M${x - 14} ${top + 176}H${x + 14}" stroke="#0a1512" stroke-width="10"/>`;
    s += `<path d="M${x - 14} ${top + 38}H${x + 14}" stroke="#ffd166" stroke-width="2.8" opacity="0.65"/>`;
  }
  s += `<g opacity="0.75">` + chainPanel(320, 494, 1160, 480, 10, 20, '#4f7f7a', 1.8, 0.75) + chainPanel(120, 510, 320, 494, 8, 5, '#3f706c', 1.8, 0.75) + chainPanel(1160, 480, 1370, 490, 8, 5, '#4f7f7a', 1.8, 0.75) + `</g>`;
  s += `<path d="M120 520L320 506M120 566L320 552M120 620L320 606M1160 500L1540 516M1160 554L1540 570M1160 612L1540 628" fill="none" stroke="#0a1512" stroke-width="7"/>`;
  // broken fence post & arcing cables near the brawl
  s += `<g>` +
    `<path d="M1010 760L1030 500L1046 488L1062 504L1052 760Z" fill="#0a1815" stroke="#030806" stroke-width="5" transform="rotate(8 1040 620)"/>` +
    `<path d="M672 760L690 520L706 508L722 524L710 760Z" fill="#0a1815" stroke="#030806" stroke-width="5" transform="rotate(-7 696 630)"/>` +
    // torn cables hanging
    `<path d="M1020 470C980 520 1000 566 946 598C910 620 880 610 846 636" fill="none" stroke="#0a1512" stroke-width="8" stroke-linecap="round"/>` +
    `<path d="M1020 470C980 520 1000 566 946 598C910 620 880 610 846 636" fill="none" stroke="#ffd166" stroke-width="2.6" stroke-linecap="round" opacity="0.7"/>` +
    `<path d="M734 512C770 552 760 600 812 628C842 646 880 654 916 644" fill="none" stroke="#0a1512" stroke-width="8" stroke-linecap="round"/>` +
    `<path d="M734 512C770 552 760 600 812 628C842 646 880 654 916 644" fill="none" stroke="#ffd166" stroke-width="2.6" stroke-linecap="round" opacity="0.7"/>` +
    // electric arcs — big diagonal crackle between the broken posts
    `<g>` +
    `<circle cx="900" cy="636" r="120" fill="url(#c3Warm)" opacity="0.8"/>` +
    `<path d="M842 636L878 604L862 588L908 556L894 534L942 502L928 480L974 446L960 424L1004 388" fill="none" stroke="#fff9e9" stroke-width="11" stroke-linecap="round" stroke-linejoin="round" opacity="0.45" filter="url(#c3BlurSm)"/>` +
    `<path d="M842 636L878 604L862 588L908 556L894 534L942 502L928 480L974 446L960 424L1004 388" fill="none" stroke="#fff9e9" stroke-width="4.4" stroke-linecap="round" stroke-linejoin="round"/>` +
    `<path d="M878 604L850 580L858 562L828 540M908 556L940 568L952 550L984 564M942 502L910 490L916 470L884 454" fill="none" stroke="#ffd166" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>` +
    `<path d="M916 644L950 674L938 692L968 720M812 628L786 650L800 668L770 692" fill="none" stroke="#fff9e9" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>` +
    `<g fill="#fff9e9"><circle cx="836" cy="592" r="4"/><circle cx="924" cy="470" r="4.4"/><circle cx="980" cy="442" r="3.6"/><circle cx="826" cy="534" r="3.4"/><circle cx="962" cy="560" r="3.8"/><circle cx="892" cy="610" r="3.2"/><circle cx="1000" cy="400" r="3.6"/></g>` +
    `<g fill="#ffd166"><circle cx="866" cy="548" r="3"/><circle cx="932" cy="518" r="3.2"/><circle cx="952" cy="674" r="3"/><circle cx="808" cy="672" r="2.8"/><circle cx="916" cy="396" r="2.8"/></g>` +
    `</g>` +
    `</g>`;
  // amber floodlight / junction on the right
  s += `<g>` +
    `<path d="M1190 592L1226 566L1250 592L1244 656L1196 656Z" fill="#0b1916" stroke="#030806" stroke-width="5"/>` +
    `<path d="M1200 604H1240L1236 640H1204Z" fill="#07110d" stroke="#ffd166" stroke-width="3.4"/>` +
    `<text x="1220" y="628" text-anchor="middle" ${fontAttr(F.mono)} font-size="11" font-weight="700" fill="#ffd166">10kV</text>` +
    `<circle cx="1218" cy="566" r="10" fill="#ffd166"/><circle cx="1218" cy="566" r="66" fill="url(#c3Warm)"/>` +
    `<circle cx="1244" cy="600" r="6" fill="#ff6a4a"/><circle cx="1244" cy="600" r="42" fill="url(#c3Alarm)"/>` +
    `<path d="M1218 566L1200 520L1228 504L1210 460" fill="none" stroke="#fff9e9" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/>` +
    `<g fill="none" stroke="#ffd166" stroke-width="3.2" stroke-linecap="round" opacity="0.85"><path d="M1176 540L1148 524L1158 508L1130 490M1266 552L1296 538L1288 520L1318 504"/></g>` +
    `</g>`;
  // beam from the junction across the brawl
  s += `<g opacity="0.75"><path d="M1210 560L1240 572L1000 900L720 900Z" fill="url(#c3Beam)" filter="url(#c3Blur)"/></g>`;

  // ---- the brawl ----
  // raptor C (small, behind T-Rex's tail, lunging from the left)
  s += `<g transform="translate(660 506) scale(-0.72 0.72) rotate(-4)">` +
    raptorSvg({ body: '#08120f', mid: '#1c3f3e', dark: '#030806', cold: '#a9c2b9', warm: '#ffb347', eye: '#ffd166' }) +
    `</g>`;
  // T-Rex, roaring, facing right (mirrored full body)
  s += `<g transform="translate(1206 128) scale(-0.92 0.92)">` +
    trexBodySvg({ body: '#08120f', mid: '#1c3f3e', dark: '#030806', cold: '#a9c2b9', warm: '#ffd166' }) +
    `</g>`;
  // warm dawn rim glow on the T-Rex's head/back (right side)
  s += `<ellipse cx="990" cy="360" rx="230" ry="160" fill="url(#c3Dawn)" opacity="0.44"/>`;
  // raptor A (leaping at the T-Rex's neck from the right)
  s += `<g transform="translate(1094 214) scale(0.82) rotate(-10)">` +
    raptorSvg({ body: '#0a1512', mid: '#21453f', dark: '#030806', cold: '#a9c2b9', warm: '#ffd166', eye: '#ffe7a8' }) +
    `</g>`;
  s += glowCircle(1206, 292, 90, 'c3EyeA', P.gold, 0.55);
  // raptor B (foreground, springing from the lower right)
  s += `<g transform="translate(820 588) scale(0.96) rotate(-10)">` +
    raptorSvg({ body: '#0a1411', mid: '#21453f', dark: '#030806', cold: '#ffb347', warm: '#ffd166', eye: '#ffe7a8' }) +
    `</g>`;
  s += glowCircle(970, 652, 96, 'c3EyeB', P.gold, 0.55);
  s += `<g transform="translate(828 588) scale(0.96) rotate(-10)">` +
    `<path d="M120 86C136 78 156 80 168 90C156 94 138 94 120 86Z" fill="#ffd166"/>` +
    `</g>`;

  // mud spray / water splash around the feet & raptors
  s += `<g fill="none" stroke-linecap="round">` +
    `<path d="M560 770C540 728 510 704 470 692M600 780C596 734 578 700 548 678M640 786C648 738 640 700 616 672M700 792C716 746 716 706 696 674M940 792C920 748 886 720 842 706M1010 780C1010 734 1028 696 1060 672" stroke="#a9c2b9" stroke-width="7" opacity="0.6"/>` +
    `<path d="M560 770C540 728 510 704 470 692M600 780C596 734 578 700 548 678M640 786C648 738 640 700 616 672" stroke="#ffd166" stroke-width="3.4" opacity="0.75"/>` +
    `<path d="M940 792C920 748 886 720 842 706M1010 780C1010 734 1028 696 1060 672" stroke="#ffd166" stroke-width="3.4" opacity="0.75"/>` +
    `</g>`;
  s += `<g fill="#a9c2b9" opacity="0.55">` +
    Array.from({ length: 34 }, () => {
      const x = 440 + rr() * 720;
      const y = 640 + rr() * 190;
      return `<circle cx="${n(x)}" cy="${n(y)}" r="${n(2 + rr() * 5)}"/>`;
    }).join('') +
    `</g>`;
  s += `<g fill="#3f706c" opacity="0.7"><ellipse cx="640" cy="806" rx="170" ry="20"/><ellipse cx="1000" cy="822" rx="190" ry="22"/><ellipse cx="820" cy="848" rx="220" ry="24"/></g>`;
  s += `<g fill="none" stroke="#ffd166" stroke-width="2.6" opacity="0.5">` +
    `<ellipse cx="900" cy="838" rx="130" ry="16"/><ellipse cx="900" cy="838" rx="70" ry="9"/><ellipse cx="610" cy="858" rx="90" ry="12"/>` +
    `</g>`;

  // ---- foreground churned ground ----
  s += `<path d="M0 742C150 712 320 706 480 722C640 738 800 746 960 742C1140 738 1320 720 1600 728L1600 900L0 900Z" fill="url(#c3Mud)"/>`;
  s += `<path d="M0 786C190 752 380 758 560 780C760 804 980 808 1200 786C1360 770 1500 770 1600 782L1600 900L0 900Z" fill="#07130f" opacity="0.9"/>`;
  // golden and cold reflections in the mud
  let reflGold = '';
  for (let i = 0; i < 28; i++) {
    const y = 790 + rr() * 104;
    const cx = 860 + (y - 790) * 0.9 + (rr() - 0.5) * 360;
    const w = 28 + rr() * 90;
    reflGold += `M${n(cx - w)} ${n(y)}q${n(w)} ${n(-6 - rr() * 4)} ${n(w * 2)} 0q${n(-w)} ${n(5 + rr() * 3)} ${n(-w * 2)} 0Z`;
  }
  s += `<g fill="#ffd166" opacity="0.44">${reflGold}</g>`;
  s += `<g fill="#ff8a3c" opacity="0.34"><ellipse cx="1280" cy="826" rx="180" ry="12"/><ellipse cx="1330" cy="858" rx="130" ry="10"/></g>`;
  s += `<g fill="#e24a32" opacity="0.4"><ellipse cx="1236" cy="804" rx="120" ry="9"/><ellipse cx="1250" cy="836" rx="86" ry="8"/></g>`;
  s += `<g fill="#a9c2b9" opacity="0.3"><ellipse cx="420" cy="846" rx="160" ry="14"/><ellipse cx="240" cy="882" rx="130" ry="14"/><ellipse cx="820" cy="878" rx="140" ry="12"/></g>`;
  // debris: broken fence bars, sign, splinters
  s += `<g>` +
    `<path d="M430 822L560 782L566 796L440 836Z" fill="#0a1512" stroke="#030806" stroke-width="4"/><path d="M432 822L560 782" stroke="#ffd166" stroke-width="2.6" opacity="0.7"/>` +
    `<path d="M1180 836L1260 812L1264 826L1186 850Z" fill="#0a1512" stroke="#030806" stroke-width="4"/>` +
    `<g transform="rotate(-9 710 806)"><rect x="642" y="778" width="136" height="58" rx="5" fill="#0b1916" stroke="#f2b33d" stroke-width="5"/><rect x="652" y="786" width="116" height="16" fill="url(#c3Danger)"/><text x="710" y="826" text-anchor="middle" ${fontAttr(F.cnDisplay)} font-size="16" font-weight="700" letter-spacing="2.5" fill="#ffd166">围栏区 · 禁止通行</text></g>` +
    `<g fill="#0a1512"><ellipse cx="520" cy="874" rx="42" ry="9"/><ellipse cx="1080" cy="870" rx="48" ry="10"/><ellipse cx="1420" cy="838" rx="36" ry="8"/><ellipse cx="300" cy="844" rx="30" ry="7"/></g>` +
    `</g>`;

  // foreground grass, reeds & leaves
  s += `<path d="${grassD(0, 520, 904, 150, 46, 29, 0.2)}" fill="#050f0c"/>`;
  s += `<path d="${grassD(1260, 1600, 900, 110, 28, 33, 0.1)}" fill="#06110e"/>`;
  s += `<g fill="#050e0c">` + fernClump(60, 902, 180, 41, '#050e0c', 6) + fernClump(1550, 900, 170, 43, '#050e0c', 6) + `</g>`;
  s += `<g fill="#030a08">` +
    `<path d="${frondD(300, 140, 0.55, 9, 801, 0.36)}" transform="translate(1634 960) rotate(-128)"/>` +
    `<path d="${frondD(260, 122, 0.5, 9, 802, 0.4)}" transform="translate(1640 948) rotate(-96)"/>` +
    `<path d="${frondD(250, 116, 0.46, 9, 803, 0.36)}" transform="translate(1644 962) rotate(-156)"/>` +
    `<path d="${leafD(230, 104, 0.36, 811)}" transform="translate(1630 804) rotate(-138)"/>` +
    `<path d="${frondD(380, 170, 0.55, 10, 804, 0.36)}" transform="translate(-16 900) rotate(-52)"/>` +
    `<path d="${leafD(280, 126, 0.36, 812)}" transform="translate(-4 760) rotate(-30)"/>` +
    `</g>`;
  s += `<g fill="none" stroke-linecap="round"><path d="M1584 846C1500 808 1424 796 1360 808" stroke="#ffd166" stroke-width="3" opacity="0.55"/><path d="M1592 744C1530 716 1474 714 1424 730" stroke="#ffd166" stroke-width="2.6" opacity="0.4"/><path d="M1588 884C1534 848 1478 832 1424 834" stroke="#a9c2b9" stroke-width="2.4" opacity="0.35"/></g>`;

  // rain + lit streaks
  s += rainSet(W, H, 951, { intensity: 1.35, color: '#d7e4da', warm: P.gold, splashes: true });
  s += rainLayer({ w: W, h: H, count: 60, seed: 961, x0: 680, x1: 1600, y0: 220, y1: 880, lenMin: 52, lenMax: 136, angle: 17, color: P.gold, width: 1.9, opacity: 0.36 });
  s += rainLayer({ w: W, h: H, count: 40, seed: 963, x0: 0, x1: 700, y0: 60, y1: 840, lenMin: 44, lenMax: 118, angle: 15, color: '#e7efe4', width: 1.5, opacity: 0.22 });
  // flying embers & sparks
  s += `<g fill="#ffd166">` +
    Array.from({ length: 26 }, (_, i) => {
      const x = 380 + rr() * 1120;
      const y = 300 + rr() * 420;
      return `<circle cx="${n(x)}" cy="${n(y)}" r="${n(1.2 + rr() * 2.6)}" opacity="${n(0.3 + rr() * 0.55)}"${i % 4 === 0 ? ' fill="#fff9e9"' : ''}/>`;
    }).join('') +
    `</g>`;
  // a few leaves torn loose near the ground
  s += `<g fill="#0b1c18" opacity="0.9">` +
    Array.from({ length: 7 }, () => {
      const x = 420 + rr() * 1000;
      const y = 760 + rr() * 110;
      const a = rr() * 360;
      return `<path d="M0 0C12 -10 30 -8 38 2C26 12 10 10 0 0Z" transform="translate(${n(x)} ${n(y)}) rotate(${n(a)})"/>`;
    }).join('') +
    `</g>`;
  // lightning flash rim on clouds left
  s += `<g opacity="0.6"><path d="M0 150C80 130 160 136 220 170M60 210C140 190 210 200 270 230" fill="none" stroke="#d7e4da" stroke-width="7" filter="url(#c3BlurSm)"/></g>`;

  s += gradeLayer(p);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">${defs}${s}</svg>`;
}

/* ================================================================== */
/* URL helpers                                                         */
/* ================================================================== */

export function chapterUrls(): Record<'prologue' | '1' | '2' | '3', string> {
  return {
    prologue: svgToDataUrl(buildPrologue()),
    '1': svgToDataUrl(buildCh1()),
    '2': svgToDataUrl(buildCh2()),
    '3': svgToDataUrl(buildCh3()),
  };
}

export function selectBgUrl(): string {
  return svgToDataUrl(buildSelectBg());
}
