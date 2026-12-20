/**
 * Canonical IDs shared by narrative, level design, engine and QA.
 * Do not rename without updating docs/V2_DESIGN.md and all teams.
 */
import type { CharacterId, ChapterId, NpcId, RegionId } from '../game/types';

export const ARCHIVE_IDS = [
  'ch1-1', 'ch1-2', 'ch1-3',
  'ch2-1', 'ch2-2', 'ch2-3',
  'ch3-1', 'ch3-2', 'ch3-3',
] as const;

export const LOG_IDS = [
  'log:ch1:1', 'log:ch1:2',
  'log:ch2:1', 'log:ch2:2',
  'log:ch3:1', 'log:ch3:2',
] as const;

export const nodeId = (character: CharacterId, chapter: ChapterId) => `node:${character}:${chapter}`;
export const NODE_IDS: readonly string[] = (['grant', 'sattler', 'malcolm', 'muldoon'] as CharacterId[])
  .flatMap((c) => [1, 2, 3].map((ch) => nodeId(c, ch as ChapterId)));

export const SAFEHOUSE_IDS = [
  'ch1-ranger', 'ch1-shed',
  'ch2-lobby', 'ch2-security',
  'ch3-lure', 'ch3-dock',
] as const;

/** Main-story interactables that MUST exist on each chapter map. */
export const MAIN_INTERACTABLES: Record<ChapterId, string[]> = {
  1: ['main:1:ranger-radio', 'main:1:paddock', 'main:1:breaker', 'main:1:exit'],
  2: ['main:2:lobby', 'main:2:power', 'main:2:terminal', 'main:2:exit'],
  3: ['main:3:lure', 'main:3:breaker', 'main:3:console', 'main:3:gate', 'main:3:boat'],
};

/** Side-quest target interactables per quest (in step order; 'talk:*' steps reference NPCs). */
export const QUEST_TARGETS: Record<string, string[]> = {
  'sq-ch1-01': ['sq:ch1-01:a', 'sq:ch1-01:b', 'talk:zhou'],
  'sq-ch1-02': ['sq:ch1-02:med', 'sq:ch1-02:kit', 'talk:xiaoman'],
  'sq-ch1-03': ['sq:ch1-03:cache', 'sq:ch1-03:radio', 'talk:zhou'],
  'sq-ch2-01': ['sq:ch2-01:relay-a', 'sq:ch2-01:relay-b', 'sq:ch2-01:relay-c', 'talk:linlan'],
  'sq-ch2-02': ['sq:ch2-02:log-a', 'sq:ch2-02:log-b', 'talk:linlan'],
  'sq-ch2-03': ['sq:ch2-03:cooler', 'sq:ch2-03:coolant', 'talk:linlan'],
  'sq-ch3-01': ['sq:ch3-01:fuel', 'sq:ch3-01:fuse', 'talk:ahai'],
  'sq-ch3-02': ['sq:ch3-02:rope-a', 'sq:ch3-02:rope-b', 'talk:ahai'],
  'sq-ch3-03': ['sq:ch3-03:core', 'sq:ch3-03:uplink', 'sq:ch3-03:antenna'],
};

export const SIDE_QUEST_IDS = Object.keys(QUEST_TARGETS);

/** Interactive quest/archive/log/node target ids that MUST exist on each map. */
export function requiredMapInteractables(chapter: ChapterId): string[] {
  const ids: string[] = [...MAIN_INTERACTABLES[chapter]];
  for (const arc of ARCHIVE_IDS) if (arc.startsWith(`ch${chapter}-`)) ids.push(`archive:${arc}`);
  for (const log of LOG_IDS) if (log.startsWith(`log:ch${chapter}:`)) ids.push(log);
  for (const [qid, targets] of Object.entries(QUEST_TARGETS)) {
    if (!qid.startsWith(`sq-ch${chapter}-`)) continue;
    for (const t of targets) if (t.startsWith('sq:')) ids.push(t);
  }
  for (const c of ['grant', 'sattler', 'malcolm', 'muldoon'] as CharacterId[]) {
    ids.push(nodeId(c, chapter));
  }
  return ids;
}

export const REGION_BY_CHAPTER: Record<ChapterId, RegionId> = { 1: 'ch1', 2: 'ch2', 3: 'ch3' };
export const CHAPTER_BY_REGION: Record<RegionId, ChapterId> = { ch1: 1, ch2: 2, ch3: 3 };

export const NPC_CHAPTER: Record<NpcId, ChapterId> = {
  zhou: 1, xiaoman: 1, linlan: 2, ahai: 3,
};

/** Rescue quest per NPC (completion => rescued, otherwise left/missing at chapter end). */
export const NPC_RESCUE_QUEST: Record<NpcId, string> = {
  zhou: 'sq-ch1-01',
  xiaoman: 'sq-ch1-02',
  linlan: 'sq-ch2-01',
  ahai: 'sq-ch3-01',
};

/** Required radio sequence ids (content/script must define all). */
export const RADIO_SEQUENCE_IDS = [
  'ch1_intro', 'ch1_ranger', 'ch1_storm', 'ch1_trex', 'ch1_breaker', 'ch1_outro',
  'ch2_intro', 'ch2_power', 'ch2_terminal', 'ch2_outro',
  'ch3_intro', 'ch3_lure', 'ch3_brawl', 'ch3_gate', 'ch3_boat',
  'sq_ch3_03_offer', 'sq_ch3_03_done',
] as const;

/** Required ending keys. */
export const ENDING_KEYS = (['grant', 'sattler', 'malcolm', 'muldoon'] as CharacterId[])
  .flatMap((c) => [`ending:${c}:dawn`, `ending:${c}:survivor`]);
