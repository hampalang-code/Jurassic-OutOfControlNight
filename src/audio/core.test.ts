import { describe, expect, it } from 'vitest';
import {
  BEATS_PER_BAR,
  CHORDS,
  MOOD_COUNT,
  MOOD_IDS,
  MOOD_SPECS,
  MOTIF_LENGTHS,
  MOTIF_MAJOR,
  MOTIF_MINOR,
  MOTIF_RHYTHM,
  MUSIC_MOODS,
  SFX_COUNT,
  SFX_GLOBAL_MAX,
  SFX_LABELS,
  SFX_NAMES,
  SFX_NOTES,
  SFX_POLICY,
  SfxGate,
  clampRate,
  clampVolume,
  createRng,
  masterGainFor,
  moodStepSeconds,
  moodTotalSteps,
  motifNotes,
  mtof,
  rainMix,
} from './core';
import { SFX_BUILDERS } from './sfx';
import type { MoodId, MusicMood, SfxName } from './types';

/** v1.1 soundscape: 7 moods and 31 SFX that must keep working unchanged. */
const V1_MOOD_IDS: readonly MoodId[] = ['title', 'select', 'jungle', 'chase', 'interior', 'climax', 'ending'];
const V1_SFX_NAMES: readonly SfxName[] = [
  'ui_click',
  'ui_back',
  'ui_confirm',
  'step',
  'dodge',
  'hit',
  'hurt',
  'roar_trex',
  'roar_raptor',
  'bark_dilo',
  'spit',
  'stampede',
  'skill_grant',
  'skill_sattler',
  'skill_malcolm',
  'skill_muldoon',
  'trap',
  'flare',
  'tranq',
  'hammer',
  'zap',
  'pickup',
  'archive',
  'checkpoint',
  'radio',
  'alarm',
  'thunder',
  'boat',
  'fail',
  'personal_done',
  'heartbeat',
];

/** v2.0 realistic survival additions, in the exact order the engine expects. */
const V2_MOOD_IDS: readonly MoodId[] = ['day', 'night', 'safehouse', 'boss', 'dawn'];
const V2_SFX_NAMES: readonly SfxName[] = [
  'gun_pistol',
  'gun_shotgun',
  'gun_rifle',
  'gun_tranq',
  'gun_flare',
  'reload',
  'dry_fire',
  'shell_drop',
  'hit_flesh',
  'dino_hurt',
  'dino_death',
  'dino_limp',
  'body_fall',
  'explosion',
  'pickup_weapon',
  'pickup_ammo',
  'pickup_item',
  'craft',
  'upgrade',
  'save',
  'quest',
  'event_alert',
  'supply_drop',
  'splinter',
  'wood_break',
];

describe('original Nightfall motif', () => {
  it('is a five-note motif with an original contour', () => {
    expect(MOTIF_MINOR).toHaveLength(5);
    expect(MOTIF_MAJOR).toHaveLength(5);
    expect(MOTIF_MINOR).toEqual([0, 3, 7, 5, 2]);
    expect(MOTIF_MAJOR).toEqual([0, 4, 7, 5, 2]);
    // Up a minor third, up a fourth, down a tone, down a minor third.
    const contour = MOTIF_MINOR.slice(1).map((v, i) => v - MOTIF_MINOR[i]);
    expect(contour).toEqual([3, 4, -2, -3]);
    // Major variant only raises the third: the same contour, brighter mode.
    expect(MOTIF_MAJOR[0]).toBe(MOTIF_MINOR[0]);
    expect(MOTIF_MAJOR[2]).toBe(MOTIF_MINOR[2]);
    expect(MOTIF_MAJOR[3]).toBe(MOTIF_MINOR[3]);
    expect(MOTIF_MAJOR[4]).toBe(MOTIF_MINOR[4]);
    expect(MOTIF_MAJOR[1] - MOTIF_MINOR[1]).toBe(1);
  });

  it('expands to D-F-A-G-E in D minor and D-F#-A-G-E in D major', () => {
    const minor = motifNotes({ tonic: 62, intervals: MOTIF_MINOR });
    expect(minor.map((n) => n.midi)).toEqual([62, 65, 69, 67, 64]);
    expect(minor.map((n) => n.beat)).toEqual([0, 1.5, 2.5, 4.5, 5.5]);
    expect(minor.map((n) => n.beats)).toEqual([...MOTIF_LENGTHS]);
    const major = motifNotes({ tonic: 62, intervals: MOTIF_MAJOR, startBeat: 8 });
    expect(major.map((n) => n.midi)).toEqual([62, 66, 69, 67, 64]);
    expect(major.map((n) => n.beat)).toEqual([8, 9.5, 10.5, 12.5, 13.5]);
  });

  it('can be compressed for chase/climax without losing its identity', () => {
    const fast = motifNotes({ tonic: 74, intervals: MOTIF_MINOR, beatScale: 0.5 });
    expect(fast.map((n) => n.midi)).toEqual([74, 77, 81, 79, 76]);
    expect(fast[4].beat).toBeCloseTo(2.75, 5);
    expect(fast.every((n) => n.beat + n.beats <= 4)).toBe(true);
    expect(MOTIF_RHYTHM).toHaveLength(5);
  });
});

describe('mood songbook', () => {
  it('covers silence + twelve distinct moods with the v1 order preserved', () => {
    expect(MUSIC_MOODS).toEqual(['silence', ...V1_MOOD_IDS, ...V2_MOOD_IDS]);
    expect(MOOD_IDS).toHaveLength(12);
    expect(MOOD_COUNT).toBe(12);
    expect(MOOD_IDS.slice(0, 7)).toEqual(V1_MOOD_IDS);
    expect(MOOD_IDS.slice(7)).toEqual(V2_MOOD_IDS);
    expect(new Set(MUSIC_MOODS).size).toBe(13);
    expect(new Set(MOOD_IDS).size).toBe(12);
    for (const id of MOOD_IDS) {
      const spec = MOOD_SPECS[id];
      expect(spec.id).toBe(id);
      expect(spec.label.length).toBeGreaterThan(2);
      expect(spec.description.length).toBeGreaterThan(10);
    }
  });

  it('keeps the original seven moods intact', () => {
    expect(MOOD_SPECS.title.bpm).toBe(60);
    expect(MOOD_SPECS.select.bpm).toBe(92);
    expect(MOOD_SPECS.jungle.bpm).toBe(80);
    expect(MOOD_SPECS.chase.bpm).toBe(140);
    expect(MOOD_SPECS.interior.bpm).toBe(84);
    expect(MOOD_SPECS.climax.bpm).toBe(148);
    expect(MOOD_SPECS.ending.bpm).toBe(74);
    expect(MOOD_SPECS.title.chords.slice(0, 2)).toEqual(['Dm', 'Bb']);
    expect(MOOD_SPECS.ending.chords[0]).toBe('D');
    expect(MOOD_SPECS.ending.chords[MOOD_SPECS.ending.chords.length - 1]).toBe('D');
    expect(MOOD_SPECS.ending.motif).toEqual(MOTIF_MAJOR);
  });

  it('shares the motif across every mood: minor for tension, major for warmth', () => {
    const warm = new Set<MusicMood>(['ending', 'safehouse', 'dawn']);
    for (const id of MOOD_IDS) {
      const spec = MOOD_SPECS[id];
      expect(spec.motif).toHaveLength(5);
      expect(spec.motif[0]).toBe(0);
      expect(spec.motif[2]).toBe(7);
      expect(spec.motif[3]).toBe(5);
      expect(spec.motif[4]).toBe(2);
      // The same D-F-A-G-E contour: minor third for tension, major for warmth.
      expect(spec.motif[1], id).toBe(warm.has(id) ? 4 : 3);
    }
    for (const id of ['ending', 'safehouse', 'dawn'] as const) {
      expect(MOOD_SPECS[id].motif).toEqual(MOTIF_MAJOR);
    }
    for (const id of ['title', 'select', 'jungle', 'chase', 'interior', 'climax', 'day', 'night', 'boss'] as const) {
      expect(MOOD_SPECS[id].motif).toEqual(MOTIF_MINOR);
    }
  });

  it('has valid chord progressions, tempos and loop geometry', () => {
    const bpms = new Set<number>();
    const progressions = new Set<string>();
    for (const id of MOOD_IDS) {
      const spec = MOOD_SPECS[id];
      expect(spec.chords).toHaveLength(spec.bars);
      for (const chord of spec.chords) {
        const def = CHORDS[chord];
        expect(def, `${id}: unknown chord ${chord}`).toBeDefined();
        expect(def.pad).toHaveLength(3);
      }
      expect(spec.bpm).toBeGreaterThanOrEqual(55);
      expect(spec.bpm).toBeLessThanOrEqual(160);
      expect(spec.bars).toBe(8);
      expect(spec.trim).toBeGreaterThan(0.5);
      expect(spec.trim).toBeLessThanOrEqual(1);
      expect(spec.fadeIn).toBeGreaterThanOrEqual(0.8);
      expect(spec.fadeOut).toBeGreaterThanOrEqual(0.8);
      expect(moodTotalSteps(spec)).toBe(spec.bars * BEATS_PER_BAR * 4);
      expect(moodTotalSteps(spec)).toBe(128);
      expect(moodStepSeconds(spec)).toBeCloseTo(60 / spec.bpm / 4, 6);
      bpms.add(spec.bpm);
      progressions.add(spec.chords.join('-'));
    }
    // Every mood has its own tempo. Title and climax deliberately share the
    // v1 progression (Dm-Bb-F-C-Dm-Bb-Gm-A), so v1 yields 6 + 1 shared = 7
    // distinct progressions; the five v2 moods each add a brand-new one.
    expect(bpms.size).toBe(MOOD_IDS.length);
    expect(progressions.size).toBeGreaterThanOrEqual(11);
    const v1Progressions = new Set(V1_MOOD_IDS.map((id) => MOOD_SPECS[id].chords.join('-')));
    const v2Progressions = V2_MOOD_IDS.map((id) => MOOD_SPECS[id].chords.join('-'));
    expect(new Set(v2Progressions).size).toBe(V2_MOOD_IDS.length);
    for (const progression of v2Progressions) {
      expect(v1Progressions.has(progression)).toBe(false);
    }
    // v2 additions to the shared chord dictionary.
    expect(CHORDS.Em).toBeDefined();
    expect(CHORDS.Eb).toBeDefined();
  });

  it('spans a restrained tempo range and controlled loudness trims', () => {
    expect(MOOD_SPECS.title.bpm).toBeLessThan(MOOD_SPECS.chase.bpm);
    expect(MOOD_SPECS.chase.bpm).toBeLessThanOrEqual(150);
    expect(MOOD_SPECS.climax.bpm).toBeLessThanOrEqual(150);
    expect(MOOD_SPECS.ending.bpm).toBeLessThan(MOOD_SPECS.select.bpm);
    for (const id of MOOD_IDS) {
      expect(MOOD_SPECS[id].trim).toBeGreaterThanOrEqual(0.9);
    }
  });

  it('gives the v2 moods distinct musical directions', () => {
    // day: overcast tropical adventure — brighter & more mobile than jungle,
    // still minor with a low-brass shadow and a full melodic statement.
    expect(MOOD_SPECS.day.bpm).toBeGreaterThan(MOOD_SPECS.jungle.bpm);
    expect(MOOD_SPECS.day.bpm).toBeLessThan(MOOD_SPECS.chase.bpm);
    expect(MOOD_SPECS.day.chords[0]).toBe('Dm');
    expect(MOOD_SPECS.day.chords).toContain('G');
    expect(MOOD_SPECS.day.tonic).toBe(74);

    // night: slow dark survival dread with low tonic and sparse motif.
    expect(MOOD_SPECS.night.bpm).toBeLessThan(MOOD_SPECS.ending.bpm);
    expect(MOOD_SPECS.night.bpm).toBeLessThanOrEqual(70);
    expect(MOOD_SPECS.night.chords).toContain('Gm');
    expect(MOOD_SPECS.night.tonic).toBe(62);

    // safehouse: warm D-major respite between night and day tempos.
    expect(MOOD_SPECS.safehouse.motif).toEqual(MOTIF_MAJOR);
    expect(MOOD_SPECS.safehouse.bpm).toBeGreaterThan(MOOD_SPECS.night.bpm);
    expect(MOOD_SPECS.safehouse.bpm).toBeLessThan(MOOD_SPECS.day.bpm);
    expect(MOOD_SPECS.safehouse.chords[0]).toBe('D');
    expect(MOOD_SPECS.safehouse.chords).toContain('Em');

    // boss: fastest, heaviest, bII (Eb) menace and an A-dominant turnaround.
    expect(MOOD_SPECS.boss.bpm).toBeGreaterThan(MOOD_SPECS.climax.bpm);
    expect(MOOD_SPECS.boss.bpm).toBeGreaterThan(MOOD_SPECS.chase.bpm);
    expect(MOOD_SPECS.boss.bpm).toBeLessThanOrEqual(160);
    expect(MOOD_SPECS.boss.chords).toContain('Eb');
    expect(MOOD_SPECS.boss.chords[MOOD_SPECS.boss.chords.length - 1]).toBe('A');

    // dawn: resolved major motif that starts and ends on the tonic D.
    expect(MOOD_SPECS.dawn.motif).toEqual(MOTIF_MAJOR);
    expect(MOOD_SPECS.dawn.tonic).toBe(62);
    expect(MOOD_SPECS.dawn.chords[0]).toBe('D');
    expect(MOOD_SPECS.dawn.chords[MOOD_SPECS.dawn.chords.length - 1]).toBe('D');
    expect(MOOD_SPECS.dawn.chords).toContain('Em');
    // Distinct from the v1 ending: different progression, slower and more spacious than safehouse.
    expect(MOOD_SPECS.dawn.chords.join('-')).not.toBe(MOOD_SPECS.ending.chords.join('-'));
    expect(MOOD_SPECS.dawn.bpm).toBeLessThan(MOOD_SPECS.safehouse.bpm);
  });
});

describe('SFX policy and gate', () => {
  it('covers all 56 SFX (31 v1 + 25 v2) with labels and sane throttle policy', () => {
    expect(SFX_NAMES).toHaveLength(56);
    expect(SFX_COUNT).toBe(56);
    expect(new Set(SFX_NAMES).size).toBe(56);
    // The original 31 keep their exact names and order.
    expect(SFX_NAMES.slice(0, V1_SFX_NAMES.length)).toEqual(V1_SFX_NAMES);
    expect(SFX_NAMES.slice(V1_SFX_NAMES.length)).toEqual(V2_SFX_NAMES);
    for (const name of SFX_NAMES) {
      expect(SFX_POLICY[name], name).toBeDefined();
      expect(SFX_LABELS[name], name).toBeTruthy();
      const p = SFX_POLICY[name];
      expect(p.cooldownMs, name).toBeGreaterThanOrEqual(40);
      expect(p.durationMs, name).toBeGreaterThanOrEqual(p.cooldownMs);
      expect(p.maxConcurrent, name).toBeGreaterThanOrEqual(1);
      expect(p.gain, name).toBeGreaterThan(0.5);
      expect(p.gain, name).toBeLessThanOrEqual(1.1);
    }
    expect(Object.keys(SFX_POLICY).sort()).toEqual([...SFX_NAMES].sort());
    expect(Object.keys(SFX_LABELS).sort()).toEqual([...SFX_NAMES].sort());
    expect(SFX_GLOBAL_MAX).toBeLessThan(SFX_NAMES.length);
  });

  it('has an exhaustive builder for every SFX name', () => {
    expect(V2_SFX_NAMES).toHaveLength(25);
    expect(Object.keys(SFX_BUILDERS).sort()).toEqual([...SFX_NAMES].sort());
    for (const name of SFX_NAMES) {
      expect(typeof SFX_BUILDERS[name], name).toBe('function');
    }
    // The v2 additions are documented in SFX_NOTES (preview / integration notes).
    for (const name of V2_SFX_NAMES) {
      expect(SFX_NOTES[name], name).toBeTruthy();
    }
    // Old notes must remain available as well.
    for (const name of ['step', 'heartbeat', 'roar_trex', 'skill_grant', 'fail', 'personal_done'] as const) {
      expect(SFX_NOTES[name], name).toBeTruthy();
    }
  });

  it('gives the new weapons, impacts and stingers realistic timing budgets', () => {
    // Pistol keeps up with the 0.32s fire rate; shotgun/rifle have long tails.
    expect(SFX_POLICY.gun_pistol.cooldownMs).toBeLessThanOrEqual(100);
    expect(SFX_POLICY.gun_pistol.durationMs).toBeGreaterThanOrEqual(400);
    expect(SFX_POLICY.gun_shotgun.cooldownMs).toBeGreaterThan(SFX_POLICY.gun_pistol.cooldownMs);
    expect(SFX_POLICY.gun_shotgun.durationMs).toBeGreaterThanOrEqual(900);
    expect(SFX_POLICY.gun_rifle.durationMs).toBeGreaterThanOrEqual(900);
    expect(SFX_POLICY.reload.durationMs).toBeGreaterThanOrEqual(800);
    expect(SFX_POLICY.dino_death.cooldownMs).toBeGreaterThan(SFX_POLICY.dino_hurt.cooldownMs);
    expect(SFX_POLICY.dino_death.durationMs).toBeGreaterThanOrEqual(1800);
    expect(SFX_POLICY.explosion.durationMs).toBeGreaterThanOrEqual(1800);
    // Rapid foley can overlap.
    for (const name of ['shell_drop', 'hit_flesh', 'splinter'] as const) {
      expect(SFX_POLICY[name].maxConcurrent, name).toBeGreaterThanOrEqual(4);
    }
    // Heavy one-shot stingers don't stack up.
    for (const name of ['explosion', 'dino_death', 'upgrade', 'supply_drop', 'event_alert'] as const) {
      expect(SFX_POLICY[name].maxConcurrent, name).toBeLessThanOrEqual(2);
    }
  });

  it('throttles step and heartbeat for repeated per-frame or per-beat calls', () => {
    const gate = new SfxGate();
    const step = SFX_POLICY.step;
    expect(gate.tryAcquire('step', 1000).ok).toBe(true);
    expect(gate.tryAcquire('step', 1050)).toEqual({ ok: false, reason: 'cooldown' });
    // Repeated per-frame calls at 16.7ms: only one accepted per cooldown window.
    let accepted = 0;
    const gate2 = new SfxGate();
    for (let t = 0; t < 1000; t += 16.7) {
      if (gate2.tryAcquire('step', t).ok) accepted += 1;
    }
    expect(accepted).toBeLessThanOrEqual(Math.ceil(1000 / step.cooldownMs) + 1);
    expect(accepted).toBeGreaterThanOrEqual(5);

    // Heartbeat at 800ms intervals is always accepted; at 100ms only every ~450ms.
    const hb = new SfxGate();
    let hbAccepted = 0;
    for (let t = 0; t < 5000; t += 800) {
      if (hb.tryAcquire('heartbeat', t).ok) hbAccepted += 1;
    }
    expect(hbAccepted).toBe(7);
    const hbSpam = new SfxGate();
    let spamAccepted = 0;
    for (let t = 0; t < 5000; t += 100) {
      if (hbSpam.tryAcquire('heartbeat', t).ok) spamAccepted += 1;
    }
    expect(spamAccepted).toBeLessThanOrEqual(12);
    expect(spamAccepted).toBeGreaterThanOrEqual(9);
  });

  it('enforces per-sound concurrency and the global cap, then expires leases', () => {
    // Custom policy lets us exercise the concurrency cap independently of cooldown.
    const testPolicy: Record<SfxName, { cooldownMs: number; durationMs: number; maxConcurrent: number; gain: number }> = {
      ...SFX_POLICY,
      ui_click: { cooldownMs: 10, durationMs: 1000, maxConcurrent: 2, gain: 1 },
      ui_back: { cooldownMs: 10, durationMs: 600, maxConcurrent: 2, gain: 1 },
      ui_confirm: { cooldownMs: 10, durationMs: 400, maxConcurrent: 2, gain: 1 },
    };
    const burst = new SfxGate(SFX_GLOBAL_MAX, testPolicy);
    expect(burst.tryAcquire('ui_click', 0).ok).toBe(true);
    expect(burst.tryAcquire('ui_click', 20).ok).toBe(true);
    expect(burst.tryAcquire('ui_click', 40)).toEqual({ ok: false, reason: 'limit' });
    expect(burst.activeCount(40, 'ui_click')).toBe(2);
    // Once leases expire the sound becomes available again.
    expect(burst.tryAcquire('ui_click', 1020).ok).toBe(true);

    // Global cap: max 2 concurrent sounds.
    const small = new SfxGate(2, testPolicy);
    expect(small.tryAcquire('ui_click', 100).ok).toBe(true);
    expect(small.tryAcquire('ui_back', 100).ok).toBe(true);
    expect(small.tryAcquire('ui_confirm', 100)).toEqual({ ok: false, reason: 'limit' });
    // After the shorter leases expire, slots free up (ui_click lasts 1000ms, ui_back 600ms).
    expect(small.tryAcquire('ui_confirm', 701).ok).toBe(true);
    expect(small.activeCount(701)).toBe(2); // ui_click (until 1100) + ui_confirm (until 1101)
    expect(small.activeCount(1102)).toBe(0);
  });

  it('tracks cooldown remaining and resets cleanly', () => {
    const gate = new SfxGate();
    gate.tryAcquire('roar_trex', 5000);
    expect(gate.remainingCooldown('roar_trex', 5000 + 600)).toBe(SFX_POLICY.roar_trex.cooldownMs - 600);
    expect(gate.remainingCooldown('roar_trex', 5000 + 5000)).toBe(0);
    expect(gate.activeCount(5000 + 600)).toBe(1);
    expect(gate.tryAcquire('roar_trex', 5000 + SFX_POLICY.roar_trex.cooldownMs).ok).toBe(true);
    expect(gate.activeCount(5000 + SFX_POLICY.roar_trex.cooldownMs + 1)).toBe(2);
    gate.reset();
    expect(gate.activeCount(5000 + 600)).toBe(0);
    expect(gate.tryAcquire('roar_trex', 5001).ok).toBe(true);
  });

  it('does not consume cooldown or slots for rejected calls', () => {
    const gate = new SfxGate(1);
    expect(gate.tryAcquire('hit', 100).ok).toBe(true);
    expect(gate.tryAcquire('pickup', 100)).toEqual({ ok: false, reason: 'limit' });
    // pickup's cooldown must still be untouched once the slot frees.
    expect(gate.remainingCooldown('pickup', 100)).toBe(0);
    const t = 100 + SFX_POLICY.hit.durationMs + 1;
    expect(gate.tryAcquire('pickup', t).ok).toBe(true);
  });
});

describe('rain curve & volume mapping', () => {
  it('is silent at 0 and monotonic across layers', () => {
    const dry = rainMix(0);
    expect(dry.hiss).toBe(0);
    expect(dry.body).toBe(0);
    expect(dry.patter).toBe(0);
    expect(dry.wind).toBe(0);
    let prev = rainMix(0);
    for (let i = 1; i <= 10; i++) {
      const cur = rainMix(i / 10);
      expect(cur.hiss).toBeGreaterThanOrEqual(prev.hiss);
      expect(cur.body).toBeGreaterThanOrEqual(prev.body);
      expect(cur.patter).toBeGreaterThanOrEqual(prev.patter);
      expect(cur.wind).toBeGreaterThanOrEqual(prev.wind);
      expect(cur.hissCutoff).toBeGreaterThanOrEqual(prev.hissCutoff);
      expect(cur.bodyCutoff).toBeGreaterThanOrEqual(prev.bodyCutoff);
      expect(cur.windCutoff).toBeGreaterThanOrEqual(prev.windCutoff);
      prev = cur;
    }
    const full = rainMix(1);
    expect(full.hiss).toBeGreaterThan(0.4);
    expect(full.body).toBeGreaterThan(0.5);
    expect(full.wind).toBeGreaterThan(0.4);
    expect(full.hissCutoff).toBeLessThanOrEqual(6500);
    // Clamps out-of-range and non-finite input.
    expect(rainMix(5)).toEqual(full);
    expect(rainMix(-2)).toEqual(dry);
    expect(rainMix(Number.NaN)).toEqual(dry);
  });

  it('clamps volume / rate / gain and maps volume monotonically', () => {
    expect(clampVolume(-1)).toBe(0);
    expect(clampVolume(2)).toBe(1);
    expect(clampVolume(Number.NaN)).toBe(0);
    expect(clampRate(0.01)).toBe(0.5);
    expect(clampRate(99)).toBe(2);
    expect(clampRate(Number.NaN)).toBe(0.5);
    expect(masterGainFor(0)).toBe(0);
    expect(masterGainFor(1)).toBe(1);
    expect(masterGainFor(0.8)).toBeGreaterThan(0.6);
    expect(masterGainFor(0.8)).toBeLessThan(0.8);
    expect(masterGainFor(0.5)).toBeLessThan(masterGainFor(0.8));
    // Never exceeds 1, so the compressor sees the same operating range.
    expect(masterGainFor(10)).toBe(1);
  });

  it('provides deterministic rng and midi pitch helpers', () => {
    const a = createRng(42);
    const b = createRng(42);
    const seqA = Array.from({ length: 8 }, () => a());
    const seqB = Array.from({ length: 8 }, () => b());
    expect(seqA).toEqual(seqB);
    expect(seqA.every((v) => v >= 0 && v < 1)).toBe(true);
    expect(mtof(69)).toBe(440);
    expect(mtof(81)).toBeCloseTo(880, 5);
    expect(mtof(57)).toBeCloseTo(220, 5);
  });
});
