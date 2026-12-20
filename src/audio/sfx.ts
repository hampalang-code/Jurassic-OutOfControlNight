/**
 * All 56 original sound effects, synthesised live on demand.
 *
 * The first 31 are the v1.1 soundscape, unchanged in name and character.
 * The 25 v2.0 additions are layered, realistic-leaning designs: firearms
 * (pistol / shotgun / rifle / tranq / flare), reload/dry-fire/shell, flesh
 * impacts, dinosaur hurt/death/limp, body fall, explosion, pickups, crafting,
 * base upgrade, save, quest, event alert, supply drop and wood destruction.
 *
 * Every builder receives the start time, a mix trim (already multiplied by
 * the caller's opts.volume) and a pitch multiplier (opts.rate, 0.5..2).
 * Nothing here loads samples or hits the network.
 */
import { clamp, mtof } from './core';
import { playNoise, playTone, type EnvSpec, type NoiseBank, type NoiseOpts, type ToneOpts, type VoiceManager } from './dsp';
import type { SfxName } from './types';

export interface SfxRuntime {
  ctx: AudioContext;
  vm: VoiceManager;
  noise: NoiseBank;
  dest: AudioNode;
}

type SfxBuilder = (rt: SfxRuntime, t: number, g: number, p: number) => void;

function tone(rt: SfxRuntime, t: number, opts: Omit<ToneOpts, 'start' | 'tag'>): void {
  playTone(rt.ctx, rt.vm, rt.dest, { ...opts, start: t, tag: 'sfx' });
}

function noise(rt: SfxRuntime, t: number, opts: Omit<NoiseOpts, 'start' | 'tag'>): void {
  playNoise(rt.ctx, rt.vm, rt.noise, rt.dest, { ...opts, start: t, tag: 'sfx' });
}

/** Inharmonic metal clank: five partials + tick + low body. */
function metalClank(
  rt: SfxRuntime,
  t: number,
  base: number,
  gain: number,
  opts: { decay?: number; pan?: number; bright?: number } = {},
): void {
  const decay = opts.decay ?? 0.42;
  const pan = opts.pan ?? 0;
  const ratios = [1, 1.71, 2.43, 3.17, 4.12];
  ratios.forEach((ratio, i) => {
    tone(rt, t + i * 0.004, {
      freq: base * ratio,
      dur: decay * (1 - i * 0.12),
      gain: gain / (1 + i * 0.7),
      type: i % 2 === 0 ? 'triangle' : 'sine',
      filters: [{ type: 'lowpass', freq: opts.bright ?? 2800, q: 0.8 }],
      env: { attack: 0.002, decay: decay * 0.6, sustain: 0, release: 0.07 },
      pan: pan + (i % 2 === 0 ? 0.14 : -0.14),
    });
  });
  noise(rt, t, {
    dur: 0.05,
    gain: gain * 0.45,
    color: 'white',
    filters: [{ type: 'bandpass', freq: base * 2.6, q: 2 }],
    env: { attack: 0.001, decay: 0.02, sustain: 0, release: 0.015 },
    pan,
  });
  noise(rt, t, {
    dur: 0.12,
    gain: gain * 0.32,
    color: 'brown',
    filters: [{ type: 'lowpass', freq: 300 }],
    env: { attack: 0.002, decay: 0.06, sustain: 0, release: 0.04 },
    pan: 0,
  });
}

/* ------------------------------------------------------------------ */
/* UI & movement                                                      */
/* ------------------------------------------------------------------ */

const buildUiClick: SfxBuilder = (rt, t, g, p) => {
  tone(rt, t, {
    freq: 880 * p,
    glideTo: 620 * p,
    glideTime: 0.045,
    dur: 0.075,
    gain: 0.27 * g,
    type: 'sine',
    filters: [{ type: 'lowpass', freq: 3200 }],
    env: { attack: 0.002, decay: 0.04, sustain: 0.14, release: 0.03 },
  });
  noise(rt, t, {
    dur: 0.035,
    gain: 0.075 * g,
    color: 'white',
    filters: [{ type: 'bandpass', freq: 2200 * p, q: 1.5 }],
    env: { attack: 0.001, decay: 0.02, sustain: 0, release: 0.012 },
  });
};

const buildUiBack: SfxBuilder = (rt, t, g, p) => {
  tone(rt, t, {
    freq: 540 * p,
    glideTo: 360 * p,
    glideTime: 0.07,
    dur: 0.11,
    gain: 0.23 * g,
    type: 'triangle',
    filters: [{ type: 'lowpass', freq: 1900 }],
    env: { attack: 0.003, decay: 0.05, sustain: 0.3, release: 0.04 },
  });
  noise(rt, t, {
    dur: 0.03,
    gain: 0.047 * g,
    color: 'white',
    filters: [{ type: 'bandpass', freq: 1400 * p, q: 1.2 }],
    env: { attack: 0.001, decay: 0.015, sustain: 0, release: 0.01 },
  });
};

const buildUiConfirm: SfxBuilder = (rt, t, g, p) => {
  // Two-note rising chime: D5 -> A5, soft sine partials.
  const notes: Array<[number, number, number, number]> = [
    [0, 587.33, 0.11, 0.21],
    [0.085, 880, 0.26, 0.2],
  ];
  for (const [off, f, dur, gain] of notes) {
    tone(rt, t + off, {
      freq: f * p,
      dur,
      gain: gain * g,
      type: 'sine',
      env: { attack: 0.003, decay: dur * 0.55, sustain: 0.1, release: dur * 0.35 },
      pan: off === 0 ? -0.1 : 0.1,
    });
    tone(rt, t + off, {
      freq: f * 2 * p,
      dur: dur * 0.7,
      gain: gain * 0.32 * g,
      type: 'sine',
      env: { attack: 0.003, decay: dur * 0.3, sustain: 0.04, release: dur * 0.25 },
      pan: off === 0 ? 0.12 : -0.12,
    });
  }
  noise(rt, t + 0.02, {
    dur: 0.08,
    gain: 0.042 * g,
    color: 'white',
    filters: [{ type: 'highpass', freq: 3000 }],
    env: { attack: 0.01, decay: 0.035, sustain: 0, release: 0.03 },
  });
};

const buildStep: SfxBuilder = (rt, t, g, p) => {
  // Muddy wet footstep; callers may fire every frame — the gate throttles.
  const v = 0.88 + Math.random() * 0.24;
  const pan = Math.random() < 0.5 ? -0.14 : 0.14;
  tone(rt, t, {
    freq: 96 * v * p,
    glideTo: 50 * v * p,
    glideTime: 0.07,
    dur: 0.14,
    gain: 0.58 * g,
    type: 'sine',
    filters: [{ type: 'lowpass', freq: 240 }],
    env: { attack: 0.004, decay: 0.07, sustain: 0.12, release: 0.06 },
    pan,
  });
  noise(rt, t, {
    dur: 0.13,
    gain: 0.46 * g,
    color: 'white',
    filters: [
      { type: 'bandpass', freq: 420 * v * p, q: 1.1 },
      { type: 'lowpass', freq: 1600 },
    ],
    env: { attack: 0.005, decay: 0.07, sustain: 0.08, release: 0.05 },
    pan,
  });
  noise(rt, t + 0.008, {
    dur: 0.045,
    gain: 0.14 * g,
    color: 'white',
    filters: [{ type: 'bandpass', freq: 1900 * v * p, q: 1.8 }],
    env: { attack: 0.002, decay: 0.02, sustain: 0, release: 0.015 },
    pan: -pan,
  });
};

const buildDodge: SfxBuilder = (rt, t, g, p) => {
  noise(rt, t, {
    dur: 0.28,
    gain: 0.35 * g,
    color: 'white',
    filters: [
      { type: 'bandpass', freq: 340 * p, q: 1.5, endFreq: 2400 * p, endTime: 0.2 },
      { type: 'lowpass', freq: 5000 },
    ],
    env: { attack: 0.06, decay: 0.1, sustain: 0.28, release: 0.09 },
    pan: { from: -0.4, to: 0.4 },
  });
  tone(rt, t, {
    freq: 420 * p,
    glideTo: 170 * p,
    glideTime: 0.2,
    dur: 0.26,
    gain: 0.1 * g,
    type: 'sine',
    filters: [{ type: 'lowpass', freq: 700 }],
    env: { attack: 0.04, decay: 0.1, sustain: 0.3, release: 0.08 },
    pan: { from: -0.3, to: 0.35 },
  });
  tone(rt, t + 0.02, {
    freq: 90 * p,
    dur: 0.13,
    gain: 0.17 * g,
    type: 'sine',
    filters: [{ type: 'lowpass', freq: 180 }],
    env: { attack: 0.01, decay: 0.05, sustain: 0, release: 0.04 },
  });
};

/* ------------------------------------------------------------------ */
/* Combat                                                             */
/* ------------------------------------------------------------------ */

const buildHit: SfxBuilder = (rt, t, g, p) => {
  tone(rt, t, {
    freq: 125 * p,
    glideTo: 46 * p,
    glideTime: 0.09,
    dur: 0.2,
    gain: 0.42 * g,
    type: 'sine',
    filters: [{ type: 'lowpass', freq: 230 }],
    env: { attack: 0.002, decay: 0.09, sustain: 0.1, release: 0.08 },
  });
  noise(rt, t, {
    dur: 0.14,
    gain: 0.24 * g,
    color: 'white',
    filters: [
      { type: 'lowpass', freq: 1200 },
      { type: 'bandpass', freq: 620, q: 0.7 },
    ],
    env: { attack: 0.002, decay: 0.05, sustain: 0.05, release: 0.05 },
  });
  noise(rt, t, {
    dur: 0.05,
    gain: 0.09 * g,
    color: 'white',
    filters: [{ type: 'bandpass', freq: 2100, q: 2 }],
    env: { attack: 0.001, decay: 0.02, sustain: 0, release: 0.015 },
    pan: 0.12,
  });
};

const buildHurt: SfxBuilder = (rt, t, g, p) => {
  tone(rt, t, {
    freq: 210 * p,
    glideTo: 148 * p,
    glideTime: 0.22,
    dur: 0.34,
    gain: 0.18 * g,
    type: 'sawtooth',
    drive: 1.6,
    filters: [{ type: 'lowpass', freq: 900, q: 0.9 }],
    env: { attack: 0.01, decay: 0.1, sustain: 0.55, release: 0.12 },
    vibrato: { rate: 7, depth: 20 },
  });
  tone(rt, t + 0.01, {
    freq: 223 * p,
    glideTo: 160 * p,
    glideTime: 0.2,
    dur: 0.3,
    gain: 0.085 * g,
    type: 'square',
    filters: [{ type: 'lowpass', freq: 700 }],
    env: { attack: 0.01, decay: 0.08, sustain: 0.45, release: 0.1 },
  });
  noise(rt, t, {
    dur: 0.2,
    gain: 0.14 * g,
    color: 'white',
    filters: [
      { type: 'bandpass', freq: 780 * p, q: 0.8 },
      { type: 'lowpass', freq: 2200 },
    ],
    env: { attack: 0.004, decay: 0.08, sustain: 0.3, release: 0.07 },
  });
  tone(rt, t, {
    freq: 95 * p,
    glideTo: 48 * p,
    glideTime: 0.12,
    dur: 0.22,
    gain: 0.3 * g,
    type: 'sine',
    filters: [{ type: 'lowpass', freq: 180 }],
    env: { attack: 0.004, decay: 0.1, sustain: 0.2, release: 0.08 },
  });
};

const buildRoarTrex: SfxBuilder = (rt, t, g, p) => {
  // Deep, imposing: sub + driven saw growl through low formants + fluttering
  // brown-noise breath. Everything is band/low-passed to stay weighty, not shrill.
  tone(rt, t, {
    freq: 48 * p,
    glideTo: 33 * p,
    glideTime: 1.3,
    dur: 1.85,
    gain: 0.45 * g,
    type: 'sine',
    filters: [{ type: 'lowpass', freq: 150 }],
    env: { attack: 0.16, decay: 0.45, sustain: 0.62, release: 0.65 },
  });
  tone(rt, t, {
    freq: 64 * p,
    glideTo: 40 * p,
    glideTime: 1.4,
    dur: 1.85,
    gain: 0.4 * g,
    type: 'sawtooth',
    drive: 2.6,
    filters: [
      { type: 'bandpass', freq: 230 * p, q: 0.9 },
      { type: 'lowpass', freq: 760 * p, q: 0.8 },
    ],
    env: { attack: 0.16, decay: 0.4, sustain: 0.68, release: 0.6 },
    vibrato: { rate: 5.2, depth: 45, delay: 0.1 },
    pan: -0.08,
  });
  tone(rt, t + 0.05, {
    freq: 96 * p,
    glideTo: 58 * p,
    glideTime: 1.25,
    dur: 1.65,
    gain: 0.18 * g,
    type: 'sawtooth',
    drive: 2.0,
    filters: [
      { type: 'bandpass', freq: 430 * p, q: 1.3 },
      { type: 'lowpass', freq: 1200 * p },
    ],
    env: { attack: 0.2, decay: 0.35, sustain: 0.6, release: 0.55 },
    vibrato: { rate: 6.4, depth: 55, delay: 0.12 },
    pan: 0.12,
  });
  noise(rt, t, {
    dur: 1.9,
    gain: 0.27 * g,
    color: 'brown',
    filters: [
      { type: 'bandpass', freq: 300 * p, q: 0.7 },
      { type: 'lowpass', freq: 900 },
    ],
    env: { attack: 0.2, decay: 0.5, sustain: 0.65, release: 0.65 },
    lfo: { rate: 9.5, depth: 0.35 },
  });
  noise(rt, t + 0.15, {
    dur: 1.4,
    gain: 0.07 * g,
    color: 'white',
    filters: [{ type: 'bandpass', freq: 880 * p, q: 2.2 }],
    env: { attack: 0.3, decay: 0.4, sustain: 0.4, release: 0.5 },
    lfo: { rate: 7, depth: 0.5 },
    pan: 0.15,
  });
  tone(rt, t + 0.7, {
    freq: 66 * p,
    glideTo: 34 * p,
    glideTime: 1.1,
    dur: 1.25,
    gain: 0.22 * g,
    type: 'sawtooth',
    drive: 2.4,
    filters: [
      { type: 'bandpass', freq: 200 * p, q: 0.8 },
      { type: 'lowpass', freq: 620 },
    ],
    env: { attack: 0.18, decay: 0.3, sustain: 0.65, release: 0.6 },
    vibrato: { rate: 4.4, depth: 40, delay: 0.05 },
  });
};

const buildRoarRaptor: SfxBuilder = (rt, t, g, p) => {
  // Short, sharp two-part screech-bark.
  tone(rt, t, {
    freq: 700 * p,
    glideTo: 470 * p,
    glideTime: 0.1,
    dur: 0.15,
    gain: 0.28 * g,
    type: 'sawtooth',
    drive: 2.0,
    filters: [
      { type: 'bandpass', freq: 1150 * p, q: 1.4 },
      { type: 'lowpass', freq: 2600 },
    ],
    env: { attack: 0.006, decay: 0.07, sustain: 0.3, release: 0.04 },
    vibrato: { rate: 28, depth: 90 },
    pan: -0.05,
  });
  noise(rt, t, {
    dur: 0.13,
    gain: 0.12 * g,
    color: 'white',
    filters: [
      { type: 'bandpass', freq: 1700 * p, q: 1.2 },
      { type: 'lowpass', freq: 3600 },
    ],
    env: { attack: 0.004, decay: 0.05, sustain: 0.2, release: 0.04 },
    pan: 0.1,
  });
  tone(rt, t + 0.16, {
    freq: 880 * p,
    glideTo: 390 * p,
    glideTime: 0.24,
    dur: 0.3,
    gain: 0.25 * g,
    type: 'sawtooth',
    drive: 2.2,
    filters: [
      { type: 'bandpass', freq: 1350 * p, q: 1.5 },
      { type: 'lowpass', freq: 2800 },
    ],
    env: { attack: 0.008, decay: 0.12, sustain: 0.35, release: 0.08 },
    vibrato: { rate: 22, depth: 110 },
    pan: 0.08,
  });
  noise(rt, t + 0.16, {
    dur: 0.26,
    gain: 0.09 * g,
    color: 'white',
    filters: [
      { type: 'bandpass', freq: 1900 * p, q: 1.3 },
      { type: 'lowpass', freq: 3800 },
    ],
    env: { attack: 0.008, decay: 0.1, sustain: 0.25, release: 0.08 },
    lfo: { rate: 26, depth: 0.4 },
  });
  tone(rt, t + 0.36, {
    freq: 1040 * p,
    glideTo: 660 * p,
    glideTime: 0.09,
    dur: 0.12,
    gain: 0.13 * g,
    type: 'triangle',
    filters: [{ type: 'bandpass', freq: 1500 * p, q: 2 }],
    env: { attack: 0.004, decay: 0.04, sustain: 0.2, release: 0.04 },
    pan: -0.12,
  });
};

const buildBarkDilo: SfxBuilder = (rt, t, g, p) => {
  // Nasal double yip, rising then falling, with a frill-flutter vibrato.
  const barks: Array<[number, number, number]> = [
    [0, 760, 1],
    [0.2, 690, 0.72],
  ];
  for (const [off, base, gm] of barks) {
    tone(rt, t + off, {
      freq: base * p,
      glideTo: 1180 * p,
      glideTime: 0.07,
      dur: 0.2,
      gain: 0.56 * gm * g,
      type: 'sawtooth',
      drive: 1.6,
      filters: [
        { type: 'bandpass', freq: 1450 * p, q: 2.2 },
        { type: 'lowpass', freq: 3200 },
      ],
      env: { attack: 0.01, decay: 0.07, sustain: 0.5, release: 0.06 },
      vibrato: { rate: 24, depth: 60 },
      pan: off === 0 ? -0.1 : 0.12,
    });
    tone(rt, t + off + 0.09, {
      freq: 1180 * p,
      glideTo: 640 * p,
      glideTime: 0.11,
      dur: 0.16,
      gain: 0.41 * gm * g,
      type: 'triangle',
      filters: [
        { type: 'bandpass', freq: 1250 * p, q: 2.4 },
        { type: 'lowpass', freq: 3000 },
      ],
      env: { attack: 0.008, decay: 0.05, sustain: 0.35, release: 0.05 },
      vibrato: { rate: 26, depth: 50 },
    });
    noise(rt, t + off, {
      dur: 0.2,
      gain: 0.14 * gm * g,
      color: 'white',
      filters: [
        { type: 'bandpass', freq: 1000 * p, q: 1.4 },
        { type: 'lowpass', freq: 2600 },
      ],
      env: { attack: 0.012, decay: 0.07, sustain: 0.3, release: 0.06 },
    });
  }
};

const buildSpit: SfxBuilder = (rt, t, g, p) => {
  noise(rt, t, {
    dur: 0.16,
    gain: 0.39 * g,
    color: 'white',
    filters: [
      { type: 'bandpass', freq: 1500 * p, q: 0.9, endFreq: 520 * p, endTime: 0.12 },
      { type: 'lowpass', freq: 2800 },
    ],
    env: { attack: 0.004, decay: 0.06, sustain: 0.15, release: 0.06 },
    pan: -0.15,
  });
  tone(rt, t, {
    freq: 560 * p,
    glideTo: 160 * p,
    glideTime: 0.13,
    dur: 0.17,
    gain: 0.28 * g,
    type: 'sine',
    filters: [{ type: 'lowpass', freq: 700 }],
    env: { attack: 0.004, decay: 0.07, sustain: 0.25, release: 0.06 },
    pan: -0.1,
  });
  noise(rt, t + 0.06, {
    dur: 0.1,
    gain: 0.18 * g,
    color: 'white',
    filters: [{ type: 'bandpass', freq: 700 * p, q: 2.4 }],
    env: { attack: 0.01, decay: 0.04, sustain: 0.2, release: 0.04 },
    pan: 0.2,
  });
};

const buildStampede: SfxBuilder = (rt, t, g, p) => {
  // Gallimimus herd: rolling rumble, accelerating muddy footfalls, startled chirps.
  noise(rt, t, {
    dur: 1.55,
    gain: 0.38 * g,
    color: 'brown',
    filters: [{ type: 'lowpass', freq: 170, q: 0.7 }],
    env: { attack: 0.22, decay: 0.4, sustain: 0.8, release: 0.45 },
    lfo: { rate: 7.5, depth: 0.3 },
  });
  noise(rt, t + 0.1, {
    dur: 1.35,
    gain: 0.13 * g,
    color: 'pink',
    filters: [{ type: 'bandpass', freq: 520, q: 0.7 }],
    env: { attack: 0.25, decay: 0.3, sustain: 0.6, release: 0.4 },
  });
  const steps = [0.05, 0.15, 0.24, 0.33, 0.42, 0.5, 0.58, 0.67, 0.76, 0.86, 0.97, 1.09, 1.2];
  steps.forEach((off, i) => {
    const v = 0.86 + (((i * 37) % 100) / 100) * 0.3;
    const pan = i % 2 === 0 ? -0.45 + (i % 3) * 0.15 : 0.45 - (i % 3) * 0.15;
    const amp = Math.min(1, 0.55 + i * 0.045);
    tone(rt, t + off, {
      freq: 104 * v * p,
      glideTo: 48 * v * p,
      glideTime: 0.07,
      dur: 0.16,
      gain: 0.28 * amp * g,
      type: 'sine',
      filters: [{ type: 'lowpass', freq: 240 }],
      env: { attack: 0.004, decay: 0.08, sustain: 0.1, release: 0.06 },
      pan,
    });
    noise(rt, t + off, {
      dur: 0.11,
      gain: 0.125 * amp * g,
      color: 'brown',
      filters: [
        { type: 'lowpass', freq: 620 },
        { type: 'bandpass', freq: 320, q: 0.8 },
      ],
      env: { attack: 0.004, decay: 0.05, sustain: 0.1, release: 0.04 },
      pan,
    });
  });
  const chirps: Array<[number, number, number]> = [
    [0.3, 980, 0.3],
    [0.62, 1180, -0.35],
    [0.92, 1060, 0.25],
  ];
  for (const [off, base, pan] of chirps) {
    tone(rt, t + off, {
      freq: base * p,
      glideTo: base * 1.32 * p,
      glideTime: 0.05,
      dur: 0.12,
      gain: 0.085 * g,
      type: 'triangle',
      filters: [
        { type: 'bandpass', freq: 1500 * p, q: 3 },
        { type: 'lowpass', freq: 3600 },
      ],
      env: { attack: 0.006, decay: 0.04, sustain: 0.25, release: 0.03 },
      vibrato: { rate: 34, depth: 90 },
      pan,
    });
  }
};

/* ------------------------------------------------------------------ */
/* Character skills                                                   */
/* ------------------------------------------------------------------ */

const buildSkillGrant: SfxBuilder = (rt, t, g, p) => {
  // Predator instinct: sonar pings + heartbeat pulse + sweeping scan noise.
  const pings: Array<[number, number, number]> = [
    [0, 880, 0.13],
    [0.17, 1100, 0.115],
    [0.35, 1320, 0.1],
  ];
  pings.forEach(([off, f, gain], i) => {
    tone(rt, t + off, {
      freq: f * p,
      dur: 0.38,
      gain: gain * g,
      type: 'sine',
      env: { attack: 0.005, decay: 0.16, sustain: 0.1, release: 0.14 },
      pan: -0.25 + i * 0.25,
    });
    tone(rt, t + off + 0.075, {
      freq: f * 1.5 * p,
      dur: 0.26,
      gain: gain * 0.35 * g,
      type: 'sine',
      env: { attack: 0.006, decay: 0.1, sustain: 0.05, release: 0.1 },
      pan: 0.25 - i * 0.25,
    });
  });
  tone(rt, t + 0.04, {
    freq: 62 * p,
    glideTo: 38 * p,
    glideTime: 0.1,
    dur: 0.24,
    gain: 0.26 * g,
    type: 'sine',
    filters: [{ type: 'lowpass', freq: 170 }],
    env: { attack: 0.008, decay: 0.08, sustain: 0.25, release: 0.1 },
  });
  tone(rt, t + 0.28, {
    freq: 58 * p,
    glideTo: 36 * p,
    glideTime: 0.1,
    dur: 0.22,
    gain: 0.18 * g,
    type: 'sine',
    filters: [{ type: 'lowpass', freq: 160 }],
    env: { attack: 0.008, decay: 0.07, sustain: 0.2, release: 0.09 },
  });
  noise(rt, t, {
    dur: 0.75,
    gain: 0.075 * g,
    color: 'pink',
    filters: [
      { type: 'bandpass', freq: 450 * p, q: 1.4, endFreq: 2600 * p, endTime: 0.65 },
      { type: 'lowpass', freq: 5000 },
    ],
    env: { attack: 0.4, decay: 0.1, sustain: 0.4, release: 0.22 },
    lfo: { rate: 6, depth: 0.35 },
    pan: { from: -0.35, to: 0.35 },
  });
};

const buildSkillSattler: SfxBuilder = (rt, t, g, p) => {
  // Medical charge: warm rising pad + three-note healing chime + soft pulse.
  tone(rt, t, {
    freq: 220 * p,
    glideTo: 330 * p,
    glideTime: 0.65,
    dur: 1.0,
    gain: 0.11 * g,
    type: 'triangle',
    filters: [{ type: 'lowpass', freq: 950 }],
    env: { attack: 0.18, decay: 0.2, sustain: 0.72, release: 0.28 },
    vibrato: { rate: 5, depth: 10 },
    pan: -0.1,
  });
  tone(rt, t + 0.05, {
    freq: 330 * p,
    glideTo: 495 * p,
    glideTime: 0.65,
    dur: 0.95,
    gain: 0.07 * g,
    type: 'sine',
    filters: [{ type: 'lowpass', freq: 1200 }],
    env: { attack: 0.2, decay: 0.2, sustain: 0.7, release: 0.28 },
    pan: 0.15,
  });
  const chimes: Array<[number, number, number]> = [
    [0.12, 587.33, 0.12],
    [0.3, 880, 0.11],
    [0.48, 1175, 0.1],
  ];
  chimes.forEach(([off, f, gain], i) => {
    tone(rt, t + off, {
      freq: f * p,
      dur: 0.55,
      gain: gain * g,
      type: 'sine',
      env: { attack: 0.008, decay: 0.22, sustain: 0.08, release: 0.22 },
      pan: (i - 1) * 0.28,
    });
    tone(rt, t + off, {
      freq: f * 2 * p,
      dur: 0.35,
      gain: gain * 0.3 * g,
      type: 'sine',
      env: { attack: 0.006, decay: 0.14, sustain: 0.04, release: 0.15 },
    });
  });
  noise(rt, t, {
    dur: 0.95,
    gain: 0.03 * g,
    color: 'pink',
    filters: [
      { type: 'highpass', freq: 2600 },
      { type: 'lowpass', freq: 6800 },
    ],
    env: { attack: 0.35, decay: 0.15, sustain: 0.5, release: 0.4 },
  });
  tone(rt, t + 0.2, {
    freq: 70 * p,
    glideTo: 44 * p,
    glideTime: 0.09,
    dur: 0.22,
    gain: 0.16 * g,
    type: 'sine',
    filters: [{ type: 'lowpass', freq: 180 }],
    env: { attack: 0.01, decay: 0.07, sustain: 0.25, release: 0.08 },
  });
};

const buildSkillMalcolm: SfxBuilder = (rt, t, g, p) => {
  // Chaos lure: rising electronic blips, wobbling lure siren, data chatter.
  const blips: Array<[number, number, number]> = [
    [0, 520, 0.155],
    [0.11, 660, 0.155],
    [0.22, 880, 0.155],
  ];
  blips.forEach(([off, f, gain], i) => {
    tone(rt, t + off, {
      freq: f * p,
      dur: 0.1,
      gain: gain * g,
      type: 'square',
      filters: [
        { type: 'lowpass', freq: 1900 },
        { type: 'highpass', freq: 280 },
      ],
      env: { attack: 0.004, decay: 0.03, sustain: 0.55, release: 0.03 },
      pan: -0.2 + i * 0.2,
    });
    tone(rt, t + off, {
      freq: f * 2 * p,
      dur: 0.08,
      gain: gain * 0.28 * g,
      type: 'sine',
      env: { attack: 0.003, decay: 0.025, sustain: 0.3, release: 0.03 },
    });
  });
  tone(rt, t + 0.36, {
    freq: 560 * p,
    glideTo: 840 * p,
    glideTime: 0.2,
    dur: 0.52,
    gain: 0.19 * g,
    type: 'sawtooth',
    drive: 1.4,
    filters: [
      { type: 'bandpass', freq: 1100 * p, q: 1.2 },
      { type: 'lowpass', freq: 2400 },
    ],
    env: { attack: 0.03, decay: 0.1, sustain: 0.7, release: 0.12 },
    vibrato: { rate: 12, depth: 60 },
    pan: 0.1,
  });
  tone(rt, t + 0.38, {
    freq: 280 * p,
    glideTo: 420 * p,
    glideTime: 0.2,
    dur: 0.48,
    gain: 0.1 * g,
    type: 'triangle',
    filters: [{ type: 'lowpass', freq: 1200 }],
    env: { attack: 0.03, decay: 0.1, sustain: 0.7, release: 0.12 },
    pan: -0.15,
  });
  noise(rt, t + 0.08, {
    dur: 0.72,
    gain: 0.05 * g,
    color: 'white',
    filters: [{ type: 'bandpass', freq: 1900 * p, q: 3 }],
    env: { attack: 0.06, decay: 0.3, sustain: 0.35, release: 0.2 },
    lfo: { rate: 17, depth: 0.7 },
    pan: 0.25,
  });
};

const buildSkillMuldoon: SfxBuilder = (rt, t, g, p) => {
  // Trap deployment: ratchet wind-up, servo rise, jaws snapping shut.
  for (let i = 0; i < 4; i++) {
    const tt = t + i * 0.06;
    noise(rt, tt, {
      dur: 0.03,
      gain: 0.085 * g,
      color: 'white',
      filters: [{ type: 'bandpass', freq: (2300 + i * 120) * p, q: 3 }],
      env: { attack: 0.001, decay: 0.012, sustain: 0, release: 0.01 },
      pan: -0.15 + i * 0.08,
    });
    tone(rt, tt, {
      freq: (320 + i * 40) * p,
      dur: 0.035,
      gain: 0.06 * g,
      type: 'square',
      filters: [{ type: 'lowpass', freq: 1500 }],
      env: { attack: 0.001, decay: 0.015, sustain: 0, release: 0.01 },
    });
  }
  tone(rt, t + 0.05, {
    freq: 150 * p,
    glideTo: 310 * p,
    glideTime: 0.34,
    dur: 0.4,
    gain: 0.055 * g,
    type: 'triangle',
    filters: [{ type: 'lowpass', freq: 900 }],
    env: { attack: 0.08, decay: 0.1, sustain: 0.6, release: 0.05 },
  });
  metalClank(rt, t + 0.4, 210 * p, 0.17 * g, { decay: 0.34, pan: 0, bright: 2400 });
  tone(rt, t + 0.4, {
    freq: 96 * p,
    glideTo: 50 * p,
    glideTime: 0.1,
    dur: 0.28,
    gain: 0.28 * g,
    type: 'sine',
    filters: [{ type: 'lowpass', freq: 180 }],
    env: { attack: 0.003, decay: 0.12, sustain: 0.15, release: 0.1 },
  });
  noise(rt, t + 0.4, {
    dur: 0.12,
    gain: 0.1 * g,
    color: 'brown',
    filters: [{ type: 'lowpass', freq: 380 }],
    env: { attack: 0.003, decay: 0.06, sustain: 0.1, release: 0.04 },
  });
};

const buildTrap: SfxBuilder = (rt, t, g, p) => {
  // Heavy trap snap + chain rattle + metallic twang.
  metalClank(rt, t, 150 * p, 0.24 * g, { decay: 0.5, pan: 0, bright: 2500 });
  tone(rt, t, {
    freq: 88 * p,
    glideTo: 42 * p,
    glideTime: 0.12,
    dur: 0.36,
    gain: 0.36 * g,
    type: 'sine',
    filters: [{ type: 'lowpass', freq: 170 }],
    env: { attack: 0.003, decay: 0.14, sustain: 0.15, release: 0.14 },
  });
  noise(rt, t, {
    dur: 0.18,
    gain: 0.14 * g,
    color: 'brown',
    filters: [{ type: 'lowpass', freq: 420 }],
    env: { attack: 0.003, decay: 0.08, sustain: 0.12, release: 0.06 },
  });
  for (let i = 0; i < 6; i++) {
    const tt = t + 0.07 + i * 0.065 + (i % 2) * 0.012;
    noise(rt, tt, {
      dur: 0.055,
      gain: (0.07 - i * 0.008) * g,
      color: 'white',
      filters: [
        { type: 'bandpass', freq: (2100 + i * 170) * p, q: 2.6 },
        { type: 'lowpass', freq: 5200 },
      ],
      env: { attack: 0.002, decay: 0.022, sustain: 0, release: 0.018 },
      pan: i % 2 === 0 ? 0.28 : -0.28,
    });
    tone(rt, tt, {
      freq: (880 + i * 90) * p,
      dur: 0.05,
      gain: 0.035 * g,
      type: 'triangle',
      filters: [{ type: 'bandpass', freq: (1500 + i * 100) * p, q: 3 }],
      env: { attack: 0.002, decay: 0.02, sustain: 0, release: 0.015 },
      pan: i % 2 === 0 ? -0.2 : 0.2,
    });
  }
  tone(rt, t + 0.03, {
    freq: 190 * p,
    glideTo: 108 * p,
    glideTime: 0.28,
    dur: 0.42,
    gain: 0.11 * g,
    type: 'sawtooth',
    drive: 1.8,
    filters: [
      { type: 'bandpass', freq: 620 * p, q: 1.2 },
      { type: 'lowpass', freq: 1800 },
    ],
    env: { attack: 0.006, decay: 0.14, sustain: 0.35, release: 0.14 },
    vibrato: { rate: 13, depth: 35 },
  });
};

const buildFlare: SfxBuilder = (rt, t, g, p) => {
  noise(rt, t, {
    dur: 0.4,
    gain: 0.2 * g,
    color: 'white',
    filters: [
      { type: 'bandpass', freq: 750 * p, q: 1.2, endFreq: 3200 * p, endTime: 0.3 },
      { type: 'lowpass', freq: 5600 },
    ],
    env: { attack: 0.02, decay: 0.14, sustain: 0.35, release: 0.12 },
    pan: 0.1,
  });
  tone(rt, t + 0.02, {
    freq: 1100 * p,
    glideTo: 2300 * p,
    glideTime: 0.28,
    dur: 0.42,
    gain: 0.065 * g,
    type: 'sine',
    filters: [{ type: 'lowpass', freq: 4200 }],
    env: { attack: 0.04, decay: 0.14, sustain: 0.3, release: 0.12 },
    pan: -0.12,
  });
  noise(rt, t + 0.08, {
    dur: 1.0,
    gain: 0.105 * g,
    color: 'white',
    filters: [
      { type: 'highpass', freq: 2600 },
      { type: 'lowpass', freq: 5600 },
    ],
    env: { attack: 0.1, decay: 0.35, sustain: 0.35, release: 0.5 },
    lfo: { rate: 27, depth: 0.55 },
    pan: 0.15,
  });
  tone(rt, t, {
    freq: 120 * p,
    glideTo: 60 * p,
    glideTime: 0.2,
    dur: 0.3,
    gain: 0.2 * g,
    type: 'sine',
    filters: [{ type: 'lowpass', freq: 200 }],
    env: { attack: 0.008, decay: 0.1, sustain: 0.15, release: 0.1 },
  });
};

const buildTranq: SfxBuilder = (rt, t, g, p) => {
  noise(rt, t, {
    dur: 0.14,
    gain: 0.32 * g,
    color: 'white',
    filters: [
      { type: 'bandpass', freq: 1500 * p, q: 0.9, endFreq: 560 * p, endTime: 0.1 },
      { type: 'lowpass', freq: 3800 },
    ],
    env: { attack: 0.002, decay: 0.05, sustain: 0.12, release: 0.05 },
    pan: 0.08,
  });
  tone(rt, t, {
    freq: 1600 * p,
    glideTo: 520 * p,
    glideTime: 0.12,
    dur: 0.16,
    gain: 0.18 * g,
    type: 'sine',
    filters: [{ type: 'lowpass', freq: 3000 }],
    env: { attack: 0.002, decay: 0.06, sustain: 0.15, release: 0.05 },
    pan: -0.1,
  });
  noise(rt, t + 0.05, {
    dur: 0.11,
    gain: 0.11 * g,
    color: 'white',
    filters: [{ type: 'bandpass', freq: 900 * p, q: 1.4 }],
    env: { attack: 0.004, decay: 0.04, sustain: 0.1, release: 0.04 },
    pan: 0.2,
  });
};

const buildHammer: SfxBuilder = (rt, t, g, p) => {
  noise(rt, t, {
    dur: 0.16,
    gain: 0.1 * g,
    color: 'white',
    filters: [
      { type: 'bandpass', freq: 420 * p, q: 1.5, endFreq: 1500 * p, endTime: 0.13 },
      { type: 'lowpass', freq: 4000 },
    ],
    env: { attack: 0.05, decay: 0.05, sustain: 0.25, release: 0.05 },
    pan: { from: -0.3, to: 0.2 },
  });
  const th = t + 0.12;
  tone(rt, th, {
    freq: 124 * p,
    glideTo: 48 * p,
    glideTime: 0.1,
    dur: 0.3,
    gain: 0.34 * g,
    type: 'sine',
    filters: [{ type: 'lowpass', freq: 230 }],
    env: { attack: 0.003, decay: 0.12, sustain: 0.15, release: 0.12 },
  });
  metalClank(rt, th, 190 * p, 0.15 * g, { decay: 0.32, pan: 0.05, bright: 2600 });
  noise(rt, th, {
    dur: 0.14,
    gain: 0.16 * g,
    color: 'white',
    filters: [
      { type: 'lowpass', freq: 1100 },
      { type: 'bandpass', freq: 620, q: 0.7 },
    ],
    env: { attack: 0.002, decay: 0.06, sustain: 0.05, release: 0.05 },
  });
};

const buildZap: SfxBuilder = (rt, t, g, p) => {
  tone(rt, t, {
    freq: 88 * p,
    glideTo: 72 * p,
    glideTime: 0.28,
    dur: 0.32,
    gain: 0.36 * g,
    type: 'sawtooth',
    drive: 2.4,
    filters: [
      { type: 'bandpass', freq: 780 * p, q: 1.1 },
      { type: 'lowpass', freq: 1900 },
    ],
    env: { attack: 0.008, decay: 0.06, sustain: 0.7, release: 0.07 },
    vibrato: { rate: 42, depth: 220 },
    pan: 0.04,
  });
  tone(rt, t + 0.01, {
    freq: 132 * p,
    glideTo: 108 * p,
    glideTime: 0.26,
    dur: 0.3,
    gain: 0.15 * g,
    type: 'square',
    filters: [{ type: 'lowpass', freq: 1400 }],
    env: { attack: 0.008, decay: 0.06, sustain: 0.65, release: 0.07 },
    vibrato: { rate: 37, depth: 160 },
  });
  noise(rt, t, {
    dur: 0.32,
    gain: 0.2 * g,
    color: 'white',
    filters: [
      { type: 'bandpass', freq: 1900 * p, q: 1.4 },
      { type: 'lowpass', freq: 4200 },
    ],
    env: { attack: 0.006, decay: 0.08, sustain: 0.6, release: 0.08 },
    lfo: { rate: 44, depth: 0.78 },
    pan: -0.1,
  });
  noise(rt, t + 0.02, {
    dur: 0.1,
    gain: 0.13 * g,
    color: 'white',
    filters: [{ type: 'bandpass', freq: 3400 * p, q: 2.2 }],
    env: { attack: 0.002, decay: 0.03, sustain: 0.1, release: 0.03 },
    pan: 0.25,
  });
};

/* ------------------------------------------------------------------ */
/* Pickups, archive, radio, alarm, weather, boat, endings             */
/* ------------------------------------------------------------------ */

const buildPickup: SfxBuilder = (rt, t, g, p) => {
  const notes: Array<[number, number, number, number]> = [
    [0, 587.33, 0.22, 0.12],
    [0.07, 880, 0.24, 0.24],
  ];
  notes.forEach(([off, f, gain, dur], i) => {
    tone(rt, t + off, {
      freq: f * p,
      dur,
      gain: gain * g,
      type: 'triangle',
      env: { attack: 0.004, decay: dur * 0.6, sustain: 0.08, release: 0.08 },
      pan: i === 0 ? -0.12 : 0.12,
    });
    tone(rt, t + off, {
      freq: f * 2 * p,
      dur: dur * 0.7,
      gain: gain * 0.4 * g,
      type: 'sine',
      env: { attack: 0.003, decay: dur * 0.35, sustain: 0.04, release: 0.06 },
    });
  });
  noise(rt, t, {
    dur: 0.07,
    gain: 0.05 * g,
    color: 'white',
    filters: [{ type: 'highpass', freq: 3200 }],
    env: { attack: 0.002, decay: 0.03, sustain: 0, release: 0.02 },
  });
};

const buildArchive: SfxBuilder = (rt, t, g, p) => {
  noise(rt, t, {
    dur: 0.26,
    gain: 0.095 * g,
    color: 'white',
    filters: [
      { type: 'bandpass', freq: 2400 * p, q: 0.7 },
      { type: 'highpass', freq: 1100 },
    ],
    env: { attack: 0.04, decay: 0.12, sustain: 0.2, release: 0.08 },
    pan: 0.15,
  });
  const chime: Array<[number, number, number]> = [
    [0.07, 587.33, 0.15],
    [0.17, 698.46, 0.135],
    [0.28, 880, 0.13],
    [0.42, 1174.66, 0.12],
  ];
  chime.forEach(([off, f, gain], i) => {
    tone(rt, t + off, {
      freq: f * p,
      dur: 0.65,
      gain: gain * g,
      type: 'sine',
      env: { attack: 0.006, decay: 0.28, sustain: 0.06, release: 0.28 },
      pan: i % 2 === 0 ? -0.22 : 0.22,
    });
    tone(rt, t + off, {
      freq: f * 2 * p,
      dur: 0.35,
      gain: gain * 0.32 * g,
      type: 'sine',
      env: { attack: 0.004, decay: 0.13, sustain: 0.03, release: 0.14 },
    });
  });
  tone(rt, t + 0.05, {
    freq: 293.66 * p,
    dur: 1.05,
    gain: 0.07 * g,
    type: 'triangle',
    filters: [{ type: 'lowpass', freq: 1000 }],
    env: { attack: 0.22, decay: 0.25, sustain: 0.65, release: 0.4 },
    pan: -0.1,
  });
  tone(rt, t + 0.05, {
    freq: 440 * p,
    dur: 1.0,
    gain: 0.05 * g,
    type: 'triangle',
    filters: [{ type: 'lowpass', freq: 1100 }],
    env: { attack: 0.25, decay: 0.25, sustain: 0.65, release: 0.4 },
    pan: 0.1,
  });
};

const buildCheckpoint: SfxBuilder = (rt, t, g, p) => {
  const pads: Array<[number, number, number]> = [
    [0, 146.83, 0.078],
    [0, 220, 0.065],
    [0.04, 293.66, 0.058],
  ];
  for (const [off, f, gain] of pads) {
    tone(rt, t + off, {
      freq: f * p,
      dur: 1.25,
      gain: gain * g,
      type: 'triangle',
      filters: [{ type: 'lowpass', freq: 1100 }],
      env: { attack: 0.28, decay: 0.3, sustain: 0.68, release: 0.42 },
    });
    tone(rt, t + off, {
      freq: f * 2 * p,
      dur: 1.05,
      gain: gain * 0.35 * g,
      type: 'sawtooth',
      filters: [{ type: 'lowpass', freq: 1200 }],
      env: { attack: 0.3, decay: 0.3, sustain: 0.6, release: 0.4 },
    });
  }
  const bells: Array<[number, number, number]> = [
    [0.15, 440, 0.145],
    [0.38, 587.33, 0.155],
  ];
  bells.forEach(([off, f, gain], i) => {
    tone(rt, t + off, {
      freq: f * p,
      dur: 0.8,
      gain: gain * g,
      type: 'sine',
      env: { attack: 0.008, decay: 0.32, sustain: 0.06, release: 0.32 },
      pan: i === 0 ? 0.22 : -0.18,
    });
    tone(rt, t + off, {
      freq: f * 2 * p,
      dur: 0.45,
      gain: gain * 0.36 * g,
      type: 'sine',
      env: { attack: 0.005, decay: 0.16, sustain: 0.03, release: 0.16 },
    });
  });
  noise(rt, t, {
    dur: 1.0,
    gain: 0.038 * g,
    color: 'pink',
    filters: [
      { type: 'highpass', freq: 2400 },
      { type: 'lowpass', freq: 6200 },
    ],
    env: { attack: 0.35, decay: 0.2, sustain: 0.4, release: 0.45 },
  });
  tone(rt, t, {
    freq: 72 * p,
    glideTo: 46 * p,
    glideTime: 0.12,
    dur: 0.3,
    gain: 0.2 * g,
    type: 'sine',
    filters: [{ type: 'lowpass', freq: 180 }],
    env: { attack: 0.008, decay: 0.1, sustain: 0.18, release: 0.1 },
  });
};

const buildRadio: SfxBuilder = (rt, t, g, p) => {
  noise(rt, t, {
    dur: 0.1,
    gain: 0.58 * g,
    color: 'white',
    filters: [
      { type: 'bandpass', freq: 1500 * p, q: 1.2 },
      { type: 'lowpass', freq: 3200 },
    ],
    env: { attack: 0.004, decay: 0.04, sustain: 0.3, release: 0.03 },
    lfo: { rate: 38, depth: 0.5 },
  });
  const beeps: Array<[number, number, number]> = [
    [0.04, 1040, 0.07],
    [0.14, 1320, 0.08],
  ];
  for (const [off, f, dur] of beeps) {
    tone(rt, t + off, {
      freq: f * p,
      dur,
      gain: 0.34 * g,
      type: 'square',
      filters: [
        { type: 'lowpass', freq: 2600 },
        { type: 'highpass', freq: 500 },
      ],
      env: { attack: 0.004, decay: 0.015, sustain: 0.75, release: 0.02 },
      pan: 0.05,
    });
  }
  noise(rt, t + 0.23, {
    dur: 0.12,
    gain: 0.26 * g,
    color: 'white',
    filters: [
      { type: 'bandpass', freq: 1200 * p, q: 1.1 },
      { type: 'lowpass', freq: 3000 },
    ],
    env: { attack: 0.004, decay: 0.05, sustain: 0.2, release: 0.04 },
    lfo: { rate: 32, depth: 0.5 },
  });
};

const buildAlarm: SfxBuilder = (rt, t, g, p) => {
  // Two-tone klaxon alternating Bb4 / F4 (fits the D-minor world).
  const blocks: Array<[number, number, number, number]> = [
    [0, 466.16, 0.3, 0.205],
    [0.3, 349.23, 0.3, 0.19],
    [0.6, 466.16, 0.3, 0.205],
    [0.9, 349.23, 0.32, 0.19],
  ];
  for (const [off, f, dur, gain] of blocks) {
    tone(rt, t + off, {
      freq: f * p,
      dur,
      gain: gain * g,
      type: 'sawtooth',
      drive: 1.5,
      filters: [
        { type: 'bandpass', freq: 780 * p, q: 1.0 },
        { type: 'lowpass', freq: 1700 },
      ],
      env: { attack: 0.03, decay: 0.05, sustain: 0.82, release: 0.06 },
      vibrato: { rate: 6, depth: 12 },
      pan: -0.1,
    });
    tone(rt, t + off, {
      freq: f * 0.5 * p,
      dur,
      gain: gain * 0.55 * g,
      type: 'square',
      filters: [{ type: 'lowpass', freq: 800 }],
      env: { attack: 0.035, decay: 0.05, sustain: 0.8, release: 0.06 },
      pan: 0.1,
    });
  }
  tone(rt, t, {
    freq: 80 * p,
    dur: 1.2,
    gain: 0.15 * g,
    type: 'sine',
    filters: [{ type: 'lowpass', freq: 160 }],
    env: { attack: 0.08, decay: 0.4, sustain: 0.35, release: 0.3 },
    lfo: { rate: 3.2, depth: 0.45 },
  });
};

const buildThunder: SfxBuilder = (rt, t, g, p) => {
  noise(rt, t, {
    dur: 0.36,
    gain: 0.22 * g,
    color: 'white',
    filters: [
      { type: 'bandpass', freq: 1700 * p, q: 0.6, endFreq: 420 * p, endTime: 0.3 },
      { type: 'lowpass', freq: 3600 },
    ],
    env: { attack: 0.004, decay: 0.12, sustain: 0.25, release: 0.16 },
    pan: -0.1,
  });
  noise(rt, t + 0.02, {
    dur: 2.9,
    gain: 0.56 * g,
    color: 'brown',
    filters: [{ type: 'lowpass', freq: 135, q: 0.7 }],
    env: { attack: 0.08, decay: 0.6, sustain: 0.82, release: 1.1 },
    lfo: { rate: 3.4, depth: 0.42 },
  });
  noise(rt, t + 0.12, {
    dur: 2.6,
    gain: 0.27 * g,
    color: 'brown',
    filters: [{ type: 'lowpass', freq: 280, q: 0.7 }],
    env: { attack: 0.15, decay: 0.5, sustain: 0.75, release: 1.0 },
    lfo: { rate: 4.8, depth: 0.5 },
    pan: 0.15,
  });
  noise(rt, t + 0.1, {
    dur: 2.2,
    gain: 0.1 * g,
    color: 'pink',
    filters: [
      { type: 'bandpass', freq: 520, q: 0.6 },
      { type: 'lowpass', freq: 1800 },
    ],
    env: { attack: 0.1, decay: 0.5, sustain: 0.6, release: 0.9 },
    lfo: { rate: 5.5, depth: 0.55 },
    pan: -0.2,
  });
  tone(rt, t + 0.05, {
    freq: 46 * p,
    glideTo: 29 * p,
    glideTime: 2.0,
    dur: 2.6,
    gain: 0.29 * g,
    type: 'sine',
    filters: [{ type: 'lowpass', freq: 90 }],
    env: { attack: 0.12, decay: 0.6, sustain: 0.7, release: 1.0 },
  });
  noise(rt, t + 0.35, {
    dur: 0.35,
    gain: 0.1 * g,
    color: 'white',
    filters: [
      { type: 'bandpass', freq: 900 * p, q: 0.7 },
      { type: 'lowpass', freq: 2400 },
    ],
    env: { attack: 0.02, decay: 0.12, sustain: 0.2, release: 0.14 },
    lfo: { rate: 11, depth: 0.6 },
    pan: 0.2,
  });
};

const buildBoat: SfxBuilder = (rt, t, g, p) => {
  // Low ship horn (D2 + A2 + D3) with engine thrum and water wash.
  const hornNotes: Array<[number, number, number]> = [
    [73.42, 0.18, 0],
    [110, 0.13, 0.08],
    [146.83, 0.075, -0.08],
  ];
  for (const [f, gain, pan] of hornNotes) {
    tone(rt, t, {
      freq: f * p,
      dur: 1.45,
      gain: gain * g,
      type: 'sawtooth',
      drive: 1.6,
      filters: [{ type: 'lowpass', freq: 640 * p, q: 0.9 }],
      env: { attack: 0.2, decay: 0.25, sustain: 0.86, release: 0.38 },
      vibrato: { rate: 3.8, depth: 8, delay: 0.2 },
      pan,
    });
    tone(rt, t, {
      freq: f * 2 * p,
      dur: 1.35,
      gain: gain * 0.34 * g,
      type: 'triangle',
      filters: [{ type: 'lowpass', freq: 800 }],
      env: { attack: 0.22, decay: 0.25, sustain: 0.82, release: 0.36 },
      pan: -pan,
    });
  }
  tone(rt, t, {
    freq: 55 * p,
    dur: 1.7,
    gain: 0.13 * g,
    type: 'triangle',
    filters: [{ type: 'lowpass', freq: 140 }],
    env: { attack: 0.3, decay: 0.3, sustain: 0.7, release: 0.5 },
    lfo: { rate: 6.5, depth: 0.45 },
  });
  noise(rt, t, {
    dur: 1.8,
    gain: 0.1 * g,
    color: 'brown',
    filters: [
      { type: 'lowpass', freq: 520, q: 0.7 },
      { type: 'highpass', freq: 140 },
    ],
    env: { attack: 0.35, decay: 0.4, sustain: 0.6, release: 0.6 },
    lfo: { rate: 1.7, depth: 0.5 },
    pan: 0.2,
  });
};

const buildFail: SfxBuilder = (rt, t, g, p) => {
  // Descending form of the Nightfall motif (A-G-F-E-D) on low strings.
  const notes: Array<[number, number, number]> = [
    [0, 69, 0.55],
    [0.22, 67, 0.55],
    [0.44, 65, 0.6],
    [0.7, 64, 0.6],
    [0.98, 62, 0.9],
  ];
  for (const [off, midi, len] of notes) {
    const f = mtof(midi);
    tone(rt, t + off, {
      freq: f * p,
      dur: len,
      gain: 0.11 * g,
      type: 'sawtooth',
      drive: 1.3,
      filters: [{ type: 'lowpass', freq: 820, q: 0.8 }],
      env: { attack: 0.04, decay: 0.12, sustain: 0.72, release: 0.18 },
      vibrato: { rate: 4.6, depth: 10, delay: 0.12 },
      pan: -0.08,
    });
    tone(rt, t + off, {
      freq: f * 0.5 * p,
      dur: len,
      gain: 0.075 * g,
      type: 'triangle',
      filters: [{ type: 'lowpass', freq: 600 }],
      env: { attack: 0.05, decay: 0.12, sustain: 0.7, release: 0.18 },
      pan: 0.1,
    });
  }
  tone(rt, t, {
    freq: 73.42 * p,
    dur: 1.8,
    gain: 0.13 * g,
    type: 'sawtooth',
    filters: [{ type: 'lowpass', freq: 220 }],
    env: { attack: 0.25, decay: 0.4, sustain: 0.7, release: 0.6 },
    pan: -0.1,
  });
  tone(rt, t, {
    freq: 110 * p,
    dur: 1.8,
    gain: 0.075 * g,
    type: 'sawtooth',
    filters: [{ type: 'lowpass', freq: 260 }],
    env: { attack: 0.3, decay: 0.4, sustain: 0.7, release: 0.6 },
    pan: 0.12,
  });
  tone(rt, t, {
    freq: 72 * p,
    glideTo: 42 * p,
    glideTime: 0.2,
    dur: 0.5,
    gain: 0.3 * g,
    type: 'sine',
    filters: [{ type: 'lowpass', freq: 170 }],
    env: { attack: 0.005, decay: 0.18, sustain: 0.15, release: 0.18 },
  });
};

const buildPersonalDone: SfxBuilder = (rt, t, g, p) => {
  // Triumphant major form of the motif (D-F#-A-G-E) resolving to A->D.
  const motif: Array<[number, number, number]> = [
    [0, 62, 0.34],
    [0.18, 66, 0.32],
    [0.36, 69, 0.38],
    [0.58, 67, 0.3],
    [0.76, 64, 0.36],
  ];
  for (const [off, midi, len] of motif) {
    const f = mtof(midi);
    tone(rt, t + off, {
      freq: f * p,
      dur: len,
      gain: 0.15 * g,
      type: 'sawtooth',
      drive: 1.3,
      filters: [{ type: 'lowpass', freq: 1450, q: 0.9 }],
      env: { attack: 0.03, decay: 0.1, sustain: 0.78, release: 0.12 },
      vibrato: { rate: 4.8, depth: 8, delay: 0.1 },
      pan: -0.08,
    });
    tone(rt, t + off, {
      freq: f * 0.5 * p,
      dur: len,
      gain: 0.08 * g,
      type: 'triangle',
      filters: [{ type: 'lowpass', freq: 900 }],
      env: { attack: 0.03, decay: 0.1, sustain: 0.76, release: 0.12 },
      pan: 0.1,
    });
    tone(rt, t + off, {
      freq: f * 2 * p,
      dur: len * 0.9,
      gain: 0.045 * g,
      type: 'triangle',
      filters: [{ type: 'lowpass', freq: 2600 }],
      env: { attack: 0.02, decay: 0.1, sustain: 0.6, release: 0.14 },
      pan: 0.28,
    });
  }
  const resolve: Array<[number, number, number]> = [
    [0.98, 69, 0.3],
    [1.18, 74, 0.9],
  ];
  resolve.forEach(([off, midi, len], i) => {
    const f = mtof(midi);
    tone(rt, t + off, {
      freq: f * p,
      dur: len,
      gain: 0.11 * g,
      type: 'sawtooth',
      drive: 1.3,
      filters: [{ type: 'lowpass', freq: 1600 }],
      env: { attack: 0.03, decay: 0.12, sustain: 0.75, release: 0.22 },
      pan: i === 0 ? -0.08 : 0.08,
    });
    tone(rt, t + off, {
      freq: f * 2 * p,
      dur: len,
      gain: 0.055 * g,
      type: 'sine',
      env: { attack: 0.008, decay: len * 0.5, sustain: 0.08, release: 0.3 },
      pan: 0.3,
    });
  });
  const pads: Array<[number, number, number]> = [
    [0, 146.83, 0.07],
    [0, 220, 0.055],
    [0.02, 293.66, 0.06],
  ];
  for (const [off, f, gain] of pads) {
    tone(rt, t + off, {
      freq: f * p,
      dur: 1.55,
      gain: gain * g,
      type: 'triangle',
      filters: [{ type: 'lowpass', freq: 1200 }],
      env: { attack: 0.25, decay: 0.3, sustain: 0.7, release: 0.45 },
    });
  }
  tone(rt, t, {
    freq: 74 * p,
    glideTo: 46 * p,
    glideTime: 0.14,
    dur: 0.42,
    gain: 0.26 * g,
    type: 'sine',
    filters: [{ type: 'lowpass', freq: 180 }],
    env: { attack: 0.006, decay: 0.14, sustain: 0.18, release: 0.14 },
  });
  const sparkle: Array<[number, number, number]> = [
    [1.04, 1174.66, 0.06],
    [1.16, 1479.98, 0.045],
  ];
  for (const [off, f, gain] of sparkle) {
    tone(rt, t + off, {
      freq: f * p,
      dur: 0.7,
      gain: gain * g,
      type: 'sine',
      env: { attack: 0.005, decay: 0.3, sustain: 0.05, release: 0.3 },
      pan: off === 1.04 ? 0.35 : -0.35,
    });
  }
};

const buildHeartbeat: SfxBuilder = (rt, t, g, p) => {
  // One-shot lub-dub pair (~0.55s). Call every 0.7-1.0s for a low-HP loop.
  const beat = (off: number, amp: number): void => {
    tone(rt, t + off, {
      freq: 64 * p,
      glideTo: 37 * p,
      glideTime: 0.085,
      dur: 0.2,
      gain: 0.4 * amp * g,
      type: 'sine',
      filters: [{ type: 'lowpass', freq: 170 }],
      env: { attack: 0.008, decay: 0.07, sustain: 0.25, release: 0.08 },
      pan: -0.04,
    });
    noise(rt, t + off, {
      dur: 0.13,
      gain: 0.125 * amp * g,
      color: 'brown',
      filters: [{ type: 'lowpass', freq: 110 }],
      env: { attack: 0.008, decay: 0.05, sustain: 0.2, release: 0.06 },
      pan: 0.04,
    });
  };
  beat(0, 1.0);
  beat(0.2, 0.68);
};

/* ------------------------------------------------------------------ */
/* v2.0 realistic-leaning effects (25)                                */
/*                                                                    */
/* Layered rather than single-hit: guns get crack + body + tail,      */
/* impacts get low thud + filtered noise, creatures get formant-drive */
/* growls with breath, and UI cues keep the warm "Nightfall" harmony. */
/* All are still pure oscillator / noise / filter / envelope synthesis.*/
/* ------------------------------------------------------------------ */

/** Pistol: sharp crack, mid snap, low muzzle thump, short outdoor tail. */
const buildGunPistol: SfxBuilder = (rt, t, g, p) => {
  noise(rt, t, {
    dur: 0.075,
    gain: 0.86 * g,
    color: 'white',
    filters: [
      { type: 'highpass', freq: 1400 * p },
      { type: 'bandpass', freq: 3300 * p, q: 0.7 },
      { type: 'lowpass', freq: 9000 },
    ],
    env: { attack: 0.0008, decay: 0.022, sustain: 0.03, release: 0.045 },
    pan: -0.04,
  });
  noise(rt, t, {
    dur: 0.11,
    gain: 0.5 * g,
    color: 'white',
    filters: [
      { type: 'bandpass', freq: 1500 * p, q: 0.9 },
      { type: 'lowpass', freq: 5200 },
    ],
    env: { attack: 0.001, decay: 0.04, sustain: 0.05, release: 0.06 },
    pan: 0.04,
  });
  tone(rt, t, {
    freq: 190 * p,
    glideTo: 62 * p,
    glideTime: 0.07,
    dur: 0.2,
    gain: 0.66 * g,
    type: 'sine',
    filters: [{ type: 'lowpass', freq: 320 }],
    env: { attack: 0.002, decay: 0.075, sustain: 0.16, release: 0.1 },
  });
  noise(rt, t + 0.03, {
    dur: 0.36,
    gain: 0.18 * g,
    color: 'pink',
    filters: [
      { type: 'bandpass', freq: 700 * p, q: 0.7 },
      { type: 'lowpass', freq: 2600 },
    ],
    env: { attack: 0.02, decay: 0.14, sustain: 0.12, release: 0.2 },
    pan: { from: -0.25, to: 0.3 },
  });
  noise(rt, t + 0.075, {
    dur: 0.035,
    gain: 0.09 * g,
    color: 'white',
    filters: [{ type: 'bandpass', freq: 2600 * p, q: 2.4 }],
    env: { attack: 0.001, decay: 0.012, sustain: 0, release: 0.012 },
    pan: 0.12,
  });
};

/** Shotgun: deep boom, five staggered pellet blasts, wide tail and a pump. */
const buildGunShotgun: SfxBuilder = (rt, t, g, p) => {
  tone(rt, t, {
    freq: 130 * p,
    glideTo: 38 * p,
    glideTime: 0.16,
    dur: 0.52,
    gain: 0.82 * g,
    type: 'sine',
    filters: [{ type: 'lowpass', freq: 260 }],
    env: { attack: 0.003, decay: 0.16, sustain: 0.22, release: 0.24 },
  });
  noise(rt, t, {
    dur: 0.48,
    gain: 0.72 * g,
    color: 'brown',
    filters: [
      { type: 'lowpass', freq: 520 * p, q: 0.8 },
      { type: 'highpass', freq: 45 },
    ],
    env: { attack: 0.002, decay: 0.14, sustain: 0.22, release: 0.28 },
  });
  // Five-pellet feel: staggered short blasts, each with its own colour/pan.
  const pellets: Array<{ dt: number; f: number; pan: number; gain: number }> = [
    { dt: 0.0, f: 2100, pan: -0.18, gain: 0.42 },
    { dt: 0.006, f: 3000, pan: 0.14, gain: 0.36 },
    { dt: 0.011, f: 2600, pan: -0.06, gain: 0.4 },
    { dt: 0.017, f: 3600, pan: 0.22, gain: 0.31 },
    { dt: 0.024, f: 1700, pan: 0.02, gain: 0.35 },
  ];
  for (const q of pellets) {
    noise(rt, t + q.dt, {
      dur: 0.085,
      gain: q.gain * g,
      color: 'white',
      filters: [
        { type: 'bandpass', freq: q.f * p, q: 0.8 },
        { type: 'lowpass', freq: 7000 },
      ],
      env: { attack: 0.001, decay: 0.03, sustain: 0.04, release: 0.05 },
      pan: q.pan,
    });
  }
  // Wide outdoor tail.
  noise(rt, t + 0.05, {
    dur: 0.7,
    gain: 0.19 * g,
    color: 'pink',
    filters: [
      { type: 'bandpass', freq: 520 * p, q: 0.6 },
      { type: 'lowpass', freq: 2400 },
    ],
    env: { attack: 0.04, decay: 0.26, sustain: 0.14, release: 0.4 },
    pan: { from: -0.35, to: 0.35 },
  });
  // Pump-action: back, then forward lock.
  metalClank(rt, t + 0.34, 460 * p, 0.3 * g, { decay: 0.1, pan: 0.15, bright: 2200 });
  metalClank(rt, t + 0.46, 360 * p, 0.28 * g, { decay: 0.12, pan: -0.1, bright: 2000 });
  tone(rt, t + 0.46, {
    freq: 150 * p,
    glideTo: 88 * p,
    glideTime: 0.05,
    dur: 0.12,
    gain: 0.22 * g,
    type: 'sine',
    filters: [{ type: 'lowpass', freq: 280 }],
    env: { attack: 0.002, decay: 0.04, sustain: 0.1, release: 0.05 },
  });
};

/** Rifle: supersonic crack, low boom, two delayed echoes and an action click. */
const buildGunRifle: SfxBuilder = (rt, t, g, p) => {
  noise(rt, t, {
    dur: 0.06,
    gain: 0.9 * g,
    color: 'white',
    filters: [
      { type: 'highpass', freq: 2400 * p },
      { type: 'lowpass', freq: 11000 },
    ],
    env: { attack: 0.0006, decay: 0.014, sustain: 0.02, release: 0.034 },
    pan: 0.02,
  });
  noise(rt, t, {
    dur: 0.14,
    gain: 0.56 * g,
    color: 'white',
    filters: [
      { type: 'bandpass', freq: 1900 * p, q: 0.8 },
      { type: 'lowpass', freq: 6500 },
    ],
    env: { attack: 0.001, decay: 0.045, sustain: 0.08, release: 0.07 },
    pan: -0.04,
  });
  tone(rt, t, {
    freq: 160 * p,
    glideTo: 46 * p,
    glideTime: 0.11,
    dur: 0.36,
    gain: 0.76 * g,
    type: 'sine',
    filters: [{ type: 'lowpass', freq: 300 }],
    env: { attack: 0.002, decay: 0.11, sustain: 0.2, release: 0.18 },
  });
  // Echo 1 (valley / fence line) and echo 2 (farther, darker).
  noise(rt, t + 0.14, {
    dur: 0.5,
    gain: 0.24 * g,
    color: 'pink',
    filters: [
      { type: 'bandpass', freq: 900 * p, q: 0.6 },
      { type: 'lowpass', freq: 3000 },
    ],
    env: { attack: 0.03, decay: 0.16, sustain: 0.12, release: 0.28 },
    pan: -0.35,
  });
  noise(rt, t + 0.27, {
    dur: 0.56,
    gain: 0.17 * g,
    color: 'pink',
    filters: [
      { type: 'bandpass', freq: 600 * p, q: 0.55 },
      { type: 'lowpass', freq: 2200 },
    ],
    env: { attack: 0.06, decay: 0.18, sustain: 0.1, release: 0.32 },
    pan: 0.38,
  });
  metalClank(rt, t + 0.09, 520 * p, 0.16 * g, { decay: 0.09, pan: 0.12, bright: 2400 });
};

/** Tranq gun: pneumatic "thup", valve hiss, dart launch click. */
const buildGunTranq: SfxBuilder = (rt, t, g, p) => {
  tone(rt, t, {
    freq: 150 * p,
    glideTo: 68 * p,
    glideTime: 0.07,
    dur: 0.2,
    gain: 0.58 * g,
    type: 'sine',
    filters: [{ type: 'lowpass', freq: 340 }],
    env: { attack: 0.004, decay: 0.07, sustain: 0.2, release: 0.1 },
  });
  noise(rt, t, {
    dur: 0.16,
    gain: 0.56 * g,
    color: 'pink',
    filters: [
      { type: 'bandpass', freq: 780 * p, q: 0.9 },
      { type: 'lowpass', freq: 2600 },
    ],
    env: { attack: 0.004, decay: 0.06, sustain: 0.18, release: 0.09 },
  });
  noise(rt, t + 0.025, {
    dur: 0.3,
    gain: 0.2 * g,
    color: 'white',
    filters: [
      { type: 'highpass', freq: 2600 },
      { type: 'bandpass', freq: 4200 * p, q: 0.8 },
    ],
    env: { attack: 0.015, decay: 0.1, sustain: 0.12, release: 0.16 },
    pan: 0.08,
  });
  metalClank(rt, t + 0.008, 780 * p, 0.1 * g, { decay: 0.06, pan: -0.1, bright: 2800 });
  tone(rt, t + 0.05, {
    freq: 420 * p,
    glideTo: 250 * p,
    glideTime: 0.1,
    dur: 0.14,
    gain: 0.11 * g,
    type: 'triangle',
    filters: [{ type: 'lowpass', freq: 1100 }],
    env: { attack: 0.005, decay: 0.06, sustain: 0.1, release: 0.06 },
    pan: 0.12,
  });
};

/** Flare gun: launch pop, rising whistle with warble, burning hiss. */
const buildGunFlare: SfxBuilder = (rt, t, g, p) => {
  noise(rt, t, {
    dur: 0.11,
    gain: 0.72 * g,
    color: 'white',
    filters: [
      { type: 'bandpass', freq: 1500 * p, q: 0.7 },
      { type: 'lowpass', freq: 6000 },
    ],
    env: { attack: 0.001, decay: 0.035, sustain: 0.08, release: 0.06 },
  });
  tone(rt, t, {
    freq: 230 * p,
    glideTo: 80 * p,
    glideTime: 0.09,
    dur: 0.22,
    gain: 0.56 * g,
    type: 'sine',
    filters: [{ type: 'lowpass', freq: 420 }],
    env: { attack: 0.003, decay: 0.08, sustain: 0.2, release: 0.1 },
  });
  tone(rt, t + 0.06, {
    freq: 1700 * p,
    glideTo: 2700 * p,
    glideTime: 0.28,
    dur: 0.72,
    gain: 0.17 * g,
    type: 'sine',
    filters: [{ type: 'bandpass', freq: 2400 * p, q: 2.2 }],
    env: { attack: 0.05, decay: 0.2, sustain: 0.55, release: 0.28 },
    vibrato: { rate: 7.5, depth: 40, delay: 0.05 },
    pan: { from: -0.1, to: 0.16 },
  });
  tone(rt, t + 0.08, {
    freq: 2500 * p,
    glideTo: 3800 * p,
    glideTime: 0.3,
    dur: 0.66,
    gain: 0.06 * g,
    type: 'triangle',
    filters: [{ type: 'bandpass', freq: 3200 * p, q: 2.8 }],
    env: { attack: 0.06, decay: 0.18, sustain: 0.5, release: 0.25 },
    vibrato: { rate: 8.2, depth: 55, delay: 0.04 },
    pan: 0.12,
  });
  noise(rt, t + 0.1, {
    dur: 0.62,
    gain: 0.14 * g,
    color: 'white',
    filters: [
      { type: 'highpass', freq: 3200 },
      { type: 'bandpass', freq: 5400, q: 0.8 },
    ],
    env: { attack: 0.06, decay: 0.22, sustain: 0.3, release: 0.25 },
    pan: 0.1,
  });
};

/** Reload: mag release, slide-out, fresh mag seat, slide rack + lock. */
const buildReload: SfxBuilder = (rt, t, g, p) => {
  metalClank(rt, t, 820 * p, 0.24 * g, { decay: 0.07, pan: 0.14, bright: 2800 });
  noise(rt, t + 0.01, {
    dur: 0.08,
    gain: 0.2 * g,
    color: 'white',
    filters: [{ type: 'bandpass', freq: 2400 * p, q: 1.6 }],
    env: { attack: 0.003, decay: 0.03, sustain: 0.1, release: 0.04 },
    pan: 0.1,
  });
  noise(rt, t + 0.1, {
    dur: 0.16,
    gain: 0.18 * g,
    color: 'pink',
    filters: [{ type: 'bandpass', freq: 1200 * p, q: 2.2, endFreq: 700 * p, endTime: 0.14 }],
    env: { attack: 0.02, decay: 0.06, sustain: 0.18, release: 0.08 },
    pan: 0.16,
  });
  noise(rt, t + 0.26, {
    dur: 0.13,
    gain: 0.22 * g,
    color: 'pink',
    filters: [{ type: 'bandpass', freq: 900 * p, q: 2.0, endFreq: 1500 * p, endTime: 0.11 }],
    env: { attack: 0.02, decay: 0.05, sustain: 0.18, release: 0.06 },
    pan: 0.08,
  });
  metalClank(rt, t + 0.36, 380 * p, 0.32 * g, { decay: 0.12, pan: 0.04, bright: 1800 });
  tone(rt, t + 0.36, {
    freq: 150 * p,
    glideTo: 84 * p,
    glideTime: 0.05,
    dur: 0.12,
    gain: 0.3 * g,
    type: 'sine',
    filters: [{ type: 'lowpass', freq: 300 }],
    env: { attack: 0.002, decay: 0.05, sustain: 0.1, release: 0.05 },
  });
  noise(rt, t + 0.5, {
    dur: 0.1,
    gain: 0.27 * g,
    color: 'white',
    filters: [{ type: 'bandpass', freq: 1800 * p, q: 2.4, endFreq: 2600 * p, endTime: 0.08 }],
    env: { attack: 0.006, decay: 0.03, sustain: 0.16, release: 0.04 },
    pan: -0.08,
  });
  metalClank(rt, t + 0.58, 620 * p, 0.28 * g, { decay: 0.1, pan: -0.04, bright: 2600 });
  metalClank(rt, t + 0.67, 500 * p, 0.25 * g, { decay: 0.12, pan: 0.06, bright: 2200 });
  noise(rt, t + 0.68, {
    dur: 0.05,
    gain: 0.16 * g,
    color: 'white',
    filters: [{ type: 'bandpass', freq: 3200 * p, q: 2.6 }],
    env: { attack: 0.001, decay: 0.016, sustain: 0, release: 0.016 },
    pan: 0.08,
  });
};

/** Dry fire: hammer click, spring ping, nothing else. */
const buildDryFire: SfxBuilder = (rt, t, g, p) => {
  metalClank(rt, t, 980 * p, 0.34 * g, { decay: 0.055, pan: 0.06, bright: 3200 });
  tone(rt, t, {
    freq: 560 * p,
    glideTo: 380 * p,
    glideTime: 0.03,
    dur: 0.055,
    gain: 0.18 * g,
    type: 'triangle',
    filters: [{ type: 'bandpass', freq: 1400, q: 2 }],
    env: { attack: 0.001, decay: 0.02, sustain: 0, release: 0.02 },
  });
  noise(rt, t + 0.01, {
    dur: 0.05,
    gain: 0.15 * g,
    color: 'white',
    filters: [{ type: 'bandpass', freq: 2800 * p, q: 2.2 }],
    env: { attack: 0.001, decay: 0.018, sustain: 0, release: 0.018 },
    pan: 0.08,
  });
  tone(rt, t + 0.025, {
    freq: 1850 * p,
    dur: 0.12,
    gain: 0.042 * g,
    type: 'sine',
    env: { attack: 0.002, decay: 0.05, sustain: 0, release: 0.05 },
    pan: -0.1,
  });
};

/** Shell casing: two or three bright brass tinkles with small bounces. */
const buildShellDrop: SfxBuilder = (rt, t, g, p) => {
  const drops: Array<{ dt: number; base: number; gain: number; pan: number; decay: number }> = [
    { dt: 0.0, base: 3100, gain: 0.3, pan: -0.18, decay: 0.11 },
    { dt: 0.085, base: 3700, gain: 0.23, pan: 0.2, decay: 0.09 },
    { dt: 0.17, base: 2700, gain: 0.15, pan: 0.06, decay: 0.08 },
  ];
  for (const d of drops) {
    tone(rt, t + d.dt, {
      freq: d.base * p,
      dur: d.decay,
      gain: d.gain * g,
      type: 'sine',
      env: { attack: 0.001, decay: d.decay * 0.42, sustain: 0.02, release: d.decay * 0.5 },
      pan: d.pan,
    });
    tone(rt, t + d.dt, {
      freq: d.base * 1.74 * p,
      dur: d.decay * 0.7,
      gain: d.gain * 0.4 * g,
      type: 'sine',
      env: { attack: 0.001, decay: d.decay * 0.3, sustain: 0, release: d.decay * 0.35 },
      pan: -d.pan,
    });
    noise(rt, t + d.dt, {
      dur: 0.018,
      gain: d.gain * 0.5 * g,
      color: 'white',
      filters: [{ type: 'bandpass', freq: d.base * 1.5 * p, q: 3 }],
      env: { attack: 0.001, decay: 0.006, sustain: 0, release: 0.008 },
      pan: d.pan,
    });
  }
  tone(rt, t + 0.3, {
    freq: 2200 * p,
    dur: 0.1,
    gain: 0.08 * g,
    type: 'sine',
    env: { attack: 0.004, decay: 0.035, sustain: 0, release: 0.05 },
    pan: 0.12,
  });
};

/** Bullet hitting flesh: dull thud, damped smack, wet squelch. */
const buildHitFlesh: SfxBuilder = (rt, t, g, p) => {
  tone(rt, t, {
    freq: 110 * p,
    glideTo: 44 * p,
    glideTime: 0.07,
    dur: 0.2,
    gain: 0.64 * g,
    type: 'sine',
    filters: [{ type: 'lowpass', freq: 220 }],
    env: { attack: 0.002, decay: 0.075, sustain: 0.14, release: 0.08 },
  });
  noise(rt, t, {
    dur: 0.11,
    gain: 0.46 * g,
    color: 'pink',
    filters: [
      { type: 'bandpass', freq: 520 * p, q: 1.2 },
      { type: 'lowpass', freq: 1500 },
    ],
    env: { attack: 0.002, decay: 0.035, sustain: 0.1, release: 0.055 },
    pan: -0.05,
  });
  noise(rt, t + 0.018, {
    dur: 0.16,
    gain: 0.2 * g,
    color: 'white',
    filters: [{ type: 'bandpass', freq: 1250 * p, q: 2.2, endFreq: 650 * p, endTime: 0.13 }],
    env: { attack: 0.006, decay: 0.06, sustain: 0.12, release: 0.07 },
    pan: 0.12,
  });
  tone(rt, t + 0.004, {
    freq: 190 * p,
    glideTo: 120 * p,
    glideTime: 0.05,
    dur: 0.1,
    gain: 0.18 * g,
    type: 'triangle',
    filters: [{ type: 'lowpass', freq: 500 }],
    env: { attack: 0.002, decay: 0.035, sustain: 0.04, release: 0.045 },
  });
};

/** Dinosaur hurt: rising snarl that breaks into a pained fall + breath. */
const buildDinoHurt: SfxBuilder = (rt, t, g, p) => {
  tone(rt, t, {
    freq: 180 * p,
    glideTo: 290 * p,
    glideTime: 0.12,
    dur: 0.24,
    gain: 0.42 * g,
    type: 'sawtooth',
    drive: 2.2,
    filters: [
      { type: 'bandpass', freq: 480 * p, q: 1.0 },
      { type: 'lowpass', freq: 1600 },
    ],
    env: { attack: 0.02, decay: 0.08, sustain: 0.62, release: 0.08 },
    vibrato: { rate: 16, depth: 38, delay: 0.03 },
    pan: -0.08,
  });
  tone(rt, t + 0.14, {
    freq: 300 * p,
    glideTo: 150 * p,
    glideTime: 0.34,
    dur: 0.46,
    gain: 0.38 * g,
    type: 'sawtooth',
    drive: 2.4,
    filters: [
      { type: 'bandpass', freq: 620 * p, q: 1.1 },
      { type: 'lowpass', freq: 2100 },
    ],
    env: { attack: 0.03, decay: 0.14, sustain: 0.55, release: 0.22 },
    vibrato: { rate: 11, depth: 42, delay: 0.04 },
    pan: 0.08,
  });
  noise(rt, t, {
    dur: 0.62,
    gain: 0.28 * g,
    color: 'brown',
    filters: [
      { type: 'bandpass', freq: 520 * p, q: 0.8 },
      { type: 'lowpass', freq: 1800 },
    ],
    env: { attack: 0.04, decay: 0.16, sustain: 0.5, release: 0.24 },
    lfo: { rate: 13, depth: 0.36 },
    pan: -0.05,
  });
  tone(rt, t, {
    freq: 84 * p,
    glideTo: 56 * p,
    glideTime: 0.4,
    dur: 0.6,
    gain: 0.25 * g,
    type: 'sine',
    filters: [{ type: 'lowpass', freq: 180 }],
    env: { attack: 0.03, decay: 0.18, sustain: 0.35, release: 0.24 },
  });
};

/** Dinosaur death: startled screech, long dying fall, gurgle, body collapse. */
const buildDinoDeath: SfxBuilder = (rt, t, g, p) => {
  tone(rt, t, {
    freq: 380 * p,
    glideTo: 300 * p,
    glideTime: 0.14,
    dur: 0.3,
    gain: 0.36 * g,
    type: 'sawtooth',
    drive: 2.2,
    filters: [
      { type: 'bandpass', freq: 760 * p, q: 1.0 },
      { type: 'lowpass', freq: 2600 },
    ],
    env: { attack: 0.03, decay: 0.1, sustain: 0.68, release: 0.1 },
    vibrato: { rate: 14, depth: 45, delay: 0.03 },
    pan: -0.08,
  });
  tone(rt, t + 0.22, {
    freq: 330 * p,
    glideTo: 68 * p,
    glideTime: 1.15,
    dur: 1.25,
    gain: 0.46 * g,
    type: 'sawtooth',
    drive: 2.8,
    filters: [
      { type: 'bandpass', freq: 420 * p, q: 0.9, endFreq: 210 * p, endTime: 1.1 },
      { type: 'lowpass', freq: 1700 },
    ],
    env: { attack: 0.06, decay: 0.3, sustain: 0.62, release: 0.42 },
    vibrato: { rate: 7.5, depth: 50, delay: 0.08 },
    pan: 0.06,
  });
  noise(rt, t + 0.1, {
    dur: 1.45,
    gain: 0.32 * g,
    color: 'brown',
    filters: [
      { type: 'bandpass', freq: 380 * p, q: 0.7, endFreq: 170 * p, endTime: 1.3 },
      { type: 'lowpass', freq: 1400 },
    ],
    env: { attack: 0.08, decay: 0.45, sustain: 0.45, release: 0.55 },
    lfo: { rate: 9.2, depth: 0.42 },
    pan: -0.1,
  });
  tone(rt, t + 0.6, {
    freq: 72 * p,
    glideTo: 38 * p,
    glideTime: 0.9,
    dur: 1.0,
    gain: 0.32 * g,
    type: 'sine',
    filters: [{ type: 'lowpass', freq: 150 }],
    env: { attack: 0.1, decay: 0.35, sustain: 0.35, release: 0.38 },
  });
  // Body hits the ground at ~1.26s.
  tone(rt, t + 1.26, {
    freq: 92 * p,
    glideTo: 36 * p,
    glideTime: 0.12,
    dur: 0.34,
    gain: 0.46 * g,
    type: 'sine',
    filters: [{ type: 'lowpass', freq: 200 }],
    env: { attack: 0.004, decay: 0.12, sustain: 0.12, release: 0.16 },
  });
  noise(rt, t + 1.26, {
    dur: 0.32,
    gain: 0.3 * g,
    color: 'brown',
    filters: [{ type: 'lowpass', freq: 420 }],
    env: { attack: 0.004, decay: 0.12, sustain: 0.1, release: 0.16 },
    pan: 0.08,
  });
  noise(rt, t + 1.32, {
    dur: 0.3,
    gain: 0.09 * g,
    color: 'white',
    filters: [{ type: 'bandpass', freq: 900 * p, q: 1.0 }],
    env: { attack: 0.01, decay: 0.1, sustain: 0.08, release: 0.14 },
    pan: -0.14,
  });
};

/** Limping dinosaur: uneven heavy steps, dragging scrape and a low whimper. */
const buildDinoLimp: SfxBuilder = (rt, t, g, p) => {
  const step = (off: number, amp: number, pan: number): void => {
    tone(rt, t + off, {
      freq: 88 * p,
      glideTo: 40 * p,
      glideTime: 0.09,
      dur: 0.22,
      gain: 0.62 * amp * g,
      type: 'sine',
      filters: [{ type: 'lowpass', freq: 210 }],
      env: { attack: 0.006, decay: 0.09, sustain: 0.12, release: 0.09 },
      pan,
    });
    noise(rt, t + off, {
      dur: 0.18,
      gain: 0.34 * amp * g,
      color: 'brown',
      filters: [{ type: 'lowpass', freq: 520 }],
      env: { attack: 0.006, decay: 0.07, sustain: 0.08, release: 0.08 },
      pan,
    });
  };
  step(0, 1.0, -0.12);
  step(0.34, 0.62, 0.16);
  noise(rt, t + 0.1, {
    dur: 0.42,
    gain: 0.22 * g,
    color: 'pink',
    filters: [
      { type: 'bandpass', freq: 500 * p, q: 1.2, endFreq: 320 * p, endTime: 0.36 },
      { type: 'lowpass', freq: 1600 },
    ],
    env: { attack: 0.08, decay: 0.14, sustain: 0.22, release: 0.14 },
    pan: 0.22,
  });
  tone(rt, t + 0.38, {
    freq: 190 * p,
    glideTo: 128 * p,
    glideTime: 0.3,
    dur: 0.38,
    gain: 0.22 * g,
    type: 'sawtooth',
    drive: 1.8,
    filters: [
      { type: 'bandpass', freq: 520 * p, q: 1.2 },
      { type: 'lowpass', freq: 1500 },
    ],
    env: { attack: 0.06, decay: 0.1, sustain: 0.46, release: 0.16 },
    vibrato: { rate: 7.8, depth: 26, delay: 0.06 },
    pan: -0.05,
  });
  noise(rt, t + 0.4, {
    dur: 0.36,
    gain: 0.14 * g,
    color: 'brown',
    filters: [
      { type: 'bandpass', freq: 420 * p, q: 0.8 },
      { type: 'lowpass', freq: 1300 },
    ],
    env: { attack: 0.08, decay: 0.1, sustain: 0.32, release: 0.14 },
    lfo: { rate: 7, depth: 0.3 },
    pan: 0.06,
  });
};

/** A body hitting the ground: heavy thud, cloth rustle, gear rattle. */
const buildBodyFall: SfxBuilder = (rt, t, g, p) => {
  tone(rt, t, {
    freq: 108 * p,
    glideTo: 36 * p,
    glideTime: 0.11,
    dur: 0.34,
    gain: 0.62 * g,
    type: 'sine',
    filters: [{ type: 'lowpass', freq: 210 }],
    env: { attack: 0.003, decay: 0.12, sustain: 0.14, release: 0.16 },
  });
  noise(rt, t, {
    dur: 0.26,
    gain: 0.4 * g,
    color: 'brown',
    filters: [{ type: 'lowpass', freq: 480, q: 0.8 }],
    env: { attack: 0.003, decay: 0.1, sustain: 0.1, release: 0.13 },
  });
  noise(rt, t + 0.035, {
    dur: 0.34,
    gain: 0.16 * g,
    color: 'white',
    filters: [{ type: 'bandpass', freq: 1400 * p, q: 0.9, endFreq: 800 * p, endTime: 0.3 }],
    env: { attack: 0.02, decay: 0.12, sustain: 0.12, release: 0.16 },
    pan: 0.16,
  });
  metalClank(rt, t + 0.06, 640 * p, 0.13 * g, { decay: 0.14, pan: -0.18, bright: 2000 });
  tone(rt, t + 0.16, {
    freq: 62 * p,
    glideTo: 42 * p,
    glideTime: 0.12,
    dur: 0.22,
    gain: 0.2 * g,
    type: 'sine',
    filters: [{ type: 'lowpass', freq: 140 }],
    env: { attack: 0.01, decay: 0.08, sustain: 0.06, release: 0.1 },
    pan: 0.05,
  });
};

/** Explosion: blast crack, sub drop, rolling brown-noise rumble and debris. */
const buildExplosion: SfxBuilder = (rt, t, g, p) => {
  noise(rt, t, {
    dur: 0.22,
    gain: 0.84 * g,
    color: 'white',
    filters: [
      { type: 'lowpass', freq: 6500, endFreq: 1200, endTime: 0.2 },
      { type: 'highpass', freq: 120 },
    ],
    env: { attack: 0.001, decay: 0.06, sustain: 0.18, release: 0.14 },
  });
  tone(rt, t, {
    freq: 104 * p,
    glideTo: 27 * p,
    glideTime: 0.42,
    dur: 1.05,
    gain: 0.82 * g,
    type: 'sine',
    filters: [{ type: 'lowpass', freq: 200, q: 0.7 }],
    env: { attack: 0.004, decay: 0.28, sustain: 0.32, release: 0.6 },
  });
  noise(rt, t, {
    dur: 1.2,
    gain: 0.68 * g,
    color: 'brown',
    filters: [{ type: 'lowpass', freq: 420, q: 0.8, endFreq: 130, endTime: 1.1 }],
    env: { attack: 0.004, decay: 0.3, sustain: 0.3, release: 0.68 },
  });
  noise(rt, t + 0.02, {
    dur: 0.6,
    gain: 0.4 * g,
    color: 'pink',
    filters: [{ type: 'bandpass', freq: 1300 * p, q: 0.6, endFreq: 400 * p, endTime: 0.55 }],
    env: { attack: 0.004, decay: 0.16, sustain: 0.16, release: 0.34 },
    pan: { from: -0.3, to: 0.3 },
  });
  noise(rt, t + 0.18, {
    dur: 1.6,
    gain: 0.22 * g,
    color: 'brown',
    filters: [{ type: 'lowpass', freq: 120 }],
    env: { attack: 0.12, decay: 0.5, sustain: 0.22, release: 0.8 },
    lfo: { rate: 3.2, depth: 0.3 },
  });
  // Debris: scattered pops and grit with independent pans.
  const debris: Array<{ dt: number; f: number; gain: number; pan: number; color: 'white' | 'pink' | 'brown' }> = [
    { dt: 0.22, f: 2800, gain: 0.17, pan: -0.42, color: 'white' },
    { dt: 0.31, f: 1700, gain: 0.19, pan: 0.36, color: 'pink' },
    { dt: 0.43, f: 3600, gain: 0.12, pan: 0.12, color: 'white' },
    { dt: 0.55, f: 1100, gain: 0.16, pan: -0.22, color: 'brown' },
    { dt: 0.68, f: 2400, gain: 0.1, pan: 0.46, color: 'white' },
    { dt: 0.84, f: 700, gain: 0.12, pan: -0.36, color: 'brown' },
    { dt: 1.02, f: 1900, gain: 0.07, pan: 0.2, color: 'pink' },
  ];
  for (const d of debris) {
    noise(rt, t + d.dt, {
      dur: 0.16,
      gain: d.gain * g,
      color: d.color,
      filters: [{ type: 'bandpass', freq: d.f * p, q: 1.6 }],
      env: { attack: 0.002, decay: 0.045, sustain: 0.03, release: 0.07 },
      pan: d.pan,
    });
  }
};

/** Pick up a weapon: metal slide + lock, then a soft rising confirmation. */
const buildPickupWeapon: SfxBuilder = (rt, t, g, p) => {
  metalClank(rt, t, 560 * p, 0.34 * g, { decay: 0.14, pan: -0.1, bright: 2400 });
  noise(rt, t + 0.05, {
    dur: 0.16,
    gain: 0.22 * g,
    color: 'pink',
    filters: [{ type: 'bandpass', freq: 1300 * p, q: 2.0, endFreq: 2300 * p, endTime: 0.13 }],
    env: { attack: 0.02, decay: 0.05, sustain: 0.16, release: 0.07 },
    pan: 0.12,
  });
  metalClank(rt, t + 0.16, 720 * p, 0.3 * g, { decay: 0.13, pan: 0.06, bright: 2800 });
  const notes: Array<[number, number, number]> = [
    [0.22, 587.33, 0.2],
    [0.32, 880, 0.26],
  ];
  for (const [off, f, dur] of notes) {
    tone(rt, t + off, {
      freq: f * p,
      dur,
      gain: 0.22 * g,
      type: 'sine',
      env: { attack: 0.005, decay: dur * 0.5, sustain: 0.12, release: dur * 0.4 },
      pan: 0.14,
    });
    tone(rt, t + off, {
      freq: f * 2 * p,
      dur: dur * 0.7,
      gain: 0.08 * g,
      type: 'sine',
      env: { attack: 0.004, decay: dur * 0.3, sustain: 0.04, release: dur * 0.25 },
      pan: -0.14,
    });
  }
  tone(rt, t + 0.32, {
    freq: 1760 * p,
    dur: 0.3,
    gain: 0.06 * g,
    type: 'sine',
    env: { attack: 0.004, decay: 0.12, sustain: 0.03, release: 0.14 },
    pan: 0.3,
  });
};

/** Pick up ammo: brass/box rattle + soft two-note confirmation. */
const buildPickupAmmo: SfxBuilder = (rt, t, g, p) => {
  const ticks = [0, 0.045, 0.085, 0.13];
  ticks.forEach((off, i) => {
    tone(rt, t + off, {
      freq: (2300 + i * 340) * p,
      dur: 0.08,
      gain: 0.3 * g,
      type: 'sine',
      env: { attack: 0.001, decay: 0.03, sustain: 0.02, release: 0.04 },
      pan: i % 2 === 0 ? -0.18 : 0.18,
    });
    noise(rt, t + off, {
      dur: 0.03,
      gain: 0.22 * g,
      color: 'white',
      filters: [{ type: 'bandpass', freq: (2500 + i * 300) * p, q: 2.6 }],
      env: { attack: 0.001, decay: 0.012, sustain: 0, release: 0.014 },
      pan: i % 2 === 0 ? -0.18 : 0.18,
    });
  });
  noise(rt, t + 0.02, {
    dur: 0.14,
    gain: 0.13 * g,
    color: 'pink',
    filters: [{ type: 'bandpass', freq: 900 * p, q: 1.2 }],
    env: { attack: 0.01, decay: 0.05, sustain: 0.1, release: 0.07 },
  });
  tone(rt, t + 0.15, {
    freq: 783.99 * p,
    dur: 0.22,
    gain: 0.22 * g,
    type: 'sine',
    env: { attack: 0.004, decay: 0.1, sustain: 0.08, release: 0.1 },
    pan: 0.1,
  });
  tone(rt, t + 0.21, {
    freq: 1174.66 * p,
    dur: 0.26,
    gain: 0.17 * g,
    type: 'sine',
    env: { attack: 0.004, decay: 0.12, sustain: 0.06, release: 0.12 },
    pan: -0.1,
  });
};

/** Pick up a generic item: soft grab + warm two-note chime. */
const buildPickupItem: SfxBuilder = (rt, t, g, p) => {
  noise(rt, t, {
    dur: 0.12,
    gain: 0.14 * g,
    color: 'pink',
    filters: [{ type: 'bandpass', freq: 900 * p, q: 1.0, endFreq: 1500 * p, endTime: 0.1 }],
    env: { attack: 0.02, decay: 0.04, sustain: 0.14, release: 0.05 },
    pan: -0.06,
  });
  tone(rt, t + 0.02, {
    freq: 587.33 * p,
    dur: 0.24,
    gain: 0.27 * g,
    type: 'sine',
    env: { attack: 0.005, decay: 0.1, sustain: 0.12, release: 0.11 },
    pan: -0.08,
  });
  tone(rt, t + 0.1, {
    freq: 880 * p,
    dur: 0.3,
    gain: 0.25 * g,
    type: 'sine',
    env: { attack: 0.005, decay: 0.12, sustain: 0.1, release: 0.14 },
    pan: 0.1,
  });
  tone(rt, t + 0.1, {
    freq: 1760 * p,
    dur: 0.22,
    gain: 0.085 * g,
    type: 'sine',
    env: { attack: 0.004, decay: 0.08, sustain: 0.04, release: 0.1 },
    pan: 0.2,
  });
  noise(rt, t + 0.1, {
    dur: 0.09,
    gain: 0.045 * g,
    color: 'white',
    filters: [{ type: 'highpass', freq: 4200 }],
    env: { attack: 0.008, decay: 0.03, sustain: 0, release: 0.03 },
    pan: 0.24,
  });
};

/** Crafting: three tool strikes, a ratchet wind-up and a warm rising triad. */
const buildCraft: SfxBuilder = (rt, t, g, p) => {
  const hit = (off: number, amp: number, pan: number, freq: number): void => {
    metalClank(rt, t + off, freq * p, 0.27 * amp * g, { decay: 0.11, pan, bright: 2300 });
    tone(rt, t + off, {
      freq: 160 * p,
      glideTo: 78 * p,
      glideTime: 0.05,
      dur: 0.12,
      gain: 0.27 * amp * g,
      type: 'sine',
      filters: [{ type: 'lowpass', freq: 300 }],
      env: { attack: 0.002, decay: 0.04, sustain: 0.1, release: 0.05 },
      pan,
    });
    noise(rt, t + off, {
      dur: 0.06,
      gain: 0.15 * amp * g,
      color: 'white',
      filters: [{ type: 'bandpass', freq: 1800 * p, q: 1.8 }],
      env: { attack: 0.001, decay: 0.02, sustain: 0.05, release: 0.02 },
      pan,
    });
  };
  hit(0, 0.9, -0.12, 460);
  hit(0.16, 0.72, 0.14, 390);
  hit(0.32, 0.86, -0.04, 520);
  for (let i = 0; i < 5; i++) {
    noise(rt, t + 0.46 + i * 0.042, {
      dur: 0.03,
      gain: 0.12 * g,
      color: 'white',
      filters: [{ type: 'bandpass', freq: (2100 + i * 90) * p, q: 3 }],
      env: { attack: 0.001, decay: 0.01, sustain: 0.05, release: 0.012 },
      pan: i % 2 === 0 ? 0.16 : -0.1,
    });
  }
  const notes: Array<[number, number]> = [
    [0.68, 587.33],
    [0.76, 880],
    [0.85, 1174.66],
  ];
  notes.forEach(([off, f], i) => {
    tone(rt, t + off, {
      freq: f * p,
      dur: 0.28,
      gain: 0.14 * g,
      type: 'triangle',
      filters: [{ type: 'lowpass', freq: 3200 }],
      env: { attack: 0.006, decay: 0.1, sustain: 0.12, release: 0.14 },
      pan: i === 1 ? 0.12 : -0.1,
    });
  });
};

/** Base upgrade: mechanical lock, rising D-major arpeggio, warm pad and bells. */
const buildUpgrade: SfxBuilder = (rt, t, g, p) => {
  metalClank(rt, t, 360 * p, 0.29 * g, { decay: 0.14, pan: -0.08, bright: 2000 });
  tone(rt, t, {
    freq: 130 * p,
    glideTo: 70 * p,
    glideTime: 0.08,
    dur: 0.18,
    gain: 0.32 * g,
    type: 'sine',
    filters: [{ type: 'lowpass', freq: 280 }],
    env: { attack: 0.004, decay: 0.06, sustain: 0.12, release: 0.08 },
  });
  const notes: Array<[number, number]> = [
    [0.1, 293.66],
    [0.2, 440],
    [0.3, 587.33],
    [0.4, 739.99],
    [0.5, 880],
  ];
  notes.forEach(([off, f], i) => {
    tone(rt, t + off, {
      freq: f * p,
      dur: 0.5,
      gain: (0.17 - i * 0.011) * g,
      type: 'sawtooth',
      drive: 1.25,
      filters: [{ type: 'lowpass', freq: 1700 + i * 220, q: 0.9 }],
      env: { attack: 0.012, decay: 0.16, sustain: 0.5, release: 0.24 },
      pan: -0.2 + i * 0.1,
    });
    tone(rt, t + off, {
      freq: f * 2 * p,
      dur: 0.44,
      gain: 0.055 * g,
      type: 'sine',
      env: { attack: 0.006, decay: 0.14, sustain: 0.2, release: 0.22 },
      pan: 0.2 - i * 0.08,
    });
  });
  tone(rt, t + 0.42, {
    freq: 146.83 * p,
    dur: 0.85,
    gain: 0.14 * g,
    type: 'triangle',
    filters: [{ type: 'lowpass', freq: 1100 }],
    env: { attack: 0.16, decay: 0.2, sustain: 0.66, release: 0.36 },
  });
  tone(rt, t + 0.42, {
    freq: 220 * p,
    dur: 0.85,
    gain: 0.1 * g,
    type: 'triangle',
    filters: [{ type: 'lowpass', freq: 1300 }],
    env: { attack: 0.18, decay: 0.2, sustain: 0.64, release: 0.36 },
  });
  tone(rt, t + 0.5, {
    freq: 1174.66 * p,
    dur: 0.64,
    gain: 0.072 * g,
    type: 'sine',
    env: { attack: 0.005, decay: 0.24, sustain: 0.16, release: 0.3 },
    pan: 0.28,
  });
  tone(rt, t + 0.56, {
    freq: 1760 * p,
    dur: 0.6,
    gain: 0.045 * g,
    type: 'sine',
    env: { attack: 0.005, decay: 0.2, sustain: 0.12, release: 0.28 },
    pan: -0.28,
  });
  noise(rt, t + 0.1, {
    dur: 0.7,
    gain: 0.05 * g,
    color: 'pink',
    filters: [{ type: 'bandpass', freq: 2600, q: 0.8 }],
    env: { attack: 0.2, decay: 0.2, sustain: 0.24, release: 0.28 },
  });
};

/** Save game: quiet terminal tick + warm D5->A5 chime and soft pad. */
const buildSave: SfxBuilder = (rt, t, g, p) => {
  noise(rt, t, {
    dur: 0.06,
    gain: 0.08 * g,
    color: 'white',
    filters: [{ type: 'bandpass', freq: 2400 * p, q: 2.4 }],
    env: { attack: 0.001, decay: 0.016, sustain: 0.04, release: 0.02 },
    pan: 0.1,
  });
  const notes: Array<[number, number, number]> = [
    [0.02, 587.33, 0.3],
    [0.15, 880, 0.42],
  ];
  for (const [off, f, dur] of notes) {
    tone(rt, t + off, {
      freq: f * p,
      dur,
      gain: 0.17 * g,
      type: 'sine',
      env: { attack: 0.008, decay: 0.12, sustain: 0.16, release: 0.18 },
      pan: -0.08,
    });
    tone(rt, t + off, {
      freq: f * 2 * p,
      dur: dur * 0.8,
      gain: 0.055 * g,
      type: 'triangle',
      env: { attack: 0.006, decay: 0.1, sustain: 0.08, release: 0.16 },
      pan: 0.12,
    });
  }
  tone(rt, t + 0.04, {
    freq: 146.83 * p,
    dur: 0.8,
    gain: 0.13 * g,
    type: 'triangle',
    filters: [{ type: 'lowpass', freq: 900 }],
    env: { attack: 0.14, decay: 0.18, sustain: 0.58, release: 0.34 },
  });
  tone(rt, t + 0.04, {
    freq: 220 * p,
    dur: 0.8,
    gain: 0.09 * g,
    type: 'triangle',
    filters: [{ type: 'lowpass', freq: 1100 }],
    env: { attack: 0.16, decay: 0.18, sustain: 0.56, release: 0.34 },
  });
  tone(rt, t + 0.24, {
    freq: 1318.51 * p,
    dur: 0.44,
    gain: 0.04 * g,
    type: 'sine',
    env: { attack: 0.006, decay: 0.16, sustain: 0.08, release: 0.2 },
    pan: 0.26,
  });
};

/** Quest complete: major motif fragment D-F#-A-D + bell and warm pad. */
const buildQuest: SfxBuilder = (rt, t, g, p) => {
  const notes: Array<[number, number, number]> = [
    [0, 293.66, 0.26],
    [0.14, 369.99, 0.26],
    [0.28, 440, 0.34],
    [0.46, 587.33, 0.62],
  ];
  notes.forEach(([off, f, len], i) => {
    tone(rt, t + off, {
      freq: f * p,
      dur: len,
      gain: 0.21 * g,
      type: 'sawtooth',
      drive: 1.2,
      filters: [{ type: 'lowpass', freq: 1500 + i * 220, q: 0.9 }],
      env: { attack: 0.016, decay: 0.1, sustain: 0.68, release: 0.16 },
      vibrato: { rate: 4.9, depth: 7, delay: 0.08 },
      pan: -0.14 + i * 0.09,
    });
    tone(rt, t + off, {
      freq: f * 2 * p,
      dur: len * 0.9,
      gain: 0.075 * g,
      type: 'sine',
      env: { attack: 0.006, decay: 0.12, sustain: 0.28, release: 0.2 },
      pan: 0.18 - i * 0.07,
    });
  });
  tone(rt, t + 0.46, {
    freq: 1174.66 * p,
    dur: 0.9,
    gain: 0.062 * g,
    type: 'sine',
    env: { attack: 0.006, decay: 0.32, sustain: 0.12, release: 0.36 },
    pan: 0.3,
  });
  tone(rt, t + 0.5, {
    freq: 1760 * p,
    dur: 0.7,
    gain: 0.035 * g,
    type: 'sine',
    env: { attack: 0.008, decay: 0.24, sustain: 0.08, release: 0.28 },
    pan: -0.28,
  });
  tone(rt, t, {
    freq: 146.83 * p,
    dur: 1.05,
    gain: 0.15 * g,
    type: 'triangle',
    filters: [{ type: 'lowpass', freq: 1050 }],
    env: { attack: 0.14, decay: 0.24, sustain: 0.62, release: 0.36 },
  });
  tone(rt, t, {
    freq: 220 * p,
    dur: 1.05,
    gain: 0.1 * g,
    type: 'triangle',
    filters: [{ type: 'lowpass', freq: 1250 }],
    env: { attack: 0.16, decay: 0.24, sustain: 0.6, release: 0.36 },
  });
  tone(rt, t, {
    freq: 74 * p,
    dur: 0.3,
    gain: 0.25 * g,
    type: 'sine',
    filters: [{ type: 'lowpass', freq: 170 }],
    env: { attack: 0.006, decay: 0.1, sustain: 0.12, release: 0.1 },
  });
};

/** Event alert: four-beep two-tone field-radio klaxon with squelch and thud. */
const buildEventAlert: SfxBuilder = (rt, t, g, p) => {
  const beeps: Array<[number, number, number]> = [
    [0, 880, 0.13],
    [0.17, 660, 0.13],
    [0.34, 880, 0.13],
    [0.51, 660, 0.2],
  ];
  for (const [off, f, dur] of beeps) {
    tone(rt, t + off, {
      freq: f * p,
      dur,
      gain: 0.21 * g,
      type: 'square',
      filters: [
        { type: 'lowpass', freq: 2400, q: 0.9 },
        { type: 'highpass', freq: 380 },
      ],
      env: { attack: 0.005, decay: 0.03, sustain: 0.74, release: 0.03 },
      pan: off === 0 || off === 0.34 ? -0.12 : 0.12,
    });
    tone(rt, t + off, {
      freq: f * 2 * p,
      dur: dur * 0.9,
      gain: 0.045 * g,
      type: 'sine',
      env: { attack: 0.004, decay: 0.03, sustain: 0.5, release: 0.03 },
      pan: 0.08,
    });
  }
  noise(rt, t, {
    dur: 0.78,
    gain: 0.065 * g,
    color: 'white',
    filters: [
      { type: 'bandpass', freq: 1900 * p, q: 1.4 },
      { type: 'highpass', freq: 700 },
    ],
    env: { attack: 0.01, decay: 0.1, sustain: 0.42, release: 0.16 },
    pan: 0.06,
  });
  tone(rt, t, {
    freq: 90 * p,
    glideTo: 56 * p,
    glideTime: 0.12,
    dur: 0.26,
    gain: 0.27 * g,
    type: 'sine',
    filters: [{ type: 'lowpass', freq: 200 }],
    env: { attack: 0.006, decay: 0.1, sustain: 0.14, release: 0.12 },
  });
  tone(rt, t + 0.51, {
    freq: 80 * p,
    glideTo: 50 * p,
    glideTime: 0.14,
    dur: 0.3,
    gain: 0.24 * g,
    type: 'sine',
    filters: [{ type: 'lowpass', freq: 190 }],
    env: { attack: 0.006, decay: 0.12, sustain: 0.12, release: 0.14 },
  });
  noise(rt, t + 0.76, {
    dur: 0.08,
    gain: 0.13 * g,
    color: 'white',
    filters: [{ type: 'bandpass', freq: 2600 * p, q: 2.0 }],
    env: { attack: 0.002, decay: 0.02, sustain: 0.1, release: 0.04 },
    pan: 0.14,
  });
};

/** Supply drop: approaching rotor wash, chute hiss, crate thump, beacon ping. */
const buildSupplyDrop: SfxBuilder = (rt, t, g, p) => {
  noise(rt, t, {
    dur: 1.0,
    gain: 0.28 * g,
    color: 'brown',
    filters: [
      { type: 'lowpass', freq: 220, q: 0.8 },
      { type: 'bandpass', freq: 320 * p, q: 0.7 },
    ],
    env: { attack: 0.42, decay: 0.2, sustain: 0.55, release: 0.25 },
    lfo: { rate: 9.5, depth: 0.32 },
    pan: { from: -0.42, to: 0.14 },
  });
  noise(rt, t + 0.1, {
    dur: 0.85,
    gain: 0.18 * g,
    color: 'white',
    filters: [
      { type: 'bandpass', freq: 900 * p, q: 0.8, endFreq: 1500 * p, endTime: 0.8 },
      { type: 'lowpass', freq: 3600 },
    ],
    env: { attack: 0.35, decay: 0.16, sustain: 0.42, release: 0.2 },
    pan: { from: -0.3, to: 0.22 },
  });
  // Crate hits the ground at ~0.82s.
  tone(rt, t + 0.82, {
    freq: 112 * p,
    glideTo: 44 * p,
    glideTime: 0.1,
    dur: 0.36,
    gain: 0.68 * g,
    type: 'sine',
    filters: [{ type: 'lowpass', freq: 230 }],
    env: { attack: 0.004, decay: 0.1, sustain: 0.16, release: 0.16 },
  });
  noise(rt, t + 0.82, {
    dur: 0.24,
    gain: 0.42 * g,
    color: 'brown',
    filters: [{ type: 'lowpass', freq: 520 }],
    env: { attack: 0.003, decay: 0.08, sustain: 0.1, release: 0.12 },
  });
  metalClank(rt, t + 0.86, 380 * p, 0.22 * g, { decay: 0.18, pan: 0.14, bright: 1800 });
  // Beacon pings after landing.
  tone(rt, t + 1.02, {
    freq: 1318.51 * p,
    dur: 0.36,
    gain: 0.13 * g,
    type: 'sine',
    env: { attack: 0.008, decay: 0.14, sustain: 0.1, release: 0.18 },
    pan: 0.24,
  });
  tone(rt, t + 1.18, {
    freq: 1760 * p,
    dur: 0.42,
    gain: 0.1 * g,
    type: 'sine',
    env: { attack: 0.008, decay: 0.16, sustain: 0.08, release: 0.2 },
    pan: -0.2,
  });
};

/** Splinter: dry crisp crack plus a chatter of tiny splinters. */
const buildSplinter: SfxBuilder = (rt, t, g, p) => {
  noise(rt, t, {
    dur: 0.07,
    gain: 0.62 * g,
    color: 'white',
    filters: [
      { type: 'bandpass', freq: 2400 * p, q: 1.4 },
      { type: 'highpass', freq: 900 },
    ],
    env: { attack: 0.001, decay: 0.024, sustain: 0.05, release: 0.04 },
    pan: -0.04,
  });
  tone(rt, t, {
    freq: 780 * p,
    glideTo: 420 * p,
    glideTime: 0.025,
    dur: 0.07,
    gain: 0.3 * g,
    type: 'triangle',
    filters: [{ type: 'bandpass', freq: 950 * p, q: 2.4 }],
    env: { attack: 0.001, decay: 0.028, sustain: 0.03, release: 0.03 },
  });
  for (let i = 0; i < 5; i++) {
    const off = 0.035 + i * 0.032 + Math.random() * 0.014;
    noise(rt, t + off, {
      dur: 0.045,
      gain: (0.22 - i * 0.028) * g,
      color: 'white',
      filters: [{ type: 'bandpass', freq: (1700 + i * 420) * p, q: 2.6 }],
      env: { attack: 0.001, decay: 0.015, sustain: 0.03, release: 0.025 },
      pan: i % 2 === 0 ? 0.22 : -0.2,
    });
  }
  noise(rt, t + 0.2, {
    dur: 0.2,
    gain: 0.09 * g,
    color: 'pink',
    filters: [{ type: 'bandpass', freq: 2800 * p, q: 1.2 }],
    env: { attack: 0.02, decay: 0.08, sustain: 0.06, release: 0.09 },
    pan: 0.18,
  });
};

/** Wooden barrier break: main snap, cascading breaks, debris clatter, settle. */
const buildWoodBreak: SfxBuilder = (rt, t, g, p) => {
  noise(rt, t, {
    dur: 0.12,
    gain: 0.62 * g,
    color: 'white',
    filters: [
      { type: 'bandpass', freq: 1500 * p, q: 0.8 },
      { type: 'lowpass', freq: 6500 },
    ],
    env: { attack: 0.001, decay: 0.035, sustain: 0.12, release: 0.08 },
    pan: -0.06,
  });
  tone(rt, t, {
    freq: 190 * p,
    glideTo: 72 * p,
    glideTime: 0.09,
    dur: 0.26,
    gain: 0.5 * g,
    type: 'sine',
    filters: [{ type: 'lowpass', freq: 360 }],
    env: { attack: 0.003, decay: 0.09, sustain: 0.16, release: 0.12 },
  });
  tone(rt, t + 0.004, {
    freq: 430 * p,
    glideTo: 220 * p,
    glideTime: 0.06,
    dur: 0.2,
    gain: 0.22 * g,
    type: 'triangle',
    filters: [{ type: 'bandpass', freq: 620 * p, q: 1.8 }],
    env: { attack: 0.002, decay: 0.07, sustain: 0.1, release: 0.1 },
    pan: -0.12,
  });
  // Cascading breaks down the middle of the timber.
  const snaps: Array<{ dt: number; f: number; gain: number; pan: number }> = [
    { dt: 0.09, f: 1900, gain: 0.36, pan: 0.18 },
    { dt: 0.17, f: 2600, gain: 0.29, pan: -0.22 },
    { dt: 0.26, f: 1300, gain: 0.24, pan: 0.1 },
    { dt: 0.36, f: 3200, gain: 0.18, pan: -0.12 },
    { dt: 0.46, f: 2100, gain: 0.14, pan: 0.24 },
  ];
  for (const s of snaps) {
    noise(rt, t + s.dt, {
      dur: 0.07,
      gain: s.gain * g,
      color: 'white',
      filters: [
        { type: 'bandpass', freq: s.f * p, q: 2.2 },
        { type: 'lowpass', freq: 7000 },
      ],
      env: { attack: 0.001, decay: 0.02, sustain: 0.06, release: 0.04 },
      pan: s.pan,
    });
    tone(rt, t + s.dt, {
      freq: s.f * 0.34 * p,
      glideTo: s.f * 0.2 * p,
      glideTime: 0.04,
      dur: 0.09,
      gain: s.gain * 0.35 * g,
      type: 'triangle',
      filters: [{ type: 'bandpass', freq: s.f * 0.5 * p, q: 2.2 }],
      env: { attack: 0.001, decay: 0.03, sustain: 0.04, release: 0.04 },
      pan: -s.pan,
    });
  }
  // Debris clatter.
  for (let i = 0; i < 6; i++) {
    const off = 0.42 + i * 0.055 + Math.random() * 0.02;
    noise(rt, t + off, {
      dur: 0.07,
      gain: (0.12 - i * 0.012) * g,
      color: 'pink',
      filters: [{ type: 'bandpass', freq: (1400 + i * 260) * p, q: 1.6 }],
      env: { attack: 0.002, decay: 0.025, sustain: 0.03, release: 0.04 },
      pan: i % 2 === 0 ? 0.28 : -0.26,
    });
  }
  // Low settling thud of the fallen piece.
  tone(rt, t + 0.5, {
    freq: 82 * p,
    glideTo: 46 * p,
    glideTime: 0.1,
    dur: 0.24,
    gain: 0.24 * g,
    type: 'sine',
    filters: [{ type: 'lowpass', freq: 180 }],
    env: { attack: 0.006, decay: 0.08, sustain: 0.08, release: 0.1 },
    pan: 0.06,
  });
};

export const SFX_BUILDERS: Record<SfxName, SfxBuilder> = {
  ui_click: buildUiClick,
  ui_back: buildUiBack,
  ui_confirm: buildUiConfirm,
  step: buildStep,
  dodge: buildDodge,
  hit: buildHit,
  hurt: buildHurt,
  roar_trex: buildRoarTrex,
  roar_raptor: buildRoarRaptor,
  bark_dilo: buildBarkDilo,
  spit: buildSpit,
  stampede: buildStampede,
  skill_grant: buildSkillGrant,
  skill_sattler: buildSkillSattler,
  skill_malcolm: buildSkillMalcolm,
  skill_muldoon: buildSkillMuldoon,
  trap: buildTrap,
  flare: buildFlare,
  tranq: buildTranq,
  hammer: buildHammer,
  zap: buildZap,
  pickup: buildPickup,
  archive: buildArchive,
  checkpoint: buildCheckpoint,
  radio: buildRadio,
  alarm: buildAlarm,
  thunder: buildThunder,
  boat: buildBoat,
  fail: buildFail,
  personal_done: buildPersonalDone,
  heartbeat: buildHeartbeat,
  /* v2.0 realistic-leaning effects */
  gun_pistol: buildGunPistol,
  gun_shotgun: buildGunShotgun,
  gun_rifle: buildGunRifle,
  gun_tranq: buildGunTranq,
  gun_flare: buildGunFlare,
  reload: buildReload,
  dry_fire: buildDryFire,
  shell_drop: buildShellDrop,
  hit_flesh: buildHitFlesh,
  dino_hurt: buildDinoHurt,
  dino_death: buildDinoDeath,
  dino_limp: buildDinoLimp,
  body_fall: buildBodyFall,
  explosion: buildExplosion,
  pickup_weapon: buildPickupWeapon,
  pickup_ammo: buildPickupAmmo,
  pickup_item: buildPickupItem,
  craft: buildCraft,
  upgrade: buildUpgrade,
  save: buildSave,
  quest: buildQuest,
  event_alert: buildEventAlert,
  supply_drop: buildSupplyDrop,
  splinter: buildSplinter,
  wood_break: buildWoodBreak,
};

/** Defensive helper: guard against bad runtime input from untyped callers. */
export function normalizeSfxOptions(opts?: { volume?: number; rate?: number }): { volume: number; rate: number } {
  const v = opts?.volume;
  const r = opts?.rate;
  return {
    volume: clamp(typeof v === 'number' && Number.isFinite(v) ? v : 1, 0, 1.5),
    rate: clamp(typeof r === 'number' && Number.isFinite(r) ? r : 1, 0.5, 2),
  };
}
