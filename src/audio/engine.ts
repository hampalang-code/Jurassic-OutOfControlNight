/**
 * Engine orchestration: AudioContext lifecycle, master chain (gain ->
 * DynamicsCompressor -> analyser -> destination), buses, music crossfades,
 * rain bed, SFX gating, voice-over playback (see ./voice.ts), visibility
 * pausing and silent degradation.
 *
 * Design goals:
 *  - Every public method is safe to call at any time (before unlock, while
 *    muted, before the context exists, in the background) and never throws.
 *  - stopAll() and page-hide tear down schedulers/timers and free voices;
 *    the engine can be started again by any later setMusic / setRain / SFX.
 *  - All state changes requested before unlock are remembered and applied
 *    once the context is running from a user gesture.
 */
import {
  MUSIC_MOODS,
  SFX_POLICY,
  SfxGate,
  clamp01,
  clampVolume,
  masterGainFor,
} from './core';
import { NoiseBank, VoiceManager, rampParam } from './dsp';
import { MoodPlayer } from './music';
import { RainPlayer } from './rain';
import { SFX_BUILDERS, normalizeSfxOptions } from './sfx';
import { VoiceController, type VoiceHost } from './voice';
import type {
  AudioDebugSnapshot,
  MeterSnapshot,
  MoodId,
  MusicMood,
  SfxName,
  SfxOptions,
  SoundscapeEngine,
  VoiceDebugSnapshot,
  VoiceListener,
  VoiceOptions,
} from './types';

/* Bus trims (pre-master, pre-compressor). Tuned with the preview audit. */
const MUSIC_BUS_TRIM = 0.68;
const SFX_BUS_TRIM = 0.72;
const RAIN_BUS_TRIM = 0.6;
/** Voice bus trim: narration must sit clearly above music (master has a compressor). */
const VOICE_BUS_TRIM = 0.95;
/** Music-bus multiplier while a voice clip is playing (~-6.4dB, i.e. ~0.48x). */
const MUSIC_DUCK_FACTOR = 0.48;

const DEFAULT_VOLUME = 0.8;
const MASTER_GLIDE_SECONDS = 0.12;
const VISIBILITY_SUSPEND_DELAY_MS = 200;

interface Runtime {
  ctx: AudioContext;
  master: GainNode;
  compressor: DynamicsCompressorNode;
  analyser: AnalyserNode;
  musicBus: GainNode;
  rainBus: GainNode;
  sfxBus: GainNode;
  voiceBus: GainNode;
  noise: NoiseBank;
  sfxVm: VoiceManager;
  rain: RainPlayer;
}

interface SfxStats {
  played: number;
  skippedCooldown: number;
  skippedLimit: number;
  skippedUnavailable: number;
  last: SfxName | null;
  lastAt: number;
}

function wallNow(): number {
  if (typeof performance !== 'undefined' && typeof performance.now === 'function') return performance.now();
  return Date.now();
}

function userActivationKnown(): boolean {
  try {
    return typeof navigator !== 'undefined' && 'userActivation' in navigator;
  } catch {
    return false;
  }
}

/**
 * True while the page has transient user activation (a click/key/touch
 * gesture). Used to avoid queueing sounds or creating a context outside a
 * gesture, which would otherwise leave a pending resume() and stale voices.
 */
function userActivationActive(): boolean {
  try {
    const ua = (navigator as Navigator & { userActivation?: { isActive?: boolean } }).userActivation;
    return !!ua && ua.isActive === true;
  } catch {
    return false;
  }
}

function hasAudioConstructor(): boolean {
  try {
    if (typeof window === 'undefined') return false;
    const w = window as typeof window & { webkitAudioContext?: unknown };
    return typeof w.AudioContext === 'function' || typeof w.webkitAudioContext === 'function';
  } catch {
    return false;
  }
}

function round4(value: number): number {
  return Math.round(value * 10000) / 10000;
}

function measure(analyser: AnalyserNode, ctx: AudioContext): MeterSnapshot {
  const time = new Float32Array(analyser.fftSize);
  analyser.getFloatTimeDomainData(time);
  let sum = 0;
  let peak = 0;
  for (let i = 0; i < time.length; i++) {
    const v = time[i];
    sum += v * v;
    const a = v < 0 ? -v : v;
    if (a > peak) peak = a;
  }
  const rms = Math.sqrt(sum / time.length);
  const bins = new Float32Array(analyser.frequencyBinCount);
  analyser.getFloatFrequencyData(bins);
  const nyquist = ctx.sampleRate / 2;
  let num = 0;
  let den = 0;
  for (let i = 1; i < bins.length; i++) {
    const db = bins[i];
    if (!Number.isFinite(db) || db < -96) continue;
    const mag = Math.pow(10, db / 20);
    num += (i / bins.length) * nyquist * mag;
    den += mag;
  }
  return {
    rms: round4(rms),
    peak: round4(peak),
    centroidHz: den > 0 ? Math.round(num / den) : 0,
  };
}

/**
 * Create the soundscape engine. The returned object satisfies the public
 * AudioEngine contract plus a `debug()` introspection hook.
 */
export function createSoundscapeEngine(): SoundscapeEngine {
  let supported = typeof window !== 'undefined' && typeof document !== 'undefined';
  let runtime: Runtime | null = null;
  let unlocked = false;
  let unlocking = false;
  let muted = false;
  let volume = DEFAULT_VOLUME;
  let hidden = typeof document !== 'undefined' ? document.visibilityState === 'hidden' : false;
  let desiredMood: MusicMood = 'silence';
  let desiredRain = 0;
  let lastError: string | null = null;

  let activePlayer: MoodPlayer | null = null;
  const fadingPlayers = new Set<MoodPlayer>();
  let retiredCreated = 0;
  let retiredEnded = 0;
  let peakLive = 0;

  const gate = new SfxGate();
  let meter: MeterSnapshot = { rms: 0, peak: 0, centroidHz: 0 };
  const sfxStats: SfxStats = {
    played: 0,
    skippedCooldown: 0,
    skippedLimit: 0,
    skippedUnavailable: 0,
    last: null,
    lastAt: 0,
  };

  let suspendTimer: ReturnType<typeof setTimeout> | null = null;
  let autoUnlockHandlers: Array<{ type: string; fn: EventListener }> = [];
  let visibilityInstalled = false;
  let musicDucked = false;
  let duckWatchdog: ReturnType<typeof setTimeout> | null = null;

  /* Voice-over controller (clips from ./voice-manifest, playback in ./voice.ts). */
  const voiceHost: VoiceHost = {
    browserSupported: () => supported && hasAudioConstructor(),
    getContext: () => (runtime ? runtime.ctx : null),
    getVoiceBus: () => (runtime ? runtime.voiceBus : null),
    requestUnlock: () => {
      void unlock();
    },
    isHidden: () => hidden,
    userActivationActive,
    userActivationKnown,
    isUnlocking: () => unlocking,
    isMasterAudible: () => !muted && volume > 0,
    setMusicDucked: (ducked: boolean) => applyMusicDuck(ducked),
    noteError: (message: string) => {
      lastError = message.slice(0, 220);
    },
  };
  const voice = new VoiceController(voiceHost);

  function noteError(err: unknown): void {
    try {
      const msg = err instanceof Error ? err.message : String(err);
      lastError = msg.slice(0, 220);
    } catch {
      lastError = 'unknown error';
    }
  }

  function isMood(value: unknown): value is MusicMood {
    return typeof value === 'string' && (MUSIC_MOODS as readonly string[]).includes(value);
  }

  /* ---------------- runtime / master chain ---------------- */

  function ensureRuntime(): Runtime | null {
    if (runtime) return runtime;
    if (!supported || typeof window === 'undefined') return null;
    try {
      const w = window as typeof window & { webkitAudioContext?: typeof AudioContext };
      const Ctor: typeof AudioContext | undefined = w.AudioContext ?? w.webkitAudioContext;
      if (!Ctor) {
        supported = false;
        return null;
      }
      let ctx: AudioContext;
      try {
        ctx = new Ctor({ latencyHint: 'interactive' });
      } catch {
        ctx = new Ctor();
      }

      // Master chain: buses -> gain -> compressor -> analyser -> output.
      // The compressor is the anti-clipping safety net; the gain is the
      // smoothed user-volume / mute control.
      const master = ctx.createGain();
      master.gain.value = 0;
      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.value = -16;
      compressor.knee.value = 20;
      compressor.ratio.value = 4.5;
      compressor.attack.value = 0.004;
      compressor.release.value = 0.24;
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 2048;
      analyser.smoothingTimeConstant = 0.45;
      analyser.minDecibels = -96;
      analyser.maxDecibels = -6;

      master.connect(compressor);
      compressor.connect(analyser);
      analyser.connect(ctx.destination);

      const musicBus = ctx.createGain();
      musicBus.gain.value = MUSIC_BUS_TRIM;
      musicBus.connect(master);
      const rainBus = ctx.createGain();
      rainBus.gain.value = RAIN_BUS_TRIM;
      rainBus.connect(master);
      const sfxBus = ctx.createGain();
      sfxBus.gain.value = SFX_BUS_TRIM;
      sfxBus.connect(master);
      const voiceBus = ctx.createGain();
      voiceBus.gain.value = VOICE_BUS_TRIM;
      voiceBus.connect(master);

      const noise = new NoiseBank(ctx);
      const sfxVm = new VoiceManager(ctx);
      const rain = new RainPlayer(ctx, noise, rainBus);

      const rt: Runtime = { ctx, master, compressor, analyser, musicBus, rainBus, sfxBus, voiceBus, noise, sfxVm, rain };
      runtime = rt;

      // Decode any clips that were preloaded as raw bytes before a gesture.
      try {
        voice.onRuntimeReady();
      } catch (err) {
        noteError(err);
      }

      // Fade the master in from silence so the first unlock does not pop.
      try {
        const now = ctx.currentTime;
        const target = muted ? 0 : masterGainFor(volume);
        master.gain.cancelScheduledValues(now);
        master.gain.setValueAtTime(0, now);
        master.gain.linearRampToValueAtTime(target, now + MASTER_GLIDE_SECONDS);
      } catch (err) {
        noteError(err);
      }

      try {
        ctx.addEventListener('statechange', handleStateChange);
      } catch (err) {
        noteError(err);
      }
      return rt;
    } catch (err) {
      noteError(err);
      supported = false;
      return null;
    }
  }

  function applyMaster(seconds = MASTER_GLIDE_SECONDS): void {
    const rt = runtime;
    if (!rt) return;
    try {
      const target = muted ? 0 : masterGainFor(volume);
      rampParam(rt.master.gain, target, rt.ctx.currentTime, seconds);
    } catch (err) {
      noteError(err);
    }
  }

  /**
   * Duck the music bus while narration plays (~0.48x, about -6.4 dB) and
   * restore it afterwards. Only the bus gain moves; per-mood fades are untouched.
   */
  function applyMusicDuck(ducked: boolean): void {
    musicDucked = ducked;
    if (duckWatchdog !== null) {
      clearTimeout(duckWatchdog);
      duckWatchdog = null;
    }
    const rt = runtime;
    if (!rt) return;
    const target = MUSIC_BUS_TRIM * (ducked ? MUSIC_DUCK_FACTOR : 1);
    const duration = ducked ? 0.12 : 0.3;
    try {
      rampParam(rt.musicBus.gain, target, rt.ctx.currentTime, duration);
    } catch (err) {
      noteError(err);
    }
    // Chromium may stop advancing a GainNode's AudioParam automation while the
    // node has no audible input (e.g. stopAll stops the music during the
    // restore ramp, or narration runs over silence). A wall-clock watchdog
    // snaps the bus to the exact target if the ramp did not finish, so the
    // music duck is ALWAYS restored — including after stopAll / hidden / errors.
    const expected = ducked;
    duckWatchdog = setTimeout(() => {
      duckWatchdog = null;
      try {
        if (musicDucked !== expected) return;
        const current = runtime;
        if (!current) return;
        const param = current.musicBus.gain;
        if (Math.abs(param.value - target) > 0.01) {
          param.cancelScheduledValues(0);
          param.value = target;
        }
      } catch (err) {
        noteError(err);
      }
    }, Math.round((duration + 0.2) * 1000));
  }

  function handleStateChange(): void {
    try {
      const rt = runtime;
      if (!rt) return;
      if (rt.ctx.state === 'running') {
        unlocked = true;
        if (!hidden) applyDesiredAudio();
      }
    } catch (err) {
      noteError(err);
    }
  }

  /* ---------------- music lifecycle ---------------- */

  function handlePlayerStopped(player: MoodPlayer): void {
    try {
      fadingPlayers.delete(player);
      if (activePlayer === player) activePlayer = null;
      retiredCreated += player.vm.created;
      retiredEnded += player.vm.ended;
    } catch (err) {
      noteError(err);
    }
  }

  function stopActiveMood(fadeOverride?: number, immediate = false): void {
    const player = activePlayer;
    if (!player) return;
    activePlayer = null;
    if (immediate) {
      player.disposeNow();
      return;
    }
    fadingPlayers.add(player);
    player.stop(fadeOverride);
  }

  /**
   * Stop the active mood with a very short fade (no click) and immediately
   * dispose any older players that are already mid-crossfade.
   */
  function stopMoodsQuick(fade: number): void {
    const player = activePlayer;
    activePlayer = null;
    const alreadyFading = [...fadingPlayers];
    if (player) {
      fadingPlayers.add(player);
      player.stop(fade);
    }
    for (const fading of alreadyFading) fading.disposeNow();
  }

  function switchMood(mood: MoodId): void {
    const rt = runtime;
    if (!rt || hidden || rt.ctx.state !== 'running') return;
    if (activePlayer && activePlayer.mood === mood && !activePlayer.isStopping) return;
    // Old player gets its own fadeOut; the new one fades in immediately.
    stopActiveMood();
    try {
      const player = new MoodPlayer(
        { ctx: rt.ctx, noise: rt.noise, musicBus: rt.musicBus },
        mood,
        { onStopped: handlePlayerStopped },
      );
      activePlayer = player;
      player.start();
    } catch (err) {
      noteError(err);
      activePlayer = null;
    }
  }

  function applyDesiredAudio(): void {
    const rt = runtime;
    if (!rt || hidden || rt.ctx.state !== 'running') return;
    try {
      if (desiredMood === 'silence') {
        stopActiveMood();
      } else if (!activePlayer || activePlayer.mood !== desiredMood || activePlayer.isStopping) {
        switchMood(desiredMood);
      }
      if (desiredRain > 0.001) {
        rt.rain.setIntensity(desiredRain);
      } else if (rt.rain.isActive || rt.rain.isStopping) {
        rt.rain.stopNow(0.35);
      }
    } catch (err) {
      noteError(err);
    }
  }

  /* ---------------- visibility ---------------- */

  function handleHidden(): void {
    try {
      if (hidden) return;
      hidden = true;
      if (suspendTimer !== null) {
        clearTimeout(suspendTimer);
        suspendTimer = null;
      }
      // Voice first: cuts any narration/pending load, restores the music duck
      // and notifies listener(false, key) before the context suspends.
      try {
        voice.stop();
      } catch (err) {
        noteError(err);
      }
      const rt = runtime;
      if (!rt) return;
      // Stop music scheduling & free voices; keep desiredMood/desiredRain so
      // returning to the tab rebuilds the same soundscape. Short fades avoid
      // clicks while still finishing before the context suspends.
      stopMoodsQuick(0.06);
      rt.rain.stopNow(0.08);
      rt.sfxVm.stopByTag('sfx', 0.05);
      gate.reset();
      suspendTimer = setTimeout(() => {
        suspendTimer = null;
        try {
          const current = runtime;
          if (hidden && current && current.ctx.state === 'running') {
            void current.ctx.suspend().catch(noteError);
          }
        } catch (err) {
          noteError(err);
        }
      }, VISIBILITY_SUSPEND_DELAY_MS);
    } catch (err) {
      noteError(err);
    }
  }

  function handleVisible(): void {
    try {
      if (!hidden) {
        // pageshow can fire without a preceding visibilitychange; still make
        // sure pending music/rain is running.
        const rt = runtime;
        if (rt && rt.ctx.state === 'running') applyDesiredAudio();
        return;
      }
      hidden = false;
      if (suspendTimer !== null) {
        clearTimeout(suspendTimer);
        suspendTimer = null;
      }
      const rt = runtime;
      if (!rt) return;
      if (rt.ctx.state === 'suspended') {
        void rt.ctx
          .resume()
          .then(() => {
            try {
              if (hidden) return;
              unlocked = true;
              applyDesiredAudio();
            } catch (err) {
              noteError(err);
            }
          })
          .catch(noteError);
      } else if (rt.ctx.state === 'running') {
        unlocked = true;
        applyDesiredAudio();
      }
    } catch (err) {
      noteError(err);
    }
  }

  function installVisibility(): void {
    if (visibilityInstalled || typeof document === 'undefined' || typeof window === 'undefined') return;
    visibilityInstalled = true;
    try {
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'hidden') handleHidden();
        else handleVisible();
      });
      window.addEventListener('pagehide', () => handleHidden());
      window.addEventListener('pageshow', () => handleVisible());
      hidden = document.visibilityState === 'hidden';
    } catch (err) {
      noteError(err);
    }
  }

  /* ---------------- auto-unlock on first gesture ---------------- */

  function removeAutoUnlock(): void {
    if (typeof window === 'undefined') return;
    for (const { type, fn } of autoUnlockHandlers) {
      try {
        window.removeEventListener(type, fn, { capture: true } as EventListenerOptions);
      } catch {
        /* ignore */
      }
    }
    autoUnlockHandlers = [];
  }

  function installAutoUnlock(): void {
    if (typeof window === 'undefined' || autoUnlockHandlers.length > 0) return;
    try {
      const handler: EventListener = () => {
        void unlock();
      };
      for (const type of ['pointerdown', 'touchstart', 'keydown']) {
        window.addEventListener(type, handler, { capture: true, passive: true });
        autoUnlockHandlers.push({ type, fn: handler });
      }
    } catch (err) {
      noteError(err);
    }
  }

  /* ---------------- public API ---------------- */

  let unlockPromise: Promise<void> | null = null;
  let unlockAttempt = 0;

  function unlock(): Promise<void> {
    const existing = runtime;
    if (existing && existing.ctx.state === 'running' && unlocked && !hidden) {
      // Common case: lead's global gesture handler calls unlock on every key.
      removeAutoUnlock();
      return Promise.resolve();
    }
    // Always start a fresh attempt. A previous resume() called outside a
    // gesture can stay pending forever; a new gesture's resume() unblocks the
    // context, so the newest attempt is the one that reports completion.
    const attempt = ++unlockAttempt;
    unlocking = true;
    const promise = (async () => {
      try {
        if (typeof window === 'undefined' || typeof document === 'undefined') {
          supported = false;
          return;
        }
        installVisibility();
        const rt = ensureRuntime();
        if (!rt) return;
        if (rt.ctx.state !== 'running') {
          try {
            await rt.ctx.resume();
          } catch (err) {
            noteError(err);
          }
        }
        if (attempt !== unlockAttempt) return; // superseded by a newer call
        if (rt.ctx.state !== 'running') {
          // Blocked autoplay or unsupported: stay silent and drop anything that
          // was optimistically queued so it cannot burst later.
          try {
            rt.sfxVm.stopByTag('sfx', 0.02);
          } catch {
            /* ignore */
          }
          gate.reset();
          return;
        }
        unlocked = true;
        removeAutoUnlock();
        if (!hidden) applyDesiredAudio();
      } catch (err) {
        noteError(err);
      } finally {
        if (attempt === unlockAttempt) {
          unlocking = false;
          unlockPromise = null;
        }
      }
    })();
    unlockPromise = promise;
    return promise;
  }

  function setMuted(next: boolean): void {
    try {
      muted = Boolean(next);
      applyMaster();
    } catch (err) {
      noteError(err);
    }
  }

  function setVolume(next: number): void {
    try {
      volume = clampVolume(next);
      applyMaster();
    } catch (err) {
      noteError(err);
    }
  }

  function getMuted(): boolean {
    return muted;
  }

  function getVolume(): number {
    return volume;
  }

  function setMusic(mood: MusicMood): void {
    try {
      const next: MusicMood = isMood(mood) ? mood : 'silence';
      const rt = runtime;
      const sameTarget =
        next === desiredMood &&
        (next === 'silence' ? activePlayer === null : activePlayer !== null && activePlayer.mood === next && !activePlayer.isStopping);
      desiredMood = next;
      if (sameTarget) {
        if (rt && rt.ctx.state === 'running' && !hidden) applyDesiredAudio();
        return;
      }
      if (rt && rt.ctx.state === 'running' && !hidden) {
        if (next === 'silence') stopActiveMood();
        else switchMood(next);
      } else if (rt && rt.ctx.state === 'suspended' && !hidden && next !== 'silence') {
        // If the context was previously unlocked, resume may succeed without
        // a fresh gesture; statechange will apply the desired mood.
        void rt.ctx.resume().catch(noteError);
      }
    } catch (err) {
      noteError(err);
    }
  }

  function setRain(intensity: number): void {
    try {
      const x = clamp01(intensity);
      desiredRain = x;
      const rt = runtime;
      if (!rt || hidden) return;
      if (rt.ctx.state === 'running') {
        rt.rain.setIntensity(x);
      } else if (rt.ctx.state === 'suspended' && x > 0.001) {
        void rt.ctx.resume().catch(noteError);
      }
    } catch (err) {
      noteError(err);
    }
  }

  function playSfx(name: SfxName, opts?: SfxOptions): void {
    try {
      if (hidden) {
        sfxStats.skippedUnavailable += 1;
        return;
      }
      if (muted || volume <= 0) {
        sfxStats.skippedUnavailable += 1;
        return;
      }
      let rt = runtime;
      if (!rt) {
        // First gesture may be handled by a caller that did not call unlock();
        // only create the context when we can see active user activation.
        if (userActivationActive()) {
          void unlock();
          rt = runtime;
        }
        if (!rt) {
          sfxStats.skippedUnavailable += 1;
          return;
        }
      }
      if (rt.ctx.state === 'closed') {
        sfxStats.skippedUnavailable += 1;
        return;
      }
      if (rt.ctx.state !== 'running') {
        // Allow the sound to be scheduled only when the context is about to
        // resume for this gesture (or on browsers without userActivation,
        // where the unlock attempt itself is driven by a gesture listener).
        const canQueue = userActivationActive() || (unlocking && !userActivationKnown());
        if (!canQueue) {
          sfxStats.skippedUnavailable += 1;
          return;
        }
        if (!unlocking) void unlock();
      }
      const builder = SFX_BUILDERS[name];
      const policy = SFX_POLICY[name];
      if (!builder || !policy) {
        sfxStats.skippedUnavailable += 1;
        return;
      }
      const optsN = normalizeSfxOptions(opts);
      if (optsN.volume <= 0) {
        sfxStats.skippedUnavailable += 1;
        return;
      }
      const nowMs = wallNow();
      const acquired = gate.tryAcquire(name, nowMs);
      if (!acquired.ok) {
        if (acquired.reason === 'cooldown') sfxStats.skippedCooldown += 1;
        else sfxStats.skippedLimit += 1;
        return;
      }
      const when = rt.ctx.currentTime + 0.012;
      const gain = policy.gain * optsN.volume;
      builder({ ctx: rt.ctx, vm: rt.sfxVm, noise: rt.noise, dest: rt.sfxBus }, when, gain, optsN.rate);
      sfxStats.played += 1;
      sfxStats.last = name;
      sfxStats.lastAt = Date.now();
    } catch (err) {
      noteError(err);
    }
  }

  /* ---------------- voice-over API ---------------- */

  function voiceSupported(): boolean {
    try {
      return supported && hasAudioConstructor() && voice.manifestSize > 0;
    } catch {
      return false;
    }
  }

  function setVoiceEnabled(enabled: boolean): void {
    try {
      voice.setEnabled(Boolean(enabled));
    } catch (err) {
      noteError(err);
    }
  }

  function getVoiceEnabled(): boolean {
    return voice.isEnabled();
  }

  async function preloadVoice(keys: string[]): Promise<void> {
    try {
      await voice.preload(keys);
    } catch (err) {
      noteError(err);
    }
  }

  function playVoice(key: string, opts?: VoiceOptions): boolean {
    try {
      return voice.play(key, opts);
    } catch (err) {
      noteError(err);
      return false;
    }
  }

  function stopVoice(): void {
    try {
      voice.stop();
    } catch (err) {
      noteError(err);
    }
  }

  function isVoicePlaying(): boolean {
    return voice.isPlaying();
  }

  function getVoiceKey(): string | null {
    return voice.currentKey();
  }

  function setVoiceListener(cb: VoiceListener | null): void {
    try {
      voice.setListener(cb);
    } catch (err) {
      noteError(err);
    }
  }

  function stopAll(): void {
    try {
      desiredMood = 'silence';
      desiredRain = 0;
      if (suspendTimer !== null) {
        clearTimeout(suspendTimer);
        suspendTimer = null;
      }
      // Stop narration (idempotent): restores the music duck & emits listener(false).
      try {
        voice.stop();
      } catch (err) {
        noteError(err);
      }
      stopMoodsQuick(0.07);
      const rt = runtime;
      if (rt) {
        rt.sfxVm.stopByTag('sfx', 0.05);
        rt.rain.stopNow(0.06);
        if (hidden && rt.ctx.state === 'running') {
          void rt.ctx.suspend().catch(noteError);
        }
      }
      gate.reset();
    } catch (err) {
      noteError(err);
    }
  }

  function debug(): AudioDebugSnapshot {
    const rt = runtime;
    let ctxState = 'none';
    let masterGain = 0;
    let musicBusGain = 0;
    let currentMeter: MeterSnapshot = { rms: 0, peak: 0, centroidHz: 0 };
    if (rt) {
      ctxState = rt.ctx.state;
      try {
        masterGain = round4(rt.master.gain.value);
      } catch {
        masterGain = 0;
      }
      try {
        musicBusGain = round4(rt.musicBus.gain.value);
      } catch {
        musicBusGain = 0;
      }
      if (rt.ctx.state === 'running') {
        try {
          currentMeter = measure(rt.analyser, rt.ctx);
        } catch (err) {
          noteError(err);
        }
        try {
          rt.sfxVm.prune(rt.ctx.currentTime);
        } catch {
          /* ignore */
        }
        meter = currentMeter;
      } else {
        currentMeter = { rms: 0, peak: 0, centroidHz: 0 };
      }
    }

    const players: MoodPlayer[] = [];
    if (activePlayer) players.push(activePlayer);
    for (const fading of fadingPlayers) players.push(fading);
    let musicLive = 0;
    let musicCreated = 0;
    let musicEnded = 0;
    for (const player of players) {
      musicLive += player.vm.total;
      musicCreated += player.vm.created;
      musicEnded += player.vm.ended;
    }
    const sfxLive = rt ? rt.sfxVm.total : 0;
    const sfxCreated = rt ? rt.sfxVm.created : 0;
    const sfxEnded = rt ? rt.sfxVm.ended : 0;
    const rainStats = rt ? rt.rain.stats : { live: 0, created: 0, ended: 0 };
    const live = sfxLive + musicLive + rainStats.live;
    if (live > peakLive) peakLive = live;

    let activeSfxLeases = 0;
    try {
      activeSfxLeases = gate.activeCount(wallNow());
    } catch {
      activeSfxLeases = 0;
    }

    const voiceBase = voice.debug();
    const voiceSnapshot: VoiceDebugSnapshot = {
      ...voiceBase,
      ducked: musicDucked,
      musicBus: musicBusGain,
      musicBusBase: MUSIC_BUS_TRIM,
      musicDuck: musicDucked ? MUSIC_DUCK_FACTOR : 1,
    };

    return {
      supported,
      ctxState,
      unlocked,
      hidden,
      muted,
      volume,
      masterGain,
      desiredMood,
      activeMoods: activePlayer ? [activePlayer.mood] : [],
      schedulerRunning: activePlayer ? activePlayer.schedulerRunning : false,
      desiredRain,
      rainActive: rt ? rt.rain.isActive : false,
      voices: {
        live,
        music: musicLive,
        sfx: sfxLive,
        rain: rainStats.live,
        peak: peakLive,
        created: retiredCreated + musicCreated + sfxCreated + rainStats.created,
        ended: retiredEnded + musicEnded + sfxEnded + rainStats.ended,
      },
      sfx: { ...sfxStats },
      meter: currentMeter,
      activeSfxLeases,
      voice: voiceSnapshot,
      lastError,
    };
  }

  // Install auto-unlock + visibility listeners when a DOM is present.
  try {
    installAutoUnlock();
    installVisibility();
  } catch (err) {
    noteError(err);
  }

  return {
    unlock,
    setMuted,
    setVolume,
    getMuted,
    getVolume,
    setMusic,
    setRain,
    playSfx,
    stopAll,
    debug,
    voiceSupported,
    setVoiceEnabled,
    getVoiceEnabled,
    preloadVoice,
    playVoice,
    stopVoice,
    isVoicePlaying,
    getVoiceKey,
    setVoiceListener,
  };
}
