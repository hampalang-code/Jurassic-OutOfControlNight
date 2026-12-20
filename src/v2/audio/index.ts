/**
 * v2.0 audio integration helper (optional wrapper; task-18).
 *
 * `src/audio` stays the single source of truth for the soundscape. This
 * module only maps the v2.0 game context onto the 12 playable `MusicMood`s
 * plus the `silence`/title/select/ending states, so the v2 engine does not
 * have to duplicate the mapping table:
 *
 *   title screen          -> 'title'
 *   select screen         -> 'select'
 *   ending screen         -> 'ending'
 *   safehouse / base      -> 'safehouse'   (warm amber respite)
 *   T-Rex boss encounter  -> 'boss'        (huge escalating pursuit)
 *   other pursuit         -> 'chase'       (v1 chase, kept for v2)
 *   Ch3 free-for-all      -> 'climax'      (optional flag; v1 climax, kept)
 *   in-game by phase      -> 'day' | 'night' | 'dawn'
 *
 * Recommendation for the v2 engine:
 *   - call `moodForContext(...)` whenever the screen / phase / safehouse /
 *     pursuit flags change and pass the result to `engine.setMusic(...)`;
 *   - pass `phase` whenever it is known (it is the only way to reach
 *     `dawn` in Ch3: `phase: 'predawn'` -> 'night', `phase: 'dawn'` -> 'dawn');
 *   - pass `boss: true` for T-Rex encounters and `chase: true` for other
 *     dinosaur pursuits (they override the phase bed);
 *   - rain is independent: keep using `engine.setRain(...)` per map/phase.
 *
 * The 5 v2 moods and the 25 v2 SFX live in `src/audio` itself
 * (`MusicMood`, `SfxName`, `moodForContext` only returns mood names).
 */
import { MOOD_SPECS } from '../../audio/core';
import type { MusicMood } from '../../audio/types';

export type V2Chapter = 1 | 2 | 3;
export type V2ChapterRef = V2Chapter | 'ch1' | 'ch2' | 'ch3';
export type V2TimePhase = 'day' | 'dusk' | 'night' | 'predawn' | 'dawn';
export type V2Screen = 'title' | 'select' | 'prologue' | 'chapter-card' | 'game' | 'ending';

export interface MoodContext {
  /** 1 | 2 | 3 or 'ch1' | 'ch2' | 'ch3'. Used as a fallback when `phase` is absent. */
  chapter?: V2ChapterRef;
  /** Current time-of-day phase from game state. Takes precedence over `chapter`. */
  phase?: V2TimePhase;
  /** Normal pursuit (raptors, hunting pack, any dinosaur chase). */
  chase?: boolean;
  /** T-Rex boss encounter / pursuit — highest gameplay priority. */
  boss?: boolean;
  /** Player is inside a safehouse / base panel. */
  safehouse?: boolean;
  /** Optional convenience for the Ch3 free-for-all; maps to the v1 'climax' mood. */
  climax?: boolean;
  /** Screen-level override: title / select / ending short-circuit gameplay context. */
  screen?: V2Screen;
}

/** Per-phase in-game beds. `dusk` and `predawn` stay dark; only `dawn` lifts. */
export const V2_PHASE_MOODS: Record<V2TimePhase, MusicMood> = {
  day: 'day',
  dusk: 'night',
  night: 'night',
  predawn: 'night',
  dawn: 'dawn',
};

/**
 * Chapter fallback when no phase is provided. Ch3 defaults to the pre-dawn
 * `night` bed; pass `phase: 'dawn'` to move to `dawn` (release/relief).
 */
export const V2_CHAPTER_MOODS: Record<V2Chapter, MusicMood> = {
  1: 'day',
  2: 'night',
  3: 'night',
};

/** Non-gameplay screens that map directly onto a v1/v2 mood. */
export const V2_SCREEN_MOODS: Partial<Record<V2Screen, MusicMood>> = {
  title: 'title',
  select: 'select',
  ending: 'ending',
};

function normalizeChapter(chapter: V2ChapterRef | undefined): V2Chapter | null {
  if (chapter === undefined || chapter === null) return null;
  if (chapter === 1 || chapter === 2 || chapter === 3) return chapter;
  if (chapter === 'ch1') return 1;
  if (chapter === 'ch2') return 2;
  if (chapter === 'ch3') return 3;
  return null;
}

/** True when `mood` is a real, playable mood (not silence). */
export function isPlayableMood(mood: MusicMood): mood is Exclude<MusicMood, 'silence'> {
  return mood !== 'silence' && mood in MOOD_SPECS;
}

/**
 * Map a v2 game context to a `MusicMood`.
 *
 * Priority (highest first):
 *   1. screen `title` / `select` / `ending`
 *   2. `boss` -> 'boss'
 *   3. `climax` -> 'climax'
 *   4. `safehouse` -> 'safehouse'
 *   5. `chase` -> 'chase'
 *   6. `phase` -> day | night | night | night | dawn
 *   7. `chapter` fallback -> ch1 'day' | ch2 'night' | ch3 'night'
 *   8. default -> 'day'
 *
 * Unknown/omitted fields are ignored safely; the function never throws.
 */
export function moodForContext(context: MoodContext = {}): MusicMood {
  const ctx = context ?? {};
  if (ctx.screen === 'title') return 'title';
  if (ctx.screen === 'select') return 'select';
  if (ctx.screen === 'ending') return 'ending';
  if (ctx.boss) return 'boss';
  if (ctx.climax) return 'climax';
  if (ctx.safehouse) return 'safehouse';
  if (ctx.chase) return 'chase';
  if (ctx.phase && ctx.phase in V2_PHASE_MOODS) return V2_PHASE_MOODS[ctx.phase];
  const chapter = normalizeChapter(ctx.chapter);
  if (chapter !== null) return V2_CHAPTER_MOODS[chapter];
  return 'day';
}

/** Convenience: mood for a screen that is not gameplay (title / select / ending). */
export function moodForScreen(screen: V2Screen, context: MoodContext = {}): MusicMood {
  const mapped = V2_SCREEN_MOODS[screen];
  if (mapped) return mapped;
  return moodForContext({ ...context, screen });
}

export type { MusicMood } from '../../audio/types';
