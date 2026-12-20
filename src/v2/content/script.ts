/**
 * v2.0 voiced script: all line-level text (SCRIPT) + ordered HUD radio sequences (RADIO).
 *
 * Key conventions (every key starts with ch1_ / ch2_ / ch3_ so the voice pipeline
 * can assign a chapter by prefix alone):
 *  - RADIO sequences: `<sequenceId>:<idx>` for the 17 required sequences; the two
 *    radio-auto side-quest sequences use `ch3_sq03_offer:<i>` / `ch3_sq03_done:<i>`.
 *  - Extra sequences: `char_intro_<character>` (ch1, selected character only) and
 *    `ch2_kids_other` (non-Grant only; explains that Grant got the kids out).
 *  - NPC lines: `ch<N>_<npc>_<greet|idle|offer|active|done>[_<quest>]:<i>`.
 *  - Dynamic events: `ch<N>_ev_<type>:0`.
 *
 * `radio: true` + `group: 'radio'` ONLY for entries played from RADIO sequences
 * (light radio filter); NPC lines are `radio: false, group: 'npc'`; event
 * broadcasts are `radio: false, group: 'event'` (clean). Long-form prose
 * (prologue / chapter cards / archives / nodes / endings) lives in its own file
 * and is voiced from there, not from SCRIPT.
 *
 * Every SCRIPT key is referenced by RADIO, NPCS, SIDE_QUESTS or EVENTS and is
 * asserted in ./content.test.ts. All text is original; no film dialogue.
 * Owned by narrative; re-exported by ./index.ts.
 */
import type { RadioSequences, Script } from './types';

type Entry = Script[string];

const radio = (speaker: Entry['speaker'], text: string): Entry => ({ speaker, text, radio: true, group: 'radio' });
const npc = (speaker: Entry['speaker'], text: string): Entry => ({ speaker, text, radio: false, group: 'npc' });
const ev = (speaker: Entry['speaker'], text: string): Entry => ({ speaker, text, radio: false, group: 'event' });

export const SCRIPT: Script = {
  /* ====================================================================== *
   *  RADIO — required sequences (RADIO_SEQUENCE_IDS in ids.ts)             *
   * ====================================================================== */

  /* ------------------------------- Ch1 radio ------------------------------ */
  // ch1_intro (day, rain-forest entry; four lines in parallel + Hammond at the dock)
  'ch1_intro:0': radio('电台', '气象台消息：热带风暴“海伦”提前转向，预计傍晚登陆努布拉岛。最后一班日间船 16:40 离港，夜间客轮全部停航。'),
  'ch1_intro:1': radio('哈蒙德', '各位，我是哈蒙德。欢迎来到努布拉岛——别被太阳骗了，风暴比预报来得快。'),
  'ch1_intro:2': radio('哈蒙德', '今天只是验收前的例行巡检。老周在护林站等你们，先去跟他碰头，用站里的电台回我。'),
  'ch1_intro:3': radio('哈蒙德', '我在码头安全屋。日间船已经走了，今晚最后一班是晨星号，05:40 开船。'),
  'ch1_intro:4': radio('哈蒙德', '你们四个分头看：格兰特盯围栏区，萨特勒去饲喂站，马尔科姆看他的数据，穆尔多检查电闸。别走散。'),

  // ch1_ranger (ranger station: old Zhou + Hammond on the radio)
  'ch1_ranger:0': radio('老周', '我是老周。电台还能用，就是信号跟这鬼天气一样，一阵一阵的。'),
  'ch1_ranger:1': radio('哈蒙德', '老周，东区围栏的读数怎么样？我这边控制室的灯已经闪了两回了。'),
  'ch1_ranger:2': radio('老周', '不怎么样。入夜前的电压巡检一直没做完，告警灯还是黑的。控制箱在围栏区入口，去个人看一眼。'),
  'ch1_ranger:3': radio('哈蒙德', '先别管别的，去东区围栏控制箱做一次复位。小心高压侧，别用手碰。'),
  'ch1_ranger:4': radio('老周', '观景吉普翻在东区排水沟里了。两个孩子往游客中心跑了……我腿不行，追不上。'),
  'ch1_ranger:5': radio('哈蒙德', '蒂姆和莱克斯？天哪……他们认得路，对吧？先复位控制箱，然后我们去找他们。'),

  // ch1_storm (inspecting the control box: storm lands, power dies, T-Rex is out)
  'ch1_storm:0': radio('电台', '气象台警报：热带风暴“海伦”已在努布拉岛登陆，阵风十一级，请所有人员立即进入坚固建筑避险。'),
  'ch1_storm:1': radio('系统广播', '东区母线失压。备用电源自动切换——跳过。切换模式：演示，需手动确认。'),
  'ch1_storm:2': radio('哈蒙德', '什么？手动确认？谁把自动切换关了——控制箱的读数掉到零了！'),
  'ch1_storm:3': radio('穆尔多', '东区围栏没电了。所有人离开围栏——现在。别站在栅栏边上。'),
  'ch1_storm:4': radio('哈蒙德', '天哪……它出来了。霸王龙撞开了围栏，往维护站方向去了！'),
  'ch1_storm:5': radio('马尔科姆', '我早就说过。这条曲线我画了三个月，它偏偏挑今晚兑现。往维护站方向走，别跑直线！'),

  // ch1_trex (T-Rex pursuit through the paddock at night)
  'ch1_trex:0': radio('穆尔多', '它出来了。别跟它硬碰硬——你手里的家伙打不穿它的皮，先找掩体。'),
  'ch1_trex:1': radio('哈蒙德', '它朝维护站去了！别站在空地上，往棚子和货箱后面躲！'),
  'ch1_trex:2': radio('马尔科姆', '它不是在追你，它是在算你。你一跑直线，它就知道你下一脚踩哪儿。'),
  'ch1_trex:3': radio('格兰特', '听我说，别盯它的嘴，看它的肩膀。肩膀一沉，它就要扑了。'),
  'ch1_trex:4': radio('萨特勒', '被它擦到别硬撑。先找地方缓一口气，把血止住。'),
  'ch1_trex:5': radio('哈蒙德', '维护站里有应急电闸！合上它，电栅栏能把那东西逼退——快！'),

  // ch1_breaker (main breaker at the maintenance shed)
  'ch1_breaker:0': radio('哈蒙德', '维护站的主电闸能把围栏区的电送回去。三路闸刀，先左、再中、最后右。'),
  'ch1_breaker:1': radio('穆尔多', '顺序别错。错一路就会跳闸，到时候整个维护站都得跟着黑。'),
  'ch1_breaker:2': radio('老周', '电闸合上以后，围栏那一侧会重新带电。别站在电栅栏边上逞英雄。'),
  'ch1_breaker:3': radio('哈蒙德', '合闸的时候站稳。电栅栏认电不认人。'),
  'ch1_breaker:4': radio('穆尔多', '灯亮起来以后别停。它只是被逼退，不是被解决。'),
  'ch1_breaker:5': radio('电台', '围栏区主段恢复供电。东区围栏完整性告警——仍未解除。'),

  // ch1_outro (repair tunnel to the visitor center)
  'ch1_outro:0': radio('哈蒙德', '维修通道的门开了！做得好——顺着通道一直走，就能进游客中心。'),
  'ch1_outro:1': radio('电台', '维修通道照明已恢复。请沿绿色指示带通行，不要触碰裸露线缆。'),
  'ch1_outro:2': radio('哈蒙德', '孩子们往游客中心去了。格兰特，如果你在听，跟着脚印走；其他人，看到他们的话，带他们一起走。'),
  'ch1_outro:3': radio('马尔科姆', '游客中心现在就是一栋黑盒子。林岚在里头，她认得路——先找到她。'),
  'ch1_outro:4': radio('哈蒙德', '我在码头安全屋等你们。记住，晨星号五点四十开船，别让我等到天亮。'),

  /* ------------------------------- Ch2 radio ------------------------------ */
  // ch2_intro (entering the dark visitor center)
  'ch2_intro:0': radio('电台', '游客中心主电源离线。应急照明剩余电量：不足三小时。'),
  'ch2_intro:1': radio('哈蒙德', '游客中心一片漆黑。林岚在大厅等你们——主控终端在控制室，得先有电才能启动。'),
  'ch2_intro:2': radio('林岚', '我是林岚。配电间在主控室旁边，保险丝烧了一路；厨房和保安室应该有备件。'),
  'ch2_intro:3': radio('哈蒙德', '先恢复主电源，再启动主控终端，把码头通道打开。这是你们今晚唯一的路。'),
  'ch2_intro:4': radio('林岚', '还有，厨房那边有动静。脚步很轻，不止一只——别走正中间。'),
  'ch2_intro:5': radio('哈蒙德', '蒂姆和莱克斯……如果他们在楼里，先找到他们。拜托了。'),

  // ch2_power (restoring main power)
  'ch2_power:0': radio('林岚', '配电间在走廊尽头。三路继电器先校准，再合主闸——别倒着来。'),
  'ch2_power:1': radio('哈蒙德', '保险丝找到了吗？没有备件的话，就直接合闸试试，但别用手碰铜排。'),
  'ch2_power:2': radio('林岚', '主闸合上以后，控制室的灯会先亮一下。别高兴太早，安保系统还没回来。'),
  'ch2_power:3': radio('系统广播', '主电源恢复。当前供电：照明、门禁、控制室。安保系统离线，监控录像中断。'),
  'ch2_power:4': radio('马尔科姆', '主控终端会记下谁在什么时候动过什么。别只看屏幕，看看底层日志。'),
  'ch2_power:5': radio('林岚', '对。3 号机里有原始记录，界面上的东西被人擦过。'),

  // ch2_terminal (main terminal: dock channel + data + the truth)
  'ch2_terminal:0': radio('林岚', '终端启动了。先别急着点“完成”——主控会要求你确认两件事：码头通道，和园区数据导出。'),
  'ch2_terminal:1': radio('系统广播', '码头通道：已解锁。园区数据导出：进行中。安保日志：存在未授权覆盖记录。'),
  'ch2_terminal:2': radio('林岚', '看到了吗？演示模式的审批回执，还有去年八月十四日的原始记录。他们不是没发现，他们是按下去。'),
  'ch2_terminal:3': radio('马尔科姆', '我就知道。这条曲线不是天灾画出来的，是有人拿尺子比着画的。'),
  'ch2_terminal:4': radio('哈蒙德', '……数据先留着。等上了船，该交给谁，我来想办法。先让所有人活着出去。'),
  'ch2_terminal:5': radio('林岚', '终端会把日志同步到我的平板。剩下的，得靠人把它带出去。'),

  // ch2_outro (leaving via the garage)
  'ch2_outro:0': radio('哈蒙德', '车库的门开了！码头通道已经解锁，沿着维修坡道出去，一直往诱饵站走。'),
  'ch2_outro:1': radio('林岚', '主控还亮着。我会在频道上守着——到了诱饵站，找阿海。'),
  'ch2_outro:2': radio('电台', '室外能见度低，围栏区仍有活动个体。请沿维护场边缘移动，避免使用主干道。'),
  'ch2_outro:3': radio('萨特勒', '路上不管看见谁，先看一眼伤在哪儿。能走的扶着走，走不了的喊我。'),
  'ch2_outro:4': radio('哈蒙德', '诱饵站有阿海接应。晨星号五点四十开船，别耗到最后一分钟。'),

  // ch2_kids_other (non-Grant only: Grant got the kids out off-screen)
  'ch2_kids_other:0': radio('哈蒙德', '格兰特传来消息——他在厨房的储藏室里找到了两个孩子，两个都平安。'),
  'ch2_kids_other:1': radio('哈蒙德', '他已经把他们带到大厅安全屋了。你专心走自己的路，别让他们的惊险白费。'),
  'ch2_kids_other:2': radio('林岚', '两个孩子在我旁边，喝了热水，裹着毯子。格兰特说，码头见。'),

  /* ------------------------------- Ch3 radio ------------------------------ */
  // ch3_intro (arriving at the lure station before dawn; A Hai)
  'ch3_intro:0': radio('电台', '黎明前气象：风暴主体正在移出，强阵雨持续。距晨星号离港：约两小时。'),
  'ch3_intro:1': radio('哈蒙德', '诱饵站到了。阿海在那儿——他会告诉你们怎么把霸王龙引到猛龙群里去。'),
  'ch3_intro:2': radio('阿海', '我是阿海。船已经热机了，五点四十必走。现在的问题是：路被堵了。'),
  'ch3_intro:3': radio('阿海', '围栏电闸在诱饵站里头，先合闸送电，再启动诱饵广播。顺序别搞反。'),
  'ch3_intro:4': radio('马尔科姆', '霸王龙吃低频，迅猛龙吃高频。把广播开起来，它们会自己找上对方。相信我——这回听我的。'),
  'ch3_intro:5': radio('穆尔多', '电闸合上以后，围栏区会变成一口锅。别站在锅边上。'),

  // ch3_lure (lure broadcast starts; the brawl begins)
  'ch3_lure:0': radio('哈蒙德', '诱饵广播启动了！频率……在往低频走。它听见了。'),
  'ch3_lure:1': radio('马尔科姆', '第一声低频——霸王龙抬头了。第二声高频——猛龙群开始靠拢。曲线正在合拢。'),
  'ch3_lure:2': radio('穆尔多', '它们撞上了！别站在开阔地，贴着围栏阴影往码头走！'),
  'ch3_lure:3': radio('阿海', '码头闸门在东南边，穿过乱斗区就是！别恋战，枪声会把它们全引过来！'),
  'ch3_lure:4': radio('哈蒙德', '天哪……它们打起来了。霸王龙撞进了迅猛龙群！趁现在，快走！'),
  'ch3_lure:5': radio('马尔科姆', '别回头欣赏。混乱只替你争取几分钟，不是一整夜。'),

  // ch3_brawl (crossing the brawl toward the dock)
  'ch3_brawl:0': radio('哈蒙德', '别停！闸门就在前面，码头灯还亮着——那就是路！'),
  'ch3_brawl:1': radio('穆尔多', '霸王龙被猛龙缠住了，但没瞎。谁在乱斗区开枪，它就会记住谁。'),
  'ch3_brawl:2': radio('萨特勒', '把能走的人带上。伤员在码头急救点等你们，别让他们等太久。'),
  'ch3_brawl:3': radio('格兰特', '两个孩子已经到码头了。谁先冲出去，替我看他们一眼。'),
  'ch3_brawl:4': radio('马尔科姆', '我算过，这一段的存活率不高。所以——跑起来，别让我的数据变成坏消息。'),
  'ch3_brawl:5': radio('阿海', '我听见脚步声了！闸门这边，快点！'),

  // ch3_gate (opening the dock gate)
  'ch3_gate:0': radio('阿海', '闸门开了！跳板放下去——孩子先上，伤员先上！'),
  'ch3_gate:1': radio('哈蒙德', '晨星号五点四十开船，潮水不等人！所有人上船，一个都别落下！'),
  'ch3_gate:2': radio('电台', '晨星号离港倒计时：十分钟。请所有人员尽快登船。'),
  'ch3_gate:3': radio('哈蒙德', '格兰特，确认两个孩子上船；萨特勒，码头急救点交给你；其他人，搭把手！'),
  'ch3_gate:4': radio('阿海', '老陈的拐杖拿上！别让他自己跳！'),

  // ch3_boat (everyone aboard; departure into the dawn ending)
  'ch3_boat:0': radio('哈蒙德', '都上来了吗？……好，一个不少。解缆！'),
  'ch3_boat:1': radio('阿海', '缆绳松了！轮机正常，晨星号离港——'),
  'ch3_boat:2': radio('林岚', '信号还在。不管你们刚才做了什么、看见了什么，天亮以后都会有人知道。'),
  'ch3_boat:3': radio('电台', '晨星号已离港。努布拉岛无线电联络——就此中断。'),
  'ch3_boat:4': radio('马尔科姆', '风暴在我们身后，天在船头。按曲线，接下来该是黎明。'),
  'ch3_boat:5': radio('哈蒙德', '孩子们，坐稳了。……各位，天亮了。'),

  // sq_ch3_03_offer (radio-auto side quest: Lin Lan asks for the evidence upload)
  'ch3_sq03_offer:0': radio('林岚', '听得到吗？我是林岚。我手里有今晚的工单、去年八月的原始记录，但主控的上行链路被人锁了。'),
  'ch3_sq03_offer:1': radio('林岚', '维护场里有一块证据核心，广播塔有上行接口和天线。把核心接上去，再校准天线，就能把信号送出海。'),
  'ch3_sq03_offer:2': radio('林岚', '别把它留给“验收组”。他们能覆盖一次日志，就敢覆盖第二次。'),

  // sq_ch3_03_done (evidence upload complete)
  'ch3_sq03_done:0': radio('林岚', '信号出去了。上行链路稳定，数据包被对端接收——重复，被接收。'),
  'ch3_sq03_done:1': radio('林岚', '今晚的工单、去年八月的采样记录、还有广播塔那段录音，全都发出去了。董事会压不住了。'),
  'ch3_sq03_done:2': radio('林岚', '谢谢。……天快亮了，去码头吧。剩下的交给岸上的人。'),

  /* ---------------------- Extra sequences (character intros) ---------------------- */
  'ch1_char_grant:0': radio('格兰特', '我叫艾伦·格兰特，研究恐龙的。哈蒙德请我来“看看它们在野外的样子”，我本来只打算待两天。'),
  'ch1_char_grant:1': radio('格兰特', '今天下午，老周的观景吉普翻在东区，两个孩子跑进了雨里。'),
  'ch1_char_grant:2': radio('格兰特', '我不太会哄孩子。但我认得脚印——两串小脚印，总比一头霸王龙好找。'),

  'ch1_char_sattler:0': radio('萨特勒', '艾莉·萨特勒。古植物学，兼管这园子的医疗顾问——虽说他们只把我当个“懂植物的”。'),
  'ch1_char_sattler:1': radio('萨特勒', '我带的不是观光行李，是急救箱、绷带和两袋生理盐水。'),
  'ch1_char_sattler:2': radio('萨特勒', '先救人。等天亮了，再讨论是谁把门关上的。'),

  'ch1_char_malcolm:0': radio('马尔科姆', '伊恩·马尔科姆，混沌学家。他们请我来评估风险，然后把我的报告翻了过去。'),
  'ch1_char_malcolm:1': radio('马尔科姆', '我在报告第一页写着：这个系统迟早会失控。他们问我“概率多大”，我说“迟早”。'),
  'ch1_char_malcolm:2': radio('马尔科姆', '今晚它按曲线发生了。我带了记录仪——这回，我要把证据留到天亮。'),

  'ch1_char_muldoon:0': radio('穆尔多', '罗伯特·穆尔多，猎场看守。这片围栏从第一根桩到最后一盏警示灯，都是我盯着立起来的。'),
  'ch1_char_muldoon:1': radio('穆尔多', '去年老秦出事那天，我不在岛上。这笔账，我一直记着。'),
  'ch1_char_muldoon:2': radio('穆尔多', '今晚我只有一条规矩：该走的人先走，我最后关门。'),

  /* ====================================================================== *
   *  NPC lines (group 'npc', clean) — referenced by NPCS in ./npcs.ts       *
   * ====================================================================== */

  /* --------------------------------- 老周 --------------------------------- */
  'ch1_zhou_greet:0': npc('老周', '你总算来了。我是老周，这片林子的护林员。腿不争气，跑不动了，脑子还清楚。'),
  'ch1_zhou_greet:1': npc('老周', '先别急着往东区走。风暴比预报来得快，林子里现在不太平。'),
  'ch1_zhou_greet:2': npc('老周', '哈蒙德在码头安全屋等你回话。电台在屋里，自己用——我这条腿蹲不下去。'),
  'ch1_zhou_idle:0': npc('老周', '听见东边那声闷响没？不是雷。雷不会踩断树枝。'),
  'ch1_zhou_idle:1': npc('老周', '老秦以前总说，围栏是给人看的，不是给它们看的。我当时还骂他乌鸦嘴。'),
  'ch1_zhou_offer_01:0': npc('老周', '我这腿走不了远路。东区围栏西段、东段两个巡检点，你替我去看一眼。'),
  'ch1_zhou_offer_01:1': npc('老周', '西段看门锁和告警盒，东段看电闸和铅封。看仔细点，尤其铅封——有人最近动过手脚。'),
  'ch1_zhou_offer_01:2': npc('老周', '看完回来告诉我。我守着电台，也守着这间屋子。'),
  'ch1_zhou_active_01:0': npc('老周', '先看西段，再看东段，别漏。围栏这东西，坏就坏在没人看的那一段。'),
  'ch1_zhou_active_01:1': npc('老周', '要是看见铅封断了，别自己接回去，回来告诉我。'),
  'ch1_zhou_done_01:0': npc('老周', '铅封断了，旁路被人拨过……我就知道。'),
  'ch1_zhou_done_01:1': npc('老周', '去年老秦出事那天，也是这个位置，也是这张工单。上面写“意外”，我一个字都不信。'),
  'ch1_zhou_done_01:2': npc('老周', '你帮我把这段路走完了。我这把老骨头，欠你一次。'),
  'ch1_zhou_offer_03:0': npc('老周', '还有件事，只有你能帮我。东南旧观察哨——老秦以前最爱待的那个哨位——有个储物箱。'),
  'ch1_zhou_offer_03:1': npc('老周', '里面是他的旧对讲机和巡逻日志。我腿不行，走不到那儿。'),
  'ch1_zhou_offer_03:2': npc('老周', '箱子拿回来后，去无线电塔中继把对讲机里的录音调出来——那段信号可能还挂在塔上。'),
  'ch1_zhou_active_03:0': npc('老周', '箱子在东南旧观察哨，靠近迅猛龙的地盘。小心点，别为了个箱子把命搭进去。'),
  'ch1_zhou_active_03:1': npc('老周', '拿到箱子就去无线电塔中继。老秦那人，临走前一定会留话。'),
  'ch1_zhou_done_03:0': npc('老周', '……“旁路没关，别让老周过来。”这个犟驴，到最后一刻还在惦记我。'),
  'ch1_zhou_done_03:1': npc('老周', '去年八月十四号，他就是为了关那个旁路没回来的。报告上写“意外”，可你听——他早就知道那玩意儿会要命。'),
  'ch1_zhou_done_03:2': npc('老周', '箱子我收下了。等天亮了，我要拿这段录音去问韦伯一句：这叫哪门子意外？'),

  /* --------------------------------- 小满 --------------------------------- */
  'ch1_xiaoman_greet:0': npc('小满', '你是来帮忙的吗？我是小满，兽医组的实习生。……嘶，别碰我腿，刚止住血。'),
  'ch1_xiaoman_greet:1': npc('小满', '阿角在棚里，就是那头小三角龙。它吓坏了，谁靠近都顶。'),
  'ch1_xiaoman_greet:2': npc('小满', '我没事，真的。就是走不了路，站不起来。'),
  'ch1_xiaoman_idle:0': npc('小满', '阿角才八个月大，胆子比兔子还小。要不是围栏断电，它不会撞翻饲料槽的。'),
  'ch1_xiaoman_idle:1': npc('小满', '我的急救箱落在棚子外头了，蓝色铁皮的……里面还有止血绷带。'),
  'ch1_xiaoman_offer_02:0': npc('小满', '我腿上的伤得缝两针。药在护林站的药柜里，我够不着。'),
  'ch1_xiaoman_offer_02:1': npc('小满', '还有我自己的急救箱，蓝色铁皮的，应该落在饲喂站外头——里面有缝合包和止血绷带。'),
  'ch1_xiaoman_offer_02:2': npc('小满', '你先去护林站拿药，再回来帮我找箱子，行吗？我保证不乱动。'),
  'ch1_xiaoman_active_02:0': npc('小满', '药在护林站药柜里；我的急救箱在棚子外头，蓝铁皮的。'),
  'ch1_xiaoman_active_02:1': npc('小满', '缝合包在箱子里，别拿错了。……哎，血好像又渗出来了。'),
  'ch1_xiaoman_done_02:0': npc('小满', '你手真稳。比我给自己扎针的时候稳多了。'),
  'ch1_xiaoman_done_02:1': npc('小满', '好了好了，我不动了。这绷带打得……还行吧，至少比我自己缠的强。'),
  'ch1_xiaoman_done_02:2': npc('小满', '阿角那边你别担心，它看见我坐着不动，就不顶人了。'),
  'ch1_xiaoman_done_02:3': npc('小满', '等天亮了，我请你喝食堂的可乐。冰箱里应该还有最后一罐。'),

  /* --------------------------------- 林岚 --------------------------------- */
  'ch2_linlan_greet:0': npc('林岚', '我是林岚，系统工程师。你是来恢复主电源的，还是来问“为什么”的？'),
  'ch2_linlan_greet:1': npc('林岚', '大厅的应急灯撑不了多久。主控室在楼上，得先有电。'),
  'ch2_linlan_greet:2': npc('林岚', '如果你们能先把我从这台终端前换出来，我能救的东西会多很多。'),
  'ch2_linlan_idle:0': npc('林岚', '主系统没有完全死。它只是被人为切成了“无人值守”。'),
  'ch2_linlan_idle:1': npc('林岚', '17:12 那张工单不合规。审批流被跳过了，但日志不会说谎。'),
  'ch2_linlan_offer_01:0': npc('林岚', '控制台锁住了我。想让我离开这台机器，得先把配电间三路继电器校准。'),
  'ch2_linlan_offer_01:1': npc('林岚', 'A、B、C 三路，读数都写在配电柜边上。校准完回来告诉我，我就能把主控锁死成安全状态。'),
  'ch2_linlan_offer_01:2': npc('林岚', '这一步做完，我就能跟你们一起走，而不是留在这儿当人肉保险丝。'),
  'ch2_linlan_active_01:0': npc('林岚', '三路继电器，A、B、C。别碰错线，配电间还带着电。'),
  'ch2_linlan_active_01:1': npc('林岚', '我这边盯着读数。你那边调完一路，我这儿会亮一格。'),
  'ch2_linlan_done_01:0': npc('林岚', '锁定了。主控现在不会被人远程改写，也不会再自己跳闸。'),
  'ch2_linlan_done_01:1': npc('林岚', '我终于能离开这张椅子了……腿有点麻，别笑。'),
  'ch2_linlan_done_01:2': npc('林岚', '谢谢你。真的。我在这儿坐了三个小时，第一次觉得门外的人靠得住。'),
  'ch2_linlan_done_01:3': npc('林岚', '走的时候带我一个。我知道的东西，比这台终端多。'),
  'ch2_linlan_offer_02:0': npc('林岚', '实验室有两本没来得及归档的日志，一本在 A 柜，一本在 B 柜。'),
  'ch2_linlan_offer_02:1': npc('林岚', 'A 柜是迅猛龙行为记录，B 柜是去年八月十四日的原始采样记录——有人抽走过一页。'),
  'ch2_linlan_offer_02:2': npc('林岚', '找回来给我。我要让那页纸重新长回去。'),
  'ch2_linlan_active_02:0': npc('林岚', 'A 柜日志蓝皮，B 柜那张是灰皮。别拿成饲养记录。'),
  'ch2_linlan_active_02:1': npc('林岚', '找到就回来。时间线比对差一小时，整份证据都会被人挑出毛病。'),
  'ch2_linlan_done_02:0': npc('林岚', '对上了。17:12 的旁路，16:40 的失联，还有去年 8 月 14 日的同一段流程。'),
  'ch2_linlan_done_02:1': npc('林岚', '韦伯不是第一次这么干。他只是第一次没把尾巴收干净。'),
  'ch2_linlan_done_02:2': npc('林岚', '我把这一页补进去了。现在证据链里，终于不缺那一块。'),
  'ch2_linlan_offer_03:0': npc('林岚', '还有一批 V-08 血清样本在厨房冷库。停电以后冷库开始回温。'),
  'ch2_linlan_offer_03:1': npc('林岚', '样本旁边应该有备用冷却剂。没有它，血清四十分钟就会失效。'),
  'ch2_linlan_offer_03:2': npc('林岚', '把冷藏箱和冷却剂带回来。去年八月的检测结果，全靠它们说话。'),
  'ch2_linlan_active_03:0': npc('林岚', '冷库门锁坏了，里面还冷着，但撑不了太久。'),
  'ch2_linlan_active_03:1': npc('林岚', '冷却剂是蓝瓶的，在实验台下面。别拿成消毒水。'),
  'ch2_linlan_done_03:0': npc('林岚', '样本活性还在。好，太好了。'),
  'ch2_linlan_done_03:1': npc('林岚', '这一管血清能证明老秦当时中的是什么毒，也能证明园区为什么急着把报告改成“意外”。'),
  'ch2_linlan_done_03:2': npc('林岚', '我会把它和日志放在一起，能带出去多少是多少。'),
  'ch2_linlan_done_03:3': npc('林岚', '你去忙你的。剩下的，我来归档。'),

  /* --------------------------------- 阿海 --------------------------------- */
  'ch3_ahai_greet:0': npc('阿海', '阿海。看码头的。晨星号归我管，轮机、绞盘、缆绳都归我。'),
  'ch3_ahai_greet:1': npc('阿海', '船已经热机了。五点四十潮位一过，谁没上船我都不等。'),
  'ch3_ahai_greet:2': npc('阿海', '别站在闸门底下，风大，铁皮会掉。'),
  'ch3_ahai_idle:0': npc('阿海', '这船跑了七年，比园区里有些人的工龄都长。'),
  'ch3_ahai_idle:1': npc('阿海', '孩子们在码头等着呢。别让那两双小眼睛看见不该看的东西。'),
  'ch3_ahai_offer_01:0': npc('阿海', '油料只够单程。要是有备用燃料，我能多等十分钟；没有，到点就走。'),
  'ch3_ahai_offer_01:1': npc('阿海', '码头配电箱还缺一根保险丝。闸门和绞盘全靠它，不然船走得了，人上不来。'),
  'ch3_ahai_offer_01:2': npc('阿海', '替我把燃料桶和保险丝找齐。我就能把船上和码头都稳住。'),
  'ch3_ahai_active_01:0': npc('阿海', '燃料桶在维护场那头，保险丝在码头配电箱。两样凑齐再来找我。'),
  'ch3_ahai_active_01:1': npc('阿海', '动作快点。潮水不等人，我也不想丢下谁。'),
  'ch3_ahai_done_01:0': npc('阿海', '燃料有了，保险丝也接上了。行，这回能多等十分钟，还能把灯全打开。'),
  'ch3_ahai_done_01:1': npc('阿海', '我把救生衣又检查了一遍。孩子的两件放在最上面。'),
  'ch3_ahai_done_01:2': npc('阿海', '你要是不上船，我照样开。……所以，记得上船。'),
  'ch3_ahai_done_01:3': npc('阿海', '谢了。等天亮了，这船我请你喝一碗热汤。'),
  'ch3_ahai_offer_02:0': npc('阿海', '东侧跳板的缆绳缠成了一团，西侧通道堆着两只杂物箱。伤员抬不上去。'),
  'ch3_ahai_offer_02:1': npc('阿海', '帮我把两处清开。跳板一放平，孩子和伤员先走。'),
  'ch3_ahai_offer_02:2': npc('阿海', '清完回来吱一声，我去开绞盘。'),
  'ch3_ahai_active_02:0': npc('阿海', '东侧缆绳，西侧箱子。别碰绞盘，那玩意儿会咬手。'),
  'ch3_ahai_active_02:1': npc('阿海', '跳板卡在半空，再多人的力气也顶不过一个卡死的滑轮。'),
  'ch3_ahai_done_02:0': npc('阿海', '跳板平了。好，现在从船舱到码头是一条直路。'),
  'ch3_ahai_done_02:1': npc('阿海', '先上孩子，再上伤员。老陈那拐杖记得给他拿上。'),
  'ch3_ahai_done_02:2': npc('阿海', '你刚才那两下子，比园区维修队利索。'),

  /* ====================================================================== *
   *  Dynamic event broadcasts (group 'event', clean) — EVENTS in ./events.ts *
   * ====================================================================== */

  /* ------------------------------- Ch1 events ------------------------------ */
  'ch1_ev_storm_front:0': ev('电台', '气象台最新消息：热带风暴“海伦”提前转向，预计一小时内登陆努布拉岛，请所有人员立即就近避险。'),
  'ch1_ev_power_out:0': ev('系统广播', '东区照明回路故障，备用电源已接管。请勿靠近配电箱，维修人员正在赶来。'),
  'ch1_ev_fence_fault:0': ev('系统广播', '围栏区 B 段出现电压波动，脉冲电栅栏已暂时降功率运行。请远离围栏与巡检栈道。'),
  'ch1_ev_migration:0': ev('哈蒙德', '看东边——似鸡龙群在往高地跑。它们比仪器先知道风暴要来，别挡在它们前面。'),
  'ch1_ev_pack_hunt:0': ev('电台', '园区提醒：围栏区东段发现游荡的迅猛龙。请勿直线奔跑，尽量朝照明区域移动。'),
  'ch1_ev_distress:0': ev('老周', '这里是护林站……有人能听到吗？我腿伤了，饲喂站那边也不太平。谁在东区，回一声。'),
  'ch1_ev_supply_drop:0': ev('电台', '补给点播报：护林站东南侧的应急储物柜已解除锁定。附近有需要的人员请自行取用。'),
  'ch1_ev_radio_signal:0': ev('电台', '……这里是……（杂音）……别相信演示模式……（杂音）……重复，别相信演示模式……'),

  /* ------------------------------- Ch2 events ------------------------------ */
  'ch2_ev_power_out:0': ev('系统广播', '主配电回路再次跳闸。备用电源仅供应急照明，请勿使用电梯，也不要靠近配电间。'),
  'ch2_ev_fence_fault:0': ev('系统广播', '外围围栏 C 段接地异常。围栏区已自动降功率，请远离东侧出口与庭院玻璃幕墙。'),
  'ch2_ev_migration:0': ev('哈蒙德', '庭院里的似鸡龙在撞玻璃——它们被什么惊到了。别站在落地窗前面，往走廊里退。'),
  'ch2_ev_pack_hunt:0': ev('电台', '园区提醒：游客中心走廊发现迅猛龙活动。请关灯、降低噪音，不要堵在过道中间。'),
  'ch2_ev_distress:0': ev('林岚', '我是林岚……控制室的门被卡住了，谁在大厅？先别上来，走廊里有东西在走动。'),
  'ch2_ev_supply_drop:0': ev('电台', '应急空投已投放至游客中心庭院东侧。箱体带荧光标记，取用后请关好箱盖。'),
  'ch2_ev_radio_signal:0': ev('电台', '……（杂音）……八月十四日……不是意外……（杂音）……重复，八月十四日不是意外……'),
  'ch2_ev_camp_attack:0': ev('系统广播', '安全屋外围触发运动警报。请确认路障与照明状态，不要贸然开门。'),

  /* ------------------------------- Ch3 events ------------------------------ */
  'ch3_ev_storm_front:0': ev('电台', '气象台更新：风暴主体正在移出，但黎明前仍有强阵雨，局地能见度不足五十米。'),
  'ch3_ev_power_out:0': ev('系统广播', '诱饵站备用回路电压不稳。合闸前请确认三路电闸状态，切勿同时合上全部电闸。'),
  'ch3_ev_fence_fault:0': ev('系统广播', '围栏区主干线出现感应电流。请勿靠近电栅栏与积水区域，避免同时启动全部电闸。'),
  'ch3_ev_migration:0': ev('哈蒙德', '岸线那边有东西在动——是腕龙群，还有几头三角龙。它们也在往高处撤，别惊着它们。'),
  'ch3_ev_pack_hunt:0': ev('电台', '园区提醒：围栏区发现猛龙群收拢。请避免走主干道，贴近围栏阴影向码头移动。'),
  'ch3_ev_distress:0': ev('阿海', '码头这边还有伤员没上来！绞盘卡住了——谁在闸门附近，先别管我，先把跳板放下去！'),
  'ch3_ev_supply_drop:0': ev('电台', '码头补给点已开启：弹药、医疗包与备用电池。先到先得，取完请把箱盖扣好。'),
  'ch3_ev_camp_attack:0': ev('系统广播', '诱饵站外围围栏被撞击。请检查路障与电闸状态，必要时立即启动诱饵广播。'),
};

/**
 * Ordered radio sequences. The first 17 are the required ids from
 * RADIO_SEQUENCE_IDS; the rest are optional extras wired for chapter flow:
 *  - char_intro_<character>: play after `ch1_intro` for the selected character.
 *  - ch2_kids_other: play only when character !== 'grant' (Grant rescues the kids).
 */
export const RADIO: RadioSequences = {
  /* ---- required (RADIO_SEQUENCE_IDS) ---- */
  ch1_intro: ['ch1_intro:0', 'ch1_intro:1', 'ch1_intro:2', 'ch1_intro:3', 'ch1_intro:4'],
  ch1_ranger: ['ch1_ranger:0', 'ch1_ranger:1', 'ch1_ranger:2', 'ch1_ranger:3', 'ch1_ranger:4', 'ch1_ranger:5'],
  ch1_storm: ['ch1_storm:0', 'ch1_storm:1', 'ch1_storm:2', 'ch1_storm:3', 'ch1_storm:4', 'ch1_storm:5'],
  ch1_trex: ['ch1_trex:0', 'ch1_trex:1', 'ch1_trex:2', 'ch1_trex:3', 'ch1_trex:4', 'ch1_trex:5'],
  ch1_breaker: ['ch1_breaker:0', 'ch1_breaker:1', 'ch1_breaker:2', 'ch1_breaker:3', 'ch1_breaker:4', 'ch1_breaker:5'],
  ch1_outro: ['ch1_outro:0', 'ch1_outro:1', 'ch1_outro:2', 'ch1_outro:3', 'ch1_outro:4'],
  ch2_intro: ['ch2_intro:0', 'ch2_intro:1', 'ch2_intro:2', 'ch2_intro:3', 'ch2_intro:4', 'ch2_intro:5'],
  ch2_power: ['ch2_power:0', 'ch2_power:1', 'ch2_power:2', 'ch2_power:3', 'ch2_power:4', 'ch2_power:5'],
  ch2_terminal: ['ch2_terminal:0', 'ch2_terminal:1', 'ch2_terminal:2', 'ch2_terminal:3', 'ch2_terminal:4', 'ch2_terminal:5'],
  ch2_outro: ['ch2_outro:0', 'ch2_outro:1', 'ch2_outro:2', 'ch2_outro:3', 'ch2_outro:4'],
  ch3_intro: ['ch3_intro:0', 'ch3_intro:1', 'ch3_intro:2', 'ch3_intro:3', 'ch3_intro:4', 'ch3_intro:5'],
  ch3_lure: ['ch3_lure:0', 'ch3_lure:1', 'ch3_lure:2', 'ch3_lure:3', 'ch3_lure:4', 'ch3_lure:5'],
  ch3_brawl: ['ch3_brawl:0', 'ch3_brawl:1', 'ch3_brawl:2', 'ch3_brawl:3', 'ch3_brawl:4', 'ch3_brawl:5'],
  ch3_gate: ['ch3_gate:0', 'ch3_gate:1', 'ch3_gate:2', 'ch3_gate:3', 'ch3_gate:4'],
  ch3_boat: ['ch3_boat:0', 'ch3_boat:1', 'ch3_boat:2', 'ch3_boat:3', 'ch3_boat:4', 'ch3_boat:5'],
  sq_ch3_03_offer: ['ch3_sq03_offer:0', 'ch3_sq03_offer:1', 'ch3_sq03_offer:2'],
  sq_ch3_03_done: ['ch3_sq03_done:0', 'ch3_sq03_done:1', 'ch3_sq03_done:2'],

  /* ---- extras ---- */
  char_intro_grant: ['ch1_char_grant:0', 'ch1_char_grant:1', 'ch1_char_grant:2'],
  char_intro_sattler: ['ch1_char_sattler:0', 'ch1_char_sattler:1', 'ch1_char_sattler:2'],
  char_intro_malcolm: ['ch1_char_malcolm:0', 'ch1_char_malcolm:1', 'ch1_char_malcolm:2'],
  char_intro_muldoon: ['ch1_char_muldoon:0', 'ch1_char_muldoon:1', 'ch1_char_muldoon:2'],
  ch2_kids_other: ['ch2_kids_other:0', 'ch2_kids_other:1', 'ch2_kids_other:2'],
};
