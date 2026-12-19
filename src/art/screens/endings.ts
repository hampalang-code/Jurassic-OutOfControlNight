/**
 * Eight 900×1200 ending cards (4 characters × dawn / survivor).
 * Dawn = amber sunrise, everyone aboard; Survivor = grey-blue rain and an
 * unfinished promise — regret, never death or gore. No baked-in title text,
 * only a tiny tier stamp; the UI owns all narrative copy.
 */
import { FONTS as F, PALETTE as P, svgToDataUrl } from '../tokens';
import {
  fernClump,
  fontAttr,
  frondD,
  glowCircle,
  grainDefs,
  grassD,
  leafD,
  n,
  paperOverlay,
  rainLayer,
  rng,
  vignette,
} from './kit';
import { CREATURE_DEFS, trikeSvg } from './dinos';
import {
  grantHeadSvg,
  malcolmHeadSvg,
  muldoonHeadSvg,
  peopleDefs,
  sattlerHeadSvg,
  type CharKey,
} from './people';

const W = 900;
const H = 1200;
const INK = P.ink;

type Tier = 'dawn' | 'survivor';

/* ------------------------------------------------------------------ */
/* Shared helpers                                                      */
/* ------------------------------------------------------------------ */

function endingDefs(p: string, tier: Tier, seed: number): string {
  const dawn = tier === 'dawn';
  const sky = dawn
    ? `<stop offset="0" stop-color="#0b2224"/><stop offset="0.3" stop-color="#183a38"/><stop offset="0.52" stop-color="#4f4f38"/><stop offset="0.66" stop-color="#b5742c"/><stop offset="0.76" stop-color="#f2b33d"/><stop offset="0.84" stop-color="#ffd98a"/><stop offset="1" stop-color="#c8781e"/>`
    : `<stop offset="0" stop-color="#050d0b"/><stop offset="0.32" stop-color="#0f2321"/><stop offset="0.56" stop-color="#29413f"/><stop offset="0.72" stop-color="#4c6864"/><stop offset="0.84" stop-color="#6b8a84"/><stop offset="1" stop-color="#3a514e"/>`;
  const sea = dawn
    ? `<stop offset="0" stop-color="#c07a2c"/><stop offset="0.14" stop-color="#6b5a34"/><stop offset="0.36" stop-color="#1e3f3b"/><stop offset="0.7" stop-color="#0e2523"/><stop offset="1" stop-color="#07110f"/>`
    : `<stop offset="0" stop-color="#587572"/><stop offset="0.18" stop-color="#34514e"/><stop offset="0.48" stop-color="#172f2d"/><stop offset="0.8" stop-color="#0a1917"/><stop offset="1" stop-color="#050d0b"/>`;
  const deck = dawn
    ? `<stop offset="0" stop-color="#7a5a34"/><stop offset="0.4" stop-color="#4c3823"/><stop offset="1" stop-color="#1c1610"/>`
    : `<stop offset="0" stop-color="#2a3a39"/><stop offset="0.45" stop-color="#1a2827"/><stop offset="1" stop-color="#0a1211"/>`;
  return (
    `<defs>` +
    `<linearGradient id="eSky" x1="0" y1="0" x2="0" y2="1">${sky}</linearGradient>` +
    `<linearGradient id="eSea" x1="0" y1="0" x2="0" y2="1">${sea}</linearGradient>` +
    `<linearGradient id="eDeck" x1="0" y1="0" x2="0" y2="1">${deck}</linearGradient>` +
    `<radialGradient id="eSun" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="${dawn ? '#fff6d4' : '#dfe9e4'}" stop-opacity="${dawn ? '0.98' : '0.6'}"/><stop offset="0.25" stop-color="${dawn ? '#ffd166' : '#a9c2b9'}" stop-opacity="${dawn ? '0.85' : '0.4'}"/><stop offset="0.58" stop-color="${dawn ? '#ff8a3c' : '#6f9892'}" stop-opacity="${dawn ? '0.4' : '0.2'}"/><stop offset="1" stop-color="${dawn ? '#ff8a3c' : '#6f9892'}" stop-opacity="0"/></radialGradient>` +
    `<radialGradient id="eWarm" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#ffe7a8" stop-opacity="0.85"/><stop offset="0.35" stop-color="#ffb347" stop-opacity="0.42"/><stop offset="1" stop-color="#ff8a3c" stop-opacity="0"/></radialGradient>` +
    `<radialGradient id="eMist" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#c9d8d2" stop-opacity="0.6"/><stop offset="0.55" stop-color="#8fb0a8" stop-opacity="0.28"/><stop offset="1" stop-color="#6f9892" stop-opacity="0"/></radialGradient>` +
    `<linearGradient id="eFog" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#a9c2b9" stop-opacity="0"/><stop offset="0.5" stop-color="#a9c2b9" stop-opacity="0.42"/><stop offset="1" stop-color="#6f9892" stop-opacity="0"/></linearGradient>` +
    `<linearGradient id="eRail" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${dawn ? '#d8b678' : '#6f807c'}"/><stop offset="0.4" stop-color="${dawn ? '#8a6a3a' : '#3c504d'}"/><stop offset="1" stop-color="${dawn ? '#4a3524' : '#162422'}"/></linearGradient>` +
    `<linearGradient id="eBeam" x1="0" y1="0" x2="0.8" y2="1"><stop offset="0" stop-color="#ffe7a8" stop-opacity="${dawn ? '0.5' : '0.24'}"/><stop offset="1" stop-color="#ffb347" stop-opacity="0"/></linearGradient>` +
    `<filter id="eBlur" x="-25%" y="-25%" width="150%" height="150%"><feGaussianBlur stdDeviation="10"/></filter>` +
    `<filter id="eBlurSm" x="-25%" y="-25%" width="150%" height="150%"><feGaussianBlur stdDeviation="3.5"/></filter>` +
    `<pattern id="eBlanket" width="44" height="44" patternUnits="userSpaceOnUse" patternTransform="rotate(-8)"><rect width="44" height="44" fill="#e0c48a"/><rect width="22" height="44" fill="#c8781e"/><rect x="8" width="6" height="44" fill="#f4e9cf"/></pattern>` +
    `<pattern id="eBlanket2" width="40" height="40" patternUnits="userSpaceOnUse" patternTransform="rotate(6)"><rect width="40" height="40" fill="#d8c18b"/><rect width="20" height="40" fill="#a52f24" opacity="0.8"/></pattern>` +
    grainDefs({ grain: 'eg', fiber: 'ef' }, seed) +
    peopleDefs(p) +
    CREATURE_DEFS +
    `</defs>`
  );
}

/** Sun/moon + storm clouds + sea + distant island + boat rail & deck. */
function endingBackdrop(tier: Tier, opts: { sunX?: number; sunY?: number; island?: 'left' | 'right'; seed?: number } = {}): string {
  const dawn = tier === 'dawn';
  const rr = rng(opts.seed ?? 5);
  const sx = opts.sunX ?? 600;
  const sy = opts.sunY ?? 610;
  const islandSide = opts.island ?? 'left';
  let s = '';
  // sky
  s += `<rect width="${W}" height="700" fill="url(#eSky)"/>`;
  // sun / pale mist glow
  s += `<circle cx="${sx}" cy="${sy}" r="${dawn ? 360 : 300}" fill="url(#eSun)"/>`;
  if (dawn) {
    s += `<circle cx="${sx}" cy="${sy}" r="96" fill="#fff3c9"/>` +
      `<circle cx="${sx}" cy="${sy}" r="76" fill="#ffe08a"/>` +
      `<circle cx="${sx}" cy="${sy}" r="136" fill="none" stroke="#ffe7a8" stroke-width="3" opacity="0.42"/>`;
  } else {
    s += `<circle cx="${sx}" cy="${sy}" r="70" fill="#c9d8d2" opacity="0.5"/><circle cx="${sx}" cy="${sy}" r="54" fill="#e7efe4" opacity="0.35"/>`;
  }
  // storm clouds
  const cloudsDawn =
    `<path d="M0 0H900V140C840 118 790 146 740 156C690 112 620 102 566 134C510 96 430 98 380 134C320 100 240 104 190 142C130 110 60 116 0 148Z" fill="#07110d" opacity="0.95"/>` +
    `<path d="M420 250C470 208 534 208 580 180C618 154 672 148 716 166C752 132 812 126 856 154C880 170 896 192 900 214V330H420Z" fill="#163a37" opacity="0.92"/>` +
    `<path d="M438 252C480 220 530 216 574 190C610 166 660 158 702 172C742 142 798 138 838 162" fill="none" stroke="#ffb347" stroke-width="7" opacity="0.55" filter="url(#eBlurSm)"/>` +
    `<path d="M0 210C60 188 130 196 180 226C236 200 306 204 346 238C280 282 190 294 96 286C54 282 20 288 0 298Z" fill="#081512" opacity="0.95"/>` +
    `<path d="M560 390C630 356 710 360 770 392C830 366 880 372 900 388V480H560Z" fill="#1c3f3e" opacity="0.65"/>`;
  const cloudsStorm =
    `<path d="M0 0H900V170C840 146 786 174 732 184C680 136 604 128 548 162C488 122 404 124 350 162C288 126 206 130 156 170C96 136 40 142 0 176Z" fill="#040b09" opacity="0.96"/>` +
    `<path d="M360 270C430 222 512 232 576 196C634 164 714 162 770 196C824 170 878 182 900 204V350H360Z" fill="#29413f" opacity="0.9"/>` +
    `<path d="M380 272C436 234 508 240 566 208C622 178 694 174 746 202" fill="none" stroke="#a9c2b9" stroke-width="6" opacity="0.4" filter="url(#eBlurSm)"/>` +
    `<path d="M0 190C70 166 150 174 214 210C280 180 360 186 404 224C330 274 220 288 112 278C64 274 24 280 0 292Z" fill="#07110d" opacity="0.96"/>` +
    `<path d="M520 410C600 370 700 372 764 412C826 384 878 392 900 410V500H520Z" fill="#102b29" opacity="0.75"/>`;
  s += dawn ? cloudsDawn : cloudsStorm;
  // birds (dawn only)
  if (dawn) {
    s += `<g fill="none" stroke="#07110d" stroke-width="3.4" stroke-linecap="round" opacity="0.85">` +
      `<path d="M690 330q10 -10 20 0q10 -10 20 0M740 300q8 -8 16 0q8 -8 16 0M654 364q7 -7 14 0q7 -7 14 0"/>` +
      `</g>`;
  }
  // far island silhouette at horizon
  const ix = islandSide === 'left' ? 0 : 520;
  const dir = islandSide === 'left' ? 1 : -1;
  const isle = islandSide === 'left'
    ? `M0 652V574C48 560 84 538 124 526C166 512 196 534 232 544C274 556 304 536 344 526C372 518 404 530 428 548C446 562 458 584 470 606L500 654Z`
    : `M900 652V590C862 576 838 550 802 538C764 524 736 546 700 552C660 560 638 538 604 532C570 526 540 546 512 568C496 582 484 602 476 624L456 654Z`;
  s += `<path d="${isle}" fill="${dawn ? '#0b1d1a' : '#0a1816'}"/>`;
  s += `<path d="${islandSide === 'left' ? 'M0 574C48 560 84 538 124 526C166 512 196 534 232 544C274 556 304 536 344 526C372 518 404 530 428 548C446 562 458 584 470 606' : 'M900 590C862 576 838 550 802 538C764 524 736 546 700 552C660 560 638 538 604 532C570 526 540 546 512 568'}" fill="none" stroke="${dawn ? '#ffb347' : '#8fb0a8'}" stroke-width="4" opacity="0.6"/>`;
  // tiny park lights on the island
  if (islandSide === 'left') {
    s += `<g fill="${dawn ? '#ffd166' : '#ffb347'}"><circle cx="196" cy="576" r="4"/><circle cx="232" cy="584" r="3.4"/><circle cx="272" cy="574" r="3.6"/><circle cx="128" cy="578" r="3"/></g>`;
    s += `<circle cx="300" cy="566" r="4" fill="${dawn ? '#ffb347' : '#e24a32'}"/><circle cx="300" cy="566" r="26" fill="${dawn ? 'url(#eWarm)' : 'url(#eWarm)'}" opacity="0.7"/>`;
  } else {
    s += `<g fill="${dawn ? '#ffd166' : '#ffb347'}"><circle cx="712" cy="580" r="4"/><circle cx="748" cy="590" r="3.4"/><circle cx="784" cy="582" r="3.6"/><circle cx="660" cy="584" r="3"/></g>`;
    s += `<circle cx="844" cy="568" r="4" fill="#e24a32"/><circle cx="844" cy="568" r="28" fill="url(#eWarm)" opacity="0.65"/>`;
  }

  // sea
  s += `<rect x="0" y="648" width="${W}" height="380" fill="url(#eSea)"/>`;
  s += `<path d="M0 650H900V662C760 654 620 656 480 662C340 668 180 668 0 660Z" fill="${dawn ? '#ffd166' : '#a9c2b9'}" opacity="${dawn ? '0.55' : '0.35'}"/>`;
  // wave strokes
  let waves = '';
  for (let i = 0; i < 26; i++) {
    const y = 668 + i * 13 + (i % 3) * 4;
    const x = -40 + rr() * 780;
    const len = 70 + rr() * 200;
    waves += `M${n(x)} ${n(y)}q${n(len * 0.3)} ${n(-7 - rr() * 4)} ${n(len * 0.6)} 0t${n(len * 0.46)} 0`;
  }
  s += `<path d="${waves}" fill="none" stroke="${dawn ? '#ffd166' : '#8fb0a8'}" stroke-width="2.6" opacity="${dawn ? '0.34' : '0.3'}" stroke-linecap="round"/>`;
  // reflection path under the sun
  let refl = '';
  for (let i = 0; i < 22; i++) {
    const y = 660 + i * 12 + rr() * 4;
    const cx = sx + (rr() - 0.5) * (90 + i * 16);
    const w = 26 + i * 11 + rr() * 34;
    refl += `M${n(cx - w)} ${n(y)}q${n(w)} ${n(-4)} ${n(w * 2)} 0q${n(-w)} ${n(4)} ${n(-w * 2)} 0Z`;
  }
  s += `<g fill="${dawn ? '#ffe7a8' : '#c9d8d2'}" opacity="${dawn ? '0.6' : '0.26'}">${refl}</g>`;
  // mist across the horizon
  s += `<rect x="0" y="560" width="${W}" height="170" fill="url(#eFog)" opacity="${dawn ? '0.8' : '0.95'}"/>`;
  s += `<ellipse cx="${dawn ? 520 : 450}" cy="660" rx="420" ry="44" fill="${dawn ? '#ffd166' : '#a9c2b9'}" opacity="${dawn ? '0.24' : '0.22'}" filter="url(#eBlur)"/>`;

  // ship rail + deck in front of the sea
  s += `<g>` +
    // railing top
    `<path d="M0 900C180 878 380 872 560 878C700 882 820 892 900 904L900 930C810 916 690 908 552 904C370 898 180 904 0 928Z" fill="url(#eRail)" stroke="${INK}" stroke-width="8" stroke-linejoin="round"/>` +
    `<path d="M0 906C180 884 380 878 560 884C700 888 820 898 900 910" fill="none" stroke="${dawn ? '#ffe7a8' : '#c9d8d2'}" stroke-width="4" opacity="0.65"/>` +
    // vertical posts & ropes
    `<g fill="url(#eRail)" stroke="${INK}" stroke-width="7" stroke-linejoin="round">` +
    `<path d="M58 902H86V1030H58ZM286 882H314V1010H286ZM614 884H642V1010H614ZM824 896H852V1024H824Z"/>` +
    `</g>` +
    `<path d="M86 946C140 960 220 962 286 942M314 926C420 940 510 938 614 924M642 922C710 932 764 938 824 936" fill="none" stroke="${dawn ? '#d8b678' : '#6f807c'}" stroke-width="5" opacity="0.65" stroke-linecap="round"/>` +
    // deck
    `<path d="M0 1012C160 990 340 982 520 986C680 990 800 1000 900 1014V1200H0Z" fill="url(#eDeck)" stroke="${INK}" stroke-width="8"/>` +
    `<g fill="none" stroke="${dawn ? '#2c2015' : '#0a1211'}" stroke-width="5" opacity="0.8">` +
    `<path d="M0 1044C180 1024 360 1018 540 1022C700 1026 810 1036 900 1048M0 1096C170 1076 360 1070 540 1074C700 1078 810 1088 900 1100M0 1152C170 1132 360 1126 540 1130C700 1134 810 1144 900 1156"/>` +
    `<path d="M120 1004L92 1200M300 992L282 1200M520 986L520 1200M712 994L732 1200M846 1012L884 1200"/>` +
    `</g>` +
    // deck light wash
    `<ellipse cx="${dawn ? 560 : 420}" cy="1060" rx="420" ry="100" fill="${dawn ? 'url(#eWarm)' : '#1c3f3e'}" opacity="${dawn ? '0.4' : '0.7'}"/>` +
    `</g>`;
  // rain for survivor
  if (!dawn) {
    s += rainLayer({ w: W, h: H, count: 78, seed: 311, lenMin: 40, lenMax: 110, angle: 15, color: '#c9d8d2', width: 1.5, opacity: 0.24 });
    s += rainLayer({ w: W, h: H, count: 38, seed: 313, lenMin: 66, lenMax: 150, angle: 17, color: '#e7efe4', width: 1.8, opacity: 0.22 });
    s += rainLayer({ w: W, h: H, count: 22, seed: 317, lenMin: 80, lenMax: 170, angle: 18, color: '#ffd166', width: 1.5, opacity: 0.16 });
  } else {
    s += rainLayer({ w: W, h: H, count: 26, seed: 319, lenMin: 26, lenMax: 60, angle: 14, color: '#fff3c9', width: 1.2, opacity: 0.18 });
  }
  return s;
}

/** Bottom tier stamp + paper grain + vignette. */
function endingFinish(tier: Tier, seed = 9): string {
  const dawn = tier === 'dawn';
  const accent = dawn ? '#ffd166' : '#a9c2b9';
  const txt = dawn ? 'DAWN · 黎明' : 'SURVIVOR · 幸存者';
  return (
    `<g>` +
    // top & bottom subtle shade for UI ribbon/text safety
    `<rect width="${W}" height="120" fill="url(#eTopShade)"/>` +
    `<rect y="980" width="${W}" height="220" fill="url(#eBottomShade)"/>` +
    // tier stamp
    `<g opacity="0.95">` +
    `<path d="M282 1152H368" stroke="${accent}" stroke-width="1.8" opacity="0.7"/><path d="M532 1152H618" stroke="${accent}" stroke-width="1.8" opacity="0.7"/>` +
    `<path d="M368 1152l8-5v10z" fill="${accent}"/><path d="M532 1152l-8-5v10z" fill="${accent}"/>` +
    `<text x="450" y="1159" text-anchor="middle" ${fontAttr(F.enDisplay)} font-size="23" font-weight="700" letter-spacing="7" fill="${accent}" stroke="${INK}" stroke-width="4" stroke-linejoin="round" paint-order="stroke">${txt}</text>` +
    `<path d="M450 1126l7 7-7 7-7-7z" fill="${accent}" opacity="0.9"/>` +
    `</g>` +
    // corner registry mark
    `<text x="44" y="1163" ${fontAttr(F.mono)} font-size="11" letter-spacing="3" fill="${accent}" opacity="0.6">NUBLAR · 05:40</text>` +
    `<text x="856" y="1163" text-anchor="end" ${fontAttr(F.mono)} font-size="11" letter-spacing="3" fill="${accent}" opacity="0.6">ISLA NUBLAR</text>` +
    `</g>` +
    paperOverlay(W, H, { grain: 'eg', fiber: 'ef' }, 0.46, 0.34) +
    vignette(W, H, 'eVig', { color: P.black, opacity: 0.66, rx: 0.76, ry: 0.78, inner: '54%' })
  );
}

function gradeDefs(): string {
  return (
    `<linearGradient id="eTopShade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#030806" stop-opacity="0.72"/><stop offset="1" stop-color="#030806" stop-opacity="0"/></linearGradient>` +
    `<linearGradient id="eBottomShade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#030806" stop-opacity="0"/><stop offset="0.6" stop-color="#030806" stop-opacity="0.5"/><stop offset="1" stop-color="#030806" stop-opacity="0.9"/></linearGradient>` +
    `<radialGradient id="eVig" cx="50%" cy="46%" r="74%"><stop offset="0" stop-color="#030806" stop-opacity="0"/><stop offset="0.62" stop-color="#030806" stop-opacity="0.28"/><stop offset="1" stop-color="#030806" stop-opacity="0.66"/></radialGradient>`
  );
}

function wrapEnding(p: string, tier: Tier, seed: number, body: string): string {
  const defs = endingDefs(p, tier, seed) + gradeDefs();
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">` +
    defs +
    body +
    endingFinish(tier, seed) +
    `</svg>`;
  return svgToDataUrl(svg);
}

/* ------------------------------------------------------------------ */
/* Small narrative props                                               */
/* ------------------------------------------------------------------ */

/** Paper with a three-toed dinosaur footprint rubbing. */
function footprintPaper(x: number, y: number, rot: number, s = 1, tone: 'dawn' | 'storm' = 'dawn'): string {
  const paper = tone === 'dawn' ? '#f0e2c2' : '#d5d3c5';
  const inkC = '#3a2a1e';
  return (
    `<g transform="translate(${n(x)} ${n(y)}) rotate(${n(rot)}) scale(${s})">` +
    `<path d="M0 0L120 -6L132 96L112 112L10 108L-6 92Z" fill="${paper}" stroke="${INK}" stroke-width="6" stroke-linejoin="round"/>` +
    `<g fill="none" stroke="${inkC}" stroke-width="3.4" opacity="0.8"><path d="M18 18L112 14M16 32L96 28M14 46L108 42"/></g>` +
    // footprint: three toes + pad
    `<g fill="${inkC}" opacity="0.9">` +
    `<path d="M56 78C42 76 32 68 32 60C32 52 44 52 52 58C58 62 62 68 62 74Z"/>` +
    `<path d="M74 74C74 64 78 54 84 50C92 46 100 52 98 62C96 70 88 78 78 80Z"/>` +
    `<path d="M86 82C94 78 104 78 108 84C112 90 104 98 94 98C86 98 82 90 86 82Z"/>` +
    `<path d="M48 88C54 82 68 82 76 88C82 94 78 104 66 104C56 104 44 96 48 88Z"/>` +
    `</g>` +
    `<path d="M40 58C30 40 36 20 50 10" fill="none" stroke="#c8781e" stroke-width="3" stroke-linecap="round"/>` +
    `</g>`
  );
}

/** Small child's toy dinosaur. */
function toyDino(x: number, y: number, s = 1, col = '#6f9a58'): string {
  return (
    `<g transform="translate(${n(x)} ${n(y)}) scale(${s})">` +
    `<path d="M0 18C4 8 14 4 24 6C30 -2 42 -4 50 2C56 6 58 12 60 18C68 16 78 18 86 24L98 34L84 40L78 34C72 36 64 38 56 38C46 42 34 42 24 38C14 40 6 36 0 30Z" fill="${col}" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/>` +
    `<path d="M24 6L20 -4L28 2M36 2L36 -8L42 0M48 4L52 -6L56 4" fill="${col}" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/>` +
    `<circle cx="46" cy="12" r="3" fill="${INK}"/>` +
    `<path d="M56 24L60 32M64 24L68 32" stroke="${INK}" stroke-width="3.4" stroke-linecap="round"/>` +
    `</g>`
  );
}

/** Handheld voice recorder. */
function recorder(x: number, y: number, rot: number, s = 1, alive = true): string {
  return (
    `<g transform="translate(${n(x)} ${n(y)}) rotate(${n(rot)}) scale(${s})">` +
    `<rect x="0" y="0" width="86" height="128" rx="12" fill="#162422" stroke="${INK}" stroke-width="7"/>` +
    `<rect x="10" y="12" width="66" height="44" rx="6" fill="${alive ? '#0c2a27' : '#0a1413'}" stroke="${INK}" stroke-width="5"/>` +
    (alive
      ? `<path d="M18 38L26 38L32 26L38 44L44 32L50 40L56 30L62 38L68 34" fill="none" stroke="#ffd166" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/><circle cx="66" cy="70" r="5" fill="#e24a32"/><circle cx="66" cy="70" r="14" fill="#e24a32" opacity="0.35"/>`
      : `<path d="M20 30L42 42L36 50L28 44L22 56L16 48L24 42Z" fill="#3c504d"/><path d="M48 24L58 32L54 40L66 46" fill="none" stroke="#6f807c" stroke-width="3.4" stroke-linecap="round"/>`) +
    `<g fill="#0a1512" stroke="${INK}" stroke-width="3"><circle cx="24" cy="76" r="7"/><circle cx="44" cy="76" r="7"/><circle cx="64" cy="76" r="7"/></g>` +
    `<g fill="#0a1512" stroke="${INK}" stroke-width="3"><circle cx="24" cy="96" r="7"/><circle cx="44" cy="96" r="7"/><circle cx="64" cy="96" r="7"/></g>` +
    `<rect x="12" y="110" width="62" height="8" rx="4" fill="#4b5c59"/>` +
    `</g>`
  );
}

/** Notebook page with a rising chaos curve. */
function chaosNotes(x: number, y: number, rot: number, s = 1, tone: 'dawn' | 'storm' = 'dawn'): string {
  const paper = tone === 'dawn' ? '#f4e9cf' : '#c9cec5';
  return (
    `<g transform="translate(${n(x)} ${n(y)}) rotate(${n(rot)}) scale(${s})">` +
    `<path d="M0 0L138 -4L146 128L128 142L6 138L-6 124Z" fill="${paper}" stroke="${INK}" stroke-width="6" stroke-linejoin="round"/>` +
    `<g fill="none" stroke="#3a2a1e" stroke-width="3" opacity="0.65"><path d="M18 22L112 18M16 40L104 36M14 58L116 54M14 96L74 94M14 112L96 110"/></g>` +
    `<path d="M18 88C34 82 42 68 56 70C70 72 72 52 88 46C100 42 112 38 128 24" fill="none" stroke="#ff6a3d" stroke-width="6" stroke-linecap="round"/>` +
    `<path d="M18 88C34 82 42 68 56 70C70 72 72 52 88 46C100 42 112 38 128 24" fill="none" stroke="#ffd166" stroke-width="2.4" stroke-linecap="round"/>` +
    `<g fill="#3a2a1e"><circle cx="56" cy="70" r="3.4"/><circle cx="88" cy="46" r="3.4"/><circle cx="128" cy="24" r="3.6"/></g>` +
    `<path d="M128 24L136 12M128 24L140 28" stroke="#ff6a3d" stroke-width="3.4" stroke-linecap="round"/>` +
    `</g>`
  );
}

/** Steel jaw trap. closed=true => snapped shut; closed=false => open/jaws apart. */
function jawTrap(x: number, y: number, s = 1, closed = true, tone: 'dawn' | 'storm' = 'dawn'): string {
  const steel = tone === 'dawn' ? '#9aa7a3' : '#77878a';
  const steelDark = tone === 'dawn' ? '#3c504d' : '#2b3b3c';
  const rim = tone === 'dawn' ? '#ffd166' : '#c9d8d2';
  // Build serrated jaw arc as a path
  const teeth = (cx: number, cy: number, r: number, a0: number, a1: number, flip: number): string => {
    let d = '';
    const steps = 9;
    for (let i = 0; i < steps; i++) {
      const t0 = i / steps;
      const t1 = (i + 0.55) / steps;
      const a = ((a0 + (a1 - a0) * t0) * Math.PI) / 180;
      const b = ((a0 + (a1 - a0) * t1) * Math.PI) / 180;
      d += `M${n(cx + Math.cos(a) * r)} ${n(cy + Math.sin(a) * r)}L${n(cx + Math.cos(b) * (r + 18 * flip))} ${n(cy + Math.sin(b) * (r + 18 * flip))}Z`;
    }
    return d;
  };
  const open = !closed;
  return (
    `<g transform="translate(${n(x)} ${n(y)}) scale(${s})">` +
    // chain
    `<path d="M-62 18C-104 26 -140 44 -168 74" fill="none" stroke="${steelDark}" stroke-width="9" stroke-dasharray="13 8" stroke-linecap="round"/>` +
    `<path d="M-62 18C-104 26 -140 44 -168 74" fill="none" stroke="${rim}" stroke-width="2.4" stroke-dasharray="13 8" stroke-linecap="round" opacity="0.7"/>` +
    // base plate
    `<ellipse cx="0" cy="42" rx="92" ry="24" fill="${steelDark}" stroke="${INK}" stroke-width="7"/>` +
    `<ellipse cx="0" cy="36" rx="72" ry="17" fill="#1a2827" stroke="${INK}" stroke-width="5"/>` +
    // jaws
    `<g transform="${open ? 'rotate(-30)' : 'rotate(0)'}">` +
    `<path d="M-84 24C-84 -22 -46 -56 0 -58C46 -56 84 -22 84 24L66 28C64 -10 36 -38 0 -40C-36 -38 -64 -10 -66 28Z" fill="${steel}" stroke="${INK}" stroke-width="7" stroke-linejoin="round"/>` +
    `<path d="${teeth(0, 20, 64, 196, 344, 1)}" fill="${steel}" stroke="${INK}" stroke-width="4.6" stroke-linejoin="round"/>` +
    `<path d="M-74 12C-72 -18 -48 -42 -18 -48" fill="none" stroke="${rim}" stroke-width="4.5" stroke-linecap="round" opacity="0.8"/>` +
    `</g>` +
    (open
      ? `<g transform="rotate(34 0 30)"><path d="M-80 34C-80 68 -44 94 0 96C44 94 80 68 80 34L62 32C60 58 34 76 0 78C-34 76 -60 58 -62 32Z" fill="${steel}" stroke="${INK}" stroke-width="7" stroke-linejoin="round"/><path d="${teeth(0, 44, 58, 16, 164, -1)}" fill="${steel}" stroke="${INK}" stroke-width="4.6" stroke-linejoin="round"/><path d="M-68 44C-66 64 -42 82 -12 86" fill="none" stroke="${rim}" stroke-width="4" stroke-linecap="round" opacity="0.7"/></g>`
      : `<g><path d="M-80 34C-76 58 -42 78 0 80C42 78 76 58 80 34L62 32C58 52 34 64 0 66C-34 64 -58 52 -62 32Z" fill="${steel}" stroke="${INK}" stroke-width="7" stroke-linejoin="round"/><path d="${teeth(0, 38, 58, 16, 164, -1)}" fill="${steel}" stroke="${INK}" stroke-width="4.6" stroke-linejoin="round"/><path d="M-68 42C-64 56 -40 68 -12 72" fill="none" stroke="${rim}" stroke-width="4" stroke-linecap="round" opacity="0.8"/></g>`) +
    // pressure plate + spring
    `<path d="M-34 36C-34 22 -18 12 0 12C18 12 34 22 34 36Z" fill="${steelDark}" stroke="${INK}" stroke-width="5"/>` +
    `<circle cx="0" cy="24" r="7" fill="${rim}" stroke="${INK}" stroke-width="4"/>` +
    // pin / lever
    `<path d="M64 28L92 12L104 22L76 40Z" fill="${steel}" stroke="${INK}" stroke-width="6" stroke-linejoin="round"/>` +
    `<g fill="${rim}" opacity="0.9"><circle cx="-78" cy="28" r="3.4"/><circle cx="78" cy="28" r="3.4"/></g>` +
    `</g>`
  );
}

/** Ranger badge, original storm-claw shield. */
function rangerBadge(x: number, y: number, s = 1, shine = true): string {
  return (
    `<g transform="translate(${n(x)} ${n(y)}) scale(${s})">` +
    `<path d="M0 -34L26 -22L32 4L18 30L0 42L-18 30L-32 4L-26 -22Z" fill="url(#muGold)" stroke="${INK}" stroke-width="6" stroke-linejoin="round"/>` +
    `<path d="M0 -24L19 -15L23 3L13 22L0 31L-13 22L-23 3L-19 -15Z" fill="none" stroke="#8a6a2a" stroke-width="3"/>` +
    `<path d="M-14 4C-8 -8 8 -10 16 0C8 2 2 6 -2 12C-8 10 -12 8 -14 4Z" fill="${INK}"/>` +
    `<circle cx="6" cy="2" r="3" fill="${shine ? '#fff9e9' : '#cbb78d'}"/>` +
    (shine ? `<path d="M-22 -20L-8 -28" stroke="#fff9e9" stroke-width="4" stroke-linecap="round" opacity="0.9"/>` : '') +
    `</g>`
  );
}

/* ------------------------------------------------------------------ */
/* GRANT — dawn: the kids safe on his shoulder; survivor: empty arms   */
/* ------------------------------------------------------------------ */

function grantBodyLocal(): string {
  const p = 'gr';
  return (
    `<g>` +
    `<path d="M-214 62C-172 34 -104 18 -42 12L0 36L42 12C104 18 172 34 214 62L240 560L-240 560Z" fill="url(#${p}Khaki)" stroke="${INK}" stroke-width="9" stroke-linejoin="round"/>` +
    `<path d="M-48 14L0 98L48 14L68 44L44 186L0 268L-44 186L-68 44Z" fill="#17332f" stroke="${INK}" stroke-width="7" stroke-linejoin="round"/>` +
    `<path d="M-54 6L0 98L-40 166L-100 68L-88 24Z" fill="#c4a064" stroke="${INK}" stroke-width="8" stroke-linejoin="round"/>` +
    `<path d="M54 6L0 98L40 166L100 68L88 24Z" fill="#c4a064" stroke="${INK}" stroke-width="8" stroke-linejoin="round"/>` +
    `<path d="M-66 34C-38 70 38 70 66 34L84 76C42 116 -42 116 -84 76Z" fill="#c8781e" stroke="${INK}" stroke-width="7" stroke-linejoin="round"/>` +
    `<path d="M-18 82L-32 156L-6 140Z" fill="#e88a2b" stroke="${INK}" stroke-width="6" stroke-linejoin="round"/>` +
    `<path d="M18 82L34 158L8 140Z" fill="#c8781e" stroke="${INK}" stroke-width="6" stroke-linejoin="round"/>` +
    `<path d="M-24 72L24 72L32 100L0 116L-32 100Z" fill="#e88a2b" stroke="${INK}" stroke-width="7" stroke-linejoin="round"/>` +
    `<path d="M-96 46L-64 30L132 470L100 498Z" fill="#4a3524" stroke="${INK}" stroke-width="7" stroke-linejoin="round"/>` +
    `<path d="M-80 56L116 478" stroke="#c9a66a" stroke-width="3" stroke-dasharray="8 8" opacity="0.8"/>` +
    `<g transform="rotate(48 132 404)"><rect x="116" y="388" width="40" height="30" rx="5" fill="url(#${p}Steel)" stroke="${INK}" stroke-width="5"/><rect x="125" y="396" width="22" height="14" rx="2" fill="#0b1a18"/></g>` +
    `<path d="M-186 144L-104 128L-96 172L-176 190Z" fill="#b08b52" stroke="${INK}" stroke-width="7" stroke-linejoin="round"/>` +
    `<path d="M-178 140L-176 176M-152 134L-150 170" stroke="#e3cc98" stroke-width="4" stroke-dasharray="6 6" opacity="0.8"/>` +
    `<path d="M-140 270C-160 330 -168 400 -164 470M120 260C142 320 152 390 150 462" fill="none" stroke="#6f5633" stroke-width="7" stroke-linecap="round" opacity="0.75"/>` +
    `<g transform="translate(60 330)"><circle r="17" fill="url(#${p}Gold)" stroke="${INK}" stroke-width="5"/><path d="M0 0C6 -10 18 -8 18 3C18 12 6 15 -2 9C-6 4 -4 -3 2 -3" fill="none" stroke="${INK}" stroke-width="4" stroke-linecap="round"/></g>` +
    `</g>`
  );
}

function buildGrant(tier: Tier): string {
  const p = 'gr';
  const dawn = tier === 'dawn';
  let s = endingBackdrop(tier, { sunX: 610, sunY: 612, island: 'left', seed: dawn ? 11 : 12 });
  if (dawn) {
    // distant fence + gate glow on the island
    s += `<g opacity="0.9">` +
      `<path d="M152 578V556M174 574V552M196 570V548M218 574V552M240 568V546" stroke="#07110d" stroke-width="4"/>` +
      `<path d="M140 566L262 552" stroke="#ffd166" stroke-width="3" opacity="0.8"/>` +
      `</g>`;
    // warm dawn light pooling from the right
    s += `<circle cx="680" cy="650" r="330" fill="url(#eWarm)" opacity="0.55"/>`;
    // Grant (bust), arm around Lex drawn after the kids
    s += `<g transform="translate(290 586) scale(1.06)">` +
      `<g transform="translate(-150 -10) rotate(-14)"><path d="M-14 280L6 60L26 60L6 282Z" fill="#8a5a32" stroke="${INK}" stroke-width="8"/><path d="M-52 54C-28 34 4 36 28 54L20 78C0 62 -24 62 -44 76Z" fill="url(#${p}Steel)" stroke="${INK}" stroke-width="8" stroke-linejoin="round"/><path d="M26 48L80 30L90 56L34 74Z" fill="url(#${p}Steel)" stroke="${INK}" stroke-width="8" stroke-linejoin="round"/></g>` +
      grantBodyLocal() +
      grantHeadSvg(p) +
      `</g>`;
    // Grant's sleeve reaching around Lex (behind her)
    s += `<path d="M474 676C528 662 588 674 636 702C682 730 716 770 736 814L698 840C676 798 644 766 602 748C562 730 518 726 482 732Z" fill="url(#${p}Khaki)" stroke="${INK}" stroke-width="9" stroke-linejoin="round"/>` +
      `<path d="M588 702C638 726 680 762 706 810" fill="none" stroke="#6f5633" stroke-width="6" stroke-linecap="round" opacity="0.7"/>`;
    // blanket tucked around both children
    s += `<path d="M392 1088C374 986 380 884 418 814C442 776 482 782 490 834C500 888 534 902 570 886C594 872 600 832 584 786C568 738 604 708 658 712C732 718 794 770 824 850C848 914 854 1004 844 1088Z" fill="url(#eBlanket)" stroke="${INK}" stroke-width="9" stroke-linejoin="round"/>` +
      `<path d="M418 814C442 776 482 782 490 834M584 786C568 738 604 708 658 712C732 718 792 770 820 848" fill="none" stroke="#fff3c9" stroke-width="6" stroke-linecap="round" opacity="0.8"/>` +
      `<path d="M470 850C520 892 592 930 664 952M470 962C522 990 584 1012 646 1028M684 768C728 812 758 876 770 954" fill="none" stroke="#6f5633" stroke-width="6" stroke-linecap="round" opacity="0.45"/>` +
      `<path d="M488 906C544 946 618 974 696 986" fill="none" stroke="#ffd166" stroke-width="4" stroke-linecap="round" opacity="0.65"/>`;
    // Lex — asleep against Grant's shoulder, face fully visible above the blanket
    s += `<g transform="translate(634 620) rotate(-10)">` +
      `<path d="M-74 62C-62 40 -30 30 2 30C36 30 68 42 82 64L88 88L-82 88Z" fill="#a52f24" stroke="${INK}" stroke-width="8" stroke-linejoin="round"/>` +
      `<path d="M-62 44C-58 2 -34 -32 2 -36C40 -40 70 -14 72 22C74 50 64 78 46 100L-54 100C-68 80 -68 64 -62 44Z" fill="#4a3322" stroke="${INK}" stroke-width="8" stroke-linejoin="round"/>` +
      `<path d="M-50 40C-46 4 -24 -24 8 -26C38 -28 58 -6 60 22C62 46 52 70 40 88L-44 88C-54 70 -54 58 -50 40Z" fill="#e6b58d" stroke="${INK}" stroke-width="7" stroke-linejoin="round"/>` +
      `<path d="M-46 16C-32 44 -16 64 -2 82C12 64 28 48 48 36C36 10 10 -8 -18 -2C-30 0 -40 6 -46 16Z" fill="#553a26" stroke="${INK}" stroke-width="6" stroke-linejoin="round"/>` +
      `<path d="M-46 26C-58 48 -62 78 -56 104C-46 82 -38 60 -32 42Z" fill="#4a3322" stroke="${INK}" stroke-width="6" stroke-linejoin="round"/>` +
      `<path d="M50 24C62 44 68 74 62 102C52 82 46 60 42 42Z" fill="#4a3322" stroke="${INK}" stroke-width="6" stroke-linejoin="round"/>` +
      // sleeping face
      `<path d="M-30 42C-23 35 -12 35 -5 42M14 40C21 33 32 33 39 40" fill="none" stroke="${INK}" stroke-width="6" stroke-linecap="round"/>` +
      `<path d="M-8 58C-1 66 10 66 17 58" fill="none" stroke="${INK}" stroke-width="5" stroke-linecap="round"/>` +
      `<ellipse cx="-38" cy="60" rx="14" ry="8.5" fill="#e0856a" opacity="0.55"/><ellipse cx="46" cy="58" rx="14" ry="8.5" fill="#e0856a" opacity="0.55"/>` +
      `<path d="M-16 46C-11 44 -6 44 -2 46M22 44C27 42 32 42 36 44" fill="none" stroke="#7c4f39" stroke-width="3.6" stroke-linecap="round"/>` +
      `</g>`;
    // Tim — tucked in front, face and shoulders above the blanket
    s += `<g transform="translate(496 844) rotate(-12)">` +
      `<path d="M-62 52C-52 34 -26 26 2 26C32 26 58 36 68 56L74 80L-72 80Z" fill="#6f9a58" stroke="${INK}" stroke-width="8" stroke-linejoin="round"/>` +
      `<path d="M-50 38C-48 8 -28 -16 0 -20C30 -24 54 -8 58 20C60 44 52 68 40 86L-44 86C-54 68 -54 56 -50 38Z" fill="#3f2e20" stroke="${INK}" stroke-width="8" stroke-linejoin="round"/>` +
      `<path d="M-40 34C-38 6 -20 -12 4 -14C28 -16 44 0 46 22C48 42 40 60 30 76L-36 76C-44 60 -44 48 -40 34Z" fill="#e6b58d" stroke="${INK}" stroke-width="7" stroke-linejoin="round"/>` +
      `<path d="M-42 20C-32 0 -12 -12 8 -14C28 -14 44 -2 48 14C32 6 12 6 -4 12C-18 18 -28 26 -34 36Z" fill="#3f2e20" stroke="${INK}" stroke-width="6" stroke-linejoin="round"/>` +
      `<path d="M-24 40C-17 33 -8 33 -1 40M14 38C21 31 30 31 37 38" fill="none" stroke="${INK}" stroke-width="6" stroke-linecap="round"/>` +
      `<path d="M-2 56C4 63 13 63 19 56" fill="none" stroke="${INK}" stroke-width="5" stroke-linecap="round"/>` +
      `<ellipse cx="-28" cy="56" rx="13" ry="8" fill="#e0856a" opacity="0.6"/><ellipse cx="40" cy="54" rx="13" ry="8" fill="#e0856a" opacity="0.6"/>` +
      `</g>`;
    // toy dinosaur on the blanket + a small hand clutching the blanket
    s += toyDino(646, 908, 1.12, '#6f9a58');
    s += `<g transform="translate(566 938) rotate(-8)"><path d="M-22 0C-22 -12 -10 -20 4 -20C18 -20 28 -12 28 0C28 10 18 18 4 18C-10 18 -22 10 -22 0Z" fill="#e6b58d" stroke="${INK}" stroke-width="7"/><path d="M-8 -6V6M4 -8V8M15 -5V7" stroke="#7c4f39" stroke-width="4" stroke-linecap="round"/></g>`;
    // Grant's cuff emerging from behind Lex, then his hand resting on her far shoulder
    s += `<path d="M690 766L740 776L732 824L680 812Z" fill="#a9854f" stroke="${INK}" stroke-width="8" stroke-linejoin="round"/>` +
      `<path d="M692 778L736 788" stroke="#e3cc98" stroke-width="4" stroke-dasharray="6 6" opacity="0.8"/>`;
    s += `<g transform="translate(734 792) rotate(8)">` +
      `<path d="M-32 -6C-28 -26 -8 -38 14 -34C36 -30 48 -10 42 12C36 32 12 42 -10 34C-28 28 -36 12 -32 -6Z" fill="#d9a27a" stroke="${INK}" stroke-width="8" stroke-linejoin="round"/>` +
      `<g fill="none" stroke="#6e4633" stroke-width="4.4" stroke-linecap="round"><path d="M-12 -22C-2 -12 4 2 0 18M8 -26C18 -14 22 2 16 20M-24 -8C-18 4 -8 16 6 22"/></g>` +
      `</g>`;
    // Grant's left hand holding the footprint rubbing
    s += footprintPaper(108, 880, -9, 0.96, 'dawn');
    s += `<g transform="translate(138 914)">` +
      `<path d="M-6 26C-14 10 -4 -8 16 -14C36 -20 54 -8 58 10C60 28 46 44 26 46C10 48 -2 40 -6 26Z" fill="#d9a27a" stroke="${INK}" stroke-width="8" stroke-linejoin="round"/>` +
      `<g fill="none" stroke="#6e4633" stroke-width="4.4" stroke-linecap="round"><path d="M8 2C20 8 28 22 24 38M24 -4C36 6 42 22 36 38M0 16C8 28 20 38 34 40"/></g>` +
      `</g>`;
    // warm rim / light and happy little accents
    s += `<g fill="#ffe7a8" opacity="0.85"><circle cx="800" cy="760" r="4"/><circle cx="752" cy="700" r="3"/><circle cx="838" cy="840" r="2.6"/><circle cx="716" cy="682" r="2.4"/></g>`;
    s += `<g fill="none" stroke="#ffd166" stroke-width="3" opacity="0.55" stroke-linecap="round"><path d="M760 650C780 640 800 640 820 648"/></g>`;
  } else {
    // survivor: grey-blue rain, Grant alone at the rail; kids safe with crew in the cabin doorway
    s += `<circle cx="520" cy="640" r="300" fill="url(#eMist)" opacity="0.7"/>`;
    // cabin doorway on the right: a crew member leads the two kids inside (safe, warm — not with him)
    s += `<g>` +
      `<path d="M704 1010V704C704 658 730 628 772 622C818 616 850 648 856 694V1010Z" fill="#0b1816" stroke="${INK}" stroke-width="9"/>` +
      `<path d="M728 1010V716C728 682 748 656 780 650C814 644 838 668 842 700V1010Z" fill="#ffb347"/>` +
      `<path d="M728 1010V716C728 682 748 656 780 650C814 644 838 668 842 700V1010Z" fill="url(#eWarm)" opacity="0.82"/>` +
      `<path d="M728 1010V716C728 682 748 656 780 650C814 644 838 668 842 700V1010Z" fill="none" stroke="#ffe7a8" stroke-width="4" opacity="0.7"/>` +
      // crew member silhouette (cap, tall) holding the kids' hands
      `<g fill="#16241f" stroke="#07110d" stroke-width="5" stroke-linejoin="round">` +
      `<path d="M810 1010V820C810 792 824 772 846 770C868 768 882 790 882 820V1010Z"/>` +
      `<circle cx="846" cy="748" r="25"/>` +
      `<path d="M818 736C820 718 834 706 852 708C868 710 878 724 878 738Z"/>` +
      `<path d="M818 800C800 806 784 822 772 846L790 860C800 842 814 830 832 826Z"/>` +
      `</g>` +
      // the two kids, hand in hand, stepping in out of the rain
      `<g fill="#16241f" stroke="#07110d" stroke-width="5" stroke-linejoin="round">` +
      `<path d="M772 1010V902C772 880 784 864 800 864C816 864 828 880 828 902V1010Z"/><circle cx="800" cy="842" r="19"/>` +
      `<path d="M782 830C784 818 794 810 806 812C818 814 826 824 826 836C818 830 806 828 796 834Z"/>` +
      `<path d="M742 1010V930C742 912 752 900 766 900C780 900 790 912 790 930V1010Z"/><circle cx="766" cy="880" r="16"/>` +
      `<path d="M750 872C752 862 760 856 770 858C780 860 786 868 786 878C780 872 770 872 762 876Z"/>` +
      `<path d="M786 938L772 918" stroke="#16241f" stroke-width="10" stroke-linecap="round"/>` +
      `</g>` +
      // warm rim + light spill on the wet deck
      `<g fill="none" stroke="#ffe7a8" stroke-width="3.4" stroke-linecap="round" opacity="0.8"><path d="M862 850C868 890 870 936 870 976M818 850C822 890 824 930 824 964M776 906C778 936 780 966 780 992"/></g>` +
      `<path d="M728 1010H860L900 1140H690Z" fill="#ffb347" opacity="0.24" filter="url(#eBlur)"/>` +
      `</g>`;
    // Grant alone, looking back toward the island (slight turn)
    s += `<g transform="translate(338 566) rotate(-5) scale(1.13)">` +
      `<g transform="translate(-150 -10) rotate(-14)"><path d="M-14 280L6 60L26 60L6 282Z" fill="#8a5a32" stroke="${INK}" stroke-width="8"/><path d="M-52 54C-28 34 4 36 28 54L20 78C0 62 -24 62 -44 76Z" fill="url(#${p}Steel)" stroke="${INK}" stroke-width="8" stroke-linejoin="round"/><path d="M26 48L80 30L90 56L34 74Z" fill="url(#${p}Steel)" stroke="${INK}" stroke-width="8" stroke-linejoin="round"/></g>` +
      grantBodyLocal() +
      grantHeadSvg(p) +
      `</g>`;
    // a child's blanket left on the rail + toy dinosaur sitting alone
    s += `<g transform="translate(-62 4)">` +
      `<path d="M560 896C574 846 626 818 690 818C748 818 794 846 810 892C818 916 808 944 782 956L594 962C566 950 550 922 560 896Z" fill="url(#eBlanket2)" stroke="${INK}" stroke-width="8" stroke-linejoin="round"/>` +
      `<path d="M588 902C622 862 678 846 732 850" fill="none" stroke="#fff3c9" stroke-width="5" stroke-linecap="round" opacity="0.55"/>` +
      `<path d="M614 938C640 912 678 900 716 906" fill="none" stroke="#2c2015" stroke-width="5" stroke-linecap="round" opacity="0.5"/>` +
      `</g>`;
    s += toyDino(600, 852, 1.05, '#6f9a58');
    // crumpled footprint rubbing in his hand, rain-soaked
    s += footprintPaper(206, 872, 8, 0.94, 'storm');
    s += `<g transform="translate(220 906) rotate(6)">` +
      `<path d="M-6 22C-12 8 -2 -8 16 -14C34 -18 52 -8 56 8C58 24 44 40 24 42C8 44 -2 36 -6 22Z" fill="#cf9a72" stroke="${INK}" stroke-width="8" stroke-linejoin="round"/>` +
      `<g fill="none" stroke="#5e3b2a" stroke-width="4.2" stroke-linecap="round"><path d="M8 2C20 8 28 22 24 36M24 -4C36 6 42 22 36 36M0 16C8 26 20 36 34 38"/></g>` +
      `</g>`;
    // empty shoulder emphasis: rain streaks & cool rim light
    s += `<g fill="none" stroke="#a9c2b9" stroke-width="3.4" opacity="0.65" stroke-linecap="round"><path d="M150 648C160 720 158 800 148 870M574 640C590 690 600 748 602 810"/></g>`;
    s += `<g fill="none" stroke="#c9d8d2" stroke-width="2.2" opacity="0.35" stroke-linecap="round"><path d="M380 720C392 824 388 930 376 1024M466 700C480 790 478 880 468 964"/></g>`;
    s += `<ellipse cx="250" cy="1040" rx="160" ry="14" fill="#a9c2b9" opacity="0.2" filter="url(#eBlur)"/>`;
  }
  return wrapEnding(p, tier, dawn ? 101 : 102, s);
}

/* ------------------------------------------------------------------ */
/* SATTLER — dawn: everyone aboard, trike at peace; survivor: triage   */
/* ------------------------------------------------------------------ */

function sattlerBodyLocal(): string {
  const p = 'sa';
  return (
    `<g>` +
    `<path d="M-206 58C-164 32 -96 18 -36 12L0 34L36 12C96 18 164 32 206 58L232 560L-232 560Z" fill="url(#${p}Shirt)" stroke="${INK}" stroke-width="9" stroke-linejoin="round"/>` +
    `<path d="M-34 8L0 76L34 8L52 36L36 120L0 162L-36 120L-52 36Z" fill="#d9a27a"/>` +
    `<path d="M-54 4L0 84L-40 148L-98 62L-86 20Z" fill="#e8d2a0" stroke="${INK}" stroke-width="8" stroke-linejoin="round"/>` +
    `<path d="M54 4L0 84L40 148L98 62L86 20Z" fill="#e8d2a0" stroke="${INK}" stroke-width="8" stroke-linejoin="round"/>` +
    `<path d="M-28 128L28 128L32 560L-32 560Z" fill="#d8c18b" stroke="${INK}" stroke-width="7" stroke-linejoin="round"/>` +
    `<g fill="#f4e9cf" stroke="${INK}" stroke-width="4.5"><circle cx="0" cy="200" r="9"/><circle cx="0" cy="286" r="9"/><circle cx="0" cy="372" r="9"/></g>` +
    `<path d="M-178 150L-100 136L-94 180L-170 198Z" fill="#c9b17c" stroke="${INK}" stroke-width="7" stroke-linejoin="round"/>` +
    `<path d="M-170 164L-104 152" stroke="#8b7244" stroke-width="4" stroke-dasharray="6 6" opacity="0.8"/>` +
    `<path d="M136 42C168 88 188 160 192 246" fill="none" stroke="#8b7244" stroke-width="7" stroke-linecap="round" opacity="0.8"/>` +
    `<path d="M-150 320C-166 380 -172 440 -168 500M166 330C178 386 184 444 182 500" fill="none" stroke="#8b7244" stroke-width="7" stroke-linecap="round" opacity="0.7"/>` +
    // med-bag strap + satchel at hip
    `<path d="M-92 44L-64 30L124 430L96 454Z" fill="#5a4428" stroke="${INK}" stroke-width="7" stroke-linejoin="round"/>` +
    `<path d="M-80 52L108 438" stroke="#c9a66a" stroke-width="3" stroke-dasharray="8 8" opacity="0.8"/>` +
    `<g transform="translate(118 430) rotate(8)"><rect x="0" y="0" width="112" height="96" rx="12" fill="#8a6a3a" stroke="${INK}" stroke-width="8"/><path d="M0 22H112" stroke="${INK}" stroke-width="6"/><rect x="46" y="34" width="20" height="46" rx="4" fill="#f4e9cf" stroke="${INK}" stroke-width="4"/><rect x="33" y="47" width="46" height="20" rx="4" fill="#f4e9cf" stroke="${INK}" stroke-width="4"/><circle cx="20" cy="12" r="6" fill="url(#${p}Gold)" stroke="${INK}" stroke-width="4"/><circle cx="92" cy="12" r="6" fill="url(#${p}Gold)" stroke="${INK}" stroke-width="4"/></g>` +
    `</g>`
  );
}

function buildSattler(tier: Tier): string {
  const p = 'sa';
  const dawn = tier === 'dawn';
  let s = endingBackdrop(tier, { sunX: 640, sunY: 608, island: 'right', seed: dawn ? 21 : 22 });
  if (dawn) {
    // triceratops at peace on the golden rise (left midground, clearly visible beside the sea)
    s += `<g>` +
      `<path d="M0 852C38 804 98 776 166 770C240 764 300 784 344 824L364 884L0 902Z" fill="#0b1c19"/>` +
      `<path d="M2 846C42 802 100 776 166 770C240 764 298 782 340 820" fill="none" stroke="#ffb347" stroke-width="5" opacity="0.7"/>` +
      `<g transform="translate(0 552) scale(0.69)">` +
      trikeSvg({ body: '#0b1b18', mid: '#2b463a', dark: '#040c0a', cold: '#ffd166', warm: '#ffd166', eye: '#ffd166' }) +
      `</g>` +
      // fence posts behind the trike
      `<path d="M16 774V688L28 672L40 688V774M64 774V702L76 688L88 702V774" fill="#0a1916" stroke="${INK}" stroke-width="5"/>` +
      `<path d="M16 712H88M16 742H88" stroke="#0a1512" stroke-width="6"/>` +
      `<path d="M16 694H40M76 688H88" stroke="#ffd166" stroke-width="3" opacity="0.75"/>` +
      `<ellipse cx="170" cy="822" rx="190" ry="32" fill="#ffd166" opacity="0.3" filter="url(#eBlur)"/>` +
      `<ellipse cx="120" cy="690" rx="160" ry="96" fill="url(#eWarm)" opacity="0.38"/>` +
      `</g>`;
    // warm light spill from the boat/gangway right
    s += `<circle cx="710" cy="760" r="280" fill="url(#eWarm)" opacity="0.65"/>`;
    // gangway rail from the dock toward the boat
    s += `<path d="M640 1040L900 880V940L660 1090Z" fill="url(#eRail)" stroke="${INK}" stroke-width="8" stroke-linejoin="round"/>` +
      `<path d="M648 1030L900 870" fill="none" stroke="#ffe7a8" stroke-width="4" opacity="0.6"/>` +
      `<path d="M690 1042V972M742 1010V940M794 978V908M848 946V876" stroke="${INK}" stroke-width="8"/>`;
    // Sattler supporting the wounded ranger toward the gangway
    // guard (behind Sattler's arm): bandaged head, sling, blanket
    s += `<g transform="translate(676 620) rotate(5)">` +
      // blanket over shoulders
      `<path d="M-100 108C-112 60 -84 20 -34 8C16 -4 76 14 104 56C128 92 130 170 122 240L-94 252C-106 206 -108 154 -100 108Z" fill="#a52f24" stroke="${INK}" stroke-width="9" stroke-linejoin="round"/>` +
      `<path d="M-80 66C-46 30 8 18 56 36C86 48 104 74 112 108" fill="none" stroke="#f4e9cf" stroke-width="7" opacity="0.8"/>` +
      `<path d="M-74 150C-36 128 12 126 56 146M-78 206C-38 184 16 180 62 200" fill="none" stroke="#7c211a" stroke-width="6" opacity="0.8"/>` +
      // head with bandage
      `<path d="M-58 20C-62 -28 -40 -66 2 -72C46 -78 80 -46 82 -2C84 38 62 74 28 88C0 98 -34 84 -48 58C-56 44 -58 32 -58 20Z" fill="#c8936b" stroke="${INK}" stroke-width="8" stroke-linejoin="round"/>` +
      `<path d="M-62 -8C-52 -48 -20 -72 18 -72C52 -72 78 -48 86 -16C60 -34 22 -38 -12 -28C-34 -22 -52 -12 -62 -8Z" fill="#4a3a2c" stroke="${INK}" stroke-width="7" stroke-linejoin="round"/>` +
      `<path d="M-62 -12C-36 -28 16 -32 66 -16L72 6C24 -8 -28 -6 -62 14Z" fill="#f4e9cf" stroke="${INK}" stroke-width="6" stroke-linejoin="round"/>` +
      `<path d="M40 -10L56 34" stroke="#cbb78d" stroke-width="7" stroke-linecap="round"/>` +
      `<path d="M-34 34C-26 28 -16 28 -8 34M14 34C22 28 32 28 40 34" fill="none" stroke="${INK}" stroke-width="5.5" stroke-linecap="round"/>` +
      `<path d="M-10 58C-2 66 10 66 18 58" fill="none" stroke="${INK}" stroke-width="5" stroke-linecap="round"/>` +
      // sling
      `<path d="M-92 150C-60 126 -12 120 30 136L24 172C-8 160 -46 166 -74 184Z" fill="#e8d9b8" stroke="${INK}" stroke-width="7" stroke-linejoin="round"/>` +
      `</g>`;
    // Sattler in front-left, arm around the guard
    s += `<g transform="translate(382 560) scale(1.13)">` +
      sattlerBodyLocal() +
      sattlerHeadSvg(p) +
      `</g>`;
    // Sattler's arm around the guard's back, hand on his far shoulder
    s += `<path d="M548 716C600 692 656 696 698 724C730 746 752 774 766 804L730 824C716 796 694 772 660 756C622 740 584 738 550 748Z" fill="url(#${p}Shirt)" stroke="${INK}" stroke-width="9" stroke-linejoin="round"/>` +
      `<path d="M618 714C656 734 688 760 710 794" fill="none" stroke="#8b7244" stroke-width="6" stroke-linecap="round" opacity="0.75"/>` +
      `<path d="M744 786C756 772 780 770 796 780C812 792 814 816 802 832C790 848 760 848 744 834C730 820 732 800 744 786Z" fill="#e6b58d" stroke="${INK}" stroke-width="8" stroke-linejoin="round"/>` +
      `<g fill="none" stroke="#7c4f39" stroke-width="4.2" stroke-linecap="round"><path d="M760 792C768 804 770 820 762 832M776 788C784 800 786 816 778 828"/></g>`;
    // empty med kit + bandage roll in the foreground on the deck
    s += `<g transform="translate(86 984) rotate(-4)">` +
      `<path d="M0 28C0 12 12 0 28 0H152C168 0 180 12 180 28V94C180 110 168 122 152 122H28C12 122 0 110 0 94Z" fill="#8a6a3a" stroke="${INK}" stroke-width="9"/>` +
      `<path d="M0 36H180" stroke="${INK}" stroke-width="7"/>` +
      `<path d="M72 46H108V118H72Z" fill="#0a1512" opacity="0.45"/>` +
      `<path d="M84 12V0H102V12" fill="none" stroke="${INK}" stroke-width="8"/>` +
      `<rect x="80" y="50" width="20" height="40" rx="4" fill="#f4e9cf" stroke="${INK}" stroke-width="5"/><rect x="70" y="60" width="40" height="20" rx="4" fill="#f4e9cf" stroke="${INK}" stroke-width="5"/>` +
      // open lid
      `<path d="M6 30C20 8 50 0 86 0" fill="none" stroke="${INK}" stroke-width="8" stroke-linecap="round"/>` +
      `</g>` +
      `<g transform="translate(292 1006) rotate(8)"><rect x="0" y="0" width="76" height="48" rx="22" fill="#f4e9cf" stroke="${INK}" stroke-width="7"/><path d="M18 0V48M34 0V48M52 0V48" stroke="#cbb78d" stroke-width="4"/><path d="M76 24C98 18 112 30 118 46" fill="none" stroke="#f4e9cf" stroke-width="12" stroke-linecap="round"/><path d="M76 24C98 18 112 30 118 46" fill="none" stroke="${INK}" stroke-width="3" stroke-linecap="round" opacity="0.5"/></g>`;
    // warm rim
    s += `<g fill="none" stroke="#ffe7a8" stroke-width="4" opacity="0.7" stroke-linecap="round"><path d="M694 650C722 676 740 716 744 760"/><path d="M770 648C800 692 812 752 810 820"/></g>`;
    s += `<g fill="#ffe7a8" opacity="0.85"><circle cx="780" cy="620" r="3.6"/><circle cx="836" cy="700" r="2.8"/><circle cx="748" cy="574" r="2.6"/></g>`;
  } else {
    // survivor: grey rain, Sattler with unfinished triage sheet; evacuee helped by another crew member in the misty background
    s += `<circle cx="520" cy="640" r="300" fill="url(#eMist)" opacity="0.7"/>`;
    // misty trike and fence on the rise at left (still alive, quiet)
    s += `<g opacity="0.88">` +
      `<path d="M0 852C38 804 98 776 166 770C240 764 300 784 344 824L364 884L0 902Z" fill="#0b1c19"/>` +
      `<path d="M2 846C42 802 100 776 166 770C240 764 298 782 340 820" fill="none" stroke="#a9c2b9" stroke-width="4.5" opacity="0.55"/>` +
      `<g transform="translate(0 552) scale(0.69)" opacity="0.82">` +
      trikeSvg({ body: '#0e201d', mid: '#29443e', dark: '#040c0a', cold: '#a9c2b9', warm: '#c9d8d2', eye: '#ffd166' }) +
      `</g>` +
      `<path d="M16 774V688L28 672L40 688V774M64 774V702L76 688L88 702V774" fill="#0b1916" stroke="${INK}" stroke-width="5"/>` +
      `<path d="M16 712H88M16 742H88" stroke="#0a1512" stroke-width="6"/>` +
      `<ellipse cx="150" cy="800" rx="190" ry="34" fill="#a9c2b9" opacity="0.16" filter="url(#eBlur)"/>` +
      `</g>`;
    // background: crew member supporting the bandaged evacuee up the gangway (held, safe — not lost)
    s += `<g opacity="0.92">` +
      `<path d="M650 1010L900 880V936L676 1060Z" fill="#1a2a28" stroke="${INK}" stroke-width="7" stroke-linejoin="round"/>` +
      `<g transform="translate(720 640) scale(0.72)">` +
      // helper silhouette
      `<path d="M-20 220V70C-20 36 0 14 30 12C60 10 78 34 78 70V220Z" fill="#122422" stroke="${INK}" stroke-width="7"/>` +
      `<circle cx="30" cy="-8" r="30" fill="#122422" stroke="${INK}" stroke-width="7"/>` +
      `<path d="M78 82C104 86 126 102 138 128L112 146C102 126 86 114 68 112Z" fill="#122422" stroke="${INK}" stroke-width="7"/>` +
      // evacuee (bandaged, blanket, leaning)
      `<path d="M-64 210V78C-64 46 -44 24 -14 22C16 20 36 44 36 78V210Z" fill="#6f5a34" stroke="${INK}" stroke-width="8"/>` +
      `<circle cx="-14" cy="2" r="31" fill="#a9855e" stroke="${INK}" stroke-width="8"/>` +
      `<path d="M-46 -8C-40 -36 -14 -46 10 -38C24 -34 34 -22 36 -6C16 -18 -12 -18 -32 -8Z" fill="#e8d9b8" stroke="${INK}" stroke-width="6"/>` +
      `<path d="M-46 40L-14 62L20 42" fill="none" stroke="#e8d9b8" stroke-width="12" stroke-linecap="round"/>` +
      `</g>` +
      `<g fill="#ffb347"><rect x="862" y="770" width="14" height="18" rx="2"/><rect x="882" y="780" width="12" height="16" rx="2"/></g>` +
      `</g>`;
    // dock lamp on the right
    s += `<g><path d="M846 1012V690" stroke="#0a1512" stroke-width="9"/><path d="M846 690C820 690 804 704 800 726" fill="none" stroke="#0a1512" stroke-width="8"/><path d="M788 726H828L834 756H782Z" fill="#ffd166" stroke="${INK}" stroke-width="5"/><circle cx="808" cy="756" r="110" fill="url(#eWarm)" opacity="0.75"/><path d="M808 760L778 980L840 980Z" fill="#ffb347" opacity="0.16" filter="url(#eBlur)"/></g>`;
    // Sattler in the foreground with unfinished triage sheet + empty med bag
    s += `<g transform="translate(360 572) rotate(-3) scale(1.12)">` +
      sattlerBodyLocal() +
      sattlerHeadSvg(p) +
      `</g>`;
    // triage clipboard held in front
    s += `<g transform="translate(206 862) rotate(-7)">` +
      `<path d="M0 0L156 -4L164 176L12 184L-4 168Z" fill="#d5d3c5" stroke="${INK}" stroke-width="8" stroke-linejoin="round"/>` +
      `<rect x="44" y="-16" width="70" height="30" rx="8" fill="#6f807c" stroke="${INK}" stroke-width="6"/>` +
      `<g fill="none" stroke="#3a4a47" stroke-width="4" opacity="0.8"><path d="M18 42L132 38M16 64L120 60M16 86L136 82M16 108L104 104M16 130L126 126M16 152L88 148"/></g>` +
      // names & ticks, one line left blank
      `<g fill="none" stroke="#a52f24" stroke-width="5" stroke-linecap="round"><path d="M108 38l10 10 16 -20"/><path d="M98 60l10 10 16 -20"/><path d="M86 82l10 10 16 -20"/></g>` +
      `<path d="M100 132L130 130" stroke="#a52f24" stroke-width="5" stroke-dasharray="4 6"/>` +
      `<path d="M20 158C28 150 42 150 48 158" fill="none" stroke="#3a4a47" stroke-width="4" opacity="0.7"/>` +
      `</g>`;
    s += `<g transform="translate(196 904) rotate(-5)">` +
      `<path d="M-6 24C-14 8 -4 -10 16 -16C36 -22 56 -10 60 8C62 26 46 42 26 44C10 46 -2 38 -6 24Z" fill="#e6b58d" stroke="${INK}" stroke-width="8" stroke-linejoin="round"/>` +
      `<g fill="none" stroke="#7c4f39" stroke-width="4.4" stroke-linecap="round"><path d="M8 2C20 8 28 22 24 38M24 -4C36 6 42 22 36 38M0 16C8 28 20 38 34 40"/></g>` +
      `</g>`;
    // med bag hanging at her hip, visibly empty & unclasped
    s += `<g transform="translate(560 880) rotate(10)"><path d="M0 20C0 6 10 -4 24 -4H112C126 -4 136 6 136 20V88C136 102 126 112 112 112H24C10 112 0 102 0 88Z" fill="#7a5f36" stroke="${INK}" stroke-width="8"/><path d="M0 28H136" stroke="${INK}" stroke-width="6"/><path d="M44 20C44 4 60 0 68 0C76 0 92 4 92 20" fill="none" stroke="${INK}" stroke-width="8"/><path d="M34 48L72 38L76 76L38 86Z" fill="#0a1512" opacity="0.55"/></g>`;
    // rain & cold rim light
    s += `<g fill="none" stroke="#c9d8d2" stroke-width="3.2" opacity="0.6" stroke-linecap="round"><path d="M152 660C162 736 158 820 146 888M560 660C576 720 584 790 584 866"/></g>`;
    s += `<ellipse cx="330" cy="1060" rx="200" ry="16" fill="#a9c2b9" opacity="0.16" filter="url(#eBlur)"/>`;
  }
  return wrapEnding(p, tier, dawn ? 201 : 202, s);
}

/* ------------------------------------------------------------------ */
/* MALCOLM — dawn: proof in hand; survivor: recorder lost              */
/* ------------------------------------------------------------------ */

function malcolmBodyLocal(): string {
  const p = 'ma';
  return (
    `<g>` +
    `<path d="M-214 58C-168 30 -100 14 -38 10L0 34L38 10C100 14 168 30 214 58L240 560L-240 560Z" fill="url(#${p}Leather)" stroke="${INK}" stroke-width="9" stroke-linejoin="round"/>` +
    `<path d="M-46 10L0 78L46 10L66 42L42 560L-42 560L-66 42Z" fill="#14201e" stroke="${INK}" stroke-width="7" stroke-linejoin="round"/>` +
    // chaos curve on the tee
    `<g fill="none" stroke-linecap="round"><path d="M-44 150C-16 94 40 86 58 128C76 170 24 202 -4 172C-26 148 -10 112 22 114C48 116 58 142 46 174" stroke="#ff6a3d" stroke-width="9"/><path d="M-44 150C-16 94 40 86 58 128C76 170 24 202 -4 172C-26 148 -10 112 22 114C48 116 58 142 46 174" stroke="#ffd166" stroke-width="3.4"/></g>` +
    `<g fill="#ffd166"><circle cx="26" cy="152" r="6"/><circle cx="-4" cy="190" r="4.6"/><circle cx="-30" cy="224" r="3.6"/></g>` +
    // popped collar & lapels
    `<path d="M-58 2L-94 48L-64 94L-24 50Z" fill="#2c2c36" stroke="${INK}" stroke-width="8" stroke-linejoin="round"/>` +
    `<path d="M58 2L94 48L64 94L24 50Z" fill="#2c2c36" stroke="${INK}" stroke-width="8" stroke-linejoin="round"/>` +
    `<path d="M-56 8L0 96L-42 176L-102 76L-88 26Z" fill="#30303b" stroke="${INK}" stroke-width="8" stroke-linejoin="round"/>` +
    `<path d="M56 8L0 96L42 176L102 76L88 26Z" fill="#30303b" stroke="${INK}" stroke-width="8" stroke-linejoin="round"/>` +
    `<path d="M-44 30L-4 84M44 30L4 84" fill="none" stroke="#8b9aa0" stroke-width="5" stroke-linecap="round" opacity="0.8"/>` +
    `<g fill="#c9d3cf"><circle cx="-84" cy="80" r="8"/><circle cx="84" cy="80" r="8"/><circle cx="-104" cy="140" r="7"/><circle cx="104" cy="140" r="7"/></g>` +
    // flare shell bandolier
    `<path d="M96 26L126 38L-80 520L-114 500Z" fill="#3a2a1e" stroke="${INK}" stroke-width="8" stroke-linejoin="round"/>` +
    `<g>${[0, 1, 2].map((i) => {
      const t = (i + 1) / 4;
      const x = 96 - t * 180;
      const y = 42 + t * 430;
      return `<g transform="translate(${n(x)} ${n(y)}) rotate(-34)"><rect x="-13" y="-28" width="26" height="56" rx="8" fill="#ff6a3d" stroke="${INK}" stroke-width="7"/><rect x="-13" y="-28" width="26" height="16" rx="5" fill="#c9d3cf" stroke="${INK}" stroke-width="6"/><rect x="-13" y="14" width="26" height="14" rx="5" fill="#a52f24" stroke="${INK}" stroke-width="6"/></g>`;
    }).join('')}</g>` +
    `<path d="M-150 260C-168 330 -176 410 -170 490M148 300C168 360 180 430 180 496" fill="none" stroke="#0a0d0c" stroke-width="8" stroke-linecap="round" opacity="0.9"/>` +
    `<path d="M-150 260C-160 316 -166 380 -166 446" fill="none" stroke="#4b5c59" stroke-width="5" stroke-linecap="round" opacity="0.8"/>` +
    `</g>`
  );
}

function buildMalcolm(tier: Tier): string {
  const p = 'ma';
  const dawn = tier === 'dawn';
  let s = endingBackdrop(tier, { sunX: 590, sunY: 610, island: 'left', seed: dawn ? 31 : 32 });
  if (dawn) {
    // chaos curve sweeping across the sky (his prediction came true)
    s += `<g fill="none" stroke-linecap="round">` +
      `<path d="M60 420C150 310 214 470 306 380C390 298 446 436 540 352C610 290 690 330 760 270C810 228 850 220 880 202" stroke="#ff6a3d" stroke-width="7" opacity="0.62"/>` +
      `<path d="M60 420C150 310 214 470 306 380C390 298 446 436 540 352C610 290 690 330 760 270C810 228 850 220 880 202" stroke="#ffd166" stroke-width="2.6" opacity="0.8"/>` +
      `<g fill="#ffd166"><circle cx="306" cy="380" r="6"/><circle cx="540" cy="352" r="6"/><circle cx="760" cy="270" r="5"/></g>` +
      `</g>`;
    // warm glow behind him
    s += `<circle cx="600" cy="620" r="330" fill="url(#eWarm)" opacity="0.55"/>`;
    // Malcolm
    s += `<g transform="translate(414 566) scale(1.14)">` +
      malcolmBodyLocal() +
      malcolmHeadSvg(p) +
      `</g>`;
    // right arm raised, holding the recorder up to the dawn
    s += `<g>` +
      `<path d="M556 676C602 660 650 672 682 706C706 732 718 768 720 806L678 826C670 786 650 750 618 728C590 708 556 704 526 708Z" fill="url(#${p}Leather)" stroke="${INK}" stroke-width="9" stroke-linejoin="round"/>` +
      `<path d="M612 692C646 716 670 750 682 792" fill="none" stroke="#4b5c59" stroke-width="6" stroke-linecap="round" opacity="0.85"/>` +
      `<path d="M678 808C692 794 714 792 730 804C746 816 748 840 736 856C724 872 698 872 682 858C668 844 668 822 678 808Z" fill="#cf9a72" stroke="${INK}" stroke-width="8" stroke-linejoin="round"/>` +
      `</g>`;
    s += recorder(656, 630, 10, 1.25, true);
    // glow + waveform
    s += `<circle cx="742" cy="660" r="86" fill="url(#eWarm)" opacity="0.8"/>`;
    s += `<g fill="#ffd166" opacity="0.9"><circle cx="798" cy="600" r="4"/><circle cx="824" cy="652" r="3"/><circle cx="780" cy="560" r="2.6"/><circle cx="846" cy="700" r="2.4"/></g>`;
    // left hand holding up the notebook with the prediction
    s += `<g>` +
      `<path d="M242 690C198 676 154 690 126 724C104 750 94 786 92 824L134 844C142 804 160 770 190 748C216 730 246 724 274 728Z" fill="url(#${p}Leather)" stroke="${INK}" stroke-width="9" stroke-linejoin="round"/>` +
      `<path d="M182 708C154 730 132 766 122 808" fill="none" stroke="#4b5c59" stroke-width="6" stroke-linecap="round" opacity="0.85"/>` +
      `<path d="M96 826C84 812 62 810 46 820C30 832 26 854 38 870C50 886 78 888 94 874C108 862 108 840 96 826Z" fill="#cf9a72" stroke="${INK}" stroke-width="8" stroke-linejoin="round"/>` +
      `</g>`;
    s += chaosNotes(118, 596, -10, 1.35, 'dawn');
    // coffee cup on the rail
    s += `<g transform="translate(780 868) rotate(4)"><path d="M0 0H46L40 40H8Z" fill="#f4e9cf" stroke="${INK}" stroke-width="7" stroke-linejoin="round"/><path d="M46 10C62 10 68 22 62 32C58 38 50 40 42 38" fill="none" stroke="${INK}" stroke-width="7"/><path d="M8 12H40" stroke="#c8781e" stroke-width="7"/><path d="M16 -8C12 -20 22 -24 18 -36M32 -8C28 -20 38 -24 34 -36" fill="none" stroke="#fff3c9" stroke-width="4" stroke-linecap="round" opacity="0.6"/></g>`;
    s += `<g fill="none" stroke="#ffe7a8" stroke-width="4" opacity="0.75" stroke-linecap="round"><path d="M600 640C640 668 668 710 676 760"/></g>`;
  } else {
    // survivor: rain, empty hand, lost recorder on the dock behind, wet pages flying
    s += `<circle cx="500" cy="640" r="300" fill="url(#eMist)" opacity="0.7"/>`;
    // dock edge behind with the lost recorder
    s += `<g opacity="0.95">` +
      `<path d="M690 1010H900V1060H690Z" fill="#122422" stroke="${INK}" stroke-width="7"/>` +
      `<path d="M720 1060V1110M780 1060V1116M840 1060V1120" stroke="#0a1512" stroke-width="9"/>` +
      `<g transform="translate(762 958) rotate(22)">${recorder(0, 0, 0, 0.86, false)}</g>` +
      `<circle cx="800" cy="1012" r="46" fill="url(#eMist)" opacity="0.7"/>` +
      `</g>`;
    // wet pages blown across
    s += `<g transform="translate(586 500) rotate(24)"><path d="M0 0L74 6L68 86L44 78L36 92L-6 84Z" fill="#c9cec5" stroke="${INK}" stroke-width="7" stroke-linejoin="round"/><path d="M12 22H58M10 38H54M8 54H44" stroke="#3a4a47" stroke-width="4" opacity="0.75"/><path d="M16 66C26 58 38 62 44 72" fill="none" stroke="#ff6a3d" stroke-width="4" stroke-linecap="round"/></g>` +
      `<g transform="translate(696 434) rotate(-18)"><path d="M0 0L58 4L54 68L32 62L24 74L-6 68Z" fill="#b9c2ba" stroke="${INK}" stroke-width="6" stroke-linejoin="round"/><path d="M10 20H44M8 34H40M8 48H34" stroke="#3a4a47" stroke-width="3.6" opacity="0.7"/></g>` +
      `<g transform="translate(118 642) rotate(14)"><path d="M0 0L68 8L54 80L22 74L10 88L-8 70Z" fill="#c9cec5" stroke="${INK}" stroke-width="7" stroke-linejoin="round"/><path d="M12 24H50M10 40H44M8 56H36" stroke="#3a4a47" stroke-width="4" opacity="0.7"/></g>`;
    // Malcolm, jacket collar up, staring at his empty hand / torn page
    s += `<g transform="translate(400 572) rotate(-4) scale(1.13)">` +
      malcolmBodyLocal() +
      malcolmHeadSvg(p) +
      `</g>`;
    // right arm bent up, empty palm open, rain falling into it
    s += `<g>` +
      `<path d="M548 686C598 674 650 690 684 726C708 754 720 790 722 830L678 850C670 808 650 772 618 750C590 730 556 726 524 730Z" fill="url(#${p}Leather)" stroke="${INK}" stroke-width="9" stroke-linejoin="round"/>` +
      `<path d="M614 710C648 734 672 768 684 814" fill="none" stroke="#4b5c59" stroke-width="6" stroke-linecap="round" opacity="0.85"/>` +
      `<path d="M682 826C678 802 690 780 712 772C736 764 760 776 768 798C776 820 764 842 742 850C718 858 694 848 682 826Z" fill="#cf9a72" stroke="${INK}" stroke-width="8" stroke-linejoin="round"/>` +
      `<g fill="none" stroke="#5e3b2a" stroke-width="4.4" stroke-linecap="round"><path d="M706 790C708 808 720 824 738 832M726 782C730 802 742 818 760 824M694 806C698 820 710 834 726 840"/></g>` +
      // rainwater dripping from the palm
      `<path d="M752 862L744 902M730 864L726 894" stroke="#c9d8d2" stroke-width="4" stroke-linecap="round" opacity="0.75"/>` +
      `<g fill="#e7efe4" opacity="0.8"><circle cx="744" cy="908" r="4"/><circle cx="726" cy="900" r="3"/></g>` +
      `</g>`;
    // left hand clutching a soaked, incomplete prediction page
    s += `<g>` +
      `<path d="M256 696C212 682 166 698 140 732C118 760 110 798 108 836L150 856C158 816 176 782 206 760C232 742 262 736 290 740Z" fill="url(#${p}Leather)" stroke="${INK}" stroke-width="9" stroke-linejoin="round"/>` +
      `<path d="M114 840C100 826 78 824 62 834C46 846 42 868 54 884C66 900 94 902 110 888C124 876 124 854 114 840Z" fill="#cf9a72" stroke="${INK}" stroke-width="8" stroke-linejoin="round"/>` +
      `</g>`;
    s += `<g transform="translate(118 760) rotate(10)"><path d="M0 0L106 8L98 130L66 118L54 136L-8 126Z" fill="#c9cec5" stroke="${INK}" stroke-width="8" stroke-linejoin="round"/><path d="M16 30H86M14 52H78M12 74H84M10 96H60" stroke="#3a4a47" stroke-width="4.4" opacity="0.75"/><path d="M20 112C36 96 58 96 74 112" fill="none" stroke="#ff6a3d" stroke-width="5" stroke-linecap="round"/><path d="M78 34L92 46L84 58" fill="none" stroke="#a52f24" stroke-width="4.4" stroke-linecap="round"/></g>`;
    // rain & cold rim
    s += `<g fill="none" stroke="#c9d8d2" stroke-width="3.2" opacity="0.6" stroke-linecap="round"><path d="M176 668C186 748 182 836 170 900M596 650C612 714 620 786 620 860"/></g>`;
    s += `<ellipse cx="450" cy="1050" rx="240" ry="18" fill="#a9c2b9" opacity="0.16" filter="url(#eBlur)"/>`;
  }
  return wrapEnding(p, tier, dawn ? 301 : 302, s);
}

/* ------------------------------------------------------------------ */
/* MULDOON — dawn: badge restored, trap shut; survivor: trap unset     */
/* ------------------------------------------------------------------ */

function muldoonBodyLocal(): string {
  const p = 'mu';
  return (
    `<g>` +
    `<path d="M-214 58C-168 30 -100 14 -38 10L0 34L38 10C100 14 168 30 214 58L240 560L-240 560Z" fill="url(#${p}Khaki)" stroke="${INK}" stroke-width="9" stroke-linejoin="round"/>` +
    `<path d="M-46 8L0 82L46 8L66 42L42 560L-42 560L-66 42Z" fill="#c2a66c" stroke="${INK}" stroke-width="7" stroke-linejoin="round"/>` +
    `<g fill="#e8d9b8" stroke="${INK}" stroke-width="4.5"><circle cx="0" cy="170" r="9"/><circle cx="0" cy="262" r="9"/><circle cx="0" cy="354" r="9"/></g>` +
    // vest panels
    `<path d="M-104 40C-154 74 -180 150 -190 246L-194 560L-68 560L-46 180L-44 66Z" fill="url(#${p}Vest)" stroke="${INK}" stroke-width="9" stroke-linejoin="round"/>` +
    `<path d="M104 40C154 74 180 150 190 246L194 560L68 560L46 180L44 66Z" fill="url(#${p}Vest)" stroke="${INK}" stroke-width="9" stroke-linejoin="round"/>` +
    `<path d="M-100 56L-56 32L-42 56L-84 82Z" fill="#d2b47a" stroke="${INK}" stroke-width="7" stroke-linejoin="round"/>` +
    `<path d="M100 56L56 32L42 56L84 82Z" fill="#d2b47a" stroke="${INK}" stroke-width="7" stroke-linejoin="round"/>` +
    `<path d="M-96 74C-132 116 -150 180 -158 250" fill="none" stroke="#6f9a7a" stroke-width="5" stroke-linecap="round" opacity="0.7"/>` +
    `<path d="M96 74C132 116 150 180 158 250" fill="none" stroke="#6f9a7a" stroke-width="5" stroke-linecap="round" opacity="0.7"/>` +
    // vest pocket + radio on chest
    `<path d="M-158 260H-76V340L-96 356H-158Z" fill="#243c32" stroke="${INK}" stroke-width="7" stroke-linejoin="round"/>` +
    `<path d="M-162 254H-72V288L-116 298L-160 288Z" fill="#334c3f" stroke="${INK}" stroke-width="7" stroke-linejoin="round"/>` +
    `<circle cx="-116" cy="288" r="8" fill="url(#${p}Gold)" stroke="${INK}" stroke-width="4.5"/>` +
    `<g transform="translate(-130 168)"><rect x="0" y="0" width="48" height="64" rx="8" fill="#1c2b28" stroke="${INK}" stroke-width="7"/><path d="M14 0L6 -66L20 -68L26 0Z" fill="#3a3f3c" stroke="${INK}" stroke-width="6"/><circle cx="22" cy="22" r="7" fill="#e24a32"/><circle cx="22" cy="22" r="17" fill="#e24a32" opacity="0.32"/><path d="M12 40H38M12 50H32" stroke="#6f9892" stroke-width="5" stroke-linecap="round"/></g>` +
    // bandolier with darts
    `<path d="M96 28L128 40L-72 520L-106 500Z" fill="#3a2a1e" stroke="${INK}" stroke-width="8" stroke-linejoin="round"/>` +
    `<g>${[0, 1, 2, 3].map((i) => {
      const t = (i + 0.8) / 4.6;
      const x = 96 - t * 170;
      const y = 42 + t * 440;
      return `<g transform="translate(${n(x)} ${n(y)}) rotate(-36)"><rect x="-12" y="-20" width="24" height="40" rx="7" fill="#c9d3cf" stroke="${INK}" stroke-width="6.5"/><rect x="-12" y="-20" width="24" height="14" rx="5" fill="#ffd166" stroke="${INK}" stroke-width="5.5"/><path d="M0 20V34" stroke="${INK}" stroke-width="6"/><path d="M-9 30L0 42L9 30" fill="none" stroke="#e24a32" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/></g>`;
    }).join('')}</g>` +
    `<path d="M-150 280C-170 350 -178 430 -172 510M160 300C176 366 184 436 184 500" fill="none" stroke="#5e5636" stroke-width="7" stroke-linecap="round" opacity="0.8"/>` +
    `</g>`
  );
}

function buildMuldoon(tier: Tier): string {
  const p = 'mu';
  const dawn = tier === 'dawn';
  let s = endingBackdrop(tier, { sunX: 320, sunY: 612, island: 'right', seed: dawn ? 41 : 42 });
  if (dawn) {
    // warm dawn on the left
    s += `<circle cx="330" cy="640" r="360" fill="url(#eWarm)" opacity="0.62"/>`;
    // distant perimeter fence & a raptor watching from beyond it (alive, held back by the closed trap & dawn)
    s += `<g>` +
      `<path d="M560 660V612M596 656V608M632 652V604M668 648V600M704 646V598M740 644V596" stroke="#07110d" stroke-width="6"/>` +
      `<path d="M556 624L744 606M556 646L744 630" stroke="#07110d" stroke-width="4"/>` +
      `<g transform="translate(636 606) scale(0.5)">` +
      `<path d="M22 122C32 110 48 102 66 98C82 94 98 92 112 86C126 78 142 72 160 72C178 72 194 82 208 92C220 102 236 108 258 110C286 112 312 100 342 98C372 96 400 100 428 108C452 114 474 104 502 88C536 70 578 46 616 26C580 68 540 108 496 136C480 148 462 158 440 160C414 162 390 172 364 182C334 194 304 200 280 198C262 196 248 184 236 170C226 160 216 152 204 148C190 158 168 168 144 174C122 180 98 180 84 172C74 166 76 154 88 148C102 142 122 144 144 148C162 150 182 150 198 146C210 144 220 140 228 134C204 128 178 128 152 130C120 132 84 134 54 130C40 128 28 126 22 122Z" fill="#0b1a17"/>` +
      `<path d="M122 92C134 82 152 80 166 86C154 96 136 98 122 92Z" fill="#ffd166"/><circle cx="142" cy="90" r="14" fill="url(#raptorEyeGlow)"/>` +
      `</g>` +
      `<path d="M560 660L900 646" stroke="#ffd166" stroke-width="3" opacity="0.5"/>` +
      `</g>`;
    // Muldoon at the rail, pinning his badge back on (warm light)
    s += `<g transform="translate(430 560) scale(1.14)">` +
      // slung rifle behind his shoulder
      `<g transform="translate(130 60) rotate(22)"><path d="M-6 30L-16 270L14 272L18 30Z" fill="#6a4a2c" stroke="${INK}" stroke-width="8"/><path d="M-4 40L-22 300L12 302L22 44Z" fill="url(#${p}Steel)" stroke="${INK}" stroke-width="7"/><rect x="-22" y="74" width="56" height="20" rx="8" fill="url(#${p}Steel)" stroke="${INK}" stroke-width="6"/><circle cx="24" cy="68" r="12" fill="#16211f" stroke="${INK}" stroke-width="5"/><circle cx="24" cy="68" r="6" fill="#ffd166"/></g>` +
      muldoonBodyLocal() +
      muldoonHeadSvg(p) +
      `</g>`;
    // right hand raising the badge to his chest; left hand holding the badge cloth
    s += `<g>` +
      `<path d="M614 690C660 684 706 704 732 742C750 768 758 800 758 834L716 852C710 814 692 780 662 760C634 742 602 738 574 744Z" fill="url(#${p}Khaki)" stroke="${INK}" stroke-width="9" stroke-linejoin="round"/>` +
      `<path d="M648 702C682 726 706 762 718 806" fill="none" stroke="#6f5633" stroke-width="6" stroke-linecap="round" opacity="0.8"/>` +
      `<path d="M724 838C716 818 724 796 744 786C766 776 790 784 800 804C810 824 802 846 782 858C760 870 734 860 724 838Z" fill="#c8936b" stroke="${INK}" stroke-width="8" stroke-linejoin="round"/>` +
      `<g fill="none" stroke="#5a3826" stroke-width="4.4" stroke-linecap="round"><path d="M746 798C750 814 762 828 780 834M766 790C772 806 784 818 800 822"/></g>` +
      `</g>`;
    s += rangerBadge(752, 780, 1.02, true);
    s += `<circle cx="752" cy="782" r="86" fill="url(#eWarm)" opacity="0.85"/>`;
    // the last trap: snapped shut on the deck in the foreground (left)
    s += `<ellipse cx="206" cy="1046" rx="156" ry="18" fill="#030806" opacity="0.62" filter="url(#eBlur)"/>`;
    s += `<g transform="translate(82 894) scale(1.18)">` +
      jawTrap(96, 44, 0.98, true, 'dawn') +
      `</g>`;
    s += `<g fill="none" stroke="#ffd166" stroke-width="3" opacity="0.7" stroke-linecap="round"><path d="M124 944C142 918 170 900 200 892"/></g>`;
    // coffee mug on the rail: Hammond's gesture
    s += `<g transform="translate(804 880) rotate(5)"><path d="M0 0H44L38 40H8Z" fill="#f4e9cf" stroke="${INK}" stroke-width="7" stroke-linejoin="round"/><path d="M44 10C60 10 66 22 60 32C56 38 48 40 40 38" fill="none" stroke="${INK}" stroke-width="7"/><path d="M8 12H38" stroke="#c8781e" stroke-width="7"/><path d="M14 -8C10 -20 20 -24 16 -36M30 -8C26 -20 36 -24 32 -36" fill="none" stroke="#fff3c9" stroke-width="4" stroke-linecap="round" opacity="0.6"/></g>`;
    s += `<g fill="#ffe7a8" opacity="0.85"><circle cx="686" cy="620" r="3.6"/><circle cx="844" cy="740" r="3"/><circle cx="628" cy="650" r="2.6"/></g>`;
    s += `<g fill="none" stroke="#ffe7a8" stroke-width="4" opacity="0.75" stroke-linecap="round"><path d="M662 650C696 680 718 722 724 768"/></g>`;
  } else {
    // survivor: grey rain, trap still open in his hands, red alarm & watching eyes on the island
    s += `<circle cx="430" cy="640" r="300" fill="url(#eMist)" opacity="0.7"/>`;
    // island fence with red alarm glow & two raptor eyes beyond (alive, not caught)
    s += `<g>` +
      `<path d="M540 668V600M578 664V596M616 660V592M654 656V588M692 654V586M730 652V584M768 650V582" stroke="#07110d" stroke-width="7"/>` +
      `<path d="M536 612L772 594M536 638L772 618" stroke="#07110d" stroke-width="5"/>` +
      `<circle cx="700" cy="606" r="8" fill="#ff6a4a"/><circle cx="700" cy="606" r="58" fill="url(#eWarm)" opacity="0.7"/><circle cx="700" cy="606" r="58" fill="#e24a32" opacity="0.25"/>` +
      `<g transform="translate(598 632)">` +
      `<path d="M-44 0C-30 -14 -8 -16 8 -8C20 -2 26 4 30 10C14 12 -4 12 -20 8C-30 6 -38 4 -44 0Z" fill="#040c0a"/>` +
      `<ellipse cx="-16" cy="2" rx="10" ry="6" fill="#ffd166"/><ellipse cx="-16" cy="2" rx="3.4" ry="5.6" fill="#07110d"/><circle cx="-19" cy="0" r="1.8" fill="#fff9e9"/>` +
      `<ellipse cx="10" cy="4" rx="9" ry="5.4" fill="#ffd166"/><ellipse cx="10" cy="4" rx="3.2" ry="5.2" fill="#07110d"/><circle cx="8" cy="2" r="1.6" fill="#fff9e9"/>` +
      `<circle cx="-4" cy="4" r="44" fill="url(#raptorEyeGlow)" opacity="0.7"/>` +
      `</g>` +
      `</g>`;
    // Muldoon in the rain, holding the unset trap mechanism / open jaws
    s += `<g transform="translate(408 566) rotate(-3) scale(1.13)">` +
      `<g transform="translate(130 60) rotate(22)"><path d="M-6 30L-16 270L14 272L18 30Z" fill="#6a4a2c" stroke="${INK}" stroke-width="8"/><path d="M-4 40L-22 300L12 302L22 44Z" fill="url(#${p}Steel)" stroke="${INK}" stroke-width="7"/><rect x="-22" y="74" width="56" height="20" rx="8" fill="url(#${p}Steel)" stroke="${INK}" stroke-width="6"/><circle cx="24" cy="68" r="12" fill="#16211f" stroke="${INK}" stroke-width="5"/><circle cx="24" cy="68" r="6" fill="#ffd166"/></g>` +
      muldoonBodyLocal() +
      muldoonHeadSvg(p) +
      `</g>`;
    // both hands holding the open trap at chest height
    s += `<g>` +
      `<path d="M230 700C196 692 158 708 134 740C116 764 108 794 108 828L150 846C156 812 172 780 198 760C222 742 250 736 276 740Z" fill="url(#${p}Khaki)" stroke="${INK}" stroke-width="9" stroke-linejoin="round"/>` +
      `<path d="M604 696C650 686 698 704 726 742C746 768 756 800 756 834L714 852C708 814 690 780 660 760C632 742 600 738 572 744Z" fill="url(#${p}Khaki)" stroke="${INK}" stroke-width="9" stroke-linejoin="round"/>` +
      `<path d="M648 706C682 730 706 766 718 810" fill="none" stroke="#6f5633" stroke-width="6" stroke-linecap="round" opacity="0.8"/>` +
      `<path d="M144 832C130 818 108 816 92 826C76 838 72 862 86 878C100 894 128 894 144 880C158 868 156 846 144 832Z" fill="#2b2a22" stroke="${INK}" stroke-width="8" stroke-linejoin="round"/>` +
      `<path d="M716 846C704 830 682 826 664 836C646 848 642 872 656 888C670 904 700 904 716 890C730 878 728 858 716 846Z" fill="#2b2a22" stroke="${INK}" stroke-width="8" stroke-linejoin="round"/>` +
      `</g>`;
    // the unset trap, jaws agape, in his hands
    s += `<g transform="translate(286 806) rotate(-4) scale(0.98)">` +
      jawTrap(96, 36, 0.92, false, 'storm') +
      `</g>`;
    s += `<path d="M330 1010C360 1060 430 1090 520 1070C560 1060 590 1040 612 1014" fill="none" stroke="#3c504d" stroke-width="9" stroke-dasharray="14 9" stroke-linecap="round"/>`;
    // badge, dull, tucked at his belt / in his hand
    s += `<g transform="translate(566 1000) rotate(12)" opacity="0.85">` + rangerBadge(0, 0, 0.72, false) + `</g>`;
    // rain & cold rim
    s += `<g fill="none" stroke="#c9d8d2" stroke-width="3.2" opacity="0.6" stroke-linecap="round"><path d="M150 664C160 740 156 824 144 892M580 660C598 722 606 794 606 864"/></g>`;
    s += `<ellipse cx="450" cy="1080" rx="260" ry="18" fill="#a9c2b9" opacity="0.16" filter="url(#eBlur)"/>`;
  }
  return wrapEnding(p, tier, dawn ? 401 : 402, s);
}

/* ------------------------------------------------------------------ */
/* Public API                                                          */
/* ------------------------------------------------------------------ */

export function buildEnding(char: CharKey, tier: Tier): string {
  switch (char) {
    case 'grant':
      return buildGrant(tier);
    case 'sattler':
      return buildSattler(tier);
    case 'malcolm':
      return buildMalcolm(tier);
    case 'muldoon':
      return buildMuldoon(tier);
  }
}

export function endingUrls(): Record<CharKey, Record<Tier, string>> {
  return {
    grant: { dawn: buildEnding('grant', 'dawn'), survivor: buildEnding('grant', 'survivor') },
    sattler: { dawn: buildEnding('sattler', 'dawn'), survivor: buildEnding('sattler', 'survivor') },
    malcolm: { dawn: buildEnding('malcolm', 'dawn'), survivor: buildEnding('malcolm', 'survivor') },
    muldoon: { dawn: buildEnding('muldoon', 'dawn'), survivor: buildEnding('muldoon', 'survivor') },
  };
}
