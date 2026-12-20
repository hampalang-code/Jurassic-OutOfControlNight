import { describe, expect, it } from 'vitest';
import {
  AMMO, CHARACTERS, CONSUMABLES, MATERIALS, RECIPES, START_ITEMS, START_MATERIALS, TOOLS, UPGRADES,
  UPGRADE_MAX_LEVEL, WEAPONS,
} from './data';
import {
  AMMO_IDS, CONSUMABLE_IDS, MATERIAL_IDS, NPC_IDS, UPGRADE_IDS,
  type CharacterId, type ConsumableId, type Difficulty, type MaterialId, type RunSave,
  type UpgradeId, type WeaponId, type WeaponSlotKey,
} from './types';
import { SAFEHOUSE_IDS, nodeId } from '../content/ids';
import type { V2Cache } from '../world/types';
import type { QuestRewards } from '../content/types';
import * as E from './economy';

/* ------------------------------------------------------------------------- */
/*  helpers                                                                   */
/* ------------------------------------------------------------------------- */

function newRun(char: CharacterId = 'grant', diff: Difficulty = 'survival', chapter: 1 | 2 | 3 = 1): RunSave {
  return E.createRun(char, diff, { savedAt: 1000, chapter });
}

/** Set base upgrades directly (test setup shortcut). */
function setUpgrades(run: RunSave, safehouseId: string, upgrades: Partial<Record<UpgradeId, number>>): void {
  const base = E.ensureBase(run, safehouseId);
  for (const [id, lvl] of Object.entries(upgrades)) {
    if (lvl !== undefined) base.upgrades[id as UpgradeId] = lvl;
  }
  E.syncDerived(run);
}

function setMaterials(run: RunSave, patch: Partial<Record<MaterialId, number>>): void {
  for (const id of MATERIAL_IDS) {
    if (patch[id] !== undefined) run.materials[id] = patch[id] as number;
  }
}

function setItems(run: RunSave, patch: Partial<Record<ConsumableId, number>>): void {
  for (const id of CONSUMABLE_IDS) {
    if (patch[id] !== undefined) run.inventory[id] = patch[id] as number;
  }
}

const RANGER = 'ch1-ranger';
const SHED = 'ch1-shed';
const LOBBY = 'ch2-lobby';

/* ========================================================================== */
/*  createRun                                                                 */
/* ========================================================================== */

describe('createRun', () => {
  it('creates a complete RunSave skeleton with defaults for every field', () => {
    const run = E.createRun('grant', 'survival', { savedAt: 12345 });
    expect(run.version).toBe(2);
    expect(run.character).toBe('grant');
    expect(run.difficulty).toBe('survival');
    expect(run.chapter).toBe(1);
    expect(run.region).toBe('ch1');
    expect(run.phase).toBe('day');
    expect(run.timeSec).toBe(0);
    expect(run.mainStep).toBe(1);
    expect(run.player).toEqual({
      x: 0, y: 0, facing: 0, hp: 100, stamina: 100, flashlightOn: false, battery: 100,
    });
    expect(run.syringes).toBe(2);
    expect(run.syringeCap).toBe(2);
    expect(run.weapons.primary1).toEqual({ id: 'pistol', mag: 12 });
    expect(run.weapons.primary2).toBeNull();
    expect(run.weapons.tool).toBe('hammer');
    expect(run.weapons.active).toBe('primary1');
    // Every ammo key initialized; start reserve applied.
    for (const id of AMMO_IDS) expect(run.reserve[id]).toBeTypeOf('number');
    expect(run.reserve.ammo_pistol).toBe(36);
    expect(run.reserve.ammo_shotgun).toBe(0);
    // Consumables & materials from data.
    for (const id of CONSUMABLE_IDS) expect(run.inventory[id]).toBe(START_ITEMS[id]);
    for (const id of MATERIAL_IDS) expect(run.materials[id]).toBe(START_MATERIALS[id]);
    expect(run.blueprints).toEqual([]);
    expect(run.nodes).toEqual([]);
    expect(run.archives).toEqual([]);
    expect(run.logs).toEqual([]);
    expect(run.sideQuests).toEqual({});
    expect(run.npcs).toEqual({
      zhou: { status: 'unknown', met: false },
      xiaoman: { status: 'unknown', met: false },
      linlan: { status: 'unknown', met: false },
      ahai: { status: 'unknown', met: false },
    });
    // Bases initialized for all canonical safehouses, level 0.
    expect(Object.keys(run.bases).sort()).toEqual([...SAFEHOUSE_IDS].sort());
    for (const id of SAFEHOUSE_IDS) {
      expect(run.bases[id]).toEqual({ upgrades: {}, resupplyCount: 0, visited: false });
    }
    expect(run.events).toEqual({ done: [], resolved: [] });
    expect(run.explored).toBe('');
    expect(run.discovered).toEqual([]);
    expect(run.kills).toEqual({
      trex: 0, raptor: 0, dilophosaurus: 0, gallimimus: 0, brachiosaurus: 0, triceratops: 0,
    });
    expect(run.totalKills).toBe(0);
    expect(run.trexKilled).toBe(false);
    expect(run.flags).toEqual({});
    expect(run.stats).toEqual({
      shotsFired: 0, shotsHit: 0, damageTaken: 0, deaths: 0, sideQuestsDone: 0, npcsRescued: 0,
    });
    expect(run.savedAt).toBe(12345);
    expect(run.checkpoint).toBe('chapter');
  });

  it.each([
    ['grant', 'pistol', null, 'hammer', { ammo_pistol: 36 }],
    ['sattler', 'pistol', null, 'stun', { ammo_pistol: 36 }],
    ['malcolm', 'flare', 'pistol', 'hammer', { ammo_flare: 3, ammo_pistol: 30 }],
    ['muldoon', 'rifle', 'pistol', 'hammer', { ammo_rifle: 12, ammo_pistol: 24 }],
  ] as const)('start loadout for %s: full mags, reserve, tool, active primary1', (char, p1, p2, tool, reserve) => {
    const run = newRun(char);
    const def = CHARACTERS[char];
    expect(def.start.primary1).toBe(p1);
    expect(run.weapons.primary1).toEqual({ id: p1, mag: WEAPONS[p1].magSize });
    if (p2) expect(run.weapons.primary2).toEqual({ id: p2, mag: WEAPONS[p2].magSize });
    else expect(run.weapons.primary2).toBeNull();
    expect(run.weapons.tool).toBe(tool);
    expect(run.weapons.active).toBe('primary1');
    for (const id of AMMO_IDS) {
      const expected = (reserve as Record<string, number>)[id] ?? 0;
      expect(run.reserve[id], `reserve ${id}`).toBe(expected);
      expect(run.reserve[id]).toBeLessThanOrEqual(AMMO[id].reserveMax);
    }
  });

  it('hardcore starts with zero syringes and cap 0', () => {
    const run = E.createRun('grant', 'hardcore', { savedAt: 1 });
    expect(run.syringes).toBe(0);
    expect(run.syringeCap).toBe(0);
    expect(run.difficulty).toBe('hardcore');
  });

  it('chapter option derives region and default phase (ch2 night, ch3 predawn)', () => {
    const ch2 = E.createRun('grant', 'survival', { chapter: 2, savedAt: 1 });
    expect(ch2.chapter).toBe(2);
    expect(ch2.region).toBe('ch2');
    expect(ch2.phase).toBe('night');
    const ch3 = E.createRun('grant', 'survival', { chapter: 3, savedAt: 1 });
    expect(ch3.chapter).toBe(3);
    expect(ch3.region).toBe('ch3');
    expect(ch3.phase).toBe('predawn');
    // Explicit phase overrides default.
    const explicit = E.createRun('grant', 'survival', { chapter: 3, phase: 'dawn', savedAt: 1 });
    expect(explicit.phase).toBe('dawn');
  });

  it('honours options: safehouseIds, position, facing, mainStep, timeSec, savedAt, checkpoint, syringes', () => {
    const run = E.createRun('muldoon', 'survival', {
      chapter: 2, safehouseIds: ['ch1-ranger', 'ch2-lobby'], x: 1234, y: 567, facing: 1.5,
      mainStep: 2, timeSec: 42, savedAt: 99, checkpoint: 'safehouse', syringes: 1,
    });
    expect(Object.keys(run.bases).sort()).toEqual(['ch1-ranger', 'ch2-lobby']);
    expect(run.player.x).toBe(1234);
    expect(run.player.y).toBe(567);
    expect(run.player.facing).toBe(1.5);
    expect(run.mainStep).toBe(2);
    expect(run.timeSec).toBe(42);
    expect(run.savedAt).toBe(99);
    expect(run.checkpoint).toBe('safehouse');
    expect(run.syringes).toBe(1);
    expect(run.syringeCap).toBe(2);
  });

  it('clamps extra syringes to the difficulty cap', () => {
    const survival = E.createRun('grant', 'survival', { savedAt: 1, syringes: 9 });
    expect(survival.syringes).toBe(2);
    const hardcore = E.createRun('grant', 'hardcore', { savedAt: 1, syringes: 3 });
    expect(hardcore.syringes).toBe(0);
  });

  it('defaults savedAt to now and throws on unknown character', () => {
    const before = Date.now();
    const run = E.createRun('grant', 'survival');
    expect(run.savedAt).toBeGreaterThanOrEqual(before);
    expect(() => E.createRun('nobody' as CharacterId, 'survival')).toThrow();
  });
});

/* ========================================================================== */
/*  active weapon / tool / switching                                          */
/* ========================================================================== */

describe('activeWeapon / activeTool / activeWeaponId / switchWeapon', () => {
  it('reports the active primary weapon with magazine, reserve and def fields', () => {
    const run = newRun('grant');
    const w = E.activeWeapon(run);
    expect(w.slot).toBe('primary1');
    expect(w.id).toBe('pistol');
    expect(w.isTool).toBe(false);
    expect(w.def).toBe(WEAPONS.pistol);
    expect(w.tool).toBeNull();
    expect(w.mag).toBe(12);
    expect(w.magSize).toBe(12);
    expect(w.reserve).toBe(36);
    expect(w.ammoId).toBe('ammo_pistol');
    expect(w.reloadTime).toBe(1.35);
    expect(w.fireInterval).toBe(0.3);
    expect(w.damage).toBe(16);
    expect(w.range).toBe(430);
    expect(w.noise).toBe(280);
    expect(E.activeWeaponId(run)).toBe('pistol');
    expect(E.activeTool(run)).toMatchObject({ id: 'hammer', active: false });
  });

  it('reports tool state when the tool slot is active', () => {
    const run = newRun('grant');
    expect(E.switchWeapon(run, 'tool')).toBe(true);
    expect(run.weapons.active).toBe('tool');
    const w = E.activeWeapon(run);
    expect(w.isTool).toBe(true);
    expect(w.slot).toBe('tool');
    expect(w.id).toBe('hammer');
    expect(w.def).toBeNull();
    expect(w.tool).toBe(TOOLS.hammer);
    expect(w.mag).toBe(0);
    expect(w.magSize).toBe(0);
    expect(w.reserve).toBe(0);
    expect(w.damage).toBe(TOOLS.hammer.damage);
    expect(w.range).toBe(TOOLS.hammer.range);
    expect(w.fireInterval).toBe(TOOLS.hammer.fireInterval);
    expect(w.noise).toBe(TOOLS.hammer.noise);
    expect(E.activeWeaponId(run)).toBe('hammer');
    expect(E.activeTool(run)).toMatchObject({ id: 'hammer', active: true });
  });

  it('Sattler starts with the stun tool and it is always switchable; stun has no ammo/reload', () => {
    const run = newRun('sattler');
    expect(E.activeTool(run)).toMatchObject({ id: 'stun', active: false });
    expect(E.switchWeapon(run, 'tool')).toBe(true);
    const w = E.activeWeapon(run);
    expect(w.isTool).toBe(true);
    expect(w.id).toBe('stun');
    expect(w.tool).toBe(TOOLS.stun);
    expect(w.damage).toBe(10);
    expect(E.consumeShot(run)).toBe(true);
    expect(E.consumeShot(run)).toBe(true);
    expect(run.weapons.primary1?.mag).toBe(12);
    expect(E.startReloadInfo(run)).toBeNull();
    expect(E.finishReload(run)).toBeNull();
  });

  it('switchWeapon rejects empty primary slots and keeps the current slot', () => {
    const run = newRun('grant');
    expect(run.weapons.primary2).toBeNull();
    expect(E.switchWeapon(run, 'primary2')).toBe(false);
    expect(run.weapons.active).toBe('primary1');
    expect(E.switchWeapon(run, 'tool')).toBe(true);
    expect(E.switchWeapon(run, 'primary1')).toBe(true);
    expect(run.weapons.active).toBe('primary1');
    expect(E.switchWeapon(run, 'bogus' as WeaponSlotKey)).toBe(false);
    expect(run.weapons.active).toBe('primary1');
  });

  it('Malcolm switches between flare (primary1) and pistol (primary2)', () => {
    const run = newRun('malcolm');
    expect(E.activeWeapon(run)).toMatchObject({ id: 'flare', mag: 1, magSize: 1, reserve: 3, ammoId: 'ammo_flare' });
    expect(E.switchWeapon(run, 'primary2')).toBe(true);
    expect(E.activeWeapon(run)).toMatchObject({ id: 'pistol', mag: 12, magSize: 12, reserve: 30, ammoId: 'ammo_pistol' });
    expect(E.switchWeapon(run, 'primary1')).toBe(true);
    expect(E.activeWeaponId(run)).toBe('flare');
    expect(E.switchWeapon(run, 'tool')).toBe(true);
    expect(E.activeWeaponId(run)).toBe('hammer');
  });
});

/* ========================================================================== */
/*  consumeShot                                                               */
/* ========================================================================== */

describe('consumeShot', () => {
  it('decrements the active magazine and returns false when empty', () => {
    const run = newRun('grant');
    for (let i = 0; i < 12; i++) {
      expect(E.consumeShot(run), `shot ${i}`).toBe(true);
      expect(run.weapons.primary1?.mag).toBe(11 - i);
    }
    expect(E.consumeShot(run)).toBe(false);
    expect(E.consumeShot(run)).toBe(false);
    expect(run.weapons.primary1?.mag).toBe(0);
    expect(run.stats.shotsFired).toBe(0); // stats are engine-owned
  });

  it('melee tools return true without consuming ammo', () => {
    const run = newRun('grant');
    E.switchWeapon(run, 'tool');
    expect(E.consumeShot(run)).toBe(true);
    expect(run.weapons.primary1?.mag).toBe(12);
    // Explicit slot targeting.
    expect(E.consumeShot(run, 'primary1')).toBe(true);
    expect(run.weapons.primary1?.mag).toBe(11);
    expect(E.consumeShot(run, 'tool')).toBe(true);
    expect(run.weapons.primary1?.mag).toBe(11);
  });

  it('reports dry fire on an empty non-active primary via explicit slot', () => {
    const run = newRun('malcolm');
    run.weapons.primary1!.mag = 0;
    expect(E.consumeShot(run, 'primary1')).toBe(false);
    expect(E.consumeShot(run, 'primary2')).toBe(true);
    expect(run.weapons.primary2?.mag).toBe(11);
  });

  it('returns false for a missing slot', () => {
    const run = newRun('grant');
    expect(E.consumeShot(run, 'primary2')).toBe(false);
  });
});

/* ========================================================================== */
/*  reloading                                                                 */
/* ========================================================================== */

describe('startReloadInfo / finishReload', () => {
  it('reports missing rounds and whether reserve ammo is available', () => {
    const run = newRun('grant');
    // Full magazine: nothing to load.
    const full = E.startReloadInfo(run);
    expect(full).toMatchObject({
      weaponId: 'pistol', slot: 'primary1', ammoId: 'ammo_pistol', mag: 12, magSize: 12,
      missing: 0, reserve: 36, needsReserve: false, reloadTime: 1.35,
    });
    // Partial magazine: needs reserve.
    run.weapons.primary1!.mag = 9;
    const partial = E.startReloadInfo(run);
    expect(partial).toMatchObject({ missing: 3, reserve: 36, needsReserve: true });
    // Empty reserve: cannot reload even though the mag is not full.
    run.reserve.ammo_pistol = 0;
    const dry = E.startReloadInfo(run);
    expect(dry).toMatchObject({ missing: 3, reserve: 0, needsReserve: false });
    // Empty magazine + reserve:
    run.weapons.primary1!.mag = 0;
    run.reserve.ammo_pistol = 5;
    expect(E.startReloadInfo(run)).toMatchObject({ missing: 12, reserve: 5, needsReserve: true });
  });

  it('returns null for the tool slot and for a missing primary', () => {
    const run = newRun('grant');
    E.switchWeapon(run, 'tool');
    expect(E.startReloadInfo(run)).toBeNull();
    expect(E.finishReload(run)).toBeNull();
    expect(E.startReloadInfo(run, 'primary2')).toBeNull();
    expect(E.finishReload(run, 'primary2')).toBeNull();
  });

  it('finishReload moves min(missing, reserve) from reserve into the magazine', () => {
    const run = newRun('grant');
    run.weapons.primary1!.mag = 4;
    run.reserve.ammo_pistol = 5;
    const res = E.finishReload(run);
    expect(res).toEqual({
      weaponId: 'pistol', slot: 'primary1', ammoId: 'ammo_pistol', loaded: 5, mag: 9, reserve: 0,
    });
    expect(run.weapons.primary1?.mag).toBe(9);
    expect(run.reserve.ammo_pistol).toBe(0);

    // Full reload from reserve (36 reserve, empty mag → 12 loaded, 24 left).
    const run2 = newRun('grant');
    run2.weapons.primary1!.mag = 0;
    const res2 = E.finishReload(run2);
    expect(res2).toMatchObject({ loaded: 12, mag: 12, reserve: 24 });
    expect(run2.weapons.primary1?.mag).toBe(12);
    expect(run2.reserve.ammo_pistol).toBe(24);
  });

  it('finishReload on a full magazine loads nothing; on empty reserve loads nothing', () => {
    const run = newRun('grant');
    const res = E.finishReload(run);
    expect(res).toMatchObject({ loaded: 0, mag: 12, reserve: 36 });
    run.weapons.primary1!.mag = 2;
    run.reserve.ammo_pistol = 0;
    const res2 = E.finishReload(run);
    expect(res2).toMatchObject({ loaded: 0, mag: 2, reserve: 0 });
  });

  it('supports reloading an explicit slot even after switching away (mid-reload switch safety)', () => {
    const run = newRun('malcolm');
    run.weapons.primary1!.mag = 0; // flare empty, 3 in reserve
    const info = E.startReloadInfo(run, 'primary1');
    expect(info).toMatchObject({ weaponId: 'flare', missing: 1, reserve: 3, needsReserve: true });
    E.switchWeapon(run, 'tool');
    // Default finishReload with tool active does nothing.
    expect(E.finishReload(run)).toBeNull();
    // Explicit slot finishes the flare reload.
    const res = E.finishReload(run, 'primary1');
    expect(res).toEqual({
      weaponId: 'flare', slot: 'primary1', ammoId: 'ammo_flare', loaded: 1, mag: 1, reserve: 2,
    });
    expect(run.weapons.primary1?.mag).toBe(1);
    expect(run.reserve.ammo_flare).toBe(2);
  });

  it('reloads each weapon from its own ammo pool (rifle vs pistol for Muldoon)', () => {
    const run = newRun('muldoon');
    expect(run.weapons.primary1).toEqual({ id: 'rifle', mag: 5 });
    expect(run.reserve.ammo_rifle).toBe(12);
    expect(run.reserve.ammo_pistol).toBe(24);
    run.weapons.primary1!.mag = 1;
    const info = E.startReloadInfo(run);
    expect(info).toMatchObject({ weaponId: 'rifle', ammoId: 'ammo_rifle', missing: 4, reserve: 12, needsReserve: true });
    const res = E.finishReload(run);
    expect(res).toMatchObject({ loaded: 4, mag: 5, reserve: 8 });
    expect(run.reserve.ammo_pistol).toBe(24); // untouched
  });
});

/* ========================================================================== */
/*  grantWeapon                                                               */
/* ========================================================================== */

describe('grantWeapon', () => {
  it('fills an empty primary2 first with a full magazine, leaving active unchanged', () => {
    const run = newRun('grant'); // primary1 pistol, primary2 empty
    const res = E.grantWeapon(run, 'shotgun');
    expect(res).toEqual({
      id: 'shotgun', slot: 'primary2', addedAmmo: { ammoId: 'ammo_shotgun', amount: 5 },
    });
    expect(run.weapons.primary1).toEqual({ id: 'pistol', mag: 12 });
    expect(run.weapons.primary2).toEqual({ id: 'shotgun', mag: 5 });
    expect(run.weapons.active).toBe('primary1'); // engine may switchWeapon(res.slot)
    expect(run.reserve.ammo_shotgun).toBe(0); // reserve untouched
    expect(E.switchWeapon(run, res!.slot)).toBe(true);
    expect(E.activeWeaponId(run)).toBe('shotgun');
  });

  it('replaces the active primary when both primary slots are occupied', () => {
    const run = newRun('muldoon'); // primary1 rifle, primary2 pistol, active primary1
    const res = E.grantWeapon(run, 'shotgun');
    expect(res).toMatchObject({
      id: 'shotgun', slot: 'primary1', replaced: 'rifle', replacedSlot: 'primary1',
      addedAmmo: { ammoId: 'ammo_shotgun', amount: 5 },
    });
    expect(run.weapons.primary1).toEqual({ id: 'shotgun', mag: 5 });
    expect(run.weapons.primary2).toEqual({ id: 'pistol', mag: 12 });
    expect(run.weapons.active).toBe('primary1');
    expect(E.activeWeaponId(run)).toBe('shotgun');
  });

  it('replaces primary2 when a tool is active and both primaries are occupied', () => {
    const run = newRun('muldoon');
    E.switchWeapon(run, 'tool');
    const res = E.grantWeapon(run, 'tranq');
    expect(res).toMatchObject({
      id: 'tranq', slot: 'primary2', replaced: 'pistol', replacedSlot: 'primary2',
      addedAmmo: { ammoId: 'ammo_tranq', amount: 4 },
    });
    expect(run.weapons.primary1).toEqual({ id: 'rifle', mag: 5 });
    expect(run.weapons.primary2).toEqual({ id: 'tranq', mag: 4 });
    expect(run.weapons.active).toBe('tool');
  });

  it('replaces the active secondary when primary2 is active', () => {
    const run = newRun('muldoon');
    E.switchWeapon(run, 'primary2');
    const res = E.grantWeapon(run, 'shotgun');
    expect(res).toMatchObject({ slot: 'primary2', replaced: 'pistol', replacedSlot: 'primary2' });
    expect(run.weapons.primary1).toEqual({ id: 'rifle', mag: 5 });
    expect(run.weapons.primary2).toEqual({ id: 'shotgun', mag: 5 });
    expect(run.weapons.active).toBe('primary2');
  });

  it('fills primary1 when primary1 is somehow empty while primary2 is occupied', () => {
    const run = newRun('grant');
    E.grantWeapon(run, 'shotgun'); // primary2
    run.weapons.primary1 = null;
    const res = E.grantWeapon(run, 'rifle');
    expect(res).toMatchObject({ slot: 'primary1', addedAmmo: { ammoId: 'ammo_rifle', amount: 5 } });
    expect(run.weapons.primary1).toEqual({ id: 'rifle', mag: 5 });
    expect(run.weapons.primary2).toEqual({ id: 'shotgun', mag: 5 });
  });

  it('fills primary1 when both primary slots are empty', () => {
    const run = newRun('grant');
    run.weapons.primary1 = null;
    run.weapons.primary2 = null;
    const res = E.grantWeapon(run, 'pistol');
    expect(res).toMatchObject({ slot: 'primary1', addedAmmo: { ammoId: 'ammo_pistol', amount: 12 } });
    expect(run.weapons.primary1).toEqual({ id: 'pistol', mag: 12 });
  });

  it('tops up the magazine instead of duplicating an already-owned weapon', () => {
    const run = newRun('grant');
    run.weapons.primary1!.mag = 2;
    const res = E.grantWeapon(run, 'pistol');
    expect(res).toEqual({
      id: 'pistol', slot: 'primary1', alreadyOwned: true,
      addedAmmo: { ammoId: 'ammo_pistol', amount: 10 },
    });
    expect(run.weapons.primary1).toEqual({ id: 'pistol', mag: 12 });
    expect(run.weapons.primary2).toBeNull();

    // Already full: no-op.
    const res2 = E.grantWeapon(run, 'pistol');
    expect(res2).toEqual({ id: 'pistol', slot: 'primary1', alreadyOwned: true });
    expect(res2?.addedAmmo).toBeUndefined();
  });

  it('tops up a duplicate in primary2', () => {
    const run = newRun('grant');
    E.grantWeapon(run, 'shotgun');
    run.weapons.primary2!.mag = 1;
    const res = E.grantWeapon(run, 'shotgun');
    expect(res).toEqual({
      id: 'shotgun', slot: 'primary2', alreadyOwned: true,
      addedAmmo: { ammoId: 'ammo_shotgun', amount: 4 },
    });
    expect(run.weapons.primary2).toEqual({ id: 'shotgun', mag: 5 });
    expect(run.weapons.primary1).toEqual({ id: 'pistol', mag: 12 });
  });

  it('grants a tool by setting weapons.tool and reports the replaced tool', () => {
    const run = newRun('grant'); // hammer
    const res = E.grantWeapon(run, 'stun');
    expect(res).toEqual({ id: 'stun', slot: 'tool', replaced: 'hammer', replacedSlot: 'tool' });
    expect(run.weapons.tool).toBe('stun');
    expect(run.weapons.active).toBe('primary1');
    expect(E.activeTool(run)).toMatchObject({ id: 'stun', active: false });
    // Same tool again → no-op.
    expect(E.grantWeapon(run, 'stun')).toEqual({ id: 'stun', slot: 'tool', alreadyOwned: true });
  });

  it('swapping tool while the tool slot is active keeps the new tool active', () => {
    const run = newRun('grant');
    E.switchWeapon(run, 'tool');
    E.grantWeapon(run, 'stun');
    expect(run.weapons.active).toBe('tool');
    expect(E.activeWeaponId(run)).toBe('stun');
    expect(E.activeWeapon(run).tool).toBe(TOOLS.stun);
  });

  it('fillMag:false grants a weapon with an empty magazine and no addedAmmo', () => {
    const run = newRun('grant');
    const res = E.grantWeapon(run, 'shotgun', { fillMag: false });
    expect(res).toEqual({ id: 'shotgun', slot: 'primary2' });
    expect(run.weapons.primary2).toEqual({ id: 'shotgun', mag: 0 });
    expect(E.consumeShot(run, 'primary2')).toBe(false);
  });

  it('returns null for unknown weapons', () => {
    const run = newRun('grant');
    expect(E.grantWeapon(run, 'bazooka' as WeaponId)).toBeNull();
    expect(run.weapons.primary1).toEqual({ id: 'pistol', mag: 12 });
  });

  it('covers every weapon in data being grantable to some slot', () => {
    for (const id of Object.keys(WEAPONS) as WeaponId[]) {
      const run = newRun('grant');
      const res = E.grantWeapon(run, id);
      expect(res, id).not.toBeNull();
      if (WEAPONS[id].slot === 'tool') {
        expect(run.weapons.tool).toBe(id);
      } else {
        const slot = res!.slot as 'primary1' | 'primary2';
        expect(slot === 'primary1' || slot === 'primary2').toBe(true);
        expect(run.weapons[slot]?.id).toBe(id);
        expect(run.weapons[slot]?.mag).toBe(WEAPONS[id].magSize);
      }
    }
  });
});

/* ========================================================================== */
/*  ammo / item / material / resource helpers                                 */
/* ========================================================================== */

describe('addAmmo / addItem / addMaterial / addSyringe / addResource', () => {
  it('addAmmo adds and caps at AMMO.reserveMax, returning the amount actually added', () => {
    const run = newRun('grant');
    expect(run.reserve.ammo_pistol).toBe(36);
    expect(E.addAmmo(run, 'ammo_pistol', 12)).toBe(12);
    expect(run.reserve.ammo_pistol).toBe(48);
    expect(E.addAmmo(run, 'ammo_pistol', 100)).toBe(72 - 48);
    expect(run.reserve.ammo_pistol).toBe(72);
    expect(E.addAmmo(run, 'ammo_pistol', 5)).toBe(0);
    // Negative/zero ignored.
    expect(E.addAmmo(run, 'ammo_pistol', -5)).toBe(0);
    expect(E.addAmmo(run, 'ammo_pistol', 0)).toBe(0);
    // Other ammo types start at 0 and cap at their own max.
    expect(E.addAmmo(run, 'ammo_flare', 100)).toBe(AMMO.ammo_flare.reserveMax);
    expect(run.reserve.ammo_flare).toBe(8);
    expect(E.addAmmo(run, 'ammo_tranq', 3.9)).toBe(3);
  });

  it('addItem caps medkit 3, battery 4, decoy 3, trap 3 and parts 9', () => {
    const run = newRun('grant');
    expect(run.inventory.medkit).toBe(1);
    expect(E.addItem(run, 'medkit', 2)).toBe(2);
    expect(run.inventory.medkit).toBe(3);
    expect(E.addItem(run, 'medkit', 1)).toBe(0);
    expect(run.inventory.medkit).toBe(3);
    expect(E.addItem(run, 'battery', 10)).toBe(3); // 1 → 4
    expect(run.inventory.battery).toBe(4);
    expect(E.addItem(run, 'decoy', 10)).toBe(3);
    expect(run.inventory.decoy).toBe(3);
    expect(E.addItem(run, 'trap', 10)).toBe(3);
    expect(run.inventory.trap).toBe(3);
    expect(E.addItem(run, 'part_barricade', 20)).toBe(9);
    expect(run.inventory.part_barricade).toBe(9);
    expect(E.addItem(run, 'part_light', 20)).toBe(9);
    expect(E.addItem(run, 'part_light', -1)).toBe(0);
    expect(E.addItem(run, 'nonsense' as E.ItemId, 2)).toBe(0);
  });

  it('routes emergency_syringe/syringe through run.syringes capped by syringeCap', () => {
    const run = newRun('grant');
    expect(run.syringes).toBe(2);
    expect(E.addItem(run, 'emergency_syringe', 1)).toBe(0); // at cap
    run.syringes = 0;
    expect(E.addItem(run, 'syringe', 1)).toBe(1);
    expect(run.syringes).toBe(1);
    expect(E.addItem(run, 'emergency_syringe', 5)).toBe(1);
    expect(run.syringes).toBe(2);
    expect(run.inventory.medkit).toBe(1); // untouched
    // Hardcore cap is 0 → nothing can be added.
    const hc = newRun('grant', 'hardcore');
    expect(E.addSyringe(hc, 2)).toBe(0);
    expect(hc.syringes).toBe(0);
  });

  it('addSyringe respects a raised medical cap', () => {
    const run = newRun('grant');
    setUpgrades(run, RANGER, { medical: 2 });
    expect(run.syringeCap).toBe(3);
    run.syringes = 2;
    expect(E.addSyringe(run, 2)).toBe(1);
    expect(run.syringes).toBe(3);
  });

  it('addMaterial adds uncapped integer amounts and ignores negatives', () => {
    const run = newRun('grant');
    expect(run.materials.metal).toBe(2);
    expect(E.addMaterial(run, 'metal', 3)).toBe(3);
    expect(run.materials.metal).toBe(5);
    expect(E.addMaterial(run, 'metal', -4)).toBe(0);
    expect(run.materials.metal).toBe(5);
    expect(E.addMaterial(run, 'nonsense' as MaterialId, 2)).toBe(0);
  });

  it('addResource dispatches across kinds and deduplicates blueprints/logs', () => {
    const run = newRun('grant');
    expect(E.addResource(run, 'ammo', 'ammo_pistol', 6)).toBe(6);
    expect(E.addResource(run, 'item', 'decoy', 2)).toBe(2);
    expect(E.addResource(run, 'material', 'cloth', 2)).toBe(2);
    run.syringes = 0;
    expect(E.addResource(run, 'syringe', undefined, 2)).toBe(2);
    expect(run.syringes).toBe(2);
    expect(E.addResource(run, 'blueprint', 'recipe:trap')).toBe(1);
    expect(E.addResource(run, 'blueprint', 'recipe:trap')).toBe(0);
    expect(E.addResource(run, 'log', 'log:ch1:1')).toBe(1);
    expect(E.addResource(run, 'log', 'log:ch1:1')).toBe(0);
    expect(run.blueprints).toEqual(['recipe:trap']);
    expect(run.logs).toEqual(['log:ch1:1']);
    expect(run.reserve.ammo_pistol).toBe(42);
    expect(run.inventory.decoy).toBe(2);
    expect(run.materials.cloth).toBe(3);
  });
});

/* ========================================================================== */
/*  applyPickup                                                               */
/* ========================================================================== */

describe('applyPickup', () => {
  it('applies a V2Cache weapon pickup (weapon + ammo) structurally', () => {
    const run = newRun('grant');
    const cache: V2Cache = {
      id: 'cache:w1', x: 100, y: 200, kind: 'weapon',
      weapon: 'shotgun', ammo: 'ammo_shotgun', ammoAmount: 10,
    };
    const sum = E.applyPickup(run, cache);
    expect(sum.cacheId).toBe('cache:w1');
    expect(sum.kind).toBe('weapon');
    expect(sum.weapon).toMatchObject({
      id: 'shotgun', slot: 'primary2', addedAmmo: { ammoId: 'ammo_shotgun', amount: 5 },
    });
    expect(sum.ammo).toEqual({ ammo_shotgun: 10 });
    expect(sum.added).toBe(true);
    expect(sum.capped).toEqual([]);
    expect(run.weapons.primary2).toEqual({ id: 'shotgun', mag: 5 });
    expect(run.reserve.ammo_shotgun).toBe(10);
  });

  it('defaults ammoAmount to one magazine of that ammo type', () => {
    const run = newRun('grant');
    const sum = E.applyPickup(run, { id: 'c', kind: 'ammo', ammo: 'ammo_pistol' });
    expect(sum.ammo).toEqual({ ammo_pistol: 12 });
    expect(run.reserve.ammo_pistol).toBe(48);
    // Rifle ammo defaults to the rifle magazine (5).
    const sum2 = E.applyPickup(run, { id: 'c2', kind: 'ammo', ammo: 'ammo_rifle' });
    expect(sum2.ammo).toEqual({ ammo_rifle: 5 });
  });

  it('caps ammo at reserveMax and reports capped ids', () => {
    const run = newRun('grant'); // pistol 36/72
    run.reserve.ammo_pistol = 70;
    const sum = E.applyPickup(run, { id: 'c', kind: 'ammo', ammo: 'ammo_pistol', ammoAmount: 10 });
    expect(sum.ammo).toEqual({ ammo_pistol: 2 });
    expect(sum.capped).toEqual(['ammo_pistol']);
    expect(sum.added).toBe(true);
    expect(run.reserve.ammo_pistol).toBe(72);
    // Fully capped pickup gains nothing.
    const sum2 = E.applyPickup(run, { id: 'c2', kind: 'ammo', ammo: 'ammo_pistol', ammoAmount: 10 });
    expect(sum2.ammo).toEqual({});
    expect(sum2.added).toBe(false);
    expect(sum2.capped).toEqual(['ammo_pistol']);
  });

  it('applies supplies including consumables and emergency syringes', () => {
    const run = newRun('grant'); // medkit 1, battery 1, decoy 0, syringes 2/2
    run.syringes = 0;
    const sum = E.applyPickup(run, {
      id: 's1', kind: 'supplies',
      items: { medkit: 2, battery: 1, decoy: 1, emergency_syringe: 2 },
    });
    expect(sum.items).toEqual({ medkit: 2, battery: 1, decoy: 1 });
    expect(sum.syringes).toBe(2);
    expect(sum.added).toBe(true);
    expect(run.inventory.medkit).toBe(3);
    expect(run.inventory.battery).toBe(2);
    expect(run.inventory.decoy).toBe(1);
    expect(run.syringes).toBe(2);
    expect(sum.capped).toEqual([]);
  });

  it('caps supplies and reports overflow (syringe at cap, medkit at cap)', () => {
    const run = newRun('grant'); // medkit 1, syringes 2/2
    const sum = E.applyPickup(run, {
      id: 's2', kind: 'supplies', items: { medkit: 3, emergency_syringe: 1 },
    });
    expect(sum.items).toEqual({ medkit: 2 });
    expect(sum.syringes).toBe(0);
    expect(sum.capped).toEqual(['medkit', 'syringe']);
    expect(run.inventory.medkit).toBe(3);
    expect(run.syringes).toBe(2);
  });

  it('applies materials with explicit and default amounts', () => {
    const run = newRun('grant'); // metal 2, wood 1
    const sum = E.applyPickup(run, { id: 'm1', kind: 'material', material: 'metal', materialAmount: 3 });
    expect(sum.materials).toEqual({ metal: 3 });
    expect(run.materials.metal).toBe(5);
    const sum2 = E.applyPickup(run, { id: 'm2', kind: 'material', material: 'wood' });
    expect(sum2.materials).toEqual({ wood: 2 }); // default material amount = 2
    expect(run.materials.wood).toBe(3);
    expect(sum2.added).toBe(true);
  });

  it('applies logs and blueprints, deduplicated', () => {
    const run = newRun('grant');
    const sum = E.applyPickup(run, {
      id: 'x', logs: ['log:ch1:1'], blueprints: ['recipe:syringe'],
    });
    expect(sum.logs).toEqual(['log:ch1:1']);
    expect(sum.blueprints).toEqual(['recipe:syringe']);
    expect(sum.added).toBe(true);
    const sum2 = E.applyPickup(run, {
      id: 'x', logs: ['log:ch1:1'], blueprints: ['recipe:syringe'],
    });
    expect(sum2.logs).toEqual([]);
    expect(sum2.blueprints).toEqual([]);
    expect(sum2.added).toBe(false);
    expect(run.logs).toEqual(['log:ch1:1']);
    expect(run.blueprints).toEqual(['recipe:syringe']);
  });

  it('returns added:false for an empty/unknown cache and handles null', () => {
    const run = newRun('grant');
    const sum = E.applyPickup(run, { id: 'empty', kind: 'supplies' });
    expect(sum.added).toBe(false);
    expect(sum.ammo).toEqual({});
    expect(sum.items).toEqual({});
    expect(sum.materials).toEqual({});
    expect(E.applyPickup(run, null).added).toBe(false);
    expect(E.applyPickup(run, undefined).added).toBe(false);
  });

  it('picking up a duplicate weapon with a full mag adds nothing (reported as not added)', () => {
    const run = newRun('grant'); // pistol full in primary1
    const sum = E.applyPickup(run, { id: 'dup', kind: 'weapon', weapon: 'pistol' });
    expect(sum.weapon).toMatchObject({ id: 'pistol', slot: 'primary1', alreadyOwned: true });
    expect(sum.added).toBe(false);
    expect(run.weapons.primary2).toBeNull();
  });
});

/* ========================================================================== */
/*  crafting                                                                  */
/* ========================================================================== */

describe('crafting', () => {
  it('workbenchLevel reads the per-safehouse upgrade', () => {
    const run = newRun('grant');
    expect(E.workbenchLevel(run, RANGER)).toBe(0);
    setUpgrades(run, RANGER, { workbench: 2 });
    expect(E.workbenchLevel(run, RANGER)).toBe(2);
    expect(E.workbenchLevel(run, SHED)).toBe(0);
    expect(E.workbenchLevel(run, 'unknown-house')).toBe(0);
  });

  it('requires workbench L1 at the safehouse before any crafting', () => {
    const run = newRun('grant');
    setMaterials(run, { cloth: 5, chemicals: 5 });
    const check = E.canCraft(run, 'recipe:medkit', RANGER);
    expect(check).toMatchObject({
      ok: false, code: 'workbench', reason: '需要工作台 L1', output: { item: 'medkit', count: 1 },
    });
    const res = E.craft(run, 'recipe:medkit', RANGER);
    expect(res).toMatchObject({ ok: false, code: 'workbench', output: null, applied: 0, spent: {} });
    expect(run.materials.cloth).toBe(5);
    expect(run.inventory.medkit).toBe(1);
    // Unknown recipe.
    expect(E.canCraft(run, 'recipe:nope', RANGER)).toMatchObject({ ok: false, code: 'unknown-recipe' });
    expect(E.craft(run, 'recipe:nope', RANGER).ok).toBe(false);
  });

  it('crafts medkit at workbench L1: deducts materials and adds output', () => {
    const run = newRun('grant');
    setUpgrades(run, RANGER, { workbench: 1 });
    setMaterials(run, { cloth: 2, chemicals: 1 });
    const check = E.canCraft(run, 'recipe:medkit', RANGER);
    expect(check).toMatchObject({
      ok: true, cost: { cloth: 2, chemicals: 1 }, output: { item: 'medkit', count: 1 },
    });
    const res = E.craft(run, 'recipe:medkit', RANGER);
    expect(res).toMatchObject({
      ok: true, output: { item: 'medkit', count: 1 }, applied: 1,
      spent: { cloth: 2, chemicals: 1 }, discountApplied: false,
    });
    expect(run.materials.cloth).toBe(0);
    expect(run.materials.chemicals).toBe(0);
    expect(run.inventory.medkit).toBe(2);
  });

  it('blocks crafting when materials are insufficient (and reports what is missing)', () => {
    const run = newRun('grant');
    setUpgrades(run, RANGER, { workbench: 1 });
    setMaterials(run, { cloth: 1, chemicals: 1 });
    const check = E.canCraft(run, 'recipe:medkit', RANGER);
    expect(check).toMatchObject({ ok: false, code: 'materials', reason: '材料不足' });
    expect(check.missingMaterials).toEqual([{ id: 'cloth', need: 2, have: 1 }]);
    const res = E.craft(run, 'recipe:medkit', RANGER);
    expect(res.ok).toBe(false);
    expect(run.materials.cloth).toBe(1);
    expect(run.inventory.medkit).toBe(1);
  });

  it('enforces recipe workbench level OR blueprint ownership', () => {
    const run = newRun('grant');
    setUpgrades(run, RANGER, { workbench: 1 });
    setMaterials(run, { metal: 5, wood: 5, cloth: 5, chemicals: 5 });
    // trap requires workbench L2 (or blueprint).
    expect(E.canCraft(run, 'recipe:trap', RANGER)).toMatchObject({
      ok: false, code: 'locked', reason: '需要工作台 L2 或对应蓝图',
    });
    run.blueprints.push('recipe:trap');
    expect(E.canCraft(run, 'recipe:trap', RANGER).ok).toBe(true);
    const res = E.craft(run, 'recipe:trap', RANGER);
    expect(res.ok).toBe(true);
    expect(run.inventory.trap).toBe(1);
    expect(run.materials.metal).toBe(3);
    expect(run.materials.wood).toBe(4);
    expect(run.materials.cloth).toBe(4);
    // Without blueprint, L2 unlocks it.
    const run2 = newRun('grant');
    setUpgrades(run2, RANGER, { workbench: 2 });
    setMaterials(run2, { metal: 5, wood: 5, cloth: 5, chemicals: 5, electronics: 5 });
    expect(E.canCraft(run2, 'recipe:trap', RANGER).ok).toBe(true);
    run2.syringes = 1; // below cap 2 so the syringe recipe is craftable
    expect(E.canCraft(run2, 'recipe:syringe', RANGER).ok).toBe(true);
    expect(E.canCraft(run2, 'recipe:part_barricade', RANGER).ok).toBe(true);
    expect(E.canCraft(run2, 'recipe:part_light', RANGER).ok).toBe(true);
  });

  it('recipeUnlocked respects workbench level and either blueprint id form', () => {
    const run = newRun('grant');
    const trap = RECIPES.find((r) => r.id === 'recipe:trap')!;
    expect(E.recipeUnlocked(run, trap, 0)).toBe(false);
    expect(E.recipeUnlocked(run, trap, 1)).toBe(false);
    expect(E.recipeUnlocked(run, trap, 2)).toBe(true);
    run.blueprints.push('recipe:trap');
    expect(E.recipeUnlocked(run, trap, 1)).toBe(true);
    expect(E.recipeUnlocked(run, trap, 0)).toBe(true);
    // Basic recipe unlocked at L1.
    const medkit = RECIPES.find((r) => r.id === 'recipe:medkit')!;
    expect(E.recipeUnlocked(run, medkit, 1)).toBe(true);
    expect(E.recipeUnlocked(run, medkit, 0)).toBe(false);
  });

  it('enforces consumable caps: medkit 3, battery 4, decoy 3, trap 3, parts 9', () => {
    const run = newRun('grant');
    setUpgrades(run, RANGER, { workbench: 2 });
    setMaterials(run, { cloth: 50, chemicals: 50, metal: 50, wood: 50, electronics: 50 });

    // medkit cap 3.
    setItems(run, { medkit: 3 });
    expect(E.canCraft(run, 'recipe:medkit', RANGER)).toMatchObject({ ok: false, code: 'cap', reason: '已达携带上限' });
    setItems(run, { medkit: 2 });
    expect(E.craft(run, 'recipe:medkit', RANGER)).toMatchObject({ ok: true, applied: 1 });
    expect(run.inventory.medkit).toBe(3);

    // battery cap 4.
    setItems(run, { battery: 4 });
    expect(E.canCraft(run, 'recipe:battery', RANGER)).toMatchObject({ ok: false, code: 'cap' });
    setItems(run, { battery: 3 });
    expect(E.craft(run, 'recipe:battery', RANGER).ok).toBe(true);
    expect(run.inventory.battery).toBe(4);

    // decoy cap 3.
    setItems(run, { decoy: 3 });
    expect(E.canCraft(run, 'recipe:decoy', RANGER)).toMatchObject({ ok: false, code: 'cap' });
    setItems(run, { decoy: 2 });
    expect(E.craft(run, 'recipe:decoy', RANGER).ok).toBe(true);
    expect(run.inventory.decoy).toBe(3);

    // trap cap 3.
    setItems(run, { trap: 3 });
    expect(E.canCraft(run, 'recipe:trap', RANGER)).toMatchObject({ ok: false, code: 'cap' });
    setItems(run, { trap: 2 });
    expect(E.craft(run, 'recipe:trap', RANGER).ok).toBe(true);
    expect(run.inventory.trap).toBe(3);

    // parts cap 9.
    setItems(run, { part_barricade: 9 });
    expect(E.canCraft(run, 'recipe:part_barricade', RANGER)).toMatchObject({ ok: false, code: 'cap' });
    setItems(run, { part_barricade: 8 });
    expect(E.craft(run, 'recipe:part_barricade', RANGER).ok).toBe(true);
    expect(run.inventory.part_barricade).toBe(9);
    setItems(run, { part_light: 8 });
    expect(E.craft(run, 'recipe:part_light', RANGER).ok).toBe(true);
    expect(run.inventory.part_light).toBe(9);
    setItems(run, { part_light: 9 });
    expect(E.canCraft(run, 'recipe:part_light', RANGER)).toMatchObject({ ok: false, code: 'cap' });
  });

  it('checks materials before caps (reason reflects materials when both block)', () => {
    const run = newRun('grant');
    setUpgrades(run, RANGER, { workbench: 1 });
    setItems(run, { medkit: 3 });
    setMaterials(run, { cloth: 0, chemicals: 0 });
    expect(E.canCraft(run, 'recipe:medkit', RANGER)).toMatchObject({ ok: false, code: 'materials' });
    setMaterials(run, { cloth: 2, chemicals: 1 });
    expect(E.canCraft(run, 'recipe:medkit', RANGER)).toMatchObject({ ok: false, code: 'cap' });
  });

  it('emergency syringe: only craftable below cap; increments run.syringes', () => {
    const run = newRun('grant');
    setUpgrades(run, RANGER, { workbench: 2 });
    setMaterials(run, { chemicals: 10, metal: 10, cloth: 10 });
    // At cap 2/2 → blocked.
    expect(E.canCraft(run, 'recipe:syringe', RANGER)).toMatchObject({
      ok: false, code: 'cap', reason: '应急针已达上限', current: 2, cap: 2,
    });
    expect(E.craft(run, 'recipe:syringe', RANGER).ok).toBe(false);
    // Below cap → craftable; consumes chemicals 2 + metal 1 + cloth 1.
    run.syringes = 1;
    const res = E.craft(run, 'recipe:syringe', RANGER);
    expect(res).toMatchObject({
      ok: true, output: { item: 'syringe', count: 1 }, applied: 1,
      spent: { chemicals: 2, metal: 1, cloth: 1 },
    });
    expect(run.syringes).toBe(2);
    expect(run.materials.chemicals).toBe(8);
    expect(run.materials.metal).toBe(9);
    expect(run.materials.cloth).toBe(9);
    expect((run.inventory as Record<string, number>).emergency_syringe).toBeUndefined();
  });

  it('emergency syringe: medical L2 raises the cap to 3; hardcore cap 0 blocks crafting entirely', () => {
    const run = newRun('grant');
    setUpgrades(run, RANGER, { workbench: 2, medical: 2 });
    setMaterials(run, { chemicals: 10, metal: 10, cloth: 10 });
    expect(run.syringeCap).toBe(3);
    run.syringes = 2;
    expect(E.canCraft(run, 'recipe:syringe', RANGER).ok).toBe(true);
    expect(E.craft(run, 'recipe:syringe', RANGER).ok).toBe(true);
    expect(run.syringes).toBe(3);

    const hc = newRun('grant', 'hardcore');
    setUpgrades(hc, RANGER, { workbench: 2, medical: 2 });
    setMaterials(hc, { chemicals: 10, metal: 10, cloth: 10 });
    expect(hc.syringeCap).toBe(0);
    expect(E.canCraft(hc, 'recipe:syringe', RANGER)).toMatchObject({ ok: false, code: 'cap' });
    expect(E.craft(hc, 'recipe:syringe', RANGER).ok).toBe(false);
    expect(hc.syringes).toBe(0);
  });

  it('workbench L3 gives a 15% material discount (floor, min 1) at that safehouse only', () => {
    const run = newRun('grant');
    setUpgrades(run, RANGER, { workbench: 3 });
    setMaterials(run, { cloth: 1, chemicals: 1 });
    // medkit at L3 costs cloth 2→1, chemicals 1→1.
    expect(E.craftCost(run, 'recipe:medkit', RANGER)).toEqual({ cloth: 1, chemicals: 1 });
    expect(E.craftCost(run, 'recipe:medkit', SHED)).toEqual({ cloth: 2, chemicals: 1 });
    expect(E.canCraft(run, 'recipe:medkit', RANGER).ok).toBe(true);
    expect(E.canCraft(run, 'recipe:medkit', SHED)).toMatchObject({ ok: false, code: 'workbench' });

    const res = E.craft(run, 'recipe:medkit', RANGER);
    expect(res).toMatchObject({
      ok: true, applied: 1, spent: { cloth: 1, chemicals: 1 }, discountApplied: true,
    });
    expect(run.materials.cloth).toBe(0);
    expect(run.materials.chemicals).toBe(0);
    expect(run.inventory.medkit).toBe(2);

    // Trap: metal 2→1, wood 1→1, cloth 1→1 at L3.
    const run2 = newRun('grant');
    setUpgrades(run2, RANGER, { workbench: 3 });
    setMaterials(run2, { metal: 1, wood: 1, cloth: 1 });
    expect(E.craftCost(run2, 'recipe:trap', RANGER)).toEqual({ metal: 1, wood: 1, cloth: 1 });
    expect(E.craft(run2, 'recipe:trap', RANGER)).toMatchObject({
      ok: true, spent: { metal: 1, wood: 1, cloth: 1 }, discountApplied: true,
    });
    expect(run2.inventory.trap).toBe(1);

    // part_barricade: wood 2→1, metal 1.
    const run3 = newRun('grant');
    setUpgrades(run3, RANGER, { workbench: 3 });
    setMaterials(run3, { wood: 1, metal: 1 });
    expect(E.craftCost(run3, 'recipe:part_barricade', RANGER)).toEqual({ wood: 1, metal: 1 });
    expect(E.craft(run3, 'recipe:part_barricade', RANGER).ok).toBe(true);
    expect(run3.inventory.part_barricade).toBe(1);

    // part_light costs 1/1/1 → no effective change even at L3.
    expect(E.craftCost(run3, 'recipe:part_light', RANGER)).toEqual({ electronics: 1, metal: 1, chemicals: 1 });
  });

  it('L2 workbench does not discount', () => {
    const run = newRun('grant');
    setUpgrades(run, RANGER, { workbench: 2 });
    setMaterials(run, { cloth: 1, chemicals: 1 });
    expect(E.craftCost(run, 'recipe:medkit', RANGER)).toEqual({ cloth: 2, chemicals: 1 });
    expect(E.canCraft(run, 'recipe:medkit', RANGER)).toMatchObject({ ok: false, code: 'materials' });
    setMaterials(run, { cloth: 2, chemicals: 1 });
    const res = E.craft(run, 'recipe:medkit', RANGER);
    expect(res).toMatchObject({ ok: true, spent: { cloth: 2, chemicals: 1 }, discountApplied: false });
  });

  it('Malcolm passive: opt-in via rng saves 1 material on a 15% roll', () => {
    const run = newRun('malcolm');
    setUpgrades(run, RANGER, { workbench: 1 });
    setMaterials(run, { cloth: 2, chemicals: 1 });
    const res = E.craft(run, 'recipe:medkit', RANGER, { rng: () => 0.1 });
    expect(res.ok).toBe(true);
    expect(res.savedMaterial).toBe('cloth');
    expect(res.spent).toEqual({ cloth: 1, chemicals: 1 });
    expect(run.materials.cloth).toBe(1);
    expect(run.materials.chemicals).toBe(0);
    expect(run.inventory.medkit).toBe(2);

    // Roll above 15% → no save.
    setMaterials(run, { cloth: 2, chemicals: 1 });
    setItems(run, { medkit: 1 });
    const res2 = E.craft(run, 'recipe:medkit', RANGER, { rng: () => 0.5 });
    expect(res2.savedMaterial).toBeUndefined();
    expect(res2.spent).toEqual({ cloth: 2, chemicals: 1 });
    expect(run.materials.cloth).toBe(0);

    // Passive disabled explicitly.
    setMaterials(run, { cloth: 2, chemicals: 1 });
    setItems(run, { medkit: 1 });
    const res3 = E.craft(run, 'recipe:medkit', RANGER, { rng: () => 0.01, passive: false });
    expect(res3.savedMaterial).toBeUndefined();
    expect(res3.spent).toEqual({ cloth: 2, chemicals: 1 });

    // Other characters never save.
    const grant = newRun('grant');
    setUpgrades(grant, RANGER, { workbench: 1 });
    setMaterials(grant, { cloth: 2, chemicals: 1 });
    const res4 = E.craft(grant, 'recipe:medkit', RANGER, { rng: () => 0.01 });
    expect(res4.savedMaterial).toBeUndefined();
    expect(res4.spent).toEqual({ cloth: 2, chemicals: 1 });

    // Without rng, no passive roll (deterministic pure function).
    const run2 = newRun('malcolm');
    setUpgrades(run2, RANGER, { workbench: 1 });
    setMaterials(run2, { cloth: 2, chemicals: 1 });
    const res5 = E.craft(run2, 'recipe:medkit', RANGER);
    expect(res5.savedMaterial).toBeUndefined();
    expect(res5.spent).toEqual({ cloth: 2, chemicals: 1 });
  });

  it('Malcolm passive prefers saving a material with quantity >= 2', () => {
    const run = newRun('malcolm');
    setUpgrades(run, RANGER, { workbench: 3 }); // trap: metal 2→1, wood 1, cloth 1
    setMaterials(run, { metal: 5, wood: 5, cloth: 5 });
    const res = E.craft(run, 'recipe:trap', RANGER, { rng: () => 0.05 });
    // At L3 trap cost is {metal:1, wood:1, cloth:1}; no qty>=2, so the first available material (metal) is saved.
    expect(res.savedMaterial).toBe('metal');
    expect(res.spent).toEqual({ wood: 1, cloth: 1 });

    const run2 = newRun('malcolm');
    setUpgrades(run2, RANGER, { workbench: 1 }); // medkit cost cloth 2, chem 1
    setMaterials(run2, { cloth: 5, chemicals: 5 });
    const res2 = E.craft(run2, 'recipe:medkit', RANGER, { rng: () => 0.05 });
    expect(res2.savedMaterial).toBe('cloth');
    expect(res2.spent).toEqual({ cloth: 1, chemicals: 1 });
  });

  it('craftOutputState reports current counts and caps', () => {
    const run = newRun('grant');
    expect(E.craftOutputState(run, 'recipe:medkit')).toEqual({ item: 'medkit', current: 1, cap: 3, full: false });
    expect(E.craftOutputState(run, 'recipe:syringe')).toEqual({ item: 'syringe', current: 2, cap: 2, full: true });
    setUpgrades(run, RANGER, { medical: 2 });
    expect(E.craftOutputState(run, 'recipe:syringe')).toEqual({ item: 'syringe', current: 2, cap: 3, full: false });
    expect(E.craftOutputState(run, 'recipe:trap')).toEqual({ item: 'trap', current: 0, cap: 3, full: false });
    expect(E.craftOutputState(run, 'recipe:part_light')).toEqual({ item: 'part_light', current: 0, cap: 9, full: false });
    expect(E.craftOutputState(run, 'recipe:nope')).toBeNull();
  });

  it('discountMaterialCost floors with a minimum of 1 and leaves zero entries out', () => {
    expect(E.discountMaterialCost({ cloth: 2, chemicals: 1, metal: 0 }, 0.15)).toEqual({ cloth: 1, chemicals: 1 });
    expect(E.discountMaterialCost({ wood: 4, metal: 3 }, 0.15)).toEqual({ wood: 3, metal: 2 });
    expect(E.discountMaterialCost({ cloth: 2, chemicals: 1 }, 0)).toEqual({ cloth: 2, chemicals: 1 });
    expect(E.discountMaterialCost({}, 0.15)).toEqual({});
  });
});

/* ========================================================================== */
/*  upgrades                                                                  */
/* ========================================================================== */

describe('upgrades', () => {
  it('upgradeCost returns raw materials + parts for the next level, empty when maxed', () => {
    const run = newRun('grant');
    expect(E.upgradeCost(run, RANGER, 'lights')).toEqual({
      materials: { metal: 2, electronics: 1 }, parts: {},
    });
    setUpgrades(run, RANGER, { lights: 1 });
    expect(E.upgradeCost(run, RANGER, 'lights')).toEqual({
      materials: { metal: 2, electronics: 2 }, parts: { part_light: 1 },
    });
    setUpgrades(run, RANGER, { lights: 2 });
    expect(E.upgradeCost(run, RANGER, 'lights')).toEqual({
      materials: { metal: 3, electronics: 2 }, parts: { part_light: 2 },
    });
    setUpgrades(run, RANGER, { lights: 3 });
    expect(E.upgradeCost(run, RANGER, 'lights')).toEqual({ materials: {}, parts: {} });

    setUpgrades(run, RANGER, { barricade: 1 });
    expect(E.upgradeCost(run, RANGER, 'barricade')).toEqual({
      materials: { wood: 3, metal: 2 }, parts: { part_barricade: 1 },
    });
    expect(E.upgradeCost(run, RANGER, 'medical')).toEqual({
      materials: { cloth: 2, chemicals: 2 }, parts: {},
    });
    expect(E.upgradeCost(run, RANGER, 'nonsense' as UpgradeId)).toEqual({ materials: {}, parts: {} });
  });

  it('applyUpgrade deducts materials and parts, increments level, and applies immediate derived state', () => {
    const run = newRun('grant');
    setUpgrades(run, RANGER, { barricade: 1 });
    // barricade L2 needs wood 3, metal 2, part_barricade 1.
    setMaterials(run, { wood: 3, metal: 4 });
    setItems(run, { part_barricade: 1 });
    const check = E.canUpgrade(run, RANGER, 'barricade');
    expect(check).toMatchObject({
      ok: true, cost: { materials: { wood: 3, metal: 2 }, parts: { part_barricade: 1 } },
      currentLevel: 1, nextLevel: 2, maxLevel: 3,
    });
    const res = E.applyUpgrade(run, RANGER, 'barricade');
    expect(res).toMatchObject({ ok: true, level: 2, previousLevel: 1, discountApplied: false });
    expect(run.bases[RANGER].upgrades.barricade).toBe(2);
    expect(run.materials.wood).toBe(0);
    expect(run.materials.metal).toBe(2);
    expect(run.inventory.part_barricade).toBe(0);
    expect(E.baseUpgradeLevel(run, RANGER, 'barricade')).toBe(2);
    expect(E.baseUpgradeLevel(run, SHED, 'barricade')).toBe(0);
  });

  it('canUpgrade fails cleanly: missing materials, missing parts, max level, unknown', () => {
    const run = newRun('grant');
    // lights L1 needs metal 2, electronics 1; start has metal 2, electronics 1 → affordable.
    expect(E.canUpgrade(run, RANGER, 'lights').ok).toBe(true);
    setMaterials(run, { metal: 1 });
    const noMat = E.canUpgrade(run, RANGER, 'lights');
    expect(noMat).toMatchObject({ ok: false, code: 'cost', reason: '材料不足' });
    expect(noMat.missingMaterials).toEqual([{ id: 'metal', need: 2, have: 1 }]);
    expect(noMat.missingParts).toEqual([]);

    // Add materials but lack the part for lights L2.
    setUpgrades(run, RANGER, { lights: 1 });
    setMaterials(run, { metal: 2, electronics: 2 });
    const noPart = E.canUpgrade(run, RANGER, 'lights');
    expect(noPart).toMatchObject({ ok: false, code: 'cost', reason: '部件不足' });
    expect(noPart.missingParts).toEqual([{ id: 'part_light', need: 1, have: 0 }]);

    // Both missing.
    setMaterials(run, { metal: 0, electronics: 0 });
    const both = E.canUpgrade(run, RANGER, 'lights');
    expect(both).toMatchObject({ ok: false, code: 'cost', reason: '材料与部件不足' });
    expect(both.missingMaterials?.length).toBe(2);
    expect(both.missingParts?.length).toBe(1);

    // Max level.
    setUpgrades(run, RANGER, { medical: 2 });
    expect(E.canUpgrade(run, RANGER, 'medical')).toMatchObject({
      ok: false, code: 'max', reason: '已达最高等级', currentLevel: 2, nextLevel: 2, maxLevel: 2,
      cost: { materials: {}, parts: {} },
    });
    // Unknown upgrade.
    expect(E.canUpgrade(run, RANGER, 'nonsense' as UpgradeId)).toMatchObject({
      ok: false, code: 'unknown', reason: '未知升级',
    });
  });

  it('failed applyUpgrade leaves state untouched and returns current level', () => {
    const run = newRun('grant');
    setMaterials(run, { metal: 0, electronics: 0 });
    const before = JSON.stringify({ m: run.materials });
    const res = E.applyUpgrade(run, RANGER, 'lights');
    expect(res).toMatchObject({ ok: false, code: 'cost', level: 0, previousLevel: 0 });
    expect(run.bases[RANGER].upgrades.lights ?? 0).toBe(0);
    expect(JSON.stringify({ m: run.materials })).toBe(before);
    // Maxed upgrade also fails.
    setUpgrades(run, RANGER, { medical: 2 });
    const maxed = E.applyUpgrade(run, RANGER, 'medical');
    expect(maxed).toMatchObject({ ok: false, code: 'max', level: 2, previousLevel: 2 });
    expect(run.bases[RANGER].upgrades.medical).toBe(2);
  });

  it('workbench L3 discounts upgrade materials (not parts) at that safehouse only', () => {
    const run = newRun('grant');
    setUpgrades(run, RANGER, { workbench: 3 });
    // lights L1: raw metal 2, electronics 1 → discounted metal 1, electronics 1.
    expect(E.upgradeCost(run, RANGER, 'lights')).toEqual({
      materials: { metal: 1, electronics: 1 }, parts: {},
    });
    expect(E.upgradeCost(run, SHED, 'lights')).toEqual({
      materials: { metal: 2, electronics: 1 }, parts: {},
    });
    // lights L2: raw metal 2, electronics 2, part_light 1 → discounted materials only.
    setUpgrades(run, RANGER, { lights: 1 });
    expect(E.upgradeCost(run, RANGER, 'lights')).toEqual({
      materials: { metal: 1, electronics: 1 }, parts: { part_light: 1 },
    });
    // barricade L3: raw wood 4, metal 3, part_barricade 2 → wood 3, metal 2, parts 2.
    setUpgrades(run, RANGER, { barricade: 2 });
    expect(E.upgradeCost(run, RANGER, 'barricade')).toEqual({
      materials: { wood: 3, metal: 2 }, parts: { part_barricade: 2 },
    });

    // Apply with discounted cost.
    setMaterials(run, { wood: 3, metal: 2, cloth: 5 });
    setItems(run, { part_barricade: 2 });
    const res = E.applyUpgrade(run, RANGER, 'barricade');
    expect(res).toMatchObject({ ok: true, level: 3, discountApplied: true });
    expect(run.materials.wood).toBe(0);
    expect(run.materials.metal).toBe(0);
    expect(run.inventory.part_barricade).toBe(0);
  });

  it('upgrading the workbench itself to L3 does not discount its own L3 purchase; later upgrades are discounted', () => {
    const run = newRun('grant');
    setUpgrades(run, RANGER, { workbench: 2 });
    setMaterials(run, { metal: 3, electronics: 3, chemicals: 1 });
    // Workbench L3 raw: metal 3, electronics 3, chemicals 1; no discount while at L2.
    expect(E.upgradeCost(run, RANGER, 'workbench')).toEqual({
      materials: { metal: 3, electronics: 3, chemicals: 1 }, parts: {},
    });
    const res = E.applyUpgrade(run, RANGER, 'workbench');
    expect(res).toMatchObject({ ok: true, level: 3, discountApplied: false });
    expect(run.materials.metal).toBe(0);
    expect(run.materials.electronics).toBe(0);
    expect(run.materials.chemicals).toBe(0);
    // Now upgrades are discounted at this safehouse.
    setMaterials(run, { cloth: 1, chemicals: 1 });
    expect(E.upgradeCost(run, RANGER, 'medical')).toEqual({
      materials: { cloth: 1, chemicals: 1 }, parts: {},
    });
  });

  it('medical L2 raises syringe cap to 3 in survival (does not auto-refill); hardcore stays 0', () => {
    const run = newRun('grant');
    expect(run.syringes).toBe(2);
    expect(run.syringeCap).toBe(2);
    setUpgrades(run, RANGER, { medical: 1 });
    setMaterials(run, { cloth: 3, chemicals: 3, metal: 1 });
    expect(E.canUpgrade(run, RANGER, 'medical')).toMatchObject({ ok: true, cost: { materials: { cloth: 3, chemicals: 3, metal: 1 }, parts: {} } });
    const res = E.applyUpgrade(run, RANGER, 'medical');
    expect(res).toMatchObject({ ok: true, level: 2, derived: { syringeCap: 3, syringes: 2 } });
    expect(run.syringeCap).toBe(3);
    expect(run.syringes).toBe(2); // not auto-filled; resupply/refillSyringes fills
    expect(E.medicalSyringeCap(run)).toBe(3);
    expect(E.medicalReviveBonus(run)).toBe(15);
    // Moving to ch2 (no ch2 medical) → cap back to 2; upgrades do not carry across chapters.
    run.chapter = 2;
    E.syncDerived(run);
    expect(run.syringeCap).toBe(2);
    expect(run.syringes).toBe(2);
    // A ch2 medical L2 raises the cap only while in ch2.
    setUpgrades(run, LOBBY, { medical: 2 });
    expect(E.medicalSyringeCap(run)).toBe(3);
    // Back in ch1 the ch2 medical upgrade does not count.
    run.chapter = 1;
    E.syncDerived(run);
    expect(run.syringeCap).toBe(3); // ch1-ranger medical L2 still active
    expect(run.syringes).toBe(2);
    // Refill helper tops up to the raised cap.
    expect(E.refillSyringes(run)).toBe(1);
    expect(run.syringes).toBe(3);

    const hc = newRun('grant', 'hardcore');
    setUpgrades(hc, RANGER, { medical: 2 });
    expect(hc.syringeCap).toBe(0);
    expect(hc.syringes).toBe(0);
    expect(E.medicalSyringeCap(hc)).toBe(0);
    expect(E.medicalReviveBonus(hc)).toBe(15); // revive bonus gate is medical L2, cap stays 0
  });

  it('syncDerived clamps all derived/consumable/ammo/player values and recomputes syringe cap', () => {
    const run = newRun('grant');
    setUpgrades(run, RANGER, { medical: 2 });
    run.syringeCap = 1; // stale
    run.syringes = 99;
    run.inventory.medkit = 9;
    run.inventory.battery = 9;
    run.inventory.trap = 9;
    run.inventory.part_light = 20;
    run.reserve.ammo_pistol = 500;
    run.materials.metal = -5;
    run.player.hp = 500;
    run.player.stamina = -10;
    run.player.battery = 250;
    const derived = E.syncDerived(run);
    expect(derived).toEqual({ syringeCap: 3, syringes: 3 });
    expect(run.syringeCap).toBe(3);
    expect(run.syringes).toBe(3);
    expect(run.inventory.medkit).toBe(3);
    expect(run.inventory.battery).toBe(4);
    expect(run.inventory.trap).toBe(3);
    expect(run.inventory.part_light).toBe(9);
    expect(run.reserve.ammo_pistol).toBe(72);
    expect(run.materials.metal).toBe(0);
    expect(run.player.hp).toBe(100);
    expect(run.player.stamina).toBe(0);
    expect(run.player.battery).toBe(100);
  });

  it('all upgrade ids have a cost for every level and can be bought through applyUpgrade', () => {
    expect(UPGRADE_IDS.length).toBe(7);
    for (const id of UPGRADE_IDS) {
      const run = newRun('grant');
      setMaterials(run, { electronics: 99, metal: 99, cloth: 99, chemicals: 99, wood: 99 });
      setItems(run, { part_barricade: 9, part_light: 9 });
      expect(UPGRADES[id].levels.length).toBe(UPGRADE_MAX_LEVEL[id]);
      for (let lvl = 1; lvl <= UPGRADE_MAX_LEVEL[id]; lvl++) {
        const check = E.canUpgrade(run, RANGER, id);
        expect(check.ok, `${id} L${lvl}`).toBe(true);
        expect(check.nextLevel).toBe(lvl);
        const res = E.applyUpgrade(run, RANGER, id);
        expect(res.ok, `${id} L${lvl}`).toBe(true);
        expect(E.baseUpgradeLevel(run, RANGER, id)).toBe(lvl);
      }
      expect(E.canUpgrade(run, RANGER, id)).toMatchObject({ ok: false, code: 'max' });
    }
  });
});

/* ========================================================================== */
/*  base effect getters                                                       */
/* ========================================================================== */

describe('base effect getters', () => {
  it('baseUpgradeLevel clamps and defaults missing bases to 0', () => {
    const run = newRun('grant');
    expect(E.baseUpgradeLevel(run, RANGER, 'lights')).toBe(0);
    expect(E.baseUpgradeLevel(run, 'missing-house', 'lights')).toBe(0);
    run.bases[RANGER].upgrades.lights = 99;
    expect(E.baseUpgradeLevel(run, RANGER, 'lights')).toBe(3);
    run.bases[RANGER].upgrades.lights = -2;
    expect(E.baseUpgradeLevel(run, RANGER, 'lights')).toBe(0);
  });

  it('safehouseLightRadius: 0 / 520 / 676 / 811.2', () => {
    const run = newRun('grant');
    expect(E.safehouseLightRadius(run, RANGER)).toBe(0);
    setUpgrades(run, RANGER, { lights: 1 });
    expect(E.safehouseLightRadius(run, RANGER)).toBe(520);
    setUpgrades(run, RANGER, { lights: 2 });
    expect(E.safehouseLightRadius(run, RANGER)).toBe(676);
    setUpgrades(run, RANGER, { lights: 3 });
    expect(E.safehouseLightRadius(run, RANGER)).toBeCloseTo(811.2, 5);
    expect(E.safehouseLightRadius(run, SHED)).toBe(0);
  });

  it('nightVisionRadiusMul applies lights L3 only within the current chapter', () => {
    const run = newRun('grant');
    expect(E.nightVisionRadiusMul(run)).toBe(1);
    setUpgrades(run, RANGER, { lights: 2 });
    expect(E.nightVisionRadiusMul(run)).toBe(1);
    setUpgrades(run, SHED, { lights: 3 });
    expect(E.nightVisionRadiusMul(run)).toBe(1.15);
    // Ch2 base does not count while run.chapter is 1.
    const run2 = newRun('grant');
    setUpgrades(run2, LOBBY, { lights: 3 });
    expect(E.nightVisionRadiusMul(run2)).toBe(1);
    run2.chapter = 2;
    expect(E.nightVisionRadiusMul(run2)).toBe(1.15);
    expect(E.lightsNestMarkers(run2)).toBe(true);
  });

  it('lightsNestMarkers is true from lights L2 in the current chapter', () => {
    const run = newRun('grant');
    expect(E.lightsNestMarkers(run)).toBe(false);
    setUpgrades(run, RANGER, { lights: 1 });
    expect(E.lightsNestMarkers(run)).toBe(false);
    setUpgrades(run, RANGER, { lights: 2 });
    expect(E.lightsNestMarkers(run)).toBe(true);
  });

  it('radioIntelLevel / trexCompassEnabled use the strongest radio in the current chapter', () => {
    const run = newRun('grant');
    expect(E.radioIntelLevel(run)).toBe(0);
    expect(E.trexCompassEnabled(run)).toBe(false);
    setUpgrades(run, RANGER, { radio: 1 });
    expect(E.radioIntelLevel(run)).toBe(1);
    setUpgrades(run, SHED, { radio: 2 });
    expect(E.radioIntelLevel(run)).toBe(2);
    expect(E.trexCompassEnabled(run)).toBe(false);
    setUpgrades(run, SHED, { radio: 3 });
    expect(E.radioIntelLevel(run)).toBe(3);
    expect(E.trexCompassEnabled(run)).toBe(true);
  });

  it('dinoSlowNearSafehouse / dinoSlowRadius: 0.35 within 360 from barricade L2', () => {
    const run = newRun('grant');
    expect(E.dinoSlowNearSafehouse(run, RANGER)).toBe(0);
    expect(E.dinoSlowRadius(run, RANGER)).toBe(0);
    setUpgrades(run, RANGER, { barricade: 1 });
    expect(E.dinoSlowNearSafehouse(run, RANGER)).toBe(0);
    setUpgrades(run, RANGER, { barricade: 2 });
    expect(E.dinoSlowNearSafehouse(run, RANGER)).toBe(0.35);
    expect(E.dinoSlowRadius(run, RANGER)).toBe(360);
    expect(E.dinoSlowNearSafehouse(run, SHED)).toBe(0);
  });

  it('barricadeResupplyBonus is 1 only at barricade L3', () => {
    const run = newRun('grant');
    expect(E.barricadeResupplyBonus(run, RANGER)).toBe(0);
    setUpgrades(run, RANGER, { barricade: 2 });
    expect(E.barricadeResupplyBonus(run, RANGER)).toBe(0);
    setUpgrades(run, RANGER, { barricade: 3 });
    expect(E.barricadeResupplyBonus(run, RANGER)).toBe(1);
    expect(E.barricadeResupplyBonus(run, SHED)).toBe(0);
  });

  it('storageResupply: L1 +1 pack; L2 +2 packs, +1 medkit, +2 materials', () => {
    const run = newRun('grant');
    expect(E.storageResupply(run, RANGER)).toEqual({ ammoPacks: 0, medkits: 0, materials: {}, level: 0 });
    setUpgrades(run, RANGER, { storage: 1 });
    expect(E.storageResupply(run, RANGER)).toEqual({ ammoPacks: 1, medkits: 0, materials: {}, level: 1 });
    setUpgrades(run, RANGER, { storage: 2 });
    expect(E.storageResupply(run, RANGER)).toEqual({
      ammoPacks: 2, medkits: 1, materials: { metal: 1, cloth: 1 }, level: 2,
    });
  });

  it('medicalResupplyMedkits is 1 at medical L1+', () => {
    const run = newRun('grant');
    expect(E.medicalResupplyMedkits(run, RANGER)).toBe(0);
    setUpgrades(run, RANGER, { medical: 1 });
    expect(E.medicalResupplyMedkits(run, RANGER)).toBe(1);
  });

  it('bedCanWait requires bed L2; bedRestHp requires bed L1 (+15 with medical L1)', () => {
    const run = newRun('grant');
    expect(E.bedCanWait(run, RANGER)).toBe(false);
    expect(E.bedRestHp(run, RANGER)).toBe(0);
    setUpgrades(run, RANGER, { bed: 1 });
    expect(E.bedCanWait(run, RANGER)).toBe(false);
    expect(E.bedRestHp(run, RANGER)).toBe(30);
    setUpgrades(run, RANGER, { bed: 1, medical: 1 });
    expect(E.bedRestHp(run, RANGER)).toBe(45);
    setUpgrades(run, RANGER, { bed: 2 });
    expect(E.bedCanWait(run, RANGER)).toBe(true);
    expect(E.bedCanWait(run, SHED)).toBe(false);
  });

  it('restEffect: bed L1 required, restores 30 (+15 medical L1) HP and refills stamina', () => {
    const run = newRun('grant');
    run.player.hp = 40;
    run.player.stamina = 10;
    const noBed = E.restEffect(run, RANGER);
    expect(noBed).toMatchObject({ canRest: false, hpGain: 0, staminaGain: 0, reason: '需要床铺 L1', code: 'no-bed' });
    setUpgrades(run, RANGER, { bed: 1 });
    const eff = E.restEffect(run, RANGER);
    expect(eff).toMatchObject({ canRest: true, hpGain: 30, staminaGain: 90, autoSave: true, hpAmount: 30 });
    // Medical L1 at the same safehouse adds +15 HP.
    setUpgrades(run, RANGER, { bed: 1, medical: 1 });
    run.player.hp = 40;
    run.player.stamina = 100;
    const eff2 = E.restEffect(run, RANGER);
    expect(eff2).toMatchObject({ canRest: true, hpGain: 45, staminaGain: 0, autoSave: true, hpAmount: 45 });
    // Clamped to max HP.
    run.player.hp = 90;
    expect(E.restEffect(run, RANGER).hpGain).toBe(10);
    // Medical L1 at a DIFFERENT safehouse does not add HP here.
    run.bases[RANGER].upgrades = { bed: 1 };
    run.bases[SHED].upgrades = { medical: 1 };
    run.player.hp = 40;
    expect(E.restEffect(run, RANGER).hpGain).toBe(30);
  });

  it('applyRest mutates hp/stamina and refuses without a bed', () => {
    const run = newRun('grant');
    run.player.hp = 40;
    run.player.stamina = 10;
    const fail = E.applyRest(run, RANGER);
    expect(fail.ok).toBe(false);
    expect(run.player.hp).toBe(40);
    setUpgrades(run, RANGER, { bed: 1 });
    const ok = E.applyRest(run, RANGER);
    expect(ok).toMatchObject({ ok: true, hpGain: 30, staminaGain: 90, hp: 70, stamina: 100, autoSave: true });
    expect(run.player.hp).toBe(70);
    expect(run.player.stamina).toBe(100);
  });

  it('upgradeEffect / upgradeNextEffect mirror UPGRADES level text', () => {
    const run = newRun('grant');
    expect(E.upgradeEffect(run, RANGER, 'workbench')).toBeUndefined();
    expect(E.upgradeNextEffect(run, RANGER, 'workbench')).toBe(UPGRADES.workbench.levels[0].effect);
    setUpgrades(run, RANGER, { workbench: 2 });
    expect(E.upgradeEffect(run, RANGER, 'workbench')).toBe(UPGRADES.workbench.levels[1].effect);
    expect(E.upgradeNextEffect(run, RANGER, 'workbench')).toBe(UPGRADES.workbench.levels[2].effect);
    setUpgrades(run, RANGER, { workbench: 3 });
    expect(E.upgradeEffect(run, RANGER, 'workbench')).toBe(UPGRADES.workbench.levels[2].effect);
    expect(E.upgradeNextEffect(run, RANGER, 'workbench')).toBeUndefined();
    expect(E.upgradeEffect(run, RANGER, 'nonsense' as UpgradeId)).toBeUndefined();
  });

  it('baseEffects aggregates everything for a safehouse', () => {
    const run = newRun('grant');
    setUpgrades(run, RANGER, {
      lights: 3, barricade: 2, medical: 2, workbench: 3, storage: 2, radio: 3, bed: 2,
    });
    const eff = E.baseEffects(run, RANGER);
    expect(eff).toMatchObject({
      safehouseId: RANGER,
      workbenchLevel: 3,
      workbenchDiscount: 0.15,
      canSave: true,
      canRest: true,
      restHp: 45,
      restStamina: 100,
      bedCanWait: true,
      safehouseLightRadius: 811.2,
      lightsNestMarkers: true,
      nightVisionRadiusMul: 1.15,
      dinoSlow: 0.35,
      dinoSlowRadius: 360,
      radioIntelLevel: 3,
      trexCompass: true,
      medicalSyringeCap: 3,
      medicalReviveBonusHp: 15,
      resupplyAmmoPacks: 3,
      resupplyMedkits: 2,
      resupplyMaterials: { metal: 2, wood: 1, cloth: 1 },
      campAttackResupplyProtected: true,
      campAttackRepulseBonus: 0,
    });
    expect(eff.levels).toEqual({
      lights: 3, barricade: 2, medical: 2, workbench: 3, storage: 2, radio: 3, bed: 2,
    });
    const bare = E.baseEffects(run, SHED);
    expect(bare).toMatchObject({
      canRest: false, restHp: 0, restStamina: 0, bedCanWait: false, safehouseLightRadius: 0,
      dinoSlow: 0, resupplyAmmoPacks: 1, resupplyMedkits: 0,
      resupplyMaterials: { metal: 1, wood: 1 }, campAttackResupplyProtected: false,
      campAttackRepulseBonus: 0,
    });
  });

  it('applyBaseBonuses syncs derived state and reports current-chapter global bonuses', () => {
    const run = newRun('grant');
    setUpgrades(run, SHED, { lights: 3, radio: 3, barricade: 1 });
    setUpgrades(run, LOBBY, { medical: 2, barricade: 3 }); // other chapter → ignored
    run.syringeCap = 2;
    const bonuses = E.applyBaseBonuses(run);
    expect(bonuses).toEqual({
      syringeCap: 2,
      syringes: 2,
      medicalReviveBonusHp: 0,
      nightVisionRadiusMul: 1.15,
      radioIntelLevel: 3,
      lightsNestMarkers: true,
      trexCompass: true,
      dinoSlow: 0,
      campAttackResupplyProtected: true,
      campAttackRepulseBonus: false,
    });
    // Move to chapter 2: ch2 bonuses now apply.
    run.chapter = 2;
    const ch2 = E.applyBaseBonuses(run);
    expect(ch2.syringeCap).toBe(3);
    expect(ch2.medicalReviveBonusHp).toBe(15);
    expect(ch2.nightVisionRadiusMul).toBe(1);
    expect(ch2.campAttackRepulseBonus).toBe(true);
    // Ch2 lobby has barricade L3 → counts as L2+ for dino slow too.
    expect(ch2.dinoSlow).toBe(0.35);
    // Barricade L1 protection is chapter-local: ch2 has barricade L3 so protected; verify a bare ch2 run reports false.
    const bare = newRun('grant', 'survival', 2);
    const bareBonuses = E.applyBaseBonuses(bare);
    expect(bareBonuses.campAttackResupplyProtected).toBe(false);
    expect(bareBonuses.campAttackRepulseBonus).toBe(false);
    expect(bareBonuses.dinoSlow).toBe(0);
  });

  it('chapterSafehouseIds / currentChapterSafehouseIds map canonical ids', () => {
    expect(E.chapterSafehouseIds(1)).toEqual(['ch1-ranger', 'ch1-shed']);
    expect(E.chapterSafehouseIds(2)).toEqual(['ch2-lobby', 'ch2-security']);
    expect(E.chapterSafehouseIds(3)).toEqual(['ch3-lure', 'ch3-dock']);
    const run = newRun('grant', 'survival', 2);
    expect(E.currentChapterSafehouseIds(run)).toEqual(['ch2-lobby', 'ch2-security']);
  });

  it('ensureBase creates a missing base lazily', () => {
    const run = newRun('grant');
    const base = E.ensureBase(run, 'custom-house');
    expect(base).toEqual({ upgrades: {}, resupplyCount: 0, visited: false });
    expect(run.bases['custom-house']).toBe(base);
    expect(E.ensureBase(run, 'custom-house')).toBe(base);
  });
});

/* ========================================================================== */
/*  quest rewards                                                             */
/* ========================================================================== */

describe('applyQuestRewards', () => {
  it('applies materials, ammo, items, weapons, blueprints and logs and reports actual gains', () => {
    const run = newRun('grant');
    const rewards: QuestRewards = {
      materials: { metal: 2, cloth: 1 },
      ammo: { ammo_pistol: 12, ammo_shotgun: 5 },
      items: { medkit: 2, battery: 1, decoy: 1 },
      weapons: ['shotgun'],
      blueprints: ['recipe:trap'],
      logs: ['log:ch1:1'],
    };
    const sum = E.applyQuestRewards(run, rewards);
    expect(sum.weapons).toHaveLength(1);
    expect(sum.weapons[0]).toMatchObject({ id: 'shotgun', slot: 'primary2' });
    expect(sum.ammo).toEqual({ ammo_pistol: 12, ammo_shotgun: 5 });
    expect(sum.items).toEqual({ medkit: 2, battery: 1, decoy: 1 });
    expect(sum.materials).toEqual({ metal: 2, cloth: 1 });
    expect(sum.blueprints).toEqual(['recipe:trap']);
    expect(sum.logs).toEqual(['log:ch1:1']);
    expect(sum.capped).toEqual([]);
    // Run state.
    expect(run.weapons.primary2).toEqual({ id: 'shotgun', mag: 5 });
    expect(run.reserve.ammo_pistol).toBe(48);
    expect(run.reserve.ammo_shotgun).toBe(5);
    expect(run.inventory.medkit).toBe(3);
    expect(run.inventory.battery).toBe(2);
    expect(run.inventory.decoy).toBe(1);
    expect(run.materials.metal).toBe(4);
    expect(run.materials.cloth).toBe(2);
    expect(run.blueprints).toEqual(['recipe:trap']);
    expect(run.logs).toEqual(['log:ch1:1']);
  });

  it('caps rewards: medkit at 3, ammo at reserveMax; reports capped ids', () => {
    const run = newRun('grant'); // medkit 1, pistol reserve 36
    setItems(run, { medkit: 3 });
    run.reserve.ammo_pistol = 70;
    const sum = E.applyQuestRewards(run, {
      items: { medkit: 2 },
      ammo: { ammo_pistol: 10, ammo_rifle: 5 },
      materials: { wood: 1 },
    });
    expect(sum.items).toEqual({});
    expect(sum.ammo).toEqual({ ammo_pistol: 2, ammo_rifle: 5 });
    expect(sum.materials).toEqual({ wood: 1 });
    expect(sum.capped).toEqual(['ammo_pistol', 'medkit']);
    expect(run.inventory.medkit).toBe(3);
    expect(run.reserve.ammo_pistol).toBe(72);
    expect(run.reserve.ammo_rifle).toBe(5);
    expect(run.materials.wood).toBe(2);
  });

  it('deduplicates blueprints/logs on repeat rewards and reports duplicates for owned weapons', () => {
    const run = newRun('grant');
    const rewards: QuestRewards = {
      blueprints: ['recipe:syringe'], logs: ['log:ch1:2'], weapons: ['pistol'],
    };
    const first = E.applyQuestRewards(run, rewards);
    expect(first.blueprints).toEqual(['recipe:syringe']);
    expect(first.logs).toEqual(['log:ch1:2']);
    // Grant's pistol is already full → nothing gained → capped.
    expect(first.weapons[0]).toMatchObject({ id: 'pistol', alreadyOwned: true });
    expect(first.capped).toEqual(['pistol']);
    const second = E.applyQuestRewards(run, rewards);
    expect(second.blueprints).toEqual([]);
    expect(second.logs).toEqual([]);
    expect(second.capped).toEqual(['pistol']);
    expect(run.blueprints).toEqual(['recipe:syringe']);
    expect(run.logs).toEqual(['log:ch1:2']);
  });

  it('routes emergency syringes in item rewards to run.syringes (defensive) and handles empty rewards', () => {
    const run = newRun('grant');
    run.syringes = 1;
    const raw = { items: { emergency_syringe: 5 } } as unknown as QuestRewards;
    const sum = E.applyQuestRewards(run, raw);
    expect(sum.syringes).toBe(1);
    expect(run.syringes).toBe(2);
    expect(sum.capped).toEqual(['syringe']);
    const empty = E.applyQuestRewards(run, {});
    expect(empty).toEqual({
      weapons: [], ammo: {}, items: {}, syringes: 0, materials: {}, blueprints: [], logs: [], capped: [],
    });
    expect(E.applyQuestRewards(run, undefined).weapons).toEqual([]);
  });

  it('weapon rewards fill empty primary2 then replace the active primary', () => {
    const run = newRun('grant');
    E.applyQuestRewards(run, { weapons: ['shotgun'] });
    expect(run.weapons.primary2).toEqual({ id: 'shotgun', mag: 5 });
    const res = E.applyQuestRewards(run, { weapons: ['rifle'] });
    expect(res.weapons[0]).toMatchObject({ slot: 'primary1', replaced: 'pistol' });
    expect(run.weapons.primary1).toEqual({ id: 'rifle', mag: 5 });
    expect(run.weapons.primary2).toEqual({ id: 'shotgun', mag: 5 });
  });
});

/* ========================================================================== */
/*  resupply                                                                  */
/* ========================================================================== */

describe('resupply', () => {
  it('base plan with no upgrades: 1 ammo pack for carried weapons, battery, base materials, syringe refill', () => {
    const run = newRun('grant'); // pistol 36/72, battery 1/4, medkit 1/3, syringes 2/2
    run.syringes = 0;
    const plan = E.resupplyPlan(run, RANGER);
    expect(plan).toMatchObject({
      safehouseId: RANGER, key: '1:day', alreadyResupplied: false, available: true, ammoPacks: 1,
      ammo: { ammo_pistol: 12 }, items: { battery: 1 }, materials: { metal: 1, wood: 1 }, syringes: 2,
    });
    expect(plan.items.medkit).toBeUndefined(); // medical L1 not built
    expect(E.isResupplied(run, RANGER)).toBe(false);
  });

  it('applyResupply adds everything, marks the phase key and refuses a second time', () => {
    const run = newRun('grant');
    run.syringes = 0;
    const res = E.applyResupply(run, RANGER);
    expect(res.ok).toBe(true);
    expect(res.key).toBe('1:day');
    expect(res.resupplyCount).toBe(1);
    expect(res.applied).toEqual({
      ammo: { ammo_pistol: 12 },
      items: { battery: 1 },
      materials: { metal: 1, wood: 1 },
      syringes: 2,
    });
    expect(run.reserve.ammo_pistol).toBe(48);
    expect(run.inventory.battery).toBe(2);
    expect(run.materials.metal).toBe(3);
    expect(run.materials.wood).toBe(2);
    expect(run.syringes).toBe(2);
    expect(run.bases[RANGER].resupplyDay).toBe('1:day');
    expect(run.bases[RANGER].resupplyCount).toBe(1);
    expect(run.bases[RANGER].visited).toBe(true);
    expect(E.isResupplied(run, RANGER)).toBe(true);

    // Second attempt in the same phase fails and changes nothing.
    const again = E.applyResupply(run, RANGER);
    expect(again).toMatchObject({ ok: false, code: 'already-resupplied', reason: '已补给' });
    expect(again.applied).toEqual({ ammo: {}, items: {}, materials: {}, syringes: 0 });
    expect(run.reserve.ammo_pistol).toBe(48);
    expect(run.bases[RANGER].resupplyCount).toBe(1);
    // Plan reflects availability.
    expect(E.resupplyPlan(run, RANGER)).toMatchObject({ alreadyResupplied: true, available: false, code: 'already-resupplied' });
  });

  it('refreshes when the phase changes or the chapter changes', () => {
    const run = newRun('grant');
    E.applyResupply(run, RANGER);
    expect(E.isResupplied(run, RANGER)).toBe(true);
    run.phase = 'dusk';
    expect(E.isResupplied(run, RANGER)).toBe(false);
    const second = E.applyResupply(run, RANGER);
    expect(second.ok).toBe(true);
    expect(second.key).toBe('1:dusk');
    expect(run.reserve.ammo_pistol).toBe(60); // 36+12+12
    expect(run.bases[RANGER].resupplyCount).toBe(1);
    // Next chapter: new key, refreshed.
    run.chapter = 2;
    run.phase = 'night';
    expect(E.resupplyKey(run)).toBe('2:night');
    expect(E.isResupplied(run, RANGER)).toBe(false);
  });

  it('each safehouse has its own resupply allowance', () => {
    const run = newRun('grant');
    expect(E.applyResupply(run, RANGER).ok).toBe(true);
    expect(E.isResupplied(run, RANGER)).toBe(true);
    expect(E.isResupplied(run, SHED)).toBe(false);
    expect(E.applyResupply(run, SHED).ok).toBe(true);
    expect(run.reserve.ammo_pistol).toBe(60);
    expect(run.bases[SHED].resupplyDay).toBe('1:day');
  });

  it('supports a custom visit key (once per visit) and stores it in resupplyDay', () => {
    const run = newRun('grant');
    const opts = { key: '1:day:visit-1' };
    expect(E.isResupplied(run, RANGER, opts)).toBe(false);
    expect(E.applyResupply(run, RANGER, opts).ok).toBe(true);
    expect(run.bases[RANGER].resupplyDay).toBe('1:day:visit-1');
    expect(E.isResupplied(run, RANGER, opts)).toBe(true);
    expect(E.isResupplied(run, RANGER)).toBe(false); // default phase key differs
    const nextVisit = { key: '1:day:visit-2' };
    expect(E.applyResupply(run, RANGER, nextVisit).ok).toBe(true);
    expect(run.bases[RANGER].resupplyCount).toBe(1);
  });

  it('only supplies ammo for weapons the player carries', () => {
    // Grant: pistol only → no shotgun/rifle/tranq/flare ammo.
    const grant = newRun('grant');
    expect(E.resupplyPlan(grant, RANGER).ammo).toEqual({ ammo_pistol: 12 });
    // Muldoon: rifle + pistol.
    const muldoon = newRun('muldoon');
    expect(E.resupplyPlan(muldoon, RANGER).ammo).toEqual({ ammo_rifle: 5, ammo_pistol: 12 });
    // Malcolm: flare + pistol.
    const malcolm = newRun('malcolm');
    expect(E.resupplyPlan(malcolm, RANGER).ammo).toEqual({ ammo_flare: 1, ammo_pistol: 12 });
    // Grant picks up a shotgun → shotgun ammo appears in the plan.
    E.grantWeapon(grant, 'shotgun');
    expect(E.resupplyPlan(grant, RANGER).ammo).toEqual({ ammo_pistol: 12, ammo_shotgun: 5 });
  });

  it('medical L1 adds 1 medkit; storage L1/L2 and barricade L3 add ammo packs; storage L2 adds materials+medkit', () => {
    // medical L1 only.
    const med = newRun('grant');
    setUpgrades(med, RANGER, { medical: 1 });
    const medPlan = E.resupplyPlan(med, RANGER);
    expect(medPlan.items.medkit).toBe(1);
    expect(medPlan.ammoPacks).toBe(1);
    expect(medPlan.items.battery).toBe(1);

    // storage L1 only: +1 pack (total 2), no medkit, base materials only.
    const st1 = newRun('grant');
    setUpgrades(st1, RANGER, { storage: 1 });
    const p1 = E.resupplyPlan(st1, RANGER);
    expect(p1.ammoPacks).toBe(2);
    expect(p1.ammo.ammo_pistol).toBe(24);
    expect(p1.items.medkit).toBeUndefined();
    expect(p1.materials).toEqual({ metal: 1, wood: 1 });

    // storage L2 only: 3 packs, +1 medkit, base +2 materials.
    const st2 = newRun('grant');
    setUpgrades(st2, RANGER, { storage: 2 });
    const p2 = E.resupplyPlan(st2, RANGER);
    expect(p2.ammoPacks).toBe(3);
    expect(p2.ammo.ammo_pistol).toBe(36);
    expect(p2.items.medkit).toBe(1);
    expect(p2.materials).toEqual({ metal: 2, wood: 1, cloth: 1 });

    // barricade L3 only: +1 pack (total 2); no medkit.
    const bar = newRun('grant');
    setUpgrades(bar, RANGER, { barricade: 3 });
    const p3 = E.resupplyPlan(bar, RANGER);
    expect(p3.ammoPacks).toBe(2);
    expect(p3.items.medkit).toBeUndefined();
    expect(p3.materials).toEqual({ metal: 1, wood: 1 });

    // All together: 1 + storage 2 + barricade 1 = 4 packs; medkits 1 (medical) + 1 (storage) = 2.
    const all = newRun('grant');
    setUpgrades(all, RANGER, { medical: 1, storage: 2, barricade: 3 });
    const pAll = E.resupplyPlan(all, RANGER);
    expect(pAll.ammoPacks).toBe(4);
    expect(pAll.ammo.ammo_pistol).toBe(36); // 4×12=48 requested, clamped to reserve room (72-36=36)
    expect(pAll.items.medkit).toBe(2);
    expect(pAll.items.battery).toBe(1);
    expect(pAll.materials).toEqual({ metal: 2, wood: 1, cloth: 1 });
  });

  it('upgrades at other safehouses do not affect this safehouse resupply', () => {
    const run = newRun('grant');
    setUpgrades(run, SHED, { medical: 1, storage: 2, barricade: 3 });
    const plan = E.resupplyPlan(run, RANGER);
    expect(plan.ammoPacks).toBe(1);
    expect(plan.items.medkit).toBeUndefined();
    expect(plan.materials).toEqual({ metal: 1, wood: 1 });
  });

  it('clamps plan amounts to ammo/medkit/battery caps', () => {
    const run = newRun('grant');
    setUpgrades(run, RANGER, { medical: 1, storage: 2, barricade: 3 });
    run.reserve.ammo_pistol = 66; // room for 6
    setItems(run, { medkit: 2, battery: 4 }); // room for 1 medkit; battery full
    const plan = E.resupplyPlan(run, RANGER);
    expect(plan.ammo).toEqual({ ammo_pistol: 6 });
    expect(plan.items).toEqual({ medkit: 1 });
    expect(plan.ammoPacks).toBe(4); // pack count is still reported
    const res = E.applyResupply(run, RANGER);
    expect(res.applied.ammo).toEqual({ ammo_pistol: 6 });
    expect(res.applied.items).toEqual({ medkit: 1 });
    expect(run.reserve.ammo_pistol).toBe(72);
    expect(run.inventory.medkit).toBe(3);
    expect(run.inventory.battery).toBe(4);
  });

  it('fully capped resupply still consumes the allowance (nothing to add)', () => {
    const run = newRun('grant');
    run.reserve.ammo_pistol = 72;
    setItems(run, { battery: 4 });
    run.syringes = 2; // at cap
    const plan = E.resupplyPlan(run, RANGER);
    expect(plan.ammo).toEqual({});
    expect(plan.items).toEqual({});
    expect(plan.syringes).toBe(0);
    expect(plan.materials).toEqual({ metal: 1, wood: 1 }); // materials are uncapped
    const res = E.applyResupply(run, RANGER);
    expect(res.ok).toBe(true);
    expect(res.applied.materials).toEqual({ metal: 1, wood: 1 });
    expect(E.isResupplied(run, RANGER)).toBe(true);
  });

  it('hardcore resupply never adds syringes (cap 0)', () => {
    const run = newRun('grant', 'hardcore');
    const plan = E.resupplyPlan(run, RANGER);
    expect(plan.syringes).toBe(0);
    const res = E.applyResupply(run, RANGER);
    expect(res.applied.syringes).toBe(0);
    expect(run.syringes).toBe(0);
  });

  it('medical L2 refills syringes to the raised cap of 3', () => {
    const run = newRun('grant');
    setUpgrades(run, RANGER, { medical: 2 });
    run.syringes = 1;
    expect(run.syringeCap).toBe(3);
    const res = E.applyResupply(run, RANGER);
    expect(res.applied.syringes).toBe(2);
    expect(run.syringes).toBe(3);
  });

  it('applyResupply syncs derived state before computing amounts (stale caps are corrected)', () => {
    const run = newRun('grant');
    setUpgrades(run, RANGER, { medical: 2 });
    run.syringeCap = 2; // stale
    run.syringes = 2;
    expect(E.resupplyPlan(run, RANGER).syringes).toBe(1); // derived cap is 3
    const res = E.applyResupply(run, RANGER);
    expect(res.ok).toBe(true);
    expect(run.syringeCap).toBe(3);
    expect(run.syringes).toBe(3);
  });

  it('resupply materials reach the player inventory (uncapped accumulation across phases)', () => {
    const run = newRun('grant'); // metal 2, wood 1
    E.applyResupply(run, RANGER);
    expect(run.materials.metal).toBe(3);
    expect(run.materials.wood).toBe(2);
    run.phase = 'dusk';
    E.applyResupply(run, RANGER);
    expect(run.materials.metal).toBe(4);
    expect(run.materials.wood).toBe(3);
  });
});

/* ========================================================================== */
/*  ending / stats helpers                                                    */
/* ========================================================================== */

describe('endingTier / endingNodeProgress / formatPlayTime / rescueCount', () => {
  it('endingTier is dawn only when all three nodes of the run character are complete', () => {
    const run = newRun('grant');
    expect(E.endingTier(run)).toBe('survivor');
    run.nodes = [nodeId('grant', 1), nodeId('grant', 2)];
    expect(E.endingTier(run)).toBe('survivor');
    run.nodes.push(nodeId('grant', 3));
    expect(E.endingTier(run)).toBe('dawn');
  });

  it('other characters’ nodes do not count toward the ending tier', () => {
    const run = newRun('grant');
    run.nodes = [nodeId('sattler', 1), nodeId('sattler', 2), nodeId('sattler', 3)];
    expect(E.endingTier(run)).toBe('survivor');
    run.nodes.push(nodeId('grant', 1), nodeId('grant', 2), nodeId('grant', 3));
    expect(E.endingTier(run)).toBe('dawn');
  });

  it('each character has their own node ids', () => {
    for (const char of ['grant', 'sattler', 'malcolm', 'muldoon'] as CharacterId[]) {
      const run = newRun(char);
      run.nodes = [nodeId(char, 1), nodeId(char, 2), nodeId(char, 3)];
      expect(E.endingTier(run), char).toBe('dawn');
    }
  });

  it('endingNodeProgress reports done/total/missing and tier', () => {
    const run = newRun('malcolm');
    expect(E.endingNodeProgress(run)).toEqual({
      done: 0, total: 3, missing: ['node:malcolm:1', 'node:malcolm:2', 'node:malcolm:3'], tier: 'survivor',
    });
    run.nodes = [nodeId('malcolm', 2), 'archive:ch1-1', 'node:grant:1'];
    expect(E.endingNodeProgress(run)).toEqual({
      done: 1, total: 3, missing: ['node:malcolm:1', 'node:malcolm:3'], tier: 'survivor',
    });
    run.nodes.push(nodeId('malcolm', 1), nodeId('malcolm', 3));
    expect(E.endingNodeProgress(run).tier).toBe('dawn');
    expect(E.endingNodeProgress(run).missing).toEqual([]);
  });

  it('formatPlayTime formats MM:SS under an hour and H:MM:SS at/over an hour', () => {
    expect(E.formatPlayTime(0)).toBe('00:00');
    expect(E.formatPlayTime(9)).toBe('00:09');
    expect(E.formatPlayTime(59)).toBe('00:59');
    expect(E.formatPlayTime(60)).toBe('01:00');
    expect(E.formatPlayTime(61)).toBe('01:01');
    expect(E.formatPlayTime(45.9)).toBe('00:45');
    expect(E.formatPlayTime(3599)).toBe('59:59');
    expect(E.formatPlayTime(3600)).toBe('1:00:00');
    expect(E.formatPlayTime(3661)).toBe('1:01:01');
    expect(E.formatPlayTime(7325)).toBe('2:02:05');
    expect(E.formatPlayTime(-5)).toBe('00:00');
    expect(E.formatPlayTime(Number.NaN)).toBe('00:00');
  });

  it('rescueCount counts only rescued NPCs', () => {
    const run = newRun('grant');
    expect(E.rescueCount(run)).toBe(0);
    run.npcs.zhou.status = 'rescued';
    run.npcs.xiaoman.status = 'left';
    run.npcs.linlan.status = 'missing';
    run.npcs.ahai.status = 'met';
    expect(E.rescueCount(run)).toBe(1);
    run.npcs.xiaoman.status = 'rescued';
    run.npcs.ahai.status = 'rescued';
    expect(E.rescueCount(run)).toBe(3);
    expect(NPC_IDS.filter((id) => run.npcs[id].status === 'rescued')).toHaveLength(3);
  });
});
