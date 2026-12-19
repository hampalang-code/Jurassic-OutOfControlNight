/**
 * Personal quest nodes: one per character per chapter (4 × 3 = 12).
 *
 * Interaction points are frozen with the lead / engine:
 *  - grant:   ch1 围栏区/破栏附近的“孩子踪迹”; ch2 厨房储藏室（开门）; ch3 码头（确认登船）
 *  - sattler: ch1 雨林侧路“生病的三角龙”; ch2 医疗室“受伤的安保”; ch3 码头“处理伤员并送船”
 *  - malcolm: ch1 维护站安保柜（记录仪/笔记）; ch2 控制室主终端（失序数据）; ch3 诱饵站控制台（校准诱饵）
 *  - muldoon: ch1 维护站安保柜（装备/日志）; ch2 厨房/走廊技能陷阱制服迅猛龙（事件型）; ch3 围栏区/诱饵站陷阱点（布最后陷阱）
 *
 * `hint` doubles as the HUD personal-quest line: it must tell the player what
 * to do and where to look, without revealing coordinates.
 * Owned by the narrative teammate; re-exported by ./index.ts.
 */
import type { CharacterId, PersonalNodeDef } from '../game/types';

export const PERSONAL_NODES: Record<CharacterId, PersonalNodeDef[]> = {
  grant: [
    {
      character: 'grant',
      chapter: 1,
      title: '风中的脚印',
      hint: '在围栏区破栏附近寻找蒂姆与莱克斯留下的踪迹；看不清方向时，用“猎食者直觉”让隐藏的脚印与线索显形。',
      completeText:
        '围栏边有两串小脚印，一直延伸到通往游客中心的路。蒂姆的背包落在草丛里，里面是半包糖和一张画满恐龙的地图——他们走得不远。你蹲下来，把脚印拓进随身的本子里。',
    },
    {
      character: 'grant',
      chapter: 2,
      title: '厨房储藏室',
      hint: '在厨房找到蒂姆与莱克斯藏身的储藏室，打开门把他们救出来；迅猛龙随时会围上来，别在门口久留。',
      completeText:
        '储藏室的门开了。蒂姆举着一把汤勺挡在前面，莱克斯怀里抱着一罐没开封的冰淇淋。你一手一个，把他们推向安全出口：“跟紧我，别回头。”',
    },
    {
      character: 'grant',
      chapter: 3,
      title: '登船名单',
      hint: '抵达码头后，在登船处找到蒂姆与莱克斯，亲眼确认他们安全登船。',
      completeText:
        '两个孩子裹着同一条毯子坐在船舱里。蒂姆朝你挥了挥那把汤勺，莱克斯正把冰淇淋分给旁边的伤员。你在名单上把他们的名字看了两遍，才签下自己的。',
    },
  ],
  sattler: [
    {
      character: 'sattler',
      chapter: 1,
      title: '生病的三角龙',
      hint: '在雨林侧路找到那头生病的三角龙，靠近后安抚它，并取到一剂抗毒血清。',
      completeText:
        '你把手掌贴在三角龙的鼻梁上，等它粗重的呼吸慢慢平下来。针管里多了半管淡金色的血清——对付双脊龙的毒液，这比任何说明书都管用。',
    },
    {
      character: 'sattler',
      chapter: 2,
      title: '医疗室里的伤员',
      hint: '在游客中心医疗室找到受伤的安保员老陈，替他处理伤口、稳住伤情，让他能撑到撤离。',
      completeText:
        '夹板固定好，绷带缠紧。老陈疼得直咧嘴，还不忘问：“这算工伤吧？”你说：“算。上了船我帮你填表。”',
    },
    {
      character: 'sattler',
      chapter: 3,
      title: '一个都不能少',
      hint: '到码头后找到等待处置的伤员，替他们做最后处理，再一个一个送上跳板。',
      completeText:
        '最后一个伤员扶着你的肩膀踏上跳板，回头冲你点了点头。你数了一遍空掉的药箱，又数了一遍船上的人——这次，数字对上了。',
    },
  ],
  malcolm: [
    {
      character: 'malcolm',
      chapter: 1,
      title: '被扣下的研究记录',
      hint: '在维护站打开安保柜，把被扣下的记录仪与笔记取回来。',
      completeText:
        '记录仪还在，电量只剩百分之十二；笔记压在它底下。你翻到最后一页，那是你两周前写的批注：“最不该出错的地方，往往最先出错。”你吹了声口哨：“看，我就说。”',
    },
    {
      character: 'malcolm',
      chapter: 2,
      title: '失控曲线',
      hint: '在控制室主终端调出系统失序数据，把迅猛龙的包抄路线记进笔记。',
      completeText:
        '曲线在屏幕上陡然上扬，像一张被扯紧的网。你记下了那个拐角——它们不会从正门来，它们会绕到你以为安全的那一侧。',
    },
    {
      character: 'malcolm',
      chapter: 3,
      title: '一场预言',
      hint: '到诱饵站控制台校准诱饵频率；等诱饵响起，亲眼看着它们按你的曲线撞在一起。',
      completeText:
        '频率校准完毕，指针稳稳停在你算好的那一格。你退后一步，压低帽檐：“好了，等诱饵响起来，按曲线走。”',
    },
  ],
  muldoon: [
    {
      character: 'muldoon',
      chapter: 1,
      title: '旧装备',
      hint: '在维护站打开安保柜，取回你的猎场看守装备与日志。',
      completeText:
        '麻醉镖、备用气瓶，还有那本卷了边的日志。熟悉的重量回到手里，你在最后一页写下：“今晚，猎场归我管。”',
    },
    {
      character: 'muldoon',
      chapter: 2,
      title: '厨房伏击',
      hint: '在厨房或走廊把“猎场陷阱”布在迅猛龙的必经之路上，等它踩中。',
      completeText:
        '铁齿合拢，那只迅猛龙被牢牢困在原地，尾巴抽得台面叮当响。你走过去检查锁扣，低声说：“抓到你了。”',
    },
    {
      character: 'muldoon',
      chapter: 3,
      title: '最后一道防线',
      hint: '在通往诱饵站的围栏区陷阱点布下最后一处猎场陷阱，替其他人断后，然后立刻赶往码头。',
      completeText:
        '你扣好陷阱的保险，把最后一点诱饵挂上触发线。身后传来金属绷紧的声音——今晚的猎场，到此为止。你转身朝码头跑去。',
    },
  ],
};
