/** Main-story objective flow and trigger mapping for the three chapters. */
import type { ChapterId } from './types';

export interface MainStepDef {
  /** Interactable id that completes this step. */
  id: string;
  title: string;
  detail: string;
}

export const MAIN_STEPS: Record<ChapterId, MainStepDef[]> = {
  1: [
    { id: 'main:1:ranger-radio', title: '前往护林站', detail: '穿过雨林找到护林站，用无线电台联系哈蒙德。' },
    { id: 'main:1:paddock', title: '检查围栏控制箱', detail: '前往围栏区控制箱查看断电原因——风暴就要来了。' },
    { id: 'main:1:breaker', title: '恢复围栏区供电', detail: '入夜后霸王龙已出笼。前往维护站合上主电闸。' },
    { id: 'main:1:exit', title: '前往游客中心', detail: '穿过维修通道，进入游客中心。' },
  ],
  2: [
    { id: 'main:2:lobby', title: '进入游客中心', detail: '与林岚取得联系，确认园区主控状态。' },
    { id: 'main:2:power', title: '恢复主电源', detail: '找到配电装置并合上主电源，让控制室重新上线。' },
    { id: 'main:2:terminal', title: '打开码头通道', detail: '在主控终端解锁通往码头的维修通道，并取走园区数据。' },
    { id: 'main:2:exit', title: '前往码头', detail: '从车库通道离开游客中心，赶往诱饵站与码头。' },
  ],
  3: [
    { id: 'main:3:lure', title: '到达诱饵站', detail: '与阿海会合，准备启动诱饵广播。' },
    { id: 'main:3:breaker', title: '合上围栏电闸', detail: '给诱饵区围栏通电，把霸王龙引向乱斗场。' },
    { id: 'main:3:console', title: '启动诱饵广播', detail: '在诱饵塔启动广播，趁乱冲向码头。' },
    { id: 'main:3:gate', title: '打开码头闸门', detail: '穿过乱斗场，打开码头闸门。' },
    { id: 'main:3:boat', title: '登船撤离', detail: '登船，离开努布拉岛。' },
  ],
};

export const CHAPTER_LABEL: Record<ChapterId, string> = { 1: '第一章', 2: '第二章', 3: '第三章' };
export const CHAPTER_REGION: Record<ChapterId, 'ch1' | 'ch2' | 'ch3'> = { 1: 'ch1', 2: 'ch2', 3: 'ch3' };

/** Radio sequence triggered at chapter start. */
export const CHAPTER_INTRO_RADIO: Record<ChapterId, string> = {
  1: 'ch1_intro', 2: 'ch2_intro', 3: 'ch3_intro',
};

/** Radio sequence triggered when leaving / boarding at chapter end. */
export const CHAPTER_OUTRO_RADIO: Record<ChapterId, string> = {
  1: 'ch1_outro', 2: 'ch2_outro', 3: 'ch3_boat',
};

/** Time-of-day metadata for HUD / renderer. */
export const PHASE_INFO: Record<string, { label: string; clockBase: number; darkness: number; zoom: number }> = {
  day: { label: '白昼 · 风暴将至', clockBase: 16 * 60 + 20, darkness: 0.0, zoom: 660 },
  dusk: { label: '黄昏 · 风暴登陆', clockBase: 18 * 60 + 40, darkness: 0.42, zoom: 620 },
  night: { label: '深夜 · 风暴', clockBase: 22 * 60 + 10, darkness: 0.87, zoom: 560 },
  predawn: { label: '黎明前', clockBase: 4 * 60 + 30, darkness: 0.68, zoom: 590 },
  dawn: { label: '破晓', clockBase: 5 * 60 + 50, darkness: 0.22, zoom: 640 },
};
