/**
 * v2.0 character dossier copy: long-form bio + original quote.
 * Names, roles, taglines, skills and loadouts live in src/v2/game/data.ts.
 * Owned by narrative; re-exported by ./index.ts.
 */
import type { CharacterId } from '../game/types';
import type { CharacterCopy } from './types';

export const CHARACTER_COPY: Record<CharacterId, CharacterCopy> = {
  grant: {
    id: 'grant',
    bio: '四十多岁的古生物学家，在蒙大拿的岩层里读了一辈子脚印。哈蒙德请他来评估恐龙的“野外行为”，他原本只打算在岛上待两天；直到老周的观景吉普翻进东区排水沟，两个孩子跑进了雨里。他不太会哄孩子，但他认得脚印，也记得自己答应过哈蒙德什么。',
    quote: '“我在岩层里读了几十年死去的脚印。今晚，我只想跟着两串活着的，走到天亮。”',
  },
  sattler: {
    id: 'sattler',
    bio: '三十多岁的古植物学家，也是园区的医疗顾问。别人上岛先看恐龙，她先看急救箱里的绷带够不够用。小满的伤口、老陈的夹板、码头上最后一个伤员——她记得每个人的名字和过敏史。她嘴上说“先救人，别的一概不管”，心里却比谁都清楚，这座公园在拿什么换什么。',
    quote: '“先救人。等天亮了，再讨论是谁把门关上的。”',
  },
  malcolm: {
    id: 'malcolm',
    bio: '四十多岁的混沌学家，被请来做开园前的风险评估。他的报告第一页写着“这个系统迟早会失控”，董事会把它翻了过去。去年八月老秦出事后，他偷偷回来查过那辆吉普；今晚，他的记录仪里存着断电前的电压曲线，也存着他不想再被无视的理由。',
    quote: '“他们请我来算风险。我算出来的东西，他们不爱听——现在，它自己找上门了。”',
  },
  muldoon: {
    id: 'muldoon',
    bio: '五十岁上下的猎场看守，围栏的每一根桩、每一段电栅栏都是他带着人立的。他熟悉这片猎场，也清楚猎手随时会变成猎物。去年老秦出事那天，他恰好不在岛上；今晚，他不打算再让任何人留在他关不上的门后面。',
    quote: '“我建过这些围栏，也守过这个猎场。今晚，我只想让该走的人先走。”',
  },
};
