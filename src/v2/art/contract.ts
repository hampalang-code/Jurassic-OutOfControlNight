/**
 * v2.0 art contract. All art is original procedural Canvas 2D; NO external images/fonts/URLs.
 * Style: realistic cinematic 2.5D (wet jungle, storm, warm sodium vs cold night, blood/wounds restrained).
 *
 * Actors: every canvas draws the actor centred horizontally with its FEET at (ax, ay) of the canvas
 * (default ax=0.5, ay=0.9). The renderer flips horizontally for left-facing. `height` is the on-screen
 * world-unit height at scale 1; widths follow canvas aspect.
 */
import type { CharacterId, ChapterId, DinoSpecies, NpcId, WeaponId } from '../game/types';
import type { PropKey } from '../world/props';

export type ArtCanvas = HTMLCanvasElement;
export type AnimName =
  | 'idle' | 'walk' | 'run' | 'attack' | 'hurt' | 'roar' | 'limp' | 'death'
  | 'dodge' | 'melee' | 'dead';

export interface ActorArt {
  /** Pose name → frames played in order (loop for idle/walk/run/limp; hold last for death/hurt). */
  frames: Partial<Record<AnimName, ArtCanvas[]>> & { idle: ArtCanvas[] };
  /** On-screen world-unit height. */
  height: number;
  /** Normalized feet anchor. Defaults: x=0.5, y=0.9. */
  anchorX?: number;
  anchorY?: number;
}

export interface DinoArt extends ActorArt {
  species: DinoSpecies;
  /** Realistic species name/descriptor for QA/art gallery (e.g. "霸王龙"). */
  label: string;
  /** Required animation coverage for every species. */
  frames: Record<'idle' | 'walk' | 'run' | 'attack' | 'hurt' | 'roar' | 'limp' | 'death', ArtCanvas[]>;
}

export interface HumanArt extends ActorArt {
  id: CharacterId | NpcId;
  name: string;
  portrait: ArtCanvas;
  /** Aim poses per weapon; renderer falls back to `aim.pistol` or `idle` when missing. */
  aim?: Partial<Record<WeaponId, ArtCanvas[]>>;
  frames: Partial<Record<AnimName, ArtCanvas[]>> & { idle: ArtCanvas[]; run: ArtCanvas[] };
}

export interface CreatureArt {
  dinos: Record<DinoSpecies, DinoArt>;
  heroes: Record<CharacterId, HumanArt>;
  npcs: Record<NpcId, HumanArt>;
}

export interface WorldArt {
  /**
   * Full-map painted ground, one canvas per region. Aspect must match the map dimensions
   * (ch1 5000×2800, ch2 4800×2700, ch3 5000×2800; renderer stretches to map size).
   * Recommended resolution ≈ 0.4 px per world unit (2000×1120 etc.), richer where needed.
   */
  grounds: Record<'ch1' | 'ch2' | 'ch3', ArtCanvas>;
  /** One realistic sprite per PROP_KEYS entry; bottom-centre anchor (0.5, 0.92). */
  props: Record<PropKey, ArtCanvas>;
}

/** Keys for ScreenArt.icons. UI can use these as <img> OR fall back to text/CSS. */
export const ICON_KEYS = [
  'weapon:pistol', 'weapon:shotgun', 'weapon:rifle', 'weapon:tranq', 'weapon:stun', 'weapon:flare',
  'tool:hammer',
  'ammo:pistol', 'ammo:shotgun', 'ammo:rifle', 'ammo:tranq', 'ammo:flare',
  'item:medkit', 'item:battery', 'item:decoy', 'item:trap', 'item:part_barricade', 'item:part_light',
  'item:emergency_syringe',
  'material:electronics', 'material:metal', 'material:cloth', 'material:chemicals', 'material:wood',
  'upgrade:lights', 'upgrade:barricade', 'upgrade:medical', 'upgrade:workbench', 'upgrade:storage',
  'upgrade:radio', 'upgrade:bed',
  'skill:grant', 'skill:sattler', 'skill:malcolm', 'skill:muldoon',
  'ui:hp', 'ui:stamina', 'ui:flashlight', 'ui:syringe', 'ui:danger', 'ui:objective', 'ui:clock',
  'ui:map', 'ui:quest', 'ui:archive', 'ui:save', 'ui:storm', 'ui:night',
] as const;

export type IconKey = (typeof ICON_KEYS)[number];

/** Owned by art-screens (`src/v2/art/screens.ts` → createScreenArt()). */
export interface ScreenBaseArt {
  /** Title key art, 1600×900 (no baked title text; UI overlays type). */
  title: ArtCanvas;
  /** Select screen atmospheric background, 1600×900. */
  select: ArtCanvas;
  /** Prologue atmospheric illustration, 1600×900. */
  prologue: ArtCanvas;
  /** Chapter cards, 1600×900 each. */
  chapters: Record<ChapterId, ArtCanvas>;
  /** Optional region map art background; UI/renderer draws markers over it. */
  map?: ArtCanvas;
  /** Original emblem / emblem mark (transparent PNG-like canvas). */
  emblem: ArtCanvas;
  /** Icon set — every ICON_KEYS entry should be present. */
  icons: Record<string, ArtCanvas>;
}

/** Ending cards owned by art-endings (`src/v2/art/endings.ts` → createEndingCards()). */
export type EndingCards = Record<string, ArtCanvas>;

/** Full assembled screen art (App composes ScreenBaseArt + EndingCards). */
export interface ScreenArt extends ScreenBaseArt {
  /** Ending cards keyed `${character}:${dawn|survivor}`, 1600×900 each. */
  endings: EndingCards;
}

export interface ArtBundle {
  creatures: CreatureArt;
  world: WorldArt;
  screens: ScreenArt;
}

/** Recommended scale guidance (world units; camera view height ≈ 640). */
export const ART_HEIGHT_GUIDE = {
  heroes: 150,
  npcs: 146,
  trex: 440,
  raptor: 178,
  dilophosaurus: 188,
  gallimimus: 198,
  brachiosaurus: 560,
  triceratops: 270,
} as const;
