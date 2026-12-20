/**
 * v2.0 personal quest nodes: one per character per chapter (12).
 * Ids follow ids.ts NODE_IDS (`node:<character>:<chapter>`); voiceKey === id.
 * Interaction points follow docs/V2_DESIGN.md §2:
 *   ch1: grant poi-tracks / sattler 饲喂站小满 / malcolm 吉普残骸记录仪 / muldoon 围栏门电闸
 *   ch2: grant 厨房储藏室 / sattler 医疗室老陈 / malcolm 控制室 3 号机 / muldoon 厨房伏击
 *   ch3: grant 码头登船 / sattler 码头急救点 / malcolm 广播塔 / muldoon 诱饵站旁陷阱
 * 3/3 nodes => dawn ending; any node missing => survivor ending.
 * Owned by narrative; re-exported by ./index.ts.
 */
import type { NodeDef } from './types';

export const NODES: NodeDef[] = [
  /* -------------------------------- Grant -------------------------------- */
  {
    id: 'node:grant:1',
    character: 'grant',
    chapter: 1,
    title: '风中的脚印',
    prompt: '检查泥地上的小脚印',
    voiceKey: 'node:grant:1',
    completeText:
      '两串小脚印从吉普车辙一直延伸到通往游客中心的栈道边，一深一浅，走得很急。草丛里还躺着半包被雨泡透的水果糖，糖纸上的恐龙图案被踩掉了一半。你把脚印的方向记在心里——他们没走远，而且正在往游客中心去。',
  },
  {
    id: 'node:grant:2',
    character: 'grant',
    chapter: 2,
    title: '厨房储藏室',
    prompt: '打开储藏室，找到蒂姆与莱克斯',
    voiceKey: 'node:grant:2',
    completeText:
      '储藏室的门开了。蒂姆举着一把汤勺挡在前面，莱克斯怀里抱着一罐没开封的冰淇淋，两个人脸上都是干的泪痕。你看了一眼地上的糖纸和画满恐龙的游园图——和吉普残骸里那半包糖是同一款。你蹲下来，尽量让声音平稳：“我是格兰特。你外公在码头等你们。跟着我，别回头。”',
  },
  {
    id: 'node:grant:3',
    character: 'grant',
    chapter: 3,
    title: '登船名单',
    prompt: '在码头确认蒂姆与莱克斯登船',
    voiceKey: 'node:grant:3',
    completeText:
      '蒂姆和莱克斯坐在船舱最里面，裹着同一条毛毯。蒂姆把那把汤勺插在背包侧袋里，像带着一枚勋章；莱克斯把冰淇淋分了一半给旁边绑着绷带的老陈。你在登船名单上找到那两个名字，看了两遍，才在“监护人”一栏签下自己：艾伦·格兰特。',
  },

  /* ------------------------------- Sattler ------------------------------- */
  {
    id: 'node:sattler:1',
    character: 'sattler',
    chapter: 1,
    title: '饲喂站的小姑娘',
    prompt: '为小满处理伤口',
    voiceKey: 'node:sattler:1',
    completeText:
      '小满的伤在小腿外侧，是被翻倒的铁皮饲料槽划开的，不算深，但雨水泥浆都糊在里面。你清创、上药、缠紧绷带，又教她怎么按住伤口别乱动。她疼得直抽气，还惦记着棚里那头受惊的小三角龙：“它叫阿角，胆子小，你别吓它。”',
  },
  {
    id: 'node:sattler:2',
    character: 'sattler',
    chapter: 2,
    title: '医疗室的伤员',
    prompt: '为医疗室的伤员做急救',
    voiceKey: 'node:sattler:2',
    completeText:
      '老陈的伤在左腿和肋侧，是被迅猛龙撞翻药柜时压的；没有伤到动脉，但失血不少。你剪开裤腿、压迫止血、固定夹板，又给他挂上最后半袋生理盐水。他咬着牙问：“这算工伤吧？”你头也不抬：“算。上了船我帮你填表。”',
  },
  {
    id: 'node:sattler:3',
    character: 'sattler',
    chapter: 3,
    title: '一个都不能少',
    prompt: '在码头急救点为伤员做最后处置并送船',
    voiceKey: 'node:sattler:3',
    completeText:
      '码头急救点的照明只剩一盏应急灯。你给最后一个伤员换完绷带，把老陈的夹板又紧了一道，然后一个一个把他们扶上跳板。老陈拄着临时削的拐，非要自己走：“我这腿还能动，别弄得像我快不行了。”你数了一遍空掉的药箱，又数了一遍船上的人——这次，数字对上了。',
  },

  /* ------------------------------- Malcolm ------------------------------- */
  {
    id: 'node:malcolm:1',
    character: 'malcolm',
    chapter: 1,
    title: '混沌记录仪',
    prompt: '取回记录仪与断电前的数据',
    voiceKey: 'node:malcolm:1',
    completeText:
      '记录仪卡在后座夹缝里，外壳裂了一道口子，指示灯还在一闪一闪。你把它贴在耳边，扬声器里先是雨声，然后是马尔科姆自己的声音：“17:05，东区母线电压二百一十伏，比额定值低了一成——他们又把旁路打开了。”录音到 17:35 戛然而止，最后一声是远处的雷鸣。',
  },
  {
    id: 'node:malcolm:2',
    character: 'malcolm',
    chapter: 2,
    title: '控制室真相',
    prompt: '调取控制室底层日志与原始记录',
    voiceKey: 'node:malcolm:2',
    completeText:
      '你绕开被锁死的界面，从 3 号机里拖出了 8 月 14 日的原始记录，还有今晚 17:12 的工单——申请人韦伯，事由“验收前夜间电压巡检”，旁边是演示模式的审批回执。两年的记录像两条重叠的曲线：同一条旁路，同一段被静音的告警，同一个写着“意外”的结论。你把它们拷进记录仪，听见走廊里传来爪子刮过地板的声音。',
  },
  {
    id: 'node:malcolm:3',
    character: 'malcolm',
    chapter: 3,
    title: '最后的广播',
    prompt: '在广播塔播出真相',
    voiceKey: 'node:malcolm:3',
    completeText:
      '你把记录仪接上广播塔的控制台，按下播音键。先是一段电流的杂音，然后是你自己的声音，穿过雨幕、越过海面：“这里是努布拉岛。今晚的断电不是天灾。去年八月十四日，也不是。”身后，围栏区的吼声一阵高过一阵；你关掉监听，把音量推到最大。信号还在，天也快亮了。',
  },

  /* ------------------------------- Muldoon ------------------------------- */
  {
    id: 'node:muldoon:1',
    character: 'muldoon',
    chapter: 1,
    title: '围栏电闸',
    prompt: '检查并复位围栏门电闸',
    voiceKey: 'node:muldoon:1',
    completeText:
      '围栏门的电闸箱被人从“自动”拨到了“旁路”，锁扣上还挂着半截没剪断的铅封。你把闸刀复位，指示灯闪了两下，重新亮起暗红色的“带电”字样。穆尔多在无线电里听完，只回了一句：“好。别让它再被人拨回去。”',
  },
  {
    id: 'node:muldoon:2',
    character: 'muldoon',
    chapter: 2,
    title: '厨房伏击',
    prompt: '在厨房设伏，解决那只落单的迅猛龙',
    voiceKey: 'node:muldoon:2',
    completeText:
      '钢齿合拢的脆响盖过了抽油烟机的嗡鸣。那只迅猛龙被死死按在灶台边，尾巴抽翻了整排不锈钢餐盘；你走上前，确认它再也站不起来。厨房另一头传来同伴的呼应声，隔着两道墙，听起来像在数人头。你退进阴影里，把枪重新压满子弹——猎场里没有第二次机会。',
  },
  {
    id: 'node:muldoon:3',
    character: 'muldoon',
    chapter: 3,
    title: '诱饵与猎场',
    prompt: '在诱饵站旁布下最后一道陷阱',
    voiceKey: 'node:muldoon:3',
    completeText:
      '你把最后一副捕兽夹布在诱饵站通往码头的窄口，引线贴着围栏的阴影，钢齿用湿泥盖好。远处，诱饵广播已经开始嘶鸣，霸王龙的低吼震得铁皮棚嗡嗡作响。你退后两步，检查保险，又把备用弹匣在掌心磕了磕。猎场看守的规矩：门要留一道，但得先让该走的人走过去。',
  },
];

/** Alias kept for consumers that prefer the v1-style name. */
export const PERSONAL_NODES = NODES;
