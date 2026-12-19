import { describe, expect, it } from 'vitest';
import {
  BEATS_PER_BAR,
  CHORDS,
  MOOD_IDS,
  MOOD_SPECS,
  MOTIF_LENGTHS,
  MOTIF_MAJOR,
  MOTIF_MINOR,
  MOTIF_RHYTHM,
  MUSIC_MOODS,
  SFX_GLOBAL_MAX,
  SFX_LABELS,
  SFX_NAMES,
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
import type { SfxName } from './types';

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
  it('covers silence + seven distinct moods', () => {
    expect(MUSIC_MOODS).toEqual(['silence', 'title', 'select', 'jungle', 'chase', 'interior', 'climax', 'ending']);
    expect(MOOD_IDS).toHaveLength(7);
    for (const id of MOOD_IDS) {
      expect(MOOD_SPECS[id].id).toBe(id);
    }
  });

  it('shares the motif across every mood and lifts it to major for the ending', () => {
    for (const id of MOOD_IDS) {
      const spec = MOOD_SPECS[id];
      expect(spec.motif).toHaveLength(5);
      expect(spec.motif[0]).toBe(0);
      expect(spec.motif[2]).toBe(7);
      expect(spec.motif[3]).toBe(5);
      expect(spec.motif[4]).toBe(2);
      // D minor third for the tense moods, major third only for dawn.
      expect(spec.motif[1]).toBe(id === 'ending' ? 4 : 3);
    }
    expect(MOOD_SPECS.ending.motif).toEqual(MOTIF_MAJOR);
  });

  it('has valid chord progressions, tempos and loop geometry', () => {
    const bpms = new Set<number>();
    const progressions = new Set<string>();
    for (const id of MOOD_IDS) {
      const spec = MOOD_SPECS[id];
      expect(spec.chords).toHaveLength(spec.bars);
      for (const chord of spec.chords) {
        expect(CHORDS[chord], `${id}: unknown chord ${chord}`).toBeDefined();
      }
      expect(spec.bpm).toBeGreaterThanOrEqual(55);
      expect(spec.bpm).toBeLessThanOrEqual(160);
      expect(spec.trim).toBeGreaterThan(0.5);
      expect(spec.trim).toBeLessThanOrEqual(1);
      expect(spec.fadeIn).toBeGreaterThanOrEqual(0.8);
      expect(spec.fadeOut).toBeGreaterThanOrEqual(0.8);
      expect(moodTotalSteps(spec)).toBe(spec.bars * BEATS_PER_BAR * 4);
      expect(moodStepSeconds(spec)).toBeCloseTo(60 / spec.bpm / 4, 6);
      bpms.add(spec.bpm);
      progressions.add(spec.chords.join('-'));
    }
    // Every mood has its own tempo, and at least four distinct progressions.
    expect(bpms.size).toBe(MOOD_IDS.length);
    expect(progressions.size).toBeGreaterThanOrEqual(4);
    expect(MOOD_SPECS.title.chords.slice(0, 2)).toEqual(['Dm', 'Bb']);
    expect(MOOD_SPECS.ending.chords[0]).toBe('D');
    expect(MOOD_SPECS.ending.chords[MOOD_SPECS.ending.chords.length - 1]).toBe('D');
  });

  it('spans a restrained tempo range and controlled loudness trims', () => {
    expect(MOOD_SPECS.title.bpm).toBeLessThan(MOOD_SPECS.chase.bpm);
    expect(MOOD_SPECS.chase.bpm).toBeLessThanOrEqual(150);
    expect(MOOD_SPECS.climax.bpm).toBeLessThanOrEqual(150);
    expect(MOOD_SPECS.ending.bpm).toBeLessThan(MOOD_SPECS.select.bpm);
  });
});

describe('SFX policy and gate', () => {
  it('covers all 31 SFX with labels and sane throttle policy', () => {
    expect(SFX_NAMES).toHaveLength(31);
    expect(new Set(SFX_NAMES).size).toBe(31);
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
    expect(SFX_GLOBAL_MAX).toBeLessThan(SFX_NAMES.length);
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
