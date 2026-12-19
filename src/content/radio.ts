/**
 * Radio chatter / subtitle script.
 *
 * Every existing key is preserved. Ten new keys were frozen with the lead and
 * are emitted by the engine:
 *   ch1_brachiosaurus, ch1_dilophosaurus, ch1_triceratops (Sattler only),
 *   ch1_tracks (Grant only), ch2_medical (Sattler only, after her ch2 node),
 *   ch2_security (any character, neutral), ch2_pantry_empty (non-Grant),
 *   ch2_grant_kids_safe (Grant only), ch3_trap (Muldoon only),
 *   ch3_node_missed (at the dock when any node is still unfinished).
 *
 * Conventions:
 *  - "four lines in parallel": unselected characters are alive and speak on the
 *    radio net from their own part of the island; they never appear in person.
 *  - Hammond always speaks from the dock safehouse on the radio.
 *  - ch2_kids is Grant's rescue beat; ch2_kids_other explains the kids' safety
 *    on non-Grant runs. Neither suggests anyone was hurt or killed.
 *  - 1–3 lines per key; each line ≤ 45 汉字 for two-line HUD subtitles.
 * Owned by the narrative teammate; re-exported by ./index.ts.
 */
import type { RadioLine } from '../game/types';

export const RADIO: Record<string, RadioLine[]> = {
  /* ------------------------------ Opening ------------------------------ */
  prologue: [
    { speaker: '哈蒙德', text: '喂？有人听得到吗？这里是码头安全屋——风暴把电和灯都掐断了。' },
    { speaker: '哈蒙德', text: '东区围栏没电了，霸王龙撞开了围栏；游客中心那边，迅猛龙也出了笼。' },
    { speaker: '哈蒙德', text: '听我说：黎明前还有最后一班船。请务必赶到码头——蒂姆和莱克斯还在游客中心。' },
  ],

  /* ----------------------------- Chapter 1 ----------------------------- */
  ch1_intro: [
    { speaker: '电台', text: '气象台消息：热带风暴“海伦”已登陆努布拉岛，阵风十一级，夜间客轮全部停航。' },
    { speaker: '哈蒙德', text: '谢天谢地，你们还在。维护站在围栏区另一头，先去那里恢复应急电力。' },
    { speaker: '哈蒙德', text: '雨林里不太平：似鸡龙在跑，双脊龙在暗处。别惊动它们，更别靠近围栏。' },
  ],
  ch1_stampede: [
    { speaker: '格兰特', text: '似鸡龙群受惊了！别站在路中间——找掩体，它们不会停下来的！' },
    { speaker: '哈蒙德', text: '别被它们的长腿骗了，那东西撞上来跟小卡车一样！' },
  ],
  ch1_brachiosaurus: [
    { speaker: '哈蒙德', text: '看见前面那几道长影子了吗？腕龙。它们喜欢雨，也喜欢慢慢地走。' },
    { speaker: '萨特勒', text: '别靠太近。它们脾气很好，就是不太清楚自己的腿有多重。' },
  ],
  ch1_dilophosaurus: [
    { speaker: '穆尔多', text: '前面的林子里有双脊龙。它们喷的毒液会让人手脚发沉，别正面迎上去。' },
    { speaker: '萨特勒', text: '绕开它们，或者速战速决。真被喷到了，别硬撑。' },
  ],
  ch1_triceratops: [
    { speaker: '哈蒙德', text: '侧路那头有头三角龙，病了两天。萨特勒博士，它好像只认你的声音。' },
    { speaker: '萨特勒', text: '别惊它。它需要的是安静，还有一点耐心。' },
  ],
  ch1_tracks: [
    { speaker: '格兰特', text: '围栏边有脚印——两串，一深一浅，旁边还有一只丢下的背包。他们往游客中心去了。' },
    { speaker: '哈蒙德', text: '天哪……跟着他们，格兰特博士。拜托了。' },
  ],
  ch1_trex: [
    { speaker: '穆尔多', text: '围栏断了。别跟它硬碰硬——那东西不是我们惹得起的。' },
    { speaker: '哈蒙德', text: '它朝维护站去了！别站在空地上，快躲进棚子里！' },
  ],
  ch1_shed: [
    { speaker: '哈蒙德', text: '维护站里有应急电闸。把电送回去，电栅栏会把那家伙逼退。' },
    { speaker: '穆尔多', text: '合闸时站稳。那排电栅栏，可比你想象的有脾气。' },
  ],
  ch1_power: [
    { speaker: '哈蒙德', text: '电力恢复了！围栏区重新通电——它退回去了。干得漂亮！' },
    { speaker: '穆尔多', text: '趁它还没想明白，赶紧走。围栏不会一直站在我们这边。' },
  ],
  ch1_outro: [
    { speaker: '哈蒙德', text: '通往游客中心的门开了。做得好——我在码头等你们。' },
    { speaker: '哈蒙德', text: '还有件事……蒂姆和莱克斯还在游客中心。看到他们，带他们一起走。' },
  ],

  /* ----------------------------- Chapter 2 ----------------------------- */
  ch2_intro: [
    { speaker: '哈蒙德', text: '游客中心一片漆黑。控制室在主系统恢复前打不开，门禁也指望不上。' },
    { speaker: '哈蒙德', text: '门禁要主电源，主电源要控制室——你们得从厨房那边绕进去。' },
  ],
  ch2_kitchen: [
    { speaker: '格兰特', text: '厨房里有动静……脚步很轻，不止一只。' },
    { speaker: '穆尔多', text: '迅猛龙喜欢绕后。躲到柜台或帘子后面，别站在过道中间。' },
  ],
  ch2_kids: [
    { speaker: '哈蒙德', text: '蒂姆？莱克斯？天哪，他们躲在储藏室里！' },
    { speaker: '格兰特', text: '找到了，两个都在，就是吓得不轻。我这就带他们出去。' },
  ],
  ch2_kids_other: [
    { speaker: '哈蒙德', text: '格兰特传来消息：他在厨房找到了两个孩子，正带他们去安全屋。' },
    { speaker: '哈蒙德', text: '谢天谢地……现在，专心走你自己的路。' },
  ],
  ch2_pantry_empty: [
    { speaker: '哈蒙德', text: '储藏室空了？别担心，格兰特刚把孩子接走，往安全屋去了。' },
    { speaker: '哈蒙德', text: '别在那儿耽搁——厨房里还有别的东西在动。' },
  ],
  ch2_grant_kids_safe: [
    { speaker: '哈蒙德', text: '两个孩子都平安！格兰特，带他们去安全屋，剩下的交给我们。' },
    { speaker: '格兰特', text: '听见了？跟紧我。上了船……我请你们吃冰淇淋。' },
  ],
  ch2_medical: [
    { speaker: '哈蒙德', text: '医疗室那边怎么样？老陈他——' },
    { speaker: '萨特勒', text: '腿固定住了，毒也退了。他还能走，别催。' },
  ],
  ch2_security: [
    { speaker: '系统广播', text: '安保室记录：管理员账号 N·奈德里，二十一时零五分刷卡进入，未签出。' },
    { speaker: '系统广播', text: '门禁卡仍留在读取器上。失物招领处今日暂停服务。' },
  ],
  ch2_control: [
    { speaker: '哈蒙德', text: '控制室就在前面。三路电闸要按顺序合上——先看清楚顺序，别凭感觉来。' },
    { speaker: '哈蒙德', text: '合完电闸，再启动主终端。门禁和码头供电都指望它了。' },
  ],
  ch2_alarm: [
    { speaker: '系统广播', text: '警告：主系统重启完成。安保警报已触发。请全体人员保持镇定。' },
    { speaker: '马尔科姆', text: '它们听见了——对迅猛龙来说，这警报跟开饭铃差不多。快走！' },
  ],
  ch2_outro: [
    { speaker: '哈蒙德', text: '门禁和码头供电恢复了！快出来——晨星号还有最后一班，五点四十开船！' },
    { speaker: '哈蒙德', text: '我在码头等你们。一个都别落下。' },
  ],

  /* ----------------------------- Chapter 3 ----------------------------- */
  ch3_intro: [
    { speaker: '哈蒙德', text: '围栏区全乱了。霸王龙堵在主路上，迅猛龙群正从两侧合拢。' },
    { speaker: '哈蒙德', text: '去诱饵站。只有让它们互相缠住，你们才过得去。' },
  ],
  ch3_perimeter: [
    { speaker: '马尔科姆', text: '看见那些围栏了吗？霸王龙在等，迅猛龙也在等。' },
    { speaker: '马尔科姆', text: '只要把诱饵开起来，它们就会自己打起来。相信我——这回听我的。' },
  ],
  ch3_trap: [
    { speaker: '穆尔多', text: '最后一道陷阱布好了。听见铁齿合拢的声音，别回头，继续往码头跑。' },
    { speaker: '哈蒙德', text: '你自己也给我跑起来！船上给你留着位置！' },
  ],
  ch3_lure: [
    { speaker: '马尔科姆', text: '电闸和诱饵是一套的。先把电送过去，再把诱饵开起来，霸王龙会朝声音走。' },
    { speaker: '马尔科姆', text: '别站太近。等第一声吼响起来，你就知道我的曲线没画错。' },
  ],
  ch3_brawl: [
    { speaker: '哈蒙德', text: '天哪……它们打起来了！霸王龙撞进了迅猛龙群！' },
    { speaker: '马尔科姆', text: '别愣着！趁它们还没想起你，往码头跑！' },
  ],
  ch3_dock: [
    { speaker: '哈蒙德', text: '码头就在前面！跳板已经放下，快上船！' },
    { speaker: '哈蒙德', text: '孩子先上，伤员先上，其他人搭把手！' },
    { speaker: '哈蒙德', text: '潮水不等人——晨星号说走就走，别磨蹭！' },
  ],
  ch3_node_missed: [
    { speaker: '哈蒙德', text: '别回头了。今晚总有些事没能做完——先上船，剩下的交给天亮。' },
    { speaker: '电台', text: '晨星号即将收起跳板。请所有人员尽快登船，不要遗留随身物品。' },
  ],
  ch3_escape: [
    { speaker: '哈蒙德', text: '所有人都在船上了——一个不少！' },
    { speaker: '哈蒙德', text: '解缆！离开这座岛，现在！' },
    { speaker: '电台', text: '晨星号已离港。努布拉岛无线电联络……就此中断。' },
  ],

  /* --------------------------- Character intros --------------------------- */
  char_intro_grant: [
    { speaker: '格兰特', text: '孩子们还在游客中心。我答应过哈蒙德，会把这件事做完。' },
    { speaker: '格兰特', text: '我不太会哄孩子。不过找脚印，我还在行。' },
  ],
  char_intro_sattler: [
    { speaker: '萨特勒', text: '先救人。剩下的事，等天亮再说。' },
    { speaker: '萨特勒', text: '药箱、绷带，还有侧路那头生病的三角龙——今晚，一个都别落下。' },
  ],
  char_intro_malcolm: [
    { speaker: '马尔科姆', text: '我算过。围栏会失效，混乱会来敲门。现在，它只是按曲线发生而已。' },
    { speaker: '马尔科姆', text: '既然没人肯听我的，那就让今晚替我作证——顺便，把证据留好。' },
  ],
  char_intro_muldoon: [
    { speaker: '穆尔多', text: '围栏是我负责的。既然如此，也该由我来收尾。' },
    { speaker: '穆尔多', text: '先取回装备。没有趁手的家伙，猎场看守跟游客没两样。' },
  ],
};
