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
  | 'ending'
  // v2.0 realistic survival moods (all original, built on the same motif):
  | 'day'
  | 'night'
  | 'safehouse'
  | 'boss'
  | 'dawn';

export type MoodId = Exclude<MusicMood, 'silence'>;

export type SfxName =
  // v1 soundscape (31, unchanged names/semantics)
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
  | 'heartbeat'
  // v2.0 realistic-leaning additions (25)
  | 'gun_pistol'
  | 'gun_shotgun'
  | 'gun_rifle'
  | 'gun_tranq'
  | 'gun_flare'
  | 'reload'
  | 'dry_fire'
  | 'shell_drop'
  | 'hit_flesh'
  | 'dino_hurt'
  | 'dino_death'
  | 'dino_limp'
  | 'body_fall'
  | 'explosion'
  | 'pickup_weapon'
  | 'pickup_ammo'
  | 'pickup_item'
  | 'craft'
  | 'upgrade'
  | 'save'
  | 'quest'
  | 'event_alert'
  | 'supply_drop'
  | 'splinter'
  | 'wood_break';

export interface SfxOptions {
  /** Linear gain multiplier, clamped to 0..1.5. Defaults to 1. */
  volume?: number;
  /** Pitch multiplier, clamped to 0.5..2. Defaults to 1. */
  rate?: number;
}

export interface VoiceOptions {
  /** Force the light radio filter chain on/off. Defaults to clip.radio. */
  radio?: boolean;
  /** Linear clip gain multiplier, clamped to 0..1.5. Defaults to 1. */
  volume?: number;
}

/** Called with (true, key) when a voice clip starts and (false, key) when it ends/stops/fails. */
export type VoiceListener = (playing: boolean, key: string | null) => void;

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

  /* ------------------------- voice-over ------------------------- */
  /** True when the browser supports WebAudio and the voice manifest has clips. */
  voiceSupported(): boolean;
  /** Master switch for narration; disabling stops the current clip and blocks playVoice. */
  setVoiceEnabled(enabled: boolean): void;
  getVoiceEnabled(): boolean;
  /** Fetch + decode clips into the cache, deduplicated. Always resolves (never rejects). */
  preloadVoice(keys: string[]): Promise<void>;
  /**
   * Play a manifest clip. Returns false when disabled/unsupported/muted/volume 0,
   * hidden, key unknown, or no AudioContext can be started for this gesture.
   * A pending earlier play is cancelled (generation token) before starting.
   */
  playVoice(key: string, opts?: VoiceOptions): boolean;
  /** Idempotent: cuts the current/pending clip, restores music duck and notifies the listener. */
  stopVoice(): void;
  isVoicePlaying(): boolean;
  getVoiceKey(): string | null;
  /** Single listener for voice start/stop events; pass null to remove. */
  setVoiceListener(cb: VoiceListener | null): void;
}

export interface MeterSnapshot {
  /** Post-compressor RMS (linear, 0..1). */
  rms: number;
  /** Post-compressor peak (linear, 0..1). */
  peak: number;
  /** Spectral centroid of the current output in Hz. */
  centroidHz: number;
}

export interface VoiceDebugSnapshot {
  enabled: boolean;
  playing: boolean;
  key: string | null;
  /** Decoded AudioBuffers currently cached. */
  loaded: number;
  /** Distinct clip keys currently being fetched/decoded. */
  pending: number;
  /** Distinct clip keys whose last load attempt failed. */
  failed: number;
  /** Whether the music bus is currently ducked for narration. */
  ducked: boolean;
  lastError: string | null;
  /* -------- additive diagnostics (useful for preview / QA) -------- */
  supported: boolean;
  /** Number of clips in the voice manifest. */
  manifest: number;
  /** Filter mode of the current session (true = radio chain), or null when idle. */
  radio: boolean | null;
  /** Raw fetched clips waiting for an AudioContext to decode (pre-gesture preload). */
  prefetched: number;
  /** Current musicBus gain (linear). */
  musicBus: number;
  /** Unducked musicBus gain. */
  musicBusBase: number;
  /** Music duck multiplier target: 1 when idle, 0.48 while narration plays. */
  musicDuck: number;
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
  /** Voice-over playback / cache / duck state. */
  voice: VoiceDebugSnapshot;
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
