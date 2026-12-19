/**
 * Voice-over playback for the local, build-time-generated narration clips.
 *
 * Design:
 *  - All clips come from the generated `voice-manifest` (audio files live under
 *    the app's local `voice/` directory; nothing is fetched from third parties).
 *  - Clips are fetched + decoded once, cached as AudioBuffers; concurrent
 *    fetches/decodes for the same key are deduplicated.
 *  - `playVoice()` accepts a playback session immediately (generation token),
 *    emits `listener(true, key)`, ducks the music bus and starts the clip as
 *    soon as its buffer is ready. `stopVoice()` / a newer `playVoice()` /
 *    `setVoiceEnabled(false)` / `stopAll()` / page hide invalidate the session
 *    token so a delayed load can never start ghost audio.
 *  - Radio lines run through a light radio chain (highpass 180Hz Q0.75 →
 *    peaking 1700Hz +4.5dB Q1.1 → lowpass 3300Hz Q0.9 → tanh(1.7) shaper
 *    oversampled 2x); narration/ending/archive clips stay clean. Both end in
 *    a clip gain node → voiceBus (0.95) → master (same compressor as music/SFX).
 *  - Every load path catches its errors: `preloadVoice()` always resolves and
 *    failures are recorded in `failed` / `lastError` instead of throwing.
 */
import { clamp } from './core';
import { VOICE_CLIPS, type VoiceClip } from './voice-manifest';
import type { VoiceListener, VoiceOptions } from './types';

/* ------------------------------- tuning ------------------------------- */

/** Clip gain at opts.volume = 1 (matches the audition page's 0.9). */
const VOICE_CLIP_GAIN = 0.9;
/** Radio waveshaper drive (tanh(x*1.7)/tanh(1.7)); matches the audition page. */
const RADIO_DRIVE = 1.7;
/** Stop fade (seconds) before the source is stopped and nodes disconnected. */
const STOP_FADE = 0.06;
/** How long a just-accepted clip waits for a resuming AudioContext. */
const START_TIMEOUT_MS = 1400;
/** Max concurrent fetches/decodes during preload (105 clips stay gentle). */
const PRELOAD_CONCURRENCY = 4;

/* ------------------------------ host API ------------------------------ */

export interface VoiceHost {
  /** WebAudio constructor exists in this environment. */
  browserSupported(): boolean;
  /** AudioContext of the shared engine runtime, or null before unlock. */
  getContext(): AudioContext | null;
  /** Dedicated voice bus (gain 0.95) → master, or null before runtime. */
  getVoiceBus(): AudioNode | null;
  /** Start the engine's unlock() attempt (fire-and-forget). */
  requestUnlock(): void;
  isHidden(): boolean;
  userActivationActive(): boolean;
  userActivationKnown(): boolean;
  isUnlocking(): boolean;
  /** False while muted or volume is 0 (new voices must not start). */
  isMasterAudible(): boolean;
  /** Ramps the music bus to the ducked/normal target. */
  setMusicDucked(ducked: boolean): void;
  /** Record a message on the engine's global lastError. */
  noteError(message: string): void;
}

export interface VoiceRuntimeDebug {
  enabled: boolean;
  playing: boolean;
  key: string | null;
  loaded: number;
  pending: number;
  failed: number;
  ducked: boolean;
  lastError: string | null;
  supported: boolean;
  manifest: number;
  radio: boolean | null;
  prefetched: number;
}

type FinishReason = 'ended' | 'stopped' | 'replaced' | 'failed';

interface ActiveSession {
  token: number;
  key: string;
  radio: boolean;
  volume: number;
  source: AudioBufferSourceNode | null;
  gain: GainNode | null;
  nodes: AudioNode[];
  ended: boolean;
  disposed: boolean;
  cleanupTimer: ReturnType<typeof setTimeout> | null;
}

/* ------------------------------ helpers ------------------------------- */

let radioCurveCache: Float32Array<ArrayBuffer> | null = null;

function radioCurve(): Float32Array<ArrayBuffer> {
  if (radioCurveCache) return radioCurveCache;
  const n = 1024;
  const curve = new Float32Array(n);
  const norm = Math.tanh(RADIO_DRIVE);
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * 2 - 1;
    curve[i] = Math.tanh(x * RADIO_DRIVE) / norm;
  }
  radioCurveCache = curve;
  return curve;
}

function errorText(err: unknown): string {
  try {
    if (err instanceof Error) return err.message || err.name;
    return String(err);
  } catch {
    return 'unknown error';
  }
}

/** Decode with callbacks (Safari-compatible) wrapped in a Promise; never leaks an unhandled rejection. */
function decodeAudio(ctx: AudioContext, data: ArrayBuffer): Promise<AudioBuffer> {
  return new Promise<AudioBuffer>((resolve, reject) => {
    let settled = false;
    const ok = (buffer: AudioBuffer): void => {
      if (settled) return;
      settled = true;
      resolve(buffer);
    };
    const bad = (err: unknown): void => {
      if (settled) return;
      settled = true;
      reject(err instanceof Error ? err : new Error(errorText(err)));
    };
    try {
      // Copy so a decode failure (or implementation detaching the buffer) can
      // never corrupt raw bytes we may still want to retry.
      const copy = data.slice(0);
      const maybe = ctx.decodeAudioData(copy, ok, bad) as unknown;
      if (maybe && typeof (maybe as Promise<AudioBuffer>).then === 'function') {
        (maybe as Promise<AudioBuffer>).then(ok, bad).catch(() => undefined);
      }
    } catch (err) {
      bad(err);
    }
  });
}

/* --------------------------- VoiceController -------------------------- */

export class VoiceController {
  private readonly host: VoiceHost;
  private readonly listenerHooks: { current: VoiceListener | null } = { current: null };
  private readonly buffers = new Map<string, AudioBuffer>();
  private readonly rawCache = new Map<string, ArrayBuffer>();
  private readonly tasks = new Map<string, Promise<AudioBuffer | null>>();
  private readonly failedKeys = new Set<string>();
  private session: ActiveSession | null = null;
  private generation = 0;
  private enabled = true;
  private lastError: string | null = null;
  private readonly clipCount: number;

  constructor(host: VoiceHost) {
    this.host = host;
    try {
      this.clipCount = Object.keys(VOICE_CLIPS).length;
    } catch {
      this.clipCount = 0;
    }
  }

  /* ----------------------------- queries ----------------------------- */

  get manifestSize(): number {
    return this.clipCount;
  }

  isSupported(): boolean {
    return this.host.browserSupported() && this.clipCount > 0;
  }

  isEnabled(): boolean {
    return this.enabled;
  }

  isPlaying(): boolean {
    return this.session !== null;
  }

  currentKey(): string | null {
    return this.session ? this.session.key : null;
  }

  setListener(cb: VoiceListener | null): void {
    this.listenerHooks.current = typeof cb === 'function' ? cb : null;
  }

  debug(): VoiceRuntimeDebug {
    const session = this.session;
    return {
      enabled: this.enabled,
      playing: session !== null,
      key: session ? session.key : null,
      loaded: this.buffers.size,
      pending: this.tasks.size,
      failed: this.failedKeys.size,
      ducked: session !== null,
      lastError: this.lastError,
      supported: this.isSupported(),
      manifest: this.clipCount,
      radio: session ? session.radio : null,
      prefetched: this.rawCache.size,
    };
  }

  /* ------------------------- enable / preload ------------------------ */

  setEnabled(enabled: boolean): void {
    const next = Boolean(enabled);
    if (!next) {
      // Stop first: restores the music duck & emits listener(false, key).
      this.stop();
    }
    this.enabled = next;
  }

  /**
   * Fetch + decode the requested keys. Deduplicated, concurrency-limited and
   * guaranteed to resolve (failures land in failedKeys / lastError).
   * If no AudioContext exists yet (pre-gesture), raw bytes are cached and
   * decoded automatically once the engine runtime is created.
   */
  async preload(keys: string[]): Promise<void> {
    try {
      if (this.clipCount === 0) return;
      if (!Array.isArray(keys) || keys.length === 0) return;
      const unique: string[] = [];
      const seen = new Set<string>();
      for (const key of keys) {
        if (typeof key !== 'string' || key.length === 0 || seen.has(key)) continue;
        seen.add(key);
        unique.push(key);
      }
      for (let i = 0; i < unique.length; i += PRELOAD_CONCURRENCY) {
        const slice = unique.slice(i, i + PRELOAD_CONCURRENCY);
        await Promise.allSettled(slice.map((key) => this.ensureLoaded(key)));
      }
    } catch (err) {
      this.noteError(err);
    }
  }

  /**
   * Called by the engine right after the shared AudioContext is created:
   * decodes any clips that were preloaded as raw bytes before a gesture.
   */
  onRuntimeReady(): void {
    try {
      const pendingRaw = [...this.rawCache.keys()].filter((key) => !this.buffers.has(key) && !this.tasks.has(key));
      if (pendingRaw.length === 0) return;
      if (!this.host.getContext()) return;
      void (async () => {
        for (let i = 0; i < pendingRaw.length; i += PRELOAD_CONCURRENCY) {
          const slice = pendingRaw.slice(i, i + PRELOAD_CONCURRENCY);
          await Promise.allSettled(slice.map((key) => this.ensureLoaded(key)));
        }
      })().catch(() => undefined);
    } catch (err) {
      this.noteError(err);
    }
  }

  /* ------------------------------ play ------------------------------- */

  play(key: string, opts?: VoiceOptions): boolean {
    try {
      if (!this.enabled) return false;
      if (!this.isSupported()) return false;
      if (typeof key !== 'string' || key.length === 0) return false;
      const clip: VoiceClip | undefined = VOICE_CLIPS[key];
      if (!clip) {
        this.markFailed(key, `unknown voice key: ${key}`);
        return false;
      }
      if (this.host.isHidden()) return false;
      // Muted / volume 0: never create a source or mark playing. A clip that
      // is already running may continue silently through the muted master.
      if (!this.host.isMasterAudible()) return false;

      // Availability: require a running context, or a context that this
      // gesture is about to resume (same policy as playSfx).
      let ctx = this.host.getContext();
      if (!ctx) {
        if (this.host.userActivationActive()) {
          this.host.requestUnlock();
          ctx = this.host.getContext();
        }
        if (!ctx) return false;
      }
      if (ctx.state === 'closed') return false;
      if (ctx.state !== 'running') {
        const canQueue = this.host.userActivationActive() || (this.host.isUnlocking() && !this.host.userActivationKnown());
        if (!canQueue) return false;
        if (!this.host.isUnlocking()) this.host.requestUnlock();
      }

      const rawVolume = opts?.volume;
      const volume = clamp(typeof rawVolume === 'number' && Number.isFinite(rawVolume) ? rawVolume : 1, 0, 1.5);
      if (volume <= 0) return false;
      const radio = typeof opts?.radio === 'boolean' ? opts.radio : clip.radio === true;

      // Cancel whatever was current/pending first: emits (false, oldKey).
      this.endCurrent('replaced');
      const token = ++this.generation;
      const session: ActiveSession = {
        token,
        key,
        radio,
        volume,
        source: null,
        gain: null,
        nodes: [],
        ended: false,
        disposed: false,
        cleanupTimer: null,
      };
      this.session = session;
      try {
        this.host.setMusicDucked(true);
      } catch (err) {
        this.noteError(err);
      }
      this.emit(true, key);
      void this.startSession(session, clip);
      return true;
    } catch (err) {
      this.noteError(err);
      return false;
    }
  }

  /** Idempotent: cancels pending loads, fades/stops the source, restores duck, emits (false, key). */
  stop(): void {
    try {
      this.generation += 1;
      this.endCurrent('stopped');
    } catch (err) {
      this.noteError(err);
    }
  }

  /* --------------------------- session flow -------------------------- */

  private isCurrent(session: ActiveSession): boolean {
    return !session.ended && this.session === session && session.token === this.generation;
  }

  private endCurrent(reason: FinishReason): void {
    const session = this.session;
    if (!session) return;
    this.finishSession(session, reason);
  }

  private async startSession(session: ActiveSession, clip: VoiceClip): Promise<void> {
    try {
      if (!this.isCurrent(session)) return;
      const buffer = await this.ensureLoaded(session.key);
      if (!this.isCurrent(session)) return;
      if (!buffer) {
        const rawOnly = this.rawCache.has(session.key) && !this.failedKeys.has(session.key);
        if (rawOnly) {
          // A gesture created the context after the raw fetch; decode once more.
          const retry = await this.ensureLoaded(session.key);
          if (!this.isCurrent(session)) return;
          if (retry) {
            this.beginSource(session, retry);
            return;
          }
        }
        this.finishSession(session, 'failed');
        return;
      }
      this.beginSource(session, buffer);
    } catch (err) {
      this.noteError(err);
      this.finishSession(session, 'failed');
    }
  }

  private beginSource(session: ActiveSession, buffer: AudioBuffer): void {
    try {
      if (!this.isCurrent(session)) return;
      const ctx = this.host.getContext();
      const voiceBus = this.host.getVoiceBus();
      if (!ctx || !voiceBus || ctx.state === 'closed') {
        this.finishSession(session, 'failed', 'audio context unavailable');
        return;
      }
      if (ctx.state !== 'running') {
        void this.waitForRunning(ctx, START_TIMEOUT_MS).then((running) => {
          if (!this.isCurrent(session)) return;
          if (this.host.isHidden()) {
            this.finishSession(session, 'stopped');
            return;
          }
          if (!running || ctx.state !== 'running') {
            this.finishSession(session, 'failed', 'AudioContext not running');
            return;
          }
          this.startSource(session, ctx, voiceBus, buffer);
        });
        return;
      }
      this.startSource(session, ctx, voiceBus, buffer);
    } catch (err) {
      this.noteError(err);
      this.finishSession(session, 'failed');
    }
  }

  private startSource(session: ActiveSession, ctx: AudioContext, voiceBus: AudioNode, buffer: AudioBuffer): void {
    try {
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      const nodes: AudioNode[] = [source];
      let head: AudioNode = source;
      if (session.radio) {
        const hp = ctx.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.value = 180;
        hp.Q.value = 0.75;
        const pk = ctx.createBiquadFilter();
        pk.type = 'peaking';
        pk.frequency.value = 1700;
        pk.Q.value = 1.1;
        pk.gain.value = 4.5;
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 3300;
        lp.Q.value = 0.9;
        const shaper = ctx.createWaveShaper();
        shaper.curve = radioCurve();
        shaper.oversample = '2x';
        head.connect(hp);
        hp.connect(pk);
        pk.connect(lp);
        lp.connect(shaper);
        head = shaper;
        nodes.push(hp, pk, lp, shaper);
      }
      const gain = ctx.createGain();
      const target = Math.max(0.0001, clamp(session.volume, 0, 1.5) * VOICE_CLIP_GAIN);
      const now = ctx.currentTime;
      const startAt = now + 0.025;
      try {
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(target, startAt + 0.015);
      } catch {
        gain.gain.value = target;
      }
      head.connect(gain);
      gain.connect(voiceBus);
      nodes.push(gain);

      session.source = source;
      session.gain = gain;
      session.nodes = nodes;
      source.onended = () => {
        this.finishSession(session, 'ended');
      };
      source.start(startAt);
    } catch (err) {
      this.noteError(err);
      this.finishSession(session, 'failed');
    }
  }

  private finishSession(session: ActiveSession, reason: FinishReason, errorMessage?: string): void {
    if (session.ended) return;
    session.ended = true;
    if (errorMessage) this.noteError(errorMessage);

    const wasCurrent = this.session === session;
    if (wasCurrent) {
      this.session = null;
      try {
        this.host.setMusicDucked(false);
      } catch (err) {
        this.noteError(err);
      }
      this.emit(false, session.key);
    }

    const ctx = this.host.getContext();
    const now = ctx ? ctx.currentTime : 0;
    const source = session.source;
    if (!source) {
      this.disposeNodes(session);
      return;
    }
    try {
      source.onended = null;
    } catch {
      /* ignore */
    }
    if (reason === 'ended') {
      this.disposeNodes(session);
      return;
    }
    // Early stop / replacement / failure after start: quick fade, then stop &
    // disconnect. A wall-clock timer guarantees cleanup even if the context is
    // suspended and the source never fires 'ended'.
    const fade = STOP_FADE;
    if (session.gain) {
      try {
        const g = session.gain.gain;
        g.cancelScheduledValues(now);
        g.setValueAtTime(Math.max(0.0001, g.value), now);
        g.linearRampToValueAtTime(0.0001, now + fade);
      } catch {
        /* ignore */
      }
    }
    try {
      source.stop(now + fade + 0.02);
    } catch {
      /* ignore */
    }
    if (session.cleanupTimer !== null) {
      clearTimeout(session.cleanupTimer);
      session.cleanupTimer = null;
    }
    session.cleanupTimer = setTimeout(() => {
      session.cleanupTimer = null;
      this.disposeNodes(session);
    }, (fade + 0.2) * 1000);
  }

  private disposeNodes(session: ActiveSession): void {
    if (session.disposed) return;
    session.disposed = true;
    if (session.cleanupTimer !== null) {
      clearTimeout(session.cleanupTimer);
      session.cleanupTimer = null;
    }
    for (const node of session.nodes) {
      try {
        node.disconnect();
      } catch {
        /* ignore */
      }
    }
    session.nodes = [];
    session.source = null;
    session.gain = null;
  }

  private waitForRunning(ctx: AudioContext, timeoutMs: number): Promise<boolean> {
    if (ctx.state === 'running') return Promise.resolve(true);
    return new Promise<boolean>((resolve) => {
      let done = false;
      let timer: ReturnType<typeof setTimeout> | null = null;
      let poll: ReturnType<typeof setInterval> | null = null;
      const finish = (ok: boolean): void => {
        if (done) return;
        done = true;
        if (timer !== null) clearTimeout(timer);
        if (poll !== null) clearInterval(poll);
        try {
          ctx.removeEventListener('statechange', onChange);
        } catch {
          /* ignore */
        }
        resolve(ok);
      };
      const onChange = (): void => {
        if (ctx.state === 'running') finish(true);
      };
      try {
        ctx.addEventListener('statechange', onChange);
      } catch {
        /* ignore */
      }
      timer = setTimeout(() => finish(ctx.state === 'running'), timeoutMs);
      poll = setInterval(() => {
        if (ctx.state === 'running') finish(true);
      }, 40);
    });
  }

  /* ------------------------------ loading ---------------------------- */

  private ensureLoaded(key: string): Promise<AudioBuffer | null> {
    const cached = this.buffers.get(key);
    if (cached) return Promise.resolve(cached);
    const inflight = this.tasks.get(key);
    if (inflight) return inflight;
    const clip: VoiceClip | undefined = VOICE_CLIPS[key];
    if (!clip) {
      this.markFailed(key, `unknown voice key: ${key}`);
      return Promise.resolve(null);
    }
    let task: Promise<AudioBuffer | null>;
    task = this.runLoad(key, clip)
      .catch((err) => {
        this.markFailed(key, errorText(err));
        return null;
      })
      .finally(() => {
        if (this.tasks.get(key) === task) this.tasks.delete(key);
      });
    this.tasks.set(key, task);
    return task;
  }

  private async runLoad(key: string, clip: VoiceClip): Promise<AudioBuffer | null> {
    let raw = this.rawCache.get(key);
    if (!raw) {
      if (typeof fetch !== 'function' || typeof document === 'undefined') throw new Error('fetch unavailable');
      const url = new URL(clip.file, document.baseURI).href;
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status} for ${clip.file}`);
      const arr = await res.arrayBuffer();
      if (!arr || arr.byteLength === 0) throw new Error(`empty audio file: ${clip.file}`);
      raw = arr;
    }
    const ctx = this.host.getContext();
    if (!ctx || ctx.state === 'closed') {
      // Pre-gesture preload: keep raw bytes; decoded when the runtime appears.
      this.rawCache.set(key, raw);
      return null;
    }
    const buffer = await decodeAudio(ctx, raw);
    this.rawCache.delete(key);
    this.buffers.set(key, buffer);
    this.failedKeys.delete(key);
    return buffer;
  }

  /* ------------------------------ events ----------------------------- */

  private emit(playing: boolean, key: string | null): void {
    const cb = this.listenerHooks.current;
    if (!cb) return;
    try {
      cb(playing, key);
    } catch (err) {
      this.noteError(err);
    }
  }

  private markFailed(key: string, message: string): void {
    this.failedKeys.add(key);
    this.noteError(`voice ${key}: ${message}`);
  }

  private noteError(errOrMessage: unknown): void {
    const message = typeof errOrMessage === 'string' ? errOrMessage : errorText(errOrMessage);
    const text = message.slice(0, 220);
    this.lastError = text;
    try {
      this.host.noteError(text);
    } catch {
      /* ignore */
    }
  }
}
