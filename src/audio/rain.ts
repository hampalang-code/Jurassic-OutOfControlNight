/**
 * Tropical storm ambience bed: four filtered-noise layers (hiss, body,
 * drop patter, low wind) whose gains and filter cutoffs follow the
 * intensity curve in core.ts. Thunder and raindrop accents are separate
 * SFX; this bed never depends on the current music mood.
 */
import { clamp, clamp01, rainMix } from './core';
import { VoiceManager, glideParam, type NoiseBank, type NoiseColor, type Voice } from './dsp';

/** Bus trim applied to every layer's share of rainMix(). */
const LAYER_TRIM = 0.55;
/** Time constant for intensity changes (seconds). */
const INTENSITY_TAU = 0.32;

interface FilterConfig {
  type: BiquadFilterType;
  freq: number;
  q?: number;
  dynamic?: boolean;
}

interface Layer {
  voice: Voice;
  gain: GainNode;
  dynamicFilter: BiquadFilterNode | null;
}

const LAYERS: Array<{
  color: NoiseColor;
  filters: FilterConfig[];
  lfoRate: number;
  lfoDepth: number;
}> = [
  {
    color: 'white',
    filters: [
      { type: 'highpass', freq: 650, q: 0.5 },
      { type: 'lowpass', freq: 3200, q: 0.6, dynamic: true },
    ],
    lfoRate: 0.13,
    lfoDepth: 0.2,
  },
  {
    color: 'pink',
    filters: [
      { type: 'bandpass', freq: 760, q: 0.65, dynamic: true },
      { type: 'lowpass', freq: 2600, q: 0.5 },
    ],
    lfoRate: 0.09,
    lfoDepth: 0.22,
  },
  {
    color: 'white',
    filters: [
      { type: 'bandpass', freq: 3000, q: 1.6 },
      { type: 'lowpass', freq: 5600, q: 0.5 },
    ],
    lfoRate: 0.31,
    lfoDepth: 0.36,
  },
  {
    color: 'brown',
    filters: [
      { type: 'lowpass', freq: 160, q: 0.8, dynamic: true },
      { type: 'highpass', freq: 40, q: 0.5 },
    ],
    lfoRate: 0.06,
    lfoDepth: 0.45,
  },
];

export class RainPlayer {
  private readonly ctx: AudioContext;
  private readonly noise: NoiseBank;
  private readonly dest: AudioNode;
  private readonly vm: VoiceManager;
  private layers: Layer[] = [];
  private stopping = false;
  private stopTimer: ReturnType<typeof setTimeout> | null = null;
  private targetIntensity = 0;

  constructor(ctx: AudioContext, noise: NoiseBank, rainBus: AudioNode) {
    this.ctx = ctx;
    this.noise = noise;
    this.dest = rainBus;
    this.vm = new VoiceManager(ctx);
  }

  /** True while the bed is audible (not fading out). */
  get isActive(): boolean {
    return this.layers.length > 0 && !this.stopping;
  }

  get isStopping(): boolean {
    return this.stopping;
  }

  get intensity(): number {
    return this.targetIntensity;
  }

  get liveVoices(): number {
    return this.vm.total;
  }

  get stats(): { live: number; created: number; ended: number } {
    return { live: this.vm.total, created: this.vm.created, ended: this.vm.ended };
  }

  /**
   * Set storm intensity 0..1. Fades smoothly; 0 fades out and frees all
   * nodes shortly after. Safe to call before the context is running.
   */
  setIntensity(value: number): void {
    const x = clamp01(value);
    this.targetIntensity = x;
    if (this.ctx.state === 'closed') return;
    if (x <= 0.001) {
      this.stopNow(0.35);
      return;
    }
    if (this.layers.length === 0) {
      this.startLayers();
    } else if (this.stopping) {
      this.stopping = false;
      if (this.stopTimer !== null) {
        clearTimeout(this.stopTimer);
        this.stopTimer = null;
      }
    }
    if (this.layers.length > 0) this.applyMix(x, true);
  }

  /**
   * Fade out quickly and free every node. Used by stopAll and page hide.
   * A short fade prevents clicks; the context can be suspended right after.
   */
  stopNow(fade = 0.08): void {
    if (this.layers.length === 0) {
      this.stopping = false;
      if (this.stopTimer !== null) {
        clearTimeout(this.stopTimer);
        this.stopTimer = null;
      }
      return;
    }
    if (this.stopTimer !== null) {
      clearTimeout(this.stopTimer);
      this.stopTimer = null;
    }
    this.stopping = true;
    if (fade <= 0.005) {
      this.finish();
      return;
    }
    const now = this.ctx.currentTime;
    for (const layer of this.layers) {
      try {
        glideParam(layer.gain.gain, 0, now, Math.max(0.02, fade / 3));
      } catch {
        /* ignore */
      }
    }
    this.stopTimer = setTimeout(() => {
      this.stopTimer = null;
      this.finish();
    }, fade * 1000 + 90);
  }

  private finish(): void {
    if (this.stopTimer !== null) {
      clearTimeout(this.stopTimer);
      this.stopTimer = null;
    }
    this.stopping = false;
    for (const layer of this.layers) {
      try {
        layer.voice.forceDispose();
      } catch {
        /* ignore */
      }
    }
    this.layers = [];
  }

  private startLayers(): void {
    this.stopping = false;
    const layers: Layer[] = [];
    for (const spec of LAYERS) {
      const layer = this.buildLayer(spec);
      if (layer) layers.push(layer);
    }
    this.layers = layers;
    if (this.layers.length === 0) return;
    // Start silent so the first applyMix ramps in smoothly.
    const now = this.ctx.currentTime;
    for (const layer of this.layers) {
      try {
        layer.gain.gain.cancelScheduledValues(now);
        layer.gain.gain.setValueAtTime(0, now);
      } catch {
        /* ignore */
      }
    }
  }

  private buildLayer(spec: (typeof LAYERS)[number]): Layer | null {
    try {
      const ctx = this.ctx;
      const t0 = ctx.currentTime + 0.03;
      const voice = this.vm.create(this.dest, 'rain', Number.POSITIVE_INFINITY);
      const src = voice.addNode(ctx.createBufferSource());
      src.buffer = this.noise.get(spec.color);
      src.loop = true;

      let chain: AudioNode = src;
      let dynamicFilter: BiquadFilterNode | null = null;
      for (const fc of spec.filters) {
        const filter = voice.addNode(ctx.createBiquadFilter());
        filter.type = fc.type;
        filter.frequency.value = clamp(fc.freq, 20, 12000);
        filter.Q.value = clamp(fc.q ?? 0.7, 0.0001, 12);
        chain.connect(filter);
        chain = filter;
        if (fc.dynamic) dynamicFilter = filter;
      }

      const gain = voice.addNode(ctx.createGain());
      gain.gain.value = 0;
      chain.connect(gain);
      let tail: AudioNode = gain;

      if (spec.lfoDepth > 0) {
        const mod = voice.addNode(ctx.createGain());
        mod.gain.value = 1 - spec.lfoDepth;
        const lfo = voice.addNode(ctx.createOscillator());
        lfo.type = 'sine';
        lfo.frequency.value = spec.lfoRate;
        const lfoGain = voice.addNode(ctx.createGain());
        lfoGain.gain.value = spec.lfoDepth;
        lfo.connect(lfoGain);
        lfoGain.connect(mod.gain);
        gain.connect(mod);
        tail = mod;
        voice.addSource(lfo, t0, t0 + 7200);
      }

      tail.connect(voice.out);
      voice.addSource(src, t0, t0 + 7200);
      return { voice, gain, dynamicFilter };
    } catch {
      return null;
    }
  }

  private applyMix(intensity: number, smooth: boolean): void {
    if (this.layers.length === 0) return;
    const mix = rainMix(intensity);
    const now = this.ctx.currentTime;
    const targets = [mix.hiss, mix.body, mix.patter, mix.wind].map((v) => v * LAYER_TRIM);
    const cutoffs: Array<number | null> = [mix.hissCutoff, mix.bodyCutoff, null, mix.windCutoff];
    for (let i = 0; i < this.layers.length; i++) {
      const layer = this.layers[i];
      const targetGain = targets[i] ?? 0;
      if (smooth) {
        glideParam(layer.gain.gain, targetGain, now, INTENSITY_TAU);
      } else {
        try {
          layer.gain.gain.cancelScheduledValues(now);
          layer.gain.gain.setValueAtTime(targetGain, now);
        } catch {
          /* ignore */
        }
      }
      const cutoff = cutoffs[i];
      if (layer.dynamicFilter && typeof cutoff === 'number') {
        if (smooth) {
          glideParam(layer.dynamicFilter.frequency, cutoff, now, INTENSITY_TAU);
        } else {
          try {
            layer.dynamicFilter.frequency.cancelScheduledValues(now);
            layer.dynamicFilter.frequency.setValueAtTime(cutoff, now);
          } catch {
            /* ignore */
          }
        }
      }
    }
  }
}
