/**
 * Original creature silhouettes for the screen artwork: T-Rex (head + full
 * body), raptor, triceratops and brachiosaurus. Drawn as layered paper-cut
 * shapes with rim light, eye glow and screen-print detail. Never traced from
 * film stills or existing logos.
 */
import { PALETTE as P } from '../tokens';

export interface CreatureRim {
  /** Cold rim-light colour (lightning / moon). */
  cold?: string;
  /** Warm rim-light colour (lamps / fire). */
  warm?: string;
  /** Eye core colour. */
  eye?: string;
  /** Body base colour. */
  body?: string;
  /** Body mid-tone for planes / folds. */
  mid?: string;
  /** Shadow rim. */
  dark?: string;
}

const DEFAULT_RIM: Required<CreatureRim> = {
  cold: P.mist,
  warm: P.amber,
  eye: P.gold,
  body: P.ink,
  mid: P.teal,
  dark: P.black,
};

/* ------------------------------------------------------------------ */
/* T-Rex head, three-quarter profile facing left, jaws open.           */
/* Local box ≈ 0..900 × 0..760. Origin at upper-left.                  */
/* ------------------------------------------------------------------ */

export function trexHeadSvg(rim: CreatureRim = {}): string {
  const c = { ...DEFAULT_RIM, ...rim };
  // Upper skull + neck + shoulder mass (includes upper jaw and brow).
  const skull =
    'M34 274C42 246 74 230 110 224C150 216 176 206 196 188C214 166 234 148 262 138C292 126 332 124 370 132C414 142 450 164 486 190C526 220 560 248 606 270C660 292 718 300 780 308C830 316 864 356 880 420L900 560L900 760L700 760C672 700 640 640 604 588C560 536 520 492 494 452C478 428 466 404 468 388C430 366 388 352 344 344C292 334 236 322 182 308C140 298 92 288 56 280Z';
  // Lower jaw, hinged open.
  const lowerJaw =
    'M468 396C460 430 442 464 414 492C372 532 314 558 250 570C196 580 148 570 116 548C98 534 86 516 90 500C96 484 116 480 140 484C196 494 260 484 316 462C362 442 400 414 430 388Z';
  // Mouth cavity.
  const mouth =
    'M42 276C120 296 240 322 340 342C400 354 440 368 466 388L452 430C380 476 270 512 180 520C120 524 76 508 58 476C44 446 42 360 42 276Z';
  const tongue =
    'M154 470C204 448 282 430 362 432C404 436 424 454 412 472C370 498 280 514 200 512C166 506 146 490 154 470Z';

  // Upper teeth (hung from the upper jaw, pointing down).
  const upperTeeth: [number, number, number, number][] = [
    [106, 290, 8, 26], [138, 298, 7, 18], [170, 306, 8, 22], [204, 314, 9, 32],
    [240, 322, 8, 22], [272, 330, 9, 26], [306, 338, 10, 38], [342, 346, 8, 22],
    [372, 352, 8, 28], [400, 360, 7, 18], [426, 368, 6, 15],
  ];
  const lowerTeeth: [number, number, number, number][] = [
    [150, 484, 7, 22], [180, 490, 8, 26], [212, 490, 8, 24], [244, 486, 9, 30],
    [278, 480, 8, 24], [310, 470, 9, 30], [342, 458, 8, 24], [374, 442, 9, 28],
    [402, 424, 8, 22], [426, 408, 7, 16],
  ];

  // Dorsal spines along the neck / shoulder.
  const spines: [number, number, number, number][] = [
    [566, 252, 18, 30], [612, 274, 20, 34], [662, 292, 20, 36], [714, 300, 22, 38],
    [766, 308, 22, 38], [818, 320, 22, 36], [862, 350, 20, 34],
  ];

  return (
    `<g>` +
    // dorsal spines behind the body silhouette
    `<g fill="${c.body}">` +
    spines.map(([x, y, w, h]) => `<path d="M${x - w} ${y + h * 0.3}L${x + w * 0.2} ${y - h}L${x + w} ${y + h * 0.42}Z"/>`).join('') +
    `</g>` +
    // cold rim glow under the silhouette edge (lightning backlight)
    `<g filter="url(#creatureBlur)" opacity="0.85"><path d="${skull}" fill="none" stroke="${c.cold}" stroke-width="14"/></g>` +
    // mouth cavity + tongue
    `<path d="${mouth}" fill="#1b0c0a"/>` +
    `<path d="${mouth}" fill="url(#trexMouth)"/>` +
    `<path d="${tongue}" fill="#6e211b"/>` +
    `<path d="M180 480C240 458 320 446 388 448C398 456 392 468 378 474C320 488 250 496 196 490Z" fill="#a52f24" opacity="0.75"/>` +
    // lower jaw
    `<path d="${lowerJaw}" fill="${c.body}"/>` +
    // lower teeth
    `<g fill="#eadcc0">` +
    lowerTeeth.map(([x, y, w, h]) => `<path d="M${x - w} ${y + 3}L${x + w} ${y + 3}L${x + 1} ${y - h}Z"/>`).join('') +
    `</g>` +
    `<g fill="#cbb78d" opacity="0.85">` +
    lowerTeeth.map(([x, y, w, h]) => `<path d="M${x + 1} ${y - h}L${x + w} ${y + 3}L${x + w * 0.45} ${y - h * 0.15}Z"/>`).join('') +
    `</g>` +
    // upper teeth
    `<g fill="#f6ecd6">` +
    upperTeeth.map(([x, y, w, h]) => `<path d="M${x - w} ${y - 4}L${x + w} ${y - 4}L${x + 1} ${y + h}Z"/>`).join('') +
    `</g>` +
    `<g fill="#cbb78d" opacity="0.85">` +
    upperTeeth.map(([x, y, w, h]) => `<path d="M${x + 1} ${y + h}L${x + w} ${y - 4}L${x + w * 0.4} ${y + h * 0.2}Z"/>`).join('') +
    `</g>` +
    // main skull / neck / body
    `<path d="${skull}" fill="${c.body}"/>` +
    // warm underlight on the jaw & throat
    `<g filter="url(#creatureBlur2)" opacity="0.9">` +
    `<path d="M96 502C134 546 208 566 286 558C350 550 406 520 440 478" fill="none" stroke="${c.warm}" stroke-width="9"/>` +
    `<path d="M476 418C512 468 556 528 626 592C652 616 672 664 690 712" fill="none" stroke="${c.warm}" stroke-width="7" opacity="0.65"/>` +
    `</g>` +
    // mid-tone planes: brow, cheek, neck folds, shoulder
    `<path d="M214 164C240 146 282 140 318 150C334 156 344 168 348 182C322 168 292 162 262 170C244 174 226 180 212 192Z" fill="${c.mid}"/>` +
    `<path d="M356 190C390 182 420 198 438 226C452 250 452 280 440 302C420 270 396 244 360 230C346 222 342 198 356 190Z" fill="${c.mid}" opacity="0.85"/>` +
    `<path d="M492 262C528 286 550 322 560 362C548 330 522 302 486 286Z" fill="${c.mid}" opacity="0.8"/>` +
    `<path d="M586 318C624 340 654 382 666 430C650 390 618 354 578 338Z" fill="${c.mid}" opacity="0.7"/>` +
    `<path d="M706 350C746 374 774 422 782 474C764 428 734 388 698 370Z" fill="${c.mid}" opacity="0.6"/>` +
    `<path d="M78 236C102 224 140 218 174 214C150 226 120 240 100 258C88 252 80 246 78 236Z" fill="${c.mid}" opacity="0.9"/>` +
    // brow ridge / skull ridge cold highlight
    `<path d="M232 152C260 132 310 126 356 136C402 146 444 168 486 196C522 222 556 250 600 270C652 292 712 300 776 308C828 316 862 356 878 420" fill="none" stroke="${c.cold}" stroke-width="6" opacity="0.95" stroke-linecap="round"/>` +
    `<path d="M246 146C278 134 316 132 352 140C386 148 416 164 446 184" fill="none" stroke="#fff9e9" stroke-width="2" opacity="0.55" stroke-linecap="round"/>` +
    // snout ridge & nostril
    `<path d="M52 262C68 242 98 232 132 226" fill="none" stroke="${c.cold}" stroke-width="3.5" opacity="0.7" stroke-linecap="round"/>` +
    `<path d="M60 246C68 238 82 236 92 242C86 250 72 254 60 246Z" fill="${c.dark}"/>` +
    `<path d="M96 232C108 226 122 224 134 226" fill="none" stroke="${c.cold}" stroke-width="2.5" opacity="0.5" stroke-linecap="round"/>` +
    // cheek & jaw creases
    `<g fill="none" stroke="${c.dark}" stroke-width="4" opacity="0.85" stroke-linecap="round">` +
    `<path d="M372 242C398 266 414 296 420 330"/>` +
    `<path d="M454 340C470 350 482 364 488 380"/>` +
    `<path d="M508 332C540 360 560 396 566 436"/>` +
    `<path d="M576 372C604 406 620 446 624 488"/>` +
    `<path d="M130 548C170 566 224 574 282 566"/>` +
    `</g>` +
    // scars
    `<g fill="none" stroke="${c.mid}" stroke-width="3.2" opacity="0.8" stroke-linecap="round">` +
    `<path d="M318 230L352 262M346 222L326 268"/>` +
    `<path d="M520 380L548 408M540 372L524 414"/>` +
    `</g>` +
    // eye socket, brow shadow, glowing iris
    `<path d="M230 190C244 166 272 156 302 164C320 170 332 180 338 194C320 212 288 218 258 210C244 206 234 200 230 190Z" fill="${c.dark}"/>` +
    `<path d="M220 180C238 154 270 140 306 142C330 144 350 156 362 176C338 160 306 154 278 160C256 164 236 172 220 184Z" fill="${c.mid}"/>` +
    `<path d="M240 190C256 174 286 169 310 181C292 197 260 201 240 190Z" fill="${c.eye}"/>` +
    `<ellipse cx="277" cy="187" rx="5.8" ry="14.5" fill="${c.dark}" transform="rotate(6 277 187)"/>` +
    `<circle cx="272" cy="180" r="3.4" fill="#fff9e9"/>` +
    `<circle cx="281" cy="194" r="1.8" fill="${c.warm}"/>` +
    `<circle cx="280" cy="188" r="42" fill="url(#trexEyeGlow)"/>` +
    // wet highlights / rain sheen
    `<g fill="none" stroke="${c.cold}" stroke-width="2.4" opacity="0.55" stroke-linecap="round">` +
    `<path d="M392 160C420 178 444 198 462 218"/>` +
    `<path d="M636 302C664 314 692 320 720 324"/>` +
    `<path d="M840 396C854 426 862 458 866 492"/>` +
    `<path d="M110 552C150 572 202 580 252 578"/>` +
    `</g>` +
    `<g fill="none" stroke="${c.warm}" stroke-width="2.2" opacity="0.55" stroke-linecap="round">` +
    `<path d="M126 538C164 558 214 568 268 564"/>` +
    `<path d="M474 428C500 466 530 504 566 538"/>` +
    `</g>` +
    `</g>`
  );
}

/** Shared defs for every creature silhouette. Include once per scene. */
export const CREATURE_DEFS =
  `<linearGradient id="trexMouth" x1="0" y1="0" x2="0.6" y2="1"><stop offset="0" stop-color="#080403"/><stop offset="0.55" stop-color="#1e0c09"/><stop offset="1" stop-color="#3c1410"/></linearGradient>` +
  `<radialGradient id="trexEyeGlow" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#ffd166" stop-opacity="0.85"/><stop offset="0.4" stop-color="#ff8a3c" stop-opacity="0.42"/><stop offset="1" stop-color="#ff8a3c" stop-opacity="0"/></radialGradient>` +
  `<radialGradient id="raptorEyeGlow" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#ffd166" stop-opacity="0.9"/><stop offset="0.45" stop-color="#ff8a3c" stop-opacity="0.4"/><stop offset="1" stop-color="#ff8a3c" stop-opacity="0"/></radialGradient>` +
  `<filter id="creatureBlur" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="10"/></filter>` +
  `<filter id="creatureBlur2" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="6"/></filter>`;

/* ------------------------------------------------------------------ */
/* Raptor: crouched stalking profile facing left.                      */
/* Local box ≈ 0..620 × 0..320.                                        */
/* ------------------------------------------------------------------ */

export function raptorSvg(rim: CreatureRim = {}): string {
  const c = { ...DEFAULT_RIM, ...rim };
  // Main silhouette: head (mouth slightly open) + neck + back + tail + belly.
  const body =
    'M22 122C32 110 48 102 66 98C82 94 98 92 112 86C126 78 142 72 160 72C178 72 194 82 208 92C220 102 236 108 258 110C286 112 312 100 342 98C372 96 400 100 428 108C452 114 474 104 502 88C536 70 578 46 616 26C580 68 540 108 496 136C480 148 462 158 440 160C414 162 390 172 364 182C334 194 304 200 280 198C262 196 248 184 236 170C226 160 216 152 204 148C190 158 168 168 144 174C122 180 98 180 84 172C74 166 76 154 88 148C102 142 122 144 144 148C162 150 182 150 198 146C210 144 220 140 228 134C204 128 178 128 152 130C120 132 84 134 54 130C40 128 28 126 22 122Z';
  // Lower jaw (slightly dropped for a snarl).
  const jaw = 'M92 150C112 150 140 154 168 160C186 164 202 164 214 160L210 174C190 182 164 184 140 182C120 180 100 172 90 162Z';
  // Far leg (lifted, sickle claw ready) and near leg.
  const farLeg =
    'M424 152C448 148 470 160 480 184C488 204 484 228 470 246L486 268L468 280L496 300L470 306L448 286L462 266L446 252C450 230 442 204 420 190Z';
  const nearLeg =
    'M412 146C438 146 462 164 468 192C474 218 464 242 444 258L452 286L482 298L478 312L438 312L428 288L402 292L372 308L354 306L362 292L398 276L394 260C372 242 362 218 368 194C374 168 390 148 412 146Z';
  // Small arms with claws.
  const arm = 'M278 186C292 194 306 206 314 222L326 226L334 240L322 242L320 232L308 228L296 238L286 230L294 218C282 208 272 198 266 190Z';

  return (
    `<g>` +
    // tail tip / far leg behind
    `<path d="${farLeg}" fill="${c.body}"/>` +
    // cold backlight rim
    `<g filter="url(#creatureBlur)" opacity="0.8"><path d="${body}" fill="none" stroke="${c.cold}" stroke-width="9"/></g>` +
    // legs
    `<path d="${nearLeg}" fill="${c.body}"/>` +
    `<path d="M372 296C354 300 338 304 322 312C316 314 314 308 320 304L344 294" fill="none" stroke="${c.body}" stroke-width="8" stroke-linecap="round"/>` +
    // raised sickle claw on far foot
    `<path d="M486 268C504 274 514 288 510 302C500 294 490 286 476 280Z" fill="${c.body}"/>` +
    `<path d="M486 288C490 300 484 312 472 318C476 306 474 296 468 280Z" fill="${c.body}"/>` +
    // body mass
    `<path d="${body}" fill="${c.body}"/>` +
    // lower jaw
    `<path d="${jaw}" fill="${c.body}"/>` +
    // teeth
    `<g fill="#f4e9cf">` +
    `<path d="M58 128L64 142L70 127Z"/><path d="M78 130L84 146L90 131Z"/><path d="M100 133L106 148L112 134Z"/><path d="M124 135L130 152L136 136Z"/><path d="M148 136L154 152L160 137Z"/><path d="M174 136L179 150L184 135Z"/><path d="M198 138L203 148L208 136Z"/>` +
    `<path d="M100 158L105 148L111 159Z"/><path d="M124 162L130 150L136 164Z"/><path d="M150 165L155 152L162 166Z"/><path d="M176 166L181 154L186 165Z"/>` +
    `</g>` +
    // arm
    `<path d="${arm}" fill="${c.body}"/>` +
    `<path d="M314 222L306 234M322 226L316 240M330 228L326 242" stroke="${c.body}" stroke-width="4" stroke-linecap="round"/>` +
    // mid-tone planes: thigh, shoulder, neck, brow, tail stripes
    `<path d="M388 158C414 152 444 164 456 190C462 210 456 232 440 246C428 222 414 200 386 186Z" fill="${c.mid}"/>` +
    `<path d="M300 114C330 106 358 106 386 114C368 124 342 132 316 132Z" fill="${c.mid}" opacity="0.9"/>` +
    `<path d="M244 118C262 134 280 152 298 166C284 178 262 184 246 178C238 158 236 136 244 118Z" fill="${c.mid}" opacity="0.8"/>` +
    `<path d="M130 82C146 74 168 74 184 82C172 88 152 90 136 90Z" fill="${c.mid}"/>` +
    `<g fill="none" stroke="${c.dark}" stroke-width="4" opacity="0.85" stroke-linecap="round">` +
    `<path d="M352 114C356 132 352 148 342 160M382 110C386 128 380 146 370 158M412 114C416 130 410 146 400 158M444 118C448 134 442 148 432 158M476 104C480 118 476 132 466 144M208 110C224 116 238 124 250 136"/>` +
    `</g>` +
    `<g fill="none" stroke="${c.mid}" stroke-width="2.2" opacity="0.7" stroke-linecap="round">` +
    `<path d="M500 98C524 84 552 64 578 44M512 118C536 106 560 88 584 68"/>` +
    `</g>` +
    // cold top rim
    `<path d="M26 120C42 104 70 96 100 88C120 82 140 72 162 72C184 72 202 86 218 98C238 110 266 112 292 108C324 102 356 96 386 100C414 104 440 114 466 114C494 112 520 94 552 70C574 54 596 38 616 26" fill="none" stroke="${c.cold}" stroke-width="3.6" opacity="0.9" stroke-linecap="round"/>` +
    `<path d="M236 178C244 190 256 196 272 198C302 202 332 192 362 180" fill="none" stroke="${c.warm}" stroke-width="3" opacity="0.6" stroke-linecap="round"/>` +
    // eye
    `<path d="M122 92C134 82 152 80 166 86C154 96 136 98 122 92Z" fill="${c.eye}"/>` +
    `<ellipse cx="142" cy="90" rx="2.8" ry="7.5" fill="${c.dark}" transform="rotate(8 142 90)"/>` +
    `<circle cx="140" cy="86" r="1.7" fill="#fff9e9"/>` +
    `<circle cx="143" cy="91" r="16" fill="url(#raptorEyeGlow)"/>` +
    `<path d="M114 82C130 72 150 70 168 78" fill="none" stroke="${c.mid}" stroke-width="4" stroke-linecap="round"/>` +
    // wet highlights
    `<g fill="none" stroke="${c.cold}" stroke-width="2" opacity="0.5" stroke-linecap="round">` +
    `<path d="M260 118C282 130 300 146 312 164M330 108C352 120 370 138 380 158M480 126C510 110 544 86 578 56"/>` +
    `</g>` +
    `</g>`
  );
}


/* ------------------------------------------------------------------ */
/* T-Rex full body, mid-stride facing left, roaring.                   */
/* Local box ≈ 0..1000 × 0..680.                                       */
/* ------------------------------------------------------------------ */

export function trexBodySvg(rim: CreatureRim = {}): string {
  const c = { ...DEFAULT_RIM, ...rim };
  // Upper body: snout, skull, neck, back, tail, belly and throat.
  const body =
    'M18 158C26 134 48 120 78 112C100 106 118 102 134 90C150 74 172 64 198 64C222 64 242 76 258 92C272 106 286 120 300 132C324 144 352 150 380 160C410 172 438 180 468 184C520 190 574 200 624 220C660 236 688 260 708 290C750 282 804 262 858 232C902 208 948 180 992 152C970 192 938 228 900 258C864 286 822 312 782 332C754 346 726 354 698 358C654 374 608 384 562 390C518 394 478 388 446 372C414 356 388 336 364 314C338 290 316 264 302 234C292 214 284 194 278 178C242 182 198 184 154 180C114 176 66 168 18 158Z';
  // Lower jaw, dropped open.
  const jaw =
    'M280 164C272 198 256 232 230 256C202 282 166 296 130 296C102 296 76 288 64 274C56 264 60 252 74 246C94 238 120 242 144 246C176 250 208 240 234 218C250 204 262 186 270 170Z';
  const mouth =
    'M42 162C92 168 162 178 232 182C254 184 270 178 280 166L268 212C250 248 216 274 174 288C130 300 82 294 60 274C46 260 40 226 38 190Z';
  const tongue =
    'M118 254C162 232 222 218 272 224C288 228 292 244 280 256C246 278 190 290 140 284C114 278 106 266 118 254Z';
  // Dorsal spines along neck / back / tail base.
  const spines: [number, number, number, number][] = [
    [318, 128, 16, 26], [366, 142, 18, 28], [416, 160, 18, 30], [470, 174, 20, 32],
    [528, 184, 20, 32], [586, 198, 20, 32], [642, 218, 19, 30], [690, 248, 17, 26],
    [748, 258, 15, 22], [804, 246, 14, 20], [862, 220, 12, 18],
  ];
  // Near leg (planted, mid-stride) and far leg.
  const farLeg =
    'M462 310C414 318 370 350 350 396C332 438 340 482 370 512L354 548L386 574L434 590L446 618L410 644L366 650L340 660L332 644L364 630L390 610L374 584L338 556C310 514 300 458 326 406C358 342 410 306 462 310Z';
  const nearLeg =
    'M700 300C650 294 594 316 558 362C526 402 508 452 516 498C522 534 548 562 584 578L566 610L530 630L494 656L456 668L430 660L446 640L488 618L512 598L488 582C452 566 424 526 418 476C410 418 442 350 510 316C560 292 630 286 700 300Z';
  const arm = 'M414 334C398 348 386 366 380 386L366 398L358 414L374 416L382 404L396 400L406 410L420 396L412 380C418 366 426 352 434 342Z';
  const upperTeeth: [number, number, number, number][] = [
    [68, 174, 7, 20], [96, 177, 6, 14], [126, 179, 7, 18], [158, 179, 8, 26],
    [192, 179, 7, 18], [222, 180, 7, 20], [248, 180, 8, 24], [266, 176, 6, 14],
  ];
  const lowerTeeth: [number, number, number, number][] = [
    [106, 244, 6, 18], [132, 248, 7, 22], [160, 248, 7, 20], [186, 244, 8, 24],
    [212, 236, 7, 20], [236, 222, 7, 22], [252, 204, 6, 16],
  ];
  return (
    `<g>` +
    // spines behind silhouette
    `<g fill="${c.body}">` +
    spines.map(([x, y, w, h]) => `<path d="M${x - w} ${y + h * 0.32}L${x + w * 0.18} ${y - h}L${x + w} ${y + h * 0.44}Z"/>`).join('') +
    `</g>` +
    // cold backlight halo
    `<g filter="url(#creatureBlur)" opacity="0.8"><path d="${body}" fill="none" stroke="${c.cold}" stroke-width="12"/></g>` +
    // far leg & arm
    `<path d="${farLeg}" fill="${c.body}"/>` +
    `<path d="${arm}" fill="${c.body}"/>` +
    `<path d="M380 386L368 400M392 396L384 414M374 404L362 416" stroke="${c.body}" stroke-width="5" stroke-linecap="round"/>` +
    // mouth cavity, tongue, lower jaw, teeth
    `<path d="${mouth}" fill="#170a08"/>` +
    `<path d="${mouth}" fill="url(#trexMouth)"/>` +
    `<path d="${tongue}" fill="#74221b"/>` +
    `<path d="M150 270C196 250 248 240 288 244C296 252 290 264 276 270C232 284 182 288 150 282Z" fill="#a52f24" opacity="0.8"/>` +
    `<path d="${jaw}" fill="${c.body}"/>` +
    `<g fill="#eadcc0">` + lowerTeeth.map(([x, y, w, h]) => `<path d="M${x - w} ${y + 3}L${x + w} ${y + 3}L${x + 1} ${y - h}Z"/>`).join('') + `</g>` +
    `<g fill="#cbb78d" opacity="0.85">` + lowerTeeth.map(([x, y, w, h]) => `<path d="M${x + 1} ${y - h}L${x + w} ${y + 3}L${x + w * 0.45} ${y - h * 0.15}Z"/>`).join('') + `</g>` +
    `<g fill="#f6ecd6">` + upperTeeth.map(([x, y, w, h]) => `<path d="M${x - w} ${y - 4}L${x + w} ${y - 4}L${x + 1} ${y + h}Z"/>`).join('') + `</g>` +
    `<g fill="#cbb78d" opacity="0.85">` + upperTeeth.map(([x, y, w, h]) => `<path d="M${x + 1} ${y + h}L${x + w} ${y - 4}L${x + w * 0.4} ${y + h * 0.2}Z"/>`).join('') + `</g>` +
    // main body
    `<path d="${body}" fill="${c.body}"/>` +
    // near leg
    `<path d="${nearLeg}" fill="${c.body}"/>` +
    // claws on feet
    `<g fill="${c.body}">` +
    `<path d="M458 652L414 668L438 650L452 638Z"/><path d="M472 664L424 684L448 660L468 648Z"/><path d="M494 640L446 652L470 632L488 622Z"/>` +
    `<path d="M430 660L404 674L424 650Z"/><path d="M446 640L418 650L438 630Z"/>` +
    `<path d="M340 660L314 650L334 642Z"/><path d="M332 644L308 650L326 632Z"/><path d="M366 650L344 668L360 644Z"/><path d="M386 640L360 652L378 630Z"/>` +
    `</g>` +
    // warm underlight / lamp rim along belly, jaw & legs
    `<g filter="url(#creatureBlur2)" opacity="0.9">` +
    `<path d="M80 276C130 296 190 292 240 272C256 262 270 246 280 224" fill="none" stroke="${c.warm}" stroke-width="8"/>` +
    `<path d="M330 300C368 344 420 376 490 388C546 394 610 384 676 362" fill="none" stroke="${c.warm}" stroke-width="8" opacity="0.8"/>` +
    `<path d="M470 410C452 460 456 510 494 552C512 574 548 592 594 580" fill="none" stroke="${c.warm}" stroke-width="7" opacity="0.7"/>` +
    `</g>` +
    // mid-tone planes
    `<path d="M296 144C324 156 350 168 380 174C356 182 326 180 300 166C288 158 286 146 296 144Z" fill="${c.mid}" opacity="0.9"/>` +
    `<path d="M420 196C468 202 520 214 566 234C528 234 478 228 436 216Z" fill="${c.mid}" opacity="0.8"/>` +
    `<path d="M600 252C640 270 664 300 676 340C652 312 622 290 584 278Z" fill="${c.mid}" opacity="0.75"/>` +
    `<path d="M716 300C756 302 800 292 848 268C808 300 762 322 720 332Z" fill="${c.mid}" opacity="0.7"/>` +
    `<path d="M540 330C576 344 598 372 600 408C580 378 552 358 520 350Z" fill="${c.mid}" opacity="0.6"/>` +
    `<path d="M330 352C348 392 380 424 422 444C380 438 344 412 320 376Z" fill="${c.mid}" opacity="0.6"/>` +
    // cold top rim
    `<path d="M24 158C40 128 76 106 120 96C142 82 166 66 198 64C228 62 250 80 270 102C296 126 340 148 388 162C440 178 500 184 560 196C608 206 660 226 696 260" fill="none" stroke="${c.cold}" stroke-width="5.5" opacity="0.9" stroke-linecap="round"/>` +
    `<path d="M210 80C236 84 254 98 268 116C288 138 322 156 360 170" fill="none" stroke="#fff9e9" stroke-width="2.6" opacity="0.55" stroke-linecap="round"/>` +
    // tail top rim
    `<path d="M714 288C760 278 812 260 864 230C904 208 950 180 992 152" fill="none" stroke="${c.cold}" stroke-width="4.5" opacity="0.75" stroke-linecap="round"/>` +
    // skin folds / stripes
    `<g fill="none" stroke="${c.dark}" stroke-width="4.5" opacity="0.85" stroke-linecap="round">` +
    `<path d="M340 176C364 196 386 222 400 250"/><path d="M394 196C420 216 440 244 450 276"/>` +
    `<path d="M470 206C496 226 514 254 520 286"/><path d="M552 222C580 242 598 268 604 300"/>` +
    `<path d="M636 260C660 278 676 304 682 334"/><path d="M520 330C548 354 562 384 566 420"/>` +
    `<path d="M592 332C618 356 634 386 636 424"/><path d="M674 352C700 372 718 400 722 432"/>` +
    `<path d="M790 314C820 300 850 284 878 264"/>` +
    `</g>` +
    `<g fill="none" stroke="${c.cold}" stroke-width="2.6" opacity="0.5" stroke-linecap="round">` +
    `<path d="M320 150C352 166 384 172 414 174"/><path d="M482 200C520 208 556 220 588 236"/><path d="M746 284C794 270 840 250 886 222"/>` +
    `</g>` +
    // dorsal stripe patches
    `<g fill="${c.mid}" opacity="0.55">` +
    `<path d="M452 190L470 186L476 210L458 214Z"/><path d="M512 198L532 196L536 220L516 224Z"/><path d="M574 212L594 212L596 238L578 240Z"/><path d="M640 234L658 240L654 264L636 260Z"/><path d="M762 278L784 270L790 290L768 298Z"/><path d="M834 248L854 236L862 256L842 268Z"/>` +
    `</g>` +
    // scars
    `<g fill="none" stroke="${c.mid}" stroke-width="3.4" opacity="0.9" stroke-linecap="round"><path d="M494 328L516 356M512 322L492 362"/><path d="M438 238L460 260M456 232L440 266"/></g>` +
    // eye + brow
    `<path d="M136 108C150 94 178 88 204 96C192 110 166 116 144 114Z" fill="${c.eye}"/>` +
    `<ellipse cx="172" cy="103" rx="5" ry="10" fill="${c.dark}" transform="rotate(8 172 103)"/>` +
    `<circle cx="168" cy="98" r="2.6" fill="#fff9e9"/>` +
    `<circle cx="174" cy="104" r="28" fill="url(#trexEyeGlow)"/>` +
    `<path d="M120 96C140 76 176 66 208 74C234 80 252 94 264 112C240 96 206 90 176 94C156 96 136 102 120 112Z" fill="${c.mid}"/>` +
    `<path d="M104 120C112 110 122 106 134 106" fill="none" stroke="${c.cold}" stroke-width="3.4" stroke-linecap="round" opacity="0.7"/>` +
    // wet highlights
    `<g fill="none" stroke="${c.cold}" stroke-width="2.6" opacity="0.55" stroke-linecap="round">` +
    `<path d="M272 132C300 150 330 164 362 174"/><path d="M610 226C650 242 680 264 700 292"/><path d="M770 290C800 282 828 270 854 252"/><path d="M474 430C462 464 462 496 478 524"/>` +
    `</g>` +
    `<g fill="none" stroke="${c.warm}" stroke-width="2.6" opacity="0.6" stroke-linecap="round">` +
    `<path d="M104 286C144 300 190 302 230 292"/><path d="M500 390C556 398 616 390 674 370"/><path d="M486 560C510 584 550 594 590 586"/>` +
    `</g>` +
    `</g>`
  );
}

/* ------------------------------------------------------------------ */
/* Triceratops resting (calm, non-threatening) — facing left.          */
/* Local box ≈ 0..420 × 0..250.                                        */
/* ------------------------------------------------------------------ */

export function trikeSvg(rim: CreatureRim = {}): string {
  const c = { ...DEFAULT_RIM, ...rim };
  return (
    `<g>` +
    // far legs, tail
    `<path d="M226 292L218 356L260 362L276 306Z" fill="${c.dark}"/>` +
    `<path d="M436 294L430 362L474 366L488 304Z" fill="${c.dark}"/>` +
    `<path d="M470 202C506 194 542 202 572 226C544 244 512 252 484 260Z" fill="${c.body}"/>` +
    // barrel body
    `<path d="M164 232C186 196 244 170 306 162C370 154 440 160 482 184C522 206 542 246 534 286C526 324 488 344 438 350C378 358 302 352 246 336C200 322 160 298 144 268C132 250 142 240 164 232Z" fill="${c.body}"/>` +
    // near legs with toes
    `<path d="M168 286L152 362L214 370L232 304Z" fill="${c.body}"/>` +
    `<path d="M404 308L396 372L462 376L476 314Z" fill="${c.body}"/>` +
    `<path d="M152 362L134 372L150 354ZM164 366L144 380L162 358ZM216 370L238 378L220 362Z" fill="${c.body}"/>` +
    `<path d="M396 372L378 382L394 364ZM410 374L394 388L410 366ZM462 376L484 384L466 368Z" fill="${c.body}"/>` +
    // frill — big scalloped shield behind the head
    `<path d="M156 74C174 42 214 22 262 26C286 28 308 38 326 54C350 42 384 54 402 82C420 110 422 148 408 178C424 198 420 228 400 246C382 262 356 264 334 254C318 270 290 270 268 958Z" fill="none"/>` +
    // (frill proper)
    `<path d="M154 72C174 38 216 18 264 24C300 28 330 48 346 78C372 76 398 96 410 128C422 160 416 198 394 222C392 246 372 264 346 266C326 268 306 260 292 246C272 260 244 256 224 238L196 240Z" fill="${c.mid}" stroke="${c.body}" stroke-width="8" stroke-linejoin="round"/>` +
    `<path d="M172 78C194 50 228 34 264 38C292 42 316 58 330 82C354 82 376 98 388 124C398 150 394 180 378 202C374 222 358 236 338 238C322 240 306 232 294 220C276 232 252 230 234 216L210 220Z" fill="none" stroke="${c.cold}" stroke-width="4" opacity="0.72" stroke-linecap="round"/>` +
    `<g fill="none" stroke="${c.body}" stroke-width="6" stroke-linecap="round" opacity="0.9">` +
    `<path d="M270 58L276 100M310 74L300 108M344 104L322 128M366 144L336 152M372 188L340 176"/>` +
    `</g>` +
    `<g fill="${c.warm}" opacity="0.85"><circle cx="196" cy="46" r="7"/><circle cx="244" cy="26" r="8"/><circle cx="294" cy="36" r="8"/><circle cx="338" cy="64" r="7"/><circle cx="376" cy="92" r="7"/><circle cx="404" cy="130" r="7"/><circle cx="408" cy="172" r="7"/><circle cx="394" cy="214" r="7"/></g>` +
    // head: skull + hooked beak
    `<path d="M160 100C134 96 108 102 84 114C62 126 42 142 26 162C12 178 12 196 28 206C46 218 78 220 108 216C136 212 164 202 186 196L210 208L228 176L204 152C188 164 168 170 148 172Z" fill="${c.body}"/>` +
    `<path d="M62 132C84 118 114 108 148 106" fill="none" stroke="${c.cold}" stroke-width="4.5" opacity="0.72" stroke-linecap="round"/>` +
    // beak line + nostril
    `<path d="M28 190C44 198 70 202 100 200C124 198 146 192 164 186" fill="none" stroke="${c.dark}" stroke-width="5" stroke-linecap="round"/>` +
    `<path d="M58 164C66 160 74 160 82 164" fill="none" stroke="${c.dark}" stroke-width="4" stroke-linecap="round"/>` +
    // horns: nose horn + two brow horns
    `<path d="M62 140C56 122 58 104 68 88C78 104 84 120 86 136Z" fill="${c.mid}" stroke="${c.body}" stroke-width="6" stroke-linejoin="round"/>` +
    `<path d="M108 108C94 78 68 52 34 36C70 42 108 64 130 98Z" fill="${c.body}"/>` +
    `<path d="M140 102C134 72 114 42 80 22C114 28 150 52 168 90Z" fill="${c.body}"/>` +
    `<path d="M36 38C68 46 98 66 116 90M82 24C110 34 138 56 154 82" fill="none" stroke="${c.cold}" stroke-width="4" opacity="0.75" stroke-linecap="round"/>` +
    // eye
    `<path d="M100 132C110 122 128 120 140 128C128 140 110 140 100 132Z" fill="${c.eye}"/>` +
    `<ellipse cx="120" cy="130" rx="3.6" ry="7.5" fill="${c.dark}" transform="rotate(8 120 130)"/>` +
    `<circle cx="117" cy="126" r="1.8" fill="#fff9e9"/>` +
    `<circle cx="120" cy="130" r="19" fill="url(#raptorEyeGlow)" opacity="0.75"/>` +
    `<path d="M96 122C110 110 132 108 148 118" fill="none" stroke="${c.mid}" stroke-width="5" stroke-linecap="round"/>` +
    // body wrinkles & markings
    `<g fill="none" stroke="${c.dark}" stroke-width="4.5" stroke-linecap="round" opacity="0.85">` +
    `<path d="M224 206C258 190 300 184 342 190M240 236C276 224 318 222 356 230M292 282C330 284 366 280 398 268M204 300C218 316 236 326 258 332"/>` +
    `</g>` +
    `<g fill="${c.mid}" opacity="0.6"><path d="M330 176L360 168L372 190L342 198Z"/><path d="M396 186L428 188L434 212L402 210Z"/><path d="M456 214L486 220L482 244L452 238Z"/><path d="M288 228L318 220L330 242L300 250Z"/></g>` +
    // warm rim (dawn on the back) & cool rim
    `<path d="M176 196C236 168 318 156 392 164C436 170 474 186 502 210" fill="none" stroke="${c.warm}" stroke-width="6" opacity="0.75" stroke-linecap="round"/>` +
    `<path d="M184 356C210 366 246 372 284 372" fill="none" stroke="${c.warm}" stroke-width="5" opacity="0.6" stroke-linecap="round"/>` +
    `<path d="M420 356C446 360 474 354 498 340" fill="none" stroke="${c.warm}" stroke-width="5" opacity="0.6" stroke-linecap="round"/>` +
    `</g>`
  );
}

export function brachioSvg(rim: CreatureRim = {}): string {
  const c = { ...DEFAULT_RIM, ...rim };
  return (
    `<g>` +
    // far legs
    `<path d="M300 452C292 496 294 544 304 590L348 590L346 458Z" fill="${c.dark}"/>` +
    `<path d="M624 438C618 486 620 536 630 580L676 580L672 430Z" fill="${c.dark}"/>` +
    // tail
    `<path d="M686 390C748 408 806 416 858 400C892 390 920 372 944 348C926 392 894 430 850 454C804 478 748 484 692 470Z" fill="${c.body}"/>` +
    // barrel body
    `<path d="M132 388C150 344 214 314 300 304C396 292 514 304 600 336C660 358 702 392 712 432C720 470 694 502 644 518C572 540 458 544 352 532C262 522 186 502 146 468C122 448 120 416 132 388Z" fill="${c.body}"/>` +
    // near legs
    `<path d="M172 458C162 512 164 576 178 614L238 614L230 474Z" fill="${c.body}"/>` +
    `<path d="M538 506C530 554 532 602 544 636L604 636L598 512Z" fill="${c.body}"/>` +
    `<path d="M178 614L158 628L176 602ZM196 616L178 632L196 604ZM238 614L260 624L242 602Z" fill="${c.body}"/>` +
    `<path d="M544 636L524 650L542 626ZM562 638L544 654L562 626ZM604 636L626 646L608 624Z" fill="${c.body}"/>` +
    // shoulder mass & neck rising
    `<path d="M184 392C160 334 156 268 176 212C198 152 244 108 302 86C342 70 386 74 410 98C434 122 436 154 416 176C398 196 366 202 338 200C308 198 282 210 266 234C242 268 228 318 226 372C226 408 232 438 242 458C218 452 198 430 184 392Z" fill="${c.body}"/>` +
    // head + snout
    `<path d="M362 116C378 86 416 72 454 82C486 90 508 114 512 142C514 164 500 180 476 186C452 192 424 184 402 194C382 202 362 194 352 176C342 160 346 134 362 116Z" fill="${c.body}"/>` +
    `<path d="M484 148C502 144 516 154 518 168C520 182 508 194 490 194C478 194 468 190 466 180C468 166 474 156 484 148Z" fill="${c.mid}"/>` +
    `<path d="M376 146C394 128 424 120 454 126" fill="none" stroke="${c.cold}" stroke-width="4" opacity="0.75" stroke-linecap="round"/>` +
    `<path d="M370 138C392 108 430 94 464 104" fill="none" stroke="${c.cold}" stroke-width="5" opacity="0.8" stroke-linecap="round"/>` +
    `<path d="M192 388C172 334 170 274 190 218C212 160 256 118 306 98" fill="none" stroke="${c.cold}" stroke-width="5" opacity="0.68" stroke-linecap="round"/>` +
    `<circle cx="490" cy="144" r="6" fill="${c.eye}"/><ellipse cx="490" cy="144" rx="2.4" ry="5" fill="${c.dark}"/>` +
    // warm rim along belly
    `<path d="M160 472C214 506 300 524 400 532C492 538 588 532 658 516" fill="none" stroke="${c.warm}" stroke-width="5" opacity="0.55" stroke-linecap="round"/>` +
    `<path d="M702 428C712 458 698 492 662 510" fill="none" stroke="${c.warm}" stroke-width="4.5" opacity="0.5" stroke-linecap="round"/>` +
    `</g>`
  );
}
