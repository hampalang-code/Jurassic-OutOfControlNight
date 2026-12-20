import { describe, expect, it } from 'vitest';
import { MOOD_IDS } from '../../audio/core';
import {
  V2_CHAPTER_MOODS,
  V2_PHASE_MOODS,
  V2_SCREEN_MOODS,
  isPlayableMood,
  moodForContext,
  moodForScreen,
  type MoodContext,
  type V2TimePhase,
} from './index';

describe('v2 audio mood mapping', () => {
  it('maps every phase and chapter to a real playable mood', () => {
    for (const phase of Object.keys(V2_PHASE_MOODS) as V2TimePhase[]) {
      const mood = moodForContext({ phase });
      expect(MOOD_IDS, phase).toContain(mood);
      expect(isPlayableMood(mood), phase).toBe(true);
    }
    for (const chapter of [1, 2, 3] as const) {
      expect(MOOD_IDS).toContain(V2_CHAPTER_MOODS[chapter]);
      expect(moodForContext({ chapter })).toBe(V2_CHAPTER_MOODS[chapter]);
    }
    for (const mood of Object.values(V2_SCREEN_MOODS)) {
      expect(mood).toBeDefined();
      expect(MOOD_IDS).toContain(mood);
    }
  });

  it('maps the day -> night -> dawn arc used by the three chapters', () => {
    expect(moodForContext({ chapter: 1, phase: 'day' })).toBe('day');
    expect(moodForContext({ chapter: 1, phase: 'dusk' })).toBe('night');
    expect(moodForContext({ chapter: 1, phase: 'night' })).toBe('night');
    expect(moodForContext({ chapter: 2, phase: 'night' })).toBe('night');
    expect(moodForContext({ chapter: 3, phase: 'predawn' })).toBe('night');
    expect(moodForContext({ chapter: 3, phase: 'dawn' })).toBe('dawn');
    // Without a phase, chapters fall back to their base bed (Ch3 stays dark
    // until the engine passes phase: 'dawn').
    expect(moodForContext({ chapter: 1 })).toBe('day');
    expect(moodForContext({ chapter: 2 })).toBe('night');
    expect(moodForContext({ chapter: 3 })).toBe('night');
    // 'ch1'/'ch2'/'ch3' string refs work too.
    expect(moodForContext({ chapter: 'ch1' })).toBe('day');
    expect(moodForContext({ chapter: 'ch2' })).toBe('night');
    expect(moodForContext({ chapter: 'ch3', phase: 'dawn' })).toBe('dawn');
  });

  it('gives safehouse, boss, climax and chase the right priority', () => {
    // Boss beats everything in gameplay (even a safehouse flag / phase).
    expect(moodForContext({ chapter: 2, phase: 'night', boss: true, safehouse: true })).toBe('boss');
    expect(moodForContext({ phase: 'day', boss: true })).toBe('boss');
    // Ch3 brawl can opt into the v1 climax; boss still outranks it.
    expect(moodForContext({ phase: 'predawn', climax: true })).toBe('climax');
    expect(moodForContext({ phase: 'predawn', climax: true, boss: true })).toBe('boss');
    // Safehouse respite beats chase and the phase bed...
    expect(moodForContext({ chapter: 2, phase: 'night', safehouse: true })).toBe('safehouse');
    expect(moodForContext({ chapter: 2, phase: 'night', safehouse: true, chase: true })).toBe('safehouse');
    // ...and a plain chase beats the phase bed.
    expect(moodForContext({ chapter: 1, phase: 'day', chase: true })).toBe('chase');
    expect(moodForContext({ chapter: 3, phase: 'dawn', chase: true })).toBe('chase');
  });

  it('handles title / select / ending screens and defaults safely', () => {
    expect(moodForContext({ screen: 'title' })).toBe('title');
    expect(moodForContext({ screen: 'select' })).toBe('select');
    expect(moodForContext({ screen: 'ending', chapter: 3, phase: 'dawn' })).toBe('ending');
    // prologue / chapter-card / game fall through to the chapter/phase context.
    expect(moodForContext({ screen: 'prologue', chapter: 1, phase: 'day' })).toBe('day');
    expect(moodForContext({ screen: 'chapter-card', chapter: 2, phase: 'night' })).toBe('night');
    expect(moodForContext({ screen: 'game', chapter: 3, phase: 'dawn' })).toBe('dawn');
    expect(moodForScreen('title')).toBe('title');
    expect(moodForScreen('select')).toBe('select');
    expect(moodForScreen('ending')).toBe('ending');
    expect(moodForScreen('game', { chapter: 3, phase: 'dawn' })).toBe('dawn');
    // Empty / unknown context never throws and falls back to a playable mood.
    expect(moodForContext()).toBe('day');
    expect(moodForContext({} as MoodContext)).toBe('day');
    expect(moodForContext({ phase: 'bogus' as V2TimePhase })).toBe('day');
    expect(moodForContext({ chapter: 'ch9' as never })).toBe('day');
    expect(isPlayableMood(moodForContext())).toBe(true);
    expect(isPlayableMood('silence')).toBe(false);
  });
});
