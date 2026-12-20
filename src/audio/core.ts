/**
 * Pure logic for the soundscape: original theme motif, mood songbook
 * metadata, SFX throttle policy, rain curve and volume mapping.
 *
 * This module touches no browser APIs so it can be unit tested in Node.
 */
import type { MusicMood, MoodId, SfxName } from './types';

/**
 * v1.1 moods first (stable order), then the v2.0 realistic survival moods:
 *   day       overcast tropical adventure / tense wonder
 *   night     dark stormy survival dread
 *   safehouse warm intimate respite (amber)
 *   boss      huge T-Rex pursuit, escalating
 *   dawn      release / relief, resolved major motif, bittersweet
 */
export const MOOD_IDS: readonly MoodId[] = [
  'title',
  'select',
  'jungle',
  'chase',
  'interior',
  'climax',
  'ending',
  'day',
  'night',
  'safehouse',
  'boss',
  'dawn',
];

export const MUSIC_MOODS: readonly MusicMood[] = ['silence', ...MOOD_IDS];

/* ------------------------------------------------------------------ */
/* Original theme: the "Nightfall" motif                              */
/* ------------------------------------------------------------------ */

/**
 * Five-note motif, stated in semitones above the tonic:
 *   1 - b3 - 5 - 4 - 2   (e.g. D - F - A - G - E in D minor)
 * It is deliberately NOT the film theme: an angular up-up-down-down
 * contour that can be stretched, compressed, sequenced over any chord
 * and finally lifted into the major mode for the dawn ending.
 */
export const MOTIF_MINOR: readonly number[] = [0, 3, 7, 5, 2];
export const MOTIF_MAJOR: readonly number[] = [0, 4, 7, 5, 2];

/** Beat offsets (in beats, 4/4) of the five notes inside an 8-beat phrase. */
export const MOTIF_RHYTHM: readonly number[] = [0, 1.5, 2.5, 4.5, 5.5];
/** Note lengths in beats for the same phrase. */
export const MOTIF_LENGTHS: readonly number[] = [1.4, 0.9, 1.8, 0.9, 2.0];

export interface MotifNote {
  index: number;
  midi: number;
  /** Beat offset from the beginning of the phrase. */
  beat: number;
  /** Length in beats. */
  beats: number;
}

export interface MotifOptions {
  startBeat?: number;
  tonic: number;
  intervals?: readonly number[];
  rhythm?: readonly number[];
  lengths?: readonly number[];
  /** Multiply beat positions and lengths (e.g. 0.5 for a fast chase statement). */
  beatScale?: number;
}

/** Expand the shared motif into concrete note events (absolute beats). */
export function motifNotes(opts: MotifOptions): MotifNote[] {
  const intervals = opts.intervals ?? MOTIF_MINOR;
  const rhythm = opts.rhythm ?? MOTIF_RHYTHM;
  const lengths = opts.lengths ?? MOTIF_LENGTHS;
  const startBeat = opts.startBeat ?? 0;
  const scale = opts.beatScale ?? 1;
  const count = Math.min(intervals.length, rhythm.length, lengths.length);
  const out: MotifNote[] = [];
  for (let i = 0; i < count; i++) {
    out.push({
      index: i,
      midi: opts.tonic + intervals[i],
      beat: startBeat + rhythm[i] * scale,
      beats: lengths[i] * scale,
    });
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Harmony & mood songbook                                            */
/* ------------------------------------------------------------------ */

export interface ChordDef {
  /** MIDI root used by bass instruments (around octave 2). */
  bass: number;
  /** MIDI voicing used by pads / brass / choir (around octave 3). */
  pad: readonly number[];
  label: string;
}

export const CHORDS: Record<string, ChordDef> = {
  Dm: { bass: 38, pad: [50, 53, 57], label: 'Dm' },
  Bb: { bass: 34, pad: [46, 50, 53], label: 'Bb' },
  F: { bass: 41, pad: [53, 57, 60], label: 'F' },
  C: { bass: 36, pad: [48, 52, 55], label: 'C' },
  Gm: { bass: 43, pad: [55, 58, 62], label: 'Gm' },
  A: { bass: 45, pad: [45, 49, 52], label: 'A' },
  D: { bass: 38, pad: [50, 54, 57], label: 'D' },
  G: { bass: 43, pad: [43, 47, 50], label: 'G' },
  Bm: { bass: 47, pad: [47, 50, 54], label: 'Bm' },
  // v2.0 additions: ii in D major (safehouse / dawn), bII in D minor (boss).
  Em: { bass: 40, pad: [52, 55, 59], label: 'Em' },
  Eb: { bass: 39, pad: [51, 55, 58], label: 'Eb' },
};

export const BEATS_PER_BAR = 4;
/** Scheduler grid: 16th notes (4 steps per beat). */
export const STEPS_PER_BEAT = 4;

export interface MoodSpec {
  id: MoodId;
  label: string;
  /** Short programme note shown in the preview page. */
  description: string;
  bpm: number;
  bars: number;
  /** MIDI tonic of the motif statement. */
  tonic: number;
  /** Semitone intervals of the shared motif in this mood. */
  motif: readonly number[];
  /** One chord name (key of CHORDS) per bar; looped. */
  chords: readonly string[];
  /** Crossfade timing (seconds). */
  fadeIn: number;
  fadeOut: number;
  /** Music-bus trim (0..1). */
  trim: number;
}

export const MOOD_SPECS: Record<MoodId, MoodSpec> = {
  title: {
    id: 'title',
    label: '标题 · 夜雨序曲',
    description: '60 BPM · D 小调：低弦铺底、圆号质感主题、定音鼓与微光钟声，庄严悬疑。',
    bpm: 60,
    bars: 8,
    tonic: 62,
    motif: MOTIF_MINOR,
    chords: ['Dm', 'Bb', 'F', 'C', 'Dm', 'Bb', 'Gm', 'A'],
    fadeIn: 2.0,
    fadeOut: 1.8,
    trim: 0.94,
  },
  select: {
    id: 'select',
    label: '选角 · 暗流脉冲',
    description: '92 BPM · D 小调：克制的软脉冲与拨弦琶音，主题以钟琴碎片浮现。',
    bpm: 92,
    bars: 8,
    tonic: 74,
    motif: MOTIF_MINOR,
    chords: ['Dm', 'Bb', 'F', 'C', 'Dm', 'Bb', 'F', 'C'],
    fadeIn: 1.6,
    fadeOut: 1.4,
    trim: 0.98,
  },
  jungle: {
    id: 'jungle',
    label: '雨林 · 低鸣与鼓',
    description: '80 BPM · D 小调：木琴/马林巴主题、手鼓、沙锤与低鸣铺底，暗藏悬念。',
    bpm: 80,
    bars: 8,
    tonic: 62,
    motif: MOTIF_MINOR,
    chords: ['Dm', 'Dm', 'Bb', 'C', 'Dm', 'Dm', 'Gm', 'A'],
    fadeIn: 2.2,
    fadeOut: 1.8,
    trim: 0.96,
  },
  chase: {
    id: 'chase',
    label: '追逐 · 破栏狂奔',
    description: '140 BPM · D 小调：强节奏鼓组、十六分低音固定音型、短促铜管主题。',
    bpm: 140,
    bars: 8,
    tonic: 74,
    motif: MOTIF_MINOR,
    chords: ['Dm', 'Dm', 'Bb', 'C', 'Dm', 'Dm', 'Bb', 'A'],
    fadeIn: 1.1,
    fadeOut: 1.0,
    trim: 0.94,
  },
  interior: {
    id: 'interior',
    label: '室内 · 心跳与金属',
    description: '84 BPM · D 和声小调：心跳低鼓、钟琴主题、稀疏金属敲击与不安弦乐。',
    bpm: 84,
    bars: 8,
    tonic: 74,
    motif: MOTIF_MINOR,
    chords: ['Dm', 'Bb', 'Gm', 'A', 'Dm', 'Bb', 'Gm', 'A'],
    fadeIn: 1.8,
    fadeOut: 1.6,
    trim: 0.92,
  },
  climax: {
    id: 'climax',
    label: '终局 · 恐龙乱斗',
    description: '148 BPM · D 小调：大战鼓、铜管和弦、合唱感合成与快速主题，高能推进。',
    bpm: 148,
    bars: 8,
    tonic: 74,
    motif: MOTIF_MINOR,
    chords: ['Dm', 'Bb', 'F', 'C', 'Dm', 'Bb', 'Gm', 'A'],
    fadeIn: 1.1,
    fadeOut: 1.0,
    trim: 0.92,
  },
  ending: {
    id: 'ending',
    label: '结局 · 黎明',
    description: '74 BPM · D 大调：主题升入大调，暖弦、合唱“呜”声、钢琴琶音与晨钟，释然温暖。',
    bpm: 74,
    bars: 8,
    tonic: 62,
    motif: MOTIF_MAJOR,
    chords: ['D', 'G', 'Bm', 'A', 'D', 'G', 'A', 'D'],
    fadeIn: 2.4,
    fadeOut: 2.2,
    trim: 0.98,
  },
  /* ------------------------- v2.0 moods ------------------------- */
  day: {
    id: 'day',
    label: '白昼 · 过云雨林',
    description: '104 BPM · D 小调：长笛与马林巴主题、轻手鼓/沙锤/木鱼、空气感高垫与暖低音，过云雨林里的探险与隐忧。',
    bpm: 104,
    bars: 8,
    tonic: 74,
    motif: MOTIF_MINOR,
    chords: ['Dm', 'G', 'Bb', 'C', 'Dm', 'F', 'Gm', 'A'],
    fadeIn: 2.0,
    fadeOut: 1.8,
    trim: 0.94,
  },
  night: {
    id: 'night',
    label: '长夜 · 风暴求生',
    description: '66 BPM · D 小调：低鸣暗流、远雷般脉冲、稀疏钟琴与低圆号主题，风暴长夜的生存恐惧。',
    bpm: 66,
    bars: 8,
    tonic: 62,
    motif: MOTIF_MINOR,
    chords: ['Dm', 'Dm', 'Bb', 'Gm', 'Dm', 'Bb', 'Em', 'A'],
    fadeIn: 2.4,
    fadeOut: 2.2,
    trim: 0.94,
  },
  safehouse: {
    id: 'safehouse',
    label: '安全屋 · 琥珀暖光',
    description: '78 BPM · D 大调：指弹吉他、电钢琴与暖垫、轻刷鼓与沙锤，琥珀色灯光下的亲密喘息；大调主题温柔陈述。',
    bpm: 78,
    bars: 8,
    tonic: 62,
    motif: MOTIF_MAJOR,
    chords: ['D', 'Bm', 'Em', 'A', 'D', 'G', 'Bm', 'A'],
    fadeIn: 1.8,
    fadeOut: 1.6,
    trim: 0.92,
  },
  boss: {
    id: 'boss',
    label: '霸王龙 · 猎场狂奔',
    description: '156 BPM · D 小调（降 II 级压迫）：重低音太鼓/战鼓、低弦、铜管感合成渐强与主题碎片，层层升级的霸王龙追猎。',
    bpm: 156,
    bars: 8,
    tonic: 62,
    motif: MOTIF_MINOR,
    chords: ['Dm', 'Dm', 'Eb', 'Dm', 'Dm', 'Bb', 'Eb', 'A'],
    fadeIn: 1.0,
    fadeOut: 0.9,
    trim: 0.92,
  },
  dawn: {
    id: 'dawn',
    label: '破晓 · 释然',
    description: '70 BPM · D 大调：暖弦与晨光高垫、圆号/长笛大调主题、钢琴琶音与晨钟、合唱“呜”声，释然中带着不舍。',
    bpm: 70,
    bars: 8,
    tonic: 62,
    motif: MOTIF_MAJOR,
    chords: ['D', 'A', 'Bm', 'G', 'D', 'Em', 'A', 'D'],
    fadeIn: 2.4,
    fadeOut: 2.2,
    trim: 0.96,
  },
};

/** Total 16th-note steps in one loop of a mood. */
export function moodTotalSteps(spec: MoodSpec): number {
  return spec.bars * BEATS_PER_BAR * STEPS_PER_BEAT;
}

/** Seconds per 16th-note grid step. */
export function moodStepSeconds(spec: MoodSpec): number {
  return 60 / spec.bpm / STEPS_PER_BEAT;
}

/* ------------------------------------------------------------------ */
/* SFX inventory, throttle policy and mix trims                       */
/* ------------------------------------------------------------------ */

/** v1 soundscape first (31, stable order), then the 25 v2.0 additions. */
export const SFX_NAMES: readonly SfxName[] = [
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
  // v2.0 realistic-leaning additions (25)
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

/** Total number of SFX builders / policies (56 in v2.0). */
export const SFX_COUNT = SFX_NAMES.length;
/** Total number of playable music moods, excluding silence (12 in v2.0). */
export const MOOD_COUNT = MOOD_IDS.length;

export interface SfxPolicy {
  /** Minimum wall-clock gap between accepted plays of the same sound. */
  cooldownMs: number;
  /** How long the sound occupies a concurrency slot. */
  durationMs: number;
  /** Maximum simultaneous instances of this sound. */
  maxConcurrent: number;
  /** Per-sound mix trim (multiplied by the caller's opts.volume). */
  gain: number;
}

export const SFX_POLICY: Record<SfxName, SfxPolicy> = {
  ui_click: { cooldownMs: 45, durationMs: 140, maxConcurrent: 4, gain: 0.8 },
  ui_back: { cooldownMs: 60, durationMs: 220, maxConcurrent: 4, gain: 0.8 },
  ui_confirm: { cooldownMs: 80, durationMs: 420, maxConcurrent: 3, gain: 0.85 },
  step: { cooldownMs: 105, durationMs: 240, maxConcurrent: 4, gain: 0.72 },
  dodge: { cooldownMs: 130, durationMs: 380, maxConcurrent: 3, gain: 0.85 },
  hit: { cooldownMs: 45, durationMs: 300, maxConcurrent: 5, gain: 0.95 },
  hurt: { cooldownMs: 200, durationMs: 520, maxConcurrent: 3, gain: 0.95 },
  roar_trex: { cooldownMs: 1200, durationMs: 2400, maxConcurrent: 2, gain: 1.0 },
  roar_raptor: { cooldownMs: 380, durationMs: 700, maxConcurrent: 3, gain: 0.9 },
  bark_dilo: { cooldownMs: 420, durationMs: 700, maxConcurrent: 3, gain: 0.85 },
  spit: { cooldownMs: 300, durationMs: 500, maxConcurrent: 3, gain: 0.85 },
  stampede: { cooldownMs: 1600, durationMs: 2100, maxConcurrent: 2, gain: 0.95 },
  skill_grant: { cooldownMs: 350, durationMs: 1500, maxConcurrent: 2, gain: 0.9 },
  skill_sattler: { cooldownMs: 350, durationMs: 1500, maxConcurrent: 2, gain: 0.9 },
  skill_malcolm: { cooldownMs: 350, durationMs: 1400, maxConcurrent: 2, gain: 0.9 },
  skill_muldoon: { cooldownMs: 400, durationMs: 1200, maxConcurrent: 2, gain: 0.9 },
  trap: { cooldownMs: 280, durationMs: 1100, maxConcurrent: 3, gain: 0.95 },
  flare: { cooldownMs: 350, durationMs: 1300, maxConcurrent: 2, gain: 0.9 },
  tranq: { cooldownMs: 110, durationMs: 350, maxConcurrent: 4, gain: 0.85 },
  hammer: { cooldownMs: 110, durationMs: 500, maxConcurrent: 4, gain: 0.95 },
  zap: { cooldownMs: 160, durationMs: 600, maxConcurrent: 3, gain: 0.9 },
  pickup: { cooldownMs: 65, durationMs: 500, maxConcurrent: 3, gain: 0.85 },
  archive: { cooldownMs: 450, durationMs: 1600, maxConcurrent: 2, gain: 0.95 },
  checkpoint: { cooldownMs: 650, durationMs: 1700, maxConcurrent: 2, gain: 0.95 },
  radio: { cooldownMs: 150, durationMs: 500, maxConcurrent: 3, gain: 0.8 },
  alarm: { cooldownMs: 850, durationMs: 1600, maxConcurrent: 2, gain: 0.9 },
  thunder: { cooldownMs: 1800, durationMs: 3400, maxConcurrent: 2, gain: 1.0 },
  boat: { cooldownMs: 1400, durationMs: 2400, maxConcurrent: 2, gain: 0.95 },
  fail: { cooldownMs: 900, durationMs: 2300, maxConcurrent: 1, gain: 0.95 },
  personal_done: { cooldownMs: 850, durationMs: 2000, maxConcurrent: 2, gain: 0.95 },
  heartbeat: { cooldownMs: 450, durationMs: 800, maxConcurrent: 2, gain: 0.95 },
  /* ------------------------- v2.0 additions ------------------------- */
  gun_pistol: { cooldownMs: 70, durationMs: 480, maxConcurrent: 4, gain: 1.0 },
  gun_shotgun: { cooldownMs: 140, durationMs: 1100, maxConcurrent: 2, gain: 1.05 },
  gun_rifle: { cooldownMs: 130, durationMs: 1000, maxConcurrent: 3, gain: 1.05 },
  gun_tranq: { cooldownMs: 110, durationMs: 420, maxConcurrent: 3, gain: 0.9 },
  gun_flare: { cooldownMs: 160, durationMs: 900, maxConcurrent: 3, gain: 0.95 },
  reload: { cooldownMs: 260, durationMs: 900, maxConcurrent: 2, gain: 0.9 },
  dry_fire: { cooldownMs: 110, durationMs: 180, maxConcurrent: 3, gain: 0.8 },
  shell_drop: { cooldownMs: 80, durationMs: 420, maxConcurrent: 4, gain: 0.85 },
  hit_flesh: { cooldownMs: 40, durationMs: 280, maxConcurrent: 5, gain: 0.95 },
  dino_hurt: { cooldownMs: 140, durationMs: 800, maxConcurrent: 3, gain: 0.95 },
  dino_death: { cooldownMs: 650, durationMs: 1900, maxConcurrent: 2, gain: 1.0 },
  dino_limp: { cooldownMs: 380, durationMs: 800, maxConcurrent: 3, gain: 0.95 },
  body_fall: { cooldownMs: 160, durationMs: 620, maxConcurrent: 3, gain: 0.9 },
  explosion: { cooldownMs: 420, durationMs: 2100, maxConcurrent: 2, gain: 1.0 },
  pickup_weapon: { cooldownMs: 120, durationMs: 650, maxConcurrent: 3, gain: 0.95 },
  pickup_ammo: { cooldownMs: 70, durationMs: 440, maxConcurrent: 4, gain: 0.95 },
  pickup_item: { cooldownMs: 65, durationMs: 420, maxConcurrent: 4, gain: 0.95 },
  craft: { cooldownMs: 240, durationMs: 1150, maxConcurrent: 2, gain: 0.9 },
  upgrade: { cooldownMs: 500, durationMs: 1400, maxConcurrent: 2, gain: 0.95 },
  save: { cooldownMs: 350, durationMs: 900, maxConcurrent: 2, gain: 0.9 },
  quest: { cooldownMs: 450, durationMs: 1100, maxConcurrent: 2, gain: 0.95 },
  event_alert: { cooldownMs: 700, durationMs: 1100, maxConcurrent: 2, gain: 0.9 },
  supply_drop: { cooldownMs: 800, durationMs: 1900, maxConcurrent: 2, gain: 1.0 },
  splinter: { cooldownMs: 60, durationMs: 400, maxConcurrent: 5, gain: 0.95 },
  wood_break: { cooldownMs: 130, durationMs: 800, maxConcurrent: 4, gain: 0.95 },
};

/** Hard ceiling on simultaneous SFX instances across all sounds. */
export const SFX_GLOBAL_MAX = 28;

export const SFX_LABELS: Record<SfxName, string> = {
  ui_click: '界面点击',
  ui_back: '返回',
  ui_confirm: '确认',
  step: '脚步（泥地/碎石）',
  dodge: '闪避冲刺',
  hit: '近战命中',
  hurt: '受伤',
  roar_trex: '霸王龙咆哮',
  roar_raptor: '迅猛龙嘶吼',
  bark_dilo: '双脊龙吠叫',
  spit: '毒液喷吐',
  stampede: '似鸡龙群奔',
  skill_grant: '猎食者直觉 · 扫描脉冲',
  skill_sattler: '急救处置 · 医疗充能',
  skill_malcolm: '混沌诱饵 · 电子信号',
  skill_muldoon: '猎场陷阱 · 金属合拢',
  trap: '陷阱触发',
  flare: '信号弹',
  tranq: '麻醉镖',
  hammer: '地质锤',
  zap: '电击棒',
  pickup: '拾取',
  archive: '园区档案',
  checkpoint: '检查点',
  radio: '无线电',
  alarm: '警报',
  thunder: '雷声',
  boat: '船笛',
  fail: '失败',
  personal_done: '专属节点完成',
  heartbeat: '心跳',
  /* ------------------------- v2.0 additions ------------------------- */
  gun_pistol: '手枪射击',
  gun_shotgun: '霰弹枪射击',
  gun_rifle: '步枪射击',
  gun_tranq: '麻醉枪发射',
  gun_flare: '信号枪发射',
  reload: '换弹',
  dry_fire: '空仓击锤',
  shell_drop: '弹壳落地',
  hit_flesh: '命中肉体',
  dino_hurt: '恐龙受伤',
  dino_death: '恐龙死亡',
  dino_limp: '恐龙跛行',
  body_fall: '倒地',
  explosion: '爆炸',
  pickup_weapon: '拾取武器',
  pickup_ammo: '拾取弹药',
  pickup_item: '拾取物品',
  craft: '制作',
  upgrade: '基地升级',
  save: '存档',
  quest: '任务完成',
  event_alert: '事件警报',
  supply_drop: '空投补给',
  splinter: '灌木/木屑碎裂',
  wood_break: '木质障碍断裂',
};

export const SFX_NOTES: Partial<Record<SfxName, string>> = {
  step: '泥地脚步：低闷踏地 + 湿润碎石噪声；引擎内置 105ms 节流并随机化音高/声像，可随行走逐帧或逐拍调用。',
  heartbeat: '单次“扑通”双拍（约 0.55s）；低血/危险时每 0.7–1.0s 调一次即可形成心跳循环，引擎节流 450ms。',
  roar_trex: '低频锯齿+次低音+棕噪咆哮，滤波限带避免刺耳；冷却 1.2s。',
  roar_raptor: '短促尖锐的两段式嘶吼（约 0.55s），中高频限带。',
  stampede: '似鸡龙群奔：由远及近的碎步踏地 + 低频隆隆 + 受惊短鸣。',
  skill_grant: '声呐扫描三连 ping + 心跳低脉冲 + 上扫噪声。',
  skill_sattler: '医疗充能：上行暖垫 + 三音钟琴 + 柔光噪声。',
  skill_malcolm: '诱饵信号：电子三连音 + 颤音滑哨 + 数据噪声。',
  skill_muldoon: '陷阱布设：棘轮上弦 + 金属夹合拢 + 低频落锁。',
  trap: '陷阱触发：重夹合拢 + 链条抖动 + 金属余振。',
  fail: '失败：主题动机下行小调变奏 + 低鼓。',
  personal_done: '专属节点完成：主题动机大调上行 + 晨钟 + 暖垫。',
  /* v2.0 realistic-leaning effects */
  gun_pistol: '手枪：极短高频爆裂 + 低频枪身冲击 + 约 0.35s 尾音；冷却 70ms，适配 0.32s 射速。',
  gun_shotgun: '霰弹枪：低频轰响 + 5 发弹丸错位噪声（约 8–20ms 间隔）+ 长尾音 + 约 0.35s 处泵动上膛；冷却 140ms。',
  gun_rifle: '步枪：超声速尖锐爆裂 + 低频冲击 + 两次延迟回响（山/围栏反射）；冷却 130ms。',
  gun_tranq: '麻醉枪：气动“噗”声 + 短促气阀泄压 + 尾部机械轻响，低侵略性。',
  gun_flare: '信号枪：发射“嘭”声 + 上扬/下坠哨音 + 燃烧嘶声拖尾。',
  reload: '换弹：弹匣释放、抽出、插入、拉栓四段机械声（约 0.8s）；冷却 260ms。',
  dry_fire: '空仓：击锤空响 + 弹簧轻颤。',
  shell_drop: '弹壳落地：两到三声高频黄铜叮当，随机错位与声像。',
  hit_flesh: '命中肉体：低频闷响 + 带通噪声湿击 + 短促组织感摩擦。',
  dino_hurt: '恐龙受伤：短促痛吼（下滑锯齿 + 共振峰 + 喘息噪声）。',
  dino_death: '恐龙死亡：下滑长嘶吼 + 失力喘息 + 沉重倒地闷响，约 1.7s。',
  dino_limp: '恐龙跛行：不均拖步 + 低哑呜咽 + 擦地声。',
  body_fall: '倒地：沉重身体落地 + 衣物/泥水摩擦 + 装备轻响。',
  explosion: '爆炸：低频冲击波 + 宽带噪声爆裂 + 碎片二次爆点 + 长尾隆隆，约 1.9s。',
  pickup_weapon: '拾取武器：金属上膛/滑动 + 上行确认音。',
  pickup_ammo: '拾取弹药：弹药盒/黄铜碰撞 + 轻确认音。',
  pickup_item: '拾取物品：柔和上行短音 + 细小闪光。',
  craft: '制作：工具敲击 + 棘轮 + 完成提示音。',
  upgrade: '基地升级：机械锁止 + 大调上行琶音 + 暖垫扩散。',
  save: '存档：双音确认 + 暖垫，安静不打断氛围。',
  quest: '任务完成：主题动机大调三音上行 + 钟声。',
  event_alert: '事件警报：三连双音警报 + 无线电噪底，紧张但不过分刺耳。',
  supply_drop: '空投补给：由远及近的引擎/伞降风声 + 箱体落地 + 信标提示。',
  splinter: '灌木/木屑碎裂：高频干脆断裂 + 碎屑散落。',
  wood_break: '木质障碍断裂：主断裂 + 连续木纤维崩裂 + 碎块落地。',
};

/* ------------------------------------------------------------------ */
/* SFX gate: cooldown + per-sound concurrency + global concurrency    */
/* ------------------------------------------------------------------ */

export type SfxSkipReason = 'cooldown' | 'limit';

export interface SfxLease {
  name: SfxName;
  startedAt: number;
  expiresAt: number;
}

export type SfxAcquireResult =
  | { ok: true; lease: SfxLease }
  | { ok: false; reason: SfxSkipReason };

/**
 * Token-bucket style gate. Leases expire by wall-clock time, so a suspended
 * or throttled tab can never leave a sound permanently marked as playing.
 */
export class SfxGate {
  private readonly lastStarted = new Map<SfxName, number>();
  private leases: SfxLease[] = [];
  private readonly globalMax: number;
  private readonly policy: Record<SfxName, SfxPolicy>;

  constructor(globalMax: number = SFX_GLOBAL_MAX, policy: Record<SfxName, SfxPolicy> = SFX_POLICY) {
    this.globalMax = globalMax;
    this.policy = policy;
  }

  private prune(nowMs: number): void {
    if (this.leases.length === 0) return;
    this.leases = this.leases.filter((lease) => lease.expiresAt > nowMs);
  }

  /** Check cooldown + concurrency and reserve a slot when accepted. */
  tryAcquire(name: SfxName, nowMs: number): SfxAcquireResult {
    const policy = this.policy[name];
    if (!policy) return { ok: false, reason: 'limit' };
    this.prune(nowMs);
    const last = this.lastStarted.get(name);
    if (last !== undefined && nowMs - last < policy.cooldownMs) {
      return { ok: false, reason: 'cooldown' };
    }
    let sameName = 0;
    for (const lease of this.leases) {
      if (lease.name === name) sameName += 1;
    }
    if (sameName >= policy.maxConcurrent || this.leases.length >= this.globalMax) {
      return { ok: false, reason: 'limit' };
    }
    const lease: SfxLease = {
      name,
      startedAt: nowMs,
      expiresAt: nowMs + policy.durationMs,
    };
    this.leases.push(lease);
    this.lastStarted.set(name, nowMs);
    return { ok: true, lease };
  }

  activeCount(nowMs: number, name?: SfxName): number {
    this.prune(nowMs);
    if (name === undefined) return this.leases.length;
    let count = 0;
    for (const lease of this.leases) {
      if (lease.name === name) count += 1;
    }
    return count;
  }

  remainingCooldown(name: SfxName, nowMs: number): number {
    const last = this.lastStarted.get(name);
    if (last === undefined) return 0;
    const policy = this.policy[name];
    if (!policy) return 0;
    return Math.max(0, policy.cooldownMs - (nowMs - last));
  }

  reset(): void {
    this.leases = [];
    this.lastStarted.clear();
  }
}

/* ------------------------------------------------------------------ */
/* Rain curve                                                         */
/* ------------------------------------------------------------------ */

export interface RainMix {
  /** High rain hiss layer gain (0..~1). */
  hiss: number;
  /** Mid rain body layer gain. */
  body: number;
  /** Fine "patter" droplets layer gain. */
  patter: number;
  /** Low wind / distant downpour rumble gain. */
  wind: number;
  /** Filter cutoffs (Hz) that open up as the storm intensifies. */
  hissCutoff: number;
  bodyCutoff: number;
  windCutoff: number;
}

/**
 * Map 0..1 storm intensity onto layer gains and filter cutoffs.
 * Monotonic, zero at 0 and shaped so light rain is a soft hiss rather
 * than a wall of noise. Engine multiplies these by its rain bus trim.
 */
export function rainMix(intensity: number): RainMix {
  const x = clamp01(intensity);
  if (x <= 0) {
    return { hiss: 0, body: 0, patter: 0, wind: 0, hissCutoff: 1700, bodyCutoff: 520, windCutoff: 120 };
  }
  const c = Math.pow(x, 1.2);
  return {
    hiss: 0.46 * c,
    body: 0.78 * c * (0.62 + 0.38 * x),
    patter: 0.28 * Math.pow(x, 1.65),
    wind: 0.58 * Math.pow(x, 1.55),
    hissCutoff: 1700 + 3600 * x,
    bodyCutoff: 520 + 480 * x,
    windCutoff: 120 + 90 * x,
  };
}

/* ------------------------------------------------------------------ */
/* Numeric helpers                                                    */
/* ------------------------------------------------------------------ */

export function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

export function clamp01(value: number): number {
  return clamp(value, 0, 1);
}

export function clampVolume(value: number): number {
  return clamp01(value);
}

export function clampRate(value: number): number {
  return clamp(value, 0.5, 2);
}

/** 0..1 user volume -> linear master gain (perceptual-ish curve). */
export function masterGainFor(volume: number): number {
  return Math.pow(clamp01(volume), 1.5);
}

/** MIDI note number -> Hz. */
export function mtof(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

/** Tiny deterministic PRNG (mulberry32) for repeatable pattern variation. */
export function createRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
