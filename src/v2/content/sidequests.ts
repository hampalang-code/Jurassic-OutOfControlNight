/**
 * v2.0 side quests (9): 3 per chapter.
 * Step targets mirror QUEST_TARGETS in ids.ts exactly (same ids, same order).
 * sq-ch3-03 is the radio-auto quest offered by Lin Lan on the radio; the other
 * eight are offered by NPCs in person. Rescue quests follow NPC_RESCUE_QUEST:
 *   zhou -> sq-ch1-01, xiaoman -> sq-ch1-02, linlan -> sq-ch2-01, ahai -> sq-ch3-01.
 * Rewards only use ids from src/v2/game/data.ts (materials/ammo/items/weapons/
 * blueprints/logs). Side quests never gate the main story or the ending tier.
 * Owned by narrative; re-exported by ./index.ts.
 */
import type { SideQuestDef } from './types';

export const SIDE_QUESTS: SideQuestDef[] = [
  /* ------------------------------- Chapter 1 ------------------------------ */
  {
    id: 'sq-ch1-01',
    chapter: 1,
    giver: 'zhou',
    offerMode: 'npc',
    title: '围栏巡检',
    summary: '替腿脚不便的老周把东区围栏的西段、东段两个巡检点走一遍——他怀疑今晚有人动过手脚。',
    steps: [
      { id: 'sq:ch1-01:a', text: '检查西段围栏巡检点（门锁与告警盒）', kind: 'interact', target: 'sq:ch1-01:a' },
      { id: 'sq:ch1-01:b', text: '检查东段围栏巡检点（电闸旁路与铅封）', kind: 'interact', target: 'sq:ch1-01:b' },
      { id: 'talk:zhou', text: '回护林站向老周报告巡检结果', kind: 'talk', target: 'talk:zhou' },
    ],
    rewards: {
      materials: { metal: 2, wood: 1 },
      ammo: { ammo_pistol: 12 },
      blueprints: ['recipe:trap'],
    },
    rescueNpc: 'zhou',
  },
  {
    id: 'sq-ch1-02',
    chapter: 1,
    giver: 'xiaoman',
    offerMode: 'npc',
    title: '药箱',
    summary: '小满在饲喂站被倒下的饲料槽划伤了腿。去护林站药柜取药，再找回她落在饲喂站的急救箱，回来替她处理伤口。',
    steps: [
      { id: 'sq:ch1-02:med', text: '去护林站药柜取急救药品', kind: 'collect', target: 'sq:ch1-02:med' },
      { id: 'sq:ch1-02:kit', text: '找回小满落在饲喂站的急救箱', kind: 'collect', target: 'sq:ch1-02:kit' },
      { id: 'talk:xiaoman', text: '把药和急救箱带回饲喂站，替小满处理伤口', kind: 'talk', target: 'talk:xiaoman' },
    ],
    rewards: {
      weapons: ['tranq'],
      ammo: { ammo_tranq: 4 },
      items: { medkit: 2 },
      materials: { cloth: 2, chemicals: 1 },
    },
    rescueNpc: 'xiaoman',
  },
  {
    id: 'sq-ch1-03',
    chapter: 1,
    giver: 'zhou',
    offerMode: 'npc',
    title: '巡逻员的遗物',
    summary: '去东南旧观察哨取回老秦的储物箱，再到无线电塔中继调出旧对讲机里最后一段录音，放给老周听。',
    steps: [
      { id: 'sq:ch1-03:cache', text: '在旧观察哨找到老秦的储物箱', kind: 'collect', target: 'sq:ch1-03:cache' },
      { id: 'sq:ch1-03:radio', text: '到无线电塔中继调出老秦最后的录音', kind: 'interact', target: 'sq:ch1-03:radio' },
      { id: 'talk:zhou', text: '把老秦的遗物与录音带回护林站', kind: 'talk', target: 'talk:zhou' },
    ],
    rewards: {
      weapons: ['shotgun'],
      ammo: { ammo_shotgun: 6 },
      items: { battery: 1 },
    },
  },

  /* ------------------------------- Chapter 2 ------------------------------ */
  {
    id: 'sq-ch2-01',
    chapter: 2,
    giver: 'linlan',
    offerMode: 'npc',
    title: '配电校准',
    summary: '林岚被压在控制台前走不开：替她校准配电间的三路继电器，让她能锁住主控、跟你们一起撤。',
    steps: [
      { id: 'sq:ch2-01:relay-a', text: '校准控制室的 A 路继电器', kind: 'interact', target: 'sq:ch2-01:relay-a' },
      { id: 'sq:ch2-01:relay-b', text: '校准厨房配电箱的 B 路继电器', kind: 'interact', target: 'sq:ch2-01:relay-b' },
      { id: 'sq:ch2-01:relay-c', text: '校准车库配电箱的 C 路继电器', kind: 'interact', target: 'sq:ch2-01:relay-c' },
      { id: 'talk:linlan', text: '回大厅向林岚确认主控已锁定', kind: 'talk', target: 'talk:linlan' },
    ],
    rewards: {
      materials: { electronics: 2, metal: 1 },
      items: { part_light: 1, battery: 1 },
      blueprints: ['recipe:part_light'],
    },
    rescueNpc: 'linlan',
  },
  {
    id: 'sq-ch2-02',
    chapter: 2,
    giver: 'linlan',
    offerMode: 'npc',
    title: '研究日志',
    summary: '实验室里有两本没来得及归档的研究日志；把它们找回来，林岚能补全被抽走的那一页真相。',
    steps: [
      { id: 'sq:ch2-02:log-a', text: '找到实验室 A 柜的研究日志', kind: 'collect', target: 'sq:ch2-02:log-a' },
      { id: 'sq:ch2-02:log-b', text: '找到实验室 B 柜的原始采样记录', kind: 'collect', target: 'sq:ch2-02:log-b' },
      { id: 'talk:linlan', text: '把两本日志交给林岚比对时间线', kind: 'talk', target: 'talk:linlan' },
    ],
    rewards: {
      materials: { chemicals: 2 },
      blueprints: ['recipe:syringe'],
      logs: ['log:ch2:2'],
    },
  },
  {
    id: 'sq-ch2-03',
    chapter: 2,
    giver: 'linlan',
    offerMode: 'npc',
    title: '冷藏样本',
    summary: '冷库里的抗毒血清样本正在回温；取回冷藏箱和冷却剂，别让去年八月的检测结果跟着一起烂掉。',
    steps: [
      { id: 'sq:ch2-03:cooler', text: '从厨房冷库取回 V-08 冷藏箱', kind: 'collect', target: 'sq:ch2-03:cooler' },
      { id: 'sq:ch2-03:coolant', text: '在实验台找到备用冷却剂', kind: 'collect', target: 'sq:ch2-03:coolant' },
      { id: 'talk:linlan', text: '把冷藏样本交给林岚封存', kind: 'talk', target: 'talk:linlan' },
    ],
    rewards: {
      materials: { cloth: 2, chemicals: 1 },
      items: { part_barricade: 1, medkit: 1 },
      blueprints: ['recipe:part_barricade'],
    },
  },

  /* ------------------------------- Chapter 3 ------------------------------ */
  {
    id: 'sq-ch3-01',
    chapter: 3,
    giver: 'ahai',
    offerMode: 'npc',
    title: '燃料与保险丝',
    summary: '晨星号要赶在 05:40 的潮位离港；替阿海把备用燃料和码头保险丝找齐，他才能安心上船。',
    steps: [
      { id: 'sq:ch3-01:fuel', text: '在维护场找到备用燃料桶', kind: 'collect', target: 'sq:ch3-01:fuel' },
      { id: 'sq:ch3-01:fuse', text: '在码头配电箱找到备用保险丝', kind: 'collect', target: 'sq:ch3-01:fuse' },
      { id: 'talk:ahai', text: '把燃料与保险丝交给阿海', kind: 'talk', target: 'talk:ahai' },
    ],
    rewards: {
      materials: { chemicals: 2, metal: 2 },
      items: { battery: 2, part_barricade: 1 },
      ammo: { ammo_rifle: 6 },
    },
    rescueNpc: 'ahai',
  },
  {
    id: 'sq-ch3-02',
    chapter: 3,
    giver: 'ahai',
    offerMode: 'npc',
    title: '清出登船通道',
    summary: '码头跳板被两处缆绳和杂物卡住了；把它们清开，让伤员和孩子先上船。',
    steps: [
      { id: 'sq:ch3-02:rope-a', text: '解开东侧跳板上的缠结缆绳', kind: 'interact', target: 'sq:ch3-02:rope-a' },
      { id: 'sq:ch3-02:rope-b', text: '移开西侧登船通道的杂物箱', kind: 'interact', target: 'sq:ch3-02:rope-b' },
      { id: 'talk:ahai', text: '告诉阿海登船通道已经清空', kind: 'talk', target: 'talk:ahai' },
    ],
    rewards: {
      materials: { wood: 3, cloth: 2 },
      items: { medkit: 1, trap: 1 },
      ammo: { ammo_pistol: 12 },
    },
  },
  {
    id: 'sq-ch3-03',
    chapter: 3,
    giver: 'linlan',
    offerMode: 'radio-auto',
    title: '最后的证据',
    summary: '林岚在无线电里求助：证据核心、上行链路、广播塔天线——把今晚和去年八月的真相传到海那边去。',
    steps: [
      { id: 'sq:ch3-03:core', text: '在维护场取回证据核心', kind: 'collect', target: 'sq:ch3-03:core' },
      { id: 'sq:ch3-03:uplink', text: '把证据核心接上广播塔上行链路', kind: 'interact', target: 'sq:ch3-03:uplink' },
      { id: 'sq:ch3-03:antenna', text: '校准广播塔天线，把证据发出去', kind: 'interact', target: 'sq:ch3-03:antenna' },
    ],
    rewards: {
      materials: { electronics: 3, metal: 2 },
      items: { medkit: 2, battery: 1 },
      ammo: { ammo_flare: 2 },
    },
    radioOffer: ['ch3_sq03_offer:0', 'ch3_sq03_offer:1', 'ch3_sq03_offer:2'],
    radioDone: ['ch3_sq03_done:0', 'ch3_sq03_done:1', 'ch3_sq03_done:2'],
  },
];
