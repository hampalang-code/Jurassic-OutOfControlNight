import type { ChapterId, DinoSpecies, RegionId, TimePhase, WeaponId } from '../game/types';
import type { PropKey } from './props';

export interface V2PropPlacement {
  key: PropKey;
  x: number;
  y: number;
  /** Display height in world units; defaults to PROP_DEFAULT_HEIGHTS[key]. */
  height?: number;
  flip?: boolean;
  alpha?: number;
  layer?: 'ground' | 'normal' | 'foreground';
  sortBias?: number;
}

export interface V2Obstacle {
  x: number;
  y: number;
  w: number;
  h: number;
  /** solid: blocks movement; destructible: breakable by T-Rex/raptors; fence: electric; low: blocks movement only */
  kind?: 'solid' | 'destructible' | 'fence' | 'low';
  /** Block line of sight (default true; low/destructible may be false). */
  sight?: boolean;
  tag?: string;
}

export interface V2HideZone {
  x: number;
  y: number;
  w: number;
  h: number;
  kind: 'grass' | 'shadow';
}

export interface V2Light {
  x: number;
  y: number;
  /** Warm/amber/red/white glow, CSS hex string. */
  color?: string;
  radius?: number;
  intensity?: number;
  flicker?: number;
  kind?: 'lamp' | 'fire' | 'emergency' | 'facility' | 'moon' | 'vehicle' | 'dock';
}

export type InteractableKind =
  | 'main' | 'archive' | 'log' | 'node' | 'quest' | 'env' | 'radio' | 'exit' | 'poi';

export interface V2Interactable {
  /** Stable id, e.g. `archive:ch1-1`, `node:grant:1`, `main:1:paddock`, `sq:ch1-01:a`. */
  id: string;
  x: number;
  y: number;
  radius?: number;
  kind?: InteractableKind;
  /** Optional override prompt; engine derives a default from content when omitted. */
  prompt?: string;
  label?: string;
  /** Marker only (no direct interaction); used for POIs/route hints. */
  markerOnly?: boolean;
}

export interface V2Safehouse {
  /** e.g. `ch1-ranger`, `ch1-shed`. */
  id: string;
  name: string;
  x: number;
  y: number;
  /** Interaction point (door); defaults to x,y. */
  doorX?: number;
  doorY?: number;
  radius?: number;
}

export interface V2NpcPlacement {
  id: 'zhou' | 'xiaoman' | 'linlan' | 'ahai';
  x: number;
  y: number;
  facing?: number;
}

export type CacheKind = 'weapon' | 'ammo' | 'supplies' | 'material';

export interface V2Cache {
  id: string;
  x: number;
  y: number;
  kind: CacheKind;
  weapon?: WeaponId;
  ammo?: 'ammo_pistol' | 'ammo_shotgun' | 'ammo_rifle' | 'ammo_tranq' | 'ammo_flare';
  ammoAmount?: number;
  material?: 'electronics' | 'metal' | 'cloth' | 'chemicals' | 'wood';
  materialAmount?: number;
  items?: Partial<Record<'medkit' | 'battery' | 'decoy' | 'trap' | 'part_barricade' | 'part_light' | 'emergency_syringe', number>>;
  label?: string;
}

export interface V2Nest {
  id: string;
  x: number;
  y: number;
  radius: number;
  species: DinoSpecies;
  label: string;
}

export interface V2DinoSpawn {
  id: string;
  species: DinoSpecies;
  x: number;
  y: number;
  behavior: 'ambient' | 'patrol' | 'hunt' | 'boss';
  /** Patrol radius / leash. */
  radius?: number;
  /** Group id so pack members stay together. */
  group?: string;
  /** Only active during these phases (omit = always). */
  phases?: TimePhase[];
  /** Spawn is removed once this flag is set (e.g. boss_killed). */
  requires?: string;
  /** Optional patrol waypoints; defaults to a circle around spawn. */
  waypoints?: Array<{ x: number; y: number }>;
}

export interface V2MapDef {
  id: RegionId;
  chapter: ChapterId;
  title: string;
  width: number;
  height: number;
  /** Player entry point and facing (radians; 0 = facing right). */
  entry: { x: number; y: number; facing?: number };
  props: V2PropPlacement[];
  obstacles: V2Obstacle[];
  hideZones: V2HideZone[];
  lights: V2Light[];
  interactables: V2Interactable[];
  safehouses: V2Safehouse[];
  npcs: V2NpcPlacement[];
  caches: V2Cache[];
  nests: V2Nest[];
  spawns: V2DinoSpawn[];
  /** Optional named anchors for scripted events (e.g. storm, bribe, arena, dock). */
  anchors?: Record<string, { x: number; y: number }>;
  /** Visual/audio hints for the renderer & audio. */
  atmosphere: {
    interior?: boolean;
    baseRain?: number;
    baseFog?: number;
    groundTint?: string;
    ambientWind?: number;
    music?: string;
  };
}

export interface MapValidationIssue {
  level: 'error' | 'warn';
  message: string;
}

export interface MapValidationResult {
  ok: boolean;
  issues: MapValidationIssue[];
  stats: {
    area: number;
    props: number;
    obstacles: number;
    interactables: number;
    caches: number;
    spawns: number;
    safehouses: number;
    npcs: number;
  };
}

export type { ChapterId, RegionId, TimePhase, DinoSpecies, WeaponId, PropKey, V2MapDef as MapDef };
