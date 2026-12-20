/**
 * v2.0 economy: run creation, weapons/ammo, pickups, crafting, safehouse upgrades,
 * quest rewards, resupply and derived/base effect getters.
 *
 * Layering: this module depends only on `data.ts`, `types.ts` and the canonical ID
 * constants in `content/ids.ts` (plus type-only `QuestRewards` from `content/types.ts`).
 * `progression.ts` builds on top of it and re-exports the base-effect getters.
 *
 * Mutating functions mutate `run` in place and return a result summary; pure queries
 * never mutate. All material/item counts are integers; invalid/negative amounts are
 * ignored. Safehouse upgrades are per-chapter in effect: global bonuses derived from
 * upgrades (medical syringe cap, lights night vision, radio intel) only consider the
 * safehouses of `run.chapter` (upgrades never carry across chapters).
 */
import {
  AMMO, CHARACTERS, CONSUMABLES, DIFFICULTIES, MATERIALS,
  PLAYER_MAX_HP, RECIPES, START_ITEMS, START_MATERIALS, STAMINA_MAX, TOOLS, UPGRADES, UPGRADE_MAX_LEVEL,
  WEAPONS, WORKBENCH_DISCOUNT,
  type RecipeDef, type ToolDef, type UpgradeDef, type WeaponDef,
} from './data';
import {
  AMMO_IDS, CONSUMABLE_IDS, DINO_SPECIES, MATERIAL_IDS, NPC_IDS, UPGRADE_IDS,
  type AmmoId, type BaseState, type ChapterId, type CharacterId, type ConsumableId, type CraftableId,
  type Difficulty, type EndingTier, type MaterialId, type RegionId, type RunSave, type TimePhase,
  type ToolId, type UpgradeId, type WeaponId, type WeaponSlotKey, type WeaponSlotSave,
} from './types';
import { REGION_BY_CHAPTER, SAFEHOUSE_IDS, nodeId } from '../content/ids';
import type { QuestRewards } from '../content/types';

/* ========================================================================== */
/*  Constants & small helpers                                                 */
/* ========================================================================== */

/** Cap for crafted parts (`part_barricade`, `part_light`); other caps come from CONSUMABLES. */
export const PART_ITEM_CAP = 9;
/** Materials are uncapped by design ("无负重"); this only guards against NaN/negative values. */
export const MATERIAL_HARD_CAP = 9999;
/** Malcolm's passive: 15% chance to save 1 material when crafting (opt-in via `opts.rng`). */
export const MALCOLM_SAVE_CHANCE = 0.15;
/** Base flashlight battery is a 0–100 percentage (battery item restores 60). */
export const FLASHLIGHT_BATTERY_MAX = 100;

/** Base rest HP (bed L1); +15 with medical L1 at the same safehouse. */
export const BED_REST_HP = 30;
export const MEDICAL_REST_BONUS_HP = 15;
/** Medical L2 revive bonus HP (applied by the engine on syringe revive). */
export const MEDICAL_REVIVE_BONUS_HP = 15;
/** Lights L3: night flashlight vision radius multiplier (+15%). */
export const NIGHT_VISION_MUL_L3 = 1.15;
/** Lights L2 marks nearby nests on the map. */
export const LIGHTS_L2_NEST_MARKERS = true;

/** Safehouse illumination (lights L1 = 520; L2 +30%; L3 +20% more). */
export const SAFEHOUSE_LIGHT_BASE_RADIUS = 520;
export const LIGHTS_L2_RANGE_MUL = 1.3;
export const LIGHTS_L3_RANGE_MUL = 1.2;

/** Barricade L2: dinosaurs within 360 of the safehouse are slowed by 35%. */
export const DINO_SLOW_RADIUS = 360;
export const DINO_SLOW_FACTOR = 0.35;

/** Resupply base bundle (before upgrades). */
export const RESUPPLY_BASE_AMMO_PACKS = 1;
export const RESUPPLY_BASE_BATTERY = 1;
export const RESUPPLY_BASE_MATERIALS: Partial<Record<MaterialId, number>> = { metal: 1, wood: 1 };
/** Storage L2 adds 2 materials on top of the base bundle. */
export const STORAGE_L2_MATERIALS: Partial<Record<MaterialId, number>> = { metal: 1, cloth: 1 };

/** Default chapter start phase. */
export const DEFAULT_PHASE_BY_CHAPTER: Record<ChapterId, TimePhase> = {
  1: 'day',
  2: 'night',
  3: 'predawn',
};

export type UpgradePartId = 'part_barricade' | 'part_light';
export const UPGRADE_PART_IDS: readonly UpgradePartId[] = ['part_barricade', 'part_light'];

/** Any item id accepted by `addItem` (emergency syringes live in `run.syringes`, not inventory). */
export type ItemId = ConsumableId | 'emergency_syringe' | 'syringe';

/** Cost of crafting or upgrading: raw materials + crafted parts (parts are never discounted). */
export interface Cost {
  materials: Partial<Record<MaterialId, number>>;
  parts: Partial<Record<UpgradePartId, number>>;
}

function emptyCost(): Cost {
  return { materials: {}, parts: {} };
}

function finiteNumber(v: unknown, fallback = 0): number {
  return typeof v === 'number' && Number.isFinite(v) ? v : fallback;
}

function toInt(v: unknown, fallback = 0): number {
  return Math.floor(finiteNumber(v, fallback));
}

function clampInt(v: unknown, min: number, max: number, fallback = 0): number {
  const n = toInt(v, fallback);
  return Math.max(min, Math.min(max, n));
}

function clampNum(v: unknown, min: number, max: number, fallback = 0): number {
  const n = finiteNumber(v, fallback);
  return Math.max(min, Math.min(max, n));
}

export function chapterDefaultPhase(chapter: ChapterId): TimePhase {
  return DEFAULT_PHASE_BY_CHAPTER[chapter] ?? 'day';
}

/** Safehouse ids belonging to a chapter (canonical `ch1-*`, `ch2-*`, `ch3-*` ids). */
export function chapterSafehouseIds(chapter: ChapterId): string[] {
  return SAFEHOUSE_IDS.filter((id) => id.startsWith(`ch${chapter}-`));
}

/** Safehouse ids of the run's current chapter. */
export function currentChapterSafehouseIds(run: RunSave): string[] {
  return chapterSafehouseIds(run.chapter);
}

/** Cap for a consumable item (medkit 3, battery 4, decoy 3, trap 3, parts 9). */
export function consumableCap(item: ConsumableId): number {
  const def = CONSUMABLES[item];
  return def?.max ?? PART_ITEM_CAP;
}

/* ========================================================================== */
/*  Run creation                                                              */
/* ========================================================================== */

export interface CreateRunOptions {
  /** Starting chapter (default 1). */
  chapter?: ChapterId;
  /** Starting time phase (default: day for ch1, night for ch2, predawn for ch3). */
  phase?: TimePhase;
  /** Starting main objective step, 1-based (default 1; matches MAIN_STEPS index + 1). */
  mainStep?: number;
  /** Safehouse ids to initialize in `run.bases` (default: all canonical SAFEHOUSE_IDS). */
  safehouseIds?: readonly string[];
  /** Player spawn (engine normally overwrites from `map.entry`). Default 0,0. */
  x?: number;
  y?: number;
  facing?: number;
  timeSec?: number;
  /** Override initial emergency syringes (clamped to the difficulty cap). */
  syringes?: number;
  savedAt?: number;
  checkpoint?: RunSave['checkpoint'];
}

function makeWeaponSlot(id: WeaponId): WeaponSlotSave {
  return { id, mag: WEAPONS[id]?.magSize ?? 0 };
}

function emptyReserve(): Record<AmmoId, number> {
  const out = {} as Record<AmmoId, number>;
  for (const id of AMMO_IDS) out[id] = 0;
  return out;
}

function emptyInventory(): Record<ConsumableId, number> {
  const out = {} as Record<ConsumableId, number>;
  for (const id of CONSUMABLE_IDS) out[id] = 0;
  return out;
}

function emptyMaterials(): Record<MaterialId, number> {
  const out = {} as Record<MaterialId, number>;
  for (const id of MATERIAL_IDS) out[id] = 0;
  return out;
}

function emptyKills(): RunSave['kills'] {
  const out = {} as RunSave['kills'];
  for (const s of DINO_SPECIES) out[s] = 0;
  return out;
}

/**
 * Create a fresh RunSave skeleton for a new run.
 * - chapter 1, phase 'day' (or per `opts`), region derived from chapter, mainStep 1.
 * - Player defaults: hp 100, stamina 100, flashlight off, battery 100; x/y default 0,0.
 * - Start loadout from CHARACTERS: full magazines, reserve, tool; `active = 'primary1'`.
 * - `syringes` / `syringeCap` from difficulty (survival 2/2, hardcore 0/0).
 * - START_ITEMS, START_MATERIALS, all ammo/material/inventory/kill keys initialized.
 * - Bases initialized for `opts.safehouseIds` (default all SAFEHOUSE_IDS), all upgrades 0.
 * - NPCs all `{status:'unknown', met:false}`; sideQuests `{}`; events `{done:[], resolved:[]}`.
 * - `savedAt` defaults to `Date.now()` (pass `opts.savedAt` for deterministic tests).
 */
export function createRun(
  character: CharacterId,
  difficulty: Difficulty,
  opts: CreateRunOptions = {},
): RunSave {
  const charDef = CHARACTERS[character];
  if (!charDef) throw new Error(`createRun: unknown character "${String(character)}"`);
  const chapter: ChapterId = opts.chapter ?? 1;
  const region: RegionId = REGION_BY_CHAPTER[chapter] ?? 'ch1';
  const phase: TimePhase = opts.phase ?? chapterDefaultPhase(chapter);
  const baseSyringes = DIFFICULTIES[difficulty]?.syringes ?? 0;
  const syringeCap = Math.max(0, baseSyringes);
  const syringes = clampInt(opts.syringes ?? baseSyringes, 0, syringeCap);

  const weapons = {
    primary1: charDef.start.primary1 ? makeWeaponSlot(charDef.start.primary1) : null,
    primary2: charDef.start.primary2 ? makeWeaponSlot(charDef.start.primary2) : null,
    tool: charDef.start.tool,
    active: 'primary1' as WeaponSlotKey,
  };

  const reserve = emptyReserve();
  for (const [id, amount] of Object.entries(charDef.start.reserve ?? {})) {
    const ammoId = id as AmmoId;
    if (!AMMO[ammoId]) continue;
    reserve[ammoId] = clampInt(amount, 0, AMMO[ammoId].reserveMax);
  }

  const inventory = emptyInventory();
  for (const id of CONSUMABLE_IDS) inventory[id] = Math.max(0, toInt(START_ITEMS[id] ?? 0));

  const materials = emptyMaterials();
  for (const id of MATERIAL_IDS) materials[id] = Math.max(0, toInt(START_MATERIALS[id] ?? 0));

  const safehouseIds = opts.safehouseIds ?? SAFEHOUSE_IDS;
  const bases: Record<string, BaseState> = {};
  for (const id of safehouseIds) bases[id] = { upgrades: {}, resupplyCount: 0, visited: false };

  const npcs = {} as RunSave['npcs'];
  for (const id of NPC_IDS) npcs[id] = { status: 'unknown', met: false };

  const sideQuests: RunSave['sideQuests'] = {};
  const explored: RunSave['explored'] = '';

  return {
    version: 2,
    character,
    difficulty,
    chapter,
    region,
    phase,
    timeSec: Math.max(0, finiteNumber(opts.timeSec, 0)),
    player: {
      x: finiteNumber(opts.x, 0),
      y: finiteNumber(opts.y, 0),
      facing: finiteNumber(opts.facing, 0),
      hp: PLAYER_MAX_HP,
      stamina: STAMINA_MAX,
      flashlightOn: false,
      battery: FLASHLIGHT_BATTERY_MAX,
    },
    syringes,
    syringeCap,
    weapons,
    reserve,
    inventory,
    materials,
    blueprints: [],
    nodes: [],
    archives: [],
    logs: [],
    mainStep: Math.max(1, toInt(opts.mainStep, 1)),
    sideQuests,
    npcs,
    bases,
    events: { done: [], resolved: [] },
    explored,
    discovered: [],
    kills: emptyKills(),
    totalKills: 0,
    trexKilled: false,
    flags: {},
    stats: {
      shotsFired: 0,
      shotsHit: 0,
      damageTaken: 0,
      deaths: 0,
      sideQuestsDone: 0,
      npcsRescued: 0,
    },
    savedAt: finiteNumber(opts.savedAt, Date.now()),
    checkpoint: opts.checkpoint ?? 'chapter',
  };
}

/* ========================================================================== */
/*  Base upgrade access & derived state                                       */
/* ========================================================================== */

/** Ensure `run.bases[safehouseId]` exists and return it (creating a level-0 base if needed). */
export function ensureBase(run: RunSave, safehouseId: string): BaseState {
  if (!run.bases) run.bases = {};
  let base = run.bases[safehouseId];
  if (!base) {
    base = { upgrades: {}, resupplyCount: 0, visited: false };
    run.bases[safehouseId] = base;
  }
  if (!base.upgrades) base.upgrades = {};
  return base;
}

/** Upgrade level (0..max) at a specific safehouse; missing bases/upgrades read as 0. */
export function baseUpgradeLevel(run: RunSave, safehouseId: string, upgradeId: UpgradeId): number {
  const raw = run.bases?.[safehouseId]?.upgrades?.[upgradeId] ?? 0;
  const max = UPGRADE_MAX_LEVEL[upgradeId] ?? 0;
  return clampInt(raw, 0, max);
}

/** Max level of `upgradeId` across the current chapter's safehouses (upgrades do not carry across chapters). */
export function currentChapterUpgradeLevel(run: RunSave, upgradeId: UpgradeId): number {
  let best = 0;
  for (const id of currentChapterSafehouseIds(run)) {
    best = Math.max(best, baseUpgradeLevel(run, id, upgradeId));
  }
  return best;
}

/** Workbench level (0–3) at this safehouse. L1 unlocks basic crafting, L2 advanced recipes, L3 15% discount. */
export function workbenchLevel(run: RunSave, safehouseId: string): number {
  return baseUpgradeLevel(run, safehouseId, 'workbench');
}

/** Workbench L3 discount rate at this safehouse (0 or 0.15). */
export function workbenchDiscount(run: RunSave, safehouseId: string): number {
  return workbenchLevel(run, safehouseId) >= 3 ? WORKBENCH_DISCOUNT : 0;
}

/** Base emergency-syringe cap from difficulty alone (survival 2, hardcore 0). */
export function baseSyringeCap(difficulty: Difficulty): number {
  return Math.max(0, DIFFICULTIES[difficulty]?.syringes ?? 0);
}

/**
 * Derived emergency-syringe cap: difficulty base + medical L2 (+1) in the current chapter.
 * Hardcore is always 0 (medical upgrades never grant syringes in hardcore).
 */
export function medicalSyringeCap(run: RunSave): number {
  if (run.difficulty === 'hardcore') return 0;
  const base = baseSyringeCap(run.difficulty);
  return base + (currentChapterUpgradeLevel(run, 'medical') >= 2 ? 1 : 0);
}

/** Medical L2 revive bonus HP in the current chapter (0 or 15). */
export function medicalReviveBonus(run: RunSave): number {
  return currentChapterUpgradeLevel(run, 'medical') >= 2 ? MEDICAL_REVIVE_BONUS_HP : 0;
}

export interface DerivedState {
  syringeCap: number;
  syringes: number;
}

/**
 * Recompute and clamp derived run state:
 * - `run.syringeCap` = difficulty base + medical L2 (hardcore 0); clamp `run.syringes`.
 * - Clamp inventory to item caps, reserve to AMMO.reserveMax, materials ≥ 0, hp/stamina/battery to bounds.
 * Call after loading a save, after changing bases/upgrades, or before resupply. Idempotent.
 */
export function syncDerived(run: RunSave): DerivedState {
  run.syringeCap = medicalSyringeCap(run);
  run.syringes = clampInt(run.syringes, 0, run.syringeCap);

  if (!run.inventory) run.inventory = emptyInventory();
  for (const id of CONSUMABLE_IDS) {
    const cap = consumableCap(id);
    run.inventory[id] = clampInt(run.inventory[id] ?? 0, 0, cap);
  }
  if (!run.reserve) run.reserve = emptyReserve();
  for (const id of AMMO_IDS) {
    run.reserve[id] = clampInt(run.reserve[id] ?? 0, 0, AMMO[id].reserveMax);
  }
  if (!run.materials) run.materials = emptyMaterials();
  for (const id of MATERIAL_IDS) {
    run.materials[id] = clampInt(run.materials[id] ?? 0, 0, MATERIAL_HARD_CAP);
  }
  if (run.player) {
    run.player.hp = clampNum(run.player.hp, 0, PLAYER_MAX_HP, PLAYER_MAX_HP);
    run.player.stamina = clampNum(run.player.stamina, 0, STAMINA_MAX, STAMINA_MAX);
    run.player.battery = clampNum(run.player.battery, 0, FLASHLIGHT_BATTERY_MAX, FLASHLIGHT_BATTERY_MAX);
  }
  return { syringeCap: run.syringeCap, syringes: run.syringes };
}

/** Refill emergency syringes to the current cap; returns the number added. */
export function refillSyringes(run: RunSave): number {
  syncDerived(run);
  const before = run.syringes;
  run.syringes = run.syringeCap;
  return run.syringes - before;
}

/* ========================================================================== */
/*  Weapon slots, firing & reloading                                          */
/* ========================================================================== */

export interface ActiveWeapon {
  slot: WeaponSlotKey;
  /** Active weapon/tool id (`hammer` when the hammer tool is active). */
  id: WeaponId | ToolId;
  isTool: boolean;
  /** Weapon definition when a primary slot is active; null for tools. */
  def: WeaponDef | null;
  /** Tool definition when the tool slot is active; null for primaries. */
  tool: ToolDef | null;
  mag: number;
  magSize: number;
  reserve: number;
  ammoId?: AmmoId;
  reloadTime: number;
  fireInterval: number;
  noise: number;
  damage: number;
  range: number;
}

/**
 * Inspect the currently active weapon/tool with its magazine and reserve.
 * When the tool slot is active, `def` is null and `tool` is populated (`isTool: true`).
 * `mag`/`reserve` are always 0 for tools.
 */
export function activeWeapon(run: RunSave): ActiveWeapon {
  const slot: WeaponSlotKey = run.weapons?.active ?? 'primary1';
  const toolDef = toolDefOf(run);

  if (slot === 'primary1' || slot === 'primary2') {
    const save = run.weapons?.[slot];
    const def = save ? WEAPONS[save.id] : undefined;
    if (save && def) {
      const ammoId = def.ammoId;
      return {
        slot,
        id: def.id,
        isTool: false,
        def,
        tool: null,
        mag: clampInt(save.mag, 0, def.magSize),
        magSize: def.magSize,
        reserve: ammoId ? clampInt(run.reserve?.[ammoId] ?? 0, 0, AMMO[ammoId]?.reserveMax ?? 0) : 0,
        ammoId,
        reloadTime: def.reloadTime,
        fireInterval: def.fireInterval,
        noise: def.noise,
        damage: def.damage,
        range: def.range,
      };
    }
  }

  return {
    slot: 'tool',
    id: toolDef.id,
    isTool: true,
    def: null,
    tool: toolDef,
    mag: 0,
    magSize: 0,
    reserve: 0,
    reloadTime: 0,
    fireInterval: toolDef.fireInterval,
    noise: toolDef.noise,
    damage: toolDef.damage,
    range: toolDef.range,
  };
}

function toolDefOf(run: RunSave): ToolDef {
  const toolId = (run.weapons?.tool ?? 'hammer') as ToolId;
  return TOOLS[toolId] ?? TOOLS.hammer;
}

/** Current tool (hammer or stun) with an `active` flag; always available even when a gun is equipped. */
export function activeTool(run: RunSave): ToolDef & { active: boolean } {
  const def = toolDefOf(run);
  return { ...def, active: run.weapons?.active === 'tool' };
}

/** Id of the active weapon/tool. Returns `'hammer'`/`'stun'` when the tool slot is active. */
export function activeWeaponId(run: RunSave): WeaponId | ToolId {
  return activeWeapon(run).id;
}

/**
 * Switch the active slot. `primary1`/`primary2` are valid only when that slot holds a weapon;
 * `tool` is always valid. Returns true when the active slot changed/was already valid.
 */
export function switchWeapon(run: RunSave, slot: WeaponSlotKey): boolean {
  if (slot === 'tool') {
    run.weapons.active = 'tool';
    return true;
  }
  if (slot === 'primary1' || slot === 'primary2') {
    if (!run.weapons[slot]) return false;
    run.weapons.active = slot;
    return true;
  }
  return false;
}

/**
 * Consume one round from the active ranged weapon (or an explicit `slot`).
 * - Ranged primary with mag > 0: decrements mag, returns true.
 * - Empty/dry primary: returns false (no state change).
 * - Active tool (hammer/stun): returns true without consuming ammo.
 * Does NOT touch `stats` or fire cooldowns — the engine increments `stats.shotsFired`
 * and handles fire-interval/reload timing.
 */
export function consumeShot(run: RunSave, slot?: WeaponSlotKey): boolean {
  const target: WeaponSlotKey = slot ?? run.weapons?.active ?? 'primary1';
  if (target === 'tool') return true;
  const save = run.weapons?.[target];
  if (!save) return false;
  const def = WEAPONS[save.id];
  if (!def) return false;
  if (def.kind === 'melee' || def.magSize <= 0 || !def.ammoId) return true;
  if (save.mag <= 0) return false;
  save.mag -= 1;
  return true;
}

export interface ReloadInfo {
  weaponId: WeaponId;
  slot: WeaponSlotKey;
  ammoId: AmmoId;
  mag: number;
  magSize: number;
  /** Rounds missing from the magazine (magSize - mag). */
  missing: number;
  /** Reserve rounds available for this weapon. */
  reserve: number;
  /** True iff a reload would actually load rounds (mag not full AND reserve > 0). Start the reload timer only when true. */
  needsReserve: boolean;
  reloadTime: number;
}

/**
 * Inspect whether/why the active (or `slot`) ranged weapon can reload.
 * Returns null when the slot is the tool or holds a non-ranged/no-ammo weapon.
 * A full magazine returns info with `missing: 0, needsReserve: false`.
 */
export function startReloadInfo(run: RunSave, slot?: WeaponSlotKey): ReloadInfo | null {
  const target: WeaponSlotKey = slot ?? run.weapons?.active ?? 'primary1';
  if (target === 'tool') return null;
  const save = run.weapons?.[target];
  if (!save) return null;
  const def = WEAPONS[save.id];
  if (!def || def.kind !== 'ranged' || !def.ammoId || def.magSize <= 0) return null;
  const ammoId = def.ammoId;
  const mag = clampInt(save.mag, 0, def.magSize);
  const reserve = Math.max(0, toInt(run.reserve?.[ammoId] ?? 0));
  const missing = Math.max(0, def.magSize - mag);
  return {
    weaponId: def.id,
    slot: target,
    ammoId,
    mag,
    magSize: def.magSize,
    missing,
    reserve,
    needsReserve: missing > 0 && reserve > 0,
    reloadTime: def.reloadTime,
  };
}

export interface ReloadResult {
  weaponId: WeaponId;
  slot: WeaponSlotKey;
  ammoId: AmmoId;
  /** Rounds moved from reserve into the magazine. */
  loaded: number;
  mag: number;
  reserve: number;
}

/**
 * Complete a reload: move `min(magSize - mag, reserve)` rounds from reserve to mag.
 * Operates on the active slot unless `slot` is given (pass the slot that started reloading
 * so switching weapons mid-reload cannot load the wrong gun). Returns null for tools.
 */
export function finishReload(run: RunSave, slot?: WeaponSlotKey): ReloadResult | null {
  const target: WeaponSlotKey = slot ?? run.weapons?.active ?? 'primary1';
  if (target === 'tool') return null;
  const save = run.weapons?.[target];
  if (!save) return null;
  const def = WEAPONS[save.id];
  if (!def || def.kind !== 'ranged' || !def.ammoId || def.magSize <= 0) return null;
  const ammoId = def.ammoId;
  const reserve = Math.max(0, toInt(run.reserve?.[ammoId] ?? 0));
  const mag = clampInt(save.mag, 0, def.magSize);
  const loaded = Math.min(Math.max(0, def.magSize - mag), reserve);
  save.mag = mag + loaded;
  run.reserve[ammoId] = reserve - loaded;
  return { weaponId: def.id, slot: target, ammoId, loaded, mag: save.mag, reserve: run.reserve[ammoId] };
}

export interface GrantWeaponResult {
  id: WeaponId;
  slot: WeaponSlotKey;
  /** Weapon/tool that was dropped from the slot (primary replacement or tool swap). */
  replaced?: WeaponId | ToolId;
  replacedSlot?: WeaponSlotKey;
  /** Rounds supplied with the weapon (full magazine on a new ranged weapon; top-up rounds for a duplicate). */
  addedAmmo?: { ammoId: AmmoId; amount: number };
  /** True when the player already owned this weapon/tool and no slot changed (mag topped up / no-op). */
  alreadyOwned?: boolean;
}

/**
 * Grant a weapon/tool to the player.
 * - Primary: fills an empty `primary2` first, then empty `primary1`, else replaces the active primary
 *   (`active` when it is a primary slot, otherwise `primary2` if occupied, else `primary1`).
 *   A newly placed ranged weapon receives a full magazine (`fillMag !== false`); no reserve ammo is added.
 * - Duplicate primary already owned: tops up that slot's magazine instead of duplicating the slot.
 * - Tool (`stun`): sets `weapons.tool`; the previous tool is reported in `replaced`.
 * - Does NOT change `active` (except that replacing the active primary keeps it active with the new gun).
 *   Call `switchWeapon(run, res.slot)` afterwards if the engine wants auto-equip on pickup.
 * Returns null for an unknown weapon id. Reserve ammo from caches/rewards is handled separately.
 */
export function grantWeapon(
  run: RunSave,
  id: WeaponId,
  opts: { fillMag?: boolean } = {},
): GrantWeaponResult | null {
  const def = WEAPONS[id];
  if (!def) return null;
  const fillMag = opts.fillMag !== false;
  const w = run.weapons;

  if (def.slot === 'tool') {
    const toolId = id as unknown as ToolId; // only 'stun' has slot 'tool'
    const prev = w.tool;
    if (prev === toolId) return { id, slot: 'tool', alreadyOwned: true };
    w.tool = toolId;
    return { id, slot: 'tool', replaced: prev, replacedSlot: 'tool' };
  }

  const makeSlot = (): WeaponSlotSave => ({ id, mag: fillMag ? def.magSize : 0 });

  // Duplicate: top up the existing magazine instead of taking a second slot.
  for (const slot of ['primary1', 'primary2'] as const) {
    const existing = w[slot];
    if (existing && existing.id === id) {
      if (!fillMag) return { id, slot, alreadyOwned: true };
      const cur = clampInt(existing.mag, 0, def.magSize);
      if (cur < def.magSize) {
        existing.mag = def.magSize;
        return {
          id, slot, alreadyOwned: true,
          addedAmmo: def.ammoId ? { ammoId: def.ammoId, amount: def.magSize - cur } : undefined,
        };
      }
      return { id, slot, alreadyOwned: true };
    }
  }

  // Choose a target slot: fill empty primary2 first, then empty primary1, else replace.
  let target: 'primary1' | 'primary2';
  if (!w.primary2 && w.primary1) target = 'primary2';
  else if (!w.primary1 && w.primary2) target = 'primary1';
  else if (!w.primary1 && !w.primary2) target = 'primary1';
  else {
    // Both primaries occupied: replace the active primary, or primary2 when a tool is active.
    target = w.active === 'primary1' || w.active === 'primary2' ? w.active : 'primary2';
  }

  const previous = w[target];
  w[target] = makeSlot();
  const result: GrantWeaponResult = {
    id,
    slot: target,
    addedAmmo: fillMag && def.ammoId && def.magSize > 0 ? { ammoId: def.ammoId, amount: def.magSize } : undefined,
  };
  if (previous) {
    result.replaced = previous.id;
    result.replacedSlot = target;
  }
  return result;
}

/* ========================================================================== */
/*  Ammo, items, materials & pickups                                          */
/* ========================================================================== */

/**
 * Add reserve ammo capped at `AMMO[ammoId].reserveMax`. Returns the amount actually added.
 */
export function addAmmo(run: RunSave, ammoId: AmmoId, amount: number): number {
  const def = AMMO[ammoId];
  if (!def) return 0;
  const n = toInt(amount);
  if (n <= 0) return 0;
  if (!run.reserve) run.reserve = emptyReserve();
  const current = clampInt(run.reserve[ammoId] ?? 0, 0, def.reserveMax);
  const next = current >= def.reserveMax ? current : Math.min(def.reserveMax, current + n);
  run.reserve[ammoId] = next;
  return next - current;
}

/**
 * Add emergency syringes capped at `run.syringeCap` (hardcore cap 0 → returns 0).
 * Returns the amount actually added.
 */
export function addSyringe(run: RunSave, amount: number): number {
  const n = toInt(amount);
  if (n <= 0) return 0;
  const cap = Math.max(0, toInt(run.syringeCap ?? 0));
  const current = Math.max(0, toInt(run.syringes ?? 0));
  const next = current >= cap ? current : Math.min(cap, current + n);
  run.syringes = next;
  return next - current;
}

/**
 * Add a consumable/part item capped at its limit (medkit 3, battery 4, decoy 3, trap 3, parts 9).
 * `'emergency_syringe'` / `'syringe'` are routed to `run.syringes` (cap `run.syringeCap`).
 * Returns the amount actually added.
 */
export function addItem(run: RunSave, item: ItemId, amount: number): number {
  if (item === 'emergency_syringe' || item === 'syringe') return addSyringe(run, amount);
  const n = toInt(amount);
  if (n <= 0) return 0;
  if (!(item in CONSUMABLES)) return 0;
  const cap = consumableCap(item);
  if (!run.inventory) run.inventory = emptyInventory();
  const current = clampInt(run.inventory[item] ?? 0, 0, cap);
  const next = current >= cap ? current : Math.min(cap, current + n);
  run.inventory[item] = next;
  return next - current;
}

/** Add materials (uncapped in normal play). Returns the amount added. */
export function addMaterial(run: RunSave, material: MaterialId, amount: number): number {
  if (!(material in MATERIALS)) return 0;
  const n = toInt(amount);
  if (n <= 0) return 0;
  if (!run.materials) run.materials = emptyMaterials();
  const current = clampInt(run.materials[material] ?? 0, 0, MATERIAL_HARD_CAP);
  const next = Math.min(MATERIAL_HARD_CAP, current + n);
  run.materials[material] = next;
  return next - current;
}

export type ResourceKind = 'ammo' | 'item' | 'material' | 'syringe' | 'blueprint' | 'log';

/**
 * Generic resource helper for caches/pickups/rewards/debug grants.
 * Returns the number of units actually added (0/1 for blueprints & logs; deduplicated).
 */
export function addResource(run: RunSave, kind: 'ammo', id: AmmoId, amount: number): number;
export function addResource(run: RunSave, kind: 'item', id: ItemId, amount: number): number;
export function addResource(run: RunSave, kind: 'material', id: MaterialId, amount: number): number;
export function addResource(run: RunSave, kind: 'syringe', id?: string, amount?: number): number;
export function addResource(run: RunSave, kind: 'blueprint' | 'log', id: string, amount?: number): number;
export function addResource(
  run: RunSave,
  kind: ResourceKind,
  id = '',
  amount = 1,
): number {
  switch (kind) {
    case 'ammo':
      return addAmmo(run, id as AmmoId, amount);
    case 'item':
      return addItem(run, id as ItemId, amount);
    case 'material':
      return addMaterial(run, id as MaterialId, amount);
    case 'syringe':
      return addSyringe(run, amount);
    case 'blueprint': {
      if (!id) return 0;
      if (!run.blueprints) run.blueprints = [];
      if (run.blueprints.includes(id)) return 0;
      run.blueprints.push(id);
      return 1;
    }
    case 'log': {
      if (!id) return 0;
      if (!run.logs) run.logs = [];
      if (run.logs.includes(id)) return 0;
      run.logs.push(id);
      return 1;
    }
    default:
      return 0;
  }
}

/**
 * Structural cache/pickup shape (compatible with world `V2Cache`; no world import needed).
 * Any provided field is applied regardless of `kind`; `kind` is informational.
 */
export interface PickupSpec {
  id?: string;
  kind?: 'weapon' | 'ammo' | 'supplies' | 'material' | string;
  weapon?: WeaponId;
  ammo?: AmmoId;
  /** Defaults to one magazine of the weapon using this ammo. */
  ammoAmount?: number;
  material?: MaterialId;
  /** Defaults to 2. */
  materialAmount?: number;
  items?: Partial<Record<ConsumableId | 'emergency_syringe', number>>;
  logs?: string[];
  blueprints?: string[];
  label?: string;
}

export interface PickupSummary {
  cacheId?: string;
  kind?: string;
  weapon?: GrantWeaponResult;
  /** Actual ammo added (after reserve caps). */
  ammo: Partial<Record<AmmoId, number>>;
  /** Actual consumables added (after caps). */
  items: Partial<Record<ConsumableId, number>>;
  /** Actual emergency syringes added (from `items.emergency_syringe`). */
  syringes: number;
  /** Actual materials added. */
  materials: Partial<Record<MaterialId, number>>;
  blueprints: string[];
  logs: string[];
  /** True when at least one thing was actually gained (weapon placed/replaced/topped up or any resource added). */
  added: boolean;
  /** Resource ids whose requested amount was (partly) lost to caps/ownership. */
  capped: string[];
}

const DEFAULT_PICKUP_MATERIAL = 2;

function defaultAmmoPickup(ammoId: AmmoId): number {
  for (const def of Object.values(WEAPONS)) {
    if (def.ammoId === ammoId && def.magSize > 0) return def.magSize;
  }
  return 6;
}

/**
 * Apply a world cache/pickup to the run: weapon, ammo, materials, consumables (incl. emergency
 * syringes), logs and blueprints. Ammo/items are clamped by caps; weapons go through `grantWeapon`
 * (full magazine for new ranged weapons, active slot unchanged; use `summary.weapon.slot` to
 * auto-equip if desired).
 *
 * This function does NOT track opened caches — the engine must call it once per cache
 * (e.g. when the cache is consumed / flagged as opened).
 */
export function applyPickup(run: RunSave, cache: PickupSpec | null | undefined): PickupSummary {
  const summary: PickupSummary = {
    ammo: {}, items: {}, syringes: 0, materials: {}, blueprints: [], logs: [],
    added: false, capped: [],
  };
  if (!cache) return summary;
  summary.cacheId = cache.id;
  summary.kind = cache.kind;
  let addedAny = false;

  if (cache.weapon) {
    const res = grantWeapon(run, cache.weapon);
    if (res) {
      summary.weapon = res;
      if (!res.alreadyOwned || res.replaced !== undefined || (res.addedAmmo?.amount ?? 0) > 0) addedAny = true;
    }
  }

  if (cache.ammo) {
    const requested = Math.max(0, toInt(cache.ammoAmount ?? defaultAmmoPickup(cache.ammo)));
    const added = addAmmo(run, cache.ammo, requested);
    if (added > 0) {
      summary.ammo[cache.ammo] = (summary.ammo[cache.ammo] ?? 0) + added;
      addedAny = true;
    }
    if (added < requested) summary.capped.push(cache.ammo);
  }

  if (cache.material) {
    const requested = Math.max(0, toInt(cache.materialAmount ?? DEFAULT_PICKUP_MATERIAL));
    const added = addMaterial(run, cache.material, requested);
    if (added > 0) {
      summary.materials[cache.material] = (summary.materials[cache.material] ?? 0) + added;
      addedAny = true;
    }
  }

  if (cache.items) {
    for (const [rawId, rawAmount] of Object.entries(cache.items)) {
      const requested = Math.max(0, toInt(rawAmount));
      if (requested <= 0) continue;
      if (rawId === 'emergency_syringe' || rawId === 'syringe') {
        const added = addSyringe(run, requested);
        if (added > 0) {
          summary.syringes += added;
          addedAny = true;
        }
        if (added < requested) summary.capped.push('syringe');
        continue;
      }
      const item = rawId as ConsumableId;
      if (!(item in CONSUMABLES)) continue;
      const added = addItem(run, item, requested);
      if (added > 0) {
        summary.items[item] = (summary.items[item] ?? 0) + added;
        addedAny = true;
      }
      if (added < requested) summary.capped.push(item);
    }
  }

  for (const id of cache.blueprints ?? []) {
    if (addResource(run, 'blueprint', id, 1) > 0) {
      summary.blueprints.push(id);
      addedAny = true;
    }
  }
  for (const id of cache.logs ?? []) {
    if (addResource(run, 'log', id, 1) > 0) {
      summary.logs.push(id);
      addedAny = true;
    }
  }

  summary.added = addedAny;
  return summary;
}

/* ========================================================================== */
/*  Crafting                                                                  */
/* ========================================================================== */

/** Look up a recipe by id. */
export function getRecipe(recipeId: string): RecipeDef | undefined {
  return RECIPES.find((r) => r.id === recipeId);
}

function outputIsSyringe(item: RecipeDef['output']['item']): item is 'syringe' | 'emergency_syringe' {
  return item === 'syringe' || (item as string) === 'emergency_syringe';
}

/**
 * Discount a material cost by `rate` (0.15 for workbench L3): each positive material amount
 * becomes `max(1, floor(amount * (1 - rate)))` so integer costs stay affordable and discounts
 * are visible even on small costs. Parts are never discounted (handled separately by upgrades).
 */
export function discountMaterialCost(
  cost: Partial<Record<MaterialId, number>>,
  rate: number,
): Partial<Record<MaterialId, number>> {
  const out: Partial<Record<MaterialId, number>> = {};
  if (!(rate > 0)) {
    for (const id of MATERIAL_IDS) {
      const n = toInt(cost[id] ?? 0);
      if (n > 0) out[id] = n;
    }
    return out;
  }
  for (const id of MATERIAL_IDS) {
    const n = toInt(cost[id] ?? 0);
    if (n > 0) out[id] = Math.max(1, Math.floor(n * (1 - rate) + 1e-9));
  }
  return out;
}

/**
 * Whether a recipe is unlocked: workbench level ≥ recipe requirement OR blueprint owned.
 * Blueprint ids may be the recipe id or its `blueprintId` (both are checked).
 */
export function recipeUnlocked(run: RunSave, recipe: RecipeDef, wbLevel: number): boolean {
  if (wbLevel >= recipe.workbenchLevel) return true;
  const bp = recipe.blueprintId ?? recipe.id;
  return run.blueprints.some((b) => b === recipe.id || b === bp);
}

/** Material cost of crafting a recipe at a safehouse, after the workbench L3 discount. Null for unknown recipe. */
export function craftCost(
  run: RunSave,
  recipeId: string,
  safehouseId: string,
): Partial<Record<MaterialId, number>> | null {
  const recipe = getRecipe(recipeId);
  if (!recipe) return null;
  const rate = workbenchDiscount(run, safehouseId);
  return discountMaterialCost(recipe.cost ?? {}, rate);
}

export interface CraftOutputState {
  item: CraftableId | 'syringe';
  current: number;
  cap: number;
  full: boolean;
}

/** Current count/cap for a recipe's output (syringe cap comes from run.syringeCap). */
export function craftOutputState(run: RunSave, recipeId: string): CraftOutputState | null {
  const recipe = getRecipe(recipeId);
  if (!recipe) return null;
  const item = recipe.output.item;
  if (outputIsSyringe(item)) {
    const current = Math.max(0, toInt(run.syringes));
    const cap = Math.max(0, toInt(run.syringeCap));
    return { item: 'syringe', current, cap, full: current >= cap };
  }
  const current = Math.max(0, toInt(run.inventory?.[item] ?? 0));
  const cap = consumableCap(item);
  return { item, current, cap, full: current >= cap };
}

export type CraftFailCode = 'unknown-recipe' | 'workbench' | 'locked' | 'materials' | 'cap';

export interface CraftCheck {
  ok: boolean;
  /** Human-readable Chinese reason (safe to show directly in UI). */
  reason?: string;
  code?: CraftFailCode;
  recipeId: string;
  /** Discounted material cost. */
  cost: Partial<Record<MaterialId, number>>;
  output: { item: CraftableId | 'syringe'; count: number } | null;
  current?: number;
  cap?: number;
  missingMaterials?: Array<{ id: MaterialId; need: number; have: number }>;
}

/**
 * Check whether a recipe can be crafted at a safehouse.
 * Order of checks: unknown recipe → workbench L1+ at this safehouse → recipe level/blueprint
 * → materials (discounted) → output cap (medkit 3, battery 4, decoy 3, trap 3, parts 9,
 * syringe: `run.syringes < run.syringeCap`; hardcore cap is 0 so syringes cannot be crafted).
 */
export function canCraft(run: RunSave, recipeId: string, safehouseId: string): CraftCheck {
  const recipe = getRecipe(recipeId);
  if (!recipe) {
    return { ok: false, reason: '未知配方', code: 'unknown-recipe', recipeId, cost: {}, output: null };
  }
  const wb = workbenchLevel(run, safehouseId);
  const cost = craftCost(run, recipeId, safehouseId) ?? {};
  const output = { item: recipe.output.item, count: Math.max(1, toInt(recipe.output.count, 1)) };
  const fail = (reason: string, code: CraftFailCode, extra: Partial<CraftCheck> = {}): CraftCheck => ({
    ok: false, reason, code, recipeId, cost, output, ...extra,
  });

  if (wb < 1) return fail('需要工作台 L1', 'workbench');
  if (!recipeUnlocked(run, recipe, wb)) {
    return fail(`需要工作台 L${recipe.workbenchLevel} 或对应蓝图`, 'locked');
  }

  const missingMaterials: Array<{ id: MaterialId; need: number; have: number }> = [];
  for (const id of MATERIAL_IDS) {
    const need = toInt(cost[id] ?? 0);
    if (need <= 0) continue;
    const have = Math.max(0, toInt(run.materials?.[id] ?? 0));
    if (have < need) missingMaterials.push({ id, need, have });
  }
  if (missingMaterials.length > 0) {
    return fail('材料不足', 'materials', { missingMaterials });
  }

  const state = craftOutputState(run, recipeId);
  if (state) {
    const next = state.current + output.count;
    if (next > state.cap) {
      return fail(
        outputIsSyringe(recipe.output.item) ? '应急针已达上限' : '已达携带上限',
        'cap',
        { current: state.current, cap: state.cap },
      );
    }
  }
  return { ok: true, recipeId, cost, output };
}

export interface CraftResult {
  ok: boolean;
  reason?: string;
  code?: CraftFailCode;
  recipeId: string;
  output: { item: CraftableId | 'syringe'; count: number } | null;
  /** Output units actually added (0 on failure). */
  applied: number;
  /** Materials actually spent (after discount and any Malcolm save). */
  spent: Partial<Record<MaterialId, number>>;
  /** Material saved by Malcolm's passive (only when `opts.rng` was supplied). */
  savedMaterial?: MaterialId;
  discountApplied: boolean;
}

export interface CraftOptions {
  /**
   * RNG source (`[0,1)`). Supplying it enables Malcolm's passive: 15% chance to save 1 material
   * (`run.character === 'malcolm'`, unless `passive: false`). Omit for deterministic crafting.
   */
  rng?: () => number;
  /** Set false to disable the character crafting passive even when `rng` is provided. */
  passive?: boolean;
}

/**
 * Craft a recipe at a safehouse: validates via `canCraft`, deducts the (discounted) materials,
 * then adds the output or increments `run.syringes`. Returns a summary; on failure nothing mutates.
 */
export function craft(
  run: RunSave,
  recipeId: string,
  safehouseId: string,
  opts: CraftOptions = {},
): CraftResult {
  const recipe = getRecipe(recipeId);
  const check = canCraft(run, recipeId, safehouseId);
  const discountApplied = workbenchDiscount(run, safehouseId) > 0 && Object.keys(check.cost).length > 0;
  if (!check.ok || !recipe || !check.output) {
    return {
      ok: false,
      reason: check.reason,
      code: check.code,
      recipeId,
      output: null,
      applied: 0,
      spent: {},
      discountApplied: false,
    };
  }

  // Cost to spend (discounted); Malcolm may save 1 material.
  const spend: Partial<Record<MaterialId, number>> = { ...check.cost };
  let savedMaterial: MaterialId | undefined;
  if (opts.rng && opts.passive !== false && run.character === 'malcolm') {
    const roll = finiteNumber(opts.rng(), 1);
    if (roll < MALCOLM_SAVE_CHANCE) {
      // Prefer saving from a material with quantity >= 2; otherwise take 1 from the first available.
      const order = MATERIAL_IDS.filter((id) => (spend[id] ?? 0) > 0);
      const pick = order.find((id) => (spend[id] ?? 0) >= 2) ?? order[0];
      if (pick) {
        spend[pick] = (spend[pick] ?? 1) - 1;
        if ((spend[pick] ?? 0) <= 0) delete spend[pick];
        savedMaterial = pick;
      }
    }
  }

  const spent: Partial<Record<MaterialId, number>> = {};
  if (!run.materials) run.materials = emptyMaterials();
  for (const id of MATERIAL_IDS) {
    const n = toInt(spend[id] ?? 0);
    if (n <= 0) continue;
    run.materials[id] = Math.max(0, toInt(run.materials[id] ?? 0) - n);
    spent[id] = n;
  }

  const item = recipe.output.item;
  const count = check.output.count;
  let applied: number;
  if (outputIsSyringe(item)) applied = addSyringe(run, count);
  else applied = addItem(run, item, count);

  return {
    ok: true,
    recipeId,
    output: { item, count },
    applied,
    spent,
    savedMaterial,
    discountApplied,
  };
}

/* ========================================================================== */
/*  Safehouse upgrades                                                        */
/* ========================================================================== */

/** Raw (undiscounted) materials + parts for the next level of an upgrade at a safehouse. */
function rawUpgradeCost(run: RunSave, safehouseId: string, upgradeId: UpgradeId): Cost {
  const def: UpgradeDef | undefined = UPGRADES[upgradeId];
  const cost = emptyCost();
  if (!def) return cost;
  const level = baseUpgradeLevel(run, safehouseId, upgradeId);
  const max = UPGRADE_MAX_LEVEL[upgradeId] ?? 0;
  if (level >= max) return cost;
  const levelDef = def.levels[level];
  if (!levelDef?.cost) return cost;
  for (const id of MATERIAL_IDS) {
    const n = toInt(levelDef.cost[id] ?? 0);
    if (n > 0) cost.materials[id] = n;
  }
  for (const id of UPGRADE_PART_IDS) {
    const n = toInt(levelDef.cost[id] ?? 0);
    if (n > 0) cost.parts[id] = n;
  }
  return cost;
}

/**
 * Cost of the next upgrade level at a safehouse: materials + crafted parts.
 * Workbench L3 at the same safehouse applies the 15% discount to materials only (parts unchanged).
 * Returns empty cost when maxed/unknown.
 */
export function upgradeCost(run: RunSave, safehouseId: string, upgradeId: UpgradeId): Cost {
  const raw = rawUpgradeCost(run, safehouseId, upgradeId);
  const rate = workbenchDiscount(run, safehouseId);
  return {
    materials: discountMaterialCost(raw.materials, rate),
    parts: { ...raw.parts },
  };
}

export type UpgradeFailCode = 'unknown' | 'max' | 'cost';

export interface UpgradeCheck {
  ok: boolean;
  /** Human-readable Chinese reason (safe to show directly in UI). */
  reason?: string;
  code?: UpgradeFailCode;
  upgradeId: UpgradeId;
  /** Cost of the next level (empty when maxed/unknown). */
  cost: Cost;
  currentLevel: number;
  /** Level that would result from upgrading (current + 1 when affordable/possible; = current when maxed/unknown). */
  nextLevel: number;
  maxLevel: number;
  missingMaterials?: Array<{ id: MaterialId; need: number; have: number }>;
  missingParts?: Array<{ id: UpgradePartId; need: number; have: number }>;
}

/**
 * Check whether the next level of `upgradeId` can be bought at `safehouseId`.
 * Parts are consumed from `run.inventory.part_barricade` / `run.inventory.part_light`.
 */
export function canUpgrade(run: RunSave, safehouseId: string, upgradeId: UpgradeId): UpgradeCheck {
  const def = UPGRADES[upgradeId];
  if (!def) {
    return {
      ok: false, reason: '未知升级', code: 'unknown', upgradeId, cost: emptyCost(),
      currentLevel: 0, nextLevel: 0, maxLevel: 0,
    };
  }
  const current = baseUpgradeLevel(run, safehouseId, upgradeId);
  const max = UPGRADE_MAX_LEVEL[upgradeId] ?? 0;
  if (current >= max) {
    return {
      ok: false, reason: '已达最高等级', code: 'max', upgradeId, cost: emptyCost(),
      currentLevel: current, nextLevel: current, maxLevel: max,
    };
  }
  const cost = upgradeCost(run, safehouseId, upgradeId);
  const missingMaterials: Array<{ id: MaterialId; need: number; have: number }> = [];
  for (const id of MATERIAL_IDS) {
    const need = toInt(cost.materials[id] ?? 0);
    if (need <= 0) continue;
    const have = Math.max(0, toInt(run.materials?.[id] ?? 0));
    if (have < need) missingMaterials.push({ id, need, have });
  }
  const missingParts: Array<{ id: UpgradePartId; need: number; have: number }> = [];
  for (const id of UPGRADE_PART_IDS) {
    const need = toInt(cost.parts[id] ?? 0);
    if (need <= 0) continue;
    const have = Math.max(0, toInt(run.inventory?.[id] ?? 0));
    if (have < need) missingParts.push({ id, need, have });
  }
  if (missingMaterials.length > 0 || missingParts.length > 0) {
    const reason = missingMaterials.length > 0 && missingParts.length > 0
      ? '材料与部件不足'
      : missingMaterials.length > 0 ? '材料不足' : '部件不足';
    return {
      ok: false, reason, code: 'cost', upgradeId, cost,
      currentLevel: current, nextLevel: current + 1, maxLevel: max,
      missingMaterials, missingParts,
    };
  }
  return {
    ok: true, upgradeId, cost, currentLevel: current, nextLevel: current + 1, maxLevel: max,
  };
}

export interface UpgradeResult {
  ok: boolean;
  reason?: string;
  code?: UpgradeFailCode;
  upgradeId: UpgradeId;
  /** Resulting level (unchanged on failure). */
  level: number;
  previousLevel: number;
  cost: Cost;
  discountApplied: boolean;
  derived: DerivedState;
}

/**
 * Buy the next level of an upgrade at a safehouse: deducts materials + parts from inventory,
 * increments the base upgrade level, then calls `syncDerived` (e.g. medical L2 immediately
 * raises `run.syringeCap` to 3 in survival). Does NOT auto-refill syringes — use
 * `refillSyringes` / resupply for that.
 */
export function applyUpgrade(run: RunSave, safehouseId: string, upgradeId: UpgradeId): UpgradeResult {
  const check = canUpgrade(run, safehouseId, upgradeId);
  const before: DerivedState = { syringeCap: run.syringeCap, syringes: run.syringes };
  if (!check.ok) {
    return {
      ok: false,
      reason: check.reason,
      code: check.code,
      upgradeId,
      level: check.currentLevel,
      previousLevel: check.currentLevel,
      cost: check.cost,
      discountApplied: false,
      derived: before,
    };
  }
  const base = ensureBase(run, safehouseId);
  const discountApplied = workbenchDiscount(run, safehouseId) > 0 && Object.keys(check.cost.materials).length > 0;

  for (const id of MATERIAL_IDS) {
    const n = toInt(check.cost.materials[id] ?? 0);
    if (n <= 0) continue;
    run.materials[id] = Math.max(0, toInt(run.materials?.[id] ?? 0) - n);
  }
  for (const id of UPGRADE_PART_IDS) {
    const n = toInt(check.cost.parts[id] ?? 0);
    if (n <= 0) continue;
    run.inventory[id] = Math.max(0, toInt(run.inventory?.[id] ?? 0) - n);
  }

  base.upgrades[upgradeId] = check.nextLevel;
  const derived = syncDerived(run);
  return {
    ok: true,
    upgradeId,
    level: check.nextLevel,
    previousLevel: check.currentLevel,
    cost: check.cost,
    discountApplied,
    derived,
  };
}

/** Current-level effect text for UI (`UPGRADES[id].levels[level-1].effect`); undefined at level 0/unknown. */
export function upgradeEffect(run: RunSave, safehouseId: string, upgradeId: UpgradeId): string | undefined {
  const def = UPGRADES[upgradeId];
  if (!def) return undefined;
  const level = baseUpgradeLevel(run, safehouseId, upgradeId);
  if (level <= 0) return undefined;
  return def.levels[level - 1]?.effect;
}

/** Next-level effect text for UI (`BaseUpgradeRow.next.effect`); undefined when maxed/unknown. */
export function upgradeNextEffect(run: RunSave, safehouseId: string, upgradeId: UpgradeId): string | undefined {
  const def = UPGRADES[upgradeId];
  if (!def) return undefined;
  const level = baseUpgradeLevel(run, safehouseId, upgradeId);
  const max = UPGRADE_MAX_LEVEL[upgradeId] ?? 0;
  if (level >= max) return undefined;
  return def.levels[level]?.effect;
}

/* ========================================================================== */
/*  Base effect getters                                                       */
/* ========================================================================== */

/** Barricade L2 dino slow fraction near this safehouse (0 or 0.35). */
export function dinoSlowNearSafehouse(run: RunSave, safehouseId: string): number {
  return baseUpgradeLevel(run, safehouseId, 'barricade') >= 2 ? DINO_SLOW_FACTOR : 0;
}

/** Radius of the barricade L2 slow field (0 when not unlocked). */
export function dinoSlowRadius(run: RunSave, safehouseId: string): number {
  return dinoSlowNearSafehouse(run, safehouseId) > 0 ? DINO_SLOW_RADIUS : 0;
}

/** Safehouse illumination radius (world units): 0 / 520 / 676 / 811.2 for lights L0–L3. */
export function safehouseLightRadius(run: RunSave, safehouseId: string): number {
  const level = baseUpgradeLevel(run, safehouseId, 'lights');
  if (level <= 0) return 0;
  let r = SAFEHOUSE_LIGHT_BASE_RADIUS;
  if (level >= 2) r *= LIGHTS_L2_RANGE_MUL;
  if (level >= 3) r *= LIGHTS_L3_RANGE_MUL;
  return Math.round(r * 100) / 100;
}

/** Lights L3 night-vision radius multiplier (1.15) when any current-chapter base has lights L3; else 1. */
export function nightVisionRadiusMul(run: RunSave): number {
  return currentChapterUpgradeLevel(run, 'lights') >= 3 ? NIGHT_VISION_MUL_L3 : 1;
}

/** Lights L2 marks nearby nests on the map when any current-chapter base has lights L2+. */
export function lightsNestMarkers(run: RunSave): boolean {
  return currentChapterUpgradeLevel(run, 'lights') >= 2;
}

/** Radio intel level (0–3) across the current chapter's safehouses. */
export function radioIntelLevel(run: RunSave): number {
  return currentChapterUpgradeLevel(run, 'radio');
}

/** Radio L3: compass shows nearby T-Rex bearing/distance. */
export function trexCompassEnabled(run: RunSave): boolean {
  return radioIntelLevel(run) >= 3;
}

/** Bed L2 at this safehouse allows waiting to dusk/dawn. */
export function bedCanWait(run: RunSave, safehouseId: string): boolean {
  return baseUpgradeLevel(run, safehouseId, 'bed') >= 2;
}

/** Extra ammo packs from barricade L3 at this safehouse (0 or 1). */
export function barricadeResupplyBonus(run: RunSave, safehouseId: string): number {
  return baseUpgradeLevel(run, safehouseId, 'barricade') >= 3 ? 1 : 0;
}

/** Medical L1 resupply medkits at this safehouse (0 or 1). */
export function medicalResupplyMedkits(run: RunSave, safehouseId: string): number {
  return baseUpgradeLevel(run, safehouseId, 'medical') >= 1 ? 1 : 0;
}

export interface StorageResupplyBonus {
  /** Extra ammo packs from storage (0 at L0, 1 at L1, 2 at L2). */
  ammoPacks: number;
  /** Extra medkits from storage L2 ("治疗更充足"). */
  medkits: number;
  /** Extra materials from storage L2 (+2 total: metal 1, cloth 1). */
  materials: Partial<Record<MaterialId, number>>;
  level: number;
}

/**
 * Storage resupply bonuses at this safehouse:
 * - L0: none.
 * - L1: +1 ammo pack.
 * - L2: +2 ammo packs total, +2 materials (metal 1 + cloth 1), +1 medkit.
 */
export function storageResupply(run: RunSave, safehouseId: string): StorageResupplyBonus {
  const level = baseUpgradeLevel(run, safehouseId, 'storage');
  if (level <= 0) return { ammoPacks: 0, medkits: 0, materials: {}, level: 0 };
  if (level === 1) return { ammoPacks: 1, medkits: 0, materials: {}, level: 1 };
  return {
    ammoPacks: 2,
    medkits: 1,
    materials: { ...STORAGE_L2_MATERIALS },
    level,
  };
}

/** Barricade L1+: a camp attack no longer costs the safehouse's resupply allowance. */
export function campAttackResupplyProtected(run: RunSave, safehouseId: string): boolean {
  return baseUpgradeLevel(run, safehouseId, 'barricade') >= 1;
}

/** HP restored by resting at this safehouse (0 when bed L1 is missing). */
export function bedRestHp(run: RunSave, safehouseId: string): number {
  if (baseUpgradeLevel(run, safehouseId, 'bed') < 1) return 0;
  return BED_REST_HP + (baseUpgradeLevel(run, safehouseId, 'medical') >= 1 ? MEDICAL_REST_BONUS_HP : 0);
}

export interface RestEffect {
  canRest: boolean;
  /** Actual HP that would be restored (clamped to max HP). */
  hpGain: number;
  /** Actual stamina that would be restored (rest refills stamina to full). */
  staminaGain: number;
  /** Resting auto-saves (bed L1). */
  autoSave: boolean;
  /** Max HP restored by a rest at this safehouse before clamping (0 when !canRest). */
  hpAmount: number;
  reason?: string;
  code?: 'no-bed';
}

/**
 * Rest at a safehouse: requires bed L1. Restores 30 HP + 15 with medical L1 (at this safehouse),
 * refills stamina to full, and auto-saves (`autoSave: true`). Returns actual clamped gains.
 */
export function restEffect(run: RunSave, safehouseId: string): RestEffect {
  if (baseUpgradeLevel(run, safehouseId, 'bed') < 1) {
    return {
      canRest: false, hpGain: 0, staminaGain: 0, autoSave: false, hpAmount: 0,
      reason: '需要床铺 L1', code: 'no-bed',
    };
  }
  const hpAmount = bedRestHp(run, safehouseId);
  const hpGain = Math.max(0, Math.min(hpAmount, PLAYER_MAX_HP - finiteNumber(run.player?.hp, PLAYER_MAX_HP)));
  const staminaGain = Math.max(0, STAMINA_MAX - finiteNumber(run.player?.stamina, STAMINA_MAX));
  return { canRest: true, hpGain, staminaGain, autoSave: true, hpAmount };
}

/** Apply resting (bed L1 required): adds HP/stamina gains from `restEffect`. Returns `{ok, ...}`. */
export function applyRest(
  run: RunSave,
  safehouseId: string,
): { ok: boolean; reason?: string; code?: string; hpGain: number; staminaGain: number; hp: number; stamina: number; autoSave: boolean } {
  const eff = restEffect(run, safehouseId);
  if (!eff.canRest) {
    return {
      ok: false, reason: eff.reason, code: eff.code, hpGain: 0, staminaGain: 0,
      hp: finiteNumber(run.player?.hp, 0), stamina: finiteNumber(run.player?.stamina, 0), autoSave: false,
    };
  }
  run.player.hp = Math.min(PLAYER_MAX_HP, finiteNumber(run.player.hp, 0) + eff.hpGain);
  run.player.stamina = Math.min(STAMINA_MAX, finiteNumber(run.player.stamina, 0) + eff.staminaGain);
  return {
    ok: true, hpGain: eff.hpGain, staminaGain: eff.staminaGain,
    hp: run.player.hp, stamina: run.player.stamina, autoSave: eff.autoSave,
  };
}

export interface BaseEffects {
  safehouseId: string;
  levels: Record<UpgradeId, number>;
  workbenchLevel: number;
  workbenchDiscount: number;
  canSave: boolean;
  canRest: boolean;
  /** Max HP restored by bed rest here (includes medical L1 +15). */
  restHp: number;
  /** Max stamina restored by rest here (full refill). */
  restStamina: number;
  bedCanWait: boolean;
  safehouseLightRadius: number;
  lightsNestMarkers: boolean;
  nightVisionRadiusMul: number;
  dinoSlow: number;
  dinoSlowRadius: number;
  radioIntelLevel: number;
  trexCompass: boolean;
  medicalSyringeCap: number;
  medicalReviveBonusHp: number;
  resupplyAmmoPacks: number;
  resupplyMedkits: number;
  resupplyMaterials: Partial<Record<MaterialId, number>>;
  campAttackResupplyProtected: boolean;
  campAttackRepulseBonus: number;
}

/** Aggregate all base effect values for one safehouse (convenience for engine/UI). */
export function baseEffects(run: RunSave, safehouseId: string): BaseEffects {
  const levels = {} as Record<UpgradeId, number>;
  for (const id of UPGRADE_IDS) levels[id] = baseUpgradeLevel(run, safehouseId, id);
  const storage = storageResupply(run, safehouseId);
  const rest = restEffect(run, safehouseId);
  const resupplyMaterials: Partial<Record<MaterialId, number>> = { ...RESUPPLY_BASE_MATERIALS };
  for (const id of MATERIAL_IDS) {
    const extra = toInt(storage.materials[id] ?? 0);
    if (extra > 0) resupplyMaterials[id] = (resupplyMaterials[id] ?? 0) + extra;
  }
  return {
    safehouseId,
    levels,
    workbenchLevel: levels.workbench,
    workbenchDiscount: levels.workbench >= 3 ? WORKBENCH_DISCOUNT : 0,
    canSave: true,
    canRest: rest.canRest,
    restHp: rest.canRest ? rest.hpAmount : 0,
    restStamina: rest.canRest ? STAMINA_MAX : 0,
    bedCanWait: levels.bed >= 2,
    safehouseLightRadius: safehouseLightRadius(run, safehouseId),
    lightsNestMarkers: lightsNestMarkers(run),
    nightVisionRadiusMul: nightVisionRadiusMul(run),
    dinoSlow: dinoSlowNearSafehouse(run, safehouseId),
    dinoSlowRadius: dinoSlowRadius(run, safehouseId),
    radioIntelLevel: radioIntelLevel(run),
    trexCompass: trexCompassEnabled(run),
    medicalSyringeCap: medicalSyringeCap(run),
    medicalReviveBonusHp: medicalReviveBonus(run),
    resupplyAmmoPacks: RESUPPLY_BASE_AMMO_PACKS + storage.ammoPacks + barricadeResupplyBonus(run, safehouseId),
    resupplyMedkits: medicalResupplyMedkits(run, safehouseId) + storage.medkits,
    resupplyMaterials,
    campAttackResupplyProtected: levels.barricade >= 1,
    campAttackRepulseBonus: levels.barricade >= 3 ? 1 : 0,
  };
}

export interface GlobalBaseBonuses {
  syringeCap: number;
  syringes: number;
  medicalReviveBonusHp: number;
  nightVisionRadiusMul: number;
  radioIntelLevel: number;
  lightsNestMarkers: boolean;
  trexCompass: boolean;
  /** Strongest barricade L2 slow among the current chapter's safehouses (0 or 0.35). */
  dinoSlow: number;
  campAttackResupplyProtected: boolean;
  campAttackRepulseBonus: boolean;
}

/**
 * Recompute/sync all run-level derived bonuses from the current chapter's bases
 * (calls `syncDerived`) and return a snapshot the engine can consult each frame/tick.
 */
export function applyBaseBonuses(run: RunSave): GlobalBaseBonuses {
  const derived = syncDerived(run);
  let dinoSlow = 0;
  let protectedResupply = false;
  let repulse = false;
  for (const id of currentChapterSafehouseIds(run)) {
    dinoSlow = Math.max(dinoSlow, dinoSlowNearSafehouse(run, id));
    if (campAttackResupplyProtected(run, id)) protectedResupply = true;
    if (barricadeResupplyBonus(run, id) > 0) repulse = true;
  }
  return {
    syringeCap: derived.syringeCap,
    syringes: derived.syringes,
    medicalReviveBonusHp: medicalReviveBonus(run),
    nightVisionRadiusMul: nightVisionRadiusMul(run),
    radioIntelLevel: radioIntelLevel(run),
    lightsNestMarkers: lightsNestMarkers(run),
    trexCompass: trexCompassEnabled(run),
    dinoSlow,
    campAttackResupplyProtected: protectedResupply,
    campAttackRepulseBonus: repulse,
  };
}

/* ========================================================================== */
/*  Quest rewards                                                             */
/* ========================================================================== */

export interface RewardSummary {
  weapons: GrantWeaponResult[];
  /** Actual ammo added (after reserve caps). */
  ammo: Partial<Record<AmmoId, number>>;
  /** Actual consumables added (after caps). */
  items: Partial<Record<ConsumableId, number>>;
  /** Actual emergency syringes added (if a reward ever includes `emergency_syringe`). */
  syringes: number;
  materials: Partial<Record<MaterialId, number>>;
  /** Newly granted blueprint ids. */
  blueprints: string[];
  /** Newly granted log ids. */
  logs: string[];
  /** Resource ids whose requested amount was (partly) lost to caps/already-owned. */
  capped: string[];
}

/**
 * Apply a quest's rewards to the run: weapons (granted via `grantWeapon`, full mag), ammo
 * (capped at reserveMax), items (capped; `emergency_syringe` routed to `run.syringes`),
 * materials, blueprints and logs (deduplicated). Returns a summary of what was actually added.
 */
export function applyQuestRewards(run: RunSave, rewards: QuestRewards | null | undefined): RewardSummary {
  const summary: RewardSummary = {
    weapons: [], ammo: {}, items: {}, syringes: 0, materials: {}, blueprints: [], logs: [], capped: [],
  };
  const r = rewards ?? {};

  for (const w of r.weapons ?? []) {
    const res = grantWeapon(run, w);
    if (!res) continue;
    summary.weapons.push(res);
    if (res.alreadyOwned && res.replaced === undefined && (res.addedAmmo?.amount ?? 0) === 0) {
      summary.capped.push(w);
    }
  }

  for (const [rawId, rawAmount] of Object.entries(r.ammo ?? {})) {
    const ammoId = rawId as AmmoId;
    const requested = Math.max(0, toInt(rawAmount));
    if (!AMMO[ammoId] || requested <= 0) continue;
    const added = addAmmo(run, ammoId, requested);
    if (added > 0) summary.ammo[ammoId] = (summary.ammo[ammoId] ?? 0) + added;
    if (added < requested) summary.capped.push(ammoId);
  }

  for (const [rawId, rawAmount] of Object.entries(r.items ?? {})) {
    const requested = Math.max(0, toInt(rawAmount));
    if (requested <= 0) continue;
    if (rawId === 'emergency_syringe' || rawId === 'syringe') {
      const added = addSyringe(run, requested);
      if (added > 0) summary.syringes += added;
      if (added < requested) summary.capped.push('syringe');
      continue;
    }
    const item = rawId as ConsumableId;
    if (!(item in CONSUMABLES)) continue;
    const added = addItem(run, item, requested);
    if (added > 0) summary.items[item] = (summary.items[item] ?? 0) + added;
    if (added < requested) summary.capped.push(item);
  }

  for (const [rawId, rawAmount] of Object.entries(r.materials ?? {})) {
    const material = rawId as MaterialId;
    const requested = Math.max(0, toInt(rawAmount));
    if (!(material in MATERIALS) || requested <= 0) continue;
    const added = addMaterial(run, material, requested);
    if (added > 0) summary.materials[material] = (summary.materials[material] ?? 0) + added;
    if (added < requested) summary.capped.push(material);
  }

  for (const id of r.blueprints ?? []) {
    if (addResource(run, 'blueprint', id, 1) > 0) summary.blueprints.push(id);
  }
  for (const id of r.logs ?? []) {
    if (addResource(run, 'log', id, 1) > 0) summary.logs.push(id);
  }
  return summary;
}

/* ========================================================================== */
/*  Resupply                                                                  */
/* ========================================================================== */

export interface ResupplyOptions {
  /**
   * Override the refresh key. Default = `${run.chapter}:${run.phase}` → once per safehouse per
   * chapter-phase. Pass an engine-managed visit token (e.g. `1:day:v2`) for once-per-visit.
   */
  key?: string;
}

/** Resupply refresh key: `${chapter}:${phase}` by default. */
export function resupplyKey(run: RunSave, opts: ResupplyOptions = {}): string {
  return opts.key ?? `${run.chapter}:${run.phase}`;
}

/**
 * Has this safehouse already been resupplied for the current key?
 * Rule: `base.resupplyDay === key && base.resupplyCount > 0`; applyResupply sets
 * `resupplyDay = key` and `resupplyCount = 1` (count = resupplies taken for that key).
 * Changing chapter/phase (or passing a new `opts.key`) refreshes the allowance.
 */
export function isResupplied(run: RunSave, safehouseId: string, opts: ResupplyOptions = {}): boolean {
  const base = run.bases?.[safehouseId];
  if (!base) return false;
  return base.resupplyDay === resupplyKey(run, opts) && (base.resupplyCount ?? 0) > 0;
}

export interface ResupplyPlan {
  safehouseId: string;
  key: string;
  alreadyResupplied: boolean;
  available: boolean;
  /** Human-readable Chinese reason (when unavailable). */
  reason?: string;
  code?: 'already-resupplied';
  /** Total ammo packs (base 1 + storage + barricade L3); each pack = one magazine per carried primary weapon. */
  ammoPacks: number;
  /** Effective ammo to add (already clamped to reserve caps, zero entries omitted). */
  ammo: Partial<Record<AmmoId, number>>;
  /** Effective consumables to add (medkit / battery, clamped to caps). */
  items: Partial<Record<ConsumableId, number>>;
  /** Effective materials to add. */
  materials: Partial<Record<MaterialId, number>>;
  /** Effective emergency syringes to add (refill to cap; always 0 in hardcore). */
  syringes: number;
}

/** One "ammo pack" = one magazine of each ammo type used by the player's carried primary weapons. */
function ownedAmmoPack(run: RunSave): Partial<Record<AmmoId, number>> {
  const out: Partial<Record<AmmoId, number>> = {};
  for (const slot of ['primary1', 'primary2'] as const) {
    const save = run.weapons?.[slot];
    if (!save) continue;
    const def = WEAPONS[save.id];
    if (!def?.ammoId || def.magSize <= 0) continue;
    out[def.ammoId] = (out[def.ammoId] ?? 0) + def.magSize;
  }
  return out;
}

/**
 * Compute what a resupply at this safehouse would grant right now (does not mutate).
 * Formula:
 * - Ammo packs = 1 + storage(1/2) + barricade L3(1) → 1..4 packs; each pack = one magazine per
 *   carried primary weapon's ammo type, clamped to reserveMax.
 * - Battery: +1 (clamped to 4).
 * - Medkits: medical L1 +1, storage L2 +1 (clamped to 3).
 * - Materials: base metal 1 + wood 1; storage L2 adds metal 1 + cloth 1.
 * - Emergency syringes: refill to cap (0 in hardcore).
 * Once per key; when already resupplied the plan lists `available: false` (amounts still computed).
 */
export function resupplyPlan(run: RunSave, safehouseId: string, opts: ResupplyOptions = {}): ResupplyPlan {
  const key = resupplyKey(run, opts);
  const already = isResupplied(run, safehouseId, opts);
  const storage = storageResupply(run, safehouseId);
  const ammoPacks = RESUPPLY_BASE_AMMO_PACKS + storage.ammoPacks + barricadeResupplyBonus(run, safehouseId);

  // Ammo: packs × one magazine per owned primary ammo type, clamped to reserve.
  const ammo: Partial<Record<AmmoId, number>> = {};
  const pack = ownedAmmoPack(run);
  for (const id of AMMO_IDS) {
    const perPack = toInt(pack[id] ?? 0);
    if (perPack <= 0) continue;
    const requested = perPack * ammoPacks;
    const max = AMMO[id].reserveMax;
    const current = clampInt(run.reserve?.[id] ?? 0, 0, max);
    const add = Math.min(requested, Math.max(0, max - current));
    if (add > 0) ammo[id] = add;
  }

  // Medkits & battery.
  const items: Partial<Record<ConsumableId, number>> = {};
  const medkitsRequested = medicalResupplyMedkits(run, safehouseId) + storage.medkits;
  if (medkitsRequested > 0) {
    const cap = consumableCap('medkit');
    const current = clampInt(run.inventory?.medkit ?? 0, 0, cap);
    const add = Math.min(medkitsRequested, Math.max(0, cap - current));
    if (add > 0) items.medkit = add;
  }
  {
    const cap = consumableCap('battery');
    const current = clampInt(run.inventory?.battery ?? 0, 0, cap);
    const add = Math.min(RESUPPLY_BASE_BATTERY, Math.max(0, cap - current));
    if (add > 0) items.battery = add;
  }

  // Materials: base bundle + storage L2 bonus.
  const materials: Partial<Record<MaterialId, number>> = {};
  for (const id of MATERIAL_IDS) {
    const n = toInt(RESUPPLY_BASE_MATERIALS[id] ?? 0) + toInt(storage.materials[id] ?? 0);
    if (n > 0) materials[id] = n;
  }

  // Emergency syringes: refill to derived cap (hardcore = 0).
  const cap = medicalSyringeCap(run);
  const currentSyringes = clampInt(run.syringes, 0, Math.max(0, cap));
  const syringes = Math.max(0, cap - currentSyringes);

  return {
    safehouseId,
    key,
    alreadyResupplied: already,
    available: !already,
    reason: already ? '已补给' : undefined,
    code: already ? 'already-resupplied' : undefined,
    ammoPacks,
    ammo,
    items,
    materials,
    syringes,
  };
}

export interface ResupplyApplied {
  ammo: Partial<Record<AmmoId, number>>;
  items: Partial<Record<ConsumableId, number>>;
  materials: Partial<Record<MaterialId, number>>;
  syringes: number;
}

export interface ResupplyResult {
  ok: boolean;
  reason?: string;
  code?: 'already-resupplied';
  safehouseId: string;
  key: string;
  plan: ResupplyPlan;
  applied: ResupplyApplied;
  resupplyCount: number;
}

const EMPTY_APPLIED = (): ResupplyApplied => ({ ammo: {}, items: {}, materials: {}, syringes: 0 });

/**
 * Take the resupply at a safehouse: syncs derived state, applies the plan's effective amounts
 * (ammo/medkit/battery/materials + syringe refill), marks `resupplyDay = key`,
 * `resupplyCount = 1`, `visited = true`. Once per key; a second call returns
 * `{ok:false, code:'already-resupplied'}` with no state change.
 */
export function applyResupply(run: RunSave, safehouseId: string, opts: ResupplyOptions = {}): ResupplyResult {
  syncDerived(run);
  const plan = resupplyPlan(run, safehouseId, opts);
  const base = ensureBase(run, safehouseId);
  if (!plan.available) {
    return {
      ok: false,
      reason: plan.reason,
      code: plan.code,
      safehouseId,
      key: plan.key,
      plan,
      applied: EMPTY_APPLIED(),
      resupplyCount: base.resupplyCount ?? 0,
    };
  }
  const applied = EMPTY_APPLIED();
  for (const id of AMMO_IDS) {
    const n = toInt(plan.ammo[id] ?? 0);
    if (n <= 0) continue;
    const added = addAmmo(run, id, n);
    if (added > 0) applied.ammo[id] = added;
  }
  for (const id of CONSUMABLE_IDS) {
    const n = toInt(plan.items[id] ?? 0);
    if (n <= 0) continue;
    const added = addItem(run, id, n);
    if (added > 0) applied.items[id] = added;
  }
  for (const id of MATERIAL_IDS) {
    const n = toInt(plan.materials[id] ?? 0);
    if (n <= 0) continue;
    const added = addMaterial(run, id, n);
    if (added > 0) applied.materials[id] = added;
  }
  if (plan.syringes > 0) {
    const added = addSyringe(run, plan.syringes);
    if (added > 0) applied.syringes = added;
  }

  const sameKey = base.resupplyDay === plan.key;
  base.resupplyDay = plan.key;
  base.resupplyCount = sameKey ? (base.resupplyCount ?? 0) + 1 : 1;
  base.visited = true;

  return {
    ok: true,
    safehouseId,
    key: plan.key,
    plan,
    applied,
    resupplyCount: base.resupplyCount,
  };
}

/* ========================================================================== */
/*  Ending & stats helpers                                                    */
/* ========================================================================== */

/**
 * Ending tier: `'dawn'` iff all three personal nodes (`node:<char>:1..3`) are complete;
 * otherwise `'survivor'`. Personal nodes of other characters do not count.
 */
export function endingTier(run: RunSave): EndingTier {
  return endingNodeProgress(run).done >= 3 ? 'dawn' : 'survivor';
}

/** Node completion progress for the run's character (3 nodes total). */
export function endingNodeProgress(run: RunSave): { done: number; total: number; missing: string[]; tier: EndingTier } {
  const ids = [1, 2, 3].map((ch) => nodeId(run.character, ch as ChapterId));
  const nodes = Array.isArray(run.nodes) ? run.nodes : [];
  const missing = ids.filter((id) => !nodes.includes(id));
  const done = ids.length - missing.length;
  return { done, total: ids.length, missing, tier: done >= 3 ? 'dawn' : 'survivor' };
}

/**
 * Format play time: `MM:SS` under one hour (e.g. `45:07`), `H:MM:SS` at/over one hour
 * (e.g. `1:02:03`). Negative/NaN input → `00:00`.
 */
export function formatPlayTime(timeSec: number): string {
  const total = Number.isFinite(timeSec) && timeSec > 0 ? Math.floor(timeSec) : 0;
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

/** Number of NPCs currently rescued (`run.npcs[*].status === 'rescued'`). */
export function rescueCount(run: RunSave): number {
  if (!run.npcs) return 0;
  let n = 0;
  for (const id of NPC_IDS) {
    if (run.npcs[id]?.status === 'rescued') n += 1;
  }
  return n;
}
