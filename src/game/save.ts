import {
  CHAPTER_IDS,
  CHARACTER_IDS,
  type CharacterId,
  type ChapterId,
  type EndingTier,
  type EndingUnlockState,
  type MetaSave,
  type RunSave,
} from './types';

export const SAVE_VERSION = 1;
export const META_KEY = 'jp_nightfall_meta_v1';
export const RUN_KEY_PREFIX = 'jp_nightfall_run_v1_';

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export function runKey(character: CharacterId): string {
  return `${RUN_KEY_PREFIX}${character}`;
}

/** Returns localStorage when usable, otherwise null (tests / private mode safe). */
export function getBrowserStorage(): StorageLike | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    const probe = '__jp_probe__';
    localStorage.setItem(probe, '1');
    localStorage.removeItem(probe);
    return localStorage;
  } catch {
    return null;
  }
}

function safeParse<T>(raw: string | null): T | null {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export function emptyUnlocks(): EndingUnlockState {
  return { dawn: false, survivor: false };
}

export function createEmptyMeta(): MetaSave {
  const endings = {} as Record<CharacterId, EndingUnlockState>;
  for (const id of CHARACTER_IDS) endings[id] = emptyUnlocks();
  return {
    version: SAVE_VERSION,
    endings,
    muted: false,
    volume: 0.8,
    voice: true,
  };
}

export function normalizeMeta(raw: unknown): MetaSave {
  const base = createEmptyMeta();
  if (!raw || typeof raw !== 'object') return base;
  const data = raw as Partial<MetaSave>;
  for (const id of CHARACTER_IDS) {
    const entry = data.endings?.[id];
    if (entry && typeof entry === 'object') {
      base.endings[id] = { dawn: Boolean(entry.dawn), survivor: Boolean(entry.survivor) };
    }
  }
  if (data.lastCharacter && (CHARACTER_IDS as readonly string[]).includes(data.lastCharacter)) {
    base.lastCharacter = data.lastCharacter;
  }
  if (typeof data.muted === 'boolean') base.muted = data.muted;
  if (typeof data.volume === 'number' && Number.isFinite(data.volume)) {
    base.volume = Math.min(1, Math.max(0, data.volume));
  }
  if (typeof data.voice === 'boolean') base.voice = data.voice;
  return base;
}

export function loadMeta(storage: StorageLike | null = getBrowserStorage()): MetaSave {
  if (!storage) return createEmptyMeta();
  return normalizeMeta(safeParse<unknown>(storage.getItem(META_KEY)));
}

export function saveMeta(meta: MetaSave, storage: StorageLike | null = getBrowserStorage()): void {
  if (!storage) return;
  try {
    storage.setItem(META_KEY, JSON.stringify(meta));
  } catch {
    /* storage full / disabled — game remains playable in-memory */
  }
}

export function createRun(character: CharacterId, chapter: ChapterId = 1): RunSave {
  return {
    version: SAVE_VERSION,
    character,
    chapter,
    checkpointId: 'start',
    checkpointLabel: '章节起点',
    archives: [],
    personalNodes: [false, false, false],
    timeMs: 0,
    deaths: 0,
    updatedAt: Date.now(),
  };
}

function isChapterId(value: unknown): value is ChapterId {
  return value === 1 || value === 2 || value === 3;
}

export function normalizeRun(raw: unknown, expectedCharacter: CharacterId): RunSave | null {
  if (!raw || typeof raw !== 'object') return null;
  const data = raw as Partial<RunSave>;
  if (data.character !== expectedCharacter) return null;
  if (!isChapterId(data.chapter)) return null;
  const archives = Array.isArray(data.archives) ? data.archives.filter((x): x is string => typeof x === 'string') : [];
  const personal = Array.isArray(data.personalNodes) ? data.personalNodes.slice(0, 3).map(Boolean) : [];
  while (personal.length < 3) personal.push(false);
  return {
    version: SAVE_VERSION,
    character: expectedCharacter,
    chapter: data.chapter,
    checkpointId: typeof data.checkpointId === 'string' && data.checkpointId ? data.checkpointId : 'start',
    checkpointLabel: typeof data.checkpointLabel === 'string' ? data.checkpointLabel : '章节起点',
    archives: [...new Set(archives)],
    personalNodes: [personal[0], personal[1], personal[2]],
    timeMs: typeof data.timeMs === 'number' && Number.isFinite(data.timeMs) ? Math.max(0, data.timeMs) : 0,
    deaths: typeof data.deaths === 'number' && Number.isFinite(data.deaths) ? Math.max(0, Math.floor(data.deaths)) : 0,
    updatedAt: typeof data.updatedAt === 'number' ? data.updatedAt : Date.now(),
  };
}

export function loadRun(character: CharacterId, storage: StorageLike | null = getBrowserStorage()): RunSave | null {
  if (!storage) return null;
  return normalizeRun(safeParse<unknown>(storage.getItem(runKey(character))), character);
}

export function saveRun(run: RunSave, storage: StorageLike | null = getBrowserStorage()): void {
  if (!storage) return;
  try {
    storage.setItem(runKey(run.character), JSON.stringify({ ...run, updatedAt: Date.now() }));
  } catch {
    /* ignore quota / privacy mode errors */
  }
}

export function clearRun(character: CharacterId, storage: StorageLike | null = getBrowserStorage()): void {
  if (!storage) return;
  try {
    storage.removeItem(runKey(character));
  } catch {
    /* ignore */
  }
}

export function loadAllRuns(storage: StorageLike | null = getBrowserStorage()): Partial<Record<CharacterId, RunSave>> {
  const result: Partial<Record<CharacterId, RunSave>> = {};
  for (const id of CHARACTER_IDS) {
    const run = loadRun(id, storage);
    if (run) result[id] = run;
  }
  return result;
}

/** Clear all run slots and meta (debug `?reset=1`). */
export function resetAll(storage: StorageLike | null = getBrowserStorage()): void {
  if (!storage) return;
  for (const id of CHARACTER_IDS) clearRun(id, storage);
  try {
    storage.removeItem(META_KEY);
  } catch {
    /* ignore */
  }
}

/** Completing a chapter advances the run to the next chapter start while keeping flags. */
export function advanceChapter(run: RunSave): RunSave {
  if (run.chapter >= 3) return { ...run, personalNodes: [...run.personalNodes] as [boolean, boolean, boolean] };
  const next = (run.chapter + 1) as ChapterId;
  return {
    ...run,
    chapter: next,
    checkpointId: 'start',
    checkpointLabel: '章节起点',
    archives: [...run.archives],
    personalNodes: [...run.personalNodes] as [boolean, boolean, boolean],
    updatedAt: Date.now(),
  };
}

export function isValidChapter(chapter: number): chapter is ChapterId {
  return (CHAPTER_IDS as readonly number[]).includes(chapter);
}

/** A character earns the dawn ending only with all three personal nodes done. */
export function computeEndingTier(personalNodes: readonly boolean[]): EndingTier {
  return personalNodes.length >= 3 && personalNodes[0] && personalNodes[1] && personalNodes[2] ? 'dawn' : 'survivor';
}

export function applyEndingUnlock(
  meta: MetaSave,
  character: CharacterId,
  tier: EndingTier,
): { meta: MetaSave; isNewUnlock: boolean } {
  const current = meta.endings[character] ?? emptyUnlocks();
  const isNewUnlock = !current[tier];
  const next: MetaSave = {
    ...meta,
    endings: {
      ...meta.endings,
      [character]: { ...current, [tier]: true },
    },
    lastCharacter: character,
  };
  return { meta: next, isNewUnlock };
}

export function setMetaSettings(meta: MetaSave, patch: { muted?: boolean; volume?: number; voice?: boolean }): MetaSave {
  const next: MetaSave = { ...meta };
  if (typeof patch.muted === 'boolean') next.muted = patch.muted;
  if (typeof patch.volume === 'number' && Number.isFinite(patch.volume)) {
    next.volume = Math.min(1, Math.max(0, patch.volume));
  }
  if (typeof patch.voice === 'boolean') next.voice = patch.voice;
  return next;
}

export function formatDuration(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

export function areAllNodesDone(personalNodes: readonly boolean[]): boolean {
  return computeEndingTier(personalNodes) === 'dawn';
}
