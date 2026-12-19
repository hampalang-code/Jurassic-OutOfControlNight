/**
 * Original wordmark, emblem, archive-tape icon and favicon.
 * No official Jurassic Park logo / skeleton / circle badge is referenced:
 * the mark is a storm-clawed ranger shield built around a watchful T-Rex eye.
 */
import { FONTS as F, PALETTE as P, svgToDataUrl } from '../tokens';
import { clawSlashes, esc, fontAttr, n } from './kit';

/* ------------------------------------------------------------------ */
/* Wordmark                                                            */
/* ------------------------------------------------------------------ */

function wearMask(id: string): string {
  // Sparse print-wear scratches & flecks cut out of the lettering. Kept light
  // so the Chinese title stays fully legible at 844px viewport width.
  const scratches: [number, number, number, number][] = [
    [96, 88, 58, 15], [148, 126, 42, 10], [230, 76, 66, 13], [300, 142, 46, 9],
    [368, 96, 54, 12], [424, 132, 38, 8], [502, 82, 62, 13], [560, 140, 52, 10],
    [610, 108, 48, 11], [688, 84, 66, 12], [742, 138, 44, 9], [806, 102, 52, 12],
    [214, 150, 34, 7], [640, 152, 36, 7], [850, 120, 28, 8], [80, 120, 30, 7],
  ];
  const flecks: [number, number, number][] = [
    [118, 104, 2.4], [176, 86, 1.8], [258, 136, 2.6], [322, 102, 2], [392, 126, 2.2],
    [446, 92, 1.8], [488, 130, 2.4], [536, 82, 2], [584, 124, 2.6], [632, 96, 2],
    [668, 144, 2.4], [716, 100, 1.8], [772, 128, 2.6], [828, 90, 2.2], [860, 142, 2],
    [152, 140, 1.7], [360, 78, 1.8], [598, 62, 1.8], [700, 60, 1.6], [246, 64, 1.6],
  ];
  return (
    `<mask id="${id}" maskUnits="userSpaceOnUse" x="0" y="0" width="900" height="240">` +
    `<rect width="900" height="240" fill="#fff"/>` +
    `<g fill="#000">` +
    scratches.map(([x, y, w, h]) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${n(h / 2)}" transform="rotate(-9 ${x} ${y})"/>`).join('') +
    flecks.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}"/>`).join('') +
    `</g></mask>`
  );
}

export function buildLogoSvg(): string {
  const cn = F.cnDisplay;
  const en = F.enDisplay;
  const t1 = '侏罗纪公园';
  const t2 = '失控之夜';
  const enT = 'JURASSIC PARK: NIGHTFALL';

  const defs =
    `<defs>` +
    `<linearGradient id="lgCream" x1="0" y1="0" x2="0" y2="1">` +
    `<stop offset="0" stop-color="#fff9e9"/><stop offset="0.42" stop-color="#f7ecd2"/><stop offset="0.78" stop-color="#ecd7ab"/><stop offset="1" stop-color="#c9a568"/>` +
    `</linearGradient>` +
    `<linearGradient id="lgGold" x1="0" y1="0" x2="0" y2="1">` +
    `<stop offset="0" stop-color="#fff6d4"/><stop offset="0.3" stop-color="#ffd166"/><stop offset="0.58" stop-color="#f2b33d"/><stop offset="0.82" stop-color="#e88a2b"/><stop offset="1" stop-color="#c06a1c"/>` +
    `</linearGradient>` +
    `<linearGradient id="lgEmber" x1="0" y1="0" x2="0" y2="1">` +
    `<stop offset="0" stop-color="#ffcf6a"/><stop offset="0.55" stop-color="#ff8a3c"/><stop offset="1" stop-color="#e24a32"/>` +
    `</linearGradient>` +
    `<linearGradient id="lgSlash" x1="0" y1="0" x2="1" y2="0.6">` +
    `<stop offset="0" stop-color="#e24a32" stop-opacity="0.05"/><stop offset="0.35" stop-color="#e24a32" stop-opacity="0.85"/><stop offset="0.82" stop-color="#ff8a3c" stop-opacity="0.9"/><stop offset="1" stop-color="#ffd166" stop-opacity="0.2"/>` +
    `</linearGradient>` +
    `<radialGradient id="lgGlow" cx="50%" cy="50%" r="50%">` +
    `<stop offset="0" stop-color="#ffb347" stop-opacity="0.34"/><stop offset="0.55" stop-color="#e24a32" stop-opacity="0.14"/><stop offset="1" stop-color="#e24a32" stop-opacity="0"/>` +
    `</radialGradient>` +
    `<pattern id="lgDots" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(24)">` +
    `<circle cx="2" cy="2" r="1.15" fill="#8a4a12" opacity="0.55"/>` +
    `</pattern>` +
    `<filter id="lgShadow" x="-10%" y="-20%" width="120%" height="150%"><feDropShadow dx="0" dy="7" stdDeviation="7" flood-color="#030806" flood-opacity="0.62"/></filter>` +
    `<filter id="lgGlowF" x="-30%" y="-40%" width="160%" height="180%"><feGaussianBlur stdDeviation="10"/></filter>` +
    wearMask('lgWear') +
    `</defs>`;

  // Storm-claw rake marks peeking out from behind the night half of the title.
  const slashes =
    `<g transform="translate(624 -22) rotate(14)">` +
    clawSlashes(0, 0, 336, 27, 0, 'url(#lgSlash)', 0.85, 21) +
    `</g>` +
    `<g transform="translate(296 188) rotate(-3)">` +
    `<path d="M0 0Q62 -3 126 0Q64 7 0 6Z" fill="url(#lgSlash)" opacity="0.42"/>` +
    `</g>`;

  // Tiny eye mark used as a diamond ornament in the eyebrow rules.
  const eyeMark = (x: number, y: number, s: number, flip = 1) =>
    `<g transform="translate(${x} ${y}) scale(${flip * s} ${s})">` +
    `<path d="M-17 0Q-8 -9 4 -6Q13 -3 18 0Q9 8 -3 6Q-11 4 -17 0Z" fill="#ffd166" stroke="#07110d" stroke-width="2.4"/>` +
    `<ellipse cx="1" cy="0" rx="2.8" ry="6" fill="#07110d"/><circle cx="0" cy="-2" r="1.4" fill="#fff9e9"/>` +
    `<path d="M-20 -7Q-4 -15 14 -10" fill="none" stroke="#f2b33d" stroke-width="3" stroke-linecap="round"/>` +
    `</g>`;

  const eyebrow =
    `<g>` +
    `<path d="M60 30H236" stroke="#f2b33d" stroke-width="1.6" opacity="0.5"/>` +
    `<path d="M664 30H840" stroke="#f2b33d" stroke-width="1.6" opacity="0.5"/>` +
    `<path d="M236 30l8-5v10z" fill="#f2b33d" opacity="0.8"/><path d="M664 30l-8-5v10z" fill="#f2b33d" opacity="0.8"/>` +
    eyeMark(268, 30, 0.64, 1) +
    `<text x="450" y="35.5" text-anchor="middle" ${fontAttr(F.enBody)} font-size="17" font-weight="700" letter-spacing="6" fill="#f2b33d">NUBLAR ISLAND <tspan fill="#ff8a3c">·</tspan> 1993</text>` +
    eyeMark(632, 30, 0.64, -1) +
    `</g>`;

  const titleBlock =
    `<g mask="url(#lgWear)" filter="url(#lgShadow)">` +
    // extrusion / misregistration underlay
    `<g transform="translate(5 6)" fill="#a52f24" stroke="#07110d" stroke-width="12" stroke-linejoin="round" paint-order="stroke">` +
    `<text x="220" y="146" text-anchor="middle" ${fontAttr(cn)} font-size="72" font-weight="900" letter-spacing="6">${t1}</text>` +
    `<text x="439" y="146" text-anchor="middle" ${fontAttr(cn)} font-size="72" font-weight="900">：</text>` +
    `<text x="674" y="148" text-anchor="middle" ${fontAttr(cn)} font-size="92" font-weight="900" letter-spacing="10">${t2}</text>` +
    `</g>` +
    // main title
    `<g stroke="#07110d" stroke-linejoin="round" paint-order="stroke">` +
    `<text x="220" y="146" text-anchor="middle" ${fontAttr(cn)} font-size="72" font-weight="900" letter-spacing="6" fill="url(#lgCream)" stroke-width="11">${t1}</text>` +
    `<text x="439" y="146" text-anchor="middle" ${fontAttr(cn)} font-size="72" font-weight="900" fill="url(#lgGold)" stroke-width="11">：</text>` +
    `<text x="674" y="148" text-anchor="middle" ${fontAttr(cn)} font-size="92" font-weight="900" letter-spacing="10" fill="url(#lgGold)" stroke-width="13">${t2}</text>` +
    `</g>` +
    // screen-print halftone shading on the title faces
    `<g fill="url(#lgDots)" opacity="0.75">` +
    `<text x="220" y="146" text-anchor="middle" ${fontAttr(cn)} font-size="72" font-weight="900" letter-spacing="6">${t1}</text>` +
    `<text x="674" y="148" text-anchor="middle" ${fontAttr(cn)} font-size="92" font-weight="900" letter-spacing="10">${t2}</text>` +
    `</g>` +
    // hot rim highlight along the top of the gold half
    `<g fill="none" stroke="#fff6d4" stroke-width="1.8" opacity="0.55" stroke-linejoin="round">` +
    `<text x="674" y="145.6" text-anchor="middle" ${fontAttr(cn)} font-size="92" font-weight="900" letter-spacing="10" stroke-dasharray="34 180 26 140 46 210">${t2}</text>` +
    `</g>` +
    `</g>`;

  const english =
    `<g>` +
    `<path d="M42 196H108" stroke="#f2b33d" stroke-width="1.8" opacity="0.65"/>` +
    `<path d="M792 196H858" stroke="#f2b33d" stroke-width="1.8" opacity="0.65"/>` +
    `<path d="M108 196l9-5.5v11z" fill="#f2b33d"/><path d="M792 196l-9-5.5v11z" fill="#f2b33d"/>` +
    `<g filter="url(#lgGlowF)" opacity="0.55"><text x="450" y="203" text-anchor="middle" ${fontAttr(en)} font-size="27" font-weight="700" letter-spacing="9" fill="#ff8a3c">${esc(enT)}</text></g>` +
    `<g transform="translate(3 4)" fill="#07110d" opacity="0.8"><text x="450" y="203" text-anchor="middle" ${fontAttr(en)} font-size="27" font-weight="700" letter-spacing="9">${esc(enT)}</text></g>` +
    `<text x="450" y="203" text-anchor="middle" ${fontAttr(en)} font-size="27" font-weight="700" letter-spacing="9" fill="url(#lgCream)" stroke="#07110d" stroke-width="5" stroke-linejoin="round" paint-order="stroke">${esc(enT)}</text>` +
    `<text x="450" y="203" text-anchor="middle" ${fontAttr(en)} font-size="27" font-weight="700" letter-spacing="9" fill="url(#lgGold)" opacity="0.92">${esc(enT)}</text>` +
    `</g>`;

  const bottomOrnament =
    `<g opacity="0.85">` +
    `<path d="M356 222H426" stroke="#f2b33d" stroke-width="1.4" opacity="0.55"/>` +
    `<path d="M474 222H544" stroke="#f2b33d" stroke-width="1.4" opacity="0.55"/>` +
    `<path d="M450 216l7 6-7 6-7-6z" fill="#f2b33d"/>` +
    `<path d="M434 222h-12M466 222h12" stroke="#ff8a3c" stroke-width="2.6" stroke-linecap="round"/>` +
    `</g>`;

  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 900 232" width="900" height="232" role="img" aria-label="侏罗纪公园：失控之夜 JURASSIC PARK: NIGHTFALL" style="display:block;max-width:100%;height:auto">` +
    defs +
    `<ellipse cx="654" cy="132" rx="330" ry="128" fill="url(#lgGlow)"/>` +
    slashes +
    `<g opacity="0.9">${eyebrow}</g>` +
    titleBlock +
    english +
    bottomOrnament +
    `</svg>`
  );
}

/* ------------------------------------------------------------------ */
/* Emblem: storm-clawed ranger shield + watching eye                   */
/* ------------------------------------------------------------------ */

export function buildEmblemSvg(): string {
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100" height="100" role="img" aria-label="失控之夜徽记" style="display:block;max-width:100%;height:auto">` +
    `<defs>` +
    `<linearGradient id="emEye" x1="0" y1="0" x2="0.2" y2="1"><stop offset="0" stop-color="#fff6d4"/><stop offset="0.45" stop-color="#ffd166"/><stop offset="1" stop-color="#f2b33d"/></linearGradient>` +
    `<linearGradient id="emBody" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#14332f"/><stop offset="0.6" stop-color="#0b1a18"/><stop offset="1" stop-color="#07110d"/></linearGradient>` +
    `<linearGradient id="emSlash" x1="0" y1="0" x2="1" y2="0.4"><stop offset="0" stop-color="#ffd166"/><stop offset="0.55" stop-color="#ff8a3c"/><stop offset="1" stop-color="#e24a32"/></linearGradient>` +
    `<filter id="emShadow" x="-20%" y="-20%" width="140%" height="150%"><feDropShadow dx="0" dy="2.4" stdDeviation="2.2" flood-color="#030806" flood-opacity="0.6"/></filter>` +
    `</defs>` +
    // shield body with jagged fence-post crown
    `<g filter="url(#emShadow)">` +
    `<path d="M50 3L60 8L71 6L78 13L88 20V36L91 44L88 52V64L78 72L69 84L59 91L50 97L41 91L31 84L22 72L12 64V52L9 44L12 36V20L22 13L29 6L40 8Z" fill="url(#emBody)" stroke="#f2b33d" stroke-width="4.2" stroke-linejoin="round"/>` +
    `<path d="M50 9.5L59 13.6L69 11.8L75 17.5L82.5 23.2V37L85 44L82.5 51V62.5L74.5 69.4L66 80.6L57.5 86.8L50 92L42.5 86.8L34 80.6L25.5 69.4L17.5 62.5V51L15 44L17.5 37V23.2L25 17.5L31 11.8L41 13.6Z" fill="none" stroke="#f2b33d" stroke-width="1.1" opacity="0.55"/>` +
    `</g>` +
    // rain / scratch accents on shield
    `<g stroke="#6f9892" stroke-width="1.4" stroke-linecap="round" opacity="0.55">` +
    `<path d="M26 24l-7 14M33 20l-8 15M74 26l-6 12"/>` +
    `</g>` +
    // T-Rex brow ridge
    `<path d="M18 46C24 34 36 26 50 25C64 24 76 30 82 42C78 36 68 32 56 34L40 38C31 40 24 42 18 46Z" fill="#f2b33d"/>` +
    `<path d="M17 47C25 36 38 29 51 28C64 27 75 32 82 42" fill="none" stroke="#ffd166" stroke-width="2.2" stroke-linecap="round"/>` +
    // eye socket
    `<path d="M21 48C31 38 47 35 60 39C69 42 76 47 82 52C73 60 59 64 46 62C34 60 26 55 21 48Z" fill="#07110d" stroke="#f2b33d" stroke-width="2.6" stroke-linejoin="round"/>` +
    `<path d="M26 48C35 41 48 39 59 42C67 44 73 48 77 52C69 58 57 60 46 59C36 58 30 54 26 48Z" fill="url(#emEye)"/>` +
    `<ellipse cx="52" cy="50.5" rx="5.6" ry="12" fill="#07110d" transform="rotate(8 52 50.5)"/>` +
    `<circle cx="49.5" cy="45.5" r="2.4" fill="#fff9e9"/>` +
    `<circle cx="55" cy="55" r="1.4" fill="#ff8a3c"/>` +
    // three claw slashes raking across the jaw / lower shield
    `<g transform="translate(20 80) rotate(-22)" fill="url(#emSlash)">` +
    `<path d="M0 0Q14 -3 27 0Q15 4 2 4Z"/>` +
    `<path d="M9 8Q24 5 39 8Q25 12 11 12Z"/>` +
    `<path d="M19 16Q33 13 48 16Q34 20 21 20Z"/>` +
    `</g>` +
    // embers
    `<g fill="#ffd166"><circle cx="20" cy="32" r="1.6"/><circle cx="78" cy="60" r="1.5"/><circle cx="68" cy="20" r="1.2"/><circle cx="32" cy="84" r="1.3"/></g>` +
    `</svg>`
  );
}

/* ------------------------------------------------------------------ */
/* Archive cassette icon                                               */
/* ------------------------------------------------------------------ */

export function buildTapeIconSvg(): string {
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64" role="img" aria-label="园区档案磁带" style="display:block;max-width:100%;height:auto">` +
    `<defs>` +
    `<linearGradient id="tpBody" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1c3f3e"/><stop offset="1" stop-color="#0b1a18"/></linearGradient>` +
    `<linearGradient id="tpLbl" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f4e9cf"/><stop offset="1" stop-color="#cbb78d"/></linearGradient>` +
    `<linearGradient id="tpAmber" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffd166"/><stop offset="1" stop-color="#c8781e"/></linearGradient>` +
    `</defs>` +
    // cassette shell
    `<rect x="4" y="13" width="56" height="38" rx="7" fill="url(#tpBody)" stroke="#f2b33d" stroke-width="3.2"/>` +
    `<path d="M10 17h44" stroke="#ffd166" stroke-width="1.6" stroke-linecap="round" opacity="0.55"/>` +
    // top label
    `<rect x="11" y="19" width="42" height="9" rx="2.2" fill="url(#tpLbl)"/>` +
    `<path d="M15 22.5h27M15 25.5h18" stroke="#07110d" stroke-width="1.8" stroke-linecap="round" opacity="0.82"/>` +
    `<circle cx="49" cy="23.5" r="2.4" fill="#e24a32"/>` +
    // window and reels
    `<rect x="13" y="31" width="38" height="12.5" rx="4" fill="#07110d" stroke="#f2b33d" stroke-width="2"/>` +
    `<g fill="none" stroke="#f2b33d" stroke-width="2">` +
    `<circle cx="23.5" cy="37.2" r="4.4"/><circle cx="40.5" cy="37.2" r="4.4"/>` +
    `<path d="M23.5 32.8v-1.6M23.5 41.6v1.6M19.1 37.2h-1.6M27.9 37.2h1.6M40.5 32.8v-1.6M40.5 41.6v1.6M36.1 37.2h-1.6M44.9 37.2h1.6" stroke-width="1.6"/>` +
    `</g>` +
    `<g fill="#ffd166"><circle cx="23.5" cy="37.2" r="1.7"/><circle cx="40.5" cy="37.2" r="1.7"/></g>` +
    `<path d="M28.4 35.2h7.2M28.4 39.2h7.2" stroke="#c8781e" stroke-width="1.4" opacity="0.95"/>` +
    // bottom trapezoid & screws
    `<path d="M22.5 51l3.8-5h11.4l3.8 5z" fill="#07110d" stroke="#f2b33d" stroke-width="1.8" stroke-linejoin="round"/>` +
    `<g fill="#f2b33d"><circle cx="9.6" cy="18.6" r="1.3"/><circle cx="54.4" cy="18.6" r="1.3"/><circle cx="9.6" cy="45.4" r="1.3"/><circle cx="54.4" cy="45.4" r="1.3"/></g>` +
    `<path d="M8 48.5h48" stroke="#ff8a3c" stroke-width="1.4" stroke-linecap="round" opacity="0.45"/>` +
    `</svg>`
  );
}

/* ------------------------------------------------------------------ */
/* Favicon                                                             */
/* ------------------------------------------------------------------ */

export function buildFaviconUrl(): string {
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">` +
    `<defs>` +
    `<linearGradient id="fvBg" x1="0" y1="0" x2="0.8" y2="1"><stop offset="0" stop-color="#14332f"/><stop offset="0.55" stop-color="#0b1a18"/><stop offset="1" stop-color="#07110d"/></linearGradient>` +
    `<linearGradient id="fvEye" x1="0" y1="0" x2="0.2" y2="1"><stop offset="0" stop-color="#fff6d4"/><stop offset="0.4" stop-color="#ffd166"/><stop offset="1" stop-color="#f2b33d"/></linearGradient>` +
    `<radialGradient id="fvGlow" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#ff8a3c" stop-opacity="0.55"/><stop offset="1" stop-color="#ff8a3c" stop-opacity="0"/></radialGradient>` +
    `</defs>` +
    `<rect width="64" height="64" rx="14" fill="url(#fvBg)"/>` +
    `<rect x="2.2" y="2.2" width="59.6" height="59.6" rx="12.2" fill="none" stroke="#f2b33d" stroke-width="2.4" opacity="0.85"/>` +
    `<circle cx="32" cy="32" r="26" fill="url(#fvGlow)"/>` +
    // claw slashes behind the eye
    `<g fill="#e24a32" opacity="0.9">` +
    `<path d="M10 46Q28 39 52 38Q30 46 12 51Z"/>` +
    `<path d="M14 54Q32 47 56 46Q34 54 18 58Z" fill="#ff8a3c"/>` +
    `</g>` +
    // brow + eye
    `<path d="M7 29C12 18 22 12 33 12C44 12 54 18 58 28C51 22 42 19 32 21C22 23 14 26 7 29Z" fill="#f2b33d"/>` +
    `<path d="M9 34C17 24 31 20 43 23C51 25 57 30 60 35C51 43 38 46 26 44C17 42 12 38 9 34Z" fill="#07110d" stroke="#f2b33d" stroke-width="2.6" stroke-linejoin="round"/>` +
    `<path d="M13 34C20 27 32 24 42 27C49 29 54 33 56 36C49 41 38 43 28 42C20 41 15 37 13 34Z" fill="url(#fvEye)"/>` +
    `<ellipse cx="35" cy="35" rx="4.2" ry="9.4" fill="#07110d" transform="rotate(8 35 35)"/>` +
    `<circle cx="33" cy="31" r="1.9" fill="#fff9e9"/>` +
    `<circle cx="38" cy="39" r="1.1" fill="#ff8a3c"/>` +
    `</svg>`;
  return svgToDataUrl(svg);
}
