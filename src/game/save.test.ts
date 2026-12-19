import { describe, expect, it, beforeEach } from 'vitest';
import {
  META_KEY,
  applyEndingUnlock,
  advanceChapter,
  clearRun,
  computeEndingTier,
  createEmptyMeta,
  createRun,
  formatDuration,
  getBrowserStorage,
  loadAllRuns,
  loadMeta,
  loadRun,
  normalizeMeta,
  resetAll,
  runKey,
  saveMeta,
  saveRun,
  setMetaSettings,
  type StorageLike,
} from './save';
import { CHARACTER_IDS } from './types';

function memoryStorage(): StorageLike {
  const data = new Map<string, string>();
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => void data.set(key, value),
    removeItem: (key) => void data.delete(key),
  };
}

describe('save system', () => {
  let storage: StorageLike;
  beforeEach(() => {
    storage = memoryStorage();
  });

  it('creates a fresh run for a character with three empty personal nodes', () => {
    const run = createRun('grant');
    expect(run.character).toBe('grant');
    expect(run.chapter).toBe(1);
    expect(run.personalNodes).toEqual([false, false, false]);
    expect(run.archives).toEqual([]);
    expect(run.checkpointId).toBe('start');
  });

  it('round-trips a run per character slot', () => {
    const run = createRun('sattler');
    run.archives = ['ch1-1', 'ch1-3'];
    run.personalNodes = [true, false, false];
    run.chapter = 2;
    run.checkpointId = 'kitchen';
    run.timeMs = 123_456;
    saveRun(run, storage);
    const loaded = loadRun('sattler', storage);
    expect(loaded).not.toBeNull();
    expect(loaded!.archives).toEqual(['ch1-1', 'ch1-3']);
    expect(loaded!.personalNodes).toEqual([true, false, false]);
    expect(loaded!.chapter).toBe(2);
    expect(loaded!.checkpointId).toBe('kitchen');
    expect(loaded!.timeMs).toBe(123_456);
    // a different character has an independent slot
    expect(loadRun('grant', storage)).toBeNull();
  });

  it('keeps all four character slots independent', () => {
    for (const id of CHARACTER_IDS) {
      const run = createRun(id);
      run.chapter = id === 'muldoon' ? 3 : 1;
      run.archives = [`ch${run.chapter}-1`];
      saveRun(run, storage);
    }
    const all = loadAllRuns(storage);
    expect(Object.keys(all).sort()).toEqual([...CHARACTER_IDS].sort());
    expect(all.muldoon?.chapter).toBe(3);
    expect(all.grant?.chapter).toBe(1);
  });

  it('rejects corrupt or mismatched run data', () => {
    storage.setItem(runKey('grant'), '{not-json');
    expect(loadRun('grant', storage)).toBeNull();
    storage.setItem(runKey('grant'), JSON.stringify({ ...createRun('grant'), character: 'malcolm' }));
    expect(loadRun('grant', storage)).toBeNull();
    storage.setItem(runKey('grant'), JSON.stringify({ ...createRun('grant'), chapter: 9 }));
    expect(loadRun('grant', storage)).toBeNull();
  });

  it('normalizes partial personal node arrays on load', () => {
    const raw = { ...createRun('malcolm'), personalNodes: [true] };
    storage.setItem(runKey('malcolm'), JSON.stringify(raw));
    expect(loadRun('malcolm', storage)?.personalNodes).toEqual([true, false, false]);
  });

  it('clears a single run without touching others', () => {
    saveRun(createRun('grant'), storage);
    saveRun(createRun('ellie' as never), storage);
    clearRun('grant', storage);
    expect(loadRun('grant', storage)).toBeNull();
  });

  it('computes dawn ending only with all three personal nodes', () => {
    expect(computeEndingTier([true, true, true])).toBe('dawn');
    expect(computeEndingTier([true, true, false])).toBe('survivor');
    expect(computeEndingTier([false, false, false])).toBe('survivor');
    expect(computeEndingTier([true, true])).toBe('survivor');
  });

  it('unlocks ending cards once and records new unlocks', () => {
    let meta = createEmptyMeta();
    const first = applyEndingUnlock(meta, 'grant', 'dawn');
    expect(first.isNewUnlock).toBe(true);
    meta = first.meta;
    expect(meta.endings.grant.dawn).toBe(true);
    expect(meta.endings.grant.survivor).toBe(false);
    expect(meta.lastCharacter).toBe('grant');
    const second = applyEndingUnlock(meta, 'grant', 'dawn');
    expect(second.isNewUnlock).toBe(false);
    const other = applyEndingUnlock(second.meta, 'grant', 'survivor');
    expect(other.isNewUnlock).toBe(true);
    expect(other.meta.endings.grant).toEqual({ dawn: true, survivor: true });
  });

  it('persists meta, endings, last character and settings', () => {
    let meta = createEmptyMeta();
    meta = setMetaSettings(meta, { muted: true, volume: 0.35 });
    meta.lastCharacter = 'sattler';
    saveMeta(meta, storage);
    const loaded = loadMeta(storage);
    expect(loaded.muted).toBe(true);
    expect(loaded.volume).toBeCloseTo(0.35);
    expect(loaded.lastCharacter).toBe('sattler');
    expect(loaded.endings.muldoon).toEqual({ dawn: false, survivor: false });
  });

  it('normalizes invalid meta safely', () => {
    expect(loadMeta(memoryStorage())).toEqual(createEmptyMeta());
    const weird = normalizeMeta({ endings: { grant: { dawn: 1 } }, volume: 99, lastCharacter: 'nedry' });
    expect(weird.endings.grant.dawn).toBe(true);
    expect(weird.endings.grant.survivor).toBe(false);
    expect(weird.volume).toBe(1);
    expect(weird.lastCharacter).toBeUndefined();
    storage.setItem(META_KEY, '["bad"]');
    expect(loadMeta(storage).version).toBe(1);
  });

  it('advances chapters while preserving archives and nodes', () => {
    const run = createRun('grant');
    run.archives = ['ch1-1'];
    run.personalNodes = [true, false, false];
    run.timeMs = 5000;
    run.deaths = 2;
    const next = advanceChapter(run);
    expect(next.chapter).toBe(2);
    expect(next.checkpointId).toBe('start');
    expect(next.archives).toEqual(['ch1-1']);
    expect(next.personalNodes).toEqual([true, false, false]);
    expect(next.timeMs).toBe(5000);
    expect(next.deaths).toBe(2);
    expect(advanceChapter({ ...next, chapter: 3 }).chapter).toBe(3);
  });

  it('formats durations', () => {
    expect(formatDuration(0)).toBe('00:00');
    expect(formatDuration(65_000)).toBe('01:05');
    expect(formatDuration(1_500_000)).toBe('25:00');
  });

  it('resets all slots and meta', () => {
    saveRun(createRun('grant'), storage);
    saveMeta({ ...createEmptyMeta(), muted: true }, storage);
    resetAll(storage);
    expect(loadAllRuns(storage)).toEqual({});
    expect(loadMeta(storage).muted).toBe(false);
  });

  it('never throws when storage is unavailable', () => {
    expect(() => saveRun(createRun('grant'), null)).not.toThrow();
    expect(loadRun('grant', null)).toBeNull();
    expect(loadMeta(null).version).toBe(1);
    expect(getBrowserStorage).toBeTypeOf('function');
  });
});
