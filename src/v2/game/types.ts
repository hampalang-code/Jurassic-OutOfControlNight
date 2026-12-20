/** Core shared types for v2.0 (engine, content, world, UI, QA). */

export type CharacterId = 'grant' | 'sattler' | 'malcolm' | 'muldoon';
export type Difficulty = 'survival' | 'hardcore';
export type ChapterId = 1 | 2 | 3;
export type RegionId = 'ch1' | 'ch2' | 'ch3';
export type TimePhase = 'day' | 'dusk' | 'night' | 'predawn' | 'dawn';
export type DinoSpecies = 'trex' | 'raptor' | 'dilophosaurus' | 'gallimimus' | 'brachiosaurus' | 'triceratops';

export type WeaponId = 'pistol' | 'shotgun' | 'rifle' | 'tranq' | 'stun' | 'flare';
export type RangedWeaponId = Exclude<WeaponId, 'stun'>;
export type ToolId = 'hammer' | 'stun';
export type WeaponSlotKey = 'primary1' | 'primary2' | 'tool';
export type AmmoId = 'ammo_pistol' | 'ammo_shotgun' | 'ammo_rifle' | 'ammo_tranq' | 'ammo_flare';
export type MaterialId = 'electronics' | 'metal' | 'cloth' | 'chemicals' | 'wood';
export type ConsumableId = 'medkit' | 'battery' | 'decoy' | 'trap' | 'part_barricade' | 'part_light';
export type CraftableId = ConsumableId | 'emergency_syringe';
export type UpgradeId = 'lights' | 'barricade' | 'medical' | 'workbench' | 'storage' | 'radio' | 'bed';
export type NpcId = 'zhou' | 'xiaoman' | 'linlan' | 'ahai';
export type EndingTier = 'dawn' | 'survivor';
export type EventType =
  | 'storm_front' | 'power_out' | 'fence_fault' | 'migration'
  | 'pack_hunt' | 'distress_call' | 'supply_drop' | 'radio_signal' | 'camp_attack';
export type SideQuestStatus = 'offered' | 'active' | 'done' | 'failed' | 'missed' | 'declined';
export type NpcStatus = 'unknown' | 'met' | 'rescued' | 'left' | 'missing';

export const CHARACTER_IDS: readonly CharacterId[] = ['grant', 'sattler', 'malcolm', 'muldoon'];
export const CHAPTER_IDS: readonly ChapterId[] = [1, 2, 3];
export const REGION_IDS: readonly RegionId[] = ['ch1', 'ch2', 'ch3'];
export const DINO_SPECIES: readonly DinoSpecies[] = [
  'trex', 'raptor', 'dilophosaurus', 'gallimimus', 'brachiosaurus', 'triceratops',
];
export const WEAPON_IDS: readonly WeaponId[] = ['pistol', 'shotgun', 'rifle', 'tranq', 'stun', 'flare'];
export const AMMO_IDS: readonly AmmoId[] = ['ammo_pistol', 'ammo_shotgun', 'ammo_rifle', 'ammo_tranq', 'ammo_flare'];
export const MATERIAL_IDS: readonly MaterialId[] = ['electronics', 'metal', 'cloth', 'chemicals', 'wood'];
export const CONSUMABLE_IDS: readonly ConsumableId[] = ['medkit', 'battery', 'decoy', 'trap', 'part_barricade', 'part_light'];
export const UPGRADE_IDS: readonly UpgradeId[] = ['lights', 'barricade', 'medical', 'workbench', 'storage', 'radio', 'bed'];
export const NPC_IDS: readonly NpcId[] = ['zhou', 'xiaoman', 'linlan', 'ahai'];
export const ENDING_TIERS: readonly EndingTier[] = ['dawn', 'survivor'];

export interface Settings {
  volume: number;
  muted: boolean;
  voiceEnabled: boolean;
  aimAssist: boolean;
}

export interface MetaSave {
  version: 2;
  endings: Record<CharacterId, { dawn: boolean; survivor: boolean }>;
  codex: {
    archives: string[];
    logs: string[];
    npcs: NpcId[];
    endingsSeen: string[];
  };
  settings: Settings;
  lastCharacter?: CharacterId;
  lastDifficulty?: Difficulty;
  prologueSeen?: boolean;
  updatedAt: number;
}

export interface WeaponSlotSave {
  id: WeaponId;
  /** Rounds currently in the magazine / loaded. */
  mag: number;
}

export interface SideQuestState {
  status: SideQuestStatus;
  /** Index of the next incomplete step. */
  step: number;
  /** Wall-clock-ish run time when accepted / finished (for stats). */
  acceptedAt: number;
  finishedAt?: number;
}

export interface BaseState {
  upgrades: Partial<Record<UpgradeId, number>>;
  /** Number of times resupply was taken at this safehouse (limits per visit). */
  resupplyCount?: number;
  /** Daylight / phase key for resupply refresh. */
  resupplyDay?: string;
  visited?: boolean;
}

export interface RunSave {
  version: 2;
  character: CharacterId;
  difficulty: Difficulty;
  chapter: ChapterId;
  region: RegionId;
  phase: TimePhase;
  timeSec: number;
  player: {
    x: number;
    y: number;
    facing: number;
    hp: number;
    stamina: number;
    flashlightOn: boolean;
    battery: number;
  };
  syringes: number;
  syringeCap: number;
  weapons: {
    primary1: WeaponSlotSave | null;
    primary2: WeaponSlotSave | null;
    tool: ToolId;
    active: WeaponSlotKey;
  };
  reserve: Record<AmmoId, number>;
  inventory: Record<ConsumableId, number>;
  materials: Record<MaterialId, number>;
  blueprints: string[];
  nodes: string[];
  archives: string[];
  logs: string[];
  mainStep: number;
  sideQuests: Record<string, SideQuestState>;
  npcs: Record<NpcId, { status: NpcStatus; met: boolean }>;
  bases: Record<string, BaseState>;
  events: {
    active?: string;
    activeUntil?: number;
    nextAt?: number;
    done: string[];
    resolved: string[];
  };
  explored: string;
  discovered: string[];
  kills: Record<DinoSpecies, number>;
  totalKills: number;
  trexKilled: boolean;
  flags: Record<string, boolean | number | string>;
  stats: {
    shotsFired: number;
    shotsHit: number;
    damageTaken: number;
    deaths: number;
    sideQuestsDone: number;
    npcsRescued: number;
  };
  savedAt: number;
  checkpoint: 'chapter' | 'safehouse' | 'end';
}
