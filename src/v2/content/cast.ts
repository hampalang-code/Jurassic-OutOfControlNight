/**
 * v2.0 voice cast: existing 8 profiles + 4 new NPC profiles (2 new Edge models + 2 new variants).
 * All are build-time Edge TTS neural voices, bundled locally and disclosed as AI-synthesized.
 */
import type { SpeakerId } from './types';

export interface CastProfile {
  speaker: SpeakerId;
  voice: string;
  rate: string;
  pitch: string;
  role: string;
  note: string;
}

export const CAST: Record<SpeakerId, CastProfile> = {
  旁白: { speaker: '旁白', voice: 'zh-CN-XiaoxiaoNeural', rate: '-7%', pitch: '-2Hz', role: 'narrator', note: '旁白：序章、章节卡、档案、结局附记外的叙事' },
  哈蒙德: { speaker: '哈蒙德', voice: 'zh-CN-YunyangNeural', rate: '-8%', pitch: '-6Hz', role: 'hammond', note: '哈蒙德：码头安全屋无线电' },
  格兰特: { speaker: '格兰特', voice: 'zh-CN-YunxiNeural', rate: '-4%', pitch: '-3Hz', role: 'grant', note: '艾伦·格兰特：无线电/节点/结局' },
  萨特勒: { speaker: '萨特勒', voice: 'zh-CN-XiaoyiNeural', rate: '-5%', pitch: '-1Hz', role: 'sattler', note: '艾莉·萨特勒：无线电/节点/结局' },
  穆尔多: { speaker: '穆尔多', voice: 'zh-TW-YunJheNeural', rate: '-10%', pitch: '-8Hz', role: 'muldoon', note: '罗伯特·穆尔多：无线电/节点/结局' },
  马尔科姆: { speaker: '马尔科姆', voice: 'zh-CN-YunjianNeural', rate: '+2%', pitch: '+0Hz', role: 'malcolm', note: '伊恩·马尔科姆：无线电/节点/结局' },
  电台: { speaker: '电台', voice: 'zh-TW-HsiaoChenNeural', rate: '+3%', pitch: '+0Hz', role: 'radio', note: '园区电台/自动广播' },
  系统广播: { speaker: '系统广播', voice: 'zh-CN-YunxiaNeural', rate: '-2%', pitch: '-4Hz', role: 'system', note: '园区系统广播/警报' },
  老周: { speaker: '老周', voice: 'zh-CN-YunyangNeural', rate: '-15%', pitch: '-14Hz', role: 'zhou', note: '老周（护林员）：新增声线，Yunyang 低沉变体' },
  小满: { speaker: '小满', voice: 'zh-CN-XiaobeiNeural', rate: '+4%', pitch: '+3Hz', role: 'xiaoman', note: '小满（兽医实习生）：新增模型 Xiaobei' },
  林岚: { speaker: '林岚', voice: 'zh-TW-HsiaoYuNeural', rate: '-1%', pitch: '-2Hz', role: 'linlan', note: '林岚（系统工程师）：新增模型 HsiaoYu' },
  阿海: { speaker: '阿海', voice: 'zh-CN-YunjianNeural', rate: '-12%', pitch: '-10Hz', role: 'ahai', note: '阿海（船工）：新增声线，Yunjian 低沉变体' },
};

export const SPEAKERS: SpeakerId[] = Object.keys(CAST) as SpeakerId[];
