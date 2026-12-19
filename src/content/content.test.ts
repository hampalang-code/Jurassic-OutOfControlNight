/**
 * Content-level contract tests for src/content/** (narrative deliverable).
 *
 * Complements tests/unit/content.test.ts (the verifier's black-box checks) with
 * deeper editorial rules:
 *  - counts / IDs / no empty text / no placeholders / no external links;
 *  - archives: 90–170 字, source placement, story threads & timeline clues;
 *  - personal nodes: frozen interaction points, actionable hints without coordinates;
 *  - endings: dawn closes the character's 3-node thread; survivor never pins down
 *    which step was missed, never asserts death/gore, and keeps everyone safe;
 *  - RADIO: full key inventory (24 original + 10 new), subtitle budget (≤45 汉字/行),
 *    character-specific keys, four-lines-in-parallel speakers and beat coverage;
 *  - originality: no verbatim film lines (CN/EN), no off-limits harm to kids/Nedry.
 */
import { describe, expect, it } from 'vitest';
import {
  ARCHIVES,
  CHAPTER_COPY,
  CHARACTER_COPY,
  CREDITS,
  ENDINGS,
  FAN_DISCLAIMER,
  PERSONAL_NODES,
  PROLOGUE_COPY,
  RADIO,
  TITLE_COPY,
} from './index';
import {
  CHAPTER_IDS,
  CHARACTER_IDS,
  ENDING_TIERS,
  type CharacterId,
  type EndingDef,
  type EndingTier,
} from '../game/types';

/* --------------------------------- helpers -------------------------------- */

const han = (s: string): number => (s.match(/\p{Script=Han}/gu) ?? []).length;
const nonSpace = (s: string): number => s.replace(/\s+/g, '').length;
const nonEmpty = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0;

const ORIGINAL_RADIO_KEYS = [
  'prologue',
  'ch1_intro',
  'ch1_stampede',
  'ch1_trex',
  'ch1_shed',
  'ch1_power',
  'ch1_outro',
  'ch2_intro',
  'ch2_kitchen',
  'ch2_kids',
  'ch2_kids_other',
  'ch2_control',
  'ch2_alarm',
  'ch2_outro',
  'ch3_intro',
  'ch3_perimeter',
  'ch3_lure',
  'ch3_brawl',
  'ch3_dock',
  'ch3_escape',
  'char_intro_grant',
  'char_intro_sattler',
  'char_intro_malcolm',
  'char_intro_muldoon',
] as const;

/** New keys frozen with the lead; the engine emits each of them. */
const NEW_RADIO_KEYS = [
  'ch1_brachiosaurus',
  'ch1_dilophosaurus',
  'ch1_triceratops',
  'ch1_tracks',
  'ch2_medical',
  'ch2_security',
  'ch2_pantry_empty',
  'ch2_grant_kids_safe',
  'ch3_trap',
  'ch3_node_missed',
] as const;

const ALL_RADIO_KEYS = [...ORIGINAL_RADIO_KEYS, ...NEW_RADIO_KEYS] as const;

const SPEAKERS = ['哈蒙德', '格兰特', '萨特勒', '马尔科姆', '穆尔多', '系统广播', '电台'] as const;

/** Short in-world names used by radio speakers / endings (full names are 艾伦·格兰特 etc.). */
const SHORT_NAMES: Record<CharacterId, string> = {
  grant: '格兰特',
  sattler: '萨特勒',
  malcolm: '马尔科姆',
  muldoon: '穆尔多',
};

/** Iconic film lines / catchphrases we must never quote verbatim (CN + EN). */
const FILM_QUOTES: RegExp[] = [
  /生命总会找到出路/,
  /生命会找到出路/,
  /生命总能找到出路/,
  /欢迎来到侏罗纪公园/,
  /欢迎光临侏罗纪公园/,
  /不惜工本/,
  /不计成本/,
  /上帝创造恐龙/,
  /你的科学家们/,
  /他们只顾着能不能/,
  /没想过该不该/,
  /它们确实成群移动/,
  /聪明的姑娘/,
  /握紧你的屁股/,
  /这是一坨大粪/,
  /必须更快/,
  /life finds a way/i,
  /clever girl/i,
  /hold onto your butts/i,
  /spared no expense/i,
  /welcome to jurassic park/i,
  /must go faster/i,
  /they do move in herds/i,
  /your scientists were so preoccupied/i,
  /god creates dinosaurs/i,
];

const DEATH_CLAIMS = /死了|死亡|牺牲|尸体|遇难|丧生|身亡|杀戮|屠杀|杀害/;
const GORE = /血腥|鲜血|血肉|断肢|残肢|内脏|脑浆|血泊|流血|出血|开膛|剖腹/;
const PLACEHOLDER = /待补|占位|placeholder|TODO|TBD|lorem ipsum|xxx/i;
const EXTERNAL_LINK = /https?:\/\/|www\./i;

/** Nothing may state or imply that Nedry died or that the children were hurt. */
const OFF_LIMITS_HARM: RegExp[] = [
  /奈德里[^。；\n]{0,16}(死了|身亡|遇难|丧生|尸体|受重伤)/,
  /(死了|身亡|遇难|丧生|尸体)[^。；\n]{0,10}奈德里/,
  /(蒂姆|莱克斯|孩子|孩子们)[^。；\n]{0,12}(死亡|死了|身亡|遇难|丧生|重伤|受伤|流血|尸体)/,
  /(死亡|死了|身亡|遇难|丧生|重伤|受伤|流血|尸体)[^。；\n]{0,10}(蒂姆|莱克斯|孩子|孩子们)/,
];

function collectStrings(value: unknown, out: string[] = []): string[] {
  if (typeof value === 'string') {
    out.push(value);
  } else if (Array.isArray(value)) {
    for (const item of value) collectStrings(item, out);
  } else if (value && typeof value === 'object') {
    for (const item of Object.values(value)) collectStrings(item, out);
  }
  return out;
}

const ALL_EXPORTS = {
  TITLE_COPY,
  FAN_DISCLAIMER,
  CREDITS,
  PROLOGUE_COPY,
  CHARACTER_COPY,
  CHAPTER_COPY,
  ARCHIVES,
  PERSONAL_NODES,
  ENDINGS,
  RADIO,
};
const ALL_TEXT = collectStrings(ALL_EXPORTS);
const ALL_JOINED = ALL_TEXT.join('\n');

function endingOf(character: CharacterId, tier: EndingTier): EndingDef {
  const found = ENDINGS.find((e) => e.character === character && e.tier === tier);
  if (!found) throw new Error(`missing ending ${character}/${tier}`);
  return found;
}

function endingText(ending: EndingDef): string {
  return [ending.title, ending.subtitle, ending.quote ?? '', ...ending.body].join('\n');
}

function radioText(key: string): string {
  return (RADIO[key] ?? []).map((line) => `${line.speaker}：${line.text}`).join('\n');
}

function nodeText(character: CharacterId, chapterIndex: number): string {
  const node = PERSONAL_NODES[character][chapterIndex];
  if (!node) throw new Error(`missing node ${character}[${chapterIndex}]`);
  return `${node.title}\n${node.hint}\n${node.completeText}`;
}

/* ----------------------------- title & framing ---------------------------- */

describe('标题、声明、制作信息与序章', () => {
  it('标题中英文与设计稿一致，tagline 简洁有电影感', () => {
    expect(TITLE_COPY.title).toBe('侏罗纪公园：失控之夜');
    expect(TITLE_COPY.enTitle).toBe('JURASSIC PARK: NIGHTFALL');
    expect(nonEmpty(TITLE_COPY.tagline)).toBe(true);
    expect(han(TITLE_COPY.tagline)).toBeGreaterThanOrEqual(12);
    expect(han(TITLE_COPY.tagline)).toBeLessThanOrEqual(32);
    expect(TITLE_COPY.tagline).toMatch(/风暴|天亮|黎明/);
    expect(TITLE_COPY.tagline).toMatch(/岛|离开/);
  });

  it('同人声明包含非商业、同人、无关与原创声明', () => {
    expect(FAN_DISCLAIMER).toContain('非商业');
    expect(FAN_DISCLAIMER).toContain('同人');
    expect(FAN_DISCLAIMER).toContain('无关');
    expect(FAN_DISCLAIMER).toContain('原创');
  });

  it('制作名单覆盖概念、程序、美术、音频、文本与验收，且无空项', () => {
    expect(CREDITS.length).toBeGreaterThanOrEqual(5);
    const roles = CREDITS.map((c) => c.role).join('|');
    for (const expected of ['概念与设计', '程序与关卡', '原创美术', '原创音频', '原创文本', '测试与验收']) {
      expect(roles, `CREDITS should credit ${expected}`).toContain(expected);
    }
    for (const credit of CREDITS) {
      expect(nonEmpty(credit.role)).toBe(true);
      expect(nonEmpty(credit.text)).toBe(true);
    }
  });

  it('序章交代 1993 风暴夜、内部破坏、四人并行与哈蒙德在码头安全屋的呼叫', () => {
    expect(PROLOGUE_COPY.title).toBe('风暴夜');
    expect(PROLOGUE_COPY.enTitle).toBe('THE STORM');
    expect(PROLOGUE_COPY.body.length).toBeGreaterThanOrEqual(3);
    expect(PROLOGUE_COPY.body.length).toBeLessThanOrEqual(5);
    for (const paragraph of PROLOGUE_COPY.body) {
      expect(nonEmpty(paragraph)).toBe(true);
      expect(han(paragraph)).toBeGreaterThanOrEqual(15);
    }
    const text = PROLOGUE_COPY.body.join('\n');
    expect(text).toContain('1993 年 6 月 11 日');
    expect(text).toContain('努布拉岛');
    expect(text).toContain('风暴');
    expect(text).toContain('维护模式');
    expect(text).toContain('四个方向');
    expect(text).toContain('码头安全屋');
    expect(text).toContain('哈蒙德');
    expect(text).toContain('黎明');
  });
});

/* -------------------------------- characters ------------------------------- */

describe('角色文案（4 人）', () => {
  const expectedSkillNames: Record<CharacterId, string> = {
    grant: '猎食者直觉',
    sattler: '急救处置',
    malcolm: '混沌诱饵',
    muldoon: '猎场陷阱',
  };
  const expectedRoles: Record<CharacterId, string> = {
    grant: '古生物学家',
    sattler: '古植物学家',
    malcolm: '混沌学家',
    muldoon: '猎场看守',
  };
  const expectedEnNames: Record<CharacterId, string> = {
    grant: 'ALAN GRANT',
    sattler: 'ELLIE SATTLER',
    malcolm: 'IAN MALCOLM',
    muldoon: 'ROBERT MULDOON',
  };
  const expectedNames: Record<CharacterId, string> = {
    grant: '艾伦·格兰特',
    sattler: '艾莉·萨特勒',
    malcolm: '伊恩·马尔科姆',
    muldoon: '罗伯特·穆尔多',
  };

  const textFields = [
    'name',
    'enName',
    'role',
    'tagline',
    'difficultyLabel',
    'attackName',
    'attackDesc',
    'skillName',
    'skillDesc',
    'passiveName',
    'passiveDesc',
    'personalGoal',
    'quote',
  ] as const;

  it('恰好 4 名角色，且键与 CharacterId 一致', () => {
    expect(Object.keys(CHARACTER_COPY).sort()).toEqual([...CHARACTER_IDS].sort());
  });

  it('姓名、英文名、身份与设计稿一致', () => {
    for (const id of CHARACTER_IDS) {
      const copy = CHARACTER_COPY[id];
      expect(copy.name).toBe(expectedNames[id]);
      expect(copy.enName).toBe(expectedEnNames[id]);
      expect(copy.role).toBe(expectedRoles[id]);
      expect(nonEmpty(copy.tagline)).toBe(true);
      expect(nonEmpty(copy.quote)).toBe(true);
    }
    expect(new Set(CHARACTER_IDS.map((id) => CHARACTER_COPY[id].name)).size).toBe(4);
    expect(new Set(CHARACTER_IDS.map((id) => CHARACTER_COPY[id].enName)).size).toBe(4);
    expect(new Set(CHARACTER_IDS.map((id) => CHARACTER_COPY[id].tagline)).size).toBe(4);
    expect(new Set(CHARACTER_IDS.map((id) => CHARACTER_COPY[id].quote)).size).toBe(4);
  });

  it('13 个展示字段全部非空，台词与引语自带中文引号且长度克制', () => {
    for (const id of CHARACTER_IDS) {
      const copy = CHARACTER_COPY[id];
      for (const field of textFields) {
        expect(nonEmpty(copy[field]), `${id}.${field}`).toBe(true);
      }
      expect(copy.quote.startsWith('“') && copy.quote.endsWith('”'), `${id} quote should be wrapped in “”`).toBe(true);
      expect(han(copy.quote)).toBeLessThanOrEqual(40);
      expect(han(copy.tagline)).toBeLessThanOrEqual(30);
      expect(han(copy.personalGoal)).toBeLessThanOrEqual(45);
    }
  });

  it('定位/难度标签含星级且与设计稿一致', () => {
    expect(CHARACTER_COPY.grant.difficultyLabel).toContain('探索');
    expect(CHARACTER_COPY.grant.difficultyLabel).toContain('★★☆');
    expect(CHARACTER_COPY.sattler.difficultyLabel).toContain('生存');
    expect(CHARACTER_COPY.sattler.difficultyLabel).toContain('★☆☆');
    expect(CHARACTER_COPY.malcolm.difficultyLabel).toContain('控场');
    expect(CHARACTER_COPY.malcolm.difficultyLabel).toContain('★★★');
    expect(CHARACTER_COPY.muldoon.difficultyLabel).toContain('战斗');
    expect(CHARACTER_COPY.muldoon.difficultyLabel).toContain('★★☆');
    for (const id of CHARACTER_IDS) {
      expect(CHARACTER_COPY[id].difficultyLabel).toMatch(/★/);
    }
  });

  it('普攻/技能/被动名称与设计稿一致，且数值与机制严格对应', () => {
    for (const id of CHARACTER_IDS) {
      expect(CHARACTER_COPY[id].skillName).toBe(expectedSkillNames[id]);
    }
    // 格兰特：8 秒显形足迹、隐藏线索、恐龙弱点与专属支线方向；近战硬直；靠近档案/线索提示
    expect(CHARACTER_COPY.grant.attackName).toBe('地质锤');
    expect(CHARACTER_COPY.grant.attackDesc).toMatch(/近战|短距/);
    expect(CHARACTER_COPY.grant.attackDesc).toMatch(/硬直/);
    expect(CHARACTER_COPY.grant.skillDesc).toMatch(/8\s*秒/);
    expect(CHARACTER_COPY.grant.skillDesc).toMatch(/足迹/);
    expect(CHARACTER_COPY.grant.skillDesc).toMatch(/隐藏线索/);
    expect(CHARACTER_COPY.grant.skillDesc).toMatch(/弱点/);
    expect(CHARACTER_COPY.grant.skillDesc).toMatch(/支线/);
    expect(CHARACTER_COPY.grant.passiveDesc).toMatch(/档案/);
    expect(CHARACTER_COPY.grant.passiveDesc).toMatch(/提示/);

    // 萨特勒：回复 40 生命并解毒；医疗包 +50%、毒伤减半、安抚草食恐龙
    expect(CHARACTER_COPY.sattler.skillDesc).toMatch(/40/);
    expect(CHARACTER_COPY.sattler.skillDesc).toMatch(/解毒|中毒/);
    expect(CHARACTER_COPY.sattler.passiveDesc).toMatch(/\+50%/);
    expect(CHARACTER_COPY.sattler.passiveDesc).toMatch(/毒伤减半/);
    expect(CHARACTER_COPY.sattler.passiveDesc).toMatch(/安抚/);

    // 马尔科姆：诱饵 5 秒、多只靠近互斗；前摇预警、诱饵期间 +15% 移速
    expect(CHARACTER_COPY.malcolm.skillDesc).toMatch(/5\s*秒/);
    expect(CHARACTER_COPY.malcolm.skillDesc).toMatch(/互相攻击|互斗/);
    expect(CHARACTER_COPY.malcolm.passiveDesc).toMatch(/前摇|预警/);
    expect(CHARACTER_COPY.malcolm.passiveDesc).toMatch(/\+15%/);

    // 穆尔多：陷阱 3 秒并增伤；对陷阱/硬直目标 +35%、射程更远
    expect(CHARACTER_COPY.muldoon.skillDesc).toMatch(/3\s*秒/);
    expect(CHARACTER_COPY.muldoon.skillDesc).toMatch(/伤害加重|增伤/);
    expect(CHARACTER_COPY.muldoon.passiveDesc).toMatch(/\+35%/);
    expect(CHARACTER_COPY.muldoon.passiveDesc).toMatch(/射程/);
  });

  it('专属目标覆盖各自的 3 个节点主题', () => {
    expect(CHARACTER_COPY.grant.personalGoal).toMatch(/踪迹/);
    expect(CHARACTER_COPY.grant.personalGoal).toMatch(/蒂姆|莱克斯/);
    expect(CHARACTER_COPY.grant.personalGoal).toMatch(/登船/);
    expect(CHARACTER_COPY.sattler.personalGoal).toMatch(/三角龙/);
    expect(CHARACTER_COPY.sattler.personalGoal).toMatch(/血清/);
    expect(CHARACTER_COPY.sattler.personalGoal).toMatch(/伤员/);
    expect(CHARACTER_COPY.malcolm.personalGoal).toMatch(/记录仪/);
    expect(CHARACTER_COPY.malcolm.personalGoal).toMatch(/控制室/);
    expect(CHARACTER_COPY.malcolm.personalGoal).toMatch(/诱饵/);
    expect(CHARACTER_COPY.muldoon.personalGoal).toMatch(/装备/);
    expect(CHARACTER_COPY.muldoon.personalGoal).toMatch(/陷阱/);
    expect(CHARACTER_COPY.muldoon.personalGoal).toMatch(/断后/);
  });
});

/* --------------------------------- chapters -------------------------------- */

describe('章节文案（3 章）', () => {
  it('标题、英文副标、地点与设计稿一致', () => {
    expect(Object.keys(CHAPTER_COPY).map(Number).sort()).toEqual([...CHAPTER_IDS].sort());
    expect(CHAPTER_COPY[1].title).toBe('围栏之外');
    expect(CHAPTER_COPY[2].title).toBe('厨房里的猎手');
    expect(CHAPTER_COPY[3].title).toBe('恐龙乱斗');
    expect(CHAPTER_COPY[1].enTitle).toBe('BEYOND THE FENCE');
    expect(CHAPTER_COPY[2].enTitle).toBe('HUNTERS IN THE KITCHEN');
    expect(CHAPTER_COPY[3].enTitle).toBe('DINO BRAWL');
    expect(CHAPTER_COPY[1].location).toMatch(/雨林/);
    expect(CHAPTER_COPY[1].location).toMatch(/围栏/);
    expect(CHAPTER_COPY[1].location).toMatch(/维护站/);
    expect(CHAPTER_COPY[2].location).toMatch(/游客中心/);
    expect(CHAPTER_COPY[2].location).toMatch(/厨房/);
    expect(CHAPTER_COPY[2].location).toMatch(/控制室/);
    expect(CHAPTER_COPY[3].location).toMatch(/围栏区/);
    expect(CHAPTER_COPY[3].location).toMatch(/诱饵站/);
    expect(CHAPTER_COPY[3].location).toMatch(/码头/);
    for (const id of CHAPTER_IDS) {
      expect(CHAPTER_COPY[id].id).toBe(id);
      expect(nonEmpty(CHAPTER_COPY[id].tagline)).toBe(true);
      expect(han(CHAPTER_COPY[id].tagline)).toBeLessThanOrEqual(32);
    }
  });

  it('三章 tagline 唯一，且各自点题（雨林熄灯 / 厨房脚步 / 乱斗上船）', () => {
    const taglines = CHAPTER_IDS.map((id) => CHAPTER_COPY[id].tagline);
    expect(new Set(taglines).size).toBe(3);
    expect(CHAPTER_COPY[1].tagline).toMatch(/雨林|灯/);
    expect(CHAPTER_COPY[2].tagline).toMatch(/脚步/);
    expect(CHAPTER_COPY[3].tagline).toMatch(/打成一团|上船|乱/);
  });
});

/* --------------------------------- archives -------------------------------- */

describe('园区档案（9 份，3 份/章）', () => {
  const expectedIds = ['ch1-1', 'ch1-2', 'ch1-3', 'ch2-1', 'ch2-2', 'ch2-3', 'ch3-1', 'ch3-2', 'ch3-3'];

  it('9 份档案，ID 固定且唯一，每章 3 份、index 1..3、chapter 与 ID 前缀一致', () => {
    expect(ARCHIVES).toHaveLength(9);
    expect(ARCHIVES.map((a) => a.id).sort()).toEqual([...expectedIds].sort());
    expect(new Set(ARCHIVES.map((a) => a.id)).size).toBe(9);
    for (const chapter of CHAPTER_IDS) {
      const list = ARCHIVES.filter((a) => a.chapter === chapter);
      expect(list, `chapter ${chapter}`).toHaveLength(3);
      expect(list.map((a) => a.index).sort()).toEqual([1, 2, 3]);
      for (const archive of list) {
        expect(archive.id).toBe(`ch${chapter}-${archive.index}`);
      }
    }
  });

  it('标题与来源唯一、非空；正文每份 90–170 字（汉字与去空白字符双口径）', () => {
    expect(new Set(ARCHIVES.map((a) => a.title)).size).toBe(9);
    expect(new Set(ARCHIVES.map((a) => a.source)).size).toBe(9);
    for (const archive of ARCHIVES) {
      expect(nonEmpty(archive.title), `${archive.id} title`).toBe(true);
      expect(nonEmpty(archive.source), `${archive.id} source`).toBe(true);
      expect(nonEmpty(archive.body), `${archive.id} body`).toBe(true);
      expect(han(archive.body), `${archive.id} 汉字数`).toBeGreaterThanOrEqual(90);
      expect(han(archive.body), `${archive.id} 汉字数`).toBeLessThanOrEqual(170);
      expect(nonSpace(archive.body), `${archive.id} 去空白字数`).toBeGreaterThanOrEqual(120);
      expect(nonSpace(archive.body), `${archive.id} 去空白字数`).toBeLessThanOrEqual(170);
    }
  });

  it('来源与章节埋点一致（维护站/雨林/前台/厨房/控制室/诱饵站/码头）', () => {
    const expectedSource: Record<string, RegExp> = {
      'ch1-1': /维护站/,
      'ch1-2': /雨林/,
      'ch1-3': /维护站/,
      'ch2-1': /前台/,
      'ch2-2': /厨房/,
      'ch2-3': /控制室/,
      'ch3-1': /诱饵站/,
      'ch3-2': /码头/,
      'ch3-3': /围栏区/,
    };
    for (const archive of ARCHIVES) {
      expect(archive.source, `${archive.id} source`).toMatch(expectedSource[archive.id]);
    }
  });

  it('档案为真实园区文书口吻（含时间戳/条款/值班/备注/落款/名单/广播等细节）', () => {
    const documentCues = /\d{1,2}:\d{2}|第[一二三四五六七八九十]+条|值班|备注|落款|名单|广播|批注|欢迎|建议|感谢|红笔|背面|须知/;
    for (const archive of ARCHIVES) {
      expect(archive.body, `${archive.id} 文书细节`).toMatch(documentCues);
    }
  });

  it('补完风暴夜与奈德里破坏经过：断电、维护模式、尾款、接应小艇、删除日志', () => {
    expect(ARCHIVES.find((a) => a.id === 'ch1-1')?.body).toMatch(/20:05/);
    expect(ARCHIVES.find((a) => a.id === 'ch1-1')?.body).toMatch(/20:07/);
    expect(ARCHIVES.find((a) => a.id === 'ch1-1')?.body).toMatch(/电压归零/);
    expect(ARCHIVES.find((a) => a.id === 'ch1-1')?.body).toMatch(/奈德里/);
    expect(ARCHIVES.find((a) => a.id === 'ch1-3')?.body).toMatch(/维护模式/);
    expect(ARCHIVES.find((a) => a.id === 'ch1-3')?.body).toMatch(/尾款/);
    expect(ARCHIVES.find((a) => a.id === 'ch1-3')?.body).toMatch(/22:10/);
    expect(ARCHIVES.find((a) => a.id === 'ch1-3')?.body).toMatch(/北侧礁石/);
    expect(ARCHIVES.find((a) => a.id === 'ch1-3')?.body).toMatch(/删日志|删除日志/);
    expect(ARCHIVES.find((a) => a.id === 'ch2-3')?.body).toMatch(/21:05/);
    expect(ARCHIVES.find((a) => a.id === 'ch2-3')?.body).toMatch(/21:19/);
    expect(ARCHIVES.find((a) => a.id === 'ch2-3')?.body).toMatch(/21:31/);
    expect(ARCHIVES.find((a) => a.id === 'ch2-3')?.body).toMatch(/23:40/);
    expect(ARCHIVES.find((a) => a.id === 'ch3-2')?.body).toMatch(/圣何塞号/);
    expect(ARCHIVES.find((a) => a.id === 'ch3-2')?.body).toMatch(/冷冻虾/);
    expect(ARCHIVES.find((a) => a.id === 'ch3-2')?.body).toMatch(/北侧礁石/);
  });

  it('补完哈蒙德与园区运营：董事会/预展/预算、道歉信、孩子、晨星号与 05:40', () => {
    const memo = ARCHIVES.find((a) => a.id === 'ch2-1')?.body ?? '';
    expect(memo).toMatch(/董事会/);
    expect(memo).toMatch(/预展|验收/);
    expect(memo).toMatch(/奈德里/);
    expect(memo).toMatch(/道歉信/);
    expect(memo).toMatch(/孩子/);
    const dispatch = ARCHIVES.find((a) => a.id === 'ch3-2')?.body ?? '';
    expect(dispatch).toMatch(/晨星号/);
    expect(dispatch).toMatch(/05:40/);
    expect(dispatch).toMatch(/孩子/);
    expect(dispatch).toMatch(/优先/);
    expect(dispatch).toMatch(/J\.H\./);
  });

  it('补完码头撤离与乱斗设定：广播循环、诱饵频道、电闸警告、陷阱基座、人员线索', () => {
    const manual = ARCHIVES.find((a) => a.id === 'ch3-1')?.body ?? '';
    expect(manual).toMatch(/电闸/);
    expect(manual).toMatch(/诱饵/);
    expect(manual).toMatch(/迅猛龙/);
    expect(manual).toMatch(/霸王龙/);
    expect(manual).toMatch(/陷阱/);
    expect(manual).toMatch(/穆尔多/);
    const broadcast = ARCHIVES.find((a) => a.id === 'ch3-3')?.body ?? '';
    expect(broadcast).toMatch(/提前闭园|闭园/);
    expect(broadcast).toMatch(/码头/);
    expect(broadcast).toMatch(/兽吼|请勿投喂/);
    const kitchen = ARCHIVES.find((a) => a.id === 'ch2-2')?.body ?? '';
    expect(kitchen).toMatch(/老陈/);
    expect(kitchen).toMatch(/医疗室/);
    expect(kitchen).toMatch(/别把它们关在厨房里/);
    expect(kitchen).toMatch(/冷库/);
  });

  it('档案里没有占位词、外链、电影台词、死亡/血腥或对奈德里/孩子的伤害断言', () => {
    for (const archive of ARCHIVES) {
      const text = `${archive.title}\n${archive.source}\n${archive.body}`;
      expect(text).not.toMatch(PLACEHOLDER);
      expect(text).not.toMatch(EXTERNAL_LINK);
      for (const quote of FILM_QUOTES) expect(text, `${archive.id} film quote ${quote}`).not.toMatch(quote);
      expect(text, `${archive.id} death claim`).not.toMatch(DEATH_CLAIMS);
      expect(text, `${archive.id} gore`).not.toMatch(GORE);
      for (const harm of OFF_LIMITS_HARM) expect(text, `${archive.id} harm ${harm}`).not.toMatch(harm);
    }
  });

  it('事件时间线前后一致：20:05→20:07→21:05→21:19→21:31→22:10→23:40→05:40', () => {
    const byId = new Map(ARCHIVES.map((a) => [a.id, `${a.title}\n${a.body}`]));
    expect(byId.get('ch1-1')).toContain('20:05');
    expect(byId.get('ch1-1')).toContain('20:07');
    expect(byId.get('ch2-3')).toContain('21:05');
    expect(byId.get('ch1-3')).toContain('22:10');
    expect(byId.get('ch3-2')).toContain('22:10');
    expect(byId.get('ch3-2')).toContain('05:40');
    expect(byId.get('ch2-3')).toContain('23:40');
    // 21:05 的刷卡记录同时出现在安保室广播与系统重启记录中
    expect(radioText('ch2_security')).toMatch(/二十一时零五分|21:05/);
    expect(radioText('ch2_security')).toContain('奈德里');
  });
});

/* ------------------------------ personal nodes ----------------------------- */

describe('专属节点（4 人 × 3 章 = 12 个）', () => {
  it('每名角色 3 个节点，章节依次为 1、2、3，character 字段一致，12 个标题唯一', () => {
    for (const character of CHARACTER_IDS) {
      const nodes = PERSONAL_NODES[character];
      expect(nodes, `${character} node count`).toHaveLength(3);
      expect(nodes.map((n) => n.chapter)).toEqual([1, 2, 3]);
      for (const node of nodes) {
        expect(node.character).toBe(character);
        expect(nonEmpty(node.title)).toBe(true);
        expect(nonEmpty(node.hint)).toBe(true);
        expect(nonEmpty(node.completeText)).toBe(true);
      }
    }
    const titles = CHARACTER_IDS.flatMap((id) => PERSONAL_NODES[id].map((n) => n.title));
    expect(titles).toHaveLength(12);
    expect(new Set(titles).size).toBe(12);
  });

  it('hint 可直接指导操作（长度 18–55 字），completeText 为 30–80 字完成反馈', () => {
    for (const character of CHARACTER_IDS) {
      for (const node of PERSONAL_NODES[character]) {
        expect(han(node.hint), `${character}/ch${node.chapter} hint`).toBeGreaterThanOrEqual(18);
        expect(han(node.hint), `${character}/ch${node.chapter} hint`).toBeLessThanOrEqual(55);
        expect(han(node.completeText), `${character}/ch${node.chapter} completeText`).toBeGreaterThanOrEqual(30);
        expect(han(node.completeText), `${character}/ch${node.chapter} completeText`).toBeLessThanOrEqual(80);
      }
    }
  });

  it('hint 不暴露坐标 / 数字方位 / 屏幕位置', () => {
    const coordinate = /\d|坐标|左边第|右边第|左上|右上|左下|右下|屏幕|地图[上下左右]|x\s*=|y\s*=/i;
    for (const character of CHARACTER_IDS) {
      for (const node of PERSONAL_NODES[character]) {
        expect(node.hint, `${character}/ch${node.chapter} hint`).not.toMatch(coordinate);
      }
    }
  });

  it('交互点与 lead 冻结的引擎位置严格一致', () => {
    const checks: {
      character: CharacterId;
      index: number;
      hint: RegExp[];
      complete: RegExp[];
    }[] = [
      // 格兰特：围栏区/破栏踪迹 → 厨房储藏室 → 码头登船
      {
        character: 'grant',
        index: 0,
        hint: [/围栏区/, /踪迹|脚印/, /猎食者直觉/],
        complete: [/脚印/, /蒂姆/, /莱克斯/, /游客中心/],
      },
      {
        character: 'grant',
        index: 1,
        hint: [/厨房/, /储藏室/, /蒂姆|莱克斯|孩子/],
        complete: [/蒂姆/, /莱克斯/, /储藏室/],
      },
      {
        character: 'grant',
        index: 2,
        hint: [/码头/, /蒂姆|莱克斯|孩子/, /登船|跳板/],
        complete: [/蒂姆/, /莱克斯/, /舱|名单/],
      },
      // 萨特勒：雨林侧路三角龙 → 医疗室安保 → 码头伤员送船
      {
        character: 'sattler',
        index: 0,
        hint: [/雨林侧路/, /三角龙/, /安抚/],
        complete: [/三角龙/, /血清/],
      },
      {
        character: 'sattler',
        index: 1,
        hint: [/医疗室/, /安保/, /老陈/],
        complete: [/老陈/, /工伤/],
      },
      {
        character: 'sattler',
        index: 2,
        hint: [/码头/, /伤员/, /跳板/],
        complete: [/跳板/, /药箱/],
      },
      // 马尔科姆：维护站安保柜 → 控制室主终端 → 诱饵站控制台
      {
        character: 'malcolm',
        index: 0,
        hint: [/维护站/, /安保柜/, /记录仪|笔记/],
        complete: [/记录仪/, /笔记/],
      },
      {
        character: 'malcolm',
        index: 1,
        hint: [/控制室/, /主终端/, /失序|包抄/],
        complete: [/曲线/, /拐角|绕/],
      },
      {
        character: 'malcolm',
        index: 2,
        hint: [/诱饵站/, /控制台|校准/, /诱饵/],
        complete: [/频率/, /诱饵/],
      },
      // 穆尔多：维护站安保柜 → 厨房/走廊陷阱制服迅猛龙 → 围栏区/诱饵站布最后陷阱
      {
        character: 'muldoon',
        index: 0,
        hint: [/维护站/, /安保柜/, /装备|日志/],
        complete: [/日志/, /猎场归我管/],
      },
      {
        character: 'muldoon',
        index: 1,
        hint: [/厨房|走廊/, /猎场陷阱/, /迅猛龙/],
        complete: [/迅猛龙/, /抓到你了/],
      },
      {
        character: 'muldoon',
        index: 2,
        hint: [/通往诱饵站/, /围栏区/, /陷阱/, /断后/],
        complete: [/陷阱/, /码头/],
      },
    ];
    for (const check of checks) {
      const text = nodeText(check.character, check.index);
      for (const pattern of [...check.hint, ...check.complete]) {
        expect(text, `${check.character}/ch${check.index + 1} should match ${pattern}`).toMatch(pattern);
      }
    }
    // 马尔科姆与穆尔多第一章都必须在维护站（不是第二章安保室）
    expect(PERSONAL_NODES.malcolm[0].hint).toContain('维护站');
    expect(PERSONAL_NODES.muldoon[0].hint).toContain('维护站');
    expect(PERSONAL_NODES.malcolm[0].hint).not.toContain('安保室');
    expect(PERSONAL_NODES.muldoon[0].hint).not.toContain('安保室');
  });

  it('节点与机制对应：不要求击杀恐龙，陷阱/麻醉/安抚等非致命表述一致', () => {
    const all = CHARACTER_IDS.flatMap((id) => PERSONAL_NODES[id]).map((n) => `${n.title}\n${n.hint}\n${n.completeText}`);
    const joined = all.join('\n');
    expect(joined).not.toMatch(/杀死|击杀|干掉|杀死恐龙/);
    expect(joined).toMatch(/安抚/);
    expect(joined).toMatch(/陷阱/);
    expect(joined).toMatch(/麻醉|血清/);
  });

  it('节点文本无死亡/血腥、无占位词与外链', () => {
    for (const character of CHARACTER_IDS) {
      for (const node of PERSONAL_NODES[character]) {
        const text = `${node.title}\n${node.hint}\n${node.completeText}`;
        expect(text).not.toMatch(PLACEHOLDER);
        expect(text).not.toMatch(EXTERNAL_LINK);
        expect(text).not.toMatch(DEATH_CLAIMS);
        expect(text).not.toMatch(GORE);
      }
    }
  });
});

/* ---------------------------------- endings -------------------------------- */

describe('结局（4 角色 × 2 档 = 8 篇）', () => {
  it('8 个 角色×档位 组合齐全且唯一；标题/副题/引语全局唯一', () => {
    expect(ENDINGS).toHaveLength(8);
    const combos = ENDINGS.map((e) => `${e.character}/${e.tier}`);
    expect(new Set(combos).size).toBe(8);
    for (const character of CHARACTER_IDS) {
      for (const tier of ENDING_TIERS) {
        expect(combos).toContain(`${character}/${tier}`);
      }
    }
    expect(new Set(ENDINGS.map((e) => e.title)).size).toBe(8);
    expect(new Set(ENDINGS.map((e) => e.subtitle)).size).toBe(8);
    expect(new Set(ENDINGS.map((e) => e.quote)).size).toBe(8);
  });

  it('每篇 2–3 段、每段 35–110 字、正文合计 140–220 字；标题/副题/引语完整', () => {
    for (const ending of ENDINGS) {
      const label = `${ending.character}/${ending.tier}`;
      expect(nonEmpty(ending.title), `${label} title`).toBe(true);
      expect(nonEmpty(ending.subtitle), `${label} subtitle`).toBe(true);
      expect(nonEmpty(ending.quote), `${label} quote`).toBe(true);
      expect(ending.quote?.startsWith('“') && ending.quote?.endsWith('”'), `${label} quote wrapped in “”`).toBe(true);
      expect(han(ending.quote ?? ''), `${label} quote length`).toBeLessThanOrEqual(45);
      expect(ending.body.length, `${label} paragraph count`).toBeGreaterThanOrEqual(2);
      expect(ending.body.length, `${label} paragraph count`).toBeLessThanOrEqual(3);
      for (const paragraph of ending.body) {
        expect(nonEmpty(paragraph), `${label} paragraph`).toBe(true);
        expect(han(paragraph), `${label} paragraph length`).toBeGreaterThanOrEqual(35);
        expect(han(paragraph), `${label} paragraph length`).toBeLessThanOrEqual(110);
      }
      const bodyHan = ending.body.reduce((sum, paragraph) => sum + han(paragraph), 0);
      expect(bodyHan, `${label} body 汉字数`).toBeGreaterThanOrEqual(140);
      expect(bodyHan, `${label} body 汉字数`).toBeLessThanOrEqual(220);
      const bodyNonSpace = ending.body.reduce((sum, paragraph) => sum + nonSpace(paragraph), 0);
      expect(bodyNonSpace, `${label} body 去空白字数`).toBeLessThanOrEqual(235);
    }
  });

  it('所有结局共用主线撤离演出：诱饵/乱斗之后登船，黎明离岛', () => {
    for (const ending of ENDINGS) {
      const text = endingText(ending);
      expect(text, `${ending.character}/${ending.tier} should mention boat/dock`).toMatch(/船|甲板|跳板|码头/);
    }
    // 主线：诱饵引霸王龙撞进迅猛龙群后撤离
    expect(endingText(endingOf('malcolm', 'dawn'))).toMatch(/诱饵/);
    expect(endingText(endingOf('malcolm', 'dawn'))).toMatch(/霸王龙/);
    expect(endingText(endingOf('malcolm', 'dawn'))).toMatch(/迅猛龙/);
    expect(endingText(endingOf('muldoon', 'dawn'))).toMatch(/霸王龙/);
    expect(endingText(endingOf('muldoon', 'dawn'))).toMatch(/迅猛龙/);
  });

  it('dawn 结局收束各自专属线（格兰特-孩子/脚印；萨特勒-三角龙/伤员；马尔科姆-记录仪/预言；穆尔多-陷阱/徽章）', () => {
    const closure: Record<CharacterId, RegExp[]> = {
      grant: [/脚印|拓片/, /蒂姆/, /莱克斯/, /船|甲板/],
      sattler: [/三角龙|血清/, /老陈|伤员/, /药箱/, /跳板/],
      malcolm: [/记录仪/, /笔记|曲线/, /预言|诱饵/, /霸王龙|迅猛龙/],
      muldoon: [/陷阱/, /徽章/, /码头|跳板|船/, /猎场/],
    };
    for (const character of CHARACTER_IDS) {
      const dawn = endingOf(character, 'dawn');
      const text = endingText(dawn);
      for (const pattern of closure[character]) {
        expect(text, `${character}/dawn should match ${pattern}`).toMatch(pattern);
      }
      expect(text, `${character}/dawn should carry a dawn tone`).toMatch(/黎明|天亮|晨光|灰白|天边|天已经亮|亮起/);
    }
  });

  it('dawn 结局把 3 个节点都纳入收束（时间线/道具呼应）', () => {
    // 格兰特：汤勺（厨房/码头节点）+ 脚印拓片（围栏区节点）+ 孩子登船
    expect(endingText(endingOf('grant', 'dawn'))).toMatch(/汤勺/);
    expect(endingText(endingOf('grant', 'dawn'))).toMatch(/脚印|拓片/);
    // 萨特勒：三角龙血清 + 老陈工伤 + 药箱/跳板
    expect(endingText(endingOf('sattler', 'dawn'))).toMatch(/血清/);
    expect(endingText(endingOf('sattler', 'dawn'))).toMatch(/老陈/);
    // 马尔科姆：记录仪（第一章）+ 曲线/预言（第二、三章）
    expect(endingText(endingOf('malcolm', 'dawn'))).toMatch(/记录仪/);
    expect(endingText(endingOf('malcolm', 'dawn'))).toMatch(/曲线|预言/);
    // 穆尔多：日志（第一章）+ 陷阱（第二、三章）+ 徽章（收束）
    expect(endingText(endingOf('muldoon', 'dawn'))).toMatch(/日志/);
    expect(endingText(endingOf('muldoon', 'dawn'))).toMatch(/陷阱/);
    expect(endingText(endingOf('muldoon', 'dawn'))).toMatch(/徽章/);
  });

  it('survivor 结局不写死漏掉的是哪一步：不出现本角色节点标题，不断言具体节点已完成或未完成', () => {
    const forbiddenAssertions: Record<CharacterId, RegExp[]> = {
      grant: [/找到了/, /脚印/, /背包/, /储藏室/, /救出/, /登船名单/],
      sattler: [/安抚了/, /三角龙/, /血清/, /医疗室/, /包扎好/],
      malcolm: [/记录仪/, /被扣下/, /控制室/, /校准/, /诱饵/, /失序/],
      muldoon: [/旧装备/, /厨房伏击/, /最后一道防线/, /断后/, /装备与日志/],
    };
    for (const character of CHARACTER_IDS) {
      const survivor = endingOf(character, 'survivor');
      const text = endingText(survivor);
      for (const title of PERSONAL_NODES[character].map((n) => n.title)) {
        expect(text, `${character}/survivor must not name node title "${title}"`).not.toContain(title);
      }
      for (const pattern of forbiddenAssertions[character]) {
        expect(text, `${character}/survivor must not assert step: ${pattern}`).not.toMatch(pattern);
      }
      // 也不得声称三件事全部做完
      expect(text).not.toMatch(/三件事[^。，]{0,8}(都|全部)[^。，]{0,6}(做完|完成|画上勾|搞定)/);
    }
  });

  it('survivor 结局：遗憾但克制，且明确孩子与同伴平安（默认获救）', () => {
    const safety = /平安|安全|都在|一个不少|一个都没少|人都上来了|都到了/;
    const regret = /没能|未|遗憾|缺|留在|来不及|账|空/;
    for (const character of CHARACTER_IDS) {
      const survivor = endingOf(character, 'survivor');
      const body = survivor.body.join('\n');
      expect(body, `${character}/survivor safety`).toMatch(safety);
      expect(body, `${character}/survivor regret`).toMatch(regret);
      expect(survivor.subtitle, `${character}/survivor subtitle tone`).toMatch(/没能|未|遗憾|留在|留下|账|来不及|不够|空/);
      // 其他角色/孩子/同事/船员至少被点名或明确纳入“都在”的范围
      expect(body).toMatch(/孩子|其他人|同事|每一个|所有人|一个不少|一个都没少|都到了/);
      expect(body).toMatch(/船|甲板|舱/);
    }
  });

  it('结局不出现死亡、血腥或对孩子的伤害；也不出现电影台词与占位词', () => {
    for (const ending of ENDINGS) {
      const text = endingText(ending);
      expect(text, `${ending.character}/${ending.tier} death`).not.toMatch(DEATH_CLAIMS);
      expect(text, `${ending.character}/${ending.tier} gore`).not.toMatch(GORE);
      for (const harm of OFF_LIMITS_HARM) {
        expect(text, `${ending.character}/${ending.tier} harm ${harm}`).not.toMatch(harm);
      }
      for (const quote of FILM_QUOTES) {
        expect(text, `${ending.character}/${ending.tier} film quote ${quote}`).not.toMatch(quote);
      }
      expect(text).not.toMatch(PLACEHOLDER);
      expect(text).not.toMatch(EXTERNAL_LINK);
    }
  });

  it('四线并行：每篇结局都提及他人（未选角色/哈蒙德），孩子与同伴默认获救', () => {
    for (const ending of ENDINGS) {
      const text = endingText(ending);
      const others = CHARACTER_IDS.filter((id) => id !== ending.character);
      const mentioned = others.some((id) => text.includes(SHORT_NAMES[id]));
      expect(mentioned || text.includes('哈蒙德'), `${ending.character}/${ending.tier} should mention another character or Hammond`).toBe(true);
      expect(text).toMatch(/孩子|蒂姆|莱克斯|一个不少|一个都没少|所有人|同伴|平安|都到了|人都上来了/);
    }
  });

  it('同一角色的 dawn 与 survivor 在主题、标题、副题、引语上均不同', () => {
    for (const character of CHARACTER_IDS) {
      const dawn = endingOf(character, 'dawn');
      const survivor = endingOf(character, 'survivor');
      expect(dawn.title).not.toBe(survivor.title);
      expect(dawn.subtitle).not.toBe(survivor.subtitle);
      expect(dawn.quote).not.toBe(survivor.quote);
      expect(endingText(dawn)).not.toBe(endingText(survivor));
    }
  });
});

/* ----------------------------------- radio --------------------------------- */

describe('无线电（RADIO）', () => {
  it('保留全部 24 个旧 key，并包含与 lead 对齐的 10 个新 key，无多余/缺失 key', () => {
    const keys = Object.keys(RADIO).sort();
    expect(keys).toEqual([...ALL_RADIO_KEYS].sort());
    expect(keys).toHaveLength(34);
    expect(new Set(keys).size).toBe(34);
    for (const key of ORIGINAL_RADIO_KEYS) {
      expect(RADIO[key], `RADIO.${key}`).toBeDefined();
    }
    for (const key of NEW_RADIO_KEYS) {
      expect(RADIO[key], `RADIO.${key}`).toBeDefined();
    }
  });

  it('每条 1–3 行，每行 ≤45 汉字且去空白 ≤50 字；说话人限定在 7 个声部内', () => {
    for (const [key, lines] of Object.entries(RADIO)) {
      expect(Array.isArray(lines), `${key} array`).toBe(true);
      expect(lines.length, `${key} line count`).toBeGreaterThanOrEqual(1);
      expect(lines.length, `${key} line count`).toBeLessThanOrEqual(3);
      for (const line of lines) {
        expect(nonEmpty(line.speaker), `${key} speaker`).toBe(true);
        expect(nonEmpty(line.text), `${key} text`).toBe(true);
        expect(SPEAKERS, `${key} speaker "${line.speaker}"`).toContain(line.speaker);
        expect(han(line.text), `${key} 汉字数 ≤45: ${line.text}`).toBeLessThanOrEqual(45);
        expect(nonSpace(line.text), `${key} 去空白 ≤50: ${line.text}`).toBeLessThanOrEqual(50);
        expect(han(line.text), `${key} 太短`).toBeGreaterThanOrEqual(8);
        expect(line.text, `${key} placeholder`).not.toMatch(PLACEHOLDER);
        expect(line.text, `${key} url`).not.toMatch(EXTERNAL_LINK);
        expect(line.text, `${key} death`).not.toMatch(DEATH_CLAIMS);
        expect(line.text, `${key} gore`).not.toMatch(GORE);
        for (const quote of FILM_QUOTES) expect(line.text, `${key} film quote`).not.toMatch(quote);
        for (const harm of OFF_LIMITS_HARM) expect(line.text, `${key} harm`).not.toMatch(harm);
      }
    }
  });

  it('prologue 全部由哈蒙德在码头安全屋发出，交代最后一班船与两个孩子', () => {
    expect(RADIO.prologue.length).toBeGreaterThanOrEqual(2);
    for (const line of RADIO.prologue) {
      expect(line.speaker).toBe('哈蒙德');
    }
    const text = radioText('prologue');
    expect(text).toContain('码头安全屋');
    expect(text).toContain('最后一班船');
    expect(text).toContain('蒂姆');
    expect(text).toContain('莱克斯');
  });

  it('四个 char_intro 齐全且由对应角色本人发声，并各自点出专属线钩子', () => {
    const hooks: Record<CharacterId, RegExp> = {
      grant: /孩子|脚印/,
      sattler: /药箱|三角龙/,
      malcolm: /曲线|证据/,
      muldoon: /围栏|装备/,
    };
    const speakerOf: Record<CharacterId, string> = {
      grant: '格兰特',
      sattler: '萨特勒',
      malcolm: '马尔科姆',
      muldoon: '穆尔多',
    };
    for (const character of CHARACTER_IDS) {
      const lines = RADIO[`char_intro_${character}`];
      expect(lines?.length, `char_intro_${character}`).toBeGreaterThanOrEqual(1);
      for (const line of lines ?? []) {
        expect(line.speaker, `char_intro_${character} speaker`).toBe(speakerOf[character]);
      }
      expect(radioText(`char_intro_${character}`), `char_intro_${character} hooks`).toMatch(hooks[character]);
    }
  });

  it('四线并行：四名角色都在无线电里发声，未选角色也通过电台参与（不只出现在 char_intro）', () => {
    const speakers = new Set(Object.values(RADIO).flat().map((line) => line.speaker));
    for (const expected of SPEAKERS) {
      expect(speakers, `speaker ${expected} should be used`).toContain(expected);
    }
    for (const character of CHARACTER_IDS) {
      const name = SHORT_NAMES[character];
      const nonIntroLines = Object.entries(RADIO)
        .filter(([key]) => !key.startsWith('char_intro_'))
        .flatMap(([, lines]) => lines)
        .filter((line) => line.speaker === name);
      expect(nonIntroLines.length, `${name} should speak outside char_intro`).toBeGreaterThanOrEqual(2);
    }
  });

  it('章节节拍覆盖：群奔/霸王龙/维护站/停电恢复/游客中心/厨房/控制室/警报/围栏区/诱饵/乱斗/码头/撤离', () => {
    expect(radioText('ch1_intro')).toMatch(/维护站/);
    expect(radioText('ch1_intro')).toMatch(/应急电力/);
    expect(radioText('ch1_stampede')).toMatch(/似鸡龙|掩体/);
    expect(radioText('ch1_trex')).toMatch(/围栏/);
    expect(radioText('ch1_trex')).toMatch(/维护站/);
    expect(radioText('ch1_shed')).toMatch(/电闸/);
    expect(radioText('ch1_power')).toMatch(/电力|通电/);
    expect(radioText('ch1_outro')).toMatch(/游客中心/);
    expect(radioText('ch1_outro')).toMatch(/蒂姆|莱克斯/);
    expect(radioText('ch2_intro')).toMatch(/控制室/);
    expect(radioText('ch2_intro')).toMatch(/厨房/);
    expect(radioText('ch2_kitchen')).toMatch(/厨房/);
    expect(radioText('ch2_control')).toMatch(/电闸/);
    expect(radioText('ch2_control')).toMatch(/主终端/);
    expect(radioText('ch2_alarm')).toMatch(/警报/);
    expect(radioText('ch2_outro')).toMatch(/门禁|码头/);
    expect(radioText('ch3_intro')).toMatch(/诱饵站/);
    expect(radioText('ch3_perimeter')).toMatch(/霸王龙/);
    expect(radioText('ch3_perimeter')).toMatch(/迅猛龙/);
    expect(radioText('ch3_lure')).toMatch(/电闸/);
    expect(radioText('ch3_lure')).toMatch(/诱饵/);
    expect(radioText('ch3_lure')).toMatch(/霸王龙/);
    expect(radioText('ch3_brawl')).toMatch(/打起来/);
    expect(radioText('ch3_brawl')).toMatch(/码头/);
    expect(radioText('ch3_dock')).toMatch(/码头/);
    expect(radioText('ch3_dock')).toMatch(/跳板/);
    expect(radioText('ch3_dock')).toMatch(/上船/);
    expect(radioText('ch3_escape')).toMatch(/所有人|一个不少/);
    expect(radioText('ch3_escape')).toMatch(/离开|离港/);
  });

  it('新增 key 语义正确：腕龙、双脊龙、三角龙（萨特勒）、踪迹（格兰特）、医疗（萨特勒）、安保（中性）', () => {
    expect(radioText('ch1_brachiosaurus')).toMatch(/腕龙/);
    expect(radioText('ch1_dilophosaurus')).toMatch(/双脊龙/);
    expect(radioText('ch1_dilophosaurus')).toMatch(/毒/);

    // ch1_triceratops：仅萨特勒触发，哈蒙德点名萨特勒，萨特勒回应
    expect(RADIO.ch1_triceratops.map((l) => l.speaker)).toContain('萨特勒');
    expect(radioText('ch1_triceratops')).toMatch(/三角龙/);
    expect(radioText('ch1_triceratops')).toMatch(/萨特勒/);

    // ch1_tracks：仅格兰特触发
    expect(RADIO.ch1_tracks.map((l) => l.speaker)).toContain('格兰特');
    expect(radioText('ch1_tracks')).toMatch(/脚印/);
    expect(radioText('ch1_tracks')).toMatch(/游客中心/);

    // ch2_medical：仅萨特勒完成节点后
    expect(RADIO.ch2_medical.map((l) => l.speaker)).toContain('萨特勒');
    expect(radioText('ch2_medical')).toMatch(/医疗室/);
    expect(radioText('ch2_medical')).toMatch(/老陈/);

    // ch2_security：任意角色进入安保室；写成中性系统广播，不偏向任何角色
    expect(RADIO.ch2_security.every((l) => l.speaker === '系统广播')).toBe(true);
    expect(radioText('ch2_security')).toMatch(/安保室/);
    expect(radioText('ch2_security')).toMatch(/奈德里/);
    expect(radioText('ch2_security')).toMatch(/刷卡|门禁卡/);
  });

  it('新增 key 语义正确：储藏室（非格兰特）、格兰特救出反馈、断后陷阱、漏节点提示', () => {
    // ch2_kids：格兰特救出；ch2_kids_other：非格兰特的孩子线交代
    expect(radioText('ch2_kids')).toMatch(/蒂姆/);
    expect(radioText('ch2_kids')).toMatch(/莱克斯/);
    expect(radioText('ch2_kids')).toMatch(/储藏室/);
    expect(radioText('ch2_kids_other')).toMatch(/格兰特/);
    expect(radioText('ch2_kids_other')).toMatch(/孩子/);
    expect(radioText('ch2_kids_other')).toMatch(/安全屋/);

    // ch2_pantry_empty：仅非格兰特查看储藏室；说明格兰特已接走孩子
    expect(radioText('ch2_pantry_empty')).toMatch(/储藏室/);
    expect(radioText('ch2_pantry_empty')).toMatch(/格兰特/);
    expect(radioText('ch2_pantry_empty')).toMatch(/孩子/);

    // ch2_grant_kids_safe：仅格兰特救出后；报平安并给出下一步
    expect(RADIO.ch2_grant_kids_safe.map((l) => l.speaker)).toContain('格兰特');
    expect(radioText('ch2_grant_kids_safe')).toMatch(/平安/);
    expect(radioText('ch2_grant_kids_safe')).toMatch(/安全屋/);

    // ch3_trap：仅穆尔多；最后陷阱与码头
    expect(RADIO.ch3_trap.map((l) => l.speaker)).toContain('穆尔多');
    expect(radioText('ch3_trap')).toMatch(/陷阱/);
    expect(radioText('ch3_trap')).toMatch(/码头/);

    // ch3_node_missed：不特指哪一节点，由哈蒙德/电台播报
    const missed = radioText('ch3_node_missed');
    expect(missed).toMatch(/没能做完|没做完/);
    expect(missed).toMatch(/上船|登船/);
    const nodeTitles = CHARACTER_IDS.flatMap((id) => PERSONAL_NODES[id].map((n) => n.title));
    for (const title of nodeTitles) {
      expect(missed, `ch3_node_missed must stay generic, found "${title}"`).not.toContain(title);
    }
    expect(missed).not.toMatch(/脚印|三角龙|记录仪|校准|装备|日志|断后|储藏室|医疗室|控制室|诱饵站|厨房/);
    expect(RADIO.ch3_node_missed.every((l) => l.speaker === '哈蒙德' || l.speaker === '电台')).toBe(true);
  });

  it('码头汇合：ch3_dock 同时照顾孩子与伤员；ch3_escape 确认一个不少并离岛', () => {
    expect(radioText('ch3_dock')).toMatch(/孩子/);
    expect(radioText('ch3_dock')).toMatch(/伤员/);
    expect(radioText('ch3_dock')).toMatch(/码头/);
    expect(radioText('ch3_dock')).toMatch(/跳板|上船/);
    expect(radioText('ch3_escape')).toMatch(/一个不少|所有人/);
    expect(radioText('ch3_escape')).toMatch(/离开|离港|解缆/);
    expect(radioText('ch3_escape')).toMatch(/电台|船/);
  });

  it('无线电内无重复台词且整体无占位词、外链、死亡/血腥、电影台词与对孩子/奈德里的伤害断言', () => {
    const texts = Object.values(RADIO).flat().map((l) => l.text);
    expect(new Set(texts).size).toBe(texts.length);
    for (const text of texts) {
      expect(text).not.toMatch(PLACEHOLDER);
      expect(text).not.toMatch(EXTERNAL_LINK);
      expect(text).not.toMatch(DEATH_CLAIMS);
      expect(text).not.toMatch(GORE);
      for (const quote of FILM_QUOTES) expect(text).not.toMatch(quote);
      for (const harm of OFF_LIMITS_HARM) expect(text).not.toMatch(harm);
    }
  });
});

/* ---------------------------------- global --------------------------------- */

describe('全局一致性', () => {
  it('全部导出存在且类型正确', () => {
    expect(typeof TITLE_COPY).toBe('object');
    expect(typeof FAN_DISCLAIMER).toBe('string');
    expect(Array.isArray(CREDITS)).toBe(true);
    expect(typeof PROLOGUE_COPY).toBe('object');
    expect(Array.isArray(PROLOGUE_COPY.body)).toBe(true);
    expect(Object.keys(CHARACTER_COPY)).toHaveLength(4);
    expect(Object.keys(CHAPTER_COPY)).toHaveLength(3);
    expect(Array.isArray(ARCHIVES)).toBe(true);
    expect(Object.keys(PERSONAL_NODES)).toHaveLength(4);
    expect(Array.isArray(ENDINGS)).toBe(true);
    expect(typeof RADIO).toBe('object');
  });

  it('所有文本非空、无首尾空白、无占位词、无外链', () => {
    expect(ALL_TEXT.length).toBeGreaterThan(150);
    for (const text of ALL_TEXT) {
      expect(nonEmpty(text), `empty text found in content: ${JSON.stringify(text)}`).toBe(true);
      expect(text, `leading/trailing whitespace: ${JSON.stringify(text)}`).toBe(text.trim());
      expect(text).not.toMatch(PLACEHOLDER);
      expect(text).not.toMatch(EXTERNAL_LINK);
    }
  });

  it('无电影台词逐字抄袭（中英文），无死亡/血腥断言，不写死奈德里已死或孩子受伤', () => {
    for (const quote of FILM_QUOTES) {
      expect(ALL_JOINED, `film quote ${quote}`).not.toMatch(quote);
    }
    expect(ALL_JOINED).not.toMatch(DEATH_CLAIMS);
    expect(ALL_JOINED).not.toMatch(GORE);
    for (const harm of OFF_LIMITS_HARM) {
      expect(ALL_JOINED, `off-limits harm ${harm}`).not.toMatch(harm);
    }
  });

  it('专有名词统一：努布拉岛、游客中心、维护站、围栏区、诱饵站、码头、六种恐龙与主要角色', () => {
    for (const term of [
      '努布拉岛',
      '游客中心',
      '维护站',
      '围栏区',
      '诱饵站',
      '码头',
      '霸王龙',
      '迅猛龙',
      '双脊龙',
      '似鸡龙',
      '腕龙',
      '三角龙',
      '蒂姆',
      '莱克斯',
      '哈蒙德',
      '奈德里',
    ]) {
      expect(ALL_JOINED, `canon term ${term}`).toContain(term);
    }
  });

  it('跨文档伏笔闭合：老陈、汤勺、北侧礁石/冷冻虾、三路电闸、诱饵校准、晨星号', () => {
    // 老陈：厨房值班表 → 系统重启记录 → 萨特勒医疗节点 → 医疗室无线电 → 萨特勒结局
    expect(ARCHIVES.find((a) => a.id === 'ch2-2')?.body).toContain('老陈');
    expect(ARCHIVES.find((a) => a.id === 'ch2-3')?.body).toContain('老陈');
    expect(nodeText('sattler', 1)).toContain('老陈');
    expect(radioText('ch2_medical')).toContain('老陈');
    expect(endingText(endingOf('sattler', 'dawn'))).toContain('老陈');
    expect(endingText(endingOf('sattler', 'survivor'))).toContain('老陈');

    // 汤勺：厨房救出 → 码头登船 → 格兰特 dawn
    expect(nodeText('grant', 1)).toContain('汤勺');
    expect(nodeText('grant', 2)).toContain('汤勺');
    expect(endingText(endingOf('grant', 'dawn'))).toContain('汤勺');

    // 奈德里的接应点：便签（22:10/北侧礁石）↔ 码头调度单（圣何塞号/冷冻虾/北侧礁石）
    expect(ARCHIVES.find((a) => a.id === 'ch1-3')?.body).toContain('北侧礁石');
    expect(ARCHIVES.find((a) => a.id === 'ch3-2')?.body).toContain('北侧礁石');
    expect(ARCHIVES.find((a) => a.id === 'ch3-2')?.body).toContain('冷冻虾');

    // 三路电闸：系统重启记录 ↔ 控制室无线电
    expect(ARCHIVES.find((a) => a.id === 'ch2-3')?.body).toContain('三路电闸');
    expect(radioText('ch2_control')).toContain('三路电闸');

    // 诱饵校准：维护手册 ↔ 马尔科姆节点 ↔ ch3_lure
    expect(ARCHIVES.find((a) => a.id === 'ch3-1')?.body).toContain('诱饵');
    expect(nodeText('malcolm', 2)).toContain('校准');
    expect(radioText('ch3_lure')).toContain('诱饵');

    // 晨星号：调度单 ↔ 无线电 ↔ 结局
    expect(ARCHIVES.find((a) => a.id === 'ch3-2')?.body).toContain('晨星号');
    expect(radioText('ch2_outro')).toContain('晨星号');
    expect(radioText('ch3_escape')).toContain('晨星号');
    for (const ending of ENDINGS) {
      expect(endingText(ending)).toMatch(/晨星号|船/);
    }
  });

  it('版本与 ID 唯一性汇总：档案 ID、节点标题、结局组合/标题/副题、章节标题/英标、角色名、RADIO key', () => {
    expect(new Set(ARCHIVES.map((a) => a.id)).size).toBe(9);
    expect(new Set(CHARACTER_IDS.flatMap((id) => PERSONAL_NODES[id].map((n) => n.title))).size).toBe(12);
    expect(new Set(ENDINGS.map((e) => `${e.character}/${e.tier}`)).size).toBe(8);
    expect(new Set(ENDINGS.map((e) => e.title)).size).toBe(8);
    expect(new Set(ENDINGS.map((e) => e.subtitle)).size).toBe(8);
    expect(new Set(CHAPTER_IDS.map((id) => CHAPTER_COPY[id].title)).size).toBe(3);
    expect(new Set(CHAPTER_IDS.map((id) => CHAPTER_COPY[id].enTitle)).size).toBe(3);
    expect(new Set(CHARACTER_IDS.map((id) => CHARACTER_COPY[id].name)).size).toBe(4);
    expect(new Set(Object.keys(RADIO)).size).toBe(Object.keys(RADIO).length);
  });
});
