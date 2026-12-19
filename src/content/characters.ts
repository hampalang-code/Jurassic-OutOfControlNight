/**
 * Character dossier copy: names, roles, taglines, kits and personal quests.
 * Mechanics mirror docs/DESIGN.md §3 and src/game/characters.ts.
 * Owned by the narrative teammate; re-exported by ./index.ts.
 */
import type { CharacterCopy, CharacterId } from '../game/types';

export const CHARACTER_COPY: Record<CharacterId, CharacterCopy> = {
  grant: {
    name: '艾伦·格兰特',
    enName: 'ALAN GRANT',
    role: '古生物学家',
    tagline: '比起恐龙，他更不擅长应付孩子。',
    difficultyLabel: '探索 · ★★☆',
    attackName: '地质锤',
    attackDesc: '近战地质锤，短距重击，能打出强硬直。',
    skillName: '猎食者直觉',
    skillDesc: '8 秒内显形足迹、隐藏线索、恐龙弱点与专属支线方向。',
    passiveName: '田野学者',
    passiveDesc: '靠近档案与线索时自动出现提示，不用逐寸翻找。',
    personalGoal: '循着踪迹找到蒂姆与莱克斯，把他们从游客中心带出来，再亲手确认他们登船。',
    quote: '“脚印不会撒谎。人会，董事会也会——但脚印不会。”',
  },
  sattler: {
    name: '艾莉·萨特勒',
    enName: 'ELLIE SATTLER',
    role: '古植物学家',
    tagline: '所有人都盯着恐龙的牙齿，她先看见伤口。',
    difficultyLabel: '生存 · ★☆☆',
    attackName: '防身电击棒',
    attackDesc: '近战短距电击，造成中等硬直，够扑上来的家伙清醒一下。',
    skillName: '急救处置',
    skillDesc: '立即回复 40 点生命，并清除身上的中毒效果。',
    passiveName: '生命线',
    passiveDesc: '医疗包效果 +50%，毒伤减半；还能安抚草食恐龙。',
    personalGoal: '安抚生病的三角龙取得血清，救治安保与伤员，把能救的人都送上船。',
    quote: '“先救人。剩下的事，等天亮再说。”',
  },
  malcolm: {
    name: '伊恩·马尔科姆',
    enName: 'IAN MALCOLM',
    role: '混沌学家',
    tagline: '他早就说过会出事。没人想听。',
    difficultyLabel: '控场 · ★★★',
    attackName: '信号枪',
    attackDesc: '短程信号弹，伤害不高，但足够把恐龙的注意力引过来。',
    skillName: '混沌诱饵',
    skillDesc: '投出诱饵，吸引范围内恐龙 5 秒；多只恐龙靠近时会互相攻击。',
    passiveName: '混沌直觉',
    passiveDesc: '攻击前摇的预警更清晰；诱饵存在期间，移动速度 +15%。',
    personalGoal: '取回被扣下的记录仪与笔记，在控制室记下失序曲线，再校准诱饵、验证预言。',
    quote: '“我早就把答案写在黑板上了。现在，它正一条一条地发生。”',
  },
  muldoon: {
    name: '罗伯特·穆尔多',
    enName: 'ROBERT MULDOON',
    role: '猎场看守',
    tagline: '这座岛上，只有他知道该怎么猎恐龙——以及为什么不该养它们。',
    difficultyLabel: '战斗 · ★★☆',
    attackName: '麻醉镖',
    attackDesc: '中距离麻醉射击，造成中等伤害，可打断恐龙的动作。',
    skillName: '猎场陷阱',
    skillDesc: '布置陷阱，禁锢踩中的恐龙 3 秒，并使其受到的伤害加重。',
    passiveName: '老猎手',
    passiveDesc: '对陷阱或硬直中的恐龙伤害 +35%，麻醉镖射程更远。',
    personalGoal: '取回装备与日志，用陷阱制服一只迅猛龙，再在围栏区布下最后一处陷阱替所有人断后。',
    quote: '“别把它们当展品。它们会记仇，会包抄，会等你犯错。”',
  },
};
