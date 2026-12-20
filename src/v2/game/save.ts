/** v2.0 persistence: meta + 4 character run slots. Old v1 keys are intentionally ignored. */
import {
  CHARACTER_IDS, type CharacterId, type Difficulty, type MetaSave, type RunSave, type Settings,
} from './types';

export const META_KEY = 'jp_v2_meta';
export const RUN_PREFIX = 'jp_v2_run_';

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export const DEFAULT_SETTINGS: Settings = {
  volume: 0.8,
  muted: false,
  voiceEnabled: true,
  aimAssist: true,
};

export function defaultMeta(): MetaSave {
  return {
    version: 2,
    endings: {
      grant: { dawn: false, survivor: false },
      sattler: { dawn: false, survivor: false },
      malcolm: { dawn: false, survivor: false },
      muldoon: { dawn: false, survivor: false },
    },
    codex: { archives: [], logs: [], npcs: [], endingsSeen: [] },
    settings: { ...DEFAULT_SETTINGS },
    updatedAt: Date.now(),
  };
}

export function getStorage(): StorageLike | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    const probe = '__jp_v2_probe__';
    localStorage.setItem(probe, '1');
    localStorage.removeItem(probe);
    return localStorage;
  } catch {
    return null;
  }
}

function isChar(v: unknown): v is CharacterId {
  return typeof v === 'string' && (CHARACTER_IDS as readonly string[]).includes(v);
}

export function normalizeMeta(raw: unknown): MetaSave {
  const base = defaultMeta();
  if (!raw || typeof raw !== 'object') return base;
  const r = raw as Partial<MetaSave> & Record<string, unknown>;
  const meta = base;
  if (r.endings && typeof r.endings === 'object') {
    for (const c of CHARACTER_IDS) {
      const e = (r.endings as Record<string, { dawn?: boolean; survivor?: boolean }>)[c];
      if (e && typeof e === 'object') {
        meta.endings[c] = { dawn: !!e.dawn, survivor: !!e.survivor };
      }
    }
  }
  if (r.codex && typeof r.codex === 'object') {
    const c = r.codex as Partial<MetaSave['codex']>;
    meta.codex.archives = Array.isArray(c.archives) ? c.archives.filter((x) => typeof x === 'string') : [];
    meta.codex.logs = Array.isArray(c.logs) ? c.logs.filter((x) => typeof x === 'string') : [];
    meta.codex.npcs = Array.isArray(c.npcs) ? (c.npcs.filter((x) => typeof x === 'string') as MetaSave['codex']['npcs']) : [];
    meta.codex.endingsSeen = Array.isArray(c.endingsSeen) ? c.endingsSeen.filter((x) => typeof x === 'string') : [];
  }
  if (r.settings && typeof r.settings === 'object') {
    const s = r.settings as Partial<Settings>;
    meta.settings = {
      volume: typeof s.volume === 'number' && Number.isFinite(s.volume) ? Math.max(0, Math.min(1, s.volume)) : base.settings.volume,
      muted: !!s.muted,
      voiceEnabled: s.voiceEnabled !== false,
      aimAssist: s.aimAssist !== false,
    };
  }
  if (isChar(r.lastCharacter)) meta.lastCharacter = r.lastCharacter;
  if (r.lastDifficulty === 'survival' || r.lastDifficulty === 'hardcore') meta.lastDifficulty = r.lastDifficulty;
  if (typeof r.prologueSeen === 'boolean') meta.prologueSeen = r.prologueSeen;
  meta.updatedAt = Date.now();
  return meta;
}

export function loadMeta(storage: StorageLike | null): MetaSave {
  if (!storage) return defaultMeta();
  try {
    const raw = storage.getItem(META_KEY);
    if (!raw) return defaultMeta();
    return normalizeMeta(JSON.parse(raw));
  } catch {
    return defaultMeta();
  }
}

export function saveMeta(storage: StorageLike | null, meta: MetaSave): void {
  meta.updatedAt = Date.now();
  if (!storage) return;
  try {
    storage.setItem(META_KEY, JSON.stringify(meta));
  } catch {
    /* private mode / quota: keep playing in memory */
  }
}

export function runKey(character: CharacterId): string {
  return `${RUN_PREFIX}${character}`;
}

export function isValidRun(raw: unknown, character: CharacterId): raw is RunSave {
  if (!raw || typeof raw !== 'object') return false;
  const r = raw as Partial<RunSave>;
  return (
    r.version === 2 && r.character === character &&
    (r.chapter === 1 || r.chapter === 2 || r.chapter === 3) &&
    (r.difficulty === 'survival' || r.difficulty === 'hardcore') &&
    !!r.player && typeof r.player.x === 'number' && typeof r.player.y === 'number' &&
    !!r.weapons && !!r.inventory && !!r.materials && !!r.reserve
  );
}

export function loadRun(storage: StorageLike | null, character: CharacterId): RunSave | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(runKey(character));
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!isValidRun(parsed, character)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveRun(storage: StorageLike | null, run: RunSave): void {
  run.savedAt = Date.now();
  if (!storage) return;
  try {
    storage.setItem(runKey(run.character), JSON.stringify(run));
  } catch {
    /* ignore quota */
  }
}

export function clearRun(storage: StorageLike | null, character: CharacterId): void {
  if (!storage) return;
  try {
    storage.removeItem(runKey(character));
  } catch {
    /* ignore */
  }
}

export function listSaves(storage: StorageLike | null): Partial<Record<CharacterId, RunSave>> {
  const out: Partial<Record<CharacterId, RunSave>> = {};
  for (const c of CHARACTER_IDS) {
    const run = loadRun(storage, c);
    if (run) out[c] = run;
  }
  return out;
}

export function resetAll(storage: StorageLike | null): void {
  if (!storage) return;
  try {
    storage.removeItem(META_KEY);
    for (const c of CHARACTER_IDS) storage.removeItem(runKey(c));
  } catch {
    /* ignore */
  }
}

/** Save summary for select screen. */
export function runSummary(run: RunSave): string {
  const names = ['第一章', '第二章', '第三章'];
  return `${names[run.chapter - 1] ?? `第${run.chapter}章`} · ${run.difficulty === 'hardcore' ? '硬核单命' : '生存'} · ${run.nodes.length}/3 节点 · ${run.archives.length}/9 档案`;
}

export type { Difficulty };
