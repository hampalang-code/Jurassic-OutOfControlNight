/**
 * v2.0 chapter cards, main-objective copy and chapter titles.
 * Chapter ids and main interactable ids follow content/ids.ts and docs/V2_DESIGN.md §2.
 * Owned by narrative; re-exported by ./index.ts.
 */
import type { ChapterId } from '../game/types';
import type { ChapterCopy, MainObjectiveCopy } from './types';

export const CHAPTER_COPY: Record<ChapterId, ChapterCopy> = {
  1: {
    title: '围栏之外',
    enTitle: 'BEYOND THE FENCE',
    tagline: '白昼还没退场，风暴已经压到了围栏外。',
    voiceKey: 'chapter:1',
  },
  2: {
    title: '闭园之后',
    enTitle: 'AFTER HOURS',
    tagline: '灯一灭，这栋楼里就不止你们在找出口。',
    voiceKey: 'chapter:2',
  },
  3: {
    title: '破晓之前',
    enTitle: 'BEFORE DAWN',
    tagline: '把猎手引到一起，把最后的人送上船。',
    voiceKey: 'chapter:3',
  },
};

/**
 * Ordered main-objective copy for the HUD / pause log.
 * Index matches `mainStep - 1`; ids match MAIN_INTERACTABLES in ids.ts.
 */
export const MAIN_OBJECTIVES: Record<ChapterId, MainObjectiveCopy> = {
  1: {
    steps: [
      {
        id: 'main:1:ranger-radio',
        title: '护林站求援',
        detail: '到护林站与老周会合，用无线电台联系码头安全屋的哈蒙德。',
      },
      {
        id: 'main:1:paddock',
        title: '检查围栏控制箱',
        detail: '前往东区围栏控制箱复位电压——风暴正在逼近，读数不太对劲。',
      },
      {
        id: 'main:1:breaker',
        title: '合上维护站主电闸',
        detail: '穿过围栏区抵达维护站，按顺序合上三路主电闸，恢复围栏供电。',
      },
      {
        id: 'main:1:exit',
        title: '进入维修通道',
        detail: '从维护站后的维修通道前往游客中心，寻找林岚和两个孩子。',
      },
    ],
  },
  2: {
    steps: [
      {
        id: 'main:2:lobby',
        title: '进入游客中心',
        detail: '在大厅找到系统工程师林岚，弄清楚断电与主控室的情况。',
      },
      {
        id: 'main:2:power',
        title: '恢复主电源',
        detail: '在配电间/控制室取得保险丝或直接合闸，恢复游客中心主电源。',
      },
      {
        id: 'main:2:terminal',
        title: '启动主控终端',
        detail: '在主控终端打开码头通道，并导出园区数据与安保记录。',
      },
      {
        id: 'main:2:exit',
        title: '从车库撤离',
        detail: '穿过车库与维修通道离开游客中心，前往诱饵站与阿海会合。',
      },
    ],
  },
  3: {
    steps: [
      {
        id: 'main:3:lure',
        title: '抵达诱饵站',
        detail: '穿过围栏区，到诱饵站与船工阿海会合。',
      },
      {
        id: 'main:3:breaker',
        title: '合上围栏电闸',
        detail: '给围栏区主段送电，为诱饵广播与围栏隔离做准备。',
      },
      {
        id: 'main:3:console',
        title: '启动诱饵广播',
        detail: '在诱饵站控制台启动广播，把霸王龙引向迅猛龙群。',
      },
      {
        id: 'main:3:gate',
        title: '打开码头闸门',
        detail: '穿过乱斗区冲向码头，打开闸门，为登船清出通道。',
      },
      {
        id: 'main:3:boat',
        title: '登船撤离',
        detail: '在晨星号离港前登船，带所有人离开努布拉岛。',
      },
    ],
  },
};
