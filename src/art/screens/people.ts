/**
 * Original character heads for the screen portraits and ending illustrations.
 * Identity is built from silhouette, costume, hair and props — never from
 * actor likeness. Origin (0,0) = base of the neck; head extends upward.
 * All characters use the limited screen-print palette with heavy ink line.
 */
import { PALETTE as P } from '../tokens';

export type CharKey = 'grant' | 'sattler' | 'malcolm' | 'muldoon';

const INK = P.ink;
const CREAM = P.cream;

/** Defs shared by portraits / endings for one character. Prefix = 2-char key. */
export function peopleDefs(p: string): string {
  return (
    `<radialGradient id="${p}Halo" cx="50%" cy="50%" r="50%">` +
    `<stop offset="0" stop-color="${charAccent(p)}" stop-opacity="0.5"/><stop offset="0.55" stop-color="${charAccent(p)}" stop-opacity="0.2"/><stop offset="1" stop-color="${charAccent(p)}" stop-opacity="0"/>` +
    `</radialGradient>` +
    `<radialGradient id="${p}EyeGlow" cx="50%" cy="50%" r="50%">` +
    `<stop offset="0" stop-color="#ffd166" stop-opacity="0.85"/><stop offset="0.5" stop-color="#ff8a3c" stop-opacity="0.35"/><stop offset="1" stop-color="#ff8a3c" stop-opacity="0"/>` +
    `</radialGradient>` +
    `<radialGradient id="${p}Spark" cx="50%" cy="50%" r="50%">` +
    `<stop offset="0" stop-color="#fff9e9" stop-opacity="0.95"/><stop offset="0.35" stop-color="#ffd166" stop-opacity="0.75"/><stop offset="0.7" stop-color="#ff8a3c" stop-opacity="0.3"/><stop offset="1" stop-color="#ff8a3c" stop-opacity="0"/>` +
    `</radialGradient>` +
    `<radialGradient id="${p}Flare" cx="50%" cy="50%" r="50%">` +
    `<stop offset="0" stop-color="#fff6d4" stop-opacity="1"/><stop offset="0.3" stop-color="#ffd166" stop-opacity="0.9"/><stop offset="0.65" stop-color="#ff6a3d" stop-opacity="0.45"/><stop offset="1" stop-color="#ff6a3d" stop-opacity="0"/>` +
    `</radialGradient>` +
    `<linearGradient id="${p}Hat" x1="0" y1="0" x2="0.35" y2="1">` +
    `<stop offset="0" stop-color="#d2b074"/><stop offset="0.45" stop-color="#a9854f"/><stop offset="1" stop-color="#6f5633"/>` +
    `</linearGradient>` +
    `<linearGradient id="${p}Hair" x1="0" y1="0" x2="0.3" y2="1">` +
    `<stop offset="0" stop-color="#ffe6a8"/><stop offset="0.4" stop-color="#e8c373"/><stop offset="0.8" stop-color="#c99a4c"/><stop offset="1" stop-color="#9a6f32"/>` +
    `</linearGradient>` +
    `<linearGradient id="${p}Leather" x1="0" y1="0" x2="0.6" y2="1">` +
    `<stop offset="0" stop-color="#3c3c46"/><stop offset="0.35" stop-color="#22222a"/><stop offset="1" stop-color="#101016"/>` +
    `</linearGradient>` +
    `<linearGradient id="${p}Lens" x1="0" y1="0" x2="0.8" y2="1">` +
    `<stop offset="0" stop-color="#1b2a29"/><stop offset="0.5" stop-color="#3a2d2f"/><stop offset="0.78" stop-color="#a5522a"/><stop offset="1" stop-color="#ffb347"/>` +
    `</linearGradient>` +
    `<linearGradient id="${p}Shirt" x1="0" y1="0" x2="0.25" y2="1">` +
    `<stop offset="0" stop-color="#e3cc98"/><stop offset="0.5" stop-color="#c2a66c"/><stop offset="1" stop-color="#8b7244"/>` +
    `</linearGradient>` +
    `<linearGradient id="${p}Khaki" x1="0" y1="0" x2="0.3" y2="1">` +
    `<stop offset="0" stop-color="#c9a66a"/><stop offset="0.45" stop-color="#a9854f"/><stop offset="1" stop-color="#6a5231"/>` +
    `</linearGradient>` +
    `<linearGradient id="${p}Vest" x1="0" y1="0" x2="0.4" y2="1">` +
    `<stop offset="0" stop-color="#3f5f4f"/><stop offset="0.5" stop-color="#2b463a"/><stop offset="1" stop-color="#172a22"/>` +
    `</linearGradient>` +
    `<linearGradient id="${p}Steel" x1="0" y1="0" x2="0.4" y2="1">` +
    `<stop offset="0" stop-color="#d7dedb"/><stop offset="0.35" stop-color="#9aa7a3"/><stop offset="0.7" stop-color="#4b5c59"/><stop offset="1" stop-color="#22302e"/>` +
    `</linearGradient>` +
    `<linearGradient id="${p}Gold" x1="0" y1="0" x2="0.3" y2="1">` +
    `<stop offset="0" stop-color="#fff3c9"/><stop offset="0.4" stop-color="#ffd166"/><stop offset="0.8" stop-color="#f2b33d"/><stop offset="1" stop-color="#c8781e"/>` +
    `</linearGradient>` +
    `<pattern id="${p}Dots" width="9" height="9" patternUnits="userSpaceOnUse" patternTransform="rotate(24)">` +
    `<circle cx="2.4" cy="2.4" r="1.5" fill="${charAccent(p)}" opacity="0.55"/>` +
    `</pattern>` +
    `<pattern id="${p}Stubble" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(18)">` +
    `<circle cx="1.5" cy="1.5" r="1.1" fill="#2e2118" opacity="0.55"/>` +
    `</pattern>` +
    `<filter id="${p}Blur" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="9"/></filter>` +
    `<filter id="${p}BlurSm" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="3.5"/></filter>` +
    `<filter id="${p}Shadow" x="-15%" y="-15%" width="130%" height="140%"><feDropShadow dx="0" dy="7" stdDeviation="6" flood-color="#030806" flood-opacity="0.55"/></filter>`
  );
}

function charAccent(p: string): string {
  switch (p) {
    case 'gr':
      return P.amber;
    case 'sa':
      return '#f0c35a';
    case 'ma':
      return '#ff6a3d';
    default:
      return '#d7b25c';
  }
}

/* ================================================================== */
/* ALAN GRANT — fedora, khaki field jacket, weathered and steady       */
/* ================================================================== */

export function grantHeadSvg(p = 'gr'): string {
  const skin = '#d9a27a';
  const light = '#edbd96';
  const shade = '#a86f4f';
  const deep = '#6e4633';
  return (
    `<g>` +
    // back hair
    `<path d="M-104 -190C-114 -252 -94 -314 -42 -332C14 -350 74 -334 104 -288C116 -264 118 -226 112 -190Z" fill="#33271c"/>` +
    // neck
    `<path d="M-46 14L-42 -82L42 -86L58 14Z" fill="${shade}"/>` +
    `<path d="M-42 -64C-16 -38 24 -32 50 -54L56 -8C26 14 -20 12 -46 -12Z" fill="${deep}" opacity="0.72"/>` +
    `<path d="M-34 -40C-20 -22 4 -12 24 -16" fill="none" stroke="${deep}" stroke-width="5" opacity="0.6"/>` +
    // ears
    `<path d="M-94 -194C-114 -196 -124 -172 -121 -148C-118 -126 -104 -114 -93 -124Z" fill="${shade}" stroke="${INK}" stroke-width="5.5" stroke-linejoin="round"/>` +
    `<path d="M-108 -174C-112 -162 -110 -148 -102 -138" fill="none" stroke="${deep}" stroke-width="4" stroke-linecap="round"/>` +
    `<path d="M98 -190C120 -192 130 -168 126 -146C122 -124 106 -112 96 -122Z" fill="${skin}" stroke="${INK}" stroke-width="5.5" stroke-linejoin="round"/>` +
    `<path d="M114 -170C118 -158 114 -142 104 -134" fill="none" stroke="${shade}" stroke-width="4" stroke-linecap="round"/>` +
    // face
    `<path d="M-90 -176C-96 -132 -92 -96 -78 -68C-66 -46 -38 -28 -6 -26C26 -24 60 -36 82 -62C98 -82 104 -116 102 -154C100 -196 90 -238 70 -266C46 -298 8 -308 -28 -302C-66 -296 -90 -262 -96 -226Z" fill="${skin}" stroke="${INK}" stroke-width="7" stroke-linejoin="round"/>` +
    // shade on the viewer-left cheek & temple
    `<path d="M-90 -176C-96 -132 -92 -96 -78 -68C-66 -46 -44 -32 -18 -27C-40 -44 -60 -66 -72 -92C-86 -122 -92 -160 -88 -200C-84 -234 -72 -262 -56 -280C-76 -266 -90 -238 -94 -210Z" fill="${shade}" opacity="0.95"/>` +
    // warm cheekbone light
    `<path d="M58 -212C82 -196 96 -168 98 -140C100 -112 88 -86 70 -68C82 -94 84 -126 78 -156C74 -180 68 -198 58 -212Z" fill="${light}" opacity="0.9"/>` +
    // forehead shadow under hat
    `<path d="M-86 -270C-62 -288 -24 -298 14 -294C48 -290 74 -276 84 -254C70 -266 44 -274 14 -276C-20 -278 -58 -270 -86 -248Z" fill="${shade}" opacity="0.9"/>` +
    // stubble
    `<path d="M-94 -132C-96 -94 -80 -58 -56 -38C-34 -20 -6 -14 24 -18C58 -22 86 -46 100 -84C94 -60 74 -34 44 -22C12 -8 -26 -10 -54 -26C-82 -42 -100 -80 -102 -124Z" fill="#3d3026" opacity="0.72"/>` +
    `<path d="M-94 -132C-96 -94 -80 -58 -56 -38C-34 -20 -6 -14 24 -18C58 -22 86 -46 100 -84C94 -60 74 -34 44 -22C12 -8 -26 -10 -54 -26C-82 -42 -100 -80 -102 -124Z" fill="url(#${p}Stubble)" opacity="0.8"/>` +
    `<path d="M-42 -102C-26 -112 -8 -112 4 -104C16 -112 34 -112 46 -102C36 -94 18 -94 4 -96C-12 -94 -32 -94 -42 -102Z" fill="#3d3026" opacity="0.72"/>` +
    // brows (heavy, calm)
    `<path d="M-76 -212C-58 -226 -32 -226 -12 -214L-10 -200C-32 -210 -56 -210 -72 -198Z" fill="#33271c"/>` +
    `<path d="M18 -214C40 -226 66 -222 82 -208L76 -196C60 -208 38 -208 20 -200Z" fill="#33271c"/>` +
    `<path d="M-8 -226L-3 -206M8 -226L6 -206" stroke="${deep}" stroke-width="4.5" stroke-linecap="round"/>` +
    // eyes (steady hazel)
    `<path d="M-64 -190C-52 -202 -28 -202 -14 -190C-26 -178 -52 -178 -64 -190Z" fill="${CREAM}"/>` +
    `<circle cx="-39" cy="-190" r="9" fill="#7a6a3a"/><circle cx="-39" cy="-190" r="5" fill="${INK}"/><circle cx="-42" cy="-194" r="2.4" fill="#fff9e9"/>` +
    `<path d="M-68 -193C-54 -205 -28 -205 -12 -191" fill="none" stroke="${INK}" stroke-width="6" stroke-linecap="round"/>` +
    `<path d="M-62 -181C-50 -176 -32 -176 -18 -181" fill="none" stroke="${deep}" stroke-width="3" stroke-linecap="round"/>` +
    `<path d="M14 -191C28 -203 52 -204 68 -192C54 -179 28 -179 14 -191Z" fill="${CREAM}"/>` +
    `<circle cx="40" cy="-191" r="9" fill="#7a6a3a"/><circle cx="40" cy="-191" r="5" fill="${INK}"/><circle cx="37" cy="-195" r="2.4" fill="#fff9e9"/>` +
    `<path d="M11 -194C27 -206 54 -206 71 -193" fill="none" stroke="${INK}" stroke-width="6" stroke-linecap="round"/>` +
    `<path d="M16 -182C28 -177 46 -177 60 -182" fill="none" stroke="${deep}" stroke-width="3" stroke-linecap="round"/>` +
    // crow's feet & brow lines
    `<g fill="none" stroke="${deep}" stroke-width="3.5" stroke-linecap="round" opacity="0.85">` +
    `<path d="M-74 -190L-86 -196M-74 -184L-86 -180M74 -190L88 -196M74 -184L88 -180M-2 -218L-1 -208"/>` +
    `</g>` +
    // nose
    `<path d="M-10 -204C-14 -180 -22 -160 -28 -144C-22 -128 -6 -118 10 -124C20 -128 24 -140 20 -150C12 -144 0 -146 -6 -152C-4 -170 -2 -186 0 -204Z" fill="${shade}"/>` +
    `<path d="M-14 -196C-18 -174 -24 -156 -28 -144" fill="none" stroke="${light}" stroke-width="3.5" stroke-linecap="round" opacity="0.8"/>` +
    `<path d="M-26 -132C-20 -124 -10 -122 -4 -127M12 -127C18 -122 24 -126 26 -132" fill="none" stroke="${deep}" stroke-width="4.5" stroke-linecap="round"/>` +
    `<path d="M-22 -146C-10 -140 2 -140 12 -146" fill="none" stroke="${deep}" stroke-width="3" stroke-linecap="round" opacity="0.7"/>` +
    // mouth: firm, a hint of warmth at the corner
    `<path d="M-38 -88C-24 -94 -8 -92 2 -86C12 -94 28 -94 40 -86C28 -80 12 -78 2 -80C-10 -78 -26 -80 -38 -88Z" fill="${deep}"/>` +
    `<path d="M-28 -82C-14 -70 16 -70 32 -82C26 -68 14 -62 2 -62C-12 -62 -24 -68 -28 -82Z" fill="#b77a5c"/>` +
    `<path d="M-38 -88C-20 -82 22 -82 40 -86" fill="none" stroke="${INK}" stroke-width="5" stroke-linecap="round"/>` +
    `<path d="M34 -90C40 -92 44 -92 48 -90" fill="none" stroke="${INK}" stroke-width="4" stroke-linecap="round"/>` +
    // cheek creases
    `<g fill="none" stroke="${deep}" stroke-width="3.6" stroke-linecap="round" opacity="0.8">` +
    `<path d="M-76 -132C-68 -120 -62 -108 -60 -96M58 -130C66 -116 68 -102 64 -90M-58 -60C-44 -56 -34 -54 -26 -54"/>` +
    `</g>` +
    // warm rim light on the viewer-right side
    `<path d="M94 -208C102 -174 102 -132 90 -98C78 -68 56 -46 28 -34" fill="none" stroke="#ffd166" stroke-width="5.5" stroke-linecap="round" opacity="0.9"/>` +
    `<path d="M96 -196C102 -164 100 -126 90 -98" fill="none" stroke="#fff3c9" stroke-width="2.4" stroke-linecap="round" opacity="0.8"/>` +
    // cold rim on the viewer-left side
    `<path d="M-94 -232C-102 -194 -102 -146 -88 -104" fill="none" stroke="#a9c2b9" stroke-width="4.5" stroke-linecap="round" opacity="0.7"/>` +
    // ---- fedora ----
    // feather tucked into the band
    `<path d="M-64 -292C-88 -316 -114 -330 -140 -334C-124 -312 -110 -292 -98 -272Z" fill="#f2b33d" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/>` +
    `<path d="M-100 -286C-112 -302 -124 -316 -136 -326" fill="none" stroke="#c8781e" stroke-width="3.5" stroke-linecap="round"/>` +
    // brim underside
    `<path d="M-180 -258C-160 -238 -118 -226 -78 -220C-36 -214 24 -214 80 -222C130 -230 166 -242 182 -258C168 -240 132 -228 86 -220C26 -210 -42 -212 -88 -222C-126 -230 -162 -246 -180 -258Z" fill="#3a2c1f"/>` +
    // brim top
    `<path d="M-180 -262C-162 -288 -110 -304 -44 -308C30 -312 112 -302 166 -280C182 -274 186 -264 180 -256C164 -242 132 -232 88 -230C38 -228 -8 -234 -48 -244C-92 -256 -138 -256 -166 -246C-178 -242 -186 -250 -180 -262Z" fill="url(#${p}Hat)" stroke="${INK}" stroke-width="7" stroke-linejoin="round"/>` +
    `<path d="M-168 -268C-128 -292 -64 -304 2 -304C64 -304 124 -296 166 -278" fill="none" stroke="#ffe2ad" stroke-width="4.5" stroke-linecap="round" opacity="0.85"/>` +
    `<path d="M-164 -250C-130 -258 -92 -260 -54 -252M-30 -242C8 -232 48 -228 92 -230C134 -232 164 -242 180 -256" fill="none" stroke="#4a3a25" stroke-width="4" stroke-linecap="round" opacity="0.7"/>` +
    // crown
    `<path d="M-96 -294C-98 -338 -76 -366 -32 -374C10 -382 60 -376 90 -352C106 -338 110 -312 106 -286Z" fill="url(#${p}Hat)" stroke="${INK}" stroke-width="7" stroke-linejoin="round"/>` +
    `<path d="M-92 -300C-94 -334 -76 -358 -42 -368C-58 -348 -64 -320 -58 -292Z" fill="#7a5f38"/>` +
    `<path d="M40 -370C74 -358 98 -330 104 -294C88 -316 62 -340 28 -350Z" fill="#e2c084" opacity="0.9"/>` +
    // crown pinch
    `<path d="M-10 -374C-2 -348 4 -320 4 -294L30 -292C28 -322 22 -350 14 -376Z" fill="#6f5633"/>` +
    `<path d="M8 -372C14 -346 18 -320 18 -294" fill="none" stroke="#4a3a25" stroke-width="4" stroke-linecap="round"/>` +
    // band
    `<path d="M-97 -296C-46 -310 46 -308 107 -286L106 -268C46 -290 -46 -292 -97 -278Z" fill="#3a2b1d" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/>` +
    `<path d="M-88 -290C-40 -302 44 -300 100 -280" fill="none" stroke="#8a6a3a" stroke-width="3" stroke-linecap="round" opacity="0.9"/>` +
    `<rect x="52" y="-296" width="22" height="18" rx="3" fill="url(#${p}Gold)" stroke="${INK}" stroke-width="4" transform="rotate(11 63 -287)"/>` +
    // warm / cold rim on hat
    `<path d="M106 -286C110 -310 102 -340 84 -356" fill="none" stroke="#ffd166" stroke-width="5" stroke-linecap="round" opacity="0.9"/>` +
    `<path d="M166 -280C182 -274 186 -264 180 -256" fill="none" stroke="#ffd166" stroke-width="4.5" stroke-linecap="round" opacity="0.8"/>` +
    `<path d="M-96 -294C-98 -332 -78 -360 -40 -372" fill="none" stroke="#a9c2b9" stroke-width="4" stroke-linecap="round" opacity="0.65"/>` +
    `<path d="M-180 -262C-162 -288 -124 -300 -82 -306" fill="none" stroke="#a9c2b9" stroke-width="3.5" stroke-linecap="round" opacity="0.55"/>` +
    `</g>`
  );
}

/* ================================================================== */
/* ELLIE SATTLER — golden braid, rolled khaki shirt, stun baton        */
/* ================================================================== */

export function sattlerHeadSvg(p = 'sa'): string {
  const skin = '#e6b58d';
  const light = '#f8d6b6';
  const shade = '#b9825e';
  const deep = '#7c4f39';
  return (
    `<g>` +
    // back hair mass
    `<path d="M-102 -188C-122 -246 -110 -310 -64 -340C-20 -368 54 -362 94 -326C124 -298 130 -250 122 -206C118 -180 108 -162 100 -150L-96 -146Z" fill="#b98a44" stroke="${INK}" stroke-width="7" stroke-linejoin="round"/>` +
    // neck
    `<path d="M-38 16L-36 -82L38 -88L50 16Z" fill="${shade}"/>` +
    `<path d="M-36 -64C-14 -40 22 -34 46 -56L52 -8C24 12 -16 12 -40 -10Z" fill="${deep}" opacity="0.66"/>` +
    `<path d="M-28 -42C-12 -24 12 -16 30 -20" fill="none" stroke="${deep}" stroke-width="4.5" opacity="0.55"/>` +
    // ears
    `<path d="M-88 -190C-106 -192 -114 -170 -112 -148C-110 -128 -98 -116 -88 -126Z" fill="${shade}" stroke="${INK}" stroke-width="5.5" stroke-linejoin="round"/>` +
    `<path d="M96 -186C112 -188 120 -168 118 -146C116 -126 104 -116 95 -126Z" fill="${skin}" stroke="${INK}" stroke-width="5.5" stroke-linejoin="round"/>` +
    `<circle cx="97" cy="-132" r="6.5" fill="url(#${p}Gold)" stroke="${INK}" stroke-width="3.5"/>` +
    // face — oval, determined
    `<path d="M-82 -170C-88 -128 -84 -90 -70 -62C-58 -40 -32 -26 -2 -24C28 -22 58 -36 76 -60C90 -80 94 -114 92 -152C90 -194 82 -234 64 -260C42 -290 8 -302 -26 -298C-60 -292 -78 -254 -84 -220Z" fill="${skin}" stroke="${INK}" stroke-width="7" stroke-linejoin="round"/>` +
    // left-side shade
    `<path d="M-82 -170C-88 -128 -84 -90 -70 -62C-58 -40 -36 -28 -12 -25C-34 -42 -54 -64 -64 -90C-76 -120 -80 -156 -76 -194C-72 -230 -60 -260 -44 -278C-62 -262 -78 -236 -84 -206Z" fill="${shade}" opacity="0.92"/>` +
    `<path d="M60 -212C82 -196 92 -168 92 -140C92 -112 80 -86 64 -68C76 -94 78 -126 72 -156C68 -180 66 -198 60 -212Z" fill="${light}" opacity="0.9"/>` +
    // forehead shadow from hair
    `<path d="M-78 -264C-52 -284 -14 -294 22 -290C54 -286 74 -268 84 -246C68 -260 42 -270 12 -272C-22 -274 -54 -266 -78 -246Z" fill="${shade}" opacity="0.85"/>` +
    // brows
    `<path d="M-70 -214C-54 -224 -30 -222 -12 -212L-10 -200C-30 -208 -52 -208 -68 -200Z" fill="#7a5a2c"/>` +
    `<path d="M16 -212C36 -222 62 -218 78 -204L72 -192C58 -204 36 -204 20 -198Z" fill="#7a5a2c"/>` +
    // eyes — green-hazel, bright and determined
    `<path d="M-58 -190C-46 -202 -24 -202 -10 -190C-22 -179 -46 -179 -58 -190Z" fill="${CREAM}"/>` +
    `<circle cx="-34" cy="-190" r="9.5" fill="#6f8a4a"/><circle cx="-34" cy="-190" r="5" fill="${INK}"/><circle cx="-37" cy="-194" r="2.6" fill="#fff9e9"/>` +
    `<path d="M-64 -194C-50 -206 -24 -206 -8 -191" fill="none" stroke="${INK}" stroke-width="6" stroke-linecap="round"/>` +
    `<path d="M-56 -181C-44 -176 -26 -176 -14 -181" fill="none" stroke="${deep}" stroke-width="3" stroke-linecap="round"/>` +
    `<path d="M14 -190C28 -202 52 -202 68 -190C54 -179 28 -179 14 -190Z" fill="${CREAM}"/>` +
    `<circle cx="40" cy="-190" r="9.5" fill="#6f8a4a"/><circle cx="40" cy="-190" r="5" fill="${INK}"/><circle cx="37" cy="-194" r="2.6" fill="#fff9e9"/>` +
    `<path d="M10 -193C26 -206 54 -206 72 -191" fill="none" stroke="${INK}" stroke-width="6" stroke-linecap="round"/>` +
    `<path d="M18 -181C30 -176 46 -176 60 -181" fill="none" stroke="${deep}" stroke-width="3" stroke-linecap="round"/>` +
    // lashes
    `<g fill="none" stroke="${INK}" stroke-width="4" stroke-linecap="round">` +
    `<path d="M-62 -196L-70 -202M-54 -202L-59 -210M68 -196L76 -202M60 -202L65 -210"/>` +
    `</g>` +
    // nose
    `<path d="M-8 -200C-12 -178 -20 -158 -26 -142C-21 -128 -7 -120 7 -124C17 -128 22 -138 18 -148C10 -144 0 -146 -6 -152C-4 -170 -2 -186 0 -200Z" fill="${shade}"/>` +
    `<path d="M-12 -192C-16 -172 -22 -154 -26 -142" fill="none" stroke="${light}" stroke-width="3.4" stroke-linecap="round" opacity="0.85"/>` +
    `<path d="M-24 -131C-18 -123 -8 -121 -2 -126M10 -126C16 -121 22 -125 24 -131" fill="none" stroke="${deep}" stroke-width="4.2" stroke-linecap="round"/>` +
    // freckles
    `<g fill="#b0724c" opacity="0.8"><circle cx="-48" cy="-140" r="2.6"/><circle cx="-36" cy="-132" r="2.2"/><circle cx="-58" cy="-128" r="2.2"/><circle cx="42" cy="-140" r="2.6"/><circle cx="54" cy="-132" r="2.2"/><circle cx="32" cy="-130" r="2"/><circle cx="8" cy="-142" r="2"/></g>` +
    // mouth — resolute, slight warm smile
    `<path d="M-32 -88C-20 -94 -8 -92 0 -86C10 -94 24 -94 34 -88C24 -82 10 -80 0 -82C-10 -80 -22 -82 -32 -88Z" fill="#a25b4a"/>` +
    `<path d="M-24 -82C-12 -70 14 -70 28 -82C22 -68 12 -62 1 -62C-10 -62 -20 -68 -24 -82Z" fill="#d68f7a"/>` +
    `<path d="M-32 -88C-16 -82 18 -82 34 -88" fill="none" stroke="${INK}" stroke-width="4.6" stroke-linecap="round"/>` +
    `<path d="M31 -89C37 -91 41 -90 45 -86" fill="none" stroke="${INK}" stroke-width="4" stroke-linecap="round"/>` +
    // cheek warmth
    `<ellipse cx="-52" cy="-118" rx="18" ry="10" fill="#e0856a" opacity="0.35"/><ellipse cx="58" cy="-118" rx="18" ry="10" fill="#e0856a" opacity="0.35"/>` +
    // ---- hair front: side-swept wave & locks ----
    `<path d="M-88 -252C-102 -292 -72 -340 -16 -352C44 -364 98 -338 112 -288C100 -308 76 -322 46 -324C12 -326 -28 -310 -58 -282C-72 -268 -80 -256 -88 -252Z" fill="url(#${p}Hair)" stroke="${INK}" stroke-width="7" stroke-linejoin="round"/>` +
    `<path d="M-84 -276C-60 -312 -14 -338 36 -340C66 -340 92 -328 104 -306" fill="none" stroke="#fff0c4" stroke-width="5" stroke-linecap="round" opacity="0.85"/>` +
    `<path d="M-44 -330C-2 -348 52 -344 88 -314M-66 -308C-34 -330 12 -336 48 -330" fill="none" stroke="#a3762f" stroke-width="4" stroke-linecap="round" opacity="0.75"/>` +
    // left temple lock
    `<path d="M-86 -250C-106 -222 -118 -180 -116 -136C-114 -108 -106 -84 -94 -68C-100 -100 -96 -136 -88 -166C-82 -194 -82 -224 -92 -244Z" fill="url(#${p}Hair)" stroke="${INK}" stroke-width="6" stroke-linejoin="round"/>` +
    `<path d="M-100 -212C-108 -184 -108 -152 -102 -124" fill="none" stroke="#fff0c4" stroke-width="4" stroke-linecap="round" opacity="0.8"/>` +
    // right temple lock
    `<path d="M92 -244C108 -214 114 -176 110 -138C106 -110 98 -88 88 -72C94 -104 92 -138 86 -168C82 -196 84 -220 92 -244Z" fill="url(#${p}Hair)" stroke="${INK}" stroke-width="6" stroke-linejoin="round"/>` +
    `<path d="M102 -206C108 -178 106 -148 100 -122" fill="none" stroke="#fff0c4" stroke-width="3.6" stroke-linecap="round" opacity="0.8"/>` +
    // small flyaway wisps
    `<g fill="none" stroke="#8a6a32" stroke-width="4" stroke-linecap="round">` +
    `<path d="M-92 -316C-108 -326 -120 -330 -132 -332M104 -318C118 -328 128 -330 138 -330"/>` +
    `</g>` +
    // ---- braid over her right shoulder (viewer-left) ----
    `<g stroke="${INK}" stroke-width="5.5" stroke-linejoin="round">` +
    `<path d="M-86 -160C-100 -126 -108 -94 -108 -64C-108 -40 -106 -22 -100 -6L-124 -2C-132 -28 -136 -58 -130 -88C-124 -118 -114 -144 -102 -168Z" fill="#c99a4c"/>` +
    // woven plaits: alternating overlapping lobes
    `<path d="M-136 -76C-120 -84 -102 -80 -88 -64C-94 -48 -112 -42 -132 -48C-142 -56 -144 -68 -136 -76Z" fill="#e8c373"/>` +
    `<path d="M-118 -52C-104 -60 -86 -54 -76 -38C-84 -22 -104 -18 -122 -26C-130 -34 -128 -46 -118 -52Z" fill="#d9b06a"/>` +
    `<path d="M-140 -32C-124 -40 -106 -34 -94 -18C-102 -2 -120 4 -138 -4C-148 -12 -148 -24 -140 -32Z" fill="#e8c373"/>` +
    `<path d="M-124 -8C-110 -16 -92 -10 -82 6C-90 22 -110 26 -128 18C-136 10 -134 -2 -124 -8Z" fill="#d9b06a"/>` +
    `<path d="M-144 12C-128 4 -110 10 -98 26C-106 42 -124 48 -142 40C-152 32 -152 20 -144 12Z" fill="#e8c373"/>` +
    `<path d="M-128 36C-114 28 -96 34 -86 50C-94 66 -114 70 -132 62C-140 54 -138 42 -128 36Z" fill="#d9b06a"/>` +
    `<path d="M-146 58C-130 50 -112 56 -100 72C-108 88 -126 94 -144 86C-154 78 -154 66 -146 58Z" fill="#e8c373"/>` +
    `<path d="M-130 82C-116 74 -100 80 -90 96C-98 112 -116 116 -134 108C-142 100 -140 88 -130 82Z" fill="#d9b06a"/>` +
    // tuft & tie
    `<path d="M-140 104C-136 126 -128 144 -114 160C-108 140 -110 122 -118 106Z" fill="#e8c373"/>` +
    `<path d="M-120 158C-116 174 -106 186 -94 194C-94 174 -98 160 -106 148Z" fill="#c99a4c"/>` +
    `<path d="M-118 96C-104 102 -88 100 -76 92" fill="none" stroke="#7a4c22" stroke-width="9" stroke-linecap="round"/>` +
    `</g>` +
    // braid highlights
    `<g fill="none" stroke="#fff0c4" stroke-width="4" stroke-linecap="round" opacity="0.9">` +
    `<path d="M-128 -72C-120 -76 -110 -74 -102 -68M-110 -46C-102 -50 -92 -46 -86 -40M-132 -28C-124 -34 -112 -32 -104 -24M-116 -4C-108 -8 -98 -4 -92 2M-136 16C-128 10 -116 12 -108 20M-120 40C-112 36 -102 38 -96 46M-138 62C-130 56 -118 58 -110 66M-122 86C-114 80 -104 84 -98 92"/>` +
    `</g>` +
    // rim lights
    `<path d="M88 -208C94 -174 94 -132 84 -98C74 -70 52 -48 26 -34" fill="none" stroke="#ffe0a0" stroke-width="5" stroke-linecap="round" opacity="0.9"/>` +
    `<path d="M-84 -232C-94 -194 -94 -148 -82 -104" fill="none" stroke="#a9c2b9" stroke-width="4" stroke-linecap="round" opacity="0.65"/>` +
    `</g>`
  );
}

/* ================================================================== */
/* IAN MALCOLM — black leather jacket, curls, sunglasses, flare gun    */
/* ================================================================== */

export function malcolmHeadSvg(p = 'ma'): string {
  const skin = '#cf9a72';
  const light = '#e9b991';
  const shade = '#9a6647';
  const deep = '#5e3b2a';
  return (
    `<g>` +
    // curly hair back mass
    `<path d="M-118 -178C-146 -224 -138 -292 -92 -330C-58 -356 -8 -366 40 -358C96 -348 138 -310 144 -258C148 -228 142 -200 130 -178C124 -166 112 -158 104 -154L-100 -150Z" fill="#231b18" stroke="${INK}" stroke-width="7" stroke-linejoin="round"/>` +
    // neck
    `<path d="M-40 16L-38 -80L40 -86L54 16Z" fill="${shade}"/>` +
    `<path d="M-38 -62C-14 -36 24 -30 48 -54L54 -8C26 14 -18 12 -42 -12Z" fill="${deep}" opacity="0.7"/>` +
    // ears
    `<path d="M-94 -190C-110 -192 -118 -170 -116 -148C-114 -128 -102 -116 -92 -126Z" fill="${shade}" stroke="${INK}" stroke-width="5.5" stroke-linejoin="round"/>` +
    `<path d="M98 -188C114 -190 122 -168 120 -146C118 -126 106 -116 96 -126Z" fill="${skin}" stroke="${INK}" stroke-width="5.5" stroke-linejoin="round"/>` +
    // face — long, angular, knowing
    `<path d="M-86 -176C-92 -134 -88 -94 -74 -66C-62 -44 -36 -28 -4 -26C28 -24 60 -38 80 -64C96 -84 100 -118 98 -156C96 -198 86 -238 66 -264C42 -294 8 -306 -26 -302C-62 -296 -84 -256 -90 -220Z" fill="${skin}" stroke="${INK}" stroke-width="7" stroke-linejoin="round"/>` +
    // left shade
    `<path d="M-86 -176C-92 -134 -88 -94 -74 -66C-62 -44 -38 -30 -12 -27C-34 -44 -54 -66 -64 -92C-76 -122 -82 -158 -78 -198C-74 -234 -62 -264 -46 -282C-64 -266 -82 -240 -90 -208Z" fill="${shade}" opacity="0.92"/>` +
    `<path d="M60 -218C84 -200 96 -170 96 -140C96 -110 82 -84 64 -66C78 -94 82 -126 76 -158C72 -182 68 -202 60 -218Z" fill="${light}" opacity="0.9"/>` +
    // forehead shadow from curls
    `<path d="M-82 -266C-58 -286 -20 -296 18 -294C52 -292 76 -276 86 -252C72 -266 44 -276 12 -278C-22 -280 -56 -272 -82 -252Z" fill="${shade}" opacity="0.9"/>` +
    // stubble
    `<path d="M-86 -124C-88 -88 -74 -54 -52 -36C-30 -18 -2 -12 28 -16C60 -20 88 -46 100 -82C94 -58 74 -32 44 -20C12 -6 -26 -8 -54 -24C-82 -40 -96 -76 -98 -118Z" fill="#33251e" opacity="0.7"/>` +
    `<path d="M-86 -124C-88 -88 -74 -54 -52 -36C-30 -18 -2 -12 28 -16C60 -20 88 -46 100 -82C94 -58 74 -32 44 -20C12 -6 -26 -8 -54 -24C-82 -40 -96 -76 -98 -118Z" fill="url(#${p}Stubble)" opacity="0.9"/>` +
    // brow ridge above sunglasses — one cocked
    `<path d="M-82 -238C-62 -254 -34 -256 -10 -246L-8 -230C-32 -240 -58 -238 -78 -224Z" fill="#231b18"/>` +
    `<path d="M14 -242C38 -254 68 -250 86 -234L80 -220C62 -234 38 -236 16 -226Z" fill="#231b18"/>` +
    // sunglasses: aviator-ish lenses, warm reflection
    `<path d="M-84 -212C-82 -196 -74 -182 -62 -176L-56 -166L-58 -154L-66 -150" fill="none" stroke="${INK}" stroke-width="6" stroke-linecap="round"/>` +
    `<path d="M-78 -214C-78 -232 -58 -240 -34 -238C-10 -236 2 -222 0 -200C-2 -180 -20 -168 -44 -170C-66 -172 -78 -190 -78 -214Z" fill="url(#${p}Lens)" stroke="${INK}" stroke-width="7" stroke-linejoin="round"/>` +
    `<path d="M-68 -220C-56 -230 -34 -232 -16 -226" fill="none" stroke="#ffe6b0" stroke-width="5" stroke-linecap="round" opacity="0.9"/>` +
    `<path d="M-62 -204C-48 -214 -30 -216 -14 -210" fill="none" stroke="#ff8a3c" stroke-width="4" stroke-linecap="round" opacity="0.8"/>` +
    `<path d="M-12 -228C-6 -234 8 -236 18 -232" fill="none" stroke="${INK}" stroke-width="7" stroke-linecap="round"/>` +
    `<path d="M14 -214C16 -232 36 -242 60 -240C84 -238 100 -224 100 -202C100 -180 84 -168 58 -170C34 -172 16 -190 14 -214Z" fill="url(#${p}Lens)" stroke="${INK}" stroke-width="7" stroke-linejoin="round"/>` +
    `<path d="M24 -222C38 -232 60 -234 78 -228" fill="none" stroke="#ffe6b0" stroke-width="5" stroke-linecap="round" opacity="0.9"/>` +
    `<path d="M32 -204C46 -214 64 -216 80 -210" fill="none" stroke="#ff8a3c" stroke-width="4" stroke-linecap="round" opacity="0.8"/>` +
    `<path d="M100 -212C112 -216 122 -208 124 -194" fill="none" stroke="${INK}" stroke-width="6" stroke-linecap="round"/>` +
    // nose
    `<path d="M-6 -198C-10 -174 -18 -152 -24 -136C-18 -122 -4 -114 10 -120C20 -124 24 -136 20 -146C12 -140 2 -142 -4 -148C-2 -166 0 -182 2 -198Z" fill="${shade}"/>` +
    `<path d="M-10 -190C-14 -170 -20 -150 -24 -138" fill="none" stroke="${light}" stroke-width="3.4" stroke-linecap="round" opacity="0.85"/>` +
    `<path d="M-22 -127C-16 -119 -6 -117 0 -122M12 -122C18 -117 24 -121 26 -127" fill="none" stroke="${deep}" stroke-width="4.2" stroke-linecap="round"/>` +
    // mouth: lopsided smirk
    `<path d="M-34 -86C-22 -92 -10 -90 0 -86C10 -94 26 -98 40 -92C28 -82 12 -78 0 -80C-12 -78 -24 -80 -34 -86Z" fill="#8a4a3c"/>` +
    `<path d="M-26 -80C-12 -68 16 -70 34 -84C28 -68 14 -60 2 -60C-12 -60 -22 -68 -26 -80Z" fill="#c98068"/>` +
    `<path d="M-34 -86C-16 -80 22 -82 40 -92" fill="none" stroke="${INK}" stroke-width="4.8" stroke-linecap="round"/>` +
    `<path d="M36 -96C42 -100 48 -98 50 -92" fill="none" stroke="${INK}" stroke-width="4" stroke-linecap="round"/>` +
    // cheek creases (smirk)
    `<path d="M62 -118C72 -106 74 -92 68 -78M-70 -128C-62 -116 -56 -104 -54 -92" fill="none" stroke="${deep}" stroke-width="3.8" stroke-linecap="round" opacity="0.85"/>` +
    // ---- curls in front ----
    `<g fill="#231b18" stroke="${INK}" stroke-width="6" stroke-linejoin="round">` +
    `<path d="M-106 -276C-126 -300 -116 -336 -86 -344C-64 -350 -46 -338 -42 -318C-58 -324 -74 -318 -82 -302C-88 -290 -96 -280 -106 -276Z"/>` +
    `<path d="M-86 -320C-90 -352 -60 -374 -28 -366C-4 -360 10 -340 6 -320C-8 -334 -28 -338 -46 -330C-62 -322 -74 -316 -86 -320Z"/>` +
    `<path d="M-38 -350C-26 -380 10 -390 40 -376C64 -364 72 -338 58 -320C48 -336 30 -344 10 -342C-12 -340 -28 -342 -38 -350Z"/>` +
    `<path d="M24 -360C50 -384 88 -376 108 -352C126 -330 120 -300 98 -288C100 -306 88 -320 68 -326C48 -332 32 -342 24 -360Z"/>` +
    `<path d="M80 -330C106 -338 134 -318 138 -290C142 -266 128 -246 108 -244C118 -258 116 -276 102 -290C90 -302 80 -314 80 -330Z"/>` +
    `<path d="M-118 -236C-144 -252 -152 -284 -134 -306C-120 -322 -98 -322 -84 -310C-100 -304 -114 -290 -118 -272C-122 -258 -122 -246 -118 -236Z"/>` +
    `</g>` +
    // curl highlights (warm)
    `<g fill="none" stroke-linecap="round" opacity="0.85">` +
    `<path d="M-96 -308C-106 -324 -98 -342 -82 -346" stroke="#ff8a3c" stroke-width="5"/>` +
    `<path d="M-68 -354C-58 -372 -34 -376 -18 -366" stroke="#c8781e" stroke-width="5"/>` +
    `<path d="M-6 -372C10 -382 34 -378 46 -364" stroke="#ff8a3c" stroke-width="5"/>` +
    `<path d="M58 -368C78 -372 100 -358 108 -340" stroke="#c8781e" stroke-width="5"/>` +
    `<path d="M118 -314C130 -302 132 -282 122 -266" stroke="#ff8a3c" stroke-width="4.5"/>` +
    `<path d="M-128 -282C-134 -270 -132 -256 -124 -246" stroke="#a9c2b9" stroke-width="4"/>` +
    `</g>` +
    // rim lights
    `<path d="M100 -214C102 -178 96 -138 84 -102C74 -74 54 -50 28 -34" fill="none" stroke="#ffb347" stroke-width="5.5" stroke-linecap="round" opacity="0.95"/>` +
    `<path d="M-88 -236C-96 -198 -96 -150 -84 -106" fill="none" stroke="#a9c2b9" stroke-width="4" stroke-linecap="round" opacity="0.6"/>` +
    `</g>`
  );
}

/* ================================================================== */
/* ROBERT MULDOON — ranger hat, mustache, khaki uniform, tranq rifle   */
/* ================================================================== */

export function muldoonHeadSvg(p = 'mu'): string {
  const skin = '#c8936b';
  const light = '#e2ae84';
  const shade = '#93603f';
  const deep = '#5a3826';
  return (
    `<g>` +
    // back hair / sideburns
    `<path d="M-104 -190C-114 -250 -94 -310 -46 -330C8 -350 72 -336 104 -294C118 -270 118 -230 110 -190Z" fill="#3f3427"/>` +
    // neck
    `<path d="M-48 16L-44 -82L44 -86L60 16Z" fill="${shade}"/>` +
    `<path d="M-44 -62C-16 -36 24 -30 52 -54L58 -8C26 14 -22 12 -48 -12Z" fill="${deep}" opacity="0.74"/>` +
    `<path d="M-36 -40C-20 -22 6 -14 28 -18" fill="none" stroke="${deep}" stroke-width="5" opacity="0.6"/>` +
    // ears
    `<path d="M-98 -192C-118 -194 -128 -170 -125 -146C-122 -124 -108 -112 -97 -122Z" fill="${shade}" stroke="${INK}" stroke-width="5.5" stroke-linejoin="round"/>` +
    `<path d="M100 -188C122 -190 132 -166 128 -144C124 -122 108 -110 98 -120Z" fill="${skin}" stroke="${INK}" stroke-width="5.5" stroke-linejoin="round"/>` +
    // face — square, weathered, tough
    `<path d="M-94 -174C-100 -128 -96 -90 -80 -62C-68 -40 -40 -24 -6 -22C28 -20 62 -34 84 -60C100 -80 106 -114 104 -152C102 -194 92 -238 72 -266C48 -298 10 -310 -28 -304C-68 -298 -92 -262 -98 -224Z" fill="${skin}" stroke="${INK}" stroke-width="7" stroke-linejoin="round"/>` +
    // left shade
    `<path d="M-94 -174C-100 -128 -96 -90 -80 -62C-68 -40 -42 -26 -12 -23C-40 -42 -62 -66 -74 -94C-88 -126 -94 -166 -88 -206C-84 -240 -72 -268 -54 -286C-74 -270 -92 -240 -98 -210Z" fill="${shade}" opacity="0.95"/>` +
    `<path d="M60 -214C84 -198 98 -170 100 -140C102 -112 90 -86 72 -66C84 -94 86 -126 80 -158C76 -182 70 -200 60 -214Z" fill="${light}" opacity="0.9"/>` +
    // forehead shade under hat
    `<path d="M-88 -268C-64 -288 -24 -298 16 -294C52 -290 78 -274 88 -250C74 -264 46 -274 14 -276C-22 -278 -60 -270 -88 -248Z" fill="${shade}" opacity="0.9"/>` +
    // weather lines
    `<g fill="none" stroke="${deep}" stroke-width="4" stroke-linecap="round" opacity="0.85">` +
    `<path d="M-74 -242C-58 -248 -42 -248 -28 -244M24 -244C40 -248 58 -246 72 -240M-34 -234C-16 -240 4 -240 20 -234M-78 -132C-68 -120 -62 -108 -60 -94M60 -130C70 -116 74 -100 68 -86M-52 -58C-40 -52 -28 -50 -18 -52"/>` +
    `</g>` +
    // brows — thick, lowering, stern
    `<path d="M-80 -214C-60 -228 -32 -228 -10 -216L-8 -198C-32 -210 -58 -210 -76 -198Z" fill="#3f3427"/>` +
    `<path d="M14 -216C38 -228 68 -224 86 -208L80 -194C62 -208 38 -208 18 -198Z" fill="#3f3427"/>` +
    `<path d="M-8 -230L-3 -206M10 -230L6 -206" stroke="${deep}" stroke-width="5" stroke-linecap="round"/>` +
    // eyes — narrowed, icy
    `<path d="M-64 -192C-52 -202 -30 -202 -16 -192C-28 -182 -52 -182 -64 -192Z" fill="${CREAM}"/>` +
    `<circle cx="-40" cy="-192" r="8.5" fill="#5d7f7a"/><circle cx="-40" cy="-192" r="4.6" fill="${INK}"/><circle cx="-43" cy="-195" r="2.2" fill="#fff9e9"/>` +
    `<path d="M-68 -196C-54 -206 -28 -206 -12 -193" fill="none" stroke="${INK}" stroke-width="6.5" stroke-linecap="round"/>` +
    `<path d="M-60 -184C-48 -180 -32 -180 -20 -184" fill="none" stroke="${deep}" stroke-width="3" stroke-linecap="round"/>` +
    `<path d="M14 -193C28 -203 52 -204 68 -194C54 -183 28 -183 14 -193Z" fill="${CREAM}"/>` +
    `<circle cx="40" cy="-193" r="8.5" fill="#5d7f7a"/><circle cx="40" cy="-193" r="4.6" fill="${INK}"/><circle cx="37" cy="-196" r="2.2" fill="#fff9e9"/>` +
    `<path d="M10 -197C26 -207 54 -208 72 -195" fill="none" stroke="${INK}" stroke-width="6.5" stroke-linecap="round"/>` +
    `<path d="M18 -185C30 -181 46 -181 60 -185" fill="none" stroke="${deep}" stroke-width="3" stroke-linecap="round"/>` +
    // crow's feet
    `<g fill="none" stroke="${deep}" stroke-width="3.5" stroke-linecap="round">` +
    `<path d="M-76 -190L-88 -196M-76 -184L-88 -178M76 -190L90 -196M76 -184L90 -178"/>` +
    `</g>` +
    // nose — strong, slightly crooked
    `<path d="M-10 -204C-14 -178 -22 -156 -28 -140C-22 -124 -6 -114 10 -120C20 -124 24 -136 20 -146C12 -140 0 -142 -6 -148C-4 -168 -2 -186 0 -204Z" fill="${shade}"/>` +
    `<path d="M-14 -196C-18 -174 -26 -152 -30 -138" fill="none" stroke="${light}" stroke-width="3.6" stroke-linecap="round" opacity="0.85"/>` +
    `<path d="M-26 -129C-20 -121 -10 -119 -4 -124M12 -124C18 -119 24 -123 26 -129" fill="none" stroke="${deep}" stroke-width="4.4" stroke-linecap="round"/>` +
    // mustache — thick, grey-brown, drooping
    `<path d="M-56 -102C-38 -116 -14 -116 2 -102C18 -116 44 -116 60 -102C52 -86 36 -80 18 -86C8 -90 2 -92 0 -88C-4 -92 -12 -90 -22 -86C-40 -80 -52 -86 -56 -102Z" fill="#5f5140" stroke="${INK}" stroke-width="5.5" stroke-linejoin="round"/>` +
    `<g fill="none" stroke="#c9b48c" stroke-width="3.4" stroke-linecap="round" opacity="0.85">` +
    `<path d="M-46 -102C-32 -108 -16 -108 -4 -100M10 -100C24 -108 42 -108 54 -100M-36 -92C-26 -96 -16 -96 -8 -92M16 -92C26 -96 38 -96 46 -92M-26 -98C-20 -102 -12 -102 -6 -98M20 -98C28 -102 36 -102 42 -98"/>` +
    `</g>` +
    // mouth — set, grim (mostly shadowed under the moustache)
    `<path d="M-26 -80C-12 -74 14 -74 28 -80C18 -66 8 -64 0 -64C-10 -64 -20 -68 -26 -80Z" fill="#5e382c"/>` +
    `<path d="M-28 -79C-12 -74 14 -74 30 -79" fill="none" stroke="${INK}" stroke-width="5.5" stroke-linecap="round"/>` +
    `<path d="M-16 -66C-8 -62 8 -62 16 -66" fill="none" stroke="${deep}" stroke-width="3.5" stroke-linecap="round" opacity="0.8"/>` +
    // chin & cheek crease
    `<path d="M-20 -46C-8 -40 8 -40 20 -46" fill="none" stroke="${deep}" stroke-width="4" stroke-linecap="round" opacity="0.8"/>` +
    `<path d="M-72 -130C-64 -116 -58 -102 -56 -88M62 -130C72 -114 76 -98 72 -84" fill="none" stroke="${deep}" stroke-width="4" stroke-linecap="round" opacity="0.85"/>` +
    // scar on the cheek
    `<path d="M48 -164L66 -142M62 -164L52 -146" stroke="#8a4a36" stroke-width="4" stroke-linecap="round" opacity="0.8"/>` +
    // warm rim light
    `<path d="M98 -210C106 -174 104 -132 92 -96C80 -64 56 -42 28 -30" fill="none" stroke="#ffd166" stroke-width="5.5" stroke-linecap="round" opacity="0.9"/>` +
    `<path d="M-96 -230C-104 -192 -104 -144 -90 -100" fill="none" stroke="#a9c2b9" stroke-width="4" stroke-linecap="round" opacity="0.7"/>` +
    // ---- wide-brim ranger hat ----
    // brim underside
    `<path d="M-198 -256C-176 -234 -130 -220 -84 -214C-38 -208 28 -208 88 -216C142 -224 182 -238 200 -256C184 -236 144 -222 94 -214C30 -204 -42 -206 -92 -216C-134 -224 -176 -242 -198 -256Z" fill="#3a3220"/>` +
    // brim top — wide, slightly curled at the sides
    `<path d="M-198 -260C-178 -290 -122 -306 -48 -310C34 -314 122 -302 180 -278C198 -270 204 -260 198 -250C180 -234 142 -226 96 -224C42 -222 -8 -228 -52 -240C-100 -254 -150 -254 -182 -244C-196 -240 -204 -250 -198 -260Z" fill="url(#${p}Hat)" stroke="${INK}" stroke-width="7.5" stroke-linejoin="round"/>` +
    `<path d="M-184 -268C-140 -294 -72 -306 0 -306C68 -306 134 -296 180 -276" fill="none" stroke="#ffe2ad" stroke-width="4.5" stroke-linecap="round" opacity="0.85"/>` +
    `<path d="M-180 -248C-146 -256 -104 -258 -62 -250M-38 -240C4 -230 48 -226 96 -228C140 -230 176 -240 196 -254" fill="none" stroke="#4a3a25" stroke-width="4.5" stroke-linecap="round" opacity="0.75"/>` +
    `<path d="M-198 -260C-178 -290 -134 -304 -86 -310M198 -252C180 -234 150 -224 112 -220" fill="none" stroke="#a9c2b9" stroke-width="3.5" stroke-linecap="round" opacity="0.6"/>` +
    // crown — pinched campaign shape
    `<path d="M-102 -292C-104 -342 -82 -372 -34 -380C8 -388 60 -382 92 -356C110 -340 114 -312 110 -286Z" fill="url(#${p}Hat)" stroke="${INK}" stroke-width="7.5" stroke-linejoin="round"/>` +
    `<path d="M-98 -298C-100 -338 -80 -364 -44 -374C-60 -352 -66 -324 -60 -294Z" fill="#7a6840"/>` +
    `<path d="M42 -376C78 -364 102 -334 108 -296C92 -320 64 -344 28 -354Z" fill="#e2c084" opacity="0.9"/>` +
    `<path d="M-12 -380C-4 -352 2 -324 2 -294L28 -292C26 -324 20 -352 12 -382Z" fill="#6f6038"/>` +
    `<path d="M6 -378C12 -350 16 -322 16 -294" fill="none" stroke="#4a3a25" stroke-width="4" stroke-linecap="round"/>` +
    // band + original ranger badge
    `<path d="M-103 -294C-48 -308 48 -306 111 -286L110 -266C48 -288 -48 -290 -103 -276Z" fill="#2b2a1e" stroke="${INK}" stroke-width="5.5" stroke-linejoin="round"/>` +
    `<path d="M-94 -288C-42 -300 46 -298 104 -280" fill="none" stroke="#8a7a4e" stroke-width="3" stroke-linecap="round" opacity="0.9"/>` +
    `<path d="M58 -298L70 -304L82 -298L80 -282L70 -276L60 -282Z" fill="url(#${p}Gold)" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/>` +
    `<circle cx="70" cy="-290" r="4" fill="${INK}"/>` +
    // rim lights on hat
    `<path d="M110 -286C114 -314 104 -344 86 -360" fill="none" stroke="#ffd166" stroke-width="5" stroke-linecap="round" opacity="0.9"/>` +
    `<path d="M180 -278C198 -270 204 -260 198 -250" fill="none" stroke="#ffd166" stroke-width="4.5" stroke-linecap="round" opacity="0.85"/>` +
    `<path d="M-102 -292C-104 -340 -84 -370 -40 -380" fill="none" stroke="#a9c2b9" stroke-width="4" stroke-linecap="round" opacity="0.6"/>` +
    `</g>`
  );
}

export function headFor(char: CharKey, p: string): string {
  switch (char) {
    case 'grant':
      return grantHeadSvg(p);
    case 'sattler':
      return sattlerHeadSvg(p);
    case 'malcolm':
      return malcolmHeadSvg(p);
    case 'muldoon':
      return muldoonHeadSvg(p);
  }
}

export const HEAD_PREFIX: Record<CharKey, string> = { grant: 'gr', sattler: 'sa', malcolm: 'ma', muldoon: 'mu' };
