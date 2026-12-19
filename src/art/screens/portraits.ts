/**
 * 600×800 character portraits (transparent background, safe for card crops).
 * Identity comes from costume, hair, props and posture, never actor likeness.
 */
import { FONTS as F, PALETTE as P } from '../tokens';
import { fernClump, fontAttr, frondD, grassD, leafD, n, rng } from './kit';
import { grantHeadSvg, malcolmHeadSvg, muldoonHeadSvg, peopleDefs, sattlerHeadSvg, type CharKey } from './people';

const INK = P.ink;

function svgWrap(label: string, p: string, body: string, extraDefs = ''): string {
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 800" width="600" height="800" role="img" aria-label="${label}" style="display:block;width:100%;height:auto">` +
    `<defs>${peopleDefs(p)}${extraDefs}</defs>` +
    body +
    `</svg>`
  );
}

/** Shared poster backdrop: halo, halftone sun, arch and dotted ring. */
function backdrop(p: string, accent: string, cy = 286): string {
  return (
    `<circle cx="300" cy="${cy}" r="258" fill="url(#${p}Halo)"/>` +
    `<circle cx="300" cy="${cy}" r="214" fill="url(#${p}Dots)" opacity="0.5"/>` +
    `<circle cx="300" cy="${cy}" r="232" fill="none" stroke="${accent}" stroke-width="2.4" opacity="0.55" stroke-dasharray="5 15"/>` +
    `<path d="M92 800V372C92 236 184 142 300 142C416 142 508 236 508 372V800" fill="none" stroke="${accent}" stroke-width="3.4" opacity="0.5"/>` +
    `<path d="M112 800V382C112 256 196 170 300 170C404 170 488 256 488 382V800" fill="none" stroke="${accent}" stroke-width="1.6" opacity="0.35"/>` +
    `<g fill="none" stroke="${INK}" stroke-width="7" stroke-linecap="round" opacity="0.9">` +
    `<path d="M96 210L132 196M500 180L468 200M544 246L512 252M58 286L92 282"/>` +
    `</g>`
  );
}

/* ================================================================== */
/* ALAN GRANT                                                          */
/* ================================================================== */

function grantPortrait(): string {
  const p = 'gr';
  let s = '';
  // backdrop: amber field halo, fronds, ferns
  s += backdrop(p, P.amber, 284);
  s += `<g fill="#0f2a25">` +
    `<path d="${frondD(340, 160, 0.52, 9, 71, 0.36)}" transform="translate(44 706) rotate(-58)"/>` +
    `<path d="${frondD(300, 140, 0.5, 9, 72, 0.34)}" transform="translate(20 760) rotate(-34)" fill="#0c231f"/>` +
    `<path d="${frondD(320, 150, 0.5, 9, 73, 0.36)}" transform="translate(566 700) rotate(-124)" fill="#0f2a25"/>` +
    `<path d="${frondD(280, 130, 0.48, 8, 74, 0.34)}" transform="translate(586 758) rotate(-150)" fill="#0c231f"/>` +
    `</g>`;
  s += `<g fill="none" stroke="${P.amber}" stroke-width="2.6" opacity="0.45" stroke-linecap="round">` +
    `<path d="M74 640C120 574 178 536 240 512M560 654C520 588 470 548 414 520"/>` +
    `</g>`;
  // faint dinosaur footprint trail in the mist
  s += `<g fill="#14332d" opacity="0.85">` +
    `<path d="M86 438C96 424 114 424 120 438C122 452 110 462 98 460C86 458 82 448 86 438ZM90 426C86 414 94 404 102 408C108 412 106 422 100 430ZM110 422C110 410 120 404 128 410C134 416 128 426 120 432Z"/>` +
    `<path d="M500 470C508 458 524 458 530 470C532 482 522 492 512 490C502 488 498 478 500 470ZM504 458C500 448 508 440 514 444C520 448 518 456 512 462ZM522 454C522 444 530 438 538 444C544 450 538 458 530 464Z" opacity="0.8"/>` +
    `</g>`;
  // warm rays
  s += `<g fill="${P.amber}" opacity="0.16"><path d="M300 286L196 138L238 128ZM300 286L404 138L362 128ZM300 286L88 252L96 214ZM300 286L512 252L504 214Z"/></g>`;

  // ---- torso ----
  // main jacket
  s += `<path d="M300 452C244 452 194 474 160 522C130 566 112 650 104 800L496 800C488 650 470 566 440 522C406 474 356 452 300 452Z" fill="url(#${p}Khaki)" stroke="${INK}" stroke-width="8" stroke-linejoin="round"/>`;
  // left sleeve volume
  s += `<path d="M158 522C122 560 100 640 90 720L82 800L188 800C192 718 208 650 238 602C218 574 194 550 158 522Z" fill="url(#${p}Khaki)" stroke="${INK}" stroke-width="8" stroke-linejoin="round"/>`;
  s += `<path d="M148 590C124 632 110 698 108 764" fill="none" stroke="#6f5633" stroke-width="7" stroke-linecap="round" opacity="0.8"/>`;
  s += `<path d="M186 640C172 688 166 740 164 790" fill="none" stroke="#6f5633" stroke-width="5" stroke-linecap="round" opacity="0.6"/>`;
  // shirt V
  s += `<path d="M256 462L300 538L344 462L362 494L332 628L300 712L268 628L238 494Z" fill="#17332f" stroke="${INK}" stroke-width="6" stroke-linejoin="round"/>`;
  s += `<path d="M300 540V700" stroke="#0c1f1c" stroke-width="5"/><circle cx="300" cy="590" r="5" fill="#e8d9b8" stroke="${INK}" stroke-width="3"/><circle cx="300" cy="646" r="5" fill="#e8d9b8" stroke="${INK}" stroke-width="3"/>`;
  // lapels & collar
  s += `<path d="M258 452L300 536L270 580L224 512L232 468Z" fill="#c4a064" stroke="${INK}" stroke-width="7" stroke-linejoin="round"/>`;
  s += `<path d="M342 452L300 536L330 580L376 512L368 468Z" fill="#c4a064" stroke="${INK}" stroke-width="7" stroke-linejoin="round"/>`;
  s += `<path d="M252 446L224 472L246 510L278 480Z" fill="#b08b52" stroke="${INK}" stroke-width="7" stroke-linejoin="round"/>`;
  s += `<path d="M348 446L376 472L354 510L322 480Z" fill="#b08b52" stroke="${INK}" stroke-width="7" stroke-linejoin="round"/>`;
  s += `<path d="M250 462L236 476M350 462L364 476" stroke="#e3cc98" stroke-width="3" opacity="0.7"/>`;
  // neckerchief
  s += `<path d="M254 480C276 504 324 504 346 480L356 508C330 536 286 536 256 512Z" fill="#c8781e" stroke="${INK}" stroke-width="6.5" stroke-linejoin="round"/>`;
  s += `<path d="M290 514L278 566L296 558Z" fill="#e88a2b" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/>`;
  s += `<path d="M310 514L322 568L304 558Z" fill="#c8781e" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/>`;
  s += `<path d="M296 504L318 504L324 526L302 538L282 524Z" fill="#e88a2b" stroke="${INK}" stroke-width="6" stroke-linejoin="round"/>`;
  // epaulettes
  s += `<path d="M176 508L246 474L260 492L196 530Z" fill="#c4a064" stroke="${INK}" stroke-width="6" stroke-linejoin="round"/><circle cx="204" cy="512" r="5" fill="url(#${p}Gold)" stroke="${INK}" stroke-width="3"/>`;
  s += `<path d="M424 508L354 474L340 492L404 530Z" fill="#c4a064" stroke="${INK}" stroke-width="6" stroke-linejoin="round"/><circle cx="396" cy="504" r="5" fill="url(#${p}Gold)" stroke="${INK}" stroke-width="3"/>`;
  // chest pockets
  s += `<path d="M208 604L286 604L286 690L270 704L208 704Z" fill="#b08b52" stroke="${INK}" stroke-width="6.5" stroke-linejoin="round"/>`;
  s += `<path d="M204 600L290 600L288 632L246 642L206 632Z" fill="#c9a66a" stroke="${INK}" stroke-width="6.5" stroke-linejoin="round"/>`;
  s += `<circle cx="246" cy="634" r="6" fill="url(#${p}Gold)" stroke="${INK}" stroke-width="3.4"/>`;
  s += `<path d="M214 646V692M276 646V688" stroke="#e3cc98" stroke-width="2.6" stroke-dasharray="5 5" opacity="0.75"/>`;
  s += `<path d="M326 604L398 604L398 704L382 718L326 718Z" fill="#b08b52" stroke="${INK}" stroke-width="6.5" stroke-linejoin="round"/>`;
  s += `<path d="M322 600L402 600L400 632L362 642L324 632Z" fill="#c9a66a" stroke="${INK}" stroke-width="6.5" stroke-linejoin="round"/>`;
  s += `<circle cx="362" cy="634" r="6" fill="url(#${p}Gold)" stroke="${INK}" stroke-width="3.4"/>`;
  // name tape + ammonite pin
  s += `<rect x="212" y="562" width="74" height="20" rx="3" fill="#17332f" stroke="#ffd166" stroke-width="2.4"/>` +
    `<text x="249" y="577" text-anchor="middle" ${fontAttr(F.enBody)} font-size="12" font-weight="700" letter-spacing="2.4" fill="#ffe7a8">GRANT</text>`;
  s += `<g transform="translate(338 500)"><circle r="11" fill="url(#${p}Gold)" stroke="${INK}" stroke-width="3.6"/><path d="M0 0C4 -7 12 -5 12 2C12 8 4 10 -1 6C-4 3 -3 -2 1 -2" fill="none" stroke="${INK}" stroke-width="2.6" stroke-linecap="round"/></g>`;
  // leather strap across chest
  s += `<path d="M210 492L240 480L462 758L432 780Z" fill="#4a3524" stroke="${INK}" stroke-width="6.5" stroke-linejoin="round"/>`;
  s += `<path d="M226 500L436 760" stroke="#c9a66a" stroke-width="2.6" stroke-dasharray="7 7" opacity="0.8"/>`;
  s += `<g transform="rotate(48 352 650)"><rect x="338" y="636" width="34" height="26" rx="4" fill="url(#${p}Steel)" stroke="${INK}" stroke-width="5"/><rect x="346" y="643" width="18" height="12" rx="2" fill="#0b1a18"/></g>`;
  // folds and seams
  s += `<g fill="none" stroke="#6f5633" stroke-width="5.5" stroke-linecap="round" opacity="0.85">` +
    `<path d="M356 580C374 608 386 644 390 684M334 706C352 728 366 754 374 786M196 668C206 700 210 736 210 772"/>` +
    `</g>`;
  s += `<g fill="none" stroke="#e3cc98" stroke-width="2.4" stroke-linecap="round" opacity="0.5">` +
    `<path d="M270 570C290 590 312 590 330 572M262 660C280 674 300 676 318 668"/>` +
    `</g>`;

  // ---- right arm raised, gripping the rock hammer ----
  // upper arm
  s += `<path d="M438 516C482 524 518 556 538 602L550 664L488 694C478 648 454 608 414 584Z" fill="url(#${p}Khaki)" stroke="${INK}" stroke-width="8" stroke-linejoin="round"/>`;
  s += `<path d="M466 566C486 596 500 636 506 676" fill="none" stroke="#6f5633" stroke-width="6" stroke-linecap="round" opacity="0.8"/>`;
  // forearm (angled up to the hand)
  s += `<path d="M486 688C488 632 480 580 462 544L516 526C538 570 548 630 548 684Z" fill="#b08b52" stroke="${INK}" stroke-width="8" stroke-linejoin="round"/>`;
  s += `<path d="M498 668C496 624 490 588 478 560" fill="none" stroke="#6f5633" stroke-width="5.5" stroke-linecap="round" opacity="0.8"/>`;
  // cuff
  s += `<path d="M454 552L520 532L527 556L462 576Z" fill="#8a6a3a" stroke="${INK}" stroke-width="6" stroke-linejoin="round"/>`;
  s += `<path d="M466 558L518 542" stroke="#e3cc98" stroke-width="2.6" stroke-dasharray="5 5" opacity="0.8"/>`;
  // hammer handle
  s += `<path d="M460 730L528 394L554 398L486 736Z" fill="#8a5a32" stroke="${INK}" stroke-width="7" stroke-linejoin="round"/>`;
  s += `<g fill="none" stroke="#4a2f1a" stroke-width="3.4" stroke-linecap="round" opacity="0.8"><path d="M478 700L522 470M490 690L530 460M502 690L542 450"/></g>`;
  // leather grip wrap
  s += `<path d="M472 692L498 568L538 576L512 704Z" fill="#3a2b1d" stroke="${INK}" stroke-width="6" stroke-linejoin="round"/>`;
  s += `<g fill="none" stroke="#6b5232" stroke-width="5" stroke-linecap="round"><path d="M484 668L526 678M490 636L532 646M496 604L538 614"/></g>`;
  // steel hammer head
  s += `<path d="M536 372C508 358 480 368 452 392C442 400 434 408 426 418L450 428C480 410 508 396 540 394Z" fill="url(#${p}Steel)" stroke="${INK}" stroke-width="7" stroke-linejoin="round"/>`;
  s += `<path d="M540 370L592 352L600 382L548 402Z" fill="url(#${p}Steel)" stroke="${INK}" stroke-width="7" stroke-linejoin="round"/>`;
  s += `<path d="M518 400L560 388L566 412L524 424Z" fill="#4b5c59" stroke="${INK}" stroke-width="6" stroke-linejoin="round"/>`;
  s += `<path d="M548 360L588 348M462 402C486 388 508 378 532 374" fill="none" stroke="#fff9e9" stroke-width="4" stroke-linecap="round" opacity="0.8"/>`;
  s += `<path d="M430 414C446 404 460 396 474 390" fill="none" stroke="#ffd166" stroke-width="4" stroke-linecap="round" opacity="0.9"/>`;
  // hand gripping handle
  s += `<path d="M468 540C458 520 466 498 486 490C506 482 526 492 534 512C540 532 530 550 510 558C492 564 476 556 468 540Z" fill="#d9a27a" stroke="${INK}" stroke-width="7" stroke-linejoin="round"/>`;
  s += `<g fill="none" stroke="#6e4633" stroke-width="4" stroke-linecap="round"><path d="M486 502C498 510 504 526 500 542M502 496C514 506 518 524 512 542M478 520C486 534 496 546 510 550"/></g>`;
  s += `<path d="M478 520C488 510 504 508 518 516" fill="none" stroke="#edbd96" stroke-width="4.5" stroke-linecap="round" opacity="0.85"/>`;
  // warm sparks near the steel + rim
  s += `<g fill="#ffd166"><circle cx="568" cy="392" r="3.2" opacity="0.9"/><circle cx="588" cy="418" r="2.4" opacity="0.7"/><circle cx="448" cy="438" r="2.2" opacity="0.7"/></g>`;
  s += `<path d="M452 512C486 526 514 556 534 598L548 664" fill="none" stroke="#ffd166" stroke-width="5" stroke-linecap="round" opacity="0.85"/>`;
  s += `<path d="M520 400L556 388" fill="none" stroke="#ffe7a8" stroke-width="3.5" stroke-linecap="round" opacity="0.9"/>`;
  // cold rim on the left side
  s += `<path d="M156 530C130 572 113 646 105 736L102 792" fill="none" stroke="#a9c2b9" stroke-width="4.5" stroke-linecap="round" opacity="0.7"/>`;
  s += `<path d="M176 800C184 736 200 672 230 618" fill="none" stroke="#a9c2b9" stroke-width="3.5" stroke-linecap="round" opacity="0.45"/>`;

  // ---- head ----
  s += `<g transform="translate(300 460)">${grantHeadSvg(p)}</g>`;

  // foreground foliage corners
  s += `<g fill="#07130f">${fernClump(34, 806, 112, 41, '#07130f', 5)}${fernClump(574, 806, 118, 43, '#07130f', 5)}</g>`;
  s += `<path d="${grassD(0, 150, 802, 70, 10, 51, 0.2)}" fill="#06110e"/>`;
  return svgWrap('艾伦·格兰特 — 古生物学家', p, s);
}

/* ================================================================== */
/* ELLIE SATTLER                                                       */
/* ================================================================== */

function sattlerPortrait(): string {
  const p = 'sa';
  let s = '';
  s += backdrop(p, '#f0c35a', 282);
  // tropical leaves behind
  s += `<g>` +
    `<path d="${leafD(330, 168, 0.34, 81)}" transform="translate(24 700) rotate(-52)" fill="#0f2e28"/>` +
    `<path d="${leafD(280, 140, 0.36, 82)}" transform="translate(8 762) rotate(-28)" fill="#0c231f"/>` +
    `<path d="${leafD(310, 156, 0.34, 83)}" transform="translate(580 690) rotate(-128)" fill="#0f2e28"/>` +
    `<path d="${leafD(250, 124, 0.36, 84)}" transform="translate(594 760) rotate(-160)" fill="#0c231f"/>` +
    `</g>`;
  s += `<g fill="none" stroke="#f0c35a" stroke-width="2.6" opacity="0.5" stroke-linecap="round">` +
    `<path d="M52 650C98 580 152 542 214 518M552 664C516 600 468 562 416 532"/>` +
    `</g>`;
  // triceratops silhouette resting in the mist (calm, non-threatening)
  s += `<g transform="translate(20 688) scale(0.82)" fill="#12332c" stroke="${INK}" stroke-width="5" stroke-linejoin="round">` +
    `<path d="M16 88C6 70 12 46 34 38C46 20 70 10 96 14C118 18 134 34 142 54C160 48 182 48 200 58C224 70 242 88 252 112L256 138L224 140C214 128 196 120 178 120L160 140L126 140C120 124 108 112 92 110L70 140L36 140C28 126 22 110 16 88Z"/>` +
    `<path d="M94 44C108 26 142 24 158 42C142 38 122 40 106 52Z" fill="#e8d9b8"/>` +
    `<path d="M138 52C152 34 180 32 196 46C180 46 164 52 152 64Z" fill="#e8d9b8"/>` +
    `<path d="M96 22L88 4L106 18M130 14L126 -4L142 14" fill="#e8d9b8"/>` +
    `<path d="M74 42C66 28 68 14 78 6C80 20 86 30 96 38Z" fill="#e8d9b8"/>` +
    `<path d="M58 78C60 68 68 62 78 62" fill="none" stroke="${INK}" stroke-width="5" stroke-linecap="round"/>` +
    `<circle cx="62" cy="72" r="4" fill="#ffd166"/>` +
    `<path d="M20 104C34 96 46 98 56 110M152 84C170 78 190 80 206 92M226 122L222 138M48 122L44 138" fill="none" stroke="${INK}" stroke-width="5" stroke-linecap="round"/>` +
    `</g>`;
  // warm rays
  s += `<g fill="#f0c35a" opacity="0.16"><path d="M300 282L196 134L238 124ZM300 282L404 134L362 124ZM300 282L88 248L96 210ZM300 282L512 248L504 210Z"/></g>`;

  // ---- torso ----
  s += `<path d="M300 452C244 452 192 476 158 526C130 568 112 650 104 800L496 800C488 650 470 568 442 526C408 476 356 452 300 452Z" fill="url(#${p}Shirt)" stroke="${INK}" stroke-width="8" stroke-linejoin="round"/>`;
  // open collar: neck skin V
  s += `<path d="M268 456L300 514L332 456Z" fill="#d9a27a"/>`;
  s += `<path d="M268 456L300 514L332 456" fill="none" stroke="${INK}" stroke-width="6" stroke-linejoin="round"/>`;
  s += `<path d="M282 492C292 502 308 502 318 492" fill="none" stroke="#a86f4f" stroke-width="4" stroke-linecap="round" opacity="0.7"/>`;
  // collar flaps
  s += `<path d="M254 446L298 516L270 562L224 500Z" fill="#e8d2a0" stroke="${INK}" stroke-width="7" stroke-linejoin="round"/>`;
  s += `<path d="M346 446L302 516L330 562L376 500Z" fill="#e8d2a0" stroke="${INK}" stroke-width="7" stroke-linejoin="round"/>`;
  s += `<path d="M244 466L262 450M356 466L338 450" stroke="#fff3d2" stroke-width="3" opacity="0.8"/>`;
  // placket
  s += `<path d="M286 520L314 520L318 800L282 800Z" fill="#d8c18b" stroke="${INK}" stroke-width="6" stroke-linejoin="round"/>`;
  s += `<g fill="#f4e9cf" stroke="${INK}" stroke-width="3.4"><circle cx="300" cy="574" r="7"/><circle cx="300" cy="640" r="7"/><circle cx="300" cy="706" r="7"/><circle cx="300" cy="772" r="7"/></g>`;
  // collar leaf pin
  s += `<g transform="translate(346 494) rotate(28)"><path d="M0 0C10 -10 24 -10 34 -2C24 8 10 10 0 0Z" fill="#6f9a58" stroke="${INK}" stroke-width="4"/><path d="M2 0C12 -2 22 -2 32 -2" fill="none" stroke="#0f2419" stroke-width="2.6"/><circle cx="2" cy="0" r="4" fill="url(#${p}Gold)" stroke="${INK}" stroke-width="3"/></g>`;
  // chest pockets
  s += `<path d="M198 606L280 606L280 692L264 708L198 708Z" fill="#c9b17c" stroke="${INK}" stroke-width="6.5" stroke-linejoin="round"/>`;
  s += `<path d="M194 600L284 600L282 634L238 644L196 634Z" fill="#e8d2a0" stroke="${INK}" stroke-width="6.5" stroke-linejoin="round"/>`;
  s += `<circle cx="238" cy="636" r="6" fill="url(#${p}Gold)" stroke="${INK}" stroke-width="3.4"/>`;
  s += `<path d="M204 650V696M272 650V694" stroke="#8b7244" stroke-width="2.6" stroke-dasharray="5 5" opacity="0.8"/>`;
  // rolled bandage in left pocket
  s += `<g transform="rotate(-10 226 612)"><rect x="206" y="592" width="42" height="18" rx="8" fill="#f4e9cf" stroke="${INK}" stroke-width="5"/><path d="M220 596V606M232 596V606M242 600V604" stroke="#cbb78d" stroke-width="3"/></g>`;
  s += `<path d="M320 606L402 606L402 708L384 722L320 722Z" fill="#c9b17c" stroke="${INK}" stroke-width="6.5" stroke-linejoin="round"/>`;
  s += `<path d="M316 600L406 600L404 634L362 644L318 634Z" fill="#e8d2a0" stroke="${INK}" stroke-width="6.5" stroke-linejoin="round"/>`;
  s += `<circle cx="362" cy="636" r="6" fill="url(#${p}Gold)" stroke="${INK}" stroke-width="3.4"/>`;
  // serum vial in right pocket
  s += `<g transform="rotate(8 352 598)"><rect x="342" y="576" width="20" height="42" rx="6" fill="#2f5f5c" stroke="${INK}" stroke-width="5"/><rect x="344" y="590" width="16" height="22" rx="3" fill="#ffd166"/><rect x="346" y="570" width="12" height="10" rx="3" fill="#9aa7a3" stroke="${INK}" stroke-width="4"/><path d="M346 584H358" stroke="#fff9e9" stroke-width="3" opacity="0.7"/></g>`;
  // belt with medical pouch
  s += `<path d="M108 756C200 780 400 780 492 756L494 800L106 800Z" fill="#3a2b1d" stroke="${INK}" stroke-width="7" stroke-linejoin="round"/>`;
  s += `<path d="M116 770C206 792 394 792 484 770" fill="none" stroke="#8a6a3a" stroke-width="4" stroke-dasharray="8 7" opacity="0.9"/>`;
  s += `<g transform="translate(372 762)"><rect x="0" y="0" width="78" height="64" rx="8" fill="#8a6a3a" stroke="${INK}" stroke-width="7"/><path d="M0 14H78" stroke="${INK}" stroke-width="5"/><rect x="32" y="22" width="14" height="32" rx="3" fill="#f4e9cf" stroke="${INK}" stroke-width="3.4"/><rect x="23" y="31" width="32" height="14" rx="3" fill="#f4e9cf" stroke="${INK}" stroke-width="3.4"/><circle cx="14" cy="8" r="4" fill="url(#${p}Gold)" stroke="${INK}" stroke-width="3"/><circle cx="64" cy="8" r="4" fill="url(#${p}Gold)" stroke="${INK}" stroke-width="3"/></g>`;
  s += `<g transform="translate(138 766)"><rect x="0" y="0" width="62" height="54" rx="7" fill="#6f5633" stroke="${INK}" stroke-width="7"/><path d="M0 12H62" stroke="${INK}" stroke-width="5"/><circle cx="31" cy="14" r="5" fill="url(#${p}Gold)" stroke="${INK}" stroke-width="3"/><path d="M16 30H46M16 40H38" stroke="#c9a66a" stroke-width="4" stroke-linecap="round"/></g>`;
  // folds
  s += `<g fill="none" stroke="#8b7244" stroke-width="5.5" stroke-linecap="round" opacity="0.8">` +
    `<path d="M246 556C230 586 222 618 222 648M350 590C366 616 376 648 380 682M188 660C196 690 198 722 194 750M412 656C418 684 420 714 418 742"/>` +
    `</g>`;
  // small first aid patch on left sleeve
  s += `<g transform="translate(128 596) rotate(-10)"><rect x="0" y="0" width="42" height="38" rx="6" fill="#17332f" stroke="#ffd166" stroke-width="4"/><rect x="17" y="8" width="8" height="22" rx="2" fill="#f4e9cf"/><rect x="10" y="15" width="22" height="8" rx="2" fill="#f4e9cf"/></g>`;

  // ---- right arm (viewer left): rolled sleeve, forearm down ----
  s += `<path d="M160 520C124 560 104 636 96 712L90 800L190 800C194 720 208 654 238 604Z" fill="url(#${p}Shirt)" stroke="${INK}" stroke-width="8" stroke-linejoin="round"/>`;
  s += `<path d="M110 696C132 680 166 680 192 698L184 736C158 720 126 720 104 736Z" fill="#e8d2a0" stroke="${INK}" stroke-width="7" stroke-linejoin="round"/>`;
  s += `<path d="M120 712C140 704 162 704 180 714" fill="none" stroke="#fff3d2" stroke-width="3.4" stroke-linecap="round" opacity="0.8"/>`;
  s += `<path d="M112 734C114 768 128 794 150 800L206 800C182 778 166 750 162 716Z" fill="#e6b58d" stroke="${INK}" stroke-width="8" stroke-linejoin="round"/>`;
  s += `<path d="M134 744C140 768 150 784 164 792" fill="none" stroke="#ffd8b4" stroke-width="5" stroke-linecap="round" opacity="0.85"/>`;
  s += `<path d="M152 540C128 586 112 654 104 730" fill="none" stroke="#8b7244" stroke-width="5.5" stroke-linecap="round" opacity="0.8"/>`;
  s += `<path d="M196 646C180 686 172 734 172 780" fill="none" stroke="#8b7244" stroke-width="5" stroke-linecap="round" opacity="0.6"/>`;

  // ---- left arm (viewer right) raised with the stun baton ----
  s += `<path d="M438 516C482 524 518 558 538 604L550 662L490 694C480 648 456 608 414 584Z" fill="url(#${p}Shirt)" stroke="${INK}" stroke-width="8" stroke-linejoin="round"/>`;
  s += `<path d="M496 660L552 642L562 678L504 702Z" fill="#e8d2a0" stroke="${INK}" stroke-width="7" stroke-linejoin="round"/>`;
  s += `<path d="M508 674C520 668 534 668 546 674" fill="none" stroke="#fff3d2" stroke-width="3.4" stroke-linecap="round" opacity="0.8"/>`;
  s += `<path d="M500 678C502 630 492 580 474 544L524 526C546 568 554 628 552 682Z" fill="#e6b58d" stroke="${INK}" stroke-width="8" stroke-linejoin="round"/>`;
  s += `<path d="M518 672C520 628 512 590 498 562" fill="none" stroke="#ffd8b4" stroke-width="5.5" stroke-linecap="round" opacity="0.9"/>`;
  s += `<path d="M488 604C500 612 510 626 514 644" fill="none" stroke="#a86f4f" stroke-width="4" stroke-linecap="round" opacity="0.65"/>`;
  s += `<path d="M480 568C494 582 506 606 512 630" fill="none" stroke="#a86f4f" stroke-width="3.6" stroke-linecap="round" opacity="0.55"/>`;
  // baton: shaft + grip + prongs
  s += `<path d="M504 726L488 394L512 392L532 724Z" fill="url(#${p}Steel)" stroke="${INK}" stroke-width="7" stroke-linejoin="round"/>`;
  s += `<path d="M504 704L494 452" fill="none" stroke="#fff9e9" stroke-width="3.4" stroke-linecap="round" opacity="0.8"/>`;
  s += `<path d="M500 672L532 668L530 728L502 732Z" fill="#1c2b28" stroke="${INK}" stroke-width="6.5" stroke-linejoin="round"/>`;
  s += `<g fill="none" stroke="#ffd166" stroke-width="6"><path d="M502 686L530 682M502 704L530 700M502 720L530 716"/></g>`;
  s += `<path d="M489 394L472 358L490 350L500 390Z" fill="url(#${p}Steel)" stroke="${INK}" stroke-width="6.5" stroke-linejoin="round"/>`;
  s += `<path d="M512 390L516 348L532 352L522 394Z" fill="url(#${p}Steel)" stroke="${INK}" stroke-width="6.5" stroke-linejoin="round"/>`;
  // electric arcs & sparks
  s += `<circle cx="498" cy="348" r="78" fill="url(#${p}Spark)" opacity="0.9"/>`;
  s += `<path d="M480 352L462 332L476 320L452 300L466 286L446 264" fill="none" stroke="#ffd166" stroke-width="9" stroke-linecap="round" stroke-linejoin="round" opacity="0.45" filter="url(#${p}BlurSm)"/>`;
  s += `<path d="M480 352L462 332L476 320L452 300L466 286L446 264" fill="none" stroke="#fff9e9" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/>`;
  s += `<path d="M520 350L538 330L526 316L548 296L536 280" fill="none" stroke="#ffd166" stroke-width="9" stroke-linecap="round" stroke-linejoin="round" opacity="0.45" filter="url(#${p}BlurSm)"/>`;
  s += `<path d="M520 350L538 330L526 316L548 296L536 280" fill="none" stroke="#fff9e9" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/>`;
  s += `<path d="M498 344L484 322L500 310L492 288" fill="none" stroke="#ffd166" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>`;
  s += `<g fill="#fff9e9"><circle cx="442" cy="260" r="4"/><circle cx="546" cy="272" r="3.6"/><circle cx="472" cy="244" r="2.8"/><circle cx="522" cy="250" r="2.6"/><circle cx="560" cy="308" r="2.8"/><circle cx="430" cy="300" r="2.4"/><circle cx="454" cy="354" r="2.6"/></g>`;
  s += `<g fill="#ffd166"><circle cx="580" cy="340" r="2.4"/><circle cx="410" cy="276" r="2.4"/><circle cx="500" cy="226" r="2.6"/></g>`;
  // hand holding the baton
  s += `<path d="M466 536C456 516 464 494 484 486C504 478 526 488 534 508C540 528 530 548 510 556C492 562 474 554 466 536Z" fill="#e6b58d" stroke="${INK}" stroke-width="7" stroke-linejoin="round"/>`;
  s += `<g fill="none" stroke="#7c4f39" stroke-width="4" stroke-linecap="round"><path d="M484 498C496 506 502 522 498 540M500 492C512 502 518 522 512 542M476 518C484 532 494 544 508 548"/></g>`;
  s += `<path d="M476 518C488 508 504 506 518 514" fill="none" stroke="#f8d6b6" stroke-width="4.5" stroke-linecap="round" opacity="0.85"/>`;
  // warm rim & cold rim
  s += `<path d="M452 512C486 526 514 558 534 604L548 662" fill="none" stroke="#ffe0a0" stroke-width="5" stroke-linecap="round" opacity="0.85"/>`;
  s += `<path d="M158 530C130 574 113 650 104 742" fill="none" stroke="#a9c2b9" stroke-width="4.5" stroke-linecap="round" opacity="0.65"/>`;

  // ---- head (with braid falling over the shoulder) ----
  s += `<g transform="translate(300 458)">${sattlerHeadSvg(p)}</g>`;

  // foreground leaves
  s += `<g fill="#07130f">${fernClump(30, 808, 104, 61, '#07130f', 5)}${fernClump(578, 806, 112, 63, '#07130f', 5)}</g>`;
  return svgWrap('艾莉·萨特勒 — 古植物学家', p, s);
}

/* ================================================================== */
/* IAN MALCOLM                                                         */
/* ================================================================== */

function malcolmPortrait(): string {
  const p = 'ma';
  let s = '';
  s += backdrop(p, '#ff6a3d', 280);
  // chaos curves scribbled across the dark
  s += `<g fill="none" stroke-linecap="round">` +
    `<path d="M34 386C112 300 152 462 232 380C300 310 344 446 420 374C486 312 540 378 580 330" stroke="#ff6a3d" stroke-width="6" opacity="0.55"/>` +
    `<path d="M54 262C140 340 150 196 246 264C322 318 370 200 454 250C510 282 546 250 574 226" stroke="#ffd166" stroke-width="4" opacity="0.5"/>` +
    `<path d="M64 470C132 420 206 492 268 446C326 404 380 478 442 446" stroke="#e24a32" stroke-width="4" opacity="0.45"/>` +
    `</g>`;
  s += `<g fill="#ffd166"><circle cx="232" cy="380" r="5"/><circle cx="420" cy="374" r="4"/><circle cx="246" cy="264" r="4"/><circle cx="454" cy="250" r="3.6"/><circle cx="268" cy="446" r="3.6"/></g>`;
  s += `<g fill="#ff6a3d" opacity="0.65"><circle cx="86" cy="420" r="3.4"/><circle cx="142" cy="350" r="2.6"/><circle cx="510" cy="410" r="3"/><circle cx="544" cy="304" r="2.6"/><circle cx="70" cy="320" r="2.4"/></g>`;
  // embers
  s += `<g fill="#ffd166" opacity="0.85"><circle cx="90" cy="200" r="3"/><circle cx="140" cy="170" r="2"/><circle cx="520" cy="172" r="3"/><circle cx="478" cy="132" r="2.2"/><circle cx="548" cy="512" r="2.6"/><circle cx="64" cy="560" r="2.4"/></g>`;
  // big warm flare glow behind the raised arm
  s += `<circle cx="524" cy="404" r="130" fill="url(#${p}Flare)" opacity="0.55"/>`;

  // ---- torso: black leather jacket over chaos tee ----
  s += `<path d="M300 456C240 456 184 480 146 534C116 578 100 664 94 800L506 800C500 664 484 578 454 534C416 480 360 456 300 456Z" fill="url(#${p}Leather)" stroke="${INK}" stroke-width="8" stroke-linejoin="round"/>`;
  // inner tee
  s += `<path d="M262 462L300 522L338 462L358 496L342 800L258 800L242 496Z" fill="#14201e" stroke="${INK}" stroke-width="6.5" stroke-linejoin="round"/>`;
  // chaos emblem on the tee
  s += `<g fill="none" stroke-linecap="round">` +
    `<path d="M258 648C274 596 330 580 350 620C370 660 326 694 296 668C274 648 288 612 318 612C342 612 356 636 346 664" stroke="#ff6a3d" stroke-width="7"/>` +
    `<path d="M258 648C274 596 330 580 350 620C370 660 326 694 296 668C274 648 288 612 318 612C342 612 356 636 346 664" stroke="#ffd166" stroke-width="2.6" opacity="0.8"/>` +
    `</g>`;
  s += `<g fill="#ffd166"><circle cx="326" cy="648" r="4.5"/><circle cx="300" cy="690" r="3.4"/><circle cx="262" cy="724" r="2.6"/></g>`;
  // popped collar
  s += `<path d="M252 438L224 478L252 520L288 482Z" fill="#2c2c36" stroke="${INK}" stroke-width="7" stroke-linejoin="round"/>`;
  s += `<path d="M348 438L376 478L348 520L312 482Z" fill="#2c2c36" stroke="${INK}" stroke-width="7" stroke-linejoin="round"/>`;
  s += `<path d="M246 460L232 480M354 460L368 480" stroke="#6f7f88" stroke-width="3.4" opacity="0.8"/>`;
  // wide lapels
  s += `<path d="M260 452L300 526L262 590L202 512L216 466Z" fill="#30303b" stroke="${INK}" stroke-width="7.5" stroke-linejoin="round"/>`;
  s += `<path d="M340 452L300 526L338 590L398 512L384 466Z" fill="#30303b" stroke="${INK}" stroke-width="7.5" stroke-linejoin="round"/>`;
  // lapel highlights & zipper teeth
  s += `<path d="M270 470L298 520" fill="none" stroke="#7f8f96" stroke-width="4" stroke-linecap="round" opacity="0.8"/>`;
  s += `<path d="M330 470L302 520" fill="none" stroke="#7f8f96" stroke-width="4" stroke-linecap="round" opacity="0.8"/>`;
  s += `<g fill="#c9d3cf">` +
    Array.from({ length: 7 }, (_, i) => {
      const t = i / 6;
      return `<rect x="${n(252 - t * 42 + 4)}" y="${n(486 + t * 92)}" width="11" height="5" rx="1.5" transform="rotate(${n(-28 + t * 10)} ${n(252 - t * 42 + 4)} ${n(486 + t * 92)})"/>`;
    }).join('') +
    `</g>`;
  s += `<g fill="#c9d3cf">` +
    Array.from({ length: 7 }, (_, i) => {
      const t = i / 6;
      return `<rect x="${n(348 + t * 42 - 14)}" y="${n(486 + t * 92)}" width="11" height="5" rx="1.5" transform="rotate(${n(28 - t * 10)} ${n(348 + t * 42 - 14)} ${n(486 + t * 92)})"/>`;
    }).join('') +
    `</g>`;
  // snaps & epaulettes
  s += `<g fill="url(#${p}Steel)" stroke="${INK}" stroke-width="3.4"><circle cx="220" cy="504" r="7"/><circle cx="380" cy="504" r="7"/><circle cx="206" cy="548" r="6"/><circle cx="394" cy="548" r="6"/></g>`;
  s += `<path d="M170 512L236 478L250 496L188 534Z" fill="#26262f" stroke="${INK}" stroke-width="6" stroke-linejoin="round"/>`;
  s += `<path d="M430 512L364 478L350 496L412 534Z" fill="#26262f" stroke="${INK}" stroke-width="6" stroke-linejoin="round"/>`;
  // chest zip pockets
  s += `<path d="M196 618L272 616L274 696L256 712L198 712Z" fill="#26262f" stroke="${INK}" stroke-width="6.5" stroke-linejoin="round"/>`;
  s += `<path d="M204 626L264 624" stroke="#c9d3cf" stroke-width="6" stroke-dasharray="4 5"/>`;
  s += `<path d="M328 616L404 618L402 712L344 712L326 696Z" fill="#26262f" stroke="${INK}" stroke-width="6.5" stroke-linejoin="round"/>`;
  s += `<path d="M336 624L396 626" stroke="#c9d3cf" stroke-width="6" stroke-dasharray="4 5"/>`;
  // leather sheen & folds
  s += `<g fill="none" stroke-linecap="round">` +
    `<path d="M180 554C150 610 132 690 126 768" stroke="#4b5c59" stroke-width="6" opacity="0.75"/>` +
    `<path d="M420 566C448 618 464 694 470 770" stroke="#4b5c59" stroke-width="5" opacity="0.65"/>` +
    `<path d="M238 592C226 638 220 690 222 744M370 612C384 650 392 698 394 752" stroke="#0a0d0c" stroke-width="6" opacity="0.85"/>` +
    `<path d="M158 590C140 640 130 700 128 758" stroke="#ff8a3c" stroke-width="4" opacity="0.65"/>` +
    `</g>`;
  // flare shell bandolier
  s += `<path d="M380 478L406 486L214 780L186 764Z" fill="#3a2a1e" stroke="${INK}" stroke-width="6.5" stroke-linejoin="round"/>`;
  s += `<path d="M392 486L206 766" stroke="#c9a66a" stroke-width="2.6" stroke-dasharray="7 7" opacity="0.8"/>`;
  s += [[348, 542, -26], [312, 598, -26], [276, 654, -26], [240, 710, -26]].map(([x, y, a]) => (
    `<g transform="translate(${x} ${y}) rotate(${a})"><rect x="-10" y="-22" width="20" height="44" rx="6" fill="#ff6a3d" stroke="${INK}" stroke-width="5.5"/><rect x="-10" y="-22" width="20" height="12" rx="4" fill="#c9d3cf" stroke="${INK}" stroke-width="4.5"/><rect x="-10" y="10" width="20" height="12" rx="4" fill="#a52f24" stroke="${INK}" stroke-width="4.5"/><path d="M-4 -4V8" stroke="#ffe7a8" stroke-width="3.4" stroke-linecap="round" opacity="0.8"/></g>`
  )).join('');

  // ---- right arm (viewer left): hand in jacket pocket ----
  s += `<path d="M144 524C110 568 94 646 90 724L94 800L194 800C194 726 208 654 240 600Z" fill="url(#${p}Leather)" stroke="${INK}" stroke-width="8" stroke-linejoin="round"/>`;
  s += `<path d="M100 744C124 728 166 726 200 742L202 786C166 770 128 772 98 788Z" fill="#191920" stroke="${INK}" stroke-width="7" stroke-linejoin="round"/>`;
  s += `<path d="M104 756C130 744 164 744 194 756" fill="none" stroke="#c9d3cf" stroke-width="3" stroke-dasharray="5 5" opacity="0.7"/>`;
  s += `<g fill="none" stroke-linecap="round"><path d="M150 558C128 610 114 682 110 752" stroke="#4b5c59" stroke-width="5.5" opacity="0.85"/><path d="M188 640C174 688 166 742 166 796" stroke="#0a0d0c" stroke-width="6" opacity="0.9"/><path d="M128 600C114 648 104 706 102 764" stroke="#ff8a3c" stroke-width="3.6" opacity="0.6"/></g>`;

  // ---- left arm (viewer right) raised with the flare gun ----
  s += `<path d="M438 516C482 522 520 556 538 602L550 660L490 692C480 646 456 606 414 582Z" fill="url(#${p}Leather)" stroke="${INK}" stroke-width="8" stroke-linejoin="round"/>`;
  s += `<path d="M466 562C488 594 502 636 508 676" fill="none" stroke="#4b5c59" stroke-width="6" stroke-linecap="round" opacity="0.85"/>`;
  s += `<path d="M488 686C488 632 478 580 458 544L512 526C536 570 546 628 548 684Z" fill="#26262f" stroke="${INK}" stroke-width="8" stroke-linejoin="round"/>`;
  s += `<path d="M500 668C498 626 490 588 476 558" fill="none" stroke="#4b5c59" stroke-width="5.5" stroke-linecap="round" opacity="0.85"/>`;
  s += `<path d="M452 554L516 534L523 558L460 578Z" fill="#141418" stroke="${INK}" stroke-width="6" stroke-linejoin="round"/>`;
  s += `<path d="M464 560L512 544" stroke="#c9d3cf" stroke-width="5" stroke-dasharray="4 5"/>`;
  // flare gun: barrel, receiver, grip, muzzle glow
  s += `<g>` +
    `<path d="M506 442L548 356L578 368L538 458Z" fill="#ff6a3d" stroke="${INK}" stroke-width="7" stroke-linejoin="round"/>` +
    `<path d="M514 440L552 362L564 366L526 446Z" fill="#ffd166" opacity="0.85"/>` +
    `<path d="M544 388L568 380" stroke="${INK}" stroke-width="6" stroke-linecap="round"/>` +
    `<ellipse cx="566" cy="359" rx="18" ry="12" transform="rotate(-24 566 359)" fill="#1c1210" stroke="${INK}" stroke-width="6"/>` +
    `<ellipse cx="568" cy="357" rx="10" ry="6" transform="rotate(-24 568 357)" fill="#ffd166"/>` +
    `<path d="M488 462L536 440L550 474L504 498Z" fill="#c8781e" stroke="${INK}" stroke-width="7" stroke-linejoin="round"/>` +
    `<path d="M494 468L532 452" stroke="#ffe7a8" stroke-width="4" stroke-linecap="round" opacity="0.85"/>` +
    `<path d="M500 490L534 478L548 550L516 566Z" fill="#2a2a31" stroke="${INK}" stroke-width="7" stroke-linejoin="round"/>` +
    `<path d="M508 500L528 492L538 544L520 552Z" fill="#4b5c59" opacity="0.75"/>` +
    `<path d="M510 476C522 484 530 498 532 514" fill="none" stroke="${INK}" stroke-width="6" stroke-linecap="round"/>` +
    `<path d="M496 512C486 518 482 530 486 542" fill="none" stroke="${INK}" stroke-width="7" stroke-linecap="round"/>` +
    `</g>`;
  // muzzle flare glow + embers
  s += `<circle cx="572" cy="350" r="86" fill="url(#${p}Flare)" opacity="0.95"/>`;
  s += `<path d="M572 350L594 318L584 304L604 280" fill="none" stroke="#fff6d4" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>`;
  s += `<path d="M572 350L594 318L584 304L604 280" fill="none" stroke="#ffd166" stroke-width="12" stroke-linecap="round" opacity="0.4" filter="url(#${p}BlurSm)"/>`;
  s += `<g fill="#ffd166"><circle cx="610" cy="268" r="4.4"/><circle cx="626" cy="322" r="3.2"/><circle cx="598" cy="300" r="2.8"/><circle cx="638" cy="286" r="2.4"/><circle cx="576" cy="300" r="2.8"/><circle cx="616" cy="352" r="2.6"/></g>`;
  s += `<g fill="#ff6a3d"><circle cx="640" cy="340" r="2.6"/><circle cx="590" cy="250" r="2.4"/><circle cx="554" cy="300" r="2.2"/></g>`;
  // smoke wisp
  s += `<path d="M566 330C550 300 574 280 562 254C550 230 566 210 558 190" fill="none" stroke="#c9d3cf" stroke-width="7" stroke-linecap="round" opacity="0.28" filter="url(#${p}BlurSm)"/>`;
  // hand wrapping the grip
  s += `<path d="M466 534C456 514 464 492 484 484C504 476 526 486 534 506C540 526 530 546 510 554C492 560 474 552 466 534Z" fill="#cf9a72" stroke="${INK}" stroke-width="7" stroke-linejoin="round"/>`;
  s += `<g fill="none" stroke="#5e3b2a" stroke-width="4" stroke-linecap="round"><path d="M484 498C496 506 502 522 498 540M500 492C512 502 518 522 512 542M476 518C484 532 494 544 508 548"/></g>`;
  s += `<path d="M476 518C488 508 504 506 518 514" fill="none" stroke="#e9b991" stroke-width="4.5" stroke-linecap="round" opacity="0.85"/>`;
  // warm & cold rim
  s += `<path d="M456 512C490 526 518 558 536 604L548 660" fill="none" stroke="#ffb347" stroke-width="5.5" stroke-linecap="round" opacity="0.9"/>`;
  s += `<path d="M150 540C122 590 104 660 96 744" fill="none" stroke="#a9c2b9" stroke-width="4.5" stroke-linecap="round" opacity="0.7"/>`;

  // ---- head ----
  s += `<g transform="translate(300 458)">${malcolmHeadSvg(p)}</g>`;

  s += `<g fill="#07130f">${fernClump(26, 808, 100, 71, '#07130f', 5)}${fernClump(580, 806, 108, 73, '#07130f', 5)}</g>`;
  return svgWrap('伊恩·马尔科姆 — 混沌学家', p, s);
}

/* ================================================================== */
/* ROBERT MULDOON                                                      */
/* ================================================================== */

function muldoonPortrait(): string {
  const p = 'mu';
  let s = '';
  s += backdrop(p, '#d7b25c', 282);
  // perimeter fence posts & razor wire in the dark behind him
  s += `<g>` +
    `<path d="M52 800L58 470L72 450L86 470L92 800Z" fill="#0b1c19" stroke="${INK}" stroke-width="5"/>` +
    `<path d="M514 800L520 492L534 472L548 492L554 800Z" fill="#0b1c19" stroke="${INK}" stroke-width="5"/>` +
    `<path d="M90 520H514M90 560H514" stroke="#2f5f5c" stroke-width="4" opacity="0.65"/>` +
    `<path d="M96 500L508 500M96 542L508 542" stroke="#4f7f7a" stroke-width="2" stroke-dasharray="3 8" opacity="0.7"/>` +
    `</g>`;
  s += `<g fill="none" stroke="#6f9892" stroke-width="2.4" opacity="0.45">` +
    `<path d="M84 500c-8 -8 8 -16 0 -24c-8 -8 8 -16 0 -24M116 500c-8 -8 8 -16 0 -24c-8 -8 8 -16 0 -24M148 500c-8 -8 8 -16 0 -24c-8 -8 8 -16 0 -24M180 500c-8 -8 8 -16 0 -24c-8 -8 8 -16 0 -24M212 500c-8 -8 8 -16 0 -24c-8 -8 8 -16 0 -24M244 500c-8 -8 8 -16 0 -24c-8 -8 8 -16 0 -24M276 500c-8 -8 8 -16 0 -24c-8 -8 8 -16 0 -24M308 500c-8 -8 8 -16 0 -24c-8 -8 8 -16 0 -24M340 500c-8 -8 8 -16 0 -24c-8 -8 8 -16 0 -24M372 500c-8 -8 8 -16 0 -24c-8 -8 8 -16 0 -24M404 500c-8 -8 8 -16 0 -24c-8 -8 8 -16 0 -24M436 500c-8 -8 8 -16 0 -24c-8 -8 8 -16 0 -24M468 500c-8 -8 8 -16 0 -24c-8 -8 8 -16 0 -24M500 500c-8 -8 8 -16 0 -24c-8 -8 8 -16 0 -24"/>` +
    `</g>`;
  // rain streaks
  s += `<g fill="none" stroke="#a9c2b9" stroke-width="2" stroke-linecap="round" opacity="0.4">` +
    Array.from({ length: 22 }, (_, i) => {
      const x = 40 + ((i * 71) % 520);
      const y = 130 + ((i * 97) % 300);
      return `<path d="M${x} ${y}l-10 42"/>`;
    }).join('') +
    `</g>`;
  // red alarm beacon on the left fence post + raptor eyes watching from the dark on the right
  s += `<g><path d="M40 470L50 450L58 450L68 470Z" fill="#0b1c19" stroke="${INK}" stroke-width="5"/><rect x="42" y="436" width="24" height="18" rx="5" fill="#e24a32" stroke="${INK}" stroke-width="5"/><circle cx="54" cy="444" r="5" fill="#ffe7a8"/><circle cx="54" cy="444" r="62" fill="url(#${p}EyeGlow)" opacity="0.9"/><circle cx="54" cy="444" r="26" fill="#e24a32" opacity="0.35"/></g>`;
  s += `<g transform="translate(486 408)">` +
    `<path d="M-42 0C-28 -14 -8 -16 8 -8C20 -2 26 4 30 10C14 12 -4 12 -20 8C-30 6 -38 4 -42 0Z" fill="#07110d"/>` +
    `<ellipse cx="-16" cy="2" rx="10" ry="6" fill="#ffd166"/><ellipse cx="-16" cy="2" rx="3.4" ry="5.6" fill="#07110d"/><circle cx="-19" cy="0" r="1.8" fill="#fff9e9"/>` +
    `<ellipse cx="10" cy="4" rx="9" ry="5.4" fill="#ffd166"/><ellipse cx="10" cy="4" rx="3.2" ry="5.2" fill="#07110d"/><circle cx="8" cy="2" r="1.6" fill="#fff9e9"/>` +
    `<circle cx="-4" cy="4" r="44" fill="url(#${p}EyeGlow)" opacity="0.75"/>` +
    `</g>`;
  // warm rays
  s += `<g fill="#d7b25c" opacity="0.14"><path d="M300 284L198 136L240 126ZM300 284L402 136L360 126ZM300 284L90 250L98 212ZM300 284L510 250L502 212Z"/></g>`;

  // ---- torso: khaki uniform + green vest ----
  s += `<path d="M300 456C238 456 182 480 148 538C122 580 108 668 102 800L498 800C492 668 478 580 452 538C418 480 362 456 300 456Z" fill="url(#${p}Khaki)" stroke="${INK}" stroke-width="8" stroke-linejoin="round"/>`;
  // shirt collar & placket
  s += `<path d="M286 524L314 524L318 800L282 800Z" fill="#c2a66c" stroke="${INK}" stroke-width="6" stroke-linejoin="round"/>`;
  s += `<g fill="#e8d9b8" stroke="${INK}" stroke-width="3.4"><circle cx="300" cy="584" r="6.5"/><circle cx="300" cy="654" r="6.5"/><circle cx="300" cy="724" r="6.5"/></g>`;
  s += `<path d="M252 446L296 512L270 556L224 498Z" fill="#d2b47a" stroke="${INK}" stroke-width="7" stroke-linejoin="round"/>`;
  s += `<path d="M348 446L304 512L330 556L376 498Z" fill="#d2b47a" stroke="${INK}" stroke-width="7" stroke-linejoin="round"/>`;
  // green vest panels
  s += `<path d="M226 492C190 526 170 598 162 690L160 800L272 800L286 618L290 516Z" fill="url(#${p}Vest)" stroke="${INK}" stroke-width="8" stroke-linejoin="round"/>`;
  s += `<path d="M374 492C410 526 430 598 438 690L440 800L328 800L314 618L310 516Z" fill="url(#${p}Vest)" stroke="${INK}" stroke-width="8" stroke-linejoin="round"/>`;
  s += `<path d="M236 504C206 544 188 606 180 682" fill="none" stroke="#6f9a7a" stroke-width="4" stroke-linecap="round" opacity="0.7"/>`;
  s += `<path d="M364 504C394 544 412 606 420 682" fill="none" stroke="#6f9a7a" stroke-width="4" stroke-linecap="round" opacity="0.7"/>`;
  // vest chest pockets with flaps
  s += `<g>` +
    `<path d="M190 622L270 620L270 706L250 720L192 718Z" fill="#243c32" stroke="${INK}" stroke-width="6.5" stroke-linejoin="round"/>` +
    `<path d="M186 616L274 614L272 646L230 656L188 648Z" fill="#334c3f" stroke="${INK}" stroke-width="6.5" stroke-linejoin="round"/>` +
    `<circle cx="230" cy="646" r="6" fill="url(#${p}Gold)" stroke="${INK}" stroke-width="3.4"/>` +
    `<path d="M198 664V702M262 662V700" stroke="#6f9a7a" stroke-width="2.6" stroke-dasharray="5 5" opacity="0.8"/>` +
    `</g>`;
  s += `<g>` +
    `<path d="M330 620L410 622L408 718L350 720L330 706Z" fill="#243c32" stroke="${INK}" stroke-width="6.5" stroke-linejoin="round"/>` +
    `<path d="M326 614L414 616L412 648L370 656L328 646Z" fill="#334c3f" stroke="${INK}" stroke-width="6.5" stroke-linejoin="round"/>` +
    `<circle cx="370" cy="646" r="6" fill="url(#${p}Gold)" stroke="${INK}" stroke-width="3.4"/>` +
    `</g>`;
  // radio on the left chest (viewer-left) with antenna
  s += `<g>` +
    `<path d="M194 552L236 548L242 606L200 610Z" fill="#1c2b28" stroke="${INK}" stroke-width="6.5" stroke-linejoin="round"/>` +
    `<path d="M204 554L200 494L210 492L214 552Z" fill="#3a3f3c" stroke="${INK}" stroke-width="4.5" stroke-linejoin="round"/>` +
    `<circle cx="213" cy="570" r="5" fill="#e24a32"/><circle cx="213" cy="570" r="12" fill="#e24a32" opacity="0.3"/>` +
    `<path d="M206 586H232M206 596H226" stroke="#6f9892" stroke-width="4" stroke-linecap="round"/>` +
    `</g>`;
  // shoulder patch on right sleeve (viewer-right)
  s += `<g transform="translate(470 588) rotate(8)"><path d="M0 0L28 4L34 26L18 44L2 36L-4 16Z" fill="#1c3f3e" stroke="#ffd166" stroke-width="4.5" stroke-linejoin="round"/><path d="M4 18C10 12 18 12 24 16C20 22 14 26 8 26Z" fill="#ffd166"/><ellipse cx="14" cy="18" rx="2.2" ry="4.6" fill="#07110d"/></g>`;
  // leather bandolier with darts
  s += `<path d="M376 480L402 488L206 778L178 762Z" fill="#3a2a1e" stroke="${INK}" stroke-width="6.5" stroke-linejoin="round"/>`;
  s += `<path d="M388 488L198 764" stroke="#c9a66a" stroke-width="2.6" stroke-dasharray="7 7" opacity="0.8"/>`;
  s += [[342, 536], [304, 590], [266, 644], [228, 698]].map(([x, y]) => (
    `<g transform="translate(${x} ${y}) rotate(-38)"><rect x="-11" y="-18" width="22" height="36" rx="5" fill="#c9d3cf" stroke="${INK}" stroke-width="5"/><rect x="-11" y="-18" width="22" height="12" rx="4" fill="#ffd166" stroke="${INK}" stroke-width="4.5"/><path d="M0 18V30" stroke="${INK}" stroke-width="5"/><path d="M-8 26L0 38L8 26" fill="none" stroke="#e24a32" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/></g>`
  )).join('');
  // folds
  s += `<g fill="none" stroke="#5e5636" stroke-width="5" stroke-linecap="round" opacity="0.85"><path d="M174 680C180 712 180 748 176 780M426 682C430 714 430 748 426 780M250 730C268 744 286 750 304 750"/></g>`;

  // ---- sling behind the rifle ----
  s += `<path d="M440 572C446 664 400 726 330 748C286 762 232 774 190 790" fill="none" stroke="#2b2118" stroke-width="15" stroke-linecap="round"/>`;
  s += `<path d="M440 572C446 664 400 726 330 748C286 762 232 774 190 790" fill="none" stroke="#6b5232" stroke-width="4" stroke-linecap="round" stroke-dasharray="10 9" opacity="0.8"/>`;

  // ---- arms (sleeves + forearms) ----
  // viewer-left arm
  s += `<path d="M146 536C118 582 104 654 108 726L178 756C180 690 198 630 234 586Z" fill="url(#${p}Khaki)" stroke="${INK}" stroke-width="8" stroke-linejoin="round"/>`;
  s += `<path d="M152 716L266 664L286 700L174 758Z" fill="#a9854f" stroke="${INK}" stroke-width="7.5" stroke-linejoin="round"/>`;
  s += `<path d="M176 726L258 690" stroke="#6f5633" stroke-width="5" stroke-linecap="round" opacity="0.8"/>`;
  // viewer-right arm
  s += `<path d="M450 528C488 542 514 584 522 638L530 678L468 706C464 660 446 620 414 592Z" fill="url(#${p}Khaki)" stroke="${INK}" stroke-width="8" stroke-linejoin="round"/>`;
  s += `<path d="M474 694C462 648 444 610 420 582L380 606C402 632 418 666 428 706Z" fill="#a9854f" stroke="${INK}" stroke-width="7.5" stroke-linejoin="round"/>`;
  s += `<path d="M468 684C456 646 440 616 420 594" stroke="#6f5633" stroke-width="5" stroke-linecap="round" opacity="0.8"/>`;
  s += `<path d="M168 552C142 598 126 660 122 720" fill="none" stroke="#6f5633" stroke-width="5.5" stroke-linecap="round" opacity="0.8"/>`;
  s += `<path d="M474 548C496 584 508 634 512 678" fill="none" stroke="#6f5633" stroke-width="5.5" stroke-linecap="round" opacity="0.8"/>`;

  // ---- tranquilizer rifle (diagonal, muzzle up-right) ----
  // wooden stock
  s += `<path d="M118 786L150 738L204 706L262 668L298 646L322 664L290 704L236 748L194 792L170 810L124 808Z" fill="#6a4a2c" stroke="${INK}" stroke-width="7.5" stroke-linejoin="round"/>`;
  s += `<g fill="none" stroke="#3a2a1a" stroke-width="3.6" stroke-linecap="round" opacity="0.85"><path d="M148 782L198 742M166 790L216 750M206 718L250 688"/></g>`;
  s += `<path d="M116 786L142 806L174 810L190 796L154 782Z" fill="#2b2118" stroke="${INK}" stroke-width="6" stroke-linejoin="round"/>`;
  // fore-end
  s += `<path d="M386 574L450 524L472 544L408 596Z" fill="#7a5632" stroke="${INK}" stroke-width="7" stroke-linejoin="round"/>`;
  s += `<path d="M400 574L442 542" stroke="#3a2a1a" stroke-width="3.6" stroke-linecap="round" opacity="0.8"/>`;
  // receiver
  s += `<path d="M286 640L342 600L366 626L310 670Z" fill="url(#${p}Steel)" stroke="${INK}" stroke-width="7" stroke-linejoin="round"/>`;
  s += `<path d="M298 642L334 616" stroke="#fff9e9" stroke-width="4" stroke-linecap="round" opacity="0.75"/>`;
  // barrel
  s += `<path d="M338 610L566 424L578 440L350 628Z" fill="url(#${p}Steel)" stroke="${INK}" stroke-width="7" stroke-linejoin="round"/>`;
  s += `<path d="M354 606L562 434" stroke="#fff9e9" stroke-width="3.6" stroke-linecap="round" opacity="0.8"/>`;
  // wooden fore-end under barrel near receiver
  s += `<path d="M360 592L396 562L416 584L380 614Z" fill="#7a5632" stroke="${INK}" stroke-width="6.5" stroke-linejoin="round"/>`;
  // scope
  s += `<path d="M328 574L394 520L410 538L344 592Z" fill="url(#${p}Steel)" stroke="${INK}" stroke-width="7" stroke-linejoin="round"/>`;
  s += `<ellipse cx="401" cy="524" rx="14" ry="10" transform="rotate(-40 401 524)" fill="#1c2b28" stroke="${INK}" stroke-width="6"/>`;
  s += `<ellipse cx="402" cy="523" rx="8" ry="5" transform="rotate(-40 402 523)" fill="#ffd166"/>`;
  s += `<circle cx="404" cy="520" r="2.6" fill="#fff9e9"/>`;
  s += `<path d="M346 558L356 550M372 536L382 528" stroke="${INK}" stroke-width="8" stroke-linecap="round"/>`;
  s += `<path d="M360 540L386 520" stroke="#fff9e9" stroke-width="3.4" stroke-linecap="round" opacity="0.8"/>`;
  // bolt, trigger guard, sights
  s += `<path d="M330 640L352 660L364 654" fill="none" stroke="${INK}" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>`;
  s += `<circle cx="366" cy="654" r="8" fill="url(#${p}Steel)" stroke="${INK}" stroke-width="5"/>`;
  s += `<path d="M300 674C308 690 328 692 342 680" fill="none" stroke="${INK}" stroke-width="6.5" stroke-linecap="round"/>`;
  s += `<path d="M556 428L570 418" stroke="#e8d9b8" stroke-width="4" stroke-linecap="round"/>`;
  // loaded dart at the muzzle with amber/red fletching
  s += `<path d="M564 432L596 408" stroke="#c9d3cf" stroke-width="4.5" stroke-linecap="round"/>`;
  s += `<path d="M590 412L610 398L614 408L600 420Z" fill="#e24a32" stroke="${INK}" stroke-width="4.5" stroke-linejoin="round"/>`;
  s += `<path d="M588 420L606 428L602 438L584 428Z" fill="#ff8a3c" stroke="${INK}" stroke-width="4.5" stroke-linejoin="round"/>`;
  s += `<circle cx="590" cy="410" r="18" fill="#ffd166" opacity="0.28"/>`;

  // ---- gloved hands over the rifle ----
  // grip hand
  s += `<path d="M262 654C270 638 290 632 308 640C326 648 334 666 326 684C318 702 296 708 278 698C262 690 256 670 262 654Z" fill="#2b2a22" stroke="${INK}" stroke-width="7" stroke-linejoin="round"/>`;
  s += `<g fill="none" stroke="#6b5232" stroke-width="4" stroke-linecap="round"><path d="M276 652C288 658 296 674 294 690M292 644C304 654 310 672 306 690M270 670C278 682 290 692 304 694"/></g>`;
  s += `<path d="M272 662C284 652 300 650 314 658" fill="none" stroke="#d7b25c" stroke-width="4" stroke-linecap="round" opacity="0.8"/>`;
  // fore-end hand
  s += `<path d="M394 580C400 564 420 556 438 564C456 572 464 590 456 608C448 626 426 632 408 622C394 614 388 596 394 580Z" fill="#2b2a22" stroke="${INK}" stroke-width="7" stroke-linejoin="round"/>`;
  s += `<g fill="none" stroke="#6b5232" stroke-width="4" stroke-linecap="round"><path d="M406 578C418 584 426 598 424 614M422 570C434 580 440 596 436 612M400 596C408 608 420 616 434 618"/></g>`;
  s += `<path d="M404 586C416 576 432 574 446 582" fill="none" stroke="#d7b25c" stroke-width="4" stroke-linecap="round" opacity="0.8"/>`;
  // warm rim from the right, cold rim from the left
  s += `<path d="M450 528C488 542 514 584 522 638L530 678" fill="none" stroke="#ffd166" stroke-width="5.5" stroke-linecap="round" opacity="0.9"/>`;
  s += `<path d="M548 436L570 424" fill="none" stroke="#ffe7a8" stroke-width="4" stroke-linecap="round" opacity="0.9"/>`;
  s += `<path d="M150 544C124 590 108 660 104 742" fill="none" stroke="#a9c2b9" stroke-width="4.5" stroke-linecap="round" opacity="0.7"/>`;
  // rain drops / glints on the rifle
  s += `<g fill="#fff9e9" opacity="0.7"><circle cx="460" cy="530" r="2.6"/><circle cx="520" cy="484" r="2.2"/><circle cx="352" cy="628" r="2.2"/></g>`;

  // ---- head ----
  s += `<g transform="translate(300 458)">${muldoonHeadSvg(p)}</g>`;

  s += `<g fill="#07130f">${fernClump(24, 808, 100, 81, '#07130f', 5)}${fernClump(580, 806, 106, 83, '#07130f', 5)}</g>`;
  return svgWrap('罗伯特·穆尔多 — 猎场看守', p, s);
}

/* ================================================================== */
/* Export                                                              */
/* ================================================================== */

export function buildPortrait(char: CharKey): string {
  switch (char) {
    case 'grant':
      return grantPortrait();
    case 'sattler':
      return sattlerPortrait();
    case 'malcolm':
      return malcolmPortrait();
    case 'muldoon':
      return muldoonPortrait();
  }
}
