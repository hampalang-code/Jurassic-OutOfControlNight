/**
 * Runtime world artwork (in-game sprites, props, ground, FX).
 * Owned by the art-world teammate. All art is generated originally with
 * Canvas 2D — no external images, fonts, URLs or film assets.
 *
 * Contract used by the engine:
 *  - createWorldArt() is synchronous and returns sprite sources.
 *  - `src` may be an HTMLCanvasElement (preferred) or SVG markup string.
 *  - w/h are intrinsic art pixels; ax/ay are normalised anchor points
 *    (0,0 = top-left, 1,1 = bottom-right). Characters/props use bottom-centre.
 *  - Engine scales each sprite to the target height and preserves aspect ratio.
 *
 * Additive exports for the engine (beyond the original contract):
 *  - ACTOR_DISPLAY_HEIGHTS: recommended on-screen heights for characters,
 *    dinosaurs and NPCs, in world units.
 *  - PROP_DISPLAY_HEIGHTS: recommended on-screen height per prop key.
 *  - EXTRA_PROP_KEYS: optional dressing keys provided in addition to
 *    REQUIRED_PROP_KEYS (archive pickups, checkpoint beacon, medkit, electric arc).
 *
 * Style: limited-palette paper-cut / screen-print movie poster — bold ink
 * contours, layered cut-paper shadows, halftone + paper grain, warm amber
 * practical lights against cold storm teal.
 */
import type { ActorArt, SpriteArt, WorldArt } from './world/contract';
import { REQUIRED_PROP_KEYS } from './world/contract';
import { createCharacters, createNpcs } from './world/characters';
import { createDinos } from './world/dinos';
import { createGround, createFx } from './world/ground';
import { createProps, PROP_DISPLAY_HEIGHTS } from './world/props';

export type {
  SpriteSource,
  SpriteArt,
  ActorArt,
  WorldArt,
  PropKey,
  ExtraPropKey,
} from './world/contract';
export { REQUIRED_PROP_KEYS, EXTRA_PROP_KEYS } from './world/contract';

/**
 * Recommended on-screen heights (world units) for actors.
 * The engine may override these; T-Rex is intentionally huge (≈390) while
 * playable characters sit at ≈124 so scenes read as "people vs. giants".
 */
export const ACTOR_DISPLAY_HEIGHTS = {
  characters: {
    grant: 124,
    sattler: 124,
    malcolm: 124,
    muldoon: 124,
  },
  dinos: {
    trex: 390,
    raptor: 150,
    dilophosaurus: 165,
    gallimimus: 160,
    brachiosaurus: 420,
    triceratops: 205,
  },
  npcs: {
    tim: 95,
    lex: 95,
    guard: 118,
  },
} as const;

/** Recommended on-screen heights (world units) for every prop key. */
export { PROP_DISPLAY_HEIGHTS };

export { REQUIRED_PROP_KEYS as WORLD_PROP_KEYS } from './world/contract';

let cached: WorldArt | null = null;

/**
 * Build (once) and return every runtime sprite. Synchronous: canvases are
 * painted immediately and cached for the lifetime of the page.
 */
export function createWorldArt(): WorldArt {
  if (cached) return cached;

  const characters = createCharacters();
  const dinos = createDinos();
  const npcs = createNpcs();
  const props = createProps();
  const ground = createGround();
  const fx = createFx();

  // Safety net: every map-referenced prop key must have real artwork.
  for (const key of REQUIRED_PROP_KEYS) {
    if (!props[key]) {
      throw new Error(`[art-world] missing required prop artwork: ${key}`);
    }
  }

  cached = {
    characters: characters as WorldArt['characters'],
    dinos: dinos as WorldArt['dinos'],
    npcs: npcs as WorldArt['npcs'],
    props,
    ground,
    fx,
  };
  return cached;
}

/** Drop the cached world art (used by hot-reload / QA tooling). */
export function resetWorldArtCache(): void {
  cached = null;
}

void (null as unknown as ActorArt);
void (null as unknown as SpriteArt);
