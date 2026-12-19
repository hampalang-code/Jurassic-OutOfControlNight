/**
 * Screen artwork: title background, wordmark, portraits, chapter cards and
 * ending cards. Owned by the art-screens teammate.
 *
 * UI imports `SCREEN_ART` directly:
 *  - *Url fields are data: URLs safe for CSS background / <img src>.
 *  - *Svg fields (logoSvg, emblemSvg, tapeIconSvg) are inline SVG markup.
 *  - portraits are provided as data: URLs so both <img src> and innerHTML
 *    consumers work without conversion; the underlying busts are original
 *    transparent-background 3:4 SVG artwork.
 *  - All illustration text, if any, is original or plain titles; never
 *    reproduce the official Jurassic Park logo, film stills or actor likeness.
 *
 * Implementation lives in ./screens/*:
 *   kit.ts        deterministic drawing helpers (rain, foliage, lightning…)
 *   logo.ts       wordmark / emblem / cassette / favicon
 *   people.ts     original character heads shared by portraits & endings
 *   portraits.ts  600×800 character busts
 *   dinos.ts      T-Rex, raptor, triceratops, brachiosaurus silhouettes
 *   scenes.ts     title background
 *   chapters.ts   select background, prologue + chapter plates
 *   endings.ts    8 ending cards (dawn / survivor)
 */
import { svgToDataUrl } from './tokens';
import type { CharacterId, EndingTier } from '../game/types';
import { buildEmblemSvg, buildFaviconUrl, buildLogoSvg, buildTapeIconSvg } from './screens/logo';
import { buildPortrait } from './screens/portraits';
import { titleBgUrl } from './screens/scenes';
import { chapterUrls, selectBgUrl } from './screens/chapters';
import { endingUrls } from './screens/endings';

export interface ScreenArtSet {
  titleBgUrl: string;
  selectBgUrl: string;
  logoSvg: string;
  emblemSvg: string;
  tapeIconSvg: string;
  faviconUrl: string;
  /** 3:4 bust data URLs (600×800 transparent SVG), safe for <img src>. */
  portraits: Record<CharacterId, string>;
  /** Data URLs, 16:9 illustrations without baked-in titles. */
  chapterArt: Record<'prologue' | '1' | '2' | '3', string>;
  /** Data URLs, 3:4 ending illustrations. */
  endingArt: Record<CharacterId, Record<EndingTier, string>>;
}

const PORTRAIT_IDS: CharacterId[] = ['grant', 'sattler', 'malcolm', 'muldoon'];

const portraits = Object.fromEntries(
  PORTRAIT_IDS.map((id) => [id, svgToDataUrl(buildPortrait(id))]),
) as Record<CharacterId, string>;

const endings = endingUrls();

export const SCREEN_ART: ScreenArtSet = {
  titleBgUrl: titleBgUrl(),
  selectBgUrl: selectBgUrl(),
  logoSvg: buildLogoSvg(),
  emblemSvg: buildEmblemSvg(),
  tapeIconSvg: buildTapeIconSvg(),
  faviconUrl: buildFaviconUrl(),
  portraits,
  chapterArt: chapterUrls(),
  endingArt: {
    grant: { dawn: endings.grant.dawn, survivor: endings.grant.survivor },
    sattler: { dawn: endings.sattler.dawn, survivor: endings.sattler.survivor },
    malcolm: { dawn: endings.malcolm.dawn, survivor: endings.malcolm.survivor },
    muldoon: { dawn: endings.muldoon.dawn, survivor: endings.muldoon.survivor },
  },
};

export default SCREEN_ART;
