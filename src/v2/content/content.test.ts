/**
 * v2.0 narrative content QA — validates src/v2/content/** against
 * docs/V2_DESIGN.md §5, content/ids.ts, content/types.ts and cast.ts.
 *
 * Coverage:
 *  - counts & canonical IDs: 9 archives, 6 logs, 12 nodes, 8 endings, 4 NPCs,
 *    9 side quests (exact QUEST_TARGETS), 24 events (8/chapter), 17 required
 *    RADIO sequences + extras, 33 long-form voice keys;
 *  - full voice coverage: every SCRIPT key is referenced by RADIO / NPCS /
 *    SIDE_QUESTS / EVENTS, speakers are in CAST, radio/group flags consistent,
 *    and total clips = SCRIPT + 33 lands in 240–280;
 *  - editorial rules: 16+ restrained realism (lethality/blood allowed; no
 *    dismemberment/torture), children (Tim/Lex) and companions always safe,
 *    NPCs never die bloodily, survivor endings never pin down the missed step,
 *    unselected protagonists only appear on radio/endings;
 *  - originality & hygiene: no film quotes (CN/EN), no old v1 non-lethal slogans,
 *    no external URLs, no placeholders, no empty text, unique IDs/titles;
 *  - canon threads: demo-mode bypass / Webb / Qin / Chen / 晨星号 05:40 / Tim & Lex.
 */
import { describe, expect, it } from 'vitest';
import {
  AMMO_IDS,
  CHAPTER_IDS,
  CHARACTER_IDS,
  CONSUMABLE_IDS,
  ENDING_TIERS,
  MATERIAL_IDS,
  NPC_IDS,
  WEAPON_IDS,
  type CharacterId,
  type EndingTier,
  type NpcId,
} from '../game/types';
import {
  AMMO,
  CONSUMABLES,
  MATERIALS,
  RECIPES,
  WEAPONS,
} from '../game/data';
import {
  ARCHIVE_IDS,
  ENDING_KEYS,
  LOG_IDS,
  MAIN_INTERACTABLES,
  NODE_IDS,
  NPC_CHAPTER,
  NPC_RESCUE_QUEST,
  QUEST_TARGETS,
  RADIO_SEQUENCE_IDS,
  SIDE_QUEST_IDS,
} from './ids';
import { CAST, SPEAKERS } from './cast';
import {
  ARCHIVES,
  CHAPTER_COPY,
  CHARACTER_COPY,
  CONTENT,
  ENDINGS,
  EVENTS,
  LOGS,
  MAIN_OBJECTIVES,
  NODES,
  NPCS,
  PERSONAL_NODES,
  PROLOGUE_COPY,
  RADIO,
  SCRIPT,
  SIDE_QUESTS,
  TITLE_COPY,
  TUTORIAL,
} from './index';
import type { EndingDef, ScriptEntry, SideQuestDef } from './types';

/* --------------------------------- helpers -------------------------------- */

const han = (s: string): number => (s.match(/\p{Script=Han}/gu) ?? []).length;
const nonSpace = (s: string): number => s.replace(/\s+/g, '').length;
const nonEmpty = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0;
const uniq = <T>(arr: readonly T[]): T[] => [...new Set(arr)];

const ALL_TEXT_CHUNKS = [
  PROLOGUE_COPY.title,
  PROLOGUE_COPY.enTitle,
  ...PROLOGUE_COPY.body,
  ...CHAPTER_IDS.flatMap((id) => {
    const c = CHAPTER_COPY[id];
    return [c.title, c.enTitle, c.tagline, c.voiceKey];
  }),
  ...Object.values(CHARACTER_COPY).flatMap((c) => [c.bio, c.quote]),
  ...ARCHIVES.flatMap((a) => [a.title, a.source, ...a.body]),
  ...LOGS.flatMap((l) => [l.title, ...l.body]),
  ...NODES.flatMap((n) => [n.title, n.prompt, n.completeText]),
  ...ENDINGS.flatMap((e) => [e.title, e.subtitle, e.quote, ...e.body, ...Object.values(e.epilogue)]),
  ...Object.values(NPCS).flatMap((n) => [n.name, n.role, n.bio, n.appearance, n.bonus]),
  ...SIDE_QUESTS.flatMap((q) => [q.title, q.summary, ...q.steps.map((s) => s.text)]),
  ...EVENTS.flatMap((e) => [e.title]),
  ...Object.values(SCRIPT).map((s) => s.text),
];

const TITLE_TEXT = [
  TITLE_COPY.title,
  TITLE_COPY.enTitle,
  TITLE_COPY.tagline,
  TITLE_COPY.fanDisclaimer,
  TITLE_COPY.contentWarning,
  TITLE_COPY.aiVoiceNotice,
  ...TITLE_COPY.credits.flatMap((c) => [c.role, c.text]),
];

const NARRATIVE = [
  ...ALL_TEXT_CHUNKS,
  ...TUTORIAL.controls.flatMap((c) => [c.keys, c.action]),
  ...TUTORIAL.touchControls.flatMap((c) => [c.action, c.hint]),
  ...TUTORIAL.tips,
  ...TUTORIAL.sections.flatMap((s) => [s.title, ...s.body]),
  ...CHAPTER_IDS.flatMap((id) => MAIN_OBJECTIVES[id].steps.flatMap((s) => [s.title, s.detail])),
].join('\n');

const EVERYTHING = `${NARRATIVE}\n${TITLE_TEXT.join('\n')}`;

const HERO_SPEAKERS = ['格兰特', '萨特勒', '马尔科姆', '穆尔多'] as const;
const HERO_SHORT: Record<CharacterId, string> = {
  grant: '格兰特',
  sattler: '萨特勒',
  malcolm: '马尔科姆',
  muldoon: '穆尔多',
};
const NPC_SPEAKERS: readonly NpcId[] = ['zhou', 'xiaoman', 'linlan', 'ahai'];
const NPC_SPEAKER_NAMES = ['老周', '小满', '林岚', '阿海'] as const;
const EVENT_SPEAKERS = ['电台', '系统广播', '哈蒙德', '老周', '小满', '林岚', '阿海'] as const;
const ALL_EVENT_TYPES = [
  'storm_front',
  'power_out',
  'fence_fault',
  'migration',
  'pack_hunt',
  'distress_call',
  'supply_drop',
  'radio_signal',
  'camp_attack',
] as const;

const REQUIRED_RADIO = [...RADIO_SEQUENCE_IDS];
const EXTRA_RADIO = ['char_intro_grant', 'char_intro_sattler', 'char_intro_malcolm', 'char_intro_muldoon', 'ch2_kids_other'];
const ALL_RADIO = [...REQUIRED_RADIO, ...EXTRA_RADIO];

const REQUIRED_LONGFORM_KEYS = [
  'prologue',
  'chapter:1',
  'chapter:2',
  'chapter:3',
  ...ARCHIVE_IDS.map((id) => `archive:${id}`),
  ...NODE_IDS,
  ...ENDING_KEYS,
];

/** Iconic film lines / catchphrases that must never be quoted verbatim. */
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

/** Old v1 framing that must not survive into v2 copy (design §11). */
const LEGACY_PHRASES: RegExp[] = [
  /恐龙不会死亡/,
  /全程非致命/,
  /无血腥/,
  /PG-13/,
  /无限检查点/,
  /单夜/,
  /旧 8 结局/,
  /旧 9 档案/,
  /旧 12 节点/,
  /旧 105/,
  /剪纸/,
  /丝网/,
];

const PLACEHOLDER = /待补|占位|placeholder|TODO|TBD|lorem ipsum|xxx/i;
const EXTERNAL_LINK = /https?:\/\/|www\./i;
const EXTREME_GORE = /肢解|虐杀|折磨|开膛|剖腹|内脏|脑浆|碎尸|剥皮|断肢/;
const CHILD_HARM: RegExp[] = [
  /(蒂姆|莱克斯|孩子|孩子们|孩子两名)[^。；\n]{0,14}(死亡|死了|身亡|遇难|丧生|尸体|重伤|受伤|流血|血迹|被咬|撕碎|吃掉)/,
  /(死亡|死了|身亡|遇难|丧生|尸体|重伤|受伤|流血|血迹|被咬|撕碎|吃掉)[^。；\n]{0,12}(蒂姆|莱克斯|孩子|孩子们)/,
];
const HERO_DEATH = /(格兰特|萨特勒|马尔科姆|穆尔多)[^。；\n]{0,10}(死亡|牺牲|遇难|丧生|身亡|尸体)/;
const NPC_DEATH = /(老周|小满|林岚|阿海|老陈)[^。；\n]{0,12}(死亡|牺牲|遇难|丧生|身亡|尸体|咽气|断气)/;

function endingOf(character: CharacterId, tier: EndingTier): EndingDef {
  const found = ENDINGS.find((e) => e.character === character && e.tier === tier);
  if (!found) throw new Error(`missing ending ${character}/${tier}`);
  return found;
}

function endingText(ending: EndingDef): string {
  return [ending.title, ending.subtitle, ending.quote, ...ending.body].join('\n');
}

function collectStrings(value: unknown, out: string[] = []): string[] {
  if (typeof value === 'string') out.push(value);
  else if (Array.isArray(value)) for (const item of value) collectStrings(item, out);
  else if (value && typeof value === 'object') for (const item of Object.values(value)) collectStrings(item, out);
  return out;
}

/** Every SCRIPT key referenced by a runtime consumer in this pack. */
function referencedScriptKeys(): Set<string> {
  const refs = new Set<string>();
  for (const seq of Object.values(RADIO)) for (const key of seq) refs.add(key);
  for (const npc of Object.values(NPCS)) {
    for (const key of [...npc.greeting, ...npc.idle]) refs.add(key);
    for (const offer of npc.questOffers ?? []) for (const key of offer.lines) refs.add(key);
    for (const lines of Object.values(npc.questActive ?? {})) for (const key of lines) refs.add(key);
    for (const lines of Object.values(npc.questDone ?? {})) for (const key of lines) refs.add(key);
  }
  for (const quest of SIDE_QUESTS) {
    for (const key of [...(quest.radioOffer ?? []), ...(quest.radioDone ?? [])]) refs.add(key);
  }
  for (const event of EVENTS) refs.add(event.textKey);
  return refs;
}

const LONGFORM_CLIPS: Array<{ key: string; speaker: string; text: string }> = [
  { key: PROLOGUE_COPY.voiceKey, speaker: '旁白', text: `${PROLOGUE_COPY.title}。${PROLOGUE_COPY.body.join('')}` },
  ...CHAPTER_IDS.map((id) => ({
    key: CHAPTER_COPY[id].voiceKey,
    speaker: '旁白',
    text: `${CHAPTER_COPY[id].title}。${CHAPTER_COPY[id].tagline}`,
  })),
  ...ARCHIVES.map((a) => ({ key: a.voiceKey, speaker: '旁白', text: `${a.title}。${a.source}。${a.body.join('')}` })),
  ...NODES.map((n) => ({ key: n.voiceKey, speaker: HERO_SHORT[n.character], text: n.completeText })),
  ...ENDINGS.map((e) => ({
    key: e.voiceKey,
    speaker: HERO_SHORT[e.character],
    text: `${e.title}。${e.quote}${e.body.join('')}`,
  })),
];

/* ================================ title copy =============================== */

describe('标题、声明、制作信息与序章', () => {
  it('标题中英文固定，tagline 简洁、点题风暴与围栏', () => {
    expect(TITLE_COPY.title).toBe('侏罗纪公园：失控之夜');
    expect(TITLE_COPY.enTitle).toBe('JURASSIC PARK: NIGHTFALL');
    expect(nonEmpty(TITLE_COPY.tagline)).toBe(true);
    expect(han(TITLE_COPY.tagline)).toBeGreaterThanOrEqual(10);
    expect(han(TITLE_COPY.tagline)).toBeLessThanOrEqual(30);
    expect(TITLE_COPY.tagline).toMatch(/风暴/);
    expect(TITLE_COPY.tagline).toMatch(/围栏|天亮/);
  });

  it('同人声明明确非商业、同人、无关与原创', () => {
    for (const word of ['非商业', '同人', '无关', '原创', '请勿用于商业用途']) {
      expect(TITLE_COPY.fanDisclaimer, `fanDisclaimer should contain ${word}`).toContain(word);
    }
  });

  it('16+ 写实提示写明可杀/血/死亡、无肢解虐杀，并保证孩子与同伴安全', () => {
    const w = TITLE_COPY.contentWarning;
    expect(w).toContain('16+');
    expect(w).toMatch(/写实|生存|惊悚/);
    expect(w).toMatch(/击伤|击毙|死亡|尸体/);
    expect(w).toMatch(/伤口|血迹|尸体/);
    expect(w).toMatch(/不含肢解|不含.*肢解/);
    expect(w).toMatch(/虐杀/);
    expect(w).toContain('孩子');
    expect(w).toContain('蒂姆');
    expect(w).toContain('莱克斯');
    expect(w).toContain('同伴');
    expect(w).toContain('不会死亡');
    expect(w).not.toMatch(/恐龙不会死亡/);
    expect(w).not.toMatch(/PG-13/);
  });

  it('AI 配音声明写明 Edge TTS、AI 合成、非真人、不模仿演员、本地打包', () => {
    const n = TITLE_COPY.aiVoiceNotice;
    expect(n).toMatch(/AI/);
    expect(n).toContain('Edge TTS');
    expect(n).toMatch(/非真人/);
    expect(n).toMatch(/不模仿/);
    expect(n).toMatch(/本地|离线/);
    expect(n).toMatch(/合成/);
  });

  it('制作信息覆盖各条线、含 AI 配音与特别说明，且全部非空', () => {
    expect(TITLE_COPY.credits.length).toBeGreaterThanOrEqual(8);
    const roles = TITLE_COPY.credits.map((c) => c.role).join('|');
    for (const expected of ['概念与设计', '程序与引擎', '关卡与地图', '写实美术', '原创音频', '叙事文本', '配音合成', '测试与验收', '特别说明']) {
      expect(roles, `credits should include ${expected}`).toContain(expected);
    }
    for (const credit of TITLE_COPY.credits) {
      expect(nonEmpty(credit.role)).toBe(true);
      expect(nonEmpty(credit.text)).toBe(true);
    }
    const special = TITLE_COPY.credits.find((c) => c.role === '特别说明')?.text ?? '';
    expect(special).toMatch(/AI|同人原创/);
    expect(special).toMatch(/不含电影|不含.*电影|不模仿/);
  });

  it('序章交代 1993-06-11、风暴、吉普/孩子、演示旁路、哈蒙德在码头安全屋与四人四线', () => {
    expect(PROLOGUE_COPY.title).toBe('风暴夜');
    expect(PROLOGUE_COPY.enTitle).toBe('THE STORM');
    expect(PROLOGUE_COPY.voiceKey).toBe('prologue');
    expect(PROLOGUE_COPY.body.length).toBeGreaterThanOrEqual(4);
    expect(PROLOGUE_COPY.body.length).toBeLessThanOrEqual(6);
    const text = PROLOGUE_COPY.body.join('\n');
    for (const word of ['1993 年 6 月 11 日', '努布拉岛', '海伦', '吉普', '孩子', '维护旁路', '霸王龙', '游客中心', '哈蒙德', '码头安全屋', '晨星号', '四个人']) {
      expect(text, `prologue should mention ${word}`).toContain(word);
    }
    const bodyHan = PROLOGUE_COPY.body.reduce((sum, p) => sum + han(p), 0);
    expect(bodyHan).toBeGreaterThanOrEqual(140);
    expect(bodyHan).toBeLessThanOrEqual(220);
    for (const p of PROLOGUE_COPY.body) {
      expect(nonEmpty(p)).toBe(true);
      expect(han(p)).toBeGreaterThanOrEqual(15);
    }
  });
});

/* ================================== cast =================================== */

describe('配音声部（cast.ts）', () => {
  it('12 个声部齐全：原 8 + 新 4；4 名 NPC 使用 2 个新模型 + 2 个新变体', () => {
    expect(SPEAKERS).toHaveLength(12);
    expect(Object.keys(CAST)).toHaveLength(12);
    for (const speaker of ['旁白', '哈蒙德', '格兰特', '萨特勒', '穆尔多', '马尔科姆', '电台', '系统广播', '老周', '小满', '林岚', '阿海'] as const) {
      expect(CAST[speaker], `CAST.${speaker}`).toBeDefined();
      expect(nonEmpty(CAST[speaker].voice)).toBe(true);
      expect(nonEmpty(CAST[speaker].note)).toBe(true);
    }
    expect(CAST['小满'].voice).toContain('Xiaobei');
    expect(CAST['林岚'].voice).toContain('HsiaoYu');
    expect(CAST['老周'].voice).toContain('Yunyang');
    expect(CAST['阿海'].voice).toContain('Yunjian');
    expect(CAST['小满'].note).toMatch(/新/);
    expect(CAST['林岚'].note).toMatch(/新/);
  });
});

/* ================================ characters =============================== */

describe('角色文案（4 人）', () => {
  it('恰好 4 人，bio 与 quote 非空且各具主题（脚印/救人/风险真相/猎场）', () => {
    expect(Object.keys(CHARACTER_COPY).sort()).toEqual([...CHARACTER_IDS].sort());
    for (const id of CHARACTER_IDS) {
      const copy = CHARACTER_COPY[id];
      expect(copy.id).toBe(id);
      expect(nonEmpty(copy.bio)).toBe(true);
      expect(nonEmpty(copy.quote)).toBe(true);
      expect(copy.quote.startsWith('“') && copy.quote.endsWith('”'), `${id} quote should be wrapped in “”`).toBe(true);
      expect(han(copy.bio)).toBeGreaterThanOrEqual(70);
      expect(han(copy.bio)).toBeLessThanOrEqual(130);
      expect(han(copy.quote)).toBeGreaterThanOrEqual(14);
      expect(han(copy.quote)).toBeLessThanOrEqual(45);
    }
    expect(new Set(CHARACTER_IDS.map((id) => CHARACTER_COPY[id].bio)).size).toBe(4);
    expect(new Set(CHARACTER_IDS.map((id) => CHARACTER_COPY[id].quote)).size).toBe(4);
    expect(CHARACTER_COPY.grant.bio).toMatch(/脚印|孩子/);
    expect(CHARACTER_COPY.sattler.bio).toMatch(/急救|医疗|伤口|伤员/);
    expect(CHARACTER_COPY.malcolm.bio).toMatch(/风险|曲线|记录|证据|混沌/);
    expect(CHARACTER_COPY.muldoon.bio).toMatch(/围栏|猎场|猎手/);
  });
});

/* ================================= chapters ================================ */

describe('章节卡与主线目标', () => {
  it('三章标题/英文副标/tagline/voiceKey 唯一且点题（围栏之外/闭园之后/破晓之前）', () => {
    expect(Object.keys(CHAPTER_COPY).map(Number).sort()).toEqual([...CHAPTER_IDS].sort());
    expect(CHAPTER_COPY[1].title).toBe('围栏之外');
    expect(CHAPTER_COPY[2].title).toBe('闭园之后');
    expect(CHAPTER_COPY[3].title).toBe('破晓之前');
    expect(CHAPTER_COPY[1].enTitle).toBe('BEYOND THE FENCE');
    expect(CHAPTER_COPY[2].enTitle).toBe('AFTER HOURS');
    expect(CHAPTER_COPY[3].enTitle).toBe('BEFORE DAWN');
    for (const id of CHAPTER_IDS) {
      expect(CHAPTER_COPY[id].voiceKey).toBe(`chapter:${id}`);
      expect(nonEmpty(CHAPTER_COPY[id].tagline)).toBe(true);
      expect(han(CHAPTER_COPY[id].tagline)).toBeGreaterThanOrEqual(10);
      expect(han(CHAPTER_COPY[id].tagline)).toBeLessThanOrEqual(28);
    }
    expect(new Set(CHAPTER_IDS.map((id) => CHAPTER_COPY[id].title)).size).toBe(3);
    expect(new Set(CHAPTER_IDS.map((id) => CHAPTER_COPY[id].enTitle)).size).toBe(3);
    expect(new Set(CHAPTER_IDS.map((id) => CHAPTER_COPY[id].tagline)).size).toBe(3);
    expect(CHAPTER_COPY[1].tagline).toMatch(/风暴|围栏/);
    expect(CHAPTER_COPY[2].tagline).toMatch(/灯|楼|出口/);
    expect(CHAPTER_COPY[3].tagline).toMatch(/猎手|船|破晓|黎明/);
  });

  it('主线目标步骤与 MAIN_INTERACTABLES 顺序一致（4/4/5 步），文案非空', () => {
    for (const chapter of CHAPTER_IDS) {
      const steps = MAIN_OBJECTIVES[chapter].steps;
      expect(steps.map((s) => s.id)).toEqual(MAIN_INTERACTABLES[chapter]);
      expect(steps.length).toBeGreaterThanOrEqual(4);
      for (const step of steps) {
        expect(nonEmpty(step.title), `main objective title ${step.id}`).toBe(true);
        expect(nonEmpty(step.detail), `main objective detail ${step.id}`).toBe(true);
        expect(han(step.detail)).toBeGreaterThanOrEqual(12);
      }
    }
    expect(MAIN_OBJECTIVES[3].steps).toHaveLength(5);
  });
});

/* ================================= archives ================================ */

describe('核心档案（9 份，3 份/章）', () => {
  it('ID、章节、voiceKey、数量严格对齐 ARCHIVE_IDS', () => {
    expect(ARCHIVES).toHaveLength(9);
    expect(ARCHIVES.map((a) => a.id).sort()).toEqual([...ARCHIVE_IDS].sort());
    for (const archive of ARCHIVES) {
      expect(archive.chapter).toBe(Number(archive.id.slice(2, 3)));
      expect(archive.voiceKey).toBe(`archive:${archive.id}`);
      expect(nonEmpty(archive.title)).toBe(true);
      expect(nonEmpty(archive.source)).toBe(true);
      expect(archive.body.length).toBeGreaterThanOrEqual(3);
      expect(archive.body.length).toBeLessThanOrEqual(5);
      for (const p of archive.body) expect(nonEmpty(p)).toBe(true);
      const bodyHan = archive.body.reduce((sum, p) => sum + han(p), 0);
      expect(bodyHan, `${archive.id} body Han`).toBeGreaterThanOrEqual(180);
      expect(bodyHan, `${archive.id} body Han`).toBeLessThanOrEqual(270);
    }
    expect(new Set(ARCHIVES.map((a) => a.title)).size).toBe(9);
    expect(new Set(ARCHIVES.map((a) => a.source)).size).toBe(9);
  });

  it('来源/内容与 v2 埋点一致：吉普残骸/护林站/维护站/大厅/实验室/控制室/维护场/码头/广播塔', () => {
    const expected: Record<string, RegExp> = {
      'ch1-1': /吉普.*残骸|残骸/,
      'ch1-2': /护林站/,
      'ch1-3': /维护站/,
      'ch2-1': /大厅/,
      'ch2-2': /实验室/,
      'ch2-3': /控制室/,
      'ch3-1': /维护场/,
      'ch3-2': /码头/,
      'ch3-3': /广播塔/,
    };
    for (const archive of ARCHIVES) {
      expect(archive.source, `${archive.id} source`).toMatch(expected[archive.id]);
    }
    expect(ARCHIVES.find((a) => a.id === 'ch1-1')?.body.join('')).toMatch(/演示模式|旁路/);
    expect(ARCHIVES.find((a) => a.id === 'ch1-2')?.body.join('')).toMatch(/老秦/);
    expect(ARCHIVES.find((a) => a.id === 'ch2-3')?.body.join('')).toMatch(/17:12|演示|静音/);
    expect(ARCHIVES.find((a) => a.id === 'ch3-2')?.body.join('')).toMatch(/05:40/);
    expect(ARCHIVES.find((a) => a.id === 'ch3-3')?.body.join('')).toMatch(/演示模式|工单/);
  });

  it('档案补完 v2 真相链：演示模式、旁路工单 OPS-0611-07、韦伯、老秦与去年 8 月 14 日', () => {
    const archiveText = ARCHIVES.map((a) => `${a.title}\n${a.source}\n${a.body.join('\n')}`).join('\n');
    for (const word of ['演示模式', '维护旁路', '韦伯', '老秦', '去年 8 月 14 日', 'OPS-0611-07']) {
      expect(archiveText, `archives should mention ${word}`).toContain(word);
    }
    expect(archiveText).toMatch(/静音/);
    expect(archiveText).toMatch(/蒂姆|莱克斯/);
    expect(archiveText).toMatch(/老陈/);
    expect(archiveText).toMatch(/林岚/);
    expect(archiveText).toMatch(/阿海/);
  });
});

/* =================================== logs ================================== */

describe('可选探索日志（6 条，纯文本不配音）', () => {
  it('ID/章节/数量对齐 LOG_IDS，标题对应 观察哨/巢穴/厨房/档案室/诱饵站/码头', () => {
    expect(LOGS).toHaveLength(6);
    expect(LOGS.map((l) => l.id).sort()).toEqual([...LOG_IDS].sort());
    const titleHints: Record<string, RegExp> = {
      'log:ch1:1': /观察哨/,
      'log:ch1:2': /巢穴/,
      'log:ch2:1': /厨房/,
      'log:ch2:2': /档案室/,
      'log:ch3:1': /诱饵站/,
      'log:ch3:2': /码头/,
    };
    for (const log of LOGS) {
      expect(log.chapter).toBe(Number(log.id.slice(6, 7)));
      expect(nonEmpty(log.title)).toBe(true);
      expect(log.title, `${log.id} title`).toMatch(titleHints[log.id]);
      expect(log.body.length).toBeGreaterThanOrEqual(2);
      expect(log.body.length).toBeLessThanOrEqual(4);
      for (const p of log.body) expect(nonEmpty(p)).toBe(true);
      const bodyHan = log.body.reduce((sum, p) => sum + han(p), 0);
      expect(bodyHan, `${log.id} body Han`).toBeGreaterThanOrEqual(80);
      expect(bodyHan, `${log.id} body Han`).toBeLessThanOrEqual(170);
    }
    expect(new Set(LOGS.map((l) => l.title)).size).toBe(6);
  });

  it('日志补充探索叙事与人物：老秦的哨位、迅猛龙巢、厨房便签、档案室抽借单、诱饵站交接、码头救生衣', () => {
    const text = LOGS.map((l) => `${l.title}\n${l.body.join('\n')}`).join('\n');
    for (const word of ['老秦', '老陈', '蒂姆', '莱克斯', '韦伯', '晨星号', '阿海', '救生衣']) {
      expect(text, `logs should mention ${word}`).toContain(word);
    }
    expect(text).toMatch(/老秦的哨位|老秦/);
  });
});

/* ================================== nodes ================================== */

describe('专属节点（4 人 × 3 章 = 12 个）', () => {
  it('ID/角色/章节/voiceKey 对齐 NODE_IDS，标题与文案唯一非空', () => {
    expect(NODES).toHaveLength(12);
    expect(NODES.map((n) => n.id).sort()).toEqual([...NODE_IDS].sort());
    expect(PERSONAL_NODES).toBe(NODES);
    for (const node of NODES) {
      expect(node.voiceKey).toBe(node.id);
      expect(node.id).toBe(`node:${node.character}:${node.chapter}`);
      expect(nonEmpty(node.title)).toBe(true);
      expect(nonEmpty(node.prompt)).toBe(true);
      expect(nonEmpty(node.completeText)).toBe(true);
      expect(han(node.prompt)).toBeGreaterThanOrEqual(5);
      expect(han(node.prompt)).toBeLessThanOrEqual(30);
      expect(han(node.completeText)).toBeGreaterThanOrEqual(70);
      expect(han(node.completeText)).toBeLessThanOrEqual(140);
    }
    expect(new Set(NODES.map((n) => n.title)).size).toBe(12);
    for (const character of CHARACTER_IDS) {
      expect(NODES.filter((n) => n.character === character).map((n) => n.chapter)).toEqual([1, 2, 3]);
    }
  });

  it('节点与 V2_DESIGN 冻结交互点一致（含道具/地点/人物关键词）', () => {
    const checks: Array<[string, RegExp[]]> = [
      ['node:grant:1', [/脚印/, /吉普|栈道/, /游客中心/]],
      ['node:grant:2', [/储藏室/, /蒂姆/, /莱克斯/, /汤勺|冰淇淋/]],
      ['node:grant:3', [/码头|船舱/, /蒂姆/, /莱克斯/, /名单/]],
      ['node:sattler:1', [/小满/, /饲料槽|腿/, /绷带/, /三角龙|阿角/]],
      ['node:sattler:2', [/老陈/, /夹板|止血/, /工伤/]],
      ['node:sattler:3', [/码头/, /老陈/, /跳板/, /药箱/]],
      ['node:malcolm:1', [/记录仪/, /吉普|后座/, /17:05|旁路/]],
      ['node:malcolm:2', [/3 号机|控制室/, /原始记录|工单/, /韦伯/, /演示模式|旁路/]],
      ['node:malcolm:3', [/广播塔/, /播音|广播/, /八月十四日|真相/]],
      ['node:muldoon:1', [/围栏门/, /电闸/, /旁路/, /铅封/]],
      ['node:muldoon:2', [/厨房/, /迅猛龙/, /钢齿|陷阱|灶台/]],
      ['node:muldoon:3', [/诱饵站/, /捕兽夹|陷阱/, /码头/]],
    ];
    for (const [id, patterns] of checks) {
      const node = NODES.find((n) => n.id === id);
      if (!node) throw new Error(`missing node ${id}`);
      const text = `${node.title}\n${node.prompt}\n${node.completeText}`;
      for (const pattern of patterns) {
        expect(text, `${id} should match ${pattern}`).toMatch(pattern);
      }
    }
    // Grant's chapter-2 node is the pantry; chapter-3 confirms boarding at the dock.
    expect(NODES.find((n) => n.id === 'node:grant:2')?.prompt).toContain('储藏室');
    expect(NODES.find((n) => n.id === 'node:grant:3')?.prompt).toContain('登船');
    // Malcolm and Muldoon must not be placed in a security room (v2: shed/control room/tower/lure).
    expect(NODES.find((n) => n.id === 'node:malcolm:1')?.prompt).not.toContain('安保室');
    expect(NODES.find((n) => n.id === 'node:muldoon:1')?.prompt).not.toContain('安保室');
  });

  it('节点文本无死亡/血腥、无占位词与外链，孩子不被伤害', () => {
    for (const node of NODES) {
      const text = `${node.title}\n${node.prompt}\n${node.completeText}`;
      expect(text).not.toMatch(PLACEHOLDER);
      expect(text).not.toMatch(EXTERNAL_LINK);
      expect(text).not.toMatch(EXTREME_GORE);
      for (const harm of CHILD_HARM) expect(text, `${node.id} child harm`).not.toMatch(harm);
    }
  });
});

/* ================================= endings ================================= */

describe('结局（4 角色 × 2 档 = 8 篇，含统计附记）', () => {
  it('8 个组合与 voiceKey 对齐 ENDING_KEYS；标题/副题/引语全局唯一', () => {
    expect(ENDINGS).toHaveLength(8);
    expect(ENDINGS.map((e) => e.voiceKey).sort()).toEqual([...ENDING_KEYS].sort());
    for (const ending of ENDINGS) {
      expect(ending.voiceKey).toBe(`ending:${ending.character}:${ending.tier}`);
    }
    expect(new Set(ENDINGS.map((e) => e.title)).size).toBe(8);
    expect(new Set(ENDINGS.map((e) => e.subtitle)).size).toBe(8);
    expect(new Set(ENDINGS.map((e) => e.quote)).size).toBe(8);
    expect(new Set(ENDINGS.map((e) => endingText(e))).size).toBe(8);
  });

  it('每篇 3–4 段、标题/副题/引语完整，正文 180–360 字，引语 ≤45 字', () => {
    for (const ending of ENDINGS) {
      const label = `${ending.character}/${ending.tier}`;
      expect(nonEmpty(ending.title), `${label} title`).toBe(true);
      expect(han(ending.title), `${label} title len`).toBeGreaterThanOrEqual(3);
      expect(han(ending.title), `${label} title len`).toBeLessThanOrEqual(12);
      expect(nonEmpty(ending.subtitle), `${label} subtitle`).toBe(true);
      expect(han(ending.subtitle), `${label} subtitle len`).toBeGreaterThanOrEqual(10);
      expect(han(ending.subtitle), `${label} subtitle len`).toBeLessThanOrEqual(24);
      expect(nonEmpty(ending.quote), `${label} quote`).toBe(true);
      expect(ending.quote.startsWith('“') && ending.quote.endsWith('”'), `${label} quote wrapped`).toBe(true);
      expect(han(ending.quote), `${label} quote len`).toBeGreaterThanOrEqual(12);
      expect(han(ending.quote), `${label} quote len`).toBeLessThanOrEqual(40);
      expect(ending.body.length, `${label} paragraphs`).toBeGreaterThanOrEqual(3);
      expect(ending.body.length, `${label} paragraphs`).toBeLessThanOrEqual(4);
      for (const p of ending.body) {
        expect(nonEmpty(p), `${label} paragraph`).toBe(true);
        expect(han(p), `${label} paragraph len`).toBeGreaterThanOrEqual(20);
      }
      const bodyHan = ending.body.reduce((sum, p) => sum + han(p), 0);
      expect(bodyHan, `${label} body Han`).toBeGreaterThanOrEqual(180);
      expect(bodyHan, `${label} body Han`).toBeLessThanOrEqual(360);
    }
  });

  it('dawn 收束三条专属线（格兰特-孩子/脚印/汤勺；萨特勒-小满/老陈/药箱；马尔科姆-记录仪/工单/播音；穆尔多-电闸/厨房/陷阱）', () => {
    const closure: Record<CharacterId, RegExp[]> = {
      grant: [/脚印|拓片/, /汤勺|储藏室/, /蒂姆/, /莱克斯/, /船|甲板/],
      sattler: [/小满/, /老陈/, /药箱/, /跳板|晨光/],
      malcolm: [/记录仪/, /工单|原始记录|3 号机/, /播音|广播/, /天已经亮|天快亮|黎明|天亮/],
      muldoon: [/电闸/, /厨房/, /陷阱/, /徽章|最后一班岗|猎场/],
    };
    for (const character of CHARACTER_IDS) {
      const dawn = endingOf(character, 'dawn');
      const text = endingText(dawn);
      for (const pattern of closure[character]) {
        expect(text, `${character}/dawn should match ${pattern}`).toMatch(pattern);
      }
      expect(text).toMatch(/黎明|天亮|天已经亮|天快亮|晨光|灰白|天边|破晓/);
      expect(text).toMatch(/晨星号|船|甲板|跳板/);
      expect(text).toMatch(/孩子|蒂姆|莱克斯/);
    }
  });

  it('survivor 不写死漏哪一步：不含本角色节点标题、不断言具体节点完成/未完成、不出现“三件事全做完”', () => {
    const forbidden: Record<CharacterId, RegExp[]> = {
      grant: [/找到了/, /脚印/, /背包/, /储藏室/, /救出/, /登船/],
      sattler: [/小满/, /三角龙/, /血清/, /医疗室/, /缝合|清创/],
      malcolm: [/记录仪/, /3 号机/, /控制室/, /播音/, /广播塔/],
      muldoon: [/电闸/, /厨房/, /诱饵/, /断后/],
    };
    for (const character of CHARACTER_IDS) {
      const survivor = endingOf(character, 'survivor');
      const text = endingText(survivor);
      for (const node of NODES.filter((n) => n.character === character)) {
        expect(text, `${character}/survivor must not name node title "${node.title}"`).not.toContain(node.title);
      }
      for (const pattern of forbidden[character]) {
        expect(text, `${character}/survivor must not assert step: ${pattern}`).not.toMatch(pattern);
      }
      expect(text).not.toMatch(/三件事[^。，]{0,8}(都|全部)[^。，]{0,6}(做完|完成|画上勾|搞定)/);
    }
  });

  it('survivor 遗憾但克制，且明确孩子与同伴平安；四线并行（提及他人/哈蒙德）', () => {
    const safety = /平安|安全|都在|一个不少|一个都没少|上了船|人都上来了|先上了船|睡得|缠着|围着/;
    const regret = /没能|缺|留在|没做完|没能做完/;
    for (const character of CHARACTER_IDS) {
      const survivor = endingOf(character, 'survivor');
      const text = endingText(survivor);
      const body = survivor.body.join('\n');
      expect(body, `${character}/survivor safety`).toMatch(safety);
      expect(body, `${character}/survivor regret`).toMatch(regret);
      expect(survivor.subtitle, `${character}/survivor subtitle tone`).toMatch(/没能|未|缺|留在|留下|账|来不及|不够|空/);
      expect(body).toMatch(/孩子|蒂姆|莱克斯/);
      expect(body).toMatch(/平安|安全|都在|一个不少|一个都没少|上了船|先上了船|睡得|人都上来了|缠着|围着/);
      const others = CHARACTER_IDS.filter((id) => id !== character).map((id) => HERO_SHORT[id]);
      expect(others.some((n) => text.includes(n)) || text.includes('哈蒙德'), `${character}/survivor should mention another character or Hammond`).toBe(true);
    }
  });

  it('每篇结局都提及他人、孩子与船，且无死亡/血腥/孩子伤害/电影台词/占位/外链', () => {
    for (const ending of ENDINGS) {
      const text = endingText(ending);
      const label = `${ending.character}/${ending.tier}`;
      expect(text, `${label} kids`).toMatch(/孩子|蒂姆|莱克斯/);
      expect(text, `${label} boat`).toMatch(/船|甲板|跳板|码头|晨星号/);
      const others = CHARACTER_IDS.filter((id) => id !== ending.character).map((id) => HERO_SHORT[id]);
      expect(others.some((n) => text.includes(n)) || text.includes('哈蒙德'), `${label} others`).toBe(true);
      expect(text, `${label} death claim`).not.toMatch(/(?<!不会)死亡|牺牲|遇难|丧生|身亡|尸体/);
      expect(text, `${label} gore`).not.toMatch(EXTREME_GORE);
      for (const harm of CHILD_HARM) expect(text, `${label} child harm ${harm}`).not.toMatch(harm);
      expect(text).not.toMatch(HERO_DEATH);
      for (const quote of FILM_QUOTES) expect(text, `${label} film quote ${quote}`).not.toMatch(quote);
      expect(text).not.toMatch(PLACEHOLDER);
      expect(text).not.toMatch(EXTERNAL_LINK);
    }
  });

  it('epilogue 四段齐全（hunt/mercy/rescue/loss），32 段全部唯一，长度 30–90 字，语义与对应统计一致', () => {
    const allEpilogues: string[] = [];
    for (const ending of ENDINGS) {
      const label = `${ending.character}/${ending.tier}`;
      for (const key of ['hunt', 'mercy', 'rescue', 'loss'] as const) {
        const text = ending.epilogue[key];
        expect(nonEmpty(text), `${label}.${key}`).toBe(true);
        expect(han(text), `${label}.${key} len`).toBeGreaterThanOrEqual(30);
        expect(han(text), `${label}.${key} len`).toBeLessThanOrEqual(90);
        allEpilogues.push(text);
      }
      // hunt = 3+ kills: lethal, restrained, no gore/extreme words
      expect(ending.epilogue.hunt, `${label} hunt`).toMatch(/击杀|杀|击毙|击倒|枪下|扣下扳机|开枪|子弹|倒下/);
      expect(ending.epilogue.hunt).not.toMatch(EXTREME_GORE);
      // mercy = 0 kills: non-lethal tools / zero-kill count
      expect(ending.epilogue.mercy, `${label} mercy`).toMatch(/零|几乎没|没让|不杀|麻醉|电击|陷阱|诱饵|围栏/);
      // rescue = 3+ NPCs rescued
      expect(ending.epilogue.rescue, `${label} rescue`).toMatch(/带出来|上了船|救|位置|都在|上船/);
      expect(ending.epilogue.rescue).toMatch(/药箱|平板|缆绳|守|甲板|船/);
      // loss = any NPC left/missing or quest failed/missed — no death claim, no gore
      expect(ending.epilogue.loss, `${label} loss`).toMatch(/没能上船|留在|失联|隔在|空|名单/);
      expect(ending.epilogue.loss, `${label} loss death`).not.toMatch(/(?<!不会)死亡|牺牲|遇难|丧生|身亡|尸体/);
      expect(ending.epilogue.loss).not.toMatch(NPC_DEATH);
      expect(ending.epilogue.loss).not.toMatch(EXTREME_GORE);
    }
    expect(allEpilogues).toHaveLength(32);
    expect(new Set(allEpilogues).size).toBe(32);
  });

  it('dawn 与 survivor 主题/标题/副题/引语不同，且 survivor 副题带遗憾克制基调', () => {
    for (const character of CHARACTER_IDS) {
      const dawn = endingOf(character, 'dawn');
      const survivor = endingOf(character, 'survivor');
      expect(dawn.title).not.toBe(survivor.title);
      expect(dawn.subtitle).not.toBe(survivor.subtitle);
      expect(dawn.quote).not.toBe(survivor.quote);
      expect(endingText(dawn)).not.toBe(endingText(survivor));
      expect(survivor.subtitle).toMatch(/没能|未|缺|留在|留下|账|来不及|不够|空/);
    }
  });
});

/* =================================== NPCs ================================== */

describe('NPC（4 人：老周/小满/林岚/阿海）', () => {
  it('4 名 NPC 齐全，章节/救援支线与 ids.ts 一致，外观符合设计稿', () => {
    expect(Object.keys(NPCS).sort()).toEqual([...NPC_IDS].sort());
    for (const id of NPC_IDS) {
      const npc = NPCS[id];
      expect(npc.id).toBe(id);
      expect(npc.chapter).toBe(NPC_CHAPTER[id]);
      expect(npc.rescueQuest).toBe(NPC_RESCUE_QUEST[id]);
      expect(nonEmpty(npc.name)).toBe(true);
      expect(nonEmpty(npc.role)).toBe(true);
      expect(nonEmpty(npc.bio)).toBe(true);
      expect(nonEmpty(npc.appearance)).toBe(true);
      expect(nonEmpty(npc.bonus)).toBe(true);
      expect(han(npc.bio)).toBeGreaterThanOrEqual(60);
      expect(han(npc.bio)).toBeLessThanOrEqual(140);
      expect(han(npc.bonus)).toBeGreaterThanOrEqual(15);
    }
    expect(NPCS.zhou.appearance).toMatch(/雨衣/);
    expect(NPCS.zhou.appearance).toMatch(/帽/);
    expect(NPCS.zhou.appearance).toMatch(/胡茬/);
    expect(NPCS.xiaoman.appearance).toMatch(/马尾/);
    expect(NPCS.xiaoman.appearance).toMatch(/急救包/);
    expect(NPCS.linlan.appearance).toMatch(/眼镜/);
    expect(NPCS.linlan.appearance).toMatch(/平板/);
    expect(NPCS.ahai.appearance).toMatch(/油污/);
    expect(NPCS.ahai.appearance).toMatch(/毛线帽/);
    expect(NPCS.ahai.appearance).toMatch(/络腮胡/);
    for (const id of NPC_IDS) expect(NPCS[id].name).toBe(NPC_SPEAKER_NAMES[NPC_SPEAKERS.indexOf(id)]);
  });

  it('每位 NPC 的 greeting/idle/offer/active/done 齐全，key 命名带章节与 NPC 前缀', () => {
    for (const id of NPC_IDS) {
      const npc = NPCS[id];
      const prefix = `ch${npc.chapter}_${id}_`;
      expect(npc.greeting.length).toBeGreaterThanOrEqual(2);
      expect(npc.idle.length).toBeGreaterThanOrEqual(1);
      const quests = SIDE_QUESTS.filter((q) => q.giver === id);
      const inPerson = quests.filter((q) => q.offerMode === 'npc');
      expect(npc.questOffers?.length ?? 0).toBe(inPerson.length);
      for (const offer of npc.questOffers ?? []) {
        expect(offer.lines.length).toBeGreaterThanOrEqual(2);
        expect(nonEmpty(offer.acceptLabel)).toBe(true);
        expect(nonEmpty(offer.declineLabel)).toBe(true);
        for (const key of offer.lines) expect(key.startsWith(prefix), `${key} prefix`).toBe(true);
      }
      for (const key of [...npc.greeting, ...npc.idle]) {
        expect(key.startsWith(prefix), `${key} prefix`).toBe(true);
      }
      for (const q of inPerson) {
        expect(npc.questActive?.[q.id]?.length ?? 0, `${id} active ${q.id}`).toBeGreaterThanOrEqual(1);
        expect(npc.questDone?.[q.id]?.length ?? 0, `${id} done ${q.id}`).toBeGreaterThanOrEqual(2);
        for (const key of [...(npc.questActive?.[q.id] ?? []), ...(npc.questDone?.[q.id] ?? [])]) {
          expect(key.startsWith(prefix), `${key} prefix`).toBe(true);
          expect(key).toContain(`_${q.id.slice(-2)}`);
        }
      }
      for (const qid of Object.keys(npc.questActive ?? {})) {
        expect(quests.map((q) => q.id), `${id} active quest ${qid}`).toContain(qid);
      }
      for (const qid of Object.keys(npc.questDone ?? {})) {
        expect(quests.map((q) => q.id), `${id} done quest ${qid}`).toContain(qid);
      }
      // every NPC gets a completion line for their rescue quest
      expect(npc.questDone?.[npc.rescueQuest]?.length ?? 0).toBeGreaterThanOrEqual(2);
    }
  });

  it('NPC 全部台词由对应声线发声、为 clean（radio:false, group:npc），且引用有效', () => {
    for (const id of NPC_IDS) {
      const npc = NPCS[id];
      const keys = [
        ...npc.greeting,
        ...npc.idle,
        ...(npc.questOffers ?? []).flatMap((o) => o.lines),
        ...Object.values(npc.questActive ?? {}).flat(),
        ...Object.values(npc.questDone ?? {}).flat(),
      ];
      expect(new Set(keys).size).toBe(keys.length);
      for (const key of keys) {
        const entry = SCRIPT[key];
        expect(entry, `${id} line ${key}`).toBeDefined();
        expect(entry.speaker, `${key} speaker`).toBe(npc.name);
        expect(entry.group).toBe('npc');
        expect(entry.radio).toBe(false);
        expect(han(entry.text)).toBeGreaterThanOrEqual(10);
        expect(han(entry.text)).toBeLessThanOrEqual(42);
      }
    }
  });
});

/* ================================ side quests =============================== */

describe('支线（9 条，精确使用 QUEST_TARGETS）', () => {
  const validBlueprintIds = new Set(RECIPES.map((r) => r.blueprintId).filter((v): v is string => Boolean(v)));

  it('9 条支线 ID 与 SIDE_QUEST_IDS 一致，章节/giver 对应，标题/摘要唯一非空', () => {
    expect(SIDE_QUESTS).toHaveLength(9);
    expect(SIDE_QUESTS.map((q) => q.id).sort()).toEqual([...SIDE_QUEST_IDS].sort());
    for (const quest of SIDE_QUESTS) {
      expect(quest.chapter).toBe(Number(quest.id.slice(5, 6)));
      // sq-ch3-03 is Lin Lan's chapter-2 quest, offered remotely by radio in chapter 3.
      if (quest.id === 'sq-ch3-03') {
        expect(quest.giver).toBe('linlan');
        expect(quest.chapter).toBe(3);
      } else {
        expect(NPC_CHAPTER[quest.giver]).toBe(quest.chapter);
      }
      expect(nonEmpty(quest.title)).toBe(true);
      expect(nonEmpty(quest.summary)).toBe(true);
      expect(han(quest.summary)).toBeGreaterThanOrEqual(15);
    }
    expect(new Set(SIDE_QUESTS.map((q) => q.title)).size).toBe(9);
  });

  it('每条支线步骤与 QUEST_TARGETS 的目标和顺序完全一致（3–5 步），步骤文本/kind 合法', () => {
    for (const quest of SIDE_QUESTS) {
      const expected = QUEST_TARGETS[quest.id];
      expect(expected, `QUEST_TARGETS.${quest.id}`).toBeDefined();
      expect(quest.steps.map((s) => s.target), `${quest.id} targets`).toEqual(expected);
      expect(quest.steps.length).toBeGreaterThanOrEqual(3);
      expect(quest.steps.length).toBeLessThanOrEqual(5);
      expect(quest.steps.map((s) => s.id)).toEqual(expected);
      for (const step of quest.steps) {
        expect(nonEmpty(step.text), `${quest.id} step ${step.id} text`).toBe(true);
        expect(['interact', 'talk', 'collect', 'kill']).toContain(step.kind);
        if (step.target.startsWith('talk:')) {
          expect(step.kind).toBe('talk');
          expect(NPC_IDS).toContain(step.target.slice(5) as NpcId);
        } else {
          expect(step.target.startsWith('sq:')).toBe(true);
          expect(step.kind).not.toBe('talk');
        }
      }
      const talks = quest.steps.filter((s) => s.kind === 'talk');
      expect(talks.length).toBeLessThanOrEqual(1);
    }
  });

  it('奖励只使用合法 ID（材料/弹药/物品/武器/配方/日志）且每条非空；不会奖励已拥有的非法物品', () => {
    for (const quest of SIDE_QUESTS) {
      const r = quest.rewards;
      expect(Object.keys(r).length, `${quest.id} rewards`).toBeGreaterThan(0);
      for (const key of Object.keys(r.materials ?? {})) expect(MATERIAL_IDS).toContain(key);
      for (const key of Object.keys(r.ammo ?? {})) expect(AMMO_IDS).toContain(key);
      for (const key of Object.keys(r.items ?? {})) expect(CONSUMABLE_IDS).toContain(key);
      for (const w of r.weapons ?? []) expect(WEAPON_IDS).toContain(w);
      for (const b of r.blueprints ?? []) expect(validBlueprintIds.has(b), `${quest.id} blueprint ${b}`).toBe(true);
      for (const l of r.logs ?? []) expect(LOG_IDS).toContain(l);
      for (const value of [...Object.values(r.materials ?? {}), ...Object.values(r.ammo ?? {}), ...Object.values(r.items ?? {})]) {
        expect(value).toBeGreaterThan(0);
      }
      expect(WEAPONS.pistol).toBeDefined();
      expect(AMMO.ammo_pistol).toBeDefined();
      expect(MATERIALS.metal).toBeDefined();
      expect(CONSUMABLES.medkit).toBeDefined();
    }
  });

  it('救援支线与 NPC_RESCUE_QUEST 一一对应（4 条救援支线：zhou/xiaoman/linlan/ahai）', () => {
    const rescueQuests = SIDE_QUESTS.filter((q) => q.rescueNpc);
    expect(rescueQuests).toHaveLength(4);
    for (const npc of NPC_IDS) {
      const expectedQuest = NPC_RESCUE_QUEST[npc];
      const quest = SIDE_QUESTS.find((q) => q.id === expectedQuest);
      expect(quest, `${npc} rescue quest ${expectedQuest}`).toBeDefined();
      expect(quest?.rescueNpc).toBe(npc);
      expect(NPCS[npc].rescueQuest).toBe(expectedQuest);
    }
    const nonRescue = SIDE_QUESTS.filter((q) => !q.rescueNpc).map((q) => q.id).sort();
    expect(nonRescue).toEqual(['sq-ch1-03', 'sq-ch2-02', 'sq-ch2-03', 'sq-ch3-02', 'sq-ch3-03']);
  });

  it('sq-ch3-03 为林岚无线电自动发布，radioOffer/radioDone 与 RADIO 序列一致；其余 8 条为 NPC 当面发布', () => {
    for (const quest of SIDE_QUESTS) {
      if (quest.id === 'sq-ch3-03') {
        expect(quest.offerMode).toBe('radio-auto');
        expect(quest.giver).toBe('linlan');
        expect(quest.rescueNpc).toBeUndefined();
        expect(quest.radioOffer).toEqual(RADIO.sq_ch3_03_offer);
        expect(quest.radioDone).toEqual(RADIO.sq_ch3_03_done);
        expect(quest.radioOffer?.length ?? 0).toBeGreaterThanOrEqual(2);
        expect(quest.radioDone?.length ?? 0).toBeGreaterThanOrEqual(2);
        expect(quest.steps.every((s) => s.kind !== 'talk')).toBe(true);
        expect(NPCS.linlan.questOffers?.some((o) => o.questId === 'sq-ch3-03')).toBeFalsy();
      } else {
        expect(quest.offerMode).toBe('npc');
        expect(NPCS[quest.giver].questOffers?.some((o) => o.questId === quest.id), `${quest.id} offer`).toBe(true);
        expect(quest.radioOffer).toBeUndefined();
        expect(quest.radioDone).toBeUndefined();
      }
    }
  });
});

/* ================================== events ================================= */

describe('动态事件（每章 8 个，共 24 个）', () => {
  it('每章 6–8 个（实际 8 个）、类型多样（每章 8 种不同 EventType），ID/标题唯一', () => {
    expect(EVENTS).toHaveLength(24);
    expect(new Set(EVENTS.map((e) => e.id)).size).toBe(24);
    expect(new Set(EVENTS.map((e) => e.title)).size).toBe(24);
    for (const chapter of CHAPTER_IDS) {
      const list = EVENTS.filter((e) => e.chapter === chapter);
      expect(list.length, `chapter ${chapter} events`).toBeGreaterThanOrEqual(6);
      expect(list.length, `chapter ${chapter} events`).toBeLessThanOrEqual(8);
      expect(list.length).toBe(8);
      expect(new Set(list.map((e) => e.type)).size).toBe(8);
    }
    const types = new Set(EVENTS.map((e) => e.type));
    expect(types.size).toBe(9);
    for (const type of ALL_EVENT_TYPES) expect(types, `event type ${type}`).toContain(type);
  });

  it('事件字段合法：textKey 指向 event 组 SCRIPT，权重/冷却/时长/阶段合理，不含英雄声部', () => {
    for (const event of EVENTS) {
      expect(event.id.startsWith(`ev-ch${event.chapter}-`), `${event.id} prefix`).toBe(true);
      expect(ALL_EVENT_TYPES).toContain(event.type);
      expect(event.textKey.startsWith(`ch${event.chapter}_ev_`), `${event.id} textKey`).toBe(true);
      const entry = SCRIPT[event.textKey];
      expect(entry, `${event.id} textKey ${event.textKey}`).toBeDefined();
      expect(entry.speaker, `${event.id} speaker`).toContain(entry.speaker);
      expect(EVENT_SPEAKERS, `${event.id} speaker ${entry.speaker}`).toContain(entry.speaker);
      expect(entry.group).toBe('event');
      expect(entry.radio).toBe(false);
      expect(han(entry.text)).toBeGreaterThanOrEqual(20);
      expect(han(entry.text)).toBeLessThanOrEqual(48);
      expect(event.weight).toBeGreaterThanOrEqual(1);
      expect(event.weight).toBeLessThanOrEqual(100);
      expect(event.cooldownSec).toBeGreaterThanOrEqual(120);
      expect(event.cooldownSec).toBeLessThanOrEqual(900);
      expect(event.durationSec).toBeGreaterThanOrEqual(20);
      expect(event.durationSec).toBeLessThanOrEqual(120);
      expect(event.phases?.length ?? 0).toBeGreaterThanOrEqual(1);
      const allowedPhases = event.chapter === 1 ? ['day', 'dusk', 'night'] : event.chapter === 2 ? ['night'] : ['predawn', 'dawn'];
      for (const phase of event.phases ?? []) {
        expect(allowedPhases, `${event.id} phase ${phase}`).toContain(phase);
      }
      expect(event.anchor === undefined || nonEmpty(event.anchor)).toBe(true);
      expect(event.scripted === undefined || typeof event.scripted === 'boolean').toBe(true);
    }
  });
});

/* ================================ radio & script ============================ */

describe('无线电与 SCRIPT 引用完整性', () => {
  it('17 个必选序列 + 5 个额外序列齐全，无未知序列；每序列 1–8 行且 key 存在', () => {
    const keys = Object.keys(RADIO);
    expect(keys.sort()).toEqual([...ALL_RADIO].sort());
    for (const required of REQUIRED_RADIO) expect(RADIO[required], `RADIO.${required}`).toBeDefined();
    for (const key of keys) {
      const seq = RADIO[key];
      expect(Array.isArray(seq), `${key} array`).toBe(true);
      expect(seq.length, `${key} length`).toBeGreaterThanOrEqual(1);
      expect(seq.length, `${key} length`).toBeLessThanOrEqual(8);
      expect(new Set(seq).size, `${key} duplicate keys`).toBe(seq.length);
      for (const scriptKey of seq) {
        expect(SCRIPT[scriptKey], `${key} -> ${scriptKey}`).toBeDefined();
        expect(SCRIPT[scriptKey].group).toBe('radio');
        expect(SCRIPT[scriptKey].radio).toBe(true);
      }
    }
  });

  it('每条 RADIO 序列的 key 章节前缀与序列章节一致（全部 key 以 ch1_/ch2_/ch3_ 开头）', () => {
    const seqChapter = (key: string): string => {
      if (key === 'ch2_kids_other') return 'ch2_';
      if (key.startsWith('char_intro_')) return 'ch1_';
      if (key.startsWith('sq_ch3_03_')) return 'ch3_';
      return key.slice(0, 4);
    };
    for (const [seqId, seq] of Object.entries(RADIO)) {
      const chapter = seqChapter(seqId);
      for (const key of seq) {
        expect(key.startsWith(chapter), `${seqId} -> ${key} (expected ${chapter})`).toBe(true);
      }
    }
    for (const key of Object.keys(SCRIPT)) {
      expect(key, `SCRIPT key ${key} must start with ch1_/ch2_/ch3_`).toMatch(/^ch[123]_/);
    }
  });

  it('每条 SCRIPT 都被引用（RADIO/NPC/支线/事件），且所有引用都有定义（无悬空引用）', () => {
    const refs = referencedScriptKeys();
    const scriptKeys = Object.keys(SCRIPT);
    const unreferenced = scriptKeys.filter((k) => !refs.has(k));
    const dangling = [...refs].filter((k) => !(k in SCRIPT));
    expect(unreferenced, `unreferenced SCRIPT keys: ${unreferenced.join(', ')}`).toEqual([]);
    expect(dangling, `dangling references: ${dangling.join(', ')}`).toEqual([]);
    expect(refs.size).toBe(scriptKeys.length);
  });

  it('SCRIPT 条目字段完整：speaker 在 12 声部内、text 非空、group/radio 一致、1–2 句、长度 8–48 字', () => {
    for (const [key, entry] of Object.entries(SCRIPT) as Array<[string, ScriptEntry]>) {
      expect(SPEAKERS, `${key} speaker ${entry.speaker}`).toContain(entry.speaker);
      expect(CAST[entry.speaker], `${key} cast`).toBeDefined();
      expect(nonEmpty(entry.text), `${key} text`).toBe(true);
      expect(entry.text, `${key} trimmed`).toBe(entry.text.trim());
      expect(entry.text.includes('\n'), `${key} newline`).toBe(false);
      expect(['radio', 'npc', 'event'], `${key} group`).toContain(entry.group);
      expect(typeof entry.radio, `${key} radio flag`).toBe('boolean');
      expect(entry.radio, `${key} radio flag vs group`).toBe(entry.group === 'radio');
      const h = han(entry.text);
      expect(h, `${key} Han count ${h}`).toBeGreaterThanOrEqual(8);
      expect(h, `${key} Han count ${h}`).toBeLessThanOrEqual(48);
      expect(nonSpace(entry.text), `${key} non-space`).toBeLessThanOrEqual(60);
      const sentences = (entry.text.match(/[。！？]/g) ?? []).length;
      expect(sentences, `${key} sentence count`).toBeLessThanOrEqual(3);
      expect(entry.text, `${key} placeholder`).not.toMatch(PLACEHOLDER);
      expect(entry.text, `${key} url`).not.toMatch(EXTERNAL_LINK);
    }
    expect(Object.keys(SCRIPT).length).toBeGreaterThan(0);
    expect(new Set(Object.keys(SCRIPT)).size).toBe(Object.keys(SCRIPT).length);
  });

  it('声部使用：SCRIPT 使用全部 11 个非旁白声部；旁白仅用于长文本；4 主角只在 radio 组发声', () => {
    const used = new Set(Object.values(SCRIPT).map((s) => s.speaker));
    const expected = SPEAKERS.filter((s) => s !== '旁白');
    expect([...used].sort()).toEqual([...expected].sort());
    expect(used.has('旁白')).toBe(false);
    for (const [key, entry] of Object.entries(SCRIPT)) {
      if ((HERO_SPEAKERS as readonly string[]).includes(entry.speaker)) {
        expect(entry.group, `${key} hero ${entry.speaker} must be radio`).toBe('radio');
        expect(entry.radio).toBe(true);
      }
      if (entry.group === 'npc') {
        expect(NPC_SPEAKER_NAMES, `${key} npc speaker ${entry.speaker}`).toContain(entry.speaker);
      }
      if (entry.group === 'event') {
        expect(EVENT_SPEAKERS, `${key} event speaker ${entry.speaker}`).toContain(entry.speaker);
        expect(HERO_SPEAKERS as readonly string[]).not.toContain(entry.speaker);
      }
    }
  });

  it('四线并行：4 名主角都在 RADIO 里发声；除角色 intro 外，每人至少 2 条无线电台词', () => {
    const heroRadioCounts: Record<string, number> = { 格兰特: 0, 萨特勒: 0, 马尔科姆: 0, 穆尔多: 0 };
    for (const [seqId, seq] of Object.entries(RADIO)) {
      if (seqId.startsWith('char_intro_')) continue;
      for (const key of seq) {
        const speaker = SCRIPT[key].speaker;
        if (speaker in heroRadioCounts) heroRadioCounts[speaker] += 1;
      }
    }
    for (const hero of HERO_SPEAKERS) {
      expect(heroRadioCounts[hero], `${hero} radio lines outside char_intro`).toBeGreaterThanOrEqual(2);
    }
    // Each hero intro sequence is spoken by that hero only.
    for (const character of CHARACTER_IDS) {
      const name = HERO_SHORT[character];
      for (const key of RADIO[`char_intro_${character}`] ?? []) {
        expect(SCRIPT[key].speaker, `${key} speaker`).toBe(name);
        expect(SCRIPT[key].group).toBe('radio');
      }
    }
  });

  it('sq_ch3_03_offer / done 由林岚无线电发布，内容指向证据核心/上行链路/天线与“演示模式”真相', () => {
    const offer = RADIO.sq_ch3_03_offer.map((k) => SCRIPT[k]);
    const done = RADIO.sq_ch3_03_done.map((k) => SCRIPT[k]);
    expect(offer.every((e) => e.speaker === '林岚')).toBe(true);
    expect(done.every((e) => e.speaker === '林岚')).toBe(true);
    const offerText = offer.map((e) => e.text).join('');
    expect(offerText).toMatch(/证据核心/);
    expect(offerText).toMatch(/上行|天线/);
    expect(offerText).toMatch(/工单|记录/);
    const doneText = done.map((e) => e.text).join('');
    expect(doneText).toMatch(/信号|数据包|发出去|接收/);
    expect(doneText).toMatch(/董事会|压不住/);
  });

  it('ch2_kids_other 仅用于非格兰特流程：说明格兰特已救出孩子并送到安全屋', () => {
    const lines = RADIO.ch2_kids_other.map((k) => SCRIPT[k]);
    expect(lines.length).toBeGreaterThanOrEqual(2);
    const text = lines.map((l) => l.text).join('');
    expect(text).toContain('格兰特');
    expect(text).toMatch(/两个孩子|孩子/);
    expect(text).toMatch(/平安|安全屋/);
    expect(text).toMatch(/储藏室|厨房/);
  });
});

/* ================================ tutorial ================================ */

describe('教程与操作说明（HelpModel 文案）', () => {
  it('键位/触控/提示/长文齐全，覆盖 v2 全部操作与系统', () => {
    expect(TUTORIAL.controls.length).toBeGreaterThanOrEqual(10);
    expect(TUTORIAL.touchControls.length).toBeGreaterThanOrEqual(6);
    expect(TUTORIAL.tips.length).toBeGreaterThanOrEqual(14);
    expect(TUTORIAL.sections.length).toBeGreaterThanOrEqual(4);
    for (const c of TUTORIAL.controls) {
      expect(nonEmpty(c.keys)).toBe(true);
      expect(nonEmpty(c.action)).toBe(true);
    }
    for (const t of TUTORIAL.touchControls) {
      expect(nonEmpty(t.action)).toBe(true);
      expect(nonEmpty(t.hint)).toBe(true);
    }
    for (const tip of TUTORIAL.tips) {
      expect(nonEmpty(tip)).toBe(true);
      expect(han(tip)).toBeGreaterThanOrEqual(12);
    }
    for (const section of TUTORIAL.sections) {
      expect(nonEmpty(section.title)).toBe(true);
      expect(section.body.length).toBeGreaterThanOrEqual(2);
      for (const p of section.body) expect(nonEmpty(p)).toBe(true);
    }
    const ctrl = TUTORIAL.controls.map((c) => `${c.keys} ${c.action}`).join('\n');
    for (const token of ['WASD', 'E', 'Space', 'Shift', 'R', 'Q', 'F', 'H', 'X', 'M', 'Esc', '鼠标', '手电', '技能', '换弹', '医疗包']) {
      expect(ctrl, `controls should cover ${token}`).toContain(token);
    }
    const touch = TUTORIAL.touchControls.map((c) => `${c.action} ${c.hint}`).join('\n');
    for (const token of ['摇杆', '闪避', '技能', '交互', '换弹', '手电', '医疗']) {
      expect(touch, `touch controls should cover ${token}`).toContain(token);
    }
    const all = `${TUTORIAL.tips.join('\n')}\n${TUTORIAL.sections.map((s) => s.body.join('\n')).join('\n')}`;
    for (const token of ['应急针', '硬核', '安全屋', '工作台', '升级', '支线', '动态事件', '专属节点', '黎明结局', '幸存者结局', '击杀', '麻醉', '霸王龙', '弱点']) {
      expect(all, `tutorial should cover ${token}`).toContain(token);
    }
  });
});

/* =============================== global rules ============================== */

describe('全局一致性、16+ 写实红线与原创边界', () => {
  it('CONTENT 聚合与各模块导出一致', () => {
    expect(CONTENT.title).toBe(TITLE_COPY);
    expect(CONTENT.prologue).toBe(PROLOGUE_COPY);
    expect(CONTENT.chapters).toBe(CHAPTER_COPY);
    expect(CONTENT.characters).toBe(CHARACTER_COPY);
    expect(CONTENT.script).toBe(SCRIPT);
    expect(CONTENT.radio).toBe(RADIO);
    expect(CONTENT.archives).toBe(ARCHIVES);
    expect(CONTENT.logs).toBe(LOGS);
    expect(CONTENT.nodes).toBe(NODES);
    expect(CONTENT.endings).toBe(ENDINGS);
    expect(CONTENT.npcs).toBe(NPCS);
    expect(CONTENT.sideQuests).toBe(SIDE_QUESTS);
    expect(CONTENT.events).toBe(EVENTS);
    expect(CONTENT.tutorial).toBe(TUTORIAL);
    expect(PERSONAL_NODES).toBe(NODES);
  });

  it('所有文本非空、无首尾空白、无占位词、无外链', () => {
    const strings = collectStrings({
      CONTENT,
      MAIN_OBJECTIVES,
    });
    expect(strings.length).toBeGreaterThan(800);
    for (const text of strings) {
      expect(nonEmpty(text), `empty text in pack: ${JSON.stringify(text)}`).toBe(true);
      expect(text, `leading/trailing whitespace: ${JSON.stringify(text)}`).toBe(text.trim());
      expect(text).not.toMatch(PLACEHOLDER);
      expect(text).not.toMatch(EXTERNAL_LINK);
    }
  });

  it('无电影台词逐字抄袭（中英文），无旧 v1 非致命/无血腥/PG-13 等残留表述', () => {
    for (const quote of FILM_QUOTES) {
      expect(EVERYTHING, `film quote ${quote}`).not.toMatch(quote);
    }
    for (const legacy of LEGACY_PHRASES) {
      expect(EVERYTHING, `legacy phrase ${legacy}`).not.toMatch(legacy);
    }
  });

  it('16+ 克制写实：叙事含击杀/尸体/血迹等写实元素；无肢解/虐杀/折磨特写；孩子与同伴不被伤害', () => {
    // Realistic lethality is present (not the sanitised v1 tone).
    expect(NARRATIVE).toMatch(/击毙|击杀|击倒|枪下|扣下扳机/);
    expect(NARRATIVE).toMatch(/血迹|尸体|血/);
    expect(NARRATIVE).toMatch(/伤口|止血|绷带|夹板/);
    // No extreme gore / torture / dismemberment in narrative copy.
    expect(NARRATIVE).not.toMatch(EXTREME_GORE);
    // No harm to Tim / Lex anywhere in the narrative.
    for (const harm of CHILD_HARM) {
      expect(NARRATIVE, `child harm ${harm}`).not.toMatch(harm);
    }
    // No death claims for protagonists / companions / NPCs.
    expect(NARRATIVE).not.toMatch(HERO_DEATH);
    expect(NARRATIVE).not.toMatch(NPC_DEATH);
    // Qin's fate stays restrained: missing / never came back, no gore.
    expect(NARRATIVE).toContain('老秦');
    expect(NARRATIVE).toMatch(/老秦[^。\n]{0,24}(没能回来|没回来|出事|失联)/);
    expect(NARRATIVE).not.toMatch(/老秦[^。\n]{0,20}(血|尸体|肢解|撕碎|内脏|脑浆)/);
    // No explicit "死了" idiom used for people (machines may be "卡死").
    expect(NARRATIVE).not.toMatch(/死了/);
  });

  it('孩子与同伴默认安全：每篇结局明确孩子平安/在船上；附记 loss 只写留下/失联/没能上船', () => {
    for (const ending of ENDINGS) {
      const text = endingText(ending);
      expect(text, `${ending.character}/${ending.tier} kids safe`).toMatch(/孩子|蒂姆|莱克斯/);
      expect(text, `${ending.character}/${ending.tier} boat`).toMatch(/船|甲板|跳板|码头|晨星号/);
    }
    for (const ending of ENDINGS) {
      expect(ending.epilogue.loss).toMatch(/没能上船|留在|失联|隔在|空|名单/);
      expect(ending.epilogue.loss).not.toMatch(/(?<!不会)死亡|牺牲|遇难|丧生|身亡|尸体|死了/);
    }
    // Title warning + tutorial state the safety guarantee.
    expect(TITLE_COPY.contentWarning).toMatch(/孩子.*同伴.*不会死亡/);
    expect(TUTORIAL.sections.map((s) => s.body.join('')).join('')).toMatch(/不会血腥死亡|孩子|同伴/);
  });

  it('v2 正典线索闭环：演示模式/旁路/韦伯/老秦/老陈/小满/林岚/阿海/晨星号 05:40/海伦/蒂姆与莱克斯', () => {
    for (const term of [
      '努布拉岛',
      '游客中心',
      '护林站',
      '饲喂站',
      '维护站',
      '维护场',
      '诱饵站',
      '码头',
      '广播塔',
      '霸王龙',
      '迅猛龙',
      '双脊龙',
      '似鸡龙',
      '腕龙',
      '三角龙',
      '蒂姆',
      '莱克斯',
      '哈蒙德',
      '老周',
      '小满',
      '林岚',
      '阿海',
      '老陈',
      '老秦',
      '韦伯',
      '晨星号',
      '05:40',
      '海伦',
      '演示模式',
      '维护旁路',
      'OPS-0611-07',
      '1993',
      '6 月 11 日',
      '6 月 12 日',
    ]) {
      expect(NARRATIVE, `canon term ${term}`).toContain(term);
    }
    // Old v1 antagonist / old storm name must not leak into v2.
    expect(NARRATIVE).not.toContain('奈德里');
  });

  it('结局附记与结局条件闭环：hunt/mercy/rescue/loss 在 8 篇中各出现一次且与说明一致', () => {
    const all = ENDINGS.flatMap((e) => Object.entries(e.epilogue));
    expect(all).toHaveLength(32);
    const counts: Record<string, number> = { hunt: 0, mercy: 0, rescue: 0, loss: 0 };
    for (const [k] of all) counts[k] += 1;
    expect(counts).toEqual({ hunt: 8, mercy: 8, rescue: 8, loss: 8 });
    // rescue and loss must be compatible when they appear together (3 rescued + 1 missing)
    for (const ending of ENDINGS) {
      expect(ending.epilogue.rescue).not.toMatch(/全部|所有人|一个不少|四个/);
      expect(ending.epilogue.loss).not.toMatch(/全部|所有人/);
    }
  });

  it('配音覆盖总量：SCRIPT 215–235 且 总片数 = SCRIPT + 33 落于 240–280；33 个长文本 key 唯一无碰撞', () => {
    const scriptCount = Object.keys(SCRIPT).length;
    expect(scriptCount).toBeGreaterThanOrEqual(215);
    expect(scriptCount).toBeLessThanOrEqual(235);
    expect(LONGFORM_CLIPS).toHaveLength(33);
    const longformKeys = LONGFORM_CLIPS.map((c) => c.key);
    expect(new Set(longformKeys).size).toBe(33);
    expect(longformKeys.sort()).toEqual([...REQUIRED_LONGFORM_KEYS].sort());
    for (const key of longformKeys) expect(SCRIPT[key], `longform key collides with SCRIPT: ${key}`).toBeUndefined();
    const total = scriptCount + longformKeys.length;
    expect(total).toBeGreaterThanOrEqual(240);
    expect(total).toBeLessThanOrEqual(280);
    // Long-form speakers follow the cast contract (narrator / character voices).
    for (const clip of LONGFORM_CLIPS) {
      expect(SPEAKERS, `longform speaker ${clip.speaker}`).toContain(clip.speaker);
      expect(nonEmpty(clip.text)).toBe(true);
      expect(clip.text).not.toMatch(PLACEHOLDER);
      expect(clip.text).not.toMatch(EXTERNAL_LINK);
      for (const quote of FILM_QUOTES) expect(clip.text, `${clip.key} film quote`).not.toMatch(quote);
    }
  });

  it('ID / 标题 / 组合全局唯一（档案、日志、节点、结局、NPC、支线、事件、SCRIPT、RADIO）', () => {
    expect(new Set(ARCHIVES.map((a) => a.id)).size).toBe(9);
    expect(new Set(LOGS.map((l) => l.id)).size).toBe(6);
    expect(new Set(NODES.map((n) => n.id)).size).toBe(12);
    expect(new Set(NODES.map((n) => n.title)).size).toBe(12);
    expect(new Set(ENDINGS.map((e) => `${e.character}/${e.tier}`)).size).toBe(8);
    expect(new Set(ENDINGS.map((e) => e.title)).size).toBe(8);
    expect(new Set(ENDINGS.map((e) => e.subtitle)).size).toBe(8);
    expect(new Set(ENDINGS.map((e) => e.quote)).size).toBe(8);
    expect(new Set(Object.keys(NPCS)).size).toBe(4);
    expect(new Set(SIDE_QUESTS.map((q) => q.id)).size).toBe(9);
    expect(new Set(SIDE_QUESTS.map((q) => q.title)).size).toBe(9);
    expect(new Set(EVENTS.map((e) => e.id)).size).toBe(24);
    expect(new Set(EVENTS.map((e) => e.title)).size).toBe(24);
    expect(new Set(Object.keys(SCRIPT)).size).toBe(Object.keys(SCRIPT).length);
    expect(new Set(Object.keys(RADIO)).size).toBe(Object.keys(RADIO).length);
  });
});
