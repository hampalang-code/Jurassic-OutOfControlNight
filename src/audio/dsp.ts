/**
 * Low-level WebAudio synthesis primitives: noise bank, voice lifecycle
 * management (so no nodes or timers leak), and two expressive voices:
 * playTone (oscillator + envelope + filters + pan/vibrato/FM/drive) and
 * playNoise (looped noise buffer + filters + envelope + tremolo).
 */
import { clamp } from './core';

/* ------------------------------------------------------------------ */
/* Noise bank                                                         */
/* ------------------------------------------------------------------ */

export type NoiseColor = 'white' | 'pink' | 'brown';

const NOISE_SECONDS = 2.4;
const NOISE_FADE_SAMPLES = 0.18;

export class NoiseBank {
  private readonly ctx: AudioContext;
  private readonly buffers = new Map<NoiseColor, AudioBuffer>();

  constructor(ctx: AudioContext) {
    this.ctx = ctx;
  }

  get(color: NoiseColor): AudioBuffer {
    const cached = this.buffers.get(color);
    if (cached) return cached;
    const buffer = buildNoiseBuffer(this.ctx, color);
    this.buffers.set(color, buffer);
    return buffer;
  }
}

function buildNoiseBuffer(ctx: AudioContext, color: NoiseColor): AudioBuffer {
  const sr = ctx.sampleRate;
  const length = Math.max(1, Math.floor(sr * NOISE_SECONDS));
  const fade = Math.min(length - 1, Math.floor(sr * NOISE_FADE_SAMPLES));
  const raw = new Float32Array(length + fade);

  // Paul Kellet's economical pink filter state.
  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  let b3 = 0;
  let b4 = 0;
  let b5 = 0;
  let b6 = 0;
  let brown = 0;

  for (let i = 0; i < raw.length; i++) {
    const white = Math.random() * 2 - 1;
    if (color === 'white') {
      raw[i] = white;
    } else if (color === 'pink') {
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.969 * b2 + white * 0.153852;
      b3 = 0.8665 * b3 + white * 0.3104856;
      b4 = 0.55 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.016898;
      raw[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
      b6 = white * 0.115926;
    } else {
      brown = (brown + 0.02 * white) / 1.02;
      raw[i] = clamp(brown * 3.5, -1, 1);
    }
  }

  // Crossfade the tail (raw[length..length+fade-1]) into the head so the
  // buffer loops without a discontinuity: out[0] = raw[length] flows
  // naturally from out[length-1] = raw[length-1].
  const data = new Float32Array(length);
  for (let i = 0; i < length; i++) {
    if (i < fade) {
      const w = i / fade;
      data[i] = raw[length + i] * (1 - w) + raw[i] * w;
    } else {
      data[i] = raw[i];
    }
  }

  const buffer = ctx.createBuffer(1, length, sr);
  buffer.getChannelData(0).set(data);
  return buffer;
}

/* ------------------------------------------------------------------ */
/* Voice lifecycle                                                    */
/* ------------------------------------------------------------------ */

export type VoiceTag = 'music' | 'sfx' | 'rain';

export interface VoiceHooks {
  /** Called exactly once when the voice's nodes are disconnected. */
  onCleanup?: (voice: Voice) => void;
}

let nextVoiceId = 1;

interface SourceEntry {
  node: AudioScheduledSourceNode;
  ended: boolean;
}

/**
 * One self-contained sound unit (a note, a noise burst, a drum).
 * Owns a private output gain so it can be faded out early (mood change,
 * stopAll, page hidden), and disconnects every node once all its sources end.
 */
export class Voice {
  readonly id: number;
  readonly tag: VoiceTag;
  readonly endTime: number;
  readonly out: GainNode;
  private readonly ctx: AudioContext;
  private readonly manager: VoiceManager;
  private readonly nodes: AudioNode[] = [];
  private readonly sources: SourceEntry[] = [];
  private pending = 0;
  private cleaned = false;
  private stopping = false;
  private cleanupTimer: ReturnType<typeof setTimeout> | null = null;
  private readonly hooks: VoiceHooks;

  constructor(ctx: AudioContext, manager: VoiceManager, dest: AudioNode, tag: VoiceTag, endTime: number, hooks?: VoiceHooks) {
    this.id = nextVoiceId++;
    this.ctx = ctx;
    this.manager = manager;
    this.tag = tag;
    this.endTime = endTime;
    this.hooks = hooks ?? {};
    this.out = ctx.createGain();
    this.out.gain.value = 1;
    this.out.connect(dest);
    this.nodes.push(this.out);
  }

  addNode<T extends AudioNode>(node: T): T {
    this.nodes.push(node);
    return node;
  }

  addSource(node: AudioScheduledSourceNode, start: number, stopAt: number, offset?: number): void {
    const entry: SourceEntry = { node, ended: false };
    this.sources.push(entry);
    this.nodes.push(node);
    this.pending += 1;
    node.onended = () => {
      if (entry.ended) return;
      entry.ended = true;
      this.pending -= 1;
      if (this.pending <= 0) this.cleanup();
    };
    try {
      if (offset !== undefined) {
        (node as AudioBufferSourceNode).start(start, offset);
      } else {
        node.start(start);
      }
      node.stop(stopAt);
    } catch {
      entry.ended = true;
      this.pending -= 1;
      // If nothing else is playing, clean up after the current build step.
      if (this.pending <= 0) {
        const schedule = typeof queueMicrotask === 'function' ? queueMicrotask : (fn: () => void) => setTimeout(fn, 0);
        schedule(() => {
          if (this.pending <= 0 && !this.cleaned) this.cleanup();
        });
      }
    }
  }

  /** Fade out and stop early. Safe to call multiple times. */
  stop(fade = 0.06): void {
    if (this.cleaned || this.stopping) return;
    this.stopping = true;
    const now = this.ctx.currentTime;
    const f = clamp(fade, 0.012, 3);
    try {
      const g = this.out.gain as AudioParam & { cancelAndHoldAtTime?: (t: number) => AudioParam };
      if (typeof g.cancelAndHoldAtTime === 'function') {
        g.cancelAndHoldAtTime(now);
      } else {
        g.cancelScheduledValues(now);
        g.setValueAtTime(Math.max(0.0001, g.value), now);
      }
      g.linearRampToValueAtTime(0.0001, now + f);
    } catch {
      /* ignore automation errors on exotic engines */
    }
    for (const s of this.sources) {
      if (s.ended) continue;
      try {
        s.node.stop(now + f + 0.03);
      } catch {
        /* ignore */
      }
    }
    this.cleanupTimer = setTimeout(() => {
      this.cleanupTimer = null;
      this.cleanup();
    }, (f + 0.14) * 1000);
  }

  /** Stop immediately and disconnect, even if the context is suspended. */
  forceDispose(): void {
    if (this.cleaned) return;
    const now = this.ctx.currentTime;
    for (const s of this.sources) {
      if (s.ended) continue;
      try {
        s.node.stop(now);
      } catch {
        /* ignore */
      }
    }
    this.cleanup();
  }

  private cleanup(): void {
    if (this.cleaned) return;
    this.cleaned = true;
    this.stopping = true;
    if (this.cleanupTimer !== null) {
      clearTimeout(this.cleanupTimer);
      this.cleanupTimer = null;
    }
    for (const s of this.sources) {
      try {
        s.node.onended = null;
      } catch {
        /* ignore */
      }
    }
    for (const n of this.nodes) {
      try {
        n.disconnect();
      } catch {
        /* ignore */
      }
    }
    this.nodes.length = 0;
    this.sources.length = 0;
    this.pending = 0;
    this.manager.remove(this);
    try {
      this.hooks.onCleanup?.(this);
    } catch {
      /* ignore */
    }
  }
}

export class VoiceManager {
  private readonly ctx: AudioContext;
  private readonly live = new Set<Voice>();
  created = 0;
  ended = 0;
  peak = 0;

  constructor(ctx: AudioContext) {
    this.ctx = ctx;
  }

  create(dest: AudioNode, tag: VoiceTag, endTime: number, hooks?: VoiceHooks): Voice {
    const voice = new Voice(this.ctx, this, dest, tag, endTime, hooks);
    this.live.add(voice);
    this.created += 1;
    if (this.live.size > this.peak) this.peak = this.live.size;
    return voice;
  }

  remove(voice: Voice): void {
    if (this.live.delete(voice)) this.ended += 1;
  }

  count(tag?: VoiceTag): number {
    if (tag === undefined) return this.live.size;
    let n = 0;
    for (const v of this.live) if (v.tag === tag) n += 1;
    return n;
  }

  get total(): number {
    return this.live.size;
  }

  stopByTag(tag: VoiceTag, fade: number): void {
    for (const v of [...this.live]) {
      if (v.tag === tag) v.stop(fade);
    }
  }

  stopAll(fade: number): void {
    for (const v of [...this.live]) v.stop(fade);
  }

  /** Safety net: drop voices whose end time is well past (e.g. throttled tabs). */
  prune(now: number): void {
    if (this.live.size === 0) return;
    for (const v of [...this.live]) {
      if (v.endTime + 1.6 < now) v.forceDispose();
    }
  }

  forceDisposeAll(): void {
    for (const v of [...this.live]) v.forceDispose();
  }
}

/* ------------------------------------------------------------------ */
/* Envelope / filter / panner helpers                                 */
/* ------------------------------------------------------------------ */

export interface EnvSpec {
  attack?: number;
  decay?: number;
  sustain?: number;
  release?: number;
}

export interface FilterSpec {
  type: BiquadFilterType;
  freq: number;
  q?: number;
  gain?: number;
  endFreq?: number;
  endTime?: number;
}

export interface PanSpec {
  from: number;
  to: number;
}

export interface VibratoSpec {
  rate: number;
  depth: number;
  delay?: number;
}

export interface FmSpec {
  ratio: number;
  indexHz: number;
  decay?: number;
}

type FullEnv = { attack: number; decay: number; sustain: number; release: number };

function normalizeEnv(env: EnvSpec | undefined, dur: number): FullEnv {
  const rawAttack = env?.attack ?? 0.006;
  const attack = clamp(rawAttack, 0.001, Math.max(0.002, dur * 0.8));
  const rawRelease = env?.release ?? Math.min(0.08, Math.max(0.012, dur * 0.35));
  const release = clamp(rawRelease, 0.008, Math.max(0.01, dur - attack));
  const rawDecay = env?.decay ?? Math.min(Math.max(0.02, dur * 0.5), 0.16);
  const decay = clamp(rawDecay, 0.001, Math.max(0.002, dur - attack));
  const sustain = clamp(env?.sustain ?? 0, 0, 1.5);
  return { attack, decay, sustain, release };
}

function scheduleEnvelope(param: AudioParam, t0: number, peak: number, total: number, env: FullEnv): void {
  const peakGain = Math.max(0.0001, peak);
  const attackEnd = t0 + env.attack;
  const releaseStart = t0 + total - env.release;
  const decayEnd = Math.min(attackEnd + env.decay, releaseStart);
  param.setValueAtTime(0.0001, t0);
  param.linearRampToValueAtTime(peakGain, attackEnd);
  if (decayEnd > attackEnd + 0.0005) {
    if (env.sustain <= 0.0005) {
      param.linearRampToValueAtTime(0.0001, decayEnd);
      if (releaseStart > decayEnd + 0.0005) param.setValueAtTime(0.0001, releaseStart);
      param.linearRampToValueAtTime(0.0001, t0 + total);
    } else {
      const sustainGain = Math.max(0.0001, peakGain * env.sustain);
      param.linearRampToValueAtTime(sustainGain, decayEnd);
      if (releaseStart > decayEnd + 0.0005) param.setValueAtTime(sustainGain, releaseStart);
      param.linearRampToValueAtTime(0.0001, t0 + total);
    }
  } else {
    param.linearRampToValueAtTime(0.0001, t0 + total);
  }
}

function addFilters(ctx: AudioContext, voice: Voice, input: AudioNode, specs: FilterSpec[] | undefined, t0: number, fallbackDur: number): AudioNode {
  let chain = input;
  if (!specs || specs.length === 0) return chain;
  for (const spec of specs) {
    const filter = voice.addNode(ctx.createBiquadFilter());
    filter.type = spec.type;
    filter.Q.value = clamp(spec.q ?? 0.8, 0.0001, 24);
    if (spec.type === 'lowshelf' || spec.type === 'highshelf' || spec.type === 'peaking') {
      filter.gain.value = clamp(spec.gain ?? 0, -40, 40);
    }
    const f0 = clamp(spec.freq, 20, 16000);
    filter.frequency.setValueAtTime(f0, t0);
    if (spec.endFreq !== undefined) {
      const f1 = clamp(spec.endFreq, 20, 16000);
      const et = Math.max(t0 + 0.01, spec.endTime !== undefined ? t0 + spec.endTime : t0 + fallbackDur);
      filter.frequency.exponentialRampToValueAtTime(f1, et);
    }
    chain.connect(filter);
    chain = filter;
  }
  return chain;
}

function createPanner(ctx: AudioContext, voice: Voice, pan: number | PanSpec, t0: number, dur: number): AudioNode | null {
  const create = (ctx as AudioContext & { createStereoPanner?: () => StereoPannerNode }).createStereoPanner;
  if (typeof create !== 'function') return null;
  try {
    const panner = voice.addNode(ctx.createStereoPanner());
    if (typeof pan === 'number') {
      panner.pan.value = clamp(pan, -1, 1);
    } else {
      panner.pan.setValueAtTime(clamp(pan.from, -1, 1), t0);
      panner.pan.linearRampToValueAtTime(clamp(pan.to, -1, 1), t0 + Math.max(0.02, dur));
    }
    return panner;
  } catch {
    return null;
  }
}

/* ------------------------------------------------------------------ */
/* Soft saturation curve                                              */
/* ------------------------------------------------------------------ */

const driveCurves = new Map<number, Float32Array<ArrayBuffer>>();

function getDriveCurve(amount: number): Float32Array<ArrayBuffer> {
  const key = Math.round(clamp(amount, 1, 8) * 10) / 10;
  const cached = driveCurves.get(key);
  if (cached) return cached;
  const n = 1024;
  const curve = new Float32Array(n);
  const norm = Math.tanh(key);
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * 2 - 1;
    curve[i] = Math.tanh(key * x) / norm;
  }
  driveCurves.set(key, curve);
  return curve;
}

/* ------------------------------------------------------------------ */
/* Tone voice                                                         */
/* ------------------------------------------------------------------ */

export interface ToneOpts {
  freq: number;
  start: number;
  /** Planned length in seconds (envelope finishes inside this). */
  dur: number;
  /** Peak linear gain. Default 0.1. */
  gain?: number;
  type?: OscillatorType;
  env?: EnvSpec;
  detune?: number;
  /** Exponential glide target in Hz. */
  glideTo?: number;
  glideTime?: number;
  filters?: FilterSpec[];
  pan?: number | PanSpec;
  vibrato?: VibratoSpec;
  /** Amplitude tremolo applied after the envelope (e.g. klaxon, engine). */
  lfo?: { rate: number; depth: number };
  fm?: FmSpec;
  /** 1 = clean; >1 adds soft tanh saturation (growls, brass, zaps). */
  drive?: number;
  tag?: VoiceTag;
}

export function playTone(ctx: AudioContext, vm: VoiceManager, dest: AudioNode, opts: ToneOpts): Voice | null {
  try {
    const t0 = Math.max(opts.start, ctx.currentTime + 0.004);
    const freq = clamp(opts.freq, 20, 12000);
    const dur = clamp(opts.dur, 0.02, 30);
    const env = normalizeEnv(opts.env, dur);
    const total = Math.max(dur, env.attack + env.release + 0.012);
    const peak = clamp(opts.gain ?? 0.1, 0, 1.5);
    if (peak <= 0.00001) return null;
    const stopAt = t0 + total + 0.05;
    const voice = vm.create(dest, opts.tag ?? 'sfx', t0 + total + 0.08);

    let chain: AudioNode = voice.addNode(ctx.createOscillator());
    const osc = chain as OscillatorNode;
    osc.type = opts.type ?? 'sine';
    osc.frequency.setValueAtTime(freq, t0);
    if (opts.glideTo !== undefined) {
      const g1 = clamp(opts.glideTo, 20, 12000);
      const gt = t0 + clamp(opts.glideTime ?? dur * 0.8, 0.01, 20);
      osc.frequency.exponentialRampToValueAtTime(g1, gt);
    }
    if (opts.detune !== undefined) osc.detune.setValueAtTime(clamp(opts.detune, -2400, 2400), t0);

    if (opts.drive !== undefined && opts.drive > 1) {
      const shaper = voice.addNode(ctx.createWaveShaper());
      shaper.curve = getDriveCurve(opts.drive);
      shaper.oversample = '2x';
      chain.connect(shaper);
      chain = shaper;
    }

    chain = addFilters(ctx, voice, chain, opts.filters, t0, total);

    const envGain = voice.addNode(ctx.createGain());
    scheduleEnvelope(envGain.gain, t0, peak, total, env);
    chain.connect(envGain);
    let tail: AudioNode = envGain;

    if (opts.lfo && opts.lfo.depth > 0) {
      const depth = clamp(opts.lfo.depth, 0, 0.85);
      const modGain = voice.addNode(ctx.createGain());
      modGain.gain.value = 1 - depth;
      const lfo = voice.addNode(ctx.createOscillator());
      lfo.type = 'sine';
      lfo.frequency.setValueAtTime(clamp(opts.lfo.rate, 0.05, 60), t0);
      const lfoGain = voice.addNode(ctx.createGain());
      lfoGain.gain.value = depth;
      lfo.connect(lfoGain);
      lfoGain.connect(modGain.gain);
      tail.connect(modGain);
      tail = modGain;
      voice.addSource(lfo, t0, stopAt);
    }

    if (opts.pan !== undefined) {
      const panner = createPanner(ctx, voice, opts.pan, t0, total);
      if (panner) {
        tail.connect(panner);
        tail = panner;
      }
    }
    tail.connect(voice.out);
    voice.addSource(osc, t0, stopAt);

    if (opts.fm) {
      const mod = voice.addNode(ctx.createOscillator());
      mod.type = 'sine';
      mod.frequency.setValueAtTime(clamp(freq * clamp(opts.fm.ratio, 0.1, 12), 1, 12000), t0);
      const modGain = voice.addNode(ctx.createGain());
      const idx = clamp(opts.fm.indexHz, 0, 8000);
      const modDecay = Math.max(0.02, opts.fm.decay ?? total * 0.7);
      modGain.gain.setValueAtTime(idx, t0);
      modGain.gain.exponentialRampToValueAtTime(Math.max(0.001, idx * 0.08), t0 + modDecay);
      mod.connect(modGain);
      modGain.connect(osc.frequency);
      voice.addSource(mod, t0, stopAt);
    }

    if (opts.vibrato) {
      const lfo = voice.addNode(ctx.createOscillator());
      lfo.type = 'sine';
      lfo.frequency.setValueAtTime(clamp(opts.vibrato.rate, 0.1, 30), t0);
      const lfoGain = voice.addNode(ctx.createGain());
      const depth = clamp(opts.vibrato.depth, 0, 2400);
      const delay = Math.max(0, opts.vibrato.delay ?? 0);
      lfoGain.gain.setValueAtTime(delay > 0 ? 0.0001 : depth, t0);
      if (delay > 0) {
        lfoGain.gain.linearRampToValueAtTime(depth, t0 + Math.min(delay, total * 0.6));
      }
      lfo.connect(lfoGain);
      lfoGain.connect(osc.detune);
      voice.addSource(lfo, t0, stopAt);
    }

    return voice;
  } catch {
    return null;
  }
}

/* ------------------------------------------------------------------ */
/* Noise voice                                                        */
/* ------------------------------------------------------------------ */

export interface NoiseOpts {
  start: number;
  dur: number;
  gain?: number;
  color?: NoiseColor;
  env?: EnvSpec;
  filters?: FilterSpec[];
  pan?: number | PanSpec;
  /** Tremolo / flutter applied after the envelope. */
  lfo?: { rate: number; depth: number };
  playbackRate?: number;
  offset?: number;
  tag?: VoiceTag;
}

export function playNoise(ctx: AudioContext, vm: VoiceManager, noise: NoiseBank, dest: AudioNode, opts: NoiseOpts): Voice | null {
  try {
    const t0 = Math.max(opts.start, ctx.currentTime + 0.004);
    const dur = clamp(opts.dur, 0.02, 60);
    const env = normalizeEnv(opts.env, dur);
    const total = Math.max(dur, env.attack + env.release + 0.012);
    const peak = clamp(opts.gain ?? 0.15, 0, 1.5);
    if (peak <= 0.00001) return null;
    const stopAt = t0 + total + 0.05;
    const voice = vm.create(dest, opts.tag ?? 'sfx', t0 + total + 0.08);

    const src = voice.addNode(ctx.createBufferSource());
    src.buffer = noise.get(opts.color ?? 'white');
    src.loop = true;
    src.playbackRate.value = clamp(opts.playbackRate ?? 1, 0.25, 4);

    let chain: AudioNode = src;
    chain = addFilters(ctx, voice, chain, opts.filters, t0, total);

    const envGain = voice.addNode(ctx.createGain());
    scheduleEnvelope(envGain.gain, t0, peak, total, env);
    chain.connect(envGain);
    let tail: AudioNode = envGain;

    if (opts.lfo && opts.lfo.depth > 0) {
      const depth = clamp(opts.lfo.depth, 0, 0.85);
      const modGain = voice.addNode(ctx.createGain());
      modGain.gain.value = 1 - depth;
      const lfo = voice.addNode(ctx.createOscillator());
      lfo.type = 'sine';
      lfo.frequency.setValueAtTime(clamp(opts.lfo.rate, 0.05, 60), t0);
      const lfoGain = voice.addNode(ctx.createGain());
      lfoGain.gain.value = depth;
      lfo.connect(lfoGain);
      lfoGain.connect(modGain.gain);
      tail.connect(modGain);
      tail = modGain;
      voice.addSource(lfo, t0, stopAt);
    }

    if (opts.pan !== undefined) {
      const panner = createPanner(ctx, voice, opts.pan, t0, total);
      if (panner) {
        tail.connect(panner);
        tail = panner;
      }
    }
    tail.connect(voice.out);
    voice.addSource(src, t0, stopAt, opts.offset ?? 0);
    return voice;
  } catch {
    return null;
  }
}

/* ------------------------------------------------------------------ */
/* Long-running drone / bed voice                                     */
/* ------------------------------------------------------------------ */

export interface DroneOpts {
  freq?: number;
  noise?: NoiseColor;
  gain: number;
  type?: OscillatorType;
  filter?: FilterSpec;
  detune?: number;
  pan?: number;
  lfo?: { rate: number; depth: number; target?: 'gain' | 'pitch' };
  tag?: VoiceTag;
}

/**
 * Continuous bed layer (drone, rumble, wind, rain layer). Runs until the
 * owner calls voice.stop(); never self-terminates, so it is never pruned
 * by the endTime safety net (endTime = Infinity).
 */
export function playDrone(ctx: AudioContext, vm: VoiceManager, noiseBank: NoiseBank, dest: AudioNode, opts: DroneOpts): Voice | null {
  try {
    const t0 = ctx.currentTime + 0.03;
    const voice = vm.create(dest, opts.tag ?? 'music', Number.POSITIVE_INFINITY);
    let source: AudioScheduledSourceNode;
    let detuneTarget: AudioParam;
    if (opts.noise) {
      const bs = voice.addNode(ctx.createBufferSource());
      bs.buffer = noiseBank.get(opts.noise);
      bs.loop = true;
      source = bs;
      detuneTarget = bs.detune;
    } else {
      const osc = voice.addNode(ctx.createOscillator());
      osc.type = opts.type ?? 'sine';
      osc.frequency.value = clamp(opts.freq ?? 55, 20, 12000);
      if (opts.detune !== undefined) osc.detune.value = clamp(opts.detune, -2400, 2400);
      source = osc;
      detuneTarget = osc.detune;
    }

    let chain: AudioNode = source;
    if (opts.filter) chain = addFilters(ctx, voice, chain, [opts.filter], t0, 60);

    const gainNode = voice.addNode(ctx.createGain());
    gainNode.gain.value = clamp(opts.gain, 0, 1.5);
    chain.connect(gainNode);
    let tail: AudioNode = gainNode;

    if (opts.lfo && opts.lfo.depth > 0) {
      const depth = clamp(opts.lfo.depth, 0, 1);
      const lfo = voice.addNode(ctx.createOscillator());
      lfo.type = 'sine';
      lfo.frequency.value = clamp(opts.lfo.rate, 0.02, 30);
      const lfoGain = voice.addNode(ctx.createGain());
      if (opts.lfo.target === 'pitch') {
        const cents = clamp(depth * 100, 0, 2400);
        lfoGain.gain.value = cents;
        lfo.connect(lfoGain);
        lfoGain.connect(detuneTarget);
      } else {
        const modGain = voice.addNode(ctx.createGain());
        modGain.gain.value = 1 - depth;
        lfoGain.gain.value = depth;
        lfo.connect(lfoGain);
        lfoGain.connect(modGain.gain);
        tail.connect(modGain);
        tail = modGain;
      }
      voice.addSource(lfo, t0, t0 + 7200);
    }

    if (opts.pan !== undefined) {
      const panner = createPanner(ctx, voice, opts.pan, t0, 1);
      if (panner) {
        tail.connect(panner);
        tail = panner;
      }
    }
    tail.connect(voice.out);
    voice.addSource(source, t0, t0 + 7200);
    return voice;
  } catch {
    return null;
  }
}

/* ------------------------------------------------------------------ */
/* Parameter ramping helpers (engine)                                 */
/* ------------------------------------------------------------------ */

/** Smoothly ramp an AudioParam to a value, cancelling pending automation. */
export function rampParam(param: AudioParam, value: number, now: number, seconds: number): void {
  const target = Number.isFinite(value) ? value : 0;
  const t = Math.max(0.005, seconds);
  try {
    const p = param as AudioParam & { cancelAndHoldAtTime?: (time: number) => AudioParam };
    if (typeof p.cancelAndHoldAtTime === 'function') {
      p.cancelAndHoldAtTime(now);
    } else {
      param.cancelScheduledValues(now);
      param.setValueAtTime(Math.max(0.0001, param.value), now);
    }
    param.linearRampToValueAtTime(target, now + t);
  } catch {
    try {
      param.value = target;
    } catch {
      /* ignore */
    }
  }
}

/** Smoothly approach a value (good for continuous rain intensity changes). */
export function glideParam(param: AudioParam, value: number, now: number, timeConstant: number): void {
  const target = Number.isFinite(value) ? value : 0;
  try {
    const p = param as AudioParam & { cancelAndHoldAtTime?: (time: number) => AudioParam };
    if (typeof p.cancelAndHoldAtTime === 'function') {
      p.cancelAndHoldAtTime(now);
    } else {
      param.cancelScheduledValues(now);
      param.setValueAtTime(param.value, now);
    }
    param.setTargetAtTime(target, now, Math.max(0.02, timeConstant));
  } catch {
    try {
      param.value = target;
    } catch {
      /* ignore */
    }
  }
}
