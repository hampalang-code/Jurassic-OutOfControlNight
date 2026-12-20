/**
 * v2.0 NPC dossiers (4): 老周 / 小满 / 林岚 / 阿海.
 * Every line is a SCRIPT key (group 'npc', radio:false) defined in ./script.ts.
 * rescueQuest follows NPC_RESCUE_QUEST in ids.ts; bonus is the safehouse perk
 * granted after rescue (qualitative copy — systems own the exact numbers).
 * Owned by narrative; re-exported by ./index.ts.
 */
import type { NpcId } from '../game/types';
import type { NpcDef } from './types';

export const NPCS: Record<NpcId, NpcDef> = {
  zhou: {
    id: 'zhou',
    name: '老周',
    role: '护林员',
    chapter: 1,
    bio: '在努布拉岛看了十二年林子，认识每一条兽径和每一头脾气不好的三角龙。去年八月，他的老搭档老秦在东区巡检时没能回来；从那以后，他右腿落了旧伤，也再没把“意外”两个字当真。',
    appearance: '五十多岁，旧雨衣、宽檐帽、胡茬，右腿有旧伤，拄一根磨亮的木杖，腰间别着旧对讲机。',
    greeting: ['ch1_zhou_greet:0', 'ch1_zhou_greet:1', 'ch1_zhou_greet:2'],
    idle: ['ch1_zhou_idle:0', 'ch1_zhou_idle:1'],
    questOffers: [
      {
        questId: 'sq-ch1-01',
        lines: ['ch1_zhou_offer_01:0', 'ch1_zhou_offer_01:1', 'ch1_zhou_offer_01:2'],
        acceptLabel: '我去走一趟',
        declineLabel: '现在顾不上',
      },
      {
        questId: 'sq-ch1-03',
        lines: ['ch1_zhou_offer_03:0', 'ch1_zhou_offer_03:1', 'ch1_zhou_offer_03:2'],
        acceptLabel: '我去把它找回来',
        declineLabel: '等天亮再说吧',
      },
    ],
    questActive: {
      'sq-ch1-01': ['ch1_zhou_active_01:0', 'ch1_zhou_active_01:1'],
      'sq-ch1-03': ['ch1_zhou_active_03:0', 'ch1_zhou_active_03:1'],
    },
    questDone: {
      'sq-ch1-01': ['ch1_zhou_done_01:0', 'ch1_zhou_done_01:1', 'ch1_zhou_done_01:2'],
      'sq-ch1-03': ['ch1_zhou_done_03:0', 'ch1_zhou_done_03:1', 'ch1_zhou_done_03:2'],
    },
    rescueQuest: 'sq-ch1-01',
    bonus: '驻留护林站：工作台制作与升级更省料，安全屋补给多一份（第一章）。',
  },
  xiaoman: {
    id: 'xiaoman',
    name: '小满',
    role: '兽医实习生',
    chapter: 1,
    bio: '二十出头的兽医实习生，跟着园区兽医组照看饲喂站的三角龙和病号。她给每头脾气不好的动物都起了名字，口袋里永远装着糖和止血粉。今晚她本来只想把受惊的小三角龙“阿角”哄回棚里。',
    appearance: '二十出头，马尾、雨衣、斜挎急救包；右小腿缠着绷带，裤脚沾着泥和饲料碎。',
    greeting: ['ch1_xiaoman_greet:0', 'ch1_xiaoman_greet:1', 'ch1_xiaoman_greet:2'],
    idle: ['ch1_xiaoman_idle:0', 'ch1_xiaoman_idle:1'],
    questOffers: [
      {
        questId: 'sq-ch1-02',
        lines: ['ch1_xiaoman_offer_02:0', 'ch1_xiaoman_offer_02:1', 'ch1_xiaoman_offer_02:2'],
        acceptLabel: '我去找药箱',
        declineLabel: '先忍一忍，我很快回来',
      },
    ],
    questActive: {
      'sq-ch1-02': ['ch1_xiaoman_active_02:0', 'ch1_xiaoman_active_02:1'],
    },
    questDone: {
      'sq-ch1-02': ['ch1_xiaoman_done_02:0', 'ch1_xiaoman_done_02:1', 'ch1_xiaoman_done_02:2', 'ch1_xiaoman_done_02:3'],
    },
    rescueQuest: 'sq-ch1-02',
    bonus: '获救后驻留饲喂站/医疗点：医疗包效果更稳，应急针更耐用（第一章）。',
  },
  linlan: {
    id: 'linlan',
    name: '林岚',
    role: '系统工程师',
    chapter: 2,
    bio: '三十岁上下的系统工程师，负责主控终端与园区网络。她发现 17:12 的旁路工单不正常，却被权限锁在控制台前，只能靠备份和语音频道把真相往外递。她说话很轻、很快，像在念一串精确的日志。',
    appearance: '三十岁上下，细框眼镜、访客中心制服外套，怀里抱着平板电脑，袖口别着工牌。',
    greeting: ['ch2_linlan_greet:0', 'ch2_linlan_greet:1', 'ch2_linlan_greet:2'],
    idle: ['ch2_linlan_idle:0', 'ch2_linlan_idle:1'],
    questOffers: [
      {
        questId: 'sq-ch2-01',
        lines: ['ch2_linlan_offer_01:0', 'ch2_linlan_offer_01:1', 'ch2_linlan_offer_01:2'],
        acceptLabel: '我去校准继电器',
        declineLabel: '我先去恢复电源',
      },
      {
        questId: 'sq-ch2-02',
        lines: ['ch2_linlan_offer_02:0', 'ch2_linlan_offer_02:1', 'ch2_linlan_offer_02:2'],
        acceptLabel: '我去找日志',
        declineLabel: '现在没空翻柜子',
      },
      {
        questId: 'sq-ch2-03',
        lines: ['ch2_linlan_offer_03:0', 'ch2_linlan_offer_03:1', 'ch2_linlan_offer_03:2'],
        acceptLabel: '我去冷库取',
        declineLabel: '那些样本先放一放',
      },
    ],
    questActive: {
      'sq-ch2-01': ['ch2_linlan_active_01:0', 'ch2_linlan_active_01:1'],
      'sq-ch2-02': ['ch2_linlan_active_02:0', 'ch2_linlan_active_02:1'],
      'sq-ch2-03': ['ch2_linlan_active_03:0', 'ch2_linlan_active_03:1'],
    },
    questDone: {
      'sq-ch2-01': ['ch2_linlan_done_01:0', 'ch2_linlan_done_01:1', 'ch2_linlan_done_01:2', 'ch2_linlan_done_01:3'],
      'sq-ch2-02': ['ch2_linlan_done_02:0', 'ch2_linlan_done_02:1', 'ch2_linlan_done_02:2'],
      'sq-ch2-03': ['ch2_linlan_done_03:0', 'ch2_linlan_done_03:1', 'ch2_linlan_done_03:2', 'ch2_linlan_done_03:3'],
    },
    rescueQuest: 'sq-ch2-01',
    bonus: '获救后提供地图情报与终端解密支持：区域标记与数据读取更完整（第二章）。',
  },
  ahai: {
    id: 'ahai',
    name: '阿海',
    role: '码头轮机工',
    chapter: 3,
    bio: '四十多岁的码头轮机工，晨星号的轮机、绞盘和缆绳都归他管。他话少，手上的油污比谁都厚；风暴来的时候，别人往舱里躲，他往机舱里钻。他认一条死理：船可以等，孩子和伤员不能等。',
    appearance: '四十多岁，油污工装、毛线帽、络腮胡，腰间挂着扳手和缆绳刀。',
    greeting: ['ch3_ahai_greet:0', 'ch3_ahai_greet:1', 'ch3_ahai_greet:2'],
    idle: ['ch3_ahai_idle:0', 'ch3_ahai_idle:1'],
    questOffers: [
      {
        questId: 'sq-ch3-01',
        lines: ['ch3_ahai_offer_01:0', 'ch3_ahai_offer_01:1', 'ch3_ahai_offer_01:2'],
        acceptLabel: '我去找燃料和保险丝',
        declineLabel: '船还能撑，先顾主线',
      },
      {
        questId: 'sq-ch3-02',
        lines: ['ch3_ahai_offer_02:0', 'ch3_ahai_offer_02:1', 'ch3_ahai_offer_02:2'],
        acceptLabel: '我去清通道',
        declineLabel: '先不管跳板了',
      },
    ],
    questActive: {
      'sq-ch3-01': ['ch3_ahai_active_01:0', 'ch3_ahai_active_01:1'],
      'sq-ch3-02': ['ch3_ahai_active_02:0', 'ch3_ahai_active_02:1'],
    },
    questDone: {
      'sq-ch3-01': ['ch3_ahai_done_01:0', 'ch3_ahai_done_01:1', 'ch3_ahai_done_01:2', 'ch3_ahai_done_01:3'],
      'sq-ch3-02': ['ch3_ahai_done_02:0', 'ch3_ahai_done_02:1', 'ch3_ahai_done_02:2'],
    },
    rescueQuest: 'sq-ch3-01',
    bonus: '获救后守好晨星号：登船更稳，离港前补给更足（第三章）。',
  },
};
