/**
 * GENERATED voice-over manifest for 《侏罗纪公园：失控之夜》 — do not edit by hand.
 *
 * Built by `scripts/voice/build-manifest.mjs` from the generated clips under
 * `public/voice/` (spec: `artifacts/voice/spec.json`). Rerun the pipeline in
 * `scripts/voice/README.md` after changing copy, casting or audio.
 *
 * Every narration clip is a local, build-time-generated MP3 under
 * `public/voice/`. Nothing is fetched from third parties at runtime.
 *
 * Lookup model:
 *  - RADIO lines and personal-node `completeText` are spoken by a cast member
 *    and addressed by `speechVoiceKey(speaker, text)` (stable FNV-1a hash of
 *    the length-prefixed `speaker.length + ':' + speaker + text`; the display
 *    text is unchanged, and the length prefix keeps the encoding unambiguous).
 *  - Prologue, chapter cards, archives and endings have explicit keys:
 *    `prologue`, `chapter:1..3`, `archive:<id>`, `ending:<character>:<tier>`.
 *
 * Snapshot: 105 clips · 1487832 ms (24m 48s) · 8926992 bytes · generatedAt 2026-12-19T15:01:31.206Z
 * Speaker -> cast role: 哈蒙德=hammond、格兰特=grant、萨特勒=sattler、马尔科姆=malcolm、穆尔多=muldoon、电台=radio、系统广播=system、艾伦·格兰特=grant、艾莉·萨特勒=sattler、伊恩·马尔科姆=malcolm、罗伯特·穆尔多=muldoon、旁白=narrator
 */
export type VoiceGroup = 'radio' | 'node' | 'prologue' | 'card' | 'ending' | 'archive';

export interface VoiceClip {
  /** Relative to the app base (`voice/...`). */
  file: string;
  durationMs: number;
  group: VoiceGroup;
  /** Apply the radio filter chain when playing. */
  radio: boolean;
  speaker: string;
  /** Stable human-readable source (`radio:ch1_intro:0`, `node:grant:1`, …). */
  source: string;
}

export interface VoiceCastEntry {
  voice: string;
  rate: string;
  pitch: string;
  note: string;
}

export const VOICE_CLIPS: Record<string, VoiceClip> = {
  // ---- radio (72) — RADIO 全量 34 组 / 72 行 ----
  'speech:b799e670': { file: 'voice/radio/prologue-0.mp3', durationMs: 7560, group: 'radio', radio: true, speaker: '哈蒙德', source: 'radio:prologue:0' },
  'speech:97303a55': { file: 'voice/radio/prologue-1.mp3', durationMs: 6912, group: 'radio', radio: true, speaker: '哈蒙德', source: 'radio:prologue:1' },
  'speech:e5c557c6': { file: 'voice/radio/prologue-2.mp3', durationMs: 8016, group: 'radio', radio: true, speaker: '哈蒙德', source: 'radio:prologue:2' },
  'speech:81e10dfe': { file: 'voice/radio/ch1_intro-0.mp3', durationMs: 8256, group: 'radio', radio: true, speaker: '电台', source: 'radio:ch1_intro:0' },
  'speech:7512dc43': { file: 'voice/radio/ch1_intro-1.mp3', durationMs: 7176, group: 'radio', radio: true, speaker: '哈蒙德', source: 'radio:ch1_intro:1' },
  'speech:614d7daf': { file: 'voice/radio/ch1_intro-2.mp3', durationMs: 7848, group: 'radio', radio: true, speaker: '哈蒙德', source: 'radio:ch1_intro:2' },
  'speech:57254f8a': { file: 'voice/radio/ch1_stampede-0.mp3', durationMs: 6720, group: 'radio', radio: true, speaker: '格兰特', source: 'radio:ch1_stampede:0' },
  'speech:95340182': { file: 'voice/radio/ch1_stampede-1.mp3', durationMs: 5040, group: 'radio', radio: true, speaker: '哈蒙德', source: 'radio:ch1_stampede:1' },
  'speech:fd7fd009': { file: 'voice/radio/ch1_brachiosaurus-0.mp3', durationMs: 7440, group: 'radio', radio: true, speaker: '哈蒙德', source: 'radio:ch1_brachiosaurus:0' },
  'speech:39c1a6e9': { file: 'voice/radio/ch1_brachiosaurus-1.mp3', durationMs: 6264, group: 'radio', radio: true, speaker: '萨特勒', source: 'radio:ch1_brachiosaurus:1' },
  'speech:acd7bd37': { file: 'voice/radio/ch1_dilophosaurus-0.mp3', durationMs: 8376, group: 'radio', radio: true, speaker: '穆尔多', source: 'radio:ch1_dilophosaurus:0' },
  'speech:e77093f4': { file: 'voice/radio/ch1_dilophosaurus-1.mp3', durationMs: 5976, group: 'radio', radio: true, speaker: '萨特勒', source: 'radio:ch1_dilophosaurus:1' },
  'speech:3d21f1b4': { file: 'voice/radio/ch1_triceratops-0.mp3', durationMs: 7200, group: 'radio', radio: true, speaker: '哈蒙德', source: 'radio:ch1_triceratops:0' },
  'speech:786f3105': { file: 'voice/radio/ch1_triceratops-1.mp3', durationMs: 4680, group: 'radio', radio: true, speaker: '萨特勒', source: 'radio:ch1_triceratops:1' },
  'speech:1fbb67d2': { file: 'voice/radio/ch1_tracks-0.mp3', durationMs: 8352, group: 'radio', radio: true, speaker: '格兰特', source: 'radio:ch1_tracks:0' },
  'speech:13ef8c7c': { file: 'voice/radio/ch1_tracks-1.mp3', durationMs: 4632, group: 'radio', radio: true, speaker: '哈蒙德', source: 'radio:ch1_tracks:1' },
  'speech:c34c566d': { file: 'voice/radio/ch1_trex-0.mp3', durationMs: 6552, group: 'radio', radio: true, speaker: '穆尔多', source: 'radio:ch1_trex:0' },
  'speech:5b88a75e': { file: 'voice/radio/ch1_trex-1.mp3', durationMs: 5424, group: 'radio', radio: true, speaker: '哈蒙德', source: 'radio:ch1_trex:1' },
  'speech:1ff7f7ee': { file: 'voice/radio/ch1_shed-0.mp3', durationMs: 6552, group: 'radio', radio: true, speaker: '哈蒙德', source: 'radio:ch1_shed:0' },
  'speech:99fcf83e': { file: 'voice/radio/ch1_shed-1.mp3', durationMs: 6672, group: 'radio', radio: true, speaker: '穆尔多', source: 'radio:ch1_shed:1' },
  'speech:4f16cd39': { file: 'voice/radio/ch1_power-0.mp3', durationMs: 6504, group: 'radio', radio: true, speaker: '哈蒙德', source: 'radio:ch1_power:0' },
  'speech:3193b0fc': { file: 'voice/radio/ch1_power-1.mp3', durationMs: 7224, group: 'radio', radio: true, speaker: '穆尔多', source: 'radio:ch1_power:1' },
  'speech:01b76389': { file: 'voice/radio/ch1_outro-0.mp3', durationMs: 5184, group: 'radio', radio: true, speaker: '哈蒙德', source: 'radio:ch1_outro:0' },
  'speech:5c3a5fe9': { file: 'voice/radio/ch1_outro-1.mp3', durationMs: 6936, group: 'radio', radio: true, speaker: '哈蒙德', source: 'radio:ch1_outro:1' },
  'speech:486073a1': { file: 'voice/radio/ch2_intro-0.mp3', durationMs: 7608, group: 'radio', radio: true, speaker: '哈蒙德', source: 'radio:ch2_intro:0' },
  'speech:af21988d': { file: 'voice/radio/ch2_intro-1.mp3', durationMs: 5808, group: 'radio', radio: true, speaker: '哈蒙德', source: 'radio:ch2_intro:1' },
  'speech:7e89b683': { file: 'voice/radio/ch2_kitchen-0.mp3', durationMs: 4416, group: 'radio', radio: true, speaker: '格兰特', source: 'radio:ch2_kitchen:0' },
  'speech:2593a813': { file: 'voice/radio/ch2_kitchen-1.mp3', durationMs: 7272, group: 'radio', radio: true, speaker: '穆尔多', source: 'radio:ch2_kitchen:1' },
  'speech:a93a1d08': { file: 'voice/radio/ch2_kids-0.mp3', durationMs: 5328, group: 'radio', radio: true, speaker: '哈蒙德', source: 'radio:ch2_kids:0' },
  'speech:9d048a66': { file: 'voice/radio/ch2_kids-1.mp3', durationMs: 5952, group: 'radio', radio: true, speaker: '格兰特', source: 'radio:ch2_kids:1' },
  'speech:dccc3bfd': { file: 'voice/radio/ch2_kids_other-0.mp3', durationMs: 6072, group: 'radio', radio: true, speaker: '哈蒙德', source: 'radio:ch2_kids_other:0' },
  'speech:b0842ef3': { file: 'voice/radio/ch2_kids_other-1.mp3', durationMs: 3864, group: 'radio', radio: true, speaker: '哈蒙德', source: 'radio:ch2_kids_other:1' },
  'speech:3add4dc5': { file: 'voice/radio/ch2_pantry_empty-0.mp3', durationMs: 6264, group: 'radio', radio: true, speaker: '哈蒙德', source: 'radio:ch2_pantry_empty:0' },
  'speech:771401db': { file: 'voice/radio/ch2_pantry_empty-1.mp3', durationMs: 3840, group: 'radio', radio: true, speaker: '哈蒙德', source: 'radio:ch2_pantry_empty:1' },
  'speech:a2799b63': { file: 'voice/radio/ch2_grant_kids_safe-0.mp3', durationMs: 6144, group: 'radio', radio: true, speaker: '哈蒙德', source: 'radio:ch2_grant_kids_safe:0' },
  'speech:398e4be2': { file: 'voice/radio/ch2_grant_kids_safe-1.mp3', durationMs: 6264, group: 'radio', radio: true, speaker: '格兰特', source: 'radio:ch2_grant_kids_safe:1' },
  'speech:61baae37': { file: 'voice/radio/ch2_medical-0.mp3', durationMs: 3384, group: 'radio', radio: true, speaker: '哈蒙德', source: 'radio:ch2_medical:0' },
  'speech:6f9f7c28': { file: 'voice/radio/ch2_medical-1.mp3', durationMs: 5136, group: 'radio', radio: true, speaker: '萨特勒', source: 'radio:ch2_medical:1' },
  'speech:80a34eed': { file: 'voice/radio/ch2_security-0.mp3', durationMs: 7776, group: 'radio', radio: true, speaker: '系统广播', source: 'radio:ch2_security:0' },
  'speech:15610b42': { file: 'voice/radio/ch2_security-1.mp3', durationMs: 6432, group: 'radio', radio: true, speaker: '系统广播', source: 'radio:ch2_security:1' },
  'speech:815b08d9': { file: 'voice/radio/ch2_control-0.mp3', durationMs: 7584, group: 'radio', radio: true, speaker: '哈蒙德', source: 'radio:ch2_control:0' },
  'speech:d5e8bdb3': { file: 'voice/radio/ch2_control-1.mp3', durationMs: 6384, group: 'radio', radio: true, speaker: '哈蒙德', source: 'radio:ch2_control:1' },
  'speech:92dbbd3b': { file: 'voice/radio/ch2_alarm-0.mp3', durationMs: 7704, group: 'radio', radio: true, speaker: '系统广播', source: 'radio:ch2_alarm:0' },
  'speech:7f6db481': { file: 'voice/radio/ch2_alarm-1.mp3', durationMs: 6312, group: 'radio', radio: true, speaker: '马尔科姆', source: 'radio:ch2_alarm:1' },
  'speech:3bf7ffbb': { file: 'voice/radio/ch2_outro-0.mp3', durationMs: 7296, group: 'radio', radio: true, speaker: '哈蒙德', source: 'radio:ch2_outro:0' },
  'speech:688d978d': { file: 'voice/radio/ch2_outro-1.mp3', durationMs: 3912, group: 'radio', radio: true, speaker: '哈蒙德', source: 'radio:ch2_outro:1' },
  'speech:ef659d5a': { file: 'voice/radio/ch3_intro-0.mp3', durationMs: 6816, group: 'radio', radio: true, speaker: '哈蒙德', source: 'radio:ch3_intro:0' },
  'speech:592aa830': { file: 'voice/radio/ch3_intro-1.mp3', durationMs: 5208, group: 'radio', radio: true, speaker: '哈蒙德', source: 'radio:ch3_intro:1' },
  'speech:a60b713b': { file: 'voice/radio/ch3_perimeter-0.mp3', durationMs: 5808, group: 'radio', radio: true, speaker: '马尔科姆', source: 'radio:ch3_perimeter:0' },
  'speech:50f8f8a1': { file: 'voice/radio/ch3_perimeter-1.mp3', durationMs: 6504, group: 'radio', radio: true, speaker: '马尔科姆', source: 'radio:ch3_perimeter:1' },
  'speech:5ab385ae': { file: 'voice/radio/ch3_trap-0.mp3', durationMs: 8064, group: 'radio', radio: true, speaker: '穆尔多', source: 'radio:ch3_trap:0' },
  'speech:bd1e4189': { file: 'voice/radio/ch3_trap-1.mp3', durationMs: 4440, group: 'radio', radio: true, speaker: '哈蒙德', source: 'radio:ch3_trap:1' },
  'speech:4bcecc0e': { file: 'voice/radio/ch3_lure-0.mp3', durationMs: 7680, group: 'radio', radio: true, speaker: '马尔科姆', source: 'radio:ch3_lure:0' },
  'speech:8beb110b': { file: 'voice/radio/ch3_lure-1.mp3', durationMs: 6048, group: 'radio', radio: true, speaker: '马尔科姆', source: 'radio:ch3_lure:1' },
  'speech:a2eceed1': { file: 'voice/radio/ch3_brawl-0.mp3', durationMs: 5328, group: 'radio', radio: true, speaker: '哈蒙德', source: 'radio:ch3_brawl:0' },
  'speech:04a067dd': { file: 'voice/radio/ch3_brawl-1.mp3', durationMs: 4680, group: 'radio', radio: true, speaker: '马尔科姆', source: 'radio:ch3_brawl:1' },
  'speech:afe0a10f': { file: 'voice/radio/ch3_dock-0.mp3', durationMs: 4656, group: 'radio', radio: true, speaker: '哈蒙德', source: 'radio:ch3_dock:0' },
  'speech:edf781be': { file: 'voice/radio/ch3_dock-1.mp3', durationMs: 3984, group: 'radio', radio: true, speaker: '哈蒙德', source: 'radio:ch3_dock:1' },
  'speech:56558da2': { file: 'voice/radio/ch3_dock-2.mp3', durationMs: 4368, group: 'radio', radio: true, speaker: '哈蒙德', source: 'radio:ch3_dock:2' },
  'speech:3a3360d8': { file: 'voice/radio/ch3_node_missed-0.mp3', durationMs: 6600, group: 'radio', radio: true, speaker: '哈蒙德', source: 'radio:ch3_node_missed:0' },
  'speech:73281228': { file: 'voice/radio/ch3_node_missed-1.mp3', durationMs: 7272, group: 'radio', radio: true, speaker: '电台', source: 'radio:ch3_node_missed:1' },
  'speech:8fd0b7e4': { file: 'voice/radio/ch3_escape-0.mp3', durationMs: 3072, group: 'radio', radio: true, speaker: '哈蒙德', source: 'radio:ch3_escape:0' },
  'speech:c53f232f': { file: 'voice/radio/ch3_escape-1.mp3', durationMs: 3528, group: 'radio', radio: true, speaker: '哈蒙德', source: 'radio:ch3_escape:1' },
  'speech:c0c73610': { file: 'voice/radio/ch3_escape-2.mp3', durationMs: 5760, group: 'radio', radio: true, speaker: '电台', source: 'radio:ch3_escape:2' },
  'speech:32fdf81a': { file: 'voice/radio/char_intro_grant-0.mp3', durationMs: 5592, group: 'radio', radio: true, speaker: '格兰特', source: 'radio:char_intro_grant:0' },
  'speech:704fa579': { file: 'voice/radio/char_intro_grant-1.mp3', durationMs: 4848, group: 'radio', radio: true, speaker: '格兰特', source: 'radio:char_intro_grant:1' },
  'speech:5e8e5baa': { file: 'voice/radio/char_intro_sattler-0.mp3', durationMs: 4536, group: 'radio', radio: true, speaker: '萨特勒', source: 'radio:char_intro_sattler:0' },
  'speech:714b0ad9': { file: 'voice/radio/char_intro_sattler-1.mp3', durationMs: 6936, group: 'radio', radio: true, speaker: '萨特勒', source: 'radio:char_intro_sattler:1' },
  'speech:a1dca57e': { file: 'voice/radio/char_intro_malcolm-0.mp3', durationMs: 8136, group: 'radio', radio: true, speaker: '马尔科姆', source: 'radio:char_intro_malcolm:0' },
  'speech:b83e9a65': { file: 'voice/radio/char_intro_malcolm-1.mp3', durationMs: 5808, group: 'radio', radio: true, speaker: '马尔科姆', source: 'radio:char_intro_malcolm:1' },
  'speech:2f6e7078': { file: 'voice/radio/char_intro_muldoon-0.mp3', durationMs: 6408, group: 'radio', radio: true, speaker: '穆尔多', source: 'radio:char_intro_muldoon:0' },
  'speech:a5b1b12b': { file: 'voice/radio/char_intro_muldoon-1.mp3', durationMs: 7440, group: 'radio', radio: true, speaker: '穆尔多', source: 'radio:char_intro_muldoon:1' },

  // ---- node (12) — PERSONAL_NODES 4 角色 × 3 章 completeText ----
  'speech:9adf230f': { file: 'voice/nodes/grant-1.mp3', durationMs: 15912, group: 'node', radio: true, speaker: '艾伦·格兰特', source: 'node:grant:1' },
  'speech:36c8524b': { file: 'voice/nodes/grant-2.mp3', durationMs: 13296, group: 'node', radio: true, speaker: '艾伦·格兰特', source: 'node:grant:2' },
  'speech:3ebdf6e5': { file: 'voice/nodes/grant-3.mp3', durationMs: 14952, group: 'node', radio: true, speaker: '艾伦·格兰特', source: 'node:grant:3' },
  'speech:6dea49f0': { file: 'voice/nodes/sattler-1.mp3', durationMs: 13248, group: 'node', radio: true, speaker: '艾莉·萨特勒', source: 'node:sattler:1' },
  'speech:99b144fe': { file: 'voice/nodes/sattler-2.mp3', durationMs: 11376, group: 'node', radio: true, speaker: '艾莉·萨特勒', source: 'node:sattler:2' },
  'speech:e80987ac': { file: 'voice/nodes/sattler-3.mp3', durationMs: 12312, group: 'node', radio: true, speaker: '艾莉·萨特勒', source: 'node:sattler:3' },
  'speech:afb2c1df': { file: 'voice/nodes/malcolm-1.mp3', durationMs: 15048, group: 'node', radio: true, speaker: '伊恩·马尔科姆', source: 'node:malcolm:1' },
  'speech:08615386': { file: 'voice/nodes/malcolm-2.mp3', durationMs: 11040, group: 'node', radio: true, speaker: '伊恩·马尔科姆', source: 'node:malcolm:2' },
  'speech:920b8470': { file: 'voice/nodes/malcolm-3.mp3', durationMs: 10704, group: 'node', radio: true, speaker: '伊恩·马尔科姆', source: 'node:malcolm:3' },
  'speech:e31273a1': { file: 'voice/nodes/muldoon-1.mp3', durationMs: 12288, group: 'node', radio: true, speaker: '罗伯特·穆尔多', source: 'node:muldoon:1' },
  'speech:724aaf9f': { file: 'voice/nodes/muldoon-2.mp3', durationMs: 11568, group: 'node', radio: true, speaker: '罗伯特·穆尔多', source: 'node:muldoon:2' },
  'speech:a4d9ad10': { file: 'voice/nodes/muldoon-3.mp3', durationMs: 14280, group: 'node', radio: true, speaker: '罗伯特·穆尔多', source: 'node:muldoon:3' },

  // ---- prologue (1) — 序章：标题 + 4 段正文（旁白） ----
  'prologue': { file: 'voice/narrative/prologue.mp3', durationMs: 52656, group: 'prologue', radio: false, speaker: '旁白', source: 'prologue' },

  // ---- card (3) — 章节卡：第一章/第二章/第三章 ----
  'chapter:1': { file: 'voice/narrative/chapter-1.mp3', durationMs: 8712, group: 'card', radio: false, speaker: '旁白', source: 'chapter:1' },
  'chapter:2': { file: 'voice/narrative/chapter-2.mp3', durationMs: 6624, group: 'card', radio: false, speaker: '旁白', source: 'chapter:2' },
  'chapter:3': { file: 'voice/narrative/chapter-3.mp3', durationMs: 6912, group: 'card', radio: false, speaker: '旁白', source: 'chapter:3' },

  // ---- ending (8) — 4 角色 × dawn/survivor（角色声线） ----
  'ending:grant:dawn': { file: 'voice/narrative/ending-grant-dawn.mp3', durationMs: 54264, group: 'ending', radio: false, speaker: '艾伦·格兰特', source: 'ending:grant:dawn' },
  'ending:grant:survivor': { file: 'voice/narrative/ending-grant-survivor.mp3', durationMs: 50280, group: 'ending', radio: false, speaker: '艾伦·格兰特', source: 'ending:grant:survivor' },
  'ending:sattler:dawn': { file: 'voice/narrative/ending-sattler-dawn.mp3', durationMs: 57696, group: 'ending', radio: false, speaker: '艾莉·萨特勒', source: 'ending:sattler:dawn' },
  'ending:sattler:survivor': { file: 'voice/narrative/ending-sattler-survivor.mp3', durationMs: 55320, group: 'ending', radio: false, speaker: '艾莉·萨特勒', source: 'ending:sattler:survivor' },
  'ending:malcolm:dawn': { file: 'voice/narrative/ending-malcolm-dawn.mp3', durationMs: 54528, group: 'ending', radio: false, speaker: '伊恩·马尔科姆', source: 'ending:malcolm:dawn' },
  'ending:malcolm:survivor': { file: 'voice/narrative/ending-malcolm-survivor.mp3', durationMs: 52176, group: 'ending', radio: false, speaker: '伊恩·马尔科姆', source: 'ending:malcolm:survivor' },
  'ending:muldoon:dawn': { file: 'voice/narrative/ending-muldoon-dawn.mp3', durationMs: 62256, group: 'ending', radio: false, speaker: '罗伯特·穆尔多', source: 'ending:muldoon:dawn' },
  'ending:muldoon:survivor': { file: 'voice/narrative/ending-muldoon-survivor.mp3', durationMs: 60072, group: 'ending', radio: false, speaker: '罗伯特·穆尔多', source: 'ending:muldoon:survivor' },

  // ---- archive (9) — 园区档案（旁白） ----
  'archive:ch1-1': { file: 'voice/narrative/archive-ch1-1.mp3', durationMs: 41928, group: 'archive', radio: false, speaker: '旁白', source: 'archive:ch1-1' },
  'archive:ch1-2': { file: 'voice/narrative/archive-ch1-2.mp3', durationMs: 38976, group: 'archive', radio: false, speaker: '旁白', source: 'archive:ch1-2' },
  'archive:ch1-3': { file: 'voice/narrative/archive-ch1-3.mp3', durationMs: 33216, group: 'archive', radio: false, speaker: '旁白', source: 'archive:ch1-3' },
  'archive:ch2-1': { file: 'voice/narrative/archive-ch2-1.mp3', durationMs: 41160, group: 'archive', radio: false, speaker: '旁白', source: 'archive:ch2-1' },
  'archive:ch2-2': { file: 'voice/narrative/archive-ch2-2.mp3', durationMs: 42720, group: 'archive', radio: false, speaker: '旁白', source: 'archive:ch2-2' },
  'archive:ch2-3': { file: 'voice/narrative/archive-ch2-3.mp3', durationMs: 44880, group: 'archive', radio: false, speaker: '旁白', source: 'archive:ch2-3' },
  'archive:ch3-1': { file: 'voice/narrative/archive-ch3-1.mp3', durationMs: 46584, group: 'archive', radio: false, speaker: '旁白', source: 'archive:ch3-1' },
  'archive:ch3-2': { file: 'voice/narrative/archive-ch3-2.mp3', durationMs: 42576, group: 'archive', radio: false, speaker: '旁白', source: 'archive:ch3-2' },
  'archive:ch3-3': { file: 'voice/narrative/archive-ch3-3.mp3', durationMs: 36504, group: 'archive', radio: false, speaker: '旁白', source: 'archive:ch3-3' },
};

export const VOICE_CAST: Record<string, VoiceCastEntry> = {
  narrator: {
    voice: 'zh-CN-XiaoxiaoNeural',
    rate: '-7%',
    pitch: '-2Hz',
    note: '旁白 · 温暖叙事女声：序章、章节卡、档案',
  },
  hammond: {
    voice: 'zh-CN-YunyangNeural',
    rate: '-8%',
    pitch: '-6Hz',
    note: '哈蒙德 · 沉稳男声：码头安全屋无线电',
  },
  grant: {
    voice: 'zh-CN-YunxiNeural',
    rate: '-4%',
    pitch: '-3Hz',
    note: '格兰特 · 克制男声：无线电对白、节点反馈、结局',
  },
  sattler: {
    voice: 'zh-CN-XiaoyiNeural',
    rate: '-5%',
    pitch: '-1Hz',
    note: '萨特勒 · 坚定女声：无线电对白、节点反馈、结局',
  },
  malcolm: {
    voice: 'zh-CN-YunjianNeural',
    rate: '+2%',
    pitch: '+0Hz',
    note: '马尔科姆 · 张扬男声：无线电对白、节点反馈、结局',
  },
  muldoon: {
    voice: 'zh-TW-YunJheNeural',
    rate: '-10%',
    pitch: '-8Hz',
    note: '穆尔多 · 低沉男声（台湾普通话）：无线电对白、节点反馈、结局',
  },
  radio: {
    voice: 'zh-TW-HsiaoChenNeural',
    rate: '+3%',
    pitch: '+0Hz',
    note: '电台 · 播音女声（台湾普通话）：气象与码头播报',
  },
  system: {
    voice: 'zh-CN-YunxiaNeural',
    rate: '-2%',
    pitch: '-4Hz',
    note: '系统广播 · 年轻男声：安保与门禁广播',
  },
};

export const VOICE_PRELOAD: {
  prologue: string[];
  chapters: Record<'1' | '2' | '3', string[]>;
  endings: Record<string, string[]>;
  archives: Record<string, string[]>;
  all: string[];
} = {
  prologue: [
    'prologue',
    'speech:b799e670',
    'speech:97303a55',
    'speech:e5c557c6',
  ],
  chapters: {
    '1': [
      'chapter:1',
      'speech:81e10dfe',
      'speech:7512dc43',
      'speech:614d7daf',
      'speech:57254f8a',
      'speech:95340182',
      'speech:fd7fd009',
      'speech:39c1a6e9',
      'speech:acd7bd37',
      'speech:e77093f4',
      'speech:3d21f1b4',
      'speech:786f3105',
      'speech:1fbb67d2',
      'speech:13ef8c7c',
      'speech:c34c566d',
      'speech:5b88a75e',
      'speech:1ff7f7ee',
      'speech:99fcf83e',
      'speech:4f16cd39',
      'speech:3193b0fc',
      'speech:01b76389',
      'speech:5c3a5fe9',
      'speech:32fdf81a',
      'speech:704fa579',
      'speech:5e8e5baa',
      'speech:714b0ad9',
      'speech:a1dca57e',
      'speech:b83e9a65',
      'speech:2f6e7078',
      'speech:a5b1b12b',
      'speech:9adf230f',
      'speech:6dea49f0',
      'speech:afb2c1df',
      'speech:e31273a1',
      'archive:ch1-1',
      'archive:ch1-2',
      'archive:ch1-3',
    ],
    '2': [
      'chapter:2',
      'speech:486073a1',
      'speech:af21988d',
      'speech:7e89b683',
      'speech:2593a813',
      'speech:a93a1d08',
      'speech:9d048a66',
      'speech:dccc3bfd',
      'speech:b0842ef3',
      'speech:3add4dc5',
      'speech:771401db',
      'speech:a2799b63',
      'speech:398e4be2',
      'speech:61baae37',
      'speech:6f9f7c28',
      'speech:80a34eed',
      'speech:15610b42',
      'speech:815b08d9',
      'speech:d5e8bdb3',
      'speech:92dbbd3b',
      'speech:7f6db481',
      'speech:3bf7ffbb',
      'speech:688d978d',
      'speech:36c8524b',
      'speech:99b144fe',
      'speech:08615386',
      'speech:724aaf9f',
      'archive:ch2-1',
      'archive:ch2-2',
      'archive:ch2-3',
    ],
    '3': [
      'chapter:3',
      'speech:ef659d5a',
      'speech:592aa830',
      'speech:a60b713b',
      'speech:50f8f8a1',
      'speech:5ab385ae',
      'speech:bd1e4189',
      'speech:4bcecc0e',
      'speech:8beb110b',
      'speech:a2eceed1',
      'speech:04a067dd',
      'speech:afe0a10f',
      'speech:edf781be',
      'speech:56558da2',
      'speech:3a3360d8',
      'speech:73281228',
      'speech:8fd0b7e4',
      'speech:c53f232f',
      'speech:c0c73610',
      'speech:3ebdf6e5',
      'speech:e80987ac',
      'speech:920b8470',
      'speech:a4d9ad10',
      'archive:ch3-1',
      'archive:ch3-2',
      'archive:ch3-3',
    ],
  },
  endings: {
    'grant:dawn': ['ending:grant:dawn'],
    'grant:survivor': ['ending:grant:survivor'],
    'sattler:dawn': ['ending:sattler:dawn'],
    'sattler:survivor': ['ending:sattler:survivor'],
    'malcolm:dawn': ['ending:malcolm:dawn'],
    'malcolm:survivor': ['ending:malcolm:survivor'],
    'muldoon:dawn': ['ending:muldoon:dawn'],
    'muldoon:survivor': ['ending:muldoon:survivor'],
  },
  archives: {
    'ch1-1': ['archive:ch1-1'],
    'ch1-2': ['archive:ch1-2'],
    'ch1-3': ['archive:ch1-3'],
    'ch2-1': ['archive:ch2-1'],
    'ch2-2': ['archive:ch2-2'],
    'ch2-3': ['archive:ch2-3'],
    'ch3-1': ['archive:ch3-1'],
    'ch3-2': ['archive:ch3-2'],
    'ch3-3': ['archive:ch3-3'],
  },
  all: [
    'speech:b799e670',
    'speech:97303a55',
    'speech:e5c557c6',
    'speech:81e10dfe',
    'speech:7512dc43',
    'speech:614d7daf',
    'speech:57254f8a',
    'speech:95340182',
    'speech:fd7fd009',
    'speech:39c1a6e9',
    'speech:acd7bd37',
    'speech:e77093f4',
    'speech:3d21f1b4',
    'speech:786f3105',
    'speech:1fbb67d2',
    'speech:13ef8c7c',
    'speech:c34c566d',
    'speech:5b88a75e',
    'speech:1ff7f7ee',
    'speech:99fcf83e',
    'speech:4f16cd39',
    'speech:3193b0fc',
    'speech:01b76389',
    'speech:5c3a5fe9',
    'speech:486073a1',
    'speech:af21988d',
    'speech:7e89b683',
    'speech:2593a813',
    'speech:a93a1d08',
    'speech:9d048a66',
    'speech:dccc3bfd',
    'speech:b0842ef3',
    'speech:3add4dc5',
    'speech:771401db',
    'speech:a2799b63',
    'speech:398e4be2',
    'speech:61baae37',
    'speech:6f9f7c28',
    'speech:80a34eed',
    'speech:15610b42',
    'speech:815b08d9',
    'speech:d5e8bdb3',
    'speech:92dbbd3b',
    'speech:7f6db481',
    'speech:3bf7ffbb',
    'speech:688d978d',
    'speech:ef659d5a',
    'speech:592aa830',
    'speech:a60b713b',
    'speech:50f8f8a1',
    'speech:5ab385ae',
    'speech:bd1e4189',
    'speech:4bcecc0e',
    'speech:8beb110b',
    'speech:a2eceed1',
    'speech:04a067dd',
    'speech:afe0a10f',
    'speech:edf781be',
    'speech:56558da2',
    'speech:3a3360d8',
    'speech:73281228',
    'speech:8fd0b7e4',
    'speech:c53f232f',
    'speech:c0c73610',
    'speech:32fdf81a',
    'speech:704fa579',
    'speech:5e8e5baa',
    'speech:714b0ad9',
    'speech:a1dca57e',
    'speech:b83e9a65',
    'speech:2f6e7078',
    'speech:a5b1b12b',
    'speech:9adf230f',
    'speech:36c8524b',
    'speech:3ebdf6e5',
    'speech:6dea49f0',
    'speech:99b144fe',
    'speech:e80987ac',
    'speech:afb2c1df',
    'speech:08615386',
    'speech:920b8470',
    'speech:e31273a1',
    'speech:724aaf9f',
    'speech:a4d9ad10',
    'prologue',
    'chapter:1',
    'chapter:2',
    'chapter:3',
    'ending:grant:dawn',
    'ending:grant:survivor',
    'ending:sattler:dawn',
    'ending:sattler:survivor',
    'ending:malcolm:dawn',
    'ending:malcolm:survivor',
    'ending:muldoon:dawn',
    'ending:muldoon:survivor',
    'archive:ch1-1',
    'archive:ch1-2',
    'archive:ch1-3',
    'archive:ch2-1',
    'archive:ch2-2',
    'archive:ch2-3',
    'archive:ch3-1',
    'archive:ch3-2',
    'archive:ch3-3',
  ],
};

export const VOICE_STATS: { clips: number; totalDurationMs: number; totalBytes: number; generatedAt: string } = {
  clips: 105,
  totalDurationMs: 1487832,
  totalBytes: 8926992,
  generatedAt: '2026-12-19T15:01:31.206Z',
};

/** Stable FNV-1a 32-bit hash (UTF-16 code units, hex, 8 chars). */
export function fnv1aHash(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}

/**
 * Manifest key for a radio / node line (speaker + display text).
 * Length-prefixed payload: `${speaker.length}:${speaker}${text}` — unambiguous
 * even when the speaker or text contains newlines.
 */
export function speechVoiceKey(speaker: string, text: string): string {
  return `speech:${fnv1aHash(`${speaker.length}:${speaker}${text}`)}`;
}

export function getVoiceClip(key: string): VoiceClip | undefined {
  return VOICE_CLIPS[key];
}
