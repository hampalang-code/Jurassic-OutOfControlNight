/**
 * v2.0 progression: side quests, NPC rescue resolution, dynamic events, day/night
 * phase & wait rules, and base-effect getters (re-exported from economy.ts).
 *
 * Layering: progression builds on economy.ts (quest rewards, resupply key, base upgrade
 * levels). Everything here mutates `run` in place unless documented as a pure query.
 * Narrative content (quests / NPCs / events) is always passed in by the engine so this
 * module stays testable with mock content.
 */
import {
  NPC_IDS,
  type ChapterId, type DinoSpecies, type EventType, type NpcId, type NpcStatus, type RunSave,
  type SideQuestStatus, type TimePhase,
} from './types';
import type { DynamicEventDef, NpcDef, SideQuestDef, QuestStep } from '../content/types';
import { NPC_CHAPTER, NPC_RESCUE_QUEST } from '../content/ids';
import {
  DINO_SLOW_RADIUS, applyQuestRewards, dinoSlowNearSafehouse, ensureBase, isResupplied, rescueCount,
  resupplyKey,
  type RewardSummary,
} from './economy';

/* Re-export base-effect getters & helpers from economy so the engine can import all
 * gameplay getters from either module (progression is the "progression + base" facade). */
export {
  applyBaseBonuses, applyRest, baseEffects, baseUpgradeLevel, barricadeResupplyBonus, bedCanWait,
  bedRestHp, campAttackResupplyProtected, chapterDefaultPhase, chapterSafehouseIds, craftCost,
  currentChapterSafehouseIds, currentChapterUpgradeLevel, dinoSlowNearSafehouse, dinoSlowRadius,
  ensureBase, isResupplied, lightsNestMarkers, medicalResupplyMedkits, medicalReviveBonus,
  medicalSyringeCap, nightVisionRadiusMul, radioIntelLevel, refillSyringes, rescueCount, restEffect,
  resupplyKey, safehouseLightRadius, storageResupply, trexCompassEnabled, upgradeEffect,
  upgradeNextEffect, workbenchDiscount, workbenchLevel,
  type BaseEffects, type GlobalBaseBonuses, type RestEffect, type StorageResupplyBonus,
} from './economy';

function finiteNumber(v: unknown, fallback = 0): number {
  return typeof v === 'number' && Number.isFinite(v) ? v : fallback;
}

function toInt(v: unknown, fallback = 0): number {
  return Math.floor(finiteNumber(v, fallback));
}

/* ========================================================================== */
/*  Side quests                                                               */
/* ========================================================================== */

export { NPC_RESCUE_QUEST };

/** Canonical rescue quest for an NPC (`NPC_RESCUE_QUEST[id]`). */
export function rescueQuestForNpc(npcId: NpcId): string | undefined {
  return NPC_RESCUE_QUEST[npcId];
}

/** NPC rescued by a quest: `quest.rescueNpc` or the reverse mapping from NPC_RESCUE_QUEST. */
export function rescueNpcForQuest(quest: Pick<SideQuestDef, 'id' | 'rescueNpc'>): NpcId | undefined {
  if (quest.rescueNpc) return quest.rescueNpc;
  for (const id of NPC_IDS) {
    if (NPC_RESCUE_QUEST[id] === quest.id) return id;
  }
  return undefined;
}

/** Current side-quest state, or null when the quest has never been offered. */
export function questStatus(run: RunSave, questId: string): SideQuestStatus | null {
  return run.sideQuests?.[questId]?.status ?? null;
}

/** All active quest definitions (in the order given). */
export function activeQuests(run: RunSave, quests: readonly SideQuestDef[] | null | undefined): SideQuestDef[] {
  return (quests ?? []).filter((q) => run.sideQuests?.[q.id]?.status === 'active');
}

/** Mark an NPC rescued (sets `met: true`). Returns true if the NPC was not already rescued. */
export function markNpcRescued(run: RunSave, npcId: NpcId): boolean {
  if (!run.npcs) run.npcs = {} as RunSave['npcs'];
  const prev = run.npcs[npcId] ?? { status: 'unknown', met: false };
  const newly = prev.status !== 'rescued';
  run.npcs[npcId] = { status: 'rescued', met: true };
  return newly;
}

/** Recompute `stats.sideQuestsDone` and `stats.npcsRescued` from canonical run state. Idempotent. */
export function syncProgressionStats(run: RunSave): { sideQuestsDone: number; npcsRescued: number } {
  let done = 0;
  for (const st of Object.values(run.sideQuests ?? {})) {
    if (st && st.status === 'done') done += 1;
  }
  if (!run.stats) {
    run.stats = { shotsFired: 0, shotsHit: 0, damageTaken: 0, deaths: 0, sideQuestsDone: 0, npcsRescued: 0 };
  }
  run.stats.sideQuestsDone = done;
  run.stats.npcsRescued = rescueCount(run);
  return { sideQuestsDone: run.stats.sideQuestsDone, npcsRescued: run.stats.npcsRescued };
}

export interface QuestActionResult {
  ok: boolean;
  questId: string;
  /** Status of the quest after the call (unchanged when `ok` is false). */
  status: SideQuestStatus;
  /** Machine-readable failure reason (`already-active`, `quest-done`, `quest-declined`, …). */
  reason?: string;
  /** True when an `offerMode: 'radio-auto'` quest went straight to `active`. */
  autoAccepted?: boolean;
}

/**
 * Offer a side quest.
 * - NPC quests (`offerMode !== 'radio-auto'`) become `offered` and wait for `acceptQuest`/`declineQuest`.
 * - Radio-auto quests (`offerMode === 'radio-auto'`) are accepted immediately (`active`).
 * - A quest that already has any state is left untouched (`ok: false`, reason `already-<status>`).
 */
export function offerQuest(run: RunSave, quest: SideQuestDef, nowSec?: number): QuestActionResult {
  if (!run.sideQuests) run.sideQuests = {};
  const existing = run.sideQuests[quest.id];
  if (existing) {
    return { ok: false, questId: quest.id, status: existing.status, reason: `already-${existing.status}` };
  }
  const now = finiteNumber(nowSec, run.timeSec);
  if (quest.offerMode === 'radio-auto') {
    run.sideQuests[quest.id] = { status: 'active', step: 0, acceptedAt: now };
    return { ok: true, questId: quest.id, status: 'active', autoAccepted: true };
  }
  run.sideQuests[quest.id] = { status: 'offered', step: 0, acceptedAt: 0 };
  return { ok: true, questId: quest.id, status: 'offered', autoAccepted: false };
}

/**
 * Accept an offered quest (or start it directly if it has no state yet).
 * Idempotent for an already-active quest. Declined/done/failed/missed quests cannot be accepted.
 */
export function acceptQuest(run: RunSave, quest: SideQuestDef, nowSec?: number): QuestActionResult {
  if (!run.sideQuests) run.sideQuests = {};
  const now = finiteNumber(nowSec, run.timeSec);
  const existing = run.sideQuests[quest.id];
  if (!existing) {
    run.sideQuests[quest.id] = { status: 'active', step: 0, acceptedAt: now };
    return { ok: true, questId: quest.id, status: 'active' };
  }
  if (existing.status === 'active') {
    return { ok: true, questId: quest.id, status: 'active' };
  }
  if (existing.status === 'offered') {
    existing.status = 'active';
    existing.acceptedAt = now;
    if (existing.step == null) existing.step = 0;
    return { ok: true, questId: quest.id, status: 'active' };
  }
  return { ok: false, questId: quest.id, status: existing.status, reason: `quest-${existing.status}` };
}

/**
 * Decline an offered quest. Declined quests are final (cannot be accepted later; they become
 * `missed` at chapter end). Declining an active quest fails (`ok: false`, reason `quest-active`).
 */
export function declineQuest(run: RunSave, quest: SideQuestDef, nowSec?: number): QuestActionResult {
  if (!run.sideQuests) run.sideQuests = {};
  const now = finiteNumber(nowSec, run.timeSec);
  const existing = run.sideQuests[quest.id];
  if (!existing) {
    run.sideQuests[quest.id] = { status: 'declined', step: 0, acceptedAt: 0, finishedAt: now };
    return { ok: true, questId: quest.id, status: 'declined' };
  }
  if (existing.status === 'declined') {
    return { ok: true, questId: quest.id, status: 'declined' };
  }
  if (existing.status === 'offered') {
    existing.status = 'declined';
    existing.finishedAt = now;
    return { ok: true, questId: quest.id, status: 'declined' };
  }
  return { ok: false, questId: quest.id, status: existing.status, reason: `quest-${existing.status}` };
}

/** Gameplay event fed to `recordEvent`. `collect` is accepted as an alias for interact-style pickups. */
export type QuestEvent =
  | { type: 'interact'; target: string }
  | { type: 'collect'; target: string }
  | { type: 'talk'; npc: NpcId | string }
  | { type: 'kill'; species: DinoSpecies | string };

function stripPrefix(value: string, prefix: string): string {
  return value.startsWith(prefix) ? value.slice(prefix.length) : value;
}

function npcTarget(value: string): string {
  return stripPrefix(String(value ?? ''), 'talk:');
}

function killTarget(value: string): string {
  return stripPrefix(String(value ?? ''), 'kill:');
}

function interactTarget(value: string): string {
  return stripPrefix(stripPrefix(String(value ?? ''), 'interact:'), 'collect:');
}

/**
 * Does a quest step match a gameplay event?
 * - `interact`/`collect` steps match `interact`/`collect` events with the same target (interchangeable).
 * - `talk` steps match `{type:'talk', npc}` (or an interact event whose target is the NPC id / `talk:<npc>`).
 * - `kill` steps match `{type:'kill', species}` (step target may be `raptor` or `kill:raptor`).
 */
export function stepMatchesEvent(step: QuestStep, evt: QuestEvent): boolean {
  if (!step || !evt) return false;
  switch (step.kind) {
    case 'talk': {
      const target = npcTarget(step.target);
      if (evt.type === 'talk') return npcTarget(String(evt.npc)) === target;
      if (evt.type === 'interact' || evt.type === 'collect') return npcTarget(evt.target) === target;
      return false;
    }
    case 'kill': {
      if (evt.type !== 'kill') return false;
      return killTarget(String(evt.species)) === killTarget(step.target);
    }
    case 'interact':
    case 'collect': {
      if (evt.type !== 'interact' && evt.type !== 'collect') return false;
      return interactTarget(evt.target) === interactTarget(step.target);
    }
    default:
      return false;
  }
}

export interface QuestAdvanceInfo {
  questId: string;
  /** New step index (equals `totalSteps` when the quest was completed). */
  step: number;
  totalSteps: number;
  /** The step that was just completed. */
  stepId: string;
  stepText: string;
  completed: boolean;
}

export interface QuestCompletionInfo {
  questId: string;
  title?: string;
  rewards: RewardSummary;
  /** NPC rescued by this completion (`quest.rescueNpc` or canonical rescue quest mapping). */
  npcRescued?: NpcId;
}

export interface QuestEventResult {
  /** Quests whose current step advanced (includes completed quests with `completed: true`). */
  advanced: QuestAdvanceInfo[];
  /** Quests that completed on this event (rewards already applied, NPC rescue recorded). */
  completed: QuestCompletionInfo[];
}

/**
 * Advance active quests with a gameplay event.
 *
 * Only `active` quests advance, and only when the current step matches (one step per event).
 * For each matching quest: `step += 1`; if the last step was reached the quest becomes `done`
 * (`finishedAt` set), its rewards are applied via `applyQuestRewards`, its NPC (if any) is
 * marked `rescued` + `met`, and stats are synced. Auto-radio quests (no talk step) therefore
 * complete on their last step. Quests are processed in the order given.
 *
 * This is the same function as `advanceQuests` (alias exported for convenience).
 */
export function recordEvent(
  run: RunSave,
  quests: readonly SideQuestDef[] | null | undefined,
  evt: QuestEvent,
  nowSec?: number,
): QuestEventResult {
  const out: QuestEventResult = { advanced: [], completed: [] };
  if (!run.sideQuests) run.sideQuests = {};
  const now = finiteNumber(nowSec, run.timeSec);
  for (const quest of quests ?? []) {
    const st = run.sideQuests[quest.id];
    if (!st || st.status !== 'active') continue;
    const steps = quest.steps ?? [];
    const idx = st.step ?? 0;
    if (idx < 0 || idx >= steps.length) continue;
    const step = steps[idx];
    if (!step || !stepMatchesEvent(step, evt)) continue;

    st.step = idx + 1;
    const completed = st.step >= steps.length;
    if (!completed) {
      out.advanced.push({
        questId: quest.id, step: st.step, totalSteps: steps.length,
        stepId: step.id, stepText: step.text, completed: false,
      });
      continue;
    }

    st.step = steps.length;
    st.status = 'done';
    st.finishedAt = now;
    const rewards = applyQuestRewards(run, quest.rewards ?? {});
    const rescueId = rescueNpcForQuest(quest);
    if (rescueId) markNpcRescued(run, rescueId);
    syncProgressionStats(run);
    out.advanced.push({
      questId: quest.id, step: steps.length, totalSteps: steps.length,
      stepId: step.id, stepText: step.text, completed: true,
    });
    out.completed.push({ questId: quest.id, title: quest.title, rewards, npcRescued: rescueId });
  }
  return out;
}

/** Alias of `recordEvent` (both names are exported; use whichever reads better in the engine). */
export const advanceQuests = recordEvent;

/* ------------------------------ chapter end ------------------------------- */

export type NpcLookup =
  | Partial<Record<NpcId, NpcDef>>
  | Readonly<Record<string, NpcDef | undefined>>
  | readonly NpcDef[]
  | readonly NpcId[]
  | null
  | undefined;

function normalizeNpcDefs(npcs: NpcLookup): Partial<Record<NpcId, NpcDef>> {
  const out: Partial<Record<NpcId, NpcDef>> = {};
  if (!npcs) return out;
  if (Array.isArray(npcs)) {
    for (const item of npcs as readonly unknown[]) {
      if (item && typeof item === 'object') {
        const def = item as NpcDef;
        if (typeof def.id === 'string') out[def.id] = def;
      }
    }
    return out;
  }
  for (const item of Object.values(npcs as Record<string, unknown>)) {
    if (item && typeof item === 'object') {
      const def = item as NpcDef;
      if (typeof def.id === 'string') out[def.id] = def;
    }
  }
  return out;
}

export interface QuestStatusChange {
  questId: string;
  from: SideQuestStatus;
  to: SideQuestStatus;
}

export interface NpcResolution {
  id: NpcId;
  status: NpcStatus;
  previous: NpcStatus;
  changed: boolean;
  rescued: boolean;
  rescueQuest: string | undefined;
  rescueQuestDone: boolean;
}

export interface ChapterEndSummary {
  chapter: ChapterId;
  /** Chapter quests ending as `failed` (accepted but unfinished, or failed earlier). */
  failed: string[];
  /** Chapter quests ending as `missed` (offered/declined at chapter end, or missed earlier). */
  missed: string[];
  /** Quest statuses changed by this resolution. */
  changed: QuestStatusChange[];
  npcs: NpcResolution[];
  /** NPCs of this chapter ending rescued. */
  rescued: NpcId[];
  /** NPCs of this chapter ending left/missing. */
  lost: Array<{ id: NpcId; status: 'left' | 'missing' }>;
  /** NPCs newly rescued by this resolution (not already rescued). */
  newlyRescued: NpcId[];
  npcsRescued: number;
  sideQuestsDone: number;
  stats: { sideQuestsDone: number; npcsRescued: number };
}

/**
 * Resolve the end of a chapter.
 *
 * Quests of `chapter` (in `quests`):
 * - `active` (accepted, unfinished) → `failed` (`finishedAt` set).
 * - `offered` → `missed`; `declined` → `missed`.
 * - `done` / already `failed` / already `missed` → unchanged.
 *
 * NPCs of `chapter` (canonical `NPC_CHAPTER`):
 * - rescue quest (`npcDef.rescueQuest` or `NPC_RESCUE_QUEST[id]`) is `done` → `rescued`.
 * - already `rescued` → stays rescued (even if the mapping differs).
 * - already `left`/`missing` → stays as-is.
 * - otherwise `met ? 'left' : 'missing'` (met but not rescued → left behind; never met → missing).
 *
 * Never blocks the main story. Idempotent: calling twice yields the same final statuses and an
 * empty `changed` / `newlyRescued` list on the second call. Stats are synced from run state.
 */
export function resolveChapterEnd(
  run: RunSave,
  quests: readonly SideQuestDef[] | null | undefined,
  npcs: NpcLookup,
  chapter: ChapterId,
  nowSec?: number,
): ChapterEndSummary {
  const now = finiteNumber(nowSec, run.timeSec);
  if (!run.sideQuests) run.sideQuests = {};
  if (!run.npcs) run.npcs = {} as RunSave['npcs'];
  const npcDefs = normalizeNpcDefs(npcs);
  const chapterQuests = (quests ?? []).filter((q) => q.chapter === chapter);
  const changed: QuestStatusChange[] = [];

  for (const q of chapterQuests) {
    const st = run.sideQuests[q.id];
    if (!st) continue;
    if (st.status === 'active') {
      const from = st.status;
      st.status = 'failed';
      st.finishedAt = st.finishedAt ?? now;
      changed.push({ questId: q.id, from, to: 'failed' });
    } else if (st.status === 'offered' || st.status === 'declined') {
      const from = st.status;
      st.status = 'missed';
      st.finishedAt = st.finishedAt ?? now;
      changed.push({ questId: q.id, from, to: 'missed' });
    }
  }

  const failed: string[] = [];
  const missed: string[] = [];
  for (const q of chapterQuests) {
    const st = run.sideQuests[q.id];
    if (st?.status === 'failed') failed.push(q.id);
    else if (st?.status === 'missed') missed.push(q.id);
  }

  const npcResolutions: NpcResolution[] = [];
  const rescued: NpcId[] = [];
  const lost: Array<{ id: NpcId; status: 'left' | 'missing' }> = [];
  const newlyRescued: NpcId[] = [];
  for (const id of NPC_IDS) {
    if (NPC_CHAPTER[id] !== chapter) continue;
    const prevEntry = run.npcs[id] ?? { status: 'unknown', met: false };
    const previous = prevEntry.status;
    const met = !!prevEntry.met;
    const def = npcDefs[id];
    const rescueQuest = def?.rescueQuest ?? NPC_RESCUE_QUEST[id];
    const rescueQuestDone = !!rescueQuest && run.sideQuests[rescueQuest]?.status === 'done';

    let status: NpcStatus;
    let changedNpc = false;
    if (previous === 'rescued') {
      status = 'rescued';
    } else if (rescueQuestDone) {
      status = 'rescued';
      changedNpc = true;
    } else if (previous === 'left' || previous === 'missing') {
      status = previous;
    } else {
      status = met ? 'left' : 'missing';
      changedNpc = true;
    }
    const finalMet = status === 'rescued' ? true : met;
    run.npcs[id] = { status, met: finalMet };

    if (status === 'rescued') {
      rescued.push(id);
      if (previous !== 'rescued') newlyRescued.push(id);
    } else {
      lost.push({ id, status });
    }
    npcResolutions.push({
      id, status, previous, changed: changedNpc, rescued: status === 'rescued',
      rescueQuest, rescueQuestDone,
    });
  }

  const stats = syncProgressionStats(run);
  return {
    chapter,
    failed,
    missed,
    changed,
    npcs: npcResolutions,
    rescued,
    lost,
    newlyRescued,
    npcsRescued: stats.npcsRescued,
    sideQuestsDone: stats.sideQuestsDone,
    stats,
  };
}

/** Number of rescued NPCs (alias of economy's `rescueCount`). */
export function npcsRescued(run: RunSave): number {
  return rescueCount(run);
}

/* ========================================================================== */
/*  Dynamic events                                                            */
/* ========================================================================== */

/** run.flags key: id of the last started/finished event (used for "no immediate repeat"). */
export const EVENT_FLAG_LAST = 'events.last';
/** run.flags key: cooldown (seconds) of the active event, captured at `startEvent`. */
export const EVENT_FLAG_ACTIVE_COOLDOWN = 'events.activeCooldown';
/** Fallback cooldown when `finishEvent` cannot resolve the event definition's `cooldownSec`. */
export const DEFAULT_EVENT_COOLDOWN_SEC = 45;

/** `resolved`/`done` are terminal (event never fires again); `expired`/`failed`/`skipped` are not. */
export type EventOutcome = 'resolved' | 'done' | 'expired' | 'failed' | 'skipped';

/** True when the outcome permanently retires the event id (added to `resolved` or `done`). */
export function isTerminalEventOutcome(outcome: EventOutcome): boolean {
  return outcome === 'resolved' || outcome === 'done';
}

/** Ids from an events list (or all events when omitted) that could still fire in `chapter` at `phase`. */
export function eligibleEvents(
  run: RunSave,
  chapter: ChapterId,
  events: readonly DynamicEventDef[],
  nowSec?: number,
  phase?: TimePhase,
): DynamicEventDef[] {
  const now = finiteNumber(nowSec, run.timeSec);
  const ph = phase ?? run.phase;
  const evs = run.events;
  const retired = new Set<string>([...(evs?.done ?? []), ...(evs?.resolved ?? [])]);
  const active = evs?.active;
  if (active && (evs?.activeUntil === undefined || evs.activeUntil > now)) return [];
  if (evs?.nextAt !== undefined && now < evs.nextAt) return [];
  return events.filter((e) =>
    e.chapter === chapter &&
    !e.scripted &&
    finiteNumber(e.weight, 0) > 0 &&
    !retired.has(e.id) &&
    (!e.phases || e.phases.length === 0 || e.phases.includes(ph)),
  );
}

/**
 * Pick the next dynamic event for random scheduling (non-mutating; engine then calls `startEvent`).
 *
 * Rules:
 * - Only `scripted !== true`, matching `chapter`, weight > 0, and (if `phases` given) containing the
 *   current phase (default `run.phase`; override with the 6th argument).
 * - Ids already in `run.events.done` or `run.events.resolved` never fire again.
 * - While another event is active and not expired (`activeUntil > nowSec`) → null.
 * - Before `run.events.nextAt` (cooldown set by `finishEvent`) → null.
 * - An active event whose `activeUntil <= nowSec` counts as expired and does not block selection
 *   (prefer calling `expireActiveEvent` first so the expired event is recorded).
 * - Weighted random pick using `rng()` in [0,1) (default `Math.random`).
 * - Avoids an immediate repeat of the last event (`run.flags['events.last']`) when other candidates
 *   exist; if it is the only candidate it may repeat once the cooldown has elapsed.
 */
export function pickEvent(
  run: RunSave,
  chapter: ChapterId,
  events: readonly DynamicEventDef[],
  nowSec?: number,
  rng: () => number = Math.random,
  phase?: TimePhase,
): DynamicEventDef | null {
  let pool = eligibleEvents(run, chapter, events, nowSec, phase);
  if (pool.length === 0) return null;

  const lastRaw = run.flags?.[EVENT_FLAG_LAST];
  const last = typeof lastRaw === 'string' ? lastRaw : undefined;
  if (last) {
    const withoutLast = pool.filter((e) => e.id !== last);
    if (withoutLast.length > 0) pool = withoutLast;
  }

  let total = 0;
  for (const e of pool) total += Math.max(0, finiteNumber(e.weight, 0));
  if (total <= 0) return null;

  let r = finiteNumber(rng(), 0);
  if (r < 0) r = 0;
  if (r >= 1) r = 0.999999999;
  const target = r * total;
  let acc = 0;
  for (const e of pool) {
    acc += Math.max(0, finiteNumber(e.weight, 0));
    if (target < acc) return e;
  }
  return pool[pool.length - 1] ?? null;
}

export interface EventStartResult {
  ok: boolean;
  eventId: string;
  /** Run time (seconds) at which the event expires. */
  activeUntil?: number;
  reason?: string;
  code?: 'active';
  /** Currently active event that blocked the start. */
  active?: string;
  activeUntilExisting?: number;
}

/**
 * Start a dynamic event: marks it active until `nowSec + durationSec` (one active event at a
 * time — another unexpired active event blocks with `ok:false, code:'active'`), records
 * `flags['events.last']` and the event's cooldown for `finishEvent`. Scripted events may also
 * be started through this function.
 */
export function startEvent(run: RunSave, event: DynamicEventDef, nowSec?: number): EventStartResult {
  const now = finiteNumber(nowSec, run.timeSec);
  if (!run.events) run.events = { done: [], resolved: [] };
  if (!run.flags) run.flags = {};
  const evs = run.events;
  if (evs.active && evs.active !== event.id && (evs.activeUntil === undefined || evs.activeUntil > now)) {
    return {
      ok: false,
      eventId: event.id,
      reason: '另一个事件正在进行',
      code: 'active',
      active: evs.active,
      activeUntilExisting: evs.activeUntil,
    };
  }
  const until = now + Math.max(0, finiteNumber(event.durationSec, 0));
  evs.active = event.id;
  evs.activeUntil = until;
  run.flags[EVENT_FLAG_LAST] = event.id;
  run.flags[EVENT_FLAG_ACTIVE_COOLDOWN] = Math.max(0, finiteNumber(event.cooldownSec, DEFAULT_EVENT_COOLDOWN_SEC));
  return { ok: true, eventId: event.id, activeUntil: until };
}

export interface FinishEventOptions {
  nowSec?: number;
  /** Override cooldown; otherwise resolved from event def / startEvent record / default 45s. */
  cooldownSec?: number;
  /** Event definition (or any object with `cooldownSec`) to read the cooldown from. */
  event?: Pick<DynamicEventDef, 'cooldownSec'>;
  /** Events list to look up the event definition by id. */
  events?: readonly DynamicEventDef[];
}

export interface EventFinishResult {
  ok: boolean;
  eventId: string;
  outcome: EventOutcome;
  /** True when the event is now permanently retired (`resolved` or `done`). */
  terminal: boolean;
  /** Earliest run time for the next random event (existing cooldown is never shortened). */
  nextAt?: number;
  activeCleared: boolean;
  reason?: string;
}

/**
 * Finish the active event.
 * - `outcome: 'resolved'` → adds id to `run.events.resolved` (never fires again).
 * - `outcome: 'done'` → adds id to `run.events.done` (never fires again).
 * - `outcome: 'expired' | 'failed' | 'skipped'` → non-terminal: may fire again after cooldown
 *   (the "no immediate repeat" flag still applies while alternatives exist).
 * - Clears `active`/`activeUntil` when they match `eventId`; sets `flags['events.last']`;
 *   sets `nextAt = max(existing nextAt, now + cooldownSec)`.
 * - If another event is currently active, returns `ok:false, reason:'active-mismatch'` and
 *   changes nothing. Finishing an event whose active state was already cleared is allowed and
 *   records the outcome/cooldown (keeps saves consistent).
 *
 * `opts` may be a number (`nowSec`) or an options object. Cooldown resolution order:
 * `opts.cooldownSec` → `opts.event`/`opts.events` → cooldown recorded by `startEvent` (when the
 * event is the active one) → `DEFAULT_EVENT_COOLDOWN_SEC` (45s).
 */
export function finishEvent(
  run: RunSave,
  eventId: string,
  outcome: EventOutcome = 'done',
  opts?: number | FinishEventOptions,
): EventFinishResult {
  const now = typeof opts === 'number' ? opts : finiteNumber(opts?.nowSec, run.timeSec);
  if (!run.events) run.events = { done: [], resolved: [] };
  if (!run.flags) run.flags = {};
  const evs = run.events;
  const terminal = isTerminalEventOutcome(outcome);
  const active = evs.active;
  if (active && active !== eventId) {
    return {
      ok: false, eventId, outcome, terminal, nextAt: evs.nextAt, activeCleared: false,
      reason: 'active-mismatch',
    };
  }

  const o = typeof opts === 'object' && opts ? opts : undefined;
  let cooldownSec: number | undefined = o?.cooldownSec;
  if (cooldownSec === undefined && o?.event) cooldownSec = o.event.cooldownSec;
  if (cooldownSec === undefined && o?.events) cooldownSec = o.events.find((e) => e.id === eventId)?.cooldownSec;
  if (cooldownSec === undefined && active === eventId) {
    const flagged = run.flags[EVENT_FLAG_ACTIVE_COOLDOWN];
    if (typeof flagged === 'number' && Number.isFinite(flagged)) cooldownSec = flagged;
  }
  if (cooldownSec === undefined || !Number.isFinite(cooldownSec)) cooldownSec = DEFAULT_EVENT_COOLDOWN_SEC;
  cooldownSec = Math.max(0, cooldownSec);

  let activeCleared = false;
  if (active === eventId) {
    delete evs.active;
    delete evs.activeUntil;
    delete run.flags[EVENT_FLAG_ACTIVE_COOLDOWN];
    activeCleared = true;
  }
  if (outcome === 'resolved') {
    if (!evs.resolved.includes(eventId)) evs.resolved.push(eventId);
  } else if (outcome === 'done') {
    if (!evs.done.includes(eventId)) evs.done.push(eventId);
  }
  run.flags[EVENT_FLAG_LAST] = eventId;
  const nextAt = Math.max(finiteNumber(evs.nextAt, 0), now + cooldownSec);
  evs.nextAt = nextAt;

  return { ok: true, eventId, outcome, terminal, nextAt, activeCleared };
}

export interface ActiveEventState {
  id?: string;
  active: boolean;
  expired: boolean;
  remainingSec: number;
  activeUntil?: number;
}

/** Inspect the active event without mutating. `activeUntil` missing means "ongoing". */
export function activeEventState(run: RunSave, nowSec?: number): ActiveEventState {
  const now = finiteNumber(nowSec, run.timeSec);
  const evs = run.events;
  if (!evs?.active) return { active: false, expired: false, remainingSec: 0 };
  const until = evs.activeUntil;
  if (until === undefined) {
    return { id: evs.active, active: true, expired: false, remainingSec: Infinity };
  }
  const active = now < until;
  return {
    id: evs.active,
    active,
    expired: !active,
    remainingSec: Math.max(0, until - now),
    activeUntil: until,
  };
}

/**
 * If the active event has expired (`activeUntil <= nowSec`), finish it with outcome `'expired'`
 * (non-terminal + cooldown) and return the finish result. Otherwise returns null.
 * Call this before `pickEvent` each tick for clean expiry bookkeeping.
 */
export function expireActiveEvent(run: RunSave, nowSec?: number): EventFinishResult | null {
  const state = activeEventState(run, nowSec);
  if (!state.active && state.expired && state.id) {
    return finishEvent(run, state.id, 'expired', nowSec);
  }
  return null;
}

/* ------------------------------ event safety ------------------------------ */

/**
 * Event safety valve: dynamic events create pressure and temporary setbacks, but NEVER
 * permanently destroy a safehouse, remove upgrades, permanently reduce resupply capacity, or
 * force player death. The engine must clamp any event effect to these rules; `campAttackImpact`
 * / `applyCampAttackPenalty` provide a safe default for `camp_attack`.
 */
const EVENT_SAFETY_DEF = {
  /** At most one dynamic event may be active at a time. */
  maxConcurrent: 1,
  /** Events never destroy safehouses / workbenches / lights permanently. */
  permanentBaseDestruction: false,
  /** Events never remove upgrade levels or reset base progress. */
  removeUpgrades: false,
  /** Events never force player death or make a situation unwinnable. */
  forceDeath: false,
  /** Events never permanently lower resupply capacity; losses are at most one phase. */
  permanentResupplyLoss: false,
  /** All event penalties are temporary and recoverable. */
  temporarySetbackOnly: true,
} as const;

export const EVENT_SAFETY: Readonly<typeof EVENT_SAFETY_DEF> = Object.freeze(EVENT_SAFETY_DEF);
export type EventSafetyPolicy = typeof EVENT_SAFETY;

/** Returns the immutable event-safety policy (never permanent base destruction, no forced death). */
export function eventSafety(): EventSafetyPolicy {
  return EVENT_SAFETY;
}

export interface CampAttackImpact {
  safehouseId: string;
  /** The base is never destroyed and upgrades are never removed. */
  baseIntact: true;
  barricadeLevel: number;
  /** Barricade L1+: the attack does not cost this phase's resupply allowance. */
  resupplyProtected: boolean;
  /** True when the attack may mark the current phase's resupply allowance as used (temporary). */
  reducesResupply: boolean;
  /** Barricade L3+: easier to repel (engine may ease enemy pressure / count). */
  repulseBonus: boolean;
}

/**
 * Safe impact summary for a `camp_attack` event at a safehouse (read-only):
 * barricade L1+ protects resupply; barricade L3+ gives a repulse bonus; the base itself and all
 * upgrades always remain intact. `applyCampAttackPenalty` applies the optional temporary
 * resupply loss when barricade L1 is missing.
 */
export function campAttackImpact(run: RunSave, safehouseId: string): CampAttackImpact {
  const lvl = baseUpgradeLevelOf(run, safehouseId);
  const protectedResupply = lvl >= 1;
  return {
    safehouseId,
    baseIntact: true,
    barricadeLevel: lvl,
    resupplyProtected: protectedResupply,
    reducesResupply: !protectedResupply,
    repulseBonus: lvl >= 3,
  };
}

function baseUpgradeLevelOf(run: RunSave, safehouseId: string): number {
  const base = run.bases?.[safehouseId];
  const raw = base?.upgrades?.barricade ?? 0;
  return Math.max(0, Math.min(3, toInt(raw)));
}

export interface CampAttackPenaltyOptions {
  nowSec?: number;
  /** Override resupply refresh key (default resupplyKey(run) = `${chapter}:${phase}`). */
  key?: string;
}

export interface CampAttackPenaltyResult {
  ok: boolean;
  safehouseId: string;
  key: string;
  impact: CampAttackImpact;
  /** True when this phase's resupply is unavailable as a result (or already was). */
  resupplyBlocked: boolean;
  /** Whether resupply was already taken for this key before the attack. */
  alreadyResupplied: boolean;
  /** True when this call consumed the current phase's resupply allowance. */
  changed: boolean;
  /** Always true: no upgrade/safehouse is ever removed. */
  baseIntact: true;
  reason?: string;
}

/**
 * Optional safe implementation of a `camp_attack` penalty:
 * - Never touches upgrades, safehouse state, or future phases.
 * - Barricade L1+: no effect (`resupplyBlocked: false`, `changed: false`, reason `barricade-protected`).
 * - Barricade L0: marks the current resupply key as used (this phase only; next phase refreshes),
 *   so the player loses at most the current phase's resupply allowance. If already resupplied,
 *   nothing changes (`alreadyResupplied: true`).
 */
export function applyCampAttackPenalty(
  run: RunSave,
  safehouseId: string,
  opts: CampAttackPenaltyOptions = {},
): CampAttackPenaltyResult {
  const impact = campAttackImpact(run, safehouseId);
  const key = opts.key ?? resupplyKey(run);
  const already = isResupplied(run, safehouseId, { key });
  if (impact.resupplyProtected) {
    return {
      ok: true, safehouseId, key, impact,
      resupplyBlocked: false, alreadyResupplied: already, changed: false, baseIntact: true,
      reason: 'barricade-protected',
    };
  }
  if (already) {
    return {
      ok: true, safehouseId, key, impact,
      resupplyBlocked: true, alreadyResupplied: true, changed: false, baseIntact: true,
      reason: 'already-resupplied',
    };
  }
  const base = ensureBase(run, safehouseId);
  base.resupplyDay = key;
  base.resupplyCount = 1;
  return {
    ok: true, safehouseId, key, impact,
    resupplyBlocked: true, alreadyResupplied: false, changed: true, baseIntact: true,
  };
}

/* ------------------------------ event anchors ----------------------------- */

export interface EventAnchorSafehouse {
  id: string;
  x: number;
  y: number;
  doorX?: number;
  doorY?: number;
}

/** Structural subset of world `V2MapDef` used for event anchoring (no world import needed). */
export interface EventAnchorMap {
  anchors?: Record<string, { x: number; y: number }>;
  safehouses?: readonly EventAnchorSafehouse[];
  entry?: { x: number; y: number };
}

export interface EventAnchor {
  x: number;
  y: number;
  source: 'anchor' | 'safehouse' | 'player';
  /** Anchor name or safehouse id when applicable. */
  id?: string;
}

/** Default anchor preference per event type: base-centric → nearest safehouse; arena → anchors; else player. */
export const EVENT_ANCHOR_KIND: Record<EventType, 'base' | 'player' | 'arena'> = {
  storm_front: 'arena',
  power_out: 'base',
  fence_fault: 'base',
  migration: 'arena',
  pack_hunt: 'player',
  distress_call: 'player',
  supply_drop: 'player',
  radio_signal: 'base',
  camp_attack: 'base',
};

const ARENA_ANCHOR_NAMES = ['arena', 'brawl', 'storm', 'lure', 'migration'];

function nearestSafehouse(
  houses: readonly EventAnchorSafehouse[],
  px: number,
  py: number,
): { id: string; x: number; y: number } | null {
  let best: { id: string; x: number; y: number } | null = null;
  let bestDist = Infinity;
  for (const sh of houses) {
    const ax = typeof sh.doorX === 'number' ? sh.doorX : sh.x;
    const ay = typeof sh.doorY === 'number' ? sh.doorY : sh.y;
    const d = Math.hypot(ax - px, ay - py);
    if (d < bestDist) {
      bestDist = d;
      best = { id: sh.id, x: ax, y: ay };
    }
  }
  return best;
}

/**
 * Resolve an anchor point for a dynamic event.
 * Order:
 * 1. Explicit `event.anchor` found in `map.anchors` → `{source:'anchor', id}`.
 * 2. Arena-type events (`storm_front`, `migration`): try `map.anchors[event.type]`, then
 *    `arena`/`brawl`/`storm`/`lure`/`migration`; else nearest safehouse to the player; else player.
 * 3. Base-type events (`camp_attack`, `power_out`, `fence_fault`, `radio_signal`): nearest
 *    safehouse to the player (door point if present, else center) → `{source:'safehouse', id}`;
 *    else player.
 * 4. Player-centric events (`pack_hunt`, `distress_call`, `supply_drop`): player position.
 *
 * `safehouses` defaults to `map.safehouses`. `map` may be a world `V2MapDef`.
 */
export function getEventAnchor(
  event: Pick<DynamicEventDef, 'type' | 'anchor'>,
  run: RunSave,
  map?: EventAnchorMap | null,
  safehouses?: readonly EventAnchorSafehouse[] | null,
): EventAnchor {
  const anchors = map?.anchors ?? {};
  if (event.anchor) {
    const a = anchors[event.anchor];
    if (a && Number.isFinite(a.x) && Number.isFinite(a.y)) {
      return { x: a.x, y: a.y, source: 'anchor', id: event.anchor };
    }
  }
  const px = finiteNumber(run.player?.x, finiteNumber(map?.entry?.x, 0));
  const py = finiteNumber(run.player?.y, finiteNumber(map?.entry?.y, 0));
  const houses = safehouses ?? map?.safehouses ?? [];
  const kind = EVENT_ANCHOR_KIND[event.type] ?? 'player';
  if (kind === 'arena') {
    for (const name of [event.type, ...ARENA_ANCHOR_NAMES]) {
      const a = anchors[name];
      if (a && Number.isFinite(a.x) && Number.isFinite(a.y)) {
        return { x: a.x, y: a.y, source: 'anchor', id: name };
      }
    }
    const near = nearestSafehouse(houses, px, py);
    if (near) return { x: near.x, y: near.y, source: 'safehouse', id: near.id };
    return { x: px, y: py, source: 'player' };
  }
  if (kind === 'base') {
    const near = nearestSafehouse(houses, px, py);
    if (near) return { x: near.x, y: near.y, source: 'safehouse', id: near.id };
    return { x: px, y: py, source: 'player' };
  }
  return { x: px, y: py, source: 'player' };
}

/**
 * Barricade L2 slow at a world point: returns the slow fraction (0 or 0.35) if `(x, y)` lies
 * within `DINO_SLOW_RADIUS` (360) of any safehouse with barricade L2+; else 0.
 * Engine: `speed *= 1 - dinoSlowAt(run, dino.x, dino.y, map.safehouses)`.
 */
export function dinoSlowAt(
  run: RunSave,
  x: number,
  y: number,
  safehouses: readonly EventAnchorSafehouse[] | null | undefined,
): number {
  let slow = 0;
  for (const sh of safehouses ?? []) {
    const s = dinoSlowNearSafehouse(run, sh.id);
    if (s <= 0) continue;
    if (Math.hypot(x - sh.x, y - sh.y) <= DINO_SLOW_RADIUS) slow = Math.max(slow, s);
  }
  return slow;
}

/* ========================================================================== */
/*  Day / night phases & wait rules                                           */
/* ========================================================================== */

/** Canonical phase order: day → dusk → night → predawn → dawn. */
export const phaseOrder: readonly TimePhase[] = ['day', 'dusk', 'night', 'predawn', 'dawn'];

/** Next phase in order, or null after `'dawn'`. */
export function nextPhase(phase: TimePhase): TimePhase | null {
  const idx = phaseOrder.indexOf(phase);
  if (idx < 0 || idx >= phaseOrder.length - 1) return null;
  return phaseOrder[idx + 1] ?? null;
}

export interface WaitRule {
  to: 'dusk' | 'dawn';
  label: string;
}

/**
 * Data-driven wait rules per chapter/current phase:
 * - Ch1: only while `day` → wait to `dusk` (the storm transition; engine must additionally
 *   ensure the storm/paddock trigger has not already fired — once it fires the phase is no
 *   longer `day`, so the option disappears naturally).
 * - Ch2: never (whole chapter is night).
 * - Ch3: only while `predawn` → wait to `dawn`.
 */
export const WAIT_RULES: Record<ChapterId, Partial<Record<TimePhase, readonly WaitRule[]>>> = {
  1: { day: [{ to: 'dusk', label: '等到黄昏' }] },
  2: {},
  3: { predawn: [{ to: 'dawn', label: '等到天亮' }] },
};

export interface WaitOption {
  to: 'dusk' | 'dawn';
  label: string;
  available: boolean;
  reason?: string;
}

export interface WaitOptionsInput {
  /** Bed level at the safehouse; when provided, < 2 makes options unavailable ('需要床铺 L2'). */
  bedLevel?: number;
  /** Raw gate (e.g. `bedCanWait(run, safehouseId)`); false → unavailable ('当前无法等待'). */
  canWait?: boolean;
}

/**
 * Wait options offered by the bed at the current chapter/phase.
 * Returns only phase-appropriate options; each carries `available`/`reason`:
 * - `opts.canWait === false` → unavailable, reason '当前无法等待'.
 * - `opts.bedLevel !== undefined && bedLevel < 2` → unavailable, reason '需要床铺 L2'.
 * - Otherwise available. Omit `opts` to get the raw phase rules (all available).
 */
export function waitOptionsFor(
  chapter: ChapterId,
  currentPhase: TimePhase,
  opts: WaitOptionsInput = {},
): WaitOption[] {
  const rules = WAIT_RULES[chapter]?.[currentPhase] ?? [];
  return rules.map((rule) => {
    let available = true;
    let reason: string | undefined;
    if (opts.canWait === false) {
      available = false;
      reason = '当前无法等待';
    } else if (opts.bedLevel !== undefined && opts.bedLevel < 2) {
      available = false;
      reason = '需要床铺 L2';
    }
    return { to: rule.to, label: rule.label, available, reason };
  });
}

/** Pure phase rule: can the player wait from `currentPhase` to `to` (ignores bed level)? */
export function canWaitTo(chapter: ChapterId, currentPhase: TimePhase, to: TimePhase): boolean {
  return (WAIT_RULES[chapter]?.[currentPhase] ?? []).some((r) => r.to === to);
}

/** In-fiction phase clock ranges, minutes since midnight [from, to). Matches chapters.ts PHASE_INFO clockBase. */
export const PHASE_CLOCK_RANGES: ReadonlyArray<{ phase: TimePhase; fromMin: number; toMin: number }> = [
  { phase: 'predawn', fromMin: 4 * 60 + 30, toMin: 5 * 60 + 45 },
  { phase: 'dawn', fromMin: 5 * 60 + 45, toMin: 6 * 60 + 30 },
  { phase: 'day', fromMin: 6 * 60 + 30, toMin: 17 * 60 + 30 },
  { phase: 'dusk', fromMin: 17 * 60 + 30, toMin: 19 * 60 + 30 },
  { phase: 'night', fromMin: 19 * 60 + 30, toMin: 24 * 60 },
  { phase: 'night', fromMin: 0, toMin: 4 * 60 + 30 },
];

/**
 * Map an in-fiction clock to a phase. Accepts minutes since midnight (number, wraps every 1440)
 * or an `'HH:MM'` string. Ranges (consistent with `chapters.ts` PHASE_INFO clockBase):
 * predawn 04:30–05:45, dawn 05:45–06:30, day 06:30–17:30, dusk 17:30–19:30, night 19:30–04:30.
 * Invalid input → `'day'` (defensive fallback).
 */
export function phaseForClock(clock: number | string): TimePhase {
  let minutes: number;
  if (typeof clock === 'string') {
    const m = /^\s*(\d{1,2}):(\d{2})\s*$/.exec(clock);
    if (!m) return 'day';
    const h = Number(m[1]);
    const min = Number(m[2]);
    if (!Number.isFinite(h) || !Number.isFinite(min) || h > 23 || min > 59) return 'day';
    minutes = h * 60 + min;
  } else if (typeof clock === 'number' && Number.isFinite(clock)) {
    minutes = ((Math.floor(clock) % 1440) + 1440) % 1440;
  } else {
    return 'day';
  }
  for (const range of PHASE_CLOCK_RANGES) {
    if (minutes >= range.fromMin && minutes < range.toMin) return range.phase;
  }
  return 'day';
}
