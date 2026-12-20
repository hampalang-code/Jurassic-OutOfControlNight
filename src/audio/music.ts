/**
 * Original score for 《侏罗纪公园：失控之夜》.
 *
 * Every mood is synthesised live from oscillators, noise, filters and
 * envelopes and scheduled on a 16th-note lookahead grid, so loops have no
 * buffer seam and mood changes can crossfade cleanly. All twelve moods
 * share one original five-note "Nightfall" motif (see core.ts):
 *   D - F - A - G - E  (minor)  ->  D - F# - A - G - E  (major, warm/dawn)
 * The motif is re-orchestrated, re-tempoed and re-harmonised per mood.
 *
 * v1.1 moods: title, select, jungle, chase, interior, climax, ending.
 * v2.0 moods: day (overcast tropical adventure), night (storm survival
 * dread), safehouse (warm amber respite), boss (huge T-Rex pursuit,
 * escalating) and dawn (release/relief, resolved major motif, bittersweet).
 * No film themes, samples or network resources are used.
 */
import {
  BEATS_PER_BAR,
  CHORDS,
  MOOD_SPECS,
  STEPS_PER_BEAT,
  clamp,
  createRng,
  mtof,
  motifNotes,
  moodStepSeconds,
  moodTotalSteps,
  type MoodSpec,
} from './core';
import {
  VoiceManager,
  playDrone,
  playNoise,
  playTone,
  rampParam,
  type DroneOpts,
  type EnvSpec,
  type NoiseBank,
  type NoiseOpts,
  type ToneOpts,
  type Voice,
} from './dsp';
import type { MoodId } from './types';

/** Soft ceiling so a dense mood can never spiral into runaway voice counts. */
const MUSIC_VOICE_CAP = 120;

export interface MoodBaseEnv {
  ctx: AudioContext;
  noise: NoiseBank;
  musicBus: AudioNode;
}

interface PlayerEnv {
  ctx: AudioContext;
  noise: NoiseBank;
  vm: VoiceManager;
  musicBus: AudioNode;
}

type ToneNoStart = Omit<ToneOpts, 'start' | 'tag'>;
type NoiseNoStart = Omit<NoiseOpts, 'start' | 'tag'>;

/* ------------------------------------------------------------------ */
/* Composer: instrument helpers + event registration                  */
/* ------------------------------------------------------------------ */

class Composer {
  readonly events = new Map<number, Array<(t: number) => void>>();
  readonly spec: MoodSpec;
  readonly bd: number;
  readonly barDur: number;
  readonly totalSteps: number;
  readonly rng: () => number;
  private readonly env: PlayerEnv;
  private readonly dest: AudioNode;

  constructor(env: PlayerEnv, dest: AudioNode, spec: MoodSpec) {
    this.env = env;
    this.dest = dest;
    this.spec = spec;
    this.bd = 60 / spec.bpm;
    this.barDur = this.bd * BEATS_PER_BAR;
    this.totalSteps = moodTotalSteps(spec);
    let seed = 0x9e3779b9;
    for (let i = 0; i < spec.id.length; i++) seed = (Math.imul(seed, 31) + spec.id.charCodeAt(i)) >>> 0;
    this.rng = createRng(seed);
  }

  private get capped(): boolean {
    return this.env.vm.total >= MUSIC_VOICE_CAP;
  }

  /** Register a callback at an absolute beat position inside the loop. */
  at(beat: number, play: (t: number) => void): void {
    let step = Math.round(beat * STEPS_PER_BEAT) % this.totalSteps;
    if (step < 0) step += this.totalSteps;
    const list = this.events.get(step);
    if (list) list.push(play);
    else this.events.set(step, [play]);
  }

  chord(bar: number): (typeof CHORDS)[string] {
    const names = this.spec.chords;
    const name = names[((bar % names.length) + names.length) % names.length];
    return CHORDS[name];
  }

  beats(n: number): number {
    return n * this.bd;
  }

  tone(t: number, opts: ToneNoStart): void {
    if (this.capped) return;
    playTone(this.env.ctx, this.env.vm, this.dest, { ...opts, start: t, tag: 'music' });
  }

  private noise(t: number, opts: NoiseNoStart): void {
    if (this.capped) return;
    playNoise(this.env.ctx, this.env.vm, this.env.noise, this.dest, { ...opts, start: t, tag: 'music' });
  }

  /** Register a motif statement; `play` gets absolute time, pitch and beats. */
  motif(
    startBeat: number,
    play: (t: number, midi: number, beats: number, index: number) => void,
    opts?: { tonic?: number; intervals?: readonly number[]; rhythm?: readonly number[]; lengths?: readonly number[]; beatScale?: number },
  ): void {
    const notes = motifNotes({
      startBeat,
      tonic: opts?.tonic ?? this.spec.tonic,
      intervals: opts?.intervals ?? this.spec.motif,
      rhythm: opts?.rhythm,
      lengths: opts?.lengths,
      beatScale: opts?.beatScale,
    });
    for (const n of notes) {
      this.at(n.beat, (t) => {
        if (this.capped) return;
        play(t, n.midi, n.beats, n.index);
      });
    }
  }

  /* ---------------- drums & percussion ---------------- */

  kick(t: number, gain = 1, soft = false): void {
    if (soft) {
      this.tone(t, {
        freq: 96,
        glideTo: 46,
        glideTime: 0.11,
        dur: 0.36,
        gain: 0.27 * gain,
        type: 'sine',
        filters: [{ type: 'lowpass', freq: 200 }],
        env: { attack: 0.006, decay: 0.14, sustain: 0.16, release: 0.12 },
        pan: 0,
      });
      return;
    }
    this.tone(t, {
      freq: 118,
      glideTo: 46,
      glideTime: 0.085,
      dur: 0.3,
      gain: 0.33 * gain,
      type: 'sine',
      filters: [{ type: 'lowpass', freq: 240 }],
      env: { attack: 0.003, decay: 0.13, sustain: 0.12, release: 0.12 },
      pan: 0,
    });
    this.noise(t, {
      dur: 0.035,
      gain: 0.055 * gain,
      color: 'white',
      filters: [{ type: 'lowpass', freq: 1700 }],
      env: { attack: 0.001, decay: 0.016, sustain: 0, release: 0.012 },
      pan: 0,
    });
  }

  boom(t: number, gain = 1, opts?: { freq?: number; dur?: number }): void {
    const freq = opts?.freq ?? 66;
    const dur = opts?.dur ?? 1.0;
    this.tone(t, {
      freq,
      glideTo: freq * 0.62,
      glideTime: dur * 0.65,
      dur,
      gain: 0.34 * gain,
      type: 'sine',
      filters: [{ type: 'lowpass', freq: 200 }],
      env: { attack: 0.006, decay: dur * 0.4, sustain: 0.2, release: dur * 0.4 },
      pan: 0,
    });
    this.noise(t, {
      dur: dur * 0.7,
      gain: 0.1 * gain,
      color: 'brown',
      filters: [{ type: 'lowpass', freq: 140 }],
      env: { attack: 0.006, decay: dur * 0.25, sustain: 0.2, release: dur * 0.35 },
      pan: 0,
    });
  }

  tom(t: number, midi = 43, gain = 0.8, dur = 0.32, pan = 0): void {
    const f = mtof(midi);
    this.tone(t, {
      freq: f * 1.6,
      glideTo: f,
      glideTime: dur * 0.45,
      dur,
      gain: 0.3 * gain,
      type: 'sine',
      filters: [{ type: 'lowpass', freq: 620 }],
      env: { attack: 0.004, decay: dur * 0.45, sustain: 0.12, release: dur * 0.35 },
      pan,
    });
    this.noise(t, {
      dur: dur * 0.55,
      gain: 0.075 * gain,
      color: 'brown',
      filters: [{ type: 'lowpass', freq: 520 }],
      env: { attack: 0.003, decay: dur * 0.28, sustain: 0, release: 0.05 },
      pan,
    });
  }

  snare(t: number, gain = 1, pan = 0.06): void {
    this.noise(t, {
      dur: 0.19,
      gain: 0.2 * gain,
      color: 'white',
      filters: [
        { type: 'bandpass', freq: 1650, q: 0.7 },
        { type: 'lowpass', freq: 5200 },
      ],
      env: { attack: 0.002, decay: 0.085, sustain: 0.12, release: 0.07 },
      pan,
    });
    this.tone(t, {
      freq: 196,
      glideTo: 150,
      glideTime: 0.06,
      dur: 0.11,
      gain: 0.115 * gain,
      type: 'triangle',
      filters: [{ type: 'lowpass', freq: 620 }],
      env: { attack: 0.002, decay: 0.05, sustain: 0, release: 0.03 },
      pan,
    });
  }

  hat(t: number, gain = 1, open = false, pan = 0.2): void {
    this.noise(t, {
      dur: open ? 0.2 : 0.055,
      gain: 0.048 * gain,
      color: 'white',
      filters: [
        { type: 'highpass', freq: 5200 },
        { type: 'lowpass', freq: 10000 },
      ],
      env: { attack: 0.002, decay: open ? 0.12 : 0.035, sustain: 0, release: 0.02 },
      pan,
    });
  }

  shaker(t: number, gain = 1, pan = -0.2): void {
    this.noise(t, {
      dur: 0.085,
      gain: 0.046 * gain,
      color: 'white',
      filters: [
        { type: 'highpass', freq: 3600 },
        { type: 'bandpass', freq: 6200, q: 0.9 },
        { type: 'lowpass', freq: 9200 },
      ],
      env: { attack: 0.012, decay: 0.045, sustain: 0, release: 0.03 },
      pan,
    });
  }

  wood(t: number, gain = 1, pan = 0.25, freq = 820): void {
    this.tone(t, {
      freq,
      glideTo: freq * 0.88,
      glideTime: 0.03,
      dur: 0.07,
      gain: 0.085 * gain,
      type: 'triangle',
      filters: [{ type: 'bandpass', freq: freq * 1.4, q: 3 }],
      env: { attack: 0.002, decay: 0.035, sustain: 0, release: 0.02 },
      pan,
    });
    this.noise(t, {
      dur: 0.035,
      gain: 0.032 * gain,
      color: 'white',
      filters: [{ type: 'bandpass', freq: freq * 1.8, q: 2.5 }],
      env: { attack: 0.001, decay: 0.018, sustain: 0, release: 0.01 },
      pan,
    });
  }

  crash(t: number, gain = 1, pan = 0.15): void {
    this.noise(t, {
      dur: 1.5,
      gain: 0.08 * gain,
      color: 'white',
      filters: [
        { type: 'highpass', freq: 3200 },
        { type: 'lowpass', freq: 8200 },
      ],
      env: { attack: 0.015, decay: 0.5, sustain: 0.22, release: 0.7 },
      pan,
    });
    this.noise(t, {
      dur: 0.8,
      gain: 0.048 * gain,
      color: 'pink',
      filters: [{ type: 'bandpass', freq: 5200, q: 1.2 }],
      env: { attack: 0.01, decay: 0.3, sustain: 0.15, release: 0.4 },
      pan: -pan,
    });
  }

  tick(t: number, gain = 1, pan = 0): void {
    this.noise(t, {
      dur: 0.04,
      gain: 0.038 * gain,
      color: 'white',
      filters: [{ type: 'bandpass', freq: 2100, q: 3 }],
      env: { attack: 0.001, decay: 0.015, sustain: 0, release: 0.012 },
      pan,
    });
    this.tone(t, {
      freq: 1320,
      dur: 0.035,
      gain: 0.022 * gain,
      type: 'sine',
      env: { attack: 0.001, decay: 0.012, sustain: 0, release: 0.01 },
      pan,
    });
  }

  clank(t: number, opts: { base?: number; gain?: number; decay?: number; pan?: number } = {}): void {
    const base = clamp(opts.base ?? 620, 140, 1400);
    const gain = opts.gain ?? 1;
    const decay = clamp(opts.decay ?? 0.6, 0.15, 1.6);
    const pan = clamp(opts.pan ?? 0, -1, 1);
    const ratios = [1, 1.71, 2.43, 3.17, 4.12];
    ratios.forEach((ratio, i) => {
      this.tone(t + i * 0.004, {
        freq: base * ratio,
        dur: decay * (1 - i * 0.12),
        gain: (0.05 * gain) / (1 + i * 0.65),
        type: i % 2 === 0 ? 'triangle' : 'sine',
        filters: [{ type: 'lowpass', freq: 3200, q: 0.7 }],
        env: { attack: 0.002, decay: decay * 0.65, sustain: 0, release: 0.08 },
        pan: pan + (i % 2 === 0 ? 0.12 : -0.12),
      });
    });
    this.noise(t, {
      dur: 0.045,
      gain: 0.04 * gain,
      color: 'white',
      filters: [{ type: 'bandpass', freq: base * 2.4, q: 2.2 }],
      env: { attack: 0.001, decay: 0.018, sustain: 0, release: 0.012 },
      pan,
    });
  }

  metalScrape(t: number, opts: { gain?: number; dur?: number; pan?: number } = {}): void {
    const dur = clamp(opts.dur ?? 0.5, 0.15, 2);
    this.noise(t, {
      dur,
      gain: 0.048 * (opts.gain ?? 1),
      color: 'white',
      filters: [{ type: 'bandpass', freq: 1700, q: 5, endFreq: 2600, endTime: dur * 0.8 }],
      env: { attack: dur * 0.2, decay: dur * 0.35, sustain: 0.25, release: dur * 0.35 },
      pan: opts.pan ?? 0,
    });
  }

  heart(t: number, gain = 1, pan = 0): void {
    this.tone(t, {
      freq: 64,
      glideTo: 36,
      glideTime: 0.085,
      dur: 0.2,
      gain: 0.32 * gain,
      type: 'sine',
      filters: [{ type: 'lowpass', freq: 170 }],
      env: { attack: 0.008, decay: 0.07, sustain: 0.25, release: 0.08 },
      pan,
    });
    this.noise(t, {
      dur: 0.13,
      gain: 0.07 * gain,
      color: 'brown',
      filters: [{ type: 'lowpass', freq: 110 }],
      env: { attack: 0.008, decay: 0.05, sustain: 0.2, release: 0.06 },
      pan,
    });
  }

  riser(t: number, beats: number, opts: { gain?: number; from?: number; to?: number; pan?: number } = {}): void {
    const dur = Math.max(0.25, this.beats(beats));
    this.noise(t, {
      dur,
      gain: 0.055 * (opts.gain ?? 1),
      color: 'white',
      filters: [
        { type: 'bandpass', freq: opts.from ?? 450, q: 1.1, endFreq: opts.to ?? 2600, endTime: dur * 0.92 },
        { type: 'lowpass', freq: 6000 },
      ],
      env: { attack: dur * 0.72, decay: dur * 0.08, sustain: 0.9, release: dur * 0.14 },
      pan: opts.pan ?? 0,
    });
  }

  /* ---------------- v2.0 percussion & texture helpers ---------------- */

  /** Light rim / wood-edge click (day adventure, safehouse). */
  rim(t: number, gain = 1, pan = 0.15): void {
    this.noise(t, {
      dur: 0.05,
      gain: 0.075 * gain,
      color: 'white',
      filters: [
        { type: 'bandpass', freq: 1900, q: 3.4 },
        { type: 'highpass', freq: 900 },
      ],
      env: { attack: 0.001, decay: 0.018, sustain: 0, release: 0.018 },
      pan,
    });
    this.tone(t, {
      freq: 430,
      glideTo: 350,
      glideTime: 0.02,
      dur: 0.05,
      gain: 0.055 * gain,
      type: 'triangle',
      filters: [{ type: 'bandpass', freq: 760, q: 2.2 }],
      env: { attack: 0.001, decay: 0.02, sustain: 0, release: 0.02 },
      pan,
    });
  }

  /** Soft brush snare: a whisper of white noise rather than a crack. */
  brush(t: number, gain = 1, pan = 0.05): void {
    this.noise(t, {
      dur: 0.17,
      gain: 0.115 * gain,
      color: 'white',
      filters: [
        { type: 'bandpass', freq: 2300, q: 0.85 },
        { type: 'highpass', freq: 1100 },
      ],
      env: { attack: 0.018, decay: 0.07, sustain: 0.1, release: 0.075 },
      pan,
    });
    this.tone(t, {
      freq: 184,
      glideTo: 150,
      glideTime: 0.05,
      dur: 0.11,
      gain: 0.03 * gain,
      type: 'triangle',
      filters: [{ type: 'lowpass', freq: 600 }],
      env: { attack: 0.004, decay: 0.05, sustain: 0, release: 0.03 },
      pan,
    });
  }

  /** Light seed rattle / shaker accent. */
  rattle(t: number, gain = 1, pan = 0.2): void {
    this.noise(t, {
      dur: 0.065,
      gain: 0.052 * gain,
      color: 'white',
      filters: [
        { type: 'bandpass', freq: 5100, q: 1.5 },
        { type: 'highpass', freq: 2900 },
      ],
      env: { attack: 0.005, decay: 0.026, sustain: 0, release: 0.02 },
      pan,
    });
  }

  /**
   * Distant thunder-like pulse: a slow low-passed brown-noise swell with a
   * sub-bass throb beneath it. Deliberately soft-edged so it reads as far-off
   * weather in the `night` and `boss` beds rather than a jump-scare hit.
   */
  thunderPulse(t: number, gain = 1, pan = 0): void {
    const dur = 2.6;
    this.noise(t, {
      dur,
      gain: 0.3 * gain,
      color: 'brown',
      filters: [
        { type: 'lowpass', freq: 120, q: 0.8 },
        { type: 'highpass', freq: 26 },
      ],
      env: { attack: 0.42, decay: 0.95, sustain: 0.24, release: 0.95 },
      lfo: { rate: 0.85, depth: 0.26 },
      pan,
    });
    this.tone(t, {
      freq: 43,
      glideTo: 29,
      glideTime: 1.5,
      dur: 2.35,
      gain: 0.24 * gain,
      type: 'sine',
      filters: [{ type: 'lowpass', freq: 92 }],
      env: { attack: 0.26, decay: 0.8, sustain: 0.22, release: 0.85 },
      pan,
    });
    this.noise(t + 0.3, {
      dur: 1.7,
      gain: 0.1 * gain,
      color: 'pink',
      filters: [{ type: 'lowpass', freq: 280, q: 0.7 }],
      env: { attack: 0.45, decay: 0.6, sustain: 0.2, release: 0.6 },
      pan: -pan * 0.7,
    });
  }

  /**
   * Low T-Rex presence growl for `boss`: a driven saw pair with a formant
   * band and sub-octave throb + breathing noise. Sits under the brass so the
   * pursuit feels hunted rather than merely fast.
   */
  lowGrowl(t: number, gain = 1, opts: { freq?: number; dur?: number; pan?: number } = {}): void {
    const f = opts.freq ?? 58;
    const dur = opts.dur ?? 1.3;
    this.tone(t, {
      freq: f,
      glideTo: f * 0.72,
      glideTime: dur * 0.82,
      dur,
      gain: 0.17 * gain,
      type: 'sawtooth',
      drive: 2.6,
      filters: [
        { type: 'bandpass', freq: 210, q: 0.9 },
        { type: 'lowpass', freq: 620 },
      ],
      env: { attack: 0.16, decay: 0.34, sustain: 0.68, release: 0.42 },
      vibrato: { rate: 5.4, depth: 34, delay: 0.08 },
      pan: opts.pan ?? -0.08,
    });
    this.tone(t, {
      freq: f * 0.55,
      dur: dur * 0.95,
      gain: 0.15 * gain,
      type: 'sine',
      filters: [{ type: 'lowpass', freq: 110 }],
      env: { attack: 0.18, decay: 0.3, sustain: 0.6, release: 0.48 },
      pan: 0.06,
    });
    this.noise(t, {
      dur: dur * 0.92,
      gain: 0.085 * gain,
      color: 'brown',
      filters: [
        { type: 'bandpass', freq: 260, q: 0.7 },
        { type: 'lowpass', freq: 720 },
      ],
      env: { attack: 0.18, decay: 0.3, sustain: 0.55, release: 0.45 },
      lfo: { rate: 8.6, depth: 0.35 },
      pan: 0.1,
    });
  }

  /* ---------------- pitched instruments ---------------- */

  pad(
    t: number,
    notes: readonly number[],
    beats: number,
    opts: { gain?: number; attack?: number; release?: number; cutoff?: number; type?: OscillatorType; pan?: number } = {},
  ): void {
    const gain = opts.gain ?? 0.045;
    const attack = opts.attack ?? 0.5;
    const release = opts.release ?? 0.9;
    const cutoff = opts.cutoff ?? 1100;
    const dur = this.beats(beats) + 0.2;
    const env: EnvSpec = { attack, decay: 0.35, sustain: 0.82, release };
    const basePan = opts.pan ?? 0;
    notes.forEach((midi, i) => {
      const f = mtof(midi);
      const p = basePan + (i - (notes.length - 1) / 2) * 0.16;
      this.tone(t, {
        freq: f,
        dur,
        gain,
        type: 'sawtooth',
        detune: -7,
        filters: [{ type: 'lowpass', freq: cutoff, q: 0.6 }],
        env,
        pan: { from: p - 0.08, to: p + 0.08 },
      });
      this.tone(t, {
        freq: f,
        dur,
        gain: gain * 0.85,
        type: 'triangle',
        detune: 7,
        filters: [{ type: 'lowpass', freq: cutoff * 1.25, q: 0.5 }],
        env,
        pan: p,
      });
    });
  }

  strings(
    t: number,
    notes: readonly number[],
    beats: number,
    opts: { gain?: number; attack?: number; release?: number; cutoff?: number; pan?: number } = {},
  ): void {
    const gain = opts.gain ?? 0.026;
    const attack = opts.attack ?? 0.18;
    const release = opts.release ?? 0.35;
    const cutoff = opts.cutoff ?? 2200;
    const dur = this.beats(beats) + 0.15;
    const env: EnvSpec = { attack, decay: 0.2, sustain: 0.82, release };
    const basePan = opts.pan ?? 0;
    notes.forEach((midi, i) => {
      const f = mtof(midi);
      const p = basePan + (i - (notes.length - 1) / 2) * 0.2;
      this.tone(t, {
        freq: f,
        dur,
        gain,
        type: 'sawtooth',
        detune: -8,
        filters: [{ type: 'lowpass', freq: cutoff, q: 0.7 }],
        env,
        vibrato: { rate: 5.1, depth: 7, delay: 0.15 },
        pan: p,
      });
      this.tone(t, {
        freq: f,
        dur,
        gain: gain * 0.7,
        type: 'sawtooth',
        detune: 9,
        filters: [{ type: 'lowpass', freq: cutoff * 0.9, q: 0.7 }],
        env,
        vibrato: { rate: 5.4, depth: 6, delay: 0.2 },
        pan: -p,
      });
    });
  }

  choir(t: number, notes: readonly number[], beats: number, opts: { gain?: number; attack?: number; release?: number; pan?: number } = {}): void {
    const gain = opts.gain ?? 0.06;
    const attack = opts.attack ?? 0.24;
    const release = opts.release ?? 0.4;
    const dur = this.beats(beats) + 0.15;
    const env: EnvSpec = { attack, decay: 0.3, sustain: 0.86, release };
    const basePan = opts.pan ?? 0;
    notes.forEach((midi, i) => {
      const f = mtof(midi);
      const p = basePan + (i - (notes.length - 1) / 2) * 0.22;
      this.tone(t, {
        freq: f,
        dur,
        gain,
        type: 'sawtooth',
        detune: -6,
        drive: 1.25,
        filters: [
          { type: 'bandpass', freq: 640, q: 1.3 },
          { type: 'bandpass', freq: 1120, q: 2.4 },
          { type: 'lowpass', freq: 2800, q: 0.6 },
        ],
        env,
        vibrato: { rate: 5.3, depth: 11, delay: 0.18 },
        pan: p,
      });
      this.tone(t, {
        freq: f * 2,
        dur,
        gain: gain * 0.3,
        type: 'triangle',
        detune: 5,
        filters: [
          { type: 'bandpass', freq: 1500, q: 1.6 },
          { type: 'lowpass', freq: 3200 },
        ],
        env,
        vibrato: { rate: 5.6, depth: 10, delay: 0.2 },
        pan: -p,
      });
    });
  }

  brass(t: number, midi: number, beats: number, opts: { gain?: number; bright?: number; pan?: number } = {}): void {
    const gain = opts.gain ?? 0.08;
    const bright = opts.bright ?? 1;
    const pan = opts.pan ?? 0;
    const dur = Math.max(0.16, this.beats(beats));
    const env: EnvSpec = { attack: 0.025, decay: 0.12, sustain: 0.74, release: Math.min(0.12, dur * 0.4) };
    this.tone(t, {
      freq: mtof(midi),
      dur,
      gain,
      type: 'sawtooth',
      detune: -5,
      drive: 1.7,
      filters: [{ type: 'lowpass', freq: 900 + 900 * bright, q: 1.1, endFreq: 500 + 500 * bright, endTime: dur * 0.8 }],
      env,
      vibrato: { rate: 5.0, depth: 7, delay: 0.12 },
      pan,
    });
    this.tone(t + 0.004, {
      freq: mtof(midi - 12),
      dur,
      gain: gain * 0.4,
      type: 'triangle',
      filters: [{ type: 'lowpass', freq: 700 }],
      env,
      pan: -pan * 0.5,
    });
  }

  horn(t: number, midi: number, beats: number, opts: { gain?: number; pan?: number } = {}): void {
    const gain = opts.gain ?? 0.09;
    const pan = opts.pan ?? 0;
    const dur = Math.max(0.24, this.beats(beats));
    const env: EnvSpec = { attack: 0.09, decay: 0.2, sustain: 0.86, release: Math.min(0.26, 0.12 + dur * 0.15) };
    this.tone(t, {
      freq: mtof(midi),
      dur,
      gain,
      type: 'sawtooth',
      detune: -4,
      drive: 1.3,
      filters: [{ type: 'lowpass', freq: 1000, q: 0.8 }],
      env,
      vibrato: { rate: 4.7, depth: 9, delay: 0.16 },
      pan: pan - 0.08,
    });
    this.tone(t, {
      freq: mtof(midi),
      dur: dur + 0.04,
      gain: gain * 0.6,
      type: 'triangle',
      detune: 6,
      filters: [{ type: 'lowpass', freq: 1400 }],
      env,
      pan: pan + 0.1,
    });
  }

  bass(t: number, midi: number, beats: number, opts: { gain?: number; style?: 'long' | 'pulse' | 'ostinato'; drive?: number } = {}): void {
    const gain = opts.gain ?? 0.15;
    const style = opts.style ?? 'long';
    const dur = Math.max(0.13, this.beats(beats));
    const env: EnvSpec =
      style === 'long'
        ? { attack: 0.015, decay: 0.15, sustain: 0.78, release: Math.min(0.13, dur * 0.35) }
        : { attack: 0.008, decay: Math.min(0.16, dur * 0.6), sustain: 0.35, release: 0.06 };
    const f = mtof(midi);
    this.tone(t, { freq: f, dur, gain, type: 'sine', filters: [{ type: 'lowpass', freq: 260 }], env, pan: 0 });
    this.tone(t, {
      freq: f,
      dur,
      gain: gain * 0.52,
      type: 'sawtooth',
      drive: opts.drive ?? 1.3,
      filters: [{ type: 'lowpass', freq: 420, q: 0.9 }],
      env,
      pan: 0,
    });
  }

  pluck(
    t: number,
    midi: number,
    beats: number,
    opts: { gain?: number; timbre?: 'marimba' | 'piano' | 'celesta' | 'bell'; pan?: number } = {},
  ): void {
    const gain = opts.gain ?? 0.06;
    const pan = opts.pan ?? 0;
    const timbre = opts.timbre ?? 'piano';
    const f = mtof(midi);
    const dur = Math.max(0.18, Math.min(1.7, this.beats(beats) + 0.25));
    if (timbre === 'marimba') {
      this.tone(t, {
        freq: f,
        dur: Math.min(0.9, dur),
        gain,
        type: 'sine',
        filters: [{ type: 'lowpass', freq: 2800 }],
        env: { attack: 0.004, decay: 0.26, sustain: 0.02, release: 0.14 },
        pan,
      });
      this.tone(t, {
        freq: f * 4,
        dur: 0.14,
        gain: gain * 0.28,
        type: 'sine',
        env: { attack: 0.002, decay: 0.05, sustain: 0, release: 0.04 },
        pan,
      });
      this.noise(t, {
        dur: 0.025,
        gain: gain * 0.32,
        color: 'white',
        filters: [{ type: 'bandpass', freq: Math.min(4200, f * 3), q: 1.6 }],
        env: { attack: 0.001, decay: 0.012, sustain: 0, release: 0.01 },
        pan,
      });
    } else if (timbre === 'piano') {
      this.tone(t, {
        freq: f,
        dur,
        gain,
        type: 'triangle',
        filters: [{ type: 'lowpass', freq: 2300, q: 0.6 }],
        env: { attack: 0.006, decay: 0.45, sustain: 0.08, release: 0.3 },
        pan,
      });
      this.tone(t, {
        freq: f * 2,
        dur: dur * 0.8,
        gain: gain * 0.36,
        type: 'sine',
        env: { attack: 0.006, decay: 0.3, sustain: 0.03, release: 0.2 },
        pan,
      });
      this.tone(t, {
        freq: f * 3,
        dur: 0.25,
        gain: gain * 0.12,
        type: 'sine',
        env: { attack: 0.003, decay: 0.1, sustain: 0, release: 0.08 },
        pan,
      });
    } else if (timbre === 'celesta') {
      this.tone(t, {
        freq: f,
        dur: Math.max(0.4, dur),
        gain,
        type: 'sine',
        env: { attack: 0.004, decay: 0.35, sustain: 0.05, release: 0.3 },
        pan,
      });
      this.tone(t, {
        freq: f * 2.01,
        dur: Math.max(0.35, dur * 0.8),
        gain: gain * 0.42,
        type: 'sine',
        env: { attack: 0.004, decay: 0.22, sustain: 0.02, release: 0.2 },
        pan,
      });
      this.tone(t, {
        freq: f * 3.02,
        dur: 0.28,
        gain: gain * 0.18,
        type: 'sine',
        env: { attack: 0.002, decay: 0.12, sustain: 0, release: 0.1 },
        pan,
      });
      this.noise(t, {
        dur: 0.03,
        gain: gain * 0.16,
        color: 'white',
        filters: [{ type: 'bandpass', freq: 3200, q: 2 }],
        env: { attack: 0.001, decay: 0.014, sustain: 0, release: 0.01 },
        pan,
      });
    } else {
      this.tone(t, {
        freq: f,
        dur: Math.max(0.5, dur),
        gain,
        type: 'sine',
        env: { attack: 0.004, decay: 0.5, sustain: 0.04, release: 0.35 },
        pan,
      });
      this.tone(t, {
        freq: f * 2.0,
        dur: Math.max(0.4, dur * 0.85),
        gain: gain * 0.42,
        type: 'sine',
        env: { attack: 0.004, decay: 0.38, sustain: 0.03, release: 0.3 },
        pan,
      });
      this.tone(t, {
        freq: f * 2.76,
        dur: 0.45,
        gain: gain * 0.24,
        type: 'sine',
        env: { attack: 0.003, decay: 0.2, sustain: 0.02, release: 0.2 },
        pan,
      });
      this.tone(t, {
        freq: f * 4.07,
        dur: 0.3,
        gain: gain * 0.12,
        type: 'sine',
        env: { attack: 0.002, decay: 0.12, sustain: 0, release: 0.12 },
        pan,
      });
    }
  }

  /* ---------------- v2.0 pitched instruments ---------------- */

  /** Breath-first flute/whistle lead: sine core + soft octave + air noise. */
  flute(
    t: number,
    midi: number,
    beats: number,
    opts: { gain?: number; attack?: number; release?: number; pan?: number } = {},
  ): void {
    const gain = opts.gain ?? 0.085;
    const pan = opts.pan ?? 0;
    const dur = Math.max(0.24, this.beats(beats));
    const attack = opts.attack ?? Math.min(0.12, dur * 0.3);
    const release = Math.min(opts.release ?? 0.26, dur * 0.55);
    const f = mtof(midi);
    const env: EnvSpec = { attack, decay: 0.14, sustain: 0.82, release };
    this.tone(t, {
      freq: f,
      dur,
      gain,
      type: 'sine',
      filters: [{ type: 'lowpass', freq: 4200 }],
      env,
      vibrato: { rate: 4.7, depth: 5, delay: 0.16 },
      pan,
    });
    this.tone(t + 0.006, {
      freq: f * 2,
      dur: dur * 0.86,
      gain: gain * 0.26,
      type: 'triangle',
      filters: [{ type: 'lowpass', freq: 3600, q: 0.7 }],
      env,
      vibrato: { rate: 5.0, depth: 4, delay: 0.18 },
      pan: pan + 0.08,
    });
    this.noise(t, {
      dur: Math.min(0.5, dur * 0.6),
      gain: gain * 0.2,
      color: 'white',
      filters: [{ type: 'bandpass', freq: clamp(f * 3, 1400, 4400), q: 1.5 }],
      env: { attack: 0.03, decay: 0.09, sustain: 0.28, release: 0.14 },
      pan: pan - 0.08,
    });
  }

  /** Warm electric piano (Rhodes-ish): sine body, detuned triangle, soft bell partial. */
  keys(
    t: number,
    midi: number,
    beats: number,
    opts: { gain?: number; attack?: number; release?: number; pan?: number } = {},
  ): void {
    const gain = opts.gain ?? 0.05;
    const pan = opts.pan ?? 0;
    const dur = Math.max(0.5, Math.min(2.6, this.beats(beats) + 0.32));
    const f = mtof(midi);
    const env: EnvSpec = { attack: opts.attack ?? 0.014, decay: 0.5, sustain: 0.2, release: opts.release ?? 0.42 };
    this.tone(t, {
      freq: f,
      dur,
      gain,
      type: 'sine',
      filters: [{ type: 'lowpass', freq: 2600 }],
      env,
      pan,
    });
    this.tone(t + 0.006, {
      freq: f,
      dur: dur * 0.9,
      gain: gain * 0.48,
      type: 'triangle',
      detune: 6,
      filters: [{ type: 'lowpass', freq: 1600, q: 0.7 }],
      env,
      pan: pan + 0.13,
    });
    this.tone(t, {
      freq: f * 2,
      dur: dur * 0.55,
      gain: gain * 0.2,
      type: 'sine',
      env: { attack: 0.008, decay: 0.26, sustain: 0.04, release: 0.24 },
      pan: pan - 0.1,
    });
  }

  /** Fingerpicked acoustic guitar-ish pluck: nylon body, pick attack, soft octave. */
  guitar(
    t: number,
    midi: number,
    beats: number,
    opts: { gain?: number; pan?: number } = {},
  ): void {
    const gain = opts.gain ?? 0.072;
    const pan = opts.pan ?? 0;
    const f = mtof(midi);
    const dur = Math.max(0.36, Math.min(1.9, this.beats(beats) + 0.36));
    const env: EnvSpec = { attack: 0.004, decay: 0.36, sustain: 0.07, release: 0.28 };
    this.tone(t, {
      freq: f,
      dur,
      gain,
      type: 'triangle',
      filters: [{ type: 'lowpass', freq: 2050, q: 0.8 }],
      env,
      pan,
    });
    this.tone(t + 0.003, {
      freq: f,
      dur: dur * 0.8,
      gain: gain * 0.4,
      type: 'sawtooth',
      filters: [
        { type: 'lowpass', freq: 1250, q: 1.1 },
        { type: 'highpass', freq: 160 },
      ],
      env,
      pan: pan + 0.06,
    });
    this.tone(t, {
      freq: f * 2.01,
      dur: 0.24,
      gain: gain * 0.17,
      type: 'sine',
      env: { attack: 0.002, decay: 0.09, sustain: 0, release: 0.07 },
      pan: pan - 0.05,
    });
    this.noise(t, {
      dur: 0.042,
      gain: gain * 0.3,
      color: 'white',
      filters: [{ type: 'bandpass', freq: Math.min(4200, f * 2.4), q: 1.8 }],
      env: { attack: 0.001, decay: 0.014, sustain: 0, release: 0.012 },
      pan,
    });
  }

  /** High, airy bell/shimmer cluster for wonder, sunrise and relief. */
  shimmer(
    t: number,
    notes: readonly number[],
    beats: number,
    opts: { gain?: number; attack?: number; release?: number; pan?: number } = {},
  ): void {
    const gain = opts.gain ?? 0.018;
    const dur = this.beats(beats) + 0.7;
    const basePan = opts.pan ?? 0;
    const env: EnvSpec = { attack: opts.attack ?? 0.28, decay: 0.5, sustain: 0.3, release: opts.release ?? 0.95 };
    notes.forEach((midi, i) => {
      const f = mtof(midi);
      const p = basePan + (i - (notes.length - 1) / 2) * 0.3;
      this.tone(t + i * 0.045, {
        freq: f,
        dur,
        gain,
        type: 'sine',
        env,
        vibrato: { rate: 0.9, depth: 4 },
        pan: p,
      });
      this.tone(t + i * 0.045, {
        freq: f * 2,
        dur: dur * 0.82,
        gain: gain * 0.28,
        type: 'sine',
        env: { attack: 0.22, decay: 0.4, sustain: 0.2, release: 0.75 },
        pan: -p,
      });
    });
  }

  /**
   * Brass-like synth swell: a slow crescendo with a filter opening over the
   * chord, plus triangle body and a sub-octave. Used for `boss` swells and
   * the warm lifts in `dawn`.
   */
  brassSwell(
    t: number,
    notes: readonly number[],
    beats: number,
    opts: { gain?: number; bright?: number; attack?: number; release?: number; pan?: number } = {},
  ): void {
    const gain = opts.gain ?? 0.05;
    const bright = opts.bright ?? 1;
    const dur = Math.max(0.5, this.beats(beats));
    const attack = Math.min(opts.attack ?? Math.min(0.85, dur * 0.55), dur * 0.82);
    const release = Math.min(opts.release ?? 0.34, dur * 0.4);
    const env: EnvSpec = { attack, decay: dur * 0.18, sustain: 0.86, release };
    const basePan = opts.pan ?? 0;
    notes.forEach((midi, i) => {
      const p = basePan + (i - (notes.length - 1) / 2) * 0.2;
      this.tone(t, {
        freq: mtof(midi),
        dur,
        gain,
        type: 'sawtooth',
        detune: -6,
        drive: 1.5,
        filters: [
          {
            type: 'lowpass',
            freq: 480 + 320 * bright,
            q: 1.0,
            endFreq: 1250 + 1100 * bright,
            endTime: dur * 0.74,
          },
        ],
        env,
        vibrato: { rate: 4.8, depth: 6, delay: 0.22 },
        pan: p,
      });
      this.tone(t + 0.004, {
        freq: mtof(midi - 12),
        dur,
        gain: gain * 0.44,
        type: 'triangle',
        filters: [{ type: 'lowpass', freq: 650 }],
        env,
        pan: -p * 0.6,
      });
      this.tone(t, {
        freq: mtof(midi),
        dur,
        gain: gain * 0.38,
        type: 'triangle',
        detune: 7,
        filters: [{ type: 'lowpass', freq: 1850 }],
        env,
        pan: p + 0.1,
      });
    });
  }
}

/* ------------------------------------------------------------------ */
/* Mood compositions                                                  */
/* ------------------------------------------------------------------ */

/** 标题：庄严悬疑 + 主题。60 BPM, 8 bars, D minor. */
function composeTitle(c: Composer): void {
  const bars = c.spec.bars;
  for (let bar = 0; bar < bars; bar++) {
    const start = bar * 4;
    const chord = c.chord(bar);
    const first = bar === 0 || bar === 4;
    c.at(start, (t) => {
      c.pad(t, chord.pad, 4, { gain: 0.05, attack: 0.55, release: 0.9, cutoff: 1050 });
      if (bar >= 2) {
        c.pad(t, chord.pad.map((n) => n + 12), 4, { gain: 0.017, attack: 0.8, release: 0.9, cutoff: 1600, type: 'triangle' });
      }
      c.bass(t, chord.bass, 3.6, { gain: 0.17, style: 'long' });
      c.boom(t, first ? 0.95 : 0.62, { dur: 1.0 });
      if (bar % 2 === 0) c.pluck(t, 81, 2, { gain: 0.024, timbre: 'bell', pan: 0.35 });
      if (bar === 7) c.pluck(t, 86, 2, { gain: 0.02, timbre: 'bell', pan: -0.35 });
    });
    c.at(start + 2, (t) => c.bass(t, chord.bass, 1.5, { gain: 0.085, style: 'pulse' }));
    if (bar >= 4) {
      c.at(start, (t) => {
        c.strings(t, [chord.pad[2] + 12, chord.pad[0] + 24], 4, { gain: 0.019, attack: 0.7, release: 0.8, cutoff: 1800 });
        c.boom(t, 0.32, { freq: 58, dur: 0.6 });
      });
    }
  }
  // Theme statement, bars 1-2 (D-F-A-G-E) on horn.
  c.motif(0, (t, midi, beats) => c.horn(t, midi, beats * 0.96, { gain: 0.105, pan: -0.05 }));
  // Answer, bars 3-4: A-G-E-F-D, settling downward.
  const answer: Array<[number, number, number]> = [
    [8, 69, 1.4],
    [9.5, 67, 0.9],
    [10.5, 64, 1.8],
    [12.5, 65, 0.9],
    [13.5, 62, 2.0],
  ];
  for (const [beat, midi, len] of answer) {
    c.at(beat, (t) => c.horn(t, midi, len * 0.96, { gain: 0.095, pan: -0.05 }));
  }
  // Restatement, bars 5-6, with high strings and bells.
  c.motif(16, (t, midi, beats, i) => {
    c.horn(t, midi, beats * 0.96, { gain: 0.1, pan: -0.05 });
    c.strings(t, [midi + 12], Math.max(0.8, beats * 0.9), { gain: 0.027, attack: 0.14, release: 0.3, cutoff: 2400, pan: 0.3 });
    if (i === 0 || i === 2) c.pluck(t, midi + 24, beats, { gain: 0.02, timbre: 'bell', pan: 0.4 });
  });
  // Cadence, bars 7-8 (Gm -> A): G-A-C#-A, leaning into the loop.
  const cadence: Array<[number, number, number]> = [
    [24, 67, 1.4],
    [26, 69, 1.4],
    [28, 73, 1.7],
    [30, 69, 1.4],
  ];
  for (const [beat, midi, len] of cadence) {
    c.at(beat, (t) => c.horn(t, midi, len * 0.95, { gain: 0.1, pan: -0.05 }));
  }
  // Timpani pickups + soft swells into bars 5 and 1.
  c.at(7.5, (t) => c.tom(t, 38, 0.16, 0.42));
  c.at(15.5, (t) => c.tom(t, 38, 0.17, 0.42));
  c.at(15, (t) => c.riser(t, 1.0, { gain: 0.65, from: 500, to: 2000 }));
  c.at(23.5, (t) => c.tom(t, 38, 0.15, 0.42));
  c.at(31, (t) => c.riser(t, 1.0, { gain: 0.55, from: 500, to: 1800 }));
}

/** 选角：克制脉冲。92 BPM, 8 bars, D minor. */
function composeSelect(c: Composer): void {
  const bars = c.spec.bars;
  for (let bar = 0; bar < bars; bar++) {
    const start = bar * 4;
    const chord = c.chord(bar);
    c.at(start, (t) => {
      c.pad(t, chord.pad, 4, { gain: 0.038, attack: 0.6, release: 0.9, cutoff: 950 });
      c.bass(t, chord.bass, 1.7, { gain: 0.13, style: 'long' });
      c.kick(t, 0.6, true);
      // Restrained plucked arpeggio (8ths) on chord tones an octave up.
      const arp = [0, 2, 1, 2, 0, 2, 1, 2];
      for (let i = 0; i < 8; i++) {
        const midi = chord.pad[arp[i]] + 12;
        c.at(start + i * 0.5, (tt) =>
          c.pluck(tt, midi, 0.45, { gain: i === 0 ? 0.058 : 0.044, timbre: 'piano', pan: i % 2 === 0 ? -0.28 : 0.28 }),
        );
      }
    });
    c.at(start + 1.5, (t) => c.bass(t, chord.bass, 0.8, { gain: 0.08, style: 'pulse' }));
    c.at(start + 2, (t) => c.kick(t, 0.42, true));
    c.at(start + 2.5, (t) => c.bass(t, chord.bass, 1.2, { gain: 0.1, style: 'pulse' }));
    for (let i = 0; i < 8; i++) {
      if (i % 2 === 1) c.at(start + i * 0.5 + 0.25, (t) => c.shaker(t, 0.68, 0.25));
    }
  }
  // Motif on celesta, bars 1-2 (tonic D5).
  c.motif(0, (t, midi, beats, i) => {
    c.pluck(t, midi, beats, { gain: 0.072, timbre: 'celesta', pan: -0.1 });
    c.pluck(t, midi - 12, beats, { gain: 0.03, timbre: 'piano', pan: 0.15 });
    if (i === 0 || i === 2) c.pluck(t, midi + 12, beats, { gain: 0.019, timbre: 'bell', pan: 0.35 });
  });
  // Restate, bars 5-6, celesta + soft horn.
  c.motif(16, (t, midi, beats) => {
    c.pluck(t, midi, beats, { gain: 0.063, timbre: 'celesta', pan: 0.1 });
    c.horn(t, midi - 12, beats * 0.95, { gain: 0.044, pan: -0.1 });
  });
  // Gentle answers (bars 3-4 and 7-8).
  const answers: Array<[number, number, number]> = [
    [8, 69, 1.4],
    [10, 67, 1.0],
    [11.5, 64, 1.4],
    [13.5, 62, 1.4],
    [24, 69, 1.4],
    [26, 67, 1.0],
    [27.5, 64, 1.4],
    [29.5, 62, 1.4],
  ];
  for (const [beat, midi, len] of answers) {
    c.at(beat, (t) => c.pluck(t, midi + 12, len, { gain: 0.042, timbre: 'celesta', pan: 0.2 }));
  }
  c.at(14.5, (t) => c.riser(t, 1.5, { gain: 0.42, from: 700, to: 2200 }));
  c.at(30.5, (t) => c.riser(t, 1.5, { gain: 0.42, from: 700, to: 2200 }));
}

/** 雨林：低鸣/打击/悬念。80 BPM, 8 bars, D minor. */
function composeJungle(c: Composer): void {
  const bars = c.spec.bars;
  for (let bar = 0; bar < bars; bar++) {
    const start = bar * 4;
    const chord = c.chord(bar);
    const second = bar >= 4;
    c.at(start, (t) => {
      c.pad(t, chord.pad, 4, { gain: 0.04, attack: 0.7, release: 1.0, cutoff: 820 });
      c.boom(t, bar % 4 === 0 ? 0.68 : 0.42, { freq: 56, dur: 0.9 });
      c.bass(t, chord.bass, 1.1, { gain: 0.14, style: 'long' });
    });
    c.at(start + 1.75, (t) => c.bass(t, chord.bass, 0.55, { gain: 0.11, style: 'ostinato' }));
    c.at(start + 2.5, (t) => c.bass(t, chord.bass, 0.85, { gain: 0.12, style: 'long' }));
    c.at(start + 3.5, (t) => c.bass(t, chord.bass + (bar % 2 === 0 ? 7 : 0), 0.45, { gain: 0.1, style: 'ostinato' }));
    // Hand drums / low toms.
    c.at(start, (t) => c.tom(t, 43, 0.88, 0.42, -0.15));
    c.at(start + 1.5, (t) => c.tom(t, 47, 0.6, 0.32, 0.2));
    c.at(start + 2.5, (t) => c.tom(t, 43, 0.78, 0.38, -0.1));
    c.at(start + 3.25, (t) => c.tom(t, 50, 0.48, 0.26, 0.25));
    if (second) {
      c.at(start + 0.75, (t) => c.tom(t, 47, 0.42, 0.26, 0.15));
      c.at(start + 2.0, (t) => c.tom(t, 50, 0.4, 0.24, -0.2));
      c.at(start + 3.75, (t) => c.tom(t, 47, 0.38, 0.24, 0.1));
    }
    // Shaker 16ths with accents.
    for (let i = 0; i < 16; i++) {
      const acc = i % 4 === 2 ? 0.95 : i % 4 === 0 ? 0.62 : 0.4;
      c.at(start + i * 0.25, (t) => c.shaker(t, acc, -0.25 + (i % 2) * 0.12));
    }
    // Woodblock / clave.
    c.at(start + 1.0, (t) => c.wood(t, 0.72, 0.25, 860));
    c.at(start + 2.75, (t) => c.wood(t, 0.52, -0.28, 720));
    if (bar % 2 === 1) c.at(start + 3.5, (t) => c.wood(t, 0.58, 0.2, 940));
    if (second) {
      c.at(start, (t) => c.strings(t, [chord.pad[2] + 12, chord.pad[0] + 24], 4, { gain: 0.016, attack: 0.9, release: 0.9, cutoff: 1600 }));
      c.at(start + 3.0, (t) => c.tick(t, 0.8, 0.35));
    }
  }
  // Marimba motif, bars 1-2.
  c.motif(0, (t, midi, beats, i) => {
    c.pluck(t, midi, beats, { gain: 0.09, timbre: 'marimba', pan: -0.12 + (i % 2) * 0.24 });
    if (i === 2 || i === 4) c.pluck(t, midi - 12, beats, { gain: 0.038, timbre: 'marimba', pan: 0.15 });
  });
  // Answer bars 3-4: A-G-E-D-E.
  const ans1: Array<[number, number, number]> = [
    [8, 69, 1.4],
    [9.5, 67, 0.9],
    [10.5, 64, 1.4],
    [12, 62, 1.8],
    [14, 66, 1.2],
  ];
  for (const [beat, midi, len] of ans1) {
    c.at(beat, (t) => c.pluck(t, midi, len, { gain: 0.078, timbre: 'marimba', pan: 0.12 }));
  }
  // Restate an octave up, bars 5-6 (softer, with lower octave support).
  c.motif(16, (t, midi, beats, i) => {
    c.pluck(t, midi + 12, beats, { gain: 0.06, timbre: 'marimba', pan: 0.1 - (i % 2) * 0.2 });
    c.pluck(t, midi, beats, { gain: 0.048, timbre: 'marimba', pan: -0.1 });
  });
  // Answer bars 7-8: G-A-C-A-E, leaning into the loop.
  const ans2: Array<[number, number, number]> = [
    [24, 67, 1.4],
    [26, 69, 1.4],
    [28, 72, 1.4],
    [29.5, 69, 0.9],
    [30.5, 64, 1.4],
  ];
  for (const [beat, midi, len] of ans2) {
    c.at(beat, (t) => c.pluck(t, midi, len, { gain: 0.076, timbre: 'marimba', pan: -0.12 }));
  }
  // Low brass suspense swells into bars 5 and 1.
  for (const b of [12, 28]) {
    c.at(b, (t) => {
      const root = c.chord(Math.floor((b + 4) / 4) % bars).bass;
      c.tone(t, {
        freq: mtof(root),
        dur: c.beats(4) * 1.05,
        gain: 0.09,
        type: 'sawtooth',
        drive: 1.3,
        filters: [{ type: 'lowpass', freq: 300, q: 0.8 }],
        env: { attack: c.beats(2.6), decay: 0.2, sustain: 0.9, release: c.beats(0.5) },
        pan: -0.15,
      });
      c.tone(t, {
        freq: mtof(root + 7),
        dur: c.beats(4) * 1.05,
        gain: 0.055,
        type: 'sawtooth',
        drive: 1.2,
        filters: [{ type: 'lowpass', freq: 340, q: 0.8 }],
        env: { attack: c.beats(2.8), decay: 0.2, sustain: 0.9, release: c.beats(0.5) },
        pan: 0.15,
      });
    });
  }
  c.at(7.5, (t) => c.tom(t, 40, 0.52, 0.34, -0.2));
  c.at(15.5, (t) => c.tom(t, 40, 0.58, 0.34, 0.2));
  c.at(23.5, (t) => c.tom(t, 40, 0.52, 0.34, -0.2));
  c.at(31.5, (t) => c.tom(t, 40, 0.6, 0.36, 0.2));
  c.at(31, (t) => c.riser(t, 1.0, { gain: 0.68, from: 450, to: 1900 }));
}

/** 追逐：强节奏鼓点 + 低音 ostinato。140 BPM, 8 bars, D minor. */
function composeChase(c: Composer): void {
  const bars = c.spec.bars;
  const fastRhythm = [0, 0.75, 1.25, 2.25, 2.75];
  const fastLengths = [0.65, 0.5, 0.65, 0.5, 0.9];
  for (let bar = 0; bar < bars; bar++) {
    const start = bar * 4;
    const chord = c.chord(bar);
    const root = chord.bass;
    const phraseBar = bar === 0 || bar === 4;
    const fillBar = bar === 3 || bar === 7;
    c.at(start, (t) => {
      c.pad(t, chord.pad, 2.0, { gain: 0.028, attack: 0.12, release: 0.35, cutoff: 1000 });
      if (phraseBar) c.crash(t, 0.88, 0.18);
    });
    // 16th-note bass ostinato: root pedal with fifth/octave kicks.
    const bassPat = [0, 0, 0, 0, 0, 0, 7, 0, 0, 0, 0, 0, 12, 0, 7, 0];
    for (let i = 0; i < 16; i++) {
      const accent = i === 0 || i === 4 || i === 8 || i === 12;
      const note = root + bassPat[i];
      c.at(start + i * 0.25, (t) => c.bass(t, note, 0.22, { gain: accent ? 0.16 : 0.112, style: 'ostinato', drive: 1.6 }));
    }
    // Kick / snare / hats.
    c.at(start, (t) => c.kick(t, 1.0));
    c.at(start + 1.5, (t) => c.kick(t, 0.76));
    c.at(start + 2.5, (t) => c.kick(t, 0.88));
    if (bar % 2 === 1) c.at(start + 3.5, (t) => c.kick(t, 0.7));
    c.at(start + 1, (t) => c.snare(t, 1.0, 0.08));
    c.at(start + 3, (t) => c.snare(t, 1.04, -0.08));
    if (bar % 2 === 0) c.at(start + 2.75, (t) => c.snare(t, 0.4, 0.16));
    for (let i = 0; i < 8; i++) {
      c.at(start + i * 0.5, (t) => c.hat(t, i % 2 === 0 ? 0.85 : 0.58, false, i % 2 === 0 ? 0.22 : -0.2));
    }
    // Tom turnarounds.
    if (fillBar) {
      c.at(start + 3.0, (t) => c.tom(t, 45, 0.78, 0.26, -0.25));
      c.at(start + 3.25, (t) => c.tom(t, 45, 0.74, 0.24, 0.25));
      c.at(start + 3.5, (t) => c.tom(t, 48, 0.84, 0.24, -0.2));
      c.at(start + 3.75, (t) => c.tom(t, 50, 0.9, 0.24, 0.2));
    } else {
      c.at(start + 2.75, (t) => c.tom(t, 45, 0.52, 0.24, 0.22));
    }
    // Brass stabs on off-beats.
    const stabs = [1.5, 3.5];
    if (bar % 2 === 1) stabs.push(2.25);
    for (const sb of stabs) {
      c.at(start + sb, (t) => {
        chord.pad.forEach((n, i) => c.brass(t, n + 12, 0.32, { gain: 0.038, bright: 0.8, pan: i % 2 === 0 ? -0.22 : 0.22 }));
      });
    }
    if (fillBar) c.at(start + 2.5, (t) => c.riser(t, 1.5, { gain: 0.88, from: 500, to: 2600 }));
    if (bar >= 4) {
      for (let i = 0; i < 16; i += 2) c.at(start + i * 0.25, (t) => c.shaker(t, 0.66, 0.05));
    }
  }
  // Fast motif statements: bars 1-2, 3-4, then heavier bars 5-6.
  for (const startBeat of [0, 4, 8]) {
    c.motif(
      startBeat,
      (t, midi, beats) => {
        c.brass(t, midi, beats * 0.85, { gain: 0.08, bright: 1.0, pan: -0.06 });
        c.horn(t, midi - 12, beats * 0.85, { gain: 0.05, pan: 0.08 });
      },
      { rhythm: fastRhythm, lengths: fastLengths },
    );
  }
  c.motif(
    12,
    (t, midi, beats) => {
      c.brass(t, midi, beats * 0.85, { gain: 0.076, bright: 0.95, pan: 0.06 });
    },
    { rhythm: fastRhythm, lengths: fastLengths },
  );
  for (const startBeat of [16, 20]) {
    c.motif(
      startBeat,
      (t, midi, beats) => {
        c.brass(t, midi, beats * 0.9, { gain: 0.09, bright: 1.1, pan: -0.06 });
        c.brass(t, midi - 12, beats * 0.9, { gain: 0.055, bright: 0.9, pan: 0.12 });
        c.choir(t, [midi - 12], beats, { gain: 0.028 });
      },
      { rhythm: fastRhythm, lengths: fastLengths },
    );
  }
  // A-major turnaround over the final two bars (A chord), resolving into the loop.
  for (const startBeat of [24, 28]) {
    c.motif(
      startBeat,
      (t, midi, beats) => {
        c.brass(t, midi, beats * 0.9, { gain: 0.09, bright: 1.1, pan: -0.05 });
        c.brass(t, midi - 12, beats * 0.9, { gain: 0.055, bright: 0.9, pan: 0.12 });
      },
      { tonic: 69, intervals: [0, 4, 7, 5, 2], rhythm: fastRhythm, lengths: fastLengths },
    );
  }
}

/** 室内：不安/金属敲击/心跳感。84 BPM, 8 bars, D minor with A-major tension. */
function composeInterior(c: Composer): void {
  const bars = c.spec.bars;
  for (let bar = 0; bar < bars; bar++) {
    const start = bar * 4;
    const chord = c.chord(bar);
    const tension = bar === 1 || bar === 5;
    c.at(start, (t) => {
      c.pad(t, chord.pad, 4, { gain: 0.04, attack: 0.9, release: 1.1, cutoff: 760 });
      // Heartbeat: lub-dub on the downbeat, softer echo pair on beat 2.5.
      c.heart(t, 1.0, -0.05);
      c.heart(t + c.beats(0.62), 0.68, 0.05);
      c.heart(t + c.beats(2.5), 0.55, -0.05);
      c.heart(t + c.beats(3.12), 0.36, 0.05);
      c.bass(t, chord.bass, 1.6, { gain: 0.14, style: 'long' });
      if (tension) {
        c.tone(t, {
          freq: mtof(chord.pad[0] + 13),
          dur: c.beats(4),
          gain: 0.022,
          type: 'sawtooth',
          filters: [{ type: 'lowpass', freq: 1100 }],
          env: { attack: 0.9, decay: 0.4, sustain: 0.8, release: 0.9 },
          pan: 0.4,
          vibrato: { rate: 4.2, depth: 10, delay: 0.3 },
        });
      }
      if (bar >= 4) {
        c.strings(t, [chord.pad[2] + 12, chord.pad[0] + 24], 4, { gain: 0.017, attack: 0.9, release: 1.0, cutoff: 1500 });
      }
      for (const off of [0.5, 1.5, 2.5, 3.5]) {
        c.at(start + off, (tt) => c.tick(tt, 0.85, off % 1 === 0.5 ? 0.28 : -0.28));
      }
    });
    c.at(start + 2.5, (t) => c.bass(t, chord.bass + 7, 0.85, { gain: 0.085, style: 'pulse' }));
    if (bar % 2 === 1) c.at(start + 3.5, (t) => c.bass(t, chord.bass, 0.45, { gain: 0.08, style: 'ostinato' }));
    // Sparse metallic clinks placed like creaking pipes and cutlery.
    const clinks: Array<{ beat: number; base: number; gain: number; decay: number; pan: number }> = [
      { beat: 2.75, base: 720, gain: 0.85, decay: 0.6, pan: 0.45 },
      { beat: 1.25, base: 880, gain: 0.6, decay: 0.45, pan: -0.5 },
      { beat: 3.75, base: 620, gain: 0.7, decay: 0.65, pan: 0.3 },
      { beat: 0.75, base: 520, gain: 0.78, decay: 0.75, pan: -0.35 },
    ];
    const clink = clinks[(bar + 1) % clinks.length];
    if (bar !== 0) c.at(start + clink.beat, (t) => c.clank(t, { base: clink.base, gain: clink.gain, decay: clink.decay, pan: clink.pan }));
    if (bar === 2 || bar === 5) c.at(start + 2.25, (t) => c.clank(t, { base: 260, gain: 0.72, decay: 0.9, pan: -0.28 }));
    if (bar === 4 || bar === 7) c.at(start + 3.6, (t) => c.metalScrape(t, { gain: 0.75, dur: c.beats(0.9), pan: 0.35 }));
    if (bar === 3 || bar === 7) c.at(start + 2.0, (t) => c.clank(t, { base: 340, gain: 0.52, decay: 0.8, pan: 0.25 }));
  }
  // Motif on celesta/piano, bars 1-2 (tonic D5).
  c.motif(0, (t, midi, beats, i) => {
    c.pluck(t, midi, beats, { gain: 0.07, timbre: 'celesta', pan: -0.16 });
    c.pluck(t, midi - 12, beats, { gain: 0.046, timbre: 'piano', pan: 0.16 });
    if (i === 2 || i === 4) c.pluck(t, midi + 12, beats * 0.8, { gain: 0.02, timbre: 'bell', pan: 0.32 });
  });
  // Answer bars 3-4: A-G-E-D.
  const ans: Array<[number, number, number]> = [
    [8, 69, 1.4],
    [10, 67, 1.4],
    [12, 64, 1.4],
    [14, 62, 1.6],
  ];
  for (const [beat, midi, len] of ans) {
    c.at(beat, (t) => {
      c.pluck(t, midi, len, { gain: 0.056, timbre: 'celesta', pan: 0.14 });
      c.pluck(t, midi - 12, len, { gain: 0.038, timbre: 'piano', pan: -0.12 });
    });
  }
  // Restate bars 5-6 with music-box shimmer and faint minor-second ghosts.
  c.motif(16, (t, midi, beats, i) => {
    c.pluck(t, midi, beats, { gain: 0.066, timbre: 'celesta', pan: 0.16 });
    c.pluck(t, midi - 12, beats, { gain: 0.044, timbre: 'piano', pan: -0.16 });
    c.pluck(t, midi + 12, beats * 0.85, { gain: 0.019, timbre: 'bell', pan: -0.3 });
    if (i === 1 || i === 3) {
      c.tone(t + 0.02, {
        freq: mtof(midi + 13),
        dur: 0.6,
        gain: 0.013,
        type: 'sine',
        env: { attack: 0.01, decay: 0.3, sustain: 0.05, release: 0.25 },
        pan: 0.35,
      });
    }
  });
  // Answer bars 7-8: A-C#-E-D over A major, unresolved.
  const ans2: Array<[number, number, number]> = [
    [24, 69, 1.4],
    [26, 73, 1.4],
    [28, 64, 1.4],
    [30, 62, 1.8],
  ];
  for (const [beat, midi, len] of ans2) {
    c.at(beat, (t) => {
      c.pluck(t, midi, len, { gain: 0.06, timbre: 'celesta', pan: -0.12 });
      c.pluck(t, midi - 12, len, { gain: 0.04, timbre: 'piano', pan: 0.12 });
    });
  }
  // Low swells into bars 5 and the loop.
  for (const b of [12, 28]) {
    c.at(b, (t) => {
      const root = c.chord(Math.floor((b + 4) / 4) % bars).bass;
      c.tone(t, {
        freq: mtof(root),
        dur: c.beats(4),
        gain: 0.075,
        type: 'sawtooth',
        drive: 1.2,
        filters: [{ type: 'lowpass', freq: 280 }],
        env: { attack: c.beats(2.8), decay: 0.2, sustain: 0.88, release: c.beats(0.4) },
        pan: -0.1,
      });
    });
  }
  c.at(31, (t) => c.riser(t, 1.0, { gain: 0.48, from: 600, to: 1900 }));
}

/** 终局：高能打击 + 铜管感 + 合唱感。148 BPM, 8 bars, D minor. */
function composeClimax(c: Composer): void {
  const bars = c.spec.bars;
  const fastRhythm = [0, 0.75, 1.25, 2.25, 2.75];
  const fastLengths = [0.65, 0.5, 0.65, 0.5, 0.9];
  for (let bar = 0; bar < bars; bar++) {
    const start = bar * 4;
    const chord = c.chord(bar);
    const root = chord.bass;
    const fillBar = bar === 3 || bar === 7;
    c.at(start, (t) => {
      c.crash(t, bar === 0 || bar === 4 ? 1.15 : 0.7, bar % 2 === 0 ? 0.2 : -0.2);
      c.boom(t, 0.92, { freq: 62, dur: 0.9 });
      c.choir(t, chord.pad.map((n) => n + 12), 4, { gain: 0.04, attack: 0.22, release: 0.35 });
      c.pad(t, chord.pad, 4, { gain: 0.034, attack: 0.12, release: 0.4, cutoff: 1100 });
      c.strings(t, [chord.pad[2] + 12, chord.pad[0] + 24], 4, { gain: 0.021, attack: 0.18, release: 0.35, cutoff: 2300 });
    });
    // Big taiko / tom groove.
    const taiko: Array<[number, number, number, number]> = [
      [0, 43, 1.0, -0.12],
      [0.5, 47, 0.55, 0.2],
      [0.75, 43, 0.7, -0.2],
      [1.5, 47, 0.65, 0.16],
      [2.0, 43, 0.9, -0.1],
      [2.5, 47, 0.58, 0.22],
      [2.75, 50, 0.5, -0.25],
      [3.0, 43, 0.72, 0.1],
      [3.5, 47, 0.62, -0.18],
    ];
    for (const [beat, midi, g, pan] of taiko) {
      c.at(start + beat, (t) => c.tom(t, midi, g, 0.32, pan));
    }
    if (bar % 2 === 1) c.at(start + 3.75, (t) => c.tom(t, 50, 0.55, 0.24, 0.24));
    c.at(start, (t) => c.kick(t, 1.15));
    c.at(start + 2, (t) => c.kick(t, 1.02));
    if (bar >= 4) c.at(start + 3.5, (t) => c.kick(t, 0.7));
    c.at(start + 1, (t) => c.snare(t, 0.94, 0.1));
    c.at(start + 3, (t) => c.snare(t, 0.98, -0.1));
    for (let i = 0; i < 8; i++) {
      c.at(start + i * 0.5, (t) => c.hat(t, i % 2 === 0 ? 0.74 : 0.54, false, i % 2 === 0 ? 0.25 : -0.25));
    }
    for (let i = 1; i < 16; i += 2) c.at(start + i * 0.25, (t) => c.shaker(t, 0.78, 0.1));
    // Driving 8th bass with fifth/octave lift.
    const bassPat = [0, 0, 7, 0, 0, 12, 7, 0];
    for (let i = 0; i < 8; i++) {
      c.at(start + i * 0.5, (t) => c.bass(t, root + bassPat[i], 0.42, { gain: i === 0 || i === 4 ? 0.17 : 0.13, style: 'ostinato', drive: 1.8 }));
    }
    // Brass chord stabs.
    for (const sb of [0, 1.75, 2.5, 3.25]) {
      c.at(start + sb, (t) => {
        const len = sb === 0 ? 1.3 : 0.35;
        chord.pad.forEach((n, i) => c.brass(t, n + 12, len, { gain: sb === 0 ? 0.058 : 0.044, bright: 1.15, pan: i % 2 === 0 ? -0.25 : 0.25 }));
        c.brass(t, root + 12, len, { gain: 0.05, bright: 0.9, pan: 0 });
      });
    }
    // Toms fill + riser into bars 5 and the loop.
    if (fillBar) {
      c.at(start + 3.0, (t) => c.tom(t, 45, 0.88, 0.26, -0.3));
      c.at(start + 3.25, (t) => c.tom(t, 45, 0.84, 0.24, 0.3));
      c.at(start + 3.5, (t) => c.tom(t, 48, 0.94, 0.24, -0.28));
      c.at(start + 3.75, (t) => c.tom(t, 50, 1.0, 0.24, 0.28));
      c.at(start + 2.0, (t) => c.riser(t, 2.0, { gain: 0.95, from: 450, to: 3000 }));
    }
    c.at(start + 2.5, (t) => c.boom(t, 0.42, { freq: 58, dur: 0.55 }));
  }
  // Motif on brass + choir. Bars 1-4 at 0,4,8,12; bars 5-6 at 16,20 (heavier).
  for (const startBeat of [0, 4, 8, 12, 16, 20]) {
    const heavy = startBeat >= 16;
    c.motif(
      startBeat,
      (t, midi, beats) => {
        c.brass(t, midi, beats * 0.9, { gain: heavy ? 0.096 : 0.085, bright: 1.15, pan: -0.08 });
        c.brass(t, midi - 12, beats * 0.9, { gain: 0.058, bright: 0.95, pan: 0.14 });
        c.choir(t, [midi - 12, midi], beats, { gain: heavy ? 0.05 : 0.04 });
        if (heavy) c.pluck(t, midi + 12, beats, { gain: 0.028, timbre: 'bell', pan: 0.35 });
      },
      { rhythm: fastRhythm, lengths: fastLengths },
    );
  }
  // A-major turnaround over the last two bars, resolving into the loop.
  for (const startBeat of [24, 28]) {
    c.motif(
      startBeat,
      (t, midi, beats) => {
        c.brass(t, midi, beats * 0.9, { gain: 0.098, bright: 1.2, pan: -0.08 });
        c.brass(t, midi - 12, beats * 0.9, { gain: 0.058, bright: 0.95, pan: 0.14 });
        c.choir(t, [midi - 12, midi], beats, { gain: 0.048 });
      },
      { tonic: 69, intervals: [0, 4, 7, 5, 2], rhythm: fastRhythm, lengths: fastLengths },
    );
  }
  c.at(14, (t) => c.riser(t, 2.0, { gain: 0.86, from: 500, to: 2600 }));
  c.at(30, (t) => c.riser(t, 2.0, { gain: 1.1, from: 450, to: 3200 }));
}

/** 结局：黎明释然 + 温暖主题（D 大调）。74 BPM, 8 bars. */
function composeEnding(c: Composer): void {
  const bars = c.spec.bars;
  for (let bar = 0; bar < bars; bar++) {
    const start = bar * 4;
    const chord = c.chord(bar);
    const root = chord.bass;
    const lift = bar >= 4;
    c.at(start, (t) => {
      c.pad(t, chord.pad, 4, { gain: 0.046, attack: 0.65, release: 1.0, cutoff: 1300 });
      c.pad(t, chord.pad.map((n) => n + 12), 4, { gain: 0.021, attack: 0.8, release: 1.0, cutoff: 1900, type: 'triangle' });
      if (lift) c.choir(t, chord.pad.map((n) => n + 12), 4, { gain: 0.032, attack: 0.35, release: 0.5 });
      c.bass(t, root, 2.0, { gain: 0.15, style: 'long' });
      c.boom(t, bar === 0 || bar === 4 || bar === 7 ? 0.62 : 0.4, { freq: 60, dur: 0.9 });
      if (bar === 0 || bar === 4) c.pluck(t, 86, 2, { gain: 0.022, timbre: 'bell', pan: 0.35 });
      if (bar === 7) {
        c.crash(t, 0.52, 0.15);
        c.pluck(t, 86, 2, { gain: 0.026, timbre: 'bell', pan: 0.3 });
        c.pluck(t, 90, 2, { gain: 0.02, timbre: 'bell', pan: -0.3 });
      }
    });
    // Flowing piano arpeggio (8ths) on chord tones an octave up.
    const arp = [0, 2, 1, 2, 0, 2, 1, 2];
    for (let i = 0; i < 8; i++) {
      const midi = chord.pad[arp[i]] + 12;
      c.at(start + i * 0.5, (t) =>
        c.pluck(t, midi, 0.6, { gain: i === 0 ? 0.06 : 0.046, timbre: 'piano', pan: i % 2 === 0 ? -0.3 : 0.3 }),
      );
    }
    c.at(start + 2.5, (t) => c.bass(t, root, 1.1, { gain: 0.09, style: 'pulse' }));
    c.at(start + 3.0, (t) => c.bass(t, root + 7, 0.8, { gain: 0.07, style: 'pulse' }));
    if (bar >= 2) {
      for (let i = 1; i < 8; i += 2) c.at(start + i * 0.5, (t) => c.shaker(t, 0.52, 0.22));
    }
    if (lift) {
      c.at(start + 2, (t) => c.tom(t, 45, 0.32, 0.4, 0.2));
      c.at(start + 3, (t) => c.snare(t, 0.18, 0.15));
    }
  }
  // Warm horn motif, bars 1-2 (major: D-F#-A-G-E).
  c.motif(0, (t, midi, beats, i) => {
    c.horn(t, midi, beats * 0.95, { gain: 0.105, pan: -0.06 });
    c.strings(t, [midi + 12], Math.max(1.0, beats * 0.9), { gain: 0.028, attack: 0.18, release: 0.35, cutoff: 2400, pan: 0.28 });
    if (i === 2) c.pluck(t, midi + 12, beats, { gain: 0.026, timbre: 'bell', pan: 0.35 });
  });
  // Answer bars 3-4: A-G-F#-E-D.
  const ans: Array<[number, number, number]> = [
    [8, 69, 1.4],
    [9.5, 67, 0.9],
    [10.5, 66, 1.8],
    [12.5, 64, 0.9],
    [13.5, 62, 2.0],
  ];
  for (const [beat, midi, len] of ans) {
    c.at(beat, (t) => {
      c.horn(t, midi, len * 0.95, { gain: 0.095, pan: -0.06 });
      c.strings(t, [midi + 12], Math.max(0.9, len * 0.9), { gain: 0.025, attack: 0.2, release: 0.35, cutoff: 2200, pan: 0.28 });
    });
  }
  // Restate bars 5-6 with choir and bells.
  c.motif(16, (t, midi, beats, i) => {
    c.horn(t, midi, beats * 0.95, { gain: 0.096, pan: -0.06 });
    c.choir(t, [midi, midi + 12], beats, { gain: 0.027, attack: 0.3, release: 0.45 });
    c.pluck(t, midi + 12, beats, { gain: 0.034, timbre: 'bell', pan: i % 2 === 0 ? 0.32 : -0.32 });
  });
  // Resolution bars 7-8: E-F#-A-D-A, landing on the tonic.
  const res: Array<[number, number, number]> = [
    [24, 64, 1.5],
    [25.5, 66, 0.9],
    [26.5, 69, 1.8],
    [28.5, 74, 2.6],
    [30.8, 69, 1.2],
  ];
  for (const [beat, midi, len] of res) {
    c.at(beat, (t) => {
      c.horn(t, midi, len * 0.95, { gain: 0.098, pan: -0.05 });
      c.choir(t, [midi, midi + 12], len, { gain: 0.027, attack: 0.28, release: 0.45 });
    });
  }
  c.at(14.5, (t) => c.riser(t, 1.5, { gain: 0.55, from: 600, to: 2200 }));
  c.at(30.5, (t) => c.riser(t, 1.5, { gain: 0.55, from: 600, to: 2200 }));
}

/* ------------------------------------------------------------------ */
/* v2.0 realistic survival moods                                      */
/* ------------------------------------------------------------------ */

/**
 * 白昼：过云雨林探险 —— 轻手鼓/沙锤/木鱼 + 长笛/马林巴主题 + 空气感高垫。
 * 104 BPM, 8 bars, D minor. Brighter and more mobile than `jungle`, with a
 * low-brass/suspense shadow in the second half for "tense wonder".
 */
function composeDay(c: Composer): void {
  const bars = c.spec.bars;
  for (let bar = 0; bar < bars; bar++) {
    const start = bar * 4;
    const chord = c.chord(bar);
    const root = chord.bass;
    const lift = bar >= 4;
    c.at(start, (t) => {
      c.pad(t, chord.pad, 4, { gain: 0.036, attack: 0.55, release: 0.85, cutoff: 1500 });
      c.pad(t, chord.pad.map((n) => n + 12), 4, { gain: 0.016, attack: 0.75, release: 0.9, cutoff: 2400, type: 'triangle' });
      c.bass(t, root, 1.9, { gain: 0.125, style: 'long' });
      c.kick(t, lift ? 0.62 : 0.5, true);
      if (bar === 0 || bar === 4) {
        c.shimmer(t, [chord.pad[2] + 24, chord.pad[0] + 36], 2.4, { gain: 0.014, pan: bar === 0 ? -0.25 : 0.25 });
      }
      if (lift) c.strings(t, [chord.pad[2] + 12, chord.pad[0] + 24], 4, { gain: 0.017, attack: 0.5, release: 0.7, cutoff: 2000 });
    });
    // Light hand percussion: soft kick, rim, soft toms and a 16th shaker bed.
    c.at(start + 2.5, (t) => c.kick(t, lift ? 0.46 : 0.36, true));
    c.at(start + 1.0, (t) => c.rim(t, 0.8, 0.22));
    c.at(start + 2.75, (t) => c.rim(t, 0.62, -0.24));
    c.at(start + 1.75, (t) => c.tom(t, 43, 0.42, 0.3, -0.16));
    c.at(start + 3.5, (t) => c.tom(t, 47, 0.42, 0.28, 0.18));
    if (lift) {
      c.at(start + 3.25, (t) => c.tom(t, 50, 0.36, 0.24, 0.22));
      c.at(start + 1.0, (t) => c.brush(t, 0.72, 0.06));
      c.at(start + 3.0, (t) => c.brush(t, 0.86, -0.06));
    }
    for (let i = 0; i < 16; i++) {
      const acc = i % 4 === 2 ? 0.92 : i % 4 === 0 ? 0.58 : 0.36;
      c.at(start + i * 0.25, (t) => c.shaker(t, acc, -0.24 + (i % 2) * 0.16));
    }
    // Bass movement: root, fifth lift, walking approach.
    c.at(start + 2.5, (t) => c.bass(t, root + (bar % 2 === 0 ? 7 : 0), 0.7, { gain: 0.09, style: 'pulse' }));
    c.at(start + 3.5, (t) => c.bass(t, root + (bar === 7 ? 7 : 0), 0.42, { gain: 0.08, style: 'ostinato' }));
    // Marimba/piano arpeggio.
    const arp = [0, 1, 2, 1, 2, 1, 0, 2];
    for (let i = 0; i < 8; i++) {
      const midi = chord.pad[arp[i]] + 12;
      c.at(start + i * 0.5, (t) =>
        c.pluck(t, midi, 0.42, {
          gain: i === 0 ? 0.05 : 0.036,
          timbre: i % 3 === 0 ? 'marimba' : 'piano',
          pan: i % 2 === 0 ? -0.26 : 0.26,
        }),
      );
    }
  }
  // Motif (bars 1-2): flute + marimba, tonic D5.
  c.motif(0, (t, midi, beats, i) => {
    c.flute(t, midi, beats * 0.94, { gain: 0.082, pan: -0.08 });
    c.pluck(t, midi - 12, beats, { gain: 0.058, timbre: 'marimba', pan: 0.16 });
    if (i === 2 || i === 4) c.pluck(t, midi + 12, beats * 0.8, { gain: 0.018, timbre: 'bell', pan: 0.35 });
  });
  // Answer (bars 3-4): A-G-E-D-E, over Bb -> C (Lydian wonder on the E).
  const ans1: Array<[number, number, number]> = [
    [8, 81, 1.4],
    [9.5, 79, 0.9],
    [10.5, 76, 1.4],
    [12, 74, 1.8],
    [14, 76, 1.2],
  ];
  for (const [beat, midi, len] of ans1) {
    c.at(beat, (t) => {
      c.flute(t, midi, len * 0.92, { gain: 0.068, pan: 0.1 });
      c.pluck(t, midi - 12, len, { gain: 0.046, timbre: 'marimba', pan: -0.14 });
    });
  }
  // Restate (bars 5-6): horn an octave down, flute on top, strings and shimmer.
  c.motif(16, (t, midi, beats, i) => {
    c.horn(t, midi - 12, beats * 0.95, { gain: 0.082, pan: -0.06 });
    c.flute(t, midi, beats * 0.94, { gain: 0.064, pan: 0.12 });
    c.pluck(t, midi - 12, beats, { gain: 0.05, timbre: 'marimba', pan: 0.18 });
    c.strings(t, [midi, midi + 12], Math.max(0.9, beats * 0.9), { gain: 0.021, attack: 0.2, release: 0.35, cutoff: 2300, pan: 0.28 });
    if (i === 2) c.pluck(t, midi + 12, beats, { gain: 0.02, timbre: 'bell', pan: -0.34 });
  });
  // Cadence (bars 7-8) over Gm -> A: G-A-C#-A, leaning into the loop.
  const ans2: Array<[number, number, number]> = [
    [24, 79, 1.4],
    [26, 81, 1.4],
    [28, 73, 1.7],
    [30, 69, 1.4],
  ];
  for (const [beat, midi, len] of ans2) {
    c.at(beat, (t) => {
      c.flute(t, midi, len * 0.92, { gain: 0.07, pan: -0.1 });
      c.horn(t, midi - 12, len * 0.94, { gain: 0.058, pan: 0.08 });
    });
  }
  // Low suspense swell into bars 5 and the loop: the shadow under the daylight.
  for (const b of [12, 28]) {
    c.at(b, (t) => {
      const root = c.chord(Math.floor((b + 4) / 4) % bars).bass;
      c.tone(t, {
        freq: mtof(root),
        dur: c.beats(4) * 1.02,
        gain: 0.07,
        type: 'sawtooth',
        drive: 1.2,
        filters: [{ type: 'lowpass', freq: 300, q: 0.8 }],
        env: { attack: c.beats(2.6), decay: 0.2, sustain: 0.88, release: c.beats(0.5) },
        pan: -0.12,
      });
      c.tone(t, {
        freq: mtof(root + 7),
        dur: c.beats(4) * 1.02,
        gain: 0.042,
        type: 'sawtooth',
        drive: 1.1,
        filters: [{ type: 'lowpass', freq: 340, q: 0.8 }],
        env: { attack: c.beats(2.8), decay: 0.2, sustain: 0.88, release: c.beats(0.5) },
        pan: 0.14,
      });
    });
  }
  c.at(7.5, (t) => c.tom(t, 40, 0.42, 0.32, -0.2));
  c.at(15.5, (t) => c.tom(t, 40, 0.46, 0.32, 0.2));
  c.at(23.5, (t) => c.tom(t, 40, 0.42, 0.32, -0.2));
  c.at(31, (t) => c.riser(t, 1.0, { gain: 0.42, from: 520, to: 1900 }));
  c.at(31.5, (t) => c.tom(t, 40, 0.48, 0.34, 0.2));
}

/**
 * 长夜：风暴求生 —— 低鸣暗流、远雷般脉冲、稀疏主题与金属吱呀。
 * 66 BPM, 8 bars, D minor (Dm-Dm-Bb-Gm-Dm-Bb-Em-A). Slow, patient dread.
 */
function composeNight(c: Composer): void {
  const bars = c.spec.bars;
  for (let bar = 0; bar < bars; bar++) {
    const start = bar * 4;
    const chord = c.chord(bar);
    const root = chord.bass;
    const swellBar = bar === 1 || bar === 5;
    c.at(start, (t) => {
      c.pad(t, chord.pad, 4, { gain: 0.05, attack: 1.1, release: 1.4, cutoff: 600 });
      c.pad(t, [chord.pad[0] - 12, chord.pad[1] - 12], 4, { gain: 0.03, attack: 1.3, release: 1.5, cutoff: 360 });
      c.bass(t, root, 3.7, { gain: 0.15, style: 'long' });
      if (bar % 2 === 0) c.boom(t, bar === 0 || bar === 4 ? 0.75 : 0.55, { freq: 44, dur: 1.7 });
      if (swellBar) c.thunderPulse(t + c.beats(1.2), 0.85, bar === 1 ? -0.35 : 0.3);
      if (bar >= 4) c.strings(t, [chord.pad[2] + 12, chord.pad[0] + 24], 4, { gain: 0.014, attack: 1.2, release: 1.3, cutoff: 1400 });
      if (bar === 2 || bar === 6) {
        // Unresolved minor-second ghost high in the strings.
        c.tone(t + c.beats(0.5), {
          freq: mtof(chord.pad[0] + 13),
          dur: c.beats(3.4),
          gain: 0.024,
          type: 'sawtooth',
          filters: [{ type: 'lowpass', freq: 1000 }],
          env: { attack: 1.4, decay: 0.4, sustain: 0.78, release: 1.0 },
          vibrato: { rate: 4.1, depth: 9, delay: 0.4 },
          pan: 0.38,
        });
      }
    });
    // Distant pulse under the bar: low tom heartbeats, far off.
    c.at(start + 2.5, (t) => c.tom(t, 38, 0.36, 0.62, 0.18));
    c.at(start + 3.5, (t) => c.tom(t, 38, 0.22, 0.55, -0.2));
    // Sparse storm creaks.
    if (bar === 3) c.at(start + 2.25, (t) => c.metalScrape(t, { gain: 0.5, dur: c.beats(1.1), pan: 0.4 }));
    if (bar === 6) c.at(start + 0.75, (t) => c.clank(t, { base: 260, gain: 0.36, decay: 1.2, pan: 0.3 }));
    if (bar === 7) c.at(start + 1.5, (t) => c.metalScrape(t, { gain: 0.44, dur: c.beats(1.2), pan: -0.38 }));
  }
  // Sparse motif: low horn bars 1-2 (tonic D3), exposed and slow.
  c.motif(
    0,
    (t, midi, beats) => {
      c.horn(t, midi, beats * 0.96, { gain: 0.082, pan: -0.08 });
      c.strings(t, [midi + 12], Math.max(1.2, beats * 0.9), { gain: 0.018, attack: 0.6, release: 0.8, cutoff: 1500, pan: 0.25 });
    },
    { tonic: 50 },
  );
  // Far-off celesta restatement bars 5-6 (tonic D4), with long tails.
  c.motif(16, (t, midi, beats, i) => {
    c.pluck(t, midi, beats, { gain: 0.062, timbre: 'celesta', pan: -0.16 });
    c.pluck(t, midi - 12, beats, { gain: 0.04, timbre: 'piano', pan: 0.18 });
    if (i === 2 || i === 4) c.pluck(t, midi + 12, beats * 0.8, { gain: 0.017, timbre: 'bell', pan: 0.34 });
  });
  // Answer bars 7-8: A-G-E-D over Em -> A, ending unresolved on the dominant.
  const ans: Array<[number, number, number]> = [
    [24, 69, 1.8],
    [26.2, 67, 1.2],
    [27.8, 64, 1.9],
    [30, 62, 2.0],
  ];
  for (const [beat, midi, len] of ans) {
    c.at(beat, (t) => {
      c.pluck(t, midi, len, { gain: 0.056, timbre: 'celesta', pan: 0.14 });
      c.horn(t, midi - 12, len * 0.95, { gain: 0.046, pan: -0.12 });
    });
  }
  // Wind rises into the loop; a distant rumble answers.
  c.at(30.5, (t) => c.riser(t, 1.5, { gain: 0.34, from: 260, to: 1100 }));
  c.at(15, (t) => c.riser(t, 1.0, { gain: 0.28, from: 240, to: 900 }));
  c.at(31.5, (t) => c.boom(t, 0.3, { freq: 42, dur: 1.4 }));
}

/**
 * 安全屋：琥珀暖光 —— 指弹吉他、电钢琴、暖垫、轻刷鼓/沙锤，大调主题温柔陈述。
 * 78 BPM, 8 bars, D major (D-Bm-Em-A-D-G-Bm-A), intimate and unhurried.
 */
function composeSafehouse(c: Composer): void {
  const bars = c.spec.bars;
  for (let bar = 0; bar < bars; bar++) {
    const start = bar * 4;
    const chord = c.chord(bar);
    const root = chord.bass;
    const lift = bar >= 4;
    c.at(start, (t) => {
      c.pad(t, chord.pad, 4, { gain: 0.04, attack: 0.7, release: 1.0, cutoff: 1150 });
      c.pad(t, chord.pad.map((n) => n + 12), 4, { gain: 0.014, attack: 0.9, release: 1.0, cutoff: 1800, type: 'triangle' });
      c.bass(t, root, 2.2, { gain: 0.12, style: 'long' });
      // Warm electric-piano chord on the downbeat, softly rolled.
      c.keys(t, chord.pad[0], 3.3, { gain: 0.036, pan: -0.16 });
      c.keys(t + c.beats(0.06), chord.pad[1], 3.3, { gain: 0.03, pan: 0.12 });
      c.keys(t + c.beats(0.12), chord.pad[2], 3.3, { gain: 0.028, pan: 0.26 });
      c.keys(t + c.beats(0.18), chord.pad[2] + 12, 2.8, { gain: 0.016, pan: -0.28 });
    });
    // Soft kick, brushed snare and a light shaker.
    c.at(start, (t) => c.kick(t, 0.4, true));
    c.at(start + 2.5, (t) => c.kick(t, 0.3, true));
    c.at(start + 1.0, (t) => c.brush(t, 0.72, 0.08));
    c.at(start + 3.0, (t) => c.brush(t, 0.86, -0.08));
    if (bar % 2 === 1) c.at(start + 3.75, (t) => c.rim(t, 0.42, 0.26));
    for (let i = 1; i < 8; i += 2) c.at(start + i * 0.5, (t) => c.shaker(t, 0.42, 0.2));
    // Fingerpicked guitar arpeggio (8ths), thumb on the root at the downbeat.
    const pat = [0, 1, 2, 1, 0, 2, 1, 2];
    for (let i = 0; i < 8; i++) {
      const midi = chord.pad[pat[i]] + 12;
      c.at(start + i * 0.5, (t) => {
        c.guitar(t, midi, 0.62, { gain: i === 0 ? 0.064 : 0.048, pan: i % 2 === 0 ? -0.3 : 0.3 });
        if (i === 0) c.guitar(t + 0.012, midi - 12, 0.7, { gain: 0.04, pan: 0.06 });
      });
    }
    c.at(start + 2.5, (t) => c.bass(t, root + 7, 0.9, { gain: 0.075, style: 'pulse' }));
    c.at(start + 3.5, (t) => c.bass(t, root + (bar % 2 === 0 ? 0 : 7), 0.45, { gain: 0.06, style: 'ostinato' }));
    if (lift) {
      c.at(start + 1.5, (t) => c.rim(t, 0.46, -0.22));
      c.at(start + 2.0, (t) => c.tom(t, 47, 0.26, 0.36, 0.16));
    }
  }
  // Motif (bars 1-2): fingerpicked guitar in major + celesta/piano halo.
  c.motif(0, (t, midi, beats, i) => {
    c.guitar(t, midi, beats * 0.96, { gain: 0.085, pan: -0.12 });
    c.pluck(t, midi, beats, { gain: 0.04, timbre: 'celesta', pan: 0.24 });
    c.pluck(t, midi - 12, beats, { gain: 0.032, timbre: 'piano', pan: 0.08 });
    c.keys(t, midi, beats * 0.9, { gain: 0.022, pan: 0.28 });
    if (i === 2) c.pluck(t, midi + 12, beats * 0.8, { gain: 0.016, timbre: 'bell', pan: 0.36 });
  });
  // Answer (bars 3-4): A-G-F#-E-D over Em -> A, warm and settling.
  const ans1: Array<[number, number, number]> = [
    [8, 69, 1.6],
    [9.5, 67, 1.0],
    [10.5, 66, 1.4],
    [12, 64, 1.6],
    [13.5, 62, 1.8],
  ];
  for (const [beat, midi, len] of ans1) {
    c.at(beat, (t) => {
      c.guitar(t, midi, len * 0.95, { gain: 0.064, pan: 0.14 });
      c.pluck(t, midi, len, { gain: 0.034, timbre: 'celesta', pan: -0.24 });
      c.pluck(t, midi - 12, len, { gain: 0.028, timbre: 'piano', pan: -0.06 });
    });
  }
  // Restate (bars 5-6): guitar + soft horn an octave down + strings.
  c.motif(16, (t, midi, beats, i) => {
    c.guitar(t, midi, beats * 0.96, { gain: 0.078, pan: 0.12 });
    c.horn(t, midi - 12, beats * 0.95, { gain: 0.068, pan: -0.08 });
    c.pluck(t, midi, beats, { gain: 0.038, timbre: 'celesta', pan: -0.24 });
    c.strings(t, [midi, midi + 12], Math.max(0.9, beats * 0.9), { gain: 0.016, attack: 0.25, release: 0.4, cutoff: 2100, pan: 0.28 });
    if (i === 2) c.pluck(t, midi + 12, beats, { gain: 0.017, timbre: 'bell', pan: 0.35 });
  });
  // Cadence (bars 7-8) over Bm -> A: E-F#-A-F#-D, resolving into the loop.
  const ans2: Array<[number, number, number]> = [
    [24, 64, 1.4],
    [25.5, 66, 1.0],
    [26.5, 69, 1.6],
    [28.5, 66, 1.2],
    [30, 62, 2.0],
  ];
  for (const [beat, midi, len] of ans2) {
    c.at(beat, (t) => {
      c.guitar(t, midi, len * 0.95, { gain: 0.066, pan: -0.12 });
      c.pluck(t, midi, len, { gain: 0.04, timbre: 'celesta', pan: 0.24 });
      c.horn(t, midi - 12, len * 0.94, { gain: 0.044, pan: 0.06 });
    });
  }
  // Soft warm thumps and a breath of air into the loop.
  c.at(0, (t) => c.boom(t, 0.42, { freq: 56, dur: 1.0 }));
  c.at(16, (t) => c.boom(t, 0.36, { freq: 56, dur: 1.0 }));
  c.at(7.5, (t) => c.tom(t, 40, 0.3, 0.36, -0.16));
  c.at(15.5, (t) => c.tom(t, 40, 0.3, 0.36, 0.16));
  c.at(31, (t) => c.riser(t, 1.0, { gain: 0.3, from: 600, to: 1700 }));
}

/**
 * 霸王龙：猎场狂奔 —— 重低音太鼓/战鼓、低弦、铜管感渐强、T-Rex 低吼与
 * 主题碎片，后半段层层升级。156 BPM, 8 bars, D minor with bII (Eb) menace.
 */
function composeBoss(c: Composer): void {
  const bars = c.spec.bars;
  const fastRhythm = [0, 0.75, 1.25, 2.25, 2.75];
  const fastLengths = [0.65, 0.5, 0.65, 0.5, 0.9];
  const fragRhythm = [0, 0.75, 1.25];
  const fragLengths = [0.6, 0.5, 0.85];
  for (let bar = 0; bar < bars; bar++) {
    const start = bar * 4;
    const chord = c.chord(bar);
    const root = chord.bass;
    const heavy = bar >= 4;
    const fillBar = bar === 3 || bar === 7;
    // Low strings + pad + sub drop on every bar.
    c.at(start, (t) => {
      c.pad(t, chord.pad, 4, { gain: 0.034, attack: 0.14, release: 0.4, cutoff: 900 });
      c.strings(t, [chord.pad[0], chord.pad[2]], 4, { gain: 0.024, attack: 0.16, release: 0.32, cutoff: 1500 });
      if (heavy) c.strings(t, [chord.pad[2] + 12, chord.pad[0] + 24], 4, { gain: 0.02, attack: 0.16, release: 0.32, cutoff: 2300 });
      if (heavy) c.choir(t, [root + 12, chord.pad[1] + 12], 2.6, { gain: 0.036, attack: 0.22, release: 0.38 });
      c.boom(t, bar === 0 || bar === 4 ? 1.05 : 0.72, { freq: 52, dur: 0.85 });
      if (bar === 0 || bar === 4 || bar === 7) c.crash(t, heavy ? 1.05 : 0.85, bar % 2 === 0 ? 0.2 : -0.2);
      // Brass-like synth swell: filter opens across the chord.
      c.brassSwell(t, chord.pad.map((n) => n + 12), heavy ? 2.6 : 2.0, {
        gain: heavy ? 0.054 : 0.04,
        bright: 1.15,
        attack: 0.5,
        release: 0.26,
        pan: 0,
      });
      c.brass(t, root + 12, 1.5, { gain: heavy ? 0.072 : 0.056, bright: 0.92, pan: 0.08 });
      // The hunter's growl: low, wet, formant-shaped.
      c.lowGrowl(t + c.beats(0.5), heavy ? 1.05 : 0.82, { freq: bar % 2 === 0 ? 58 : 52, dur: c.beats(1.7), pan: bar % 2 === 0 ? -0.1 : 0.1 });
    });
    // Big taiko / war-drum groove.
    const taiko: Array<[number, number, number, number]> = [
      [0, 43, 1.16, -0.12],
      [0.75, 43, 0.74, 0.2],
      [1.5, 47, 0.72, 0.16],
      [2.0, 43, 1.02, -0.1],
      [2.5, 47, 0.64, 0.22],
      [2.75, 50, 0.58, -0.25],
      [3.25, 43, 0.84, 0.14],
      [3.5, 43, 0.76, -0.16],
    ];
    for (const [beat, midi, g, pan] of taiko) {
      c.at(start + beat, (t) => c.tom(t, midi, heavy ? g * 1.08 : g, 0.32, pan));
    }
    if (heavy) {
      c.at(start + 1.25, (t) => c.tom(t, 50, 0.46, 0.24, 0.24));
      c.at(start + 2.25, (t) => c.tom(t, 47, 0.5, 0.26, -0.24));
      for (let i = 1; i < 16; i += 2) c.at(start + i * 0.25, (t) => c.shaker(t, 0.74, 0.12));
    }
    // Kick / snare / hats.
    c.at(start, (t) => c.kick(t, 1.18));
    c.at(start + 1.5, (t) => c.kick(t, 0.82));
    c.at(start + 2.0, (t) => c.kick(t, 1.04));
    if (heavy) c.at(start + 3.5, (t) => c.kick(t, 0.76));
    c.at(start + 1.0, (t) => c.snare(t, 0.96, 0.1));
    c.at(start + 3.0, (t) => c.snare(t, 1.02, -0.1));
    if (bar % 2 === 0) c.at(start + 2.75, (t) => c.snare(t, 0.44, 0.18));
    for (let i = 0; i < 8; i++) {
      c.at(start + i * 0.5, (t) => c.hat(t, i % 2 === 0 ? 0.78 : 0.56, false, i % 2 === 0 ? 0.24 : -0.24));
    }
    // Driving 16th low-bass ostinato with fifth/octave kicks (heavier in the second half).
    const bassPat = heavy ? [0, 0, 0, 0, 0, 0, 7, 0, 0, 0, 0, 0, 12, 0, 7, 0] : [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 7, 0, 0, 0];
    for (let i = 0; i < 16; i++) {
      const accent = i === 0 || i === 4 || i === 8 || i === 12;
      c.at(start + i * 0.25, (t) =>
        c.bass(t, root + bassPat[i], 0.22, { gain: accent ? 0.17 : 0.115, style: 'ostinato', drive: 1.9 }),
      );
    }
    // Short brass stabs on the off-beats.
    const stabs = heavy ? [1.75, 2.5, 3.25] : [1.75, 3.25];
    for (const sb of stabs) {
      c.at(start + sb, (t) => {
        chord.pad.forEach((n, i) => c.brass(t, n + 12, 0.34, { gain: 0.04, bright: 1.05, pan: i % 2 === 0 ? -0.24 : 0.24 }));
        c.brass(t, root + 12, 0.34, { gain: 0.046, bright: 0.9, pan: 0 });
      });
    }
    // Tom fill + riser into bars 5 and the loop.
    if (fillBar) {
      c.at(start + 3.0, (t) => c.tom(t, 45, 0.88, 0.26, -0.3));
      c.at(start + 3.25, (t) => c.tom(t, 45, 0.84, 0.24, 0.3));
      c.at(start + 3.5, (t) => c.tom(t, 48, 0.96, 0.24, -0.28));
      c.at(start + 3.75, (t) => c.tom(t, 50, 1.02, 0.24, 0.28));
      c.at(start + 2.0, (t) => c.riser(t, 2.0, { gain: 1.0, from: 420, to: 3000 }));
    }
  }
  // Motif fragments + full statements, escalating:
  // bars 1-2: fragment; bars 3-4: fragment then full; bars 5-6: heavy full statements;
  // bars 7-8: bII growl, then A-major full statement resolving into the loop.
  c.motif(
    0,
    (t, midi, beats) => {
      c.brass(t, midi, beats * 0.88, { gain: 0.082, bright: 1.05, pan: -0.08 });
      c.horn(t, midi - 12, beats * 0.88, { gain: 0.06, pan: 0.12 });
    },
    { rhythm: fragRhythm, lengths: fragLengths },
  );
  c.motif(
    4,
    (t, midi, beats) => {
      c.brass(t, midi, beats * 0.88, { gain: 0.086, bright: 1.05, pan: -0.08 });
      c.horn(t, midi - 12, beats * 0.88, { gain: 0.062, pan: 0.12 });
    },
    { rhythm: fragRhythm, lengths: fragLengths },
  );
  c.motif(
    8,
    (t, midi, beats) => {
      c.brass(t, midi, beats * 0.86, { gain: 0.09, bright: 1.1, pan: -0.08 });
      c.brass(t, midi - 12, beats * 0.86, { gain: 0.058, bright: 0.95, pan: 0.12 });
      c.choir(t, [midi - 12], beats, { gain: 0.032 });
    },
    { rhythm: fastRhythm, lengths: fastLengths },
  );
  c.motif(
    12,
    (t, midi, beats) => {
      c.brass(t, midi, beats * 0.86, { gain: 0.086, bright: 1.1, pan: -0.06 });
      c.horn(t, midi - 12, beats * 0.86, { gain: 0.06, pan: 0.1 });
    },
    { rhythm: fragRhythm, lengths: fragLengths },
  );
  for (const beat of [16, 20]) {
    c.motif(
      beat,
      (t, midi, beats) => {
        c.brass(t, midi, beats * 0.88, { gain: 0.104, bright: 1.22, pan: -0.08 });
        c.brass(t, midi - 12, beats * 0.88, { gain: 0.064, bright: 0.98, pan: 0.14 });
        c.choir(t, [midi - 12, midi], beats, { gain: 0.044 });
        c.pluck(t, midi + 12, beats, { gain: 0.026, timbre: 'bell', pan: 0.36 });
      },
      { rhythm: fastRhythm, lengths: fastLengths },
    );
  }
  // A-major turnaround over the final bar (A chord): full, heavy, resolving to Dm.
  c.motif(
    28,
    (t, midi, beats) => {
      c.brass(t, midi, beats * 0.88, { gain: 0.108, bright: 1.25, pan: -0.08 });
      c.brass(t, midi - 12, beats * 0.88, { gain: 0.066, bright: 1.0, pan: 0.14 });
      c.choir(t, [midi - 12, midi], beats, { gain: 0.048 });
      c.pluck(t, midi + 12, beats, { gain: 0.026, timbre: 'bell', pan: -0.34 });
    },
    { tonic: 69, intervals: [0, 4, 7, 5, 2], rhythm: fastRhythm, lengths: fastLengths },
  );
  // Final riser and a sub drop into the loop.
  c.at(30, (t) => c.riser(t, 2.0, { gain: 1.12, from: 420, to: 3200 }));
  c.at(23, (t) => c.riser(t, 1.0, { gain: 0.72, from: 460, to: 2400 }));
}

/**
 * 破晓：释然与晨光 —— 暖弦/高垫、圆号+长笛大调主题、钢琴琶音、晨钟与合唱
 * “呜”声；Em 段与悬置经过音留下一点不舍。70 BPM, 8 bars, D major.
 */
function composeDawn(c: Composer): void {
  const bars = c.spec.bars;
  for (let bar = 0; bar < bars; bar++) {
    const start = bar * 4;
    const chord = c.chord(bar);
    const root = chord.bass;
    const lift = bar >= 4;
    c.at(start, (t) => {
      c.pad(t, chord.pad, 4, { gain: 0.046, attack: 0.65, release: 1.0, cutoff: 1350 });
      c.pad(t, chord.pad.map((n) => n + 12), 4, { gain: 0.02, attack: 0.85, release: 1.0, cutoff: 2100, type: 'triangle' });
      if (lift) c.choir(t, chord.pad.map((n) => n + 12), 4, { gain: 0.028, attack: 0.4, release: 0.55 });
      c.bass(t, root, 2.1, { gain: 0.145, style: 'long' });
      c.boom(t, bar === 0 || bar === 4 || bar === 7 ? 0.52 : 0.34, { freq: 58, dur: 1.0 });
      if (bar === 0 || bar === 4) {
        c.shimmer(t, [chord.pad[2] + 24, chord.pad[0] + 36], 2.6, { gain: 0.017, pan: bar === 0 ? -0.28 : 0.28 });
        c.pluck(t, 86, 2, { gain: 0.022, timbre: 'bell', pan: 0.35 });
      }
      if (bar === 7) {
        c.crash(t, 0.42, 0.16);
        c.pluck(t, 86, 2.4, { gain: 0.028, timbre: 'bell', pan: 0.28 });
        c.pluck(t, 90, 2.4, { gain: 0.021, timbre: 'bell', pan: -0.3 });
      }
      if (bar === 4) {
        c.brassSwell(t, chord.pad.map((n) => n + 12), 3.2, { gain: 0.03, bright: 0.82, attack: 0.9, release: 0.42, pan: 0 });
      }
      if (bar === 7) {
        c.brassSwell(t, chord.pad.map((n) => n + 12), 3.0, { gain: 0.036, bright: 0.86, attack: 0.5, release: 0.5, pan: 0 });
      }
    });
    // Flowing piano arpeggio (8ths) + soft percussion.
    const arp = [0, 2, 1, 2, 0, 2, 1, 2];
    for (let i = 0; i < 8; i++) {
      const midi = chord.pad[arp[i]] + 12;
      c.at(start + i * 0.5, (t) =>
        c.pluck(t, midi, 0.64, { gain: i === 0 ? 0.058 : 0.043, timbre: 'piano', pan: i % 2 === 0 ? -0.3 : 0.3 }),
      );
    }
    if (lift) {
      for (let i = 1; i < 8; i += 2) c.at(start + i * 0.5, (t) => c.shaker(t, 0.48, 0.22));
      c.at(start + 1.0, (t) => c.brush(t, 0.62, 0.06));
      c.at(start + 3.0, (t) => c.brush(t, 0.74, -0.06));
      c.at(start + 3.5, (t) => c.tom(t, 47, 0.26, 0.34, -0.2));
    } else {
      c.at(start + 3.0, (t) => c.rim(t, 0.5, 0.22));
    }
    c.at(start, (t) => c.kick(t, 0.36, true));
    c.at(start + 2.5, (t) => c.kick(t, 0.48, true));
    c.at(start + 2.0, (t) => c.tom(t, 45, 0.3, 0.4, 0.18));
    c.at(start + 2.5, (t) => c.bass(t, root + 7, 0.9, { gain: 0.075, style: 'pulse' }));
    c.at(start + 3.5, (t) => c.bass(t, root, 0.45, { gain: 0.065, style: 'ostinato' }));
    if (lift) c.at(start, (t) => c.strings(t, [chord.pad[2] + 12, chord.pad[0] + 24], 4, { gain: 0.018, attack: 0.7, release: 0.9, cutoff: 2000 }));
  }
  // Motif (bars 1-2): warm horn + sunrise flute an octave up (D-F#-A-G-E).
  c.motif(0, (t, midi, beats, i) => {
    c.horn(t, midi, beats * 0.95, { gain: 0.096, pan: -0.06 });
    c.flute(t, midi + 12, beats * 0.94, { gain: 0.056, pan: 0.14 });
    c.pluck(t, midi, beats, { gain: 0.036, timbre: 'piano', pan: 0.14 });
    c.strings(t, [midi + 12], Math.max(1.0, beats * 0.9), { gain: 0.026, attack: 0.18, release: 0.35, cutoff: 2500, pan: 0.28 });
    if (i === 2) c.pluck(t, midi + 24, beats, { gain: 0.024, timbre: 'bell', pan: 0.35 });
  });
  // Answer (bars 3-4): A-G-F#-E-D over Bm -> G, tender and falling.
  const ans: Array<[number, number, number]> = [
    [8, 69, 1.6],
    [9.5, 67, 0.9],
    [10.5, 66, 1.6],
    [12, 64, 1.0],
    [13.5, 62, 1.8],
  ];
  for (const [beat, midi, len] of ans) {
    c.at(beat, (t) => {
      c.horn(t, midi, len * 0.95, { gain: 0.088, pan: -0.06 });
      c.flute(t, midi + 12, len * 0.94, { gain: 0.046, pan: 0.16 });
      c.guitar(t, midi, len * 0.95, { gain: 0.056, pan: 0.14 });
      c.strings(t, [midi + 12], Math.max(1.0, len * 0.9), { gain: 0.024, attack: 0.2, release: 0.38, cutoff: 2400, pan: -0.26 });
    });
  }
  // Restate (bars 5-6) with choir, guitar and bells — the full sunrise statement.
  c.motif(16, (t, midi, beats, i) => {
    c.horn(t, midi, beats * 0.95, { gain: 0.088, pan: -0.06 });
    c.flute(t, midi + 12, beats * 0.94, { gain: 0.05, pan: 0.16 });
    c.choir(t, [midi, midi + 12], beats, { gain: 0.026, attack: 0.3, release: 0.45 });
    c.guitar(t, midi, beats * 0.95, { gain: 0.056, pan: 0.14 });
    c.strings(t, [midi + 12], Math.max(1.0, beats * 0.9), { gain: 0.024, attack: 0.2, release: 0.38, cutoff: 2500, pan: -0.26 });
    c.pluck(t, midi + 24, beats, { gain: 0.026, timbre: 'bell', pan: i % 2 === 0 ? -0.34 : 0.34 });
  });
  // Resolution (bars 7-8) over A -> D: E-F#-A-D-A, landing squarely on the tonic.
  const res: Array<[number, number, number]> = [
    [24, 64, 1.4],
    [25.5, 66, 1.0],
    [26.5, 69, 1.6],
    [28, 74, 2.8],
    [30.6, 69, 1.0],
  ];
  for (const [beat, midi, len] of res) {
    const final = beat === 28;
    c.at(beat, (t) => {
      c.horn(t, midi, len * 0.95, { gain: final ? 0.1 : 0.088, pan: -0.06 });
      c.flute(t, midi + 12, len * 0.94, { gain: final ? 0.056 : 0.048, pan: 0.16 });
      c.choir(t, [midi, midi + 12], len, { gain: final ? 0.032 : 0.026, attack: 0.28, release: 0.5 });
      c.guitar(t, midi, len * 0.95, { gain: 0.056, pan: 0.14 });
      c.strings(t, [midi + 12, midi + 24], Math.max(1.0, len * 0.9), { gain: final ? 0.028 : 0.024, attack: 0.2, release: 0.45, cutoff: 2500, pan: -0.26 });
      if (final) {
        c.pluck(t, 86, len, { gain: 0.032, timbre: 'bell', pan: 0.34 });
        c.pluck(t, 90, len, { gain: 0.024, timbre: 'bell', pan: -0.32 });
      }
    });
  }
  c.at(14.5, (t) => c.riser(t, 1.5, { gain: 0.42, from: 620, to: 2200 }));
  c.at(31, (t) => c.riser(t, 1.0, { gain: 0.4, from: 620, to: 2100 }));
}

const COMPOSERS: Record<MoodId, (c: Composer) => void> = {
  title: composeTitle,
  select: composeSelect,
  jungle: composeJungle,
  chase: composeChase,
  interior: composeInterior,
  climax: composeClimax,
  ending: composeEnding,
  day: composeDay,
  night: composeNight,
  safehouse: composeSafehouse,
  boss: composeBoss,
  dawn: composeDawn,
};

/* ------------------------------------------------------------------ */
/* Continuous drone beds                                              */
/* ------------------------------------------------------------------ */

function startMoodDrones(mood: MoodId, env: MoodBaseEnv, vm: VoiceManager, dest: AudioNode): Voice[] {
  const out: Voice[] = [];
  const add = (opts: DroneOpts): void => {
    const v = playDrone(env.ctx, vm, env.noise, dest, { tag: 'music', ...opts });
    if (v) out.push(v);
  };
  switch (mood) {
    case 'title':
      add({ freq: mtof(38), gain: 0.085, type: 'sine' });
      add({ freq: mtof(45), gain: 0.042, type: 'sine', pan: 0.15 });
      add({ freq: mtof(38), gain: 0.05, type: 'sawtooth', filter: { type: 'lowpass', freq: 170 }, pan: -0.1, lfo: { rate: 0.11, depth: 0.25 } });
      add({ noise: 'brown', gain: 0.026, filter: { type: 'lowpass', freq: 220 }, lfo: { rate: 0.07, depth: 0.4 } });
      break;
    case 'select':
      add({ freq: mtof(38), gain: 0.06, type: 'sine' });
      add({ freq: mtof(45), gain: 0.03, type: 'sine', pan: 0.2 });
      add({ noise: 'pink', gain: 0.016, filter: { type: 'bandpass', freq: 600, q: 0.8 }, lfo: { rate: 0.1, depth: 0.35 } });
      break;
    case 'jungle':
      add({ freq: mtof(38), gain: 0.09, type: 'sine' });
      add({ freq: mtof(45), gain: 0.046, type: 'sine', pan: 0.18 });
      add({ freq: mtof(38), gain: 0.055, type: 'sawtooth', filter: { type: 'lowpass', freq: 150 }, pan: -0.15, lfo: { rate: 0.09, depth: 0.3 } });
      add({ noise: 'brown', gain: 0.048, filter: { type: 'lowpass', freq: 260 }, lfo: { rate: 0.06, depth: 0.45 } });
      add({ noise: 'pink', gain: 0.02, filter: { type: 'bandpass', freq: 1100, q: 0.6 }, lfo: { rate: 0.13, depth: 0.5 }, pan: 0.3 });
      break;
    case 'chase':
      add({ freq: mtof(38), gain: 0.08, type: 'sine' });
      add({ freq: mtof(38), gain: 0.046, type: 'sawtooth', filter: { type: 'lowpass', freq: 190 }, pan: -0.1, lfo: { rate: 0.2, depth: 0.25 } });
      add({ noise: 'brown', gain: 0.032, filter: { type: 'lowpass', freq: 200 }, lfo: { rate: 0.15, depth: 0.4 } });
      break;
    case 'interior':
      add({ freq: mtof(38), gain: 0.078, type: 'sine' });
      add({ freq: mtof(44), gain: 0.034, type: 'sine', pan: -0.22, lfo: { rate: 0.13, depth: 0.35 } });
      add({ noise: 'brown', gain: 0.032, filter: { type: 'lowpass', freq: 180 }, lfo: { rate: 0.08, depth: 0.5 } });
      add({ noise: 'pink', gain: 0.014, filter: { type: 'bandpass', freq: 2200, q: 0.7 }, lfo: { rate: 0.17, depth: 0.6 }, pan: 0.3 });
      break;
    case 'climax':
      add({ freq: mtof(38), gain: 0.088, type: 'sine' });
      add({ freq: mtof(45), gain: 0.046, type: 'sine', pan: 0.15 });
      add({ freq: mtof(38), gain: 0.055, type: 'sawtooth', filter: { type: 'lowpass', freq: 200 }, pan: -0.12, lfo: { rate: 0.18, depth: 0.28 } });
      add({ noise: 'brown', gain: 0.036, filter: { type: 'lowpass', freq: 230 }, lfo: { rate: 0.14, depth: 0.45 } });
      break;
    case 'ending':
      add({ freq: mtof(38), gain: 0.08, type: 'sine' });
      add({ freq: mtof(45), gain: 0.046, type: 'sine', pan: 0.18 });
      add({ freq: mtof(50), gain: 0.036, type: 'triangle', pan: -0.15, lfo: { rate: 0.1, depth: 0.3 } });
      add({ noise: 'pink', gain: 0.022, filter: { type: 'bandpass', freq: 800, q: 0.6 }, lfo: { rate: 0.08, depth: 0.45 } });
      break;
    /* ------------------------- v2.0 drone beds ------------------------- */
    case 'day':
      // Open air and warm ground: a soft D/A pedal with a breath of humid air.
      add({ freq: mtof(38), gain: 0.078, type: 'sine' });
      add({ freq: mtof(45), gain: 0.04, type: 'sine', pan: 0.18 });
      add({ freq: mtof(50), gain: 0.028, type: 'triangle', pan: -0.16, lfo: { rate: 0.1, depth: 0.28 } });
      add({ noise: 'pink', gain: 0.02, filter: { type: 'bandpass', freq: 950, q: 0.6 }, lfo: { rate: 0.08, depth: 0.45 }, pan: 0.28 });
      add({ noise: 'brown', gain: 0.024, filter: { type: 'lowpass', freq: 240 }, lfo: { rate: 0.06, depth: 0.35 } });
      break;
    case 'night':
      // Deep storm darkness: sub rumble, driven low pedal and distant wind.
      add({ freq: mtof(26), gain: 0.062, type: 'sine' });
      add({ freq: mtof(38), gain: 0.09, type: 'sine' });
      add({ freq: mtof(38), gain: 0.056, type: 'sawtooth', filter: { type: 'lowpass', freq: 130 }, pan: -0.12, lfo: { rate: 0.08, depth: 0.32 } });
      add({ noise: 'brown', gain: 0.058, filter: { type: 'lowpass', freq: 140 }, lfo: { rate: 0.055, depth: 0.5 } });
      add({ noise: 'pink', gain: 0.022, filter: { type: 'bandpass', freq: 420, q: 0.7 }, lfo: { rate: 0.07, depth: 0.6 }, pan: 0.3 });
      break;
    case 'safehouse':
      // Amber room tone: warm pedal, hushed air, no sub pressure.
      add({ freq: mtof(38), gain: 0.074, type: 'sine' });
      add({ freq: mtof(45), gain: 0.04, type: 'sine', pan: 0.15 });
      add({ freq: mtof(50), gain: 0.03, type: 'triangle', pan: -0.18, lfo: { rate: 0.09, depth: 0.3 } });
      add({ noise: 'pink', gain: 0.013, filter: { type: 'bandpass', freq: 720, q: 0.7 }, lfo: { rate: 0.08, depth: 0.5 }, pan: 0.25 });
      break;
    case 'boss':
      // Hunt pressure: sub + fifth pedal + faster-breathed low noise.
      add({ freq: mtof(26), gain: 0.072, type: 'sine' });
      add({ freq: mtof(38), gain: 0.095, type: 'sine' });
      add({ freq: mtof(38), gain: 0.06, type: 'sawtooth', filter: { type: 'lowpass', freq: 170 }, pan: -0.12, lfo: { rate: 0.2, depth: 0.3 } });
      add({ freq: mtof(45), gain: 0.042, type: 'sine', pan: 0.16 });
      add({ noise: 'brown', gain: 0.044, filter: { type: 'lowpass', freq: 190 }, lfo: { rate: 0.16, depth: 0.42 } });
      break;
    case 'dawn':
      // Sunrise release: warm pedal, open fifth and gentle morning air.
      add({ freq: mtof(38), gain: 0.08, type: 'sine' });
      add({ freq: mtof(45), gain: 0.046, type: 'sine', pan: 0.18 });
      add({ freq: mtof(50), gain: 0.034, type: 'triangle', pan: -0.16, lfo: { rate: 0.1, depth: 0.3 } });
      add({ noise: 'pink', gain: 0.021, filter: { type: 'bandpass', freq: 820, q: 0.62 }, lfo: { rate: 0.07, depth: 0.45 }, pan: 0.28 });
      break;
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* MoodPlayer: lookahead scheduler + crossfade lifecycle              */
/* ------------------------------------------------------------------ */

/** Lookahead window (seconds) and timer period (ms). */
const LOOKAHEAD = 0.34;
const TICK_MS = 65;
const SCHEDULE_LEAD = 0.12;

export interface MoodPlayerOptions {
  onStopped?: (player: MoodPlayer) => void;
}

export class MoodPlayer {
  readonly mood: MoodId;
  readonly spec: MoodSpec;
  readonly vm: VoiceManager;
  private readonly base: MoodBaseEnv;
  private readonly gain: GainNode;
  private readonly events: Map<number, Array<(t: number) => void>>;
  private readonly stepDur: number;
  private readonly totalSteps: number;
  private readonly onStopped?: (player: MoodPlayer) => void;
  private timer: ReturnType<typeof setInterval> | null = null;
  private fadeTimer: ReturnType<typeof setTimeout> | null = null;
  private nextStep = 0;
  private nextTime = 0;
  private stopping = false;
  private disposed = false;
  private tickCount = 0;
  private scheduledEvents = 0;

  constructor(base: MoodBaseEnv, mood: MoodId, opts: MoodPlayerOptions = {}) {
    this.base = base;
    this.mood = mood;
    this.spec = MOOD_SPECS[mood];
    this.onStopped = opts.onStopped;
    this.vm = new VoiceManager(base.ctx);
    this.gain = base.ctx.createGain();
    this.gain.gain.value = 0.0001;
    this.gain.connect(base.musicBus);
    const env: PlayerEnv = { ctx: base.ctx, noise: base.noise, vm: this.vm, musicBus: base.musicBus };
    const composer = new Composer(env, this.gain, this.spec);
    COMPOSERS[mood](composer);
    this.events = composer.events;
    this.stepDur = moodStepSeconds(this.spec);
    this.totalSteps = moodTotalSteps(this.spec);
    for (const list of this.events.values()) this.scheduledEvents += list.length;
  }

  get isStopping(): boolean {
    return this.stopping || this.disposed;
  }

  get isDisposed(): boolean {
    return this.disposed;
  }

  get schedulerRunning(): boolean {
    return this.timer !== null && !this.stopping && !this.disposed;
  }

  get eventCount(): number {
    return this.scheduledEvents;
  }

  get ticks(): number {
    return this.tickCount;
  }

  /** Fade in, spin up the drone bed and start the lookahead scheduler. */
  start(): void {
    if (this.timer !== null || this.disposed || this.stopping) return;
    const ctx = this.base.ctx;
    const now = ctx.currentTime;
    try {
      this.gain.gain.cancelScheduledValues(now);
      this.gain.gain.setValueAtTime(0.0001, now);
      this.gain.gain.linearRampToValueAtTime(this.spec.trim, now + this.spec.fadeIn);
    } catch {
      /* ignore */
    }
    startMoodDrones(this.mood, this.base, this.vm, this.gain);
    this.nextStep = 0;
    this.nextTime = now + SCHEDULE_LEAD;
    this.timer = setInterval(() => {
      try {
        this.tick();
      } catch {
        /* a scheduler error must never surface as an uncaught timer exception */
      }
    }, TICK_MS);
    this.tick();
  }

  private tick(): void {
    if (this.stopping || this.disposed) return;
    const ctx = this.base.ctx;
    if (ctx.state !== 'running') return;
    const now = ctx.currentTime;
    // If we fell far behind (throttled tab, suspended context), skip ahead
    // instead of dumping overdue notes in a burst.
    if (this.nextTime < now - 0.25) {
      const skip = Math.ceil((now + 0.06 - this.nextTime) / this.stepDur);
      this.nextStep = (this.nextStep + skip) % this.totalSteps;
      this.nextTime += skip * this.stepDur;
    }
    const horizon = now + LOOKAHEAD;
    let guard = 0;
    while (this.nextTime < horizon && guard < 48) {
      guard += 1;
      const list = this.events.get(this.nextStep);
      if (list) {
        const time = this.nextTime;
        for (const play of list) {
          try {
            play(time);
          } catch {
            /* one broken note must never stop the loop */
          }
        }
      }
      this.nextStep = (this.nextStep + 1) % this.totalSteps;
      this.nextTime += this.stepDur;
      this.tickCount += 1;
    }
    this.vm.prune(now);
  }

  /** Fade out, stop scheduling, then dispose voices and the bus node. */
  stop(fadeOverride?: number): void {
    if (this.stopping || this.disposed) return;
    this.stopping = true;
    if (this.timer !== null) {
      clearInterval(this.timer);
      this.timer = null;
    }
    const ctx = this.base.ctx;
    const now = ctx.currentTime;
    const fade = clamp(fadeOverride ?? this.spec.fadeOut, 0.05, 3.5);
    try {
      rampParam(this.gain.gain, 0.0001, now, fade);
    } catch {
      /* ignore */
    }
    this.fadeTimer = setTimeout(() => {
      this.fadeTimer = null;
      this.finish();
    }, (fade + 0.14) * 1000);
  }

  /** Immediate teardown (used by stopAll / page hide when fade is not needed). */
  disposeNow(): void {
    if (this.fadeTimer !== null) {
      clearTimeout(this.fadeTimer);
      this.fadeTimer = null;
    }
    this.finish();
  }

  private finish(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.stopping = true;
    if (this.timer !== null) {
      clearInterval(this.timer);
      this.timer = null;
    }
    if (this.fadeTimer !== null) {
      clearTimeout(this.fadeTimer);
      this.fadeTimer = null;
    }
    try {
      this.vm.forceDisposeAll();
    } catch {
      /* ignore */
    }
    try {
      this.gain.disconnect();
    } catch {
      /* ignore */
    }
    this.events.clear();
    try {
      this.onStopped?.(this);
    } catch {
      /* ignore */
    }
  }
}
