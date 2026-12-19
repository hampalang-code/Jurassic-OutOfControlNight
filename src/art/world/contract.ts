/**
 * Runtime world art contract — re-exported verbatim from `src/art/world.ts`.
 * Types and prop keys are kept in this module so the drawing modules can share
 * them without importing the assembly entry point.
 */
export type SpriteSource = HTMLCanvasElement | string;

export interface SpriteArt {
  src: SpriteSource;
  w: number;
  h: number;
  ax: number;
  ay: number;
}

export interface ActorArt {
  idle: SpriteArt;
  move?: SpriteArt;
  attack?: SpriteArt;
  hurt?: SpriteArt;
}

export interface WorldArt {
  characters: Record<'grant' | 'sattler' | 'malcolm' | 'muldoon', ActorArt>;
  dinos: Record<
    'trex' | 'raptor' | 'dilophosaurus' | 'gallimimus' | 'brachiosaurus' | 'triceratops',
    ActorArt
  >;
  npcs: Record<'tim' | 'lex' | 'guard', SpriteArt>;
  props: Record<string, SpriteArt>;
  ground: Record<'jungle' | 'visitor' | 'perimeter', SpriteArt>;
  fx: {
    shadow: SpriteArt;
    glow: SpriteArt;
    grassPatch: SpriteArt;
    shadowPatch: SpriteArt;
  };
}

/** Frozen list of prop keys the chapter maps may reference. Art may add extra keys. */
export const REQUIRED_PROP_KEYS = [
  // nature
  'tree_large',
  'palm',
  'fern',
  'bush',
  'rock_large',
  'rock_small',
  'log',
  'grass_tuft',
  // park exterior
  'fence_post',
  'fence_segment',
  'fence_broken',
  'main_gate',
  'paddock_sign',
  'lamp_post',
  'crate',
  'barrel',
  'jeep_wreck',
  'maintenance_shed',
  'breaker_box',
  'lure_station',
  'dock_boat',
  'dock_plank',
  'searchlight',
  'generator',
  // visitor centre interior
  'wall_panel',
  'door_wood',
  'reception_desk',
  'table_round',
  'chair',
  'plant_indoor',
  'sofa',
  'counter_steel',
  'kitchen_island',
  'stove',
  'fridge',
  'pantry_door',
  'shelf',
  'console',
  'server_rack',
  'locker',
  'medical_cot',
  'medical_cabinet',
  'breaker_panel',
  'terminal',
  'floor_lamp',
  'rug',
  // optional gameplay dressing
  'trap',
  'decoy',
] as const;

export type PropKey = (typeof REQUIRED_PROP_KEYS)[number];

/** Extra dressing keys the art additionally provides (not required by maps). */
export const EXTRA_PROP_KEYS = [
  'archive_pickup',
  'archive_0',
  'archive_1',
  'archive_2',
  'archive_3',
  'archive_4',
  'archive_5',
  'archive_6',
  'archive_7',
  'archive_8',
  'checkpoint_beacon',
  'medkit',
  'electric_arc',
] as const;

export type ExtraPropKey = (typeof EXTRA_PROP_KEYS)[number];
