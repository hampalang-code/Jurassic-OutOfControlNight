/**
 * Public contract for the original WebAudio soundscape.
 *
 * The songbook, sound effects and ambience are synthesised at runtime with
 * oscillators, noise buffers, filters and envelopes. There are no samples,
 * no network requests and no quotations of existing film scores.
 */

export type MusicMood =
  | 'silence'
  | 'title'
  | 'select'
  | 'jungle'
  | 'chase'
  | 'interior'
  | 'climax'
  | 'ending';

export type MoodId = Exclude<MusicMood, 'silence'>;

export type SfxName =
  | 'ui_click'
  | 'ui_back'
  | 'ui_confirm'
  | 'step'
  | 'dodge'
  | 'hit'
  | 'hurt'
  | 'roar_trex'
  | 'roar_raptor'
  | 'bark_dilo'
  | 'spit'
  | 'stampede'
  | 'skill_grant'
  | 'skill_sattler'
  | 'skill_malcolm'
  | 'skill_muldoon'
  | 'trap'
  | 'flare'
  | 'tranq'
  | 'hammer'
  | 'zap'
  | 'pickup'
  | 'archive'
  | 'checkpoint'
  | 'radio'
  | 'alarm'
  | 'thunder'
  | 'boat'
  | 'fail'
  | 'personal_done'
  | 'heartbeat';

export interface SfxOptions {
  /** Linear gain multiplier, clamped to 0..1.5. Defaults to 1. */
  volume?: number;
  /** Pitch multiplier, clamped to 0.5..2. Defaults to 1. */
  rate?: number;
}

export interface AudioEngine {
  /** Must be called from a user gesture at least once (iOS/Safari). */
  unlock(): Promise<void>;
  setMuted(muted: boolean): void;
  setVolume(volume: number): void;
  getMuted(): boolean;
  getVolume(): number;
  setMusic(mood: MusicMood): void;
  /** 0 = dry, 1 = heavy tropical storm. */
  setRain(intensity: number): void;
  playSfx(name: SfxName, opts?: SfxOptions): void;
  stopAll(): void;
}

export interface MeterSnapshot {
  /** Post-compressor RMS (linear, 0..1). */
  rms: number;
  /** Post-compressor peak (linear, 0..1). */
  peak: number;
  /** Spectral centroid of the current output in Hz. */
  centroidHz: number;
}

export interface AudioDebugSnapshot {
  supported: boolean;
  ctxState: string;
  unlocked: boolean;
  hidden: boolean;
  muted: boolean;
  volume: number;
  masterGain: number;
  desiredMood: MusicMood;
  activeMoods: MusicMood[];
  schedulerRunning: boolean;
  desiredRain: number;
  rainActive: boolean;
  voices: {
    live: number;
    music: number;
    sfx: number;
    rain: number;
    peak: number;
    created: number;
    ended: number;
  };
  sfx: {
    played: number;
    skippedCooldown: number;
    skippedLimit: number;
    skippedUnavailable: number;
    last: SfxName | null;
    lastAt: number;
  };
  meter: MeterSnapshot;
  /** Active SFX throttle leases (cooldown/concurrency slots in use). */
  activeSfxLeases: number;
  lastError: string | null;
}

/**
 * The engine returned by createAudioEngine(). The contract surface is
 * AudioEngine; `debug()` is an additive introspection hook used by the
 * soundscape preview page and QA (not required by gameplay code).
 */
export interface SoundscapeEngine extends AudioEngine {
  debug(): AudioDebugSnapshot;
}
